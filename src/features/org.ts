import type { TodoItem } from "@/shared/types";

/** Toggle one Org section: hide/show following siblings until the next heading. */
export function toggleOrgFold(heading: HTMLElement): boolean {
  const level = Number(heading.dataset.orgLevel ?? "1");
  const folded = heading.dataset.folded === "true";
  const body = heading.closest(".org-body");
  if (!body) return false;

  heading.dataset.folded = String(!folded);
  let sibling = heading.nextElementSibling;
  while (sibling) {
    if (
      sibling instanceof HTMLElement &&
      /^H[1-6]$/.test(sibling.tagName) &&
      Number(sibling.dataset.orgLevel ?? "7") <= level
    ) {
      break;
    }
    if (sibling instanceof HTMLElement) {
      sibling.hidden = !folded;
    }
    sibling = sibling.nextElementSibling;
  }
  return true;
}

/** Fold the section nearest the top of the focused Org view. */
export function toggleFoldAtViewport(): "folded" | "unfolded" | "none" {
  const body = document.querySelector<HTMLElement>(".window-pane.is-focused .org-body");
  const container = body?.closest<HTMLElement>(".buffer-scroll");
  if (!body || !container) return "none";

  const headings = [...body.querySelectorAll<HTMLElement>("[data-org-level]")];
  if (headings.length === 0) return "none";
  const top = container.getBoundingClientRect().top + 12;
  let target = headings[0];
  for (const heading of headings) {
    if (heading.getBoundingClientRect().top <= top + 8) target = heading;
    else break;
  }
  const wasFolded = target.dataset.folded === "true";
  toggleOrgFold(target);
  return wasFolded ? "unfolded" : "folded";
}

/** Reflect local TODO overrides without rebuilding the static HTML. */
export function syncOrgTodoOverrides(
  root: HTMLElement | null,
  todos: TodoItem[],
  overrides: Record<string, string>,
): void {
  if (!root) return;
  const byId = new Map(todos.map((todo) => [todo.id, todo]));
  for (const heading of root.querySelectorAll<HTMLElement>("[data-todo-id]")) {
    const todoId = heading.dataset.todoId;
    if (!todoId) continue;
    const todo = byId.get(todoId);
    const state = overrides[todoId] ?? todo?.state;
    if (!state) continue;
    heading.dataset.todo = state;
    heading.classList.toggle("is-overridden", Boolean(overrides[todoId]));
    const keyword = heading.querySelector<HTMLElement>(".todo-keyword");
    if (keyword) {
      keyword.textContent = state;
      keyword.className = `todo-keyword ${state}`;
    }
  }
}

/** Toggle the TODO state of the heading nearest the viewport top. */
export function todoIdAtViewport(): string | null {
  const body = document.querySelector<HTMLElement>(".window-pane.is-focused .org-body");
  const container = body?.closest<HTMLElement>(".buffer-scroll");
  if (!body || !container) return null;
  const headings = [...body.querySelectorAll<HTMLElement>("[data-todo-id]")];
  if (headings.length === 0) return null;
  const top = container.getBoundingClientRect().top + 12;
  let target = headings[0];
  for (const heading of headings) {
    if (heading.getBoundingClientRect().top <= top + 8) target = heading;
    else break;
  }
  return target.dataset.todoId ?? null;
}
