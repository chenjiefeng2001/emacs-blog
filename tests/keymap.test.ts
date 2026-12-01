import { describe, expect, it } from "vitest";
import {
  buildKeyTrie,
  eventToToken,
  lookupTrie,
  mergeBindingLists,
  parseKeySequence,
  prefixSuggestions,
} from "@/runtime/keymap/keymapManager";
import type { KeyBinding } from "@/runtime/keymap/keymapTypes";
import { workspaceStore } from "@/stores/workspaceStore";

const bindings: KeyBinding[] = [
  { sequence: "C-x C-f", command: "find-file", description: "Find file" },
  { sequence: "C-x b", command: "switch-to-buffer", description: "Switch buffer" },
  { sequence: "C-x 2", command: "split-window-below", description: "Split" },
  { sequence: "M-x", command: "execute-extended-command", description: "Command" },
  { sequence: "G", command: "scroll-to-bottom", description: "Bottom" },
];

describe("key tokens", () => {
  it("normalises modifiers and special keys", () => {
    expect(eventToToken({ key: "x", ctrlKey: true })).toBe("C-x");
    expect(eventToToken({ key: "x", altKey: true })).toBe("M-x");
    expect(eventToToken({ key: "x", ctrlKey: true, altKey: true })).toBe("C-M-x");
    expect(eventToToken({ key: "Enter" })).toBe("RET");
    expect(eventToToken({ key: " " })).toBe("SPC");
    expect(eventToToken({ key: "Escape" })).toBe("ESC");
    expect(eventToToken({ key: "F10" })).toBe("F10");
    expect(eventToToken({ key: "F1", ctrlKey: true })).toBe("C-F1");
    expect(eventToToken({ key: "g", shiftKey: true })).toBe("G");
  });

  it("falls back to event.code for macOS Option dead keys", () => {
    expect(eventToToken({ key: "≈", code: "KeyX", altKey: true })).toBe("M-x");
    expect(eventToToken({ key: "dead", code: "KeyF", altKey: true })).toBe("M-f");
  });

  it("ignores modifier-only keys", () => {
    expect(eventToToken({ key: "Shift", shiftKey: true })).toBeNull();
    expect(eventToToken({ key: "Control", ctrlKey: true })).toBeNull();
  });

  it("parses human sequences and expands ESC to Meta", () => {
    expect(parseKeySequence("C-x C-f")).toEqual(["C-x", "C-f"]);
    expect(parseKeySequence("esc x")).toEqual(["M-x"]);
    expect(parseKeySequence("ESC x")).toEqual(["M-x"]);
    expect(parseKeySequence("M-<")).toEqual(["M-<"]);
  });
});

describe("key trie", () => {
  const trie = buildKeyTrie(bindings);

  it("finds exact bindings", () => {
    expect(lookupTrie(trie, ["C-x", "C-f"])?.binding?.command).toBe("find-file");
    expect(lookupTrie(trie, ["M-x"])?.binding?.command).toBe(
      "execute-extended-command",
    );
  });

  it("recognises prefixes", () => {
    const node = lookupTrie(trie, ["C-x"]);
    expect(node).not.toBeNull();
    expect(node?.binding).toBeUndefined();
    expect([...node!.children.keys()].sort()).toEqual(["2", "C-f", "b"]);
  });

  it("returns null for undefined sequences", () => {
    expect(lookupTrie(trie, ["C-z"])).toBeNull();
  });

  it("lets mode bindings override global bindings", () => {
    const merged = mergeBindingLists(bindings, [
      { sequence: "C-x b", command: "mode-switch", description: "Mode switch" },
    ]);
    const mergedTrie = buildKeyTrie(merged);
    expect(lookupTrie(mergedTrie, ["C-x", "b"])?.binding?.command).toBe("mode-switch");
  });
});

describe("which-key suggestions", () => {
  it("shows Meta continuations for the ESC prefix", () => {
    workspaceStore.setState({ prefixKeys: ["ESC"] });
    const tokens = prefixSuggestions().map((suggestion) => suggestion.token);
    expect(tokens).toContain("x");
    expect(tokens).toContain("s");
    expect(tokens).not.toContain("C-f");
    workspaceStore.setState({ prefixKeys: [] });
  });

  it("shows C-x continuations", () => {
    workspaceStore.setState({ prefixKeys: ["C-x"] });
    const tokens = prefixSuggestions().map((suggestion) => suggestion.token);
    expect(tokens).toContain("C-f");
    expect(tokens).toContain("b");
    workspaceStore.setState({ prefixKeys: [] });
  });
});
