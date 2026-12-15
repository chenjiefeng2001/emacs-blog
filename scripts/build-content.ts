/**
 * Build-time content pipeline.
 *
 * Scan content/ -> validate frontmatter/Org keywords -> compile Markdown and
 * Org documents (GFM, math, Shiki, heading anchors, TODO extraction) ->
 * virtual filesystem tree -> post metadata -> search index -> backlinks ->
 * relationship graph -> code-file index -> RSS + sitemap.
 *
 * Everything expensive happens here so the browser bundle stays small.
 *
 * Usage:
 *   tsx scripts/build-content.ts             # production (published only)
 *   tsx scripts/build-content.ts --drafts    # development (include drafts)
 */
import fs from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import matter from "gray-matter";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkRehype from "remark-rehype";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeShiki from "@shikijs/rehype";
import rehypeStringify from "rehype-stringify";
import orgParse from "uniorg-parse";
import orgRehype from "uniorg-rehype";
import { codeToHtml } from "shiki";
import { visit } from "unist-util-visit";
import GithubSlugger from "github-slugger";
import MiniSearch from "minisearch";
import { SITE } from "../site.config";
import {
  dirname,
  extensionOf,
  joinUrl,
  normalizeVfsPath,
  resolveVfsPath,
  routeFromContentPath,
} from "../src/shared/paths";
import { SEARCH_OPTIONS } from "../src/shared/tokenizer";
import { CODE_LANGUAGES, DOCUMENT_EXTENSIONS } from "../src/shared/files";
import type {
  CompiledPost,
  DocumentFormat,
  FileNode,
  GraphData,
  GraphEdge,
  GraphNode,
  Heading,
  LinkRef,
  PostMeta,
  TodoItem,
} from "../src/shared/types";

const ROOT = process.cwd();
const CONTENT_DIR = path.join(ROOT, "content");
const PUBLIC_DIR = path.join(ROOT, "public");
const GENERATED_DIR = path.join(PUBLIC_DIR, "generated");
const POSTS_DIR = path.join(GENERATED_DIR, "posts");
const ASSETS_DIR = path.join(GENERATED_DIR, "files");
const SOURCE_DIR = path.join(GENERATED_DIR, "source");
const CODE_DIR = path.join(GENERATED_DIR, "code");
const INCLUDE_DRAFTS = process.argv.includes("--drafts");

const SHIKI_LANGS = [
  "javascript", "typescript", "tsx", "jsx", "python", "rust", "c", "cpp",
  "bash", "shell", "json", "yaml", "html", "css", "markdown", "sql", "go",
  "java", "kotlin", "swift", "ruby", "php", "powershell", "lisp", "diff",
  "toml", "ini", "scss", "xml", "text",
] as never[];

const ORG_TODO_KEYWORDS = ["TODO", "NEXT", "STARTED", "WAITING", "SOMEDAY", "DONE"];

const SHIKI_OPTIONS = {
  langs: SHIKI_LANGS,
  themes: { light: "github-light", dark: "github-dark" },
  defaultColor: false,
  defaultLanguage: "text",
  fallbackLanguage: "text",
} as const;

interface NormalizedMeta {
  title: string;
  date: string;
  updated?: string;
  description: string;
  tags: string[];
  category: string;
  published: boolean;
  slug?: string;
}

interface RawRecord {
  absPath: string;
  contentPath: string;
  route: string;
  format: DocumentFormat;
  body: string;
  raw: string;
  draft: boolean;
  meta: NormalizedMeta;
  orgTree?: OrgTree;
}

interface CompiledRecord extends RawRecord {
  html: string;
  headings: Heading[];
  plainText: string;
  outgoing: Set<string>;
  readingTime: number;
  wordCount: number;
  todos: TodoItem[];
}

interface AssetInfo {
  absPath: string;
  contentPath: string;
  size: number;
  modified: number;
}

type OrgTree = {
  type: string;
  children?: OrgNode[];
  [key: string]: unknown;
};

type OrgNode = {
  type: string;
  children?: OrgNode[];
  todoKeyword?: string | null;
  priority?: string | null;
  tags?: string[];
  level?: number;
  rawValue?: string;
  value?: string;
  key?: string;
  deadline?: { rawValue?: string } | null;
  scheduled?: { rawValue?: string } | null;
  closed?: { rawValue?: string } | null;
  linkType?: string;
  path?: string;
  [key: string]: unknown;
};

/* ------------------------------------------------------------------ */
/* Metadata                                                            */
/* ------------------------------------------------------------------ */

function normalizeTags(value: unknown): string[] {
  if (Array.isArray(value)) return dedupe(value.map(String).map((tag) => tag.trim()));
  if (typeof value === "string") {
    return dedupe(
      value
        .split(/[,:\s]+/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    );
  }
  return [];
}

function dedupe<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function toIsoDate(value: unknown, field: string, file: string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error(`${file}: invalid "${field}" date`);
    return value.toISOString().slice(0, 10);
  }
  const text = String(value ?? "").trim();
  if (!text) throw new Error(`${file}: "${field}" is required`);
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) throw new Error(`${file}: invalid "${field}" date: ${text}`);
  return date.toISOString().slice(0, 10);
}

