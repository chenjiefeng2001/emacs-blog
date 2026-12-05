/**
 * Terminal column maths for mixed CJK / Latin text.
 *
 * `String.length` counts code units, but a terminal cell is one half-width
 * character. A Han character occupies two cells, combining marks occupy zero.
 * Every TTY-aligned surface (Dired, *Buffer List*, completions, TODO counts)
 * uses these helpers instead of `padEnd`/`slice`.
 */

interface Range {
  start: number;
  end: number;
}

/** East Asian Wide / Fullwidth code points, worth two columns. */
const WIDE_RANGES: Range[] = [
  { start: 0x1100, end: 0x115f },
  { start: 0x2329, end: 0x232a },
  { start: 0x2e80, end: 0x303e },
  { start: 0x3040, end: 0xa4cf },
  { start: 0xac00, end: 0xd7a3 },
  { start: 0xf900, end: 0xfaff },
  { start: 0xfe10, end: 0xfe19 },
  { start: 0xfe30, end: 0xfe6f },
  { start: 0xff00, end: 0xff60 },
  { start: 0xffe0, end: 0xffe6 },
  { start: 0x1f300, end: 0x1f64f },
  { start: 0x1f900, end: 0x1f9ff },
  { start: 0x1fa70, end: 0x1faff },
  { start: 0x20000, end: 0x3fffd },
];

/** Zero-width code points: combining marks, variation selectors, ZWJ. */
const ZERO_RANGES: Range[] = [
  { start: 0x0300, end: 0x036f },
  { start: 0x0483, end: 0x0489 },
  { start: 0x200b, end: 0x200f },
  { start: 0x20d0, end: 0x20ff },
  { start: 0xfe00, end: 0xfe0f },
  { start: 0xfe20, end: 0xfe2f },
  { start: 0x1f3fb, end: 0x1f3ff },
];

function inRanges(cp: number, ranges: Range[]): boolean {
  for (const range of ranges) {
    if (cp >= range.start && cp <= range.end) return true;
  }
  return false;
}

/** Display width of a single Unicode code point (0, 1 or 2 cells). */
export function charWidth(char: string): number {
  if (!char) return 0;
  const cp = char.codePointAt(0) ?? 0;
  if (cp === 0x09) return 1;
  if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0)) return 0;
  if (inRanges(cp, ZERO_RANGES)) return 0;
  if (inRanges(cp, WIDE_RANGES)) return 2;
  return 1;
}

/** Width of a full string in terminal columns. */
export function getVisualWidth(text: string): number {
  let width = 0;
  for (const char of text) width += charWidth(char);
  return width;
}

/** Pad to `targetCols` terminal columns; never truncates. */
export function padEndVisual(text: string, targetCols: number, filler = " "): string {
  const current = getVisualWidth(text);
  if (current >= targetCols) return text;
  const deficit = targetCols - current;
  const unit = filler.length > 0 ? filler : " ";
  const unitWidth = Math.max(1, getVisualWidth(unit));
  let out = text;
  let added = 0;
  while (added < deficit) {
    if (deficit - added >= unitWidth) {
      out += unit;
      added += unitWidth;
    } else {
      out += " ";
      added += 1;
    }
  }
  return out;
}

/** Right-align to `targetCols` terminal columns; never truncates. */
export function padStartVisual(text: string, targetCols: number, filler = " "): string {
  return padEndVisual("", targetCols - getVisualWidth(text), filler) + text;
}

/**
 * Truncate to at most `maxCols` terminal columns. A `…` marker is included
 * inside the budget so the result never overflows its column.
 */
export function truncateVisual(text: string, maxCols: number, ellipsis = "…"): string {
  if (maxCols <= 0) return "";
  if (getVisualWidth(text) <= maxCols) return text;

  const markerWidth = getVisualWidth(ellipsis);
  const budget = Math.max(0, maxCols - markerWidth);
  let out = "";
  let used = 0;
  for (const char of text) {
    const width = charWidth(char);
    if (used + width > budget) break;
    out += char;
    used += width;
  }
  return out + ellipsis;
}

/** Pad then truncate: guarantees exactly `targetCols` cells. */
export function fitVisual(text: string, targetCols: number): string {
  if (targetCols <= 0) return "";
  const truncated = truncateVisual(text, targetCols, "");
  return padEndVisual(truncated, targetCols);
}

/** Slice a string by terminal columns. */
export function sliceVisual(text: string, startCol: number, endCol: number): string {
  let out = "";
  let column = 0;
  for (const char of text) {
    const width = charWidth(char);
    const next = column + width;
    if (next > startCol && column < endCol) out += char;
    column = next;
    if (column >= endCol) break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Code-point columns (Emacs "character" positions)                    */
/* ------------------------------------------------------------------ */

/**
 * Number of Unicode code points in `text`. Emacs point columns count
 * characters, not UTF-16 code units and not terminal cells: an astral
 * emoji is one character, a CJK ideograph is one character in two cells.
 */
export function charCount(text: string): number {
  return [...text].length;
}

/** The code point at `index`, or "" when out of range. */
export function charAt(text: string, index: number): string {
  if (index < 0) return "";
  let current = 0;
  for (const char of text) {
    if (current === index) return char;
    current += 1;
  }
  return "";
}

/** Visual (terminal-cell) column of code-point offset `cpIndex`. */
export function visualColumnOf(text: string, cpIndex: number): number {
  let column = 0;
  let current = 0;
  for (const char of text) {
    if (current >= cpIndex) break;
    column += charWidth(char);
    current += 1;
  }
  return column;
}

/**
 * Character index nearest to a visual goal column: the first character
 * boundary at or past `goalVisual` (mirrors Emacs vertical motion aiming
 * at the goal column, clamped to the line end).
 */
export function charIndexForVisualColumn(text: string, goalVisual: number): number {
  let column = 0;
  let index = 0;
  for (const char of text) {
    if (column >= goalVisual) break;
    column += charWidth(char);
    index += 1;
  }
  return index;
}
