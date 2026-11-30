import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import type { Candidate } from "@/shared/types";
import { filterCandidates } from "./fuzzy";

export class QuitError extends Error {
  constructor(message = "Quit") {
    super(message);
    this.name = "QuitError";
  }
}

export interface CompletingReadOptions {
  prompt: string;
  candidates: Candidate[];
  initialInput?: string;
  allowCustom?: boolean;
  historyKey?: string;
}

interface PendingRead {
  resolve: (value: string) => void;
  reject: (error: unknown) => void;
  options: CompletingReadOptions;
}

let pending: PendingRead | null = null;
let selectionTouched = false;
let historyIndex = -1;
let historyDraft = "";

function close() {
  workspaceStore.getState().closeMinibuffer();
  selectionTouched = false;
  historyIndex = -1;
  historyDraft = "";
}

function setInput(input: string, resetHistory = true) {
  const state = workspaceStore.getState();
  const filtered = filterCandidates(input, state.minibuffer.candidates);
  selectionTouched = false;
  if (resetHistory) {
    historyIndex = -1;
    historyDraft = input;
  }
  state.setMinibuffer({
    input,
    filtered,
    selectedIndex: filtered.length > 0 ? 0 : -1,
  });
}

/** Prompt for a string; resolves on RET, rejects with QuitError on C-g/Esc. */
export function completingRead(options: CompletingReadOptions): Promise<string> {
  if (pending) {
    // Emacs does not nest minibuffer reads. Cancelling the previous one is the
    // least surprising behaviour and keeps the promise chain predictable.
    pending.reject(new QuitError("Superseded"));
    pending = null;
  }

  const initialInput = options.initialInput ?? "";
  const filtered = filterCandidates(initialInput, options.candidates);
  const state = workspaceStore.getState();
  state.setMinibuffer({
    active: true,
    prompt: options.prompt,
    input: initialInput,
    candidates: options.candidates,
    filtered,
    selectedIndex: filtered.length > 0 ? 0 : -1,
    allowCustom: options.allowCustom ?? false,
    historyKey: options.historyKey,
  });
  selectionTouched = false;
  historyIndex = -1;
  historyDraft = initialInput;

  return new Promise<string>((resolve, reject) => {
    pending = { resolve, reject, options };
  });
}

export function isMinibufferActive(): boolean {
  return workspaceStore.getState().minibuffer.active;
}

export function updateMinibufferInput(value: string) {
  setInput(value);
}

export function moveMinibufferSelection(delta: number) {
  const state = workspaceStore.getState();
  const { filtered, selectedIndex } = state.minibuffer;
  if (filtered.length === 0) return;
  const next = (selectedIndex + delta + filtered.length) % filtered.length;
  selectionTouched = true;
  state.setMinibuffer({ selectedIndex: next });
}

export function completeMinibufferSelection() {
  const state = workspaceStore.getState();
  const candidate = state.minibuffer.filtered[state.minibuffer.selectedIndex];
  if (!candidate) return;
  setInput(candidate.value);
}

export function acceptMinibuffer() {
  const state = workspaceStore.getState();
  const { input, filtered, selectedIndex, allowCustom, historyKey } = state.minibuffer;
  if (!pending) return;

  let value: string;
  if (selectionTouched && filtered[selectedIndex]) {
    value = filtered[selectedIndex].value;
  } else if (allowCustom && input.trim().length > 0) {
    value = input.trim();
  } else if (filtered[selectedIndex]) {
    value = filtered[selectedIndex].value;
  } else {
    value = input.trim();
  }

  if (!value) {
    workspaceStore.getState().pushMessage("No input given", "hint");
    return;
  }

  if (historyKey) {
    preferenceStore.getState().pushMinibufferHistory(historyKey, value);
  }

  const current = pending;
  pending = null;
  close();
  current.resolve(value);
}

/** Accept a clicked candidate immediately. */
export function acceptMinibufferCandidate(index: number) {
  const state = workspaceStore.getState();
  const candidate = state.minibuffer.filtered[index];
  if (!candidate || !pending) return;
  state.setMinibuffer({ input: candidate.value, selectedIndex: index });
  selectionTouched = true;
  acceptMinibuffer();
}

export function cancelMinibuffer(message = "Quit") {
  const current = pending;
  pending = null;
  close();
  if (current) {
    current.reject(new QuitError(message));
    workspaceStore.getState().pushMessage("Quit", "hint");
  }
}

export function minibufferHistoryAccess(direction: "previous" | "next") {
  const state = workspaceStore.getState();
  const key = state.minibuffer.historyKey;
  if (!key) return;
  const entries = preferenceStore.getState().minibufferHistory[key] ?? [];
  if (entries.length === 0) return;

  if (direction === "previous") {
    if (historyIndex === -1) historyDraft = state.minibuffer.input;
    const next = Math.min(entries.length - 1, historyIndex + 1);
    historyIndex = next;
    setInput(entries[next], false);
    return;
  }

  if (historyIndex <= 0) {
    historyIndex = -1;
    setInput(historyDraft, false);
    return;
  }
  const next = historyIndex - 1;
  historyIndex = next;
  setInput(entries[next], false);
}
