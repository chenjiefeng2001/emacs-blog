import { describe, expect, it } from "vitest";
import {
  buildKeyTrie,
  eventToToken,
  lookupTrie,
  mergeBindingLists,
  parseKeySequence,
  prefixSuggestions,
  activatePrefixToken,
  combinedTrieForMode,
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

  it("shows the Spacemacs leader groups", () => {
    workspaceStore.setState({ prefixKeys: ["SPC"] });
    const tokens = prefixSuggestions().map((suggestion) => suggestion.token);
    expect(tokens).toEqual(expect.arrayContaining(["f", "b", "s", "w", "h", "t"]));
    const files = prefixSuggestions().find((suggestion) => suggestion.token === "f");
    expect(files?.isPrefix).toBe(true);
    expect(files?.description).toBe("files");
    workspaceStore.setState({ prefixKeys: [] });
  });

  it("descends into a leader group", () => {
    workspaceStore.setState({ prefixKeys: ["SPC"] });
    activatePrefixToken("f");
    expect(workspaceStore.getState().prefixKeys).toEqual(["SPC", "f"]);
    workspaceStore.setState({ prefixKeys: [] });
  });
});

describe("evil-style source motion", () => {
  it("binds h/l/w/e/b/0/$ in text modes", () => {
    const trie = combinedTrieForMode("markdown");
    expect(lookupTrie(trie, ["h"])?.binding?.command).toBe("backward-char");
    expect(lookupTrie(trie, ["l"])?.binding?.command).toBe("forward-char");
    expect(lookupTrie(trie, ["w"])?.binding?.command).toBe("forward-word-start");
    expect(lookupTrie(trie, ["0"])?.binding?.command).toBe("move-beginning-of-line");
    expect(lookupTrie(trie, ["$"])?.binding?.command).toBe("move-end-of-line");
  });

  it("exposes mode-local leader commands through SPC m", () => {
    const trie = combinedTrieForMode("markdown");
    expect(lookupTrie(trie, ["SPC", "m", "f"])?.binding?.command).toBe(
      "markdown-follow-link",
    );
    expect(lookupTrie(trie, ["SPC", "m", "n"])?.binding?.command).toBe(
      "markdown-next-heading",
    );
  });
});
