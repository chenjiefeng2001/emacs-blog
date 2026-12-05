import { useEffect, useState } from "react";
import type { AppBuffer, LeafWindow } from "@/shared/types";
import { getModeDefinition } from "@/runtime/mode/modes";
import { effectivePoint, listLeaves } from "@/runtime/window/windowManager";
import { useWorkspace } from "@/stores/hooks";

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
  const editable = buffer?.type === "scratch" || buffer?.type === "eshell";
  const modified = Boolean(buffer?.draft);
  const indicator = modified ? "**" : editable ? "--" : "%%";
  const stateToken = `-UUU:${indicator}--F1`;
  const shell = buffer?.type === "eshell" ? buffer.shell : undefined;
  const cwdLabel = !shell || shell.cwd === "/" ? "~" : `~${shell.cwd}`;
  // Report this window's point, not the buffer-global one another window moved.
  const point = buffer ? effectivePoint(leaf.id, buffer) : undefined;
  const lineNumber = shell ? shell.transcript.length : (point?.cursor ?? 0) + 1;
  const isTextBuffer = buffer?.type === "markdown" || buffer?.type === "org";
  const [view, setView] = useState({ percent: 0, all: false });

  useEffect(() => {
    const container = document.querySelector<HTMLElement>(
      `[data-window-scroll="${leaf.id}"]`,
    );
    if (!container) return;
    const update = () => {
      const max = container.scrollHeight - container.clientHeight;
      setView({
        percent: max > 0 ? Math.min(1, Math.max(0, container.scrollTop / max)) : 0,
        all: max <= 1,
      });
    };
    update();
    container.addEventListener("scroll", update, { passive: true });
    const frame = window.requestAnimationFrame(update);
    return () => {
      window.cancelAnimationFrame(frame);
      container.removeEventListener("scroll", update);
    };
  }, [leaf.id, buffer?.id]);

  const position = view.all ? "All" : positionLabel(view.percent);

  return (
    <footer className={`mode-line ${active ? "is-active" : "is-inactive"}`} aria-label="Mode line">
      <span className="mode-line-state">{stateToken}</span>
      <span className="mode-line-name">{buffer?.name ?? "*empty*"}</span>
      <span className="mode-line-position">{position}</span>
      <span className="mode-line-line">L{lineNumber}</span>
      {isTextBuffer && <span className="mode-line-line">C{(point?.column ?? 0) + 1}</span>}
      <span className="mode-line-cwd">{shell ? `[${cwdLabel}]` : ""}</span>
      <span className="mode-line-mode">
        ({mode.label}
        {shell ? ":run" : ""})
      </span>
      <span className="mode-line-spacer" />
      {buffer?.loading && <span className="mode-line-loading">loading…</span>}
      {index >= 0 && leaves.length > 1 && (
        <span className="mode-line-window">
          [{index + 1}/{leaves.length}]
        </span>
      )}
    </footer>
  );
}
