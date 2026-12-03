import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, KINDS, TRANSPORT_HELI, FIGHTER, AT_TEAM, MORTAR, HOWITZER, MANPADS, AA_GUN, NEEDS, unitCost, kindUnlocked, TECHS } from './index.js';
import { UNIT_UPKEEP } from './economy.js';
import { BUILD_HOURS } from './production.js';
import { ATK, DEF, alive } from './combat.js';

type W = ReturnType<typeof createWorld>;
const run = (w: W, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
const mk = (w: W, owner: number, kind: number, x: number, alt = 0, y = 0): number => { enqueue(w, { type: 'spawn', owner, x, y, kind }); step(w); const id = w.count - 1; if (alt) w.alt[id] = alt; return id; };

describe('wave 1 tables', () => {
  it('every per-kind table covers every kind', () => {
    const n = KINDS.length;
    expect(NEEDS.length).toBe(n); expect(BUILD_HOURS.length).toBe(n); expect(UNIT_UPKEEP.length).toBe(n); expect(ATK.length).toBe(n); expect(DEF.length).toBe(n);
    for (let k = 0; k < n; k++) expect(unitCost(k)).toBeGreaterThan(0);
  });
  it('rough prices are close to the plan', () => {
    expect([AT_TEAM, MORTAR, HOWITZER, MANPADS, AA_GUN].map(unitCost)).toEqual([6, 5, 15, 4, 18]);
  });
  it('the AA gun needs the Air defence tech, the teams do not', () => {
    expect(kindUnlocked([], AA_GUN)).toBe(false);
    expect(kindUnlocked([TECHS.findIndex((t) => t.unlocks?.includes(AA_GUN))], AA_GUN)).toBe(true);
    expect(kindUnlocked([], AT_TEAM)).toBe(true);
  });
});

describe('anti-tank team', () => {
  it('four teams beat one armoured column and a lone team loses to infantry', () => {
    const w = createWorld(1);
    const teams = [0, 1, 2, 3].map((i) => mk(w, 0, AT_TEAM, i * 50)), tank = mk(w, 1, 1, 1000);
    run(w, 600); // hits land once a round (15 game minutes); a column down to a quarter strength falls back
    expect(w.str[tank]).toBeLessThan(25); expect(teams.some((t) => alive(w, t))).toBe(true);
    const v = createWorld(1);
    const at = mk(v, 0, AT_TEAM, 0), inf = mk(v, 1, 2, 800);
    run(v, 300);
    expect(v.str[at]).toBeLessThan(v.str[inf] as number);
  });
});

describe('indirect fire', () => {
  it('a mortar hits only with a spotter, within 5 km', () => {
    const w = createWorld(1);
    const m = mk(w, 0, MORTAR, 0), t = mk(w, 1, 2, 4000);
    run(w, 100); expect(w.str[t]).toBe(100); // 4 km is outside sight (2 km): no contact, no fire
    const s = mk(w, 0, 3, 2500); // a recon vehicle sees 10 km and spots for it
    run(w, 100); expect(w.str[t]).toBeLessThan(100);
    w.str[s] = 0; run(w, 20); const before = w.str[t] as number; run(w, 100); // spotter dies: contact goes stale and the fire stops
    expect(w.str[t]).toBe(before); void m;
  });
  it('a howitzer reaches farther than a mortar', () => {
    const w = createWorld(1);
    mk(w, 0, HOWITZER, 0); mk(w, 0, 3, 16500); const t = mk(w, 1, 2, 20000), t2 = mk(w, 1, 2, 24000);
    const m2 = createWorld(1); mk(m2, 0, MORTAR, 0); mk(m2, 0, 3, 16500); const mt = mk(m2, 1, 2, 20000);
    run(w, 100); run(m2, 100);
    expect(w.str[t]).toBeLessThan(100); expect(m2.str[mt]).toBe(100); void t2;
  });
});

describe('short-range anti-air', () => {
  it('a mobile AA gun hurts a helicopter more than MANPADS does and cannot reach a high jet', () => {
    const lost = (kind: number, target: number, alt: number): number => {
      const w = createWorld(1); mk(w, 0, kind, 0); mk(w, 0, 3, 1000); const a = mk(w, 1, target, 2000, alt);
      run(w, 60); return 100 - (w.str[a] as number);
    };
    expect(lost(AA_GUN, TRANSPORT_HELI, 1500)).toBeGreaterThan(lost(MANPADS, TRANSPORT_HELI, 1500));
    expect(lost(MANPADS, TRANSPORT_HELI, 1500)).toBeGreaterThan(0);
    expect(lost(AA_GUN, FIGHTER, 9000)).toBe(0);
  });
});
