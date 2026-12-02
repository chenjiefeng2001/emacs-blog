import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { publicAssetUrl } from "@/content/base";
import { EmacsTextAction } from "@/components/emacs/EmacsTextAction";

export function PdfView({ buffer }: { buffer: AppBuffer }) {
  if (!buffer.path) return <div className="view pdf-view">PDF buffer has no path.</div>;
  const url = publicAssetUrl(buffer.path);

  return (
    <div className="view pdf-view">
      <div className="view-header">
        <span className="view-title">{buffer.name}</span>
        <span className="view-subtitle">PDF attachment · rendered by the browser · {buffer.path}</span>
        <span className="view-actions">
          <a className="emacs-text-button" href={url} target="_blank" rel="noopener noreferrer">
            [open in new tab]
          </a>
          <a className="emacs-text-button" href={url} download>
            [download]
          </a>
          <EmacsTextAction
            className="emacs-text-button"
            onClick={() => runCommand("kill-this-buffer")}
          >
            [close]
          </EmacsTextAction>
        </span>
      </div>

      <div className="pdf-frame-wrap">
        <iframe className="pdf-frame" src={url} title={`PDF: ${buffer.name}`} />
      </div>
      <p className="pdf-note">
        If your browser blocks the embedded PDF viewer, use open in new tab or download.
      </p>

      <div className="view-footer">
        <span>Browser PDF viewer</span>
        <span>q close · o opens in a new tab</span>
      </div>
    </div>
  );
}
