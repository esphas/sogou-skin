import { decode, encode } from '../../../../scripts/lib/png.mjs';
import { picture } from './assets.mjs';
import { geometry } from './geometry.mjs';

function alphaOver(dst, dstOffset, sr, sg, sb, sa) {
  if (sa <= 0) return;
  const da = dst[dstOffset + 3] / 255;
  const outAlpha = sa + da * (1 - sa);
  if (outAlpha <= 0) return;
  const dr = dst[dstOffset];
  const dg = dst[dstOffset + 1];
  const db = dst[dstOffset + 2];
  dst[dstOffset] = Math.round((sr * sa + dr * da * (1 - sa)) / outAlpha);
  dst[dstOffset + 1] = Math.round((sg * sa + dg * da * (1 - sa)) / outAlpha);
  dst[dstOffset + 2] = Math.round((sb * sa + db * da * (1 - sa)) / outAlpha);
  dst[dstOffset + 3] = Math.round(outAlpha * 255);
}

function createSurface(width, height) {
  return { width, height, pixels: Buffer.alloc(width * height * 4) };
}

function copyBand(dst, src, srcY, srcH, dstY, dstH) {
  const width = Math.min(dst.width, src.width);
  for (let y = 0; y < dstH; y++) {
    const sy = srcY + Math.min(srcH - 1, Math.floor((y * srcH) / dstH));
    for (let x = 0; x < width; x++) {
      const sOff = (sy * src.width + x) * 4;
      const dOff = ((dstY + y) * dst.width + x) * 4;
      const sa = src.pixels[sOff + 3] / 255;
      if (!sa) continue;
      alphaOver(dst.pixels, dOff, src.pixels[sOff], src.pixels[sOff + 1], src.pixels[sOff + 2], sa);
    }
  }
}

function samplePremulBilinear(src, sx, sy) {
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;
  let pr = 0;
  let pg = 0;
  let pb = 0;
  let pa = 0;

  for (let dy = 0; dy <= 1; dy++) {
    const wy = dy === 0 ? 1 - fy : fy;
    const py = y0 + dy;
    if (py < 0 || py >= src.height) continue;
    for (let dx = 0; dx <= 1; dx++) {
      const wx = dx === 0 ? 1 - fx : fx;
      const px = x0 + dx;
      if (px < 0 || px >= src.width) continue;
      const w = wx * wy;
      const off = (py * src.width + px) * 4;
      const a = (src.pixels[off + 3] / 255) * w;
      pa += a;
      pr += src.pixels[off] * a;
      pg += src.pixels[off + 1] * a;
      pb += src.pixels[off + 2] * a;
    }
  }
  if (pa <= 0) return null;
  return [pr / pa, pg / pa, pb / pa, pa];
}

function drawTransformed(dst, src, cx, cy, targetW, targetH, angleDeg) {
  const rad = (-angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = targetW / 2;
  const halfH = targetH / 2;
  const reach = Math.ceil(Math.hypot(halfW, halfH)) + 2;
  const minX = Math.max(0, Math.floor(cx - reach));
  const maxX = Math.min(dst.width - 1, Math.ceil(cx + reach));
  const minY = Math.max(0, Math.floor(cy - reach));
  const maxY = Math.min(dst.height - 1, Math.ceil(cy + reach));

  for (let y = minY; y <= maxY; y++) {
    const dy = y + 0.5 - cy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - cx;
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      if (lx < -halfW || lx > halfW || ly < -halfH || ly > halfH) continue;
      const sx = ((lx + halfW) / targetW) * src.width - 0.5;
      const sy = ((ly + halfH) / targetH) * src.height - 0.5;
      const sample = samplePremulBilinear(src, sx, sy);
      if (!sample) continue;
      alphaOver(dst.pixels, (y * dst.width + x) * 4, sample[0], sample[1], sample[2], sample[3]);
    }
  }
}

