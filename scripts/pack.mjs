// Packs the npm tarball with the README. Run it after `npm run build-piece <folder>` in the Activepieces monorepo.
// The Activepieces bundler prunes dist/ to package.json, src/index.js and src/i18n, so the npm page would have no
// README. This copies README.md and LICENSE into dist/ (npm always ships both) and packs again from there.
//   node scripts/pack.mjs             # writes dist/<name>-<version>.tgz
//   node scripts/pack.mjs --dry-run   # lists the files only
// Publish from dist/ afterwards (cd dist && npm publish) so the registry gets the same files.
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pieceDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(pieceDir, 'dist');
const distManifest = join(distDir, 'package.json');

if (!existsSync(distManifest) || !Array.isArray(JSON.parse(readFileSync(distManifest, 'utf8')).files)) {
  console.error('dist/ is not a built piece yet. Run `npm run build-piece <folder>` in the Activepieces monorepo first.');
  process.exit(1);
}
for (const file of ['README.md', 'LICENSE']) {
  copyFileSync(join(pieceDir, file), join(distDir, file));
}

const args = ['pack', '--json', ...process.argv.slice(2).filter((a) => a === '--dry-run')];
const [packed] = JSON.parse(execFileSync('npm', args, { cwd: distDir, encoding: 'utf8' }));
const files = packed.files.map((f) => f.path).sort();
console.log(`${packed.filename}${args.includes('--dry-run') ? ' (dry run)' : ''}`);
for (const f of files) console.log(`  ${f}`);
for (const required of ['README.md', 'LICENSE', 'package.json', 'src/index.js']) {
  if (!files.includes(required)) {
    console.error(`${required} is missing from the tarball.`);
    process.exit(1);
  }
}
