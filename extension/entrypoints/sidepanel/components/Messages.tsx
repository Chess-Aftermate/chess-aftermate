import { useSignal } from '@preact/signals';
import { reviewAgain, reviewOffered, reviewPgn } from '../state/controller.ts';
import { debug, offer, type Problem } from '../state/store.ts';

const PROBLEMS: Record<Problem, { title: string; text?: string; retry?: string }> = {
  unfinished: { title: 'Finish the game first', text: 'Analysis is disabled during play.', retry: 'Check again' },
  daily: { title: 'Daily games are not supported yet' },
  variant: { title: 'Variant not supported yet', text: 'Only standard chess can be reviewed.' },
  'not-published': {
    title: 'Game not published yet',
    text: 'If it has just ended, try again in a minute. If it is still being played, finish it first.',
    retry: 'Retry',
  },
  blocked: {
    title: 'chess.com wants to check your browser',
    text: 'Reload the chess.com page, complete the check if one appears, then retry.',
    retry: 'Retry',
  },
  failed: { title: 'The game could not be loaded', text: 'Retry, or paste its PGN below.', retry: 'Retry' },
  invalid: { title: 'That is not a PGN the review can read', text: 'Paste the full game, including its result.' },
  'invalid-game': { title: 'This game contains a move that is not legal', text: 'Paste its PGN below to try again.' },
  engine: {
    title: 'The engine could not finish on this browser',
    text: 'Retry. If it keeps failing, copy the debug info into a bug report.',
    retry: 'Retry',
  },
};

export function ProblemMessage({ problem }: { problem: Problem }) {
  const { title, text, retry } = PROBLEMS[problem];
  return (
    <>
      <div role="alert">
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
      {retry && (
        <button type="button" class="primary" onClick={() => reviewAgain()}>
          {retry}
        </button>
      )}
      <PasteBox />
    </>
  );
}

export function Idle() {
  return (
    <>
      <h1>Open Game Review</h1>
      <p>Open a finished chess.com game, or paste a PGN.</p>
      <PasteBox />
    </>
  );
}

export function PasteBox() {
  const text = useSignal('');
  return (
    <form
      class="paste"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.value.trim()) reviewPgn(text.value);
      }}
    >
      <label for="pgn">Paste a PGN</label>
      <textarea id="pgn" rows={6} spellcheck={false} value={text.value} onInput={(e) => (text.value = e.currentTarget.value)} />
      <button type="submit" disabled={!text.value.trim()}>
        Review PGN
      </button>
    </form>
  );
}

/** Shown when the browser has moved on to a game other than the one on show. */
export function Offer() {
  if (!offer.value) return null;
  return (
    <div class="offer" role="status">
      <span>Another game is open.</span>
      <button type="button" class="primary" onClick={() => void reviewOffered()}>
        Review this game
      </button>
    </div>
  );
}

export function DebugButton() {
  const copied = useSignal('');
  const copy = async (): Promise<void> => {
    const { version } = chrome.runtime.getManifest();
    const facts = { version, userAgent: navigator.userAgent, threads: navigator.hardwareConcurrency, ...debug };
    try {
      await navigator.clipboard.writeText(JSON.stringify(facts, null, 2));
      copied.value = 'Copied';
    } catch {
      copied.value = 'Could not copy';
    }
    setTimeout(() => (copied.value = ''), 2000);
  };
  return (
    <>
      <button type="button" class="quiet" onClick={() => void copy()}>
        Copy debug info
      </button>
      <span role="status">{copied.value}</span>
    </>
  );
}
