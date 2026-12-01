# ADR 0001: World map renderer

Status: accepted, 2026-12-01 (chunk 0.2).

## Decision
- **World map: a custom WebGL2 renderer** (own tiles, own shaders for terrain, roads, markers and fog) instead of MapLibre GL JS.
- **City compound: PixiJS v8** (pre-rendered 2.5D sprites), as already planned in design section 17.5a. PixiJS may also host the map layers later; the world renderer stays behind a small scene interface so that can change.
- MapLibre is removed from the repository. Satellite imagery, labels and gestures are ours to build; this is the cost of the choice.

## Evidence
Benchmark page (`/bench.html`, 2,000 markers, 20,000 road edges, fog mask, terrain shader, automatic pan and zoom, 8 s per scene), run by Justin on a Samsung Galaxy S24 Ultra (Adreno 750, Chrome 158, devicePixelRatio 2.625), 2026-12-01:

| Scene | fps | p95 ms | worst ms | JS ms/frame | setup ms |
|---|---|---|---|---|---|
| Custom WebGL2, flat | 60.2 | 17 | 25 | 0.16 | 108 |
| Custom WebGL2, tilted 45° | 60.9 | 17 | 42 | 0.17 | 13 |
| MapLibre GL, flat | 60.1 | 17 | 17 | 0.75 | 1065 |
| MapLibre GL, tilted 45° | 60.1 | 17 | 17 | 0.69 | 337 |
| City scene, PixiJS (80 structures, 150 actors) | 60.9 | 17 | 25 | 0.76 | 475 |
| Map to city cross-fade, both alive | 60.1 | 17 | 17 | 1.01 | 47 |

Every candidate holds 60 fps on this phone, so frame rate does not separate them. The S24 Ultra is high end; the differences that matter for a mid-range phone are the cost per frame and the start-up cost:
- MapLibre used about 4.5 times the JavaScript time per frame (0.7 ms against 0.16 ms) and took about 10 times as long to set up (1,065 ms against 108 ms) with the same data. On a Pixel 6a class phone that headroom is what keeps 60 fps and the 3 second cold start.
- MapLibre adds roughly 800 KB of script (about 45% of the 1.5 MB gzipped bundle budget before any game code). The custom renderer is a few kilobytes.
- The design needs a fog mask, deception markers, supply-line overlays and a tilted view that all share one coordinate system with the sim. These were straightforward as shaders and buffers and would be extra layers and workarounds in MapLibre.
- The tilt test passed with a simple perspective in the vertex shader, so the 2.5D tilt does not need MapLibre's pitch.
- The worst frame on the custom tilted map was 42 ms, one frame in an 8 second run (likely the first draw after the shader switch). It is worth watching but not a blocker.

## Consequences
- We own pan, zoom, label placement, tile loading and the satellite view. Phase 1 (map pipeline) builds tiles in a format the custom renderer reads directly.
- Gestures (drag, pinch) already exist in the benchmark renderer and move into the game.
- We still need a low-end check: the benchmark page stays at `/bench.html` and should be run on a mid-range or older Android device when one is available. If the custom renderer fails the budget there, throttle detail (fewer edges, lower resolution) before reconsidering the library.
- Open risk: text labels. Plan is a signed-distance-field glyph atlas drawn by the same renderer, or HTML labels over the canvas for the few that need accessibility.
