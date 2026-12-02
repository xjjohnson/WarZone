// Economy, part 4 (design 11.3): the market. Depot stock (Fuel, Ammo, Parts, Rations) can be bought and sold for money at a
// price that moves with trading: it falls by a factor of e for every MARKET_DEPTH points sold and rises the same way when
// bought, clamped to 0.3 to 3, and drifts back toward 1 every game hour (as the V1 market did). A fee is taken on every trade.
import type { World } from './world.js';

export const MARKET_DEPTH = 800, IDX_MIN = 0.3, IDX_MAX = 3, FEE = 0.1, DRIFT_PER_HOUR = 0.03;
/** Base price in millions per point at index 1: the same $0.2M a point as buying stock with restock, times a weight per resource. */
export const BASE_PRICE = [0.2, 0.3, 0.4, 0.12] as const;
const HOUR = 600;

export const newIndex = (): number[] => [1, 1, 1, 1];
/** Cost (buying, q > 0) or proceeds (selling, q < 0) in millions of |q| points of a resource, walking the price index as it fills, fee included. */
export function quote(idx: number, res: number, q: number): number {
  const base = (BASE_PRICE[res] ?? 0.2) * idx * MARKET_DEPTH;
  return q >= 0 ? base * (Math.exp(q / MARKET_DEPTH) - 1) * (1 + FEE) : base * (1 - Math.exp(q / MARKET_DEPTH)) * (1 - FEE);
}
export function tradeWhy(w: World, owner: number, node: number, res: number, qty: number): string | null {
  const d = w.depots.findIndex((x) => x[0] === owner && x[1] === node);
  if (d < 0) return 'No depot of yours there.';
  if (!(res >= 0 && res < 4) || !Number.isFinite(qty) || qty === 0) return 'Nothing to trade.';
  const stock = (w.depotStock[d] as number[])[res] as number;
  if (qty < 0 && stock < -qty) return 'The depot does not hold that much.';
  if (qty > 0 && stock + qty > 5000) return 'The depot would overflow.';
  if (qty > 0 && quote(w.market[res] as number, res, qty) > (w.funds.get(owner) ?? 0)) return 'Not enough money.';
  return null;
}
/** Buy or sell points at a depot; moves the price index. */
export function trade(w: World, owner: number, node: number, res: number, qty: number): void {
  const d = w.depots.findIndex((x) => x[0] === owner && x[1] === node), s = w.depotStock[d] as number[];
  const m = quote(w.market[res] as number, res, qty);
  w.funds.set(owner, (w.funds.get(owner) ?? 0) + (qty > 0 ? -m : m));
  s[res] = (s[res] as number) + qty;
  w.market[res] = Math.max(IDX_MIN, Math.min(IDX_MAX, (w.market[res] as number) * Math.exp(qty / MARKET_DEPTH)));
}
export function marketTick(w: World): void {
  if (w.tick % HOUR !== 0 || w.tick === 0) return;
  for (let k = 0; k < 4; k++) w.market[k] = (w.market[k] as number) + (1 - (w.market[k] as number)) * DRIFT_PER_HOUR;
}
