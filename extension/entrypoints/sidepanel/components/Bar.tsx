import type { ComponentChildren } from 'preact';
import { isRunning, progress, screen, showReport, tab, type Tab } from '../state/store.ts';
import { Logo } from './Logo.tsx';

/** The first pass takes about this share of the time. */
const PASS_1_SHARE = 0.35;

/** The line along the top: the two pages, or the logo while there is no review, and the tools given as children. */
export function Bar({ children }: { children: ComponentChildren }) {
  return (
    <header class="bar">
      {screen.value.kind === 'review' ? (
        <nav aria-label="Review">
          <Page id="report">Report</Page>
          <Page id="moves">Moves</Page>
        </nav>
      ) : (
        <Logo />
      )}
      <div class="tools">{children}</div>
      <ProgressLine />
    </header>
  );
}

function Page({ id, children }: { id: Tab; children: string }) {
  return (
    <button type="button" aria-current={tab.value === id ? 'page' : undefined} onClick={() => (id === 'report' ? showReport() : (tab.value = id))}>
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
