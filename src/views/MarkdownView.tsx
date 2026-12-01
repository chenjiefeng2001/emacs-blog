import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { ensurePostForBuffer } from "@/features/postService";
import { openPath, openRoutePath } from "@/runtime/buffer/bufferManager";
import { scrollContainer } from "@/runtime/window/scrolling";
import { syncOrgTodoOverrides, toggleOrgFold } from "@/features/org";
import { toggleTodoOverride } from "@/features/todos";
import { workspaceStore } from "@/stores/workspaceStore";
import { usePreferences, useWorkspace } from "@/stores/hooks";
import { RotateCcw } from "lucide-react";
import { CommandIcon } from "@/components/Icon";

interface LinkHintBadge {
  key: string;
  top: number;
  left: number;
  href: string;
  route?: string;
  asset?: string;
  external: boolean;
}

const HINT_ALPHABET = "asdfghjklqwertyuiopzxcvbnm".split("");

function hintKeys(count: number): string[] {
  if (count <= HINT_ALPHABET.length) return HINT_ALPHABET.slice(0, count);
  const keys: string[] = [...HINT_ALPHABET];
  for (const first of HINT_ALPHABET) {
    for (const second of HINT_ALPHABET) {
      if (keys.length >= count) return keys;
      keys.push(`${first}${second}`);
    }
  }
  return keys.slice(0, count);
}

