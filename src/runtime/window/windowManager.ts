import { workspaceStore } from "@/stores/workspaceStore";
import type { LeafWindow, SplitWindow, WindowNode, WindowPoint } from "@/shared/types";

let windowCounter = 0;

export function nextWindowId(): string {
  windowCounter += 1;
  return `win-${Date.now().toString(36)}-${windowCounter}`;
}

/* ------------------------------------------------------------------ */
/* Pure tree operations (unit-tested without React or the store)       */
/* ------------------------------------------------------------------ */

export function findLeaf(node: WindowNode, id: string): LeafWindow | null {
  if (node.kind === "leaf") return node.id === id ? node : null;
  return findLeaf(node.children[0], id) ?? findLeaf(node.children[1], id);
}

export function findSplit(node: WindowNode, id: string): SplitWindow | null {
  if (node.kind === "leaf") return null;
  if (node.id === id) return node;
  return findSplit(node.children[0], id) ?? findSplit(node.children[1], id);
}

/** In-order traversal: left-to-right, top-to-bottom for nested splits. */
export function listLeaves(node: WindowNode): LeafWindow[] {
  if (node.kind === "leaf") return [node];
  return [...listLeaves(node.children[0]), ...listLeaves(node.children[1])];
}

export function leafIds(node: WindowNode): string[] {
  return listLeaves(node).map((leaf) => leaf.id);
}

export function mapLeaves(
  node: WindowNode,
  fn: (leaf: LeafWindow) => LeafWindow,
): WindowNode {
  if (node.kind === "leaf") return fn(node);
  return {
    ...node,
    children: [mapLeaves(node.children[0], fn), mapLeaves(node.children[1], fn)],
  };
}

export function replaceLeaf(
  node: WindowNode,
  leafId: string,
  replacement: WindowNode,
): WindowNode {
  if (node.kind === "leaf") return node.id === leafId ? replacement : node;
  return {
    ...node,
    children: [
      replaceLeaf(node.children[0], leafId, replacement),
      replaceLeaf(node.children[1], leafId, replacement),
    ],
  };
}

export function splitLeaf(
  node: WindowNode,
  leafId: string,
  orientation: "row" | "column",
  newLeaf: LeafWindow,
): WindowNode | null {
  const target = findLeaf(node, leafId);
  if (!target) return null;
  const split: SplitWindow = {
    kind: "split",
    id: `split-${nextWindowId()}`,
    orientation,
    ratio: 0.5,
    children: [target, newLeaf],
  };
  return replaceLeaf(node, leafId, split);
}

/**
 * Remove a leaf. Returns the replacement subtree, or null when the removed
 * leaf was the only window.
 */
export function deleteLeaf(node: WindowNode, leafId: string): WindowNode | null {
  if (node.kind === "leaf") return node.id === leafId ? null : node;
  const [left, right] = node.children;
  if (left.kind === "leaf" && left.id === leafId) return right;
  if (right.kind === "leaf" && right.id === leafId) return left;
  const nextLeft = deleteLeaf(left, leafId);
  const nextRight = deleteLeaf(right, leafId);
  if (!nextLeft) return nextRight;
  if (!nextRight) return nextLeft;
  return { ...node, children: [nextLeft, nextRight] };
}

export function nextLeaf(node: WindowNode, currentId: string): LeafWindow | null {
  const leaves = listLeaves(node);
  if (leaves.length === 0) return null;
  const index = leaves.findIndex((leaf) => leaf.id === currentId);
  if (index < 0) return leaves[0];
  return leaves[(index + 1) % leaves.length];
}

export function setSplitRatio(
  node: WindowNode,
  splitId: string,
  ratio: number,
): WindowNode {
  if (node.kind === "leaf") return node;
  const clamped = Math.min(0.85, Math.max(0.15, ratio));
  if (node.id === splitId) return { ...node, ratio: clamped };
  return {
    ...node,
    children: [
      setSplitRatio(node.children[0], splitId, ratio),
      setSplitRatio(node.children[1], splitId, ratio),
    ],
  };
}

