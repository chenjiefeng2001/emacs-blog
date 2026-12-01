import { useMemo } from "react";
import type { AppBuffer, DirectoryEntry } from "@/shared/types";
import {
  formatBytes,
  formatModified,
  visibleDirectoryEntries,
} from "@/features/directory";
import { openPath, patchDirectory } from "@/runtime/buffer/bufferManager";
import {
  EmacsInteractiveList,
  type EmacsListRow,
} from "@/components/emacs/EmacsInteractiveList";

function permissions(entry: DirectoryEntry): string {
  return entry.type === "directory" ? "drwxr-xr-x" : "-rw-r--r--";
}

function diredName(entry: DirectoryEntry): string {
  if (entry.name === "..") return "..";
  return `${entry.name}${entry.type === "directory" ? "/" : ""}`;
}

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
      preview: `${permissions(entry)} ${formatBytes(entry.size)} ${formatModified(
        entry.modified,
      )} ${diredName(entry)}`,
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
          {marked ? "*" : " "}
        </button>
      ),
      onActivate: () => openPath(entry.path),
      columns: [
        { content: permissions(entry), width: "11ch", className: "dired-perms" },
        {
          content: formatBytes(entry.size),
          width: "8ch",
          align: "right",
          className: "dired-size",
        },
        { content: formatModified(entry.modified), width: "11ch", className: "dired-modified" },
        { content: diredName(entry), className: "dired-name" },
      ],
    };
  });

  return (
    <div className="view directory-view">
      <div className="dired-title">
        <span>{data.path === "/" ? "~/" : `~${data.path}`}:</span>
        {data.filter && <span className="dired-filter"> filter: “{data.filter}”</span>}
        {data.showHidden && <span className="dired-note"> hidden visible</span>}
      </div>

      <EmacsInteractiveList
        rows={rows}
        cursor={cursor}
        focused={focused}
        ariaLabel="Directory entries"
        className="directory-list"
        emptyText={data.filter ? `No entries matching “${data.filter}”.` : "Empty directory."}
      />

      <footer className="view-footer">
        <span>
          {entries.length} entr{entries.length === 1 ? "y" : "ies"}
          {data.marks.length > 0 ? ` · ${data.marks.length} marked` : ""}
        </span>
        <span>RET open · ^ parent · g refresh · m mark · s sort · q close</span>
      </footer>
    </div>
  );
}
