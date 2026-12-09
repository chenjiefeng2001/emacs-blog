import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FileNode } from "@/shared/types";
import {
  VirtualFilesystem,
  getVirtualFilesystem,
  setVirtualFilesystem,
} from "@/runtime/filesystem/filesystem";
import {
  executePipeline,
  shellCommandNames,
  shellCompletion,
  splitPipeline,
  tokenizeStage,
} from "@/runtime/shell/shellCommands";
import { shellCwdLabel } from "@/runtime/shell/eshell";

const tree: FileNode = {
  name: "root",
  path: "/",
  type: "directory",
  children: [
    {
      name: "blog",
      path: "/blog",
      type: "directory",
      children: [
        { name: "hello.md", path: "/blog/hello.md", type: "file", extension: "md", format: "markdown", size: 120 },
        { name: "notes.org", path: "/blog/notes.org", type: "file", extension: "org", size: 80 },
      ],
    },
    {
      name: "notes",
      path: "/notes",
      type: "directory",
      children: [
        { name: "scratch.md", path: "/notes/scratch.md", type: "file", extension: "md", format: "markdown", size: 42 },
      ],
    },
  ],
};

beforeEach(() => {
  setVirtualFilesystem(new VirtualFilesystem(tree));
});

describe("shell parsing", () => {
  it("splits pipelines on unquoted pipes only", () => {
    expect(splitPipeline("ls | grep md")).toEqual(["ls", "grep md"]);
    expect(splitPipeline("grep 'a|b' /blog")).toEqual(["grep a|b /blog"]);
    expect(splitPipeline("cat x | head -n 2 | wc -l")).toEqual([
      "cat x",
      "head -n 2",
      "wc -l",
    ]);
  });

  it("tokenises quotes and backslash escapes", () => {
    expect(tokenizeStage("grep 'hello world' /blog")).toEqual([
      "grep",
      "hello world",
      "/blog",
    ]);
    expect(tokenizeStage("echo a\\ b")).toEqual(["echo", "a b"]);
    expect(tokenizeStage('cat "a b.md"')).toEqual(["cat", "a b.md"]);
  });

  it("formats cwd labels with ~", () => {
    expect(shellCwdLabel("/")).toBe("~");
    expect(shellCwdLabel("/blog")).toBe("~/blog");
  });
});

describe("shell completion", () => {
  it("completes built-in and Emacs command names", () => {
    expect(shellCommandNames()).toContain("emacs-version");
    expect(shellCommandNames()).toContain("list-buffers");
    expect(shellCommandNames()).not.toContain("neofetch");
    const result = shellCompletion("emacs-v", "/");
    expect(result.candidates).toContain("emacs-version");
  });

  it("completes VFS paths relative to cwd", () => {
    const result = shellCompletion("cat hel", "/blog");
    expect(result.candidates).toContain("cat hello.md");
  });

  it("adds a trailing slash for directories", () => {
    const result = shellCompletion("cd no", "/");
    expect(result.candidates).toContain("cd notes/");
  });
});

describe("shell pipelines", () => {
  it("runs ls and pipes into grep", async () => {
    const outcome = await executePipeline(["ls /blog", "grep md"], "/");
    expect(outcome.stdout.join("\n")).toContain("hello.md");
    expect(outcome.stdout.join("\n")).not.toContain("notes.org");
  });

  it("changes cwd with cd and prints pwd", async () => {
    const cd = await executePipeline(["cd /blog"], "/");
    expect(cd.cwd).toBe("/blog");
    const pwd = await executePipeline(["pwd"], cd.cwd);
    expect(pwd.stdout[0]).toBe("/blog");
  });

  it("reports unknown commands", async () => {
    const outcome = await executePipeline(["definitely-not-a-command"], "/");
    expect(outcome.stdout[0]).toContain("command not found");
  });

  it("clears the transcript", async () => {
    const outcome = await executePipeline(["clear"], "/");
    expect(outcome.clear).toBe(true);
    expect(outcome.lines).toHaveLength(0);
  });

  it("reports unreadable files in grep instead of skipping them", async () => {
    const filesystem = getVirtualFilesystem();
    const readFile = vi
      .spyOn(filesystem, "readFile")
      .mockRejectedValue(new Error("permission denied"));
    try {
      const outcome = await executePipeline(["grep todo /blog"], "/");
      const text = outcome.stdout.join("\n");
      expect(text).toContain("grep: cannot read");
      expect(text).toContain("permission denied");
    } finally {
      readFile.mockRestore();
    }
  });
});
