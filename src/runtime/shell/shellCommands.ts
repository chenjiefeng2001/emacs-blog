import type { DirectoryEntry, ShellOutputLine } from "@/shared/types";
import { THEMES } from "@/shared/types";
import { basename, extensionOf, resolveVfsPath } from "@/shared/paths";
import { getVirtualFilesystem, hasVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import { applyThemeDocument } from "@/stores/session";
import { ensurePathBuffer, showBuffer } from "@/runtime/buffer/bufferManager";
import { listLeaves, showBufferInWindow } from "@/runtime/window/windowManager";
import { searchPosts } from "@/content/contentLoader";
import { tagCounts } from "@/content/selectors";
import { formatBytes } from "@/features/directory";
import { padEndVisual, padStartVisual } from "@/utils/displayWidth";
import {
  isStartupStyle,
  setStartupStyleWithLayout,
} from "@/runtime/boot/startupProfiles";
import type { ShellCommandMeta } from "./shellTypes";
import { GARDEN_LOGO, shellBlank, shellLine, shellText, transcriptText } from "./shellLines";

export interface CommandOutcome {
  lines: ShellOutputLine[];
  stdout?: string[];
  cwd?: string;
  clear?: boolean;
}

const BUILTINS: ShellCommandMeta[] = [
  { name: "pwd", description: "Print the current virtual directory" },
  { name: "cd", description: "Change directory", usage: "cd [path]" },
  { name: "ls", description: "List directory entries", usage: "ls [-l] [-a] [path]" },
  { name: "ll", description: "Long directory listing", usage: "ll [path]" },
  { name: "tree", description: "Recursive directory tree", usage: "tree [path]" },
  { name: "cat", description: "Print a source file", usage: "cat <file>" },
  { name: "head", description: "First lines of a file or stdin", usage: "head [-n N] <file>" },
  { name: "wc", description: "Count lines, words and bytes", usage: "wc [-l|-w|-c] <file>" },
  { name: "grep", description: "Search files or stdin", usage: "grep <pattern> [path]" },
  { name: "find", description: "Find paths by name", usage: "find <pattern>" },
  { name: "clear", description: "Clear the terminal transcript" },
  { name: "history", description: "Show shell command history" },
  { name: "whoami", description: "Print the current user" },
  { name: "uname", description: "Print system information" },
  { name: "date", description: "Print the current date and time" },
  { name: "env", description: "Print the shell environment" },
  { name: "help", description: "List built-in commands" },
  { name: "open", description: "Open a file or directory in Emacs", usage: "open <path>" },
  { name: "emacs", description: "Alias for open", usage: "emacs <path>" },
  { name: "find-file", description: "Alias for open", usage: "find-file <path>" },
  { name: "dired", description: "Open a directory listing", usage: "dired [path]" },
  { name: "search", description: "Search articles and notes", usage: "search <query>" },
  { name: "todos", description: "List Org TODO items", usage: "todos [-a]" },
  { name: "graph", description: "List knowledge-graph nodes" },
  { name: "tags", description: "List tags and counts" },
  { name: "bookmarks", description: "List saved bookmarks" },
  { name: "recent", description: "List recently read articles" },
  { name: "theme", description: "Show or switch a theme", usage: "theme [name]" },
  { name: "startup", description: "Show or switch the startup style", usage: "startup [style]" },
  { name: "neofetch", description: "Print a garden system card" },
  { name: "gardenfetch", description: "Alias for neofetch" },
  { name: "echo", description: "Print its arguments", usage: "echo <text>" },
  { name: "which", description: "Resolve a command name", usage: "which <command>" },
  { name: "vi", description: "A friendly easter egg", usage: "vi <file>" },
  { name: "vim", description: "A friendly easter egg", usage: "vim <file>" },
  { name: "exit", description: "Show the exit hint" },
];

const ALIASES: Record<string, string> = {
  ll: "ls",
  "find-file": "open",
  emacs: "open",
  gardenfetch: "neofetch",
  vi: "open",
  vim: "open",
};

export function shellCommandMeta(): ShellCommandMeta[] {
  return BUILTINS;
}

export function shellCommandNames(): string[] {
  return BUILTINS.map((entry) => entry.name);
}

/** Split a command line on unquoted pipes. */
export function splitPipeline(input: string): string[] {
  const stages: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === "\\" && index + 1 < input.length) {
      current += input[index + 1];
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "|") {
      stages.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  stages.push(current);
  return stages.map((stage) => stage.trim()).filter(Boolean);
}

/** Tokenise one pipeline stage, honouring quotes and backslash escapes. */
export function tokenizeStage(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  let started = false;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      started = true;
      continue;
    }
    if (char === "\\" && index + 1 < input.length) {
      current += input[index + 1];
      index += 1;
      started = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (started) {
        tokens.push(current);
        current = "";
        started = false;
      }
      continue;
    }
    current += char;
    started = true;
  }
  if (started) tokens.push(current);
  return tokens;
}

