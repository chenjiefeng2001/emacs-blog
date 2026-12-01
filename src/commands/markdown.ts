import type { CommandRegistry } from "@/runtime/command/commandRegistry";
import { getCurrentBuffer, ensureScratch, showBuffer } from "@/runtime/buffer/bufferManager";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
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
    description: "Show link hints and follow one by key",
    run() {
      const buffer = currentMarkdown();
      if (!buffer) return;
      workspaceStore.getState().setLinkHintsActive(true);
      workspaceStore
        .getState()
        .pushMessage("Follow link: press a hint key, or Esc to cancel", "hint");
    },
  });

  registry.register({
    name: "toggle-outline",
    description: "Toggle the article outline panel",
    run() {
      const buffer = currentMarkdown();
      if (!buffer) return;
      const next = !workspaceStore.getState().outlineOpen;
      workspaceStore.getState().setOutlineOpen(next);
      workspaceStore.getState().pushMessage(`Outline ${next ? "opened" : "closed"}`, "info");
    },
  });

  registry.register({
    name: "markdown-outline",
    description: "Show the article outline",
    run() {
      const buffer = currentMarkdown();
      if (!buffer) return;
      workspaceStore.getState().setOutlineOpen(true);
      workspaceStore.getState().pushMessage("Outline opened", "info");
    },
  });

  registry.register({
    name: "view-source",
    description: "View the raw Markdown source of the current article",
    async run() {
      const buffer = currentMarkdown();
      if (!buffer?.path) return;
      try {
        const source = await getVirtualFilesystem().readFile(buffer.path);
        const id = ensureScratch(
          source,
          `*Source: ${buffer.name}*`,
          `source:${buffer.path}`,
        );
        showBuffer(id);
        workspaceStore.getState().pushMessage(`Source: ${buffer.path}`, "success");
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        workspaceStore.getState().pushMessage(`Cannot read source: ${message}`, "error");
      }
    },
  });

  registry.register({
    name: "markdown-copy-link",
    description: "Copy a shareable link to the current article",
    async run() {
      const buffer = currentMarkdown();
      if (!buffer?.route) return;
      const url = absoluteUrlFor(buffer.route);
      try {
        await copyText(url);
        workspaceStore.getState().pushMessage(`Copied: ${url}`, "success");
      } catch {
        workspaceStore
          .getState()
          .pushMessage(`Shareable link: ${url}`, "info");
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
