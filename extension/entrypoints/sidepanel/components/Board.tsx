import { PIECE_NAME, SIDE_NAME, type PieceType } from '@aftermate/core';
import { useComputed, useSignal, useSignalEffect, type Signal } from '@preact/signals';
import { Chess, type Move, type Square } from 'chess.js';
import { useEffect, useRef } from 'preact/hooks';
import { countMoved, nameOf, placePieces, squareOf, turned, type Placed } from '../../../lib/pieces.ts';
import { settings } from '../../../lib/settings.ts';
import { playMove, takesMoves } from '../state/practice.ts';
import { bottom, mayBePlaying, NOTABLE, view, type Arrow } from '../state/store.ts';
import { LabelIcon } from './LabelIcon.tsx';

/** One move slides at most two pieces. A jump through the game sets them all down at once. */
const MOST_SLIDING = 2;
/** A press becomes a drag once the pointer has travelled this far. */
const DRAG_START_PX = 4;
const PROMOTIONS: readonly PieceType[] = ['q', 'n', 'r', 'b'];
/** Where the arrow keys go from a square, on the board as it is drawn. */
const STEPS: Record<string, readonly [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

interface Held {
  square: number;
  pointer: number;
  x: number;
  y: number;
  element: HTMLElement;
  wasPicked: boolean;
  isDragged: boolean;
}

const column = (square: number): number => square % 8;
const row = (square: number): number => Math.floor(square / 8);
const onBoard = (n: number): number => Math.min(7, Math.max(0, n));
/** Where a piece is drawn. It is moved with a transform, so that the browser can slide it without laying out the page. */
const placeAt = (square: number, flipped: boolean): string => {
  const at = turned(square, flipped);
  return `translate(${column(at) * 100}%, ${row(at) * 100}%)`;
};
export const pieceUrl = (kind: string): string => `${import.meta.env.BASE_URL}pieces/${settings.value.pieces}/${kind}.svg`;

/**
 * The board. Pieces can be dragged, or clicked and then their square; every legal move is taken.
 * Reached with Tab, it takes the arrow keys and Enter instead.
 */
export function Board() {
  const host = useRef<HTMLDivElement>(null);
  const held = useRef<Held | null>(null);
  const picked = useSignal<number | null>(null);
  const over = useSignal<number | null>(null);
  /** The square the keyboard is on. Null after a click on the board: then the arrow keys still step through the game. */
  const cursor = useSignal<number | null>(null);
  const promoting = useSignal<{ moves: Move[]; hasKeys: boolean } | null>(null);
  const refused = useSignal(false);
  // The view also changes when the engine finds out more. That must not take a piece out of somebody's hand.
  const position = useComputed(() => view.value?.fen);
  const legal = useComputed((): Move[] => {
    const { value: square } = picked;
    return square === null || !position.value ? [] : new Chess(position.value).moves({ square: nameOf(square) as Square, verbose: true });
  });
  // Another position ends whatever was being done in the last one.
  useSignalEffect(() => {
    void position.value;
    held.current?.element.classList.remove('dragged');
    held.current = null;
    picked.value = over.value = promoting.value = null;
    refused.value = false;
  });

  if (!view.value) return null;
  const { fen, last, label, arrows, mark, after } = view.value;
  const isFlipped = bottom.value === 'b';
  const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';

  const squareAt = ({ clientX, clientY }: PointerEvent): number | null => {
    const { left, top, width } = host.current!.getBoundingClientRect();
    const [x, y] = [Math.floor(((clientX - left) / width) * 8), Math.floor(((clientY - top) / width) * 8)];
    return x >= 0 && x < 8 && y >= 0 && y < 8 ? turned(y * 8 + x, isFlipped) : null;
  };
  const moveTo = (square: number | null): boolean => {
    const options = legal.value.filter((move) => square !== null && move.to === nameOf(square));
    if (!options[0]) return false;
    picked.value = null;
    if (options[0].promotion) promoting.value = { moves: options, hasKeys: cursor.value !== null };
    else playMove(options[0].lan);
    return true;
  };
  /** Picks up the piece on a square, if it is that side's turn and moves are taken now. */
  const pick = (square: number): HTMLElement | null => {
    const element = host.current!.querySelector<HTMLElement>(`[data-square="${nameOf(square)}"]`);
    const isTurn = element?.dataset.kind?.startsWith(turn) ?? false;
    refused.value = isTurn && mayBePlaying.value;
    picked.value = isTurn && takesMoves.value ? square : null;
    return picked.value === null ? null : element;
  };

  const press = (event: PointerEvent): void => {
    cursor.value = null;
    if (event.button !== 0 || promoting.value) return;
    const square = squareAt(event);
    if (square === null || moveTo(square)) return;
    const wasPicked = picked.value === square;
    const element = pick(square);
    if (!element) return;
    host.current!.setPointerCapture(event.pointerId);
    const { pointerId: pointer, clientX: x, clientY: y } = event;
    held.current = { square, pointer, x, y, element, wasPicked, isDragged: false };
  };
  const drag = (event: PointerEvent): void => {
    const piece = held.current;
    if (!piece || event.pointerId !== piece.pointer) return;
    if (!piece.isDragged && Math.hypot(event.clientX - piece.x, event.clientY - piece.y) < DRAG_START_PX) return;
    const { left, top, width } = host.current!.getBoundingClientRect();
    piece.isDragged = true;
    piece.element.classList.add('dragged');
    piece.element.style.transform = `translate(${event.clientX - left - width / 16}px, ${event.clientY - top - width / 16}px)`;
    over.value = squareAt(event);
  };
  const release = (event: PointerEvent): void => {
    const piece = held.current;
    if (!piece || event.pointerId !== piece.pointer) return;
    const target = event.type === 'pointerup' ? squareAt(event) : null;
    held.current = null;
    over.value = null;
    if (!piece.isDragged) {
      if (piece.wasPicked) picked.value = null;
      return;
    }
    // It slides home from under the pointer, unless the move below sends it on.
    piece.element.classList.remove('dragged');
    piece.element.style.transform = placeAt(piece.square, isFlipped);
    if (!moveTo(target)) picked.value = null;
  };
  const steer = (event: KeyboardEvent): void => {
    if (cursor.value === null) return;
    const step = STEPS[event.key];
    const isChoice = event.key === 'Enter' || event.key === ' ';
    if (step) {
      const at = turned(cursor.value, isFlipped);
      cursor.value = turned(onBoard(row(at) + step[1]) * 8 + onBoard(column(at) + step[0]), isFlipped);
    } else if (picked.value !== null && (event.key === 'Escape' || (isChoice && picked.value === cursor.value))) picked.value = null;
    else if (isChoice) void (moveTo(cursor.value) || pick(cursor.value));
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const said = (square: number): string => {
    const piece = new Chess(fen).get(nameOf(square) as Square);
    const state = square === picked.value ? ', picked up' : legal.value.some(({ to }) => to === nameOf(square)) ? ', can go here' : '';
    return `${nameOf(square)}, ${piece ? `${SIDE_NAME[piece.color]} ${PIECE_NAME[piece.type]}` : 'empty'}${state}`;
  };

  return (
    <div
      ref={host}
      class={`board board-${settings.value.board} ${takesMoves.value ? 'playable' : ''}`}
      role="application"
      aria-roledescription="chessboard"
      aria-label={`${SIDE_NAME[turn]} to move${after && `, after ${after}`}`}
      tabIndex={0}
      onFocus={({ currentTarget }) => {
        if (currentTarget.matches(':focus-visible')) cursor.value = squareOf(mark ?? last?.slice(2, 4) ?? 'e2');
      }}
      onBlur={() => (cursor.value = null)}
      onKeyDown={steer}
      onPointerDown={press}
      onPointerMove={drag}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <Squares last={last} label={label && NOTABLE.includes(label) ? label : null} mark={mark} isFlipped={isFlipped} />
      <Targets legal={legal} picked={picked} over={over} isFlipped={isFlipped} />
      <Pieces fen={fen} isFlipped={isFlipped} />
      <Arrows arrows={arrows} isFlipped={isFlipped} />
      {label && last && settings.value.labelOnBoard && <Badge square={turned(squareOf(last.slice(2, 4)), isFlipped)} label={label} />}
      {cursor.value !== null && <i class="steered" style={{ transform: placeAt(cursor.value, isFlipped) }} />}
      <span class="visually-hidden" role="status">
        {cursor.value !== null && said(cursor.value)}
      </span>
      {promoting.value && (
        <Promotion
          {...promoting.value}
          isFlipped={isFlipped}
          onPick={(move) => {
            if (promoting.value?.hasKeys) host.current!.focus();
            promoting.value = null;
            if (move) playMove(move.lan);
          }}
        />
      )}
      {refused.value && mayBePlaying.value && (
        <p class="board-note" role="status">
          Trying moves is off while you may be playing.
        </p>
      )}
    </div>
  );
}

interface SquaresProps {
  last: string | null;
  label: Parameters<typeof LabelIcon>[0]['label'] | null;
  mark: string | null;
  isFlipped: boolean;
}

/** The squares of the last move and the coordinates. The chequered pattern itself is a background. */
function Squares({ last, label, mark, isFlipped }: SquaresProps) {
  const place = (name: string): { x: number; y: number } => {
    const at = turned(squareOf(name), isFlipped);
    return { x: column(at), y: row(at) };
  };
  const edge = Array.from({ length: 8 }, (_, i) => i);
  return (
    <svg class="squares" viewBox="0 0 8 8" aria-hidden="true">
      {last && [last.slice(0, 2), last.slice(2, 4)].map((name) => <rect key={name} class={`last ${label ?? ''}`} {...place(name)} width="1" height="1" />)}
      {mark && <rect class="mark" {...place(mark)} width="1" height="1" />}
      {edge.map((i) => (
        <text key={`rank ${i}`} class={i % 2 ? 'on-dark' : 'on-light'} x="0.05" y={i + 0.26}>
          {isFlipped ? i + 1 : 8 - i}
        </text>
      ))}
      {edge.map((i) => (
        <text key={`file ${i}`} class={i % 2 ? 'on-light' : 'on-dark'} x={i + 0.95} y="7.93" text-anchor="end">
          {'abcdefgh'[isFlipped ? 7 - i : i]}
        </text>
      ))}
    </svg>
  );
}

interface TargetsProps {
  legal: Signal<Move[]>;
  picked: Signal<number | null>;
  over: Signal<number | null>;
  isFlipped: boolean;
}

/** The picked piece and where it can go: a dot on a free square, a ring around a piece it can take. */
function Targets({ legal, picked, over, isFlipped }: TargetsProps) {
  if (picked.value === null) return null;
  const from = turned(picked.value, isFlipped);
  return (
    <svg class="squares" viewBox="0 0 8 8" aria-hidden="true">
      <rect class="picked" x={column(from)} y={row(from)} width="1" height="1" />
      {legal.value.map(({ to, captured, promotion }) => {
        if (promotion && promotion !== 'q') return null;
        const at = turned(squareOf(to), isFlipped);
        const [x, y] = [column(at), row(at)];
        return (
          <g key={to}>
            {over.value === squareOf(to) && <rect class="over" x={x} y={y} width="1" height="1" />}
            <circle class={captured ? 'capture' : 'target'} cx={x + 0.5} cy={y + 0.5} r={captured ? 0.43 : 0.15} />
          </g>
        );
      })}
    </svg>
  );
}

function Pieces({ fen, isFlipped }: { fen: string; isFlipped: boolean }) {
  const shown = useRef<{ fen: string; isFlipped: boolean; pieces: Placed[]; isStill: boolean } | null>(null);
  const before = shown.current;
  if (before?.fen !== fen || before.isFlipped !== isFlipped) {
    const pieces = before?.fen === fen ? before.pieces : placePieces(before?.pieces ?? [], fen);
    const isStill = before?.isFlipped !== isFlipped || countMoved(before.pieces, pieces) > MOST_SLIDING;
    shown.current = { fen, isFlipped, pieces, isStill };
  }
  const { pieces, isStill } = shown.current!;
  return (
    <div class={isStill ? 'pieces still' : 'pieces'}>
      {pieces.map(({ id, kind, square, gone }) => (
        <img
          key={id}
          class={gone ? 'piece gone' : 'piece'}
          data-kind={kind}
          data-square={gone ? undefined : nameOf(square)}
          src={pieceUrl(kind)}
          style={{ transform: placeAt(square, isFlipped) }}
          alt=""
          draggable={false}
        />
      ))}
    </div>
  );
}

const ARROW = { start: 0.3, width: 0.17, headLength: 0.42, headWidth: 0.46, end: 0.06 } as const;

/** The outline of an arrow between the centres of two squares, as drawn. */
function arrowOutline(from: number, to: number): string {
  const [x, y] = [column(from) + 0.5, row(from) + 0.5];
  const [dx, dy] = [column(to) + 0.5 - x, row(to) + 0.5 - y];
  const length = Math.hypot(dx, dy);
  const point = (along: number, across: number): string =>
    [x + (dx * along - dy * across) / length, y + (dy * along + dx * across) / length].map((n) => n.toFixed(3)).join(' ');
  const tip = length - ARROW.end;
  const neck = tip - ARROW.headLength;
  const [half, wing] = [ARROW.width / 2, ARROW.headWidth / 2];
  const points = [[ARROW.start, half], [neck, half], [neck, wing], [tip, 0], [neck, -wing], [neck, -half], [ARROW.start, -half]] as const;
  return `M${points.map(([along, across]) => point(along, across)).join('L')}Z`;
}

function Arrows({ arrows, isFlipped }: { arrows: readonly Arrow[]; isFlipped: boolean }) {
  if (!arrows.length) return null;
  const at = (name: string): number => turned(squareOf(name), isFlipped);
  return (
    <svg class="arrows" viewBox="0 0 8 8" aria-hidden="true">
      {arrows.map(({ kind, from, to }) => (
        <path key={kind} class={`arrow-${kind}`} d={arrowOutline(at(from), at(to))} />
      ))}
    </svg>
  );
}

/** The label on the corner of the square that the piece moved to, kept inside the board. */
function Badge({ square, label }: { square: number; label: Parameters<typeof LabelIcon>[0]['label'] }) {
  const style = { left: `${Math.min(95.6, (column(square) + 1) * 12.5 - 1)}%`, top: `${Math.max(4.4, row(square) * 12.5 + 1)}%` };
  return (
    <span class="badge" style={style} key={square}>
      <LabelIcon label={label} />
    </span>
  );
}

interface PromotionProps {
  moves: Move[];
  hasKeys: boolean;
  isFlipped: boolean;
  onPick: (move: Move | null) => void;
}

function Promotion({ moves, hasKeys, isFlipped, onPick }: PromotionProps) {
  const options = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (hasKeys) options.current!.querySelector('button')!.focus();
  }, []);
  const [{ to, color }] = moves as [Move];
  const at = turned(squareOf(to), isFlipped);
  const side = row(at) === 0 ? { top: 0 } : { bottom: 0, flexDirection: 'column-reverse' as const };
  return (
    <div
      class="promotion"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => onPick(null)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') onPick(null);
      }}
    >
      <div ref={options} style={{ left: `${column(at) * 12.5}%`, ...side }}>
        {PROMOTIONS.map((type) => (
          <button
            key={type}
            type="button"
            aria-label={`Promote to a ${PIECE_NAME[type]}`}
            onClick={(event) => {
              event.stopPropagation();
              onPick(moves.find((move) => move.promotion === type) ?? null);
            }}
          >
            <img src={pieceUrl(color + type.toUpperCase())} alt="" />
          </button>
        ))}
      </div>
    </div>
  );
}
