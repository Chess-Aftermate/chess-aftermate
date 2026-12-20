import { PHONE_PAGE } from '../../../lib/phone.ts';
import { screen } from '../state/store.ts';
import { reviewAgain } from '../state/controller.ts';
import { Header } from './Header.tsx';
import { Offer, ProblemMessage, Start } from './Messages.tsx';
import { Fetching, Review } from './Review.tsx';

export function App() {
  const { value } = screen;
  return (
    <>
      <Header />
      <Offer />
      {value.kind === 'start' && <Start />}
      {value.kind === 'fetching' && <Fetching />}
      {value.kind === 'problem' && <ProblemMessage problem={value.problem} />}
      {value.kind === 'review' && <Review onDeeper={() => reviewAgain('deep')} hasPhone={PHONE_PAGE !== ''} />}
    </>
  );
}
