import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { zip } from '../../../scripts/lib/archive.mjs';
import { prepare, root } from './lib/resources.mjs';

const windowsScriptsDir = fileURLToPath(new URL('../../../scripts/windows/', import.meta.url));
const releaseCompanions = ['安装说明.txt', 'enable-h5-dev-mode.cmd', 'disable-h5-dev-mode.cmd'];
const packageName = 'Manosaba-Anan.ssf';
const releaseArchiveName = 'Manosaba-Anan.zip';

const files = await prepare();
const outDir = path.join(root, 'dist');
const entries = [...files].map(([name, data]) => ({ name, data }));
const packageFile = path.join(outDir, packageName);
const bytes = zip(entries);

await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(packageFile, bytes);

const companionData = [];
for (const name of releaseCompanions) {
  const data = await fs.readFile(path.join(windowsScriptsDir, name));
  await fs.writeFile(path.join(outDir, name), data);
  companionData.push({ name, data });
}

const releaseEntries = [{ name: packageName, data: bytes }, ...companionData];
const releaseArchiveFile = path.join(outDir, releaseArchiveName);
const releaseArchiveBytes = zip(releaseEntries, { compress: true });
await fs.writeFile(releaseArchiveFile, releaseArchiveBytes);

const manifest = {
  version: '1.0',
  format: 'ZIP .ssf; unsigned H5',
  sha256: createHash('sha256').update(bytes).digest('hex'),
  files: entries.map((entry) => ({ name: entry.name, bytes: entry.data.length })),
  companionFiles: releaseCompanions,
  releaseArchive: {
    name: releaseArchiveName,
    bytes: releaseArchiveBytes.length,
    sha256: createHash('sha256').update(releaseArchiveBytes).digest('hex'),
    entries: releaseEntries.map((entry) => ({ name: entry.name, bytes: entry.data.length }))
  },
  nativeValidation: 'Requires developer mode; see ../../README.md.'
};
await fs.writeFile(
  path.join(outDir, 'build-manifest.json'),
  JSON.stringify(manifest, null, 2)
);

console.log(
  `Built ${packageFile} (${bytes.length} bytes) and ${releaseArchiveFile} (${releaseArchiveBytes.length} bytes) with ${releaseCompanions.join(', ')}. Developer mode is required for native use.`
);
