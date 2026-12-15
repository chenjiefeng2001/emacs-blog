# emacs-blog

An Emacs-inspired personal blog and knowledge environment. It is a **static site**
that runs entirely in the browser: Markdown and Org files live in Git, content is
pre-compiled at build time, and the interaction layer is a small Emacs-like
runtime (buffers, windows, prefix keymaps, named commands, a completing
minibuffer and a read-only virtual filesystem).

- **Live demo:** https://chenjiefeng2001.github.io/emacs-blog/
- **Repository:** https://github.com/chenjiefeng2001/emacs-blog

V2 adds Org-mode notes with TODO management, a relationship graph, PDF/image/code
viewers, an enhanced Dired, metadata search filters and customizable key bindings.

No backend. No database. No tracking.

## Quick start

Requirements: Node.js 22 (see `.nvmrc`) and npm.

```bash
npm install
npm run dev
```

The dev server is served under the GitHub Pages base path by default:
`http://localhost:5173/emacs-blog/`.

`npm run dev` first runs `build:content -- --drafts`, so unpublished drafts are
visible locally (clearly marked `[DRAFT]`). Production builds exclude them from
the filesystem, post index, search index, RSS, sitemap and per-route HTML.

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Generate content (with drafts) and start Vite |
| `npm run build:content` | Compile Markdown + Org, TODO/graph/code indices, RSS and sitemap |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest (runtime, keymap, tokenizer, graph, TODO, Dired, search) |
| `npm run build` | Content + typecheck + Vite build + per-route HTML |
| `npm run preview` | Preview the production build |

## Writing content

Add Markdown files under `content/`. Every article needs frontmatter:

```yaml
---
title: "Hello World"
date: 2026-01-15
updated: 2026-01-20          # optional
description: "One sentence."  # optional
tags: [intro, personal]      # optional
category: blog               # required
published: true              # required
# slug: custom-url-segment  # optional
---
```

- File path → route: `content/blog/2026/hello.md` → `/blog/2026/hello`.
- `README.md` maps to `/readme`; `index.md` maps to its directory.
- `published: false` is a draft. Drafts are only included with `--drafts`.
- `[[Wiki Links]]` resolve by title or file basename; unresolved links are shown
  with a warning style.
- Relative Markdown links are rewritten to app routes; relative images are
  copied to `public/generated/files/` and rewritten to base-aware URLs.
- Code blocks are highlighted at build time; math is rendered with KaTeX.
- Backlinks, reading time, headings/outline, previous/next links and raw source
  copies are generated automatically.

### Org-mode notes

Add `.org` files under `content/` with Org keywords (or optional YAML
frontmatter):

```org
#+TITLE: Garden Tasks
#+DATE: 2026-11-15
#+CATEGORY: notes
#+FILETAGS: :org:garden:
#+PUBLISHED: true

* TODO Build the next version :release:
DEADLINE: <2026-12-20 Sun>
* DONE Ship the previous version
```

- TODO keywords: `TODO NEXT STARTED WAITING SOMEDAY DONE`.
- Headings, tags, priorities, scheduled/deadline/closed timestamps, code blocks,
  quotes, lists and `[[file:...]]` / `[[Title]]` links are supported.
- Clicking a heading folds its section; `TAB` folds the section at the viewport.
- TODO items are extracted into `todos.json` and the `*TODO*` buffer. Toggling a
  task stores a **local override** in this browser; Git remains the source of
  truth. `M-x clear-todo-overrides` discards local changes.
- Org and Markdown posts share routes, search, backlinks and the graph.

### Attachments

Non-document files under `content/` are copied to `public/generated/files/` and
appear in Dired/find-file:

- PDF → browser PDF viewer (`M-x open-asset-external` opens a new tab).
- Images → zoomable image browser (`+`, `-`, `0`, `o`).
- Text/code → syntax-highlighted code reader with line numbers and soft wrap;
  code is highlighted at build time and written to `generated/code/`.

## Knowledge tools

