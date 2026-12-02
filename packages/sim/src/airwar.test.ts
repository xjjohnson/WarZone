import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, FIGHTER, BOMBER, SAM, TRANSPORT_HELI } from './index.js';
import { alive } from './combat.js';
import { startLoadout } from './modules.js';

const run = (w: ReturnType<typeof createWorld>, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
const mk = (w: ReturnType<typeof createWorld>, owner: number, kind: number, x: number, alt = 0): number => {
  enqueue(w, { type: 'spawn', owner, x, y: 0, kind });
  step(w); const id = w.count - 1;
  if (alt) { w.alt[id] = alt; }
  return id;
};
/** An airborne observer so the defender's side holds a fresh contact: fighters see 20 km, bombers 8 km. */
describe('air war', () => {
  it('a fighter shoots down a bomber of equal strength without any SAM', () => {
    const w = createWorld(1);
    const f = mk(w, 0, FIGHTER, 0, 9000), b = mk(w, 1, BOMBER, 10000, 9000);
    run(w, 200); // 20 game minutes
    expect(alive(w, b)).toBe(false);
    expect(alive(w, f)).toBe(true);
    expect(w.reports.some((r) => r.unit === b && r.reason === 'shot down')).toBe(true);
  });
  it('a grounded fighter does not fire', () => {
    const w = createWorld(1);
    const f = mk(w, 0, FIGHTER, 0), b = mk(w, 1, BOMBER, 10000, 9000);
    run(w, 200);
    expect(alive(w, b)).toBe(true); void f;
  });
  it('a bomber on Strike damages ground units', () => {
    const w = createWorld(1);
    const b = mk(w, 0, BOMBER, 0, 3000), t = mk(w, 1, 2, 2000);
    run(w, 100);
    expect(w.str[t]).toBeLessThan(100); void b;
  });
  it('a bomber cannot hurt aircraft', () => {
    const w = createWorld(1);
    const b = mk(w, 0, BOMBER, 0, 9000), f = mk(w, 1, FIGHTER, 5000, 9000);
    run(w, 100);
    expect(w.str[f]).toBe(100); // the fighter hunts the bomber, not the reverse
    expect(w.str[b]).toBeLessThan(100);
  });
  it('a helicopter takes more from a SAM than a jet does', () => {
    const lost = (kind: number): number => {
      const w = createWorld(1); mk(w, 0, SAM, 0); const a = mk(w, 1, kind, 20000, 2000);
      run(w, 20); return 100 - (w.str[a] as number);
    };
    expect(lost(TRANSPORT_HELI)).toBeGreaterThan(lost(FIGHTER));
  });
  it('the loadout decides what a fighter can hit', () => {
    const w = createWorld(1);
    const f = mk(w, 0, FIGHTER, 0, 3000), t = mk(w, 1, 2, 2000);
    run(w, 100); expect(w.str[t]).toBe(100); // Air-to-air has no ground attack
    startLoadout(w, f, 1); run(w, 700); expect(w.str[t]).toBeLessThan(100); // Strike, after rearming
  });
  it('an anti-air site in a held place hurts aircraft overhead', () => {
    const w = createWorld(1);
    w.nav = { nodeX: new Float32Array([0]), nodeY: new Float32Array([0]) } as never;
    w.places.set(0, { owner: 1, first: 1, integrity: 100, occ: 0, empty: 0, b: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2] });
    const j = mk(w, 0, BOMBER, 1000, 5000);
    run(w, 50);
    expect(w.str[j]).toBeLessThan(100);
  });
});
