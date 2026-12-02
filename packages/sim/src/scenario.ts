// Scenario, game modes, chapters, milestones and the Chronicle (design 15, 15.1, 15.3, 16.5).
// A scenario is chosen once at the start: it fixes who the computer nations are, how long the opening peace lasts and which switches are on.
// Milestones are signposts and the Chronicle a readable timeline. Neither adds power and neither ends the game.
import { createRng } from './rng.js';
import type { World } from './world.js';
import { setNation, atWar, warKey, N_UNION, N_PEACE } from './nations.js';

const DAY = 14400, HOUR = 600;
export const GREAT_STATES = 4;
/** Archetype indices (ai/personality.ts): 0 Hawk, 1 Opportunist, 2 Fortress, 3 Diplomat, 4 Merchant, 5 Wildcard. */
const MIX = [1, 2, 3, 0, 4, 2, 5, 1, 3, 4];

/** A game mode: a named preset of settings (design 15.3). Modes change how the world behaves, never what the computer nations earn. */
export interface ModeDef {
  id: number; name: string; blurb: string; peaceDays: number;
  /** AI pace as a multiplier on how readily it escalates: 1 slow and deliberate, 1.5 aggressive. */
  aggr: number; provoked: boolean; away: boolean;
  /** Hints: 0 off, 1 one-tap help, 2 step by step. */
  hints: number; counts: boolean; mark: string;
}
export const GAME_MODES: ModeDef[] = [
  { id: 0, name: 'Guided start', blurb: 'Your first game. A long opening peace, step-by-step hints, and one neighbour that tests whether you can deter it.', peaceDays: 14, aggr: 1, provoked: false, away: false, hints: 2, counts: true, mark: '' },
  { id: 1, name: 'Standard', blurb: 'The normal game: a week of opening peace, a slow and deliberate AI, one-tap help.', peaceDays: 7, aggr: 1, provoked: false, away: true, hints: 1, counts: true, mark: '' },
  { id: 2, name: 'Hardline AI', blurb: 'Three days of peace, then neighbours that build up fast and attack at lower odds.', peaceDays: 3, aggr: 1.5, provoked: false, away: true, hints: 0, counts: true, mark: 'Hardline' },
  { id: 3, name: 'Peaceful sandbox', blurb: 'Thirty days of peace, then neighbours attack only when provoked. A runaway empire still draws a coalition.', peaceDays: 30, aggr: 1, provoked: true, away: false, hints: 0, counts: true, mark: 'Peaceful' },
  { id: 4, name: 'Tuned sandbox', blurb: 'You set the peace length, AI pace, provocation rule and away rule. Tuned games do not count for milestones.', peaceDays: 7, aggr: 1, provoked: false, away: true, hints: 0, counts: false, mark: 'Tuned' },
];
export const TUNED = 4, GUIDED = 0;

