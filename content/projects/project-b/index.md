---
title: "Project B"
date: 2026-04-01
description: "An experimental terminal-style dashboard for reading metrics."
tags:
  - project
  - visualization
category: projects
published: true
---

# Project B

A dashboard experiment: render time-series data as a text-mode interface.

## What worked

- Fixed-width layout makes alignment trivial.
- Keyboard navigation is faster than hovering.

## What did not

- Braille-based charts are compact but unreadable at small sizes.
- Color alone cannot encode more than a few series.

## Code sketch

```js
const rows = series.map((value, i) =>
  `${String(i).padStart(3)} ${"#".repeat(Math.round(value))}`,
);
console.log(rows.join("\n"));
```

See [[Project A]].
