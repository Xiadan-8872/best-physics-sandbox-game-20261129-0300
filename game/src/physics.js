// Verlet physics for Wreckyard: points, sticks and collisions, nothing
// else. A ball is one point with a radius; a box is four points joined
// by six sticks (four edges, two diagonals); a plank is two points and
// one stick; a rope is a chain of points and sticks. Everything the
// player builds is made of these three pieces, so towers stack, bridges
// sag and chains swing with the same rules. Fixed timestep, no wall
// clock, no Math.random: the same inputs always give the same world.

export function createWorld(options = {}) {
  const world = {
    width: options.width ?? 1280,
    height: options.height ?? 800,
    groundY: options.groundY ?? 760,
    gravity: options.gravity ?? 1500,
    wind: options.wind ?? 0,
    damping: options.damping ?? 0.999,
    iterations: options.iterations ?? 16,
    points: [],
    sticks: [],
    // Bodies are named groups of points, only for drawing and scoring.
    bodies: [],
    nextBodyId: 1,
    time: 0,
  };
  return world;
}

// A point carries its position, its previous position (which is its
// velocity, Verlet style) and its inverse mass: 0 means pinned in place.
export function addPoint(world, x, y, radius, inverseMass = 1) {
  const point = {
    x, y,
    ox: x, oy: y,
    r: radius,
    invMass: inverseMass,
    bodyId: 0,
    // Bodies sharing this point (a bridge deck joint belongs to two
    // beam segments). Sleeping is a body property; a point only rests
    // when every body touching it does.
    bodies: [],
  };
  world.points.push(point);
  return point;
}

export function addStick(world, a, b, stiffness = 1) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const stick = { a, b, rest: Math.hypot(dx, dy), stiffness };
  world.sticks.push(stick);
  return stick;
}

// A ball: one point, one radius, one material.
export function addBall(world, x, y, radius, material = 'steel') {
  const density = { steel: 1.6, rubber: 0.9, wood: 0.8, glass: 1.0 }[material] ?? 1;
  const point = addPoint(world, x, y, radius, 1 / (density * radius * radius * 0.001 + 0.2));
  const body = {
    id: world.nextBodyId++,
    kind: 'ball',
    material,
    points: [point],
    radius,
    x, y,
    sleeping: false,
    sleepTimer: 0,
  };
  point.bodyId = body.id;
  point.bodies.push(body);
  world.bodies.push(body);
  return body;
}

// A box: eight points — four corners plus an edge midpoint on each
// side — joined by twelve sticks (the eight perimeter pieces, two
// diagonals, two cross pieces). The midpoints are what make a box
// stack: a box resting on another touches at three points along its
// bottom edge instead of balancing on two corners, so towers stand
// instead of sliding off at the first wobble.
export function addBox(world, cx, cy, w, h, material = 'wood') {
  const hw = w / 2;
  const hh = h / 2;
  const corners = [
    addPoint(world, cx - hw, cy - hh, 5, 1),
    addPoint(world, cx + hw, cy - hh, 5, 1),
    addPoint(world, cx + hw, cy + hh, 5, 1),
    addPoint(world, cx - hw, cy + hh, 5, 1),
  ];
  const mids = [
    addPoint(world, cx, cy - hh, 4, 1),
    addPoint(world, cx + hw, cy, 4, 1),
    addPoint(world, cx, cy + hh, 4, 1),
    addPoint(world, cx - hw, cy, 4, 1),
  ];
  const points = [...corners, ...mids];
  // Perimeter: corner, midpoint, corner around all four sides.
  const perimeter = [[0, 4], [4, 1], [1, 5], [5, 2], [2, 6], [6, 3], [3, 7], [7, 0]];
  for (const [i, j] of perimeter) addStick(world, points[i], points[j], 1);
  // Diagonals and cross pieces keep the frame square.
  addStick(world, corners[0], corners[2], 1);
  addStick(world, corners[1], corners[3], 1);
  addStick(world, mids[0], mids[2], 1);
  addStick(world, mids[1], mids[3], 1);
  const body = {
    id: world.nextBodyId++,
    kind: 'box',
    material,
    points,
    corners,
    w, h,
    x: cx, y: cy,
    sleeping: false,
    sleepTimer: 0,
  };
  for (const p of points) {
    p.bodyId = body.id;
    p.bodies.push(body);
  }
  world.bodies.push(body);
  return body;
}

