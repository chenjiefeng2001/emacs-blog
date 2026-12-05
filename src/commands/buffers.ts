import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  ensureBufferList,
  ensureFileBuffer,
  ensurePathBuffer,
  getCurrentBuffer,
  killBuffer,
  listBuffers,
  openPath,
  recordVisit,
  showBuffer,
  switchToBuffer,
} from "@/runtime/buffer/bufferManager";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { openRandomPost } from "@/features/postService";
import { openRecentFiles } from "@/features/listingService";
import { splitActiveWindow } from "@/runtime/window/windowManager";

export function registerBufferCommands(registry: CommandRegistry): void {
  registry.register({
    name: "find-file",
    description: "Open a file or directory from the virtual filesystem",
    args: [{ name: "path", prompt: "Find file: ", kind: "file" }],
    run(args) {
      const path = args[0] ?? "/";
      openPath(path);
    },
  });

  registry.register({
    name: "list-directory",
    description: "Open a directory listing (Dired-like)",
    args: [{ name: "path", prompt: "List directory: ", kind: "directory" }],
    run(args) {
      openPath(args[0] ?? "/");
    },
  });

  registry.register({
    name: "switch-to-buffer",
    description: "Switch the current window to another buffer",
    args: [{ name: "buffer", prompt: "Switch to buffer: ", kind: "buffer" }],
    run(args) {
      if (!args[0]) {
        workspaceStore.getState().pushMessage("No buffer chosen", "hint");
        return;
      }
      switchToBuffer(args[0], true);
    },
  });

  registry.register({
    name: "kill-buffer",
    description: "Kill a buffer (the current buffer is offered first)",
    args: [{ name: "buffer", prompt: "Kill buffer: ", kind: "buffer" }],
    run(args) {
      if (!args[0]) {
        workspaceStore.getState().pushMessage("No buffer chosen", "hint");
        return;
      }
      killBuffer(args[0]);
    },
  });

  registry.register({
    name: "kill-this-buffer",
    description: "Kill the current buffer",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer) {
        workspaceStore.getState().pushMessage("No buffer at point", "hint");
        return;
      }
      killBuffer(buffer.id);
    },
  });

  registry.register({
    name: "list-buffers",
    description: "Display all open buffers",
    run() {
      const id = ensureBufferList();
      showBuffer(id);
    },
  });

  registry.register({
    name: "open-random-post",
    description: "Open a random published article",
    run() {
      void openRandomPost();
    },
  });

  registry.register({
    name: "recent-files",
    description: "Browse recently opened articles",
    run() {
      openRecentFiles();
    },
  });

  registry.register({
    name: "clear-history",
    description: "Clear the reading history",
    run() {
      preferenceStore.getState().clearHistory();
      workspaceStore.getState().pushMessage("Reading history cleared", "success");
    },
  });

  registry.register({
    name: "open-file-in-new-window",
    description: "Open a file in a new window (split right)",
    args: [{ name: "path", prompt: "Open file in new window: ", kind: "file" }],
    run(args) {
      const path = args[0];
      if (!path) {
        workspaceStore.getState().pushMessage("No file chosen", "hint");
        return;
      }
      // Validate before splitting: a failed open must not leave a stray
      // half-empty window behind.
      const node = getVirtualFilesystem().getNode(path);
      if (!node) {
        workspaceStore.getState().pushMessage(`File not found: ${path}`, "error");
        return;
      }
      const messagesBefore = workspaceStore.getState().messages.length;
      const id = ensurePathBuffer(node.path);
      if (!id) {
        // ensure* already explained document failures (e.g. no published
        // article); only add our own message when it stayed silent.
        if (workspaceStore.getState().messages.length === messagesBefore) {
          workspaceStore
            .getState()
            .pushMessage(`Unsupported file type: ${node.path}`, "error");
        }
        return;
      }
      splitActiveWindow("row");
      showBuffer(id);
      const buffer = workspaceStore.getState().buffers[id];
      if (buffer && (buffer.type === "markdown" || buffer.type === "org")) {
        recordVisit(buffer);
      }
    },
  });
}

/** Utility used by the dashboard and tests. */
export function recentBufferIds(): string[] {
  return listBuffers().map((buffer) => buffer.id);
}

export function ensureAndShowFile(path: string): string | null {
  const id = ensureFileBuffer(path);
  if (id) showBuffer(id);
  return id;
}
