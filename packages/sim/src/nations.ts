// AI nations (design 12, Phase 5). 5.1: each AI nation has a personality and a strategic think every 30 game minutes in
// which it reads every other nation from its own knowledge. 5.2: that think weighs an attack on each of them (utility),
// climbs and falls back along the escalation ladder, issues ultimatums, records near-misses and declares war.
import { makePersonality, drifted, neededRatio, ARCHETYPES, PRIDE, HONOR } from './ai/personality.js';
import { plan, OP_TICKS, type Posture } from './ai/operations.js';
import { planAirSea } from './ai/airsea.js';
import { sortieWhy } from './sortie.js';
import { navalWhy } from './harbour.js';
import { buildWhy, trainWhy } from './production.js';
import { knowledgeOf, WORTH } from './ai/knowledge.js';
import { perceiveAs, ratio, type Perceived } from './ai/perception.js';
import { evaluate } from './ai/utility.js';
import { advance, newPair, intentOf, STEP_METER, COLD, MOBILIZATION, ULTIMATUM, INCIDENT, WAR, U_NONE, U_WAIT, U_PAID, U_REFUSED, ULTIMATUM_TICKS, CALM_AFTER_TRIBUTE, type Pair, type LadderEvent } from './ai/ladder.js';
import { setReadiness as setUnitReadiness, readinessWhy } from './economy.js';
import { opinion, evalProposal, treatyOf, atWarWith, alliesOf, PEACE, NAP, TRADE, ALLIANCE, DAY, CEASEFIRE_AFTER, WEARY_AFTER, TRUST_START, HELP, SELL, HELP_COOLDOWN, helpAnswer, R_ASKED, R_FUNDS, R_NOALLY, R_TERMS, peaceAnswer, noTerms, PAY_STEPS, MAX_TOWNS, TOWN_M, type PeaceTerms } from './ai/diplomacy.js';
import { pairKey, warKey } from './pairs.js';
import { PARADE_TICKS, PARADE_COST } from './parade.js';
import { placeTier, CORE, MID, cede } from './places.js';
import { KINDS } from './nav.js';
import { quote } from './market.js';
import { influenceOf, UNION_AT, AID_CAP, AID_PER_M, AID_STEPS } from './influence.js';
import { provokedNow } from './scenario.js';
import type { World } from './world.js';

/** A computer-run nation: archetype index, its six weights now, and the weights it started with (drift stays near them). */
export interface AiNation { arch: number; t: number[]; start: number[] }
/** Strategic think interval: 30 game minutes at 6 s per tick (design 12.8). */
export const THINK_TICKS = 300;
/** While the app is closed (catch-up and look-ahead) the slow-moving layers run this many times less often, so twelve hours finish in seconds. */
export const AWAY_SLOW = 3;
/** Opening peace, in ticks (design 12.1): no AI leaves Cold before it. A week of game time by default; `peace` sets it. */
export const OPENING_PEACE = 7 * 14400;

/** What a nation concluded about another at its last think: the perceived band and its own power over the target's perceived power. */
export interface Assessment extends Perceived { ratio: number }

/** News and ledger kinds. News is what the feed shows: a, b are nations, x a number (the demand in millions). */
export const N_TENSION = 0, N_MOBILIZE = 1, N_ULTIMATUM = 2, N_INCIDENT = 3, N_WAR = 4, N_STANDDOWN = 5, N_PAID = 6, N_REFUSED = 7, N_TREATY = 8, N_PEACE = 9, N_BREAK = 10, N_UNION = 11, N_HOLLOW = 12, N_JOIN = 13, N_SNEAK = 14;
export interface NewsItem { tick: number; kind: number; a: number; b: number; x: number }
/** A call-off that deterred: `by` considered attacking `target` and held back for `blocker` (utility.ts), after reaching ladder step `step`. */
export interface LedgerItem { tick: number; by: number; target: number; blocker: number; step: number }
export const NEWS_MAX = 80, LEDGER_MAX = 200;

export { pairKey, warKey };
export const atWar = (w: World, a: number, b: number): boolean => w.wars.has(warKey(a, b));

/** Make a nation computer-run with an archetype (index into ARCHETYPES); its weights come from the game seed. */
export function setNation(w: World, nation: number, arch: number): void {
  const a = Math.max(0, Math.min(ARCHETYPES.length - 1, Math.round(arch)));
  const t = makePersonality(w.seed, nation, a);
  w.nations.set(nation, { arch: a, t, start: [...t] });
}
/** Move one trait by an event (an insult, a betrayal, a humiliation); it stays within DRIFT_MAX of its start. */
export function drift(w: World, nation: number, trait: number, delta: number): void {
  const n = w.nations.get(nation); if (!n) return;
  n.t = drifted(n.t, n.start, trait, delta);
}

/** Read every other nation as `nation` perceives it, from its own knowledge only. */
export function assess(w: World, nation: number): Map<number, Assessment> {
  const n = w.nations.get(nation), out = new Map<number, Assessment>();
  if (!n) return out;
  const k = knowledgeOf(w, nation);
  for (const other of k.nations) {
    if (other === nation) continue;
    const p = perceiveAs(k, other, n.t);
    out.set(other, { ...p, ratio: ratio(k, p) });
  }
  return out;
}

const post = (w: World, kind: number, a: number, b: number, x = 0): void => { w.news.push({ tick: w.tick, kind, a, b, x }); if (w.news.length > NEWS_MAX) w.news.shift(); };
export const pairOf = (w: World, a: number, b: number): Pair => { const k = pairKey(a, b); let p = w.ladder.get(k); if (!p) { p = newPair(); w.ladder.set(k, p); } return p; };

