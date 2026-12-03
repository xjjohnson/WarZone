/** The Hub (Phase 6.2): one full-screen sheet with Nations, Intel, Money, Build and Market. Pure HTML builders over a snapshot, so they can be tested without a browser.
 * Every meter has a "why" card (a details block under it), colour is never the only signal (each meter also prints its step and number), and the palette is colour-blind safe. */
import { infoHtml } from './info';
import { newsRows, NEWS_FILTERS, type NewsRow } from './news';
import { MARKET_KEEP, DEPOT_RESTOCK_H, BUILD_QUEUE_MAX, isGround, tidyPlan, POSTURES, DOMAINS, FIELD_NAMES, POLICY_DEFAULT, ROE_NAMES, ROE_TIPS, PRIO_NAMES, PRIO_TIPS, corpsKey, domainOf, RECRUIT_COST_M, KINDS, CATS, IDENTIFIED, CLASSIFIED, TREATY_NAMES, OPINION_NAMES, REASONS, INFLUENCE_NAMES, UNION_AT, ALERT_NAMES, PARADE_COST, READINESS, READY_UPKEEP, TAX_RATES, BROKE_MORALE_FLOOR, MISSION_KINDS, BRANCHES, TECHS, STRUCTURES, hosts, maxLevel, buildCost, buildHours, FEE, MARKET_DEPTH, quote, TIER_NAMES, MODES, RISK, AGENT_COVER, catchChance, NEEDS, BUILD_HOURS, unitCost, upkeepKind, CHAPTERS, GAME_MODES, chronicleLine, type Snapshot } from '@frontline/sim';

export type HubTab = 'nations' | 'intel' | 'spies' | 'forces' | 'money' | 'build' | 'market' | 'story' | 'org' | 'policy' | 'news';
export const HUB_TABS: [HubTab, string][] = [['nations', 'Neighbours'], ['story', 'Story'], ['forces', 'Roster'], ['org', 'Organise'], ['policy', 'Policy'], ['money', 'Money'], ['build', 'Build'], ['market', 'Market'], ['intel', 'Contacts'], ['spies', 'Spies'], ['news', 'News']];
/** The four dock screens (Forces, Nations, Economy, Intel) and the sub-tabs each holds, never more than three. */
export type HubScreen = 'forces' | 'nations' | 'economy' | 'intel';
export const HUB_SCREENS: { id: HubScreen; name: string; tabs: HubTab[] }[] = [
  { id: 'forces', name: 'Forces', tabs: ['forces', 'org', 'policy'] },
  { id: 'nations', name: 'Nations', tabs: ['nations', 'story'] },
  { id: 'economy', name: 'Economy', tabs: ['money', 'build', 'market'] },
  { id: 'intel', name: 'Intel', tabs: ['intel', 'spies', 'news'] },
];
export const hubScreenOf = (t: HubTab): HubScreen => (HUB_SCREENS.find((s) => s.tabs.includes(t)) as typeof HUB_SCREENS[number]).id;
export const hubTabName = (t: HubTab): string => (HUB_TABS.find((x) => x[0] === t) as [HubTab, string])[1];
/** What the Spies and Forces tabs have open: the plant-agent steps and the roster pick. */
export interface HubUi { spyTarget: number; spyNode: number; spyMode: number; forcesSub: 'roster' | 'armies'; rosterCat: number; rosterKind: number; /** Organise: the unit picked to move. */ orgPick: number; /** Organise: groups ticked to link into a bigger one. */ linkPick: number[]; /** Extra picked units (Pick several), the last division move for Undo. */ orgMore: number[]; orgMulti: boolean; /** News: the filter chip and the tick the player last looked (-1 until the tab opens). */ newsFilter: number; newsMark: number; orgUndo: { unit: number; prev: number; tick: number } | null; /** Market: the trade sheet (resource, amount, selling) or null. */ trade: { res: number; qty: number; sell: boolean } | null; /** Nations: the deal sheet (nation, chosen deal code such as p:3, a:25, u:4, b) or null. */ deal: { nation: number; pick: string; /** Ceasefire terms being built: money (+ you pay, - you ask), treaty, places you give and ask for. */ terms?: { pay: number; treaty: number; give: number[]; take: number[] } } | null; /** Nations: the nation whose Declare war sheet is open, or -1. */ war?: number; /** Organise: which view (groups to link, units to move, divisions) and the group whose members are open. */ orgView?: 'groups' | 'units' | 'divs'; orgOpen?: number }
export const hubUi0 = (): HubUi => ({ spyTarget: -1, spyNode: -1, spyMode: 1, forcesSub: 'roster', rosterCat: 0, rosterKind: -1, orgPick: -1, orgMore: [], orgMulti: false, newsFilter: 0, newsMark: -1, orgUndo: null, linkPick: [], trade: null, deal: null, war: -1 });
export interface HubCtx { /** Names for the Organise tab. */ unitName?: (i: number) => string; formName?: (f: Snapshot['forms'][number]) => string; s: Snapshot; states: string[]; placeName: (n: number) => string; tier: (n: number) => number; /** Ticks per game hour. */ hour: number; /** Depot chosen for trading (index into the snapshot's depots). */ depot?: number; ui?: HubUi; /** Where a place is on the map (metres), for Show links in the News tab. */ nodeXY?: (n: number) => [number, number] }

export const STEP_TXT = ['Calm', 'Tension', 'Mobilizing', 'Ultimatum', 'Border incident', 'At war'];
const STEP_WHY = ['Nothing is moving against you.', 'Hostile statements. It is weighing its options.', 'It is gathering forces near you, at least 12 hours before any strike.', 'It has demanded money. Pay, refuse, or show strength.', 'Shots have been fired at the border.', 'The war is on.'];
const DRIVE_TXT = ['covets what you hold', 'sees your forces as weak', 'bears a grudge'];
const BLOCK_TXT = ['your visible forces', 'the cost of attacking your defences', 'your allies', 'the cost of breaking treaties', 'too little to gain'];
/** Colour-blind safe ramp (blue, teal, yellow, orange, vermillion, purple): each step also has its own stripe angle, so grey print or a missing hue still reads. */
export const STEP_COLOURS = ['#0072B2', '#009E73', '#B38600', '#D55E00', '#C0392B', '#6A3D9A'];

const money = (v: number): string => (v < 0 ? '-' : '') + '$' + (Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : Math.round(Math.abs(v)).toLocaleString()) + 'M';
const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const hrs = (ticks: number, hour: number): string => (ticks / hour).toFixed(1) + ' h';
const ago = (ticks: number, hour: number): string => { const m = Math.round((ticks / hour) * 60); return m < 1 ? 'just now' : m < 120 ? `${m} min ago` : `${(m / 60).toFixed(1)} h ago`; };

export function nationName(s: Snapshot, n: number, states: string[]): string {
  // a scenario game names each nation after the states it started with
  const homes = s.scn?.homes.find((h) => h[0] === n)?.[1];
  if (homes && n > 0) return homes.map((i) => states[i] ?? '?').join(' & ');
  const held = s.holders.filter((h) => h[1] === n).map((h) => states[h[0]] ?? '?');
  return (n === 1 ? 'Enemy' : 'Nation ' + n) + (held.length ? ' (' + held.slice(0, 2).join(', ') + (held.length > 2 ? ` +${held.length - 2}` : '') + ')' : '');
}

/** An accessible meter: a bar, the number and the label in text. `step` picks the colour and the stripe. */
export function meter(value: number, max: number, label: string, step = 0): string {
  const pct = Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  return `<div class="hm s${step}" role="meter" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Math.round(value)}" aria-label="${esc(label)}"><i style="width:${pct}%"></i></div>`;
}
/** Six pips for the escalation ladder, the reached ones filled. */
const ladder = (step: number): string => `<div class="lad" aria-hidden="true">${STEP_TXT.map((t, i) => `<span class="${i <= step ? 'on s' + i : ''}">${i + 1}</span>`).join('')}</div>`;
const why = (title: string, body: string): string => `<details class="why"><summary>Why? <span>${esc(title)}</span></summary><p>${body}</p></details>`;
const stat = (k: string, v: string, tone = ''): string => `<div class="stat ${tone}"><b>${v}</b><span>${k}</span></div>`;
const empty = (t: string): string => `<p class="empty">${t}</p>`;

// ---------- Nations ----------
function nationIds(s: Snapshot): number[] {
  const ids = new Set<number>();
  for (const h of s.holders) if (h[1] !== 0) ids.add(h[1] as number);
  for (const i of s.intent) ids.add(i.nation);
  for (let k = 0; k < s.capability.length; k += 4) ids.add(s.capability[k] as number);
  ids.delete(0);
  return [...ids].sort((a, b) => ((s.intent.find((x) => x.nation === b)?.meter ?? -1) - (s.intent.find((x) => x.nation === a)?.meter ?? -1)) || a - b);
}
function capLine(s: Snapshot, n: number): string {
  for (let k = 0; k + 3 < s.capability.length; k += 4) if (s.capability[k] === n) {
    const lo = s.capability[k + 1] as number, hi = s.capability[k + 2] as number, seen = s.capability[k + 3] as number;
    return seen ? `${lo === hi ? '$' + hi + 'M' : '$' + lo + ' to ' + hi + 'M'} in reach · ${seen} contact${seen > 1 ? 's' : ''}` : 'No intelligence on its forces';
  }
  return 'No intelligence on its forces';
}
export function nationsTab(c: HubCtx): string {
  const s = c.s, ids = nationIds(s), l = s.ledger;
  const hdr = `<div class="stats">${stat('Treasury', money(s.funds))}${stat('Net a day', money(l.net), l.net < 0 ? 'bad' : '')}${stat('States held', String(s.held.length))}${stat('At war', s.wars.length ? String(s.wars.length) : 'No', s.wars.length ? 'bad' : '')}</div>`;
  if (!ids.length) return hdr + empty('No other nation is in view yet. Hold a home state, then scout or put up a radar to see who borders you.');
  const cards = ids.map((n) => {
    const it = s.intent.find((x) => x.nation === n), tr = s.treaties.find((t) => t[0] === n), op = s.opinions.find((o) => o[0] === n);
    const step = it?.step ?? 0, st = s.wars.includes(n) ? 5 : step;
    const treaty = tr ? `<span class="chip">${TREATY_NAMES[tr[1] as number]}</span>` : '';
    const prop = s.proposals.some((p) => p[0] === n) ? '<span class="chip hot">Offer waiting</span>' : '';
    const ult = it?.ultimatum === 1 ? '<span class="chip hot">Ultimatum</span>' : '';
    const tv = trustOf(s, n), ally = alliesOfNation(s, n).filter((a) => a !== 0).map((a) => `<span class="chip">Ally of ${esc(nationName(s, a, c.states))}</span>`).join('');
    return `<button class="ncard" data-h="nation:${n}"><span class="nh"><b>${esc(nationName(s, n, c.states))}</b>${treaty}${ally}${prop}${ult}</span>`
      + (it ? meter(it.meter, 100, `${nationName(s, n, c.states)} intent ${it.meter} of 100, ${STEP_TXT[st]}`, st) + `<span class="nl"><b>${STEP_TXT[st]}</b> · intent ${it.meter}/100${op ? ` · thinks of you ${op[1]}` : ''}${tv !== undefined ? ` · trusts you ${tv}` : ''}</span>` : `<span class="nl">Intent unknown: no intelligence yet${tv !== undefined ? ` · trusts you ${tv}` : ''}</span>`)
      + `<span class="nl muted">${esc(capLine(s, n))}</span></button>`;
  }).join('');
  return hdr + `<div class="list">${cards}</div>` + alliancesList(c) + why('How to read these', 'Intent is how close a nation is to attacking you, 0 to 100. It climbs a ladder (tension, mobilizing, ultimatum, border incident, war) with at least 12 game hours of warning. It weighs what it can see of your forces near its border, your allies, its own personality and what it would gain. Show enough strength and it backs down; that is deterrence. With no contacts or spies you know only the public steps.');
}

