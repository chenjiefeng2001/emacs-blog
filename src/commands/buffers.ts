import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  ensureBufferList,
  ensureFileBuffer,
  getCurrentBuffer,
  killBuffer,
  listBuffers,
  openPath,
  showBuffer,
  switchToBuffer,
} from "@/runtime/buffer/bufferManager";
import { openRandomPost } from "@/features/postService";
import { openRecentFiles } from "@/features/listingService";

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
      if (args[0]) switchToBuffer(args[0], true);
    },
  });

  registry.register({
    name: "kill-buffer",
    description: "Kill a buffer (the current buffer is offered first)",
    args: [{ name: "buffer", prompt: "Kill buffer: ", kind: "buffer" }],
    run(args) {
      killBuffer(args[0]);
    },
  });

  registry.register({
    name: "kill-this-buffer",
    description: "Kill the current buffer",
    run() {
      const buffer = getCurrentBuffer();
      if (buffer) killBuffer(buffer.id);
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
    async run() {
      const buffers = listBuffers();
      const candidate = buffers[0];
      if (candidate) {
        const state = workspaceStore.getState();
        state.pushMessage(
          `Use C-x 3 then C-x b to open ${candidate.name} beside this one.`,
          "hint",
        );
      }
    },
    hidden: true,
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
