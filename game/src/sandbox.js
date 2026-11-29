// Wreckyard's sandbox: the tools, the mouse, the challenges, the
// particles and the drawing. The physics lives in physics.js; this file
// is everything the player touches. A tool is a drag or a click on the
// canvas; a challenge is a goal with a check that runs every step.
import {
  addBall, addBox, addPlank, addRope, bodyAt, explode, pinPoint,
  removeBody, stepWorld, wakeAll, wakeBody,
} from './physics.js';
import { buildBasket, buildBridge, buildCatapult, buildDomino, buildPyramid, buildTower, buildWreckingBall } from './presets.js';
import { drawBall, drawBox, drawPlank, drawRope, drawStar, materialOf } from './materials.js';

export const TOOLS = [
  { id: 'ball', label: 'Ball', hint: 'Drag to size a ball, flick to throw it' },
  { id: 'box', label: 'Box', hint: 'Drag a rectangle to drop a crate' },
  { id: 'plank', label: 'Plank', hint: 'Drag a line to lay a beam' },
  { id: 'rope', label: 'Rope', hint: 'Drag from a beam to hang a rope' },
  { id: 'pin', label: 'Pin', hint: 'Click a part to pin it, or free it' },
  { id: 'bomb', label: 'Bomb', hint: 'Click to blow things apart' },
  { id: 'grab', label: 'Grab', hint: 'Drag parts around, fling them' },
  { id: 'erase', label: 'Erase', hint: 'Click a part to remove it' },
];

export const PRESETS = [
  { id: 'tower', label: 'Tower', build: (w) => buildTower(w) },
  { id: 'bridge', label: 'Bridge', build: (w) => buildBridge(w) },
  { id: 'domino', label: 'Domino run', build: (w) => buildDomino(w) },
  { id: 'wrecking', label: 'Wrecking ball', build: (w) => buildWreckingBall(w) },
  { id: 'catapult', label: 'Catapult', build: (w) => buildCatapult(w) },
  { id: 'pyramid', label: 'Pyramid', build: (w) => buildPyramid(w) },
];

export const CHALLENGES = [
  {
    id: 'starfall',
    label: 'Star Fall',
    goal: 'Knock the gold star below the red line',
    setup: (w) => buildTower(w),
    check: (s) => (s.star && s.star.y > 600 ? 'The star is down!' : null),
  },
  {
    id: 'basket',
    label: 'Basket Case',
    goal: 'Land a ball in the basket and keep it there',
    setup: (w) => buildBasket(w),
    check: (s) => {
      if (!s.basket) return null;
      const ball = s.world.bodies.find((b) => b.kind === 'ball' && !b.isStar);
      if (!ball) return null;
      const inside = Math.abs(ball.x - s.basket.x) < 45 && ball.y > s.basket.y - 40 && ball.y < s.basket.y + 50;
      const still = Math.abs(ball.points[0].x - ball.points[0].ox) + Math.abs(ball.points[0].y - ball.points[0].oy) < 0.6;
      s.basketFrames = inside && still ? (s.basketFrames || 0) + 1 : 0;
      return s.basketFrames > 90 ? 'Nothing but net!' : null;
    },
  },
  {
    id: 'domino',
    label: 'Domino Day',
    goal: 'Topple every domino in one chain',
    setup: (w) => buildDomino(w),
    check: (s) => {
      const planks = s.world.bodies.filter((b) => b.kind === 'plank');
      if (planks.length === 0) return null;
      const fallen = planks.filter((p) => {
        const [a, b] = p.points;
        return Math.abs(a.y - b.y) < Math.abs(a.x - b.x) * 0.4;
      }).length;
      s.dominoFallen = fallen;
      s.dominoTotal = planks.length;
      return fallen >= planks.length ? 'Every domino is down!' : null;
    },
  },
];

