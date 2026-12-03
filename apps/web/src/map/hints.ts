/** Step-by-step hints for the Guided start (Phase 6.3). Each step says what to do and notices when you have done it; the whole tutorial is skippable and can be switched back on. */
import type { Snapshot } from '@frontline/sim';

export interface HintCtx { s: Snapshot; clicked: ReadonlySet<string>; homeName: string; coachName: string }
/** One step of the first-week tutorial. `intent` says what the design means by it; `expect` is what should happen on the phone, so the same card is the test script. */
export interface Hint { id: string; day: number; title: string; body: (c: HintCtx) => string; intent: string; expect: string; /** Done by itself when this returns true; steps without it wait for Next. */ done?: (c: HintCtx) => boolean }
const ownUnits = (s: Snapshot): number => { let n = 0; for (let i = 0; i < s.count; i++) if (s.owner[i] === 0) n++; return n; };
const moving = (s: Snapshot): boolean => { for (let i = 0; i < s.count; i++) if (s.owner[i] === 0 && s.state[i] === 1) return true; return false; };
const has = (c: HintCtx, ...k: string[]): boolean => k.some((x) => c.clicked.has(x));
export const WEEK_SECONDS = 7 * 86400;
export const DAY_TITLES = ['', 'Day 1: Look around', 'Day 2: Build and train', 'Day 3: Orders and groups', 'Day 4: Money', 'Day 5: Neighbours', 'Day 6: News and story', 'Day 7: Away and the quiet week'];

