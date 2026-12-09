import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AppBuffer, ShellAction } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { openPath, showBuffer } from "@/runtime/buffer/bufferManager";
import { openRoutePath } from "@/runtime/buffer/bufferManager";
import { preferenceStore } from "@/stores/preferenceStore";
import { workspaceStore } from "@/stores/workspaceStore";
import { BlockCursorInput, type BlockCursorHandle } from "@/components/BlockCursorInput";
import { clearEshell, shellPrompt, submitEshellInput } from "@/runtime/shell/eshell";
import { shellCompletion } from "@/runtime/shell/shellCommands";

async function activate(action: ShellAction | undefined) {
  if (!action) return;
  if (action.kind === "path") {
    openPath(action.value);
  } else if (action.kind === "route") {
    const opened = await openRoutePath(action.value);
    if (!opened) {
      workspaceStore.getState().pushMessage(`No route: ${action.value}`, "error");
    }
  } else if (action.kind === "buffer") {
    if (!workspaceStore.getState().buffers[action.value]) {
      workspaceStore.getState().pushMessage(`No buffer: ${action.value}`, "error");
      return;
    }
    showBuffer(action.value);
  } else if (action.kind === "command") {
    runCommand(action.value, action.args ?? []);
  }
}

export function EshellView({ buffer, focused }: { buffer: AppBuffer; focused: boolean }) {
  const data = buffer.shell ?? { cwd: "/", transcript: [] };
  const [input, setInput] = useState("");
  const [completions, setCompletions] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [searchIndex, setSearchIndex] = useState(-1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<BlockCursorHandle>(null);
  const lastShellId = useRef(buffer.id);

  const history = useMemo(
    () => preferenceStore.getState().shellHistory,
    // The store is not a React store here; command history changes are rare and
    // the shell transcript update re-renders this component anyway.
    [data.transcript.length],
  );

  useEffect(() => {
    if (lastShellId.current !== buffer.id) {
      lastShellId.current = buffer.id;
      setInput("");
      setCompletions([]);
      setHistoryIndex(-1);
      setSearchIndex(-1);
    }
  }, [buffer.id]);

  useEffect(() => {
    if (!focused) return;
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [focused, buffer.id]);

  useEffect(() => {
    if (!focused) return;
    const element = scrollRef.current;
    if (!element) return;
    const scroller = element.closest<HTMLElement>(".buffer-scroll");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }, [data.transcript.length, buffer.id, focused]);

  const complete = useCallback(() => {
    const result = shellCompletion(input, data.cwd);
    if (result.candidates.length === 1) {
      setInput(result.input);
      setCompletions([]);
      inputRef.current?.setCaretToEnd();
      return;
    }
    setCompletions(result.candidates.slice(0, 40));
    if (result.candidates.length === 0) {
      workspaceStore.getState().echoTemporary("No completion at point", "hint");
    } else {
      workspaceStore
        .getState()
        .echoTemporary(`${result.candidates.length} completions`, "hint");
    }
  }, [data.cwd, input]);

  const submit = useCallback(() => {
    const line = input;
    setInput("");
    setCompletions([]);
    setHistoryIndex(-1);
    setSearchIndex(-1);
    void submitEshellInput(buffer.id, line);
  }, [buffer.id, input]);

  const recall = useCallback(
    (direction: -1 | 1) => {
      if (history.length === 0) {
        workspaceStore.getState().echoTemporary("No shell history yet", "hint");
        return;
      }
      const nextIndex = Math.min(
        history.length - 1,
        Math.max(-1, historyIndex + direction * -1),
      );
      // history is newest-first; -1 restores the draft line.
      if (nextIndex < 0) {
        setHistoryIndex(-1);
        setInput("");
        inputRef.current?.setCaretToEnd();
        return;
      }
      setHistoryIndex(nextIndex);
      setInput(history[nextIndex] ?? "");
      inputRef.current?.setCaretToEnd();
    },
    [history, historyIndex],
  );

  const reverseSearch = useCallback(() => {
    if (history.length === 0) {
      workspaceStore.getState().echoTemporary("No shell history yet", "hint");
      return;
    }
    const needle = input.trim();
    let index = searchIndex + 1;
    while (index < history.length) {
      const entry = history[index];
      if (!needle || entry.toLowerCase().includes(needle.toLowerCase())) {
        setSearchIndex(index);
        setInput(entry);
        setHistoryIndex(index);
        inputRef.current?.setCaretToEnd();
        workspaceStore.getState().echoTemporary(`C-r: ${entry}`, "hint");
        return;
      }
      index += 1;
    }
    setSearchIndex(-1);
    workspaceStore.getState().echoTemporary("C-r: no older match", "hint");
  }, [history, input, searchIndex]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): boolean => {
    if (event.defaultPrevented) return true;
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return true;

    const key = event.key;
    if (key === "Enter") {
      event.preventDefault();
      submit();
      return true;
    }
    if (key === "Tab") {
      event.preventDefault();
      complete();
      return true;
    }
    if (key === "ArrowUp") {
      event.preventDefault();
      recall(-1);
      return true;
    }
    if (key === "ArrowDown") {
      event.preventDefault();
      recall(1);
      return true;
    }
    if (event.ctrlKey && !event.altKey && !event.metaKey) {
      const lower = key.toLowerCase();
      if (lower === "n") {
        event.preventDefault();
        recall(1);
        return true;
      }
      if (lower === "p") {
        event.preventDefault();
        recall(-1);
        return true;
      }
      if (lower === "r") {
        event.preventDefault();
        reverseSearch();
        return true;
      }
      if (lower === "l") {
        event.preventDefault();
        setCompletions([]);
        clearEshell(buffer.id);
        workspaceStore.getState().echoTemporary("Transcript cleared (C-l)", "hint");
        return true;
      }
      if (lower === "c") {
        event.preventDefault();
        setInput("");
        setCompletions([]);
        workspaceStore.getState().echoTemporary("Quit (C-c)", "hint");
        return true;
      }
    }
    if (event.altKey && !event.ctrlKey && !event.metaKey) {
      const lower = key.toLowerCase();
      if (lower === "p") {
        event.preventDefault();
        recall(-1);
        return true;
      }
      if (lower === "n") {
        event.preventDefault();
        recall(1);
        return true;
      }
    }
    if (completions.length > 0) setCompletions([]);
    return false;
  };

  return (
    <div className="eshell-view">
      <div className="eshell-transcript" ref={scrollRef} tabIndex={-1}>
        {data.transcript.map((line) => (
          <div className="eshell-line" key={line.id}>
            {line.segments.map((segment, index) => {
              const content = segment.text === "" ? "\u00a0" : segment.text;
              if (!segment.action) {
                return (
                  <span key={index} className={`eshell-face-${segment.face ?? "default"}`}>
                    {content}
                  </span>
                );
              }
              return (
                <span
                  key={index}
                  className={`eshell-face-${segment.face ?? "default"} eshell-action`}
                  role="link"
                  tabIndex={0}
                  onClick={(event) => {
                    event.preventDefault();
                    void activate(segment.action);
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    void activate(segment.action);
                  }}
                >
                  {content}
                </span>
              );
            })}
          </div>
        ))}
      </div>

      {completions.length > 0 && (
        <div className="eshell-completions" role="listbox" aria-label="Completions">
          {completions.map((candidate) => (
            <span className="eshell-completion" key={candidate}>
              {candidate}
            </span>
          ))}
        </div>
      )}

      <div className="eshell-input-row" onClick={() => inputRef.current?.focus()}>
        <span className="eshell-prompt">{shellPrompt(data.cwd)}</span>
        <BlockCursorInput
          ref={inputRef}
          value={input}
          onChange={setInput}
          onKeyDown={onKeyDown}
          ariaLabel="Eshell command input"
          autoFocus={focused}
          className="eshell-input"
        />
      </div>
    </div>
  );
}
