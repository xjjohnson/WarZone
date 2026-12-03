// Air and naval build (air and naval plan, Justin 2026-12-03), tested on a small Gulf: our coast on the west with an airfield inland
// and a port on the shore, open water in the middle, and the enemy's port and airfield on the far shore.
import { describe, expect, it } from 'vitest';
import {
  createWorld, enqueue, step, attachNav, toSave, fromSave, encodeSave, decodeSave, hashWorld, snapshot, type World,
  FIGHTER, BOMBER, AWACS, DESTROYER, FRIGATE, CRUISER, PATROL_BOAT, SAM,
  PARKED, TAKEOFF, OUT, RETURN, M_STRIKE, M_PATROL, M_REBASE, LOW, HIGH, TAKEOFF_TICKS, LANDING_TICKS, PASSES, SAM_LOW_M,
  N_BOMBARD, N_BLOCKADE, N_PORT, BLOCKADE_TAX, SHIP_RANGES, capacityOf, runwayOf, harbourLevel, dockedAt, echName,
} from './index.js';
import { makeGraph, buildAdjacency, findRoute, makeSea, setWater, isWater, nearestWater, seaRoute } from '@frontline/data';
import { declareWar } from './nations.js';
import { placeTax } from './economy.js';

const KM = 1000;
/** Nodes: 0 our airfield, 1 our port, 2 enemy port, 3 enemy airfield, 4 our second airfield. Water from x = 100 km to x = 180 km. */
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
const ship = (w: World, owner: number, x: number, y: number, kind: number): number => { enqueue(w, { type: 'spawn', owner, x, y, kind }); step(w); return w.count - 1; };

