import type { AppBuffer } from "@/shared/types";
import { activateListingItem } from "@/features/items";
import { patchListingCursor } from "@/features/listingService";
import { formatBytes } from "@/features/directory";
import { workspaceStore } from "@/stores/workspaceStore";
import { findLeaf, listLeaves } from "@/runtime/window/windowManager";
import {
  EmacsInteractiveList,
  type EmacsListRow,
} from "@/components/emacs/EmacsInteractiveList";

/**
 * `*Buffer List*` mimics the classic `M-x list-buffers` table:
 *
 *   CRM  Buffer          Size  Mode          File
 *    *   *GNU Emacs*        0  Fundamental
 *   D    notes/org/…    1234  Org           ~/notes/org/linux-kernel.org
 */
function BufferListRows(buffer: AppBuffer, cursor: number): EmacsListRow[] {
  const data = buffer.listing;
  if (!data) return [];
  const marks = new Set(data.marks ?? []);
  const state = workspaceStore.getState();
  const leaves = listLeaves(state.windows);
  const focusedLeaf = findLeaf(state.windows, state.focusedWindowId);
  const currentId = focusedLeaf ? state.buffers[focusedLeaf.bufferId]?.id : undefined;
  return data.items.map((item, index) => {
    const id = item.action?.type === "buffer" ? item.action.value : "";
    const marked = marks.has(id);
    const target = id ? state.buffers[id] : undefined;
    const editable = target?.type === "scratch" || target?.type === "eshell";
    const modified = Boolean(target?.draft);
    const installedInWindow =
      leaves.some((leaf) => leaf.bufferId === id) && id !== currentId;
    const crm = `${marked ? "D" : id === currentId ? "%" : installedInWindow ? "." : " "}${
      editable ? "-" : "%"
    }${modified ? "*" : "-"}`;
    return {
      key: id || `${item.label}-${index}`,
      className: "listing-line buffer-list-line",
      ariaLabel: `Buffer ${item.label}`,
      preview: `${crm}  ${item.label}  ${formatBytes(item.size)}  ${item.mode ?? ""}  ${item.file ?? ""}`,
      onActivate: () => activateListingItem(item),
      columns: [
        { content: crm, width: "4ch", className: "buffer-crm" },
        { content: item.label, width: "24ch", className: "listing-label" },
        {
          content: formatBytes(item.size),
          width: "8ch",
          align: "right",
          className: "listing-meta",
        },
        { content: item.mode ?? "", width: "16ch", className: "listing-description" },
        { content: item.file ?? "", className: "listing-file" },
      ],
    };
  });
}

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

  if (buffer.type === "buffer-list") {
    return (
      <div className="view listing-view buffer-list-view">
        <div className="emacs-list-header buffer-list-header">
          <span className="buffer-mark-header">CRM</span>
          <span>Buffer</span>
          <span>Size</span>
          <span>Mode</span>
          <span>File</span>
        </div>

        <EmacsInteractiveList
          rows={BufferListRows(buffer, cursor)}
          cursor={cursor}
          focused={focused}
          ariaLabel={data.title}
          className="listing-items"
          emptyText={data.emptyText ?? "No buffers."}
          onCursorChange={(index) => patchListingCursor(buffer.id, index)}
        />

        <footer className="view-footer">
          <span>
            {data.marks?.length ? `${data.marks.length} marked` : "n/p move · RET switch"}
            {" · d mark · u unmark · x execute · q close"}
          </span>
          <span>{data.items.length} buffer(s)</span>
        </footer>
      </div>
    );
  }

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
      { content: item.description ?? "", className: "listing-description" },
      { content: item.meta ?? "", width: "24ch", className: "listing-meta" },
    ],
  }));

  return (
    <div className="view listing-view">
      <div className="listing-title">{data.title}</div>
      {data.subtitle && <div className="listing-subtitle">{data.subtitle}</div>}

      <EmacsInteractiveList
        rows={rows}
        cursor={cursor}
        focused={focused}
        ariaLabel={data.title}
        className="listing-items"
        emptyText={data.emptyText ?? "Nothing here."}
        onCursorChange={(index) => patchListingCursor(buffer.id, index)}
      />

      <footer className="view-footer">
        <span>n/p move · RET open · q close</span>
        <span>{data.items.length} item(s)</span>
      </footer>
    </div>
  );
}

/** Echo-area selection used by list buffers when point moves. */
export function previewListingItem(buffer: AppBuffer, index: number) {
  const item = buffer.listing?.items[index];
  if (!item) return;
  workspaceStore.getState().echoTemporary(
    item.size != null
      ? `${item.label}  ${formatBytes(item.size)}  ${item.mode ?? ""}  ${item.file ?? ""}`
      : `${item.label}${item.description ? ` — ${item.description}` : ""}`,
    "hint",
  );
}
