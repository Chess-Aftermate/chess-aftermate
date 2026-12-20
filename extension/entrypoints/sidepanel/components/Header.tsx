import { openInTab } from '../state/controller.ts';
import { isRunning, progress, screen, tab, type Tab } from '../state/store.ts';
import { IconButton } from './Icon.tsx';
import { NewGame } from './NewGame.tsx';
import { Popover } from './Popover.tsx';
import { Settings } from './Settings.tsx';
import { Share } from './Share.tsx';

/** The first pass takes about this share of the time. */
const PASS_1_SHARE = 0.35;

export function Header() {
  const { kind } = screen.value;
  const hasReview = kind === 'review';
  return (
    <header class="bar">
      {hasReview && (
        <nav aria-label="Review">
          <Page id="report">Report</Page>
          <Page id="moves">Moves</Page>
        </nav>
      )}
      <div class="tools">
        {(hasReview || kind === 'fetching') && <IconButton icon="add" name="Review another game" popovertarget="another" />}
        {hasReview && !isRunning.value && (
          <>
            <IconButton icon="share" name="Share or save" popovertarget="share" />
            {openInTab && <IconButton icon="expand" name="Open in a tab" onClick={openInTab} />}
          </>
        )}
        <IconButton icon="settings" name="Settings" popovertarget="settings" />
      </div>
      <ProgressLine />
      <Popover id="another" title="Review another game">
        <NewGame />
      </Popover>
      <Popover id="share" title="Share or save">
        <Share />
      </Popover>
      <Popover id="settings" title="Settings">
        <Settings />
      </Popover>
    </header>
  );
}

function Page({ id, children }: { id: Tab; children: string }) {
  return (
    <button type="button" aria-current={tab.value === id ? 'page' : undefined} onClick={() => (tab.value = id)}>
      {children}
    </button>
  );
}

/** Both passes as one line along the header, so that it can be seen from every page and moves nothing. */
function ProgressLine() {
  if (!isRunning.value) return null;
  const { pass, done, total } = progress.value ?? { pass: 1, done: 0, total: 1 };
  const share = done / Math.max(1, total);
  const overall = pass === 1 ? share * PASS_1_SHARE : PASS_1_SHARE + share * (1 - PASS_1_SHARE);
  return (
    <div class="progress" role="progressbar" aria-label="Review" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(overall * 100)}>
      <span style={{ transform: `scaleX(${overall.toFixed(3)})` }} />
    </div>
  );
}
