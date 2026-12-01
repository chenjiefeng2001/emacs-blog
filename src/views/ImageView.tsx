import { useEffect, useState } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { publicAssetUrl } from "@/content/base";
import type { ImageZoomAction } from "@/commands/media";
import { formatBytes, formatModified } from "@/features/directory";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { ExternalLink } from "lucide-react";
import { CommandIcon } from "@/components/Icon";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

export function ImageView({ buffer, focused }: { buffer: AppBuffer; focused: boolean }) {
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setZoom(1);
    setFailed(false);
  }, [buffer.path]);

  useEffect(() => {
    const listener = (event: Event) => {
      if (!focused) return;
      const action = (event as CustomEvent<ImageZoomAction>).detail;
      setZoom((current) => {
        if (action === "in") return clampZoom(current + 0.25);
        if (action === "out") return clampZoom(current - 0.25);
        return 1;
      });
    };
    window.addEventListener("emacs-blog:image-zoom", listener);
    return () => window.removeEventListener("emacs-blog:image-zoom", listener);
  }, [focused]);

  if (!buffer.path) return <div className="view image-view">Image buffer has no path.</div>;
  const url = publicAssetUrl(buffer.path);
  const node = getVirtualFilesystem().getNode(buffer.path);

  return (
    <div className="view image-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">{buffer.name}</h2>
          <p className="view-subtitle">
            {formatBytes(node?.size)} · modified {formatModified(node?.modified)} ·{" "}
            <code>{buffer.path}</code>
          </p>
        </div>
        <div className="view-actions">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => runCommand("image-zoom-out")}
          >
            <CommandIcon command="image-zoom-out" />
          </button>
          <span className="zoom-label">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => runCommand("image-zoom-in")}
          >
            <CommandIcon command="image-zoom-in" />
          </button>
          <button type="button" onClick={() => runCommand("image-zoom-reset")}>
            <CommandIcon command="image-zoom-reset" />
            Reset
          </button>
          <a className="btn" href={url} target="_blank" rel="noopener noreferrer">
            <CommandIcon icon={ExternalLink} />
            Open original
          </a>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
            Close
          </button>
        </div>
      </header>

      <div className="image-stage">
        {failed ? (
          <div className="inline-error">Could not load {url}</div>
        ) : (
          <img
            className="image-browser"
            src={url}
            alt={buffer.name}
            style={{ width: `${zoom * 100}%` }}
            onError={() => setFailed(true)}
          />
        )}
      </div>

      <footer className="view-footer">
        <span>
          <kbd>+</kbd>/<kbd>-</kbd> zoom · <kbd>0</kbd> reset · <kbd>o</kbd> original
        </span>
        <span>{zoom === 1 ? "fit width" : `${Math.round(zoom * 100)}%`}</span>
      </footer>
    </div>
  );
}
