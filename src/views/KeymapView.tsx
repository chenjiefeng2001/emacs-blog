import { useEffect, useRef } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { usePreferences } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import { keymapRows } from "@/features/keymapEditor";

export function KeymapView({ buffer }: { buffer: AppBuffer }) {
  const overrides = usePreferences((state) => state.keymapOverrides);
  const rows = keymapRows(overrides);
  const cursor = Math.min(buffer.cursor ?? 0, Math.max(0, rows.length - 1));
  const selected = rows[cursor];
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor, rows.length]);

  return (
    <div className="view keymap-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">*Keymap*</h2>
          <p className="view-subtitle">
            {rows.length} effective global binding(s) · {Object.keys(overrides).length} override(s)
          </p>
        </div>
        <div className="view-actions">
          <button
            type="button"
            disabled={!selected || selected.unbound}
            onClick={() => runCommand("rebind-key-at-point")}
          >
            Rebind selected
          </button>
          <button
            type="button"
            disabled={!selected}
            onClick={() => runCommand("unbind-key-at-point")}
          >
            Unbind
          </button>
          <button type="button" onClick={() => runCommand("reset-keymap")}>
            Reset all
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            Close
          </button>
        </div>
      </header>

      <div className="keymap-toolbar">
        <button type="button" onClick={() => runCommand("set-key-binding")}>
          Add / override binding
        </button>
        <span>
          New bindings apply immediately and are stored in this browser. M-x cannot
          be unbound; it is the escape hatch when a binding goes wrong.
        </span>
      </div>

      <div className="keymap-list" ref={listRef}>
        <div className="keymap-row keymap-head">
          <span>Key</span>
          <span>Command</span>
          <span>Description</span>
          <span>State</span>
        </div>
        {rows.map((row, index) => (
          <button
            type="button"
            key={row.sequence}
            data-selected={index === cursor}
            className={`keymap-row ${index === cursor ? "is-selected" : ""}`}
            onClick={() => {
              workspaceStore.getState().patchBuffer(buffer.id, { cursor: index });
            }}
          >
            <span>
              <kbd>{row.sequence}</kbd>
            </span>
            <span className="keymap-command">{row.command || "—"}</span>
            <span className="keymap-description">{row.description}</span>
            <span>
              {row.unbound ? (
                <span className="keymap-badge is-unbound">unbound</span>
              ) : row.customized ? (
                <span className="keymap-badge is-custom">custom</span>
              ) : (
                <span className="keymap-badge">default</span>
              )}
            </span>
          </button>
        ))}
      </div>

      <footer className="view-footer">
        <span>
          <kbd>n</kbd>/<kbd>p</kbd> move · <kbd>RET</kbd>/<kbd>r</kbd> rebind ·{" "}
          <kbd>d</kbd> unbind · <kbd>R</kbd> reset
        </span>
        <span>Mode-specific bindings remain available in their modes</span>
      </footer>
    </div>
  );
}
