// Air chunk A3 (air and naval plan section 4 and 8, Justin 2026-12-03): close air support that joins a ground battle's rounds,
// Intercept, Escort and Aim at for strikes on places. Same small Gulf as airnaval.test.ts.
import { describe, expect, it } from 'vitest';
import {
  createWorld, enqueue, step, attachNav, toSave, fromSave, encodeSave, decodeSave, hashWorld, type World,
  FIGHTER, BOMBER, AWACS, CAS_JET, TRANSPORT_AIR, TRANSPORT_HELI, M_STRIKE, M_PATROL, M_CAS, M_INTERCEPT, M_ESCORT, AIM_RUNWAY, AIM_AIRDEF, HIGH, OUT, TAKEOFF_TICKS, ESCORT_CUT,
} from './index.js';
import { makeGraph, buildAdjacency, findRoute, makeSea, setWater, isWater, nearestWater, seaRoute } from '@frontline/data';
import { declareWar } from './nations.js';

const KM = 1000;
function gulf(): World {
  const pts: [number, number][] = [[40 * KM, 50 * KM], [97 * KM, 50 * KM], [183 * KM, 50 * KM], [230 * KM, 50 * KM], [40 * KM, 120 * KM]];
  const g = makeGraph(pts, [{ a: 0, b: 1 }, { a: 2, b: 3 }, { a: 0, b: 4 }]);
  g.nodeKind[0] = 4; g.nodeKind[1] = 3; g.nodeKind[2] = 3; g.nodeKind[3] = 4; g.nodeKind[4] = 4;
  const sea = makeSea(250, 150, 1000, 0, 150 * KM);
  for (let j = 0; j < 150; j++) for (let i = 100; i < 180; i++) setWater(sea, i, j);
  const adj = buildAdjacency(g), w = createWorld(7);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), sea: { isWater: (x: number, y: number) => isWater(sea, x, y), nearest: (x: number, y: number, m?: number) => nearestWater(sea, x, y, m), route: (a: number, b: number, c: number, d: number) => seaRoute(sea, a, b, c, d) } }) as never);
  for (const [o, n] of [[0, 0], [0, 1], [1, 2], [1, 3], [0, 4]] as const) enqueue(w, { type: 'claim', owner: o, node: n });
  step(w); declareWar(w, 0, 1);
  return w;
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w); };
const at = (w: World, owner: number, node: number, kind: number): number => { enqueue(w, { type: 'spawnAt', owner, node, kind }); step(w); return w.count - 1; };
const put = (w: World, owner: number, x: number, y: number, kind: number): number => { enqueue(w, { type: 'spawn', owner, x, y, kind }); step(w); return w.count - 1; };
const said = (w: World, u: number, start: string): boolean => w.sortieLog.some((r) => r.unit === u && r.text.startsWith(start));

describe('close air support', () => {
  const fight = (cas: boolean): { foe: number; w: World; j: number } => {
    const w = gulf(), ours = put(w, 0, 60 * KM, 90 * KM, 2), foe = put(w, 1, 62 * KM, 90 * KM, 2);
    const j = at(w, 0, 0, CAS_JET);
    if (cas) enqueue(w, { type: 'sortie', owner: 0, unit: j, mission: M_CAS, target: ours });
    run(w, 900); void ours; return { foe: 100 - (w.str[foe] as number), w, j };
  };
  it('a CAS jet over a friendly unit adds its attack to the battle rounds', () => {
    const without = fight(false), withAir = fight(true);
    expect(said(withAir.w, withAir.j, 'Close air support')).toBe(true);
    expect(withAir.foe).toBeGreaterThan(without.foe);
  });
  it('close air support covers your own ground units only, and needs a ground loadout', () => {
    const w = gulf(), foe = put(w, 1, 62 * KM, 90 * KM, 2), j = at(w, 0, 0, CAS_JET), f = at(w, 0, 0, FIGHTER), ours = put(w, 0, 60 * KM, 90 * KM, 2);
    enqueue(w, { type: 'sortie', owner: 0, unit: j, mission: M_CAS, target: foe }); run(w, 1);
    expect(w.refusals.some((r) => r[2].includes('unit of yours'))).toBe(true);
    enqueue(w, { type: 'sortie', owner: 0, unit: f, mission: M_CAS, target: ours }); run(w, 1);
    expect(w.refusals.some((r) => r[2].includes('loadout'))).toBe(true);
  });
});

