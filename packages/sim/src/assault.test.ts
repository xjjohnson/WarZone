import { describe, expect, it } from 'vitest';
import { makeGraph } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, toSave, fromSave, encodeSave, decodeSave, hashWorld, type World } from './index.js';
import { compoundTick, capitalOf } from './places.js';
import { garrisonMax, defenceAt, attackPower, normalisePosts, DEFAULT_POSTS, PHASE_MIN, PHASE_MAX, TICKS_PER_MIN, RELOCATE_COST, assaultsView } from './assault.js';
import { syncLayout } from './layout.js';

const FOOT = 2, ARMOUR = 1, HOUR = 600;
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
/** One core capital with a compound (node 0) and a second core city (node 1) 60 km away; both owned by nation 0. */
function world(towers = 0): World {
  const g = makeGraph([[0, 0], [60000, 0]], [{ a: 0, b: 1, speed: 80 }]);
  for (const k of [0, 1]) { (g.nodeKind as Uint8Array)[k] = 1; (g.nodePop as Uint32Array)[k] = 700000; }
  (g.nodeFlag as Uint8Array)[0] = 1;
  const w = createWorld(1);
  attachNav(w, Object.assign(g, { adj: { start: new Uint32Array(3), edge: new Uint32Array(0) }, route: () => null }) as never);
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'claim', owner: 0, node: 1 }); enqueue(w, { type: 'funds', owner: 0, value: 5000 }); step(w);
  compoundTick(w);
  const p = w.places.get(0)!; p.b = [2, 1, 0, 0, 0, 1, 1, 0, 2, towers, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; syncLayout(p);
  return w;
}
const attackers = (w: World, n: number, kind = ARMOUR): void => { for (let i = 0; i < n; i++) enqueue(w, { type: 'spawn', owner: 1, x: 1500, y: i * 30, kind }); step(w); };

