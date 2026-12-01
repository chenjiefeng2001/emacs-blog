import type { KeyBinding } from "./keymapTypes";

/**
 * Default Emacs-inspired keymap. Deliberately conservative around keys that
 * browsers refuse to release (C-t, C-w, C-l, C-n in some browsers); every
 * mode has an alternative j/k style navigation path.
 */
export const defaultKeymap: KeyBinding[] = [
  { sequence: "M-x", command: "execute-extended-command", description: "Execute command" },
  { sequence: "C-g", command: "keyboard-quit", description: "Cancel current operation" },
  { sequence: "F1", command: "help-command", description: "Open help" },

  { sequence: "C-x C-f", command: "find-file", description: "Find file" },
  { sequence: "C-x d", command: "list-directory", description: "List directory (Dired)" },
  { sequence: "C-x b", command: "switch-to-buffer", description: "Switch buffer" },
  { sequence: "C-x k", command: "kill-buffer", description: "Kill buffer" },
  { sequence: "C-x C-b", command: "list-buffers", description: "List buffers" },
  { sequence: "C-x C-s", command: "save-session", description: "Save workspace session" },
  {
    sequence: "C-x C-c",
    command: "save-session-and-exit",
    description: "Save session and show exit hint",
  },

  { sequence: "C-x 2", command: "split-window-below", description: "Split window below" },
  { sequence: "C-x 3", command: "split-window-right", description: "Split window right" },
  { sequence: "C-x o", command: "other-window", description: "Other window" },
  { sequence: "C-x 0", command: "delete-window", description: "Delete this window" },
  { sequence: "C-x 1", command: "delete-other-windows", description: "Keep only this window" },
  { sequence: "C-x ~", command: "toggle-eshell", description: "Toggle the eshell window below" },
  { sequence: "C-`", command: "toggle-eshell", description: "Toggle the eshell window below" },
  { sequence: "F10", command: "menu-bar-open", description: "Open the menu bar" },
  { sequence: "M-`", command: "menu-bar-open", description: "Menu bar (tmm-menubar)" },

  { sequence: "C-x r m", command: "add-bookmark", description: "Bookmark this article" },
  { sequence: "C-x r b", command: "open-bookmark", description: "Jump to a bookmark" },
  { sequence: "C-x r l", command: "list-bookmarks", description: "List bookmarks" },

  { sequence: "C-n", command: "scroll-line-down", description: "Next line" },
  { sequence: "C-p", command: "scroll-line-up", description: "Previous line" },
  { sequence: "C-v", command: "scroll-page-down", description: "Next page" },
  { sequence: "M-v", command: "scroll-page-up", description: "Previous page" },
  { sequence: "M-<", command: "scroll-to-top", description: "Beginning of buffer" },
  { sequence: "M->", command: "scroll-to-bottom", description: "End of buffer" },
  { sequence: "M-s", command: "search-blog", description: "Search the garden" },

  { sequence: "C-h C-h", command: "help-command", description: "Help" },
  { sequence: "C-h ?", command: "help-command", description: "Help" },
  { sequence: "C-h k", command: "describe-key", description: "Describe key" },
  { sequence: "C-h b", command: "describe-bindings", description: "Describe bindings" },
  { sequence: "C-h m", command: "describe-mode", description: "Describe current mode" },
  { sequence: "C-h a", command: "apropos-command", description: "Apropos command" },
  { sequence: "C-h f", command: "describe-command", description: "Describe command" },
];

/** Labels for prefix nodes that have no command of their own. */
export const prefixLabels: Record<string, string> = {
  "C-x": "Prefix",
  "C-x r": "Bookmarks / registers",
  "C-h": "Help",
};

export const ESCAPE_KEY = "ESC";
