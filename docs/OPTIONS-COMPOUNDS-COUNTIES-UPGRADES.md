# Options: compounds, counties, upgrades, builders and claiming ground (2026-12-02)

**Status: Justin answered on 2026-12-02; the decisions are below and now in DESIGN-V2.md (decisions 32 to 38) and CLAUDE.md.** The sections after are the options as asked.

## Decisions (2026-12-02)
1. Both automatic compound on purchase and a paid promote step; **no cap at 12**; start with about 5 compounds, upgradable.
2. Capital up to **32 by 32**.
3. Held-city sight bubbles: yes.
4. County vision: yes, once counties exist.
5. Radars: all three upgrade paths.
6. Builders: both field works and in-place builds.
7. Field works are fragile and visible when active.
8. Claiming ground by layers; walking never claims.
9. Drawn zones later.
10. Build order: whatever is best (my recommended order).

Original note: a planning note, not a build. Nothing here is decided until Justin picks. Each topic has options and a recommendation; "your call" is fine on any of them. Nothing in this note changes code.

## What is already decided (so the options fit)
- About a dozen city compounds per nation, a cap rather than a population rule. A bought mid city such as Corpus Christi gets one on purchase if the cap allows (DESIGN-V2 16.7, decision 27).
- One relocatable national capital, picked from the Core cities. Bases are their own compound kind, cap 6, proposed and not yet confirmed.
- Towns have no compound. They have a Purchase card and a short upgrade menu (today: barracks, finance centre, guard tower, radar post, depot).
- Counties are a mood layer between state and place: they average reputation and happiness, are not bought or lost, and are built after the interior chunks.
- Home awareness: in a state you hold you hear of enemy movement; abroad you only get Detected blips where local reputation is 60 or more (6.1a).
- Radars both see and reveal themselves (6.2). Combat engineers (G08) already build and blow bridges, mines and forts.
- Defence happens on the map first; the compound is the last stand (16.7).

## 1. Bigger cities buy a compound, towns get small things

Justin: a bigger city like Corpus Christi should be able to buy a compound and put upgrades there; towns only get small things like radars or recruiting.

Today the code already allows this split: mid cities may host towers, bunkers, anti-air, radar posts, depots, recruiting, a yard and more, while small towns offer barracks, finance centre, tower, radar post and depot.

- **A. Keep it as it is.** A mid city gets a compound when bought, if a slot of the twelve is free; otherwise it stays menu-only. Towns stay menu-only. Simple and already decided.
- **B. Add a "promote" step.** Any mid city you hold can be promoted to a compound later for a fee, using a free slot. Gives you control over which cities become compounds rather than it happening on purchase.
- **C. Three compound sizes.** Small (8 tiles), medium (12 to 18), large (up to 25), so a promoted mid city is a small compound and Core cities are larger. More variety, more art and layout work.

**Recommendation: A, plus B.** Buying gives the compound for free when a slot is open, and you can also promote a held mid city by paying and spending a slot. Keep towns menu-only: a short list (garrison, depot, radar post, recruiting office, small factory) with levels. Sizes stay tied to the tier (C can wait for the art pass).

How it fits: the cap of twelve stays the one rule; the last stand only exists in compounds, so a town that falls is simply captured on the map.

## 2. A bigger national capital (about 25 by 25)

Built today: the capital grows from 12 up to 24 tiles with the command post, a major city 10 to 18, a base 12 to 20.

- **A. Cap the capital at 25 by 25** (one tile more than now), still starting small and growing with the command post. Other sizes unchanged.
- **B. Start at 25 by 25** with the grid mostly empty. Instantly impressive, but the first hour has a huge empty field to fill on a phone.
- **C. Go bigger (32 by 32).** Room for every national structure, but performance and phone readability suffer.

**Recommendation: A.** 25 by 25 as the top size, growing from the command post. The phone view already pans and zooms, so the larger grid costs little, and growth gives the capital a visible sense of progress. The performance gate (60 fps with 80 structures) in the interior plan still applies.

## 3. Counties that drive vision

Justin: if most of a county's population is yours you can see it; a city you hold inside fog lifts fog around it, larger for bigger cities.

This extends the county decision (a mood layer) without turning counties into things you buy.

