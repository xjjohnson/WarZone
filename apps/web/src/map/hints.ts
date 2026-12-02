/** Step-by-step hints for the Guided start (Phase 6.3). Each step says what to do and notices when you have done it; the whole tutorial is skippable and can be switched back on. */
import type { Snapshot } from '@frontline/sim';

export interface HintCtx { s: Snapshot; clicked: ReadonlySet<string>; homeName: string; coachName: string }
export interface Hint { id: string; title: string; body: (c: HintCtx) => string; /** Done by itself when this returns true; steps without it wait for Next. */ done?: (c: HintCtx) => boolean }
const ownUnits = (s: Snapshot): number => { let n = 0; for (let i = 0; i < s.count; i++) if (s.owner[i] === 0) n++; return n; };

export const GUIDED_HINTS: Hint[] = [
  { id: 'look', title: 'Welcome', body: (c) => `You hold ${c.homeName} and its towns. It is safe for a while: no neighbour can declare war yet. Drag to look around and pinch to zoom. Your goal is to be a state nobody wants to attack.` },
  { id: 'time', title: 'Time', body: () => 'The game runs in true real time, so waiting takes hours. Tap 60:1 below to speed it up. It drops back to a slower speed by itself when something needs you (Auto-slow, in the ⋯ menu).', done: (c) => c.clicked.has('speed:60') || c.clicked.has('speed:15') || c.clicked.has('speed:240') },
  { id: 'hq', title: 'Your capital', body: () => 'Tap HQ, then Enter compound on your capital. Build a Barracks on the grid and train some infantry. Units are what your neighbours see of your strength.', done: (c) => c.clicked.has('hq') },
  { id: 'army', title: 'Raise a force', body: () => 'Train a unit in the compound (or in Hub, Build). When it appears on the map, tap it, then tap a road to send it. A banner with a dotted path shows where it goes and when it arrives.', done: (c) => ownUnits(c.s) > 0 },
  { id: 'hub', title: 'The Hub', body: () => 'Tap Hub. Nations lists every neighbour with an Intent meter: how close it is to attacking you. Tap a nation, then tap each Why to see what drives it.', done: (c) => c.clicked.has('hubbtn') },
  { id: 'watch', title: 'Watch a neighbour', body: (c) => `${c.coachName} is watching you and may grow hostile (Tension, then Mobilizing) while you are weak. When its Intent climbs, show strength: train more units, set the alert level in Hub, Intel, or hold a parade. If it backs down, the deterrence ledger records it.`, done: (c) => c.s.deterred.length > 0 },
  { id: 'story', title: 'Your story', body: () => 'Hub, Story shows your chapter, the milestones and the Chronicle, a timeline of your game you can copy as text.', done: (c) => c.clicked.has('tab:story') },
  { id: 'end', title: 'You are set', body: () => 'That is the basics: see, show strength, make treaties, and only fight when you must. Away mode (⋯ menu) lets the world run while the app is closed. Turn hints off or on again any time in the ⋯ menu.' },
];

export interface HintState { i: number; off: boolean }
export const initialHints = (): HintState => ({ i: 0, off: false });
/** Move to the next step whose own check is not yet satisfied: finished steps are skipped over once, in order. */
export function advanceHints(h: HintState, c: HintCtx, steps: Hint[] = GUIDED_HINTS): HintState {
  let i = h.i;
  while (i < steps.length) { const s = steps[i] as Hint; if (s.done && s.done(c)) i++; else break; }
  return i === h.i ? h : { ...h, i };
}
/** The one-tap help card used by Standard mode: short answers to the questions a new player has. */
export const HELP_TOPICS: [string, string][] = [
  ['What is the goal?', 'Keep what you hold and be a bad target. Neighbours decide whether to attack by what they can see of your forces, your allies and what they stand to gain. Open Story in the Hub for your chapter.'],
  ['How do I see my neighbours?', 'Hub, Nations lists them with an Intent meter. Tap one to see why. Units you cannot see do not show: build recon, radar and spies to learn more.'],
  ['How do I show strength?', 'Train and keep units where they can be seen, raise the alert level (Hub, Intel), hold a parade at a big city, or make treaties and alliances.'],
  ['What does time do?', 'Time is real time. Use 60:1 or 240:1 to move faster. Auto-slow drops the speed when a contact, a fight or an assault needs you.'],
  ['What if I close the app?', 'Away mode (⋯ menu) lets the world run on your standing orders for up to 12 hours. Phone alerts for a build-up need the Android app.'],
  ['Can I lose?', 'There is no game over. If your capital falls you move it to another core city. The Chronicle records everything.'],
];
