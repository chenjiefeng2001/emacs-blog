import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { getCurrentBuffer } from "@/runtime/buffer/bufferManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { ensurePost } from "@/features/postService";
import { openBacklinks } from "@/features/listingService";
import { absoluteUrlFor } from "@/runtime/url/urlSync";

function currentMarkdown() {
  const buffer = getCurrentBuffer();
  if (!buffer || (buffer.type !== "markdown" && buffer.type !== "org")) {
    workspaceStore.getState().pushMessage("This command needs an open article", "hint");
    return null;
  }
  return buffer;
}

async function copyText(text: string) {
  if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
  await navigator.clipboard.writeText(text);
}

export function registerMarkdownCommands(registry: CommandRegistry): void {
  registry.register({
    name: "markdown-follow-link",
    description: "Follow the link at point (RET on the source line)",
    run() {
      const buffer = currentMarkdown();
      if (!buffer) return;
      void registry.invoke("open-this-item");
    },
  });

  registry.register({
    name: "toggle-outline",
    description: "Fold or unfold the heading at point",
    run() {
      const buffer = currentMarkdown();
      if (!buffer) return;
      void registry.invoke("org-toggle-fold");
    },
  });

  registry.register({
    name: "markdown-copy-link",
    description: "Copy a shareable link to the current article",
    async run() {
      const buffer = currentMarkdown();
      if (!buffer) return;
      if (!buffer.route) {
        workspaceStore
          .getState()
          .pushMessage("This article has no shareable route", "error");
        return;
      }
      const url = absoluteUrlFor(buffer.route);
      try {
        await copyText(url);
        workspaceStore.getState().pushMessage(`Copied: ${url}`, "success");
      } catch {
        workspaceStore
          .getState()
          .pushMessage(`Clipboard unavailable; copy manually: ${url}`, "error");
      }
    },
  });

  registry.register({
    name: "markdown-backlinks",
    description: "Show backlinks for the current article",
    async run() {
      const buffer = currentMarkdown();
      if (!buffer) return;
      const post = await ensurePost(buffer);
      openBacklinks(post);
    },
  });
}
