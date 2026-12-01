import { describe, expect, it } from 'vitest';
import { createWorld, enqueue, step, attachNav, placeAt, toSave, fromSave, encodeSave, decodeSave, hashWorld, buyWhy, placePrice, tierOf, priceOf, contactsOf, CORE, MID, SMALL, AIRFIELD, PORT, BASE, MIGRATE, type World, type SaveData } from './index.js';
import { makeGraph } from '@frontline/data';

// nodes: 0 Austin (core: state capital), 1 Corpus Christi (mid), 2 Lampasas (small), 3 an airfield, 4 a junction, 5 an army base; all in state 0
const KIND = [1, 1, 2, 4, 0, 6], POP = [960000, 317000, 7000, 0, 0, 0], FLAG = [1, 0, 0, 0, 0, 0];
function texas(): World {
  const pts: [number, number][] = [[0, 0], [100000, 0], [0, 100000], [50000, 0], [0, 50000], [-60000, 0]];
  const g = makeGraph(pts, [], pts.map(() => 100)), w = createWorld(1);
  attachNav(w, Object.assign(g, { nodeKind: Uint8Array.from(KIND), nodePop: Uint32Array.from(POP), nodeFlag: Uint8Array.from(FLAG), nodeState: new Uint8Array(6), stateAt: () => 0, adj: { start: new Uint32Array(7), edge: new Uint32Array(0) }, route: () => null }) as never);
  enqueue(w, { type: 'hold', owner: 1, state: 0, held: true });
  enqueue(w, { type: 'funds', owner: 0, value: 1000 });
  step(w);
  return w;
}
const unhappy = (w: World, node: number): void => { enqueue(w, { type: 'placeRep', nation: 1, node, value: 30 }); enqueue(w, { type: 'placeRep', nation: 0, node, value: 60 }); step(w); };

describe('place tiers (design 6.0c)', () => {
  it('core above 500,000 or a state capital, mid from 50,000, small below; sites by kind', () => {
    expect(tierOf(1, 2300000, 0)).toBe(CORE);
    expect(tierOf(2, 20000, 1)).toBe(CORE); // a small state capital is still core
    expect(tierOf(1, 317000, 0)).toBe(MID);
    expect(tierOf(2, 7000, 0)).toBe(SMALL);
    expect([tierOf(4, 0, 0), tierOf(3, 0, 0), tierOf(6, 0, 0), tierOf(0, 0, 0), tierOf(5, 0, 0)]).toEqual([AIRFIELD, PORT, BASE, -1, -1]);
  });
  it('holding a state gives its holder every place in it, but not junctions', () => {
    const w = texas();
    expect([0, 1, 2, 3, 5].map((n) => placeAt(w, n)?.owner)).toEqual([1, 1, 1, 1, 1]);
    expect(placeAt(w, 4)).toBeUndefined();
  });
  it('prices follow size, integrity and how much the locals like the buyer', () => {
    expect(priceOf(MID, 317000, 100, 50)).toBe(317);
    expect(priceOf(MID, 317000, 0, 50)).toBe(159); // a ruin sells at half price
    expect(priceOf(MID, 317000, 100, 100)).toBe(238); // a popular buyer gets a quarter off
    expect(priceOf(SMALL, 2000, 100, 50)).toBe(5); // at least $5M
    expect(priceOf(BASE, 0, 100, 50)).toBe(250);
  });
});

describe('buying and handing over places', () => {
  it('a mid city sells only when its locals like the buyer and have turned on their holder', () => {
    const w = texas();
    expect(buyWhy(w, 0, 1)).toMatch(/do not want you/); // abroad the locals start at 40
    enqueue(w, { type: 'placeRep', nation: 0, node: 1, value: 60 }); step(w);
    expect(buyWhy(w, 0, 1)).toMatch(/content with their holder/); // holder at its home 70
    unhappy(w, 1);
    expect(buyWhy(w, 0, 1)).toBeNull();
    const price = placePrice(w, 1, 0);
    enqueue(w, { type: 'buy', owner: 0, node: 1 }); step(w);
    expect(placeAt(w, 1)?.owner).toBe(0);
    expect(w.funds.get(0)).toBe(1000 - price); expect(w.funds.get(1)).toBe(price);
    expect(placeAt(w, 1)?.first).toBe(0); // lawful: no revolt back to the seller
  });
  it('core cities are never for sale, and the money must be there', () => {
    const w = texas(); unhappy(w, 0); unhappy(w, 5);
    expect(buyWhy(w, 0, 0)).toMatch(/never for sale/);
    enqueue(w, { type: 'buy', owner: 0, node: 0 }); step(w);
    expect(placeAt(w, 0)?.owner).toBe(1);
    enqueue(w, { type: 'funds', owner: 0, value: 100 }); step(w);
    expect(buyWhy(w, 0, 5)).toMatch(/costs \$\d+M/); // a military base
    enqueue(w, { type: 'buy', owner: 0, node: 5 }); step(w);
    expect(placeAt(w, 5)?.owner).toBe(1);
  });
  it('a holder can hand a place over for nothing', () => {
    const w = texas();
    enqueue(w, { type: 'cede', owner: 1, node: 2, to: 0 }); enqueue(w, { type: 'cede', owner: 0, node: 3, to: 1 }); step(w);
    expect(placeAt(w, 2)?.owner).toBe(0);
    expect(placeAt(w, 3)?.owner).toBe(1); // only its holder can give it away
  });
  it('a town with its own reputation sets what its locals tell within 15 km', () => {
    const w = texas();
    // an enemy (nation 0) armoured column 5 km from Lampasas, inside the state nation 1 holds
    enqueue(w, { type: 'spawn', owner: 0, x: 0, y: 95000, kind: 1 }); step(w);
    for (let i = 0; i < 10; i++) step(w);
    expect(contactsOf(w, 1).has(0)).toBe(true); // state reputation 70: seen
    const w2 = texas();
    enqueue(w2, { type: 'placeRep', nation: 1, node: 2, value: 0 }); // Lampasas hides it
    enqueue(w2, { type: 'spawn', owner: 0, x: 0, y: 95000, kind: 1 }); step(w2);
    for (let i = 0; i < 10; i++) step(w2);
    expect(contactsOf(w2, 1).has(0)).toBe(false);
  });
  it('funds and local reputation survive a save, and old saves gain an empty treasury', () => {
    const w = texas(); unhappy(w, 2);
    const r = fromSave(decodeSave(encodeSave(toSave(w))));
    expect(hashWorld(r)).toBe(hashWorld(w));
    expect(r.funds.get(0)).toBe(1000); expect(placeAt(r, 2)?.rep).toEqual({ 0: 60, 1: 30 });
    const old = { ...toSave(w), v: 11 } as Partial<SaveData>; delete old.funds;
    expect((MIGRATE[11] as (s: SaveData) => SaveData)(old as SaveData).funds).toEqual([]);
  });
});
