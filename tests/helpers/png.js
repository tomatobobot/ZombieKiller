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
  const pixels = Buffer.alloc(width * height * 4);
  let previous = Buffer.alloc(width * 4), offset = 0, transparent = 0, opaque = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[offset++];
    const row = pixels.subarray(y * width * 4, (y + 1) * width * 4);
    raw.copy(row, 0, offset, offset + row.length);
    offset += row.length;
    for (let x = 0; x < row.length; x++) {
      const a = x >= 4 ? row[x - 4] : 0, b = previous[x], c = x >= 4 ? previous[x - 4] : 0;
      let predictor = 0;
      if (filter === 1) predictor = a;
      if (filter === 2) predictor = b;
      if (filter === 3) predictor = Math.floor((a + b) / 2);
      if (filter === 4) {
        const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
        predictor = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      row[x] = (row[x] + predictor) & 255;
    }
    for (let x = 3; x < row.length; x += 4) {
      if (row[x] === 0) transparent++;
      if (row[x] >= 128) opaque++;
    }
    previous = row;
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
