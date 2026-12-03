/** Messages between the UI and the worker-hosted simulation. The UI never mutates sim state. */
import type { BattleView, BattleEnd } from './rounds.js';
import type { FeedItem } from './feed.js';
export type Command =
  | { type: 'spawn'; owner: number; x: number; y: number; kind?: number }
  | { type: 'move'; unit: number; x: number; y: number }
  /** Group units standing at one place into a company (1) or battalion (2); an order to one member then goes to all (design 7.1). */
  | { type: 'group'; owner: number; units: number[]; ech: number; name?: string }
  | { type: 'rename'; owner: number; form: number; name: string }
  | { type: 'split'; owner: number; form: number }
  /** Drag-to-merge: unit a dropped onto unit b. */
  | { type: 'merge'; owner: number; a: number; b: number }
  /** Organise: move a unit into the company that holds unit `to`, or out of its company (`to` -1). */
  | { type: 'assign'; owner: number; unit: number; to: number }
  | { type: 'swap'; owner: number; a: number; b: number }
  /** Divisions: rename one, or move units (with their whole company or battalion) to another. */
  | { type: 'divName'; owner: number; div: number; name: string }
  | { type: 'divMove'; owner: number; units: number[]; div: number }
  /** Governor policy: scope 0 = corps (id = domain), 1 = division; field 0 readiness, 1 emission, 2 fall-back; value -1 clears. */
  | { type: 'policy'; owner: number; scope: number; id: number; field: number; value: number }
  | { type: 'unitReset'; owner: number; unit: number; field: number }
  | { type: 'formBattalion'; owner: number; node: number }
  | { type: 'tidy'; owner: number; node: number }
  /** A unit on the road graph: appears at a node. kind indexes KINDS. */
  | { type: 'spawnAt'; owner: number; node: number; kind: number }
  /** Order a road unit to a node; it takes the fastest route and reroutes if a bridge on it is blown. */
  | { type: 'moveTo'; unit: number; node: number }
  /** Demolish a bridge, tunnel or road segment: no unit can use the edge. */
  | { type: 'blow'; edge: number }
  /** A supply depot: units within reach of it by road are in supply. */
  | { type: 'depot'; owner: number; node: number }
  /** Pay to turn a held city or base into a walled compound (no cap). */
  | { type: 'promote'; owner: number; node: number }
  /** Send an engineer team to build a field work (0 observation post, 1 radar site, 2 relay site) at a node on land you hold. */
  | { type: 'fieldwork'; owner: number; unit: number; kind: number; node: number }
  /** Take down one of your field works (half the price back while unfinished). */
  | { type: 'cancelWork'; owner: number; id: number }
  /** Send an engineer team to clear snow from a closed pass or rebuild a blown road. */
  | { type: 'work'; unit: number; edge: number }
  /** Order an aircraft to fly straight to a point at an altitude in metres above sea level. Refused above its ceiling, or for a helicopter lifting off or landing too high. */
  /** Order a ship to a point on (or beside) the water; it sails around coasts and is refused when no water route exists. */
  /** Give a place (city, town, port, airfield) to a nation at the start: it can then be fought over. */
  | { type: 'claim'; owner: number; node: number }
  /** Plant an agent in a place of a target nation with a mode and a Cover value (0 to 100). */
  | { type: 'agent'; owner: number; target: number; node: number; mode: 'observe' | 'penetrate' | 'sabotage' | 'subvert' | 'steal'; cover: number }
  /** Pull an agent out before it is caught. */
  | { type: 'recall'; agent: number }
  /** Change what an agent does; its Cover is kept. */
  | { type: 'agentmode'; agent: number; mode: 'observe' | 'penetrate' | 'sabotage' | 'subvert' | 'steal' }
  /** Set a nation's Counterintel (from counter-spy offices and units). */
  | { type: 'counterintel'; nation: number; value: number }
  | { type: 'sail'; unit: number; x: number; y: number }
  /** A based aircraft's mission (sortie.ts): mission 0 Fly to a point, 1 Patrol a circle (radius r metres), 2 Strike a contact (target, a unit id) or an enemy place (node), 3 Return to base, 4 Rebase to another base (node). Band 0 Low, 1 Medium, 2 High. */
  | { type: 'sortie'; owner: number; unit: number; mission: number; x?: number; y?: number; r?: number; target?: number; node?: number; band?: number; /** Strike on a place: AIM_* */ aim?: number }
  /** Change a based aircraft's altitude band (0 Low, 1 Medium, 2 High). */
  | { type: 'band'; owner: number; unit: number; band: number }
  /** A ship's order (harbour.ts): mission 0 none, 1 Bombard the place at node, 2 Blockade the port at node, 3 Return to the nearest harbour. */
  | { type: 'naval'; owner: number; unit: number; mission: number; node: number }
  /** Battlefield order: a ground unit leaves the road and moves straight across country to a point (OFFROAD_K of its road speed). */
  | { type: 'maneuver'; unit: number; x: number; y: number }
  /** Halt: a road unit stops at the end of the segment it is on, anything else where it is. */
  | { type: 'stop'; unit: number }
  /** Halt right here, mid-road if need be (an Attack that has its target in reach). Unlike stop it does not finish the road segment and does not cancel the order mark. */
  | { type: 'halt'; unit: number }
  /** Board a stopped transport within 1 km (truck, transport helicopter, transport aircraft at an airfield); refused when it has no room or cannot carry the unit. */
  | { type: 'board'; unit: number; carrier: number }
  /** A transport lets every unit aboard off where it stands, after its unloading time. */
  | { type: 'unload'; unit: number }
  /** A nation holds (or no longer holds) a state: it sees every non-stealth enemy unit there (design 6.1a). */
  /** Make a nation computer-run with an archetype (0 Hawk, 1 Opportunist, 2 Fortress, 3 Diplomat, 4 Merchant, 5 Wildcard). */
  | { type: 'nation'; nation: number; archetype: number }
  /** Start a scenario (design 15.3): hold the states, the computer nations and their archetypes, the opening peace and the mode's switches; `adj` lists the states next to each state. */
  | ({ type: 'scenario' } & ScenarioCfg)
  /** Set how long the opening peace lasts, in game hours: no computer nation climbs the escalation ladder before it ends. */
  | { type: 'peace'; hours: number }
  /** Answer an ultimatum from nation `from` aimed at `owner`: pay its demand or refuse. */
  | { type: 'answer'; owner: number; from: number; pay: boolean }
  /** Propose a deal to another nation (design 13.1): 1 non-aggression pact, 2 trade pact, 3 alliance, 4 ceasefire. A computer nation answers at once. */
  | { type: 'propose'; owner: number; to: number; kind: number; /** A ceasefire may carry terms: money (positive you pay, negative you demand), places each side hands over, a treaty to sign. */ terms?: { pay: number; give: number[]; take: number[]; treaty: number } }
  /** Answer a proposal a computer nation made to you. */
  | { type: 'reply'; owner: number; from: number; kind: number; accept: boolean }
  /** Hold a parade at one of your core cities or cities for four hours: $3M, and anyone who sees it reads you as stronger (design 6.4). */
  | { type: 'parade'; owner: number; node: number }
  /** Set the whole nation's alert level: 0 Normal (Ready), 1 Elevated (Alert), 2 Maximum (Combat). Units in Reserve are left alone. */
  | { type: 'alert'; owner: number; level: number }
  /** Send aid worth $10M, $25M or $50M to a computer nation: influence over it (design 13.4). */
  | { type: 'aid'; owner: number; to: number; amount: number }
  /** Ask an ally to join your war against `target`: mode 0 plainly, 1 with a gift of `amount` $M (paid only if it joins), 2 by persuasion. */
  | { type: 'askAlly'; owner: number; ally: number; target: number; mode: number; amount: number }
  /** At influence 80 and an alliance, a computer nation's state joins you peacefully (it keeps at least one state). */
  | { type: 'unite'; owner: number; nation: number; state: number }
  /** Cancel a treaty you hold with a nation (it costs trust: a pact broken in order to attack is remembered). */
  | { type: 'breakTreaty'; owner: number; with: number }
  /** Declare war on a computer nation (always allowed; breaks any treaty with it and costs trust). */
  | { type: 'declare'; owner: number; on: number }
  | { type: 'hold'; owner: number; state: number; held: boolean }
  /** Set the locals' reputation (0 to 100) of a nation in a state; it sets how much they tell it. */
  | { type: 'reputation'; nation: number; state: number; value: number }
  /** Buy a place from its holder (design 6.0c): refused for core cities, without local support, or without the money. */
  | { type: 'buy'; owner: number; node: number }
  /** Buy stock for one of your depots with the treasury: POINTS_PER_M points of each kind per million. */
  | { type: 'restock'; owner: number; node: number; millions: number }
  /** Standing fall-back threshold for a unit in percent (0 off): when idle with Fuel, Ammo or strength below it, it heads for the nearest depot. */
  | { type: 'fallback'; unit: number; percent: number }
  /** Break off a battle (rounds.ts): the unit stops fighting and drives to the nearest depot or place of its owner. */
  | { type: 'withdraw'; owner: number; unit: number }
  /** Standing posture of a unit (design 7.1): 0 Free, 1 Hold, 2 Defend sector (radius in metres: 10000, 25000 or 50000), 3 Patrol (2 to 6 waypoint nodes). The post is the unit's own node unless one is given. It runs while you are away and is cleared by a hands-on move or stop. */
  | { type: 'intent'; owner: number; units: number[]; intent: number; node: number; radius?: number; points?: number[]; share?: number; hunt?: number }
  | { type: 'then'; owner: number; units: number[]; intent: number; node: number; share?: number }
  | { type: 'escort'; owner: number; unit: number; target: number }
  | { type: 'thenEdit'; owner: number; unit: number; index: number; op: number }
  | { type: 'orderMark'; unit: number; k: number; node: number; keep?: number; hunt?: number }
  /** Target order for artillery: the guns fire at this contact (by unit id) whenever a spotter holds it in reach, from where they stand. target -1 clears it (back to picking targets themselves). */
  | { type: 'fireAt'; owner: number; units: number[]; target: number }
  | { type: 'stand'; owner: number; unit: number; mode: number; node?: number; radius?: number; points?: number[] }
  /** Whether computer nations may start a war on you while the app is closed (Away mode); off holds their fire until you return. */
  | { type: 'awayRule'; attacks: boolean }
  /** Emission posture of a unit: 0 Silent (radar off, radio silent, harder to see), 1 Normal, 2 Active (full radar power, easier to find). */
  | { type: 'emit'; unit: number; posture: number }
  /** Fit a module into a slot (module 0 removes what is there) at a city, military base or port the unit's nation holds; pays at once. */
  | { type: 'fit'; unit: number; slot: number; module: number }
  /** Switch an aircraft's loadout preset at an airfield; takes rearm time. */
  | { type: 'loadout'; unit: number; preset: number }
  /** Hand a place you hold to another nation for nothing. */
  | { type: 'cede'; owner: number; node: number; to: number }
  /** Set a unit's readiness: 0 Reserve, 1 Ready, 2 Alert, 3 Combat (design 11.2). Alert and Combat are refused while the treasury is empty. */
  | { type: 'readiness'; unit: number; level: number }
  /** Start the next level of a structure at a place you hold (design 8.6): pays now, one at a time per place. */
  | { type: 'build'; owner: number; node: number; structure: number; x?: number; y?: number }
  /** Edit mode (4B.1): move the index-th placed instance of a structure, take it down for half its price back, tap a place's wells. */
  | { type: 'moveStruct'; owner: number; node: number; structure: number; index: number; x: number; y: number }
  | { type: 'demolish'; owner: number; node: number; structure: number; index: number }
  | { type: 'collect'; owner: number; node: number }
  | { type: 'collectAll'; owner: number }
  /** Emergency orders (4B.7): stand the garrison at the posts Gate, Walls, Defences, Inner ring and Command post (five shares, scaled to 100); commit the reserve while under assault; move the national capital after losing it. */
  | { type: 'posts'; owner: number; node: number; shares: number[] }
  | { type: 'reserve'; owner: number; node: number }
  /** 4B.8: switch a compound between Emergency orders (false) and Take command (true), and move a squad to a post or order it to counter-attack. */
  | { type: 'command'; owner: number; node: number; on: boolean }
  | { type: 'squad'; owner: number; node: number; squad: number; to: number; counter?: boolean }
  | { type: 'relocate'; owner: number; node: number }
  /** Queue a unit at a place you hold; needs the right structure and level, pays now. */
  | { type: 'train'; owner: number; node: number; kind: number }
  /** Drop a queued unit and get half its price back. */
  /** Drop a job of the build queue (0 is the one under way) and get half its price back; only the last job of a structure can go. */
  | { type: 'cancelBuild'; owner: number; node: number; index: number }
  | { type: 'cancelTrain'; owner: number; node: number; structure: number; index: number }
  /** Drop one of your missions (by its place in the list); the next comes after a pause. */
  | { type: 'skipMission'; owner: number; index: number }
  /** Buy (qty > 0) or sell (qty < 0) points of one stock (0 Fuel, 1 Ammo, 2 Parts, 3 Rations) at a depot you hold, at the market price. */
  | { type: 'trade'; owner: number; node: number; res: number; qty: number }
  /** Start researching a technology (one at a time; its prerequisite must be done). */
  | { type: 'research'; owner: number; tech: number }
  /** Set a nation's tax rate: 0.5, 0.75, 1, 1.25 or 1.5 (design 11.3). */
  | { type: 'taxRate'; owner: number; rate: number }
  /** Set a nation's treasury in millions (starting money and sandbox tuning until the economy arrives). */
  | { type: 'funds'; owner: number; value: number }
  /** Set the locals' own view (0 to 100) of a nation at one place; it overrides their state's and sets what they tell within 15 km. */
  | { type: 'placeRep'; nation: number; node: number; value: number }
  | { type: 'fly'; unit: number; x: number; y: number; alt: number }
  /** Test tool only: remove the last `n` live units of one owner and kind (the newest first), as if they had never been placed. */
  | { type: 'removeTest'; owner: number; kind: number; n: number };

