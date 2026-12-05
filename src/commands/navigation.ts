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
  effectivePoint,
  getFocusedLeaf,
  rememberWindowPoint,
} from "@/runtime/window/windowManager";
import {
  charAt,
  charCount,
  charIndexForVisualColumn,
  visualColumnOf,
} from "@/utils/displayWidth";
import {
  firstVisibleLine,
  foldedRanges,
  parseArticleSource,
} from "@/features/articleBuffer";

function moveCursor(
  bufferId: string,
  delta: number,
  limit: number,
  current: number,
  apply: (next: number) => void,
) {
  void bufferId;
  if (limit <= 0) {
    workspaceStore.getState().pushMessage("No items to move through", "hint");
    return;
  }
  const next = (current + delta + limit) % limit;
  apply(next);
}

function noBuffer() {
  workspaceStore.getState().pushMessage("No buffer at point", "hint");
}

function noMovableItems(bufferName: string) {
  workspaceStore
    .getState()
    .pushMessage(`No movable items in ${bufferName}`, "hint");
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

/**
 * Set point (and the goal column) for an article buffer.
 *
 * `column` is a character (code-point) offset; `goalColumn` is a *visual*
 * column in terminal cells, which is what vertical motion preserves in
 * Emacs. Any non-vertical motion resets the goal to the new column.
 * The point is written both to the buffer (so a fresh window starts
 * there) and to the focused window's remembered window-point (so two
 * windows showing this buffer keep independent points, as in Emacs).
 */
function patchArticlePoint(
  buffer: NonNullable<ReturnType<typeof getCurrentBuffer>>,
  line: number,
  column: number,
  goalColumn?: number,
) {
  const { lines } = articleModel(buffer);
  const text = articleLineText(lines, line);
  const goal = goalColumn ?? visualColumnOf(text, column);
  workspaceStore.getState().patchBuffer(buffer.id, {
    cursor: line,
    column,
    goalColumn: goal,
  });
  const windowId = getFocusedLeaf()?.id;
  if (windowId) {
    rememberWindowPoint(windowId, buffer.id, {
      cursor: line,
      column,
      goalColumn: goal,
    });
  }
}

/** Strict neighbour lookup: unlike `nextVisibleLine`, does not wrap at edges. */
function adjacentVisibleLine(
  lines: ReturnType<typeof parseArticleSource>,
  hidden: Set<number>,
  from: number,
  direction: 1 | -1,
): number {
  for (let index = from + direction; index >= 0 && index < lines.length; index += direction) {
    if (!hidden.has(index)) return index;
  }
  return from;
}

function articleLineText(
  lines: ReturnType<typeof parseArticleSource>,
  index: number,
): string {
  return lines[index]?.text ?? "";
}

function isWordChar(char: string | undefined): boolean {
  return Boolean(char && /[\p{L}\p{N}_]/u.test(char));
}

function moveArticlePoint(
  buffer: NonNullable<ReturnType<typeof getCurrentBuffer>>,
  direction: 1 | -1,
) {
  const { lines, hidden } = articleModel(buffer);
  const point = effectivePoint(getFocusedLeaf()?.id, buffer);
  const from = Math.min(Math.max(0, point.cursor), Math.max(0, lines.length - 1));
  const next = adjacentVisibleLine(lines, hidden, from, direction);
  if (next === from) {
    workspaceStore
      .getState()
      .pushMessage(direction > 0 ? "End of buffer" : "Beginning of buffer", "hint");
    return;
  }
  const goalVisual = point.goalColumn;
  const column = charIndexForVisualColumn(articleLineText(lines, next), goalVisual);
  patchArticlePoint(buffer, next, column, goalVisual);
}

function articleEdge(buffer: NonNullable<ReturnType<typeof getCurrentBuffer>>, end: boolean) {
  const { lines, hidden } = articleModel(buffer);
  const index = firstVisibleLine(lines, hidden, end);
  patchArticlePoint(
    buffer,
    index,
    end ? charCount(articleLineText(lines, index)) : 0,
  );
}

function articleHeading(
  buffer: NonNullable<ReturnType<typeof getCurrentBuffer>>,
  direction: 1 | -1,
): boolean {
  const { lines, hidden } = articleModel(buffer);
  const from = effectivePoint(getFocusedLeaf()?.id, buffer).cursor;
  if (direction > 0) {
    const next = lines.find(
      (line) => line.kind === "heading" && line.index > from && !hidden.has(line.index),
    );
    if (!next) return false;
    patchArticlePoint(buffer, next.index, 0);
    return true;
  }
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];
    if (line.kind === "heading" && line.index < from && !hidden.has(line.index)) {
      patchArticlePoint(buffer, line.index, 0);
      return true;
    }
  }
  patchArticlePoint(buffer, 0, 0);
  return true;
}