// ---------- trust (design 13: a nation's trust in another, 0 to 100) ----------
export const trustOf = (w: World, a: number, b: number): number => w.trust.get(pairKey(a, b)) ?? TRUST_START;
const setTrust = (w: World, a: number, b: number, v: number): void => { w.trust.set(pairKey(a, b), Math.max(0, Math.min(100, v))); };
/** What breaking a treaty of each kind costs in trust before scaling (non-aggression, trade, alliance). */
export const TRUST_DROP: Record<number, number> = { 0: 5, 1: 12, 2: 10, 3: 25 };
/** Peaceful mode and Guided start never matter here: war is always allowed, but declaring it without a treaty still costs a little trust (kind 0 above). */
/** Trust gained per strategic think (30 game minutes) while a treaty is kept, and the slow drift back toward 50 without one. */
export const TRUST_GAIN: Record<number, number> = { 1: 0.25, 2: 0.25, 3: 0.4 };
export const TRUST_DRIFT = 0.05;
/**
 * A treaty of `kind` between `breaker` and `victim` was broken by `breaker`. Every other computer nation trusts the breaker less, the
 * victim most of all. A nation that is a really good friend of the breaker (an ally, or opinion 40 or more) barely cares, a friend
 * (opinion 20) cares half, and nations that keep their word (high honor) take it harder.
 */
export function dropTrust(w: World, breaker: number, victim: number, kind: number): void {
  const base = TRUST_DROP[kind] ?? 10;
  for (const y of [...w.nations.keys()].sort((a, b) => a - b)) {
    if (y === breaker) continue;
    const n = w.nations.get(y) as AiNation;
    let f = 1.5;
    if (y !== victim) {
      const d = knowledgeOf(w, y).diplo, op = opinion(d, n.t, y, breaker).total;
      f = (treatyOf(d, y, breaker) === ALLIANCE || op >= 40 ? 0.2 : op >= 20 ? 0.5 : 1) * (0.6 + 0.8 * (n.t[HONOR] as number));
    }
    setTrust(w, y, breaker, trustOf(w, y, breaker) - base * f);
  }
}
/** Trust moves a little every strategic think: up while a treaty is kept, back toward 50 otherwise. */
function trustThink(w: World, a: number, t: number): void {
  const tr = w.treaties.get(warKey(a, t))?.kind ?? 0, v = trustOf(w, a, t);
  if (atWar(w, a, t)) return;
  if (tr) setTrust(w, a, t, v + (TRUST_GAIN[tr] ?? 0.25));
  else if (v !== TRUST_START) setTrust(w, a, t, v > TRUST_START ? Math.max(TRUST_START, v - TRUST_DRIFT) : Math.min(TRUST_START, v + TRUST_DRIFT));
}

/** Declare war: both sides go to the War step, remember the injury, and everyone in the news hears of it. */
export function declareWar(w: World, a: number, b: number, defensive = false): void {
  if (atWar(w, a, b)) return;
  // attacking a treaty partner breaks the treaty, and the world remembers
  const had = treatyOf(plainDiplo(w), a, b);
  if (had) { w.treaties.delete(warKey(a, b)); if (!defensive) { w.breakers.set(a, w.tick); dropTrust(w, a, b, had); } }
  w.wars.set(warKey(a, b), w.tick); if (!defensive) w.warBy.set(warKey(a, b), a);
  for (const [x, y] of [[a, b], [b, a]] as const) { const p = pairOf(w, x, y); p.step = WAR; p.since = w.tick; p.grudge = Math.min(2, p.grudge + 0.5); p.ult = U_NONE; }
  post(w, N_WAR, a, b);
  // the target's allies come to its side (design 13.5): computer nations that keep their word and are not already stretched
  if (!defensive) for (const ally of alliesOf(plainDiplo(w), b)) {
    const n = w.nations.get(ally); if (!n || ally === a || atWar(w, ally, a) || (n.t[3] as number) <= 0.4 || [...w.wars.keys()].filter((k) => Math.floor(k / 65536) === ally || k % 65536 === ally).length >= 2) continue;
    declareWar(w, ally, a, true);
  }
}
/**
 * The player (or any nation run by a person) declares war on `on`. War is always allowed and never required (design 12): a
 * treaty with them is broken (trust falls with everyone, most with them), and even without a treaty other nations trust an
 * aggressor a little less. Their allies may come to their side. Returns why it was refused, or an empty string.
 */
export function declareBy(w: World, owner: number, on: number): string {
  if (on === owner || on < 0 || !w.nations.has(on)) return 'There is no such nation to declare war on.';
  if (atWar(w, owner, on)) return 'You are already at war with them.';
  const had = treatyOf(plainDiplo(w), owner, on);
  declareWar(w, owner, on);
  if (!had) dropTrust(w, owner, on, 0);
  return '';
}
/** Just the treaty list in the shape diplomacy.ts reads, for code that already holds the world. */
function plainDiplo(w: World): import('./ai/diplomacy.js').Diplo {
  return { treaties: [...w.treaties].sort((x, y) => x[0] - y[0]).map(([k, v]) => [Math.floor(k / 65536), k % 65536, v.kind, v.since] as [number, number, number, number]), wars: [], grudge: new Map(), breakers: new Map(), step: new Map(), lastDeal: new Map(), gap: new Map(), ratio: new Map(), tick: w.tick };
}

