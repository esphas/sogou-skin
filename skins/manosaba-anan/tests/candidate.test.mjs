import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { decode } from '../../../scripts/lib/png.mjs';
import { composeCandidate, candidatePreview } from '../tools/lib/candidate.mjs';
import { picture } from '../tools/lib/assets.mjs';

const artDir = new URL('../art/production/candidate/', import.meta.url);

test('candidate composite preserves paper outside rings and blends transparent ring edges', async () => {
  const base = await fs.readFile(new URL('candidate_notebook_shared.png', artDir));
  const tile = await fs.readFile(new URL('candidate_spiral_tile.png', artDir));
  const bg = decode(base);
  const ring = decode(tile);
  const out = decode(composeCandidate(base, tile));

  assert.deepEqual([out.width, out.height], [136, 128]);
  let blended = 0;

  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 136; x++) {
      const i = (y * 136 + x) * 4;
      const ox = [8, 24, 40].find((o) => x >= o && x < o + 16 && y >= 42 && y < 58);
      const ri = ox === undefined ? -1 : ((y - 42) * 16 + x - ox) * 4;
      const sa = ri < 0 ? 0 : ring.pixels[ri + 3] / 255;

      if (!sa) {
        assert.deepEqual(out.pixels.subarray(i, i + 4), bg.pixels.subarray(i, i + 4));
        continue;
      }

      const da = bg.pixels[i + 3] / 255;
      const a = sa + da * (1 - sa);
      assert.equal(out.pixels[i + 3], Math.round(a * 255));
      for (let c = 0; c < 3; c++) {
        assert.equal(
          out.pixels[i + c],
          Math.round((ring.pixels[ri + c] * sa + bg.pixels[i + c] * da * (1 - sa)) / a)
        );
      }
      if (sa < 1 && da > 0) blended++;
    }
  }
  assert.ok(blended > 0);
});

test('candidate generation rejects wrong art dimensions and makes aligned fallback', () => {
  const bad = picture(10, 10, () => {});
  const base = picture(136, 128, () => {});
  const tile = picture(16, 16, () => {});
  assert.throws(() => composeCandidate(bad, tile), /136x128/);
  assert.throws(() => composeCandidate(base, bad), /16x16/);

  const preview = decode(
    candidatePreview(picture(296, 312, (p) => p.rect(0, 0, 296, 312, [90, 60, 120, 255])))
  );
  assert.deepEqual([preview.width, preview.height], [100, 102]);
  assert.equal(preview.pixels[(1 * 100 + 5) * 4 + 3], 0);
  assert.equal(preview.pixels[(2 * 100 + 5) * 4 + 3], 191);
  assert.equal(preview.pixels[(3 * 100 + 5) * 4 + 3], 255);
});
