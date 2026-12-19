import { useEffect, useRef } from 'preact/hooks';
import { goTo, isProvisional, moves, ply, positions } from '../state/store.ts';
import { LABEL_NAMES, LabelIcon } from './LabelIcon.tsx';

export function MoveList() {
  const list = useRef<HTMLOListElement>(null);
  const at = ply.value;

  // Scrolls the list only. scrollIntoView would also move the board out of sight.
  useEffect(() => {
    const box = list.current;
    const current = box?.querySelector<HTMLElement>('[aria-current]');
    if (!box) return;
    if (!current) box.scrollTop = 0;
    else box.scrollTop = current.offsetTop - (box.clientHeight - current.offsetHeight) / 2;
  }, [at]);

  const plies = positions.value.slice(1);
  const rows = Array.from({ length: Math.ceil(plies.length / 2) }, (_, i) => plies.slice(i * 2, i * 2 + 2));
  return (
    <ol class="move-list" ref={list} aria-label="Moves">
      {rows.map((row, i) => (
        <li key={i}>
          <span class="number">{i + 1}.</span>
          {row.map(({ ply: target, move }) => {
            const review = moves.value[target];
            const label = review?.label;
            return (
              <button
                key={target}
                type="button"
                class={review && isProvisional(review) ? 'provisional' : undefined}
                aria-current={target === at ? 'true' : undefined}
                title={label && LABEL_NAMES[label]}
                onClick={() => goTo(target)}
              >
                {label ? <LabelIcon label={label} /> : <span class="label-icon" />}
                {move!.san}
                {label && <span class="visually-hidden">, {LABEL_NAMES[label]}</span>}
              </button>
            );
          })}
        </li>
      ))}
    </ol>
  );
}
