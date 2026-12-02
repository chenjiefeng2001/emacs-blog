import type { DocumentFormat, TodoItem } from "@/shared/types";

/**
 * Pure text model for Markdown and Org buffers.
 *
 * There is no HTML article pipeline here: a document is exactly the lines of
 * its source file. The view only needs to know which lines are headings (for
 * folding and faces), which are inside a source block, and where the inline
 * links are.
 */
export type ArticleLineKind = "text" | "heading" | "blank" | "code" | "keyword" | "comment";

export interface ArticleLine {
  /** 0-based absolute source line. */
  index: number;
  text: string;
  kind: ArticleLineKind;
  /** Heading depth (1-6) for heading lines. */
  level?: number;
  /** Heading text without stars, hashes or TODO keyword. */
  headingText?: string;
  /** Org/Markdown TODO state keyword (`TODO`, `DONE`, …). */
  todoState?: string;
  /** Matched aggregate todo id, when the build knows about this heading. */
  todoId?: string;
  /** Stable key used by section folding. */
  foldKey?: string;
  /** Absolute index of the last line in this heading's section. */
  foldEnd?: number;
}

export interface ArticleLink {
  /** Exact source text of the link, including brackets. */
  raw: string;
  start: number;
  end: number;
  /** Display label (without brackets). */
  label: string;
  /** Link target as written in the source. */
  target: string;
  external: boolean;
  /** `#anchor` or `file:` / relative target. */
  anchor: boolean;
}

const ORG_TODO = /^(TODO|DONE|WAITING|HOLD|CANCELED|CANCELLED|NEXT|PROJECT|IDEA|QUESTION)\b\s*/;
const MD_TODO = /^(TODO|DONE)\b\s*/;

function headingMatch(
  text: string,
  format: DocumentFormat,
): { level: number; rest: string; offset: number } | null {
  if (format === "org") {
    const match = /^(\*{1,6})\s+(.*)$/.exec(text);
    if (!match) return null;
    return { level: match[1].length, rest: match[2], offset: match[1].length + 1 };
  }
  const match = /^(#{1,6})\s+(.*)$/.exec(text);
  if (!match) return null;
  return { level: match[1].length, rest: match[2], offset: match[1].length + 1 };
}

function todoItemFor(
  todos: TodoItem[] | undefined,
  headingText: string,
): TodoItem | undefined {
  if (!todos || todos.length === 0) return undefined;
  const normalize = (text: string) =>
    text
      .replace(/\[[^\]]*\]/g, "")
      .replace(/[`*_~]/g, "")
      .trim()
      .toLowerCase();
  const wanted = normalize(headingText);
  return todos.find((todo) => normalize(todo.title) === wanted);
}

export interface ParseArticleOptions {
  format: DocumentFormat;
  todos?: TodoItem[];
  /** Local TODO overrides, keyed by todo id. */
  todoOverrides?: Record<string, string>;
}

export function parseArticleSource(
  source: string,
  options: ParseArticleOptions,
): ArticleLine[] {
  const rawLines = source.replace(/\r\n?/g, "\n").split("\n");
  const lines: ArticleLine[] = [];
  const headings: ArticleLine[] = [];
  let inCode = false;
  let codeFence = "";

  for (let index = 0; index < rawLines.length; index += 1) {
    const text = rawLines[index];
    const line: ArticleLine = { index, text, kind: "text" };

    if (inCode) {
      line.kind = "code";
      if (text.trimStart().startsWith(codeFence)) inCode = false;
      lines.push(line);
      continue;
    }

    if (options.format === "org") {
      if (/^\s*#\+(?:begin_src|begin_example|begin_export)\b/i.test(text)) {
        inCode = true;
        codeFence = "#+end_";
        line.kind = "code";
        lines.push(line);
        continue;
      }
      if (/^\s*#\+/.test(text)) {
        line.kind = "keyword";
        lines.push(line);
        continue;
      }
    } else if (/^\s*(```|~~~)/.test(text)) {
      inCode = true;
      codeFence = text.trimStart().slice(0, 3);
      line.kind = "code";
      lines.push(line);
      continue;
    }

    if (text.trim() === "") {
      line.kind = "blank";
      lines.push(line);
      continue;
    }

    if (text.trimStart().startsWith("<!--") || text.trimStart().startsWith("#+comment")) {
      line.kind = "comment";
    }

    const heading = headingMatch(text, options.format);
    if (heading) {
      line.kind = "heading";
      line.level = heading.level;
      let rest = heading.rest.trimEnd();
      const todoMatch =
        options.format === "org" ? ORG_TODO.exec(rest) : MD_TODO.exec(rest);
      let state: string | undefined;
      if (todoMatch) {
        state = todoMatch[1];
        rest = rest.slice(todoMatch[0].length).trimEnd();
      }
      line.headingText = rest;
      line.todoState = state;
      line.foldKey = `h:${index}`;
      const todo = todoItemFor(options.todos, rest);
      if (todo) {
        line.todoId = todo.id;
        if (options.todoOverrides?.[todo.id]) line.todoState = options.todoOverrides[todo.id];
      }
      headings.push(line);
    }

    lines.push(line);
  }

  // Compute each heading's section end, so folding hides exactly the subtree.
  for (let index = 0; index < headings.length; index += 1) {
    const heading = headings[index];
    let end = lines.length - 1;
    for (let next = index + 1; next < headings.length; next += 1) {
      if ((headings[next].level ?? 1) <= (heading.level ?? 1)) {
        end = headings[next].index - 1;
        break;
      }
    }
    heading.foldEnd = end;
  }

  // A source file that ends with a newline should not show a phantom empty line.
  if (lines.length > 0 && lines[lines.length - 1].text === "" && rawLines.length > 1) {
    lines.pop();
  }
  return lines;
}

