import { useEffect, useMemo, useRef } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import {
  entryKind,
  formatBytes,
  formatModified,
  visibleDirectoryEntries,
} from "@/features/directory";
import {
  openPath,
  patchDirectory,
} from "@/runtime/buffer/bufferManager";

export function DirectoryView({ buffer }: { buffer: AppBuffer }) {
  const data = buffer.directory;
  const listRef = useRef<HTMLDivElement>(null);
  const entries = useMemo(
    () => (data ? visibleDirectoryEntries(data) : []),
    [data?.entries, data?.filter, data?.sort, data?.showHidden],
  );

  const cursor = Math.min(data?.cursor ?? 0, Math.max(0, entries.length - 1));

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    container
      .querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor, data?.filter, data?.sort]);

  if (!data) {
    return <div className="view directory-view">Directory buffer has no data.</div>;
  }

  const segments = data.path === "/" ? [] : data.path.replace(/^\//, "").split("/");

  const toggleMark = (path: string, index: number) => {
    const marks = data.marks.includes(path)
      ? data.marks.filter((mark) => mark !== path)
      : [...data.marks, path];
    patchDirectory(buffer.id, { marks, cursor: index });
  };

  return (
    <div className="view directory-view">
      <header className="view-header">
        <div className="breadcrumbs">
          <button type="button" onClick={() => openPath("/")}>
            ~/
          </button>
          {segments.map((segment, index) => {
            const path = `/${segments.slice(0, index + 1).join("/")}`;
            return (
              <span className="breadcrumb" key={path}>
                <span className="breadcrumb-sep">/</span>
                <button type="button" onClick={() => openPath(path)}>
                  {segment}
                </button>
              </span>
            );
          })}
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("directory-up")}>
            ← Parent
          </button>
          <button type="button" onClick={() => runCommand("refresh-directory")}>
            Refresh
          </button>
          <button type="button" onClick={() => runCommand("cycle-directory-sort")}>
            Sort: {data.sort}
          </button>
          <button type="button" onClick={() => runCommand("toggle-directory-hidden")}>
            {data.showHidden ? "Hide dotfiles" : "Show hidden"}
          </button>
          <button type="button" onClick={() => runCommand("filter-directory")}>
            Filter /
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            Close
          </button>
        </div>
      </header>

      <div className="directory-filter">
        <span className="directory-filter-label">Filter</span>
        <input
          value={data.filter}
          placeholder="type to narrow this directory…"
          spellCheck={false}
          onChange={(event) =>
            patchDirectory(buffer.id, { filter: event.target.value, cursor: 0 })
          }
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              patchDirectory(buffer.id, { filter: "", cursor: 0 });
              event.currentTarget.blur();
            }
            if (event.key === "Enter") {
              event.preventDefault();
              runCommand("open-this-item");
            }
          }}
        />
        {data.marks.length > 0 && (
          <span className="directory-marks">{data.marks.length} marked</span>
        )}
      </div>

      <div className="directory-list" ref={listRef} aria-label="Directory entries">
        <div className="directory-row directory-head">
          <span />
          <span>Type</span>
          <span>Name</span>
          <span>Size</span>
          <span>Modified</span>
        </div>

        {entries.map((entry, index) => {
          const marked = data.marks.includes(entry.path);
          return (
            <div
              key={entry.path}
              data-selected={index === cursor}
              className={`directory-entry ${index === cursor ? "is-selected" : ""} ${
                entry.type === "directory" ? "is-dir" : "is-file"
              } ${marked ? "is-marked" : ""}`}
              onMouseDown={() => patchDirectory(buffer.id, { cursor: index })}
            >
              <button
                type="button"
                className={`directory-mark ${marked ? "is-marked" : ""}`}
                aria-label={`${marked ? "Unmark" : "Mark"} ${entry.name}`}
                onClick={() => toggleMark(entry.path, index)}
              >
                {marked ? "■" : "□"}
              </button>
              <button
                type="button"
                className="directory-open"
                onClick={() => openPath(entry.path)}
              >
                <span className="directory-kind">{entryKind(entry)}</span>
                <span className="directory-name">
                  {entry.name}
                  {entry.type === "directory" ? "/" : ""}
                </span>
                <span className="directory-size">{formatBytes(entry.size)}</span>
                <span className="directory-modified">{formatModified(entry.modified)}</span>
              </button>
            </div>
          );
        })}

        {entries.length === 0 && (
          <div className="empty-state">
            {data.filter ? `No entries matching “${data.filter}”.` : "Empty directory."}
          </div>
        )}
      </div>

      <footer className="view-footer">
        <span>
          {entries.length} entr{entries.length === 1 ? "y" : "ies"}
          {data.filter ? ` (filtered from ${data.entries.length})` : ""} · sort {data.sort}
          {data.showHidden ? " · hidden visible" : ""}
        </span>
        <span>
          <kbd>RET</kbd> open · <kbd>o</kbd> other window · <kbd>s</kbd> sort ·{" "}
          <kbd>m</kbd> mark · <kbd>C</kbd> copy marked
        </span>
      </footer>
    </div>
  );
}
