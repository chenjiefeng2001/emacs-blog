import { allBindingsForMode, bindingForCommand, globalBindings, modeBindings } from "@/runtime/keymap/keymapManager";
import { getModeDefinition } from "@/runtime/mode/modes";
import type { HelpData, HelpSection } from "@/shared/types";
import type { KeyBinding } from "@/runtime/keymap/keymapTypes";
import { commandRegistry } from "@/runtime/command/commandRegistry";
import { ensureHelp, getCurrentBuffer, showBuffer } from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { APP } from "@/app/config";
import { prefixLabels } from "@/runtime/keymap/defaultKeymap";
import { padEndVisual } from "@/utils/displayWidth";

function rows(bindings: KeyBinding[]) {
  return bindings
    .filter((binding) => commandRegistry.get(binding.command))
    .map((binding) => ({
      keys: binding.sequence,
      command: binding.command,
      description: binding.description,
    }));
}

const ESSENTIAL_COMMANDS = [
  "execute-extended-command",
  "find-file",
  "switch-to-buffer",
  "list-buffers",
  "search-blog",
  "split-window-below",
  "split-window-right",
  "other-window",
  "delete-other-windows",
  "add-bookmark",
  "list-bookmarks",
  "save-session",
  "help-command",
  "list-todos",
  "open-graph",
  "toggle-eshell",
  "set-startup-style",
];

export function buildOverviewHelp(): HelpData {
  const state = workspaceStore.getState();
  const buffer = getCurrentBuffer();
  const mode = buffer?.mode ?? "dashboard";
  const definition = getModeDefinition(mode);
  const essential = globalBindings().filter((binding) =>
    ESSENTIAL_COMMANDS.includes(binding.command),
  );

  const prefixBindings = globalBindings().filter((binding) =>
    binding.sequence.startsWith("C-x") || binding.sequence.startsWith("C-h"),
  );

  // Top-level Spacemacs leader groups, straight from the which-key labels so
  // the help buffer and the live panel never disagree.
  const leaderLines = Object.entries(prefixLabels)
    .filter(([sequence]) => sequence === "SPC" || sequence.startsWith("SPC "))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([sequence, label]) =>
      sequence === "SPC"
        ? `SPC SPC             ${label} (execute-extended-command)`
        : `${padEndVisual(sequence, 20)} ${label}`,
    );

  const commands = commandRegistry.list();
  const commandLines = commands.map(
    (command) => `${padEndVisual(command.name, 32)} ${command.description}`,
  );

  const sections: HelpSection[] = [
    {
      title: "Essentials",
      body: "Every command is reachable with M-x (or ESC x); the menu bar is only a convenience. Help never depends on it.",
      bindings: rows(essential),
    },
    {
      title: "Prefix keys",
      body: "C-x, C-h and SPC are prefixes, not commands. Press them, then choose a continuation; a which-key panel lists what is reachable while the prefix is pending.",
      bindings: rows(prefixBindings),
    },
    {
      title: "Spacemacs leader",
      body: "SPC opens the leader menu and SPC SPC is M-x. C-v / M-v still page the buffer; SPC is reserved for the leader in every mode.",
      lines: leaderLines,
    },
    {
      title: `Current mode — ${definition.label}`,
      body: definition.description,
      bindings: rows(modeBindings(mode)),
    },
    {
      title: "Shell & frame",
      body: "C-x ~ or C-` opens *eshell* below the current window; it is an ordinary buffer, so C-x 0 closes it and C-x 2 / C-x 3 split as usual. M-x set-startup-style switches between eshell, gnu-emacs and eshell-split; M-x toggle-frame-mode flips between emacs -nw and the GUI frame.",
      lines: [
        `eshell              native shell buffer with VFS commands, pipelines and Tab completion`,
        `toggle-eshell       open *eshell* below the current window, or close it (C-x ~ / C-\`)`,
        `set-startup-style   persist the startup buffer (eshell, gnu-emacs, eshell-split)`,
        `menu-bar-open       open the menu bar (F10, M-\`)`,
        `toggle-menu-bar     show or hide the menu bar`,
        `toggle-frame-mode   switch between the TTY and GUI frame`,
        `toggle-boot-animation  show/hide the terminal boot mask on startup (SPC t a; any key skips it)`,
      ],
    },
    {
      title: "All commands",
      body: "Type M-x and start typing. Completion is fuzzy and remembers history.",
      lines: commandLines,
    },
    {
      title: "About this build",
      lines: [
        `${APP.title} · ${APP.emacsVersion}`,
        `Content build: ${state.build?.generatedAt ?? "unknown"}`,
        `Articles: ${state.build?.posts ?? state.posts.length}`,
        `Org notes: ${state.build?.orgPosts ?? state.posts.filter((post) => post.format === "org").length}`,
        `TODO items: ${state.build?.todos ?? state.todos.length}`,
        `Search documents: ${state.build?.searchDocs ?? "—"}`,
        `Graph edges: ${state.build?.graphEdges ?? "—"}`,
        `Drafts included: ${state.build?.draftsIncluded ? "yes (development)" : "no"}`,
        `Base path: ${state.build?.base ?? import.meta.env.BASE_URL}`,
        "Content lives in Git; the browser only reads it. Workspace state (buffers, layout, bookmarks, reading positions) is stored in localStorage.",
      ],
    },
  ];

  return {
    title: "Help",
    intro: `A small Emacs-like runtime. Type M-x for commands, C-h for this help system, C-g to cancel. Current mode: ${definition.label}.`,
    sections,
  };
}

export function openHelp(data: HelpData): string {
  const id = ensureHelp(data);
  showBuffer(id);
  return id;
}

export function openHelpOverview(): string {
  return openHelp(buildOverviewHelp());
}

export function keyBindingRows(bindings: KeyBinding[]) {
  return rows(bindings);
}

export function bindingHint(command: string): string {
  const buffer = getCurrentBuffer();
  return bindingForCommand(command, buffer?.mode);
}

export function allModeRows(mode: string) {
  return rows(allBindingsForMode(mode));
}
