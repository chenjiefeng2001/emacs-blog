import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { workspaceStore } from "@/stores/workspaceStore";
import {
  ensureBufferList,
  getCurrentBuffer,
  killBuffer,
  openPath,
  patchDirectory,
  patchListing,
  patchTodoBuffer,
  refreshDirectoryBuffer,
  showBuffer,
} from "@/runtime/buffer/bufferManager";
import { completingRead } from "@/runtime/minibuffer/minibufferManager";
import {
  filteredEntries,
  selectedDirectoryEntry,
} from "@/features/directory";
import { activateListingItem } from "@/features/items";
import { setSearchCursor } from "@/features/searchService";
import { displayGraphNodes, selectedGraphNode } from "@/features/graph";
import { filteredTodos, openTodo, selectedTodo } from "@/features/todos";
import { keymapRows } from "@/features/keymapEditor";
import { preferenceStore } from "@/stores/preferenceStore";
import { recentPosts } from "@/content/selectors";
import { openRoutePath } from "@/runtime/buffer/bufferManager";
import { scrollEdge, scrollLines, scrollPage } from "@/runtime/window/scrolling";
import {
  firstVisibleLine,
  foldedRanges,
  nextVisibleLine,
  parseArticleSource,
} from "@/features/articleBuffer";

function moveCursor(
  bufferId: string,
  delta: number,
  limit: number,
  current: number,
  apply: (next: number) => void,
) {
  if (limit <= 0) return;
  const next = (current + delta + limit) % limit;
  apply(next);
  void bufferId;
}

function isArticleBuffer(buffer: ReturnType<typeof getCurrentBuffer>): boolean {
  return Boolean(buffer && (buffer.type === "markdown" || buffer.type === "org") && buffer.source);
}

function articleModel(buffer: NonNullable<ReturnType<typeof getCurrentBuffer>>) {
  const lines = parseArticleSource(buffer.source ?? "", {
    format: buffer.type === "org" ? "org" : "markdown",
    todos: buffer.post?.todos,
  });
  return { lines, hidden: foldedRanges(lines, buffer.folds) };
}

function moveArticlePoint(
  buffer: NonNullable<ReturnType<typeof getCurrentBuffer>>,
  direction: 1 | -1,
) {
  const { lines, hidden } = articleModel(buffer);
  const next = nextVisibleLine(lines, hidden, buffer.cursor ?? 0, direction);
  workspaceStore.getState().patchBuffer(buffer.id, { cursor: next });
}

function articleEdge(buffer: NonNullable<ReturnType<typeof getCurrentBuffer>>, end: boolean) {
  const { lines, hidden } = articleModel(buffer);
  workspaceStore.getState().patchBuffer(buffer.id, {
    cursor: firstVisibleLine(lines, hidden, end),
  });
}

function articleHeading(
  buffer: NonNullable<ReturnType<typeof getCurrentBuffer>>,
  direction: 1 | -1,
): boolean {
  const { lines, hidden } = articleModel(buffer);
  const from = buffer.cursor ?? 0;
  if (direction > 0) {
    const next = lines.find((line) => line.kind === "heading" && line.index > from);
    if (!next) return false;
    workspaceStore.getState().patchBuffer(buffer.id, { cursor: next.index });
    return true;
  }
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];
    if (line.kind === "heading" && line.index < from && !hidden.has(line.index)) {
      workspaceStore.getState().patchBuffer(buffer.id, { cursor: line.index });
      return true;
    }
  }
  workspaceStore.getState().patchBuffer(buffer.id, { cursor: 0 });
  return true;
}

function selectedArticleLine(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    ".window-pane.is-focused .emacs-buffer-line.is-selected",
  );
}

