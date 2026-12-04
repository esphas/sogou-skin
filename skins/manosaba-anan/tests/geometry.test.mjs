import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { decode } from '../../../scripts/lib/png.mjs';
import { frameRoot, frameNames, candidateFrameNames } from '../tools/lib/resources.mjs';
import { geometry, cropFrame } from '../tools/lib/geometry.mjs';

test('role crops preserve every visible source pixel at a stable offset', async () => {
  for (const [role, names] of [
    ['status', frameNames],
    ['candidate', candidateFrameNames]
  ]) {
    const spec = geometry[role];
    for (const name of names) {
      const source = await fs.readFile(`${frameRoot}/${name}`);
      const original = decode(source);
      const cropped = decode(cropFrame(source, role));
      assert.equal(cropped.width, spec.crop[2] - spec.crop[0]);
      assert.equal(cropped.height, spec.crop[3] - spec.crop[1]);

      for (let y = 0; y < original.height; y++) {
        for (let x = 0; x < original.width; x++) {
          const offset = (y * original.width + x) * 4;
          if (!original.pixels[offset + 3]) continue;
          const dx = x - spec.crop[0];
          const dy = y - spec.crop[1];
          assert.ok(dx >= 0 && dy >= 0 && dx < cropped.width && dy < cropped.height, name);
          const target = (dy * cropped.width + dx) * 4;
          assert.deepEqual(
            cropped.pixels.subarray(target, target + 4),
            original.pixels.subarray(offset, offset + 4)
          );
        }
      }
    }
  }
});
