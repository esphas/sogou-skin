import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { prepare, root, frameRoot } from './lib/resources.mjs';

const files = await prepare();
const outDir = path.join(root, 'stage');
await fs.rm(outDir, { recursive: true, force: true });

for (const [name, bytes] of files) {
  const file = path.join(outDir, name);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, bytes);
}

const manifest = {
  name: '夏目安安',
  sourceFrames: frameRoot,
  generatedAt: new Date().toISOString(),
  format: 'open folder, unsigned H5',
  files: [...files].map(([name, bytes]) => ({
    name,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex')
  }))
};
await fs.writeFile(path.join(outDir, 'stage-manifest.json'), JSON.stringify(manifest, null, 2));

console.log(`Prepared ${files.size} files in ${outDir}; no archive created.`);
