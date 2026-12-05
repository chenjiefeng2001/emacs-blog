import { useEffect } from "react";
import { bootstrap } from "./bootstrap";
import { useGlobalKeymap } from "./useGlobalKeymap";
import { useWorkspace, usePreferences } from "@/stores/hooks";
import { MenuBar } from "@/components/MenuBar";
import { WindowContainer } from "@/components/WindowContainer";
import { Minibuffer } from "@/components/Minibuffer";
import { WhichKey } from "@/components/WhichKey";
import { BootMask } from "@/components/BootMask";
import { EmacsTextAction } from "@/components/emacs/EmacsTextAction";

function LoadingBuffer({ message }: { message: string }) {
  return (
    <div className="loading-buffer" role="status" aria-live="polite">
      <p>{message}</p>
      <p className="loading-buffer-hint">Loading content, the search index and the VFS…</p>
    </div>
  );
}

function ErrorScreen({ message }: { message: string | null }) {
  return (
    <div className="error-screen">
      <p className="error-heading">Could not load the garden</p>
      <p className="inline-error">{message ?? "Unknown error"}</p>
      <p className="error-hint">
        The generated content may be missing. Run <code>npm run build:content</code> locally, or
        check the GitHub Actions deployment log.
      </p>
      <EmacsTextAction
        className="minibuffer-echo-button"
        onClick={() => window.location.reload()}
      >
        [Reload]
      </EmacsTextAction>
    </div>
  );
}

export function App() {
  const status = useWorkspace((state) => state.status);
  const error = useWorkspace((state) => state.error);
  const menuBarVisible = usePreferences((state) => state.menuBarVisible);
  const frameMode = usePreferences((state) => state.frameMode);

  useEffect(() => {
    void bootstrap();
  }, []);

  useGlobalKeymap();

  return (
    <div className="app-frame" data-frame-mode={frameMode}>
      {menuBarVisible && <MenuBar />}

      <main className="window-area">
        {status === "ready" ? (
          <WindowContainer />
        ) : status === "error" ? (
          <ErrorScreen message={error} />
        ) : (
          <LoadingBuffer message={`Loading ${window.location.pathname}…`} />
        )}
      </main>

      <WhichKey />
      <Minibuffer />
      <BootMask />
    </div>
  );
}
