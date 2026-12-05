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

/** Dired commands invoked outside Dired must say so, not silently no-op. */
function requireDirectory() {
  const buffer = currentDirectory();
  if (!buffer?.directory) {
    workspaceStore.getState().pushMessage("Not in Dired", "hint");
    return null;
  }
  return buffer;
}


async function copyText(text: string, success: string) {
  try {
    await navigator.clipboard.writeText(text);
    workspaceStore.getState().pushMessage(success, "success");
  } catch {
    workspaceStore
      .getState()
      .pushMessage(`Clipboard unavailable; copy manually: ${text}`, "error");
  }
}

export function registerDiredCommands(registry: CommandRegistry): void {
  registry.register({
    name: "cycle-directory-sort",
    description: "Cycle directory sorting: name → date → size",
    run() {
      const buffer = requireDirectory();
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
      const buffer = requireDirectory();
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
      const buffer = requireDirectory();
      if (!buffer?.directory) return;
      const entry = selectedDirectoryEntry(buffer.directory);
      if (!entry) {
        workspaceStore.getState().pushMessage("No entry at point", "hint");
        return;
      }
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
      const buffer = requireDirectory();
      if (!buffer?.directory) return;
      patchDirectory(buffer.id, { marks: [] });
      workspaceStore.getState().pushMessage("All marks cleared", "info");
    },
  });

  registry.register({
    name: "copy-path",
    description: "Copy the selected path",
    run() {
      const buffer = requireDirectory();
      if (!buffer?.directory) return;
      const entry = selectedDirectoryEntry(buffer.directory);
      if (!entry) {
        workspaceStore.getState().pushMessage("No entry at point", "hint");
        return;
      }
      void copyText(entry.path, `Copied ${entry.path}`);
    },
  });

  registry.register({
    name: "dired-copy-marked",
    description: "Copy all marked paths, one per line",
    run() {
      const buffer = requireDirectory();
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
      const buffer = requireDirectory();
      if (!buffer?.directory) return;
      if (buffer.directory.marks.length === 0) {
        workspaceStore.getState().pushMessage("No marked entries", "hint");
        return;
      }
      let opened = 0;
      const failed: string[] = [];
      for (const path of buffer.directory.marks) {
        if (ensurePathBuffer(path)) opened += 1;
        else failed.push(path);
      }
      const listId = ensureBufferList();
      showBuffer(listId);
      workspaceStore
        .getState()
        .pushMessage(
          failed.length > 0
            ? `Opened ${opened} buffer(s); could not open: ${failed.join(", ")}`
            : `Opened ${opened} marked entry/entries as buffers`,
          failed.length > 0 ? "error" : "success",
        );
    },
  });

  registry.register({
    name: "dired-open-other-window",
    description: "Open the selected entry in a new window",
    run() {
      const buffer = requireDirectory();
      if (!buffer?.directory) return;
      const entry = selectedDirectoryEntry(buffer.directory);
      if (!entry) {
        workspaceStore.getState().pushMessage("No entry at point", "hint");
        return;
      }
      splitActiveWindow("row");
      openPath(entry.path);
    },
  });
}