function parsePublished(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.trim().toLowerCase() === "true";
  return undefined;
}

function validateMeta(
  meta: Partial<Omit<NormalizedMeta, "date" | "updated">> & {
    date?: string | Date;
    updated?: string | Date;
  },
  file: string,
): NormalizedMeta {
  const missing: string[] = [];
  if (!meta.title) missing.push("title");
  if (!meta.date) missing.push("date");
  if (!meta.category) missing.push("category");
  if (typeof meta.published !== "boolean") missing.push("published");
  if (missing.length > 0) {
    throw new Error(`missing required metadata: ${missing.join(", ")}`);
  }
  return {
    title: meta.title!,
    date: toIsoDate(meta.date, "date", file),
    updated: meta.updated ? toIsoDate(meta.updated, "updated", file) : undefined,
    description: meta.description ?? "",
    tags: normalizeTags(meta.tags),
    category: meta.category!,
    published: meta.published!,
    slug: meta.slug?.replace(/^\/+|\/+$/g, "") || undefined,
  };
}

function parseMarkdownMetadata(raw: string, file: string): { meta: NormalizedMeta; body: string } {
  const parsed = matter(raw);
  const data = parsed.data as Record<string, unknown>;
  return {
    meta: validateMeta(
      {
        title: data.title ? String(data.title) : undefined,
        date: data.date as string | Date | undefined,
        updated: data.updated as string | Date | undefined,
        description: typeof data.description === "string" ? data.description : undefined,
        tags: normalizeTags(data.tags),
        category: data.category ? String(data.category) : undefined,
        published: parsePublished(data.published),
        slug: data.slug ? String(data.slug) : undefined,
      },
      file,
    ),
    body: parsed.content,
  };
}

const orgParser = unified().use(orgParse, { todoKeywords: ORG_TODO_KEYWORDS });

function parseOrgTree(body: string): OrgTree {
  return orgParser.parse(body) as unknown as OrgTree;
}

function orgKeywords(tree: OrgTree): Map<string, string> {
  const map = new Map<string, string>();
  for (const child of tree.children ?? []) {
    if (child.type === "keyword" && typeof child.key === "string") {
      map.set(child.key.toUpperCase(), String(child.value ?? ""));
    }
  }
  return map;
}

function parseOrgMetadata(
  raw: string,
  file: string,
): { meta: NormalizedMeta; body: string; tree: OrgTree } {
  const hasYaml = /^---\r?\n/.test(raw);
  const parsed = hasYaml ? matter(raw) : null;
  const data = (parsed?.data ?? {}) as Record<string, unknown>;
  const body = parsed ? parsed.content : raw;
  const tree = parseOrgTree(body);
  const keywords = orgKeywords(tree);

  const keyword = (name: string) => keywords.get(name);
  const fileTags = normalizeTags(keyword("FILETAGS") ?? "");

  const meta = validateMeta(
    {
      title: data.title ? String(data.title) : keyword("TITLE"),
      date: (data.date as string | Date | undefined) ?? keyword("DATE"),
      updated: (data.updated as string | Date | undefined) ?? keyword("UPDATED"),
      description:
        typeof data.description === "string" ? data.description : keyword("DESCRIPTION") ?? "",
      tags: data.tags ? normalizeTags(data.tags) : fileTags,
      category: data.category ? String(data.category) : keyword("CATEGORY"),
      published: data.published !== undefined ? parsePublished(data.published) : parsePublished(keyword("PUBLISHED")),
      slug: data.slug ? String(data.slug) : keyword("SLUG"),
    },
    file,
  );

  return { meta, body, tree };
}

function routeFor(contentPath: string, meta: NormalizedMeta): string {
  let route = routeFromContentPath(contentPath);
  if (meta.slug) {
    route = route === "/" ? `/${meta.slug}` : `${dirname(route)}/${meta.slug}`.replace(/\/+/g, "/");
  }
  return route;
}

/* ------------------------------------------------------------------ */
/* Markdown helpers                                                    */
/* ------------------------------------------------------------------ */

function textOf(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const record = node as { value?: string; children?: unknown[]; alt?: string };
  if (typeof record.value === "string") return record.value;
  if (typeof record.alt === "string" && (!record.children || record.children.length === 0)) {
    return record.alt;
  }
  if (Array.isArray(record.children)) return record.children.map(textOf).join("");
  return "";
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function countWords(text: string): { words: number; readingTime: number } {
  const ascii = (text.match(/[A-Za-z0-9_]+/g) ?? []).length;
  const cjk = (text.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/g) ?? []).length;
  const words = ascii + cjk;
  return { words, readingTime: Math.max(1, Math.round(ascii / 220 + cjk / 450)) };
}

function pageUrl(route: string): string {
  const prefix = route === "/" ? "" : `${route.replace(/^\/+/, "").replace(/\/+$/, "")}/`;
  return `${SITE.base}${prefix}`;
}

