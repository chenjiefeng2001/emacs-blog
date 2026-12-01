import { dirname, extensionOf, normalizeVfsPath, resolveVfsPath } from "@/shared/paths";
import type { DirectoryEntry, FileNode } from "@/shared/types";
import { generatedUrl } from "@/content/base";

/**
 * A read-only virtual filesystem over the build-generated content tree.
 *
 * The filesystem deliberately knows nothing about React, buffers or windows.
 * It can be constructed in a test from a plain FileNode tree.
 */
export class VirtualFilesystem {
  readonly root: FileNode;
  private readonly index = new Map<string, FileNode>();

  constructor(root: FileNode) {
    this.root = root;
    this.indexTree(root);
  }

  private indexTree(node: FileNode) {
    this.index.set(node.path, node);
    for (const child of node.children ?? []) this.indexTree(child);
  }

  getNode(path: string): FileNode | null {
    return this.index.get(normalizeVfsPath(path)) ?? null;
  }

  exists(path: string): boolean {
    return this.getNode(path) !== null;
  }

  isDirectory(path: string): boolean {
    return this.getNode(path)?.type === "directory";
  }

  listDirectory(path: string): FileNode[] {
    const node = this.getNode(path);
    if (!node || node.type !== "directory") return [];
    return node.children ?? [];
  }

  listEntries(path: string): DirectoryEntry[] {
    return this.listDirectory(path).map((node) => ({
      name: node.name,
      path: node.path,
      type: node.type,
      extension: node.extension,
      format: node.format,
      size: node.size,
      modified: node.modified,
    }));
  }

  findFiles(): string[] {
    const out: string[] = [];
    const walk = (node: FileNode) => {
      if (node.type === "file") out.push(node.path);
      for (const child of node.children ?? []) walk(child);
    };
    walk(this.root);
    return out.sort();
  }

  findDirectories(): string[] {
    const out: string[] = [];
    const walk = (node: FileNode) => {
      if (node.type === "directory") out.push(node.path);
      for (const child of node.children ?? []) walk(child);
    };
    walk(this.root);
    return out.sort();
  }

  parent(path: string): string {
    return dirname(path);
  }

  extension(path: string): string {
    return extensionOf(path);
  }

  resolve(base: string, relative: string): string {
    return resolveVfsPath(base, relative);
  }

  /** Fetch the raw Markdown source (generated at build time). */
  async readFile(path: string): Promise<string> {
    const normalized = normalizeVfsPath(path);
    const node = this.getNode(normalized);
    if (!node || node.type !== "file") {
      throw new Error(`Not a file: ${normalized}`);
    }
    const response = await fetch(generatedUrl(`source${normalized}`), { cache: "force-cache" });
    if (!response.ok) throw new Error(`Cannot read ${normalized} (HTTP ${response.status})`);
    return response.text();
  }
}

let currentFilesystem: VirtualFilesystem | null = null;

export function setVirtualFilesystem(filesystem: VirtualFilesystem | null) {
  currentFilesystem = filesystem;
}

export function hasVirtualFilesystem(): boolean {
  return currentFilesystem !== null;
}

export function getVirtualFilesystem(): VirtualFilesystem {
  if (!currentFilesystem) {
    throw new Error("Virtual filesystem is not initialized");
  }
  return currentFilesystem;
}
