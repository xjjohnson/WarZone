import { describe, expect, it } from 'vitest';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, hashWorld, toSave, fromSave, encodeSave, decodeSave } from './index.js';
import { quote, MARKET_DEPTH, FEE, tradeWhy, BASE_PRICE } from './market.js';

const HOUR = 600;
function world() {
  const g = makeGraph([0, 1].map((k) => [k * 50000, 0] as [number, number]), [{ a: 0, b: 1, speed: 80 }]);
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'funds', owner: 0, value: 1000 }); enqueue(w, { type: 'depot', owner: 0, node: 0 });
  step(w); return w;
}
describe('market', () => {
  it('prices follow the V1 curve: a trade of one depth moves the index by e, fee on top', () => {
    expect(quote(1, 0, 1)).toBeCloseTo(BASE_PRICE[0] * (1 + FEE), 3);
    expect(quote(1, 0, MARKET_DEPTH)).toBeCloseTo(BASE_PRICE[0] * MARKET_DEPTH * (Math.E - 1) * (1 + FEE), 3);
    expect(quote(1, 0, -MARKET_DEPTH)).toBeCloseTo(BASE_PRICE[0] * MARKET_DEPTH * (1 - 1 / Math.E) * (1 - FEE), 3);
    expect(quote(1, 0, 100)).toBeGreaterThan(-quote(1, 0, -100)); // buying costs more than selling pays
  });
  it('buying and selling move money, stock and the index; the index drifts back', () => {
    const w = world();
    const s0 = w.depotStock[0]![1]!, f0 = w.funds.get(0)!;
    enqueue(w, { type: 'trade', owner: 0, node: 0, res: 1, qty: 400 }); step(w);
    expect(w.depotStock[0]![1]).toBe(s0 + 400); expect(w.funds.get(0)).toBeLessThan(f0); expect(w.market[1]).toBeCloseTo(Math.exp(0.5), 3);
    const hi = w.market[1]!; for (let i = 0; i < 24 * HOUR; i++) step(w);
    expect(w.market[1]).toBeLessThan(hi); expect(w.market[1]).toBeGreaterThan(1);
    expect(tradeWhy(w, 0, 0, 1, -99999)).toMatch(/not hold/);
    expect(tradeWhy(w, 0, 5, 1, 10)).toMatch(/No depot/);
  });
  it('saves round-trip the index', () => {
    const w = world(); enqueue(w, { type: 'trade', owner: 0, node: 0, res: 2, qty: -300 }); step(w);
    const r = fromSave(decodeSave(encodeSave(toSave(w)))); expect(hashWorld(r)).toBe(hashWorld(w)); expect(r.market[2]).toBeLessThan(1);
  });
});
