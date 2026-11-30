import type { DirectoryData, DirectoryEntry } from "@/shared/types";

export function filterDirectoryEntries(
  entries: DirectoryEntry[],
  filter: string,
): DirectoryEntry[] {
  const needle = filter.trim().toLowerCase();
  if (!needle) return entries;
  return entries.filter(
    (entry) =>
      entry.name.toLowerCase().includes(needle) ||
      entry.path.toLowerCase().includes(needle),
  );
}

export function filteredEntries(data: DirectoryData): DirectoryEntry[] {
  return filterDirectoryEntries(data.entries, data.filter);
}

export function selectedDirectoryEntry(data: DirectoryData): DirectoryEntry | undefined {
  return filteredEntries(data)[data.cursor];
}