describe('intercept and escort', () => {
  it('Intercept: one air-to-air pass on the enemy aircraft it is sent after, then home', () => {
    const w = gulf(), f = at(w, 0, 0, FIGHTER), a = at(w, 0, 0, AWACS), e = at(w, 1, 3, BOMBER);
    enqueue(w, { type: 'sortie', owner: 0, unit: a, mission: 0, x: 70 * KM, y: 60 * KM });
    enqueue(w, { type: 'sortie', owner: 1, unit: e, mission: 0, x: 120 * KM, y: 60 * KM, band: HIGH });
    run(w, TAKEOFF_TICKS + 60);
    expect(w.contacts.get(0)?.has(e)).toBe(true);
    enqueue(w, { type: 'sortie', owner: 0, unit: f, mission: M_INTERCEPT, target: e }); run(w, TAKEOFF_TICKS + 200);
    expect(said(w, f, 'Intercept')).toBe(true); expect(w.str[e]).toBeLessThan(100);
    expect(w.sortieLog.filter((r) => r.unit === f && r.text.startsWith('Intercept')).length).toBe(1);
  });
  it('Intercept refuses a target on the ground or one nobody sees', () => {
    const w = gulf(), f = at(w, 0, 0, FIGHTER), e = at(w, 1, 3, BOMBER);
    enqueue(w, { type: 'sortie', owner: 0, unit: f, mission: M_INTERCEPT, target: e }); run(w, 1);
    expect(w.refusals.length).toBeGreaterThan(0);
  });
  it('an escorted bomber takes less from enemy fighters, and the escort fights them', () => {
    const raid = (escort: boolean): { lost: number; w: World; g: number } => {
      const w = gulf(), b = at(w, 0, 0, BOMBER), g = at(w, 0, 0, FIGHTER), e = at(w, 1, 3, FIGHTER);
      enqueue(w, { type: 'sortie', owner: 1, unit: e, mission: M_PATROL, x: 150 * KM, y: 50 * KM });
      enqueue(w, { type: 'sortie', owner: 0, unit: b, mission: M_STRIKE, node: 2, band: HIGH });
      if (escort) enqueue(w, { type: 'sortie', owner: 0, unit: g, mission: M_ESCORT, target: b });
      run(w, 700); return { lost: 100 - (w.str[b] as number), w, g };
    };
    const alone = raid(false), guarded = raid(true);
    expect(alone.lost).toBeGreaterThan(0);
    expect(guarded.lost).toBeLessThan(alone.lost);
    expect(said(guarded.w, guarded.g, 'Escort')).toBe(true);
    expect(ESCORT_CUT).toBeLessThan(1);
  });
  it('an escort follows its charge while it flies and goes home when it lands', () => {
    const w = gulf(), b = at(w, 0, 0, BOMBER), g = at(w, 0, 0, FIGHTER);
    enqueue(w, { type: 'sortie', owner: 0, unit: b, mission: 0, x: 60 * KM, y: 90 * KM });
    enqueue(w, { type: 'sortie', owner: 0, unit: g, mission: M_ESCORT, target: b }); run(w, TAKEOFF_TICKS + 40);
    expect(w.air.get(g)?.st).toBe(OUT); expect(Math.hypot((w.x[g] as number) - (w.x[b] as number), (w.y[g] as number) - (w.y[b] as number))).toBeLessThan(30 * KM);
    enqueue(w, { type: 'sortie', owner: 0, unit: b, mission: 3 }); run(w, 400);
    expect(said(w, g, 'Escort done')).toBe(true);
  });
});

