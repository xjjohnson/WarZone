// Diplomacy (design 13). Pure: opinion of another nation with its reasons, and the answer to a proposal with its reason.
// Everything comes from the Knowledge's public facts (treaties, wars) and the nation's own memory (grudges, who broke treaties).
import { AGGRESSION, HONOR, PRIDE, GREED } from './personality.js';

export const NAP = 1, TRADE = 2, ALLIANCE = 3, PEACE = 4;
export const TREATY_NAMES = ['None', 'Non-aggression pact', 'Trade pact', 'Alliance', 'Ceasefire'] as const;

/** What a nation may know about treaties and wars (they are public) and remembers about the others. */
export interface Diplo {
  /** [nation a, nation b, kind, since tick] for every treaty. */
  treaties: [number, number, number, number][];
  /** [nation a, nation b, start tick] for every war. */
  wars: [number, number, number][];
  /** This nation's grudge against each other nation, and the tick each nation last broke a treaty or declared war on a treaty partner. */
  grudge: Map<number, number>; breakers: Map<number, number>;
  /** This nation's ladder step toward each nation (0 to 5), the ticks since its last treaty or ceasefire with each, and the tick now. */
  step: Map<number, number>; lastDeal: Map<number, number>; tick: number;
  /** How near the two nations' lands are (metres between their closest places), and this nation's power over the other's perceived power. */
  gap: Map<number, number>; ratio: Map<number, number>;
  /** Aid each other nation has sent this one, and the nation that holds more than two fifths of the world's places (or -1). */
  pull?: Map<number, number>; hegemon?: number;
  /** Nations that keep an Embassy (a public structure): everyone thinks a little better of them. */
  embassy?: Set<number>;
  /** The tick each other nation was caught using decoys on this one (design 6.4: your word is hollow). */
  hollow?: Map<number, number>;
  /** This nation's trust in each other nation (0 to 100, 50 when unknown): rises while treaties are kept, falls when one is broken. */
  trust?: Map<number, number>;
}
export const treatyOf = (d: Diplo, a: number, b: number): number => d.treaties.find((t) => (t[0] === a && t[1] === b) || (t[0] === b && t[1] === a))?.[2] ?? 0;
export const sinceOf = (d: Diplo, a: number, b: number): number => d.treaties.find((t) => (t[0] === a && t[1] === b) || (t[0] === b && t[1] === a))?.[3] ?? d.tick;
export const atWarWith = (d: Diplo, a: number, b: number): boolean => d.wars.some((w) => (w[0] === a && w[1] === b) || (w[0] === b && w[1] === a));
const enemiesOf = (d: Diplo, a: number): number[] => d.wars.flatMap((w) => (w[0] === a ? [w[1]] : w[1] === a ? [w[0]] : []));
export const alliesOf = (d: Diplo, a: number): number[] => d.treaties.filter((t) => t[2] === ALLIANCE && (t[0] === a || t[1] === a)).map((t) => (t[0] === a ? t[1] : t[0]));

/** Opinion terms (design 13.2), as [code, value]: what `me` thinks of `other`. */
export const OPINION_NAMES = ['Treaty', 'Fought a common enemy', 'Old grudge', 'At war', 'Broke a treaty', 'Neighbour friction', 'Temperament', 'Pressure', 'Their aid', 'Great power', 'Your word is hollow', 'Their embassy', 'Trust'] as const;
/** Trust (0 to 100): the start value, below which a nation refuses new treaties, and what an alliance needs. */
export const TRUST_START = 50, TRUST_REFUSE = 30, TRUST_ALLIANCE = 60;
export const trustIn = (d: Diplo, other: number): number => d.trust?.get(other) ?? TRUST_START;
export const EMBASSY_OPINION = 8;
export const HOLLOW_TICKS = 10 * 14400;
export const DAY = 14400;
export function opinion(d: Diplo, t: readonly number[], me: number, other: number): { total: number; terms: [number, number][] } {
  const terms: [number, number][] = [];
  const tr = treatyOf(d, me, other);
  if (tr) terms.push([0, tr === ALLIANCE ? 25 : tr === TRADE ? 8 : tr === NAP ? 10 : 3]);
  const mine = enemiesOf(d, me), theirs = enemiesOf(d, other);
  if (mine.some((e) => theirs.includes(e))) terms.push([1, 15]);
  const g = d.grudge.get(other) ?? 0;
  if (g > 0.02) terms.push([2, -Math.round(40 * g)]);
  if (atWarWith(d, me, other)) terms.push([3, -40]);
  const br = d.breakers.get(other);
  if (br !== undefined && d.tick - br < 10 * DAY) terms.push([4, -20 * (0.5 + (t[HONOR] as number))]);
  if ((d.gap.get(other) ?? Infinity) < 150000 && (t[AGGRESSION] as number) > 0.6 && !tr) terms.push([5, -8]);
  terms.push([6, Math.round(10 * ((t[HONOR] as number) - (t[AGGRESSION] as number)))]);
  const st = d.step.get(other) ?? 0;
  if (st >= 1 && st < 5) terms.push([7, -4 * st]);
  const hl = d.hollow?.get(other);
  if (hl !== undefined && d.tick - hl < HOLLOW_TICKS) terms.push([10, -Math.max(3, Math.round(15 * (1 - (d.tick - hl) / HOLLOW_TICKS)))]);
  const pull = d.pull?.get(other) ?? 0;
  if (pull >= 4) terms.push([8, Math.round(pull / 4)]);
  if (d.hegemon !== undefined && d.hegemon >= 0 && d.hegemon === other && other !== me) terms.push([9, -12]);
  if (d.embassy?.has(other) && other !== me) terms.push([11, EMBASSY_OPINION]);
  const tv = Math.round((trustIn(d, other) - TRUST_START) / 4);
  if (tv !== 0) terms.push([12, tv]);
  return { total: terms.reduce((a, x) => a + x[1], 0), terms };
}

