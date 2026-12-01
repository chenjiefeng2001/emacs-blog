import { APP } from "@/app/config";
import { runCommand } from "@/app/runCommand";
import { useWorkspace } from "@/stores/hooks";

export function TitleBar() {
  const build = useWorkspace((state) => state.build);

  return (
    <header className="title-bar">
      <button
        type="button"
        className="title-bar-title"
        onClick={() => runCommand("open-dashboard")}
        title="Open the dashboard"
      >
        {APP.emacsVersion} — {APP.title}
      </button>
      {build?.draftsIncluded && (
        <span className="title-bar-dev" title="Unpublished drafts are visible">
          DEV
        </span>
      )}
    </header>
  );
}
