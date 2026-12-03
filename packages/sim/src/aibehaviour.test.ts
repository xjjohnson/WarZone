import { describe, expect, it } from 'vitest';
import { plan, type Posture, type Order } from './ai/operations.js';
import { tablesOf } from './ai/knowledge.js';
import type { Knowledge, OwnUnit, Sighting } from './ai/perception.js';

const ARMOUR = 1, RECON = 3, CORE = 0;
const place = (node: number, x: number) => ({ node, x, y: 0, tier: CORE, levels: [1, 1, 1, 1, 0, 0, 1, 1], building: false, queued: 0, integrity: 100 });
const unit = (id: number, kind: number, x: number, over: Partial<OwnUnit> = {}): OwnUnit => ({ id, kind, x, y: 0, node: id, str: 100, moving: false, fallback: 30, ...over });
const sight = (x: number, over: Partial<Sighting> = {}): Sighting => ({ x, y: 0, age: 0, level: 3, cat: -1, kind: ARMOUR, nation: 1, ...over });
function know(units: OwnUnit[], sightings: Sighting[]): Knowledge {
  return {
    me: 0, tick: 0, nations: [0, 1], mine: [], ownPower: 400, sightings, tables: tablesOf(), allyPower: new Map(), show: undefined,
    places: [{ node: 900, x: 400000, y: 0, owner: 1, worth: 30, tier: CORE }, { node: 100, x: 0, y: 0, owner: 0, worth: 30, tier: CORE }],
    own: { units, places: [place(100, 0)], funds: 0, depots: [100], techOptions: [], researching: true, taxRate: 1, broke: false },
    diplo: { treaties: [], wars: [], grudge: new Map(), breakers: new Map(), step: new Map(), lastDeal: new Map(), gap: new Map(), ratio: new Map(), tick: 0 },
  };
}
const war: Posture = { target: 1, war: true, mobilized: true, enemies: [1] };
const moves = (o: Order[], unitId: number): number[] => o.filter((x) => x.t === 'move' && x.unit === unitId).map((x) => (x as { node: number }).node);
const tank = (id: number, x: number, over: Partial<OwnUnit> = {}): OwnUnit => unit(id, ARMOUR, x, over);

describe('computer nation behaviour in the field', () => {
  it('sends recon toward the enemy before the army marches when it has no contact', () => {
    const k = know([unit(10, RECON, 0), tank(11, 0), tank(12, 0), tank(13, 0), tank(14, 0)], []);
    const o = plan(k, [0.6, 0.4, 0.5, 0.5, 0.5, 0.5], war, 1);
    expect(moves(o, 10)).toEqual([900]);
    for (const id of [11, 12, 13, 14]) expect(moves(o, id)).not.toContain(900);
  });
  it('marches once it has contact on the target', () => {
    const k = know([unit(10, RECON, 0), tank(11, 0), tank(12, 0), tank(13, 0), tank(14, 0)], [sight(300000, { kind: RECON })]);
    k.ownPower = 4000;
    const o = plan(k, [0.9, 0.2, 0.5, 0.5, 0.5, 0.5], war, 1);
    expect(moves(o, 11)).toEqual([900]);
  });
  it('pulls the field army home when enemy contacts stand near its capital', () => {
    const k = know([tank(11, 50000, { node: 5 }), tank(12, 80000, { node: 6 })], [sight(30000)]);
    const o = plan(k, [0.6, 0.4, 0.5, 0.5, 0.5, 0.5], war, 1);
    expect(moves(o, 11)).toEqual([100]); expect(moves(o, 12)).toEqual([100]);
    expect(o.some((x) => x.t === 'move' && x.node === 900)).toBe(false);
  });
  it('falls back to the rally point when a column sees far more than it has', () => {
    const k = know([tank(11, 150000, { node: 5 })], [sight(152000), sight(153000), sight(154000), sight(151000)]);
    const o = plan(k, [0.6, 0.4, 0.5, 0.5, 0.5, 0.5], war, 1);
    expect(moves(o, 11)).toEqual([100]);
  });
});
