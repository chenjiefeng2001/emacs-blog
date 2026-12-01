import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { workspaceStore } from "@/stores/workspaceStore";
import { toggleTodoOverride } from "@/features/todos";
import { todoIdAtViewport, toggleFoldAtViewport } from "@/features/org";

export function registerOrgCommands(registry: CommandRegistry): void {
  registry.register({
    name: "org-toggle-fold",
    description: "Fold or unfold the Org section at the top of the view",
    run() {
      const result = toggleFoldAtViewport();
      workspaceStore
        .getState()
        .pushMessage(
          result === "none" ? "No Org section at point" : `Section ${result}`,
          result === "none" ? "hint" : "info",
        );
    },
  });

  registry.register({
    name: "org-toggle-todo",
    description: "Toggle the TODO state at point (stored locally)",
    run() {
      const todoId = todoIdAtViewport();
      if (!todoId) {
        workspaceStore.getState().pushMessage("No TODO heading at point", "hint");
        return;
      }
      const todo = workspaceStore.getState().todos.find((entry) => entry.id === todoId);
      if (!todo) {
        workspaceStore.getState().pushMessage("TODO item not found", "error");
        return;
      }
      const next = toggleTodoOverride(todo);
      workspaceStore.getState().pushMessage(`TODO → ${next} (local override)`, "success");
    },
  });
}
