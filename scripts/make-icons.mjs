// Draws the Frostride mark into PNG and SVG icons for each app.
// Pure Node: a tiny rasteriser plus a PNG encoder, no image libraries.
//   node scripts/make-icons.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MARK_STROKE, markPath, markSegments } from '../packages/ui/src/logo-geometry.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const BLUE = [0x15, 0x65, 0xc0];
const NAVY = [0x0d, 0x47, 0xa1];

// ---- PNG encoding

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- rasterising

const SEGS = markSegments();
const R = MARK_STROKE / 2;

function distToSeg(px, py, [a, b]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}

function inMark(x, y) {
  for (const s of SEGS) if (distToSeg(x, y, s) <= R) return true;
  return false;
}

function inRoundedRect(x, y, size, r) {
  const cx = Math.min(Math.max(x, r), size - r);
  const cy = Math.min(Math.max(y, r), size - r);
  return Math.hypot(x - cx, y - cy) <= r;
}

/**
 * @param size  pixel size
 * @param tile  background colour
 * @param markScale  mark size as a share of the icon
 * @param corner  corner radius as a share of the icon (0 = square, full bleed)
 */
function drawIcon(size, tile, markScale, corner) {
  const out = Buffer.alloc(size * size * 4);
  const SS = 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bg = 0;
      let fg = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = y + (sy + 0.5) / SS;
          if (!corner || inRoundedRect(px, py, size, corner * size)) {
            bg++;
            const mx = ((px / size) * 100 - 50) / markScale + 50;
            const my = ((py / size) * 100 - 50) / markScale + 50;
            if (inMark(mx, my)) fg++;
          }
        }
      }
      const n = SS * SS;
      const a = bg / n;
      const f = bg ? fg / bg : 0;
      const i = (y * size + x) * 4;
      out[i] = Math.round(tile[0] + (255 - tile[0]) * f);
      out[i + 1] = Math.round(tile[1] + (255 - tile[1]) * f);
      out[i + 2] = Math.round(tile[2] + (255 - tile[2]) * f);
      out[i + 3] = Math.round(a * 255);
    }
  }
  return encodePng(size, out);
}

function svgIcon(tile) {
  const hex = `#${tile.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="24" fill="${hex}"/><g transform="translate(50 50) scale(0.82) translate(-50 -50)"><path d="${markPath()}" stroke="#fff" stroke-width="${MARK_STROKE}" stroke-linecap="round" fill="none"/></g></svg>\n`;
}

function write(rel, data) {
  const file = `${root}${rel}`;
  mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true });
  writeFileSync(file, data);
  console.log(`wrote ${rel}`);
}

for (const [app, tile] of [
  ['shipper', BLUE],
  ['driver', NAVY],
]) {
  write(`apps/${app}/public/icons/icon-192.png`, drawIcon(192, tile, 0.82, 0.22));
  write(`apps/${app}/public/icons/icon-512.png`, drawIcon(512, tile, 0.82, 0.22));
  write(`apps/${app}/public/icons/maskable-512.png`, drawIcon(512, tile, 0.62, 0));
  write(`apps/${app}/public/icons/apple-touch-icon.png`, drawIcon(180, tile, 0.72, 0));
  write(`apps/${app}/public/favicon.svg`, svgIcon(tile));
}
write('apps/admin/public/favicon.svg', svgIcon(BLUE));
write('apps/site/public/favicon.svg', svgIcon(BLUE));
write('apps/site/public/apple-touch-icon.png', drawIcon(180, BLUE, 0.72, 0));
