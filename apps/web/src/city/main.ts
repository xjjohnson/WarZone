import { makeGraph, buildAdjacency, findRoute } from '@frontline/data';
import { createWorld, enqueue, step, attachNav, snapshot, compoundTick, hitArea, type World, type Industry } from '@frontline/sim';
import { CityView, type CityHost } from './view.js';

// Standalone compound view on a practice city (chunk 4B.2, 4B.3). The sim runs in this page and the same CityView that the
// map page opens from the worker's snapshots runs here on the page's own world. The real map pack is not needed.
const KM = 1000, HOUR = 600, NODE = 0;
function practice(): World {
  const g = makeGraph([0, 1].map((k) => [k * 50 * KM, 0] as [number, number]), [{ a: 0, b: 1, speed: 80 }]);
  (g.nodeKind as Uint8Array)[0] = 1; (g.nodePop as Uint32Array)[0] = 900000; (g.nodeFlag as Uint8Array)[0] = 1;
  (g.nodeKind as Uint8Array)[1] = 1; (g.nodePop as Uint32Array)[1] = 700000;
  const adj = buildAdjacency(g), w = createWorld(1);
  attachNav(w, Object.assign(g, { adj, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  enqueue(w, { type: 'claim', owner: 0, node: 0 }); enqueue(w, { type: 'claim', owner: 0, node: 1 }); enqueue(w, { type: 'funds', owner: 0, value: 3000 }); step(w);
  compoundTick(w); step(w); // compounds start empty: build from the dock
  return w;
}
const w = practice();
let snap = snapshot(w, 0);
const NAMES = ['Capital', 'Second city'];
let view: CityView | null = null;
const again = document.getElementById('again') as HTMLElement;
const host: CityHost = {
  state: () => ({ funds: snap.funds, industry: snap.industry, seconds: snap.seconds, assaults: snap.assaults, done: snap.research.done, occupied: () => false }),
  tier: () => 0,
  name: (n) => NAMES[n] ?? 'City',
  cmd: (c) => { enqueue(w, c); step(w); sync(); },
  unitsAt: (n) => { let t = 0; for (let i = 0; i < snap.count; i++) if (snap.node[i] === n) t++; return t; },
  deploy: () => { /* the practice page has no map to show */ },
  onExit: () => { view = null; again.hidden = false; },
  dark: matchMedia('(prefers-color-scheme: dark)').matches,
};
function sync(): void { snap = snapshot(w, 0); view?.update(); }
/** For headless checks: send a command to the practice world as the player. */
(window as unknown as { __cmd: (c: Parameters<CityHost["cmd"]>[0]) => void }).__cmd = (c) => host.cmd(c);
async function enter(): Promise<void> {
  again.hidden = true; view = new CityView(host);
  const mk = (t: string, f: () => void): void => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; view!.devBar.append(b); };
  mk('+1 h', () => { for (let k = 0; k < HOUR; k++) step(w); sync(); });
  mk('+6 h', () => { for (let k = 0; k < 6 * HOUR; k++) step(w); sync(); });
  mk('Shell', () => { const i = snap.industry.find((x) => x.node === NODE) as Industry; hitArea(w.places.get(NODE)!, i.size >> 1, (i.size - 1) >> 1, 3, 40); sync(); });
  await view.open(NODE);
  (window as unknown as { __city: unknown }).__city = { view, w, step: () => { step(w); sync(); }, snap: () => snap };
}
(document.getElementById('reopen') as HTMLElement).onclick = () => { void enter(); };
void enter();
// the practice world runs at 360:1 so queues and builds finish while you watch
setInterval(() => { for (let k = 0; k < 6; k++) step(w); sync(); }, 100);
