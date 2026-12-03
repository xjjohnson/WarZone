import type { Battle, BattleEnd } from './rounds.js';
import type { Parade } from './parade.js';
import { createWorld, type World } from './world.js';
import { createRng } from './rng.js';
import { rebuildBlocked } from './supply.js';
import type { Place } from './places.js';
import type { Division } from './divisions.js';
import type { Formation } from './formations.js';
import type { FieldWork } from './fieldworks.js';
import type { Agent, Incident } from './spies.js';
import type { Contact } from './sense.js';
import type { Stand } from './standing.js';
import type { Mark } from './intent.js';
import type { Step } from './steps.js';
import type { Pending } from './comms.js';
import type { Sortie, SortieReport } from './sortie.js';
import type { NavalOrder } from './harbour.js';
import type { Scn } from './scenario.js';
import type { Pair } from './ai/ladder.js';
import type { FeedItem } from './feed.js';
import type { NewsItem, LedgerItem, Proposal } from './nations.js';

/** Current save schema. Bump it when the layout changes and add MIGRATE[old] that upgrades one step. */
export const SAVE_V = 29;
/** v1 had only free-moving demo units; v2 adds road units and blown edges. */
export const MIGRATE: Record<number, (s: SaveData) => SaveData> = {
  /** v28 had no scenario: milestones and the Chronicle start empty and no mode applies. */
  28: (s) => ({ ...s, v: 29, scn: null }),
  /** v27 had no standing postures and held away attacks off. */
  27: (s) => ({ ...s, v: 28, standing: [], attacksAway: false, heldFire: 0 }),
  /** v25 had no assaults or capital shock: places carry no assault, and nobody is in shock. */
  /** v26 had no formations. */
  26: (s) => ({ ...s, v: 27, forms: [], formNext: 1, formOrd: [] }),
  25: (s) => ({ ...s, v: 26, shock: [] }),
  /** v3 had no supply state; start every unit full and the game date at December 1. */
  /** v8 had no cross-country movement: every unit stays on its old movement rules. */
  /** v9 had no transports: nobody is aboard anything. */
  /** v10 had no home awareness: nobody holds a state yet. */
  /** v12 had one supply value: it becomes Rations, and Ammo and Parts start at the same level; depots start stocked; old units keep no fall-back order. */
  /** v13 had no comms: every unit on Normal, nothing on its way. */
  /** v14 had no disabled systems. */
  /** v22 had no treaties, proposals or breakers. */
  22: (s) => ({ ...s, v: 23, treaties: [], proposals: [], breakers: [], deals: [] }),
  /** v23 had no aid (influence). */
  23: (s) => ({ ...s, v: 24, aid: [] }),
  /** v24 had no parades, alert levels or hollow-word memory. */
  24: (s) => ({ ...s, v: 25, parades: [], alert: [], hollow: [] }),
  /** v21 had no ladder, news, ledger or wars: the opening peace is a week. */
  21: (s) => ({ ...s, v: 22, ladder: [], news: [], ledger: [], wars: [], peaceUntil: 100800 }),
  /** v20 had no computer nations. */
  20: (s) => ({ ...s, v: 21, nations: [] }),
  /** v19 had no missions. */
  19: (s) => ({ ...s, v: 20, missions: [] }),
  /** v18 had no market: prices at 1. */
  18: (s) => ({ ...s, v: 19, market: [1, 1, 1, 1] }),
  /** v17 had no research: nothing researched. */
  17: (s) => ({ ...s, v: 18, research: [] }),
  /** v16 had no economy: everyone Ready, tax rate 1, nobody broke. */
  16: (s) => ({ ...s, v: 17, ready: s.x.map(() => 1), wake: s.x.map(() => 0), taxRate: [], broke: [] }),
  /** v15 had no equipment: empty slots, first loadout. */
  15: (s) => ({ ...s, v: 16, mods: s.x.flatMap(() => [0, 0]), load: s.x.map(() => 0), fitLeft: s.x.map(() => 0), fitSlot: s.x.map(() => 0), fitMod: s.x.map(() => 0) }),
  14: (s) => ({ ...s, v: 15, dis: [] }),
  13: (s) => ({ ...s, v: 14, emit: s.x.map(() => 1), pending: [], outbox: [] }),
  12: (s) => ({ ...s, v: 13, ammo: [...s.sup], parts: [...s.sup], cargo: s.kind.map((k) => (k === 0 ? 300 : 0)), fallback: s.x.map(() => 0), fellBack: s.x.map(() => 0), depotStock: s.depots.map(() => [1500, 1500, 1500, 1500]) }),
  /** v11 had no treasury. */
  11: (s) => ({ ...s, v: 12, funds: [] }),
  10: (s) => ({ ...s, v: 11, held: [], rep: [] }),
  9: (s) => ({ ...s, v: 10, carrier: s.x.map(() => -1), busy: s.x.map(() => 0), unloading: s.x.map(() => 0) }),
  8: (s) => ({ ...s, v: 9, xc: s.x.map(() => 0) }),
  7: (s) => ({ ...s, v: 8, agents: [], counterintel: [], incidents: [], nextAgent: 1 }),
  6: (s) => ({ ...s, v: 7, places: [] }),
  5: (s) => ({ ...s, v: 6, str: s.x.map(() => 100), mor: s.x.map(() => 100), still: s.x.map(() => 0) }),
  4: (s) => ({ ...s, v: 5, alt: s.x.map(() => 0) }),
  3: (s) => ({ ...s, v: 4, fuel: s.x.map(() => 100), sup: s.x.map(() => 100), workEdge: s.x.map(() => -1), workLeft: s.x.map(() => 0), depots: [], opened: [], startDay: 335 }),
  /** v2 had no contact lists. */
  2: (s) => ({ ...s, v: 3, contacts: [] }),
  1: (s) => ({ ...s, v: 2, kind: s.x.map(() => 0), node: s.x.map(() => -1), dest: s.x.map(() => -1), leg: s.x.map(() => 0), along: s.x.map(() => 0), routes: s.x.map(() => null), blown: [] }),
};

