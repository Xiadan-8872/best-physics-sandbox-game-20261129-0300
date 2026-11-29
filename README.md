# Wreckyard — a physics sandbox game

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Xiadan-8872/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Xiadan-8872/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![Node 22](https://img.shields.io/badge/node-%3E%3D22.18-green)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

Build it, then break it. Wreckyard is a 2D physics sandbox that runs entirely
in the browser from static files — no build step, no network requests. Drag to
spawn balls, crates, beams and ropes; grab parts and fling them; pin things in
place or blow them up. Everything is simulated by a small Verlet engine written
for this game (points, sticks and collisions, fixed timestep, deterministic).

[Enter it on make.fun](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) ·
[Try make.fun yourself](https://make.fun/r/2bdkx0kf)

## Play

Open `game/index.html` in desktop Chrome (or `node serve.ts` and open
http://localhost:8080). Mouse and keyboard only.

- **Tools** — Ball (drag to size, flick to throw), Box, Plank, Rope, Pin,
  Bomb, Grab, Erase.
- **Build it** — one-click scenes: Tower, Bridge, Domino run, Wrecking ball,
  Catapult, Pyramid.
- **Challenges** — Star Fall, Basket Case, Domino Day. Win one for +100 points.
- **Sliders** — Gravity and Wind, live while you play. Pause, Clear, Mute.

## How it works

The engine lives in `game/src/`, one job per file:

| file | job |
| --- | --- |
| `physics.js` | the Verlet world: points, sticks, collisions, sleeping bodies |
| `sandbox.js` | the tools, the mouse, the challenges, the particles, the drawing |
| `presets.js` | the one-click scenes (tower, bridge, domino, wrecking ball, catapult, pyramid, basket) |
| `materials.js` | how wood, steel, brick, rubber and rope look and sound |
| `rng.js` | the seeded random numbers (deterministic replays) |
| `main.js` | the entry point, the toolbar, and the screenshot scenes |

Physics notes worth knowing: a body that sits still for half a second falls
asleep and freezes, so towers stand until something hits them; a hit wakes the
whole stack it touches. A face resting on a face stops dead along its normal,
so a stack does not bounce itself apart; a ball keeps a quarter of an impact
as a bounce. The same seed always replays bit-identically.

## Screenshots

Four renders of the game's own code in a browser (`?shot=…&seed=7`):

1. `1-collapse.jpg` — the wrecking ball meets the tower, mid-collapse.
2. `2-bridge.jpg` — the plank bridge sagging under three balls.
3. `3-domino.jpg` — the domino wave mid-run.
4. `4-build.jpg` — the pyramid standing, the catapult firing.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node cli/makefun.mjs check   # from the kit directory
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the kit's vendored library. It refuses loudly — listing
every missing or oversize screenshot — instead of handing in half an entry.

## Tests

```sh
node test-physics.mjs   # 12 checks on the world API: balls rest, boxes stack,
                         # towers and pyramids stand, bombs wake them, replays match
```
