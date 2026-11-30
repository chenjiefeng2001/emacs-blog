import { useWorkspace } from "@/stores/hooks";
import { killBuffer, switchToBuffer } from "@/runtime/buffer/bufferManager";
import { findLeaf } from "@/runtime/window/windowManager";

export function BufferLine() {
  const buffers = useWorkspace((state) => state.buffers);
  const focusedId = useWorkspace((state) => {
    const leaf = findLeaf(state.windows, state.focusedWindowId);
    return leaf?.bufferId ?? "";
  });

  const ordered = Object.values(buffers).sort((a, b) => a.createdAt - b.createdAt);

  return (
    <div className="buffer-line" aria-label="Open buffers">
      <span className="buffer-line-label">Buffers</span>
      <div className="buffer-tabs">
        {ordered.map((buffer) => (
          <div
            key={buffer.id}
            className={`buffer-tab ${buffer.id === focusedId ? "is-current" : ""} ${
              buffer.type === "markdown" ? "is-file" : "is-special"
            }`}
          >
            <button
              type="button"
              aria-current={buffer.id === focusedId ? "page" : undefined}
              className="buffer-tab-name"
              onClick={() => switchToBuffer(buffer.id)}
              title={buffer.path ?? buffer.name}
            >
              {buffer.loading && <span className="dot dot-loading" aria-label="loading" />}
              {buffer.draft && <span className="dot dot-draft" aria-label="draft" />}
              {buffer.name}
            </button>
            <button
              type="button"
              className="buffer-tab-close"
              aria-label={`Kill ${buffer.name}`}
              onClick={(event) => {
                event.stopPropagation();
                killBuffer(buffer.id);
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <span className="buffer-line-count">{ordered.length}</span>
    </div>
  );
}
