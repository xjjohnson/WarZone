# Sensors, detection and counters (design, 2026-12-02)

Status: **decided 2026-12-02 (Justin answered the five questions, see section 12) and being built chunk by chunk.** Section 12 lists what changed from the first draft; where it conflicts with earlier sections, section 12 wins. It extends DESIGN-V2 sections 6.1 to 6.5, 8.0 and 8.2. Everything marked *Built* was checked against the code on `main` (commit 43efec0). Numbers are Claude's defaults, easy to change before build.

Justin's asks (2026-12-02): tap a visible enemy to see details and where it is headed; different sensors reveal different things (a basic radar says "something is there", an upgraded one says what); ground radar stations, a few aircraft radars, and a radar you can drive around; the AWACS should see aircraft and people; every unit should have a counter. He also could not fit equipment on a unit (a bug, handled in the bugs thread).

## 1. In plain words

A sensor answers three questions in order: *is something there?* (a blip), *what kind of thing?* (armour, infantry, aircraft, ship), *exactly what, how strong, and where is it going?* Today every sensor answers them the same way: the nearer the target, the more you learn (inside half the range you get the exact type, to 80 percent the category, beyond that a blip). That is why a radar and a pair of binoculars feel identical. The plan is to make each sensor family good at different questions:

- **Radar** is great at *is something there*, from far away, and bad at *what is it*. Better radar (higher level, research, antenna) mostly adds *category*, and only at short range does it identify aircraft.
- **Eyes, recon units and drones** have short reach but give the full answer: exact type, strength and heading.
- **AWACS and surveillance aircraft** are radars on the sky: long reach, and they see over ridges, but they are loud and fragile.
- **Listening gear (EW team, AWACS receiver)** finds anything that transmits, and tells you the category.
- **Spies and locals** give the detail radar cannot, but only where they are.

Then every sensor has a counter (jam it, hide from it, fool it, or kill it), so detection is a contest, not a free wallhack.

## 2. What exists now, and what is missing

**Built and working** (`sense.ts`, `vision.ts`, `comms.ts`, `awareness.ts`, `modules.ts`, `fieldworks.ts`):
- Three identification levels with one range rule for all sensors (50 percent of range Identified, 80 percent Classified, else Detected).
- Held-place eyes by tier (25/15/6/8/12 km) and Radar post levels 1 to 3 (40/60/80 km air, ground and sea at 35 percent). Field-work observation posts, radar sites and relays. Research raises radar and sight.
- Unit sight, Recon mast (+50 percent), Long-range antenna (+30 percent), Recon pod loadout (double sight), Sonar array (subs at double range), emission posture Silent/Normal/Active, ridge masks and canyon concealment, standing-still signature 0.6.
- Passive hearing by EW team and AWACS (radars, Active jammers, Decoy emitter), jamming that cuts links, comms delay, Disabled Sensors (blind to 1.5 km).
- Stealth for special forces and submarines (found only by a close detector), decoy columns (exposed by a recon unit inside 35 percent of range), home awareness and local intel, spies with Cover and Counterintel.