/** Pay the demand of a pending ultimatum from `from`: the money moves, the climb resets and the aggressor stays calm for a while. */
export function payUltimatum(w: World, target: number, from: number): boolean {
  const p = w.ladder.get(pairKey(from, target));
  if (!p || p.ult !== U_WAIT) return false;
  const have = w.funds.get(target) ?? 0;
  if (have < p.demand) return false;
  w.funds.set(target, have - p.demand); w.funds.set(from, (w.funds.get(from) ?? 0) + p.demand);
  p.ult = U_PAID; p.step = COLD; p.since = w.tick; p.above = 0; p.calm = w.tick + CALM_AFTER_TRIBUTE;
  post(w, N_PAID, from, target, p.demand);
  return true;
}
export function refuseUltimatum(w: World, target: number, from: number): void {
  const p = w.ladder.get(pairKey(from, target));
  if (!p || p.ult !== U_WAIT) return;
  p.ult = U_REFUSED; post(w, N_REFUSED, from, target, p.demand);
}

/** Put every unit of a nation at a readiness level (mobilising and standing down use Alert and Ready); refused for a broke nation as for the player. */
function setReadiness(w: World, nation: number, level: number): void {
  for (let i = 0; i < w.count; i++) if (w.owner[i] === nation && (w.str[i] as number) > 0 && (w.ready[i] as number) !== level && (w.ready[i] as number) !== 0) if (!readinessWhy(w, i, level)) setUnitReadiness(w, i, level);
}

/** Pairs whose attack was held back during the current Away catch-up (so the briefing counts each once). */
const heldPairs = new WeakMap<World, Set<number>>();
/** The host is catching up time the app was closed (Away mode) or is done with it. */
export function setAway(w: World, on: boolean): void { w.away = on; if (on) heldPairs.delete(w); }

/** The war starts: the nation attacks, unless Away mode holds its fire against a human nation. */
function strike(w: World, a: number, t: number, p: Pair): void {
  p.step = INCIDENT;
  // Away mode: a computer nation keeps climbing but holds its fire against a human nation until that player is back, unless the setting allows attacks
  if (w.away && !w.attacksWhileAway && !w.nations.has(t)) { const held = heldPairs.get(w) ?? new Set<number>(); heldPairs.set(w, held); if (!held.has(a * 65536 + t)) { held.add(a * 65536 + t); w.heldFire++; } } else declareWar(w, a, t);
}
/** Chance that a nation skips the ultimatum and strikes without warning (surprises are allowed sometimes): bold nations that keep their word least. Never in the Guided or provoked-only modes, never against a treaty partner. */
export const SNEAK_MAX = 0.3;
export const sneakChance = (t: readonly number[]): number => Math.min(SNEAK_MAX, 0.5 * (t[0] as number) * (1 - (t[3] as number)));
export function sneaks(w: World, a: number, t: number): boolean {
  const n = w.nations.get(a), sc = w.scn; if (!n) return false;
  if (sc && (sc.provoked || sc.coach === a)) return false;
  if (treatyOf(plainDiplo(w), a, t)) return false;
  return ((Math.imul(w.tick + 1, 2654435761) ^ w.seed ^ Math.imul(a * 65536 + t + 1, 40503)) >>> 0) / 4294967296 < sneakChance(n.t);
}

function apply(w: World, a: number, t: number, ev: LadderEvent, prize: number): void {
  const p = pairOf(w, a, t);
  if (ev.kind === 'nearmiss') { w.ledger.push({ tick: w.tick, by: a, target: t, blocker: ev.blocker, step: 0 }); }
  else if (ev.kind === 'up') {
    if (ev.to === 1) post(w, N_TENSION, a, t);
    else if (ev.to === MOBILIZATION) post(w, N_MOBILIZE, a, t);
    else if (ev.to === ULTIMATUM && sneaks(w, a, t)) { post(w, N_SNEAK, a, t); strike(w, a, t, p); }
    else if (ev.to === ULTIMATUM) { p.ult = U_WAIT; p.demand = Math.max(5, Math.round(0.25 * prize)); p.deadline = w.tick + ULTIMATUM_TICKS; post(w, N_ULTIMATUM, a, t, p.demand); }
    else if (ev.to === INCIDENT) { post(w, N_INCIDENT, a, t); const q = pairOf(w, t, a); q.grudge = Math.min(2, q.grudge + 0.25); }
    else if (ev.to === WAR) strike(w, a, t, p);
  } else if (ev.from >= MOBILIZATION && ev.to < MOBILIZATION) {
    w.ledger.push({ tick: w.tick, by: a, target: t, blocker: ev.blocker, step: ev.from }); post(w, N_STANDDOWN, a, t);
  }
  if (w.ledger.length > LEDGER_MAX) w.ledger.shift();
}

