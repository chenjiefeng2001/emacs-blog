import type { LucideIcon } from "lucide-react";
import {
  Archive,
  ArrowLeftRight,
  Bookmark,
  BookmarkMinus,
  BookmarkPlus,
  CircleHelp,
  Columns2,
  Copy,
  Crosshair,
  Eraser,
  FileCode2,
  FilePlus2,
  Files,
  Folder,
  FolderOpen,
  FolderTree,
  GalleryHorizontalEnd,
  History,
  Info,
  Keyboard,
  KeyRound,
  LayoutDashboard,
  Link,
  Link2,
  ListChecks,
  ListTodo,
  ListTree,
  Menu,
  MessageSquare,
  Network,
  Palette,
  PanelRightOpen,
  PanelTop,
  PanelTopClose,
  Play,
  Repeat,
  Rows2,
  RotateCcw,
  Save,
  Search,
  SearchCheck,
  Settings,
  Shuffle,
  SquareTerminal,
  Tags,
  TextSearch,
  Type,
  X,
  ZoomIn,
  ZoomOut,
  FileText,
} from "lucide-react";
import type { BufferType } from "@/shared/types";

/** Commands that appear in the menu bar or in toolbar action rows. */
const COMMAND_ICONS: Record<string, LucideIcon> = {
  "find-file": FolderOpen,
  "list-directory": Folder,
  "recent-files": History,
  "save-session": Save,
  "restore-session": RotateCcw,
  "reset-session": Eraser,
  "add-bookmark": BookmarkPlus,
  "remove-bookmark": BookmarkMinus,
  "markdown-copy-link": Link,
  "view-source": FileCode2,
  "toggle-theme": Palette,
  "increase-font-size": ZoomIn,
  "decrease-font-size": ZoomOut,
  "reset-font-size": Type,
  "toggle-title-bar": PanelTop,
  "toggle-menu-bar": Menu,
  "toggle-tab-bar": GalleryHorizontalEnd,
  "toggle-frame-chrome": PanelTopClose,
  "toggle-outline": ListTree,
  "describe-mode": Info,
  "customize-keymap": Keyboard,
  "set-key-binding": Keyboard,
  "toggle-restore-session": Save,
  "open-dashboard": LayoutDashboard,
  "switch-to-buffer": ArrowLeftRight,
  "list-buffers": Files,
  "open-scratch": SquareTerminal,
  "kill-this-buffer": X,
  "other-window": Columns2,
  "open-file-in-new-window": FilePlus2,
  "split-window-below": Rows2,
  "split-window-right": Columns2,
  "delete-window": PanelRightOpen,
  "delete-other-windows": PanelTopClose,
  "open-random-post": Shuffle,
  "search-blog": Search,
  "search-tag": Tags,
  "search-title": TextSearch,
  "search-current-buffer": SearchCheck,
  "blog-archive": Archive,
  "blog-categories": FolderTree,
  "blog-tags": Tags,
  "list-bookmarks": Bookmark,
  "backlinks": Link2,
  "list-todos": ListTodo,
  "open-graph": Network,
  "graph-current-buffer": Crosshair,
  "graph-focus-selected": Crosshair,
  "help-command": CircleHelp,
  "open-help": Info,
  "describe-key": KeyRound,
  "describe-bindings": ListChecks,
  "apropos-command": Search,
  "open-messages": MessageSquare,
  "clear-messages": Eraser,
  "reset-keymap": RotateCcw,
  "rebind-key-at-point": Keyboard,
  "unbind-key-at-point": X,
  "toggle-todo": ListTodo,
  "clear-todo-overrides": Eraser,
  "directory-up": FolderOpen,
  "refresh-directory": RotateCcw,
  "cycle-directory-sort": Settings,
  "toggle-directory-hidden": ListChecks,
  "filter-directory": Search,
  "toggle-code-wrap": Repeat,
  "copy-code": Copy,
  "copy-path": Copy,
  "dired-copy-marked": Copy,
  "dired-open-marked": FolderOpen,
  "open-this-item": Play,
  "org-toggle-fold": ListTree,
  "org-toggle-todo": ListTodo,
  "toggle-eshell": SquareTerminal,
  "set-startup-style": Settings,
  "toggle-frame-mode": Settings,
  "image-zoom-in": ZoomIn,
  "image-zoom-out": ZoomOut,
  "image-zoom-reset": RotateCcw,
};

const BUFFER_ICONS: Record<BufferType, LucideIcon> = {
  dashboard: LayoutDashboard,
  markdown: FileText,
  org: ListTree,
  directory: Folder,
  search: Search,
  listing: Files,
  help: CircleHelp,
  messages: MessageSquare,
  "buffer-list": Files,
  scratch: SquareTerminal,
  pdf: FileText,
  image: GalleryHorizontalEnd,
  code: FileCode2,
  graph: Network,
  todo: ListTodo,
  keymap: Keyboard,
  eshell: SquareTerminal,
};

export function CommandIcon({
  command,
  icon,
  size = 14,
  className,
}: {
  command?: string;
  icon?: LucideIcon;
  size?: number;
  className?: string;
}) {
  const Glyph = icon ?? COMMAND_ICONS[command ?? ""];
  if (!Glyph) return null;
  return (
    <span className={`command-icon ${className ?? ""}`} aria-hidden="true">
      <Glyph size={size} strokeWidth={1.6} />
    </span>
  );
}

export function BufferTypeIcon({
  type,
  size = 12,
}: {
  type: BufferType;
  size?: number;
}) {
  const Glyph = BUFFER_ICONS[type] ?? FileCode2;
  return (
    <span className="buffer-type-icon" aria-hidden="true">
      <Glyph size={size} strokeWidth={1.6} />
    </span>
  );
}
