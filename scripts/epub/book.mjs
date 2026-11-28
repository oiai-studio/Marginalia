import { createHash } from 'node:crypto';
import matter from 'gray-matter';
import { validateOverview } from './overview-validation.mjs';

export const escapeXml = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const nice = value => ({ 'n/a': 'Not applicable', 'not reported': 'Not reported',
  'lab-synthetic': 'Lab, synthetic tasks', 'lab-realistic': 'Lab, realistic tasks',
  'field-real-work': 'Field, real work', 'simulated-no-humans': 'Simulation, no human study',
  'system-paper-no-eval': 'System paper, no evaluation', 'benchmark-or-dataset': 'Benchmark or dataset',
  'design-practice': 'Design practice' }[value] || String(value).replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()));
const date = value => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(value));
const reported = value => value !== null && value !== undefined && !['', 'not reported', 'n/a', 'not applicable', 'needs-review', 'unknown venue'].includes(String(value).trim().toLowerCase());
const xhtml = (title, body, type = '') => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en-GB" xml:lang="en-GB">
<head><title>${escapeXml(title)}</title><link rel="stylesheet" type="text/css" href="book.css"/></head>
<body${type ? ` epub:type="${type}"` : ''}>${body}</body></html>`;

export function readPapers(edition) {
  if (edition.schemaVersion !== 1 || !/^\d{4}-\d{2}-\d{2}$/.test(edition.id) || !Array.isArray(edition.papers) || !edition.papers.length) {
    throw new Error('Choose a saved edition containing paper snapshots.');
  }
  const seen = new Set();
  return edition.papers.map((paper, i) => {
    if (seen.has(paper.fileName)) throw new Error('An edition contains a duplicate paper.');
    seen.add(paper.fileName);
    if (createHash('sha256').update(paper.markdown).digest('hex') !== paper.sha256) throw new Error(`Snapshot checksum failed: ${paper.fileName}`);
    const { data, content } = matter(paper.markdown);
    const finding = content.match(/^## What they found\s*\n([\s\S]*?)$/m)?.[1]?.trim();
    const url = new URL(paper.url);
    if (!['http:', 'https:'].includes(url.protocol) || data.status !== 'published' || !finding || !data.signals) throw new Error('Paper snapshot is incomplete or has an unsafe source URL.');
    return { ...data, finding, url: url.href, index: i + 1, file: `paper-${String(i + 1).padStart(2, '0')}.xhtml` };
  });
}

export function makeBook(edition, { proof = '01', overviews = null, glyphs = null, cover = null } = {}) {
  if (proof !== null && !/^[0-9]{2}$/.test(proof)) throw new Error('Proof number must have two digits.');
  const papers = readPapers(edition);
  if (overviews) {
    if (overviews.schemaVersion !== 1 || overviews.editionId !== edition.id) throw new Error('Overview supplement belongs to another edition.');
    for (let i = 0; i < papers.length; i++) {
      const snapshot = edition.papers[i];
      const record = overviews.papers?.[snapshot.fileName];
      if (!record) continue;
      if (record.snapshotSha256 !== snapshot.sha256 || typeof record.overview !== 'string' || !record.overview.trim()) {
        throw new Error(`Missing or stale overview: ${snapshot.fileName}`);
      }
      papers[i].overview = validateOverview(record.overview);
    }
  }
  const start = date(edition.window.start);
  const end = date(new Date(new Date(edition.window.end).getTime() - 86400000));
  const period = `${start} to ${end}`;
  const title = proof === null ? `Marginalia | ${end}` : `Marginalia | ${edition.id} | Proof ${proof}`;
  const identifier = `urn:marginalia:edition:${edition.id}${proof === null ? "" : `:proof:${proof}`}`;
  const modified = new Date(edition.updatedAt).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const files = new Map();
  const images = new Map();
  if (cover) {
    if (!Buffer.isBuffer(cover.jpeg) || !cover.alt) throw new Error("Invalid cover image.");
    files.set("EPUB/cover.jpg", cover.jpeg);
  }
  if (glyphs) {
    for (let i = 0; i < papers.length; i++) {
      const image = glyphs[edition.papers[i].fileName];
      if (!image || !/^glyphs\/[a-f0-9]{24}\.png$/.test(image.href) || !Buffer.isBuffer(image.png)) throw new Error('Missing or invalid paper glyph.');
      papers[i].glyph = image.href;
      images.set(image.href, image.png);
      files.set(`EPUB/${image.href}`, image.png);
    }
  }
  const bodies = [];
  function page(file, heading, body, type) {
    files.set(`EPUB/${file}`, xhtml(heading, body, type));
    bodies.push({ file, heading, body });
  }
  page('title.xhtml', title, cover ? `<section class="cover-page" epub:type="cover" id="title"><img class="cover-image" src="cover.jpg" alt="${escapeXml(cover.alt)}"/></section>` : `<section class="title-page" epub:type="titlepage" id="title">
