import { describe, expect, it } from 'vitest';
import { KINDS } from '@frontline/sim';
import { ARMS, DEPOT_KIND, PRESETS, expand, skipChunks, unitsFor, undoable, armOf } from './testtool.js';

describe('test tool', () => {
  it('lists every unit kind once, plus the depot', () => {
    const all = ARMS.flatMap((a) => a.kinds).sort((x, y) => x - y);
    expect(all).toEqual(Array.from({ length: KINDS.length + 1 }, (_, i) => i));
    expect(armOf(DEPOT_KIND).id).toBe('sup');
  });
  it('searches across arms and falls back to the chosen arm', () => {
    expect(unitsFor('nav', '')).toEqual(ARMS.find((a) => a.id === 'nav')?.kinds);
    expect(unitsFor('inf', 'tank').map((k) => KINDS[k]?.name)).toEqual(expect.arrayContaining(['Light tank', 'Heavy tank']));
    expect(unitsFor('inf', 'zzz')).toEqual([]);
  });
  it('splits a skip into steps the worker accepts', () => {
    expect(skipChunks(600)).toEqual([600]);
    expect(skipChunks(14400).every((c) => c <= 2000)).toBe(true);
    expect(skipChunks(14400).reduce((a, b) => a + b, 0)).toBe(14400);
  });
  it('the big army is 55 units and every scenario names valid kinds', () => {
    const big = PRESETS.find((p) => p.id === 'army');
    expect(big?.specs.reduce((a, s) => a + s.n, 0)).toBe(55);
    for (const p of PRESETS) for (const s of p.specs) expect(KINDS[s.kind]).toBeDefined();
  });
  it('puts aircraft and ships at points and ground units on nodes', () => {
    const steps = expand(PRESETS.find((p) => p.id === 'air')!, { node: 1, x: 0, y: 0 }, { node: 2, x: 2000, y: 0 });
    expect(steps.find((s) => s.kind === 8)).toMatchObject({ point: true, x: 80000, order: 'raid' });
    expect(steps.find((s) => s.kind === 9)).toMatchObject({ point: false, node: 1 });
  });
  it('depots cannot be undone', () => {
    expect(undoable([{ owner: 0, kind: 1, n: 2 }, { owner: 0, kind: DEPOT_KIND, n: 1, depot: true }])).toHaveLength(1);
  });
});
