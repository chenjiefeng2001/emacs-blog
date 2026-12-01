import type { DocumentFormat, PostMeta } from "@/shared/types";

export interface SearchFilters {
  tag?: string;
  category?: string;
  format?: DocumentFormat;
  hasOpenTodos?: boolean;
}

export interface ParsedSearchQuery {
  text: string;
  filters: SearchFilters;
}

function normalizeFormat(value: string): DocumentFormat | undefined {
  const lower = value.toLowerCase();
  if (lower === "md" || lower === "markdown") return "markdown";
  if (lower === "org") return "org";
  return undefined;
}

/**
 * Split a search query into free text plus metadata filters:
 *   tag:linux category:notes type:org is:todo
 * The free text is passed to MiniSearch; filters are applied to metadata.
 */
export function parseSearchQuery(input: string): ParsedSearchQuery {
  const filters: SearchFilters = {};
  const words: string[] = [];
  const tokens = input.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];

  for (const rawToken of tokens) {
    const token = rawToken.replace(/^"|"$/g, "");
    const separator = token.indexOf(":");
    if (separator <= 0) {
      words.push(token);
      continue;
    }
    const key = token.slice(0, separator).toLowerCase();
    const value = token.slice(separator + 1).replace(/^#/, "").trim();
    if (!value) {
      words.push(token);
      continue;
    }
    switch (key) {
      case "tag":
        filters.tag = value.toLowerCase();
        break;
      case "category":
        filters.category = value.toLowerCase();
        break;
      case "type":
      case "format": {
        const format = normalizeFormat(value);
        if (format) filters.format = format;
        else words.push(token);
        break;
      }
      case "is":
      case "has":
        if (value.toLowerCase() === "todo") filters.hasOpenTodos = true;
        else words.push(token);
        break;
      default:
        words.push(token);
        break;
    }
  }

  return { text: words.join(" ").trim(), filters };
}

export function hasFilters(filters: SearchFilters): boolean {
  return Boolean(filters.tag || filters.category || filters.format || filters.hasOpenTodos);
}

export function matchPostFilters(post: PostMeta, filters: SearchFilters): boolean {
  if (
    filters.tag &&
    !post.tags.some((tag) => tag.toLowerCase() === filters.tag!.toLowerCase())
  ) {
    return false;
  }
  if (
    filters.category &&
    post.category.toLowerCase() !== filters.category.toLowerCase()
  ) {
    return false;
  }
  if (filters.format && (post.format ?? "markdown") !== filters.format) return false;
  if (filters.hasOpenTodos && !(post.openTodoCount && post.openTodoCount > 0)) return false;
  return true;
}

export function filterDescription(filters: SearchFilters): string {
  const parts: string[] = [];
  if (filters.tag) parts.push(`tag:${filters.tag}`);
  if (filters.category) parts.push(`category:${filters.category}`);
  if (filters.format) parts.push(`type:${filters.format}`);
  if (filters.hasOpenTodos) parts.push("is:todo");
  return parts.join(" ");
}
