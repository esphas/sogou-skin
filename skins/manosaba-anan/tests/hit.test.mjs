import test from 'node:test';
import assert from 'node:assert/strict';
import '../skin/status_html/hit.js';

test('alpha mask ignores transparent canvas and maps scaled coordinates', () => {
  const pixels = new Uint8ClampedArray(4 * 4 * 4);
  pixels[(1 * 4 + 1) * 4 + 3] = 255;
  pixels[(2 * 4 + 2) * 4 + 3] = 20;

  const mask = globalThis.SkinHit.create(4, 4, [pixels]);
  const rect = { left: 100, top: 200, width: 80, height: 80 };

  assert.equal(globalThis.SkinHit.contains(mask, 110, 210, rect), false);
  assert.equal(globalThis.SkinHit.contains(mask, 130, 230, rect), true);
  assert.equal(globalThis.SkinHit.contains(mask, 150, 250, rect), false);
});
