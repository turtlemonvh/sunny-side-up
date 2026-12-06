// Tilt, touch, mouse and keyboard, all folded into one lean value (-1..1) and a hop flag.

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

type OrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

export class Input {
  /** Degrees of phone tilt that count as full lean. */
  range = 28;
  flip = false;
  hasTilt = false;
  onPause: (() => void) | null = null;

  private raw = 0;
  private neutral: number | null = null;
  private listening = false;
  private keys = new Set<string>();
  private drag = 0;
  private mouse = 0;
  private jumpQueued = false;
  private press: { x: number; y: number; t: number; jumped: boolean; id: number } | null = null;

  attach(el: HTMLElement) {
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') { this.jumpQueued = true; return; }
      this.press = { x: e.clientX, y: e.clientY, t: performance.now(), jumped: false, id: e.pointerId };
      try { el.setPointerCapture(e.pointerId); } catch { /* not supported */ }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        const r = el.getBoundingClientRect();
        this.mouse = clamp((e.clientX - (r.left + r.width / 2)) / (r.width * 0.3), -1, 1);
        return;
      }
      const p = this.press;
      if (!p || p.id !== e.pointerId) return;
      if (!p.jumped && p.y - e.clientY > 28) { p.jumped = true; this.jumpQueued = true; }
      // Without a tilt sensor, dragging sideways leans the egg.
      if (!this.hasTilt) this.drag = clamp((e.clientX - p.x) / 70, -1, 1);
    });
    const up = (e: PointerEvent) => {
      const p = this.press;
      if (!p || p.id !== e.pointerId) return;
      const moved = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      // A quick tap also hops, which is easier for small hands than a swipe.
      if (!p.jumped && moved < 12 && performance.now() - p.t < 300) this.jumpQueued = true;
      this.press = null;
      this.drag = 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.mouse = 0; });

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') { this.jumpQueued = true; e.preventDefault(); }
      else if (e.key === 'Escape' || e.key === 'p') this.onPause?.();
      else this.keys.add(e.key);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key));
    addEventListener('blur', () => this.keys.clear());
  }

  /** Ask for the tilt sensor. Must be called from a tap, because iPhones show a permission prompt. */
  async enableTilt(): Promise<void> {
    if (this.listening || typeof DeviceOrientationEvent === 'undefined') return;
    const D = DeviceOrientationEvent as OrientationCtor;
    if (typeof D.requestPermission === 'function') {
      try {
        if ((await D.requestPermission()) !== 'granted') return;
      } catch {
        return;
      }
    }
    this.listening = true;
    addEventListener('deviceorientation', (e) => {
      if (e.gamma == null || e.beta == null) return;
      const angle = screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0;
      // Pick the axis that runs left-to-right across the screen as it is held now.
      let v: number;
      if (angle === 90) v = e.beta;
      else if (angle === 270 || angle === -90) v = -e.beta;
      else if (angle === 180) v = -e.gamma;
      else v = e.gamma;
      this.raw = v;
      this.hasTilt = true;
    });
    addEventListener('orientationchange', () => this.calibrate());
    screen.orientation?.addEventListener?.('change', () => this.calibrate());
  }

  /** Treat however the phone is held right now as level. */
  calibrate() { this.neutral = null; }

  reset() {
    this.calibrate();
    this.jumpQueued = false;
    this.drag = 0;
    this.mouse = 0;
    this.press = null;
  }

  tilt(): number {
    let v = 0;
    if (this.hasTilt) {
      if (this.neutral === null) this.neutral = this.raw;
      let d = this.raw - this.neutral;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      const t = clamp(d / this.range, -1, 1);
      v += (Math.abs(t) < 0.05 ? 0 : t) * (this.flip ? -1 : 1);
    } else {
      v += this.mouse;
    }
    v += this.drag;
    if (this.keys.has('ArrowRight') || this.keys.has('d')) v += 1;
    if (this.keys.has('ArrowLeft') || this.keys.has('a')) v -= 1;
    return clamp(v, -1, 1);
  }

  takeJump(): boolean {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }
}
