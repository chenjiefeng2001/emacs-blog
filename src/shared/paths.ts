/**
 * Path utilities shared by the build pipeline and the browser runtime.
 *
 * All "VFS paths" are content-root-relative, start with "/", never end with
 * a trailing slash (except the root "/") and use forward slashes.
 */

export function isAbsoluteVfsPath(path: string): boolean {
  return path.startsWith("/") || path.startsWith("~/");
}

/** Expand "~" and normalise "./", "../", duplicate slashes and trailing "/". */
export function normalizeVfsPath(path: string): string {
  let raw = path.trim().replace(/\\/g, "/");
  if (raw === "" || raw === ".") return "/";
  if (raw.startsWith("~/")) raw = raw.slice(1);
  else if (raw === "~") raw = "/";

  const absolute = raw.startsWith("/");
  const segments = raw.split("/");
  const out: string[] = [];

  for (const segment of segments) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (out.length > 0) out.pop();
      continue;
    }
    out.push(segment);
  }

  const joined = out.join("/");
  if (absolute) return `/${joined}`;
  return joined === "" ? "/" : `/${joined}`;
}

/** Resolve a possibly-relative path against a directory- or file-path base. */
export function resolveVfsPath(base: string, relative: string): string {
  const trimmed = relative.trim();
  if (trimmed === "" || trimmed === ".") return normalizeVfsPath(base);
  if (trimmed.startsWith("~") || trimmed.startsWith("/")) return normalizeVfsPath(trimmed);

  const baseIsFile = /\.[a-z0-9]+$/i.test(base);
  const baseDir = baseIsFile ? base.replace(/\/[^/]*$/, "") : base;
  return normalizeVfsPath(`${baseDir}/${trimmed}`);
}

/** "/blog/2026/hello.md" -> "/blog/2026/hello" */
export function routeFromContentPath(path: string): string {
  const normalized = normalizeVfsPath(path);
  if (normalized === "/") return "/";
  if (normalized === "/README.md") return "/readme";
  if (/\/README\.md$/i.test(normalized)) return normalized.slice(0, -"/README.md".length) || "/";
  if (normalized.endsWith("/index.md")) return normalized.slice(0, -"/index.md".length) || "/";
  if (/\.md$/i.test(normalized)) return normalized.slice(0, -3);
  return normalized;
}

export function dirname(path: string): string {
  const normalized = normalizeVfsPath(path);
  const idx = normalized.lastIndexOf("/");
  return idx <= 0 ? "/" : normalized.slice(0, idx);
}

export function basename(path: string): string {
  const normalized = normalizeVfsPath(path);
  const idx = normalized.lastIndexOf("/");
  return normalized.slice(idx + 1);
}

export function extensionOf(path: string): string {
  const name = basename(path);
  const idx = name.lastIndexOf(".");
  return idx <= 0 ? "" : name.slice(idx + 1).toLowerCase();
}

/** Encode a route for use in a URL, preserving slashes. */
export function encodeRoute(route: string): string {
  return normalizeVfsPath(route)
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export function joinUrl(base: string, path: string): string {
  const b = base.endsWith("/") ? base : `${base}/`;
  const p = path.replace(/^\/+/, "");
  return `${b}${p}`;
}
