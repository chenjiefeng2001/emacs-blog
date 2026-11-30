---
title: "Process Scheduling"
date: 2025-10-01
description: "Scheduling from first principles: run queues, time slices, priority, fairness and the cost of context switches."
tags:
  - operating-systems
  - scheduling
  - notes
category: notes
published: true
---

# Process Scheduling

A scheduler decides which runnable thread gets the CPU next.

## Goals

- **Fairness**: no thread starves.
- **Latency**: interactive work runs soon after it becomes runnable.
- **Throughput**: amortise context-switch cost.
- **Policy**: honour priorities and deadlines.

These goals conflict. Every real scheduler is a compromise.

## A minimal round-robin loop

```c
for (;;) {
    task = dequeue(runqueue);
    task->state = RUNNING;
    switch_to(task);
    enqueue(runqueue, task);
}
```

Real kernels use per-CPU run queues and a load balancer, otherwise a busy CPU
cannot help an idle one.

## Measuring

| Metric | Meaning |
| --- | --- |
| Wait time | runnable but not running |
| Turnaround | arrival to completion |
| Response | arrival to first run |
| Switch cost | cycles to swap address space |

See [[Operating System Fundamentals]] and [Linux Kernel Notes](../../blog/2025/linux-kernel.md).
