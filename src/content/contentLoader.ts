import MiniSearch from "minisearch";
import { encodeRoute } from "@/shared/paths";
import { SEARCH_OPTIONS, makeSnippet } from "@/shared/tokenizer";
import type {
  BuildInfo,
  CompiledPost,
  FileNode,
  GraphData,
  PostMeta,
  SearchHit,
  TodoItem,
} from "@/shared/types";
import { workspaceStore } from "@/stores/workspaceStore";
import { matchPostFilters, parseSearchQuery } from "@/features/searchQuery";
import { generatedUrl } from "./base";

const postCache = new Map<string, Promise<CompiledPost>>();
let bootstrapPromise: Promise<BootstrapData> | null = null;

export interface BootstrapData {
  filesystem: FileNode;
  posts: PostMeta[];
  build: BuildInfo | null;
  todos: TodoItem[];
  graph: GraphData | null;
  /** Non-fatal load failures (optional datasets); surfaced in *Messages*. */
  warnings: string[];
}

export interface CodeFileData {
  path: string;
  language: string;
  html: string;
  lines: number;
  bytes: number;
  modified?: number;
}

const codeCache = new Map<string, Promise<CodeFileData>>();

export function loadCode(path: string): Promise<CodeFileData> {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const cached = codeCache.get(normalized);
  if (cached) return cached;

  const relative = encodeRoute(normalized.replace(/^\/+/, "")).replace(/^\/+/, "");
  const promise = fetchJson<CodeFileData>(generatedUrl(`code/${relative}.json`)).catch((error) => {
    codeCache.delete(normalized);
    throw error;
  });
  codeCache.set(normalized, promise);
  return promise;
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
      const warnings: string[] = [];
      // Optional datasets degrade instead of failing the boot, but the
      // degradation is recorded and reported — never silently swallowed.
      const optional = async <T>(name: string, fallback: T, load: () => Promise<T>): Promise<T> => {
        try {
          return await load();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.warn(`Optional content dataset ${name} unavailable`, error);
          warnings.push(`${name} unavailable (${message}); continuing without it`);
          return fallback;
        }
      };
      const [filesystem, posts, build, todos, graph] = await Promise.all([
        fetchJson<FileNode>(generatedUrl("filesystem.json")),
        fetchJson<PostMeta[]>(generatedUrl("posts.json")),
        optional("build.json", null, () => fetchJson<BuildInfo>(generatedUrl("build.json"))),
        optional("todos.json", [] as TodoItem[], () =>
          fetchJson<TodoItem[]>(generatedUrl("todos.json")),
        ),
        optional("graph.json", null, () => fetchJson<GraphData>(generatedUrl("graph.json"))),
      ]);
      return { filesystem, posts, build, todos, graph, warnings };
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
    format: result.format === "org" ? "org" : "markdown",
    category: result.category ? String(result.category) : undefined,
    todoCount: typeof result.todoCount === "number" ? result.todoCount : undefined,
    openTodoCount:
      typeof result.openTodoCount === "number" ? result.openTodoCount : undefined,
  };
}

function postToHit(post: PostMeta, score = 1): SearchHit {
  return {
    id: post.id,
    title: post.title,
    path: post.path,
    route: post.route,
    date: post.date,
    tags: post.tags,
    description: post.description,
    score,
    format: post.format ?? "markdown",
    category: post.category,
    todoCount: post.todoCount,
    openTodoCount: post.openTodoCount,
  };
}

function fallbackSearch(posts: PostMeta[], query: string): SearchHit[] {
  const haystack = query.trim().toLowerCase();
  if (!haystack) return posts.map((post) => postToHit(post));
  const terms = haystack.split(/\s+/).filter(Boolean);
  const scored = posts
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

  return scored.map(({ post, score }) => postToHit(post, score));
}

let searchIndexWarned = false;

export async function searchPosts(query: string): Promise<SearchHit[]> {
  const parsed = parseSearchQuery(query);
  const posts = workspaceStore
    .getState()
    .posts.filter((post) => !post.draft && matchPostFilters(post, parsed.filters));

  if (!parsed.text) {
    return posts
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 100)
      .map((post) => postToHit(post));
  }

  try {
    const index = await getSearchIndex();
    searchIndexWarned = false;
    const results = index.search(parsed.text, {
      fuzzy: 0.2,
      prefix: true,
      boost: { title: 3, tags: 2, description: 1.5, category: 1.2 },
    });
    const allowed = new Set(posts.map((post) => post.path));
    return results
      .slice(0, 100)
      .map((result) => hitFromResult(result as unknown as Record<string, unknown>))
      .filter((hit) => allowed.has(hit.path))
      .slice(0, 50);
  } catch (error) {
    console.warn("Search index unavailable, falling back to metadata scan", error);
    if (!searchIndexWarned) {
      searchIndexWarned = true;
      workspaceStore
        .getState()
        .pushMessage(
          "Search index unavailable — falling back to a metadata scan (results may be less relevant)",
          "hint",
        );
    }
    return fallbackSearch(posts, parsed.text).slice(0, 50);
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
      format: post.format ?? "markdown",
      category: post.category,
      todoCount: post.todoCount,
      openTodoCount: post.openTodoCount,
    },
  ];
}
