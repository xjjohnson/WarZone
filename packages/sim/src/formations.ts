// Formations (design 7.1 and 16.4, Justin 2026-12-02): units group into a company or a battalion. A formation moves as
// one (an order to any member goes to all), at the speed of its slowest member, after a short regroup delay that grows
// with the echelon. A formation of mixed arms is allowed but slower and weaker; a plain battalion gets a small
// coordination bonus. Names are automatic (ordinal, echelon and place) and can be renamed.
import { KINDS, isAir, isShip } from './nav.js';
import type { World } from './world.js';

export const COMPANY = 1, BATTALION = 2, BRIGADE = 3;
export const ECH_NAMES = ['', 'Company', 'Battalion', 'Brigade'] as const;
/** Air and sea groups use their own words on the same echelon marks (Justin 2026-12-03): Flight, Squadron, Wing; Flotilla, Squadron, Fleet. */
export const AIR_ECH = ['', 'Flight', 'Squadron', 'Wing'] as const, SEA_ECH = ['', 'Flotilla', 'Squadron', 'Fleet'] as const;
export const LAND_D = 0, AIR_D = 1, SEA_D = 2;
export const echNames = (dom: number): readonly string[] => (dom === AIR_D ? AIR_ECH : dom === SEA_D ? SEA_ECH : ECH_NAMES);
/** The echelon word of a formation: Company, Flight, Flotilla... */
export const echName = (f: { ech: number; dom?: number }): string => echNames(f.dom ?? 0)[f.ech] ?? '';
/** Ships form up when they lie still within this distance of each other. */
export const SHIP_GROUP_M = 3000;
/** Elements a formation takes: a company 2 to 4 units; a battalion 2 to 5 elements (companies or single units); a brigade 2 to 5 battalions (a command link, army-management plan 6.10b). */
export const CAPS: Record<number, [number, number]> = { 1: [2, 4], 2: [2, 5], 3: [2, 5] };
/** Regroup delay in ticks (an hour is 600): half an hour for a company, an hour and a half for a battalion. */
export const REGROUP: Record<number, number> = { 1: 300, 2: 900, 3: 0 };
export const MIXED_SPEED = 0.9, MIXED_ATTACK = 0.9, BATTALION_ATTACK = 1.05;
export const NAME_MAX = 32;

export interface Formation {
  id: number; owner: number; ech: number;
  /** Which number of its echelon this nation formed (1st Company, 2nd Company...). */
  ord: number;
  /** Node where it was formed, for the automatic name. */
  at: number;
  /** Chosen name, or '' for the automatic one. */
  name: string;
  /** Every unit in it (a battalion lists the units of its companies too), and a battalion's companies. */
  units: number[]; subs: number[];
  /** The battalion this company belongs to (0 none). */
  parent: number;
  /** Tick at which the regroup is over. */
  ready: number;
  mixed: boolean;
  /** Domain: absent or 0 ground, 1 air, 2 sea. */
  dom?: number;
  /** A move order given while it was regrouping: kept, and sent when the regroup ends (6.4). */
  pend?: { type: string; unit: number }[];
}

const caches = new WeakMap<World, { forms: Map<number, Formation>; of: Map<number, number> }>();
/** Smallest formation of each unit (derived, rebuilt when the set of formations changes). */
function index(w: World): Map<number, number> {
  const c = caches.get(w);
  if (c && c.forms === w.forms) return c.of;
  const of = new Map<number, number>();
  for (const f of [...w.forms.values()].sort((a, b) => b.ech - a.ech || a.id - b.id)) for (const u of f.units) of.set(u, f.id); // companies overwrite battalions
  caches.set(w, { forms: w.forms, of }); return of;
}
/** Drop the derived index (call after changing formations). */
export const reindex = (w: World): void => { caches.delete(w); };
export const formOf = (w: World, u: number): Formation | undefined => { const id = index(w).get(u); return id ? w.forms.get(id) : undefined; };
/** The biggest formation a unit is in (its battalion if it has one). */
export function topOf(w: World, u: number): Formation | undefined {
  let f = formOf(w, u); while (f && f.parent) { const p = w.forms.get(f.parent); if (!p) break; f = p; } return f;
}
export const isGround = (kind: number): boolean => !isAir(kind) && !isShip(kind) && ((KINDS[kind] as { kmh: number } | undefined)?.kmh ?? 0) > 0 && (KINDS[kind] as { cat: string }).cat !== 'missile';
/** Support kinds that ride along without making a formation mixed. */
const SUPPORT = new Set(['logistics', 'recon']);
const armOf = (kind: number): string => (KINDS[kind] as { cat: string }).cat;
const mixedOf = (w: World, units: number[]): boolean => { const arms = new Set<string>(); for (const u of units) { const a = armOf(w.kind[u] as number); if (!SUPPORT.has(a)) arms.add(a); } return arms.size > 1; };