function downsample4x(src) {
  const width = src.width / 4;
  const height = src.height / 4;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let pr = 0;
      let pg = 0;
      let pb = 0;
      let pa = 0;
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const off = ((y * 4 + sy) * src.width + (x * 4 + sx)) * 4;
          const a = src.pixels[off + 3] / 255;
          pa += a;
          pr += src.pixels[off] * a;
          pg += src.pixels[off + 1] * a;
          pb += src.pixels[off + 2] * a;
        }
      }
      if (pa > 0) {
        const dOff = (y * width + x) * 4;
        pixels[dOff] = Math.round(pr / pa);
        pixels[dOff + 1] = Math.round(pg / pa);
        pixels[dOff + 2] = Math.round(pb / pa);
        pixels[dOff + 3] = Math.round((pa / 16) * 255);
      }
    }
  }
  return encode(width, height, pixels);
}

function drawSpirals4x(dst, spiralMaster, topY) {
  // Omit x=8 where the top-left bow sits (matching pinyin_single / candidate_single),
  // while keeping x=24 and the x=[40,56) native repeat tile intact.
  for (const left of [24, 40]) {
    for (let y = 0; y < spiralMaster.height; y++) {
      for (let x = 0; x < spiralMaster.width; x++) {
        const sOff = (y * spiralMaster.width + x) * 4;
        const sa = spiralMaster.pixels[sOff + 3] / 255;
        if (!sa) continue;
        const dOff = ((topY * 4 + y) * dst.width + (left * 4 + x)) * 4;
        alphaOver(
          dst.pixels,
          dOff,
          spiralMaster.pixels[sOff],
          spiralMaster.pixels[sOff + 1],
          spiralMaster.pixels[sOff + 2],
          sa
        );
      }
    }
  }
}

function requireImage(bytes, width, height, label) {
  const image = decode(bytes);
  if (image.width !== width || image.height !== height) {
    throw Error(`${label} must be ${width}x${height} RGBA8`);
  }
  return image;
}

function composeNotebookWithBows({
  width,
  height,
  paperTop,
  bands,
  coverBytes,
  paperBytes,
  spiralBytes,
  bows,
  expectedBaseSize
}) {
  const cover = requireImage(coverBytes, expectedBaseSize[0], expectedBaseSize[1], 'Cover layer');
  const paper = requireImage(paperBytes, expectedBaseSize[0], expectedBaseSize[1], 'Paper layer');
  const spiral = requireImage(spiralBytes, 64, 64, 'Spiral 4x tile');
  const surface = createSurface(width * 4, height * 4);

  for (const [srcY, srcH, dstY, dstH] of bands) {
    copyBand(surface, cover, srcY * 4, srcH * 4, dstY * 4, dstH * 4);
  }
  for (const [srcY, srcH, dstY, dstH] of bands) {
    copyBand(surface, paper, srcY * 4, srcH * 4, dstY * 4, dstH * 4);
  }

  drawSpirals4x(surface, spiral, paperTop - 10);

  for (const bow of bows) {
    const sprite = requireImage(bow.bytes, 256, 256, bow.label);
    drawTransformed(
      surface,
      sprite,
      bow.x * 4,
      bow.y * 4,
      bow.size * 4,
      bow.size * 4,
      bow.angle
    );
  }

  return downsample4x(surface);
}

// Tier 2 (medium height, 2 rows): H1 horizontal merged window (136x128).
// Top-left light bow + bottom-left ribbon bow (tails extend into bottom 16px transparent margin).
export function composeMergedH1({ cover, paper, spiral, bowWhite, bowNavy }) {
  return composeNotebookWithBows({
    width: 136,
    height: 128,
    paperTop: 52,
    bands: [
      [0, 86, 0, 86],
      [92, 8, 86, 14],
      [100, 28, 100, 28]
    ],
    coverBytes: cover,
    paperBytes: paper,
    spiralBytes: spiral,
    expectedBaseSize: [544, 512],
    bows: [
      { label: 'White bow', bytes: bowWhite, x: 12, y: 56, size: 22, angle: -10 },
      { label: 'Navy ribbon bow', bytes: bowNavy, x: 12, y: 108, size: 28, angle: -6 }
    ]
  });
}

