import { beforeEach, describe, expect, it } from "vitest";
import type { TodoItem } from "@/shared/types";
import { preferenceStore } from "@/stores/preferenceStore";
import {
  effectiveState,
  effectiveTodos,
  filteredTodos,
  todoCounts,
  toggleTodoOverride,
} from "@/features/todos";

function todo(id: string, state: string): TodoItem {
  return {
    id: `/notes/org/garden#${id}`,
    route: "/notes/org/garden",
    path: "/notes/org/garden.org",
    title: id,
    state,
    tags: [],
  };
}

const todos = [todo("a", "TODO"), todo("b", "NEXT"), todo("c", "DONE")];

beforeEach(() => {
  preferenceStore.getState().clearTodoOverrides();
});

describe("local TODO management", () => {
  it("toggles whatever is not done to DONE and restores the original state", () => {
    const next = todo("b", "NEXT");
    expect(toggleTodoOverride(next)).toBe("DONE");
    expect(preferenceStore.getState().todoOverrides["/notes/org/garden#b"]).toBe("DONE");
    expect(effectiveState(next)).toBe("DONE");

    expect(toggleTodoOverride(next)).toBe("NEXT");
    expect(preferenceStore.getState().todoOverrides["/notes/org/garden#b"]).toBeUndefined();
    expect(effectiveState(next)).toBe("NEXT");
  });

  it("reopens a DONE task and restores DONE on the second toggle", () => {
    const done = todo("c", "DONE");
    expect(toggleTodoOverride(done)).toBe("TODO");
    expect(effectiveState(done)).toBe("TODO");
    expect(toggleTodoOverride(done)).toBe("DONE");
    expect(preferenceStore.getState().todoOverrides["/notes/org/garden#c"]).toBeUndefined();
  });

  it("computes counts and filters over effective states", () => {
    preferenceStore.getState().setTodoOverride("/notes/org/garden#a", "DONE");
    const effective = effectiveTodos(todos);
    expect(effective.find((entry) => entry.id === "/notes/org/garden#a")?.state).toBe("DONE");
    expect(filteredTodos("DONE", todos).map((entry) => entry.id)).toEqual([
      "/notes/org/garden#a",
      "/notes/org/garden#c",
    ]);
    const counts = todoCounts(todos);
    expect(counts.all).toBe(3);
    expect(counts.DONE).toBe(2);
    expect(counts.NEXT).toBe(1);
  });

  it("clears all overrides", () => {
    preferenceStore.getState().setTodoOverride("/notes/org/garden#a", "DONE");
    preferenceStore.getState().clearTodoOverrides();
    expect(preferenceStore.getState().todoOverrides).toEqual({});
  });
});
