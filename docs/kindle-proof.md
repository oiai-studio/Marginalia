# Test the reading experience before connecting delivery

Proof 01 uses the seven saved paper briefs in `data/editions/2026-11-28.json`. The website and weekly publishing workflow remain independent of this manual proof process.

The first layout uses a monochrome title page, a clickable contents list and one paper section per spine document. Each paper has its title, authors and publication details, the original published finding, stacked study signals, a source link and a return link. Body typography inherits the reader's font and base size. There are no fixed-width metadata tables, embedded fonts, forced background colours or reproduced paper abstracts.

## Check the device, then adjust one proof at a time

1. Send Proof 01 through Amazon's Send to Kindle service and open it on the target Kindle. The EPUB needs Amazon's conversion; a browser proof does not show those conversion results.
2. Check the title page and contents. Tap a paper, use the Kindle's native contents menu, and return through the in-book contents link.
3. Read a short title and a long title at the usual text size, then increase the reader's font size. Check wrapping, paragraph spacing, page breaks and whether the study details feel too dense or too small.
4. Check a long model list and institution list. They must wrap without clipping. Check the original-paper link while online.
5. Report the Kindle model, font/text-size preference and the locations that felt wrong. Photos of the device can help identify pagination and spacing problems, but text feedback is enough to start.
6. Make the agreed layout changes and generate Proof 02. Compare it against Proof 01 before connecting unattended delivery.

The first proof is a summary digest, not a bundle of paper PDFs. Its original-source links remain available for deeper reading.

## Proof 02 puts the question before the findings

Each paper now opens with a short overview explaining what the authors attempted to explore, how they approached it, and the design question that makes it interesting. The paragraph comes before "What they found" and avoids repeating the findings. Astra drafts the overview from the full paper; cached paragraphs can be edited for clarity without rereading or repaying for every paper. Overview records bind to the exact saved snapshot and retain the source URL and full-text hash. They supplement the digest rather than changing the public index's content schema.

The Kindle brief omits metadata values such as "not reported", "n/a" and "not applicable". A reported participant count or population can appear on its own; the entire block disappears if both are missing. Other missing fields and empty study-details sections also disappear. This is a reading-layout choice: source entry and edition evidence fields remain intact.

The cover shows the closing date, **27 November 2026**, instead of the full date range. The reading-proof/date block, explanatory copy and cover Contents link have been removed. Proof identifiers remain in the book metadata for comparing revisions. The separate contents page and native navigation remain available.

Build this revision with `npm run epub:proof -- 2026-11-28 02 data/edition-overviews/2026-11-28.json`. Proof 01's generated files are retained separately. Ten EPUB tests pass, structural checks cover 53 internal references, and EPUBCheck 5.4.0 reports zero errors and zero warnings. The updated browser proof was checked at normal and enlarged type.

## Validation completed for Proof 01

- Four EPUB-specific tests cover snapshot integrity, exclusion of the broader search digest, XML escaping, unsafe URLs, distinct proof identities, packaging and navigation.
- The ZIP's first entry is the uncompressed EPUB mimetype. XML, manifest, spine and 54 internal references pass structural checks.
- EPUBCheck 5.4.0 reports zero errors and zero warnings. It does not validate the eventual appearance of Amazon's converted file.
- The browser proof was inspected at normal and extra-large type. The reading frame stays 600 pixels wide as the text grows, and the contents link navigates correctly.

Generated artifacts and external validation tools stay under ignored `output/` and `.research-output/`. The book builder uses Node.js, the existing frontmatter parser and Python's standard library. Once the optional overviews are prepared, rendering a proof makes no model calls.

## Proof 03 adds the paper glyphs

The supplied renderer and preset are preserved unchanged in `src/lib/paper-glyphs/`, with the original kit under `docs/paper-glyphs-kit/`. Each paper gets the same deterministic artwork on the website and in the EPUB. The title seeds the layout; the primary theme selects the palette. Full author counts were recovered from arXiv metadata for existing entries and are carried forward by weekly ingestion. Historical edition snapshots remain unchanged; where they predate `author_count`, the proof builder reuses the current entry’s verified count only when its source URL still matches the snapshot.

The website displays SVGs at 80px, left aligned above the paper title. The book embeds 512px PNGs at a modest reading size (4.5em, capped at 35% of the column). PNGs preserve multiply overprinting without relying on Kindle SVG support. A non-breaking opener groups the glyph with its title; each paper remains its own spine document. Actual pagination still needs Amazon conversion and a device test.

Build with `npm run epub:proof -- 2026-11-28 03 data/edition-overviews/2026-11-28.json`. The browser proof offers Colour and Greyscale approximation; the latter is only a colour filter, not an e-ink display simulation. Proofs 01 and 02 remain separate. Fourteen EPUB tests pass, structural validation checks 67 internal references, and EPUBCheck reports zero errors or warnings. Browser checks cover the website and the book opener in colour and greyscale at normal and large text.

No additional AI calls are needed for artwork. The renderer runs locally at build time; `sharp` flattens the EPUB PNGs with librsvg. Tests cover deterministic identity, the five theme mappings, unknown author counts, source-kit parity, multiply blending and embedded book assets.

## Shared overviews on the website

Expanded website entries reuse the saved edition overview before "What they found". Build-time imports pick up future supplements automatically; displaying an overview makes no model calls. Missing overviews add no placeholder. The lookup validates the snapshot checksum, overview length and source URL, and only displays prose while the current paper’s title, authors, source, publication details, theme, signals and finding still match the saved context. Adding an author count does not invalidate prose. Website rendering does not itself schedule overview generation or Kindle delivery.

## Delivery integration

The manual proof scripts now also support regular editions without proof labels. The gated weekly delivery workflow and one-time account setup are documented in [kindle-delivery.md](kindle-delivery.md). Device receipt and layout must still be checked on the target Kindle; SMTP acceptance alone does not establish either.

## Proof 04 adds an actual cover image

Rob confirmed that Proof 03 arrived on his Kindle and its reading layout displayed correctly. Its library tile lacked a cover. Proof 04 embeds a generated JPEG, cover metadata and an opening cover page. The design includes Marginalia, edition 001, the closing date and four paper glyphs. The EPUB brief layout is preserved.

## Proof 05 matches the supplied minimal cover

The cover follows Rob’s reference: three white, grey and black fields, Arimo Regular type, an unpadded edition number, an abbreviated closing date and reversed Marginalia lettering. The saved issue numbering, cover metadata and reading layout remain the same.
