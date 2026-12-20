/** `23. Nf5` for White's move, `23... Nf5` for Black's. */
export function formatMove(ply: number, san: string): string {
  return `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '...'} ${san}`;
}

/** The first sentence of a text. A move number such as `24. Rxh7+` does not end one. */
export const firstSentence = (text: string): string => /^.*?(?<!(?:^|\s)\d+)\.(?=\s|$)/.exec(text)?.[0] ?? text;
