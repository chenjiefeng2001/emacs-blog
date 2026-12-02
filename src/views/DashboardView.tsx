import { useMemo } from "react";
import type { AppBuffer } from "@/shared/types";
import { APP } from "@/app/config";
import { runCommand } from "@/app/runCommand";
import { recentPosts } from "@/content/selectors";
import { openPath } from "@/runtime/buffer/bufferManager";
import { useWorkspace } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import { padEndVisual } from "@/utils/displayWidth";
import {
  EmacsBufferView,
  type EmacsBufferLine,
  type EmacsTextSpan,
} from "@/components/emacs/EmacsBufferView";

const WELCOME = [
  "Welcome to GNU Emacs, one component of the GNU/Linux operating system.",
  "",
  "To follow a link, move point to it and press RET (or mouse-1).",
  "Every file, directory, TODO list and the graph is an ordinary buffer.",
];

const LINKS: Array<{ label: string; command: string; args?: string[] }> = [
  { label: "C-x d  Browse directory", command: "list-directory" },
  { label: "C-x b  Switch buffer", command: "switch-to-buffer" },
  { label: "M-s    Search garden", command: "search-blog" },
  { label: "M-x eshell", command: "eshell" },
  { label: "M-x list-todos", command: "list-todos" },
  { label: "M-x open-graph", command: "open-graph" },
];

const QUICK_PATHS = ["/blog", "/notes", "/projects", "/about", "/README.md"];

export function DashboardView({
  buffer,
  focused,
}: {
  buffer: AppBuffer;
  focused: boolean;
}) {
  const posts = useWorkspace((state) => state.posts);
  const recent = recentPosts(posts, 8);
  const cursor = Math.min(buffer.cursor ?? 0, Math.max(0, recent.length - 1));

  const { lines, recentStart } = useMemo(() => {
    const out: EmacsBufferLine[] = [];
    const push = (spans: EmacsTextSpan[], extra?: Partial<EmacsBufferLine>) => {
      out.push({ lineNumber: out.length, spans, ...extra });
    };

    for (const line of WELCOME) {
      push(
        line
          ? [{ text: line, face: line.startsWith("Welcome") ? "bold" : "default" }]
          : [],
      );
    }
    push([]);
    push([{ text: "Recent files:", face: "keyword" }]);

    const firstRecent = out.length;
    for (const post of recent) {
      push(
        [
          { text: padEndVisual(post.date, 12), face: "muted" },
          {
            text: padEndVisual(post.path, 28),
            face: "link",
            action: () => openPath(post.path),
          },
          { text: " — ", face: "muted" },
          {
            text: post.title,
            face: "default",
            action: () => openPath(post.path),
          },
          {
            text: post.openTodoCount ? `  ${post.openTodoCount} TODO` : "",
            face: "todo",
          },
        ],
        { echoHint: `${post.title} — ${post.description}` },
      );
    }
    if (recent.length === 0) push([{ text: "(no files yet)", face: "muted" }]);

    push([]);
    push([{ text: "Quick links:", face: "keyword" }]);
    push(
      QUICK_PATHS.map((path) => ({
        text: `${path}  `,
        face: "link" as const,
        action: () => openPath(path),
      })),
    );

    push([]);
    push([{ text: "Commands:", face: "keyword" }]);
    for (const entry of LINKS) {
      push([
        {
          text: entry.label,
          face: "link",
          action: () => runCommand(entry.command, entry.args),
        },
      ]);
    }

    push([]);
    push([{ text: APP.emacsVersion, face: "muted" }]);
    push([{ text: "M-x for commands · C-h C-h for help · C-g to cancel", face: "muted" }]);

    return { lines: out, recentStart: firstRecent };
  }, [recent]);

  const point = recentStart + cursor;

  return (
    <div className="view gnu-view">
      <EmacsBufferView
        lines={lines}
        point={point}
        focused={focused}
        ariaLabel="*GNU Emacs*"
        className="dashboard-buffer"
        onPointChange={(index) => {
          if (index < recentStart || index >= recentStart + recent.length) return;
          workspaceStore
            .getState()
            .patchBuffer(buffer.id, { cursor: index - recentStart });
          const post = recent[index - recentStart];
          if (post) {
            workspaceStore
              .getState()
              .echoTemporary(`${post.title} — ${post.description}`, "hint");
          }
        }}
      />
    </div>
  );
}
