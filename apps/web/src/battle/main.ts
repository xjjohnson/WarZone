import '../style.css';
import '../map/map.css';
import './battle.css';
import { KINDS, CATS, SYSTEM_NAMES, ENGAGE_M, BROKEN, ROUND_TICKS, canManeuver, type Snapshot, type Contact, type FromWorker, type ToWorker, type BattleEvent } from '@frontline/sim';
import { loadPlace, CONTACT_AT } from './place.js';
import { bandOf, ECHELON, FIGURES, formation, figureCount, type Band } from './units.js';

// Battlefield view (design 16.4, style A): a top-down tactical map. Zoomed out, units are small map symbols; in the
// middle band they are NATO-style counters with echelon marks; zoomed in, each counter breaks up into its vehicles or
// soldiers with health bars. Tap to select, tap the ground to move, Select all, Stop, a minimap and an objective banner.
// This page runs a self-contained skirmish on a practice range; the map's "Zoom to battle" will open the same view.

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('bf'), ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
const mini = $<HTMLCanvasElement>('mini'), mctx = mini.getContext('2d') as CanvasRenderingContext2D;

// ---------- the range: 10 km wide, 14 km deep, y grows southwards (screen down) ----------
const AX0 = -5000, AX1 = 5000, AY0 = -7000, AY1 = 7000;
const ME = 0, FOE = 1;
const ARMOUR = 1, FOOT = 2, RECON = 3, DECOY = 4;
interface Spawn { kind: number; x: number; y: number; name: string }
const OWN: Spawn[] = [
  { kind: ARMOUR, x: -1600, y: 4600, name: 'A Company' }, { kind: ARMOUR, x: 0, y: 4900, name: 'B Company' }, { kind: ARMOUR, x: 1600, y: 4600, name: 'C Company' },
  { kind: FOOT, x: -2400, y: 5600, name: '1 Platoon' }, { kind: FOOT, x: -800, y: 5800, name: '2 Platoon' }, { kind: FOOT, x: 800, y: 5800, name: '3 Platoon' }, { kind: FOOT, x: 2400, y: 5600, name: '4 Platoon' },
  { kind: RECON, x: 0, y: 3600, name: 'Recon Platoon' },
];
const ENEMY: Spawn[] = [
  { kind: ARMOUR, x: -1200, y: -3200, name: '' }, { kind: ARMOUR, x: 1400, y: -3000, name: '' },
  { kind: FOOT, x: -2600, y: -2600, name: '' }, { kind: FOOT, x: -400, y: -2500, name: '' }, { kind: FOOT, x: 900, y: -2400, name: '' }, { kind: FOOT, x: 2800, y: -2700, name: '' },
  { kind: DECOY, x: 300, y: -4200, name: '' },
];
const nameOf = (id: number): string => OWN[id]?.name ?? `Unit ${id}`;

