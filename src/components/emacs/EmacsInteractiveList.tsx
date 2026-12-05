import { useEffect, type ReactNode } from "react";
import { padEndVisual, padStartVisual } from "@/utils/displayWidth";
import {
  EmacsBufferView,
  type EmacsBufferLine,
  type EmacsLineColumn,
  type EmacsTextSpan,
} from "./EmacsBufferView";
import { workspaceStore } from "@/stores/workspaceStore";

export interface EmacsListRow {
  key: string;
  columns: EmacsLineColumn[];
  /** Left-hand marker such as a dired mark or a TODO state. */
  prefix?: ReactNode;
  /** Extra class used for row faces (dired directories, done tasks, …). */
  className?: string;
  ariaLabel?: string;
  /** Eldoc preview written to the echo area when the row is selected. */
  preview?: string;
  /** Whole-row activation, usually RET or a mouse click. */
  onActivate?: () => void;
}

export function echoPreview(text?: string): void {
  if (!text) return;
  workspaceStore.getState().echoTemporary(text, "hint");
}

function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || node === false) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (typeof node === "object" && "props" in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return nodeText(props?.children);
  }
  return "";
}

function columnWidth(column: EmacsLineColumn): number {
  if (!column.width) return 0;
  const value = Number.parseFloat(column.width);
  return Number.isFinite(value) ? value : 0;
}

function faceForColumn(column: EmacsLineColumn): EmacsTextSpan["face"] {
  const name = column.className ?? "";
  if (name.includes("dired-name")) return "default";
  if (name.includes("listing-file") || name.includes("listing-meta")) return "muted";
  if (name.includes("buffer-crm")) return "keyword";
  if (name.includes("search-hit-title")) return "default";
  if (name.includes("search-hit-path") || name.includes("search-hit-date")) return "muted";
  return "default";
}

function columnsText(columns: EmacsLineColumn[], onActivate?: () => void): EmacsTextSpan[] {
  const spans: EmacsTextSpan[] = [];
  columns.forEach((column, index) => {
    const raw = nodeText(column.content);
    const width = columnWidth(column);
    let text = raw;
    if (width > 0) {
      text = column.align === "right" ? padStartVisual(raw, width) : padEndVisual(raw, width);
    }
    if (index < columns.length - 1 && width === 0) text += "  ";
    if (text === "") return;
    spans.push({ text, face: faceForColumn(column), action: onActivate });
  });
  return spans;
}

/**
 * A buffer listing rendered as Emacs text lines. All list buffers share this
 * renderer; it is ultimately a stack of `EmacsBufferLine` rows for
 * `<EmacsBufferView>`.
 */
export function EmacsInteractiveList({
  rows,
  cursor,
  focused,
  ariaLabel,
  header,
  emptyText,
  className,
  onCursorChange,
}: {
  rows: EmacsListRow[];
  cursor: number;
  focused: boolean;
  ariaLabel: string;
  header?: EmacsLineColumn[];
  emptyText?: ReactNode;
  className?: string;
  /**
   * Mouse-1 on a row places point (cursor) on that row first, then the
   * row's activation runs — the same order Emacs buttons observe.
   */
  onCursorChange?: (index: number) => void;
}) {
  const safeCursor = Math.min(cursor, Math.max(0, rows.length - 1));

  useEffect(() => {
    if (!rows[safeCursor]?.preview) return;
    echoPreview(rows[safeCursor]?.preview);
  }, [safeCursor, rows[safeCursor]?.preview, rows.length]);

  const lines: EmacsBufferLine[] = rows.map((row, index) => {
    const spans: EmacsTextSpan[] = [];
    if (row.prefix !== undefined && row.prefix !== null) {
      const prefix = nodeText(row.prefix);
      if (prefix.trim()) spans.push({ text: `${prefix} `, face: "todo" });
    }
    spans.push(...columnsText(row.columns, row.onActivate));
    return {
      lineNumber: index,
      spans,
      echoHint: row.preview,
    };
  });

  if (header) {
    const headerLine: EmacsBufferLine = {
      lineNumber: -1,
      spans: columnsText(header).map((span) => ({ ...span, face: "muted" })),
    };
    lines.unshift(headerLine);
  }

  if (rows.length === 0 && emptyText !== undefined) {
    lines.push({ lineNumber: lines.length, spans: inviteEmpty(emptyText) });
  }

  return (
    <EmacsBufferView
      lines={lines.length > 0 ? lines : [{ lineNumber: 0, spans: [] }]}
      point={header ? safeCursor + 1 : safeCursor}
      focused={focused}
      ariaLabel={ariaLabel}
      className={`emacs-interactive-list ${className ?? ""}`}
      onPointChange={
        onCursorChange
          ? (index) => {
              const rowIndex = header ? index - 1 : index;
              if (rowIndex >= 0 && rowIndex < rows.length) onCursorChange(rowIndex);
            }
          : undefined
      }
    />
  );
}

export function inviteEmpty(emptyText: ReactNode): EmacsTextSpan[] {
  const text = nodeText(emptyText);
  return text ? [{ text, face: "muted" }] : [];
}
