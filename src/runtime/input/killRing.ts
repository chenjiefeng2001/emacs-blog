/**
 * A tiny Emacs kill ring shared by the minibuffer and the eshell input line.
 * It deliberately keeps no OS clipboard state: kill commands (`C-k`, `M-d`,
 * `M-DEL`, `C-w` on a region) push here and `C-y`/`M-y` yank from it.
 * Plain deletion (`C-d`, Backspace) never enters the ring, as in Emacs.
 */
const MAX_ENTRIES = 20;
const ring: string[] = [];

export type KillMode = "new" | "append" | "prepend";

/**
 * Enter text into the ring. Consecutive kills merge into the newest entry:
 * forward kills append to it, backward kills prepend to it — the Emacs
 * `last-command` kill-appending rule.
 */
export function killText(text: string, mode: KillMode = "new"): void {
  if (!text) return;
  if (mode === "append" && ring.length > 0) {
    ring[0] += text;
  } else if (mode === "prepend" && ring.length > 0) {
    ring[0] = text + ring[0];
  } else {
    ring.unshift(text);
  }
  if (ring.length > MAX_ENTRIES) ring.length = MAX_ENTRIES;
}

export function yankText(): string {
  return ring[0] ?? "";
}

/** All ring entries, newest first (for `M-y` yank-pop cycling). */
export function killRingEntries(): string[] {
  return [...ring];
}

export function clearKillRing(): void {
  ring.length = 0;
}
