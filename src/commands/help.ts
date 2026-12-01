import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import type { HelpData, HelpSection } from "@/shared/types";
import { getCurrentBuffer, ensureHelp, showBuffer } from "@/runtime/buffer/bufferManager";
import { getModeDefinition } from "@/runtime/mode/modes";
import { padEndVisual } from "@/utils/displayWidth";
import {
  allBindingsForMode,
  bindingForCommand,
  globalBindings,
  lookupKeyBinding,
  modeBindings,
  parseKeySequence,
} from "@/runtime/keymap/keymapManager";
import { commandRegistry } from "@/runtime/command/commandRegistry";
import { openHelpOverview, keyBindingRows } from "@/features/help";

function currentMode(): string {
  return getCurrentBuffer()?.mode ?? "dashboard";
}

function openData(data: HelpData) {
  const id = ensureHelp(data);
  showBuffer(id);
}

function suggestionLines(suggestions: Array<{ token: string; description: string }>) {
  return suggestions.map(
    (entry) => `${padEndVisual(entry.token, 4)} ${entry.description || "(prefix)"}`,
  );
}

export function registerHelpCommands(registry: CommandRegistry): void {
  registry.register({
    name: "help-command",
    description: "Open the help system",
    run() {
      openHelpOverview();
    },
  });

  registry.register({
    name: "describe-key",
    description: "Describe what a key sequence does (C-h k)",
    args: [{ name: "key", prompt: "Describe key: ", kind: "key" }],
    run(args) {
      const sequence = args[0] ?? "";
      const mode = currentMode();
      const result = lookupKeyBinding(sequence, mode);
      const tokens = parseKeySequence(sequence);

      const sections: HelpSection[] = [];
      if (!result) {
        sections.push({
          title: "Undefined",
          body: `${sequence} is not bound in this context (${mode} mode).`,
        });
      } else {
        if (result.binding) {
          sections.push({
            title: "Binding",
            body: `${sequence} runs ${result.binding.command}.`,
            bindings: [
              {
                keys: result.binding.sequence,
                command: result.binding.command,
                description: result.binding.description,
              },
            ],
          });
        }
        if (result.isPrefix) {
          sections.push({
            title: "Prefix key",
            body: `${tokens.join(" ")} is a prefix. Possible continuations:`,
            lines: suggestionLines(result.suggestions),
          });
        }
      }

      openData({
        title: `Describe key: ${sequence || "(none)"}`,
        intro: `Context: ${getModeDefinition(mode).label} mode.`,
        sections,
      });
    },
  });

  registry.register({
    name: "describe-bindings",
    description: "List all key bindings (C-h b)",
    run() {
      const mode = currentMode();
      openData({
        title: "Describe bindings",
        intro: `Bindings in ${getModeDefinition(mode).label} mode. Mode bindings take precedence over global ones.`,
        sections: [
          {
            title: "Global bindings",
            bindings: keyBindingRows(globalBindings()),
          },
          {
            title: `Mode bindings — ${getModeDefinition(mode).label}`,
            bindings: keyBindingRows(modeBindings(mode)),
          },
          {
            title: "All bindings (merged)",
            bindings: keyBindingRows(allBindingsForMode(mode)),
          },
        ],
      });
    },
  });

  registry.register({
    name: "describe-mode",
    description: "Describe the current major mode (C-h m)",
    run() {
      const mode = currentMode();
      const definition = getModeDefinition(mode);
      openData({
        title: `Mode: ${definition.label}`,
        intro: definition.description,
        sections: [
          {
            title: "Mode bindings",
            bindings: keyBindingRows(definition.bindings),
          },
          {
            title: "Global bindings",
            bindings: keyBindingRows(globalBindings()),
          },
        ],
      });
    },
  });

  registry.register({
    name: "apropos-command",
    description: "Find commands whose name or description matches (C-h a)",
    args: [{ name: "query", prompt: "Apropos: ", kind: "text" }],
    run(args) {
      const query = (args[0] ?? "").trim().toLowerCase();
      const matches = commandRegistry
        .list(true)
        .filter(
          (command) =>
            !query ||
            command.name.toLowerCase().includes(query) ||
            command.description.toLowerCase().includes(query),
        );
      openData({
        title: `Apropos: ${query || "all"}`,
        intro:
          matches.length === 0
            ? "No commands matched."
            : `${matches.length} command(s). Run any with M-x.`,
        sections: [
          {
            title: "Commands",
            lines: matches.map(
              (command) => `${padEndVisual(command.name, 32)} ${command.description}`,
            ),
          },
        ],
      });
    },
  });

  registry.register({
    name: "describe-command",
    description: "Describe a command and its key binding (C-h f)",
    args: [{ name: "command", prompt: "Describe command: ", kind: "command" }],
    run(args) {
      const name = args[0] ?? "";
      const command = commandRegistry.get(name);
      if (!command) {
        openData({
          title: `Describe command: ${name}`,
          intro: "No such command.",
          sections: [],
        });
        return;
      }
      const mode = currentMode();
      const key = bindingForCommand(name, mode);
      const sections: HelpSection[] = [
        {
          title: "Command",
          body: `${command.name}\n\n${command.description}`,
        },
      ];
      if (command.args?.length) {
        sections.push({
          title: "Arguments",
          lines: command.args.map(
            (arg) =>
              `${arg.name}: ${arg.kind}${arg.allowCustom ? " (free text allowed)" : ""}`,
          ),
        });
      }
      sections.push({
        title: "Invocation",
        lines: [
          key ? `${key} runs ${name}` : `${name} has no default key binding`,
          `M-x ${name}`,
        ],
      });
      openData({
        title: `Describe command: ${name}`,
        intro: "Commands are the single entry point for every feature.",
        sections,
      });
    },
  });
}
