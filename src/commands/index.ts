import { commandRegistry } from "@/runtime/command/commandRegistry";
import { registerCoreCommands } from "./core";
import { registerBufferCommands } from "./buffers";
import { registerWindowCommands } from "./windows";
import { registerNavigationCommands } from "./navigation";
import { registerSearchCommands } from "./search";
import { registerBookmarkCommands } from "./bookmark";
import { registerHelpCommands } from "./help";
import { registerMarkdownCommands } from "./markdown";

let installed = false;

/** Register every built-in command exactly once. */
export function installCommands(): void {
  if (installed) return;
  installed = true;
  registerCoreCommands(commandRegistry);
  registerBufferCommands(commandRegistry);
  registerWindowCommands(commandRegistry);
  registerNavigationCommands(commandRegistry);
  registerSearchCommands(commandRegistry);
  registerBookmarkCommands(commandRegistry);
  registerHelpCommands(commandRegistry);
  registerMarkdownCommands(commandRegistry);
}
