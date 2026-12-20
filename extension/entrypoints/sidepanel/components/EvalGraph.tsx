import { formatMove, winPercent } from '@aftermate/core';
import { useSignal } from '@preact/signals';
import { formatScore } from '../../../lib/format.ts';
import { branch, goTo, isProvisional, lastPly, moves, NOTABLE, ply, positions, scores } from '../state/store.ts';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

/** Space at both ends, as a share of the width, so that the first and last dots are not cut off. */
const INSET = 1.6;
const toPercent = (target: number): number => INSET + (target / Math.max(1, lastPly.value)) * (100 - 2 * INSET);
const describe = (target: number): string => {
  const move = positions.value[target]?.move;
  const score = scores.value[target];
  return `${move ? formatMove(target, move.san) : 'Start'}${score ? `, ${formatScore(score)}` : ''}`;
};

/**
 * White's winning chances over the game. White's share is the light area, as on the bar beside the board.
 * Under the board it can be dragged through the game; in the report a click opens the move.
 */
export function EvalGraph({ isLive = false }: { isLive?: boolean }) {
  const hovered = useSignal<number | null>(null);
  const at = Math.min(ply.value, branch.value?.start ?? Infinity);
  const plyAt = (event: MouseEvent): number => {
    const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const share = (((event.clientX - left) / width) * 100 - INSET) / (100 - 2 * INSET);
    return Math.min(lastPly.value, Math.max(0, Math.round(share * lastPly.value)));
  };
  const scrub = (event: PointerEvent): void => {
    if (isLive && event.buttons & 1 && plyAt(event) !== ply.value) goTo(plyAt(event));
  };
  return (
    // The panel's own key handler moves through the game, so the slider needs none.
    <div
      class={isLive ? 'graph live' : 'graph'}
      role="slider"
      tabIndex={0}
      aria-label="White’s winning chances, by move"
      aria-valuemin={0}
      aria-valuemax={lastPly.value}
      aria-valuenow={at}
      aria-valuetext={describe(at)}
      onPointerDown={(event) => {
        if (isLive) event.currentTarget.setPointerCapture(event.pointerId);
        scrub(event);
      }}
      onPointerMove={(event) => {
        hovered.value = plyAt(event);
        scrub(event);
      }}
      onPointerLeave={() => (hovered.value = null)}
      onClick={(event) => goTo(plyAt(event))}
    >
      <Area />
      {isLive && <span class="cursor" style={{ left: `${toPercent(at)}%` }} />}
      {hovered.value !== null && <Tooltip target={hovered.value} />}
    </div>
  );
}

/** Redrawn only when a score or label changes, not while stepping through the game. */
function Area() {
  // Up to the first position without a score. The end of the game is known before the middle.
  const missing = scores.value.indexOf(undefined);
  const isComplete = missing < 0;
  const known = isComplete ? scores.value : scores.value.slice(0, missing);
  const points = known.map((score, target) => [toPercent(target), 100 - winPercent(score!)] as const);
  const [from, to] = [0, isComplete ? 100 : (points.at(-1)?.[0] ?? 0)];
  const edge = [[from, points[0]?.[1] ?? 50], ...points, [to, points.at(-1)?.[1] ?? 50]] as const;
  const line = edge.map(([x, y]) => `${x!.toFixed(2)},${y!.toFixed(2)}`).join('L');
  return (
    <>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {points.length > 1 && <path class="black-share" d={`M${from},0L${line}L${to},0Z`} />}
        {points.length > 1 && <path class="white-share" d={`M${from},100L${line}L${to},100Z`} />}
        <line x1="0" y1="50" x2="100" y2="50" />
      </svg>
      {moves.value.map((move) => {
        const score = move && scores.value[move.ply];
        if (!score || !NOTABLE.includes(move.label)) return null;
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
        <b>{score ? formatScore(score) : '…'}</b>
        {move ? formatMove(target, move.san) : 'Start'}
        {label && <LabelIcon label={label} />}
        {label && LABEL_NAMES[label]}
      </span>
    </>
  );
}