// ---------- terrain: painted once from seeded noise (fields, woods, the ridge, a road and a creek) ----------
const TPX = 10; // metres per terrain pixel
function noise(seed: number): (x: number, y: number) => number {
  const h = (i: number, j: number): number => { let n = (i * 374761393 + j * 668265263 + seed * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
}
const n1 = noise(7), n2 = noise(11), n3 = noise(23);
const ridgeY = (x: number): number => -2900 + 500 * Math.sin(x / 1700) + 220 * Math.sin(x / 530);
const roadX = (y: number): number => 300 * Math.sin(y / 2100) + 120 * Math.sin(y / 700);
const creekY = (x: number): number => 1200 + 700 * Math.sin(x / 2600 + 1) + 160 * Math.sin(x / 400);
/** Height in metres, for shading only (the sim treats the range as open ground). */
const height = (x: number, y: number): number => 120 * Math.exp(-(((y - ridgeY(x)) / 900) ** 2)) + 40 * n1(x / 1400, y / 1400) + 12 * n2(x / 300, y / 300);
function paintTerrain(): HTMLCanvasElement {
  const w = (AX1 - AX0) / TPX, h = (AY1 - AY0) / TPX, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d') as CanvasRenderingContext2D, img = g.createImageData(w, h);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const x = AX0 + px * TPX, y = AY0 + py * TPX, e = height(x, y), i = (py * w + px) * 4;
    const sh = Math.max(0.7, Math.min(1.3, 1 + (height(x - 20, y - 20) - e) * 0.03));
    // fields in a loose patchwork, woods where a second noise is high, drier grass up the ridge
    const plot = n3(Math.floor(x / 420 + n1(x / 2000, y / 2000) * 3), Math.floor(y / 360));
    let r = 104 + plot * 40, gg = 122 + plot * 22, b = 70 + plot * 10;
    const wood = n2(x / 900, y / 900) * 0.7 + n1(x / 250, y / 250) * 0.3;
    if (wood > 0.62) { const k = Math.min(1, (wood - 0.62) * 8); r += (48 - r) * k; gg += (78 - gg) * k; b += (46 - b) * k; }
    const up = Math.min(1, e / 140); r += (150 - r) * up * 0.5; gg += (140 - gg) * up * 0.5; b += (96 - b) * up * 0.5;
    const grain = 0.94 + n2(x / 40, y / 40) * 0.12;
    img.data[i] = r * sh * grain; img.data[i + 1] = gg * sh * grain; img.data[i + 2] = b * sh * grain; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const T = (x: number): number => (x - AX0) / TPX, U = (y: number): number => (y - AY0) / TPX;
  g.lineCap = 'round';
  g.strokeStyle = '#3d6f8f'; g.lineWidth = 2.4; g.beginPath();
  for (let x = AX0; x <= AX1; x += 50) { const y = creekY(x); if (x === AX0) g.moveTo(T(x), U(y)); else g.lineTo(T(x), U(y)); }
  g.stroke();
  g.strokeStyle = '#c9b58c'; g.lineWidth = 2; g.beginPath();
  for (let y = AY0; y <= AY1; y += 50) { const x = roadX(y); if (y === AY0) g.moveTo(T(x), U(y)); else g.lineTo(T(x), U(y)); }
  g.stroke();
  return c;
}
let terrain = paintTerrain();
// Opened from a contact on the real map (?x=&y=&k=): relief and roads come from the map pack around that point.
const q = new URLSearchParams(location.search), realAt = q.has('x') && q.has('y') ? [Number(q.get('x')), Number(q.get('y'))] as [number, number] : null, contactKind = Number(q.get('k') ?? -1);
let objText = 'Clear the ridge to the north';
if (realAt) {
  objText = 'Engage the contact to the north';
  const back = document.getElementById('back') as HTMLAnchorElement | null; if (back) back.href = './map.html';
  const hint = document.getElementById('hint'); if (hint) hint.textContent = 'Loading the ground around the contact…';
  void loadPlace(realAt[0], realAt[1], AX1 - AX0, AY1 - AY0, TPX).then((p) => { if (hint) hint.textContent = p ? 'Real roads and relief from the map. Tap a unit, or Select all' : 'Map data not available here: showing the practice range'; if (p) { terrain = p.canvas; dirty = true; } });
}
{ mctx.imageSmoothingEnabled = true; }

// ---------- camera ----------
const cam = { cx: 0, cy: 1500, s: 0.04 };
let W = 0, H = 0, dpr = 1, minS = 0.03;
const MAX_S = 3;
function resize(): void {
  dpr = Math.min(devicePixelRatio, 3); W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  minS = Math.min(W / (AX1 - AX0), H / (AY1 - AY0));
  cam.s = Math.max(cam.s, minS); clampCam();
}
function clampCam(): void {
  const hw = W / 2 / cam.s, hh = H / 2 / cam.s;
  cam.cx = AX1 - AX0 <= 2 * hw ? 0 : Math.max(AX0 + hw, Math.min(AX1 - hw, cam.cx));
  cam.cy = AY1 - AY0 <= 2 * hh ? (AY0 + AY1) / 2 : Math.max(AY0 + hh, Math.min(AY1 - hh, cam.cy));
}
const X = (x: number): number => (x - cam.cx) * cam.s + W / 2;
const Y = (y: number): number => (y - cam.cy) * cam.s + H / 2;
const wx = (sx: number): number => (sx - W / 2) / cam.s + cam.cx;
const wy = (sy: number): number => (sy - H / 2) / cam.s + cam.cy;
addEventListener('resize', () => { resize(); dirty = true; });
resize();
cam.s = Math.max(minS, W / 9000); clampCam();

// ---------- simulation (the shared worker host) ----------
const sim = new Worker(new URL('../sim.worker.ts', import.meta.url), { type: 'module' });
const send = (m: ToWorker): void => sim.postMessage(m);
let snap: Snapshot | null = null, ratio = 1, dirty = true;
/** Drawn positions ease from the previous tick's position to the new one over about one tick of real time. */
const anim = new Map<number, { x0: number; y0: number; x1: number; y1: number; t0: number; dur: number; hd: number }>();
const orders = new Map<number, [number, number]>();
const hits: { x: number; y: number; t: number }[] = [];
const tracers: { a: number; b: [number, number]; t: number }[] = [];
let lastTick = -1, lastStr = new Map<number, number>();
const pos = (id: number, now: number): [number, number] => {
  const a = anim.get(id); if (!a) return [0, 0];
  const k = a.dur <= 0 ? 1 : Math.min(1, (now - a.t0) / a.dur); return [a.x0 + (a.x1 - a.x0) * k, a.y0 + (a.y1 - a.y0) * k];
};
function start(): void {
  anim.clear(); orders.clear(); hits.length = 0; tracers.length = 0; lastTick = -1; lastStr = new Map(); selected.clear(); snap = null;
  send({ kind: 'init', seed: 42 }); send({ kind: 'viewer', nation: ME });
  for (const u of OWN) send({ kind: 'command', command: { type: 'spawn', owner: ME, x: u.x, y: u.y, kind: u.kind } });
  for (const u of ENEMY) send({ kind: 'command', command: { type: 'spawn', owner: FOE, x: u.x, y: u.y, kind: u.kind } });
  if (realAt && [ARMOUR, FOOT, RECON, 17].includes(contactKind)) send({ kind: 'command', command: { type: 'spawn', owner: FOE, x: CONTACT_AT.x, y: CONTACT_AT.y, kind: contactKind } });
  send({ kind: 'advance', ticks: 1 }); send({ kind: 'speed', ratio });
}
sim.onmessage = (e: MessageEvent<FromWorker>): void => {
  if (e.data.kind !== 'snapshot') return;
  const s = e.data.snapshot, now = performance.now();
  if (s.tick !== lastTick) {
    const dur = ratio > 0 ? Math.min(6000 / ratio, 6000) : 0;
    for (let i = 0; i < s.count; i++) {
      const id = s.id[i] as number, x = s.pos[i * 2] as number, y = s.pos[i * 2 + 1] as number, a = anim.get(id);
      if (!a) { anim.set(id, { x0: x, y0: y, x1: x, y1: y, t0: now, dur, hd: -Math.PI / 2 }); continue; }
      const [cx, cy] = pos(id, now), hd = Math.hypot(x - a.x1, y - a.y1) > 0.5 ? Math.atan2(y - a.y1, x - a.x1) : a.hd;
      anim.set(id, { x0: cx, y0: cy, x1: x, y1: y, t0: now, dur, hd });
      const st = s.str[i] as number, was = lastStr.get(id);
      if (was !== undefined && st < was - 0.01) { hits.push({ x, y, t: now }); fireAt(id, x, y, s.contacts, now); }
      lastStr.set(id, st);
      if (orders.has(id) && s.state[i] === 0) orders.delete(id);
    }
    for (const c of s.contacts) {
      const a = anim.get(-1 - c.unit);
      if (!a) anim.set(-1 - c.unit, { x0: c.x, y0: c.y, x1: c.x, y1: c.y, t0: now, dur, hd: Math.PI / 2 });
      else if (a.x1 !== c.x || a.y1 !== c.y) { const [cx, cy] = pos(-1 - c.unit, now); anim.set(-1 - c.unit, { x0: cx, y0: cy, x1: c.x, y1: c.y, t0: now, dur: dur * 5, hd: Math.atan2(c.y - a.y1, c.x - a.x1) }); }
    }
    lastTick = s.tick;
  }
  snap = s; ratio = e.data.ratio; dirty = true;
  const d = Math.floor(s.seconds / 3600), m = Math.floor((s.seconds % 3600) / 60), sec = s.seconds % 60;
  $('clk').textContent = `${String(d).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')} at ${ratio ? ratio + ':1' : 'paused'}${e.data.behind ? ' (behind)' : ''}`;
  banner(s); if (selected.size) card(); else if (focusFoe >= 0) card();
};
/** When a unit is hit, draw a tracer from the nearest known enemy within weapon range (what the player could see). */
function fireAt(id: number, x: number, y: number, cs: Contact[], now: number): void {
  let best: Contact | null = null, bd = ENGAGE_M;
  for (const c of cs) { const d = Math.hypot(c.x - x, c.y - y); if (d <= bd) { bd = d; best = c; } }
  if (best) tracers.push({ a: id, b: [best.x, best.y], t: now });
}

// ---------- selection and orders ----------
const selected = new Set<number>();
let focusFoe = -1;
const ownIdx = (id: number): number => { if (!snap) return -1; for (let i = 0; i < snap.count; i++) if (snap.id[i] === id) return i; return -1; };
const isOut = (i: number): boolean => !!snap && ((snap.mor[i] as number) <= BROKEN || (snap.str[i] as number) <= 0);
function tap(sx: number, sy: number): void {
  if (!snap) return;
  const now = performance.now();
  // own units first (within 26 px of the counter, or of the formation in the figures band)
  let best = -1, bd = 26;
  for (let i = 0; i < snap.count; i++) { const [x, y] = pos(snap.id[i] as number, now), d = Math.hypot(X(x) - sx, Y(y) - sy); if (d < bd) { bd = d; best = snap.id[i] as number; } }
  if (best >= 0) { focusFoe = -1; if (selected.size === 1 && selected.has(best)) selected.clear(); else { selected.clear(); selected.add(best); } refresh(); return; }
  let foe = -1; bd = 26;
  for (const c of snap.contacts) { const [x, y] = pos(-1 - c.unit, now), d = Math.hypot(X(x) - sx, Y(y) - sy); if (d < bd) { bd = d; foe = c.unit; } }
  if (foe >= 0 && !selected.size) { focusFoe = foe; refresh(); return; }
  if (!selected.size) { focusFoe = -1; refresh(); return; }
  // move the selection, keeping its shape (squeezed to at most 2.4 km across)
  const tx = Math.max(AX0, Math.min(AX1, wx(sx))), ty = Math.max(AY0, Math.min(AY1, wy(sy)));
  const ids = [...selected].filter((id) => { const i = ownIdx(id); return i >= 0 && canManeuver(snap!.kind[i] as number); });
  let mx = 0, my = 0; for (const id of ids) { const [x, y] = pos(id, now); mx += x / ids.length; my += y / ids.length; }
  let spread = 0; for (const id of ids) { const [x, y] = pos(id, now); spread = Math.max(spread, Math.hypot(x - mx, y - my)); }
  const k = spread > 1200 ? 1200 / spread : 1;
  for (const id of ids) {
    const [x, y] = pos(id, now), gx = Math.max(AX0, Math.min(AX1, tx + (x - mx) * k)), gy = Math.max(AY0, Math.min(AY1, ty + (y - my) * k));
    send({ kind: 'command', command: { type: 'maneuver', unit: id, x: gx, y: gy } }); orders.set(id, [gx, gy]);
  }
  ping = { x: tx, y: ty, t: now };
  refresh();
}
let ping: { x: number; y: number; t: number } | null = null;
$('all').addEventListener('click', () => { if (!snap) return; selected.clear(); focusFoe = -1; for (let i = 0; i < snap.count; i++) if (!isOut(i)) selected.add(snap.id[i] as number); refresh(); });
$('stop').addEventListener('click', () => { for (const id of selected) { send({ kind: 'command', command: { type: 'stop', unit: id } }); orders.delete(id); } refresh(); });
$('rep').addEventListener('click', () => { report(); });
function refresh(): void { ($('stop') as HTMLButtonElement).disabled = !selected.size; $('hint').hidden = !!selected.size || focusFoe >= 0; $('hint').textContent = 'Tap a unit, or Select all'; card(); dirty = true; }

// ---------- panels ----------
const pct = (v: number): string => `${Math.round(v)}%`;
const bar = (v: number, cls = ''): string => `<span class="bar"><i class="${cls}" style="width:${Math.max(0, Math.min(100, v))}%"></i></span>`;
function card(): void {
  const el = $('sel');
  if (!snap) { el.hidden = true; return; }
  if (focusFoe >= 0) {
    const c = snap.contacts.find((x) => x.unit === focusFoe);
    if (!c) { focusFoe = -1; el.hidden = true; return; }
    const age = Math.round((snap.tick - c.t) * 6 / 60);
    el.hidden = false;
    el.innerHTML = `<h3>${c.kind >= 0 ? KINDS[c.kind]?.name : c.cat >= 0 ? 'Enemy ' + CATS[c.cat] : 'Unknown contact'}</h3><div class="k">${['', 'Detected: a blip only', 'Classified: the category is known', 'Identified: the exact type is known'][c.level]}. ${age > 1 ? `Last seen ${age} min ago.` : 'In sight now.'} Strength unknown: get closer or send recon.</div>`;
    return;
  }
  if (!selected.size) { el.hidden = true; return; }
  el.hidden = false;
  const idx = [...selected].map(ownIdx).filter((i) => i >= 0);
  if (idx.length === 1) {
    const i = idx[0] as number, id = snap.id[i] as number, k = snap.kind[i] as number, mor = snap.mor[i] as number;
    const st = isOut(i) ? 'Broken: will not fight' : orders.has(id) ? 'Moving across country' : (snap.dug[i] as number) > 1.05 ? `Holding, dug in (defence x${(snap.dug[i] as number).toFixed(2)})` : 'Holding';
    el.innerHTML = `<h3>${nameOf(id)} <span class="k">${ECHELON[k]?.name ?? ''} · ${KINDS[k]?.name}</span></h3><div class="k">${st}</div>
      <div class="bars"><span>Strength</span>${bar(snap.str[i] as number)}<span>${pct(snap.str[i] as number)}</span><span>Morale</span>${bar(mor, 'm')}<span>${pct(mor)}</span><span>Fuel</span>${bar(snap.fuel[i] as number, 'm')}<span>${pct(snap.fuel[i] as number)}</span></div>
      <div class="k" style="margin-top:4px">Weapon range ${ENGAGE_M / 1000} km, sight ${((KINDS[k]?.sight ?? 0) / 1000).toFixed(0)} km. Below ${BROKEN}% morale a unit breaks. Tap the ground to move.</div>`;
  } else {
    let s = 0, m = 0; for (const i of idx) { s += (snap.str[i] as number) / idx.length; m += (snap.mor[i] as number) / idx.length; }
    el.innerHTML = `<h3>${idx.length} units selected</h3><div class="bars"><span>Strength</span>${bar(s)}<span>${pct(s)}</span><span>Morale</span>${bar(m, 'm')}<span>${pct(m)}</span></div><div class="k" style="margin-top:4px">Tap the ground to move them together, keeping their spacing.</div>`;
  }
}
function banner(s: Snapshot): void {
  const foes = s.reports.filter((r) => r.owner !== ME).length, own = s.reports.filter((r) => r.owner === ME).length;
  const left = s.count - [...Array(s.count).keys()].filter((i) => isOut(i)).length;
  $('objtx').innerHTML = `${objText}<span class="p">Enemy units broken: ${foes} · yours lost: ${own} · ${left} fighting · ${s.contacts.length} contacts</span>`;
}
const REASON: Record<BattleEvent['reason'], string> = { destroyed: 'destroyed', 'shot down': 'shot down', morale: 'morale broke', flanked: 'flanked and broke', 'out of supply': 'out of supply', disabled: 'hit', captured: 'taken prisoner' };
const clock = (tick: number): string => `${Math.floor((tick * 6) / 3600)}:${String(Math.floor(((tick * 6) % 3600) / 60)).padStart(2, '0')}`;
/** The battle report as a timeline: strengths and the next round on top, then one block per 15-minute round with who was hit. */
function report(): void {
  const el = $('report');
  if (!el.hidden) { el.hidden = true; return; }
  const rs = snap?.reports ?? [], bs = snap?.battles ?? [];
  const sum = (o: boolean, k: 'killed' | 'wounded' | 'prisoners'): number => rs.filter((r) => (r.owner === ME) === o).reduce((a, r) => a + r[k], 0);
  const mine = bs.reduce((a, b) => a + b.mine[1], 0), foe = bs.reduce((a, b) => a + b.foe[1], 0), top = Math.max(mine, foe, 1), next = bs.length ? Math.min(...bs.map((b) => b.next)) : -1;
  const odds = !bs.length ? 'No fight' : mine > foe * 1.25 ? 'You lead' : foe > mine * 1.25 ? 'They lead' : 'Even';
  const rounds = new Map<number, BattleEvent[]>(); for (const r of rs) { const k = Math.floor(r.tick / ROUND_TICKS); (rounds.get(k) ?? rounds.set(k, []).get(k) as BattleEvent[]).push(r); }
  const body = [...rounds.entries()].sort((x, y) => y[0] - x[0]).map(([k, list]) => `<div class="rnd"><div class="rh"><b>Round ${k + 1}</b><span>${clock(k * ROUND_TICKS)}</span></div>${list.map((r) => `<div class="re ${r.owner === ME ? 'own' : 'foe'}"><i></i><span>${r.owner === ME ? nameOf(r.unit) : 'Enemy ' + (KINDS[r.kind]?.name ?? '').toLowerCase()} ${r.reason === 'disabled' ? `${SYSTEM_NAMES[r.system ?? 0] ?? 'A system'} knocked out` : REASON[r.reason]}<small>${clock(r.tick)} · dug in x${r.mods.entrench}, frontage x${r.mods.frontage}${r.mods.supply < 1 ? ', out of supply' : ''}</small></span><b>${r.killed + r.wounded + r.prisoners ? '−' + (r.killed + r.wounded + r.prisoners) : ''}</b></div>`).join('')}</div>`).join('');
  el.innerHTML = `<div class="grab"></div><button class="x" aria-label="Close">×</button><h3>Battle report</h3><p class="k">${bs.length ? `${bs.length} fight${bs.length > 1 ? 's' : ''} going on${next >= 0 ? `, next hits in ${Math.max(1, Math.ceil(next / 60))} min` : ''}. One round lands every 15 game minutes.` : 'No fight right now.'}</p>
  <div class="tiles"><div><span>You</span><b>${mine}</b><i class="bar"><u style="width:${Math.round((mine / top) * 100)}%"></u></i></div><div><span>Enemy</span><b>${foe}</b><i class="bar f"><u style="width:${Math.round((foe / top) * 100)}%"></u></i></div><div><span>Odds</span><b>${odds}</b></div></div>
  <p class="k">Lost so far, in strength points: you ${sum(true, 'killed')} killed, ${sum(true, 'wounded')} wounded, ${sum(true, 'prisoners')} prisoners. Enemy, as far as you can tell: ${sum(false, 'killed')} killed, ${sum(false, 'wounded')} wounded, ${sum(false, 'prisoners')} prisoners.</p>
  <h4>Rounds</h4>${body || '<p class="k">No unit has broken yet.</p>'}
  <div class="pin"><button id="again">Restart the battle</button><button id="rclose">Close</button></div>`;
  el.hidden = false;
  el.querySelector('.x')?.addEventListener('click', () => { el.hidden = true; });
  el.querySelector('#rclose')?.addEventListener('click', () => { el.hidden = true; });
  el.querySelector('#again')?.addEventListener('click', () => { el.hidden = true; start(); refresh(); });
}

// ---------- speed control (tucked: 1:1, 4:1, 15:1 visible, the rest under More) ----------
const more = $<HTMLButtonElement>('more'), menu = $('speedmenu');
more.addEventListener('click', () => { menu.hidden = !menu.hidden; more.setAttribute('aria-expanded', String(!menu.hidden)); });
document.querySelectorAll<HTMLButtonElement>('#spd button[data-r]').forEach((b) => b.addEventListener('click', () => {
  ratio = Number(b.dataset['r']); send({ kind: 'speed', ratio }); menu.hidden = true; more.setAttribute('aria-expanded', 'false');
  document.querySelectorAll('#spd button').forEach((x) => x.classList.remove('on'));
  if (['1', '4', '15'].includes(b.dataset['r'] ?? '')) b.classList.add('on'); else { more.classList.add('on'); more.textContent = (ratio ? `${ratio}:1` : 'Paused') + ' ▾'; }
  if (['1', '4', '15'].includes(b.dataset['r'] ?? '')) more.textContent = 'More ▾';
}));

// ---------- drawing ----------
const BLUE = '#80c8ff', BLUE_INK = '#0d3b66', RED = '#ff8a80', RED_INK = '#7a1010', YELLOW = '#ffe680';
/** Type glyph inside a NATO-style frame of half-width w and half-height h, centred on 0,0. */
function glyph(cat: string, w: number, h: number): void {
  ctx.beginPath();
  if (cat === 'infantry') { ctx.moveTo(-w, -h); ctx.lineTo(w, h); ctx.moveTo(w, -h); ctx.lineTo(-w, h); }
  else if (cat === 'armour') { ctx.ellipse(0, 0, w * 0.62, h * 0.5, 0, 0, Math.PI * 2); }
  else if (cat === 'recon') { ctx.moveTo(-w, h); ctx.lineTo(w, -h); }
  else if (cat === 'logistics') { ctx.moveTo(-w, h * 0.45); ctx.lineTo(w, h * 0.45); }
  ctx.stroke();
}
/** Friendly units are rectangles, hostile ones diamonds, unknown blips rounded squares (APP-6 style shapes). */
function frame(side: 'own' | 'foe' | 'unknown', w: number, h: number, ghost = false): void {
  ctx.beginPath();
  if (side === 'own') ctx.rect(-w, -h, 2 * w, 2 * h);
  else if (side === 'foe') { const d = h * 1.45; ctx.moveTo(0, -d); ctx.lineTo(d, 0); ctx.lineTo(0, d); ctx.lineTo(-d, 0); ctx.closePath(); }
  else ctx.roundRect(-h, -h, 2 * h, 2 * h, h * 0.6);
  ctx.globalAlpha = ghost ? 0.45 : 1;
  ctx.fillStyle = side === 'own' ? BLUE : side === 'foe' ? RED : YELLOW; ctx.fill();
  ctx.setLineDash(ghost ? [3, 3] : []); ctx.lineWidth = 1.6; ctx.strokeStyle = side === 'own' ? BLUE_INK : side === 'foe' ? RED_INK : '#6b5a00'; ctx.stroke(); ctx.setLineDash([]);
}
function counter(band: Band, side: 'own' | 'foe' | 'unknown', kind: number, cat: string, x: number, y: number, str: number, sel: boolean, out: boolean, label: string, ghost: boolean): void {
  const big = band === 'counters', w = big ? 17 : 9, h = big ? 12 : 6.5;
  ctx.save(); ctx.translate(X(x), Y(y));
  if (sel) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, w + 7, 0, Math.PI * 2); ctx.stroke(); }
  frame(side, w, h, ghost);
  ctx.strokeStyle = side === 'own' ? BLUE_INK : side === 'foe' ? RED_INK : '#6b5a00'; ctx.lineWidth = big ? 1.6 : 1.2;
  if (side === 'unknown') { ctx.fillStyle = '#6b5a00'; ctx.font = `700 ${big ? 13 : 9}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, 0.5); }
  else glyph(cat, w, h);
  ctx.globalAlpha = 1;
  if (big) {
    const ech = kind >= 0 ? ECHELON[kind]?.mark ?? '' : '';
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000a'; ctx.lineWidth = 3; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const top = side === 'foe' ? -h * 1.45 - 1 : -h - 1;
    if (ech) { ctx.strokeText(ech, 0, top); ctx.fillText(ech, 0, top); }
    if (str >= 0) { ctx.fillStyle = '#000a'; ctx.fillRect(-w, h + 3, 2 * w, 4); ctx.fillStyle = str > 50 ? '#3ccf6e' : str > 25 ? '#f2b631' : '#ef4b3c'; ctx.fillRect(-w, h + 3, (2 * w * str) / 100, 4); }
    if (label) { ctx.font = '600 10px system-ui'; ctx.textBaseline = 'top'; ctx.strokeText(label, 0, h + 9); ctx.fillStyle = '#fff'; ctx.fillText(label, 0, h + 9); }
  }
  if (out) { ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-w, -h); ctx.lineTo(w, h); ctx.stroke(); }
  ctx.restore();
}
/** The figures band: each unit drawn as its vehicles or soldiers in formation, facing the way it moves. */
function figures(side: 'own' | 'foe', kind: number, x: number, y: number, hd: number, str: number, sel: boolean, out: boolean, label: string, now: number): void {
  const f = FIGURES[kind] ?? FIGURES[2]!, n = f.n, alive = str < 0 ? n : figureCount(n, str);
  const spacing = Math.max(f.gap, 15 / cam.s), size = Math.max(f.len * cam.s, f.minPx);
  const slots = formation(n, spacing, hd);
  const col = side === 'own' ? '#2f7fd0' : '#c8322a', dark = side === 'own' ? '#103a63' : '#5c0d0b';
  ctx.save();
  if (sel) { ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(X(x), Y(y), (spacing * 2.2) * cam.s + size, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
  slots.forEach(([ox, oy], k) => {
    const px = X(x + ox), py = Y(y + oy), dead = k >= alive;
    ctx.save(); ctx.translate(px, py); ctx.rotate(hd + Math.PI / 2);
    f.draw(ctx, size, dead ? '#3a3a36' : col, dead ? '#22221f' : dark);
    ctx.restore();
    if (!dead && str >= 0) {
      // a small bar per figure; the last one standing shows what is left of it
      const part = k === alive - 1 ? (str / 100 * n) - (alive - 1) : 1, bw = Math.max(10, size);
      ctx.fillStyle = '#000b'; ctx.fillRect(px - bw / 2, py - size * 0.8 - 6, bw, 3);
      ctx.fillStyle = part > 0.5 ? '#3ccf6e' : part > 0.25 ? '#f2b631' : '#ef4b3c'; ctx.fillRect(px - bw / 2, py - size * 0.8 - 6, bw * Math.max(0.1, Math.min(1, part)), 3);
    }
    if (!dead && !out && now % 1000 < 70 && hitNear(x, y, now)) { ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(px + Math.cos(hd) * size * 0.7, py + Math.sin(hd) * size * 0.7, 3, 0, Math.PI * 2); ctx.fill(); }
  });
  if (label) { ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.strokeStyle = '#000a'; ctx.lineWidth = 3; const ly = Y(y) + spacing * 2.4 * cam.s + size; ctx.strokeText(label, X(x), ly); ctx.fillStyle = '#fff'; ctx.fillText(label, X(x), ly); }
  if (out) { ctx.font = '700 11px system-ui'; ctx.fillStyle = '#ffd166'; ctx.textAlign = 'center'; ctx.fillText('BROKEN', X(x), Y(y) - spacing * 2.4 * cam.s - size); }
  ctx.restore();
}
const hitNear = (x: number, y: number, now: number): boolean => tracers.some((t) => now - t.t < 3000 && Math.hypot(t.b[0] - x, t.b[1] - y) < ENGAGE_M) || hits.some((h) => now - h.t < 3000 && Math.hypot(h.x - x, h.y - y) < 50);

function draw(now: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#2b3524'; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(terrain, X(AX0), Y(AY0), (AX1 - AX0) * cam.s, (AY1 - AY0) * cam.s);
  const band = bandOf(cam.s);
  $('band').textContent = band === 'symbols' ? 'Map symbols' : band === 'counters' ? 'Counters' : 'Unit figures';
  if (!snap) return;
  const s = snap;
  // fog: dim everything outside what own units can see
  ctx.save(); ctx.fillStyle = '#0a101a66'; ctx.beginPath(); ctx.rect(0, 0, W, H);
  for (let i = 0; i < s.count; i++) { const [x, y] = pos(s.id[i] as number, now), r = (s.sight[i] as number) * cam.s; ctx.moveTo(X(x) + r, Y(y)); ctx.arc(X(x), Y(y), r, 0, Math.PI * 2, true); }
  ctx.fill('evenodd'); ctx.restore();
  // orders: dashed line to where each unit is going, and the tap ping
  ctx.strokeStyle = '#ffffffb0'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
  for (const [id, [gx, gy]] of orders) { const [x, y] = pos(id, now); ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(gx), Y(gy)); ctx.stroke(); }
  ctx.setLineDash([]);
  if (ping && now - ping.t < 900) { const k = (now - ping.t) / 900; ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(ping.x), Y(ping.y), 6 + 22 * k, 0, Math.PI * 2); ctx.stroke(); }
  // weapon range of the selection
  for (const id of selected) { const [x, y] = pos(id, now); ctx.strokeStyle = '#ffd16688'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(X(x), Y(y), ENGAGE_M * cam.s, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
  // fire: tracers and hit flashes fade over two seconds
  for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]!, k = (now - t.t) / 2000; if (k >= 1) { tracers.splice(i, 1); continue; } const [x, y] = pos(t.a, now); ctx.strokeStyle = `rgba(255,214,102,${0.9 * (1 - k)})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(X(t.b[0]), Y(t.b[1])); ctx.lineTo(X(x), Y(y)); ctx.stroke(); }
  for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]!, k = (now - h.t) / 1500; if (k >= 1) { hits.splice(i, 1); continue; } ctx.fillStyle = `rgba(255,150,60,${0.7 * (1 - k)})`; ctx.beginPath(); ctx.arc(X(h.x), Y(h.y), 4 + 14 * k, 0, Math.PI * 2); ctx.fill(); }
  // enemy contacts: only what own sensors have seen; stale ones are ghosts with their age
  for (const c of s.contacts) {
    const [x, y] = pos(-1 - c.unit, now), stale = s.tick - c.t > 10, side = c.level >= 2 ? 'foe' : 'unknown', cat = c.cat >= 0 ? CATS[c.cat] as string : '';
    if (band === 'figures' && c.kind >= 0 && !stale) figures('foe', c.kind, x, y, anim.get(-1 - c.unit)?.hd ?? Math.PI / 2, -1, false, false, '', now);
    else counter(band === 'figures' ? 'counters' : band, side, c.kind, cat, x, y, -1, focusFoe === c.unit, false, '', stale);
    if (stale && band !== 'symbols') { ctx.fillStyle = '#fff'; ctx.font = '600 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText(`${Math.round((s.tick - c.t) * 6 / 60)} min ago`, X(x), Y(y) + 26); }
  }
  for (let i = 0; i < s.count; i++) {
    const id = s.id[i] as number, k = s.kind[i] as number, [x, y] = pos(id, now), cat = KINDS[k]?.cat ?? '';
    if (band === 'figures') figures('own', k, x, y, anim.get(id)?.hd ?? -Math.PI / 2, s.str[i] as number, selected.has(id), isOut(i), nameOf(id), now);
    else counter(band, 'own', k, cat, x, y, s.str[i] as number, selected.has(id), isOut(i), nameOf(id), false);
  }
  drawMini(now);
}
function drawMini(now: number): void {
  const mw = mini.width, mh = mini.height, sx = mw / (AX1 - AX0), sy = mh / (AY1 - AY0);
  mctx.drawImage(terrain, 0, 0, mw, mh);
  if (!snap) return;
  for (const c of snap.contacts) { const [x, y] = pos(-1 - c.unit, now); mctx.fillStyle = c.level >= 2 ? '#ff4d40' : '#ffd84a'; mctx.fillRect((x - AX0) * sx - 2, (y - AY0) * sy - 2, 4, 4); }
  for (let i = 0; i < snap.count; i++) { const [x, y] = pos(snap.id[i] as number, now); mctx.fillStyle = '#4fb0ff'; mctx.fillRect((x - AX0) * sx - 2, (y - AY0) * sy - 2, 4, 4); }
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5;
  mctx.strokeRect((wx(0) - AX0) * sx, (wy(0) - AY0) * sy, (W / cam.s) * sx, (H / cam.s) * sy);
}
function frameLoop(now: number): void {
  if (dirty || anim.size || hits.length || tracers.length) { draw(now); dirty = false; }
  requestAnimationFrame(frameLoop);
}

