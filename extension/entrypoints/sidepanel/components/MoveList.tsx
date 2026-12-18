import { useEffect, useRef } from 'preact/hooks';
import { goTo, moves, ply, positions, screen } from '../state/store.ts';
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
  const running = screen.value.kind === 'review' && screen.value.running;
  return (
    <ol class={`move-list ${running ? 'running' : ''}`} ref={list} aria-label="Moves">
      {rows.map((row, i) => (
        <li key={i}>
          <span class="number">{i + 1}.</span>
          {row.map(({ ply: target, san }) => {
            const label = moves.value[target]?.label;
            return (
              <button
                key={target}
                type="button"
                aria-current={target === at ? 'true' : undefined}
                title={label && LABEL_NAMES[label]}
                onClick={() => goTo(target)}
              >
                {label ? <LabelIcon label={label} /> : <span class="label-icon" />}
                {san}
                {label && <span class="visually-hidden">, {LABEL_NAMES[label]}</span>}
              </button>
            );
          })}
        </li>
      ))}
    </ol>
  );
}