export interface Milestone { id: string; name: string; group: string; why: string; need: number; unit: string }
export interface Chapter { id: number; name: string; goal: Milestone; briefing: string; milestones: Milestone[] }
/** Chapters are data: a briefing and a goal over the same sandbox. Justin chose A1 (default) and A2 on 2026-12-02. */
export const CHAPTERS: Chapter[] = [
  {
    id: 0, name: 'The Quiet Border',
    briefing: 'The old federal order has broken into regional governments. You are the new head of your state\'s defence council. Nobody wants a war they cannot afford, but every neighbour is watching what you show them. Keep your borders whole and make attacking you a bad bet.',
    goal: { id: 'q0', name: 'Ten years of peace', group: 'Security', why: 'Keep every place and stay out of war for ten game years in a row. A war or a lost place restarts the count. Reaching it only adds a Chronicle entry: play simply goes on.', need: 3650, unit: 'days' },
    milestones: [
      { id: 'q1', name: 'A quiet first week', group: 'Security', why: 'Seven game days with no place lost and no war.', need: 7, unit: 'days' },
      { id: 'q2', name: 'First deterrence', group: 'Security', why: 'A neighbour considered attacking you and called it off. It shows in the deterrence ledger.', need: 1, unit: 'times' },
      { id: 'q3', name: 'A defence pact', group: 'Influence', why: 'Sign an alliance with a neighbour.', need: 1, unit: 'pacts' },
      { id: 'q4', name: 'Rebuild a ruined city', group: 'Prosperity', why: 'A place of yours drops below 60 percent Integrity and is repaired to 95 or more.', need: 1, unit: 'cities' },
      { id: 'q5', name: 'A quiet border with a wary neighbour', group: 'Security', why: 'Thirty game days with a neighbour at Tension or higher toward you, and no war with it.', need: 30, unit: 'days' },
    ],
  },
  {
    id: 1, name: 'The Reunion',
    briefing: 'The union fractured two years ago. Your state still keeps the lights on, with working radio masts and rail lines. Other states are drifting into blocs. You would like to see the region stitched together, by treaty if possible and by force if not. Both routes are written in the Chronicle.',
    goal: { id: 'r0', name: 'One flag by consent', group: 'Influence', why: 'Hold every state of the region. Unions by treaty and conquest are counted separately in the Chronicle.', need: 11, unit: 'states' },
    milestones: [
      { id: 'r1', name: 'First union by consent', group: 'Influence', why: 'A neighbouring state joins you peacefully (needs an alliance and influence of 80).', need: 1, unit: 'states' },
      { id: 'r2', name: 'Lead a bloc of three', group: 'Influence', why: 'Hold three states at once.', need: 3, unit: 'states' },
      { id: 'r3', name: 'End a war by treaty', group: 'Conquest and crisis', why: 'Make peace in a war you were in.', need: 1, unit: 'peaces' },
      { id: 'r4', name: 'A month of union', group: 'Prosperity', why: 'Hold two states for thirty game days.', need: 30, unit: 'days' },
      { id: 'r5', name: 'Five states, a month', group: 'Prosperity', why: 'Hold five states for thirty game days.', need: 30, unit: 'days' },
    ],
  },
];

/** What is kept for a started scenario. Saved as plain data. */
export interface Scn {
  mode: number; chapter: number; tuned: boolean; custom: boolean;
  peaceDays: number; aggr: number; provoked: boolean; hints: number;
  /** The nation that tests your deterrence in the Guided start (-1 none), your home state, how many states the region has. */
  coach: number; home: number; states: number;
  /** nation -> the states it held at the start, for its name. */
  homes: [number, number[]][];
  /** Tick the peace streak began, best streak in days, and the places you held at the last hourly check. */
  streakFrom: number; best: number; mine: number[]; hurt: number[];
  miles: [string, number][];
  chron: [number, string, number, number][];
  /** Counters by name (days, unions, peaces and so on) and the nations that have provoked a computer nation (Peaceful mode). */
  k: Record<string, number>; prov: number[];
}

export interface ScenarioCfg {
  mode: number; chapter: number; home: number; states: number; adj: number[][]; funds: number;
  peaceDays?: number; aggr?: number; provoked?: boolean; away?: boolean; hints?: number;
}

/** Group the other states into computer nations (one or two states each, so a union is possible), give each an archetype, and pick the coach neighbour. */
export function planNations(seed: number, home: number, adj: number[][], states: number, guided: boolean): { owner: number; states: number[]; arch: number }[] {
  const rng = createRng(((seed ^ 0x5c0e1) >>> 0) || 1); rng.next(); rng.next();
  const free: number[] = []; for (let s = 0; s < states; s++) if (s !== home) free.push(s);
  const taken = new Set<number>(), groups: number[][] = [];
  for (const s of free) {
    if (taken.has(s)) continue;
    taken.add(s);
    const g = [s], near = (adj[s] ?? []).filter((x) => x !== home && !taken.has(x)).sort((a, b) => a - b);
    if (near.length && rng.next() < 0.55) { const o = near[0] as number; taken.add(o); g.push(o); }
    groups.push(g);
  }
  // the coach is the group next to the home state with the lowest state number
  const nearHome = new Set(adj[home] ?? []);
  let coachAt = groups.findIndex((g) => g.some((s) => nearHome.has(s))); if (coachAt < 0) coachAt = 0;
  return groups.map((g, i) => ({ owner: i + 1, states: g, arch: guided && i === coachAt ? 1 : (MIX[(i + Math.floor(rng.next() * MIX.length)) % MIX.length] as number) }));
}

