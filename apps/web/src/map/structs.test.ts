import { describe, expect, it } from 'vitest';
import type { Industry } from '@frontline/sim';
import { STRUCTURES } from '@frontline/sim';
import { chipsOf, diggingOf, modeAt, summary } from './structs';

const ind = (levels: Record<number, number>, extra: Partial<Industry> = {}): Industry => ({ node: 1, gar: 0, garMax: 0, integrity: 100, cmp: 1, cap: 0, levels: Array.from({ length: STRUCTURES.length }, (_, k) => levels[k] ?? 0), size: 8, lay: [], site: null, building: null, waiting: [], queues: [], ...extra });

describe('structures at a glance', () => {
  it('lists built structures in key order and skips the command post', () => {
    const c = chipsOf(ind({ 12: 1, 0: 2, 8: 3, 11: 2 }));
    expect(c.map((k) => k.s)).toEqual([0, 11, 12]);
    expect(c[0]).toMatchObject({ ch: 'B', n: 2 });
  });
  it('shows nothing for an empty place', () => { expect(chipsOf(ind({}))).toEqual([]); expect(summary(ind({}))).toBe('Nothing built'); });
  it('gives build progress and waiting jobs', () => {
    const d = diggingOf(ind({ 0: 1 }, { building: [0, 1], waiting: [[1, -1, -1], [2, -1, -1]] }));
    expect(d?.frac).toBeGreaterThan(0); expect(d?.frac).toBeLessThan(1); expect(d?.more).toBe(2);
    expect(diggingOf(ind({}))).toBeNull();
  });
  it('collapses by zoom', () => { expect([0.5, 1, 2, 4].map(modeAt)).toEqual(['none', 'count', 'few', 'all']); });
  it('summarises in words', () => { expect(summary(ind({ 0: 1 }, { building: [1, 2] }))).toBe('Barracks 1; building Motor pool'); });
  it('gives every structure a glyph', () => { expect(chipsOf(ind(Object.fromEntries(STRUCTURES.map((_, k) => [k, 1])))).length).toBe(STRUCTURES.length - 1); });
});

import { seenLine } from './structs';
describe('scouted places', () => {
  it('says what is known and how fresh', () => {
    const lv = new Array(STRUCTURES.length).fill(0); lv[0] = 2;
    expect(seenLine({ level: 3, levels: lv, total: 2, seen: 100 }, 100, true)).toBe('Barracks 2 (in view now).');
    expect(seenLine({ level: 3, levels: lv, total: 2, seen: 0 }, 7200, false)).toBe('Barracks 2 (seen 2 h ago).');
    expect(seenLine({ level: 2, levels: [], total: 5, seen: 0 }, 60, true)).toMatch(/about 5 levels/);
  });
});
