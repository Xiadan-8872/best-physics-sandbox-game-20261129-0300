// Preset scenes for Wreckyard: one-click builds the player can wreck,
// and the set-ups the challenges and the screenshots use. Every preset
// is built from the same world calls the player's tools use, so what a
// preset builds, a player can build too. Parts that must stay joined
// are welded with a stick between their points: two points merely
// placed on top of each other would fall apart on the first step.
import { addBall, addBox, addPlank, addPoint, addRope, addStick, pinPoint } from './physics.js';

// The engine's rest distance between a box point and a box face is
// about 9px (point radius plus edge thickness, less a little slop).
// Stacked boxes are placed that far apart, so a preset starts at rest
// instead of 9px deep in itself.
export const REST_GAP = 8.75;

// Freeze bodies at rest: a built structure starts asleep and wakes the
// moment anything touches it. Tall loose stacks never settle on their
// own in this solver — the middle boxes sink and the stack unzips
// within seconds — so a preset tower or pyramid is frozen where it was
// built. It stands until it is hit, grabbed, or bombed, and then it
// falls like any other stack.
function freezeBodies(bodies) {
  for (const b of bodies) {
    b.sleeping = true;
    b.sleepTimer = 30;
    for (const p of b.points) {
      p.ox = p.x;
      p.oy = p.y;
    }
  }
}

// One beam segment between two fresh points, as a plank body.
function beam(world, x1, y1, x2, y2, thickness = 10, material = 'wood') {
  const a = addPoint(world, x1, y1, thickness / 2, 1);
  const b = addPoint(world, x2, y2, thickness / 2, 1);
  addStick(world, a, b, 1);
  const body = {
    id: world.nextBodyId++,
    kind: 'plank',
    material,
    points: [a, b],
    thickness,
    x: (x1 + x2) / 2, y: (y1 + y2) / 2,
    sleeping: false,
    sleepTimer: 0,
  };
  a.bodyId = body.id;
  b.bodyId = body.id;
  world.bodies.push(body);
  return body;
}

// A tower of alternating wood boxes, with a gold star ball on top.
// The star is a rubber ball drawn as a star: knock it off and it bounces.
// Floors sit a rest gap apart and the pairs likewise, and the whole
// tower starts frozen: it stands until it is hit.
export function buildTower(world, cx = 640, floors = 6) {
  const bodies = [];
  const boxW = 64;
  const boxH = 34;
  const groundY = world.groundY;
  for (let f = 0; f < floors; f++) {
    const y = groundY - boxH / 2 - f * (boxH + REST_GAP);
    const offset = f % 2 === 0 ? 0 : 6;
    const a = addBox(world, cx - (boxW + REST_GAP) / 2 + offset, y, boxW, boxH, 'wood');
    const b = addBox(world, cx + (boxW + REST_GAP) / 2 + offset, y, boxW, boxH, 'wood');
    bodies.push(a, b);
  }
  const topY = groundY - floors * (boxH + REST_GAP) - 20;
  const star = addBall(world, cx, topY, 18, 'rubber');
  star.isStar = true;
  star.drawStar = true;
  bodies.push(star);
  freezeBodies(bodies);
  return { bodies, star };
}

// A plank bridge deck slung between two towers, with balls to roll over it.
// The deck is one chain of points, so it sags and bounces as a piece.
export function buildBridge(world) {
  const bodies = [];
  const left = 300;
  const right = 980;
  const deckY = 480;
  // Stone towers at both ends, frozen where they stand.
  const towerBodies = [];
  for (const tx of [left - 40, right + 40]) {
    for (let f = 0; f < 5; f++) {
      towerBodies.push(addBox(world, tx, world.groundY - 17 - f * (34 + REST_GAP), 64, 34, 'brick'));
    }
  }
  freezeBodies(towerBodies);
  bodies.push(...towerBodies);
  // Deck: eight beam segments sharing their end points.
  const planks = 8;
  const segLen = (right - left) / planks;
  const joints = [];
  for (let i = 0; i <= planks; i++) {
    joints.push(addPoint(world, left + i * segLen, deckY, 5, 1));
  }
  for (let i = 0; i < planks; i++) {
    addStick(world, joints[i], joints[i + 1], 1);
    const body = {
      id: world.nextBodyId++,
      kind: 'plank',
      material: 'wood',
      points: [joints[i], joints[i + 1]],
      thickness: 10,
      x: (joints[i].x + joints[i + 1].x) / 2, y: deckY,
      sleeping: false,
      sleepTimer: 0,
    };
    world.bodies.push(body);
    bodies.push(body);
  }
  // Pin the deck ends to the towers.
  pinPoint(joints[0], true);
  pinPoint(joints[planks], true);
  // Balls resting on the deck, ready to roll as it sags.
  for (const [bx, mat] of [[left + 60, 'rubber'], [left + 130, 'steel'], [right - 90, 'rubber']]) {
    bodies.push(addBall(world, bx, deckY - 18, 16, mat));
  }
  return { bodies };
}