- **A. Mood only (as decided).** Counties never touch vision.
- **B. County control share drives vision.** Each county has a control share: the population of places in it that you hold, over the county's total. Above 50 percent you see every non-stealth unit in it (as at home); 25 to 50 percent shows Detected blips only; below that, nothing extra. Control share is also drawn as a shade on the map.
- **C. Held-city sight bubbles only.** A place you hold lifts fog in a radius by tier: Core city about 25 km, mid city 15, small town 6, base 12, airfield 8. Works even where you hold one place in a county of strangers. A bubble still obeys terrain masks and stealth.
- **D. Both B and C.** Bubbles for the single places, county share for the wide picture.

**Recommendation: C first, then B.** Bubbles are simple, easy to explain ("my city sees 15 km") and need no map-pack change. County share needs the county assignment step in the pack, so it follows when counties are built, as it does today. Both stay clear of the deterrence rules: they show you the ground you actually hold, never the enemy's insides. Bubbles shrink when a place is damaged (integrity) or its local reputation is low, so the "why" for every number is visible.

How it fits: this is the same machinery as home awareness and local intel; counties would read reputation as already planned. Enemy nations get the same bubbles, so deterrence cuts both ways.

## 4. Upgradeable radars and sensors

- **A. Radar post levels.** The structure (compound or town menu) has levels, for example 40, 60 and 80 km at levels 1 to 3, with the level cap by tier (towns 1, mid cities 2, Core cities and the capital 3). Costs money and hours, plus upkeep.
- **B. Research for range.** Research techs (sensor branch) raise every radar and sight radius by a percentage. Fits the existing 15 techs.
- **C. Modules on mobile radar units.** The ground radar and AWACS take equipment modules (the 1 to 2 slots system), such as a long-range antenna that adds range but raises how far its emissions can be heard.
- **D. All three.** They stack and each answers a different thing: structures, the nation, the unit.

**Recommendation: D, built in order A, B, C.** Every upgrade has a trade: longer range means a louder emitter (the radar post and units get a larger signature as they are upgraded), so a stronger radar tells neighbours more about you. Silent posture still turns it off. Radar upgrades never add attack power.

## 5. Dispatching people to build things

Justin likes sending people out to build, such as radars.

- **A. Field works.** Engineers (and a truck for supplies) travel to a spot on land you hold and build a field structure there over hours, working faster with more engineers. Starting catalogue: observation post (small sight bubble), radar site (levels as in topic 4), relay (comms reach), field depot (supply), and repair of bridges and roads. Costs money and parts; has a per-nation cap so the map does not fill with them.
- **B. Build at places only.** Engineers move to a place and speed up its menu build, which is a modest change on top of what exists.
- **C. Both.** Places for permanent structures; field works for the middle of nowhere.

**Recommendation: C, starting with A's small catalogue.** It matches the Command-style feel Justin likes (a radar on a ridge, a depot at a pass). Field works are fragile: any force that finds one can destroy it, they show up on enemy radar once active, and they need supply. They are not compounds and do not count toward the cap of twelve, and they never become a last stand: a field site that falls is simply lost.

How it fits: uses the existing engineer unit, supply and logistics, and the transport rules (engineers can ride helicopters to remote ridges). The AI can use the same orders (its operational layer already trains one engineer).

## 6. Taking over and marking an area as yours

This is the open question: how do you claim ground without a forced "capture the whole map" feel? There are really three ideas, and each does a different job.

- **A. Ownership comes from places (as built).** Hold or capture a city, town, port or base and it is yours; holding a state claims its places. Nothing is claimed by walking across a field. Marked on the map by borders and nameplates.
- **B. Control by population (counties).** The shade of a county shows how much of its people live in places you hold or influence. Influence (aid, trade, peaceful union, treaties) raises reputation and so the control share without a shot being fired. This is the peaceful route that suits deterrence.
- **C. Outposts and field works.** An outpost extends what you see and, with supply, where your units are "in supply". It does not change ownership or taxes. It marks "we are here" for the AI to read as a build-up, which affects provocation and deterrence.
- **D. Drawn zones.** You draw an area on the map as an area of responsibility and set standing orders for it (patrol, report, engage anything identified). Marks intent for you only; the AI never reads it, only what your units and works actually show.

