export interface Scene {
  name: string;
  /** Build the scene inside `host`. Resolves when it is ready to draw. */
  start(host: HTMLElement, w: number, h: number, dpr: number): Promise<void>;
  /** Draw one frame. tSec is time since the run began. */
  frame(tSec: number, dtMs: number): void;
  stop(): void;
  /** Extra info shown with the result, such as the GL renderer string. */
  info?(): string;
}

export function mkCanvas(host: HTMLElement, w: number, h: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  c.style.cssText = `position:absolute;inset:0;width:${w}px;height:${h}px`;
  host.appendChild(c);
  return c;
}
