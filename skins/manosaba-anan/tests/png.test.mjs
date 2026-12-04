import test from 'node:test';
import assert from 'node:assert/strict';
import * as png from '../../../scripts/lib/png.mjs';
import { picture } from '../tools/lib/assets.mjs';

test('RGBA encoding preserves transparent RGB and exact procedural PNG bytes', () => {
  const pixels = Buffer.from([255, 0, 20, 0, 0, 255, 10, 128, 7, 8, 9, 255, 1, 2, 3, 1]);
  const encoded = png.encode(2, 2, pixels);
  assert.deepEqual(png.decode(encoded), { width: 2, height: 2, pixels });
  assert.deepEqual(
    encoded,
    picture(2, 2, (p) => {
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 2; x++) {
          const offset = (y * 2 + x) * 4;
          p.pixel(x, y, pixels.subarray(offset, offset + 4));
        }
      }
    })
  );
});
