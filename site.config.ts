/**
 * Single source of truth for site-wide settings.
 *
 * This file is imported by:
 *  - vite.config.ts (base path, dev server)
 *  - scripts/build-content.ts (asset URLs, RSS / sitemap generation)
 *  - scripts/postbuild-pages.ts (canonical URLs, per-route HTML)
 *
 * It is intentionally Node-only (it reads process.env), so never import it
 * from browser code. The browser derives the base path from
 * `import.meta.env.BASE_URL`.
 */
const rawBase = process.env.SITE_BASE ?? "/emacs-blog/";
const base = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;

export const SITE = {
  /** Absolute, base-prefixed, always ends with a slash. */
  base,
  /** Canonical origin + base path, without a trailing slash. */
  url: (process.env.SITE_URL ?? "https://chenjiefeng2001.github.io/emacs-blog").replace(/\/$/, ""),
  title: "My Digital Garden",
  author: "Jiefeng Chen",
  description:
    "A keyboard-driven personal knowledge environment: an Emacs-inspired blog that runs entirely in the browser.",
  locale: "en",
  /** Used by the title bar. */
  emacsVersion: "GNU Emacs 29.1 (web)",
} as const;

export type SiteConfig = typeof SITE;
