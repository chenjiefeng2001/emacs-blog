import {
  commandRegistry,
  getCommandContext,
} from "@/runtime/command/commandRegistry";

/** Fire-and-forget command execution for UI buttons. */
export function runCommand(name: string, args: string[] = []): void {
  void commandRegistry.invoke(name, getCommandContext(), args);
}
