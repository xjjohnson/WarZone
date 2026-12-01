import { TICK_SECONDS } from './world.js';

/**
 * Turns real elapsed time into a number of ticks. The speed only changes how many ticks run per frame, never what a tick does,
 * so the outcome is independent of speed (design section 4). A budget caps work per frame; the shortfall shows as "behind".
 */
export interface Clock { carry: number }
export const newClock = (): Clock => ({ carry: 0 });

export function ticksDue(clock: Clock, realMs: number, ratio: number, maxTicks: number): { ticks: number; behind: boolean } {
  if (ratio <= 0) return { ticks: 0, behind: false };
  clock.carry += (realMs / 1000) * ratio / TICK_SECONDS;
  const want = Math.floor(clock.carry);
  const ticks = Math.min(want, maxTicks);
  clock.carry -= ticks;
  const behind = want > maxTicks;
  if (behind) clock.carry = 0; // drop the backlog: the UI shows "Sim can't keep up"
  return { ticks, behind };
}
