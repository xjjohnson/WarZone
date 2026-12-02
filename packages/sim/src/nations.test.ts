import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import {
  createWorld, enqueue, step, attachNav, snapshot, hashWorld, toSave, fromSave, encodeSave, decodeSave, MIGRATE, SAVE_V,
  ARCHETYPES, makePersonality, neededRatio, AGGRESSION, CAUTION, perceive, knowledgeOf, assess, drift, THINK_TICKS, DRIFT_MAX, STALE_TICKS, type World, type Knowledge, type Sighting,
} from './index.js';
import { tablesOf } from './ai/knowledge.js';
import { garrisonSlots } from './ai/operations.js';

const KM = 1000, ARMOUR = 1, FOOT = 2;
const run = (w: World, n: number): void => { for (let t = 0; t < n; t++) step(w); };
/** A 300 km road: nodes every 10 km. State 1 (nation 0 holds it) is the first 255 km, state 2 (nation 1 holds it) the rest. */
function world(seed = 1): World {
  const g = makeGraph(Array.from({ length: 31 }, (_, i) => [i * 10 * KM, 0] as [number, number]), Array.from({ length: 30 }, (_, i) => ({ a: i, b: i + 1 })));
  for (let i = 0; i < 31; i++) g.nodeState[i] = i * 10 <= 255 ? 1 : 2;
  const adj = buildAdjacency(g), w = createWorld(seed);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl), stateAt: (x: number) => (x <= 255 * KM ? 1 : 2) }));
  enqueue(w, { type: 'hold', owner: 0, state: 1, held: true }); enqueue(w, { type: 'hold', owner: 1, state: 2, held: true });
  enqueue(w, { type: 'spawnAt', owner: 0, node: 0, kind: ARMOUR }); // nation 0's own column
  return w;
}
const spawn = (w: World, node: number, kind: number, n = 1): void => { for (let k = 0; k < n; k++) enqueue(w, { type: 'spawnAt', owner: 1, node, kind }); };
const kn = (w: World): Knowledge => knowledgeOf(w, 0);
const V = tablesOf().value, VA = V[ARMOUR] as number, VF = V[FOOT] as number;

describe('personalities', () => {
  it('are a pure function of seed, nation and archetype, and archetypes differ as designed', () => {
    expect(makePersonality(7, 3, 0)).toEqual(makePersonality(7, 3, 0));
    expect(makePersonality(7, 3, 0)).not.toEqual(makePersonality(7, 4, 0));
    const avg = (arch: number, trait: number): number => { let s = 0; for (let n = 0; n < 40; n++) s += makePersonality(1, n, arch)[trait] as number; return s / 40; };
    expect(avg(0, AGGRESSION)).toBeGreaterThan(avg(2, AGGRESSION) + 0.4); // Hawk vs Fortress
    expect(avg(2, CAUTION)).toBeGreaterThan(avg(0, CAUTION) + 0.4);
    for (const t of [makePersonality(1, 1, 5), makePersonality(1, 2, 5)]) for (const v of t) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    expect(ARCHETYPES.length).toBe(6);
  });
  it('the ratio each wants before attacking is about 0.9 for a Hawk, 1.4 for an Opportunist and 2.5 for a Fortress', () => {
    const r = (arch: number): number => { let s = 0; for (let n = 0; n < 40; n++) s += neededRatio(makePersonality(1, n, arch)); return s / 40; };
    expect(r(0)).toBeGreaterThan(0.8); expect(r(0)).toBeLessThan(1.3);
    expect(r(1)).toBeGreaterThan(1.2); expect(r(1)).toBeLessThan(1.7);
    expect(r(2)).toBeGreaterThan(2.2); expect(r(2)).toBeLessThan(2.8);
    expect(r(0)).toBeLessThan(r(1)); expect(r(1)).toBeLessThan(r(2));
  });
  it('drift stays near where a nation started', () => {
    const w = world(); enqueue(w, { type: 'nation', nation: 1, archetype: 0 }); step(w);
    const a = w.nations.get(1)!, start = a.t[CAUTION] as number;
    for (let k = 0; k < 50; k++) drift(w, 1, CAUTION, 0.1);
    expect(Math.abs((a.t[CAUTION] as number) - start)).toBeLessThanOrEqual(DRIFT_MAX + 1e-9);
    for (let k = 0; k < 50; k++) drift(w, 1, CAUTION, -0.1);
    expect(Math.abs((a.t[CAUTION] as number) - start)).toBeLessThanOrEqual(DRIFT_MAX + 1e-9);
  });
});

