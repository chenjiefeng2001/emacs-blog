import type { AppBuffer, TodoItem } from "@/shared/types";
import { preferenceStore } from "@/stores/preferenceStore";
import { workspaceStore } from "@/stores/workspaceStore";
import { openPath } from "@/runtime/buffer/bufferManager";

export const TODO_FILTERS = ["all", "TODO", "NEXT", "STARTED", "WAITING", "DONE"] as const;

export function effectiveState(
  todo: TodoItem,
  overrides: Record<string, string> = preferenceStore.getState().todoOverrides,
): string {
  return overrides[todo.id] ?? todo.state;
}

export function effectiveTodos(
  todos: TodoItem[] = workspaceStore.getState().todos,
  overrides: Record<string, string> = preferenceStore.getState().todoOverrides,
): TodoItem[] {
  return todos.map((todo) => ({ ...todo, state: effectiveState(todo, overrides) }));
}

export function filteredTodos(
  filter: string,
  todos: TodoItem[] = workspaceStore.getState().todos,
  overrides: Record<string, string> = preferenceStore.getState().todoOverrides,
): TodoItem[] {
  const all = effectiveTodos(todos, overrides);
  if (filter === "all") return all;
  return all.filter((todo) => todo.state === filter);
}

export function todoCounts(todos: TodoItem[] = workspaceStore.getState().todos): Record<string, number> {
  const counts: Record<string, number> = { all: todos.length };
  for (const todo of effectiveTodos(todos)) {
    counts[todo.state] = (counts[todo.state] ?? 0) + 1;
  }
  return counts;
}

export function selectedTodo(buffer: AppBuffer | null): TodoItem | undefined {
  if (!buffer?.todo) return undefined;
  const list = filteredTodos(buffer.todo.filter);
  const index = Math.min(buffer.todo.cursor, Math.max(0, list.length - 1));
  return list[index];
}

export function toggleTodoOverride(todo: TodoItem): string {
  const overrides = preferenceStore.getState().todoOverrides;
  const original =
    workspaceStore.getState().todos.find((entry) => entry.id === todo.id) ?? todo;
  const current = effectiveState(original, overrides);
  const next =
    current === "DONE" ? (original.state === "DONE" ? "TODO" : original.state) : "DONE";
  if (next === original.state) {
    preferenceStore.getState().removeTodoOverride(original.id);
  } else {
    preferenceStore.getState().setTodoOverride(original.id, next);
  }
  return next;
}

export function headingIdForTodo(todo: TodoItem): string {
  const hash = todo.id.indexOf("#");
  return hash >= 0 ? todo.id.slice(hash + 1) : "";
}

export function openTodo(todo: TodoItem): void {
  openPath(todo.path);
  const headingId = headingIdForTodo(todo);
  let attempts = 0;
  const reveal = () => {
    const heading = document.getElementById(headingId);
    if (!heading) {
      attempts += 1;
      if (attempts < 25) window.setTimeout(reveal, 100);
      return;
    }
    heading.scrollIntoView({ behavior: "smooth", block: "start" });
    heading.classList.add("is-highlighted");
    window.setTimeout(() => heading.classList.remove("is-highlighted"), 1600);
  };
  window.setTimeout(reveal, 100);
}

export function cycleTodoFilter(current: string): string {
  const index = TODO_FILTERS.indexOf(current as (typeof TODO_FILTERS)[number]);
  return TODO_FILTERS[(index + 1) % TODO_FILTERS.length];
}
