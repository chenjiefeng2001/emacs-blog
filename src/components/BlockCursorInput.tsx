import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";

export interface BlockCursorHandle {
  focus(): void;
  setCaretToEnd(): void;
}

interface BlockCursorInputProps {
  value: string;
  onChange(value: string): void;
  /**
   * Application-level keys. Return true when handled. The component runs its
   * own line-editing keys only for unhandled events.
   */
  onKeyDown?: (event: ReactKeyboardEvent<HTMLInputElement>) => boolean;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}

/**
 * A terminal input: a transparent native input captures focus, IME and
 * selection, while a three-span text layer paints a real block cursor.
 *
 * This keeps Chinese input methods working (composition events, candidate
 * window placement) without losing the solid reverse-video caret.
 */
export const BlockCursorInput = forwardRef<BlockCursorHandle, BlockCursorInputProps>(
  function BlockCursorInput(
    { value, onChange, onKeyDown, ariaLabel, placeholder, className, autoFocus },
    ref,
  ) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [caret, setCaret] = useState(value.length);
    const [focused, setFocused] = useState(Boolean(autoFocus));
    const [composition, setComposition] = useState<{ start: number; length: number } | null>(
      null,
    );

    useImperativeHandle(ref, () => ({
      focus() {
        inputRef.current?.focus();
      },
      setCaretToEnd() {
        const input = inputRef.current;
        if (!input) return;
        const end = input.value.length;
        input.setSelectionRange(end, end);
        setCaret(end);
      },
    }));

    const syncCaret = (input: HTMLInputElement | null) => {
      if (!input) return 0;
      const position = input.selectionStart ?? input.value.length;
      setCaret(position);
      return position;
    };

    const setValue = (next: string, nextCaret: number) => {
      onChange(next);
      setCaret(nextCaret);
      requestAnimationFrame(() => {
        const input = inputRef.current;
        if (!input) return;
        input.setSelectionRange(nextCaret, nextCaret);
      });
    };

    const lineEdit = (event: ReactKeyboardEvent<HTMLInputElement>): boolean => {
      const input = inputRef.current;
      if (!input) return false;
      const start = input.selectionStart ?? 0;
      const end = input.selectionEnd ?? start;
      const compress = event.ctrlKey || event.metaKey;

      if (compress && !event.altKey && event.key.toLowerCase() === "a") {
        event.preventDefault();
        input.setSelectionRange(0, 0);
        setCaret(0);
        return true;
      }
      if (compress && !event.altKey && event.key.toLowerCase() === "e") {
        event.preventDefault();
        const position = value.length;
        input.setSelectionRange(position, position);
        setCaret(position);
        return true;
      }
      if (compress && !event.altKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        const position = Math.max(0, start - 1);
        input.setSelectionRange(position, position);
        setCaret(position);
        return true;
      }
      if (compress && !event.altKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        const position = Math.min(value.length, end + 1);
        input.setSelectionRange(position, position);
        setCaret(position);
        return true;
      }
      if (event.altKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        const head = value.slice(0, start).replace(/\s+$/, "");
        const trimmed = head.replace(/[^\s]*$/, "");
        const position = trimmed.length;
        input.setSelectionRange(position, position);
        setCaret(position);
        return true;
      }
      if (event.altKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        const rest = value.slice(end);
        const match = /\s*\S+/.exec(rest);
        const position = end + (match ? match[0].length : 0);
        input.setSelectionRange(position, position);
        setCaret(position);
        return true;
      }
      if (compress && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const prefix = value.slice(0, start);
        setValue(prefix, prefix.length);
        return true;
      }
      if (compress && !event.altKey && event.key.toLowerCase() === "u") {
        event.preventDefault();
        const next = value.slice(end);
        setValue(next, 0);
        return true;
      }
      if (compress && !event.altKey && event.key.toLowerCase() === "w") {
        event.preventDefault();
        const head = value.slice(0, start).replace(/\s+$/, "");
        const keep = head.replace(/[^\s]*$/, "");
        const next = keep + value.slice(end);
        setValue(next, keep.length);
        return true;
      }
      return false;
    };

    const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.defaultPrevented) return;
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
      if (onKeyDown?.(event)) {
        if (!event.defaultPrevented) event.preventDefault();
        return;
      }
      if (lineEdit(event)) return;
      if (event.key === "Tab") {
        event.preventDefault();
      }
    };

    const renderBody = () => {
      if (!value && !focused) {
        return (
          <>
            <span className="block-cursor-at is-hollow"> </span>
            {placeholder ? <span className="block-cursor-placeholder">{placeholder}</span> : null}
          </>
        );
      }
      if (composition) {
        const start = Math.min(composition.start, value.length);
        return (
          <>
            <span>{value.slice(0, start)}</span>
            <span className="block-cursor-composing">{value.slice(start)}</span>
            <span className="block-cursor-at is-hollow"> </span>
          </>
        );
      }
      const position = Math.min(caret, value.length);
      const before = value.slice(0, position);
      const at = value.slice(position, position + 1) || "\u00a0";
      const after = value.slice(position + 1);
      return (
        <>
          <span>{before}</span>
          <span className={`block-cursor-at ${focused ? "is-solid" : "is-hollow"}`}>{at}</span>
          <span>{after}</span>
        </>
      );
    };

    return (
      <span className={`block-cursor ${className ?? ""} ${focused ? "is-focused" : ""}`}>
        <input
          ref={inputRef}
          className="block-cursor-native"
          value={value}
          onChange={(event) => {
            const next = event.target.value;
            if (composition) {
              setComposition({
                start: composition.start,
                length: Math.max(0, next.length - composition.start),
              });
            }
            onChange(next);
            syncCaret(event.target);
          }}
          onKeyDown={handleKeyDown}
          onKeyUp={(event) => syncCaret(event.currentTarget)}
          onSelect={(event) => syncCaret(event.currentTarget)}
          onFocus={() => {
            setFocused(true);
            syncCaret(inputRef.current);
          }}
          onBlur={() => setFocused(false)}
          onCompositionStart={(event) => {
            const start = event.currentTarget.selectionStart ?? value.length;
            setComposition({ start, length: 0 });
          }}
          onCompositionUpdate={(event) => {
            const start = event.currentTarget.selectionStart ?? value.length;
            setComposition({ start, length: Math.max(0, value.length - start) });
          }}
          onCompositionEnd={() => {
            setComposition(null);
            syncCaret(inputRef.current);
          }}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          autoFocus={autoFocus}
          aria-label={ariaLabel}
        />
        <span className="block-cursor-line" aria-hidden="true">
          {renderBody()}
        </span>
      </span>
    );
  },
);