/** The terms of an offered ceasefire in words: [from, kind, left, pay, treaty, nGive, nTake, ...places]. */
function termsLine(p: number[], c: HubCtx): string {
  if (p[1] === 5) return `<p class="muted">Their war is against ${esc(nationName(c.s, p[4] as number, c.states))}. If you join, you declare war on that nation; if you refuse, their trust in you drops a little.</p>`;
  if (p[1] === 6) return `<p class="muted">${p[7]} points of ${['fuel', 'ammo', 'parts', 'rations'][p[4] as number] ?? 'stock'} into your fullest depot for $${-(p[3] as number)}M, ten percent under the market.</p>`;
  if (p[1] !== 4) return '';
  const pay = p[3] as number, tr = p[4] as number, ng = p[5] as number, nt = p[6] as number, give = p.slice(7, 7 + ng), take = p.slice(7 + ng, 7 + ng + nt);
  const bits: string[] = [];
  if (pay > 0) bits.push(`they pay you $${pay}M`); else if (pay < 0) bits.push(`they ask $${-pay}M from you`);
  if (give.length) bits.push(`they hand over ${give.map((n) => esc(c.placeName(n))).join(', ')}`);
  if (take.length) bits.push(`they ask for ${take.map((n) => esc(c.placeName(n))).join(', ')}`);
  if (tr) bits.push(`then a ${(TREATY_NAMES[tr] as string).toLowerCase()}`);
  return bits.length ? `<p class="muted">Terms: ${bits.join('; ')}.</p>` : '';
}
/** Trust a computer nation has in you, 0 to 100 (undefined when the snapshot has none). */
const trustOf = (s: Snapshot, n: number): number | undefined => (s.trust ?? []).find((x) => x[0] === n)?.[1];
/** Who `n` is allied with, from the public alliance list. */
const alliesOfNation = (s: Snapshot, n: number): number[] => (s.alliances ?? []).filter((a) => a[0] === n || a[1] === n).map((a) => (a[0] === n ? a[1] : a[0]) as number);
/** Every alliance in the world: they are public, so you always see them. */
function alliancesList(c: HubCtx): string {
  const l = c.s.alliances ?? [];
  const rows = l.length ? l.map((a) => `<div class="lrow"><b>${esc(nationName(c.s, a[0] as number, c.states))} and ${esc(nationName(c.s, a[1] as number, c.states))}</b><span class="muted">Allied since day ${dayOf(a[2] as number)}</span></div>`).join('') : '<p class="muted">No alliances yet.</p>';
  return `<h4>Alliances in the world</h4><div class="list">${rows}</div>` + why('Alliances are public', 'Everyone sees who is allied with whom, you included. An alliance warns a would-be attacker that the other side may not stand alone, and it is the first thing a nation checks before it picks a fight. Asking an ally for help is done on its nation screen.');
}

/** The deal sheet: step one lists what you can offer, step two shows what it means for the pick, Cancel and Send pinned. */
function dealSheet(c: HubCtx, n: number, name: string, pick: string, at: boolean, have: number | undefined, inf: number | undefined, op: number | undefined): string {
  const s = c.s, held = have ?? 0, opts: { code: string; title: string; why: string; cost?: number }[] = [];
  if (at) opts.push({ code: 'p:4', title: 'Ask for a ceasefire', why: 'Stops the shooting for now. It accepts when it is losing or tired of the war.' });
  else {
    for (const k of [1, 2, 3]) if (k > held) opts.push({ code: 'p:' + k, title: 'Propose ' + (TREATY_NAMES[k] as string).toLowerCase(), why: ['', 'Neither side attacks the other. Cheap, and it lifts opinion a little.', 'Trade between you. Warms ties and helps the market.', 'You fight each other’s wars. It needs an older pact first and it asks a lot of trust.'][k] as string });
    for (const m of [10, 25, 50]) if (inf !== undefined) opts.push({ code: 'a:' + m, title: `Send aid $${m}M`, why: 'Raises its opinion and your influence. Aid never buys military power.', cost: m });
    const join = inf !== undefined && inf >= UNION_AT && held === 3 ? s.holders.filter((x) => x[1] === n).map((x) => x[0] as number) : [];
    if (join.length > 1) for (const st of join) opts.push({ code: 'u:' + st, title: `Unite ${c.states[st] ?? st}`, why: 'The state joins you peacefully. Only possible at high influence with an alliance.' });
    if (held === 3) for (const t of s.wars.filter((x) => x !== n)) {
      const tn = nationName(s, t, c.states);
      opts.push({ code: `h:${t}-0-0`, title: `Ask it to fight ${tn}`, why: 'It weighs how it feels about you, trust, the enemy’s strength and who started the war. It may refuse.' });
      for (const m of [25, 50]) opts.push({ code: `h:${t}-1-${m}`, title: `Ask, with a gift of $${m}M`, why: `Bribe: the money is paid only if it joins the war against ${tn}. Proud nations take gifts less kindly.`, cost: m });
      opts.push({ code: `h:${t}-2-0`, title: `Persuade it to fight ${tn}`, why: `Free. Uses your influence over it${inf !== undefined ? ` (${inf})` : ''}, trust and a shared enemy. You can ask each ally once every 6 game hours.` });
    }
    if (held) opts.push({ code: 'b', title: 'Break the treaty', why: 'Ends it at once. It remembers the broken promise and trusts you less, and others may notice.' });
  }
  const sel = opts.find((o) => o.code === pick); let poor = !!sel?.cost && sel.cost > s.funds;
  let h = `<button class="back" data-h="dealclose">‹ ${esc(name)}</button><h3>Make a deal with ${esc(name)}</h3><div class="klab">1 · What do you offer?</div>`;
  h += opts.length ? `<div class="list">${opts.map((o) => `<button class="crow${o.code === pick ? ' on' : ''}" data-h="dealpick:${o.code}" aria-pressed="${o.code === pick}"><b>${esc(o.title)}</b><span class="muted">${esc(o.why)}</span></button>`).join('')}</div>` : empty('Nothing to offer right now.');
  h += `<div class="klab">2 · What it means</div>` + (sel ? `<div class="ktiles"><div><span>It thinks of you</span><b>${op ?? '?'}</b><small>below 0 cool, 40 warm</small></div><div><span>Treaty now</span><b>${held ? esc(TREATY_NAMES[held] as string) : 'None'}</b></div><div><span>Cost</span><b>${sel.cost ? money(sel.cost) : 'Free'}</b><small>treasury ${money(s.funds)}</small></div></div>` + (sel.code === 'b' ? `<div class="knote w"><span><b>Breaking a treaty costs trust.</b> It may turn hostile. In a Peaceful game it counts as provocation.</span></div>` : '') + (poor ? `<div class="knote w"><span>Not enough money for this.</span></div>` : '') : `<p class="muted">Pick an offer above.</p>`);
  const code = sel?.code.split(':') ?? [];
  const tm = c.ui?.deal?.terms ?? { pay: 0, treaty: 0, give: [], take: [] };
  let deal = !sel ? '' : sel.code === 'b' ? `b:${n}` : `${code[0]}:${n}:${code[1]}`;
  if (sel?.code === 'p:4') {
    const mine: number[] = [], theirs: number[] = [];
    for (let k = 0; k + 5 < s.places.length; k += 6) { const nd = s.places[k] as number, ow = s.places[k + 1] as number; if (c.tier(nd) === 0 || (s.places[k + 3] as number) > 0) continue; if (ow === 0) mine.push(nd); else if (ow === n) theirs.push(nd); }
    const chip = (act: string, val: string, label: string, on: boolean): string => `<button class="chipb${on ? ' on' : ''}" data-h="dealterm:${act}:${val}" aria-pressed="${on}">${esc(label)}</button>`;
    h += `<div class="klab">Terms (optional)</div><div class="knote"><span>Add terms to sweeten the ceasefire or to ask for something. A nation that is losing or worn out accepts more. Core cities never change hands.</span></div>`
      + `<div class="klab">Money</div><div class="chiprow">${[-50, -25, -10, 0, 10, 25, 50].map((v) => chip('pay', String(v), v === 0 ? 'None' : v > 0 ? `I pay $${v}M` : `They pay $${-v}M`, tm.pay === v)).join('')}</div>`
      + `<div class="klab">Treaty afterwards</div><div class="chiprow">${[[0, 'None'], [1, 'Non-aggression pact'], [2, 'Trade pact']].map(([v, l]) => chip('treaty', String(v), l as string, tm.treaty === v)).join('')}</div>`
      + `<div class="klab">Places I hand over (up to 3)</div><div class="chiprow">${mine.length ? mine.slice(0, 24).map((nd) => chip('give', String(nd), c.placeName(nd), tm.give.includes(nd))).join('') : '<span class="muted">None you can give.</span>'}</div>`
      + `<div class="klab">Places I ask for (up to 3)</div><div class="chiprow">${theirs.length ? theirs.slice(0, 24).map((nd) => chip('take', String(nd), c.placeName(nd), tm.take.includes(nd))).join('') : '<span class="muted">None in view.</span>'}</div>`;
    deal = `t:${n}:${tm.pay}:${tm.treaty}:${tm.give.join(',')}:${tm.take.join(',')}`;
    if (tm.pay > s.funds) poor = true;
  }
  return h + `<div class="kpin"><button class="kghost" data-h="dealclose">Cancel</button><button class="kprim" ${deal ? `data-deal="${deal}"` : ''} ${!deal || poor ? 'disabled' : ''}>${sel?.code === 'b' ? 'Break it' : 'Send'}</button></div>`;
}
/** The Declare war sheet: what happens, said plainly, with Cancel and Declare pinned. */
export function warSheet(c: HubCtx, n: number, name: string): string {
  const s = c.s, tr = s.treaties.find((t) => t[0] === n)?.[1] as number | undefined, tv = trustOf(s, n);
  const allies = alliesOfNation(s, n).filter((a) => a !== 0 && !s.wars.includes(a));
  const bits: string[] = [];
  bits.push(tr ? `Your ${esc((TREATY_NAMES[tr] as string).toLowerCase())} with ${esc(name)} is broken. Every nation trusts you less, ${esc(name)} most of all.` : `You have no treaty with ${esc(name)}, so no promise is broken, but other nations trust an attacker a little less (about 5 points, more for nations that keep their word).`);
  bits.push(allies.length ? `Its allies may join the war against you: ${allies.map((a) => esc(nationName(s, a, c.states))).join(', ')}.` : 'It has no allies that would join against you (alliances are public).');
  bits.push(`Your units may then Attack and Occupy its units and places. Its units will fight back and it will plan attacks on you.`);
  bits.push(`Peace later takes a ceasefire: offer one from Make a deal. A nation that is losing or worn out accepts sooner.`);
  if (s.scn?.provoked) bits.push('In the Peaceful sandbox this counts as provoking it.');
  return `<button class="back" data-h="warclose">‹ ${esc(name)}</button><h3>Declare war on ${esc(name)}?</h3>`
    + `<div class="ktiles"><div><span>Treaty now</span><b>${tr ? esc(TREATY_NAMES[tr] as string) : 'None'}</b></div><div><span>Its trust in you</span><b>${tv ?? '?'}</b><small>of 100</small></div><div><span>Its allies</span><b>${allies.length}</b></div></div>`
    + `<div class="klab">What happens</div><div class="list">${bits.map((b) => `<div class="lrow"><span>${b}</span></div>`).join('')}</div>`
    + `<div class="knote w"><span><b>War is never required.</b> Deterrence is usually the smarter play: visible strength, allies and treaties keep neighbours from attacking you without a shot fired.</span></div>`
    + `<div class="kpin"><button class="kghost" data-h="warclose">Cancel</button><button class="kprim danger" data-h="wardo:${n}">Declare war</button></div>`;
}
export function nationView(c: HubCtx, n: number): string {
  const s = c.s, it = s.intent.find((x) => x.nation === n), tr = s.treaties.find((t) => t[0] === n), op = s.opinions.find((o) => o[0] === n), inf = s.influence.find((x) => x[0] === n);
  const at = s.wars.includes(n), step = at ? 5 : it?.step ?? 0, name = nationName(s, n, c.states);
  if (c.ui?.war === n && !at) return warSheet(c, n, name);
  if (c.ui?.deal && c.ui.deal.nation === n) return dealSheet(c, n, name, c.ui.deal.pick, at, tr?.[1] as number | undefined, inf?.[1] as number | undefined, op?.[1] as number | undefined);
  let h = `<button class="back" data-h="back">‹ Nations</button><h3>${esc(name)}</h3>`;
  if (it) {
    h += meter(it.meter, 100, `Intent ${it.meter} of 100, ${STEP_TXT[step]}`, step) + `<p class="big"><b>${STEP_TXT[step]}</b> · intent ${it.meter} / 100</p>` + ladder(step);
    const reasons = it.reasons.length ? `It ${it.reasons.map((r) => DRIVE_TXT[r]).join('; ')}.` : 'No single driver stands out.';
    h += why(STEP_TXT[step] as string, `${STEP_WHY[step]} ${reasons} ${esc(capLine(s, n))}.`);
    if (s.scn?.provoked && step === 0 && !s.scn.prov.includes(n)) h += `<p class="muted"><b>Calm: not provoked.</b> In the Peaceful sandbox a neighbour acts against you only if you attack it, break a treaty with it, take its places, send troops onto its land, are caught spying on it, or grow into a great power.</p>`;
    if (it.ultimatum === 1) h += `<div class="alert"><b>Ultimatum:</b> pay ${money(it.demand)} within ${hrs(it.left, c.hour)}.<div class="row"><button class="btn" data-ult="${n}:1">Pay ${money(it.demand)}</button><button class="btn ghost" data-ult="${n}:0">Refuse</button></div>${why('Paying or refusing', 'Paying avoids the war for now but shows weakness. Refusing keeps your pride and lets the ladder go on to a border incident unless your visible strength makes it back down.')}</div>`;
  } else h += empty('You have no intelligence on this nation. Put a radar or scouts near its border, or plant a spy.');
  // trust
  const tv = trustOf(s, n);
  if (tv !== undefined) {
    const kept = alliesOfNation(s, n).filter((a) => a !== 0);
    h += '<h4>Trust in you</h4>' + meter(tv, 100, `Trust in you ${tv} of 100`, tv >= 60 ? 1 : tv >= 30 ? 2 : 4) + `<p class="big"><b>${tv}</b> / 100 <span class="muted">${tv >= 60 ? 'trusts your word' : tv >= 30 ? 'wary' : 'does not trust you: it refuses new treaties'}</span></p>`
      + (kept.length ? `<p class="muted">Allied with ${kept.map((a) => esc(nationName(s, a, c.states))).join(', ')}.</p>` : '')
      + why('Trust', 'Trust starts at 50. Every day you keep a treaty raises it a little. Breaking a treaty, or attacking a treaty partner, drops other nations’ trust in you too, most for the nation you betrayed and for nations that keep their word. A nation that is a close friend of yours (an ally, or opinion 40 or more) barely cares. Under 30 a nation refuses new treaties; an alliance needs 60. It recovers slowly when you behave.');
  }
  // opinion
  h += '<h4>What it thinks of you</h4>';
  if (op) {
    const terms: string[] = [];
    for (let i = 2; i + 1 < op.length; i += 2) { const v = op[i + 1] as number; terms.push(`<div class="term"><span>${OPINION_NAMES[op[i] as number]}</span><i class="${v >= 0 ? 'up' : 'dn'}" style="width:${Math.min(100, Math.abs(v) * 2)}%"></i><b>${v > 0 ? '+' : ''}${v}</b></div>`); }
    h += `<p class="big"><b>${op[1]}</b> <span class="muted">(below 0 cool, above 40 warm)</span></p><div class="terms">${terms.join('')}</div>` + why('Opinion', 'Opinion adds up what it likes and dislikes about you: treaties, shared enemies, aid, long peace, and the trust you lose by broken promises or decoys caught. It decides which offers it accepts.');
  } else h += empty('Unknown without intelligence.');
  // treaty
  h += `<h4>Treaty</h4><p class="big"><b>${tr ? TREATY_NAMES[tr[1] as number] : 'None'}</b></p>`;
  for (const p of s.proposals.filter((x) => x[0] === n)) h += `<div class="alert"><b>Offer: ${TREATY_NAMES[p[1] as number]}</b>, ${hrs(p[2] as number, c.hour)} left${termsLine(p, c)}<div class="row"><button class="btn" data-deal="r:${n}:${p[1]}:1">Accept</button><button class="btn ghost" data-deal="r:${n}:${p[1]}:0">Decline</button></div></div>`;
  const ans = [...s.answers].reverse().find((a) => a[1] === n);
  if (ans) h += `<p class="muted">Last answer: ${TREATY_NAMES[ans[2] as number] ?? ''} ${ans[3] ? 'accepted' : 'refused'} (${REASONS[ans[4] as number]}).</p>`;
  h += `<div class="row"><button class="btn" data-h="dealopen:${n}">Make a deal…</button></div>`;
  // war: the way to start one, and why Attack is greyed out until then
  h += '<h4>War</h4>' + (at
    ? `<p class="big"><b>At war</b></p><p class="muted">Your units can Attack and Occupy its units and places. To stop, offer a ceasefire from Make a deal.</p>`
    : `<p class="muted">You are at peace with ${esc(name)}, so your units cannot Attack or Occupy its units or places. That is the only thing that blocks an attack: declare war first.</p><div class="row"><button class="btn ghost danger" data-h="waropen:${n}">Declare war…</button></div>`);
  // influence
  if (inf) {
    const terms = []; for (let i = 2; i + 1 < inf.length; i += 2) terms.push(`${INFLUENCE_NAMES[inf[i] as number]} +${inf[i + 1]}`);
    h += `<h4>Your influence</h4>` + meter(inf[1] as number, 100, `Your influence ${inf[1]} of 100`, 1) + `<p class="big"><b>${inf[1]}</b> / 100${terms.length ? ' · ' + terms.join(', ') : ''}</p>`;
    h += why('Influence', `Aid, treaties, a shared enemy and long friendship raise it. At ${UNION_AT} with an alliance, a state of theirs may join you peacefully. Aid never buys military power.`);
  }
  return h;
}