**Missing or wrong (found in the code):**
1. **AWACS sees only aircraft.** `AIR_RADAR` includes it, so `sense()` skips every ground and sea target. Justin's "aircraft and people" is not met. Same rule makes SAM and ground radar blind to the ground (correct for them).
2. **No tap on an enemy contact.** `playTap` and `unitTap` test only your own units. A contact is drawn but cannot be selected, so there is no detail card.
3. **Contacts carry no heading or destination.** A `Contact` is last position, time, level, category, kind, owner. Nothing says where it is going or how fast.
4. **Every sensor answers the same.** One 50/80 percent rule for radar, eyes and sonar alike. A "better radar" only means more range, never more information.
5. **No mobile radar.** `GROUND_RADAR` has speed 0. The Long-range antenna text says "a mobile radar" but no such unit exists. Design D06 gave the ground radar speed 10, D07 early warning radar is fixed.
6. **Only one aircraft sensor (AWACS).** No surveillance aircraft, recon aircraft or drone yet (roster F11, F13).
7. **Jamming only cuts links.** Design D08 promised "halves enemy sensors in radius"; the code does not touch sensor range.
8. **No radar horizon.** Ridge masks exist for ground sites, but a cruise missile skimming at 100 m is seen exactly as far as a jet at 10 km.
9. **Nothing hunts radars.** A loud radar is heard by EW, but no unit can act on it (no anti-radar strike).
10. **Combat has one attack number per kind** (`ATK`, `DEF` in `combat.ts`). The Soft/Hard/Air/Naval matrix in DESIGN-V2 section 8 and the aircraft loadout attacks (`LOADOUTS.atk`) are not used in fights yet, so "tank beats infantry, infantry with anti-tank beats tank" does not exist. Only SAM versus aircraft, Anti-drone and Point defence versus missiles, and Sonar/ships versus submarines are real counters today.
11. **Equipment card is hard to use on a phone** (screenshot, 2026-12-02): the buttons fill the card, the status table scrolls out of sight, and a Fit button that is off because the unit is not within 3 km of a city looks almost like an enabled one. Handled by the "Fix selection, merge and equipment bugs" thread; this doc only asks that the card say, first line, why Fit is unavailable.

## 3. Sensor model: families and what each reveals

Keep the three levels (Detected, Classified, Identified) and add a fourth reading that is not a level, **Track** (speed and heading, from two or more sightings). Detail is gated like this:

| Detail | Needs |
|---|---|
| A blip with age | Detected |
| Category (armour, infantry, air, ship...) and size band | Classified |
| Exact type, owner, strength estimate (error band shrinks with quality) | Identified |
| Heading, speed, "probably heading to X" | A Track: 2 or more sightings 30 s to 10 min apart, any level. Destination is only named at Identified and only if the heading lines up with a place or a road junction within reach |
| Fuel, ammo, fitted modules, orders | Spies (Observe) or capture only. Never from radar |

Each sensor family gets its own **resolution**: the share of its range inside which it reaches each level.

| Family | Detected | Classified | Identified | Sees | Notes |
|---|---|---|---|---|---|
| Eyes (unit sight, held-place bubble) | 100 % | 80 % | 50 % | ground, air at half | today's rule, kept |
| Recon vehicle, sensor team, scout, **recon drone** | 100 % | 90 % | 70 % | ground | the way to confirm what a blip is |
| **Radar level 1** (40 km) | 100 % | 25 % | none | air; ground and sea movers at 35 % | "something is there", plus a Track |
| **Radar level 2** (60 km) | 100 % | 50 % | none | same | adds category |
| **Radar level 3** (80 km) | 100 % | 60 % | 25 % (air only) | same | Phased-array tech |
| Airborne radar (AWACS, surveillance aircraft) | 100 % | 40 % | 15 % (air only) | see section 4 | sees over ridges |
| Passive hearing (EW team, AWACS receiver) | n/a | 100 % of the emitter's reach | none | emitters only | already built, keep |
| Sonar (ships, sub, coastal) | 100 % | 50 % | 20 % | submarines and ships | Sonar array doubles |
| Spy (Observe), locals | n/a | n/a | at the place | everything there | already built |

Why: a radar tells you something moved; to find out it is armour or a decoy you must send eyes. A bigger radar sees farther and sorts better, but never replaces a scout. Radars never reach Identified on ground units, so a **decoy column cannot be exposed by radar**, only by recon, a drone or a spy (matches 6.4).

Radar upgrades, in order, all raise the same two numbers (range and the Classified share): post level 1 to 3, Phased-array and Over-the-horizon research, Long-range antenna module. Each also makes the radar louder (heard from farther), as already decided.

**Contact track.** The `Contact` gains `vx`, `vy` (m per tick, from the last two sightings) and `n` (sightings). The sim only stores what a sensor saw; the heading arrow and the "heading to" text are derived in the player's snapshot. The AI uses the same track (it never reads ground truth).

## 4. Sensor tier table: what to build