/** The guided first week: seven days of steps, each done by doing the thing. */
export const GUIDED_HINTS: Hint[] = [
  { id: 'look', day: 1, title: 'Welcome', body: (c) => `You hold ${c.homeName} and its towns. It is safe for a while: no neighbour can declare war yet. Drag to look around and pinch to zoom. Your goal is to be a state nobody wants to attack.`,
    intent: 'Deterrence is the smart play: you start safe and learn before anyone can threaten you.', expect: 'The map pans and pinch-zooms smoothly. A chip names your state and who holds it.' },
  { id: 'hq', day: 1, title: 'Your capital', body: () => 'Tap HQ at the right edge. It opens your capital, the walled compound that is the heart of your state. Tap Enter compound.', done: (c) => has(c, 'hq') && has(c, 'd:enter'),
    intent: 'Every important city has a compound you can step into. The capital is the strongest.', expect: 'HQ lists your capital and its compounds; Enter compound shows the tilted grid with workers and a resource bar.' },
  { id: 'time', day: 1, title: 'Time', body: () => 'The game runs in true real time, so a day takes a day. Tap 60:1 on the speed row to speed it up. It drops back to a slower speed by itself when something needs you (Auto-slow). Later you can skip whole days for the tutorial.', done: (c) => has(c, 'speed:60', 'speed:15', 'speed:240'),
    intent: 'Real time is the default and speed controls are the way through it. Auto-slow protects you from missing events.', expect: 'The clock runs faster at 60:1; Pause stops it; Auto-slow label is visible.' },
  { id: 'build', day: 2, title: 'Build', body: () => 'In the compound (or on a city card in Intel mode) tap a Barracks and Build. Builds start in a queue and take a while; level 1 takes under 30 minutes.', done: (c) => has(c, 'd:struct'),
    intent: 'Structures decide what you can train and how strong you look. Builds run in their own queue, one at a time at first.', expect: 'A chip appears under the place and the treasury drops. The queue shows time left.' },
  { id: 'train', day: 2, title: 'Train a unit', body: () => 'Train a unit (a Train button on the place card, or Hub, Build). Units come out of their own queue, up to three at once. Wait, or use 60:1, until one appears on the map.', done: (c) => ownUnits(c.s) > 0,
    intent: 'Units are what neighbours see of your strength. Training costs money and then upkeep every day.', expect: 'A unit appears at your city; the treasury drops by its price; an upkeep line shows in the budget.' },
  { id: 'move', day: 3, title: 'Move a unit', body: () => 'Tap your unit, then tap a road. A banner with a dotted path shows where it goes and when it arrives. Tap it again and choose Stop to cancel.', done: (c) => moving(c.s),
    intent: 'Orders are two taps. Marches take real time, so where you place troops is a decision.', expect: 'A dotted path with an arrival time; the unit drives along roads.' },
  { id: 'hold', day: 3, title: 'Stand orders', body: () => 'Tap your unit and open Standing order: Hold, Defend sector or Patrol. These keep working while you are away.', done: (c) => has(c, 'd:stand'),
    intent: 'Standing posture is how the world keeps running when you are not looking.', expect: 'The unit shows its posture and returns to its post after leaving it.' },
  { id: 'group', day: 3, title: 'Groups', body: () => 'Train a second infantry unit, tap one, and use Group, Link or Tidy up to bring units together into a company. Groups move and fight as one and share damage.', done: (c) => c.s.forms.length > 0 || has(c, 'd:group', 'd:formbat'),
    intent: 'Platoons combine into companies and battalions so you give one order for many units.', expect: 'A group ring and a chain-of-command row appear on the card; one move order moves them all.' },
  { id: 'economy', day: 4, title: 'Money', body: () => 'Tap Economy at the bottom. It shows your treasury, daily taxes and upkeep. Raise or lower the tax rate with the Tax rate button and watch what changes.', done: (c) => has(c, 'screen:economy') && has(c, 'd:tax', 'd:h=tax'),
    intent: 'Money only comes from taxes, structures and trading. Taxes cost you the locals\' goodwill.', expect: 'The tax rate cycles; the Net per day changes; the Why for each number opens.' },
  { id: 'market', day: 4, title: 'Market', body: () => 'In Economy open Market and buy or sell a small amount of fuel (you need a depot to hold stock). Prices move as you trade.', done: (c) => has(c, 'd:h=tradeopen', 'd:trade', 'd:h=trade'),
    intent: 'The market is a way to turn money into supply and back, at a moving price with a fee each way.', expect: 'The quote shows price and fee; the treasury and stock change after the trade.' },
  { id: 'nations', day: 5, title: 'Neighbours', body: () => 'Tap Nations at the bottom. Every neighbour has an Intent meter: how close it is to attacking you. Tap a nation, then tap each Why.', done: (c) => has(c, 'hubbtn') && has(c, 'd:h=nation'),
    intent: 'No hidden thinking: you can see why a neighbour might attack and what holds it back.', expect: 'Nations list with Intent meters; the nation page shows ladder, opinion bars and treaties.' },
  { id: 'treaty', day: 5, title: 'A treaty', body: (c) => `${c.coachName} is the neighbour watching you most. Open its page and Propose a treaty (a non-aggression pact is the easiest). Its answer comes back in the news.`, done: (c) => c.s.treaties.length > 0 || c.s.answers.length > 0,
    intent: 'Treaties are a second way to deter. The AI weighs trust, opinion and what it gains.', expect: 'The proposal shows as waiting; the answer arrives with a reason; a signed treaty shows on the nation page.' },
  { id: 'inbox', day: 6, title: 'The Inbox and News', body: () => 'Tap the bell at the top. Needs you holds the urgent things (contacts, attacks, ultimatums, proposals). Tap the News tab for everything else that happened, such as builds and training finishing.', done: (c) => has(c, 'inbox') && has(c, 'd:itab'),
    intent: 'Only urgent things alert you. Everything else lives in News so you are never nagged and never miss it.', expect: 'The Inbox lists events with where and when; the News tab lists dated lines like a finished build, newest first.' },
  { id: 'intel', day: 6, title: 'Intel and news', body: () => 'Open Intel at the bottom: contacts you can see, the deterrence ledger and the news feed of what happened around you.', done: (c) => has(c, 'screen:intel'),
    intent: 'Fog of war: you only know what your eyes, radar and spies tell you, and the feed shows how fresh it is.', expect: 'Contacts show age and confidence; the news feed lists dated entries.' },
  { id: 'story', day: 6, title: 'Your story', body: () => 'In Nations, Story shows your chapter, the milestones and the Chronicle, a timeline of your game you can copy as text. The first milestone is a quiet first week.', done: (c) => has(c, 'tab:story'),
    intent: 'A chapter gives the sandbox one optional goal. Nothing ends the game.', expect: 'Goal bar and milestones with progress; Copy as text works.' },
  { id: 'away', day: 7, title: 'Away mode', body: () => 'Open the ⋯ menu, Away mode. Choose Live or Paused, a cap of hours and whether attacks happen while you are away. Close the app any time: the world follows your standing orders and gives one summary when you return.', done: (c) => has(c, 'away'),
    intent: 'The game respects your time: the world runs on your standing orders and the summary tells you what mattered.', expect: 'The settings open; after closing and reopening, a While you were away card appears.' },
  { id: 'week', day: 7, title: 'Skip the week', body: (c) => `Now live the week: use the Skip a day button below, or Test tool, Skip ahead. A game day passes each tap. ${Math.min(7, Math.floor(c.s.seconds / 86400))} of 7 days done. Watch Intent and the Inbox as the days go by.`, done: (c) => c.s.seconds >= WEEK_SECONDS,
    intent: 'The first week is a quiet week: it proves the opening peace and shows deterrence working.', expect: 'The clock reaches day 7 without the AI declaring war; Intent meters moved; news and Inbox filled.' },
  { id: 'end', day: 7, title: 'A quiet first week', body: (c) => { const m = c.s.scn?.miles.find((x) => x[0] === 'q1'); return `${m && m[1] >= 0 ? 'Milestone reached: A quiet first week.' : 'The milestone A quiet first week is checked every hour.'} That is the basics: see, show strength, make treaties, and only fight when you must. Replay this tutorial any time from ⋯, How to play.`; },
    intent: 'The tutorial ends on the first milestone so the loop of play, reward and next goal is clear.', expect: 'Story shows A quiet first week done and the Chronicle lists it.' },
];

