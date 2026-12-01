import { useState, useRef, useEffect } from "react";
import { runCommand } from "@/app/runCommand";
import { bindingForCommand } from "@/runtime/keymap/keymapManager";
import { findLeaf } from "@/runtime/window/windowManager";
import { usePreferences, useWorkspace } from "@/stores/hooks";
import { CommandIcon } from "@/components/Icon";

interface MenuEntry {
  label?: string;
  command?: string;
  args?: string[];
  separator?: boolean;
}

interface MenuDefinition {
  label: string;
  entries: MenuEntry[];
}

const MENUS: MenuDefinition[] = [
  {
    label: "File",
    entries: [
      { label: "Find file…", command: "find-file" },
      { label: "List directory…", command: "list-directory" },
      { label: "Recent files", command: "recent-files" },
      { separator: true },
      { label: "Save session", command: "save-session" },
      { label: "Restore session", command: "restore-session" },
      { label: "Reset session", command: "reset-session" },
    ],
  },
  {
    label: "Edit",
    entries: [
      { label: "Add bookmark", command: "add-bookmark" },
      { label: "Remove bookmark", command: "remove-bookmark" },
      { separator: true },
      { label: "Copy article link", command: "markdown-copy-link" },
      { label: "View source", command: "view-source" },
    ],
  },
  {
    label: "Options",
    entries: [
      { label: "Toggle theme", command: "toggle-theme" },
      { label: "Increase font size", command: "increase-font-size" },
      { label: "Decrease font size", command: "decrease-font-size" },
      { label: "Reset font size", command: "reset-font-size" },
      { separator: true },
      { label: "Toggle title bar", command: "toggle-title-bar" },
      { label: "Toggle menu bar", command: "toggle-menu-bar" },
      { label: "Toggle tab line", command: "toggle-tab-bar" },
      { label: "Minimal frame", command: "toggle-frame-chrome" },
      { label: "Startup layout…", command: "set-startup-style" },
      { label: "Toggle TTY chrome", command: "toggle-tty-chrome" },
      { label: "Toggle frame mode", command: "toggle-frame-mode" },
      { separator: true },
      { label: "Toggle outline", command: "toggle-outline" },
      { label: "Describe mode", command: "describe-mode" },
      { label: "Customize keymap", command: "customize-keymap" },
      { separator: true },
      { label: "Toggle session restore", command: "toggle-restore-session" },
    ],
  },
  {
    label: "Buffers",
    entries: [
      { label: "Dashboard", command: "open-dashboard" },
      { label: "Switch buffer…", command: "switch-to-buffer" },
      { label: "List buffers", command: "list-buffers" },
      { label: "Scratch buffer", command: "open-scratch" },
      { label: "Kill this buffer", command: "kill-this-buffer" },
      { separator: true },
      { label: "Other window", command: "other-window" },
      { label: "Open file in new window…", command: "open-file-in-new-window" },
      { label: "Split below", command: "split-window-below" },
      { label: "Split right", command: "split-window-right" },
      { label: "Delete window", command: "delete-window" },
      { label: "Delete other windows", command: "delete-other-windows" },
      { separator: true },
      { label: "Recent files", command: "recent-files" },
      { label: "Random article", command: "open-random-post" },
    ],
  },
  {
    label: "Tools",
    entries: [
      { label: "Eshell drawer (C-x ~)", command: "toggle-eshell" },
      { label: "Open eshell", command: "eshell" },
      { separator: true },
      { label: "Search blog…", command: "search-blog" },
      { label: "Search tag…", command: "search-tag" },
      { label: "Search title…", command: "search-title" },
      { label: "Search this article…", command: "search-current-buffer" },
      { separator: true },
      { label: "Archive", command: "blog-archive" },
      { label: "Categories", command: "blog-categories" },
      { label: "Tags", command: "blog-tags" },
      { label: "Bookmarks", command: "list-bookmarks" },
      { label: "Backlinks", command: "backlinks" },
      { separator: true },
      { label: "TODO list", command: "list-todos" },
      { label: "Relationship graph", command: "open-graph" },
      { label: "Graph around current", command: "graph-current-buffer" },
      { label: "Customize keymap", command: "customize-keymap" },
    ],
  },
  {
    label: "Help",
    entries: [
      { label: "Help", command: "help-command" },
      { label: "Describe key…", command: "describe-key" },
      { label: "Describe bindings", command: "describe-bindings" },
      { label: "Describe mode", command: "describe-mode" },
      { label: "Apropos…", command: "apropos-command" },
      { separator: true },
      { label: "Messages", command: "open-messages" },
      { label: "About this build", command: "open-help" },
    ],
  },
];

export function MenuBar() {
  const [open, setOpen] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // Re-render shortcut hints when the user customizes the keymap.
  usePreferences((state) => state.keymapOverrides);
  const mode = useWorkspace((state) => {
    const leaf = findLeaf(state.windows, state.focusedWindowId);
    return (leaf ? state.buffers[leaf.bufferId]?.mode : undefined) ?? "dashboard";
  });

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const activate = (entry: MenuEntry) => {
    if (!entry.command) return;
    setOpen(null);
    runCommand(entry.command, entry.args);
  };

  return (
    <nav className="menu-bar" ref={containerRef} aria-label="Menu bar">
      <div className="menu-list">
        {MENUS.map((menu) => (
          <div className="menu" key={menu.label}>
            <button
              type="button"
              className={`menu-button ${open === menu.label ? "is-open" : ""}`}
              onClick={() => setOpen(open === menu.label ? null : menu.label)}
              onMouseEnter={() => {
                if (open) setOpen(menu.label);
              }}
              aria-haspopup="true"
              aria-expanded={open === menu.label}
            >
              {menu.label}
            </button>
            {open === menu.label && (
              <div className="menu-dropdown" role="menu">
                {menu.entries.map((entry, index) =>
                  entry.separator ? (
                    <div className="menu-separator" key={`sep-${index}`} role="separator" />
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      className="menu-item"
                      key={`${entry.label}-${index}`}
                      onClick={() => activate(entry)}
                    >
                      <span className="menu-item-label">
                        <CommandIcon command={entry.command ?? ""} />
                        {entry.label}
                      </span>
                      {entry.command && (
                        <span className="menu-item-key">
                          {bindingForCommand(entry.command, mode)}
                        </span>
                      )}
                    </button>
                  ),
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </nav>
  );
}
