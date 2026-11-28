# Paper glyph integration

`paper-glyph.js` and `rob-default.json` are byte-for-byte copies of Rob’s supplied `docs/paper-glyphs-kit` renderer and preset. Retain the original kit README and its font-licence notes alongside the source. Change the supplied preset and this copy together when tuning artwork; the parity test catches accidental drift.

`index.mjs` adapts Marginalia’s five primary theme slugs to renderer indices. Title, primary theme and verified full author count are the active inputs. Missing author counts disable that channel. The SHA-256 asset key includes the preset and effective inputs, so updates invalidate cached files. No model or browser code runs to generate the website artwork.

Astro generates static SVG endpoints for published entries. The EPUB builder rasterises the same SVG to a 512px PNG, preserving multiply overprinting. Both display the artwork decoratively above the title.