/** The strategic think of one computer nation: answer ultimatums aimed at it, then weigh an attack on every other nation. */
export function think(w: World, a: number): void {
  const n = w.nations.get(a); if (!n) return;
  const k = knowledgeOf(w, a);
  // ultimatums aimed at this nation: it pays when it feels weaker than the demander, scaled by its pride, and can afford it
  for (const [key, p] of [...w.ladder].sort((x, y) => x[0] - y[0])) {
    if (key % 65536 !== a || p.ult !== U_WAIT) continue;
    const from = Math.floor(key / 65536), r = ratio(k, perceiveAs(k, from, n.t));
    if (r < 0.5 + (n.t[PRIDE] as number) && (w.funds.get(a) ?? 0) >= p.demand) payUltimatum(w, a, from); else refuseUltimatum(w, a, from);
  }
  let mobilised = 0;
  for (const t of k.nations) {
    if (t === a) continue;
    const p = pairOf(w, a, t);
    if (atWar(w, a, t)) { p.step = WAR; continue; }
    const sc = w.scn, human = !w.nations.has(t), raw = evaluate(k, t, n.t, p.grudge), wasMob = p.step >= MOBILIZATION;
    // scenario switches (design 15.3): a faster AI needs less to act, a peaceful one acts only when provoked, and the Guided coach may climb to Mobilization inside the opening peace
    const terms = sc && sc.aggr !== 1 ? { ...raw, threshold: raw.threshold / sc.aggr } : raw;
    let peaceUntil = w.peaceUntil, lesson: number | undefined;
    if (sc && human) { if (sc.provoked && !provokedNow(w, a, t)) peaceUntil = Infinity; else if (sc.coach === a && w.tick < w.peaceUntil) lesson = MOBILIZATION; }
    const prize = k.places.filter((q) => q.owner === t).reduce((s, q) => s + q.worth, 0);
    const attract = (n.t[0] as number) * terms.pwin * terms.gain;
    for (const ev of advance(p, terms, n.t, w.tick, peaceUntil, attract, lesson)) apply(w, a, t, ev, prize);
    if (!wasMob && p.step >= MOBILIZATION) setReadiness(w, a, 2);
    if (p.step >= MOBILIZATION && p.step < WAR) mobilised++;
    // the grudge fades slowly
    p.grudge = Math.max(0, p.grudge - 0.01);
  }
  if (!mobilised && [...w.ladder].some(([key, p]) => Math.floor(key / 65536) === a && p.step === COLD && p.since === w.tick)) setReadiness(w, a, 1);
}

// ---------- treaties, proposals and peace (design 13) ----------
export interface Proposal { from: number; to: number; kind: number; tick: number; /** Ceasefire terms (only on a ceasefire). */ terms?: PeaceTerms; /** A call for help: the nation it wants you to fight. */ target?: number; /** A supply offer: stock of resource `res` (0 Fuel, 1 Ammo, 2 Parts, 3 Rations) for `price` $M. */ goods?: { res: number; qty: number; price: number } }
export interface Answer { tick: number; by: number; with: number; kind: number; ok: boolean; reason: number }
export const PROPOSAL_TICKS = 7200, ANSWERS_MAX = 40;

function setTreaty(w: World, a: number, b: number, kind: number): void {
  w.treaties.set(warKey(a, b), { kind, since: w.tick }); w.deals.set(warKey(a, b), w.tick); post(w, N_TREATY, a, b, kind);
}
/** A ceasefire: the war ends where it stands, and both sides stay calm for five game days. */
export function makePeace(w: World, a: number, b: number): void {
  if (!w.wars.delete(warKey(a, b))) return;
  w.warBy.delete(warKey(a, b));
  w.deals.set(warKey(a, b), w.tick);
  for (const [x, y] of [[a, b], [b, a]] as const) { const p = pairOf(w, x, y); p.step = COLD; p.since = w.tick; p.above = 0; p.ult = U_NONE; p.calm = w.tick + 5 * DAY; p.grudge = Math.max(0, p.grudge - 0.3); }
  post(w, N_PEACE, a, b);
}
export function breakTreaty(w: World, owner: number, other: number): void {
  const kind = w.treaties.get(warKey(owner, other))?.kind ?? 0;
  if (!w.treaties.delete(warKey(owner, other))) return;
  dropTrust(w, owner, other, kind);
  w.breakers.set(owner, w.tick); w.deals.set(warKey(owner, other), w.tick);
  const q = pairOf(w, other, owner); q.grudge = Math.min(2, q.grudge + 0.2);
  post(w, N_BREAK, owner, other);
}
const sign = (w: World, a: number, b: number, kind: number): void => { if (kind === PEACE) makePeace(w, a, b); else setTreaty(w, a, b, kind); };
const answer = (w: World, by: number, withN: number, kind: number, ok: boolean, reason: number): void => { w.answers.push({ tick: w.tick, by, with: withN, kind, ok, reason }); if (w.answers.length > ANSWERS_MAX) w.answers.shift(); };

