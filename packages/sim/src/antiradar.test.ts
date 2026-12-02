import { describe, it, expect } from 'vitest';
import { createWorld, enqueue, step, FIGHTER, SAM } from './index.js';
import { LOADOUTS, DECOY_EMITTER } from './modules.js';
import { SILENT, ACTIVE } from './comms.js';

const GROUND_RADAR = 14, ARMOUR = 1;
const AR = (LOADOUTS[FIGHTER] ?? []).findIndex((l) => l.name === 'Anti-radar');
type W = ReturnType<typeof createWorld>;
const mk = (w: W, owner: number, kind: number, x: number, y = 0): number => { enqueue(w, { type: 'spawn', owner, x, y, kind }); step(w); return w.count - 1; };
const setup = (): { w: W; jet: number; radar: number } => {
  const w = createWorld(1);
  const jet = mk(w, 0, FIGHTER, 0); w.alt[jet] = 5000; w.load[jet] = AR;
  const radar = mk(w, 1, GROUND_RADAR, 30000);
  return { w, jet, radar };
};
const run = (w: W, n: number): void => { for (let i = 0; i < n; i++) step(w); };

describe('anti-radar strike (design S5)', () => {
  it('the loadout exists and a radiating radar within 40 km loses strength', () => {
    expect(AR).toBeGreaterThanOrEqual(0);
    const { w, radar } = setup(); run(w, 40);
    expect(w.str[radar]).toBeLessThan(100);
  });
  it('a radar on Silent cannot be hit', () => {
    const { w, radar } = setup(); w.emit[radar] = SILENT; run(w, 40);
    expect(w.str[radar]).toBe(100);
  });
  it('a decoy emitter beside it draws the strike instead', () => {
    const { w, radar } = setup();
    const t = mk(w, 1, ARMOUR, 20000); w.mods[t * 2] = DECOY_EMITTER; w.emit[t] = ACTIVE; run(w, 40);
    expect(w.str[t]).toBeLessThan(100); expect(w.str[radar]).toBe(100);
  });
  it('SAM cover cuts the damage', () => {
    const a = setup(); run(a.w, 40);
    const b = setup(); mk(b.w, 1, SAM, 30500); run(b.w, 40);
    expect(b.w.str[b.radar]).toBeGreaterThan(a.w.str[a.radar] as number);
  });
});

describe('jamming a radar (design S5)', () => {
  it('an enemy EW team on Active halves a radar and closer targets still burn through', () => {
    const EW = 21, FIGHTER_K = 7;
    const see = (jam: boolean, d: number): boolean => {
      const w = createWorld(1);
      mk(w, 0, GROUND_RADAR, 0);
      if (jam) { const e = mk(w, 1, EW, 5000, 5000); w.emit[e] = ACTIVE; }
      const f = mk(w, 1, FIGHTER_K, d); w.alt[f] = 5000; w.tx[f] = w.x[f] as number; run(w, 12);
      return w.contacts.get(0)?.has(f) ?? false;
    };
    expect(see(false, 60000)).toBe(true);
    expect(see(true, 60000)).toBe(false);
    expect(see(true, 30000)).toBe(true);
  });
});
