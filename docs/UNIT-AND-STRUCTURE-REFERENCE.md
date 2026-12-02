# Vehicle and building reference

Source: packages/sim/src (nav.ts, combat.ts, production.ts, economy.ts, modules.ts, sense.ts, research.ts) at main, 2026-12-02. IDs are the unit KINDS index and structure index, so other docs can point at them. No game code was changed.

How to read: Atk and Def are the flat combat numbers (no Soft/Hard classes yet). Cost is in millions (15 days of upkeep), Upkeep in millions per game day at Ready. Build hours are real hours at 1:1 speed, at level 1 of the building. Value = Atk x Def per 100M of cost, a rough fighting value. Flags: Update suggested, Redundant, No real counter, Gap.

## Biggest findings

- Air power cannot damage anything: fighters, bombers and the loadouts exist, combat ignores them.
- SAM batteries, ground radars, AWACS and all aircraft cannot be hurt by ground units. Only SAMs and cruise missiles interact with them.
- Ships fight only ships (12 km). They never shell land or ports.
- Combat does not check what a unit can see: units fight anything within 3 km (12 km at sea) even if unseen, so fog does not change who shoots.
- No artillery, anti-tank, mortar, MANPADS or AA gun, though the design has them (A05 to A09, D01, D02). Land combat is armour versus infantry on one flat number.
- Anti-air site, Strategic command, Embassy, Silo have no effect yet. Tower and bunker work only inside a last stand.
- 22 unit types are built; the design lists 58.

## Vehicles and units (22 built)

### 0. Truck column (Logistics)
- Stats: speed 70 km/h, sight 3 km, fuel range 600 km, Atk 0.2, Def 0.5, value 2.0, 1 module slot(s)
- Cost 5M, upkeep 0.3M/day, build 3 h at Motor pool 1; tech: —
- Function: Carries 300 supply points forward to units beyond depot reach; ferries foot troops and special forces (2 slots, 10 min to load).
- Strong against: Keeps a far army fed; moves infantry at 70 km/h instead of 5.
- Weak to: Any armed unit. Wears 3 parts an hour.
- Counter: Anything armed; cut the road.

### 1. Armoured column (Main combat vehicle)  [flags: Update suggested]
- Stats: speed 40 km/h, sight 4 km, fuel range 300 km, Atk 1.6, Def 1.4, value 9.7, 2 module slot(s)
- Cost 23M, upkeep 1.5M/day, build 8 h at Motor pool 1; tech: —
- Function: The hardest hitter on land. Slowed 25% on roads above 2,500 m (Rockies passes). Wears 6 parts an hour, shortest fuel range of the road units.
- Strong against: Everything on the ground, on raw numbers (no class matrix: it is simply the highest attack and defence of any land unit).
- Weak to: Cost: 23M against 5M for infantry. Fuel and parts. High passes. Cruise missile blast (45).
- Counter: Mass infantry dug in (x1.8), flanking, cutting supply, missile strikes, Extra armour module on your own. There is no dedicated anti-armour unit.
- Suggestion: Add an anti-armour unit and a Soft/Hard class table so infantry and tanks trade differently.

### 2. Foot patrol (Infantry)  [flags: Update suggested]
- Stats: speed 5 km/h, sight 2 km, fuel range unlimited km, Atk 1, Def 1, value 20.0, 1 module slot(s)
- Cost 5M, upkeep 0.3M/day, build 2 h at Barracks 1; tech: —
- Function: Holds ground, captures places, rides trucks and helicopters. Never runs out of fuel. Hardest to spot (size 1).
- Strong against: Best fighting value per dollar in the game (see value column). Cheap garrison, digs in.
- Weak to: Speed: 5 km/h at true 1:1 means a day to cross 120 km. Cruise missile blast.
- Counter: Armour, missiles, being outflanked.
- Suggestion: Check balance: infantry out-values every other fighter per dollar.

### 3. Recon vehicle (Scout)  [flags: Redundant]
- Stats: speed 80 km/h, sight 10 km, fuel range 700 km, Atk 0.4, Def 0.6, value 3.0, 1 module slot(s)
- Cost 8M, upkeep 0.5M/day, build 4 h at Motor pool 1; tech: —
- Function: Fast eyes. Finds stealth units (special forces) within 3 km. Exposes decoys when close. Recon mast module adds 50% sight.
- Strong against: Spotting ahead of an army; hunting decoys.
- Weak to: Anything armed.
- Counter: Any combat unit.
- Suggestion: Overlaps the Sensor team. Make them different: vehicle fast and mobile, team slow and long-range.

