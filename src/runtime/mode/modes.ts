import type { BufferType } from "@/shared/types";
import type { KeyBinding } from "@/runtime/keymap/keymapTypes";

export interface ModeDefinition {
  name: string;
  label: string;
  description: string;
  bindings: KeyBinding[];
}

export const MODES: Record<string, ModeDefinition> = {
  dashboard: {
    name: "dashboard",
    label: "Dashboard",
    description:
      "The start page. Move through recent articles with n/p or the arrow keys and open with RET.",
    bindings: [
      { sequence: "n", command: "forward-item", description: "Next article" },
      { sequence: "p", command: "backward-item", description: "Previous article" },
      { sequence: "RET", command: "open-this-item", description: "Open article" },
      { sequence: "g", command: "open-dashboard", description: "Refresh dashboard" },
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
  directory: {
    name: "directory",
    label: "Dired",
    description:
      "A read-only directory listing. RET opens the entry, DEL goes to the parent, / filters.",
    bindings: [
      { sequence: "n", command: "forward-item", description: "Next entry" },
      { sequence: "p", command: "backward-item", description: "Previous entry" },
      { sequence: "j", command: "forward-item", description: "Next entry" },
      { sequence: "k", command: "backward-item", description: "Previous entry" },
      { sequence: "RET", command: "open-this-item", description: "Open entry" },
      { sequence: "DEL", command: "directory-up", description: "Parent directory" },
      { sequence: "g", command: "refresh-directory", description: "Refresh" },
      { sequence: "/", command: "filter-directory", description: "Filter entries" },
      { sequence: "q", command: "kill-this-buffer", description: "Close directory" },
    ],
  },
  search: {
    name: "search",
    label: "Search",
    description: "Full-text search results. Move with n/p, open with RET.",
    bindings: [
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
      { sequence: "n", command: "forward-item", description: "Next buffer" },
      { sequence: "p", command: "backward-item", description: "Previous buffer" },
      { sequence: "RET", command: "open-this-item", description: "Switch to buffer" },
      { sequence: "d", command: "kill-this-item", description: "Kill buffer at point" },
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
};

export function modeForBufferType(type: BufferType): string {
  switch (type) {
    case "markdown":
      return "markdown";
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
    case "dashboard":
    default:
      return "dashboard";
  }
}

export function getModeDefinition(name: string): ModeDefinition {
  return MODES[name] ?? MODES.dashboard;
}
