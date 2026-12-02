import { describe, it, expect } from 'vitest';
import { tapStop, dragStop, openStop } from './sheet';

describe('bottom sheet stops', () => {
  it('a tap climbs peek, half, full and wraps to peek', () => {
    expect(tapStop('peek')).toBe('half'); expect(tapStop('half')).toBe('full'); expect(tapStop('full')).toBe('peek');
  });
  it('a short drag counts as a tap', () => { expect(dragStop('peek', -5)).toBe('half'); expect(dragStop('half', 10)).toBe('full'); });
  it('dragging up goes up, a long drag skips a stop', () => {
    expect(dragStop('peek', -60)).toBe('half'); expect(dragStop('half', -60)).toBe('full'); expect(dragStop('peek', -200)).toBe('full'); expect(dragStop('full', -200)).toBe('full');
  });
  it('dragging down goes down and closes from peek', () => {
    expect(dragStop('full', 60)).toBe('half'); expect(dragStop('half', 60)).toBe('peek'); expect(dragStop('full', 200)).toBe('peek'); expect(dragStop('peek', 60)).toBe('close');
  });
  it('things on the map open at peek, lists at half', () => { expect(openStop('thing')).toBe('peek'); expect(openStop('list')).toBe('half'); });
});
