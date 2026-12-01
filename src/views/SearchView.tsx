import { useEffect, useRef, useState } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { openPath } from "@/runtime/buffer/bufferManager";
import { rerunSearch } from "@/features/searchService";
import {
  EmacsInteractiveList,
  type EmacsListRow,
} from "@/components/emacs/EmacsInteractiveList";
import { CommandIcon } from "@/components/Icon";

const QUICK_QUERIES = [
  { label: "Org notes", query: "type:org" },
  { label: "Open TODOs", query: "is:todo" },
  { label: "Notes", query: "category:notes" },
  { label: "Projects", query: "category:projects" },
];

export function SearchView({
  buffer,
  focused,
}: {
  buffer: AppBuffer;
  focused: boolean;
}) {
  const data = buffer.search;
  const [query, setQuery] = useState(data?.query ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(data?.query ?? "");
  }, [buffer.id, data?.query]);

  useEffect(() => {
    if (!data?.query.trim()) inputRef.current?.focus();
  }, [buffer.id]);

  const cursor = Math.min(data?.cursor ?? 0, Math.max(0, (data?.hits.length ?? 1) - 1));

  if (!data) return <div className="view search-view">Search buffer has no data.</div>;

  const hits = data.hits;

  const runQuick = (next: string) => {
    setQuery(next);
    void rerunSearch(buffer.id, next);
  };

  const rows: EmacsListRow[] = hits.map((hit, index) => ({
    key: `${hit.id}-${index}`,
    className: "search-line",
    ariaLabel: `Open ${hit.title}`,
    preview: `${hit.title}${hit.description ? ` — ${hit.description}` : ""}${
      hit.tags?.length ? ` · ${hit.tags.map((tag) => `#${tag}`).join(" ")}` : ""
    }`,
    onActivate: () => openPath(hit.path),
    columns: [
      {
        content: String(index + 1).padStart(2, "0"),
        width: "3ch",
        className: "search-index",
      },
      {
        content: (
          <>
            <span className="search-hit-title">{hit.title}</span>
            <span className={`format-badge format-${hit.format ?? "markdown"}`}>
              {hit.format === "org" ? "ORG" : "MD"}
            </span>
            {hit.openTodoCount ? (
              <span className="todo-badge">{hit.openTodoCount} TODO</span>
            ) : null}
          </>
        ),
        className: "search-hit-main",
      },
      {
        content: hit.route || hit.path,
        width: "28ch",
        className: "search-hit-path",
      },
      {
        content: hit.description ?? "",
        className: "search-hit-desc",
      },
      {
        content: hit.date ?? "",
        width: "10ch",
        className: "search-hit-date",
      },
    ],
  }));

  return (
    <div className="view search-view">
      <header className="view-header search-header">
        <div>
          <h2 className="view-title">*Search*</h2>
          <p className="view-subtitle">
            {data.query
              ? `${hits.length} result${hits.length === 1 ? "" : "s"} for “${data.query}”`
              : "Filters: tag:, category:, type:org, is:todo."}
          </p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("search-blog")}>
            <CommandIcon command="search-blog" />
            New search
          </button>
          <button type="button" onClick={() => runCommand("list-todos")}>
            <CommandIcon command="list-todos" />
            TODO
          </button>
          <button type="button" onClick={() => runCommand("blog-tags")}>
            <CommandIcon command="blog-tags" />
            Tags
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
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
        <span className="search-form-label">Regexp</span>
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
          <CommandIcon command="search-blog" />
          Search
        </button>
        {QUICK_QUERIES.map((entry) => (
          <button
            type="button"
            key={entry.query}
            className="search-quick-link"
            onClick={() => runQuick(entry.query)}
          >
            {entry.label}
          </button>
        ))}
      </form>

      {buffer.error && <div className="inline-error">{buffer.error}</div>}
      {buffer.loading && <div className="loading-row">Searching…</div>}

      <EmacsInteractiveList
        rows={rows}
        cursor={cursor}
        focused={focused}
        ariaLabel="Search results"
        className="search-results"
        emptyText={
          data.query
            ? `No matches for “${data.query}”. Try M-x blog-tags.`
            : "Type a query and RET to search."
        }
      />

      <footer className="view-footer">
        <span>n/p move · RET open · q close</span>
        <span>{buffer.loading ? "indexing…" : `${hits.length} hit(s)`}</span>
      </footer>
    </div>
  );
}
