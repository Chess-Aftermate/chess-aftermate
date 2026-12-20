import { winPercent, type GameRecord, type MoveLabel, type ReviewSummary, type Score, type Side } from '@aftermate/core';
import { formatResult, formatTimeControl } from './format.ts';
import { placePieces, squareOf, turned } from './pieces.ts';

/** A game on one picture: a position, who played how well, and how it went. Drawn here, so nothing leaves the computer. */
export interface Card {
  game: GameRecord;
  summary: ReviewSummary;
  scores: readonly Score[];
  story: string;
  opening: string;
  fen: string;
  /** The move that led to the position, as UCI. */
  last: string | null;
  label: MoveLabel | null;
  isFlipped: boolean;
  hasNames: boolean;
  pieceUrl: (kind: string) => string;
  /** The value of one of the panel's colours, such as `--bg`. */
  colour: (name: string) => string;
  /** Outline and name of each label's sign, on a 24 by 24 grid. */
  signs: Record<MoveLabel, { path: string; isSolid: boolean; name: string }>;
  /** The logo as an SVG, with its dark letters in the given colour. */
  logo: (colour: string) => string;
}

export const CARD_SIZE = { width: 1200, height: 630 } as const;
const PAD = 45;
const BOARD = CARD_SIZE.height - 2 * PAD;
const LEFT = PAD + BOARD + 48;
const RIGHT = CARD_SIZE.width - PAD;
const COUNTED: readonly MoveLabel[] = ['brilliant', 'great', 'best', 'mistake', 'miss', 'blunder'];
const FONT = 'system-ui, sans-serif';
const LOGO_HEIGHT = 34;

type Pen = CanvasRenderingContext2D;

const loadImage = async (url: string): Promise<HTMLImageElement> => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};

interface TextStyle {
  size: number;
  weight?: number;
  colour: string;
  align?: CanvasTextAlign;
  maxWidth?: number;
}

function write(pen: Pen, text: string, x: number, y: number, { size, weight = 400, colour, align = 'left', maxWidth = Infinity }: TextStyle): void {
  pen.font = `${weight} ${size}px ${FONT}`;
  pen.fillStyle = colour;
  pen.textAlign = align;
  let shown = text;
  while (shown.length > 1 && pen.measureText(shown).width > maxWidth) shown = `${shown.replace(/…$/, '').slice(0, -1)}…`;
  pen.fillText(shown, x, y);
}

