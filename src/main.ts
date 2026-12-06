import './style.css';
import { DIFFS, Sim, UNITS_PER_METRE, botInput, levelLength, type DiffId } from './sim';
import { Renderer } from './draw';
import { Input } from './input';
import { setMuted, sfx, unlockAudio } from './audio';
import { load, store, unlocked } from './storage';

type Screen = 'menu' | 'levels' | 'play' | 'paused' | 'over' | 'won';
const LEVELS_SHOWN = 15;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const renderer = new Renderer(canvas.getContext('2d')!);
const input = new Input();
const save = load();

let screenName: Screen = 'menu';
let sim = new Sim({ diff: DIFFS.soft, seed: Date.now() });
let attract = true; // the computer plays behind the menus
let level: number | undefined; // undefined = endless
let endTimer = 0; // counts up after a fall or a finish, before the result panel shows
let farBefore = 0; // furthest this level had been reached before this run, in metres
let flashUntil = 0;
let wakeLock: { release: () => Promise<void> } | null = null;

function show(name: Screen) {
  screenName = name;
  document.body.dataset.screen = name;
  const first = document.querySelector<HTMLElement>(`#${name} button.big, #${name} .grid button.next`);
  if (name !== 'play') first?.focus({ preventScroll: true });
}

async function keepAwake(on: boolean) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await (navigator as unknown as { wakeLock: { request: (t: string) => Promise<typeof wakeLock> } }).wakeLock.request('screen');
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;
  }
}

function startAttract() {
  attract = true;
  sim = new Sim({ diff: DIFFS.soft, seed: Date.now() });
}

function startRun(lv: number | undefined) {
  unlockAudio();
  void input.enableTilt(); // first call happens inside the tap, which iPhones require
  const diff = DIFFS[save.diff];
  level = lv;
  attract = false;
  endTimer = 0;
  input.range = diff.tiltRange;
  input.flip = save.flip;
  input.reset();
  sim = new Sim({ diff, level: lv, seed: lv === undefined ? Date.now() : undefined });
  $('hud-label').textContent = lv === undefined ? 'Endless' : `Level ${lv}`;
  $('hud-progress').classList.toggle('hidden', lv === undefined);
  farBefore = lv === undefined ? 0 : save.far[save.diff][lv] ?? 0;
  flashUntil = 0;
  const mark = $('hud-far');
  const farPct = (farBefore * UNITS_PER_METRE) / sim.length * 100;
  mark.style.display = farBefore > 0 && farPct < 99 ? 'block' : 'none';
  mark.style.left = `${farPct}%`;
  $('hud-flash').classList.remove('on');
  show('play');
  void keepAwake(true);
}

function toMenu() {
  void keepAwake(false);
  refreshMenu();
  startAttract();
  show('menu');
}

function pause() {
  if (screenName === 'play' && !sim.down && !sim.done) show('paused');
}

function refreshMenu() {
  $<HTMLInputElement>(`diff-${save.diff}`).checked = true;
  const best = save.best[save.diff];
  $('best').textContent = best ? `Best endless run on ${DIFFS[save.diff].name}: ${best} m` : '';
  $('btn-sound').textContent = `Sound: ${save.muted ? 'off' : 'on'}`;
  $('btn-sound').setAttribute('aria-pressed', String(!save.muted));
  $('btn-flip').textContent = `Tilt: ${save.flip ? 'flipped' : 'normal'}`;
  $('btn-flip').setAttribute('aria-pressed', String(save.flip));
  setMuted(save.muted);
}

function showLevels() {
  const grid = $('level-grid');
  const open = unlocked(save, save.diff);
  $('levels-title').textContent = DIFFS[save.diff].name;
  grid.textContent = '';
  for (let n = 1; n <= Math.max(LEVELS_SHOWN, open); n++) {
    const b = document.createElement('button');
    b.type = 'button';
    const stars = save.stars[save.diff][n] ?? 0;
    const small = document.createElement('small');
    const far = save.far[save.diff][n] ?? 0;
    if (n > open) small.textContent = 'locked';
    else if (!stars && far > 0) {
      // Tried but not finished yet: show how far they have got.
      const pct = Math.min(99, Math.floor((far * UNITS_PER_METRE) / levelLength(DIFFS[save.diff], n) * 100));
      small.textContent = `${pct}%`;
      small.className = 'far';
    } else small.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    b.append(String(n), small);
    b.disabled = n > open;
    if (n === open) b.className = 'next';
    b.setAttribute('aria-label', n > open ? `Level ${n}, locked` : !stars && far > 0 ? `Level ${n}, furthest so far ${far} metres` : `Level ${n}, ${stars} of 3 stars`);
    b.addEventListener('click', () => startRun(n));
    grid.append(b);
  }
  show('levels');
}

function showOver() {
  void keepAwake(false);
  const m = sim.metres;
  if (level === undefined) {
    const old = save.best[save.diff];
    if (m > old) { save.best[save.diff] = m; store(save); }
    $('over-text').textContent = m > old && old > 0 ? `You walked ${m} m. That is a new best!` : `You walked ${m} m. Best: ${Math.max(m, old)} m.`;
  } else {
    const total = Math.round(sim.length / UNITS_PER_METRE);
    const pct = Math.min(99, Math.floor((sim.x / sim.length) * 100));
    if (m > farBefore) {
      save.far[save.diff][level] = m;
      store(save);
      $('over-text').textContent = farBefore > 0
        ? `New furthest! ${m} m of ${total} m (${pct}%). Before: ${farBefore} m.`
        : `You got ${m} m of ${total} m (${pct}%).`;
    } else {
      $('over-text').textContent = `You got ${m} m of ${total} m (${pct}%). Your furthest: ${farBefore} m.`;
    }
  }
  show('over');
}

