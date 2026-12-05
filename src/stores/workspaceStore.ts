import { createStore } from "zustand/vanilla";
import type {
  AppBuffer,
  BuildInfo,
  FileNode,
  GraphData,
  MessageEntry,
  MinibufferState,
  PostMeta,
  TodoItem,
  WindowNode,
} from "@/shared/types";

let messageCounter = 0;
let hint = "For information about GNU Emacs and the GNU system, type C-h C-a.";

const initialMinibuffer: MinibufferState = {
  active: false,
  prompt: "",
  input: "",
  candidates: [],
  filtered: [],
  selectedIndex: 0,
  allowCustom: false,
  hint,
  hintKind: "info",
};

const initialWindow: WindowNode = {
  kind: "leaf",
  id: "win-1",
  bufferId: "",
  viewStates: {},
};

export interface WorkspaceState {
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  filesystem: FileNode | null;
  posts: PostMeta[];
  build: BuildInfo | null;
  todos: TodoItem[];
  graph: GraphData | null;
  buffers: Record<string, AppBuffer>;
  windows: WindowNode;
  focusedWindowId: string;
  minibuffer: MinibufferState;
  messages: MessageEntry[];
  prefixKeys: string[];
  linkHintsActive: boolean;
  booted: boolean;
  /** Terminal startup mask is on screen (dismissed by animation end or any key). */
  bootMaskActive: boolean;

  setStatus(status: WorkspaceState["status"], error?: string | null): void;
  setContent(
    filesystem: FileNode,
    posts: PostMeta[],
    build: BuildInfo | null,
    todos?: TodoItem[],
    graph?: GraphData | null,
  ): void;
  upsertBuffer(buffer: AppBuffer): void;
  patchBuffer(id: string, patch: Partial<AppBuffer>): void;
  removeBuffer(id: string): void;
  touchBuffer(id: string): void;
  setWindows(windows: WindowNode): void;
  setFocusedWindow(id: string): void;
  setMinibuffer(patch: Partial<MinibufferState>): void;
  closeMinibuffer(): void;
  setHint(value: string, kind?: MessageEntry["kind"]): void;
  echoTemporary(text: string, kind?: MessageEntry["kind"]): void;
  pushMessage(text: string, kind?: MessageEntry["kind"]): void;
  clearMessages(): void;
  setPrefixKeys(keys: string[]): void;
  setLinkHintsActive(active: boolean): void;
  setBooted(booted: boolean): void;
  setBootMaskActive(active: boolean): void;
  resetRuntime(): void;
}

export const workspaceStore = createStore<WorkspaceState>()((set, get) => ({
  status: "idle",
  error: null,
  filesystem: null,
  posts: [],
  build: null,
  todos: [],
  graph: null,
  buffers: {},
  windows: initialWindow,
  focusedWindowId: "win-1",
  minibuffer: initialMinibuffer,
  messages: [],
  prefixKeys: [],
  linkHintsActive: false,
  booted: false,
  bootMaskActive: false,

  setStatus(status, error = null) {
    set({ status, error });
  },

  setContent(filesystem, posts, build, todos = [], graph = null) {
    set({ filesystem, posts, build, todos, graph });
  },

  upsertBuffer(buffer) {
    set({ buffers: { ...get().buffers, [buffer.id]: buffer } });
  },

  patchBuffer(id, patch) {
    const existing = get().buffers[id];
    if (!existing) return;
    set({ buffers: { ...get().buffers, [id]: { ...existing, ...patch } } });
  },

  removeBuffer(id) {
    const buffers = { ...get().buffers };
    delete buffers[id];
    set({ buffers });
  },

  touchBuffer(id) {
    const existing = get().buffers[id];
    if (!existing) return;
    set({
      buffers: { ...get().buffers, [id]: { ...existing, lastAccessedAt: Date.now() } },
    });
  },

  setWindows(windows) {
    set({ windows });
  },

  setFocusedWindow(id) {
    set({ focusedWindowId: id });
  },

  setMinibuffer(patch) {
    set({ minibuffer: { ...get().minibuffer, ...patch } });
  },

  closeMinibuffer() {
    set({
      minibuffer: {
        ...initialMinibuffer,
        hint: get().minibuffer.hint,
        hintKind: get().minibuffer.hintKind,
      },
    });
  },

  setHint(value, kind = "info") {
    hint = value;
    set({ minibuffer: { ...get().minibuffer, hint: value, hintKind: kind } });
  },

  /** Eldoc-style transient text: shown in the echo area, never logged. */
  echoTemporary(text, kind = "info") {
    if (!text) return;
    set({ minibuffer: { ...get().minibuffer, hint: text, hintKind: kind } });
  },

  pushMessage(text, kind = "info") {
    if (!text) return;
    const entry: MessageEntry = {
      id: `msg-${Date.now()}-${messageCounter++}`,
      text,
      kind,
      at: Date.now(),
    };
    const messages = [...get().messages, entry].slice(-200);
    set({ messages, minibuffer: { ...get().minibuffer, hint: text, hintKind: kind } });
  },

  clearMessages() {
    set({ messages: [] });
  },

  setPrefixKeys(keys) {
    set({ prefixKeys: keys });
  },

  setLinkHintsActive(active) {
    set({ linkHintsActive: active });
  },

  setBooted(booted) {
    set({ booted });
  },

  setBootMaskActive(active) {
    set({ bootMaskActive: active });
  },

  resetRuntime() {
    set({
      buffers: {},
      windows: initialWindow,
      focusedWindowId: "win-1",
      messages: [],
      prefixKeys: [],
      linkHintsActive: false,
      bootMaskActive: false,
      minibuffer: { ...initialMinibuffer, hint: "Workspace reset.", hintKind: "success" },
    });
  },
}));

export type WorkspaceStore = ReturnType<typeof workspaceStore.getState>;