// A plank: two points and one stick, drawn as a thick beam.
export function addPlank(world, x1, y1, x2, y2, thickness = 12, material = 'wood') {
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
  a.bodies.push(body);
  b.bodies.push(body);
  world.bodies.push(body);
  return body;
}

// A rope: a chain of points. Pin the first point to hang it, or leave
// both ends free. Returns the body plus its points for attaching.
export function addRope(world, x1, y1, x2, y2, links = 8, pinStart = false) {
  const points = [];
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    const p = addPoint(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 3, 1);
    if (i === 0 && pinStart) p.invMass = 0;
    points.push(p);
  }
  for (let i = 0; i < links; i++) addStick(world, points[i], points[i + 1], 1);
  const body = {
    id: world.nextBodyId++,
    kind: 'rope',
    material: 'rope',
    points,
    x: (x1 + x2) / 2, y: (y1 + y2) / 2,
    sleeping: false,
    sleepTimer: 0,
  };
  for (const p of points) {
    p.bodyId = body.id;
    p.bodies.push(body);
  }
  world.bodies.push(body);
  return body;
}

// Pin a point in place (an anchor) or free it again.
export function pinPoint(point, pinned = true) {
  point.invMass = pinned ? 0 : 1;
}

// Sleeping: a body that has sat still for half a second freezes —
// its points skip integration and count as pinned in every solver.
// This is what makes tall stacks stand: without it, the tiny
// per-step corrections in the floor contact accumulate into a slow
// sideways creep (a single box drifted ~4px in 15s) and towers walk
// themselves apart within seconds. A frozen body wakes the moment
// anything touches it, grabs it, explodes near it, or takes away
// what it rested on.
export function effInvMass(p) {
  if (p.invMass === 0) return 0;
  if (p.bodies.length > 0 && p.bodies.every((b) => b.sleeping)) return 0;
  return p.invMass;
}

function isSleepingPoint(p) {
  return p.invMass !== 0 && p.bodies.length > 0 && p.bodies.every((b) => b.sleeping);
}

// Wake a body and any body touching it, so a whole stack wakes as
// one instead of a woken lower box sliding out from under a frozen
// upper one.
export function wakeBody(world, body) {
  const queue = [body];
  const seen = new Set([body]);
  while (queue.length > 0) {
    const b = queue.pop();
    b.sleeping = false;
    b.sleepTimer = 0;
    for (const other of world.bodies) {
      if (seen.has(other) || other === b) continue;
      let touching = false;
      for (const p of b.points) {
        for (const q of other.points) {
          if (Math.abs(p.x - q.x) < 14 && Math.abs(p.y - q.y) < 14) {
            touching = true;
            break;
          }
        }
        if (touching) break;
      }
      if (touching) {
        seen.add(other);
        queue.push(other);
      }
    }
  }
}

export function wakeAll(world) {
  for (const b of world.bodies) {
    b.sleeping = false;
    b.sleepTimer = 0;
  }
}

// Push every point near (x, y) away from it: the bomb tool.
export function explode(world, x, y, radius, power) {
  let hit = 0;
  const hitBodies = new Set();
  for (const p of world.points) {
    if (p.invMass === 0) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius || d < 0.001) continue;
    const fall = 1 - d / radius;
    const push = power * fall;
    const nx = dx / d;
    const ny = dy / d;
    // Verlet impulse: move the previous position, which changes velocity.
    p.ox -= nx * push;
    p.oy -= ny * push;
    hit++;
    for (const b of p.bodies) hitBodies.add(b);
  }
  // An impulse written into a frozen body's previous position would
  // sit there unnoticed until something else woke it: wake them now.
  for (const b of hitBodies) wakeBody(world, b);
  return hit;
}

