import type { FileNode, PostMeta, ShellOutputLine } from "@/shared/types";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import { APP } from "@/app/config";
import { publishedPosts, recentPosts } from "@/content/selectors";
import { GARDEN_LOGO, logoLine, shellBlank, shellLine, shellText } from "./shellLines";

function countNodes(node: FileNode | null): number {
  if (!node) return 0;
  return 1 + (node.children ?? []).reduce((sum, child) => sum + countNodes(child), 0);
}

/** Unix message-of-the-day for the *eshell* and eshell-only startup. */
export function buildShellMOTD(): ShellOutputLine[] {
  const state = workspaceStore.getState();
  const build = state.build;
  const posts = publishedPosts(state.posts);
  const todos = state.todos;
  const openTodos = todos.filter((todo) => todo.state !== "DONE").length;
  const edges = state.graph?.edges.length ?? 0;
  const nodes = countNodes(state.filesystem);
  const prefs = preferenceStore.getState();
  const bookmarks = prefs.bookmarks.length;
  const recent = recentPosts(state.posts, 5);

  const lines: ShellOutputLine[] = [
    logoLine(GARDEN_LOGO, "accent"),
    shellBlank(),
    shellLine([
      { text: "digital-garden-tty", face: "accent" },
      { text: " 2.0 (x86_64-web-wasm)" },
    ]),
    shellLine([
      { text: "guest@garden:~$ ", face: "prompt" },
      { text: `emacs -nw --profile=${prefs.startupStyle}`, face: "exec" },
    ]),
    shellBlank(),
    shellText(
      `Everything here is a buffer: articles, directories, TODOs, the graph and this shell.`,
      "muted",
    ),
    shellText(
      `${posts.length} article(s) · ${openTodos} open TODO(s) · ${edges} graph edge(s) · ${nodes} VFS node(s) · ${bookmarks} bookmark(s)`,
    ),
    shellText(
      build?.generatedAt
        ? `Last build ${new Date(build.generatedAt).toLocaleString()} · ${APP.title}`
        : APP.title,
      "muted",
    ),
    shellBlank(),
    shellText("recent articles:", "muted"),
  ];

  for (const post of recent) {
    lines.push(recentLine(post));
  }

  lines.push(
    shellBlank(),
    shellLine([
      { text: "Type ", face: "muted" },
      { text: "help", face: "exec" },
      { text: " for commands, ", face: "muted" },
      { text: "gardenfetch", face: "exec" },
      { text: " for the system card, ", face: "muted" },
      { text: "open <file>", face: "exec" },
      { text: " to read.", face: "muted" },
    ]),
  );

  return lines;
}

function recentLine(post: PostMeta): ShellOutputLine {
  return shellLine([
    { text: `  ${post.date}  `, face: "muted" },
    {
      text: post.title,
      face: post.format === "org" ? "org" : "md",
      action: { kind: "route", value: post.route },
    },
    { text: `  (${post.category})`, face: "muted" },
  ]);
}
