import { describe, expect, it } from "vitest";
import {
  SEARCH_OPTIONS,
  isCjkChar,
  makeSnippet,
  splitWords,
  tokenize,
} from "@/shared/tokenizer";

describe("CJK-aware tokenizer", () => {
  it("tokenizes ASCII text into lowercase terms", () => {
    expect(tokenize("Hello, World!")).toEqual(["hello", "world"]);
    expect(tokenize("operating-system")).toEqual(["operating", "system"]);
  });

  it("expands CJK runs into unigrams and bigrams", () => {
    const tokens = tokenize("操作系统");
    expect(tokens).toContain("操作");
    expect(tokens).toContain("作系");
    expect(tokens).toContain("系统");
    expect(tokens).toContain("操");
    expect(tokens).toContain("统");
  });

  it("handles mixed Chinese and English", () => {
    const tokens = tokenize("Emacs 与 Linux 内核");
    expect(tokens).toContain("emacs");
    expect(tokens).toContain("linux");
    expect(tokens).toContain("内核");
    expect(tokens).toContain("与");
  });

  it("detects CJK characters", () => {
    expect(isCjkChar("调")).toBe(true);
    expect(isCjkChar("あ")).toBe(true);
    expect(isCjkChar("a")).toBe(false);
  });

  it("keeps build and runtime search options aligned", () => {
    expect(SEARCH_OPTIONS.tokenize).toBe(tokenize);
    expect(SEARCH_OPTIONS.fields).toContain("text");
    expect(SEARCH_OPTIONS.storeFields).toContain("route");
  });

  it("builds snippets around a match", () => {
    const text =
      "The Completely Fair Scheduler tracks virtual runtime per task in a red-black tree.";
    const snippet = makeSnippet(text, "scheduler");
    expect(snippet).toContain("Scheduler");
  });

  it("splits words for lightweight matching", () => {
    expect(splitWords("Hello, 世界")).toEqual(["hello", "世界"]);
  });
});
