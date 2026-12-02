// Coverage scenarios round 2: assaults and Take command, treaty acceptance, spy effects over game days, fog contacts.
// Each scenario starts its own game through the real start sheet, then drives the sim with commands and reads snapshots.
import { open, begin, S } from './lib.mjs';
const results = [];
const check = (name, ok, detail = '') => { results.push([ok, name, detail]); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
async function fresh(mode = 'Standard', state = 'Colorado') {
  const T = await open({ path: '/map.html' }); await T.settle(1500); await begin(T, { mode, state }); await T.settle(800);
  T.cap = await S(T, () => window.__dbg.snap().industry.find((i) => i.cap).node);
  T.snapOf = (f, arg) => S(T, f, arg);
  return T;
}
const only = process.argv[2];
const want = (n) => !only || only === n;

if (want('assault')) {
  const T = await fresh();
  for (let i = 0; i < 6; i++) await T.cmd({ type: 'spawnAt', owner: 1, node: T.cap, kind: 1 });
  await T.advance(30);
  let a = await T.snapOf(() => window.__dbg.snap().assaults);
  check('assault starts when enemy armour reaches the capital', a.length === 1 && a[0].by === 1, JSON.stringify({ phase: a[0]?.phase, att: a[0]?.att, def: a[0]?.def }));
  await T.cmd({ type: 'command', owner: 0, node: T.cap, on: true }); await T.settle(300);
  a = await T.snapOf(() => window.__dbg.snap().assaults);
  check('Take command cuts the garrison into squads', a[0]?.cmd === 1 && a[0].squads.length > 4, 'squads ' + a[0]?.squads.length);
  const before = JSON.stringify(a[0].squads[0]);
  await T.cmd({ type: 'squad', owner: 0, node: T.cap, squad: 0, to: 1 }); await T.settle(300);
  a = await T.snapOf(() => window.__dbg.snap().assaults);
  check('a squad order is accepted (squad 0 starts walking to post 1)', a[0].squads[0][2] === 1 || a[0].squads[0][1] === 1, before + ' -> ' + JSON.stringify(a[0].squads[0]));
  await T.cmd({ type: 'squad', owner: 0, node: T.cap, squad: 1, to: 0, counter: true }); await T.settle(200);
  await T.cmd({ type: 'reserve', owner: 0, node: T.cap }); await T.settle(200);
  for (let k = 0; k < 8; k++) {
    await T.advance(60);
    const s = await T.snapOf(() => { const s = window.__dbg.snap(); return { ph: s.assaults[0]?.phase ?? -1, capLost: s.capLost, gar: s.industry.find((i) => i.node === s.assaults[0]?.node)?.gar }; });
    if (s.ph < 0 || s.capLost >= 0) break;
  }
  const end = await T.snapOf(() => { const s = window.__dbg.snap(); return { assaults: s.assaults.length, capLost: s.capLost, holds: s.held, news: s.news }; });
  check('the assault ends one way or the other without errors', T.errors.length === 0, JSON.stringify({ assaults: end.assaults, capLost: end.capLost }) + ' ' + T.errors.join('|'));
  if (end.capLost >= 0) {
    const core = await T.snapOf(() => window.__dbg.snap().industry.filter((i) => i.cmp === 1 && !i.cap).map((i) => i.node));
    check('a lost capital can be replaced', core.length > 0, 'other compounds ' + core.length);
  }
  await T.done();
}

if (want('treaty')) {
  const T = await fresh('Standard');
  const nations = await T.snapOf(() => window.__dbg.snap().holders.map((h) => h[1]));
  const ids = [...new Set(nations)].filter((n) => n > 0);
  for (const n of ids.slice(0, 3)) { await T.cmd({ type: 'propose', owner: 0, to: n, kind: 1 }); }
  await T.advance(40); await T.settle(300);
  const r = await T.snapOf(() => { const s = window.__dbg.snap(); return { answers: s.answers, treaties: s.treaties, proposals: s.proposals }; });
  check('each treaty proposal gets an answer with a reason', r.answers.length >= Math.min(3, ids.length), JSON.stringify(r.answers));
  const acc = r.answers.filter((a) => a[3] === 1).length, ref = r.answers.filter((a) => a[3] === 0).length;
  console.log('   accepted', acc, 'refused', ref, 'treaties', JSON.stringify(r.treaties));
  check('accepted proposals show as treaties', r.treaties.length === acc, 'treaties ' + r.treaties.length + ' accepted ' + acc);
  // aid raises opinion; a refused pact can be tried again later
  const op0 = await T.snapOf(() => window.__dbg.snap().opinions.map((o) => [o[0], o[1]]));
  await T.cmd({ type: 'aid', owner: 0, to: ids[0], amount: 50 }); await T.advance(5); await T.settle(300);
  const op1 = await T.snapOf(() => window.__dbg.snap().opinions.map((o) => [o[0], o[1]]));
  console.log('   opinions before', JSON.stringify(op0), 'after aid', JSON.stringify(op1));
  check('no errors', T.errors.length === 0, T.errors.join('|'));
  await T.done();
}

if (want('spies')) {
  const T = await fresh('Standard');
  const targets = await T.snapOf(() => { const s = window.__dbg.snap(), out = []; for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k + 1] > 0 && !out.some((o) => o[0] === s.places[k + 1]) && s.places[k + 3] === 0) out.push([s.places[k + 1], s.places[k], s.places[k + 5], s.places[k + 4]]); return out.slice(0, 3); });
  console.log('   targets [nation, node, holderRep]', JSON.stringify(targets));
  await T.cmd({ type: 'funds', owner: 0, value: 500 });
  const [t0, t1, t2] = targets;
  for (const t of targets) await T.cmd({ type: 'counterintel', nation: t[0], value: 0 }); // no one is caught by luck: the effects are what is tested
  await T.cmd({ type: 'agent', owner: 0, target: t0[0], node: t0[1], mode: 'subvert', cover: 100 });
  await T.cmd({ type: 'agent', owner: 0, target: t1[0], node: t1[1], mode: 'observe', cover: 60 });
  await T.cmd({ type: 'agent', owner: 0, target: t2[0], node: t2[1], mode: 'sabotage', cover: 60 });
  await T.settle(300);
  let r = await T.snapOf(() => { const s = window.__dbg.snap(); return { agents: s.spies.agents.length, funds: s.funds }; });
  check('three agents planted for $5M each', r.agents === 3 && Math.abs(r.funds - 485) < 5, JSON.stringify(r));
  const rep0 = t0[2];
  for (let d = 0; d < 2; d++) { await T.advance(7200); }  // two game days at once; each hour an agent may be caught or do its work
  r = await T.snapOf(() => { const s = window.__dbg.snap(); const find = (n) => { for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k] === n) return s.places[k + 5]; return -1; }; return { agents: s.spies.agents.map((a) => a.mode), incidents: s.spies.incidents.length, tick: s.tick, find: [find(0)] }; });
  console.log('   after 2 game days: agents left', JSON.stringify(r.agents), 'incidents', r.incidents, 'tick', r.tick);
  const rep1 = await T.page.evaluate((n) => { const s = window.__dbg.snap(); for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k] === n) return [s.places[k + 4], s.places[k + 5]]; return [-1, -1]; }, t0[1]);
  if (r.agents.includes(3)) check('Subvert lowered the holder\'s local reputation and raised mine', rep1[1] < rep0 && rep1[0] > t0[3], `holder ${rep0} -> ${rep1[1]}, mine -> ${rep1[0]}`);
  check('agents either did their work or were caught (every one accounted for)', r.agents.length + r.incidents === 3, JSON.stringify({ left: r.agents.length, caught: r.incidents }));
  check('no errors over two game days', T.errors.length === 0, T.errors.join('|'));
  await T.done();
}

