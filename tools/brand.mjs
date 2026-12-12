// Writes the favicons and the social share image from the engine itself.
//   node tools/brand.mjs
// Outputs: assets/icon.svg, assets/icon-32.png, assets/icon-180.png, assets/og.png (1200x630)
// PNGs are encoded here with node:zlib, so there are no dependencies.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { KIND_BY_ID, PALETTES, generate, toSVG } from '../flora.js';

const OUT = new URL('../assets/', import.meta.url);
const pal = PALETTES.paper, BG = '#ebe9df', INK = '#17171b', MUTE = '#76756f', SHADOW = '#ea3a1d';
const ICON = { kind: 'flower', seed: 84718 };

// ---------- tiny RGBA canvas + PNG encoder ----------
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
class Img {
  constructor(w, h, bg) { this.w = w; this.h = h; this.d = Buffer.alloc(w * h * 4); if (bg) this.rect(0, 0, w, h, bg); }
  rect(x, y, w, h, col) {
    const [r, g, b] = hex(col);
    for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) {
        const o = (j * this.w + i) * 4; this.d[o] = r; this.d[o + 1] = g; this.d[o + 2] = b; this.d[o + 3] = 255;
      }
  }
  grid(g, x, y, s) {
    for (let j = 0; j < g.n; j++) for (let i = 0; i < g.n; i++) { const c = g.c[j * g.n + i]; if (c >= 0) this.rect(x + i * s, y + j * s, s, s, pal[c]); }
  }
  png() {
    const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcT[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunk = (type, data) => {
      const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
      const td = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
      return Buffer.concat([len, td, c]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0); ihdr.writeUInt32BE(this.h, 4); ihdr[8] = 8; ihdr[9] = 6;
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) this.d.copy(raw, y * (this.w * 4 + 1) + 1, y * this.w * 4, (y + 1) * this.w * 4);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  }
}

// ---------- 5x7 pixel font ----------
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'], C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'], E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'], G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'], I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'], M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'], O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'], R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'], T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'], X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.....', '..#..'], ' ': Array(7).fill('.....'),
};
function text(img, str, x, y, s, col, shadow) {
  for (const [dx, c] of shadow ? [[Math.max(2, Math.round(s / 3)), shadow], [0, col]] : [[0, col]])
    [...str].forEach((ch, k) => FONT[ch].forEach((row, j) => [...row].forEach((p, i) => {
      if (p === '#') img.rect(x + dx + (k * 6 + i) * s, y + dx + j * s, s, s, c);
    })));
}
function dots(img, step, col) { for (let y = step / 2; y < img.h; y += step) for (let x = step / 2; x < img.w; x += step) img.rect(x, y, 2, 2, col); }

// ---------- icons ----------
const iconGrid = (n) => generate(KIND_BY_ID[ICON.kind], ICON.seed, n);
writeFileSync(new URL('icon.svg', OUT), toSVG(iconGrid(32), pal));
for (const [size, n, s] of [[32, 32, 1], [180, 40, 4]]) {
  const img = new Img(size, size, size > 32 ? BG : null), off = Math.floor((size - n * s) / 2);
  img.grid(iconGrid(n), off, off, s);
  writeFileSync(new URL(`icon-${size}.png`, OUT), img.png());
}

// ---------- share image ----------
const og = new Img(1200, 630, BG);
dots(og, 22, '#c9c7bd');
text(og, 'DITHER', 64, 150, 14, INK, SHADOW);
text(og, 'FLORA', 64, 270, 14, INK, SHADOW);
text(og, 'PIXEL SPECIMENS', 66, 410, 4, MUTE);
text(og, 'GROWN FROM CODE.', 66, 450, 4, MUTE);
const picks = ['star', 'lobes', 'spheres', 'bubbles', 'burst', 'spiral', 'cheese', 'flower', 'wreath'];
picks.forEach((id, i) => og.grid(generate(KIND_BY_ID[id], ICON.seed + i * 17, 48), 594 + (i % 3) * 196, 23 + Math.floor(i / 3) * 196, 4));
writeFileSync(new URL('og.png', OUT), og.png());
console.log('wrote assets/icon.svg, icon-32.png, icon-180.png, og.png');
