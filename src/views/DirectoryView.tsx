import { useEffect, useMemo, useRef } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { filteredEntries } from "@/features/directory";
import {
  openPath,
  patchDirectory,
} from "@/runtime/buffer/bufferManager";

export function DirectoryView({ buffer }: { buffer: AppBuffer }) {
  const data = buffer.directory;
  const listRef = useRef<HTMLDivElement>(null);
  const entries = useMemo(
    () => (data ? filteredEntries(data) : []),
    [data?.entries, data?.filter],
  );

  const cursor = Math.min(data?.cursor ?? 0, Math.max(0, entries.length - 1));

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const selected = container.querySelector<HTMLElement>("[data-selected='true']");
    selected?.scrollIntoView({ block: "nearest" });
  }, [cursor, data?.filter]);

  if (!data) {
    return <div className="view directory-view">Directory buffer has no data.</div>;
  }

  const segments = data.path === "/" ? [] : data.path.replace(/^\//, "").split("/");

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
      </div>

      <div className="directory-list" ref={listRef} role="listbox" aria-label="Directory entries">
        {entries.map((entry, index) => (
          <button
            type="button"
            role="option"
            aria-selected={index === cursor}
            data-selected={index === cursor}
            className={`directory-entry ${index === cursor ? "is-selected" : ""} ${
              entry.type === "directory" ? "is-dir" : "is-file"
            }`}
            key={entry.path}
            onClick={() => openPath(entry.path)}
          >
            <span className="directory-kind">{entry.type === "directory" ? "[DIR]" : "[MD]"}</span>
            <span className="directory-name">{entry.name}</span>
            <span className="directory-path">{entry.path}</span>
          </button>
        ))}
        {entries.length === 0 && (
          <div className="empty-state">
            {data.filter ? `No entries matching “${data.filter}”.` : "Empty directory."}
          </div>
        )}
      </div>

      <footer className="view-footer">
        <span>
          {entries.length} entr{entries.length === 1 ? "y" : "ies"}
          {data.filter ? ` (filtered from ${data.entries.length})` : ""}
        </span>
        <span>
          <kbd>RET</kbd> open · <kbd>DEL</kbd> parent · <kbd>/</kbd> filter · <kbd>q</kbd> close
        </span>
      </footer>
    </div>
  );
}
