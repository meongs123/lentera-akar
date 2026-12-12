// Lentera Akar — entrypoint for make.fun's "Make the best maze game"
// bounty (Node 22, standard library only).
//
// The game itself is the game/ folder beside this file: static files a
// desktop browser opens offline (game/index.html plus classic scripts and
// a vendored, minified Three.js — no CDN, no network request at runtime).
// Guide a firefly lantern through mossy root channels without touching
// the live brass rails: drag with the mouse or steer with WASD on one
// inertia physics, brake before corners, spend Getah Pelindung to cross
// arc gates, light checkpoints, and reach the dawn gate against par.
// Five handcrafted levels, a fog-of-war minimap that fills as you go,
// and a run timed to a tenth of a second.
//
// This program hands the entry in: it copies game/ and screenshots/ to
// the output directory and writes dossier.json there with the vendored
// make.fun library. It only copies — no build step, nothing writes back
// into the repository, so it runs cleanly in a read-only checkout.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it by opening game/index.html in a desktop browser.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Caps are the kit starter's scorer caps verbatim: only text_max_bytes
// shapes dossier.json bytes; the rest refuse an entry the scorer would
// refuse anyway (more than 4 screenshots or one over 256 KiB, more than
// 993 entries in game/, over 48 MiB of game files, a path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Lentera Akar dossier written to', join(out, 'dossier.json'));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
