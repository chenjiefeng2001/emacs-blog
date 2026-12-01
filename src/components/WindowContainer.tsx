import { useRef, useState } from "react";
import type { WindowNode } from "@/shared/types";
import { useWorkspace } from "@/stores/hooks";
import { resizeSplit, findLeaf } from "@/runtime/window/windowManager";
import { useMediaQuery } from "@/app/hooks";
import { WindowPane } from "./WindowPane";

function SplitView({ node, focusedId }: { node: Extract<WindowNode, { kind: "split" }>; focusedId: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    setDragging(true);

    const onMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const ratio =
        node.orientation === "row"
          ? (moveEvent.clientX - rect.left) / rect.width
          : (moveEvent.clientY - rect.top) / rect.height;
      resizeSplit(node.id, ratio);
    };
    const onUp = () => {
      setDragging(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.classList.remove("is-resizing");
    };

    document.body.classList.add("is-resizing");
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div
      className={`window-split ${dragging ? "is-dragging" : ""}`}
      data-orientation={node.orientation}
      ref={containerRef}
      style={{ flexDirection: node.orientation === "row" ? "row" : "column" }}
    >
      <div className="split-child" style={{ flex: `${node.ratio} 1 0%` }}>
        <WindowView node={node.children[0]} focusedId={focusedId} />
      </div>
      <div
        className="split-handle"
        role="separator"
        aria-orientation={node.orientation === "row" ? "vertical" : "horizontal"}
        onPointerDown={startDrag}
        title={node.orientation === "row" ? "Drag to resize (│ vertical border)" : "Drag to resize"}
      >
        {node.orientation === "row" && (
          <span className="split-border-char" aria-hidden="true">
            │
          </span>
        )}
      </div>
      <div className="split-child" style={{ flex: `${1 - node.ratio} 1 0%` }}>
        <WindowView node={node.children[1]} focusedId={focusedId} />
      </div>
    </div>
  );
}

function WindowView({ node, focusedId }: { node: WindowNode; focusedId: string }) {
  if (node.kind === "leaf") {
    return <WindowPane window={node} focused={node.id === focusedId} />;
  }
  return <SplitView node={node} focusedId={focusedId} />;
}

export function WindowContainer() {
  const windows = useWorkspace((state) => state.windows);
  const focusedId = useWorkspace((state) => state.focusedWindowId);
  const isMobile = useMediaQuery("(max-width: 900px)");

  if (isMobile) {
    const leaf = findLeaf(windows, focusedId);
    if (!leaf) return <div className="window-empty">No window</div>;
    return (
      <div className="window-container is-mobile">
        <WindowPane window={leaf} focused />
      </div>
    );
  }

  return (
    <div className="window-container">
      <WindowView node={windows} focusedId={focusedId} />
    </div>
  );
}
