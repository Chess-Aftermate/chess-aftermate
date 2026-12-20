import { packReview, packToFit, type PackView } from '@aftermate/core';
import { useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { linkTo, maxDigits } from '../../../lib/phone.ts';
import type { Code } from '../../../lib/qr.ts';
import { bottom, branch, currentReview, mode, ply } from '../state/store.ts';
import { TextButton } from './Icon.tsx';

/** Light squares on each side of the code, at the least. Most codes get more. */
const MARGIN = 2;

/** The review as a code to scan (FR-6.10). It holds the whole review, so that no server has to. */
export function Phone() {
  const hasNames = useSignal(true);
  const code = useSignal<Code | 'too long' | null>(null);
  const message = useSignal('');
  const review = currentReview();
  const view = (): PackView => ({ ply: branch.value?.home ?? ply.value, bottom: bottom.value, mode: mode.value });

  useEffect(() => {
    const digits = packToFit(review, view(), maxDigits(), hasNames.value);
    if (!digits) return void (code.value = 'too long');
    let isStale = false;
    import('../../../lib/qr.ts').then(
      ({ drawCode }) => {
        if (!isStale) code.value = drawCode(digits);
      },
      () => (message.value = 'The code could not be drawn. Copy the link instead.'),
    );
    return () => void (isStale = true);
  }, [hasNames.value]);

  const copy = (): Promise<void> =>
    navigator.clipboard.writeText(linkTo(packReview(review, view(), { hasNames: hasNames.value }))).then(
      () => void (message.value = 'Link copied'),
      () => void (message.value = 'The link could not be copied'),
    );
  return (
    <div class="phone">
      {code.value === 'too long' ? (
        <p>This game is too long for a code. Copy the link and send it to your phone instead.</p>
      ) : (
        <>
          <p>Scan this with your phone’s camera. The review opens at the same move, ready to go on with.</p>
          <Drawing code={code.value} />
        </>
      )}
      <label>
        Show names and ratings
        <input type="checkbox" role="switch" checked={hasNames.value} onChange={(event) => (hasNames.value = event.currentTarget.checked)} />
      </label>
      <div class="row">
        <TextButton icon="copy" onClick={() => void copy()}>
          Copy link
        </TextButton>
        <span class="facts" role="status">
          {message.value}
        </span>
      </div>
      <p class="facts">The code holds the review itself. Nothing is uploaded, but anyone with the code or the link can read it.</p>
    </div>
  );
}

/** Every square takes the same whole number of pixels on the screen. Uneven ones are what a camera stumbles over. */
function Drawing({ code }: { code: Code | null }) {
  const box = useRef<HTMLDivElement>(null);
  const width = useSignal(0);
  useLayoutEffect(() => {
    const fit = (): void => {
      if (!code || !box.current) return;
      const pixels = Math.max(1, Math.floor((box.current.clientWidth * devicePixelRatio) / (code.size + 2 * MARGIN)));
      width.value = (pixels * code.size) / devicePixelRatio;
    };
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, [code]);
  return (
    <div class="code" ref={box}>
      {code && (
        <svg viewBox={`0 0 ${code.size} ${code.size}`} width={width} height={width} shape-rendering="crispEdges" role="img" aria-label="QR code with this review">
          <path d={code.path} />
        </svg>
      )}
    </div>
  );
}
