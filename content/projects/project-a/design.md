---
title: "Project A — Design Notes"
date: 2026-03-12
description: "Why the build graph is content-addressed, and where the design gives up."
tags:
  - project
  - design
category: projects
published: true
---

# Design Notes

## Content addressing

A node's identity is the hash of its inputs, not its path. This makes caching
trivial: the same content always produces the same output.

Trade-off: changing an input invalidates every dependent node, even if the
output would be byte-identical. For a blog-sized project that is acceptable.

## Where it gives up

- No parallel scheduling across machines.
- No remote cache.
- Plugins can lie about their dependencies.

Back to [Project A](./index.md).
