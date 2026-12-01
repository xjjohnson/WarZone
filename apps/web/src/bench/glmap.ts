import { autoCam, makeData, OWNER_RGB, W, H, FOG_W, FOG_H, MARKERS, EDGES, type BenchData } from './data.js';
import { mkCanvas, type Scene } from './scene.js';

const VS_COMMON = `#version 300 es
precision highp float;
uniform vec2 uCenter; uniform float uScale; uniform float uPitch; uniform vec2 uRes;
vec4 proj(vec2 w) {
  vec2 p = (w - uCenter) * uScale;
  float z = p.y * sin(uPitch);
  float k = 1.0 + z / 1600.0;
  vec2 q = vec2(p.x, p.y * cos(uPitch)) / k;
  return vec4(q.x / (uRes.x * 0.5), -q.y / (uRes.y * 0.5), 0.0, 1.0);
}`;
const bgVS = `${VS_COMMON}
in vec2 aPos; out vec2 vW;
void main() { vW = aPos; gl_Position = proj(aPos); }`;
// Terrain view: layered value noise as a stand-in for hillshade and land cover.
const bgFS = `#version 300 es
precision highp float;
in vec2 vW; out vec4 o;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float e = 0.0, a = 0.5; vec2 p = vW * 0.02;
  for (int i = 0; i < 5; i++) { e += a * n(p); p *= 2.0; a *= 0.5; }
  vec3 low = vec3(0.36, 0.48, 0.30), high = vec3(0.70, 0.62, 0.50);
  float s = clamp((n(vW * 0.02 + 0.01) - n(vW * 0.02)) * 18.0 + 0.5, 0.6, 1.2);
  o = vec4(mix(low, high, smoothstep(0.3, 0.7, e)) * s, 1.0);
}`;
const lineVS = `${VS_COMMON}
in vec2 aPos; void main() { gl_Position = proj(aPos); }`;
const lineFS = `#version 300 es
precision mediump float; out vec4 o; void main() { o = vec4(0.12, 0.12, 0.14, 0.55); }`;
const ptVS = `${VS_COMMON}
in vec2 aPos; in vec3 aCol; uniform float uPt; out vec3 vC;
void main() { vC = aCol; gl_Position = proj(aPos); gl_PointSize = uPt; }`;
const ptFS = `#version 300 es
precision mediump float; in vec3 vC; out vec4 o;
void main() { vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; o = vec4(r > 0.38 ? vec3(0.05) : vC, 1.0); }`;
const fogFS = `#version 300 es
precision highp float; in vec2 vW; out vec4 o; uniform sampler2D uFog;
void main() { float v = texture(uFog, vec2(vW.x / ${W}.0, vW.y / ${H}.0)).r; o = vec4(0.03, 0.05, 0.1, (1.0 - v) * 0.72); }`;

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram() as WebGLProgram;
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const sh = gl.createShader(t) as WebGLShader; gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  return p;
}

export class GlMap implements Scene {
  name: string;
  private gl!: WebGL2RenderingContext;
  private canvas!: HTMLCanvasElement;
  private data: BenchData = makeData();
  private progs: Record<string, WebGLProgram> = {};
  private bufs: Record<string, WebGLBuffer> = {};
  private fogTex!: WebGLTexture;
  private w = 0; private h = 0; private dpr = 1;
  private drag: { x: number; y: number } | null = null;
  private manual: { cx: number; cy: number; zoom: number } | null = null;
  private rendererName = '';
  constructor(private pitchDeg: number) { this.name = `Custom WebGL2, ${pitchDeg ? 'tilted ' + pitchDeg + '°' : 'flat'}`; }
  info(): string { return this.rendererName; }

