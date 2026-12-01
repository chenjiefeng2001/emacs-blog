import { useEffect, useState } from "react";
import type { AppBuffer, PostMeta } from "@/shared/types";
import { APP } from "@/app/config";
import { runCommand } from "@/app/runCommand";
import { publishedPosts, recentPosts, tagCounts } from "@/content/selectors";
import { openPath } from "@/runtime/buffer/bufferManager";
import { todoCounts } from "@/features/todos";
import { useWorkspace } from "@/stores/hooks";
import { workspaceStore } from "@/stores/workspaceStore";
import { EmacsLine, EmacsSection } from "@/components/emacs/EmacsLine";

const KEY_HELP = [
  { keys: "C-x C-f", label: "Find file", command: "find-file" },
  { keys: "C-x d", label: "Dired", command: "list-directory" },
  { keys: "C-x b", label: "Switch buffer", command: "switch-to-buffer" },
  { keys: "C-x 2 / 3", label: "Split window", command: "split-window-below" },
  { keys: "M-x", label: "Execute command", command: "execute-extended-command" },
  { keys: "C-h C-h", label: "Help", command: "help-command" },
  { keys: "M-s", label: "Search the garden", command: "search-blog" },
  { keys: "M-x list-todos", label: "Org TODO list", command: "list-todos" },
  { keys: "M-x open-graph", label: "Relationship graph", command: "open-graph" },
  { keys: "M-x customize-keymap", label: "Customize keys", command: "customize-keymap" },
];

const BANNER = String.raw`  ___ __  __   _   ___ ___
 | __|  \/  | /_\ / __/ __|
 | _|| |\/| |/ _ \ (_ \__ \
 |___|_|  |_/_/ \_\___|___/`;

type SectionId = "recent" | "start" | "status" | "keys";

const INITIAL_SECTIONS: Record<SectionId, boolean> = {
  recent: true,
  start: true,
  status: false,
  keys: false,
};

function selectArticle(bufferId: string, index: number) {
  workspaceStore.getState().patchBuffer(bufferId, { cursor: index });
}

function echo(text: string) {
  workspaceStore.getState().echoTemporary(text);
}

