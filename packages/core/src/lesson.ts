import { CLASSIFY_CONFIG } from './classify.ts';
import { parseTimeControl, timeSpent } from './clock.ts';
import { firstSentence, formatMove } from './notation.ts';
import type { BookResult } from './openings.ts';
import type { Explanation, GameRecord, MoveReview, Side } from './types.ts';

const LESSON_CONFIG = {
  /** A move that gives up less teaches little. */
  minLoss: CLASSIFY_CONFIG.loss.good,
  /** What a move must give up to say something about how the clock was used. */
  minClockLoss: CLASSIFY_CONFIG.loss.inaccuracy,
  /** The clock is the lesson when at least this many moves, with this share of all that was lost, have it in common. */
  clock: { minMoves: 2, minShare: 0.5 },
  /** Seconds for a hasty move: a share of the starting time, within limits. It also needs this share still on the clock. */
  haste: { share: 1 / 200, min: 1.5, max: 5, timeLeft: 0.25 },
  /** Time trouble begins at this share of the starting time. */
  trouble: 0.1,
  /** Without a weak move, the costliest one is still named from here on. */
  minRefine: CLASSIFY_CONFIG.loss.excellent,
} as const;

/** The one thing from a game that would have helped a player most (FR-6.11). */
export interface Lesson {
  theme: LessonTheme;
  title: string;
  /** What to do from now on. */
  habit: string;
  /** What happened in this game, or nothing after a perfect one. */
  fact: string;
  /** The moves it is about, in order. */
  plies: number[];
}

export type LessonTheme = keyof typeof THEMES | 'haste' | 'trouble' | 'refine' | 'book' | 'clean';

interface Theme {
  /** The reasons that belong to it. */
  motifs?: readonly string[];
  /** What the better move would have done, for weak moves without a reason of their own. */
  better?: RegExp;
  title: string;
  habit: string;
}

/** Weak moves by what went wrong, with the habit that would have prevented them. */
const THEMES = {
  king: {
    motifs: ['allows-mate'],
    title: 'Keep your king safe',
    habit: 'Before each move, go through every check that could follow it.',
  },
  loose: {
    motifs: ['hangs-piece'],
    title: 'Protect your pieces',
    habit: 'Before you let go of a piece, see what it no longer protects and whether its new square is safe.',
  },
  reply: {
    motifs: ['loses-material', 'allows-sacrifice', 'allows-threat'],
    title: 'Look for the reply first',
    habit: 'Before each move, look at every check, capture and threat it allows.',
  },
  double: {
    motifs: ['allows-fork', 'allows-pin', 'allows-skewer'],
    title: 'Watch for double attacks',
    habit: 'Look for squares from which one enemy piece would hit two of yours, or line them up.',
  },
  mate: {
    motifs: ['misses-mate'],
    title: 'Look for mate first',
    habit: 'When the enemy king is exposed, go through every check before anything else.',
  },
  chance: {
    motifs: ['misses-material', 'misses-chance'],
    title: 'Take what is offered',
    habit: 'After each move against you, ask what it no longer protects.',
  },
  trade: {
    motifs: ['bad-trade'],
    title: 'Choose your trades',
    habit: 'Before you trade, picture the board without those pieces and ask who likes it more.',
  },
  attack: {
    better: /, (?:forking|pinning|skewering|attacking|opening an attack|winning|taking back|giving check|forcing)/,
    title: 'Look for your own threats',
    habit: 'Before a quiet move, look for a check, a capture or an attack of your own.',
  },
  danger: {
    better: /, (?:moving the .+ out of danger|defending|stopping)/,
    title: 'See what is under attack',
    habit: 'After each move against you, ask what it threatens before you go on with your plan.',
  },
  castle: {
    motifs: ['loses-castling'],
    better: /, getting the king to safety/,
    title: 'Castle in time',
    habit: 'Get the king to safety before you start anything in the centre.',
  },
  plan: {
    title: 'Give every piece a job',
    habit: 'When nothing is forced, find your least active piece and look for a better square for it.',
  },
} as const satisfies Record<string, Theme>;
type ThemeName = keyof typeof THEMES;
const THEME_LIST = Object.entries(THEMES) as [ThemeName, Theme][];

function themeOf({ motif, better }: Explanation): ThemeName {
  const known = THEME_LIST.find(([, { motifs }]) => motifs?.includes(motif)) ?? THEME_LIST.find(([, theme]) => better && theme.better?.test(better));
  return known?.[0] ?? 'plan';
}

interface Studied {
  game: Pick<GameRecord, 'clocks' | 'timeControl'>;
  moves: readonly MoveReview[];
  side: Side;
  book: BookResult | null;
  explain: (ply: number) => Explanation | null;
}

const lossOf = (moves: readonly MoveReview[]): number => moves.reduce((sum, { loss }) => sum + loss, 0);
const pliesOf = (moves: readonly MoveReview[]): number[] => moves.map(({ ply }) => ply);
const nameOf = ({ ply, san }: MoveReview): string => formatMove(ply, san);
const byLoss = (moves: readonly MoveReview[]): MoveReview[] => moves.toSorted((a, b) => b.loss - a.loss);

