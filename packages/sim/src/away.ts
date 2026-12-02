// Away mode (design 4, chunk 7.3 groundwork): the world keeps running while the app is closed, on standing orders only.
// `catchUp` runs the missed time, `lookahead` runs a copy of the world forward and lists the moments worth a phone alert.
import { step, attachNav, type World } from './world.js';
import { toSave, fromSave } from './save.js';
import { setAway, atWar } from './nations.js';
import { MOBILIZATION, WAR, U_WAIT } from './ai/ladder.js';

/** Away caps in game hours the player can pick (design 4); the default is 12. Beyond the cap the world waits for the player. */
export const AWAY_CAPS_H = [8, 12, 24, 72] as const;
export const AWAY_CAP_DEFAULT_H = 12;
/** One tick is 6 game seconds: 600 ticks make an hour. */
export const TICKS_PER_HOUR = 600;

/** The ticks to run for `elapsedMs` of real time away at the game's 1:1 speed, within the cap (in hours). Zero when the clock is paused while closed. */
export function awayTicks(elapsedMs: number, capHours: number, live: boolean): number {
  if (!live || !(elapsedMs > 0)) return 0;
  return Math.floor(Math.min(elapsedMs / 3600000, capHours) * TICKS_PER_HOUR);
}

/** Run `ticks` of time that passed while the app was closed. Computer nations hold their fire against the player unless `attacksWhileAway` is on. `onSlice` is called after every `slice` ticks. */
export function catchUp(w: World, ticks: number, slice = 300, onSlice?: (done: number) => void): void {
  setAway(w, true);
  try {
    for (let i = 0; i < ticks; i++) { step(w); if (onSlice && (i + 1) % slice === 0) onSlice(i + 1); }
  } finally { setAway(w, false); }
}

export type AlertKind = 'assault' | 'lost' | 'ultimatum' | 'mobilize' | 'war' | 'contact';
/** One moment worth waking the player for: `tick` is the world tick it happens at. `node` is the place (or -1) and `nation` who it concerns (or -1). */
export interface AlertItem { tick: number; kind: AlertKind; node: number; nation: number }

/** Everything alert-worthy that is true of the world for one nation right now, keyed so the same thing is only reported once. */
export function alertKeys(w: World, me: number): Map<string, Omit<AlertItem, 'tick'>> {
  const out = new Map<string, Omit<AlertItem, 'tick'>>(), add = (kind: AlertKind, node: number, nation: number): void => { out.set(`${kind}:${node}:${nation}`, { kind, node, nation }); };
  for (const [n, p] of [...w.places].sort((a, b) => a[0] - b[0])) {
    if (p.owner === me && p.as) add('assault', n, p.as.by ?? -1);
    if (p.first === me && p.owner !== me) add('lost', n, p.owner);
  }
  for (const [key, pr] of [...w.ladder].sort((a, b) => a[0] - b[0])) {
    if (key % 65536 !== me) continue;
    const from = Math.floor(key / 65536);
    if (atWar(w, from, me)) add('war', -1, from);
    else if (pr.ult === U_WAIT) add('ultimatum', -1, from);
    else if (pr.step >= MOBILIZATION && pr.step < WAR) add('mobilize', -1, from);
  }
  for (const c of w.contacts.get(me)?.values() ?? []) if (c.owner >= 0 && c.owner !== me && atWar(w, me, c.owner)) { add('contact', -1, c.owner); break; }
  return out;
}

/**
 * Run a copy of the world forward `ticks` on standing orders (Away rules on) and return the new alert moments in order, found to within `slice` ticks.
 * The real world is never touched, so a wrong prediction (an order changed, an update) costs a missed or wrong alert and never a wrong game state.
 */
export function lookahead(w: World, me: number, ticks: number, slice = 30): AlertItem[] {
  const copy = fromSave(toSave(w)); if (w.nav) attachNav(copy, w.nav);
  const seen = new Set(alertKeys(copy, me).keys()), out: AlertItem[] = [];
  setAway(copy, true);
  for (let i = 0; i < ticks; i++) {
    step(copy);
    if ((i + 1) % slice !== 0) continue;
    for (const [k, v] of alertKeys(copy, me)) if (!seen.has(k)) { seen.add(k); out.push({ tick: copy.tick, ...v }); }
  }
  return out;
}
