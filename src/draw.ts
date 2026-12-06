// Everything on screen is a sticker: a white border with a soft shadow, then an inked shape on top.
import { SHAPES, Sim, toastPop, type Item } from './sim';

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];

const INK = '#221c2b';
const EGG = '#fbe8cc';
const PINK = '#ff5d8f';
const YOLK = '#ffab1a';
const BLUE = '#7cc4ff';

const PALETTES = [
  { sky: '#cfe8ff', ground: '#62d394', dot: 'rgba(255,255,255,.45)' },
  { sky: '#ffe3ec', ground: '#ffb347', dot: 'rgba(255,255,255,.5)' },
  { sky: '#e4dcff', ground: '#5ec8d8', dot: 'rgba(255,255,255,.45)' },
  { sky: '#fff1c9', ground: '#f08a7b', dot: 'rgba(255,255,255,.45)' },
];

interface ShapeOpts { fill?: string; lw?: number; closed?: boolean; smooth?: boolean; noLine?: boolean; ink?: string }

class Pen {
  pass: 0 | 1 = 1;
  constructor(private c: Ctx) {}

  shape(pts: Pt[], o: ShapeOpts = {}) {
    const c = this.c;
    c.beginPath();
    if (o.smooth) {
      const L = pts.length;
      const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const m = mid(pts[L - 1], pts[0]);
      c.moveTo(m[0], m[1]);
      for (let i = 0; i < L; i++) {
        const m2 = mid(pts[i], pts[(i + 1) % L]);
        c.quadraticCurveTo(pts[i][0], pts[i][1], m2[0], m2[1]);
      }
      c.closePath();
    } else {
      pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
      if (o.closed) c.closePath();
    }
    const closed = o.closed || o.smooth;
    const lw = o.lw ?? 5;
    if (this.pass === 0) {
      c.strokeStyle = '#fff';
      c.lineWidth = lw + 12;
      c.stroke();
      if (closed) { c.fillStyle = '#fff'; c.fill(); }
      return;
    }
    if (o.fill && closed) { c.fillStyle = o.fill; c.fill(); }
    if (!o.noLine) { c.strokeStyle = o.ink ?? INK; c.lineWidth = lw; c.stroke(); }
  }

  circle(x: number, y: number, r: number, o: ShapeOpts = {}) {
    const pts: Pt[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push([x + Math.cos(a) * r * 1.03, y + Math.sin(a) * r * 1.03]);
    }
    this.shape(pts, { ...o, smooth: true });
  }
}

function eggPts(): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const sn = Math.sin(a);
    pts.push([Math.cos(a) * 37 * (1 + 0.17 * sn), -146 + sn * 47]);
  }
  return pts;
}
const EGG_PTS = eggPts();

export class Renderer {
  private pen: Pen;
  private shadow = 4;
  scale = 1;
  groundY = 0;
  eggX = 0;

  constructor(private c: Ctx) {
    this.pen = new Pen(c);
  }

  /** Draw something twice: white border with shadow, then the inked art. */
  private sticker(draw: () => void) {
    const c = this.c;
    c.save();
    c.shadowColor = 'rgba(30,25,50,.25)';
    c.shadowBlur = this.shadow;
    c.shadowOffsetY = this.shadow * 0.7;
    this.pen.pass = 0;
    draw();
    c.restore();
    this.pen.pass = 1;
    draw();
  }

