import { describe, expect, it } from "vitest";
import {
  filterDescription,
  hasFilters,
  matchPostFilters,
  parseSearchQuery,
} from "@/features/searchQuery";
import type { PostMeta } from "@/shared/types";

function post(overrides: Partial<PostMeta> = {}): PostMeta {
  return {
    id: "notes/org/garden",
    title: "Garden Tasks",
    path: "/notes/org/garden.org",
    route: "/notes/org/garden",
    date: "2026-11-15",
    description: "",
    tags: ["org", "garden"],
    category: "notes",
    readingTime: 1,
    wordCount: 100,
    format: "org",
    openTodoCount: 4,
    ...overrides,
  };
}

describe("global search query parser", () => {
  it("extracts metadata filters and free text", () => {
    const parsed = parseSearchQuery("kernel tag:linux category:notes type:org");
    expect(parsed.text).toBe("kernel");
    expect(parsed.filters).toEqual({
      tag: "linux",
      category: "notes",
      format: "org",
    });
  });

  it("supports is:todo and quoted text", () => {
    const parsed = parseSearchQuery('is:todo "process scheduling"');
    expect(parsed.text).toBe("process scheduling");
    expect(parsed.filters.hasOpenTodos).toBe(true);
    expect(hasFilters(parsed.filters)).toBe(true);
  });

  it("normalises markdown/md and org formats", () => {
    expect(parseSearchQuery("type:md").filters.format).toBe("markdown");
    expect(parseSearchQuery("format:org").filters.format).toBe("org");
    expect(parseSearchQuery("type:unknown").text).toBe("type:unknown");
  });

  it("matches posts by tag, category, format and TODO state", () => {
    expect(matchPostFilters(post(), { tag: "GARDEN" })).toBe(true);
    expect(matchPostFilters(post(), { tag: "linux" })).toBe(false);
    expect(matchPostFilters(post(), { category: "notes", format: "org" })).toBe(true);
    expect(matchPostFilters(post(), { hasOpenTodos: true })).toBe(true);
    expect(matchPostFilters(post({ openTodoCount: 0 }), { hasOpenTodos: true })).toBe(false);
  });

  it("describes filters for the UI", () => {
    expect(
      filterDescription({ tag: "linux", format: "org", hasOpenTodos: true }),
    ).toBe("tag:linux type:org is:todo");
  });
});
