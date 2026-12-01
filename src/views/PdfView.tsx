import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { publicAssetUrl } from "@/content/base";
import { Download, ExternalLink } from "lucide-react";
import { CommandIcon } from "@/components/Icon";

export function PdfView({ buffer }: { buffer: AppBuffer }) {
  if (!buffer.path) return <div className="view pdf-view">PDF buffer has no path.</div>;
  const url = publicAssetUrl(buffer.path);

  return (
    <div className="view pdf-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">{buffer.name}</h2>
          <p className="view-subtitle">
            PDF attachment · rendered by the browser · <code>{buffer.path}</code>
          </p>
        </div>
        <div className="view-actions">
          <a className="btn" href={url} target="_blank" rel="noopener noreferrer">
            <CommandIcon icon={ExternalLink} />
            Open in new tab
          </a>
          <a className="btn" href={url} download>
            <CommandIcon icon={Download} />
            Download
          </a>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
            Close
          </button>
        </div>
      </header>

      <div className="pdf-frame-wrap">
        <iframe className="pdf-frame" src={url} title={`PDF: ${buffer.name}`} />
      </div>
      <p className="pdf-note">
        If your browser blocks the embedded PDF viewer, use <strong>Open in new tab</strong> or{" "}
        <strong>Download</strong>.
      </p>

      <footer className="view-footer">
        <span>
          Browser PDF viewer · <kbd>q</kbd> closes the buffer
        </span>
        <span>
          <kbd>o</kbd> opens in a new tab
        </span>
      </footer>
    </div>
  );
}
