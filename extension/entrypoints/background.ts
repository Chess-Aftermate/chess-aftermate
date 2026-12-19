import { defineBackground } from 'wxt/utils/define-background';
import { OPEN_REVIEW } from '../lib/messages.ts';

export default defineBackground(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
  chrome.runtime.onMessage.addListener((message, sender) => {
    // Must be called at once: the click on the page only counts for a moment.
    if (message === OPEN_REVIEW && sender.tab?.id) chrome.sidePanel.open({ tabId: sender.tab.id }).catch(console.error);
  });
});
