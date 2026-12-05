import type { FileNode } from "@/shared/types";
import { APP } from "@/app/config";
import { preferenceStore } from "@/stores/preferenceStore";
import { workspaceStore } from "@/stores/workspaceStore";
import { recentPosts } from "@/content/selectors";
import { currentRoute } from "@/runtime/url/urlSync";

export interface BootSequenceOptions {
  /** Time already spent loading content, measured by bootstrap. */
  loadMs: number;
  /** Direct article/directory URLs still log, but never announce an animation. */
  deepLink?: boolean;
}

function nodeCount(node: FileNode | null): number {
  if (!node) return 0;
  return 1 + (node.children ?? []).reduce((sum, child) => sum + nodeCount(child), 0);
}

function directoryCount(node: FileNode | null): number {
  if (!node) return 0;
  const self = node.path !== "/" && node.type === "directory" ? 1 : 0;
  return self + (node.children ?? []).reduce((sum, child) => sum + directoryCount(child), 0);
}

export function isDeepLink(): boolean {
  try {
    return currentRoute().path !== "/";
  } catch (error) {
    console.warn("Could not parse the current URL; treating it as the root route", error);
    return false;
  }
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/**
 * Whether the terminal boot mask should play: preference on and no
 * reduced-motion request from the OS. It plays on every fresh page load
 * (deep links included — the boot log says so) and is skippable with the
 * first keypress, so it never traps the user.
 */
export function shouldShowBootMask(): boolean {
  if (!preferenceStore.getState().showBootAnimation) return false;
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return false;
  }
  return true;
}

/** Startup log lines derived from real build data. Also replayed by the boot mask. */
export function buildBootLines(deepLink = false): string[] {
  const state = workspaceStore.getState();
  const build = state.build;
  const posts = state.posts.length;
  const drafts = build?.drafts ?? state.posts.filter((post) => post.draft).length;
  const assets = build?.assets ?? 0;
  const todos = state.todos.filter((todo) => todo.state !== "DONE").length;
  const graphEdges = state.graph?.edges.length ?? build?.graphEdges ?? 0;
  const directories = directoryCount(state.filesystem);
  const nodes = nodeCount(state.filesystem);
  const docs = build?.searchDocs ?? posts + assets;
  const prefs = preferenceStore.getState();
  const recent = recentPosts(state.posts, 1)[0];

  const lines = [
    `Loading /posts.json... done (${plural(posts, "article")}, ${drafts} draft(s))`,
    `Loading /filesystem.json... done (${plural(directories, "directory", "directories")}, ${nodes} node(s))`,
    `Loading /search-index.json... done (${docs} document(s) indexed)`,
    `Org/todo scan... done (${todos} open TODO(s), ${graphEdges} graph edge(s))`,
    `Startup buffer: ${prefs.startupStyle} · frame: ${prefs.frameMode}`,
  ];

  if (recent) lines.push(`Latest article: ${recent.title}`);
  if (deepLink) lines.push("Deep link: opening the requested buffer directly");
  lines.push("Ready. M-x runs commands; C-h C-h opens help; C-g cancels.");
  return lines;
}

/**
 * Write the startup log into *Messages*. When the boot animation
 * preference is on, the same lines are replayed under the terminal boot
 * mask (see BootMask) so the frame opens like `emacs -nw` booting.
 */
export async function runBootSequence(options: BootSequenceOptions): Promise<void> {
  const startedAt = performance.now();
  const deepLink = options.deepLink ?? isDeepLink();
  const lines = buildBootLines(deepLink);
  const state = workspaceStore.getState();

  for (const line of lines) state.pushMessage(line, "info");
  state.pushMessage(
    `[boot] ${APP.title}: content ${Math.round(options.loadMs)}ms · log ${Math.round(
      performance.now() - startedAt,
    )}ms · ${lines.length} line(s)${deepLink ? " · deep-link" : ""}`,
    "info",
  );
}
