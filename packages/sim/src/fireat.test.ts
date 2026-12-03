import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, snapshot, HOWITZER, ATTACK, fireAtWhy } from './index.js';
import { declareWar } from './nations.js';

type W = ReturnType<typeof createWorld>;
const run = (w: W, ticks: number): void => { for (let i = 0; i < ticks; i++) step(w); };
const mk = (w: W, owner: number, kind: number, x: number): number => { enqueue(w, { type: 'spawn', owner, x, y: 0, kind }); step(w); return w.count - 1; };
const INF = 2, ARMOUR = 1, RECON = 3;

/** A howitzer at 0, a recon vehicle spotting at 16.5 km, enemy infantry at 20 km and an enemy tank at 21 km. */
function range(): { w: W; gun: number; inf: number; tank: number } {
  const w = createWorld(1), gun = mk(w, 0, HOWITZER, 0); mk(w, 0, RECON, 16500);
  const inf = mk(w, 1, INF, 20000), tank = mk(w, 1, ARMOUR, 21000); declareWar(w, 0, 1);
  return { w, gun, inf, tank };
}

describe('Target order for artillery (Justin 2026-12-03)', () => {
  it('left alone the gun picks the target it hurts most', () => {
    const { w, inf, tank } = range(); run(w, 150);
    expect(w.str[inf]).toBeLessThan(100); expect(w.str[tank]).toBe(100);
  });
  it('a Target order makes it shoot the chosen contact instead, from where it stands', () => {
    const { w, gun, inf, tank } = range(); run(w, 10);
    const x0 = w.x[gun], i0 = w.str[inf];
    enqueue(w, { type: 'fireAt', owner: 0, units: [gun], target: tank }); run(w, 150);
    expect(w.str[tank]).toBeLessThan(100); expect(w.str[inf]).toBe(i0); expect(w.x[gun]).toBe(x0);
    const s = snapshot(w, 0), q = s.id.indexOf(gun);
    expect(s.orderK[q]).toBe(ATTACK); expect(s.orderHunt[q]).toBe(tank); expect(s.orderAim[q]).toBe(1);
  });
  it('clearing the target sends it back to picking for itself', () => {
    const { w, gun, inf, tank } = range(); run(w, 10);
    enqueue(w, { type: 'fireAt', owner: 0, units: [gun], target: tank }); run(w, 5);
    enqueue(w, { type: 'fireAt', owner: 0, units: [gun], target: -1 }); run(w, 150);
    expect(w.intents.has(gun)).toBe(false); expect(w.str[inf]).toBeLessThan(100);
  });
  it('while the chosen target is out of reach the gun keeps firing at what it can hit', () => {
    const { w, gun, inf, tank } = range(); run(w, 10);
    enqueue(w, { type: 'fireAt', owner: 0, units: [gun], target: tank }); step(w);
    w.x[tank] = 40000; run(w, 150); // beyond the howitzer's 25 km
    expect(w.str[inf]).toBeLessThan(100); expect(w.intents.get(gun)?.hunt).toBe(tank);
  });
  it('only guns take it, and only on a contact you hold', () => {
    const { w, gun, inf } = range(); run(w, 10);
    const tank0 = mk(w, 0, ARMOUR, 100);
    expect(fireAtWhy(w, 0, tank0, inf)).toMatch(/artillery/);
    expect(fireAtWhy(w, 0, gun, 999)).toMatch(/no longer/);
    expect(fireAtWhy(w, 0, gun, inf)).toBeNull();
    enqueue(w, { type: 'fireAt', owner: 0, units: [tank0], target: inf }); step(w);
    expect(w.intents.has(tank0)).toBe(false);
  });
  it('a moving order clears the target', () => {
    const { w, gun, tank } = range(); run(w, 10);
    enqueue(w, { type: 'fireAt', owner: 0, units: [gun], target: tank }); step(w);
    enqueue(w, { type: 'move', unit: gun, x: 100, y: 0 } as never); step(w);
    expect(w.intents.has(gun)).toBe(false);
  });
});
