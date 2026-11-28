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

## Validation completed for Proof 01

- Four EPUB-specific tests cover snapshot integrity, exclusion of the broader search digest, XML escaping, unsafe URLs, distinct proof identities, packaging and navigation.
- The ZIP's first entry is the uncompressed EPUB mimetype. XML, manifest, spine and 54 internal references pass structural checks.
- EPUBCheck 5.4.0 reports zero errors and zero warnings. It does not validate the eventual appearance of Amazon's converted file.
- The browser proof was inspected at normal and extra-large type. The reading frame stays 600 pixels wide as the text grows, and the contents link navigates correctly.

Generated artifacts and external validation tools stay under ignored `output/` and `.research-output/`. The book builder uses Node.js, the existing frontmatter parser and Python's standard library. No model call is needed to produce a proof from the saved edition.
