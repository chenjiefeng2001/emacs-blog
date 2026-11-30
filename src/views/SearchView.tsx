import { useEffect, useRef, useState } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { openPath } from "@/runtime/buffer/bufferManager";
import { rerunSearch } from "@/features/searchService";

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

  return (
    <div className="view search-view">
      <header className="view-header search-header">
        <div>
          <h2 className="view-title">{data.title}</h2>
          <p className="view-subtitle">
            {data.query
              ? `${hits.length} result${hits.length === 1 ? "" : "s"} for “${data.query}”`
              : "Type a query, then press RET. Chinese is indexed with bigrams; English uses prefixes."}
          </p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("search-blog")}>
            New search
          </button>
          <button type="button" onClick={() => runCommand("blog-tags")}>
            Tags
          </button>
          <button type="button" onClick={() => runCommand("blog-archive")}>
            Archive
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            Close
          </button>
        </div>
      </header>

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
          placeholder="operating system, 调度, buffer…"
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

      <div className="search-results" ref={listRef} role="listbox" aria-label="Search results">
        {buffer.loading && <div className="loading-row">Searching…</div>}

        {!buffer.loading &&
          hits.map((hit, index) => (
            <button
              type="button"
              role="option"
              aria-selected={index === cursor}
              data-selected={index === cursor}
              className={`search-hit ${index === cursor ? "is-selected" : ""}`}
              key={`${hit.id}-${index}`}
              onClick={() => openPath(hit.path)}
            >
              <span className="search-hit-index">{String(index + 1).padStart(2, "0")}</span>
              <span className="search-hit-main">
                <span className="search-hit-title">{hit.title}</span>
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
