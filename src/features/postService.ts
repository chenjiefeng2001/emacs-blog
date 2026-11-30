import type { AppBuffer, CompiledPost } from "@/shared/types";
import { loadPost } from "@/content/contentLoader";
import { publishedPosts } from "@/content/selectors";
import { workspaceStore } from "@/stores/workspaceStore";
import { openPath } from "@/runtime/buffer/bufferManager";

/** Lazily fetch and cache the compiled article for a markdown buffer. */
export async function ensurePostForBuffer(bufferId: string): Promise<CompiledPost> {
  const state = workspaceStore.getState();
  const buffer = state.buffers[bufferId];
  if (!buffer) throw new Error("Buffer no longer exists");
  if (buffer.post) return buffer.post;
  if (!buffer.route) throw new Error(`No route for buffer ${buffer.name}`);

  state.patchBuffer(bufferId, { loading: true, error: undefined });
  try {
    const post = await loadPost(buffer.route);
    workspaceStore.getState().patchBuffer(bufferId, {
      post,
      loading: false,
      error: undefined,
      name: buffer.name,
    });
    return post;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    workspaceStore.getState().patchBuffer(bufferId, { loading: false, error: message });
    workspaceStore.getState().pushMessage(`Cannot open ${buffer.route}: ${message}`, "error");
    throw error;
  }
}

export async function ensurePost(buffer: AppBuffer): Promise<CompiledPost> {
  return ensurePostForBuffer(buffer.id);
}

export async function openRandomPost(): Promise<string | null> {
  const posts = publishedPosts(workspaceStore.getState().posts);
  if (posts.length === 0) {
    workspaceStore.getState().pushMessage("No published articles", "hint");
    return null;
  }
  const post = posts[Math.floor(Math.random() * posts.length)];
  return openPath(post.path);
}