describe('perceived strength', () => {
  const sight = (over: Partial<Sighting>): Sighting => ({ x: 0, y: 0, age: 0, level: 3, cat: -1, kind: ARMOUR, nation: 1, ...over });
  const know = (sightings: Sighting[]): Knowledge => ({ me: 0, tick: 0, nations: [0, 1], mine: [], ownPower: 10, sightings, tables: tablesOf(), places: [], allyPower: new Map(), own: { units: [], places: [], funds: 0, depots: [], techOptions: [], researching: false, taxRate: 1, broke: false }, diplo: { treaties: [], wars: [], grudge: new Map(), breakers: new Map(), step: new Map(), lastDeal: new Map(), gap: new Map(), ratio: new Map(), tick: 0 } });
  it('reads exactly what it has identified, and a band for what it has only classified or detected', () => {
    const t = tablesOf();
    const exact = perceive(know([sight({}), sight({})]), 1, 0.5);
    expect(exact.low).toBeCloseTo(2 * VA); expect(exact.high).toBeCloseTo(2 * VA); expect(exact.perceived).toBeCloseTo(2 * VA);
    const cls = perceive(know([sight({ level: 2, cat: 2, kind: -1 })]), 1, 0.5);
    expect(cls.low).toBeCloseTo((t.cat[2] as [number, number])[0]); expect(cls.high).toBeCloseTo((t.cat[2] as [number, number])[1]);
    const blip = perceive(know([sight({ level: 1, cat: -1, kind: -1 })]), 1, 0.5);
    expect(blip.high).toBeGreaterThan(blip.low);
    expect(blip.high).toBeGreaterThan(cls.high); // a bare blip is vaguer than a category
  });
  it('cautious nations read the top of the band and reckless ones the midpoint', () => {
    const k = know([sight({ level: 1, cat: -1, kind: -1 }), sight({ level: 1, cat: -1, kind: -1 })]);
    const c = perceive(k, 1, 1), r = perceive(k, 1, 0), m = perceive(k, 1, 0.5);
    expect(c.perceived).toBeCloseTo(c.high);
    expect(r.perceived).toBeCloseTo((r.low + r.high) / 2);
    expect(m.perceived).toBeCloseTo(m.high - 0.5 * 0.5 * (m.high - m.low));
    expect(c.perceived).toBeGreaterThan(r.perceived);
  });
  it('a stale contact lowers the floor of the band, not the ceiling; a distant slow unit is not in reach', () => {
    const fresh = perceive(know([sight({})]), 1, 0.5), old = perceive(know([sight({ age: STALE_TICKS / 2 })]), 1, 0.5);
    expect(old.high).toBeCloseTo(fresh.high); expect(old.low).toBeCloseTo(fresh.low / 2);
    const k = { ...know([sight({ kind: FOOT, x: 400 * KM }), sight({ kind: ARMOUR, x: 400 * KM })]), mine: [[0, 0]] as [number, number][] };
    expect(perceive(k, 1, 0.5).high).toBeCloseTo(VA); // the armour can arrive within a day, the foot patrol cannot
  });
  it('end to end: a nation sees units in the state it holds and its reading matches the truth', () => {
    const w = world(); spawn(w, 5, ARMOUR, 2); spawn(w, 8, FOOT, 3); run(w, 8);
    const p = perceive(kn(w), 1, 0.5);
    expect(p.seen).toBe(5);
    expect(p.high).toBeCloseTo(2 * VA + 3 * VF); expect(p.low).toBeCloseTo(p.high, 0); // home awareness identifies at reputation 70
  });
  it('with reputation falling the reading turns into a band that still holds the truth', () => {
    const w = world(); enqueue(w, { type: 'reputation', nation: 0, state: 1, value: 45 }); spawn(w, 5, FOOT, 6); run(w, 8);
    const p = perceive(kn(w), 1, 0.5), truth = 6 * VF;
    expect(p.seen).toBe(6);
    expect(p.low).toBeLessThanOrEqual(truth + 1e-9); expect(p.high).toBeGreaterThan(truth); expect(p.high).toBeGreaterThan(p.low);
  });
  it('NO GROUND TRUTH: hidden strength changes nothing the nation reads', () => {
    const a = world(), b = world();
    spawn(a, 4, ARMOUR, 1); spawn(b, 4, ARMOUR, 1);
    spawn(b, 28, ARMOUR, 6); spawn(b, 27, FOOT, 9); // a big hidden build-up in its own land, far from anyone's sensors
    run(a, 8); run(b, 8);
    const ka = kn(a), kb = kn(b);
    expect(kb.sightings).toEqual(ka.sightings);
    expect(perceive(kb, 1, 0.5)).toEqual(perceive(ka, 1, 0.5));
    expect(assess(a, 0).size).toBe(0); // not a computer nation
    enqueue(a, { type: 'nation', nation: 0, archetype: 2 }); enqueue(b, { type: 'nation', nation: 0, archetype: 2 }); step(a); step(b);
    expect([...assess(b, 0)]).toEqual([...assess(a, 0)]);
    // and what is visible does change it
    spawn(b, 6, ARMOUR, 3); run(b, 8);
    expect(perceive(kn(b), 1, 0.5).high).toBeGreaterThan(perceive(ka, 1, 0.5).high);
  });
  it('a place the AI took gets its Required presence in foot units, and is filled before the quiet places', () => {
    const own = (node: number, tier: number, unrest?: number, need = 25) => ({ node, x: node * 1000, y: 0, tier, levels: [], building: false, queued: 0, integrity: 100, unrest, need });
    const k = { own: { places: [own(1, 0), own(2, 1), own(3, 2, 40, 25), own(4, 1, 60, 75)] }, places: [] } as unknown as Knowledge;
    const slots = garrisonSlots(k, { target: -1, war: false, mobilized: false, enemies: [] });
    expect(slots.find((s) => s.node === 3)?.cap).toBe(1); // a small town taken: one foot unit
    expect(slots.find((s) => s.node === 4)?.cap).toBe(3); // a city taken: 75 points, three units
    expect(slots.slice(0, 2).every((s) => s.taken)).toBe(true);
    expect(slots.find((s) => s.node === 2)?.cap).toBe(1); // a quiet city stays as before
  });
  it('the AI source files cannot reach the world: only knowledge.ts may import it', () => {
    const dir = new URL('./ai/', import.meta.url);
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts'))) {
      const src = readFileSync(new URL(f, dir), 'utf8');
      const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1] as string);
      if (f === 'knowledge.ts') continue;
      for (const i of imports) expect(['./personality.js', './perception.js', './utility.js', './ladder.js', './operations.js', './diplomacy.js', '../rng.js']).toContain(i);
      expect(src).not.toMatch(/\bw\.(x|y|owner|str|contacts|places)\b/);
    }
  });
});

