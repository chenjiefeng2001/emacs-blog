import { basename, extensionOf, normalizeVfsPath } from "@/shared/paths";
import type {
  AppBuffer,
  AssetData,
  BufferType,
  DirectoryData,
  GraphBufferData,
  GraphData,
  HelpData,
  ListingData,
  SearchData,
  ShellBufferData,
  TodoBufferData,
} from "@/shared/types";
import { SPECIAL_BUFFER_NAMES } from "@/shared/types";
import { classifyAssetExtension } from "@/shared/files";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { getModeDefinition, modeForBufferType } from "@/runtime/mode/modes";
import { buildShellMOTD } from "@/runtime/shell/motd";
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
  asset?: AssetData;
  graph?: GraphBufferData;
  todo?: TodoBufferData;
  shell?: ShellBufferData;
  scratchText?: string;
  source?: string;
  folds?: string[];
  cursor?: number;
  column?: number;
  goalColumn?: number;
  displayLineNumbers?: boolean;
  truncateLines?: boolean;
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
    asset: input.asset,
    graph: input.graph,
    todo: input.todo,
    shell: input.shell,
    scratchText: input.scratchText,
    source: input.source,
    folds: input.folds,
    cursor: input.cursor,
    column: input.column,
    goalColumn: input.goalColumn,
    displayLineNumbers: input.displayLineNumbers,
    truncateLines: input.truncateLines,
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
    type: post.format === "org" ? "org" : "markdown",
    path: node.path,
    route: post.route,
    draft: post.draft,
  });
}

export function ensureAssetBuffer(path: string): string | null {
  const filesystem = getVirtualFilesystem();
  const node = filesystem.getNode(path);
  if (!node || node.type !== "file") return null;
  const classification = classifyAssetExtension(extensionOf(node.path));
  if (!classification) return null;

  const type: BufferType =
    classification.kind === "pdf" ? "pdf" : classification.kind === "image" ? "image" : "code";
  const key = `asset:${node.path}`;
  const existing = findBufferByKey(key);
  if (existing) return existing.id;

  const asset: AssetData = {
    kind: classification.kind,
    language: classification.language,
  };

  return ensureBuffer({
    key,
    name: node.name,
    type,
    path: node.path,
    asset,
  });
}

