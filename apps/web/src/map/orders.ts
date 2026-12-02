/** Standing orders on the phone (Phase 6.1): the picker card and its wording. Pure, so it can be tested without a map. */
import { MOVE, ATTACK, OCCUPY, DEFEND_I, GARRISON, HOLD_I, WITHDRAW, STAND_NAMES, STAND_TIPS, SECTORS_M, SECTOR_DEFAULT_M, PATROL_MIN, PATROL_MAX, HOLD, DEFEND, PATROL } from '@frontline/sim';

export interface Picker {
  /** The picker card is showing: map taps do not send the units while it is. */
  open: boolean;
  /** Sector radius for Defend, in metres. */
  radius: number;
  /** Patrol waypoints being picked (nodes), or null when not picking. */
  pts: number[] | null;
}
export const newPicker = (): Picker => ({ open: false, radius: SECTOR_DEFAULT_M, pts: null });

/** One line saying what the picked units are doing: "Hold at Lampasas", "Defend (25 km) at Lampasas", "Patrol, 3 waypoints", "Mixed", or "Free". */
export function summary(modes: number[], posts: number[], radius: number, name: (node: number) => string): string {
  if (!modes.length) return 'Free';
  const m = modes[0] as number;
  if (modes.some((x) => x !== m)) return 'Mixed';
  if (m === HOLD || m === DEFEND) {
    const at = new Set(posts); const where = at.size === 1 ? ` at ${name(posts[0] as number)}` : ' at their own posts';
    return m === DEFEND ? `Defend (${radius / 1000} km)${where}` : `Hold${where}`;
  }
  return m === PATROL ? 'Patrol' : (STAND_NAMES[m] ?? 'Free');
}

const km = (m: number): string => `${m / 1000} km`;
/** The picker's body text and its buttons (data-stand values: m:MODE, r:METRES, pat, patgo, patundo, patcancel). */
export function pickerCard(p: Picker, count: number, now: string): { body: string; acts: string } {
  const who = count === 1 ? 'this unit' : `these ${count} units`;
  if (p.pts) {
    const n = p.pts.length, ok = n >= PATROL_MIN;
    return {
      body: `<h3>Patrol: pick the loop</h3><span class="k">Tap ${PATROL_MIN} to ${PATROL_MAX} places or junctions on land you hold, in the order to visit them. ${who === 'this unit' ? 'It' : 'They'} drive${count === 1 ? 's' : ''} the loop for ever, pause two minutes at each point and fight what they meet. You have picked ${n}.</span>`,
      acts: `<button class="blow" data-stand="patgo"${ok ? '' : ' disabled'}>Start patrol (${n})</button> <button class="blow" data-stand="patundo"${n ? '' : ' disabled'}>Undo last</button> <button class="blow" data-stand="patcancel">Cancel</button>`,
    };
  }
  const chips = SECTORS_M.map((r) => `<button class="blow${r === p.radius ? ' on' : ''}" data-stand="r:${r}">${km(r)}</button>`).join(' ');
  return {
    body: `<h3>Standing orders</h3><table><tr><td>Now</td><td>${now}</td></tr></table><span class="k">Runs while you look away, and while the app is closed. A move or Stop replaces it. Posts stay on land you hold.</span><details class="more"><summary>What each one does (${who})</summary><span class="k">${STAND_TIPS[HOLD]}<br>${STAND_TIPS[DEFEND]}<br>${STAND_TIPS[PATROL]}</span></details>`,
    acts: `<button class="blow" data-stand="m:1">Hold here</button> <button class="blow" data-stand="m:2">Defend sector</button> <span class="k">Sector</span> ${chips} <button class="blow" data-stand="pat">Patrol…</button> <button class="blow" data-stand="m:0">Free</button>`,
  };
}

// ---------- The Order sheet (6.6): which intentions fit a target ----------
/** What a tapped target is: your own place or ground, an enemy's, a neutral place, or open ground. */
export interface Tgt { kind: 'own' | 'enemy' | 'neutral' | 'open'; place: boolean; war: boolean; ownLand: boolean }
export interface Opt { intent: number; ok: boolean; why: string }

/** The intentions to offer for a target, each with whether it can be given and, if not, the plain reason. Mirrors `intentWhy` in the sim, which has the last word. */
export function intentOptions(t: Tgt): Opt[] {
  const yes = (intent: number): Opt => ({ intent, ok: true, why: '' }), no = (intent: number, why: string): Opt => ({ intent, ok: false, why });
  if (t.kind === 'own') return t.place ? [yes(MOVE), yes(GARRISON), yes(DEFEND_I), yes(HOLD_I), yes(WITHDRAW)] : [yes(MOVE), t.ownLand ? yes(HOLD_I) : no(HOLD_I, 'Hold needs land you hold.'), t.ownLand ? yes(DEFEND_I) : no(DEFEND_I, 'Defend needs land you hold.')];
  const war = (intent: number): Opt => (t.war ? yes(intent) : no(intent, 'You are not at war with them. Declare war first.'));
  if (t.kind === 'enemy') return t.place ? [yes(MOVE), war(ATTACK), war(OCCUPY)] : [yes(MOVE), war(ATTACK)];
  if (t.kind === 'neutral') return [yes(MOVE), no(OCCUPY, 'Nobody holds it: you can buy it from the Hub, not occupy it.')];
  return [yes(MOVE)];
}

/** The ground units of a selection that can take a ground order, as one line ("3 units"). */
export const unitsLine = (n: number): string => `${n} unit${n === 1 ? '' : 's'}`;
