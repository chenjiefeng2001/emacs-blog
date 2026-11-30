import { runCommand } from "@/app/runCommand";
import { useWorkspace } from "@/stores/hooks";

const ICONS: Record<string, string> = {
  info: "·",
  success: "✓",
  error: "✖",
  hint: "?",
};

export function MessageArea() {
  const messages = useWorkspace((state) => state.messages);
  const recent = messages.slice(-3);

  return (
    <div className="message-area" aria-live="polite" aria-label="Messages">
      {recent.length === 0 && <div className="message-empty">Ready.</div>}
      {recent.map((message) => (
        <div key={message.id} className={`message message-${message.kind}`}>
          <span className="message-icon">{ICONS[message.kind] ?? "·"}</span>
          <span className="message-text">{message.text}</span>
        </div>
      ))}
      <button
        type="button"
        className="message-open"
        onClick={() => runCommand("open-messages")}
        title="Open *Messages*"
      >
        *Messages*
      </button>
    </div>
  );
}
