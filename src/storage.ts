// Progress and settings, kept on this device only.
import type { DiffId } from './sim';

export interface Save {
  diff: DiffId;
  muted: boolean;
  flip: boolean;
  stars: Record<DiffId, Record<number, number>>;
  best: Record<DiffId, number>;
  /** Furthest distance reached on each level, in metres, whether or not it was finished. */
  far: Record<DiffId, Record<number, number>>;
}

const KEY = 'sunny-side-up-v1';

const fresh = (): Save => ({
  diff: 'soft',
  muted: false,
  flip: false,
  stars: { soft: {}, medium: {}, hard: {} },
  best: { soft: 0, medium: 0, hard: 0 },
  far: { soft: {}, medium: {}, hard: {} },
});

export function load(): Save {
  const base = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const s = JSON.parse(raw) as Partial<Save>;
    return {
      ...base,
      ...s,
      stars: { ...base.stars, ...s.stars },
      best: { ...base.best, ...s.best },
      far: { ...base.far, ...s.far },
    };
  } catch {
    return base;
  }
}

export function store(s: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private browsing: play on without saving */
  }
}

/** The highest level you may start: one past the last one finished. */
export function unlocked(s: Save, diff: DiffId): number {
  const done = Object.keys(s.stars[diff]).map(Number);
  return done.length ? Math.max(...done) + 1 : 1;
}
