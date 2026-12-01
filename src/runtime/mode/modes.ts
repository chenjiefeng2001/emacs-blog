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
  { sequence: "M-<", command: "first-item", description: "First item" },
  { sequence: "M->", command: "last-item", description: "Last item" },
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
      "A read-only rendered article. Scrolling is line- and page-based; links are opened with labelled hints instead of a character cursor.",
    bindings: [
      { sequence: "j", command: "scroll-line-down", description: "Scroll down one line" },
      { sequence: "k", command: "scroll-line-up", description: "Scroll up one line" },
      { sequence: "n", command: "scroll-line-down", description: "Scroll down one line" },
      { sequence: "p", command: "scroll-line-up", description: "Scroll up one line" },
      { sequence: "SPC", command: "scroll-page-down", description: "Scroll down one page" },
      { sequence: "DEL", command: "scroll-page-up", description: "Scroll up one page" },
      { sequence: "g", command: "scroll-to-top", description: "Top of article" },
      { sequence: "G", command: "scroll-to-bottom", description: "Bottom of article" },
      { sequence: "f", command: "markdown-follow-link", description: "Follow a link by hint" },
      { sequence: "TAB", command: "toggle-outline", description: "Toggle outline" },
      { sequence: "M-n", command: "markdown-next-heading", description: "Next heading" },
      { sequence: "M-p", command: "markdown-previous-heading", description: "Previous heading" },
      { sequence: "u", command: "browser-back", description: "History back" },
      { sequence: "C-c C-o", command: "markdown-follow-link", description: "Follow link" },
      { sequence: "C-c C-s", command: "view-source", description: "View Markdown source" },
      { sequence: "C-c C-l", command: "markdown-copy-link", description: "Copy shareable link" },
      { sequence: "C-c C-b", command: "backlinks", description: "Show backlinks" },
      { sequence: "q", command: "kill-this-buffer", description: "Close article" },
    ],
  },
  org: {
    name: "org",
    label: "Org",
    description:
      "An Org-mode note. Click headings or press TAB to fold sections; TODO keywords can be toggled locally in this browser.",
    bindings: [
      { sequence: "j", command: "scroll-line-down", description: "Scroll down one line" },
      { sequence: "k", command: "scroll-line-up", description: "Scroll up one line" },
      { sequence: "n", command: "scroll-line-down", description: "Scroll down one line" },
      { sequence: "p", command: "scroll-line-up", description: "Scroll up one line" },
      { sequence: "SPC", command: "scroll-page-down", description: "Scroll down one page" },
      { sequence: "DEL", command: "scroll-page-up", description: "Scroll up one page" },
      { sequence: "g", command: "scroll-to-top", description: "Top of note" },
      { sequence: "G", command: "scroll-to-bottom", description: "Bottom of note" },
      { sequence: "TAB", command: "org-toggle-fold", description: "Fold/unfold section" },
      { sequence: "f", command: "markdown-follow-link", description: "Follow a link by hint" },
      { sequence: "C-c C-o", command: "markdown-follow-link", description: "Follow link" },
      { sequence: "C-c C-t", command: "org-toggle-todo", description: "Toggle TODO at point" },
      { sequence: "C-c C-b", command: "backlinks", description: "Show backlinks" },
      { sequence: "C-c C-s", command: "view-source", description: "View Org source" },
      { sequence: "M-n", command: "markdown-next-heading", description: "Next heading" },
      { sequence: "M-p", command: "markdown-previous-heading", description: "Previous heading" },
      { sequence: "u", command: "browser-back", description: "History back" },
      { sequence: "q", command: "kill-this-buffer", description: "Close note" },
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
    ],
  },
  pdf: {
    name: "pdf",
    label: "PDF",
    description: "A PDF attachment rendered by the browser's built-in viewer.",
    bindings: [
      { sequence: "o", command: "open-asset-external", description: "Open PDF in a new tab" },
      { sequence: "q", command: "kill-this-buffer", description: "Close PDF" },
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
      { sequence: "SPC", command: "scroll-page-down", description: "Scroll down one page" },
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
      "A native Emacs shell over the virtual filesystem. The input line owns typing, history, completion and C-l; M-x and C-x prefixes still reach Emacs.",
    bindings: [
      { sequence: "C-l", command: "eshell-clear", description: "Clear transcript" },
      { sequence: "M-p", command: "eshell-history-prev", description: "Previous command" },
      { sequence: "M-n", command: "eshell-history-next", description: "Next command" },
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
