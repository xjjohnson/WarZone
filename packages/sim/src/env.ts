// Environment effects (design 5.2): open plains are fast going across country and mountains are slow; a unit standing
// well above the land around it sees farther. Built on the pack's elevation grid through Nav.terrain.
import { isAir, MISSILE, SPECIAL_FORCES } from './nav.js';
import type { World } from './world.js';

/** Terrain classes by roughness (highest minus lowest ground within about 9 km). Index 0 means no terrain data. */
export const ENV_NAMES = ['', 'Open plains', 'Rolling country', 'Hills', 'Mountains'] as const;
export const ENV_RELIEF = [80, 250, 700];
export const envClass = (relief: number): number => (relief < (ENV_RELIEF[0] as number) ? 1 : relief < (ENV_RELIEF[1] as number) ? 2 : relief < (ENV_RELIEF[2] as number) ? 3 : 4);
/** Cross-country speed multipliers by class for vehicles and for troops on foot (who cope better with rough ground). */
export const XC_VEHICLE = [1, 1.25, 1, 0.7, 0.4], XC_FOOT = [1, 1.1, 1, 0.85, 0.7];
/** Sight grows by this share per metre a ground unit stands above the land around it, up to LIFT_MAX (+50%). */
export const LIFT_PER_M = 1 / 600, LIFT_MAX = 0.5;
const FOOT = 2;

export interface Env { cls: number; speed: number; lift: number }
const NONE: Env = { cls: 0, speed: 1, lift: 1 };

export function envAt(w: World, i: number): Env {
  const nav = w.nav, k = w.kind[i] as number;
  if (!nav?.terrain || isAir(k) || k === MISSILE) return NONE;
  const t = nav.terrain(w.x[i] as number, w.y[i] as number);
  if (!t) return NONE;
  const node = w.node[i] as number, elev = node >= 0 && nav.nodeElev && !w.routes[i] ? (nav.nodeElev[node] as number) : t.elev;
  const cls = envClass(t.relief), speed = (k === FOOT || k === SPECIAL_FORCES ? XC_FOOT : XC_VEHICLE)[cls] as number;
  return { cls, speed, lift: 1 + Math.max(0, Math.min(LIFT_MAX, (elev - t.around) * LIFT_PER_M)) };
}
