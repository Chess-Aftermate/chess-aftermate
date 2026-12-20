import { tab } from '../state/store.ts';
import { Board } from './Board.tsx';
import { Coach } from './Coach.tsx';
import { Dock } from './Dock.tsx';
import { EvalGraph } from './EvalGraph.tsx';
import { MoveList } from './MoveList.tsx';
import { EvalBar, PlayerStrip } from './Players.tsx';
import { Report, type ReportProps } from './Report.tsx';

/** A narrow panel shows the report or the moves. A wide one keeps the board, with one of them beside it. */
export function Review(props: ReportProps) {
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
          <Report {...props} />
          <Dock />
        </div>
      </div>
    </main>
  );
}

export function Fetching() {
  return (
    <main class="page" aria-busy="true">
      <p role="status">Loading the game…</p>
      <Skeleton />
    </main>
  );
}

/** The shape of the report, before there is one. */
function Skeleton() {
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
