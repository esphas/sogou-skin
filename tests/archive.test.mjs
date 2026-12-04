import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, zip } from '../scripts/lib/archive.mjs';

test('CRC32 matches standard test vector and bitwise reference across empty, all bytes and slices', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);

  function reference(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) {
        crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  const bytes = Buffer.from(Array.from({ length: 4096 }, (_, i) => i % 256));
  for (const input of [Buffer.alloc(0), bytes, bytes.subarray(17, 1031)]) {
    assert.equal(crc32(input), reference(input));
  }
});

test('archive rejects traversal, absolute and duplicate names', () => {
  for (const name of ['../skins/demo/oops', '/absolute', 'C:/oops', 'a/../../oops']) {
    assert.throws(() => zip([{ name, data: Buffer.alloc(0) }]));
  }
  assert.throws(() => zip([{ name: 'a', data: Buffer.alloc(0) }, { name: 'a', data: Buffer.alloc(0) }]));
});
