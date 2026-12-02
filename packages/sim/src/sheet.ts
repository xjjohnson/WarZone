// Unit stat sheet (equipment overhaul, 2026-12-02): every unit comes with default stats, and fitted equipment changes
// them. This builds the base and fitted values the unit card shows. Pure and snapshot-friendly: it needs only the kind
// and the two fitted modules, not the world.
import { KINDS } from './nav.js';
import { ATK, DEF } from './combat.js';
import { MODULES, fxMods } from './modules.js';

export interface SheetRow { name: string; base: number; fitted: number; unit: string; /** true when a higher number is better */ up: boolean }
export function unitSheet(kind: number, m0: number, m1: number): SheetRow[] {
  const k = KINDS[kind], atk = ATK[kind] ?? 0, def = DEF[kind] ?? 1;
  const f = (key: 'atk' | 'def' | 'speed' | 'sight' | 'sig' | 'range'): number => fxMods(m0, m1, key);
  const rows: SheetRow[] = [];
  if (atk > 0) rows.push({ name: 'Firepower', base: atk, fitted: atk * f('atk'), unit: '', up: true });
  rows.push({ name: 'Toughness', base: def, fitted: def * f('def'), unit: '', up: true });
  if (k && k.kmh > 0) rows.push({ name: 'Road speed', base: k.kmh, fitted: k.kmh * f('speed'), unit: ' km/h', up: true });
  if (k && k.sight > 0) rows.push({ name: 'Sight', base: k.sight / 1000, fitted: (k.sight / 1000) * f('sight'), unit: ' km', up: true });
  if (k && Number.isFinite(k.rangeKm) && k.rangeKm > 0) rows.push({ name: 'Fuel range', base: k.rangeKm, fitted: k.rangeKm * f('range'), unit: ' km', up: true });
  rows.push({ name: 'Signature', base: 1, fitted: f('sig'), unit: '', up: false });
  const up = [m0, m1].reduce((a, m) => a + (MODULES[m]?.upkeep ?? 0), 0);
  if (up > 0) rows.push({ name: 'Equipment upkeep', base: 0, fitted: up, unit: 'M/day', up: false });
  return rows;
}
