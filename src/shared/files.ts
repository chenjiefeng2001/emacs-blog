import type { AssetKind } from "./types";

export const DOCUMENT_EXTENSIONS = new Set([".md", ".mdx", ".org"]);

export const IMAGE_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".avif",
]);

export const PDF_EXTENSIONS = new Set([".pdf"]);

/** Text/code files that receive a build-time highlighted JSON payload. */
export const CODE_LANGUAGES: Record<string, string> = {
  ".ts": "typescript",
  ".tsx": "tsx",
  ".js": "javascript",
  ".jsx": "jsx",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".py": "python",
  ".rs": "rust",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".hpp": "cpp",
  ".go": "go",
  ".java": "java",
  ".kt": "kotlin",
  ".swift": "swift",
  ".rb": "ruby",
  ".php": "php",
  ".sh": "bash",
  ".bash": "bash",
  ".zsh": "bash",
  ".ps1": "powershell",
  ".json": "json",
  ".yaml": "yaml",
  ".yml": "yaml",
  ".toml": "toml",
  ".ini": "ini",
  ".cfg": "ini",
  ".css": "css",
  ".scss": "scss",
  ".html": "html",
  ".xml": "xml",
  ".sql": "sql",
  ".txt": "text",
  ".csv": "text",
  ".tsv": "text",
  ".log": "text",
  ".lisp": "lisp",
  ".el": "lisp",
  ".diff": "diff",
  ".patch": "diff",
};

export interface AssetClassification {
  kind: AssetKind;
  language?: string;
}

export function classifyAssetExtension(extension: string): AssetClassification | null {
  const ext = extension.startsWith(".") ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
  if (IMAGE_EXTENSIONS.has(ext)) return { kind: "image" };
  if (PDF_EXTENSIONS.has(ext)) return { kind: "pdf" };
  const language = CODE_LANGUAGES[ext];
  if (language) return { kind: "code", language };
  return null;
}

export function formatLabel(kind: AssetKind, language?: string): string {
  if (kind === "image") return "Image";
  if (kind === "pdf") return "PDF";
  if (kind === "code") return language ? `Code · ${language}` : "Code";
  return "Text";
}
