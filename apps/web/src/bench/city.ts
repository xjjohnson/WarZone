import { Application, Container, Sprite, Texture } from 'pixi.js';
import { createRng } from '@frontline/sim';
import { mkCanvas, type Scene } from './scene.js';

const GRID = 22, TW = 56, TH = 28; // diamond tile size
const STRUCTURES = 80, ACTORS = 150;

function blockTexture(color: string, height: number): Texture {
  const c = document.createElement('canvas'); c.width = TW + 4; c.height = TH + height + 4;
  const g = c.getContext('2d') as CanvasRenderingContext2D, cx = TW / 2 + 2, top = 2;
  const shade = (a: number): string => `color-mix(in srgb, ${color} ${a}%, black)`;
  g.fillStyle = shade(100); g.beginPath(); g.moveTo(cx, top); g.lineTo(cx + TW / 2, top + TH / 2); g.lineTo(cx, top + TH); g.lineTo(cx - TW / 2, top + TH / 2); g.closePath(); g.fill();
  g.fillStyle = shade(70); g.beginPath(); g.moveTo(cx - TW / 2, top + TH / 2); g.lineTo(cx, top + TH); g.lineTo(cx, top + TH + height); g.lineTo(cx - TW / 2, top + TH / 2 + height); g.closePath(); g.fill();
  g.fillStyle = shade(50); g.beginPath(); g.moveTo(cx + TW / 2, top + TH / 2); g.lineTo(cx, top + TH); g.lineTo(cx, top + TH + height); g.lineTo(cx + TW / 2, top + TH / 2 + height); g.closePath(); g.fill();
  return Texture.from(c);
}
function actorTexture(frame: number): Texture {
  const c = document.createElement('canvas'); c.width = 16; c.height = 24;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#2b3a2f'; g.fillRect(5, 8, 6, 10); g.fillStyle = '#d8b595'; g.beginPath(); g.arc(8, 5, 4, 0, 7); g.fill();
  g.fillStyle = '#1b241d'; g.fillRect(frame ? 4 : 6, 18, 3, 6); g.fillRect(frame ? 9 : 7, 18, 3, 6);
  return Texture.from(c);
}
const iso = (gx: number, gy: number): [number, number] => [(gx - gy) * (TW / 2), (gx + gy) * (TH / 2)];

/** 80 structures and 150 animated actors on a tilted grid, drawn with PixiJS (WebGL2). Placeholder art, as in design 17.5a. */
export class CityScene implements Scene {
  name = 'City scene, PixiJS (80 structures, 150 actors)';
  private app!: Application;
  private world = new Container();
  private canvas!: HTMLCanvasElement;
  private actors: { s: Sprite; gx: number; gy: number; tx: number; ty: number; sp: number }[] = [];
  private rng = createRng(5);
  private tex: Texture[] = [];
  private w = 0; private h = 0;

  async start(host: HTMLElement, w: number, h: number, dpr: number): Promise<void> {
    this.w = w; this.h = h;
    this.canvas = mkCanvas(host, w, h, dpr);
    this.app = new Application();
    await this.app.init({ canvas: this.canvas, width: w, height: h, resolution: dpr, antialias: false, background: '#2a3340', autoStart: false, preference: 'webgl' });
    this.app.ticker.stop();
    this.world.sortableChildren = true;
    this.app.stage.addChild(this.world);
    const colors = ['#8a6f4e', '#5f7f9a', '#7a8b5a', '#9a6a5a', '#6a6f7a', '#a38b4a'];
    this.tex = colors.flatMap((c) => [blockTexture(c, 18), blockTexture(c, 34)]);
    const taken = new Set<number>();
    for (let i = 0; i < STRUCTURES; i++) {
      let gx: number, gy: number, k: number;
      do { gx = 1 + this.rng.int(GRID - 2); gy = 1 + this.rng.int(GRID - 2); k = gy * GRID + gx; } while (taken.has(k));
      taken.add(k);
      const s = new Sprite(this.tex[this.rng.int(this.tex.length)]); s.anchor.set(0.5, 0.2);
      const [x, y] = iso(gx, gy); s.position.set(x, y); s.zIndex = y; this.world.addChild(s);
    }
    const frames = [actorTexture(0), actorTexture(1)];
    for (let i = 0; i < ACTORS; i++) {
      const s = new Sprite(frames[0]); s.anchor.set(0.5, 1);
      const gx = this.rng.next() * GRID, gy = this.rng.next() * GRID;
      this.actors.push({ s, gx, gy, tx: this.rng.next() * GRID, ty: this.rng.next() * GRID, sp: 0.8 + this.rng.next() });
      (s as Sprite & { frames?: Texture[] }).frames = frames; this.world.addChild(s);
    }
  }

  frame(tSec: number, dtMs: number): void {
    const dt = Math.min(dtMs, 50) / 1000;
    for (const a of this.actors) {
      const dx = a.tx - a.gx, dy = a.ty - a.gy, d = Math.hypot(dx, dy);
      if (d < 0.1) { a.tx = this.rng.next() * GRID; a.ty = this.rng.next() * GRID; } else { a.gx += (dx / d) * a.sp * dt; a.gy += (dy / d) * a.sp * dt; }
      const [x, y] = iso(a.gx, a.gy); a.s.position.set(x, y); a.s.zIndex = y + 1;
      a.s.texture = (a.s as Sprite & { frames: Texture[] }).frames[Math.floor(tSec * 6 + a.sp * 3) % 2] as Texture;
    }
    const z = 1 + Math.sin(tSec * 0.4) * 0.15;
    this.world.scale.set(z);
    this.world.position.set(this.w / 2 + Math.sin(tSec * 0.5) * 60 - 0, 80 + Math.cos(tSec * 0.35) * 30);
    this.app.render();
  }
  setOpacity(o: number): void { this.canvas.style.opacity = String(o); }
  info(): string { return 'PixiJS 8'; }
  stop(): void { this.app.destroy(false, { children: true, texture: true }); this.canvas.remove(); }
}
