import { APP } from "@/app/config";
import { runCommand } from "@/app/runCommand";
import { useOnlineStatus } from "@/app/hooks";
import { usePreferences, useWorkspace } from "@/stores/hooks";
import { THEMES } from "@/shared/types";

export function TitleBar() {
  const online = useOnlineStatus();
  const themeName = usePreferences((state) => state.theme);
  const fontSize = usePreferences((state) => state.fontSize);
  const build = useWorkspace((state) => state.build);
  const theme = THEMES.find((entry) => entry.name === themeName) ?? THEMES[0];

  return (
    <header className="title-bar">
      <div className="title-bar-left">
        <span className="title-bar-app">{APP.emacsVersion}</span>
        {build?.draftsIncluded && <span className="badge badge-warn">dev</span>}
        {build?.draftsIncluded && <span className="title-bar-note">drafts visible</span>}
      </div>

      <button
        type="button"
        className="title-bar-title"
        onClick={() => runCommand("open-dashboard")}
        title="Open the dashboard"
      >
        {APP.title}
      </button>

      <div className="title-bar-right">
        <span className={`status-dot ${online ? "is-online" : "is-offline"}`} />
        <span className="title-bar-status">{online ? "Online" : "Offline"}</span>
        <span className="title-bar-sep">·</span>
        <span>{theme.label}</span>
        <span className="title-bar-sep">·</span>
        <span>{fontSize}px</span>
      </div>
    </header>
  );
}
