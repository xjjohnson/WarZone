import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, ATTACK_HELI, MULTIROLE, CAS_JET, BOMBER, FIGHTER, MANPADS, AA_GUN, unitCost, kindUnlocked, TECHS, LOADOUTS } from './index.js';
import { alive } from './combat.js';
import { startLoadout } from './modules.js';

type W = ReturnType<typeof createWorld>;
const run = (w: W, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const mk = (w: W, owner: number, kind: number, x: number, alt = 0): number => { enqueue(w, { type: 'spawn', owner, x, y: 0, kind }); step(w); const id = w.count - 1; if (alt) w.alt[id] = alt; return id; };

describe('wave 2 aircraft', () => {
  it('have loadouts, prices near the plan and tech gates', () => {
    for (const k of [ATTACK_HELI, MULTIROLE, CAS_JET]) expect(LOADOUTS[k]?.length).toBeGreaterThan(1);
    expect([ATTACK_HELI, MULTIROLE, CAS_JET].map(unitCost)).toEqual([41, 83, 33]);
    const gate = TECHS.findIndex((t) => t.unlocks?.includes(ATTACK_HELI));
    expect(kindUnlocked([], ATTACK_HELI)).toBe(false); expect(kindUnlocked([gate], CAS_JET)).toBe(true);
    expect(kindUnlocked([gate], MULTIROLE)).toBe(false);
    expect(TECHS[TECHS.findIndex((t) => t.unlocks?.includes(MULTIROLE))]?.req).toBe(gate);
  });
  it('an attack helicopter on Anti-armour hurts armour more than infantry', () => {
    const lost = (target: number): number => { const w = createWorld(1); mk(w, 0, ATTACK_HELI, 0, 500); const t = mk(w, 1, target, 1500); run(w, 150); return 100 - (w.str[t] as number); };
    expect(lost(1)).toBeGreaterThan(0); expect(lost(1)).toBeGreaterThan(lost(2));
  });
  it('MANPADS and the AA gun punish the attack helicopter, not a high multirole jet', () => {
    const lost = (aa: number, kind: number, alt: number): number => { const w = createWorld(1); mk(w, 0, aa, 0); mk(w, 0, 3, 1000); const a = mk(w, 1, kind, 2000, alt); run(w, 60); return 100 - (w.str[a] as number); };
    expect(lost(MANPADS, ATTACK_HELI, 1000)).toBeGreaterThan(0);
    expect(lost(AA_GUN, ATTACK_HELI, 1000)).toBeGreaterThan(lost(AA_GUN, CAS_JET, 1000) - 1);
    expect(lost(AA_GUN, MULTIROLE, 9000)).toBe(0);
  });
  it('a multirole fighter switches between air combat and ground strike by loadout', () => {
    const w = createWorld(1);
    const m = mk(w, 0, MULTIROLE, 0, 3000), g = mk(w, 1, 2, 2000), b = mk(w, 1, BOMBER, 8000, 3000);
    run(w, 300);
    expect(w.str[g]).toBe(100); expect(w.str[b]).toBeLessThan(100);
    startLoadout(w, m, 1); run(w, 700);
    expect(w.str[g]).toBeLessThan(100);
  });
  it('a fighter beats a CAS jet in the air', () => {
    const w = createWorld(1);
    const f = mk(w, 0, FIGHTER, 0, 5000), c = mk(w, 1, CAS_JET, 10000, 5000);
    run(w, 600); expect(alive(w, c)).toBe(false); expect(alive(w, f)).toBe(true);
  });
});