function vfs() {
  return hasVirtualFilesystem() ? getVirtualFilesystem() : null;
}

function output(lines: ShellOutputLine[], extra: Partial<CommandOutcome> = {}): CommandOutcome {
  return { lines, stdout: transcriptText(lines), ...extra };
}

function errorLine(message: string): CommandOutcome {
  return output([shellText(message, "error")]);
}

function pathAction(path: string, text: string, face: "dir" | "md" | "org" | "accent" | "default") {
  return { text, face, action: { kind: "path" as const, value: path } };
}

function faceFor(entry: { type: "file" | "directory"; extension?: string }): "dir" | "md" | "org" | "accent" {
  if (entry.type === "directory") return "dir";
  if (entry.extension === "md" || entry.extension === "mdx") return "md";
  if (entry.extension === "org") return "org";
  return "accent";
}

function resolveTarget(cwd: string, arg?: string): string {
  if (!arg || arg === "~") return "/";
  return resolveVfsPath(cwd, arg);
}

function openBuffer(bufferId: string): void {
  const state = workspaceStore.getState();
  const leaves = listLeaves(state.windows);
  if (leaves.length > 1) {
    const shellLeaf = leaves.find((leaf) => state.buffers[leaf.bufferId]?.type === "eshell");
    const target = leaves.find((leaf) => leaf.id !== shellLeaf?.id) ?? leaves[0];
    showBufferInWindow(target.id, bufferId);
    return;
  }
  showBuffer(bufferId);
}

function fileLines(text: string, face: "default" = "default"): ShellOutputLine[] {
  return text.split(/\r?\n/).map((line) => shellText(line === "" ? "\u00a0" : line, face));
}

function sizeText(size: number | undefined): string {
  return formatBytes(size);
}

function permissions(entry: { type: "file" | "directory" }): string {
  return entry.type === "directory" ? "drwxr-xr-x" : "-rw-r--r--";
}