<p class="eyebrow">Marginalia</p><h1>Research notes</h1><p class="subtitle">UX, AI and interaction design</p>
<p class="edition-date">${escapeXml(end)}</p><p>${papers.length} paper briefs</p>
</section>`, 'frontmatter');
  const contents = `<nav epub:type="toc" id="toc" class="contents"><h1>In this edition</h1><ol>${papers.map(p => `<li><a href="${p.file}">${escapeXml(p.title)}</a></li>`).join('')}<li><a href="about.xhtml">About these notes</a></li></ol></nav>
<nav epub:type="landmarks" class="landmarks" hidden="hidden"><h2>Landmarks</h2><ol><li><a epub:type="${cover ? 'cover' : 'titlepage'}" href="title.xhtml">${cover ? 'Cover' : 'Title page'}</a></li><li><a epub:type="toc" href="nav.xhtml">Contents</a></li><li><a epub:type="bodymatter" href="${papers[0].file}">Paper briefs</a></li></ol></nav>`;
  page('nav.xhtml', 'In this edition', contents, 'frontmatter');
  for (const p of papers) {
    const s = p.signals;
    const signal = (label, value) => reported(value) ? `<p><strong>${label}</strong><br/>${escapeXml(value)}</p>` : '';
    const participants = typeof s.participants === 'number' ? `${s.participants} participants` : reported(s.participants) ? s.participants : '';
    const population = reported(s.population) ? s.population : '';
    const participantDetail = [...new Set([participants, population].filter(Boolean))].join('; ');
    const signals = [
      signal('Method', reported(s.study_type) ? nice(s.study_type) : ''),
      signal('Participants', participantDetail),
      signal('Setting', reported(s.task_setting) ? nice(s.task_setting) : ''),
      signal('Model tested', s.model_tested), signal('Institutions', p.institutions),
    ].filter(Boolean).join('\n');
    const publication = [date(p.published), reported(p.venue) ? p.venue : '', p.venue_type === 'preprint' ? 'Preprint' : p.venue_type === 'peer-reviewed' ? 'Peer-reviewed' : ''].filter(Boolean).join(' · ');
    page(p.file, p.title, `<section epub:type="chapter" id="paper-${p.index}">
<p class="eyebrow">Marginalia / ${String(p.index).padStart(2, '0')} of ${String(papers.length).padStart(2, '0')}</p>
<div class="paper-opener">${p.glyph ? `<img class="paper-glyph" src="${p.glyph}" width="96" height="96" alt="" role="presentation"/>` : ''}<h1>${escapeXml(p.title)}</h1></div>${reported(p.authors) ? `<p class="byline">${escapeXml(p.authors)}</p>` : ''}
<p class="publication">${escapeXml(publication)}</p>
${reported(p.theme) ? `<p class="theme">${escapeXml(nice(p.theme))}</p>` : ''}
${p.overview ? `<p class="overview">${escapeXml(p.overview)}</p>` : ''}
<h2>What they found</h2><p class="finding">${escapeXml(p.finding)}</p>
${signals ? `<div class="signals"><h2>Study details</h2>${signals}</div>` : ''}
<p class="source"><a href="${escapeXml(p.url)}">Read the original paper</a></p>
<p class="back"><a href="nav.xhtml">Back to contents</a></p></section>`, 'bodymatter');
  }
  page('about.xhtml', 'About these notes', `<section id="about"><p class="eyebrow">Marginalia</p><h1>About these notes</h1>
