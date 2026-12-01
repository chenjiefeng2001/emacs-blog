import { useEffect, useRef } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { usePreferences, useWorkspace } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import { patchTodoBuffer } from "@/runtime/buffer/bufferManager";
import {
  filteredTodos,
  openTodo,
  todoCounts,
  toggleTodoOverride,
  TODO_FILTERS,
} from "@/features/todos";

export function TodoView({ buffer }: { buffer: AppBuffer }) {
  const todos = useWorkspace((state) => state.todos);
  const overrides = usePreferences((state) => state.todoOverrides);
  const filter = buffer.todo?.filter ?? "all";
  const list = filteredTodos(filter, todos, overrides);
  const counts = todoCounts(todos);
  const cursor = Math.min(buffer.todo?.cursor ?? 0, Math.max(0, list.length - 1));
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor, filter, list.length]);

  const localCount = Object.keys(overrides).length;
  const openCount = (counts.all ?? 0) - (counts.DONE ?? 0);

  return (
    <div className="view todo-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">*TODO*</h2>
          <p className="view-subtitle">
            {todos.length} task(s) across Org notes · {openCount} open ·{" "}
            {localCount} local override(s)
          </p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("toggle-todo")}>
            Toggle selected
          </button>
          <button type="button" onClick={() => runCommand("clear-todo-overrides")}>
            Clear overrides
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            Close
          </button>
        </div>
      </header>

      <div className="todo-filters">
        {TODO_FILTERS.map((state) => (
          <button
            type="button"
            key={state}
            className={`todo-filter ${filter === state ? "is-active" : ""}`}
            onClick={() => runCommand("set-todo-filter", [state])}
          >
            {state === "all" ? "All" : state}
            <span>{state === "all" ? todos.length : counts[state] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="todo-list" ref={listRef}>
        {list.map((todo, index) => (
          <div
            key={todo.id}
            data-selected={index === cursor}
            className={`todo-row ${index === cursor ? "is-selected" : ""} ${
              todo.state === "DONE" ? "is-done" : ""
            }`}
            onMouseDown={() => patchTodoBuffer(buffer.id, { cursor: index })}
          >
            <button
              type="button"
              className={`todo-state state-${todo.state.toLowerCase()}`}
              aria-label={`${todo.state}: toggle ${todo.title}`}
              onClick={() => {
                const next = toggleTodoOverride(todo);
                workspaceStore.getState().pushMessage(`${todo.title} → ${next}`, "success");
              }}
            >
              {todo.state}
            </button>
            <button
              type="button"
              className="todo-main todo-open-main"
              onClick={() => openTodo(todo)}
            >
              <span className="todo-title">{todo.title}</span>
              <span className="todo-meta">
                <code>{todo.path}</code>
                {todo.deadline && <span className="todo-date">⏰ {todo.deadline}</span>}
                {todo.scheduled && <span className="todo-date">▶ {todo.scheduled}</span>}
              </span>
              {todo.tags.length > 0 && (
                <span className="todo-tags">
                  {todo.tags.map((tag) => (
                    <span className="tag-chip tag-chip-sm" key={tag}>
                      #{tag}
                    </span>
                  ))}
                </span>
              )}
            </button>
            <span className="todo-open">RET</span>
          </div>
        ))}
        {list.length === 0 && (
          <div className="empty-state">
            No tasks in this state. Add TODO headings to an Org note or press{" "}
            <kbd>f</kbd> to change the filter.
          </div>
        )}
      </div>

      <footer className="view-footer">
        <span>
          <kbd>n</kbd>/<kbd>p</kbd> move · <kbd>RET</kbd> open · <kbd>t</kbd> toggle ·{" "}
          <kbd>f</kbd> filter · <kbd>c</kbd> clear
        </span>
        <span>
          Local overrides never modify the Git source
          {localCount > 0 ? ` · ${localCount} active` : ""}
        </span>
      </footer>
    </div>
  );
}
