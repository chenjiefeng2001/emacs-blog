import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { getCurrentBuffer } from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { publicAssetUrl } from "@/content/base";

export type ImageZoomAction = "in" | "out" | "reset";
export type CodeWrapAction = "toggle";

export function requestImageZoom(action: ImageZoomAction): void {
  window.dispatchEvent(
    new CustomEvent("emacs-blog:image-zoom", { detail: action }),
  );
}

export function requestCodeWrap(): void {
  window.dispatchEvent(new CustomEvent("emacs-blog:code-wrap"));
}

export function registerMediaCommands(registry: CommandRegistry): void {
  registry.register({
    name: "open-asset-external",
    description: "Open the current PDF, image or code attachment in a new tab",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.path || !["pdf", "image", "code"].includes(buffer.type)) {
        workspaceStore.getState().pushMessage("No attachment at point", "hint");
        return;
      }
      window.open(publicAssetUrl(buffer.path), "_blank", "noopener,noreferrer");
    },
  });

  registry.register({
    name: "image-zoom-in",
    description: "Zoom the image in",
    run() {
      requestImageZoom("in");
    },
  });

  registry.register({
    name: "image-zoom-out",
    description: "Zoom the image out",
    run() {
      requestImageZoom("out");
    },
  });

  registry.register({
    name: "image-zoom-reset",
    description: "Reset the image zoom",
    run() {
      requestImageZoom("reset");
    },
  });

  registry.register({
    name: "toggle-code-wrap",
    description: "Toggle soft wrapping in the code viewer",
    run() {
      requestCodeWrap();
    },
  });

  registry.register({
    name: "copy-code",
    description: "Copy the whole code attachment",
    async run() {
      const code = document.querySelector<HTMLElement>(
        ".window-pane.is-focused .code-view pre",
      )?.textContent;
      if (!code) {
        workspaceStore.getState().pushMessage("No code to copy", "hint");
        return;
      }
      try {
        await navigator.clipboard.writeText(code);
        workspaceStore.getState().pushMessage("Code copied", "success");
      } catch {
        workspaceStore.getState().pushMessage("Clipboard unavailable", "error");
      }
    },
  });
}
