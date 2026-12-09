import { z } from "zod";
import type {
  GraphBufferData,
  HelpData,
  LeafWindow,
  ListingData,
  SearchData,
  ShellBufferData,
  SplitWindow,
  StartupStyle,
  FrameMode,
  TodoBufferData,
  WindowNode,
  WindowPoint,
} from "@/shared/types";
import {
  PREFERENCES_KEY,
  SCHEMA_VERSION,
  SESSION_KEY,
  preferenceStore,
  resolveTheme,
} from "./preferenceStore";
import type { PreferenceState } from "./preferenceStore";
import { workspaceStore } from "./workspaceStore";
import { findLeaf, leafIds, mapLeaves } from "@/runtime/window/windowManager";

export interface PreferenceSnapshot {
  theme?: string;
  fontSize?: number;
  bookmarks?: Array<{
    id: string;
    name: string;
    path: string;
    route: string;
    createdAt: number;
  }>;
  history?: Array<{ path: string; route: string; title: string; at: number }>;
  readingPositions?: Record<string, number>;
  minibufferHistory?: Record<string, string[]>;
  todoOverrides?: Record<string, string>;
  keymapOverrides?: Record<string, string | null>;
  restoreSession?: boolean;
  showBootAnimation?: boolean;
  titleBarVisible?: boolean;
  menuBarVisible?: boolean;
  tabLineVisible?: boolean;
  startupStyle?: StartupStyle;
  frameMode?: FrameMode;
  shellHistory?: string[];
}

export interface BufferSnapshot {
  key: string;
  name: string;
  type: string;
  path?: string;
  route?: string;
  mode?: string;
  cursor?: number;
  column?: number;
  goalColumn?: number;
  displayLineNumbers?: boolean;
  truncateLines?: boolean;
  scratchText?: string;
  listing?: ListingData;
  search?: SearchData;
  help?: HelpData;
  graph?: GraphBufferData;
  todo?: TodoBufferData;
  shell?: ShellBufferData;
}

export interface SessionSnapshot {
  savedAt: number;
  prefs: PreferenceSnapshot;
  buffers: BufferSnapshot[];
  windows: WindowNode | null;
  focusedWindowId: string;
}

const bookmarkSchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
  route: z.string(),
  createdAt: z.number(),
});

const historySchema = z.object({
  path: z.string(),
  route: z.string(),
  title: z.string(),
  at: z.number(),
});

const preferenceSchema = z
  .object({
    theme: z.string(),
    fontSize: z.number(),
    bookmarks: z.array(bookmarkSchema),
    history: z.array(historySchema),
    readingPositions: z.record(z.string(), z.number()),
    minibufferHistory: z.record(z.string(), z.array(z.string())),
    todoOverrides: z.record(z.string(), z.string()),
    keymapOverrides: z.record(z.string(), z.string().nullable()),
    restoreSession: z.boolean(),
    showBootAnimation: z.boolean(),
    titleBarVisible: z.boolean(),
    menuBarVisible: z.boolean(),
    tabLineVisible: z.boolean(),
    startupStyle: z.string(),
    frameMode: z.string(),
    shellHistory: z.array(z.string()),
  })
  .partial();

const bufferSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  type: z.string().min(1),
  path: z.string().optional(),
  route: z.string().optional(),
  mode: z.string().optional(),
  cursor: z.number().optional(),
  column: z.number().optional(),
  goalColumn: z.number().optional(),
  displayLineNumbers: z.boolean().optional(),
  truncateLines: z.boolean().optional(),
  scratchText: z.string().optional(),
  listing: z.unknown().optional(),
  search: z.unknown().optional(),
  help: z.unknown().optional(),
  graph: z.unknown().optional(),
  todo: z.unknown().optional(),
  shell: z.unknown().optional(),
});

function sanitizeWindow(value: unknown, depth = 0): WindowNode | null {
  if (!value || typeof value !== "object" || depth > 24) return null;
  const node = value as Record<string, unknown>;

  if (node.kind === "leaf") {
    if (typeof node.id !== "string" || typeof node.bufferId !== "string") return null;
    const viewStates: Record<string, { scrollTop: number; point?: WindowPoint }> = {};
    if (node.viewStates && typeof node.viewStates === "object") {
      for (const [key, raw] of Object.entries(node.viewStates as Record<string, unknown>)) {
        if (raw && typeof raw === "object" && typeof (raw as { scrollTop?: unknown }).scrollTop === "number") {
          const entry: { scrollTop: number; point?: WindowPoint } = {
            scrollTop: Math.max(0, (raw as { scrollTop: number }).scrollTop),
          };
          const rawPoint = (raw as { point?: unknown }).point;
          if (rawPoint && typeof rawPoint === "object") {
            const point = rawPoint as Record<string, unknown>;
            const clean: WindowPoint = {};
            if (typeof point.cursor === "number") clean.cursor = Math.max(0, point.cursor);
            if (typeof point.column === "number") clean.column = Math.max(0, point.column);
            if (typeof point.goalColumn === "number") clean.goalColumn = Math.max(0, point.goalColumn);
            if (Object.keys(clean).length > 0) entry.point = clean;
          }
          viewStates[key] = entry;
        }
      }
    }
    const leaf: LeafWindow = {
      kind: "leaf",
      id: node.id,
      bufferId: node.bufferId,
      viewStates,
    };
    return leaf;
  }

  if (node.kind === "split") {
    if (typeof node.id !== "string") return null;
    if (node.orientation !== "row" && node.orientation !== "column") return null;
    if (!Array.isArray(node.children) || node.children.length !== 2) return null;
    const left = sanitizeWindow(node.children[0], depth + 1);
    const right = sanitizeWindow(node.children[1], depth + 1);
    if (!left || !right) return null;
    const split: SplitWindow = {
      kind: "split",
      id: node.id,
      orientation: node.orientation,
      ratio:
        typeof node.ratio === "number" ? Math.min(0.85, Math.max(0.15, node.ratio)) : 0.5,
      children: [left, right],
    };
    return split;
  }

  return null;
}

