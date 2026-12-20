import { useComputed, useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { formatSpent } from '../../../lib/format.ts';
import { goTo, isAway, isProvisional, moves, NOTABLE, ply, positions, timeSpent } from '../state/store.ts';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

export function MoveList() {
  const list = useRef<HTMLOListElement>(null);
  // A short panel lays the moves out in one line, so either direction may have to scroll. Scrolls the list only:
  // scrollIntoView could also move the page.
  const centre = (): void => {
    const box = list.current;
    const row = box?.children[Math.ceil(ply.peek() / 2) - 1] as HTMLElement | undefined;
    if (!box) return;
    box.scrollTop = row ? row.offsetTop - (box.clientHeight - row.offsetHeight) / 2 : 0;
    box.scrollLeft = row ? row.offsetLeft - (box.clientWidth - row.offsetWidth) / 2 : 0;
  };
  useSignalEffect(() => {
    void ply.value;
    centre();
  });
  // Also when it comes into view or the panel changes size.
  useEffect(() => {
    const watcher = new ResizeObserver(centre);
    watcher.observe(list.current!);
    return () => watcher.disconnect();
  }, []);

  const count = Math.max(0, positions.value.length - 1);
  return (
    <ol class="move-list" ref={list} aria-label="Moves">
      {Array.from({ length: Math.ceil(count / 2) }, (_, i) => (
        <li key={i}>
          <span class="number">{i + 1}</span>
          <MoveButton target={i * 2 + 1} />
          {i * 2 + 2 <= count && <MoveButton target={i * 2 + 2} />}
        </li>
      ))}
    </ol>
  );
}

/** Only the two buttons that change are touched when the game moves on, however long it is. */
function MoveButton({ target }: { target: number }) {
  const current = useComputed(() => (ply.value === target && !isAway.value ? 'true' : undefined));
  const review = useComputed(() => moves.value[target]);
  const isOpen = useComputed(() => review.value !== undefined && isProvisional(review.value));
  const label = review.value?.label;
  const spent = timeSpent(target);
  const tone = `${label && NOTABLE.includes(label) ? 'notable' : ''} ${isOpen.value ? 'provisional' : ''}`;
  return (
    <button type="button" class={tone.trim() || undefined} aria-current={current} title={label && LABEL_NAMES[label]} onClick={() => goTo(target)}>
      {label ? <LabelIcon label={label} /> : <span class="label-icon" />}
      <span class="san">{positions.value[target]!.move!.san}</span>
      {label && <span class="visually-hidden">, {LABEL_NAMES[label]}</span>}
      {spent !== null && <span class="spent">{formatSpent(spent)}</span>}
    </button>
  );
}
