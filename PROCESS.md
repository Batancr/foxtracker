# foxtracker: work log

Read before changing. Newest first.

## 28 Nov 2026: rebuild (Claude Code)
The Gemini version (Nov 17) did not build (`tsc` error), failed lint (10 errors), and had wrong maths. Rebuilt on the same stack (React 19 + TypeScript + Vite), keeping the idea: tap what they spent.

Fixed:
- Phases: it went to 3x at 3:00. Correct: 2x from 2:00 until the last minute of overtime, 3x only then (wiki, Nov 2019 overtime change).
- Voice acted on interim results too, so one "four" could spend 4 two or three times, and it stopped after a pause. Now final results only, restarts itself, understands "undo", and "to/for" are only numbers when said alone.
- Elixir was computed from wall-clock timestamps per frame with setState 60 times a second; the pause logic never ran. Now one event list replayed by pure functions, ticking 10x a second.
- The conflict warning only remembered the latest spend; End match had no confirm; a reload lost the match.
- Leftover Vite template (README, CSS, logo, unused assets, duplicate gitignore.txt) removed; inline styles moved to CSS.
Added: sync to game clock and ±0.5 s, −1/+1, real undo (also undoes remove and end), log removal, match saved/restored, screen wake lock, 1v1/2v2, leak and "full in", game-style countdown, keyboard 0 = 10, offline + home-screen install, fox icon, 20 unit tests, 10 browser tests. Build goes to docs/ for GitHub Pages.

Kept: starting elixir default 5.6 (the Nov 17 "calibration" for tapping Start late), now explained in Settings.
