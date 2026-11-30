import { useEffect } from "react";
import { dispatchKey } from "@/runtime/keymap/keymapManager";

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

/**
 * One global keydown listener. Text fields keep normal typing; IME
 * composition never triggers commands. The runtime decides what a key means
 * from the focused window's mode and any pending prefix.
 */
export function useGlobalKeymap(): void {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.isComposing || event.keyCode === 229) return;
      if (isEditable(event.target)) return;
      // Menus own Escape and their own focus handling.
      if (document.querySelector(".menu-dropdown")) return;

      const result = dispatchKey(event);
      if (result === "handled") event.preventDefault();
    };

    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, []);
}
