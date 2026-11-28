// paper-glyph.js
// Deterministic generative marks for academic papers.
// Pure ES module, no dependencies, no DOM. Runs in Node 16+ and any modern browser.
//
//   import { renderPaperGlyph } from './paper-glyph.js';
//   const svg = renderPaperGlyph(paper, preset);
//
// Same paper + same preset = the same SVG, byte for byte, every time.

export const THEMES = ['Collaborating with AI', 'Supervising AI', 'Relationships with AI', 'Interacting with AI', 'Designing with AI'];

// Built-in shapes, drawn in a 1x1 unit box.
export const BUILTIN_SHAPES = {
  quarter: 'M0,0H1A1,1 0 0 1 0,1Z',
  half: 'M0.5,0A0.5,0.5 0 0 0 0.5,1Z',
  circle: 'M0.5,0A0.5,0.5 0 1 1 0.5,1A0.5,0.5 0 1 1 0.5,0Z',
  dot: 'M0.5,0.24A0.26,0.26 0 1 1 0.5,0.76A0.26,0.26 0 1 1 0.5,0.24Z',
  square: 'M0,0H1V1H0Z',
  triangle: 'M0,0H1L0,1Z',
  bar: 'M0,0.34H1V0.66H0Z',
  arch: 'M0,1V0.5A0.5,0.5 0 0 1 1,0.5V1Z',
  leaf: 'M0,1Q0,0 1,0Q1,1 0,1Z',
  diamond: 'M0.5,0L1,0.5L0.5,1L0,0.5Z',
  cross: 'M0.36,0H0.64V0.36H1V0.64H0.64V1H0.36V0.64H0V0.36H0.36Z',
  wave: 'M0,0.5Q0.25,0.1 0.5,0.5T1,0.5V1H0Z',
};

const STOP = new Set('a an the of for in on and to with by from as at via is are toward towards into how what when do does can we our its their between through using without who'.split(' '));
const RARE = 'qzxjkv';
const ABC = 'abcdefghijklmnopqrstuvwxyz';

const DEFAULT_PRESET = {
  enc: { stop: true, gaps: true, rare: true, caps: false },
  ch: { theme: true, structure: true, authors: true, zones: true, trust: true, drift: false },
  riso: false, over: true, overOff: 0.12,
  aspect: 1, xc: 0, xr: 0, ax: 0.5, ay: 0.5,
  pad: 0.08, margin: 0.08, jitter: 8, chroma: 0.85, ink: 0.25,
  pal: { paper: '#f3eee3', ink: '#2a2a2a', hues: ['#e4572e', '#2e6fd8', '#f2b134', '#3a9d6a', '#d45fa8'] },
  shapes: {}, kit: {},
};

