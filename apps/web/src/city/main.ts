import './city.css';
import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, compoundTick, STRUCTURES, FOOT, hosts, buildWhy, buildCost, hitArea, CORE, type World, type Industry } from '@frontline/sim';
import { Art } from './art.js';
import { CityScene, type CompoundView } from './scene.js';

// Standalone compound view on a practice city (chunk 4B.2). The sim runs in this page; 4B.3 opens the same scene from the
// world map using the worker's snapshots. The scene only draws the snapshot and reports taps and placements.
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const KM = 1000, HOUR = 600, NODE = 0;
function practice(): World {
  const g = makeGraph([0, 1].map((k) => [k * 50 * KM, 0] as [number, number]), [{ a: 0, b: 1, speed: 80 }]);
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 900000; (g.nodeFlag as Uint8Array)[0] = 1;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'claim', owner: 0, node: NODE }); enqueue(w, { type: 'funds', owner: 0, value: 3000 }); step(w);
  w.places.get(NODE)!.b = [1, 1, 0, 0, 0, 1, 1]; compoundTick(w); step(w);
  return w;
}
const w = practice();
const ind = (): Industry => snapshot(w, 0).industry.find((x) => x.node === NODE) as Industry;
const viewOf = (i: Industry): CompoundView => ({ size: i.size, items: i.lay.map(([s, x, y, hp, st]) => ({ s, x, y, hp, st })), site: i.site });

let edit = false;
const hint = (t: string): void => { $('hint').textContent = t; };
const art = new Art();

/** A move is free when the footprint is inside the walls and clear of every other placed item. */
function movable(s: number, x: number, y: number, skip: number): boolean {
  const i = ind(), [fw, fh] = FOOT[s] as [number, number];
  if (x < 0 || y < 0 || x + fw > i.size || y + fh > i.size - 1) return false;
  return !i.lay.some((l, k) => { if (k === skip) return false; const [gw, gh] = FOOT[l[0]] as [number, number]; return x < l[1] + gw && l[1] < x + fw && y < l[2] + gh && l[2] < y + fh; });
}
const scene = new CityScene({
  canPlace: (s, x, y, skip) => (skip >= 0 ? movable(s, x, y, skip) : buildWhy(w, 0, NODE, s, x, y) === null),
  onConfirm: (s, index, x, y) => {
    if (index >= 0) { const n = ind().lay.slice(0, index).filter((l) => l[0] === s).length; enqueue(w, { type: 'moveStruct', owner: 0, node: NODE, structure: s, index: n, x, y }); }
    else enqueue(w, { type: 'build', owner: 0, node: NODE, structure: s, x, y });
    step(w); refresh(); hint(index >= 0 ? 'Moved.' : STRUCTURES[s]?.name + ' started.');
  },
  onTap: (i, it) => {
    if (edit) { scene.beginGhost(it.s, i); showPair(); hint('Move the ' + STRUCTURES[it.s]?.name.toLowerCase() + ': drag it, then confirm.'); }
    else hint(STRUCTURES[it.s]?.name + ', health ' + Math.round(it.hp) + ' %');
  },
  onGhost: (valid, s, x, y) => { hint(valid ? STRUCTURES[s]?.name + ' at ' + x + ',' + y + ': fits.' : (buildWhy(w, 0, NODE, s, x, y) ?? 'It does not fit there.')); showPair(); },
}, art);
function showPair(): void {
  const a = scene.ghostAnchor, pair = $('pair'), g = scene.ghostInfo;
  if (!a || !g) { pair.hidden = true; return; }
  pair.hidden = false; pair.style.left = a[0] + 'px'; pair.style.top = (a[1] - 6) + 'px'; ($('ok') as HTMLButtonElement).disabled = !g.valid;
}
function refresh(): void {
  const i = ind(); scene.setView(viewOf(i)); $('funds').textContent = '$' + Math.round(snapshot(w, 0).funds).toLocaleString() + 'M';
  $('title').textContent = 'Capital compound ' + i.size + 'x' + i.size;
  const bar = $('bar'); bar.innerHTML = '';
  for (const s of hosts(CORE)) {
    const def = STRUCTURES[s]; if (!def || (def.national && !i.cap)) continue;
    const why = buildWhy(w, 0, NODE, s), b = document.createElement('button');
    b.innerHTML = def.name + '<small>$' + buildCost(s, (i.levels[s] ?? 0) + 1) + 'M</small>';
    b.disabled = !!why && !/does not fit|no room/i.test(why); b.title = why ?? def.why;
    b.onclick = () => { edit = false; $('edit').classList.remove('on'); scene.beginGhost(s); showPair(); };
    bar.append(b);
  }
}
$('ok').onclick = () => { scene.confirmGhost(); $('pair').hidden = true; };
$('no').onclick = () => { scene.endGhost(); $('pair').hidden = true; hint('Cancelled.'); };
$('edit').onclick = () => { edit = !edit; $('edit').classList.toggle('on', edit); scene.endGhost(); $('pair').hidden = true; hint(edit ? 'Edit: tap a structure to pick it up.' : 'Edit off.'); };
$('hour').onclick = () => { for (let k = 0; k < HOUR; k++) step(w); refresh(); };
$('hit').onclick = () => { const n = ind().size; hitArea(w.places.get(NODE)!, n >> 1, (n - 1) >> 1, 3, 40); refresh(); hint('A shell landed in the middle.'); };
scene.onFrame = showPair;

(async (): Promise<void> => {
  const cv = $<HTMLCanvasElement>('cv'), dark = matchMedia('(prefers-color-scheme: dark)').matches;
  await art.load('art');
  await scene.start(cv, innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1), dark);
  refresh();
  addEventListener('resize', () => { scene.resize(innerWidth, innerHeight); showPair(); });
  (window as unknown as { __city: unknown }).__city = { scene, w, ind, step: () => { step(w); refresh(); } };
})();