async function readPathText(path: string): Promise<string | null> {
  const filesystem = vfs();
  if (!filesystem) return null;
  const node = filesystem.getNode(path);
  if (!node || node.type !== "file") return null;
  try {
    return await filesystem.readFile(path);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Individual commands                                                 */
/* ------------------------------------------------------------------ */

async function runLs(args: string[], cwd: string, long: boolean): Promise<CommandOutcome> {
  const filesystem = vfs();
  if (!filesystem) return errorLine("Virtual filesystem is not ready.");
  const flags = args.filter((arg) => arg.startsWith("-")).join("");
  const showHidden = flags.includes("a");
  const longFormat = long || flags.includes("l");
  const targetArg = args.find((arg) => !arg.startsWith("-"));
  const target = resolveTarget(cwd, targetArg);
  const node = filesystem.getNode(target);
  if (!node) return errorLine(`ls: no such file or directory: ${target}`);

  const entries: DirectoryEntry[] =
    node.type === "file"
      ? [
          {
            name: node.name,
            path: node.path,
            type: "file",
            extension: node.extension,
            format: node.format,
            size: node.size,
            modified: node.modified,
          },
        ]
      : filesystem.listEntries(target);

  const visible = entries
    .filter((entry) => showHidden || !entry.name.startsWith("."))
    .sort((a, b) =>
      a.type !== b.type
        ? a.type === "directory"
          ? -1
          : 1
        : a.name.localeCompare(b.name),
    );

  if (visible.length === 0) return output([shellText("(empty directory)", "muted")]);

  const lines = visible.map((entry) => {
    const display = `${entry.name}${entry.type === "directory" ? "/" : ""}`;
    const face = faceFor(entry);
    if (!longFormat) {
      return shellLine([pathAction(entry.path, display, face)]);
    }
    return shellLine([
      { text: `${permissions(entry)} `, face: "muted" },
      { text: padStartVisual(sizeText(entry.size), 9), face: "muted" },
      { text: "  " },
      pathAction(entry.path, padEndVisual(display, 30), face),
      {
        text: entry.modified
          ? new Date(entry.modified).toLocaleDateString(undefined, {
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            })
          : "",
        face: "muted",
      },
    ]);
  });

  return output(lines);
}

function runTree(args: string[], cwd: string): CommandOutcome {
  const filesystem = vfs();
  if (!filesystem) return errorLine("Virtual filesystem is not ready.");
  const target = resolveTarget(cwd, args.find((arg) => !arg.startsWith("-")));
  const node = filesystem.getNode(target);
  if (!node || node.type !== "directory") return errorLine(`tree: not a directory: ${target}`);

  const lines: ShellOutputLine[] = [
    shellLine([
      pathAction(target, target === "/" ? "~/" : basename(target), "dir"),
      { text: "", face: "muted" },
    ]),
  ];

  const walk = (path: string, prefix: string) => {
    const entries = filesystem
      .listEntries(path)
      .filter((entry) => !entry.name.startsWith("."))
      .sort((a, b) =>
        a.type !== b.type ? (a.type === "directory" ? -1 : 1) : a.name.localeCompare(b.name),
      );
    entries.forEach((entry, index) => {
      const last = index === entries.length - 1;
      const branch = last ? "└── " : "├── ";
      lines.push(
        shellLine([
          { text: prefix + branch, face: "muted" },
          pathAction(
            entry.path,
            `${entry.name}${entry.type === "directory" ? "/" : ""}`,
            faceFor(entry),
          ),
        ]),
      );
      if (entry.type === "directory") {
        walk(entry.path, prefix + (last ? "    " : "│   "));
      }
    });
  };

  walk(target, "");
  return output(lines);
}

async function runHead(args: string[], cwd: string, stdin: string[]): Promise<CommandOutcome> {
  let count = 10;
  const positional: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "-n" || arg === "-") {
      const next = args[index + 1];
      if (next) {
        count = Math.max(0, Number.parseInt(next, 10) || 0);
        index += 1;
      }
      continue;
    }
    if (/^-\d+$/.test(arg)) {
      count = Math.abs(Number.parseInt(arg, 10));
      continue;
    }
    positional.push(arg);
  }

  let source = stdin;
  if (positional[0]) {
    const text = await readPathText(resolveTarget(cwd, positional[0]));
    if (text === null) return errorLine(`head: cannot read ${positional[0]}`);
    source = text.split(/\r?\n/);
  }
  if (source.length === 0) return errorLine("head: no input");
  return output(fileLines(source.slice(0, count).join("\n")));
}

async function runWc(args: string[], cwd: string, stdin: string[]): Promise<CommandOutcome> {
  let mode: "lines" | "words" | "bytes" | "all" = "all";
  const positional: string[] = [];
  for (const arg of args) {
    if (arg === "-l") mode = "lines";
    else if (arg === "-w") mode = "words";
    else if (arg === "-c") mode = "bytes";
    else positional.push(arg);
  }
  let source = stdin;
  if (positional[0]) {
    const text = await readPathText(resolveTarget(cwd, positional[0]));
    if (text === null) return errorLine(`wc: cannot read ${positional[0]}`);
    source = text.split(/\r?\n/);
  }
  if (source.length === 0) return errorLine("wc: no input");
  const text = source.join("\n");
  const values =
    mode === "lines"
      ? [source.length]
      : mode === "words"
        ? [text.split(/\s+/).filter(Boolean).length]
        : mode === "bytes"
          ? [text.length]
          : [source.length, text.split(/\s+/).filter(Boolean).length, text.length];
  return output([shellText(values.map((value) => padStartVisual(String(value), 8)).join(""))]);
}

