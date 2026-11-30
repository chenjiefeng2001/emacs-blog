/** Browser-facing app metadata (kept in sync with site.config.ts). */
export const APP = {
  title: "My Digital Garden",
  author: "Your Name",
  description:
    "A keyboard-driven personal knowledge environment: an Emacs-inspired blog that runs entirely in the browser.",
  emacsVersion: "GNU Emacs 29.1 (web)",
  repository: "your-username/emacs-blog",
  firstVisitKey: "emacs-blog:seen:v1",
} as const;
