// Contact tracks (design: sensors S1, `docs/SENSORS-AND-COUNTERS.md` section 5). From a contact's velocity, work out
// what the player's card says: speed, heading, a guess at where it is going and how far it could have got since it
// was last seen. Everything here comes from what the nation's sensors saw, never from the true unit.
import { TICK_SECONDS } from './world.js';
import { IDENTIFIED, type Contact } from './sense.js';

/** A contact moving slower than this (km/h) is called not moving. */
export const MOVING_KMH = 3;
/** A destination guess must lie within this angle of the heading and this far ahead. */
export const DEST_CONE_DEG = 15, DEST_MAX_M = 150000;
/** How fast a contact of unknown speed could have moved on since it was seen, by category index (m/s): logistics, armour, infantry, recon, air, defence, naval, missile. */
export const CAT_MAX_MS = [20, 12, 2, 22, 250, 0, 17, 240];

export interface Track {
  /** Speed in km/h and heading in degrees clockwise from north (0 to 359); only when moving. */
  kmh: number; heading: number; moving: boolean;
  /** The nearest named place ahead, with metres to go and seconds to arrive at this speed; only at Identified. */
  dest?: { node: number; distM: number; etaS: number };
  /** Metres it could have travelled since it was last seen, by its category's top speed (0 for fixed sites), capped at 150 km. */
  reachM: number;
}

/** The track of a contact, or null when it has none (a single sighting, or reports that do not give positions). `places` are candidate [node, x, y] destinations. */
export function trackOf(c: Contact, nowTick: number, places: Iterable<readonly [number, number, number]>): Track | null {
  if (c.vx === undefined || c.vy === undefined) return null;
  const ms = Math.hypot(c.vx, c.vy) / TICK_SECONDS, kmh = ms * 3.6, moving = kmh >= MOVING_KMH;
  // compass heading: x is east and y is north in the game's metres
  const heading = moving ? (Math.round((Math.atan2(c.vx, c.vy) * 180) / Math.PI) + 360) % 360 : 0;
  const age = Math.max(0, nowTick - c.t) * TICK_SECONDS, cap = CAT_MAX_MS[c.cat] ?? 20;
  const t: Track = { kmh: Math.round(kmh), heading, moving, reachM: Math.min(150000, Math.round(age * (c.cat >= 0 ? cap : 20))) };
  if (moving && c.level >= IDENTIFIED) {
    // the place nearest the line of travel, not behind and not far to the side
    const hx = c.vx / Math.hypot(c.vx, c.vy), hy = c.vy / Math.hypot(c.vx, c.vy), cone = Math.cos((DEST_CONE_DEG * Math.PI) / 180);
    let best = -1, bd = DEST_MAX_M;
    for (const [node, px, py] of places) {
      const dx = px - c.x, dy = py - c.y, d = Math.hypot(dx, dy);
      if (d < 500 || d > bd || (dx * hx + dy * hy) / d < cone) continue;
      bd = d; best = node;
    }
    if (best >= 0) t.dest = { node: best, distM: Math.round(bd), etaS: Math.round(bd / Math.max(0.1, ms)) };
  }
  return t;
}
export const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;
export const compassOf = (deg: number): string => COMPASS[Math.round(deg / 45) % 8] as string;