/** Source line indices hidden by the current folded heading keys. */
export function foldedRanges(lines: ArticleLine[], folds: string[] | undefined): Set<number> {
  const hidden = new Set<number>();
  if (!folds || folds.length === 0) return hidden;
  const keys = new Set(folds);
  for (const line of lines) {
    if (!line.foldKey || !keys.has(line.foldKey) || line.foldEnd === undefined) continue;
    for (let index = line.index + 1; index <= line.foldEnd; index += 1) hidden.add(index);
  }
  return hidden;
}

export function nextVisibleLine(
  lines: ArticleLine[],
  hidden: Set<number>,
  from: number,
  direction: 1 | -1,
): number {
  if (lines.length === 0) return 0;
  let index = Math.min(Math.max(0, from), lines.length - 1);
  for (let step = 0; step < lines.length; step += 1) {
    index = index + direction;
    if (index < 0) index = lines.length - 1;
    if (index >= lines.length) index = 0;
    if (!hidden.has(index)) return index;
  }
  return from;
}

export function firstVisibleLine(lines: ArticleLine[], hidden: Set<number>, fromEnd = false): number {
  if (lines.length === 0) return 0;
  if (!fromEnd) {
    for (const line of lines) if (!hidden.has(line.index)) return line.index;
    return 0;
  }
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (!hidden.has(index)) return index;
  }
  return 0;
}

/** Toggle a heading fold key without hiding the heading itself. */
export function toggleFoldKey(folds: string[] | undefined, key: string): string[] {
  const current = folds ?? [];
  return current.includes(key)
    ? current.filter((entry) => entry !== key)
    : [...current, key];
}

/**
 * Find inline links while keeping the original source text intact.
 * A link is therefore still plain text; only its face and click action differ.
 */
export function findArticleLinks(text: string, format: DocumentFormat): ArticleLink[] {
  const links: ArticleLink[] = [];
  const overlaps = (start: number, end: number) =>
    links.some((link) => start < link.end && end > link.start);

  const add = (match: RegExpExecArray, target: string, label: string) => {
    const start = match.index;
    const end = start + match[0].length;
    if (overlaps(start, end)) return;
    links.push({
      raw: match[0],
      start,
      end,
      label,
      target,
      external: /^(https?:|mailto:)/i.test(target),
      anchor: target.startsWith("#"),
    });
  };

  if (format === "org") {
    const wiki = /\[\[([^\]]+)\](?:\[([^\]]*)\])?\]/g;
    let match: RegExpExecArray | null;
    while ((match = wiki.exec(text))) add(match, match[1], match[2] ?? match[1]);
  }

  const inline = /\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null;
  while ((match = inline.exec(text))) add(match, match[2], match[1]);

  const bare = /(?:https?:\/\/|mailto:)[^\s<>()]+/gi;
  while ((match = bare.exec(text))) {
    if (overlaps(match.index, match.index + match[0].length)) continue;
    add(match, match[0], match[0]);
  }

  return links.sort((a, b) => a.start - b.start);
}