describe('the strategic think and the saved nations', () => {
  it('every computer nation assesses the others each 30 game minutes, and a cautious one reads the neighbour higher', () => {
    const w = world(); enqueue(w, { type: 'nation', nation: 0, archetype: 2 }); spawn(w, 5, FOOT, 6);
    enqueue(w, { type: 'reputation', nation: 0, state: 1, value: 45 });
    run(w, THINK_TICKS + 8);
    const a = w.assessed.get(0)!.get(1)!;
    expect(a.seen).toBe(6);
    // same knowledge read as a reckless nation gives less
    const reckless = perceive(kn(w), 1, 0);
    expect(a.perceived).toBeGreaterThan(reckless.perceived);
    expect(a.ratio).toBeCloseTo(kn(w).ownPower / a.perceived);
  });
  it('is deterministic, saves round-trip with nations and v20 saves migrate', () => {
    const mk = (): World => { const w = world(5); enqueue(w, { type: 'nation', nation: 0, archetype: 5 }); enqueue(w, { type: 'nation', nation: 1, archetype: 0 }); spawn(w, 5, ARMOUR, 2); run(w, THINK_TICKS + 20); return w; };
    const a = mk(), b = mk();
    expect(hashWorld(a)).toBe(hashWorld(b));
    const r = fromSave(decodeSave(encodeSave(toSave(a)))); r.nav = a.nav;
    expect(hashWorld(r)).toBe(hashWorld(a));
    expect(r.nations.get(0)!.t).toEqual(a.nations.get(0)!.t);
    const old = toSave(a) as unknown as Record<string, unknown>; old.v = 20; delete old.nations;
    expect(fromSave(old as never).nations.size).toBe(0);
    expect(MIGRATE[20]).toBeDefined(); expect(SAVE_V).toBeGreaterThanOrEqual(21);
  });
  it('the player threat meter lists each other nation with a capability band, and no intelligence reads as zero contacts', () => {
    const w = world(); spawn(w, 5, ARMOUR, 2); run(w, 8);
    const c = snapshot(w, 0).capability;
    expect(c.slice(0, 4)).toEqual([1, 2 * VA, 2 * VA, 2]);
    const w0 = world(); step(w0); const none = snapshot(w0, 0).capability; expect(none.slice(3, 4)).toEqual([0]);
    expect(snapshot(w, 1).capability.slice(0, 1)).toEqual([0]);
  });
});
