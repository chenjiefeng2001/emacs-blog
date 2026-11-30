import { findLeaf } from "@/runtime/window/windowManager";
import { workspaceStore } from "@/stores/workspaceStore";
import { completingRead, QuitError } from "@/runtime/minibuffer/minibufferManager";
import type { Candidate } from "@/shared/types";

export type ArgKind =
  | "text"
  | "file"
  | "directory"
  | "buffer"
  | "tag"
  | "category"
  | "bookmark"
  | "key"
  | "command";

export interface ArgSpec {
  name: string;
  prompt: string;
  kind: ArgKind;
  allowCustom?: boolean;
}

export interface CommandContext {
  windowId: string | null;
  bufferId: string | null;
  bufferPath?: string;
}

export interface CommandDefinition {
  name: string;
  description: string;
  args?: ArgSpec[];
  hidden?: boolean;
  run(args: string[], context: CommandContext): void | Promise<void>;
}

export type CandidateProvider = (kind: ArgKind, spec: ArgSpec) => Candidate[];

let candidateProvider: CandidateProvider = () => [];

export function setCandidateProvider(provider: CandidateProvider) {
  candidateProvider = provider;
}

export function getCommandContext(): CommandContext {
  const state = workspaceStore.getState();
  const leaf = findLeaf(state.windows, state.focusedWindowId);
  const bufferId = leaf?.bufferId || null;
  const buffer = bufferId ? state.buffers[bufferId] : undefined;
  return {
    windowId: leaf?.id ?? null,
    bufferId,
    bufferPath: buffer?.path,
  };
}

function defaultAllowCustom(spec: ArgSpec): boolean {
  return spec.allowCustom ?? ["text", "file", "directory", "key"].includes(spec.kind);
}

export class CommandRegistry {
  private commands = new Map<string, CommandDefinition>();

  register(definition: CommandDefinition): void {
    if (this.commands.has(definition.name)) {
      throw new Error(`Duplicate command: ${definition.name}`);
    }
    this.commands.set(definition.name, definition);
  }

  get(name: string): CommandDefinition | undefined {
    return this.commands.get(name);
  }

  list(includeHidden = false): CommandDefinition[] {
    return [...this.commands.values()]
      .filter((command) => includeHidden || !command.hidden)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Execute a command. Missing arguments are requested through the
   * minibuffer; provided arguments skip the corresponding prompts.
   */
  async invoke(
    name: string,
    context: CommandContext = getCommandContext(),
    providedArgs: string[] = [],
  ): Promise<void> {
    const definition = this.commands.get(name);
    if (!definition) {
      workspaceStore.getState().pushMessage(`Unknown command: ${name}`, "error");
      return;
    }

    const args: string[] = [];
    try {
      const specs = definition.args ?? [];
      for (let index = 0; index < specs.length; index += 1) {
        if (index < providedArgs.length) {
          args.push(providedArgs[index]);
          continue;
        }
        const spec = specs[index];
        args.push(
          await completingRead({
            prompt: spec.prompt,
            candidates: candidateProvider(spec.kind, spec),
            allowCustom: defaultAllowCustom(spec),
            historyKey: spec.kind,
          }),
        );
      }
      await definition.run(args, context);
    } catch (error) {
      if (error instanceof QuitError) {
        workspaceStore.getState().pushMessage("Quit", "hint");
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      workspaceStore.getState().pushMessage(`${name}: ${message}`, "error");
      console.error(error);
    }
  }
}

export const commandRegistry = new CommandRegistry();
