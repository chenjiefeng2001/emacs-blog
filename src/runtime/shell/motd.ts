import type { ShellOutputLine } from "@/shared/types";
import { recentPosts } from "@/content/selectors";
import { workspaceStore } from "@/stores/workspaceStore";
import { shellLine, shellText } from "./shellLines";

/**
 * The native eshell greeting. GNU Emacs prints "Welcome to the Emacs shell"
 * when `emacs -nw -f eshell` starts; everything else here is plain text.
 */
export function buildShellMOTD(): ShellOutputLine[] {
  const state = workspaceStore.getState();
  const recent = recentPosts(state.posts, 5);

  const lines: ShellOutputLine[] = [
    shellText("Welcome to the Emacs shell", "accent"),
    shellLine([]),
    shellText(
      "This is a native eshell buffer: shell commands and Emacs commands share the same prompt.",
      "muted",
    ),
    shellText("Type help for built-ins, or C-h C-h for help.", "muted"),
  ];

  if (recent.length > 0) {
    lines.push(shellLine([]), shellText("Recent files:", "muted"));
    for (const post of recent) {
      lines.push(
        shellLine([
          { text: `  ${post.date}  `, face: "muted" },
          {
            text: post.title,
            face: post.format === "org" ? "org" : "md",
            action: { kind: "route", value: post.route },
          },
          { text: `  (${post.category})`, face: "muted" },
        ]),
      );
    }
  }

  return lines;
}
