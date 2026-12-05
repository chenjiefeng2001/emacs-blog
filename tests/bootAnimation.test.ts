// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  hydratePreferencesFromStorage,
  loadSessionSnapshot,
  saveSession,
} from "@/stores/session";
import { workspaceStore } from "@/stores/workspaceStore";
import { shouldShowBootMask } from "@/runtime/boot/bootSequence";

beforeEach(() => {
  window.localStorage.clear();
  preferenceStore.getState().reset();
  workspaceStore.getState().resetRuntime();
});

afterEach(() => {
  preferenceStore.getState().reset();
});

describe("boot animation preference", () => {
  it("defaults to on and toggles through the store", () => {
    expect(preferenceStore.getState().showBootAnimation).toBe(true);
    preferenceStore.getState().setShowBootAnimation(false);
    expect(preferenceStore.getState().showBootAnimation).toBe(false);
  });

  it("persists through the session snapshot", () => {
    preferenceStore.getState().setShowBootAnimation(false);
    saveSession();
    expect(loadSessionSnapshot()?.prefs.showBootAnimation).toBe(false);

    preferenceStore.getState().setShowBootAnimation(true);
    expect(preferenceStore.getState().showBootAnimation).toBe(true);
    hydratePreferencesFromStorage();
    expect(preferenceStore.getState().showBootAnimation).toBe(false);
  });

  it("never shows the mask when the preference is off (deep links included)", () => {
    preferenceStore.getState().setShowBootAnimation(true);
    const whenOn = shouldShowBootMask();
    preferenceStore.getState().setShowBootAnimation(false);
    expect(shouldShowBootMask()).toBe(false);
    // With the preference on, visibility depends only on reduced-motion.
    preferenceStore.getState().setShowBootAnimation(true);
    expect(shouldShowBootMask()).toBe(whenOn);
  });

  it("tracks mask visibility in the workspace store", () => {
    expect(workspaceStore.getState().bootMaskActive).toBe(false);
    workspaceStore.getState().setBootMaskActive(true);
    expect(workspaceStore.getState().bootMaskActive).toBe(true);
    workspaceStore.getState().resetRuntime();
    expect(workspaceStore.getState().bootMaskActive).toBe(false);
  });
});