export const nameOf = (f: Formation, place: string): string => f.name || `${ordinal(f.ord)} ${echName(f)}${place ? ', ' + place : ''}`;
/** Which domain a unit groups in: 1 aircraft that sortie from bases, 2 ships, 0 ground units (-1 neither). */
export const domOf = (kind: number): number => (isShip(kind) ? SEA_D : isAir(kind) ? (kind === 13 || kind === 6 || kind === 16 ? -1 : AIR_D) : isGround(kind) ? LAND_D : -1);
export function ordinal(n: number): string { const t = n % 100, s = t >= 11 && t <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'); return `${n}${n % 10 > 3 ? 'th' : s}`; }

/** Why these units cannot be grouped at an echelon, or null. `units` may include members of companies when forming a battalion. */
export function groupWhy(w: World, owner: number, units: number[], ech: number): string | null {
  const caps = CAPS[ech]; if (!caps) return 'Pick Company, Battalion or Brigade.';
  if (new Set(units).size !== units.length) return 'A unit was picked twice.';
  if (ech === BRIGADE) { // a command link: its battalions may be anywhere, but each must come whole and stand under no brigade yet
    const bats = new Set<number>(), doms = new Set<number>();
    for (const u of units) {
      if (!(u >= 0 && u < w.count) || w.owner[u] !== owner || (w.str[u] as number) <= 0) return 'Pick only your own units.';
      const top = topOf(w, u);
      if (!top || top.ech !== BATTALION) return `${top ? nameOf(top, '') : 'A loose unit'} is not in a battalion: link companies into a battalion first.`;
      bats.add(top.id); doms.add(top.dom ?? 0);
    }
    if (doms.size > 1) return 'A wing, fleet or brigade links groups of one kind: aircraft, ships or ground units.';
    if (bats.size < caps[0]) return `A brigade needs at least ${caps[0]} battalions.`;
    if (bats.size > caps[1]) return `A brigade takes at most ${caps[1]} battalions.`;
    for (const id of bats) { const b = w.forms.get(id) as Formation; if (!b.units.every((m) => units.includes(m))) return `${nameOf(b, '')} would be cut in two: pick all of it or none.`; }
    return null;
  }
  let node = -2; const elements = new Set<string>();
  const first = units[0], dom = first !== undefined && first >= 0 && first < w.count ? domOf(w.kind[first] as number) : LAND_D;
  for (const u of units) {
    if (!(u >= 0 && u < w.count) || w.owner[u] !== owner || (w.str[u] as number) <= 0) return 'Pick only your own units.';
    if ((w.carrier[u] as number) >= 0) return 'A unit aboard a transport cannot be grouped.';
    const d = domOf(w.kind[u] as number);
    if (d < 0) return 'Transports and missiles do not form groups.';
    if (d !== dom) return 'Aircraft, ships and ground units group only with their own kind.';
    if (dom === SEA_D) {
      if (w.x[u] !== w.tx[u] || w.y[u] !== w.ty[u] || w.seaPath.has(u)) return 'Ships must lie still together to form up.';
      if (Math.hypot((w.x[u] as number) - (w.x[first as number] as number), (w.y[u] as number) - (w.y[first as number] as number)) > SHIP_GROUP_M) return 'Ships must be together to form up: bring them within 3 km of each other.';
    } else {
      if (dom === AIR_D && w.air.get(u)?.st !== 0) return 'Aircraft form up parked at the same base.';
      const n = w.node[u] as number;
      if (n < 0 || w.routes[u] || (w.dest[u] as number) >= 0) return 'Units must stand still on the same spot to regroup.';
      if (node === -2) node = n; else if (n !== node) return dom === AIR_D ? 'Aircraft must be parked at the same base to form up.' : 'Units must be at the same place to regroup: bring them together first.';
    }
    const f = formOf(w, u);
    if (f && w.tick < f.ready) return `${nameOf(f, '')} is still regrouping.`;
    const top = topOf(w, u);
    if (top && top.ech >= ech) return `${nameOf(top, '')} already holds one of them: split it first.`;
    elements.add(f && ech === BATTALION ? `f${f.id}` : `u${u}`);
  }
  const word = echNames(dom).map((x) => x.toLowerCase());
  if (ech === COMPANY && units.length < caps[0]) return `A ${word[1]} needs at least ${caps[0]} units.`;
  if (ech === COMPANY && units.length > caps[1]) return `A ${word[1]} takes at most ${caps[1]} units.`;
  if (ech === BATTALION) {
    if (elements.size < caps[0]) return `A ${word[2]} needs at least ${caps[0]} ${dom === AIR_D ? 'flights' : dom === SEA_D ? 'flotillas' : 'companies'} or units.`;
    if (elements.size > caps[1]) return `A ${word[2]} takes at most ${caps[1]} ${dom === AIR_D ? 'flights' : dom === SEA_D ? 'flotillas' : 'companies'} or units.`;
    // a company may join only whole
    for (const u of units) { const f = formOf(w, u); if (f && !f.units.every((m) => units.includes(m))) return `${nameOf(f, '')} would be cut in two: pick all of it or none.`; }
  }
  return null;
}

/** Make a formation of the units (call groupWhy first). Companies caught whole inside a battalion become its subs. */
export function group(w: World, owner: number, units: number[], ech: number, name = ''): Formation {
  const k0 = units[0], dom = ech === BRIGADE ? (topOf(w, k0 as number)?.dom ?? 0) : k0 !== undefined ? Math.max(0, domOf(w.kind[k0] as number)) : 0;
  const key = dom ? -(owner * 16 + dom * 4 + ech) - 1 : owner * 4 + ech, ord = (w.formOrd.get(key) ?? 0) + 1; w.formOrd.set(key, ord);
  const id = w.formNext++;
  const subs = ech === BRIGADE ? [...new Set(units.map((u) => topOf(w, u)?.id ?? 0).filter((x) => x))].sort((a, b) => a - b) : ech === BATTALION ? [...new Set(units.map((u) => formOf(w, u)?.id ?? 0).filter((x) => x))].sort((a, b) => a - b) : [];
  const f: Formation = { id, owner, ech, ord, at: w.node[units[0] as number] as number, name: clean(name), units: [...units].sort((a, b) => a - b), subs, parent: 0, ready: w.tick + (REGROUP[ech] as number), mixed: ech === BRIGADE ? subs.some((s) => w.forms.get(s)?.mixed) : mixedOf(w, units) };
  if (dom) f.dom = dom;
  for (const s of subs) (w.forms.get(s) as Formation).parent = id;
  w.forms.set(id, f); reindex(w); return f;
}
const clean = (s: string): string => s.replace(/[^\p{L}\p{N} ,.'#-]/gu, '').trim().slice(0, NAME_MAX);
export function rename(w: World, owner: number, id: number, name: string): void { const f = w.forms.get(id); if (f && f.owner === owner) f.name = clean(name); }

/** Break a formation up: a company frees its units; a battalion frees its companies (and loose units). */
export function split(w: World, owner: number, id: number): boolean {
  const f = w.forms.get(id); if (!f || f.owner !== owner || w.tick < f.ready) return false;
  for (const s of f.subs) { const c = w.forms.get(s); if (c) c.parent = 0; }
  const p = f.parent ? w.forms.get(f.parent) : undefined; if (p) p.subs = p.subs.filter((x) => x !== id);
  w.forms.delete(id); reindex(w); return true;
}

/** Drag-to-merge: unit `a` was dropped onto unit `b`'s banner. Returns why not, or null when done. */
export function mergeWhy(w: World, owner: number, a: number, b: number): { why: string | null; units?: number[]; ech?: number; dissolve?: number[] } {
  if (a === b) return { why: 'Drop one banner onto a different one.' };
  const ta = topOf(w, a), tb = topOf(w, b);
  if (ta && ta === tb) return { why: 'They are already together.' };
  const ua = ta ? ta.units : [a], ub = tb ? tb.units : [b];
  const dissolve: number[] = [];
  let ech: number, units: number[];
  const ra = ta?.ech ?? 0, rb = tb?.ech ?? 0;
  if (ra === BRIGADE || rb === BRIGADE) { // a brigade takes whole battalions or another brigade
    if ((ra && ra < BATTALION) || (rb && rb < BATTALION) || !ra || !rb) return { why: 'A brigade takes whole battalions: link companies into a battalion first.' };
    ech = BRIGADE; units = [...ua, ...ub]; for (const t of [ta, tb]) if (t?.ech === BRIGADE) dissolve.push(t.id);
  } else if (ra === BATTALION && rb === BATTALION) { ech = BRIGADE; units = [...ua, ...ub]; }
  else if (ra === BATTALION || rb === BATTALION) { ech = BATTALION; units = [...ua, ...ub]; for (const t of [ta, tb]) if (t?.ech === BATTALION) dissolve.push(t.id); }
  else if (ta && tb) { ech = BATTALION; units = [...ua, ...ub]; }
  else if (ta || tb) { ech = ta?.ech ?? tb?.ech ?? COMPANY; units = [...ua, ...ub]; if (ech === COMPANY) dissolve.push((ta ?? tb as Formation).id); }
  else { ech = COMPANY; units = [a, b]; }
  // joining a battalion or company: temporarily lift the old formation so groupWhy sees loose units
  const saved = dissolve.map((id) => w.forms.get(id) as Formation);
  for (const f of saved) w.forms.delete(f.id); reindex(w);
  const why = groupWhy(w, owner, units, ech);
  for (const f of saved) w.forms.set(f.id, f); reindex(w);
  return { why, units, ech, dissolve };
}
export function merge(w: World, owner: number, a: number, b: number): string | null {
  const m = mergeWhy(w, owner, a, b); if (m.why) return m.why;
  const keep = m.dissolve?.map((id) => w.forms.get(id) as Formation) ?? [];
  const names = keep.find((f) => f.name)?.name ?? '';
  for (const f of keep) { const p = f.parent ? w.forms.get(f.parent) : undefined; if (p) p.subs = p.subs.filter((x) => x !== f.id); for (const s of f.subs) { const c = w.forms.get(s); if (c) c.parent = 0; } w.forms.delete(f.id); }
  reindex(w);
  // companies inside a dissolved battalion are kept as companies (their units stay in them)
  group(w, owner, m.units as number[], m.ech as number, names); return null;
}

/**
 * Organise (6.5b): move one unit between companies, or out of its company (`to` -1). `to` is any unit of the company it
 * joins. A company left with fewer than 2 units is dissolved. Returns why not, or null. Nothing changes on a refusal.
 */
/** Swap two units between two different companies at one place (both keep their size). Both companies regroup; null on success, else why not. */
export function swap(w: World, owner: number, a: number, b: number): string | null {
  for (const u of [a, b]) if (!(u >= 0 && u < w.count) || w.owner[u] !== owner || (w.str[u] as number) <= 0) return 'Pick two of your own units.';
  if (a === b) return 'Pick two different units.';
  const fa = formOf(w, a), fb = formOf(w, b);
  if (!fa || !fb) return 'Both units must be in a company to swap.';
  if (fa === fb) return 'They are already in the same company.';
  for (const f of [fa, fb]) { if (f.parent) return `${nameOf(f, '')} is part of a battalion: split the battalion first.`; if (w.tick < f.ready) return `${nameOf(f, '')} is still regrouping.`; }
  const na = w.node[a] as number, nb = w.node[b] as number;
  if (na < 0 || na !== nb || w.routes[a] || w.routes[b] || (w.dest[a] as number) >= 0 || (w.dest[b] as number) >= 0) return 'Both units must stand still at the same place to swap: bring them together first.';
  fa.units = fa.units.map((x) => (x === a ? b : x)).sort((x, y) => x - y); fb.units = fb.units.map((x) => (x === b ? a : x)).sort((x, y) => x - y);
  fa.mixed = mixedOf(w, fa.units); fb.mixed = mixedOf(w, fb.units); fa.ready = fb.ready = w.tick + (REGROUP[COMPANY] as number);
  reindex(w);
  return null;
}
export function assign(w: World, owner: number, unit: number, to: number): string | null {
  if (!(unit >= 0 && unit < w.count) || w.owner[unit] !== owner || (w.str[unit] as number) <= 0) return 'Pick one of your own units.';
  if (!isGround(w.kind[unit] as number)) return 'Only ground units are organised into companies.';
  const src = formOf(w, unit), tf = to >= 0 ? formOf(w, to) : undefined;
  if (to >= 0 && (!tf || tf.owner !== owner || tf.ech !== COMPANY)) return 'Pick a company to move it into.';
  if (src && src === tf) return 'It is already in that company.';
  if (!src && to < 0) return 'It is not in a company.';
  if (src?.parent) return `${nameOf(src, '')} is part of a battalion: split the battalion first.`;
  if (src && w.tick < src.ready) return `${nameOf(src, '')} is still regrouping.`;
  const backup = new Map([...w.forms].map(([k, f]) => [k, { ...f, units: [...f.units], subs: [...f.subs], pend: f.pend ? f.pend.map((x) => ({ ...x })) : undefined }] as [number, Formation])), ord = new Map(w.formOrd);
  if (src) { src.units = src.units.filter((x) => x !== unit); src.mixed = mixedOf(w, src.units); if (src.units.length < (CAPS[COMPANY] as [number, number])[0]) w.forms.delete(src.id); reindex(w); }
  if (to < 0) return null;
  const why = merge(w, owner, unit, to);
  if (why) { w.forms = backup; w.formOrd = ord; reindex(w); }
  return why;
}

/** Form battalion at a place: pick the best matching idle elements there (the most of one arm, up to five), or say why not. */
export function formBattalion(w: World, owner: number, node: number): string | null {
  const idle: number[] = [];
  for (let u = 0; u < w.count; u++) if (w.owner[u] === owner && (w.str[u] as number) > 0 && w.node[u] === node && !w.routes[u] && (w.dest[u] as number) < 0 && (w.carrier[u] as number) < 0 && isGround(w.kind[u] as number)) idle.push(u);
  // elements: whole companies not in a battalion, and loose units
  const els: { arm: string; units: number[] }[] = [], seen = new Set<number>();
  for (const u of idle) {
    if (seen.has(u)) continue; const top = topOf(w, u);
    if (top && top.ech === BATTALION) { top.units.forEach((m) => seen.add(m)); continue; }
    const f = formOf(w, u);
    if (f && w.tick < f.ready) { f.units.forEach((m) => seen.add(m)); continue; }
    const us = f ? f.units : [u]; us.forEach((m) => seen.add(m));
    if (us.every((m) => idle.includes(m))) els.push({ arm: armOf(w.kind[us[0] as number] as number), units: us });
  }
  const byArm = new Map<string, typeof els>(); for (const e of els) { const l = byArm.get(e.arm) ?? []; l.push(e); byArm.set(e.arm, l); }
  let best: typeof els = [], bestArm = '';
  for (const [arm, l] of [...byArm].sort((a, b) => a[0].localeCompare(b[0]))) if (l.length > best.length) { best = l; bestArm = arm; }
  void bestArm;
  if (best.length < (CAPS[BATTALION] as [number, number])[0]) return `There are not enough idle units of one kind here: a battalion needs ${(CAPS[BATTALION] as [number, number])[0]} companies or units, all standing still.`;
  const pick = best.slice(0, (CAPS[BATTALION] as [number, number])[1]);
  const units = pick.flatMap((e) => e.units), why = groupWhy(w, owner, units, BATTALION); if (why) return why;
  group(w, owner, units, BATTALION); return null;
}

/** Speed multiplier from marching in a formation: at the pace of the slowest member, and slower still when the arms are mixed. */
export function formSpeed(w: World, u: number): number {
  const f = topOf(w, u); if (!f) return 1;
  let slow = Infinity; for (const m of f.units) if ((w.str[m] as number) > 0) slow = Math.min(slow, (KINDS[w.kind[m] as number] as { kmh: number }).kmh);
  const own = (KINDS[w.kind[u] as number] as { kmh: number }).kmh;
  return (Number.isFinite(slow) && own > 0 ? Math.min(1, slow / own) : 1) * (f.mixed ? MIXED_SPEED : 1);
}
/** Attack multiplier: a plain battalion coordinates a little better, a mixed formation a little worse. */
export function formAttack(w: World, u: number): number {
  const f = topOf(w, u); if (!f) return 1;
  return f.mixed ? MIXED_ATTACK : f.ech === BATTALION ? BATTALION_ATTACK : 1;
}
/** Units standing in a formation that is still regrouping take no move orders. */
export const regrouping = (w: World, u: number): boolean => { const f = topOf(w, u), g = formOf(w, u); return !!((f && w.tick < f.ready) || (g && w.tick < g.ready)); };

/** Keep a move order for the formation that is still regrouping (the one that is ready last); a newer order replaces an older one. */
function hold(w: World, u: number, c: { type: string }): void {
  const f = topOf(w, u), g = formOf(w, u);
  const last = f && g && g.ready > f.ready ? g : f ?? g; if (!last) return;
  const cmd = { ...c, unit: u } as { type: string; unit: number };
  // a marker rides along with the order it belongs to; any other order replaces what was waiting
  if (c.type === 'orderMark' && last.pend) last.pend.push(cmd); else last.pend = [cmd];
}

/** Ticks until the order a formation is holding goes out, or -1 when it holds none. */
export function pendLeft(w: World, f: Formation): number { return f.pend?.length ? Math.max(0, f.ready - w.tick) : -1; }

/** Orders given to one member go to the whole formation. Returns the expanded list. */
export function expandOrders<T extends { type: string }>(w: World, queue: T[]): T[] {
  if (!w.forms.size) return queue;
  const out: T[] = [], MOVES = new Set(['moveTo', 'maneuver', 'stop', 'move', 'fly', 'sail', 'stand', 'orderMark', 'sortie', 'band', 'naval']);
  for (const c of queue) {
    const u = (c as unknown as { unit?: number }).unit;
    if (!MOVES.has(c.type) || u === undefined || !(u >= 0 && u < w.count)) { out.push(c); continue; }
    const f = topOf(w, u);
    if (!f) { out.push(c); continue; }
    if (c.type === 'stop' && f.pend) delete f.pend; // a Stop cancels an order that was waiting for the regroup to end
    if (c.type !== 'stop' && c.type !== 'stand' && regrouping(w, u)) { hold(w, u, c); continue; } // still regrouping: the order waits
    for (const m of f.units) if ((w.str[m] as number) > 0) out.push({ ...c, unit: m } as T);
  }
  return out;
}

/** Every few ticks: forget dead members, dissolve formations too small to stand. */
export function formTick(w: World): void {
  let changed = false;
  // orders that waited for a regroup go out the moment it is over (expandOrders then sends them to every member)
  for (const f of [...w.forms.values()].sort((a, b) => a.id - b.id)) if (f.pend && w.tick >= f.ready) { for (const c of f.pend) w.queue.push(c as never); delete f.pend; }
  for (const f of [...w.forms.values()].sort((a, b) => a.ech - b.ech || a.id - b.id)) {
    const keep = f.units.filter((u) => u < w.count && (w.str[u] as number) > 0 && w.owner[u] === f.owner);
    if (keep.length !== f.units.length) { f.units = keep; f.mixed = f.ech === BRIGADE ? f.subs.some((s) => w.forms.get(s)?.mixed) : mixedOf(w, keep); changed = true; }
    if (f.ech === BRIGADE ? f.subs.length < 2 : f.units.length < 2) {
      for (const s of f.subs) { const c = w.forms.get(s); if (c) c.parent = 0; }
      const p = f.parent ? w.forms.get(f.parent) : undefined; if (p) p.subs = p.subs.filter((x) => x !== f.id);
      w.forms.delete(f.id); changed = true;
    }
  }
  if (changed) reindex(w);
}

/** Sizes of k near-equal parts of n, each at most `max` (k = ceil(n / max)); empty when n is 0. */
function parts(n: number, max: number): number[] { if (n <= 0) return []; const k = Math.ceil(n / max); return Array.from({ length: k }, (_, c) => Math.floor(n / k) + (c < n % k ? 1 : 0)); }
export interface TidyPlan {
  /** Units of each new company (2 to 4, one arm). */
  companies: number[][];
  /** Which companies (indices) make each new battalion (2 to 4, one arm). */
  battalions: number[][];
  /** Which battalions (indices) make each new brigade (2 to 4). */
  brigades: number[][];
  /** Units left over (a lone unit of its arm). */
  loose: number[];
}
/** Tidy up (army-management plan 6.10c): turn loose units into companies of up to 4 by arm, battalions of up to 4 companies, and a brigade over battalions. Pure, so the Hub can preview it. */
export function tidyPlan(byArm: [string, number[]][]): TidyPlan {
  const plan: TidyPlan = { companies: [], battalions: [], brigades: [], loose: [] };
  const allBats: number[] = [];
  for (const [, units] of byArm) {
    if (units.length < 2) { plan.loose.push(...units); continue; }
    const first = plan.companies.length; let at = 0;
    for (const n of parts(units.length, 4)) { plan.companies.push(units.slice(at, at + n)); at += n; }
    const cs = plan.companies.length - first; let cat = first;
    for (const n of cs >= 2 ? parts(cs, 4) : []) { plan.battalions.push(Array.from({ length: n }, (_, k) => cat + k)); allBats.push(plan.battalions.length - 1); cat += n; }
  }
  let bat = 0;
  for (const n of allBats.length >= 2 ? parts(allBats.length, 4) : []) { plan.brigades.push(allBats.slice(bat, bat + n)); bat += n; }
  return plan;
}
/** Tidy up at a place: apply the plan to your idle loose ground units standing there. Returns why not, or null. */
export function tidy(w: World, owner: number, node: number): string | null {
  const byArm = new Map<string, number[]>();
  for (let u = 0; u < w.count; u++) {
    if (w.owner[u] !== owner || (w.str[u] as number) <= 0 || w.node[u] !== node || w.routes[u] || (w.dest[u] as number) >= 0 || (w.carrier[u] as number) >= 0 || !isGround(w.kind[u] as number) || formOf(w, u)) continue;
    const a = armOf(w.kind[u] as number), l = byArm.get(a); if (l) l.push(u); else byArm.set(a, [u]);
  }
  const plan = tidyPlan([...byArm].sort((a, b) => a[0].localeCompare(b[0])));
  if (!plan.companies.length) return 'Nothing to tidy: it needs at least 2 loose units of one kind standing still here.';
  const comps = plan.companies.map((us) => group(w, owner, us, COMPANY));
  const bats = plan.battalions.map((cs) => group(w, owner, cs.flatMap((c) => (comps[c] as Formation).units), BATTALION));
  for (const bs of plan.brigades) group(w, owner, bs.flatMap((b) => (bats[b] as Formation).units), BRIGADE);
  return null;
}