/** Start a scenario: hold the states, set the treasuries and archetypes, the opening peace and the away rule. */
export function startScenario(w: World, c: ScenarioCfg, hold: (owner: number, state: number) => void): void {
  const mode = GAME_MODES[Math.max(0, Math.min(GAME_MODES.length - 1, Math.round(c.mode)))] as ModeDef;
  const peaceDays = Math.max(0, Math.min(90, c.peaceDays ?? mode.peaceDays)), aggr = Math.max(0.5, Math.min(2, c.aggr ?? mode.aggr));
  const provoked = c.provoked ?? mode.provoked, away = c.away ?? mode.away, hints = c.hints ?? mode.hints;
  const plan = planNations(w.seed, c.home, c.adj, c.states, mode.id === GUIDED);
  hold(0, c.home); w.funds.set(0, c.funds);
  const homes: [number, number[]][] = [[0, [c.home]]];
  let coach = -1;
  for (const p of plan) { for (const s of p.states) hold(p.owner, s); w.funds.set(p.owner, c.funds); setNation(w, p.owner, p.arch); homes.push([p.owner, p.states]); if (mode.id === GUIDED && p.arch === 1 && coach < 0 && p.states.some((s) => (c.adj[c.home] ?? []).includes(s))) coach = p.owner; }
  w.peaceUntil = Math.round(peaceDays * DAY); w.attacksWhileAway = away;
  const custom = peaceDays !== mode.peaceDays || aggr !== mode.aggr || provoked !== mode.provoked || away !== mode.away;
  w.scn = { mode: mode.id, chapter: c.chapter < 0 || c.chapter >= CHAPTERS.length ? -1 : Math.round(c.chapter), tuned: !mode.counts, custom: custom && mode.counts, peaceDays, aggr, provoked, hints, coach, home: c.home, states: c.states, homes, streakFrom: w.tick, best: 0, mine: [], hurt: [], miles: [], chron: [], k: { units: 0 }, prov: [] };
  note(w, 'start', c.home, 0);
}

const note = (w: World, kind: string, a: number, b: number): void => { const s = w.scn; if (!s) return; s.chron.push([w.tick, kind, a, b]); if (s.chron.length > 300) s.chron.splice(1, 1); };
const once = (w: World, kind: string): boolean => !!w.scn && !w.scn.chron.some((e) => e[1] === kind);
export const hasMilestone = (s: Scn, id: string): boolean => s.miles.some((m) => m[0] === id);
const myPlaces = (w: World): number[] => { const a: number[] = []; for (const [n, p] of w.places) if (p.owner === 0) a.push(n); return a.sort((x, y) => x - y); };
const atWarWithMe = (w: World): boolean => { for (const k of w.wars.keys()) if (Math.floor(k / 65536) === 0 || k % 65536 === 0) return true; return false; };
const stateCount = (w: World): number => w.held.get(0)?.size ?? 0;

/** The days of peace so far in the current streak. */
export const streakDays = (w: World): number => (w.scn ? Math.floor((w.tick - w.scn.streakFrom) / DAY) : 0);

