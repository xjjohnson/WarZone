import { Application, Container, Graphics, Sprite } from 'pixi.js';
import { Art, TW, TH, footOf, LOOKS } from './art.js';
import { actorsAt, nightOf, type LifeInput } from './life.js';

// The compound scene (design 16.7, 17.5a, chunk 4B.2): a tilted tile world drawn with PixiJS. It shows what the sim's
// snapshot says (grid size, placed items, build site) and reports what the player does (place, move, tap). It never
// decides rules: the host asks the sim whether a tile is free (`canPlace`) and sends the command.
export interface ViewItem { s: number; x: number; y: number; hp: number; st: number }
export interface CompoundView { size: number; items: ViewItem[]; site: [number, number, number] | null }
export interface SceneHooks {
  /** True when structure s fits at x,y, ignoring the placed item at `skip` (-1 for none). */
  canPlace(s: number, x: number, y: number, skip: number): boolean;
  /** The player confirmed a new structure (index -1) or the new place of a placed one. */
  onConfirm(s: number, index: number, x: number, y: number): void;
  /** A placed structure was tapped (no ghost active). */
  onTap(index: number, item: ViewItem): void;
  /** The bare ground (or the wall) was tapped with no ghost active. */
  onGround?(): void;
  /** Ghost state changed (for the host's hints). */
  onGhost?(valid: boolean, s: number, x: number, y: number): void;
}
const iso = (gx: number, gy: number): [number, number] => [(gx - gy) * (TW / 2), (gx + gy) * (TH / 2)];
const POLY = (g: Graphics, pts: [number, number][]): Graphics => { g.poly(pts.flat()); return g; };
const diamond = (x: number, y: number, w: number, h: number): [number, number][] => [iso(x, y), iso(x + w, y), iso(x + w, y + h), iso(x, y + h)];

export class CityScene {
  readonly app = new Application();
  private world = new Container();
  private ground = new Graphics();
  private back = new Graphics();
  private front = new Graphics();
  private layer = new Container();
  private overlay = new Graphics();
  private lifeG = new Graphics();
  private nightG = new Graphics();
  private life: LifeInput | null = null; private t0 = performance.now(); private lastLife = 0; private raf = 0; private still = false;
  private ghost: { s: number; index: number; x: number; y: number; sprite: Sprite; valid: boolean } | null = null;
  private sprites: Sprite[] = [];
  private view: CompoundView = { size: 0, items: [], site: null };
  private scale = 1; private cx = 0; private cy = 0; // camera: world point at the screen centre, and zoom
  private W = 0; private H = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private moved = 0; private pinch = 0; private dragGhost = false;
  private dark = false;
  private selected = -1;
  /** Screen position (CSS pixels, relative to the canvas) of the ghost's top, for the host's confirm and cancel buttons; null when no ghost. */
  ghostAnchor: [number, number] | null = null;
  onFrame?: () => void;

  constructor(private hooks: SceneHooks, private art: Art) {}

