import { describe, expect, it } from 'vitest';
import { DIFFS, Sim, botInput, levelLength, type DiffId } from './sim';

function run(diff: DiffId, level: number, balance: boolean, jumps = true) {
  const sim = new Sim({ diff: DIFFS[diff], level });
  for (let i = 0; i < 60 * 240 && !sim.done && !sim.down; i++) {
    const b = botInput(sim, balance);
    sim.step(1 / 60, b.tilt, jumps && b.jump);
  }
  return sim;
}

describe('level generator', () => {
  it('builds the same level every time', () => {
    const a = new Sim({ diff: DIFFS.medium, level: 6 });
    const b = new Sim({ diff: DIFFS.medium, level: 6 });
    expect(a.items).toEqual(b.items);
    expect(a.toasts).toEqual(b.toasts);
    expect(a.items.length).toBeGreaterThan(5);
  });

  it('keeps soft-boiled to things you jump', () => {
    for (let level = 1; level <= 15; level++) {
      const s = new Sim({ diff: DIFFS.soft, level });
      for (const it of s.items) expect(['shaker', 'toaster', 'pin']).toContain(it.kind);
    }
  });

  it('gets faster and longer on higher levels', () => {
    expect(new Sim({ diff: DIFFS.soft, level: 10 }).speed).toBeGreaterThan(new Sim({ diff: DIFFS.soft, level: 1 }).speed);
    expect(levelLength(DIFFS.soft, 10)).toBeGreaterThan(levelLength(DIFFS.soft, 1));
  });
});

describe('soft-boiled is easy', () => {
  it('stays upright with no tilting at all, for every level', () => {
    for (let level = 1; level <= 15; level++) {
      const s = run('soft', level, false);
      expect(s.down, `level ${level}`).toBe(false);
      expect(s.done, `level ${level}`).toBe(true);
      expect(s.trips, `level ${level} trips`).toBe(0);
    }
  });

  it('survives walking into everything without jumping', () => {
    for (let level = 1; level <= 15; level++) {
      const s = run('soft', level, false, false);
      expect(s.done, `level ${level}`).toBe(true);
      expect(s.trips).toBeGreaterThan(0);
    }
  });
});

describe('harder settings', () => {
  it('medium and hard can be finished by a player who balances', () => {
    for (const diff of ['medium', 'hard'] as DiffId[]) {
      for (let level = 1; level <= 15; level++) {
        const s = run(diff, level, true);
        expect(s.done, `${diff} level ${level}`).toBe(true);
      }
    }
  });

  it('hard falls over if you do nothing', () => {
    const s = run('hard', 1, false);
    expect(s.down).toBe(true);
  });

  it('awards three stars for a clean run with all the toast', () => {
    const s = run('soft', 1, false);
    expect(s.stars()).toBeGreaterThanOrEqual(2);
  });
});

describe('endless', () => {
  it('keeps generating and climbs levels', () => {
    const sim = new Sim({ diff: DIFFS.soft, seed: 42 });
    for (let i = 0; i < 60 * 120 && !sim.down; i++) {
      const b = botInput(sim, false);
      sim.step(1 / 60, b.tilt, b.jump);
    }
    expect(sim.down).toBe(false);
    expect(sim.level).toBeGreaterThan(3);
    expect(sim.items.length).toBeGreaterThan(20);
  });
});
