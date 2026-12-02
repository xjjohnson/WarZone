# Build plan: aircraft damage fix and vehicle waves

Written 2026-12-02 for Justin's approval of the unit and structure reference (`docs/` copy of the reference lives in the project files). Costs and stats are rough on purpose: every number sits in one table per unit so his chart review can retune them without code changes elsewhere.

## Ground rules

- One PR per chunk, each with tests, each ending runnable. `packages/sim` stays pure and deterministic.
- Adding a unit kind means extending every table that is indexed by kind: `KINDS` (nav.ts), `ATK` and `DEF` (combat.ts), `NEEDS` and `BUILD_HOURS` (production.ts), `UNIT_UPKEEP` (economy.ts), `SLOTS` (modules.ts), tech unlocks (research.ts), the echelon table (apps/web/src/battle/units.ts) and the map kind selector. Chunk 2 starts with one helper test that fails if any table is shorter than `KINDS`, so a missing entry cannot ship.
- New kinds are appended after index 21 so saved games keep their meaning. Saves gain a version bump with a safe default for the new per-unit fields.
- The sensors thread owns radar, vision and contacts. The mobile radar in wave 1 reuses its radar code and is coordinated with it before building (see Questions).

## Chunk 1: aircraft damage fix (no new units)

Today `fights()` excludes aircraft, so fighters, bombers and helicopters deal no damage, and only SAMs and cruise missiles can hurt them.

What gets built:

1. **Loadouts used in combat.** Each sweep, an armed aircraft within its weapon reach of an identified enemy picks the loadout number for that target's class (Soft, Hard, Air, Naval from `LOADOUTS`) and deals damage like any other attacker, scaled by strength, ammo and supply. Aircraft without weapons (transports, AWACS) never attack.
2. **Fighters against aircraft.** A fighter on an air-to-air loadout engages enemy aircraft, bombers and helicopters within about 40 km that its side holds a fresh contact on. Fighters are not hurt by ground units except through the counters below.
3. **Bombers against ground and ships.** Strike and anti-ship loadouts hit places, ground units and ships under the same spotter rule as artillery: the target needs a contact at Classified or better, otherwise only low-effect suppression.
4. **Counters.** SAM batteries keep their sweep damage. Anti-air sites in a held place shoot aircraft over the compound. Fighters kill bombers and AWACS (AWACS gets an escort reason). Ground units with anti-air weapons (wave 1) hurt low and slow aircraft. Helicopters take extra damage from every anti-air source.
5. **Report and cards.** Battle report gets an "air strike" and "shot down" reason; the unit card shows the current loadout's four attack numbers and why.

Acceptance checks:
- A fighter on Air-to-air destroys a bomber of equal strength inside 20 game minutes without any SAM.
- A bomber on Strike damages a dug-in infantry group and a place's integrity; with no contact it does about a fifth of that.
- A SAM site, an anti-air site and a bomber escorted by a fighter each change the outcome in a test.
- Combat cost per sweep stays small (a soak test with 200 units under budget).
- Old saves load with every aircraft on its first loadout.

Files: `combat.ts`, `modules.ts` (loadout reads), `sense.ts` (contact check only), `world.ts` (save field defaults), `save.ts`, tests in `air.test.ts` and a new `airwar.test.ts`.

## Chunk 2: wave 1 units

Rough numbers, all in one table. Cost in millions, speed in km/h, range in km.

| Unit | Role | Cost | Speed | Range |
|---|---|---|---|---|
| Anti-tank team | Foot, strong against armour only, weak against infantry | 6 | 4 | 4 |
| Mortar team | Foot, indirect fire, needs a spotter | 5 | 4 | 5 |
| Towed howitzer | Indirect fire, needs a spotter | 15 | 15 | 25 |
| MANPADS team | Foot, short-range anti-air | 4 | 4 | 4 |
| Mobile AA gun | Vehicle, short-range anti-air that escorts columns | 18 | 45 | 5 |
| Mobile radar | Truck, deploys in 15 min, speed 40 | per sensors thread | 40 | per sensors thread |

How each fits:
- **Soft and Hard classes.** Add a Soft/Hard multiplier table to combat so anti-tank hurts armour and little else, armour hurts infantry less than tanks hurt each other, and infantry stays cost-fair. This also settles the infantry-versus-armour value gap in the reference.
- **Indirect fire.** Mortar and howitzer use their own range (5 km, 25 km), fire only at targets some friendly sensor holds at Classified or better, and are weak up close. They sit in the same combat loop with a per-kind range table instead of the single `ENGAGE_M`.
- **Anti-air.** MANPADS and the AA gun use the chunk 1 counters; they cannot hit ground targets except the AA gun at a token rate.
- **Production.** Anti-tank, mortar and MANPADS at Barracks 1, howitzer and AA gun at Motor pool 1 (AA gun level 2), mobile radar at Motor pool 2. Tech unlocks only for the AA gun and mobile radar, through the existing Air defence tech.
- **UI.** Each appears in the build lists and kind selector with generic names, and the unit reference gets a row.

Acceptance checks:
- An anti-tank team beats an equal-cost tank group in the open and loses to infantry.
- A mortar fires only with a spotter and stops when the spotter dies.
- MANPADS and the AA gun shoot a helicopter down but cannot stop a fast jet at altitude.
- The table-length guard test passes; `npm run typecheck`, lint and the full test run are green.
- The mobile radar is done only after the sensors thread confirms the radar interface (see Questions).

## Wave 2 (planned, not built here)

Attack helicopter, multirole fighter, close air support jet, recon drone and surveillance aircraft, anti-radar loadouts with a counter (Silent posture, decoy emitters, SAM cover, pack and move). Needs chunk 1. Sensors-owned pieces are built by the sensors thread.

## Wave 3 (planned, not built here)

Light and heavy tank ladder, self-propelled howitzer and rocket artillery, corvette, frigate and cruiser, ships hitting land within range (decided), anti-missile battery and coastal missiles. After Justin's chart changes.

## Questions, with recommendations

1. **Mobile radar ownership.** The sensors thread (S2 onward) is reworking radar. Recommendation: this thread builds everything in wave 1 except the mobile radar, and the sensors thread adds it, because it already owns the deploy and identification ranges.
2. **Soft/Hard class table.** Adding it in chunk 2 changes how current infantry and armour trade. Recommendation: yes, do it now, with the numbers in one table so it is easy to tune.
3. **Aircraft reach.** Recommendation: fighters engage aircraft within 40 km of a contact and ground strikes happen only at the end of an ordered sortie, so air power stays something you plan, not a free sweep.
4. **Costs.** Recommendation: keep the rough costs above until Justin sends his chart changes, then retune in one PR.
