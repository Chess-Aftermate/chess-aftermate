import type { GameRecord } from './types.ts';

type Clocked = Pick<GameRecord, 'clocks' | 'timeControl'>;

/** Seconds on the clock at the start and added after each move, or null for a time control without them. */
export function parseTimeControl(value: string | undefined): { base: number; increment: number } | null {
  const [, base, increment = '0'] = /^(\d+)(?:\+(\d+))?$/.exec(value ?? '') ?? [];
  return base ? { base: Number(base), increment: Number(increment) } : null;
}

/** Seconds a move took, or null when it cannot be known. */
export function timeSpent({ clocks, timeControl }: Clocked, ply: number): number | null {
  const control = parseTimeControl(timeControl);
  const after = clocks?.[ply - 1];
  if (!control || after === undefined) return null;
  const before = ply > 2 ? clocks?.[ply - 3] : control.base;
  return before === undefined ? null : Math.max(0, before + control.increment - after);
}
