import { describe, expect, it } from 'vitest';
import { parseGameUrl } from '../src/index.ts';

describe('parseGameUrl (FR-1.1)', () => {
  it.each([
    ['https://www.chess.com/game/live/123', ['live']],
    ['https://www.chess.com/game/daily/123', ['daily']],
    ['https://www.chess.com/analysis/game/live/123', ['live']],
    ['https://www.chess.com/analysis/game/daily/123?tab=review', ['daily']],
    ['https://www.chess.com/analysis/game/live/123/review', ['live']],
    ['https://www.chess.com/live/game/123', ['live']],
    ['https://www.chess.com/game/123#0', ['live', 'daily']],
  ])('%s', (url, types) => {
    expect(parseGameUrl(url)).toEqual({ id: '123', types });
  });

  it.each([
    'https://www.chess.com/play/online',
    'https://www.chess.com/game/live/abc',
    'https://www.chess.com/game/live/123abc',
    'https://chess.com.example.org/game/live/123',
    'http://www.chess.com/game/live/123',
    'chrome://extensions',
    '',
  ])('ignores %s', (url) => {
    expect(parseGameUrl(url)).toBeNull();
  });
});
