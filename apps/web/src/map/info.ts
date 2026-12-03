/** Unit info for the card: role, stat bars from the real tables, strengths, weaknesses, counters and a how-to-use tip (design: unit card Info section). Pure, so it is tested. */
import { KINDS, ATK, DEF, unitCost, upkeepKind, ENGAGE_M, NAVAL_ENGAGE_M, SAM_RANGE_M, INDIRECT, SHORT_AA, AIR_REACH_M, STRIKE_M } from '@frontline/sim';

export interface Bar { name: string; value: number; of: number; text: string }
export interface UnitInfo { role: string; bars: Bar[]; strong: string[]; weak: string[]; abilities: string[]; counters: string[]; tip: string; cost: string }
interface Text { role: string; strong: string[]; weak: string[]; abilities?: string[]; counters: string[]; tip: string }
const T: Record<number, Text> = {
  0: { role: 'Supply truck: carries stock forward to units beyond depot reach.', strong: ['Fast on roads', 'Ferries foot troops'], weak: ['Any armed unit', 'Wears parts quickly'], abilities: ['Carries supply points', 'Foot troops board it'], counters: ['Anything armed', 'Cutting the road'], tip: 'Park it between a depot and a far army. Escort it.' },
  1: { role: 'Main battle column: the hardest hitter on land.', strong: ['Ground fights', 'Armour and firepower'], weak: ['Expensive', 'Fuel and parts', 'High passes slow it', 'Missiles'], counters: ['Dug-in infantry', 'Anti-tank teams', 'Cutting supply', 'Missiles'], tip: 'Keep it fed and use it to break a position, with infantry beside it.' },
  2: { role: 'Infantry: cheap, holds ground and takes places.', strong: ['Best fighting value per dollar', 'Digs in (up to x1.8)', 'Hardest to spot', 'Never runs out of fuel'], weak: ['Only 5 km/h', 'Armour in the open', 'Missile blasts'], abilities: ['Captures places', 'Rides trucks and helicopters'], counters: ['Armour', 'Missiles', 'Being outflanked'], tip: 'Hold towns and passes. Put them in trucks to move fast.' },
  3: { role: 'Scout vehicle: fast eyes that find stealth units and expose decoys.', strong: ['Sight', 'Speed'], weak: ['Weak in a fight'], abilities: ['Finds special forces within 3 km', 'Exposes decoys when close'], counters: ['Any combat unit'], tip: 'Send it ahead of the army, then pull it back.' },
  4: { role: 'Decoy: looks like an armoured column until a scout gets close.', strong: ['Cheap bluff'], weak: ['Does no damage', 'Exposed by recon'], abilities: ['Looks like armour to distant sensors'], counters: ['Recon pass', 'Drones', 'Spies'], tip: 'Show it where you want the enemy to look.' },
  5: { role: 'Engineers: build field works and repair roads and bridges.', strong: ['Field works', 'Repairs'], weak: ['Weak in a fight', 'Upfront fee and upkeep'], abilities: ['Observation post, radar site, relay, depot', 'Clear and rebuild roads'], counters: ['Anything armed'], tip: 'Send with an army. Use Work on your own land.' },
  6: { role: 'Transport helicopter: lifts foot troops, engineers and small teams over blocked roads.', strong: ['Skips blocked roads and passes', 'Fast'], weak: ['Unarmed', 'Cannot lift off or land above 2,800 m', 'SAMs, AA guns, MANPADS and fighters'], abilities: ['Carries 2 slots of foot troops and teams'], counters: ['SAM batteries', 'AA guns', 'MANPADS teams', 'Fighters'], tip: 'Land away from enemy anti-air and keep clear of SAM rings.' },
  7: { role: 'Fighter jet: wins the air and hunts aircraft.', strong: ['Fast', 'Long sight', 'Hunts aircraft'], weak: ['Needs an airfield', 'Anti-air sites'], counters: ['SAM batteries', 'Other fighters'], tip: 'Fly cover over bombers and AWACS.' },
  8: { role: 'Bomber: heavy strikes on land targets.', strong: ['Big payload', 'Long range'], weak: ['Fighters', 'SAMs', 'Slow to rearm'], counters: ['Fighters', 'SAM batteries'], tip: 'Escort it, and check the loadout before launch.' },
  9: { role: 'Anti-air missile site: shoots down aircraft and cruise missiles it tracks within 60 km.', strong: ['Aircraft and cruise missiles in range', 'Wired into the national net'], weak: ['Cannot move', 'Needs a fresh radar contact', 'Jamming and terrain masks'], counters: ['Cruise missiles', 'Jamming', 'Capturing the place'], tip: 'Put it by what you must protect, with a radar. Ground units cannot attack it.' },
  10: { role: 'Patrol boat: small warship that fights ships within 12 km and spots submarines.', strong: ['Cheap', 'Spots submarines within 10 km'], weak: ['Outclassed by destroyers'], counters: ['Destroyers', 'Submarines'], tip: 'Screen ports and hunt submarines.' },
  11: { role: 'Destroyer: main surface fighter with a radar; finds submarines within 10 km.', strong: ['Surface ships', 'Submarines once found'], weak: ['Submarine attack', 'Missiles'], counters: ['Submarines', 'Massed patrol boats'], tip: 'Keep close to a port and escort bigger ships.' },
  12: { role: 'Submarine: hidden ambusher with the highest attack of any ship.', strong: ['Ambushing surface ships', 'Hidden from normal sight and radar'], weak: ['Low defence', 'Slow'], abilities: ['Found only by close detectors'], counters: ['Patrol boats and destroyers within 10 km', 'Sonar module'], tip: 'Wait in lanes and hit ships passing.' },
  13: { role: 'Cruise missile: one shot that damages every non-air unit near the target.', strong: ['Stacks of armour or infantry', 'SAM sites and radars', 'Long range'], weak: ['Spent on use', 'SAMs shoot it down'], counters: ['SAM batteries', 'Anti-missile batteries', 'Point defence module'], tip: 'Fire at radars, SAMs and big stacks.' },
  14: { role: 'Ground radar: wide air view and early warning.', strong: ['Sees aircraft far'], weak: ['Cannot move', 'Sees no ground units', 'Loud to listeners'], counters: ['Cruise missiles', 'Jamming', 'Anti-radar strike'], tip: 'Pair with SAMs and keep a mobile radar in reserve.' },
  15: { role: 'Airborne radar: sees aircraft, ships and heavy ground units, not infantry.', strong: ['Huge radar range', 'Relays comms'], weak: ['Unarmed', 'SAMs', 'Fighters'], abilities: ['Links units in its reach', 'Hears enemy radars'], counters: ['SAM batteries', 'Fighters'], tip: 'Orbit behind your front with fighter cover.' },
  16: { role: 'Transport aircraft: lifts units between airfields.', strong: ['Fast', 'Long range'], weak: ['Unarmed', 'Needs airfields', 'Fighters'], abilities: ['Carries units between airfields'], counters: ['Fighters', 'SAM batteries'], tip: 'Move heavy forces across the map in hours.' },
  17: { role: 'Special forces: stealth infantry for raids and slipping past sensors.', strong: ['Hidden from ordinary sight and radar', 'Fights like infantry'], weak: ['Few', 'Fragile'], abilities: ['Seen only by close detectors'], counters: ['Sensor team within 8 km', 'Recon vehicle within 3 km'], tip: 'Strike radars and depots, then leave.' },
  18: { role: 'Sensor team: 8 km eyes that find stealth units and spot for indirect fire.', strong: ['Finds special forces within 8 km', 'Spotter for mortars and guns'], weak: ['Fragile'], abilities: ['Spots for indirect fire'], counters: ['Any combat unit'], tip: 'Put it with artillery on a hill.' },
  19: { role: 'Command post: relays sightings within 60 km so units stay linked.', strong: ['Keeps an advance connected'], weak: ['Fragile', 'Loud'], abilities: ['Comms link within 60 km (3 min delay)'], counters: ['Any combat unit', 'Jamming'], tip: 'Keep it behind the front and protected.' },
  20: { role: 'Radio relay: a cheaper link, about 40 km.', strong: ['Cheap link'], weak: ['Weakest defence of any unit'], abilities: ['Comms link within 40 km'], counters: ['Any combat unit', 'Jamming'], tip: 'Place it where your link is thin, such as passes.' },
  21: { role: 'Electronic warfare: cuts enemy links within 25 km and hears radars and jammers.', strong: ['Blinds the enemy picture', 'Locates radars'], weak: ['Fragile', 'Loud when active'], abilities: ['Jamming', 'Passive listening'], counters: ['Any combat unit', 'Going Silent'], tip: 'Use it before a strike to blind the enemy.' },
  22: { role: 'Anti-tank team: infantry that kills armour and little else.', strong: ['Armour'], weak: ['Infantry', 'Artillery'], counters: ['Infantry', 'Artillery'], tip: 'Dig in on the road the armour must take.' },
  23: { role: 'Mortar team: indirect fire out to 5 km, only with a spotter.', strong: ['Fires over cover'], weak: ['Needs a spotter', 'Fragile', 'Weak up close'], counters: ['Infantry rush', 'Killing its spotter'], tip: 'Fire behind the infantry with a sensor team.' },
  24: { role: 'Towed howitzer: indirect fire out to 25 km, only at targets a friendly sensor holds.', strong: ['Long range'], weak: ['Needs a spotter', 'Slow to move', 'Weak up close'], counters: ['Raids', 'Killing its spotter'], tip: 'Keep it behind the front with a sensor team.' },
  25: { role: 'MANPADS team: infantry anti-air missiles for helicopters and low aircraft.', strong: ['Helicopters', 'Low aircraft'], weak: ['Cannot stop a fast jet at altitude', 'Cannot hit ground targets', 'Short range'], counters: ['Infantry', 'Artillery', 'High-flying jets'], tip: 'Tuck near armour and key places.' },
  26: { role: 'Mobile AA gun: short-range anti-air that escorts columns.', strong: ['Helicopters', 'Low aircraft'], weak: ['Short range', 'Hits ground only at a token rate'], counters: ['Armour', 'Artillery'], tip: 'Ride with a column.' },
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
  41: { role: 'Coastal missiles: strike ships near the shore.', strong: ['Ships off the coast'], weak: ['Slow to move'], counters: ['Raids', 'Counter-battery'], tip: 'Guard ports and straits.' },
};
const MAX = { atk: Math.max(...ATK.map((x) => x ?? 0)), def: Math.max(...DEF.map((x) => x ?? 0)), kmh: Math.max(...KINDS.map((k) => k.kmh)), sight: Math.max(...KINDS.map((k) => k.sight)), range: Math.max(...KINDS.map((k) => (Number.isFinite(k.rangeKm) ? k.rangeKm : 0))) };
/** How far a unit can hit, in metres, and what it hits there: from the combat tables (direct fire 3 km, indirect and anti-air tables, ships 12 km, SAM 60 km, fighters 40 km at aircraft). 0 when unarmed. */
export function attackReach(kind: number): { m: number; what: string } {
  const ind = INDIRECT[kind]; if (ind) return { m: ind.range, what: 'ground targets a spotter holds' };
  const aa = SHORT_AA[kind]; if (aa) return { m: aa.range, what: 'low aircraft' };
  if (kind === 9) return { m: SAM_RANGE_M, what: 'aircraft and missiles' };
  if (kind === 7 || kind === 31) return { m: AIR_REACH_M, what: 'aircraft' };
  if (kind === 8 || kind === 30 || kind === 32) return { m: STRIKE_M, what: 'ground targets under it' };
  if ([10, 11, 12, 37, 38, 39].includes(kind)) return { m: NAVAL_ENGAGE_M, what: 'ships' };
  if ((ATK[kind] ?? 0) > 0 && KINDS[kind]?.cat !== 'missile') return { m: ENGAGE_M, what: 'enemies in contact' };
  return { m: 0, what: '' };
}
const km = (m: number): string => `${m / 1000} km`;
/** Everything the Info section shows for one unit kind. Bars are scaled against the best of all kinds so they compare across units. */
export function unitInfo(kind: number): UnitInfo | null {
  const k = KINDS[kind], t = T[kind]; if (!k || !t) return null;
  const atk = ATK[kind] ?? 0, def = DEF[kind] ?? 1, bars: Bar[] = [];
  if (atk > 0) bars.push({ name: 'Firepower', value: atk, of: MAX.atk, text: atk.toFixed(1) });
  bars.push({ name: 'Toughness', value: def, of: MAX.def, text: def.toFixed(1) });
  if (k.kmh > 0) bars.push({ name: 'Speed', value: k.kmh, of: MAX.kmh, text: `${k.kmh} km/h` });
  const reach = attackReach(kind); if (reach.m > 0) bars.push({ name: 'Attack range', value: reach.m, of: 70000, text: km(reach.m) });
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
  return `<div class="info">${i.bars.map(bar).join('')}${sec('Strengths', chips(i.strong, 'up'))}${sec('Weaknesses', chips(i.weak, 'dn'))}${sec('Abilities', chips(i.abilities, ''))}${sec('Countered by', chips(i.counters, 'dn'))}${sec('How to use it', `<span class="k">${i.tip}</span>`)}<div class="k">${(() => { const r = attackReach(kind); return r.m > 0 ? `Hits ${r.what} out to ${km(r.m)}. ` : 'It has no attack. '; })()}It sees out to ${KINDS[kind] ? km(KINDS[kind].sight) : '-'}.</div><div class="k">Cost: ${i.cost}</div></div>`;
}

