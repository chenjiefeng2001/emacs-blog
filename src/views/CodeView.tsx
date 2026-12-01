import { useEffect, useState } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { loadCode, type CodeFileData } from "@/content/contentLoader";
import { publicAssetUrl } from "@/content/base";
import { formatBytes, formatModified } from "@/features/directory";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { ExternalLink } from "lucide-react";
import { CommandIcon } from "@/components/Icon";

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
      <header className="view-header">
        <div>
          <h2 className="view-title">{buffer.name}</h2>
          <p className="view-subtitle">
            {code?.language ?? buffer.asset?.language ?? "text"} ·{" "}
            {formatBytes(node?.size)} · {formatModified(node?.modified)} ·{" "}
            <code>{buffer.path}</code>
          </p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("toggle-code-wrap")}>
            <CommandIcon command="toggle-code-wrap" />
            {wrap ? "No wrap" : "Wrap"}
          </button>
          <button type="button" onClick={() => runCommand("copy-code")}>
            <CommandIcon command="copy-code" />
            Copy
          </button>
          <a className="btn" href={url} target="_blank" rel="noopener noreferrer">
            <CommandIcon icon={ExternalLink} />
            Raw file
          </a>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
            Close
          </button>
        </div>
      </header>

      {error && <div className="inline-error">{error}</div>}
      {!code && !error && <div className="loading-row">Loading highlighted source…</div>}

      {code && (
        <div
          className={`code-body ${wrap ? "is-wrapped" : ""}`}
          dangerouslySetInnerHTML={{ __html: code.html }}
        />
      )}

      <footer className="view-footer">
        <span>
          {code ? `${code.lines} line(s) · ${code.language}` : "—"} ·{" "}
          <kbd>w</kbd> wrap · <kbd>q</kbd> close
        </span>
        <span>Highlighted at build time with Shiki</span>
      </footer>
    </div>
  );
}
