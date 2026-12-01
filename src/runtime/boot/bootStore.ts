import { createStore } from "zustand/vanilla";

export type BootPhase = "idle" | "running" | "done" | "skipped";

export interface BootState {
  phase: BootPhase;
  lines: string[];
  startedAt: number | null;
  endedAt: number | null;
  deepLink: boolean;
  addLine(line: string): void;
  setPhase(phase: BootPhase, patch?: Partial<BootState>): void;
  reset(): void;
}

export const bootStore = createStore<BootState>()((set, get) => ({
  phase: "idle",
  lines: [],
  startedAt: null,
  endedAt: null,
  deepLink: false,

  addLine(line) {
    set({ lines: [...get().lines, line] });
  },

  setPhase(phase, patch) {
    set({ phase, ...patch });
  },

  reset() {
    set({ phase: "idle", lines: [], startedAt: null, endedAt: null, deepLink: false });
  },
}));
