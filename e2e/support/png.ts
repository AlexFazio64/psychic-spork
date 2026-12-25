import { deflateSync } from 'node:zlib';

function crc32(buf: Buffer): number {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Deterministic RGB poster-like PNG (gradient + checker + stripes), no deps. */
export function makePosterPng(width: number, height: number, seed = 0, flat = false): Buffer {
  const hue = (seed * 67) % 360;
  const rowLen = width * 3 + 1;
  const raw = Buffer.alloc(rowLen * height);
  for (let y = 0; y < height; y++) {
    raw[y * rowLen] = 0;
    for (let x = 0; x < width; x++) {
      const o = y * rowLen + 1 + x * 3;
      const t = y / height;
      const checker = (((x >> 4) + (y >> 4)) & 1) * 40;
      const stripe = (x + seed * 13) % 64 < 6 ? 60 : 0;
      const r = Math.min(255, Math.round(80 + 140 * Math.abs(Math.sin((hue / 180) * Math.PI + t * 2)) + checker + stripe));
      const g = Math.min(255, Math.round(70 + 150 * t + checker));
      const b = Math.min(255, Math.round(60 + 160 * (x / width) + stripe));
      raw[o] = flat ? 50 : r;
      raw[o + 1] = flat ? 60 : g;
      raw[o + 2] = flat ? 90 : b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
