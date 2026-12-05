import { workspaceStore } from "@/stores/workspaceStore";
import { findLeaf } from "@/runtime/window/windowManager";
import {
  commandRegistry,
  getCommandContext,
  type CommandDefinition,
} from "@/runtime/command/commandRegistry";
import { cancelMinibuffer } from "@/runtime/minibuffer/minibufferManager";
import { defaultKeymap, prefixLabels, ESCAPE_KEY } from "./defaultKeymap";
import { getModeDefinition, MODES } from "@/runtime/mode/modes";
import type { DispatchResult, KeyBinding, KeyEventLike } from "./keymapTypes";

export interface KeyTrieNode {
  binding?: KeyBinding;
  children: Map<string, KeyTrieNode>;
}

export interface KeySuggestion {
  token: string;
  description: string;
  isPrefix: boolean;
}

const SPECIAL_KEYS: Record<string, string> = {
  Escape: ESCAPE_KEY,
  Enter: "RET",
  Tab: "TAB",
  Backspace: "DEL",
  Delete: "DELETE",
  " ": "SPC",
  ArrowUp: "UP",
  ArrowDown: "DOWN",
  ArrowLeft: "LEFT",
  ArrowRight: "RIGHT",
  Home: "HOME",
  End: "END",
  PageUp: "PGUP",
  PageDown: "PGDN",
  Insert: "INS",
};

const IGNORED_KEYS = new Set([
  "Shift", "Control", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock",
  "Dead", "Unidentified", "Process", "AltGraph", "Fn", "FnLock", "Hyper", "Super",
]);

const CODE_CHARS: Record<string, [string, string]> = {
  Comma: [",", "<"],
  Period: [".", ">"],
  Slash: ["/", "?"],
  Semicolon: [";", ":"],
  Quote: ["'", '"'],
  BracketLeft: ["[", "{"],
  BracketRight: ["]", "}"],
  Backslash: ["\\", "|"],
  Backquote: ["`", "~"],
  Minus: ["-", "_"],
  Equal: ["=", "+"],
  Space: [" ", " "],
};

function baseFromCode(code: string, shiftKey: boolean): string | null {
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return shiftKey ? letter[1] : letter[1].toLowerCase();
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  if (digit) return digit[1];
  const pair = CODE_CHARS[code];
  if (pair) return shiftKey ? pair[1] : pair[0];
  return null;
}

function normalizeAsciiBase(base: string, shiftKey: boolean): string {
  if (base.length === 1 && /[a-z]/i.test(base)) {
    return shiftKey ? base.toUpperCase() : base.toLowerCase();
  }
  return base;
}

/**
 * Convert a keyboard event into a canonical Emacs-ish token.
 *
 * Meta uses `event.key` when it is printable ASCII and falls back to
 * `event.code`, which makes Option+x work on macOS (where `event.key` is "≈").
 */
export function eventToToken(event: KeyEventLike): string | null {
  if (!event.key || IGNORED_KEYS.has(event.key)) return null;

  let base: string;
  if (SPECIAL_KEYS[event.key]) {
    base = SPECIAL_KEYS[event.key];
  } else if (/^F\d{1,2}$/.test(event.key)) {
    base = event.key;
  } else if (event.key.length === 1 && /[\x20-\x7e]/.test(event.key)) {
    base = normalizeAsciiBase(event.key, !!event.shiftKey);
  } else {
    const fromCode = event.code ? baseFromCode(event.code, !!event.shiftKey) : null;
    base = fromCode ?? "";
    if (!base) return null;
  }

  const meta = !!event.altKey || !!event.metaKey;
  if (meta) {
    // Some layouts / macOS turn Option+key into a non-ASCII glyph; prefer code.
    if (base.length === 1 && !/[\x20-\x7e]/.test(base) && event.code) {
      const fromCode = baseFromCode(event.code, !!event.shiftKey);
      if (fromCode) base = normalizeAsciiBase(fromCode, !!event.shiftKey);
    } else if (event.code && event.key.length === 1 && /[\u0080-\uffff]/.test(event.key)) {
      const fromCode = baseFromCode(event.code, !!event.shiftKey);
      if (fromCode) base = normalizeAsciiBase(fromCode, !!event.shiftKey);
    }
  }

  if (!base) return null;
  if (base === " ") base = "SPC";

  const modifiers = `${event.ctrlKey ? "C-" : ""}${meta ? "M-" : ""}`;
  return `${modifiers}${base}`;
}

const TOKEN_ALIASES: Record<string, string> = {
  RET: "RET", RETURN: "RET", ENTER: "RET",
  TAB: "TAB",
  DEL: "DEL", BACKSPACE: "DEL",
  ESC: "ESC", ESCAPE: "ESC",
  SPC: "SPC", SPACE: "SPC",
  UP: "UP", DOWN: "DOWN", LEFT: "LEFT", RIGHT: "RIGHT",
  HOME: "HOME", END: "END",
  PGUP: "PGUP", PGDN: "PGDN",
};