### 4. Decoy column (Deception)
- Stats: speed 40 km/h, sight 0 km, fuel range unlimited km, Atk 0, Def 0.5, value —, 0 module slot(s)
- Cost 3M, upkeep 0.2M/day, build 3 h at Motor pool 1; tech: —
- Function: Looks like an armoured column to enemy sensors until a recon unit gets within 35% of its range. Cheap bluff for deterrence.
- Strong against: Making an enemy think you are stronger (feeds deterrence).
- Weak to: Recon vehicles; any fight at all.
- Counter: Recon vehicle or Sensor team close up.

### 5. Engineer team (Support)
- Stats: speed 50 km/h, sight 2 km, fuel range 500 km, Atk 0.2, Def 0.5, value 1.7, 1 module slot(s)
- Cost 6M, upkeep 0.4M/day, build 4 h at Barracks 1; tech: —
- Function: Field works: observation post 6M, radar site 20M, relay 10M, field depot 12M, road repair 8M. Clears snow, rebuilds bridges and tunnels, captures empty places.
- Strong against: Opening blocked roads; extending sight and supply.
- Weak to: Anything armed. Works are fragile.
- Counter: Any combat unit.

### 6. Transport helicopter (Air transport)
- Stats: speed 250 km/h, sight 5 km, fuel range 500 km, Atk 0, Def 1, value —, 0 module slot(s)
- Cost 30M, upkeep 2M/day, build 10 h at Air base 1; tech: —
- Function: Lifts 2 slots (foot, special forces, engineers, sensor and EW teams, relays). Cannot lift off or land above 2,800 m.
- Strong against: Skipping blocked roads and passes.
- Weak to: A SAM sweep every 30 s removes 8 strength. Crossing a SAM ring kills it.
- Counter: SAM battery (the only thing that can hurt it; no fighter or gun can).

### 7. Fighter jet (Air (radar))  [flags: Gap, Update suggested]
- Stats: speed 900 km/h, sight 20 km, fuel range 1500 km, Atk 0, Def 1, value —, 0 module slot(s)
- Cost 60M, upkeep 4M/day, build 12 h at Air base 1; tech: —
- Function: Today: a fast radar scout (it has a radar, Silent cuts it to 5 km). Four loadouts exist (Air-to-air, Strike, Recon pod, Long range) but their attack numbers are not read by combat.
- Strong against: Sight.
- Weak to: SAM.
- Counter: SAM battery.
- Suggestion: Biggest gap: 60M for something that cannot shoot. Wire loadouts into air-to-air kills and ground strikes.

### 8. Bomber (Air strike)  [flags: Gap, Update suggested]
- Stats: speed 800 km/h, sight 8 km, fuel range 3000 km, Atk 0, Def 1, value —, 0 module slot(s)
- Cost 90M, upkeep 6M/day, build 24 h at Air base 2; tech: Strategic aviation
- Function: Three loadouts exist (Strike, Anti-ship, Long range) but nothing reads them, so a bomber cannot damage anything today.
- Strong against: Nothing yet.
- Weak to: SAM.
- Counter: SAM battery.
- Suggestion: Same fix as the Fighter jet; do them together.

### 9. SAM battery (Air defence)  [flags: No real counter, Update suggested]
- Stats: speed 0 km/h, sight 60 km, fuel range — km, Atk 0, Def 1, value —, 0 module slot(s)
- Cost 30M, upkeep 2M/day, build 10 h at Missile works 1; tech: Air defence
- Function: Takes 8 strength per 30 s from every aircraft or missile it tracks within 60 km. It must hold a fresh radar contact, so terrain masks and EW matter. Cannot move.
- Strong against: Kills cruise missiles in about 2 sweeps and any aircraft in a few minutes. Wired into the national net (no comms delay).
- Weak to: It is not in the ground fight, so ground units cannot attack it either.
- Counter: Cruise missile (blast 45), EW/jamming, capturing the place. Ground units cannot touch it.
- Suggestion: Let ground units attack SAMs and radars, so they need an escort.

### 10. Patrol boat (Small warship)
- Stats: speed 55 km/h, sight 8 km, fuel range 800 km, Atk 0.8, Def 0.7, value 2.4, 1 module slot(s)
- Cost 23M, upkeep 1.5M/day, build 16 h at Shipyard 1; tech: —
- Function: Fights ships within 12 km. Spots submarines within 10 km.
- Strong against: Finding subs cheaply.
- Weak to: Destroyer outclasses it (1.8/1.5).
- Counter: Destroyer, submarine.

