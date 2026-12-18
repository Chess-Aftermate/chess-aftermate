import { CHESSCOM } from '@ogr/adapters/config';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { READ_USERNAMES } from '../lib/messages.ts';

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
  },
});
