// Render every specimen into one SVG contact sheet: node tools/sheet.mjs [seed] [paper|night] > assets/sheet.svg
import { KINDS, PALETTES, generate } from '../flora.js';

const seed = Number(process.argv[2] ?? 84718), theme = process.argv[3] ?? 'paper';
const pal = PALETTES[theme], n = 64, cols = 9, gap = 16, cell = n + gap;
const rows = Math.ceil(KINDS.length / cols), W = cols * cell + gap, H = rows * cell + gap;
const bg = theme === 'paper' ? '#ebe9df' : '#121214', dot = theme === 'paper' ? '#17171b33' : '#ebe9df22';
const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 3}" height="${H * 3}" shape-rendering="crispEdges">`,
  `<defs><pattern id="d" width="4" height="4" patternUnits="userSpaceOnUse"><rect x="1.8" y="1.8" width=".4" height=".4" fill="${dot}"/></pattern></defs>`,
  `<rect width="${W}" height="${H}" fill="${bg}"/><rect width="${W}" height="${H}" fill="url(#d)"/>`];
KINDS.forEach((k, i) => {
  const g = generate(k, seed + i * 17, n), ox = gap + (i % cols) * cell, oy = gap + Math.floor(i / cols) * cell;
  out.push(`<g transform="translate(${ox} ${oy})">`);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; ) {
    const c = g.c[y * n + x]; let e = x + 1;
    while (e < n && g.c[y * n + e] === c) e++;
    if (c >= 0) out.push(`<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${pal[c]}"/>`);
    x = e;
  }
  out.push('</g>');
});
out.push('</svg>');
process.stdout.write(out.join('\n') + '\n');