| Command | Purpose |
| --- | --- |
| `M-x list-todos` | Aggregated TODO list with state filters and local toggles |
| `M-x open-graph` | Relationship graph of articles and notes |
| `M-x graph-current-buffer` | Direct neighbourhood of the current note/article |
| `M-x customize-keymap` | Rebind global keys; overrides persist in localStorage |
| `M-x search-blog` | Full-text search with metadata filters |

Search filters can be mixed with free text: `tag:linux`, `category:notes`,
`type:org` / `type:markdown`, `is:todo`. CJK text is indexed with bigrams, so
Chinese queries work without a dictionary.

Dired is read-only but richer: file type, size and modification date; sort by
name/date/size; show hidden files; filter; mark entries; copy paths; open marked
entries as buffers; open an entry in another window.

Keymap overrides are stored per browser and applied before the first key event.
`M-x` cannot be unbound, because it is the recovery path if another binding goes
wrong.

## URL design

The URL represents the focused window's primary buffer:

| URL | Buffer |
| --- | --- |
| `/` | `*Dashboard*` |
| `/blog/2026/hello-world/` | the article buffer |
| `/about/` | a directory buffer |
| `/search/?q=kernel` | search results |
| `/search/?tag=linux` | a tag listing |

URLs end with a slash because GitHub Pages serves directory-style `index.html`
entries; this avoids a redirect on refresh and keeps canonicals stable.

`urlSync.ts` (no React Router) pushes/replaces history when the primary buffer
changes and restores the buffer on `popstate`. The build emits real static HTML
for every article, directory and the search route, plus `404.html` as a fallback,
so refresh and direct links work on GitHub Pages.

## Keyboard

| Key | Command |
| --- | --- |
| `M-x` or `Esc x` | Execute command |
| `C-g` | Cancel |
| `C-x C-f` | Find file |
| `C-x d` | List directory (Dired) |
| `C-x b` | Switch buffer |
| `C-x C-b` | List buffers |
| `C-x k` | Kill buffer |
| `C-x 2 / 3` | Split below / right |
| `C-x o` | Other window |
| `C-x 0 / 1` | Delete window / others |
| `C-x r m` | Bookmark article |
| `C-x r b` | Jump to bookmark |
| `C-x r l` | List bookmarks |
| `C-x C-s` | Save workspace |
| `C-h C-h` / `C-h ?` | Help |
| `C-h k / b / m / a / f` | Describe key/bindings/mode, apropos, describe command |
| `f` (Markdown/Org) | Follow link by hint |
| `TAB` (Markdown) | Toggle outline |
| `TAB` (Org) | Fold/unfold section |
| `C-c C-t` (Org) | Toggle TODO at point locally |
| `t` (TODO buffer) | Toggle selected task locally |
| `f` (TODO buffer) | Cycle state filter |
| `s` / `h` / `m` (Dired) | Sort / hidden files / mark |
| `C` / `O` (Dired) | Copy marked paths / open marked as buffers |
| `r` / `d` (Keymap) | Rebind / unbind selected binding |
| `R` (Keymap) | Reset all key bindings |
| `j` / `k` | Scroll line |
| `C-v` / `M-v` | Scroll page down / up |
| `h` `l` `w` `e` `b` | Vim-style char/word motion in source buffers |
| `0` / `$` | Beginning / end of line (source buffers) |
| `n` / `p` | Move in listings, results, directories, graph, TODO |

`Esc` is a Meta prefix, so `Esc x` always works even where the OS swallows
`Option`/`Alt`. The keymap reads `event.code` for Meta combinations, which fixes
macOS Option+letter dead keys. IME composition is ignored.

Unbound keys and commands invoked in the wrong buffer always explain
themselves in the echo area (`<key> is undefined`, `Not in Dired`, …); nothing
fails silently.

### Spacemacs leader

`SPC` is the leader, exactly as in Spacemacs. While a prefix is pending, a
which-key panel at the bottom lists every continuation (groups are marked `+`);
click an entry or type the key. `SPC m` exposes buffer-local commands.

