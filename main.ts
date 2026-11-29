// Wreckyard's hand-in (Node 22, standard library only): copy this entry's
// game/ and screenshots/ beside this file into the output directory and
// write the dossier the judge reads, with the kit's vendored library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output. The program
// refuses loudly — it lists every problem it finds and writes nothing —
// rather than handing in a half-built entry: a missing screenshot, a
// screenshot over the cap, or a dossier the library refuses are all fatal.

import { cpSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The scorer's caps, as this competition's RULES.txt states them.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

// The four renders this entry hands in, in dossier order: the first by
// name is the cover, so the collapse — the game's best moment — leads.
const SHOTS = ['1-collapse.jpg', '2-bridge.jpg', '3-domino.jpg', '4-build.jpg'] as const;

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const problems: string[] = [];
const refuse = (why: string): void => {
  problems.push(why);
};

// --- Pre-flight: refuse before copying anything. ---

const gameDir = join(here, 'game');
if (!existsSync(join(gameDir, 'index.html'))) {
  refuse('game/index.html is missing (the page a browser opens, at game/\'s root)');
}

const shotsDir = join(here, 'screenshots');
for (const name of SHOTS) {
  const path = join(shotsDir, name);
  if (!existsSync(path)) {
    refuse(`screenshots/${name} is missing (take it from game/ in a browser first)`);
    continue;
  }
  const bytes = statSync(path).size;
  if (bytes > CAPS.screenshots.max_bytes) {
    refuse(`screenshots/${name} is ${bytes.toLocaleString('en-US')} bytes (max ${CAPS.screenshots.max_bytes.toLocaleString('en-US')})`);
  }
  const head = readFileSync(path).subarray(0, 3);
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
  if (!isJpeg && !isPng) refuse(`screenshots/${name} is neither a PNG nor a JPEG`);
}
if (problems.length > 0) {
  console.error(['main.ts: refusing to hand in Wreckyard:', ...problems.map((p) => `  - ${p}`)].join('\n'));
  process.exit(1);
}

// --- Copy and write the dossier. ---

mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

let dossier: Uint8Array;
try {
  dossier = buildDossier(out, CAPS);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: the library refuses this entry: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(
  `main.ts: handed in Wreckyard: game/ + ${SHOTS.length} screenshots + dossier.json (${dossier.byteLength.toLocaleString('en-US')} bytes) -> ${out}`,
);
