import { createStore } from "zustand/vanilla";
import { THEMES } from "@/shared/types";
import type { Bookmark, HistoryEntry, ThemeName } from "@/shared/types";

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
  restoreSession: boolean;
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
  setRestoreSession(value: boolean): void;
  hydrate(snapshot: Partial<PreferenceState>): void;
  reset(): void;
}

const DEFAULT_THEME = "emacs-dark";
const DEFAULT_FONT_SIZE = 15;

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
  restoreSession: true,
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

  setRestoreSession(value) {
    set({ restoreSession: value });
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
      ...(typeof snapshot.restoreSession === "boolean"
        ? { restoreSession: snapshot.restoreSession }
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
      restoreSession: true,
      hydrated: true,
    });
  },
}));

export function resolveTheme(theme: string): ThemeName {
  return THEMES.find((entry) => entry.name === theme) ?? THEMES[0];
}
