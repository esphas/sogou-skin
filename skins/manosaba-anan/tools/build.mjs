import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { zip } from '../../../scripts/lib/archive.mjs';
import { prepare, root } from './lib/resources.mjs';

const windowsScriptsDir = fileURLToPath(new URL('../../../scripts/windows/', import.meta.url));
const releaseScripts = ['enable-h5-dev-mode.cmd', 'disable-h5-dev-mode.cmd'];

const files = await prepare();
const outDir = path.join(root, 'dist');
const entries = [...files].map(([name, data]) => ({ name, data }));
const packageFile = path.join(outDir, 'Anan-H5.ssf');
const bytes = zip(entries);

await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(packageFile, bytes);

for (const name of releaseScripts) {
  await fs.copyFile(path.join(windowsScriptsDir, name), path.join(outDir, name));
}

const manifest = {
  format: 'ZIP .ssf; unsigned H5',
  sha256: createHash('sha256').update(bytes).digest('hex'),
  files: entries.map((entry) => ({ name: entry.name, bytes: entry.data.length })),
  companionScripts: releaseScripts,
  nativeValidation: 'Requires developer mode; see ../../README.md.'
};
await fs.writeFile(
  path.join(outDir, 'anan-build-manifest.json'),
  JSON.stringify(manifest, null, 2)
);

console.log(
  `Built ${packageFile} (${bytes.length} bytes) with ${releaseScripts.join(', ')}. Developer mode is required for native use.`
);
