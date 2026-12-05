import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { ensureTodo, getCurrentBuffer, patchTodoBuffer, showBuffer } from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  cycleTodoFilter,
  filteredTodos,
  selectedTodo,
  TODO_FILTERS,
  toggleTodoOverride,
} from "@/features/todos";

export function registerTodoCommands(registry: CommandRegistry): void {
  registry.register({
    name: "list-todos",
    description: "List TODO items extracted from Org notes",
    run() {
      showBuffer(ensureTodo());
      workspaceStore.getState().pushMessage("TODO list", "info");
    },
  });

  registry.register({
    name: "toggle-todo",
    description: "Toggle the selected TODO item locally",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer || buffer.type !== "todo") {
        workspaceStore.getState().pushMessage("Not in the TODO list", "hint");
        return;
      }
      const todo = selectedTodo(buffer);
      if (!todo) {
        workspaceStore.getState().pushMessage("No task at point", "hint");
        return;
      }
      const next = toggleTodoOverride(todo);
      workspaceStore.getState().pushMessage(`${todo.title} → ${next}`, "success");
    },
  });

  registry.register({
    name: "cycle-todo-filter",
    description: "Cycle the TODO state filter",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.todo) {
        workspaceStore.getState().pushMessage("Not in the TODO list", "hint");
        return;
      }
      const next = cycleTodoFilter(buffer.todo.filter);
      patchTodoBuffer(buffer.id, { filter: next, cursor: 0 });
      workspaceStore.getState().pushMessage(`TODO filter: ${next}`, "info");
    },
  });

  registry.register({
    name: "set-todo-filter",
    description: "Set the TODO state filter",
    args: [{ name: "state", prompt: `Filter (${TODO_FILTERS.join("/")}): `, kind: "text" }],
    run(args) {
      const buffer = getCurrentBuffer();
      if (!buffer?.todo) {
        workspaceStore.getState().pushMessage("Not in the TODO list", "hint");
        return;
      }
      const requested = (args[0] ?? "all").trim().toUpperCase();
      if (!TODO_FILTERS.includes(requested as (typeof TODO_FILTERS)[number])) {
        workspaceStore
          .getState()
          .pushMessage(
            `Unknown TODO filter: ${args[0] ?? ""} (expected ${TODO_FILTERS.join(", ")})`,
            "error",
          );
        return;
      }
      const filter = requested;
      patchTodoBuffer(buffer.id, { filter, cursor: 0 });
      workspaceStore.getState().pushMessage(`TODO filter: ${filter}`, "info");
    },
  });

  registry.register({
    name: "clear-todo-overrides",
    description: "Discard local TODO state overrides",
    run() {
      preferenceStore.getState().clearTodoOverrides();
      workspaceStore.getState().pushMessage("Local TODO overrides cleared", "success");
    },
  });

  registry.register({
    name: "todo-stats",
    description: "Show TODO counts",
    run() {
      const todos = workspaceStore.getState().todos;
      const open = filteredTodos("TODO", todos).length;
      workspaceStore
        .getState()
        .pushMessage(`${open} open / ${todos.length} total task(s)`, "info");
    },
  });
}
