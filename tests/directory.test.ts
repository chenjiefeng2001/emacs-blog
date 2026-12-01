import { describe, expect, it } from "vitest";
import type { DirectoryData, DirectoryEntry } from "@/shared/types";
import {
  entryKind,
  formatBytes,
  nextDirectorySort,
  visibleDirectoryEntries,
} from "@/features/directory";

const entries: DirectoryEntry[] = [
  { name: "b.md", path: "/b.md", type: "file", format: "markdown", size: 200, modified: 100 },
  { name: "a.org", path: "/a.org", type: "file", format: "org", size: 500, modified: 300 },
  { name: ".hidden", path: "/.hidden", type: "file", size: 10, modified: 400 },
  { name: "zdir", path: "/zdir", type: "directory" },
];

function data(overrides: Partial<DirectoryData> = {}): DirectoryData {
  return {
    path: "/",
    entries,
    filter: "",
    cursor: 0,
    sort: "name",
    showHidden: false,
    marks: [],
    ...overrides,
  };
}

describe("enhanced Dired data", () => {
  it("hides dotfiles by default", () => {
    const visible = visibleDirectoryEntries(data());
    expect(visible.map((entry) => entry.name)).not.toContain(".hidden");
    expect(visibleDirectoryEntries(data({ showHidden: true })).map((entry) => entry.name)).toContain(
      ".hidden",
    );
  });

  it("sorts directories first, then by name", () => {
    expect(visibleDirectoryEntries(data()).map((entry) => entry.name)).toEqual([
      "..",
      "zdir",
      "a.org",
      "b.md",
    ]);
  });

  it("sorts by date and size", () => {
    expect(
      visibleDirectoryEntries(data({ sort: "date" })).map((entry) => entry.name),
    ).toEqual(["..", "zdir", "a.org", "b.md"]);
    expect(
      visibleDirectoryEntries(data({ sort: "size" })).map((entry) => entry.name),
    ).toEqual(["..", "zdir", "a.org", "b.md"]);
  });

  it("filters by name and path", () => {
    expect(
      visibleDirectoryEntries(data({ filter: "b.m" })).map((entry) => entry.name),
    ).toEqual(["..", "b.md"]);
  });

  it("cycles sort modes", () => {
    expect(nextDirectorySort("name")).toBe("date");
    expect(nextDirectorySort("date")).toBe("size");
    expect(nextDirectorySort("size")).toBe("name");
  });

  it("labels file kinds and sizes", () => {
    expect(entryKind(entries[0])).toBe("MD");
    expect(entryKind(entries[1])).toBe("ORG");
    expect(entryKind(entries[3])).toBe("DIR");
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(2048)).toBe("2.0 KiB");
    expect(formatBytes(undefined)).toBe("—");
  });
});