describe('4B.7 base assault', () => {
  it('a compound does not fall by standing on its node: the assault starts instead', () => {
    const w = world(); attackers(w, 3); run(w, 100);
    const p = w.places.get(0)!;
    expect(p.as).toBeTruthy(); expect(p.occ).toBeGreaterThan(0); expect(p.owner).toBe(0);
    expect(snapshot(w, 0).assaults).toHaveLength(1);
  });
  it('a strong attack breaks through the four phases and the base falls, taking 2 to 6 hours', () => {
    const w = world(); attackers(w, 12); let t = 0;
    while (w.places.get(0)!.owner === 0 && t < 12 * HOUR) { step(w); t++; }
    expect(w.places.get(0)!.owner).toBe(1);
    expect(t).toBeGreaterThanOrEqual(4 * PHASE_MIN * TICKS_PER_MIN); expect(t).toBeLessThanOrEqual(4 * PHASE_MAX * TICKS_PER_MIN + 600);
    expect(w.places.get(0)!.b![0]).toBeLessThan(2); // buildings lost a level
  });
  it('a weak attack is thrown back and the attackers withdraw and rest', () => {
    const w = world(4); const p = w.places.get(0)!; p.b![10] = 3; syncLayout(p); attackers(w, 1, FOOT);
    run(w, 14 * HOUR);
    expect(w.places.get(0)!.owner).toBe(0);
    expect(w.places.get(0)!.as).toBeUndefined();
  });
  it('towers and bunkers near the gate raise the defence at the gate', () => {
    const near = world(4), far = world(4);
    // the same four towers: by the gate or tucked away in the far corner (placement matters)
    for (const [w, y] of [[near, 15], [far, 1]] as const) w.places.get(0)!.lay!.filter((i) => i.s === 9).forEach((i, k) => { i.x = 6 + k * 2; i.y = y; });
    expect(defenceAt(near.places.get(0)!, 0)).toBeGreaterThan(defenceAt(far.places.get(0)!, 0) + 10);
    expect(defenceAt(far.places.get(0)!, 1)).toBeGreaterThan(defenceAt(near.places.get(0)!, 1));
  });
  it('posting the garrison at the point of attack makes that point stronger and the others weaker', () => {
    const w = world(); const p = w.places.get(0)!;
    const before = [defenceAt(p, 0), defenceAt(p, 4)];
    enqueue(w, { type: 'posts', owner: 0, node: 0, shares: [80, 5, 5, 5, 5] }); step(w);
    expect(defenceAt(p, 0)).toBeGreaterThan(before[0]!); expect(defenceAt(p, 4)).toBeLessThan(before[1]!);
    expect(p.post!.reduce((a, b) => a + b, 0)).toBe(100);
    enqueue(w, { type: 'posts', owner: 1, node: 0, shares: [0, 0, 0, 0, 100] }); step(w); // not yours: refused
    expect(p.post![0]).toBe(80);
  });
  it('the posting changes the outcome of a close assault', () => {
    const outcome = (shares: number[]): number => {
      const w = world(2); w.places.get(0)!.post = shares; attackers(w, 5, FOOT); let t = 0;
      while (w.places.get(0)!.owner === 0 && t < 20 * HOUR) { step(w); t++; }
      return w.places.get(0)!.owner === 0 ? 20 * HOUR : t;
    };
    // everything at the command post leaves the gate and walls open; a spread garrison holds the perimeter longer
    expect(outcome([5, 5, 5, 5, 80])).not.toBe(outcome([40, 20, 20, 10, 10]));
  });
  it('committing the reserve costs money and adds garrison during an assault only', () => {
    const w = world(); const p = w.places.get(0)!, max = garrisonMax(p);
    enqueue(w, { type: 'reserve', owner: 0, node: 0 }); step(w); expect(p.gar).toBeUndefined(); // no assault: refused
    attackers(w, 3); run(w, 100);
    const m = w.funds.get(0)!; enqueue(w, { type: 'reserve', owner: 0, node: 0 }); step(w);
    expect(p.gar).toBeGreaterThan(max - 1); expect(w.funds.get(0)).toBeLessThan(m);
  });
  it('losing the capital is a shock: money, research progress and morale fall, the game goes on, and the player can relocate', () => {
    const w = world(); w.research.set(0, { done: [], cur: 3, got: 40 }); enqueue(w, { type: 'spawn', owner: 0, x: 80000, y: 0, kind: FOOT }); step(w);
    const money = w.funds.get(0)!; attackers(w, 12);
    let t = 0; while (w.places.get(0)!.owner === 0 && t < 12 * HOUR) { step(w); t++; }
    expect(w.places.get(0)!.owner).toBe(1);
    expect(capitalOf(w, 0)).toBeUndefined(); expect(w.shock.has(0)).toBe(true);
    expect(w.research.get(0)!.got).toBe(0);
    expect(w.funds.get(0)!).toBeLessThan(money);
    expect(snapshot(w, 0).capLost).toBeGreaterThanOrEqual(0);
    // no automatic new capital for a while, then the player relocates to the other core city
    run(w, HOUR); compoundTick(w); expect(capitalOf(w, 0)).toBeUndefined();
    w.places.get(1)!.cmp = 1;
    const before = w.funds.get(0)!; enqueue(w, { type: 'relocate', owner: 0, node: 1 }); step(w);
    expect(capitalOf(w, 0)).toBe(1); expect(w.shock.has(0)).toBe(false); expect(w.funds.get(0)!).toBeCloseTo(before - RELOCATE_COST, 3);
  });
  it('an idle player gets a capital again after a day and the game goes on', () => {
    const w = world(); w.shock.set(0, w.tick); delete w.places.get(0)!.cap; w.places.get(1)!.cmp = 1;
    w.tick += 24 * HOUR; compoundTick(w);
    expect(capitalOf(w, 0)).toBeDefined();
  });
  it('is deterministic and survives a save in the middle of an assault', () => {
    const a = world(), b = world(); attackers(a, 6); attackers(b, 6); run(a, 2 * HOUR); run(b, HOUR);
    const copy = fromSave(decodeSave(encodeSave(toSave(b, 'test')))); attachNav(copy, b.nav!);
    run(copy, HOUR); expect(hashWorld(copy)).toBe(hashWorld(a));
    expect(assaultsView(copy, 0)).toEqual(assaultsView(a, 0));
  });
  it('helpers: posts are scaled to 100 and bad shares are refused', () => {
    expect(normalisePosts([1, 1, 1, 1, 1])!.reduce((x, y) => x + y, 0)).toBe(100);
    expect(normalisePosts([1, 2])).toBeNull(); expect(normalisePosts([0, 0, 0, 0, 0])).toBeNull(); expect(normalisePosts([-1, 1, 1, 1, 1])).toBeNull();
    expect(DEFAULT_POSTS.reduce((a, b) => a + b, 0)).toBe(100);
    const w = world(); attackers(w, 2); expect(attackPower(w, [0, 1])).toBeGreaterThan(0);
  });
});
