/**
 * Build-time content pipeline.
 *
 * Scan content/ -> validate frontmatter -> compile Markdown (GFM, math, Shiki,
 * heading anchors) -> virtual filesystem tree -> post metadata -> search index
 * -> backlinks -> RSS + sitemap.
 *
 * Everything expensive happens here so the browser bundle stays small and
 * articles render instantly.
 *
 * Usage:
 *   tsx scripts/build-content.ts             # production (published only)
 *   tsx scripts/build-content.ts --drafts    # development (include drafts)
 */
import fs from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import matter from "gray-matter";
import { z } from "zod";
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
import type {
  CompiledPost,
  FileNode,
  Heading,
  LinkRef,
  PostMeta,
} from "../src/shared/types";

const ROOT = process.cwd();
const CONTENT_DIR = path.join(ROOT, "content");
const PUBLIC_DIR = path.join(ROOT, "public");
const GENERATED_DIR = path.join(PUBLIC_DIR, "generated");
const POSTS_DIR = path.join(GENERATED_DIR, "posts");
const ASSETS_DIR = path.join(GENERATED_DIR, "files");
const SOURCE_DIR = path.join(GENERATED_DIR, "source");
const INCLUDE_DRAFTS = process.argv.includes("--drafts");
const MARKDOWN_EXTENSIONS = new Set([".md", ".mdx"]);
const ASSET_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".avif",
  ".pdf", ".mp4", ".webm", ".mp3", ".zip",
]);

const SHIKI_LANGS = [
  "javascript", "typescript", "tsx", "jsx", "python", "rust", "c", "cpp",
  "bash", "shell", "json", "yaml", "html", "css", "markdown", "sql", "go",
  "java", "lisp", "scheme", "diff", "toml", "xml", "text",
] as never[];

interface RawRecord {
  absPath: string;
  contentPath: string;
  route: string;
  frontmatter: NormalizedFrontmatter;
  body: string;
  raw: string;
  draft: boolean;
}

interface NormalizedFrontmatter {
  title: string;
  date: string;
  updated?: string;
  description: string;
  tags: string[];
  category: string;
  published: boolean;
  slug?: string;
}

interface CompiledRecord extends RawRecord {
  html: string;
  headings: Heading[];
  plainText: string;
  outgoing: Set<string>;
  readingTime: number;
  wordCount: number;
}

/* ------------------------------------------------------------------ */
/* Frontmatter                                                         */
/* ------------------------------------------------------------------ */

