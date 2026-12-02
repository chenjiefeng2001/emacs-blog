import { useEffect, useState } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { publicAssetUrl } from "@/content/base";
import type { ImageZoomAction } from "@/commands/media";
import { formatBytes, formatModified } from "@/features/directory";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { EmacsTextAction } from "@/components/emacs/EmacsTextAction";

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
      <div className="view-header">
        <span className="view-title">{buffer.name}</span>
        <span className="view-subtitle">
          {formatBytes(node?.size)} · modified {formatModified(node?.modified)} · {buffer.path}
        </span>
        <span className="view-actions">
          <EmacsTextAction
            className="emacs-text-button"
            ariaLabel="Zoom out"
            onClick={() => runCommand("image-zoom-out")}
          >
            [-]
          </EmacsTextAction>
          <span className="zoom-label">{Math.round(zoom * 100)}%</span>
          <EmacsTextAction
            className="emacs-text-button"
            ariaLabel="Zoom in"
            onClick={() => runCommand("image-zoom-in")}
          >
            [+]
          </EmacsTextAction>
          <EmacsTextAction
            className="emacs-text-button"
            onClick={() => runCommand("image-zoom-reset")}
          >
            [reset]
          </EmacsTextAction>
          <a className="emacs-text-button" href={url} target="_blank" rel="noopener noreferrer">
            [original]
          </a>
          <EmacsTextAction
            className="emacs-text-button"
            onClick={() => runCommand("kill-this-buffer")}
          >
            [close]
          </EmacsTextAction>
        </span>
      </div>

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

      <div className="view-footer">
        <span>+/- zoom · 0 reset · o original</span>
        <span>{zoom === 1 ? "fit width" : `${Math.round(zoom * 100)}%`}</span>
      </div>
    </div>
  );
}
