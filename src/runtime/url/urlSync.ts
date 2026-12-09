import { BASE_URL } from "@/content/base";
import { encodeRoute, normalizeVfsPath } from "@/shared/paths";
import type { AppBuffer } from "@/shared/types";
import { workspaceStore } from "@/stores/workspaceStore";
import {
  ensureDashboard,
  openPath,
  openRoutePath,
  showBuffer,
} from "@/runtime/buffer/bufferManager";
import { findLeaf } from "@/runtime/window/windowManager";
import { runSearch } from "@/features/searchService";
import { openCategoryListing, openTagListing } from "@/features/listingService";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { APP } from "@/app/config";

export interface RouteTarget {
  path: string;
  search: URLSearchParams;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function stripBase(pathname: string): string {
  const base = BASE_URL;
  if (base === "/") return pathname;
  const noSlash = base.replace(/\/$/, "");
  if (pathname === noSlash) return "/";
  if (pathname.startsWith(base)) return pathname.slice(noSlash.length);
  return pathname;
}

export function currentRoute(): RouteTarget {
  return {
    path: normalizeVfsPath(safeDecode(stripBase(window.location.pathname))),
    search: new URLSearchParams(window.location.search),
  };
}

function encodePath(route: string): string {
  if (route === "/") return "";
  return encodeRoute(route).replace(/^\/+/, "");
}

export function urlFor(route: string, params?: Record<string, string>): string {
  const path = route === "/" ? "" : `${encodePath(route).replace(/\/+$/, "")}/`;
  let url = `${BASE_URL}${path}`;
  if (params) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) search.set(key, value);
    }
    const query = search.toString();
    if (query) url += `?${query}`;
  }
  return url;
}

/** The canonical route for a buffer, or null when it has no URL of its own. */
export function bufferRoute(buffer: AppBuffer): string | null {
  switch (buffer.type) {
    case "dashboard":
      return "/";
    case "markdown":
      return buffer.route ?? null;
    case "directory":
      return buffer.path ?? null;
    case "search":
      return buffer.search?.kind === "current" ? null : "/search";
    case "org":
      return buffer.route ?? null;
    default:
      return null;
  }
}

export function desiredUrl(buffer: AppBuffer): string | null {
  const route = bufferRoute(buffer);
  if (!route) return null;
  if (buffer.type === "search") {
    return urlFor(route, { q: buffer.search?.query ?? "" });
  }
  return urlFor(route);
}

function focusedBuffer(): AppBuffer | null {
  const state = workspaceStore.getState();
  const leaf = findLeaf(state.windows, state.focusedWindowId);
  return leaf ? state.buffers[leaf.bufferId] ?? null : null;
}

function sameLocation(desired: string): boolean {
  const target = new URL(desired, window.location.origin);
  return (
    safeDecode(target.pathname) === safeDecode(window.location.pathname) &&
    target.search === window.location.search
  );
}

export function updateDocumentTitle(buffer: AppBuffer | null): void {
  if (!buffer) {
    document.title = APP.title;
    return;
  }
  let label = buffer.name;
  if (buffer.type === "dashboard") label = APP.title;
  else if (buffer.type === "markdown") label = buffer.post?.title ?? buffer.name.replace(/\.md$/, "");
  else if (buffer.type === "org") label = buffer.post?.title ?? buffer.name.replace(/\.org$/, "");
  else if (buffer.type === "directory") label = `Directory ${buffer.path}`;
  else if (buffer.type === "search") {
    label = buffer.search?.query ? `Search: ${buffer.search.query}` : "Search";
  } else if (buffer.type === "help") label = "Help";
  else if (buffer.type === "messages") label = "Messages";
  else if (buffer.type === "buffer-list") label = "Buffer List";
  else if (buffer.type === "todo") label = "TODO";
  else if (buffer.type === "graph") label = "Graph";
  else if (buffer.type === "keymap") label = "Keymap";
  else if (buffer.type === "pdf") label = `PDF ${buffer.name}`;
  else if (buffer.type === "image") label = `Image ${buffer.name}`;
  else if (buffer.type === "code") label = `Code ${buffer.name}`;
  document.title = label === APP.title ? APP.title : `${label} · ${APP.title}`;
}

export async function openRouteTarget(target: RouteTarget): Promise<boolean> {
  const path = target.path;

  if (path === "/") {
    showBuffer(ensureDashboard());
    return true;
  }

  if (path === "/search") {
    const tag = target.search.get("tag");
    const category = target.search.get("category");
    const query = target.search.get("q")?.trim() ?? "";
    const format = target.search.get("type") ?? target.search.get("format");
    const todoOnly =
      target.search.get("is") === "todo" || target.search.get("has") === "todo";

    // A bare tag/category link opens the corresponding listing...
    if (!query && !format && !todoOnly) {
      if (tag) {
        openTagListing(tag);
        return true;
      }
      if (category) {
        openCategoryListing(category);
        return true;
      }
    }

    // ...otherwise deep links may carry filters as separate params
    // (?q=rust&type=org&is=todo). Fold them back into the query syntax
    // the search parser understands.
    const parts: string[] = [];
    if (query) parts.push(query);
    if (format === "org" || format === "md" || format === "markdown") {
      parts.push(`type:${format}`);
    }
    if (todoOnly) parts.push("is:todo");
    if (tag) parts.push(`tag:${tag}`);
    if (category) parts.push(`category:${category}`);
    await runSearch(parts.join(" "));
    return true;
  }

  if (openRoutePath(path)) return true;
  if (getVirtualFilesystem().isDirectory(path)) {
    openPath(path);
    return true;
  }
  return false;
}

/** Apply the deep link from the address bar (after content is loaded). */
export async function applyInitialRoute(): Promise<boolean> {
  const target = currentRoute();
  const state = workspaceStore.getState();
  if (target.path === "/") return false;

  const opened = await openRouteTarget(target);
  if (!opened) {
    state.pushMessage(`No route: ${target.path}`, "error");
    showBuffer(ensureDashboard());
    return false;
  }
  return true;
}

/**
 * Keep the address bar in sync with the focused window's primary buffer and
 * handle browser back/forward. This replaces React Router: routing is a
 * projection of runtime state, not a second source of truth.
 */
export function startUrlSync(): () => void {
  const sync = () => {
    const buffer = focusedBuffer();
    updateDocumentTitle(buffer);
    if (!buffer) return;
    const desired = desiredUrl(buffer);
    if (!desired) return;
    if (sameLocation(desired)) return;

    const target = new URL(desired, window.location.origin);
    const current = currentRoute();
    const samePath = current.path === normalizeVfsPath(safeDecode(stripBase(target.pathname)));
    const payload = { route: bufferRoute(buffer) };
    if (samePath) window.history.replaceState(payload, "", desired);
    else window.history.pushState(payload, "", desired);
  };

  const onPopState = () => {
    const target = currentRoute();
    void openRouteTarget(target)
      .then((opened) => {
        if (!opened) {
          workspaceStore.getState().pushMessage(`No route: ${target.path}`, "error");
          showBuffer(ensureDashboard());
        }
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        workspaceStore
          .getState()
          .pushMessage(`Could not open ${target.path}: ${message}`, "error");
        showBuffer(ensureDashboard());
      });
  };

  const unsubscribe = workspaceStore.subscribe(sync);
  window.addEventListener("popstate", onPopState);
  sync();

  return () => {
    unsubscribe();
    window.removeEventListener("popstate", onPopState);
  };
}

export function absoluteUrlFor(route: string): string {
  return new URL(urlFor(route), window.location.href).href;
}
