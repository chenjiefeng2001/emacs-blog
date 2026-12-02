import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { workspaceStore } from "@/stores/workspaceStore";
import { killText, yankText } from "@/runtime/input/killRing";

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

function isWordChar(char: string | undefined): boolean {
  return Boolean(char && /[\p{L}\p{N}_]/u.test(char));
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
    /** Caret position synchronously, so undo snapshots never use a stale render. */
    const caretRef = useRef(value.length);
    const [focused, setFocused] = useState(Boolean(autoFocus));
    const [composition, setComposition] = useState<{ start: number; length: number } | null>(
      null,
    );
    /** True while a value change originates in this component (typing/editing). */
    const localEdit = useRef(false);
    /** Small per-field undo stack for `C-/` and `C-_`. */
    const undoStack = useRef<Array<{ value: string; caret: number }>>([]);

    useImperativeHandle(ref, () => ({
      focus() {
        inputRef.current?.focus();
      },
      setCaretToEnd() {
        const input = inputRef.current;
        if (!input) return;
        const end = input.value.length;
        input.setSelectionRange(end, end);
        caretRef.current = end;
        setCaret(end);
      },
    }));

    /**
     * History recall and completion replace the whole value from outside. In
     * Emacs point moves to the end of the newly inserted text, so mirror that
     * instead of leaving the caret at an arbitrary old offset.
     */
    useEffect(() => {
      if (composition) return;
      const input = inputRef.current;
      if (!input) return;
      if (localEdit.current) {
        localEdit.current = false;
        return;
      }
      const end = value.length;
      caretRef.current = end;
      setCaret(end);
      input.setSelectionRange(end, end);
      undoStack.current = [];
    }, [value, composition]);

    const syncCaret = (input: HTMLInputElement | null) => {
      if (!input) return 0;
      const position = input.selectionStart ?? input.value.length;
      caretRef.current = position;
      setCaret(position);
      return position;
    };

    const recordUndo = (position: number = caretRef.current) => {
      undoStack.current.push({ value, caret: position });
      if (undoStack.current.length > 200) undoStack.current.shift();
    };

    const undo = (): boolean => {
      const entry = undoStack.current.pop();
      if (!entry) return false;
      localEdit.current = true;
      onChange(entry.value);
      caretRef.current = entry.caret;
      setCaret(entry.caret);
      requestAnimationFrame(() => {
        inputRef.current?.setSelectionRange(entry.caret, entry.caret);
      });
      return true;
    };

    const setValue = (next: string, nextCaret: number) => {
      recordUndo(inputRef.current?.selectionStart ?? caretRef.current);
      localEdit.current = true;
      onChange(next);
      caretRef.current = nextCaret;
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
      const ctrl = event.ctrlKey || event.metaKey;
      const alt = event.altKey;
      const lower = event.key.toLowerCase();

      /** Kill `[from, to)` into the ring and collapse point at `from`. */
      const killRange = (from: number, to: number, append = false) => {
        if (to <= from) return false;
        killText(value.slice(from, to), append);
        setValue(value.slice(0, from) + value.slice(to), from);
        return true;
      };

      const moveTo = (position: number) => {
        input.setSelectionRange(position, position);
        caretRef.current = position;
        setCaret(position);
      };

      const backwardWord = (from: number) => {
        let position = from;
        while (position > 0 && !isWordChar(value[position - 1])) position -= 1;
        while (position > 0 && isWordChar(value[position - 1])) position -= 1;
        return position;
      };

      const forwardWord = (from: number) => {
        let position = from;
        while (position < value.length && !isWordChar(value[position])) position += 1;
        while (position < value.length && isWordChar(value[position])) position += 1;
        return position;
      };

      if (ctrl && !alt && (event.key === "/" || event.key === "_")) {
        event.preventDefault();
        if (!undo()) workspaceStore.getState().pushMessage("No further undo information", "hint");
        return true;
      }
      if (ctrl && !alt && lower === "a") {
        event.preventDefault();
        moveTo(0);
        return true;
      }
      if (ctrl && !alt && lower === "e") {
        event.preventDefault();
        moveTo(value.length);
        return true;
      }
      if (ctrl && !alt && lower === "b") {
        event.preventDefault();
        moveTo(end > start ? start : Math.max(0, start - 1));
        return true;
      }
      if (ctrl && !alt && lower === "f") {
        event.preventDefault();
        moveTo(start < end ? end : Math.min(value.length, end + 1));
        return true;
      }
      if (ctrl && !alt && lower === "d") {
        event.preventDefault();
        if (end > start) return killRange(start, end);
        if (start < value.length) {
          killText(value[start]);
          setValue(value.slice(0, start) + value.slice(start + 1), start);
          return true;
        }
        return true;
      }
      if (ctrl && !alt && lower === "k") {
        event.preventDefault();
        // `kill-line`: point to end of line, selection ignored like Emacs.
        return killRange(start, value.length);
      }
      if (ctrl && !alt && lower === "y") {
        event.preventDefault();
        const yank = yankText();
        if (!yank) {
          workspaceStore.getState().pushMessage("No kill ring entry", "hint");
          return true;
        }
        // `yank` inserts at point and leaves point after the inserted text.
        setValue(value.slice(0, start) + yank + value.slice(end), start + yank.length);
        return true;
      }
      if (ctrl && !alt && lower === "w") {
        event.preventDefault();
        if (end > start) return killRange(start, end);
        workspaceStore.getState().pushMessage("The mark is not set now, so there is no region", "hint");
        return true;
      }
      if (ctrl && !alt && lower === "u") {
        // Emacs universal-argument prefix. Numeric prefixes are out of scope,
        // but the key must not fall through to the browser's view-source
        // command. Echo the prefix the way Emacs does while it waits.
        event.preventDefault();
        workspaceStore.getState().echoTemporary("C-u", "hint");
        return true;
      }
      if (alt && event.key === "Backspace") {
        event.preventDefault();
        return killRange(backwardWord(start), start, true);
      }
      if (alt && event.key === "Delete") {
        event.preventDefault();
        return killRange(start, forwardWord(end));
      }
      if ((alt || ctrl) && event.key === "ArrowLeft") {
        event.preventDefault();
        moveTo(backwardWord(start));
        return true;
      }
      if ((alt || ctrl) && event.key === "ArrowRight") {
        event.preventDefault();
        moveTo(forwardWord(end));
        return true;
      }
      if (alt && !ctrl && lower === "b") {
        event.preventDefault();
        moveTo(backwardWord(start));
        return true;
      }
      if (alt && !ctrl && lower === "f") {
        event.preventDefault();
        moveTo(forwardWord(end));
        return true;
      }
      if (alt && !ctrl && lower === "d") {
        event.preventDefault();
        return killRange(start, forwardWord(start));
      }
      if (alt && (event.key === "<" || (event.code === "Comma" && event.shiftKey))) {
        event.preventDefault();
        moveTo(0);
        return true;
      }
      if (alt && (event.key === ">" || (event.code === "Period" && event.shiftKey))) {
        event.preventDefault();
        moveTo(value.length);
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
            if (!composition) recordUndo(caretRef.current);
            localEdit.current = true;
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
