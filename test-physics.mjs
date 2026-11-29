// Physics checks for Wreckyard, run with: node test-physics.mjs
// Seams under test: the world API in physics.js — a ball falls and
// rests, boxes stack, a ball rests on a plank, a rope keeps its
// length, an explosion pushes points away, and the same seed replays
// bit-identically.
import {
  createWorld, addBall, addBox, addPlank, addRope, explode, removeBody,
  stepWorld, wakeBody,
} from './game/src/physics.js';
import { buildPyramid, buildTower } from './game/src/presets.js';

const DT = 1 / 60;
let failures = 0;
function check(name, ok, detail = '') {
  if (ok) {
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.log(`  FAIL ${name} ${detail}`);
  }
}

function settle(world, steps = 240) {
  for (let i = 0; i < steps; i++) stepWorld(world, DT);
}

// 1. A dropped ball falls and comes to rest on the floor.
{
  const w = createWorld();
  const ball = addBall(w, 640, 100, 20, 'steel');
  settle(w);
  const p = ball.points[0];
  check('ball rests on floor', Math.abs(p.y - (w.groundY - 20)) < 2, `y=${p.y.toFixed(1)}`);
  check('ball nearly still', Math.abs(p.x - p.ox) + Math.abs(p.y - p.oy) < 1, `v=${(Math.abs(p.x - p.ox) + Math.abs(p.y - p.oy)).toFixed(2)}`);
}

// 2. Two boxes stack and the top one stays up.
{
  const w = createWorld();
  addBox(w, 640, 720, 60, 60, 'wood');
  const top = addBox(w, 640, 650, 60, 60, 'wood');
  settle(w, 300);
  check('stacked box stays up', top.y < 700 && top.y > 620, `top y=${top.y.toFixed(1)}`);
}

// 3. A ball dropped on a plank bridge rests on it instead of falling through.
{
  const w = createWorld();
  const plank = addPlank(w, 500, 500, 780, 500, 12, 'wood');
  plank.points[0].invMass = 0;
  plank.points[1].invMass = 0;
  const ball = addBall(w, 640, 400, 16, 'rubber');
  settle(w);
  const p = ball.points[0];
  check('ball rests on plank', Math.abs(p.y - (500 - 16 - 6)) < 6, `y=${p.y.toFixed(1)}`);
}

// 4. A rope keeps its length while it swings.
{
  const w = createWorld();
  const rope = addRope(w, 640, 100, 640, 300, 8, true);
  settle(w, 120);
  let maxStretch = 0;
  for (const s of w.sticks) {
    const d = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    maxStretch = Math.max(maxStretch, Math.abs(d - s.rest) / s.rest);
  }
  check('rope sticks hold length', maxStretch < 0.05, `max stretch ${(maxStretch * 100).toFixed(1)}%`);
  void rope;
}

// 5. An explosion pushes points away from its centre.
{
  const w = createWorld();
  const ball = addBall(w, 640, 700, 18, 'steel');
  const before = ball.points[0].x;
  explode(w, 600, 700, 150, 30);
  stepWorld(w, DT);
  check('explosion pushes ball right', ball.points[0].x > before + 1, `x ${before.toFixed(1)} -> ${ball.points[0].x.toFixed(1)}`);
}

// 6. Same seed, same steps, same world — bit-identical replay.
{
  function run() {
    const w = createWorld();
    addBox(w, 600, 700, 60, 60, 'wood');
    addBox(w, 660, 640, 60, 60, 'wood');
    addBall(w, 640, 200, 18, 'rubber');
    addPlank(w, 500, 500, 780, 500, 12, 'wood');
    settle(w, 180);
    return w.points.map((p) => [p.x, p.y]);
  }
  const a = run();
  const b = run();
  const same = a.every((pt, i) => pt[0] === b[i][0] && pt[1] === b[i][1]);
  check('deterministic replay', same);
}

// 7. A six-floor tower stands for ten seconds: every box within
// 3px of where it started. (Before sleeping, it walked itself apart
// within five seconds — avg drift 72px, boxes flying 388px sideways.)
{
  const w = createWorld();
  const built = buildTower(w, 640, 6);
  const boxes = built.bodies.filter((b) => b.kind === 'box');
  const start = boxes.map((b) => [b.x, b.y]);
  settle(w, 600);
  const maxMove = Math.max(...boxes.map((b, i) => Math.hypot(b.x - start[i][0], b.y - start[i][1])));
  check('six-floor tower stands 10s', maxMove < 3, `max move ${maxMove.toFixed(1)}px`);
}

// 8. A five-row pyramid stands for ten seconds.
{
  const w = createWorld();
  const built = buildPyramid(w, 880);
  const boxes = built.bodies.filter((b) => b.kind === 'box');
  const start = boxes.map((b) => [b.x, b.y]);
  settle(w, 600);
  const maxMove = Math.max(...boxes.map((b, i) => Math.hypot(b.x - start[i][0], b.y - start[i][1])));
  check('pyramid stands 10s', maxMove < 3, `max move ${maxMove.toFixed(1)}px`);
}

// 9. Resting bodies fall asleep, and a bomb wakes them: the tower
// freezes, then an explosion next to it throws the boxes again.
{
  const w = createWorld();
  const built = buildTower(w, 640, 3);
  settle(w, 120);
  const boxes = built.bodies.filter((b) => b.kind === 'box');
  check('tower falls asleep', boxes.every((b) => b.sleeping), `${boxes.filter((b) => b.sleeping).length}/${boxes.length} asleep`);
  const before = boxes.map((b) => b.x);
  explode(w, 560, 700, 170, 26);
  settle(w, 60);
  const moved = Math.max(...boxes.map((b, i) => Math.abs(b.x - before[i])));
  check('bomb wakes sleeping tower', moved > 5, `max move ${moved.toFixed(1)}px`);
}

// 10. Pulling the bottom box out from under a stack drops the top
// one: removing a body wakes everything resting on it, so the upper
// box falls instead of floating where it was.
{
  const w = createWorld();
  const bottom = addBox(w, 640, 720, 60, 60, 'wood');
  const top = addBox(w, 640, 650, 60, 60, 'wood');
  settle(w, 120);
  removeBody(w, bottom);
  settle(w, 120);
  check('removal drops the stack', top.y > 700, `top y=${top.y.toFixed(1)}`);
  void wakeBody;
}

console.log(failures === 0 ? 'ALL PHYSICS CHECKS PASSED' : `${failures} CHECKS FAILED`);
process.exit(failures === 0 ? 0 : 1);
