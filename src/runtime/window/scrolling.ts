import { workspaceStore } from "@/stores/workspaceStore";

export function scrollContainer(windowId?: string): HTMLElement | null {
  const id = windowId ?? workspaceStore.getState().focusedWindowId;
  return document.querySelector<HTMLElement>(`[data-window-scroll="${id}"]`);
}

function lineHeight(container: HTMLElement): number {
  const styles = getComputedStyle(container);
  const parsed = Number.parseFloat(styles.lineHeight);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  const fontSize = Number.parseFloat(styles.fontSize) || 15;
  return fontSize * 1.7;
}

/** Scroll by lines; false when the focused window has no scroll container. */
export function scrollLines(direction: 1 | -1, windowId?: string): boolean {
  const container = scrollContainer(windowId);
  if (!container) return false;
  container.scrollBy({ top: direction * lineHeight(container) * 2, behavior: "smooth" });
  return true;
}

/** Scroll by page; false when the focused window has no scroll container. */
export function scrollPage(direction: 1 | -1, windowId?: string): boolean {
  const container = scrollContainer(windowId);
  if (!container) return false;
  container.scrollBy({
    top: direction * container.clientHeight * 0.88,
    behavior: "smooth",
  });
  return true;
}

/** Scroll to an edge; false when the focused window has no scroll container. */
export function scrollEdge(edge: "top" | "bottom", windowId?: string): boolean {
  const container = scrollContainer(windowId);
  if (!container) return false;
  container.scrollTo({
    top: edge === "top" ? 0 : container.scrollHeight,
    behavior: "smooth",
  });
  return true;
}

export function scrollToHeading(direction: 1 | -1, windowId?: string): boolean {
  const container = scrollContainer(windowId);
  if (!container) return false;
  const headings = [
    ...container.querySelectorAll<HTMLElement>(
      ".emacs-buffer-line[data-line-kind='heading']",
    ),
  ];
  if (headings.length === 0) return false;
  const containerRect = container.getBoundingClientRect();
  const positions = headings.map((heading) => ({
    heading,
    top: container.scrollTop + heading.getBoundingClientRect().top - containerRect.top,
  }));
  const current = container.scrollTop + 12;

  if (direction > 0) {
    const next = positions.find((entry) => entry.top > current + 4);
    if (!next) return false;
    container.scrollTo({ top: Math.max(0, next.top - 16), behavior: "smooth" });
    return true;
  }

  const previous = [...positions].reverse().find((entry) => entry.top < current - 8);
  if (!previous) {
    container.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  }
  container.scrollTo({ top: Math.max(0, previous.top - 16), behavior: "smooth" });
  return true;
}

/** Scroll a specific element into view inside its nearest scroll container. */
export function revealElement(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: "nearest" });
}
