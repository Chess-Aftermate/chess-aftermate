import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { IconButton } from './Icon.tsx';

export const closePopover = (id: string): void => void document.getElementById(id)?.togglePopover(false);
export const openPopover = (id: string): void => void document.getElementById(id)?.togglePopover(true);

/**
 * A panel over the page, opened by any button with its id as `popovertarget`. The browser closes it on Escape
 * or a click outside, and gives the focus back. What is in it only exists while it is open.
 */
export function Popover({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  const isOpen = useSignal(false);
  return (
    <div id={id} class="popover" popover="auto" role="dialog" aria-labelledby={`${id}-title`} onBeforeToggle={(event) => (isOpen.value = event.newState === 'open')}>
      <header>
        <h2 id={`${id}-title`}>{title}</h2>
        <IconButton icon="close" name="Close" popovertarget={id} popovertargetaction="hide" />
      </header>
      {isOpen.value && children}
    </div>
  );
}