export function setLeafBuffer(
  node: WindowNode,
  leafId: string,
  bufferId: string,
): WindowNode {
  return mapLeaves(node, (leaf) =>
    leaf.id === leafId
      ? {
          ...leaf,
          bufferId,
        }
      : leaf,
  );
}

export function updateViewState(
  node: WindowNode,
  leafId: string,
  bufferId: string,
  scrollTop: number,
): WindowNode {
  return mapLeaves(node, (leaf) => {
    if (leaf.id !== leafId) return leaf;
    return {
      ...leaf,
      viewStates: {
        ...leaf.viewStates,
        [bufferId]: {
          ...leaf.viewStates[bufferId],
          scrollTop: Math.max(0, scrollTop),
        },
      },
    };
  });
}

/** Set (merge) the remembered point of one window for one buffer. */
export function updateViewPoint(
  node: WindowNode,
  leafId: string,
  bufferId: string,
  point: WindowPoint,
): WindowNode {
  return mapLeaves(node, (leaf) => {
    if (leaf.id !== leafId) return leaf;
    const existing = leaf.viewStates[bufferId];
    return {
      ...leaf,
      viewStates: {
        ...leaf.viewStates,
        [bufferId]: {
          scrollTop: existing?.scrollTop ?? 0,
          point: { ...existing?.point, ...point },
        },
      },
    };
  });
}

export function leafCount(node: WindowNode): number {
  return node.kind === "leaf" ? 1 : leafCount(node.children[0]) + leafCount(node.children[1]);
}

/* ------------------------------------------------------------------ */
/* Imperative wrappers (operate on the single source of truth)         */
/* ------------------------------------------------------------------ */

export function getFocusedLeaf(): LeafWindow | null {
  const state = workspaceStore.getState();
  return findLeaf(state.windows, state.focusedWindowId);
}

export function splitActiveWindow(orientation: "row" | "column") {
  const state = workspaceStore.getState();
  const focused = findLeaf(state.windows, state.focusedWindowId);
  if (!focused) {
    state.pushMessage("No focused window to split", "error");
    return;
  }
  const newLeaf: LeafWindow = {
    kind: "leaf",
    id: nextWindowId(),
    bufferId: focused.bufferId,
    // Emacs split-window: the new window starts at the same point the old
    // window had for this buffer (then the two points diverge freely).
    viewStates: focused.bufferId
      ? {
          [focused.bufferId]: {
            scrollTop: focused.viewStates[focused.bufferId]?.scrollTop ?? 0,
            point: {
              ...focused.viewStates[focused.bufferId]?.point,
            },
          },
        }
      : {},
  };
  const windows = splitLeaf(state.windows, focused.id, orientation, newLeaf);
  if (!windows) return;
  state.setWindows(windows);
  state.setFocusedWindow(newLeaf.id);
  state.pushMessage(
    orientation === "column"
      ? "Split window below (C-x 2)"
      : "Split window right (C-x 3)",
    "success",
  );
}

export function deleteActiveWindow() {
  const state = workspaceStore.getState();
  if (state.windows.kind === "leaf") {
    state.pushMessage("Only one window; use C-x 1 to keep it.", "hint");
    return;
  }
  const order = listLeaves(state.windows);
  const currentIndex = order.findIndex((leaf) => leaf.id === state.focusedWindowId);
  const candidate = order[currentIndex + 1] ?? order[currentIndex - 1];
  const windows = deleteLeaf(state.windows, state.focusedWindowId);
  if (!windows) return;
  const remaining = listLeaves(windows);
  state.setWindows(windows);
  state.setFocusedWindow(
    candidate && remaining.some((leaf) => leaf.id === candidate.id)
      ? candidate.id
      : remaining[0]?.id ?? "win-1",
  );
  state.pushMessage("Window deleted", "success");
}

