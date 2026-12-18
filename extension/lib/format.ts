import type { Score } from '@ogr/core';

/** `600` becomes `10+0`, `180+2` becomes `3+2`, `30` becomes `0:30`. */
export function formatTimeControl(value: string): string {
  const match = /^(\d+)(?:\+(\d+))?$/.exec(value);
  if (!match) return value;
  const seconds = Number(match[1]);
  const increment = match[2] ?? '0';
  if (seconds % 60 === 0) return `${seconds / 60}+${increment}`;
  return formatClock(seconds) + (increment === '0' ? '' : `+${increment}`);
}

export function formatClock(seconds: number): string {
  const whole = Math.floor(seconds);
  const two = (n: number): string => String(n).padStart(2, '0');
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  return hours ? `${hours}:${two(minutes)}:${two(whole % 60)}` : `${minutes}:${two(whole % 60)}`;
}

/** White's view: `+1.3`, `-0.4`, `M3`, `-M2`. */
export function formatScore(score: Score): string {
  if ('mate' in score) return `${score.mate < 0 ? '-' : ''}M${Math.abs(score.mate)}`;
  const pawns = (score.cp / 100).toFixed(1);
  return score.cp > 0 ? `+${pawns}` : pawns;
}

/** `23. Nf5` for White's move, `23... Nf5` for Black's. */
export function formatMove(ply: number, san: string): string {
  return `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '...'} ${san}`;
}
