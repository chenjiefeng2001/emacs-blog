import { bindingForCommand, globalBindings } from "@/runtime/keymap/keymapManager";

export interface KeymapRow {
  sequence: string;
  command: string;
  description: string;
  customized: boolean;
  unbound: boolean;
}

/** Effective global bindings plus explicitly unbound defaults. */
export function keymapRows(overrides: Record<string, string | null>): KeymapRow[] {
  const rows: KeymapRow[] = globalBindings().map((binding) => ({
    sequence: binding.sequence,
    command: binding.command,
    description: binding.description || bindingForCommand(binding.command),
    customized: binding.sequence in overrides,
    unbound: false,
  }));

  for (const [sequence, command] of Object.entries(overrides)) {
    if (command !== null) continue;
    if (rows.some((row) => row.sequence === sequence)) continue;
    rows.push({
      sequence,
      command: "",
      description: "(unbound)",
      customized: true,
      unbound: true,
    });
  }

  return rows.sort((a, b) => a.sequence.localeCompare(b.sequence));
}
