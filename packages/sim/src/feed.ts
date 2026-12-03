// The news feed (Phase 6.1 follow-up): routine things that happened to a nation, kept in order so the player can read them later.
// The Inbox bell is for what needs you now; this log is for everything else, including what happened while the app was closed.
// Saved with the game (older saves simply start an empty log), never read by the AI.
import type { World } from './world.js';

export const F_BUILT = 0, F_TRAINED = 1, F_RESEARCHED = 2, F_MISSION = 3, F_GAINED = 4, F_LOST = 5, F_BATTLE = 6;
/** One line of the log. `owner` is the nation it is about. Meaning of a and b per kind: built (structure, level), trained (unit kind), researched (tech), mission (money paid), gained (previous owner), lost (new owner), battle (1 won, 0 drawn, -1 lost; rounds fought). `node` is the place or -1; `x`,`y` are metres for a battle. */
export interface FeedItem { tick: number; kind: number; owner: number; node: number; a: number; b: number; x?: number; y?: number }
export const FEED_MAX = 300;

/** Add a line to the log. The newest is last. */
export function postFeed(w: World, kind: number, owner: number, node: number, a = 0, b = 0, x?: number, y?: number): void {
  const it: FeedItem = { tick: w.tick, kind, owner, node, a, b }; if (x !== undefined && y !== undefined) { it.x = x; it.y = y; }
  w.feed.push(it); if (w.feed.length > FEED_MAX) w.feed.splice(0, w.feed.length - FEED_MAX);
}

/** What the last tick already saw, so only changes become lines. Not saved: after a load the first tick just takes a reading. */
const seen = new WeakMap<World, { owner: Map<number, number>; end: number }>();
/** Places that changed hands and battles that ended since the last tick. */
export function feedTick(w: World): void {
  let s = seen.get(w); const fresh = !s;
  if (!s) { s = { owner: new Map(), end: w.battleEnds.reduce((m, e) => Math.max(m, e.id), 0) }; seen.set(w, s); }
  for (const [n, p] of w.places) {
    const was = s.owner.get(n); s.owner.set(n, p.owner);
    if (fresh || was === undefined || was === p.owner) continue;
    postFeed(w, F_GAINED, p.owner, n, was); postFeed(w, F_LOST, was, n, p.owner);
  }
  for (const e of w.battleEnds) {
    if (e.id <= s.end) continue; s.end = Math.max(s.end, e.id);
    for (const side of e.sides) {
      const others = e.sides.filter((q) => q !== side), foe = others.reduce((m, q) => m + q.alive, 0);
      postFeed(w, F_BATTLE, side.owner, -1, side.alive > 0 && foe === 0 ? 1 : side.alive === 0 && foe > 0 ? -1 : 0, e.rounds, e.x, e.y);
    }
  }
}
