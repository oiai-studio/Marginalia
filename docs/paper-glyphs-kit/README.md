# Paper glyphs

A paper titled "Shared mental models in human-AI pair writing" with three authors from one university turns into a wide block of red and orange letterforms with three ink dots scattered through it. Render it again tomorrow and you get exactly the same picture. Change one word of the title and you get a different one.

This folder is the renderer from the playground, lifted out so it can run inside your own app. It's one JavaScript file with no dependencies, plus your preset, so you can draw the marks at build time on the static site or live in the browser.

![Nine sample papers rendered with the default preset](preview.png)

## What's in the folder

| Path | What it is |
| --- | --- |
| `src/paper-glyph.js` | The renderer. An ES module with no dependencies that works in Node 16+ and any modern browser. |
| `presets/rob-default.json` | Your settings from the playground, including the TYPEFACE-TYPEFACE glyph outlines. |
| `examples/papers.json` | The nine sample papers (invented data). |
| `examples/build.mjs` | Writes one SVG per paper plus a contact sheet to `examples/out/`. |
| `examples/browser.html` | The same thing rendered in the browser. |

## Quick start takes two commands

```bash
node examples/build.mjs        # writes examples/out/*.svg and index.html
npx serve .                    # then open /examples/browser.html
```

In your own code:

```js
import { createRenderer } from './paper-glyph.js';
import preset from './rob-default.json' with { type: 'json' };

const render = createRenderer(preset);   // parse the preset once
const svg = render({
  title: 'Shared mental models in human-AI pair writing',
  theme: 0, inst: 'uni', authors: 3, insts: 1, trust: 55, month: 4,
});
```

`render` returns a complete `<svg>` string with a 100 × 100 viewBox. Write it to a file and use `<img src>`, or put it inline. Pass `{ size: 56 }` to `createRenderer` to add width and height attributes, and `{ title: false }` to drop the `<title>` element when the glyph sits next to its visible title anyway.

For the GitHub Pages site I'd render at build time. Generate one SVG per paper during the ingest step, save it next to the paper's page, and the site ships plain files with no runtime cost.

## Each piece of metadata drives one visual job

| Field | Type | Drives | Default if missing |
| --- | --- | --- | --- |
| `title` | string | Layout, glyph choice, every random decision | required |
| `theme` | 0–4, or a theme name | Hue family from the palette | 0 |
| `inst` | `uni`, `ind` or `mix` | Structure (off in your preset) | `uni` |
| `authors` | number | One author gets a big hero glyph; more authors become ink dots (capped at 40) | 2 |
| `insts` | number | Tonal colour bands (off in your preset) | 1 |
| `trust` | 0–100 | Glyph size and opacity (off in your preset) | 50 |
| `month` | 1–12, or pass `date` | Hue drift (off in your preset) | 6 |

Theme numbers follow your five themes: 0 collaborating with AI, 1 supervising AI, 2 relationships with AI, 3 interacting with AI, 4 designing with AI. Strings work too: `theme: 'supervising'` matches by prefix.

arXiv doesn't give you affiliations reliably. OpenAlex does: each work lists its authorships, and each institution has a `type` field (`education`, `company` and so on), so you can derive `inst` and `insts` there. That belongs in the ingest pipeline, alongside the tagging step.

## How a title becomes a picture, in seven steps

The code in `renderPaperGlyph` follows these steps in order, with matching comments, so this section doubles as a map of the file.

**1. Title to tokens.** The title is lowercased and stripped to letters, digits and spaces, with hyphens treated as spaces. Stop words (of, the, with, how and 30 or so others) are dropped. Every letter becomes a token, and a space token goes between words so the word shapes survive as gaps. Rare letters (q z x j k v) and the first letter of each word are marked to take a 2×2 cell.

**2. Grid width.** The renderer estimates the area (big tokens count as 3) and sets the column count to `ceil(sqrt(area × aspect))`. Your aspect of 1.35 makes the block a bit wider than it is tall. With a solo author, the first letter is promoted to a 3×3 hero glyph.

**3. Packing.** Tokens are placed in reading order into the first free cell. A big token that won't fit (because it would run off the right edge or hit an occupied cell) shrinks until it does. Spaces and any leftover cells are recorded as free, because that's where the author dots land.

**4. Fitting the square.** The grid is scaled into a 100 × 100 box. `xc` and `xr` add empty columns and rows, and `ax`/`ay` (0, 0.5 or 1) anchor the block inside the box. Yours is anchored top left with one empty column.

