import type { PostMeta } from "@/shared/types";

export function publishedPosts(posts: PostMeta[]): PostMeta[] {
  return posts.filter((post) => !post.draft);
}

export function recentPosts(posts: PostMeta[], limit = 8): PostMeta[] {
  return publishedPosts(posts).slice(0, limit);
}

export function findPostByRoute(posts: PostMeta[], route: string): PostMeta | undefined {
  return posts.find((post) => post.route === route);
}

export function findPostByPath(posts: PostMeta[], path: string): PostMeta | undefined {
  return posts.find((post) => post.path === path);
}

export function tagCounts(posts: PostMeta[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const post of publishedPosts(posts)) {
    for (const tag of post.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function categoryCounts(posts: PostMeta[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const post of publishedPosts(posts)) {
    counts.set(post.category, (counts.get(post.category) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

export function postsByTag(posts: PostMeta[], tag: string): PostMeta[] {
  const query = tag.toLowerCase();
  return publishedPosts(posts).filter((post) =>
    post.tags.some((entry) => entry.toLowerCase() === query),
  );
}

export function postsByCategory(posts: PostMeta[], category: string): PostMeta[] {
  return publishedPosts(posts).filter((post) => post.category === category);
}

export function groupByYear(posts: PostMeta[]): Array<{ year: string; posts: PostMeta[] }> {
  const groups = new Map<string, PostMeta[]>();
  for (const post of publishedPosts(posts)) {
    const year = post.date.slice(0, 4);
    groups.set(year, [...(groups.get(year) ?? []), post]);
  }
  return [...groups.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, entries]) => ({ year, posts: entries }));
}
