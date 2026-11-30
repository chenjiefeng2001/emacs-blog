import type { AppBuffer } from "@/shared/types";
import { DashboardView } from "@/views/DashboardView";
import { MarkdownView } from "@/views/MarkdownView";
import { DirectoryView } from "@/views/DirectoryView";
import { SearchView } from "@/views/SearchView";
import { ListingView } from "@/views/ListingView";
import { HelpView } from "@/views/HelpView";
import { MessagesView } from "@/views/MessagesView";
import { ScratchView } from "@/views/ScratchView";

export function BufferContent({
  buffer,
  windowId,
  focused,
}: {
  buffer: AppBuffer;
  windowId: string;
  focused: boolean;
}) {
  switch (buffer.type) {
    case "dashboard":
      return <DashboardView buffer={buffer} />;
    case "markdown":
      return <MarkdownView buffer={buffer} windowId={windowId} focused={focused} />;
    case "directory":
      return <DirectoryView buffer={buffer} />;
    case "search":
      return <SearchView buffer={buffer} />;
    case "listing":
    case "buffer-list":
      return <ListingView buffer={buffer} />;
    case "help":
      return <HelpView buffer={buffer} />;
    case "messages":
      return <MessagesView windowId={windowId} />;
    case "scratch":
      return <ScratchView buffer={buffer} />;
    default:
      return <div className="view-unknown">Unknown buffer type: {buffer.type}</div>;
  }
}
