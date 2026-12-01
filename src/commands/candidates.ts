import { dirname, extensionOf, normalizeVfsPath } from "@/shared/paths";
import type { Candidate } from "@/shared/types";
import { classifyAssetExtension } from "@/shared/files";
import { findLeaf } from "@/runtime/window/windowManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import { hasVirtualFilesystem, getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { commandRegistry } from "@/runtime/command/commandRegistry";
import type { CandidateProvider } from "@/runtime/command/commandRegistry";
import { allBindingsForMode } from "@/runtime/keymap/keymapManager";
import { listBuffers } from "@/runtime/buffer/bufferManager";
import { categoryCounts, tagCounts } from "@/content/selectors";

function currentMode(): string {
  const state = workspaceStore.getState();
  const leaf = findLeaf(state.windows, state.focusedWindowId);
  return (leaf ? state.buffers[leaf.bufferId]?.mode : undefined) ?? "dashboard";
}

export const candidateProvider: CandidateProvider = (kind) => {
  switch (kind) {
    case "file": {
      if (!hasVirtualFilesystem()) return [];
      const filesystem = getVirtualFilesystem();
      const files = filesystem.findFiles().map((path) => {
        const node = filesystem.getNode(path);
        const classification = classifyAssetExtension(extensionOf(path));
        return {
          value: path,
          label: path,
          description:
            node?.format ??
            classification?.kind ??
            (classification?.language ? `code · ${classification.language}` : "file"),
          group: "Files",
        };
      });
      const directories = filesystem.findDirectories().map((path) => ({
        value: path,
        label: path === "/" ? "~/" : `${path}/`,
        description: "directory",
        group: "Directories",
      }));
      return [...directories, ...files];
    }
    case "directory": {
      if (!hasVirtualFilesystem()) return [];
      return getVirtualFilesystem()
        .findDirectories()
        .map((path) => ({
          value: path,
          label: path === "/" ? "~/" : `${path}/`,
          description: "directory",
        }));
    }
    case "buffer":
      return listBuffers().map((buffer) => ({
        value: buffer.id,
        label: buffer.name,
        description: `${buffer.type}${buffer.path ? ` · ${buffer.path}` : ""}`,
      }));
    case "tag":
      return tagCounts(workspaceStore.getState().posts).map(([tag, count]) => ({
        value: tag,
        label: tag,
        description: `${count} article(s)`,
      }));
    case "category":
      return categoryCounts(workspaceStore.getState().posts).map(([category, count]) => ({
        value: category,
        label: category,
        description: `${count} article(s)`,
      }));
    case "bookmark":
      return preferenceStore.getState().bookmarks.map((bookmark) => ({
        value: bookmark.path,
        label: bookmark.name,
        description: bookmark.path,
      }));
    case "command":
      return commandRegistry.list().map((command) => ({
        value: command.name,
        label: command.name,
        description: command.description,
      }));
    case "key":
      return allBindingsForMode(currentMode()).map((binding) => ({
        value: binding.sequence,
        label: binding.sequence,
        description: `${binding.command} — ${binding.description}`,
      }));
    case "text":
    default:
      return [];
  }
};

export function fileCandidatesUnder(path: string): Candidate[] {
  if (!hasVirtualFilesystem()) return [];
  const filesystem = getVirtualFilesystem();
  const directory = filesystem.isDirectory(path) ? path : dirname(normalizeVfsPath(path));
  return filesystem.listEntries(directory).map((entry) => ({
    value: entry.path,
    label: entry.path,
    description: entry.type,
  }));
}
