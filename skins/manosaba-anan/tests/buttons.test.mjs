import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, encode } from '../../../scripts/lib/png.mjs';

const buttonModule = () => import('../tools/lib/buttons.mjs');
const blank = () => Buffer.alloc(240 * 240 * 4);
const pixel = (pixels, x, y, rgba) => pixels.set(rgba, (y * 240 + x) * 4);
const png = (pixels) => encode(240, 240, pixels);

test('button composition uses source-over alpha before fourfold area reduction', async () => {
  const { composeButton } = await buttonModule();
  const base = blank();
  const glyph = blank();
  for (let y = 100; y < 104; y++) {
    for (let x = 100; x < 104; x++) {
      pixel(base, x, y, [0, 0, 255, 128]);
      pixel(glyph, x, y, [255, 0, 0, 128]);
    }
  }
  const bytes = composeButton(png(base), png(glyph));
  const image = decode(bytes);
  assert.deepEqual([image.width, image.height], [60, 60]);
  assert.deepEqual([...image.pixels.subarray((25 * 60 + 25) * 4, (25 * 60 + 25) * 4 + 4)], [170, 0, 85, 192]);
  assert.deepEqual([...image.pixels.subarray(0, 4)], [0, 0, 0, 0]);
  const chunks = [];
  for (let offset = 8; offset < bytes.length; offset += bytes.readUInt32BE(offset) + 12) {
    chunks.push(bytes.toString('ascii', offset + 4, offset + 8));
  }
  assert.ok(chunks.includes('sRGB'));
});

test('transparent RGB does not pollute antialiased edges during reduction', async () => {
  const { composeButton } = await buttonModule();
  const base = blank();
  const glyph = blank();
  for (let i = 0; i < base.length; i += 4) base.set([0, 255, 0, 0], i);
  pixel(glyph, 100, 100, [255, 0, 0, 128]);
  const image = decode(composeButton(png(base), png(glyph)));
  assert.deepEqual([...image.pixels.subarray((25 * 60 + 25) * 4, (25 * 60 + 25) * 4 + 4)], [255, 0, 0, 8]);
});

test('button masters reject wrong dimensions, format, opaque border and glyph overflow', async () => {
  const { composeButton } = await buttonModule();
  const empty = png(blank());
  assert.throws(() => composeButton(encode(60, 60, Buffer.alloc(60 * 60 * 4)), empty), /240x240/);
  const wrongFormat = Buffer.from(empty);
  wrongFormat[25] = 2;
  assert.throws(() => composeButton(empty, wrongFormat), /RGBA8/);
  for (const [x, y] of [[7, 120], [232, 120], [120, 7], [120, 232]]) {
    const base = blank();
    pixel(base, x, y, [0, 0, 0, 1]);
    assert.throws(() => composeButton(png(base), empty), /8px/);
  }
  for (const [x, y] of [[55, 120], [184, 120], [120, 55], [120, 184]]) {
    const glyph = blank();
    pixel(glyph, x, y, [0, 0, 0, 1]);
    assert.throws(() => composeButton(empty, png(glyph)), /128x128/);
  }
});

test('glyph safety area includes the square corners', async () => {
  const { composeButton } = await buttonModule();
  const glyph = blank();
  for (const [x, y] of [[56, 56], [183, 56], [56, 183], [183, 183]]) {
    pixel(glyph, x, y, [20, 30, 40, 255]);
  }
  const image = decode(composeButton(png(blank()), png(glyph)));
  assert.equal(image.pixels[(14 * 60 + 14) * 4 + 3], 16);
});
