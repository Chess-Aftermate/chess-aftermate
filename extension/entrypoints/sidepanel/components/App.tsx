import { screen } from '../state/store.ts';
import { Board, EvalBar, Steps } from './Board.tsx';
import { Explanation } from './Explanation.tsx';
import { MoveList } from './MoveList.tsx';
import { DebugButton, Idle, Offer, ProblemMessage } from './Messages.tsx';
import { Header, Progress, Summary } from './Summary.tsx';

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
            <div class="board-row">
              <EvalBar />
              <Board />
            </div>
            <Steps />
            <Explanation />
            <MoveList />
          </>
        )}
      </main>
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
