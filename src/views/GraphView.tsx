import { useMemo } from "react";
import type { AppBuffer } from "@/shared/types";
import { displayGraphNodes, graphForBuffer, selectedGraphNode } from "@/features/graph";
import { openRoutePath } from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { echoPreview, EmacsInteractiveList, type EmacsListRow } from "@/components/emacs/EmacsInteractiveList";

/**
 * A graph buffer is still a text buffer. Nodes are listed one per line; the
 * selected node's metadata is echoed, never drawn as a web graph.
 */
export function GraphView({
  buffer,
  focused,
}: {
  buffer: AppBuffer;
  focused: boolean;
}) {
  const data = buffer.graph;
  const subset = useMemo(
    () => (data ? graphForBuffer(data) : { nodes: [], edges: [] }),
    [data],
  );
  const ordered = useMemo(() => (data ? displayGraphNodes(data) : []), [data]);
  const cursor = Math.min(data?.cursor ?? 0, Math.max(0, ordered.length - 1));
  const selected = data ? selectedGraphNode(data) : undefined;

  if (!data) {
    return <div className="view graph-view">Graph data is unavailable.</div>;
  }

  const rows: EmacsListRow[] = ordered.map((node, index) => {
    const open = () => openRoutePath(node.route);
    return {
      key: node.id,
      ariaLabel: `Open ${node.title}`,
      preview: `${node.title} · ${node.format === "org" ? "Org" : "Markdown"} · ${node.category} · ${node.degree} link(s)`,
      onActivate: open,
      columns: [
        { content: index === cursor ? "*" : " ", width: "1ch", className: "graph-node-dot" },
        { content: node.title, className: "graph-node-title" },
        {
          content: node.format === "org" ? "ORG" : "MD",
          width: "3ch",
          className: "graph-node-format",
        },
        {
          content: `${node.degree}`,
          width: "5ch",
          align: "right",
          className: "graph-node-meta",
        },
        { content: node.category, width: "12ch", className: "graph-node-category" },
      ],
    };
  });

  return (
    <div className="view graph-view">
      <div className="view-header">
        <span className="view-title">*Graph*</span>
        <span className="view-subtitle">
          {subset.nodes.length} node(s) · {subset.edges.length} link(s)
          {data.focusRoute ? ` · focused on ${data.focusRoute}` : " · whole garden"}
        </span>
      </div>

      <EmacsInteractiveList
        rows={rows}
        cursor={cursor}
        focused={focused}
        ariaLabel="Graph nodes"
        className="graph-node-list"
        emptyText="No graph nodes."
        onCursorChange={(index) => {
          if (buffer.graph) {
            workspaceStore
              .getState()
              .patchBuffer(buffer.id, { graph: { ...buffer.graph, cursor: index } });
          }
        }}
      />

      {selected && (
        <div className="graph-details" onPointerEnter={() => echoPreview(selected.title)}>
          <div className="emacs-section-title">{selected.title}</div>
          <div>
            {selected.format === "org" ? "Org note" : "Markdown article"} · {selected.category} ·{" "}
            {selected.degree} connection(s)
          </div>
          {selected.tags.length > 0 && (
            <div className="graph-tags">{selected.tags.map((tag) => `#${tag}`).join(" ")}</div>
          )}
          <div className="emacs-hint">RET opens the selected node · M-x graph-focus-selected</div>
        </div>
      )}

      <div className="view-footer">
        <span>n/p move · RET open · q close</span>
        <span>Edges come from resolved internal links and wiki/Org links</span>
      </div>
    </div>
  );
}
