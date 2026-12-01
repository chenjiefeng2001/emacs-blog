import { useEffect } from "react";
import type { AppBuffer, PostMeta } from "@/shared/types";
import { APP } from "@/app/config";
import { runCommand } from "@/app/runCommand";
import { recentPosts } from "@/content/selectors";
import { openPath } from "@/runtime/buffer/bufferManager";
import { useWorkspace } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import { EmacsLine, type EmacsLineColumn } from "@/components/emacs/EmacsLine";

function selectArticle(bufferId: string, index: number) {
  workspaceStore.getState().patchBuffer(bufferId, { cursor: index });
}

function echo(text: string) {
  workspaceStore.getState().echoTemporary(text);
}

const LINKS: Array<{ label: string; command: string; args?: string[] }> = [
  { label: "Browse Directory (C-x d)", command: "list-directory" },
  { label: "Switch Buffer (C-x b)", command: "switch-to-buffer" },
  { label: "Search Garden (M-s)", command: "search-blog" },
  { label: "Open Eshell (M-x eshell)", command: "eshell" },
  { label: "Org TODOs (M-x list-todos)", command: "list-todos" },
  { label: "Graph (M-x open-graph)", command: "open-graph" },
];

const WELCOME = `Welcome to GNU Emacs, one component of the GNU/Linux operating system.

To follow a link, move point to it and press RET (or mouse-1).
Every article, directory, TODO list and the graph is a buffer.`;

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
  const selectedPost = recent[cursor];

  useEffect(() => {
    if (!selectedPost) return;
    echo(`${selectedPost.title} — ${selectedPost.description}`);
  }, [selectedPost?.id, selectedPost?.title, selectedPost?.description]);

  const articleRows = recent.map((post: PostMeta, index: number) => {
    const todos = post.openTodoCount ?? 0;
    const meta = `${post.format === "org" ? "Org" : "Markdown"}${
      todos > 0 ? ` · ${todos} TODO` : ""
    }`;
    const columns: EmacsLineColumn[] = [
      { content: post.date, width: "10ch", className: "gnu-date" },
      {
        content: (
          <>
            <span className="gnu-file">{post.path}</span>
            <span className="gnu-title"> — {post.title}</span>
          </>
        ),
        className: "gnu-file-line",
      },
      { content: meta, width: "16ch", className: "gnu-meta" },
    ];
    return (
      <EmacsLine
        key={post.id}
        selected={index === cursor}
        focused={focused}
        onPreview={() => {
          if (index !== cursor) selectArticle(buffer.id, index);
          echo(`${post.title} — ${post.description}`);
        }}
        onActivate={() => openPath(post.path)}
        ariaLabel={`Open ${post.title}`}
        title={`${post.path} — ${post.description}`}
        columns={columns}
      />
    );
  });

  return (
    <div className="view gnu-view">
      <pre className="gnu-welcome">{WELCOME}</pre>

      <nav className="gnu-links" aria-label="Common commands">
        {LINKS.map((entry) => (
          <button
            type="button"
            key={entry.command + entry.label}
            className="gnu-link"
            onClick={() => runCommand(entry.command, entry.args)}
            onPointerEnter={() => echo(entry.label)}
          >
            {entry.label}
          </button>
        ))}
      </nav>

      <section className="gnu-section">
        <div className="gnu-section-title">Recent Files:</div>
        <div className="emacs-list" aria-label="Recent files">
          {articleRows}
          {recent.length === 0 && <div className="emacs-empty">No articles yet.</div>}
        </div>
      </section>

      <section className="gnu-section">
        <div className="gnu-section-title">Quick links:</div>
        <div className="gnu-quick-links">
          {[
            ["~/blog/", "/blog"],
            ["~/notes/", "/notes"],
            ["~/projects/", "/projects"],
            ["~/about/", "/about"],
            ["~/README.md", "/README.md"],
          ].map(([label, path]) => (
            <button
              type="button"
              key={path}
              className="gnu-link"
              onClick={() => openPath(path)}
              onPointerEnter={() => echo(path)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <footer className="gnu-footer">
        <span>{APP.emacsVersion}</span>
        <span>M-x for commands · C-h C-h for help · C-g to cancel</span>
      </footer>
    </div>
  );
}
