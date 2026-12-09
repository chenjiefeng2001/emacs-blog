import { searchPosts, searchWithinPost } from "@/content/contentLoader";
import { hasFilters, parseSearchQuery } from "@/features/searchQuery";
import type { CompiledPost, SearchData, SearchHit, SearchKind } from "@/shared/types";
import { workspaceStore } from "@/stores/workspaceStore";
import {
  ensureBuffer,
  patchSearch,
  showBuffer,
} from "@/runtime/buffer/bufferManager";

function searchKey(kind: SearchKind, query: string, scope = ""): string {
  return `search:${kind}:${query.trim().toLowerCase()}:${scope}`;
}

function ensureSearchBuffer(
  kind: SearchKind,
  query: string,
  title: string,
  scope = "",
): string {
  const id = ensureBuffer({
    key: searchKey(kind, query, scope),
    name: "*Search*",
    type: "search",
    search: {
      kind,
      title,
      query,
      hits: [],
      cursor: 0,
    },
  });
  return id;
}

function loadingData(id: string, data: SearchData, loading: boolean) {
  workspaceStore.getState().patchBuffer(id, {
    loading,
    error: loading ? undefined : workspaceStore.getState().buffers[id]?.error,
    search: data,
  });
}

export async function runSearch(query: string, kind: SearchKind = "fulltext"): Promise<string> {
  const trimmed = query.trim();
  const title = kind === "current" ? "Search in buffer" : "Search Results";
  const id = ensureSearchBuffer(kind, trimmed, title);
  const state = workspaceStore.getState();
  const existingHits = state.buffers[id]?.search?.hits ?? [];

  const data: SearchData = {
    kind,
    title,
    query: trimmed,
    hits: existingHits,
    cursor: 0,
  };
  const parsed = parseSearchQuery(trimmed);
  const shouldSearch = Boolean(parsed.text || hasFilters(parsed.filters));
  loadingData(id, data, shouldSearch);
  showBuffer(id);

  if (!shouldSearch) {
    state.pushMessage(
      "Search: type a query or filter (tag:, category:, type:org, is:todo)",
      "hint",
    );
    return id;
  }

  try {
    const hits = await searchPosts(trimmed);
    const current = workspaceStore.getState();
    patchSearch(id, { hits, cursor: 0 });
    current.patchBuffer(id, {
      loading: false,
      search: {
        ...(current.buffers[id]?.search ?? data),
        hits,
        cursor: 0,
      },
    });
    current.pushMessage(
      hits.length === 0
        ? `No matches for "${trimmed}"`
        : `${hits.length} result${hits.length === 1 ? "" : "s"} for "${trimmed}"`,
      hits.length === 0 ? "hint" : "success",
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    workspaceStore.getState().patchBuffer(id, { loading: false, error: message });
    workspaceStore.getState().pushMessage(`Search failed: ${message}`, "error");
  }
  return id;
}

export async function rerunSearch(bufferId: string, query: string): Promise<void> {
  const state = workspaceStore.getState();
  const buffer = state.buffers[bufferId];
  if (!buffer) {
    state.pushMessage("Search buffer no longer exists", "error");
    return;
  }
  if (!buffer.search) {
    state.pushMessage(`Not a search buffer: ${buffer.name}`, "hint");
    return;
  }
  const trimmed = query.trim();
  const parsed = parseSearchQuery(trimmed);
  const shouldSearch = Boolean(parsed.text || hasFilters(parsed.filters));
  state.patchBuffer(bufferId, { loading: shouldSearch });
  patchSearch(bufferId, { query: trimmed, cursor: 0 });
  if (!shouldSearch) {
    state.patchBuffer(bufferId, { loading: false });
    state.pushMessage(
      "Search: type a query or filter (tag:, category:, type:org, is:todo)",
      "hint",
    );
    return;
  }

  try {
    const hits = await searchPosts(trimmed);
    const current = workspaceStore.getState();
    current.patchBuffer(bufferId, { loading: false });
    patchSearch(bufferId, { hits, cursor: 0 });
    current.pushMessage(
      hits.length === 0 ? `No matches for "${trimmed}"` : `${hits.length} result(s)`,
      hits.length === 0 ? "hint" : "success",
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    workspaceStore.getState().patchBuffer(bufferId, { loading: false, error: message });
    workspaceStore.getState().pushMessage(`Search failed: ${message}`, "error");
  }
}

export async function runSearchInPost(post: CompiledPost, query: string): Promise<string> {
  const trimmed = query.trim();
  const id = ensureSearchBuffer("current", trimmed, `Search in ${post.title}`, post.route);
  const data: SearchData = {
    kind: "current",
    title: `Search in ${post.title}`,
    query: trimmed,
    hits: trimmed ? searchWithinPost(post, trimmed) : [],
    cursor: 0,
  };
  workspaceStore.getState().patchBuffer(id, { loading: false, search: data });
  showBuffer(id);
  workspaceStore
    .getState()
    .pushMessage(
      data.hits.length > 0
        ? `Found "${trimmed}" in ${post.title}`
        : `No matches for "${trimmed}" in ${post.title}`,
      data.hits.length > 0 ? "success" : "hint",
    );
  return id;
}

export function setSearchCursor(bufferId: string, cursor: number) {
  const buffer = workspaceStore.getState().buffers[bufferId];
  if (!buffer?.search) return;
  const hits = buffer.search.hits;
  const next = hits.length === 0 ? 0 : Math.min(hits.length - 1, Math.max(0, cursor));
  patchSearch(bufferId, { cursor: next });
}

export function searchHitAt(bufferId: string): SearchHit | undefined {
  const buffer = workspaceStore.getState().buffers[bufferId];
  return buffer?.search?.hits[buffer.search.cursor];
}
