const STYLE = `
  :host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; }
  :host([hidden]) { display: none; }
  div { display: flex; border-radius: 8px; overflow: hidden; background: #1f5f8b; box-shadow: 0 2px 8px #0006; }
  button { all: unset; box-sizing: border-box; padding: 9px 12px; color: #fff; font: 600 13px/1.2 system-ui, sans-serif; cursor: pointer; }
  button:hover { background: #184a6d; }
  button:focus-visible { outline: 2px solid #fff; outline-offset: -4px; border-radius: 8px; }
  .close { padding-inline: 9px; border-left: 1px solid #ffffff55; }
`;

/** A small button in the corner of the page, kept apart from the site's own styles. */
export function addReviewButton(onClick: () => void): { show: (visible: boolean) => void } {
  const host = document.createElement('open-game-review');
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = STYLE;
  const make = (text: string, act: () => void): HTMLButtonElement => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', act);
    return button;
  };
  const close = make('✕', () => host.remove());
  close.className = 'close';
  close.setAttribute('aria-label', 'Hide this button');
  const box = document.createElement('div');
  box.append(make('Open review', onClick), close);
  root.append(style, box);
  host.hidden = true;
  document.body.append(host);
  return { show: (visible) => (host.hidden = !visible) };
}
