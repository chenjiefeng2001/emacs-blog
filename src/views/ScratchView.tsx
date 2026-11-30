import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { workspaceStore } from "@/stores/workspaceStore";

export function ScratchView({ buffer }: { buffer: AppBuffer }) {
  const text = buffer.scratchText ?? "";

  return (
    <div className="view scratch-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">{buffer.name}</h2>
          <p className="view-subtitle">Read-only scratch content · {text.split("\n").length} lines</p>
        </div>
        <div className="view-actions">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(text)
                .then(() =>
                  workspaceStore.getState().pushMessage("Scratch buffer copied", "success"),
                )
                .catch(() =>
                  workspaceStore.getState().pushMessage("Clipboard unavailable", "error"),
                );
            }}
          >
            Copy
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            Close
          </button>
        </div>
      </header>
      <pre className="scratch-text">{text}</pre>
      <footer className="view-footer">
        <span>Read-only</span>
        <span>
          <kbd>q</kbd> close
        </span>
      </footer>
    </div>
  );
}
