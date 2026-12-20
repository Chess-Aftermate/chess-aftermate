/** The page's own styles never reach the button, and the button's never leave it. */
const STYLE = `
  :host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; }
  :host([hidden]) { display: none; }
  div { display: flex; overflow: hidden; border-radius: 10px; background: #1a2028; color: #fff; box-shadow: 0 0 0 1px #ffffff2e, 0 6px 20px #00000059; }
  button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 12px 0 10px; font: 600 13px/1 system-ui, sans-serif; cursor: pointer; transition: background-color 0.15s; }
  button:hover { background: #343d49; }
  button:focus-visible { outline: 2px solid #82c8ea; outline-offset: -3px; border-radius: 10px; }
  svg { width: 20px; height: 20px; }
  .close { padding: 0 9px; border-left: 1px solid #ffffff2e; }
  .close svg { width: 16px; height: 16px; opacity: 0.8; }
`;
/** A pawn with a review mark, as in the extension's icon. */
const PAWN = `<svg viewBox="0 0 20 20" aria-hidden="true"><g fill="#fff"><circle cx="8" cy="4.6" r="2.9"/><rect x="4.6" y="7.3" width="6.8" height="1.7" rx=".85"/><path d="M6.6 8.4h2.8c.2 2.3 1 3.8 2.2 5.4H4.4c1.2-1.6 2-3.1 2.2-5.4z"/><rect x="3" y="13.4" width="10" height="2.8" rx="1.2"/></g><circle cx="14.2" cy="13" r="4.4" fill="#f4bd3a" stroke="#1a2028" stroke-width="1.2"/><path d="M12.5 13.1l1.2 1.2 2.2-2.4" fill="none" stroke="#17303d" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CROSS = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;

/** A small button in the corner of the page, kept apart from the site's own styles. */
export function addReviewButton(onClick: () => void): { show: (visible: boolean) => void } {
  const host = document.createElement('open-game-review');
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = STYLE;
  const make = (sign: string, text: string, act: () => void): HTMLButtonElement => {
    const button = document.createElement('button');
    button.type = 'button';
    button.append(new DOMParser().parseFromString(sign.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'), 'image/svg+xml').documentElement, text);
    button.addEventListener('click', act);
    return button;
  };
  const close = make(CROSS, '', () => host.remove());
  close.className = 'close';
  close.setAttribute('aria-label', 'Hide this button');
  const box = document.createElement('div');
  box.append(make(PAWN, 'Open review', onClick), close);
  root.append(style, box);
  host.hidden = true;
  document.body.append(host);
  return { show: (visible) => (host.hidden = !visible) };
}