| Sensor | Where it lives | Reach | Sees | Best at | Weak at | Cost / upkeep | Counters |
|---|---|---|---|---|---|---|---|
| Eyes | every unit, held place | 2 to 12 km, 6 to 25 km place | ground, air at half | Identified | short, blocked by ridges | free | camouflage, standing still, night (later), ridge masks, canyons |
| Observation post | field work (built) | 8 km | ground | cheap eyes on a pass | fragile | $6M | any hostile ground unit nearby wrecks it |
| Radar post L1 to L3 | place structure (built) | 40 / 60 / 80 km air | air; ground 35 % | early warning | no identification of ground | existing | jam, anti-radar strike, ridge, low flying, destroy the place |
| Radar site | field work (built) | 40 km | same as L1 | forward radar | fragile, loud | $20M | same |
| **Mobile radar** (new, replaces fixed Ground radar unit) | unit, truck-mounted | 50 km air, 20 km ground at full deploy | air; ground movers | follow the front | needs 15 min to set up, blind while packed or moving | $10M, upkeep like a recon unit | jam, anti-radar strike, EW finds it, hit it while it packs |
| Early warning radar | fixed site, capital or Core city only (later, tier 4) | 150 km air | air, missiles | warning of strikes | loud, fixed, big target | $40M | same, plus decoy emitters near it |
| **AWACS** (built, extend) | aircraft, 1 or 2 per nation | 300 km air; **ground movers to 60 km** | aircraft at all ranges; moving ground units including foot patrols (Detected/Classified); not units standing still | big picture, link at once | stationary targets, ships at 20 % | existing | fighters, long-range SAM, jammers, EW finds it at 600 km on Active |
| **Surveillance aircraft** (new, roster F11 made useful) | aircraft | 120 km ground and sea | ground and sea movers, Classified at 40 % | find a column on the road | air targets, loud | $30M | fighters, SAM, jamming |
| **Recon drone** (roster F13) | aircraft, cheap | 25 km, low | ground, Identified at 70 % | confirm what a blip is | shot down by any air defence, short fuel | $1.5M | anti-drone kit, SAM, MANPADS, jamming |
| Scout helicopter | aircraft | 12 km | ground | fast confirm | low, vulnerable | roster F01 | MANPADS, SAM |
| Sensor team (built) | unit | 8 km (stealth finder) | stealth units | finding special forces | slow, soft | built | any attack |
| EW team (built) | unit | hears 40 to 80 km | emitters | finding radars and jammers | silent units | built | stay Silent, kill it |
| Sonar, coastal radar | ships, port structure | 6 to 15 km sonar | ships, subs | the sea | land | built partly | quiet running, deep water |
| Satellite (tier 5, later) | research | a region every 8 h | everything, Classified | big surprises | stale | later | camouflage, decoys, one pass per 8 h |

