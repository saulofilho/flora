# DITHER FLORA

**Pixel specimens grown from code.** Dithered blobs, stars, spirals, bursts and cells drawn by scalar fields, contour bands and ordered dither on a tiny grid. No image assets are involved: every specimen is computed from a seed, and every reroll is a new one.

![Contact sheet of all 26 specimens on paper](assets/sheet-paper.svg)

![The same specimens on the night background](assets/sheet-night.svg)

---

## Contents

- [Quick start](#quick-start)
- [Install it](#install-it)
- [Using the page](#using-the-page)
- [The specimens](#the-specimens)
- [How it works](#how-it-works)
- [Adding a specimen](#adding-a-specimen)
- [Exports](#exports)
- [Contact sheets from the command line](#contact-sheets-from-the-command-line)
- [Icons and share image](#icons-and-share-image)
- [Project layout](#project-layout)
- [Deploying to GitHub Pages](#deploying-to-github-pages)

## Quick start

The project is plain HTML and one ES module. There is no build step and no dependencies.

Browsers do not load ES modules from `file://`, so serve the folder with any static server:

```bash
python3 -m http.server 9013
```

Then open <http://localhost:9013>.

## Install it

DITHER FLORA is an app: install it from the browser menu ("Install", or "Add to Home Screen" on a phone) and it opens in its own window, also without internet. `sw.js` lists the files it keeps; it is generated, and needs a rebuild when a file is added, renamed or removed.

## Using the page

| Control | Key | What it does |
| --- | --- | --- |
| **Reroll** | `R` | New seed for the whole gallery. The seed is kept in the URL (`?seed=84718`), so a good set can be shared or reopened. |
| **Animate** | `Space` | Slowly moves each specimen: metaballs drift, polar shapes rotate, noise fields flow. |
| **Night / Paper** | `T` | Switches between the cream dotted paper and the black background. Each has its own tuned palette. |
| **Grid size** | | 48, 64, 80 or 96 pixels per side. Bigger grids give finer detail and the same shapes. |
| **Sheet PNG** | | Downloads every specimen on one dotted sheet. |

Click a specimen to open its detail view: a large render, a zoomed crop of its centre, its seed and pixel count, buttons to step through specimens (`←` `→`), reroll only that one, and download it as PNG or SVG.

## The specimens

| # | Name | Built from |
| --- | --- | --- |
| 01 | Lobes | Metaballs in orange, green and yellow contour bands, purple halo |
| 02 | Halo | Metaball ring with a hollow centre |
| 03 | Contour | Thin alternating outlines around merged balls, hollow inside |
| 04 | Star | Polar star `R(θ) = r(1 + a·cos kθ)` with concentric bands and scattered pixels |
| 05 | Spheres | Overlapping balls lit by a fixed light, shaded with a 4-step ramp and Bayer dither |
| 06 | Mosaic | Coarse blocks whose density falls off from the centre, some hollow |
| 07 | Bubbles | Many small metaballs, each with purple, blue, green and yellow rings |
| 08 | Spiral | Logarithmic arms coloured by angle, dissolving toward the edge |
| 09 | Burst | Random spikes in polar form plus thin rays |
| 10 | Pollen | Radial gradient from purple to yellow with a stochastic, eroded edge |
| 11 | Dust | Particle ellipse coloured along its axis, red to yellow |
| 12 | Shards | Overlapping triangles, each split into a light and a dark facet |
| 13 | Web | Concave star membrane in pastel noise, with holes rimmed in ink |
| 14 | Vortex | Elliptical bands with a dark eye and glitched, shifted rows |
| 15 | Isles | Noise islands drawn as outlines only, with misregistered colour copies |
| 16 | Drip | Stacked sine bands with streams falling from the lower edge |
| 17 | Static | Star-shaped field filled with multicolour per-pixel noise |
| 18 | Cheese | Orange metaball body with metaball holes ringed in ink and yellow |
| 19 | Peanut | Two lobes drawn as sketchy contour lines in red, blue and ink |
| 20 | Splat | Dark core with satellite droplets tied by lines, lilac spots inside |
| 21 | Flower | Polar petals with a dark spot on each petal |
| 22 | Molecule | Small yellow and blue atoms along a diagonal, ink cores where they crowd |
| 23 | Trefoil | Three rings joined at the centre, with a lattice texture |
| 24 | Blocks | Large blocks around a blue core, with drips below |
| 25 | Twins | Two big lobes and satellites, blue skin over a dithered red body |
| 26 | Wreath | Wavy star outline in rainbow bands with a purple offset shadow |

## How it works

Everything lives in [`flora.js`](flora.js).

### 1. The grid

A specimen is a `Grid`: an `n × n` array of palette indices, where `-1` means empty. Fields are evaluated in normalised coordinates `u, v ∈ [-1, 1]`, so a shape looks the same at every grid size. The grid is drawn one rectangle per pixel and scaled up with `image-rendering: pixelated`, so edges stay hard.

### 2. Fields

Each specimen starts with one or more scalar fields:

- **Metaballs**: `Σ rᵢ² / dᵢ²`. The value is 1 on the surface and grows toward the centres, so nearby balls merge into one blob.
- **Polar outlines**: `R(θ) / ρ`, which is 1 on a radial outline such as a star, a flower or a spiky burst, and greater than 1 inside. Its level sets are scaled copies of the outline, which gives the concentric star bands.
- **Value noise / fBm**: hashed lattice noise in a few octaves, used for islands, ragged edges and colour fields.

### 3. Contour bands

`paint(grid, field, stops, options)` turns a field into colour. `stops` is a list of `[threshold, colour]` pairs. A pixel takes the colour of the highest threshold its value reaches. A colour can be:

- a palette index,
- `-1`, to cut a hole,
- `null`, to leave the pixel as it is,
- an array, to pick a colour per pixel. This makes the multicolour speckle.

Before the threshold test the value is perturbed. That perturbation is the dither:

- `bayer`: a 4×4 ordered Bayer matrix, which gives the regular checker transitions between bands,
- `jitter`: a per-pixel hash, which gives the noisy, grainy transitions.

Options `inside` and `outside` limit painting to pixels that are already filled or empty. That is how holes are cut only within a body, or how spots are placed on one.

### 4. Finishing passes

| Pass | Effect |
| --- | --- |
| `rim(g, r, colours, p)` | Grows ragged halo rings around the shape, one colour per ring, each pixel kept with probability `p` |
| `fringe(g, layers)` | Adds offset copies of the shape in other colours behind it, like misregistered print |
| `scatter(g, r, count, colours, dist)` | Throws loose pixels out from the body |
| `glitchRows(g, r, amount, prob)` | Shifts whole rows sideways |
| `edgesOnly(g)` | Keeps only the outline of a shape |
| `line(...)` | Bresenham lines, used for rays and the tethers between droplets |

### 5. Palette

Eleven named colours (`ink`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `lilac`, `pink`, `lime`, `white`) with two sets of values: `paper` for the cream background and `night` for the black one. On night, `ink` becomes a dark navy, so dark cores stay readable against black.

### 6. Seeds and determinism

`generate(kind, seed, n, t)` builds a seeded `mulberry32` generator from the seed and the specimen's id. The same seed, grid size and time always give the same pixels. Animation only changes `t`, which moves ball positions and polar phases while the seeded structure stays put.

## Adding a specimen

Append an object to `KINDS` in `flora.js`:

```js
{
  id: 'eye', name: 'Eye',
  make(r, n, t, s) {
    const g = new Grid(n);
    const f = polar((th) => 0.5 + 0.08 * Math.cos(2 * th + t));
    paint(g, f, [[1, blue], [1.4, yellow], [2.2, ink], [3, -1]], { bayer: 0.3, seed: s });
    rim(g, r, [red, yellow], 0.5);
    return g;
  },
},
```

- `r` is the seeded random function. Use it, not `Math.random`, to keep seeds reproducible.
- `n` is the grid size.
- `t` is time, in arbitrary units, and is 0 when not animating.
- `s` is the integer seed, for the hash-based dither.

The gallery, detail view, exports and contact sheet pick it up automatically.

## Exports

- **PNG** (detail view): the specimen at 16× scale, transparent background.
- **SVG** (detail view): `toSVG(grid, palette)` merges each horizontal run of one colour into a single `<rect>`, with `shape-rendering="crispEdges"`. The pixels become vector artwork: scale it to any size and the edges stay sharp.
- **Sheet PNG** (header): every specimen on the current background, with the dot grid.

Exports use the current seed, grid size, theme and animation frame.

## Contact sheets from the command line

`tools/sheet.mjs` imports the same module in Node (no dependencies) and writes an SVG sheet of all specimens:

```bash
node tools/sheet.mjs 84718 paper > assets/sheet-paper.svg
```

```bash
node tools/sheet.mjs 84718 night > assets/sheet-night.svg
```

The arguments are the seed and the theme. The images at the top of this README were made this way.

## Icons and share image

`tools/brand.mjs` draws the favicons and the link-preview image with the same engine. It encodes PNGs itself with `node:zlib`, so it needs no dependencies:

```bash
node tools/brand.mjs
```

| File | Use |
| --- | --- |
| `assets/icon.svg` | Favicon (the Flower specimen on a 32 grid, as vector rects) |
| `assets/icon-32.png` | PNG favicon fallback |
| `assets/icon-180.png` | Apple touch icon, on the paper background |
| `assets/og.png` | 1200×630 share image: pixel-font title and nine specimens |

![Share image](assets/og.png)

`index.html` links them with `<link rel="icon">`, `<link rel="apple-touch-icon">`, and Open Graph and Twitter card tags. Social sites need absolute URLs, so `og:image`, `twitter:image`, `og:url` and the canonical link point to `https://saulofilho.github.io/flora/`. Change those four if the site moves.

## Project layout

```
index.html        page: gallery, controls, detail dialog, exports
flora.js          engine: palette, noise, Grid, paint and passes, KINDS, toSVG
tools/sheet.mjs   Node script that writes an SVG contact sheet
tools/brand.mjs   Node script that writes the favicons and the share image
assets/           contact sheets, favicons and the share image
```

## Deploying to GitHub Pages

The site is static and uses relative paths, so it runs from the repository root. In the repository settings, under **Pages**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`. The site is then served at `https://saulofilho.github.io/flora/`.