// ---------- Intel ----------
const LEVEL_TXT = ['', 'Detected', 'Classified', 'Identified'];
export function contactLabel(k: Snapshot['contacts'][number]): string {
  if (k.level >= IDENTIFIED && k.kind >= 0) return KINDS[k.kind]?.name ?? 'Unit';
  if (k.level >= CLASSIFIED && k.cat >= 0) return `Unknown ${CATS[k.cat]} unit`;
  return 'Unknown blip';
}
export function intelTab(c: HubCtx): string {
  const s = c.s;
  const cs = [...s.contacts].sort((a, b) => b.t - a.t);
  const rows = cs.slice(0, 40).map((k) => {
    const age = s.tick - k.t, stale = age > c.hour / 6;
    return `<div class="crowx"><button class="crow${stale ? ' stale' : ''}" data-h="look:${Math.round(k.x)}:${Math.round(k.y)}"><b>${esc(contactLabel(k))}</b><span>${LEVEL_TXT[k.level]}${k.owner >= 0 ? ' · ' + esc(nationName(s, k.owner, c.states)) : ''}</span><span class="muted">${stale ? 'last seen ' : 'seen '}${ago(age, c.hour)}</span></button><button class="btn ghost sm" data-h="battle:${Math.round(k.x)}:${Math.round(k.y)}:${k.level >= IDENTIFIED ? k.kind : -1}" aria-label="Open the battle view at this contact">Battle view</button></div>`;
  }).join('');
  let h = `<h4>Contacts (${cs.length})</h4>` + (rows ? `<div class="list">${rows}</div>${cs.length > 40 ? `<p class="muted">Showing the newest 40.</p>` : ''}` + why('Contacts', 'Enemy units your sensors have picked up. Detected means a blip, Classified a category, Identified the exact kind and owner. An older sighting is where it was last seen, not where it is now.') : empty('No enemy contacts. Units, radars and the locals of states you hold feed this list.'));
  const led = s.deterred.slice(-12).reverse();
  h += `<h4>Deterrence ledger (${s.deterred.length})</h4>` + (led.length ? `<div class="list">${led.map((l) => `<div class="lrow"><b>${esc(nationName(s, l.nation, c.states))} backed down</b><span>${ago(s.tick - l.tick, c.hour)} · held off by ${BLOCK_TXT[l.blocker]}${l.step >= 2 ? ' (it had mobilized)' : ''}</span></div>`).join('')}</div>` : empty('Nothing yet. Each time a nation weighs an attack on you and calls it off, it is written here with the reason.'))
    + why('Ledger', 'These are the attacks you prevented without fighting. The reason shows what worked: visible forces, strong defences, allies, treaties, or simply too little to gain.');
  const news = s.news.slice(-6).reverse();
  if (news.length) h += '<h4>News</h4>' + `<div class="list">${news.map((n) => `<div class="lrow"><span>${ago(s.tick - n.tick, c.hour)}</span><b>${esc(newsText(n, s, c.states))}</b></div>`).join('')}</div>`;
  // posture
  h += `<h4>Posture</h4><div class="row">${ALERT_NAMES.map((nm, i) => `<button class="btn${s.alert === i ? ' on' : ' ghost'}" data-posture="alert:${i}" aria-pressed="${s.alert === i}">${nm}</button>`).join('')}</div>`
    + `<p class="muted">Alert sets every unit's readiness and costs upkeep. ${s.parade.length ? `Parade under way, ${hrs(s.parade[1] as number, c.hour)} left.` : `A parade (${money(PARADE_COST)}) makes you look up to 30 % stronger to anyone who can see the city, for four hours.`}</p>`;
  return h;
}
export function newsText(n: { kind: number; a: number; b: number; x: number }, s: Snapshot, states: string[]): string {
  const a = nationName(s, n.a, states), b = n.b === 0 ? 'you' : nationName(s, n.b, states);
  return [`${a}: hostile statements about ${b}`, `${a} is mobilizing against ${b}`, `${a} demands $${n.x}M from ${b}`, `Border incident: ${a} against ${b}`, `${a} and ${b} are at war`, `${a} stood down`, `${b} paid $${n.x}M to ${a}`, `${b} refused ${a}`, `${a} and ${b}: ${TREATY_NAMES[n.x] ?? 'treaty'} signed`, `${a} and ${b} agreed a ceasefire`, `${a} broke its treaty with ${b}`, `${a}: a state joined ${b} peacefully`, `${a} caught ${b} using decoys`, `${a} joined the war against ${b}`, `${a} attacked ${b} without warning`][n.kind] ?? '';
}

// ---------- News: routine events in order (the Inbox bell is only for what needs you) ----------
export function newsRowsOf(c: HubCtx): NewsRow[] {
  const nm = (n: number): string => nationName(c.s, n, c.states);
  return newsRows(c.s.feed, c.s.news.map((n) => ({ tick: n.tick, text: newsText(n, c.s, c.states) })), c.placeName, nm, c.ui?.newsFilter ?? 0);
}
export function newsTab(c: HubCtx): string {
  const u = c.ui ?? hubUi0(), s = c.s, rows = newsRowsOf(c);
  const chips = `<div class="kchips">${NEWS_FILTERS.map((f, k) => `<button class="kchip${k === u.newsFilter ? ' on' : ''}" data-h="nfilter:${k}">${f.name}</button>`).join('')}</div>`;
  const list = rows.slice(0, 60).map((r) => {
    const xy = r.node >= 0 ? c.nodeXY?.(r.node) : r.x !== undefined && r.y !== undefined ? ([r.x, r.y] as [number, number]) : undefined;
    const fresh = u.newsMark >= 0 && r.tick > u.newsMark;
    return `<div class="lrow"><span>${ago(s.tick - r.tick, c.hour)}${fresh ? ' · <b>new</b>' : ''}</span><b>${esc(r.text)}</b>${xy ? `<button class="btn ghost sm" data-h="look:${Math.round(xy[0])}:${Math.round(xy[1])}">Show</button>` : ''}</div>`;
  }).join('');
  return `<h4>News</h4>${chips}` + (list ? `<div class="list">${list}</div>${rows.length > 60 ? '<p class="muted">Showing the newest 60.</p>' : ''}` : empty('Nothing yet. Structures finished, units trained, research, missions, places gained or lost, fights and world news are written here as they happen, also while the app is closed.'))
    + why('News', 'The Inbox bell is only for things that need you. Everything routine goes here, in order, so you can catch up when you like. While you are away your standing orders keep running and what they got done is listed here too.');
}

