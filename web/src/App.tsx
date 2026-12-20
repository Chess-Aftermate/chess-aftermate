import { APP_NAME } from '@aftermate/core';
import { Bar } from '../../extension/entrypoints/sidepanel/components/Bar.tsx';
import { IconButton, TextButton } from '../../extension/entrypoints/sidepanel/components/Icon.tsx';
import { Popover } from '../../extension/entrypoints/sidepanel/components/Popover.tsx';
import { Preferences } from '../../extension/entrypoints/sidepanel/components/Preferences.tsx';
import { Review } from '../../extension/entrypoints/sidepanel/components/Review.tsx';
import { Share } from '../../extension/entrypoints/sidepanel/components/Share.tsx';
import { screen } from '../../extension/entrypoints/sidepanel/state/store.ts';
import { problem } from './open.ts';

/** A review on a phone: the same parts as the panel, without what needs the extension (FR-6.10). */
export function App() {
  const hasReview = screen.value.kind === 'review';
  return (
    <>
      <Bar>
        {hasReview && <IconButton icon="share" name="Share or save" popovertarget="share" />}
        <IconButton icon="settings" name="Settings" popovertarget="settings" />
        <Popover id="share" title="Share or save">
          <Share />
        </Popover>
        <Popover id="settings" title="Settings">
          <Settings />
        </Popover>
      </Bar>
      {hasReview ? <Review /> : <Message />}
    </>
  );
}

const MESSAGES = {
  none: {
    title: 'A chess review for your phone',
    text: `Reviews are made by the ${APP_NAME} extension in Chrome. Choose “Continue on phone” in a finished report, then scan the code.`,
  },
  damaged: { title: 'This link is not complete', text: 'Scan the code again, or copy the whole link.' },
  newer: { title: 'This page is out of date', text: 'The review was made by a newer version. Reload the page to open it.' },
} as const;

function Message() {
  const which = problem.value ?? 'none';
  const { title, text } = MESSAGES[which];
  return (
    <main class="page">
      <div>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {which === 'newer' && (
        <div class="row">
          <TextButton class="primary" onClick={() => location.reload()}>
            Reload
          </TextButton>
        </div>
      )}
    </main>
  );
}

function Settings() {
  return (
    <div class="settings">
      <Preferences without={['mode', 'orientation', 'workers']} />
      <h3>On this device</h3>
      <p class="facts">The review came in the link you opened. It is not on any server, and nothing is uploaded.</p>
      <h3>About</h3>
      <p class="facts">
        {APP_NAME}, free software under the GNU GPL 3. The engine is Stockfish.{' '}
        <a href="./THIRD_PARTY_LICENSES.md" target="_blank" rel="noreferrer">
          Credits and licences
        </a>
      </p>
    </div>
  );
}
