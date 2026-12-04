import { describe, expect, it } from "vitest";
import { installCommands } from "@/commands";
import { commandRegistry } from "@/runtime/command/commandRegistry";
import {
  combinedTrieForMode,
  lookupTrie,
} from "@/runtime/keymap/keymapManager";
import { defaultKeymap, prefixLabels } from "@/runtime/keymap/defaultKeymap";
import { MODES } from "@/runtime/mode/modes";
import { parseKeySequence } from "@/runtime/keymap/keymapManager";

/**
 * Keymaps are user-facing documentation: every advertised key must run a real
 * command, and every which-key label must point at a live prefix. These tests
 * catch dead bindings that quietly do nothing when pressed.
 */
describe("keymap coverage", () => {
  it("binds every default and mode key to a registered command", () => {
    installCommands();
    const bindings = [
      ...defaultKeymap,
      ...Object.values(MODES).flatMap((mode) => mode.bindings),
    ];
    const missing = bindings
      .filter((binding) => !commandRegistry.get(binding.command))
      .map((binding) => `${binding.sequence} -> ${binding.command}`);
    expect(missing).toEqual([]);
  });

  it("labels only prefixes that exist in a mode trie", () => {
    const trie = combinedTrieForMode("markdown");
    for (const sequence of Object.keys(prefixLabels)) {
      const node = lookupTrie(trie, parseKeySequence(sequence));
      expect(node, `prefix label "${sequence}" has no trie node`).not.toBeNull();
      expect(node!.children.size, `prefix label "${sequence}" is a leaf`).toBeGreaterThan(0);
    }
  });
});
