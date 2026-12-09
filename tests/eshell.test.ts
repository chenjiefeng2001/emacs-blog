// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { preferenceStore } from "@/stores/preferenceStore";
import { workspaceStore } from "@/stores/workspaceStore";

const { executePipelineMock } = vi.hoisted(() => ({
  executePipelineMock: vi.fn(),
}));

vi.mock("@/runtime/shell/shellCommands", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/runtime/shell/shellCommands")>();
  return { ...actual, executePipeline: executePipelineMock };
});

import { submitEshellInput } from "@/runtime/shell/eshell";

function seedShellBuffer(): string {
  const now = Date.now();
  const id = "buf-eshell-test";
  workspaceStore.getState().upsertBuffer({
    id,
    key: "eshell:test",
    name: "*eshell*",
    type: "eshell",
    mode: "eshell",
    createdAt: now,
    lastAccessedAt: now,
    shell: { cwd: "/", transcript: [] },
  });
  return id;
}

function transcriptText(bufferId: string): string {
  const lines = workspaceStore.getState().buffers[bufferId]?.shell?.transcript ?? [];
  return lines
    .map((line) => line.segments.map((segment) => segment.text).join(""))
    .join("\n");
}

beforeEach(() => {
  executePipelineMock.mockReset();
  preferenceStore.getState().reset();
  workspaceStore.getState().resetRuntime();
});

describe("eshell error containment", () => {
  it("turns a thrown pipeline into an error line and a message", async () => {
    const id = seedShellBuffer();
    executePipelineMock.mockRejectedValueOnce(new Error("pipeline exploded"));

    await submitEshellInput(id, "boom");

    expect(transcriptText(id)).toContain("eshell: pipeline exploded");
    expect(
      workspaceStore
        .getState()
        .messages.some((entry) => entry.text.includes("pipeline exploded")),
    ).toBe(true);
  });

  it("reports a missing shell buffer instead of doing nothing", async () => {
    await submitEshellInput("buf-missing", "ls");
    expect(
      workspaceStore
        .getState()
        .messages.some((entry) => entry.text.includes("no such buffer")),
    ).toBe(true);
  });
});