// Remove a body. A point shared with another body (a bridge deck
// joint belongs to two beam segments) stays: only points this body
// alone uses go, and only sticks touching those points.
export function removeBody(world, body) {
  const usedElsewhere = new Set();
  for (const other of world.bodies) {
    if (other === body) continue;
    for (const p of other.points) usedElsewhere.add(p);
  }
  const doomed = new Set(body.points.filter((p) => !usedElsewhere.has(p)));
  world.sticks = world.sticks.filter((s) => !doomed.has(s.a) && !doomed.has(s.b));
  world.points = world.points.filter((p) => !doomed.has(p));
  world.bodies = world.bodies.filter((b) => b !== body);
  // Whatever rested on the removed body has lost its support: wake
  // everything, or the upper boxes would float where they were.
  wakeAll(world);
}

// The body whose point is nearest (x, y), within maxDist, or null.
export function bodyAt(world, x, y, maxDist = 40) {
  let best = null;
  let bestD = maxDist;
  for (const body of world.bodies) {
    for (const p of body.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = body;
      }
    }
  }
  return best;
}

// One fixed step of dt seconds: integrate, then relax sticks and
// collisions several times. Returns the largest impact speed this step,
// which the game turns into dust, sound and screen shake.
export function stepWorld(world, dt) {
  const dt2 = dt * dt;
  const gx = world.wind;
  const gy = world.gravity;
  let maxImpact = 0;

  for (const p of world.points) {
    if (effInvMass(p) === 0) continue;
    const vx = (p.x - p.ox) * world.damping;
    const vy = (p.y - p.oy) * world.damping;
    p.ox = p.x;
    p.oy = p.y;
    p.x += vx + gx * dt2;
    p.y += vy + gy * dt2;
  }

  for (let iter = 0; iter < world.iterations; iter++) {
    satisfySticks(world, iter % 2 === 1);
    maxImpact = Math.max(maxImpact, collidePoints(world));
    collideSegments(world);
    collideBounds(world);
  }

  // Sleep update: a body whose points all moved less than half a
  // pixel this step is at rest. Thirty quiet steps (half a second)
  // freezes it; a frozen body whose points are moving again — dragged
  // by the grab tool, or shoved by a woken neighbour — wakes at once.
  for (const body of world.bodies) {
    let maxSpeed = 0;
    for (const p of body.points) {
      const s = Math.hypot(p.x - p.ox, p.y - p.oy);
      if (s > maxSpeed) maxSpeed = s;
    }
    if (maxSpeed > 0.5) {
      body.sleepTimer = 0;
      if (body.sleeping) body.sleeping = false;
    } else if (!body.sleeping) {
      body.sleepTimer++;
      if (body.sleepTimer >= 30) {
        body.sleeping = true;
        for (const p of body.points) {
          p.ox = p.x;
          p.oy = p.y;
        }
      }
    }
  }

  // Refresh each body's centre for drawing and scoring.
  for (const body of world.bodies) {
    let sx = 0;
    let sy = 0;
    for (const p of body.points) {
      sx += p.x;
      sy += p.y;
    }
    body.x = sx / body.points.length;
    body.y = sy / body.points.length;
  }
  world.time += dt;
  return maxImpact;
}