/** Why these ceasefire terms cannot stand right now (a reason code), or -1 when they are fine. Core cities and capitals never change hands in a deal. */
export function termsWhy(w: World, from: number, to: number, t: PeaceTerms): number {
  const nav = w.nav;
  if (!(PAY_STEPS as readonly number[]).includes(t.pay) || t.give.length > MAX_TOWNS || t.take.length > MAX_TOWNS || ![0, NAP, TRADE].includes(t.treaty)) return R_TERMS;
  if (t.pay > 0 && (w.funds.get(from) ?? 0) < t.pay) return R_FUNDS;
  if (t.pay < 0 && (w.funds.get(to) ?? 0) < -t.pay) return R_FUNDS;
  const ok = (nodes: number[], owner: number): boolean => nodes.every((n, i) => { const p = w.places.get(n); return !!p && p.owner === owner && p.occ === 0 && (!nav || placeTier(nav, n) !== CORE) && nodes.indexOf(n) === i; });
  return ok(t.give, from) && ok(t.take, to) ? -1 : R_TERMS;
}
/** The worth of a list of places to whoever gets them, in millions (design 12 worth times TOWN_M). */
const placesM = (w: World, nodes: number[]): number => nodes.reduce((a, n) => a + (w.nav ? (WORTH[placeTier(w.nav, n)] ?? 0) * TOWN_M : 0), 0);
/** The ceasefire is signed on its terms: money moves, places change hands, a treaty is signed. */
function signPeace(w: World, from: number, to: number, t: PeaceTerms | undefined): void {
  makePeace(w, from, to);
  if (!t) return;
  if (t.pay > 0) { w.funds.set(from, (w.funds.get(from) ?? 0) - t.pay); w.funds.set(to, (w.funds.get(to) ?? 0) + t.pay); }
  else if (t.pay < 0) { w.funds.set(to, (w.funds.get(to) ?? 0) + t.pay); w.funds.set(from, (w.funds.get(from) ?? 0) - t.pay); }
  for (const n of t.give) cede(w, from, n, to);
  for (const n of t.take) cede(w, to, n, from);
  if (t.treaty) setTreaty(w, from, to, t.treaty);
}
/** `from` proposes `kind` to `to`. A computer nation answers at once with a reason; a human nation gets a pending proposal. A ceasefire may carry terms. */
export function proposeTo(w: World, from: number, to: number, kind: number, terms?: PeaceTerms): void {
  if (from === to || kind < NAP || kind > PEACE) return;
  const t = kind === PEACE && terms && (terms.pay || terms.give.length || terms.take.length || terms.treaty) ? { pay: terms.pay, give: [...terms.give], take: [...terms.take], treaty: terms.treaty } : undefined;
  if (t) { const why = termsWhy(w, from, to, t); if (why >= 0) { answer(w, from, to, kind, false, why); return; } }
  const n = w.nations.get(to);
  if (!n) {
    if (!w.proposals.some((p) => p.from === from && p.to === to && p.kind === kind)) w.proposals.push(t ? { from, to, kind, tick: w.tick, terms: t } : { from, to, kind, tick: w.tick });
    return;
  }
  const d = knowledgeOf(w, to).diplo;
  const [ok, reason] = t ? peaceAnswer(d, n.t, to, from, Math.max(0, t.pay) + placesM(w, t.give), Math.max(0, -t.pay) + placesM(w, t.take), t.treaty) : evalProposal(d, n.t, to, from, kind);
  answer(w, from, to, kind, ok, reason);
  if (ok) { if (kind === PEACE) signPeace(w, from, to, t); else sign(w, from, to, kind); }
}
/**
 * `owner` asks its ally to join its war against `target` (design 13.5). mode 0 asks plainly, 1 adds a gift of `amount` $M (paid only if the
 * ally joins), 2 persuades with your influence over it. The ally weighs it (`helpAnswer`) and may refuse; the answer carries its reason.
 */
