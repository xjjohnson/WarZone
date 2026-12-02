// Organise tab: move a unit from one company to another, take one out, on a phone-size screen.
import { open, begin, S } from './lib.mjs';
const T = await open({ path: '/map.html' });
await T.settle(2000); await begin(T, { mode: 'Standard' }); await T.settle(1500);
const cap = await S(T, () => { const s = window.__dbg.snap(); for (let k = 0; k + 5 < s.places.length; k += 6) if (s.places[k+1] === 0) return s.places[k]; return -1; });
for (let k = 0; k < 5; k++) await T.cmd({ type: 'spawnAt', owner: 0, node: cap, kind: 2 }); await T.advance(5);
await T.cmd({ type: 'group', owner: 0, units: [0, 1, 2], ech: 1 }); await T.cmd({ type: 'group', owner: 0, units: [3, 4], ech: 1 }); await T.advance(310);
await T.page.evaluate(() => { document.querySelectorAll('.x').forEach((b) => b.click()); });
await T.page.locator('#hubbtn').click(); await T.settle(400);
await T.page.locator('#hub [data-tab="org"]').click(); await T.settle(400);
console.log((await S(T, () => document.querySelector('#hub .hb').innerText)).slice(0, 500));
await T.page.locator('#hub [data-h="orgpick:2"]').click(); await T.settle(300);
await T.page.locator('#hub [data-h="orgto:3"]').click(); await T.settle(600); await T.advance(5);
console.log('forms', await S(T, () => window.__dbg.snap().forms.map((f) => f.units)));
await T.page.locator('#hub [data-tab="org"]').click(); await T.settle(300);
await T.page.screenshot({ path: '/tmp/claude-0/-home-user/4d8f7d19-2bb5-56d8-a8cd-f21c82d93ae1/scratchpad/org.png' });
await T.page.locator('#hub [data-h^="divsel:"]').first().click(); await T.settle(500);
console.log('after division select, card:', (await S(T, () => document.getElementById('card').innerText)).slice(0, 160));
console.log('errors', T.errors); await T.done();
