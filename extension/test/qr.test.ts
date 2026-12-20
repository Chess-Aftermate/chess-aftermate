import { describe, expect, it } from 'vitest';
import { maxDigits } from '../lib/phone.ts';
import { drawCode } from '../lib/qr.ts';

/** A code of version `v` has this many squares on a side. */
const sideOf = (version: number): number => 17 + 4 * version;

describe('drawCode (FR-6.10)', () => {
  it('fills the densest code allowed to the last digit, and no more', () => {
    expect(drawCode('7'.repeat(maxDigits())).size).toBe(sideOf(25));
    expect(drawCode('7'.repeat(maxDigits() + 3)).size).toBe(sideOf(26));
  });

  it('draws the three corners that a camera looks for', () => {
    const { size, path } = drawCode('12345');
    for (const corner of ['M0 0h7', `M${size - 7} 0h7`, `M0 ${size - 1}h7`]) expect(path).toContain(corner);
  });
});
