import type {
  ShellAction,
  ShellBufferData,
  ShellFace,
  ShellOutputLine,
  ShellSegment,
} from "@/shared/types";

export type { ShellAction, ShellBufferData, ShellFace, ShellOutputLine, ShellSegment };

export interface ShellCommandMeta {
  name: string;
  description: string;
  usage?: string;
  aliases?: string[];
}

export interface ShellExecResult {
  lines: ShellOutputLine[];
  cwd: string;
  clear?: boolean;
}

export interface ShellCompletion {
  input: string;
  candidates: string[];
}
