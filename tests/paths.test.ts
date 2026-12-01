import { describe, expect, it } from "vitest";
import {
  dirname,
  encodeRoute,
  normalizeVfsPath,
  resolveVfsPath,
  routeFromContentPath,
} from "@/shared/paths";

describe("path utilities", () => {
  it("normalises tilde, dot segments and trailing slashes", () => {
    expect(normalizeVfsPath("~/blog/2026/")).toBe("/blog/2026");
    expect(normalizeVfsPath("/blog/./2026/../2025/hello.md")).toBe("/blog/2025/hello.md");
    expect(normalizeVfsPath("~")).toBe("/");
    expect(normalizeVfsPath("")).toBe("/");
  });

  it("resolves relative paths against files and directories", () => {
    expect(resolveVfsPath("/blog/2026/hello.md", "../2025/old-post.md")).toBe(
      "/blog/2025/old-post.md",
    );
    expect(resolveVfsPath("/blog", "2026/hello.md")).toBe("/blog/2026/hello.md");
    expect(resolveVfsPath("/blog/2026/hello.md", "/about/profile.md")).toBe(
      "/about/profile.md",
    );
    expect(resolveVfsPath("/blog/2026/hello.md", "./image.png")).toBe(
      "/blog/2026/image.png",
    );
  });

  it("maps content paths to routes", () => {
    expect(routeFromContentPath("/blog/2026/hello.md")).toBe("/blog/2026/hello");
    expect(routeFromContentPath("/notes/org/garden.org")).toBe("/notes/org/garden");
    expect(routeFromContentPath("/blog/2026/hello.mdx")).toBe("/blog/2026/hello");
    expect(routeFromContentPath("/README.md")).toBe("/readme");
    expect(routeFromContentPath("/projects/project-a/index.md")).toBe("/projects/project-a");
    expect(routeFromContentPath("/projects/project-a/README.md")).toBe("/projects/project-a");
  });

  it("derives directories and encodes routes", () => {
    expect(dirname("/blog/2026/hello.md")).toBe("/blog/2026");
    expect(dirname("/hello.md")).toBe("/");
    expect(encodeRoute("/notes/线性代数")).toBe("/notes/%E7%BA%BF%E6%80%A7%E4%BB%A3%E6%95%B0");
  });
});