**Recommendation: use A as the rule for ownership, B as the shade you see, C as the way to extend sight and supply, and D later for standing orders.** The one thing to avoid is claiming land by walking, because it would make a plain march across a border an invasion and break the "war is allowed, never required" principle. Under this layering, taking over an area means: buy or capture its places, win its people (reputation and county share), then extend your eyes and supply with outposts. If an enemy holds a place inside a county, the county reads as contested.

How it fits: the existing capture timer (2 hours unopposed), rebuild, revolt and purchase rules stay as they are. Provocation rules treat a drawn zone or an outpost on their land as military moving in.

## 7. Grouping units into a company or battalion (new ask, 2026-12-02)

Justin: an easy way to group people and turn them into a company or a battalion. DESIGN-V2 section 7.1 already has the echelon ladder (the game unit is a company-sized element, a battalion is the usual army you march, higher formations are named groupings with a regroup delay) and transfers between armies at the same node. What is missing is a quick way to do it on a phone.

- **A. Group button.** Select units (tap to add, Select all, or a drag box), press Group, pick Company or Battalion. The result is one army banner with an automatic name and the echelon mark. The sheet shows the size cap for that echelon and refuses a mix that breaks it, saying why.
- **B. Drag to merge.** Drag one banner onto another at the same node to merge them; long-press a banner to split it back into companies. Fastest for small changes.
- **C. Auto-form.** A "Form battalion" button at a place picks the best matching idle units there (for example 3 to 5 companies of the same arm) automatically. Good for new recruits.

**Recommendation: A, with B and C as shortcuts.** Group is the explicit path, drag-merge is the quick one, and auto-form saves taps after training. Rules stay as designed: same node, a short regroup delay that grows with the echelon, a commander assigned by rank, and brigades and above built by stacking battalions under a named commander. Mixed-arm battalions are allowed but flagged as mixed (slower, weaker coordination bonus), so grouping is a choice with a cost, not a free win.

## Suggested order if Justin approves
1. Held-place sight bubbles (topic 3C) and radar post levels (4A): small, mostly sim and one Intel card.
2. Engineer field works with a small catalogue (5).
3. Capital grid to 25 by 25 and place promote step (1B, 2A), with the interior chunks.
4. Research range techs (4B) and radar modules (4C).
5. Counties with control share and shading (3B, 6B) once the map pack has county assignment.
6. Drawn zones (6D) only if play shows a need.

## Exact updates to make once options are picked

**docs/DESIGN-V2.md**
- 6.1a: add a paragraph "Held-place sight" with the radius table (Core 25 km, mid 15, small 6, base 12, airfield 8) and the terrain, integrity and reputation modifiers; add county control share (above 50 percent full awareness, 25 to 50 percent Detected blips) if 3B or 3D is chosen.
- 6.2: add radar upgrade levels (40, 60, 80 km), the louder-signature trade, research range techs and the long-range antenna module.
- 16.7 "City tiers": change the capital's top size from 24 by 24 to 25 by 25; add the promote step for a held mid city (fee plus a free slot among the twelve); say towns keep a short menu and that field works never count toward the cap.
- 16.7 "Counties" bullet: add "control share drives awareness and map shading; still never bought or lost".
- 7 (supply) or a new 7.2: add "Field works" built by engineers (observation post, radar site, relay, field depot, repair), per-nation cap, vulnerable, need supply, visible when active.
- 9.6 targets and captured territory: add a short "Claiming ground" section (ownership from places, counties for control share, outposts for sight and supply, drawn zones later) and say walking across ground never claims it.
- Section 21 roadmap: add chunks for held-place sight, field works, radar levels, county control share, and capital 25 by 25.
- Section 23: add decisions 32 to 37 for whichever options Justin picks.

**CLAUDE.md**
- Status paragraph: add one line after the counties and bases decisions: held-place sight bubbles, engineer field works, radar levels and county control share are planned (the options note is `docs/OPTIONS-COMPOUNDS-COUNTIES-UPGRADES.md`).
- V2 direction, City tiers bullet: capital grid 25 by 25, promote step for mid cities.
- V2 direction, add: "Claiming ground (Justin, 2026-12-02): ownership comes only from places; walking across land never claims it."