export function deleteOtherWindows() {
  const state = workspaceStore.getState();
  const focused = findLeaf(state.windows, state.focusedWindowId);
  if (!focused) return;
  state.setWindows(focused);
  state.pushMessage("Deleted other windows", "success");
}

export function otherWindow(): boolean {
  const state = workspaceStore.getState();
  if (listLeaves(state.windows).length < 2) {
    state.pushMessage("Only one window", "hint");
    return false;
  }
  const next = nextLeaf(state.windows, state.focusedWindowId);
  if (!next) {
    state.pushMessage("No other window", "hint");
    return false;
  }
  state.setFocusedWindow(next.id);
  return true;
}

export function focusWindow(id: string) {
  const state = workspaceStore.getState();
  if (!findLeaf(state.windows, id)) return;
  if (state.focusedWindowId !== id) state.setFocusedWindow(id);
}

export function showBufferInWindow(windowId: string, bufferId: string) {
  const state = workspaceStore.getState();
  const windows = setLeafBuffer(state.windows, windowId, bufferId);
  state.setWindows(windows);
  if (state.focusedWindowId !== windowId) state.setFocusedWindow(windowId);
  state.touchBuffer(bufferId);
}

export function clearWindowBuffer(bufferId: string, fallbackBufferId: string) {
  const state = workspaceStore.getState();
  const windows = mapLeaves(state.windows, (leaf) =>
    leaf.bufferId === bufferId ? { ...leaf, bufferId: fallbackBufferId } : leaf,
  );
  state.setWindows(windows);
}

export function rememberScroll(windowId: string, bufferId: string, scrollTop: number) {
  const state = workspaceStore.getState();
  const windows = updateViewState(state.windows, windowId, bufferId, scrollTop);
  state.setWindows(windows);
}

export function getViewScroll(windowId: string, bufferId: string): number | undefined {
  const focused = findLeaf(workspaceStore.getState().windows, windowId);
  return focused?.viewStates[bufferId]?.scrollTop;
}

/** Remember point for (window, buffer) without disturbing scroll memory. */
export function rememberWindowPoint(windowId: string, bufferId: string, point: WindowPoint) {
  const state = workspaceStore.getState();
  state.setWindows(updateViewPoint(state.windows, windowId, bufferId, point));
}

export function getWindowPoint(
  windowId: string | null | undefined,
  bufferId: string,
): WindowPoint | undefined {
  if (!windowId) return undefined;
  const leaf = findLeaf(workspaceStore.getState().windows, windowId);
  return leaf?.viewStates[bufferId]?.point;
}

/**
 * The effective point of a buffer in a window: the window's remembered
 * point when it has one, otherwise the buffer point (first display).
 */
export function effectivePoint(
  windowId: string | null | undefined,
  buffer: { cursor?: number; column?: number; goalColumn?: number; id: string },
): Required<WindowPoint> {
  const remembered = getWindowPoint(windowId, buffer.id);
  return {
    cursor: remembered?.cursor ?? buffer.cursor ?? 0,
    column: remembered?.column ?? buffer.column ?? 0,
    goalColumn: remembered?.goalColumn ?? buffer.goalColumn ?? buffer.column ?? 0,
  };
}

export function resizeSplit(splitId: string, ratio: number) {
  const state = workspaceStore.getState();
  state.setWindows(setSplitRatio(state.windows, splitId, ratio));
}

/** Collapse the whole frame to a single window showing bufferId. */
export function setSingleWindow(bufferId: string, windowId = "win-1") {
  const state = workspaceStore.getState();
  state.setWindows({
    kind: "leaf",
    id: windowId,
    bufferId,
    viewStates: bufferId ? { [bufferId]: { scrollTop: 0 } } : {},
  });
  state.setFocusedWindow(windowId);
}