/** Breaks a text into lines of at most `width`. */
function wrap(pen: Pen, text: string, width: number, size: number): string[] {
  pen.font = `400 ${size}px ${FONT}`;
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (pen.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

function drawSign(pen: Pen, { signs, colour }: Card, label: MoveLabel, x: number, y: number, size: number): void {
  const { path, isSolid } = signs[label];
  pen.save();
  pen.translate(x, y);
  pen.scale(size / 24, size / 24);
  pen.beginPath();
  pen.roundRect(0, 0, 24, 24, 7.5);
  pen.fillStyle = colour(`--${label}`);
  pen.fill();
  // The same soft light from above as on the signs in the panel.
  const light = pen.createLinearGradient(0, 0, 0, 24);
  light.addColorStop(0, '#ffffff33');
  light.addColorStop(0.45, '#ffffff00');
  pen.fillStyle = light;
  pen.fill();
  pen.lineWidth = isSolid ? 1.4 : 2.4;
  pen.lineCap = pen.lineJoin = 'round';
  pen.strokeStyle = pen.fillStyle = '#fff';
  if (isSolid) pen.fill(new Path2D(path));
  pen.stroke(new Path2D(path));
  pen.restore();
}

async function drawBoard(pen: Pen, card: Card): Promise<void> {
  const { fen, last, label, isFlipped, pieceUrl, colour } = card;
  const square = BOARD / 8;
  const placeOf = (at: number): [number, number] => {
    const drawn = turned(at, isFlipped);
    return [PAD + (drawn % 8) * square, PAD + Math.floor(drawn / 8) * square];
  };
  pen.save();
  pen.beginPath();
  pen.roundRect(PAD, PAD, BOARD, BOARD, 8);
  pen.clip();
  for (let i = 0; i < 64; i++) {
    pen.fillStyle = colour((Math.floor(i / 8) + i) % 2 ? '--square-dark' : '--square-light');
    pen.fillRect(PAD + (i % 8) * square, PAD + Math.floor(i / 8) * square, square, square);
  }
  if (last) {
    pen.globalAlpha = 0.5;
    pen.fillStyle = label ? colour(`--${label}`) : '#e3b340';
    for (const name of [last.slice(0, 2), last.slice(2, 4)]) pen.fillRect(...placeOf(squareOf(name)), square, square);
    pen.globalAlpha = 1;
  }
  const pieces = placePieces([], fen);
  const images = await Promise.all(pieces.map(({ kind }) => loadImage(pieceUrl(kind))));
  pieces.forEach((piece, i) => pen.drawImage(images[i]!, ...placeOf(piece.square), square, square));
  pen.restore();
  if (last && label) {
    const [x, y] = placeOf(squareOf(last.slice(2, 4)));
    const size = 34;
    drawSign(pen, card, label, Math.min(PAD + BOARD - size + 8, x + square - size / 2), Math.max(PAD - 8, y - size / 2), size);
  }
}

function drawPlayers(pen: Pen, { game, summary, hasNames, colour }: Card): void {
  const middle = (LEFT + RIGHT) / 2;
  const width = (RIGHT - LEFT) / 2 - 60;
  const draw = (side: Side, x: number, align: CanvasTextAlign): void => {
    const { name, rating } = side === 'w' ? game.white : game.black;
    const shown = hasNames ? name : side === 'w' ? 'White' : 'Black';
    write(pen, shown, x, 78, { size: 24, weight: 600, colour: colour('--text'), align, maxWidth: width });
    write(pen, summary.accuracy[side]?.toFixed(1) ?? '–', x, 148, { size: 68, weight: 700, colour: colour('--text'), align });
    write(pen, hasNames && rating ? `accuracy · rating ${rating}` : 'accuracy', x, 176, { size: 19, colour: colour('--muted'), align });
  };
  draw('w', LEFT, 'left');
  draw('b', RIGHT, 'right');
  write(pen, formatResult(game.result), middle, 78, { size: 26, weight: 700, colour: colour('--text'), align: 'center' });
  if (game.timeControl) write(pen, formatTimeControl(game.timeControl), middle, 106, { size: 19, colour: colour('--muted'), align: 'center' });
}

function drawCounts(pen: Pen, card: Card, top: number): void {
  const { summary, signs, colour } = card;
  const width = (RIGHT - LEFT - 32) / 2;
  COUNTED.forEach((label, i) => {
    const x = LEFT + (i % 2) * (width + 32);
    const y = top + Math.floor(i / 2) * 34;
    drawSign(pen, card, label, x, y - 18, 22);
    write(pen, signs[label].name, x + 32, y, { size: 20, colour: colour('--text') });
    write(pen, `${summary.counts.w[label]} – ${summary.counts.b[label]}`, x + width, y, { size: 20, weight: 600, colour: colour('--text'), align: 'right' });
  });
}

function drawGraph(pen: Pen, { scores, colour }: Card, top: number, height: number): void {
  const width = RIGHT - LEFT;
  const y = (score: Score): number => top + height * (1 - winPercent(score) / 100);
  pen.save();
  pen.beginPath();
  pen.roundRect(LEFT, top, width, height, 8);
  pen.clip();
  pen.fillStyle = colour('--side-black');
  pen.fillRect(LEFT, top, width, height);
  pen.fillStyle = colour('--side-white');
  pen.beginPath();
  pen.moveTo(LEFT, top + height);
  scores.forEach((score, i) => pen.lineTo(LEFT + (i / Math.max(1, scores.length - 1)) * width, y(score)));
  pen.lineTo(RIGHT, top + height);
  pen.fill();
  pen.restore();
  pen.strokeStyle = colour('--line');
  pen.lineWidth = 1.5;
  pen.beginPath();
  pen.roundRect(LEFT, top, width, height, 8);
  pen.stroke();
}

export async function drawCard(canvas: HTMLCanvasElement, card: Card): Promise<void> {
  const { colour, story, opening } = card;
  const pen = canvas.getContext('2d')!;
  canvas.width = CARD_SIZE.width;
  canvas.height = CARD_SIZE.height;
  pen.fillStyle = colour('--bg');
  pen.fillRect(0, 0, CARD_SIZE.width, CARD_SIZE.height);
  drawPlayers(pen, card);
  wrap(pen, story, RIGHT - LEFT, 22)
    .slice(0, 4)
    .forEach((line, i) => write(pen, line, LEFT, 222 + i * 31, { size: 22, colour: colour('--text') }));
  drawCounts(pen, card, 362);
  drawGraph(pen, card, 456, 92);
  write(pen, opening, LEFT, CARD_SIZE.height - PAD - 2, { size: 18, colour: colour('--muted'), maxWidth: 330 });
  const logo = await loadImage(`data:image/svg+xml,${encodeURIComponent(card.logo(colour('--text')))}`);
  const width = (logo.naturalWidth / logo.naturalHeight) * LOGO_HEIGHT;
  pen.drawImage(logo, RIGHT - width, CARD_SIZE.height - PAD - LOGO_HEIGHT + 4, width, LOGO_HEIGHT);
  await drawBoard(pen, card);
}