/** How far each milestone of the chapter has got: [have, need]. */
export function progressOf(w: World, id: string): [number, number] {
  const s = w.scn; if (!s) return [0, 1];
  const ch = CHAPTERS[s.chapter]; if (!ch) return [0, 1];
  const m = id === ch.goal.id ? ch.goal : ch.milestones.find((x) => x.id === id); if (!m) return [0, 1];
  const k = s.k;
  let have = 0;
  switch (id) {
    case 'q0': case 'q1': have = streakDays(w); break;
    case 'q2': have = w.ledger.filter((l) => l.target === 0).length; break;
    case 'q3': have = [...w.treaties].filter(([key, t]) => t.kind === 3 && (Math.floor(key / 65536) === 0 || key % 65536 === 0)).length; break;
    case 'q4': have = k['rebuilt'] ?? 0; break;
    case 'q5': have = k['quiet'] ?? 0; break;
    case 'r0': have = stateCount(w); break;
    case 'r1': have = k['unions'] ?? 0; break;
    case 'r2': have = stateCount(w); break;
    case 'r3': have = k['peaces'] ?? 0; break;
    case 'r4': have = k['held2'] ?? 0; break;
    case 'r5': have = k['held5'] ?? 0; break;
  }
  const need = id === 'r0' ? s.states : m.need;
  return [Math.min(have, need), need];
}

/** Hourly: the Chronicle of firsts, the peace streak and the milestones of the chapter. */
export function scenarioTick(w: World): void {
  const s = w.scn; if (!s) return;
  const k = s.k;
  // places lost and gained
  const now = myPlaces(w), had = new Set(s.mine), have = new Set(now);
  if (s.mine.length || w.tick > HOUR) {
    const lost = s.mine.filter((n) => !have.has(n)), gained = now.filter((n) => !had.has(n));
    if (lost.length) { note(w, 'lost', lost[0] as number, lost.length); s.streakFrom = w.tick; if (w.nav?.nodeKind && lost.some((n) => (w.places.get(n)?.cap ?? 0) === 1)) note(w, 'capital', lost[0] as number, 0); }
    if (gained.length && s.mine.length) note(w, 'gained', gained[0] as number, gained.length);
  }
  s.mine = now;
  if (atWarWithMe(w)) { s.streakFrom = w.tick; if (once(w, 'war')) note(w, 'war', [...w.wars.keys()].map((x) => (Math.floor(x / 65536) === 0 ? x % 65536 : Math.floor(x / 65536)))[0] as number, 0); }
  s.best = Math.max(s.best, streakDays(w));
  // firsts
  let units = 0; for (let u = 0; u < w.count; u++) if (w.owner[u] === 0 && (w.str[u] as number) > 0) units++;
  if ((k['units'] ?? 0) >= 0) { if (units > (k['units'] ?? 0) && w.tick > HOUR) { if (once(w, 'unit')) note(w, 'unit', units, 0); } k['units'] = Math.max(k['units'] ?? 0, units); }
  for (const [key, t] of [...w.treaties].sort((a, b) => a[0] - b[0])) { const a = Math.floor(key / 65536), b = key % 65536; if ((a === 0 || b === 0) && once(w, 'treaty')) note(w, 'treaty', a === 0 ? b : a, t.kind); }
  if (once(w, 'research') && (w.research.get(0)?.done.length ?? 0) > 0) note(w, 'research', w.research.get(0)?.done[0] ?? 0, 0);
  for (const [key, p] of [...w.ladder].sort((a, b) => a[0] - b[0])) {
    if (Math.floor(key / 65536) === 0 || key % 65536 !== 0) continue;
    const from = Math.floor(key / 65536);
    if (p.step >= 1 && once(w, 'tension')) note(w, 'tension', from, 0);
    if (p.step >= 2 && once(w, 'mobilize')) note(w, 'mobilize', from, 0);
    if (p.step >= 3 && once(w, 'ultimatum')) note(w, 'ultimatum', from, 0);
  }
  const seenDeter = k['deter'] ?? 0;
  for (const l of w.ledger) if (l.target === 0 && l.tick > seenDeter) { note(w, 'deter', l.by, l.step); k['deter'] = l.tick; }
  for (const n of w.news) if (n.tick > (k['news'] ?? 0)) {
    if (n.kind === N_UNION && n.a === 0) { k['unions'] = (k['unions'] ?? 0) + 1; note(w, 'union', n.b, n.x); }
    if (n.kind === N_PEACE && (n.a === 0 || n.b === 0)) { k['peaces'] = (k['peaces'] ?? 0) + 1; note(w, 'peace', n.a === 0 ? n.b : n.a, 0); }
  }
  k['news'] = Math.max(k['news'] ?? 0, ...w.news.map((n) => n.tick), 0);
  // Integrity: a place that fell below 60 and came back to 95 is a rebuilt city
  const hurt = new Set(s.hurt);
  for (const n of now) { const ig = w.places.get(n)?.integrity ?? 100; if (ig < 60) hurt.add(n); else if (ig >= 95 && hurt.has(n)) { hurt.delete(n); k['rebuilt'] = (k['rebuilt'] ?? 0) + 1; note(w, 'rebuilt', n, 0); } }
  s.hurt = [...hurt].sort((a, b) => a - b);
  // daily counters
  if (w.tick % DAY === 0 && w.tick > 0) {
    let wary = false; for (const [key, p] of w.ladder) if (key % 65536 === 0 && Math.floor(key / 65536) !== 0 && p.step >= 1 && !w.wars.has(key)) wary = true;
    if (atWarWithMe(w)) k['quiet'] = 0; else if (wary) k['quiet'] = (k['quiet'] ?? 0) + 1;
    const held = stateCount(w);
    k['held2'] = held >= 2 ? (k['held2'] ?? 0) + 1 : 0; k['held5'] = held >= 5 ? (k['held5'] ?? 0) + 1 : 0;
  }
  if (s.provoked) s.prov = [...w.nations.keys()].filter((a) => provokedNow(w, a, 0)).sort((a, b) => a - b);
  // milestones (not counted in a Tuned game)
  const ch = CHAPTERS[s.chapter];
  if (!ch || s.tuned) return;
  for (const m of [...ch.milestones, ch.goal]) {
    if (hasMilestone(s, m.id)) continue;
    const [have, need] = progressOf(w, m.id);
    if (have >= need) { s.miles.push([m.id, w.tick]); note(w, m === ch.goal ? 'goal' : 'milestone', ch.milestones.indexOf(m), 0); }
  }
}