/**
 * Normalise a human-typed sequence ("C-x C-f", "esc x", "M-x") into tokens.
 * ESC is expanded to a Meta prefix, matching Emacs behaviour.
 */
export function parseKeySequence(input: string): string[] {
  const raw = input.trim().split(/\s+/).filter(Boolean).map((token) => {
    let value = token;
    // Normalise modifier spelling.
    value = value.replace(/^(ctrl|control|c)[-+]/i, "C-").replace(/^(alt|meta|m)[-+]/i, "M-");
    const upper = value.toUpperCase();
    const alias = TOKEN_ALIASES[upper];
    if (alias) {
      value = /^[CM]-/.test(value)
        ? value.replace(new RegExp(`${upper}$`, "i"), alias)
        : alias;
    }
    return value;
  });

  const tokens: string[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    if (raw[index] === "ESC" && index + 1 < raw.length) {
      tokens.push(`M-${raw[index + 1]}`);
      index += 1;
      continue;
    }
    tokens.push(raw[index]);
  }
  return tokens;
}

export function buildKeyTrie(bindings: KeyBinding[]): KeyTrieNode {
  const root: KeyTrieNode = { children: new Map() };
  for (const binding of bindings) {
    const tokens = parseKeySequence(binding.sequence);
    // An empty sequence would otherwise attach the binding to the root and
    // silently shadow every other lookup. Refuse it loudly.
    if (tokens.length === 0) {
      console.warn(`Ignoring key binding with empty sequence: ${binding.command}`);
      continue;
    }
    let node = root;
    for (const token of tokens) {
      let child = node.children.get(token);
      if (!child) {
        child = { children: new Map() };
        node.children.set(token, child);
      }
      node = child;
    }
    node.binding = binding;
  }
  return root;
}

export function lookupTrie(root: KeyTrieNode, tokens: string[]): KeyTrieNode | null {
  let node = root;
  for (const token of tokens) {
    const child = node.children.get(token);
    if (!child) return null;
    node = child;
  }
  return node;
}

export function mergeBindingLists(global: KeyBinding[], local: KeyBinding[]): KeyBinding[] {
  const bySequence = new Map<string, KeyBinding>();
  for (const binding of [...global, ...local]) bySequence.set(binding.sequence, binding);
  return [...bySequence.values()];
}

const defaultGlobalBindings: KeyBinding[] = [...defaultKeymap];
let effectiveGlobalBindings: KeyBinding[] = [...defaultKeymap];
let globalTrie = buildKeyTrie(effectiveGlobalBindings);
const modeTrieCache = new Map<string, KeyTrieNode>();

/**
 * Apply persisted user bindings. A string rebinds the sequence; `null`
 * unbinds a default. Called after hydration and from the customization UI.
 */
export function applyKeymapOverrides(overrides: Record<string, string | null>): void {
  const normalized = new Map<string, string | null>();
  const problems: string[] = [];
  for (const [sequence, command] of Object.entries(overrides)) {
    const tokens = parseKeySequence(sequence);
    if (tokens.length === 0) {
      problems.push(`ignored empty key sequence (was bound to ${command ?? "nothing"})`);
      continue;
    }
    normalized.set(tokens.join(" "), command);
  }

  // Once commands are installed, a binding to an unknown command is a dead
  // key that would only fail at press time. Drop it now and say so, instead
  // of building a trie entry that looks bound in the editor but does
  // nothing. (Before installation the registry is empty; keep the override
  // and let the editor/application layer validate it later.)
  const registryReady = commandRegistry.list(true).length > 0;
  if (registryReady) {
    for (const [sequence, command] of [...normalized.entries()]) {
      if (command !== null && !commandRegistry.get(command)) {
        problems.push(`ignored ${sequence} → ${command}: unknown command`);
        normalized.delete(sequence);
      }
    }
  }

  if (problems.length > 0) {
    for (const problem of problems) {
      console.warn(`Keymap: ${problem}`);
      workspaceStore
        .getState()
        .pushMessage(`Keymap: ${problem}`, "error");
    }
  }

  const base = defaultGlobalBindings.filter((binding) => !normalized.has(binding.sequence));
  const custom: KeyBinding[] = [...normalized.entries()]
    .filter((entry): entry is [string, string] => typeof entry[1] === "string")
    .map(([sequence, command]) => ({
      sequence,
      command,
      description: commandRegistry.get(command)?.description ?? `Custom: ${command}`,
    }));

  effectiveGlobalBindings = [...base, ...custom];
  globalTrie = buildKeyTrie(effectiveGlobalBindings);
  modeTrieCache.clear();
}