**The mobile radar, in detail (Justin's "one you can drive around").** Three states: Packed (moves at 40 km/h, sees only by eyes), Deploying (15 game minutes, stationary), Deployed (radar on, stationary, loud). Packing takes 10 minutes. It takes the Long-range antenna module (built) and one more slot for a Jammer or Radio relay. It cannot be put on a ship. Recommendation: **change the existing Ground radar unit (kind 14) into this** and let the fixed version be the Radar post structure and the Early warning radar later. Saves stay valid (same kind index, speed becomes 40).

**AWACS ground mode, in detail.** An AWACS flying sees all aircraft in its range as today (Detected beyond 40 percent, Classified inside). It now also sees *movers* on the ground and sea within 20 percent of range (60 km at 300): any ground unit with a route or order, foot patrols included, gets a Detected blip, Classified under 8 percent (24 km). A unit that has stood still for 10 game minutes drops out of its picture (and a dug-in one for good), the same as real moving-target radar. This is how "it should see aircraft and people" is met without making it a wallhack. Stealth units still never show. Two AWACS cover more but each is a prized target (they already need an escort in the design).

**Radar horizon (cheap, deterministic).** A radar sees a target only if the target stands above the horizon: roughly 4.1 km times (square root of sensor height in metres plus square root of target height in metres). A ground radar on a hill sees farther; an AWACS at 9 km sees a 100 m cruise missile out to about 160 km, a ground radar at 10 m sees it at 45 km. This gives low-flying helicopters and missiles a real counter to radar and makes AWACS worth owning. Aircraft and helicopters need an altitude above ground; the sim has `alt` and node elevation already.

## 5. Enemy detail card (tap any visible contact)

Tapping a contact on the map (hit radius the same as your units, nearest wins, your own unit wins ties) opens a card in the same place as the unit card. Everything on it is what *your* sensors learned; nothing is ground truth.

Top line: the identity at your level: *Unknown blip*, *Armour (category)*, or the exact name with its owner colour. Under it:

| Row | Shows | Needs |
|---|---|---|
| Last seen | "now" or "12 min ago", and a ghost marker | any |
| Seen by | the sensors that hold it ("Radar post at Edmond", "your recon vehicle", "locals"), so players learn what each sensor does | any |
| Quality | Detected / Classified / Identified with a plain "why" ("beyond half your radar's reach: a category only") | any |
| Position | where, to 100 m (eyes), 2 km (radar blip, locals) | any |
| Heading and speed | arrow on the map and "moving north-east at 62 km/h", or "not moving" | a Track |
| Likely destination | "heading to Norman, arrives in about 40 min" (nearest place on its road or line) with an uncertainty note | Track and Identified |
| Strength | a band, for example "about 60 to 90 %", narrowing with quality | Identified |
| Group | "part of a column of 3 within 3 km" | Classified |
| Emitting | "radar on", "jamming" | heard by a receiver |
| Counter hint | one line: "Armour: fears air strikes and anti-tank teams. Your nearest: Fighter at X, 85 km" | Classified |

Buttons: **Track** (put a marker line on the map and warn me if it enters my states), **Send recon** (orders your nearest free recon unit, drone or scout to go confirm it), **Strike** (shown only when you hold a unit that can reach it), **Close**. Estimated destination and arrival time show as a dotted line, drawn the same way as your own march guide (4B.5), in the enemy colour and dashed because it is a guess.

Where a contact is an old ghost the card says how far it could have travelled since (a circle that grows at its likely speed), which is the honest version of "where is it headed".

## 6. Counters

### 6.1 Counters to sensors (how you hide or blind them)

| Sensor or ability | Counter | Status |
|---|---|---|
| Eyes | stand still (0.6), canyons (0.4), Silent posture (0.7), Reserve readiness signature, ridge masks | Built |
| Radar | Silent posture, ridge and **radar horizon** (low flyers), **jamming that shrinks radar range** (below), anti-radar strike, destroy the site | horizon, jam and strike are gaps |
| Radio links | Jammer module, EW team, Silent, relays and HQ chains | Built |
| Passive hearing | stay Silent; keep radars off until needed; Decoy emitter to draw attention | Built |
| Decoy column | recon within 35 % of range, drone, spy | Built (add drone, spy) |
| Stealth (special forces, submarines) | Sensor team, recon vehicle, warships, **drones and sonar buoys later** | Built |
| Spies | Counterintel (Intelligence agency, signals intel) | Built |
| Satellites (tier 5) | one pass in 8 h: move at the wrong time, decoys | Later |
| Local intel | reputation: grey states hide you | Built |

**New: radar jamming ("burn-through").** An Active EW team or Jammer module inside an enemy radar's range cuts that radar's range by half while the radar is inside the jam radius. The radar's owner sees "jammed" on its card. The jammer is heard from 2x its radius, as today. Not added: any damage to sensors; jamming only blinds.

**New: anti-radar strike.** An aircraft loadout (Fighter or Bomber "Anti-radar") and a drone payload that attack an *emitting* radar or jammer that an own receiver (EW team, AWACS) has heard. Needs the target to be Active or Normal; a Silent radar cannot be hit this way. Counter to the counter: turn the radar off when jets approach, place decoy emitters, SAM cover.

### 6.2 Counters to units (the matrix)

Rows are what you may field against you; columns the answer. *Built* = actually in the simulation today, *Partial* = exists but thin, *Gap* = no real counter. "Roster" = a unit in the planned 58 that does not exist in code yet (the sim has 22 kinds).

| Threat | Countered by | Status | Gap or fix |
|---|---|---|---|
| Infantry (foot patrol) | armour, artillery, any armed unit; anything at 500 m finds it | Built (wave 1) | single attack number means no "infantry strong in towns, weak vs artillery". Fix with the class matrix (section 7) |
| Armoured column | air strike, tank destroyers, anti-tank teams, artillery | Built (wave 1 and air war: AT team x6 vs Hard, bombers on Strike, howitzer, `arms.test.ts`, `airwar.test.ts`) | no anti-tank, no air-to-ground damage in the sim. Needs S/H/A/N matrix, AT teams and tank destroyers (roster A04, A05) |
| Truck column, supply | air interdiction, raids, blown bridges, engineers capturing it | Partial | roads and bridges can be blown; no strike on a convoy by aircraft yet |
| Artillery (roster) | counter-battery radar, air strike, fast raid | Partial (howitzer and mortar exist, strike and raid work; counter-battery radar still to do) | add a counter-battery radar (a mobile radar mode that locates shooters) when artillery lands |
| Recon vehicle, scout | fighters, any armour, MANPADS | Partial | same matrix issue |
| Decoy column | recon within 35 %, drone, spy | Built | add drone and spy |
| Special forces (stealth) | Sensor team 8 km, recon 3 km, bump at 500 m | Built | |
| Engineers (field works) | hostile ground unit within 1.5 km wrecks the work and captures the team | Built | |
| HQ, radio relay, EW team | jam, kill, capture; cuts links | Built | HQ chain is a good target; fine |
| Transport helicopter | fighters, SAM, MANPADS (roster D01) | Built (helicopters take 1.5x from every anti-air source) | SAM built, MANPADS and fighters-vs-helicopter not |
| Fighter jet | SAM, other fighters | Built (loadout attacks used by the air war) | no air-to-air in the sim (`LOADOUTS.atk` unused) |
| Bomber | SAM, fighters, fighter screens | Built | same |
| Cruise missile | SAM (a sweep or two kills it), Anti-drone kit (blast -50 %), Point defence (-60 %), fighters, anti-missile battery (roster D05) | Built (partial) | fighter intercept missing |
| Drone (roster) | Anti-drone kit, SAM, MANPADS, jamming | Gap | no drone unit yet; jammer module should cut a drone's control link |
| SAM battery | stand-off strike, anti-radar strike, EW then bomb, saturate with decoys | **Gap** | SAMs are unanswerable except by ground troops. Add the anti-radar strike (6.1) and let decoy emitters draw fire |
| Ground radar, radar post | same as SAM; capture or destroy the place | **Gap** | same fix |
| AWACS | fighters, long-range SAM, jam, EW hears it at 600 km on Active | Partial | fighter intercept missing; keep the escort rule from the design |
| Submarine | patrol boat and destroyer 10 km, Sonar array doubles reach | Built | add anti-submarine helicopter and patrol aircraft (roster) |
| Destroyer, patrol boat | ships, bombers (Anti-ship loadout), coastal missiles (roster M01), subs | Partial | bomber anti-ship attack unused |
| Surface fleet vs a port | coastal missiles, mines (roster N09), air | **Gap** | no mines in the sim at all, although Mine plough exists |
| Mines | Mine plough (breaches), engineers (clear) | **Gap** | the plough has nothing to breach. Either add a minefield field work or rename the module effect |
| Entrenched defenders | artillery, bombers, flanking, siege | Partial | entrench and flank exist; no artillery |
| Bridges | engineers, Bridging kit | Built | |
| High mountain passes | foot troops cross when armour cannot; engineers clear | Built | |
| Nuclear missile (roster, tier 5) | anti-missile battery, diplomacy, second strike | Later | design 14 |
| Spy | Counterintel, Cover | Built | |
| Bluff, parade, decoys | recon, spy, bluff exposed | Built | |
| Jamming | frequency hopping tech, relays, move out of radius, kill the jammer (it is heard) | Partial | add a research step "Hardened links" (halves link jam radius) |
| Economy raid (blockade, strikes on depots) | air defence, escorts, repair | Partial | market and depots exist, blockade does not |

**Brainstorm ideas to consider (not decided):**
- **Counter-battery radar** and **sound ranging**: reveal where artillery fired from. Only once artillery exists.
- **Night and weather** as a modifier: optical sensors at 50 percent at night, radar unaffected, thermal imaging a tech that fixes it. Cheap and gives a reason to attack at night.
- **Camouflage nets** as a module: signature -20 percent while standing still, upkeep small.
- **Sonar buoys / coastal sonar** to find submarines on a coast.
- **Anti-drone gun** vehicle for convoys; drone swarms as a cheap saturation threat.
- **Air defence escort rule**: a SAM or MANPADS unit in the same group covers a column against aircraft.
- **Signals intelligence building** (structure): hears emitters across a state, a great counter-spy tool and a tool for the deterrence game ("we hear you moving").

## 7. Combat counters: the class matrix (the biggest gap)

Section 9 already says attacks are Soft/Hard/Air/Naval. The sim uses one number. To give every unit a counter, build the class matrix next:

- Four target classes: **Soft** (infantry, trucks, buildings, engineers, radars), **Hard** (armour, vehicles), **Air**, **Naval**.
- Each kind has four attack values (the roster table) and a class. Damage = attack against the target's class. Examples that must hold in tests: tanks beat infantry in the open but anti-tank teams beat tanks; fighters beat bombers and helicopters; SAM beats everything that flies (its range and radar window apply); bombers beat soft and hard ground units but cannot touch ships if Strike loadout; Anti-ship loadout reverses that.
- Loadouts then matter: the Fighter's Air-to-air preset is strong against aircraft, weak on the ground; Strike the opposite.
- Acceptance test: for every pair in the matrix of section 6.2 marked Built or Partial, a unit test shows the counter wins at equal cost.

Risk: this touches the combat kernel and every balance number. Keep it as its own chunk (S4 below) after the sensors, and run the long soak test.

## 8. Options and recommendations

**Option A, minimal:** AWACS sees ground movers, tap a contact for a card, add a mobile radar. No resolution table, no tracks. Cheapest; but a better radar still only means more range.

**Option B (recommended):** A plus resolution by sensor family, Track (heading and destination guess), radar jamming and horizon, anti-radar strike, surveillance aircraft and drone. Gives Justin the "different sensors reveal different things" feel and keeps the sim cheap (one extra pass over the same contact list).

**Option C, everything:** B plus night and weather, satellites, counter-battery, signals intelligence building. Better after artillery and the full roster exist.

**Recommendation: B**, then pick items from the brainstorm list one at a time. The class matrix (section 7) should be done regardless of A, B or C, because without it "every unit has a counter" is not true.

**Decisions I need from Justin** (each has a default, so build can start without answers):
1. Should the AWACS see foot patrols that are walking? (default yes, movers only)
2. Is the fixed Ground radar unit replaced by the mobile radar? (default yes, fixed radars are the Radar post and the Early warning site)
3. Should radar never identify ground units, so decoys need a scout to expose? (default yes)
4. Is anti-radar strike wanted, given it makes a Silent radar the only safe radar? (default yes)
5. Do you want night and weather soon? (default later)

## 9. Build plan (thread-sized chunks, in order)

| Chunk | What | Acceptance |
|---|---|---|
| S1 Contact track and detail card | `Contact.vx, vy, n`; snapshot heading, speed and destination guess; tap hit test for contacts; the card of section 5 with Track, Send recon, Close; ghost growth circle | Tapping an enemy blip shows seen-by, quality with why, and a heading arrow after two sightings; AI uses the same track; works at 390 px; save safe default (no version bump needed if the track is rebuilt, else a bump with `MIGRATE`) |
| S2 Sensor resolution and AWACS ground mode | per-family level shares (section 3), radar never Identifies ground, AWACS movers rule, snapshot "seen by" | A radar L1 gives blips only; L2 categories; a decoy column is not exposed by radar; an AWACS flying over a road sees a moving foot patrol and loses it after 10 still minutes; tests per row of the table |
| S3 Mobile radar | kind 14 becomes the mobile radar with Packed, Deploying, Deployed states; deploy and pack buttons; map shows its reach only when deployed | A radar truck sees nothing from afar until deployed; packs and moves; Long-range antenna still works |
| S4 Class matrix | S/H/A/N attacks in `combat.ts`, loadouts used, tests for the pairs in 6.2 | Counter tests pass; `npm test` soak green; balance note in the PR |
| S5 Radar horizon, jamming burn-through, anti-radar strike | rules of sections 4 and 6.1; Anti-radar loadout; heard-radar target list on the Intel card | A cruise missile at 100 m is seen later than a jet; a jammer visibly shrinks a radar's reach; Silent radars cannot be struck |
| S6 Surveillance aircraft and recon drone | two units, with the roster; AI uses them to confirm contacts | Drone confirms a blip's type; Anti-drone kit and SAM kill it |
| S7 AI use | AI picks sensors by its own fog-limited picture, sends scouts at unconfirmed blips, uses jammers and strikes | AI never reads ground truth (test); no regression in soak |

Coordination: the vehicle and building reference list thread should list the Mobile radar, Surveillance aircraft, Recon drone and an Anti-radar loadout as planned entries and keep Ground radar as the mobile radar.

## 10. Exact updates to the existing docs

**DESIGN-V2.md**
- Section 6.1: add after the identification levels bullet: "Resolution is per sensor family (radar never identifies ground units; recon, drones and spies do) and a Track of two or more sightings gives heading and a destination guess. See `docs/SENSORS-AND-COUNTERS.md` section 3."
- Section 6.2: replace the line "AWACS sees 400 km but must be defended." with "AWACS sees aircraft out to its full range and moving ground and sea units out to a fifth of it, never units standing still; it must be defended." Add a bullet "**Mobile radar** (proposed 2026-12-02): a truck radar that must deploy for 15 min, replaces the fixed Ground radar unit."
- Section 8.2 table D06: change speed to 40 and the note to "mobile; must deploy; emits, can be located".
- Section 8.0: add the Anti-radar loadouts (Fighter, Bomber) and the Drone payloads (camera, jammer, strike, anti-radar).
- Section 21: add a **Chunk 2.5 Sensors and counters** with S1 to S7 above and their acceptance criteria.
- Section 23: add open questions 46 to 50 (the five decisions of section 8 here).

**CLAUDE.md** (V2 direction list): add one bullet: "Sensors and counters (design 2026-12-02, proposed, `docs/SENSORS-AND-COUNTERS.md`): sensors differ by what they reveal (radar blips and categories, eyes and drones identify), contacts get a Track and a tap-for-details card, AWACS also sees moving ground units, a mobile radar replaces the fixed ground radar unit, jamming shrinks radar range, anti-radar strike and radar horizon, and the S/H/A/N class matrix is the main missing counter system. Not built yet."

## 11. Tests to write with the build

- AWACS sees a moving foot patrol 50 km away as Detected, not one standing still, not special forces.
- Radar L1 never reaches Classified beyond 25 percent of range; L3 identifies an aircraft at 25 percent and never a ground unit.
- Decoy column stays "armour" to radar at any range; a recon vehicle inside 35 percent exposes it.
- Radar horizon: a cruise missile at 100 m AGL is not seen at 100 km by a ground radar, is by an AWACS.
- Jammer inside a radar's range halves its reach; leaving the radius restores it.
- Track: two sightings give heading within 10 degrees; destination named only when it lines up with a place; AI snapshot never contains ground truth.
- Silent radar cannot be targeted by anti-radar strike; Normal can.

## 12. Justin's answers (2026-12-02) and what they change

1. **AWACS** sees aircraft, ships and the heavier ground units (trucks, armour, SAM and radar sites when moving; group size 3 or more in the awareness table), and not foot patrols, special forces, recon teams or other people. Those are left to vehicles and other platforms. Replaces the foot-patrol rule in sections 2, 4 and 11.
2. **Both radars stay.** The fixed Ground radar (kind 14) stays as it is, and the **Mobile radar is a new unit** alongside it, not a replacement.
3. **Radar can identify ground units at close range.** Detail comes in at about 30 percent of the detection range. Upgrades grow both the detection range and the identification range. Justin's example numbers: detect out to 100, identify at about 30, range upgradable to 250 or 500 (the numbers are examples). Built as: Identified share of range 20 / 30 / 40 percent for radar levels 1 / 2 / 3 (30 at the base), Classified share 50 / 60 / 70 percent; research and antenna raise range, so identification grows with it; two new upgrade steps push radar posts past 80 km toward 250 km (later 500 for airborne). A decoy column shows as the thing it copies even to a radar that identifies it; only recon, a drone or a spy exposes it. This replaces "radar never identifies ground units" in sections 3 and 8.
4. **Anti-radar strike: yes, and it has counters.** The radar's answers: switch it off (Silent) when jets approach, a Decoy emitter beside it draws the strike, SAM and point-defence cover shoots the weapon down, the Mobile radar can pack up and move (shoot and scoot), and a hardened radar site (bunker structure) takes half damage.
5. **Night and weather:** later.

Vehicle answers that touch this doc: ships may strike land in range; the vehicle chart is being reviewed by Justin.


## 13. Build status

- **S1 (built)**: contact tracks, tap-for-details card. **S2 (built)**: resolution shares per sensor family, AWACS rules.
- **S3 (built, 2026-12-02)**: Mobile radar is kind 27 beside the fixed Ground radar. Deployed state comes from standing still (`still` ticks): 15 game minutes (`DEPLOY_TICKS` 150) before the radar is on; any move order packs it at once (simpler than the 10 minute pack in section 6; a timed pack can follow). Packed or deploying it sees only by eye (5 km) and radiates nothing. Deployed: 50 km for aircraft, 40 percent of that (20 km) on the ground. Unlocked by Air defence research, builds at a Motor pool level 2, takes the Long-range antenna slot. Unit card says Setting up or Deployed.
- **S4 (checked 2026-12-02)**: most of the class matrix already landed with the air war and wave 1 (`airwar.ts` Soft/Hard/Air/Naval loadout attacks, `arms.ts` VS table, short-range AA, indirect fire), so the table in 6.2 above was out of date and is corrected. What is still a real gap: anti-radar strike and SAM answers (S5), drones (S6), counter-battery radar, mines.
- **S5 (built, 2026-12-02, without the horizon and range-level parts)**: Fighter loadout **Anti-radar** (`airwar.ts` `antiRadar`): homes on the nearest enemy radar or decoy emitter that is radiating within 40 km. Counters: Silent or packed radar cannot be hit, a decoy emitter draws the strike, a SAM battery within 15 km halves the damage, Point defence cuts it to 40 percent (`antiradar.test.ts`). **Jamming** an enemy radar: an Active EW team or jammer module within its radius halves the radar's range (`radarJammed` in `comms.ts`); closer targets burn through. The radar horizon already exists (ridge masks, section 6.3). Still to do: radar range levels beyond 80 km toward 250 km (research), hardened radar site.
- **S6 (built, 2026-12-02)**: **Recon drone** (kind 28, sight 12 km, recon-grade identification, exposes decoys up close, unlocked by Heavy lift research, air base 1) and **Surveillance aircraft** (kind 29, airborne radar 120 km: aircraft at full range, moving heavy ground units and ships at a fifth, never identifies them; unlocked with Airborne early warning, air base 2). A drone's control link jamming is not done yet.
- **S7 (built)**: the AI parks one Mobile radar at a place with a motor pool level 2 once it has researched Air defence (a standing unit deploys by itself). Recon drone and AI scouting with drones are not done.
- **S8 (built, 2026-12-02)**: research for range and identify range (Justin: upgrade out to 250 or 500). New techs after Over-the-horizon radar: Wide-area surveillance radar (radar range x1.5) and Strategic early warning (x1.4), so a ground radar or level 3 radar post passes 250 km with all four radar techs; airborne radars stop at 500 km (`AIRBORNE_CAP_M`). Signal processing and Target recognition (`resolve` x1.15 and x1.2) push the Classified and Identified shares of a radar's range outward, capped at 90 and 60 percent (`RES_CAP`). Tests in `radarupgrades.test.ts`.