// ---------- Money ----------
export function moneyTab(c: HubCtx): string {
  const s = c.s, l = s.ledger, r = s.research, cur = r.cur >= 0 ? TECHS[r.cur] : undefined;
  let h = `<div class="stats hero">${stat('Treasury', money(s.funds))}${stat('Net a day', money(l.net), l.net < 0 ? 'bad' : 'good')}${stat('Lasts', l.net < 0 && Number.isFinite(l.days) ? l.days.toFixed(1) + ' d' : 'Steady')}</div>`;
  if (s.broke > 0) h += `<div class="alert"><b>Bills unpaid for ${s.broke} h.</b> Alert and Combat are cancelled and morale falls toward ${BROKE_MORALE_FLOOR} % until the treasury can pay.</div>`;
  const out = l.units + l.modules, max = Math.max(l.tax, out, 1);
  h += `<h4>Each game day</h4><div class="bars"><div><span>Taxes</span>${meter(l.tax, max, 'Taxes ' + money(l.tax), 1)}<b>${money(l.tax)}</b></div><div><span>Upkeep</span>${meter(out, max, 'Upkeep ' + money(-out), 4)}<b>${money(-out)}</b></div></div>`;
  h += `<div class="terms">${READINESS.map((nm, i) => ((l.byReadiness[i] ?? 0) ? `<div class="term"><span>${nm} units (${l.byReadiness[i]})</span><b>${money(-(l.upkeepByReadiness[i] ?? 0))}</b></div>` : '')).join('')}${l.modules ? `<div class="term"><span>Equipment</span><b>${money(-l.modules)}</b></div>` : ''}</div>`;
  h += why('The budget', `Taxes come from places you hold, about $0.02M a day per thousand people, less where they are damaged or dislike you. Units pay upkeep by readiness: Reserve ${READY_UPKEEP[0]}, Ready ${READY_UPKEEP[1]}, Alert ${READY_UPKEEP[2]}, Combat ${READY_UPKEEP[3]} times base cost.`);
  const k = (TAX_RATES as readonly number[]).indexOf(s.taxRate), ix = k < 0 ? 2 : k;
  h += `<h4>Tax rate</h4><div class="step"><button class="btn ghost" data-h="tax:${ix - 1}" ${ix <= 0 ? 'disabled' : ''} aria-label="Lower tax rate">−</button><b>${Math.round(s.taxRate * 100)} %</b><button class="btn ghost" data-h="tax:${ix + 1}" ${ix >= TAX_RATES.length - 1 ? 'disabled' : ''} aria-label="Raise tax rate">+</button></div>` + why('Tax rate', 'A higher rate brings in more money and wears down what the locals think of you; a lower rate does the opposite. Low reputation means fuzzier intel and unrest.');
  // research
  h += `<h4>Research</h4>`;
  if (cur) h += meter(r.got, cur.cost, `${cur.name} ${Math.round(r.got)} of ${cur.cost}`, 1) + `<p class="big"><b>${esc(cur.name)}</b> · ${Math.round(r.got)} / ${cur.cost}${r.rate > 0 ? `, about ${Math.ceil((cur.cost - r.got) / r.rate)} h` : ''}</p><p class="muted">${esc(cur.why)}</p>`;
  else h += `<p class="muted">No project. ${r.rate.toFixed(1)} points an hour. Pick one:</p><div class="rcards">${TECHS.map((t, i) => {
    if (r.done.includes(i)) return '';
    const lock = t.req !== undefined && !r.done.includes(t.req), eta = r.rate > 0 ? Math.ceil(t.cost / r.rate) + ' h' : 'no income';
    return `<div class="rcard${lock ? ' lock' : ''}"><div class="rh"><b>${esc(t.name)}</b><span class="chip">${BRANCHES[t.branch]}</span></div><p>${esc(t.why)}</p><div class="rf"><span>${t.cost} points · about ${eta}${lock ? ' · needs ' + esc((TECHS[t.req as number] as { name: string }).name) : ''}</span><button data-h="research:${i}" ${lock ? 'disabled' : ''}>${lock ? 'Locked' : 'Start'}</button></div></div>`;
  }).join('')}</div>`;
  if (r.done.length) h += `<p class="muted">Done: ${r.done.map((i) => esc((TECHS[i] as { name: string }).name)).join(', ')}.</p>`;
  // missions
  h += `<h4>Missions</h4>` + (s.missions.length ? `<div class="list">${s.missions.map((m, i) => `<div class="lrow"><b>${esc(MISSION_KINDS[m.kind]?.name ?? 'Mission')}</b>${meter(m.have, m.need, `${m.have} of ${m.need}`, 1)}<span>${m.have} / ${m.need} · pays ${money(m.reward)}</span><button class="btn ghost sm" data-h="skip:${i}">Skip</button></div>`).join('')}</div>` + why('Missions', 'Rewards are only money, never power. Skip one you do not want; the next comes after a pause.') : empty('None right now: a new one is offered within the hour.'));
  return h;
}

// ---------- Build ----------
export function placeView(c: HubCtx, node: number): string {
  const s = c.s, p = s.industry.find((x) => x.node === node);
  if (!p) return `<button class="back" data-h="back">‹ Build</button>` + empty('You no longer hold this place.');
  const tier = c.tier(node), rows = hosts(tier).map((k) => {
    const st = STRUCTURES[k]; if (!st || st.soon) return '';
    const lv = p.levels[k] ?? 0, max = maxLevel(tier, k), pl = lv + (p.building?.[0] === k ? 1 : 0) + p.waiting.filter((j) => j[0] === k).length, cost = buildCost(k, pl + 1), full = pl >= max, poor = cost > s.funds, busy = (p.building ? 1 : 0) + p.waiting.length >= BUILD_QUEUE_MAX;
    const off = full || poor || busy, note = full ? 'At its top level here' : busy ? 'The build queue is full' : poor ? `Needs ${money(cost)}` : `${money(cost)} · ${buildHours(k, pl + 1).toFixed(1)} h`;
    return `<div class="lrow"><b>${esc(st.name)} · level ${lv}/${max}</b><span>${esc(st.why)}</span><div class="row"><button class="btn sm" data-h="struct:${node}:${k}" ${off ? 'disabled' : ''}>${pl ? 'Upgrade' : 'Build'}</button><span class="muted">${note}</span></div></div>`;
  }).join('');
  return `<button class="back" data-h="back">‹ Build</button><h3>${esc(c.placeName(node))}</h3><p class="muted">Garrison ${Math.round(p.gar)}/${Math.round(p.garMax)} · integrity ${Math.round(p.integrity)} % · treasury ${money(s.funds)}</p>`
    + (p.building ? `<div class="alert">Building ${esc(STRUCTURES[p.building[0]]?.name ?? 'structure')}, about ${Math.max(1, Math.ceil(p.building[1]))} h left${p.waiting.length ? `; ${p.waiting.length} more waiting in the queue` : ''}.</div>` : '')
    + `<div class="list">${rows || empty('Nothing can be built here.')}</div><div class="row"><button class="btn ghost" data-h="card:${node}">Train units / map card</button></div>`
    + why('Building', 'A place builds one structure at a time from a queue of up to 5 jobs (a bigger command post runs up to 3 at once); units train on separate lines at the same time, 3 at once per line and more with a bigger command post. Cancel a job before it starts and you get all its money back, after that half. The first level is cheap and quick, and cost and time rise with each level after it, work pauses under siege or when the treasury is empty, and units need a structure of the right level before you can train them.');
}
export function buildTab(c: HubCtx): string {
  const s = c.s;
  if (!s.industry.length) return empty('You hold no places yet.');
  const rows = [...s.industry].sort((a, b) => b.cap - a.cap || a.node - b.node).map((p) => {
    const lv = p.levels.map((v, i) => (v > 0 ? `${STRUCTURES[i]?.name} ${v}` : '')).filter(Boolean).join(', ') || 'No structures yet';
    const q = p.queues.reduce((a, [, list]) => a + list.length, 0);
    const bld = p.building ? `Building ${STRUCTURES[p.building[0]]?.name ?? 'structure'}, ${Math.max(1, Math.ceil(p.building[1]))} h left` : '';
    const sc = p.integrity < 60 ? ' <span class="chip hot">Damaged</span>' : '';
    return `<button class="crow" data-h="placev:${p.node}"><b>${esc(c.placeName(p.node))}${p.cap ? ' ★' : ''}${sc}</b><span class="muted">${TIER_NAMES[c.tier(p.node)] ?? 'Place'} · garrison ${Math.round(p.gar)}/${Math.round(p.garMax)} · integrity ${Math.round(p.integrity)} %</span><span>${esc(lv)}</span>${bld || q ? `<span class="hot">${[bld, q ? q + ' unit' + (q > 1 ? 's' : '') + ' in training' : ''].filter(Boolean).join(' · ')}</span>` : ''}</button>`;
  }).join('');
  return `<h4>Your places (${s.industry.length})</h4><div class="list">${rows}</div>` + why('Production', 'Tap a place to open its card on the map and build structures or train units there. Work pauses under siege or when the treasury is empty. Units need a structure of the right level.');
}

