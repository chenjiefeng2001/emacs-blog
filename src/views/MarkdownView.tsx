import { useEffect, useMemo } from "react";
import type { AppBuffer, DocumentFormat } from "@/shared/types";
import {
  parseArticleSource,
  foldedRanges,
  findArticleLinks,
  type ArticleLine,
} from "@/features/articleBuffer";
import { ensurePostForBuffer } from "@/features/postService";
import { ensureSourceForBuffer } from "@/features/sourceService";
import { openPath } from "@/runtime/buffer/bufferManager";
import { getVirtualFilesystem } from "@/runtime/filesystem/filesystem";
import { resolveVfsPath } from "@/shared/paths";
import { workspaceStore } from "@/stores/workspaceStore";
import { usePreferences } from "@/stores/hooks";
import { getVisualWidth } from "@/utils/displayWidth";
import { getWindowPoint, rememberWindowPoint } from "@/runtime/window/windowManager";
import type { WindowPoint } from "@/shared/types";
import {
  EmacsBufferView,
  type EmacsBufferLine,
  type EmacsTextSpan,
} from "@/components/emacs/EmacsBufferView";

type Face = EmacsTextSpan["face"];

/** Font-lock the non-link parts of a source line. */
function fontLockPlain(text: string): EmacsTextSpan[] {
  const spans: EmacsTextSpan[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]|TODO|DONE)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  const push = (value: string, face: Face) => {
    if (value) spans.push({ text: value, face });
  };
  while ((match = pattern.exec(text))) {
    push(text.slice(cursor, match.index), "default");
    const token = match[0];
    if (token.startsWith("**")) push(token, "bold");
    else if (token.startsWith("`")) push(token, "string");
    else if (token.startsWith("[")) push(token, "link");
    else if (token === "DONE") push(token, "done");
    else push(token, "todo");
    cursor = match.index + token.length;
  }
  push(text.slice(cursor), "default");
  return spans;
}

function inlineSpans(
  text: string,
  format: DocumentFormat,
  follow: (target: string) => void,
): EmacsTextSpan[] {
  const links = findArticleLinks(text, format);
  if (links.length === 0) return fontLockPlain(text);
  const spans: EmacsTextSpan[] = [];
  let cursor = 0;
  for (const link of links) {
    if (link.start > cursor) spans.push(...fontLockPlain(text.slice(cursor, link.start)));
    spans.push({
      text: link.raw,
      face: "link",
      action: () => follow(link.target),
    });
    cursor = link.end;
  }
  if (cursor < text.length) spans.push(...fontLockPlain(text.slice(cursor)));
  return spans;
}

function headingSpans(line: ArticleLine, format: DocumentFormat): EmacsTextSpan[] {
  const prefix =
    format === "org" ? `${"*".repeat(line.level ?? 1)} ` : `${"#".repeat(line.level ?? 1)} `;
  const spans: EmacsTextSpan[] = [{ text: prefix, face: "comment" }];
  if (line.todoState) {
    spans.push({
      text: `${line.todoState} `,
      face: line.todoState === "DONE" ? "done" : "todo",
    });
  }
  const level = line.level ?? 1;
  const face: Face = level === 1 ? "heading-1" : level === 2 ? "heading-2" : "heading-3";
  spans.push({ text: line.headingText ?? "", face });
  return spans;
}