  /** reserveTop: screen pixels at the top covered by a menu. The scene shrinks to stay visible below it. */
  render(sim: Sim, W: number, H: number, dpr: number, reserveTop = 0) {
    const c = this.c;
    let s = Math.min(W / 300, H / 400);
    let gy = H - Math.max(64 * s, H * 0.22);
    if (reserveTop > 0) {
      gy = H - Math.max(56 * s, H * 0.12);
      s = Math.max(0.45, Math.min(s, (gy - reserveTop) / 165));
    }
    this.scale = s;
    this.groundY = gy;
    const ex = (this.eggX = Math.max(74 * s, W * 0.26));
    this.shadow = 4 * dpr * s;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    const pal = PALETTES[Math.floor((sim.level - 1) / 3) % PALETTES.length];
    const camShake = sim.shake && !sim.down ? Math.sin(sim.t * 60) * 2.5 * sim.shake * s : 0;

    // Wall, clouds, counter.
    c.fillStyle = pal.sky;
    c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,.9)';
    const span = W + 240 * s;
    for (let i = 0; i < 5; i++) {
      const x = ((((i * 190 + 40) * s - sim.x * s * 0.25) % span) + span) % span - 120 * s;
      const y = gy - (150 + ((i * 67) % 130)) * s;
      c.beginPath();
      c.arc(x, y, 16 * s, 0, 7);
      c.arc(x + 20 * s, y - 7 * s, 20 * s, 0, 7);
      c.arc(x + 44 * s, y, 15 * s, 0, 7);
      c.fill();
    }
    c.fillStyle = pal.ground;
    c.fillRect(0, gy, W, H - gy);
    c.fillStyle = pal.dot;
    const step = 34 * s;
    const off = (((sim.x * s) % step) + step) % step;
    for (let row = 0; gy + (22 + row * 34) * s < H; row++) {
      for (let x = -off + (row % 2 ? step / 2 : 0); x < W + step; x += step) {
        c.beginPath();
        c.arc(x, gy + (22 + row * 34) * s, 4 * s, 0, 7);
        c.fill();
      }
    }
    c.fillStyle = INK;
    c.fillRect(0, gy - 2 * s, W, 5 * s);

    // World space: origin at the egg's feet on the ground, y up is negative.
    c.save();
    c.translate(ex + camShake, gy);
    c.scale(s, s);
    const left = -ex / s - 120;
    const right = (W - ex) / s + 120;

