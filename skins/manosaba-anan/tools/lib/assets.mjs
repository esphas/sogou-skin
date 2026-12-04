import { encode } from '../../../../scripts/lib/png.mjs';
import { geometry } from './geometry.mjs';

// Tiny procedural rasterizer for static fallback surfaces.
export function picture(width, height, draw) {
  const pixels = Buffer.alloc(width * height * 4);

  const pixel = (x, y, color) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const offset = (y * width + x) * 4;
    pixels.set(color.length === 3 ? [...color, 255] : color, offset);
  };

  const rect = (x, y, w, h, color) => {
    for (let j = Math.max(0, y); j < Math.min(height, y + h); j++) {
      for (let i = Math.max(0, x); i < Math.min(width, x + w); i++) {
        pixel(i, j, color);
      }
    }
  };

  const ellipse = (cx, cy, rx, ry, color) => {
    for (let j = Math.floor(cy - ry); j <= cy + ry; j++) {
      for (let i = Math.floor(cx - rx); i <= cx + rx; i++) {
        if (((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2 <= 1) {
          pixel(i, j, color);
        }
      }
    }
  };

  const round = (x, y, w, h, radius, color) => {
    rect(x + radius, y, w - 2 * radius, h, color);
    rect(x, y + radius, w, h - 2 * radius, color);
    for (const cx of [x + radius, x + w - radius - 1]) {
      for (const cy of [y + radius, y + h - radius - 1]) {
        ellipse(cx, cy, radius, radius, color);
      }
    }
  };

  draw({ rect, ellipse, round, pixel });
  return encode(width, height, pixels);
}

export function assets() {
  return new Map([
    [
      'candidate.png',
      picture(360, 72, (p) => {
        p.round(0, 0, 360, 72, 12, [206, 195, 226]);
        p.round(1, 1, 358, 70, 11, [246, 242, 252]);
        p.rect(16, 34, 328, 1, [222, 213, 235]);
      })
    ],
    [
      'vertical.png',
      picture(180, 192, (p) => {
        p.round(0, 0, 180, 192, 12, [206, 195, 226]);
        p.round(1, 1, 178, 190, 11, [246, 242, 252]);
      })
    ],
    ['empty.png', picture(geometry.status.width, geometry.status.height, () => {})]
  ]);
}
