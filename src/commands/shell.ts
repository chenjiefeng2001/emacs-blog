import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { getCommandContext } from "@/runtime/command/commandRegistry";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import { applyThemeDocument } from "@/stores/session";
import {
  ensureEshell,
  showBuffer,
} from "@/runtime/buffer/bufferManager";
import {
  applyStartupLayout,
  isStartupStyle,
  setStartupStyleWithLayout,
  STARTUP_STYLES,
  toggleEshellDrawer,
} from "@/runtime/boot/startupProfiles";
import { clearEshell } from "@/runtime/shell/eshell";
import { findLeaf, focusWindow, listLeaves } from "@/runtime/window/windowManager";

function focusedShellBuffer(): string | null {
  const context = getCommandContext();
  if (context.bufferId) {
    const buffer = workspaceStore.getState().buffers[context.bufferId];
    if (buffer?.type === "eshell") return buffer.id;
  }
  const state = workspaceStore.getState();
  const leaf = listLeaves(state.windows).find(
    (entry) => state.buffers[entry.bufferId]?.type === "eshell",
  );
  return leaf?.bufferId ?? null;
}

export function registerShellCommands(registry: CommandRegistry): void {
  registry.register({
    name: "eshell",
    description: "Open the native eshell buffer in this window",
    run() {
      const id = ensureEshell();
      showBuffer(id);
    },
  });

  registry.register({
    name: "toggle-eshell",
    description: "Open or close the 30% bottom eshell drawer (C-x ~)",
    run() {
      toggleEshellDrawer();
    },
  });

  registry.register({
    name: "eshell-clear",
    description: "Clear the eshell transcript (C-l inside the input)",
    run() {
      const id = focusedShellBuffer();
      if (!id) {
        workspaceStore.getState().pushMessage("No eshell buffer is open", "hint");
        return;
      }
      clearEshell(id);
      workspaceStore.getState().pushMessage("Eshell transcript cleared", "success");
    },
  });

  registry.register({
    name: "eshell-focus",
    description: "Focus an existing eshell window, if any",
    run() {
      const state = workspaceStore.getState();
      const target = state.windows;
      const shellLeaf = listLeaves(target).find(
        (entry) => state.buffers[entry.bufferId]?.type === "eshell",
      );
      if (shellLeaf) {
        focusWindow(shellLeaf.id);
        const focused = findLeaf(workspaceStore.getState().windows, shellLeaf.id);
        if (focused) workspaceStore.getState().setFocusedWindow(focused.id);
        return;
      }
      showBuffer(ensureEshell());
    },
  });

  registry.register({
    name: "set-startup-style",
    description: "Choose the startup layout (tty-boot, shell-split, eshell-only)",
    args: [
      {
        name: "style",
        prompt: "Startup style (tty-boot, shell-split, eshell-only): ",
        kind: "text",
        allowCustom: true,
      },
    ],
    run(args) {
      const style = args[0];
      if (!style) {
        const current = preferenceStore.getState().startupStyle;
        workspaceStore
          .getState()
          .pushMessage(
            `Startup style: ${current}. Available: ${STARTUP_STYLES.join(", ")}`,
            "info",
          );
        return;
      }
      if (!isStartupStyle(style)) {
        workspaceStore
          .getState()
          .pushMessage(`Unknown startup style: ${style}`, "error");
        return;
      }
      setStartupStyleWithLayout(style);
    },
  });

  registry.register({
    name: "apply-startup-layout",
    description: "Re-apply the saved startup layout to the current frame",
    run() {
      const style = preferenceStore.getState().startupStyle;
      applyStartupLayout(style);
      workspaceStore.getState().pushMessage(`Layout: ${style}`, "success");
    },
  });

  registry.register({
    name: "toggle-tty-chrome",
    description: "Show or hide title, menu and tab chrome for the TTY frame",
    run() {
      const prefs = preferenceStore.getState();
      const show = !(prefs.menuBarVisible && prefs.tabLineVisible);
      prefs.setChromeVisible("titleBar", false);
      prefs.setChromeVisible("menuBar", show);
      prefs.setChromeVisible("tabLine", show);
      workspaceStore
        .getState()
        .pushMessage(`TTY chrome ${show ? "shown" : "hidden"}`, "success");
    },
  });

  registry.register({
    name: "toggle-frame-mode",
    description: "Switch between the TTY frame and the GUI frame",
    run() {
      const prefs = preferenceStore.getState();
      const next = prefs.frameMode === "tty" ? "gui" : "tty";
      prefs.setFrameMode(next);
      prefs.setChromeVisible("titleBar", next === "gui");
      applyThemeDocument();
      workspaceStore
        .getState()
        .pushMessage(
          next === "tty" ? "Frame: tty (emacs -nw)" : "Frame: gui",
          "success",
        );
    },
  });

  registry.register({
    name: "focus-eshell-input",
    description: "Move keyboard focus to the eshell input line",
    run() {
      const id = focusedShellBuffer() ?? ensureEshell();
      showBuffer(id);
      window.requestAnimationFrame(() => {
        const input = document.querySelector<HTMLInputElement>(
          ".eshell-view .block-cursor-native",
        );
        input?.focus();
      });
    },
  });
}
