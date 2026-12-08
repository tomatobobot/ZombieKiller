import fs from 'node:fs';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';

// Decode original pixels for alpha/cutout verification without an imaging dependency.
function readRgbaPng(file) {
  const data = fs.readFileSync(file);
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20);
  assert.equal(data[24], 8, 'PNG must use 8-bit channels');
  assert.equal(data[25], 6, 'PNG must be RGBA');
  const chunks = [];
  for (let p = 8; p < data.length;) {
    const size = data.readUInt32BE(p);
    if (data.toString('ascii', p + 4, p + 8) === 'IDAT') chunks.push(data.subarray(p + 8, p + 8 + size));
    p += size + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const pixels = Buffer.allocUnsafe(stride * height);
  let offset = 0, transparent = 0, opaque = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[offset++];
    const rowOff = y * stride;
    const prevOff = rowOff - stride;
    if (filter === 0) {
      raw.copy(pixels, rowOff, offset, offset + stride);
    } else if (filter === 1) {
      for (let x = 0; x < 4; x++) pixels[rowOff + x] = raw[offset + x];
      for (let x = 4; x < stride; x++) pixels[rowOff + x] = (raw[offset + x] + pixels[rowOff + x - 4]) & 255;
    } else if (filter === 2) {
      if (y === 0) raw.copy(pixels, rowOff, offset, offset + stride);
      else for (let x = 0; x < stride; x++) pixels[rowOff + x] = (raw[offset + x] + pixels[prevOff + x]) & 255;
    } else if (filter === 3) {
      if (y === 0) {
        for (let x = 0; x < 4; x++) pixels[rowOff + x] = raw[offset + x];
        for (let x = 4; x < stride; x++) pixels[rowOff + x] = (raw[offset + x] + (pixels[rowOff + x - 4] >> 1)) & 255;
      } else {
        for (let x = 0; x < 4; x++) pixels[rowOff + x] = (raw[offset + x] + (pixels[prevOff + x] >> 1)) & 255;
        for (let x = 4; x < stride; x++) pixels[rowOff + x] = (raw[offset + x] + ((pixels[rowOff + x - 4] + pixels[prevOff + x]) >> 1)) & 255;
      }
    } else if (filter === 4) {
      if (y === 0) {
        for (let x = 0; x < 4; x++) pixels[rowOff + x] = raw[offset + x];
        for (let x = 4; x < stride; x++) pixels[rowOff + x] = (raw[offset + x] + pixels[rowOff + x - 4]) & 255;
      } else {
        for (let x = 0; x < 4; x++) pixels[rowOff + x] = (raw[offset + x] + pixels[prevOff + x]) & 255;
        for (let x = 4; x < stride; x++) {
          const a = pixels[rowOff + x - 4], b = pixels[prevOff + x], c = pixels[prevOff + x - 4];
          const p = a + b - c;
          const pa = p >= a ? p - a : a - p, pb = p >= b ? p - b : b - p, pc = p >= c ? p - c : c - p;
          pixels[rowOff + x] = (raw[offset + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
        }
      }
    } else {
      raw.copy(pixels, rowOff, offset, offset + stride);
    }
    offset += stride;
    for (let x = rowOff + 3, end = rowOff + stride; x < end; x += 4) {
      const a = pixels[x];
      if (a === 0) transparent++;
      else if (a >= 128) opaque++;
    }
  }
  function bounds(x = 0, y = 0, w = width, h = height, threshold = 127) {
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) {
      if (pixels[(py * width + px) * 4 + 3] <= threshold) continue;
      minX = Math.min(minX, px); minY = Math.min(minY, py);
      maxX = Math.max(maxX, px); maxY = Math.max(maxY, py);
    }
    return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  }
  return { width, height, pixels, bounds, ratio: transparent / (width * height), opaqueRatio: opaque / (width * height),
    corners: [pixels[3], pixels[(width - 1) * 4 + 3], pixels[((height - 1) * width) * 4 + 3], pixels[(width * height - 1) * 4 + 3]] };
}

export { readRgbaPng };
