import { runCommand } from "@/app/runCommand";

export function MobileBar() {
  return (
    <div className="mobile-bar" aria-label="Mobile toolbar">
      <button type="button" onClick={() => runCommand("open-dashboard")}>
        Dashboard
      </button>
      <button type="button" onClick={() => runCommand("list-buffers")}>
        Buffers
      </button>
      <button type="button" onClick={() => runCommand("search-blog")}>
        Search
      </button>
      <button type="button" onClick={() => runCommand("toggle-outline")}>
        Outline
      </button>
      <button type="button" onClick={() => runCommand("toggle-theme")}>
        Theme
      </button>
      <button type="button" onClick={() => runCommand("open-help")}>
        Help
      </button>
    </div>
  );
}
