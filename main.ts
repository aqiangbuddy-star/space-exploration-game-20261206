import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function packageEntry(): void {
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  const outRoot = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const gameSrc = join(repoRoot, 'game');
  const shotsSrc = join(repoRoot, 'screenshots');

  mkdirSync(outRoot, { recursive: true });
  cpSync(gameSrc, join(outRoot, 'game'), { recursive: true });

  const shotsDest = join(outRoot, 'screenshots');
  mkdirSync(shotsDest, { recursive: true });
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, shotsDest, { recursive: true });
  }

  try {
    const dossierPayload = buildDossier(outRoot, DOSSIER_CAPS);
    writeFileSync(join(outRoot, 'dossier.json'), dossierPayload);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`[dossier refused] ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

packageEntry();
