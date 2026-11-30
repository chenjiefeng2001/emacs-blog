---
title: "Project A"
date: 2026-03-10
updated: 2026-05-02
description: "A static site generator with incremental builds, written to understand build graphs."
tags:
  - project
  - build-systems
  - typescript
category: projects
published: true
---

# Project A

A small static site generator that computes a content-addressed build graph.

## Goals

- Incremental rebuilds that are actually correct.
- No global mutable state between builds.
- A readable dependency graph.

## Architecture

```text
content/ ──► parse ──► graph ──► render ──► dist/
                │          │
                └── cache ─┘
```

Each node stores a hash of its inputs. A node is rebuilt only if its hash or
one of its dependencies changed.

## Results

| Metric | Before | After |
| --- | --- | --- |
| Cold build | 4.2s | 3.9s |
| Incremental (1 file) | 4.2s | 0.14s |

## Links

- [Design notes](./design.md)
- [[Rust Notes]]

```ts
export interface Node {
  id: string;
  hash: string;
  deps: string[];
}
```
