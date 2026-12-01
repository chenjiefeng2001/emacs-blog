import { useEffect, useRef } from "react";
import type { AppBuffer } from "@/shared/types";
import { APP } from "@/app/config";
import { runCommand } from "@/app/runCommand";
import { recentPosts, tagCounts } from "@/content/selectors";
import { openPath } from "@/runtime/buffer/bufferManager";
import { todoCounts } from "@/features/todos";
import { useWorkspace } from "@/stores/hooks";

const KEY_HELP = [
  { keys: "C-x C-f", label: "Find file", command: "find-file" },
  { keys: "C-x b", label: "Switch buffer", command: "switch-to-buffer" },
  { keys: "C-x 2 / 3", label: "Split window", command: "split-window-below" },
  { keys: "M-x", label: "Execute command", command: "execute-extended-command" },
  { keys: "C-h C-h", label: "Help", command: "help-command" },
  { keys: "M-s", label: "Search the garden", command: "search-blog" },
  { keys: "M-x list-todos", label: "Org TODO list", command: "list-todos" },
  { keys: "M-x open-graph", label: "Relationship graph", command: "open-graph" },
  { keys: "M-x customize-keymap", label: "Customize keys", command: "customize-keymap" },
];

export function DashboardView({ buffer }: { buffer: AppBuffer }) {
  const posts = useWorkspace((state) => state.posts);
  const build = useWorkspace((state) => state.build);
  const todos = useWorkspace((state) => state.todos);
  const recent = recentPosts(posts, 8);
  const cursor = Math.min(buffer.cursor ?? 0, Math.max(0, recent.length - 1));
  const tags = tagCounts(posts).slice(0, 12);
  const counts = todoCounts(todos);
  const openTodoCount = (counts.all ?? 0) - (counts.DONE ?? 0);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  return (
    <div className="view dashboard-view">
      <section className="dash-hero">
        <div className="dash-kicker">A keyboard-driven personal knowledge environment</div>
        <h1>Welcome to {APP.title}</h1>
        <p className="dash-lede">
          This is not a theme with a terminal skin. Articles, directories, search results and help
          are all <strong>buffers</strong>; the screen is a tree of <strong>windows</strong>; every
          action is a named <strong>command</strong>.
        </p>
        <div className="dash-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => runCommand("execute-extended-command")}
          >
            <kbd>M-x</kbd> Run a command
          </button>
          <button type="button" className="btn" onClick={() => runCommand("find-file")}>
            <kbd>C-x C-f</kbd> Find file
          </button>
          <button type="button" className="btn" onClick={() => runCommand("search-blog")}>
            <kbd>M-s</kbd> Search
          </button>
          <button type="button" className="btn" onClick={() => runCommand("open-help")}>
            <kbd>C-h C-h</kbd> Help
          </button>
        </div>
      </section>

      <div className="dash-grid">
        <section className="dash-card dash-recent">
          <header className="dash-card-header">
            <h2>Recent articles</h2>
            <span className="dash-card-hint">n / p · RET opens</span>
          </header>
          <ol className="article-list" ref={listRef}>
            {recent.map((post, index) => (
              <li key={post.id}>
                <button
                  type="button"
                  data-selected={index === cursor}
                  className={`article-row ${index === cursor ? "is-selected" : ""}`}
                  onClick={() => openPath(post.path)}
                >
                  <span className="article-date">{post.date}</span>
                  <span className="article-main">
                    <span className="article-title">
                      {post.title}
                      {post.format === "org" && <span className="format-badge format-org">ORG</span>}
                      {post.openTodoCount ? (
                        <span className="todo-badge">{post.openTodoCount} TODO</span>
                      ) : null}
                    </span>
                    <span className="article-description">{post.description}</span>
                    <span className="article-meta">
                      {post.category} · {post.readingTime} min ·{" "}
                      {post.tags.map((tag) => `#${tag}`).join(" ")}
                    </span>
                  </span>
                  <span className="article-open">RET</span>
                </button>
              </li>
            ))}
          </ol>
          <footer className="dash-card-footer">
            <button type="button" className="link-button" onClick={() => runCommand("blog-archive")}>
              View archive
            </button>
            <button type="button" className="link-button" onClick={() => runCommand("recent-files")}>
              Reading history
            </button>
            <button type="button" className="link-button" onClick={() => runCommand("open-random-post")}>
              Random article
            </button>
          </footer>
        </section>

        <aside className="dash-side">
          <section className="dash-card">
            <header className="dash-card-header">
              <h2>Start here</h2>
            </header>
            <div className="quick-links">
              <button type="button" onClick={() => openPath("/README.md")}>
                README
              </button>
              <button type="button" onClick={() => openPath("/about/profile.md")}>
                Profile
              </button>
              <button type="button" onClick={() => openPath("/about/education.md")}>
                Education
              </button>
              <button type="button" onClick={() => openPath("/resources/reading-list.md")}>
                Reading list
              </button>
              <button type="button" onClick={() => runCommand("blog-categories")}>
                Categories
              </button>
              <button type="button" onClick={() => runCommand("blog-tags")}>
                Tags
              </button>
            </div>
          </section>

          <section className="dash-card">
            <header className="dash-card-header">
              <h2>Knowledge tools</h2>
            </header>
            <div className="quick-links">
              <button type="button" onClick={() => runCommand("list-todos")}>
                TODO ({openTodoCount})
              </button>
              <button type="button" onClick={() => runCommand("open-graph")}>
                Graph
              </button>
              <button type="button" onClick={() => runCommand("customize-keymap")}>
                Keymap
              </button>
              <button type="button" onClick={() => openPath("/resources/sample-paper.pdf")}>
                PDF sample
              </button>
              <button
                type="button"
                onClick={() => openPath("/resources/snippets/min-heap.ts")}
              >
                Code sample
              </button>
              <button type="button" onClick={() => openPath("/notes/org/garden.org")}>
                Org note
              </button>
            </div>
          </section>

          <section className="dash-card">
            <header className="dash-card-header">
              <h2>Tags</h2>
            </header>
            <div className="tag-cloud">
              {tags.map(([tag, count]) => (
                <button
                  type="button"
                  key={tag}
                  className="tag-chip"
                  onClick={() => runCommand("search-tag", [tag])}
                >
                  #{tag} <span>{count}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="dash-card dash-stats">
            <header className="dash-card-header">
              <h2>Garden status</h2>
            </header>
            <dl>
              <div>
                <dt>Articles</dt>
                <dd>{build?.posts ?? posts.length}</dd>
              </div>
              <div>
                <dt>Org notes</dt>
                <dd>{build?.orgPosts ?? posts.filter((post) => post.format === "org").length}</dd>
              </div>
              <div>
                <dt>Open TODOs</dt>
                <dd>{openTodoCount}</dd>
              </div>
              <div>
                <dt>Graph edges</dt>
                <dd>{build?.graphEdges ?? "—"}</dd>
              </div>
              <div>
                <dt>Drafts</dt>
                <dd>{build?.draftsIncluded ? "visible (dev)" : "hidden"}</dd>
              </div>
              <div>
                <dt>Build</dt>
                <dd>{build?.generatedAt ? new Date(build.generatedAt).toLocaleDateString() : "—"}</dd>
              </div>
              <div>
                <dt>Base path</dt>
                <dd>{build?.base ?? import.meta.env.BASE_URL}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <section className="dash-card dash-keys">
        <header className="dash-card-header">
          <h2>Keyboard map</h2>
          <span className="dash-card-hint">every row is also a button</span>
        </header>
        <div className="key-table">
          {KEY_HELP.map((entry) => (
            <button
              type="button"
              className="key-row"
              key={entry.keys}
              onClick={() => runCommand(entry.command)}
            >
              <kbd>{entry.keys}</kbd>
              <span>{entry.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
