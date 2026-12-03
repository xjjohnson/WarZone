import { describe, it, expect } from 'vitest';
import { hubHtml, hubUi0, HUB_TABS, meter, contactLabel, STEP_COLOURS, type HubCtx } from './hub';
import type { Snapshot } from '@frontline/sim';

const snap = {
  tick: 6000, holders: [[0, 0], [1, 1], [2, 2]], held: [0], wars: [], funds: 1500, taxRate: 1, broke: 0, depots: [7], depotStock: [100, 200, 300, 400], market: [1, 1.3, 0.8, 1],
  capability: [1, 20, 60, 3], intent: [{ nation: 1, meter: 42, step: 2, reasons: [0, 1], ultimatum: 1, demand: 25, left: 3000 }], deterred: [{ tick: 3000, nation: 2, blocker: 0, step: 1 }],
  feed: [{ tick: 5500, kind: 0, owner: 0, node: 3, a: 0, b: 1 }, { tick: 5600, kind: 6, owner: 0, node: -1, a: 1, b: 2, x: 7, y: 8 }],
  news: [{ tick: 5000, kind: 1, a: 1, b: 0, x: 0 }], treaties: [[1, 1, 100]], proposals: [[1, 2, 1200]], answers: [], opinions: [[1, 12, 0, 8, 1, 4]], influence: [[1, 30, 0, 12]], parade: [], alert: 0, trust: [[1, 62], [2, 20]], alliances: [[1, 2, 100]],
  ledger: { tax: 30, units: 12, modules: 2, net: 16, days: Infinity, byReadiness: [0, 5, 0, 0], upkeepByReadiness: [0, 12, 0, 0] },
  research: { done: [], cur: -1, got: 0, rate: 4 }, missions: [{ kind: 0, have: 1, need: 2, reward: 30 }], industry: [{ node: 3, gar: 5, garMax: 8, integrity: 90, cmp: 1, cap: 1, levels: new Array(22).fill(0).map((_, i) => (i === 0 ? 2 : 0)), size: 0, lay: [], site: null, building: null, waiting: [], queues: [[0, [[1, 5]]]] }],
  spies: { agents: [{ id: 1, target: 1, node: 3, mode: 1, cover: 54 }], counter: [[0, 48], [1, 62]], incidents: [{ tick: 4000, owner: 0, target: 1, mode: 2 }] },
  places: [3, 1, 100, 0, 50, 50, 5, 1, 100, 0, 50, 50], count: 1, divs: [], unitDiv: [-1], policy: [], setMask: [0], id: [0], carrier: [-1], node: [3], owner: [0], kind: [1], pos: [10, 20], str: [80], forms: [],
  contacts: [{ unit: 9, x: 1000, y: 2000, t: 5900, level: 1, cat: -1, kind: -1, owner: -1 }, { unit: 10, x: 5, y: 6, t: 1000, level: 3, cat: 1, kind: 1, owner: 1 }],
} as unknown as Snapshot;
const ctx: HubCtx = { s: snap, states: ['TX', 'OK', 'NM'], placeName: (n) => 'Place ' + n, tier: () => 0, hour: 600 };

