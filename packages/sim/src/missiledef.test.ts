import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, ANTI_MISSILE, COASTAL_MISSILES, MISSILE, DESTROYER, unitCost, kindUnlocked, TECHS, INTERCEPT } from './index.js';

type W = ReturnType<typeof createWorld>;
const run = (w: W, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const mk = (w: W, owner: number, kind: number, x: number): number => { enqueue(w, { type: 'spawn', owner, x, y: 0, kind }); step(w); return w.count - 1; };

describe('anti-missile battery and coastal missiles', () => {
  it('need techs and cost something', () => {
    for (const k of [ANTI_MISSILE, COASTAL_MISSILES]) { expect(unitCost(k)).toBeGreaterThan(2); expect(kindUnlocked([], k)).toBe(false); expect(TECHS.some((t) => t.unlocks?.includes(k))).toBe(true); }
  });
  it('knocks down roughly six in ten cruise missiles that fly over it', () => {
    let down = 0; const n = 40;
    for (let s = 1; s <= n; s++) {
      const w = createWorld(s); mk(w, 0, ANTI_MISSILE, 30000); mk(w, 0, 3, 30000);
      const m = mk(w, 1, MISSILE, 0); enqueue(w, { type: 'fly', unit: m, x: 4000000, y: 0, alt: 500 });
      run(w, 100); if ((w.str[m] as number) <= 0) down++;
    }
    expect(INTERCEPT.chance).toBeGreaterThan(0);
    expect(down).toBeGreaterThan(n * 0.3); expect(down).toBeLessThan(n);
  });
  it('coastal missiles sink a spotted ship in range and ignore ground units', () => {
    const w = createWorld(1); mk(w, 0, COASTAL_MISSILES, 0); mk(w, 0, 3, 36000);
    const ship = mk(w, 1, DESTROYER, 40000), foot = mk(w, 1, 2, 20000); run(w, 200);
    expect(w.str[ship]).toBeLessThan(100); expect(w.str[foot]).toBe(100);
  });
  it('no spotter, no coastal fire', () => {
    const w = createWorld(1); mk(w, 0, COASTAL_MISSILES, 0); const ship = mk(w, 1, DESTROYER, 40000); run(w, 200); expect(w.str[ship]).toBe(100);
  });
});
