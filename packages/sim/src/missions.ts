// Economy, part 5 (design 11.3, 15): missions. A nation with a treasury always has up to three; finishing one pays money at once
// and a new one is offered an hour later. Rewards are only ever money, never power or units. Choice is deterministic (no RNG).
import { TECHS } from './research.js';
import type { World } from './world.js';
import { postFeed, F_MISSION } from './feed.js';

const HOUR = 600;
export const MISSION_EVERY = 10, MISSION_MAX = 3, REOFFER_HOURS = 1, SKIP_HOURS = 2;
export interface MissionKind { name: string; per: number; reward: number; why: string }
/** `per` is how much each step asks for, `reward` the millions paid per unit of it. */
export const MISSION_KINDS: MissionKind[] = [
  { name: 'Hold more places', per: 2, reward: 15, why: 'Take or buy places so that you hold this many more than when the mission was offered.' },
  { name: 'Field more units', per: 3, reward: 10, why: 'Have this many more units in the field than when the mission was offered.' },
  { name: 'Raise structures', per: 1, reward: 25, why: 'Finish this many structure levels (barracks, factories, labs and so on).' },
  { name: 'Finish research', per: 1, reward: 40, why: 'Complete this many technologies.' },
];
export interface Mission { kind: number; base: number; need: number; reward: number }
export interface Missions { list: Mission[]; wait: number; done: number }

/** The count a mission kind measures right now. */
export function measure(w: World, owner: number, kind: number): number {
  if (kind === 0) { let n = 0; for (const p of w.places.values()) if (p.owner === owner) n++; return n; }
  if (kind === 1) { let n = 0; for (let u = 0; u < w.count; u++) if (w.owner[u] === owner && (w.str[u] as number) > 0) n++; return n; }
  if (kind === 2) { let n = 0; for (const p of w.places.values()) if (p.owner === owner) for (const l of p.b ?? []) n += l; return n; }
  return w.research.get(owner)?.done.length ?? 0;
}
const okKind = (w: World, owner: number, kind: number): boolean => kind !== 3 || (w.research.get(owner)?.done.length ?? 0) < TECHS.length;
function offer(w: World, owner: number, m: Missions): void {
  for (let i = 0; i < MISSION_KINDS.length; i++) {
    const kind = (m.done + i) % MISSION_KINDS.length;
    if (m.list.some((x) => x.kind === kind) || !okKind(w, owner, kind)) continue;
    const k = MISSION_KINDS[kind] as MissionKind, need = k.per * (1 + Math.floor(m.done / 8));
    m.list.push({ kind, base: measure(w, owner, kind), need, reward: need * k.reward }); return;
  }
}
export function missionTick(w: World): void {
  if (w.tick % MISSION_EVERY !== 0) return;
  for (const owner of [...w.funds.keys()].sort((a, b) => a - b)) {
    const m = w.missions.get(owner) ?? { list: [], wait: 0, done: 0 };
    w.missions.set(owner, m);
    m.list = m.list.filter((x) => {
      if (measure(w, owner, x.kind) - x.base < x.need) return true;
      w.funds.set(owner, (w.funds.get(owner) ?? 0) + x.reward); postFeed(w, F_MISSION, owner, -1, Math.round(x.reward)); m.done++; m.wait = Math.max(m.wait, REOFFER_HOURS * HOUR); return false;
    });
    if (m.wait > 0) m.wait = Math.max(0, m.wait - MISSION_EVERY);
    while (m.list.length < MISSION_MAX && m.wait === 0) { const n = m.list.length; offer(w, owner, m); if (m.list.length === n) { m.wait = REOFFER_HOURS * HOUR; break; } }
  }
}
/** Drop a mission you do not want; the next comes after a pause. */
export function skipMission(w: World, owner: number, index: number): void {
  const m = w.missions.get(owner); if (!m || !m.list[index]) return;
  m.list.splice(index, 1); m.wait = Math.max(m.wait, SKIP_HOURS * HOUR);
}