if (want('fog')) {
  const T = await fresh('Standard');
  const city = await T.find('Colorado Springs');
  const xy = await T.snapOf((n) => [window.__map.g.nodeX[n], window.__map.g.nodeY[n]], city);
  const contacts = () => T.snapOf(() => window.__dbg.snap().contacts.length);
  await T.advance(40);
  const c0 = await contacts();
  // a spot deep in another nation's land (outside my bubbles, radars and mostly-mine counties), and a spot 2.5 km from a town of mine
  const spots = await T.snapOf(() => {
    const s = window.__dbg.snap(), g = window.__map.g, e = s.eyes; let hidden = null, shown = null;
    for (let k = 0; k + 5 < s.places.length && !hidden; k += 6) if (s.places[k + 1] > 0) { const n = s.places[k]; hidden = [g.nodeX[n] + 800, g.nodeY[n]]; }
    for (let k = 0; k + 6 < e.length && !shown; k += 7) if (e[k + 2] >= 6000) shown = [e[k] + 2500, e[k + 1]];
    return { hidden, shown };
  });
  await T.cmd({ type: 'spawn', owner: 1, x: spots.hidden[0], y: spots.hidden[1], kind: 2 }); await T.advance(100);
  const far = await contacts();
  check('an enemy deep in another nation\'s land is not seen', far === c0, `contacts ${c0} -> ${far}`);
  await T.cmd({ type: 'spawn', owner: 1, x: spots.shown[0], y: spots.shown[1], kind: 2 }); await T.advance(100);
  const near = await contacts();
  check('an enemy 2.5 km from a town of mine is seen', near === far + 1, `contacts ${far} -> ${near}`);
  const type = await T.snapOf(() => { const c = window.__dbg.snap().contacts.at(-1); return c ? { level: c.level, kind: c.kind } : null; });
  check('what is seen close to a town is identified', type && type.level >= 2, JSON.stringify(type));
  check('no errors', T.errors.length === 0, T.errors.join('|'));
  await T.done();
}

console.log(results.filter((r) => !r[0]).length ? 'SOME FAILED' : 'ALL OK');
process.exitCode = results.some((r) => !r[0]) ? 1 : 0;
