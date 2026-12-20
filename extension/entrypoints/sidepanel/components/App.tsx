import { screen, tab } from '../state/store.ts';
import { Board } from './Board.tsx';
import { Coach } from './Coach.tsx';
import { Dock } from './Dock.tsx';
import { EvalGraph } from './EvalGraph.tsx';
import { Header } from './Header.tsx';
import { Offer, ProblemMessage, Start } from './Messages.tsx';
import { MoveList } from './MoveList.tsx';
import { EvalBar, PlayerStrip } from './Players.tsx';
import { Report } from './Report.tsx';

export function App() {
  const { value } = screen;
  return (
    <>
      <Header />
      <Offer />
      {value.kind === 'start' && <Start />}
      {value.kind === 'fetching' && <Fetching />}
      {value.kind === 'problem' && <ProblemMessage problem={value.problem} />}
      {value.kind === 'review' && <Review />}
    </>
  );
}

/** A narrow panel shows the report or the moves. A wide one keeps the board, with one of them beside it. */
function Review() {
  return (
    <main class="review" data-tab={tab.value}>
      <div class="layout">
        <div class="stage">
          <PlayerStrip place="top" />
          <div class="board-row">
            <EvalBar />
            <Board />
          </div>
          <PlayerStrip place="bottom" />
          <EvalGraph isLive />
        </div>
        <div class="side">
          <Coach />
          <MoveList />
          <Report />
          <Dock />
        </div>
      </div>
    </main>
  );
}

function Fetching() {
  return (
    <main class="page" aria-busy="true">
      <p role="status">Loading the game…</p>
      <Skeleton />
    </main>
  );
}

/** The shape of the report, before there is one. */
export function Skeleton() {
  return (
    <div class="skeleton" aria-hidden="true">
      <i />
      <i />
      <i class="tall" />
      <i />
      <i />
    </div>
  );
}
