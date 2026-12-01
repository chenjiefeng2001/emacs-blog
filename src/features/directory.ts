import type { DirectoryData, DirectoryEntry, DirectorySort } from "@/shared/types";

export function nextDirectorySort(sort: DirectorySort): DirectorySort {
  if (sort === "name") return "date";
  if (sort === "date") return "size";
  return "name";
}

function compareEntries(a: DirectoryEntry, b: DirectoryEntry, sort: DirectorySort): number {
  if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
  if (sort === "date") {
    return (b.modified ?? 0) - (a.modified ?? 0) || a.name.localeCompare(b.name);
  }
  if (sort === "size") {
    return (b.size ?? 0) - (a.size ?? 0) || a.name.localeCompare(b.name);
  }
  return a.name.localeCompare(b.name);
}

export function visibleDirectoryEntries(data: DirectoryData): DirectoryEntry[] {
  const needle = data.filter.trim().toLowerCase();
  const parentPath =
    data.path === "/" ? "/" : data.path.replace(/\/[^/]+$/, "") || "/";
  const parent: DirectoryEntry = {
    name: "..",
    path: parentPath,
    type: "directory",
    size: 0,
    modified: 0,
  };
  const entries = data.entries
    .filter((entry) => data.showHidden || !entry.name.startsWith("."))
    .filter(
      (entry) =>
        !needle ||
        entry.name.toLowerCase().includes(needle) ||
        entry.path.toLowerCase().includes(needle),
    )
    .sort((a, b) => compareEntries(a, b, data.sort));
  return [parent, ...entries];
}

/** Backwards-compatible alias used by commands and views. */
export function filteredEntries(data: DirectoryData): DirectoryEntry[] {
  return visibleDirectoryEntries(data);
}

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

export function selectedDirectoryEntry(data: DirectoryData): DirectoryEntry | undefined {
  return visibleDirectoryEntries(data)[data.cursor];
}

export function formatBytes(size: number | undefined): string {
  if (!size || size <= 0) return "—";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KiB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MiB`;
}

export function formatModified(modified: number | undefined): string {
  if (!modified) return "—";
  const date = new Date(modified);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function entryKind(entry: DirectoryEntry): string {
  if (entry.type === "directory") return "DIR";
  if (entry.format === "org") return "ORG";
  if (entry.format === "markdown") return "MD";
  const extension = (entry.extension ?? "").toUpperCase();
  return extension || "FILE";
}

export function isDocumentEntry(entry: DirectoryEntry): boolean {
  return entry.format === "markdown" || entry.format === "org";
}
