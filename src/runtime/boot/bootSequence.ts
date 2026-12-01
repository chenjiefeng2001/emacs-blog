import type { FileNode } from "@/shared/types";
import { APP } from "@/app/config";
import { preferenceStore } from "@/stores/preferenceStore";
import { workspaceStore } from "@/stores/workspaceStore";
import { recentPosts } from "@/content/selectors";
import { currentRoute } from "@/runtime/url/urlSync";
import { bootStore } from "./bootStore";

export interface BootSequenceOptions {
  /** Time already spent loading content, measured by bootstrap. */
  loadMs: number;
  /** Direct article/directory URLs skip the animation entirely. */
  deepLink?: boolean;
}

const MIN_ANIMATION_MS = 420;
const LINE_INTERVAL_MS = 34;

let activeTimer: ReturnType<typeof setTimeout> | null = null;
let skipCurrent: (() => void) | null = null;
let skipRequested = false;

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
  } catch {
    return false;
  }
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** Boot log lines derived from real build data, never a fake spinner. */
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
    ";; GNU Emacs 29.1 (web) — digital-garden-tty 2.0",
    `;; reading /posts.json         ${plural(posts, "article")}, ${drafts} draft(s)`,
    `;; reading /filesystem.json    ${plural(directories, "directory", "directories")}, ${nodes} node(s)`,
    `;; reading /search-index.json  ${docs} document(s) indexed`,
    `;; org/todo scan               ${todos} open TODO(s), ${graphEdges} graph edge(s)`,
    `;; startup style: ${prefs.startupStyle} · frame: ${prefs.frameMode}`,
    ";; mounting buffers, windows and keymaps…",
  ];

  if (recent) lines.push(`;; latest article: ${recent.title}`);
  if (deepLink) {
    lines.push(";; deep link detected — skipping the boot animation for readers");
  }
  lines.push(";; ready — M-x for commands, C-x ~ for the eshell drawer");
  return lines;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    skipCurrent = resolve;
    activeTimer = setTimeout(() => {
      activeTimer = null;
      skipCurrent = null;
      resolve();
    }, ms);
  });
}

/** Skip the animation from a key, click or wheel event. */
export function skipBoot(): void {
  if (bootStore.getState().phase !== "running") return;
  skipRequested = true;
  if (activeTimer) {
    clearTimeout(activeTimer);
    activeTimer = null;
  }
  skipCurrent?.();
  skipCurrent = null;
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * Play the startup log, then resolve. The overlay is purely visual: content is
 * already loaded and the window tree already exists underneath.
 */
export async function runBootSequence(options: BootSequenceOptions): Promise<void> {
  skipRequested = false;
  const startedAt = performance.now();
  const deepLink = options.deepLink ?? isDeepLink();
  const reduced = prefersReducedMotion();
  const finish = (phase: "done" | "skipped") => {
    const state = bootStore.getState();
    state.setPhase(phase, {
      endedAt: performance.now(),
      lines: state.lines,
    });
  };

  const lines = buildBootLines(deepLink);
  bootStore.getState().setPhase("running", {
    lines: [],
    startedAt,
    endedAt: null,
    deepLink,
  });

  if (deepLink || reduced) {
    // No animation for search-engine traffic or requested reduced motion:
    // log the whole sequence at once and get out of the reader's way.
    bootStore.getState().setPhase("skipped", {
      lines,
      startedAt,
      endedAt: performance.now(),
      deepLink,
    });
    logBoot(options.loadMs, performance.now() - startedAt, "skipped", deepLink);
    return;
  }

  for (const line of lines) {
    if (skipRequested) break;
    bootStore.getState().addLine(line);
    await wait(LINE_INTERVAL_MS);
    if (skipRequested) break;
  }

  const elapsed = performance.now() - startedAt;
  if (!skipRequested && elapsed < MIN_ANIMATION_MS) {
    await wait(MIN_ANIMATION_MS - elapsed);
  }

  finish(skipRequested ? "skipped" : "done");
  logBoot(
    options.loadMs,
    performance.now() - startedAt,
    skipRequested ? "skipped" : "done",
    deepLink,
  );
}

function logBoot(
  loadMs: number,
  bootMs: number,
  phase: "done" | "skipped",
  deepLink: boolean,
): void {
  const lines = bootStore.getState().lines;
  const summary = `${lines.length} log line(s)`;
  workspaceStore
    .getState()
    .pushMessage(
      `[boot] ${APP.title}: content ${Math.round(loadMs)}ms · ${phase} boot ${Math.round(bootMs)}ms · ${summary}${deepLink ? " · deep-link" : ""}`,
      "info",
    );
}

/** Reset module-level skip state; used by tests and a full workspace reset. */
export function resetBootRuntime(): void {
  if (activeTimer) clearTimeout(activeTimer);
  activeTimer = null;
  skipCurrent = null;
  skipRequested = false;
  bootStore.getState().reset();
}
