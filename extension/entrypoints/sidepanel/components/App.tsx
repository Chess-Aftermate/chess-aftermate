import { screen } from '../state/store.ts';
import { Board, EvalBar, Steps } from './Board.tsx';
import { EvalGraph } from './EvalGraph.tsx';
import { Explanation } from './Explanation.tsx';
import { MoveList } from './MoveList.tsx';
import { DebugButton, Idle, Offer, PasteBox, ProblemMessage } from './Messages.tsx';
import { Settings } from './Settings.tsx';
import { Header, KeyMoments, Progress, Summary } from './Summary.tsx';

export function App() {
  const { value } = screen;
  return (
    <>
      <Offer />
      <main>
        {value.kind === 'idle' && <Idle />}
        {value.kind === 'fetching' && <Fetching />}
        {value.kind === 'problem' && <ProblemMessage problem={value.problem} />}
        {value.kind === 'review' && (
          <>
            <Header />
            <Progress />
            <Summary />
            <KeyMoments />
            <div class="board-row">
              <EvalBar />
              <Board />
            </div>
            <Steps />
            <EvalGraph />
            <Explanation />
            <MoveList />
            <details>
              <summary>Review another game</summary>
              <PasteBox />
            </details>
          </>
        )}
      </main>
      <Settings />
      <footer>
        <DebugButton />
      </footer>
    </>
  );
}

function Fetching() {
  return (
    <>
      <p role="status">Loading the game...</p>
      <div class="skeleton" aria-hidden="true">
        <div />
        <div />
        <div class="square" />
      </div>
    </>
  );
}
