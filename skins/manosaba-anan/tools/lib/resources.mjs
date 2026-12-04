import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../../skin/status_html/scenes.js';
import '../../skin/status_html/animation.js';
import '../../skin/status_html/state.js';
import { decode, paintHalf } from '../../../../scripts/lib/png.mjs';
import { assets, picture } from './assets.mjs';
import { composeCandidate, candidatePreview } from './candidate.mjs';
import { geometry, geometryScript, cropFrame } from './geometry.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const frameRoot = path.resolve(root, 'art/production/frames');
export const candidateArt = path.resolve(
  root,
  'art/production/candidate/candidate_notebook_shared.png'
);

export const frameNames = globalThis.SkinScenes.frames;
export const candidateFrameNames = globalThis.SkinScenes.candidateFrames;
export const candidateSharedFiles = [
  'scenes.js',
  'animation.js',
  'state.js',
  'bridge.js',
  'renderer.js',
  'scene.css'
];

export async function candidateBackground() {
  const [background, tile] = await Promise.all([
    fs.readFile(candidateArt),
    fs.readFile(path.join(path.dirname(candidateArt), 'candidate_spiral_tile.png'))
  ]);
  return composeCandidate(background, tile);
}

function encodeSkinIni(bytes) {
  const text = bytes.toString('utf8').replace(/^\uFEFF/, '');
  if (/certificateh5\s*=/i.test(text)) {
    throw Error('Unexpected certificate');
  }
  return Buffer.from('\uFEFF' + text.replace(/\r?\n/g, '\r\n'), 'utf16le');
}

async function collectSkin(files, directory = path.join(root, 'skin')) {
  const source = path.join(root, 'skin');
  // Preserve traversal/insertion order so ZIP output remains deterministic.
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    const name = path.relative(source, file).split(path.sep).join('/');
    if (entry.isSymbolicLink()) {
      throw Error('Symlink not allowed: ' + name);
    }
    if (entry.isDirectory()) {
      await collectSkin(files, file);
    } else {
      const bytes = await fs.readFile(file);
      files.set(name, name === 'skin.ini' ? encodeSkinIni(bytes) : bytes);
    }
  }
}

async function collectFrames(files) {
  for (const name of frameNames) {
    const bytes = await fs.readFile(path.join(frameRoot, name));
    const image = decode(bytes);
    if (image.width !== 512 || image.height !== 384) {
      throw Error(name + ': expected 512x384');
    }
    files.set('status_html/frames/' + name, cropFrame(bytes, 'status'));
    if (candidateFrameNames.includes(name)) {
      files.set('candidate_html/frames/' + name, cropFrame(bytes, 'candidate'));
    }
  }

  // Each role has a fixed crop; behavior and rendering code are shared.
  for (const name of candidateSharedFiles) {
    files.set('candidate_html/' + name, files.get('status_html/' + name));
  }

  for (const role of ['status', 'candidate']) {
    files.set(role + '_html/geometry.js', geometryScript(role));
    for (const name of globalThis.SkinScenes.decorAssets) {
      const decorPath = path.join(path.dirname(candidateArt), 'decor', name);
      files.set(role + '_html/decor/' + name, await fs.readFile(decorPath));
    }
  }
}

async function addGeneratedAssets(files) {
  for (const [name, bytes] of assets()) {
    files.set(name, bytes);
  }
  files.set('candidate-shared.png', await candidateBackground());
  files.set('candidate-preview.png', candidatePreview(files.get('candidate_html/frames/rest_00.png')));

  const idle = decode(files.get('status_html/frames/status_idle.png'));
  const status = geometry.status;
  files.set(
    'status.png',
    picture(status.width, status.height, (p) => paintHalf(p, idle, status.left, status.top))
  );
  files.set(
    'preview.png',
    picture(360, 240, (p) => {
      const background = [246, 242, 252];
      p.rect(0, 0, 360, 240, background);
      paintHalf(p, idle, 106, 12, background);
    })
  );
}

export async function prepare() {
  const files = new Map();
  await collectSkin(files);
  await collectFrames(files);
  await addGeneratedAssets(files);
  return files;
}
