/** The page's own styles never reach the button, and the button's never leave it. */
const STYLE = `
  :host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; }
  :host([hidden]) { display: none; }
  div { display: flex; overflow: hidden; border-radius: 99px; background: #2971a7 linear-gradient(#ffffff26, #ffffff00); color: #fff; box-shadow: 0 1px 3px #00000040, 0 8px 24px #00000059; }
  button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 10px 0 14px; font: 600 13px/1 system-ui, sans-serif; cursor: pointer; transition: background-color 0.15s; }
  button:hover { background: #ffffff1f; }
  button:focus-visible { outline: 2px solid #fff; outline-offset: -4px; border-radius: 99px; }
  svg { width: 20px; height: 20px; }
  .close { padding: 0 13px 0 8px; }
  .close svg { width: 16px; height: 16px; opacity: 0.8; }
`;
/** A pawn with a review mark, as in the extension's icon. */
const PAWN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M9.7 2.8a3.6 3.6 0 0 1 2.2 6.4c.5.1.9.5.9 1 0 .6-.5 1-1.1 1h-.2c.2 2.3 1 3.9 2.6 5.2 1 .2 1.7.9 1.7 1.9v.8c0 .6-.5 1.1-1.1 1.1h-10c-.6 0-1.1-.5-1.1-1.1v-.8c0-1 .7-1.7 1.7-1.9 1.6-1.3 2.4-2.9 2.6-5.2h-.2c-.6 0-1.1-.4-1.1-1 0-.5.4-.9.9-1a3.6 3.6 0 0 1 2.2-6.4z"/><rect x="11.4" y="10.6" width="11.2" height="11.2" rx="3.7" fill="#2971a7"/><rect x="12.5" y="11.7" width="9" height="9" rx="2.9" fill="#5fb287"/><path d="M14.9 16.4l1.6 1.6 2.9-3.2" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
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