export function DashboardView({
  buffer,
  focused,
}: {
  buffer: AppBuffer;
  focused: boolean;
}) {
  const posts = useWorkspace((state) => state.posts);
  const build = useWorkspace((state) => state.build);
  const todos = useWorkspace((state) => state.todos);
  const graph = useWorkspace((state) => state.graph);
  const recent = recentPosts(posts, 8);
  const articleCount = publishedPosts(posts).length;
  const cursor = Math.min(buffer.cursor ?? 0, Math.max(0, recent.length - 1));
  const selectedPost = recent[cursor];
  const tags = tagCounts(posts);
  const counts = todoCounts(todos);
  const openTodoCount = (counts.all ?? 0) - (counts.DONE ?? 0);
  const [sections, setSections] = useState(INITIAL_SECTIONS);
  const [foldTarget, setFoldTarget] = useState<SectionId>("recent");

  const toggleSection = (id: SectionId) => {
    setFoldTarget(id);
    setSections((current) => ({ ...current, [id]: !current[id] }));
  };

  useEffect(() => {
    if (!selectedPost) return;
    echo(`${selectedPost.title} — ${selectedPost.description}`);
  }, [selectedPost?.id, selectedPost?.title, selectedPost?.description]);

  useEffect(() => {
    if (!focused) return;
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key !== "Tab") return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      if (document.querySelector(".menu-dropdown")) return;
      event.preventDefault();
      toggleSection(foldTarget);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [focused, foldTarget]);

  const articleRows = recent.map((post: PostMeta, index: number) => {
    const openTodos = post.openTodoCount ?? 0;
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
        columns={[
          { content: post.date, width: "10ch", className: "dash-date" },
          {
            content: post.format === "org" ? "ORG" : "MD",
            width: "3ch",
            className: `dash-format is-${post.format ?? "markdown"}`,
          },
          { content: <span className="dash-article-title">{post.title}</span> },
          {
            content: openTodos > 0 ? `${openTodos} TODO` : "",
            width: "7ch",
            className: "dash-todo-count",
          },
          { content: post.category, width: "10ch", className: "dash-category" },
          {
            content: post.tags.map((tag) => `#${tag}`).join(" "),
            width: "18ch",
            className: "dash-tag-list",
          },
        ]}
      />
    );
  });

  return (
    <div className="view dashboard-view">
      <header className="dash-banner">
        <pre className="dash-ascii" aria-hidden="true">
          {BANNER}
        </pre>
        <div className="dash-banner-meta">
          <div className="dash-banner-title">
            {APP.emacsVersion} · {APP.title}
          </div>
          <div className="dash-banner-sub">
            Buffers · Windows · Commands · Org · Knowledge Graph
          </div>
          <div className="dash-banner-help">
            <span>M-x / Esc x: command</span>
            <span>C-h ?: help</span>
            <span>C-x d: dired</span>
            <span>M-s: search</span>
          </div>
          <div className="dash-banner-note">
            {articleCount} article(s) · {openTodoCount} open TODO(s)
            {build?.draftsIncluded ? " · drafts visible (dev)" : ""}
          </div>
        </div>
      </header>

      <section className="dash-motd" aria-label="Message of the day">
        <div className="dash-motd-prompt">
          <span className="dash-motd-user">guest@garden:~$</span>{" "}
          <span className="dash-motd-command">gardenfetch --short</span>
        </div>
        <div className="dash-motd-stats">
          <span>
            <b>{articleCount}</b> article(s)
          </span>
          <span>
            <b>{openTodoCount}</b> open TODO(s)
          </span>
          <span>
            <b>{graph?.edges.length ?? 0}</b> graph edge(s)
          </span>
          <span>
            <b>{build?.draftsIncluded ? "dev" : "release"}</b> build
          </span>
          {build?.generatedAt && (
            <span className="dash-motd-date">{new Date(build.generatedAt).toLocaleDateString()}</span>
          )}
        </div>
        <div className="dash-motd-actions">
          <button type="button" onClick={() => runCommand("toggle-eshell")}>
            C-x ~ eshell
          </button>
          <button type="button" onClick={() => runCommand("set-startup-style")}>
            M-x set-startup-style
          </button>
          <button type="button" onClick={() => runCommand("open-messages")}>
            *Messages*
          </button>
        </div>
      </section>

      <div className="dash-commands" aria-label="Common commands">
        <button
          type="button"
          className="dash-command"
          onClick={() => runCommand("find-file")}
          onPointerEnter={() => echo("C-x C-f: find a file in the virtual filesystem")}
        >
          <span className="dash-bracket">[</span>
          <kbd>C-x C-f</kbd> Find file
          <span className="dash-bracket">]</span>
        </button>
        <button
          type="button"
          className="dash-command"
          onClick={() => runCommand("switch-to-buffer")}
          onPointerEnter={() => echo("C-x b: switch the current window to another buffer")}
        >
          <span className="dash-bracket">[</span>
          <kbd>C-x b</kbd> Buffers
          <span className="dash-bracket">]</span>
        </button>
        <button
          type="button"
          className="dash-command"
          onClick={() => runCommand("search-blog")}
          onPointerEnter={() => echo("M-s: search articles, notes and metadata filters")}
        >
          <span className="dash-bracket">[</span>
          <kbd>M-s</kbd> Search
          <span className="dash-bracket">]</span>
        </button>
        <button
          type="button"
          className="dash-command"
          onClick={() => runCommand("list-todos")}
          onPointerEnter={() => echo("M-x list-todos: aggregate TODO items from Org notes")}
        >
          <span className="dash-bracket">[</span>
          <kbd>M-x</kbd> list-todos
          <span className="dash-bracket">]</span>
        </button>
        <button
          type="button"
          className="dash-command"
          onClick={() => runCommand("open-graph")}
          onPointerEnter={() => echo("M-x open-graph: the relationship graph of articles and notes")}
        >
          <span className="dash-bracket">[</span>
          <kbd>M-x</kbd> open-graph
          <span className="dash-bracket">]</span>
        </button>
      </div>

      <EmacsSection
        title="Recent Articles"
        count={articleCount}
        hint="n/p move · RET open · a/r/R browse · TAB fold"
        open={sections.recent}
        onToggle={() => toggleSection("recent")}
        onPreview={() => {
          setFoldTarget("recent");
          if (selectedPost) echo(`${selectedPost.title} — ${selectedPost.description}`);
        }}
      >
        <div className="emacs-list" aria-label="Recent articles">
          {articleRows}
        </div>
        <div className="dash-section-footer">
          <button
            type="button"
            className="dash-text-link"
            onClick={() => runCommand("blog-archive")}
            onPointerEnter={() => echo("All published articles, newest first")}
          >
            View archive (a)
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="dash-text-link"
            onClick={() => runCommand("recent-files")}
            onPointerEnter={() => echo("Reading history stored in this browser")}
          >
            Reading history (r)
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="dash-text-link"
            onClick={() => runCommand("open-random-post")}
            onPointerEnter={() => echo("Open a random published article")}
          >
            Random article (R)
          </button>
        </div>
      </EmacsSection>

      <EmacsSection
        title="Start Here & Tools"
        hint="TAB fold"
        open={sections.start}
        onToggle={() => toggleSection("start")}
        onPreview={() => setFoldTarget("start")}
      >
        <div className="emacs-list">
          {[
            ["README", "/README.md", "Start guide and workspace overview", () => openPath("/README.md")],
            ["Profile", "/about/profile.md", "About the author", () => openPath("/about/profile.md")],
            ["Education", "/about/education.md", "Academic background", () => openPath("/about/education.md")],
            ["Org TODOs", "M-x list-todos", "Open tasks across Org notes", () => runCommand("list-todos")],
            ["Knowledge Graph", "M-x open-graph", "Backlinks and the relationship graph", () => runCommand("open-graph")],
            ["Categories", "M-x blog-categories", "Browse articles by category", () => runCommand("blog-categories")],
            ["Tags", "M-x blog-tags", "Browse articles by tag", () => runCommand("blog-tags")],
            ["Keybindings", "M-x customize-keymap", "Rebind global keys in this browser", () => runCommand("customize-keymap")],
            ["Media sample", "/resources/sample-paper.pdf", "PDF, image and code viewers", () => openPath("/resources/sample-paper.pdf")],
          ].map(([label, target, description, action]) => (
            <EmacsLine
              key={label as string}
              focused={focused}
              onPreview={() => echo(`${label as string} — ${description as string}`)}
              onActivate={action as () => void}
              ariaLabel={`Open ${label as string}`}
              columns={[
                { content: label as string, width: "16ch", className: "dash-tool-label" },
                { content: target as string, width: "24ch", className: "dash-tool-target" },
                { content: description as string, className: "dash-tool-desc" },
              ]}
            />
          ))}
        </div>
        <div className="dash-tag-line" aria-label="Tags">
          <span className="dash-tag-caption">Tags ({tags.length})</span>
          {tags.map(([tag, count]) => (
            <button
              type="button"
              key={tag}
              className="dash-tag"
              onClick={() => runCommand("search-tag", [tag])}
              onPointerEnter={() => echo(`#${tag}: ${count} article(s)`)}
            >
              #{tag}:{count}
            </button>
          ))}
        </div>
      </EmacsSection>

      <EmacsSection
        title="Garden Status"
        hint={
          build?.generatedAt
            ? `built ${new Date(build.generatedAt).toLocaleDateString()}`
            : "TAB expand"
        }
        open={sections.status}
        onToggle={() => toggleSection("status")}
        onPreview={() => setFoldTarget("status")}
      >
        <div className="dash-status-line">
          <span>
            <b>Articles</b> {build?.posts ?? articleCount}
          </span>
          <span>
            <b>Org</b> {build?.orgPosts ?? posts.filter((post) => post.format === "org").length}
          </span>
          <span>
            <b>Open TODOs</b> {openTodoCount}
          </span>
          <span>
            <b>Graph edges</b> {build?.graphEdges ?? "—"}
          </span>
          <span>
            <b>Drafts</b> {build?.draftsIncluded ? "visible (dev)" : "hidden"}
          </span>
          <span>
            <b>Base</b> {build?.base ?? import.meta.env.BASE_URL}
          </span>
        </div>
      </EmacsSection>

      <EmacsSection
        title="Keybindings"
        hint="M-x customize-keymap"
        open={sections.keys}
        onToggle={() => toggleSection("keys")}
        onPreview={() => setFoldTarget("keys")}
      >
        <div className="emacs-list">
          {KEY_HELP.map((entry) => (
            <EmacsLine
              key={entry.keys}
              focused={focused}
              onPreview={() => echo(`${entry.keys}: ${entry.label}`)}
              onActivate={() => runCommand(entry.command)}
              ariaLabel={`Run ${entry.command}`}
              columns={[
                { content: entry.keys, width: "14ch", className: "dash-key" },
                { content: entry.label },
              ]}
            />
          ))}
        </div>
      </EmacsSection>
    </div>
  );
}
