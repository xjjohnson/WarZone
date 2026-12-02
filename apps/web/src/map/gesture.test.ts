import { describe, expect, it } from 'vitest';
import { isTap, startsPan } from './gesture.js';

describe('tap or drag', () => {
  it('a shaky tap that rolls 9 px still counts (the old rule summed movement and dropped it above 8)', () => {
    expect(isTap(100, 100, 106, 107, 120)).toBe(true);
  });
  it('a deliberate press of 700 ms still selects', () => expect(isTap(50, 50, 52, 51, 700)).toBe(true));
  it('a swipe is not a tap and starts a pan', () => {
    expect(isTap(50, 50, 90, 50, 150)).toBe(false);
    expect(startsPan(50, 50, 90, 50)).toBe(true);
  });
  it('a long hold is not a tap', () => expect(isTap(50, 50, 50, 50, 1500)).toBe(false));
  it('a wobble under the slop does not pan the map', () => expect(startsPan(50, 50, 55, 55)).toBe(false));
});
