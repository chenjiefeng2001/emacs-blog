---
title: "Building a Keyboard-First UI"
date: 2024-12-05
description: "Lessons from implementing prefix keymaps, an asynchronous minibuffer and a split-window tree on the web."
tags:
  - frontend
  - react
  - interaction-design
category: blog
published: true
---

# Building a Keyboard-First UI

A keyboard-first interface is mostly about *state*: what does the next key
mean, and where is the user looking?

## Prefix keys are a state machine

`C-x` is not a shortcut. It is a prefix that changes the interpretation of the
next key. Implement it as a pending sequence, not as a timer.

```ts
function dispatch(sequence: string[]) {
  if (isPrefix(sequence)) return { pending: sequence };
  if (isCommand(sequence)) return { command: lookup(sequence) };
  return { error: "undefined" };
}
```

## The minibuffer is an API

Commands should not build their own input UIs. One asynchronous primitive,
`completingRead`, is enough for file paths, buffer names, tags and search
queries.

## Windows are a tree

Splitting a window replaces a leaf with a split node. Closing a window
replaces a split with its remaining child. Everything else — traversal,
focus, ratios — follows from that invariant.

> If the runtime is correct, the UI is just a projection of it.
