import { useEffect } from "react";
import { scrollContainer } from "@/runtime/window/scrolling";
import { useWorkspace } from "@/stores/hooks";

/** *Messages* is a plain log buffer, newest line at the bottom. */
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
      <div className="view-header">
        <span className="emacs-section-title">*Messages*</span>
        {build?.generatedAt && <span className="view-subtitle">Build {build.generatedAt}</span>}
      </div>

      <div className="message-list" aria-label="Messages">
        {messages.length === 0 && <div className="empty-state">No messages yet.</div>}
        {messages.map((message) => (
          <div className={`message-line is-${message.kind}`} key={message.id}>
            <span className="message-time">
              {new Date(message.at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </span>
            <span className="message-text">{message.text}</span>
          </div>
        ))}
      </div>

      <div className="view-footer">
        <span>{messages.length} line(s)</span>
        <span>q close · g top · G bottom</span>
      </div>
    </div>
  );
}