<p>This edition contains ${papers.length} short paper briefs from the Marginalia index, covering ${escapeXml(period)}. Each brief preserves its published summary and study details.</p>
<p>The summaries are original writing, not reproduced abstracts. Full papers remain with their authors and publishers. Source links open the original publications.</p>
<p>Preprint labels distinguish papers that have not been recorded here as peer-reviewed publications.</p>
<p><a href="https://marginalia-oiai.vercel.app/">Visit Marginalia</a></p><p class="back"><a href="nav.xhtml">Back to contents</a></p></section>`, 'backmatter');
  files.set('mimetype', 'application/epub+zip');
  files.set('META-INF/container.xml', `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  files.set('EPUB/package.opf', `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="en-GB">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">${identifier}</dc:identifier><dc:title>${escapeXml(title)}</dc:title><dc:language>en-GB</dc:language><dc:creator>Marginalia</dc:creator><dc:publisher>Marginalia</dc:publisher><dc:description>Original research briefs on UX design and AI.</dc:description><meta property="dcterms:modified">${modified}</meta>${cover ? '<meta name="cover" content="cover-image"/>' : ''}</metadata>
<manifest>${cover ? '<item id="cover-image" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>' : ''}<item id="css" href="book.css" media-type="text/css"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
${[...images.keys()].map((href,i)=>`<item id="glyph-${i}" href="${href}" media-type="image/png"/>`).join('\n')}
${bodies.map((p, i) => `<item id="page-${i}" href="${p.file}" media-type="application/xhtml+xml"${p.file === 'nav.xhtml' ? ' properties="nav"' : ''}/>`).join('\n')}</manifest>
<spine toc="ncx">${bodies.map((p, i) => `<itemref idref="page-${i}"/>`).join('')}</spine>
<guide>${cover ? '<reference type="cover" title="Cover" href="title.xhtml"/>' : ''}<reference type="toc" title="Contents" href="nav.xhtml"/><reference type="text" title="Paper briefs" href="${papers[0].file}"/></guide></package>`);
  files.set('EPUB/toc.ncx', `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="en-GB"><head><meta name="dtb:uid" content="${identifier}"/><meta name="dtb:depth" content="1"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head><docTitle><text>${escapeXml(title)}</text></docTitle><navMap>${bodies.map((p, i) => `<navPoint id="point-${i + 1}" playOrder="${i + 1}"><navLabel><text>${escapeXml(p.heading)}</text></navLabel><content src="${p.file}"/></navPoint>`).join('')}</navMap></ncx>`);
  return { files, papers, title, bodies, proof };
}

export function browserProof(book, css) {
  // Same content and CSS. A browser proof is an approximation, not Kindle conversion QA.
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${escapeXml(book.title)} | Layout proof</title><style>
${css}
html { background:#dedede; } body { margin:0; color:#222; font-family:Georgia,serif; }
.proof-controls { font:14px/1.5 system-ui,sans-serif; background:white; padding:18px 24px; border-bottom:1px solid #aaa; }
.proof-controls p { margin:0 0 8px; } .proof-controls label { display:inline-block; margin-right:16px; }
.reader { max-width:600px; box-sizing:border-box; margin:24px auto; padding:2em 1.6em; background:white; font-size:20px; }
.proof-controls select { max-width:100%; }
.reader.eink .paper-glyph, .reader.eink .cover-image { filter:grayscale(1); }
.proof-section { border-bottom:1px solid #ccc; padding-bottom:2em; margin-bottom:2em; }
@media (max-width:650px) { .reader { margin:0; padding:1.4em; } }
</style></head><body><header class="proof-controls"><p><strong>EPUB layout proof ${escapeXml(book.proof)}.</strong> Browser approximation. Kindle conversion and device testing are still required.</p><label>Text size <select id="size"><option value="20">Normal</option><option value="26">Large</option><option value="32">Extra large</option></select></label><label>Artwork <select id="artwork"><option value="colour">Colour</option><option value="eink">Greyscale approximation</option></select></label><label>Show <select id="chapter"><option value="all">Whole edition</option>${book.bodies.map((b,i)=>`<option value="${i}">${escapeXml(b.heading)}</option>`).join('')}</select></label></header>
<main class="reader">${book.bodies.map((p,i)=>`<article class="proof-section" id="proof-${i}" data-chapter="${i}">${p.body.replaceAll('src="glyphs/', 'src="source/EPUB/glyphs/').replaceAll('src="cover.jpg"', 'src="source/EPUB/cover.jpg"')}</article>`).join('')}</main>
<script>const reader=document.querySelector('.reader');document.querySelector('#size').onchange=e=>reader.style.fontSize=e.target.value+'px';document.querySelector('#artwork').onchange=e=>reader.classList.toggle('eink',e.target.value==='eink');document.querySelector('#chapter').onchange=e=>{document.querySelectorAll('.proof-section').forEach(p=>p.hidden=e.target.value!=='all'&&p.dataset.chapter!==e.target.value);window.scrollTo(0,0)};document.querySelectorAll('.reader a').forEach(a=>{const name=a.getAttribute('href');const files=${JSON.stringify(book.bodies.map(p=>p.file))};const index=files.indexOf(name);if(index>=0){a.href='#proof-'+index;a.onclick=()=>{document.querySelector('#chapter').value='all';document.querySelectorAll('.proof-section').forEach(p=>p.hidden=false)}}});</script></body></html>`;
}
