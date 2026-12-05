import { createStore } from "zustand/vanilla";
import { THEMES } from "@/shared/types";
import type { Bookmark, FrameMode, HistoryEntry, StartupStyle, ThemeName } from "@/shared/types";

export const PREFERENCES_KEY = "emacs-blog:preferences:v1";
export const SESSION_KEY = "emacs-blog:session:v1";
export const SCHEMA_VERSION = 1;

export interface PreferenceState {
  schemaVersion: number;
  theme: string;
  fontSize: number;
  bookmarks: Bookmark[];
  history: HistoryEntry[];
  readingPositions: Record<string, number>;
  minibufferHistory: Record<string, string[]>;
  todoOverrides: Record<string, string>;
  keymapOverrides: Record<string, string | null>;
  restoreSession: boolean;
  /** Terminal boot animation mask shown on startup (see BootMask). */
  showBootAnimation: boolean;
  titleBarVisible: boolean;
  menuBarVisible: boolean;
  tabLineVisible: boolean;
  startupStyle: StartupStyle;
  frameMode: FrameMode;
  shellHistory: string[];
  hydrated: boolean;

  setTheme(theme: string): void;
  cycleTheme(): void;
  setFontSize(size: number): void;
  adjustFontSize(delta: number): void;
  addBookmark(bookmark: Bookmark): void;
  removeBookmark(path: string): void;
  recordVisit(entry: HistoryEntry): void;
  clearHistory(): void;
  setReadingPosition(path: string, scrollTop: number): void;
  pushMinibufferHistory(key: string, value: string): void;
  setTodoOverride(todoId: string, state: string): void;
  removeTodoOverride(todoId: string): void;
  clearTodoOverrides(): void;
  setKeyOverride(sequence: string, command: string | null): void;
  resetKeymap(): void;
  setRestoreSession(value: boolean): void;
  setShowBootAnimation(value: boolean): void;
  setChromeVisible(target: "titleBar" | "menuBar" | "tabLine", value: boolean): void;
  setStartupStyle(style: StartupStyle): void;
  setFrameMode(mode: FrameMode): void;
  pushShellHistory(value: string): void;
  clearShellHistory(): void;
  hydrate(snapshot: Partial<PreferenceState>): void;
  reset(): void;
}

const DEFAULT_THEME = "modus-vivendi";
const DEFAULT_FONT_SIZE = 15;

/** Map the V2 startup profile names onto the native Emacs profile names. */
const STARTUP_ALIASES: Record<string, StartupStyle> = {
  "tty-boot": "gnu-emacs",
  "shell-split": "eshell-split",
  "eshell-only": "eshell",
};

function coerceStartupStyle(value: unknown): StartupStyle | null {
  if (typeof value !== "string") return null;
  if (value === "eshell" || value === "gnu-emacs" || value === "eshell-split") return value;
  return STARTUP_ALIASES[value] ?? null;
}

function clampFontSize(size: number): number {
  return Math.min(28, Math.max(11, Math.round(size)));
}

