// The map screen's part of the air and naval build: what the unit card shows for a based aircraft or a ship, the buttons that give
// sorties and naval orders, the base and harbour lines on a place card, and the sortie reports for the Inbox. Pure functions on the
// snapshot so they can be tested without the map.
import { KINDS, SORTIE_STATES, MISSION_NAMES, BAND_NAMES, BAND_TIPS, NAVAL_NAMES, NAVAL_TIPS, HARBOUR_NEED, PASSES, SHIP_RANGES, isAir, isShip, type Snapshot } from '@frontline/sim';

const row = (k: string, v: string): string => `<tr><td class="k">${k}</td><td>${v}</td></tr>`;
export const PARKED_ST = 0, NOT_BASED = 255;
/** A pending pick on the map: Patrol (tap a spot), Strike (tap an enemy contact or place), Bombard or Blockade (tap an enemy place). */
export type AirPick = 'patrol' | 'strike' | 'bombard' | 'blockade';
export const PICK_HINT: Record<AirPick, string> = {
  patrol: 'Patrol: tap the spot to circle over. It fights enemy aircraft there for up to 3 short passes, then comes home.',
  strike: 'Strike: tap an enemy you can see, or an enemy place. One pass, then it flies home to rearm.',
  bombard: 'Bombard: tap an enemy place on or near the coast.',
  blockade: 'Blockade: tap an enemy port.',
};

/** Rows for a based aircraft or a ship on its unit card. */
export function airSeaRows(s: Snapshot, i: number, placeName: (n: number) => string): string {
  const k = s.kind[i] as number, a = s.air;
  if (isAir(k)) {
    const st = a.st[i] as number;
    if (st === NOT_BASED) return row('Base', 'None yet. Fly it to an airfield, military base or Air base of yours and it is based there.');
    const home = a.home[i] as number, fuel = s.fuel[i] as number, bingo = a.bingo[i] as number;
    return row('Base', home >= 0 ? placeName(home) || 'a base' : 'none: looking for one')
      + row('Sortie', `${SORTIE_STATES[st] ?? ''}${st !== PARKED_ST ? `: ${MISSION_NAMES[a.m[i] as number] ?? ''}` : ''}`)
      + row('Altitude band', BAND_NAMES[a.band[i] as number] ?? '')
      + (st === PARKED_ST ? '' : row('Fuel', `${Math.round(fuel)} %, heads home at ${Math.round(bingo)} %`))
      + ((PASSES[k] ?? 0) > 0 ? row('Passes left', `${a.passes[i]} of ${PASSES[k]}`) : '');
  }
  if (isShip(k)) {
    const d = a.docked[i] as number, n = a.naval[i] as number, r = SHIP_RANGES[k];
    return row('Harbour', d >= 0 ? `Docked at ${placeName(d) || 'a harbour'}` : 'At sea')
      + (n ? row('Order', `${NAVAL_NAMES[n]}${(a.navalNode[i] as number) >= 0 ? ` ${placeName(a.navalNode[i] as number)}` : ''}`) : '')
      + (r ? row('Reach', `sees ${r.sight / 1000} km, fires on ships to ${r.sea / 1000} km${r.shore ? `, on land to ${r.shore / 1000} km` : ''}`) : '')
      + row('Needs harbour level', `${HARBOUR_NEED[k] ?? 1} to rearm and repair (any harbour refuels)`);
  }
  return '';
}

/** Order buttons for a based aircraft or a ship (the map pick, Return, altitude bands). `pick` is the pick in progress for this unit. */
export function airSeaActs(s: Snapshot, i: number, pick: AirPick | null): string {
  const k = s.kind[i] as number, a = s.air, b = (key: string, label: string, title = '', on = false): string => `<button class="blow${on ? ' on' : ''}" data-air="${key}"${title ? ` title="${title}"` : ''}>${label}</button> `;
  if (isAir(k) && a.st[i] !== NOT_BASED) {
    const band = a.band[i] as number, armed = (PASSES[k] ?? 0) > 0 || k === 30 || k === 32;
    return `<div class="airacts">${armed ? b('patrol', pick === 'patrol' ? 'Tap a spot' : 'Patrol', 'Circle a spot and fight enemy aircraft there', pick === 'patrol') + b('strike', pick === 'strike' ? 'Tap a target' : 'Strike', 'One pass on an enemy you can see or an enemy place', pick === 'strike') : ''}${a.st[i] === PARKED_ST ? '' : b('rtb', 'Return to base')}</div>`
      + `<div class="airacts"><span class="k">Altitude</span> ${BAND_NAMES.map((n, q) => b(`band:${q}`, n, BAND_TIPS[q], q === band)).join('')}</div>`;
  }
  if (isShip(k)) {
    return `<div class="airacts">${(SHIP_RANGES[k]?.shore ?? 0) > 0 ? b('bombard', pick === 'bombard' ? 'Tap a place' : 'Bombard', NAVAL_TIPS[1], pick === 'bombard') : ''}${b('blockade', pick === 'blockade' ? 'Tap a port' : 'Blockade', NAVAL_TIPS[2], pick === 'blockade')}${(a.docked[i] as number) >= 0 ? '' : b('port', 'Return to port', NAVAL_TIPS[3])}</div>`;
  }
  return '';
}

/** Base and harbour lines for a place card (the viewer's own places; and an enemy port you are blockading). */
export function baseRows(s: Snapshot, node: number): string {
  const b = s.bases;
  for (let q = 0; q + 7 < b.length; q += 8) {
    if (b[q] !== node) continue;
    const cap = b[q + 1] as number, based = b[q + 2] as number, run = b[q + 3] as number, hl = b[q + 4] as number, berths = b[q + 5] as number, docked = b[q + 6] as number, blk = b[q + 7] as number;
    return (cap ? row('Air base', `${based} aircraft based, room for ${cap} at full speed${based > cap ? ' (crowded: crews work at half speed)' : ''}`) + row('Runway', run >= 1 ? 'Open' : run > 0 ? 'Damaged: sorties take twice as long' : 'Shut: nothing takes off or lands') : '')
      + (hl ? row('Harbour', `Level ${hl}, ${docked} of ${berths} berths in use${docked > berths ? ' (crowded: half-speed refits)' : ''}`) : '')
      + (blk ? row('Blockade', 'Enemy warships are off the port: taxes halved, no refits for ships here.') : '');
  }
  return '';
}

/** One Inbox line per sortie report. */
export function sortieNote(r: Snapshot['sortieLog'][number]): string { return `${KINDS[r.kind]?.name ?? 'Aircraft'}: ${r.text}`; }
