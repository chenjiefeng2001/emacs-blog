export interface KeyBinding {
  /** Canonical sequence, e.g. "C-x C-f", "M-x", "RET". */
  sequence: string;
  command: string;
  description: string;
}

export interface KeyEventLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  /** DOM event target, used to keep typing isolated from buffer/mode bindings. */
  target?: EventTarget | null;
}

export type DispatchResult = "handled" | "ignored";