export function combinedTrieForMode(mode: string): KeyTrieNode {
  const cached = modeTrieCache.get(mode);
  if (cached) return cached;
  const definition = getModeDefinition(mode);
  const trie = buildKeyTrie(mergeBindingLists(effectiveGlobalBindings, definition.bindings));
  modeTrieCache.set(mode, trie);
  return trie;
}

function activeMode(): string {
  const state = workspaceStore.getState();
  const leaf = findLeaf(state.windows, state.focusedWindowId);
  const buffer = leaf ? state.buffers[leaf.bufferId] : undefined;
  return buffer?.mode ?? "dashboard";
}

/** True for real text fields, including the eshell input and the minibuffer. */
export function isTextInputTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof HTMLElement === "undefined") return false;
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

/**
 * Keys that bypass the buffer/major-mode layer even while a text field has
 * focus. Everything else (a-z, RET, SPC, TAB, C-p/C-n, …) belongs to the field.
 */
export function isGlobalLayerToken(token: string): boolean {
  if (token === "ESC" || token === "C-g" || token === "M-x") return true;
  if (token === "F1" || token === "F10") return true;
  return token.startsWith("C-x") || token.startsWith("C-h");
}

export function dispatchKey(event: KeyEventLike): DispatchResult {
  const state = workspaceStore.getState();
  const token = eventToToken(event);
  if (!token) return "ignored";
  const fromTextInput = isTextInputTarget(event.target);

  if (state.minibuffer.active) {
    if (token === "C-g") {
      cancelMinibuffer();
      return "handled";
    }
    return "ignored";
  }

  if (state.linkHintsActive) {
    if (token === "ESC" || token === "C-g") {
      state.setLinkHintsActive(false);
      state.pushMessage("Link hints cancelled", "hint");
      return "handled";
    }
    // The markdown view owns the hint keys while they are visible.
    return "ignored";
  }

  const pending = state.prefixKeys;

  // Text fields own ordinary typing, but an active prefix (C-x …) and the
  // high-priority global keys still reach Emacs.
  if (fromTextInput && pending.length === 0 && !isGlobalLayerToken(token)) {
    return "ignored";
  }

  if (token === "C-g") {
    if (pending.length > 0) {
      state.setPrefixKeys([]);
      state.pushMessage("Quit", "hint");
      return "handled";
    }
    void commandRegistry.invoke("keyboard-quit", getCommandContext());
    return "handled";
  }

  if (token === "ESC") {
    if (pending.length > 0) {
      state.setPrefixKeys([]);
      state.pushMessage("Quit", "hint");
    } else {
      state.setPrefixKeys([ESCAPE_KEY]);
      state.pushMessage("ESC- (Meta prefix) — press a key, or ESC again to cancel", "hint");
    }
    return "handled";
  }

  const sequence =
    pending.length > 0 && pending[0] === ESCAPE_KEY
      ? [`M-${token}`]
      : [...pending, token];

  const trie = fromTextInput ? globalTrie : combinedTrieForMode(activeMode());
  const node = lookupTrie(trie, sequence);

  if (!node) {
    if (pending.length > 0) {
      // A pending prefix followed by an unbound key is an error in Emacs,
      // even when the key arrived in a text field (eshell C-x z). Report it
      // and consume the key; never drop the prefix silently and let the
      // character leak into the field as if nothing happened.
      state.setPrefixKeys([]);
      state.pushMessage(`${sequence.join(" ")} is undefined`, "error");
      return "handled";
    }
    // Every Emacs buffer implicitly binds self-insert-command to printable
    // keys. Our text buffers are read-only, so typing must report that instead
    // of silently doing nothing.
    const isPlainChar = token === "SPC" || (token.length === 1 && !/^[CM]-/.test(token));
    if (!fromTextInput && isPlainChar) {
      void commandRegistry.invoke("self-insert-command", getCommandContext(), [token]);
      return "handled";
    }
    // Unbound modified/special keys (C-z, M-z, HOME in a mode that does not
    // bind it) must not be swallowed: Emacs bells with "<key> is undefined".
    // Two deliberate exceptions keep the browser usable: TAB (focus
    // traversal) and bare function keys (F5 refresh, F12 devtools) stay
    // with the browser when no mode binds them. Modified function keys
    // such as C-F5 still bell.
    const isModified = /^[CM]-/.test(token);
    const isBareFunctionKey = /^F\d+$/.test(token);
    if (!fromTextInput && token !== "TAB" && (!isBareFunctionKey || isModified)) {
      state.pushMessage(`${token} is undefined`, "error");
      return "handled";
    }
    return "ignored";
  }

  if (node.children.size > 0) {
    state.setPrefixKeys(sequence);
    return "handled";
  }

  if (node.binding) {
    state.setPrefixKeys([]);
    void commandRegistry.invoke(node.binding.command, getCommandContext());
    return "handled";
  }

  // A trie node with neither children nor a binding cannot be produced by
  // buildKeyTrie; if one ever appears, say so instead of ignoring the key.
  state.setPrefixKeys([]);
  state.pushMessage(`${sequence.join(" ")} is undefined`, "error");
  return "handled";
}