function parsePreferenceSnapshot(value: unknown, report = true): PreferenceSnapshot {
  const parsed = preferenceSchema.safeParse(value ?? {});
  if (!parsed.success) {
    if (report) {
      workspaceStore
        .getState()
        .pushMessage("Saved preferences were invalid; using defaults.", "hint");
    }
    return {};
  }
  const prefs = parsed.data as PreferenceSnapshot;
  if (prefs.readingPositions) {
    prefs.readingPositions = Object.fromEntries(
      Object.entries(prefs.readingPositions)
        .filter(([key, amount]) => key.startsWith("/") && typeof amount === "number")
        .slice(0, 400),
    );
  }
  return prefs;
}

export interface LoadSessionOptions {
  /** Report unreadable stored data in *Messages* (default true). */
  report?: boolean;
}

/** True when the last loadSessionSnapshot() call rejected stored data. */
let sessionLoadFailed = false;

export function loadSessionSnapshot(options: LoadSessionOptions = {}): SessionSnapshot | null {
  const report = options.report ?? true;
  sessionLoadFailed = false;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.version === "number" && parsed.version > SCHEMA_VERSION + 1) {
      sessionLoadFailed = true;
      if (report) {
        workspaceStore
          .getState()
          .pushMessage(
            "Saved session was written by a newer version; starting fresh.",
            "hint",
          );
      }
      return null;
    }

    const buffers = Array.isArray(parsed.buffers)
      ? parsed.buffers
          .map((entry) => bufferSchema.safeParse(entry))
          .filter((result) => result.success)
          .map((result) => result.data as unknown as BufferSnapshot)
          .slice(0, 80)
      : [];

    const windows = parsed.windows ? sanitizeWindow(parsed.windows) : null;
    const focusedWindowId =
      typeof parsed.focusedWindowId === "string" ? parsed.focusedWindowId : "";

    return {
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
      prefs: parsePreferenceSnapshot(parsed.prefs, report),
      buffers,
      windows,
      focusedWindowId,
    };
  } catch (error) {
    console.warn("Could not read saved session", error);
    sessionLoadFailed = true;
    if (report) {
      const message = error instanceof Error ? error.message : String(error);
      workspaceStore
        .getState()
        .pushMessage(
          `Saved session could not be read (${message}); starting fresh.`,
          "error",
        );
    }
    return null;
  }
}

export function hydratePreferencesFromStorage(): void {
  const snapshot = loadSessionSnapshot();
  if (snapshot) {
    preferenceStore.getState().hydrate(snapshot.prefs);
    return;
  }
  if (sessionLoadFailed) {
    // loadSessionSnapshot already explained why the saved state was dropped.
    preferenceStore.getState().hydrate({});
    return;
  }
  try {
    const legacy = window.localStorage.getItem(PREFERENCES_KEY);
    if (legacy) {
      preferenceStore.getState().hydrate(parsePreferenceSnapshot(JSON.parse(legacy)));
      return;
    }
  } catch (error) {
    console.warn("Could not read legacy preferences; using defaults", error);
    const message = error instanceof Error ? error.message : String(error);
    workspaceStore
      .getState()
      .pushMessage(
        `Saved preferences could not be read (${message}); using defaults.`,
        "error",
      );
  }
  preferenceStore.getState().hydrate({});
}

function serializePreferences(): PreferenceSnapshot {
  const prefs = preferenceStore.getState();
  return {
    theme: prefs.theme,
    fontSize: prefs.fontSize,
    bookmarks: prefs.bookmarks,
    history: prefs.history,
    readingPositions: prefs.readingPositions,
    minibufferHistory: prefs.minibufferHistory,
    todoOverrides: prefs.todoOverrides,
    keymapOverrides: prefs.keymapOverrides,
    restoreSession: prefs.restoreSession,
    showBootAnimation: prefs.showBootAnimation,
    titleBarVisible: prefs.titleBarVisible,
    menuBarVisible: prefs.menuBarVisible,
    tabLineVisible: prefs.tabLineVisible,
    startupStyle: prefs.startupStyle,
    frameMode: prefs.frameMode,
    shellHistory: prefs.shellHistory,
  };
}

