import { describe, expect, it } from "vitest";
import type { LeafWindow, WindowNode } from "@/shared/types";
import {
  deleteLeaf,
  findLeaf,
  leafCount,
  listLeaves,
  mapLeaves,
  nextLeaf,
  setLeafBuffer,
  setSplitRatio,
  splitLeaf,
  updateViewPoint,
  updateViewState,
} from "@/runtime/window/windowManager";

function leaf(id: string, bufferId = "buf-a"): LeafWindow {
  return { kind: "leaf", id, bufferId, viewStates: {} };
}

function split(
  id: string,
  orientation: "row" | "column",
  children: [WindowNode, WindowNode],
): WindowNode {
  return { kind: "split", id, orientation, ratio: 0.5, children };
}

describe("window tree", () => {
  it("walks leaves in reading order", () => {
    const tree = split("s1", "row", [
      split("s2", "column", [leaf("w1"), leaf("w2")]),
      leaf("w3"),
    ]);
    expect(listLeaves(tree).map((entry) => entry.id)).toEqual(["w1", "w2", "w3"]);
    expect(leafCount(tree)).toBe(3);
    expect(findLeaf(tree, "w2")?.id).toBe("w2");
  });

  it("splits a leaf into a new split and preserves the original buffer", () => {
    const tree = splitLeaf(leaf("w1"), "w1", "column", leaf("w2"));
    expect(tree).not.toBeNull();
    expect(tree?.kind).toBe("split");
    if (tree?.kind === "split") {
      expect(tree.orientation).toBe("column");
      expect(tree.children[0]).toMatchObject({ id: "w1", bufferId: "buf-a" });
      expect(tree.children[1]).toMatchObject({ id: "w2", bufferId: "buf-a" });
    }
  });

  it("deletes a leaf and promotes its sibling", () => {
    const tree = split("s1", "row", [leaf("w1"), leaf("w2")]);
    const after = deleteLeaf(tree, "w1");
    expect(after?.kind).toBe("leaf");
    expect((after as LeafWindow).id).toBe("w2");
  });

  it("returns null when deleting the only window", () => {
    expect(deleteLeaf(leaf("w1"), "w1")).toBeNull();
  });

  it("moves to the next window cyclically", () => {
    const tree = split("s1", "row", [leaf("w1"), leaf("w2")]);
    expect(nextLeaf(tree, "w1")?.id).toBe("w2");
    expect(nextLeaf(tree, "w2")?.id).toBe("w1");
  });

  it("clamps split ratios", () => {
    const tree = split("s1", "row", [leaf("w1"), leaf("w2")]);
    const tooSmall = setSplitRatio(tree, "s1", 0);
    const tooBig = setSplitRatio(tree, "s1", 1);
    expect(tooSmall.kind === "split" && tooSmall.ratio).toBe(0.15);
    expect(tooBig.kind === "split" && tooBig.ratio).toBe(0.85);
  });

  it("updates buffers and per-window scroll states", () => {
    const tree = split("s1", "row", [leaf("w1"), leaf("w2")]);
    const withBuffer = setLeafBuffer(tree, "w1", "buf-b");
    expect(findLeaf(withBuffer, "w1")?.bufferId).toBe("buf-b");

    const withScroll = updateViewState(withBuffer, "w1", "buf-b", 420);
    expect(findLeaf(withScroll, "w1")?.viewStates["buf-b"]?.scrollTop).toBe(420);
  });

  it("remembers window points independently of scroll and of other windows", () => {
    const tree = split("s1", "row", [leaf("w1"), leaf("w2")]);
    const withScroll = updateViewState(tree, "w1", "buf-a", 120);
    const withPoint = updateViewPoint(withScroll, "w1", "buf-a", {
      cursor: 7,
      column: 3,
      goalColumn: 9,
    });
    // Scroll memory survives a point update and vice versa.
    expect(findLeaf(withPoint, "w1")?.viewStates["buf-a"]?.scrollTop).toBe(120);
    expect(findLeaf(withPoint, "w1")?.viewStates["buf-a"]?.point).toEqual({
      cursor: 7,
      column: 3,
      goalColumn: 9,
    });
    const rescrolled = updateViewState(withPoint, "w1", "buf-a", 240);
    expect(findLeaf(rescrolled, "w1")?.viewStates["buf-a"]?.point?.cursor).toBe(7);
    expect(findLeaf(rescrolled, "w1")?.viewStates["buf-a"]?.scrollTop).toBe(240);

    // The other window has no point for this buffer yet (independent).
    expect(findLeaf(withPoint, "w2")?.viewStates["buf-a"]?.point).toBeUndefined();

    // Partial point updates merge instead of replacing.
    const moved = updateViewPoint(withPoint, "w1", "buf-a", { cursor: 8 });
    expect(findLeaf(moved, "w1")?.viewStates["buf-a"]?.point).toEqual({
      cursor: 8,
      column: 3,
      goalColumn: 9,
    });
  });

  it("maps leaves without mutating the original tree", () => {
    const tree = split("s1", "row", [leaf("w1"), leaf("w2")]);
    const mapped = mapLeaves(tree, (entry) => ({ ...entry, bufferId: "buf-z" }));
    expect(listLeaves(mapped).every((entry) => entry.bufferId === "buf-z")).toBe(true);
    expect(listLeaves(tree).every((entry) => entry.bufferId === "buf-a")).toBe(true);
  });
});