export function currentModeName(): string {
  return activeMode();
}

/**
 * Run or extend a pending prefix from a which-key click. Mirrors `dispatchKey`
 * for the token that the user would otherwise type.
 */
export function activatePrefixToken(token: string): void {
  const state = workspaceStore.getState();
  const prefix = state.prefixKeys;
  if (prefix.length === 0) return;
  const sequence =
    prefix.length === 1 && prefix[0] === ESCAPE_KEY ? [`M-${token}`] : [...prefix, token];
  const node = lookupTrie(combinedTrieForMode(activeMode()), sequence);
  if (!node) {
    // Stale panel (mode changed under it, binding unbound): clear the
    // pending prefix and report, rather than leaving the user wondering
    // why the click did nothing.
    state.setPrefixKeys([]);
    state.pushMessage(`${sequence.join(" ")} is undefined`, "error");
    return;
  }
  if (node.children.size > 0) {
    state.setPrefixKeys(sequence);
    return;
  }
  if (node.binding) {
    state.setPrefixKeys([]);
    void commandRegistry.invoke(node.binding.command, getCommandContext());
    return;
  }
  state.setPrefixKeys([]);
  state.pushMessage(`${sequence.join(" ")} is undefined`, "error");
}

export function prefixSuggestions(): KeySuggestion[] {
  const state = workspaceStore.getState();
  const prefix = state.prefixKeys;
  if (prefix.length === 0) return [];
  const trie = combinedTrieForMode(activeMode());

  // ESC is a Meta prefix: show the bindings reachable as M-<key>.
  if (prefix.length === 1 && prefix[0] === ESCAPE_KEY) {
    return [...trie.children.entries()]
      .filter(([token]) => token.startsWith("M-"))
      .map(([token, child]) => ({
        token: token.slice(2),
        description: child.binding?.description ?? "prefix",
        isPrefix: child.children.size > 0,
      }))
      .sort((a, b) => a.token.localeCompare(b.token));
  }

  const node = lookupTrie(trie, prefix);
  if (!node) return [];
  return [...node.children.entries()]
    .map(([token, child]) => ({
      token,
      description:
        child.binding?.description ??
        prefixLabels[[...prefix, token].join(" ")] ??
        (child.children.size > 0 ? "prefix" : ""),
      isPrefix: child.children.size > 0,
    }))
    .sort((a, b) => a.token.localeCompare(b.token));
}

export function allBindingsForMode(mode: string): KeyBinding[] {
  return mergeBindingLists(effectiveGlobalBindings, getModeDefinition(mode).bindings);
}

export function modeBindings(mode: string): KeyBinding[] {
  return getModeDefinition(mode).bindings;
}

export function globalBindings(): KeyBinding[] {
  return effectiveGlobalBindings;
}

export function defaultBindings(): KeyBinding[] {
  return defaultGlobalBindings;
}

export function bindingForCommand(command: string, mode?: string): string {
  const merged = mode ? allBindingsForMode(mode) : effectiveGlobalBindings;
  const matches = merged.filter((binding) => binding.command === command);
  // Leader aliases are conveniences; show the classic/direct binding when one
  // exists so M-x hints and menus keep the Emacs-native key.
  const direct = matches.find((binding) => !binding.sequence.startsWith("SPC "));
  return (direct ?? matches[0])?.sequence ?? "";
}

export function commandNameForSequence(input: string): {
  command: string;
  description: string;
} | null {
  const tokens = parseKeySequence(input);
  const node = lookupTrie(globalTrie, tokens);
  if (!node?.binding) return null;
  return { command: node.binding.command, description: node.binding.description };
}

export interface KeyLookup {
  binding?: KeyBinding;
  isPrefix: boolean;
  suggestions: KeySuggestion[];
}

export function lookupKeyBinding(input: string, mode: string): KeyLookup | null {
  const tokens = parseKeySequence(input);
  const node = lookupTrie(combinedTrieForMode(mode), tokens);
  if (!node) return null;
  return {
    binding: node.binding,
    isPrefix: node.children.size > 0,
    suggestions: [...node.children.entries()].map(([token, child]) => ({
      token,
      description:
        child.binding?.description ??
        prefixLabels[[...tokens, token].join(" ")] ??
        (child.children.size > 0 ? "prefix" : ""),
      isPrefix: child.children.size > 0,
    })),
  };
}

export function commandDescriptions(): CommandDefinition[] {
  return commandRegistry.list();
}

export function modeList() {
  return Object.values(MODES);
}