/** The combined Info of a group: what it is made of, summed firepower and toughness, the weakest link, and the union of weaknesses and counters. */
export function groupInfoHtml(kinds: number[]): string {
  if (kinds.length < 2) return '';
  const count = new Map<number, number>(); for (const k of kinds) count.set(k, (count.get(k) ?? 0) + 1);
  const name = (k: number): string => KINDS[k]?.name ?? '?';
  const made = [...count].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${name(k)}`).join(', ');
  const fire = kinds.reduce((a, k) => a + (ATK[k] ?? 0), 0), tough = kinds.reduce((a, k) => a + (DEF[k] ?? 1), 0);
  const moving = kinds.filter((k) => (KINDS[k]?.kmh ?? 0) > 0), slow = moving.reduce((a, k) => ((KINDS[k]?.kmh ?? 0) < (KINDS[a]?.kmh ?? 0) ? k : a), moving[0] ?? 0);
  const frail = kinds.reduce((a, k) => ((DEF[k] ?? 1) < (DEF[a] ?? 1) ? k : a), kinds[0] as number);
  const fuel = kinds.filter((k) => Number.isFinite(KINDS[k]?.rangeKm) && (KINDS[k]?.rangeKm ?? 0) > 0), short = fuel.reduce((a, k) => ((KINDS[k]?.rangeKm ?? 0) < (KINDS[a]?.rangeKm ?? 0) ? k : a), fuel[0] ?? 0);
  const weak = new Set<string>(), ctr = new Set<string>(); for (const k of count.keys()) { for (const w of T[k]?.weak ?? []) weak.add(w); for (const c of T[k]?.counters ?? []) ctr.add(c); }
  const chips = (a: Iterable<string>, c: string): string => [...a].slice(0, 8).map((x) => `<span class="chip ${c}">${x}</span>`).join('');
  const reaches = [...count.keys()].map((k) => ({ k, r: attackReach(k) })).filter((x) => x.r.m > 0).sort((a, b) => b.r.m - a.r.m), eyes = [...count.keys()].reduce((a, k) => ((KINDS[k]?.sight ?? 0) > (KINDS[a]?.sight ?? 0) ? k : a), kinds[0] as number);
  const reachLines = [reaches.length ? `Attack range: up to ${km((reaches[0] as { r: { m: number } }).r.m)} (${name((reaches[0] as { k: number }).k)}), down to ${km((reaches[reaches.length - 1] as { r: { m: number } }).r.m)} (${name((reaches[reaches.length - 1] as { k: number }).k)})` : 'Attack range: none, nothing in it can attack', `Sight: up to ${km(KINDS[eyes]?.sight ?? 0)} (${name(eyes)})`];
  const links = [moving.length ? `Slowest: ${name(slow)} (${KINDS[slow]?.kmh} km/h) sets the pace` : '', `Most fragile: ${name(frail)} (toughness ${(DEF[frail] ?? 1).toFixed(1)})`, fuel.length ? `Shortest fuel range: ${name(short)} (${KINDS[short]?.rangeKm} km)` : ''].filter(Boolean);
  const maxF = MAX.atk * kinds.length, maxT = MAX.def * kinds.length;
  return `<div class="info ginfo"><div class="isec"><b class="ch">Whole group, ${kinds.length} units</b><span class="k">${made}</span></div><div class="sbar"><span>Firepower</span><span class="tr"><i style="width:${Math.max(4, (fire / maxF) * 100)}%"></i></span><b>${fire.toFixed(1)}</b></div><div class="sbar"><span>Toughness</span><span class="tr"><i style="width:${Math.max(4, (tough / maxT) * 100)}%"></i></span><b>${tough.toFixed(1)}</b></div><div class="isec"><b class="ch">Reach of the group</b>${reachLines.map((l) => `<div class="k">${l}</div>`).join('')}</div><div class="isec"><b class="ch">Weakest links</b>${links.map((l) => `<div class="k">${l}</div>`).join('')}</div><div class="isec"><b class="ch">Weaknesses</b>${chips(weak, 'dn')}</div><div class="isec"><b class="ch">Countered by</b>${chips(ctr, 'dn')}</div><div class="k">Below: this unit on its own.</div></div>`;
}