import type { Contact } from './sense.js';
import type { ScenarioCfg, ScnView } from './scenario.js';
import type { AlertItem } from './away.js';
import type { BattleEvent } from './combat.js';
import type { Ledger } from './economy.js';

/** One of the viewer's places with structures or queues: levels, the build in progress as [structure, hours left], and queues as [structure, [kind, hours left][]]. */
export interface Industry { node: number; /** 4B.4: garrison points, their full strength and the place's Integrity, for the living scene. */ gar: number; garMax: number; integrity: number; /** Compound kind (0 none, 1 city, 2 military base) and 1 when it is your national capital (4B.0). */ cmp: number; cap: number; levels: number[]; /** Compound grid side (0 without one) and placed items [structure, x, y, health, store]. */ size: number; lay: [number, number, number, number, number][]; /** Tile being built on, or null. */ site: [number, number, number] | null; building: [number, number] | null; /** Builds waiting behind it: [structure, x or -1, y or -1]. */ waiting: [number, number, number][]; /** Hours left of the waiting builds that are already running (they sit first in `waiting`), in order. */ run: number[]; /** Per build job in order (the active one, then `waiting`): 1 when it has not started, so cancelling gives the whole price back. */ fresh: number[]; /** Build slots and unit slots per line from the Command post level. */ slots: [number, number]; /** Each queued unit is [kind, hours left, 1 when it has not started]. */ queues: [number, [number, number, number][]][] }

