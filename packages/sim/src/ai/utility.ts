// Attack utility (design 12.4). Pure: everything comes from a Knowledge, a personality and the nation's own grudge.
import { CAUTION, AGGRESSION, GREED, HONOR, PRIDE, neededRatio } from './personality.js';
import { perceiveAs, type Knowledge } from './perception.js';
import { treatyOf } from './diplomacy.js';

/** Steepness of the win-chance curve around the needed ratio, and the prize that counts as 1.0 of gain (in worth points). */
export const K_SIGMOID = 2.5, GAIN_NORM = 40, RHO_CAP = 10;
/** Why an attack was held back (the dominant blocking term, for the deterrence ledger). */
export const BLOCK_FORCES = 0, BLOCK_DEFENCES = 1, BLOCK_ALLIES = 2, BLOCK_TREATIES = 3, BLOCK_PRIZE = 4;
export const BLOCKERS = ['your visible forces', 'the cost of attacking your defences', 'your allies', 'the cost of breaking treaties', 'too little to gain'] as const;
/** Why an attack looks attractive, for the intent meter: the prize, weak forces, an old grudge. */
export const DRIVE_PRIZE = 0, DRIVE_WEAK = 1, DRIVE_GRUDGE = 2;

export interface Terms {
  rho: number; pwin: number; gain: number; revenge: number; cost: number; fear: number;
  utility: number; threshold: number; blocker: number; reasons: number[];
}
const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

/** The personality's bar: utility must stay above it for the ladder to climb. Cautious and gentle nations ask for more. */
export const thresholdOf = (t: readonly number[]): number => 0.05 + 0.25 * (t[CAUTION] as number) + 0.15 * (1 - (t[AGGRESSION] as number));

/** Utility of attacking `target` for a nation with personality `t` and `grudge` against it (0 to 1 or more). */
export function evaluate(k: Knowledge, target: number, t: readonly number[], grudge: number): Terms {
  const p = perceiveAs(k, target, t), rho = Math.min(RHO_CAP, p.perceived > 0 ? k.ownPower / p.perceived : Infinity), need = neededRatio(t);
  const pwin = sigmoid(K_SIGMOID * (Math.log(Math.max(rho, 1e-3)) - Math.log(need)));
  const prize = k.places.filter((q) => q.owner === target).reduce((a, q) => a + q.worth, 0);
  const prizeNorm = prize / GAIN_NORM, gain = (0.5 + (t[GREED] as number)) * prizeNorm;
  const revenge = (t[PRIDE] as number) * grudge;
  const lossFrac = Math.min(2, p.perceived / Math.max(k.ownPower, 1));
  const bound = treatyOf(k.diplo, k.me, target) ? 1 : 0, sanctions = (1 - (t[HONOR] as number)) * 0.1 + bound * (0.15 + 0.5 * (t[HONOR] as number)), occupation = 0.1 * prizeNorm;
  const c = 0.5 + (t[CAUTION] as number);
  const fear = k.allyPower.get(target) ?? 0;
  const cost = 0.5 * (1 - pwin) + 0.25 * lossFrac + occupation + sanctions;
  const utility = (t[AGGRESSION] as number) * pwin * gain + revenge - cost * c - fear;
  // the dominant blocker: where the most utility is lost
  const losses = [
    (t[AGGRESSION] as number) * gain * (1 - pwin) + 0.5 * (1 - pwin) * c,
    (0.25 * lossFrac + occupation) * c,
    fear,
    sanctions * c,
    (t[AGGRESSION] as number) * pwin * Math.max(0, 1 - gain) * 0.5,
  ];
  let blocker = 0; for (let i = 1; i < losses.length; i++) if ((losses[i] as number) > (losses[blocker] as number)) blocker = i;
  const drives: [number, number][] = [[DRIVE_PRIZE, (t[AGGRESSION] as number) * gain], [DRIVE_WEAK, Math.max(0, pwin - 0.5)], [DRIVE_GRUDGE, revenge]];
  const reasons = drives.filter((d) => d[1] > 0.05).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map((d) => d[0]);
  return { rho, pwin, gain, revenge, cost, fear, utility, threshold: thresholdOf(t), blocker, reasons };
}
