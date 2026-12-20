/**
 * The page that shows a review on a phone (FR-6.10), with a slash at the end. It is the same for everyone and never receives
 * a game. Codes that were given out stop working if it moves. A build can name another one, to try a change to the page.
 */
const PUBLISHED = 'https://chess-aftermate.github.io/chess-aftermate/';
export const PHONE_PAGE: string = import.meta.env.WXT_PHONE_PAGE || PUBLISHED;

export const linkTo = (digits: string): string => `${PHONE_PAGE}#${digits}`;

/** The densest code that a phone reads easily from a screen, and what it holds at the lowest level of error correction. */
const DENSEST = { version: 25, bits: 10_208 } as const;
/** Each part of a code starts with its kind and its length. */
const PART_BITS = { text: 4 + 16, digits: 4 + 12 } as const;

/** Digits that fit in a code beside the address. Three take 10 bits; a letter takes 8. */
export function maxDigits(): number {
  const { text, digits } = PART_BITS;
  return Math.floor(((DENSEST.bits - text - digits - 8 * linkTo('').length) / 10) * 3);
}