### 11. Destroyer (Warship)
- Stats: speed 60 km/h, sight 15 km, fuel range 6000 km, Atk 1.8, Def 1.5, value 3.6, 2 module slot(s)
- Cost 75M, upkeep 5M/day, build 36 h at Shipyard 2; tech: Blue-water navy
- Function: Main surface fighter; has a radar; finds subs within 10 km. Point defence module cuts missile blast 60%.
- Strong against: Surface ships; subs once found.
- Weak to: Submarine attack (2.2).
- Counter: Submarine, massed patrol boats.

### 12. Submarine (Stealth warship)
- Stats: speed 35 km/h, sight 6 km, fuel range 12000 km, Atk 2.2, Def 0.8, value 2.0, 1 module slot(s)
- Cost 90M, upkeep 6M/day, build 48 h at Shipyard 3; tech: Silent service
- Function: Highest attack in the game. Hidden from normal sight and radar; found by patrol boats and destroyers within 10 km, other ships within 3 km (Sonar array doubles it).
- Strong against: Ambushing surface ships.
- Weak to: Low defence; detection range 10 km is under its 12 km fight range.
- Counter: Patrol boat or destroyer within 10 km, Sonar module.

### 13. Cruise missile (Strike)  [flags: Update suggested]
- Stats: speed 850 km/h, sight 0 km, fuel range 1500 km, Atk 0, Def 1, value —, 0 module slot(s)
- Cost 8M, upkeep 0.5M/day, build 6 h at Missile works 1; tech: Guided missiles
- Function: One shot: 45 strength and 45 morale to every non-air unit within 1.5 km, 12 integrity to a place within 2.5 km. Spawns with 10 strength.
- Strong against: Stacks of armour or infantry; SAMs and radars (the only thing that can hit them).
- Weak to: A SAM kills it in about 2 sweeps. Point defence x0.4, anti-drone x0.5.
- Counter: SAM battery, Point defence, Anti-drone kit.
- Suggestion: 8M for 45 damage over an area is the best value in the game. Raise cost or limit range (design says 500 km; code allows 1,500).

### 14. Ground radar (Sensor (air only))  [flags: No real counter, Update suggested]
- Stats: speed 0 km/h, sight 80 km, fuel range — km, Atk 0, Def 1, value —, 1 module slot(s)
- Cost 15M, upkeep 1M/day, build 8 h at Missile works 1; tech: Air defence
- Function: 80 km air-only radar, wired to the net. Loud: enemy EW hears it at 80 km (160 km on Active). Long-range antenna adds 30%.
- Strong against: Early warning for SAMs.
- Weak to: Sees no ground units.
- Counter: Cruise missile, EW listening. Ground units cannot attack it.
- Suggestion: Justin (2 Dec): keep BOTH a fixed radar and a mobile radar (truck, deploys in 15 min). Radar should see aircraft, ships and heavy ground vehicles, not people. It identifies ground units only at close range, about 30% of detection range (100 km detects, about 30 km identifies), and both detection and identify range upgrade, with the radius growing toward 250 or 500 in his example. Also make it attackable on the ground. Detail belongs to the sensors thread (PR 112).

### 15. AWACS (Air radar and relay)  [flags: No real counter]
- Stats: speed 750 km/h, sight 300 km, fuel range 6000 km, Atk 0, Def 1, value —, 1 module slot(s)
- Cost 120M, upkeep 8M/day, build 40 h at Air base 3; tech: Airborne early warning
- Function: 300 km air-only radar, links units within 250 km, passive receiver that hears enemy radars and jammers.
- Strong against: Information across a whole front.
- Weak to: SAM.
- Counter: SAM battery only.
- Suggestion: Needs a fighter that can actually shoot to be escorted or hunted. Sensors thread proposes it also sees moving ground units at a fifth of its range.

### 16. Transport aircraft (Airlift)
- Stats: speed 800 km/h, sight 8 km, fuel range 8000 km, Atk 0, Def 1, value —, 0 module slot(s)
- Cost 45M, upkeep 3M/day, build 20 h at Air base 2; tech: Heavy lift
- Function: Lifts 8 slots between airfields (foot 1, engineers 2, recon 2, trucks 3, armour 4, HQ 3).
- Strong against: Moving an armoured force across the pilot region in hours.
- Weak to: SAM.
- Counter: SAM battery.

