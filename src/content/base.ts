/** Browser-side base URL helpers. `BASE_URL` always ends with "/". */
export const BASE_URL: string = import.meta.env.BASE_URL || "/";

export function generatedUrl(relative: string): string {
  return `${BASE_URL}generated/${relative.replace(/^\/+/, "")}`;
}

/** Public URL of a content attachment copied to generated/files. */
export function publicAssetUrl(contentPath: string): string {
  return generatedUrl(`files${contentPath.startsWith("/") ? contentPath : `/${contentPath}`}`);
}

export function siteUrl(relative: string): string {
  return `${BASE_URL}${relative.replace(/^\/+/, "")}`;
}