    for (const it of sim.items) {
      const dx = it.x - sim.x;
      if (dx + SHAPES[it.kind].w < left || dx > right) continue;
      c.save();
      c.translate(dx, 0);
      this.item(it, sim);
      c.restore();
    }
    if (!sim.endless) {
      const dx = sim.length - sim.x;
      if (dx < right) { c.save(); c.translate(dx, 0); this.finish(sim); c.restore(); }
    }
    for (const t of sim.toasts) {
      const dx = t.x - sim.x;
      if (t.got || dx < left || dx > right) continue;
      c.save();
      c.translate(dx, -t.y + Math.sin(sim.t * 3 + t.x) * 4);
      c.rotate(Math.sin(sim.t * 2 + t.x) * 0.15);
      this.toast();
      c.restore();
    }
    this.egg(sim);
    c.restore();
  }

  private toast() {
    const p = this.pen;
    this.sticker(() => {
      p.shape([[-11, 12], [-11, -4], [-13, -9], [-7, -14], [0, -12], [7, -14], [13, -9], [11, -4], [11, 12]],
        { closed: true, fill: '#f6d08f', lw: 4, ink: '#a8672c' });
    });
  }

  private finish(sim: Sim) {
    const p = this.pen;
    const c = this.c;
    this.sticker(() => {
      p.shape([[40, 0], [40, -190]], { lw: 6 });
      const wave = Math.sin(sim.t * 5) * 5;
      p.shape([[42, -188], [92, -172 + wave], [42, -152]], { closed: true, fill: PINK });
      // An egg cup to finish beside.
      p.shape([[92, 0], [128, 0], [116, -8], [116, -22], [136, -34], [140, -56], [80, -56], [84, -34], [104, -22], [104, -8]],
        { closed: true, fill: BLUE });
    });
    void c;
  }

  private item(it: Item, sim: Sim) {
    const p = this.pen;
    const c = this.c;
    const sh = SHAPES[it.kind];
    if (it.tip) {
      c.translate(sh.hw + 6, 0);
      c.rotate((it.tip * Math.PI) / 2);
      c.translate(-sh.hw - 6, 0);
    }
    switch (it.kind) {
      case 'shaker':
        this.sticker(() => {
          p.shape([[-9, 0], [-11, -32], [-6, -43], [6, -43], [11, -32], [9, 0]], { closed: true, fill: '#ffd23f' });
          if (p.pass) {
            p.shape([[-10, -32], [10, -32]], { lw: 4 });
            c.fillStyle = INK;
            for (const x of [-3, 0, 3]) { c.beginPath(); c.arc(x, -38, 1.1, 0, 7); c.fill(); }
          }
        });
        break;
      case 'toaster': {
        const pop = it.hit ? 0 : toastPop(sim.t, it.seed) * 14;
        this.sticker(() => {
          p.shape([[-17, -38], [-17, -48 - pop], [-14, -52 - pop], [-8, -52 - pop], [-5, -48 - pop], [-5, -38]],
            { closed: true, fill: '#f6d08f', lw: 4, ink: '#a8672c' });
          p.shape([[-30, 0], [-30, -34], [-24, -42], [24, -42], [30, -34], [30, 0]], { closed: true, fill: '#ffb02e' });
          if (p.pass) {
            p.shape([[4, -34], [18, -34]], { lw: 4 });
            p.shape([[30, -22], [37, -22]], { lw: 5 });
          }
        });
        break;
      }
      case 'pin': {
        const roll = -it.x / 12;
        this.sticker(() => {
          p.circle(0, -13, 13, { fill: '#e9a45c' });
          if (p.pass) {
            p.circle(0, -13, 4.5, { fill: '#b9743a', lw: 3 });
            p.shape([[Math.cos(roll) * 7, -13 + Math.sin(roll) * 7], [Math.cos(roll) * 11, -13 + Math.sin(roll) * 11]], { lw: 3 });
          }
        });
        break;
      }
      case 'mixer': {
        const j = it.hit ? 0 : Math.sin(sim.t * 40) * 1.5 * sim.shake;
        c.translate(j, 0);
        this.sticker(() => {
          p.shape([[-24, 0], [-24, -10], [-12, -10], [-12, -50], [-24, -50], [-24, -72], [14, -72], [22, -62], [22, -50], [0, -50], [0, -10], [26, -10], [26, 0]],
            { closed: true, fill: '#ff7a59' });
          p.shape([[2, -12], [5, -32], [27, -32], [30, -12]], { closed: true, fill: '#e8eef5' });
          if (p.pass) p.shape([[14, -50], [14, -36]], { lw: 4 });
        });
        break;
      }
      case 'butter':
        this.sticker(() => {
          const pts: Pt[] = [];
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            pts.push([45 + Math.cos(a) * 44 * (1 + 0.08 * Math.sin(a * 3 + it.seed * 9)), 3 + Math.sin(a) * 6]);
          }
          p.shape(pts, { smooth: true, fill: '#ffe66d', lw: 4 });
          if (p.pass) p.shape([[20, 1], [38, 1]], { lw: 3, ink: '#fff8c9' });
        });
        break;
      case 'seesaw': {
        const pos = (sim.x - it.x) / sh.w;
        const k = Math.max(0, Math.min(1, pos));
        const ang = -0.13 + 0.26 * k * k * (3 - 2 * k);
        this.sticker(() => {
          p.shape([[52, 0], [60, -11], [68, 0]], { closed: true, fill: '#c9d3df', lw: 4 });
          c.save();
          c.translate(60, -12);
          c.rotate(ang);
          p.shape([[-60, -3], [14, -3], [14, 3], [-60, 3]], { closed: true, fill: BLUE, lw: 4 });
          p.shape([[14, -7], [60, -9], [60, 9], [14, 7]], { closed: true, fill: '#e8eef5', lw: 4 });
          c.restore();
        });
        break;
      }
      case 'kettle': {
        // The kettle sits on a shelf at the far end and blows steam back along the counter.
        c.save();
        c.translate(sh.w, -196);
        this.sticker(() => {
          p.shape([[-34, 0], [34, 0], [34, 7], [-34, 7]], { closed: true, fill: '#c9a27a', lw: 4 });
          p.shape([[-19, 0], [-23, -24], [-14, -36], [14, -36], [23, -24], [19, 0]], { closed: true, fill: BLUE });
          p.shape([[-22, -20], [-38, -8], [-34, -3], [-21, -10]], { closed: true, fill: BLUE, lw: 4 });
          if (p.pass) {
            p.circle(0, -40, 4, { fill: INK, lw: 2 });
            p.shape([[14, -34], [30, -26], [26, -8]], { lw: 5 });
          }
        });
        c.restore();
        c.fillStyle = 'rgba(255,255,255,.8)';
        for (let i = 0; i < 7; i++) {
          const f = (sim.t * 0.9 + i / 7 + it.seed) % 1;
          const x = sh.w - 36 - f * (sh.w + 10);
          const y = -200 + f * 150 + Math.sin(f * 9 + i) * 8;
          c.globalAlpha = Math.sin(f * Math.PI) * 0.85;
          c.beginPath();
          c.arc(x, y, 9 + f * 14, 0, 7);
          c.fill();
        }
        c.globalAlpha = 1;
        break;
      }
    }
  }

  private egg(sim: Sim) {
    const p = this.pen;
    const c = this.c;
    const S = 0.5;
    const dir = Math.sign(sim.th) || 1;

    if (sim.splat) {
      // Shell halves, a puddle of white and the yolk, where the egg landed.
      const bx = dir * 73;
      const grow = Math.min(1, (sim.downT - 0) * 4 + 0.4);
      c.save();
      c.translate(bx, 0);
      this.sticker(() => {
        const pts: Pt[] = [];
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          const r = 1 + 0.18 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5);
          pts.push([Math.cos(a) * 34 * r * grow, 2 + Math.sin(a) * 7 * r]);
        }
        p.shape(pts, { smooth: true, fill: '#ffffff', lw: 4 });
        p.circle(dir * 4, -2, 9 * grow, { fill: YOLK, lw: 3 });
        p.shape([[-30, -2], [-34, -16], [-28, -11], [-24, -18], [-19, -11], [-14, -17], [-12, -2]], { closed: true, fill: EGG, lw: 4 });
        p.shape([[18, -1], [16, -13], [22, -8], [26, -15], [31, -8], [36, -12], [36, -1]], { closed: true, fill: EGG, lw: 4 });
      });
      c.restore();
    }

    c.save();
    c.scale(S, S);
    const passes = () => {
      c.save();
      c.translate(0, -sim.y / S);
      c.rotate(sim.th);
      const air = sim.y > 0 && !sim.down;
      const walk = sim.down || sim.done ? 0 : 1;
      for (const side of [0, 1]) {
        const a = sim.ph + side * Math.PI;
        const fx = (side ? 11 : -17) + (air ? (side ? 12 : -4) : Math.sin(a) * 15 * walk);
        const fy = air ? -(10 + side * 8) : -Math.max(0, Math.cos(a)) * 9 * walk;
        const hx = side ? 15 : -15;
        p.shape([[hx, -112], [fx, fy - 8]], { lw: 7 });
        p.shape([[fx, fy], [fx, fy - 15], [fx + 19, fy - 14], [fx + 29, fy]], { closed: true, fill: PINK });
      }
      if (!sim.splat) {
        p.shape(EGG_PTS, { smooth: true, fill: EGG });
        if (p.pass) {
          c.fillStyle = 'rgba(255,255,255,.75)';
          c.beginPath();
          c.ellipse(-14, -166, 5, 10, 0.45, 0, 7);
          c.fill();
        }
      }
      // The hat. Once the egg has splatted it rolls off on its own.
      c.save();
      if (sim.splat) {
        const roll = Math.min(1, sim.downT * 1.6);
        c.translate(0, -200 - roll * 70);
        c.rotate(dir * roll * 0.9);
      } else {
        c.translate(-1, -186);
        c.rotate(sim.hat);
      }
      p.shape([[-42, 3], [38, -3], [38, -11], [-42, -5]], { closed: true, fill: INK });
      p.shape([[-27, 0], [23, -5], [30, -118], [-17, -114]], { closed: true, fill: INK });
      p.shape([[-23, -46], [25.8, -50], [27, -70], [-21.2, -66]], { closed: true, fill: PINK, lw: 3 });
      c.restore();
      c.restore();
    };
    this.sticker(passes);
    c.restore();
  }
}
