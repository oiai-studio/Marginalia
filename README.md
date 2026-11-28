# Marginalia

HCI and AI papers, indexed by the design questions they answer and the evidence they actually rest on.

A public, static index of academic papers on human-AI interaction. Each entry is one paper, reduced to a handful of appraisal signals (who was tested, on which model, in what setting) plus a short summary, with a link out to the original. The site doesn't score or rate papers — the editorial act is choosing what goes in, nothing else.

Live at [`marginalia-oiai.vercel.app`](https://marginalia-oiai.vercel.app/).

## Manual research comparison

The standalone `/research-test/` page tests discovery quality before changing the weekly pipeline. It has an editable prompt, GPT-6.2 Astra as the default, and a model selector loaded from the live Vercel AI Gateway catalogue. Every model gets the same Browserbase search and page-fetch tools through Gateway. The response includes clickable URLs, encountered sources, successful fetch markers and tool activity. Sources encountered are not necessarily papers selected in the response.

Runs are independent. Up to six results remain in the browser tab's memory; refreshing clears them. Prompts, credentials and responses are not written to browser storage or the repository by the application. Requests still pass through Gateway and its providers, whose own retention policies apply. For "last week", the server supplies the same seven complete calendar dates before today in London, represented as midnight UTC boundaries. Each result shows that exact window. Publication dates and paper claims still need editorial checking.

Deploy this checkout to Vercel with `vercel deploy --target preview`. Set `MARGINALIA_RESEARCH_PASSWORD` for the Preview environment first. The endpoint fails closed if it is missing. Vercel OIDC is preferred when present; otherwise set the server-only `AI_GATEWAY_API_KEY`. No provider key belongs in the browser. Vercel deployment protection may additionally require signing in to the owning Vercel account.

The page remains static Astro. Vercel serves `api/research.mjs` as a Node function, with a 300-second limit and a 280-second model timeout. All models have a 12-step budget, including a final response step. `npm run dev` previews the page only; use `vercel dev` for the endpoint, with the variables in `.env.example` configured locally. `npm run test:research` checks authentication, catalogue filtering, date instructions, evidence handling and ingestion gates. `npm run check` checks the page.

Vercel hosts the public index and comparison page at the root URL. The comparison page itself does not write entries. The separate weekly ingest below uses the same search function. EPUB generation and Kindle delivery come later.

## Weekly research ingest

The successful search test now feeds the existing extraction and validation process. `scripts/research/search.mjs` is shared with the test page, so its prompt, date rules, tools and model-step budget are identical. A separate structured-output pass copies only the main selected papers from the digest; code rejects titles or URLs absent from that digest. Every selected paper is then resolved by title and identifier against arXiv or Crossref. The registry supplies its metadata, and code checks its publication date against the search window. Missing or imprecise dates, unresolved titles, existing entries and rejected IDs never reach extraction.

The search model supplies the shortlist. The older relevance-scoring filter is not reapplied to that shortlist, because it would change the selection whose discovery quality was tested. GPT-6.2 Astra also extracts from each paper's full text, using the existing closed vocabularies and 40-word finding limit. The default extraction ceiling is 15 papers; surplus and failures appear in the run report. The research run does not drain the historical backlog queue.

`ingest.yml` runs on Fridays at **07:00 UTC** (07:00 London in winter, 08:00 in summer). After the full site build passes, it commits new entries, the run report and the weekly edition directly to main, then triggers a Vercel deploy hook and waits for the public site to report that exact commit. No weekly PR or approval is required. Automatic commits do not trigger GitHub's push-based workflows, so ingestion calls the reusable deployment itself. The hook requires a one-time Vercel Git repository connection; the hook URL is stored only in GitHub Secrets. Vercel reports its build SHA at `/build.json`, which the deployment step checks before reporting success.

`data/research-runs/<window-end>.json` records the digest, sources, tool activity and every decision. `data/editions/<window-end>.json` stores the selected papers' exact published entry markdown, canonical links and content hashes for future EPUB generation. Reruns retain existing snapshots without duplicates and append new successes. The initial edition contains the six validated test papers. Reports are also kept as Actions artifacts for 30 days. A failed run or failed site validation does not publish; a failed deployment can be rerun against the saved publication commit.

GitHub Actions needs the repository secrets `AI_GATEWAY_API_KEY` and `VERCEL_DEPLOY_HOOK`. Vercel's deployment OIDC token does not authenticate an unrelated GitHub runner. The dedicated `marginalia-weekly-research` Gateway key is capped at $10 per month; the same Gateway account covers discovery and extraction. Set the `RESEARCH_MODEL` repository variable to change the scheduled model without editing code. A manual workflow run can override the model, run in dry mode (the manual default), or select legacy retrieval/scoring as a dry-run comparison. Publishing is restricted to research runs on main.

Local commands read `.env.local` (server-only Gateway key):

```sh
npm run research:run                         # discover + resolve + report, no entry writes
RESEARCH_DRY_RUN=0 npm run research:run      # also extract entries and save an edition locally
RESEARCH_INPUT=.research-output/search.json npm run research:run  # resume saved discovery
```

Local diagnostics stay in ignored `.research-output/`. A non-dry run also archives the report under `data/research-runs/`. Paper failures remain visible and do not block unrelated papers; total processing failure exits unsuccessfully. Tool-reported failures or truncated searches stop before ingestion. The legacy `npm run pipeline:run` command remains available for comparison.

## Kindle layout proofs

EPUB styling is being tested separately from weekly delivery. Generate a manual proof from a saved edition:

```sh
npm run epub:proof -- 2026-11-28 01
npm run test:epub
```

Proof 02 adds an original overview before each finding and omits study fields whose values are missing or not applicable. Its cover shows only the closing date, paper count and publication title. Prepare overviews with Astra once, then reuse them when adjusting the layout:

```sh
npm run epub:overviews -- 2026-11-28
npm run epub:proof -- 2026-11-28 02 data/edition-overviews/2026-11-28.json
```

Overview generation needs Gateway credentials. Each paragraph explains the paper's question, approach and design tension in 25–80 words, grounded in the full paper. `data/edition-overviews/` retains the source URL, text hash, model and corresponding saved-entry hash. Rendering fails if an overview is missing or no longer matches its snapshot. Published site entries and their original edition snapshots keep their evidence fields.

The output is under `output/epub/<edition>-proof-<number>/`: an EPUB, its extracted XHTML/CSS, a structural validation report and an interactive `preview.html`. The HTML uses the same content and typography rules, with text-size controls, but it is a browser approximation rather than Amazon's conversion. The EPUB is reflowable, leaves the reader's body font and size available, and includes clickable contents, separate paper sections, stacked study details and links to full papers. It contains the saved published summaries, not full paper text or the broader unvalidated search digest.

Proof numbers give revisions distinct book titles and identifiers so they can be compared on a Kindle. Before enabling weekly generation/delivery, test an EPUB through Send to Kindle at normal and larger text sizes. See [the proof checklist](docs/kindle-proof.md). No Kindle delivery is scheduled yet.

## How a paper gets onto the site

Every entry is selected, resolved, extracted, validated and published automatically. The default weekly research path selects during web discovery; the legacy broad-retrieval path has an additional scoring stage:

```
Find -> resolve identity and date -> deduplicate -> extract full text
     -> snapshot edition -> validate site -> commit and deploy
```

**1. Find.** New candidates come from two places:
- The weekly ingest ([`ingest.yml`](.github/workflows/ingest.yml)) uses the Gateway web-search workflow described above. The earlier arXiv/Crossref retrieval and scoring path remains an explicit manual option.
- Rob finds papers by hand (e.g. from a running ChatGPT conversation) and hands over a list of titles/identifiers.

**2. Resolve.** Every candidate is checked against the arXiv/Crossref APIs before anything is written — never taken on trust. A title recalled from a chat can be transposed, near-miss, or simply invented, so the resolver fuzzy-matches the claimed title against the real record and only proceeds on a strong match. Anything that doesn't resolve is dropped into [`data/unresolved.csv`](data/unresolved.csv) for a human to chase down or discard, never guessed at.

**3. Extract.** Only once a paper is confirmed real does an LLM (GPT-6.2 Astra) read its full text and fill in a fixed set of fields — see [What the LLM does](#what-the-llm-does) below.

**2. Judge (legacy retrieval only).** Broad API retrieval casts a wide net, so the legacy path scores each candidate on relevance, design usefulness, evidence and novelty, then selects in code. Its near-miss table remains available for comparison. The research path uses the web-search shortlist and records registry, date and extraction exclusions instead.

**5. Validate and publish.** Valid entries are written to `src/content/entries/` with `status: published`. The full site build checks their schema, findings, duplicates and source links before GitHub Actions commits them directly to main and deploys the site. Rob explicitly removed the human-merge gate on 2026-11-28.

## What the LLM does

The extraction model's job is narrow on purpose: read one paper's full text and extract facts into a fixed schema (see [`docs/planning/CONTENT-MODEL.md`](docs/planning/CONTENT-MODEL.md)). It does not judge relevance, write opinions or decide what ships. Selection belongs to research discovery, with registry and automated validation checks before publication.

Hard rules it follows (the full prompt is in [`docs/planning/PIPELINE.md`](docs/planning/PIPELINE.md)):

- **Extract only what the paper states.** No inferring, estimating, or filling gaps from outside knowledge. If a paper doesn't name the model it tested, the field says `not reported` — that's a correct answer, not a failure.
- **Never lift the abstract.** Every summary word is freshly written, in the site's plain house style (see [`docs/planning/STYLE.md`](docs/planning/STYLE.md)), capped at 40 words.
- **Closed vocabularies only.** Theme, tags, study type, and setting all come from fixed lists. A build-time check ([`scripts/validate-entries.mjs`](scripts/validate-entries.mjs)) fails hard on anything outside them, or over the word cap — so a bad extraction can't quietly reach the site.

## What the human does

Routine weekly publication is automatic. Rob can still maintain the system when needed:

- **Inspects failures when needed.** Run reports retain selection, exclusions and extraction failures; they do not require weekly approval.
- **Tunes the workflow.** Adjust the prompt, model, vocabulary or extraction limits when the results need improvement.
- **Maintains the reject list.** Papers removed from the index go in [`data/rejected.txt`](data/rejected.txt) so the weekly ingest never resurfaces them.
- **Breaks ties.** If a paper's primary theme is a genuine coin toss, or an extraction needs a tag outside the closed list, that's flagged for a human call — the LLM never invents a value to fill the gap.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Build the static site (runs `validate` first) |
| `npm run validate` | Check every entry against the content model — closed vocabularies, word caps, required fields |
| `npm run ready` | List queued entries so you can review them without opening twenty files |
| `npm run pipeline:run` | Run the weekly ingest by hand (arXiv/Crossref search → resolve → extract → write) |
| `npm run import:backlog <file.csv...>` | Resolve a CSV of `identifier,title,date_found` rows against arXiv/Crossref |
| `npm run import:seed` | Fast-track the IDs listed in [`data/backlog-seed.txt`](data/backlog-seed.txt) straight through extract + write |

Discovery and extraction need `AI_GATEWAY_API_KEY` set in the environment (see [`.env.local`](.env.local) for local runs, or the `ingest.yml` GitHub Actions secret for the real pipeline).

## Where things live

```
src/content/entries/    one markdown file per paper — the actual content
data/                   working state: unresolved rows, the backlog queue, the reject list
scripts/                the pipeline itself (fetch, resolve, extract, write, validate)
docs/planning/          the specs: content model, design system, pipeline, style, import
docs/v1-todo.md         current status and open threads
```

## The rest of the spec

This README covers the pipeline. For everything else — the content schema, the closed vocabularies, the visual design, the house writing style, and the non-goals that keep the site small — start at [`docs/planning/CLAUDE.md`](docs/planning/CLAUDE.md).

## Kindle delivery

The Friday research workflow can build, validate and email the saved edition after successful Vercel publication. See [account setup, testing and delivery recovery](docs/kindle-delivery.md). Delivery remains disabled until the mail secrets are configured, a test is checked, and `KINDLE_DELIVERY_ENABLED=true` is set.
