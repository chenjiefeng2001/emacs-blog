import { loadBootstrapData } from "@/content/contentLoader";
import {
  VirtualFilesystem,
  getVirtualFilesystem,
  setVirtualFilesystem,
} from "@/runtime/filesystem/filesystem";
import {
  ensureAssetBuffer,
  ensureBuffer,
  ensureDashboard,
  ensureDirectoryBuffer,
  ensureFileBuffer,
  ensureMessages,
} from "@/runtime/buffer/bufferManager";
import {
  findLeaf,
  leafIds,
  mapLeaves,
  setSingleWindow,
} from "@/runtime/window/windowManager";
import { setCandidateProvider } from "@/runtime/command/commandRegistry";
import { installCommands } from "@/commands";
import { candidateProvider } from "@/commands/candidates";
import { applyKeymapOverrides } from "@/runtime/keymap/keymapManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  applyThemeDocument,
  hydratePreferencesFromStorage,
  loadSessionSnapshot,
  startPersistence,
} from "@/stores/session";
import { applyInitialRoute, startUrlSync } from "@/runtime/url/urlSync";
import { applyStartupLayout } from "@/runtime/boot/startupProfiles";
import { isDeepLink, runBootSequence } from "@/runtime/boot/bootSequence";
import type { BufferType } from "@/shared/types";
import type { SessionSnapshot } from "@/stores/session";
import { APP } from "./config";

let bootPromise: Promise<void> | null = null;

function restoreWorkspace(snapshot: SessionSnapshot): boolean {
  const vfs = getVirtualFilesystem();
  const created = new Set<string>();

  for (const descriptor of snapshot.buffers) {
    let id: string | null = null;
    switch (descriptor.type) {
      case "dashboard":
        id = ensureDashboard();
        break;
      case "messages":
        id = ensureMessages();
        break;
      case "markdown":
        if (descriptor.path && vfs.getNode(descriptor.path)?.type === "file") {
          id = ensureFileBuffer(descriptor.path);
        }
        break;
      case "org":
        if (descriptor.path && vfs.getNode(descriptor.path)?.type === "file") {
          id = ensureFileBuffer(descriptor.path);
        }
        break;
      case "pdf":
      case "image":
      case "code":
        if (descriptor.path && vfs.getNode(descriptor.path)?.type === "file") {
          id = ensureAssetBuffer(descriptor.path);
        }
        break;
      case "directory":
        if (descriptor.path && vfs.isDirectory(descriptor.path)) {
          id = ensureDirectoryBuffer(descriptor.path);
        }
        break;
      case "search":
      case "listing":
      case "help":
      case "buffer-list":
      case "scratch":
      case "graph":
      case "todo":
      case "keymap":
      case "eshell":
        // Special buffers have no filesystem content of their own; re-create
        // them from the data captured in the snapshot.
        id = ensureBuffer({
          key: descriptor.key,
          name: descriptor.name,
          type: descriptor.type as BufferType,
          path: descriptor.path,
          route: descriptor.route,
          mode: descriptor.mode,
          cursor: descriptor.cursor,
          scratchText: descriptor.scratchText,
          listing: descriptor.listing,
          search: descriptor.search,
          help: descriptor.help,
          graph: descriptor.graph,
          todo: descriptor.todo,
          shell: descriptor.shell,
        });
        break;
      default:
        break;
    }
    if (id) created.add(id);
  }

  const dashboardId = ensureDashboard();
  created.add(dashboardId);

  if (created.size === 0) return false;
  const fallback = [...created][0] ?? dashboardId;

  if (snapshot.windows) {
    const windows = mapLeaves(snapshot.windows, (leaf) =>
      created.has(leaf.bufferId)
        ? leaf
        : { ...leaf, bufferId: fallback, viewStates: {} },
    );
    const focus = findLeaf(windows, snapshot.focusedWindowId)?.id ?? leafIds(windows)[0];
    if (focus) {
      workspaceStore.getState().setWindows(windows);
      workspaceStore.getState().setFocusedWindow(focus);
      return true;
    }
  }

  setSingleWindow(fallback);
  return true;
}

function ensureWindowIntegrity() {
  const state = workspaceStore.getState();
  const dashboardId = ensureDashboard();
  const validIds = new Set(Object.keys(workspaceStore.getState().buffers));

  const windows = mapLeaves(state.windows, (leaf) =>
    leaf.bufferId && validIds.has(leaf.bufferId)
      ? leaf
      : { ...leaf, bufferId: dashboardId },
  );

  const focus =
    findLeaf(windows, state.focusedWindowId)?.id ??
    leafIds(windows)[0] ??
    "win-1";

  state.setWindows(windows);
  state.setFocusedWindow(focus);
}

function announceStartup() {
  const state = workspaceStore.getState();
  state.pushMessage(
    "Welcome to My Digital Garden. M-x (or ESC x) runs commands; C-h C-h opens help; C-g cancels.",
    "success",
  );

  if (state.build?.draftsIncluded) {
    state.pushMessage("Development build: unpublished drafts are visible.", "hint");
  }

  try {
    const seen = window.localStorage.getItem(APP.firstVisitKey);
    if (!seen) {
      state.pushMessage(
        "New here? Click links to browse, or press M-x for the command palette. Every action is also reachable from the menu bar.",
        "hint",
      );
      window.localStorage.setItem(APP.firstVisitKey, "1");
    }
  } catch {
    // localStorage can be unavailable in private modes; that is fine.
  }
}

async function doBootstrap(): Promise<void> {
  const bootStart = performance.now();
  const state = workspaceStore.getState();
  state.setStatus("loading");

  hydratePreferencesFromStorage();
  applyThemeDocument();
  installCommands();
  setCandidateProvider(candidateProvider);
  applyKeymapOverrides(preferenceStore.getState().keymapOverrides);

  try {
    const data = await loadBootstrapData();
    const loadMs = performance.now() - bootStart;
    state.setContent(data.filesystem, data.posts, data.build, data.todos, data.graph);
    setVirtualFilesystem(new VirtualFilesystem(data.filesystem));

    const snapshot = loadSessionSnapshot();
    const restored =
      snapshot && preferenceStore.getState().restoreSession
        ? restoreWorkspace(snapshot)
        : false;

    if (!restored) {
      applyStartupLayout(preferenceStore.getState().startupStyle);
    }

    ensureMessages();
    ensureWindowIntegrity();

    await applyInitialRoute();
    ensureWindowIntegrity();

    await runBootSequence({ loadMs, deepLink: isDeepLink() });

    state.setBooted(true);
    state.setStatus("ready");
    announceStartup();
    startPersistence();
    startUrlSync();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(error);
    state.setStatus("error", message);
    state.pushMessage(`Failed to load the garden: ${message}`, "error");
  }
}

/** Idempotent bootstrap, safe under React StrictMode double effects. */
export function bootstrap(): Promise<void> {
  if (!bootPromise) bootPromise = doBootstrap();
  return bootPromise;
}
