import type { KeyBinding } from "./keymapTypes";

/**
 * Default keymap: classic Emacs bindings plus a Spacemacs-style `SPC` leader.
 *
 * `SPC` opens the leader menu; every group below is discoverable through the
 * live which-key panel. `SPC SPC` is M-x, exactly as in Spacemacs.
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
  { sequence: "PGDN", command: "scroll-page-down", description: "Next page" },
  { sequence: "PGUP", command: "scroll-page-up", description: "Previous page" },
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

  // --- Spacemacs leader ------------------------------------------------
  { sequence: "SPC SPC", command: "execute-extended-command", description: "Execute command (M-x)" },
  { sequence: "SPC :", command: "execute-extended-command", description: "Execute command" },

  // Files
  { sequence: "SPC f f", command: "find-file", description: "Find file" },
  { sequence: "SPC f d", command: "list-directory", description: "Open Dired" },
  { sequence: "SPC f r", command: "recent-files", description: "Recent files" },
  { sequence: "SPC f s", command: "save-session", description: "Save session" },
  { sequence: "SPC f e", command: "open-file-in-new-window", description: "Open file in another window" },

  // Buffers
  { sequence: "SPC b b", command: "switch-to-buffer", description: "Switch buffer" },
  { sequence: "SPC b l", command: "list-buffers", description: "List buffers" },
  { sequence: "SPC b k", command: "kill-this-buffer", description: "Kill this buffer" },
  { sequence: "SPC b i", command: "open-dashboard", description: "Open *GNU Emacs*" },
  { sequence: "SPC b m", command: "open-messages", description: "Open *Messages*" },
  { sequence: "SPC b s", command: "open-scratch", description: "Open *scratch*" },
  { sequence: "SPC b r", command: "recent-files", description: "Recent files" },

  // Search
  { sequence: "SPC s s", command: "search-blog", description: "Search the garden" },
  { sequence: "SPC s t", command: "search-title", description: "Search titles" },
  { sequence: "SPC s g", command: "search-tag", description: "Search by tag" },
  { sequence: "SPC s c", command: "search-category", description: "Search by category" },
  { sequence: "SPC s b", command: "search-current-buffer", description: "Search this buffer" },

  // Windows
  { sequence: "SPC w s", command: "split-window-below", description: "Split below" },
  { sequence: "SPC w v", command: "split-window-right", description: "Split right" },
  { sequence: "SPC w o", command: "other-window", description: "Other window" },
  { sequence: "SPC w d", command: "delete-window", description: "Delete window" },
  { sequence: "SPC w m", command: "delete-other-windows", description: "Maximize this window" },
  { sequence: "SPC w e", command: "toggle-eshell", description: "Toggle eshell window" },

  // Toggles
  { sequence: "SPC t t", command: "toggle-theme", description: "Toggle theme" },
  { sequence: "SPC t m", command: "toggle-menu-bar", description: "Toggle menu bar" },
  { sequence: "SPC t s", command: "toggle-restore-session", description: "Toggle session restore" },
  { sequence: "SPC t f", command: "toggle-frame-mode", description: "Toggle frame mode" },
  { sequence: "SPC t l", command: "toggle-truncate-lines", description: "Toggle truncate lines" },
  { sequence: "SPC t n", command: "toggle-line-numbers", description: "Toggle line numbers" },
  { sequence: "SPC t a", command: "toggle-boot-animation", description: "Toggle boot animation" },

  // Help
  { sequence: "SPC h h", command: "help-command", description: "Help" },
  { sequence: "SPC h k", command: "describe-key", description: "Describe key" },
  { sequence: "SPC h b", command: "describe-bindings", description: "Describe bindings" },
  { sequence: "SPC h m", command: "describe-mode", description: "Describe this mode" },
  { sequence: "SPC h a", command: "apropos-command", description: "Apropos command" },
  { sequence: "SPC h f", command: "describe-command", description: "Describe command" },

  // Garden / archive
  { sequence: "SPC g g", command: "open-graph", description: "Relationship graph" },
  { sequence: "SPC g c", command: "graph-current-buffer", description: "Graph around this buffer" },
  { sequence: "SPC g t", command: "list-todos", description: "TODO list" },
  { sequence: "SPC a a", command: "blog-archive", description: "Archive" },
  { sequence: "SPC a c", command: "blog-categories", description: "Categories" },
  { sequence: "SPC a t", command: "blog-tags", description: "Tags" },
  { sequence: "SPC a b", command: "list-bookmarks", description: "Bookmarks" },
  { sequence: "SPC a m", command: "add-bookmark", description: "Bookmark this article" },

  // Quit / session
  { sequence: "SPC q s", command: "save-session", description: "Save session" },
  { sequence: "SPC q r", command: "reset-session", description: "Reset session" },
  { sequence: "SPC q q", command: "save-session-and-exit", description: "Save and exit" },
  { sequence: "SPC q Q", command: "quit", description: "Quit / go back" },
];

/** Labels for prefix nodes that have no command of their own. */
export const prefixLabels: Record<string, string> = {
  "C-x": "Prefix",
  "C-x r": "Bookmarks / registers",
  "C-h": "Help",
  SPC: "Leader",
  "SPC f": "files",
  "SPC b": "buffers",
  "SPC s": "search",
  "SPC w": "windows",
  "SPC t": "toggles",
  "SPC h": "help",
  "SPC g": "garden",
  "SPC a": "archive",
  "SPC q": "quit / session",
  "SPC m": "major mode",
};

export const ESCAPE_KEY = "ESC";
