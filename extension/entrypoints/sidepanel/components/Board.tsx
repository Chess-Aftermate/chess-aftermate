import { useSignalEffect } from '@preact/signals';
import type { Score } from '@ogr/core';
import { Chessboard } from 'cm-chessboard/src/Chessboard.js';
import { Arrows } from 'cm-chessboard/src/extensions/arrows/Arrows.js';
import { Markers } from 'cm-chessboard/src/extensions/markers/Markers.js';
import { useEffect, useRef } from 'preact/hooks';
import { formatMove, formatScore } from '../../../lib/format.ts';
import { bottom, currentMove, game, goTo, lastPly, ply, positions, scores } from '../state/store.ts';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

const ANIMATION_MS = 150;
const BEST_ARROW = { class: 'arrow-best' };
const PLAYED_ARROW = { class: 'arrow-played' };
const LAST_MOVE = { class: 'marker-last', slice: 'markerSquare' };
/** The eval bar is full at this many centipawns (FR-6.2). */
const BAR_LIMIT_CP = 1000;

export function Board() {
  const host = useRef<HTMLDivElement>(null);
  const board = useRef<Chessboard | null>(null);

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    board.current = new Chessboard(host.current!, {
      position: positions.peek()[ply.peek()]?.fen,
      orientation: bottom.peek(),
      assetsUrl: chrome.runtime.getURL('board/'),
      style: { cssClass: 'review', animationDuration: reduced ? 0 : ANIMATION_MS },
      extensions: [{ class: Markers, props: { autoMarkers: null } }, { class: Arrows }],
    });
    return () => board.current?.destroy();
  }, []);

  useSignalEffect(() => void board.current?.setOrientation(bottom.value));
  useSignalEffect(() => {
    const position = positions.value[ply.value];
    if (position) void board.current?.setPosition(position.fen, true);
  });
  useSignalEffect(() => {
    const view = board.current;
    const uci = game.value?.movesUci[ply.value - 1];
    const bestUci = currentMove.value?.bestUci;
    if (!view) return;
    view.removeMarkers();
    view.removeArrows();
    if (!uci) return;
    view.addMarker(LAST_MOVE, uci.slice(0, 2));
    view.addMarker(LAST_MOVE, uci.slice(2, 4));
    if (!bestUci) return;
    if (bestUci !== uci) view.addArrow(PLAYED_ARROW, uci.slice(0, 2), uci.slice(2, 4));
    view.addArrow(BEST_ARROW, bestUci.slice(0, 2), bestUci.slice(2, 4));
  });

  const position = positions.value[ply.value];
  const turn = position?.turn === 'b' ? 'Black' : 'White';
  const after = position?.san ? `, after ${formatMove(position.ply, position.san)}` : '';
  return (
    <div class="board-view" role="img" aria-label={`${turn} to move${after}`}>
      <div ref={host} aria-hidden="true" />
      <MoveBadge />
    </div>
  );
}

/** The label icon on the corner of the square the piece moved to. */
function MoveBadge() {
  const move = currentMove.value;
  if (!move) return null;
  const file = move.uci.charCodeAt(2) - 'a'.charCodeAt(0);
  const rank = Number(move.uci[3]) - 1;
  const [column, row] = bottom.value === 'w' ? [file, 7 - rank] : [7 - file, rank];
  return (
    <span class="badge" style={{ left: `${(column + 1) * 12.5}%`, top: `${row * 12.5}%` }}>
      <LabelIcon label={move.label} />
    </span>
  );
}

function whiteShare(score: Score): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + (Math.max(-BAR_LIMIT_CP, Math.min(BAR_LIMIT_CP, score.cp)) / BAR_LIMIT_CP) * 50;
}

export function EvalBar() {
  const isEnd = ply.value === lastPly.value && 'mate' in (scores.value[ply.value] ?? {});
  const score = scores.value[ply.value];
  const text = !score ? '...' : isEnd ? game.value!.result : formatScore(score);
  return (
    <div class={`eval-bar ${bottom.value === 'b' ? 'flipped' : ''}`} role="img" aria-label={`Evaluation ${text}`}>
      <div class="eval-white" style={{ height: `${score ? whiteShare(score) : 50}%` }} />
      <span class="eval-text">{text}</span>
    </div>
  );
}

export function Steps() {
  const at = ply.value;
  const end = lastPly.value;
  const step = (name: string, icon: string, target: number, disabled: boolean) => (
    <button type="button" aria-label={name} title={name} disabled={disabled} onClick={() => goTo(target)}>
      {icon}
    </button>
  );
  return (
    <div class="steps">
      {step('First position', '⏮', 0, at === 0)}
      {step('Previous move', '◀', at - 1, at === 0)}
      {step('Next move', '▶', at + 1, at === end)}
      {step('Last position', '⏭', end, at === end)}
      <button type="button" onClick={() => (bottom.value = bottom.value === 'w' ? 'b' : 'w')}>
        Flip board
      </button>
      <span class="visually-hidden" role="status">
        {currentMove.value ? `${currentMove.value.san}, ${LABEL_NAMES[currentMove.value.label]}` : ''}
      </span>
    </div>
  );
}
