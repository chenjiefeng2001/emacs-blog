import { beforeEach, describe, expect, it } from "vitest";
import type { FileNode, PostMeta } from "@/shared/types";
import { VirtualFilesystem, setVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import {
  bufferIdFor,
  ensureDirectoryBuffer,
  ensureFileBuffer,
  getCurrentBuffer,
  killBuffer,
  listBuffers,
  showBuffer,
} from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";

const tree: FileNode = {
  name: "/",
  path: "/",
  type: "directory",
  children: [
    {
      name: "blog",
      path: "/blog",
      type: "directory",
      children: [
        { name: "a.md", path: "/blog/a.md", type: "file", extension: "md" },
        { name: "b.md", path: "/blog/b.md", type: "file", extension: "md" },
      ],
    },
  ],
};

function post(path: string, route: string, title: string): PostMeta {
  return {
    id: route.slice(1),
    title,
    path,
    route,
    date: "2026-01-01",
    description: "",
    tags: [],
    category: "blog",
    readingTime: 1,
    wordCount: 100,
  };
}

const posts: PostMeta[] = [
  post("/blog/a.md", "/blog/a", "Article A"),
  post("/blog/b.md", "/blog/b", "Article B"),
];

beforeEach(() => {
  workspaceStore.setState({
    buffers: {},
    windows: { kind: "leaf", id: "win-1", bufferId: "", viewStates: {} },
    focusedWindowId: "win-1",
  });
  workspaceStore.getState().setContent(tree, posts, null);
  setVirtualFilesystem(new VirtualFilesystem(tree));
});

describe("buffer manager", () => {
  it("derives stable ids from keys", () => {
    expect(bufferIdFor("file:/blog/a.md")).toBe(bufferIdFor("file:/blog/a.md"));
    expect(bufferIdFor("file:/blog/a.md")).not.toBe(bufferIdFor("file:/blog/b.md"));
  });

  it("de-duplicates file buffers by path", () => {
    const first = ensureFileBuffer("/blog/a.md");
    const second = ensureFileBuffer("/blog/a.md");
    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(listBuffers()).toHaveLength(1);
  });

  it("refuses files without compiled posts", () => {
    expect(ensureFileBuffer("/missing.md")).toBeNull();
    expect(ensureFileBuffer("/blog")).toBeNull();
  });

  it("opens a buffer in the focused window", () => {
    const id = ensureFileBuffer("/blog/a.md");
    expect(id).toBeTruthy();
    showBuffer(id!);
    expect(getCurrentBuffer()?.path).toBe("/blog/a.md");
  });

  it("creates directory buffers with entries", () => {
    const id = ensureDirectoryBuffer("/blog");
    expect(id).toBeTruthy();
    const buffer = workspaceStore.getState().buffers[id!];
    expect(buffer.type).toBe("directory");
    expect(buffer.directory?.entries.map((entry) => entry.name)).toEqual(["a.md", "b.md"]);
  });

  it("switches to another buffer when the current buffer is killed", () => {
    const fileId = ensureFileBuffer("/blog/a.md")!;
    const dirId = ensureDirectoryBuffer("/blog")!;
    showBuffer(dirId);
    showBuffer(fileId);
    expect(getCurrentBuffer()?.id).toBe(fileId);

    killBuffer(fileId);

    expect(workspaceStore.getState().buffers[fileId]).toBeUndefined();
    expect(getCurrentBuffer()?.id).toBe(dirId);
  });

  it("keeps at least one buffer alive", () => {
    const id = ensureFileBuffer("/blog/a.md")!;
    showBuffer(id);
    killBuffer(id);
    expect(listBuffers().length).toBeGreaterThan(0);
  });
});
