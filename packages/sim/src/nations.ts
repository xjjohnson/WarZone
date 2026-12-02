// AI nations (design 12, Phase 5). 5.1: each AI nation has a personality and a strategic think every 30 game minutes in
// which it reads every other nation from its own knowledge. 5.2: that think weighs an attack on each of them (utility),
// climbs and falls back along the escalation ladder, issues ultimatums, records near-misses and declares war.
import { makePersonality, drifted, neededRatio, ARCHETYPES, PRIDE } from './ai/personality.js';
import { plan, OP_TICKS, type Posture } from './ai/operations.js';
import { buildWhy, trainWhy } from './production.js';
import { knowledgeOf } from './ai/knowledge.js';
import { perceiveAs, ratio, type Perceived } from './ai/perception.js';
import { evaluate } from './ai/utility.js';
import { advance, newPair, intentOf, STEP_METER, COLD, MOBILIZATION, ULTIMATUM, INCIDENT, WAR, U_NONE, U_WAIT, U_PAID, U_REFUSED, ULTIMATUM_TICKS, CALM_AFTER_TRIBUTE, type Pair, type LadderEvent } from './ai/ladder.js';
import { setReadiness as setUnitReadiness, readinessWhy } from './economy.js';
import type { World } from './world.js';

/** A computer-run nation: archetype index, its six weights now, and the weights it started with (drift stays near them). */
export interface AiNation { arch: number; t: number[]; start: number[] }
/** Strategic think interval: 30 game minutes at 6 s per tick (design 12.8). */
export const THINK_TICKS = 300;
/** Opening peace, in ticks (design 12.1): no AI leaves Cold before it. A week of game time by default; `peace` sets it. */
export const OPENING_PEACE = 7 * 14400;

/** What a nation concluded about another at its last think: the perceived band and its own power over the target's perceived power. */
export interface Assessment extends Perceived { ratio: number }

/** News and ledger kinds. News is what the feed shows: a, b are nations, x a number (the demand in millions). */
export const N_TENSION = 0, N_MOBILIZE = 1, N_ULTIMATUM = 2, N_INCIDENT = 3, N_WAR = 4, N_STANDDOWN = 5, N_PAID = 6, N_REFUSED = 7;
export interface NewsItem { tick: number; kind: number; a: number; b: number; x: number }
/** A call-off that deterred: `by` considered attacking `target` and held back for `blocker` (utility.ts), after reaching ladder step `step`. */
export interface LedgerItem { tick: number; by: number; target: number; blocker: number; step: number }
export const NEWS_MAX = 80, LEDGER_MAX = 200;

export const pairKey = (a: number, b: number): number => a * 65536 + b;
export const warKey = (a: number, b: number): number => (a < b ? a * 65536 + b : b * 65536 + a);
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

/** Declare war: both sides go to the War step, remember the injury, and everyone in the news hears of it. */
export function declareWar(w: World, a: number, b: number): void {
  if (atWar(w, a, b)) return;
  w.wars.set(warKey(a, b), w.tick);
  for (const [x, y] of [[a, b], [b, a]] as const) { const p = pairOf(w, x, y); p.step = WAR; p.since = w.tick; p.grudge = Math.min(2, p.grudge + 0.5); p.ult = U_NONE; }
  post(w, N_WAR, a, b);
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

function apply(w: World, a: number, t: number, ev: LadderEvent, prize: number): void {
  const p = pairOf(w, a, t);
  if (ev.kind === 'nearmiss') { w.ledger.push({ tick: w.tick, by: a, target: t, blocker: ev.blocker, step: 0 }); }
  else if (ev.kind === 'up') {
    if (ev.to === 1) post(w, N_TENSION, a, t);
    else if (ev.to === MOBILIZATION) post(w, N_MOBILIZE, a, t);
    else if (ev.to === ULTIMATUM) { p.ult = U_WAIT; p.demand = Math.max(5, Math.round(0.25 * prize)); p.deadline = w.tick + ULTIMATUM_TICKS; post(w, N_ULTIMATUM, a, t, p.demand); }
    else if (ev.to === INCIDENT) { post(w, N_INCIDENT, a, t); const q = pairOf(w, t, a); q.grudge = Math.min(2, q.grudge + 0.25); }
    else if (ev.to === WAR) { p.step = INCIDENT; declareWar(w, a, t); }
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
    const terms = evaluate(k, t, n.t, p.grudge), wasMob = p.step >= MOBILIZATION;
    const prize = k.places.filter((q) => q.owner === t).reduce((s, q) => s + q.worth, 0);
    const attract = (n.t[0] as number) * terms.pwin * terms.gain;
    for (const ev of advance(p, terms, n.t, w.tick, w.peaceUntil, attract)) apply(w, a, t, ev, prize);
    if (!wasMob && p.step >= MOBILIZATION) setReadiness(w, a, 2);
    if (p.step >= MOBILIZATION && p.step < WAR) mobilised++;
    // the grudge fades slowly
    p.grudge = Math.max(0, p.grudge - 0.01);
  }
  if (!mobilised && [...w.ladder].some(([key, p]) => Math.floor(key / 65536) === a && p.step === COLD && p.since === w.tick)) setReadiness(w, a, 1);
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
  for (const o of plan(k, n.t, postureOf(w, a), neededRatio(n.t))) {
    if (o.t === 'build') { if (!buildWhy(w, a, o.node, o.structure)) w.queue.push({ type: 'build', owner: a, node: o.node, structure: o.structure }); }
    else if (o.t === 'train') { if (!trainWhy(w, a, o.node, o.kind)) w.queue.push({ type: 'train', owner: a, node: o.node, kind: o.kind }); }
    else if (o.t === 'move') w.queue.push({ type: 'moveTo', unit: o.unit, node: o.node });
    else if (o.t === 'depot') w.queue.push({ type: 'depot', owner: a, node: o.node });
    else if (o.t === 'fallback') w.queue.push({ type: 'fallback', unit: o.unit, percent: o.pct });
    else if (o.t === 'tax') w.queue.push({ type: 'taxRate', owner: a, rate: o.rate });
    else if (o.t === 'research') w.queue.push({ type: 'research', owner: a, tech: o.tech });
  }
}

/** The AI layers: strategic every 30 game minutes, operational every 5 (design 12.8). Runs at the start of a step so its orders are applied the same tick. */
export function thinkTick(w: World): void {
  if (!w.nations.size) return;
  const strategic = w.tick % THINK_TICKS === 0, operational = w.tick % OP_TICKS === 0;
  if (!strategic && !operational) return;
  for (const nation of [...w.nations.keys()].sort((a, b) => a - b)) {
    if (strategic) { w.assessed.set(nation, assess(w, nation)); think(w, nation); }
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
