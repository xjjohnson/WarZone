// Living city (design chunk 4B.4): ambient actors for the compound scene. Everything here is a pure function of the sim state
// and a clock, so counts follow the state in tests and nothing in it ever feeds back into the simulation.
import { footOf } from './art.js';

export interface LifeItem { s: number; x: number; y: number; hp: number }
export interface LifeInput {
  size: number; items: LifeItem[];
  /** Garrison points and their full strength (assault.ts), units waiting at the gate, queued units and whether something is being built. */
  garrison: number; garMax: number; parked: number; queued: number; building: boolean;
  /** Place Integrity 0 to 100. */
  integrity: number;
  /** Game seconds, for day and night. */
  clock: number;
  /** The assault in progress: the post under attack (0 Gate, 1 Walls, 2 Defences, 3 Inner ring, 4 Command post), the attack power and the phase, or null. */
  assault: { front: number; att: number; phase: number } | null;
}
export type ActorKind = 'soldier' | 'guard' | 'worker' | 'vehicle' | 'smoke' | 'fire' | 'flash' | 'radar';
/** An actor in tile coordinates (x right, y down, fractions allowed) with a facing and a phase for its animation. */
export interface Actor { kind: ActorKind; x: number; y: number; hd: number; ph: number; z?: number }

/** Counts per kind, capped so the whole scene stays under MAX_ACTORS (design acceptance: 150 actors hold the frame budget). */
export const MAX_ACTORS = 150;
const BARRACKS = 0, MOTOR = 1, DEPOT = 13, COMMAND = 8, RADAR = 12, LAB = 7, AIR = 2;
export function actorCounts(i: LifeInput): Record<ActorKind, number> {
  const share = i.garMax > 0 ? Math.min(1, i.garrison / i.garMax) : 0;
  const damaged = i.items.filter((x) => x.hp < 40).length, burning = i.items.filter((x) => x.hp < 20).length;
  const c: Record<ActorKind, number> = {
    soldier: i.size ? Math.min(40, Math.ceil(i.garrison / 3)) : 0,
    guard: i.size ? Math.min(8, 2 + Math.round(share * 6)) : 0,
    worker: i.size ? (i.building ? 5 : i.queued > 0 ? 3 : i.items.length ? 1 : 0) : 0,
    vehicle: Math.min(12, i.parked + (i.items.some((x) => x.s === MOTOR) ? 1 : 0)),
    smoke: damaged + (i.integrity < 50 ? 2 : 0), fire: burning + (i.integrity < 25 ? 1 : 0),
    flash: i.assault ? Math.min(12, 3 + Math.round(i.assault.att / 12)) : 0,
    radar: i.items.filter((x) => x.s === RADAR || x.s === LAB).length,
  };
  let total = Object.values(c).reduce((a, b) => a + b, 0);
  // over budget: thin out the soldiers first, then vehicles
  for (const k of ['soldier', 'vehicle', 'worker'] as const) while (total > MAX_ACTORS && c[k] > 0) { c[k]--; total--; }
  return c;
}

const find = (i: LifeInput, s: number): LifeItem | undefined => i.items.find((x) => x.s === s);
const centre = (it: LifeItem): [number, number] => { const [w, h] = footOf(it.s); return [it.x + w / 2, it.y + h / 2]; };
/** Where the front of an assault is on the grid (tiles), matching the sim's attack point. */
export function frontSpot(size: number, front: number, items: LifeItem[]): [number, number] {
  if (front === 0) return [size >> 1, size - 1];
  if (front === 1) return [0.3, size >> 1];
  if (front === 2) return [size >> 2, (size * 2) / 3];
  if (front === 4) { const c = items.find((x) => x.s === COMMAND); if (c) return centre(c); }
  return [size / 2, size / 2];
}
const pingpong = (t: number): number => { const f = t % 2; return f < 1 ? f : 2 - f; };

