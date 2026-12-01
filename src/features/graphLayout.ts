import type { GraphEdge, GraphNode } from "@/shared/types";

export interface Point {
  x: number;
  y: number;
}

export interface GraphLayout {
  positions: Map<string, Point>;
  width: number;
  height: number;
}

function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic force-directed layout. No animation and no dependency: the
 * graph view computes a stable picture in a few hundred cheap iterations.
 */
export function layoutGraph(
  nodes: GraphNode[],
  edges: GraphEdge[],
  options: { width?: number; height?: number; iterations?: number } = {},
): GraphLayout {
  const width = options.width ?? 1000;
  const height = options.height ?? 680;
  const iterations = options.iterations ?? 300;
  const count = nodes.length;
  const positions = new Map<string, Point>();

  if (count === 0) return { positions, width, height };

  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * 0.34;

  nodes.forEach((node, index) => {
    const hash = hashString(node.id);
    const angle = (index / count) * Math.PI * 2 + (hash % 100) / 500;
    const jitter = 0.82 + ((hash >>> 8) % 100) / 300;
    positions.set(node.id, {
      x: centerX + Math.cos(angle) * radius * jitter,
      y: centerY + Math.sin(angle) * radius * jitter,
    });
  });

  const velocity = new Map<string, Point>(
    nodes.map((node) => [node.id, { x: 0, y: 0 }]),
  );
  const adjacency = edges.filter(
    (edge) => positions.has(edge.source) && positions.has(edge.target),
  );
  const k = Math.sqrt((width * height) / Math.max(1, count));

  for (let step = 0; step < iterations; step += 1) {
    const cooling = 1 - step / iterations;
    const forces = new Map<string, Point>(
      nodes.map((node) => [node.id, { x: 0, y: 0 }]),
    );

    for (let i = 0; i < count; i += 1) {
      const a = nodes[i];
      const pa = positions.get(a.id)!;
      for (let j = i + 1; j < count; j += 1) {
        const b = nodes[j];
        const pb = positions.get(b.id)!;
        let dx = pa.x - pb.x;
        let dy = pa.y - pb.y;
        let distance = Math.sqrt(dx * dx + dy * dy);
        if (distance < 0.01) {
          dx = (hashString(a.id + b.id) % 10) - 5;
          dy = (hashString(b.id + a.id) % 10) - 5;
          distance = Math.sqrt(dx * dx + dy * dy) || 1;
        }
        const repulsion = (k * k) / distance;
        const fx = (dx / distance) * repulsion;
        const fy = (dy / distance) * repulsion;
        const fa = forces.get(a.id)!;
        const fb = forces.get(b.id)!;
        fa.x += fx;
        fa.y += fy;
        fb.x -= fx;
        fb.y -= fy;
      }
    }

    for (const edge of adjacency) {
      const pa = positions.get(edge.source)!;
      const pb = positions.get(edge.target)!;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const distance = Math.sqrt(dx * dx + dy * dy) || 1;
      const attraction = (distance * distance) / k;
      const fx = (dx / distance) * attraction * 0.04;
      const fy = (dy / distance) * attraction * 0.04;
      const fa = forces.get(edge.source)!;
      const fb = forces.get(edge.target)!;
      fa.x += fx;
      fa.y += fy;
      fb.x -= fx;
      fb.y -= fy;
    }

    for (const node of nodes) {
      const position = positions.get(node.id)!;
      const force = forces.get(node.id)!;
      const vel = velocity.get(node.id)!;
      force.x += (centerX - position.x) * 0.012;
      force.y += (centerY - position.y) * 0.012;

      vel.x = (vel.x + force.x * 0.02) * 0.82;
      vel.y = (vel.y + force.y * 0.02) * 0.82;

      position.x = Math.max(40, Math.min(width - 40, position.x + vel.x * cooling));
      position.y = Math.max(40, Math.min(height - 40, position.y + vel.y * cooling));
    }
  }

  return { positions, width, height };
}
