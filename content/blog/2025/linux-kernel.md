---
title: "Linux Kernel Notes"
date: 2025-11-02
updated: 2025-12-14
description: "Working notes on the Linux kernel: boot flow, scheduling, memory management and the system call boundary."
tags:
  - linux
  - kernel
  - operating-systems
  - notes
category: blog
published: true
---

# Linux Kernel Notes

These are working notes, not a textbook. They are organised so that each
section can be read independently and linked from elsewhere in the garden.

## Boot flow

1. Firmware (UEFI) loads the bootloader.
2. The bootloader loads `vmlinuz` and an initramfs.
3. The kernel decompresses itself, sets up page tables and enters
   `start_kernel()`.
4. `init` (or `systemd`) takes over as PID 1.

The boundary between architecture-specific setup and generic kernel code is
mostly `arch/x86/kernel/head_64.S` followed by `init/main.c`.

## Scheduling

The Completely Fair Scheduler (CFS) tracks virtual runtime per task in a
red-black tree. Lower `vruntime` means "has received less CPU", so the
leftmost node is the next task to run.

```c
struct sched_entity {
    struct load_weight load;
    struct rb_node run_node;
    u64 vruntime;
};
```

Real-time tasks use a different class and always preempt CFS tasks. Since
Linux 6.6, EEVDF has largely replaced CFS's picking logic while keeping the
same scheduler class structure.

## Memory management

- Physical pages are described by `struct page`.
- `buddy allocator` handles power-of-two page blocks.
- `SLUB` sits on top for small kernel objects.
- Page reclaim is driven by watermarks (`min`, `low`, `high`).

See also [Operating System Fundamentals](./os-fundamentals.md#virtual-memory)
for the user-space view.

## System calls

A syscall is a controlled transition from user mode to kernel mode. On x86-64
the `syscall` instruction enters `entry_SYSCALL_64`, saves registers, and
dispatches through the syscall table.

```asm
mov rax, 1          ; sys_write
mov rdi, 1          ; stdout
lea rsi, [msg]      ; buffer
mov rdx, 13         ; length
syscall
```

## Further reading

- [[Operating System Fundamentals]]
- [[Process Scheduling]]
- [The Linux Kernel documentation](https://docs.kernel.org/)
