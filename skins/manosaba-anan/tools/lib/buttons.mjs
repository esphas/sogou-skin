import fs from 'node:fs/promises';
import { decode, encode } from '../../../../scripts/lib/png.mjs';
import { crc32 } from '../../../../scripts/lib/archive.mjs';

const masters = new URL('../../art/production/buttons/masters/', import.meta.url);
const glyphs = { cn: 'cn', en: 'en', a: 'caps', half: 'half', full: 'full', jian: 'jian', fan: 'fan', more: 'more' };

function readMaster(bytes, label, inset) {
  const image = decode(bytes);
  if (image.width !== 240 || image.height !== 240) {
    throw Error(label + ': expected 240x240');
  }
  for (let y = 0; y < 240; y++) {
    for (let x = 0; x < 240; x++) {
      if ((x < inset || x >= 240 - inset || y < inset || y >= 240 - inset) && image.pixels[(y * 240 + x) * 4 + 3]) {
        throw Error(label + (inset === 8 ? ': outer 8px must be transparent' : ': glyph must fit central 128x128 square'));
      }
    }
  }
  return image.pixels;
}

function encodeSrgb(pixels) {
  const bytes = encode(60, 60, pixels);
  const srgb = Buffer.alloc(13);
  srgb.writeUInt32BE(1, 0);
  srgb.write('sRGB', 4);
  srgb[8] = 0; // Perceptual rendering intent.
  srgb.writeUInt32BE(crc32(srgb.subarray(4, 9)), 9);
  return Buffer.concat([bytes.subarray(0, 33), srgb, bytes.subarray(33)]);
}

export function composeButton(baseBytes, glyphBytes) {
  const base = readMaster(baseBytes, 'Button base', 8);
  const glyph = readMaster(glyphBytes, 'Button glyph', 56);
  const pixels = Buffer.alloc(60 * 60 * 4);
  for (let y = 0; y < 60; y++) {
    for (let x = 0; x < 60; x++) {
      let alpha = 0;
      const color = [0, 0, 0];
      for (let dy = 0; dy < 4; dy++) {
        for (let dx = 0; dx < 4; dx++) {
          const src = ((y * 4 + dy) * 240 + x * 4 + dx) * 4;
          const foregroundAlpha = glyph[src + 3] / 255;
          const backgroundAlpha = base[src + 3] / 255 * (1 - foregroundAlpha);
          alpha += foregroundAlpha + backgroundAlpha;
          for (let c = 0; c < 3; c++) {
            color[c] += glyph[src + c] * foregroundAlpha + base[src + c] * backgroundAlpha;
          }
        }
      }
      const dst = (y * 60 + x) * 4;
      pixels[dst + 3] = Math.round(alpha * 255 / 16);
      // Keep RGB zero when the rounded output alpha is zero.
      if (pixels[dst + 3]) {
        for (let c = 0; c < 3; c++) pixels[dst + c] = Math.round(color[c] / alpha);
      }
    }
  }
  return encodeSrgb(pixels);
}

export async function loadButtonAssets() {
  const base = await fs.readFile(new URL('btn_bg.png', masters));
  return new Map(await Promise.all(Object.entries(glyphs).map(async ([state, name]) => {
    const glyph = await fs.readFile(new URL('glyph_' + name + '.png', masters));
    return ['status_html/assets/button-' + state + '.png', composeButton(base, glyph)];
  })));
}
