/**
 * CJK-aware tokenizer shared by the build-time index generator and the
 * browser-side search runtime. Keeping one implementation guarantees the
 * serialized MiniSearch index can be loaded with exactly the same options.
 *
 * - ASCII / Latin text is split on non-word characters.
 * - CJK runs are indexed as unigrams + bigrams. Bigrams handle multi-character
 *   words without a dictionary; unigrams keep single-character queries working.
 *   This is deliberately dictionary-free: Intl.Segmenter is inconsistent
 *   across browsers and Node versions.
 */

const CJK_RANGE = "\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\uac00-\\ud7af";
const CJK_CHAR_RE = new RegExp(`[${CJK_RANGE}]`);
const SEGMENT_RE = new RegExp(`([A-Za-z0-9_]+)|([${CJK_RANGE}]+)`, "g");

export function isCjkChar(char: string): boolean {
  return CJK_CHAR_RE.test(char);
}

export function tokenize(text: string): string[] {
  if (!text) return [];
  const tokens: string[] = [];
  const lower = text.toLowerCase();
  SEGMENT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = SEGMENT_RE.exec(lower)) !== null) {
    const ascii = match[1];
    if (ascii) {
      tokens.push(ascii);
      continue;
    }
    const run = match[2];
    if (!run) continue;
    if (run.length === 1) {
      tokens.push(run);
      continue;
    }
    for (let i = 0; i < run.length; i += 1) {
      tokens.push(run[i]);
      if (i + 1 < run.length) tokens.push(run.slice(i, i + 2));
    }
  }
  return tokens;
}

/** Plain-text tokenization used for snippets (no bigram expansion needed). */
export function splitWords(text: string): string[] {
  const out: string[] = [];
  SEGMENT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = SEGMENT_RE.exec(text.toLowerCase())) !== null) {
    const value = match[1] ?? match[2];
    if (value) out.push(value);
  }
  return out;
}

export const SEARCH_FIELDS = ["title", "text", "tags", "description", "category"] as const;
export const SEARCH_STORE_FIELDS = [
  "title",
  "path",
  "route",
  "date",
  "tags",
  "description",
  "category",
  "format",
  "todoCount",
  "openTodoCount",
] as const;

export const SEARCH_OPTIONS = {
  fields: [...SEARCH_FIELDS],
  storeFields: [...SEARCH_STORE_FIELDS],
  tokenize,
  searchOptions: {
    fuzzy: 0.2,
    prefix: true,
    boost: { title: 3, tags: 2, description: 1.5, category: 1.2 },
  },
};

/** Make an excerpt around the first match of a query term. */
export function makeSnippet(text: string, query: string, length = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const terms = splitWords(query).filter((t) => t.length > 0);
  const lower = clean.toLowerCase();
  let at = -1;
  for (const term of terms) {
    at = lower.indexOf(term);
    if (at >= 0) break;
  }
  if (at < 0) return clean.slice(0, length) + (clean.length > length ? "…" : "");
  const start = Math.max(0, at - Math.floor(length / 3));
  const end = Math.min(clean.length, start + length);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end)}${end < clean.length ? "…" : ""}`;
}
