import { describe, expect, it } from "vitest";
import {
  charAt,
  charCount,
  charIndexForVisualColumn,
  charWidth,
  getVisualWidth,
  padEndVisual,
  padStartVisual,
  truncateVisual,
  sliceVisual,
  visualColumnOf,
} from "@/utils/displayWidth";

describe("displayWidth", () => {
  it("counts CJK characters as two cells and combining marks as zero", () => {
    expect(getVisualWidth("abc")).toBe(3);
    expect(getVisualWidth("日本語")).toBe(6);
    expect(getVisualWidth("e\u0301")).toBe(1);
    expect(getVisualWidth("a日b")).toBe(4);
    expect(charWidth("日")).toBe(2);
  });

  it("pads by terminal columns, not code units", () => {
    expect(padEndVisual("日本", 6)).toBe("日本  ");
    expect(padEndVisual("日本", 4)).toBe("日本");
    expect(padStartVisual("7", 8)).toBe("       7");
    expect(getVisualWidth(padEndVisual("日本", 6))).toBe(6);
  });

  it("truncates without splitting a wide character", () => {
    const value = truncateVisual("日本語", 5);
    expect(getVisualWidth(value)).toBeLessThanOrEqual(5);
    expect(value.endsWith("…")).toBe(true);
    expect(truncateVisual("日本語", 6)).toBe("日本語");
  });

  it("slices by columns", () => {
    expect(sliceVisual("a日b", 0, 1)).toBe("a");
    expect(sliceVisual("a日b", 1, 3)).toBe("日");
    expect(sliceVisual("a日b", 3, 4)).toBe("b");
  });

  it("counts characters as code points, not UTF-16 units", () => {
    // U+20BB7 is an astral-plane wide character (a surrogate pair in UTF-16).
    const astral = "\u{20BB7}";
    expect(charCount(`a${astral}日`)).toBe(3);
    expect(charAt(`a${astral}日`, 1)).toBe(astral);
    expect(charAt(`a${astral}日`, 3)).toBe("");
    expect(charCount("")).toBe(0);
  });

  it("maps between visual columns and character indices for goal-column motion", () => {
    // CJK line: 4 characters in 8 cells. Goal cell 8 lands past the last char.
    expect(visualColumnOf("日本語a", 2)).toBe(4);
    expect(charIndexForVisualColumn("日本語a", 6)).toBe(3);
    expect(charIndexForVisualColumn("日本語a", 8)).toBe(4);
    expect(charIndexForVisualColumn("日本語a", 99)).toBe(4);
    // Goal inside a wide character resolves to that character's start.
    expect(charIndexForVisualColumn("a日b", 2)).toBe(2);
    expect(visualColumnOf("a\u{20BB7}b", 2)).toBe(3);
    expect(charIndexForVisualColumn("a\u{20BB7}b", 3)).toBe(2);
  });
});