export type Mark = 'ok' | 'bad';
export interface HintState { i: number; off: boolean; /** Replay: show the tutorial even when the game mode does not. */ on?: boolean; /** Test marks: what was checked and what was wrong. */ marks?: Record<string, Mark> }
export const initialHints = (): HintState => ({ i: 0, off: false });
/** Move to the next step whose own check is not yet satisfied: finished steps are skipped over once, in order. */
export function advanceHints(h: HintState, c: HintCtx, steps: Hint[] = GUIDED_HINTS): HintState {
  let i = h.i;
  while (i < steps.length) { const s = steps[i] as Hint; if (s.done && s.done(c)) i++; else break; }
  return i === h.i ? h : { ...h, i };
}
/** The tutorial as a test report: one line per step with its mark, ready to paste. */
export function tutorialReport(h: HintState, steps: Hint[] = GUIDED_HINTS): string {
  const m = h.marks ?? {}; let day = 0; const out = ['Frontline USA: tutorial test report'];
  for (const s of steps) { if (s.day !== day) { day = s.day; out.push('', DAY_TITLES[day] ?? `Day ${day}`); } out.push(`${m[s.id] === 'ok' ? '[OK]     ' : m[s.id] === 'bad' ? '[PROBLEM]' : '[ ]      '} ${s.title}`); }
  const bad = steps.filter((s) => m[s.id] === 'bad').length, ok = steps.filter((s) => m[s.id] === 'ok').length;
  out.push('', `${ok} ok, ${bad} problems, ${steps.length - ok - bad} not checked`); return out.join('\n');
}
/** Pure helper for the tutorial sheet: the steps as rows. */
export const tutorialRows = (h: HintState, steps: Hint[] = GUIDED_HINTS): { id: string; day: number; title: string; state: 'done' | 'now' | 'todo'; mark?: Mark }[] =>
  steps.map((s, k) => ({ id: s.id, day: s.day, title: s.title, state: k < h.i ? 'done' : k === h.i ? 'now' : 'todo', ...(h.marks?.[s.id] ? { mark: h.marks[s.id] as Mark } : {}) }));
/** The one-tap help card used by Standard mode: short answers to the questions a new player has. */
export const HELP_TOPICS: [string, string][] = [
  ['What is the goal?', 'Keep what you hold and be a bad target. Neighbours decide whether to attack by what they can see of your forces, your allies and what they stand to gain. Open Story in the Hub for your chapter.'],
  ['How do I see my neighbours?', 'Hub, Nations lists them with an Intent meter. Tap one to see why. Units you cannot see do not show: build recon, radar and spies to learn more.'],
  ['How do I show strength?', 'Train and keep units where they can be seen, raise the alert level (Hub, Intel), hold a parade at a big city, or make treaties and alliances.'],
  ['What does time do?', 'Time is real time. Use 60:1 or 240:1 to move faster. Auto-slow drops the speed when a contact, a fight or an assault needs you.'],
  ['What if I close the app?', 'Away mode (⋯ menu) lets the world run on your standing orders for up to 12 hours. Phone alerts for a build-up need the Android app.'],
  ['Can I lose?', 'There is no game over. If your capital falls you move it to another core city. The Chronicle records everything.'],
];
