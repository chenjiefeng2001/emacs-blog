import type { ListingData, ListingItem, PostMeta } from "@/shared/types";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  categoryCounts,
  postsByCategory,
  postsByTag,
  publishedPosts,
  tagCounts,
} from "@/content/selectors";
import {
  ensureBuffer,
  patchListing,
  showBuffer,
} from "@/runtime/buffer/bufferManager";

function postItem(post: PostMeta): ListingItem {
  return {
    label: post.title,
    description: post.description,
    meta: `${post.date} · ${post.format === "org" ? "Org" : "MD"} · ${post.category}${
      post.tags.length ? ` · ${post.tags.join(", ")}` : ""
    }`,
    route: post.route,
    path: post.path,
  };
}

function ensureListing(
  key: string,
  title: string,
  subtitle: string,
  items: ListingItem[],
  emptyText = "Nothing here yet.",
): string {
  const id = ensureBuffer({
    key: `listing:${key}`,
    name: `*${title}*`,
    type: "listing",
    listing: { title, subtitle, items, cursor: 0, emptyText },
  });
  const existing = workspaceStore.getState().buffers[id];
  if (existing) {
    const cursor = Math.min(existing.listing?.cursor ?? 0, Math.max(0, items.length - 1));
    workspaceStore.getState().patchBuffer(id, {
      listing: { title, subtitle, items, cursor, emptyText },
      name: `*${title}*`,
    });
  }
  return id;
}

export function openListing(input: {
  key: string;
  title: string;
  subtitle: string;
  items: ListingItem[];
  emptyText?: string;
  announce?: string;
}): string {
  const id = ensureListing(
    input.key,
    input.title,
    input.subtitle,
    input.items,
    input.emptyText,
  );
  showBuffer(id);
  if (input.announce) workspaceStore.getState().pushMessage(input.announce, "info");
  return id;
}

export function openArchive(): string {
  const posts = publishedPosts(workspaceStore.getState().posts);
  return openListing({
    key: "archive",
    title: "Archive",
    subtitle: `${posts.length} published article(s), newest first`,
    items: posts.map(postItem),
    announce: "Archive",
  });
}

export function openCategories(): string {
  const posts = workspaceStore.getState().posts;
  const categories = categoryCounts(posts);
  return openListing({
    key: "categories",
    title: "Categories",
    subtitle: "RET opens a category listing",
    items: categories.map(([category, count]) => ({
      label: category,
      description: `${count} article${count === 1 ? "" : "s"}`,
      action: { type: "category", value: category },
    })),
    announce: "Categories",
  });
}

export function openTags(): string {
  const tags = tagCounts(workspaceStore.getState().posts);
  return openListing({
    key: "tags",
    title: "Tags",
    subtitle: "RET opens articles with this tag",
    items: tags.map(([tag, count]) => ({
      label: tag,
      description: `${count} article${count === 1 ? "" : "s"}`,
      action: { type: "tag", value: tag },
    })),
    announce: "Tags",
  });
}

export function openCategoryListing(category: string): string {
  const posts = postsByCategory(workspaceStore.getState().posts, category);
  return openListing({
    key: `category:${category}`,
    title: `Category: ${category}`,
    subtitle: `${posts.length} article(s)`,
    items: posts.map(postItem),
    announce: `Category: ${category}`,
  });
}

export function openTagListing(tag: string): string {
  const posts = postsByTag(workspaceStore.getState().posts, tag);
  return openListing({
    key: `tag:${tag.toLowerCase()}`,
    title: `Tag: ${tag}`,
    subtitle: `${posts.length} article(s)`,
    items: posts.map(postItem),
    emptyText: `No articles tagged "${tag}".`,
    announce: `Tag: ${tag}`,
  });
}

export function openRecentFiles(): string {
  const history = preferenceStore.getState().history.slice(0, 40);
  return openListing({
    key: "recent-files",
    title: "Recent Files",
    subtitle: "Most recently opened articles",
    items: history.map((entry) => ({
      label: entry.title,
      description: entry.path,
      meta: new Date(entry.at).toLocaleString(),
      path: entry.path,
      route: entry.route,
    })),
    emptyText: "No reading history yet.",
    announce: "Recent files",
  });
}

export function openBookmarks(): string {
  const bookmarks = preferenceStore.getState().bookmarks;
  return openListing({
    key: "bookmarks",
    title: "Bookmarks",
    subtitle: "Saved in this browser",
    items: bookmarks.map((bookmark) => ({
      label: bookmark.name,
      description: bookmark.path,
      meta: new Date(bookmark.createdAt).toLocaleDateString(),
      path: bookmark.path,
      route: bookmark.route,
    })),
    emptyText: "No bookmarks yet. Use C-x r m in an article.",
    announce: "Bookmarks",
  });
}

export function openBacklinks(post: {
  title: string;
  backlinks: Array<{ title: string; path: string; route: string }>;
}): string {
  return openListing({
    key: `backlinks:${post.title}`,
    title: `Backlinks: ${post.title}`,
    subtitle: `${post.backlinks.length} article(s) link here`,
    items: post.backlinks.map((link) => ({
      label: link.title,
      description: link.path,
      path: link.path,
      route: link.route,
    })),
    emptyText: "No backlinks yet.",
    announce: "Backlinks",
  });
}

export function openTitleSearch(query: string): string {
  const normalized = query.trim().toLowerCase();
  const posts = publishedPosts(workspaceStore.getState().posts).filter((post) =>
    post.title.toLowerCase().includes(normalized),
  );
  return openListing({
    key: `title:${normalized}`,
    title: `Titles: ${query}`,
    subtitle: `${posts.length} match(es)`,
    items: posts.map(postItem),
    emptyText: `No titles matching "${query}".`,
    announce: `Title search: ${query}`,
  });
}

export function patchListingCursor(bufferId: string, cursor: number) {
  const buffer = workspaceStore.getState().buffers[bufferId];
  if (!buffer?.listing) return;
  const limit = buffer.listing.items.length;
  patchListing(bufferId, {
    cursor: limit === 0 ? 0 : Math.min(limit - 1, Math.max(0, cursor)),
  });
}

export function listingData(bufferId: string): ListingData | undefined {
  return workspaceStore.getState().buffers[bufferId]?.listing;
}