import type { Scouted } from './scout.js';
import type { AssaultView } from './assault.js';
import type { SpyView } from './spies.js';
export interface Snapshot {
  /** Sim ticks elapsed since game start. */
  tick: number;
  /** Game seconds elapsed (tick * TICK_SECONDS). */
  seconds: number;
  /** Number of units in this view; the arrays below have one entry per unit (own units, or every unit in the debug view). */
  count: number;
  /** Unit ids, the values commands use. */
  id: Int32Array;
  /** Sight radius in metres per unit (already reduced when standing still); the fog is drawn from these. */
  sight: Float32Array;
  /** Group spread per unit (spread.ts), 3 numbers each: members close together, 1 when a spotter is among them, direct-fire reach multiplier. */
  spread: Float32Array;
  /** Enemy units the viewer's sensors know about. */
  contacts: Contact[];
  /** March guide per unit (4B.5): seconds left at today's speed (0 idle), the road edges still ahead (`rtEdges` from `rtOff[i]` to `rtOff[i + 1]`, the first part-driven) and the goal point x,y of free movers (NaN otherwise). */
  eta: Float32Array; rtOff: Int32Array; rtEdges: Int32Array; goal: Float32Array;
  /** Positions x0,y0,x1,y1,... (copied, transferable). */
  pos: Float32Array;
  owner: Int32Array;
  /** Per unit: kind index, destination node (-1 none) and state (0 idle, 1 moving, 2 blocked: no route). */
  kind: Uint8Array; dest: Int32Array; state: Uint8Array;
  /** Current graph node of each road unit (the last one passed while moving), -1 for free-moving demo units. */
  node: Int32Array;
  /** Strength and morale (0 to 100) and the entrenchment multiplier (1 to ENTRENCH_MAX) per unit. */
  str: Float32Array; mor: Float32Array; dug: Float32Array;
  /** Terrain class under each unit (index into ENV_NAMES, 0 = no terrain data) and its sight multiplier from high ground. */
  env: Uint8Array; lift: Float32Array;
  /** Transport: the carrier id of a unit aboard (-1 none), seconds a carrier still needs to load or unload, 1 while unloading. */
  carrier: Int32Array; busy: Float32Array; unloading: Uint8Array;
  /** States the viewer holds, and the reputation values set for it as [state, value] (unset states use the defaults). */
  held: number[]; rep: [number, number][];
  /** Who holds which state, as [state, nation] (public: borders are drawn from it). */
  holders: [number, number][];
  /** Tracked places, 6 numbers each: node, owner, integrity, occupied (1 while troops are taking it), locals' view of the viewer, of the holder. */
  places: Int32Array;
  /** 6.7: your Unsettled places, four numbers each: node, Unrest, garrison present, garrison required (strength points). */
  unrest: number[];
  /** The viewer's treasury in millions. */
  funds: number;
  /** Economy (design 11): per unit readiness and game hours of wake-up left; the viewer's daily ledger, tax-rate setting and hours of unpaid bills. */
  /** Market price index per stock (Fuel, Ammo, Parts, Rations). */
  market: number[];
  /** The viewer's missions: kind, progress, goal and the money paid. */
  /** Threat meter, capability (design 12.6): flat [nation, low, high, contacts seen] per other nation holding land; low and high are what it could bring against you in 24 hours, in millions of unit price. No contacts means no intelligence. */
  capability: number[];
  /** Threat meter (design 12.6): per nation that is climbing the ladder toward you or that you have intelligence on, its Intent (0 to 100), ladder step (0 Cold to 5 War), reasons as drive codes (only with intelligence on it) and any ultimatum (0 none, 1 waiting, 2 paid, 3 refused) with its demand in millions and ticks left. */
  intent: { nation: number; meter: number; step: number; reasons: number[]; ultimatum: number; demand: number; left: number }[];
  /** Deterrence ledger (design 12.7): attacks on you that a nation considered or prepared and called off, with the blocking term and the step it reached. */
  deterred: { tick: number; nation: number; blocker: number; step: number }[];
  /** The news feed: routine things that happened to you (structures built, units trained, research, missions, places gained or lost, fights ended), oldest first, the last 80. */
  feed: FeedItem[];
  /** News: kind (0 tension, 1 mobilization, 2 ultimatum, 3 incident, 4 war, 5 stand-down, 6 tribute paid, 7 refused), the two nations and a number. */
  news: { tick: number; kind: number; a: number; b: number; x: number }[];
  /** Diplomacy: your treaties as [nation, kind, since tick], proposals waiting for your answer as [from, kind, ticks left, pay, treaty, number of places they give, number of places they take, ...those places] (pay is from the proposer: positive means they pay you, negative that they ask you), answers to what you proposed as [tick, nation, kind, accepted, reason], and what each nation thinks of you as [nation, total, ...[term, value]] where you have intelligence on it. */
  treaties: number[][]; proposals: number[][]; answers: number[][]; opinions: number[][];
  /** Your influence over each computer nation as [nation, total, ...[term, value]]. */
  influence: number[][];
  /** Trust each computer nation has in you, [nation, 0 to 100], and every alliance in the world as [nation, nation, since tick] (alliances are public). */
  trust: number[][]; alliances: number[][];
  /** Your parade as [node, ticks left] (empty when none) and your alert level (0 to 2). */
  parade: number[]; alert: number;
  /** Nations at war with you. */
  wars: number[];
  missions: { kind: number; have: number; need: number; reward: number }[];
  industry: Industry[];
  /** Enemy places your units, places or agents make out right now (2 classified: how much is built; 3 identified: the structure levels). */
  scouted: Scouted[];
  /** Held-place sight: flat groups of [x, y, eyes in metres, radar in metres, node, fading 1/0, share of range kept in percent] for your places, and radar posts of others that your EW teams or AWACS hear as [node, owner, reach in metres]. */
  eyes: number[]; heard: number[];
  /** Counties (design 16.7): flat groups of [county id, top holder, its share in percent, your share in percent, mood toward you or -1]. */
  counties: number[];
  /** Your formations (design 7.1): companies and battalions with the ticks of regroup left. */
  forms: { id: number; ech: number; ord: number; at: number; name: string; units: number[]; subs: number[]; parent: number; left: number; mixed: boolean; pend: number; /** 0 ground, 1 air (Flight, Squadron, Wing), 2 sea (Flotilla, Squadron, Fleet). */ dom: number }[];
  /** Field works you can see, flat groups of [id, owner, kind, x, y, state (0 building, 1 active), health, hours left x10]: all of yours, and enemy ones your eyes or radar reach. */
  works: number[];
  /** 4B.7: assaults on your own compounds, and the tick your capital fell (-1 when you have one). */
  assaults: AssaultView[]; capLost: number;
  /** Spies (design 6.3): the viewer's agents, the Counterintel it can see and incidents it was part of. */
  spies: SpyView;
  /** The viewer's research: finished techs, the current project (-1 none) with points gained, and points per game hour. */
  research: { done: number[]; cur: number; got: number; rate: number };
  ready: Uint8Array; wake: Float32Array; ledger: Ledger; taxRate: number; broke: number;
  /** Recent battle events the viewer knows about: its own units, and enemy units it has identified (newest last). */
  reports: BattleEvent[];
  /** Battles in rounds (rounds.ts): 1 per unit in contact, the viewer's fights with both sides' strength, and the finished ones (newest last). */
  eng: Uint8Array; battles: BattleView[]; ended: BattleEnd[];
  /** Order marks per unit (Attack or Occupy: kind 0 none, target node) and what your latest orders were told as [tick, reason]. */
  /** 6.5: your divisions (id, arm group, name, whether renamed, member units) and each unit's division (-1 none). */
  divs: { id: number; arm: number; name: string; custom: boolean; units: number[] }[]; unitDiv: Int32Array;
  /** 6.8: your policy records (corps key < 0, division id > 0; three settings each, -1 unset) and which settings each unit was set by hand. */
  policy: { key: number; v: number[] }[]; setMask: Uint8Array;
  /** Later steps queued behind each unit's current order (intention, node), in the order they go out. */
  /** Units that follow another unit: [escort, charge]. */
  escort: [number, number][];
  steps: { unit: number; list: [number, number][] }[];
  orderK: Uint8Array; orderNode: Int32Array; /** The contact an Attack or Target order is aimed at (-1 none), and 1 where it is a Target order (fire from here). */ orderHunt: Int32Array; orderAim: Uint8Array; refused: [number, string][];
  /** Fuel and supply stock per unit (percent) and the edge an engineer is working on (-1 none). */
  fuel: Float32Array; sup: Float32Array; work: Int32Array;
  /** Altitude in metres above sea level per unit (0 on the ground). */
  alt: Float32Array;
  /** Aircraft at bases and ships in harbours (air and naval plan): per unit sortie state (255 when not based), home base node (-1), mission, band, passes left, Bingo fuel (percent), naval order and the harbour it is docked at (-1). */
  air: { st: Uint8Array; home: Int32Array; m: Uint8Array; band: Uint8Array; passes: Uint8Array; bingo: Float32Array; naval: Uint8Array; navalNode: Int32Array; docked: Int32Array };
  /** The viewer's last sortie reports, newest last. */
  sortieLog: { tick: number; unit: number; kind: number; m: number; text: string; dmg: number; lost: boolean }[];
  /** Bases and harbours of the viewer: [node, aircraft capacity for a jet, aircraft based there, runway 0/0.5/1, harbour level, berths, ships docked, blockaded 0/1]. Blockaded is also set for enemy ports the viewer is blockading. */
  bases: number[];
  /** Depot nodes of the viewer, edges closed by snow right now, and the day of the year (0 to 364). */
  depots: number[]; closed: number[]; day: number;
  /** Stock of each listed depot, 4 numbers each: fuel, ammo, parts, rations (points). */
  depotStock: number[];
  /** Per unit: Ammo and Parts in percent (`sup` is Rations), truck load in points, fall-back threshold (0 off), 1 when it fell back. */
  ammo: Float32Array; parts: Float32Array; cargo: Float32Array; fallback: Uint8Array; fellBack: Uint8Array;
  /** Per unit: emission posture, link state at the last sweep (LINK_NAMES) and how many contacts it holds that have not reached the nation yet. */
  emit: Uint8Array; link: Uint8Array; waiting: Uint16Array;
  /** Per unit: game minutes until a mobile radar is deployed (0 deployed, -1 not a mobile radar). */
  deploy: Float32Array;
  /** Standing posture per unit (0 Free, 1 Hold, 2 Defend, 3 Patrol), its post node (-1 none) and 1 while a defender is out of its post. */
  stand: Uint8Array; standNode: Int32Array; standOut: Uint8Array; /** Defend sector radius in kilometres (0 for other postures). */ standR: Uint8Array;
  /** Away mode: whether computer nations may attack while you are away, and how many attacks were held back since the game began. */
  attacksAway: boolean; heldFire: number;
  /** The scenario: mode, chapter, peace left, milestones with progress and the Chronicle (null in a hand-made sandbox). */
  scn: ScnView | null;
  /** Per unit, 4 numbers: game hours of repair left on Sensors, Weapons, Mobility, Comms (0 working). */
  disabled: Float32Array;
  /** Equipment: modules (2 per unit, 0 empty), loadout preset, hours left of a refit, the slot it is for (-1 a loadout) and the module or preset coming. */
  mods: Uint8Array; load: Uint8Array; fitHours: Float32Array; fitSlot: Int8Array; fitMod: Uint8Array;
  /** Edges blown so far. */
  blown: number[];
  hash: string;
}

