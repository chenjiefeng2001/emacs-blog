import {
  completingRead,
  cancelMinibuffer,
  isMinibufferActive,
} from "@/runtime/minibuffer/minibufferManager";
import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { getCommandContext } from "@/runtime/command/commandRegistry";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore, resolveTheme } from "@/stores/preferenceStore";
import { applyThemeDocument, saveSession } from "@/stores/session";
import { resetWorkspace, reloadFromStorage } from "@/app/lifecycle";
import {
  ensureDashboard,
  ensureMessages,
  ensureScratch,
  showBuffer,
} from "@/runtime/buffer/bufferManager";
import { openHelpOverview } from "@/features/help";
import { bindingForCommand, currentModeName } from "@/runtime/keymap/keymapManager";

export function registerCoreCommands(registry: CommandRegistry): void {
  registry.register({
    name: "execute-extended-command",
    description: "Read a command name and execute it",
    async run() {
      const mode = currentModeName();
      const candidates = registry.list().map((command) => {
        const binding = bindingForCommand(command.name, mode);
        return {
          value: command.name,
          label: command.name,
          description: binding
            ? `${command.description} · ${binding}`
            : command.description,
        };
      });
      const name = await completingRead({
        prompt: "M-x ",
        candidates,
        allowCustom: false,
        historyKey: "command",
      });
      await registry.invoke(name, getCommandContext());
    },
  });

  registry.register({
    name: "keyboard-quit",
    description: "Cancel the current operation (C-g)",
    run() {
      const state = workspaceStore.getState();
      const hadMinibuffer = isMinibufferActive();
      cancelMinibuffer();
      state.setPrefixKeys([]);
      state.setLinkHintsActive(false);
      if (!hadMinibuffer) state.pushMessage("Quit", "hint");
    },
  });

  registry.register({
    name: "save-session",
    description: "Save buffers, layout, bookmarks and reading positions",
    run() {
      saveSession(true);
    },
  });

  registry.register({
    name: "save-session-and-exit",
    description: "Save the session and show a close-tab hint",
    run() {
      saveSession(false);
      workspaceStore
        .getState()
        .pushMessage("Session saved. This is a web app: close the tab when you are done.", "success");
    },
  });

  registry.register({
    name: "reset-session",
    description: "Reset the workspace and clear persisted state",
    run() {
      resetWorkspace();
    },
  });

  registry.register({
    name: "restore-session",
    description: "Reload the page and restore the saved session",
    run() {
      saveSession(false);
      reloadFromStorage();
    },
  });

  registry.register({
    name: "toggle-restore-session",
    description: "Toggle restoring the workspace on startup",
    run() {
      const next = !preferenceStore.getState().restoreSession;
      preferenceStore.getState().setRestoreSession(next);
      workspaceStore
        .getState()
        .pushMessage(`Session restore ${next ? "enabled" : "disabled"}`, "info");
    },
  });

  registry.register({
    name: "toggle-theme",
    description: "Cycle Modus Vivendi, Modus Operandi and Doom One",
    run() {
      preferenceStore.getState().cycleTheme();
      applyThemeDocument();
      const theme = resolveTheme(preferenceStore.getState().theme);
      workspaceStore.getState().pushMessage(`Theme: ${theme.label}`, "success");
    },
  });

  registry.register({
    name: "increase-font-size",
    description: "Increase the interface font size",
    run() {
      preferenceStore.getState().adjustFontSize(1);
      applyThemeDocument();
      workspaceStore
        .getState()
        .pushMessage(`Font size: ${preferenceStore.getState().fontSize}px`, "info");
    },
  });

  registry.register({
    name: "decrease-font-size",
    description: "Decrease the interface font size",
    run() {
      preferenceStore.getState().adjustFontSize(-1);
      applyThemeDocument();
      workspaceStore
        .getState()
        .pushMessage(`Font size: ${preferenceStore.getState().fontSize}px`, "info");
    },
  });

  registry.register({
    name: "reset-font-size",
    description: "Reset the interface font size",
    run() {
      preferenceStore.getState().setFontSize(15);
      applyThemeDocument();
      workspaceStore.getState().pushMessage("Font size reset to 15px", "info");
    },
  });

  registry.register({
    name: "toggle-title-bar",
    description: "No-op: emacs -nw has no title bar",
    run() {
      const prefs = preferenceStore.getState();
      prefs.setChromeVisible("titleBar", false);
      workspaceStore.getState().pushMessage("emacs -nw has no title bar", "info");
    },
  });

  registry.register({
    name: "toggle-menu-bar",
    description: "Show or hide the menu bar (C-x C-f still works without it)",
    run() {
      const prefs = preferenceStore.getState();
      const next = !prefs.menuBarVisible;
      prefs.setChromeVisible("menuBar", next);
      workspaceStore.getState().pushMessage(`Menu bar ${next ? "shown" : "hidden"}`, "info");
    },
  });

  registry.register({
    name: "toggle-boot-animation",
    description: "Toggle the terminal startup animation mask (applies on next start)",
    run() {
      const prefs = preferenceStore.getState();
      const next = !prefs.showBootAnimation;
      prefs.setShowBootAnimation(next);
      workspaceStore
        .getState()
        .pushMessage(
          next
            ? "Boot animation on (plays on next start)"
            : "Boot animation off (applies on next start)",
          "info",
        );
    },
  });

  registry.register({
    name: "menu-bar-open",
    description: "Open the menu bar and select the first menu (F10)",
    run() {
      const prefs = preferenceStore.getState();
      if (!prefs.menuBarVisible) prefs.setChromeVisible("menuBar", true);
      // Let React commit a newly shown menu bar before asking it to open.
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent("emacs:menu-bar-open"));
      }, 60);
    },
  });

  registry.register({
    name: "toggle-frame-chrome",
    description: "Toggle the menu bar (the only optional frame chrome)",
    run() {
      const prefs = preferenceStore.getState();
      const show = !prefs.menuBarVisible;
      prefs.setChromeVisible("titleBar", false);
      prefs.setChromeVisible("tabLine", false);
      prefs.setChromeVisible("menuBar", show);
      workspaceStore
        .getState()
        .pushMessage(
          show ? "Menu bar restored" : "Menu bar hidden (F10 opens it again)",
          "success",
        );
    },
  });

  registry.register({
    name: "open-dashboard",
    description: "Open the *GNU Emacs* welcome buffer",
    run() {
      const id = ensureDashboard();
      workspaceStore.getState().patchBuffer(id, { cursor: 0 });
      showBuffer(id);
    },
  });

  registry.register({
    name: "open-messages",
    description: "Open the *Messages* buffer",
    run() {
      showBuffer(ensureMessages());
    },
  });

  registry.register({
    name: "clear-messages",
    description: "Clear the message history",
    run() {
      workspaceStore.getState().clearMessages();
      workspaceStore.getState().pushMessage("Messages cleared", "success");
    },
  });

  registry.register({
    name: "open-help",
    description: "Open the help system",
    run() {
      openHelpOverview();
    },
  });

  registry.register({
    name: "open-scratch",
    description: "Open a read-only scratch buffer",
    run() {
      const id = ensureScratch(
        "A read-only scratch buffer.\n\nArticles are ordinary text buffers: the current buffer already shows the raw Markdown or Org source, so there is nothing separate to inspect.",
        "*Scratch*",
      );
      showBuffer(id);
    },
  });

  registry.register({
    name: "browser-back",
    description: "Go back in browser history",
    run() {
      if (window.history.length <= 1) {
        workspaceStore
          .getState()
          .pushMessage("No browser history to go back to", "hint");
        return;
      }
      window.history.back();
    },
  });

  registry.register({
    name: "quit",
    description: "Show the exit hint (there is no server to stop)",
    run() {
      workspaceStore
        .getState()
        .pushMessage("This is a static site: nothing to quit. Close the tab when you are done.", "info");
    },
  });
}
