import { describe, expect, it } from 'vitest';
import { actorCounts, actorsAt, nightOf, MAX_ACTORS, type LifeInput } from './life';

const base = (over: Partial<LifeInput> = {}): LifeInput => ({
  size: 14, items: [{ s: 0, x: 2, y: 2, hp: 100 }, { s: 1, x: 7, y: 2, hp: 100 }, { s: 13, x: 4, y: 7, hp: 100 }, { s: 8, x: 8, y: 7, hp: 100 }],
  garrison: 30, garMax: 38, parked: 0, queued: 0, building: false, integrity: 100, clock: 12 * 3600, assault: null, ...over,
});
const count = (i: LifeInput, kind: string): number => actorsAt(i, 5).filter((a) => a.kind === kind).length;

describe('living city actors follow the sim state', () => {
  it('soldiers follow the garrison and guards its strength', () => {
    expect(count(base({ garrison: 6 }), 'soldier')).toBe(2); expect(count(base({ garrison: 30 }), 'soldier')).toBe(10);
    expect(count(base({ garrison: 5, garMax: 40 }), 'guard')).toBeLessThan(count(base({ garrison: 40, garMax: 40 }), 'guard'));
  });
  it('workers appear when building or training and fall to one when idle', () => {
    expect(count(base({ building: true }), 'worker')).toBe(5); expect(count(base({ queued: 2 }), 'worker')).toBe(3); expect(count(base(), 'worker')).toBe(1);
  });
  it('vehicles stand for the units at the gate', () => {
    expect(count(base({ parked: 5 }), 'vehicle')).toBe(6); // five parked plus the motor pool's own
    expect(count(base({ parked: 40 }), 'vehicle')).toBeLessThanOrEqual(13);
  });
  it('a bombed city shows damage that heals with Integrity', () => {
    const hurt = base({ integrity: 20, items: base().items.map((x, k) => ({ ...x, hp: k === 0 ? 10 : 35 })) }), whole = base();
    expect(count(hurt, 'smoke')).toBeGreaterThan(count(whole, 'smoke')); expect(count(hurt, 'fire')).toBeGreaterThan(0);
    expect(count(whole, 'smoke')).toBe(0); expect(count(whole, 'fire')).toBe(0);
    expect(count(base({ integrity: 60 }), 'smoke')).toBe(0);
  });
  it('an assault brings flashes at the point of attack and sends soldiers there', () => {
    const calm = base(), hot = base({ assault: { front: 0, att: 60, phase: 0 } });
    expect(count(calm, 'flash')).toBe(0);
    const flashes = actorsAt(hot, 0.3).filter((a) => a.kind === 'flash'); expect(flashes.length).toBeGreaterThan(0);
    for (const f of flashes) expect(Math.hypot(f.x - 7, f.y - 13.5)).toBeLessThan(4);
    const meanY = (i: LifeInput): number => { const s = actorsAt(i, 3).filter((a) => a.kind === 'soldier'); return s.reduce((t, a) => t + a.y, 0) / s.length; };
    expect(meanY(hot)).toBeGreaterThan(meanY(calm));
  });
  it('holds the actor budget however big the state', () => {
    const big = base({ garrison: 400, garMax: 400, parked: 99, queued: 9, building: true, integrity: 10, items: Array.from({ length: 40 }, (_, k) => ({ s: k % 22, x: k % 10, y: Math.floor(k / 10), hp: 10 })), assault: { front: 1, att: 500, phase: 2 } });
    const c = actorCounts(big); expect(Object.values(c).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(MAX_ACTORS);
    expect(actorsAt(big, 1).length).toBeLessThanOrEqual(MAX_ACTORS + 12);
  });
  it('is a pure function of state and time, and empty without a compound', () => {
    expect(actorsAt(base(), 7)).toEqual(actorsAt(base(), 7)); expect(actorsAt(base({ size: 0 }), 1)).toEqual([]);
  });
  it('night follows the game clock', () => {
    expect(nightOf(12 * 3600)).toBe(0); expect(nightOf(0)).toBeCloseTo(0.45); expect(nightOf(18.5 * 3600)).toBeGreaterThan(0); expect(nightOf(18.5 * 3600)).toBeLessThan(0.45); expect(nightOf(5.5 * 3600)).toBeGreaterThan(0);
  });
});
