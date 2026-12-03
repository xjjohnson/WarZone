/// <reference lib="webworker" />
import { createWorld, enqueue, step, applyCommands, snapshot, newClock, ticksDue, toSave, fromSave, encodeSave, decodeSave, attachNav, setAway, alertKeys, lookahead, TICK_SECONDS } from '@frontline/sim';
import { decodeGraph, buildAdjacency, findRoute, decodeHorizon, visibleFrom, horizonDeg, decodeSea, isWater, nearestWater, seaRoute, makeTerrainSampler, makeStateGrid, decodeCounties, countyAtPoint } from '@frontline/data';
import type { FromWorker, ToWorker, World, AlertItem } from '@frontline/sim';

// The worker owns the simulation. The host (UI) sends commands and a speed; the worker publishes snapshots.
const ctx = self as unknown as DedicatedWorkerGlobalScope;
let world: World = createWorld(1);
let ratio = 1;
let viewer = 0;
let last = performance.now();
const clock = newClock();
const BUDGET_TICKS = 4000;
const post = (m: FromWorker, transfer: Transferable[] = []): void => ctx.postMessage(m, transfer);

ctx.onmessage = (e: MessageEvent<ToWorker>): void => {
  const m = e.data;
  if (m.kind === 'init') { world = m.saved ? fromSave(decodeSave(m.saved)) : createWorld(m.seed); last = performance.now(); }
  else if (m.kind === 'graph') {
    const g = decodeGraph(m.bytes, false), adj = buildAdjacency(g);
    const hz = m.horizon ? decodeHorizon(m.horizon) : null;
    const los = hz ? (n: number, dx: number, dy: number, h: number): boolean => visibleFrom(hz, hz.row(n), dx, dy, h) : undefined;
    // enclosure from the table: mean horizon angle, 0 at flat ground and 1 at 12 degrees or more
    const rugged = hz ? (n: number): number => { const r = hz.row(n); if (r < 0) return 0; let t = 0; for (let b = 0; b < 16; b++) t += horizonDeg(hz, r, b); return Math.max(0, Math.min(1, t / 16 / 12)); } : undefined;
    const sg = m.sea ? decodeSea(m.sea) : null;
    const sea = sg ? { isWater: (x: number, y: number) => isWater(sg, x, y), nearest: (x: number, y: number, r?: number) => nearestWater(sg, x, y, r), route: (a: number, b: number, c: number, d: number) => seaRoute(sg, a, b, c, d) } : undefined;
    const ts = m.terrain ? makeTerrainSampler(m.terrain, m.terrain.grid) : null;
    const terrain = ts ? (x: number, y: number) => ts.at(x, y) : undefined;
    const sgrid = makeStateGrid(g.nodeX, g.nodeY, g.nodeState), stateAt = (x: number, y: number): number => sgrid.at(x, y);
    const cg = m.counties ? decodeCounties(m.counties) : null;
    const county = cg ? { countyAt: (x: number, y: number) => countyAtPoint(cg, x, y), counties: { names: cg.names, state: [...cg.state] } } : {};
    attachNav(world, Object.assign(g, county, { adj, los, rugged, sea, terrain, stateAt, route: (a: number, b: number, bl: ReadonlySet<number>) => findRoute(g, adj, a, b, bl) }));
  }
  else if (m.kind === 'command') {
    enqueue(world, m.command);
    // apply a player order the moment it arrives (not at the next 6 game second tick) and show the result at once; before the map data is attached it waits in the queue as before
    if (world.nav) { applyCommands(world); publish(); }
  }
  else if (m.kind === 'viewer') viewer = m.nation;
  else if (m.kind === 'speed') ratio = m.ratio;
  else if (m.kind === 'advance') { for (let i = 0; i < Math.min(2000, Math.max(0, m.ticks)); i++) step(world); }
  else if (m.kind === 'catchup') {
    // Away mode: the missed time runs on standing orders; a snapshot after each slice lets the map draw the world as it moves on
    const me = Math.max(0, viewer), live = (): number => { let n = 0; for (let i = 0; i < world.count; i++) if (world.owner[i] === me && (world.str[i] as number) > 0) n++; return n; };
    const h0 = world.heldFire, u0 = live(), f0 = world.funds.get(me) ?? 0, t0 = world.tick, items: AlertItem[] = [], seen = new Set(alertKeys(world, me).keys());
    setAway(world, true);
    const n = Math.min(Math.max(0, Math.floor(m.ticks)), 72 * 600);
    try {
      for (let i = 0; i < n; i++) {
        step(world);
        if ((i + 1) % 30 === 0) for (const [k, v] of alertKeys(world, me)) if (!seen.has(k)) { seen.add(k); items.push({ tick: world.tick, ...v }); }
      }
    } finally { setAway(world, false); }
    last = performance.now(); clock.carry = 0;
    post({ kind: 'caughtUp', ticks: world.tick - t0, feed: world.feed.filter((f) => f.owner === me && f.tick > t0).slice(-200), items, heldFire: world.heldFire - h0, units: [u0, live()], funds: [f0, world.funds.get(me) ?? 0], seconds: world.tick * TICK_SECONDS });
  }
  else if (m.kind === 'lookahead') { post({ kind: 'alerts', from: world.tick, items: lookahead(world, Math.max(0, viewer), Math.min(Math.max(0, Math.floor(m.ticks)), 72 * 600)) }); }
  else if (m.kind === 'save') { const data = encodeSave(toSave(world)); post({ kind: 'saved', data }, [data.buffer]); }
};

const publish = (): void => {
  const s = snapshot(world, viewer);
  post({ kind: 'snapshot', snapshot: s, ratio, behind: lastBehind }, [s.pos.buffer, s.owner.buffer, s.kind.buffer, s.dest.buffer, s.state.buffer, s.node.buffer, s.id.buffer, s.sight.buffer, s.str.buffer, s.mor.buffer, s.dug.buffer, s.env.buffer, s.lift.buffer]);
};
let lastBehind = false;

setInterval(() => {
  const now = performance.now();
  const { ticks, behind } = ticksDue(clock, now - last, ratio, BUDGET_TICKS);
  last = now; lastBehind = behind;
  for (let i = 0; i < ticks; i++) step(world);
  publish();
}, 100);