export function askAlly(w: World, owner: number, ally: number, target: number, mode: number, amount: number): void {
  const n = w.nations.get(ally);
  if (!n || owner === ally || target === owner || target === ally || !atWar(w, owner, target)) return;
  const reply = (ok: boolean, reason: number): void => answer(w, owner, ally, HELP, ok, reason);
  const key = pairKey(owner, ally), last = w.asked.get(key);
  if (last !== undefined && w.tick - last < HELP_COOLDOWN) { reply(false, R_ASKED); return; }
  const gift = mode === 1 && (AID_STEPS as readonly number[]).includes(amount) ? amount : 0;
  if (gift > (w.funds.get(owner) ?? 0)) { reply(false, R_FUNDS); return; }
  const by = w.warBy.get(warKey(owner, target));
  const fault = by === owner ? 1 : by === target ? -1 : 0;
  const d = knowledgeOf(w, ally).diplo;
  const [ok, reason] = helpAnswer(d, n.t, ally, owner, target, { bribe: gift, persuade: mode === 2 ? influenceOf(w, owner, ally).total : -1, fault });
  w.asked.set(key, w.tick);
  if (reason === R_NOALLY) { reply(false, reason); return; }
  reply(ok, reason);
  if (!ok) return;
  if (gift) { w.funds.set(owner, (w.funds.get(owner) ?? 0) - gift); w.funds.set(ally, (w.funds.get(ally) ?? 0) + gift); }
  declareWar(w, ally, target, true); post(w, N_JOIN, ally, target, owner);
}
/** Aid to a computer nation buys influence over it (design 13.4); the money goes to its treasury. */
export function aidTo(w: World, owner: number, to: number, amount: number): void {
  if (owner === to || !w.nations.has(to) || !(AID_STEPS as readonly number[]).includes(amount) || atWar(w, owner, to)) return;
  const have = w.funds.get(owner) ?? 0; if (have < amount) return;
  w.funds.set(owner, have - amount); w.funds.set(to, (w.funds.get(to) ?? 0) + amount);
  const k = pairKey(owner, to); w.aid.set(k, Math.min(AID_CAP, (w.aid.get(k) ?? 0) + amount * AID_PER_M));
}
/** Peaceful union: a state of an allied computer nation joins `owner`, with its places, if influence is high enough. */
export function unite(w: World, owner: number, nation: number, state: number): void {
  const nav = w.nav, theirs = w.held.get(nation);
  if (!nav?.nodeState || !w.nations.has(nation) || !theirs?.has(state) || theirs.size < 2) return;
  if (treatyOf(plainDiplo(w), owner, nation) !== ALLIANCE || influenceOf(w, owner, nation).total < UNION_AT) return;
  theirs.delete(state); const mine = w.held.get(owner) ?? new Set<number>(); mine.add(state); w.held.set(owner, mine);
  for (const [n, p] of [...w.places].sort((x, y) => x[0] - y[0])) if (nav.nodeState[n] === state && p.owner === nation) { p.owner = owner; p.first = owner; p.occ = 0; p.empty = 0; }
  w.aid.delete(pairKey(owner, nation)); post(w, N_UNION, owner, nation, state);
}
/** A parade at a held core city or city (design 6.4). One at a time per nation. */
export function paradeAt(w: World, owner: number, node: number): void {
  const nav = w.nav, pl = w.places.get(node);
  if (!nav || !pl || pl.owner !== owner || w.parades.some((p) => p.owner === owner && p.until > w.tick)) return;
  const t = placeTier(nav, node); if (t !== CORE && t !== MID) return;
  const have = w.funds.get(owner) ?? 0; if (have < PARADE_COST) return;
  w.funds.set(owner, have - PARADE_COST); w.parades.push({ owner, node, until: w.tick + PARADE_TICKS });
}
/** Alert level for every unit of a nation that is not in Reserve: Normal is Ready, Elevated Alert, Maximum Combat. */
export function setAlert(w: World, owner: number, level: number): void {
  const l = Math.round(level); if (l < 0 || l > 2) return;
  w.alert.set(owner, l);
  for (let u = 0; u < w.count; u++) if (w.owner[u] === owner && w.ready[u] !== 0 && !readinessWhy(w, u, l + 1)) setUnitReadiness(w, u, l + 1);
}
/** A computer nation that identifies another nation's decoy remembers it (design 6.4): the owner's word is hollow for ten days. */
function noticeDecoys(w: World, a: number): void {
  for (const c of w.contacts.get(a)?.values() ?? []) {
    if (c.level < 3 || c.owner === a || c.owner < 0 || !KINDS[c.kind]?.decoy) continue;
    const key = pairKey(a, c.owner), was = w.hollow.get(key);
    if (was === undefined || w.tick - was >= 10 * DAY) { w.hollow.set(key, w.tick); post(w, N_HOLLOW, c.owner, a); }
  }
}
/** The human answers a computer nation's proposal. */
export function replyTo(w: World, owner: number, from: number, kind: number, accept: boolean): void {
  const i = w.proposals.findIndex((p) => p.from === from && p.to === owner && p.kind === kind);
  if (i < 0) return;
  const prop = w.proposals[i] as Proposal, terms = prop.terms;
  w.proposals.splice(i, 1);
  if (kind === HELP) { answerCall(w, owner, from, prop.target ?? -1, accept); return; }
  if (kind === SELL) { if (accept && prop.goods) buyGoods(w, owner, from, prop.goods); return; }
  if (accept && (kind === PEACE ? atWar(w, owner, from) : !atWarWith(plainWars(w), owner, from))) {
    if (kind === PEACE) { if (!terms || termsWhy(w, from, owner, terms) < 0) signPeace(w, from, owner, terms); } else sign(w, from, owner, kind);
  }
}
/** You answer a computer ally's call to join its war: joining earns its trust, refusing costs a little of it (it may well understand). */
function answerCall(w: World, owner: number, from: number, target: number, accept: boolean): void {
  if (!atWar(w, from, target) || atWar(w, owner, target) || target === owner) return;
  if (accept) { declareWar(w, owner, target, true); setTrust(w, from, owner, trustOf(w, from, owner) + 10); post(w, N_JOIN, owner, target, from); }
  else setTrust(w, from, owner, trustOf(w, from, owner) - 6);
}
/** Stock a trading nation sells you lands in your fullest-roomed depot; the money goes to it. Refused when you cannot pay or hold it. */
export const SUPPLY_LOT = 300;
function buyGoods(w: World, owner: number, from: number, g: { res: number; qty: number; price: number }): void {
  const have = w.funds.get(owner) ?? 0; if (have < g.price) return;
  let best = -1, room = 0;
  for (const [i, d] of w.depots.entries()) if (d[0] === owner) { const r = 5000 - ((w.depotStock[i] as number[])[g.res] as number); if (r > room) { room = r; best = i; } }
  if (best < 0 || room < g.qty) return;
  (w.depotStock[best] as number[])[g.res] = ((w.depotStock[best] as number[])[g.res] as number) + g.qty;
  w.funds.set(owner, have - g.price); w.funds.set(from, (w.funds.get(from) ?? 0) + g.price);
  w.deals.set(warKey(owner, from), w.tick); setTrust(w, from, owner, trustOf(w, from, owner) + 2);
}
function plainWars(w: World): import('./ai/diplomacy.js').Diplo {
  return { treaties: [], wars: [...w.wars].map(([k, v]) => [Math.floor(k / 65536), k % 65536, v] as [number, number, number]), grudge: new Map(), breakers: new Map(), step: new Map(), lastDeal: new Map(), gap: new Map(), ratio: new Map(), tick: w.tick };
}

