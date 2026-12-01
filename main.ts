// main.ts — SEASONFALL GARDEN hand-in (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR locally) and writes
// dossier.json with the kit's buildDossier, so the judge reads exactly the
// screenshots and source outline of the game in this repository.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: a screenshot over 256 KiB, more than four of them, or a
// game/ tree past its file and byte budgets must refuse here, where the
// maker can still read why, instead of failing silently in the grader.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function localRefusals(): string[] {
  const found: string[] = [];
  const shotsDir = join(out, 'screenshots');
  const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  if (shots.length < 3) found.push(`screenshots/ holds ${shots.length} image(s); 3 or 4 are required`);
  if (shots.length > 4) found.push(`screenshots/ holds ${shots.length} images; at most 4 are allowed`);
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > 262144) found.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
  }
  if (!existsSync(join(out, 'game', 'index.html'))) found.push('game/index.html is missing');
  return found;
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const lines = localRefusals();
  console.error('main.ts: no dossier.json written: buildDossier refuses this entry');
  for (const line of lines) console.error(`  ${line}`);
  console.error(`  (${err.message})`);
  process.exitCode = 1;
}
