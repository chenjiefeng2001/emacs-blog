import { useStore } from "zustand";
import { bootStore } from "@/runtime/boot/bootStore";
import { preferenceStore } from "./preferenceStore";
import { workspaceStore } from "./workspaceStore";
import type { BootState } from "@/runtime/boot/bootStore";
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

export function useBoot<T>(selector: (state: BootState) => T): T {
  return useStore(bootStore, selector);
}
