import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { workspaceStore } from "@/stores/workspaceStore";
import { killRingEntries, killText, yankText } from "@/runtime/input/killRing";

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

/** UTF-16 offset of code-point index `cp` in `text` (native selection units). */
function cpToUtf16(text: string, cp: number): number {
  let utf16 = 0;
  let current = 0;
  for (const char of text) {
    if (current >= cp) break;
    utf16 += char.length;
    current += 1;
  }
  return utf16;
}

/** Code-point index of a UTF-16 offset, snapped down to a char boundary. */
function utf16ToCp(text: string, utf16Index: number): number {
  let utf16 = 0;
  let current = 0;
  for (const char of text) {
    if (utf16 + char.length > utf16Index) break;
    utf16 += char.length;
    current += 1;
  }
  return current;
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
    /**
     * Synchronous mirror of `value`. Line editing reads/writes through
     * this ref (not the prop) so a numeric prefix argument can repeat a
     * command within one key handler without stale-closure corruption.
     */
    const valueRef = useRef(value);
    /** Pending Emacs universal argument (`C-u`, `C-u 3`, `C-u C-u`, …). */
    const argRef = useRef<{ value: number; explicit: boolean; negative: boolean } | null>(null);
    /**
     * Emacs `last-command` tracking: consecutive kill commands merge into
     * one kill-ring entry; `M-y` (yank-pop) is only valid immediately
     * after a yank. Any other command or edit resets both.
     */
    const lastWasKill = useRef(false);
    const yankRef = useRef<{ start: number; end: number; index: number } | null>(null);
    /** Frame focus: losing it (Alt-Tab) hollows the cursor, like `emacs -nw`. */
    const [docFocused, setDocFocused] = useState(
      () => typeof document === "undefined" || document.hasFocus(),
    );
    useEffect(() => {
      const on = () => setDocFocused(true);
      const off = () => setDocFocused(false);
      window.addEventListener("focus", on);
      window.addEventListener("blur", off);
      return () => {
        window.removeEventListener("focus", on);
        window.removeEventListener("blur", off);
      };
    }, []);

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
      valueRef.current = value;
      caretRef.current = end;
      setCaret(end);
      input.setSelectionRange(end, end);
      undoStack.current = [];
      lastWasKill.current = false;
      yankRef.current = null;
    }, [value, composition]);

    const syncCaret = (input: HTMLInputElement | null) => {
      if (!input) return 0;
      const position = input.selectionStart ?? input.value.length;
      caretRef.current = position;
      setCaret(position);
      return position;
    };

    const recordUndo = (position: number = caretRef.current) => {
      undoStack.current.push({ value: valueRef.current, caret: position });
      if (undoStack.current.length > 200) undoStack.current.shift();
    };

    const undo = (): boolean => {
      const entry = undoStack.current.pop();
      if (!entry) return false;
      localEdit.current = true;
      valueRef.current = entry.value;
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
      valueRef.current = next;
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
      // Read the synchronous mirror so repeated execution under a numeric
      // prefix argument sees each iteration's result, not the stale prop.
      const current = valueRef.current;
      const start = input.selectionStart ?? 0;
      const end = input.selectionEnd ?? start;
      const ctrl = event.ctrlKey || event.metaKey;
      const alt = event.altKey;
      const lower = event.key.toLowerCase();

      /**
       * Kill `[from, to)` (UTF-16 offsets) into the ring and collapse point
       * at `from`. Consecutive kills merge like Emacs: forward kills
       * append, backward kills prepend. Returns false when empty.
       */
      const killRange = (from: number, to: number, direction: "forward" | "backward" = "forward") => {
        if (to <= from) return false;
        const mode = lastWasKill.current ? (direction === "forward" ? "append" : "prepend") : "new";
        killText(current.slice(from, to), mode);
        lastWasKill.current = true;
        yankRef.current = null;
        setValue(current.slice(0, from) + current.slice(to), from);
        return true;
      };

      /** Plain deletion (C-d / region delete): never enters the kill ring. */
      const deleteRange = (from: number, to: number) => {
        if (to <= from) return false;
        lastWasKill.current = false;
        yankRef.current = null;
        setValue(current.slice(0, from) + current.slice(to), from);
        return true;
      };

      const resetCommandState = () => {
        lastWasKill.current = false;
        yankRef.current = null;
      };

      const moveTo = (position: number) => {
        resetCommandState();
        input.setSelectionRange(position, position);
        caretRef.current = position;
        setCaret(position);
      };

      // Word motion works in code points, then maps back to UTF-16 offsets
      // for the native selection, so astral characters move as one char.
      const backwardWord = (from: number) => {
        const chars = [...current];
        let cp = utf16ToCp(current, from);
        while (cp > 0 && !isWordChar(chars[cp - 1])) cp -= 1;
        while (cp > 0 && isWordChar(chars[cp - 1])) cp -= 1;
        return cpToUtf16(current, cp);
      };

      const forwardWord = (from: number) => {
        const chars = [...current];
        let cp = utf16ToCp(current, from);
        while (cp < chars.length && !isWordChar(chars[cp])) cp += 1;
        while (cp < chars.length && isWordChar(chars[cp])) cp += 1;
        return cpToUtf16(current, cp);
      };

      if (ctrl && !alt && (event.key === "/" || event.key === "_")) {
        event.preventDefault();
        resetCommandState();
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
        moveTo(current.length);
        return true;
      }
      if (ctrl && !alt && lower === "b") {
        event.preventDefault();
        if (end > start) {
          moveTo(start);
        } else {
          const cp = Math.max(0, utf16ToCp(current, start) - 1);
          moveTo(cpToUtf16(current, cp));
        }
        return true;
      }
      if (ctrl && !alt && lower === "f") {
        event.preventDefault();
        if (start < end) {
          moveTo(end);
        } else {
          const cp = Math.min([...current].length, utf16ToCp(current, end) + 1);
          moveTo(cpToUtf16(current, cp));
        }
        return true;
      }
      if (ctrl && !alt && lower === "d") {
        event.preventDefault();
        // `delete-char`: removes the character (or region) without
        // touching the kill ring, unlike the kill commands.
        if (end > start) return deleteRange(start, end);
        const cp = utf16ToCp(current, start);
        const chars = [...current];
        if (cp >= chars.length) {
          workspaceStore.getState().pushMessage("End of buffer", "hint");
          return true;
        }
        chars.splice(cp, 1);
        lastWasKill.current = false;
        yankRef.current = null;
        setValue(chars.join(""), cpToUtf16(chars.join(""), cp));
        return true;
      }
      if (ctrl && !alt && lower === "k") {
        event.preventDefault();
        // `kill-line`: point to end of line, selection ignored like Emacs.
        if (!killRange(start, current.length)) {
          workspaceStore.getState().pushMessage("End of line", "hint");
        }
        return true;
      }
      if (ctrl && !alt && lower === "y") {
        event.preventDefault();
        const yank = yankText();
        if (!yank) {
          workspaceStore.getState().pushMessage("No kill ring entry", "hint");
          return true;
        }
        // `yank` inserts at point, leaves point after the inserted text,
        // and remembers the range so `M-y` can cycle the ring.
        lastWasKill.current = false;
        yankRef.current = { start, end: start + yank.length, index: 0 };
        setValue(current.slice(0, start) + yank + current.slice(end), start + yank.length);
        return true;
      }
      if (ctrl && !alt && lower === "w") {
        event.preventDefault();
        if (end > start) return killRange(start, end);
        workspaceStore.getState().pushMessage("The mark is not set now, so there is no region", "hint");
        return true;
      }
      if (alt && event.key === "Backspace") {
        event.preventDefault();
        return killRange(backwardWord(start), start, "backward");
      }
      if (alt && event.key === "Delete") {
        event.preventDefault();
        return killRange(start, forwardWord(end), "forward");
      }
      if (alt && !ctrl && lower === "y") {
        event.preventDefault();
        // `yank-pop`: only valid immediately after a yank/yank-pop.
        const yanked = yankRef.current;
        if (!yanked) {
          workspaceStore
            .getState()
            .pushMessage("Previous command was not a yank", "error");
          return true;
        }
        const entries = killRingEntries();
        if (entries.length === 0) {
          workspaceStore.getState().pushMessage("Kill ring is empty", "error");
          return true;
        }
        const nextIndex = (yanked.index + 1) % entries.length;
        const text = entries[nextIndex];
        lastWasKill.current = false;
        yankRef.current = {
          start: yanked.start,
          end: yanked.start + text.length,
          index: nextIndex,
        };
        setValue(
          current.slice(0, yanked.start) + text + current.slice(yanked.end),
          yanked.start + text.length,
        );
        return true;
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
        return killRange(start, forwardWord(start), "forward");
      }
      if (alt && (event.key === "<" || (event.code === "Comma" && event.shiftKey))) {
        event.preventDefault();
        moveTo(0);
        return true;
      }
      if (alt && (event.key === ">" || (event.code === "Period" && event.shiftKey))) {
        event.preventDefault();
        moveTo(current.length);
        return true;
      }
      return false;
    };

    const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.defaultPrevented) return;
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;

      // Emacs universal argument (`C-u`): accumulates a repeat count that
      // the next command consumes. Digits and `-` extend it; any other key
      // executes under it. (Direction reversal for negative arguments is
      // not modelled — the magnitude always applies.)
      const ctrlOrMeta = event.ctrlKey || event.metaKey;
      const signedArg = () => {
        const arg = argRef.current;
        if (!arg) return "";
        return arg.negative ? `-${arg.value || ""}` : String(arg.value);
      };
      if (ctrlOrMeta && !event.altKey && event.key.toLowerCase() === "u") {
        event.preventDefault();
        const arg = argRef.current;
        argRef.current = arg
          ? { ...arg, value: arg.value * 4 }
          : { value: 4, explicit: false, negative: false };
        workspaceStore
          .getState()
          .echoTemporary(
            argRef.current.explicit ? `C-u ${signedArg()}` : "C-u",
            "hint",
          );
        return;
      }
      if (argRef.current && !ctrlOrMeta && !event.altKey && /^\d$/.test(event.key)) {
        event.preventDefault();
        const arg = argRef.current;
        const digit = Number.parseInt(event.key, 10);
        argRef.current = {
          ...arg,
          explicit: true,
          value: arg.explicit ? arg.value * 10 + digit : digit,
        };
        workspaceStore.getState().echoTemporary(`C-u ${signedArg()}`, "hint");
        return;
      }
      if (
        argRef.current &&
        !argRef.current.negative &&
        !argRef.current.explicit &&
        event.key === "-" &&
        !ctrlOrMeta &&
        !event.altKey
      ) {
        event.preventDefault();
        argRef.current = { value: 0, explicit: true, negative: true };
        workspaceStore.getState().echoTemporary("C-u -", "hint");
        return;
      }

      const repeat = argRef.current ? Math.max(1, Math.abs(argRef.current.value)) : 1;
      argRef.current = null;

      if (onKeyDown?.(event)) {
        if (!event.defaultPrevented) event.preventDefault();
        for (let i = 1; i < repeat; i += 1) onKeyDown(event);
        return;
      }
      for (let i = 0; i < repeat; i += 1) {
        if (!lineEdit(event)) break;
      }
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
      const chars = [...value];
      const position = utf16ToCp(value, Math.min(caret, value.length));
      const before = chars.slice(0, position).join("");
      const at = chars[position] ?? "\u00a0";
      const after = chars.slice(position + 1).join("");
      return (
        <>
          <span>{before}</span>
          <span
            className={`block-cursor-at ${focused && docFocused ? "is-solid" : "is-hollow"}`}
          >
            {at}
          </span>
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
            // Typing is a new command: it breaks kill merging and yank-pop.
            lastWasKill.current = false;
            yankRef.current = null;
            // Keep the synchronous mirror current for line editing.
            valueRef.current = next;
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
          onBlur={() => {
            setFocused(false);
            argRef.current = null;
          }}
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