export function createSandbox(canvas, world, rng, ui) {
  const ctx = canvas.getContext('2d');
  const state = {
    world,
    rng,
    tool: 'ball',
    paused: false,
    muted: false,
    score: 0,
    drag: null,
    grabbed: null,
    grabOffset: null,
    particles: [],
    shake: 0,
    challenge: null,
    challengeWon: false,
    star: null,
    basket: null,
    basketFrames: 0,
    dominoFallen: 0,
    dominoTotal: 0,
    time: 0,
    frames: 0,
    audio: null,
  };

  // ---- sound: tiny WebAudio synth, no assets ----
  function beep(freq, dur, type, gain) {
    if (state.muted) return;
    try {
      if (!state.audio) state.audio = new (window.AudioContext || window.webkitAudioContext)();
      const t = state.audio.currentTime;
      const osc = state.audio.createOscillator();
      const g = state.audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.4), t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(state.audio.destination);
      osc.start(t);
      osc.stop(t + dur);
    } catch {
      // Audio is decoration; a browser that refuses it still plays.
    }
  }
  function thud(strength) {
    beep(90 + Math.min(120, strength * 8), 0.12, 'sine', Math.min(0.25, 0.02 + strength * 0.01));
  }
  function boom() {
    beep(55, 0.5, 'sawtooth', 0.3);
    beep(40, 0.7, 'sine', 0.35);
  }

  // ---- particles ----
  function spawnDust(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      state.particles.push({
        x, y,
        vx: rng.range(-40, 40), vy: rng.range(-70, -10),
        life: rng.range(0.3, 0.8), maxLife: 0.8,
        size: rng.range(2, 5), color, kind: 'dust',
      });
    }
  }
  function spawnSparks(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const sp = rng.range(80, 420);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rng.range(0.3, 0.9), maxLife: 0.9,
        size: rng.range(2, 4), color: rng.pick(['#ffb020', '#ff6b2c', '#ffe27a', '#ffffff']), kind: 'spark',
      });
    }
  }
  function spawnConfetti(x, y, n) {
    const colors = ['#f2c230', '#3e6fb0', '#a5503c', '#4caf6d', '#b07a3e'];
    for (let i = 0; i < n; i++) {
      const a = rng.range(-Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6);
      const sp = rng.range(150, 480);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rng.range(1, 2), maxLife: 2,
        size: rng.range(3, 6), color: rng.pick(colors), kind: 'confetti',
      });
    }
  }

  // ---- tools ----
  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * world.width,
      y: ((event.clientY - rect.top) / rect.height) * world.height,
    };
  }

  function onDown(event) {
    const pos = canvasPos(event);
    const tool = state.tool;
    if (tool === 'bomb') {
      explode(world, pos.x, pos.y, 170, 26);
      spawnSparks(pos.x, pos.y, 40);
      spawnDust(pos.x, pos.y, 16, '#8a8a8a');
      state.shake = Math.min(1, state.shake + 0.8);
      boom();
      return;
    }
    if (tool === 'pin') {
      const body = bodyAt(world, pos.x, pos.y, 30);
      if (body) {
        const p = body.points.reduce((a, b) => (Math.hypot(a.x - pos.x, a.y - pos.y) < Math.hypot(b.x - pos.x, b.y - pos.y) ? a : b));
        pinPoint(p, p.invMass !== 0);
        // Unpinning a frozen body must wake it, or a crate held in the
        // air would hang there after its pin is gone.
        wakeBody(world, body);
        thud(4);
      }
      return;
    }
    if (tool === 'erase') {
      const body = bodyAt(world, pos.x, pos.y, 40);
      if (body) {
        spawnDust(body.x, body.y, 10, '#b0a894');
        removeBody(world, body);
        thud(3);
      }
      return;
    }
    if (tool === 'grab') {
      const body = bodyAt(world, pos.x, pos.y, 50);
      if (body) {
        wakeBody(world, body);
        state.grabbed = body;
        state.grabOffset = body.points.map((p) => ({ dx: p.x - pos.x, dy: p.y - pos.y }));
      }
      return;
    }
    state.drag = { start: pos, current: pos };
  }

  function onMove(event) {
    const pos = canvasPos(event);
    if (state.drag) state.drag.current = pos;
    if (state.grabbed) {
      state.grabbed.points.forEach((p, i) => {
        const off = state.grabOffset[i];
        p.ox = p.x;
        p.oy = p.y;
        p.x = pos.x + off.dx;
        p.y = pos.y + off.dy;
      });
    }
  }

  function onUp(event) {
    const pos = canvasPos(event);
    if (state.grabbed) {
      state.grabbed = null;
      state.grabOffset = null;
      return;
    }
    const drag = state.drag;
    state.drag = null;
    if (!drag) return;
    const dx = pos.x - drag.start.x;
    const dy = pos.y - drag.start.y;
    const dist = Math.hypot(dx, dy);
    const tool = state.tool;
    if (tool === 'ball') {
      const r = Math.max(10, Math.min(48, 12 + dist * 0.25));
      const ball = addBall(world, drag.start.x, drag.start.y, r, dist > 90 ? 'steel' : 'rubber');
      // A flick throws it: the drag's direction becomes its velocity.
      if (dist > 30) {
        ball.points[0].ox = ball.points[0].x - dx * 0.12;
        ball.points[0].oy = ball.points[0].y - dy * 0.12;
      }
      thud(3);
    } else if (tool === 'box') {
      const w = Math.max(24, Math.min(160, Math.abs(dx)));
      const h = Math.max(24, Math.min(160, Math.abs(dy)));
      if (w > 20 && h > 20) {
        addBox(world, drag.start.x + dx / 2, drag.start.y + dy / 2, w, h, 'wood');
        thud(3);
      }
    } else if (tool === 'plank') {
      if (dist > 30) {
        addPlank(world, drag.start.x, drag.start.y, pos.x, pos.y, 12, 'wood');
        thud(3);
      }
    } else if (tool === 'rope') {
      if (dist > 40) {
        const links = Math.max(4, Math.min(14, Math.round(dist / 24)));
        addRope(world, drag.start.x, drag.start.y, pos.x, pos.y, links, true);
        thud(2);
      }
    }
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  // ---- presets and challenges ----
  function clearWorld() {
    world.points = [];
    world.sticks = [];
    world.bodies = [];
    world.nextBodyId = 1;
    state.particles = [];
    state.star = null;
    state.basket = null;
    state.challenge = null;
    state.challengeWon = false;
    if (ui.status) ui.status.textContent = 'Free play — build something, then break it.';
  }

  function loadPreset(id) {
    clearWorld();
    const preset = PRESETS.find((p) => p.id === id);
    if (preset) preset.build(world);
    if (ui.status) ui.status.textContent = `Preset: ${preset ? preset.label : id} — wreck it however you like.`;
  }

  function startChallenge(id) {
    clearWorld();
    const challenge = CHALLENGES.find((c) => c.id === id);
    if (!challenge) return;
    const built = challenge.setup(world);
    state.challenge = challenge;
    state.challengeWon = false;
    state.star = built.star ?? null;
    state.basket = built.basket ?? null;
    state.basketFrames = 0;
    if (ui.status) ui.status.textContent = `${challenge.label}: ${challenge.goal}`;
  }

  // ---- simulation step ----
  function update(dt) {
    if (state.paused) return;
    const impact = stepWorld(world, dt);
    state.time += dt;
    state.frames++;
    if (impact > 14) {
      state.shake = Math.min(1, state.shake + Math.min(0.5, impact * 0.02));
      thud(impact);
    } else if (impact > 6) {
      spawnDust(640, 700, 1, '#cbb98f');
    }
    // Particles.
    for (const p of state.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === 'confetti' ? 500 : 160) * dt;
      p.vx *= 0.99;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    state.shake = Math.max(0, state.shake - dt * 1.8);
    // Challenge check.
    if (state.challenge && !state.challengeWon) {
      const result = state.challenge.check(state);
      if (result) {
        state.challengeWon = true;
        state.score += 100;
        spawnConfetti(world.width / 2, 200, 90);
        beep(660, 0.15, 'sine', 0.2);
        setTimeout(() => beep(880, 0.25, 'sine', 0.2), 150);
        if (ui.status) ui.status.textContent = `${state.challenge.label}: ${result} +100 points!`;
      } else if (state.challenge.id === 'domino' && ui.status) {
        ui.status.textContent = `Domino Day: ${state.dominoFallen}/${state.dominoTotal} down — ${state.challenge.goal}`;
      }
    }
    if (ui.score) ui.score.textContent = `Score ${state.score}`;
    if (ui.bodies) ui.bodies.textContent = `${world.bodies.length} parts · ${world.points.length} points`;
  }

  // ---- drawing ----
  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, world.height);
    sky.addColorStop(0, '#7ec3e8');
    sky.addColorStop(0.6, '#cfeef7');
    sky.addColorStop(1, '#f7e8c8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, world.width, world.height);
    // Sun and clouds.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(1120, 90, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[220, 110, 1], [520, 70, 0.7], [860, 150, 0.85]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 70 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 40 * s, cy + 6, 50 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hills.
    ctx.fillStyle = '#9ec98f';
    ctx.beginPath();
    ctx.moveTo(0, world.groundY);
    ctx.quadraticCurveTo(320, world.groundY - 120, 640, world.groundY);
    ctx.quadraticCurveTo(960, world.groundY - 90, 1280, world.groundY);
    ctx.lineTo(1280, world.height);
    ctx.lineTo(0, world.height);
    ctx.closePath();
    ctx.fill();
    // Ground: dirt with a grass strip.
    ctx.fillStyle = '#8a6b45';
    ctx.fillRect(0, world.groundY, world.width, world.height - world.groundY);
    ctx.fillStyle = '#5da24a';
    ctx.fillRect(0, world.groundY, world.width, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = 20; x < world.width; x += 90) {
      ctx.fillRect(x, world.groundY + 16, 34, 4);
    }
  }

  function drawWorld() {
    for (const body of world.bodies) {
      if (body.kind === 'ball') {
        const p = body.points[0];
        if (body.drawStar) drawStar(ctx, p.x, p.y, body.radius + 4);
        else drawBall(ctx, p.x, p.y, body.radius, body.material);
      } else if (body.kind === 'box') {
        drawBox(ctx, body.corners, body.material);
      } else if (body.kind === 'plank') {
        drawPlank(ctx, body.points[0], body.points[1], body.thickness, body.material);
      } else if (body.kind === 'rope') {
        drawRope(ctx, body.points);
      }
    }
    // Pinned points read as bolts.
    ctx.fillStyle = '#3c3c3c';
    for (const p of world.points) {
      if (p.invMass === 0) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d8d8d8';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      if (p.kind === 'confetti') {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.6);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawDragPreview() {
    const drag = state.drag;
    if (!drag) return;
    const { start, current } = drag;
    const dx = current.x - start.x;
    const dy = current.y - start.y;
    const dist = Math.hypot(dx, dy);
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#222';
    ctx.fillStyle = '#222';
    ctx.setLineDash([6, 4]);
    if (state.tool === 'ball') {
      const r = Math.max(10, Math.min(48, 12 + dist * 0.25));
      ctx.beginPath();
      ctx.arc(start.x, start.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (state.tool === 'box') {
      ctx.strokeRect(start.x, start.y, dx, dy);
    } else if (state.tool === 'plank' || state.tool === 'rope') {
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(current.x, current.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawChallengeMarks() {
    if (state.challenge?.id === 'starfall' && state.star) {
      // The red line the star must fall below.
      ctx.save();
      ctx.strokeStyle = 'rgba(200,40,40,0.8)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(0, 600);
      ctx.lineTo(world.width, 600);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(200,40,40,0.9)';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('STAR LINE — knock the star below here', 16, 592);
      ctx.restore();
    }
    if (state.challenge?.id === 'basket' && state.basket) {
      ctx.save();
      ctx.strokeStyle = 'rgba(60,140,60,0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(state.basket.x, state.basket.y, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function draw() {
    ctx.save();
    if (state.shake > 0) {
      const mag = state.shake * state.shake * 12;
      ctx.translate(rng.range(-mag, mag), rng.range(-mag, mag));
    }
    drawBackground();
    drawChallengeMarks();
    drawWorld();
    drawParticles();
    drawDragPreview();
    ctx.restore();
  }

  return {
    state,
    update,
    draw,
    clearWorld,
    loadPreset,
    startChallenge,
    setTool(id) {
      state.tool = id;
      const tool = TOOLS.find((t) => t.id === id);
      if (ui.hint) ui.hint.textContent = tool ? tool.hint : '';
    },
    setPaused(paused) {
      state.paused = paused;
    },
    setMuted(muted) {
      state.muted = muted;
    },
    setGravity(g) {
      world.gravity = g;
      wakeAll(world);
    },
    setWind(w) {
      world.wind = w;
      wakeAll(world);
    },
  };
}
