import { describe, expect, it } from "vitest";
import type { GraphData } from "@/shared/types";
import {
  displayGraphNodes,
  focusSubset,
  graphForBuffer,
  selectedGraphNode,
} from "@/features/graph";
import { layoutGraph } from "@/features/graphLayout";

const data: GraphData = {
  nodes: [
    {
      id: "/a",
      title: "A",
      route: "/a",
      path: "/a.md",
      format: "markdown",
      category: "blog",
      tags: [],
      degree: 2,
    },
    {
      id: "/b",
      title: "B",
      route: "/b",
      path: "/b.org",
      format: "org",
      category: "notes",
      tags: ["x"],
      degree: 1,
    },
    {
      id: "/c",
      title: "C",
      route: "/c",
      path: "/c.md",
      format: "markdown",
      category: "blog",
      tags: [],
      degree: 1,
    },
  ],
  edges: [
    { source: "/a", target: "/b" },
    { source: "/a", target: "/c" },
  ],
};

describe("relationship graph", () => {
  it("computes a direct neighbourhood", () => {
    const subset = focusSubset(data, "/a");
    expect(subset.nodes.map((node) => node.route).sort()).toEqual(["/a", "/b", "/c"]);
    expect(subset.edges).toHaveLength(2);

    const leaf = focusSubset(data, "/b");
    expect(leaf.nodes.map((node) => node.route).sort()).toEqual(["/a", "/b"]);
    expect(leaf.edges).toHaveLength(1);
  });

  it("puts the focused node first and sorts by degree", () => {
    const buffer = { data, focusRoute: "/b", cursor: 0 };
    const nodes = displayGraphNodes(buffer);
    expect(nodes[0].route).toBe("/b");
    expect(nodes.map((node) => node.route)).toEqual(["/b", "/a"]);
    expect(selectedGraphNode(buffer)?.route).toBe("/b");
  });

  it("returns the whole graph without a focus route", () => {
    const subset = graphForBuffer({ data, cursor: 0 });
    expect(subset.nodes).toHaveLength(3);
    expect(subset.edges).toHaveLength(2);
  });

  it("lays out nodes deterministically inside the viewport", () => {
    const first = layoutGraph(data.nodes, data.edges, { iterations: 40 });
    const second = layoutGraph(data.nodes, data.edges, { iterations: 40 });
    expect(first.positions.size).toBe(3);
    for (const node of data.nodes) {
      const point = first.positions.get(node.id)!;
      expect(point).toEqual(second.positions.get(node.id));
      expect(Number.isFinite(point.x)).toBe(true);
      expect(point.x).toBeGreaterThanOrEqual(40);
      expect(point.x).toBeLessThanOrEqual(first.width - 40);
      expect(point.y).toBeGreaterThanOrEqual(40);
      expect(point.y).toBeLessThanOrEqual(first.height - 40);
    }
  });
});