// ---------- Market ----------
const STOCKS = ['Fuel', 'Ammo', 'Parts', 'Rations'];
export function marketTab(c: HubCtx): string {
  const s = c.s, di = Math.min(c.depot ?? 0, s.depots.length - 1), d = s.depots[di], t = c.ui?.trade ?? null;
  if (d !== undefined && t) return tradeSheet(c, di, d, t);
  const rows = STOCKS.map((nm, q) => {
    const idx = s.market[q] ?? 1, tone = idx > 1.05 ? 'dear' : idx < 0.95 ? 'cheap' : '', have = s.depotStock.length >= (di + 1) * 4 ? Math.round(s.depotStock[di * 4 + q] as number) : 0;
    return `<div class="mrow"><div class="mh"><b>${nm}</b><span class="${tone}">${idx.toFixed(2)}x ${idx > 1.05 ? '▲ dear' : idx < 0.95 ? '▼ cheap' : '● normal'}</span></div>${meter(idx, 3, `${nm} price ${idx.toFixed(2)} times normal`, idx > 1.05 ? 3 : idx < 0.95 ? 1 : 0)}<span class="muted">In stock ${have.toLocaleString()} · ${money(quote(idx, q, 100))} for 100${have > MARKET_KEEP ? ` · <b>you can sell ${(have - MARKET_KEEP).toLocaleString()}</b> for about ${money(-quote(idx, q, -(have - MARKET_KEEP)))} (keeping ${MARKET_KEEP.toLocaleString()} for your units)` : ''}</span>${d !== undefined ? `<div class="eq2"><button class="btn sm" data-h="tradeopen:${q}:0">Buy</button><button class="btn ghost sm" data-h="tradeopen:${q}:1" ${have <= 0 ? 'disabled' : ''}>Sell</button></div>` : ''}</div>`;
  }).join('');
  return (d === undefined ? empty('You need a depot to trade: stock moves in and out of one. Build a field depot with an engineer, or a depot structure in a city.') : `<p class="muted">Trading at ${esc(c.placeName(d))}. Treasury ${money(s.funds)}. Each of your depots turns out about ${DEPOT_RESTOCK_H} points of every stock an hour (from the land around it), so what piles up beyond your units’ needs is yours to sell at a profit.</p>` + (s.depots.length > 1 ? `<div class="row">${s.depots.map((n, i) => `<button class="btn sm${i === di ? ' on' : ' ghost'}" data-h="depot:${i}" aria-pressed="${i === di}">${esc(c.placeName(n))}</button>`).join('')}</div>` : '')) + `<div class="list">${rows}</div>` + why('Prices', `Prices start at 1.00x and move about 1 in e for every ${MARKET_DEPTH} points you trade, then drift back to normal over time. A ${Math.round(FEE * 100)} % fee applies to every trade. Demand pushes prices up and down over a couple of weeks, and the other nations buy and sell too, so a price can move without you. Buy when cheap, sell when dear. Buying and selling the same goods straight back always loses a little to the fee.`);
}
/** The trade sheet: Buy or Sell, an amount stepper, the quoted total and what is left after, with Cancel and Confirm pinned. */
function tradeSheet(c: HubCtx, di: number, d: number, t: { res: number; qty: number; sell: boolean }): string {
  const s = c.s, nm = STOCKS[t.res] as string, idx = s.market[t.res] ?? 1, have = Math.round(s.depotStock[di * 4 + t.res] ?? 0);
  const cap = t.sell ? have : 5000 - have, qty = Math.max(0, Math.min(t.qty, cap)), signed = t.sell ? -qty : qty, total = Math.abs(quote(idx, t.res, signed));
  const bad = qty <= 0 ? (t.sell ? 'Nothing here to sell.' : 'The depot is full.') : !t.sell && total > s.funds ? `Not enough money: needs ${money(total)}.` : '';
  const after = t.sell ? s.funds + total : s.funds - total;
  const chips = [100, 250, 500].map((v) => `<button class="kchip${qty === v ? ' on' : ''}" data-h="tradeqty:${v}" ${v > cap ? 'disabled' : ''}>${v}</button>`).join('') + `<button class="kchip${qty === cap && ![100, 250, 500].includes(qty) ? ' on' : ''}" data-h="tradeqty:${cap}" ${cap <= 0 ? 'disabled' : ''}>Max</button>`;
  return `<button class="back" data-h="tradeclose">‹ Market</button><h3>${esc(nm)} at ${esc(c.placeName(d))}</h3>`
    + `<div class="kseg" role="tablist"><button class="${t.sell ? '' : 'on'}" data-h="tradeside:0" aria-pressed="${!t.sell}">Buy</button><button class="${t.sell ? 'on' : ''}" data-h="tradeside:1" aria-pressed="${t.sell}">Sell</button></div>`
    + `<div class="step"><button class="btn ghost" data-h="tradeqty:${Math.max(0, qty - 50)}" ${qty <= 0 ? 'disabled' : ''} aria-label="Fifty fewer">−</button><b>${qty.toLocaleString()}</b><button class="btn ghost" data-h="tradeqty:${Math.min(cap, qty + 50)}" ${qty >= cap ? 'disabled' : ''} aria-label="Fifty more">+</button></div><div class="kchips">${chips}</div>`
    + `<div class="ktiles"><div><span>Price each</span><b>${qty > 0 ? '$' + ((total / qty) * 1000).toFixed(0) + 'k' : '—'}</b><small>${idx.toFixed(2)}x normal</small></div><div><span>${t.sell ? 'You get' : 'You pay'}</span><b>${money(total)}</b><small>fee ${Math.round(FEE * 100)} %</small></div><div><span>Treasury after</span><b>${money(after)}</b><small>now ${money(s.funds)}</small></div></div>`
    + `<p class="muted">Stock here ${have.toLocaleString()} → ${(have + signed).toLocaleString()}. Your own sale lowers the price and a purchase raises it.</p>` + (bad ? `<div class="knote w"><span>${esc(bad)}</span></div>` : '')
    + `<div class="kpin"><button class="kghost" data-h="tradeclose">Cancel</button><button class="kprim" data-h="trade:${t.res}:${signed}" ${bad ? 'disabled' : ''}>${t.sell ? 'Sell' : 'Buy'} ${qty.toLocaleString()} for ${money(total)}</button></div>`;
}

// ---------- Spies ----------
const MODE_NAME = ['Observe', 'Penetrate', 'Sabotage', 'Subvert', 'Steal tech'];
const MODE_WHY = ['Shows every unit near the place at Identified level.', 'Treaties, budget, readiness and intent hints.', 'Damages the place: 2 integrity an hour.', 'Builds influence and unrest (arrives in a later update).', 'Takes research progress (arrives in a later update).'];
const RISK_TXT = (m: number): string => { const r = RISK[MODES[m] as (typeof MODES)[number]]; return r <= 0.5 ? 'Low risk' : r <= 1 ? 'Medium risk' : 'High risk'; };
const AGENT_NAMES = ['Hale', 'Moss', 'Voss', 'Reyes', 'Kade', 'Okafor', 'Lind', 'Marsh', 'Tran', 'Quill', 'Ibarra', 'Stone'];
export const agentName = (id: number): string => 'Agent ' + (AGENT_NAMES[(id - 1) % AGENT_NAMES.length] as string) + (id > AGENT_NAMES.length ? ' ' + Math.ceil(id / AGENT_NAMES.length) : '');
const counterOf = (s: Snapshot, n: number): number => s.spies.counter.find((c) => c[0] === n)?.[1] ?? 0;
const pct = (m: number, cover: number, ci: number): number => Math.round(catchChance(ci, cover, MODES[m] as (typeof MODES)[number]) * 100);
const coverStep = (c: number): number => (c >= 70 ? 1 : c >= 45 ? 3 : 4);
export function spiesTab(c: HubCtx): string {
  const s = c.s, u = c.ui ?? hubUi0(), sp = s.spies;
  let h = `<div class="stats">${stat('Agents', String(sp.agents.length))}${stat('Home counterintel', String(counterOf(s, 0)))}${stat('Caught', String(sp.incidents.filter((i) => i.owner === 0).length), sp.incidents.some((i) => i.owner === 0) ? 'bad' : '')}</div>`;
  if (u.spyTarget >= 0) return h + plantFlow(c, u);
  h += `<h4>Your agents (${sp.agents.length})</h4>`;
  h += sp.agents.length ? `<div class="list">${sp.agents.map((a) => {
    const ci = counterOf(s, a.target), p = pct(a.mode, a.cover, ci);
    return `<div class="lrow"><span class="nh"><b>${esc(agentName(a.id))}</b><span class="chip">${MODE_NAME[a.mode]}</span></span><span class="muted">${esc(nationName(s, a.target, c.states))} · ${esc(c.placeName(a.node))}</span>`
      + `<span>Cover ${a.cover}</span>${meter(a.cover, 100, `Cover ${a.cover} of 100`, coverStep(a.cover))}<span>Caught this hour: <b>${p} %</b></span>`
      + `<div class="row"><select data-spymode="${a.id}" aria-label="Change mode for ${esc(agentName(a.id))}">${MODE_NAME.map((nm, i) => `<option value="${i}"${i === a.mode ? ' selected' : ''}>${nm}</option>`).join('')}</select><button class="btn${p >= 30 ? '' : ' ghost'}" data-h="spyout:${a.id}">Pull out</button></div>`
      + why('Catch chance', `0.5 + (their Counterintel ${ci} − your Cover ${a.cover}) / 100, times ${RISK[MODES[a.mode] as (typeof MODES)[number]]} for ${MODE_NAME[a.mode]} = ${p} % each game hour. Pull out before it gets high: a caught agent is lost.`) + '</div>';
  }).join('')}</div>` : empty('No agents. Plant one to see inside a rival’s city, or learn what it intends.');
  h += `<div class="row"><button class="btn" data-h="spyplant">Plant an agent</button></div>`;
  h += `<h4>Counter-intelligence</h4><div class="lrow"><span>Your counterintel at home: <b>${counterOf(s, 0)}</b></span>${meter(counterOf(s, 0), 100, `Home counterintel ${counterOf(s, 0)} of 100`, 0)}<span class="muted">It sets how likely foreign agents are to be caught in your places.</span></div>` + why('Counterintel', 'Counter-spy offices and units raise it. The higher it is against an agent’s Cover, the more likely that agent is caught each hour. Your own agents are judged the same way against the nation they work in.');
  const inc = sp.incidents.slice(-8).reverse();
  h += `<h4>Incidents (${sp.incidents.length})</h4>` + (inc.length ? `<div class="list">${inc.map((i) => `<div class="lrow"><b>${i.owner === 0 ? 'You lost an agent in ' + esc(nationName(s, i.target, c.states)) : esc(nationName(s, i.owner, c.states)) + ' agent caught on your land'}</b><span>${ago(s.tick - i.tick, c.hour)} · ${MODE_NAME[i.mode]}</span></div>`).join('')}</div>` : empty('None. When an agent is caught it is written here.'))
    + why('Incidents', 'A caught agent is lost. If your agent is traced to you, the nation that caught it thinks less of you and may get a reason for war.');
  return h;
}
function plantFlow(c: HubCtx, u: HubUi): string {
  const s = c.s, ci = counterOf(s, u.spyTarget);
  let h = `<button class="back" data-h="spycancel">‹ Agents</button><h3>Plant an agent in ${esc(nationName(s, u.spyTarget, c.states))}</h3>`;
  if (u.spyNode < 0) {
    const nodes: number[] = []; for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k + 1] === u.spyTarget) nodes.push(s.places[k] as number);
    nodes.sort((a, b) => c.tier(a) - c.tier(b) || a - b);
    return h + '<p class="muted">Pick a place for the agent.</p>' + (nodes.length ? `<div class="list">${nodes.slice(0, 40).map((n) => `<button class="crow" data-h="spynode:${n}"><b>${esc(c.placeName(n))}</b><span class="muted">${TIER_NAMES[c.tier(n)] ?? 'Place'}</span></button>`).join('')}</div>` : empty('You can see none of its places yet. Scout its land or buy local intel first.'));
  }
  h += `<p class="muted">${esc(c.placeName(u.spyNode))}. Pick what the agent does. Higher risk means a higher chance to be caught each hour.</p><div class="list">${MODE_NAME.map((nm, i) => `<button class="crow${u.spyMode === i ? ' on' : ''}" data-h="spymodepick:${i}" aria-pressed="${u.spyMode === i}"><span class="nh"><b>${nm}</b><span class="chip">${RISK_TXT(i)}</span></span><span class="muted">${MODE_WHY[i]}</span></button>`).join('')}</div>`;
  const p = pct(u.spyMode, AGENT_COVER, ci);
  h += `<div class="lrow"><span>Catch chance per hour: <b>${p} %</b></span><span class="muted">0.5 + (Counterintel ${ci} − Cover ${AGENT_COVER}) / 100, scaled by risk. If caught and traced to you, it is a diplomatic incident.</span></div><div class="kpin"><button class="kghost" data-h="spycancel">Cancel</button><button class="kprim" data-h="spygo"${s.funds < RECRUIT_COST_M ? ' disabled' : ''}>Assign ($${RECRUIT_COST_M}M)</button></div>`;
  return h;
}
const nationPick = (c: HubCtx): string => {
  const ids = new Set<number>(); for (const hd of c.s.holders) if (hd[1] !== 0) ids.add(hd[1] as number);
  return [...ids].sort((a, b) => a - b).map((n) => `<button class="btn ghost sm" data-h="spytarget:${n}">${esc(nationName(c.s, n, c.states))}</button>`).join('');
};

