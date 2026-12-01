import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import {
  ensureBufferList,
  ensurePathBuffer,
  getCurrentBuffer,
  openPath,
  patchDirectory,
  showBuffer,
} from "@/runtime/buffer/bufferManager";
import { splitActiveWindow } from "@/runtime/window/windowManager";
import { workspaceStore } from "@/stores/workspaceStore";
import {
  nextDirectorySort,
  selectedDirectoryEntry,
} from "@/features/directory";

function currentDirectory() {
  const buffer = getCurrentBuffer();
  return buffer?.directory ? buffer : null;
}

async function copyText(text: string, success: string) {
  try {
    await navigator.clipboard.writeText(text);
    workspaceStore.getState().pushMessage(success, "success");
  } catch {
    workspaceStore.getState().pushMessage(`Clipboard unavailable: ${text}`, "info");
  }
}

export function registerDiredCommands(registry: CommandRegistry): void {
  registry.register({
    name: "cycle-directory-sort",
    description: "Cycle directory sorting: name → date → size",
    run() {
      const buffer = currentDirectory();
      if (!buffer?.directory) return;
      const sort = nextDirectorySort(buffer.directory.sort);
      patchDirectory(buffer.id, { sort, cursor: 0 });
      workspaceStore.getState().pushMessage(`Directory sort: ${sort}`, "info");
    },
  });

  registry.register({
    name: "toggle-directory-hidden",
    description: "Show or hide dotfiles in Dired",
    run() {
      const buffer = currentDirectory();
      if (!buffer?.directory) return;
      const showHidden = !buffer.directory.showHidden;
      patchDirectory(buffer.id, { showHidden, cursor: 0 });
      workspaceStore
        .getState()
        .pushMessage(showHidden ? "Showing hidden files" : "Hiding dotfiles", "info");
    },
  });

  registry.register({
    name: "mark-entry",
    description: "Mark or unmark the selected directory entry",
    run() {
      const buffer = currentDirectory();
      if (!buffer?.directory) return;
      const entry = selectedDirectoryEntry(buffer.directory);
      if (!entry) return;
      const marks = buffer.directory.marks.includes(entry.path)
        ? buffer.directory.marks.filter((mark) => mark !== entry.path)
        : [...buffer.directory.marks, entry.path];
      patchDirectory(buffer.id, { marks });
      workspaceStore
        .getState()
        .pushMessage(
          `${marks.includes(entry.path) ? "Marked" : "Unmarked"} ${entry.name}`,
          "info",
        );
    },
  });

  registry.register({
    name: "unmark-all",
    description: "Unmark every directory entry",
    run() {
      const buffer = currentDirectory();
      if (!buffer?.directory) return;
      patchDirectory(buffer.id, { marks: [] });
      workspaceStore.getState().pushMessage("All marks cleared", "info");
    },
  });

  registry.register({
    name: "copy-path",
    description: "Copy the selected path",
    run() {
      const buffer = currentDirectory();
      if (!buffer?.directory) return;
      const entry = selectedDirectoryEntry(buffer.directory);
      if (entry) void copyText(entry.path, `Copied ${entry.path}`);
    },
  });

  registry.register({
    name: "dired-copy-marked",
    description: "Copy all marked paths, one per line",
    run() {
      const buffer = currentDirectory();
      if (!buffer?.directory) return;
      if (buffer.directory.marks.length === 0) {
        workspaceStore.getState().pushMessage("No marked entries", "hint");
        return;
      }
      void copyText(
        buffer.directory.marks.join("\n"),
        `Copied ${buffer.directory.marks.length} marked path(s)`,
      );
    },
  });

  registry.register({
    name: "dired-open-marked",
    description: "Open all marked entries as buffers",
    run() {
      const buffer = currentDirectory();
      if (!buffer?.directory) return;
      if (buffer.directory.marks.length === 0) {
        workspaceStore.getState().pushMessage("No marked entries", "hint");
        return;
      }
      let opened = 0;
      for (const path of buffer.directory.marks) {
        if (ensurePathBuffer(path)) opened += 1;
      }
      const listId = ensureBufferList();
      showBuffer(listId);
      workspaceStore
        .getState()
        .pushMessage(`Opened ${opened} marked entry/entries as buffers`, "success");
    },
  });

  registry.register({
    name: "dired-open-other-window",
    description: "Open the selected entry in a new window",
    run() {
      const buffer = currentDirectory();
      if (!buffer?.directory) return;
      const entry = selectedDirectoryEntry(buffer.directory);
      if (!entry) return;
      splitActiveWindow("row");
      openPath(entry.path);
    },
  });
}