function selectedArticleLine(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    ".window-pane.is-focused .emacs-buffer-line[data-selected='true']",
  );
}

function currentArticleState() {
  const buffer = getCurrentBuffer();
  if (!buffer || !isArticleBuffer(buffer)) return null;
  const { lines, hidden } = articleModel(buffer);
  // Overlay the focused window's point: commands act on *this window's*
  // point, not on the buffer-global one another window may have moved.
  const point = effectivePoint(getFocusedLeaf()?.id, buffer);
  return {
    buffer: { ...buffer, cursor: point.cursor, column: point.column, goalColumn: point.goalColumn },
    lines,
    hidden,
  };
}

/** Like `currentArticleState`, but explains itself when the mode is wrong. */
function articleStateOrWarn() {
  const state = currentArticleState();
  if (!state) {
    workspaceStore
      .getState()
      .pushMessage("This command needs a text buffer", "hint");
  }
  return state;
}

function moveArticlePointFromCommand(direction: 1 | -1) {
  const buffer = getCurrentBuffer();
  if (!buffer || !isArticleBuffer(buffer)) {
    workspaceStore.getState().pushMessage("This command needs a text buffer", "hint");
    return;
  }
  moveArticlePoint(buffer, direction);
}

export function registerNavigationCommands(registry: CommandRegistry): void {
  registry.register({
    name: "forward-item",
    description: "Move to the next item in the current listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) {
        noBuffer();
        return;
      }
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
        if (buffer.search.hits.length === 0) {
          workspaceStore.getState().pushMessage("No search results to move through", "hint");
          return;
        }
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
        return;
      }
      noMovableItems(buffer.name);
    },
  });

  registry.register({
    name: "backward-item",
    description: "Move to the previous item in the current listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) {
        noBuffer();
        return;
      }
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
        if (buffer.search.hits.length === 0) {
          workspaceStore.getState().pushMessage("No search results to move through", "hint");
          return;
        }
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
        return;
      }
      noMovableItems(buffer.name);
    },
  });

  registry.register({
    name: "first-item",
    description: "Move to the first item in the current listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) {
        noBuffer();
        return;
      }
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
        return;
      }
      noMovableItems(buffer.name);
    },
  });

  registry.register({
    name: "last-item",
    description: "Move to the last item in the current listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) {
        noBuffer();
        return;
      }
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
        return;
      }
      noMovableItems(buffer.name);
    },
  });

  registry.register({
    name: "open-this-item",
    description: "Open the item at point",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) {
        noBuffer();
        return;
      }
      const listing = buffer.listing;

      if (isArticleBuffer(buffer)) {
        const line = selectedArticleLine();
        const column = effectivePoint(getFocusedLeaf()?.id, buffer).column;
        const action = line
          ? [...line.querySelectorAll<HTMLElement>("[data-emacs-action]")].find((element) => {
              const start = Number(element.dataset.spanStart ?? -1);
              const end = Number(element.dataset.spanEnd ?? -1);
              return column >= start && column < end;
            })
          : undefined;
        if (action) {
          action.click();
          return;
        }
        workspaceStore.getState().pushMessage("No link at point", "hint");
        return;
      }

      if (buffer.directory) {
        const entry = selectedDirectoryEntry(buffer.directory);
        if (!entry) {
          workspaceStore.getState().pushMessage("No file at point", "hint");
          return;
        }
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
        if (!activateListingItem(listing.items[listing.cursor])) {
          workspaceStore.getState().pushMessage("Nothing to open at point", "hint");
        }
        return;
      }

      if (buffer.graph) {
        const node = selectedGraphNode(buffer.graph);
        if (node) {
          if (!openRoutePath(node.route)) {
            workspaceStore
              .getState()
              .pushMessage(`Cannot open route: ${node.route}`, "error");
          }
        } else {
          workspaceStore.getState().pushMessage("No node at point", "hint");
        }
        return;
      }

      if (buffer.todo) {
        const todo = selectedTodo(buffer);
        if (todo) openTodo(todo);
        else workspaceStore.getState().pushMessage("No task at point", "hint");
        return;
      }

      if (buffer.type === "keymap") {
        void registry.invoke("rebind-key-at-point");
        return;
      }

      if (buffer.type === "dashboard") {
        const post = recentPosts(workspaceStore.getState().posts)[buffer.cursor ?? 0];
        if (post) openPath(post.path);
        else workspaceStore.getState().pushMessage("No article at point", "hint");
        return;
      }

      workspaceStore
        .getState()
        .pushMessage(`Nothing to open in ${buffer.name}`, "hint");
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
      if (item?.action?.type !== "buffer") {
        workspaceStore.getState().pushMessage("No buffer at point", "hint");
        return;
      }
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
      if (!buffer?.listing || buffer.type !== "buffer-list") {
        workspaceStore.getState().pushMessage("Not in a buffer list", "hint");
        return;
      }
      const item = buffer.listing.items[buffer.listing.cursor];
      if (item?.action?.type !== "buffer") {
        workspaceStore.getState().pushMessage("No buffer at point", "hint");
        return;
      }
      const marks = (buffer.listing.marks ?? []).filter((id) => id !== item.action!.value);
      patchListing(buffer.id, { marks });
      workspaceStore.getState().pushMessage(`Unmarked ${item.label}`, "info");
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
      if (!buffer?.directory) {
        workspaceStore.getState().pushMessage("Not in Dired", "hint");
        return;
      }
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
      if (!buffer?.directory) {
        workspaceStore.getState().pushMessage("Not in Dired", "hint");
        return;
      }
      refreshDirectoryBuffer(buffer.id);
      workspaceStore.getState().pushMessage(`Refreshed ${buffer.directory.path}`, "success");
    },
  });

  registry.register({
    name: "filter-directory",
    description: "Filter the current directory listing",
    async run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.directory) {
        workspaceStore.getState().pushMessage("Not in Dired", "hint");
        return;
      }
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
      if (!scrollLines(1)) {
        workspaceStore.getState().pushMessage("No scrollable buffer at point", "hint");
      }
    },
  });

  registry.register({
    name: "scroll-line-up",
    description: "Scroll up one line",
    run() {
      if (!scrollLines(-1)) {
        workspaceStore.getState().pushMessage("No scrollable buffer at point", "hint");
      }
    },
  });

  registry.register({
    name: "scroll-page-down",
    description: "Scroll down one page",
    run() {
      if (!scrollPage(1)) {
        workspaceStore.getState().pushMessage("No scrollable buffer at point", "hint");
      }
    },
  });

  registry.register({
    name: "scroll-page-up",
    description: "Scroll up one page",
    run() {
      if (!scrollPage(-1)) {
        workspaceStore.getState().pushMessage("No scrollable buffer at point", "hint");
      }
    },
  });

  registry.register({
    name: "scroll-to-top",
    description: "Go to the beginning of the buffer",
    run() {
      if (!scrollEdge("top")) {
        workspaceStore.getState().pushMessage("No scrollable buffer at point", "hint");
      }
    },
  });

  registry.register({
    name: "scroll-to-bottom",
    description: "Go to the end of the buffer",
    run() {
      if (!scrollEdge("bottom")) {
        workspaceStore.getState().pushMessage("No scrollable buffer at point", "hint");
      }
    },
  });

  registry.register({
    name: "forward-char",
    description: "Move point forward one character",
    run() {
      const state = currentArticleState();
      if (!state) {
        workspaceStore.getState().pushMessage("This command needs a text buffer", "hint");
        return;
      }
      const { buffer, lines, hidden } = state;
      const index = Math.min(Math.max(0, buffer.cursor ?? 0), Math.max(0, lines.length - 1));
      const text = articleLineText(lines, index);
      const length = charCount(text);
      const column = Math.min(Math.max(0, buffer.column ?? 0), length);
      if (column < length) {
        patchArticlePoint(buffer, index, column + 1);
        return;
      }
      const next = adjacentVisibleLine(lines, hidden, index, 1);
      if (next === index) {
        workspaceStore.getState().pushMessage("End of buffer", "hint");
        return;
      }
      patchArticlePoint(buffer, next, 0);
    },
  });

  registry.register({
    name: "backward-char",
    description: "Move point backward one character",
    run() {
      const state = currentArticleState();
      if (!state) {
        workspaceStore.getState().pushMessage("This command needs a text buffer", "hint");
        return;
      }
      const { buffer, lines, hidden } = state;
      const index = Math.min(Math.max(0, buffer.cursor ?? 0), Math.max(0, lines.length - 1));
      const column = Math.min(Math.max(0, buffer.column ?? 0), charCount(articleLineText(lines, index)));
      if (column > 0) {
        patchArticlePoint(buffer, index, column - 1);
        return;
      }
      const previous = adjacentVisibleLine(lines, hidden, index, -1);
      if (previous === index) {
        workspaceStore.getState().pushMessage("Beginning of buffer", "hint");
        return;
      }
      patchArticlePoint(buffer, previous, charCount(articleLineText(lines, previous)));
    },
  });

  registry.register({
    name: "next-line",
    description: "Move point to the next line",
    run() {
      moveArticlePointFromCommand(1);
    },
  });

  registry.register({
    name: "previous-line",
    description: "Move point to the previous line",
    run() {
      moveArticlePointFromCommand(-1);
    },
  });

  registry.register({
    name: "move-beginning-of-line",
    description: "Move point to the beginning of the line",
    run() {
      const state = articleStateOrWarn();
      if (!state) return;
      const { buffer, lines } = state;
      const index = Math.min(Math.max(0, buffer.cursor ?? 0), Math.max(0, lines.length - 1));
      patchArticlePoint(buffer, index, 0);
    },
  });

  registry.register({
    name: "move-end-of-line",
    description: "Move point to the end of the line",
    run() {
      const state = articleStateOrWarn();
      if (!state) return;
      const { buffer, lines } = state;
      const index = Math.min(Math.max(0, buffer.cursor ?? 0), Math.max(0, lines.length - 1));
      patchArticlePoint(buffer, index, charCount(articleLineText(lines, index)));
    },
  });

  registry.register({
    name: "forward-word",
    description: "Move point forward one word",
    run() {
      const state = articleStateOrWarn();
      if (!state) return;
      const { buffer, lines, hidden } = state;
      let index = Math.min(Math.max(0, buffer.cursor ?? 0), Math.max(0, lines.length - 1));
      let column = Math.min(Math.max(0, buffer.column ?? 0), charCount(articleLineText(lines, index)));
      for (;;) {
        const text = articleLineText(lines, index);
        let position = column;
        while (position < charCount(text) && !isWordChar(charAt(text, position))) position += 1;
        if (position < charCount(text)) {
          while (position < charCount(text) && isWordChar(charAt(text, position))) position += 1;
          patchArticlePoint(buffer, index, position);
          return;
        }
        const next = adjacentVisibleLine(lines, hidden, index, 1);
        if (next === index) {
          patchArticlePoint(buffer, index, charCount(text));
          workspaceStore.getState().pushMessage("End of buffer", "hint");
          return;
        }
        index = next;
        column = 0;
      }
    },
  });

  registry.register({
    name: "forward-word-start",
    description: "Move point to the start of the next word (evil w)",
    run() {
      const state = articleStateOrWarn();
      if (!state) return;
      const { buffer, lines, hidden } = state;
      let index = Math.min(Math.max(0, buffer.cursor ?? 0), Math.max(0, lines.length - 1));
      let column = Math.min(Math.max(0, buffer.column ?? 0), charCount(articleLineText(lines, index)));
      for (;;) {
        const text = articleLineText(lines, index);
        let position = column;
        // Leave the word under point, then skip the gap to the next word.
        while (position < charCount(text) && isWordChar(charAt(text, position))) position += 1;
        while (position < charCount(text) && !isWordChar(charAt(text, position))) position += 1;
        if (position < charCount(text)) {
          patchArticlePoint(buffer, index, position);
          return;
        }
        const next = adjacentVisibleLine(lines, hidden, index, 1);
        if (next === index) {
          patchArticlePoint(buffer, index, charCount(text));
          workspaceStore.getState().pushMessage("End of buffer", "hint");
          return;
        }
        index = next;
        column = 0;
      }
    },
  });

  registry.register({
    name: "backward-word",
    description: "Move point backward one word",
    run() {
      const state = articleStateOrWarn();
      if (!state) return;
      const { buffer, lines, hidden } = state;
      let index = Math.min(Math.max(0, buffer.cursor ?? 0), Math.max(0, lines.length - 1));
      let column = Math.min(Math.max(0, buffer.column ?? 0), charCount(articleLineText(lines, index)));
      for (;;) {
        const text = articleLineText(lines, index);
        let position = column;
        while (position > 0 && !isWordChar(charAt(text, position - 1))) position -= 1;
        if (position > 0) {
          while (position > 0 && isWordChar(charAt(text, position - 1))) position -= 1;
          patchArticlePoint(buffer, index, position);
          return;
        }
        const previous = adjacentVisibleLine(lines, hidden, index, -1);
        if (previous === index) {
          patchArticlePoint(buffer, index, 0);
          workspaceStore.getState().pushMessage("Beginning of buffer", "hint");
          return;
        }
        index = previous;
        column = charCount(articleLineText(lines, index));
      }
    },
  });

  registry.register({
    name: "beginning-of-buffer",
    description: "Move point to the beginning of the buffer",
    run() {
      const state = articleStateOrWarn();
      if (!state) return;
      articleEdge(state.buffer, false);
    },
  });

  registry.register({
    name: "end-of-buffer",
    description: "Move point to the end of the buffer",
    run() {
      const state = articleStateOrWarn();
      if (!state) return;
      articleEdge(state.buffer, true);
    },
  });

  registry.register({
    name: "toggle-line-numbers",
    description: "Toggle display-line-numbers-mode in the current buffer",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) {
        noBuffer();
        return;
      }
      const next = !(buffer.displayLineNumbers ?? false);
      workspaceStore.getState().patchBuffer(buffer.id, { displayLineNumbers: next });
      workspaceStore
        .getState()
        .pushMessage(
          `Line numbers ${next ? "on" : "off"} in ${buffer.name}`,
          "info",
        );
    },
  });

  registry.register({
    name: "toggle-truncate-lines",
    description: "Toggle truncate-lines in the current buffer (clip long lines instead of wrapping)",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) {
        noBuffer();
        return;
      }
      const next = !(buffer.truncateLines ?? false);
      workspaceStore.getState().patchBuffer(buffer.id, { truncateLines: next });
      workspaceStore
        .getState()
        .pushMessage(
          `Truncate lines ${next ? "on" : "off"} in ${buffer.name} (SPC t l)`,
          "info",
        );
    },
  });

  registry.register({
    name: "self-insert-command",
    description: "Insert a character (read-only buffers signal an error)",
    run() {
      const buffer = getCurrentBuffer();
      const name = buffer?.name ?? "*scratch*";
      workspaceStore.getState().pushMessage(`Buffer is read-only: #<buffer ${name}>`, "error");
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
      if (!articleHeading(buffer, -1)) {
        workspaceStore.getState().pushMessage("No previous heading", "hint");
      }
    },
  });
}
