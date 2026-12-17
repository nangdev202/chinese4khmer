import { describe, expect, it } from 'vitest';
import { score } from './tracing';

const SIZE = 100;
const canvas = (painted: (x: number, y: number) => boolean) =>
  Uint8ClampedArray.from({ length: SIZE * SIZE * 4 }, (_, i) => {
    const p = Math.floor(i / 4);
    return i % 4 === 3 && painted(p % SIZE, Math.floor(p / SIZE)) ? 255 : 0;
  });
const bar = canvas((x) => x >= 40 && x < 60);

describe('tracing', () => {
  it('wants the letter covered, not the whole page', () => {
    expect(score(bar, bar, SIZE).good).toBe(true);
    expect(score(bar, canvas(() => false), SIZE).good).toBe(false);
    expect(score(bar, canvas((x, y) => x >= 40 && x < 60 && y < 40), SIZE).good).toBe(false);
    expect(score(bar, canvas(() => true), SIZE).good).toBe(false);
  });
});
