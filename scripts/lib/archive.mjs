import { deflateRawSync } from 'node:zlib';

// Deterministic ZIP builder for classic .ssf packages (uncompressed by default) and release archives.

const crcTable = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) {
    crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return crc >>> 0;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function isSafeEntryName(name) {
  if (!name) return false;
  if (name.includes('\\') || name.includes(':') || name.startsWith('/')) return false;
  return !name.split('/').includes('..');
}

export function zip(entries, { compress = false } = {}) {
  const parts = [];
  const central = [];
  const seen = new Set();
  let offset = 0;

  for (const entry of entries) {
    if (!isSafeEntryName(entry.name) || seen.has(entry.name)) {
      throw Error('Unsafe or duplicate ZIP name: ' + entry.name);
    }
    seen.add(entry.name);

    const name = Buffer.from(entry.name);
    const data = Buffer.from(entry.data);
    const crc = crc32(data);
    let payload = data;
    let method = 0;
    if (compress && data.length > 0) {
      const deflated = deflateRawSync(data, { level: 9 });
      if (deflated.length < data.length) {
        payload = deflated;
        method = 8;
      }
    }

    // Local file header (30 bytes)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);      // version needed
    localHeader.writeUInt16LE(0x800, 6);   // UTF-8 flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(33, 12);     // fixed DOS date for deterministic output
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(name.length, 26);

    // Central directory header (46 bytes)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(33, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(name.length, 28);
    if (entry.name.endsWith('/')) {
      centralHeader.writeUInt32LE(16, 38); // directory external attr
    }
    centralHeader.writeUInt32LE(offset, 42);

    parts.push(localHeader, name, payload);
    central.push(centralHeader, name);
    offset += localHeader.length + name.length + payload.length;
  }

  const directory = Buffer.concat(central);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(directory.length, 12);
  endRecord.writeUInt32LE(offset, 16);

  return Buffer.concat([...parts, directory, endRecord]);
}
