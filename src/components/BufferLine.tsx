import { useWorkspace } from "@/stores/hooks";
import { switchToBuffer } from "@/runtime/buffer/bufferManager";
import { findLeaf } from "@/runtime/window/windowManager";
import { BufferTypeIcon } from "@/components/Icon";

export function BufferLine() {
  const buffers = useWorkspace((state) => state.buffers);
  const focusedId = useWorkspace((state) => {
    const leaf = findLeaf(state.windows, state.focusedWindowId);
    return leaf?.bufferId ?? "";
  });

  const ordered = Object.values(buffers).sort((a, b) => a.createdAt - b.createdAt);

  return (
    <div className="buffer-line" aria-label="Open buffers">
      <div className="buffer-tabs">
        {ordered.map((buffer) => (
          <div
            key={buffer.id}
            className={`buffer-tab ${buffer.id === focusedId ? "is-current" : ""} ${
              buffer.type === "markdown" || buffer.type === "org" ? "is-file" : "is-special"
            }`}
          >
            <button
              type="button"
              aria-current={buffer.id === focusedId ? "page" : undefined}
              className="buffer-tab-name"
              onClick={() => switchToBuffer(buffer.id)}
              title={buffer.path ?? buffer.name}
            >
              <BufferTypeIcon type={buffer.type} />
              {buffer.loading ? "… " : ""}
              {buffer.draft ? "* " : ""}
              {buffer.name}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
