import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { usePreferences, useWorkspace } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import {
  filteredTodos,
  openTodo,
  todoCounts,
  toggleTodoOverride,
  TODO_FILTERS,
} from "@/features/todos";
import {
  EmacsInteractiveList,
  type EmacsListRow,
} from "@/components/emacs/EmacsInteractiveList";
import { CommandIcon } from "@/components/Icon";

export function TodoView({
  buffer,
  focused,
}: {
  buffer: AppBuffer;
  focused: boolean;
}) {
  const todos = useWorkspace((state) => state.todos);
  const overrides = usePreferences((state) => state.todoOverrides);
  const filter = buffer.todo?.filter ?? "all";
  const list = filteredTodos(filter, todos, overrides);
  const counts = todoCounts(todos);
  const cursor = Math.min(buffer.todo?.cursor ?? 0, Math.max(0, list.length - 1));

  const localCount = Object.keys(overrides).length;
  const openCount = (counts.all ?? 0) - (counts.DONE ?? 0);

  const rows: EmacsListRow[] = list.map((todo, index) => ({
    key: todo.id,
    className: `todo-line ${todo.state === "DONE" ? "is-done" : ""}`,
    ariaLabel: `${todo.state}: ${todo.title}`,
    preview: `${todo.state} ${todo.title} · ${todo.path}${
      todo.deadline ? ` · deadline ${todo.deadline}` : ""
    }${todo.scheduled ? ` · scheduled ${todo.scheduled}` : ""}`,
    prefix: (
      <button
        type="button"
        className={`todo-state state-${todo.state.toLowerCase()}`}
        aria-label={`${todo.state}: toggle ${todo.title}`}
        onClick={(event) => {
          event.stopPropagation();
          const next = toggleTodoOverride(todo);
          workspaceStore.getState().pushMessage(`${todo.title} → ${next}`, "success");
        }}
      >
        {todo.state}
      </button>
    ),
    onActivate: () => openTodo(todo),
    columns: [
      { content: todo.title, className: "todo-title" },
      { content: todo.path, width: "28ch", className: "todo-path" },
      {
        content: todo.tags.map((tag) => `#${tag}`).join(" "),
        width: "16ch",
        className: "todo-tags",
      },
      {
        content: todo.deadline
          ? `⏰ ${todo.deadline}`
          : todo.scheduled
            ? `▶ ${todo.scheduled}`
            : "",
        width: "12ch",
        className: "todo-date",
      },
    ],
  }));

  return (
    <div className="view todo-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">*TODO*</h2>
          <p className="view-subtitle">
            {todos.length} task(s) across Org notes · {openCount} open · {localCount} local
            override(s)
          </p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("toggle-todo")}>
            <CommandIcon command="toggle-todo" />
            Toggle selected
          </button>
          <button type="button" onClick={() => runCommand("clear-todo-overrides")}>
            <CommandIcon command="clear-todo-overrides" />
            Clear overrides
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
            Close
          </button>
        </div>
      </header>

      <div className="todo-filters" aria-label="TODO filters">
        {TODO_FILTERS.map((state) => (
          <button
            type="button"
            key={state}
            className={`todo-filter ${filter === state ? "is-active" : ""}`}
            onClick={() => runCommand("set-todo-filter", [state])}
          >
            [{state === "all" ? "ALL" : state} {state === "all" ? todos.length : counts[state] ?? 0}]
          </button>
        ))}
      </div>

      <EmacsInteractiveList
        rows={rows}
        cursor={cursor}
        focused={focused}
        ariaLabel="TODO items"
        className="todo-list"
        emptyText={
          <>No tasks in this state. Add TODO headings to an Org note or press f to change the filter.</>
        }
      />

      <footer className="view-footer">
        <span>n/p move · RET open · t toggle · f filter · c clear</span>
        <span>
          Local overrides never modify the Git source
          {localCount > 0 ? ` · ${localCount} active` : ""}
        </span>
      </footer>
    </div>
  );
}
