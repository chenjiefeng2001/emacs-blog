---
title: "Operating System Fundamentals"
date: 2025-09-18
description: "A compact map of the concepts that keep showing up in operating systems: processes, virtual memory, files and scheduling."
tags:
  - operating-systems
  - fundamentals
category: blog
published: true
---

# Operating System Fundamentals

An operating system is a resource manager and an abstraction layer. Most of
its job is to make unsafe, shared hardware look like safe, private resources.

## Processes

A process is an address space plus one or more threads of execution. The
kernel keeps a task structure per thread with saved registers, a stack, and a
pointer to the address space.

```rust
struct Task {
    pid: u32,
    state: TaskState,
    registers: Registers,
}
```

## Virtual memory

Each process sees a flat virtual address space. The MMU translates pages using
a multi-level page table; the TLB caches recent translations. Page faults let
the kernel implement demand paging, copy-on-write, and memory-mapped files.

| Level | Typical size |
| --- | --- |
| Page | 4 KiB |
| PMD | 2 MiB |
| PUD | 1 GiB |

## Files

"Everything is a file" is a useful approximation: regular files, directories,
pipes, sockets and devices all expose a file descriptor with `read`, `write`
and `ioctl`.

## Scheduling

Schedulers trade off latency against throughput. Interactive workloads want
short time slices; batch workloads want fewer context switches. See
[[Process Scheduling]] for the details.

## Reading

- [Linux Kernel Notes](../2025/linux-kernel.md)
- [[Process Scheduling]]
