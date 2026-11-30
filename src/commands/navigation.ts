import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { workspaceStore } from "@/stores/workspaceStore";
import {
  ensureBufferList,
  getCurrentBuffer,
  killBuffer,
  openPath,
  patchDirectory,
  patchListing,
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
import { recentPosts } from "@/content/selectors";
import {
  scrollEdge,
  scrollLines,
  scrollPage,
  scrollToHeading,
} from "@/runtime/window/scrolling";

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

export function registerNavigationCommands(registry: CommandRegistry): void {
  registry.register({
    name: "forward-item",
    description: "Move to the next item in the current listing",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) return;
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
      if (buffer.type === "dashboard") {
        const limit = recentPosts(workspaceStore.getState().posts).length;
        moveCursor(buffer.id, -1, limit, buffer.cursor ?? 0, (cursor) =>
          workspaceStore.getState().patchBuffer(buffer.id, { cursor }),
        );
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

      if (buffer.type === "dashboard") {
        const post = recentPosts(workspaceStore.getState().posts)[buffer.cursor ?? 0];
        if (post) openPath(post.path);
      }
    },
  });

  registry.register({
    name: "kill-this-item",
    description: "Kill the buffer at point in the buffer list",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer || buffer.type !== "buffer-list") {
        workspaceStore.getState().pushMessage("Not in a buffer list", "hint");
        return;
      }
      const item = buffer.listing?.items[buffer.listing.cursor];
      if (item?.action?.type === "buffer") {
        killBuffer(item.action.value);
        const id = ensureBufferList();
        showBuffer(id);
      }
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
    description: "Scroll to the next heading",
    run() {
      if (!scrollToHeading(1)) {
        workspaceStore.getState().pushMessage("No next heading", "hint");
      }
    },
  });

  registry.register({
    name: "markdown-previous-heading",
    description: "Scroll to the previous heading",
    run() {
      if (!scrollToHeading(-1)) {
        workspaceStore.getState().pushMessage("No previous heading", "hint");
      }
    },
  });
}
