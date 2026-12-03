import './city.css';
import { STRUCTURES, NEEDS, KINDS, QUEUE_MAX, BUILD_QUEUE_MAX, MOVE_COST, hosts, maxLevel, buildCost, buildHours, unitCost, buildWhyView, trainWhyView, trainHoursView, fitsView, type Industry, type Command, type AssaultView, POSTS, PHASES, RESERVE_COST, RESERVE_POINTS } from '@frontline/sim';
import { Art, footOf } from './art.js';
import { CityScene, type CompoundView } from './scene.js';

// The compound view (design 16.7, chunk 4B.3): a full-screen overlay holding the PixiJS scene plus the touch interface
// around it: name banner, city switcher, build catalogue, radial menu on a tapped structure, collect bubbles, scaffold
// timer, training sheet and Deploy. It reads only a snapshot-shaped state from its host and sends commands back, so the
// same view runs on the map page (worker snapshots) and on the practice page (an in-page world).
export interface CityState { funds: number; industry: Industry[]; done: readonly number[]; occupied(node: number): boolean; /** Game seconds (day and night). */ seconds?: number; /** Assaults on your compounds (4B.7); missing on pages without a fight. */ assaults?: AssaultView[] }
export interface CityHost {
  state(): CityState;
  tier(node: number): number;
  name(node: number): string;
  cmd(c: Command): void;
  /** How many of your units stand at the place (for the Deploy line). */
  unitsAt(node: number): number;
  /** Deploy: leave the view and show the gate on the world map. */
  deploy(node: number): void;
  /** The view closed (back button); the host drops its reference. */
  onExit(): void;
  dark: boolean;
}
type Sheet = { kind: 'build' } | { kind: 'defend' } | { kind: 'train'; s: number } | { kind: 'info'; s: number; n: number };
const hm = (h: number): string => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h < 10 ? h.toFixed(1) : Math.round(h)} h`);
const defOf = (s: number): { name: string; cost: number; hours: number; why: string; produces: boolean; multi?: boolean; national?: boolean; soon?: boolean } => STRUCTURES[s] as never;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
/** A few hints about what sits well next to what (4B.1). */
const NEXT_TO: Record<number, string> = { 0: 'Next to a recruiting office it trains 10 % faster.', 14: 'Next to barracks it speeds their training.', 15: 'Next to the command post it rebuilds 25 % faster.', 13: 'Explodes when destroyed and hurts neighbours within 2 tiles: keep it apart.' };

export class CityView {
  readonly root = el('div', 'cv');
  /** Host pages can add their own buttons here (the practice page's +1 h and Shell). */
  readonly devBar = el('div', 'cv-dev');
  private art = new Art();
  private scene: CityScene;
  private canvas = el('canvas');
  private ui = el('div', 'cv-ui');
  private alarm = el('div', 'cv-alarm'); private nameEl = el('div', 'cv-name'); private fundsEl = el('button', 'cv-funds');
  private sw = el('div', 'cv-sw'); private hintEl = el('div', 'cv-hint');
  private dock = el('div', 'cv-dock'); private sheetEl = el('div', 'cv-sheet'); private sheetTitle = el('b'); private body = el('div', 'cv-body');
  private rad = el('div', 'cv-rad'); private bubs = el('div'); private chip = el('div', 'cv-chip'); private pair = el('div', 'cv-pair');
  private ok = el('button', 'cv-hex ok', '&#10003;'); private no = el('button', 'cv-hex no', '&#10005;');
  private node = -1; private sel: { s: number; n: number } | null = null; private sheet: Sheet | null = null; private armed = '';
  private touchUntil = 0; private hintTimer = 0; private lastSheet = ''; private lastSw = ''; private lastBub = ''; private lastRad = ''; private lastView = '';
  private started = false; private gone = false;

  constructor(private host: CityHost) {
    this.scene = new CityScene({
      canPlace: (s, x, y, skip) => { const i = this.ind(); return !!i && (skip >= 0 ? fitsView(i, s, x, y, skip) : this.why(i, s, x, y) === null); },
      onConfirm: (s, index, x, y) => {
        const i = this.ind(); if (!i) return;
        if (index >= 0) { const n = i.lay.slice(0, index).filter((l) => l[0] === s).length; this.host.cmd({ type: 'moveStruct', owner: 0, node: this.node, structure: s, index: n, x, y }); this.say(`${defOf(s).name} moved ($${MOVE_COST}M).`); }
        else { this.host.cmd({ type: 'build', owner: 0, node: this.node, structure: s, x, y }); this.say(`${defOf(s).name} started: it appears when the scaffold is done.`); }
      },
      onTap: (index) => { const i = this.ind(); if (!i) return; const l = i.lay[index]; if (!l) return; this.closeSheet(); this.sel = { s: l[0], n: i.lay.slice(0, index).filter((q) => q[0] === l[0]).length }; this.armed = ''; this.refresh(); },
      onGround: () => { if (this.sel || this.sheet) { this.sel = null; this.closeSheet(); this.refresh(); } },
      onGhost: (valid, s, x, y) => { const i = this.ind(); if (i) this.say(valid ? `${defOf(s).name} at ${x},${y}: fits. Press the tick.` : (this.scene.ghostInfo && this.scene.ghostInfo.index >= 0 ? 'It does not fit there.' : this.why(i, s, x, y) ?? 'It does not fit there.')); this.layout(); },
    }, this.art);
    this.scene.onFrame = () => this.layout();
    const top = el('div', 'cv-top'), back = el('button', 'cv-back', '&#8249; Map'); back.setAttribute('aria-label', 'Back to the map');
    back.onclick = () => this.exit();
    this.fundsEl.title = 'Treasury in millions. Taxes arrive every game hour and units cost upkeep (Intel, Budget).';
    this.fundsEl.onclick = () => this.say('Treasury, in millions. Taxes arrive every game hour; units cost upkeep by readiness.');
    top.append(back, this.nameEl, this.fundsEl);
    const head = el('header'), close = el('button', '', '&times;'); close.setAttribute('aria-label', 'Close'); close.onclick = () => this.closeSheet();
    head.append(this.sheetTitle, close); this.sheetEl.append(head, this.body);
    this.pair.hidden = true; this.pair.append(this.ok, this.no);
    this.ok.setAttribute('aria-label', 'Confirm'); this.no.setAttribute('aria-label', 'Cancel');
    this.ok.onclick = () => { this.scene.confirmGhost(); this.pair.hidden = true; this.refresh(); };
    this.no.onclick = () => { this.scene.endGhost(); this.pair.hidden = true; this.say('Cancelled.'); };
    this.alarm.hidden = true; this.ui.append(top, this.alarm, this.sw, this.hintEl, this.bubs, this.chip, this.rad, this.pair, this.devBar, this.sheetEl, this.dock);
    this.root.append(this.canvas, this.ui);
    this.sheetEl.addEventListener('pointerdown', () => { this.touchUntil = performance.now() + 700; });
    this.sheetEl.addEventListener('click', (e) => this.sheetClick(e));
    this.dock.addEventListener('click', (e) => this.dockClick(e));
    this.rad.addEventListener('click', (e) => this.radClick(e));
    this.bubs.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.cv-bub')) { this.host.cmd({ type: 'collect', owner: 0, node: this.node }); this.say('Collected into the treasury.'); } });
  }

  // ---------- life cycle ----------
  /** Mount into the page and show the place `node`. */
  async open(node: number, parent: HTMLElement = document.body): Promise<void> {
    this.node = node; parent.append(this.root);
    await this.art.load('./packs/art');
    const r = this.root.getBoundingClientRect();
    await this.scene.start(this.canvas, Math.round(r.width) || innerWidth, Math.round(r.height) || innerHeight, Math.min(2, devicePixelRatio || 1), this.host.dark);
    this.started = true;
    addEventListener('resize', this.onResize);
    requestAnimationFrame(() => this.root.classList.add('cv-in'));
    this.refresh();
  }
  private onResize = (): void => { const r = this.root.getBoundingClientRect(); this.scene.resize(Math.round(r.width), Math.round(r.height)); };
  /** Back to the map: fade out, then free the scene and tell the host. */
  exit(): void {
    if (this.gone) return; this.gone = true; this.root.classList.remove('cv-in');
    setTimeout(() => this.destroy(), 230); this.host.onExit();
  }
  destroy(): void { this.gone = true; removeEventListener('resize', this.onResize); try { this.scene.destroy(); } catch { /* already gone */ } this.root.remove(); }
  /** Switch to another of your compounds. */
  show(node: number): void { this.node = node; this.sel = null; this.closeSheet(); this.scene.endGhost(); this.pair.hidden = true; this.lastBub = ''; this.lastView = ''; this.refresh(); }

  // ---------- state ----------
  private ind(): Industry | undefined { return this.host.state().industry.find((x) => x.node === this.node); }
  private why(i: Industry, s: number, x?: number, y?: number): string | null { const st = this.host.state(); return buildWhyView(i, this.host.tier(this.node), st.funds, st.occupied(this.node), s, x, y); }
  private say(t: string): void { this.hintEl.textContent = t; this.hintEl.classList.add('on'); clearTimeout(this.hintTimer); this.hintTimer = window.setTimeout(() => this.hintEl.classList.remove('on'), 3800); }
  /** Levels (or instances) of a structure counting the jobs already in the build queue. */
  private plan(i: Industry, s: number): number { return (i.levels[s] ?? 0) + (i.building?.[0] === s ? 1 : 0) + i.waiting.filter((j) => j[0] === s).length; }
  /** The build queue as jobs in order: the one under way (hours left), then the waiting ones (full time). */
  private jobs(i: Industry): { s: number; lvl: number; hrs: number; active: boolean }[] {
    const out: { s: number; lvl: number; hrs: number; active: boolean }[] = [], seen: Record<number, number> = {};
    const add = (s: number, hrs: number, active: boolean): void => { seen[s] = (seen[s] ?? i.levels[s] ?? 0) + 1; out.push({ s, lvl: seen[s] as number, hrs, active }); };
    if (i.building) add(i.building[0], i.building[1], true);
    for (const [s] of i.waiting) add(s, 0, false);
    for (const j of out) if (!j.active) j.hrs = buildHours(j.s, j.lvl);
    return out;
  }
  private selIndex(i: Industry): number { if (!this.sel) return -1; let seen = 0; for (let k = 0; k < i.lay.length; k++) if (i.lay[k]![0] === this.sel.s) { if (seen === this.sel.n) return k; seen++; } return -1; }

  /** Call after every snapshot (and after your own commands). */
  update(): void { if (this.started && !this.gone) this.refresh(); }
  private refresh(): void {
    if (!this.started || this.gone) return;
    const st = this.host.state(), i = this.ind();
    if (!i || !i.size) { this.say('You no longer hold this compound.'); this.exit(); return; }
    const k = this.selIndex(i); if (this.sel && k < 0) this.sel = null;
    const view: CompoundView = { size: i.size, items: i.lay.map(([s, x, y, hp, stv]) => ({ s, x, y, hp, st: stv })), site: i.site };
    const vkey = JSON.stringify(view) + '|' + k; if (vkey !== this.lastView) { this.lastView = vkey; this.scene.setView(view); this.scene.setSelected(k); }
    const tier = this.host.tier(this.node), cap = i.cap ? 'National capital' : i.cmp === 2 ? 'Military base' : 'City compound';
    this.nameEl.innerHTML = `<b>${this.host.name(this.node)}</b><small>${cap} · ${i.size}×${i.size} · ${i.lay.length} structure${i.lay.length === 1 ? '' : 's'}${i.building ? ' · building' : ''}</small>`;
    this.fundsEl.textContent = '$' + Math.round(st.funds).toLocaleString() + 'M';
    this.scene.setLife({ size: i.size, items: i.lay.map(([s, x, y, hp]) => ({ s, x, y, hp })), garrison: i.gar, garMax: i.garMax, parked: this.host.unitsAt(this.node), queued: i.queues.reduce((t, x) => t + x[1].length, 0), building: !!i.building, integrity: i.integrity, clock: st.seconds ?? 12 * 3600,
      assault: st.assaults?.find((a) => a.node === this.node) ? (() => { const a = st.assaults?.find((q) => q.node === this.node) as AssaultView; return { front: a.front, att: a.att, phase: a.phase }; })() : null });
    // switcher
    const all = st.industry.filter((x) => x.size > 0).sort((a, b) => b.cap - a.cap || a.node - b.node), swHtml = all.length > 1 ? all.map((x) => `<button data-n="${x.node}"${x.node === this.node ? ' class="on"' : ''}>${x.cap ? '★ ' : ''}${this.host.name(x.node)}</button>`).join('') : '';
    if (swHtml !== this.lastSw) { this.lastSw = swHtml; this.sw.innerHTML = swHtml; this.sw.onclick = (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-n]'); if (b) this.show(Number(b.dataset['n'])); }; }
    // dock
    const bank = i.lay.reduce((t, l) => t + (l[4] || 0), 0), units = this.host.unitsAt(this.node), q = i.queues.reduce((t, x) => t + x[1].length, 0);
    const as = st.assaults?.find((a) => a.node === this.node);
    if (as) { this.alarm.hidden = false; this.alarm.innerHTML = `<b>Base under assault</b> · ${PHASES[as.phase] ?? ''} · ${hm(as.hours)} to the phase end<small>Attack ${as.att} against ${as.def} at the ${POSTS[as.front]?.toLowerCase()}. Garrison ${as.gar} of ${as.garMax}.</small>`; } else this.alarm.hidden = true;
    const dock = (as ? `<button data-d="defend" class="warn${this.sheet?.kind === 'defend' ? ' on' : ''}">Defend<small>emergency orders</small></button>` : '') + `<button data-d="build"${this.sheet?.kind === 'build' ? ' class="on"' : ''}>Build<small>${i.building ? `${1 + i.waiting.length} queued · ${hm(i.building[1])}` : 'structures'}</small></button>`
      + `<button data-d="train"${this.sheet?.kind === 'train' ? ' class="on"' : ''}>Units<small>${q ? q + ' in queue' : 'train'}</small></button>`
      + (bank >= 1 ? `<button data-d="collect">Collect<small>$${Math.floor(bank)}M</small></button>` : '')
      + `<button data-d="deploy" class="go">Deploy<small>${units ? units + ' at the gate' : 'to the map'}</small></button>`;
    if (this.dock.dataset['h'] !== dock) { this.dock.dataset['h'] = dock; this.dock.innerHTML = dock; }
    void tier; this.renderSheet(i); this.renderRadial(i); this.renderBubbles(i); this.layout();
  }

  // ---------- dock and sheets ----------
  private dockClick(e: Event): void {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-d]'); if (!b) return; const d = b.dataset['d'];
    if (d === 'defend') this.openSheet(this.sheet?.kind === 'defend' ? null : { kind: 'defend' });
    else if (d === 'build') this.openSheet(this.sheet?.kind === 'build' ? null : { kind: 'build' });
    else if (d === 'train') this.openSheet(this.sheet?.kind === 'train' ? null : { kind: 'train', s: -1 });
    else if (d === 'collect') { this.host.cmd({ type: 'collect', owner: 0, node: this.node }); this.say('Collected into the treasury.'); }
    else if (d === 'deploy') { const n = this.host.unitsAt(this.node); this.host.deploy(this.node); this.say(n ? `${n} unit${n === 1 ? '' : 's'} leave through the gate.` : 'The gate opens. Train units first to have something to send.'); this.exit(); }
  }
  /** Emergency orders (4B.7): garrison posts in steps of 10 %, two presets, and the reserve. */
  private defendClick(dp: HTMLElement | null, dpre: HTMLElement | null, dres: HTMLElement | null): void {
    const as = this.host.state().assaults?.find((a) => a.node === this.node); if (!as) return;
    let s = [...as.posts];
    if (dres) { this.host.cmd({ type: 'reserve', owner: 0, node: this.node }); this.say('The reserve is committed.'); this.lastSheet = ''; return; }
    if (dpre) s = dpre.dataset['dpre'] === 'front' ? (as.front <= 1 ? [35, 35, 10, 10, 10] : s.map((_, k) => (k === as.front ? 60 : 10))) : [20, 20, 20, 20, 20];
    else if (dp) {
      const [ks, sign] = (dp.dataset['dp'] as string).split(':'), k = Number(ks), step = 10;
      if (sign === '+') { let j = -1; s.forEach((v, q) => { if (q !== k && v > 0 && (j < 0 || v > (s[j] as number))) j = q; }); if (j >= 0) { const m = Math.min(step, s[j] as number); s[j] = (s[j] as number) - m; s[k] = (s[k] as number) + m; } }
      else { const to = k === as.front ? s.findIndex((_, q) => q !== k) : as.front, m = Math.min(step, s[k] as number); s[k] = (s[k] as number) - m; s[to] = (s[to] as number) + m; }
    }
    this.host.cmd({ type: 'posts', owner: 0, node: this.node, shares: s }); this.lastSheet = '';
  }
  private openSheet(s: Sheet | null): void { this.sheet = s; this.sel = null; this.armed = ''; this.lastSheet = ''; this.scene.endGhost(); this.pair.hidden = true; this.refresh(); }
  private closeSheet(): void { if (this.sheet) { this.sheet = null; this.armed = ''; this.lastSheet = ''; this.refresh(); } }
  private renderSheet(i: Industry): void {
    const sh = this.sheet; this.sheetEl.classList.toggle('on', !!sh); if (!sh) return;
    if (performance.now() < this.touchUntil) return; // keep the buttons still under a finger
    const st = this.host.state(), tier = this.host.tier(this.node); let title = '', html = '';
    if (sh.kind === 'defend') {
      title = 'Emergency orders';
      const as = st.assaults?.find((a) => a.node === this.node);
      if (!as) html = '<p class="cv-note">The compound is not under assault. When it is, you can stand the garrison at the posts below and commit the reserve.</p>';
      else {
        const rows = POSTS.map((name, k) => `<div class="cv-row"><div><b>${name}${k === as.front ? ' <span class="cv-tag">under attack</span>' : ''}</b><small>${Math.round(as.posts[k] as number)} % · about ${(as.gar * (as.posts[k] as number) / 100).toFixed(1)} men</small></div><div class="cv-step"><button data-dp="${k}:-" aria-label="Fewer at ${name}">&minus;</button><button data-dp="${k}:+" aria-label="More at ${name}">+</button></div></div>`).join('');
        const why = st.funds < RESERVE_COST ? `Needs $${RESERVE_COST}M` : '';
        const mode = `<div class="cv-acts"><button class="cv-act${as.cmd ? '' : ' on'}" data-dmode="emg">Emergency orders</button><button class="cv-act${as.cmd ? ' on' : ''}" data-dmode="cmd">Take command</button></div>`;
        const SHORT = ['Gate', 'Walls', 'Defs', 'Inner', 'CP'];
        const squads = as.squads.map((q, k) => {
          const [n, at, to, left, ctr] = q as [number, number, number, number, number];
          const where = to >= 0 ? `walking to ${POSTS[to]?.toLowerCase()}, ${hm((left * 6) / 3600)}` : `at the ${POSTS[at]?.toLowerCase()}${ctr ? ', counter-attacking' : ''}`;
          const dest = to >= 0 ? to : at;
          return `<div class="cv-row"><div><b>Squad ${k + 1}</b><small>${n.toFixed(1)} men, ${where}</small></div><div class="cv-step">${SHORT.map((sh, p) => `<button data-sq="${k}:${p}"${p === dest ? ' disabled' : ''} aria-label="Send squad ${k + 1} to the ${POSTS[p]?.toLowerCase()}">${sh}</button>`).join('')}<button data-sqc="${k}"${to >= 0 || ctr ? ' disabled' : ''} aria-label="Counter-attack with squad ${k + 1}">Hit</button></div></div>`;
        }).join('');
        const reserve = `<button class="cv-act" data-dres="1"${why ? ' disabled' : ''}>Commit the reserve: $${RESERVE_COST}M, +${RESERVE_POINTS} men${why ? ' (' + why + ')' : ''}</button>`;
        html = `<p class="cv-note">${PHASES[as.phase]} phase: the enemy attacks the <b>${POSTS[as.front]?.toLowerCase()}</b> with ${as.att}; the defence there is ${as.def}. It breaks through if its attack is still higher when the phase ends in ${hm(as.hours)}. ${as.fails ? `Thrown back ${as.fails} time${as.fails === 1 ? '' : 's'} so far.` : ''}</p>`
          + mode + (as.cmd ? `<h4>Squads</h4>${squads}<div class="cv-acts">${reserve}</div><p class="cv-note">Take command: send each squad to a post (Gate, Walls, Defences, Inner ring, Command post). A squad walks about ten minutes per step and defends only where it stands, so moving it leaves the old post thinner. Hit orders a counter-attack: the squad loses 15 % of itself for 35 % more defence at its post until the phase ends. Emergency orders gives the posts back as percentages at once.</p>` : `<h4>Garrison posts</h4>${rows}<div class="cv-acts"><button class="cv-act" data-dpre="front">Mass at the point of attack</button><button class="cv-act" data-dpre="even">Spread evenly</button><button class="cv-act" data-dres="1"${why ? ' disabled' : ''}>Commit the reserve: $${RESERVE_COST}M, +${RESERVE_POINTS} men${why ? ' (' + why + ')' : ''}</button></div>`
          + '<p class="cv-note">The + button takes 10 % from the biggest other post; the minus button sends 10 % to the point of attack. Towers and bunkers near the gate add to the gate, others to the walls or defences, so where you built them matters.</p>');
      }
    } else if (sh.kind === 'build') {
      title = 'Build';
      const cards = hosts(tier).filter((s) => !defOf(s).national || i.cap).map((s) => {
        const d = defOf(s), lvl = this.plan(i, s), cap = maxLevel(tier, s), next = lvl + 1, why = this.why(i, s);
        const room = why && /does not fit|no room/i.test(why); // a full compound still lists the structure but says why
        const sub = lvl >= cap ? 'At its limit' : `$${buildCost(s, next)}M · ${hm(buildHours(s, next))}`;
        return `<button class="cv-card${why ? ' off' : ''}" data-b="${s}"><b>${d.name}</b><small>${d.multi ? `${lvl} of ${cap} built` : `Level ${lvl} of ${cap}`}${d.soon ? ' · effect later' : ''}</small><small>${sub}</small>${why && !room && lvl < cap ?`<small class="why">${why}</small>` : ''}${room ? `<small class="why">${why}</small>` : ''}</button>`;
      }).join('');
      const jobs = this.jobs(i), last = (n: number): boolean => !jobs.slice(n + 1).some((j) => j.s === (jobs[n] as { s: number }).s);
      const qHtml = jobs.length ? `<h4>Build queue (${jobs.length} of ${BUILD_QUEUE_MAX})</h4>` + jobs.map((j, n) => `<div class="cv-row"><div><b>${defOf(j.s).name}${defOf(j.s).multi ? '' : ' ' + j.lvl}</b><small>${j.active ? `Under way, ${hm(j.hrs)} left` : `Waiting, ${hm(j.hrs)} once it starts`}</small>${j.active ? `<div class="cv-bar"><i style="width:${Math.max(4, Math.min(100, 100 - (j.hrs / Math.max(0.1, buildHours(j.s, j.lvl))) * 100))}%"></i></div>` : ''}</div><button data-cb="${n}"${last(n) ? '' : ' disabled'}>Cancel</button></div>`).join('') : '';
      html = `${qHtml}<h4>Structures</h4><div class="cv-grid">${cards}</div><p class="cv-note">Tap a structure to place it on the grid, or to raise a level. The first level of a structure is cheap and quick; upgrades cost more and take longer. Money is paid when you queue a job (cancel gives half back). Builds run one after another in this queue; the unit lines under Units run at the same time. Work pauses while troops are taking the place or your bills are unpaid.</p>`;
    } else if (sh.kind === 'train') {
      title = sh.s >= 0 ? `Train at ${defOf(sh.s).name.toLowerCase()}` : 'Train units';
      const rows: string[] = [];
      NEEDS.forEach(([s, need], kind) => {
        if (!hosts(tier).includes(s) || (sh.s >= 0 && s !== sh.s) || (i.levels[s] ?? 0) < 1) return;
        const why = trainWhyView(i, st.funds, st.done, kind), name = KINDS[kind]?.name ?? 'Unit';
        rows.push(`<div class="cv-row"><div><b>${name}</b><small>$${unitCost(kind)}M · about ${hm(trainHoursView(i, kind))} · ${defOf(s).name} ${need}</small>${why ? `<small class="why">${why}</small>` : ''}</div><button data-t="${kind}"${why ? ' disabled' : ''}>Train</button></div>`);
      });
      const q = i.queues.flatMap(([s, jobs]) => jobs.map(([kind, hrs], idx) => `<div class="cv-row"><div><b>${KINDS[kind]?.name}</b><small>${defOf(s).name} line${idx === 0 ? `, ${hm(hrs)} left` : ', waiting'}</small>${idx === 0 ? `<div class="cv-bar"><i style="width:${Math.max(4, Math.min(100, 100 - (hrs / Math.max(0.1, trainHoursView(i, kind))) * 100))}%"></i></div>` : ''}</div><button data-c="${s}:${idx}">Cancel</button></div>`));
      html = (rows.length ? rows.join('') : '<p class="cv-note">Nothing can be trained here yet: build a barracks, motor pool or another producing structure first.</p>')
        + (q.length ? `<h4>In production (cancel gives half back)</h4>${q.join('')}` : '') + `<p class="cv-note">Each producing structure has its own line of up to ${QUEUE_MAX}. Finished units appear at the gate; Deploy sends them out.</p>`;
    } else {
      const d = defOf(sh.s), lvl = i.levels[sh.s] ?? 0, pl = this.plan(i, sh.s), cap = maxLevel(tier, sh.s); title = d.name;
      let seen = 0, it: Industry['lay'][number] | undefined; for (const l of i.lay) if (l[0] === sh.s) { if (seen === sh.n) { it = l; break; } seen++; }
      const kv = (a: string, b: string): string => `<div class="cv-kv"><span>${a}</span><span>${b}</span></div>`;
      const up = d.multi ? null : this.why(i, sh.s), canUp = !d.multi && pl < cap;
      html = kv(d.multi ? 'Built' : 'Level', `${d.multi ? lvl : lvl} of ${cap}`) + (it ? kv('Health', `${it[3]} %`) : '') + (it && it[4] ? kv('Stored', `$${it[4]}M`) : '') + kv('Footprint', footOf(sh.s).join('×') + ' tiles')
        + `<p class="cv-note">${d.why}${d.soon ? ' Its main effect arrives in a later update; it is built and counted already.' : ''} ${NEXT_TO[sh.s] ?? ''}</p><div class="cv-acts">`
        + (canUp ? `<button class="cv-act" data-u="${sh.s}"${up ? ' disabled' : ''}>Upgrade to ${pl + 1}: $${buildCost(sh.s, pl + 1)}M, ${hm(buildHours(sh.s, pl + 1))}</button>` : '')
        + (d.produces ? `<button class="cv-act" data-go="train:${sh.s}">Train units</button>` : '')
        + `<button class="cv-act" data-mv="${sh.s}:${sh.n}">Move ($${MOVE_COST}M)</button>`
        + `<button class="cv-act warn" data-dm="${sh.s}:${sh.n}">${this.armed === `dm:${sh.s}:${sh.n}` ? 'Tap again to demolish' : 'Demolish (half back)'}</button></div>`
        + (up && canUp ? `<p class="cv-note">${up}</p>` : '');
    }
    const key = title + html; if (key === this.lastSheet) return; this.lastSheet = key; this.sheetTitle.textContent = title; this.body.innerHTML = html;
  }
  private sheetClick(e: Event): void {
    const t = e.target as HTMLElement, i = this.ind(); if (!i) return;
    const dmode = t.closest<HTMLElement>('[data-dmode]'), sq = t.closest<HTMLElement>('[data-sq]'), sqc = t.closest<HTMLElement>('[data-sqc]');
    if (dmode) { this.host.cmd({ type: 'command', owner: 0, node: this.node, on: dmode.dataset['dmode'] === 'cmd' }); this.say(dmode.dataset['dmode'] === 'cmd' ? 'You command the squads yourself.' : 'The garrison follows the posts again.'); this.lastSheet = ''; return; }
    if (sq) { const [k, p] = (sq.dataset['sq'] as string).split(':').map(Number) as [number, number]; this.host.cmd({ type: 'squad', owner: 0, node: this.node, squad: k, to: p }); this.lastSheet = ''; return; }
    if (sqc) { this.host.cmd({ type: 'squad', owner: 0, node: this.node, squad: Number(sqc.dataset['sqc']), to: 0, counter: true }); this.say('The squad charges: it pays men for a stronger stand.'); this.lastSheet = ''; return; }
    const dp = t.closest<HTMLElement>('[data-dp]'), dpre = t.closest<HTMLElement>('[data-dpre]'), dres = t.closest<HTMLElement>('[data-dres]');
    if (dp || dpre || dres) { this.defendClick(dp, dpre, dres); return; }
    const cb = t.closest<HTMLElement>('[data-cb]');
    if (cb) { this.host.cmd({ type: 'cancelBuild', owner: 0, node: this.node, index: Number(cb.dataset['cb']) }); this.lastSheet = ''; this.say('Cancelled: half the price is back.'); return; }
    const b = t.closest<HTMLElement>('[data-b]'), tr = t.closest<HTMLElement>('[data-t]'), c = t.closest<HTMLElement>('[data-c]'), u = t.closest<HTMLElement>('[data-u]'), go = t.closest<HTMLElement>('[data-go]'), mv = t.closest<HTMLElement>('[data-mv]'), dm = t.closest<HTMLElement>('[data-dm]');
    if (b) this.pickStructure(Number(b.dataset['b']));
    else if (tr) { this.host.cmd({ type: 'train', owner: 0, node: this.node, kind: Number(tr.dataset['t']) }); this.lastSheet = ''; this.say(`${KINDS[Number(tr.dataset['t'])]?.name} queued.`); }
    else if (c) { const [s, idx] = (c.dataset['c'] as string).split(':').map(Number) as [number, number]; this.host.cmd({ type: 'cancelTrain', owner: 0, node: this.node, structure: s, index: idx }); this.lastSheet = ''; this.say('Cancelled: half the price is back.'); }
    else if (u) { this.host.cmd({ type: 'build', owner: 0, node: this.node, structure: Number(u.dataset['u']) }); this.say('Upgrade started.'); this.closeSheet(); }
    else if (go) { const [, s] = (go.dataset['go'] as string).split(':').map(Number); this.openSheet({ kind: 'train', s: s as number }); }
    else if (mv) { const [s, n] = (mv.dataset['mv'] as string).split(':').map(Number) as [number, number]; this.startMove(s, n); }
    else if (dm) {
      const key = `dm:${dm.dataset['dm']}`;
      if (this.armed !== key) { this.armed = key; this.lastSheet = ''; this.refresh(); return; }
      const [s, n] = (dm.dataset['dm'] as string).split(':').map(Number) as [number, number]; this.host.cmd({ type: 'demolish', owner: 0, node: this.node, structure: s, index: n }); this.say('Demolished: half the price is back.'); this.sel = null; this.closeSheet();
    }
  }
  /** A structure was picked from the catalogue: raise a level at once, or drop a ghost on the grid to place a new one. */
  private pickStructure(s: number): void {
    const i = this.ind(); if (!i) return; const d = defOf(s), lvl = this.plan(i, s), why = this.why(i, s);
    if (why) { this.say(why); return; }
    if (!d.multi && lvl > 0) { this.host.cmd({ type: 'build', owner: 0, node: this.node, structure: s }); this.say(`${d.name}: level ${lvl + 1} started.`); this.closeSheet(); return; }
    this.sheet = null; this.lastSheet = ''; this.sheetEl.classList.remove('on'); this.scene.beginGhost(s); this.say(`Drag the ${d.name.toLowerCase()} onto the grid, then press the tick.`); this.refresh();
  }
  private startMove(s: number, n: number): void {
    const i = this.ind(); if (!i) return; let seen = 0, idx = -1; for (let k = 0; k < i.lay.length; k++) if (i.lay[k]![0] === s) { if (seen === n) { idx = k; break; } seen++; }
    if (idx < 0) return; this.sheet = null; this.lastSheet = ''; this.sheetEl.classList.remove('on'); this.sel = null; this.scene.beginGhost(s, idx); this.say(`Move the ${defOf(s).name.toLowerCase()}: drag it, then press the tick.`); this.refresh();
  }

  // ---------- radial menu ----------
  private radActions(i: Industry): { id: string; label: string; sub?: string; off?: boolean }[] {
    if (!this.sel) return []; const s = this.sel.s, d = defOf(s), cap = maxLevel(this.host.tier(this.node), s), acts: { id: string; label: string; sub?: string; off?: boolean }[] = [{ id: 'info', label: 'Info' }];
    const pl = this.plan(i, s);
    if (!d.multi && pl < cap) acts.push({ id: 'up', label: 'Upgrade', sub: `$${buildCost(s, pl + 1)}M`, off: !!this.why(i, s) });
    const l = i.lay[this.selIndex(i)];
    if (l && l[4] >= 1) acts.push({ id: 'collect', label: 'Collect', sub: `$${Math.floor(l[4])}M` });
    else if (d.produces) acts.push({ id: 'train', label: 'Train' });
    acts.push({ id: 'move', label: 'Move' });
    return acts;
  }
  private renderRadial(i: Industry): void {
    const acts = this.radActions(i), sel = this.sel, key = sel ? `${sel.s}:${sel.n}:` + acts.map((a) => a.id + (a.off ? 0 : 1) + (a.sub ?? '')).join(',') : '';
    this.rad.classList.toggle('on', !!sel && !this.sheet && !this.scene.ghostInfo);
    if (key === this.lastRad) return; this.lastRad = key;
    if (!sel) { this.rad.innerHTML = ''; return; }
    const l = i.lay[this.selIndex(i)];
    this.rad.innerHTML = `<div class="lab">${defOf(sel.s).name}${l ? ` · ${l[3]} %` : ''}</div>` + acts.map((a, k) => `<button data-r="${a.id}" data-k="${k}" class="${a.off ? 'dis' : ''}">${a.label}${a.sub ? `<small>${a.sub}</small>` : ''}</button>`).join('');
  }
  private radClick(e: Event): void {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-r]'), sel = this.sel, i = this.ind(); if (!b || !sel || !i) return;
    const a = b.dataset['r'];
    if (a === 'info') this.openSheetKeepSel({ kind: 'info', s: sel.s, n: sel.n });
    else if (a === 'up') { const why = this.why(i, sel.s); if (why) { this.say(why); return; } this.host.cmd({ type: 'build', owner: 0, node: this.node, structure: sel.s }); this.say(`${defOf(sel.s).name}: level ${(i.levels[sel.s] ?? 0) + 1} started.`); this.sel = null; this.refresh(); }
    else if (a === 'train') this.openSheet({ kind: 'train', s: sel.s });
    else if (a === 'collect') { this.host.cmd({ type: 'collect', owner: 0, node: this.node }); this.say('Collected into the treasury.'); this.sel = null; this.refresh(); }
    else if (a === 'move') this.startMove(sel.s, sel.n);
  }
  private openSheetKeepSel(s: Sheet): void { this.sheet = s; this.armed = ''; this.lastSheet = ''; this.refresh(); }

  // ---------- bubbles, timer and screen positions ----------
  private renderBubbles(i: Industry): void {
    const wells = i.lay.map((l, k) => ({ l, k })).filter(({ l }) => l[0] === 21 && l[4] >= 1), key = wells.map(({ k, l }) => `${k}:${Math.floor(l[4])}`).join(',');
    if (key !== this.lastBub) { this.lastBub = key; this.bubs.innerHTML = wells.map(({ k, l }) => `<button class="cv-bub" data-k="${k}" aria-label="Collect $${Math.floor(l[4])} million">$${Math.floor(l[4])}M</button>`).join(''); }
    this.chip.style.display = i.building && !this.sel ? '' : 'none'; if (i.building) this.chip.textContent = `${defOf(i.building[0]).name} · ${hm(i.building[1])}`;
  }
  /** Reposition everything that floats over the scene (called after every render of the scene). */
  private layout(): void {
    const i = this.ind(); if (!i || !this.started) return;
    const a = this.scene.ghostAnchor; this.pair.hidden = !a;
    if (a) { this.pair.style.left = a[0] + 'px'; this.pair.style.top = a[1] - 6 + 'px'; this.ok.disabled = !this.scene.ghostInfo?.valid; }
    this.rad.classList.toggle('on', !!this.sel && !this.sheet && !this.scene.ghostInfo);
    const k = this.selIndex(i), l = k >= 0 ? i.lay[k] : undefined;
    if (l) {
      let [ax, ay] = this.scene.anchorOf(l[0], l[1], l[2]); const W = this.root.clientWidth, flip = ay < 210; ax = Math.max(84, Math.min(W - 84, ax)); ay = Math.max(70, ay);
      this.rad.style.transform = `translate(${ax}px, ${ay}px)`;
      const btns = this.rad.querySelectorAll<HTMLElement>('button'), n = btns.length;
      btns.forEach((b, j) => { const th = ((j - (n - 1) / 2) * 50 * Math.PI) / 180, R = 78; b.style.left = Math.sin(th) * R + 'px'; b.style.top = (flip ? 1 : -1) * Math.cos(th) * R + (flip ? 30 : 0) + 'px'; });
      const lab = this.rad.querySelector<HTMLElement>('.lab'); if (lab) { lab.style.marginTop = flip ? '168px' : '-122px'; lab.style.transform = `translate(-50%, ${flip ? '0' : '-100%'})`; }
    }
    this.bubs.querySelectorAll<HTMLElement>('.cv-bub').forEach((b) => { const it = i.lay[Number(b.dataset['k'])]; if (!it) return; const [bx, by] = this.scene.anchorOf(it[0], it[1], it[2]); b.style.left = bx + 'px'; b.style.top = by - 4 + 'px'; });
    if (i.building) {
      let cx = this.root.clientWidth / 2, cy = this.root.clientHeight / 2;
      if (i.site) [cx, cy] = this.scene.anchorOf(i.site[0], i.site[1], i.site[2]); else { const it = i.lay.find((q) => q[0] === (i.building as [number, number])[0]); if (it) [cx, cy] = this.scene.anchorOf(it[0], it[1], it[2]); }
      this.chip.style.left = cx + 'px'; this.chip.style.top = cy + 'px';
    }
  }
  /** Test helper: where a tile is on screen. */
  screenOfTile(x: number, y: number): [number, number] { return this.scene.screenOfTile(x, y); }
  get sceneRef(): CityScene { return this.scene; }
}
