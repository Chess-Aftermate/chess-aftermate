import { PHONE_PAGE } from '../../../lib/phone.ts';
import { openInTab } from '../state/controller.ts';
import { isRunning, screen } from '../state/store.ts';
import { Bar } from './Bar.tsx';
import { IconButton, Row } from './Icon.tsx';
import { NewGame } from './NewGame.tsx';
import { Phone } from './Phone.tsx';
import { closePopover, openPopover, Popover } from './Popover.tsx';
import { Settings } from './Settings.tsx';
import { Share } from './Share.tsx';

/** The two pages, the way to the phone, and everything else behind one button. */
export function Header() {
  const { kind } = screen.value;
  const isDone = kind === 'review' && !isRunning.value;
  return (
    <Bar>
      {isDone && PHONE_PAGE && <IconButton icon="phone" name="Continue on phone" popovertarget="phone" />}
      {kind === 'review' || kind === 'fetching' ? (
        <IconButton icon="more" name="More" popovertarget="more" />
      ) : (
        <IconButton icon="settings" name="Settings" popovertarget="settings" />
      )}
      <Popover id="more" title="More">
        <ul class="menu">
          <Choice icon="add" tone="green" does={show('another')}>
            Review another game
          </Choice>
          {isDone && (
            <Choice icon="share" tone="blue" does={show('share')}>
              Share or save
            </Choice>
          )}
          {isDone && openInTab && (
            <Choice icon="expand" tone="violet" does={openInTab}>
              Open in a tab
            </Choice>
          )}
          <Choice icon="settings" tone="grey" does={show('settings')}>
            Settings
          </Choice>
        </ul>
      </Popover>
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

const show = (id: string) => (): void => openPopover(id);

/** A line of the menu. The menu goes first, so that the focus returns to its button in the end. */
function Choice({ does, ...rest }: Omit<Parameters<typeof Row>[0], 'onClick'> & { does: () => void }) {
  const choose = (): void => {
    closePopover('more');
    does();
  };
  return <Row {...rest} onClick={choose} />;
}
