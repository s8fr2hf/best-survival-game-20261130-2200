// Emberwood — Survive 3 Days
//
// Entrypoint for the make.fun bounty best-survival-game-20261130-2200.
//
// What this program does, in order:
//   1. Stages a fresh copy of the game (game/) and its screenshots
//      (screenshots/) from beside this file into the output directory.
//   2. Asks the vendored makefun-game library to build the dossier for
//      that staged directory and writes it out as dossier.json.
//   3. Reports the result on stdout, or, when no dossier can be built,
//      explains what is wrong on stderr and exits non-zero.
//
// Only the Node standard library is used. It runs as `node main.ts`
// with no build step, no flags and nothing to install.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

/** The caps the bounty's gate sets for this entry. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** The directory this file lives in: game/ and screenshots/ sit beside it. */
const scriptDir = dirname(fileURLToPath(import.meta.url));

/** Where the staged entry goes: the environment's choice, or /output. */
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

/**
 * Replace `dest`, a directory inside the output directory, with a fresh
 * copy of `src`, so leftovers from an earlier run can never leak into the
 * dossier. A missing source is an error, not an empty copy.
 */
function restage(src: string, dest: string): void {
  rmSync(dest, { recursive: true, force: true });
  cpSync(src, dest, { recursive: true });
}

/** Print what a refused dossier objected to, naming the cap when one is named. */
function reportRefusal(error: DossierError): void {
  console.error('dossier refused:');
  console.error(`  ${error.message}`);
  if (error.limit !== null) {
    console.error(`  (cap: ${error.limit})`);
  }
  console.error('Fix the game or the screenshots and run again.');
}

function main(): number {
  mkdirSync(outputDir, { recursive: true });
  restage(join(scriptDir, 'game'), join(outputDir, 'game'));
  restage(join(scriptDir, 'screenshots'), join(outputDir, 'screenshots'));

  const dossier = buildDossier(outputDir, CAPS);
  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);

  console.log(`dossier written: ${dossierPath} (${dossier.length} bytes)`);
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  if (error instanceof DossierError) {
    reportRefusal(error);
  } else {
    console.error('build failed:');
    console.error(`  ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exitCode = 1;
}