/** Whether `by` has given computer nation `a` cause (Peaceful mode, design 15.3): spies caught, a broken treaty, its places taken, troops on its land, or a great-power empire. */
export function provokedNow(w: World, a: number, by: number): boolean {
  const nav = w.nav, theirs = w.held.get(a);
  if (atWar(w, a, by)) return true;
  if (w.incidents.some((i) => i.owner === by && i.target === a)) return true;
  if ((w.breakers.get(by) ?? -1e9) > w.tick - 30 * DAY && w.treaties.has(warKey(a, by))) return true;
  if ((w.held.get(by)?.size ?? 0) >= GREAT_STATES) return true;
  if (theirs && nav?.nodeState) for (let u = 0; u < w.count; u++) { if (w.owner[u] !== by || (w.str[u] as number) <= 0) continue; const n = w.node[u] as number; if (n >= 0 && theirs.has(nav.nodeState[n] as number)) return true; }
  for (const [n, p] of w.places) if (p.owner === by && p.first === a && nav?.nodeState && theirs?.has(nav.nodeState[n] as number)) return true;
  return false;
}

/** What the viewer sees of the scenario. */
export interface ScnView {
  mode: number; chapter: number; tuned: boolean; custom: boolean; peaceDays: number; aggr: number; provoked: boolean; hints: number; coach: number; home: number; states: number; start: number;
  peaceLeft: number; streak: number; best: number; homes: [number, number[]][];
  /** Milestones as [id, tick done or -1, have, need]. */
  miles: [string, number, number, number][];
  chron: [number, string, number, number][]; prov: number[];
}
export function scnView(w: World): ScnView | null {
  const s = w.scn; if (!s) return null;
  const ch = CHAPTERS[s.chapter];
  const miles: ScnView['miles'] = [];
  if (ch) for (const m of [ch.goal, ...ch.milestones]) { const [h, n] = progressOf(w, m.id), d = s.miles.find((x) => x[0] === m.id); miles.push([m.id, d ? d[1] : -1, d ? n : h, n]); }
  return { mode: s.mode, chapter: s.chapter, tuned: s.tuned, custom: s.custom, peaceDays: s.peaceDays, aggr: s.aggr, provoked: s.provoked, hints: s.hints, coach: s.coach, home: s.home, states: s.states, start: s.chron[0]?.[0] ?? 0, peaceLeft: Math.max(0, w.peaceUntil - w.tick), streak: streakDays(w), best: s.best, homes: s.homes.map(([n, a]) => [n, [...a]] as [number, number[]]), miles, chron: s.chron.map((e) => [...e] as [number, string, number, number]), prov: [...s.prov] };
}