/** What a computer nation does about treaties in its strategic think: end a war it cannot or no longer wants, and offer deals now and then. */
function diplomacy(w: World, a: number): void {
  const n = w.nations.get(a); if (!n) return;
  w.proposals = w.proposals.filter((p) => w.tick - p.tick < PROPOSAL_TICKS);
  noticeDecoys(w, a);
  for (const [k, v] of [...w.aid]) if (k % 65536 === a) { if (v * 0.995 < 0.1) w.aid.delete(k); else w.aid.set(k, v * 0.995); }
  const k = knowledgeOf(w, a), d = k.diplo;
  for (const t of k.nations) {
    if (t === a) continue;
    trustThink(w, a, t);
    if (atWar(w, a, t)) {
      const age = w.tick - (w.wars.get(warKey(a, t)) ?? w.tick), pr = pairOf(w, a, t), r = d.ratio.get(t) ?? 1;
      const wantsOut = age >= CEASEFIRE_AFTER && (r < 0.9 || age >= WEARY_AFTER || (pr.u < pr.th && r < 1.3));
      if (wantsOut && (w.tick + a * 7 + t) % 3 === 0) {
        // a nation that is losing offers money to stop the war; one that is winning asks for some (computer to computer stays plain)
        const human = !w.nations.has(t), tt = noTerms();
        if (human && r < 0.7) tt.pay = Math.min(25, (w.funds.get(a) ?? 0) >= 25 ? 25 : (w.funds.get(a) ?? 0) >= 10 ? 10 : 0);
        else if (human && r > 1.3) tt.pay = (w.funds.get(t) ?? 0) >= 10 ? -10 : 0;
        proposeTo(w, a, t, PEACE, tt);
      }
      // a nation that is not winning calls its computer allies, once a day at most (they may refuse)
      if (!wantsOut && age >= DAY / 2) for (const ally of alliesOf(d, a)) {
        if (w.nations.has(ally)) { if (!atWar(w, ally, t)) askAlly(w, a, ally, t, 0, 0); continue; }
        // a human ally is asked too, by a call it can answer: joining or refusing both have a price in trust
        const key = pairKey(a, ally), last = w.asked.get(key);
        if (atWar(w, ally, t) || w.proposals.some((q) => q.from === a && q.to === ally && q.kind === HELP) || (last !== undefined && w.tick - last < HELP_COOLDOWN)) continue;
        w.asked.set(key, w.tick); w.proposals.push({ from: a, to: ally, kind: HELP, tick: w.tick, target: t });
      }
      continue;
    }
    // a trading nation (greedy, not warlike) sells stock to a human customer now and then, a tenth under the market
    if (!w.nations.has(t) && (n.t[2] as number) > 0.6 && (n.t[0] as number) < 0.4 && (d.step.get(t) ?? 0) < 1 && !w.proposals.some((q) => q.from === a && q.to === t && q.kind === SELL) && w.depots.some((x) => x[0] === t)
      && ((Math.imul(w.tick / THINK_TICKS + 3, 2246822519) + a * 40503 + t * 9973 >>> 0) % 96) === 0) {
      const res = (Math.floor(w.tick / DAY) + a) % 4, price = Math.max(1, Math.round(quote(w.market[res] as number, res, SUPPLY_LOT) * 0.9 * 10) / 10);
      if (price <= (w.funds.get(t) ?? 0)) w.proposals.push({ from: a, to: t, kind: SELL, tick: w.tick, goods: { res, qty: SUPPLY_LOT, price } });
    }
    // an offer now and then, more often from nations that keep their word
    const rate = (n.t[3] as number) > 0.6 ? 8 : 20;
    if ((Math.imul(w.tick / THINK_TICKS + 1, 2654435761) + a * 40503 + t * 9973 >>> 0) % rate !== 0) continue;
    const have = treatyOf(d, a, t), op = opinion(d, n.t, a, t).total;
    if (have >= ALLIANCE || w.tick - (d.lastDeal.get(t) ?? -Infinity) < DAY / 2 || (d.step.get(t) ?? 0) >= 1) continue;
    const kind = have === 0 ? (op >= 8 && (n.t[0] as number) < 0.7 ? NAP : -1) : have === NAP && w.tick - (d.treaties.find((x) => (x[0] === a && x[1] === t) || (x[0] === t && x[1] === a))?.[3] ?? w.tick) >= 3 * DAY ? ((n.t[2] as number) > 0.6 ? TRADE : ALLIANCE) : have === TRADE ? ALLIANCE : -1;
    if (kind > 0) proposeTo(w, a, t, kind);
  }
}

/** The posture the strategic layer hands to the operational one: who it fights, who it prepares against, whether it has mobilized. */
function postureOf(w: World, a: number): Posture {
  const enemies: number[] = [], pairs = [...w.ladder].filter(([key]) => Math.floor(key / 65536) === a).sort((x, y) => x[0] - y[0]);
  let target = -1, best = -1, mobilized = false;
  for (const [key, p] of pairs) {
    const t = key % 65536;
    if (atWar(w, a, t)) { enemies.push(t); if (best < 100) { target = t; best = 100; } continue; }
    if (p.step >= MOBILIZATION) mobilized = true;
    if (p.step >= 1 && p.step > best) { best = p.step; target = t; }
  }
  return { target, war: target >= 0 && enemies.includes(target), mobilized: mobilized || enemies.length > 0, enemies };
}

/** The operational pass of one computer nation (design 12.8): plan from its own knowledge, then issue the orders as commands, each checked by the same rules the player's commands meet. */
export function operate(w: World, a: number): void {
  const n = w.nations.get(a); if (!n) return;
  const k = knowledgeOf(w, a);
  const post = postureOf(w, a);
  for (const o of [...plan(k, n.t, post, neededRatio(n.t)), ...planAirSea(k, n.t, post)]) {
    if (o.t === 'build') { if (!buildWhy(w, a, o.node, o.structure)) w.queue.push({ type: 'build', owner: a, node: o.node, structure: o.structure }); }
    else if (o.t === 'train') { if (!trainWhy(w, a, o.node, o.kind)) w.queue.push({ type: 'train', owner: a, node: o.node, kind: o.kind }); }
    else if (o.t === 'move') w.queue.push({ type: 'moveTo', unit: o.unit, node: o.node });
    else if (o.t === 'depot') w.queue.push({ type: 'depot', owner: a, node: o.node });
    else if (o.t === 'fallback') w.queue.push({ type: 'fallback', unit: o.unit, percent: o.pct });
    else if (o.t === 'tax') w.queue.push({ type: 'taxRate', owner: a, rate: o.rate });
    else if (o.t === 'research') w.queue.push({ type: 'research', owner: a, tech: o.tech });
    else if (o.t === 'sortie') { const tg = { x: o.x, y: o.y, unit: o.target, node: o.node }; if (!sortieWhy(w, o.unit, o.mission, tg)) w.queue.push({ type: 'sortie', owner: a, unit: o.unit, mission: o.mission, x: o.x, y: o.y, target: o.target, node: o.node }); }
    else if (o.t === 'naval') { if (!navalWhy(w, a, o.unit, o.mission, o.node)) w.queue.push({ type: 'naval', owner: a, unit: o.unit, mission: o.mission, node: o.node }); }
  }
}