async function runGrep(args: string[], cwd: string, stdin: string[]): Promise<CommandOutcome> {
  if (!args[0]) return errorLine("grep: missing pattern");
  const pattern = args[0];
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, "i");
  } catch {
    return errorLine(`grep: invalid pattern: ${pattern}`);
  }

  const collect = (text: string, label?: string): ShellOutputLine[] =>
    text
      .split(/\r?\n/)
      .filter((line) => regex.test(line))
      .slice(0, 200)
      .map((line) =>
        shellLine([
          ...(label
            ? [
                {
                  text: `${label}:`,
                  face: "md" as const,
                  action: { kind: "path" as const, value: label },
                },
              ]
            : []),
          { text: line, face: "default" },
        ]),
      );

  if (stdin.length > 0) {
    const lines = collect(stdin.join("\n"));
    return output(lines.length > 0 ? lines : [shellText("(no matches)", "muted")]);
  }

  const target = args[1] ? resolveTarget(cwd, args[1]) : cwd;
  const filesystem = vfs();
  if (!filesystem) return errorLine("Virtual filesystem is not ready.");
  const node = filesystem.getNode(target);
  if (!node) return errorLine(`grep: no such file or directory: ${target}`);

  const files: string[] = node.type === "file" ? [node.path] : filesystem
    .findFiles()
    .filter((path) => path.startsWith(target === "/" ? "/" : `${target}/`));

  const lines: ShellOutputLine[] = [];
  for (const file of files) {
    const text = await readPathText(file);
    if (text === null) continue;
    lines.push(...collect(text, file));
    if (lines.length >= 200) break;
  }
  return output(lines.length > 0 ? lines.slice(0, 200) : [shellText("(no matches)", "muted")]);
}

function runFind(args: string[]): CommandOutcome {
  if (!args[0]) return errorLine("find: missing pattern");
  const filesystem = vfs();
  if (!filesystem) return errorLine("Virtual filesystem is not ready.");
  const needle = args[0].replace(/^\/|\/$/g, "").toLowerCase();
  const paths = [...filesystem.findFiles(), ...filesystem.findDirectories()].filter((path) =>
    path.toLowerCase().includes(needle),
  );
  if (paths.length === 0) return output([shellText("(no matches)", "muted")]);
  return output(
    paths.slice(0, 200).map((path) =>
      shellLine([
        pathAction(
          path,
          path,
          path.endsWith("/")
            ? "dir"
            : extensionOf(path) === "md" || extensionOf(path) === "mdx"
              ? "md"
              : extensionOf(path) === "org"
                ? "org"
                : "accent",
        ),
      ]),
    ),
  );
}

async function openTarget(cwd: string, arg: string | undefined, asDirectory: boolean) {
  if (!arg) return errorLine("open: missing path");
  const target = resolveTarget(cwd, arg);
  const filesystem = vfs();
  if (!filesystem) return errorLine("Virtual filesystem is not ready.");
  const node = filesystem.getNode(target);
  if (!node) return errorLine(`no such file or directory: ${target}`);
  if (asDirectory && node.type !== "directory") {
    return errorLine(`dired: not a directory: ${target}`);
  }
  const bufferId = ensurePathBuffer(node.path);
  if (!bufferId) return errorLine(`cannot open: ${node.path}`);
  openBuffer(bufferId);
  return output([
    shellLine([
      { text: `Opened `, face: "muted" },
      pathAction(node.path, node.path, node.type === "directory" ? "dir" : "md"),
    ]),
  ]);
}

async function runSearch(query: string): Promise<CommandOutcome> {
  if (!query.trim()) return errorLine("search: missing query");
  const hits = await searchPosts(query);
  if (hits.length === 0) {
    return output([shellText(`No matches for "${query}"`, "muted")]);
  }
  const lines = hits.slice(0, 30).map((hit) =>
    shellLine([
      { text: `${hit.date ?? ""}  `, face: "muted" },
      {
        text: hit.title,
        face: hit.format === "org" ? "org" : "md",
        action: { kind: "route" as const, value: hit.route },
      },
      { text: `  ${hit.path}`, face: "muted" },
    ]),
  );
  lines.unshift(shellText(`${hits.length} result(s) for "${query}"`, "muted"));
  return output(lines);
}

