import { useEffect, useState } from "react";
import type { AppBuffer, LeafWindow } from "@/shared/types";
import { getModeDefinition } from "@/runtime/mode/modes";
import { listLeaves } from "@/runtime/window/windowManager";
import { useOnlineStatus } from "@/app/hooks";
import { usePreferences, useWorkspace } from "@/stores/hooks";
import { THEMES } from "@/shared/types";
import { resolveTheme } from "@/stores/preferenceStore";

function positionLabel(percent: number): string {
  if (percent <= 0.01) return "Top";
  if (percent >= 0.99) return "Bot";
  return `${Math.round(percent * 100)}%`;
}

export function ModeLine({
  window: leaf,
  buffer,
  active,
}: {
  window: LeafWindow;
  buffer?: AppBuffer;
  active: boolean;
}) {
  const windows = useWorkspace((state) => state.windows);
  const leaves = listLeaves(windows);
  const index = leaves.findIndex((entry) => entry.id === leaf.id);
  const mode = getModeDefinition(buffer?.mode ?? "dashboard");
  const online = useOnlineStatus();
  const themeName = usePreferences((state) => state.theme);
  const fontSize = usePreferences((state) => state.fontSize);
  const frameMode = usePreferences((state) => state.frameMode);
  const theme = THEMES.find((entry) => entry.name === themeName) ?? resolveTheme(themeName);
  const draft = Boolean(buffer?.draft);
  const [percent, setPercent] = useState(0);
  const editable = buffer?.type === "scratch" || buffer?.type === "eshell";
  const stateToken = draft ? "U:**" : editable ? "U:--" : "U:%%-";

  useEffect(() => {
    const container = document.querySelector<HTMLElement>(
      `[data-window-scroll="${leaf.id}"]`,
    );
    if (!container) return;
    const update = () => {
      const max = container.scrollHeight - container.clientHeight;
      setPercent(max > 0 ? Math.min(1, Math.max(0, container.scrollTop / max)) : 0);
    };
    update();
    container.addEventListener("scroll", update, { passive: true });
    const frame = window.requestAnimationFrame(update);
    return () => {
      window.cancelAnimationFrame(frame);
      container.removeEventListener("scroll", update);
    };
  }, [leaf.id, buffer?.id]);

  const detail = (() => {
    if (!buffer) return "no buffer";
    if (buffer.type === "markdown" || buffer.type === "org") return buffer.post?.date ?? "";
    if (buffer.type === "directory") return buffer.directory?.path ?? buffer.path ?? "";
    if (buffer.type === "search") return `${buffer.search?.hits.length ?? 0} hit(s)`;
    if (buffer.type === "listing") return `${buffer.listing?.items.length ?? 0} item(s)`;
    if (buffer.type === "todo") return `${buffer.todo?.filter ?? "all"} filter`;
    if (buffer.type === "graph") return `${buffer.graph?.data.nodes.length ?? 0} node(s)`;
    if (buffer.type === "pdf") return "PDF attachment";
    if (buffer.type === "image") return "image";
    if (buffer.type === "code") return buffer.asset?.language ?? "code";
    if (buffer.type === "keymap") return `${buffer.cursor ?? 0} at point`;
    if (buffer.type === "messages") return "system";
    if (buffer.type === "help") return "generated";
    return "";
  })();

  return (
    <footer className={`mode-line ${active ? "is-active" : "is-inactive"}`} aria-label="Mode line">
      <span
        className="mode-line-state"
        title={editable ? "Editable buffer" : "Read-only buffer"}
      >
        {stateToken}
      </span>
      <span className="mode-line-name">{buffer?.name ?? "*empty*"}</span>
      {buffer?.type === "eshell" && (
        <>
          <span className="mode-line-line">(L{buffer.shell?.transcript.length ?? 0})</span>
          <span className="mode-line-cwd">
            {buffer.shell?.cwd === "/" || !buffer.shell ? "[~]" : `[~${buffer.shell.cwd}]`}
          </span>
        </>
      )}
      <span className="mode-line-position">{positionLabel(percent)}</span>
      <span className="mode-line-mode">({mode.label})</span>
      {frameMode === "tty" ? (
        <span className="mode-line-encoding">tty</span>
      ) : (
        <span className="mode-line-encoding">UTF-8</span>
      )}
      {buffer?.loading && <span className="mode-line-loading">loading…</span>}
      <span className="mode-line-spacer" />
      {detail && <span className="mode-line-detail">{detail}</span>}
      {draft && <span className="mode-line-dev">DEV</span>}
      {frameMode === "gui" && (
        <>
          <span className="mode-line-theme">{theme.label}</span>
          <span className={`mode-line-net ${online ? "is-online" : "is-offline"}`}>
            {online ? "Online" : "Offline"}
          </span>
          <span className="mode-line-font">{fontSize}px</span>
        </>
      )}
      {index >= 0 && leaves.length > 1 && (
        <span className="mode-line-window">
          [{index + 1}/{leaves.length}]
        </span>
      )}
    </footer>
  );
}
