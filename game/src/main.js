// Wreckyard's entry point: build the world, wire the toolbar, run the
// loop. Two modes: interactive play, and shot mode for the screenshots
// (?shot=tower|bridge|domino|build&seed=7) which builds a scene, steps
// the simulation a fixed number of frames, draws once and stops — so a
// screenshot is the same picture every time it is taken.
import { createWorld } from './physics.js';
import { createSandbox, TOOLS, PRESETS, CHALLENGES } from './sandbox.js';
import { buildBasket, buildBridge, buildCatapult, buildDomino, buildPyramid, buildTower, buildWreckingBall } from './presets.js';
import { makeRng } from './rng.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const rng = makeRng(seed);
const world = createWorld({ width: 1280, height: 800, groundY: 760 });
const ui = {
  score: document.getElementById('score'),
  bodies: document.getElementById('bodies'),
  status: document.getElementById('status'),
  hint: document.getElementById('hint'),
};
const sandbox = createSandbox(canvas, world, rng, ui);

const DT = 1 / 60;

// Shot scenes: each builds a scene and says how many fixed steps to
// run before the picture, so the scene is caught mid-action.
const SHOTS = {
  tower: {
    steps: 35,
    build() {
      buildTower(world, 880, 6);
      buildWreckingBall(world);
    },
  },
  bridge: {
    steps: 60,
    build() {
      buildBridge(world);
    },
  },
  domino: {
    steps: 165,
    build() {
      buildDomino(world, 360);
    },
  },
  build: {
    steps: 25,
    build() {
      buildPyramid(world, 920);
      buildCatapult(world);
    },
  },
};

function wireToolbar() {
  const toolbar = document.getElementById('toolbar');
  for (const tool of TOOLS) {
    const button = document.createElement('button');
    button.className = 'tool';
    button.dataset.tool = tool.id;
    button.textContent = tool.label;
    button.title = tool.hint;
    button.addEventListener('click', () => {
      sandbox.setTool(tool.id);
      toolbar.querySelectorAll('.tool').forEach((b) => b.classList.toggle('active', b === button));
    });
    if (tool.id === 'ball') button.classList.add('active');
    toolbar.appendChild(button);
  }
  const presets = document.getElementById('presets');
  for (const preset of PRESETS) {
    const button = document.createElement('button');
    button.className = 'preset';
    button.textContent = preset.label;
    button.addEventListener('click', () => sandbox.loadPreset(preset.id));
    presets.appendChild(button);
  }
  const challenges = document.getElementById('challenges');
  for (const challenge of CHALLENGES) {
    const button = document.createElement('button');
    button.className = 'challenge';
    button.textContent = challenge.label;
    button.title = challenge.goal;
    button.addEventListener('click', () => sandbox.startChallenge(challenge.id));
    challenges.appendChild(button);
  }
  document.getElementById('pauseBtn').addEventListener('click', (e) => {
    const paused = !sandbox.state.paused;
    sandbox.setPaused(paused);
    e.target.textContent = paused ? 'Resume' : 'Pause';
  });
  document.getElementById('clearBtn').addEventListener('click', () => sandbox.clearWorld());
  document.getElementById('muteBtn').addEventListener('click', (e) => {
    const muted = !sandbox.state.muted;
    sandbox.setMuted(muted);
    e.target.textContent = muted ? 'Unmute' : 'Mute';
  });
  const gravity = document.getElementById('gravity');
  gravity.addEventListener('input', () => {
    sandbox.setGravity(Number(gravity.value));
    document.getElementById('gravityVal').textContent = `${Math.round(Number(gravity.value) / 15)}%`;
  });
  const wind = document.getElementById('wind');
  wind.addEventListener('input', () => {
    sandbox.setWind(Number(wind.value));
    document.getElementById('windVal').textContent = wind.value;
  });
  sandbox.setTool('ball');
}

wireToolbar();

const shot = params.get('shot');
if (shot && SHOTS[shot]) {
  // Shot mode: build, step, draw once, stop. The title tells the
  // screenshot script the picture is ready.
  sandbox.setTool('ball');
  SHOTS[shot].build();
  for (let i = 0; i < SHOTS[shot].steps; i++) sandbox.update(DT);
  sandbox.draw();
  document.title = 'shot-ready';
} else {
  // Interactive play: fixed-step loop, at most three steps a frame.
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    acc += Math.min(100, now - last) / 1000;
    last = now;
    let n = 0;
    while (acc >= DT && n < 3) {
      sandbox.update(DT);
      acc -= DT;
      n++;
    }
    if (n === 3) acc = 0;
    sandbox.draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// For debugging from the console and the playtest script.
window.__wreckyard = { world, sandbox, rng };
