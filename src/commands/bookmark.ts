import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { getCurrentBuffer, openPath } from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import { openBookmarks, openBacklinks } from "@/features/listingService";
import { ensurePost } from "@/features/postService";

export function registerBookmarkCommands(registry: CommandRegistry): void {
  registry.register({
    name: "add-bookmark",
    description: "Bookmark the current article",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer || (buffer.type !== "markdown" && buffer.type !== "org") || !buffer.path || !buffer.route) {
        workspaceStore.getState().pushMessage("Open an article before bookmarking", "hint");
        return;
      }
      const name = buffer.post?.title ?? buffer.name.replace(/\.(md|org)$/, "");
      preferenceStore.getState().addBookmark({
        id: `bm-${Date.now()}`,
        name,
        path: buffer.path,
        route: buffer.route,
        createdAt: Date.now(),
      });
      workspaceStore.getState().pushMessage(`Bookmarked: ${name}`, "success");
    },
  });

  registry.register({
    name: "remove-bookmark",
    description: "Remove the bookmark for the current article",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.path) {
        workspaceStore.getState().pushMessage("No article at point", "hint");
        return;
      }
      const exists = preferenceStore
        .getState()
        .bookmarks.some((bookmark) => bookmark.path === buffer.path);
      if (!exists) {
        workspaceStore.getState().pushMessage("This article is not bookmarked", "hint");
        return;
      }
      preferenceStore.getState().removeBookmark(buffer.path);
      workspaceStore.getState().pushMessage(`Bookmark removed: ${buffer.name}`, "success");
    },
  });

  registry.register({
    name: "list-bookmarks",
    description: "Show all bookmarks",
    run() {
      openBookmarks();
    },
  });

  registry.register({
    name: "open-bookmark",
    description: "Jump to a bookmark",
    args: [{ name: "bookmark", prompt: "Bookmark: ", kind: "bookmark" }],
    run(args) {
      if (!args[0]) {
        workspaceStore.getState().pushMessage("No bookmark chosen", "hint");
        return;
      }
      const exists = preferenceStore.getState().bookmarks.some((bookmark) => bookmark.path === args[0]);
      if (!exists) {
        workspaceStore.getState().pushMessage("Bookmark no longer exists", "hint");
        return;
      }
      openPath(args[0]);
    },
  });

  registry.register({
    name: "backlinks",
    description: "Show articles that link to the current article",
    async run() {
      const buffer = getCurrentBuffer();
      if (!buffer || (buffer.type !== "markdown" && buffer.type !== "org")) {
        workspaceStore.getState().pushMessage("Open an article to see backlinks", "hint");
        return;
      }
      const post = await ensurePost(buffer);
      openBacklinks(post);
    },
  });
}