// Tier 3 (tall, vertical multi-row): V1 vertical merged window (136x164).
// Top-left stacked light-dark-dark bows with slight stagger + bottom-left ribbon bow.
export function composeMergedV1({ cover, paper, spiral, bowWhite, bowPolka, bowNavy }) {
  return composeNotebookWithBows({
    width: 136,
    height: 164,
    paperTop: 52,
    bands: [
      [0, 92, 0, 92],
      [92, 8, 92, 44],
      [100, 28, 136, 28]
    ],
    coverBytes: cover,
    paperBytes: paper,
    spiralBytes: spiral,
    expectedBaseSize: [544, 512],
    bows: [
      { label: 'White bow', bytes: bowWhite, x: 12.5, y: 57, size: 22, angle: -11 },
      { label: 'Dark polka bow #1', bytes: bowPolka, x: 10.5, y: 76, size: 21, angle: 7 },
      { label: 'Dark polka bow #2', bytes: bowPolka, x: 13.5, y: 95, size: 20, angle: -6 },
      { label: 'Navy ribbon bow', bytes: bowNavy, x: 12, y: 143, size: 28, angle: -6 }
    ]
  });
}

// Tier 3 (tall, vertical multi-row): V2 split candidate window (72x124).
// Same light-dark-dark + bottom-left ribbon bow arrangement on narrow right-closed notebook.
export function composeSplitV2Candidate({ cover, paper, spiral, bowWhite, bowPolka, bowNavy }) {
  return composeNotebookWithBows({
    width: 72,
    height: 124,
    paperTop: 12,
    bands: [
      [0, 32, 0, 32],
      [24, 8, 32, 64],
      [36, 28, 96, 28]
    ],
    coverBytes: cover,
    paperBytes: paper,
    spiralBytes: spiral,
    expectedBaseSize: [288, 256],
    bows: [
      { label: 'White bow', bytes: bowWhite, x: 12.5, y: 17, size: 22, angle: -11 },
      { label: 'Dark polka bow #1', bytes: bowPolka, x: 10.5, y: 36, size: 21, angle: 7 },
      { label: 'Dark polka bow #2', bytes: bowPolka, x: 13.5, y: 55, size: 20, angle: -6 },
      { label: 'Navy ribbon bow', bytes: bowNavy, x: 12, y: 103, size: 28, angle: -6 }
    ]
  });
}

export function validateSplitAsset(bytes, expectedWidth, expectedHeight, label) {
  const image = decode(bytes);
  if (image.width !== expectedWidth || image.height !== expectedHeight) {
    throw Error(`${label} must be ${expectedWidth}x${expectedHeight} RGBA8`);
  }
  return bytes;
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const lenSq = abx * abx + aby * aby;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (apx * abx + apy * aby) / lenSq)) : 0;
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

