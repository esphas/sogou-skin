import { inflateSync, deflateSync } from 'node:zlib';
import { crc32 } from './archive.mjs';

const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');

function makeChunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  const crc = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, crc]);
}

function paethPredictor(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const distLeft = Math.abs(estimate - left);
  const distUp = Math.abs(estimate - up);
  const distUpLeft = Math.abs(estimate - upLeft);
  if (distLeft <= distUp && distLeft <= distUpLeft) return left;
  return distUp <= distUpLeft ? up : upLeft;
}

// Encode non-interlaced RGBA8 PNG with deterministic Paeth filtering and max lossless compression.
export function encode(width, height, pixels) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const outRow = y * (stride + 1);
    const row = y * stride;
    raw[outRow] = 4; // Paeth filter
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? pixels[row + x - 4] : 0;
      const up = y > 0 ? pixels[row - stride + x] : 0;
      const upLeft = y > 0 && x >= 4 ? pixels[row - stride + x - 4] : 0;
      raw[outRow + 1 + x] = (pixels[row + x] - paethPredictor(left, up, upLeft)) & 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA

  return Buffer.concat([
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

// Decode non-interlaced RGBA8 PNG used across the skin art pipeline.
export function decode(bytes) {
  if (!bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw Error('Not PNG');
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (
    !width || !height || width * height > 20_000_000 ||
    bytes[24] !== 8 || bytes[25] !== 6 || bytes[26] || bytes[27] || bytes[28]
  ) {
    throw Error('Expected non-interlaced RGBA8 PNG');
  }

  const idatChunks = [];
  let ended = false;
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    if (offset + 12 + length > bytes.length) {
      throw Error('Truncated PNG');
    }
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const expectedCrc = bytes.readUInt32BE(offset + 8 + length);
    if (crc32(bytes.subarray(offset + 4, offset + 8 + length)) !== expectedCrc) {
      throw Error('PNG CRC mismatch');
    }
    if (type === 'IDAT') {
      idatChunks.push(bytes.subarray(offset + 8, offset + 8 + length));
    }
    offset += 12 + length;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  if (!ended) {
    throw Error('Missing IEND');
  }

  const stride = width * 4;
  const raw = inflateSync(Buffer.concat(idatChunks), {
    maxOutputLength: (stride + 1) * height
  });
  if (raw.length !== (stride + 1) * height) {
    throw Error('Invalid scanline size');
  }

  const pixels = Buffer.alloc(stride * height);
  let cursor = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[cursor++];
    if (filter > 4) {
      throw Error('Invalid PNG filter');
    }
    for (let x = 0; x < stride; x++) {
      const dst = y * stride + x;
      const left = x >= 4 ? pixels[dst - 4] : 0;
      const up = y > 0 ? pixels[dst - stride] : 0;
      const upLeft = y > 0 && x >= 4 ? pixels[dst - stride - 4] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = (left + up) >> 1;
      else if (filter === 4) predictor = paethPredictor(left, up, upLeft);
      pixels[dst] = (raw[cursor++] + predictor) & 255;
    }
  }

  return { width, height, pixels };
}

// Half-size, alpha-weighted box filter; source images are never mutated.
export function paintHalf(canvas, image, left = 0, top = 0, background = null) {
  for (let y = 0; y < image.height / 2; y++) {
    for (let x = 0; x < image.width / 2; x++) {
      let alphaSum = 0;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;

      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const src = ((y * 2 + dy) * image.width + (x * 2 + dx)) * 4;
          const a = image.pixels[src + 3];
          alphaSum += a;
          rSum += image.pixels[src] * a;
          gSum += image.pixels[src + 1] * a;
          bSum += image.pixels[src + 2] * a;
        }
      }

      const color = alphaSum
        ? [rSum / alphaSum, gSum / alphaSum, bSum / alphaSum, alphaSum / 4]
        : [0, 0, 0, 0];

      if (background) {
        const a = color[3] / 255;
        for (let c = 0; c < 3; c++) {
          color[c] = color[c] * a + background[c] * (1 - a);
        }
        color[3] = 255;
      }

      canvas.pixel(left + x, top + y, color.map(Math.round));
    }
  }
}