/** The AI layers: strategic every 30 game minutes, operational every 5 (design 12.8). Runs at the start of a step so its orders are applied the same tick. */
export function thinkTick(w: World): void {
  if (w.parades.length) w.parades = w.parades.filter((p) => p.until > w.tick);
  if (!w.nations.size) return;
  const strategic = w.tick % THINK_TICKS === 0, operational = w.tick % (w.away ? OP_TICKS * AWAY_SLOW : OP_TICKS) === 0; // away, the operational pass runs a third as often
  if (!strategic && !operational) return;
  for (const nation of [...w.nations.keys()].sort((a, b) => a - b)) {
    if (strategic) { w.assessed.set(nation, assess(w, nation)); think(w, nation); diplomacy(w, nation); }
    if (operational) operate(w, nation);
  }
}

/** What the viewer may know of the ladder (design 12.5, 12.6): steps are public; refined intent and reasons need intelligence on the nation. */
export function intentView(w: World, viewer: number, seenOf: (n: number) => number): { nation: number; meter: number; step: number; reasons: number[]; ultimatum: number; demand: number; left: number }[] {
  const out: { nation: number; meter: number; step: number; reasons: number[]; ultimatum: number; demand: number; left: number }[] = [];
  for (const [key, p] of [...w.ladder].sort((x, y) => x[0] - y[0])) {
    if (key % 65536 !== viewer) continue;
    const from = Math.floor(key / 65536), seen = seenOf(from);
    if (p.step === COLD && !seen) continue;
    out.push({ nation: from, step: p.step, meter: seen ? intentOf(p) : (STEP_METER[p.step] as number), reasons: seen ? [...p.reasons] : [], ultimatum: p.ult, demand: p.ult === U_WAIT ? p.demand : 0, left: p.ult === U_WAIT ? Math.max(0, p.deadline - w.tick) : 0 });
  }
  return out;
}
export const ULT_CODES = { none: U_NONE, wait: U_WAIT, paid: U_PAID, refused: U_REFUSED } as const;

/** What the viewer may see of diplomacy: its treaties, proposals waiting for it, answers to its proposals, and what nations it has intelligence on think of it. */
export function diploView(w: World, me: number): { treaties: number[][]; proposals: number[][]; answers: number[][]; opinions: number[][]; influence: number[][]; parade: number[]; alert: number; trust: number[][]; alliances: number[][] } {
  const treaties = [...w.treaties].filter(([k]) => Math.floor(k / 65536) === me || k % 65536 === me).sort((x, y) => x[0] - y[0]).map(([k, v]) => [Math.floor(k / 65536) === me ? k % 65536 : Math.floor(k / 65536), v.kind, v.since]);
  const proposals = w.proposals.filter((p) => p.to === me).map((p) => [p.from, p.kind, Math.max(0, PROPOSAL_TICKS - (w.tick - p.tick)), p.goods ? -p.goods.price : p.terms?.pay ?? 0, p.goods ? p.goods.res : p.kind === HELP ? p.target ?? 0 : p.terms?.treaty ?? 0, p.terms?.give.length ?? 0, p.terms?.take.length ?? 0, ...(p.terms?.give ?? []), ...(p.terms?.take ?? []), ...(p.goods ? [p.goods.qty] : [])]);
  const answers = w.answers.filter((x) => x.by === me).slice(-10).map((x) => [x.tick, x.with, x.kind, x.ok ? 1 : 0, x.reason]);
  const opinions: number[][] = [];
  const seen = new Set<number>(); for (const c of w.contacts.get(me)?.values() ?? []) if (c.owner >= 0) seen.add(c.owner);
  for (const nation of [...w.nations.keys()].sort((x, y) => x - y)) {
    if (nation === me || !seen.has(nation)) continue;
    const o = opinion(knowledgeOf(w, nation).diplo, (w.nations.get(nation) as AiNation).t, nation, me);
    opinions.push([nation, o.total, ...o.terms.flat()]);
  }
  const influence = [...w.nations.keys()].sort((x, y) => x - y).filter((n) => n !== me).map((n) => { const i = influenceOf(w, me, n); return [n, i.total, ...i.terms.flat()]; });
  const mine = w.parades.find((p) => p.owner === me && p.until > w.tick);
  // trust each computer nation has in you (a feeling, so no intelligence needed), and every alliance in the world (public)
  const trust = [...w.nations.keys()].sort((x, y) => x - y).filter((n) => n !== me).map((n) => [n, Math.round(trustOf(w, n, me))]);
  const alliances = [...w.treaties].filter(([, v]) => v.kind === ALLIANCE).sort((x, y) => x[0] - y[0]).map(([k, v]) => [Math.floor(k / 65536), k % 65536, v.since]);
  return { treaties, proposals, answers, opinions, influence, parade: mine ? [mine.node, mine.until - w.tick] : [], alert: w.alert.get(me) ?? 0, trust, alliances };
}
