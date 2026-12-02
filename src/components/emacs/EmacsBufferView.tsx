import { useEffect, useRef, type ReactNode } from "react";
import { workspaceStore } from "@/stores/workspaceStore";

/** A column in a plain-text list row. Widths are terminal cells (`ch`). */
export interface EmacsLineColumn {
  content: ReactNode;
  className?: string;
  width?: string;
  align?: "left" | "right" | "center";
  label?: string;
}

export interface EmacsTextSpan {
  text: string;
  face:
    | "default"
    | "bold"
    | "comment"
    | "keyword"
    | "string"
    | "link"
    | "heading-1"
    | "heading-2"
    | "heading-3"
    | "todo"
    | "done"
    | "muted"
    | "error";
  /**
   * Only cursor RET or mouse-1 activates a span. It is rendered as plain text
   * (optionally underlined), never as a native button.
   */
  action?: () => void;
}

export interface EmacsBufferLine {
  lineNumber: number;
  spans: EmacsTextSpan[];
  /** Eldoc text shown in the echo area while point is on this line. */
  echoHint?: string;
  /** Headings expose their section fold key (TAB toggles it). */
  foldKey?: string;
  /** Aggregate TODO id, used by `org-toggle-todo`. */
  todoId?: string;
  /** Line face for whole-line treatments (source blocks, headings…). */
  kind?: "text" | "heading" | "blank" | "code" | "keyword" | "comment";
}

export function EmacsBufferView({
  lines,
  point,
  focused,
  ariaLabel,
  className,
  onPointChange,
}: {
  lines: EmacsBufferLine[];
  /** Index into `lines`, not the absolute source line number. */
  point: number;
  focused: boolean;
  ariaLabel: string;
  className?: string;
  onPointChange?: (index: number) => void;
}) {
  const viewRef = useRef<HTMLDivElement>(null);
  const lastEchoLine = useRef<number | null>(null);
  const safePoint = Math.min(Math.max(0, point), Math.max(0, lines.length - 1));
  const selected = lines[safePoint];

  useEffect(() => {
    viewRef.current
      ?.querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [safePoint, lines.length]);

  useEffect(() => {
    if (!focused) return;
    const lineNumber = selected?.lineNumber ?? null;
    if (lastEchoLine.current === null) {
      lastEchoLine.current = lineNumber;
      return;
    }
    if (lineNumber === lastEchoLine.current) return;
    lastEchoLine.current = lineNumber;
    if (selected?.echoHint) {
      workspaceStore.getState().echoTemporary(selected.echoHint, "hint");
    }
  }, [focused, selected?.lineNumber, selected?.echoHint]);

  return (
    <div
      className={`emacs-buffer-view ${className ?? ""}`}
      ref={viewRef}
      aria-label={ariaLabel}
      role="region"
      data-read-only="true"
    >
      {lines.map((line, index) => {
        const isPoint = index === safePoint;
        return (
          <div
            className={`emacs-line emacs-buffer-line ${isPoint ? "is-selected" : ""}`}
            data-selected={isPoint ? "true" : undefined}
            data-line-index={line.lineNumber}
            data-fold-key={line.foldKey}
            data-todo-id={line.todoId}
            data-line-kind={line.kind}
            key={`${line.lineNumber}-${index}`}
            onClick={() => {
              if (onPointChange) onPointChange(index);
            }}
            onPointerEnter={() => {
              if (line.echoHint) workspaceStore.getState().echoTemporary(line.echoHint, "hint");
            }}
          >
            <span className="emacs-line-cursor" aria-hidden="true">
              {isPoint && (
                <span className={`emacs-point ${focused ? "is-solid" : "is-hollow"}`} />
              )}
            </span>
            <span className="emacs-buffer-text">
              {line.spans.length === 0 ? "\u00a0" : null}
              {line.spans.map((span, spanIndex) => {
                const key = `${line.lineNumber}-${spanIndex}`;
                if (!span.action) {
                  return (
                    <span className={`emacs-face emacs-face-${span.face}`} key={key}>
                      {span.text}
                    </span>
                  );
                }
                return (
                  <span
                    className={`emacs-face emacs-face-${span.face} emacs-action`}
                    key={key}
                    data-emacs-action="true"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      span.action?.();
                    }}
                  >
                    {span.text}
                  </span>
                );
              })}
            </span>
          </div>
        );
      })}
      {lines.length === 0 && (
        <div className="emacs-line emacs-empty">
          <span className="emacs-line-cursor" aria-hidden="true" />
          <span className="emacs-buffer-text">(empty buffer)</span>
        </div>
      )}
    </div>
  );
}
