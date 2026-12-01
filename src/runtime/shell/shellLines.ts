import type { ShellFace, ShellOutputLine, ShellSegment } from "@/shared/types";

let lineCounter = 0;

export function nextShellLineId(): string {
  lineCounter += 1;
  return `sh-${Date.now().toString(36)}-${lineCounter}`;
}

export function shellLine(segments: ShellSegment[]): ShellOutputLine {
  return { id: nextShellLineId(), segments };
}

export function shellText(text: string, face: ShellFace = "default"): ShellOutputLine {
  return shellLine([{ text, face }]);
}

export function shellBlank(): ShellOutputLine {
  return shellLine([{ text: "" }]);
}

export function joinSegments(line: ShellOutputLine): string {
  return line.segments.map((segment) => segment.text).join("");
}

/** Split a transcript into plain text lines, for pipeline input. */
export function transcriptText(lines: ShellOutputLine[]): string[] {
  return lines.map(joinSegments);
}
