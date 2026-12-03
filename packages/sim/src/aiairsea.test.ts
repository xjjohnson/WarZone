// Computer nations with aircraft and ships (air and naval plan section 10): pure planning from a Knowledge, plus one run in the world.
import { describe, expect, it } from 'vitest';
import { planAirSea, MAX_ORDERS } from './ai/airsea.js';
import type { Posture, Order } from './ai/operations.js';
import { tablesOf } from './ai/knowledge.js';
import type { Knowledge, OwnUnit, OwnPlace, Sighting } from './ai/perception.js';

const CORE = 0, PORT = 4, FIGHTER = 7, BOMBER = 8, PATROL_BOAT = 10, CAS_JET = 32, FOOT = 2;
const place = (node: number, x: number, over: Partial<OwnPlace> = {}): OwnPlace => ({ node, x, y: 0, tier: CORE, levels: [1, 1, 0, 0, 0, 0, 1, 1], building: false, queued: 0, integrity: 100, need: 0, ...over });
const jet = (id: number, kind: number, over: Partial<OwnUnit> = {}): OwnUnit => ({ id, kind, x: 0, y: 0, node: 100, str: 100, moving: false, fallback: 30, fuel: 100, ammo: 100, air: { st: 0, m: 3, tgt: -1 }, ...over });
const unit = (id: number, kind: number, x: number, over: Partial<OwnUnit> = {}): OwnUnit => ({ id, kind, x, y: 0, node: -1, str: 100, moving: false, fallback: 30, fuel: 100, ammo: 100, ...over });
const sight = (id: number, x: number, over: Partial<Sighting> = {}): Sighting => ({ id, x, y: 0, age: 0, level: 3, cat: 1, kind: 1, nation: 1, ...over });
function know(units: OwnUnit[], sightings: Sighting[] = [], places: OwnPlace[] = [place(100, 0)], funds = 0): Knowledge {
  return {
    me: 0, tick: 0, nations: [0, 1], mine: [], ownPower: 400, sightings, tables: tablesOf(), allyPower: new Map(), show: undefined,
    places: [{ node: 900, x: 300000, y: 0, owner: 1, worth: 30, tier: CORE }, { node: 901, x: 200000, y: 50000, owner: 1, worth: 6, tier: PORT }],
    own: { units, places, funds, depots: [100], techOptions: [], researching: true, taxRate: 1, broke: false },
    diplo: { treaties: [], wars: [], grudge: new Map(), breakers: new Map(), step: new Map(), lastDeal: new Map(), gap: new Map(), ratio: new Map(), tick: 0 },
  };
}
const war: Posture = { target: 1, war: true, mobilized: true, enemies: [1] };
const peace: Posture = { target: -1, war: false, mobilized: false, enemies: [] };
const BOLD = [0.9, 0.2, 0.5, 0.5, 0.5, 0.5], CAUTIOUS = [0.2, 0.9, 0.5, 0.5, 0.5, 0.5], MID = [0.55, 0.4, 0.5, 0.5, 0.5, 0.5];
const of = (o: Order[], t: string): Order[] => o.filter((x) => x.t === t);
const sorties = (o: Order[], m: number): number[] => o.filter((x) => x.t === 'sortie' && x.mission === m).map((x) => (x as { unit: number }).unit);

describe('computer nations with aircraft', () => {
  it('builds an Air base at its core city once the basics stand and money is spare, and a Shipyard at its port', () => {
    const o = planAirSea(know([], [], [place(100, 0), place(101, 90000, { tier: PORT, levels: [] })], 600), MID, peace);
    expect(of(o, 'build').map((b) => (b as { structure: number }).structure).sort()).toEqual([2, 3]);
    expect(planAirSea(know([], [], [place(100, 0)], 40), MID, peace)).toEqual([]); // no spare money: nothing
  });
  it('trains a fighter where an Air base stands, never past its means', () => {
    const o = planAirSea(know([], [], [place(100, 0, { levels: [1, 1, 1] })], 600), MID, peace);
    expect(of(o, 'train')).toEqual([{ t: 'train', node: 100, kind: FIGHTER }]);
  });
  it('keeps a fighter on patrol over its capital while pressed, and nothing flies in peace', () => {
    expect(sorties(planAirSea(know([jet(5, FIGHTER)]), MID, war), 1)).toEqual([5]);
    expect(of(planAirSea(know([jet(5, FIGHTER)]), MID, peace), 'sortie')).toEqual([]);
    expect(sorties(planAirSea(know([jet(5, FIGHTER), jet(6, FIGHTER, { air: { st: 2, m: 1, tgt: -1 } })]), MID, war), 1)).toEqual([]); // one is already up
  });
  it('intercepts an enemy aircraft it sees near its places, not one far away or one of a nation it is not fighting', () => {
    expect(sorties(planAirSea(know([jet(5, FIGHTER), jet(6, FIGHTER)], [sight(70, 30000, { cat: 4 })]), MID, war), 6)).toEqual([5]);
    expect(sorties(planAirSea(know([jet(5, FIGHTER)], [sight(70, 200000, { cat: 4 })]), MID, war), 6)).toEqual([]);
    expect(sorties(planAirSea(know([jet(5, FIGHTER)], [sight(70, 30000, { cat: 4, nation: 2 })]), MID, war), 6)).toEqual([]);
  });
  it('sends close air support to its own units in a fight', () => {
    const o = planAirSea(know([jet(5, CAS_JET), unit(9, FOOT, 50000, { engaged: true })]), MID, war);
    expect(o).toContainEqual({ t: 'sortie', unit: 5, mission: 5, target: 9 });
  });
  it('a bold nation strikes a classified enemy far out; a cautious one only near its own places', () => {
    const far = [sight(70, 150000)];
    expect(sorties(planAirSea(know([jet(5, CAS_JET)], far), BOLD, war), 2)).toEqual([5]);
    expect(sorties(planAirSea(know([jet(5, CAS_JET)], far), CAUTIOUS, war), 2)).toEqual([]);
    expect(sorties(planAirSea(know([jet(5, CAS_JET)], [sight(70, 20000)]), CAUTIOUS, war), 2)).toEqual([5]);
    expect(sorties(planAirSea(know([jet(5, CAS_JET)], [sight(70, 150000, { level: 1 })]), BOLD, war), 2)).toEqual([]); // a blip is not enough
  });
  it('sends only aircraft that are refuelled, rearmed and fit', () => {
    expect(sorties(planAirSea(know([jet(5, FIGHTER, { fuel: 50 })]), MID, war), 1)).toEqual([]);
  });
  it('a bold nation bombs the enemy place nearest its capital', () => {
    const o = planAirSea(know([jet(5, BOMBER)]), BOLD, war);
    expect(o).toContainEqual({ t: 'sortie', unit: 5, mission: 2, node: 901 });
  });
  it('gives at most a few orders a pass', () => {
    const k = know([jet(1, CAS_JET), jet(2, CAS_JET), jet(3, CAS_JET), jet(4, CAS_JET)], [sight(70, 100000), sight(71, 110000), sight(72, 120000)]);
    expect(of(planAirSea(k, BOLD, war), 'sortie').length).toBeLessThanOrEqual(MAX_ORDERS + 1);
  });
});

