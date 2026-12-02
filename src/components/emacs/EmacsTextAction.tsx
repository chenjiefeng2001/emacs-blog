import type { KeyboardEvent, MouseEvent, ReactNode } from "react";

/**
 * A text-only clickable region. Emacs has no widgets, so this renders a span
 * with link/button semantics and keyboard activation instead of a native
 * <button>.
 */
export function EmacsTextAction({
  children,
  onClick,
  disabled = false,
  className,
  title,
  ariaLabel,
  ariaCurrent,
}: {
  children: ReactNode;
  onClick?: (event?: MouseEvent<HTMLSpanElement>) => void;
  disabled?: boolean;
  className?: string;
  title?: string;
  ariaLabel?: string;
  ariaCurrent?: "true" | "page" | undefined;
}) {
  const activate = () => {
    if (disabled) return;
    onClick?.();
  };
  return (
    <span
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      aria-label={ariaLabel}
      aria-current={ariaCurrent}
      className={`${className ?? ""} ${disabled ? "is-disabled" : ""}`.trim()}
      title={title}
      onClick={(event) => {
        if (disabled) return;
        onClick?.(event);
      }}
      onKeyDown={(event: KeyboardEvent<HTMLSpanElement>) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        activate();
      }}
    >
      {children}
    </span>
  );
}
