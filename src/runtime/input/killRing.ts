/**
 * A tiny Emacs kill ring shared by the minibuffer and the eshell input line.
 * It deliberately keeps no OS clipboard state: `C-k`/`M-d`/`C-d` push here
 * and `C-y` yanks the most recent entry.
 */
const MAX_ENTRIES = 20;
const ring: string[] = [];

export function killText(text: string, append = false): void {
  if (!text) return;
  if (append && ring.length > 0) ring[0] = text + ring[0];
  else ring.unshift(text);
  if (ring.length > MAX_ENTRIES) ring.length = MAX_ENTRIES;
}

export function yankText(): string {
  return ring[0] ?? "";
}

export function clearKillRing(): void {
  ring.length = 0;
}