// ---------- Forces ----------
export const ROSTER: { name: string; kinds: number[] }[] = [
  { name: 'Ground', kinds: [1, 2, 3, 17, 22, 23, 24, 25, 26, 27, 33, 34, 35, 36] }, { name: 'Air', kinds: [6, 7, 8, 15, 16, 28, 29, 30, 31, 32] }, { name: 'Sea', kinds: [10, 11, 12, 37, 38, 39] },
  { name: 'Missile', kinds: [13, 40, 41] }, { name: 'Support', kinds: [0, 4, 5, 9, 14, 18, 19, 20, 21] },
];
const kindWhy = (k: number): string => (KINDS[k]?.decoy ? 'Looks like a real column to enemy sensors until a spy or a recon pass exposes it. Costs little.' : ['Carries fuel, ammo, parts and rations to units out of supply.', 'The main land punch. Slowed on high roads and in canyons.', 'Holds places and cities. Slow, cheap, hard to spot.', 'Fast, sees far, weak in a fight.', '', 'Clears snow, repairs roads and bridges, builds field works.', 'Moves foot troops between roads and over mountains.', 'Wins the air and hits ground targets.', 'Long range strikes on places and armies.', 'Shoots down aircraft and missiles near it.', 'Controls the coast and the ports.', 'Escort and strike ship.', 'Hidden at sea, shows only to detectors close by.', 'One-shot strike; costs a lot.', 'Sees far over flat ground, blocked by ridges.', 'Sees 300 km around; a prime target.', 'Lifts units between airfields.', 'Quiet raids and sabotage, hard to see.', 'Extra sensors on foot or wheels.', 'Links your forces and speeds up reports.', 'Extends comms reach along a road.', 'Jams enemy links and listens passively.', 'Foot team that hurts armour badly and little else. Dies to everything.', 'Indirect fire out to 5 km, but only at targets one of your sensors can see.', 'Indirect fire out to 25 km at targets your sensors can see. Weak up close.', 'Foot team that shoots low aircraft and helicopters within 4 km.', 'Escorts columns: shoots low aircraft and helicopters within 5 km.', 'A truck radar you can drive. It sets up in 15 minutes standing still, then sees aircraft out to 50 km and ground movers to 20 km. Blind while it moves.', 'A small camera aircraft. Sees 12 km, identifies what it sees and exposes decoys up close. Cheap, slow and easy to shoot down.', 'A radar aircraft: sees aircraft out to 120 km and moving heavy ground units and ships to a fifth of that, but cannot tell what they are. Smaller than an AWACS; a prime target.', 'Close support for ground armies: strong against vehicles and troops, easy prey for MANPADS and SAMs.', 'Fights in the air or on the ground depending on its loadout. Costs a lot.', 'Cheaper ground attacker for the front line. Weak against fighters.', 'Cheap and quick tank. Good against infantry and trucks, outclassed by heavy armour and anti-tank teams.', 'The strongest tank: slow, hard to kill, costly to keep. Anti-tank teams and aircraft are its counters.', 'Self-propelled gun, 35 km. Needs a spotter, and wears down enemy places you can see.', 'Rocket launchers, 70 km. Needs a spotter; the best city-breaker you can field.', 'Small, cheap warship. Fights ships and shells the coast to 12 km.', 'Escort ship between the patrol boat and the destroyer. Shells the shore out to 25 km.', 'Heavy surface ship: shells targets on land out to 40 km and breaks places down. Expensive.', 'A truck-mounted point defence that shoots down incoming cruise missiles within 15 km, about six in ten. It cannot touch aircraft or ground units.', 'Truck launchers that sink ships within 60 km. Needs your sensors to hold the ship as classified. Cannot hit land.'][k] ?? '');
export function rosterCard(k: number): string {
  const kd = KINDS[k]; if (!kd) return '';
  return `<button class="crow" data-h="rkind:${k}"><b>${esc(kd.name)}</b><span class="muted">${money(unitCost(k))} · ${kd.kmh ? kd.kmh + ' km/h' : 'fixed'} · sight ${Math.round(kd.sight / 1000)} km</span></button>`;
}
export function unitDetail(c: HubCtx, k: number): string {
  const kd = KINDS[k], need = NEEDS[k]; if (!kd || !need) return '';
  const st = STRUCTURES[need[0]], sites = c.s.industry.filter((p) => (p.levels[need[0]] ?? 0) >= need[1]);
  const row = (a: string, b: string): string => `<div class="term"><span>${a}</span><b>${b}</b></div>`;
  return `<button class="back" data-h="rback">‹ Roster</button><h3>${esc(kd.name)}</h3><p class="muted">${esc(kindWhy(k))}</p>${infoHtml(k)}<h4>Numbers</h4><div class="terms">`
    + row('Speed (road)', kd.kmh ? kd.kmh + ' km/h' : 'Does not move') + row('Sight', Math.round(kd.sight / 1000) + ' km') + row('Range', Number.isFinite(kd.rangeKm) ? (kd.rangeKm >= 1000 ? Math.round(kd.rangeKm / 100) / 10 + ' thousand km' : kd.rangeKm + ' km') : 'Unlimited')
    + row('Upkeep at Ready', money(upkeepKind(k)) + ' a day') + row('Price', money(unitCost(k))) + row('Build time', BUILD_HOURS[k] + ' h at level ' + need[1]) + '</div>'
    + `<h4>Training</h4><p class="big">Needs <b>${esc(st?.name ?? 'a structure')} level ${need[1]}</b></p>`
    + (sites.length ? `<div class="list">${sites.slice(0, 6).map((p) => `<button class="crow" data-h="card:${p.node}"><b>Train at ${esc(c.placeName(p.node))}</b><span class="muted">${esc(st?.name ?? '')} level ${p.levels[need[0]]}</span></button>`).join('')}</div>` : empty('None of your places has it yet. Build it from the Build tab.'))
    + why('Numbers', 'Upkeep is per game day at Ready; Reserve costs less, Alert and Combat more. Price is fifteen days of upkeep. Research and equipment change the stats shown on the unit card.');
}
export function forcesTab(c: HubCtx): string {
  const s = c.s, u = c.ui ?? hubUi0();
  const sub = (k: 'roster' | 'armies', n: string): string => `<button class="btn sm${u.forcesSub === k ? ' on' : ' ghost'}" data-h="fsub:${k}" aria-pressed="${u.forcesSub === k}">${n}</button>`;
  const head = `<div class="row">${sub('roster', 'Roster')}${sub('armies', 'Your forces')}</div>`;
  if (u.forcesSub === 'armies') {
    const by = new Map<number, { n: number; str: number; x: number; y: number }>();
    for (let i = 0; i < s.count; i++) if (s.owner[i] === 0) { const k = s.kind[i] as number, e = by.get(k) ?? { n: 0, str: 0, x: s.pos[i * 2] as number, y: s.pos[i * 2 + 1] as number }; e.n++; e.str += s.str[i] as number; by.set(k, e); }
    const rows = [...by].sort((a, b) => a[0] - b[0]).map(([k, e]) => `<button class="crow" data-h="look:${Math.round(e.x)}:${Math.round(e.y)}"><b>${esc(KINDS[k]?.name ?? 'Unit')} × ${e.n}</b><span class="muted">average strength ${Math.round(e.str / e.n)} %</span></button>`).join('');
    return head + `<div class="stats">${stat('Units', String([...by.values()].reduce((a, e) => a + e.n, 0)))}${stat('Formations', String(s.forms.length))}${stat('Alert', ALERT_NAMES[s.alert] ?? '')}</div>` + (rows ? `<div class="list">${rows}</div>` : empty('You have no units yet. Train some from a place card or the Build tab.'))
      + why('Your forces', 'Tap a row to look at where one of them is. The Intel tab sets the alert level, which is every unit’s readiness and its upkeep.');
  }
  if (u.rosterKind >= 0) return unitDetail(c, u.rosterKind);
  const cat = ROSTER[u.rosterCat] ?? ROSTER[0] as (typeof ROSTER)[number];
  const cats = ROSTER.map((r, i) => `<button class="btn sm${i === u.rosterCat ? ' on' : ' ghost'}" data-h="rcat:${i}" aria-pressed="${i === u.rosterCat}">${r.name}</button>`).join('');
  let h = head + `<div class="row cats">${cats}</div><div class="list">${cat.kinds.map(rosterCard).join('')}</div>`;
  if (cat.name === 'Missile') h += `<div class="alert"><b>Strategic nuclear: deterrent only</b><br>Locked. Huge diplomatic and fallout costs, a two-step confirm and days of readiness. It arrives in a later update, after research.</div>`;
  return h + why('The roster', 'Every unit you can field. Tap one for its numbers and where you can train it.');
}

export function hubHtml(c: HubCtx, tab: HubTab, nation = -1, place = -1): string {
  switch (tab) {
    case 'nations': return nation >= 0 ? nationView(c, nation) : nationsTab(c);
    case 'intel': return intelTab(c);
    case 'spies': return spiesTab(c) + (c.ui && c.ui.spyTarget < 0 ? `<h4>Plant in</h4><div class="row cats">${nationPick(c) || '<span class="muted">No rival land in view yet.</span>'}</div>` : '');
    case 'forces': return forcesTab(c);
    case 'org': return orgTab(c);
    case 'policy': return policyTab(c);
    case 'money': return moneyTab(c);
    case 'build': return place >= 0 ? placeView(c, place) : buildTab(c);
    case 'story': return storyTab(c);
    case 'news': return newsTab(c);
    default: return marketTab(c);
  }
}

// ---------- Story: chapter, milestones and the Chronicle (design 15, Phase 6.3) ----------
const dayOf = (tick: number): number => Math.floor(tick / 14400) + 1;
export function storyTab(c: HubCtx): string {
  const v = c.s.scn;
  if (!v) return `<h3>Sandbox</h3>${empty('This game has no chapter, so there are no milestones or Chronicle. Start a new game from the Away mode card to pick a chapter and a mode.')}`;
  const ch = CHAPTERS[v.chapter], mode = GAME_MODES[v.mode];
  const badge = [mode?.name ?? 'Sandbox', v.custom ? 'Custom' : '', v.tuned ? 'Tuned' : (mode?.mark ?? '')].filter(Boolean).map((t) => `<span class="chip">${esc(t)}</span>`).join(' ');
  let h = `<h3>${esc(ch?.name ?? 'No chapter')}</h3><p>${badge}</p>`;
  if (ch) h += `<p class="muted">${esc(ch.briefing)}</p>`;
  const left = v.peaceLeft / c.hour / 24;
  h += `<p class="big">${left > 0 ? `<b>Opening peace:</b> ${left < 1 ? 'under a day' : `${Math.ceil(left)} game days`} left. No neighbour may declare war${v.coach >= 0 ? ' (one neighbour may still posture, to test you)' : ''}.` : '<b>Opening peace is over.</b>'}</p>`;
  h += why('Opening peace', `You start safe at home for ${v.peaceDays} game days. Neighbours still build up and watch you, but they cannot go to war. ${v.coach >= 0 ? `In the Guided start one neighbour (${esc(nationName(c.s, v.coach, c.states))}) is allowed to climb to Mobilizing so you can practise showing strength and watching its Intent fall. ` : ''}${v.provoked ? 'In this mode a neighbour that you have not provoked stays calm after the peace as well. ' : ''}`);
  if (v.tuned) h += `<p class="alert"><b>Tuned game.</b> Milestones do not count here.</p>`;
  if (ch && !v.tuned) {
    const goal = v.miles.find((m) => m[0] === ch.goal.id), done = goal && goal[1] >= 0;
    h += `<h4>Main goal</h4><p class="big"><b>${esc(ch.goal.name)}</b>${done ? ' · reached on day ' + dayOf(goal[1]) + ' (play goes on)' : ''}</p>`
      + (goal ? meter(goal[2], goal[3], `${ch.goal.name}: ${goal[2]} of ${goal[3]} ${ch.goal.unit}`, 1) + `<p class="muted">${goal[2]} / ${goal[3]} ${ch.goal.unit}</p>` : '') + why('Main goal', esc(ch.goal.why) + ' It is a signpost, never a finish line.');
    h += `<h4>Milestones</h4><div class="list">` + ch.milestones.map((m) => {
      const r = v.miles.find((x) => x[0] === m.id), got = r && r[1] >= 0;
      return `<div class="lrow"><b>${got ? '✓ ' : ''}${esc(m.name)}</b>${r ? meter(r[2], r[3], `${m.name}: ${r[2]} of ${r[3]} ${m.unit}`, got ? 1 : 0) : ''}<span>${got ? 'day ' + dayOf(r[1]) : `${r?.[2] ?? 0} / ${r?.[3] ?? m.need} ${m.unit}`} · ${esc(m.group)}</span><span class="muted">${esc(m.why)}</span></div>`;
    }).join('') + '</div>';
    h += `<p class="muted">Peace streak: ${v.streak} days (best ${v.best}). A war or a lost place restarts it.</p>`;
  }
  const nm = (n: number): string => nationName(c.s, n, c.states), sn = (i: number): string => c.states[i] ?? '?';
  h += `<h4>Chronicle (${v.chron.length})</h4><div class="row"><button class="btn" data-h="chron:copy">Copy as text</button><button class="btn ghost" data-h="chron:save">Save as file</button></div><div class="list">`
    + [...v.chron].reverse().slice(0, 60).map((e) => `<div class="lrow"><span>Day ${dayOf(e[0])}</span><b>${esc(chronicleLine(e, nm, sn, c.placeName, v.chapter))}</b></div>`).join('') + '</div>' + why('The Chronicle', 'A readable timeline of your game: firsts, deterrence, treaties, wars, places won or lost and milestones. It is yours to share as plain text.');
  return h;
}

