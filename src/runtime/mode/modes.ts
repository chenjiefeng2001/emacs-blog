import type { BufferType } from "@/shared/types";
import type { KeyBinding } from "@/runtime/keymap/keymapTypes";

export interface ModeDefinition {
  name: string;
  label: string;
  description: string;
  bindings: KeyBinding[];
}

/** Emacs point motion shared by every buffer that renders an item list. */
const LIST_NAV: KeyBinding[] = [
  { sequence: "j", command: "forward-item", description: "Next item" },
  { sequence: "k", command: "backward-item", description: "Previous item" },
  { sequence: "C-n", command: "forward-item", description: "Next item" },
  { sequence: "C-p", command: "backward-item", description: "Previous item" },
  { sequence: "DOWN", command: "forward-item", description: "Next item" },
  { sequence: "UP", command: "backward-item", description: "Previous item" },
  { sequence: "M-<", command: "first-item", description: "First item" },
  { sequence: "M->", command: "last-item", description: "Last item" },
];

/**
 * Character-level point motion shared by Markdown and Org source buffers.
 * These are the same keys an ordinary Emacs text buffer binds.
 */
const SOURCE_NAV: KeyBinding[] = [
  { sequence: "C-f", command: "forward-char", description: "Forward char" },
  { sequence: "C-b", command: "backward-char", description: "Backward char" },
  { sequence: "RIGHT", command: "forward-char", description: "Forward char" },
  { sequence: "LEFT", command: "backward-char", description: "Backward char" },
  { sequence: "C-n", command: "next-line", description: "Next line" },
  { sequence: "C-p", command: "previous-line", description: "Previous line" },
  { sequence: "DOWN", command: "next-line", description: "Next line" },
  { sequence: "UP", command: "previous-line", description: "Previous line" },
  { sequence: "C-a", command: "move-beginning-of-line", description: "Beginning of line" },
  { sequence: "C-e", command: "move-end-of-line", description: "End of line" },
  { sequence: "HOME", command: "move-beginning-of-line", description: "Beginning of line" },
  { sequence: "END", command: "move-end-of-line", description: "End of line" },
  { sequence: "M-f", command: "forward-word", description: "Forward word" },
  { sequence: "M-b", command: "backward-word", description: "Backward word" },
  { sequence: "M-<", command: "beginning-of-buffer", description: "Beginning of buffer" },
  { sequence: "M->", command: "end-of-buffer", description: "End of buffer" },

  // Evil-style motions, as in Spacemacs. The buffer is read-only, so Vim's
  // normal-state letters are free to act as movement keys.
  { sequence: "h", command: "backward-char", description: "Backward char (evil)" },
  { sequence: "l", command: "forward-char", description: "Forward char (evil)" },
  { sequence: "w", command: "forward-word-start", description: "Forward to next word (evil)" },
  { sequence: "e", command: "forward-word", description: "End of word (evil)" },
  { sequence: "b", command: "backward-word", description: "Backward word (evil)" },
  { sequence: "0", command: "move-beginning-of-line", description: "Beginning of line (evil)" },
  { sequence: "$", command: "move-end-of-line", description: "End of line (evil)" },
];

