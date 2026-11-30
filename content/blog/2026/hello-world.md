---
title: "Hello World"
date: 2026-01-15
updated: 2026-01-20
description: "A first article: why this site is an Emacs-inspired knowledge environment instead of a conventional blog."
tags:
  - introduction
  - personal
  - emacs
category: blog
published: true
---

# Hello World

Welcome to my personal knowledge environment. This is not a conventional blog
theme with a terminal skin: the whole site is a small Emacs-like runtime that
happens to render Markdown.

## Why Emacs?

Emacs is interesting because its interface is made of a few composable ideas:

- **Buffers** hold content. A buffer is not a file.
- **Windows** are viewports into buffers. The same buffer can be shown twice.
- **Commands** are named actions. Every key binding is just a shortcut.
- **The minibuffer** asks for input and completes it.

This site implements those ideas in the browser. You can open articles, split
the screen, switch buffers and run commands with `M-x` — without a backend.

> Reading is still the point. The keyboard interface should disappear when you
> are actually reading.

![A window tree rendered as a diagram](./assets/window-tree.svg)

## A small code sample

```python
def hello(name: str = "World") -> None:
    print(f"Hello, {name}!")
```

## Math

Inline math works, for example $O(n \log n)$ for a merge sort. Display math too:

$$
T(n) = 2T\left(\frac{n}{2}\right) + O(n) = O(n \log n)
$$

## Where to go next

- [Linux Kernel Notes](../2025/linux-kernel.md) — a longer technical article.
- [Operating System Fundamentals](../2025/os-fundamentals.md)
- [[Rust Notes]] — a wiki-style link into the notes tree.
- [[A note that does not exist]] should look visibly unresolved.

| Feature | Status |
| --- | --- |
| Buffers | yes |
| Windows | yes |
| Minibuffer | yes |
| Time travel | no |

[^1]: Footnotes are supported through GitHub Flavored Markdown.

A footnote reference[^1] shows how the reading view handles structured content.
