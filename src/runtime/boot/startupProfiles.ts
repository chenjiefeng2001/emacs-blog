import type { LeafWindow, SplitWindow, StartupStyle, WindowNode } from "@/shared/types";
import { preferenceStore } from "@/stores/preferenceStore";
import { workspaceStore } from "@/stores/workspaceStore";
import { ensureDashboard, ensureEshell } from "@/runtime/buffer/bufferManager";
import {
  deleteLeaf,
  findLeaf,
  listLeaves,
  nextWindowId,
  setSingleWindow,
  splitActiveWindow,
} from "@/runtime/window/windowManager";

export const STARTUP_STYLES: StartupStyle[] = ["tty-boot", "shell-split", "eshell-only"];

export const STARTUP_STYLE_LABELS: Record<StartupStyle, string> = {
  "tty-boot": "Boot into *Dashboard* (classic Emacs)",
  "shell-split": "Dashboard above, eshell drawer below",
  "eshell-only": "Land directly in *eshell*",
};

export function isStartupStyle(value: string): value is StartupStyle {
  return (STARTUP_STYLES as string[]).includes(value);
}

function leaf(bufferId: string, id = nextWindowId()): LeafWindow {
  return {
    kind: "leaf",
    id,
    bufferId,
    viewStates: bufferId ? { [bufferId]: { scrollTop: 0 } } : {},
  };
}

function dashboardAboveShell(dashboardId: string, shellId: string): SplitWindow {
  return {
    kind: "split",
    id: `split-${nextWindowId()}`,
    orientation: "column",
    ratio: 0.7,
    children: [leaf(dashboardId), leaf(shellId)],
  };
}

/** Apply one of the three startup layouts to the current frame. */
export function applyStartupLayout(style: StartupStyle): void {
  const state = workspaceStore.getState();
  const dashboard = ensureDashboard();

  if (style === "eshell-only") {
    setSingleWindow(ensureEshell());
    return;
  }
  if (style === "shell-split") {
    const shell = ensureEshell();
    const windows = dashboardAboveShell(dashboard, shell);
    state.setWindows(windows);
    state.setFocusedWindow(windows.children[1].id);
    return;
  }
  setSingleWindow(dashboard);
}

export function setStartupStyleWithLayout(style: StartupStyle): void {
  preferenceStore.getState().setStartupStyle(style);
  applyStartupLayout(style);
  workspaceStore
    .getState()
    .pushMessage(`Startup style: ${style} (${STARTUP_STYLE_LABELS[style]})`, "success");
}

function findParentSplitId(node: WindowNode, target: string): string | null {
  if (node.kind === "leaf") return null;
  if (node.children[0].id === target || node.children[1].id === target) return node.id;
  return (
    findParentSplitId(node.children[0], target) ??
    findParentSplitId(node.children[1], target)
  );
}

function withRatio(node: WindowNode, id: string, ratio: number): WindowNode {
  if (node.kind === "leaf") return node;
  if (node.id === id) return { ...node, ratio };
  return {
    ...node,
    children: [withRatio(node.children[0], id, ratio), withRatio(node.children[1], id, ratio)],
  };
}

function setLeafBuffer(node: WindowNode, id: string, bufferId: string): WindowNode {
  if (node.kind === "leaf") {
    return node.id === id
      ? { ...node, bufferId, viewStates: { ...node.viewStates, [bufferId]: { scrollTop: 0 } } }
      : node;
  }
  return {
    ...node,
    children: [
      setLeafBuffer(node.children[0], id, bufferId),
      setLeafBuffer(node.children[1], id, bufferId),
    ],
  };
}

/**
 * `C-x ~` / `M-x toggle-eshell`: open a 30% bottom drawer, or close it when it
 * is already visible. The drawer is a normal split with a normal buffer.
 */
export function toggleEshellDrawer(): void {
  const state = workspaceStore.getState();
  const shellId = ensureEshell();
  const leaves = listLeaves(state.windows);
  const existing = leaves.find(
    (entry) => state.buffers[entry.bufferId]?.type === "eshell",
  );

  if (existing) {
    if (leaves.length === 1) {
      setSingleWindow(ensureDashboard());
      state.pushMessage("Closed the eshell drawer", "success");
      return;
    }
    const windows = deleteLeaf(state.windows, existing.id);
    if (!windows) return;
    state.setWindows(windows);
    const nextFocus =
      findLeaf(windows, state.focusedWindowId)?.id ?? listLeaves(windows)[0]?.id ?? "win-1";
    state.setFocusedWindow(nextFocus);
    state.pushMessage("Closed the eshell drawer", "success");
    return;
  }

  if (state.windows.kind === "leaf") {
    const windows = dashboardAboveShell(state.windows.bufferId, shellId);
    state.setWindows(windows);
    state.setFocusedWindow(windows.children[1].id);
  } else {
    splitActiveWindow("column");
    const current = workspaceStore.getState();
    const focused = current.focusedWindowId;
    const parent = findParentSplitId(current.windows, focused);
    const windows = parent
      ? withRatio(setLeafBuffer(current.windows, focused, shellId), parent, 0.7)
      : setLeafBuffer(current.windows, focused, shellId);
    current.setWindows(windows);
  }
  state.pushMessage("Eshell drawer: C-x ~ or M-x toggle-eshell to close", "success");
}
