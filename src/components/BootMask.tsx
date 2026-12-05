import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePreferences, useWorkspace } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import { buildBootLines, isDeepLink, shouldShowBootMask } from "@/runtime/boot/bootSequence";

/** The shell command being "typed" when the mask rises. */
const HEADER = "$ emacs -nw";
/** Milliseconds per typed header character. */
const TYPE_INTERVAL_MS = 28;
/** Milliseconds between boot-log lines. */
const LINE_INTERVAL_MS = 170;
/** Pause on the finished log before the mask lifts. */
const FINISH_PAUSE_MS = 500;

/**
 * Terminal startup mask. It rises on the first frame (covering the
 * loading screen), types `$ emacs -nw`, waits for content with a
 * "Loading content…" line, then replays the real boot log line by line
 * and lifts. Any keypress (intercepted in useGlobalKeymap) or click
 * dismisses it immediately. Controlled by the `showBootAnimation`
 * preference (SPC t a); plays once per page load.
 */
export function BootMask() {
  const active = useWorkspace((state) => state.bootMaskActive);
  const status = useWorkspace((state) => state.status);
  const hydrated = usePreferences((state) => state.hydrated);
  const claimed = useRef(false);
  const finish = useCallback(() => {
    workspaceStore.getState().setBootMaskActive(false);
  }, []);

  // Claim the mask as soon as preferences are hydrated (bootstrap does
  // that synchronously before fetching content, so the mask still rises
  // over the loading screen rather than after it).
  useEffect(() => {
    if (claimed.current || !hydrated) return;
    claimed.current = true;
    if (shouldShowBootMask()) {
      workspaceStore.getState().setBootMaskActive(true);
    }
  }, [hydrated]);

  const ready = status === "ready";
  const bootLines = useMemo<string[]>(
    () => (ready ? buildBootLines(isDeepLink()) : []),
    [ready],
  );
  const totalSteps = HEADER.length + bootLines.length;
  const [steps, setSteps] = useState(0);

  useEffect(() => {
    if (active) setSteps(0);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    if (status === "error") {
      finish();
      return;
    }
    if (steps >= totalSteps) {
      if (!ready) return;
      const id = window.setTimeout(finish, FINISH_PAUSE_MS);
      return () => window.clearTimeout(id);
    }
    const delay = steps < HEADER.length ? TYPE_INTERVAL_MS : LINE_INTERVAL_MS;
    const id = window.setTimeout(() => setSteps((count) => count + 1), delay);
    return () => window.clearTimeout(id);
  }, [active, status, steps, totalSteps, ready, finish]);

  if (!active) return null;

  const typedHeader = HEADER.slice(0, Math.min(steps, HEADER.length));
  const revealedLines = Math.max(
    0,
    Math.min(bootLines.length, steps - HEADER.length),
  );
  const typingHeader = steps < HEADER.length;
  const cursorAfter: "header" | "loading" | number =
    typingHeader || revealedLines === 0
      ? "header"
      : !ready
        ? "loading"
        : revealedLines - 1;

  return (
    <div
      className="boot-mask"
      role="status"
      aria-label="Terminal startup animation. Press any key or click to skip."
      onPointerDown={finish}
    >
      <div className="boot-mask-body">
        <div className="boot-line is-revealed is-command">
          {typedHeader}
          {cursorAfter === "header" ? (
            <span className="boot-cursor" aria-hidden="true" />
          ) : null}
        </div>
        {!ready &&
          (steps >= HEADER.length ? (
            <div className="boot-line is-revealed">
              Loading content…
              {cursorAfter === "loading" ? (
                <span className="boot-cursor" aria-hidden="true" />
              ) : null}
            </div>
          ) : null)}
        {bootLines.slice(0, revealedLines).map((line, index) => (
          <div key={`${index}-${line}`} className="boot-line is-revealed">
            {line}
            {cursorAfter === index ? (
              <span className="boot-cursor" aria-hidden="true" />
            ) : null}
          </div>
        ))}
      </div>
      <div className="boot-mask-hint">press any key to skip</div>
    </div>
  );
}
