// Generates the PWA icons (icon-512.png, then downscale with sips).
// Flat design in the game's palette: 3x3 tiles, middle row a red "match".
// Run: node make-icon.js && sips -z 192 192 icon-512.png --out icon-192.png
'use strict';
const zlib = require('zlib');
const fs = require('fs');

const W = 512;
const BG = [0x1a, 0x1a, 0x2e];
const COLORS = [
  [0xe7, 0x4c, 0x3c], // red
  [0x34, 0x98, 0xdb], // blue
  [0x2e, 0xcc, 0x71], // green
  [0xf1, 0xc4, 0x0f], // yellow
  [0x9b, 0x59, 0xb6], // purple
];
// 3x3 layout; middle row is one color = the "match".
const GRID = [
  [1, 3, 2],
  [0, 0, 0],
  [4, 2, 3],
];
const CELL = 120, GAP = 24, RADIUS = 26;
const OX = (W - (3 * CELL + 2 * GAP)) / 2, OY = OX;

const px = Buffer.alloc(W * W * 3);
function set(x, y, c) {
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function inRoundedRect(x, y, rx, ry, w, h, r) {
  if (x < rx || x >= rx + w || y < ry || y >= ry + h) return false;
  const cx = Math.max(rx + r, Math.min(x, rx + w - r - 1));
  const cy = Math.max(ry + r, Math.min(y, ry + h - r - 1));
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r || (x >= rx + r && x < rx + w - r) || (y >= ry + r && y < ry + h - r);
}
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
  set(x, y, BG);
  for (let gr = 0; gr < 3; gr++) for (let gc = 0; gc < 3; gc++) {
    if (inRoundedRect(x, y, OX + gc * (CELL + GAP), OY + gr * (CELL + GAP), CELL, CELL, RADIUS)) {
      set(x, y, COLORS[GRID[gr][gc]]);
    }
  }
}

// Minimal PNG encoder (truecolor RGB, no filter).
const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = buf => ~buf.reduce((c, b) => crcTable[(c ^ b) & 255] ^ (c >>> 8), -1) >>> 0;
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(W, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit, truecolor
const raw = Buffer.alloc((W * 3 + 1) * W);
for (let y = 0; y < W; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
fs.writeFileSync('icon-512.png', png);
console.log('icon-512.png written');