export const preferenceStore = createStore<PreferenceState>()((set, get) => ({
  schemaVersion: SCHEMA_VERSION,
  theme: DEFAULT_THEME,
  fontSize: DEFAULT_FONT_SIZE,
  bookmarks: [],
  history: [],
  readingPositions: {},
  minibufferHistory: {},
  todoOverrides: {},
  keymapOverrides: {},
  restoreSession: true,
  showBootAnimation: true,
  titleBarVisible: false,
  menuBarVisible: true,
  tabLineVisible: false,
  startupStyle: "eshell",
  frameMode: "tty",
  shellHistory: [],
  hydrated: false,

  setTheme(theme) {
    const exists = THEMES.some((entry: ThemeName) => entry.name === theme);
    set({ theme: exists ? theme : DEFAULT_THEME });
  },

  cycleTheme() {
    const index = THEMES.findIndex((entry) => entry.name === get().theme);
    set({ theme: THEMES[(index + 1) % THEMES.length].name });
  },

  setFontSize(size) {
    set({ fontSize: clampFontSize(size) });
  },

  adjustFontSize(delta) {
    set({ fontSize: clampFontSize(get().fontSize + delta) });
  },

  addBookmark(bookmark) {
    const existing = get().bookmarks.filter((entry) => entry.path !== bookmark.path);
    set({ bookmarks: [bookmark, ...existing].slice(0, 100) });
  },

  removeBookmark(path) {
    set({ bookmarks: get().bookmarks.filter((entry) => entry.path !== path) });
  },

  recordVisit(entry) {
    const without = get().history.filter((item) => item.path !== entry.path);
    set({ history: [entry, ...without].slice(0, 100) });
  },

  clearHistory() {
    set({ history: [] });
  },

  setReadingPosition(path, scrollTop) {
    const positions = { ...get().readingPositions, [path]: Math.max(0, Math.round(scrollTop)) };
    const keys = Object.keys(positions);
    if (keys.length > 400) {
      // Keep the store bounded; reading positions are a convenience, not a log.
      for (const key of keys.slice(0, keys.length - 400)) delete positions[key];
    }
    set({ readingPositions: positions });
  },

  pushMinibufferHistory(key, value) {
    if (!value.trim()) return;
    const current = get().minibufferHistory[key] ?? [];
    const next = [value, ...current.filter((item) => item !== value)].slice(0, 50);
    set({ minibufferHistory: { ...get().minibufferHistory, [key]: next } });
  },

  setTodoOverride(todoId, state) {
    set({ todoOverrides: { ...get().todoOverrides, [todoId]: state } });
  },

  removeTodoOverride(todoId) {
    const overrides = { ...get().todoOverrides };
    delete overrides[todoId];
    set({ todoOverrides: overrides });
  },

  clearTodoOverrides() {
    set({ todoOverrides: {} });
  },

  setKeyOverride(sequence, command) {
    set({ keymapOverrides: { ...get().keymapOverrides, [sequence]: command } });
  },

  resetKeymap() {
    set({ keymapOverrides: {} });
  },

  setRestoreSession(value) {
    set({ restoreSession: value });
  },

  setShowBootAnimation(value) {
    set({ showBootAnimation: value });
  },

  setChromeVisible(target, value) {
    if (target === "titleBar") set({ titleBarVisible: value });
    else if (target === "menuBar") set({ menuBarVisible: value });
    else set({ tabLineVisible: value });
  },

  setStartupStyle(style) {
    set({ startupStyle: style });
  },

  setFrameMode(mode) {
    set({ frameMode: mode });
  },

  pushShellHistory(value) {
    const trimmed = value.trim();
    if (!trimmed) return;
    const current = get().shellHistory;
    const next = [trimmed, ...current.filter((item) => item !== trimmed)].slice(0, 200);
    set({ shellHistory: next });
  },

  clearShellHistory() {
    set({ shellHistory: [] });
  },

  hydrate(snapshot) {
    set({
      ...(snapshot.theme && THEMES.some((entry) => entry.name === snapshot.theme)
        ? { theme: snapshot.theme }
        : {}),
      ...(typeof snapshot.fontSize === "number"
        ? { fontSize: clampFontSize(snapshot.fontSize) }
        : {}),
      ...(Array.isArray(snapshot.bookmarks) ? { bookmarks: snapshot.bookmarks.slice(0, 100) } : {}),
      ...(Array.isArray(snapshot.history) ? { history: snapshot.history.slice(0, 100) } : {}),
      ...(snapshot.readingPositions && typeof snapshot.readingPositions === "object"
        ? { readingPositions: snapshot.readingPositions }
        : {}),
      ...(snapshot.minibufferHistory && typeof snapshot.minibufferHistory === "object"
        ? { minibufferHistory: snapshot.minibufferHistory }
        : {}),
      ...(snapshot.todoOverrides && typeof snapshot.todoOverrides === "object"
        ? { todoOverrides: snapshot.todoOverrides }
        : {}),
      ...(snapshot.keymapOverrides && typeof snapshot.keymapOverrides === "object"
        ? { keymapOverrides: snapshot.keymapOverrides }
        : {}),
      ...(typeof snapshot.restoreSession === "boolean"
        ? { restoreSession: snapshot.restoreSession }
        : {}),
      ...(typeof snapshot.showBootAnimation === "boolean"
        ? { showBootAnimation: snapshot.showBootAnimation }
        : {}),
      ...(typeof snapshot.titleBarVisible === "boolean"
        ? { titleBarVisible: false }
        : {}),
      ...(typeof snapshot.menuBarVisible === "boolean"
        ? { menuBarVisible: snapshot.menuBarVisible }
        : {}),
      ...(typeof snapshot.tabLineVisible === "boolean"
        ? { tabLineVisible: snapshot.tabLineVisible }
        : {}),
      ...(() => {
        const style = coerceStartupStyle(snapshot.startupStyle);
        return style ? { startupStyle: style } : {};
      })(),
      ...(snapshot.frameMode === "tty" || snapshot.frameMode === "gui"
        ? { frameMode: snapshot.frameMode }
        : {}),
      ...(Array.isArray(snapshot.shellHistory)
        ? { shellHistory: snapshot.shellHistory.slice(0, 200) }
        : {}),
      hydrated: true,
    });
  },

  reset() {
    set({
      schemaVersion: SCHEMA_VERSION,
      theme: DEFAULT_THEME,
      fontSize: DEFAULT_FONT_SIZE,
      bookmarks: [],
      history: [],
      readingPositions: {},
      minibufferHistory: {},
      todoOverrides: {},
      keymapOverrides: {},
      restoreSession: true,
      showBootAnimation: true,
      titleBarVisible: false,
      menuBarVisible: true,
      tabLineVisible: false,
      startupStyle: "eshell",
      frameMode: "tty",
      shellHistory: [],
      hydrated: true,
    });
  },
}));

export function resolveTheme(theme: string): ThemeName {
  return THEMES.find((entry) => entry.name === theme) ?? THEMES[0];
}
