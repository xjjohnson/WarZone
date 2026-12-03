import { describe, it, expect } from 'vitest';
import { NODE_KIND } from '@frontline/data';
import { adjacency, profiles, startHtml, defaultChoice, pickMode, toCfg, profileLine, RECOMMENDED_POSTAL, PEACE_STEPS } from './onboarding';
import { GAME_MODES } from '@frontline/sim';
import { GUIDED_HINTS, advanceHints, initialHints, tutorialReport, tutorialRows, type HintCtx } from './hints';
import type { Snapshot } from '@frontline/sim';

/** Four states in a row (CO TX OK NM): CO touches TX and NM, TX touches OK. */
const states = ['CO', 'TX', 'OK', 'NM'];
const nodeState = new Uint8Array([0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 3, 3]);
const nodeKind = new Uint8Array([NODE_KIND.city, NODE_KIND.pass, NODE_KIND.pass, NODE_KIND.city, NODE_KIND.port, NODE_KIND.port, NODE_KIND.base, NODE_KIND.town, NODE_KIND.airfield, NODE_KIND.town, NODE_KIND.town, NODE_KIND.town]);
const g = { header: { states, nodes: 12 } as never, nodeState, nodeKind, nodePop: Uint32Array.from([900000, 0, 0, 2000000, 0, 0, 0, 20000, 0, 30000, 5000, 5000]), nodeElev: Int16Array.from([2000, 3000, 3100, 20, 5, 5, 40, 300, 310, 1500, 1600, 1500]), edgeA: Uint32Array.from([0, 2, 5, 8]), edgeB: Uint32Array.from([1, 3, 7, 9]) } as never;

describe('onboarding', () => {
  it('finds which states touch from road edges across a state line', () => {
    const { adj } = adjacency(g);
    expect(adj[0]).toEqual([1]); expect(adj[1]).toEqual([0, 2]); expect(adj[2]).toEqual([1, 3]); expect(adj[3]).toEqual([2]);
  });
  it('profiles each state with strengths and weaknesses from its places', () => {
    const ps = profiles(g, (i) => states[i] as string);
    const tx = ps[1]; expect(tx?.ports).toBe(2); expect(tx?.strong.join(' ')).toContain('ports');
    expect(ps[0]?.passes).toBe(2);
    for (const p of ps) { expect(p.strong.length).toBeLessThanOrEqual(3); expect(profileLine(p)).toContain('Strong:'); }
    expect(ps.find((p) => p.postal === RECOMMENDED_POSTAL)).toBeDefined();
  });
  it('the first game defaults to Guided start and the story The Quiet Border; a mode pick loads its preset', () => {
    const c = defaultChoice(true); expect(c.mode).toBe(0); expect(c.chapter).toBe(0); expect(c.peaceDays).toBe(14);
    const h = pickMode(c, 2); expect(h.peaceDays).toBe(3); expect(h.aggr).toBe(1.5); expect(defaultChoice(false).mode).toBe(1);
    expect(PEACE_STEPS).toContain(30);
  });
  it('builds the scenario command from the choice', () => {
    const c = { ...pickMode(defaultChoice(true, 2), 3), state: 2 }, cfg = toCfg(c, 4, [[1], [0, 2], [1, 3], [2]], 2000);
    expect(cfg).toMatchObject({ mode: 3, chapter: 0, home: 2, states: 4, funds: 2000, peaceDays: 30, provoked: true, away: false, hints: 0 });
  });
  it('both screens render: states with the recommended button, then chapters and every mode', () => {
    const ps = profiles(g, (i) => states[i] as string), c = defaultChoice(true, 0);
    const one = startHtml(c, ps, false); expect(one).toContain('Recommended: CO'); expect(one).toContain('Random state'); expect(one).toContain('Skip setup'); expect(one).not.toContain('Continue saved game');
    expect(startHtml(c, ps, true)).toContain('Continue saved game');
    const two = startHtml({ ...c, step: 2 }, ps, false);
    for (const m of GAME_MODES) expect(two).toContain(m.name);
    expect(two).toContain('The Quiet Border'); expect(two).toContain('The Reunion'); expect(two).toContain('No chapter'); expect(two).toContain('Start game');
    expect(startHtml({ ...c, step: 1, state: -1 }, ps, false)).toContain('disabled');
  });
});

describe('hints', () => {
  const snap = (own: number, deterred = 0, extra: Record<string, unknown> = {}): Snapshot => ({ count: own, owner: new Int32Array(own), state: new Uint8Array(own), forms: [], treaties: [], answers: [], seconds: 0, scn: null, deterred: new Array(deterred).fill({}), ...extra }) as unknown as Snapshot;
  const ctx = (clicked: string[], own = 0, extra: Record<string, unknown> = {}): HintCtx => ({ s: snap(own, 0, extra), clicked: new Set(clicked), homeName: 'Colorado', coachName: 'Kansas' });
  it('every step has text, a why, a test line, and the first waits for Next', () => {
    for (const h of GUIDED_HINTS) { expect(h.body(ctx([])).length).toBeGreaterThan(20); expect(h.intent.length).toBeGreaterThan(10); expect(h.expect.length).toBeGreaterThan(10); }
    expect(advanceHints(initialHints(), ctx([])).i).toBe(0);
    const days = GUIDED_HINTS.map((h) => h.day); expect([...days].sort((a, b) => a - b)).toEqual(days); expect(days[days.length - 1]).toBe(7);
  });
  it('moves past steps you have already done, in order, and stops at the first undone one', () => {
    let st = { ...initialHints(), i: 1 };
    st = advanceHints(st, ctx(['hq', 'd:enter', 'speed:60']));
    expect(GUIDED_HINTS[st.i]?.id).toBe('build');
    st = advanceHints(st, ctx(['hq', 'd:enter', 'speed:60', 'd:struct'], 1)); expect(GUIDED_HINTS[st.i]?.id).toBe('move');
    st = advanceHints(st, ctx(['d:stand', 'd:group', 'screen:economy', 'd:tax', 'd:trade'], 1)); expect(GUIDED_HINTS[st.i]?.id).toBe('move');
  });
  it('the week step is done after seven game days and the test report counts marks', () => {
    const wk = GUIDED_HINTS.find((h) => h.id === 'week'); expect(wk?.done?.(ctx([], 0, { seconds: 6 * 86400 }))).toBe(false); expect(wk?.done?.(ctx([], 0, { seconds: 7 * 86400 }))).toBe(true);
    const rep = tutorialReport({ i: 2, off: false, marks: { look: 'ok', hq: 'bad' } });
    expect(rep).toContain('[OK]      Welcome'); expect(rep).toContain('[PROBLEM] Your capital'); expect(rep).toContain('1 ok, 1 problems');
    const rows = tutorialRows({ i: 1, off: false }); expect(rows[0]?.state).toBe('done'); expect(rows[1]?.state).toBe('now'); expect(rows[2]?.state).toBe('todo');
  });
});
