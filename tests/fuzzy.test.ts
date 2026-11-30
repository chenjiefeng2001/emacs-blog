import { describe, expect, it } from "vitest";
import { filterCandidates, fuzzyScore } from "@/runtime/minibuffer/fuzzy";
import type { Candidate } from "@/shared/types";

const candidates: Candidate[] = [
  { value: "search-blog", label: "search-blog", description: "Full-text search" },
  { value: "switch-to-buffer", label: "switch-to-buffer", description: "Switch buffer" },
  { value: "split-window-below", label: "split-window-below", description: "Split below" },
  { value: "save-session", label: "save-session", description: "Save workspace" },
];

describe("fuzzy completion", () => {
  it("ranks direct substrings above subsequences", () => {
    expect(fuzzyScore("search", "search-blog")).toBeGreaterThan(
      fuzzyScore("search", "save-session"),
    );
    expect(fuzzyScore("zzz", "search-blog")).toBe(-1);
  });

  it("filters and ranks command candidates", () => {
    const filtered = filterCandidates("sb", candidates).map((entry) => entry.value);
    expect(filtered[0]).toBe("search-blog");
    // Fuzzy subsequence matching is allowed, so split-window-below may appear.
    expect(filtered.length).toBeGreaterThan(0);
    expect(filterCandidates("sw", candidates)[0].value).toBe("switch-to-buffer");
  });

  it("returns candidates unchanged for an empty query", () => {
    expect(filterCandidates("", candidates)).toEqual(candidates);
  });
});