describe('aircraft are based at airfields', () => {
  it('a new fighter at an airfield is parked there with that airfield as home', () => {
    const w = gulf(), f = at(w, 0, 0, FIGHTER);
    expect(w.air.get(f)?.home).toBe(0); expect(w.air.get(f)?.st).toBe(PARKED); expect(w.alt[f]).toBe(0);
    expect(capacityOf(w, 0, FIGHTER)).toBe(4);
    expect(snapshot(w, 0).air.home[snapshot(w, 0).id.indexOf(f)]).toBe(0);
  });
  it('a bomber strike: take off, one pass on the enemy port, fly home, land, refuel and rearm', () => {
    const w = gulf(), b = at(w, 0, 0, BOMBER);
    enqueue(w, { type: 'sortie', owner: 0, unit: b, mission: M_STRIKE, node: 2 }); run(w, 2);
    expect(w.air.get(b)?.st).toBe(TAKEOFF); expect(w.x[b]).toBe(40 * KM);
    run(w, TAKEOFF_TICKS); expect(w.air.get(b)?.st).toBe(OUT);
    let hit = -1; for (let i = 0; i < 300 && hit < 0; i++) { step(w); if ((w.places.get(2)?.integrity ?? 100) < 100) hit = i; }
    expect(hit).toBeGreaterThan(0); // one pass when it got there
    const after = w.places.get(2)!.integrity; expect(w.air.get(b)?.st).toBe(RETURN);
    run(w, 200); expect(w.places.get(2)!.integrity).toBeGreaterThanOrEqual(after); // a single pass, not a siege (the town only mends)
    run(w, LANDING_TICKS + 100); expect(w.air.get(b)?.st).toBe(PARKED); expect(w.x[b]).toBe(40 * KM);
    const fuel = w.fuel[b] as number, ammo = w.ammo[b] as number; expect(ammo).toBeLessThan(100);
    run(w, 200); expect(w.fuel[b]).toBeGreaterThan(fuel - 0.01); expect(w.ammo[b]).toBeGreaterThan(ammo);
    expect(w.sortieLog.some((r) => r.unit === b && r.text.includes('Bombing run'))).toBe(true);
  });
  it('a bombed runway shuts take-offs; a damaged one doubles the time', () => {
    const w = gulf(), f = at(w, 0, 0, FIGHTER);
    w.places.get(0)!.integrity = 10; expect(runwayOf(w, 0, FIGHTER)).toBe(0);
    enqueue(w, { type: 'sortie', owner: 0, unit: f, mission: M_PATROL, x: 120 * KM, y: 50 * KM }); run(w, 2);
    expect(w.air.get(f)?.st).toBe(PARKED); expect(w.refusals.some((r) => r[2].includes('runway'))).toBe(true);
    w.places.get(0)!.integrity = 40;
    enqueue(w, { type: 'sortie', owner: 0, unit: f, mission: M_PATROL, x: 120 * KM, y: 50 * KM }); run(w, 2);
    expect(w.air.get(f)?.t).toBeGreaterThan(TAKEOFF_TICKS * 1.5);
  });
  it('a patrol fights a few short passes, then goes home to rearm', () => {
    const w = gulf(), f = at(w, 0, 0, FIGHTER), e = at(w, 1, 3, BOMBER);
    enqueue(w, { type: 'sortie', owner: 1, unit: e, mission: 0, x: 130 * KM, y: 50 * KM, band: HIGH });
    enqueue(w, { type: 'sortie', owner: 0, unit: f, mission: M_PATROL, x: 120 * KM, y: 50 * KM }); run(w, 400);
    const passes = w.sortieLog.filter((r) => r.unit === f && r.text.startsWith('Air-to-air')).length;
    expect(passes).toBeGreaterThan(0); expect(passes).toBeLessThanOrEqual(PASSES[FIGHTER] as number);
    expect(w.str[e]).toBeLessThan(100);
  });
  it('turns home at the Bingo line, and a dry aircraft goes down', () => {
    const w = gulf(), f = at(w, 0, 0, FIGHTER);
    w.fuel[f] = 12; enqueue(w, { type: 'fly', unit: f, x: 175 * KM, y: 140 * KM, alt: 9000 }); run(w, TAKEOFF_TICKS + 80);
    expect(w.air.get(f)?.st).toBe(RETURN); expect(w.sortieLog.some((r) => r.text.startsWith('Bingo'))).toBe(true);
    const g = at(w, 0, 0, FIGHTER);
    enqueue(w, { type: 'fly', unit: g, x: 175 * KM, y: 140 * KM, alt: 9000 }); run(w, TAKEOFF_TICKS + 20);
    expect(w.air.get(g)?.st).toBe(OUT); w.fuel[g] = 0.001; run(w, 3);
    expect(w.str[g]).toBe(0); expect(w.sortieLog.some((r) => r.unit === g && r.lost)).toBe(true);
  });
  it('a flight to another airfield of yours rebases there', () => {
    const w = gulf(), f = at(w, 0, 0, FIGHTER);
    enqueue(w, { type: 'fly', unit: f, x: 40 * KM, y: 120 * KM, alt: 9000 }); run(w, 2);
    expect(w.air.get(f)?.m).toBe(M_REBASE);
    run(w, TAKEOFF_TICKS + LANDING_TICKS + 100); expect(w.air.get(f)?.home).toBe(4); expect(w.air.get(f)?.st).toBe(PARKED);
  });
  it('aircraft parked on a base are hit by a strike on it; hardened shelters halve that', () => {
    const hurt = (shelters: boolean): number => {
      const w = gulf(), b = at(w, 0, 0, BOMBER), f = at(w, 1, 3, FIGHTER);
      if (shelters) w.places.get(3)!.b = [0, 0, 3];
      enqueue(w, { type: 'sortie', owner: 0, unit: b, mission: M_STRIKE, node: 3 });
      for (let i = 0; i < 700 && !w.sortieLog.some((r) => r.unit === b); i++) step(w);
      return 100 - (w.str[f] as number);
    };
    const open = hurt(false), hard = hurt(true);
    expect(open).toBeGreaterThan(0); expect(hard).toBeGreaterThan(0); expect(hard).toBeLessThan(open * 0.7);
  });
  it('a Low flyer slips under a SAM until it is inside 20 km', () => {
    const shot = (band: number, x: number): number => {
      const w = gulf(), f = at(w, 0, 0, FIGHTER); at(w, 1, 3, SAM); w.x[w.count - 1] = 150 * KM; w.tx[w.count - 1] = 150 * KM;
      enqueue(w, { type: 'sortie', owner: 0, unit: f, mission: 0, x, y: 50 * KM, band }); run(w, TAKEOFF_TICKS + 60);
      return 100 - (w.str[f] as number);
    };
    expect(SAM_LOW_M).toBe(20000);
    expect(shot(HIGH, 110 * KM)).toBeGreaterThan(0); // 40 km from the SAM, seen and hit
    expect(shot(LOW, 110 * KM)).toBe(0); // the same spot, Low: under the radar horizon
  });
});

