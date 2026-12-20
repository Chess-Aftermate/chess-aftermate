import { PHONE_PAGE } from '../../../lib/phone.ts';
import { openInTab } from '../state/controller.ts';
import { isRunning, screen } from '../state/store.ts';
import { Bar } from './Bar.tsx';
import { IconButton } from './Icon.tsx';
import { NewGame } from './NewGame.tsx';
import { Phone } from './Phone.tsx';
import { Popover } from './Popover.tsx';
import { Settings } from './Settings.tsx';
import { Share } from './Share.tsx';

export function Header() {
  const { kind } = screen.value;
  const hasReview = kind === 'review';
  return (
    <Bar>
      {(hasReview || kind === 'fetching') && <IconButton icon="add" name="Review another game" popovertarget="another" />}
      {hasReview && !isRunning.value && (
        <>
          {PHONE_PAGE && <IconButton icon="phone" name="Continue on phone" popovertarget="phone" />}
          <IconButton icon="share" name="Share or save" popovertarget="share" />
          {openInTab && <IconButton icon="expand" name="Open in a tab" onClick={openInTab} />}
        </>
      )}
      <IconButton icon="settings" name="Settings" popovertarget="settings" />
      <Popover id="another" title="Review another game">
        <NewGame />
      </Popover>
      <Popover id="phone" title="Continue on phone">
        <Phone />
      </Popover>
      <Popover id="share" title="Share or save">
        <Share />
      </Popover>
      <Popover id="settings" title="Settings">
        <Settings />
      </Popover>
    </Bar>
  );
}
