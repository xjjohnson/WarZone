# Frontline V2: design document

Status: proposal for review. Written 2026-12-01 from the design interview with Justin. Nothing in this document is built yet. The v1 game described in `CLAUDE.md` keeps running unchanged until V2 replaces it.

Visual mockups of the main screens (capital base, world map in three views, threat meters and diplomacy, forces and spies, last stand, time control) are in `docs/mockups/frontline-v2-mockups.html`; open it in a browser. They are design exploration drawn for review, not game code, and some placeholder text in them (for example example place names in the sample alerts) is illustrative.

Working title: **Frontline** (the V1 name "Frontline USA" stays until a final name is chosen; see open questions).

How to read this: sections 1 to 3 are the vision and the loop, 4 to 15 are the systems, 16 to 19 are interface and technology, 20 to 21 are quality and the build plan, 22 to 24 are risks, open questions and the exact CLAUDE.md changes. Every number in a table is a seed value for tuning, not a final balance.

---

## 1. Vision and pillars

Frontline is a real-time military simulator for the phone and the browser, played on the real map of the United States. You run a state (later several) among computer-run neighbours. It is in the family of Supremacy: World War 3, with the same command-and-wait rhythm, but built around a different idea: **the smartest way to win is to make attack look like a bad idea.** War is always allowed, either as retaliation or as conquest, and never required.

Pillars, in priority order. When two ideas collide, the higher pillar wins.

1. **Deterrence is a game of perception.** Neighbours act on what they can see and believe about you, not on the truth. Visible strength, credible alliances and well-placed defences keep the peace. Hidden strength wins wars but does not prevent them. Bluffs work until they are exposed.
2. **Real places matter.** Real roads, bridges, mountain passes, ports and airfields shape where armies can go and where they can be stopped. Chokepoints and supply lines decide wars.
3. **Slow, legible and fair.** Days of play, not minutes. Everything the AI knows about you is something you could have seen, and everything that happens has a reason you can read in the interface. No hidden resource cheats by default.
4. **Sandbox with milestones.** No forced ending and no victory screen that stops play. Goals exist, but they are optional signposts.
5. **No pay-to-win, no monetization, ever.** Kept from V1.
6. **Phone first, browser first.** Portrait, one thumb, short sessions that can be put down at any time, and an app that updates over the air.

Explicitly out of scope for V2.0: multiplayer, sound (planned later), a world map (planned later, the data pipeline is built so it can follow), iOS (the stack keeps the door open).

### 1.1 Setting: the modern day, modern equipment only

Confirmed by Justin on 2026-12-01. The game is set in the present day with equipment that is in service today.

- **Units and structures:** everything in the roster and structure list is a real modern category (infantry with modern kit, mechanized and armored forces, self-propelled artillery and rocket artillery, SAM and anti-missile batteries, attack helicopters, multirole and stealth fighters, drones, AWACS, destroyers, submarines, carriers, cruise and ballistic missiles). No historical units (no WWI or WWII hardware, no cavalry, no medieval structures) and no science fiction (no lasers, railguns, mechs, orbital weapons or hypersonic glide vehicles). Tech tier 1 is a basic modern army, not an old one, and tier 5 is the top of what real forces field now.
- **Tier meaning:** tiers are capability steps within today's equipment. Tier 1 is basic modern gear (light vehicles, line infantry, towed guns, MANPADS). Tier 5 is the latest large systems (stealth fighter, carrier, strategic bomber, missile submarine, satellites).
- **Names:** use generic role names, not real brand or model names, so the roster stays original and free of trademark issues ("Main battle tank", not a named tank).
- **Art direction:** modern military look. City compounds are bases with concrete, steel, canvas tents, hangars, radar dishes, vehicle parks and perimeter fences with watchtowers, not thatched huts or stone walls. The reference screenshots set the animation and interaction feel only, not the era.
- **Setting and tone:** real US states and cities as they are today, abstract presentation, no gore.

## 2. What carries over from V1 and what does not

V1 stays playable as "Classic" at `/classic/` on GitHub Pages so existing saves and the Android app's current users are not stranded. V2 is a full rebuild with no shared runtime code.

Carried over as design, not as code:

- Nation personalities, the opinion breakdown shown with reasons, treaty types, proposals, the "great power rivalry" and "alliance without purpose" ideas that stop the world from freezing.
- The market (price index, depth, fee, auto-sell), missions with resource-only rewards, the research tree structure, the combat class matrix feel (Justin likes it), the caretaker idea for time away.
- The release flow: `CHANGELOG.md` drives the version, a merge to `main` ships, signed APK on GitHub Releases, Pages for the browser, in-game update check.
- The signing key and `appId` `io.github.xjjohnson.frontline` (changing either would stop Android from updating the app in place).

Dropped:

- Abstract provinces and 10 invented nations. V2 uses real geography and real states as the political units.
- The single-file HTML artifact constraint (section 17 explains why it no longer fits).
- Instant teleport-style province borders. Territory is controlled by holding real nodes (cities, junctions, bridges), not by painting a polygon.

## 3. Core loop and session shape

The loop, on every time scale (steps 1 to 4 are deterrence, 5 is the city layer, 6 and 7 are action and growth):

1. **Observe.** Fog of war means you see only what your sensors, scouts and spies reveal. The first job is always to look.
2. **Assess.** Each neighbour has a visible Intent meter and Capability estimate with named reasons. You decide who is a danger, who is a prospect, who is a partner.
3. **Posture.** Set standing orders (garrison, defend sector, patrol, interdict) and readiness level. This is the main lever, and it keeps working while you are not watching.
4. **Signal.** Show what you want believed: move forces into the enemy's sight, hold a parade, raise alert, announce an alliance, leak a decoy. Or hide what you want hidden.
5. **Build at home.** Step into your cities to place and upgrade structures and train units (section 16.7), then deploy out onto the map.
6. **React or strike.** Answer ultimatums and incidents, retaliate, or decide a war is worth fighting and run a hands-on campaign.
7. **Grow.** Spend on upgrades, research, trade and influence so the next round starts from a stronger position.

Sessions are both short check-ins and long play (Justin, 2026-12-01), which is why time control is a core feature. A check-in is 5 to 15 real minutes: open the app, read the briefing, adjust posture, deal with one or two events, set the speed, close it. A long session runs hours with hands-on campaigns, often at higher speeds. When the app is closed the world either keeps running on standing orders (Live clock mode with Away mode) or pauses, per the game's clock mode (section 4).

Example: an Opportunist neighbour's Intent rises from 20 to 55 over six game hours because a mountain division of yours moved away from the border. The briefing says "Oklahoma: Intent rising. They see 4 battalions where there were 9 near the Red River crossing at Gainesville." You move two back, parade a SAM battery near the river where their recon drones can see it, and the meter falls. The log records "Deterred Oklahoma (visible strength near the Red River crossing)". That log line is a reward in its own right (section 12.7).

## 4. Time model

Real time with player control, and one tick size that everything shares.

| Concept | Value |
|---|---|
| Sim tick | 6 game seconds (10 ticks per game minute) |
| Default speed | **1:1 true real time** (Justin): a 2 hour drive from Austin to San Antonio takes 2 hours in the game |
| Speeds | Pause, 1:1 (default), 4:1, 15:1, 60:1, 240:1, and Skip to next event |
| Skip to next event | fast-forwards at up to 1200:1 until something that needs you happens (arrival, completed build, Intent step, ultimatum, contact), then drops back to 1:1 |
| Auto-slow | any speed above 1:1 drops to 1:1 on first contact, ultimatum, incident or alert; the player can turn this off |
| Hourly systems | economy, supply flow, morale recovery, AI operational layer (every 5 game minutes), AI strategic layer (every 30 game minutes) |
| Daily systems | budget close, population and unrest, milestones, market drift |

Reference pace at 1:1: a main battle tank (35 to 40 km/h on roads) takes about 3 real hours to cross 100 km, a 400 km state takes about 10 hours, a city siege lasts hours to days, and a continental campaign lasts weeks. This is the slow, strategic, days-long pace Justin asked for. All distances, speeds and durations are real-world values, so the numbers in the roster and the map are the ones players can sanity-check. The speed controls exist so the player can compress the waiting.

**Durations are tuned for 1:1.** Seed targets in real time: infantry battalion about 2 hours to train, tank about 6 hours, fighter about 12 hours, destroyer about 3 days, carrier about 3 weeks; a level 1 structure 1 to 4 hours, level 3 half a day to a day; research tier 1 about 6 hours, tier 2 12 hours, tier 3 one day, tier 4 three days, tier 5 a week; capture and entrench times in real minutes and hours. "Day" everywhere in this document is a real day at 1:1.

**Clock mode (chosen per game).** Because 1:1 is slow, the clock mode decides what happens when the app is closed:
- **Live (default for a 1:1 game):** Away mode is on. The world keeps running in real time while the app is closed, up to a cap (default 12 real hours, choices 8, 12, 24 or 72; beyond the cap the world waits for you).
- **Paused when closed:** closing or backgrounding saves and pauses at once. There is no hidden clock. Returning shows the game exactly as left. Better for players who only want to play while the app is open and use the faster speeds.

**Short gaps.** If the page was hidden for a few seconds (notification shade, app switch) the sim simply continues from the saved state with no catch-up.

**Away mode (Justin: include it as an optional mode so alerts can work).** The world keeps running while the app is closed. On return the sim catches up using macro-ticks of 30 game seconds with aggregated combat, and shows a summary of events. Your nation runs on **standing orders only** (posture, readiness, production queues you set) and never starts a war or an attack while you are away; it does defend, accept ceasefires and refuse ultimatums that would hand over nodes unless you set a standing answer. This is why standing posture is a first-class feature and not a convenience.

**Attacks while away (Justin, 2026-12-02: a setting, on or off at any time).** A game setting, `attacksWhileAway`, decides whether AI nations may start attacks while the app is closed. Off: they still build up and climb the escalation ladder, and the phone alert says so, but they hold fire until you return. On: real attacks can land, against your standing orders. It can be switched in Intel at any time and is set by the game mode (section 15.3).

**Phone alerts (Justin wants them).** Alerts for border build-ups (an AI reaching Mobilization against you), ultimatums, incidents, attacks and arrivals work with Away mode on.
- **Lookahead alerts (primary design):** the sim is deterministic and the world is closed (single player), so when the app is closed or backgrounded it simulates forward on standing orders up to the cap, finds the moments that trigger an alert, and schedules them as exact local notifications (Capacitor Local Notifications with the Android alarm manager). No background process needs to run. On reopen, all pending notifications are cancelled and the real catch-up produces the same events. If an over-the-air update or an order change makes the prediction wrong, the cost is a missed or wrong alert, never a wrong game state.
- **Fallback:** a periodic background job (WorkManager style) that runs short macro-ticks about every 15 minutes, used only if lookahead proves unreliable on some devices.
- **Web:** a browser cannot run in the background, so alerts show on return.
- Settings: which triggers notify, quiet hours, per-trigger switches. Android has limits on pending alarms (a few hundred), so notifications are batched by priority. Alerts never include real-money prompts or marketing.
- **Decided (Justin, 2026-12-01):** notify on all event types, each one editable (on or off) in settings; alerts are on by default in the Android app.

Determinism: the sim uses a seeded PRNG whose state is saved, never `Math.random`, and iterates in stable order, so a seed plus the same inputs reproduces a game exactly. This makes bugs reproducible and AI soak tests meaningful. It is not a multiplayer promise.

Rendering interpolates between ticks so motion is smooth at any speed.

## 5. World model

### 5.1 The strategic graph

The simulation does not run on pixels or polygons. It runs on a **strategic graph** extracted from OpenStreetMap, plus continuous space for air and sea.

- **Nodes:** cities and towns (with population), road junctions that matter, bridges, tunnels, mountain passes, ports, airfields, rail yards, power plants, refineries, dams, military bases.
- **Edges:** road segments with class (interstate, highway, arterial, local, track), length, speed limit, capacity (units per hour), and flags (bridge, tunnel, pass, ford). Rail is a second layer used for supply.
- **Ground armies** stand on nodes or travel along edges. Off-road travel is allowed in short hops between nearby nodes at a speed penalty set by terrain; this is what lets armies go around a blocked road at a cost.
- **Air** moves freely in 2D with altitude abstracted into three bands (low, medium, high). Airspace is divided into 25 km cells for air superiority.
- **Sea** moves on a navigation graph derived from the coastline, major rivers and the Great Lakes, with ports as access points. Ships cannot cross land. Separate bodies of water (Atlantic and Gulf, Pacific, Great Lakes) are linked only by explicit canals or not at all. The pilot region has only the Gulf of Mexico coast (Texas and Louisiana).
- **Territory:** a nation controls a node when it has had the only armed presence there for the capture time, or by treaty. State borders are drawn from the node ownership and the admin boundary, not stored as polygons.

Graph size targets: pilot region of 11 states (Texas alone is large) at about 35,000 nodes after simplification (degree-2 chains contracted, tiny roads dropped). All 50 states at 150,000 to 250,000 nodes. Both fit in typed arrays well inside phone memory.

### 5.2 Terrain

Terrain comes from elevation (USGS 3DEP or SRTM) and land cover (NLCD), both public domain.

| Terrain | Off-road speed | Defender bonus | Visual sight | Notes |
|---|---|---|---|---|
| Open / farmland | 0.6 | 0 | 1.0 | |
| Forest | 0.35 | +20% | 0.5 | hides infantry from air |
| Hills | 0.45 | +15% | 0.8 | |
| Mountain | 0.15 | +35% | 0.7 | passes are the only practical routes for vehicles |
| Urban | 0.5 | +30% | 0.4 | city damage accumulates (section 10) |
| Wetland | 0.2 | +5% | 0.9 | |
| Water | 0 | n/a | 1.0 | bridges and ferries only |

**In the build now (2026-12-01, Justin: "if you're in the mountains you could see further but if you're tucked back you're hidden"; "open plains should get a speed boost").** Until land cover is in the pack, the sim sorts ground by local relief from the elevation grid (`packages/sim/src/env.ts`): open plains (under 80 m of relief across about 1.5 km), rolling country, hills, mountains (700 m or more). Off-road speed is the 40% base times x1.25 on plains, x1 rolling, x0.7 hills, x0.4 mountains for vehicles (x1.1, x1, x0.85, x0.7 for infantry on foot). A ground unit or sensor standing above the ground around it sees and detects farther: +1% per 6 m above the local mean, up to +50%; one in a valley gets nothing and stays masked by the ridges (line of sight, section 5.2a). Roads are unaffected. The unit card shows the terrain, the off-road speed and any high-ground bonus.

Night cuts visual sight by 60% unless thermal sensors are researched. This is a cheap, readable effect and is a later polish item, not a core system.

### 5.2a Mountains and the Rockies

Justin is especially interested in how mountains, passes and Rockies logistics will play, so the pilot is built to stress them. The design treats the Rockies as **a few narrow, high-value corridors, not a wall.**

- **Grade-based movement.** Every road edge carries a grade profile from the elevation data. Speed falls with grade and sharp curves; fuel use rises uphill (a loaded column going over a high pass burns far more than on the plains). Heavy vehicles slow more than light ones; mountain infantry (G03) halve the penalties and are the only practical way to cross off-road.
- **Passes and tunnels as chokepoints.** Passes, tunnels and canyon roads are single-lane edges with low capacity (units per hour), vulnerable to demolition. Examples to verify against OSM in chunk 1.1: Eisenhower Tunnel and Vail Pass on I-70, Loveland Pass on US-6, Monarch Pass on US-50 and Wolf Creek Pass on US-160 in Colorado; Raton Pass on I-25 across the Colorado and New Mexico line, Glorieta Pass on I-25 and Tijeras Canyon in New Mexico; Sherman Hill on I-80 and South Pass in Wyoming; Parleys Canyon and Soldier Summit in Utah; Guadalupe Pass in Texas. Blowing a tunnel or a bridge cuts the road for days (engineers rebuild at a stated rate), and the detour is longer and weaker.
- **Corridor structure.** In Colorado the **Front Range corridor** (I-25 from Cheyenne through Denver, Colorado Springs and Pueblo to Raton, Santa Fe and Albuquerque) is the main north-south artery on the plains side; the **Western Slope** is reached only through a handful of passes and tunnels, so holding the passes decides who can use the west. Kansas and the Texas and Oklahoma panhandles are the open plains approach with wide fronts and few chokepoints. Supply for a force on the Western Slope is therefore decided by a very small number of edges.
- **Seasonal closures.** High passes close in winter (snow and avalanche risk) by elevation and by the game calendar, which follows the real calendar. Engineers with plough kits keep a pass open at a fuel and materiel cost. A force committed over a pass in November may be cut off by December.
- **Altitude effects.** Helicopters lose lift, payload and range at high altitude (transport lift and attack helicopters degrade above about 2,500 m); fixed-wing aircraft are less affected but have shorter radius when operating from high airfields. Fuel and engines matter more.
- **Line of sight.** Radar and direct-fire optics are blocked by ridgelines. The data pack stores a coarse horizon table per node, so a valley hides a division from a radar on the next ridge, a peak with an observation post extends sight, and SAM coverage has terrain masks that low-flying aircraft can exploit by following valleys. This makes the Rockies a place where hidden strength is easy and showing strength needs placement on high ground.
- **Concealment and cold.** Forest and canyon conceal; high altitude and winter add morale and fuel penalties to unprepared units.
- **Plains and the Gulf.** Texas, Oklahoma and Kansas reward mobility: long supply lines, few chokepoints except river crossings (Red, Brazos, Colorado, Arkansas, Canadian) and the I-35 corridor, with the Houston and Port Arthur refineries and Gulf ports (Houston, Galveston, Corpus Christi, New Orleans) as strategic fuel and trade centres. Louisiana's bayous and the Mississippi delta are wetland: slow, bridged, defensible. Arkansas has the Ozark and Ouachita hills.

### 5.3 Pilot region and scaling to 50 states

The first region exists to nail the design, then growth to all 50 states is a content and performance job, not a redesign.

Pilot region (decided by Justin, 2026-12-01: includes Texas and the Rockies): **Texas, Oklahoma, New Mexico, Colorado, Kansas, Arkansas, Louisiana, Utah, Wyoming, Nebraska and Arizona**, 11 states. Justin lives in the south and wants Texas, and wants to see how the Rockies work. Why it is a good design test: huge range of terrain (Gulf coast, plains, hills, desert, the Rockies), the Gulf coast with real ports and the national refinery belt, river crossings and highway corridors, border-crossings with very different terrain on each side, a mountain barrier with narrow passes, and states of very different size and wealth. It has only one sea (the Gulf), which keeps the first naval work small; the Atlantic, Pacific and Great Lakes arrive with later packs. Nebraska and Arizona are added (Justin, 2026-12-01), making the pilot 11 states; Mississippi stays a later candidate.

Scaling plan: data packs per theater (about six theaters cover the country), simulation level of detail so far-off nations are simulated coarsely (section 17.4), and staggered AI scheduling.

### 5.3a State profiles

Justin: states differ, and the player picks the starting state. Each state gets a **profile** computed from the open data so differences are real, not hand-written:

| Trait | Data source | Effect |
|---|---|---|
| Coast and ports | coastline and port tags | naval bases, sea trade income, access to fleets; port cities have ports |
| Terrain | elevation and land cover | mountains give defence and passes, plains give fast movement and farmland, forest gives concealment |
| Agriculture (food) | NLCD cropland share | Food output, which supports manpower growth and stability |
| Energy and industry | power plants, refineries, factories | fuel, materiel, Industry capacity |
| Population and wealth | Census | taxes, manpower |
| Position | borders, number of neighbours, chokepoints | how exposed the state is |

The start screen shows the profile as a short list of strengths and weaknesses ("Strong: ports, farmland. Weak: open plains border, no refinery") so choosing a state is a strategy choice. Real leaders and local populations (section 13.4a) add flavour.

**Start screen choices (Justin, 2026-12-01: yes).** Besides picking a state from the list, the start screen offers **Random state** and a **Recommended for beginners** pick, which is **Colorado** in the pilot region (mountain defence, few exposed borders, a forgiving opening). Both show the same profile card, so the choice is still explained.

### 5.4 Views

Three map views, switched with one control, all using the same data.

- **Satellite:** public-domain imagery baked into tiles, with units, fog and overlays on top. The pretty default.
- **Terrain:** elevation shading, land cover, roads and passes emphasized. The planning view; passes and bridges are marked.
- **Dashboard:** not a map. A card view of nations: Intent and Capability meters, treaties, budget, forces by theater, supply status. Built for the 30-second check-in.

## 6. Fog of war, sensors and spies

Fog is the core of the deterrence model: what the enemy sees of you is what they act on.

### 6.1 Knowledge layers

Every nation keeps its own picture of the world.

- **Public:** terrain, roads, cities, who owns which node, treaties. Known to everyone.
- **Contact list:** for each enemy unit ever detected: last position, time last seen, identification level, estimated strength. Stale contacts fade and are drawn as ghosts with an age.
- **Identification levels:** *Detected* (a blip, no type), *Classified* (a category: armor, infantry, air, ship), *Identified* (exact type and a strength estimate with error). Radar usually reaches Detected or Classified at long range. Optical, recon units and spies reach Identified.
- **Resolution and tracks (decided 2026-12-02, `docs/SENSORS-AND-COUNTERS.md`).** Resolution is per sensor family: radar gives a blip at full range, a category at 50 to 70 percent and an identification at 20 to 40 percent of its range (by level), and range upgrades grow all three; recon units, drones and spies identify and expose decoys. Two or more sightings give a Track (heading, speed, a destination guess), shown on a tap-for-details card for any visible enemy.
- **Estimate error:** strength estimates carry an error band that shrinks with identification quality and recency. The AI reasons with the band, never with the truth.


**News feed (built 2026-12-03, `packages/sim/src/feed.ts`, `apps/web/src/map/news.ts`).** Routine events (built, trained, researched, mission, place gained or lost, fight ended) are saved with the game (`w.feed`, last 300) and shown in a News tab on the Intel screen, with world diplomacy news under World. The Inbox bell stays for what needs you. The While you were away card lists what got done in the missed time and opens the News.

### 6.1a Home awareness, local intel and stealth

Decided by Justin 2026-12-01: "I kind of want you to be able to see everything that's going on in your state unless maybe the units are hidden... getting Intel from the population so if you have a good reputation then you can see more... Stealth units should be stealth but it should also have something that can counter it... a unit that would have to be there to see them." This replaces the earlier rule that a nation sees only what its own sensors see, inside its own territory.

- **Home awareness.** In every state a nation holds, it hears about enemy movement from the locals, except stealth units. What gets through scales with reputation (Justin, 2026-12-01: "anything big like armor... would definitely get spotted but more small stuff may slip by... if you have a bad reputation the locals can actively hide... larger amounts of troops"). Units of one side within 3 km form a group (troops aboard count with their carrier), sized foot patrol 1, special forces 1, recon, engineers and sensor teams 2, truck column or transport helicopter 3, SAM or ground radar 4, armoured column or decoy 5, aircraft and ships 6, missiles 8. A group is reported only when its size is above the hide threshold, which rises evenly from 0 at reputation 80 to 12 at reputation 0. At the home start of 70 a lone foot patrol slips by but trucks and armour are reported; at 40 a lone armoured column can hide but two together cannot; near 0 a whole battalion-sized group can move unseen. The detail of a report also falls with reputation: exact type and position at 50 or more, the category and a position to the nearest 2 km at 25 to 49, and below that rumours up to 6 km off that come in every 10 minutes at most.
- **Local intel abroad.** In a state the nation does not hold, where the locals' reputation of it is 60 or more, the population reports movement: every non-stealth enemy unit there shows as a Detected blip. Anything better needs own units, sensors or spies (sections 6.2 and 6.3). Allies share contacts once alliances exist (5.4).
- **Reputation** is 0 to 100 per nation per state. For now it is set at the start (home 70, elsewhere 40); later it moves with fighting, capture, taxes and rebuilding (sections 10 and 11).
- **Seeing the haze (Justin, 2026-12-01: "if you lose reputation with the local population maybe that area would start to get greyed out, show less and less true movements... but it tells you what needs to happen in order to improve the reputation").** The map shades each held state by intel quality: clear (reputation 75 or more: next to nothing slips by), hazy (40 to 74: small groups slip by), grey (below 40: the locals hide even armour). Tapping an area opens an intel card with the reputation, the size of group that slips by and how detailed reports are, and the actions that raise it: keep fighting out of its towns, garrison its cities, rebuild damaged places (section 10), keep taxes moderate (section 11), protect civilians and avoid strikes on populated places, and keep supply flowing. The reverse lowers it. Until those systems exist, reputation is set at the start and can be changed in the demo.
- **Stealth.** Special forces teams and submarines are stealthy (stealth aircraft later). Ordinary sight, radar, home awareness and local intel never show them. They are found only by a detector close by: a Sensor team within 8 km, a recon vehicle within 3 km, a patrol boat or destroyer within 10 km for submarines, or any unit within 500 m (it walks into them). Once found, a stealth unit is an ordinary contact that ages like any other.

**Held-place sight and counties (Justin, 2026-12-02).** Places you hold lift fog by tier (capital and Core 25 km, mid 15, small town 6, base 12, airfield 8), and a county you mostly hold is visible (over 50 percent control share fully, 25 to 50 percent as blips). See section 16.7 and decisions 34 and 37.

**Field works (Justin, 2026-12-02; built as `packages/sim/src/fieldworks.ts`).** An engineer team is sent to a road node on land you hold and builds there: an **observation post** (sees 8 km, $6M, 3 h), a **radar site** (a level 1 radar, 40 km, $20M, 6 h, loud) or a **radio relay site** (links units within 40 km, $10M, 3 h). Sending costs a $2M fee plus $0.25M an hour of upkeep while the job runs; at most 6 at once; cancel returns half while unfinished. Work only advances while an engineer is on site (more engineers are faster). They are fragile: any hostile ground unit within 1.5 km wrecks one in a few minutes, losing the land removes them, and the engineers can be killed on the road like any other unit. Enemy works show on your map only inside your eyes or radar (a radar site is also heard by receivers). **Field depot, road repair and capture (built 2026-12-02).** A **field depot** ($12M, 4 h) opens a small depot at its junction with 400 of each stock that never restocks by itself (a wrecked or lost one takes its stock with it); a **road repair** ($8M, takes as long as the worst road at the junction needs: pass 6 h, road 12 h, bridge 24 h, tunnel 72 h) clears every blown or snowed road there, then the team is free, and is refused where nothing is broken. Engineers are **captured** when a hostile armed ground unit is within 1.5 km and none of their own is within 2 km: 20 % a minute, the team changes hands at morale 30, unfinished jobs are lost, and the loser gets a 'captured' battle report. A place handed back by treaty keeps its buildings (`cede` only changes owner; test in `fieldworks.test.ts`). Saves carry `works` with a safe default, so no version bump.

