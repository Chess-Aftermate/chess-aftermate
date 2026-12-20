/** `23. Nf5` for White's move, `23... Nf5` for Black's. */
export function formatMove(ply: number, san: string): string {
  return `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '...'} ${san}`;
}