  async start(host: HTMLElement, w: number, h: number, dpr: number): Promise<void> {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas = mkCanvas(host, w, h, dpr);
    const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'unknown GPU';
    this.progs = { bg: compile(gl, bgVS, bgFS), line: compile(gl, lineVS, lineFS), pt: compile(gl, ptVS, ptFS), fog: compile(gl, bgVS, fogFS) };
    const buf = (k: string, d: Float32Array): void => { const b = gl.createBuffer() as WebGLBuffer; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); this.bufs[k] = b; };
    buf('quad', new Float32Array([-500, -400, 1500, -400, -500, 1000, -500, 1000, 1500, -400, 1500, 1000]));
    buf('fogquad', new Float32Array([0, 0, W, 0, 0, H, 0, H, W, 0, W, H]));
    buf('edges', this.data.edges);
    const mk = new Float32Array(MARKERS * 5);
    for (let i = 0; i < MARKERS; i++) { mk.set([this.data.markers[i * 2] as number, this.data.markers[i * 2 + 1] as number, ...(OWNER_RGB[this.data.owner[i] as number] as number[])], i * 5); }
    buf('pts', mk);
    const tex = gl.createTexture() as WebGLTexture; this.fogTex = tex;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, FOG_W, FOG_H, 0, gl.RED, gl.UNSIGNED_BYTE, this.data.fog);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.bindGestures();
  }

  private bindGestures(): void {
    const c = this.canvas, pts = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.drag = { x: e.clientX, y: e.clientY }; });
    c.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const cam = this.manual ?? (this.manual = { ...autoCam(0) });
      const prev = pts.get(e.pointerId) as { x: number; y: number }; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
        const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.zoom = Math.max(0.5, Math.min(8, cam.zoom * d / pinch)); pinch = d;
      } else { cam.cx -= (e.clientX - prev.x) / (cam.zoom * 1.0); cam.cy -= (e.clientY - prev.y) / (cam.zoom * 1.0); }
    });
    const up = (e: PointerEvent): void => { pts.delete(e.pointerId); pinch = 0; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); const cam = this.manual ?? (this.manual = { ...autoCam(0) }); cam.zoom = Math.max(0.5, Math.min(8, cam.zoom * Math.exp(-e.deltaY * 0.001))); }, { passive: false });
  }

  frame(tSec: number): void {
    const gl = this.gl, cam = this.manual ?? autoCam(tSec);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const uni = (p: WebGLProgram): void => {
      gl.useProgram(p);
      gl.uniform2f(gl.getUniformLocation(p, 'uCenter'), cam.cx, cam.cy);
      gl.uniform1f(gl.getUniformLocation(p, 'uScale'), cam.zoom * (this.w / W) * 1.0);
      gl.uniform1f(gl.getUniformLocation(p, 'uPitch'), (this.pitchDeg * Math.PI) / 180);
      gl.uniform2f(gl.getUniformLocation(p, 'uRes'), this.w, this.h);
    };
    const attr = (p: WebGLProgram, name: string, size: number, stride: number, off: number): void => {
      const l = gl.getAttribLocation(p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, off);
    };
    gl.clearColor(0.03, 0.05, 0.1, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);
    uni(this.progs['bg'] as WebGLProgram); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs['quad'] as WebGLBuffer); attr(this.progs['bg'] as WebGLProgram, 'aPos', 2, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.BLEND);
    uni(this.progs['line'] as WebGLProgram); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs['edges'] as WebGLBuffer); attr(this.progs['line'] as WebGLProgram, 'aPos', 2, 0, 0); gl.drawArrays(gl.LINES, 0, EDGES * 2);
    const pt = this.progs['pt'] as WebGLProgram; uni(pt); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs['pts'] as WebGLBuffer);
    attr(pt, 'aPos', 2, 20, 0); attr(pt, 'aCol', 3, 20, 8); gl.uniform1f(gl.getUniformLocation(pt, 'uPt'), 12 * this.dpr); gl.drawArrays(gl.POINTS, 0, MARKERS);
    const fg = this.progs['fog'] as WebGLProgram; uni(fg); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufs['fogquad'] as WebGLBuffer); attr(fg, 'aPos', 2, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, this.fogTex); gl.uniform1i(gl.getUniformLocation(fg, 'uFog'), 0); gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  setOpacity(o: number): void { this.canvas.style.opacity = String(o); }
  stop(): void { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); this.canvas.remove(); }
}
