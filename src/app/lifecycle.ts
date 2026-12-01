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
  clearStoredSession();
  preferenceStore.getState().reset();
  applyKeymapOverrides({});
  workspaceStore.getState().resetRuntime();
  applyThemeDocument();
  const dashboard = ensureDashboard();
  ensureMessages();
  setSingleWindow(dashboard);
  workspaceStore
    .getState()
    .pushMessage("Workspace reset. Theme and preferences are back to defaults.", "success");
}

export function reloadFromStorage(): void {
  window.location.reload();
}