// A domino run: standing planks in a row, a steel ball to knock the first.
// The planks start frozen upright: they stand until the trigger ball
// reaches them, then the wave runs.
export function buildDomino(world, startX = 330, count = 12) {
  const bodies = [];
  const groundY = world.groundY;
  const gap = 46;
  const planks = [];
  for (let i = 0; i < count; i++) {
    const x = startX + i * gap;
    // A standing plank: two points stacked vertically.
    planks.push(addPlank(world, x, groundY - 44, x, groundY, 10, 'wood'));
  }
  freezeBodies(planks);
  bodies.push(...planks);
  // The trigger ball, up a little ramp of planks.
  const ramp = addPlank(world, startX - 150, groundY - 90, startX - 60, groundY - 10, 10, 'wood');
  ramp.points[0].invMass = 0;
  ramp.points[1].invMass = 0;
  bodies.push(ramp);
  bodies.push(addBall(world, startX - 130, groundY - 130, 16, 'steel'));
  return { bodies, count };
}

// A crane arm with a chain and a heavy steel wrecking ball, mid-swing.
// The crane stands clear of the sidebar (which covers x < 190), the
// arm reaches to the right, and the ball swings into whatever stands
// in its arc. The shove is a gentle 10 px a step: enough to swing,
// not enough to whip the chain over the top.
export function buildWreckingBall(world) {
  const bodies = [];
  const postX = 300;
  const armY = world.groundY - 300;
  const hookX = 680;
  // Crane post and arm, pinned solid.
  const post = addBox(world, postX, world.groundY - 150, 40, 300, 'brick');
  post.points.forEach((p) => pinPoint(p, true));
  bodies.push(post);
  const arm = addPlank(world, postX, armY, hookX, armY, 14, 'steel');
  arm.points.forEach((p) => pinPoint(p, true));
  bodies.push(arm);
  // Chain from the arm's end, ball welded to the chain's last point.
  const chain = addRope(world, hookX, armY, hookX, world.groundY - 120, 7, true);
  bodies.push(chain);
  const ball = addBall(world, hookX, world.groundY - 100, 34, 'steel');
  bodies.push(ball);
  addStick(world, chain.points[chain.points.length - 1], ball.points[0], 1);
  // Give it a swing: pull the ball's previous position sideways.
  ball.points[0].ox -= 10;
  return { bodies, ball };
}

// A catapult: a lever on a pinned pivot, a ball on the long end and a
// heavy counterweight ball dropping onto the short end to fire it.
export function buildCatapult(world) {
  const bodies = [];
  const pivot = addBox(world, 420, world.groundY - 30, 60, 60, 'brick');
  pivot.points.forEach((p) => pinPoint(p, true));
  bodies.push(pivot);
  // Lever: two beams sharing one pinned middle point, so it seesaws.
  const mid = addPoint(world, 420, world.groundY - 62, 6, 0);
  const shortEnd = addPoint(world, 320, world.groundY - 42, 6, 1);
  const longEnd = addPoint(world, 590, world.groundY - 102, 6, 1);
  addStick(world, shortEnd, mid, 1);
  addStick(world, mid, longEnd, 1);
  for (const [a, b] of [[shortEnd, mid], [mid, longEnd]]) {
    const body = {
      id: world.nextBodyId++,
      kind: 'plank',
      material: 'wood',
      points: [a, b],
      thickness: 12,
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      sleeping: false,
      sleepTimer: 0,
    };
    world.bodies.push(body);
    bodies.push(body);
  }
  bodies.push(addBall(world, 570, world.groundY - 150, 16, 'rubber'));
  bodies.push(addBall(world, 320, world.groundY - 160, 22, 'steel'));
  return { bodies };
}

// The basket challenge: two angled planks make a pocket; land a ball in it.
export function buildBasket(world) {
  const bodies = [];
  const bx = 900;
  const by = world.groundY - 120;
  const left = addPlank(world, bx - 55, by - 50, bx - 25, by + 40, 10, 'wood');
  const right = addPlank(world, bx + 55, by - 50, bx + 25, by + 40, 10, 'wood');
  left.points.forEach((p) => pinPoint(p, true));
  right.points.forEach((p) => pinPoint(p, true));
  bodies.push(left, right);
  const base = addBox(world, bx, by + 55, 90, 16, 'brick');
  base.points.forEach((p) => pinPoint(p, true));
  bodies.push(base);
  bodies.push(addBall(world, 300, 200, 16, 'rubber'));
  return { bodies, basket: { x: bx, y: by } };
}

// A pyramid of crates to knock flat. Rows sit a rest gap apart and
// start frozen, like the tower: it stands until it is hit.
export function buildPyramid(world, cx = 640) {
  const bodies = [];
  const boxW = 56;
  const boxH = 34;
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const count = rows - r;
    const y = world.groundY - boxH / 2 - r * (boxH + REST_GAP);
    for (let i = 0; i < count; i++) {
      const x = cx + (i - (count - 1) / 2) * (boxW + REST_GAP);
      bodies.push(addBox(world, x, y, boxW, boxH, r % 2 === 0 ? 'wood' : 'brick'));
    }
  }
  freezeBodies(bodies);
  return { bodies };
}