export function registerNavigationCommands(registry: CommandRegistry): void {
  registry.register({
    name: "forward-item",
    description: "Move to the next item in the current listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) return;
      if (isArticleBuffer(buffer)) {
        moveArticlePoint(buffer, 1);
        return;
      }
      if (buffer.directory) {
        const entries = filteredEntries(buffer.directory);
        moveCursor(buffer.id, 1, entries.length, buffer.directory.cursor, (cursor) =>
          patchDirectory(buffer.id, { cursor }),
        );
        return;
      }
      if (buffer.search) {
        setSearchCursor(
          buffer.id,
          (buffer.search.cursor + 1) % Math.max(1, buffer.search.hits.length),
        );
        return;
      }
      if (buffer.listing) {
        const limit = buffer.listing.items.length;
        moveCursor(buffer.id, 1, limit, buffer.listing.cursor, (cursor) =>
          patchListing(buffer.id, { cursor }),
        );
        return;
      }
      if (buffer.graph) {
        const nodes = displayGraphNodes(buffer.graph);
        moveCursor(buffer.id, 1, nodes.length, buffer.graph.cursor, (cursor) =>
          workspaceStore.getState().patchBuffer(buffer.id, {
            graph: { ...buffer.graph!, cursor },
          }),
        );
        return;
      }
      if (buffer.todo) {
        const todos = filteredTodos(buffer.todo.filter);
        moveCursor(buffer.id, 1, todos.length, buffer.todo.cursor, (cursor) =>
          patchTodoBuffer(buffer.id, { cursor }),
        );
        return;
      }
      if (buffer.type === "keymap") {
        const rows = keymapRows(preferenceStore.getState().keymapOverrides);
        moveCursor(buffer.id, 1, rows.length, buffer.cursor ?? 0, (cursor) =>
          workspaceStore.getState().patchBuffer(buffer.id, { cursor }),
        );
        return;
      }
      if (buffer.type === "dashboard") {
        const limit = recentPosts(workspaceStore.getState().posts).length;
        moveCursor(buffer.id, 1, limit, buffer.cursor ?? 0, (cursor) =>
          workspaceStore.getState().patchBuffer(buffer.id, { cursor }),
        );
      }
    },
  });

  registry.register({
    name: "backward-item",
    description: "Move to the previous item in the current listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) return;
      if (isArticleBuffer(buffer)) {
        moveArticlePoint(buffer, -1);
        return;
      }
      if (buffer.directory) {
        const entries = filteredEntries(buffer.directory);
        moveCursor(buffer.id, -1, entries.length, buffer.directory.cursor, (cursor) =>
          patchDirectory(buffer.id, { cursor }),
        );
        return;
      }
      if (buffer.search) {
        const count = Math.max(1, buffer.search.hits.length);
        setSearchCursor(buffer.id, (buffer.search.cursor - 1 + count) % count);
        return;
      }
      if (buffer.listing) {
        const limit = buffer.listing.items.length;
        moveCursor(buffer.id, -1, limit, buffer.listing.cursor, (cursor) =>
          patchListing(buffer.id, { cursor }),
        );
        return;
      }
      if (buffer.graph) {
        const nodes = displayGraphNodes(buffer.graph);
        moveCursor(buffer.id, -1, nodes.length, buffer.graph.cursor, (cursor) =>
          workspaceStore.getState().patchBuffer(buffer.id, {
            graph: { ...buffer.graph!, cursor },
          }),
        );
        return;
      }
      if (buffer.todo) {
        const todos = filteredTodos(buffer.todo.filter);
        moveCursor(buffer.id, -1, todos.length, buffer.todo.cursor, (cursor) =>
          patchTodoBuffer(buffer.id, { cursor }),
        );
        return;
      }
      if (buffer.type === "keymap") {
        const rows = keymapRows(preferenceStore.getState().keymapOverrides);
        moveCursor(buffer.id, -1, rows.length, buffer.cursor ?? 0, (cursor) =>
          workspaceStore.getState().patchBuffer(buffer.id, { cursor }),
        );
        return;
      }
      if (buffer.type === "dashboard") {
        const limit = recentPosts(workspaceStore.getState().posts).length;
        moveCursor(buffer.id, -1, limit, buffer.cursor ?? 0, (cursor) =>
          workspaceStore.getState().patchBuffer(buffer.id, { cursor }),
        );
      }
    },
  });

  registry.register({
    name: "first-item",
    description: "Move to the first item in the current listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) return;
      if (isArticleBuffer(buffer)) {
        articleEdge(buffer, false);
        return;
      }
      if (buffer.directory) {
        patchDirectory(buffer.id, { cursor: 0 });
        return;
      }
      if (buffer.search) {
        setSearchCursor(buffer.id, 0);
        return;
      }
      if (buffer.listing) {
        patchListing(buffer.id, { cursor: 0 });
        return;
      }
      if (buffer.graph) {
        workspaceStore.getState().patchBuffer(buffer.id, { graph: { ...buffer.graph, cursor: 0 } });
        return;
      }
      if (buffer.todo) {
        patchTodoBuffer(buffer.id, { cursor: 0 });
        return;
      }
      if (buffer.type === "keymap" || buffer.type === "dashboard") {
        workspaceStore.getState().patchBuffer(buffer.id, { cursor: 0 });
      }
    },
  });

  registry.register({
    name: "last-item",
    description: "Move to the last item in the current listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) return;
      if (isArticleBuffer(buffer)) {
        articleEdge(buffer, true);
        return;
      }
      if (buffer.directory) {
        const entries = filteredEntries(buffer.directory);
        patchDirectory(buffer.id, { cursor: Math.max(0, entries.length - 1) });
        return;
      }
      if (buffer.search) {
        setSearchCursor(buffer.id, Math.max(0, buffer.search.hits.length - 1));
        return;
      }
      if (buffer.listing) {
        patchListing(buffer.id, { cursor: Math.max(0, buffer.listing.items.length - 1) });
        return;
      }
      if (buffer.graph) {
        const nodes = displayGraphNodes(buffer.graph);
        workspaceStore.getState().patchBuffer(buffer.id, {
          graph: { ...buffer.graph, cursor: Math.max(0, nodes.length - 1) },
        });
        return;
      }
      if (buffer.todo) {
        const todos = filteredTodos(buffer.todo.filter);
        patchTodoBuffer(buffer.id, { cursor: Math.max(0, todos.length - 1) });
        return;
      }
      if (buffer.type === "keymap") {
        const rows = keymapRows(preferenceStore.getState().keymapOverrides);
        workspaceStore.getState().patchBuffer(buffer.id, {
          cursor: Math.max(0, rows.length - 1),
        });
        return;
      }
      if (buffer.type === "dashboard") {
        const posts = recentPosts(workspaceStore.getState().posts);
        workspaceStore.getState().patchBuffer(buffer.id, {
          cursor: Math.max(0, posts.length - 1),
        });
      }
    },
  });

  registry.register({
    name: "open-this-item",
    description: "Open the item at point",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) return;
      const listing = buffer.listing;

      if (isArticleBuffer(buffer)) {
        const line = selectedArticleLine();
        const action = line?.querySelector<HTMLElement>("[data-emacs-action]");
        if (action) {
          action.click();
          return;
        }
        workspaceStore.getState().pushMessage("No link at point", "hint");
        return;
      }

      if (buffer.directory) {
        const entry = selectedDirectoryEntry(buffer.directory);
        if (!entry) return;
        openPath(entry.path);
        return;
      }

      if (buffer.search) {
        const hit = buffer.search.hits[buffer.search.cursor];
        if (hit) openPath(hit.path);
        else workspaceStore.getState().pushMessage("No search result at point", "hint");
        return;
      }

      if (listing) {
        activateListingItem(listing.items[listing.cursor]);
        return;
      }

      if (buffer.graph) {
        const node = selectedGraphNode(buffer.graph);
        if (node) openRoutePath(node.route);
        return;
      }

      if (buffer.todo) {
        const todo = selectedTodo(buffer);
        if (todo) openTodo(todo);
        return;
      }

      if (buffer.type === "keymap") {
        void registry.invoke("rebind-key-at-point");
        return;
      }

      if (buffer.type === "dashboard") {
        const post = recentPosts(workspaceStore.getState().posts)[buffer.cursor ?? 0];
        if (post) openPath(post.path);
      }
    },
  });

  registry.register({
    name: "mark-this-item",
    description: "Mark the buffer at point in the buffer list",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.listing || buffer.type !== "buffer-list") {
        workspaceStore.getState().pushMessage("Not in a buffer list", "hint");
        return;
      }
      const item = buffer.listing.items[buffer.listing.cursor];
      if (item?.action?.type !== "buffer") return;
      const id = item.action.value;
      const marks = buffer.listing.marks ?? [];
      const next = marks.includes(id) ? marks : [...marks, id];
      patchListing(buffer.id, { marks: next });
      workspaceStore.getState().pushMessage(`Marked ${item.label}`, "info");
    },
  });

  registry.register({
    name: "unmark-this-item",
    description: "Remove the mark from the buffer at point",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.listing || buffer.type !== "buffer-list") return;
      const item = buffer.listing.items[buffer.listing.cursor];
      if (item?.action?.type !== "buffer") return;
      const marks = (buffer.listing.marks ?? []).filter((id) => id !== item.action!.value);
      patchListing(buffer.id, { marks });
    },
  });

  registry.register({
    name: "execute-marks",
    description: "Kill every marked buffer in the buffer list",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.listing || buffer.type !== "buffer-list") {
        workspaceStore.getState().pushMessage("Not in a buffer list", "hint");
        return;
      }
      const marks = buffer.listing.marks ?? [];
      if (marks.length === 0) {
        workspaceStore.getState().pushMessage("No buffers marked", "hint");
        return;
      }
      for (const id of marks) killBuffer(id);
      const listId = ensureBufferList();
      showBuffer(listId);
      workspaceStore.getState().pushMessage(`Killed ${marks.length} buffer(s)`, "success");
    },
  });

  registry.register({
    name: "directory-up",
    description: "Go to the parent directory",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.directory) return;
      const path = buffer.directory.path;
      if (path === "/") {
        workspaceStore.getState().pushMessage("Already at the content root", "hint");
        return;
      }
      const parent = path.replace(/\/[^/]+$/, "") || "/";
      openPath(parent);
    },
  });

  registry.register({
    name: "refresh-directory",
    description: "Refresh the current directory listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.directory) return;
      refreshDirectoryBuffer(buffer.id);
      workspaceStore.getState().pushMessage(`Refreshed ${buffer.directory.path}`, "success");
    },
  });

  registry.register({
    name: "filter-directory",
    description: "Filter the current directory listing",
    async run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.directory) return;
      const filter = await completingRead({
        prompt: "Filter: ",
        candidates: [],
        allowCustom: true,
        initialInput: buffer.directory.filter,
        historyKey: "filter",
      });
      patchDirectory(buffer.id, { filter, cursor: 0 });
      workspaceStore
        .getState()
        .pushMessage(filter ? `Filter: ${filter}` : "Filter cleared", "info");
    },
  });

  registry.register({
    name: "scroll-line-down",
    description: "Scroll down one line",
    run() {
      scrollLines(1);
    },
  });

  registry.register({
    name: "scroll-line-up",
    description: "Scroll up one line",
    run() {
      scrollLines(-1);
    },
  });

  registry.register({
    name: "scroll-page-down",
    description: "Scroll down one page",
    run() {
      scrollPage(1);
    },
  });

  registry.register({
    name: "scroll-page-up",
    description: "Scroll up one page",
    run() {
      scrollPage(-1);
    },
  });

  registry.register({
    name: "scroll-to-top",
    description: "Go to the beginning of the buffer",
    run() {
      scrollEdge("top");
    },
  });

  registry.register({
    name: "scroll-to-bottom",
    description: "Go to the end of the buffer",
    run() {
      scrollEdge("bottom");
    },
  });

  registry.register({
    name: "markdown-next-heading",
    description: "Move point to the next heading",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer || !isArticleBuffer(buffer)) {
        workspaceStore.getState().pushMessage("This command needs a Markdown or Org buffer", "hint");
        return;
      }
      if (!articleHeading(buffer, 1)) {
        workspaceStore.getState().pushMessage("No next heading", "hint");
      }
    },
  });

  registry.register({
    name: "markdown-previous-heading",
    description: "Move point to the previous heading",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer || !isArticleBuffer(buffer)) {
        workspaceStore.getState().pushMessage("This command needs a Markdown or Org buffer", "hint");
        return;
      }
      articleHeading(buffer, -1);
    },
  });
}
