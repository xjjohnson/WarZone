import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, roeOf, HOLD_FIRE, RETURN_FIRE, FIRE_AT_WILL, type World } from './index.js';

const FOOT = 2;
function duel(): World {
  const w = createWorld(1);
  for (let i = 0; i < 4; i++) { enqueue(w, { type: 'spawn', owner: 0, x: -1000, y: i * 20, kind: FOOT }); enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: i * 20, kind: FOOT }); }
  step(w); return w;
}
const strength = (w: World, o: number): number => { let s = 0; for (let i = 0; i < w.count; i++) if (w.owner[i] === o) s += w.str[i] as number; return s; };
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const setRoe = (w: World, owner: number, level: number): void => { enqueue(w, { type: 'policy', owner, scope: 0, id: 0, field: 3, value: level }); step(w); };

describe('rules of engagement', () => {
  it('defaults to Fire at will and follows the corps setting', () => {
    const w = duel(); expect(roeOf(w, 0)).toBe(FIRE_AT_WILL);
    setRoe(w, 0, HOLD_FIRE); expect(roeOf(w, 0)).toBe(HOLD_FIRE); expect(roeOf(w, 1)).toBe(FIRE_AT_WILL);
  });
  it('a side on Hold fire never shoots, so the other side takes no losses', () => {
    const w = duel(); setRoe(w, 0, HOLD_FIRE); const before = strength(w, 1); run(w, 600);
    expect(strength(w, 1)).toBe(before); expect(strength(w, 0)).toBeLessThan(399);
  });
  it('Return fire answers a shooter but two Return-fire sides do not fight', () => {
    const a = duel(); setRoe(a, 0, RETURN_FIRE); run(a, 600);
    expect(strength(a, 1)).toBeLessThan(399); expect(strength(a, 0)).toBeLessThan(399);
    const b = duel(); setRoe(b, 0, RETURN_FIRE); setRoe(b, 1, RETURN_FIRE); const s0 = strength(b, 0), s1 = strength(b, 1); run(b, 600);
    expect(strength(b, 0)).toBe(s0); expect(strength(b, 1)).toBe(s1);
  });
});
