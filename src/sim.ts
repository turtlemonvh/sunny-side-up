// Game rules. No drawing and no browser APIs in here, so it can be tested on its own.

export type DiffId = 'soft' | 'medium' | 'hard';
export type Kind = 'shaker' | 'toaster' | 'pin' | 'mixer' | 'kettle' | 'butter' | 'seesaw';
export type GameEvent = 'hop' | 'land' | 'trip' | 'toast' | 'fall' | 'splat' | 'win';

export interface Diff {
  id: DiffId;
  name: string;
  speed: number; // walking speed, world units per second
  gust: number; // strength of random wobble
  fall: number; // lean angle (radians) where the egg goes over
  assist: number; // self-righting spring
  assistD: number; // self-righting damping
  control: number; // how hard a full tilt pushes
  airControl: number; // share of control kept in the air
  trip: number; // forward shove from clipping an obstacle
  land: number; // wobble added on landing
  gap: [number, number]; // seconds of walking between obstacles
  pairs: number; // chance of two jump obstacles back to back
  tiltRange: number; // degrees of phone tilt that count as full tilt
  hitbox: number; // share of an obstacle's width that can trip you
  popCounts: boolean; // does popped-up toast make the toaster taller?
}

const deg = Math.PI / 180;

export const DIFFS: Record<DiffId, Diff> = {
  soft: {
    id: 'soft', name: 'Soft-boiled', speed: 105, gust: 0.35, fall: 75 * deg,
    assist: 9, assistD: 1.5, control: 5, airControl: 0.6, trip: 0.9, land: 0.15,
    gap: [2.6, 3.6], pairs: 0, tiltRange: 30, hitbox: 0.5, popCounts: false,
  },
  medium: {
    id: 'medium', name: 'Medium', speed: 135, gust: 0.8, fall: 65 * deg,
    assist: 3.5, assistD: 0.4, control: 8, airControl: 0.25, trip: 1.6, land: 0.35,
    gap: [1.9, 2.8], pairs: 0, tiltRange: 26, hitbox: 0.8, popCounts: true,
  },
  hard: {
    id: 'hard', name: 'Hard-boiled', speed: 160, gust: 1.3, fall: 55 * deg,
    assist: 0, assistD: 0, control: 9.5, airControl: 0, trip: 2.2, land: 0.5,
    gap: [1.5, 2.2], pairs: 0.25, tiltRange: 24, hitbox: 1, popCounts: true,
  },
};

/** The level each obstacle first shows up on. */
const UNLOCK: Record<DiffId, Partial<Record<Kind, number>>> = {
  soft: { shaker: 1, toaster: 1, pin: 2 },
  medium: { shaker: 1, toaster: 1, pin: 2, kettle: 2, butter: 3, seesaw: 4, mixer: 5 },
  hard: { shaker: 1, toaster: 1, pin: 1, kettle: 1, butter: 2, seesaw: 2, mixer: 3 },
};

interface Shape { hw: number; h: number; w: number; solid: boolean }
export const SHAPES: Record<Kind, Shape> = {
  shaker: { hw: 8, h: 44, w: 0, solid: true },
  toaster: { hw: 18, h: 44, w: 0, solid: true },
  pin: { hw: 10, h: 24, w: 0, solid: true },
  mixer: { hw: 14, h: 70, w: 0, solid: true },
  kettle: { hw: 0, h: 0, w: 140, solid: false },
  butter: { hw: 0, h: 0, w: 90, solid: false },
  seesaw: { hw: 0, h: 0, w: 120, solid: false },
};

export interface Item {
  kind: Kind;
  x: number; // centre for solid things, left edge for zones
  hit: boolean;
  tip: number; // 0..1 knocked-over animation
  seed: number;
}
export interface Toast { x: number; y: number; got: boolean }

export const JUMP_V = 560;
export const GRAVITY = 1150;
export const UNITS_PER_METRE = 25;
const FOOT_BACK = 5;
const FOOT_FRONT = 8;
const PIN_SPEED = 40;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function levelSeed(diff: DiffId, level: number): number {
  const base = { soft: 1009, medium: 2003, hard: 3001 }[diff];
  return base * 7919 + level * 104729;
}

function scaled(diff: Diff, level: number) {
  const f = Math.max(0, level - 1);
  return {
    speed: diff.speed * (1 + Math.min(0.5, 0.035 * f)),
    gust: diff.gust * (1 + Math.min(0.6, 0.05 * f)),
    gap: Math.max(0.7, 1 - 0.02 * f),
  };
}