/** The actors at real time t seconds. Deterministic: the same input and time give the same list. */
export function actorsAt(i: LifeInput, t: number): Actor[] {
  const out: Actor[] = [], n = i.size; if (!n) return out;
  const c = actorCounts(i), bar = find(i, BARRACKS), mot = find(i, MOTOR), dep = find(i, DEPOT) ?? find(i, COMMAND), cmd = find(i, COMMAND);
  const fs = i.assault ? frontSpot(n, i.assault.front, i.items) : null;
  // soldiers drill in a block south of the barracks; under assault they run to the post under attack
  const home: [number, number] = bar ? [bar.x + 1.5, bar.y + footOf(BARRACKS)[1] + 1.2] : [n / 2, n * 0.7];
  for (let k = 0; k < c.soldier; k++) {
    const col = k % 6, row = Math.floor(k / 6), sx = home[0] - 1.5 + col * 0.6, sy = home[1] + row * 0.6;
    if (fs) { const a = pingpong(t * 0.35 + k * 0.13); out.push({ kind: 'soldier', x: sx + (fs[0] - sx) * (0.55 + 0.4 * a), y: sy + (fs[1] - 1 - sy) * (0.55 + 0.4 * a), hd: Math.atan2(fs[1] - sy, fs[0] - sx), ph: k }); }
    else out.push({ kind: 'soldier', x: sx + 0.04 * Math.sin(t * 2 + k), y: sy + 0.04 * Math.cos(t * 2.3 + k), hd: Math.PI / 2, ph: k });
  }
  // guards patrol the walls: the first two at the gate, the rest around the perimeter
  for (let k = 0; k < c.guard; k++) {
    if (k < 2) { out.push({ kind: 'guard', x: (n >> 1) + (k ? 1.6 : -1.6), y: n - 0.6, hd: Math.PI / 2, ph: k }); continue; }
    const side = k % 3, a = pingpong(t * 0.05 + k * 0.17);
    out.push(side === 0 ? { kind: 'guard', x: 0.6 + a * (n - 1.2), y: 0.6, hd: 0, ph: k } : side === 1 ? { kind: 'guard', x: 0.6, y: 0.6 + a * (n - 1.2), hd: Math.PI / 2, ph: k } : { kind: 'guard', x: n - 0.6, y: 0.6 + a * (n - 1.2), hd: Math.PI / 2, ph: k });
  }
  // workers carry crates between the depot (or command post) and the busiest structure; builders gather at the site
  for (let k = 0; k < c.worker; k++) {
    const a = dep ? centre(dep) : [n / 2, n / 2] as [number, number], tgt = i.items[(k * 3) % Math.max(1, i.items.length)], b = tgt ? centre(tgt) : [a[0] + 2, a[1] + 2] as [number, number], f = pingpong(t * 0.12 + k * 0.31);
    out.push({ kind: 'worker', x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f + 1.2, hd: b[0] > a[0] ? 0 : Math.PI, ph: k });
  }
  // vehicles park in rows beside the motor pool, a few drive out and back
  const park: [number, number] = mot ? [mot.x + footOf(MOTOR)[0] + 0.8, mot.y + 0.6] : [n * 0.8, n * 0.8];
  for (let k = 0; k < c.vehicle; k++) {
    const rolling = k === 0 && i.queued > 0, f = rolling ? pingpong(t * 0.08) : 0;
    out.push({ kind: 'vehicle', x: park[0] + (k % 3) * 0.9, y: park[1] + Math.floor(k / 3) * 0.8 + f * 3, hd: Math.PI / 2, ph: k });
  }
  // radar dishes turn (the sprite stays; this marks them for a sweep line); one aircraft taxis at an air base
  let r = 0; for (const it of i.items) if ((it.s === RADAR || it.s === LAB) && r < c.radar) { const [cx, cy] = centre(it); out.push({ kind: 'radar', x: cx, y: cy, hd: t * 1.2 + r, ph: r }); r++; }
  const air = find(i, AIR); if (air && out.length < MAX_ACTORS) { const f = pingpong(t * 0.06); out.push({ kind: 'vehicle', x: air.x + 1 + f * 3, y: air.y + footOf(AIR)[1] + 0.4, hd: 0, ph: 99 }); }
  // damage: smoke from wrecked structures, fire from nearly dead ones, ruin smoke when Integrity is low
  let sm = 0, fi = 0;
  for (const it of i.items) {
    const [cx, cy] = centre(it);
    if (it.hp < 40 && sm < c.smoke) { out.push({ kind: 'smoke', x: cx, y: cy, hd: 0, ph: sm }); sm++; }
    if (it.hp < 20 && fi < c.fire) { out.push({ kind: 'fire', x: cx + 0.2, y: cy, hd: 0, ph: fi }); fi++; }
  }
  while (sm < c.smoke) { out.push({ kind: 'smoke', x: n * (0.25 + 0.5 * ((sm * 0.37) % 1)), y: n * (0.3 + 0.4 * ((sm * 0.61) % 1)), hd: 0, ph: sm }); sm++; }
  while (fi < c.fire) { out.push({ kind: 'fire', x: n * 0.5, y: n * 0.5, hd: 0, ph: fi }); fi++; }
  // muzzle flashes at the point under attack, flickering
  if (fs) for (let k = 0; k < c.flash; k++) { const on = Math.sin(t * 9 + k * 2.1) > -0.2; if (on) out.push({ kind: 'flash', x: fs[0] + Math.sin(k * 1.7) * 1.8, y: fs[1] + Math.cos(k * 2.3) * 1.5 - 0.5, hd: k, ph: k }); }
  void cmd;
  return out;
}

/** Darkness 0 (full day) to about 0.45 (midnight) from game seconds: dusk from 18:00, dawn by 06:00. */
export function nightOf(clock: number): number {
  const h = ((clock / 3600) % 24 + 24) % 24;
  if (h >= 7 && h <= 17) return 0;
  if (h > 17 && h < 20) return ((h - 17) / 3) * 0.45;
  if (h >= 20 || h < 4) return 0.45;
  return ((7 - h) / 3) * 0.45; // 4 to 7
}
