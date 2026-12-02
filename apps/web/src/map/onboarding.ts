/** The start flow (Phase 6.3): pick a state with its profile, pick a chapter and a game mode, begin. Pure HTML builders and data, so they can be tested without a browser. */
import { NODE_KIND, type Graph } from '@frontline/data';
import { CHAPTERS, GAME_MODES, TUNED, type ScenarioCfg } from '@frontline/sim';

export const RECOMMENDED_POSTAL = 'CO';
export interface StateProfile { st: number; postal: string; name: string; ports: number; airfields: number; bases: number; cities: number; passes: number; popK: number; elev: number; neighbours: number[]; crossings: number; strong: string[]; weak: string[] }

/** Which states touch which, from road edges that cross a state line. */
export function adjacency(g: Pick<Graph, 'edgeA' | 'edgeB' | 'nodeState' | 'header'>): { adj: number[][]; crossings: number[] } {
  const n = g.header.states.length, sets = Array.from({ length: n }, () => new Set<number>()), crossings = new Array<number>(n).fill(0);
  for (let e = 0; e < g.edgeA.length; e++) {
    const a = g.nodeState[g.edgeA[e] as number] as number, b = g.nodeState[g.edgeB[e] as number] as number;
    if (a === b || a >= n || b >= n) continue;
    sets[a]?.add(b); sets[b]?.add(a); crossings[a] = (crossings[a] as number) + 1; crossings[b] = (crossings[b] as number) + 1;
  }
  return { adj: sets.map((s) => [...s].sort((x, y) => x - y)), crossings };
}

/** Rank-based traits against the other states of the region, so a state is judged by what it has compared with its neighbours. */
export function profiles(g: Pick<Graph, 'edgeA' | 'edgeB' | 'nodeState' | 'nodeKind' | 'nodePop' | 'nodeElev' | 'header'>, nameOf: (i: number) => string): StateProfile[] {
  const n = g.header.states.length, { adj, crossings } = adjacency(g);
  const out: StateProfile[] = Array.from({ length: n }, (_, st) => ({ st, postal: g.header.states[st] as string, name: nameOf(st), ports: 0, airfields: 0, bases: 0, cities: 0, passes: 0, popK: 0, elev: 0, neighbours: adj[st] as number[], crossings: crossings[st] as number, strong: [], weak: [] }));
  const elevSum = new Array<number>(n).fill(0), elevN = new Array<number>(n).fill(0);
  for (let i = 0; i < g.header.nodes; i++) {
    const st = g.nodeState[i] as number, p = out[st]; if (!p) continue;
    const k = g.nodeKind[i];
    if (k === NODE_KIND.port) p.ports++; else if (k === NODE_KIND.airfield) p.airfields++; else if (k === NODE_KIND.base) p.bases++; else if (k === NODE_KIND.pass) p.passes++; else if (k === NODE_KIND.city) p.cities++;
    p.popK += (g.nodePop[i] as number) / 1000; elevSum[st] = (elevSum[st] as number) + (g.nodeElev[i] as number); elevN[st] = (elevN[st] as number) + 1;
  }
  for (const p of out) { p.elev = (elevN[p.st] as number) ? Math.round((elevSum[p.st] as number) / (elevN[p.st] as number)) : 0; p.popK = Math.round(p.popK); }
  const rank = (key: (p: StateProfile) => number): Map<number, number> => { const order = [...out].sort((a, b) => key(b) - key(a) || a.st - b.st); return new Map(order.map((p, i) => [p.st, i])); };
  const rPop = rank((p) => p.popK), rElev = rank((p) => p.elev), rNb = rank((p) => p.neighbours.length), rCross = rank((p) => p.crossings), rSites = rank((p) => p.airfields + p.bases);
  const top = Math.max(1, Math.ceil(n / 4));
  for (const p of out) {
    const s = p.strong, w = p.weak;
    if (p.ports >= 2) s.push(`${p.ports} ports for sea trade and fleets`); else if (p.ports === 0) w.push('no port, so no navy and little sea trade');
    if ((rPop.get(p.st) as number) < top) s.push('large population (taxes and manpower)'); else if ((rPop.get(p.st) as number) >= n - top) w.push('small population (thin taxes and manpower)');
    if ((rElev.get(p.st) as number) < top || p.passes >= 3) s.push(p.passes >= 3 ? `mountain passes you can hold (${p.passes})` : 'high ground: it sees far and is hard to attack'); else if ((rElev.get(p.st) as number) >= n - top) w.push('low open ground that is easy to cross');
    if (p.neighbours.length <= 3) s.push(`few neighbours (${p.neighbours.length})`); else if ((rNb.get(p.st) as number) < top) w.push(`borders ${p.neighbours.length} states`);
    if ((rCross.get(p.st) as number) < top && p.neighbours.length > 3) w.push('many roads cross its borders');
    if ((rSites.get(p.st) as number) < top && p.airfields + p.bases > 0) s.push(`${p.airfields} airfields and ${p.bases} bases already there`); else if (p.airfields + p.bases === 0) w.push('no airfield or base to start from');
    p.strong = s.slice(0, 3); p.weak = w.slice(0, 3);
  }
  return out;
}

