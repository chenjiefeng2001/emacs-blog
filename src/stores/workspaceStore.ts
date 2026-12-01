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
let hint = "Welcome to My Digital Garden.";

const initialMinibuffer: MinibufferState = {
  active: false,
  prompt: "",
  input: "",
  candidates: [],
  filtered: [],
  selectedIndex: 0,
  allowCustom: false,
  hint,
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
  outlineOpen: boolean;
  booted: boolean;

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
  setHint(value: string): void;
  pushMessage(text: string, kind?: MessageEntry["kind"]): void;
  clearMessages(): void;
  setPrefixKeys(keys: string[]): void;
  setLinkHintsActive(active: boolean): void;
  setOutlineOpen(open: boolean): void;
  setBooted(booted: boolean): void;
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
  outlineOpen: false,
  booted: false,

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
      },
    });
  },

  setHint(value) {
    hint = value;
    set({ minibuffer: { ...get().minibuffer, hint: value } });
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
    set({ messages, minibuffer: { ...get().minibuffer, hint: text } });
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

  setOutlineOpen(open) {
    set({ outlineOpen: open });
  },

  setBooted(booted) {
    set({ booted });
  },

  resetRuntime() {
    set({
      buffers: {},
      windows: initialWindow,
      focusedWindowId: "win-1",
      messages: [],
      prefixKeys: [],
      linkHintsActive: false,
      outlineOpen: false,
      minibuffer: { ...initialMinibuffer, hint: "Workspace reset." },
    });
  },
}));

export type WorkspaceStore = ReturnType<typeof workspaceStore.getState>;
