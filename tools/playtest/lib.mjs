// Scripted playtest setup (headless Chromium, phone size, touch) for the map page. Run `npm run build:web`, serve with `vite preview`
// (127.0.0.1:4173), put a map pack in apps/web/public/packs/pilot-osm, then `node tools/playtest/<script>.mjs`.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
export const BASE = process.env.PT_BASE ?? 'http://127.0.0.1:4173';

export async function open({ dark = false, w = 390, h = 844, path = '/map.html?sandbox' } = {}) {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light' });
  // PT_PROTO=1: no OSM pack served here (a preview without one answers every path with the page), so use the prototype pack
  if (process.env.PT_PROTO) await ctx.route('**/packs/pilot-osm/**', (r) => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/graph\.bin\.gz|404/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(BASE + path);
  await page.waitForFunction(() => window.__dbg && window.__map, null, { timeout: 90000 });
  const T = {
    browser, ctx, page, errors,
    /** Send a command to the sim (starts the sim on first use). */
    cmd: (command) => page.evaluate((c) => window.__dbg.cmd(c), command),
    /** Run game ticks quickly (10 ticks = 1 game minute). */
    advance: async (ticks) => {
      const t0 = await page.evaluate(() => window.__dbg.snap()?.tick ?? 0);
      for (let left = ticks; left > 0; left -= 2000) await page.evaluate((n) => window.__dbg.post({ kind: 'advance', ticks: n }), Math.min(2000, left));
      await page.waitForFunction((t) => (window.__dbg.snap()?.tick ?? 0) >= t, t0 + ticks, { timeout: 120000, polling: 100 });
      await T.settle(150);
    },
    settle: (ms = 400) => page.waitForTimeout(ms),
    snap: (fn) => page.evaluate(fn),
    find: (name) => page.evaluate((n) => window.__dbg.find(n), name),
    done: async () => { await browser.close(); },
  };
  return T;
}

/** Start a game through the real start sheet. mode: 'Guided' | 'Standard' | 'Hardline' | 'Peaceful' | 'Tuned'. */
export async function begin(T, { state = 'Colorado', mode = 'Standard', speed = null } = {}) {
  const p = T.page;
  await p.getByText(state === 'Colorado' ? 'Recommended: Colorado' : new RegExp('^' + state)).first().click();
  await p.getByText('Next: story and mode').click();
  await p.locator('#start button', { hasText: new RegExp('^' + mode) }).first().click();
  await p.getByText('Start game').click();
  await T.settle(800);
  if (speed) await p.locator(`#sim button[data-r="${speed}"]`).first().click().catch(() => {});
  return T;
}
export const S = (T, fn, arg) => T.page.evaluate(fn, arg);
