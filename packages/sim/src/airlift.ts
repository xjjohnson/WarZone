// Transports and bases (air and naval plan, chunk A3, Justin 2026-12-03: aircraft live at airfields, which is where they refuel).
// Transport helicopters and transport aircraft keep their airlift rules (transport.ts): they fly straight where they are sent and
// load or unload where they stand. On top of that they now burn fuel by the distance they fly, refuel and get mended only while they
// stand at a base of their owner's (a transport aircraft at an airfield, military base or Air base; a helicopter at any place you
// hold), and refuse a flight their tank cannot cover. A transport that runs dry in the air comes down where it is and waits there.
import type { World } from './world.js';
import { TRANSPORT_HELI, TRANSPORT_AIR, KINDS } from './nav.js';
import { burnPerM, REFUEL_PER_MIN, REPAIR_PER_MIN } from './supply.js';
import { burnMul } from './modules.js';
import { alive } from './combat.js';
import { baseOk, nearestBase, MEND_PER_MIN } from './sortie.js';
import { AIRFIELD_M } from './transport.js';

export const lifts = (kind: number): boolean => kind === TRANSPORT_HELI || kind === TRANSPORT_AIR;

const nx = (w: World, n: number): number => (w.nav ? (w.nav.nodeX[n] as number) : 0);
const ny = (w: World, n: number): number => (w.nav ? (w.nav.nodeY[n] as number) : 0);
const perM = (w: World, u: number): number => burnPerM(w.kind[u] as number, 0, 1) * burnMul(w, u);

/** Fuel burned for `m` metres flown; a transport that runs dry stops where it is. */
export function liftBurn(w: World, u: number, m: number): void {
  if (!lifts(w.kind[u] as number) || m <= 0) return;
  w.fuel[u] = Math.max(0, (w.fuel[u] as number) - perM(w, u) * m);
  if ((w.fuel[u] as number) <= 0) { w.tx[u] = w.x[u] as number; w.ty[u] = w.y[u] as number; }
}
/** How far the tank still reaches, in metres. */
export const liftReachM = (w: World, u: number): number => { const p = perM(w, u); return p > 0 ? (w.fuel[u] as number) / p : Infinity; };

/** Why a transport cannot fly to x, y now (its tank does not reach), or null. */
export function liftWhy(w: World, u: number, x: number, y: number): string | null {
  if (!lifts(w.kind[u] as number)) return null;
  const d = Math.hypot(x - (w.x[u] as number), y - (w.y[u] as number));
  if (d > liftReachM(w, u)) return `Not enough fuel: it reaches about ${Math.floor(liftReachM(w, u) / 1000)} km. Land it at ${w.kind[u] === TRANSPORT_HELI ? 'a place' : 'an airfield, base or Air base'} of yours to refuel.`;
  return null;
}

/** The base of its owner's the transport stands at (within AIRFIELD_M, not moving), or -1. */
export function liftBase(w: World, u: number): number {
  if (w.x[u] !== w.tx[u] || w.y[u] !== w.ty[u]) return -1;
  const k = w.kind[u] as number, owner = w.owner[u] as number, b = nearestBase(w, owner, k, w.x[u] as number, w.y[u] as number, false);
  return b >= 0 && baseOk(w, owner, b, k) && Math.hypot(nx(w, b) - (w.x[u] as number), ny(w, b) - (w.y[u] as number)) <= AIRFIELD_M ? b : -1;
}

/** Send a transport to its nearest base of the right kind (Return to base). Returns why it cannot (no base, or out of reach), or null once sent. */
export function liftHome(w: World, u: number): string | null {
  const k = w.kind[u] as number, b = nearestBase(w, w.owner[u] as number, k, w.x[u] as number, w.y[u] as number, false);
  if (b < 0) return `You hold no ${k === TRANSPORT_HELI ? 'place' : 'airfield, base or Air base'} it can land at.`;
  const why = liftWhy(w, u, nx(w, b), ny(w, b)); if (why) return why;
  w.tx[u] = nx(w, b); w.ty[u] = ny(w, b); w.node[u] = -1; w.routes[u] = null;
  return null;
}

/** Once a game minute: transports standing at a base of theirs refuel and are mended there. */
export function liftTick(w: World): void {
  if (w.tick % 10 !== 0) return;
  for (let u = 0; u < w.count; u++) {
    if (!lifts(w.kind[u] as number) || !alive(w, u) || (w.carrier[u] as number) >= 0 || !KINDS[w.kind[u] as number]) continue;
    if (liftBase(w, u) < 0) continue;
    w.fuel[u] = Math.min(100, (w.fuel[u] as number) + REFUEL_PER_MIN);
    w.parts[u] = Math.min(100, (w.parts[u] as number) + REPAIR_PER_MIN);
    if ((w.str[u] as number) < 100) w.str[u] = Math.min(100, (w.str[u] as number) + MEND_PER_MIN);
  }
}
