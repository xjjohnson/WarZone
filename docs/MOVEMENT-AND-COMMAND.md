# Movement orders, occupation and the chain of command

Plan written 2026-12-02 for Justin. **Status: Justin answered all nine questions on 2026-12-02 (section 7); the answers are recorded in DESIGN-V2 decisions 49 to 57 and the build is under way, one pull request per chunk.** It answers his three messages of that day (reliable movement with intentions, taking and holding towns, and the rank structure), says what the game does today, gives options with a recommendation for each open point, and ends with a thread-sized build plan and the exact edits to CLAUDE.md and `docs/DESIGN-V2.md` that should follow once he has chosen.

## 1. Short version

- **Movement.** One **Order** button on every selection. You pick an **intention** first (Move, Attack, Occupy, Defend, Garrison, Patrol, Hold, Withdraw), then tap the target, and the sheet shows only the intentions that make sense for that target. It always shows the arrival time and supply cost, and you confirm. An order is never dropped silently: it is either accepted (with a line on the map and an entry in the unit's order list) or refused with a plain reason.
- **Occupation.** Moving troops in and winning the place makes it yours at once, with its taxes and buildings. After that it is **Unsettled** until enough of your troops stay. Too few, and unrest climbs until it rises against you. Enough, and it becomes **Secured**.
- **Rank structure.** Squad (compound view) and platoon (what you move on the map) are the bottom. Company and battalion stay as the two ways to combine. **Division** is a tag every unit belongs to, used to give one order to a whole group without physically merging them. **Corps** is one per domain (Land, Air, Sea) and holds the settings for everything in that domain. The **Governor** (you, in the policy screen) sets a policy for each corps. Settings cascade down, and the most specific one wins.
- **Organise screen.** A Forces > Organise screen shows the whole ladder as a tree and lets you move units between groups with taps or drag. Division moves are instant and work anywhere; company and battalion moves need the units at one place, and the screen offers to bring them together first.
- **Borders.** The line today follows whole states, so a captured town does not move it. Three fixes are offered in section 5; I recommend a cheap marker first and the county-based line second.

Nine questions are in section 7, each with a recommended answer. If you say "your call", I build the recommended one.

## 2. What the game does today (and why it feels unreliable)

I read the code and your five screenshots.

- **A company cannot move for 30 minutes.** A new company or battalion regroups (30 and 90 game minutes, `REGROUP` in `packages/sim/src/formations.ts`). During that time `expandOrders` **throws away** every move order to it, with no message. At 1:1 that is half an hour of a unit that looks fine and ignores you. The card does say "Regrouping: 7 min left" in the middle of a wall of text, which is easy to miss (screenshot 3). This is the main cause of "I can't move a company".
- **Everything is called "Armoured column".** In the merge list (screenshot 4) eight different units carry the same name, so you cannot tell which to pick. Names need to be distinct and show what they are.
- **The unit card is a wall of text with eight small buttons** (Rename, Split up, Move off road, Orders: Free, Fall back, Ready, Normal, Equipment) and no obvious "what do I do with this unit".
- **There is no intention.** A tap on a place sends units there by road. Standing postures (Hold, Defend sector, Patrol) live behind a second button called Orders. Attacking, occupying and garrisoning are not orders at all: a unit that arrives near an enemy place simply fights if it is hostile, and the place flips after two hours with no defender within 2.5 km (`CAPTURE_TICKS` in `places.ts`).
- **Occupation today.** If hostile units stand within 2.5 km of a place and none of the owner's are there, the place changes hands after 2 hours at 85 percent integrity. Walled compounds fall only to an assault inside the walls. A place held by someone who is not its first owner reverts to the first owner after **24 hours with no garrison of any size** (`REVOLT_TICKS`). One soldier in range stops that for ever. Taxes already follow the owner and scale with integrity and local opinion (`economy.ts`). So the pieces exist, but there is no unrest, no real garrison requirement and no way to say "occupy this and leave a few behind".
- **Borders.** `drawBorders` in `apps/web/src/map/main.ts` draws lines from the state-level `holders` list. A captured town in an enemy state changes the place's owner but not the state's holder, so the line does not move. Counties already exist with a control share (`counties.ts`), which is the right building block for fixing this.
- **Another thread is fixing "merge only two" and the selection bugs.** This plan avoids those files until that work has merged (see the plan in section 8).

## 3. Orders and intentions

### 3.1 How it feels

1. Select one or more units, a formation or a division. The bottom bar always shows **Order** (primary button), **Stop**, and **More** (Rename, Split, Equipment, Readiness, Fall-back, Posture).
2. Tap **Order**. A row of intention chips appears: **Move, Attack, Occupy, Defend, Garrison, Patrol, Hold, Withdraw**. Chips that cannot apply to this selection are greyed with the reason underneath.
3. Tap the target on the map (a place, junction, open ground, a contact or a friendly unit). The sheet rewrites itself for that target (3.2), shows **arrival time, distance, fuel and rations needed, and any risk** (enemy contact on the route, a blown bridge, leaving supply reach, crossing a border), and has one **Confirm** button.
4. After Confirm the unit shows a dotted line to the target and its card lists "Order: Occupy Lampasas, arrives 14:20". A tap on Cancel returns it to idle. In Away mode the order keeps running as a standing order (it becomes the unit's posture when it arrives).

Tap-the-map-first still works: tapping a place with units selected opens the same sheet with the target already filled in and the likely chip highlighted, so the old shortcut is a one-tap shortcut into the new flow, not a different path.

### 3.2 What each intention does and where it applies

| Intention | Target | What the units do | Ends with |
|---|---|---|---|
| **Move** | any road node, place or open ground | drive there by road (or off road if asked), ignore fights unless attacked | idle at the spot |
| **Attack** | enemy place, enemy contact, enemy formation | advance, engage, press until the target is destroyed or taken, pull back if morale breaks | holds the spot, then picks Hold |
| **Occupy** | enemy or contested place | like Attack, then stay inside the place until it is captured; offers **Leave X behind** (3.3) | becomes **Garrison** of that place |
| **Defend** | own place or a sector of 10, 25 or 50 km | the existing Defend sector posture | stays on post |
| **Garrison** | own place | stand inside, dig in, count towards its required presence; choose how many stay (**All**, **Half**, **Required only**) | stays on post |
| **Patrol** | 2 to 6 places on land you hold | the existing Patrol posture | loops |
| **Hold** | here or a chosen node | the existing Hold posture | stays on post |
| **Withdraw** | any own place, depot or airfield | fall back, refuel, rest | idle at the place |

Context rules, so the list is short and sensible (this is the "give options like garrison or whatever makes sense"):
- Target is **your own place**: Move, Garrison, Defend, Hold, Withdraw.
- Target is a **neutral or allied place**: Move (needs access rights), Parade (the existing parade command). Never Attack or Occupy.
- Target is an **enemy place**: Attack, Occupy, Move up to it and Hold outside (a siege posture, used to cut its supply).
- Target is **open ground or a junction**: Move, Hold, Defend sector centred there, Attack-move (advance and fight what you meet).
- Target is an **enemy contact**: Attack, Intercept (air), Screen and report (recon).
- Target is **a friendly unit**: Escort, Join (merge when at the same node), Board (existing).

Aircraft and ships get the same chips filtered to what they can do (Sortie, Strike, Patrol, Escort; Sail, Patrol, Bombard).

**Peace rule (needs your decision, question 7).** Attack and Occupy against a nation you are not at war with are not offered as plain chips. The sheet shows "You are not at war with Heartland. **Declare war…**" which goes through the escalation ladder, so deterrence stays the clever way to play. Moving armed units onto their land without declaring is still allowed, and still counts as a large provocation (the existing rule).

### 3.3 Occupy and "leave some behind"

When you pick Occupy, the sheet asks one thing: **how many stay once it is taken**. Choices: **All, Half, Required only (default), None**. "Required" is the presence number the place needs (3.4), shown on the sheet. The rest of the force is released to its next order when the place falls (default: Hold at the place until you say otherwise). This makes the "keep some presence" idea a first-class choice instead of something you have to remember.

### 3.4 Why an order never fails silently

- **Regrouping no longer blocks.** Options in question 4. Recommended: an order given to a regrouping formation is **queued** and the card says "Leaves in 7 min".
- **Every refusal has a reason** in a toast and in the unit's order list: "No road route from here", "Out of fuel", "Not your land for a Garrison", "Still loading", "Bridge blown at Red River, route found around it, +2 h".
- **Every accepted order has an echo**: the line on the map, the order text on the card and an Inbox entry when it finishes or fails.
- **One code path.** Today moves, maneuvers, postures and formation expansion are separate commands. The new `intent.ts` compiles an intention into those same primitives, so tests cover one place and Away mode, the AI-free replay and saves all see the same thing.

### 3.5 The unit card, tidied

Top: name with echelon mark, Strength, Morale, current order. Then **Order** and **Stop**. **More** opens the rest. The long explanatory paragraph moves under a **Details** line, collapsed by default.

Names: every unit and formation gets a distinct automatic name that says what it is and where it formed ("2nd Armour Platoon, Fort Hood", "1st Company, Fort Hood"), not "Armoured column". Renaming stays.

## 4. Occupation, unrest and holding what you take

### 4.1 States of a taken place

1. **Contested.** Your troops are in range, the owner's are not, the clock (2 hours today) runs. Time scales with tier: Town 1 h, City 2 h, Core city 4 h, so a small town can be taken in an afternoon and a core city is a real operation. Compounds still need the assault.
2. **Unsettled (new).** It is yours from the moment it flips: **its taxes, buildings, supply, sight and any buffs now work for you** (what you asked for). It carries an **Unrest** meter, 0 to 100, starting at 40 (lower if the locals like you, higher if they do not or if the place was badly damaged).
3. **Secured (new).** Unrest has fallen to 20 or less and stayed there for a game day. Local opinion of you stops being dragged down by the occupation.
4. **Uprising.** Unrest reaches 100: the place rises, troops inside take losses, and it returns to its first owner (the existing revolt mechanic) with a note in the Inbox. A warning is posted at 75.

### 4.2 Required presence

Each place has a **Required presence** in strength points of ground troops standing within 2.5 km, not retreating, regrouping or loading. Defaults (marked as my numbers, not yours): Town 1 platoon-equivalent (about 25 strength), City 3 (75), Core city 6 (150), base or airfield 2 (50), scaled up by up to 50 percent when local opinion of you is bad. The place card shows "Garrison 60 of 75 needed".

- Present at or above Required: Unrest falls 3 an hour.
- Below Required: Unrest rises 2 an hour, 5 if nobody is there at all (this replaces the flat 24 hour rule, which one passing soldier could defeat).
- Combat in or around the place, damage and hunger add to it. Keeping integrity up, paying for rebuilding and treating the locals well (the existing aid and rep actions) take it down.

### 4.3 What you get, and when

| | Taken (Unsettled) | Secured |
|---|---|---|
| Place counts as yours, sight bubble, supply, airfield, port, depot | immediately | yes |
| Taxes | 50 percent | 100 percent |
| Existing structures | keep working (destroyed ones stay destroyed, 15 percent integrity burned as today) | yes |
| Research labs, training queues | paused until Secured (they were the enemy's people) | resume |
| Local reputation in that state | falls while Unrest is above 60 | recovers |

Question 5 offers a simpler alternative (taxes at full from the first hour).

### 4.4 AI

The computer nations use the same rules. Their operational layer already marches a field army and garrisons by threat (`ai/operations.ts`); it gains "leave Required presence" after a capture, so an occupied place can rise against the AI too. They learn nothing they cannot see: unrest of a place they hold is their own knowledge, unrest of yours is not.

## 5. Borders that follow the ground

Options for showing a captured town on the map.

| Option | What you see | Cost | Notes |
|---|---|---|---|
| **A. Place marker** | a coloured disc around the captured place, radius by tier (Town 4 km, City 10 km, Core 20 km), with the front-line two-colour edge where it meets the other side | small: drawn in the same pass as the existing glow, no new data | honest and instant, but the border still looks state-shaped with islands |
| **B. County border (recommended second)** | the border follows county edges: a county is yours when your control share is the largest (the existing `counties.ts` raster) | medium: a county outline layer from the map pack, redrawn when ownership changes | the line moves in steps of county size, readable on a phone, matches the "mostly yours is visible" rule |
| **C. Control-zone border** | a smooth line between zones of influence of places and units | large and fiddly | looks natural but jitters and is hard to explain ("why is this line here?") |

**Recommendation:** build A with the occupation work (it is the proof the place changed hands), then B as its own small chunk. C only if play shows B is too coarse. Your own-state lines keep fading by intel clarity as now.

## 6. The chain of command

### 6.1 The ladder, with your words

| Level | Who sees it | What it is in the game | Comes from your message |
|---|---|---|---|
| **Squad** | compound view | the people inside a platoon, controlled one by one in a last stand (built: `assault.ts`, Take command) | "squads in the compound view possibly with individual controls" |
| **Platoon** | map | the unit you select, move and order: what the game calls a unit today (one tank platoon, one rifle platoon, one battery) | "platoons would be what we control on the map" |
| **Company** | map | 2 to 4 platoons marching as one banner (built as Group) | "2 levels of combining" |
| **Battalion** | map | 3 to 5 companies or platoons as one banner (built) | same |
| **Division** | everywhere, as a tag | every unit belongs to exactly one division. It is **administrative**: members may be anywhere. An order to a division goes to all its members | "something every unit has and is part of but not necessarily combined" |
| **Corps** | Hub, Policy | one per domain: **Land, Air, Sea**. It owns everything of that domain | "controls everything in that group class like air, land, sea" |
| **Governor** | Hub, Policy | you, setting a policy per corps | "a governor role to set things for each corps" |

The existing design table (`DESIGN-V2.md` 7.1) puts the playable unit at "company-sized" and says squads and platoons are only strength and casualties. This plan **replaces** that sentence: the playable unit is the platoon. Nothing in the sim changes size, only the label, the auto-names and the echelon mark; the chart sizes stay as seed values. The brigade, regiment and field army rows stay in the chart as flavour but are not built (a Division sits where the brigade would have been).

### 6.2 Divisions

- **Assignment.** Every unit joins a division the moment it exists. Default is automatic by arm: Armoured, Infantry and Mechanised, Artillery and Air Defence, Recon and Support, Aviation, Fleet, and so on, each numbered "1st Armoured Division", "2nd Armoured Division" when one fills (my default: up to 15 platoons each). You can rename a division, move a unit or formation to another one, or create a mixed one ("Border Division").
- **What a division order does.** Everything the Order sheet can do, applied to all members, plus division-wide settings: posture, readiness, fall-back threshold, emission posture, supply priority. "Send 1st Armoured Division to Lampasas" moves each member from where it stands, each at its own speed, with the sheet showing the earliest and latest arrival. It does **not** merge them.
- **Where you see it.** Hub gets a **Forces** tab: a list of corps, each with its divisions, each with strength, readiness, supply and location summary. Tap a division to select all its members on the map, or to give an order. Battle banners and unit cards show the division name in small type.
- **Implementation idea.** A `Division` record per nation (id, name, members) plus a unit-to-division index, like `forms` and `formOf`. A division order expands into per-unit commands at the sim boundary, the same way `expandOrders` already handles formations, so replay and Away mode stay deterministic.

### 6.3 Corps and the Governor's policy

A **corps** is not a thing on the map. It is a **settings record** per nation per domain (Land, Air, Sea, and later Strategic when you have missiles), plus a Hub screen. The **Governor policy** is how you edit it. Each setting has a default and cascades down (the "why" rule: every number shows where it came from).

Per corps you set:
- **Default readiness** (Reserve, Ready, Alert, Combat): drives upkeep (the existing budget).
- **Rules of engagement:** Hold fire, Return fire, Engage hostile in range (what the Away rule `attacksWhileAway` uses today for your side).
- **Fall-back threshold** and **emission posture** (Silent, Normal, Active) defaults.
- **Supply priority** (First, Normal, Last) and a **budget share** cap.
- **Default posture** for units that are idle (Free, Hold at place, Defend sector).
- Land only: **occupation policy** (the default "leave Required, Half or All" from 3.3).
- Air only: default loadout preset. Sea only: default patrol zone.

**Cascade.** Governor policy, then corps, then division, then formation, then platoon. A value set lower down wins and is marked "set here" with a one-tap **Reset to division**. The sheet always reads "Readiness: Alert, from Land Corps".

**Governor.** This is the one point where I am not sure what you meant, so it is question 1. My reading: you are the governor, and the policy screen is where you use that role. The other reading is an appointed person with skills.

### 6.4 What does not change

- Squads and the 4B.8 Take command are untouched. A platoon's squads appear when you open a compound, as today.
- Fog, supply, comms and Away mode apply per platoon as now. A division order that cannot reach a member (no link, no road) leaves that member idle and reports which one.
- Combat strength stays per element. A division gives no combat bonus; its value is control and convenience, in line with "rewards never add power".

### 6.5 Organise: moving units between groups (added 2026-12-02)

Justin: "an easy way to manage what is where in the groups. I should be able to move people around". Today you can only build a group (Group), drag a banner onto another to merge, or break a group up. You cannot take one platoon out of a company, or move a platoon to another division, and you cannot see the whole picture in one place.

**Where.** Hub > **Forces** tab (section 6.2) gets an **Organise** switch. The same picker opens from the map: hold a banner and choose **Move to group…**.

**What you see.** A tree: corps, then divisions, then battalions, companies and platoons. Each row shows the name, the echelon mark, strength, where it is ("Fort Hood", "on the road, 40 min"), and a status chip (Idle, Moving, Regrouping 12 min, In battle). Rows fold. A search box and chips (by arm, by place, Idle only, Damaged) filter it. A **Loose** bin at the top of each division holds platoons that are in no company or battalion. Numbers carry a "why" like everywhere else.

**How you move things (phone first).**
1. **Tap to pick.** Tick one or more platoons or whole groups (long-press a row to start ticking; ticks work across groups). A bar appears: **Move to…**, **Split out**, **Rename**, **Undo**.
2. **Move to…** opens a list of valid targets, nearest first, each with a one-line reason when it is greyed ("Different place: 140 km away"). Pick one and it is done.
3. **Drag** a row onto another group works too, as a shortcut for the same thing (row handles are 44 px; auto-scroll near the screen edge).
4. **Swap** two platoons: tick one in each of two groups and choose **Swap**.

**Two kinds of move, and the screen says which.**
- **Division move (administrative): instant, free, anywhere, any time.** It changes only which division a unit belongs to (orders, policy and the Forces list). Nothing physical happens, nothing regroups. You can move a platoon that is in a fight. A unit inside a company or battalion moves division together with it (the sheet says so), or you take it out first.
- **Company or battalion move (physical):** the units must stand at the same place, not be in a battle, and the result obeys the existing size caps and the regroup delay (30 and 90 minutes), with the mixed-arm flag shown before you confirm. If they are apart, the sheet offers **Bring together at…** (pick a place; they travel there, then join on arrival, as a queued order, never silently dropped). A company that falls below two platoons dissolves, with a warning first.

**Safety and reading.** Every change shows the result before you confirm (the new name, size, speed, mixed flag, regroup time). **Undo** reverses the last change for 10 game minutes if no regroup has started; later it is a new move. **Sort by arm** (an Auto-organise button) rebuilds divisions by arm as in section 6.2, after a confirm that lists what changes. Moves are commands, so they replay, work in Away mode and appear in the order list.

**Not included:** moving single soldiers or squads between platoons. Squads are casualties and the compound-view last-stand pieces, not map units. If you want squad swaps there too, it can be a later compound-view feature (question 9).

## 7. Questions, with a recommendation

**Answers (Justin, 2026-12-02):** 1 you are the Governor; 2 automatic division by arm; 3 corps as recommended (Land, Air, Sea, Strategic); 4 queue orders during regroup; 5 taxes 50 then 100 percent; 6 uprising returns the place to its first owner; 7 Declare war button, no plain Attack or Occupy; 8 **county-based border, and the town keeps its view bubble as now (no marker)**; 9 **platoons can be regrouped and moved between companies and battalions** (squads stay in the compound view). The text below is the original question list.

1. **What is the Governor?** (A) **You, in the policy screen (recommended).** (B) An appointed officer per corps with a small skill band that changes order delay and morale, like the commanders in `DESIGN-V2.md` 7.1; you can swap them. (C) A governor per state who runs that state's forces and places. B can be added on top of A later, so start with A.
2. **How do units get a division?** (A) **Automatic by arm, renamable and movable (recommended).** (B) You assign each one by hand when it is made. (C) By home place. A is least work for you and still lets you override.
3. **How many corps?** (A) **Land, Air, Sea, plus Strategic when you own missiles (recommended).** (B) Exactly three. (C) Five, adding Special and Intel. Spies stay separate either way.
4. **What happens to orders while a formation regroups (30 or 90 minutes)?** (A) **Queue the order and start when the regroup ends, card says "Leaves in 7 min" (recommended).** (B) Let it march at half speed while it forms. (C) Keep the lock but show a large countdown and say why on every refused tap. A is the least surprising; B is more forgiving but breaks the point of regrouping.
5. **Taxes from a taken place.** (A) **50 percent while Unsettled, 100 percent once Secured (recommended: gives a reason to garrison).** (B) Full taxes from the first hour, with unrest still a risk. (C) None until Secured.
6. **What does an uprising do?** (A) **The place returns to its first owner, garrison takes losses, an Inbox warning came at 75 (recommended).** (B) It becomes an independent Free place nobody holds. (C) It stays yours but produces nothing until you send more troops. A matches the current revolt rule.
7. **Attacking a nation you are not at war with.** (A) **Attack and Occupy are not offered; a Declare war… button goes through the ladder (recommended: keeps deterrence meaningful).** (B) Allowed, and it declares war automatically with a confirm. (C) Allowed with only a warning. Armed units may still cross a border without declaring (a large provocation), in all three.
8. **Border display.** A, B or C from section 5. **Recommended: A now, B later.**

9. **Moving squads or single soldiers between platoons?** (A) **No: platoons are the smallest map unit and squads stay inside the compound view (recommended for now).** (B) Yes, in the compound view only, as part of the last-stand squad controls. (C) Yes, on the map too (a lot more to look at on a phone).

If you say "your call", I build every recommended answer above.

## 8. Build plan (one thread per chunk)

Each chunk ends runnable with its acceptance criteria met, tests included, and a short entry in the phone checklist. The chunk ids continue the Phase 6 list (6.4 and up). Check at the start of each that the other thread's merge and selection fixes have landed.

**6.4 Orders you can trust** (`formations.ts`, `apps/web/src/map/main.ts`, `orders.ts`). Queue orders to regrouping formations (or the option chosen in question 4), never drop an order silently, give each refusal a reason, show an order echo on the card and a line on the map, tidy the unit card (Order, Stop, More, Details), distinct automatic names. No new commands.
Acceptance: a new company given a move order says when it will leave and leaves on time; every refusal shows a reason within one tap; names in the merge list are all different; works at 390 px.

**6.5 Platoon relabel and divisions** (`formations.ts`, a new `divisions.ts`, Hub Forces tab). Rename the playable unit to platoon in text and auto-names, add the `Division` record, auto-assignment, rename and move, the **Forces** list in the Hub, select-all-in-division, division orders expanded at the sim boundary. Save version bump with a migration that puts existing units into automatic divisions.
Acceptance: every unit has a division after loading an old save; one tap sends a whole division, each member at its own pace, with earliest and latest arrival shown; a division can be split across the map.

**6.5b Organise screen** (`formations.ts`, `divisions.ts`, Hub Forces tab). The tree, filters, tick-to-pick and Move to… list, drag shortcut, Swap, Loose bin, Auto-organise, Undo, Bring together at…, and the map's Move to group… on a banner. New commands `assign` (division move) and `regroup` (company or battalion move) with a `why` for every refusal; both reuse `groupWhy` and `mergeWhy`. Takes the next save version only if 6.5 has not already.
Acceptance: a platoon moves to another division in two taps and the Forces list updates at once; a platoon moves out of a company and back; a move between apart units offers Bring together and finishes on arrival; every greyed target shows a reason; works at 390 px with 40 platoons.

**6.6 Intentions** (new `intent.ts` in `packages/sim`, `orders.ts` and the Order sheet). The eight intentions compiled into the existing move, maneuver and posture primitives, the target-aware chips, the preview (arrival, fuel, rations, risk), the Declare war path, the order list on the card.
Acceptance: from any selection, every intention reachable in at most three taps; Attack and Occupy refused with a reason against a nation not at war with you; a Garrison order on land you do not hold refuses with the reason; Away mode runs the resulting order as a standing posture.

**6.7 Occupation and unrest** (`places.ts`, `economy.ts`, `ai/operations.ts`, place card). Tier-scaled capture time, Unsettled and Secured states, Unrest meter, Required presence, taxes and lab pause per section 4.3, uprising, the **Leave X behind** choice, the Inbox warning, AI leaves presence, border marker (option A), place card lines ("Garrison 60 of 75 needed", "Unrest 38, falling"). Save version bump.
Acceptance: a town taken by one platoon and left with none rises within the rule's time; the same town left with the Required presence goes Secured and pays full taxes; the AI keeps garrisons in places it takes (test over a 20-game-day run); no change to determinism or the soak test.

**6.8 Corps and Governor policy** (`policy.ts`, Hub Policy tab). The settings record per corps, the cascade, **Set here** and **Reset** marks, the "why" line on every inherited number, defaults applied to new units.
Acceptance: changing Land Corps readiness changes the upkeep and every unit that inherits it; a value set on a division wins and shows "set here"; a unit created later inherits the current policy.

**6.9 County border** (`apps/web/src/map/main.ts`, `counties.ts`; county outlines are already built as `countyEdges`). Update after the answers: no place marker; the border follows county control only. County outlines drawn as the border instead of state outlines, redrawn when ownership changes. Needs the map pack's county outline export if it is not already there (check first; a map pack build takes 1 to 2 hours and Pages picks it up on the next merge).
Acceptance: a captured town moves the line by at least its county; the front-line style and intel fading are kept.

**Order of work:** 6.4, then 6.6 and 6.7 together as the "move, attack, occupy" slice you asked for first, then 6.5, 6.5b and 6.8 (the rank structure and the Organise screen), then 6.9. If you prefer the rank structure first, swap them: 6.4, 6.5, 6.5b, 6.8, 6.6, 6.7, 6.9.

## 9. Updates for CLAUDE.md and `docs/DESIGN-V2.md` (to apply once you answer)

Not applied in this pull request, because the answers in section 7 change the wording.

**`docs/DESIGN-V2.md`**
1. Section 7.1 (Armies and transfers): replace "Game unit = a company-sized element ... squads and platoons exist inside a company as strength and casualties" with "The playable unit is the **platoon**; **company** (2 to 4 platoons) and **battalion** (3 to 5 companies) are the two ways to combine them; **division** is a tag every unit has, for group orders; **corps** is a settings record per domain; the **Governor** (the player) sets policy per corps". Keep the chart. Note that brigade, regiment and field army are flavour only.
2. Section 9.6: add **Occupation, unrest and garrisons** (the content of section 4 here): capture time by tier, Unsettled and Secured, Unrest meter, Required presence, taxes at 50 then 100 percent, uprising, the Leave X behind choice.
3. Section 16.4 (Orders): add **Intentions** (Move, Attack, Occupy, Defend, Garrison, Patrol, Hold, Withdraw), the target-aware chips, the preview and confirm, the never-silent rule, queued orders during regroup, and the declare-war path. Keep the hybrid controls decision.
4. New section 16.4a **Chain of command and policy**: divisions, corps, Governor policy, cascade and "set here" marks (sections 6.1 to 6.4 here), and the Organise screen (6.5 here).
5. Section 6.0e (borders): add the county border and the place marker.
6. Section 21: add chunks 6.4 to 6.9 (including 6.5b) from section 8 here, under Phase 6, with acceptance criteria.
7. Section 23: add decisions 46 to 54 for the answers to questions 1 to 9.
8. Section 5.4 or the Hub description (6.2 built note): mention the Forces and Policy tabs when built.

**`CLAUDE.md`** (status paragraph and V2 direction)
1. Add one sentence to the V2 status: "movement intentions, occupation and unrest, divisions, corps and Governor policy and county borders are planned (docs/MOVEMENT-AND-COMMAND.md, chunks 6.4 to 6.9, including the Organise screen)".
2. In the V2 direction list, add a bullet **Command and occupation (Justin, 2026-12-02)** with: playable unit is the platoon; company and battalion combine; division is an administrative tag; corps is per domain Land, Air, Sea; the player is the Governor setting per-corps policy; the Order button with intentions; occupation with unrest and Required presence; borders follow counties.
3. When chunks land, move each to the built list with its module names (`intent.ts`, `divisions.ts`, `policy.ts`) as other chunks are.

## 10. Build status (2026-12-02)

Built and merged: 6.4 orders kept during regroup (`formations.ts` pend), 6.6 Order button and intentions (`intent.ts`, Order sheet in `apps/web/src/map/main.ts`), 6.7 occupation and unrest (`places.ts`: Unsettled, Unrest, Required presence, half taxes, uprising returns the place), 6.5b Add to a company on the unit card and the Hub Organise tab (`assign` command), 6.5 divisions by arm (`divisions.ts`), 6.8 Governor policy for readiness, emission and fall-back (`policy.ts`, Hub Policy tab), 6.9 county front line (a two-colour line where neighbouring counties have different biggest holders, `drawFront` in `main.ts`).

Not built yet: the AI leaving a garrison after it captures, research and training pausing while a place is Unsettled, the Leave X behind choice on Occupy and Garrison, rules of engagement, supply priority, occupation policy and default loadout in Governor policy, Bring together at, Swap, Undo and Auto-organise in Organise, a battalion move in Organise (split the battalion first), tree view by corps and division.