**Compounds without a cap (Justin, 2026-12-02; built in `places.ts` and `layout.ts`).** A nation starts with `START_COMPOUNDS` 5 city compounds (the capital and its four biggest Core cities) and `START_BASES` 3 base compounds, **empty** (2026-12-03; they started partly built until then, see section 11.4). There is no cap beyond that: a bought mid city gets a compound on purchase, and any held city or base can be **promoted** for a fee (Core $60M, city $40M, base $50M) from its place card. The national capital grows from 12 to **32 by 32** with the command post (4 tiles a level, five levels). Towns, airfields and ports keep the short menu.

**Held-place sight and radar levels (Justin, 2026-12-02; built as `packages/sim/src/vision.ts`).** A place you hold lifts the fog around it: Core city and capital 25 km, city 15, town 6, airfield and port 8, base 12 (`BUBBLE_M`). A standing unit shows 60 % of it, a moving one all of it, and ridges still block the view (the same horizon tables). The bubble shrinks with Integrity (25 % at the bottom, none under 25), with the locals' ill will (down to 60 % at reputation 0) and under occupation (half). Stealth units never show. A place you lose keeps showing its old owner its surroundings for 3 game hours, fading to nothing (`Place.fd`). The snapshot's `eyes` gives your places' radii and the share of range kept, and the place card in Intel mode shows a Sight row with its why. The **Radar post** is now one structure with levels 1 to 3 (it was a multi structure): 40, 60 and 80 km for aircraft at the full range, ground and sea at a third; caps are town 1, city and base and airfield 2, Core city 3. Level 3 needs the **Phased-array radar** tech; **Over-the-horizon radar** adds 25 % more to every radar; both are in the Missiles and air defence branch and apply to SAM, ground radar and AWACS too (`fx.radar`). Ground radar and AWACS take a **Long-range antenna** module (range +30 %). A louder radar costs you: an enemy EW team or AWACS hears a post from as far as it sees (snapshot `heard`). Radars never add attack power. Next in the build order: field works built by engineers (observation post, radar site, relay, depot; fragile, visible to enemy radar once active, engineers can be captured or killed on the way), capital size and promotion, counties, then unit grouping (Group button with auto-named companies and battalions that can be renamed, drag to merge, Form battalion).

### 6.2 Sensors

Detection chance per tick is a function of sensor range, target signature (size, speed, stealth, emitting radios, terrain concealment) and sensor quality. Seed roles:

- Every unit has a small own sight radius (2 to 6 km).
- Recon teams, recon vehicles and scout helicopters extend this to 8 to 12 km.
- Ground radar sees air out to 120 km, early warning radar 400 km (large and immobile, very visible itself).
- AWACS sees aircraft out to its full range, and ships and moving heavier ground units (trucks, armour, sites; not people on foot) out to a fifth of it, and must be defended. A **mobile radar** (decided 2026-12-02) is a new unit that deploys in 15 minutes; the fixed ground radar stays.
- Drones give optical identification over a loiter area, cheaply, but are shot down by anything with air defence.
- Satellites (research tier 5) give a periodic snapshot of a whole region, one pass every 8 game hours.
- **Radar upgrades (Justin, 2026-12-02, all three):** radar posts have levels (about 40, 60 and 80 km, level cap by tier), research techs raise sensor range, and mobile radars and AWACS take range modules. A stronger radar is louder: its signature rises with range, so it tells neighbours more. Silent posture still turns it off.
- Sonar and coastal radar cover the sea; submarines are hard to find.
- **Radars set what you can see, and also what you reveal:** a radar emits, and enemy electronic warfare can find and map it.
- **Emission posture (Justin, 2026-12-01, from the Command research):** each army is set to Silent, Normal or Active. Silent turns radars and active sonar off and lowers signature, so the army sees only with its own eyes. Active gives full radar range and makes the army visible to passive receivers (EW units, AWACS) at about twice its radar range. Showing your radar is a signal in the deterrence game.

### 6.3 Spies and counter-spies

Spies are assets, not map units. Assign an agent to a nation or city with one mode:

| Mode | Effect | Risk |
|---|---|---|
| Observe | continuously reveals order of battle within a city region, Identified level | low |
| Penetrate | reveals treaties, budget, readiness and AI intent hints | medium |
| Sabotage | damages a node's supply or production | high |
| Subvert | builds Influence and raises unrest | high |
| Steal tech | research progress | high |