// ---------- small helpers ----------
const fx = (n, d = 2) => +n.toFixed(d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : '#888888');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// FNV-1a: turns the title into a 32-bit seed.
export function hash(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// Stateless random number in [0,1) from (seed, index, channel).
// Each decision draws from its own channel, so toggling one setting never reshuffles the others.
function rnd(a, b, c) {
  let x = (a ^ Math.imul(b + 1, 0x9E3779B1) ^ Math.imul(c + 7, 0x85EBCA77)) >>> 0;
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// ---------- OKLCH colour ----------
// Colour maths happens in OKLCH so hue jitter stays perceptually even.
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
export function hexToOklch(h) {
  const n = parseInt(hex(h).slice(1), 16);
  const r = lin((n >> 16 & 255) / 255), g = lin((n >> 8 & 255) / 255), b = lin((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A) * 180 / Math.PI];
}
function oklchToRgb(L, C, H) {
  const h = H * Math.PI / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
// Out-of-gamut colours keep their hue and lightness; chroma is reduced until they fit.
export function oklchToHex(L, C, H) {
  L = clamp(L, 0, 1);
  const ok = v => v.every(x => x >= -0.001 && x <= 1.001);
  let rgb = oklchToRgb(L, C, H);
  if (!ok(rgb)) {
    let lo = 0, hi = C;
    for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (ok(oklchToRgb(L, mid, H))) lo = mid; else hi = mid; }
    rgb = oklchToRgb(L, lo, H);
  }
  return '#' + rgb.map(v => Math.round(clamp(gam(Math.max(0, v)), 0, 1) * 255).toString(16).padStart(2, '0')).join('');
}

// ---------- inputs ----------
/** Accepts a preset, the playground's "copy settings" export ({S,P}) or its S object. */
export function loadPreset(input) {
  const raw = input && input.S ? input.S : (input || {});
  const p = { ...DEFAULT_PRESET, ...raw };
  p.enc = { ...DEFAULT_PRESET.enc, ...(raw.enc || {}) };
  p.ch = { ...DEFAULT_PRESET.ch, ...(raw.ch || {}) };
  p.pal = { paper: hex(raw.pal?.paper ?? DEFAULT_PRESET.pal.paper), ink: hex(raw.pal?.ink ?? DEFAULT_PRESET.pal.ink), hues: [0, 1, 2, 3, 4].map(i => hex(raw.pal?.hues?.[i] ?? DEFAULT_PRESET.pal.hues[i])) };
  p.shapes = raw.shapes || {};
  const builtinKit = defaultKit();
  p.kit = {};
  for (const c of ABC) {
    const k = raw.kit?.[c];
    p.kit[c] = k && (BUILTIN_SHAPES[k.p] || p.shapes[k.p]) ? { p: k.p, r: +k.r || 0, f: k.f ? 1 : 0 } : builtinKit[c];
  }
  return p;
}

/** Normalises a paper record. Missing metadata falls back to neutral values. */
export function normalisePaper(x = {}) {
  let theme = x.theme;
  if (typeof theme === 'string') { const i = THEMES.findIndex(t => t.toLowerCase().startsWith(theme.toLowerCase())); theme = i < 0 ? 0 : i; }
  let month = x.month;
  if (!month && x.date) { const d = new Date(x.date); month = isNaN(d) ? 6 : d.getUTCMonth() + 1; }
  return {
    title: String(x.title ?? x.t ?? ''),
    theme: clamp(+theme | 0, 0, 4),
    inst: ['uni', 'ind', 'mix'].includes(x.inst) ? x.inst : 'uni',
    authors: clamp(+x.authors || 2, 1, 500),
    insts: clamp(+x.insts || 1, 1, 50),
    trust: clamp(x.trust == null ? 50 : +x.trust, 0, 100),
    month: clamp(+month || 6, 1, 12),
  };
}

function defaultKit() {
  const v = { a: ['circle', 0, 1], e: ['half', 0, 1], i: ['dot', 0, 1], o: ['circle', 0, 0], u: ['arch', 180, 1] };
  const c = ['quarter', 'triangle', 'square', 'bar', 'leaf', 'diamond', 'arch', 'cross', 'wave', 'quarter', 'half', 'triangle', 'leaf'];
  const k = {}; let j = 0;
  for (const ch of ABC) {
    if (v[ch]) { const [p, r, f] = v[ch]; k[ch] = { p, r, f }; }
    else { k[ch] = { p: c[j % c.length], r: (j * 90) % 360, f: j % 3 ? 1 : 0 }; j++; }
  }
  return k;
}

// ---------- rendering ----------
const BUILTIN = Object.fromEntries(Object.entries(BUILTIN_SHAPES).map(([k, d]) => [k, { body: `<path d="${d}"/>`, t: [0, 0, 1], line: false }]));
const shapeOf = (P, id) => BUILTIN[id] || P.shapes[id] || BUILTIN.square;

// Every shape lives in a unit box; t = [tx, ty, k] maps its own coordinates into that box.
function shapeEl(sh, tr, fill, stroke, swU, extra = '') {
  const T = sh.t;
  const paint = fill ? `fill="${fill}"` : `fill="none" stroke="${stroke}" stroke-width="${fx(swU / T[2], 5)}" stroke-linejoin="round" stroke-linecap="round"`;
  return `<g transform="${tr} translate(${T[0]} ${T[1]}) scale(${T[2]})" ${paint}${extra}>${sh.body}</g>`;
}

function glyphFor(P, ch) {
  if (P.kit[ch]) return P.kit[ch];
  if (/[0-9]/.test(ch)) { const b = P.kit[ABC[+ch]]; return { p: b.p, r: (b.r + 90) % 360, f: b.f ? 0 : 1 }; }
  return null;
}

/**
 * Render one paper as an SVG string.
 * @param {object} paperIn  { title, theme, inst, authors, insts, trust, month }
 * @param {object} presetIn a preset object (see presets/) or the playground export
 * @param {object} [opts]   { size: number|null, title: bool, idPrefix: string }
 */
export function renderPaperGlyph(paperIn, presetIn, opts = {}) {
  const P = presetIn && presetIn.__loaded ? presetIn : loadPreset(presetIn);
  const p = normalisePaper(paperIn);
  const seed = hash(p.title || ' ');
  const uid = (opts.idPrefix || 'pg') + seed.toString(36);

  // 1. Title to tokens
  let words = p.title.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/-/g, ' ').split(/\s+/).filter(Boolean);
  if (P.enc.stop) { const w = words.filter(x => !STOP.has(x)); if (w.length) words = w; }
  if (!words.length) words = ['o'];
  const toks = [];
  words.forEach((w, wi) => {
    if (wi && P.enc.gaps) toks.push({ sp: 1 });
    [...w].forEach((ch, ci) => {
      let b = 1;
      if (P.enc.rare && RARE.includes(ch)) b = 2;
      if (P.enc.caps && ci === 0) b = 2;
      toks.push({ ch, b });
    });
  });

  // 2. Grid width from estimated area and block shape
  const area = toks.reduce((a, t) => a + (t.b > 1 ? 3 : 1), 0);
  const cols = Math.max(3, Math.ceil(Math.sqrt(area * P.aspect)));
  const first = toks.find(t => !t.sp);
  if (P.ch.authors && p.authors === 1 && first) first.b = cols >= 7 ? 3 : 2; // solo author: hero glyph

  // 3. Pack tokens in reading order; big tokens shrink if they don't fit
  const occ = new Set(), K = (c, r) => r * cols + c;
  const fits = (c, r, s) => {
    if (c + s > cols) return false;
    for (let y = r; y < r + s; y++) for (let x = c; x < c + s; x++) if (occ.has(K(x, y))) return false;
    return true;
  };
  const free = [], gl = []; let cur = 0, rows = 0;
  for (const t of toks) {
    while (occ.has(cur)) cur++;
    const c = cur % cols, r = Math.floor(cur / cols);
    let s = t.sp ? 1 : t.b;
    while (s > 1 && !fits(c, r, s)) s--;
    for (let y = r; y < r + s; y++) for (let x = c; x < c + s; x++) occ.add(K(x, y));
    rows = Math.max(rows, r + s);
    if (t.sp) free.push([c, r]); else gl.push({ ch: t.ch, c, r, s });
  }
  for (let i = 0; i < cols * rows; i++) if (!occ.has(i)) free.push([i % cols, Math.floor(i / cols)]);

  // 4. Fit into a 100x100 square, with optional empty columns/rows and an anchor
  const dim = Math.max(cols + P.xc, rows + P.xr), m = P.margin * 100, cell = (100 - 2 * m) / dim;
  const ox = m + P.ax * (dim - cols) * cell, oy = m + P.ay * (dim - rows) * cell;

  // 5. Metadata channels
  const pal = P.pal, ink = pal.ink, paper = pal.paper, st = P.ch.structure ? p.inst : 'none';
  const padMul = st === 'ind' ? 0.35 : 1, sw = st === 'ind' ? 0.15 : st === 'uni' ? 0.07 : 0.1;
  const tPad = P.ch.trust ? (1 - p.trust / 100) * 0.2 : 0, op = P.ch.trust ? 0.45 + 0.55 * p.trust / 100 : 1;
  const ti = P.ch.theme ? p.theme : Math.floor(rnd(seed, 0, 9) * 5);
  const base = hexToOklch(pal.hues[ti]), sup = hexToOklch(pal.hues[(ti + 2) % 5]);
  const drift = P.ch.drift ? (p.month - 6.5) * 4 : 0, zk = P.ch.zones ? clamp(p.insts, 1, 5) : 1;
  const blend = hexToOklch(paper)[0] < 0.5 ? 'screen' : 'multiply';
  const bl = P.over ? ` style="mix-blend-mode:${blend}"` : '';

  // 6. Draw
  let colG = '', inkG = '', under = '';
  gl.forEach((g, i) => {
    const k = glyphFor(P, g.ch); if (!k) return;
    const padT = Math.min(0.4, P.pad * padMul + tPad);
    const w = g.s * cell - 2 * cell * padT, x = ox + g.c * cell + cell * padT, y = oy + g.r * cell + cell * padT;
    const isInk = rnd(seed, i, 3) < P.ink;
    let col = ink;
    if (!isInk) {
      const z = Math.min(zk - 1, Math.floor((g.c + g.s / 2) / cols * zk)), zs = zk > 1 ? (z / (zk - 1) - 0.5) * 0.24 : 0;
      col = oklchToHex(base[0] + zs + (rnd(seed, i, 2) - 0.5) * P.jitter * 0.008, base[1] * P.chroma, base[2] + drift + (rnd(seed, i, 1) - 0.5) * 2 * P.jitter);
    }
    const sh = shapeOf(P, k.p), solid = (st === 'ind' || k.f) && !sh.line;
    const tr = `translate(${fx(x)} ${fx(y)}) scale(${fx(w)}) rotate(${k.r} .5 .5)`;
    const el = shapeEl(sh, tr, solid ? col : null, col, sw * cell / w, bl);
    if (P.over && !isInk && P.overOff > 0) {
      const o = P.overOff * cell;
      const uc = oklchToHex(sup[0], sup[1] * P.chroma, sup[2] + drift + (rnd(seed, i, 4) - 0.5) * P.jitter);
      under += shapeEl(sh, `translate(${fx(x + o)} ${fx(y + o)}) scale(${fx(w)}) rotate(${k.r} .5 .5)`, solid ? uc : null, uc, sw * cell / w, bl);
    }
    if (isInk) inkG += el; else colG += el;
    if (st === 'mix' && g.s === 1 && i % 2 === 0 && g.c < cols - 1 && g.r < rows - 1) {
      const sc = oklchToHex(sup[0], sup[1] * P.chroma, sup[2] + drift);
      colG += shapeEl(sh, `translate(${fx(x + cell / 2)} ${fx(y + cell / 2)}) scale(${fx(w)}) rotate(${(k.r + 90) % 360} .5 .5)`, null, sc, 0.08 * cell / w, ` opacity=".75"${bl}`);
    }
  });
  if (P.ch.authors && p.authors > 1) {
    const n = Math.min(p.authors, 40);
    for (let d = 0; d < n; d++) {
      let cx, cy;
      if (free.length) {
        const fc = free[Math.floor(rnd(seed, d, 7) * free.length)];
        cx = ox + (fc[0] + 0.18 + rnd(seed, d, 8) * 0.64) * cell; cy = oy + (fc[1] + 0.18 + rnd(seed, d, 9) * 0.64) * cell;
      } else { cx = ox + rnd(seed, d, 8) * cols * cell; cy = oy + rnd(seed, d, 9) * rows * cell; }
      inkG += `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(cell * 0.075)}" fill="${ink}"/>`;
    }
  }

  // 7. Optional riso grain on the ink layer
  const r = P.riso;
  const defs = r ? `<defs><filter id="${uid}" filterUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="${seed % 97}"/><feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.8 1.85"/><feComposite in="SourceGraphic" operator="in"/></filter></defs>` : '';
  const gInk = r ? ` filter="url(#${uid})" style="mix-blend-mode:${blend}"` : '';
  const gCol = P.over || r ? ` style="mix-blend-mode:${blend}"` : '';
  const size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
  const label = opts.title === false ? '' : `<title>${esc(p.title)}</title>`;
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"${size} role="img" aria-label="${esc(p.title)}">${label}${defs}<rect width="100" height="100" fill="${paper}"/><g opacity="${fx(op, 3)}"><g${gCol}${r ? ' transform="translate(.4 .25)"' : ''}>${under}${colG}</g><g${gInk}${r ? ' transform="translate(-.2 0)"' : ''}>${inkG}</g></g></svg>`;
}

/** Load a preset once and reuse it across many papers. */
export function createRenderer(presetIn, opts = {}) {
  const P = { ...loadPreset(presetIn), __loaded: true };
  return paper => renderPaperGlyph(paper, P, opts);
}
