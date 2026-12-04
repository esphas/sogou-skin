import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../../skin/status_html/scenes.js';
import '../../skin/status_html/animation.js';
import '../../skin/status_html/state.js';
import { decode, paintHalf } from '../../../../scripts/lib/png.mjs';
import { assets, picture } from './assets.mjs';
import { loadButtonAssets } from './buttons.mjs';
import {
  composeMergedH1,
  composeMergedV1,
  composePagerAssets,
  composeSplitV2Candidate,
  candidatePreview,
  statusPreview,
  validateSplitAsset
} from './candidate.mjs';
import { geometry, geometryScript, cropFrame } from './geometry.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const frameRoot = path.resolve(root, 'art/production/frames');
export const candidateDir = path.resolve(root, 'art/production/candidate');
export const splitArtDir = path.resolve(candidateDir, 'split');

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

async function readBowMasters() {
  const decorDir = path.join(candidateDir, 'decor');
  const [bowWhite, bowPolka, bowNavy] = await Promise.all([
    fs.readFile(path.join(decorDir, 'bow_white_master.png')),
    fs.readFile(path.join(decorDir, 'bow_polka_master.png')),
    fs.readFile(path.join(decorDir, 'bow_navy_star_master.png'))
  ]);
  return { bowWhite, bowPolka, bowNavy };
}

export async function candidateBackground(variant = 'h1') {
  const spiral = await fs.readFile(path.join(candidateDir, 'candidate_spiral_tile_master.png'));
  if (variant === 'h1' || variant === 'v1') {
    const [cover, paper, bows] = await Promise.all([
      fs.readFile(path.join(candidateDir, 'layers/01_cover.png')),
      fs.readFile(path.join(candidateDir, 'layers/02_paper.png')),
      readBowMasters()
    ]);
    return variant === 'h1'
      ? composeMergedH1({ cover, paper, spiral, ...bows })
      : composeMergedV1({ cover, paper, spiral, ...bows });
  }
  if (variant === 'v2') {
    const [cover, paper, bows] = await Promise.all([
      fs.readFile(path.join(splitArtDir, 'layers/candidate_single_cover.png')),
      fs.readFile(path.join(splitArtDir, 'layers/candidate_single_paper.png')),
      readBowMasters()
    ]);
    return composeSplitV2Candidate({ cover, paper, spiral, ...bows });
  }
  throw Error('Unknown candidate background variant: ' + variant);
}

export async function splitBackground(kind) {
  if (kind === 'pinyin') {
    const bytes = await fs.readFile(path.join(splitArtDir, 'pinyin_single.png'));
    return validateSplitAsset(bytes, 136, 128, 'Split pinyin background');
  }
  if (kind === 'candidate') {
    const bytes = await fs.readFile(path.join(splitArtDir, 'candidate_single.png'));
    return validateSplitAsset(bytes, 72, 64, 'Split candidate background');
  }
  throw Error('Unknown split background kind: ' + kind);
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
      const decorPath = path.join(candidateDir, 'decor', name);
      files.set(role + '_html/decor/' + name, await fs.readFile(decorPath));
    }
  }
}

export function pagerAssets() {
  return composePagerAssets();
}

async function addGeneratedAssets(files) {
  for (const [name, bytes] of assets()) {
    files.set(name, bytes);
  }
  for (const [name, bytes] of pagerAssets()) {
    files.set(name, bytes);
  }
  for (const [name, bytes] of await loadButtonAssets()) {
    files.set(name, bytes);
  }
  const [h1, v1, v2, pinyinSingle, candidateSingle] = await Promise.all([
    candidateBackground('h1'),
    candidateBackground('v1'),
    candidateBackground('v2'),
    splitBackground('pinyin'),
    splitBackground('candidate')
  ]);
  files.set('candidate-h1.png', h1);
  files.set('candidate-v1.png', v1);
  files.set('candidate-v2.png', v2);
  files.set('pinyin-single.png', pinyinSingle);
  files.set('candidate-single.png', candidateSingle);
  files.set(
    'candidate-preview.png',
    candidatePreview(files.get('candidate_html/frames/rest_00.png'))
  );

  const idleBytes = files.get('status_html/frames/status_idle.png');
  const idle = decode(idleBytes);
  files.set('status.png', statusPreview(idleBytes));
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
