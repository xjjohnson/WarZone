// Governor policy: set the Land corps to Alert from the Hub and check a unit follows.
import { open, begin, S } from './lib.mjs';
const T = await open({ path: '/map.html' });
await T.settle(2000); await begin(T, { mode: 'Standard' }); await T.settle(1500);
await T.cmd({ type: 'funds', owner: 0, value: 1000 });
const cap = await S(T, () => { const s = window.__dbg.snap(); for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k+1] === 0) return s.places[k]; return -1; });
for (let k = 0; k < 3; k++) await T.cmd({ type: 'spawnAt', owner: 0, node: cap, kind: 2 }); await T.advance(20);
await T.page.evaluate(() => { document.querySelectorAll('.x').forEach((b) => b.click()); });
await T.page.locator('#hubbtn').click(); await T.settle(400);
await T.page.locator('#hub [data-tab="policy"]').click(); await T.settle(400);
await T.page.locator('#hub [data-h="pol:0.0.0:2"]').click(); await T.settle(800); await T.advance(3);
console.log('readiness', await S(T, () => { const s = window.__dbg.snap(); return [...Array(s.count).keys()].map((i) => s.ready?.[i]); }));
await T.page.locator('#hub [data-tab="policy"]').click(); await T.settle(300);
console.log((await S(T, () => document.querySelector('#hub .hb').innerText)).slice(0, 300));
await T.page.screenshot({ path: '/tmp/claude-0/-home-user/4d8f7d19-2bb5-56d8-a8cd-f21c82d93ae1/scratchpad/policy.png' });
console.log('errors', T.errors); await T.done();