// ---------- input: drag to pan, pinch or wheel to zoom, tap to select or move ----------
const pts = new Map<number, { x: number; y: number }>();
let moved = 0, downAt = 0, pinch = 0;
function zoomAt(sx: number, sy: number, f: number): void {
  const x = wx(sx), y = wy(sy);
  cam.s = Math.max(minS, Math.min(MAX_S, cam.s * f));
  cam.cx = x - (sx - W / 2) / cam.s; cam.cy = y - (sy - H / 2) / cam.s; clampCam(); dirty = true;
}
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) { moved = 0; downAt = performance.now(); } $('report').hidden = true; });
canvas.addEventListener('pointermove', (e) => {
  const p = pts.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved += Math.abs(dx) + Math.abs(dy);
  if (pts.size === 1) { cam.cx -= dx / cam.s; cam.cy -= dy / cam.s; clampCam(); dirty = true; }
  else if (pts.size === 2) {
    const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch);
    pinch = d;
  }
});
const up = (e: PointerEvent): void => { const had = pts.has(e.pointerId); pts.delete(e.pointerId); pinch = 0; if (had && pts.size === 0 && moved < 8 && performance.now() - downAt < 600) tap(e.clientX, e.clientY); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
const miniLook = (e: PointerEvent): void => { const r = mini.getBoundingClientRect(); cam.cx = AX0 + ((e.clientX - r.left) / r.width) * (AX1 - AX0); cam.cy = AY0 + ((e.clientY - r.top) / r.height) * (AY1 - AY0); clampCam(); dirty = true; };
mini.addEventListener('pointerdown', (e) => { mini.setPointerCapture(e.pointerId); miniLook(e); });
mini.addEventListener('pointermove', (e) => { if (e.buttons) miniLook(e); });

// debug handle for tests and screenshots
(window as unknown as { __battle: unknown }).__battle = { cam, zoomAt, tap, selected, get snap() { return snap; }, send, X, Y };
start(); refresh();
requestAnimationFrame(frameLoop);