export function levelLength(diff: Diff, level: number): number {
  return Math.round(scaled(diff, level).speed * (26 + 2 * Math.min(level, 12)));
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface SimOptions {
  diff: Diff;
  level?: number; // omit for an endless run
  seed?: number;
}

export class Sim {
  readonly diff: Diff;
  readonly endless: boolean;
  readonly length: number;
  private readonly baseLevel: number;
  private readonly rng: () => number;
  private readonly phases: number[];
  private genX = 520;
  private lastKind: Kind | null = null;

  th = 0; // lean, radians, positive = forward
  om = 0;
  hat = 0; // extra hat tilt, lags behind the body
  y = 0; // height of feet above the ground
  vy = 0;
  air = false;
  x = 0; // distance walked
  t = 0;
  ph = 0; // walk cycle
  down = false;
  downT = 0;
  splat = false;
  done = false;
  doneT = 0;
  trips = 0;
  got = 0;
  toastTotal = 0;
  shake = 0; // 0..1, for the camera
  grip = 1;
  items: Item[] = [];
  toasts: Toast[] = [];
  events: GameEvent[] = [];

  constructor(o: SimOptions) {
    this.diff = o.diff;
    this.endless = o.level === undefined;
    this.baseLevel = o.level ?? 1;
    const seed = o.seed ?? levelSeed(o.diff.id, this.baseLevel);
    this.rng = mulberry32(seed);
    this.phases = [this.rng() * 7, this.rng() * 7, this.rng() * 7];
    this.length = this.endless ? Infinity : levelLength(o.diff, this.baseLevel);
    if (!this.endless) {
      this.fill(this.length);
      this.toastTotal = this.toasts.length;
    }
  }

  /** Current level. In an endless run it climbs as you go. */
  levelAt(x: number): number {
    if (!this.endless) return this.baseLevel;
    return 1 + Math.floor(x / (this.diff.speed * 18));
  }
  get level(): number { return this.levelAt(this.x); }
  get speed(): number { return scaled(this.diff, this.level).speed; }
  get metres(): number { return Math.floor(this.x / UNITS_PER_METRE); }

  private fill(until: number) {
    const limit = this.length - 240;
    while (this.genX < until && this.genX < limit) {
      const lvl = this.levelAt(this.genX);
      const sc = scaled(this.diff, lvl);
      const unlock = UNLOCK[this.diff.id];
      let kinds = (Object.keys(unlock) as Kind[]).filter((k) => unlock[k]! <= lvl);
      // Never two balance zones of the same kind in a row.
      if (this.lastKind && !SHAPES[this.lastKind].solid) kinds = kinds.filter((k) => k !== this.lastKind);
      const kind = kinds[Math.floor(this.rng() * kinds.length)];
      this.lastKind = kind;
      const sh = SHAPES[kind];
      // A rolling pin closes the distance itself, so give it extra room.
      if (kind === 'pin') this.genX += sc.speed * 0.4;
      this.items.push({ kind, x: this.genX, hit: false, tip: 0, seed: this.rng() });
      let end = this.genX + sh.w;
      if (sh.solid) {
        if (this.rng() < 0.5) this.toasts.push({ x: this.genX, y: sh.h > 60 ? 205 : 185, got: false });
        if (this.rng() < this.diff.pairs && end + sc.speed * 1.12 < limit) {
          end += sc.speed * 1.12;
          this.items.push({ kind: this.rng() < 0.5 ? 'shaker' : 'toaster', x: end, hit: false, tip: 0, seed: this.rng() });
        }
      }
      const [g0, g1] = this.diff.gap;
      const gap = Math.max(1.45, (g0 + this.rng() * (g1 - g0)) * sc.gap) * sc.speed;
      if (gap > 260 && this.rng() < 0.35 && end + gap / 2 < limit) {
        this.toasts.push({ x: end + gap / 2, y: 200, got: false });
      }
      this.genX = end + gap;
    }
  }

  private gustAt(t: number): number {
    const p = this.phases;
    return 1.3 * Math.sin(1.3 * t + p[0]) + 0.9 * Math.sin(2.9 * t + p[1]) + 0.5 * Math.sin(5.3 * t + p[2]);
  }

  /** Advance the game. tilt is -1..1 (positive leans forward), jump is true on the frame a hop is asked for. */
  step(dt: number, tilt: number, jump: boolean) {
    this.t += dt;
    if (this.done) {
      this.doneT += dt;
      this.th += (0 - this.th) * Math.min(1, dt * 6);
      this.hat += (0 - this.hat) * Math.min(1, dt * 6);
      this.y = Math.max(0, this.y + this.vy * dt);
      this.vy -= GRAVITY * dt;
      return;
    }
    if (this.down) {
      this.downT += dt;
      if (!this.splat) {
        this.om += 16 * Math.sin(this.th) * dt;
        this.th += this.om * dt;
        this.y = Math.max(0, this.y - 300 * dt);
        if (Math.abs(this.th) >= Math.PI / 2) {
          this.th = Math.sign(this.th) * Math.PI / 2;
          this.y = 0;
          this.splat = true;
          this.events.push('splat');
        }
      }
      for (const it of this.items) if (it.hit) it.tip = Math.min(1, it.tip + dt * 5);
      return;
    }

    const lvl = this.level;
    const sc = scaled(this.diff, lvl);
    this.x += sc.speed * dt;
    this.ph += (sc.speed / 17) * dt;
    if (this.endless) this.fill(this.x + 1500);

    let extra = 0;
    let grip = 1;
    let shake = 0;
    const front = this.x + FOOT_FRONT;
    const back = this.x - FOOT_BACK;
    for (const it of this.items) {
      const sh = SHAPES[it.kind];
      if (it.hit) it.tip = Math.min(1, it.tip + dt * 5);
      if (sh.solid) {
        if (it.kind === 'pin' && !it.hit && it.x - this.x < 520) it.x -= PIN_SPEED * dt;
        if (it.kind === 'mixer' && !it.hit) {
          const d = it.x - this.x;
          if (d > -20 && d < 220) { shake = 1 - d / 220; extra += 2.2 * shake * Math.sin(this.t * 11); }
        }
        const top = it.kind === 'toaster' && this.diff.popCounts ? sh.h + 14 * toastPop(this.t, it.seed) : sh.h;
        const hw = sh.hw * this.diff.hitbox;
        if (!it.hit && front > it.x - hw && back < it.x + hw && this.y < top) {
          it.hit = true;
          this.om += this.diff.trip;
          this.trips++;
          this.events.push('trip');
        }
      } else if (this.x > it.x && this.x < it.x + sh.w && !this.air) {
        const pos = (this.x - it.x) / sh.w;
        if (it.kind === 'kettle') extra -= 2.6 * (0.55 + 0.45 * Math.sin(this.t * 5));
        else if (it.kind === 'butter') { grip = 0.3; extra += 1.2 * Math.sin(this.t * 7); }
        else if (it.kind === 'seesaw') extra += (pos < 0.5 ? -1 : 1) * 2.4;
      }
    }
    this.shake = shake;
    this.grip = grip;

    const torque = 6 * Math.sin(this.th)
      + this.diff.control * clamp(tilt, -1, 1) * grip
      + sc.gust * this.gustAt(this.t)
      + extra
      - grip * (this.diff.assist * this.th + this.diff.assistD * this.om);
    this.om += torque * dt * (this.air ? this.diff.airControl : 1);
    this.om *= 1 - 0.9 * dt;
    this.th += this.om * dt;

    if (jump && !this.air) {
      this.air = true;
      this.vy = JUMP_V;
      this.events.push('hop');
    }
    if (this.air) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.air = false;
        this.vy = 0;
        this.om += (this.th >= 0 ? 1 : -1) * this.diff.land;
        this.events.push('land');
      }
    }
    this.hat += (-this.om * 0.14 - this.th * 0.15 - this.hat) * Math.min(1, dt * 8);

    for (const t of this.toasts) {
      if (!t.got && Math.abs(t.x - this.x) < 24 && t.y > this.y + 40 && t.y < this.y + 165) {
        t.got = true;
        this.got++;
        this.events.push('toast');
      }
    }

    if (Math.abs(this.th) > this.diff.fall) {
      this.down = true;
      this.events.push('fall');
    } else if (this.x >= this.length) {
      this.done = true;
      this.vy = 380;
      this.events.push('win');
    }
  }

  /** Stars for a finished level: finished, no trips, all the toast. */
  stars(): number {
    if (!this.done) return 0;
    return 1 + (this.trips === 0 ? 1 : 0) + (this.got === this.toastTotal ? 1 : 0);
  }
}

/** 0..1, how far the toast is sticking out of a toaster right now. */
export function toastPop(t: number, seed: number): number {
  const c = (t * 0.7 + seed * 10) % 2.4;
  return c < 0.5 ? Math.sin((c / 0.5) * Math.PI) : 0;
}

/** A simple computer player, used for the title screen and for tests. */
export function botInput(sim: Sim, balance: boolean): { tilt: number; jump: boolean } {
  let jump = false;
  for (const it of sim.items) {
    const sh = SHAPES[it.kind];
    if (!sh.solid || it.hit) continue;
    const closing = sim.speed + (it.kind === 'pin' ? PIN_SPEED : 0);
    const gap = it.x - sh.hw - (sim.x + FOOT_FRONT);
    // Leave the ground early enough to be above it on arrival.
    const rise = (JUMP_V - Math.sqrt(JUMP_V * JUMP_V - 2 * GRAVITY * (sh.h + 16))) / GRAVITY;
    if (gap > 0 && gap < closing * (rise + 0.05)) jump = true;
  }
  const tilt = balance ? clamp(-(1.6 * sim.th + 0.5 * sim.om), -1, 1) : 0;
  return { tilt, jump };
}
