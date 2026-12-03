/** Unit info for the card: role, stat bars from the real tables, strengths, weaknesses, counters and a how-to-use tip (design: unit card Info section). Pure, so it is tested. */
import { KINDS, ATK, DEF, unitCost, upkeepKind } from '@frontline/sim';

export interface Bar { name: string; value: number; of: number; text: string }
export interface UnitInfo { role: string; bars: Bar[]; strong: string[]; weak: string[]; abilities: string[]; counters: string[]; tip: string; cost: string }
interface Text { role: string; strong: string[]; weak: string[]; abilities?: string[]; counters: string[]; tip: string }
const T: Record<number, Text> = {
  0: { role: 'Supply truck: carries stock forward to units beyond depot reach.', strong: ['Fast on roads', 'Ferries foot troops'], weak: ['Any armed unit', 'Wears parts quickly'], abilities: ['Carries supply points', 'Foot troops board it'], counters: ['Anything armed', 'Cutting the road'], tip: 'Park it between a depot and a far army. Escort it.' },
  1: { role: 'Main battle column: the hardest hitter on land.', strong: ['Ground fights', 'Armour and firepower'], weak: ['Expensive', 'Fuel and parts', 'High passes slow it', 'Missiles'], counters: ['Dug-in infantry', 'Anti-tank teams', 'Cutting supply', 'Missiles'], tip: 'Keep it fed and use it to break a position, with infantry beside it.' },
  2: { role: 'Infantry: cheap, holds ground and takes places.', strong: ['Cheap', 'Digs in (up to x1.8)', 'Only ground units can capture'], weak: ['Slow on foot', 'Armour in the open', 'Artillery'], counters: ['Artillery', 'Armour', 'Bombers'], tip: 'Hold towns and passes. Put them in trucks to move fast.' },
  3: { role: 'Scout vehicle: fast, sees far and exposes decoys.', strong: ['Sight', 'Speed', 'Identifies contacts'], weak: ['Weak in a fight'], abilities: ['Identifies units close by', 'Exposes decoys'], counters: ['Anything armed'], tip: 'Send it ahead of the army, then pull it back.' },
  4: { role: 'Decoy: looks like an armoured column until a scout gets close.', strong: ['Cheap bluff'], weak: ['Does no damage', 'Exposed by recon'], abilities: ['Looks like armour to distant sensors'], counters: ['Recon pass', 'Drones', 'Spies'], tip: 'Show it where you want the enemy to look.' },
  5: { role: 'Engineers: build field works and repair roads and bridges.', strong: ['Field works', 'Repairs'], weak: ['Weak in a fight', 'Upfront fee and upkeep'], abilities: ['Observation post, radar site, relay, depot', 'Clear and rebuild roads'], counters: ['Anything armed'], tip: 'Send with an army. Use Work on your own land.' },
  6: { role: 'Transport helicopter: lifts foot troops over ground.', strong: ['Fast', 'Ignores roads'], weak: ['Unarmed', 'Fuel', 'Anti-air'], abilities: ['Carries foot troops'], counters: ['Fighters', 'Anti-air', 'MANPADS'], tip: 'Fly low and land away from enemy anti-air.' },
  7: { role: 'Fighter jet: wins the air and hunts aircraft.', strong: ['Fast', 'Long sight', 'Hunts aircraft'], weak: ['Needs an airfield', 'Anti-air sites'], counters: ['SAM batteries', 'Other fighters'], tip: 'Fly cover over bombers and AWACS.' },
  8: { role: 'Bomber: heavy strikes on land targets.', strong: ['Big payload', 'Long range'], weak: ['Fighters', 'SAMs', 'Slow to rearm'], counters: ['Fighters', 'SAM batteries'], tip: 'Escort it, and check the loadout before launch.' },
  9: { role: 'Anti-air missile site: shoots down aircraft in its radar.', strong: ['Aircraft within range', 'Sees far'], weak: ['Cannot move', 'Ground attack', 'Cruise missiles'], counters: ['Cruise missiles', 'Jamming', 'Ground attack'], tip: 'Put it near what you must protect, with a radar.' },
  10: { role: 'Patrol boat: small warship for coasts.', strong: ['Cheap', 'Coastal patrol'], weak: ['Weak armour', 'Bigger ships'], counters: ['Destroyers', 'Aircraft'], tip: 'Screen ports and escort convoys.' },
  11: { role: 'Destroyer: mid warship that fights ships and shells shore.', strong: ['Ship fights', 'Long fuel range'], weak: ['Submarines', 'Missiles'], counters: ['Submarines', 'Cruise missiles'], tip: 'Keep close to a port and escort bigger ships.' },
  12: { role: 'Submarine: hidden hunter of ships.', strong: ['Hard to see', 'High firepower'], weak: ['Weak armour', 'Slow'], abilities: ['Only close detectors see it'], counters: ['Patrol aircraft', 'Destroyers'], tip: 'Wait in lanes and hit ships passing.' },
  13: { role: 'Cruise missile: one-shot strike on a spotted target.', strong: ['Long range', 'Hard to stop'], weak: ['Spent on use', 'Needs a spotted target'], counters: ['Anti-missile batteries', 'Air defence'], tip: 'Fire at high value targets such as radars and SAMs.' },
  14: { role: 'Ground radar: wide air view and early warning.', strong: ['Sees aircraft far'], weak: ['Cannot move', 'Sees no ground units', 'Loud to listeners'], counters: ['Cruise missiles', 'Jamming', 'Anti-radar strike'], tip: 'Pair with SAMs and keep a mobile radar in reserve.' },
  15: { role: 'Airborne radar: sees aircraft, ships and heavy ground units, not infantry.', strong: ['Huge radar range', 'Relays comms'], weak: ['Unarmed', 'SAMs', 'Fighters'], abilities: ['Links units in its reach', 'Hears enemy radars'], counters: ['SAM batteries', 'Fighters'], tip: 'Orbit behind your front with fighter cover.' },
  16: { role: 'Transport aircraft: lifts units between airfields.', strong: ['Fast', 'Long range'], weak: ['Unarmed', 'Needs airfields', 'Fighters'], abilities: ['Carries units between airfields'], counters: ['Fighters', 'SAM batteries'], tip: 'Move heavy forces across the map in hours.' },
  17: { role: 'Special forces: stealth infantry for raids and recon.', strong: ['Hard to see', 'Hits above their size'], weak: ['Few', 'Fragile'], abilities: ['Show only to close detectors'], counters: ['Close detection', 'Patrols'], tip: 'Strike radars and depots, then leave.' },
  18: { role: 'Sensor team: forward observer who feeds the guns.', strong: ['Sight', 'Spots for artillery'], weak: ['Fragile'], abilities: ['Spots for indirect fire'], counters: ['Anything armed'], tip: 'Put it with artillery on a hill.' },
  19: { role: 'Command post: holds a communications link for units.', strong: ['Keeps units linked'], weak: ['Fragile', 'Loud'], abilities: ['Comms link in reach'], counters: ['Jamming', 'Raids'], tip: 'Keep it behind the front and protected.' },
  20: { role: 'Radio relay: extends the comms link.', strong: ['Extends comms reach'], weak: ['Fragile'], abilities: ['Relay in reach'], counters: ['Jamming', 'Raids'], tip: 'Place it where your link is thin, such as passes.' },
  21: { role: 'Electronic warfare: jams enemy radios and radars and listens.', strong: ['Shrinks enemy radar and comms reach'], weak: ['Fragile', 'Loud when active'], abilities: ['Jamming', 'Passive listening'], counters: ['Anti-radar strike', 'Going silent'], tip: 'Use it before a strike to blind the enemy.' },
  22: { role: 'Anti-tank team: infantry that kills armour.', strong: ['Armour and vehicles'], weak: ['Infantry', 'Artillery'], counters: ['Infantry', 'Artillery'], tip: 'Dig in on the road the armour must take.' },
  23: { role: 'Mortar team: short-range indirect fire.', strong: ['Infantry', 'Fires over cover'], weak: ['Fragile', 'Needs a spotter'], counters: ['Counter-battery', 'Infantry rush'], tip: 'Fire behind the infantry with a spotter.' },
  24: { role: 'Towed howitzer: long-range indirect fire.', strong: ['Long range', 'Hits spotted ground targets'], weak: ['Slow to move', 'Fragile', 'Needs a spotter'], counters: ['Counter-battery', 'Raids'], tip: 'Keep it behind the front with a sensor team.' },
  25: { role: 'MANPADS team: infantry anti-air missiles.', strong: ['Low aircraft and helicopters'], weak: ['Ground threats', 'Short range'], counters: ['Infantry', 'Artillery', 'High-flying aircraft'], tip: 'Tuck near armour and key places.' },
  26: { role: 'Mobile AA gun: short-range anti-air that also hits soft ground targets.', strong: ['Helicopters', 'Low aircraft', 'Soft targets'], weak: ['Short range', 'Armour'], counters: ['Armour', 'Long-range strike'], tip: 'Ride with a column.' },
  27: { role: 'Mobile radar: deployable air radar.', strong: ['Moves', 'Wide air view'], weak: ['Needs 15 minutes to deploy', 'Sees no ground units'], abilities: ['Deploys after 15 minutes standing still'], counters: ['Jamming', 'Anti-radar strike'], tip: 'Deploy on high ground and move it often.' },
  28: { role: 'Recon drone: cheap flying scout.', strong: ['Cheap', 'Identifies units', 'Exposes decoys'], weak: ['Fragile', 'Short fuel range'], abilities: ['Exposes decoys'], counters: ['Anti-air', 'Fighters'], tip: 'Send it ahead of attacks.' },
  29: { role: 'Surveillance aircraft: wide-area sensor.', strong: ['Wide sight', 'Long endurance'], weak: ['Unarmed', 'Fighters', 'SAMs'], counters: ['Fighters', 'SAM batteries'], tip: 'Fly it along your border.' },
  30: { role: 'Attack helicopter: hunts armour at short range.', strong: ['Armour', 'Hovers over rough ground'], weak: ['Anti-air', 'MANPADS', 'Fuel'], counters: ['MANPADS', 'AA guns', 'Fighters'], tip: 'Strike from behind hills and return to base.' },
  31: { role: 'Multirole fighter: hunts aircraft and can strike ground.', strong: ['Aircraft', 'Flexible loadout'], weak: ['Needs an airfield', 'SAMs'], counters: ['SAM batteries', 'Fighters'], tip: 'Pick the loadout for the mission.' },
  32: { role: 'Close air support jet: strikes ground targets near your troops.', strong: ['Ground targets', 'Armour'], weak: ['Fighters', 'SAMs', 'MANPADS'], counters: ['Fighters', 'SAMs', 'AA guns'], tip: 'Call it on a fight you already hold.' },
  33: { role: 'Light tank: cheaper, faster armour.', strong: ['Speed', 'Cost'], weak: ['Heavy tanks', 'Anti-tank teams'], counters: ['Heavy tanks', 'Anti-tank teams'], tip: 'Use it to scout in force and exploit.' },
  34: { role: 'Heavy tank: the toughest ground unit.', strong: ['Armour', 'Firepower'], weak: ['Cost', 'Fuel and parts', 'Slow on high roads'], counters: ['Anti-tank teams', 'Attack helicopters', 'Missiles'], tip: 'Lead the push with infantry beside it.' },
  35: { role: 'Self-propelled howitzer: mobile long-range fire.', strong: ['Range', 'Moves after firing'], weak: ['Fragile', 'Needs a spotter'], counters: ['Counter-battery', 'Raids'], tip: 'Keep it behind the front.' },
  36: { role: 'Rocket artillery: heavy area fire.', strong: ['Area hits', 'Range'], weak: ['Few rounds', 'Fragile'], counters: ['Counter-battery', 'Raids'], tip: 'Fire once, move, and resupply.' },
  37: { role: 'Corvette: light warship.', strong: ['Cheap', 'Coastal fight'], weak: ['Bigger ships'], counters: ['Frigates', 'Aircraft'], tip: 'Screen ports.' },
  38: { role: 'Frigate: mid warship for escort and shore fire.', strong: ['Escort', 'Shell shore'], weak: ['Submarines', 'Missiles'], counters: ['Submarines', 'Cruise missiles'], tip: 'Escort bigger ships.' },
  39: { role: 'Cruiser: the heaviest warship.', strong: ['Firepower', 'Armour', 'Shell shore targets'], weak: ['Cost', 'Submarines', 'Missiles'], counters: ['Submarines', 'Cruise missiles'], tip: 'Keep it behind escorts.' },
  40: { role: 'Anti-missile battery: shoots down incoming missiles.', strong: ['Missiles and rockets'], weak: ['Few shots', 'Aircraft'], counters: ['Mass strikes', 'Aircraft'], tip: 'Put it by your capital and depots.' },
  41: { role: 'Coastal missiles: strike ships near the shore.', strong: ['Ships off the coast'], weak: ['Cannot cover land', 'Slow to move'], counters: ['Aircraft', 'Counter-battery'], tip: 'Guard ports and straits.' },
};
const MAX = { atk: Math.max(...ATK.map((x) => x ?? 0)), def: Math.max(...DEF.map((x) => x ?? 0)), kmh: Math.max(...KINDS.map((k) => k.kmh)), sight: Math.max(...KINDS.map((k) => k.sight)), range: Math.max(...KINDS.map((k) => (Number.isFinite(k.rangeKm) ? k.rangeKm : 0))) };
/** Everything the Info section shows for one unit kind. Bars are scaled against the best of all kinds so they compare across units. */
export function unitInfo(kind: number): UnitInfo | null {
  const k = KINDS[kind], t = T[kind]; if (!k || !t) return null;
  const atk = ATK[kind] ?? 0, def = DEF[kind] ?? 1, bars: Bar[] = [];
  if (atk > 0) bars.push({ name: 'Firepower', value: atk, of: MAX.atk, text: atk.toFixed(1) });
  bars.push({ name: 'Toughness', value: def, of: MAX.def, text: def.toFixed(1) });
  if (k.kmh > 0) bars.push({ name: 'Speed', value: k.kmh, of: MAX.kmh, text: `${k.kmh} km/h` });
  if (k.sight > 0) bars.push({ name: 'Sight', value: k.sight, of: MAX.sight, text: `${k.sight / 1000} km` });
  if (Number.isFinite(k.rangeKm) && k.rangeKm > 0) bars.push({ name: 'Fuel range', value: k.rangeKm, of: MAX.range, text: `${k.rangeKm} km` });
  return { role: t.role, bars, strong: t.strong, weak: t.weak, abilities: t.abilities ?? [], counters: t.counters, tip: t.tip, cost: `$${unitCost(kind)}M, upkeep $${upkeepKind(kind)}M/day` };
}
/** The section as HTML. */
export function infoHtml(kind: number): string {
  const i = unitInfo(kind); if (!i) return '';
  const chips = (a: string[], c: string): string => a.map((x) => `<span class="chip ${c}">${x}</span>`).join('');
  const bar = (b: Bar): string => `<div class="sbar"><span>${b.name}</span><span class="tr"><i style="width:${Math.max(4, Math.min(100, (b.value / b.of) * 100))}%"></i></span><b>${b.text}</b></div>`;
  const sec = (h: string, body: string): string => (body ? `<div class="isec"><b class="ch">${h}</b>${body}</div>` : '');
  return `<div class="info">${i.bars.map(bar).join('')}${sec('Strengths', chips(i.strong, 'up'))}${sec('Weaknesses', chips(i.weak, 'dn'))}${sec('Abilities', chips(i.abilities, ''))}${sec('Countered by', chips(i.counters, 'dn'))}${sec('How to use it', `<span class="k">${i.tip}</span>`)}<div class="k">Cost: ${i.cost}</div></div>`;
}
