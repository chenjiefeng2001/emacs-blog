import { useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspace } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import { buildBootLines, isDeepLink } from "@/runtime/boot/bootSequence";

/** Milliseconds between revealed boot lines. */
const LINE_INTERVAL_MS = 160;
/** Pause on the finished log before the mask lifts. */
const FINISH_PAUSE_MS = 450;

/**
 * Terminal startup mask: replays the boot log line by line under a
 * full-frame cover, like `emacs -nw` starting in a TTY. Any keypress
 * (intercepted in useGlobalKeymap) or click dismisses it immediately.
 * Controlled by the `showBootAnimation` preference (SPC t a).
 */
export function BootMask() {
  const active = useWorkspace((state) => state.bootMaskActive);
  const finish = useCallback(() => {
    workspaceStore.getState().setBootMaskActive(false);
  }, []);

  const lines = useMemo<string[]>(
    () => (active ? ["$ emacs -nw", ...buildBootLines(isDeepLink())] : []),
    [active],
  );
  const [revealed, setRevealed] = useState(0);

  useEffect(() => {
    if (!active) {
      setRevealed(0);
      return;
    }
    setRevealed(0);
    const id = window.setInterval(() => {
      setRevealed((count) => {
        if (count >= lines.length) {
          window.clearInterval(id);
          return count;
        }
        return count + 1;
      });
    }, LINE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [active, lines.length]);

  useEffect(() => {
    if (!active || lines.length === 0 || revealed < lines.length) return;
    const id = window.setTimeout(finish, FINISH_PAUSE_MS);
    return () => window.clearTimeout(id);
  }, [active, revealed, lines.length, finish]);

  if (!active) return null;

  const done = revealed >= lines.length;

  return (
    <div
      className="boot-mask"
      role="status"
      aria-label="Terminal startup animation. Press any key or click to skip."
      onPointerDown={finish}
    >
      <div className="boot-mask-body">
        {lines.map((line, index) => (
          <div
            key={`${index}-${line}`}
            className={`boot-line ${index < revealed ? "is-revealed" : ""} ${
              index === 0 ? "is-command" : ""
            }`}
          >
            {line}
            {index === revealed - 1 && !done ? <span className="boot-cursor" aria-hidden="true" /> : null}
            {done && index === lines.length - 1 ? (
              <span className="boot-cursor" aria-hidden="true" />
            ) : null}
          </div>
        ))}
      </div>
      <div className="boot-mask-hint">press any key to skip</div>
    </div>
  );
}
