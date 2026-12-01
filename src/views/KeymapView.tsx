import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { usePreferences } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import { keymapRows } from "@/features/keymapEditor";
import {
  EmacsInteractiveList,
  type EmacsListRow,
} from "@/components/emacs/EmacsInteractiveList";
import { CommandIcon } from "@/components/Icon";

export function KeymapView({
  buffer,
  focused,
}: {
  buffer: AppBuffer;
  focused: boolean;
}) {
  const overrides = usePreferences((state) => state.keymapOverrides);
  const rows = keymapRows(overrides);
  const cursor = Math.min(buffer.cursor ?? 0, Math.max(0, rows.length - 1));
  const selected = rows[cursor];

  const listRows: EmacsListRow[] = rows.map((row, index) => ({
    key: row.sequence,
    className: `keymap-line ${row.unbound ? "is-unbound" : row.customized ? "is-custom" : ""}`,
    ariaLabel: `${row.sequence} runs ${row.command || "nothing"}`,
    preview: `${row.sequence} → ${row.command || "(unbound)"}${
      row.description ? ` — ${row.description}` : ""
    }`,
    onActivate: () => {
      workspaceStore.getState().patchBuffer(buffer.id, { cursor: index });
      runCommand("rebind-key-at-point");
    },
    columns: [
      { content: row.sequence, width: "12ch", className: "keymap-key" },
      {
        content: row.command || "—",
        width: "30ch",
        className: "keymap-command",
      },
      { content: row.description, className: "keymap-description" },
      {
        content: row.unbound ? "unbound" : row.customized ? "custom" : "default",
        width: "8ch",
        className: `keymap-state ${
          row.unbound ? "is-unbound" : row.customized ? "is-custom" : ""
        }`,
      },
    ],
  }));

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
            <CommandIcon command="rebind-key-at-point" />
            Rebind selected
          </button>
          <button
            type="button"
            disabled={!selected}
            onClick={() => runCommand("unbind-key-at-point")}
          >
            <CommandIcon command="unbind-key-at-point" />
            Unbind
          </button>
          <button type="button" onClick={() => runCommand("reset-keymap")}>
            <CommandIcon command="reset-keymap" />
            Reset all
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
            Close
          </button>
        </div>
      </header>

      <div className="keymap-toolbar">
        <button type="button" onClick={() => runCommand("set-key-binding")}>
          <CommandIcon command="set-key-binding" />
          Add / override binding
        </button>
        <span>
          New bindings apply immediately and are stored in this browser. M-x cannot be unbound;
          it is the escape hatch when a binding goes wrong.
        </span>
      </div>

      <EmacsInteractiveList
        rows={listRows}
        cursor={cursor}
        focused={focused}
        ariaLabel="Global key bindings"
        className="keymap-list"
        header={[
          { content: "Key", width: "12ch", className: "keymap-key" },
          { content: "Command", width: "30ch", className: "keymap-command" },
          { content: "Description", className: "keymap-description" },
          { content: "State", width: "8ch" },
        ]}
      />

      <footer className="view-footer">
        <span>n/p move · RET/r rebind · d unbind · R reset</span>
        <span>Mode-specific bindings remain available in their modes</span>
      </footer>
    </div>
  );
}
