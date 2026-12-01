import { useMemo } from "react";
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
import {
  EmacsInteractiveList,
  type EmacsListRow,
} from "@/components/emacs/EmacsInteractiveList";
import { CommandIcon } from "@/components/Icon";

export function DirectoryView({
  buffer,
  focused,
}: {
  buffer: AppBuffer;
  focused: boolean;
}) {
  const data = buffer.directory;
  const entries = useMemo(
    () => (data ? visibleDirectoryEntries(data) : []),
    [data?.entries, data?.filter, data?.sort, data?.showHidden],
  );

  const cursor = Math.min(data?.cursor ?? 0, Math.max(0, entries.length - 1));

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

  const rows: EmacsListRow[] = entries.map((entry, index) => {
    const marked = data.marks.includes(entry.path);
    return {
      key: entry.path,
      className: `dired-line ${entry.type === "directory" ? "is-dir" : "is-file"} ${
        marked ? "is-marked" : ""
      }`,
      ariaLabel: `${marked ? "Unmark" : "Mark"} ${entry.name}, or RET to open`,
      preview: `${entryKind(entry)} ${entry.name} · ${formatBytes(entry.size)} · ${formatModified(entry.modified)}`,
      prefix: (
        <button
          type="button"
          className={`directory-mark ${marked ? "is-marked" : ""}`}
          aria-label={`${marked ? "Unmark" : "Mark"} ${entry.name}`}
          onClick={(event) => {
            event.stopPropagation();
            toggleMark(entry.path, index);
          }}
        >
          {marked ? "■" : "□"}
        </button>
      ),
      onActivate: () => openPath(entry.path),
      columns: [
        { content: entryKind(entry), width: "3ch", className: "dired-kind" },
        {
          content: `${entry.name}${entry.type === "directory" ? "/" : ""}`,
          className: "dired-name",
        },
        { content: formatBytes(entry.size), width: "9ch", align: "right", className: "dired-size" },
        {
          content: formatModified(entry.modified),
          width: "16ch",
          className: "dired-modified",
        },
      ],
    };
  });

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
            <CommandIcon command="directory-up" />
            ← Parent
          </button>
          <button type="button" onClick={() => runCommand("refresh-directory")}>
            <CommandIcon command="refresh-directory" />
            Refresh
          </button>
          <button type="button" onClick={() => runCommand("cycle-directory-sort")}>
            <CommandIcon command="cycle-directory-sort" />
            Sort: {data.sort}
          </button>
          <button type="button" onClick={() => runCommand("toggle-directory-hidden")}>
            <CommandIcon command="toggle-directory-hidden" />
            {data.showHidden ? "Hide dotfiles" : "Show hidden"}
          </button>
          <button type="button" onClick={() => runCommand("filter-directory")}>
            <CommandIcon command="filter-directory" />
            Filter /
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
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

      <EmacsInteractiveList
        rows={rows}
        cursor={cursor}
        focused={focused}
        ariaLabel="Directory entries"
        className="directory-list"
        header={[
          { content: "T", width: "3ch", className: "dired-kind" },
          { content: "Name", className: "dired-name" },
          { content: "Size", width: "9ch", align: "right" },
          { content: "Modified", width: "16ch", className: "dired-modified" },
        ]}
        emptyText={
          data.filter ? `No entries matching “${data.filter}”.` : "Empty directory."
        }
      />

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
