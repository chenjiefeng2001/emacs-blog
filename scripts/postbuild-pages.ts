/**
 * Post-build step: turn the single-page Vite output into GitHub Pages friendly
 * static routes.
 *
 *  - dist/<post-route>/index.html for every article (200, refreshable, shareable)
 *  - dist/<directory>/index.html for browsable directories
 *  - dist/search/index.html for the search route
 *  - dist/404.html as a client-side fallback for anything else
 *
 * Each generated entry reuses the same bundle but gets real <title>, meta
 * description, canonical URL, OpenGraph / Twitter tags and JSON-LD.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { SITE } from "../site.config";
import type { FileNode, PostMeta } from "../src/shared/types";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface MetaInput {
  title: string;
  description: string;
  route: string;
  type: "website" | "article";
  date?: string;
  updated?: string;
  tags?: string[];
  noindex?: boolean;
  summary?: string;
}

function injectMeta(html: string, meta: MetaInput): string {
  const pagePath = meta.route === "/" ? "/" : `${meta.route.replace(/\/+$/, "")}/`;
  const canonical = `${SITE.url}${pagePath}`;
  const fullTitle = meta.route === "/" ? `${SITE.title} — ${SITE.description}` : `${meta.title} · ${SITE.title}`;
  const tags: string[] = [
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE.title)}" />`,
    `<meta property="og:type" content="${meta.type}" />`,
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="author" content="${escapeHtml(SITE.author)}" />`,
    `<meta name="emacs-blog:route" content="${escapeHtml(meta.route)}" />`,
  ];

  if (meta.noindex) tags.push(`<meta name="robots" content="noindex" />`);
  if (meta.type === "article") {
    if (meta.date) tags.push(`<meta property="article:published_time" content="${meta.date}" />`);
    if (meta.updated) tags.push(`<meta property="article:modified_time" content="${meta.updated}" />`);
    for (const tag of meta.tags ?? []) {
      tags.push(`<meta property="article:tag" content="${escapeHtml(tag)}" />`);
    }
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: meta.title,
      description: meta.description,
      datePublished: meta.date,
      dateModified: meta.updated ?? meta.date,
      url: canonical,
      author: { "@type": "Person", name: SITE.author },
      keywords: (meta.tags ?? []).join(", "),
    };
    tags.push(
      `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`,
    );
  }
  if (meta.summary) {
    tags.push(
      `<noscript><article><h1>${escapeHtml(meta.title)}</h1><p>${escapeHtml(
        meta.description,
      )}</p><p>${escapeHtml(meta.summary)}</p><p><a href="${escapeHtml(
        canonical,
      )}">Open the interactive version</a></p></article></noscript>`,
    );
  }
  tags.push(`<title>${escapeHtml(fullTitle)}</title>`);

  let out = html.replace(/<title>[\s\S]*?<\/title>/, tags.join("\n    "));
  if (out === html) {
    // No title tag: inject before </head>.
    out = html.replace("</head>", `    ${tags.join("\n    ")}\n  </head>`);
  }
  return out;
}

async function writeRoute(template: string, route: string, meta: MetaInput) {
  const clean = route.replace(/^\/+/, "").replace(/\/+$/, "");
  const dir = clean === "" ? DIST : path.join(DIST, clean);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "index.html"), injectMeta(template, meta), "utf8");
}

function collectDirectories(node: FileNode, routes: string[] = []): string[] {
  if (node.type === "directory" && node.path !== "/") routes.push(node.path);
  for (const child of node.children ?? []) {
    if (child.type === "directory") collectDirectories(child, routes);
  }
  return routes;
}

async function main() {
  const template = await fs.readFile(path.join(DIST, "index.html"), "utf8");
  const posts = JSON.parse(
    await fs.readFile(path.join(DIST, "generated", "posts.json"), "utf8"),
  ) as PostMeta[];
  const filesystem = JSON.parse(
    await fs.readFile(path.join(DIST, "generated", "filesystem.json"), "utf8"),
  ) as FileNode;

  const published = posts.filter((post) => !post.draft);

  for (const post of published) {
    await writeRoute(template, post.route, {
      title: post.title,
      description: post.description || `${post.title} — ${SITE.title}`,
      route: post.route,
      type: "article",
      date: post.date,
      updated: post.updated,
      tags: post.tags,
      summary: `${post.category} · ${post.date} · ${post.readingTime} min read`,
    });
  }

  for (const directory of collectDirectories(filesystem)) {
    await writeRoute(template, directory, {
      title: `Directory ${directory}`,
      description: `Browse ${directory} in ${SITE.title}.`,
      route: directory,
      type: "website",
    });
  }

  await writeRoute(template, "/search", {
    title: "Search",
    description: `Full-text search across ${SITE.title}.`,
    route: "/search",
    type: "website",
    noindex: true,
  });

  // Home page metadata (the template itself is the home entry).
  await fs.writeFile(
    path.join(DIST, "index.html"),
    injectMeta(template, {
      title: SITE.title,
      description: SITE.description,
      route: "/",
      type: "website",
    }),
    "utf8",
  );

  await fs.writeFile(
    path.join(DIST, "404.html"),
    injectMeta(template, {
      title: "Not found",
      description: "This route does not exist in the garden.",
      route: "/404",
      type: "website",
      noindex: true,
    }),
    "utf8",
  );

  // GitHub Pages otherwise runs Jekyll over the artifact.
  await fs.writeFile(path.join(DIST, ".nojekyll"), "", "utf8");

  console.log(
    `[ok] pages generated: ${published.length} article route(s), ${collectDirectories(filesystem).length} directory route(s), search + 404 fallback`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
