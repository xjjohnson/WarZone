# Scripted playtests

Headless phone-size Chromium against the built map page, with the real map pack.

1. `npm run build:web`, and put a map pack in `apps/web/public/packs/pilot-osm` (the `pilot-pack.tar.gz` of a `mappack-N` release; unzip `graph.bin.gz` to `graph.bin`). The folder is not committed.
2. `node tools/playtest/serve.mjs` (a plain server: `vite preview` adds Content-Encoding to `.gz` files and breaks the loader).
3. Run one: `node tools/playtest/instant.mjs` (orders show at once), `cover.mjs [assault|treaty|spies|fog]` (enemy near setups), `ui.mjs` (pinch, box select, random touches at 4x slower CPU, light and dark, screenshots), `resume.mjs` (Away resume keeps camera and speed).

`lib.mjs` has `open`, `begin` (real start sheet), `cmd`, `advance` (waits for the ticks) and `snap` helpers; `window.__dbg` is the test hook in `map/main.ts`.
