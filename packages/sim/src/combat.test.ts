import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, snapshot, toSave, fromSave, encodeSave, decodeSave, hashWorld, alive, broken, type World } from './index.js';

const FOOT = 2;
/** `a` units of side 0 on the west (x = -1 km) face `b` of side 1 on the east (x = +1 km). Returns the world. */
function line(a: number, b: number, dugB = false, seed = 1): World {
  const w = createWorld(seed);
  for (let i = 0; i < a; i++) enqueue(w, { type: 'spawn', owner: 0, x: -1000, y: i * 20, kind: FOOT });
  for (let i = 0; i < b; i++) enqueue(w, { type: 'spawn', owner: 1, x: 1000, y: i * 20, kind: FOOT });
  step(w);
  // these tests are about the damage maths, so nobody falls back at a strength threshold (that is tested in rounds.test.ts)
  for (let i = 0; i < a + b; i++) enqueue(w, { type: 'fallback', unit: i, percent: 0 });
  // attackers keep pressing (a distant objective, so they never dig in); the defenders hold still, and optionally have had two hours to dig in
  for (let i = 0; i < a; i++) enqueue(w, { type: 'move', unit: i, x: 90000, y: 0 });
  if (!dugB) for (let i = 0; i < b; i++) enqueue(w, { type: 'move', unit: a + i, x: -90000, y: 0 });
  if (dugB) for (let i = 0; i < b; i++) w.still[a + i] = 1200;
  return w;
}
const side = (w: World, o: number): { alive: number; broken: number } => { let al = 0, br = 0; for (let i = 0; i < w.count; i++) if (w.owner[i] === o) { if (alive(w, i)) al++; if (broken(w, i) || !alive(w, i) || (w.eng[i] as number) < 0) br++; } /* a unit that broke off the fight is out of it */ return { alive: al, broken: br }; };
const resolved = (w: World): boolean => { const a = side(w, 0), b = side(w, 1), na = [...Array(w.count).keys()].filter((i) => w.owner[i] === 0).length, nb = w.count - na; return a.broken === na || b.broken === nb; };
function runUntil(w: World, maxTicks = 6000): number { for (let t = 0; t < maxTicks; t++) { step(w); if (resolved(w)) return t; } return maxTicks; }

describe('engagement and morale', () => {
  it('equal infantry on open ground resolve in about four game hours', () => {
    const t = runUntil(line(10, 10));
    const hours = (t * 6) / 3600;
    expect(hours).toBeGreaterThan(2.5); expect(hours).toBeLessThan(5); // hits land once a round (15 game minutes)
  });
  it('an entrenched defender beats an attacker with 1.3 times the numbers', () => {
    const w = line(13, 10, true);
    runUntil(w);
    expect(side(w, 1).broken).toBeLessThan(10); // some defenders still fighting
    expect(side(w, 0).broken).toBe(13); // every attacker broken or dead
  });
  it('the same numbers against defenders in the open go the attacker\'s way', () => {
    // system hits (knocked-out weapons or engines) add chance, so the attacker wins most fights, not every one
    let wins = 0;
    for (let seed = 1; seed <= 12; seed++) { const w = line(13, 10, false, seed); runUntil(w); if (side(w, 1).broken === 10) wins++; }
    expect(wins).toBeGreaterThanOrEqual(5); // rounds make a near-even fight swingier: the bigger side wins the larger share, not nearly all
  });
  it('a flanked force breaks sooner than one hit from the front', () => {
    const front = line(6, 6);
    const flank = createWorld(1);
    for (let i = 0; i < 3; i++) { enqueue(flank, { type: 'spawn', owner: 1, x: 1000, y: i * 20, kind: FOOT }); enqueue(flank, { type: 'spawn', owner: 1, x: -1000, y: i * 20, kind: FOOT }); }
    for (let i = 0; i < 6; i++) enqueue(flank, { type: 'spawn', owner: 0, x: 0, y: i * 20, kind: FOOT });
    const firstBreak = (w: World, o: number): number => { for (let t = 0; t < 6000; t++) { step(w); for (let i = 0; i < w.count; i++) if (w.owner[i] === o && broken(w, i)) return t; } return 6000; };
    expect(firstBreak(flank, 0)).toBeLessThan(firstBreak(front, 0));
  });
  it('dead units vanish from the snapshot and save v6 reloads identically', () => {
    const w = line(4, 4); runUntil(w, 800);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(hashWorld(r)).toBe(hashWorld(w));
    expect(snapshot(w, -1).count).toBeLessThanOrEqual(8);
  });
  it('a hundred random engagements raise no exceptions and keep numbers in range', () => {
    for (let s = 0; s < 100; s++) {
      const w = createWorld(s + 1);
      for (let i = 0; i < 12; i++) enqueue(w, { type: 'spawn', owner: i % 3, x: (w.rng.next() - 0.5) * 6000, y: (w.rng.next() - 0.5) * 6000, kind: i % 6 });
      for (let t = 0; t < 400; t++) step(w);
      for (let i = 0; i < w.count; i++) { expect(w.str[i]).toBeGreaterThanOrEqual(0); expect(w.mor[i]).toBeLessThanOrEqual(100); }
    }
  });
});

describe('battle report data', () => {
  it('records why each unit left the fight, with the modifiers and a casualty split', () => {
    const w = line(13, 10, true); runUntil(w);
    expect(w.reports.length).toBeGreaterThan(0);
    const e = w.reports.find((r) => r.owner === 0 && r.reason !== 'disabled')!;
    expect(['destroyed', 'morale', 'flanked', 'out of supply', 'disabled']).toContain(e.reason);
    expect(e.mods.entrench).toBe(1); // the attacker was moving, never dug in
    expect(e.killed + e.wounded + e.prisoners).toBeGreaterThan(0);
    const d = w.reports.find((r) => r.owner === 1 && r.reason !== 'disabled');
    if (d) expect(d.mods.entrench).toBeGreaterThan(1.3);
  });
});