function satisfySticks(world, reverse) {
  // Gauss-Seidel sweeps have an order bias: corrections propagate
  // along the stick list, and a fixed order injects a slow sideways
  // drift into resting stacks (a single box crept left ~4px in 15s).
  // Alternating the sweep direction each iteration cancels it.
  const sticks = world.sticks;
  const n = sticks.length;
  for (let i = 0; i < n; i++) {
    const s = sticks[reverse ? n - 1 - i : i];
    const dx = s.b.x - s.a.x;
    const dy = s.b.y - s.a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.0001) continue;
    const diff = (dist - s.rest) / dist;
    const wSum = effInvMass(s.a) + effInvMass(s.b);
    if (wSum === 0) continue;
    // Relaxation 0.5: a full correction (1.0) over-corrects when sticks
    // share points, as a box's twelve do, and the frame jitters itself
    // off whatever it rests on. Half a correction per pass, eight
    // passes, converges without adding energy.
    const k = s.stiffness * 0.5 * diff / wSum;
    const ox = dx * k;
    const oy = dy * k;
    s.a.x += ox * effInvMass(s.a);
    s.a.y += oy * effInvMass(s.a);
    s.b.x -= ox * effInvMass(s.b);
    s.b.y -= oy * effInvMass(s.b);
  }
}

// Circle-circle collisions between points. Returns the largest
// closing speed found, so the game knows how hard things hit.
//
// Two details keep resting stacks calm. First, points that start
// exactly on top of each other (a box placed squarely on another)
// have no meaningful direction between them: a normal taken from
// their offset is floating-point noise, and pushing the full overlap
// along it launches both bodies sideways. So a nearly coincident pair
// separates along the line between their bodies' centres instead.
// Second, each pass corrects at most 2 px of overlap, with a 0.25 px
// slop, so a deep overlap resolves over a few passes instead of
// teleporting a body in one.
function collidePoints(world) {
  const pts = world.points;
  const byId = new Map(world.bodies.map((b) => [b.id, b]));
  let maxImpact = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    for (let j = i + 1; j < pts.length; j++) {
      const b = pts[j];
      if (a.bodyId !== 0 && a.bodyId === b.bodyId) continue;
      // Rigid bodies (boxes, planks) meet through their edge segments,
      // never point to point: two round points stacked are an unstable
      // equilibrium — the least offset tilts the push sideways and the
      // top body walks itself off. A ball on a box or a plank rests on
      // the edge segment the same way. So point-to-point here is only
      // for pairs the segments cannot carry: ball on ball, and anything
      // touching a rope, whose sticks carry no thickness.
      const ka = byId.get(a.bodyId)?.kind;
      const kb = byId.get(b.bodyId)?.kind;
      const rigid = (k) => k === 'box' || k === 'plank';
      if ((rigid(ka) && rigid(kb)) || (ka === 'ball' && rigid(kb)) || (kb === 'ball' && rigid(ka))) {
        continue;
      }
      const minD = a.r + b.r;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2);
      let nx;
      let ny;
      if (d < 0.5) {
        // Nearly coincident: separate along the bodies' centres.
        const ba = byId.get(a.bodyId);
        const bb = byId.get(b.bodyId);
        if (ba && bb && (ba.x !== bb.x || ba.y !== bb.y)) {
          const cx = ba.x - bb.x;
          const cy = ba.y - bb.y;
          const cl = Math.hypot(cx, cy);
          nx = cx / cl;
          ny = cy / cl;
        } else {
          // No centres to aim by: the upper point goes up.
          nx = 0;
          ny = a.y <= b.y ? -1 : 1;
        }
      } else {
        nx = dx / d;
        ny = dy / d;
      }
      const overlap = minD - d - 0.25;
      if (overlap <= 0) continue;
      // A frozen body that something is pressing on wakes now, so the
      // push below lands on a live body instead of a pinned one.
      if (isSleepingPoint(a)) for (const b of a.bodies) wakeBody(world, b);
      if (isSleepingPoint(b)) for (const b of b.bodies) wakeBody(world, b);
      const wSum = effInvMass(a) + effInvMass(b);
      if (wSum === 0) continue;
      // Closing speed along the normal, from previous positions.
      const avx = a.x - a.ox;
      const avy = a.y - a.oy;
      const bvx = b.x - b.ox;
      const bvy = b.y - b.oy;
      const closing = (bvx - avx) * nx + (bvy - avy) * ny;
      if (closing < 0) maxImpact = Math.max(maxImpact, -closing);
      // A nearly coincident pair (two boxes placed flush, faces
      // touching) separates by only a hair per pass: the full overlap
      // is the circles' fiction, not a real interpenetration, and
      // shoving the whole of it sideways every pass jackhammers the
      // stack apart. The edge segments carry the real contact.
      const cap = d < 0.5 ? 0.5 : 2;
      const push = Math.min(overlap, cap) / wSum;
      a.x -= nx * push * effInvMass(a);
      a.y -= ny * push * effInvMass(a);
      b.x += nx * push * effInvMass(b);
      b.y += ny * push * effInvMass(b);
      // Resting friction: when two points are barely closing, rub off
      // their relative sideways slide, or stacked boxes creep apart.
      if (closing > -2) {
        const tx = -ny;
        const ty = nx;
        const vt = (bvx - avx) * tx + (bvy - avy) * ty;
        const mu = 0.3;
        a.ox += tx * vt * mu * (effInvMass(a) / wSum);
        a.oy += ty * vt * mu * (effInvMass(a) / wSum);
        b.ox -= tx * vt * mu * (effInvMass(b) / wSum);
        b.oy -= ty * vt * mu * (effInvMass(b) / wSum);
      }
    }
  }
  return maxImpact;
}

