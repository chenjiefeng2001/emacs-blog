import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  applyThemeDocument,
  clearStoredSession,
} from "@/stores/session";
import {
  ensureDashboard,
  ensureMessages,
} from "@/runtime/buffer/bufferManager";
import { setSingleWindow } from "@/runtime/window/windowManager";
import { applyKeymapOverrides } from "@/runtime/keymap/keymapManager";

/**
 * Reset the in-memory workspace and persisted session. Used by M-x
 * reset-session; intentionally does not reload the page.
 */
export function resetWorkspace(): void {
  const cleared = clearStoredSession();
  preferenceStore.getState().reset();
  applyKeymapOverrides({});
  workspaceStore.getState().resetRuntime();
  applyThemeDocument();
  const dashboard = ensureDashboard();
  ensureMessages();
  setSingleWindow(dashboard);
  if (cleared) {
    workspaceStore
      .getState()
      .pushMessage("Workspace reset. Theme and preferences are back to defaults.", "success");
  } else {
    workspaceStore
      .getState()
      .pushMessage(
        "Workspace reset in memory, but the stored session could not be cleared (localStorage unavailable).",
        "error",
      );
  }
}

export function reloadFromStorage(): void {
  window.location.reload();
}
