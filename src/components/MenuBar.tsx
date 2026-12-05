import { useState, useRef, useEffect, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { runCommand } from "@/app/runCommand";
import { bindingForCommand } from "@/runtime/keymap/keymapManager";
import { findLeaf } from "@/runtime/window/windowManager";
import { usePreferences, useWorkspace } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import type { AppBuffer } from "@/shared/types";

/** Event dispatched by M-x menu-bar-open / F10 to open the first menu. */
const MENU_BAR_OPEN_EVENT = "emacs:menu-bar-open";

interface MenuContext {
  buffer?: AppBuffer;
  bookmarked: boolean;
}

interface MenuEntry {
  label?: string;
  command?: string;
  args?: string[];
  separator?: boolean;
  /** Emacs greys out menu entries that do not apply to the current buffer. */
  enabled?: (context: MenuContext) => boolean;
}

function isArticle(buffer?: AppBuffer): boolean {
  return buffer?.type === "markdown" || buffer?.type === "org";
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
      { separator: true },
      { label: "Save buffers and exit", command: "save-session-and-exit" },
    ],
  },
  {
    label: "Edit",
    entries: [
      {
        label: "Add bookmark",
        command: "add-bookmark",
        enabled: ({ buffer, bookmarked }) => isArticle(buffer) && !bookmarked,
      },
      {
        label: "Remove bookmark",
        command: "remove-bookmark",
        enabled: ({ buffer, bookmarked }) => isArticle(buffer) && bookmarked,
      },
      { separator: true },
      {
        label: "Copy article link",
        command: "markdown-copy-link",
        enabled: ({ buffer }) => isArticle(buffer),
      },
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
      { label: "Toggle menu bar", command: "toggle-menu-bar" },
      { label: "Toggle boot animation", command: "toggle-boot-animation" },
      { label: "Startup buffer…", command: "set-startup-style" },
      { separator: true },
      {
        label: "Fold section at point",
        command: "org-toggle-fold",
        enabled: ({ buffer }) => isArticle(buffer),
      },
      { label: "Describe mode", command: "describe-mode" },
      { label: "Customize keymap", command: "customize-keymap" },
      { separator: true },
      { label: "Toggle session restore", command: "toggle-restore-session" },
    ],
  },
  {
    label: "Buffers",
    entries: [
      { label: "*GNU Emacs*", command: "open-dashboard" },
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
      { label: "Eshell", command: "toggle-eshell" },
      { label: "Open eshell buffer", command: "eshell" },
      { separator: true },
      { label: "Search blog…", command: "search-blog" },
      { label: "Search tag…", command: "search-tag" },
      { label: "Search title…", command: "search-title" },
      {
        label: "Search this article…",
        command: "search-current-buffer",
        enabled: ({ buffer }) => isArticle(buffer),
      },
      { separator: true },
      { label: "Archive", command: "blog-archive" },
      { label: "Categories", command: "blog-categories" },
      { label: "Tags", command: "blog-tags" },
      { label: "Bookmarks", command: "list-bookmarks" },
      {
        label: "Backlinks",
        command: "backlinks",
        enabled: ({ buffer }) => isArticle(buffer),
      },
      { separator: true },
      { label: "TODO list", command: "list-todos" },
      { label: "Relationship graph", command: "open-graph" },
      {
        label: "Graph around current",
        command: "graph-current-buffer",
        enabled: ({ buffer }) => isArticle(buffer),
      },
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
  const menuButtonRefs = useRef(new Map<string, HTMLElement>());
  const pendingFocus = useRef<"first" | "last" | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const openRef = useRef<string | null>(null);
  openRef.current = open;
  // Re-render shortcut hints when the user customizes the keymap.
  usePreferences((state) => state.keymapOverrides);
  const bookmarks = usePreferences((state) => state.bookmarks);
  const focusedBuffer = useWorkspace((state) => {
    const leaf = findLeaf(state.windows, state.focusedWindowId);
    return leaf ? state.buffers[leaf.bufferId] : undefined;
  });
  const mode = focusedBuffer?.mode ?? "dashboard";
  const bookmarked = Boolean(
    focusedBuffer?.path && bookmarks.some((bookmark) => bookmark.path === focusedBuffer.path),
  );
  const menuContext: MenuContext = { buffer: focusedBuffer, bookmarked };

  const dropdownItems = () =>
    Array.from(
      containerRef.current?.querySelectorAll<HTMLElement>(
        ".menu-dropdown .menu-item:not(.is-disabled)",
      ) ?? [],
    );

  const rememberFocus = () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && !containerRef.current?.contains(active)) {
      previousFocus.current = active;
    }
  };

  const closeAndReturnFocus = () => {
    const label = openRef.current;
    pendingFocus.current = null;
    setOpen(null);
    const previous = previousFocus.current;
    if (previous?.isConnected) previous.focus();
    else if (label) menuButtonRefs.current.get(label)?.focus();
  };

  const switchMenu = (label: string, direction: 1 | -1) => {
    const index = MENUS.findIndex((menu) => menu.label === label);
    const next = MENUS[(index + direction + MENUS.length) % MENUS.length];
    pendingFocus.current = "first";
    setOpen(next.label);
  };

  // Move focus into the freshly opened menu when keyboard navigation asked
  // for it. Mouse opening leaves focus on the menu button.
  useEffect(() => {
    if (!open) return;
    const intent = pendingFocus.current;
    if (!intent) return;
    pendingFocus.current = null;
    const items = dropdownItems();
    const target = intent === "last" ? items[items.length - 1] : items[0];
    // A menu may have every entry greyed out (Edit outside an article); keep
    // the menu button focused so Left/Right/Up/Down still navigate.
    if (target) target.focus();
    else menuButtonRefs.current.get(open)?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        pendingFocus.current = null;
        setOpen(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      // The menu's own handler already consumed this key. Without this guard
      // switching menus would fire twice: React removes the focused dropdown
      // item before the native event reaches the window listener.
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        pendingFocus.current = null;
        setOpen(null);
        return;
      }
      // Browsers such as Safari do not focus a button on click, so keep the
      // arrow keys working even when the event starts outside the menu bar.
      if (containerRef.current?.contains(event.target as Node)) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const items = dropdownItems();
        const target = event.key === "ArrowDown" ? items[0] : items[items.length - 1];
        target?.focus();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        switchMenu(openRef.current ?? MENUS[0].label, event.key === "ArrowRight" ? 1 : -1);
      }
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // F10 / M-x menu-bar-open opens the first menu like tmm-menubar.
  useEffect(() => {
    const onOpenRequest = () => {
      if (openRef.current) {
        dropdownItems()[0]?.focus();
        return;
      }
      rememberFocus();
      pendingFocus.current = "first";
      setOpen(MENUS[0].label);
    };
    window.addEventListener(MENU_BAR_OPEN_EVENT, onOpenRequest);
    return () => window.removeEventListener(MENU_BAR_OPEN_EVENT, onOpenRequest);
  }, []);

  const activePaneInput = () =>
    document.querySelector<HTMLElement>(".window-pane.is-focused .block-cursor-native");

  const activate = (entry: MenuEntry) => {
    if (!entry.command) return;
    // Put point back in the buffer afterwards, unless the command opened a
    // minibuffer (which owns focus) or replaced the buffer (node detached).
    const previous = previousFocus.current ?? activePaneInput();
    previousFocus.current = null;
    pendingFocus.current = null;
    setOpen(null);
    runCommand(entry.command, entry.args);
    window.setTimeout(() => {
      if (workspaceStore.getState().minibuffer.active) return;
      if (previous?.isConnected) previous.focus();
    }, 0);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const label = openRef.current;
    const button = target.closest<HTMLElement>(".menu-button");
    const item = target.closest<HTMLElement>(".menu-item");

    if (event.key === "Escape" || event.key === "F10") {
      if (!label) return;
      event.preventDefault();
      event.stopPropagation();
      closeAndReturnFocus();
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      if (item && !item.classList.contains("is-disabled")) {
        event.preventDefault();
        event.stopPropagation();
        item.click();
        return;
      }
      if (!item && button) {
        event.preventDefault();
        event.stopPropagation();
        button.click();
        return;
      }
    }

    const items = dropdownItems();

    if (item && items.length > 0) {
      const index = items.indexOf(item);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        items[(index + 1) % items.length]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        items[(index - 1 + items.length) % items.length]?.focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === "End") {
        event.preventDefault();
        items[items.length - 1]?.focus();
      } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        switchMenu(label ?? "", event.key === "ArrowRight" ? 1 : -1);
      }
      return;
    }

    if (!button) return;
    const buttonLabel = button.dataset.menu ?? "";
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (label) {
        const index = event.key === "ArrowDown" ? 0 : items.length - 1;
        items[index]?.focus();
      } else {
        pendingFocus.current = event.key === "ArrowDown" ? "first" : "last";
        setOpen(buttonLabel);
      }
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      if (label) {
        switchMenu(label, direction);
      } else {
        const index = MENUS.findIndex((menu) => menu.label === buttonLabel);
        const next = MENUS[(index + direction + MENUS.length) % MENUS.length];
        menuButtonRefs.current.get(next.label)?.focus();
      }
    }
  };

  return (
    <nav className="menu-bar" ref={containerRef} aria-label="Menu bar" onKeyDown={onKeyDown}>
      <div className="menu-list">
        {MENUS.map((menu) => (
          <div className="menu" key={menu.label}>
            <span
              role="button"
              tabIndex={0}
              data-menu={menu.label}
              ref={(node) => {
                if (node) menuButtonRefs.current.set(menu.label, node);
                else menuButtonRefs.current.delete(menu.label);
              }}
              className={`menu-button ${open === menu.label ? "is-open" : ""}`}
              onClick={() => {
                pendingFocus.current = null;
                previousFocus.current = null;
                setOpen(open === menu.label ? null : menu.label);
              }}
              onMouseEnter={() => {
                if (open) {
                  pendingFocus.current = null;
                  setOpen(menu.label);
                }
              }}
              aria-haspopup="menu"
              aria-expanded={open === menu.label}
            >
              {menu.label}
            </span>
            {open === menu.label && (
              <div className="menu-dropdown" role="menu" aria-label={menu.label}>
                {menu.entries.map((entry, index) => {
                  if (entry.separator) {
                    return (
                      <div className="menu-separator" key={`sep-${index}`} role="separator" />
                    );
                  }
                  const key = entry.command ? bindingForCommand(entry.command, mode) : "";
                  const disabled = entry.enabled ? !entry.enabled(menuContext) : false;
                  return (
                    <span
                      role="menuitem"
                      tabIndex={disabled ? -1 : 0}
                      aria-disabled={disabled || undefined}
                      className={`menu-item ${disabled ? "is-disabled" : ""}`}
                      key={`${entry.label}-${index}`}
                      onClick={() => {
                        if (!disabled) activate(entry);
                      }}
                    >
                      <span className="menu-item-label">{entry.label}</span>
                      {key ? <span className="menu-item-key">{key}</span> : null}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </nav>
  );
}
