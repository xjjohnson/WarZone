// Field works (design 6.2 and 7, Justin 2026-12-02): engineers are sent to a spot on land the nation holds and build a
// small fragile structure there over hours: an observation post, a radar site or a radio relay. They are not places
// and never a last stand. Any hostile ground unit that finds one wrecks it, an active radar site can be heard, and
// the engineers can be killed on the way like any other unit. Dispatch costs a small fee plus upkeep while the job runs.
import type { World } from './world.js';
import { holds } from './awareness.js';
import { fxOf } from './research.js';

export interface FieldWork { id: number; owner: number; kind: number; node: number; x: number; y: number; left: number; hp: number; done: boolean; eng: number }
export interface WorkKind { name: string; cost: number; hours: number; why: string }
export const OBSERVATION = 0, RADAR_SITE = 1, RELAY_SITE = 2;
export const WORK_KINDS: WorkKind[] = [
  { name: 'Observation post', cost: 6, hours: 3, why: 'Eyes on a ridge: sees 8 km around it.' },
  { name: 'Radar site', cost: 20, hours: 6, why: 'A level 1 radar: 40 km for aircraft, a third of that on the ground. It is loud: enemy EW teams and AWACS hear it.' },
  { name: 'Radio relay site', cost: 10, hours: 3, why: 'Links your units within 40 km, like a relay unit.' },
];
export const DISPATCH_FEE = 2, UPKEEP_PER_HOUR = 0.25, WORK_CAP = 6, WORK_RADIUS_M = 800, WRECK_M = 1500, WRECK_HP = 25, WORK_EVERY = 10, WORK_HOUR = 600;
export const OBS_EYES_M = 8000, SITE_RADAR_M = 40000, SITE_RELAY_M = 40000;
const ENGINEER = 5;
// ground kinds (nav.ts KINDS): truck 0, armour 1, foot 2, recon 3, decoy 4, engineer 5, special forces 17, sensor team 18, HQ 19, relay 20, EW 21
const GROUND = new Set([0, 1, 2, 3, 5, 17, 18, 19, 20, 21]);

/** Why a nation cannot send this engineer to build this kind at this node now, or null. */
export function workWhy(w: World, owner: number, unit: number, kind: number, node: number): string | null {
  const nav = w.nav; if (!nav) return 'No map.';
  const def = WORK_KINDS[kind]; if (!def) return 'No such field work.';
  if (unit < 0 || unit >= w.count || w.owner[unit] !== owner || (w.str[unit] as number) <= 0) return 'No such engineer team.';
  if (w.kind[unit] !== ENGINEER) return 'Only an engineer team builds field works.';
  if ((w.carrier[unit] as number) >= 0) return 'Unload the engineers first.';
  if (node < 0 || node >= nav.nodeX.length) return 'No such spot.';
  const st = nav.stateAt ? nav.stateAt(nav.nodeX[node] as number, nav.nodeY[node] as number) : (nav.nodeState?.[node] ?? 255);
  if (st === 255 || !holds(w, owner, st)) return 'Field works go up only on land you hold.';
  if (w.works.filter((k) => k.owner === owner).length >= WORK_CAP) return `You can keep ${WORK_CAP} field works at once.`;
  if (w.works.some((k) => k.node === node && k.kind === kind && k.owner === owner)) return 'There is one like it here already.';
  if ((w.funds.get(owner) ?? 0) < def.cost + DISPATCH_FEE) return `It costs $${def.cost + DISPATCH_FEE}M ($${DISPATCH_FEE}M to send the team, $${def.cost}M to build).`;
  return null;
}
/** Pays and plants the job; the engineer's march is ordered by the caller. */
export function startWork(w: World, owner: number, unit: number, kind: number, node: number): void {
  const nav = w.nav as NonNullable<World['nav']>, def = WORK_KINDS[kind] as WorkKind;
  w.funds.set(owner, (w.funds.get(owner) ?? 0) - def.cost - DISPATCH_FEE);
  w.works.push({ id: w.nextWork++, owner, kind, node, x: nav.nodeX[node] as number, y: nav.nodeY[node] as number, left: Math.round(def.hours * WORK_HOUR), hp: 100, done: false, eng: unit });
}
/** Take a field work down: half the price back while it is unfinished. */
export function cancelWork(w: World, owner: number, id: number): void {
  const k = w.works.findIndex((x) => x.id === id && x.owner === owner); if (k < 0) return;
  const k0 = w.works[k] as FieldWork;
  if (!k0.done) w.funds.set(owner, (w.funds.get(owner) ?? 0) + (WORK_KINDS[k0.kind] as WorkKind).cost / 2);
  w.works.splice(k, 1);
}

/** Every WORK_EVERY ticks: engineers on site make progress, hostile ground units wreck works, land lost takes its works. Hourly: upkeep while a job runs. */
export function worksTick(w: World): void {
  if (!w.works.length || w.tick % WORK_EVERY !== 0) return;
  const nav = w.nav; if (!nav) return;
  for (const k of [...w.works]) {
    const st = nav.stateAt ? nav.stateAt(k.x, k.y) : (nav.nodeState?.[k.node] ?? 255);
    if (st === 255 || !holds(w, k.owner, st)) { w.works.splice(w.works.indexOf(k), 1); continue; }
    let eng = 0, foe = 0;
    for (let i = 0; i < w.count; i++) {
      if ((w.str[i] as number) <= 0 || (w.carrier[i] as number) >= 0) continue;
      const d = Math.hypot((w.x[i] as number) - k.x, (w.y[i] as number) - k.y);
      if (w.owner[i] === k.owner) { if (w.kind[i] === ENGINEER && d <= WORK_RADIUS_M) eng++; }
      else if (d <= WRECK_M && GROUND.has(w.kind[i] as number)) foe++;
    }
    if (foe > 0) { k.hp -= WRECK_HP * Math.min(2, foe); if (k.hp <= 0) { w.works.splice(w.works.indexOf(k), 1); continue; } }
    if (!k.done && eng > 0) { k.left -= WORK_EVERY * (1 + 0.5 * (eng - 1)); if (k.left <= 0) { k.done = true; k.left = 0; k.hp = Math.max(k.hp, 50); } }
  }
  if (w.tick % WORK_HOUR === 0) for (const k of w.works) if (!k.done) w.funds.set(k.owner, (w.funds.get(k.owner) ?? 0) - UPKEEP_PER_HOUR);
}

/** What each finished work gives: eyes, radar or relay reach in metres. */
export function workSenses(w: World): { id: number; owner: number; x: number; y: number; node: number; eyes: number; radar: number; relay: number }[] {
  return w.works.filter((k) => k.done).map((k) => ({
    id: k.id, owner: k.owner, x: k.x, y: k.y, node: k.node,
    eyes: k.kind === OBSERVATION ? OBS_EYES_M * fxOf(w, k.owner, 'sight') : 0,
    radar: k.kind === RADAR_SITE ? SITE_RADAR_M * fxOf(w, k.owner, 'radar') : 0,
    relay: k.kind === RELAY_SITE ? SITE_RELAY_M : 0,
  }));
}
