// Corps and Governor policy (6.8, Justin 2026-12-02). A corps is a settings record per nation per domain (Land, Air,
// Sea, Strategic); you are the Governor and set its policy. A division can override its corps. Settings cascade
// Governor -> corps -> division -> unit, and the most specific one wins. A value a unit was given by hand is "set
// here" and is left alone until you reset it. Three settings so far: readiness, emission posture and fall-back percent.
import { isAir, isShip, KINDS } from './nav.js';
import { readinessWhy, setReadiness } from './economy.js';
import type { World } from './world.js';

export const F_READY = 0, F_EMIT = 1, F_FALL = 2, F_ROE = 3, F_SUPPLY = 4;
export const FIELD_NAMES = ['Readiness', 'Emission posture', 'Fall back at', 'Rules of engagement', 'Supply priority'] as const;
export const DOMAINS = ['Land', 'Air', 'Sea', 'Strategic'] as const;
/** What a setting is when no policy says otherwise. */
/* literals, not imports: Ready, Normal (comms NORMAL) and 25 percent (supply FALLBACK_DEFAULT); an import here made a cycle that broke the bundle at start */
export const POLICY_DEFAULT = [1, 1, 25, 2, 2] as const;
export const domainOf = (kind: number): number => ((KINDS[kind] as { cat: string } | undefined)?.cat === 'missile' ? 3 : isAir(kind) ? 1 : isShip(kind) ? 2 : 0);
/** Key of a record: a corps (negative, by owner and domain) or a division (its id). */
export const corpsKey = (owner: number, domain: number): number => -(owner * 4 + domain) - 1;
const clampField = (f: number, v: number): number => (f === F_READY || f === F_SUPPLY ? Math.max(0, Math.min(3, Math.round(v))) : f === F_EMIT || f === F_ROE ? Math.max(0, Math.min(2, Math.round(v))) : Math.max(0, Math.min(90, Math.round(v))));

/** The policy value that reaches a unit from above (-1 when none does), and which record it came from. */
export function inherited(w: World, u: number, f: number): { v: number; from: number } {
  const d = w.divOf.get(u), dv = d !== undefined ? w.policy.get(d)?.[f] ?? -1 : -1;
  if (dv >= 0) return { v: dv, from: d as number };
  const ck = corpsKey(w.owner[u] as number, domainOf(w.kind[u] as number)), cv = w.policy.get(ck)?.[f] ?? -1;
  return cv >= 0 ? { v: cv, from: ck } : { v: -1, from: 0 };
}
const bit = (f: number): number => 1 << f;
function putField(w: World, u: number, f: number, v: number): void {
  if (f === F_READY) { if (!readinessWhy(w, u, v)) setReadiness(w, u, v); }
  else if (f === F_EMIT) w.emit[u] = v;
  else { w.fallback[u] = v; w.fellBack[u] = 0; }
}
/** Give a unit the policy value for each setting it was not set by hand. */
export function applyUnit(w: World, u: number): void {
  if ((w.str[u] as number) <= 0) return;
  const mask = w.unitSet.get(u) ?? 0;
  for (let f = 0; f < 3; f++) { if (mask & bit(f)) continue; const { v } = inherited(w, u, f); if (v >= 0) putField(w, u, f, v); }
}
export function applyOwner(w: World, owner: number): void { for (let u = 0; u < w.count; u++) if (w.owner[u] === owner) applyUnit(w, u); }

/** Set (value >= 0) or clear (-1) a corps (scope 0, id = domain) or division (scope 1) setting. Returns why not, or null. */
export function setPolicy(w: World, owner: number, scope: number, id: number, f: number, value: number): string | null {
  if (!(f >= 0 && f < 5)) return 'No such setting.';
  let key: number;
  if (scope === 0) { if (!(id >= 0 && id < 4)) return 'No such corps.'; key = corpsKey(owner, id); }
  else { const d = w.divs.get(id); if (!d || d.owner !== owner) return 'Pick one of your divisions.'; key = id; }
  const rec = w.policy.get(key) ?? [-1, -1, -1, -1, -1];
  while (rec.length < 5) rec.push(-1);
  rec[f] = value < 0 ? -1 : clampField(f, value);
  if (rec.every((x) => x < 0)) w.policy.delete(key); else w.policy.set(key, rec);
  // units that fall back to a default after a clear are left as they are; units with a value are updated now
  applyOwner(w, owner); return null;
}
/** A unit's hand-set mark: set by the existing readiness, emit and fall-back commands. */
export function markSet(w: World, u: number, f: number): void { w.unitSet.set(u, (w.unitSet.get(u) ?? 0) | bit(f)); }
/** Reset a unit's hand-set value so policy rules it again. */
export function resetUnit(w: World, owner: number, u: number, f: number): string | null {
  if (!(u >= 0 && u < w.count) || w.owner[u] !== owner) return 'Pick one of your own units.';
  const m = (w.unitSet.get(u) ?? 0) & ~bit(f); if (m) w.unitSet.set(u, m); else w.unitSet.delete(u);
  const { v } = inherited(w, u, f); putField(w, u, f, v >= 0 ? v : (POLICY_DEFAULT[f] as number)); return null;
}
