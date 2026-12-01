import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { activateListingItem } from "@/features/items";
import {
  EmacsInteractiveList,
  type EmacsListRow,
} from "@/components/emacs/EmacsInteractiveList";
import { CommandIcon } from "@/components/Icon";

export function ListingView({
  buffer,
  focused,
}: {
  buffer: AppBuffer;
  focused: boolean;
}) {
  const data = buffer.listing;
  const cursor = Math.min(data?.cursor ?? 0, Math.max(0, (data?.items.length ?? 1) - 1));

  if (!data) return <div className="view listing-view">Listing has no data.</div>;

  const rows: EmacsListRow[] = data.items.map((item, index) => ({
    key: `${item.label}-${index}`,
    className: "listing-line",
    ariaLabel: `Open ${item.label}`,
    preview: `${item.label}${item.description ? ` — ${item.description}` : ""}${
      item.meta ? ` · ${item.meta}` : ""
    }`,
    onActivate: () => activateListingItem(item),
    columns: [
      {
        content: String(index + 1).padStart(2, "0"),
        width: "3ch",
        className: "listing-index",
      },
      { content: item.label, width: "28ch", className: "listing-label" },
      {
        content: item.description ?? "",
        className: "listing-description",
      },
      { content: item.meta ?? "", width: "30ch", className: "listing-meta" },
    ],
  }));

  return (
    <div className="view listing-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">{data.title}</h2>
          <p className="view-subtitle">{data.subtitle}</p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("open-this-item")}>
            <CommandIcon command="open-this-item" />
            Open RET
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            <CommandIcon command="kill-this-buffer" />
            Close
          </button>
        </div>
      </header>

      <EmacsInteractiveList
        rows={rows}
        cursor={cursor}
        focused={focused}
        ariaLabel={data.title}
        className="listing-items"
        emptyText={data.emptyText ?? "Nothing here."}
      />

      <footer className="view-footer">
        <span>
          n/p move · RET open ·{" "}
          {buffer.type === "buffer-list" ? "d kill · " : ""}q close
        </span>
        <span>{data.items.length} item(s)</span>
      </footer>
    </div>
  );
}
