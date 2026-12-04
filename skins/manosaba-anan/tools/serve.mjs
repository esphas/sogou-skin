import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  root,
  frameRoot,
  frameNames,
  candidateFrameNames,
  candidateSharedFiles,
  candidateBackground,
  pagerAssets,
  splitBackground
} from './lib/resources.mjs';
import { assets } from './lib/assets.mjs';
import { loadButtonAssets } from './lib/buttons.mjs';
import { geometryScript, cropFrame } from './lib/geometry.mjs';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const generatedAssets = new Map([...assets(), ...pagerAssets(), ...await loadButtonAssets()]);
const frameRoutes = [
  ['/skin/candidate_html/frames/', new Set(candidateFrameNames)],
  ['/skin/status_html/frames/', new Set(frameNames)]
];
const sharedScriptRoutes = new Map(
  candidateSharedFiles.map((name) => [
    '/skin/candidate_html/' + name,
    path.join(root, 'skin/status_html', name)
  ])
);

function reject(status) {
  throw Object.assign(new Error('Unavailable'), { status });
}

async function readResource(name) {
  for (const role of ['status', 'candidate']) {
    if (name === `/skin/${role}_html/geometry.js`) {
      return geometryScript(role);
    }
    const decorPrefix = `/skin/${role}_html/decor/`;
    if (name.startsWith(decorPrefix)) {
      const asset = name.slice(decorPrefix.length);
      if (!globalThis.SkinScenes.decorAssets.includes(asset)) reject(404);
      return fs.readFile(path.resolve(root, 'art/production/candidate/decor', asset));
    }
  }

  if (name === '/skin/candidate-h1.png') {
    return candidateBackground('h1');
  }
  if (name === '/skin/candidate-v1.png') {
    return candidateBackground('v1');
  }
  if (name === '/skin/candidate-v2.png') {
    return candidateBackground('v2');
  }
  if (name === '/skin/pinyin-single.png') {
    return splitBackground('pinyin');
  }
  if (name === '/skin/candidate-single.png') {
    return splitBackground('candidate');
  }
  if (sharedScriptRoutes.has(name)) {
    return fs.readFile(sharedScriptRoutes.get(name));
  }

  for (const [prefix, allowed] of frameRoutes) {
    if (!name.startsWith(prefix)) continue;
    const frame = name.slice(prefix.length);
    if (!allowed.has(frame)) reject(404);
    const role = prefix.includes('candidate_html') ? 'candidate' : 'status';
    return cropFrame(await fs.readFile(path.join(frameRoot, frame)), role);
  }

  const assetName = name.slice('/skin/'.length);
  if (name.startsWith('/skin/') && generatedAssets.has(assetName)) {
    return generatedAssets.get(assetName);
  }

  const base = path.join(root, name.startsWith('/skin/') ? 'skin' : 'preview');
  const file = await fs.realpath(path.resolve(root, '.' + name));
  // Check the resolved target as well as the URL so symlinks cannot escape.
  if (!file.startsWith(base + path.sep)) reject(403);
  return fs.readFile(file);
}

const server = http.createServer(async (req, res) => {
  try {
    let name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (name === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (name === '/') name = '/preview/index.html';
    if (!name.startsWith('/skin/') && !name.startsWith('/preview/')) reject(404);
    if (
      name.includes('\\') ||
      name.includes(':') ||
      name.split('/').some((part) => part === '..' || part === '.')
    ) {
      reject(403);
    }

    const bytes = await readResource(name);
    res.writeHead(200, {
      'Content-Type': CONTENT_TYPES[path.extname(name)] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(bytes);
  } catch (error) {
    res.writeHead(error.status || (error.code === 'ENOENT' ? 404 : 400));
    res.end(error.status ? undefined : 'Unavailable');
  }
});

const port = Number(process.env.PORT ?? process.argv[2] ?? 4174);
server.listen(port, '127.0.0.1', () => {
  console.log('Preview: http://127.0.0.1:' + server.address().port);
});
