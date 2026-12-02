import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, CORVETTE, FRIGATE, CRUISER, DESTROYER, isShip, unitCost, kindUnlocked, TECHS, SHORE } from './index.js';

type W = ReturnType<typeof createWorld>;
const run = (w: W, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const mk = (w: W, owner: number, kind: number, x: number): number => { enqueue(w, { type: 'spawn', owner, x, y: 0, kind }); step(w); return w.count - 1; };

describe('new ships and shore fire', () => {
  it('are ships, cost a ladder, and the escorts and cruisers need techs', () => {
    for (const k of [CORVETTE, FRIGATE, CRUISER]) expect(isShip(k)).toBe(true);
    expect(unitCost(CORVETTE)).toBeLessThan(unitCost(FRIGATE)); expect(unitCost(FRIGATE)).toBeLessThan(unitCost(CRUISER));
    expect(kindUnlocked([], CORVETTE)).toBe(true); expect(kindUnlocked([], FRIGATE)).toBe(false);
    const f = TECHS.findIndex((t) => t.unlocks?.includes(FRIGATE)), c = TECHS.findIndex((t) => t.unlocks?.includes(CRUISER));
    expect(TECHS[c]?.req).toBe(f); expect(kindUnlocked([f], CRUISER)).toBe(false); expect(kindUnlocked([f, c], CRUISER)).toBe(true);
  });
  it('a cruiser shells troops on the shore 30 km away when a spotter sees them, a destroyer cannot', () => {
    const hit = (ship: number): number => { const w = createWorld(1); mk(w, 0, ship, 0); mk(w, 0, 3, 26000); const t = mk(w, 1, 2, 30000); run(w, 100); return 100 - (w.str[t] as number); };
    expect(hit(CRUISER)).toBeGreaterThan(0); expect(hit(DESTROYER)).toBe(0);
    expect(SHORE[CRUISER]?.range).toBeGreaterThan(SHORE[FRIGATE]?.range as number);
  });
  it('no spotter, no shore fire', () => {
    const w = createWorld(1); mk(w, 0, CRUISER, 0); const t = mk(w, 1, 2, 30000); run(w, 100); expect(w.str[t]).toBe(100);
  });
  it('a cruiser breaks down a spotted enemy place', () => {
    const w = createWorld(1);
    w.nav = { nodeX: new Float32Array([30000]), nodeY: new Float32Array([0]) } as never;
    w.places.set(0, { owner: 1, first: 1, integrity: 100, occ: 0, empty: 0 });
    mk(w, 0, CRUISER, 0); mk(w, 0, 3, 28000); run(w, 100);
    expect(w.places.get(0)?.integrity).toBeLessThan(100);
  });
  it('ships still fight ships', () => {
    const w = createWorld(1); const a = mk(w, 0, CRUISER, 0), b = mk(w, 1, CORVETTE, 5000); run(w, 600);
    expect(w.str[b]).toBeLessThan(w.str[a] as number);
  });
});