/**
 * Chain of command (Justin 2026-12-02): corps by domain, then divisions, then battalions, then companies, then units, each with
 * its unit count, average strength and the aggression and supply priority that reach it. Read only: moving units is done above.
 */
function orgTree(c: HubCtx): string {
  const s = c.s, name = c.unitName ?? ((i: number) => `Unit ${s.id[i]}`), fname = c.formName ?? ((f) => f.name || `Company ${f.ord}`);
  const rec = new Map<number, number[]>((s.policy ?? []).map((p) => [p.key, p.v]));
  const strOf = (ids: number[]): string => { let t = 0, n = 0; for (const u of ids) { const i = s.id.indexOf(u); if (i >= 0) { t += s.str[i] as number; n++; } } return n ? `${Math.round(t / n)} %` : '-'; };
  const badges = (key: number, corpsK: number): string => {
    const g = (f: number, d: number): number => { const own = rec.get(key)?.[f] ?? -1; if (own >= 0) return own; const cv = rec.get(corpsK)?.[f] ?? -1; return cv >= 0 ? cv : d; };
    return `<span class="k">${esc(ROE_NAMES[g(3, 2)] as string)} · supply ${esc((PRIO_NAMES[g(4, 2)] as string).toLowerCase())}</span>`;
  };
  const byDomain = new Map<number, typeof s.divs>();
  for (const dv of s.divs ?? []) { const first = dv.units[0]; if (first === undefined) continue; const d = domainOf(s.kind[s.id.indexOf(first)] as number); const l = byDomain.get(d); if (l) l.push(dv); else byDomain.set(d, [dv]); }
  if (!byDomain.size) return '';
  let h = '<h4>Chain of command</h4><p class="muted">Who answers to whom. Aggression and supply priority are set in Policy.</p><ul class="orgtree">';
  for (const d of [0, 1, 2, 3]) {
    const divs = byDomain.get(d); if (!divs) continue;
    const all = divs.flatMap((x) => x.units), ck = corpsKey(0, d);
    h += `<li><b>${esc(DOMAINS[d] as string)} corps</b> <span class="k">${all.length} units · strength ${strOf(all)}</span> ${badges(ck, ck)}<ul>`;
    for (const dv of divs) {
      h += `<li><b>${esc(dv.name)}</b> <span class="k">${dv.units.length} units · strength ${strOf(dv.units)}</span> ${badges(dv.id, ck)}<ul>`;
      const comps = s.forms.filter((f) => f.ech === 1 && f.units.some((u) => dv.units.includes(u)));
      const bats = s.forms.filter((f) => f.ech === 2 && f.subs.some((x) => comps.some((cf) => cf.id === x)));
      const inBat = new Set(bats.flatMap((b) => b.subs)), shown = new Set<number>();
      const compLine = (f: (typeof comps)[number]): string => { f.units.forEach((u) => shown.add(u)); return `<li>${esc(fname(f))} <span class="k">${f.units.length} units · strength ${strOf(f.units)}</span><div>${f.units.map((u) => { const i = s.id.indexOf(u); return i >= 0 ? `<span class="k">${esc(name(i))}</span>` : ''; }).join(', ')}</div></li>`; };
      const batLine = (b: (typeof bats)[number]): string => `<li>${esc(fname(b))} <span class="k">battalion · ${b.units.length} units · strength ${strOf(b.units)}</span><ul>${comps.filter((f) => b.subs.includes(f.id)).map(compLine).join('')}</ul></li>`;
      const brigs = s.forms.filter((f) => f.ech === 3 && f.subs.some((x) => bats.some((bf) => bf.id === x))), inBrig = new Set(brigs.flatMap((b) => b.subs));
      for (const br of brigs) h += `<li>${esc(fname(br))} <span class="k">brigade · ${br.subs.length} battalions · ${br.units.length} units · strength ${strOf(br.units)}</span><ul>${bats.filter((b) => br.subs.includes(b.id)).map(batLine).join('')}</ul></li>`;
      for (const b of bats) if (!inBrig.has(b.id)) h += batLine(b);
      for (const f of comps) if (!inBat.has(f.id)) h += compLine(f);
      const loose = dv.units.filter((u) => !shown.has(u));
      if (loose.length) h += `<li>Loose units <span class="k">${loose.length}</span><div>${loose.map((u) => { const i = s.id.indexOf(u); return i >= 0 ? `<span class="k">${esc(name(i))}</span>` : ''; }).join(', ')}</div></li>`;
      h += '</ul></li>';
    }
    h += '</ul></li>';
  }
  return h + '</ul>';
}

/** Organise (Justin 2026-12-03: "make this make sense"): three plain views in one segmented control. */
export function orgTab(c: HubCtx): string {
  const s = c.s, v = c.ui?.orgView ?? 'groups';
  let mine = 0; for (let i = 0; i < s.count; i++) if (s.owner[i] === 0 && s.carrier[i] === -1 && isGround(s.kind[i] as number)) mine++;
  if (!mine) return empty('You have no ground units yet. Train some at a base, then come back to group them.');
  const seg = (k: 'groups' | 'units' | 'divs', n: string): string => `<button class="${v === k ? 'on' : ''}" data-h="orgview:${k}" aria-pressed="${v === k}">${n}</button>`;
  const top = `<div class="kseg">${seg('groups', 'Groups')}${seg('units', 'Units')}${seg('divs', 'Divisions')}</div>`;
  return top + (v === 'units' ? orgUnits(c) : v === 'divs' ? orgDivs(c) : orgGroups(c));
}
type Form = Snapshot['forms'][number];
const RANK = ['Unit', 'Company', 'Battalion', 'Brigade'];
/** Plain status of a group: regrouping, on the move or ready. */
function formState(c: HubCtx, f: Form): string {
  const s = c.s; if (f.left > 0) return `Regrouping, ${Math.max(1, Math.round((f.left / c.hour) * 60))} min`;
  return f.units.some((u) => { const i = s.id.indexOf(u); return i >= 0 && (s.state?.[i] ?? 0) === 1; }) ? 'On the move' : 'Ready';
}
/**
 * Groups: one card per top group (brigade, battalion or company) with stat chips. Tick two or more of one rank and Link makes
 * the next rank up; companies standing elsewhere walk to the first one and link on arrival.
 */
function orgGroups(c: HubCtx): string {
  const s = c.s, fname = c.formName ?? ((f) => f.name || `Company ${f.ord}`), name = c.unitName ?? ((i: number) => `Unit ${s.id[i]}`), spot = (n: number): string => (n >= 0 ? c.placeName(n) : 'on the move');
  const lp = c.ui?.linkPick ?? [], open = c.ui?.orgOpen ?? -1;
  const avg = (ids: number[]): number => { let t = 0, n = 0; for (const u of ids) { const i = s.id.indexOf(u); if (i >= 0) { t += s.str[i] as number; n++; } } return n ? Math.round(t / n) : 0; };
  const tops = s.forms.filter((f) => !(f.parent > 0) && s.id.indexOf(f.units[0] as number) >= 0 && s.owner[s.id.indexOf(f.units[0] as number)] === 0).sort((x, y) => spot(x.at).localeCompare(spot(y.at)) || y.ech - x.ech || x.ord - y.ord);
  let h = '<p class="muted">A group moves and fights as one and shares its hits. A bigger group spreads out: it sees and reaches farther. Tick groups of one rank to link them into the next rank up.</p>';
  // Tidy up suggestions: places with idle loose units
  const inAny = new Set(s.forms.flatMap((f) => f.units)), at = new Map<number, number[]>();
  for (let i = 0; i < s.count; i++) { if (s.owner[i] !== 0 || s.carrier[i] !== -1 || !isGround(s.kind[i] as number) || inAny.has(s.id[i] as number)) continue; const n = s.node[i] as number; const l = at.get(n); if (l) l.push(i); else at.set(n, [i]); }
  for (const [n, list] of [...at].sort((a, b) => a[0] - b[0])) {
    if (n < 0) continue;
    const byArm = new Map<string, number[]>();
    for (const i of list) { if ((s.state?.[i] ?? 0) !== 0) continue; const a = (KINDS[s.kind[i] as number] as { cat: string } | undefined)?.cat ?? 'other', l = byArm.get(a); if (l) l.push(s.id[i] as number); else byArm.set(a, [s.id[i] as number]); }
    const plan = tidyPlan([...byArm].sort((a, b) => a[0].localeCompare(b[0])));
    const parts = [plan.companies.length ? `${plan.companies.length} ${plan.companies.length === 1 ? 'company' : 'companies'}` : '', plan.battalions.length ? `${plan.battalions.length} ${plan.battalions.length === 1 ? 'battalion' : 'battalions'}` : '', plan.brigades.length ? `${plan.brigades.length} ${plan.brigades.length === 1 ? 'brigade' : 'brigades'}` : ''].filter(Boolean).join(', ');
    h += `<div class="knote"><div><b>${list.length} loose unit${list.length === 1 ? '' : 's'} at ${esc(spot(n))}</b>${parts ? `Tidy up makes ${parts}.` : 'Too few of one kind to make a company.'}</div>${parts ? `<button class="blow" data-h="tidy:${n}">Tidy up</button>` : '<button class="blow" data-h="orgview:units">Units</button>'}</div>`;
  }
  if (!tops.length) return h + empty('No groups yet. Tidy up above, or pick units in the Units view to make a company.');
  h += '<div class="list">' + tops.map((f) => {
    const on = lp.includes(f.id), st = avg(f.units), state = formState(c, f), sub = f.ech >= 2 ? `${f.subs.length} ${f.ech === 3 ? 'battalions' : 'companies'} · ` : '';
    const members = open === f.id ? `<div class="gmem">${f.units.map((u) => { const i = s.id.indexOf(u); return i >= 0 ? `<span>${esc(name(i))} <b>${Math.round(s.str[i] as number)} %</b></span>` : ''; }).join('')}</div>` : '';
    return `<div class="gcard${on ? ' on' : ''}"><button class="ghead" data-h="linkpick:${f.id}" aria-pressed="${on}"><span class="cb">${on ? '✓' : ''}</span><span class="gt"><b>${esc(fname(f))}</b><span class="muted">${RANK[f.ech]}${f.mixed ? ', mixed arms' : ''}</span></span></button>`
      + `<div class="gstats"><span><b>${f.units.length}</b> units</span><span><b>${st} %</b> strength</span><span>${esc(spot(f.at))}</span><span class="${state === 'Ready' ? 'ok' : ''}">${esc(state)}</span></div>`
      + `<button class="gmore" data-h="orgopen:${on || open === f.id ? (open === f.id ? -1 : f.id) : f.id}">${open === f.id ? 'Hide' : 'Show'} ${sub}${f.units.length} units</button>${members}</div>`;
  }).join('') + '</div>';
  // the link bar: what ticking does, or why it cannot yet
  const picks = lp.map((id) => s.forms.find((f) => f.id === id)).filter((f): f is Form => !!f);
  if (picks.length) {
    const rank = picks[0]?.ech ?? 0, same = picks.every((f) => f.ech === rank), up = rank === 1 ? 2 : rank === 2 ? 3 : 0, cap = 5;
    const apart = up === 2 && new Set(picks.map((f) => f.at)).size > 1;
    const why = !same ? 'Tick groups of one rank: companies make a battalion, battalions make a brigade.' : !up ? 'A brigade is the highest rank.' : picks.length < 2 ? 'Tick at least one more.' : picks.length > cap ? `At most ${cap} at once.` : picks.some((f) => f.left > 0) ? 'One of them is still regrouping. Link it when that is over.' : '';
    const what = why || (up === 2 ? `They become one battalion and regroup for 90 minutes.${apart ? ` They stand apart: the others walk to ${esc(spot(picks[0]?.at ?? -1))} first.` : ''}` : 'They become one brigade at once. Its battalions can stay where they are and keep pace with the slowest.');
    h += `<div class="knote${why ? ' w' : ''}"><span><b>${picks.length} ticked</b>${what}</span></div><div class="kpin"><button class="kghost" data-h="linkclear:0">Clear</button><button class="kprim" ${why ? 'disabled' : `data-h="linkdo:${up}"`}>${up ? `Link ${picks.length} as ${(RANK[up] as string).toLowerCase()}` : 'Link'}</button></div>`;
  }
  return h;
}
/** Divisions: the automatic tags by arm (select all, rename, move a unit) and the read-only chain of command. */
function orgDivs(c: HubCtx): string {
  const s = c.s, name = c.unitName ?? ((i: number) => `Unit ${s.id[i]}`), pick = c.ui?.orgPick ?? -1, pi = pick >= 0 ? s.id.indexOf(pick) : -1;
  const pf = pi >= 0 ? s.forms.find((f) => f.ech === 1 && f.units.includes(pick)) : undefined;
  const undo = c.ui?.orgUndo, canUndo = !!undo && s.tick - undo.tick <= 100 && s.id.indexOf(undo.unit) >= 0;
  let h = '<p class="muted">A division is a label by arm for giving one order to many units. It does not move them together. Moving a unit to another division is instant and free.</p>';
  if (canUndo) h += '<div class="knote"><div><b>Moved between divisions</b>You can undo it for 10 game minutes.</div><button class="blow" data-h="orgundo:0">Undo</button></div>';
  if (pi >= 0) h += `<div class="knote ok"><div><b>${esc(name(pi))} picked</b>Tap Move here on a division.</div></div>`;
  h += '<div class="list">' + (s.divs ?? []).map((d) => {
    const here = pi >= 0 && s.unitDiv[pi] === d.id;
    return `<div class="gcard"><div class="gt"><b>${esc(d.name)}</b><span class="muted">${d.units.length} unit${d.units.length === 1 ? '' : 's'}</span></div><div class="row"><button class="btn sm" data-h="divsel:${d.id}">Select all</button><button class="btn sm ghost" data-h="divname:${d.id}">Rename</button>${pi >= 0 && !here ? `<button class="btn sm" data-h="divmove:${d.id}">Move ${esc(name(pi))}${pf ? ' and its company' : ''} here</button>` : ''}</div></div>`;
  }).join('') + '</div>';
  if (!(s.divs ?? []).length) h += empty('No divisions yet.');
  return h + orgTree(c);
}
/**
 * Units (6.5b): every ground unit of yours grouped by the place it stands at. Tick a unit, then tap Move here on the company it
 * should join, or Take out to make it loose. A unit at another place walks there first.
 */