describe('aim at', () => {
  it('aiming needs the place identified; the runway aim knocks the Air base down and hurts parked aircraft more', () => {
    const w = gulf(), b = at(w, 0, 0, BOMBER); w.places.get(3)!.b = [0, 0, 2];
    enqueue(w, { type: 'sortie', owner: 0, unit: b, mission: M_STRIKE, node: 3, aim: AIM_RUNWAY }); run(w, 1);
    expect(w.refusals.some((r) => r[2].includes('identified'))).toBe(true);
    const parked = (aim: number): { lvl: number; hurt: number } => {
      const v = gulf(), bb = at(v, 0, 0, BOMBER), f = at(v, 1, 3, FIGHTER); v.places.get(3)!.b = [0, 0, 2];
      v.agents.push({ id: 1, owner: 0, target: 1, node: 3, mode: 0 as never, cover: 100 });
      enqueue(v, { type: 'sortie', owner: 0, unit: bb, mission: M_STRIKE, node: 3, aim });
      for (let i = 0; i < 900 && !v.sortieLog.some((r) => r.unit === bb && r.text.startsWith('Bombing')); i++) step(v);
      return { lvl: v.places.get(3)!.b![2] as number, hurt: 100 - (v.str[f] as number) };
    };
    const whole = parked(0), runway = parked(AIM_RUNWAY);
    expect(whole.lvl).toBe(2); expect(runway.lvl).toBe(1);
    expect(runway.hurt).toBeGreaterThan(whole.hurt);
  });
  it('air defence first goes for the anti-air site', () => {
    const v = gulf(), bb = at(v, 0, 0, BOMBER); v.places.get(2)!.b = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];
    v.agents.push({ id: 1, owner: 0, target: 1, node: 2, mode: 0 as never, cover: 100 });
    enqueue(v, { type: 'sortie', owner: 0, unit: bb, mission: M_STRIKE, node: 2, aim: AIM_AIRDEF });
    for (let i = 0; i < 900 && !v.sortieLog.some((r) => r.unit === bb && r.text.startsWith('Bombing')); i++) step(v);
    expect(v.places.get(2)!.b![11]).toBe(1);
  });
});

describe('transports and bases', () => {
  it('a transport burns fuel in flight, refuses a flight its tank cannot cover, and refuels at a base of yours', () => {
    const w = gulf(), t = at(w, 0, 0, TRANSPORT_AIR);
    expect(w.air.has(t)).toBe(false); // airlift rules stay: no sorties for transports
    enqueue(w, { type: 'fly', unit: t, x: 40 * KM, y: 120 * KM, alt: 6000 }); run(w, 30);
    expect(w.fuel[t]).toBeLessThan(100); run(w, 50); expect(w.x[t]).toBe(40 * KM); expect(w.y[t]).toBe(120 * KM);
    w.fuel[t] = 0.5; enqueue(w, { type: 'fly', unit: t, x: 230 * KM, y: 50 * KM, alt: 6000 }); run(w, 2);
    expect(w.x[t]).toBe(40 * KM); expect(w.refusals.some((r) => r[2].startsWith('Not enough fuel'))).toBe(true);
    run(w, 60); expect(w.fuel[t]).toBeGreaterThan(50); // node 4 is an airfield of ours
  });
  it('Return to base sends a transport helicopter to the nearest place you hold', () => {
    const w = gulf(), h = put(w, 0, 70 * KM, 80 * KM, TRANSPORT_HELI); w.fuel[h] = 40;
    enqueue(w, { type: 'sortie', owner: 0, unit: h, mission: 3 }); run(w, 110);
    expect(w.x[h]).toBe(97 * KM); expect(w.y[h]).toBe(50 * KM); // the port is the nearest place of ours
    run(w, 60); expect(w.fuel[h]).toBeGreaterThan(40);
  });
});

describe('determinism', () => {
  it('saves and reloads mid-escort and mid-support with the same future', () => {
    const w = gulf(), b = at(w, 0, 0, BOMBER), g = at(w, 0, 0, FIGHTER), ours = put(w, 0, 60 * KM, 90 * KM, 2), j = at(w, 0, 0, CAS_JET);
    put(w, 1, 62 * KM, 90 * KM, 2);
    enqueue(w, { type: 'sortie', owner: 0, unit: b, mission: M_STRIKE, node: 2 });
    enqueue(w, { type: 'sortie', owner: 0, unit: g, mission: M_ESCORT, target: b });
    enqueue(w, { type: 'sortie', owner: 0, unit: j, mission: M_CAS, target: ours }); run(w, 200);
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); attachNav(r, w.nav!);
    expect(hashWorld(r)).toBe(hashWorld(w));
    run(w, 300); run(r, 300); expect(hashWorld(r)).toBe(hashWorld(w));
  });
});
