// Add loose units to an existing company from the unit card, on a phone-size screen.
import { open, begin, S } from './lib.mjs';
const T = await open({ path: '/map.html' });
await T.settle(2000); await begin(T, { mode: 'Standard' }); await T.settle(1500);
const cap = await S(T, () => { const s = window.__dbg.snap(); for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k+1] === 0) return s.places[k]; return -1; });
for (let k = 0; k < 5; k++) await T.cmd({ type: 'spawnAt', owner: 0, node: cap, kind: 2 }); await T.advance(5);
const ids = await S(T, () => { const s = window.__dbg.snap(); const o = []; for (let i = 0; i < s.count; i++) if (s.owner[i] === 0) o.push(s.id[i]); return o; });
console.log('units', ids);
await T.cmd({ type: 'group', owner: 0, units: ids.slice(0, 3), ech: 1 }); await T.advance(3);
await S(T, (n) => window.__dbg.look(n, 20), cap); await T.settle(500);
await T.page.evaluate(() => { document.querySelectorAll('.x').forEach((b) => b.click()); });
for (const loose of [ids[3], ids[4]]) {
  await S(T, (id) => window.__dbg.select(id), loose); await T.settle(300);
  const pos = await S(T, (id) => { const s = window.__dbg.snap(); return window.__dbg.unitScreen(s.id.indexOf(id)); }, loose);
  await T.page.touchscreen.tap(pos[0], pos[1]); await T.settle(500);
  const b = T.page.locator('#card [data-addto]').first();
  console.log('addto button for', loose, await b.count());
  if (await b.count()) {
    await b.click(); await T.settle(300);
    console.log((await S(T, () => document.getElementById('card').innerText)).slice(0, 250));
    const t = T.page.locator('#card [data-addtof]').first();
    if (await t.count()) { await t.click(); await T.settle(600); await T.advance(5); }
  }
  console.log('forms', await S(T, () => window.__dbg.snap().forms.map((f) => f.units.length)));
}
await T.page.screenshot({ path: '/tmp/claude-0/-home-user/4d8f7d19-2bb5-56d8-a8cd-f21c82d93ae1/scratchpad/addto.png' });
console.log('errors', T.errors); await T.done();
