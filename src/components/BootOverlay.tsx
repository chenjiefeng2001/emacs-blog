import { useEffect } from "react";
import { useBoot } from "@/stores/hooks";
import { APP } from "@/app/config";
import { skipBoot } from "@/runtime/boot/bootSequence";

export function BootOverlay() {
  const lines = useBoot((state) => state.lines);
  const deepLink = useBoot((state) => state.deepLink);

  useEffect(() => {
    const skip = (event: Event) => {
      if (event.type === "keydown") {
        const key = (event as KeyboardEvent).key;
        if (key === "F12") return; // leave devtools alone
      }
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      skipBoot();
    };
    window.addEventListener("keydown", skip, true);
    window.addEventListener("pointerdown", skip, true);
    window.addEventListener("wheel", skip, { capture: true, passive: false });
    return () => {
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("pointerdown", skip, true);
      window.removeEventListener("wheel", skip, true);
    };
  }, []);

  return (
    <div className="boot-overlay" role="status" aria-live="polite">
      <div className="boot-overlay-frame">
        <div className="boot-overlay-title">
          <span className="boot-overlay-mark">M-x</span>
          <span>{APP.title}</span>
        </div>
        <pre className="boot-overlay-log">{lines.join("\n")}</pre>
        <div className="boot-overlay-cursor" aria-hidden="true">
          <span className="block-cursor-at is-solid"> </span>
          <span className="boot-overlay-hint">
            {deepLink ? "deep link" : "press any key, click or scroll to skip"}
          </span>
        </div>
      </div>
    </div>
  );
}