describe('hub', () => {
  it('renders every tab without throwing and keeps the why cards', () => {
    for (const [k] of HUB_TABS) { const h = hubHtml(ctx, k); expect(h.length).toBeGreaterThan(50); if (k !== 'build' && k !== 'story' && k !== 'org' && k !== 'policy') expect(h).toContain('class="why"'); }
  });
  it('lists the news newest first with filters, Show links and new marks', () => {
    const ui = hubUi0(); ui.newsMark = 5550;
    const h = hubHtml({ ...ctx, ui, nodeXY: () => [100, 200] }, 'news');
    expect(h.indexOf('Fight won')).toBeLessThan(h.indexOf('built at Place 3')); expect(h).toContain('mobilizing'); expect(h).toContain('data-h="look:100:200"'); expect(h).toContain('data-h="look:7:8"'); expect(h).toContain('<b>new</b>');
    ui.newsFilter = 3; const f = hubHtml({ ...ctx, ui }, 'news'); expect(f).toContain('Fight won'); expect(f).not.toContain('mobilizing');
  });
  it('shows intent as a labelled meter, never colour alone', () => {
    const h = hubHtml(ctx, 'nations');
    expect(h).toContain('role="meter"'); expect(h).toContain('Mobilizing'); expect(h).toContain('42/100'); expect(h).toContain('Ultimatum');
  });
  it('nation view carries opinion terms, treaty actions and the ultimatum buttons', () => {
    const h = hubHtml(ctx, 'nations', 1);
    expect(h).toContain('data-ult="1:1"'); expect(h).toContain('data-deal="r:1:2:1"'); expect(h).toContain('data-h="dealopen:1"'); expect(h).toContain('class="term"');
    const sheet = hubHtml({ ...ctx, ui: { ...hubUi0(), deal: { nation: 1, pick: 'a:25' } } }, 'nations', 1);
    expect(sheet).toContain('data-h="dealpick:p:2"'); expect(sheet).toContain('data-deal="a:1:25"'); expect(sheet).toContain('class="kpin"');
    expect(hubHtml({ ...ctx, ui: { ...hubUi0(), deal: { nation: 1, pick: '' } } }, 'nations', 1)).toMatch(/kprim"\s+ disabled/);
  });
  it('intel lists contacts newest first and labels unknown blips honestly', () => {
    const h = hubHtml(ctx, 'intel');
    expect(h.indexOf('Unknown blip')).toBeLessThan(h.indexOf('last seen')); expect(h).toContain('backed down'); expect(contactLabel(snap.contacts[0] as never)).toBe('Unknown blip');
  });
  it('market buttons need a depot', () => {
    expect(hubHtml(ctx, 'market')).toContain('data-h="tradeopen:0:0"');
    const sheet = hubHtml({ ...ctx, ui: { ...hubUi0(), trade: { res: 0, qty: 100, sell: false } } }, 'market');
    expect(sheet).toContain('data-h="trade:0:100"'); expect(sheet).toContain('class="kpin"'); expect(sheet).toContain('data-h="tradeside:1"');
    expect(hubHtml({ ...ctx, s: { ...snap, depots: [] } as Snapshot }, 'market')).toContain('need a depot');
  });
  it('meter clamps and the step colours are six distinct hues', () => {
    expect(meter(500, 100, 'x')).toContain('width:100%'); expect(new Set(STEP_COLOURS).size).toBe(6);
  });
});

describe('hub build and depot', () => {
  it('place view lists structures with build buttons, disabled when poor', () => {
    const c: HubCtx = { ...ctx, tier: () => 0 };
    const h = hubHtml(c, 'build', -1, 3);
    expect(h).toContain('data-h="struct:3:'); expect(h).toContain('data-h="card:3"');
    const poor = hubHtml({ ...c, s: { ...snap, funds: 0 } as Snapshot }, 'build', -1, 3); expect(poor).toContain('disabled');
  });
  it('depot picker shows only with several depots', () => {
    expect(hubHtml(ctx, 'market')).not.toContain('data-h="depot:');
    expect(hubHtml({ ...ctx, s: { ...snap, depots: [7, 8] } as Snapshot }, 'market')).toContain('data-h="depot:1"');
  });
});

describe('story tab (6.3)', () => {
  const scn = { mode: 0, chapter: 0, tuned: false, custom: false, peaceDays: 14, aggr: 1, provoked: false, hints: 2, coach: 1, home: 0, states: 3, start: 0, peaceLeft: 14400 * 3, streak: 4, best: 4, homes: [[0, [0]], [1, [1, 2]]], miles: [['q0', -1, 4, 3650], ['q1', -1, 4, 7], ['q2', 9000, 1, 1], ['q3', -1, 0, 1], ['q4', -1, 0, 1], ['q5', -1, 2, 30]], chron: [[0, 'start', 0, 0], [9000, 'deter', 1, 2]], prov: [] };
  it('without a scenario it says the game is a sandbox', () => { expect(hubHtml(ctx, 'story')).toContain('Sandbox'); });
  it('shows the chapter, opening peace, goal, milestones, streak and the Chronicle with copy and save', () => {
    const h = hubHtml({ ...ctx, s: { ...snap, scn } as unknown as Snapshot, states: ['Colorado', 'Texas', 'Oklahoma'] }, 'story');
    for (const t of ['The Quiet Border', 'Guided start', 'Opening peace', 'Ten years of peace', 'First deterrence', '✓', 'Peace streak: 4 days', 'Chronicle (2)', 'data-h="chron:copy"', 'data-h="chron:save"', 'Texas &amp; Oklahoma weighed an attack']) expect(h).toContain(t);
    expect(h).toContain('role="meter"');
  });
  it('shows trust per nation and the public list of alliances', () => {
    const list = hubHtml(ctx, 'nations');
    expect(list).toContain('Alliances in the world');
    expect(list).toContain('trusts you 62');
    const one = hubHtml(ctx, 'nations', 1);
    expect(one).toContain('Trust in you');
    expect(one).toContain('62');
  });
  it('an allied nation can be asked for help with a gift or persuasion when you are at war', () => {
    const sn = { ...snap, treaties: [[1, 3, 100]], wars: [2] } as unknown as Snapshot;
    const sheet = hubHtml({ ...ctx, s: sn, ui: { ...hubUi0(), deal: { nation: 1, pick: 'h:2-1-25' } } }, 'nations', 1);
    expect(sheet).toContain('Persuade it to fight');
    expect(sheet).toContain('data-deal="h:1:2-1-25"');
    expect(hubHtml({ ...ctx, ui: { ...hubUi0(), deal: { nation: 1, pick: '' } } }, 'nations', 1)).not.toContain('Persuade it to fight');
  });
  it('the ceasefire sheet offers terms and an incoming offer lists them', () => {
    const sn = { ...snap, wars: [1], places: new Int32Array([7, 0, 100, 0, 50, 50, 8, 1, 100, 0, 50, 50, 9, 1, 100, 1, 50, 50]), proposals: [[1, 4, 7200, 25, 1, 0, 1, 8]] } as unknown as Snapshot;
    const c2: HubCtx = { ...ctx, s: sn, tier: (n) => (n === 9 ? 0 : 2), ui: { ...hubUi0(), deal: { nation: 1, pick: 'p:4', terms: { pay: 10, treaty: 1, give: [7], take: [8] } } } };
    const sheet = hubHtml(c2, 'nations', 1);
    expect(sheet).toContain('Terms (optional)');
    expect(sheet).toContain('data-h="dealterm:pay:-25"');
    expect(sheet).toContain('data-deal="t:1:10:1:7:8"');
    expect(sheet).not.toContain('dealterm:take:9'); // occupied places are not offered
    const offer = hubHtml({ ...c2, ui: { ...hubUi0() } }, 'nations', 1);
    expect(offer).toContain('they pay you $25M');
    expect(offer).toContain('they ask for Place 8');
  });
  it('names nations after their starting states, and a Tuned game shows no milestones', () => {
    const h = hubHtml({ ...ctx, s: { ...snap, scn: { ...scn, tuned: true, mode: 4 } } as unknown as Snapshot, states: ['Colorado', 'Texas', 'Oklahoma'] }, 'story');
    expect(h).toContain('Tuned game'); expect(h).not.toContain('First deterrence');
  });
});

describe('hub spies and forces', () => {
  it('spies tab shows the catch chance with its formula and the plant steps', () => {
    const h = hubHtml(ctx, 'spies');
    expect(h).toContain('Agent Hale'); expect(h).toContain('Caught this hour: <b>58 %</b>'); expect(h).toContain('data-spymode="1"'); expect(h).toContain('data-h="spyout:1"'); expect(h).toContain('Counterintel');
    const u = { spyTarget: 1, spyNode: -1, spyMode: 1, forcesSub: 'roster' as const, rosterCat: 0, rosterKind: -1 };
    expect(hubHtml({ ...ctx, ui: u }, 'spies')).toContain('data-h="spynode:3"');
    const g = hubHtml({ ...ctx, ui: { ...u, spyNode: 3 } }, 'spies');
    expect(g).toContain('data-h="spygo"'); expect(g).toContain('Medium risk'); expect(g).toContain('High risk');
  });
  it('forces roster covers all 42 kinds, shows unit detail and a locked nuclear note', () => {
    const base = { spyTarget: -1, spyNode: -1, spyMode: 1, forcesSub: 'roster' as const, rosterCat: 0, rosterKind: -1 };
    let n = 0; for (let c = 0; c < 5; c++) n += (hubHtml({ ...ctx, ui: { ...base, rosterCat: c } }, 'forces').match(/data-h="rkind:/g) ?? []).length;
    expect(n).toBe(42);
    expect(hubHtml({ ...ctx, ui: { ...base, rosterCat: 3 } }, 'forces')).toContain('Strategic nuclear');
    const d = hubHtml({ ...ctx, ui: { ...base, rosterKind: 1 } }, 'forces'); expect(d).toContain('Armoured column'); expect(d).toContain('Needs <b>'); expect(d).toContain('Upkeep at Ready');
    expect(hubHtml({ ...ctx, ui: { ...base, forcesSub: 'armies' } }, 'forces')).toContain('Armoured column × 1');
  });
  it('contacts carry a battle view button', () => { expect(hubHtml(ctx, 'intel')).toContain('data-h="battle:5:6:1"'); });
});

describe('declare war', () => {
  it('the nation screen offers Declare war when at peace and the sheet explains what happens', () => {
    const h = hubHtml(ctx, 'nations', 1); expect(h).toContain('data-h="waropen:1"');
    const sheet = hubHtml({ ...ctx, ui: { ...hubUi0(), war: 1 } }, 'nations', 1); expect(sheet).toContain('data-h="wardo:1"'); expect(sheet).toContain('What happens');
  });
});

describe('organise groups', () => {
  const forms = [{ id: 1, ech: 1, ord: 1, at: 3, name: '', units: [0], subs: [], parent: -1, left: 0, mixed: false, pend: 0 }, { id: 2, ech: 1, ord: 2, at: 4, name: '', units: [1], subs: [], parent: -1, left: 0, mixed: false, pend: 0 }];
  it('shows a card per group with stat chips, and no chain of command in the Groups view', () => {
    const h = hubHtml({ ...ctx, s: { ...snap, forms } as unknown as Snapshot }, 'org');
    expect(h).toContain('data-h="orgview:units"'); expect(h).toContain('class="gcard'); expect(h).toContain('strength'); expect(h).not.toContain('Chain of command');
  });
  it('ticking two companies that stand apart offers Link and says the others walk over', () => {
    const h = hubHtml({ ...ctx, s: { ...snap, forms } as unknown as Snapshot, ui: { ...hubUi0(), linkPick: [1, 2] } }, 'org');
    expect(h).toContain('data-h="linkdo:2"'); expect(h).toContain('walk to'); expect(h).not.toContain('bring one to the other');
  });
});

describe('chain of command', () => {
  it('Organise lists corps, division, company and unit with the policy that reaches them', () => {
    const s = { ...snap, divs: [{ id: 5, arm: 0, name: 'Armour Division', custom: false, units: [0] }], unitDiv: [5], policy: [{ key: 5, v: [-1, -1, -1, 0, 3] }],
      forms: [{ id: 1, ech: 1, ord: 1, at: 3, name: '', units: [0], subs: [], parent: -1, left: 0, mixed: false, pend: 0 }] } as unknown as Snapshot;
    const h = hubHtml({ ...ctx, s, ui: { ...hubUi0(), orgView: 'divs' } }, 'org');
    expect(h).toContain('Chain of command'); expect(h).toContain('Land corps'); expect(h).toContain('Armour Division'); expect(h).toContain('Hold fire'); expect(h).toContain('supply high'); expect(h).toContain('Company 1');
  });
});