// Points resting on sticks: a ball sitting on a plank or a bridge deck.
// Only plank sticks and box edges carry thickness; rope sticks do not.
//
// The push is two-sided: the point moves one way and the segment's
// endpoints the other, split by inverse mass. A one-sided push treats
// the segment as an immovable wall, so two boxes resting on each other
// jackhammer: each step shoves both apart, they fall back, and the
// cycle pumps energy in until the stack walks itself off.
function collideSegments(world) {
  const byId = new Map(world.bodies.map((b) => [b.id, b]));
  for (const s of world.sticks) {
    const body = world.bodies.find((b) => b.points.includes(s.a) && b.points.includes(s.b));
    if (!body || (body.kind !== 'plank' && body.kind !== 'box')) continue;
    const thick = body.kind === 'plank' ? body.thickness / 2 : 4;
    const ax = s.a.x;
    const ay = s.a.y;
    const bx = s.b.x;
    const by = s.b.y;
    const abx = bx - ax;
    const aby = by - ay;
    const len2 = abx * abx + aby * aby;
    if (len2 < 0.0001) continue;
    for (const p of world.points) {
      if (p === s.a || p === s.b) continue;
      if (p.bodyId !== 0 && p.bodyId === body.id) continue;
      const t = Math.max(0, Math.min(1, ((p.x - ax) * abx + (p.y - ay) * aby) / len2));
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = p.x - cx;
      const dy = p.y - cy;
      const minD = p.r + thick;
      // A box or plank point IS its body's face, so a rigid point near
      // a rigid segment is a face resting on a face: it separates
      // gently and stops dead, where a ball gets a firm push and a
      // small bounce.
      const pointKind = byId.get(p.bodyId)?.kind;
      const rigidPoint = pointKind === 'box' || pointKind === 'plank';
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2);
      let nx;
      let ny;
      if (d < 0.5) {
        // Point exactly on the segment (two boxes flush): separate
        // along the line between the two bodies' centres, so a face
        // contact pushes sideways, not up through the stack.
        const pointBody = world.bodies.find((b) => b.points.includes(p));
        if (pointBody && pointBody !== body && (pointBody.x !== body.x || pointBody.y !== body.y)) {
          const ccx = pointBody.x - body.x;
          const ccy = pointBody.y - body.y;
          const cl = Math.hypot(ccx, ccy);
          nx = ccx / cl;
          ny = ccy / cl;
        } else {
          nx = 0;
          ny = p.y <= cy ? -1 : 1;
        }
      } else {
        nx = dx / d;
        ny = dy / d;
        if (rigidPoint) {
          // A rigid point that has sunk through the segment would be
          // pushed further through by the current geometry (the normal
          // flips sides with it). The previous position remembers
          // which side it came from: push it back to that side.
          const pdx = p.ox - cx;
          const pdy = p.oy - cy;
          if (Math.hypot(pdx, pdy) > 0.5 && (pdx * nx + pdy * ny) < 0) {
            nx = -nx;
            ny = -ny;
          }
        }
      }
      const overlap = minD - d - 0.25;
      if (overlap <= 0) continue;
      // The segment's mass at the contact point, interpolated between
      // its endpoints: a pinned plank is a wall, a free box shares it.
      // A frozen segment wakes on contact, like a frozen point does.
      if (isSleepingPoint(p)) for (const b of p.bodies) wakeBody(world, b);
      if (isSleepingPoint(s.a) || isSleepingPoint(s.b)) wakeBody(world, body);
      const wPoint = effInvMass(p);
      const wSeg = (1 - t) * effInvMass(s.a) + t * effInvMass(s.b);
      const wSum = wPoint + wSeg;
      if (wSum === 0) continue;
      // A point sitting exactly on the segment (two boxes placed
      // flush, faces touching) is the same fiction as a coincident
      // point pair: the 9px overlap is the circles' radius, not a
      // real penetration. Shoving the full 2px per pass sideways every
      // pass walks the upper boxes off the stack within a second.
      // Separate by a hair per pass and let the faces settle.
      // Rigid faces always separate gently (0.5px per pass): a stack
      // placed flush reads as 9px deep, and resolving all 9px in one
      // step launches the upper box. A ball keeps the firm 2px push —
      // it needs it to bounce.
      const cap = rigidPoint ? 0.5 : (d < 0.5 ? 0.5 : 2);
      const push = Math.min(overlap, cap);
      const pointMove = (push * wPoint) / wSum;
      const segMove = (push * wSeg) / wSum;
      // The point's speed into the segment, before the push.
      const pvn = (p.x - p.ox) * nx + (p.y - p.oy) * ny;
      p.x += nx * pointMove;
      p.y += ny * pointMove;
      s.a.x -= nx * segMove * (1 - t);
      s.a.y -= ny * segMove * (1 - t);
      s.b.x -= nx * segMove * t;
      s.b.y -= ny * segMove * t;
      // Kill the inward speed that is left after the push. A contact
      // also stops the fall — rigid faces stop dead, a ball keeps a
      // quarter of the impact speed as a bounce. Without this, the
      // repositioning hands the point an outward velocity equal to the
      // push, which is what launched stacked boxes.
      const vAfter = pvn + pointMove;
      if (vAfter < 0) {
        const rest = rigidPoint ? 0 : 0.25;
        const want = -pvn * rest;
        const adjust = vAfter - want;
        p.ox += nx * adjust;
        p.oy += ny * adjust;
      }
    }
  }
}

function collideBounds(world) {
  const floor = world.groundY;
  for (const p of world.points) {
    if (p.invMass === 0) continue;
    // Floor: rest on it, with a little friction and a small bounce.
    // The bounce is computed from the velocity before clamping: the
    // new previous-position must sit above the floor by a quarter of
    // the incoming speed, or the point keeps creeping down instead.
    if (p.y + p.r > floor) {
      const vx = p.x - p.ox;
      const vy = p.y - p.oy;
      p.y = floor - p.r;
      p.oy = p.y + vy * 0.25;
      p.ox = p.x - vx * 0.7;
    }
    if (p.x - p.r < 0) {
      p.x = p.r;
    }
    if (p.x + p.r > world.width) {
      p.x = world.width - p.r;
    }
    if (p.y - p.r < 0) {
      p.y = p.r;
    }
  }
}