export type ToWorker =
  | { kind: 'init'; seed: number; saved?: Uint8Array }
  | { kind: 'command'; command: Command }
  | { kind: 'graph'; bytes: Uint8Array; horizon?: Uint8Array; sea?: Uint8Array; counties?: Uint8Array; terrain?: { grid: Uint16Array; w: number; h: number; cell: number; x0: number; y1: number; offset: number } } // the map pack's graph; the worker decodes it and attaches the road network
  | { kind: 'viewer'; nation: number } // whose view of the world to publish; -1 shows every unit (debug)
  | { kind: 'speed'; ratio: number } // 0 = paused; 1 = true real time
  | { kind: 'advance'; ticks: number } // run this many ticks at once (scenario setup), capped at 2000
  /** Away mode: run this many ticks that passed while the app was closed (computer nations hold their fire unless the setting allows it) and answer with `caughtUp`. */
  | { kind: 'catchup'; ticks: number }
  /** Away mode: run a copy of the world forward this many ticks on standing orders and answer with `alerts` (what to wake the player for, and when). */
  | { kind: 'lookahead'; ticks: number }
  | { kind: 'save' };

export type FromWorker =
  | { kind: 'snapshot'; snapshot: Snapshot; ratio: number; behind: boolean }
  | { kind: 'saved'; data: Uint8Array }
  /** The end of a catch-up: the alert moments met on the way, attacks held back, and the viewer's live units and treasury before and after. */
  | { kind: 'caughtUp'; ticks: number; feed: FeedItem[]; items: AlertItem[]; heldFire: number; units: [number, number]; funds: [number, number]; seconds: number }
  /** A lookahead: alert moments as ticks from now, with the world tick the run started at. */
  | { kind: 'alerts'; from: number; items: AlertItem[] };
