import { describe, expect, it } from 'vitest';
import { bandOf, figureCount, formation, FIGURES, ECHELON } from './units.js';

describe('battle view units', () => {
  it('has three zoom bands', () => {
    expect(bandOf(0.04)).toBe('symbols'); expect(bandOf(0.15)).toBe('counters'); expect(bandOf(1)).toBe('figures');
  });
  it('shows a figure for every share of strength left, and none when destroyed', () => {
    expect(figureCount(10, 100)).toBe(10); expect(figureCount(10, 55)).toBe(6); expect(figureCount(10, 1)).toBe(1); expect(figureCount(10, 0)).toBe(0);
  });
  it('lays out a centred formation of the right size', () => {
    const f = formation(9, 25, 0);
    expect(f).toHaveLength(9);
    expect(Math.abs(f.reduce((a, p) => a + p[0], 0))).toBeLessThan(1e-6);
  });
  it('covers every ground kind the battle uses', () => { for (const k of [0, 1, 2, 3, 4, 5]) { expect(FIGURES[k]).toBeTruthy(); expect(ECHELON[k]).toBeTruthy(); } });
});