describe('ships, harbours and fleets', () => {
  it('ship sight and reach come from one table', () => {
    expect(SHIP_RANGES[DESTROYER]?.sight).toBe(40000); expect(SHIP_RANGES[CRUISER]?.sight).toBe(60000);
    expect(SHIP_RANGES[CRUISER]?.sea).toBe(100000);
  });
  it('a destroyer fights a frigate 55 km off only when something of its side sees it (an AWACS)', () => {
    const fight = (awacs: boolean): number => {
      const w = gulf(), d = ship(w, 0, 110 * KM, 50 * KM, DESTROYER), f = ship(w, 1, 165 * KM, 50 * KM, FRIGATE);
      enqueue(w, { type: 'sail', unit: f, x: 165 * KM, y: 145 * KM }); // an AWACS picks out ships that move
      if (awacs) { const a = at(w, 0, 0, AWACS); enqueue(w, { type: 'sortie', owner: 0, unit: a, mission: 0, x: 120 * KM, y: 70 * KM }); }
      run(w, 600); void d; return 100 - (w.str[f] as number);
    };
    expect(fight(false)).toBe(0);
    expect(fight(true)).toBeGreaterThan(0);
  });
  it('ships burn fuel at sea and refuel when docked at a harbour', () => {
    const w = gulf(), s = ship(w, 0, 110 * KM, 50 * KM, PATROL_BOAT);
    enqueue(w, { type: 'sail', unit: s, x: 170 * KM, y: 140 * KM }); run(w, 800);
    const low = w.fuel[s] as number; expect(low).toBeLessThan(100);
    enqueue(w, { type: 'naval', owner: 0, unit: s, mission: N_PORT, node: -1 }); run(w, 1200);
    expect(dockedAt(w, s)).toBe(1); expect(w.fuel[s]).toBeGreaterThan(low);
  });
  it('a level 1 port refuels a cruiser but cannot rearm it; a Shipyard 3 can', () => {
    const rearm = (yard: number): number => {
      const w = gulf(); if (yard) w.places.get(1)!.b = [0, 0, 0, yard];
      const c = ship(w, 0, 97 * KM, 50 * KM, CRUISER); w.ammo[c] = 10; run(w, 100); return w.ammo[c] as number;
    };
    expect(harbourLevel(gulf(), 1)).toBe(1);
    expect(rearm(0)).toBe(10); expect(rearm(3)).toBeGreaterThan(10);
  });
  it('a blockade off an enemy port halves its taxes while the warship stays', () => {
    const w = gulf(), d = ship(w, 0, 150 * KM, 50 * KM, DESTROYER), full = placeTax(w, 2);
    enqueue(w, { type: 'naval', owner: 0, unit: d, mission: N_BLOCKADE, node: 2 }); run(w, 600);
    expect(placeTax(w, 2)).toBeCloseTo(full * BLOCKADE_TAX, 5);
    const sp = snapshot(w, 0); expect(sp.bases.length).toBeGreaterThan(0);
  });
  it('a cruiser bombards an enemy port from the sea', () => {
    const w = gulf(), c = ship(w, 0, 120 * KM, 50 * KM, CRUISER);
    enqueue(w, { type: 'naval', owner: 0, unit: c, mission: N_BOMBARD, node: 2 }); run(w, 900);
    expect(w.places.get(2)!.integrity).toBeLessThan(100); expect(w.ammo[c]).toBeLessThan(100);
  });
  it('bombard and blockade need a war', () => {
    const w = gulf(); w.wars.clear(); const c = ship(w, 0, 120 * KM, 50 * KM, CRUISER);
    enqueue(w, { type: 'naval', owner: 0, unit: c, mission: N_BOMBARD, node: 2 }); run(w, 2);
    expect(w.naval.has(c)).toBe(false); expect(w.refusals.some((r) => r[2].includes('not at war'))).toBe(true);
  });
});

describe('air and sea groups', () => {
  it('fighters parked together form a Flight, ships lying together a Flotilla', () => {
    const w = gulf(), a = at(w, 0, 0, FIGHTER), b = at(w, 0, 0, FIGHTER);
    enqueue(w, { type: 'group', owner: 0, units: [a, b], ech: 1 }); run(w, 1);
    const f = [...w.forms.values()][0]!; expect(echName(f)).toBe('Flight');
    const s1 = ship(w, 0, 120 * KM, 50 * KM, DESTROYER), s2 = ship(w, 0, 121 * KM, 50 * KM, FRIGATE);
    enqueue(w, { type: 'group', owner: 0, units: [s1, s2], ech: 1 }); run(w, 1);
    const g = [...w.forms.values()].find((x) => x.units.includes(s1))!; expect(echName(g)).toBe('Flotilla');
    enqueue(w, { type: 'group', owner: 0, units: [a, s1], ech: 1 }); run(w, 1);
    expect(w.refusals.length).toBeGreaterThan(0);
  });
});

describe('determinism', () => {
  it('saves and reloads mid-sortie and mid-blockade with the same hash and the same future', () => {
    const w = gulf(), b = at(w, 0, 0, BOMBER), d = ship(w, 0, 150 * KM, 50 * KM, DESTROYER);
    enqueue(w, { type: 'sortie', owner: 0, unit: b, mission: M_STRIKE, node: 2 });
    enqueue(w, { type: 'naval', owner: 0, unit: d, mission: N_BLOCKADE, node: 2 }); run(w, 150);
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); attachNav(r, w.nav!);
    expect(hashWorld(r)).toBe(hashWorld(w));
    run(w, 300); run(r, 300); expect(hashWorld(r)).toBe(hashWorld(w));
  });
});
