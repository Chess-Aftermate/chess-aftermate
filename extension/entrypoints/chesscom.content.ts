import { CHESSCOM } from '@aftermate/adapters/config';
import { parseGameUrl } from '@aftermate/adapters/url';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { OPEN_REVIEW, READ_USERNAMES } from '../lib/messages.ts';
import { addReviewButton } from '../lib/review-button.ts';

export default defineContentScript({
  matches: ['https://www.chess.com/*'],
  runAt: 'document_idle',
  main() {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message !== READ_USERNAMES) return;
      const names = [...document.querySelectorAll<HTMLAnchorElement>(CHESSCOM.memberLinkSelector)]
        .map((link) => /\/member\/([\w-]+)/.exec(link.href)?.[1])
        .filter((name) => name !== undefined);
      sendResponse([...new Set(names)]);
    });

    const button = addReviewButton(() => void chrome.runtime.sendMessage(OPEN_REVIEW));
    // Decided by the address alone, so nothing is read from a live game. The panel refuses one in progress.
    const update = (): void => button.show(parseGameUrl(location.href)?.type === 'live');
    update();
    // chess.com changes page without loading a new document.
    (globalThis as { navigation?: EventTarget }).navigation?.addEventListener('currententrychange', update);
  },
});
