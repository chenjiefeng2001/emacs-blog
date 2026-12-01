import { useEffect, useRef } from "react";
import { CircleSlash } from "lucide-react";
import type { LeafWindow } from "@/shared/types";
import { useWorkspace } from "@/stores/hooks";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  focusWindow,
  getViewScroll,
  rememberScroll,
} from "@/runtime/window/windowManager";
import { BufferContent } from "./BufferContent";
import { ModeLine } from "./ModeLine";

export function WindowPane({ window: leaf, focused }: { window: LeafWindow; focused: boolean }) {
  const buffer = useWorkspace((state) => state.buffers[leaf.bufferId]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastRestoredKey = useRef<string>("");
  const saveTimer = useRef<number | null>(null);
  /** Latest observed scroll per buffer, immune to DOM swapping on buffer change. */
  const scrollPositions = useRef<Map<string, number>>(new Map());

  // Restore the reading position when the window switches to a new buffer.
  // Markdown buffers are restored only after their compiled HTML is present;
  // otherwise the loading skeleton is too short and scrollTop clamps to zero.
  useEffect(() => {
    if (!buffer) return;
    if (buffer.type === "markdown" && !buffer.post) return;

    const key = `${leaf.id}:${buffer.id}`;
    if (lastRestoredKey.current === key) return;
    lastRestoredKey.current = key;

    const element = scrollRef.current;
    if (!element) return;

    const perWindow = getViewScroll(leaf.id, buffer.id);
    const remembered = buffer.path
      ? preferenceStore.getState().readingPositions[buffer.path]
      : 0;
    const target = typeof perWindow === "number" ? perWindow : remembered ?? 0;

    element.scrollTop = target;
    scrollPositions.current.set(buffer.id, target);
    const frame = window.requestAnimationFrame(() => {
      element.scrollTop = target;
      scrollPositions.current.set(buffer.id, element.scrollTop);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [buffer, leaf.id]);

  const flushScroll = (bufferId: string, path?: string) => {
    const top = scrollPositions.current.get(bufferId);
    if (typeof top !== "number") return;
    rememberScroll(leaf.id, bufferId, top);
    if (path) preferenceStore.getState().setReadingPosition(path, top);
  };

  useEffect(() => {
    if (!buffer) return;
    const bufferId = buffer.id;
    const bufferPath = buffer.path;
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      flushScroll(bufferId, bufferPath);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buffer?.id, buffer?.path, leaf.id]);

  return (
    <section
      className={`window-pane ${focused ? "is-focused" : "is-inactive"}`}
      onPointerDown={() => focusWindow(leaf.id)}
      aria-label={buffer ? `Window: ${buffer.name}` : "Empty window"}
    >
      <div className="window-pane-body">
        <div className="window-fringe" aria-hidden="true">
          <span className="fringe-continuation">┆</span>
        </div>
        <div
          className="buffer-scroll"
          data-window-scroll={leaf.id}
          ref={scrollRef}
          onScroll={() => {
            const element = scrollRef.current;
            if (!element || !buffer) return;
            scrollPositions.current.set(buffer.id, element.scrollTop);
            if (saveTimer.current) window.clearTimeout(saveTimer.current);
            saveTimer.current = window.setTimeout(
              () => flushScroll(buffer.id, buffer.path),
              250,
            );
          }}
        >
          {buffer ? (
            <BufferContent buffer={buffer} windowId={leaf.id} focused={focused} />
          ) : (
            <EmptyWindow />
          )}
        </div>
      </div>
      <ModeLine window={leaf} buffer={buffer} active={focused} />
    </section>
  );
}

function EmptyWindow() {
  return (
    <div className="empty-window">
      <div className="empty-window-icon">
        <CircleSlash size={30} strokeWidth={1.5} aria-hidden="true" />
      </div>
      <p>This window has no buffer.</p>
      <p className="empty-window-hint">
        Press <kbd>C-x b</kbd> to switch buffers, or <kbd>M-x</kbd> to run a command.
      </p>
    </div>
  );
}