/** Answer codes: why a proposal was accepted or refused. */
export const R_OK = 0, R_WAR = 1, R_OPINION = 2, R_PLAN = 3, R_SOON = 4, R_NOCAUSE = 5, R_HAVE = 6, R_PROUD = 7, R_NOTWAR = 8, R_BROKE = 9, R_TRUST = 10;
export const REASONS = ['Accepted', 'We are at war', 'They do not like you enough', 'They are planning against you', 'Too soon after the last deal', 'They see no common cause', 'You already have a deal', 'They think they are winning', 'You are not at war', 'You are a known treaty breaker', 'They do not trust you'] as const;
/** An alliance needs a lighter pact at least this old (design 13.1: the anti-spam rule). */
export const ALLIANCE_AFTER = 3 * DAY;
/** The minimum of a war before a ceasefire is considered, and the war weariness that makes anyone accept. */
export const CEASEFIRE_AFTER = DAY, WEARY_AFTER = 10 * DAY;

/** Would `me` (personality `t`) accept `kind` from `from`? Returns [accepted, reason]. */
export function evalProposal(d: Diplo, t: readonly number[], me: number, from: number, kind: number): [boolean, number] {
  const op = opinion(d, t, me, from).total, war = atWarWith(d, me, from), have = treatyOf(d, me, from);
  if (kind === PEACE) {
    if (!war) return [false, R_NOTWAR];
    const age = d.tick - (d.wars.find((w) => (w[0] === me && w[1] === from) || (w[0] === from && w[1] === me))?.[2] ?? d.tick);
    if (age < CEASEFIRE_AFTER) return [false, R_SOON];
    const r = d.ratio.get(from) ?? 1;
    if (age >= WEARY_AFTER || r < 0.9 || (r < 1.3 && (t[PRIDE] as number) < 0.6)) return [true, R_OK];
    return [false, R_PROUD];
  }
  if (war) return [false, R_WAR];
  const br = d.breakers.get(from);
  if (br !== undefined && d.tick - br < 10 * DAY && (t[HONOR] as number) > 0.4) return [false, R_BROKE];
  if (have >= kind) return [false, R_HAVE];
  if (trustIn(d, from) < TRUST_REFUSE) return [false, R_TRUST];
  if (d.tick - (d.lastDeal.get(from) ?? -Infinity) < DAY / 2) return [false, R_SOON];
  if ((d.step.get(from) ?? 0) >= 1) return [false, R_PLAN];
  if (kind === NAP) return op >= 0 && !((t[AGGRESSION] as number) > 0.8 && (d.ratio.get(from) ?? 1) > 0.7) ? [true, R_OK] : [false, R_OPINION];
  if (kind === TRADE) return op >= 2 && (t[GREED] as number) > 0.2 ? [true, R_OK] : [false, R_OPINION];
  if (kind === ALLIANCE) {
    if (!have || d.tick - sinceOf(d, me, from) < ALLIANCE_AFTER) return [false, R_SOON];
    if (op < 25) return [false, R_OPINION];
    if (trustIn(d, from) < TRUST_ALLIANCE) return [false, R_TRUST];
    const common = enemiesOf(d, me).some((e) => enemiesOf(d, from).includes(e)) || (d.hegemon !== undefined && d.hegemon >= 0 && d.hegemon !== me && d.hegemon !== from) || [...d.step].some(([n, s]) => n !== from && s >= 1 && s < 5);
    return common ? [true, R_OK] : [false, R_NOCAUSE];
  }
  return [false, R_OPINION];
}