**5. Colour.** Colour maths runs in OKLCH, a colour space where equal numeric steps look like equal visual steps, so jitter stays even across hues. Each glyph starts from its theme's hue, then gets its own nudge in hue (up to ±`jitter`, which is 40° in your preset, the maximum) and lightness. `chroma` scales saturation (yours is 1.5, also the maximum). Colours that fall outside what a screen can show keep their hue and lightness and lose saturation until they fit.

**6. Drawing with overprint.** Every shape sits in a unit box and is placed with one transform: translate, scale, rotate. With overprint on, each colour shape gets a second print underneath in the "support" hue (two places along the palette from the theme), offset down and right by `overOff × cell`. Both layers use `mix-blend-mode: multiply`, so overlaps darken the way stacked inks do; on dark paper this switches to `screen`. Author dots go on last, in ink.

**7. Finish.** Riso grain is an SVG noise filter on the ink layer. It's off in your preset, so your SVGs contain no filters at all.

### Every random decision is stateless

Nothing uses `Math.random()`. The title is hashed (FNV-1a, a simple 32-bit string hash) into a seed, and each decision calls `rnd(seed, index, channel)`, which mixes the three numbers into a value between 0 and 1. Hue jitter uses channel 1, lightness channel 2, ink-or-colour channel 3, and so on. Because each decision has its own channel, switching one setting off never reshuffles the others. A paper keeps its look as you tune the system, which matters once a few hundred of them are published.

## Your preset, key by key

| Key | Yours | What it does |
| --- | --- | --- |
| `enc.stop` / `gaps` / `rare` / `caps` | all on | Stop-word stripping, word gaps, 2×2 rare letters, 2×2 first letters |
| `ch.theme` / `authors` | on | Theme hue, author hero and dots |
| `ch.structure` / `zones` / `trust` / `drift` | off | The other four metadata channels |
| `aspect` | 1.35 | Block shape; above 1 is wider |
| `xc`, `xr` | 1, 0 | Empty columns and rows |
| `ax`, `ay` | 0, 0 | Anchor: top left |
| `over`, `overOff` | on, 0.10 | Overprint and its offset as a fraction of a cell |
| `pad`, `margin` | 0, 0 | Space inside each cell and round the edge |
| `jitter`, `chroma`, `ink` | 40, 1.5, 0 | Hue spread, saturation, share of shapes printed in ink |
| `riso` | off | Grain and misregistration |
| `pal` | white paper, Riso hues | Paper, ink and one hue per theme |
| `kit` | a–z mapped to TYPEFACE-TYPEFACE | Shape id, rotation and fill for each letter. Digits borrow a–j, turned 90° with the fill inverted |
| `shapes` | 62 glyphs | Custom shapes: `body` is SVG markup, `t` is `[tx, ty, scale]` fitting it into the unit box, `line` marks stroke-only shapes |

## The playground and this package read the same preset file

Paste `rob-default.json` into the playground's "load pasted settings" box to keep tuning it visually, then use "copy settings" and save the result over the preset. `loadPreset` accepts the playground's export as it is, so you don't need to clean it up. The parity check I ran renders all nine sample papers byte for byte identically in both.

To add a new font to the system, load it in the playground and copy the settings out. The glyph outlines and their fit transforms come along in `shapes`.

## Before you ship

- **Titles are identity.** The title seeds everything, so a fixed typo gives the paper a new picture. If that bothers you, pass a stable string (the arXiv ID plus the title, say) as `title` and show the real title separately.
- **Only load presets you made.** The `body` of each custom shape goes into the SVG as it is. Your own presets are fine; don't accept presets from strangers without sanitising them.
- **Check the font licence.** The preset contains the outlines of TYPEFACE-TYPEFACE. Publishing marks built from them on a public site counts as redistributing them in image form, so check the licence allows it.
- **Blend modes need a real renderer.** Browsers and most SVG tools honour `mix-blend-mode`. Some rasterisers and email clients ignore it, in which case overlaps print flat rather than multiplied. Rasterise in a browser (Playwright, say) if you need PNGs for social cards.
- **Treat them as decoration.** Each SVG carries `role="img"` and the title as its label. Where the visible title sits right next to the glyph, use `alt=""` on the `<img>`, or `{ title: false }` inline, so screen readers don't read the title twice.

## Handing it to Claude Code

Drop the folder into the site repo and give it something like this:

> Add `paper-glyphs/` to the build. During ingest, map each paper to `{ title, theme, inst, authors, insts, trust, month }` (affiliations from OpenAlex), render with `createRenderer(preset)` and write `glyph.svg` beside each paper page. Show it at 56px in the list and 320px on the paper page. Don't change `src/paper-glyph.js`; tune the look by editing the preset.