### 17. Special forces team (Stealth infantry)
- Stats: speed 6 km/h, sight 3 km, fuel range unlimited km, Atk 1.1, Def 0.9, value 6.6, 1 module slot(s)
- Cost 15M, upkeep 1M/day, build 6 h at Barracks 2; tech: Special operations
- Function: Hidden from ordinary sight, radar and awareness. Found by a Sensor team within 8 km, a recon vehicle within 3 km, anyone within 500 m.
- Strong against: Slipping past borders and sensors; fighting like infantry.
- Weak to: Sensor team and recon.
- Counter: Sensor team, recon vehicle.
- Suggestion: Fine; the sensors thread owns this counter.

### 18. Sensor team (Spotter)  [flags: Redundant]
- Stats: speed 50 km/h, sight 8 km, fuel range 500 km, Atk 0.1, Def 0.5, value 0.6, 1 module slot(s)
- Cost 8M, upkeep 0.5M/day, build 4 h at Barracks 1; tech: —
- Function: 8 km eyes; finds stealth units within 8 km.
- Strong against: Countering special forces.
- Weak to: Anything armed.
- Counter: Any combat unit.
- Suggestion: Overlaps Recon vehicle.

### 19. HQ unit (Command link)
- Stats: speed 60 km/h, sight 3 km, fuel range 500 km, Atk 0.1, Def 0.6, value 0.4, 2 module slot(s)
- Cost 15M, upkeep 1M/day, build 6 h at Barracks 2; tech: —
- Function: Relays sightings within 60 km (3 min delay). Without a link, units hold their reports.
- Strong against: Keeping an advance connected.
- Weak to: Anything armed.
- Counter: Any combat unit; EW jamming.

### 20. Radio relay (Command link)  [flags: Redundant]
- Stats: speed 60 km/h, sight 2 km, fuel range 500 km, Atk 0, Def 0.4, value —, 0 module slot(s)
- Cost 5M, upkeep 0.3M/day, build 3 h at Motor pool 1; tech: —
- Function: Same as an HQ unit at 40 km. A Radio relay module and a relay field work do the same.
- Strong against: Cheap link.
- Weak to: Weakest defence of any unit.
- Counter: Any combat unit.
- Suggestion: Three ways to get a relay (unit, module, field work). Probably keep two.

### 21. EW team (Electronic warfare)
- Stats: speed 60 km/h, sight 4 km, fuel range 500 km, Atk 0, Def 0.5, value —, 1 module slot(s)
- Cost 12M, upkeep 0.8M/day, build 6 h at Motor pool 2; tech: Electronic warfare
- Function: Active: cuts enemy links within 25 km. Always listens: hears radars and jammers.
- Strong against: Blinding an enemy picture; locating radars.
- Weak to: Anything armed.
- Counter: Any combat unit; going Silent.

## Buildings (22 structures)

Level n costs n times the base (multi structures cost the base each). Time is 1 + 0.6(n-1) times the base hours.

### 0. Barracks
- Cost 30M, 6 h. Where: Core 3, Mid 2, Small 1, Base 2 (levels)
- Function: Trains foot, engineers, sensor teams; L2 special forces and HQ. +8 garrison a level in a last stand. +20% train speed a level.

### 1. Motor pool
- Cost 40M, 8 h. Where: Core, Mid, Base (to 3/2/2)
- Function: Trucks, armour, recon, decoys, relays; L2 EW teams.

### 2. Air base  [flags: Update suggested]
- Cost 80M, 12 h. Where: Core, Airfield (to 3)
- Function: Helicopters, fighters; L2 bombers and transports; L3 AWACS.
- Note: Builds aircraft that cannot yet fight.

### 3. Shipyard
- Cost 80M, 12 h. Where: Port only (to 3)
- Function: Patrol boats; L2 destroyers; L3 submarines.

### 4. Missile works  [flags: Update suggested]
- Cost 100M, 12 h. Where: Core, Base (to 3/2)
- Function: Cruise missiles, SAM batteries, ground radar.
- Note: Odd grouping: air defence and radars come from the same building as strike missiles. Level does nothing but speed.

### 5. Factory
- Cost 60M, 10 h. Where: Core, Mid
- Function: Every production line in the place +25% speed a level.

### 6. Finance centre
- Cost 50M, 8 h. Where: Core, Mid, Small
- Function: Place taxes +20% a level. Pays back in about 12 days at a 1M city, slower at higher levels.