/** Words for each Chronicle kind. `nation` and `state` turn ids into names; the date is game day N (the first day is day 1). */
export function chronicleLine(e: readonly [number, string, number, number], nation: (n: number) => string, state: (s: number) => string, place: (n: number) => string, chapter: number): string {
  const [, kind, a, b] = e, ch = CHAPTERS[chapter];
  switch (kind) {
    case 'start': return `You took command in ${state(a)}.`;
    case 'unit': return 'Your first new unit joined the army.';
    case 'treaty': return `First treaty: ${['', 'a non-aggression pact', 'a trade pact', 'an alliance', 'a ceasefire'][b] ?? 'a treaty'} with ${nation(a)}.`;
    case 'research': return 'First technology researched.';
    case 'tension': return `${nation(a)} began to read you as a target (Tension).`;
    case 'mobilize': return `${nation(a)} mobilized against you.`;
    case 'ultimatum': return `${nation(a)} sent you an ultimatum.`;
    case 'deter': return `Deterred: ${nation(a)} weighed an attack on you${b >= 2 ? ' after mobilizing' : ''} and called it off.`;
    case 'war': return `War with ${nation(a)}.`;
    case 'peace': return `Peace made with ${nation(a)} by treaty.`;
    case 'union': return `${state(b)} joined you by consent (from ${nation(a)}).`;
    case 'lost': return b > 1 ? `Lost ${place(a)} and ${b - 1} more place${b > 2 ? 's' : ''}.` : `Lost ${place(a)}.`;
    case 'gained': return b > 1 ? `Gained ${place(a)} and ${b - 1} more place${b > 2 ? 's' : ''}.` : `Gained ${place(a)}.`;
    case 'capital': return 'Your national capital fell.';
    case 'rebuilt': return `${place(a)} was rebuilt.`;
    case 'milestone': return `Milestone: ${ch?.milestones[a]?.name ?? 'reached'}.`;
    case 'goal': return `Main goal reached: ${ch?.goal.name ?? 'done'}. Play goes on.`;
    default: return kind;
  }
}

/** The Chronicle as plain text, ready to copy or share. */
export function chronicleText(v: ScnView, nation: (n: number) => string, state: (s: number) => string, place: (n: number) => string): string {
  const ch = CHAPTERS[v.chapter], mode = GAME_MODES[v.mode];
  const head = [`Frontline USA: Chronicle`, `Chapter: ${ch?.name ?? 'Sandbox (no chapter)'}`, `Mode: ${mode?.name ?? 'Sandbox'}${v.custom ? ' (custom)' : ''}${v.tuned ? ' (tuned: does not count for milestones)' : ''}`, ''];
  const lines = v.chron.map((e) => `Day ${Math.floor(e[0] / DAY) + 1}: ${chronicleLine(e, nation, state, place, v.chapter)}`);
  return [...head, ...lines, '', `Peace streak: ${v.streak} days (best ${v.best}).`].join('\n');
}
