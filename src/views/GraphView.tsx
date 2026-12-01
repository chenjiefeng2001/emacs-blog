import { useEffect, useMemo, useRef } from "react";
import type { AppBuffer, GraphNode } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { displayGraphNodes, graphForBuffer, selectedGraphNode } from "@/features/graph";
import { layoutGraph } from "@/features/graphLayout";
import { openRoutePath } from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { EmacsLine } from "@/components/emacs/EmacsLine";
import { Play } from "lucide-react";
import { CommandIcon } from "@/components/Icon";

const PALETTE = [
  "#8fbcbb", "#a3be8c", "#88c0d0", "#ebcb8b", "#b48ead",
  "#d08770", "#81a1c1", "#5e81ac", "#c9827a", "#a3a3a3",
];

function colorForCategory(category: string): string {
  let hash = 0;
  for (let index = 0; index < category.length; index += 1) {
    hash = (hash * 31 + category.charCodeAt(index)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

function truncate(text: string, limit = 26): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

export function GraphView({
  buffer,
  focused,
}: {
  buffer: AppBuffer;
  focused: boolean;
}) {
  const data = buffer.graph;
  const listRef = useRef<HTMLDivElement>(null);

  const subset = useMemo(
    () => (data ? graphForBuffer(data) : { nodes: [], edges: [] }),
    [data],
  );
  const layout = useMemo(
    () => layoutGraph(subset.nodes, subset.edges),
    [subset.nodes, subset.edges],
  );
  const ordered = useMemo(() => (data ? displayGraphNodes(data) : []), [data]);
  const cursor = Math.min(data?.cursor ?? 0, Math.max(0, ordered.length - 1));
  const selected = data ? selectedGraphNode(data) : undefined;
  const selectedId = selected?.route;

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  if (!data) {
    return <div className="view graph-view">Graph data is unavailable.</div>;
  }

  const selectNode = (node: GraphNode, open = false) => {
    const index = ordered.findIndex((entry) => entry.route === node.route);
    if (index >= 0) {
      workspaceStore.getState().patchBuffer(buffer.id, {
        graph: { ...data, cursor: index },
      });
    }
    if (open) openRoutePath(node.route);
  };

  const degrees = subset.nodes.map((node) => node.degree);
  const maxDegree = Math.max(1, ...degrees);
  const categories = [...new Set(data.data.nodes.map((node) => node.category))].sort();

  return (
    <div className="view graph-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">Relationship Graph</h2>
          <p className="view-subtitle">
            {subset.nodes.length} node(s) · {subset.edges.length} link(s)
            {data.focusRoute ? ` · focused on ${data.focusRoute}` : " · whole garden"}
          </p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("open-graph")}>
            <CommandIcon command="open-graph" />
            Whole graph
          </button>
          <button
            type="button"
            onClick={() => runCommand("graph-focus-selected")}
            disabled={!selected}
          >
            <CommandIcon command="graph-focus-selected" />
            Focus selected
          </button>
          <button
            type="button"
            onClick={() => {
              if (selected) openRoutePath(selected.route);
            }}
            disabled={!selected}
          >
            <CommandIcon icon={Play} />
            Open selected
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
            Close
          </button>
        </div>
      </header>

      <div className="graph-layout">
        <div className="graph-canvas-wrap">
          <svg
            className="graph-canvas"
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            role="img"
            aria-label="Article relationship graph"
          >
            <defs>
              <marker
                id="graph-arrow"
                viewBox="0 0 10 10"
                refX="18"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
              </marker>
            </defs>

            {subset.edges.map((edge) => {
              const from = layout.positions.get(edge.source);
              const to = layout.positions.get(edge.target);
              if (!from || !to) return null;
              const active = edge.source === selectedId || edge.target === selectedId;
              return (
                <line
                  key={`${edge.source}->${edge.target}`}
                  className={`graph-edge ${active ? "is-active" : ""}`}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  markerEnd="url(#graph-arrow)"
                />
              );
            })}

            {subset.nodes.map((node) => {
              const point = layout.positions.get(node.id);
              if (!point) return null;
              const radius = 8 + (node.degree / maxDegree) * 10;
              const isSelected = node.route === selectedId;
              const isFocus = node.route === data.focusRoute;
              return (
                <g
                  key={node.id}
                  className={`graph-node ${isSelected ? "is-selected" : ""} ${
                    isFocus ? "is-focus" : ""
                  }`}
                  transform={`translate(${point.x} ${point.y})`}
                  onClick={() => selectNode(node, true)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectNode(node, true);
                    }
                  }}
                  onPointerEnter={() => selectNode(node)}
                  role="button"
                  tabIndex={0}
                  aria-label={truncate(node.title)}
                  aria-description={`Open ${node.title}`}
                >
                  <circle r={radius} fill={colorForCategory(node.category)} />
                  <text y={radius + 14} textAnchor="middle">
                    {truncate(node.title)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <aside className="graph-sidebar">
          <div className="graph-legend">
            {categories.map((category) => (
              <span key={category}>
                <i style={{ background: colorForCategory(category) }} />
                {category}
              </span>
            ))}
          </div>

          <div className="graph-node-list emacs-list" ref={listRef} aria-label="Graph nodes">
            {ordered.map((node, index) => (
              <EmacsLine
                key={node.id}
                selected={index === cursor}
                focused={focused}
                onActivate={() => selectNode(node, true)}
                onPreview={() => {
                  selectNode(node);
                  workspaceStore
                    .getState()
                    .echoTemporary(
                      `${node.title} · ${node.category} · ${node.degree} link(s)`,
                      "hint",
                    );
                }}
                ariaLabel={`Open ${node.title}`}
                columns={[
                  {
                    content: (
                      <span
                        className="graph-node-dot"
                        style={{ background: colorForCategory(node.category) }}
                      />
                    ),
                    width: "2ch",
                  },
                  { content: node.title, className: "graph-node-title" },
                  {
                    content: node.format === "org" ? "ORG" : "MD",
                    width: "3ch",
                    className: `graph-node-format is-${node.format ?? "markdown"}`,
                  },
                  {
                    content: `${node.degree} link(s)`,
                    width: "10ch",
                    align: "right",
                    className: "graph-node-meta",
                  },
                ]}
              />
            ))}
          </div>

          {selected && (
            <div className="graph-details">
              <h3>{selected.title}</h3>
              <p>
                {selected.format === "org" ? "Org note" : "Markdown article"} ·{" "}
                {selected.category} · {selected.degree} connection(s)
              </p>
              {selected.tags.length > 0 && (
                <div className="tag-cloud">
                  {selected.tags.map((tag) => (
                    <span className="tag-chip tag-chip-sm" key={tag}>
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openRoutePath(selected.route)}
              >
                Open {selected.title}
              </button>
            </div>
          )}
        </aside>
      </div>

      <footer className="view-footer">
        <span>
          <kbd>n</kbd>/<kbd>p</kbd> select · <kbd>RET</kbd> open · <kbd>q</kbd> close
        </span>
        <span>Edges come from resolved internal links and wiki/Org links</span>
      </footer>
    </div>
  );
}
