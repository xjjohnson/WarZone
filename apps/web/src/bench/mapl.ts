import type { Map as MlMap } from 'maplibre-gl';
import { autoCam, makeData, W, H, FOG_W, FOG_H, OWNER_RGB, MARKERS } from './data.js';
import type { Scene } from './scene.js';

const lng = (x: number): number => (x - W / 2) * 0.1;
const lat = (y: number): number => -(y - H / 2) * 0.1;

/** MapLibre GL JS with the same synthetic data as GeoJSON layers and a style with no network tiles. */
export class MapLibreScene implements Scene {
  name: string;
  private map!: MlMap;
  private el!: HTMLElement;
  constructor(private pitchDeg: number) { this.name = `MapLibre GL, ${pitchDeg ? 'tilted ' + pitchDeg + '°' : 'flat'}`; }

  async start(host: HTMLElement, w: number, h: number): Promise<void> {
    const { Map } = await import('maplibre-gl');
    const d = makeData();
    const pts = { type: 'FeatureCollection', features: Array.from({ length: MARKERS }, (_, i) => ({ type: 'Feature', properties: { c: `rgb(${(OWNER_RGB[d.owner[i] as number] as number[]).map((v) => Math.round(v * 255)).join(',')})` }, geometry: { type: 'Point', coordinates: [lng(d.markers[i * 2] as number), lat(d.markers[i * 2 + 1] as number)] } })) };
    const lines = { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: Array.from({ length: d.edges.length / 4 }, (_, i) => [[lng(d.edges[i * 4] as number), lat(d.edges[i * 4 + 1] as number)], [lng(d.edges[i * 4 + 2] as number), lat(d.edges[i * 4 + 3] as number)]]) } };
    const cells = (f: (x: number, y: number) => Record<string, number>): object => ({
      type: 'FeatureCollection',
      features: Array.from({ length: FOG_W * FOG_H }, (_, k) => { const x = k % FOG_W, y = (k / FOG_W) | 0, cw = W / FOG_W, ch = H / FOG_H; const x0 = lng(x * cw), x1 = lng((x + 1) * cw), y0 = lat(y * ch), y1 = lat((y + 1) * ch); return { type: 'Feature', properties: f(x, y), geometry: { type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] } }; }),
    });
    const terrain = cells((x, y) => ({ e: (Math.sin(x * 0.21) + Math.cos(y * 0.33) + Math.sin((x + y) * 0.11)) / 3 }));
    const fog = cells((x, y) => ({ o: (1 - (d.fog[y * FOG_W + x] as number) / 255) * 0.72 }));
    this.el = document.createElement('div'); this.el.style.cssText = `position:absolute;inset:0;width:${w}px;height:${h}px`; host.appendChild(this.el);
    this.map = new Map({
      container: this.el, interactive: true, attributionControl: false, fadeDuration: 0, center: [0, 0], zoom: 3, pitch: this.pitchDeg,
      style: {
        version: 8, sources: { terrain: { type: 'geojson', data: terrain as never }, lines: { type: 'geojson', data: lines as never }, pts: { type: 'geojson', data: pts as never }, fog: { type: 'geojson', data: fog as never } },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#071022' } },
          { id: 'terrain', type: 'fill', source: 'terrain', paint: { 'fill-color': ['interpolate', ['linear'], ['get', 'e'], -0.7, '#5d7b4d', 0.7, '#b39f80'] } },
          { id: 'lines', type: 'line', source: 'lines', paint: { 'line-color': '#1e1e24', 'line-opacity': 0.55, 'line-width': 1 } },
          { id: 'pts', type: 'circle', source: 'pts', paint: { 'circle-radius': 6, 'circle-color': ['get', 'c'], 'circle-stroke-width': 1.5, 'circle-stroke-color': '#0d0d10' } },
          { id: 'fog', type: 'fill', source: 'fog', paint: { 'fill-color': '#080d1a', 'fill-opacity': ['get', 'o'] } },
        ],
      },
    });
    await new Promise<void>((res) => this.map.once('load', () => res()));
  }

  frame(tSec: number): void {
    const c = autoCam(tSec);
    this.map.jumpTo({ center: [lng(c.cx), lat(c.cy)], zoom: 2.2 + c.zoom * 0.9, pitch: this.pitchDeg });
  }
  setOpacity(o: number): void { this.el.style.opacity = String(o); }
  info(): string { return 'MapLibre GL JS 5'; }
  stop(): void { this.map.remove(); this.el.remove(); }
}
