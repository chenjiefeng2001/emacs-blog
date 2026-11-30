import { useEffect, useRef } from "react";
import type { AppBuffer } from "@/shared/types";
import { runCommand } from "@/app/runCommand";
import { activateListingItem } from "@/features/items";

export function ListingView({ buffer }: { buffer: AppBuffer }) {
  const data = buffer.listing;
  const listRef = useRef<HTMLDivElement>(null);
  const cursor = Math.min(data?.cursor ?? 0, Math.max(0, (data?.items.length ?? 1) - 1));

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>("[data-selected='true']")
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor, data?.items.length]);

  if (!data) return <div className="view listing-view">Listing has no data.</div>;

  return (
    <div className="view listing-view">
      <header className="view-header">
        <div>
          <h2 className="view-title">{data.title}</h2>
          <p className="view-subtitle">{data.subtitle}</p>
        </div>
        <div className="view-actions">
          <button type="button" onClick={() => runCommand("open-this-item")}>
            Open RET
          </button>
          <button type="button" onClick={() => runCommand("kill-this-buffer")}>
            Close
          </button>
        </div>
      </header>

      <div className="listing-items" ref={listRef} role="listbox" aria-label={data.title}>
        {data.items.map((item, index) => (
          <button
            type="button"
            role="option"
            aria-selected={index === cursor}
            data-selected={index === cursor}
            className={`listing-item ${index === cursor ? "is-selected" : ""}`}
            key={`${item.label}-${index}`}
            onClick={() => activateListingItem(item)}
          >
            <span className="listing-index">{String(index + 1).padStart(2, "0")}</span>
            <span className="listing-main">
              <span className="listing-label">{item.label}</span>
              {item.description && (
                <span className="listing-description">{item.description}</span>
              )}
            </span>
            {item.meta && <span className="listing-meta">{item.meta}</span>}
          </button>
        ))}

        {data.items.length === 0 && (
          <div className="empty-state">
            <p>{data.emptyText ?? "Nothing here."}</p>
          </div>
        )}
      </div>

      <footer className="view-footer">
        <span>
          <kbd>n</kbd>/<kbd>p</kbd> move · <kbd>RET</kbd> open ·{" "}
          {buffer.type === "buffer-list" && (
            <>
              <kbd>d</kbd> kill ·{" "}
            </>
          )}
          <kbd>q</kbd> close
        </span>
        <span>{data.items.length} item(s)</span>
      </footer>
    </div>
  );
}
