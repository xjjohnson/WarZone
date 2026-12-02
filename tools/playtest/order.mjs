// The Order sheet: pick a unit, tap a place, choose an intention, confirm.
import { open, begin, S } from './lib.mjs';
const T = await open({ path: '/map.html' });
await T.settle(2000); await begin(T, { mode: 'Standard' }); await T.settle(1500);
await T.cmd({ type: 'funds', owner: 0, value: 1000 }); await T.advance(30);
const cap = await S(T, () => { const s = window.__dbg.snap(); for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k+1] === 0) return s.places[k]; return -1; });
console.log('own place', cap);
for (let k = 0; k < 2; k++) await T.cmd({ type: 'spawnAt', owner: 0, node: cap, kind: 2 }); await T.advance(5);
const info = await S(T, () => { const s = window.__dbg.snap(); const mine = []; for (let i = 0; i < s.count; i++) if (s.owner[i] === 0) mine.push(i); return { n: mine.length, mine: mine.slice(0, 10), kinds: mine.slice(0, 10).map((i) => s.kind[i]) }; });
console.log(info);
if (!info.n) { console.log('no units; spawning'); }
const a = await S(T, () => { const s = window.__dbg.snap(); for (let i = 0; i < s.count; i++) if (s.owner[i] === 0 && s.kind[i] === 2) return i; for (let i = 0; i < s.count; i++) if (s.owner[i] === 0) return i; return -1; });
console.log('unit idx', a);
if (a >= 0) {
  const id = await S(T, (i) => window.__dbg.snap().id[i], a);
  await S(T, (id) => window.__dbg.select(id), id); await T.settle(500);
  await S(T, (n) => window.__dbg.look(n, 20), cap); await T.settle(600);
  await T.page.evaluate(() => { document.querySelectorAll('#card .x, .x').forEach((b) => b.click()); }); await T.settle(300);
  const pos = await S(T, (i) => window.__dbg.unitScreen(i), a);
  console.log('screen', pos);
  if (pos) { await T.page.touchscreen.tap(pos[0], pos[1]); await T.settle(600); }
  console.log('card:', (await S(T, () => document.getElementById('card').innerText)).slice(0, 300));
  const btn = T.page.locator('#card [data-order]').first();
  if (await btn.count()) { await btn.click(); await T.settle(400); console.log('sheet:', (await S(T, () => document.getElementById('card').innerText)).slice(0, 400)); await T.page.screenshot({ path: '/tmp/claude-0/-home-user/4d8f7d19-2bb5-56d8-a8cd-f21c82d93ae1/scratchpad/order1.png' }); }
  const other = await S(T, (c) => { const s = window.__dbg.snap(); for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k+1] === 0 && s.places[k] !== c) return s.places[k]; return -1; }, cap);
  console.log('other own place', other);
  if (other >= 0) {
    await S(T, (n) => window.__dbg.look(n, 20), other); await T.settle(500);
    const sp = await S(T, (n) => window.__dbg.screen(n), other);
    await T.page.touchscreen.tap(sp[0], sp[1]); await T.settle(500);
    console.log('after tap:', (await S(T, () => document.getElementById('card').innerText)).slice(0, 500));
    await T.page.screenshot({ path: '/tmp/claude-0/-home-user/4d8f7d19-2bb5-56d8-a8cd-f21c82d93ae1/scratchpad/order2.png' });
    const g = T.page.locator('#card [data-intent="5"]').first();
    if (await g.count()) { await g.click(); await T.settle(300); }
    const c = T.page.locator('#card [data-oconfirm]').first();
    if (await c.count() && await c.isEnabled()) { await c.click(); await T.settle(500); await T.advance(20); console.log('dest', await S(T, () => { const s = window.__dbg.snap(); return [s.dest[0], s.orderK?.[0], s.orderNode?.[0], s.refused]; })); }
  }
}
console.log('errors', T.errors); await T.done();
