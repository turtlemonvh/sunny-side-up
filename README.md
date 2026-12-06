# Sunny Side Up

<p align="center">
  <img src="docs/media/sunny-side-up.png" width="520" alt="An egg in a top hat, with long legs and pink shoes, hops over a salt shaker towards two slices of toast">
</p>

A local-storage-only, installable browser game about keeping an egg in a top hat on its feet. It
has no arms and very long legs, so it wobbles. Tilt your phone to balance it and swipe up to hop
over things on the kitchen counter.

The character started as a child's drawing.

**Play:** <https://turtlemonvh.github.io/sunny-side-up/>

## Install it

Sunny Side Up is a progressive web app (PWA). Open the link above on a phone or tablet and add it
to the home screen. It then opens full screen like any other app and works offline.

- **iPhone and iPad (Safari):** Share, then **Add to Home Screen**.
- **Android (Chrome):** the menu, then **Install app** or **Add to Home screen**.
- **Computer (Chrome or Edge):** the install icon in the address bar.

The installed game updates itself the next time it is opened with a connection.

## How to play

- **Tilt** the phone left and right to balance. However you hold it when a run starts counts as level.
- **Swipe up or tap** to hop.
- No tilt sensor: drag sideways, or use the arrow keys and space. With a mouse, move to lean and click to hop.
- iPhones ask for permission to use motion the first time you start a run.
- If tilting leans the egg the wrong way on your device, switch **Tilt: normal** to **flipped** on the menu.

The game works held upright or sideways.

## Levels and difficulty

- **Soft-boiled:** the egg rights itself, so young players only need to hop. Only things you jump over.
- **Medium:** you have to balance. Adds kettle steam, butter patches, a spatula see-saw and a stand mixer.
- **Hard-boiled:** no help at all, faster, and obstacles come in pairs.

Each difficulty has numbered levels that get faster as they go, with up to three stars: reach the
egg cup, no trips, and all the toast. A level you have not finished yet shows how far you have got
as a percentage. There is also an endless run for best distance.

Progress is saved in the browser on each device. Nothing is sent anywhere, and progress does not
move between devices.

## Development

```
npm install
npm run dev      # local server
npm test         # game-rule tests
npm run build    # production build in dist/
npm run icons    # re-render PNG icons from public/icon.svg (needs Playwright)
```

Tilt sensors need HTTPS or localhost.

- `src/sim.ts`: the rules: balance, jumping, obstacles, level generator, difficulty settings. No browser code, covered by `src/sim.test.ts`.
- `src/draw.ts`: canvas drawing in the sticker style.
- `src/input.ts`: tilt, touch, mouse and keyboard.
- `src/audio.ts`: sound effects made in code.
- `src/main.ts`: screens, saving and the main loop.

Pushing to `main` runs the tests, builds, and publishes to GitHub Pages
(`.github/workflows/deploy.yml`).

## Stack

TypeScript, Vite, the 2D canvas, Vitest. Installable as a PWA (vite-plugin-pwa); no backend, no
accounts. All art is drawn in code and all sounds are synthesised.
