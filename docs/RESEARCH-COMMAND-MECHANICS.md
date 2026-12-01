# Research: mechanics to borrow from Command: Modern Operations

Written 2026-12-01 at Justin's request ("I like the fact that you can add on different sensors and things to units to give them different abilities ... figure out what we could use and what makes sense"). This is game-design research only. Command: Modern Operations (CMO, Matrix Games / Warfare Sims) is a detailed PC air, naval and land simulation; Frontline USA is a single-player phone strategy game. We borrow ideas, never text, data, names or art.

Sources (public): the CMO and Command PE news posts on command.matrixgames.com, including the 2026-11-25 Command PE v2.4.5 release notes (point-to-point comms, limited sonobuoy stocks, component damage rework; Justin's screenshot), the "Manual Addendum: AI & Mechanics" and "Countdown to War Planner: Simulation Additions" posts, the Command Lua data-type reference (commandlua.github.io), and Matrix forum threads on the database.

Sorting key:
- **(a) Fits as is:** matches something already in DESIGN-V2.md and can be built with the current sim.
- **(b) Simplified:** the idea is good but CMO's depth would drown a phone screen; we keep a reduced form.
- **(c) Skip:** does not fit a single-player phone game, or costs more than it gives.

## 1. How CMO structures it (short summary)

**Units are platforms with parts.** Each platform in CMO's database lists its sensors (radars, infrared and optical sensors, electronic support receivers, sonars), its mounts (gun and launcher positions, each with arcs and a magazine), its magazines (stocks of each weapon), its propulsion and fuel, and its communication gear. Two units of the same hull can differ because their equipment differs.

**Aircraft use loadouts.** An aircraft type has a list of named loadouts (for example air-to-air, strike, anti-ship, recon pod, ferry with drop tanks). A loadout fixes the weapons, pods and tanks it carries, its role, its combat radius and how long it takes to rearm and switch. The airfield must hold the weapons in its magazine to load them. Choosing the loadout is how the player picks the aircraft's job for the next sortie.

**Sensors are modelled one by one.** Each sensor has a type, range, what it can see (air, surface, land, submerged), how well it classifies, and whether it emits. Emitting sensors (radar, active sonar) can be detected from much farther away by passive receivers, so the player sets emission control (EMCON) per unit or group: silent, partly active, fully active. Contacts go from an unknown blip to a classified class to an exact identified type as better sensors look at them, and they carry a position error.

**Communication links decide who knows what.** Normally a side's contacts are shared instantly. The new optional point-to-point comms system (Command PE v2.4.5) instead makes each contact travel over real links between units, each with its own bandwidth and delay. Units out of the network work with their own picture; a strike based on a stale or poor relayed track may not be possible; the network is only as good as its weakest link, and jamming can cut it. Units can be "cut off" (no comms) and fall back to their own sensors and doctrine.

**Stocks are finite.** Fuel burns by throttle and altitude. Magazines run down; bases and ships hold weapon stocks; replenishment happens at bases or from supply ships, and cargo missions move stock. As of v2.4.5 even sonobuoys can be made a finite stock that bases and carriers run out of and that can be shipped as cargo.

**Damage hits components.** Besides overall damage points, a hit can knock out specific components: a radar, a weapon mount, an engine, a rudder, a flight deck, a magazine (which may explode), a comms set. A ship can stay afloat but blind or unable to launch aircraft. Fires and flooding grow unless controlled. The v2.4.5 notes describe a reworked component damage model where more components are affected per hit.

**Doctrine and rules of engagement** are set per side, group or unit: weapons tight or free, when to withdraw (fuel, damage, ammo thresholds), how many weapons to fire per target, whether to engage ambiguous contacts. Missions (patrol, strike, support, ferry, cargo) assign units to a job and the AI flies them.

## 2. What to borrow

### Equipment and loadouts (Justin's favourite)

| Idea | Sort | Reason |
|---|---|---|
| Fixed sensor fit per unit type (sight km, radar km, sonar, what each can see) | (a) | Section 6.2 already gives each unit a sight and radar value; we just name the sensor in the unit card. |
| **Equipment slots on ground and sea units**: 1 to 2 module slots per unit (for example a recon mast, a jammer, a mine plough, extra armour, an anti-drone kit, a medic team) that change abilities and cost upkeep | (b) | This is the "add sensors to give them abilities" feel. Cap it at 2 slots and about 12 modules in total so the card stays one screen. Modules are fitted at a city with the right structure and take hours, like a refit (11.4). |
| **Aircraft loadouts**: 3 to 4 named presets per aircraft (Air-to-air, Strike, Anti-ship, Recon pod, Long range with tanks) chosen before a sortie | (b) | Presets only, no per-pylon editing. Each preset changes the A/S/H/N attack values, range and what the aircraft can find. Switching takes rearm time at an airfield that holds the weapons. |
| Drones with swappable payloads (camera, jammer, strike) | (b) | One drone type with a payload choice instead of three drone units; keeps the 58-unit roster lean. |
| Per-pylon weapon editing, every real weapon modelled separately | (c) | Far too fiddly on a phone, and real model names are against the "generic role names" rule. |

### Sensors and emissions

| Idea | Sort | Reason |
|---|---|---|
| Detected, Classified, Identified levels with position error | (a) | Already the knowledge model in 6.1 and built in chunk 2.2. |
| Emitting sensors reveal the emitter at long range | (a) | Already a rule in 6.2 ("radars set what you see and what you reveal"). |
| **Emission posture per army**: Silent, Normal, Active | (b) | A single three-way switch on the army card instead of per-sensor EMCON. Silent: radar off, signature low, sight only. Active: full radar range, very visible. Ties into the deterrence game: showing your radar is a signal. |
| Passive electronic-support receivers that locate emitters | (b) | Give it to EW units and AWACS as a module/sensor kind, not to every unit. |
| Separate sensor bands, weather on infrared, sea state on sonar | (c) | Invisible depth; nobody would see the difference on a phone. Weather can come later as a whole-map effect. |

### Communication links (the v2.4.5 headline)

| Idea | Sort | Reason |
|---|---|---|
| **Comms reach**: a unit shares its contacts with the nation only if it is in comms range of a link (HQ unit, city, radio relay, AWACS, satellite). Out of reach, its picture is local and delayed until it reconnects | (b) | Keeps the core idea (information has to travel) with one rule and one map overlay. Makes HQs, relays and AWACS worth protecting and makes jamming meaningful. |
| Delay by link quality (instant via satellite or AWACS, minutes via radio relay, hours via a runner when cut off) | (b) | Three tiers, shown as a contact's age. Fits our ghost contacts (6.1) directly. |
| Strikes on relayed contacts need Classified quality or better | (a) | Section 9.1 already requires a spotter at Classified for indirect fire; this only says the spotter's data must reach the shooter. |
| Jamming cuts links in an area | (b) | An EW unit or module with a jam radius; units inside fall back to local picture. |
| Building the network link by link, bandwidth numbers, message queues | (c) | Too much management for a phone; the reach rule gives 80% of the play for 10% of the UI. |

### Logistics: ammo, fuel, parts (Justin's request)

Today the sim tracks fuel % and one supply % per unit (chunk 2.3). Proposal:

| Idea | Sort | Reason |
|---|---|---|
| **Three stocks per unit: Fuel, Ammo, Parts** (percent each), replacing the single supply number | (b) | Small change to the existing arrays, big gain in decisions: fuel stops movement, ammo cuts attack, parts cut readiness and slowly cost strength. Each shows on the counter as a thin bar only when low. |
| Ammo burns in combat by unit type (artillery and missile units burn fast, infantry slow); fuel burns by movement (already built); parts wear by hours moved and by damage taken | (a) | Uses the combat and movement hooks already there. |
| **Depot stocks**: depots, ports and airfields hold finite stock of each, refilled from the nation's materiel (11.1) and sent forward along roads with the existing per-edge capacity (section 7) | (b) | Makes "hit the fuel depot" and "the pass is the supply line" real without a separate cargo game. Trucks and convoys (7.1) can carry extra stock forward. |
| Finite special stores (for example precision munitions, interceptor missiles for SAMs, sonobuoys) per base | (b) | Only for a few high-value stores where running out is a story: SAM batteries with reloads, airfields with precision munitions. Everything else is just Ammo %. |
| Automatic withdrawal thresholds (return to base at low fuel or ammo) | (a) | A standing order on the army card: "Fall back when fuel or ammo below 25%". Fits standing orders and Away mode. |
| Individual magazines per mount, cargo manifests, replenishment at sea ships | (c) | Spreadsheet play; replace with "ships refill in a friendly port or next to a supply ship unit". |

### Per-component damage

| Idea | Sort | Reason |
|---|---|---|
| **Disabled systems**: a hit can disable one system for hours (Sensors, Weapons, Mobility, Comms), shown as a red icon on the counter; repairs need Parts and time, faster in a city | (b) | Gives stories ("the destroyer is afloat but blind") with four systems, not dozens. Fits the battle report (19): "radar knocked out". |
| Ammunition explosions on big ships and depots | (b) | A rare critical result for ships and depots only; makes depot placement matter. |
| Fire and flooding over time, crew damage control | (c) | Too granular for formation-level units. |

### Doctrine, rules of engagement and missions

| Idea | Sort | Reason |
|---|---|---|
| Hold fire / Return fire / Free fire | (a) | Already in 9.1. |
| Doctrine thresholds per army (withdraw at damage, fuel, ammo) | (a) | Same standing orders as above; one panel. |
| Missions for aircraft (patrol, strike, escort, recon, transport) | (a) | Already listed in 9.3; CMO's lesson is that assigning a mission to an area and letting the AI fly it suits real time and Away mode. |
| Shots per target, weapon release authority per contact type | (c) | Too fine for formation-level combat. |

### Things that do not fit at all

| Idea | Sort | Reason |
|---|---|---|
| Real-world platform database with real model names | (c) | Our rule is generic role names; also licensing. |
| Multiplayer (CMO v1.10) | (c) | Frontline USA is single player. |
| Lua scripting, scenario editor for end users | (c) | Sandbox tuning mode (decided) covers the need; an editor is a later idea at most. |
| Scenario win/loss scoring | (c) | No forced ending. |
| Multiplicative hit-chance modifiers (v2.4.5) | (a) | Already how 9.1 combines modifiers; worth keeping so poor units still matter. |

## 3. Top 5 recommendations

1. **Equipment modules (1-2 slots per ground/sea unit) and aircraft loadout presets.** The thing Justin likes, sized for a phone.
2. **Fuel, Ammo and Parts per unit plus finite depot stocks.** The logistics layer he asked for, built on chunk 2.3.
3. **Comms reach: contacts only reach the nation through links (HQ, relay, AWACS, satellite), with jamming.** CMO's newest idea in one rule; makes information a target.
4. **Emission posture per army (Silent, Normal, Active).** Simple switch, strong deterrence and fog play.
5. **Disabled systems (Sensors, Weapons, Mobility, Comms) instead of only strength loss.** Better battle stories, gives Parts a use.

AI note: all five must be usable by the AI from its own fog-limited picture (it picks loadouts by known enemy mix, keeps depots stocked, goes Silent before an attack, protects its relays). Difficulty changes how well it does this, never what it gets.

## 4. Proposed additions to DESIGN-V2.md

Not applied in this PR; for Justin to approve.

1. **New section 8.0 "Equipment and loadouts":** ground and sea units have 1 or 2 module slots (about 12 modules: recon mast, jammer, anti-drone kit, extra armour, mine plough, bridging kit, medic team, radio relay, decoy emitter, sonar array, point defence, extra fuel tanks). Fitting a module takes hours at a city with the right structure, costs money and materiel, and adds upkeep. Aircraft have 3 or 4 loadout presets (Air-to-air, Strike, Anti-ship, Recon pod, Long range), switched at an airfield that holds the stores, with a rearm time. Drones have one payload slot (camera, jammer, strike). No per-pylon editing.
2. **Section 6.2, add "Emission posture":** each army is Silent, Normal or Active. Silent turns radars and active sonar off and lowers signature; Active gives full radar range and makes the army visible to passive receivers at about twice its radar range.
3. **New section 6.5 "Communications":** a unit's contacts reach the national picture only through a link: in range of an HQ, city, radio relay, AWACS or (tier 5) satellite. Link tiers: satellite or AWACS instant, relay a few game minutes, cut off delivers only when the unit reconnects. Jammers cut links inside their radius. Shooters may use relayed contacts at Classified quality or better.
4. **Section 7, replace the single supply value with three stocks per unit, Fuel, Ammo and Parts** (percent). Fuel burns with movement, Ammo with firing (rate by unit type), Parts with hours moved and damage taken. Out of Ammo: attack falls to 25%. Out of Parts: readiness drops and strength erodes slowly. Depots, ports and airfields hold finite stocks of each, refilled from national materiel and moved forward along the edge capacities already in section 7. A few special stores are tracked by count (SAM reloads, precision munitions, sonobuoys).
5. **Section 9.1, add "Disabled systems":** a damaging hit has a chance to disable one of Sensors, Weapons, Mobility or Comms for a few game hours; repair uses Parts and is faster in a friendly city. Ships and depots can suffer a rare magazine explosion.
6. **Section 16.4, add standing doctrine per army:** fall back when Fuel, Ammo or strength drops below a chosen threshold (default 25%).
7. **Roadmap (section 21):** add chunks "Logistics stocks (fuel, ammo, parts, depot stocks)" after 2.3, "Comms reach and jamming" after 2.2, "Equipment modules and loadouts" in Phase 3, "Disabled systems" with 3.1. Save version bumps with a MIGRATE step that splits the old supply value into Ammo and Parts at the same level.