export interface SaveData {
  v: number;
  build: string;
  seed: number;
  tick: number;
  rng: number;
  count: number;
  x: number[]; y: number[]; tx: number[]; ty: number[]; owner: number[];
  kind: number[]; node: number[]; dest: number[]; leg: number[]; along: number[];
  routes: ({ nodes: number[]; edges: number[] } | null)[];
  blown: number[];
  /** Contact lists, one entry per nation: [nation, contacts]. */
  contacts: [number, Contact[]][];
  places: [number, Place][];
  /** Nations without a national capital and the tick it fell (4B.7). */
  shock: [number, number][];
  /** Formations (7.1), the next id and per-nation counters. */
  forms: Formation[]; formNext: number; formOrd: [number, number][];
  works?: FieldWork[]; nextWork?: number;
  /** Battles in rounds: per-unit contact ticks, fights in progress and the last finished ones. Optional (older saves start with none). */
  eng?: number[]; battles?: Battle[]; battleNext?: number; battleEnds?: BattleEnd[];
  /** Standing postures as [unit, posture], and the Away mode rule and count (v28). */
  standing?: [number, Stand][]; intents?: [number, Mark][]; escort?: [number, number][]; steps?: [number, { intent: number; node: number; share?: number }[]][]; divs?: Division[]; divOf?: [number, number][]; divNext?: number; policy?: [number, number[]][]; unitSet?: [number, number][]; attacksAway?: boolean; heldFire?: number; scn?: Scn | null;
  /** Based aircraft as [unit, sortie], the sortie reports and naval orders (air and naval plan). Optional: older saves have none, and their aircraft are based once they stand on a base. */
  air?: [number, Sortie][]; sortieLog?: SortieReport[]; naval?: [number, NavalOrder][];
  agents: Agent[]; counterintel: [number, number][]; incidents: Incident[]; nextAgent: number;
  alt: number[]; str: number[]; mor: number[]; still: number[]; xc: number[]; carrier: number[]; busy: number[]; unloading: number[];
  held: [number, number[]][]; rep: [number, [number, number][]][]; funds: [number, number][];
  fuel: number[]; sup: number[]; workEdge: number[]; workLeft: number[];
  ammo: number[]; parts: number[]; cargo: number[]; fallback: number[]; fellBack: number[]; depotStock: number[][];
  /** Disabled systems as [unit, system, ticks left] for each one out. */
  dis: [number, number, number][];
  treaties: [number, { kind: number; since: number }][]; proposals: Proposal[]; breakers: [number, number][]; deals: [number, number][]; aid: [number, number][]; parades: Parade[]; alert: [number, number][]; hollow: [number, number][]; trust?: [number, number][]; warBy?: [number, number][]; asked?: [number, number][];
  ladder: [number, Pair][]; feed?: FeedItem[]; news: NewsItem[]; ledger: LedgerItem[]; wars: [number, number][]; peaceUntil: number;
  nations: [number, { arch: number; t: number[]; start: number[] }][];
  market: number[]; missions: [number, { list: { kind: number; base: number; need: number; reward: number }[]; wait: number; done: number }][];
  research: [number, { done: number[]; cur: number; got: number }][];
  ready: number[]; wake: number[]; taxRate: [number, number][]; broke: [number, number][];
  mods: number[]; load: number[]; fitLeft: number[]; fitSlot: number[]; fitMod: number[];
  emit: number[]; pending: Pending[]; outbox: [number, Contact[]][];
  depots: [number, number][]; opened: number[]; startDay: number;
  /** Checksum of the map pack the road units were on, so a different map is noticed. */
  graph?: string;
}

