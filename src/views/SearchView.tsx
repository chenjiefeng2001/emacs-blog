import { useEffect, useRef, useState } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { openPath } from "@/runtime/buffer/bufferManager";
import { rerunSearch } from "@/features/searchService";

const QUICK_QUERIES = [
  { label: "Org notes", query: "type:org" },
  { label: "Open TODOs", query: "is:todo" },
  { label: "Notes", query: "category:notes" },
  { label: "Projects", query: "category:projects" },
];

export function SearchView({ buffer }: { buffer: AppBuffer }) {
  const data = buffer.search;
  const [query, setQuery] = useState(data?.query ?? "");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(data?.query ?? "");
  }, [buffer.id, data?.query]);

  useEffect(() => {
    if (!data?.query.trim()) inputRef.current?.focus();
  }, [buffer.id]);

  const cursor = Math.min(data?.cursor ?? 0, Math.max(0, (data?.hits.length ?? 1) - 1));

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    container
      .querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor, data?.hits.length]);

  if (!data) return <div className="view search-view">Search buffer has no data.</div>;

  const hits = data.hits;

  const runQuick = (next: string) => {
    setQuery(next);
    void rerunSearch(buffer.id, next);
  };

  return (
    <div className="view search-view">
      <header className="view-header search-header">
        <div>
          <h2 className="view-title">{data.title}</h2>
          <p className="view-subtitle">
            {data.query
              ? `${hits.length} result${hits.length === 1 ? "" : "s"} for “${data.query}”`
              : "Search articles, notes and metadata. Filters: tag:, category:, type:org, is:todo."}
          </p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("search-blog")}>
            New search
          </button>
          <button type="button" onClick={() => runCommand("list-todos")}>
            TODO
          </button>
          <button type="button" onClick={() => runCommand("blog-tags")}>
            Tags
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            Close
          </button>
        </div>
      </header>

      <div className="search-quick">
        <span>Quick:</span>
        {QUICK_QUERIES.map((entry) => (
          <button
            type="button"
            key={entry.query}
            className="search-quick-chip"
            onClick={() => runQuick(entry.query)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <form
        className="search-form"
        onSubmit={(event) => {
          event.preventDefault();
          void rerunSearch(buffer.id, query);
        }}
      >
        <span className="search-form-label">Search</span>
        <input
          ref={inputRef}
          value={query}
          placeholder="kernel, 调度, tag:linux, type:org, is:todo…"
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") event.currentTarget.blur();
          }}
        />
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      {buffer.error && <div className="inline-error">{buffer.error}</div>}

      <div className="search-results" ref={listRef} aria-label="Search results">
        {buffer.loading && <div className="loading-row">Searching…</div>}

        {!buffer.loading &&
          hits.map((hit, index) => (
            <button
              type="button"
              aria-current={index === cursor ? "true" : undefined}
              data-selected={index === cursor}
              className={`search-hit ${index === cursor ? "is-selected" : ""}`}
              key={`${hit.id}-${index}`}
              onClick={() => openPath(hit.path)}
            >
              <span className="search-hit-index">{String(index + 1).padStart(2, "0")}</span>
              <span className="search-hit-main">
                <span className="search-hit-title">
                  {hit.title}
                  <span className={`format-badge format-${hit.format ?? "markdown"}`}>
                    {hit.format === "org" ? "ORG" : "MD"}
                  </span>
                  {hit.openTodoCount ? (
                    <span className="todo-badge">{hit.openTodoCount} TODO</span>
                  ) : null}
                </span>
                <span className="search-hit-path">{hit.route || hit.path}</span>
                {hit.description && <span className="search-hit-desc">{hit.description}</span>}
                {hit.tags && hit.tags.length > 0 && (
                  <span className="search-hit-tags">
                    {hit.tags.map((tag) => (
                      <span className="tag-chip tag-chip-sm" key={tag}>
                        #{tag}
                      </span>
                    ))}
                  </span>
                )}
              </span>
              {hit.date && <span className="search-hit-date">{hit.date}</span>}
            </button>
          ))}

        {!buffer.loading && data.query && hits.length === 0 && (
          <div className="empty-state">
            <p>No matches for “{data.query}”.</p>
            <p className="empty-hint">
              Try a shorter query, a tag, or <kbd>M-x blog-tags</kbd>.
            </p>
          </div>
        )}
      </div>

      <footer className="view-footer">
        <span>
          <kbd>n</kbd>/<kbd>p</kbd> move · <kbd>RET</kbd> open · <kbd>q</kbd> close
        </span>
        <span>{buffer.loading ? "indexing…" : `${hits.length} hit(s)`}</span>
      </footer>
    </div>
  );
}
