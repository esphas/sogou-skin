import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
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

test('archive supports UTF-8 filenames and optional deflate compression', () => {
  const note = Buffer.from('安装说明：请先运行脚本。\r\n'.repeat(20), 'utf8');
  const tiny = Buffer.from([1, 2, 3]);
  const archive = zip(
    [
      { name: '安装说明.txt', data: note },
      { name: 'tiny.bin', data: tiny }
    ],
    { compress: true }
  );

  let offset = 0;
  const parsed = new Map();
  while (archive.readUInt32LE(offset) === 0x04034b50) {
    const flags = archive.readUInt16LE(offset + 6);
    const method = archive.readUInt16LE(offset + 8);
    const compSize = archive.readUInt32LE(offset + 18);
    const uncompSize = archive.readUInt32LE(offset + 22);
    const nameLen = archive.readUInt16LE(offset + 26);
    const extraLen = archive.readUInt16LE(offset + 28);
    const name = archive.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const bodyStart = offset + 30 + nameLen + extraLen;
    const raw = archive.subarray(bodyStart, bodyStart + compSize);
    const content = method === 8 ? inflateRawSync(raw) : raw;
    assert.equal(flags & 0x800, 0x800);
    assert.equal(content.length, uncompSize);
    parsed.set(name, { method, content });
    offset = bodyStart + compSize;
  }

  assert.equal(parsed.get('安装说明.txt').method, 8);
  assert.deepEqual(parsed.get('安装说明.txt').content, note);
  assert.equal(parsed.get('tiny.bin').method, 0);
  assert.deepEqual(parsed.get('tiny.bin').content, tiny);
});
