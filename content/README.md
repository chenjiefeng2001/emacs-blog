---
title: "README"
date: 2026-01-01
description: "About this garden: what it is, how it is built, and how to navigate it."
tags:
  - meta
category: meta
published: true
---

# My Digital Garden

This site is a personal blog and a small knowledge environment. It is built
from Markdown files in a Git repository and deployed as a static site.

## Start here

- [[Profile]]
- [[Hello World]]
- [[Reading List]]
- [[Project A]]

## How it works

The site pre-renders every article at build time: Markdown becomes HTML, code
blocks are highlighted with Shiki, and formulas are rendered with KaTeX. The
browser only loads the compiled article JSON and a search index.

The interaction layer is an Emacs-like runtime:

| Concept | Implementation |
| --- | --- |
| Buffer | articles, directories, search results, help |
| Window | a leaf in a binary split tree |
| Command | named action executed by `M-x` |
| Minibuffer | asynchronous completion |
| Filesystem | read-only view of `content/` |

Press `C-h` for the help system, or `M-x` to list every command.

## Colophon

React 19, TypeScript, Vite, Zustand, MiniSearch, unified/remark/rehype.
No backend, no database, no tracking.
