import { describe, expect, it } from 'vitest';
import { mayBePlaying, parseGameUrl } from '../src/index.ts';

describe('parseGameUrl (FR-1.1)', () => {
  it.each([
    ['https://www.chess.com/game/live/123', 'live'],
    ['https://www.chess.com/game/daily/123', 'daily'],
    ['https://www.chess.com/analysis/game/live/123', 'live'],
    ['https://www.chess.com/analysis/game/daily/123?tab=review', 'daily'],
    ['https://www.chess.com/analysis/game/live/123/review', 'live'],
    ['https://www.chess.com/live/game/123', 'live'],
    ['https://www.chess.com/game/123#0', 'live'],
  ])('%s', (url, type) => {
    expect(parseGameUrl(url)).toEqual({ id: '123', type });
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

describe('mayBePlaying', () => {
  it.each([
    ['https://www.chess.com/play/online', true],
    ['https://www.chess.com/play', true],
    ['https://www.chess.com/live', true],
    ['https://www.chess.com/game/live/123', true],
    ['https://www.chess.com/game/123', true],
    ['https://www.chess.com/home', false],
    ['https://www.chess.com/member/playful', false],
    ['https://www.chess.com/player/live', false],
    ['https://lichess.org/play', false],
    ['', false],
  ])('%s: %s', (url, expected) => {
    expect(mayBePlaying(url)).toBe(expected);
  });
});