export function MarkdownView({
  buffer,
  windowId,
  focused,
}: {
  buffer: AppBuffer;
  windowId: string;
  focused: boolean;
}) {
  const post = buffer.post;
  const articleRef = useRef<HTMLDivElement>(null);
  const hintsRef = useRef<LinkHintBadge[]>([]);
  const [hints, setHints] = useState<LinkHintBadge[]>([]);
  const [progress, setProgress] = useState(0);
  const linkHintsActive = useWorkspace((state) => state.linkHintsActive);
  const outlineOpen = useWorkspace((state) => state.outlineOpen);
  const todoOverrides = usePreferences((state) => state.todoOverrides);
  const isOrg = post?.format === "org";
  const localTodoCount = post?.todos
    ? post.todos.filter((todo) => todoOverrides[todo.id]).length
    : 0;

  // Reflect local TODO overrides in the static Org HTML.
  useEffect(() => {
    if (!isOrg || !post) return;
    syncOrgTodoOverrides(articleRef.current, post.todos ?? [], todoOverrides);
  }, [isOrg, post, todoOverrides]);

  useEffect(() => {
    if (buffer.post || buffer.loading || buffer.error) return;
    void ensurePostForBuffer(buffer.id).catch(() => undefined);
  }, [buffer.id, buffer.post, buffer.loading, buffer.error]);

  // Reading progress for the focused window.
  useEffect(() => {
    const container = scrollContainer(windowId);
    if (!container) return;
    const update = () => {
      const max = container.scrollHeight - container.clientHeight;
      setProgress(max > 0 ? Math.min(1, container.scrollTop / max) : 0);
    };
    update();
    container.addEventListener("scroll", update, { passive: true });
    return () => container.removeEventListener("scroll", update);
  }, [windowId, post?.route]);

  // Deep-link anchors: scroll after the article HTML is in the DOM.
  useEffect(() => {
    if (!post) return;
    const applyHash = () => {
      const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
      if (!id) return;
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [post?.route]);

  // Link hints (ace-link style): no character cursor required.
  useEffect(() => {
    if (!linkHintsActive || !focused || !post) return;
    const article = articleRef.current;
    if (!article) return;

    const anchors = [
      ...article.querySelectorAll<HTMLAnchorElement>(
        "a[data-internal-route], a[data-asset-path], a[href^='http'], a[href^='#']",
      ),
    ];

    const visible = anchors
      .map((anchor) => {
        const rect = anchor.getBoundingClientRect();
        return { anchor, rect };
      })
      .filter(
        ({ rect }) =>
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom > 0 &&
          rect.top < window.innerHeight - 4,
      );

    if (visible.length === 0) {
      workspaceStore.getState().pushMessage("No visible links to follow", "hint");
      workspaceStore.getState().setLinkHintsActive(false);
      return;
    }

    const keys = hintKeys(visible.length);
    const badges: LinkHintBadge[] = visible.map(({ anchor, rect }, index) => {
      const href = anchor.getAttribute("href") ?? "";
      return {
        key: keys[index],
        top: Math.max(4, rect.top + 2),
        left: Math.max(4, rect.left + 2),
        href,
        route: anchor.dataset.internalRoute,
        asset: anchor.dataset.assetPath,
        external: /^https?:/i.test(href),
      };
    });

    hintsRef.current = badges;
    setHints(badges);

    const cancel = () => {
      hintsRef.current = [];
      setHints([]);
      workspaceStore.getState().setLinkHintsActive(false);
    };

    const activate = (badge: LinkHintBadge) => {
      if (badge.route) {
        openRoutePath(badge.route);
        const hashIndex = badge.href.indexOf("#");
        if (hashIndex >= 0) window.location.hash = badge.href.slice(hashIndex);
        return;
      }
      if (badge.asset) {
        openPath(badge.asset);
        return;
      }
      if (badge.external) {
        window.open(badge.href, "_blank", "noopener,noreferrer");
        return;
      }
      if (badge.href.startsWith("#")) {
        const id = decodeURIComponent(badge.href.slice(1));
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
        window.history.replaceState(null, "", badge.href);
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      const key = event.key.toLowerCase();
      if (event.key === "Escape" || (event.ctrlKey && key === "g")) {
        event.preventDefault();
        event.stopPropagation();
        cancel();
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const badge = hintsRef.current.find((entry) => entry.key === key);
      if (!badge) {
        if (/^[a-z]$/.test(key)) {
          event.preventDefault();
          event.stopPropagation();
          workspaceStore.getState().pushMessage(`No link labelled ${key}`, "hint");
        }
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      cancel();
      activate(badge);
    };

    const onViewportChange = () => cancel();

    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);

    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
      setHints([]);
    };
  }, [linkHintsActive, focused, post, windowId]);

  useEffect(() => {
    return () => {
      if (workspaceStore.getState().linkHintsActive) {
        workspaceStore.getState().setLinkHintsActive(false);
      }
    };
  }, []);

  const outline = useMemo(() => post?.headings ?? [], [post?.headings]);
  const scrollToHeading = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const anchor = target.closest("a");

    if (isOrg) {
      const heading = target.closest<HTMLElement>("h1, h2, h3, h4, h5, h6");
      if (heading && target.closest(".todo-keyword")) {
        event.preventDefault();
        const todoId = heading.dataset.todoId;
        const todo = post?.todos?.find((entry) => entry.id === todoId);
        if (todo) {
          const next = toggleTodoOverride(todo);
          workspaceStore.getState().pushMessage(`${todo.title} → ${next} (local)`, "success");
        }
        return;
      }
      if (heading && !anchor) {
        event.preventDefault();
        toggleOrgFold(heading);
        return;
      }
    }

    if (!anchor) return;
    const route = anchor.getAttribute("data-internal-route");
    const asset = anchor.getAttribute("data-asset-path");
    const href = anchor.getAttribute("href") ?? "";

    if (route) {
      event.preventDefault();
      openRoutePath(route);
      const hashIndex = href.indexOf("#");
      if (hashIndex >= 0) window.location.hash = href.slice(hashIndex);
      return;
    }

    if (asset) {
      event.preventDefault();
      openPath(asset);
      return;
    }

    if (href.startsWith("#")) {
      event.preventDefault();
      const id = decodeURIComponent(href.slice(1));
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      window.history.replaceState(null, "", href);
    }
  };

  if (!post) {
    if (buffer.loading) {
      return (
        <div className="view markdown-view is-loading">
          <div className="article-skeleton">
            <div className="skeleton-line skeleton-title" />
            <div className="skeleton-line" />
            <div className="skeleton-line" />
            <div className="skeleton-line skeleton-short" />
          </div>
          <p className="loading-note">Loading {buffer.route}…</p>
        </div>
      );
    }
    return (
      <div className="view markdown-view">
        <div className="view-header">
          <h2 className="view-title">{buffer.name}</h2>
          <div className="view-actions">
            <button type="button" onClick={() => runCommand("open-dashboard")}>
              <CommandIcon command="open-dashboard" />
              Dashboard
            </button>
          </div>
        </div>
        <div className="inline-error">
          {buffer.error ?? "This article could not be loaded."}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            workspaceStore.getState().patchBuffer(buffer.id, { error: undefined });
            void ensurePostForBuffer(buffer.id).catch(() => undefined);
          }}
        >
          <CommandIcon icon={RotateCcw} />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="view markdown-view">
      {progress > 0.01 && (
        <div className="reading-progress" aria-hidden="true">
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}

      {post.draft && (
        <div className="draft-banner">
          DRAFT · published: false · visible only in development builds
        </div>
      )}

      <div className="markdown-toolbar">
        <button type="button" className="link-button" onClick={() => runCommand("open-dashboard")}>
          <CommandIcon command="open-dashboard" />← *Dashboard*
        </button>
        <span className="toolbar-sep">·</span>
        <span className="toolbar-meta">{post.category}</span>
        <span className="toolbar-sep">·</span>
        <span className="toolbar-meta">{post.date}</span>
        <span className="toolbar-spacer" />
        <button type="button" className="toolbar-button" onClick={() => runCommand("toggle-outline")}>
          <CommandIcon command="toggle-outline" />
          Outline
        </button>
        {isOrg && (
          <>
            <button type="button" className="toolbar-button" onClick={() => runCommand("org-toggle-fold")}>
              <CommandIcon command="org-toggle-fold" />
              Fold
            </button>
            <button type="button" className="toolbar-button" onClick={() => runCommand("org-toggle-todo")}>
              <CommandIcon command="org-toggle-todo" />
              TODO
            </button>
            <button type="button" className="toolbar-button" onClick={() => runCommand("list-todos")}>
              <CommandIcon command="list-todos" />
              Tasks
            </button>
          </>
        )}
        <button type="button" className="toolbar-button" onClick={() => runCommand("backlinks")}>
          <CommandIcon command="backlinks" />
          Backlinks {post.backlinks.length > 0 && `(${post.backlinks.length})`}
        </button>
        <button type="button" className="toolbar-button" onClick={() => runCommand("view-source")}>
          <CommandIcon command="view-source" />
          Source
        </button>
        <button type="button" className="toolbar-button" onClick={() => runCommand("markdown-copy-link")}>
          <CommandIcon command="markdown-copy-link" />
          Copy link
        </button>
        {isOrg && localTodoCount > 0 && (
          <span className="toolbar-note">{localTodoCount} local TODO override(s)</span>
        )}
      </div>

      <div className="markdown-article" ref={articleRef} onClick={onClick}>
        <header className="article-header">
          <div className="org-property-drawer">
            <div className="org-prop">
              <span className="org-prop-key">#+TITLE:</span>
              <h1 className="article-title">{post.title}</h1>
            </div>
            <div className="org-prop">
              <span className="org-prop-key">#+DATE:</span>
              <span className="org-prop-value">
                {post.date}
                {post.updated && post.updated !== post.date
                  ? ` (updated ${post.updated})`
                  : ""}
              </span>
            </div>
            <div className="org-prop">
              <span className="org-prop-key">#+CATEGORY:</span>
              <span className="org-prop-value">{post.category}</span>
            </div>
            <div className="org-prop">
              <span className="org-prop-key">#+FORMAT:</span>
              <span className="org-prop-value">{isOrg ? "Org" : "Markdown"}</span>
            </div>
            {post.description && (
              <div className="org-prop">
                <span className="org-prop-key">#+DESCRIPTION:</span>
                <span className="org-prop-value">{post.description}</span>
              </div>
            )}
            <div className="org-prop">
              <span className="org-prop-key">#+TAGS:</span>
              <span className="org-prop-value article-tag-row">
                {post.tags.map((tag) => (
                  <button
                    type="button"
                    className="tag-chip"
                    key={tag}
                    onClick={() => runCommand("search-tag", [tag])}
                  >
                    #{tag}
                  </button>
                ))}
                <span className="article-reading-time">
                  {post.readingTime} min · {post.wordCount} words
                  {isOrg && post.openTodoCount ? ` · ${post.openTodoCount} open task(s)` : ""}
                </span>
              </span>
            </div>
          </div>
        </header>

        <div
          className={`markdown-body ${isOrg ? "org-body" : ""}`}
          dangerouslySetInnerHTML={{ __html: post.html }}
        />
      </div>

      <footer className="article-footer">
        <div className="article-nav">
          {post.prev ? (
            <button type="button" className="article-nav-card" onClick={() => openPath(post.prev!.path)}>
              <span>← Older</span>
              <strong>{post.prev.title}</strong>
            </button>
          ) : (
            <span />
          )}
          {post.next ? (
            <button type="button" className="article-nav-card is-next" onClick={() => openPath(post.next!.path)}>
              <span>Newer →</span>
              <strong>{post.next.title}</strong>
            </button>
          ) : (
            <span />
          )}
        </div>

        {post.backlinks.length > 0 && (
          <section className="backlinks">
            <h3>Linked from</h3>
            <ul>
              {post.backlinks.map((link) => (
                <li key={link.path}>
                  <button type="button" className="link-button" onClick={() => openPath(link.path)}>
                    {link.title}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="article-colophon">
          Source: <code>{post.path}</code> · Edit the {isOrg ? "Org" : "Markdown"} source in Git;
          the site rebuilds on push.
        </p>
      </footer>

      {outlineOpen && focused && (
        <aside className="outline-panel" aria-label="Article outline">
          <header>
            <h3>Outline</h3>
            <button type="button" onClick={() => runCommand("toggle-outline")} aria-label="Close outline">
              ×
            </button>
          </header>
          <nav>
            {outline.length === 0 && <p className="empty-hint">No headings.</p>}
            {outline.map((heading) => (
              <button
                type="button"
                key={heading.id}
                className="outline-entry"
                style={{ paddingLeft: `${(heading.depth - 1) * 10 + 10}px` }}
                onClick={() => scrollToHeading(heading.id)}
              >
                {heading.state && (
                  <span className={`outline-state state-${heading.state.toLowerCase()}`}>
                    {heading.state}
                  </span>
                )}
                {heading.text}
              </button>
            ))}
          </nav>
        </aside>
      )}

      {hints.map((hint) => (
        <span
          className="link-hint"
          key={`${hint.key}-${hint.top}-${hint.left}`}
          style={{ top: hint.top, left: hint.left }}
        >
          {hint.key}
        </span>
      ))}
    </div>
  );
}
