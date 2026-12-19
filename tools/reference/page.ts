import { Chessboard } from 'cm-chessboard/src/Chessboard.js';
import { Markers } from 'cm-chessboard/src/extensions/markers/Markers.js';
import { positionsFromUci } from '../../packages/core/src/positions.ts';
import { MARKS, type Mark } from './compare.ts';
import games from './games.json';

type Marks = Record<string, { done: boolean; plies: Record<string, Mark> }>;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const marks = (await (await fetch('/marks')).json()) as Marks;
const board = new Chessboard($('board'), {
  assetsUrl: '/',
  style: { animationDuration: 120 },
  extensions: [{ class: Markers, props: { autoMarkers: null } }],
});

let index = Math.max(0, games.findIndex(({ id }) => !marks[id]?.done));
let positions = positionsFromUci([]);
let ply = 0;

const current = (): Marks[string] => (marks[games[index]!.id] ??= { done: false, plies: {} });

async function save(): Promise<void> {
  const options = { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(marks) };
  const saved = await fetch('/marks', options).then((response) => response.ok, () => false);
  $('status').textContent = saved ? 'Saved' : 'Not saved. Is the program in the terminal still running?';
}

function button(text: string, act: () => void): HTMLButtonElement {
  const made = document.createElement('button');
  made.type = 'button';
  made.textContent = text;
  made.onclick = () => {
    act();
    made.blur(); // so the keyboard goes back to stepping
  };
  return made;
}

function draw(): void {
  $('games').replaceChildren(
    ...games.map(({ id }, i) => {
      const tab = button(`${i + 1}${marks[id]?.done ? ' ✓' : ''}`, () => open(i));
      tab.setAttribute('aria-pressed', String(i === index));
      return tab;
    }),
  );
  $('moves').replaceChildren(
    ...positions.slice(1).map((position) => {
      const number = position.ply % 2 ? `${(position.ply + 1) / 2}. ` : '';
      const row = button(number + position.move!.san, () => go(position.ply));
      const mark = current().plies[position.ply];
      if (mark) row.append(Object.assign(document.createElement('small'), { textContent: mark }));
      if (position.ply === ply) row.setAttribute('aria-current', 'true');
      return row;
    }),
  );
  $('moves').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  $('marks').replaceChildren(
    ...MARKS.map((mark, i) => {
      const choice = button(`${i + 1} ${mark}`, () => setMark(mark));
      choice.setAttribute('aria-pressed', String(current().plies[ply] === mark));
      return choice;
    }),
    button('0 clear', () => setMark(null)),
  );
  $<HTMLInputElement>('done').checked = current().done;
  const move = positions[ply]!.move;
  void board.setPosition(positions[ply]!.fen, true);
  board.removeMarkers();
  for (const square of move ? [move.from, move.to] : []) board.addMarker({ class: 'marker-square', slice: 'markerSquare' }, square);
}

function go(target: number): void {
  ply = Math.min(positions.length - 1, Math.max(0, target));
  draw();
}

function open(next: number): void {
  index = next;
  positions = positionsFromUci(games[index]!.moves.split(' '));
  go(0);
}

function setMark(mark: Mark | null): void {
  if (!ply) return;
  if (mark) current().plies[ply] = mark;
  else delete current().plies[ply];
  draw();
  void save();
}

$('done').onchange = () => {
  current().done = $<HTMLInputElement>('done').checked;
  draw();
  void save();
};

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const mark = MARKS[Number(event.key) - 1];
  if (event.key === 'ArrowLeft') go(ply - 1);
  else if (event.key === 'ArrowRight') go(ply + 1);
  else if (event.key === '0' || event.key === 'Backspace') setMark(null);
  else if (mark) setMark(mark);
  else return;
  event.preventDefault();
});

open(index);