describe('computer nations with ships', () => {
  const ship = (id: number, over: Partial<OwnUnit> = {}): OwnUnit => unit(id, PATROL_BOAT, 150000, { naval: 0, docked: 101, ...over });
  it('a bold nation at war bombards the enemy port, and with two ships blockades it', () => {
    expect(planAirSea(know([ship(5)]), BOLD, war)).toContainEqual({ t: 'naval', unit: 5, mission: 1, node: 901 });
    const o = of(planAirSea(know([ship(5), ship(6)]), BOLD, war), 'naval').map((x) => (x as { mission: number }).mission).sort();
    expect(o).toEqual([1, 2]);
  });
  it('a cautious nation keeps its ships in port, a trader never blockades, and a hurt ship goes home', () => {
    expect(of(planAirSea(know([ship(5)]), CAUTIOUS, war), 'naval')).toEqual([]);
    expect(of(planAirSea(know([ship(5), ship(6)]), [0.65, 0.2, 0.9, 0.5, 0.5, 0.5], war), 'naval').every((x) => (x as { mission: number }).mission !== 2)).toBe(true);
    expect(planAirSea(know([ship(5, { str: 30, docked: -1, naval: 1 })]), CAUTIOUS, war)).toContainEqual({ t: 'naval', unit: 5, mission: 3, node: -1 });
  });
  it('ships stay put in peace', () => { expect(of(planAirSea(know([ship(5)]), BOLD, peace), 'naval')).toEqual([]); });
});

describe('in the world', () => {
  it('a computer nation at war scrambles its fighter after an enemy bomber it sees coming, by the same rules as the player', async () => {
    const { createWorld, enqueue, step, attachNav, BOMBER: B, FIGHTER: F, M_STRIKE, M_INTERCEPT, M_PATROL } = await import('./index.js');
    const { makeGraph, buildAdjacency, findRoute } = await import('@frontline/data');
    const { declareWar } = await import('./nations.js');
    const KM = 1000, pts: [number, number][] = [[40 * KM, 50 * KM], [183 * KM, 50 * KM], [230 * KM, 50 * KM]];
    const g = makeGraph(pts, [{ a: 1, b: 2 }]); g.nodeKind[0] = 4; g.nodeKind[1] = 0; g.nodeKind[2] = 4;
    const adj = buildAdjacency(g), w = createWorld(3);
    attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }) as never);
    for (const [o, n] of [[0, 0], [1, 1], [1, 2]] as const) enqueue(w, { type: 'claim', owner: o, node: n });
    enqueue(w, { type: 'nation', nation: 1, archetype: 1 }); step(w); declareWar(w, 0, 1);
    enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: B }); step(w); const b = w.count - 1;
    enqueue(w, { type: 'spawnAt', owner: 1, node: 2, kind: F }); step(w); const f = w.count - 1;
    enqueue(w, { type: 'sortie', owner: 0, unit: b, mission: M_STRIKE, node: 1 });
    const seen = new Set<number>();
    for (let i = 0; i < 900; i++) { step(w); const m = w.air.get(f)?.m; if (m !== undefined && w.air.get(f)?.st !== 0) seen.add(m); }
    expect(seen.has(M_INTERCEPT) || seen.has(M_PATROL)).toBe(true); // it took off to defend: a patrol over its capital or an intercept
  });
});
