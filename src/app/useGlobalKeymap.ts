import { useEffect } from "react";
import { dispatchKey } from "@/runtime/keymap/keymapManager";

/**
 * One global keydown listener. It runs in the capture phase so the global
 * layer (M-x, Esc x, C-x …, C-h …, C-g) wins even inside the eshell input;
 * `dispatchKey` then returns "ignored" for ordinary typing so the field keeps
 * its native behaviour and IME composition is never disturbed.
 */
export function useGlobalKeymap(): void {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.isComposing || event.keyCode === 229) return;
      // Menus own Escape and their own focus handling.
      if (document.querySelector(".menu-dropdown")) return;

      const result = dispatchKey(event);
      if (result === "handled") event.preventDefault();
    };

    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, []);
}