function showWon() {
  void keepAwake(false);
  const lv = level!;
  const stars = sim.stars();
  save.stars[save.diff][lv] = Math.max(stars, save.stars[save.diff][lv] ?? 0);
  save.far[save.diff][lv] = Math.max(sim.metres, save.far[save.diff][lv] ?? 0);
  store(save);
  $('won-title').textContent = `Level ${lv} done!`;
  const row = $('won-stars');
  row.textContent = '';
  for (let i = 0; i < 3; i++) {
    const s = document.createElement(i < stars ? 'b' : 'span');
    s.textContent = '★';
    row.append(s);
  }
  const checks = $('won-checks');
  checks.textContent = '';
  const lines: [boolean, string][] = [
    [true, 'Reached the egg cup'],
    [sim.trips === 0, sim.trips === 0 ? 'No trips' : `Tripped ${sim.trips} ${sim.trips === 1 ? 'time' : 'times'}`],
    [sim.got === sim.toastTotal, `Toast: ${sim.got} of ${sim.toastTotal}`],
  ];
  for (const [ok, text] of lines) {
    const li = document.createElement('li');
    if (ok) li.className = 'yes';
    li.textContent = text;
    checks.append(li);
  }
  show('won');
}

// ---------- buttons ----------
document.querySelectorAll<HTMLInputElement>('input[name="diff"]').forEach((r) =>
  r.addEventListener('change', () => { save.diff = r.value as DiffId; store(save); refreshMenu(); }));
$('btn-levels').addEventListener('click', () => { unlockAudio(); sfx.click(); showLevels(); });
$('btn-endless').addEventListener('click', () => startRun(undefined));
$('btn-back').addEventListener('click', () => show('menu'));
$('btn-sound').addEventListener('click', () => { save.muted = !save.muted; store(save); refreshMenu(); unlockAudio(); sfx.click(); });
$('btn-flip').addEventListener('click', () => { save.flip = !save.flip; store(save); refreshMenu(); });
$('pause').addEventListener('click', pause);
$('btn-resume').addEventListener('click', () => { input.reset(); show('play'); });
$('btn-restart').addEventListener('click', () => startRun(level));
$('btn-quit').addEventListener('click', toMenu);
$('btn-retry').addEventListener('click', () => startRun(level));
$('btn-over-menu').addEventListener('click', toMenu);
$('btn-next').addEventListener('click', () => startRun(level! + 1));
$('btn-again').addEventListener('click', () => startRun(level));
$('btn-won-menu').addEventListener('click', toMenu);

input.attach(canvas);
input.onPause = () => (screenName === 'paused' ? (input.reset(), show('play')) : pause());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------- main loop ----------
const hudBar = $('hud-bar');
const hudLean = $('hud-lean');
const hudMetres = $('hud-metres');
const hudToast = $('hud-toast');
const hudFlash = $('hud-flash');

function advance(dt: number) {
  if (screenName === 'paused') return;
  if (attract) {
    const b = botInput(sim, true);
    sim.step(dt, b.tilt, b.jump);
    sim.events.length = 0;
    if (sim.down && sim.downT > 2.5) startAttract();
    return;
  }
  const playing = screenName === 'play';
  sim.step(dt, playing ? input.tilt() : 0, playing && input.takeJump());
  for (const e of sim.events.splice(0)) sfx[e]();
  if (playing && (sim.splat || sim.done)) {
    endTimer += dt;
    if (endTimer > (sim.done ? 1.1 : 0.9)) (sim.done ? showWon : showOver)();
  }
}

let last = 0;
function frame(ts: number) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  advance(dt / 2);
  advance(dt / 2);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  // Behind the menus, keep the walking egg clear of the panel.
  let reserve = 0;
  if (attract && h > w) {
    const panel = document.getElementById(screenName);
    if (panel) reserve = panel.getBoundingClientRect().bottom + 14;
  }
  renderer.render(sim, w, h, dpr, reserve);

  if (!attract) {
    hudBar.style.width = `${Math.min(100, (sim.x / sim.length) * 100)}%`;
    hudMetres.textContent = `${sim.metres} m`;
    if (farBefore > 0 && !flashUntil && !sim.done && sim.metres > farBefore) {
      flashUntil = ts + 2200;
      hudFlash.textContent = 'New furthest!';
      hudFlash.classList.add('on');
      sfx.toast();
    } else if (flashUntil && ts > flashUntil) hudFlash.classList.remove('on');
    hudToast.textContent = sim.endless ? String(sim.got) : `${sim.got}/${sim.toastTotal}`;
    const lean = Math.max(-1, Math.min(1, sim.th / sim.diff.fall));
    hudLean.style.transform = `translateX(${lean * 50 * (hudLean.parentElement!.clientWidth / 100)}px)`;
  }
  requestAnimationFrame(frame);
}

refreshMenu();
show('menu');
requestAnimationFrame(frame);
