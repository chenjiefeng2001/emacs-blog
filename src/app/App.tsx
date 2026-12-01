import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { bootstrap } from "./bootstrap";
import { useGlobalKeymap } from "./useGlobalKeymap";
import { usePreferences, useWorkspace, useBoot } from "@/stores/hooks";
import { APP } from "./config";
import { TitleBar } from "@/components/TitleBar";
import { MenuBar } from "@/components/MenuBar";
import { BufferLine } from "@/components/BufferLine";
import { WindowContainer } from "@/components/WindowContainer";
import { Minibuffer } from "@/components/Minibuffer";
import { BootOverlay } from "@/components/BootOverlay";

function BootSplash() {
  return (
    <div className="boot-splash">
      <div className="boot-mark">M-x</div>
      <h1>{APP.title}</h1>
      <p className="boot-lede">
        Loading content, the search index and your saved workspace…
      </p>
      <div className="boot-bar">
        <span />
      </div>
      <pre className="boot-log">{`;; GNU Emacs 29.1 (web)
;; buffers · windows · commands · minibuffer · virtual filesystem`}</pre>
    </div>
  );
}

function ErrorScreen({ message }: { message: string | null }) {
  return (
    <div className="error-screen">
      <h1>Could not load the garden</h1>
      <p className="inline-error">{message ?? "Unknown error"}</p>
      <p className="error-hint">
        The generated content may be missing. Run <code>npm run build:content</code> locally, or
        check the GitHub Actions deployment log.
      </p>
      <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
        <RotateCcw size={14} strokeWidth={1.7} aria-hidden="true" />
        Reload
      </button>
    </div>
  );
}

export function App() {
  const status = useWorkspace((state) => state.status);
  const error = useWorkspace((state) => state.error);
  const titleBarVisible = usePreferences((state) => state.titleBarVisible);
  const menuBarVisible = usePreferences((state) => state.menuBarVisible);
  const tabLineVisible = usePreferences((state) => state.tabLineVisible);
  const frameMode = usePreferences((state) => state.frameMode);
  const bootPhase = useBoot((state) => state.phase);

  useEffect(() => {
    void bootstrap();
  }, []);

  useGlobalKeymap();

  return (
    <div className="app-frame" data-frame-mode={frameMode}>
      {frameMode === "gui" && titleBarVisible && <TitleBar />}
      {menuBarVisible && <MenuBar />}
      {tabLineVisible && <BufferLine />}

      <main className="window-area">
        {bootPhase === "running" ? (
          <BootOverlay />
        ) : status === "ready" ? (
          <WindowContainer />
        ) : status === "error" ? (
          <ErrorScreen message={error} />
        ) : (
          <BootSplash />
        )}
      </main>

      <Minibuffer />
    </div>
  );
}
