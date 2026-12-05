import { workspaceStore } from "@/stores/workspaceStore";
import { getCurrentBuffer } from "@/runtime/buffer/bufferManager";
import { effectivePoint, getFocusedLeaf, rememberWindowPoint } from "@/runtime/window/windowManager";
import {
  foldedRanges,
  parseArticleSource,
  toggleFoldKey,
  type ArticleLine,
} from "@/features/articleBuffer";

function articleContext() {
  const buffer = getCurrentBuffer();
  if (!buffer) return null;
  if (buffer.type !== "markdown" && buffer.type !== "org") return null;
  if (!buffer.source) return null;
  const lines = parseArticleSource(buffer.source, {
    format: buffer.type,
    todos: buffer.post?.todos,
  });
  const point = effectivePoint(getFocusedLeaf()?.id, buffer).cursor;
  const heading =
    lines.find((line) => line.index === point && line.foldKey) ??
    [...lines].reverse().find((line) => line.kind === "heading" && line.index <= point);
  return { buffer: { ...buffer, cursor: point }, lines, heading };
}

/** Fold or unfold the section at point (the enclosing heading if needed). */
export function toggleFoldAtViewport(): "folded" | "unfolded" | "none" {
  const context = articleContext();
  const heading = context?.heading;
  if (!context || !heading?.foldKey) return "none";
  const { buffer, lines } = context;
  const key = heading.foldKey;
  const folds = buffer.folds ?? [];
  const next = toggleFoldKey(folds, key);
  const folded = next.includes(key);
  const point = effectivePoint(getFocusedLeaf()?.id, buffer);
  let cursor = point.cursor;
  if (folded && heading.foldEnd !== undefined && cursor > heading.index && cursor <= heading.foldEnd) {
    cursor = heading.index;
  }
  const hidden = foldedRanges(lines, next);
  if (folded && hidden.has(cursor)) cursor = heading.index;
  workspaceStore.getState().patchBuffer(buffer.id, { folds: next, cursor });
  const windowId = getFocusedLeaf()?.id;
  if (windowId) {
    rememberWindowPoint(windowId, buffer.id, { cursor, column: point.column, goalColumn: point.goalColumn });
  }
  return folded ? "folded" : "unfolded";
}

/** TODO id attached to the enclosing heading, if any. */
export function todoIdAtViewport(): string | null {
  return articleContext()?.heading?.todoId ?? null;
}

/** Expose the parsed line model for other point-based commands. */
export function articleLineAtPoint(): ArticleLine | null {
  const context = articleContext();
  if (!context) return null;
  return context.lines.find((line) => line.index === (context.buffer.cursor ?? 0)) ?? null;
}
