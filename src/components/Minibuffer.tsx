import { useEffect, useRef } from "react";
import { runCommand } from "@/app/runCommand";
import { useWorkspace } from "@/stores/hooks";
import {
  acceptMinibuffer,
  acceptMinibufferCandidate,
  cancelMinibuffer,
  completeMinibufferSelection,
  minibufferHistoryAccess,
  moveMinibufferSelection,
  updateMinibufferInput,
} from "@/runtime/minibuffer/minibufferManager";
import { BlockCursorInput, type BlockCursorHandle } from "./BlockCursorInput";
import { WhichKey } from "./WhichKey";

export function Minibuffer() {
  const minibuffer = useWorkspace((state) => state.minibuffer);
  const inputRef = useRef<BlockCursorHandle>(null);

  useEffect(() => {
    if (minibuffer.active) inputRef.current?.focus();
  }, [minibuffer.active]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): boolean => {
    const native = event.nativeEvent;
    if (native.isComposing || native.keyCode === 229) return false;

    switch (event.key) {
      case "Enter":
        event.preventDefault();
        acceptMinibuffer();
        return true;
      case "Escape":
        event.preventDefault();
        cancelMinibuffer();
        return true;
      case "Tab":
        event.preventDefault();
        completeMinibufferSelection();
        return true;
      case "ArrowDown":
        event.preventDefault();
        moveMinibufferSelection(1);
        return true;
      case "ArrowUp":
        event.preventDefault();
        moveMinibufferSelection(-1);
        return true;
      default:
        break;
    }

    if (event.ctrlKey && event.key.toLowerCase() === "g") {
      event.preventDefault();
      cancelMinibuffer();
      return true;
    }
    if (event.ctrlKey && event.key.toLowerCase() === "n") {
      event.preventDefault();
      moveMinibufferSelection(1);
      return true;
    }
    if (event.ctrlKey && event.key.toLowerCase() === "p") {
      event.preventDefault();
      moveMinibufferSelection(-1);
      return true;
    }
    if (event.altKey && event.key.toLowerCase() === "n") {
      event.preventDefault();
      minibufferHistoryAccess("next");
      return true;
    }
    if (event.altKey && event.key.toLowerCase() === "p") {
      event.preventDefault();
      minibufferHistoryAccess("previous");
      return true;
    }
    return false;
  };

  return (
    <div className={`minibuffer-area ${minibuffer.active ? "is-active" : ""}`}>
      <WhichKey />

      {minibuffer.active && minibuffer.filtered.length > 0 && (
        <div className="minibuffer-candidates" role="listbox" aria-label="Completion candidates">
          {minibuffer.filtered.slice(0, 12).map((candidate, index) => (
            <button
              type="button"
              role="option"
              aria-selected={index === minibuffer.selectedIndex}
              key={`${candidate.value}-${index}`}
              className={`candidate ${index === minibuffer.selectedIndex ? "is-selected" : ""}`}
              onMouseDown={(event) => {
                event.preventDefault();
                acceptMinibufferCandidate(index);
              }}
            >
              <span className="candidate-cursor" aria-hidden="true">
                {index === minibuffer.selectedIndex && <span className="emacs-point is-solid" />}
              </span>
              <span className="candidate-label">{candidate.label}</span>
              {candidate.description && (
                <span className="candidate-description">{candidate.description}</span>
              )}
            </button>
          ))}
          {minibuffer.filtered.length > 12 && (
            <div className="candidate-more">
              +{minibuffer.filtered.length - 12} more… type to narrow
            </div>
          )}
        </div>
      )}

      <div className={`minibuffer ${minibuffer.active ? "is-active" : "is-idle"}`}>
        {minibuffer.active ? (
          <>
            <span className="minibuffer-prompt">{minibuffer.prompt}</span>
            <BlockCursorInput
              ref={inputRef}
              className="minibuffer-input"
              value={minibuffer.input}
              onChange={updateMinibufferInput}
              onKeyDown={onKeyDown}
              ariaLabel={minibuffer.prompt}
            />
            <span className="minibuffer-hint">RET confirm · Tab complete · Esc cancel</span>
          </>
        ) : (
          <>
            <button
              type="button"
              className={`minibuffer-echo-button is-${minibuffer.hintKind}`}
              onClick={() => runCommand("open-messages")}
              title="Open *Messages*"
              aria-label={`Echo area. ${minibuffer.hint || "Ready"}. Open *Messages*`}
            >
              <span role="status" aria-live="polite" className="minibuffer-echo">
                {minibuffer.hint || "Ready."}
              </span>
            </button>
            <span className="minibuffer-hint">M-x / Esc x · C-h C-h help</span>
          </>
        )}
      </div>
    </div>
  );
}
