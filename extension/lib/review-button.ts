/** The page's own styles never reach the button, and the button's never leave it. */
const STYLE = `
  :host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; }
  :host([hidden]) { display: none; }
  div { display: flex; overflow: hidden; border-radius: 99px; background: #c93620 linear-gradient(#ffffff1f, #ffffff00 45%); color: #fff4e6; box-shadow: 0 1px 3px #00000040, 0 8px 24px #00000059; }
  button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 10px 0 14px; font: 600 13px/1 system-ui, sans-serif; cursor: pointer; transition: background-color 0.15s; }
  button:hover { background: #ffffff1f; }
  button:focus-visible { outline: 2px solid #fff4e6; outline-offset: -4px; border-radius: 99px; }
  svg { width: 20px; height: 20px; }
  .close { padding: 0 13px 0 8px; }
  .close svg { width: 16px; height: 16px; opacity: 0.8; }
`;
/** The falling king of the logo, in its simple form for small sizes (logo/svg/icon-small.svg). */
const KING = `<svg viewBox="20 20 216 216" aria-hidden="true"><path transform="translate(126 130) rotate(40) scale(1.22) translate(-50 -83)" fill="#fff4e6" d="M40 0h20v15h19v19H60v18H40V34H21V15h19zM17 58Q50 40 83 58Q88 61 86 67L72 104Q74 124 84 134H90Q97 134 97 141V159Q97 166 90 166H10Q3 166 3 159V141Q3 134 10 134H16Q26 124 28 104L14 67Q12 61 17 58Z"/></svg>`;
const CROSS = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;

/** A small button in the corner of the page, kept apart from the site's own styles. */
export function addReviewButton(onClick: () => void): { show: (visible: boolean) => void } {
  const host = document.createElement('chess-aftermate');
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
  box.append(make(KING, 'Open review', onClick), close);
  root.append(style, box);
  host.hidden = true;
  document.body.append(host);
  return { show: (visible) => (host.hidden = !visible) };
}