const copyPlace = (p: Place): Place => {
  const c: Place = { ...p };
  if (p.rep) c.rep = { ...p.rep };
  if (p.fd) c.fd = { ...p.fd };
  if (p.b) c.b = [...p.b];
  if (p.bq) c.bq = { ...p.bq };
  if (p.bqn) c.bqn = p.bqn.map((j) => ({ ...j }));
  if (p.lay) c.lay = p.lay.map((i) => ({ ...i }));
  if (p.as) c.as = { ...p.as };
  if (p.post) c.post = [...p.post];
  if (p.sq) c.sq = p.sq.map((q) => ({ ...q }));
  if (p.q) c.q = Object.fromEntries(Object.entries(p.q).map(([k, v]) => [k, v.map((j) => ({ ...j }))]));
  return c;
};

export function toSave(w: World, build = 'dev'): SaveData {
  const f = (a: Float32Array | Int32Array | Uint8Array): number[] => Array.from(a.subarray(0, w.count));
  return { v: SAVE_V, build, seed: w.seed, tick: w.tick, rng: w.rng.state(), count: w.count, x: f(w.x), y: f(w.y), tx: f(w.tx), ty: f(w.ty), owner: f(w.owner), kind: f(w.kind), node: f(w.node), dest: f(w.dest), leg: f(w.leg), along: f(w.along), routes: w.routes.slice(0, w.count), blown: [...w.blown].sort((a, b) => a - b), works: w.works.map((k) => ({ ...k })), nextWork: w.nextWork, air: [...w.air].sort((a, b) => a[0] - b[0]).map(([u, q]) => [u, { ...q }] as [number, Sortie]), sortieLog: w.sortieLog.map((r) => ({ ...r })), naval: [...w.naval].sort((a, b) => a[0] - b[0]).map(([u, o]) => [u, { ...o }] as [number, NavalOrder]), intents: [...w.intents].sort((a, b) => a[0] - b[0]), escort: [...w.escort].sort((a, b) => a[0] - b[0]), steps: [...w.steps].sort((a, b) => a[0] - b[0]).map(([u, l]) => [u, l.map((s) => ({ ...s }))] as [number, Step[]]), divs: [...w.divs.values()].sort((a, b) => a.id - b.id).map((d) => ({ ...d })), divOf: [...w.divOf].sort((a, b) => a[0] - b[0]), divNext: w.divNext, policy: [...w.policy].sort((a, b) => a[0] - b[0]).map(([k, v]) => [k, [...v]] as [number, number[]]), unitSet: [...w.unitSet].sort((a, b) => a[0] - b[0]), standing: [...w.standing].sort((a, b) => a[0] - b[0]).map(([u, s]) => [u, { ...s, pts: [...s.pts] }] as [number, Stand]), attacksAway: w.attacksWhileAway, heldFire: w.heldFire, scn: w.scn ? JSON.parse(JSON.stringify(w.scn)) as Scn : null, agents: w.agents.map((a) => ({ ...a })), counterintel: [...w.counterintel].sort((a, b) => a[0] - b[0]), incidents: w.incidents.map((i) => ({ ...i })), nextAgent: w.nextAgent, places: [...w.places].sort((a, b) => a[0] - b[0]).map(([n, p]) => [n, copyPlace(p)] as [number, Place]), shock: [...w.shock].sort((a, b) => a[0] - b[0]), forms: [...w.forms.values()].sort((a, b) => a.id - b.id).map((f) => ({ ...f, units: [...f.units], subs: [...f.subs] })), formNext: w.formNext, formOrd: [...w.formOrd].sort((a, b) => a[0] - b[0]), funds: [...w.funds].sort((a, b) => a[0] - b[0]), treaties: [...w.treaties].sort((a, b) => a[0] - b[0]).map(([k, v]) => [k, { ...v }] as [number, { kind: number; since: number }]), proposals: w.proposals.map((p) => ({ ...p })), breakers: [...w.breakers].sort((a, b) => a[0] - b[0]), aid: [...w.aid].sort((a, b) => a[0] - b[0]), parades: w.parades.map((p) => ({ ...p })), alert: [...w.alert].sort((a, b) => a[0] - b[0]), hollow: [...w.hollow].sort((a, b) => a[0] - b[0]), trust: [...w.trust].sort((a, b) => a[0] - b[0]), warBy: [...w.warBy].sort((a, b) => a[0] - b[0]), asked: [...w.asked].sort((a, b) => a[0] - b[0]), deals: [...w.deals].sort((a, b) => a[0] - b[0]), ladder: [...w.ladder].sort((a, b) => a[0] - b[0]).map(([k, p]) => [k, { ...p, reasons: [...p.reasons] }] as [number, Pair]), feed: w.feed.map((f) => ({ ...f })), news: w.news.map((n) => ({ ...n })), ledger: w.ledger.map((l) => ({ ...l })), wars: [...w.wars].sort((a, b) => a[0] - b[0]), peaceUntil: w.peaceUntil, nations: [...w.nations].sort((a, b) => a[0] - b[0]).map(([n, a]) => [n, { arch: a.arch, t: [...a.t], start: [...a.start] }] as [number, { arch: number; t: number[]; start: number[] }]), market: [...w.market], missions: [...w.missions].sort((a, b) => a[0] - b[0]).map(([o, m]) => [o, { list: m.list.map((x) => ({ ...x })), wait: m.wait, done: m.done }] as [number, { list: { kind: number; base: number; need: number; reward: number }[]; wait: number; done: number }]), research: [...w.research].sort((a, b) => a[0] - b[0]).map(([o, r]) => [o, { done: [...r.done], cur: r.cur, got: r.got }] as [number, { done: number[]; cur: number; got: number }]), ready: f(w.ready), wake: f(w.wake), taxRate: [...w.taxRate].sort((a, b) => a[0] - b[0]), broke: [...w.broke].sort((a, b) => a[0] - b[0]), alt: f(w.alt), str: f(w.str), mor: f(w.mor), still: f(w.still), eng: f(w.eng), battles: w.battles.map((b) => ({ ...b, join: { ...b.join }, units: [...b.units], start: b.start.map((q) => [...q] as [number, number]) })), battleNext: w.battleNext, battleEnds: w.battleEnds.map((e) => ({ ...e, sides: e.sides.map((q) => ({ ...q })) })), xc: f(w.xc), held: [...w.held].sort((a, b) => a[0] - b[0]).map(([n, s]) => [n, [...s].sort((a, b) => a - b)] as [number, number[]]), rep: [...w.rep].sort((a, b) => a[0] - b[0]).map(([n, m]) => [n, [...m].sort((a, b) => a[0] - b[0])] as [number, [number, number][]]), carrier: f(w.carrier), busy: f(w.busy), unloading: f(w.unloading), fuel: f(w.fuel), sup: f(w.sup), ammo: f(w.ammo), parts: f(w.parts), cargo: f(w.cargo), fallback: f(w.fallback), fellBack: f(w.fellBack), emit: f(w.emit), mods: [...w.mods.subarray(0, w.count * 2)], load: f(w.load), fitLeft: f(w.fitLeft), fitSlot: [...w.fitSlot.subarray(0, w.count)], fitMod: f(w.fitMod), dis: [...w.dis.subarray(0, w.count * 4)].flatMap((v, k) => (v > 0 ? [[k >> 2, k & 3, v] as [number, number, number]] : [])), pending: w.pending.map((p) => ({ owner: p.owner, at: p.at, c: { ...p.c } })), outbox: [...w.outbox].map(([u, m]) => [u, [...m.values()].map((c) => ({ ...c }))] as [number, Contact[]]), depotStock: w.depotStock.map((s) => [...s]), workEdge: f(w.workEdge), workLeft: f(w.workLeft), depots: w.depots.map((d) => [d[0], d[1]] as [number, number]), opened: [...w.opened].sort((a, b) => a - b), startDay: w.startDay, contacts: [...w.contacts].map(([o, m]) => [o, [...m.values()]] as [number, Contact[]]) };
}