### 7. Research lab  [flags: Update suggested]
- Cost 70M, 10 h. Where: Core, Mid
- Function: +2 research points an hour a level.
- Note: National university gives 6 an hour a level for 100M: three times the value.

### 8. Command post
- Cost 40M, 8 h. Where: Core 5, Mid 3, Base 3
- Function: Sets compound size (capital 12 + 4 a level to 32, mid city 10 + 2 a level to 18, base to 20). Last stand: command post defence 5 a level.

### 9. Guard tower  [flags: Gap]
- Cost 15M, 4 h. Where: Many: Core 6, Mid 4, Small 2, Airfield 2, Port 2, Base 6
- Function: Last stand only: +4 defence at the gate (if within 5 tiles) or at the walls.
- Note: No effect on the map, only inside an assault.

### 10. Bunker  [flags: Gap]
- Cost 25M, 6 h. Where: Core 4, Mid 3, Base 4
- Function: Last stand only: +6 at the gate or defences.

### 11. Anti-air site  [flags: Gap, Update suggested]
- Cost 35M, 6 h. Where: Core 4, Mid 3, Airfield 4, Port 2, Base 4
- Function: Marked "soon". The code gives it no effect at all, in or out of a last stand.

### 12. Radar post
- Cost 30M, 6 h. Where: Core 3, Mid 2, Small 1, Airfield 2, Base 2
- Function: Level 1 to 3 reaches 40, 60, 80 km for aircraft (a third of that on the ground); L3 needs Phased-array radar. Loud: enemy EW and AWACS hear it from as far as it sees.

### 13. Depot
- Cost 20M, 4 h. Where: Almost all places
- Function: Supply depot: starts with 1,500 of each stock, restocks 30 an hour up to 5,000, serves units in road reach. Explodes when destroyed (30 damage to neighbours).

### 14. Recruiting office
- Cost 25M, 5 h. Where: Core 2, Mid 2, Base 2
- Function: Training time -15% a level. +6 garrison in a last stand.

### 15. Reconstruction yard
- Cost 35M, 6 h. Where: Core 2, Mid 2
- Function: Integrity rebuild +50% a level when not under fire.

### 16. Strategic command  [flags: Gap]
- Cost 120M, 16 h. Where: Capital only
- Function: Marked "soon": national headquarters, no effect yet.

### 17. National university
- Cost 100M, 14 h. Where: Capital only, to 3
- Function: +6 research points an hour a level.

### 18. Embassy  [flags: Gap]
- Cost 80M, 12 h. Where: Capital only
- Function: Marked "soon": no effect yet.

### 19. Intelligence agency
- Cost 90M, 12 h. Where: Capital only, to 3
- Function: +20 Counterintel against enemy agents and +10 Cover for your own agents a level.

### 20. Strategic silo  [flags: Gap]
- Cost 200M, 24 h. Where: Capital only, 2
- Function: Marked "soon": nuclear weapons arrive later.

### 21. Oil well  [flags: Update suggested]
- Cost 30M, 6 h. Where: Core 3, Mid 2
- Function: Pumps $1.2M an hour into a $30M store; tap to collect. About $29M a day.
- Note: Pays back in about a day. One well roughly matches the taxes of a 1.4M city. Check the economy against this.

## Suggested new vehicles (rough, for your chart review)

Costs are guesses on the current scale (15 days of upkeep); Justin's chart decides the real list.

