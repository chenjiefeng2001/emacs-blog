import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import {
  deleteActiveWindow,
  deleteOtherWindows,
  otherWindow,
  splitActiveWindow,
} from "@/runtime/window/windowManager";
import { workspaceStore } from "@/stores/workspaceStore";

export function registerWindowCommands(registry: CommandRegistry): void {
  registry.register({
    name: "split-window-below",
    description: "Split the current window into stacked windows (C-x 2)",
    run() {
      splitActiveWindow("column");
    },
  });

  registry.register({
    name: "split-window-right",
    description: "Split the current window into side-by-side windows (C-x 3)",
    run() {
      splitActiveWindow("row");
    },
  });

  registry.register({
    name: "other-window",
    description: "Move focus to the next window in reading order (C-x o)",
    run() {
      otherWindow();
    },
  });

  registry.register({
    name: "delete-window",
    description: "Delete the focused window (C-x 0)",
    run() {
      deleteActiveWindow();
    },
  });

  registry.register({
    name: "delete-other-windows",
    description: "Keep only the focused window (C-x 1)",
    run() {
      deleteOtherWindows();
    },
  });

  registry.register({
    name: "focus-window",
    description: "Focus a window by moving between windows",
    run() {
      otherWindow();
      const state = workspaceStore.getState();
      state.pushMessage("Focused the next window", "info");
    },
  });
}
