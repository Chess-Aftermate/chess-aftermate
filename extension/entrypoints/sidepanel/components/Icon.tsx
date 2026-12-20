import type { ComponentChildren, JSX } from 'preact';

/** Original artwork for the controls: thin strokes on a 20 by 20 grid. */
const PATHS = {
  first: 'M14 5l-5 5 5 5M5.5 5v10',
  previous: 'M12 5l-5 5 5 5',
  next: 'M8 5l5 5-5 5',
  last: 'M6 5l5 5-5 5M14.5 5v10',
  flip: 'M7 4v12M7 4L4.5 6.5M7 4l2.5 2.5M13 16V4M13 16l-2.5-2.5M13 16l2.5-2.5',
  moment: 'M4 16V4.5M4 5h9.5l-2.2 3.2 2.2 3.3H4',
  settings: 'M4 6h7M15 6h1M4 14h1M9 14h7M13 4.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM7 12.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z',
  phone: 'M7 3h6a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 13 17H7a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 7 3zM9 14.5h2',
  share: 'M10 12V3.5M7 6l3-3 3 3M5 9.5v6.5h10V9.5',
  expand: 'M11.5 4H16v4.5M16 4l-6 6M8 5H4v11h11v-4',
  add: 'M10 4.5v11M4.5 10h11',
  close: 'M5.5 5.5l9 9M14.5 5.5l-9 9',
  copy: 'M7.5 7.5h8v8h-8zM12.5 7.5v-3h-8v8h3',
  download: 'M10 3.5V12M6.5 9l3.5 3.5L13.5 9M4.5 16h11',
  retry: 'M4.5 4.5v4h4M4.9 8.5A5.7 5.7 0 1 1 4.6 12',
  hint: 'M7.5 14.5h5M8.5 17h3M7 12.2C5.6 11.2 5 9.8 5 8.3a5 5 0 0 1 10 0c0 1.5-.6 2.9-2 3.9v2.3H7z',
  play: 'M7 4.5l8.5 5.5L7 15.5z',
  pause: 'M7 5v10M13 5v10',
  check: 'M4.5 10.5l3.8 3.8L15.5 6',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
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
