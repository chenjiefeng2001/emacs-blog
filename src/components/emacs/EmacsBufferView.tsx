import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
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

function lineText(line: EmacsBufferLine): string {
  return line.spans.map((span) => span.text).join("");
}

/** Map a mouse click to the character offset inside a rendered source line. */
function columnAtPointer(
  event: ReactMouseEvent<HTMLElement>,
  root: HTMLElement | null,
  text: string,
): number {
  if (!root || typeof document === "undefined") return 0;
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => CaretPosition | null;
  };
  let range: Range | null = null;
  if (doc.caretRangeFromPoint) {
    range = doc.caretRangeFromPoint(event.clientX, event.clientY);
  } else if (doc.caretPositionFromPoint) {
    const position = doc.caretPositionFromPoint(event.clientX, event.clientY);
    if (position) {
      range = document.createRange();
      range.setStart(position.offsetNode, position.offset);
      range.collapse(true);
    }
  }
  if (!range || !root.contains(range.startContainer)) return 0;
  const prefix = document.createRange();
  prefix.selectNodeContents(root);
  prefix.setEnd(range.startContainer, range.startOffset);
  const offset = prefix.toString().length;
  return Math.max(0, Math.min(offset, text.length));
}

export function EmacsBufferView({
  lines,
  point,
  column = 0,
  focused,
  ariaLabel,
  className,
  highlightLine = true,
  lineNumbers = false,
  truncateLines = false,
  onPointChange,
}: {
  lines: EmacsBufferLine[];
  /** Index into `lines`, not the absolute source line number. */
  point: number;
  /** Character offset for the block cursor inside the selected line. */
  column?: number;
  focused: boolean;
  ariaLabel: string;
  className?: string;
  /** `hl-line-mode`: paint the selected row across the window. */
  highlightLine?: boolean;
  /** `display-line-numbers-mode`: a right-aligned line-number gutter. */
  lineNumbers?: boolean;
  /** `toggle-truncate-lines`: clip long lines instead of soft-wrapping. */
  truncateLines?: boolean;
  onPointChange?: (index: number, column: number) => void;
}) {
  const viewRef = useRef<HTMLDivElement>(null);
  const lastEchoLine = useRef<number | null>(null);
  const safePoint = Math.min(Math.max(0, point), Math.max(0, lines.length - 1));
  const selected = lines[safePoint];
  const gutterWidth = `${Math.max(1, ...lines.map((line) => String(line.lineNumber + 1).length)) + 1}ch`;

  useEffect(() => {
    viewRef.current
      ?.querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [safePoint, column, lines.length]);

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
      className={`emacs-buffer-view ${lineNumbers ? "has-line-numbers" : ""} ${
        truncateLines ? "is-truncated" : ""
      } ${className ?? ""}`}
      style={{ "--emacs-gutter-width": gutterWidth } as CSSProperties}
      ref={viewRef}
      aria-label={ariaLabel}
      role="region"
      data-read-only="true"
    >
      {lines.map((line, index) => {
        const isPoint = index === safePoint;
        const text = lineText(line);
        const cursorColumn = isPoint ? Math.min(Math.max(0, column), text.length) : -1;
        const children: ReactNode[] = [];
        let offset = 0;
        let cursorRendered = false;

        const renderSpan = (
          span: EmacsTextSpan,
          from: number,
          to: number,
          at: number,
        ) => {
          const value = span.text.slice(from, to);
          if (!value) return;
          const key = `${line.lineNumber}:${at}`;
          if (!span.action) {
            children.push(
              <span className={`emacs-face emacs-face-${span.face}`} key={key}>
                {value}
              </span>,
            );
            return;
          }
          children.push(
            <span
              className={`emacs-face emacs-face-${span.face} emacs-action`}
              key={key}
              data-emacs-action="true"
              data-span-start={at}
              data-span-end={at + value.length}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                span.action?.();
              }}
            >
              {value}
            </span>,
          );
        };

        for (const span of line.spans) {
          const start = offset;
          const end = start + span.text.length;
          offset = end;
          if (cursorColumn >= start && cursorColumn < end) {
            const at = cursorColumn - start;
            renderSpan(span, 0, at, start);
            children.push(
              <span
                className={`emacs-cursor ${focused ? "is-solid" : "is-hollow"}`}
                key={`${line.lineNumber}:cursor`}
                data-emacs-action={span.action ? "true" : undefined}
                data-span-start={span.action ? start + at : undefined}
                data-span-end={span.action ? start + at + 1 : undefined}
                onClick={
                  span.action
                    ? (event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        span.action?.();
                      }
                    : undefined
                }
              >
                {span.text[at]}
              </span>,
            );
            renderSpan(span, at + 1, span.text.length, start + at + 1);
            cursorRendered = true;
            continue;
          }
          renderSpan(span, 0, span.text.length, start);
        }

        // Point at end of line: the terminal paints the cursor over the blank
        // cell after the last character, exactly like `emacs -nw`.
        if (isPoint && !cursorRendered) {
          children.push(
            <span
              className={`emacs-cursor ${focused ? "is-solid" : "is-hollow"}`}
              key={`${line.lineNumber}:cursor`}
            >
              {"\u00a0"}
            </span>,
          );
        }

        return (
          <div
            className={`emacs-line emacs-buffer-line ${
              isPoint && highlightLine ? "is-selected" : ""
            }`}
            data-selected={isPoint ? "true" : undefined}
            data-line-index={line.lineNumber}
            data-fold-key={line.foldKey}
            data-todo-id={line.todoId}
            data-line-kind={line.kind}
            key={`${line.lineNumber}-${index}`}
            onClick={(event) => {
              if (!onPointChange) return;
              const root = event.currentTarget.querySelector<HTMLElement>(
                ".emacs-buffer-text",
              );
              onPointChange(index, columnAtPointer(event, root, text));
            }}
            onPointerEnter={() => {
              if (line.echoHint) workspaceStore.getState().echoTemporary(line.echoHint, "hint");
            }}
          >
            {lineNumbers && (
              <span
                className={`emacs-line-number ${isPoint ? "is-point" : ""}`}
                aria-hidden="true"
              >
                {line.lineNumber + 1}
              </span>
            )}
            <span className="emacs-buffer-text">
              {children.length === 0 ? "\u00a0" : children}
            </span>
          </div>
        );
      })}
      {lines.length === 0 && (
        <div className="emacs-line emacs-empty">
          <span className="emacs-buffer-text">(empty buffer)</span>
        </div>
      )}
    </div>
  );
}
