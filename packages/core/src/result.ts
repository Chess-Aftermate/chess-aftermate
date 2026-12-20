/** PGN results that mean the game is over. `*` and anything unknown do not (FR-1.6). */
export const FINAL_RESULTS = ['1-0', '0-1', '1/2-1/2'] as const;
export type FinalResult = (typeof FINAL_RESULTS)[number];

export function isFinalResult(value: unknown): value is FinalResult {
  return (FINAL_RESULTS as readonly unknown[]).includes(value);
}
