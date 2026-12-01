import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { getCurrentBuffer } from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import {
  openArchive,
  openCategories,
  openTags,
  openTitleSearch,
  openTagListing,
  openCategoryListing,
} from "@/features/listingService";
import { runSearch, runSearchInPost } from "@/features/searchService";
import { ensurePost } from "@/features/postService";

export function registerSearchCommands(registry: CommandRegistry): void {
  registry.register({
    name: "search-blog",
    description: "Full-text search across every published article",
    args: [{ name: "query", prompt: "Search: ", kind: "text" }],
    run(args) {
      void runSearch(args[0] ?? "");
    },
  });

  registry.register({
    name: "search-tag",
    description: "List articles with a tag",
    args: [{ name: "tag", prompt: "Tag: ", kind: "tag" }],
    run(args) {
      if (args[0]) openTagListing(args[0]);
    },
  });

  registry.register({
    name: "search-category",
    description: "List articles in a category",
    args: [{ name: "category", prompt: "Category: ", kind: "category" }],
    run(args) {
      if (args[0]) openCategoryListing(args[0]);
    },
  });

  registry.register({
    name: "search-title",
    description: "Find articles by title",
    args: [{ name: "query", prompt: "Title contains: ", kind: "text" }],
    run(args) {
      openTitleSearch(args[0] ?? "");
    },
  });

  registry.register({
    name: "search-current-buffer",
    description: "Search inside the current article",
    args: [{ name: "query", prompt: "Search in buffer: ", kind: "text" }],
    async run(args) {
      const buffer = getCurrentBuffer();
      if (!buffer || (buffer.type !== "markdown" && buffer.type !== "org")) {
        workspaceStore.getState().pushMessage("Current buffer is not an article", "hint");
        return;
      }
      const post = await ensurePost(buffer);
      await runSearchInPost(post, args[0] ?? "");
    },
  });

  registry.register({
    name: "blog-archive",
    description: "All articles, newest first",
    run() {
      openArchive();
    },
  });

  registry.register({
    name: "blog-categories",
    description: "Browse articles by category",
    run() {
      openCategories();
    },
  });

  registry.register({
    name: "blog-tags",
    description: "Browse articles by tag",
    run() {
      openTags();
    },
  });
}
