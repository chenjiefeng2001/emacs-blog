import { useEffect } from "react";
import { runCommand } from "@/app/runCommand";
import { scrollContainer } from "@/runtime/window/scrolling";
import { useWorkspace } from "@/stores/hooks";
import { CommandIcon } from "@/components/Icon";

export function MessagesView({ windowId }: { windowId: string }) {
  const messages = useWorkspace((state) => state.messages);
  const build = useWorkspace((state) => state.build);

  useEffect(() => {
    const container = scrollContainer(windowId);
    if (!container) return;
    const frame = window.requestAnimationFrame(() => {
      container.scrollTop = container.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [windowId, messages.length]);

  return (
    <div className="view messages-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">*Messages*</h2>
          <p className="view-subtitle">
            Every command result, error and hint. {build?.generatedAt && `Built ${build.generatedAt}.`}
          </p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("clear-messages")}>
            <CommandIcon command="clear-messages" />
            Clear
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
            Close
          </button>
        </div>
      </header>

      <div className="message-list">
        {messages.length === 0 && <div className="empty-state">No messages yet.</div>}
        {messages.map((message) => (
          <div className={`message-row message-${message.kind}`} key={message.id}>
            <span className="message-time">
              {new Date(message.at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </span>
            <span className="message-kind">{message.kind}</span>
            <span className="message-text">{message.text}</span>
          </div>
        ))}
      </div>

      <footer className="view-footer">
        <span>{messages.length} message(s)</span>
        <span>
          <kbd>q</kbd> close
        </span>
      </footer>
    </div>
  );
}
