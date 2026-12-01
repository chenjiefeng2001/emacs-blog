import { useWorkspace } from "@/stores/hooks";
import { switchToBuffer } from "@/runtime/buffer/bufferManager";
import { findLeaf } from "@/runtime/window/windowManager";

/** Optional `tab-bar-mode` line: plain buffer names, no icons or close glyphs. */
export function BufferLine() {
  const buffers = useWorkspace((state) => state.buffers);
  const focusedId = useWorkspace((state) => {
    const leaf = findLeaf(state.windows, state.focusedWindowId);
    return leaf?.bufferId ?? "";
  });

  const ordered = Object.values(buffers).sort((a, b) => a.createdAt - b.createdAt);

  return (
    <div className="buffer-line" aria-label="Buffer tab bar">
      {ordered.map((buffer) => (
        <button
          type="button"
          key={buffer.id}
          className={`buffer-tab ${buffer.id === focusedId ? "is-current" : ""}`}
          aria-current={buffer.id === focusedId ? "page" : undefined}
          onClick={() => switchToBuffer(buffer.id)}
          title={buffer.path ?? buffer.name}
        >
          {buffer.id === focusedId ? "[" : " "}
          {buffer.loading ? "… " : ""}
          {buffer.draft ? "* " : ""}
          {buffer.name}
          {buffer.id === focusedId ? "]" : " "}
        </button>
      ))}
    </div>
  );
}