function orgUnits(c: HubCtx): string {
  const s = c.s, name = c.unitName ?? ((i: number) => `Unit ${s.id[i]}`), fname = c.formName ?? ((f) => f.name || `Company ${f.ord}`);
  const pick = (c.ui?.orgPick) ?? -1, pi = pick >= 0 ? s.id.indexOf(pick) : -1, pf = pi >= 0 ? s.forms.find((f) => f.ech === 1 && f.units.includes(pick)) : undefined;
  const mine: number[] = []; for (let i = 0; i < s.count; i++) if (s.owner[i] === 0 && (s.kind[i] as number) >= 0 && s.carrier[i] === -1 && isGround(s.kind[i] as number)) mine.push(i);
  if (!mine.length) return '<p class="k">You have no ground units yet.</p>';
  const more = c.ui?.orgMore ?? [], picked = pick >= 0 ? [pick, ...more.filter((u) => u !== pick && s.id.indexOf(u) >= 0)] : [], isPicked = (id: number): boolean => picked.includes(id);
  const chip = (i: number): string => { const on = isPicked(s.id[i] as number), st = Math.round(s.str[i] as number); return `<button class="ktick${on ? ' on' : ''}" data-h="orgpick:${s.id[i]}"><span class="cb">${on ? '\u2713' : ''}</span><b>${esc(name(i))}</b><span class="k">${st} %</span></button>`; };
  const at = new Map<number, number[]>(); for (const i of mine) { const n = s.node[i] as number; const l = at.get(n); if (l) l.push(i); else at.set(n, [i]); }
  const undo = c.ui?.orgUndo, canUndo = !!undo && s.tick - undo.tick <= 100 && s.id.indexOf(undo.unit) >= 0;
  const idx = picked.map((u) => s.id.indexOf(u)), fOf = (id: number) => s.forms.find((f) => f.ech === 1 && f.units.includes(id));
  const canSwap = picked.length === 2 && idx.every((i) => i >= 0) && fOf(picked[0] as number) && fOf(picked[1] as number) && fOf(picked[0] as number) !== fOf(picked[1] as number) && s.node[idx[0] as number] === s.node[idx[1] as number] && (s.node[idx[0] as number] as number) >= 0;
  const head = (canUndo ? '<div class="knote"><div><b>Moved between divisions</b>You can undo it for 10 game minutes.</div><button class="blow" data-h="orgundo:0">Undo</button></div>' : '') + (pi >= 0 ? `<div class="knote ok"><div><b>${picked.length} picked</b>${esc(name(pi))}${picked.length > 1 ? ` and ${picked.length - 1} more` : ''}${pf && picked.length === 1 ? `, now in ${esc(fname(pf))}` : ''}. ${picked.length > 1 ? 'Bring them to a place below, or tap a company for the first.' : 'Tap Move here on a company below, or open Divisions to move it to another division.'}</div></div>` : '<p class="muted">Tick a unit, then tap Move here on the company it should join. A company takes 2 to 4 units. A unit elsewhere walks over and joins on arrival.</p>');
  const pinned = pi >= 0 ? `<div class="kpin"><button class="kghost" data-h="orgpick:-1">Clear</button>${pf ? '<button class="kghost" data-h="orgout:0">Take out of company</button>' : ''}${canSwap ? '<button class="kprim" data-h="orgswap:0">Swap the two</button>' : ''}</div>` : '';
  let body = '';
  for (const [n, list] of [...at].sort((a, b) => a[0] - b[0])) {
    const forms = s.forms.filter((f) => f.ech === 1 && f.units.some((u) => list.some((i) => s.id[i] === u)));
    const inForm = new Set(forms.flatMap((f) => f.units));
    const loose = list.filter((i) => !inForm.has(s.id[i] as number));
    let h = `<h4>${n >= 0 ? esc(c.placeName(n)) : 'On the road'}</h4>`;
    if (n >= 0 && picked.length > 1 && idx.some((i) => i >= 0 && s.node[i] !== n)) h += `<button class="msel" data-h="orgbring:${n}">Bring the ${picked.length} picked units here and join up</button>`;
    for (const f of forms) {
      const full = f.units.length >= 4, can = pi >= 0 && !f.units.includes(pick) && !full, bat = s.forms.find((x) => x.id === f.parent);
      h += `<div class="orgf"><b>${esc(fname(f))}</b> <span class="k">${f.units.length} units${bat ? ` · in ${esc(fname(bat))}` : ''}${f.left > 0 ? ' · regrouping' : ''}</span><div>${f.units.map((u) => { const i = s.id.indexOf(u); return i >= 0 ? chip(i) : ''; }).join(' ')}</div>${can ? `<button class="msel" data-h="orgto:${f.units[0]}">Move ${esc(name(pi))} here</button>` : pi >= 0 && !f.units.includes(pick) && full ? '<span class="k">Full.</span>' : ''}</div>`;
    }
    if (loose.length) h += `<div class="orgf"><b>Loose units</b> <span class="k">${loose.length}</span><div>${loose.map(chip).join(' ')}</div></div>`;
    body += h;
  }
  return head + body + pinned;
}

const FALL_STEPS = [0, 10, 25, 50, 75, 90];
const fieldLabel = (f: number, v: number): string => (f === 0 ? (READINESS[v] ?? '?') : f === 1 ? (POSTURES[v] ?? '?') : f === 3 ? (ROE_NAMES[v] ?? '?') : f === 4 ? (PRIO_NAMES[v] ?? '?') : v === 0 ? 'Never' : `${v} %`);
/**
 * Governor policy (6.8): the settings of each corps (Land, Air, Sea, Strategic), then of each division, which overrides its
 * corps. Every row says where its value comes from. Units you set by hand keep their value until you reset them.
 */
export function policyTab(c: HubCtx): string {
  const s = c.s, rec = new Map<number, number[]>((s.policy ?? []).map((p) => [p.key, p.v]));
  const domains = new Set<number>(); for (let i = 0; i < s.count; i++) if (s.owner[i] === 0) domains.add(domainOf(s.kind[i] as number));
  const row = (scope: number, id: number, f: number, own: number, from: string, inheritedV: number): string => {
    const opts = f === 0 || f === 4 ? [0, 1, 2, 3] : f === 1 || f === 3 ? [0, 1, 2] : FALL_STEPS, shown = own >= 0 ? own : inheritedV;
    const btns = opts.map((v) => `<button class="${own === v ? 'on' : own < 0 && shown === v ? 'inh' : ''}" data-h="pol:${scope}.${id}.${f}:${v}">${esc(fieldLabel(f, v))}</button>`).join('');
    const reset = own >= 0 ? `<button class="kreset" data-h="pol:${scope}.${id}.${f}:-1">${scope === 1 ? 'Inherit from corps' : 'Clear'}</button>` : '';
    return `<div class="pset"><div class="ph"><b>${esc(FIELD_NAMES[f] as string)}</b><span>${own >= 0 ? 'Set here' : `From ${esc(from)}`}</span></div><div class="kseg${opts.length === 3 ? ' n3' : ''}">${btns}</div>${f === 3 ? `<small>${esc(ROE_TIPS[shown] ?? '')}</small>` : f === 4 ? `<small>${esc(PRIO_TIPS[shown] ?? '')}</small>` : ''}${reset}</div>`;
  };
  let h = '<p class="k">You are the Governor. A corps holds the settings for every unit in its domain; a division can override its corps. A unit you set by hand keeps that value until you reset it. Readiness sets upkeep (Reserve units cannot move).</p>';
  for (const d of [0, 1, 2, 3]) {
    if (!domains.has(d)) continue;
    const r = rec.get(corpsKey(0, d)) ?? [-1, -1, -1, -1, -1];
    h += `<h3>${DOMAINS[d]} corps</h3>` + [0, 1, 2, 3, 4].map((f) => row(0, d, f, (r[f] ?? -1) as number, 'the default', POLICY_DEFAULT[f] as number)).join('');
  }
  for (const dv of s.divs ?? []) {
    const first = dv.units[0], dom = first !== undefined ? domainOf(s.kind[first] as number) : 0, cr = rec.get(corpsKey(0, dom)) ?? [-1, -1, -1, -1], r = rec.get(dv.id) ?? [-1, -1, -1, -1, -1];
    h += `<h3>${esc(dv.name)}</h3>` + [0, 1, 2, 3, 4].map((f) => { const c0 = (cr[f] ?? -1) as number, up = c0 >= 0 ? c0 : (POLICY_DEFAULT[f] as number); return row(1, dv.id, f, (r[f] ?? -1) as number, c0 >= 0 ? `${DOMAINS[dom]} corps` : 'the default', up); }).join('');
  }
  return h;
}
