// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  dispatchKey,
  isGlobalLayerToken,
  isTextInputTarget,
} from "@/runtime/keymap/keymapManager";
import { workspaceStore } from "@/stores/workspaceStore";

function textInput(): HTMLInputElement {
  const input = document.createElement("input");
  document.body.append(input);
  return input;
}

beforeEach(() => {
  document.body.innerHTML = "";
  workspaceStore.getState().resetRuntime();
});

describe("keymap layering", () => {
  it("identifies text inputs", () => {
    const input = textInput();
    expect(isTextInputTarget(input)).toBe(true);
    expect(isTextInputTarget(document.body)).toBe(false);
    expect(isTextInputTarget(null)).toBe(false);
  });

  it("pins the global layer tokens", () => {
    expect(isGlobalLayerToken("M-x")).toBe(true);
    expect(isGlobalLayerToken("ESC")).toBe(true);
    expect(isGlobalLayerToken("C-x")).toBe(true);
    expect(isGlobalLayerToken("C-h")).toBe(true);
    expect(isGlobalLayerToken("C-g")).toBe(true);
    expect(isGlobalLayerToken("a")).toBe(false);
    expect(isGlobalLayerToken("C-p")).toBe(false);
  });

  it("leaves ordinary typing and C-p/C-n to the eshell input", () => {
    const input = textInput();
    expect(dispatchKey({ key: "a", target: input })).toBe("ignored");
    expect(dispatchKey({ key: "p", ctrlKey: true, target: input })).toBe("ignored");
    expect(dispatchKey({ key: "n", ctrlKey: true, target: input })).toBe("ignored");
    expect(workspaceStore.getState().prefixKeys).toEqual([]);
  });

  it("still lets C-x prefixes reach Emacs from a text input", () => {
    const input = textInput();
    const result = dispatchKey({ key: "x", ctrlKey: true, target: input });
    expect(result).toBe("handled");
    expect(workspaceStore.getState().prefixKeys).toEqual(["C-x"]);

    const second = dispatchKey({ key: "f", ctrlKey: true, target: input });
    expect(second).toBe("handled");
    expect(workspaceStore.getState().prefixKeys).toEqual([]);
  });

  it("handles C-g and the ESC meta prefix inside an input", () => {
    const input = textInput();
    expect(dispatchKey({ key: "Escape", target: input })).toBe("handled");
    expect(workspaceStore.getState().prefixKeys).toEqual(["ESC"]);
    expect(dispatchKey({ key: "g", ctrlKey: true, target: input })).toBe("handled");
    expect(workspaceStore.getState().prefixKeys).toEqual([]);
  });

  it("uses buffer modes for non-text targets", () => {
    const result = dispatchKey({ key: "j", target: document.body });
    // Dashboard mode binds j to forward-item, so the buffer layer handles it.
    expect(result).toBe("handled");
  });

  it("bells on unbound modifier keys instead of swallowing them", () => {
    const result = dispatchKey({ key: "z", ctrlKey: true, target: document.body });
    expect(result).toBe("handled");
    const texts = workspaceStore.getState().messages.map((entry) => entry.text);
    expect(texts).toContain("C-z is undefined");
  });

  it("reports an undefined continuation after a prefix, even in a text input", () => {
    const input = textInput();
    expect(dispatchKey({ key: "x", ctrlKey: true, target: input })).toBe("handled");
    expect(workspaceStore.getState().prefixKeys).toEqual(["C-x"]);
    // z is not under C-x; the key must be consumed and reported, not typed.
    const result = dispatchKey({ key: "z", target: input });
    expect(result).toBe("handled");
    expect(workspaceStore.getState().prefixKeys).toEqual([]);
    const texts = workspaceStore.getState().messages.map((entry) => entry.text);
    expect(texts).toContain("C-x z is undefined");
  });

  it("leaves TAB alone outside text buffers (focus traversal)", () => {
    expect(dispatchKey({ key: "Tab", target: document.body })).toBe("ignored");
  });

  it("leaves bare function keys to the browser when unbound", () => {
    expect(dispatchKey({ key: "F5", target: document.body })).toBe("ignored");
  });
});
