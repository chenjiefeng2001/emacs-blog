// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  PREFERENCES_KEY,
  SCHEMA_VERSION,
  SESSION_KEY,
  preferenceStore,
} from "@/stores/preferenceStore";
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

describe("session read failures", () => {
  function messages(): string[] {
    return workspaceStore.getState().messages.map((entry) => entry.text);
  }

  it("reports a corrupted saved session", () => {
    window.localStorage.setItem(SESSION_KEY, "{not valid json");
    hydratePreferencesFromStorage();
    expect(messages().some((text) => text.includes("Saved session could not be read"))).toBe(
      true,
    );
  });

  it("reports a session written by a newer version", () => {
    window.localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ version: SCHEMA_VERSION + 5 }),
    );
    loadSessionSnapshot();
    expect(messages().some((text) => text.includes("newer version"))).toBe(true);
  });

  it("reports invalid legacy preferences instead of silently resetting", () => {
    window.localStorage.setItem(
      PREFERENCES_KEY,
      JSON.stringify({ theme: 42, fontSize: "huge" }),
    );
    hydratePreferencesFromStorage();
    expect(messages().some((text) => text.includes("preferences were invalid"))).toBe(
      true,
    );
  });
});
