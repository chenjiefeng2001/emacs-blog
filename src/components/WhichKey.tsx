import { useWorkspace } from "@/stores/hooks";
import {
  activatePrefixToken,
  prefixSuggestions,
} from "@/runtime/keymap/keymapManager";
import { prefixLabels } from "@/runtime/keymap/defaultKeymap";

/**
 * Spacemacs-style which-key panel: whenever a prefix is pending (SPC, C-x,
 * C-h, ESC…), list the reachable keys with a one-line description. Clicking a
 * leaf runs the command; clicking a group descends into it.
 */
export function WhichKey() {
  const prefixKeys = useWorkspace((state) => state.prefixKeys);
  const minibufferActive = useWorkspace((state) => state.minibuffer.active);

  if (prefixKeys.length === 0 || minibufferActive) return null;

  const suggestions = prefixSuggestions();
  if (suggestions.length === 0) return null;

  const prefix = prefixKeys.join(" ");
  const label =
    prefix === "ESC" ? "Meta prefix" : prefixLabels[prefix] ?? "prefix";

  return (
    <section className="which-key" aria-label="Which key">
      <div className="which-key-header">
        <span className="which-key-prefix">{prefix}</span>
        <span className="which-key-label">{label}</span>
        <span className="which-key-cancel">C-g cancel</span>
      </div>
      <div className="which-key-grid">
        {suggestions.map((suggestion) => (
          <button
            type="button"
            key={`${prefix}-${suggestion.token}`}
            className={`which-key-item ${suggestion.isPrefix ? "is-prefix" : ""}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => activatePrefixToken(suggestion.token)}
          >
            <span className="which-key-key">{suggestion.token}</span>
            <span className="which-key-desc">{suggestion.description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
