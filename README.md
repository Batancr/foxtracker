# foxtracker

Counts your Clash Royale opponent's elixir from what you tap. The simple version: you tap how much they spent (1–9), and it works out what they have left. No card names, no screen reading.
For card-by-card cycle tracking, see the separate Elixir Counter.

## Use it
1. Tap **Start** (or Space) when the match clock starts.
2. Each time they play, tap the cost (or press 1–9 on a keyboard; 0 is 10). **Voice**: say the number ("four"), or "undo".
3. **Sync to clock**: type what the game clock shows (e.g. `2:41`) to correct for tapping Start late. ±0.5s nudges.
4. **−1 / +1** fix the count by hand (Elixir Collector, Elixir Golem pickups).
5. **Undo** (U or Backspace) steps back one action, including a removed log entry or an ended match. Tap a log entry to remove it.

A red warning means they spent more than they could have had: a missed play, a wrong number, or a late Start.
The match is saved as you go (a reload picks it up) and the screen stays on until the match ends.

**Settings**: 1v1 / 2v2 (2v2 elixir is ~30% slower) and the starting elixir. The game starts at 5; the default 5.6 allows for tapping Start about 1.7 s late. If you use Sync to clock, set it to 5.

## Elixir rules used
1 elixir per 2.8 s; 2x from 2:00 elapsed (last minute of regular time and first minute of overtime); 3x in the last minute of overtime; cap 10; overtime 2 minutes. Checked against the Clash Royale wiki on 28 Nov 2026. All in `src/core/elixir.ts`.

## Develop
```
npm ci
npm run dev          # local server with hot reload
npm test             # maths + match state (Vitest)
npm run lint
npm run build        # type-check, then build the site into docs/
```
Browser tests (Playwright): `npm run build && python3 -m http.server 8141 -d docs &` then `BASE=http://localhost:8141/ npx playwright test tests/browser`.

`docs/` is the built site and is committed, so GitHub Pages can serve `main` / `docs` with no build step on GitHub. **Run `npm run build` and commit `docs/` before pushing**, or the site will not change.

## Layout
- `src/core/elixir.ts`: elixir maths, clock, voice parsing (pure functions)
- `src/core/match.ts`: match state reducer (spend, adjust, remove, sync, undo) and loading a saved match
- `src/App.tsx`: the page; `useVoice.ts`, `useWakeLock.ts`: browser speech and keep-screen-on
- `public/`: icon, manifest, offline service worker
