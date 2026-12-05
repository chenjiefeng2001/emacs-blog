import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { ensureKeymap, getCurrentBuffer, showBuffer } from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  applyKeymapOverrides,
  bindingForCommand,
  globalBindings,
  parseKeySequence,
} from "@/runtime/keymap/keymapManager";
import { getCommandContext } from "@/runtime/command/commandRegistry";
import { keymapRows } from "@/features/keymapEditor";

function applyCurrentOverrides() {
  applyKeymapOverrides(preferenceStore.getState().keymapOverrides);
}

function selectedKeymapRow() {
  const buffer = getCurrentBuffer();
  if (!buffer || buffer.type !== "keymap") return null;
  const rows = keymapRows(preferenceStore.getState().keymapOverrides);
  const row = rows[Math.min(buffer.cursor ?? 0, Math.max(0, rows.length - 1))];
  return row ?? null;
}

export function registerKeymapCommands(registry: CommandRegistry): void {
  registry.register({
    name: "customize-keymap",
    description: "Open the keymap customization buffer",
    run() {
      showBuffer(ensureKeymap());
      workspaceStore.getState().pushMessage("Keymap editor", "info");
    },
  });

  registry.register({
    name: "set-key-binding",
    description: "Bind a key sequence to a command",
    args: [
      { name: "key", prompt: "Key sequence: ", kind: "key" },
      { name: "command", prompt: "Command: ", kind: "command" },
    ],
    run(args) {
      const sequence = parseKeySequence(args[0] ?? "").join(" ");
      const command = args[1] ?? "";
      if (!sequence) {
        workspaceStore.getState().pushMessage("Empty key sequence", "error");
        return;
      }
      const exists = registry.get(command);
      if (!exists) {
        workspaceStore.getState().pushMessage(`Unknown command: ${command}`, "error");
        return;
      }
      if (sequence === "M-x" && command !== "execute-extended-command") {
        workspaceStore
          .getState()
          .pushMessage("M-x is the command-palette escape hatch and cannot be rebound", "error");
        return;
      }
      const isPrefix = globalBindings().some(
        (binding) =>
          binding.sequence !== sequence && binding.sequence.startsWith(`${sequence} `),
      );
      if (isPrefix) {
        workspaceStore
          .getState()
          .pushMessage(`${sequence} is a prefix of other bindings and cannot run a command`, "error");
        return;
      }
      // The mirror image: binding a longer sequence under an existing leaf
      // (e.g. C-x C-f x) would make the leaf unreachable, because dispatch
      // always descends into a node that has children. Refuse it too.
      const extendsLeaf = globalBindings().some(
        (binding) => binding.sequence !== sequence && sequence.startsWith(`${binding.sequence} `),
      );
      if (extendsLeaf) {
        workspaceStore
          .getState()
          .pushMessage(
            `${sequence} extends an existing binding and would shadow it; unbind that key first`,
            "error",
          );
        return;
      }
      preferenceStore.getState().setKeyOverride(sequence, command);
      applyCurrentOverrides();
      workspaceStore
        .getState()
        .pushMessage(`Bound ${sequence} to ${command}`, "success");
    },
  });

  registry.register({
    name: "rebind-key-at-point",
    description: "Rebind the selected keymap row",
    async run() {
      const row = selectedKeymapRow();
      if (!row) {
        workspaceStore.getState().pushMessage("Not in the keymap editor", "hint");
        return;
      }
      await registry.invoke("set-key-binding", getCommandContext(), [row.sequence]);
    },
  });

  registry.register({
    name: "unbind-key-at-point",
    description: "Unbind the selected keymap row",
    run() {
      const row = selectedKeymapRow();
      if (!row) {
        workspaceStore.getState().pushMessage("Not in the keymap editor", "hint");
        return;
      }
      if (row.sequence === "M-x") {
        workspaceStore
          .getState()
          .pushMessage("M-x is the command-palette escape hatch and cannot be unbound", "error");
        return;
      }
      preferenceStore.getState().setKeyOverride(row.sequence, null);
      applyCurrentOverrides();
      workspaceStore.getState().pushMessage(`Unbound ${row.sequence}`, "success");
    },
  });

  registry.register({
    name: "reset-keymap",
    description: "Restore all default key bindings",
    run() {
      preferenceStore.getState().resetKeymap();
      applyCurrentOverrides();
      workspaceStore.getState().pushMessage("Default keymap restored", "success");
    },
  });

  registry.register({
    name: "list-keymap",
    description: "List effective global key bindings",
    run() {
      const rows = keymapRows(preferenceStore.getState().keymapOverrides);
      showBuffer(ensureKeymap());
      workspaceStore
        .getState()
        .pushMessage(`${rows.length} effective binding(s)`, "info");
    },
  });

  registry.register({
    name: "show-binding",
    description: "Show the key binding for a command",
    args: [{ name: "command", prompt: "Command: ", kind: "command" }],
    run(args) {
      const command = args[0] ?? "";
      if (!registry.get(command)) {
        workspaceStore
          .getState()
          .pushMessage(`Unknown command: ${command}`, "error");
        return;
      }
      const key = bindingForCommand(command);
      workspaceStore
        .getState()
        .pushMessage(
          key ? `${command} is bound to ${key}` : `${command} has no global binding`,
          "info",
        );
    },
  });
}
