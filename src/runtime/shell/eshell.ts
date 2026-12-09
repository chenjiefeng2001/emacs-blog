import type { ShellBufferData, ShellOutputLine } from "@/shared/types";
import { workspaceStore } from "@/stores/workspaceStore";
import { preferenceStore } from "@/stores/preferenceStore";
import { ensureEshell } from "@/runtime/buffer/bufferManager";
import { modeForBufferType } from "@/runtime/mode/modes";
import { executePipeline, splitPipeline } from "./shellCommands";
import { shellLine, shellText } from "./shellLines";

const MAX_TRANSCRIPT = 500;

export function shellCwdLabel(cwd: string): string {
  return cwd === "/" || cwd === "" ? "~" : `~${cwd}`;
}

export function shellPrompt(cwd: string): string {
  return `${shellCwdLabel(cwd)} $ `;
}

function promptLine(cwd: string, command: string): ShellOutputLine {
  return shellLine([
    { text: shellCwdLabel(cwd), face: "dir" },
    { text: " $ ", face: "prompt" },
    { text: command, face: "exec" },
  ]);
}

function trim(lines: ShellOutputLine[]): ShellOutputLine[] {
  return lines.length <= MAX_TRANSCRIPT ? lines : lines.slice(lines.length - MAX_TRANSCRIPT);
}

export function shellData(bufferId: string): ShellBufferData {
  const state = workspaceStore.getState();
  const buffer = state.buffers[bufferId];
  return buffer?.shell ?? { cwd: "/", transcript: [] };
}

/**
 * Execute one eshell command line and append its transcript. This runs the
 * same pipeline engine the rest of the app uses; no terminal emulator is
 * involved, so output is selectable text with clickable actions.
 */
export async function submitEshellInput(bufferId: string, raw: string): Promise<void> {
  const state = workspaceStore.getState();
  const buffer = state.buffers[bufferId];
  if (!buffer) {
    state.pushMessage(`eshell: no such buffer: ${bufferId}`, "error");
    return;
  }

  const input = raw.trim();
  const current = shellData(bufferId);
  const stages = splitPipeline(input);
  const commandLine = promptLine(current.cwd, input);

  if (input) preferenceStore.getState().pushShellHistory(input);

  let outcome: { lines: ShellOutputLine[]; stdout: string[]; cwd: string; clear?: boolean };
  try {
    outcome = await executePipeline(stages, current.cwd);
  } catch (error) {
    // A pipeline stage may throw unexpectedly (a broken reader, a command
    // implementation bug). Never leave the line unanswered: log the failure
    // in the transcript and in *Messages*.
    const message = error instanceof Error ? error.message : String(error);
    workspaceStore.getState().pushMessage(`eshell: ${message}`, "error");
    outcome = {
      lines: [shellText(`eshell: ${message}`, "error")],
      stdout: [],
      cwd: current.cwd,
    };
  }

  let transcript = trim([
    ...current.transcript,
    commandLine,
    ...(outcome.lines.length > 0 ? outcome.lines : input ? [] : []),
  ]);

  if (outcome.clear) {
    transcript = [];
  }

  state.patchBuffer(bufferId, {
    shell: {
      cwd: outcome.cwd,
      transcript: trim(transcript),
    },
    mode: modeForBufferType("eshell"),
  });

  if (!input) return;
  if (outcome.clear) {
    state.pushMessage(`eshell: cleared transcript (${shellCwdLabel(outcome.cwd)})`, "hint");
    return;
  }
  if (outcome.lines.length === 0) {
    state.pushMessage(`eshell: ${input}`, "info");
  }
}

/** Clear a shell transcript without running a command. */
export function clearEshell(bufferId: string): void {
  const state = workspaceStore.getState();
  const data = shellData(bufferId);
  state.patchBuffer(bufferId, { shell: { cwd: data.cwd, transcript: [] } });
}

/** Re-create the shell buffer and return its id. */
export function openEshellBuffer(): string {
  return ensureEshell();
}

/** Re-run the newest MOTD into an existing shell buffer. */
export function resetEshellTranscript(bufferId: string, transcript: ShellOutputLine[]): void {
  const state = workspaceStore.getState();
  state.patchBuffer(bufferId, {
    shell: { cwd: "/blog", transcript },
  });
}

/** Convenience for commands that only need a text response. */
export function echoToShell(bufferId: string, text: string): void {
  const state = workspaceStore.getState();
  const data = shellData(bufferId);
  state.patchBuffer(bufferId, {
    shell: { cwd: data.cwd, transcript: trim([...data.transcript, shellText(text, "muted")]) },
  });
}