const frontmatterSchema = z.object({
  title: z.string().min(1, "title is required"),
  date: z.union([z.string(), z.date()]),
  updated: z.union([z.string(), z.date()]).optional(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  category: z.string().min(1, "category is required"),
  published: z.boolean(),
  slug: z.string().optional(),
});

function normalizeFrontmatter(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  if (typeof out.tags === "string") {
    out.tags = out.tags.split(",").map((t) => t.trim()).filter(Boolean);
  }
  if (typeof out.published === "string") {
    out.published = out.published === "true";
  }
  return out;
}

function toIsoDate(value: string | Date, field: string, file: string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${file}: invalid "${field}" date: ${String(value)}`);
  }
  return date.toISOString().slice(0, 10);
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

function countWords(text: string): { words: number; readingTime: number } {
  const ascii = (text.match(/[A-Za-z0-9_]+/g) ?? []).length;
  const cjk = (text.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/g) ?? []).length;
  const words = ascii + cjk;
  return { words, readingTime: Math.max(1, Math.round(ascii / 220 + cjk / 450)) };
}

function pageUrl(route: string): string {
  const path = route === "/" ? "" : `${route.replace(/^\/+/, "").replace(/\/+$/, "")}/`;
  return `${SITE.base}${path}`;
}

function assetUrl(contentPath: string): string {
  return joinUrl(SITE.base, `generated/files${contentPath}`).replace(/ /g, "%20");
}

function postJsonRelativePath(route: string): string {
  const trimmed = route.replace(/^\/+/, "").replace(/\/+$/, "");
  return trimmed === "" ? "index.json" : `${trimmed}.json`;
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
    if (match.index > last) {
      out.push({ type: "text", value: text.slice(last, match.index) });
    }
    const target = match[1].trim();
    const label = (match[2] ?? match[1]).trim();
    const record = resolveWikiTarget(target, ctx);
    if (record) {
      ctx.outgoing.add(record.contentPath);
      out.push({
        type: "link",
        url: pageUrl(record.route),
        title: record.frontmatter.title,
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
            hProperties: {
              ...node.data?.hProperties,
              target: "_blank",
              rel: "noopener noreferrer",
            },
          };
        }
        return;
      }
      if (url.startsWith("#")) return;

      const hashIndex = url.indexOf("#");
      const hash = hashIndex >= 0 ? url.slice(hashIndex) : "";
      const withoutHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
      if (!withoutHash) return;

      if (/\.mdx?$/i.test(withoutHash)) {
        const targetPath = resolveVfsPath(ctx.contentPath, withoutHash);
        const record = ctx.byPath.get(targetPath);
        if (record) {
          ctx.outgoing.add(record.contentPath);
          node.url = `${pageUrl(record.route)}${hash}`;
          node.data = {
            ...node.data,
            hProperties: {
              ...node.data?.hProperties,
              "data-internal-route": record.route,
            },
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

      // Root-relative or relative extension-less links are treated as routes.
      if (withoutHash.startsWith("/")) {
        const route = normalizeVfsPath(withoutHash);
        const record = ctx.byRoute.get(route);
        if (record) {
          ctx.outgoing.add(record.contentPath);
          node.url = `${pageUrl(record.route)}${hash}`;
          node.data = {
            ...node.data,
            hProperties: {
              ...node.data?.hProperties,
              "data-internal-route": record.route,
            },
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
/* Markdown compiler                                                   */
/* ------------------------------------------------------------------ */

function rehypeLazyImages() {
  return (tree: unknown) => {
    visit(tree as never, "element", (node: any) => {
      if (node.tagName === "img") {
        node.properties = {
          ...node.properties,
          loading: "lazy",
          decoding: "async",
        };
      }
    });
  };
}

/* ------------------------------------------------------------------ */
/* Virtual filesystem tree                                             */
/* ------------------------------------------------------------------ */

interface MutableNode {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: Map<string, MutableNode>;
}

function buildFileTree(paths: string[]): FileNode {
  const root: MutableNode = { name: "/", path: "/", type: "directory", children: new Map() };

  for (const contentPath of [...paths].sort()) {
    const segments = contentPath.replace(/^\/+/, "").split("/");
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

/* ------------------------------------------------------------------ */
/* RSS / sitemap                                                       */
/* ------------------------------------------------------------------ */

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function canonicalUrl(route: string): string {
  const path = route === "/" ? "/" : `${route.replace(/\/+$/, "")}/`;
  return `${SITE.url}${path}`;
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
  await fs.rm(POSTS_DIR, { recursive: true, force: true });
  await fs.rm(ASSETS_DIR, { recursive: true, force: true });
  await fs.rm(SOURCE_DIR, { recursive: true, force: true });
  await fs.mkdir(POSTS_DIR, { recursive: true });
  await fs.mkdir(ASSETS_DIR, { recursive: true });
  await fs.mkdir(SOURCE_DIR, { recursive: true });

  const entries = await fg("**/*", {
    cwd: CONTENT_DIR,
    onlyFiles: true,
    dot: false,
    followSymbolicLinks: false,
  });

  const markdownFiles = entries.filter((entry) =>
    MARKDOWN_EXTENSIONS.has(path.extname(entry).toLowerCase()),
  );
  const assetFiles = entries.filter((entry) =>
    ASSET_EXTENSIONS.has(path.extname(entry).toLowerCase()),
  );

  const records: RawRecord[] = [];
  const skippedDrafts: string[] = [];
  const validationErrors: string[] = [];

  for (const relativePath of markdownFiles) {
    const absPath = path.join(CONTENT_DIR, relativePath);
    const raw = await fs.readFile(absPath, "utf8");
    const parsed = matter(raw);
    const contentPath = normalizeVfsPath(`/${relativePath.replace(/\\/g, "/")}`);

    try {
      const frontmatter = frontmatterSchema.parse(normalizeFrontmatter(parsed.data));
      if (!frontmatter.published) {
        if (!INCLUDE_DRAFTS) {
          skippedDrafts.push(contentPath);
          continue;
        }
      }

      let route = routeFromContentPath(contentPath);
      if (frontmatter.slug) {
        const slug = frontmatter.slug.replace(/^\/+|\/+$/g, "");
        route = route === "/" ? `/${slug}` : `${dirname(route)}/${slug}`.replace(/\/+/g, "/");
      }

      records.push({
        absPath,
        contentPath,
        route,
        frontmatter: {
          ...frontmatter,
          date: toIsoDate(frontmatter.date, "date", contentPath),
          updated: frontmatter.updated
            ? toIsoDate(frontmatter.updated, "updated", contentPath)
            : undefined,
          description: frontmatter.description ?? "",
          tags: frontmatter.tags ?? [],
        },
        body: parsed.content,
        raw,
        draft: !frontmatter.published,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      validationErrors.push(`${contentPath}: ${message}`);
    }
  }

  if (validationErrors.length > 0) {
    console.error("\n✖ Content validation failed:\n");
    for (const message of validationErrors) console.error(`  - ${message}`);
    console.error("\nFix the frontmatter above and rebuild.\n");
    process.exit(1);
  }

  // Copy attachments (images, PDFs, ...) into generated/files/<content path>.
  for (const relativePath of assetFiles) {
    const from = path.join(CONTENT_DIR, relativePath);
    const to = path.join(ASSETS_DIR, relativePath);
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.copyFile(from, to);
  }

  const byPath = new Map(records.map((record) => [record.contentPath, record]));
  const byRoute = new Map(records.map((record) => [record.route, record]));
  const byTitle = new Map(
    records.map((record) => [record.frontmatter.title.trim().toLowerCase(), record]),
  );
  const byBasename = new Map<string, RawRecord>();
  for (const record of records) {
    const base = path.basename(record.contentPath).replace(/\.mdx?$/i, "").toLowerCase();
    if (!byBasename.has(base)) byBasename.set(base, record);
    if (base === "index") {
      const parent = path.basename(dirname(record.contentPath)).toLowerCase();
      if (parent && !byBasename.has(parent)) byBasename.set(parent, record);
    }
  }

  const processor = unified().use(remarkParse);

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
    };

    const slugger = new GithubSlugger();
    const headings: Heading[] = [];
    const ast = processor.parse(record.body) as unknown;

    visit(ast as never, "heading", (node: any) => {
      const text = textOf(node).trim();
      if (!text) return;
      headings.push({ id: slugger.slug(text), text, depth: node.depth });
    });

    // Wiki links and relative links must be applied per-document, so build a
    // per-file pipeline that shares the highlighting configuration.
    const html = String(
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
        .use(rehypeShiki, {
          langs: SHIKI_LANGS,
          themes: { light: "github-light", dark: "github-dark" },
          defaultColor: false,
          defaultLanguage: "text",
          fallbackLanguage: "text",
        })
        .use(rehypeStringify)
        .process(record.body),
    );

    const plainText = htmlToText(html);
    const { words, readingTime } = countWords(plainText);
    compiled.push({ ...record, html, headings, plainText, outgoing, readingTime, wordCount: words });
  }

  const backlinksMap = new Map<string, LinkRef[]>();
  for (const source of compiled) {
    for (const targetPath of source.outgoing) {
      if (!byPath.has(targetPath)) continue;
      const list = backlinksMap.get(targetPath) ?? [];
      list.push({
        title: source.frontmatter.title,
        path: source.contentPath,
        route: source.route,
      });
      backlinksMap.set(targetPath, list);
    }
  }

  const chronological = [...compiled].sort((a, b) =>
    a.frontmatter.date.localeCompare(b.frontmatter.date),
  );
  const chronologicalIndex = new Map(chronological.map((record, index) => [record.contentPath, index]));

  const allPosts: PostMeta[] = compiled
    .map((record) => ({
      id: record.route.replace(/^\/+/, "") || "index",
      title: record.frontmatter.title,
      path: record.contentPath,
      route: record.route,
      date: record.frontmatter.date,
      updated: record.frontmatter.updated,
      description: record.frontmatter.description ?? "",
      tags: record.frontmatter.tags ?? [],
      category: record.frontmatter.category,
      readingTime: record.readingTime,
      wordCount: record.wordCount,
      draft: record.draft || undefined,
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

  for (const record of compiled) {
    const index = chronologicalIndex.get(record.contentPath) ?? 0;
    const previous = chronological[index - 1];
    const next = chronological[index + 1];
    const toRef = (target: CompiledRecord): LinkRef => ({
      title: target.frontmatter.title,
      path: target.contentPath,
      route: target.route,
    });

    const post: CompiledPost = {
      id: record.route.replace(/^\/+/, "") || "index",
      title: record.frontmatter.title,
      path: record.contentPath,
      route: record.route,
      date: record.frontmatter.date,
      updated: record.frontmatter.updated,
      description: record.frontmatter.description ?? "",
      tags: record.frontmatter.tags ?? [],
      category: record.frontmatter.category,
      readingTime: record.readingTime,
      wordCount: record.wordCount,
      draft: record.draft || undefined,
      html: record.html,
      headings: record.headings,
      backlinks: (backlinksMap.get(record.contentPath) ?? []).sort((a, b) =>
        a.title.localeCompare(b.title),
      ),
      prev: previous ? toRef(previous) : undefined,
      next: next ? toRef(next) : undefined,
    };

    const target = path.join(POSTS_DIR, postJsonRelativePath(record.route));
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, JSON.stringify(post));

    // A copy of the raw Markdown enables the read-only "view source" command.
    const sourceTarget = path.join(SOURCE_DIR, record.contentPath.replace(/^\/+/, ""));
    await fs.mkdir(path.dirname(sourceTarget), { recursive: true });
    await fs.writeFile(sourceTarget, record.raw);
  }

  const tree = buildFileTree(compiled.map((record) => record.contentPath));
  await fs.writeFile(
    path.join(GENERATED_DIR, "filesystem.json"),
    JSON.stringify(tree, null, 2),
  );
  await fs.writeFile(
    path.join(GENERATED_DIR, "posts.json"),
    JSON.stringify(allPosts, null, 2),
  );

  const miniSearch = new MiniSearch(SEARCH_OPTIONS);
  miniSearch.addAll(
    compiled.map((record) => ({
      id: record.route.replace(/^\/+/, "") || "index",
      title: record.frontmatter.title,
      text: record.plainText,
      tags: (record.frontmatter.tags ?? []).join(" "),
      description: record.frontmatter.description ?? "",
      category: record.frontmatter.category,
      path: record.contentPath,
      route: record.route,
      date: record.frontmatter.date,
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
      `✓ content built: ${allPosts.length} post(s), ${skippedDrafts.length} draft(s) skipped, ${assetFiles.length} asset(s)`,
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
