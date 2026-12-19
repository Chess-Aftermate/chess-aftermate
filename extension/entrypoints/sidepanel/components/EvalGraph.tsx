import { winPercent, type MoveLabel } from '@ogr/core';
import { useSignal } from '@preact/signals';
import { formatMove, formatScore } from '../../../lib/format.ts';
import { goTo, isProvisional, lastPly, line, moves, ply, positions, scores } from '../state/store.ts';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

/** Moves that get a dot (FR-6.3). */
const DOTTED: readonly MoveLabel[] = ['mistake', 'miss', 'blunder'];

const toPercent = (target: number): number => (target / Math.max(1, lastPly.value)) * 100;
const describe = (target: number): string => {
  const move = positions.value[target]?.move;
  const score = scores.value[target];
  return `${move ? formatMove(target, move.san) : 'Start'}${score ? `, ${formatScore(score)}` : ''}`;
};

/** White's winning chances over the game. White's share is the light area, as on the eval bar. */
export function EvalGraph() {
  const hovered = useSignal<number | null>(null);
  const at = line.value ? line.value.ply - 1 : ply.value;
  const plyAt = (event: MouseEvent): number => {
    const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return Math.min(lastPly.value, Math.max(0, Math.round(((event.clientX - left) / width) * lastPly.value)));
  };
  return (
    // The panel's own key handler moves through the game, so the slider needs none.
    <div
      class="graph"
      role="slider"
      tabIndex={0}
      aria-label="White’s winning chances, by move"
      aria-valuemin={0}
      aria-valuemax={lastPly.value}
      aria-valuenow={at}
      aria-valuetext={describe(at)}
      onClick={(event) => goTo(plyAt(event))}
      onPointerMove={(event) => (hovered.value = plyAt(event))}
      onPointerLeave={() => (hovered.value = null)}
    >
      <Area />
      <span class="cursor" style={{ left: `${toPercent(at)}%` }} />
      {hovered.value !== null && <Tooltip target={hovered.value} />}
    </div>
  );
}

/** Redrawn only when a score or label changes, not while stepping through the game. */
function Area() {
  const points = scores.value.flatMap((score, target) => (score ? [[toPercent(target), 100 - winPercent(score)] as const] : []));
  const top = points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' L');
  return (
    <>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {points.length > 1 && <path d={`M${points[0]![0]},100 L${top} L${points.at(-1)![0]},100 Z`} />}
        <line x1="0" y1="50" x2="100" y2="50" />
      </svg>
      {moves.value.map((move) => {
        const score = move && scores.value[move.ply];
        if (!score || !DOTTED.includes(move.label)) return null;
        const style = { left: `${toPercent(move.ply)}%`, top: `${100 - winPercent(score)}%` };
        return <i key={move.ply} class={`dot ${move.label} ${isProvisional(move) ? 'provisional' : ''}`} style={style} />;
      })}
    </>
  );
}

function Tooltip({ target }: { target: number }) {
  const score = scores.value[target];
  const move = positions.value[target]?.move;
  const label = moves.value[target]?.label;
  const x = toPercent(target);
  return (
    <>
      <span class="crosshair" style={{ left: `${x}%` }} />
      <span class="tooltip" aria-hidden="true" style={x > 50 ? { right: `${100 - x}%` } : { left: `${x}%` }}>
        <b>{score ? formatScore(score) : '...'}</b>
        {move ? formatMove(target, move.san) : 'Start'}
        {label && <LabelIcon label={label} />}
        {label && LABEL_NAMES[label]}
      </span>
    </>
  );
}