- **Wave 1: fix the holes: Anti-tank team.** Foot team, 4 km/h. High attack against armour only, weak against infantry. About 6M. Gives armour a real counter. Dies to everything else. (Design A05)
- **Wave 1: fix the holes: Mortar team and towed howitzer.** Indirect fire at 5 km and 25 km, needs a spotter (sensor team, recon, radar) to hit. About 5M and 15M. Breaks up dug-in infantry; ties artillery to sensors. Weak up close. (Design A06, A07)
- **Wave 1: fix the holes: MANPADS team and mobile AA gun.** Short-range air defence that travels with columns: 4 km and 5 km. About 4M and 18M. Gives helicopters and low aircraft a counter that is not a SAM site. (Design D01, D02)
- **Wave 1: fix the holes: Mobile radar (truck).** Ground radar on a truck, deploys in 15 min, speed 40. Fixed radar stays. Both kept per Justin. Sensors thread owns the details. (Sensors PR 112)
- **Wave 2: air that fights: Attack helicopter.** Strong against ground and armour, weak to MANPADS and SAM. About 40M. Close support for ground armies; needs the aircraft damage fix. (Design F02)
- **Wave 2: air that fights: Multirole fighter and CAS jet.** Fighters that carry air-to-air and strike loadouts; CAS jet is a cheaper ground attacker. Splits the air role so one jet is not everything. (Design F05, F07)
- **Wave 2: air that fights: Recon drone and surveillance aircraft.** Cheap scout (1.5M) and a long-range sensor plane. Sensors without risking a pilot; both from the sensors thread. (Design F13, PR 112)
- **Wave 2: air that fights: Anti-radar loadout (fighter, bomber).** Hunts active radars. Needs a counter: radar on Silent, decoy emitters, SAM cover. Justin asked for a counter to go with it. (PR 112)
- **Wave 3: depth: Light tank, heavy tank.** Light tank cheap and fast; heavy tank slower, much stronger. Replaces the single Armoured column as a tier ladder. Lets you buy by budget. (Design A01 to A03)
- **Wave 3: depth: Self-propelled howitzer and rocket artillery.** Shoot-and-scoot, range 35 km and 70 km, big city damage. Long reach; only as good as your spotters. (Design A08, A09)
- **Wave 3: depth: Corvette, frigate, cruiser.** Fill the gap between patrol boat and destroyer; cruiser shells land (Justin: ships may hit land within range). Gives the navy a real ladder and a land role. (Design N02 to N05)
- **Wave 3: depth: Anti-missile battery and coastal missiles.** 60% intercept against cruise missiles; coastal missiles hurt ships. Real answer to missile spam. (Design D05, M01)
- **Later: Marines, amphibious ship, carrier, ballistic missiles, silo, missile submarine.** Large, expensive, and nuclear-adjacent; hold until the above is settled.  (Design 8.4, 8.5)

## Planned but not in this list

- Sensors thread (PR 112, proposed, not decided): Ground radar becomes a Mobile radar (truck, deploys in 15 min, speed 40); new Surveillance aircraft, Recon drone, and Anti-radar loadouts for Fighter and Bomber; AWACS also sees moving ground units out to a fifth of its range. Not duplicated here.
- Design roster (docs/DESIGN-V2.md section 8) still unbuilt: militia, mountain infantry, marines, scouts, light tank, MBT, tank destroyer, anti-tank team, mortar, howitzers, rocket artillery, MANPADS, AA gun, long-range SAM, anti-missile battery, early-warning radar, scout and attack helicopters, multirole and stealth fighters, CAS jet, drones, corvette, frigate, cruiser, amphibious ship, carrier, mine vessel, coastal and ballistic missiles, silo and missile submarine.

## Suggested changes (with recommendation)

1. **Give aircraft a job.** Wire fighter and bomber loadouts into air-to-air kills and ground or ship strikes; let the Anti-air site matter. Recommendation: Justin (2 Dec): fix aircraft damage first. 60M and 90M units doing nothing is the worst gap, and bombers and AWACS have no counter until fighters work.
2. **Add anti-tank and artillery.** Anti-tank team, mortar or howitzer, MANPADS or AA gun from the design roster, plus a Soft/Hard class table. Recommendation: Roster comes in waves, planned exactly after Justin reviews the chart. Suggested first wave: three cheap units, so tanks have a counter and ground fights have shape.
3. **Make SAMs and radars attackable.** Add them to the ground fight with low defence. Recommendation: Yes, small change; they then need escorts. Anti-radar gear needs its own counter (Justin, 2 Dec).
4. **Cheapen infantry less, or armour more.** Infantry fights about twice as well per dollar as armour. Raise armour attack against infantry or raise infantry cost. Recommendation: Prefer the class table (above) over just changing cost.
5. **Cruise missile price and range.** 8M, area blast, 1,500 km range. Recommendation: Raise to about 20M and cap range near 500 km as designed.
6. **Differentiate Recon vehicle and Sensor team.** Pick one to be fast and short-eyed, the other slow and long-eyed. Recommendation: Wait for the sensors thread, then adjust.
7. **Oil well income.** About 29M a day each. Recommendation: Test in play; lower rate if early money is too easy.
8. **Navy and land.** Let destroyers shell coastal places. Recommendation: Decided by Justin (2 Dec): yes, ships may hit land if the target is within range. Build with the air fix or after it.

## Questions for Justin

Answered by Justin on 2 Dec: aircraft damage first (order is my call), roster grows in waves and gets planned exactly, ships may hit land within range, and he will review this chart next and send his own list of vehicle changes. Waiting on that list.
