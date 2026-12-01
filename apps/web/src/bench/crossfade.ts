import { GlMap } from './glmap.js';
import { CityScene } from './city.js';
import type { Scene } from './scene.js';

/** Both scenes live at once and fade into each other every 3 seconds, the way the map-to-compound transition would. */
export class CrossFade implements Scene {
  name = 'Map to city cross-fade (both scenes alive)';
  private map = new GlMap(0); private city = new CityScene();
  async start(host: HTMLElement, w: number, h: number, dpr: number): Promise<void> {
    await this.map.start(host, w, h, dpr); await this.city.start(host, w, h, dpr);
  }
  frame(tSec: number, dtMs: number): void {
    const p = (tSec % 6) / 3; // 0..2
    const o = p < 1 ? p : 2 - p; // triangle wave, smoothed below
    const f = o * o * (3 - 2 * o);
    this.city.setOpacity(f); this.map.setOpacity(1);
    this.map.frame(tSec); this.city.frame(tSec, dtMs);
  }
  info(): string { return this.map.info(); }
  stop(): void { this.map.stop(); this.city.stop(); }
}
