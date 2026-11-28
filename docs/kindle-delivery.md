# Weekly Kindle delivery

Friday 07:00 UTC runs the existing GitHub research workflow. It resolves and extracts new papers, saves the edition, generates short full-paper overviews using Astra, validates the website, commits entries and overview supplements directly to main, and verifies the Vercel deployment. Once enabled, a dependent job builds and sends the EPUB. Nothing runs on Rob’s computer for the scheduled job.

The book includes the same saved overviews and deterministic glyphs as the website. A failed optional overview is omitted rather than replaced with a placeholder; validated findings still publish. Existing valid overviews are cached. Empty editions send nothing. Regular editions have stable dated titles and identifiers without proof labels; a test uses the separate Proof 05 identity.

## One-time account setup

1. Open Amazon → Manage Your Content and Devices → Preferences → Personal Document Settings. Identify the target Kindle’s email address. The sender must be in Approved Personal Document E-mail List. Personal Document Archiving should be enabled to keep the edition in the Kindle library.
2. In this repository’s Settings → Secrets and variables → Actions, add repository secrets `KINDLE_FROM` (Gmail sender address), `KINDLE_TO` (target @kindle.com address), and `KINDLE_SMTP_PASSWORD` (a Gmail app password). Keep all values out of commits, chat and logs. Gmail app passwords require 2-Step Verification; use a dedicated app password for Marginalia, not the account password.
3. Run the **Kindle edition** workflow on main with edition `2026-11-28`, `test=true`, `send=true`. The test builds, passes EPUBCheck, uploads a downloadable artifact and sends one attachment through Gmail SMTP over TLS. No research/model calls happen in this delivery workflow.
4. Confirm the book appears on the Kindle after sync, then check page breaks, glyph contrast, title wrapping, overviews, native contents and source links at normal and larger fonts.
5. Set repository **variable** `KINDLE_DELIVERY_ENABLED` to `true`. The next successful Friday publication delivers automatically. Set it to `false` to stop future sends without disabling research or the website.

For a preparation-only smoke test use `send=false`; no mail credentials are needed and the EPUB is retained as a GitHub Actions artifact for 90 days. Local preparation is `KINDLE_EDITION_ID=2026-11-28 npm run kindle:prepare`. Proof preparation adds `KINDLE_TEST=true`.

Account references: [Amazon Send-to-Kindle email guidance](https://www.amazon.co.uk/gp/help/customer/display.html?nodeId=G7NECT4B4ZWHQ8WV) and [Google app passwords](https://support.google.com/accounts/answer/185833).

## Delivery records and recovery

The send job is serialized and restricted to main. It checks the exact prepared EPUB hash and requires EPUBCheck 5.4.0 to report zero errors and warnings. Each attachment is capped at 30 MB, leaving room for MIME encoding within Amazon’s email limit. The SMTP sender/recipient/password are read from secrets only; artifacts contain the EPUB and validation reports, without account details.

Before contacting SMTP, the job commits a `sending` claim to `data/kindle-deliveries/YYYY-MM-DD.json` (or `YYYY-MM-DD-test-05.json`). Only after Gmail accepts the message does it commit `smtp-accepted` and the message identifier. Rerunning an accepted edition skips the send. These records indicate mail-server acceptance, not successful Amazon conversion or confirmed device receipt.

If SMTP fails, the job records `uncertain` and fails visibly in GitHub Actions. If the runner stops during sending or cannot save its final receipt, the durable claim remains. Both states block automatic resending because SMTP might already have accepted the message. Check Gmail Sent, Amazon’s response and the Kindle before deliberately removing that edition’s receipt and retrying. Do not delete a claim just because a run failed. GitHub Actions notifications provide failure alerts; delivery is not silently reported as successful.

The weekly workflow can be rerun to retry an unsent edition after a build/deployment failure. A delivery failure does not undo the already published site. Editing content after an edition has been accepted does not silently send another edition with the same date.

## Generated covers and issue numbers

Each non-empty edition has a stored `editionNumber`, beginning with 1 for the first saved edition. New non-empty editions receive the next number; retries and added papers retain the original number. Empty weeks consume no number. The cover uses the existing closing date, not the proof revision or build date.

The builder generates a 1600 × 2560 JPEG matching Rob’s minimal reference: “Edition 1” on white, an abbreviated date on a grey band, and white “Marginalia” on a black lower field. The source font is bundled Fontsource Arimo Regular. Type is converted to paths before rasterisation so host fonts cannot change the cover. No additional model calls are needed.

The image is embedded as the EPUB 3 `cover-image`, linked through the Kindle-compatible cover metadata and guide, and displayed in the opening XHTML page. This gives Amazon the cover information needed for conversion; the library thumbnail still needs a Send-to-Kindle device check. Proof 05 has a separate identity from the previously tested proofs.
