import { useEffect, useState } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { loadCode, type CodeFileData } from "@/content/contentLoader";
import { publicAssetUrl } from "@/content/base";
import { formatBytes, formatModified } from "@/features/directory";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { EmacsTextAction } from "@/components/emacs/EmacsTextAction";

export function CodeView({ buffer, focused }: { buffer: AppBuffer; focused: boolean }) {
  const [code, setCode] = useState<CodeFileData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wrap, setWrap] = useState(false);

  useEffect(() => {
    if (!buffer.path) return;
    setCode(null);
    setError(null);
    let ignore = false;
    loadCode(buffer.path)
      .then((data) => {
        if (!ignore) setCode(data);
      })
      .catch((caught: unknown) => {
        if (!ignore) setError(caught instanceof Error ? caught.message : String(caught));
      });
    return () => {
      ignore = true;
    };
  }, [buffer.path]);

  useEffect(() => {
    const listener = () => {
      if (focused) setWrap((current) => !current);
    };
    window.addEventListener("emacs-blog:code-wrap", listener);
    return () => window.removeEventListener("emacs-blog:code-wrap", listener);
  }, [focused]);

  if (!buffer.path) return <div className="view code-view">Code buffer has no path.</div>;
  const node = getVirtualFilesystem().getNode(buffer.path);
  const url = publicAssetUrl(buffer.path);

  return (
    <div className="view code-view">
      <div className="view-header">
        <span className="view-title">{buffer.name}</span>
        <span className="view-subtitle">
          {code?.language ?? buffer.asset?.language ?? "text"} · {formatBytes(node?.size)} ·{" "}
          {formatModified(node?.modified)} · {buffer.path}
        </span>
        <span className="view-actions">
          <EmacsTextAction
            className="emacs-text-button"
            onClick={() => runCommand("toggle-code-wrap")}
          >
            [{wrap ? "no wrap" : "wrap"}]
          </EmacsTextAction>
          <EmacsTextAction className="emacs-text-button" onClick={() => runCommand("copy-code")}>
            [copy]
          </EmacsTextAction>
          <a className="emacs-text-button" href={url} target="_blank" rel="noopener noreferrer">
            [raw]
          </a>
          <EmacsTextAction
            className="emacs-text-button"
            onClick={() => runCommand("kill-this-buffer")}
          >
            [close]
          </EmacsTextAction>
        </span>
      </div>

      {error && <div className="inline-error">{error}</div>}
      {!code && !error && <div className="loading-row">Loading highlighted source…</div>}

      {code && (
        <div
          className={`code-body ${wrap ? "is-wrapped" : ""}`}
          dangerouslySetInnerHTML={{ __html: code.html }}
        />
      )}

      <div className="view-footer">
        <span>{code ? `${code.lines} line(s) · ${code.language}` : "—"}</span>
        <span>w wrap · q close · raw opens the file</span>
      </div>
    </div>
  );
}