function runTodos(args: string[]): CommandOutcome {
  const showAll = args.includes("-a");
  const todos = workspaceStore.getState().todos;
  const visible = showAll ? todos : todos.filter((todo) => todo.state !== "DONE");
  if (visible.length === 0) return output([shellText("No matching TODOs.", "muted")]);
  return output(
    visible.slice(0, 100).map((todo) =>
      shellLine([
        { text: `[${todo.state}] `, face: todo.state === "DONE" ? "muted" : "accent" },
        {
          text: todo.title,
          face: "org",
          action: { kind: "route" as const, value: todo.route },
        },
        { text: `  ${todo.path}`, face: "muted" },
      ]),
    ),
  );
}

function runGraph(): CommandOutcome {
  const graph = workspaceStore.getState().graph;
  if (!graph) return output([shellText("No graph data.", "muted")]);
  const lines = graph.nodes.slice(0, 60).map((node) =>
    shellLine([
      { text: padStartVisual(String(node.degree), 3), face: "muted" },
      { text: "  " },
      {
        text: node.title,
        face: node.format === "org" ? "org" : "md",
        action: { kind: "route" as const, value: node.route },
      },
      { text: `  ${node.category}`, face: "muted" },
    ]),
  );
  return output([shellText(`${graph.nodes.length} node(s), ${graph.edges.length} edge(s)`, "muted"), ...lines]);
}

function runTags(): CommandOutcome {
  const tags = tagCounts(workspaceStore.getState().posts);
  if (tags.length === 0) return output([shellText("No tags.", "muted")]);
  return output(
    tags.slice(0, 60).map(([tag, count]) =>
      shellLine([
        {
          text: `#${tag}`,
          face: "accent",
          action: { kind: "command" as const, value: "search-tag", args: [tag] },
        },
        { text: `  ${count}`, face: "muted" },
      ]),
    ),
  );
}

function runBookmarks(): CommandOutcome {
  const bookmarks = preferenceStore.getState().bookmarks;
  if (bookmarks.length === 0) return output([shellText("No bookmarks.", "muted")]);
  return output(
    bookmarks.map((bookmark) =>
      shellLine([
        {
          text: bookmark.name,
          face: "md",
          action: { kind: "path" as const, value: bookmark.path },
        },
        { text: `  ${bookmark.path}`, face: "muted" },
      ]),
    ),
  );
}

function runRecent(): CommandOutcome {
  const history = preferenceStore.getState().history;
  if (history.length === 0) return output([shellText("No reading history.", "muted")]);
  return output(
    history.slice(0, 30).map((entry) =>
      shellLine([
        {
          text: entry.title,
          face: "md",
          action: { kind: "path" as const, value: entry.path },
        },
        { text: `  ${entry.path}`, face: "muted" },
      ]),
    ),
  );
}

function runTheme(args: string[]): CommandOutcome {
  const prefs = preferenceStore.getState();
  if (!args[0]) {
    return output([
      shellText(`theme: ${prefs.theme}`, "accent"),
      shellText(`available: ${THEMES.map((theme) => theme.name).join(", ")}`, "muted"),
    ]);
  }
  const target = args[0];
  const theme = THEMES.find((entry) => entry.name === target);
  if (!theme) return errorLine(`theme: unknown theme: ${target}`);
  prefs.setTheme(theme.name);
  applyThemeDocument();
  return output([shellText(`Theme: ${theme.label}`, "accent")]);
}

async function runStartup(args: string[]): Promise<CommandOutcome> {
  const prefs = preferenceStore.getState();
  if (!args[0]) {
    return output([
      shellText(`startup: ${prefs.startupStyle}`, "accent"),
      shellText("available: tty-boot, shell-split, eshell-only", "muted"),
    ]);
  }
  if (!isStartupStyle(args[0])) return errorLine(`startup: unknown style: ${args[0]}`);
  setStartupStyleWithLayout(args[0]);
  return output([shellText(`Startup style: ${args[0]}`, "accent")]);
}