/** What cost a player most in this game, put as one habit to work on. */
export function findLesson({ game, moves, side, book, explain }: Studied): Lesson {
  const own = moves.filter((move) => move.side === side && move.label !== 'book' && move.label !== 'forced');
  const weak = own.filter(({ loss }) => loss > LESSON_CONFIG.minLoss);
  if (!weak.length) return withoutMistakes(own, side, book, explain);

  const aboutTime = clockLesson(game, weak);
  if (aboutTime) return aboutTime;

  const groups = new Map<ThemeName, MoveReview[]>();
  for (const move of weak) {
    const explanation = explain(move.ply);
    const theme = explanation ? themeOf(explanation) : 'plan';
    groups.set(theme, [...(groups.get(theme) ?? []), move]);
  }
  const [theme, its] = [...groups].reduce((worst, group) => (lossOf(group[1]) > lossOf(worst[1]) ? group : worst));
  const { title, habit } = THEMES[theme];
  const [worst, ...others] = byLoss(its);
  return { theme, title, habit, fact: `${whatHappened(worst!, explain(worst!.ply))}${alsoIn(others)}`, plies: pliesOf(its) };
}

/** The costliest move in a sentence of its own, from the reason that the review gives for it. */
function whatHappened(move: MoveReview, explanation: Explanation | null): string {
  const name = nameOf(move);
  const { motif, text, better } = explanation ?? { motif: 'generic', text: '', better: null };
  if (motif === 'misses-mate') return `${name} misses a forced mate.`;
  if (motif === 'bad-trade') return `${name} trades into a worse ending.`;
  if (motif === 'generic') return `${name} gives ground. ${better ?? ''}`.trim();
  const reason = firstSentence(text);
  return `${name} ${reason[0]!.toLowerCase()}${reason.slice(1)}`;
}

function alsoIn([next, ...rest]: readonly MoveReview[]): string {
  if (!next) return '';
  const more = rest.length === 0 ? '' : rest.length === 1 ? ' and one other move' : ` and ${rest.length} other moves`;
  return ` ${nameOf(next)}${more} had the same problem.`;
}

/** When most of what was lost went in a hurry, that matters more than what each move did wrong. */
function clockLesson(game: Studied['game'], weak: readonly MoveReview[]): Lesson | null {
  const base = parseTimeControl(game.timeControl)?.base;
  if (!base || !game.clocks) return null;
  const { haste, trouble, clock, minClockLoss } = LESSON_CONFIG;
  const left = ({ ply }: MoveReview): number => game.clocks![ply - 1] ?? Infinity;
  const isCause = (moves: readonly MoveReview[]): boolean =>
    moves.filter(({ loss }) => loss > minClockLoss).length >= clock.minMoves && lossOf(moves) >= lossOf(weak) * clock.minShare;
  const worstTwo = (moves: readonly MoveReview[]): string =>
    byLoss(moves)
      .slice(0, 2)
      .sort((a, b) => a.ply - b.ply)
      .map(nameOf)
      .join(' and ');

  const late = weak.filter((move) => left(move) < base * trouble);
  if (isCause(late)) {
    return {
      theme: 'trouble',
      title: 'Save time for later',
      habit: 'Spend less on the first moves, so that there is time when it matters.',
      fact: `${worstTwo(late)} came with the clock nearly out.`,
      plies: pliesOf(late),
    };
  }
  const limit = Math.min(haste.max, Math.max(haste.min, base * haste.share));
  const quick = weak.filter((move) => (timeSpent(game, move.ply) ?? Infinity) <= limit && left(move) >= base * haste.timeLeft);
  if (!isCause(quick)) return null;
  return {
    theme: 'haste',
    title: 'Slow down when it matters',
    habit: 'Stop and look again whenever something can be taken.',
    fact: `${worstTwo(quick)} took only a moment, with plenty of time left.`,
    plies: pliesOf(quick),
  };
}

/** Even a clean game has a next step: the costliest of its good moves, or the end of what was known of the opening. */
function withoutMistakes(own: readonly MoveReview[], side: Side, book: BookResult | null, explain: Studied['explain']): Lesson {
  const [worst] = byLoss(own);
  const better = worst && worst.loss > LESSON_CONFIG.minRefine ? explain(worst.ply)?.better : null;
  if (worst && better) {
    return {
      theme: 'refine',
      title: 'Find the even better move',
      habit: 'No mistakes here. When a move looks good, look once more for a better one.',
      fact: `${nameOf(worst)} gave up the most. ${better}`,
      plies: [worst.ply],
    };
  }
  const { ply, usual } = book?.leftBook ?? {};
  if (ply && usual?.length && (ply % 2 ? 'w' : 'b') === side) {
    return {
      theme: 'book',
      title: 'Learn one more opening move',
      habit: 'No mistakes here. The next step is to know the opening a little further.',
      fact: `The known moves ended at move ${Math.ceil(ply / 2)}, where strong players usually choose ${usual[0]}.`,
      plies: [ply],
    };
  }
  return { theme: 'clean', title: 'Nothing to put right', habit: 'Every move was among the best. Try a stronger opponent next.', fact: '', plies: [] };
}
