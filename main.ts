// main.ts — Seasonfall Garden hand-in program for Node 22 (standard library
// only, no install step). It stages the playable game and its screenshots
// into the output directory, then writes the dossier the judge reads, built
// by the vendored make.fun library. The game itself is static files under
// game/ booting from game/src/main.js; this program only packages them, so
// both grader runs produce byte-identical output.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath as pathFromUrl } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = dirname(pathFromUrl(import.meta.url));
const outDir = resolve(repoDir, process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// Gate limits for this bounty: dossier text 160 KiB, at most 4 screenshots
// of 256 KiB each, game/ at most 993 entries (the platform's 1,000-entry
// output cap minus screenshots and dossier.json), 48 MiB, 1,000-byte paths.
const caps: DossierCaps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

// Replace one staged tree wholesale so stale files can never linger in the
// output and the dossier always describes exactly what was handed in.
function stageTree(name: string): void {
  const target = join(outDir, name);
  rmSync(target, { recursive: true, force: true });
  cpSync(join(repoDir, name), target, { recursive: true });
}

mkdirSync(outDir, { recursive: true });
stageTree('game');
stageTree('screenshots');

const dossierBytes = buildDossier(outDir, caps);
writeFileSync(join(outDir, 'dossier.json'), dossierBytes);
console.log(`Seasonfall Garden: dossier.json written (${dossierBytes.length} bytes)`);
