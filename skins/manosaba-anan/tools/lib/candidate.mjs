import { decode, encode } from '../../../../scripts/lib/png.mjs';
import { picture } from './assets.mjs';
import { geometry } from './geometry.mjs';

export function composeCandidate(backgroundBytes, tileBytes) {
  const bg = decode(backgroundBytes);
  const tile = decode(tileBytes);
  if (bg.width !== 136 || bg.height !== 128) {
    throw Error('Candidate background must be 136x128 RGBA8');
  }
  if (tile.width !== 16 || tile.height !== 16) {
    throw Error('Spiral tile must be 16x16 RGBA8');
  }

  const pixels = Buffer.from(bg.pixels);
  // Preserve the 16px phase in the native repeat strip x=[40,56).
  for (const left of [8, 24, 40]) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const src = (y * 16 + x) * 4;
        const dst = ((y + 42) * 136 + left + x) * 4;
        const sa = tile.pixels[src + 3] / 255;
        if (!sa) continue;

        const da = pixels[dst + 3] / 255;
        const outAlpha = sa + da * (1 - sa);
        for (let c = 0; c < 3; c++) {
          pixels[dst + c] = Math.round(
            (tile.pixels[src + c] * sa + pixels[dst + c] * da * (1 - sa)) / outAlpha
          );
        }
        pixels[dst + 3] = Math.round(outAlpha * 255);
      }
    }
  }
  return encode(bg.width, bg.height, pixels);
}

export function candidatePreview(frameBytes) {
  const src = decode(frameBytes);
  const spec = geometry.candidate;
  if (src.width !== spec.frameWidth || src.height !== spec.frameHeight) {
    throw Error('Candidate frame must match cropped geometry');
  }

  // Integrate alpha over each destination pixel, including fractional placement.
  return picture(spec.width, spec.height, (p) => {
    for (let y = 0; y < spec.height; y++) {
      for (let x = 0; x < spec.width; x++) {
        const x0 = (x - spec.left) / spec.scale;
        const x1 = (x + 1 - spec.left) / spec.scale;
        const y0 = (y - spec.top) / spec.scale;
        const y1 = (y + 1 - spec.top) / spec.scale;
        let alpha = 0;
        let r = 0;
        let g = 0;
        let b = 0;

        for (let sy = Math.max(0, Math.floor(y0)); sy < Math.min(src.height, Math.ceil(y1)); sy++) {
          for (let sx = Math.max(0, Math.floor(x0)); sx < Math.min(src.width, Math.ceil(x1)); sx++) {
            const weight =
              (Math.min(sx + 1, x1) - Math.max(sx, x0)) *
              (Math.min(sy + 1, y1) - Math.max(sy, y0));
            const offset = (sy * src.width + sx) * 4;
            const a = src.pixels[offset + 3] * weight;
            alpha += a;
            r += src.pixels[offset] * a;
            g += src.pixels[offset + 1] * a;
            b += src.pixels[offset + 2] * a;
          }
        }

        const color = alpha
          ? [
              Math.round(r / alpha),
              Math.round(g / alpha),
              Math.round(b / alpha),
              Math.round(alpha * spec.scale * spec.scale)
            ]
          : [0, 0, 0, 0];
        p.pixel(x, y, color);
      }
    }
  });
}