  async start(canvas: HTMLCanvasElement, w: number, h: number, dpr: number, dark: boolean): Promise<void> {
    this.W = w; this.H = h; this.dark = dark;
    await this.app.init({ canvas, width: w, height: h, resolution: dpr, autoDensity: false, antialias: true, background: dark ? '#141b22' : '#8fa07a', autoStart: false, preference: 'webgl' });
    this.app.ticker.stop();
    this.layer.sortableChildren = true;
    this.world.addChild(this.ground, this.back, this.layer, this.lifeG, this.front, this.overlay);
    this.app.stage.addChild(this.world, this.nightG);
    this.still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!this.still) this.loop();
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => this.down(e)); canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e)); canvas.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.pinch = 0; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); this.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    this.fit(); this.render();
  }
  resize(w: number, h: number): void { this.W = w; this.H = h; this.app.renderer.resize(w, h); this.fit(); this.render(); }
  /** Camera bounds: the compound plus a margin, and zoom between 0.5x and 2.5x of the fit. */
  private bounds(): { x0: number; x1: number; y0: number; y1: number } {
    const n = Math.max(1, this.view.size), pts = [iso(0, 0), iso(n, 0), iso(n, n), iso(0, n)], m = 24;
    return { x0: Math.min(...pts.map((p) => p[0])) - m, x1: Math.max(...pts.map((p) => p[0])) + m, y0: Math.min(...pts.map((p) => p[1])) - m - 40, y1: Math.max(...pts.map((p) => p[1])) + m };
  }
  private fitScale(): number { const b = this.bounds(); return Math.min(this.W / (b.x1 - b.x0), this.H * 0.8 / (b.y1 - b.y0)); }
  /** Open closer than the whole picture: the diamond is wide and flat, so on a portrait phone the full fit leaves it a third of the screen. A bigger compound opens a little closer still, and panning shows the rest. */
  fit(): void { const b = this.bounds(); this.scale = this.fitScale() * Math.min(1.6, 1 + Math.max(0, this.view.size - 6) / 40); this.cx = (b.x0 + b.x1) / 2; this.cy = (b.y0 + b.y1) / 2; }
  private clamp(): void {
    const b = this.bounds(), f = this.fitScale();
    this.scale = Math.max(f * 0.8, Math.min(f * 3.6, this.scale));
    const hw = this.W / 2 / this.scale, hh = this.H / 2 / this.scale;
    this.cx = b.x1 - b.x0 <= 2 * hw ? (b.x0 + b.x1) / 2 : Math.max(b.x0 + hw, Math.min(b.x1 - hw, this.cx));
    this.cy = b.y1 - b.y0 <= 2 * hh ? (b.y0 + b.y1) / 2 : Math.max(b.y0 + hh, Math.min(b.y1 - hh, this.cy));
  }
  private toWorld(sx: number, sy: number): [number, number] { return [(sx - this.W / 2) / this.scale + this.cx, (sy - this.H / 2) / this.scale + this.cy]; }
  private toScreen(wx: number, wy: number): [number, number] { return [(wx - this.cx) * this.scale + this.W / 2, (wy - this.cy) * this.scale + this.H / 2]; }
  /** Grid tile (fractional) under a screen point. */
  tileAt(sx: number, sy: number): [number, number] { const [wx, wy] = this.toWorld(sx, sy); return [wy / TH + wx / TW, wy / TH - wx / TW]; }
  private zoomAt(sx: number, sy: number, f: number): void {
    const [wx, wy] = this.toWorld(sx, sy); this.scale *= f; this.clamp();
    this.cx = wx - (sx - this.W / 2) / this.scale; this.cy = wy - (sy - this.H / 2) / this.scale; this.clamp(); this.render();
  }

  // ---------- input ----------
  private local(e: PointerEvent): { x: number; y: number } { const r = (e.target as HTMLElement).getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private down(e: PointerEvent): void {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const p = this.local(e); this.pointers.set(e.pointerId, p); this.moved = 0;
    if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); this.dragGhost = false; return; }
    if (this.ghost) { const [tx, ty] = this.tileAt(p.x, p.y), [w, h] = footOf(this.ghost.s); if (tx >= this.ghost.x - 0.5 && tx <= this.ghost.x + w + 0.5 && ty >= this.ghost.y - 0.5 && ty <= this.ghost.y + h + 0.5) this.dragGhost = true; }
  }
  private move(e: PointerEvent): void {
    const prev = this.pointers.get(e.pointerId); if (!prev) return;
    const p = this.local(e), dx = p.x - prev.x, dy = p.y - prev.y; this.pointers.set(e.pointerId, p); this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch) this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / this.pinch); this.pinch = d; return;
    }
    if (this.dragGhost && this.ghost) { this.putGhost(p.x, p.y); return; }
    if (this.moved > 4) { this.cx -= dx / this.scale; this.cy -= dy / this.scale; this.clamp(); this.render(); }
  }
  private up(e: PointerEvent): void {
    const p = this.local(e); this.pointers.delete(e.pointerId); if (this.pointers.size < 2) this.pinch = 0;
    const wasDrag = this.dragGhost; this.dragGhost = false;
    if (this.moved > 6 || wasDrag) return;
    if (this.ghost) { this.putGhost(p.x, p.y); return; } // a tap on the ground moves the ghost there
    const i = this.hit(p.x, p.y); if (i >= 0) this.hooks.onTap(i, this.view.items[i] as ViewItem); else this.hooks.onGround?.();
  }
  /** The placed item whose drawn sprite is under the point (front-most first). */
  private hit(sx: number, sy: number): number {
    const [wx, wy] = this.toWorld(sx, sy);
    let best = -1, bz = -1e9;
    this.sprites.forEach((sp, i) => {
      if (!sp.visible || sp.zIndex <= bz || this.view.items[i]!.hp <= -1) return;
      const tw = sp.texture.width, th = sp.texture.height, lx = (wx - sp.x) / sp.scale.x, ly = (wy - sp.y) / sp.scale.y; // relative to the anchor point
      if (lx >= -sp.anchor.x * tw && lx <= (1 - sp.anchor.x) * tw && ly >= -sp.anchor.y * th && ly <= (1 - sp.anchor.y) * th) { best = i; bz = sp.zIndex; }
    });
    return best;
  }

  // ---------- ghost (placing and moving) ----------
  /** Start placing structure s (index -1) or moving the placed item `index` of structure s. */
  beginGhost(s: number, index = -1, at?: [number, number]): void {
    this.endGhost();
    const f = this.art.of(s), sp = new Sprite(f.texture); sp.anchor.set(f.anchor[0], f.anchor[1]); sp.scale.set(f.scale ?? 1); sp.alpha = 0.8;
    this.layer.addChild(sp);
    const item = index >= 0 ? this.view.items[index] : undefined;
    this.ghost = { s, index, x: item?.x ?? at?.[0] ?? 0, y: item?.y ?? at?.[1] ?? 0, sprite: sp, valid: false };
    if (!item && !at) { const [w, h] = footOf(s); this.ghost.x = Math.round(this.view.size / 2 - w / 2); this.ghost.y = Math.round((this.view.size - 1) / 2 - h / 2); }
    this.refreshGhost(); this.render();
  }
  endGhost(): void { if (this.ghost) { this.ghost.sprite.destroy(); this.ghost = null; this.ghostAnchor = null; this.overlay.clear(); this.syncSprites(); this.render(); } }
  get ghostInfo(): { s: number; index: number; x: number; y: number; valid: boolean } | null { return this.ghost ? { s: this.ghost.s, index: this.ghost.index, x: this.ghost.x, y: this.ghost.y, valid: this.ghost.valid } : null; }
  confirmGhost(): boolean { const g = this.ghost; if (!g || !g.valid) return false; this.hooks.onConfirm(g.s, g.index, g.x, g.y); this.endGhost(); return true; }
  private putGhost(sx: number, sy: number): void {
    const g = this.ghost; if (!g) return;
    const [w, h] = footOf(g.s), [tx, ty] = this.tileAt(sx, sy);
    g.x = Math.max(0, Math.min(this.view.size - w, Math.round(tx - w / 2))); g.y = Math.max(0, Math.min(this.view.size - 1 - h, Math.round(ty - h / 2)));
    this.refreshGhost(); this.render();
  }
  private refreshGhost(): void {
    const g = this.ghost; if (!g) return;
    g.valid = this.hooks.canPlace(g.s, g.x, g.y, g.index);
    const [w, h] = footOf(g.s), [sx, sy] = iso(g.x + w, g.y + h);
    g.sprite.position.set(sx, sy); g.sprite.zIndex = (g.x + w + g.y + h) * 10 + 5; g.sprite.tint = g.valid ? 0xcfffd0 : 0xffb0b0;
    this.hooks.onGhost?.(g.valid, g.s, g.x, g.y);
    this.syncSprites();
  }

  /** Highlight one placed item (-1 for none). */
  setSelected(i: number): void { this.selected = i; this.render(); }
  /** Screen point (CSS pixels, canvas-relative) just above a placed item, for radial menus and bubbles. */
  anchorOf(s: number, x: number, y: number): [number, number] {
    const [w, h] = footOf(s), p = this.toScreen(...iso(x + w / 2, y + h / 2)); return [p[0], p[1] - ((LOOKS[s]?.height ?? 20) + 6) * this.scale];
  }
  // ---------- drawing ----------
  setView(v: CompoundView): void {
    const resized = v.size !== this.view.size; this.view = v; if (this.selected >= v.items.length) this.selected = -1;
    if (resized) { this.fit(); this.drawGround(); }
    this.syncSprites(); if (this.ghost) this.refreshGhost(); this.render();
  }
  private drawGround(): void {
    const n = this.view.size, d = this.dark;
    this.ground.clear(); this.back.clear(); this.front.clear(); if (!n) return;
    const a = d ? 0x1d2a22 : 0x9db287, b = d ? 0x22302a : 0x93a97d;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { POLY(this.ground, diamond(x, y, 1, 1)).fill(y === n - 1 ? (d ? 0x3a3d42 : 0xa9a79b) : (x + y) % 2 ? a : b); } // the bottom row is the gate road
    for (let i = 0; i <= n; i++) { this.ground.moveTo(...iso(i, 0)).lineTo(...iso(i, n)); this.ground.moveTo(...iso(0, i)).lineTo(...iso(n, i)); }
    this.ground.stroke({ width: 1, color: d ? 0xffffff : 0x000000, alpha: 0.08 });
    // road tiles of the gate row and a path to the middle
    const wall = d ? 0x5b6470 : 0xcdd0cf, top = d ? 0x7a8594 : 0xe6e8e6, H = 12, gate = n >> 1;
    const seg = (g: Graphics, p: [number, number], q: [number, number]): void => {
      POLY(g, [p, q, [q[0], q[1] - H], [p[0], p[1] - H]]).fill(wall); g.moveTo(p[0], p[1] - H).lineTo(q[0], q[1] - H).stroke({ width: 2, color: top });
    };
    for (let i = 0; i < n; i++) { seg(this.back, iso(i, 0), iso(i + 1, 0)); seg(this.back, iso(0, i), iso(0, i + 1)); } // north and west walls behind the buildings
    for (let i = 0; i < n; i++) { seg(this.front, iso(n, i), iso(n, i + 1)); if (i < gate - 1 || i > gate + 1) seg(this.front, iso(i, n), iso(i + 1, n)); } // east wall, south wall with a three-tile gate
    for (const [x, y] of [[0, 0], [n, 0], [n, n], [0, n], [gate - 1, n], [gate + 2, n]] as [number, number][]) { // corner and gate towers
      const [px, py] = iso(x, y); POLY(this.front, [[px - 7, py], [px + 7, py], [px + 7, py - 30], [px - 7, py - 30]]).fill(d ? 0x646d79 : 0xb9bcba); POLY(this.front, [[px - 9, py - 30], [px + 9, py - 30], [px + 9, py - 38], [px - 9, py - 38]]).fill(d ? 0x3c434c : 0x7f8a85);
    }
  }
  private syncSprites(): void {
    const items = this.view.items;
    while (this.sprites.length > items.length) this.sprites.pop()!.destroy();
    items.forEach((it, i) => {
      let sp = this.sprites[i]; const f = this.art.of(it.s);
      if (!sp) { sp = new Sprite(f.texture); this.sprites[i] = sp; this.layer.addChild(sp); }
      sp.texture = f.texture; sp.anchor.set(f.anchor[0], f.anchor[1]); sp.scale.set(f.scale ?? 1);
      const [w, h] = footOf(it.s), [sx, sy] = iso(it.x + w, it.y + h);
      sp.position.set(sx, sy); sp.zIndex = (it.x + w + it.y + h) * 10; sp.alpha = 0.55 + 0.45 * Math.max(0, Math.min(1, it.hp / 100));
      sp.tint = it.hp < 40 ? 0x9a8a80 : 0xffffff; sp.visible = !(this.ghost && this.ghost.index === i);
    });
    // the site being built shows as a scaffold diamond
    if (this.view.site) { /* drawn in overlay */ }
  }
  private drawOverlay(): void {
    const o = this.overlay; o.clear();
    const site = this.view.site;
    if (site) { // scaffold: an amber footprint with corner posts and cross braces
      const [w, h] = footOf(site[0]), [sx, sy] = [site[1], site[2]], H = 22, q = diamond(sx, sy, w, h);
      POLY(o, q).fill({ color: 0xe0a030, alpha: 0.3 }); POLY(o, q).stroke({ width: 2, color: 0xe0a030 });
      for (const [px, py] of q) { o.moveTo(px, py).lineTo(px, py - H); }
      o.moveTo(q[0]![0], q[0]![1] - H).lineTo(q[1]![0], q[1]![1] - H).lineTo(q[2]![0], q[2]![1] - H).lineTo(q[3]![0], q[3]![1] - H).lineTo(q[0]![0], q[0]![1] - H);
      o.moveTo(q[3]![0], q[3]![1]).lineTo(q[2]![0], q[2]![1] - H).moveTo(q[2]![0], q[2]![1]).lineTo(q[1]![0], q[1]![1] - H);
      o.stroke({ width: 1.5, color: 0xe0a030, alpha: 0.9 });
    }
    const sel = this.selected >= 0 ? this.view.items[this.selected] : undefined;
    if (sel && !this.ghost) { const [w, h] = footOf(sel.s); POLY(o, diamond(sel.x, sel.y, w, h)).fill({ color: 0xffffff, alpha: 0.18 }); POLY(o, diamond(sel.x, sel.y, w, h)).stroke({ width: 3, color: 0xffffff, alpha: 0.9 }); }
    const g = this.ghost; if (!g) { this.ghostAnchor = null; return; }
    const [w, h] = footOf(g.s), col = g.valid ? 0x35d07a : 0xe04b4b;
    POLY(o, diamond(g.x, g.y, w, h)).fill({ color: col, alpha: 0.35 }); POLY(o, diamond(g.x, g.y, w, h)).stroke({ width: 3, color: col });
    const [tx, ty] = iso(g.x + (w - h) / 2 + h / 2 - h / 2 + 0, g.y); const top = this.toScreen(...iso(g.x, g.y));
    void tx; void ty; this.ghostAnchor = [this.toScreen(...iso(g.x + w / 2, g.y + h / 2))[0], top[1]];
  }
  render(): void {
    this.world.scale.set(this.scale); this.world.position.set(this.W / 2 - this.cx * this.scale, this.H / 2 - this.cy * this.scale);
    this.drawOverlay(); this.app.render(); this.onFrame?.();
  }
  /** Test and host helpers. */
  get camera(): { scale: number; fit: number } { return { scale: this.scale, fit: this.fitScale() }; }
  screenOfTile(x: number, y: number): [number, number] { return this.toScreen(...iso(x, y)); }
  /** The living city (4B.4): the sim state the actors follow. Pure presentation. */
  setLife(l: LifeInput): void { this.life = l; if (this.still) this.paintLife(0); }
  /** Actors and the day and night tint, at about 20 frames a second while the scene is on screen. */
  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(); if (now - this.lastLife < 50 || !this.life || !this.life.size) return;
    this.lastLife = now; this.paintLife((now - this.t0) / 1000); this.app.render();
  };
  private paintLife(t: number): void {
    const g = this.lifeG, l = this.life; g.clear();
    this.nightG.clear();
    if (!l || !l.size) return;
    const night = nightOf(l.clock); if (night > 0.01) { this.nightG.rect(0, 0, this.W, this.H).fill({ color: 0x0a1530, alpha: night }); }
    for (const a of actorsAt(l, t)) {
      const [px, py] = iso(a.x, a.y);
      if (a.kind === 'soldier') { g.circle(px, py - 4, 3).fill(0x4a6b32); g.circle(px, py - 8.5, 2).fill(0xd9b38c); }
      else if (a.kind === 'guard') { g.circle(px, py - 4, 3).fill(0x2b4a7a); g.circle(px, py - 8.5, 2).fill(0xd9b38c); g.rect(px + 2, py - 9, 1.5, 7).fill(0x222222); }
      else if (a.kind === 'worker') { g.circle(px, py - 4, 3).fill(0xf0b020); g.circle(px, py - 8.5, 2).fill(0xe8c6a0); g.rect(px - 3, py - 11.5, 6, 1.6).fill(0xf0f0f0); }
      else if (a.kind === 'vehicle') { g.roundRect(px - 7, py - 7, 14, 7, 2).fill(0x6f7d5a); g.rect(px - 7, py - 3, 14, 1.4).fill(0x2a3320); }
      else if (a.kind === 'smoke') { for (let k = 0; k < 3; k++) { const f = ((t * 0.35 + a.ph * 0.3 + k / 3) % 1); g.circle(px + Math.sin(f * 6 + a.ph) * 3, py - 14 - f * 26, 4 + f * 7).fill({ color: 0x3a3a3a, alpha: 0.5 * (1 - f) }); } }
      else if (a.kind === 'fire') { const f = 0.7 + 0.3 * Math.sin(t * 14 + a.ph * 2); g.ellipse(px, py - 8, 6 * f, 9 * f).fill({ color: 0xe8561a, alpha: 0.85 }); g.ellipse(px, py - 7, 3 * f, 5 * f).fill({ color: 0xffd24a, alpha: 0.9 }); }
      else if (a.kind === 'flash') { g.star(px, py - 8, 5, 5, 1.8, t * 3).fill({ color: 0xffe36b, alpha: 0.95 }); }
      else if (a.kind === 'radar') { g.moveTo(px, py - 28).lineTo(px + Math.cos(a.hd) * 13, py - 28 + Math.sin(a.hd) * 6).stroke({ width: 2, color: 0x7fe0ff, alpha: 0.85 }); }
    }
  }
  destroy(): void { cancelAnimationFrame(this.raf); this.app.destroy(false, { children: true }); }
}
