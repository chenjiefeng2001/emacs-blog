import type { AppBuffer, WindowPoint } from "@/shared/types";
import { DashboardView } from "@/views/DashboardView";
import { MarkdownView } from "@/views/MarkdownView";
import { DirectoryView } from "@/views/DirectoryView";
import { SearchView } from "@/views/SearchView";
import { ListingView } from "@/views/ListingView";
import { HelpView } from "@/views/HelpView";
import { MessagesView } from "@/views/MessagesView";
import { ScratchView } from "@/views/ScratchView";
import { PdfView } from "@/views/PdfView";
import { ImageView } from "@/views/ImageView";
import { CodeView } from "@/views/CodeView";
import { GraphView } from "@/views/GraphView";
import { TodoView } from "@/views/TodoView";
import { KeymapView } from "@/views/KeymapView";
import { EshellView } from "@/views/EshellView";

export function BufferContent({
  buffer,
  windowId,
  focused,
  windowPoint,
}: {
  buffer: AppBuffer;
  windowId: string;
  focused: boolean;
  windowPoint?: WindowPoint;
}) {
  switch (buffer.type) {
    case "dashboard":
      return <DashboardView buffer={buffer} focused={focused} />;
    case "eshell":
      return <EshellView buffer={buffer} focused={focused} />;
    case "markdown":
    case "org":
      return (
        <MarkdownView
          buffer={buffer}
          windowId={windowId}
          focused={focused}
          windowPoint={windowPoint}
        />
      );
    case "directory":
      return <DirectoryView buffer={buffer} focused={focused} />;
    case "search":
      return <SearchView buffer={buffer} focused={focused} />;
    case "listing":
    case "buffer-list":
      return <ListingView buffer={buffer} focused={focused} />;
    case "help":
      return <HelpView buffer={buffer} />;
    case "messages":
      return <MessagesView windowId={windowId} />;
    case "scratch":
      return <ScratchView buffer={buffer} />;
    case "pdf":
      return <PdfView buffer={buffer} />;
    case "image":
      return <ImageView buffer={buffer} focused={focused} />;
    case "code":
      return <CodeView buffer={buffer} focused={focused} />;
    case "graph":
      return <GraphView buffer={buffer} focused={focused} />;
    case "todo":
      return <TodoView buffer={buffer} focused={focused} />;
    case "keymap":
      return <KeymapView buffer={buffer} focused={focused} />;
    default:
      return <div className="view-unknown">Unknown buffer type: {buffer.type}</div>;
  }
}