const esc = (t: string): string => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
export const profileLine = (p: StateProfile): string => `<b>Strong:</b> ${esc(p.strong.join('; ') || 'nothing stands out')}. <b>Weak:</b> ${esc(p.weak.join('; ') || 'nothing stands out')}.`;

/** The choices made on the start screens. */
export interface StartChoice { step: 1 | 2; state: number; chapter: number; mode: number; peaceDays: number; aggr: number; provoked: boolean; away: boolean; adjust: boolean }
export const PEACE_STEPS = [3, 7, 14, 30, 60];
export function defaultChoice(first: boolean, state = -1): StartChoice { const m = GAME_MODES[first ? 0 : 1]; return { step: 1, state, chapter: 0, mode: m?.id ?? 0, peaceDays: m?.peaceDays ?? 7, aggr: m?.aggr ?? 1, provoked: !!m?.provoked, away: !!m?.away, adjust: false }; }
/** Choosing a mode loads its preset into the choice. */
export function pickMode(c: StartChoice, id: number): StartChoice { const m = GAME_MODES[id]; return m ? { ...c, mode: id, peaceDays: m.peaceDays, aggr: m.aggr, provoked: m.provoked, away: m.away } : c; }
/** The command that starts the game. */
export function toCfg(c: StartChoice, states: number, adj: number[][], funds: number): ScenarioCfg {
  const m = GAME_MODES[c.mode];
  return { mode: c.mode, chapter: c.chapter, home: c.state, states, adj, funds, peaceDays: c.peaceDays, aggr: c.aggr, provoked: c.provoked, away: c.away, ...(m ? { hints: m.hints } : {}) };
}
const modeFacts = (id: number): string => { const m = GAME_MODES[id]; return m ? `${m.peaceDays} days of peace · ${m.aggr > 1 ? 'aggressive' : 'slow, deliberate'} AI · ${m.provoked ? 'attacks only if provoked' : 'normal provocation'} · attacks while away ${m.away ? 'on' : 'off'} · hints ${['off', 'one-tap', 'step by step'][m.hints]}` : ''; };

