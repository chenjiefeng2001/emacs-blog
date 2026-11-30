---
title: "Rust Notes"
date: 2025-07-22
description: "Ownership, borrowing and the type system: notes collected while learning Rust."
tags:
  - rust
  - programming
  - notes
category: notes
published: true
---

# Rust Notes

Rust's central bet is that memory safety can be checked at compile time
without a garbage collector.

## Ownership

Every value has exactly one owner. When the owner goes out of scope the value
is dropped. Moves transfer ownership; clones copy explicitly.

```rust
fn main() {
    let s = String::from("hello");
    takes(s);
    // println!("{s}"); // error: s was moved
}

fn takes(s: String) {
    println!("{s}");
}
```

## Borrowing

References borrow a value without taking ownership. At any time you may have
either any number of shared references or exactly one mutable reference.

```rust
fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}
```

## Error handling

`Result<T, E>` makes failure part of the type. The `?` operator propagates
errors and converts them with `From`.

## Traits

Traits are the unit of generic abstraction. Blanket implementations keep
libraries composable.

> If it compiles, it usually does not leak memory — but it can still deadlock.

Related: [Building a Keyboard-First UI](../../blog/2024/building-keyboard-first-ui.md).
