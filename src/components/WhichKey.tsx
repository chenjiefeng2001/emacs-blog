import { useMemo } from "react";
import { prefixSuggestions } from "@/runtime/keymap/keymapManager";
import { useWorkspace } from "@/stores/hooks";
import { findLeaf } from "@/runtime/window/windowManager";

export function WhichKey() {
  const prefix = useWorkspace((state) => state.prefixKeys);
  const mode = useWorkspace((state) => {
    const leaf = findLeaf(state.windows, state.focusedWindowId);
    return (leaf ? state.buffers[leaf.bufferId]?.mode : undefined) ?? "dashboard";
  });

  const suggestions = useMemo(() => {
    if (prefix.length === 0) return [];
    return prefixSuggestions();
  }, [prefix, mode]);

  if (prefix.length === 0) return null;

  const label = prefix.map((token) => (token === "ESC" ? "M-" : token)).join(" ");

  return (
    <div className="which-key" role="dialog" aria-label="Key suggestions">
      <div className="which-key-header">
        <kbd>{label}</kbd>
        <span>continuations</span>
      </div>
      <div className="which-key-grid">
        {suggestions.map((suggestion) => (
          <div
            className={`which-key-entry ${suggestion.isPrefix ? "is-prefix" : ""}`}
            key={suggestion.token}
          >
            <kbd>{suggestion.token}</kbd>
            <span>{suggestion.description}</span>
          </div>
        ))}
      </div>
      <div className="which-key-footer">Esc cancels · M-x runs a command</div>
    </div>
  );
}
