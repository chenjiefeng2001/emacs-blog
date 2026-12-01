import type { GraphBufferData, GraphData, GraphEdge, GraphNode } from "@/shared/types";

export interface GraphSubset {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** Direct neighbourhood of one node, including the node itself. */
export function focusSubset(data: GraphData, focusRoute?: string): GraphSubset {
  if (!focusRoute) return { nodes: data.nodes, edges: data.edges };
  const focus = data.nodes.find((node) => node.route === focusRoute);
  if (!focus) return { nodes: data.nodes, edges: data.edges };

  const neighborIds = new Set<string>([focusRoute]);
  for (const edge of data.edges) {
    if (edge.source === focusRoute) neighborIds.add(edge.target);
    if (edge.target === focusRoute) neighborIds.add(edge.source);
  }

  const nodes = data.nodes.filter((node) => neighborIds.has(node.route));
  const edges = data.edges.filter(
    (edge) => neighborIds.has(edge.source) && neighborIds.has(edge.target),
  );
  return { nodes, edges };
}

/** Stable display order for the keyboard-accessible node list. */
export function displayGraphNodes(data: GraphBufferData): GraphNode[] {
  const subset = focusSubset(data.data, data.focusRoute);
  return [...subset.nodes].sort((a, b) => {
    if (a.route === data.focusRoute) return -1;
    if (b.route === data.focusRoute) return 1;
    return b.degree - a.degree || a.title.localeCompare(b.title);
  });
}

export function graphForBuffer(data: GraphBufferData): GraphSubset {
  const subset = focusSubset(data.data, data.focusRoute);
  const order = displayGraphNodes(data);
  const rank = new Map(order.map((node, index) => [node.route, index]));
  return {
    nodes: [...subset.nodes].sort(
      (a, b) => (rank.get(a.route) ?? 0) - (rank.get(b.route) ?? 0),
    ),
    edges: subset.edges,
  };
}

export function selectedGraphNode(data: GraphBufferData): GraphNode | undefined {
  const nodes = displayGraphNodes(data);
  if (nodes.length === 0) return undefined;
  return nodes[Math.min(data.cursor, nodes.length - 1)];
}
