import type { CompiledPost } from "@/shared/types";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { workspaceStore } from "@/stores/workspaceStore";

const sourceCache = new Map<string, Promise<string>>();

/** Fetch the raw Markdown/Org text once per virtual path. */
export function loadSource(path: string): Promise<string> {
  const cached = sourceCache.get(path);
  if (cached) return cached;
  const promise = getVirtualFilesystem().readFile(path).catch((error) => {
    sourceCache.delete(path);
    throw error;
  });
  sourceCache.set(path, promise);
  return promise;
}

/**
 * Make a source-backed buffer usable without waiting for the compiled post.
 * The post data is only metadata now (title, todos, backlinks); the body is
 * always the raw file, exactly as an editor would show it.
 */
export async function ensureSourceForBuffer(
  bufferId: string,
  post?: CompiledPost,
): Promise<string | null> {
  const state = workspaceStore.getState();
  const buffer = state.buffers[bufferId];
  if (!buffer?.path) return null;
  if (buffer.source) return buffer.source;

  state.patchBuffer(bufferId, { loading: true, error: undefined });
  try {
    const source = await loadSource(buffer.path);
    workspaceStore.getState().patchBuffer(bufferId, {
      source,
      loading: false,
      error: undefined,
      ...(post ? { post } : {}),
    });
    return source;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    workspaceStore.getState().patchBuffer(bufferId, { loading: false, error: message });
    workspaceStore
      .getState()
      .pushMessage(`Cannot read ${buffer.path}: ${message}`, "error");
    return null;
  }
}