function runNeofetch(): CommandOutcome {
  const state = workspaceStore.getState();
  const prefs = preferenceStore.getState();
  const posts = state.posts.length;
  const openTodos = state.todos.filter((todo) => todo.state !== "DONE").length;
  const edges = state.graph?.edges.length ?? 0;
  const logo = GARDEN_LOGO.split("\n");
  const info = [
    `guest@garden`,
    `-----------------`,
    `OS: digital-garden-tty 2.0`,
    `Host: ${state.build?.base ?? "/"}`,
    `Kernel: x86_64-web-wasm`,
    `Uptime: this browser session`,
    `Shell: eshell (native)`,
    `Theme: ${prefs.theme}`,
    `Startup: ${prefs.startupStyle}`,
    `Articles: ${posts}`,
    `Open TODOs: ${openTodos}`,
    `Graph edges: ${edges}`,
    `Packages: React, Vite, uniorg, MiniSearch`,
  ];
  const rows = Math.max(logo.length, info.length);
  const lines: ShellOutputLine[] = [];
  for (let index = 0; index < rows; index += 1) {
    lines.push(
      shellLine([
        { text: padEndVisual(logo[index] ?? "", 38), face: "accent" },
        { text: info[index] ?? "", face: index === 0 ? "accent" : "default" },
      ]),
    );
  }
  return output(lines);
}

function runHelp(): CommandOutcome {
  return output([
    shellText("Built-in commands:", "accent"),
    ...BUILTINS.map((entry) =>
      shellLine([
        { text: padEndVisual(entry.name, 14), face: "exec" },
        { text: entry.description, face: "default" },
      ]),
    ),
    shellBlank(),
    shellText("Emacs commands are also available: try `M-x` or prefix `C-x` inside this shell.", "muted"),
  ]);
}

/* ------------------------------------------------------------------ */
/* Dispatcher                                                          */
/* ------------------------------------------------------------------ */

export async function runShellCommand(
  tokens: string[],
  stdin: string[],
  cwd: string,
): Promise<CommandOutcome> {
  if (tokens.length === 0) return output([]);
  const rawName = tokens[0];
  const name = ALIASES[rawName] ?? rawName;
  const args = tokens.slice(1);

  switch (name) {
    case "pwd":
      return output([shellText(cwd === "/" ? "~" : cwd)]);
    case "cd": {
      const target = resolveTarget(cwd, args[0]);
      const filesystem = vfs();
      if (!filesystem) return errorLine("Virtual filesystem is not ready.");
      const node = filesystem.getNode(target);
      if (!node || node.type !== "directory") {
        return errorLine(`cd: no such directory: ${target}`);
      }
      return output([shellText(target === "/" ? "~" : target, "muted")], { cwd: target });
    }
    case "ls":
      return runLs(args, cwd, rawName === "ll");
    case "tree":
      return runTree(args, cwd);
    case "cat": {
      const path = args[0] ? resolveTarget(cwd, args[0]) : undefined;
      if (!path) {
        return stdin.length > 0 ? output(fileLines(stdin.join("\n"))) : errorLine("cat: missing file");
      }
      const text = await readPathText(path);
      if (text === null) return errorLine(`cat: cannot read ${args[0]}`);
      return output(fileLines(text));
    }
    case "head":
      return runHead(args, cwd, stdin);
    case "wc":
      return runWc(args, cwd, stdin);
    case "grep":
      return runGrep(args, cwd, stdin);
    case "find":
      return runFind(args);
    case "clear":
      return { lines: [], stdout: [], clear: true };
    case "history":
      return output(
        (preferenceStore.getState().shellHistory.length > 0
          ? preferenceStore.getState().shellHistory
          : ["(empty)"]
        ).map((entry, index) => shellLine([
          { text: padStartVisual(String(index + 1), 4), face: "muted" },
          { text: `  ${entry}`, face: "default" },
        ])),
      );
    case "whoami":
      return output([shellText("guest")]);
    case "uname":
      return output([shellText("digital-garden-tty 2.0 x86_64-web-wasm")]);
    case "date":
      return output([shellText(new Date().toString())]);
    case "env": {
      const prefs = preferenceStore.getState();
      return output([
        shellText(`USER=guest`),
        shellText(`HOME=~`),
        shellText(`PWD=${cwd}`),
        shellText(`THEME=${prefs.theme}`),
        shellText(`STARTUP=${prefs.startupStyle}`),
        shellText(`FRAME=${prefs.frameMode}`),
      ]);
    }
    case "help":
      return runHelp();
    case "open": {
      if (rawName === "vi" || rawName === "vim") {
        const hint = shellText("vi/vim are not installed; opening in Emacs instead.", "muted");
        const opened = await openTarget(cwd, args[0], false);
        return { ...opened, lines: [hint, ...opened.lines] };
      }
      return openTarget(cwd, args[0], false);
    }
    case "dired":
      return openTarget(cwd, args[0] ?? ".", true);
    case "search":
      return runSearch(args.join(" "));
    case "todos":
      return runTodos(args);
    case "graph":
      return runGraph();
    case "tags":
      return runTags();
    case "bookmarks":
      return runBookmarks();
    case "recent":
      return runRecent();
    case "theme":
      return runTheme(args);
    case "startup":
      return runStartup(args);
    case "neofetch":
      return runNeofetch();
    case "echo":
      return output([shellText(args.join(" "))]);
    case "which": {
      if (!args[0]) return errorLine("which: missing command");
      const known = BUILTINS.some((entry) => entry.name === args[0]);
      return output([shellText(known ? args[0] : `which: ${args[0]} not found`, known ? "default" : "error")]);
    }
    case "exit":
      return output([
        shellText("This is a static site: close the tab when you are done.", "muted"),
      ]);
    default:
      return errorLine(`command not found: ${rawName}. Type \`help\` for built-ins.`);
  }
}

