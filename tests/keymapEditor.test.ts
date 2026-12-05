import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installCommands } from "@/commands";
import {
  applyKeymapOverrides,
  bindingForCommand,
  buildKeyTrie,
  combinedTrieForMode,
  globalBindings,
  lookupTrie,
} from "@/runtime/keymap/keymapManager";
import { keymapRows } from "@/features/keymapEditor";

beforeEach(() => {
  applyKeymapOverrides({});
});

afterEach(() => {
  applyKeymapOverrides({});
});

describe("customizable keymap", () => {
  it("adds a custom binding and applies it to the trie", () => {
    applyKeymapOverrides({ "M-z": "list-todos" });
    expect(globalBindings().some((binding) => binding.sequence === "M-z")).toBe(true);
    expect(bindingForCommand("list-todos")).toBe("M-z");
    const trie = combinedTrieForMode("dashboard");
    expect(lookupTrie(trie, ["M-z"])?.binding?.command).toBe("list-todos");
  });

  it("unbinds a default binding", () => {
    applyKeymapOverrides({ "C-x C-f": null });
    expect(globalBindings().some((binding) => binding.sequence === "C-x C-f")).toBe(false);
    expect(bindingForCommand("find-file")).not.toBe("C-x C-f");
    expect(lookupTrie(combinedTrieForMode("dashboard"), ["C-x", "C-f"])).toBeNull();
  });

  it("replaces an existing binding", () => {
    applyKeymapOverrides({ "C-x b": "list-buffers" });
    expect(lookupTrie(combinedTrieForMode("dashboard"), ["C-x", "b"])?.binding?.command).toBe(
      "list-buffers",
    );
  });

  it("lists effective and unbound rows for the editor", () => {
    applyKeymapOverrides({ "M-z": "open-graph", "C-x C-s": null });
    const rows = keymapRows({ "M-z": "open-graph", "C-x C-s": null });
    const custom = rows.find((row) => row.sequence === "M-z");
    const unbound = rows.find((row) => row.sequence === "C-x C-s");
    expect(custom?.customized).toBe(true);
    expect(custom?.unbound).toBe(false);
    expect(unbound?.unbound).toBe(true);
  });

  it("contains no duplicate sequences in the effective map", () => {
    const sequences = globalBindings().map((binding) => binding.sequence);
    expect(new Set(sequences).size).toBe(sequences.length);
    expect(buildKeyTrie(globalBindings()).children.size).toBeGreaterThan(0);
  });

  it("drops bindings to unknown commands once the registry is installed", () => {
    installCommands();
    applyKeymapOverrides({ "M-z": "definitely-not-a-command" });
    expect(globalBindings().some((binding) => binding.sequence === "M-z")).toBe(false);
    expect(lookupTrie(combinedTrieForMode("dashboard"), ["M-z"])).toBeNull();
  });

  it("drops rebinding a default sequence to an unknown command and restores the default", () => {
    installCommands();
    applyKeymapOverrides({ "C-x b": "definitely-not-a-command" });
    expect(bindingForCommand("switch-to-buffer")).toBe("C-x b");
  });

  it("ignores empty key sequences instead of binding the trie root", () => {
    applyKeymapOverrides({ "": "list-todos" } as Record<string, string | null>);
    expect(globalBindings().some((binding) => binding.sequence === "")).toBe(false);
    expect(buildKeyTrie(globalBindings()).binding).toBeUndefined();
  });
});
