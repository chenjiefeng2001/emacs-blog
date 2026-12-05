import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import {
  ensureGraph,
  getCurrentBuffer,
  showBuffer,
} from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { selectedGraphNode } from "@/features/graph";

function openGraph(focusRoute?: string) {
  const data = workspaceStore.getState().graph;
  if (!data) {
    workspaceStore
      .getState()
      .pushMessage("Graph data is unavailable; rebuild the content", "error");
    return;
  }
  showBuffer(ensureGraph(data, focusRoute));
  workspaceStore
    .getState()
    .pushMessage(focusRoute ? "Graph focused on current buffer" : "Relationship graph", "info");
}

export function registerGraphCommands(registry: CommandRegistry): void {
  registry.register({
    name: "open-graph",
    description: "Open the article and note relationship graph",
    run() {
      openGraph();
    },
  });

  registry.register({
    name: "graph-current-buffer",
    description: "Show the relationship graph around the current article",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.route || (buffer.type !== "markdown" && buffer.type !== "org")) {
        workspaceStore.getState().pushMessage("Open an article or note first", "hint");
        return;
      }
      openGraph(buffer.route);
    },
  });

  registry.register({
    name: "graph-focus-selected",
    description: "Focus the graph on the selected node",
    run() {
      const buffer = getCurrentBuffer();
      if (!buffer?.graph) {
        workspaceStore.getState().pushMessage("Not in the graph view", "hint");
        return;
      }
      const node = selectedGraphNode(buffer.graph);
      if (!node) {
        workspaceStore.getState().pushMessage("No node at point", "hint");
        return;
      }
      workspaceStore.getState().patchBuffer(buffer.id, {
        graph: { ...buffer.graph, focusRoute: node.route, cursor: 0 },
      });
      workspaceStore
        .getState()
        .pushMessage(`Graph focused on ${node.title}`, "info");
    },
  });
}