/** Why a save cannot load, or null. */
export function saveWhy(s: { v?: number }): string | null {
  if (typeof s.v !== 'number') return 'not a Frontline save';
  if (s.v > SAVE_V) return 'saved by a newer version';
  for (let v = s.v; v < SAVE_V; v++) if (!MIGRATE[v]) return `no migration from version ${v}`;
  return null;
}

export function fromSave(s: SaveData): World {
  const why = saveWhy(s);
  if (why) throw new Error(why);
  let d = s;
  while (d.v < SAVE_V) d = (MIGRATE[d.v] as (s: SaveData) => SaveData)(d);
  const w = createWorld(d.seed);
  w.tick = d.tick; w.rng = createRng(d.rng); w.count = d.count;
  w.x.set(d.x); w.y.set(d.y); w.tx.set(d.tx); w.ty.set(d.ty); w.owner.set(d.owner);
  w.kind.set(d.kind); w.node.set(d.node); w.dest.set(d.dest); w.leg.set(d.leg); w.along.set(d.along);
  d.routes.forEach((r, i) => { w.routes[i] = r; });
  w.blown = new Set(d.blown);
  w.agents = d.agents.map((a) => ({ ...a })); w.counterintel = new Map(d.counterintel); w.incidents = d.incidents.map((i) => ({ ...i })); w.nextAgent = d.nextAgent;
  w.places = new Map(d.places.map(([n, p]) => [n, copyPlace(p)] as [number, Place])); w.shock = new Map(d.shock ?? []); w.intents = new Map(d.intents ?? []); w.air = new Map((d.air ?? []).map(([u, q]) => [u, { ...q }] as [number, Sortie])); w.sortieLog = (d.sortieLog ?? []).map((r) => ({ ...r })); w.naval = new Map((d.naval ?? []).map(([u, o]) => [u, { ...o }] as [number, NavalOrder])); w.escort = new Map(d.escort ?? []); w.steps = new Map((d.steps ?? []).map(([u, l]) => [u, l.map((s) => ({ ...s }))] as [number, Step[]])); w.divs = new Map((d.divs ?? []).map((x) => [x.id, { ...x }] as [number, Division])); w.divOf = new Map(d.divOf ?? []); w.divNext = d.divNext ?? 1; w.policy = new Map((d.policy ?? []).map(([k, v]) => [k, [...v]] as [number, number[]])); w.unitSet = new Map(d.unitSet ?? []); w.refusals = []; w.standing = new Map((d.standing ?? []).map(([u, s]) => [u, { ...s, pts: [...s.pts] }] as [number, Stand])); w.attacksWhileAway = !!d.attacksAway; w.heldFire = d.heldFire ?? 0; w.scn = d.scn ? JSON.parse(JSON.stringify(d.scn)) as Scn : null; w.forms = new Map((d.forms ?? []).map((f) => [f.id, { ...f, units: [...f.units], subs: [...f.subs] }] as [number, Formation])); w.formNext = d.formNext ?? 1; w.formOrd = new Map(d.formOrd ?? []); w.funds = new Map(d.funds); w.treaties = new Map(d.treaties.map(([k, v]) => [k, { ...v }])); w.proposals = d.proposals.map((p) => ({ ...p })); w.breakers = new Map(d.breakers); w.deals = new Map(d.deals); w.aid = new Map(d.aid ?? []); w.parades = (d.parades ?? []).map((p) => ({ ...p })); w.alert = new Map(d.alert ?? []); w.hollow = new Map(d.hollow ?? []); w.trust = new Map(d.trust ?? []); w.warBy = new Map(d.warBy ?? []); w.asked = new Map(d.asked ?? []); w.ladder = new Map(d.ladder.map(([k, p]) => [k, { ...p, reasons: [...p.reasons] }] as [number, Pair])); w.feed = (d.feed ?? []).map((f) => ({ ...f })); w.news = d.news.map((n) => ({ ...n })); w.ledger = d.ledger.map((l) => ({ ...l })); w.wars = new Map(d.wars); w.peaceUntil = d.peaceUntil; w.nations = new Map(d.nations.map(([n, a]) => [n, { arch: a.arch, t: [...a.t], start: [...a.start] }])); w.market = [...d.market]; w.missions = new Map(d.missions.map(([o, m]) => [o, { list: m.list.map((x) => ({ ...x })), wait: m.wait, done: m.done }])); w.research = new Map(d.research.map(([o, r]) => [o, { done: [...r.done], cur: r.cur, got: r.got }])); w.ready.set(d.ready); w.wake.set(d.wake); w.taxRate = new Map(d.taxRate); w.broke = new Map(d.broke); w.alt.set(d.alt); w.str.set(d.str); w.mor.set(d.mor); w.still.set(d.still); if (d.eng) w.eng.set(d.eng); w.battles = (d.battles ?? []).map((b) => ({ ...b, join: { ...b.join }, units: [...b.units], start: b.start.map((q) => [...q] as [number, number]) })); w.battleNext = d.battleNext ?? 1; w.battleEnds = (d.battleEnds ?? []).map((e) => ({ ...e, sides: e.sides.map((q) => ({ ...q })) })); w.xc.set(d.xc); w.held = new Map(d.held.map(([n, s]) => [n, new Set(s)])); w.rep = new Map(d.rep.map(([n, m]) => [n, new Map(m)])); w.carrier.set(d.carrier); w.busy.set(d.busy); w.unloading.set(d.unloading); w.fuel.set(d.fuel); w.sup.set(d.sup); w.ammo.set(d.ammo); w.parts.set(d.parts); w.cargo.set(d.cargo); w.fallback.set(d.fallback); w.fellBack.set(d.fellBack); w.emit.set(d.emit); w.mods.set(d.mods); w.load.set(d.load); w.fitLeft.set(d.fitLeft); w.fitSlot.set(d.fitSlot); w.fitMod.set(d.fitMod); for (const [u, s, v] of d.dis) w.dis[u * 4 + s] = v; w.pending = d.pending.map((p) => ({ owner: p.owner, at: p.at, c: { ...p.c } })); w.outbox = new Map(d.outbox.map(([u, cs]) => [u, new Map(cs.map((c) => [c.unit, { ...c }] as [number, Contact]))])); w.depotStock = d.depotStock.map((s) => [...s]); w.workEdge.set(d.workEdge); w.workLeft.set(d.workLeft);
  w.depots = d.depots.map((x) => [x[0], x[1]] as [number, number]); w.opened = new Set(d.opened); w.startDay = d.startDay;
  w.works = (d.works ?? []).map((k) => ({ ...k })); w.nextWork = d.nextWork ?? 1;
  w.supplyDirty = true; w.dayKey = -1;
  rebuildBlocked(w);
  w.contacts = new Map(d.contacts.map(([o, cs]) => [o, new Map(cs.map((c) => [c.unit, c] as [number, Contact]))]));
  for (let i = 0; i < d.count; i++) w.blocked[i] = (w.dest[i] as number) >= 0 && !w.routes[i] ? 1 : 0;
  return w;
}

// TextEncoder/TextDecoder exist in every host (browsers, workers, Node); declared here because the sim compiles without DOM or Node types.
declare const TextEncoder: new () => { encode(s: string): Uint8Array };
declare const TextDecoder: new () => { decode(b: Uint8Array): string };
export const encodeSave = (s: SaveData): Uint8Array => new TextEncoder().encode(JSON.stringify(s));
export const decodeSave = (b: Uint8Array): SaveData => JSON.parse(new TextDecoder().decode(b)) as SaveData;
