import { basename, normalizeVfsPath } from "@/shared/paths";
import type {
  AppBuffer,
  BufferType,
  DirectoryData,
  HelpData,
  ListingData,
  SearchData,
} from "@/shared/types";
import { SPECIAL_BUFFER_NAMES } from "@/shared/types";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { modeForBufferType } from "@/runtime/mode/modes";
import {
  clearWindowBuffer,
  findLeaf,
  showBufferInWindow,
} from "@/runtime/window/windowManager";

/** Deterministic, key-derived buffer ids make session restore trivial. */
export function bufferIdFor(key: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `buf-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export interface CreateBufferInput {
  key: string;
  name: string;
  type: BufferType;
  mode?: string;
  path?: string;
  route?: string;
  post?: AppBuffer["post"];
  directory?: DirectoryData;
  search?: SearchData;
  listing?: ListingData;
  help?: HelpData;
  scratchText?: string;
  cursor?: number;
  draft?: boolean;
}

export function findBufferByKey(key: string): AppBuffer | undefined {
  const state = workspaceStore.getState();
  return Object.values(state.buffers).find((buffer) => buffer.key === key);
}

export function findBufferByPath(path: string): AppBuffer | undefined {
  const normalized = normalizeVfsPath(path);
  const state = workspaceStore.getState();
  return Object.values(state.buffers).find((buffer) => buffer.path === normalized);
}

export function ensureBuffer(input: CreateBufferInput): string {
  const id = bufferIdFor(input.key);
  const state = workspaceStore.getState();
  const existing = state.buffers[id];
  if (existing) return id;

  const now = Date.now();
  const buffer: AppBuffer = {
    id,
    key: input.key,
    name: input.name,
    type: input.type,
    mode: input.mode ?? modeForBufferType(input.type),
    createdAt: now,
    lastAccessedAt: now,
    path: input.path,
    route: input.route,
    post: input.post,
    directory: input.directory,
    search: input.search,
    listing: input.listing,
    help: input.help,
    scratchText: input.scratchText,
    cursor: input.cursor,
    draft: input.draft,
  };
  state.upsertBuffer(buffer);
  return id;
}

/* ------------------------------------------------------------------ */
/* Files & directories                                                 */
/* ------------------------------------------------------------------ */

export function ensureFileBuffer(path: string): string | null {
  const filesystem = getVirtualFilesystem();
  const node = filesystem.getNode(path);
  if (!node || node.type !== "file") return null;

  const state = workspaceStore.getState();
  const post = state.posts.find((entry) => entry.path === node.path);
  if (!post) {
    state.pushMessage(`No published article for ${node.path}`, "error");
    return null;
  }

  const key = `file:${node.path}`;
  const existing = findBufferByKey(key);
  if (existing) {
    if (post.draft && !existing.draft) {
      state.patchBuffer(existing.id, { draft: true });
    }
    return existing.id;
  }

  return ensureBuffer({
    key,
    name: node.name,
    type: "markdown",
    path: node.path,
    route: post.route,
    draft: post.draft,
  });
}

export function ensureDirectoryBuffer(path: string): string | null {
  const filesystem = getVirtualFilesystem();
  const normalized = normalizeVfsPath(path);
  const node = filesystem.getNode(normalized);
  if (!node || node.type !== "directory") return null;

  const key = `dir:${normalized}`;
  const existing = findBufferByKey(key);
  const entries = filesystem.listEntries(normalized);
  const data: DirectoryData = {
    path: normalized,
    entries,
    filter: existing?.directory?.filter ?? "",
    cursor: Math.min(existing?.directory?.cursor ?? 0, Math.max(0, entries.length - 1)),
  };

  if (existing) {
    workspaceStore.getState().patchBuffer(existing.id, { directory: data, error: undefined });
    return existing.id;
  }

  return ensureBuffer({
    key,
    name: normalized === "/" ? "~/" : `${basename(normalized)}/`,
    type: "directory",
    path: normalized,
    route: normalized,
    directory: data,
  });
}

export function openPath(path: string, options: { activate?: boolean } = {}): string | null {
  const filesystem = getVirtualFilesystem();
  const node = filesystem.getNode(path);
  const state = workspaceStore.getState();
  if (!node) {
    state.pushMessage(`File not found: ${normalizeVfsPath(path)}`, "error");
    return null;
  }

  const id =
    node.type === "directory" ? ensureDirectoryBuffer(node.path) : ensureFileBuffer(node.path);
  if (!id) return null;

  if (options.activate !== false) {
    showBuffer(id);
    const buffer = workspaceStore.getState().buffers[id];
    if (buffer?.type === "markdown") {
      state.pushMessage(`Opened ${buffer.path}`, "success");
      recordVisit(buffer);
    } else if (buffer?.type === "directory") {
      state.pushMessage(`Directory ${buffer.path}`, "info");
    }
  }
  return id;
}

export function openRoutePath(route: string): string | null {
  const normalized = normalizeVfsPath(route);
  const state = workspaceStore.getState();
  const post = state.posts.find((entry) => entry.route === normalized);
  if (post) return openPath(post.path);
  const filesystem = getVirtualFilesystem();
  if (filesystem.isDirectory(normalized)) return openPath(normalized);
  return null;
}

export function recordVisit(buffer: AppBuffer) {
  if (buffer.type !== "markdown" || !buffer.path) return;
  preferenceStore.getState().recordVisit({
    path: buffer.path,
    route: buffer.route ?? buffer.path,
    title: buffer.post?.title ?? buffer.name.replace(/\.md$/, ""),
    at: Date.now(),
  });
}

/* ------------------------------------------------------------------ */
/* Switching / showing                                                 */
/* ------------------------------------------------------------------ */

export function getCurrentBuffer(): AppBuffer | null {
  const state = workspaceStore.getState();
  const leaf = findLeaf(state.windows, state.focusedWindowId);
  if (!leaf) return null;
  return state.buffers[leaf.bufferId] ?? null;
}

export function showBuffer(bufferId: string, windowId?: string): void {
  const state = workspaceStore.getState();
  const buffer = state.buffers[bufferId];
  if (!buffer) return;
  const targetWindow = windowId ?? state.focusedWindowId;
  showBufferInWindow(targetWindow, bufferId);
  if (buffer.type === "markdown") recordVisit(buffer);
}

export function switchToBuffer(bufferId: string, announce = false): void {
  const state = workspaceStore.getState();
  const buffer = state.buffers[bufferId];
  if (!buffer) return;
  showBuffer(bufferId);
  if (announce) state.pushMessage(`Switched to buffer: ${buffer.name}`, "info");
}

/* ------------------------------------------------------------------ */
/* Special buffers                                                     */
/* ------------------------------------------------------------------ */

export function ensureDashboard(): string {
  return ensureBuffer({
    key: "dashboard",
    name: SPECIAL_BUFFER_NAMES.dashboard,
    type: "dashboard",
    route: "/",
  });
}

export function ensureMessages(): string {
  return ensureBuffer({
    key: "messages",
    name: SPECIAL_BUFFER_NAMES.messages,
    type: "messages",
  });
}

export function ensureHelp(help: HelpData): string {
  const existing = findBufferByKey("help");
  if (existing) {
    workspaceStore.getState().patchBuffer(existing.id, { help });
    return existing.id;
  }
  return ensureBuffer({
    key: "help",
    name: SPECIAL_BUFFER_NAMES.help,
    type: "help",
    help,
  });
}

export function ensureScratch(
  text: string,
  name: string = SPECIAL_BUFFER_NAMES.scratch,
  key = "scratch",
): string {
  const actualKey = `scratch:${key}`;
  const existing = findBufferByKey(actualKey);
  if (existing) {
    workspaceStore.getState().patchBuffer(existing.id, { scratchText: text, name });
    return existing.id;
  }
  return ensureBuffer({
    key: actualKey,
    name,
    type: "scratch",
    scratchText: text,
  });
}

export function listBuffers(): AppBuffer[] {
  return Object.values(workspaceStore.getState().buffers).sort(
    (a, b) => b.lastAccessedAt - a.lastAccessedAt,
  );
}

export function buildBufferListData(): ListingData {
  return {
    title: "Buffer List",
    subtitle: "RET switches, d kills, q closes",
    items: listBuffers().map((buffer) => ({
      label: buffer.name,
      description: `${buffer.type}${buffer.path ? ` · ${buffer.path}` : ""}`,
      meta: new Date(buffer.lastAccessedAt).toLocaleTimeString(),
      action: { type: "buffer", value: buffer.id },
    })),
    cursor: 0,
    emptyText: "No buffers.",
  };
}

export function ensureBufferList(): string {
  const existing = findBufferByKey("buffer-list");
  const data = buildBufferListData();
  if (existing) {
    const cursor = Math.min(existing.listing?.cursor ?? 0, Math.max(0, data.items.length - 1));
    workspaceStore.getState().patchBuffer(existing.id, { listing: { ...data, cursor } });
    return existing.id;
  }
  return ensureBuffer({
    key: "buffer-list",
    name: SPECIAL_BUFFER_NAMES.bufferList,
    type: "buffer-list",
    listing: data,
  });
}

/* ------------------------------------------------------------------ */
/* Kill                                                                */
/* ------------------------------------------------------------------ */

export function killBuffer(bufferId?: string): void {
  const state = workspaceStore.getState();
  const target = bufferId ? state.buffers[bufferId] : getCurrentBuffer();
  if (!target) return;

  const remaining = Object.values(state.buffers)
    .filter((buffer) => buffer.id !== target.id)
    .sort((a, b) => b.lastAccessedAt - a.lastAccessedAt);

  let fallbackId = remaining[0]?.id;
  if (!fallbackId) {
    fallbackId = target.type === "dashboard" ? ensureMessages() : ensureDashboard();
  }

  clearWindowBuffer(target.id, fallbackId);
  state.removeBuffer(target.id);
  state.pushMessage(`Killed buffer: ${target.name}`, "info");
}

/* ------------------------------------------------------------------ */
/* Editing transient buffer state                                      */
/* ------------------------------------------------------------------ */

export function patchDirectory(
  bufferId: string,
  patch: Partial<DirectoryData>,
): void {
  const buffer = workspaceStore.getState().buffers[bufferId];
  if (!buffer?.directory) return;
  workspaceStore.getState().patchBuffer(bufferId, {
    directory: { ...buffer.directory, ...patch },
  });
}

export function refreshDirectoryBuffer(bufferId: string): void {
  const buffer = workspaceStore.getState().buffers[bufferId];
  if (!buffer?.directory) return;
  const entries = getVirtualFilesystem().listEntries(buffer.directory.path);
  patchDirectory(bufferId, {
    entries,
    cursor: Math.min(buffer.directory.cursor, Math.max(0, entries.length - 1)),
  });
}

export function patchSearch(bufferId: string, patch: Partial<SearchData>): void {
  const buffer = workspaceStore.getState().buffers[bufferId];
  if (!buffer?.search) return;
  workspaceStore.getState().patchBuffer(bufferId, {
    search: { ...buffer.search, ...patch },
  });
}

export function patchListing(bufferId: string, patch: Partial<ListingData>): void {
  const buffer = workspaceStore.getState().buffers[bufferId];
  if (!buffer?.listing) return;
  workspaceStore.getState().patchBuffer(bufferId, {
    listing: { ...buffer.listing, ...patch },
  });
}
