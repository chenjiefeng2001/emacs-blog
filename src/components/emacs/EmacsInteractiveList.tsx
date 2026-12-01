import { useEffect, useRef, type ReactNode } from "react";
import { workspaceStore } from "@/stores/workspaceStore";
import { EmacsLine, EmacsListHeader, type EmacsLineColumn } from "./EmacsLine";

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

/**
 * A buffer listing rendered as Emacs text lines: an optional column header,
 * one full-width line per row, a block cursor at point and an echo-area
 * preview when the row is selected or hovered.
 *
 * Keyboard navigation is dispatched by the buffer mode in the keymap runtime
 * (forward-item/backward-item); this component only keeps the selected row
 * visible and reports the selection to the echo area.
 */
export function EmacsInteractiveList({
  rows,
  cursor,
  focused,
  ariaLabel,
  header,
  emptyText,
  className,
}: {
  rows: EmacsListRow[];
  cursor: number;
  focused: boolean;
  ariaLabel: string;
  header?: EmacsLineColumn[];
  emptyText?: ReactNode;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const safeCursor = Math.min(cursor, Math.max(0, rows.length - 1));
  const selected = rows[safeCursor];

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [safeCursor, rows.length]);

  useEffect(() => {
    echoPreview(selected?.preview);
  }, [selected?.key, selected?.preview]);

  return (
    <div className={`emacs-list ${className ?? ""}`} ref={listRef} aria-label={ariaLabel}>
      {header ? <EmacsListHeader columns={header} /> : null}
      {rows.map((row, index) => (
        <EmacsLine
          key={row.key}
          columns={row.columns}
          prefix={row.prefix}
          className={row.className}
          selected={index === safeCursor}
          focused={focused}
          ariaLabel={row.ariaLabel}
          onActivate={row.onActivate}
          onPreview={() => {
            if (index !== safeCursor) {
              const next = rows[index];
              if (next) echoPreview(next.preview);
            }
          }}
        />
      ))}
      {rows.length === 0 && emptyText ? (
        <div className="emacs-empty">{emptyText}</div>
      ) : null}
    </div>
  );
}
