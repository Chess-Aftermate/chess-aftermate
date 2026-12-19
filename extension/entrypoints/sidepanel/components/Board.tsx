import { useSignalEffect } from '@preact/signals';
import type { Score } from '@ogr/core';
import { Chessboard } from 'cm-chessboard/src/Chessboard.js';
import { Arrows } from 'cm-chessboard/src/extensions/arrows/Arrows.js';
import { Markers } from 'cm-chessboard/src/extensions/markers/Markers.js';
import { useEffect, useRef } from 'preact/hooks';
import { formatScore } from '../../../lib/format.ts';
import { settings } from '../../../lib/settings.ts';
import { bottom, currentMove, game, lastPly, line, ply, scores, step, view } from '../state/store.ts';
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
      position: view.peek()?.fen,
      orientation: bottom.peek(),
      assetsUrl: chrome.runtime.getURL('board/'),
      style: { cssClass: 'review', animationDuration: reduced ? 0 : ANIMATION_MS },
      extensions: [{ class: Markers, props: { autoMarkers: null } }, { class: Arrows }],
    });
    return () => board.current?.destroy();
  }, []);

  useSignalEffect(() => void board.current?.setOrientation(bottom.value));
  useSignalEffect(() => {
    if (view.value) void board.current?.setPosition(view.value.fen, true);
  });
  useSignalEffect(() => {
    const shown = board.current;
    const uci = view.value?.lastUci;
    const bestUci = view.value?.review?.bestUci;
    const { bestArrow } = settings.value;
    if (!shown) return;
    shown.removeMarkers();
    shown.removeArrows();
    if (!uci) return;
    shown.addMarker(LAST_MOVE, uci.slice(0, 2));
    shown.addMarker(LAST_MOVE, uci.slice(2, 4));
    if (!bestUci || !bestArrow) return;
    if (bestUci !== uci) shown.addArrow(PLAYED_ARROW, uci.slice(0, 2), uci.slice(2, 4));
    shown.addArrow(BEST_ARROW, bestUci.slice(0, 2), bestUci.slice(2, 4));
  });

  const turn = view.value?.fen.split(' ')[1] === 'b' ? 'Black' : 'White';
  const after = view.value?.after ? `, after ${view.value.after}` : '';
  return (
    <div class={`board-view board-${settings.value.board}`} role="img" aria-label={`${turn} to move${after}`}>
      <div ref={host} aria-hidden="true" />
      <MoveBadge />
    </div>
  );
}

/** The label icon on the corner of the square the piece moved to. */
function MoveBadge() {
  const move = view.value?.review;
  if (!move || !settings.value.labelOnBoard) return null;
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
  // The engine's line keeps the value of the position it starts from.
  const at = line.value ? line.value.ply - 1 : ply.value;
  const score = scores.value[at];
  const isEnd = at === lastPly.value && 'mate' in (score ?? {});
  const text = !score ? '...' : isEnd ? game.value!.result : formatScore(score);
  return (
    <div class={`eval-bar ${bottom.value === 'b' ? 'flipped' : ''}`} role="img" aria-label={`Evaluation ${text}`}>
      <div class="eval-white" style={{ height: `${score ? whiteShare(score) : 50}%` }} />
      <span class="eval-text">{text}</span>
    </div>
  );
}

export function Steps() {
  const at = line.value?.at ?? ply.value;
  const end = line.value?.moves.length ?? lastPly.value;
  const button = (name: string, icon: string, by: number, disabled: boolean) => (
    <button type="button" aria-label={name} title={name} disabled={disabled} onClick={() => step(by)}>
      {icon}
    </button>
  );
  return (
    <div class="steps">
      {button('First position', '⏮', -at, at === 0)}
      {button('Previous move', '◀', -1, at === 0)}
      {button('Next move', '▶', 1, at === end)}
      {button('Last position', '⏭', end - at, at === end)}
      <button type="button" onClick={() => (bottom.value = bottom.value === 'w' ? 'b' : 'w')}>
        Flip board
      </button>
      <span class="visually-hidden" role="status">
        {currentMove.value ? `${currentMove.value.san}, ${LABEL_NAMES[currentMove.value.label]}` : ''}
      </span>
    </div>
  );
}