export function MarkdownView({
  buffer,
  windowId,
  focused,
  windowPoint,
}: {
  buffer: AppBuffer;
  windowId: string;
  focused: boolean;
  /** This window's remembered point for the buffer (Emacs window-point). */
  windowPoint?: WindowPoint;
}) {
  const todoOverrides = usePreferences((state) => state.todoOverrides);
  const format: DocumentFormat =
    buffer.type === "org" || buffer.post?.format === "org" ? "org" : "markdown";
  const source = buffer.source;
  const folds = buffer.folds;

  useEffect(() => {
    if (buffer.post || buffer.loading || buffer.error) return;
    // ensurePostForBuffer already records buffer.error and echoes the
    // failure; the catch only keeps the rejection from going unhandled.
    void ensurePostForBuffer(buffer.id).catch(() => undefined);
  }, [buffer.id, buffer.post, buffer.loading, buffer.error]);

  useEffect(() => {
    if (buffer.source || !buffer.path) return;
    // Same contract as above: ensureSourceForBuffer reports the failure
    // (echo + buffer.error, rendered below) and resolves null.
    void ensureSourceForBuffer(buffer.id, buffer.post).catch(() => undefined);
  }, [buffer.id, buffer.path, buffer.post, buffer.source]);

  const parsed = useMemo(
    () =>
      source
        ? parseArticleSource(source, {
            format,
            todos: buffer.post?.todos,
            todoOverrides,
          })
        : [],
    [source, format, buffer.post?.todos, todoOverrides],
  );

  const hidden = useMemo(() => foldedRanges(parsed, folds), [parsed, folds]);
  const visible = useMemo(
    () => parsed.filter((line) => !hidden.has(line.index)),
    [parsed, hidden],
  );

  // Effective point: this window's remembered point wins over the buffer
  // point (which only seeds a window that has never shown this buffer).
  const pointCursor = windowPoint?.cursor ?? buffer.cursor ?? 0;
  const pointColumn = windowPoint?.column ?? buffer.column ?? 0;

  // Seed this window's point from the buffer point on first display, so
  // other windows moving the buffer point cannot drag this window along.
  useEffect(() => {
    if (getWindowPoint(windowId, buffer.id)) return;
    rememberWindowPoint(windowId, buffer.id, {
      cursor: buffer.cursor,
      column: buffer.column,
      goalColumn: buffer.goalColumn,
    });
    // Only on first display in this window; later point changes arrive
    // through windowPoint patches, not through this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowId, buffer.id]);

  const pointLine = Math.min(
    Math.max(0, pointCursor),
    Math.max(0, parsed.length - 1),
  );

  const pointIndex = useMemo(() => {
    const exact = visible.findIndex((line) => line.index === pointLine);
    if (exact >= 0) return exact;
    let best = 0;
    for (let index = 0; index < visible.length; index += 1) {
      if (visible[index].index <= pointLine) best = index;
      else break;
    }
    return best;
  }, [visible, pointLine]);

  const follow = (target: string) => {
    const raw = target.replace(/^file:/i, "").replace(/::.*$/, "");
    if (/^(https?:|mailto:)/i.test(raw)) {
      window.open(raw, "_blank", "noopener,noreferrer");
      return;
    }
    if (raw.startsWith("#")) {
      const id = decodeURIComponent(raw.slice(1));
      const post = buffer.post;
      if (!post) {
        workspaceStore
          .getState()
          .pushMessage(`Cannot resolve ${raw}: the article is not loaded yet`, "error");
        return;
      }
      const heading = post.headings.find(
        (entry) =>
          entry.id === id ||
          entry.text.toLowerCase().replace(/[^a-z0-9]+/g, "-") === id.toLowerCase(),
      );
      if (!heading) {
        workspaceStore.getState().pushMessage(`No heading matches ${raw}`, "error");
        return;
      }
      const line = parsed.find(
        (entry) => entry.headingText?.trim() === heading.text.trim(),
      );
      if (!line) {
        workspaceStore
          .getState()
          .pushMessage(`No line for heading "${heading.text}"`, "error");
        return;
      }
      workspaceStore.getState().patchBuffer(buffer.id, {
        cursor: line.index,
        column: 0,
        goalColumn: 0,
        folds: (folds ?? []).filter((key) => !key.startsWith("h:") || !hidden.has(line.index)),
      });
      rememberWindowPoint(windowId, buffer.id, {
        cursor: line.index,
        column: 0,
        goalColumn: 0,
      });
      return;
    }

    const path = buffer.path ?? "";
    const targetPath = raw.split("#")[0] || raw;
    const resolved = resolveVfsPath(path, targetPath);
    const vfs = getVirtualFilesystem();
    if (
      targetPath.startsWith("~") ||
      targetPath.startsWith("/") ||
      /\.(md|mdx|org|pdf|png|jpg|jpeg|svg|webp|gif|txt|ts|tsx|js|json)$/i.test(targetPath)
    ) {
      if (vfs.exists(resolved)) {
        openPath(resolved);
        return;
      }
    }
    if (vfs.exists(raw)) {
      openPath(raw);
      return;
    }
    const state = workspaceStore.getState();
    const byRoute = state.posts.find((post) => post.route === raw || post.path === raw);
    if (byRoute) {
      openPath(byRoute.path);
      return;
    }
    const byTitle = state.posts.find((post) => post.title === raw.trim());
    if (byTitle) {
      openPath(byTitle.path);
      return;
    }
    if (vfs.exists(resolved)) {
      openPath(resolved);
      return;
    }
    workspaceStore.getState().pushMessage(`Cannot resolve link: ${raw}`, "error");
  };

  const lines: EmacsBufferLine[] = useMemo(
    () =>
      visible.map((line) => {
        let spans: EmacsTextSpan[];
        if (line.kind === "heading") {
          spans = headingSpans(line, format);
        } else if (line.kind === "keyword") {
          const colon = line.text.indexOf(":");
          spans =
            colon >= 0
              ? [
                  { text: line.text.slice(0, colon + 1), face: "keyword" },
                  { text: line.text.slice(colon + 1), face: "default" },
                ]
              : [{ text: line.text, face: "keyword" }];
        } else if (line.kind === "comment") {
          spans = [{ text: line.text, face: "comment" }];
        } else if (line.kind === "code") {
          spans = [{ text: line.text, face: "string" }];
        } else if (line.kind === "blank") {
          spans = [];
        } else {
          spans = inlineSpans(line.text, format, follow);
        }
        return {
          lineNumber: line.index,
          spans,
          foldKey: line.foldKey,
          echoHint: line.kind === "heading" ? line.headingText : undefined,
          todoId: line.todoId,
          kind: line.kind,
        } as EmacsBufferLine;
      }),
    // `follow` closes over the current buffer only; it does not change identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible, format],
  );

  if (!source) {
    return (
      <div className="view source-buffer-view">
        <div className="emacs-buffer-view">
          <div className="emacs-line">
            <span className="emacs-buffer-text">
              {buffer.error
                ? `Cannot read ${buffer.path ?? buffer.name}: ${buffer.error}`
                : `Loading ${buffer.path ?? buffer.name}…`}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="view source-buffer-view">
      {buffer.draft && (
        <div className="emacs-buffer-line emacs-draft-line">
          <span className="emacs-buffer-text emacs-face-todo">
            # DRAFT · published: false
          </span>
        </div>
      )}
      <EmacsBufferView
        lines={lines}
        point={pointIndex}
        column={pointColumn}
        focused={focused}
        ariaLabel={`${buffer.name} (${format === "org" ? "Org" : "Markdown"})`}
        className="source-buffer"
        highlightLine={false}
        lineNumbers={buffer.displayLineNumbers ?? false}
        truncateLines={buffer.truncateLines ?? false}
        onPointChange={(index, column) => {
          const line = visible[index];
          if (!line) return;
          const goalColumn = getVisualWidth([...line.text].slice(0, column).join(""));
          workspaceStore.getState().patchBuffer(buffer.id, {
            cursor: line.index,
            column,
            goalColumn,
          });
          rememberWindowPoint(windowId, buffer.id, {
            cursor: line.index,
            column,
            goalColumn,
          });
        }}
      />
    </div>
  );
}