/** Create (but do not display) the right buffer for any VFS path. */
export function ensurePathBuffer(path: string): string | null {
  const filesystem = getVirtualFilesystem();
  const node = filesystem.getNode(path);
  if (!node) return null;
  if (node.type === "directory") return ensureDirectoryBuffer(node.path);
  const extension = extensionOf(node.path);
  const isDocument =
    node.format === "markdown" ||
    node.format === "org" ||
    extension === "md" ||
    extension === "mdx" ||
    extension === "org";
  if (isDocument) return ensureFileBuffer(node.path);
  return ensureAssetBuffer(node.path);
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
    sort: existing?.directory?.sort ?? "name",
    showHidden: existing?.directory?.showHidden ?? false,
    marks: (existing?.directory?.marks ?? []).filter((mark) =>
      entries.some((entry) => entry.path === mark),
    ),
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

  const id = ensurePathBuffer(node.path);
  if (!id) {
    state.pushMessage(`Unsupported file type: ${node.path}`, "error");
    return null;
  }

  if (options.activate !== false) {
    showBuffer(id);
    const buffer = workspaceStore.getState().buffers[id];
    if (buffer?.type === "markdown" || buffer?.type === "org") {
      state.pushMessage(`Opened ${buffer.path}`, "success");
      recordVisit(buffer);
    } else if (buffer?.type === "directory") {
      state.pushMessage(`Directory ${buffer.path}`, "info");
    } else if (buffer) {
      state.pushMessage(`Opened ${buffer.type.toUpperCase()} ${buffer.path ?? buffer.name}`, "info");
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
  // Attachments have no article route, but their VFS path is still linkable.
  const node = filesystem.getNode(normalized);
  if (node?.type === "file") return openPath(node.path);
  return null;
}

export function recordVisit(buffer: AppBuffer) {
  if ((buffer.type !== "markdown" && buffer.type !== "org") || !buffer.path) return;
  preferenceStore.getState().recordVisit({
    path: buffer.path,
    route: buffer.route ?? buffer.path,
    title: buffer.post?.title ?? buffer.name.replace(/\.(md|org)$/, ""),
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

/** The native eshell buffer. Its transcript is plain data, not a terminal. */
export function ensureEshell(): string {
  return ensureBuffer({
    key: "shell:eshell",
    name: SPECIAL_BUFFER_NAMES.eshell,
    type: "eshell",
    shell: { cwd: "/blog", transcript: buildShellMOTD() },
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

function bufferSize(buffer: AppBuffer): number {
  if (buffer.shell) return buffer.shell.transcript.length * 60;
  if (buffer.post) return buffer.post.html.length;
  if (buffer.directory) return buffer.directory.entries.length * 80;
  if (buffer.listing) return buffer.listing.items.length * 80;
  if (buffer.search) return buffer.search.hits.length * 100;
  if (buffer.help) return buffer.help.sections.length * 200;
  return 0;
}

export function buildBufferListData(): ListingData {
  return {
    title: "*Buffer List*",
    subtitle: "CRM  Buffer  Size  Mode  File",
    items: listBuffers().map((buffer) => ({
      label: buffer.name,
      size: bufferSize(buffer),
      mode: getModeDefinition(buffer.mode).label,
      file: buffer.path ?? buffer.route ?? "",
      description: `${buffer.type}${buffer.path ? ` · ${buffer.path}` : ""}`,
      action: { type: "buffer", value: buffer.id },
    })),
    cursor: 0,
    emptyText: "No buffers.",
  };
}

export function ensureBufferList(): string {
  const existing = findBufferByKey("buffer-list");
  const id =
    existing?.id ??
    ensureBuffer({
      key: "buffer-list",
      name: SPECIAL_BUFFER_NAMES.bufferList,
      type: "buffer-list",
      listing: { title: "*Buffer List*", items: [], cursor: 0, emptyText: "No buffers." },
    });
  const data = buildBufferListData();
  const cursor = Math.min(existing?.listing?.cursor ?? 0, Math.max(0, data.items.length - 1));
  const live = new Set(
    data.items.map((item) => (item.action?.type === "buffer" ? item.action.value : "")),
  );
  const marks = (existing?.listing?.marks ?? []).filter((id) => live.has(id));
  workspaceStore.getState().patchBuffer(id, { listing: { ...data, cursor, marks } });
  return id;
}

export function ensureTodo(): string {
  const existing = findBufferByKey("todos");
  if (existing) return existing.id;
  return ensureBuffer({
    key: "todos",
    name: "*TODO*",
    type: "todo",
    todo: { filter: "all", cursor: 0 },
  });
}

export function ensureGraph(data: GraphData, focusRoute?: string): string {
  const key = `graph:${focusRoute ?? "all"}`;
  const existing = findBufferByKey(key);
  if (existing) {
    workspaceStore.getState().patchBuffer(existing.id, {
      graph: {
        data,
        focusRoute,
        cursor: Math.min(existing.graph?.cursor ?? 0, Math.max(0, data.nodes.length - 1)),
      },
    });
    return existing.id;
  }
  return ensureBuffer({
    key,
    name: focusRoute ? "*Graph: here*" : "*Graph*",
    type: "graph",
    graph: { data, focusRoute, cursor: 0 },
  });
}

export function ensureKeymap(): string {
  return ensureBuffer({
    key: "keymap",
    name: "*Keymap*",
    type: "keymap",
  });
}

export function patchTodoBuffer(bufferId: string, patch: { filter?: string; cursor?: number }) {
  const buffer = workspaceStore.getState().buffers[bufferId];
  if (!buffer?.todo) return;
  workspaceStore.getState().patchBuffer(bufferId, {
    todo: { ...buffer.todo, ...patch },
  });
}

/* ------------------------------------------------------------------ */
/* Kill                                                                */
/* ------------------------------------------------------------------ */

export function killBuffer(bufferId?: string): void {
  const state = workspaceStore.getState();
  const target = bufferId ? state.buffers[bufferId] : getCurrentBuffer();
  if (bufferId && !target) {
    state.pushMessage(`No such buffer: ${bufferId}`, "error");
    return;
  }
  if (!target) {
    state.pushMessage("No buffer at point", "hint");
    return;
  }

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
    marks: buffer.directory.marks.filter((mark) => entries.some((entry) => entry.path === mark)),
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
