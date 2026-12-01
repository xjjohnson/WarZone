# WarZone (Frontline USA)

Single-player real-time strategy game on a map of the United States, inspired by Supremacy: World War 3. Original names and art.

- AI nations that recruit, fight, defend, ally and negotiate
- Diplomacy: ceasefires, non-aggression, access, trade, alliances, gifts, tribute, calls to arms
- No pay-to-win, no forced ending (endless late game)

## Play
- Android: install the APK from the [latest release](https://github.com/xjjohnson/WarZone/releases/latest). The game checks for new versions itself (Intel tab, Updates) and downloads them; your saved game carries over.
- Browser: the GitHub Pages site of this repo, or open `dist/index.html` (mobile friendly, autosaves to localStorage).

## Repository layout
Monorepo (npm workspaces), see `docs/DESIGN-V2.md` section 17.2.
- `classic/` V1 game (single-file build), unchanged: `sim.js`, `ui.js`, `template.html`, `mapdata.json`, `make.js`, `test.js`, `smoke.js`. Served at `/classic/` on Pages.
- `apps/web/` V2 web app (Vite and TypeScript). Currently a placeholder.
- `apps/android/` the Capacitor Android app (own `npm install`, not part of the workspace). Still wraps V1.
- `packages/sim/` pure deterministic V2 simulation. `packages/data/` V2 tuning tables. `packages/map-pipeline/` arrives in Phase 1.
- `scripts/` build helpers. `docs/` design documents and decision records.

## Releasing an update
Add an entry at the top of `CHANGELOG.md` with a higher version number and merge to `main`. The `Build and release` workflow builds V1 and V2, publishes the release (APK and V1 files) and updates the web site.

## Develop
- Everything: `npm install`, then `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (builds V1, V2 and assembles `site/`).
- V2 dev server: `npm run dev`.
- V1: edit files in `classic/`, run `node make.js` there (rebuilds `classic/frontline-usa.html` and `classic/dist/`; the version comes from the root `CHANGELOG.md`), `node test.js 20 normal` for the headless AI run, `node smoke.js` for the UI smoke test. `node buildmap.mjs` and `node buildroads.mjs` regenerate the map.
- Android: `cd apps/android && npm install && npm run sync`; CI builds the APK.