| Key | Command |
| --- | --- |
| `SPC SPC` | Execute command (`M-x`) |
| `SPC f f` / `SPC f d` | Find file / Dired |
| `SPC b b` / `SPC b l` | Switch / list buffers |
| `SPC s s` / `SPC s g` | Search garden / by tag |
| `SPC w s` / `SPC w v` | Split below / right |
| `SPC t t` / `SPC t m` | Toggle theme / menu bar |
| `SPC t l` | Toggle line truncation (`toggle-truncate-lines`) |
| `SPC t a` | Toggle terminal boot animation mask (`toggle-boot-animation`) |
| `SPC t n` | Toggle line numbers (`display-line-numbers-mode`) |
| `SPC h h` / `SPC h k` | Help / describe key |
| `SPC g g` / `SPC g t` | Graph / TODO list |
| `SPC q s` / `SPC q q` | Save session / save and exit |

## Architecture

```
content/            Markdown, Org notes and attachments (source of truth)
scripts/
  build-content.ts  MD/Org → HTML, TOC, TODO, backlinks, graph, code index,
                    search index, RSS, sitemap
  postbuild-pages.ts static route HTML + 404 fallback
src/
  runtime/          Framework-free core: VFS, buffers, windows, commands,
                    keymaps, minibuffer, modes, URL sync
  stores/           Vanilla Zustand stores (single source of truth) + persistence
  commands/         Named commands; every feature is reachable through M-x
  content/          Generated-data loaders, search, selectors
  features/         Higher-level actions shared by commands and views
  components/       Emacs chrome (title/menu/buffer line, panes, mode line,
                    messages, minibuffer, which-key)
  views/            Dashboard, article/Org reader, Dired, search, listing, help,
                    TODO, graph, PDF, image, code, keymap editor
  shared/           Types, path utilities, CJK-aware tokenizer, file classification
  styles/           Themes + layout/typography
```

Key decisions:

1. **Content and runtime are separate.** Markdown is data; React renders state.
2. **Buffers are first-class.** Articles, directories, search, help, messages
   and listings are all buffers.
3. **Commands are the only entry point.** Key bindings, the menu bar and mouse
   clicks all execute the same `CommandRegistry` entries.
4. **Windows are a binary tree.** Splits replace leaves; closing replaces a split
   with its sibling. Scroll memory is per window per buffer.
5. **Vanilla Zustand is the single source of truth.** Runtime modules contain
   logic, not duplicate state; React subscribes with tiny hooks.
6. **Everything expensive happens at build time.** The browser ships no
   remark/rehype/Shiki runtime; it fetches pre-rendered article JSON and a
   MiniSearch index.
7. **Search is CJK-aware.** ASCII terms are tokenized normally; CJK runs are
   indexed as unigrams + bigrams with the same tokenizer on both sides.
8. **Org is compiled, not interpreted at runtime.** `uniorg` runs only in the
   build; the browser receives the same pre-rendered JSON shape as Markdown.
9. **Local knowledge state never writes to Git.** TODO overrides, key bindings,
   bookmarks, history and reading positions live in localStorage.

## Deployment

The workflow at `.github/workflows/deploy.yml` builds and deploys on push to
`main`. The repository's Pages source is set to **GitHub Actions**, so no
manual step is needed after the first push.

The workflow derives `SITE_BASE` and `SITE_URL` from the repository name, so it
works for both project pages (`/<repo>/`) and user pages (`/`). This repository
is published as a project page at
https://chenjiefeng2001.github.io/emacs-blog/ . For a custom domain, set
`SITE_BASE=/` and `SITE_URL=https://<your-domain>` in the build environment.

`.github/workflows/ci.yml` runs the typecheck, tests and production build on
every push and pull request.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks and issue reports.

## Accessibility / normal visitors

The Emacs layer is additive, not a toll booth. Every command shown in help or on
the dashboard is a real button; the menu bar exposes discoverable actions with
shortcut hints; articles include breadcrumbs, an outline button, tag chips,
previous/next links and backlinks. Mobile keeps the same single-pane layout,
horizontally scrollable tabs, menu bar and minibuffer instead of a separate
bottom toolbar.

## License

Code is licensed under the MIT License (see [LICENSE](LICENSE)). Sample content
is published by the author.