function assetUrl(contentPath: string): string {
  return joinUrl(SITE.base, `generated/files${contentPath}`).replace(/ /g, "%20");
}

function postJsonRelativePath(route: string): string {
  const trimmed = route.replace(/^\/+/, "").replace(/\/+$/, "");
  return trimmed === "" ? "index.json" : `${trimmed}.json`;
}

/** GitHub's comment token is too light on our light background and too dark on
 * the dark one; nudge both variants to WCAG-friendly values. */
function improveShikiContrast(html: string): string {
  return html
    .replace(/--shiki-dark:#6A737D/gi, "--shiki-dark:#8B949E")
    .replace(/--shiki-light:#6A737D/gi, "--shiki-light:#57606A")
    .replace(/--shiki-light:#D73A49/gi, "--shiki-light:#B31D28")
    .replace(/--shiki-light:#E36209/gi, "--shiki-light:#A04100")
    .replace(/--shiki-light:#22863A/gi, "--shiki-light:#1B6B2C");
}

function codeJsonRelativePath(contentPath: string): string {
  return contentPath.replace(/^\/+/, "");
}

/* ------------------------------------------------------------------ */
/* Remark plugins                                                      */
/* ------------------------------------------------------------------ */

interface LinkResolverContext {
  contentPath: string;
  byPath: Map<string, RawRecord>;
  byRoute: Map<string, RawRecord>;
  byTitle: Map<string, RawRecord>;
  byBasename: Map<string, RawRecord>;
  outgoing: Set<string>;
  assetPaths: Set<string>;
}

function remarkWikiLinks(ctx: LinkResolverContext) {
  return (tree: unknown) => {
    const walk = (parent: { children?: unknown[] }) => {
      if (!Array.isArray(parent.children)) return;
      const next: unknown[] = [];
      for (const child of parent.children) {
        const node = child as { type?: string; value?: string; children?: unknown[] };
        if (node.type === "text" && typeof node.value === "string" && node.value.includes("[[")) {
          next.push(...splitWikiText(node.value, ctx));
          continue;
        }
        if (node.children) walk(node as { children?: unknown[] });
        next.push(child);
      }
      parent.children = next;
    };
    walk(tree as { children?: unknown[] });
  };
}

function splitWikiText(text: string, ctx: LinkResolverContext): unknown[] {
  const out: unknown[] = [];
  const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) out.push({ type: "text", value: text.slice(last, match.index) });
    const target = match[1].trim();
    const label = (match[2] ?? match[1]).trim();
    const record = resolveWikiTarget(target, ctx);
    if (record) {
      ctx.outgoing.add(record.contentPath);
      out.push({
        type: "link",
        url: pageUrl(record.route),
        title: record.meta.title,
        data: {
          hProperties: {
            className: ["wikilink"],
            "data-internal-route": record.route,
          },
        },
        children: [{ type: "text", value: label }],
      });
    } else {
      out.push({
        type: "strong",
        data: { hProperties: { className: ["wikilink", "missing"], title: "Unresolved wiki link" } },
        children: [{ type: "text", value: label }],
      });
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

function resolveWikiTarget(target: string, ctx: LinkResolverContext): RawRecord | undefined {
  const key = target.trim().toLowerCase();
  return (
    ctx.byTitle.get(key) ??
    ctx.byBasename.get(key) ??
    ctx.byBasename.get(key.replace(/\s+/g, "-")) ??
    ctx.byRoute.get(normalizeVfsPath(key))
  );
}

function remarkInternalLinks(ctx: LinkResolverContext) {
  return (tree: unknown) => {
    visit(tree as never, "link", (node: any) => {
      if (node.data?.hProperties?.["data-internal-route"]) return;
      const url: string = node.url ?? "";
      if (!url) return;

      const isExternal = /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//");
      if (isExternal) {
        if (/^https?:/i.test(url)) {
          node.data = {
            ...node.data,
            hProperties: { ...node.data?.hProperties, target: "_blank", rel: "noopener noreferrer" },
          };
        }
        return;
      }
      if (url.startsWith("#")) return;

      const hashIndex = url.indexOf("#");
      const hash = hashIndex >= 0 ? url.slice(hashIndex) : "";
      const withoutHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
      if (!withoutHash) return;

      if (/\.(mdx?|org)$/i.test(withoutHash)) {
        const targetPath = resolveVfsPath(ctx.contentPath, withoutHash);
        const record = ctx.byPath.get(targetPath);
        if (record) {
          ctx.outgoing.add(record.contentPath);
          node.url = `${pageUrl(record.route)}${hash}`;
          node.data = {
            ...node.data,
            hProperties: { ...node.data?.hProperties, "data-internal-route": record.route },
          };
        } else {
          node.data = {
            ...node.data,
            hProperties: {
              ...node.data?.hProperties,
              className: ["broken-link"],
              title: `Missing file: ${targetPath}`,
            },
          };
        }
        return;
      }

      const resolvedAsset = resolveVfsPath(ctx.contentPath, withoutHash);
      if (ctx.assetPaths.has(resolvedAsset)) {
        node.url = `${assetUrl(resolvedAsset)}${hash}`;
        node.data = {
          ...node.data,
          hProperties: { ...node.data?.hProperties, "data-asset-path": resolvedAsset },
        };
        return;
      }

      if (withoutHash.startsWith("/")) {
        const route = normalizeVfsPath(withoutHash);
        const record = ctx.byRoute.get(route);
        if (record) {
          ctx.outgoing.add(record.contentPath);
          node.url = `${pageUrl(record.route)}${hash}`;
          node.data = {
            ...node.data,
            hProperties: { ...node.data?.hProperties, "data-internal-route": record.route },
          };
        }
      }
    });

    visit(tree as never, "image", (node: any) => {
      const url: string = node.url ?? "";
      if (!url) return;
      if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//") || url.startsWith("data:")) {
        return;
      }
      const target = resolveVfsPath(ctx.contentPath, url.split("#")[0].split("?")[0]);
      node.url = assetUrl(target);
    });
  };
}

/* ------------------------------------------------------------------ */
/* Org helpers                                                         */
/* ------------------------------------------------------------------ */

interface OrgExtract {
  headings: Heading[];
  todos: TodoItem[];
}

function extractOrgStructure(
  tree: OrgTree,
  route: string,
  contentPath: string,
  fileTags: string[],
): OrgExtract {
  const headings: Heading[] = [];
  const todos: TodoItem[] = [];
  const slugger = new GithubSlugger();

  const walkSection = (section: OrgNode, inheritedTags: string[]) => {
    let currentTags = inheritedTags;
    let currentTodo: TodoItem | null = null;

    for (const child of section.children ?? []) {
      if (child.type === "headline") {
        const title = (textOf(child) || child.rawValue || "").trim();
        if (!title) continue;
        const id = slugger.slug(title);
        currentTags = dedupe([...inheritedTags, ...(child.tags ?? [])]);
        const state = child.todoKeyword ?? undefined;

        headings.push({
          id,
          text: title,
          depth: Number(child.level ?? 1),
          state,
          tags: currentTags,
        });

        if (state) {
          const todo: TodoItem = {
            id: `${route}#${id}`,
            route,
            path: contentPath,
            title,
            state,
            tags: currentTags,
            priority: child.priority ?? undefined,
          };
          todos.push(todo);
          currentTodo = todo;
        } else {
          currentTodo = null;
        }
        continue;
      }

      if (child.type === "planning" && currentTodo) {
        currentTodo.deadline = child.deadline?.rawValue ?? undefined;
        currentTodo.scheduled = child.scheduled?.rawValue ?? undefined;
        currentTodo.closed = child.closed?.rawValue ?? undefined;
        continue;
      }

      if (child.type === "section") {
        walkSection(child, currentTodo?.tags ?? currentTags);
      }
    }
  };

  for (const child of tree.children ?? []) {
    if (child.type === "section") walkSection(child, fileTags);
  }

  return { headings, todos };
}

function rehypeOrgHeadings(options: { headings: Heading[]; route: string }) {
  return (tree: unknown) => {
    let index = 0;
    visit(tree as never, "element", (node: any) => {
      if (!/^h[1-6]$/.test(node.tagName)) return;
      const heading = options.headings[index];
      index += 1;
      if (!heading) return;
      node.tagName = `h${Math.min(6, heading.depth + 1)}`;
      node.properties = {
        ...node.properties,
        id: heading.id,
        "data-org-level": String(heading.depth),
        "data-org-id": heading.id,
        className: [...(node.properties?.className ?? []), "org-heading"],
      };
      if (heading.state) {
        node.properties["data-todo"] = heading.state;
        node.properties["data-todo-id"] = `${options.route}#${heading.id}`;
      }
    });
  };
}

function rehypeOrgLinks(ctx: LinkResolverContext) {
  return (tree: unknown) => {
    visit(tree as never, "element", (node: any, index: number | undefined, parent: any) => {
      if (node.tagName === "a") {
        const href = String(node.properties?.href ?? "");
        if (!href) return;

        if (/^https?:/i.test(href)) {
          node.properties.target = "_blank";
          node.properties.rel = "noopener noreferrer";
          return;
        }
        if (href.startsWith("#") || /^(mailto|tel):/i.test(href)) return;

        const rawTarget = href.startsWith("file:") ? href.slice(5) : href;
        const targetPath = resolveVfsPath(ctx.contentPath, rawTarget.split("#")[0]);

        if (/\.(mdx?|org)$/i.test(targetPath)) {
          const record = ctx.byPath.get(targetPath);
          if (record) {
            ctx.outgoing.add(record.contentPath);
            node.properties.href = pageUrl(record.route);
            node.properties["data-internal-route"] = record.route;
          } else {
            node.properties.className = [...(node.properties.className ?? []), "broken-link"];
            node.properties.title = `Missing file: ${targetPath}`;
          }
          return;
        }

        if (ctx.assetPaths.has(targetPath)) {
          node.properties.href = assetUrl(targetPath);
          node.properties["data-asset-path"] = targetPath;
          return;
        }

        // Fuzzy links ([[Target]]) become internal links or visibly unresolved.
        const record = resolveWikiTarget(rawTarget, ctx);
        if (record) {
          ctx.outgoing.add(record.contentPath);
          node.properties.href = pageUrl(record.route);
          node.properties["data-internal-route"] = record.route;
          if (!node.children || node.children.length === 0) {
            node.children = [{ type: "text", value: rawTarget }];
          }
        } else if (node.tagName === "a") {
          node.tagName = "span";
          node.properties = {
            className: ["wikilink", "missing"],
            title: "Unresolved Org link",
          };
          if (!node.children || node.children.length === 0) {
            node.children = [{ type: "text", value: rawTarget }];
          }
        }
        return;
      }

      if (node.tagName === "img") {
        const src = String(node.properties?.src ?? "");
        if (!src || /^https?:/i.test(src) || src.startsWith("data:")) return;
        const raw = src.startsWith("file:") ? src.slice(5) : src;
        const target = resolveVfsPath(ctx.contentPath, raw);
        node.properties.src = assetUrl(target);
        if (!node.properties.alt) {
          node.properties.alt = raw.split("/").pop()?.replace(/\.[a-z0-9]+$/i, "") ?? "image";
        }
        return;
      }
    });
  };
}

function rehypeLazyImages() {
  return (tree: unknown) => {
    visit(tree as never, "element", (node: any) => {
      if (node.tagName === "img") {
        node.properties = { ...node.properties, loading: "lazy", decoding: "async" };
      }
    });
  };
}

/* ------------------------------------------------------------------ */
/* Graph / tree helpers                                                */
/* ------------------------------------------------------------------ */

function buildFileTree(
  entries: Array<{ path: string; format?: DocumentFormat; size?: number; modified?: number }>,
): FileNode {
  interface MutableNode {
    name: string;
    path: string;
    type: "file" | "directory";
    format?: DocumentFormat;
    size?: number;
    modified?: number;
    children?: Map<string, MutableNode>;
  }

  const root: MutableNode = { name: "/", path: "/", type: "directory", children: new Map() };

  for (const entry of [...entries].sort((a, b) => a.path.localeCompare(b.path))) {
    const segments = entry.path.replace(/^\/+/, "").split("/");
    let cursor = root;
    segments.forEach((segment, index) => {
      const isFile = index === segments.length - 1;
      const nodePath = `/${segments.slice(0, index + 1).join("/")}`;
      if (!cursor.children) cursor.children = new Map();
      let next = cursor.children.get(segment);
      if (!next) {
        next = {
          name: segment,
          path: nodePath,
          type: isFile ? "file" : "directory",
          ...(isFile ? {} : { children: new Map() }),
        };
        cursor.children.set(segment, next);
      }
      if (isFile) {
        next.format = entry.format;
        next.size = entry.size;
        next.modified = entry.modified;
      }
      cursor = next;
    });
  }

  const finalize = (node: MutableNode): FileNode => {
    if (node.type === "file") {
      return {
        name: node.name,
        path: node.path,
        type: "file",
        extension: extensionOf(node.path),
        format: node.format,
        size: node.size,
        modified: node.modified,
      };
    }
    const children = Array.from(node.children?.values() ?? [])
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map(finalize);
    return { name: node.name, path: node.path, type: "directory", children };
  };

  return finalize(root);
}

function buildGraph(posts: PostMeta[], records: CompiledRecord[], byPath: Map<string, RawRecord>): GraphData {
  const nodes: GraphNode[] = posts.map((post) => ({
    id: post.route,
    title: post.title,
    route: post.route,
    path: post.path,
    format: post.format ?? "markdown",
    category: post.category,
    tags: post.tags,
    degree: 0,
  }));
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();

  for (const record of records) {
    for (const targetPath of record.outgoing) {
      const target = byPath.get(targetPath);
      if (!target || target.route === record.route) continue;
      const key = `${record.route}->${target.route}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ source: record.route, target: target.route });
      const sourceNode = nodeById.get(record.route);
      const targetNode = nodeById.get(target.route);
      if (sourceNode) sourceNode.degree += 1;
      if (targetNode) targetNode.degree += 1;
    }
  }

  return { nodes, edges, generatedAt: new Date().toISOString() };
}

/* ------------------------------------------------------------------ */
/* RSS / sitemap                                                       */
/* ------------------------------------------------------------------ */

function canonicalUrl(route: string): string {
  const prefix = route === "/" ? "/" : `${route.replace(/\/+$/, "")}/`;
  return `${SITE.url}${prefix}`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function renderRss(posts: PostMeta[]): string {
  const items = posts
    .slice(0, 30)
    .map((post) => {
      const link = canonicalUrl(post.route);
      const date = new Date(`${post.date}T00:00:00Z`).toUTCString();
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${date}</pubDate>
      <description>${escapeXml(post.description)}</description>
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE.title)}</title>
    <link>${escapeXml(SITE.url)}</link>
    <description>${escapeXml(SITE.description)}</description>
    <language>${SITE.locale}</language>
    <atom:link href="${escapeXml(`${SITE.url}/rss.xml`)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
}

function renderSitemap(posts: PostMeta[]): string {
  const urls = ["/", ...posts.map((post) => post.route)];
  const body = urls
    .map((route) => `  <url><loc>${escapeXml(canonicalUrl(route))}</loc></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

async function directorySizeKb(dir: string): Promise<number> {
  let total = 0;
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += await directorySizeKb(full);
    else total += (await fs.stat(full)).size;
  }
  return Math.round(total / 1024);
}

async function main() {
  await fs.mkdir(GENERATED_DIR, { recursive: true });
  await Promise.all([
    fs.rm(POSTS_DIR, { recursive: true, force: true }),
    fs.rm(ASSETS_DIR, { recursive: true, force: true }),
    fs.rm(SOURCE_DIR, { recursive: true, force: true }),
    fs.rm(CODE_DIR, { recursive: true, force: true }),
  ]);
  await Promise.all([
    fs.mkdir(POSTS_DIR, { recursive: true }),
    fs.mkdir(ASSETS_DIR, { recursive: true }),
    fs.mkdir(SOURCE_DIR, { recursive: true }),
    fs.mkdir(CODE_DIR, { recursive: true }),
  ]);

  const entries = await fg("**/*", {
    cwd: CONTENT_DIR,
    onlyFiles: true,
    dot: false,
    followSymbolicLinks: false,
  });

  const documentFiles = entries.filter((entry) =>
    DOCUMENT_EXTENSIONS.has(path.extname(entry).toLowerCase()),
  );
  const assetFiles = entries.filter(
    (entry) => !DOCUMENT_EXTENSIONS.has(path.extname(entry).toLowerCase()),
  );

  const records: RawRecord[] = [];
  const skippedDrafts: string[] = [];
  const validationErrors: string[] = [];
  const fileStats = new Map<string, { size: number; modified: number }>();

  for (const relativePath of entries) {
    const stats = await fs.stat(path.join(CONTENT_DIR, relativePath));
    fileStats.set(normalizeVfsPath(`/${relativePath.replace(/\\/g, "/")}`), {
      size: stats.size,
      modified: stats.mtimeMs,
    });
  }

  for (const relativePath of documentFiles) {
    const absPath = path.join(CONTENT_DIR, relativePath);
    const raw = await fs.readFile(absPath, "utf8");
    const contentPath = normalizeVfsPath(`/${relativePath.replace(/\\/g, "/")}`);
    const extension = path.extname(relativePath).toLowerCase();
    const format: DocumentFormat = extension === ".org" ? "org" : "markdown";

    try {
      const parsed =
        format === "org"
          ? parseOrgMetadata(raw, contentPath)
          : { ...parseMarkdownMetadata(raw, contentPath), tree: undefined };

      if (!parsed.meta.published) {
        if (!INCLUDE_DRAFTS) {
          skippedDrafts.push(contentPath);
          continue;
        }
      }

      records.push({
        absPath,
        contentPath,
        route: routeFor(contentPath, parsed.meta),
        format,
        body: parsed.body,
        raw,
        draft: !parsed.meta.published,
        meta: parsed.meta,
        orgTree: parsed.tree,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      validationErrors.push(`${contentPath}: ${message}`);
    }
  }

  if (validationErrors.length > 0) {
    console.error("\n[x] Content validation failed:\n");
    for (const message of validationErrors) console.error(`  - ${message}`);
    console.error("\nFix the metadata above and rebuild.\n");
    process.exit(1);
  }

  const assetInfos: AssetInfo[] = [];
  for (const relativePath of assetFiles) {
    const from = path.join(CONTENT_DIR, relativePath);
    const to = path.join(ASSETS_DIR, relativePath);
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.copyFile(from, to);
    const contentPath = normalizeVfsPath(`/${relativePath.replace(/\\/g, "/")}`);
    const stats = fileStats.get(contentPath);
    assetInfos.push({
      absPath: from,
      contentPath,
      size: stats?.size ?? 0,
      modified: stats?.modified ?? 0,
    });
  }

  const assetPaths = new Set(assetInfos.map((asset) => asset.contentPath));

  const byPath = new Map(records.map((record) => [record.contentPath, record]));
  const byRoute = new Map(records.map((record) => [record.route, record]));
  const byTitle = new Map(
    records.map((record) => [record.meta.title.trim().toLowerCase(), record]),
  );
  const byBasename = new Map<string, RawRecord>();
  for (const record of records) {
    const base = path.basename(record.contentPath).replace(/\.(mdx?|org)$/i, "").toLowerCase();
    if (!byBasename.has(base)) byBasename.set(base, record);
    if (base === "index" || base === "readme") {
      const parent = path.basename(dirname(record.contentPath)).toLowerCase();
      if (parent && !byBasename.has(parent)) byBasename.set(parent, record);
    }
  }

  const compiled: CompiledRecord[] = [];

  for (const record of records) {
    const outgoing = new Set<string>();
    const ctx: LinkResolverContext = {
      contentPath: record.contentPath,
      byPath,
      byRoute,
      byTitle,
      byBasename,
      outgoing,
      assetPaths,
    };

    let html: string;
    let headings: Heading[];
    let todos: TodoItem[] = [];

    if (record.format === "org") {
      const tree = record.orgTree ?? parseOrgTree(record.body);
      const extracted = extractOrgStructure(
        tree,
        record.route,
        record.contentPath,
        record.meta.tags,
      );
      headings = extracted.headings;
      todos = extracted.todos;

      html = String(
        await unified()
          .use(orgParse, { todoKeywords: ORG_TODO_KEYWORDS })
          .use(orgRehype)
          .use(rehypeOrgHeadings, { headings, route: record.route })
          .use(rehypeOrgLinks, ctx)
          .use(rehypeLazyImages)
          .use(rehypeShiki, SHIKI_OPTIONS)
          .use(rehypeStringify)
          .process(record.body),
      );
      html = improveShikiContrast(html);
    } else {
      const slugger = new GithubSlugger();
      headings = [];
      const ast = unified().use(remarkParse).parse(record.body);
      visit(ast as never, "heading", (node: any) => {
        const text = textOf(node).trim();
        if (!text) return;
        headings.push({ id: slugger.slug(text), text, depth: node.depth });
      });

      html = String(
        await unified()
          .use(remarkParse)
          .use(remarkGfm)
          .use(remarkMath)
          .use(() => remarkWikiLinks(ctx))
          .use(() => remarkInternalLinks(ctx))
          .use(remarkRehype, { allowDangerousHtml: false })
          .use(rehypeSlug)
          .use(rehypeAutolinkHeadings, {
            behavior: "wrap",
            properties: { className: ["heading-anchor"] },
          })
          .use(rehypeKatex)
          .use(rehypeLazyImages)
          .use(rehypeShiki, SHIKI_OPTIONS)
          .use(rehypeStringify)
          .process(record.body),
      );
      html = improveShikiContrast(html);
    }

    const plainText = htmlToText(html);
    const { words, readingTime } = countWords(plainText);
    compiled.push({
      ...record,
      html,
      headings,
      plainText,
      outgoing,
      readingTime,
      wordCount: words,
      todos,
    });
  }

  const backlinksMap = new Map<string, LinkRef[]>();
  for (const source of compiled) {
    for (const targetPath of source.outgoing) {
      if (!byPath.has(targetPath) || targetPath === source.contentPath) continue;
      const list = backlinksMap.get(targetPath) ?? [];
      list.push({ title: source.meta.title, path: source.contentPath, route: source.route });
      backlinksMap.set(targetPath, list);
    }
  }

  const chronological = [...compiled].sort((a, b) => a.meta.date.localeCompare(b.meta.date));
  const chronologicalIndex = new Map(
    chronological.map((record, index) => [record.contentPath, index]),
  );

  const allPosts: PostMeta[] = compiled
    .map((record) => ({
      id: record.route.replace(/^\/+/, "") || "index",
      title: record.meta.title,
      path: record.contentPath,
      route: record.route,
      date: record.meta.date,
      updated: record.meta.updated,
      description: record.meta.description,
      tags: record.meta.tags,
      category: record.meta.category,
      readingTime: record.readingTime,
      wordCount: record.wordCount,
      draft: record.draft || undefined,
      format: record.format,
      todoCount: record.todos.length || undefined,
      openTodoCount:
        record.todos.filter((todo) => todo.state !== "DONE").length || undefined,
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

  const allTodos = compiled
    .flatMap((record) => record.todos)
    .sort(
      (a, b) =>
        Number(a.state === "DONE") - Number(b.state === "DONE") ||
        a.route.localeCompare(b.route) ||
        a.title.localeCompare(b.title),
    );

  for (const record of compiled) {
    const index = chronologicalIndex.get(record.contentPath) ?? 0;
    const previous = chronological[index - 1];
    const next = chronological[index + 1];
    const toRef = (target: CompiledRecord): LinkRef => ({
      title: target.meta.title,
      path: target.contentPath,
      route: target.route,
    });

    const post: CompiledPost = {
      id: record.route.replace(/^\/+/, "") || "index",
      title: record.meta.title,
      path: record.contentPath,
      route: record.route,
      date: record.meta.date,
      updated: record.meta.updated,
      description: record.meta.description,
      tags: record.meta.tags,
      category: record.meta.category,
      readingTime: record.readingTime,
      wordCount: record.wordCount,
      draft: record.draft || undefined,
      format: record.format,
      todoCount: record.todos.length || undefined,
      openTodoCount: record.todos.filter((todo) => todo.state !== "DONE").length || undefined,
      html: record.html,
      headings: record.headings,
      todos: record.todos.length > 0 ? record.todos : undefined,
      backlinks: (backlinksMap.get(record.contentPath) ?? []).sort((a, b) =>
        a.title.localeCompare(b.title),
      ),
      prev: previous ? toRef(previous) : undefined,
      next: next ? toRef(next) : undefined,
    };

    const target = path.join(POSTS_DIR, postJsonRelativePath(record.route));
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, JSON.stringify(post));

    const sourceTarget = path.join(SOURCE_DIR, record.contentPath.replace(/^\/+/, ""));
    await fs.mkdir(path.dirname(sourceTarget), { recursive: true });
    await fs.writeFile(sourceTarget, record.raw);
  }

  // Pre-highlight code/text attachments so the code reader has no runtime parser.
  for (const asset of assetInfos) {
    const extension = extensionOf(asset.contentPath);
    const language = CODE_LANGUAGES[`.${extension}`];
    if (!language) continue;
    const text = await fs.readFile(asset.absPath, "utf8");
    let html: string;
    try {
      html = await codeToHtml(text, {
        lang: language,
        themes: { light: "github-light", dark: "github-dark" },
        defaultColor: false,
      });
      html = improveShikiContrast(html);
    } catch {
      html = `<pre class="shiki"><code>${text
        .split(/\r?\n/)
        .map((line) => `<span class="line">${escapeHtml(line) || " "}</span>`)
        .join("\n")}</code></pre>`;
    }
    const target = path.join(CODE_DIR, `${codeJsonRelativePath(asset.contentPath)}.json`);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(
      target,
      JSON.stringify({
        path: asset.contentPath,
        language,
        html,
        lines: text.split(/\r?\n/).length,
        bytes: asset.size,
        modified: asset.modified,
      }),
    );
  }

  const treeEntries = [
    ...compiled.map((record) => ({
      path: record.contentPath,
      format: record.format,
      size: fileStats.get(record.contentPath)?.size,
      modified: fileStats.get(record.contentPath)?.modified,
    })),
    ...assetInfos.map((asset) => ({
      path: asset.contentPath,
      size: asset.size,
      modified: asset.modified,
    })),
  ];
  const tree = buildFileTree(treeEntries);
  await fs.writeFile(path.join(GENERATED_DIR, "filesystem.json"), JSON.stringify(tree, null, 2));
  await fs.writeFile(path.join(GENERATED_DIR, "posts.json"), JSON.stringify(allPosts, null, 2));
  await fs.writeFile(path.join(GENERATED_DIR, "todos.json"), JSON.stringify(allTodos, null, 2));

  const graph = buildGraph(allPosts, compiled, byPath);
  await fs.writeFile(path.join(GENERATED_DIR, "graph.json"), JSON.stringify(graph));

  const miniSearch = new MiniSearch(SEARCH_OPTIONS);
  miniSearch.addAll(
    compiled.map((record) => ({
      id: record.route.replace(/^\/+/, "") || "index",
      title: record.meta.title,
      text: record.plainText,
      tags: record.meta.tags.join(" "),
      description: record.meta.description,
      category: record.meta.category,
      path: record.contentPath,
      route: record.route,
      date: record.meta.date,
      format: record.format,
      todoCount: record.todos.length,
      openTodoCount: record.todos.filter((todo) => todo.state !== "DONE").length,
    })),
  );
  await fs.writeFile(
    path.join(GENERATED_DIR, "search-index.json"),
    JSON.stringify(miniSearch.toJSON()),
  );

  await fs.writeFile(
    path.join(GENERATED_DIR, "build.json"),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        base: SITE.base,
        draftsIncluded: INCLUDE_DRAFTS,
        posts: allPosts.length,
        drafts: skippedDrafts.length,
        assets: assetFiles.length,
        todos: allTodos.length,
        graphEdges: graph.edges.length,
        orgPosts: compiled.filter((record) => record.format === "org").length,
        searchDocs: compiled.length,
      },
      null,
      2,
    ),
  );

  const publishedPosts = allPosts.filter((post) => !post.draft);
  await fs.writeFile(path.join(PUBLIC_DIR, "rss.xml"), renderRss(publishedPosts));
  await fs.writeFile(path.join(PUBLIC_DIR, "sitemap.xml"), renderSitemap(publishedPosts));
  await fs.writeFile(
    path.join(PUBLIC_DIR, "robots.txt"),
    `User-agent: *\nAllow: /\nSitemap: ${SITE.url}/sitemap.xml\n`,
  );

  const sizeKb = await directorySizeKb(GENERATED_DIR);
  console.log(
    [
      `[ok] content built: ${allPosts.length} post(s) (${compiled.filter((record) => record.format === "org").length} org), ${skippedDrafts.length} draft(s) skipped`,
      `  assets: ${assetFiles.length} · todos: ${allTodos.length} · graph edges: ${graph.edges.length}`,
      `  drafts included: ${INCLUDE_DRAFTS ? "yes (development)" : "no"}`,
      `  generated assets: ${sizeKb} KiB in public/generated`,
      `  base path: ${SITE.base}`,
    ].join("\n"),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
