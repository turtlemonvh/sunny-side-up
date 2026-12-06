# Sunny Side Up

A balance game about an egg in a top hat. It has no arms and very long legs, so it wobbles.
Tilt your phone to keep it upright and swipe up (or tap) to hop over things on the kitchen counter.

The character started as a child's drawing.

## Play

- **Tilt** the phone left and right to balance. However you hold it when a run starts counts as level.
- **Swipe up or tap** to hop.
- No tilt sensor: drag sideways, or use the arrow keys and space. Mouse: move to lean, click to hop.
- Three difficulties. Soft-boiled rights itself, so young players only need to hop.
- Numbered levels with up to three stars (finish, no trips, all the toast), plus an endless run.
- Works held upright or sideways. Installs to the home screen and works offline.

If tilting leans the egg the wrong way on your device, switch **Tilt: normal** to **flipped** on the menu.

## Develop

```
npm install
npm run dev      # local server
npm test         # game-rule tests
npm run build    # production build in dist/
npm run icons    # re-render PNG icons from public/icon.svg (needs Playwright)
```

Tilt sensors need HTTPS (or localhost), and iPhones ask for permission on the first run.

## Layout

- `src/sim.ts`: the rules: balance, jumping, obstacles, level generator, difficulty settings. No browser code.
- `src/draw.ts`: canvas drawing in the sticker style.
- `src/input.ts`: tilt, touch, mouse, keyboard.
- `src/audio.ts`: sound effects made in code.
- `src/main.ts`: screens, saving, main loop.

## Deploy

Pushing to `main` runs the tests, builds, and publishes to GitHub Pages
(`.github/workflows/deploy.yml`). In the repository settings, set **Pages → Source** to **GitHub Actions** once.