export const MODES: Record<string, ModeDefinition> = {
  dashboard: {
    name: "dashboard",
    label: "Fundamental",
    description:
      "The *GNU Emacs* welcome buffer. Move through recent files with n/p or the arrow keys and open with RET.",
    bindings: [
      ...LIST_NAV,
      { sequence: "n", command: "forward-item", description: "Next article" },
      { sequence: "p", command: "backward-item", description: "Previous article" },
      { sequence: "RET", command: "open-this-item", description: "Open article" },
      { sequence: "a", command: "blog-archive", description: "Browse the archive" },
      { sequence: "r", command: "recent-files", description: "Reading history" },
      { sequence: "R", command: "open-random-post", description: "Random article" },
      { sequence: "g", command: "open-dashboard", description: "Refresh *GNU Emacs*" },
    ],
  },
  markdown: {
    name: "markdown",
    label: "Markdown",
    description:
      "A read-only text buffer in markdown-mode. Point moves line by line; RET follows the link at point and TAB folds the section.",
    bindings: [
      ...SOURCE_NAV,
      { sequence: "j", command: "forward-item", description: "Next line" },
      { sequence: "k", command: "backward-item", description: "Previous line" },
      { sequence: "n", command: "forward-item", description: "Next line" },
      { sequence: "p", command: "backward-item", description: "Previous line" },
      { sequence: "DEL", command: "scroll-page-up", description: "Scroll up one page" },
      { sequence: "g", command: "first-item", description: "Beginning of buffer" },
      { sequence: "G", command: "last-item", description: "End of buffer" },
      { sequence: "RET", command: "open-this-item", description: "Follow link at point" },
      { sequence: "f", command: "markdown-follow-link", description: "Follow link at point" },
      { sequence: "TAB", command: "org-toggle-fold", description: "Fold/unfold section at point" },
      { sequence: "M-n", command: "markdown-next-heading", description: "Next heading" },
      { sequence: "M-p", command: "markdown-previous-heading", description: "Previous heading" },
      { sequence: "u", command: "browser-back", description: "History back" },
      { sequence: "C-c C-o", command: "markdown-follow-link", description: "Follow link" },
      { sequence: "C-c C-l", command: "markdown-copy-link", description: "Copy shareable link" },
      { sequence: "C-c C-b", command: "backlinks", description: "Show backlinks" },
      { sequence: "q", command: "kill-this-buffer", description: "Close article" },
      { sequence: "SPC m f", command: "markdown-follow-link", description: "Follow link" },
      { sequence: "SPC m o", command: "toggle-outline", description: "Toggle outline" },
      { sequence: "SPC m b", command: "backlinks", description: "Show backlinks" },
      { sequence: "SPC m c", command: "markdown-copy-link", description: "Copy link" },
      { sequence: "SPC m n", command: "markdown-next-heading", description: "Next heading" },
      { sequence: "SPC m p", command: "markdown-previous-heading", description: "Previous heading" },
    ],
  },
  org: {
    name: "org",
    label: "Org",
    description:
      "An Org-mode note rendered as plain source text. TAB folds the section at point; TODO states are edited locally in this browser.",
    bindings: [
      ...SOURCE_NAV,
      { sequence: "j", command: "forward-item", description: "Next line" },
      { sequence: "k", command: "backward-item", description: "Previous line" },
      { sequence: "n", command: "forward-item", description: "Next line" },
      { sequence: "p", command: "backward-item", description: "Previous line" },
      { sequence: "DEL", command: "scroll-page-up", description: "Scroll up one page" },
      { sequence: "g", command: "first-item", description: "Beginning of buffer" },
      { sequence: "G", command: "last-item", description: "End of buffer" },
      { sequence: "RET", command: "open-this-item", description: "Follow link at point" },
      { sequence: "TAB", command: "org-toggle-fold", description: "Fold/unfold section at point" },
      { sequence: "f", command: "markdown-follow-link", description: "Follow link at point" },
      { sequence: "C-c C-o", command: "markdown-follow-link", description: "Follow link" },
      { sequence: "C-c C-t", command: "org-toggle-todo", description: "Toggle TODO at point" },
      { sequence: "C-c C-b", command: "backlinks", description: "Show backlinks" },
      { sequence: "M-n", command: "markdown-next-heading", description: "Next heading" },
      { sequence: "M-p", command: "markdown-previous-heading", description: "Previous heading" },
      { sequence: "u", command: "browser-back", description: "History back" },
      { sequence: "q", command: "kill-this-buffer", description: "Close note" },
      { sequence: "SPC m t", command: "org-toggle-todo", description: "Toggle TODO at point" },
      { sequence: "SPC m f", command: "markdown-follow-link", description: "Follow link" },
      { sequence: "SPC m o", command: "org-toggle-fold", description: "Fold/unfold section" },
      { sequence: "SPC m b", command: "backlinks", description: "Show backlinks" },
      { sequence: "SPC m n", command: "markdown-next-heading", description: "Next heading" },
      { sequence: "SPC m p", command: "markdown-previous-heading", description: "Previous heading" },
    ],
  },
  todo: {
    name: "todo",
    label: "TODO",
    description:
      "Aggregated TODO items from every Org note. Local state changes are stored in this browser; Git remains the source of truth.",
    bindings: [
      ...LIST_NAV,
      { sequence: "n", command: "forward-item", description: "Next task" },
      { sequence: "p", command: "backward-item", description: "Previous task" },
      { sequence: "RET", command: "open-this-item", description: "Open note at task" },
      { sequence: "t", command: "toggle-todo", description: "Toggle selected task locally" },
      { sequence: "f", command: "cycle-todo-filter", description: "Cycle state filter" },
      { sequence: "c", command: "clear-todo-overrides", description: "Clear local overrides" },
      { sequence: "q", command: "kill-this-buffer", description: "Close TODO list" },
      { sequence: "SPC m t", command: "toggle-todo", description: "Toggle selected task" },
      { sequence: "SPC m f", command: "cycle-todo-filter", description: "Cycle state filter" },
      { sequence: "SPC m c", command: "clear-todo-overrides", description: "Clear local overrides" },
    ],
  },
  graph: {
    name: "graph",
    label: "Graph",
    description: "Relationship graph of articles and notes. n/p select, RET opens.",
    bindings: [
      ...LIST_NAV,
      { sequence: "n", command: "forward-item", description: "Next node" },
      { sequence: "p", command: "backward-item", description: "Previous node" },
      { sequence: "RET", command: "open-this-item", description: "Open selected node" },
      { sequence: "a", command: "open-graph", description: "Show the whole graph" },
      { sequence: "f", command: "graph-focus-selected", description: "Focus selected node" },
      { sequence: "q", command: "kill-this-buffer", description: "Close graph" },
      { sequence: "SPC m f", command: "graph-focus-selected", description: "Focus selected node" },
    ],
  },
  pdf: {
    name: "pdf",
    label: "PDF",
    description: "A PDF attachment rendered by the browser's built-in viewer.",
    bindings: [
      { sequence: "o", command: "open-asset-external", description: "Open PDF in a new tab" },
      { sequence: "q", command: "kill-this-buffer", description: "Close PDF" },
      { sequence: "SPC m o", command: "open-asset-external", description: "Open PDF externally" },
    ],
  },
  image: {
    name: "image",
    label: "Image",
    description: "Image browser with zoom. + / - zoom, 0 resets, o opens the original.",
    bindings: [
      { sequence: "+", command: "image-zoom-in", description: "Zoom in" },
      { sequence: "=", command: "image-zoom-in", description: "Zoom in" },
      { sequence: "-", command: "image-zoom-out", description: "Zoom out" },
      { sequence: "0", command: "image-zoom-reset", description: "Reset zoom" },
      { sequence: "o", command: "open-asset-external", description: "Open original" },
      { sequence: "q", command: "kill-this-buffer", description: "Close image" },
      { sequence: "SPC m +", command: "image-zoom-in", description: "Zoom in" },
      { sequence: "SPC m -", command: "image-zoom-out", description: "Zoom out" },
      { sequence: "SPC m 0", command: "image-zoom-reset", description: "Reset zoom" },
      { sequence: "SPC m o", command: "open-asset-external", description: "Open original" },
    ],
  },
  code: {
    name: "code",
    label: "Code",
    description: "Read-only, syntax-highlighted source attachment with line numbers.",
    bindings: [
      { sequence: "g", command: "scroll-to-top", description: "Top" },
      { sequence: "G", command: "scroll-to-bottom", description: "Bottom" },
      { sequence: "w", command: "toggle-code-wrap", description: "Toggle soft wrap" },
      { sequence: "o", command: "open-asset-external", description: "Open/download source" },
      { sequence: "q", command: "kill-this-buffer", description: "Close code" },
      { sequence: "SPC m w", command: "toggle-code-wrap", description: "Toggle soft wrap" },
      { sequence: "SPC m o", command: "open-asset-external", description: "Open/download source" },
    ],
  },
  keymap: {
    name: "keymap",
    label: "Keymap",
    description: "Customize global key bindings. Changes are stored in this browser.",
    bindings: [
      ...LIST_NAV,
      { sequence: "n", command: "forward-item", description: "Next binding" },
      { sequence: "p", command: "backward-item", description: "Previous binding" },
      { sequence: "RET", command: "rebind-key-at-point", description: "Rebind selected key" },
      { sequence: "r", command: "rebind-key-at-point", description: "Rebind selected key" },
      { sequence: "d", command: "unbind-key-at-point", description: "Unbind selected key" },
      { sequence: "R", command: "reset-keymap", description: "Reset all overrides" },
      { sequence: "q", command: "kill-this-buffer", description: "Close keymap editor" },
      { sequence: "SPC m r", command: "rebind-key-at-point", description: "Rebind selected key" },
      { sequence: "SPC m d", command: "unbind-key-at-point", description: "Unbind selected key" },
      { sequence: "SPC m R", command: "reset-keymap", description: "Reset all overrides" },
    ],
  },
  directory: {
    name: "directory",
    label: "Dired",
    description:
      "A read-only directory listing with sizes, modification times, sorting, hidden files and path marks.",
    bindings: [
      ...LIST_NAV,
      { sequence: "n", command: "forward-item", description: "Next entry" },
      { sequence: "p", command: "backward-item", description: "Previous entry" },
      { sequence: "RET", command: "open-this-item", description: "Open entry" },
      { sequence: "o", command: "dired-open-other-window", description: "Open in other window" },
      { sequence: "DEL", command: "directory-up", description: "Parent directory" },
      { sequence: "^", command: "directory-up", description: "Parent directory" },
      { sequence: "g", command: "refresh-directory", description: "Refresh" },
      { sequence: "/", command: "filter-directory", description: "Filter entries" },
      { sequence: "s", command: "cycle-directory-sort", description: "Sort name/date/size" },
      { sequence: "h", command: "toggle-directory-hidden", description: "Show/hide dotfiles" },
      { sequence: "m", command: "mark-entry", description: "Mark/unmark entry" },
      { sequence: "u", command: "unmark-all", description: "Unmark all" },
      { sequence: "w", command: "copy-path", description: "Copy path" },
      { sequence: "C", command: "dired-copy-marked", description: "Copy marked paths" },
      { sequence: "O", command: "dired-open-marked", description: "Open marked as buffers" },
      { sequence: "q", command: "kill-this-buffer", description: "Close directory" },
      { sequence: "SPC m s", command: "cycle-directory-sort", description: "Sort entries" },
      { sequence: "SPC m h", command: "toggle-directory-hidden", description: "Show/hide dotfiles" },
      { sequence: "SPC m m", command: "mark-entry", description: "Mark/unmark entry" },
      { sequence: "SPC m u", command: "unmark-all", description: "Unmark all" },
      { sequence: "SPC m c", command: "copy-path", description: "Copy path" },
      { sequence: "SPC m g", command: "refresh-directory", description: "Refresh" },
    ],
  },
  search: {
    name: "search",
    label: "Search",
    description: "Full-text search results. Move with n/p, open with RET.",
    bindings: [
      ...LIST_NAV,
      { sequence: "n", command: "forward-item", description: "Next result" },
      { sequence: "p", command: "backward-item", description: "Previous result" },
      { sequence: "RET", command: "open-this-item", description: "Open result" },
      { sequence: "q", command: "kill-this-buffer", description: "Close results" },
    ],
  },
  listing: {
    name: "listing",
    label: "Listing",
    description: "A generated list: archive, tags, categories, backlinks, bookmarks or history.",
    bindings: [
      ...LIST_NAV,
      { sequence: "n", command: "forward-item", description: "Next item" },
      { sequence: "p", command: "backward-item", description: "Previous item" },
      { sequence: "RET", command: "open-this-item", description: "Open item" },
      { sequence: "q", command: "kill-this-buffer", description: "Close listing" },
    ],
  },
  help: {
    name: "help",
    label: "Help",
    description: "Help generated from the live command registry and keymaps.",
    bindings: [
      { sequence: "n", command: "scroll-line-down", description: "Scroll down" },
      { sequence: "p", command: "scroll-line-up", description: "Scroll up" },
      { sequence: "DEL", command: "scroll-page-up", description: "Scroll up one page" },
      { sequence: "g", command: "scroll-to-top", description: "Top" },
      { sequence: "G", command: "scroll-to-bottom", description: "Bottom" },
      { sequence: "q", command: "kill-this-buffer", description: "Close help" },
    ],
  },
  messages: {
    name: "messages",
    label: "Messages",
    description: "The echo area history: every command result and error is recorded here.",
    bindings: [
      { sequence: "q", command: "kill-this-buffer", description: "Close messages" },
      { sequence: "g", command: "scroll-to-top", description: "Top" },
      { sequence: "G", command: "scroll-to-bottom", description: "Bottom" },
    ],
  },
  "buffer-list": {
    name: "buffer-list",
    label: "Buffer List",
    description: "All open buffers, most recently used first.",
    bindings: [
      ...LIST_NAV,
      { sequence: "n", command: "forward-item", description: "Next buffer" },
      { sequence: "p", command: "backward-item", description: "Previous buffer" },
      { sequence: "RET", command: "open-this-item", description: "Switch to buffer" },
      { sequence: "d", command: "mark-this-item", description: "Mark buffer for deletion" },
      { sequence: "u", command: "unmark-this-item", description: "Remove mark" },
      { sequence: "x", command: "execute-marks", description: "Kill marked buffers" },
      { sequence: "q", command: "kill-this-buffer", description: "Close buffer list" },
    ],
  },
  scratch: {
    name: "scratch",
    label: "Scratch",
    description: "A read-only scratch buffer used to display raw Markdown source.",
    bindings: [
      { sequence: "q", command: "kill-this-buffer", description: "Close scratch" },
      { sequence: "g", command: "scroll-to-top", description: "Top" },
      { sequence: "G", command: "scroll-to-bottom", description: "Bottom" },
    ],
  },
  eshell: {
    name: "eshell",
    label: "Eshell",
    description:
      "A native Emacs shell over the virtual filesystem. The input line owns typing, history (ArrowUp/ArrowDown, C-p/C-n), completion and C-l; M-x and C-x prefixes still reach Emacs.",
    bindings: [
      { sequence: "C-l", command: "eshell-clear", description: "Clear transcript" },
      { sequence: "SPC m c", command: "eshell-clear", description: "Clear transcript" },
      { sequence: "SPC m f", command: "focus-eshell-input", description: "Focus the input line" },
    ],
  },
};

export function modeForBufferType(type: BufferType): string {
  switch (type) {
    case "markdown":
      return "markdown";
    case "org":
      return "org";
    case "directory":
      return "directory";
    case "search":
      return "search";
    case "listing":
      return "listing";
    case "help":
      return "help";
    case "messages":
      return "messages";
    case "buffer-list":
      return "buffer-list";
    case "scratch":
      return "scratch";
    case "pdf":
      return "pdf";
    case "image":
      return "image";
    case "code":
      return "code";
    case "graph":
      return "graph";
    case "todo":
      return "todo";
    case "keymap":
      return "keymap";
    case "eshell":
      return "eshell";
    case "dashboard":
    default:
      return "dashboard";
  }
}

export function getModeDefinition(name: string): ModeDefinition {
  return MODES[name] ?? MODES.dashboard;
}
