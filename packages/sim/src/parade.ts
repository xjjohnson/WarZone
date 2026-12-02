// Parades and alert levels (design 6.4). Constants live apart so the AI knowledge door can read them.
/** A parade lasts four game hours, costs $3M of fuel and readiness, and makes the nation look up to 30 % stronger to anyone who can see it, fading to nothing. */
export const PARADE_TICKS = 2400, PARADE_COST = 3, PARADE_BOOST = 0.3, PARADE_SEE_M = 30000;
export const ALERT_NAMES = ['Normal', 'Elevated', 'Maximum'] as const;
export interface Parade { owner: number; node: number; until: number }
