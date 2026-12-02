import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { workspaceStore } from "@/stores/workspaceStore";
import { EmacsTextAction } from "@/components/emacs/EmacsTextAction";

export function ScratchView({ buffer }: { buffer: AppBuffer }) {
  const text = buffer.scratchText ?? "";
  const copy = () => {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => workspaceStore.getState().pushMessage("Scratch buffer copied", "success"))
      .catch(() => workspaceStore.getState().pushMessage("Clipboard unavailable", "error"));
  };

  return (
    <div className="view scratch-view">
      <div className="view-header">
        <span className="view-title">{buffer.name}</span>
        <span className="view-subtitle">
          Read-only scratch content · {text.split("\n").length} lines
        </span>
        <span className="view-actions">
          <EmacsTextAction className="emacs-text-button" onClick={copy}>
            [copy]
          </EmacsTextAction>
          <EmacsTextAction
            className="emacs-text-button"
            onClick={() => runCommand("kill-this-buffer")}
          >
            [close]
          </EmacsTextAction>
        </span>
      </div>
      <pre className="scratch-text">{text}</pre>
      <div className="view-footer">
        <span>Read-only</span>
        <span>q close</span>
      </div>
    </div>
  );
}
