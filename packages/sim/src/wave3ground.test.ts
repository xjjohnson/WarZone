import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, LIGHT_TANK, HEAVY_TANK, SP_HOWITZER, ROCKET_ARTY, HOWITZER, AT_TEAM, unitCost, kindUnlocked, TECHS, INDIRECT } from './index.js';

type W = ReturnType<typeof createWorld>;
const run = (w: W, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const mk = (w: W, owner: number, kind: number, x: number): number => { enqueue(w, { type: 'spawn', owner, x, y: 0, kind }); step(w); return w.count - 1; };

describe('wave 3 ground', () => {
  it('prices follow the ladder and techs gate the heavy kit', () => {
    expect(unitCost(LIGHT_TANK)).toBeLessThan(unitCost(HEAVY_TANK));
    expect(unitCost(SP_HOWITZER)).toBeGreaterThan(unitCost(HOWITZER));
    expect(kindUnlocked([], LIGHT_TANK)).toBe(true);
    for (const k of [HEAVY_TANK, SP_HOWITZER, ROCKET_ARTY]) expect(kindUnlocked([], k)).toBe(false);
    const gate = TECHS.findIndex((t) => t.unlocks?.includes(ROCKET_ARTY));
    expect(kindUnlocked([gate], SP_HOWITZER)).toBe(true);
    expect(INDIRECT[ROCKET_ARTY]?.range).toBeGreaterThan(INDIRECT[SP_HOWITZER]?.range as number);
  });
  it('a heavy tank beats a light tank one to one, and an anti-tank team still hurts it', () => {
    const w = createWorld(1); const h = mk(w, 0, HEAVY_TANK, 0), l = mk(w, 1, LIGHT_TANK, 1000);
    run(w, 400); expect(w.str[h]).toBeGreaterThan(w.str[l] as number);
    const v = createWorld(1); mk(v, 0, AT_TEAM, 0); const t = mk(v, 1, HEAVY_TANK, 1000);
    run(v, 300); expect(v.str[t]).toBeLessThan(100);
  });
  it('rocket artillery reaches farther than a self-propelled howitzer and both need a spotter', () => {
    const hit = (kind: number, dist: number): number => { const w = createWorld(1); mk(w, 0, kind, 0); mk(w, 0, 3, dist - 4000); const t = mk(w, 1, 2, dist); run(w, 100); return 100 - (w.str[t] as number); };
    expect(hit(ROCKET_ARTY, 60000)).toBeGreaterThan(0); expect(hit(SP_HOWITZER, 60000)).toBe(0);
    expect(hit(SP_HOWITZER, 30000)).toBeGreaterThan(0);
    const w = createWorld(1); mk(w, 0, ROCKET_ARTY, 0); const t = mk(w, 1, 2, 30000); run(w, 100); expect(w.str[t]).toBe(100);
  });
  it('artillery with a spotter near an enemy place wears its integrity down', () => {
    const w = createWorld(1);
    w.nav = { nodeX: new Float32Array([40000]), nodeY: new Float32Array([0]) } as never;
    w.places.set(0, { owner: 1, first: 1, integrity: 100, occ: 0, empty: 0 });
    mk(w, 0, ROCKET_ARTY, 0); mk(w, 0, 3, 36000);
    run(w, 100); expect(w.places.get(0)?.integrity).toBeLessThan(100);
  });
});