export async function executePipeline(
  stages: string[],
  cwd: string,
): Promise<{ lines: ShellOutputLine[]; stdout: string[]; cwd: string; clear?: boolean }> {
  let stdin: string[] = [];
  let nextCwd = cwd;
  let finalLines: ShellOutputLine[] = [];
  let clear = false;

  for (let index = 0; index < stages.length; index += 1) {
    const tokens = tokenizeStage(stages[index]);
    const outcome = await runShellCommand(tokens, stdin, nextCwd);
    if (outcome.cwd) nextCwd = outcome.cwd;
    if (outcome.clear) clear = true;
    stdin = outcome.stdout ?? [];
    finalLines = outcome.lines;
  }

  return { lines: finalLines, stdout: stdin, cwd: nextCwd, clear };
}

/** Prefix search across built-in commands and VFS paths. */
export function shellCompletion(input: string, cwd: string): { input: string; candidates: string[] } {
  const trimmed = input;
  const lastSpace = trimmed.lastIndexOf(" ");
  const word = lastSpace >= 0 ? trimmed.slice(lastSpace + 1) : trimmed;
  const prefix = lastSpace >= 0 ? trimmed.slice(0, lastSpace + 1) : "";
  const firstWord = lastSpace < 0;

  if (firstWord) {
    const commands = shellCommandNames();
    const matches = commands.filter((command) => command.startsWith(word));
    if (matches.length === 1) {
      return { input: `${matches[0]} `, candidates: matches };
    }
    return { input, candidates: matches };
  }

  const filesystem = vfs();
  if (!filesystem) return { input, candidates: [] };

  const slash = word.lastIndexOf("/");
  const directoryPart = slash >= 0 ? word.slice(0, slash + 1) : "";
  const namePart = slash >= 0 ? word.slice(slash + 1) : word;
  const baseDir = slash >= 0 ? resolveVfsPath(cwd, directoryPart) : cwd;
  const entries = filesystem.listEntries(baseDir);
  const matches = entries
    .filter((entry) => entry.name.startsWith(namePart) && !entry.name.startsWith("."))
    .map((entry) => `${prefix}${directoryPart}${entry.name}${entry.type === "directory" ? "/" : ""}`);

  if (matches.length === 1) {
    return {
      input: matches[0] + (matches[0].endsWith("/") ? "" : " "),
      candidates: matches,
    };
  }
  return { input, candidates: matches };
}