Each agent has a Cover value; each target has Counterintel from counter-spy offices and units. Each game hour: catch chance = clamp(0.5 + (Counterintel − Cover) / 100, 0.02, 0.9) scaled by mode risk. A caught agent is lost, and if the owner can be identified it is a diplomatic incident (opinion penalty, possible casus belli for the victim). **Built (2026-12-02, `spies.ts`).** Recruiting an agent costs $5M (Justin's pick). **Counter-spy service:** the Intelligence agency (capital only, levels 1 to 3) adds 20 Counterintel per level to its nation and 10 Cover per level to that nation's own agents abroad; Signals intelligence adds 10 Counterintel; a value set by order stays as a floor (`counterintelOf` returns the parts for the "why"). **Subvert:** each hour a living agent works, the target place's locals lose 2 points of liking for their holder and gain 1 for the agent's nation (low local reputation drives unrest, revolt and sales). **Steal tech:** +5 research points an hour towards the agent owner's current project, only if the target already has that tech. Opinion penalty and casus belli for caught agents are still to come. Justin's rule applies: you get caught by counter-spies. Agents can be pulled out before they are caught if you notice their Cover dropping.


**Scouting places (built 2026-12-03, `packages/sim/src/scout.ts`).** A place's buildings are learned by sensors: identified inside the unit's identify range (eyes 50 %, recon 70 %), a rough count ("about N levels") inside the classify range (80 %, 90 %), and fully by an agent working in the place. Your own places' eyes and radar posts count. Line of sight is not applied yet. On the map an identified enemy place shows structure chips like yours, a classified one a "?N" pill, and the place card has a Built here row with how fresh it is.

### 6.4 Deception and signalling

- **Decoys:** inflatable and electronic decoys cost little, upkeep nearly nothing, and appear to enemy intel as real units at Classified level or low-quality Identified. A spy or recon pass that gets Identified with high quality exposes them.
- **Bluff exposed:** the discovering nation gains a lasting "your word is hollow" modifier toward you, and the decoys' contribution to your visible strength is deleted. Credibility returns slowly.
- **Parades and alerts:** a parade is a deliberate showing of force in a city, visible to every nation with sensors or spies in range. It costs fuel and readiness for a few hours and increases Perceived Strength for as long as it is seen, then decays. Raising alert level (Normal, Elevated, High, Maximum) raises readiness and visible activity at the price of upkeep and civilian morale.
- **Camouflage and emission control:** units can hold radio silence and stay still to cut signature, which hides strength but also removes its deterrent value. Hiding is a choice with a cost.

### 6.5 Communications

Added 2026-12-01 (Justin approved, from `docs/RESEARCH-COMMAND-MECHANICS.md`). Information has to travel.

- A unit's contacts reach the national picture only through a link: in range of an HQ unit, an owned city, a radio relay (unit or module), an AWACS, or (research tier 5) a satellite.
- Link tiers: satellite or AWACS deliver at once; a relay or HQ chain delivers within a few game minutes; a unit that is cut off keeps a local picture and delivers it only when it reconnects. A relayed contact shows its age like any ghost (6.1).
- Jammers (EW units or the jammer module) cut links inside their radius; units inside fall back to their own sensors.
- Shooters may fire on a relayed contact only if it is Classified or better when it arrives (see 9.1). HQs, relays and AWACS are therefore targets worth protecting.
- No link-by-link network building or bandwidth numbers: one reach rule and a map overlay.
- **Built (chunk 2.2b, `packages/sim/src/comms.ts`).** Links: owned towns and cities (integrity 25 or more) within 30 km and an AWACS within 250 km deliver at once; an HQ unit within 60 km or a radio relay within 40 km delivers 3 game minutes later. Fixed air defence sites are wired and always deliver at once. A unit out of reach, jammed or Silent holds its latest sighting of each contact and hands them over when it is back in reach; the contact keeps the time it was seen, so it shows its age. An EW team on Active jams enemy links within 25 km. A nation with no network at all (a practice range) reports directly. Emission posture per unit: Silent turns a radar off (5 km by eye), keeps radio silence and cuts the unit's signature to 0.7; Active runs a radar 30 % farther and raises the signature to 1.25. EW teams and AWACS hear an enemy radar on Normal within its range, on Active within twice it, and an Active jammer within 50 km, at Classified level. New units: HQ unit, Radio relay, EW team. The unit card shows the link and posture with a button to change it; the map marks units that cannot report and draws the selected HQ's, relay's, AWACS's or jammer's reach. Save version 14.

## 7. Supply and logistics

War is decided by who can keep moving, and the map is real so the routes are real.

- **Sources:** depots, ports, airfields and cities with a logistics building generate supply points (ammo, fuel, spares) from the nation's stocks.
- **Flow:** supply moves along the road and rail graph from sources to units. Each edge has a capacity per hour, so a single bridge or pass limits how many units beyond it can be fed. Convoy units boost capacity and range off the rail head.
- **Range:** a unit is *in supply* if connected to a source through nodes its side controls or contests within a hop limit. Out-of-supply units lose fuel (vehicles stop), then ammo (attack drops to 25%), then morale.
- **Fuel lines:** armor, aircraft and ships burn fuel while active. Refineries and ports are therefore high-value targets. Standing still costs little, which is part of why entrenched defence is cheap.
- **Interdiction:** bridges can be blown by engineers and rebuilt; roads can be cut by air or artillery for hours; passes can be mined. Cutting a single edge is often better than killing a stack.
- **Encirclement:** a force cut from supply for 12 game hours is "pocketed": morale falls, it can surrender below 10% morale.
- **Sea and air lines:** ports and airlifts can bypass land edges at a cost. A blockade of a port stops its flow.
- **Three stocks per unit: Fuel, Ammo and Parts (Justin, 2026-12-01).** These replace the single supply value. Fuel burns with movement (already built); Ammo burns with firing at a rate set by unit type (artillery and missile units fast, infantry slow); Parts wear with hours moved and with damage taken. Out of Fuel: the unit stops. Out of Ammo: attack falls to 25%. Out of Parts: readiness drops and strength erodes slowly. Each shows as a thin bar on the counter only when low.
- **Depot stocks.** Depots, ports and airfields hold finite stocks of Fuel, Ammo and Parts, refilled from national materiel (11.1) and sent forward along the edge capacities above; trucks and convoys (7.1) can carry extra forward. Hitting a depot or the one pass in front of it is a real blow.
- **Special stores by count.** A few high-value stores are counted, not percentages: SAM interceptor reloads, precision munitions at airfields, sonobuoys. Everything else is Ammo %.

### 7.1 Transport and airlift

Added 2026-12-01 from Justin: "Foot patrols should be able to link up with transports to move quicker, same with loading onto a plane. Eventually I want to have paratroopers that can parachute. Most will just transport via like a C-17."

- **Who carries whom.** Trucks carry foot troops on roads. Transport helicopters carry foot troops and engineers anywhere they can land (not above their hover ceiling). Transport aircraft (a large military airlifter) carry foot troops, engineers, recon vehicles, trucks and armour, but only between airfields. APCs will carry their own infantry once they are in the roster (section 8.1).
- **Capacity in slots.** Foot troops take 1 slot, engineers and recon vehicles 2, trucks 3, armour 4. A truck column has 2 slots, a transport helicopter 2, a transport aircraft 8.
- **Loading time.** Loading and unloading take time and the carrier cannot move meanwhile: truck 10 min to load and 5 min to unload, helicopter 5 and 5, transport aircraft 30 and 30. A unit boards from within 1 km of a stopped carrier.
- **Loaded units.** While aboard, a unit moves with its carrier at the carrier's speed, cannot fight, sees nothing and cannot be spotted on its own. It shares the carrier's fate: whatever strength the carrier loses, the units inside lose too, and a carrier that is destroyed (a truck ambushed, an aircraft shot down by a SAM) takes everything inside with it. That risk is the price of speed.
- **Unloading** puts the units on the nearest road junction within 1.5 km, or on open ground if there is none.
- **Later: paratroopers.** Airborne units dropped from transport aircraft over any point without landing, scattered by wind and vulnerable while descending (roster G05). Not in the first transport chunk.

## 8. Unit roster

58 units at launch, each a formation (a battalion, a battery, a flight, a ship or a small group) with strength from 0 to 100%, experience, morale, fuel and ammo. A nation fields tens to a few hundred.

Stat columns:

- **Atk S/H/A/N:** damage per game minute at full strength against Soft (infantry, trucks, buildings), Hard (armor and vehicles), Air and Naval targets, before modifiers. This is the same class-matrix idea as V1, which Justin likes. Building and city damage uses the S and H values multiplied by a siege factor for artillery, bombers and missiles.
- **HP:** hit points of one formation.
- **Spd:** km per game hour on road (foot units on any terrain). Aircraft are km per hour in flight.
- **Rng:** weapon range in km. Air units list combat radius.
- **Sight:** own detection radius in km (radar units list radar range).
- **Cost:** purchase price in millions. **Upk:** upkeep per game day in thousands, at Ready readiness (section 11.2).
- **T:** tech tier 1 to 5.

### 8.0 Equipment and loadouts

Added 2026-12-01 (Justin: "I like the fact that you can add on different sensors and things to units to give them different abilities"; research in `docs/RESEARCH-COMMAND-MECHANICS.md`).

- **Module slots.** Ground units and ships have 1 or 2 slots. About 12 modules: recon mast, jammer, anti-drone kit, extra armour, mine plough, bridging kit, medic team, radio relay, decoy emitter, sonar array, point defence, extra fuel tanks. Each changes abilities (sight, signature, protection, a new action) and adds upkeep.
- **Fitting.** A module is fitted at a city with the right structure, costs money and materiel and takes game hours, like a refit (11.4). Removing one is quicker and refunds part of the cost.
- **Aircraft loadouts.** Each aircraft has 3 or 4 presets (Air-to-air, Strike, Anti-ship, Recon pod, Long range with tanks). A preset sets its S/H/A/N attack, combat radius and what it can find. Switching happens at an airfield that holds the stores and takes rearm time. No per-pylon editing.
- **Drones** have one payload slot: camera, jammer or strike. One drone type with a payload choice instead of three drone units.
- Generic role names only, never real model names. The AI picks modules and loadouts from its own fog-limited view of the enemy mix.
- **Built (chunk 3.4, `packages/sim/src/modules.ts`).** Slots: armour, destroyers and HQ units 2, other ground units and ships 1, aircraft, missiles, decoys and fixed sites none. Twelve modules with price, fitting hours and upkeep a day: Recon mast (sight +50 %, signature +10 %), Jammer (jams within 15 km on Active), Anti-drone kit (blast damage halved), Extra armour (defence +25 %, speed -10 %), Mine plough (off-road +25 %), Bridging kit (crosses blown bridges at a quarter speed), Medic team (+0.5 % strength an hour, morale falls 15 % slower), Radio relay (links within 40 km), Decoy emitter (sounds like a radar to enemy EW on Active), Sonar array (ships: submarines at twice the range), Point defence (ships: blast damage -60 %), Extra fuel tanks (range +40 %). Fitting needs a city, core city or military base the nation holds within 3 km (a port for ships), is paid at once, and the unit stays put until it is done; removing takes 1 hour and refunds half. Upkeep comes out of the treasury hourly. Aircraft loadouts: Fighter (Air-to-air, Strike, Recon pod with double sight, Long range) and Bomber (Strike, Anti-ship, Long range), each with Soft/Hard/Air/Naval attack for the air war; switching needs an airfield and takes 1 hour (fighter) or 2 (bomber). Not yet: drones (no drone unit in the roster yet) and the AI's choice (with the AI, Phase 5). Save version 16.

### 8.1 Ground, support and special

**Armies and transfers (Justin, 2026-12-01).** Units are grouped into armies (a group, or a company moving as one). Units can transfer between armies individually or as a company, at the same node, with a short regroup delay. Groups can also be split and merged.

**Organization hierarchy (Justin's "Guide to U.S. Army Units" chart, 2026-12-01).** Armies are built from the real echelon ladder. The chart's sizes are the seed values; the names of the echelons are generic role names, no real unit designations.

| Echelon | Made of | Typical size | Commander rank |
|---|---|---|---|
| Squad | 6 to 10 soldiers | 6 to 10 | Sergeant |
| Platoon | 3 to 4 squads | 18 to 50 | Second lieutenant |
| Company (battery, troop) | 3 to 4 platoons | 60 to 200 | Captain |
| Battalion | 3 to 5 companies | 100 to 1,000 | Lieutenant colonel |
| Brigade (regiment) | 3 to 5 battalions | 2,000 to 5,000 | Colonel or brigadier general |
| Division | about 3 brigades | 10,000 to 15,000 | Major general |
| Corps | 2 or more divisions | 20,000 to 45,000 | Lieutenant general |
| Field army | 2 or more corps | 50,000 and up | General |

How the game uses it:
- **Game unit = a platoon** (Justin, 2026-12-02). The playable unit is the **platoon** (one tank platoon, one rifle platoon, one battery, one flight); squads live inside it and are controlled one by one only in the compound view (Take command). A **company** (2 to 4 platoons) and a **battalion** (3 to 5 companies or platoons) are the two ways to combine platoons into one banner. A **division** is a tag every unit belongs to, set automatically by arm and changeable, used for group orders without merging anything physically. A **corps** is a settings record per domain (Land, Air, Sea, and Strategic once you own missiles). The player, as **Governor**, sets a policy per corps (section 16.4a). The brigade, regiment and field army rows are flavour only. Plan and options: `docs/MOVEMENT-AND-COMMAND.md`.
- **Transfers** move one element, or a whole company, between armies at the same node. Higher formations (brigade, division, corps, field army) are **named groupings** the player builds by stacking armies under a commander, with a regroup delay that grows with the echelon.
- **Grouping (Justin, 2026-12-02: "an easy way to group people and turn it into a company or a battalion"; chosen: all three).** (a) **Group button:** select elements by tap, drag box or Select all, press Group, pick Company or Battalion; the result is one banner with an automatic name and the echelon mark, and the sheet shows the echelon's size cap and refuses a mix that breaks it, saying why. (b) **Drag to merge:** drag one banner onto another at the same node; long-press a banner to split it back into companies. (c) **Form battalion** at a place: auto-picks the best matching idle elements there (for example 3 to 5 companies of one arm). Same node only, a short regroup delay that grows with the echelon, a commander assigned by rank, and brigades and above built by stacking battalions under a named commander. A mixed-arm battalion is allowed but flagged as slower with a weaker coordination bonus.
- **Commanders:** each formation has a commander whose rank follows the table. Commander quality (a small band) modifies cohesion, order delay and morale, and a lost commander is a shock. Rank is a label with an effect, never a pay-to-win lever.
- **Stack sizes:** the army size caps follow the table (for example a battalion up to about 1,000 personnel-equivalents). The strength shown on the map is the sum of its elements' combat strength after supply and morale, which is the same number used by auto-resolved battle strength and by the AI's perception of you (fog, section 6).
- **Army management (Justin, 2026-12-02; built 6.10a to 6.10c, `formations.ts`).** A battalion takes 2 to 5 companies or platoons. A **brigade** (2 to 5 whole battalions) is a command link: its battalions may be anywhere, it forms at once, and an order to any unit goes to all at the pace of the slowest. Division stays an automatic tag by arm. Groups show as one marker (count, strength, echelon mark); Members opens one group; seven or more loose units fold into a +N stack. Organise has Pick to link and Tidy up (`tidyPlan`, suggested at 12 or more loose units); the unit card has Link with another group. Aircraft and ships use the same echelons under their own names: Flight, Squadron, Wing and Flotilla, Squadron, Fleet.
- **Group spread (Justin, 2026-12-03: "adding people should increase the view and attack range… a radar should add a buff"; `packages/sim/src/spread.ts`, `GROUP_SPREAD`).** Sight +5 % per other member within 4 km (cap +50 %), direct-fire reach +3 % per member (cap +30 %); a recon vehicle, sensor team, mobile or ground radar in the group adds +25 % sight and +10 % reach. It does not change indirect fire or anti-air reach.
- **Map banners:** the banner shows the echelon as a standard symbol (company, battalion, brigade, division and so on), the portrait of the lead element, health, and a strength number. Seen through fog, an enemy banner shows a coarse echelon size band, not exact numbers.
- **Battle strength:** combat is resolved between formations from element stats; larger echelons add a small coordination bonus (shared supply, artillery support, fewer command delays) and a real cost (a larger footprint to see and hit, slower to move), so mass is a choice, not an automatic win.

| ID | Unit | Atk S/H/A/N | HP | Spd | Rng | Sight | Cost | Upk | T | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| G01 | Militia battalion | 6/1/0/0 | 70 | 4 | 1 | 2 | 0.5 | 8 | 1 | cheap garrison; low morale |
| G02 | Line infantry | 10/2/1/0 | 100 | 4 | 1.5 | 2 | 1.0 | 15 | 1 | |
| G03 | Mountain infantry | 10/2/1/0 | 100 | 4 | 1.5 | 3 | 1.4 | 18 | 2 | halves hills and mountain penalties |
| G04 | Mechanized infantry | 12/6/2/0 | 140 | 45 | 2 | 3 | 3.0 | 40 | 2 | carries itself |
| G05 | Airborne battalion | 11/3/1/0 | 90 | 4 | 1.5 | 3 | 2.0 | 25 | 2 | air-dropped by transport aircraft |
| G06 | Marine battalion | 11/3/1/2 | 100 | 4 | 1.5 | 3 | 1.8 | 24 | 2 | amphibious landings |
| G07 | Special forces | 9/3/0/0 | 60 | 5 | 1.5 | 6 | 3.0 | 30 | 3 | low signature; raids, sabotage, designate targets |
| G08 | Combat engineers | 4/1/0/0 | 70 | 4 | 1 | 2 | 1.2 | 14 | 1 | build and blow bridges, mines, forts, repair roads |
| G09 | Scout team | 2/0/0/0 | 30 | 6 | 1 | 8 | 0.3 | 5 | 1 | lowest signature |
| G10 | Recon vehicle | 5/2/0/0 | 70 | 70 | 3 | 12 | 1.6 | 20 | 2 | |
| G11 | Supply convoy | 0/0/0/0 | 60 | 50 | 0 | 2 | 0.8 | 12 | 1 | raises edge capacity, carries stock |
| G12 | Reconstruction brigade | 0/0/0/0 | 80 | 30 | 0 | 2 | 0.9 | 16 | 2 | repairs city and road damage |
| A01 | Light tank | 7/9/0/0 | 110 | 50 | 3 | 3 | 3.5 | 30 | 1 | |
| A02 | Main battle tank | 10/16/0/0 | 180 | 40 | 3.5 | 3 | 7.0 | 55 | 2 | |
| A03 | Advanced MBT | 13/22/0/0 | 220 | 42 | 4 | 4 | 14 | 85 | 4 | thermal sights |
| A04 | Tank destroyer | 3/20/0/0 | 120 | 55 | 4 | 3 | 5.0 | 40 | 2 | |
| A05 | Anti-tank team | 2/12/0/0 | 50 | 4 | 2 | 2 | 0.8 | 8 | 1 | |
| A06 | Mortar team | 9/1/0/0 | 40 | 4 | 5 | 2 | 0.6 | 9 | 1 | indirect |
| A07 | Towed howitzer | 14/5/0/0 | 50 | 15 | 25 | 2 | 1.8 | 20 | 1 | indirect, needs a spotter |
| A08 | Self-propelled howitzer | 18/7/0/0 | 80 | 40 | 35 | 3 | 4.0 | 45 | 2 | shoot and scoot |
| A09 | Rocket artillery (MLRS) | 24/8/0/0 | 60 | 45 | 70 | 3 | 6.0 | 55 | 3 | large siege factor |

**Built (build plan chunk 2, wave 1, `packages/sim/src/arms.ts`).** Five new kinds after index 21: Anti-tank team (22, about 6M, hits armour six times as hard and soft targets at 0.4), Mortar team (23, 5M, indirect 5 km), Towed howitzer (24, 15M, indirect 25 km), MANPADS team (25, 4M, shoots aircraft below 3,500 m within 4 km) and Mobile AA gun (26, 18M, below 4,500 m within 5 km; unlocked by Air defence). Indirect fire needs a fresh classified contact (a spotter) and does half damage against armour; direct fire between kinds uses a Soft/Hard multiplier table (`VS`). The Mobile radar waits for the sensors thread.

**Built (build plan wave 3, ground, `packages/sim/src/arms.ts`).** Four kinds after the wave 2 aircraft: Light tank (33, about 15M, no tech), Heavy tank (34, 39M, Heavy armour tech), Self-propelled howitzer (35, 33M, 35 km) and Rocket artillery (36, 45M, 70 km), both needing the Long-range fires tech. Indirect guns need a spotter; the howitzers and rockets also wear down the integrity of enemy places when a friendly unit stands within 8 km of the place (towed 0.3, self-propelled 0.6, rockets 1.0 per sweep).

**Built (build plan wave 3, ships and missile defence, `navy.ts`, `missiledef.ts`).** Corvette (37), Frigate (38, Surface escorts tech), Cruiser (39, Heavy surface ships tech): ships may hit land within range (12, 25 and 40 km), needing a spotter at Classified or better, with armour taking half and places losing integrity. Anti-missile battery (40, Missile defence tech): each sweep it has a 20 percent chance to destroy a cruise missile within 15 km, about 60 percent over a pass, using ammo; it cannot touch aircraft. Coastal missiles (41, Coastal defence tech): hit spotted ships out to 60 km, never land.

### 8.2 Air defence, radar and electronic warfare

| ID | Unit | Atk S/H/A/N | HP | Spd | Rng | Sight | Cost | Upk | T | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| D01 | MANPADS team | 0/0/6/0 | 30 | 4 | 4 | 3 | 0.4 | 6 | 1 | |
| D02 | Self-propelled AA gun | 2/2/10/0 | 80 | 45 | 5 | 6 | 2.2 | 24 | 2 | escorts columns |
| D03 | SAM battery, short range | 0/0/22/0 | 70 | 40 | 25 | 30 | 6.0 | 40 | 3 | |
| D04 | SAM battery, long range | 0/0/30/0 | 90 | 25 | 120 | 200 | 22 | 90 | 4 | strategic cover, slow to relocate |
| D05 | Anti-missile battery | 0/0/12/0 | 90 | 20 | 150 | 300 | 60 | 140 | 4 | 60% intercept vs missiles |
| D06 | Ground radar station (fixed) | 0/0/0/0 | 50 | 10 | 0 | 120 | 8 | 25 | 2 | emits, can be located |
| D07 | Early warning radar | 0/0/0/0 | 80 | 0 | 0 | 400 | 30 | 40 | 4 | fixed site, large signature |
| D08 | Electronic warfare unit | 0/0/0/0 | 60 | 35 | 40 | 40 | 12 | 30 | 3 | halves enemy sensors in radius |

### 8.3 Air

Speed is km per hour, Rng is combat radius, aircraft operate from airfields with sortie limits and need fuel.

| ID | Unit | Atk S/H/A/N | HP | Spd | Rng | Sight | Cost | Upk | T | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| F01 | Scout helicopter | 3/1/2/0 | 50 | 220 | 250 | 12 | 5 | 30 | 2 | |
| F02 | Attack helicopter | 14/20/3/4 | 90 | 250 | 300 | 8 | 18 | 55 | 3 | vulnerable to MANPADS and SAMs |
| F03 | Transport helicopter | 0/0/0/0 | 70 | 240 | 400 | 6 | 12 | 30 | 2 | lifts one battalion |
| F04 | Fighter (interceptor) | 0/0/24/0 | 70 | 1800 | 600 | 150 | 28 | 70 | 3 | air superiority |
| F05 | Multirole fighter | 10/10/18/6 | 80 | 1700 | 800 | 120 | 38 | 85 | 4 | |
| F06 | Stealth fighter | 14/14/32/8 | 85 | 1700 | 1000 | 150 | 95 | 200 | 5 | halves enemy detection chance |
| F07 | Close air support jet | 18/16/4/4 | 70 | 700 | 500 | 15 | 24 | 65 | 3 | |
| F08 | Strike bomber | 20/18/0/10 | 90 | 1000 | 900 | 20 | 45 | 110 | 3 | large siege factor |
| F09 | Strategic bomber | 30/20/0/20 | 140 | 900 | 3000 | 20 | 160 | 380 | 5 | can carry nuclear weapons |
| F10 | AWACS | 0/0/0/0 | 100 | 800 | 1500 | 400 | 120 | 260 | 4 | needs escort |
| F11 | Reconnaissance aircraft | 0/0/0/0 | 60 | 900 | 1200 | 60 | 30 | 60 | 3 | |
| F12 | Transport aircraft | 0/0/0/0 | 120 | 700 | 3000 | 8 | 40 | 70 | 3 | lifts three battalions or supply |
| F13 | Reconnaissance drone | 0/0/0/0 | 20 | 150 | 300 | 25 | 1.5 | 4 | 3 | low signature |
| F14 | Armed drone | 8/10/0/3 | 40 | 220 | 800 | 20 | 6 | 14 | 4 | |
| F15 | Loitering munition swarm | 15/12/0/0 | 20 | 150 | 150 | 8 | 1.2 | 2 | 4 | single use |

**Built (build plan wave 2, `packages/sim/src/airwar.ts`, loadouts in `modules.ts`).** Three aircraft after the sensors kinds: Attack helicopter (30, about 41M; Anti-armour and Support loadouts; hover limits like the transport helicopter; takes 1.5 times anti-air damage), Multirole fighter (31, 38M; Air-to-air, Strike, Anti-ship) and Close air support jet (32, 24M; Close support, Anti-armour). Attack aviation unlocks the helicopter and the jet; Multirole aircraft (needs Attack aviation) unlocks the fighter. Recon drone, surveillance aircraft, mobile radar and anti-radar loadouts belong to the sensors thread.

### 8.4 Sea

Naval units are based at ports and consume fuel.

| ID | Unit | Atk S/H/A/N | HP | Spd | Rng | Sight | Cost | Upk | T | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| N01 | Patrol boat | 4/0/2/5 | 60 | 55 | 25 | 12 | 6 | 16 | 1 | coastal and lake duty |
| N02 | Corvette | 5/2/6/10 | 90 | 50 | 40 | 20 | 14 | 30 | 2 | |
| N03 | Frigate | 6/3/12/14 | 140 | 55 | 60 | 40 | 28 | 55 | 3 | escort |
| N04 | Destroyer | 10/5/22/20 | 200 | 60 | 120 | 120 | 70 | 140 | 4 | |
| N05 | Cruiser | 16/8/30/26 | 300 | 55 | 200 | 180 | 150 | 280 | 5 | shore bombardment |
| N06 | Attack submarine | 0/0/0/32 | 120 | 35 | 150 | 20 | 90 | 120 | 4 | stealth, sonar |
| N07 | Amphibious assault ship | 3/2/6/2 | 250 | 40 | 40 | 20 | 120 | 160 | 4 | carries three battalions |
| N08 | Aircraft carrier | 0/0/12/12 | 600 | 55 | 40 | 200 | 1800 | 1200 | 5 | 12 aircraft |
| N09 | Mine warfare vessel | 0/0/0/3 | 70 | 35 | 10 | 10 | 14 | 22 | 2 | lays and clears mines |

### 8.5 Missiles and strategic

| ID | Unit | Atk S/H/A/N | HP | Spd | Rng | Sight | Cost | Upk | T | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| M01 | Coastal defence missiles | 0/0/0/28 | 60 | 25 | 150 | 60 | 22 | 30 | 3 | |
| M02 | Tactical ballistic missiles | 30/24/0/12 | 70 | 35 | 300 | 6 | 28 | 40 | 4 | one salvo per 6 hours, hard to intercept |
| M03 | Land-attack cruise missiles | 28/20/0/10 | 70 | 35 | 500 | 6 | 40 | 55 | 4 | interceptable by SAM and fighters |
| M04 | Strategic missile silo | nuclear only | 300 | 0 | 9000 | 20 | 400 | 200 | 5 | needs a warhead, section 14 |
| M05 | Ballistic missile submarine | nuclear only | 220 | 35 | 9000 | 20 | 900 | 400 | 5 | survivable second strike |

### 8.6 Structures (built in cities, not units)

Structures are placed on each city's compound grid (section 16.7).

Barracks, motor pool, airfield (levels set aircraft capacity and bomber access), port (levels set ship size), depot, logistics hub, rail yard, radar site, factory, refinery, power plant, fortification, bunker, anti-air site, hospital, research lab, finance centre, counter-intelligence office, reconstruction yard, missile silo, and civil infrastructure. Level n costs n times the base and takes 1 + 0.6(n−1) times as long, as in V1. Fortifications are slow to build and cheap to hold; they make a node costly to take.

### 8.7 Research

Five branches: Ground, Air, Sea, Missiles and Air Defence, Intelligence and Economy. Tiers 1 to 5. Tier 1 is the starting modern kit. Each tech unlocks units or gives percentage bonuses (sight, speed, fuel use, build time, upkeep, interdiction resistance). One project at a time as in V1, with research points from labs and universities in big cities. Tier 5 (stealth fighter, cruiser, carrier, strategic bomber, silo, missile submarine, satellites) takes game days of research.

## 9. Combat resolution

Combat is auto-resolved from stats, terrain, supply and morale. The player gives orders and posture; they never aim shots.

### 9.1 Engagements

- Every tick, units are bucketed in a 2 km spatial hash. Hostile units within weapon range (or detection range for indirect fire) form a **contact cluster**.
- For each unit in a cluster, a target is chosen by priority: the matchup table (what it hurts most), what it has identified, and the standing rules of engagement. Hold fire never shoots first, return fire answers shots, free fire attacks anything identified.
- Damage per tick, per attacker against its target class:

```
dmg = Atk[class] × strength × dt × Kd × terrain × entrench × supply × morale × vision × air × frontage
```

  where `strength` is HP fraction to the 0.9 power, `dt` is the tick in minutes, `Kd` is a global tuning constant, and the modifiers are:

| Modifier | Range | Reason |
|---|---|---|
| terrain | 0.65 to 1.35 | defender cover or attacker exposure |
| entrench | 1.0 to 1.3 | armies standing still dig in for up to 60 game minutes, as in V1 |
| supply | 0.25 to 1.0 | out of ammo or fuel |
| morale | 0.5 to 1.2 | |
| vision | 0.4 to 1.5 | attacker sees the target and not the reverse gets the bonus; firing blind gets the penalty |
| air | 0.7 to 1.3 | air superiority above the node, friendly or hostile |
| frontage | 0.4 or 1.0 | each node and edge has a frontage; attackers past the limit contribute 40% |

- **Indirect fire and air strikes need a spotter.** Artillery, rockets, missiles and bombers hit a target only if some friendly sensor has it at Classified or better. Without that they can only suppress an area at low effect. Fog therefore changes combat directly.
- **Ignoring defences:** artillery, special forces and missiles ignore part of entrenchment and terrain (as `ign` did in V1).
- **Loss and recovery:** HP falls as strength falls. A fraction of losses are wounded and return at hospitals within a few days; the rest are permanent. Experience grows with surviving fights and lifts damage up to +20%.
- **Disabled systems (2026-12-01).** A damaging hit has a chance to disable one of Sensors, Weapons, Mobility or Comms for a few game hours, shown as a red icon on the counter and named in the battle report. Repair uses Parts and is faster in a friendly city. Ships and depots can suffer a rare magazine explosion.
  - **Built (chunk 3.1b, `packages/sim/src/systems.ts`).** Each sweep a unit that lost strength has a 0.3 % chance per point lost (at most 10 %) of losing one working system it has: Sensors (it sees only 1.5 km), Weapons (it does not fire; a SAM stops engaging), Mobility (it cannot move; never for aircraft) or Comms (its radio is out, so it holds its reports as if cut off). The battle report and a toast name the system. Repair takes 3 game hours of work per system, one at a time (Mobility first), twice as fast within 15 km of a place the nation holds, and uses 3 % Parts an hour; with no Parts it stops. The unit card lists each system out with the time left, and the marker gets a red square. The magazine explosion is not built yet. Save version 15.


**Battles in rounds (Justin, 2026-12-03; built in `packages/sim/src/rounds.ts`, `combat.ts`).** Meeting an enemy forces a fight. Contact is checked every sweep (30 game seconds) and puts both sides in the **Engaged** state: they hold their ground and keep their route for later. Damage lands once per battle round, every **15 game minutes** (`ROUND_TICKS` 150), on each battle's own clock (first round 15 minutes after contact), with the maths above worked out twice per round and averaged so a dying unit does not fire at full strength for the whole round. A unit that joins late deals and takes a share of its first round. A unit breaks off by **Withdraw** or automatically at round end when it is broken or under its Fall back percent on the losing side; it drives to the nearest own depot or place and cannot be pinned again for one round. Health bars sit under map markers, with a battle badge and card. Still per sweep: aircraft, SAMs, indirect fire, ship shelling, missiles and coastal fire. Open: engagement ignores war status (units of two peaceful nations within 3 km fight), and there is no rest rule for units that fled.

**Attack orders (Justin, 2026-12-03; built in `intent.ts`, `reach.ts`, `placefire.ts`).** Every unit has a sight and an attack range (shown as a ring). Attack = pick a friendly unit, Attack, then an enemy unit (a contact your nation holds, followed by its last sighting, never ground truth) or an enemy place, compound or structure. Units stop at their attack range (`stopRange`: 90 % of reach for guns beyond 3 km, 80 % of 3 km for direct-fire troops) and fire. A ready direct-fire unit within 3 km of an enemy place it is ordered to attack wears its Integrity down (`PLACE_INTEGRITY_K` 2) and damages compound structures by area (`STRUCTURE_K` 8); this needs war, ammo, working weapons and Fire at will. Artillery shells places through `siegeFire` with a spotter within 8 km. The mark ends when the place changes hands, at peace, or when a hunted contact has been gone an hour. **Groups move, attack and take damage as one:** members within 4 km (`GROUP_M`) of a comrade in contact join the fight and add their fire, and the hits the group takes are pooled over its members in the fight (`shareDamage`). The artillery **Target** order (`fireAt`) picks which spotted enemy the guns shoot; while it is out of reach or unseen the guns shoot other things. Damage stays deterministic; retreat stays as above.

### 9.2 Morale and retreat

Morale falls with damage taken, supply loss, encirclement, enemy air superiority and sight of overwhelming force. It rises with rest, supply and being in a friendly city. Below 25% a unit retreats along its supply line. A pocketed unit at 10% surrenders. Surrender is logged and the prisoners count in the peace talks.

### 9.3 Air combat

Aircraft fly sorties from airfields with a sortie limit and refit time. Missions: patrol (CAP), escort, strike, close support, recon, interdiction, transport. Air superiority is contested per airspace cell using fighters' A-values, radar cover and SAM presence; the side with more cover gets the air modifier over that cell's nodes. Bomber losses come from fighters and SAMs along the route, so planning a route around known air defence is part of the game.

- **Built (build plan chunk 1, `packages/sim/src/airwar.ts`).** Armed aircraft (fighter, bomber) read the attack numbers of their loadout against Soft, Hard, Air and Naval targets, once per combat sweep, while airborne. Air-to-air reaches 40 km; strikes need the aircraft within 4 km of a target the side holds a fresh contact on (a mere blip takes a fifth). Bombers also wear down the integrity of enemy places they overfly. Counters: fighters kill bombers, SAM batteries and anti-air sites in held places shoot aircraft, and helicopters take 1.5 times the damage from every anti-air source. Plan: `docs/BUILD-PLAN-VEHICLE-WAVES.md`.


**Sorties (Justin, 2026-12-03; built in `packages/sim/src/sortie.ts`, plan in the project files `design/air-and-naval-plan.md`).** Aircraft are based at airfields and sortie; refuelling and rearming happen only at home. Home base capacity: airfield 4, military base 8, Air base structure +6/12/20; helicopters and drones any held place (2). There are **no unit caps**: crowded bases refit at half speed. States Parked, Taking off (10 min, 5 on Alert), On mission, Returning, Landing (10 min). Missions Fly, Patrol (up to 3 air-to-air passes 5 minutes apart), Strike (one pass on a seen contact or an enemy place), Close air support (over an own ground unit within 6 km, one strike pass per battle round of that unit, troops in contact are the spotters), Intercept (one pass on one seen enemy aircraft), Escort (follows an own aircraft; escorted aircraft take 30 % less from enemy aircraft), Return to base and Rebase. Fuel burns in flight with a Bingo line; a dry aircraft is lost. Altitude bands Low, Medium, High (fuel x1.3/1/0.85, strike x1/1/0.8, SAMs see Low only inside 20 km). The runway slows under 50 Integrity and shuts under 20. A strike on a place hits Integrity, compound structures, troops, parked aircraft (shelters at Air base 3 halve that) and docked ships; **Aim at** (Whole place, Air defence first at 70 %, Runway and hangars, Harbour) needs the place identified at the time of the order. Transports burn fuel by distance and refuel only at bases (`airlift.ts`). Open: SEAD as its own mission, a flares module.

### 9.4 Naval

Ships fight in sea cells by the same engagement rule with sea sensors. Submarines are detected by sonar from ships and patrol aircraft with a probability that falls with depth. Ships can bombard coastal nodes, escort convoys, blockade ports and carry troops. They cannot capture.


**Harbours and ship ranges (Justin, 2026-12-03; built in `packages/sim/src/harbour.ts`, `nav.ts`).** Ships sail anywhere on water. Their sight and reach are large but well short of an AWACS, so a ship still needs air or radar cover to see far; all ship ranges sit in one table, `SHIP_RANGES`, for Justin to tune in testing. Harbour level (port 1, Shipyard up to 3) gives 4 berths a level; ships dock within 22 km, refuel at any harbour and rearm and repair by level (1 small ships, 2 destroyer and frigate, 3 cruiser and submarine). Ships burn fuel at sea and head home under 12 %. Orders Bombard, Blockade (taxes x0.5 and no refits in the blockaded port) and Return to port. Ship-to-ship fights come in waves, the 15-minute rounds; past 12 km ships fire only at fresh contacts. Naval play is tested on the Gulf for now; carriers, oilers, sealift and the submarine's Lie in wait come later.

### 9.5 Missiles

Missiles are launched from a battery at a visible, identified target in range. Interception: SAMs, fighters and destroyers each roll against the salvo, and the anti-missile battery has a 60% defence. Survivors hit once. A hit damages the target and can reduce structure levels in the node.

### 9.6 Targets, cities and captured territory

Node capture, damage and rebuild are in section 10.

**Claiming ground and field works (Justin, 2026-12-02).** Ownership comes only from places you capture or buy (holding a state claims its places). Walking across land never claims it. Counties show control share by shading. Engineers, with a truck for supply, build field works on land you hold: observation post, radar site, relay, field depot, repair of bridges and roads. They take hours scaled by engineers present, cost money and parts, are fragile, show on enemy radar once active, need supply and do not become last stands. Outposts extend sight and supply but never ownership or taxes, and the AI reads them as a build-up for provocation. Drawn zones with standing orders are later, if needed.

**Occupation, unrest and garrisons (Justin, 2026-12-02; planned, chunk 6.7).** Moving troops into an enemy place and winning it makes it yours. Capture time scales with tier (Town 1 h, City 2 h, Core city 4 h; walled compounds still fall only to an assault). A taken place is **Unsettled**: its taxes, buildings, supply, sight and buffs work for you at once, taxes at 50 percent, and it carries an **Unrest** meter from 0 to 100 (start 40, lower when the locals like you). Each place has a **Required presence** of ground troops standing within 2.5 km (Town about 25 strength, City 75, Core city 150, base or airfield 50, up to 50 percent more when locals dislike you). At or above it Unrest falls 3 an hour; below it Unrest rises 2 an hour, 5 with nobody there (this replaces the flat 24 hour revolt rule). At 75 an Inbox warning; at 100 the place rises, the garrison takes losses and the place returns to its first owner. Unrest 20 or less for a game day makes it **Secured** (taxes 100 percent, labs and training resume). The Occupy order asks how many troops stay (All, Half, Required only, None). The AI follows the same rules. See `docs/MOVEMENT-AND-COMMAND.md` section 4.

## 10. Cities, damage and rebuilding

City importance is tiered (Core, mid city, small town, plus ports, airfields and bases in the build; one national capital among the Core cities) as set out in section 16.7. Base-level combat (the last stand inside a compound) is also in 16.7 and chunk 4B.7; this section covers what happens to the node after it.

- Each city node has **Population**, **Integrity** (0 to 100) and **Output** (cash, manpower, production, supply capacity, research), and Output scales with Integrity.
- Damage is the sum of fire in and around the node: artillery, bombs, missiles and shell hits scaled by building density. A short skirmish at the edge does little; a week-long siege leaves a ruin.
- A node under siege cannot train, build or repair, as in V1.
- On capture the node enters **Occupation:** Output at 40%, unrest from the original owner's culture and the damage, capture-time modifiers from fortifications and being a home node. Unrest triggers uprisings if the garrison is thin.
- **Rebuilding:** Integrity recovers at a rate set by reconstruction brigades and yards present plus money. Recovery cost is damage × city value; full restoration of a heavily bombed city takes game days and real money. The rebuild time is a deliberate brake on conquest: taking a city is easy next to making it pay.
- A captured city rebuilt by the captor eventually reaches full Output and stops being restless; leaving ruins invites revolt and a call for restoration by the original state.
- War crimes mean nothing mechanical here beyond infamy: heavy civilian damage raises **Infamy**, which hurts opinion with every nation (section 13.2).

**Captured cities: annex or puppet (Justin, 2026-12-01: both).** After taking a city or state the captor chooses:
- **Annex:** the population becomes yours. Full Output once rebuilt, but unrest is high and stays high while locals dislike you, and the original nation can call for restoration.
- **Puppet state:** the territory keeps its own government and pays **tribute** (a share of its Output) and gives access, with limited autonomy. Lower yield, much lower unrest and risk of revolt, and it can be turned into a buffer or an ally.
- Which is safer depends on **local opinion** (section 13.4a): a hostile population makes annexation fragile and a puppet the safer choice, a friendly one makes annexation cheap. The Intent and unrest readouts explain the numbers. The choice can be changed later at a cost (a puppet can be annexed, an annexed city can be released).

## 11. Economy

### 11.1 Resources

| Resource | Source | Use |
|---|---|---|
| Money | city taxes, trade, market sales, tribute, aid, loans | purchase, upkeep, rebuild, research, intelligence, diplomacy |
| Manpower | population × mobilization level | training |
| Food | farmland, ports | supports manpower growth and stability; shortage causes unrest |
| Fuel | refineries, imports | vehicle, air and naval activity |
| Materiel | factories | ammunition and spares; consumed in fighting and building |
| Strategic materials | specific cities and imports | tier 4 and 5 units and tech |
| Industry | factories, power, infrastructure | production queue capacity per day |
| Research points | labs, capital | techs |

Money is the usual limit, as in V1. Fuel and Materiel become the limit in long wars, which is when a blockade or a refinery strike matters.

### 11.2 Upkeep and readiness

Units cost upkeep, scaled by readiness:

| Readiness | Upkeep factor | Effects |
|---|---|---|
| Reserve | 0.25 | slow to activate (hours), cheap, invisible to most enemy sensors |
| Ready | 1.0 | normal posture |
| Alert | 1.6 | full speed, visible activity, civilian morale cost |
| Combat | 2.2 | fuel and materiel consumed at full rate |

**Built in 4.1 (defaults, open to Justin's changes).** `packages/sim/src/economy.ts`. Readiness is per unit (the army setting comes with armies). Reserve units will not move and need 4 game hours to wake; visibility factors are Reserve 0.5, Ready 1, Alert 1.25, Combat 1.4; Combat burns 25 % more fuel. Base upkeep per unit kind is in `UNIT_UPKEEP` (millions per game day, 0.2 for a decoy to 8 for AWACS), module upkeep is added. Taxes: $0.02M a day per thousand people in a city or town, flat $1.5M per port and $0.5M per airfield, scaled by Integrity and (0.6 + 0.4 x local reputation); occupied places pay nothing. Tax rate steps 50, 75, 100, 125, 150 %: income scales with it, and at each place held the locals' view falls 0.1 an hour per 1.0 above 100 % (rises at 60 % of that below). Settlement is hourly. Bankruptcy: when the treasury cannot cover a bill it stays at zero and the nation is "broke"; while broke Alert and Combat are cancelled and refused, and morale falls 1 an hour toward 30 until the books balance again. Only nations with a treasury are on the books. The daily ledger (`ledgerOf`) is derived, so it always matches what the hour settles. Not yet: manpower and mobilization (arrive with production in 4.2), civilian morale cost of Alert, readiness feeding the AI's threat reading (Phase 5).

Readiness is a per-army setting, not a global one, so a border army can be on Alert while the interior sleeps. It also feeds deterrence: higher readiness is more visible (section 12).


**Bankruptcy (2026-12-03, `economy.ts`).** The treasury never goes below zero and there are no loans. Unpaid bills cancel Alert, drain morale to 30, slow every unit 2 % per broke hour down to half speed, and after 7 game days (168 straight broke hours) disband one unit a day, lowest morale first.

### 11.3 Raising money

Justin: money comes from taxes, buildings and trading, with no real-money purchases:

- **Upgrades:** finance centres, ports, industry, power and infrastructure raise Output. Upgrading is the long-term investment path.
- **Trade:** the V1 market (price index, depth, fee) for fuel, materiel and strategic materials, plus **trade pacts and routes** between nations (shared with ports and rail), and tribute from client states. Trading with an enemy is allowed in peace and stopped in war or under sanctions.
- **Taxes:** from city Output scaled by Integrity and local opinion, with a tax-rate setting per state (high taxes raise money and anger locals).
- **Loans** are not part of V2.0. Justin's sources of money are taxes, buildings and trading only. War bonds could come later if wanted.
- **Missions:** V1's missions continue (resource and research rewards only).

No premium currency and no purchases with real money.

**Built in 4.2a (defaults, open to Justin's changes).** `packages/sim/src/production.ts`. Seven structures: Barracks, Motor pool, Air base, Shipyard, Missile works (producers), Factory (+25 % production speed per level in that place) and Finance centre (+20 % taxes per level). Which a place can host depends on its tier (core city: all but Shipyard; city: Barracks, Motor pool, Factory, Finance; town: Barracks, Finance; airfield: Air base; port: Shipyard; base: Barracks, Motor pool, Missile works) and sets the top level (core 3, city 2, town 1, airfield 3, port 3, base 2). Level n costs n times the base and takes 1 + 0.6 (n-1) times as long. One structure builds at a time per place; each producing structure has its own queue of 5. `NEEDS` maps each unit kind to a structure and level (bombers Air base 2, AWACS Air base 3, destroyers Shipyard 2, submarines Shipyard 3). A unit costs fifteen days of its upkeep, takes `BUILD_HOURS` game hours at level 1 (a foot patrol 2, armour 8, a fighter 12, a destroyer 36) and 20 % less per extra structure level. Money is paid up front, a cancelled unit refunds half. Work pauses while troops are taking the place or while the nation is broke. A nation's core cities start with level 1 Barracks, Motor pool, Factory and Finance centre when it takes the state. Research (4.2b) is still to come.

**Built in 4.2b (defaults).** `packages/sim/src/research.ts`. Five branches (Ground, Air, Sea, Missiles and air defence, Intelligence and economy), 15 techs at tiers 2 to 4 to start with (tier 1 is the starting kit; tier 5 comes with the late units). One project at a time, a prerequisite where listed. Points per game hour: 1.5 for each core city and 2 for each Research lab level (labs go in core cities and cities, $70M, 10 h). Techs cost 60, 150 or 300 points. A tech either unlocks units (SAM and radar, transport aircraft, bombers, AWACS, destroyers, submarines, cruise missiles, special forces, EW teams) or gives a bonus: fuel use -15 %, speed +10 %, build time -15 %, upkeep -10 %, taxes +10 %, sight +10 %. Nobody earns points while broke. Not yet: combat bonuses, tier 5, losing progress with the capital.

**Pack note (2026-12-02).** mappack-9 keeps only whole military bases (gates and ranges are filtered out); Fort Cavazos should now appear as one base.

**Built in 4.3 (defaults).** `market.ts`: depot stock (Fuel, Ammo, Parts, Rations) is bought and sold for money at a depot you hold. The price index of each stock falls by a factor of e for every 800 points sold and rises the same way when bought (clamped 0.3 to 3, drifting back 3 % an hour), with a 10 % fee; base prices are $0.2M, 0.3M, 0.4M and 0.12M a point. The tax rate and its effect on local opinion were built in 4.1. `missions.ts`: up to three missions per nation (hold more places, field more units, raise structure levels, finish research), progress measured against a base taken when offered, rewards are money only (15, 10, 25 and 40 $M per step), a new one an hour after one is finished, Skip pauses for two hours. Not yet: trade pacts and routes between nations (they arrive with diplomacy in Phase 5), sanctions, selling to other nations.


**Market demand (2026-12-03, `market.ts`).** The index drifts towards a demand target (each stock on its own cycle of about two weeks, plus or minus 25 %), and every computer nation buys or sells 60 points per six-hour block. The fee is 10 % each way, so a round trip always loses. Depots restock 30 points an hour of each stock, and the trade sheet shows how much can be sold above 1,000 kept for your units.

### 11.4 Production

Units are built at cities that have the right structure. A production order consumes Industry points over time plus money, manpower and materiel up front. Units can be upgraded in place (refit) at a discount. Cities under siege cannot produce.

**Real hours, per-factory queues (Justin, 2026-12-01).** At 1:1 production takes real hours (see the duration targets in section 4). Each factory (structure) has its own queue, so a city with several factories builds in parallel. The speed controls and Skip to next event exist to compress the waiting.


**Queues, slots and empty starts (Justin, 2026-12-03; built in `production.ts`, `places.ts`).** Build and Units have separate queues. Starting compounds, bases and core cities are **empty** (this replaces decision 40's partly built start). A first level of a single structure costs 40 % of the base price and a quarter of the base time, never more than 25 game minutes (a barracks $12M); level n costs (n - 0.6) times base and takes 1 + 0.6 (n - 1) times base hours. Each place keeps a build queue of 5 jobs, paid when queued, beside the unit lines; 1 build runs at a time, 2 at Command post level 2, 3 at level 4, and a structure never builds two of its own levels at once. Each producing structure's line holds 10 jobs and trains 3 at once (4 at Command post level 3, 5 at level 5). Cancelling a job that has not started refunds it in full; one under way refunds half. The world map shows each of your places' structures as a chip row (family colours, counts, a progress ring for the build under way); enemy places show nothing without scouting (section 6.3).

## 12. Nations, personalities and the deterrence model

### 12.1 Who the nations are

In the pilot region every state is a nation (11 states). In the 50-state game, states can merge into unions, split into free states and form blocs through play. The player picks a starting state (section 5.3a) and begins with the **capital plus a few cities and towns**. The home state is **safe**: no AI declares war on you while you remain inside it, for the opening-peace length set in the scenario, and its core nodes cannot be bought or subverted by others in that time. Everything beyond that is **unexplored**: you reveal and unlock other nodes (to buy, claim, ally with or attack) by exploring with scouts, recon units, radar and spies. The player can grow to hold several states. Each AI nation has a personality, a capital, a set of known borders, and its own knowledge picture.

### 12.2 Personalities

Every nation has six weights from 0 to 1. They are fixed for a game, with a little drift from events.

| Weight | Meaning |
|---|---|
| Aggression | appetite for conquest |
| Caution | aversion to uncertain odds |
| Greed | how much it values what a conquest yields |
| Honor | treaty reliability; reluctance to betray |
| Paranoia | sensitivity to growing neighbours and to the unknown |
| Pride | reaction to insults, ultimatums and humiliation |

Archetypes (a nation is an archetype plus random variation): **Hawk** (high aggression, low caution), **Opportunist** (high greed, medium caution, attacks the weak), **Fortress** (high caution and paranoia, defends and rarely attacks), **Diplomat** (high honor, low aggression, builds blocs), **Merchant** (greed through trade, avoids war that hurts trade), **Wildcard** (rolls extremes). V1's warmonger, opportunist, turtle, diplomat and builder map onto these.

### 12.3 Perception

Every AI nation computes a **Perceived Strength** of each neighbour from its own contact list and spies, never from the truth. It sums identified and classified units in a response radius (the area the neighbour can bring to bear within 24 game hours given roads and supply), weights them by estimated value and adds structures it has seen, then applies uncertainty:

```
low, high = estimate band from identification quality and age of contact
perceived = high − (1 − caution) × (high − low) × 0.5
```

So a fully cautious nation (caution 1) reads the high end of the band, and a fully reckless one (caution 0) reads the midpoint. This makes both showing and hiding meaningful: hidden strength looks like uncertainty, and uncertainty scares only cautious nations.

**Built in 5.1 (defaults, Claude's numbers).** Code is in `packages/sim/src/ai/` plus `nations.ts` and `capability.ts`.
- `knowledge.ts` is the single door between the AI and the world: it gathers the nation's own units and places, its own contact list and the public holder list, and nothing else. Everything else under `ai/` takes a `Knowledge` and a test checks that those files import nothing from the world. A second test proves it by behaviour: a large hidden build-up changes nothing a nation reads, while a visible one does.
- A contact's owner is known only once it is identified. An unidentified contact is attributed to the holder of the state under it; one inside the reader's own land is attributed to the nearest other nation's place (a guess, as a real analyst would make).
- Value of a unit is its price in millions (15 days of upkeep, the production cost: an armoured column $23M, a foot patrol $5M). Identified contacts count exactly, Classified ones as the range of their category, bare blips as the range from the cheapest unit to the 75th percentile. A decoy is priced as the armoured column it imitates, so decoys fool this reading until recon exposes them (5.5 handles exposure).
- Age: a contact's floor shrinks linearly to zero over 12 game hours (it may have left or been destroyed), its ceiling stays.
- Response radius: a contact counts if it can reach one of the reader's places (or its units, if it has no places) within 24 game hours at its road speed with a 1.3 detour factor; units that cannot move count only within 150 km.
- `perceived = high - (1 - caution) x (high - low) x 0.5` exactly as above. `ownPower / perceived` is the ratio of 12.4.
- Personalities are six weights (rounded to 0.01) from the archetype centre plus or minus 0.12, a pure function of the game seed, the nation and the archetype; Wildcard rolls each weight from 0.05 to 0.95. Drift from events stays within 0.2 of the starting weight. Needed ratio `0.7 + 2.4 x caution x (1 - aggression / 2)` gives about 1.0 Hawk, 1.45 Opportunist, 2.5 Fortress.
- The strategic think runs every 30 game minutes (300 ticks) and stores each nation's reading of every other nation for 5.2. Nations are made with the `nation` command and saved (save v21).
- The player's snapshot carries `capability`: the same reading from the player's own contacts (low and high, contacts seen, zero means no intelligence). It appears as the Neighbours card in Intel mode, the first piece of the threat meter of 12.6.

### 12.4 Attack utility

Each AI evaluates every neighbour at its strategic think (every 30 game minutes). Terms:

```
ρ          = ally-adjusted own power in reach  /  perceived power of target in its response radius
p_win      = sigmoid(k × (ln ρ − ln ρ_needed))          # ρ_needed from personality: Hawk 0.9, Opportunist 1.4, Fortress 2.5, ...
gain       = value of nodes it would take (population, industry, ports, capital bonus) × greed
revenge    = grudge from past wars and insults × pride
cost       = expected losses × (1 − p_win) + occupation burden + sanctions risk × (1 − honor)
fear_allies = Σ strength of target's allies and guarantors that would join, discounted by the AI's trust in their reliability
utility    = aggression × p_win × gain + revenge − cost × (0.5 + caution) − fear_allies
```

The AI declares war only when `utility` is above a personality threshold for several consecutive thinks (hysteresis), and not before the opening peace period of the scenario. If an attack is available but blocked by the threshold, the AI records a **near-miss** with the dominant blocking term, which feeds the player's deterrence ledger.

**What the player can do about each term:**

| Term | Player lever |
|---|---|
| ρ and p_win | visible forces in the AI's contact list; allies' presence; reduce what the AI can see of your weak spots |
| gain | fortify high-value nodes (cost goes up as defence rises), move the capital's wealth behind terrain |
| revenge | do not insult; pay tribute; return prisoners; honor treaties |
| cost | fortifications, bunkers, air defence raise expected losses |
| fear_allies | alliances, guarantees, basing agreements, joint exercises |
| p_win via perception | parades, alert level, decoys (risk: exposure), spies planted in the AI's networks to leak orders |

### 12.5 The escalation ladder

An AI does not jump from peace to war. Each step is visible to the player through the intel the player has, and each step gives a window to react. Minimum warning is about 12 real hours at 1:1 (so a player who checks in twice a day sees every step), scaled by personality (Hawks escalate faster, Diplomats slower).

1. **Cold:** nothing special.
2. **Tension:** opinion drifts down, propaganda text appears in the news feed, border patrols grow.
3. **Mobilization:** units shift to Alert and gather near the border; visible to your sensors if you have them there. Intent meter above 50.
4. **Ultimatum:** a demand with a deadline (tribute, territory, treaty, withdrawal). You can pay, concede, bargain, show force, or ignore it.
5. **Incident:** a limited border action or sabotage with deniable cause. A chance to de-escalate or answer in kind.
6. **War:** a formal declaration or an open attack, depending on honor.

At any step the AI can back down if its utility drops (for example because you show a convincing force at step 3), which is the successful-deterrence outcome. It does so with a log message the player sees.

**Built in 5.2 (defaults, Claude's numbers; tuning is open to Justin).** `ai/utility.ts`, `ai/ladder.ts`, `nations.ts`.
- Utility as in 12.4. Win chance is a sigmoid (steepness 2.5) of the log of own power over perceived power against the personality's needed ratio. Gain is (0.5 + greed) x the worth of the target's places / 40 (worth: core city 30, city 10, town 2, airfield 6, port 6, military base 12). Cost is 0.5 x (1 - win chance) + 0.25 x expected losses + occupation burden (0.1 x prize) + sanctions ((1 - honor) x 0.1), all times (0.5 + caution). Fear of allies is zero until treaties exist (5.4). Revenge is pride x grudge; grudge grows with incidents and wars and fades 0.01 per think.
- A nation that sees nothing of a target guesses a band from zero up to three times the worth of the places the target holds, so hiding strength reads as uncertainty: only cautious nations lean to the top of it.
- The bar utility must clear is 0.05 + 0.25 x caution + 0.15 x (1 - aggression): about 0.16 for a Hawk, 0.31 for an Opportunist, 0.36 for a Fortress.
- The ladder climbs one step per strategic think at most, after two thinks above the bar, with at least 3.6 game hours on every step scaled 0.85 (aggressive) to 1.3 (gentle): so Tension to War is never under 12 hours. Utility below 0.8 of the bar drops a step. Falling from Mobilization or higher is a stand-down and a ledger line; a calm nation that wanted the prize (aggression x win chance x gain over the bar) but was held back by costs records a near-miss, once a day per target. The blocker is whichever of forces, defences, allies, treaties or too-little-to-gain cost the most utility.
- Mobilization sets the nation's units to Alert (visible, costs upkeep). Ultimatum demands tribute of a quarter of the prize in millions (at least 5) with a 6 hour deadline: pay (`answer` command) and the climb resets with 2 days of calm; refuse or let it lapse and the ladder may go on. AI targets pay when their power over the demander's perceived power is below 0.5 + pride and they can afford it. Incident raises the target's grudge. War is recorded in `w.wars`; combat is unchanged (units of different owners always fight), the operational layer that acts on war comes in 5.3.
- Opening peace length (Justin, 2026-12-02): **14 days in the Guided start, 7 days in Standard, longer in other modes** (3 in Hardline, 30 in the peaceful sandbox), set by the game mode (section 15.3). There is also a **Provocation rule**: AI nations attack normally, or only when provoked (section 15.3).
- The opening peace (`peace` command, default 7 game days) keeps every AI at Cold. The demo map sets it to 2 hours when you place the first enemy unit, and makes the enemy an Opportunist computer nation, so the ladder can be watched at 60:1.
- Intent meter: 0, 25, 50, 70, 85, 100 at the start of each step, plus up to 90 % of the way to the next by how far utility is over the bar. Steps are public. Refined intent and the reasons (covets what you hold, sees your forces as weak, bears a grudge) need contacts on that nation. The Neighbours card in Intel mode shows capability, intent, reasons, any ultimatum with Pay and Refuse buttons, the deterrence ledger and the last news. Save version 22.
- Deterrence test (`ladder.test.ts`, 30 seeds of an Opportunist with 14 armoured columns against a player's 8): shown strength gets attacked 0 times, hidden strength 28 times; a Fortress rarely attacks either way; every war follows at least 12 hours of warning; showing force after mobilization makes the nation stand down with a ledger line.

### 12.6 Threat meter

For every neighbour, the interface shows:

- **Intent** (0 to 100): how close the AI is to attacking, from the utility and the ladder step.
- **Capability** (a low-to-high band): what you can see of what it could bring against you in 24 hours.
- **Reasons:** the top three drivers in plain words ("sees weak flank near Amarillo", "angry about your tariff", "ally Louisiana asked for help").
- **Your visibility to them:** how much of your strength they are probably seeing (a coarse indicator, honest because the player can see their sensors' coverage if they have intel on them).

The meter is as honest as the player's own intel. With no intel on a neighbour, the interface says "No intelligence" and offers a cheap way to get some (scout team, radar, spy), which makes intelligence the first purchase of a careful player.

### 12.7 Deterrence ledger

Every near-miss with a clear blocker becomes a ledger line: "Deterred Oklahoma (day 12): your 6 visible battalions near Gainesville". A running ledger and a streak counter turn quiet success into something the player can see and feel good about. It also feeds milestones.

### 12.8 Computer nations that actually do things

V1's lesson was that passive AI is "useless" in single-player. Therefore AI nations all work on the same loop as the player: build forces from a role list (garrison, field army, fleet, air wing, air defence), fortify by threat, research, trade, run intelligence, keep or break treaties, form blocs against hegemons, and fight wars with campaigns. Three layers:

- **Strategic (every 30 game minutes):** assessments, utility per neighbour, budget split, treaty actions, research choice, war aims.
- **Operational (every 5 game minutes):** theater commands, force allocation to fronts, supply planning, target selection, air and fleet missions.
- **Tactical (every tick, local):** unit behaviours in contact (hold, withdraw, counterattack, retreat to supply); reuses the same standing-order system as the player.

The AI plays by the same rules: same fog, same supply, same money. Difficulty changes AI **competence** (decision quality, reaction time, information accuracy), never its income or stock. Justin wants selectable difficulty and AI personalities plus a **sandbox tuning mode**: before or during a sandbox game, sliders set AI aggression, competence, personality mix per nation, starting resources and income multipliers for the player or for AIs. These are explicit player choices; a game that uses them is marked "Tuned" in the Chronicle and does not earn milestones.

**Built in 5.4a (defaults, Claude's numbers).** `ai/diplomacy.ts` (pure: opinion and the answer to a proposal, each with its reasons) and the treaty handling in `nations.ts`. Save version 23.
- Treaties: non-aggression pact, trade pact, alliance (public to everyone), and ceasefires. Commands `propose`, `reply` and `breakTreaty`. A computer nation answers at once with a reason (`REASONS`); a computer nation's offer to you waits 2 game hours (7200 ticks) for Accept or Decline.
- Opinion terms: treaty, common enemy (+15), old grudge, at war (-40), broke a treaty (-20 scaled by honor, for 10 days), neighbour friction, temperament, ladder pressure. The Neighbours card shows the total and every term where you have intelligence on that nation.
- Rules: no deal while at war (except a ceasefire, after 1 day of war; accepted when worn down, 10 days, or when the proposer is stronger), a deal needs half a day since the last one, none while it is climbing the ladder against you, an alliance needs a pact at least 3 days old, an opinion of 25 and a common cause. A known breaker is refused by nations with honor over 0.4.
- Effects: war breaks the treaties between the sides (the breaker is remembered; honorable nations pay more). Allies join a war against their ally's attacker. Allies' strength adds half to a nation's own power and a discounted share to a target's fear. A treaty costs the attacker `0.15 + 0.5 x honor` in the attack utility. Computer nations offer pacts now and then and ask for ceasefires when weary or losing.
- Not yet: restorations of fallen nations, war goals in peace talks, trade pact income, influence from spies and culture.

**Built in 5.4b (defaults, Claude's numbers).** `influence.ts` (pure) and the aid, union and hegemon rules. Save version 24.
- Influence (0 to 100, the player's pull over a computer nation): aid (each $1M gives 0.2, capped at 60, and it fades about 0.5 % every half hour), treaty (pact 5, trade 10, alliance 20), a shared enemy (+10) and a long alliance (up to +15 over 10 days). Every term is shown on the Neighbours card.
- Actions: Aid $10M, $25M or $50M (the money goes to that nation's treasury; no aid to a nation at war with you). A nation's own opinion of you gains a quarter of the aid points it received from you, so pacts get cheaper: that is the "cheaper treaties" effect.
- Peaceful union: at influence 80 or more and an alliance, a state of that nation joins you with its places (the nation keeps at least one state; the aid resets). The card shows an Unite button per state.
- Coalitions: a nation that holds over two fifths of the world's places (by place worth, from public holders) is a great power: others like it 12 points less, and any two nations that are not that power now count the great power as a common cause for an alliance. Computer nations offer each other alliances through the normal offer rule, so a runaway empire attracts a bloc.

**Built in 5.3 (defaults, Claude's numbers).** `ai/operations.ts` (pure: a Knowledge in, orders out) and `operate` in `nations.ts`. Runs every 5 game minutes per computer nation, at the start of a step so its commands are applied the same tick. Each order is checked with the same `buildWhy` and `trainWhy` the player's commands meet, so the AI has no free units, no free buildings and no negative treasury.
- Money: tax rate 125 % when the treasury is under $10M, back to 100 % over $120M; research is never idle (a tech picked by personality); it keeps a reserve of 15 plus 25 x caution million before spending on forces.
- Structures: the core city gets Barracks, Motor pool, Finance centre, Research lab, then level 2 of Barracks and Motor pool; cities get Barracks, Motor pool and Finance; bases Barracks and Motor pool; towns Barracks and Finance. One build per place at a time.
- Forces by role: garrison foot (2 at a core city, 1 at each city and base, plus 1 at any place within 120 km of an enemy or aim: fortify by threat), a field army of armour (2 + 8 x aggression, plus 4 when mobilized or at war), 1 recon, 1 engineer. It trains up to 2 of the largest shortage per pass, at most 6 in the queues, armour first when pressed.
- Garrison units keep their places (nearest free slot). The field army gathers at the rally node: the own place nearest to the nation it is climbing toward or fighting, else the core city. Field units get a 30 % fall-back order, and depots are placed at the rally node and the core city.
- At war the army marches on the nearest enemy place (richer places count for 500 m each) once at least 3 armoured columns are assembled and its strength, plus a quarter of the nation's, reaches 0.9 x the needed ratio x half the enemy's perceived strength (its own contact-based reading). A unit under 45 % strength turns back to the rally node. Capture, integrity and revolt are the existing place rules.
- Not yet: air and fleet missions, convoys of its own, choice of modules and loadouts, peace (wars last until 5.4 adds peace talks), difficulty-scaled competence. Strength does not heal by itself yet, so long wars grind both sides down and the economy refills them.
- Soak (`soak.test.ts`): three nations on three seeds for 8 game days in the test run (set `VITE_SOAK_DAYS=100` for the full run, about 1 minute): armies raised, no NaN, no negative treasuries, at least two seeds at war, deterministic, under 2 ms a tick. In 40 day runs places change hands and revolt back.

**Built in 5.5 (defaults, Claude's numbers).** `parade.ts` (constants), `paradeAt`, `setAlert` and `noticeDecoys` in `nations.ts`. Save version 25. Spies, Cover, Counterintel, incidents and decoy exposure by recon were built earlier (chunks 2.2 and spies); 5.5 joins them to the AI and adds parades and alert levels.
- Parade: a command at a held core city or city, one at a time, $3M, four game hours. Any nation with a unit within 30 km of the city, a contact of the paraded nation within 30 km of it, or a place of its own within 40 km sees it, and reads the nation as up to 30 % stronger, fading in a straight line to 1 as the parade ends. This feeds the same perceived-strength reading the attack utility uses, so a parade can tip a nation from attacking to backing down.
- Alert level: Normal, Elevated, Maximum set every awake unit of the nation to Ready, Alert or Combat (units in Reserve stay). It costs what those readiness levels already cost in upkeep; the civilian morale cost is not built.
- Decoy exposure: when a computer nation's contact list holds an Identified decoy of another nation (recon got within 35 % of its sight, as before), it remembers. The decoy's value is already the real (tiny) price once Identified, so it stops adding to the other nation's visible strength, and the other nation's word is held hollow for ten days: an opinion term "Your word is hollow" of up to -15, fading in a straight line. A news line says it.
- Not yet: computer nations parade, plant decoys or run spies of their own; leaks from planted agents into the AI's orders; the civilian morale cost of alert.


**AI field behaviour (Justin, 2026-12-03; built in `ai/operations.ts`, `nations.ts`, tests `aibehaviour.test.ts`).** All from the nation's own knowledge. **Scouts first:** recon goes to the nearest enemy place when the target is unseen; with no recon left the army may march blind only at 1.5 times the needed margin. **Capital first:** enemy contacts within 60 km of the core city bring every field unit home and stop the march. **Falls back when losing:** a column that sees 1.6 times its own local strength within 25 km falls back to the rally node. **Surprise attack:** when a climb reaches Ultimatum a nation may strike without one (chance 0.5 x aggression x (1 - honor), capped at 0.3, deterministic), never with a treaty, in provoked-only mode or for the Guided coach. **Merchant offers:** a Merchant-type nation offers a player with a depot 300 points of one stock at 90 % of the market price. **Calls for help:** a computer nation at war and not winning asks a human ally to join (Accept declares war, trust +10; Decline, trust -6). Difficulty still changes planning quality and build speed only, never income or stock.

**AI air and sea (built 2026-12-03, `ai/airsea.ts`).** Computer nations use aircraft and ships through the same orders as the player, each checked by the player's `why` rules and fed only by their own contacts. They build an Air base and a Shipyard, train fighters, strike aircraft and patrol boats, patrol over the capital when pressed, intercept, give close support, strike (cautious ones only near home, bold bombers on the nearest enemy place), bombard and blockade (never a trader), and send hurt ships home. At most 2 orders per 5-minute pass plus 2 intercepts, only with ready aircraft, and only with $120M to spare. Not yet: aimed strikes, escorts for its bombers, rebasing, and counting airfields and berths in perceived strength.

## 13. Diplomacy and influence

### 13.1 Instruments

Treaties: truce and ceasefire, non-aggression, access (transit), basing, trade pact, defence pact, alliance, guarantee of independence (a one-way promise), sanctions and embargo, tribute, vassalage and union. Alliances carry obligations: members called to arms can refuse and pay in opinion. V1's anti-spam rules (a pact must be old enough before an alliance) and breakups ("alliance without purpose") carry over.

Proposals (to and from AI): ceasefire, treaties, tribute demands, join-war invitations, ultimatums, requests for aid. The AI explains its answer ("Refuses: you are too strong near our border", "Accepts: common enemy Ohio").

### 13.2 Opinion

Opinion is a visible list of reasons as in V1, now including: Perceived strength and fear, Treaty ties, Common enemy, Border tension, Hegemon fear, Infamy, Broken promises, Bluff exposed, Spy incidents, Trade dependence, Grudge memory (decays), Great power rivalry and Alliance without purpose.

### 13.3 Peace and war goals

War has goals chosen at declaration (retaliation, border, conquest, regime change, humiliate). Peace talks use war score: nodes held, units destroyed, prisoners, damage. Terms can include ceding nodes, reparations, demilitarized zones, tribute, treaties and release of prisoners. A war without a goal ends only by surrender or ceasefire.

### 13.4 Influence ("the way you want")

Influence is a per-nation score of 0 to 100 representing the player's pull over that nation. It is built through trade dependence, aid, military presence by treaty, shared enemies, credible fear, culture and subversion by spies. It is spent on actions that change the other nation's choices:

- cheaper treaties and alliances, access and basing;
- persuasion on policies (join a war, drop an alliance, switch trade partners);
- coups and unrest in a rival;
- peaceful union of states: at 100 with the right conditions, a state may join the player's nation; the player then governs it with local priorities (a governor setting for taxes and mobilization).

So the player can hold several states by conquest, by union or by patient influence, and can choose to never fire a shot.

### 13.4a Local opinion, leaders and buying towns

- **Real leaders:** AI nations can be led by real leaders (Justin: fine). Leader names and portraits are display only; the personality archetype (section 12.2) is assigned by the design and never claims to describe a real person's conduct. A setting turns real names off for a generic title, and the doc recommends keeping a short in-game note that traits are fictional.
- **Local opinion:** every node has an opinion of its owner and of the candidates who could own it, from 0 to 100, shaped by tax rate, services and Integrity, culture and distance from the capital, military presence, past treatment (occupation, rebuild), trade ties, and your Influence there. It sets taxes, unrest, how hard a conquest is to hold, and whether a town accepts a sale.
- **Towns can be sold by their state.** A state may sell a town to you when its opinion of you and its budget needs justify it, the price follows population, Integrity and strategic value, and the **locals have a say**: a town whose people dislike you refuses or becomes restless after the sale, and a popular buyer gets a discount. You can also sell towns to others.
- **Releasing, trading and selling your own towns (Justin, 2026-12-02).** A town that is a liability (unhappy, costly to hold) can be **released** to its original state or a neighbour (free, a small opinion gain), **traded** for a town, money, a treaty or a supply deal, or **sold** as a low-key option that is only offered when the town is a liability. Justin would not sell a healthy town himself, so the sell button stays hidden on those. Core cities and the capital cannot be released, traded or sold. Each is logged in the Chronicle as a choice, not a failure.

### 13.5 Coalitions and the late game

Nations at war with a hegemon (more than about a quarter of the population in the region) ask neighbours to join. Hegemons attract coalitions. Restoration: occupied states can revolt and return as free states or as the original nation. No hard win condition is ever added.

**Calling on allies (Justin, 2026-12-01).** You can request help from an ally (join a war, send forces, lend access, share intel). The ally's **personality** decides the answer: a Diplomat or Builder tends to honour pacts and lend support, a Turtle gives defensive help only, an Opportunist helps if it gains and risks little, a Warmonger joins readily but expects a share. The reply always explains why (a "why" card), and refusals cost some opinion without ending the pact.


**Built 2026-12-03 (trust, ally help, ceasefire terms, player war; `ai/diplomacy.ts`, `nations.ts`, Hub Nations screen).**
- **Trust** (`w.trust`, a's trust in b, 0 to 100, start 50): +0.25 per 30 game minutes per pact or trade pact, +0.4 per alliance, drifting back to 50 without one. Breaking a treaty or attacking a partner drops trust with **every** nation: base 12 pact, 10 trade, 25 alliance; the victim x1.5, others x1, x0.5 at opinion 20+, x0.2 if allied with the breaker or at opinion 40+, all times (0.6 + 0.8 x honor). Under 30 a nation refuses new treaties; an alliance needs 60. Opinion gains a Trust term (trust - 50) / 4.
- **Alliances are public:** every nation's alliances are listed on the Nations screen.
- **Asking an ally for help** (`askAlly`, `helpAnswer`, 6 game hour cooldown): needs a score of 20 from friendship, trust, common cause, whose fault the war is, caution, enemy strength, other wars and honor, plus a **Bribe** (0.8 per $M, worth less to an honorable nation) or **Persuade** (influence / 4, more against a shared enemy). Computer nations that are not winning ask their allies after 12 hours of war.
- **Ceasefire terms** (`PeaceTerms {pay, give, take, treaty}`, `peaceAnswer`): money, places (worth x $2M; town 4, city 20) and a treaty (needs trust 30). A losing side gives more slack, a proud one less. Computer nations offer $25M when losing badly or ask $10M when winning big, only to a human.
- **Declaring war** (`declare` command): the player can declare war on any nation from its screen at any time. It is immediate (this replaces the ladder route in decision 55), breaks any treaty with the target at the usual trust cost, and without a treaty still costs 5 trust points with everyone before scaling. Allies follow through the usual rules. Not yet: a player ultimatum.

## 14. Nuclear weapons

Strategic nuclear weapons exist, and the game is designed so that using them is a serious decision with heavy consequences, not a win button.

- **Gating:** research tier 5, a silo or missile submarine or bomber, a warhead built with strategic materials and a long project. Nuclear nations are visible in the diplomatic screen.
- **Effect of use:** destroys most of the target city's Integrity and population in the blast zone, and leaves a **fallout zone** that denies movement and halves Output for game days, decaying slowly.
- **Diplomatic cost:** every nation gets a permanent "nuclear taboo" opinion penalty against the user, sanctions proposals and coalition invitations follow, and trade partners cancel pacts. Infamy jumps.
- **Deterrence:** nations with second-strike weapons deter each other; the AI's utility includes an explicit "retaliation by nuclear power" term. AI nations with weapons use them only when losing the capital, under existential threat, or when they are a Wildcard.
- **The player is allowed to do it**, because the sandbox rule says so, and the milestone log records it as a "Crossed the line" entry. There is no game-over; the rest of the game is the consequence.

## 15. Progression: sandbox with milestones

There is no victory and no defeat screen that stops play. If the player's last node falls, the player is shown the Chronicle and can take over a restored nation or start a new scenario; the world continues.

**If you are conquered (Justin, 2026-12-01).** There is no hard game over. You continue as a **rebel remnant**: a small hidden base, scattered units and a few loyal towns, able to hide, rebuild and take territory back. Restoration revolts and ally help (section 13.5) are your routes back. Losing the capital is the shock, the remnant is the continuation. The Chronicle still records it.

Milestones are optional signposts, grouped:

- **Security:** survive N game days without losing a node; deter a Hawk; hold a quiet border with a high-Intent neighbour for 30 days; win a defensive war with no net loss.
- **Prosperity:** reach income thresholds; rebuild a ruined city; run a surplus for 20 days.
- **Intelligence:** expose a decoy; catch a spy; reach Identified on every neighbour.
- **Influence:** sign a defence pact; be the leader of a bloc; unify a state peacefully.
- **Conquest and crisis:** take a capital; survive a coalition; recover from the loss of a capital; end a war by treaty on your terms.
- **Dark:** cross the nuclear line.

**Mix of measures (Justin, 2026-12-01).** Milestones mix **states held**, **years of peace** and **wars deterred** (attacks considered and called off, from the deterrence ledger, section 12.7). They are shown as a **trophy-style list** that you can browse by group, with progress bars. There is no end screen and no forced finish.

Rewards never add power. They unlock scenarios, harder AI settings, cosmetic map themes, entries in the **Chronicle** (a readable timeline of the game, shareable as text) and new region packs to download. This keeps the no pay-to-win and no forced-ending pillars intact.

Scenario setup: region pack, starting state (with its profile), number and personality mix of AI nations, difficulty (AI competence), sandbox tuning options, default speed, opening peace length, real-leader names on or off, and an optional seed. Several save slots hold several games at once.

### 15.1 Story and main goal (Justin, 2026-12-02: yes, the game needs a story and a goal)

Each scenario has a **Chapter**: an opening briefing, one **main goal** and three to five optional milestones. The main goal is a signpost, never a finish line: reaching it shows a Chronicle entry and play simply continues. The sandbox with no chapter stays available. Premises are modern day, original and free of real people and real-party politics. Options written up for Justin are in `/mnt/project-files/design/story-and-modes-options.md`; Justin chose **A1 and A2** on 2026-12-02 and the chapter is picked at scenario setup. The default is **A1, "The Quiet Border"** (keep the borders intact for ten game years in an unsettled region; war is allowed and only resets the streak), with **A2 The Reunion** (a peaceful union by consent) the second chapter. **A3 The Long Watch** and **A4 The Rebuild** are not chosen and stay parked as possible later chapters. A chapter is data: a briefing text plus a milestone list over the same sandbox. The first three milestones of every chapter are reachable in the first hours. The Chronicle of firsts continues underneath.

### 15.2 Releasing and trading towns

See section 13.4a: release, trade and a low-key sell option for towns that are liabilities.

### 15.3 Game modes (settings presets)

A **game mode** is a named preset of scenario settings (Justin, 2026-12-02: a mode selection that runs the game in different ways, to be added). Choosing a mode fills the settings and any later change shows the mode as **Custom**. Modes change world behaviour, never AI income or stock. New switches: `attacksWhileAway` (section 4), `provocationRule` (`normal` or `provokedOnly`: an AI escalates only after you attack or blockade it, break a treaty, take a place it claims, are caught with spies, or grow past the great-power line, or **move military onto their land**, which counts as a large act of aggression), `openingPeaceDays` and `tutorialHints`. A first set (seed values):

| Mode | Opening peace | AI pace | Provocation | Attacks while away | Hints | Milestones |
|---|---|---|---|---|---|---|
| Guided start (first game, skippable) | 14 days | slow | normal | off | step by step | count |
| Standard | 7 days | slow | normal | on, after opening peace | one-tap help | count |
| Hardline AI | 3 days | aggressive | normal | on | off | count, marked Hardline |
| Peaceful sandbox | 30 days, then the rule | slow | provoked only | off | off | count, marked Peaceful |
| Tuned sandbox | your choice | sliders | sliders | your choice | off | do not count (Tuned) |

Even in the peaceful sandbox an AI that is provoked, or a coalition against a runaway great power, can still act. Modes ship after the AI phase; the setting fields can land earlier.

**Debug and sandbox mode (Justin, 2026-12-01: yes).** A mode can grant resources, skip time or change values. Any game that uses it is permanently flagged **Tuned** (as with the tuning sliders), shown on the save slot and Chronicle, and Tuned games do not count for milestones or comparisons.

## 16. User interface and experience

### 16.1 Principles

Portrait phone first at 390 px wide, one thumb, no hover. Map takes the whole screen; everything else is a bottom sheet. 44 px minimum touch targets. Every number that matters explains itself on tap. Light and dark themes, large-text mode, colour-blind-safe palette (nation colours checked for deuteranopia), and no information carried by colour alone. The interface must be legible at 400 px wide with no horizontal scroll.

### 16.2 Layout

```
+--------------------------------------+
| $ 340  fuel 80  mat 120  man 12   ⏸ ▶▶ |   status bar (tap a chip for the market) + time controls
|  Day 14  10:00        THREAT ▮▮▯       |   clock, global alert
+--------------------------------------+
|                                      |
|            M A P                     |   Satellite / Terrain / Dashboard switch (floating)
|     units, fog, routes, threat       |   threat chevrons along each frontier
|     chevrons                         |
|                                      |
+--------------------------------------+
|  ▔▔▔ bottom sheet (peek / half / full)|   selection card, orders, lists
+--------------------------------------+
| Map | Forces | Intel | Diplo | Economy|   5 tabs (cities strip on Map, research, missions, settings under More)
+--------------------------------------+
```

- **Map:** pan and pinch zoom; tap a unit stack to select; tap a node for city info; drag from a selected unit to a node to order a move, showing route, ETA, and supply status along the route. Fog is drawn as dim; last-known contacts are ghosts with age labels. Roads, bridges and passes appear as you zoom in; chokepoints get an icon.
- **Cities:** a strip of your city badges (tap to enter a compound, section 16.7), base level and power per city; the Map tab's city card has the same Enter button.
- **Forces:** armies, readiness, posture templates ("Border shield", "Mobile reserve", "Coastal watch"), production queue, refit.
- **Intel:** neighbours with Intent meters and the Deterrence ledger, spies and their cover, sensor coverage layer, contact list, incidents.
- **Diplomacy:** nations, treaties, opinion with reasons, proposals inbox, influence, war goals and peace talks.
- **Economy:** budget, upkeep by readiness, loans, market, production, buildings, research.
- **Dashboard view:** nations as cards with meters, for the 30-second check-in; tap a card to open its diplomacy or intel page.


**Interface redesign (Justin, 2026-12-02 and 2026-12-03; plans in the project files `design/interface-redesign-plan.md` and `design/interface-redesign-round2-plan.md`).** Round one (built, `apps/web/src/map/sheet.ts`, `map.css`, `hub.ts` `HUB_SCREENS`): a brass accent and dark-glass chrome over the map (red means enemy only); a status strip with the state chip, clock, one speed pill and the Inbox bell; a right tool rail (Layers, HQ, Fit, Select); a bottom dock Map, Forces, Nations, Economy, Intel (Story under Nations) with at most three sub-tabs per screen; one bottom sheet with peek, half and full stops, where things on the map open at peek and lists at half. Round two (built): stats always shown with gear as the change (Equipment as a Gear page), tap the target and one Order sheet decides the order (intention chips, trip tiles, Leave behind, Add units, a Then… step queue of up to 4 steps, Escort), an Orders block on the unit card, unit and place cards with Info and Status tabs and a pinned action bar, the Inbox as a sheet with Needs you and Everything (the bell counts only unread fights, contacts, assaults and a lost capital), Organise in Groups, Units and Divisions views, Policy as segmented controls, a Market trade sheet with a stepper, research cards, a Nations deal sheet, and the same strip, sheet and dock rules in the city compound and the battle view (minimap in the rail, report as a rounds timeline).

### 16.3 Time controls and alerts

**Away briefing, pace slider and haptics (Justin, 2026-12-01: all yes).**
- **While you were away:** on return the game shows a briefing screen with an **event timeline** (what arrived, what finished, what was seen, what was attacked or deterred), newest or oldest first, each line tappable to jump to the place. This is the player-facing face of Away mode (section 4).
- **Pace slider:** a per-game slider scales build, training and research times (for example 0.25x to 4x). Any game that moves it from 1x is flagged **Tuned**, like the other tuning options.
- **Haptics:** light haptic feedback on key events (contact, order confirmed, build finished, ultimatum received) in the Android app now; sound comes later. Haptics are a setting, on by default, and part of the editable notification list.

The top-right control cycles Pause, 1:1, 4:1, 15:1, 60:1, 240:1 and Skip to next event. A banner tells you why the game slowed ("Contact near Gainesville"). Alerts have three tiers: critical (contact, ultimatum, incident, loss of a node), important (a treaty answer, a project done) and info (log). Critical alerts pause if the setting is on. A notification inbox collects them. With Away mode on, important alerts also arrive as phone notifications while the app is closed (section 4); with Paused-when-closed there are none, because the game is paused.

### 16.4 Orders

Both modes Justin asked for:

- **Standing posture:** Garrison (hold, dig in), Defend sector (react within a radius, counterattack, return to post), Patrol (a loop of waypoints, engages per rules), Screen (recon withdraws on contact and reports), Interdict (air and artillery fire at spotted targets in range), Escort, Reserve. Each carries rules of engagement and readiness.
- **Hands-on:** Move, Attack-move, Assault node, Raid, Retreat, Embark and land, Sortie, Strike target, Airlift. Group and split armies. Queue waypoints.
- **Standing doctrine per army (2026-12-01):** fall back to the nearest depot or airfield when Fuel, Ammo or strength drops below a chosen threshold (default 25%). Works in Away mode.

A new nation starts with sensible default postures so the game is playable at once and learns from the player's changes.

**Control reference: Art of War 3 (Justin, 2026-12-01, "reminds me of Civilization, I love those controls").** Three screenshots show a top-down real-time tactical view that Justin likes. It is a reference for the control scheme and for the zoomed-in tactical and last-stand view, not for art, names or branding (original only). What to take from it:
- Realistic top-down terrain, with blue and red sides, health bars over units, range arcs and explosions.
- **Tap to select** a unit, and a **Select all units** prompt when nothing is selected.
- **Tap to move**, with Move and Stop buttons along the bottom edge for the current selection.
- A **minimap** in the top left corner with a view box showing the current screen area.
- A **mission objective banner** at the top.
- **Build popovers** over a factory showing the unit options with cost and level, which matches the structure radial and train menus in section 16.7.
**Decision (Justin, 2026-12-01): hybrid controls.**
- On the **strategic map**, orders use planner-style controls: tap an army, tap a destination, see an ETA and fuel preview, then confirm. This suits true 1:1 time, where marches take hours.
- When armies make **contact**, the contact shows a **Zoom to battle** button that opens the real-time battlefield view (the Art of War 3 style controls above: tap to select, tap to move, Select all, minimap). Time drops to 1:1 inside the battlefield view and is restored to the previous speed on exit. Battles can also be left to auto-resolve.
- Mockup: https://claude.ai/artifact/2mduN6CtjvZGZ23aiZCZ7e
This is a design input only. The build plan is unchanged: these controls inform the orders UI (Phase 6) and the last-stand tactical view, and the minimap is a candidate for the world map HUD.

**Intentions and the Order button (Justin, 2026-12-02; planned, chunks 6.4 and 6.6).** Every selection has an **Order** button. Pick an intention (Move, Attack, Occupy, Defend, Garrison, Patrol, Hold, Withdraw), then tap the target; the sheet offers only what fits the target (own place: Garrison, Defend, Hold, Move, Withdraw; enemy place: Attack, Occupy, Hold outside; open ground: Move, Hold, Defend sector, Attack-move; enemy contact: Attack, Intercept, Screen) and shows arrival time, fuel and rations, and risks before Confirm. An order is never dropped silently: an order to a formation that is regrouping is **queued** ("Leaves in 7 min"), every refusal gives a reason, and every accepted order shows a line on the map, a card line and an Inbox entry when done. Attack and Occupy against a nation you are not at war with are not offered; a **Declare war...** button goes through the escalation ladder. Intentions compile into the existing move, maneuver and standing posture commands (`intent.ts`). See `docs/MOVEMENT-AND-COMMAND.md` section 3.

### 16.4a Chain of command and policy (Justin, 2026-12-02; planned, chunks 6.5, 6.5b, 6.8)
Ladder: squad (compound view), platoon (map unit), company, battalion, **division** (a tag every unit has; assigned automatically by arm; an order to a division goes to every member without merging them), **corps** (Land, Air, Sea, plus Strategic once you own missiles; a settings record per domain) and the **Governor**, which is the player, setting a policy per corps: default readiness, rules of engagement, fall-back threshold, emission posture, supply priority, budget share, default posture, and per domain extras (occupation policy for Land, loadout for Air, patrol zone for Sea). Policy cascades Governor, corps, division, formation, platoon; the most specific value wins and is marked "set here" with a Reset; every number says where it came from. Hub gets **Forces** and **Policy** tabs. **Organise** (Forces tab; also Move to group on a banner): a tree of the whole ladder with filters; tick platoons or groups and Move to..., drag as a shortcut, Swap, Loose bin, Auto-organise by arm, Undo. A division move is instant and works anywhere; a company or battalion move needs the units at one place and applies the regroup delay and size caps, and Bring together at... sends them first. Platoons can be moved between companies and battalions; squads are not moved on the map. See `docs/MOVEMENT-AND-COMMAND.md` section 6.

### 16.5 Onboarding

A short guided scenario in the pilot region teaches observe, assess, posture and signal, with the first neighbour tuned to test deterrence in about 20 real minutes. Every system has a one-tap "why" help card.

**AI pace (Justin, 2026-12-01).** By default the AI is **slow and deliberate**: it builds up, watches and decides on the slow strategic cadence, so threats develop over days of game time at 1:1 and the player can read them. An **aggressive** setting (faster build-up, lower thresholds to attack) is selectable per game in the scenario setup. Either way, difficulty changes competence, never AI income.

**Decided (Justin, 2026-12-01):** the tutorial is guided but skippable. AI neighbours start neutral, with personalities that shift over time with events and how you act.


**Guided first week (built 2026-12-03, `apps/web/src/map/hints.ts`).** The tutorial is a 19-step script over 7 game days. Each step carries `intent` (what the design means) and `expect` (what should happen on the phone), so it doubles as Justin's test script: the hint card has Design and test details with Works and Problem marks, Skip a day, an All steps sheet and Copy test report. It can be replayed in any mode from How to play. Not yet: highlight rings on the controls a step names.

### 16.6 Accessibility and feel

Haptics for critical alerts, reduced-motion setting, text sizes, 1x and 2x map icon scale, a "calm mode" with auto-pause at every critical alert. Sound comes later and is a separate project.

### 16.7 City interior (base view)

Added after Justin's reference screenshots of a walled-base game (2026-12-01). The idea: every city you own has its own **compound** you can step into to build, upgrade and train, then step back out to the world map and fight. The reference is for the interaction and animation feel only. All art, names and layouts are original and nothing is copied from that game (the CLAUDE.md rule on Supremacy applies to any reference game).

**Structure.** Each owned city node has a compound with a footprint grid. Compound size follows the city: a small town has a 6x6 grid and few slots, a large city 16x16 or more, and base-command upgrades expand the walls. The strategic graph is still the truth for movement and supply; the compound is where that node's structures live. You can hop between your cities with a strip of city badges at the top of the interior, without going back to the map.

**Entering and leaving.** Tap an owned city on the world map and press Enter, or zoom into it until the map cross-fades to the compound. A Back button and a swipe down return to the map at the same spot. Units trained in the compound drill inside and can be deployed: pressing Deploy sends them out of the gate and onto the world map as an army.

**City tiers (Justin, 2026-12-01; confirmed 2026-12-02).** Not every node gets a compound. The built tiers (`places.ts`, PR 53) are Core city (every state capital and every city over 500,000 people), mid city (50,000 or more), small town, plus ports, airfields and military bases. Compounds follow the design below, not the raw tiers.
- **National capital:** one, chosen from your Core cities and **relocatable** (at a cost, section 16.7 last stand). The most important city and the one that can do the most. Largest compound (32x32 at full base level, Justin 2026-12-02; it starts small and grows with the command post), the only place for national-level structures (strategic command, the national research university, embassy for diplomacy, strategic missile silo, the nuclear programme, intelligence agency), the highest caps on military structures, and a bonus to every nation-wide system (research, income, command range). It has the strongest home garrison and defence bonus. Losing it is a serious blow but never a game-over.
- **Major cities:** your other Core cities and the biggest mid cities are buildable. Each has its own compound with a mid-size grid and most military and economic structures, up to a level cap below the capital's.
- **No cap on compounds (Justin, 2026-12-02: "I don't care about the compound cap... you are not limited at 12. You should start with like 5. It should be upgradable").** This replaces the earlier "about a dozen" cap. A new game starts with about 5 compounds (the capital, other Core cities and the best start-state cities), and each is upgradable. More come from buying a mid city (it gets a compound on purchase) or promoting a held mid city for a fee (an upgrade path, not a slot). The brake on sprawl is cost and upkeep (each compound adds structure upkeep, garrison need and last-stand exposure), not a number. Towns stay menu-only. The `places.ts` compound cap is to be removed or raised in the chunk that builds promotion.
- **Military bases are their own kind of compound (Justin, 2026-12-02):** one base per installation, not a scatter of map pieces. A place such as Fort Hood is a single Base node covering the main post, cantonment, ranges and its military airfield (the map pack merges same-name parts within 60 km, treats Hood and Cavazos as one, and absorbs a military airfield or an airport named for the base within 25 km). You enter it like a city and customise it: barracks, motor pool, missile works, command post, towers, bunkers, anti-air, radar posts, depot and recruiting office. Base compounds are a separate kind (the proposed cap of 6 per nation is dropped with the city cap: Justin does not want compound caps, so cost and upkeep limit them), start at 12 tiles and grow to 20 with the command post, and a bought base gets one on purchase. Bases are never counted as towns for reputation: they have no population of their own.
- **Counties (Justin, 2026-12-02: a mood layer).** A county sits between state and place. It averages the reputation and happiness of its towns, and that average drives local intel and unrest; county borders can be drawn as an option (built 2026-12-02: on by default with the Counties shading; tapping a county opens a card with its holding, tint meaning, places and mood; tap order is units and orders, places, roads, then county). Counties are not bought or lost. The map pack gains a county assignment for every place (Census counties, public domain) and awareness reads the county average alongside a town's own value. Built after the interior chunks.
- **Counties also drive vision (Justin, 2026-12-02, options note `docs/OPTIONS-COMPOUNDS-COUNTIES-UPGRADES.md`).** A county's control share is the population of the places in it you hold over its total. Above 50 percent you see every non-stealth unit in it, as at home; 25 to 50 percent shows Detected blips; the map shades counties by control share. Counties are still never bought or lost. Needs the county assignment in the map pack.
- **Counties built (2026-12-02; `packages/sim/src/counties.ts`, `packages/data/src/counties.ts`).** The map pack carries `counties.bin.gz`, a 3 km raster of Natural Earth admin-2 counties (832 in the pilot). A county's control share is the held population over the total (a site with no population counts as 1,000). Over 50 percent you see every non-stealth unit in it at Identified; 25 to 50 percent shows Detected blips at 2 km rounding; under 25 percent nothing. The county mood is the population-weighted average of its places' reputation of you, used by home awareness wherever no single town with its own view is within 15 km. The map shades counties by top holder with a Counties toggle, and the place card shows County, You hold and mood. A pack without the file simply has no counties.
- **At least one town per county (Justin, 2026-12-02).** Counties are held only through places, so a county with no city or town (215 of the 832 pilot counties, mostly West Texas, Nebraska and Kansas) could never be held or shaded. The map pack now gives every county a town: `packages/map-pipeline/src/seats.ts` takes the biggest small OSM place inside the county (villages under 3,000 people and hamlets, which the extract now includes) as a town of at least 500 people, usually the county seat; a county with no named place gets a town on its middle called "<County> County seat" (1,000 people). Tier and price follow the normal small-town rules. Needs a map pack rebuild and the next merge to main to show.

- **Unit grouping built (2026-12-02; `packages/sim/src/formations.ts`).** Group units that stand still at one place into a company (2 to 4 units) or a battalion (3 to 5 companies or units); a company must go whole into a battalion. Automatic names "1st Company, Fort Hood" (ordinal per nation and echelon, plus the place where it formed), renamable. Regroup delay 30 minutes for a company and 90 for a battalion, with no orders meanwhile; an order to any member goes to all and they march at the pace of the slowest; mixed arms (logistics and recon excluded) are flagged and march 10 % slower and fight 10 % weaker, a plain battalion fights 5 % better. On the map: Group section on a unit card (pick units, Group as company or battalion, Form battalion here, Rename, Split), drag a selected banner onto another to merge, hold a grouped banner to split, echelon bars on banners. Two companies do not merge into a battalion on their own (it needs 3 elements). Save v27.
- **Take command built (4B.8, 2026-12-02; in `assault.ts`).** In a last stand the Defend sheet switches instantly between Emergency orders and Take command. Under Take command the garrison is cut into squads of up to 8 points; you send each to a post (Gate, Walls, Defences, Inner ring, Command post), it walks 10 game minutes per step and defends only where it stands, and Hit orders a counter-attack (the squad pays 15 % of itself for 35 % more defence at its post until the phase ends). The post shares the rest of the assault reads come from the squads that have arrived. Computer nations keep using posts. Free movement across the compound grid and choosing target structures are not built.
- **Lost capital (Justin, 2026-12-02).** A nation without a capital gets a new one after a short delay: 6 game hours for everyone (was 24 for the player). Relocating by choice still costs $120M and is instant; a retaken old capital can be made capital again the same way, and national structures are rebuilt like any other.
- **Held-place sight (Justin, 2026-12-02).** A place you hold lifts fog around it by tier: capital and Core city about 25 km, mid city 15, small town 6, base 12, airfield 8. Terrain masks and stealth still apply, the radius shrinks with low integrity and low local reputation, and the card explains the number. Enemies get the same.
- **Grouping units (Justin, 2026-12-02):** a Group button, drag-to-merge and an auto Form battalion are chosen (section 7.1 and decision 39).
- **Towns and the rest:** smaller towns have no compound. They are **bought or built up through simple menus**: a town card offers Purchase (the owning state sells it, priced by population, Integrity and strategic value, with the town's local opinion able to veto or discount the sale, section 13.4a; Core cities are never sold), then a short list of upgrades (garrison, depot, radar post, small factory, port, airstrip) with levels. Buying a mid city can promote it to a compound if the cap allows.
- The capital and major-city status is shown on the world map by the nameplate.

**Last stand: base-level combat.** Defence is meant to happen on the map first, and the city is the last stand.
- Armies fight on the map around the node as normal. Garrison, fortifications and air defence in the compound contribute from the start through the node's defence values and area fire.
- **Breach:** when an attacker has broken or bypassed the map defenders and holds the node, the fight moves into the compound. A banner says "Base under assault". Attacking units enter through the gate or the weakest part of the perimeter, and the city view shows the fight with figures, fire and damage.
- **Assault phases:** perimeter (fences, towers, bunkers), outer ring (supply and industry), inner ring (barracks, motor pool, hangar), command post. Structures act as defences: bunkers and towers shoot, anti-air hits aircraft, the garrison and any units inside defend with their stats. Each phase is auto-resolved with the same engagement rules (section 9), with terrain replaced by compound cover and fortification levels. **Each phase lasts about 30 to 90 game minutes** (Justin, 2026-12-02), so at 1:1 the player has time to react and the speed buttons still work.
- **Both control modes (Justin):** **Emergency orders ship first**; Take command comes later (chunk 4B.8). In a last stand the player chooses at any moment between **Emergency orders** (the default automatic defence plus a few orders: commit the reserve, train and deploy emergency units from the barracks, trigger demolition, evacuate staff, call for relief, and **garrison positioning**, below) and **Take command** (full hands-on control: select units and structures inside the compound, move and place defenders, choose targets and rally points, using the same grid and the same engagement rules). Switching is instant and entering the view does not slow the fight. Take command is the larger build item (chunk 4B.8).
- **Garrison positioning (Justin, 2026-12-02; part of Emergency orders):** before or during an assault the player can post the troops garrisoned in the city at the entrance, the walls or particular defences, and reposition them as the enemy moves in. Posts are a short list of compound positions (gate, wall sections, each tower or bunker, inner ring, command post) rather than free movement. A garrison posted at the point of attack defends better there and leaves the other posts thinner. Free movement of individual units is Take command.
- **Capture:** the base falls when the command post is taken or the garrison is destroyed. Structures drop a level as in V1, some are destroyed outright by the fighting, and the node enters Occupation (section 10). A capital falling triggers a national shock: morale and income drop, national structures are lost or seized, research is set back (the current project is lost and a share of banked research points and recent progress), the player may relocate the capital to another major city at a cost, and unrest or breakaway states may follow. The game goes on.
- **Strikes without a ground assault:** artillery, bombs and missiles can damage compound structures from range using area damage (4B.1), which is what makes dispersal and air defence worth the space.
- The AI assaults and defends compounds with the same rules, and weighs a city's structures and the capital's value in its gain and cost terms (section 12.4).

**Camera and look.** A fixed tilted camera (about 50 degrees, a gentle perspective feel) over a tile grid, with a fenced and walled perimeter, corner watchtowers and a gate. Pan and pinch-zoom within limits. Slightly stylised, readable at phone size, in a modern military theme (see section 1.1; art style decided by Justin's delegation on 2026-12-01): concrete, canvas, steel, radar dishes, hangars, with a fenced perimeter and watchtowers instead of a stone wall. Light and dark themes map to day and night lighting.

**Interaction (matches the references).**
- **Place:** Build opens a catalogue sheet; choosing a structure puts a ghost on the grid with a green or red footprint, a bobbing arrow, and a hexagonal confirm and cancel pair beside it. Drag the ghost to move it before confirming. Edit mode lets you pick up and move built structures (small cost and time).
- **Tap a structure:** a name banner with its level and a radial of three hexagonal buttons: **Info**, **Upgrade**, and one **context action** (Train for barracks, motor pool, hangar and dock; Research for labs; Produce for factories and refineries; Trade for the depot; Repair for the reconstruction yard; Parade for the parade ground).
- **Collect (Justin, 2026-12-02):** **only resource structures** (refinery, power plant, fuel wells and similar) hold a local store and show a floating bubble with the resource icon and a tip such as "Collect fuel here". Tapping it moves the stock to the nation, into a pool that is not capped (open question 16). **Taxes stay automatic** (hourly settlement, section 11, built in 4.1). A **Collect all** button handles the many-city case.
- **Construction:** scaffolding and workers on the footprint, a countdown, a speed-up-by-spending-money-only option (cash, never real money). The build queue is one structure level at a time per place plus a separate unit queue per producing structure (as built in 4.2a); the V1 three-project queue is not used.
- **Heads-up display:** top left the state emblem and a **Power** number (just the strength score of your total military and base strength; there is no power-supply mechanic, see open question 26, which also shows how strong neighbours probably think you are, linking to the Intent meters), top right the resource bar (money, fuel, materiel, manpower). The same resource chips as the map, so the market opens from here too.

**Life and animation.** Workers walk between structures and haul crates, soldiers drill in groups sized by the garrison, vehicles roll out of the motor pool and park in rows by count, aircraft taxi at the hangar, radar dishes turn, smoke rises from refineries, guards walk the walls, and the gate opens when an army leaves. Integrity drives the look: at low Integrity buildings crack, burn and show rubble, and reconstruction brigades visibly work on them. Day and night follow the game clock. All of these animations are presentation only; they never influence the simulation.

**Structures and light placement rules (Justin, 2026-12-02: light rules).** Players drag and place structures on the grid; position matters through area damage and a few adjacency pairs, not deep rules (no power lines or long chain reactions). Single-instance structures with levels (command post, barracks, motor pool, hangar or airfield, dock, depot, radar, hospital, lab, finance centre, parade ground, counter-intelligence office, reconstruction yard, silo) and a few multi-instance ones with a per-city cap of about 4 to 6 (fortification towers, bunkers, anti-air sites, fuel wells), so several defences per city are allowed but capped. The built catalogue is smaller (7 structures, no defences yet, caps 3/2/1 by tier); chunk 4B.0 adds the rest. The **command post** level gates the rest and the wall size. Placement has a few small, legible effects so the grid means something and fits the "placement matters" pillar:
- Barracks next to the parade ground trains faster, hospital next to barracks speeds recovery.
- Fuel depots and magazines are explosive: a hit on one damages neighbours. Spreading them out costs space but limits chain damage when the city is bombed.
- Anti-air and radar cover a radius inside the compound; towers and bunkers on the walls raise the garrison's defence.
- Bombs and shells damage structures in the area they hit, not at random, so dispersal is a defence.

**Intel peek.** An Observe agent or a captured plan lets you open an enemy compound read-only, showing only what your identification level permits (structure types and rough levels). Seeing a silo or a big hangar inside an enemy city changes your threat assessment, and the same is true of what they see in yours.

**Data and simulation.** The compound is part of the sim state: per-city grid, structure instances with position, rotation, level, queue and local store. Placement validation, adjacency effects, build progress, damage and stores run in the deterministic sim. Workers, troops drilling and traffic are generated by the interface from the state (garrison count, queue, power) and are not simulated or saved.

**World map presentation updates** (from the same references):
- City icons show a nameplate with the city name and base level, and a ring in your colour.
- **Marching armies** show a persistent dotted path (blue for yours, red for hostile, grey for last-known) with the ETA at the destination.
- **Army banners** are hexagonal badges with the strongest unit's portrait, a health bar and small fuel and ammo pips, a green outline for yours and red for hostile.
- At close zoom a banner opens into small animated figures (soldiers, vehicles, aircraft) so fights and marches look alive, as in the references. Figures are shown only for armies near the camera.
- An optional tilt (pitch) on the world map for the terrain look; flat top-down stays the default for planning.

## 17. Technical architecture

### 17.1 Stack recommendation

| Option | Browser first | OTA | Phone feel | Reuse | Verdict |
|---|---|---|---|---|---|
| A. TypeScript + Vite + WebGL map, Capacitor shell | yes | web bundle swaps, data packs | good on mid-range Android, 60 fps with budget | existing release flow and signing | **recommended** |
| B. Godot | web export is heavy and slow to load | harder | very good | none | rejected: browser-first fails |
| C. Flutter | web support exists but canvas-heavy map is awkward | possible | good | none | rejected: no advantage and rewrites the pipeline |
| D. Native Kotlin | no browser | Play only | best | none | rejected: browser-first fails |

Decision: **TypeScript, Vite, Capacitor 8 (existing app), WebGL2 map**, with a worker-hosted simulation. The V1 constraint "single self-contained HTML, no libraries" existed because the game was published as a Claude artifact with a strict CSP. V2 ships through GitHub Pages and the APK, so that constraint is dropped for V2 and the dependency list is kept short and audited: Vite, TypeScript, a map renderer (section 17.3), Vitest and Playwright for tests. No analytics, no ads and no network calls except update checks and data pack downloads from the project's own release host.

### 17.2 Repository layout

Monorepo, one package manager (npm workspaces).

```
packages/sim/        pure TypeScript simulation, no DOM, no Node-only APIs
packages/data/       tuning tables (units, structures, techs, personalities) as JSON, versioned
packages/map-pipeline/  OSM to graph and tiles (Node scripts, Docker for osmium and tippecanoe)
apps/web/            UI, renderer, save, update client (Vite)
apps/android/        Capacitor project (existing app, moved)
classic/             V1 game, unchanged, deployed to /classic/
docs/                design docs, ADRs
```

### 17.3 Simulation core

- **Pure and portable:** `packages/sim` has no browser or Node dependency, so it runs in a Web Worker, in Node tests, and later in any other host.
- **Data layout:** struct-of-arrays in typed arrays for units, nodes and edges (positions, HP, morale, fuel, ammo, owner, order index). Entity ids are indices with generation counts. This keeps memory small and snapshots cheap.
- **System order per tick:** apply player commands → AI intents → orders → movement → sensing and fog → contact clustering → combat → supply → morale → events and log → publish snapshot. Hourly and daily systems run on their own cadence.
- **Messaging:** UI sends commands (`{type, args}`) to the worker; the worker publishes a snapshot (transferable buffers plus a small event list) at the render rate. The UI never mutates sim state.
- **Save:** the sim state serializes to a compact binary or JSON blob, compressed with `CompressionStream`, stored in IndexedDB (not localStorage), with a schema version and migrations (`MIGRATE[v]`) as in V1, a rolling backup before a new game version first loads a save, autosave every 60 real seconds and on hide, into one of several named save slots (each shows a thumbnail, game day, state and last-played time), with export and import of a slot as a file.
- **Time:** the host drives ticks. The worker runs as many ticks per frame as speed requires within a time budget and drops the speed if it cannot keep up (the interface shows "Sim can't keep up" and the cause).

### 17.4 Level of detail for 50 states

All 50 states in full detail is too much for a phone. The sim has three levels:

- **Full:** units within or near the player's contact zones, vision range and active wars. Per-tick combat, per-unit movement.
- **Coarse:** distant nations. Armies move node to node in hourly steps, combat is resolved in aggregate, economy on daily ticks.
- **Abstract:** far theaters not loaded. A nation is a few numbers (power, treasury, posture) until the player's reach touches them.

Moving between levels preserves state (a promoted army expands into units; a demoted one collapses to its stats). Budget: 5 ms per tick for the full level on a mid-range phone, and the worker's AI scheduling is staggered so the strategic layer of one nation runs per tick at most.

### 17.5 Rendering

**Decided (ADR 0001, `docs/adr/0001-map-renderer.md`, 2026-12-01): custom WebGL2 for the world map, PixiJS v8 for the city compound.** Measured on the S24 Ultra, all candidates held 60 fps; the custom renderer won on JavaScript cost per frame, set-up time and bundle size, and on fit with fog and tilt. The two candidates considered were:

- **MapLibre GL JS** with a custom WebGL layer for units and fog: gets satellite raster, vector roads and labels, hillshade, and tested gestures for free. Risk: unit and fog layers on top need care for performance.
- **Custom WebGL2 renderer (for example with a thin library such as PixiJS)** for maps baked into our own tiles: full control of fog masks and unit sprites. Risk: more code for pan, zoom and labels.

Pass criteria for either: 60 fps pan and zoom on a mid-range Android with 2,000 unit markers, a fog mask, 20,000 road edges drawn, and a terrain view; memory under 300 MB; cold start under 3 seconds with the pilot pack cached.

### 17.5a City interior renderer (2.5D)

The city view needs a second scene type: a tilted, animated tile world. Recommendation: **pre-rendered 2.5D sprites on a 2D WebGL renderer (PixiJS v8)**, not full 3D.

| Option | Look | Phone cost | Art cost | Verdict |
|---|---|---|---|---|
| A. Pre-rendered 2.5D sprites (buildings and characters rendered once from 3D models at a fixed camera, packed into atlases), PixiJS | tilted view like the references, fixed angle, no rotation | low: runs on mid-range phones, small memory | medium: models rendered offline, animation as sprite sheets | **recommended** |
| B. Real-time 3D (three.js or Babylon, glTF models, skeletal animation) | true perspective, rotation, shadows | high, battery and heat | high: rigged and animated models | later option, keep the scene data-driven so it can be swapped |
| C. DOM or SVG | flat | fine for few items | low | rejected: too many animated actors |

Stack changes this adds:
- **PixiJS v8** as the scene renderer for the compound. If the spike picks a custom WebGL renderer for the world map, PixiJS serves both. If it picks MapLibre, MapLibre is paused and hidden while the city scene is shown, with a cross-fade transition.
- **Sprite atlas pipeline** in `packages/art-pipeline`: Blender (headless, scripted) or CC0 source models rendered at the fixed camera to PNG sequences, packed to WebP atlases with a manifest (a Node packer). Output is versioned **art packs** delivered as data packs over the air (target 15 to 30 MB for the first pack), so art can change without a new app.
- **Art sourcing, honestly:** the game needs a lot of consistent art and I cannot produce finished production art alone. Plan: build everything against procedural placeholder art (coloured extruded blocks with simple animation) so the engine and UX are done first, then fill in with CC0 low-poly libraries (such as Kenney and Quaternius, licences checked per asset), models made with Blender scripts, or a commissioned artist, all behind the same atlas manifest. A style decision is needed (open question 15).
- **Grid pathing** for the ambient actors (A* on the compound grid), run in the UI layer, not the sim.
- **Interaction layer** is plain DOM on top of the canvas (banner, radial, bubbles, sheets) for accessibility and crisp text.
- Perf gate for the city scene: 60 fps with 80 structures and 150 animated actors on the target phone, under 120 MB texture memory.

### 17.6 Persistence and offline

All gameplay works offline once the data pack is downloaded. The data pack is cached in the Cache Storage API in the browser and in the app's files directory (Capacitor Filesystem) in the app, with integrity checks.

## 18. Map pipeline from OpenStreetMap

### 18.1 Sources and licences

- **OSM** extracts (Geofabrik state `.osm.pbf` files): roads, bridges, tunnels, rail, places, ports, airfields, power, refineries, bases, admin boundaries. Licence ODbL, requires visible attribution in the app and share-alike for the derived data (the packs are published openly from the public repo, so this is met).
- **Elevation:** USGS 3DEP, or SRTM as fallback. Public domain.
- **Land cover:** NLCD. Public domain.
- **Population:** US Census (city and county). Public domain.
- **Satellite imagery:** public-domain sources only (USGS and NASA-derived products, for example Landsat-based mosaics and NAIP at coarse zooms). Sentinel-2 cloudless mosaics from third parties carry non-commercial or attribution terms and need a licence check before use. Phase 1 includes an explicit imagery licence review so that a licence problem is found before art is baked.

### 18.2 Steps

1. **Extract:** osmium cuts the region; keep the relevant tags only.
2. **Build the strategic graph:** classify highways; compute lengths, speed, capacity from lanes and class; mark bridges, tunnels, ferries; detect **mountain passes** as road saddle points along the road graph using elevation (local minimum of elevation along a road where both sides rise); contract degree-2 nodes; drop local roads that do not connect anything important unless needed for connectivity; ensure each city is reachable.
3. **Places and infrastructure:** cities and towns with population; ports (harbour and naval-base tags); airfields (aerodrome with ICAO or IATA, runway length, military flag); refineries, power plants, dams, bridges that qualify as strategic (span, road class); rail yards.
4. **Admin boundaries:** state and county polygons for ownership display and for assigning nodes to states.
5. **Sea graph:** coastline and major waterways to a navigation graph; ports connected to it.
6. **Tiles:** vector tiles (roads, labels, boundaries) with tippecanoe into PMTiles; raster-DEM and hillshade; satellite raster tiles; all in one or a few PMTiles per theater.
7. **Pack:** a binary graph file with version header and checksum, plus the tiles and a manifest.

### 18.3 Packs and size targets

| Pack | Content | Target size |
|---|---|---|
| Pilot region (11 states: TX, OK, NM, CO, KS, AR, LA, UT, WY, NE, AZ) | graph, tiles z0–z10, imagery to a zoom that is readable at region scale, terrain, horizon tables | at most 120 MB |
| Each later theater | same | 60 to 100 MB |
| All 50 states | | about 500 MB, downloaded per theater on demand |

Pages publishes at most 1 GB and releases carry large assets, so the full set will not live on Pages. Plan: the pilot pack and the manifest live on Pages; later packs sit in GitHub Releases for the app (native HTTP downloads bypass CORS) and need a bucket for browsers if they ever exceed the Pages limit (open question 10).

### 18.4 Reproducibility

The pipeline is deterministic and run in CI. The pack carries the OSM extract date. A new extract changes the pack version; saves record the pack version and the sim refuses to load a save into a pack where a node it uses no longer exists, falling back to migrating by nearest node. Map updates ship as new data packs (section 19).

## 19. Updates, releases and over-the-air delivery

Three independent update channels, all driven from one signed manifest.

| Channel | Contents | Where it lives | How it reaches players |
|---|---|---|---|
| Web bundle | JS, CSS, HTML, UI assets | Pages (browser), release asset zip (app) | browser reloads; app downloads the zip and swaps it |
| Data | tuning tables, map packs | release assets and Pages | version-checked downloads, hot balance changes without code |
| Native shell | APK | GitHub Releases | rare; the existing APK download flow remains for shell changes |

- **Manifest `update.json`:** `{app: {version, minShell, bundleUrl, sha256}, data: {tuning: {...}, packs: {...}}, signature}` signed with an Ed25519 key whose public half is compiled into the shell. Unsigned or mismatched manifests are refused.
- **App bundle swap:** a small Capacitor plugin (or a maintained self-hostable live-update plugin if one fits at the time) downloads, verifies and stages the new web bundle, applies it at next launch, keeps the previous bundle, and reverts it automatically if the app fails to reach a healthy state twice.
- **Saves:** unchanged contract from V1: `SAVE_V`, `MIGRATE`, a backup before first load by a new version, and a restore option in Updates.
- **Release flow:** same as V1 (CHANGELOG entry with a higher version, merge to `main`), extended so CI also builds the web bundle zip, the signed manifest and any changed data packs. The signing key is never committed; the manifest signing key is a new secret next to the APK key.
- **Channels:** stable and beta (a beta toggle in settings pointing at a beta manifest).
- **In-game:** Intel (or Settings) shows version, what's new, a Check button, automatic checks at start and every few hours, and a prompt when something is ready ("Update ready: Restart to apply"). No update ever changes a running game's rules mid-session without a save migration.

## 20. Quality, testing and performance

- **Unit tests** for sim systems with fixed seeds (movement, supply flow, sensing, combat formulas, economy).
- **Scenario tests:** hand-built mini maps with known outcomes (a tank column stopped at a bridge, a pocketed army surrenders, a decoy exposed by a spy).
- **AI soak:** headless runs for 100 game days over several seeds and personality mixes. Invariants: no exceptions, no NaN, wars start and end, some nations die and some are restored, no permanent freeze, the strategic layer's CPU share stays within budget.
- **Deterrence test (key acceptance test):** with a seeded Opportunist neighbour, a player who keeps visible strength above a threshold near the border is attacked in under 10% of runs, and a player with the same strength hidden is attacked in at least 50%. The numbers are tuned, but the direction is enforced as a regression test.
- **UI smoke:** Playwright (the pre-installed Chromium) runs through every panel at 390 px, takes screenshots in both themes, and checks no horizontal scroll.
- **Test device and budgets.** Justin's phone is a Samsung Galaxy S24 Ultra (Android, high end), used as the primary benchmark device. The low-end budget below stays, because the game must not become high-end only. **Performance budgets** (mid-range Android, for example a Pixel 6a class device): 60 fps pan with 2,000 markers, sim tick under 5 ms at Full level, cold start under 3 s, memory under 300 MB, bundle under 1.5 MB gzipped excluding packs, APK under 40 MB excluding packs.
- **Save safety:** every release runs a migration test from the previous release's saves.

## 21. Roadmap: phases and thread-sized chunks

Each chunk is sized for one working thread (a few hours of Claude work) and ends in a runnable, reviewable state with a PR. Phases end with a milestone that Justin can play and judge.

**Milestones:** M0 Foundations; M1 "Walk the map" (a region you can look at and move on); M2 "First fight" (vertical slice with combat and simple AI); M3 "Living neighbours" (economy and deterrence AI); M4 "Fog and deception" (intel, spies, decoys); M5 "Beta" (UI polish, OTA, Android, scaling to many states).

### Phase 0: Foundations (M0)

**0.1 Repo restructure and toolchain.** Move V1 to `classic/`, set up npm workspaces, TypeScript, Vite, Vitest, lint, CI. Deploy V1 at `/classic/` and a placeholder V2 at the Pages root.
Acceptance: V1 still builds and passes its tests at `/classic/`; V2 placeholder builds; CI green; the release workflow still publishes an APK and Pages from `main` using the same key and appId; a short README explains layout.

**0.2 Rendering spike and decision record.** Prototype both world-map renderer options (section 17.5) with synthetic data: 2,000 markers, a fog mask, 20,000 edges, three views, plus a map tilt (pitch) test. Also prototype the city scene (section 17.5a) with placeholder art: 80 structures and 150 animated actors on a tilted grid, and the cross-fade between map and compound.
Acceptance: measured numbers (including the city scene gate) on the Playwright Chromium and on a real Android device if available; a short ADR in `docs/adr/` recording the choice with the numbers; the loser's code deleted.

**0.3 Sim kernel.** Fixed-step loop, seeded PRNG, typed-array state, worker host, command and snapshot protocol, speed control, pause, save and load to IndexedDB with schema version and backup, deterministic replay test.
Acceptance: a headless test runs 10 game days twice from the same seed with identical hashes; save, reload and continue produce the same hash as an uninterrupted run; switching speed never changes the outcome.

### Phase 1: Map pipeline (M1)

**1.1 OSM to strategic graph for the pilot region.** Geofabrik extracts, graph build, passes, bridges, places, ports, airfields, admin boundaries, sea graph; node and edge binary file.
Acceptance: graph for the 9 pilot states loads in under 800 ms; every city above 5,000 people is connected; grade profile on every edge; at least 25 named passes and tunnels (including the Colorado, New Mexico and Wyoming examples in section 5.2a) and 60 strategic bridges identified and spot-checked against a list; horizon tables per node; reproducible build in CI.

**1.2 Terrain, imagery and tile packs, plus the data-pack loader.** Elevation, land cover, hillshade, imagery with licence review, PMTiles, manifest, download and cache in browser and Capacitor, integrity check.
Acceptance: pilot pack at most 120 MB; offline load after first download works in a browser and in the app; licence review documented; attribution shown.

**1.3 Region viewer.** The three views (Satellite, Terrain, Dashboard shell), pan and zoom, node selection and info card, road and pass and bridge overlays by zoom, theme support.
Acceptance: performance budgets from section 20 met on the target device; works at 390 px with no horizontal scroll; screenshots in both themes.

### Phase 2: Movement, sensing, supply (M1 to M2)

**2.1 Units and movement.** Roster stubs for ground, air and sea with data from `packages/data`; movement on the graph with road speeds, off-road hops, capacity, bridges; air and sea movement; orders (move, queue, retreat); route preview and ETA in the UI.
Acceptance: a tank column takes the expected time on a known 100 km route; a blown bridge forces a detour or blocks; units cannot cross water except by bridge or ship; replay determinism holds.

**2.2 Fog and sensors.** Sight, radar, recon, identification levels, contact lists, ghosts with age, fog rendering.
Acceptance: an enemy unit is detected, classified and identified at the expected ranges in scenario tests; contacts age and fade; the player's view shows only known contacts; a decoy and a real unit look identical at Classified.

**2.3 Supply.** Sources, flow along edges with capacity, in-supply tests, fuel and ammo effects, convoys, interdiction, pockets, grade-based speed and fuel, seasonal closure of high passes, tunnel and bridge demolition and rebuild by engineers.
Acceptance: cutting one pass edge starves a division on the far side in scenario tests; a loaded column takes measurably longer and burns more fuel over a high pass than on the plains; a high pass closes in a winter date and reopens with a plough team; blowing a tunnel cuts the road and a rebuild restores it in the stated time; supply UI shows lines and shortfalls; encirclement morale effects fire at the stated times.

### Phase 3: Combat (M2)

**2.4 Mountain warfare.** Horizon tables used for radar and optical line of sight, SAM terrain masks, altitude limits for helicopters, mountain infantry penalties, concealment in canyons and forest.
Acceptance: a unit behind a ridge is not seen by a radar on the next ridge and is seen from a peak observation post; a bomber route through a valley avoids a SAM that covers the ridge; a transport helicopter cannot lift at the stated altitude; scenario test of a Western Slope force whose supply depends on two passes.

**3.1 Engagement and morale.** Contact clusters, damage formula, terrain, entrench, frontage, morale, retreat and surrender, ROE; first 20 units.
Acceptance: scenario suite (equal infantry on open ground resolves in about 4 game hours; entrenched defender wins at 1.3:1; a flanked force breaks sooner); formulas unit-tested; no exceptions in a 100-engagement fuzz.

**3.2 Nodes, damage, capture and rebuild.** Integrity, occupation, unrest, reconstruction, buildings stubs.
Acceptance: a city shelled for N hours loses Integrity as specified; capture, occupation output and rebuild timelines match the tuning table; revolt triggers with thin garrison.

**3.3 Air, naval, air defence, missiles.** Sorties, airspace cells, SAMs and interception, naval engagement and bombardment, missile salvos; full roster (58) data-complete.
Acceptance: all 58 units are creatable and behave per their table; bombers get shot down on a SAM route in the scenario test; submarine detection probability matches the model; the AI-free vertical slice (player vs scripted enemies) is playable end to end on the pilot region (M2).

**2.2b Comms reach and emission posture (approved, decision 25).** Links (HQ, city, relay, AWACS), link delay tiers, jammers, Silent, Normal and Active postures. Acceptance: a recon unit cut off from any link delivers its contacts only when it reconnects; a jammer cuts the links inside its radius; a Silent army is seen at a shorter range and its radar is off.

**2.3b Logistics stocks (approved).** Fuel, Ammo and Parts per unit, finite depot stocks, fall-back threshold, save migration that splits the old supply value. Acceptance: an army with no Ammo attacks at 25%; a depot runs dry and the nearest refill is used; the migration keeps old saves loadable.

**3.1b Disabled systems (approved).** Sensors, Weapons, Mobility and Comms can be knocked out for a few game hours, repaired with Parts, faster in a friendly city. Acceptance: a mobility hit stops a column until repaired; a comms hit drops its link.

**3.4 Equipment modules and loadouts (approved).** About 12 modules, fitting time and cost at the right structure, aircraft presets with rearm time, drone payload slot, AI choice by known enemy mix. Acceptance: fitting a module changes the stats and upkeep shown with their why cards; an aircraft rearm takes the stated time.

### Phase 4: Economy (M3)

**4.1 Budget, upkeep, readiness.** Resources, upkeep factors, readiness per army, mobilization, taxes by Integrity.
Acceptance: a nation's daily ledger matches a hand calculation; bankruptcy rules work; readiness changes affect visibility and upkeep.

**4.2 Production, structures, research.** Queues, structure levels and build times, refit, research tree with tech effects.
Acceptance: every unit's `needs` are enforced; research unlocks and bonuses apply; tier gates hold; UI for queues.

**4.3 Market, trade, taxes, missions.** V1 market ported, trade pacts and routes, tax rates with local-opinion effect, missions.
Acceptance: market formulas reproduce V1's price behaviour on a test table; changing the tax rate changes income and local opinion as tuned; bankruptcy has the stated consequences; three missions at a time with resource rewards.

### Phase 4B: City interior (M3)

Depends on 0.2 for the renderer choice and on 4.2 for structures. Chunks 4B.2 and 4B.3 can start on placeholder art as soon as 4B.1 exists. Build order (2026-12-02): 4B.0, 4B.1, 4B.2 and 4B.3, then 4B.5 (can run in parallel), 4B.7, then 4B.4, 4B.6 and 4B.8.

**4B.0 Structure catalogue (sim only).** Add the defences (tower, bunker, anti-air, radar post), depot, recruiting office, clinic and the capital-only national structures to `STRUCTURES`, with hosts and level caps per tier, and the compound cap of about a dozen. Small PR, no UI.
Acceptance: new structures build and respect tier caps in unit tests; the compound count never exceeds the cap; saves migrate.

*Built (4B.0, 2026-12-02):* `STRUCTURES` now has 21 entries: the command post, guard tower, bunker, anti-air site and radar post (multi-instance, capped per tier, flat price per instance), depot (registers a supply depot), recruiting office (-15 % training time a level), reconstruction yard (+50 % Integrity rebuild a level; stands in for the clinic) and the capital-only national ones (strategic command, national university with +6 research points an hour a level, embassy, intelligence agency, strategic silo). Entries marked `soon` are built and counted but their main effect lands in 4B.1 (command post gating), 4B.7 (defences) or later. Compounds and the capital are marks on `Place` (`cmp`, `cap`), granted hourly by `compoundTick`: the state capital is the national capital, Core cities get compounds in population order up to `COMPOUND_CAP` 12 per nation, and a bought mid city gets one if there is room. Losing the capital picks the next Core city automatically for now; the relocation cost and the shock arrive with 4B.7. No save bump: the marks are optional and set by the tick. Bases (added 2026-12-02): `Place.cmp` is 1 for a city compound and 2 for a base compound; `BASE_COMPOUND_CAP` is 6 and counted separately; the map pipeline's `OsmReader.finish()` merges installation parts and absorbs military airfields.

**4B.1 Compound data model and sim rules.** Per-city grid, footprints, placement validation, base-command gating and wall expansion, structure instances with level, queue and local store (resource structures only; taxes stay automatic), collect and collect-all, light placement effects (a few adjacency pairs, area damage), capped multiples of defences, damage by area, save and migration (existing places get default layouts).
Acceptance: placing, moving and removing structures obeys footprints and gating in unit tests; a shelling on a known tile damages exactly the structures in its area; collect moves stock to the nation and respects the cap; adjacency effects match the tuning table; replay determinism holds; a save made before this chunk migrates with default compounds.

*Built (4B.1, 2026-12-02), `packages/sim/src/layout.ts`:* places with a compound carry `lay`, a list of placed instances `{s, x, y, hp, st}` on a square grid (capital 12 to 24 tiles with the command post, major city 10 to 18; the bottom row is the gate road). Footprints are in `FOOT`; multi structures (towers, bunkers, anti-air, radar posts, silos and the new **oil well**) are one instance per level, the rest one instance whose level counts. `build` takes an optional tile (the site is reserved while building), otherwise the free spot nearest the middle; existing structures are laid out automatically by the hourly tick. Edit mode: `moveStruct` ($2M, tile must be free) and `demolish` (half the price back). Light effects: barracks touching a recruiting office train 10 % faster, a reconstruction yard touching the command post rebuilds 25 % faster, a destroyed depot hurts neighbours within 2 tiles for 30. `hitArea(place, x, y, r, dmg)` is the area-damage entry point for 4B.7 and for strikes: damage falls off with distance, a destroyed multi structure loses an instance, a single one a level. Oil wells fill a store ($1.2M an hour up to $30M a well, scaled by health) that `collect` and `collectAll` move to the treasury (the one resource structure for now, in money because the sim has no other national pool yet); taxes stay automatic. Items repair 2 health an hour (x the yard boost) while the place is not under attack. The snapshot's `industry` entries carry `size`, `lay` and `site`. No save bump: `lay` is optional and rebuilt from levels by the tick.

**4B.2 City scene renderer.** PixiJS scene with tilted camera, grid, walls, pan and zoom limits, tile ghost with green and red footprint, drag, hexagonal confirm and cancel, procedural placeholder art, atlas manifest loader.
Acceptance: the perf gate in 17.5a is met on the target phone; placing and moving a structure works by touch at 390 px; art can be swapped by changing the manifest with no code change; tilted look matches the reference feel in screenshots reviewed by Justin.

**4B.3 City interaction layer.** Catalogue sheet, name banner and radial menu (Info, Upgrade, context action), collect bubbles, construction scaffolds and timers, training sheet using the unit roster and queue, city switcher strip, strength number and resource bar, enter and exit transitions from the world map, Deploy through the gate.
Acceptance: from the map, a new player can enter a city, place a barracks, train two units and deploy them in at most 10 taps and under 60 seconds; every radial action opens the right sheet; transitions hold 60 fps; Playwright screenshots in both themes with no horizontal scroll.

*Built (4B.3, 2026-12-02):* `apps/web/src/city/view.ts` is the whole interface around the scene, one `CityView` that reads a snapshot-shaped state from its host and sends commands back, so the same code runs on `/city.html` (practice world in the page, 360:1) and as a full-screen overlay on `/map.html` (worker snapshots). Intel mode place cards of your places with a compound have **Enter compound**. The view has a name banner (city, kind, grid size), the treasury, a city switcher strip, a Build catalogue sheet (cost, hours, level or count against the cap, and the reason when blocked; tapping drops a ghost to place, or raises a level at once), a radial menu on a tapped structure (Info, Upgrade, Train or Collect, Move), an info sheet (why, health, store, Move, two-tap Demolish), a training sheet per structure with queue progress and cancel, collect bubbles over wells with money in them, an amber scaffold with a timer chip on the build site, and Deploy, which leaves the view and centres the map on the gate. Enter and exit fade over 0.22 s and the scene is freed on exit. The rules a snapshot-only screen needs live in `packages/sim/src/viewrules.ts` (`buildWhyView`, `trainWhyView`, `fitsView`, `trainHoursView`) and are tested to agree with `buildWhy` and `trainWhy`. The scene's tap hit test was fixed (it never hit a structure before). Power and the resource bar stay out, as decided.

**4B.4 Living city.** Ambient actors (workers, drilling troops by garrison count, vehicles, aircraft taxiing, radar, smoke, guards), construction effects, day and night from the game clock, damage and ruin states from Integrity, reconstruction work, gate animation, intel peek of an enemy compound at the right identification level.
Acceptance: actor counts follow the sim state (garrison, queue, Integrity) in tests; a bombed city visibly shows damage that heals as Integrity recovers; peeking never shows more than the viewer's identification level; frame budget holds with 150 actors.

*Built (4B.4, 2026-12-02), `apps/web/src/city/life.ts`:* ambient actors are a pure function of the sim state and a clock (`actorCounts`, `actorsAt`), drawn by the scene at about 20 frames a second in one Graphics layer (a still frame when the phone asks for reduced motion). Soldiers drill south of the barracks, one per three garrison points (up to 40), and run to the post under attack in an assault; guards hold the gate and patrol the walls (more when the garrison is strong); workers carry crates between the depot (or command post) and the structures, five when something is being built, three when a unit is queued, one idle; vehicles park beside the motor pool for each unit waiting at the gate, and one rolls out while a unit is in production; an aircraft taxis at an air base; radar posts and labs show a turning sweep line; structures under 40 % health smoke and under 20 % burn, and a place under 50 % Integrity adds ruin smoke (all of it heals as health and Integrity recover); muzzle flashes flicker at the point under attack, more with a stronger attack; a dark blue tint follows the game clock (dusk from 17:00, full dark 20:00 to 04:00, dawn by 07:00). The whole scene is capped at 150 actors (soldiers thin out first). The snapshot's `industry` entries now carry `gar`, `garMax` and `integrity`. Not yet: the gate opening when an army leaves, construction cranes, and the intel peek of an enemy compound (it needs the identification level of the place in the snapshot; left for the chunk that adds enemy compound scouting).

*Built (4B.6, 2026-12-02), `tools/art/`:* the first real art. `structures.ts` draws all 22 structures as original isometric SVG sprites in code (windows, doors, roofs, masts, dishes, tanks, cranes), drawn at twice the tile size so they stay sharp when zoomed. `pack.ts` writes the pack to `apps/web/public/packs/art/` (`manifest.json` with a version and content hash, `structures/N.svg`); the output is committed and a test fails if it drifts from the generator (`npx tsx tools/art/pack.ts` rebuilds it). `ledger.json` records where every asset comes from (all original work, CC0) and a test checks every file is covered. The city view loads `./packs/art/manifest.json` (never cached) and busts image URLs with the hash, so a new pack arrives over the air with no code change; any missing image falls back to the placeholder block. Not yet: unit, worker and terrain art in the pack. Next (decision 46): art pack v2, models rendered to atlases (low-poly 3D); this SVG pack stays as the fallback.

**4B.5 World map presentation.** City icons with nameplate and level, persistent dotted march paths with ETA, hexagonal army banners with portrait, health and fuel pips, close-zoom figures that open from a banner, optional tilt.
Acceptance: banners and paths update with sim state each tick; figures appear only within a zoom and distance threshold and the 2,000-marker budget still holds; hostile and last-known contacts are visually distinct; tilt toggle works without breaking fog or selection.

*Built (4B.5, 2026-12-02), `apps/web/src/map/present.ts`:* the snapshot now carries a march guide per own unit (`eta` seconds at today's speed, `rtOff` and `rtEdges` for the road edges still ahead, `goal` for aircraft, ships and cross-country marches; `marchOf` in `world.ts`). The map draws each moving unit's route as a dotted line in its colour with a dark under-stroke (the selected one in gold and thicker) and an arrival-time pill at the end ("3 h 05 min"), or above the unit when the end is off screen; with more than 12 marching units only the selected one has a time, and from zoom 3 all keep their lines. Own units are hexagonal banners (kind letter as the portrait, strength ring, three fuel pips, red edge when short of supply, cross when broken); hostile contacts are hexagons with a red edge, dashed when only last known, and unidentified blips stay grey diamonds. From map zoom 10 a unit's figure set (the battle view's `FIGURES`) opens out in a wedge behind its banner, one figure per share of strength. In Intel mode your own places carry a nameplate with the owner colour, the name, a star for the capital and `Lv n` (command post level, else the best ordinary structure). Optional tilt is left out for now. The map pipeline now folds every named part of an installation ("Fort Hood Main", "North Fort Cavazos Shoothouse", "Fort Hood Ammunition Storage Area") into one base by its leading "Fort/Camp Name"; this needs another map pack build to show.

**4B.6 Art pack pipeline and first art pass.** Blender or CC0 source to atlas script, art pack versioning and OTA delivery, first real art for the core structures, units and workers, licence ledger.
Acceptance: an art pack builds reproducibly in CI, loads over the air in the app, and replaces the placeholders without a code change; every asset has a recorded licence; first pack is at most 30 MB.

**4B.7 Base assault (last stand).** Breach trigger from the map fight, compound combat phases with structures as defences, Emergency orders with garrison positioning (entrance, walls, defences, repositioned as the enemy moves in), phases of 30 to 90 game minutes, capture rules, capital shock and relocation, AI assault and defence of compounds. Tier rules and town purchase are already built (PR 53) and only get the compound cap here.
Acceptance: an attacker that wins the map fight triggers a breach and the assault phases resolve in scenario tests; bunkers, towers and anti-air measurably change outcomes; capturing a capital applies the documented shock and the game continues; the player can relocate the capital; the player can post and move the garrison between positions and the posting changes outcomes; the AI takes and defends compounds in soak runs.

*Built (4B.7, 2026-12-02), `packages/sim/src/assault.ts`:* a place with a compound no longer falls by hostile troops standing on its node; when the map defenders are gone and an enemy ground force is within 2.5 km, an **assault** starts (`Place.as`, snapshot `assaults`). Four phases (Perimeter, Outer ring, Inner ring, Command post), each 30 to 90 game minutes: longer the better the defence is against the attack. Attack is the hostile units' strength times attack stat times 5. Defence at the point attacked is the garrison standing there plus the structures that cover it, scaled by their health: towers and bunkers within 5 tiles of the gate defend the Gate, other towers the Walls, other bunkers the Defences, barracks, motor pool and depot the Inner ring, the command post the Command post (so placement matters). Garrison points: 30 plus 8 a barracks level, 6 a recruiting office level, 20 for a base, 12 for the capital; they refill 1 an hour and fall as the attack lands at the front. Each sweep the defence thins the attackers, the attack hurts the garrison there, shells structures at the point of attack (`hitArea`) and wears Integrity. When a phase ends the attacker breaks through if its remaining strength still beats the defence at that point, otherwise it is thrown back; three repulses and the attackers lose 40 morale and withdraw, with a 6 hour rest before another assault can start. The attacker re-picks the weaker of Gate and Walls every 20 minutes. **Emergency orders** (city view, red Defend button, `posts` and `reserve` commands): stand the garrison at five posts (Gate, Walls, Defences, Inner ring, Command post) in steps of 10 %, with presets, and commit the reserve ($8M, +16 men, only during an assault). Computer nations post their garrison at the point of attack by themselves. When the last phase falls the place changes hands: Integrity -15 %, every structure loses a level and more are wrecked, queues are lost. **Capital shock:** losing the national capital takes 15 % of the treasury, wipes current research progress, costs the nation's units 15 morale and leaves it without a capital; the player moves the capital to another Core city with a compound for $120M (`relocate`, a button on that place's card), a computer nation does so after 6 hours and an idle player after 24 game hours for nothing, so the game always goes on. The map shows a pulsing red ring and "ASSAULT" on the place and a toast when it starts, when it breaks through and when the capital falls. Save v26 adds `shock`. Not yet: anti-air against air attackers (air units do not take part yet), demolition, evacuating staff, calling relief as an order (move units yourself), and the compound scene showing the fight (4B.4). Numbers are Claude defaults.

**4B.8 Take command (full hands-on last stand; comes after Emergency orders).** Compound-level unit movement and targeting in the sim, selection and orders UI inside the base, instant switching between Emergency orders and Take command, AI use of the same layer.
Acceptance: a player can win a scenario last stand by hand that the automatic defence loses, and vice versa; switching modes mid-fight keeps state; no desync between the auto and hands-on resolution in replay tests; touch controls work at 390 px.

### Phase 5: Nations, AI and deterrence (M3 to M4)

**5.1 Nations, personalities and perception.** Six-weight personalities, per-nation knowledge, perceived strength with uncertainty.
Acceptance: perceived strength of a test nation tracks truth with the expected error bands; cautious versus reckless readings differ as designed; no AI code reads ground truth (enforced by a lint rule or a test harness that blocks it).

**5.2 AI strategic layer and the escalation ladder.** Utility, thresholds, hysteresis, ladder steps, ultimatums, backing down, near-misses.
Acceptance: the deterrence test of section 20 passes in direction (visible versus hidden strength); the ladder gives at least 12 game hours of warning in 90% of wars; near-misses are logged with the blocking term.

**5.3 AI operational and tactical layers.** Force roles, theater commands, campaigns, fortify-by-threat, supply planning, air and fleet missions.
Acceptance: AI-only 100-day soak runs on three seeds without freezing; at least a third of nations are in some war at some point; AI wins and loses wars; no exceptions; CPU within budget.

**5.4 Diplomacy and influence.** Treaties, proposals, opinion breakdown, coalitions, restoration, peace talks with war goals, Influence score and actions, union of states.
Acceptance: every proposal returns an accept or refuse with a reason; treaty breakups and coalitions occur in soak runs; peace deals apply; peaceful union works end to end in a scripted scenario.

**5.5 Espionage, decoys, parades, alerts.** Agents, cover and counterintel, incidents, decoys and exposure, parades, alert levels.
Acceptance: catch chance matches the formula over 1,000 trials; exposed decoys remove their contribution to visible strength and set the credibility penalty; a parade changes the AI's perceived strength for the stated duration; the deterrence test still passes (M4).

### Phase 6: Interface and onboarding (M4 to M5)

**6.0 Battlefield view (done 2026-12-01).** `/battle.html` runs a skirmish on a practice range in style A with the three zoom bands (map symbols, counters with echelon marks, unit figures with health bars), tap to select, tap to move across country (`maneuver`, 40% of road speed), Select all, Stop, minimap, objective banner, fire tracers, fog from own sight and a battle report from the sim's battle events. Next: open it from a contact on the real map ("Zoom to battle"), with that place's roads and relief.

**6.0a Transport and airlift (2026-12-01).** Board and unload orders, carrier capacity in slots, loading and unloading times, units aboard moving with and sharing the fate of their carrier, transport aircraft between airfields (section 7.1); Board and Unload buttons on the map's unit card. Later in the same lane: APCs with their own infantry, and paratroopers who drop from transport aircraft.
Acceptance: a foot patrol in a truck reaches a town 50 km away many times sooner than on foot; a truck cannot carry more than its slots; a carrier that is destroyed destroys its passengers; a transport aircraft refuses to load away from an airfield.

**6.0b Home awareness and stealth (2026-12-01).** States held per nation, local reputation per state, home awareness by reputation with vaguer reports and rumours as it falls, an intel overlay (clear, hazy, grey) and a per-area intel card with the actions that raise reputation, local intel abroad, stealth units and their detectors (section 6.1a); Special forces team and Sensor team units.
Acceptance: an enemy unit anywhere in a held state is a contact without any own unit near it; its detail drops with reputation; a special forces team inside the state stays unseen until a Sensor team comes within 8 km; abroad nothing is seen beyond own sensors except blips where reputation is 60 or more.

**6.0c Places tiers and purchases (queued 2026-12-01).** Justin: core cities are a state's main ones (Texas: Austin, San Antonio, Dallas, Houston, El Paso), mid cities can be bought (Corpus Christi, Killeen, Plano), small towns (Lampasas, Elgin) carry local reputation and population intel, and airports and military bases can be bought too. An unhappy place can be bought away by another state, and letting a place go can be the better deal, so purchases and diplomacy both move places. Proposed defaults: tier from population (core above 500,000 or a state capital, mid 50,000 to 500,000, small below), a price from population, integrity and the seller's reputation of the buyer, and a place sells only when its local reputation of the buyer is at least 50 and of its holder below 40.

**Built (6.0c, 2026-12-01).** `packages/sim/src/places.ts`. Tiers come from the pack: core is a city or town above 500,000 people or a state capital (Texas: Houston, San Antonio, Dallas, Fort Worth, Austin, El Paso), a city is 50,000 to 500,000 (Corpus Christi, Killeen, Plano), a town is below 50,000 (Lampasas, Elgin), and airfields, ports and military bases are sites (bases are read from OpenStreetMap: named military land such as Fort Cavazos, not armouries). Holding a state gives its holder every place in it nobody holds yet. Price in millions: about $1M per thousand people (at least $5M), airfields $120M, ports $80M, bases $250M, times 0.5 to 1 by Integrity and 1 down to 0.75 as the locals like the buyer more. A sale needs the buyer's local reputation at 50 or more and the holder's below 40, the money, and no troops taking the place; core cities never sell. A sale is lawful (the place does not revolt back to the seller). A holder can hand a place to another nation for nothing. Each place can carry its own local reputation, which overrides its state's for what its locals tell within 15 km (so a friendly town is an intel post in a hostile state). Treasury per nation (`funds`, millions) is the seed of the Phase 4 budget; the map demo starts each side with $2,000M. Save v12.

**6.0e Territory borders (decided 2026-12-01).** Justin: "We need a way to show your border in a good way." Picked option C, front-aware: a soft glow just inside each nation's land in its colour, a thick two-colour line where two rivals' land meets (the front), and a light dashed line elsewhere. The land itself stays clear so terrain and roads read on a phone; states where the locals tell you little get a fainter line, matching the Intel shading. Drawn from real state outlines exported by the map pipeline (the mockup used the coarse state grid). Mockup: project file design/border-options.png. Built 2026-12-01: `drawBorders` in `apps/web/src/map/main.ts` draws each nation's held states from the snapshot's `holders` list (ownership is public), finds the state across every outline segment from the state grid, and fades your own states' lines by intel clarity. The map pipeline now tags each outline ring with its state (`borderState`) and simplifies closed rings correctly (outlines were empty in packs up to mappack-7).

**Borders follow captured ground (Justin, 2026-12-02; planned, chunk 6.9).** A captured town moves the border at county level: the border follows county edges (the built `countyEdges` raster), a county counting as yours when your control share is the largest. The place keeps its sight bubble exactly as now; no extra marker is added. Own-state lines still fade by intel clarity.

**6.0d Logistics layer (queued 2026-12-01).** Justin: "if you need ammo or fuel or parts or anything supply wise it should also work that in. The military is very good at logistics." Units carry ammunition, fuel, spare parts and rations, used by activity (fighting burns ammo, driving burns fuel and parts, everything eats rations). Depots hold stocks drawn from the national economy; truck convoys carry them along supply lines that can be cut, ambushed or bombed; ports and airlifts bypass land routes. Shortages lower readiness: no ammo halves attack, no fuel stops vehicles, worn parts slow them and raise breakdowns, no rations wear morale. Builds on the existing supply reach, depots and the supply stock of section 7.

**Built (6.0d with 2.3b, 2026-12-01).** `packages/sim/src/supply.ts`. Every unit carries Fuel, Ammo, Parts and Rations in percent (the old single supply value became Rations; save v13 copies it into Ammo and Parts). Use: driving burns fuel as before; a unit that fires uses 0.15 % ammo per 30-second sweep (a full load lasts about 5.5 hours of steady fire); vehicles wear parts per hour on the move (armour 6 %, recon 4 %, trucks 3 %, foot 1 %) and half a point per strength point lost; every crew eats 2 % rations an hour (about two days carried). Effects: no ammo hits at 25 %; parts below 25 % slow a unit down to half speed at none, and with none breakdowns cost 1 % strength an hour; no rations halves attack, stops morale recovering and costs 3 morale an hour; no fuel stops a vehicle. Depots hold finite stock in points (one point refills one percent of one unit): 1,500 of each at placement, up to 5,000, restocking 30 an hour by themselves when they stand at a place their owner holds, and 5 points of each per $1M bought with the treasury. A unit within 250 km by open road draws each stock from the nearest depot that still has it (10 % fuel, 5 % ammo, 2 % parts, 0.2 % rations a minute), so a dry depot passes the job to the next. Truck columns carry 300 points, hand them out to friendly units within 3 km anywhere (convoys reach past depot reach and can be cut or ambushed on the road), and reload at a depot within 3 km. Standing fall-back order per unit (default 25 %, Off/25/50 on the unit card; migrated units start Off): an idle unit with fuel, ammo or strength below it drives once to the nearest depot in reach.

**6.1 Command interface.** (2026-12-02: the map's default view already selects units and places by tap without Intel; Intel is now an optional lens and the test tool (⋯ menu) is a test-only sheet for placing units, running scenarios and flipping debug switches (`apps/web/src/map/testtool.ts`). Built 2026-12-02 (first slice, `apps/web/src/map/main.ts`): press and hold on empty ground then drag draws a selection box, a Select all button sits bottom right when you own two or more units, Add units toggles banners in or out, and a multi-selection card gives Stop, Posture for all, Group company or battalion, Split up, Move off road and Clear; one tap on a place sends everyone by road, sea or air with the slowest arrival time. Second slice (same day): the top bar is now Land/Sat/Dash plus HQ, Fit, Inbox and a ⋯ menu (Route, Intel lens, Counties, Supply, Key, Auto-slow, Test tools: Place units), so it fits 390 px; the Inbox lists contacts, fights, assaults and a lost capital with the time and a Show link (`apps/web/src/map/inbox.ts`); Auto-slow (on by default, remembered) drops time to 15:1 for a new contact, 4:1 for a fight and 1:1 for an assault or lost capital. Third slice (2026-12-02, `packages/sim/src/standing.ts`, `away.ts`, `apps/web/src/map/orders.ts`, `away.ts`): **standing postures** Hold (return to the post and dig in), Defend sector (10, 25 or 50 km: drive out to meet a fresh hostile contact inside the sector, return to the post) and Patrol (2 to 6 waypoints, loop with a 2 minute pause); ground units on roads only, posts only on land the nation holds, never leaving it; a hands-on move, Stop or board clears the posture; fall-back for supplies pauses it; the Orders button is on the unit and multi cards. **Away mode groundwork:** the map keeps your game in IndexedDB (autosave every 20 s and when the page hides), resumes it on the next visit and runs the missed time on standing orders, capped by the Away setting (8, 12, 24 or 72 h, default 12; Live or Paused when closed), with a While you were away briefing; the `attacksWhileAway` setting (off by default) makes computer nations hold their fire against you while Away mode runs (they keep climbing the ladder; held attacks are counted). **Alerts:** `lookahead` runs a copy of the world forward on standing orders and lists the alert moments (assault, place lost, ultimatum, mobilization, war); the web page schedules them as system notifications only while the page is alive in the background. A closed web page cannot be woken, so closed-app alerts need the Android app: Capacitor Local Notifications scheduled from the same list (still to build). Save version 28.) Selection, standing postures, hands-on orders, army splitting and merging, route and ETA, time controls and auto-slow, alerts and inbox.
Acceptance: every order type is reachable in at most three taps from the map; playtest script runs without a dead end; works at 390 px.

**6.2 Intel, diplomacy, economy panels and the dashboard.** Threat meters with reasons, the ledger, contact list, nations dashboard, treaty and opinion screens, market and production UIs.
Acceptance: every meter has a "why" card; Playwright screenshots in both themes; contrast checks pass; colour-blind palette verified.

**Built 2026-12-02 (first slice, `apps/web/src/map/hub.ts`).** A Hub button in the map's top bar (Fit moved into the ⋯ menu) opens a full-screen sheet with five tabs. Nations: a dashboard of your treasury, net a day, states held and wars, then one card per nation sorted by Intent with a labelled meter, step, treaty chip and a badge for offers and ultimatums; a card opens that nation's screen (Intent meter and six-step ladder, why card, ultimatum buttons, opinion terms as signed bars, treaty proposals and replies, influence, aid and union). Intel: contact list (newest first, dashed when stale, tap to centre), deterrence ledger with the blocking term, news, alert level. Money: budget bars, tax-rate stepper, research picker, missions. Build: your places with structures, garrison, integrity and queues, tap to open the place card. Market: price index per stock with Buy and Sell 100 at your first depot. Every meter prints its number and step in text and each step has its own colour and stripe pattern; buttons are 44 px tall; light and dark checked at 390 px with a contrast script (all text 4.5:1 or better). Left for later: drag-reorder, per-structure build menus inside the Build tab, depot picker in Market.

**6.3 Onboarding scenario and milestones.** Guided pilot scenario, Chronicle, milestone engine.

**Built 2026-12-02 (6.3, `packages/sim/src/scenario.ts`, `apps/web/src/map/onboarding.ts`, `hints.ts`, Story tab in `hub.ts`).** A fresh map page opens a **start sheet** instead of an empty map (`?sandbox` skips it; so does "Skip setup"): step 1 picks the home state (11 cards with a profile computed from the pack, ranked against the other states: ports, population, high ground and passes, neighbours and crossing roads, airfields and bases; **Recommended: Colorado** and **Random state** buttons), step 2 picks the **chapter** (The Quiet Border by default, The Reunion, or none) and the **game mode** (Guided start for the first game, Standard after; Hardline AI, Peaceful sandbox, Tuned sandbox), with an Adjust settings block (opening peace 3 to 60 days, AI pace Gentle/Slow/Aggressive, provocation, attacks while away; changing a preset marks the game Custom, and the Tuned mode never counts for milestones). Begin sends one `scenario` command: you hold the home state with $2,000M, the other 10 states become 6 to 7 computer nations of one or two states each (so a peaceful union stays possible; they are named after their states), archetypes come from a fixed mix, the opening peace, the away rule, the provocation rule and the AI pace are set, and the game starts at 1:1. The **Guided start** picks the neighbour next to you as the **coach** (an Opportunist): inside the opening peace it may climb to Mobilizing (never to an ultimatum or war) so you can practise showing strength and watching its Intent fall; on an unarmed player it reaches Tension in about 2 game days and Mobilizing in 3, so the lesson takes about 20 real minutes at 240:1. **Peaceful sandbox:** a computer nation stays Cold toward you unless provoked (at war, a caught spy, a treaty you broke, its places taken, your troops on its land, or you hold four or more states); the nation screen says "Calm: not provoked". **AI pace:** Hardline lowers the attack bar by a third; no pace changes AI income. **Milestones and Chronicle:** an hourly engine (`scenarioTick`) keeps the peace streak (a war or a lost place restarts it), the Chronicle of firsts (first unit, treaty, technology, Tension, Mobilization, ultimatum, deterrence, war, peace, union, places lost and gained, rebuilt city, capital lost), and the chapter's milestones; reaching the main goal adds a Chronicle entry and play goes on. The Hub has a sixth tab, **Story**, with the briefing, opening-peace days left, the goal and milestones with progress bars and text, the streak and the Chronicle with **Copy as text** and **Save as file**. **Hints:** the Guided start shows an 8 step hint card (look, time, HQ, raise a force, Hub, watch the coach, Story, done) that notices each step being done and can be skipped or hidden; Standard gets a How to play card (⋯ menu) with six one-tap answers. A New game entry in the ⋯ menu starts over after a confirmation. Save version 29.

Chapter A1 changes to fit 1:1 time: the first milestone is "a quiet first week" (seven game days, was a year) so it is reachable in the first hours; A2's fourth and fifth milestones are "hold two states for 30 days" and "hold five states for 30 days" (the coalition milestone needs coalition tracking and moves to a later pass). Not done in 6.3: a scripted tutorial scenario with a fixed map position, real-leader names, the Reunion goal's "by force" count shown apart from consent unions (both are in the Chronicle), per-slot save names (one slot, `map-session`).
Acceptance: a new player with no instructions completes the tutorial scenario in about 20 real minutes in test sessions; milestones fire and persist; Chronicle exports as text.

**6.4 Orders you can trust (planned 2026-12-02).** Queue orders given to a formation that is regrouping, never drop an order silently, a reason for every refusal, an order echo (map line, card line, Inbox), a tidied unit card (Order, Stop, More, Details), distinct automatic names (no more eight "Armoured column"). Acceptance: a new company given a move order says when it leaves and leaves on time; every refusal shows a reason within one tap; merge-list names are all different; works at 390 px.

**6.5 Platoons and divisions.** Platoon label and auto-names, the `Division` record with automatic assignment by arm, Forces tab list, select-all-in-division, division orders expanded at the sim boundary, save migration. Acceptance: every unit has a division after loading an old save; one tap sends a whole division, each at its own pace, with earliest and latest arrival shown.

**6.5b Organise screen.** Tree, filters, tick and Move to..., drag, Swap, Loose bin, Auto-organise, Undo, Bring together at..., Move to group on a banner; commands `assign` and `regroup` with a reason for every refusal. Acceptance: a platoon moves to another division in two taps; moves out of a company and back; apart units get Bring together; works at 390 px with 40 platoons.

**6.6 Intentions.** `intent.ts`, Order sheet, target-aware chips, preview, Declare war path, order list. Acceptance: every intention reachable in at most three taps; Attack and Occupy refused with a reason against a nation not at war with you; Garrison on land you do not hold refuses; Away mode runs the result as a standing posture.

**6.7 Occupation and unrest.** Section 9.6 rules, Unsettled and Secured, Unrest, Required presence, tax ramp, uprising, Leave X behind, Inbox warning, AI leaves presence, place card lines. Acceptance: a town taken and left empty rises in the rule's time; the same town with its Required presence goes Secured and pays full taxes; the AI keeps garrisons; determinism and soak tests unchanged.

**6.8 Corps and Governor policy.** `policy.ts`, Policy tab, cascade, Set here and Reset, why lines, defaults for new units. Acceptance: changing Land corps readiness changes upkeep and every unit that inherits it; a division value wins and shows "set here".

**6.9 County border.** Border follows county control (section 6.0e). Acceptance: a captured town moves the line by at least its county; front-line style and intel fading kept; place sight bubble unchanged.

### Phase 7: Platform and updates (M5)

**7.1 Android app on the new stack.** Move the Capacitor project, native data-pack storage, background pause and resume, app icon and splash retained.
Acceptance: signed APK installs over the V1 app (same key and appId), launches V2, V1 reachable via `/classic/` in browser, data pack downloads natively, game pauses on background and resumes exactly.

**7.2 OTA update system.** Signed manifest, bundle download and swap, rollback on failed boot, data packs and tuning hot updates, channels, in-game update screen.
Acceptance: an update from version N to N+1 applies without a new APK in a test device; a corrupted bundle is refused; a bundle that fails to boot twice reverts; a save made on N loads on N+1.

**7.3 Away mode and phone alerts.** *(Groundwork built 2026-12-02: catch-up, hold-fire rule, lookahead list, page alerts, briefing; see 6.1. Still to build: the Android notification bridge, quiet hours and notification settings, the 5 second 12 hour budget check in a real browser.)* Clock modes (Live and Paused-when-closed), macro-tick catch-up up to the cap, standing-orders-only caretaker, return summary, lookahead simulation that schedules exact local notifications when the app closes, notification settings and quiet hours, fallback background job if needed.
Acceptance: 12 real hours of away (the default cap; 72 as a stress test) completes in under 5 seconds of real compute; the player's nation never declares war or attacks in away mode; the scheduled notification times match the events produced by the real catch-up in 20 seeded runs; cancelling and rescheduling on reopen leaves no duplicates; a summary lists events.

### Phase 8: Scale to 50 states and polish (M5 and beyond)

**8.1 Level of detail and scheduling.** Full, coarse and abstract levels, staggered AI, memory budgets.
Acceptance: a 50-state AI-only soak on a desktop completes 100 game days within a set time; tick budget holds on the target phone with a pilot-region player.

**8.2 Theater packs.** Pipeline runs for the remaining theaters, per-theater download in app.
Acceptance: each pack passes the same graph acceptance checks as 1.1; imagery licence confirmed; sizes within targets or the bucket decision is made.

**8.3 Nuclear weapons.** Gating, effect, fallout, diplomatic consequences, AI use rules.
Acceptance: use produces the documented effects and opinion penalties in a scripted scenario; AI with weapons use them only under the stated rules in soak runs.

**8.4 Balance pass and beta.** Seed tables tuned from soak and play, difficulty levels (AI competence), accessibility, performance pass, public beta channel.
Acceptance: first nation eliminated and wars per 100 game days within ranges set in 5.3; deterrence directional test still passing; no known crashes; beta channel live.

**Added 2026-12-02 (options note decisions 32 to 38).** Chunks, in order: held-place sight bubbles and radar post levels; engineer field works with the small catalogue; capital 32x32, mid-city promotion and removal of the compound cap; research range techs and radar modules; unit grouping into companies and battalions (once chosen); county control share and shading once the map pack has county assignment.

**Chunk 2.5 Sensors and counters (proposed 2026-12-02, `docs/SENSORS-AND-COUNTERS.md` section 9).** S1 contact track and detail card, S2 sensor resolution and AWACS ground mode, S3 mobile radar, S4 class matrix (S/H/A/N), S5 radar horizon, jamming and anti-radar strike, S6 surveillance aircraft and recon drone, S7 AI use. Acceptance: tapping an enemy blip shows what saw it, its quality and heading; every row of the counter matrix marked Built or Partial has a test where the counter wins.

## 22. Risks and mitigations

| Risk | Why it matters | Mitigation |
|---|---|---|
| Rendering performance on phones | fog, 20,000 edges and thousands of markers can drop frames | spike first (0.2), budgets as gates, level of detail |
| Sim cost at 50 states | 5,000 or more units | three detail levels, staggered AI, typed arrays |
| Deterrence not fun | if the AI is too predictable players cannot read it, if too random deterrence feels unfair | explainable Intent with reasons, hysteresis, ladder with warning windows, the regression test |
| Imagery licence | satellite art could block release | review in 1.2, public-domain only by default, terrain view as fallback |
| Pack size and hosting | Pages 1 GB limit, release downloads and CORS in browsers | pilot on Pages, native downloads from releases, bucket decision at 8.2 |
| OTA bundle bugs | a bad update can brick the app | signed manifest, staged apply, rollback on failed boot, previous bundle kept |
| Pacing | days of play can feel empty | auto-slow on events, time controls, milestones, short session design, balance pass |
| Scope | very large | strict phase gates, vertical slice at M2, every chunk shippable |
| Art volume and consistency | the city view and animated armies need a lot of art, which I cannot produce alone at production quality | engine built on procedural placeholders first, data-driven atlas manifest, CC0 libraries or a commissioned artist, art packs delivered over the air, decision at open question 15 |
| Last-stand complexity | compound combat is a second battle layer on top of the map | reuse the same engagement rules, auto-resolve with a few hands-on orders, own chunk 4B.7 after combat and compounds exist |
| Reference-game similarity | Justin's references are a commercial game | take interaction and feel only; original art, names and layouts; licence ledger for every asset |
| Sensitive subject | real places and war | abstract presentation, no gore, civilian damage framed as infrastructure and consequence |
| Save migration across the rebuild | V1 saves cannot carry over | V1 stays at `/classic/` and in the existing APK flow until retired, with a note in What's new |

## 23. Open questions

1. *Decided:* the default is true 1:1 real time, with speed controls (4:1, 15:1, 60:1, 240:1 and Skip to next event) and a time shift to compress waiting. *Decided (2026-12-01):* a game started at 1:1 defaults to Live clock mode.
2. *Decided:* the pilot includes Texas and the Rockies (TX, OK, NM, CO, KS, AR, LA, UT, WY). *Decided (2026-12-01):* Nebraska and Arizona are added, 11 states in all.
3. *Decided:* Away mode is included as an optional mode so phone alerts can work (lookahead alerts, section 4). *Decided (2026-12-01):* the default cap is 12 hours. Alerts default on in the Android app.
4. *Decided:* the player picks the starting state and starts with the capital plus a few cities and towns; the home state is safe and the rest must be explored. *Decided (2026-12-01):* the safe opening lasts a week or more of game time.
5. *Decided:* real leaders are fine for AI nations (section 13.4a). Mitigation: personalities are assigned by the design, a toggle shows generic titles instead, and no real political parties. *Decided (2026-12-01):* current governors only.
6. *Decided (2026-12-01):* keep the name **Frontline USA**.
7. *Decided (2026-12-01):* nuclear weapons are available as a deterrent and are not to be used casually. No separate setting; the safeguards are in the design (huge diplomatic and fallout costs, a multi-step launch confirmation, and AI that treats first use as grounds for coalition against the user). Tuning keeps use rare.
8. **V1 retirement.** Keep `/classic/` indefinitely, or retire it once V2 reaches beta?
9. *Decided:* selectable AI difficulty and personalities, plus a sandbox tuning mode with sliders (games using it are marked Tuned).
10. **Hosting for large packs.** If the full pack exceeds the Pages limit, is a free external bucket acceptable for downloads, or must everything stay on GitHub?
11. **Imagery.** If public-domain imagery is too coarse to look good at city zoom, is a stylised satellite look (terrain plus land cover) acceptable?
12. **Sound.** Confirmed as later. Is a basic alert sound set wanted at M5 or after?
13. **iOS.** Keep the door open only, or plan an iOS build after Android?
14. *Decided:* several save slots. Still open: export and import a slot as a file is planned, and cloud sync is not in V2.0.

15. *Decided (2026-12-01):* Justin wants options for design choices, and leaves the method open. Options and a recommendation are in `docs/ART-OPTIONS.md`; placeholder art is used meanwhile and the decision does not block the build.
16. *Decided (2026-12-01):* collection is **by tap, into a pool that is not capped**. Structures accumulate output while you are away and a tap collects it; nothing is lost to a cap, so a long absence never wastes production. The "collect all" shortcut and automation upgrades from the earlier plan remain optional conveniences, not a requirement.
17. *Decided (2026-12-02):* **light rules.** Players drag and place structures on a grid; area damage plus a few adjacency pairs matter; no power lines or deep chain rules.
18. *Decided (2026-12-02):* single instances with levels, plus **several defences per city, capped** (about 4 to 6 each of towers, bunkers, anti-air).
19. *Decided (2026-12-01):* the battle view is **style A, the top-down tactical map with NATO-style counters** (mockup `docs/mockups/frontline-v2-combat-mockups.html`). Diorama and drone-feed styles are dropped. The battle report shows the per-battle modifier breakdown, killed, wounded and prisoners, and a retreat reason; the simulation already records these (`BattleEvent` in `packages/sim/src/combat.ts`).
20. *Decided (2026-12-01):* the diplomacy hub is **hub A, a list of nations with an Intent meter and reasons per neighbour** (mockup `docs/mockups/frontline-v2-diplomacy-mockups.html`). The web-style hub is dropped. Army management, the treaty composer with an AI answer preview and the spy screens follow the same mockups.
21. *Decided (2026-12-01):* aircraft may fly over any terrain at their ordered altitude; ships may move only on water (water mask in the map pack, `sea.bin.gz`); the starting speed is 1:1 with the speed buttons; the satellite view stays stylised.
22. *Decided (2026-12-01):* in the battle view (style A) NATO-style counters are the default zoom level; zoomed in far enough (including in the last-stand view) the counters give way to the individual units drawn as figures. The build has three zoom bands: map symbols, counters with echelon marks, individual unit figures.
23. *Decided (2026-12-01):* on the HUD the lower speed buttons (1:1, 4:1, 15:1) stay visible and the high ones (60:1, 240:1, Skip) are tucked behind one button to save room. The city base needs a better-looking art pass than the placeholder blocks; it follows once the mockup screens are finished.
24. *Decided (2026-12-01):* the city compound art direction is **base art style A, clean modern low-poly** (mockup `docs/mockups/frontline-v2-start-mockups.html`, Base art tab), replacing the placeholder blocks.
25. *Decided (2026-12-01):* five mechanics from `docs/RESEARCH-COMMAND-MECHANICS.md` are approved: (a) equipment modules (1-2 slots on ground and sea units, about 12 modules) and aircraft loadout presets (3-4, no per-pylon editing); (b) Fuel, Ammo and Parts stocks per unit plus finite depot stocks, with a standing fall-back threshold per army (default 25%); (c) comms reach: contacts reach the national picture only through links (HQ, city, relay, AWACS, later satellite), and jammers cut links; (d) emission posture per army (Silent, Normal, Active); (e) disabled systems (Sensors, Weapons, Mobility, Comms) from damaging hits, repaired with Parts. The AI uses all five from its own fog-limited picture; difficulty changes how well, never what it gets. The text is merged into sections 6.2, 6.5, 7, 8.0, 9.1 and 16.4; the roadmap chunks are 2.2b, 2.3b, 3.1b and 3.4.
26. *Decided (2026-12-02):* **Power** is just the strength score shown on the HUD. A power-supply resource is skipped for now. Justin: it "could be cool to look into", so revisit it later as a possible resource (drop the "needs power" line from the mockup meanwhile).
27. *Decided (2026-12-02):* one **national capital**, chosen from the Core cities and relocatable; other Core cities are major-city compounds. About a dozen compounds in total, including mid cities Justin buys (for example Corpus Christi); everything else is menu-only.
28. *Decided (2026-12-02):* collection by tap applies to **resource structures only**; taxes stay automatic.
29. *Decided (2026-12-02):* last-stand phases last about 30 to 90 game minutes.
30. *Decided (2026-12-02):* art is procedural placeholders for 4B.2 and 4B.3, then CC0 plus scripted Blender renders at 4B.6.
31. *Decided (2026-12-02):* Emergency orders ship first, including **garrison positioning** (post the garrisoned troops at the entrance, walls or defences and reposition them as the enemy moves in). Full hands-on Take command (4B.8) comes later.
32. *Decided (2026-12-02):* **no cap on compounds** (replaces the dozen in decision 27; the base cap of 6 goes too). A new game starts with about 5, each upgradable; mid cities get one on purchase and can also be promoted for a fee. Cost and upkeep are the brake.
33. *Decided (2026-12-02):* the national capital's top size is **32x32**, growing from the command post.
34. *Decided (2026-12-02):* held places lift fog by tier (section 6.1a); a mostly-yours county becomes visible, over 50 percent fully and 25 to 50 percent as blips (counties built later).
35. *Decided (2026-12-02):* radars upgrade three ways: radar post levels (range up, signature louder), research raising range, and range modules on mobile radars (section 6.2). Upgrades never add attack power.
36. *Decided (2026-12-02):* engineers build **field works** (observation post, radar site, relay, field depot, repairs) on land you hold, and also speed builds in places. Field works are fragile, show on enemy radar when active, need supply, never become a last stand.
37. *Decided (2026-12-02):* **claiming ground**: ownership comes from places you capture or buy; county shading shows control share; outposts extend sight and supply but never ownership; walking across land never claims it. Drawn zones with standing orders are later, only if play shows a need.
38. *Decided (2026-12-02):* build order is Justin's "whatever's best": held-place sight and radar levels, then field works, then capital size and promotion, then counties.
39. *Decided (2026-12-02):* unit grouping uses a Group button, drag-to-merge with long-press split, and a Form battalion auto-pick (section 7.1, Armies and transfers).
40. *Decided (2026-12-02), replaced 2026-12-03:* a starting nation's bases and compounds came **partly built**; Justin then chose empty starts with cheap, quick level 1 buildings (section 11.4) (2.1 of the interiors plan: capital plus the four biggest held cities get compounds, about 5 in all).
41. *Decided (2026-12-02):* losing the capital is a shock, not a game over: a **new capital is picked after a short delay** and the player can always rebuild (section 16.7, 4B.7).
42. *Decided (2026-12-02):* grouped units get **auto-names that can be renamed** (companies, battalions); the Group button is the main path (decision 39).
43. *Decided (2026-12-02):* radar post level 3 costs money plus **one research step** (Phased-array radar); a place you lose keeps its old owner's view for **3 game hours, fading** rather than vanishing; engineers sent on field jobs **can be captured or killed on the way**.
44. *Decided (2026-12-02):* sending engineers on a field job costs a **small upfront price plus upkeep while they are away**.
45. *Decided (2026-12-02):* a place handed back by a treaty or peace deal **keeps its buildings**; buildings destroyed in an invasion stay destroyed.
46. *Decided (2026-12-02):* building and unit art direction is **B, low-poly 3D render**. One style-neutral model description (buildings, units, workers) is rendered offline by a script (Node, headless Chromium and three.js, which runs in CI; Blender may replace it for hero pieces) into WebP atlases with the manifest, units at 8 headings, day and night by tint or a second set. The first art pack is expected at 15 to 30 MB over the air. The current SVG pack stays as the fallback. First art thread (before Phase 7, the Android app): port the 22 structures and about 12 key units, then the rest of the roster, workers and terrain. Options and mockups: `design/art-options/` in the project files. Not asked: realistic versus cartoon; default is realistic modern military.
47. *Decided (2026-12-02):* sensors and counters (`docs/SENSORS-AND-COUNTERS.md` section 12): AWACS sees aircraft, ships and heavier ground movers, not people; fixed and mobile radar both exist; radar identifies at about 30 percent of its range and upgrades grow range and identification; anti-radar strike with counters; night and weather later.
48. *Decided (2026-12-02):* the S/H/A/N class matrix becomes the next combat chunk, since without it most units have no real counter.

49. *Decided (2026-12-02):* the **Governor is the player**, setting a policy per corps (section 16.4a). An appointed officer can be added later.
50. *Decided (2026-12-02):* every unit gets its **division automatically by arm**; the player can rename divisions and move units.
51. *Decided (2026-12-02):* corps are **Land, Air, Sea, plus Strategic once you own missiles**.
52. *Decided (2026-12-02):* an order to a **regrouping formation is queued** and starts when the regroup ends; orders are never dropped silently.
53. *Decided (2026-12-02):* a taken town pays **50 percent taxes while Unsettled and 100 percent once Secured**.
54. *Decided (2026-12-02):* an **uprising returns the place to its first owner**, the garrison takes losses, with an Inbox warning at Unrest 75.
55. *Decided (2026-12-02):* **Attack and Occupy are not offered against a nation you are not at war with**; a Declare war button on the nation's screen declares war at once (2026-12-03, section 13).
56. *Decided (2026-12-02):* a captured town moves the **county-based border**, and the place keeps its sight bubble as now (no extra marker).
57. *Decided (2026-12-02):* **platoons can be regrouped and moved between companies and battalions** (Organise screen); squads stay in the compound view.
58. *Decided (2026-12-02):* army management: hybrid markers, a brigade as a command link, battalion minimum 2, a group moves at the pace of its slowest member, Tidy up suggested at 12 or more loose units (section 8).
59. *Decided (2026-12-02):* interface round one: bottom dock, brass accent with red for enemies only, peek first then full screen, Inbox bell on every screen (section 16.2).
60. *Decided (2026-12-03):* interface round two: all recommended options approved (section 16.2).
61. *Decided (2026-12-03):* battles come in rounds of 15 game minutes; units stop at their attack range and fire; groups move, attack and share damage as one; damage stays deterministic (section 9.1).
62. *Decided (2026-12-03):* bases start empty; Build and Units have separate queues; level 1 buildings are cheap and take at most 25 game minutes (section 11.4).
63. *Decided (2026-12-03):* diplomacy: trust per nation, treaty breaking costs trust with everyone, public alliances, allies can be asked and bribed or persuaded, ceasefires with terms, a rare sneak attack (section 13).
64. *Decided (2026-12-03):* AI behaviour: no free vision or money, slow and deliberate, scouts first, concentrates, defends its capital first, retreats when losing, difficulty from planning and build speed only (section 12.8).
65. *Decided (2026-12-03):* air and sea: aircraft based at airfields and sortie in single passes, altitude bands, ships anywhere on water with ranges in one table, naval rounds, Flight/Squadron/Wing and Flotilla/Squadron/Fleet, no unit caps, carriers later (sections 9.3, 9.4).
66. *Decided (2026-12-03):* bigger groups see and reach farther, and a radar-type member adds a buff (section 8).
67. *Decided (2026-12-03):* only urgent things ring the Inbox bell, routine events go to a News feed, Away mode gives one summary on return, and a guided first week doubles as the test script (sections 6.1 and 16.5).

## 24. Changes to CLAUDE.md

These changes are applied in the same pull request:

1. Add a status header saying V2 is a planned full rebuild and pointing at `docs/DESIGN-V2.md`.
2. Rename the existing description to **V1 (Classic)** and say it is maintained only for fixes until `/classic/` retirement is decided, with its hard constraints scoped to V1.
3. Add a **V2 direction** section summarising the pillars, the decisions from 2026-12-01 and the roadmap phases, and state which V1 constraints are dropped (single-file HTML, no libraries) and which are kept (no monetization, no pay-to-win, no forced ending, signing key never committed, saves must never break, appId unchanged, Google Fonts rule only for V1).
4. Add V2 rules of the road: the AI never reads ground truth, difficulty never changes AI income, rewards never add power, every number the player sees has a "why" card, the sim stays pure and deterministic, the update manifest must be signed.
5. Add city interior to the V2 direction: each owned city has a compound view to build, upgrade and train (design section 16.7), rendered as pre-rendered 2.5D sprites in PixiJS with art packs delivered over the air (section 17.5a). Reference screenshots are for feel only: original art, never copied from the reference game.
6. Update the repo layout note: after chunk 0.1 the layout becomes the monorepo of section 17.2, and the V1 build commands apply under `classic/`.

## Appendix A: glossary

- **Intent:** the visible 0 to 100 measure of how close a neighbour is to attacking you.
- **Perceived strength:** what a nation believes another nation's power is, from its own intel.
- **Contact:** a record of a sighted unit with an identification level and an age.
- **Posture:** the standing order and rules of engagement an army follows when you are not directing it.
- **Readiness:** an army's alert state, trading upkeep for speed and visibility.
- **Pocket:** a force cut off from supply.
- **Near-miss:** an attack an AI considered but did not make, with the reason.
- **Deterrence ledger:** your list of near-misses and the streak of peace behind them.
- **Chronicle:** the readable timeline of your game.

**Away catch-up speed (2026-12-02).** Measured on the real pilot pack: a 12 game hour catch-up took about 70 s in Chromium. After fixing the AI neighbour-gap search (it was quadratic over 2,000+ places), binning units per place sweep and running the operational AI and sensing a third as often while away (`AWAY_SLOW` in `nations.ts`), it takes about 7 s in Node and 8.6 s in a headless Chromium page load including the map pack. The 5 s goal is close but not met on this container; a phone run is on the full-test script (step 37).
