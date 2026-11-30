import { useStore } from "zustand";
import { preferenceStore } from "./preferenceStore";
import { workspaceStore } from "./workspaceStore";
import type { PreferenceState } from "./preferenceStore";
import type { WorkspaceState } from "./workspaceStore";

/**
 * React bindings live in their own module so the runtime (stores, managers,
 * commands) never imports React.
 */
export function useWorkspace<T>(selector: (state: WorkspaceState) => T): T {
  return useStore(workspaceStore, selector);
}

export function usePreferences<T>(selector: (state: PreferenceState) => T): T {
  return useStore(preferenceStore, selector);
}
