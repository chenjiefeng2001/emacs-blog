import type { AppBuffer, LeafWindow } from "@/shared/types";
import { getModeDefinition } from "@/runtime/mode/modes";
import { listLeaves } from "@/runtime/window/windowManager";
import { useWorkspace } from "@/stores/hooks";

export function ModeLine({
  window: leaf,
  buffer,
  active,
}: {
  window: LeafWindow;
  buffer?: AppBuffer;
  active: boolean;
}) {
  const windows = useWorkspace((state) => state.windows);
  const leaves = listLeaves(windows);
  const index = leaves.findIndex((entry) => entry.id === leaf.id);
  const mode = getModeDefinition(buffer?.mode ?? "dashboard");

  const rightLabel = (() => {
    if (!buffer) return "no buffer";
    if (buffer.type === "markdown" || buffer.type === "org") {
      return buffer.post?.date ?? buffer.path ?? "";
    }
    if (buffer.type === "directory") return buffer.directory?.path ?? buffer.path ?? "";
    if (buffer.type === "search") {
      return `${buffer.search?.hits.length ?? 0} hit(s)`;
    }
    if (buffer.type === "listing") return `${buffer.listing?.items.length ?? 0} item(s)`;
    if (buffer.type === "todo") return `${buffer.todo?.filter ?? "all"} filter`;
    if (buffer.type === "graph") {
      return `${buffer.graph?.data.nodes.length ?? 0} node(s)`;
    }
    if (buffer.type === "pdf") return "PDF attachment";
    if (buffer.type === "image") return "image";
    if (buffer.type === "code") return buffer.asset?.language ?? "code";
    if (buffer.type === "keymap") return "customizable";
    if (buffer.type === "messages") return "system";
    if (buffer.type === "help") return "generated";
    return "";
  })();

  return (
    <footer className={`mode-line ${active ? "is-active" : "is-inactive"}`}>
      <span className="mode-line-state">{buffer?.draft ? "-DDD:**-" : "-UUU:**-"}</span>
      <span className="mode-line-name">{buffer?.name ?? "*empty*"}</span>
      <span className="mode-line-mode">{mode.label}</span>
      <span className="mode-line-encoding">UTF-8</span>
      <span className="mode-line-spacer" />
      <span className="mode-line-right">{rightLabel}</span>
      {index >= 0 && leaves.length > 1 && (
        <span className="mode-line-window">
          [{index + 1}/{leaves.length}]
        </span>
      )}
    </footer>
  );
}
