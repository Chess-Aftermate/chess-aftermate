import type { ComponentChildren, JSX } from 'preact';

/** Original artwork for the controls: even, rounded strokes on a 24 by 24 grid. */
const PATHS = {
  first: 'M17 6.5L11.5 12l5.5 5.5M7 6.5v11',
  previous: 'M14.5 6L8.5 12l6 6',
  next: 'M9.5 6l6 6-6 6',
  last: 'M7 6.5l5.5 5.5L7 17.5M17 6.5v11',
  flip: 'M8 19V5.2M4.4 8.8L8 5.2l3.6 3.6M16 5v13.8M12.4 15.2l3.6 3.6 3.6-3.6',
  moment: 'M6 20.5V4.8c4-2 7 1.8 12.2 0v8.8c-5.2 1.8-8.2-2-12.2 0',
  settings: 'M4 7.5h7.4M17.6 7.5H20M4 16.5h2.4M12.6 16.5H20M14.5 4.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8zM9.5 13.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z',
  phone: 'M9.4 2.8h5.2a2.6 2.6 0 0 1 2.6 2.6v13.2a2.6 2.6 0 0 1-2.6 2.6H9.4a2.6 2.6 0 0 1-2.6-2.6V5.4a2.6 2.6 0 0 1 2.6-2.6zM10.8 18.2h2.4',
  share: 'M12 14.6V4M8.2 7.6L12 3.8l3.8 3.8M4.8 13v4.4a2.8 2.8 0 0 0 2.8 2.8h8.8a2.8 2.8 0 0 0 2.8-2.8V13',
  download: 'M12 3.8v10.6M8.2 10.8l3.8 3.8 3.8-3.8M4.8 13v4.4a2.8 2.8 0 0 0 2.8 2.8h8.8a2.8 2.8 0 0 0 2.8-2.8V13',
  more: 'M5.6 12h.01M12 12h.01M18.4 12h.01',
  expand: 'M14.2 4.6h5.2v5.2M19.2 4.8l-5.8 5.8M9.8 19.4H4.6v-5.2M4.8 19.2l5.8-5.8',
  add: 'M12 5.2v13.6M5.2 12h13.6',
  close: 'M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6',
  copy: 'M10.4 8.6h6.8a2.2 2.2 0 0 1 2.2 2.2v6.8a2.2 2.2 0 0 1-2.2 2.2h-6.8a2.2 2.2 0 0 1-2.2-2.2v-6.8a2.2 2.2 0 0 1 2.2-2.2zM15.6 5.4a2.2 2.2 0 0 0-1.9-1.2H6.8a2.2 2.2 0 0 0-2.2 2.2v6.8c0 .8.4 1.5 1.1 1.9',
  retry: 'M18.8 12.4a6.9 6.9 0 1 1-2-5.2l2 2M18.9 4.8v4.4h-4.4',
  hint: 'M9 14.8c-1.6-1.1-2.6-2.9-2.6-5a5.6 5.6 0 0 1 11.2 0c0 2.1-1 3.9-2.6 5v1.8H9zM10 20h4',
  play: 'M8.6 6.4v11.2l9-5.6z',
  pause: 'M9 7v10M15 7v10',
  check: 'M5.8 12.6l4.1 4.1 8.3-9',
  deeper: 'M10.8 4.6a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zM15.4 15.4l4.4 4.4M10.8 8.4v4.8M8.4 10.8h4.8',
  rise: 'M4.4 16.6l5-5 3.6 3.6 6.4-7M14.6 8h5v5',
  swap: 'M5 8.8h12.4M14 5.2l3.6 3.6L14 12.4M19 15.2H6.6M10 11.6l-3.6 3.6 3.6 3.6',
} as const;
export type IconName = keyof typeof PATHS;
/** Filled as well as drawn in outline, which rounds their corners. */
const SOLID: readonly IconName[] = ['play'];

export function Icon({ name }: { name: IconName }) {
  return (
    <svg class={`icon ${name} ${SOLID.includes(name) ? 'solid' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

type ButtonProps = Omit<JSX.IntrinsicElements['button'], 'name' | 'icon'>;

/** A control that is only an icon. Its name is read out, and shown when the pointer rests on it. */
export function IconButton({ icon, name, ...rest }: { icon: IconName; name: string } & ButtonProps) {
  return (
    <button type="button" class="icon-button" aria-label={name} title={name} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

export function TextButton({ icon, children, ...rest }: { icon?: IconName; children: ComponentChildren } & ButtonProps) {
  return (
    <button type="button" {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/** One line of a list of things to do, with its icon on a coloured tile. */
export function Row({ icon, tone, children, ...rest }: { icon: IconName; tone: 'blue' | 'green' | 'violet' | 'amber' | 'grey'; children: ComponentChildren } & ButtonProps) {
  return (
    <li>
      <button type="button" class="line-button" {...rest}>
        <span class={`tile ${tone}`}>
          <Icon name={icon} />
        </span>
        {children}
        <Icon name="next" />
      </button>
    </li>
  );
}
