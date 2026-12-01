import type { CSSProperties, ReactNode } from "react";

/**
 * One Emacs text line. A buffer is a grid of these: fixed character columns,
 * a full-width highlight for the current line and a point (block cursor) in
 * the left margin. Mouse and RET both operate on the whole line.
 */
export interface EmacsLineColumn {
  content: ReactNode;
  className?: string;
  /** Any CSS width, e.g. "10ch" or "3ch". Omit for the flexible column. */
  width?: string;
  align?: "left" | "right" | "center";
  /** Screen-reader text when the visual content is decorative. */
  label?: string;
}

export interface EmacsLineProps {
  columns: EmacsLineColumn[];
  selected?: boolean;
  focused?: boolean;
  onActivate?: () => void;
  onPreview?: () => void;
  prefix?: ReactNode;
  suffix?: ReactNode;
  className?: string;
  ariaLabel?: string;
  title?: string;
}

function columnStyle(column: EmacsLineColumn): CSSProperties {
  if (!column.width) return { flex: "1 1 auto" };
  return {
    flex: `0 0 ${column.width}`,
    width: column.width,
    textAlign: column.align ?? "left",
  };
}

function Columns({ columns }: { columns: EmacsLineColumn[] }) {
  return (
    <>
      {columns.map((column, index) => (
        <span
          className={`emacs-line-col ${column.className ?? ""}`}
          key={`${index}-${column.width ?? "auto"}`}
          style={columnStyle(column)}
          aria-label={column.label}
        >
          {column.content}
        </span>
      ))}
    </>
  );
}

export function EmacsLine({
  columns,
  selected = false,
  focused = true,
  onActivate,
  onPreview,
  prefix,
  suffix,
  className,
  ariaLabel,
  title,
}: EmacsLineProps) {
  const bodyClass = "emacs-line-main";
  return (
    <div
      className={`emacs-line ${selected ? "is-selected" : ""} ${className ?? ""}`}
      data-selected={selected ? "true" : undefined}
      title={title}
      onPointerEnter={onPreview}
      onFocus={onPreview}
    >
      <span className="emacs-line-cursor" aria-hidden="true">
        {selected && (
          <span className={`emacs-point ${focused ? "is-solid" : "is-hollow"}`} />
        )}
      </span>
      {prefix ? <span className="emacs-line-prefix">{prefix}</span> : null}
      {onActivate ? (
        <button
          type="button"
          className={bodyClass}
          onClick={onActivate}
          aria-description={ariaLabel}
          aria-current={selected ? "true" : undefined}
        >
          <Columns columns={columns} />
        </button>
      ) : (
        <div className={bodyClass}>
          <Columns columns={columns} />
        </div>
      )}
      {suffix ? <span className="emacs-line-suffix">{suffix}</span> : null}
    </div>
  );
}

export function EmacsListHeader({
  columns,
  prefixLabel,
}: {
  columns: EmacsLineColumn[];
  prefixLabel?: string;
}) {
  return (
    <div className="emacs-line emacs-list-header" aria-hidden="true">
      <span className="emacs-line-cursor" />
      {prefixLabel ? <span className="emacs-line-prefix">{prefixLabel}</span> : null}
      <div className="emacs-line-main">
        <Columns columns={columns} />
      </div>
    </div>
  );
}

export function EmacsSection({
  title,
  count,
  hint,
  open,
  onToggle,
  onPreview,
  children,
}: {
  title: string;
  count?: number | string;
  hint?: string;
  open: boolean;
  onToggle: () => void;
  onPreview?: () => void;
  children: ReactNode;
}) {
  return (
    <section className={`dash-section ${open ? "is-open" : "is-folded"}`}>
      <button
        type="button"
        className="dash-section-header"
        onClick={onToggle}
        onPointerEnter={onPreview}
        aria-expanded={open}
      >
        <span className="dash-fold" aria-hidden="true">
          {open ? "▼" : "▶"}
        </span>
        <span className="dash-section-title">{title}</span>
        {count !== undefined && <span className="dash-section-count">({count})</span>}
        {hint && <span className="dash-section-hint">{hint}</span>}
      </button>
      {open && <div className="dash-section-body">{children}</div>}
    </section>
  );
}