function signedRoundedTriangle(px, py, a, b, c, radius) {
  const s1 = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
  const s2 = (c[0] - b[0]) * (py - b[1]) - (c[1] - b[1]) * (px - b[0]);
  const s3 = (a[0] - c[0]) * (py - c[1]) - (a[1] - c[1]) * (px - c[0]);
  const inside = (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
  const d = Math.min(
    pointSegmentDistance(px, py, a[0], a[1], b[0], b[1]),
    pointSegmentDistance(px, py, b[0], b[1], c[0], c[1]),
    pointSegmentDistance(px, py, c[0], c[1], a[0], a[1])
  );
  return (inside ? -d : d) - radius;
}

function signedRoundedRect(px, py, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(px - cx) - (halfW - radius);
  const dy = Math.abs(py - cy) - (halfH - radius);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
}

function renderPagerIcon(direction, { arrowColor, pillColor }) {
  const width = 14;
  const height = 16;
  const scale = 4;
  const surface = createSurface(width * scale, height * scale);

  // Inner triangle vertices in 1x coordinates; rounded by 0.85px so final glyph is ~6.4x9.2px.
  const tipX = direction === 'left' ? 4.4 : 9.6;
  const baseX = direction === 'left' ? 9.1 : 4.9;
  const a = [tipX * scale, 8 * scale];
  const b = [baseX * scale, 4.35 * scale];
  const c = [baseX * scale, 11.65 * scale];
  const triRadius = 0.85 * scale;
  const aa = 1.1;

  for (let y = 0; y < surface.height; y++) {
    const py = y + 0.5;
    for (let x = 0; x < surface.width; x++) {
      const px = x + 0.5;
      const off = (y * surface.width + x) * 4;
      if (pillColor) {
        const sdPill = signedRoundedRect(
          px,
          py,
          7 * scale,
          8 * scale,
          6 * scale,
          7 * scale,
          3.2 * scale
        );
        const cov = Math.max(0, Math.min(1, 0.5 - sdPill / aa));
        if (cov > 0) {
          alphaOver(
            surface.pixels,
            off,
            pillColor[0],
            pillColor[1],
            pillColor[2],
            (pillColor[3] / 255) * cov
          );
        }
      }
      const sdTri = signedRoundedTriangle(px, py, a, b, c, triRadius);
      const triCov = Math.max(0, Math.min(1, 0.5 - sdTri / aa));
      if (triCov > 0) {
        alphaOver(
          surface.pixels,
          off,
          arrowColor[0],
          arrowColor[1],
          arrowColor[2],
          (arrowColor[3] / 255) * triCov
        );
      }
    }
  }

  return downsample4x(surface);
}

// Compact 14x16 pager arrows (on / hover / down / off) that take over Sogou's built-in
// TurnPage + Expand + Separator + RightMenu controls across H1/H2/V1/V2.
export function composePagerAssets() {
  const states = {
    on: { arrowColor: [88, 66, 102, 235], pillColor: null },
    hover: { arrowColor: [142, 74, 109, 255], pillColor: [165, 82, 112, 36] },
    down: { arrowColor: [71, 48, 53, 255], pillColor: [165, 82, 112, 62] },
    off: { arrowColor: [188, 178, 198, 170], pillColor: null }
  };

  const out = new Map();
  for (const [name, direction] of [
    ['pageup', 'left'],
    ['pagedown', 'right']
  ]) {
    for (const [state, style] of Object.entries(states)) {
      out.set(`${name}-${state}.png`, renderPagerIcon(direction, style));
    }
  }
  return out;
}

export const PREVIEW_DPI_SCALE = 3;

export function rolePreview(frameBytes, role, dpiScale = PREVIEW_DPI_SCALE) {
  const src = decode(frameBytes);
  const spec = geometry[role];
  if (!spec) {
    throw Error('Unknown preview geometry role: ' + role);
  }
  if (src.width !== spec.frameWidth || src.height !== spec.frameHeight) {
    throw Error(`${role} frame must match cropped geometry`);
  }

  const width = Math.round(spec.width * dpiScale);
  const height = Math.round(spec.height * dpiScale);
  const left = spec.left * dpiScale;
  const top = spec.top * dpiScale;
  const scale = spec.scale * dpiScale;

  // UIPlugin.dll DrawPreview (0x102ae182..0x102ae23d) only scales previews down (never up)
  // and centers smaller bitmaps inside the physical DPI rect; generating 3x preserves exact
  // placement and crispness across 100%..300% Windows DPI.
  return picture(width, height, (p) => {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (scale > 1) {
          const sx = (x + 0.5 - left) / scale - 0.5;
          const sy = (y + 0.5 - top) / scale - 0.5;
          if (sx < -1 || sy < -1 || sx > src.width || sy > src.height) continue;
          const sample = samplePremulBilinear(src, sx, sy);
          if (!sample) continue;
          p.pixel(x, y, [
            Math.round(sample[0]),
            Math.round(sample[1]),
            Math.round(sample[2]),
            Math.round(sample[3] * 255)
          ]);
          continue;
        }

        const x0 = (x - left) / scale;
        const x1 = (x + 1 - left) / scale;
        const y0 = (y - top) / scale;
        const y1 = (y + 1 - top) / scale;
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
              Math.round(alpha * scale * scale)
            ]
          : [0, 0, 0, 0];
        p.pixel(x, y, color);
      }
    }
  });
}

export function candidatePreview(frameBytes, dpiScale = PREVIEW_DPI_SCALE) {
  return rolePreview(frameBytes, 'candidate', dpiScale);
}

export function statusPreview(frameBytes, dpiScale = PREVIEW_DPI_SCALE) {
  return rolePreview(frameBytes, 'status', dpiScale);
}