const RESTORABLE_TYPES = new Set([
  "dashboard",
  "markdown",
  "org",
  "directory",
  "messages",
  "pdf",
  "image",
  "code",
  "search",
  "listing",
  "help",
  "buffer-list",
  "scratch",
  "graph",
  "todo",
  "keymap",
  "eshell",
]);

function serializeBuffers(): BufferSnapshot[] {
  const buffers = Object.values(workspaceStore.getState().buffers);
  return buffers
    .filter((buffer) => RESTORABLE_TYPES.has(buffer.type))
    .filter(
      (buffer) =>
        (buffer.type !== "markdown" && buffer.type !== "org" && buffer.type !== "pdf" &&
          buffer.type !== "image" && buffer.type !== "code") ||
        Boolean(buffer.path),
    )
    .map((buffer) => ({
      key: buffer.key,
      name: buffer.name,
      type: buffer.type,
      path: buffer.path,
      route: buffer.route,
      mode: buffer.mode,
      cursor: buffer.cursor,
      column: buffer.column,
      goalColumn: buffer.goalColumn,
      displayLineNumbers: buffer.displayLineNumbers,
      truncateLines: buffer.truncateLines,
      scratchText: buffer.scratchText,
      listing: buffer.listing,
      search: buffer.search,
      help: buffer.help,
      graph: buffer.graph,
      todo: buffer.todo,
      shell: buffer.shell,
    }));
}

function serializeWindows(
  buffers: BufferSnapshot[],
): { windows: WindowNode | null; focusedWindowId: string } {
  const state = workspaceStore.getState();
  if (buffers.length === 0) return { windows: null, focusedWindowId: "" };

  const allowedIds = new Set(
    Object.values(state.buffers)
      .filter((buffer) => RESTORABLE_TYPES.has(buffer.type))
      .map((buffer) => buffer.id),
  );
  const fallbackId = [...allowedIds][0];

  const pruned = mapLeaves(state.windows, (leaf) => {
    const bufferId = allowedIds.has(leaf.bufferId) ? leaf.bufferId : fallbackId;
    const viewStates = Object.fromEntries(
      Object.entries(leaf.viewStates).filter(([id]) => allowedIds.has(id)),
    );
    return { ...leaf, bufferId, viewStates };
  });

  const focus = findLeaf(pruned, state.focusedWindowId)
    ? state.focusedWindowId
    : leafIds(pruned)[0] ?? "";

  return { windows: pruned, focusedWindowId: focus };
}

let storageBroken = false;

export function saveSession(announce = false): void {
  if (storageBroken) return;
  try {
    const buffers = serializeBuffers();
    const { windows, focusedWindowId } = serializeWindows(buffers);
    const snapshot = {
      version: SCHEMA_VERSION,
      savedAt: Date.now(),
      prefs: serializePreferences(),
      buffers,
      windows,
      focusedWindowId,
    };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(snapshot));
    window.localStorage.setItem(
      PREFERENCES_KEY,
      JSON.stringify(snapshot.prefs),
    );
    if (announce) {
      workspaceStore.getState().pushMessage(
        `Session saved (${buffers.length} buffer${buffers.length === 1 ? "" : "s"})`,
        "success",
      );
    }
  } catch (error) {
    storageBroken = true;
    console.warn("localStorage is unavailable; session will not persist", error);
    workspaceStore
      .getState()
      .pushMessage("localStorage is unavailable; session will not persist", "error");
  }
}

/** Clear persisted state. Returns false (and warns) when storage refuses. */
export function clearStoredSession(): boolean {
  try {
    window.localStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(PREFERENCES_KEY);
    return true;
  } catch (error) {
    console.warn("Could not clear the stored session", error);
    return false;
  }
}

export type ResolvedTheme = ReturnType<typeof resolveTheme>;

export function applyThemeDocument(): void {
  const prefs = preferenceStore.getState();
  const theme = resolveTheme(prefs.theme);
  document.documentElement.dataset.theme = theme.name;
  document.documentElement.dataset.appearance = theme.kind;
  document.documentElement.dataset.frameMode = prefs.frameMode;
  document.documentElement.style.setProperty("--font-size", `${prefs.fontSize}px`);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    meta.setAttribute("content", bg || (theme.kind === "dark" ? "#0c0e14" : "#f7f5ef"));
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveSession(false);
  }, 700);
}

export function startPersistence(): () => void {
  applyThemeDocument();
  const unsubscribeWorkspace = workspaceStore.subscribe(scheduleSave);
  const unsubscribePreferences = preferenceStore.subscribe(() => {
    applyThemeDocument();
    scheduleSave();
  });
  const onUnload = () => saveSession(false);
  window.addEventListener("beforeunload", onUnload);

  return () => {
    unsubscribeWorkspace();
    unsubscribePreferences();
    window.removeEventListener("beforeunload", onUnload);
    if (saveTimer) clearTimeout(saveTimer);
  };
}

export function preferenceSnapshot(): PreferenceSnapshot {
  return serializePreferences();
}

export type PreferenceStateShape = PreferenceState;
