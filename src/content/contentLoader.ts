import MiniSearch from "minisearch";
import { encodeRoute } from "@/shared/paths";
import { SEARCH_OPTIONS, makeSnippet } from "@/shared/tokenizer";
import type {
  BuildInfo,
  CompiledPost,
  FileNode,
  PostMeta,
  SearchHit,
} from "@/shared/types";
import { workspaceStore } from "@/stores/workspaceStore";
import { generatedUrl } from "./base";

const postCache = new Map<string, Promise<CompiledPost>>();
let bootstrapPromise: Promise<BootstrapData> | null = null;

export interface BootstrapData {
  filesystem: FileNode;
  posts: PostMeta[];
  build: BuildInfo | null;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`Request failed: ${url} (HTTP ${response.status})`);
  }
  return (await response.json()) as T;
}

export function loadBootstrapData(): Promise<BootstrapData> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const [filesystem, posts, build] = await Promise.all([
        fetchJson<FileNode>(generatedUrl("filesystem.json")),
        fetchJson<PostMeta[]>(generatedUrl("posts.json")),
        fetchJson<BuildInfo>(generatedUrl("build.json")).catch(() => null),
      ]);
      return { filesystem, posts, build };
    })().catch((error) => {
      bootstrapPromise = null;
      throw error;
    });
  }
  return bootstrapPromise;
}

function postJsonRelative(route: string): string {
  const trimmed = route.replace(/^\/+/, "").replace(/\/+$/, "");
  return trimmed === "" ? "index" : trimmed;
}

export function loadPost(route: string): Promise<CompiledPost> {
  const normalized = route.startsWith("/") ? route : `/${route}`;
  const cached = postCache.get(normalized);
  if (cached) return cached;

  const relative = encodeRoute(postJsonRelative(normalized));
  const promise = fetchJson<CompiledPost>(generatedUrl(`posts/${relative}.json`)).catch(
    (error) => {
      postCache.delete(normalized);
      throw error;
    },
  );
  postCache.set(normalized, promise);
  return promise;
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

let searchIndexPromise: Promise<MiniSearch> | null = null;

export function getSearchIndex(): Promise<MiniSearch> {
  if (!searchIndexPromise) {
    searchIndexPromise = (async () => {
      const response = await fetch(generatedUrl("search-index.json"), { cache: "force-cache" });
      if (!response.ok) throw new Error(`Search index failed (HTTP ${response.status})`);
      const text = await response.text();
      return MiniSearch.loadJSON(text, SEARCH_OPTIONS);
    })().catch((error) => {
      searchIndexPromise = null;
      throw error;
    });
  }
  return searchIndexPromise;
}

function hitFromResult(result: Record<string, unknown>): SearchHit {
  const tags = result.tags;
  return {
    id: String(result.id ?? ""),
    title: String(result.title ?? "Untitled"),
    path: String(result.path ?? ""),
    route: String(result.route ?? ""),
    date: result.date ? String(result.date) : undefined,
    tags: Array.isArray(tags)
      ? tags.map(String)
      : String(tags ?? "")
          .split(/\s+/)
          .filter(Boolean),
    description: String(result.description ?? ""),
    score: typeof result.score === "number" ? result.score : undefined,
  };
}

function fallbackSearch(posts: PostMeta[], query: string): SearchHit[] {
  const haystack = query.trim().toLowerCase();
  if (!haystack) return [];
  const terms = haystack.split(/\s+/).filter(Boolean);
  const scored = posts
    .filter((post) => !post.draft)
    .map((post) => {
      const text = [post.title, post.description, post.tags.join(" "), post.category]
        .join(" ")
        .toLowerCase();
      const score = terms.reduce((total, term) => {
        if (!text.includes(term)) return total - 100;
        return total + (post.title.toLowerCase().includes(term) ? 3 : 1);
      }, 0);
      return { post, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map(({ post, score }) => ({
    id: post.id,
    title: post.title,
    path: post.path,
    route: post.route,
    date: post.date,
    tags: post.tags,
    description: post.description,
    score,
  }));
}

export async function searchPosts(query: string): Promise<SearchHit[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const posts = workspaceStore.getState().posts;
  try {
    const index = await getSearchIndex();
    const results = index.search(trimmed, {
      fuzzy: 0.2,
      prefix: true,
      boost: { title: 3, tags: 2, description: 1.5, category: 1.2 },
    });
    return results.slice(0, 50).map((result) =>
      hitFromResult(result as unknown as Record<string, unknown>),
    );
  } catch (error) {
    console.warn("Search index unavailable, falling back to metadata scan", error);
    return fallbackSearch(posts, trimmed).slice(0, 50);
  }
}

/** Search inside one already-compiled article (C-x C-f style "current buffer"). */
export function searchWithinPost(post: CompiledPost, query: string): SearchHit[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];
  const text = post.html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const lower = text.toLowerCase();
  const terms = trimmed.split(/\s+/);
  if (!terms.every((term) => lower.includes(term))) return [];
  return [
    {
      id: post.id,
      title: post.title,
      path: post.path,
      route: post.route,
      date: post.date,
      tags: post.tags,
      description: makeSnippet(text, trimmed),
      score: 1,
    },
  ];
}
