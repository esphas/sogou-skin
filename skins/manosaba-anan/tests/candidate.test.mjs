import test from 'node:test';
import assert from 'node:assert/strict';
import { decode } from '../../../scripts/lib/png.mjs';
import {
  composeMergedH1,
  composeMergedV1,
  composePagerAssets,
  composeSplitV2Candidate,
  candidatePreview,
  statusPreview,
  validateSplitAsset
} from '../tools/lib/candidate.mjs';
import { candidateBackground } from '../tools/lib/resources.mjs';
import { picture } from '../tools/lib/assets.mjs';

function assertCleanEdgesAndStretch(image, stretchStart, stretchEnd, ribbonRow) {
  for (let x = 0; x < image.width; x++) {
    assert.equal(image.pixels[x * 4 + 3], 0, 'top edge transparent');
    assert.equal(image.pixels[((image.height - 1) * image.width + x) * 4 + 3], 0, 'bottom edge transparent');
  }
  for (let y = 0; y < image.height; y++) {
    assert.equal(image.pixels[(y * image.width) * 4 + 3], 0, 'left edge transparent');
    assert.equal(image.pixels[(y * image.width + image.width - 1) * 4 + 3], 0, 'right edge transparent');
  }

  for (let y = stretchStart + 1; y < stretchEnd; y++) {
    for (let x = 0; x < image.width; x++) {
      const a = (stretchStart * image.width + x) * 4;
      const b = (y * image.width + x) * 4;
      assert.deepEqual(
        image.pixels.subarray(b, b + 4),
        image.pixels.subarray(a, a + 4),
        `uniform stretch row ${y} col ${x}`
      );
    }
  }

  let ribbonPixels = 0;
  for (let x = 4; x < 22; x++) {
    if (image.pixels[(ribbonRow * image.width + x) * 4 + 3] > 128) ribbonPixels++;
  }
  assert.ok(ribbonPixels > 0, `ribbon tails extend below cover at row ${ribbonRow}`);
}

test('tiered candidate backgrounds compose clean 4x->1x sprites with bows and uniform stretch bands', async () => {
  const h1 = decode(await candidateBackground('h1'));
  const v1 = decode(await candidateBackground('v1'));
  const v2 = decode(await candidateBackground('v2'));

  assert.deepEqual([h1.width, h1.height], [136, 128]);
  assert.deepEqual([v1.width, v1.height], [136, 164]);
  assert.deepEqual([v2.width, v2.height], [72, 124]);

  assertCleanEdgesAndStretch(h1, 86, 92, 116);
  assertCleanEdgesAndStretch(v1, 108, 116, 152);
  assertCleanEdgesAndStretch(v2, 68, 76, 112);
});

test('compact 14x16 pager arrows render mirrored four-state icons with clean transparent corners', () => {
  const icons = composePagerAssets();
  assert.equal(icons.size, 8);

  for (const state of ['on', 'hover', 'down', 'off']) {
    const up = decode(icons.get(`pageup-${state}.png`));
    const down = decode(icons.get(`pagedown-${state}.png`));
    assert.deepEqual([up.width, up.height], [14, 16]);
    assert.deepEqual([down.width, down.height], [14, 16]);
    // Outer corners stay transparent for all states.
    for (const [x, y] of [
      [0, 0],
      [13, 0],
      [0, 15],
      [13, 15]
    ]) {
      assert.equal(up.pixels[(y * 14 + x) * 4 + 3], 0, `${state} corner (${x},${y})`);
    }
    // Left and right pager icons are exact horizontal mirrors.
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 14; x++) {
        const a = (y * 14 + x) * 4;
        const b = (y * 14 + (13 - x)) * 4;
        assert.deepEqual(up.pixels.subarray(a, a + 4), down.pixels.subarray(b, b + 4));
      }
    }
  }

  const on = decode(icons.get('pageup-on.png'));
  const hover = decode(icons.get('pageup-hover.png'));
  const down = decode(icons.get('pageup-down.png'));
  const off = decode(icons.get('pageup-off.png'));
  // Subtle rounded pill appears only on hover/down; center arrow alpha is stronger on `on` than `off`.
  assert.equal(on.pixels[(2 * 14 + 7) * 4 + 3], 0);
  assert.equal(off.pixels[(2 * 14 + 7) * 4 + 3], 0);
  assert.ok(hover.pixels[(2 * 14 + 7) * 4 + 3] > 0);
  assert.ok(down.pixels[(2 * 14 + 7) * 4 + 3] > hover.pixels[(2 * 14 + 7) * 4 + 3]);
  assert.ok(on.pixels[(8 * 14 + 7) * 4 + 3] > off.pixels[(8 * 14 + 7) * 4 + 3]);
});

test('candidate generation rejects wrong art dimensions and makes aligned fallback', () => {
  const bad = picture(10, 10, () => {});
  assert.throws(
    () => composeMergedH1({ cover: bad, paper: bad, spiral: bad, bowWhite: bad, bowNavy: bad }),
    /544x512/
  );
  assert.throws(
    () =>
      composeMergedV1({
        cover: bad,
        paper: bad,
        spiral: bad,
        bowWhite: bad,
        bowPolka: bad,
        bowNavy: bad
      }),
    /544x512/
  );
  assert.throws(
    () =>
      composeSplitV2Candidate({
        cover: bad,
        paper: bad,
        spiral: bad,
        bowWhite: bad,
        bowPolka: bad,
        bowNavy: bad
      }),
    /288x256/
  );
  assert.throws(() => validateSplitAsset(bad, 136, 128, 'Split pinyin'), /136x128/);
  assert.throws(() => validateSplitAsset(bad, 72, 64, 'Split candidate'), /72x64/);

  const preview1x = decode(
    candidatePreview(picture(296, 312, (p) => p.rect(0, 0, 296, 312, [90, 60, 120, 255])), 1)
  );
  assert.deepEqual([preview1x.width, preview1x.height], [100, 102]);
  assert.equal(preview1x.pixels[(1 * 100 + 5) * 4 + 3], 0);
  assert.equal(preview1x.pixels[(2 * 100 + 5) * 4 + 3], 191);
  assert.equal(preview1x.pixels[(3 * 100 + 5) * 4 + 3], 255);

  const preview3x = decode(
    candidatePreview(picture(296, 312, (p) => p.rect(0, 0, 296, 312, [90, 60, 120, 255])))
  );
  assert.deepEqual([preview3x.width, preview3x.height], [300, 306]);
  assert.equal(preview3x.pixels[(5 * 300 + 15) * 4 + 3], 0);
  assert.equal(preview3x.pixels[(6 * 300 + 15) * 4 + 3], 64);
  assert.equal(preview3x.pixels[(7 * 300 + 15) * 4 + 3], 255);

  const status3x = decode(
    statusPreview(picture(296, 328, (p) => p.rect(0, 0, 296, 328, [90, 60, 120, 255])))
  );
  assert.deepEqual([status3x.width, status3x.height], [552, 504]);
  assert.equal(status3x.pixels[(10 * 552 + 60) * 4 + 3], 0);
  assert.equal(status3x.pixels[(13 * 552 + 60) * 4 + 3], 255);
});
