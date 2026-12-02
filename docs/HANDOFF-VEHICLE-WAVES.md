# Handoff: vehicle waves (2026-12-02)

## Done and merged
- Aircraft damage fix (`airwar.ts`): loadouts used in combat, fighters hunt aircraft, anti-air sites, helicopter weakness.
- Wave 1 (`arms.ts`): kinds 22 to 26 (anti-tank team, mortar, towed howitzer, MANPADS, mobile AA gun), Soft/Hard table, spotter-fed indirect fire. Mobile radar (27) is the sensors thread's.
- Wave 2: kinds 30 to 32 (attack helicopter, multirole fighter, CAS jet), techs 21 and 22.
- Wave 3 ground (PR 127): kinds 33 to 36 (light tank, heavy tank, self-propelled howitzer, rocket artillery), techs 23 and 24.

## In review
- PR 129, wave 3 ships: kinds 37 to 39 (corvette, frigate, cruiser), techs 25 and 26, `navy.ts` shore fire (ships hit land targets in range on a fresh classified contact; armour takes half; places lose integrity). This covers "ships hitting land".

## Left
- Anti-missile battery (kind 40, about 60 percent intercept of cruise missiles) and coastal missiles (kind 41, hurt ships). One PR, after 129 merges. Append kinds, techs and index.ts exports at the end; follow the table list in BUILD-PLAN-VEHICLE-WAVES.md.
- Mark the plan "built" for finished chunks.

## Doc lines still owed (not edited in feature PRs)
CLAUDE.md status paragraph, after the wave 1 entry: "and vehicle waves 2 and 3 (attack helicopter, multirole fighter, CAS jet, light and heavy tank, self-propelled howitzer, rocket artillery, corvette, frigate, cruiser; ships and long guns shell spotted land targets; kinds 30 to 39, techs 21 to 26; `packages/sim/src/navy.ts`)".
DESIGN-V2.md unit roster: add the same units with one line each and "ships may hit land within range, needing a spotter". Add anti-missile and coastal missiles once built.