/** The start sheet. `saved` offers Continue. */
export function startHtml(c: StartChoice, ps: StateProfile[], saved: boolean): string {
  if (c.step === 1) {
    const rec = ps.find((p) => p.postal === RECOMMENDED_POSTAL), sel = ps.find((p) => p.st === c.state);
    const rows = ps.map((p) => `<button class="srow${p.st === c.state ? ' on' : ''}" data-start="pick:${p.st}" aria-pressed="${p.st === c.state}"><b>${esc(p.name)}</b><span>${profileLine(p)}</span></button>`).join('');
    return `<div class="sh"><b>Frontline USA</b>${saved ? '<button class="btn ghost" data-start="continue">Continue saved game</button>' : ''}</div>`
      + `<div class="sb"><h3>Pick your state</h3><p class="muted">You hold your home state and its towns. Your biggest city becomes your capital, with a walled compound. The other states are computer nations who watch what you show them. Deterrence is the smart play.</p>`
      + `<div class="row">${rec ? `<button class="btn" data-start="pick:${rec.st}">Recommended: ${esc(rec.name)}</button>` : ''}<button class="btn ghost" data-start="random">Random state</button></div>`
      + (sel ? `<div class="alert"><b>${esc(sel.name)}</b> · ${(sel.popK / 1000).toFixed(1)} million people · ${sel.neighbours.length} neighbours<br>${profileLine(sel)}</div>` : '')
      + `<div class="slist">${rows}</div><p><button class="btn" data-start="next" ${c.state < 0 ? 'disabled' : ''}>Next: story and mode</button></p><p><button class="linkish" data-start="skip">Skip setup: open the bare sandbox</button></p></div>`;
  }
  const chap = [...CHAPTERS.map((ch) => ({ id: ch.id, name: ch.name, text: ch.goal.name + '. ' + ch.briefing.split('. ')[0] + '.' })), { id: -1, name: 'No chapter (sandbox)', text: 'No story and no goal. Play your own way.' }]
    .map((ch) => `<button class="srow${ch.id === c.chapter ? ' on' : ''}" data-start="chapter:${ch.id}" aria-pressed="${ch.id === c.chapter}"><b>${esc(ch.name)}${ch.id === 0 ? ' (default)' : ''}</b><span>${esc(ch.text)}</span></button>`).join('');
  const modes = GAME_MODES.map((m) => `<button class="srow${m.id === c.mode ? ' on' : ''}" data-start="mode:${m.id}" aria-pressed="${m.id === c.mode}"><b>${esc(m.name)}${m.id === 0 ? ' (first game)' : ''}</b><span>${esc(m.blurb)}</span><span class="muted">${esc(modeFacts(m.id))}</span></button>`).join('');
  const step = (label: string, key: string, text: string): string => `<div class="stepr"><span>${label}</span><button class="btn ghost" data-start="${key}:-" aria-label="Lower ${label}">−</button><b>${text}</b><button class="btn ghost" data-start="${key}:+" aria-label="Raise ${label}">+</button></div>`;
  const adjust = `<details${c.adjust || c.mode === TUNED ? ' open' : ''}><summary>Adjust settings${c.mode === TUNED ? '' : ' (the game is then marked Custom)'}</summary>`
    + step('Opening peace', 'peace', `${c.peaceDays} days`) + step('AI pace', 'aggr', c.aggr > 1 ? 'Aggressive' : c.aggr < 1 ? 'Gentle' : 'Slow, deliberate')
    + `<div class="stepr"><span>Provocation</span><button class="btn ${c.provoked ? '' : 'ghost'}" data-start="prov:1">Provoked only</button><button class="btn ${c.provoked ? 'ghost' : ''}" data-start="prov:0">Normal</button></div>`
    + `<div class="stepr"><span>Attacks while away</span><button class="btn ${c.away ? '' : 'ghost'}" data-start="away:1">On</button><button class="btn ${c.away ? 'ghost' : ''}" data-start="away:0">Off</button></div>`
    + `<p class="muted">The AI never gets extra income or stock at any pace: pace only changes how readily it acts. You can change attacks while away at any time in Away mode.</p></details>`;
  const st = ps.find((p) => p.st === c.state);
  return `<div class="sh"><button class="btn ghost" data-start="back">‹ State</button><b>${esc(st?.name ?? '')}</b></div><div class="sb"><h3>Story</h3><div class="slist">${chap}</div><h3>Game mode</h3><div class="slist">${modes}</div>${adjust}`
    + `<p><button class="btn" data-start="begin">Start game</button></p></div>`;
}
