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

/** Time taken for one move: `0.8 s`, `12 s`, `1:35`. */
export function formatSpent(seconds: number): string {
  if (seconds < 10) return `${seconds.toFixed(1)} s`;
  return seconds < 60 ? `${Math.round(seconds)} s` : formatClock(seconds);
}

/** White's view: `+1.3`, `-0.4`, `M3`, `-M2`. */
export function formatScore(score: Score): string {
  if ('mate' in score) return `${score.mate < 0 ? '-' : ''}M${Math.abs(score.mate)}`;
  const pawns = (score.cp / 100).toFixed(1);
  return score.cp > 0 ? `+${pawns}` : pawns;
}

/** `0-1` becomes `0–1`, and `1/2-1/2` becomes `½–½`. */
export const formatResult = (result: string): string => result.replace('-', '–').replaceAll('1/2', '½');

const DAY_MS = 86_400_000;
const startOfDay = (time: number): number => new Date(time).setHours(0, 0, 0, 0);

/** `Today`, `Yesterday`, `4 days ago`, and the date after a week. */
export function formatDay(time: number, now: number = Date.now()): string {
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The first sentence of a text. A move number such as `24. Rxh7+` does not end one. */
export const firstSentence = (text: string): string => /^.*?(?<!(?:^|\s)\d+)\.(?=\s|$)/.exec(text)?.[0] ?? text;

export const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;
