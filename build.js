/*
  Static page generator for the RKAAYStudio website.

  Content lives in data/projects.json and data/site.json. Run `npm run build`
  to regenerate every HTML page in /public after editing the content.
  Optional: set GA_MEASUREMENT_ID in the environment to add Google Analytics.
*/
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'));
const projects = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/projects.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/manifest.json'), 'utf8'));
const GA_ID = (process.env.GA_MEASUREMENT_ID || '').trim().replace(/[^A-Za-z0-9-]/g, '');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pad2 = (n) => String(n).padStart(2, '0');

/* ---------- logo mark, inlined so it can follow currentColor ---------- */
const markPaths = [...fs.readFileSync(path.join(PUB, 'img/mark.svg'), 'utf8').matchAll(/<path[^>]*d="([^"]+)"/g)].map((m) => m[1]);
const draftLoader = `<div class="dl" aria-hidden="true"><i class="dl__bg dl__bg--t"></i><i class="dl__bg dl__bg--b"></i><i class="dl__hz"></i><svg class="dl__art" viewBox="0 0 664 316" preserveAspectRatio="xMidYMax meet" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="miter" stroke-linecap="butt">
<g class="dl-d">
<path pathLength="1" d="M40 92H600V104H40Z"/>
<path pathLength="1" d="M170 60H430V72H170Z"/>
<path pathLength="1" d="M200 72V92M400 72V92"/>
<path pathLength="1" d="M120 104V292M300 104V292"/>
<path pathLength="1" d="M160 292V190H230V292"/>
<path pathLength="1" d="M140 104V292M180 104V150M210 104V150" opacity=".45"/>
<path pathLength="1" d="M300 104H520V292H300"/>
<path pathLength="1" d="M355 104V292M410 104V292M465 104V292"/>
<path pathLength="1" d="M300 160H520M300 226H520" opacity=".6"/>
<path pathLength="1" d="M540 104V292M570 104V292"/>
<path pathLength="1" d="M92 292V284H120M92 284V276H120" opacity=".7"/>
<circle pathLength="1" cx="24" cy="234" r="22"/>
<path pathLength="1" d="M24 256V292"/>
<path pathLength="1" d="M604 292V262M604 262l-6 8M604 262l6 8M598 292l6-30 6 30" opacity=".7"/>
</g>
<g class="dl-m" stroke-width=".8">
<path pathLength="1" d="M40 20H600M40 13V27M600 13V27"/>
<path pathLength="1" d="M628 92V292M621 92H635M621 292H635"/>
<text x="320" y="16" text-anchor="middle">36 000</text>
<text x="640" y="196" transform="rotate(90 640 196)" text-anchor="middle">6 400</text>
<text x="2" y="308">&plusmn;0.00</text>
<text x="548" y="86">+6.40</text>
</g>
</svg><span class="dl__meta dl__meta--l">RKAAYStudio<em>Architecture Studio</em></span><span class="dl__meta dl__meta--r">26.1445&deg; N &nbsp; 91.7362&deg; E</span><span class="dl__name"></span><span class="dl__status"><span></span></span><span class="dl__count"><b>000</b></span></div>`;
function markSvg(cls, mode) {
  const p = markPaths.map((d, i) => {
    if (mode === 'line') return `<path d="${d}"/>`;
    return i < 4 ? `<path d="${d}" fill="#A64B3C"/>` : `<path d="${d}" fill="#7F3A30"/>`;
  }).join('');
  return `<svg class="${cls}" viewBox="49.5 46.5 42.5 42.2" aria-hidden="true" focusable="false">${p}</svg>`;
}
const ARROW = '<svg width="16" height="10" viewBox="0 0 16 10" fill="none" stroke="currentColor" aria-hidden="true"><path d="M0 5h14M10 1l4 4-4 4"/></svg>';

/* ---------- image helpers ---------- */
function meta(proj, n) {
  const m = manifest[`${proj}/${n}`];
  if (!m) throw new Error(`Missing image in manifest: ${proj}/${n}`);
  return m;
}
const src = (base, proj, n, w) => `${base}img/${proj}/${n}-${w}.webp`;
function srcset(base, proj, n) {
  const m = meta(proj, n);
  return m.widths.map((w) => `${src(base, proj, n, w)} ${Math.min(w, m.w)}w`).join(', ');
}
function biggest(base, proj, n) { const m = meta(proj, n); return src(base, proj, n, m.widths[m.widths.length - 1]); }
function smallest(base, proj, n) { const m = meta(proj, n); return src(base, proj, n, m.widths[0]); }
function mid(proj, n) { const m = meta(proj, n); return m.widths.includes(1600) ? 1600 : m.widths.includes(1800) ? 1800 : m.widths[m.widths.length - 1]; }
function img(base, proj, n, { alt = '', sizes = '100vw', eager = false } = {}) {
  const m = meta(proj, n);
  return `<img src="${src(base, proj, n, mid(proj, n))}" srcset="${srcset(base, proj, n)}" sizes="${sizes}" width="${m.w}" height="${m.h}" alt="${esc(alt)}"${eager ? ' fetchpriority="high" decoding="async"' : ' loading="lazy" decoding="async"'}>`;
}
const heroOf = (p) => (p.heroSheet ? p.heroSheet : p.images[0].n);
const heroAlt = (p) => (p.heroSheet ? `${p.title}: ${p.drawings.find((d) => d.n === p.heroSheet).caption}` : p.images[0].alt);

/* ---------- shared layout ---------- */
const NAV = [['projects', 'Projects', 'projects.html'], ['about', 'About', 'about.html'], ['services', 'Services', 'services.html'], ['contact', 'Contact', 'contact.html']];

const BUILD_V = Date.now().toString(36);
function page({ file, base = '', title, description, active = '', body, home = false, progress = false, gl = false }) {
  const fullTitle = title ? `${title} | ${site.name}` : `${site.name} | Architecture and Planning, Guwahati`;
  const nav = NAV.map(([k, label, href]) => `<a href="${base}${href}"${active === k ? ' aria-current="page"' : ''}><span data-t="${label}">${label}</span></a>`).join('');
  const menuLinks = [['Home', 'index.html'], ...NAV.map(([, l, h]) => [l, h])].map(([l, h], i) => `<li><a href="${base}${h}"><span class="m-in">${l}<small>${pad2(i + 1)}</small></span></a></li>`).join('');
  const thumbs = projects.map((p) => `<a href="${base}projects/${p.slug}.html" data-tr="${esc(p.title)}" aria-label="${esc(p.title)}"><img src="${smallest(base, p.slug, heroOf(p))}" width="200" height="200" alt="" loading="lazy"></a>`).join('');
  const html = `<!doctype html>
<html lang="en"${home ? ' data-home' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
<link rel="preload" href="${base}fonts/poppins-latin-300-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${base}fonts/poppins-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}css/style.css?v=${BUILD_V}">
<link rel="stylesheet" href="${base}css/minimal.css?v=${BUILD_V}">
<script src="${base}js/boot.js?v=${BUILD_V}"></script>
</head>
<body${home ? ' class="is-home"' : ''}>
<a class="skip" href="#main">Skip to content</a>
${home ? `<div class="preloader" aria-hidden="true">
  <div class="pl-cols"><i></i><i></i><i></i><i></i><i></i></div>
  <div class="pl-grid"></div>
  <span class="pl-tick pl-tl"></span><span class="pl-tick pl-tr"></span><span class="pl-tick pl-bl"></span><span class="pl-tick pl-br"></span>
  <span class="pl-meta pl-m1">26.1445&deg; N &nbsp; 91.7362&deg; E</span>
  <span class="pl-meta pl-m2">Guwahati &middot; Assam</span>
  <div class="pl-center">
    <div class="pl-emblem">
      <svg class="pl-ring" viewBox="0 0 200 200" aria-hidden="true"><circle class="pl-ring__a" cx="100" cy="100" r="96"/><circle class="pl-ring__b" cx="100" cy="100" r="84"/></svg>
      ${markSvg('preloader__mark', 'line')}
    </div>
    <h2 class="pl-word"><span class="pl-mask"><span>${esc(site.wordmark[0])}</span></span><span class="pl-mask"><em>${esc(site.wordmark[1])}</em></span></h2>
    <p class="pl-desc"><span>${esc(site.descriptor)}</span></p>
  </div>
  <span class="preloader__count pl-count">00</span>
  <span class="pl-meta pl-m3">Loading portfolio</span>
  <div class="pl-bar"><i></i></div>
</div>` : ''}
<div class="curtain" aria-hidden="true"><svg class="cu-curve" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 0H100V100H0Z"/></svg><div class="cu-cols"><i></i><i></i><i></i><i></i><i></i></div><span class="cu-meta cu-meta--l">RKAAYStudio</span><span class="cu-meta cu-meta--r">26.1445&deg; N &nbsp; 91.7362&deg; E</span><i class="cu-glow"></i><div class="cu-mark">${markSvg('', 'solid')}</div><svg class="cu-ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="49" pathLength="1"/></svg><span class="cu-eye"><i></i><em>Entering</em></span><span class="cu-status"><span></span></span><span class="cu-clip"><span class="curtain__t"></span></span><span class="cu-count"><b>100</b></span><span class="cu-line"><i></i></span></div>${draftLoader}
<canvas class="cursor-trail" aria-hidden="true"></canvas><div class="cursor is-hide" aria-hidden="true"><span class="cursor__ring"></span></div><div class="cursor-halo is-hide" aria-hidden="true"></div><div class="cursor-dot is-hide" aria-hidden="true"></div><div class="cursor-label is-hide" aria-hidden="true"><span>View</span></div>
${progress ? '<div class="scrollbar" aria-hidden="true"></div>' : ''}
<header class="site-header">
  <div class="container site-header__inner">
    <a class="brand" href="${base}index.html" aria-label="${esc(site.name)}, home">${markSvg('', 'solid')}<span class="brand__word">${esc(site.wordmark[0])}<span>${esc(site.wordmark[1])}</span></span></a>
    <nav class="nav" aria-label="Main">${nav}</nav>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu"><b>Menu</b><i></i></button>
  </div>
</header>
<div class="menu" id="menu">
  <ul class="menu__list">${menuLinks}</ul>
  <div class="menu__side">
    <div><h3>Contact</h3><p><a href="${site.phoneHref}">${esc(site.phone)}</a><br><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></p></div>
    <div><h3>Projects</h3><div class="menu__thumbs">${thumbs}</div></div>
  </div>
</div>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div><a href="${base}index.html" aria-label="${esc(site.name)}, home"><img class="footer-logo" src="${base}img/logo-mono.svg" width="130" height="119" alt="${esc(site.name)}"></a></div>
      <div><h3>Studio</h3><p>${site.address.map(esc).join('<br>')}</p></div>
      <div><h3>Contact</h3><p><a href="${site.phoneHref}">${esc(site.phone)}</a></p><p><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></p><p><a href="${site.whatsapp}" rel="noopener" target="_blank">WhatsApp</a></p></div>
      <div><h3>Explore</h3><ul><li><a href="${base}projects.html">Projects</a></li><li><a href="${base}about.html">About</a></li><li><a href="${base}services.html">Services</a></li><li><a href="${base}contact.html">Contact</a></li></ul></div>
    </div>
    <p class="footer-big" aria-hidden="true">${esc(site.wordmark[0])}<span>${esc(site.wordmark[1])}</span></p>
    <div class="footer-base"><span>&copy; <span data-year-now>2026</span> ${esc(site.name)}. All rights reserved.</span><span>${esc(site.descriptor)}, ${esc(site.city)}</span></div>
  </div>
</footer>
${GA_ID ? `<script src="${base}js/analytics.js" defer></script>\n` : ''}<script src="${base}js/vendor/gsap.min.js" defer></script>
<script src="${base}js/vendor/ScrollTrigger.min.js" defer></script>
<script src="${base}js/vendor/lenis.min.js" defer></script>
${gl ? `<script src="${base}js/gl.js?v=${BUILD_V}" defer></script>\n` : ''}<script src="${base}js/main.js?v=${BUILD_V}" defer></script>
</body>
</html>
`;
  const out = path.join(PUB, file);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
}

/* ---------- 3D model notes (models are illustrative, built in code from the project descriptions) ---------- */
const MODEL_NOTE = {
  'tennis-academy': 'Five courts below road level, stepped seating and tensile fabric canopies over the stands.',
  'chang-ghar': 'A bamboo house raised 1,200 mm above ground, shown with a rising flood beneath it.',
  'tensile-fabric': 'A tensioned fabric surface held by masts, ridge and valley cables and corner tie-downs.',
  'hatigaon-residence': 'A massing study of the residence with a granite plinth and a clay jali screen.',
  'house-of-cigarettes': 'The 20 ft by 12 ft kiosk with its counter, shelves and shaded seating.',
  'working-drawings': 'A staircase pulled apart flight by flight, as in the staircase working drawings.'
};
const WIRE_BTN = '<button class="wire" type="button" data-wire aria-pressed="false" data-magnetic><i></i>Wireframe</button>';

function viewerSection() {
  const tabs = projects.map((p, i) => `<li><button type="button" data-model="${p.slug}" data-title="${esc(p.title)}" data-note="${esc(MODEL_NOTE[p.slug])}" data-href="projects/${p.slug}.html" aria-pressed="${i === 0 ? 'true' : 'false'}"><span class="vt-n">${p.number}</span><span class="vt-t">${esc(p.title)}</span><small>${esc(p.categoryLabel)}</small></button></li>`).join('');
  return `<section class="section section--line viewer" data-viewer data-initial="${projects[0].slug}">
  <div class="container">
    <div class="section-head"><h2 class="display" data-split>In three <em>dimensions</em></h2><p class="eyebrow">Drag to rotate &middot; Hover to explode</p></div>
    <div class="viewer__grid">
      <ol class="viewer__tabs" role="list">${tabs}</ol>
      <div class="viewer__main">
        <div class="viewer__stage" data-cursor="Drag" role="img" aria-label="Interactive 3D model of the selected project"></div>
        <div class="viewer__bar">
          <div><p class="viewer__title" data-vtitle>${esc(projects[0].title)}</p><p class="viewer__note" data-vnote>${esc(MODEL_NOTE[projects[0].slug])}</p></div>
          <div class="viewer__actions">${WIRE_BTN}<a class="link-arrow" data-vlink href="projects/${projects[0].slug}.html">View project <span aria-hidden="true">&rarr;</span></a></div>
        </div>
        <p class="viewer__fine">Illustrative models built from the project descriptions, not construction models.</p>
      </div>
    </div>
  </div>
</section>`;
}

/* ---------- reusable blocks ---------- */
function card(base, p) {
  const h = heroOf(p);
  return `<a class="card reveal" href="${base}projects/${p.slug}.html" data-tr="${esc(p.title)}" data-cursor="View" data-card data-category="${p.category}" data-years="${p.years.join(',')}">
    <div class="card__media">${img(base, p.slug, h, { alt: heroAlt(p), sizes: '(min-width: 900px) 55vw, 100vw' })}</div>
    <div class="card__cap"><span class="card__num">${p.number}</span><div class="card__body"><h3 class="card__title"><span>${esc(p.title)}</span></h3><p class="card__meta">${esc(p.city)} &middot; ${esc(p.year)} &middot; ${esc(p.categoryLabel)}</p></div></div>
  </a>`;
}
function indexRow(base, p) {
  return `<a class="index__row" href="${base}projects/${p.slug}.html" data-tr="${esc(p.title)}" data-row data-category="${p.category}" data-years="${p.years.join(',')}"><span class="index__n">${p.number}</span><span class="index__name">${esc(p.title)}</span><span class="index__cat">${esc(p.categoryLabel)}</span><span class="index__loc">${esc(p.city)}</span><span class="index__yr">${esc(p.year)}</span></a>`;
}
function cta(base, withMark) {
  return `<section class="section section--line cta">${withMark ? `<div class="cta__mark" data-mark="${markPaths.join('|')}" aria-hidden="true"></div>` : ''}<div class="container cta__in">
    <p class="eyebrow reveal">Start a project</p>
    <h2 class="display" data-split>Let&rsquo;s discuss your <em>project.</em></h2>
    <div class="cta__row">
      <a class="cta__btn" data-magnetic href="${base}contact.html" data-tr="Contact"><span>Enquire ${ARROW}</span></a>
      <div class="cta__links reveal"><a href="${site.phoneHref}">${esc(site.phone)}</a><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></div>
    </div>
  </div></section>`;
}
const SERVICE_IMG = [['tennis-academy', '03'], ['tennis-academy', '08'], ['chang-ghar', '01'], ['working-drawings', 'd01'], ['tensile-fabric', '02'], ['chang-ghar', '03']];
function servicesRows(base) {
  return site.services.map((s, i) => {
    const im = SERVICE_IMG[i % SERVICE_IMG.length];
    return `<li class="row reveal"><span class="row__n">${pad2(i + 1)}</span><h3 class="row__t">${esc(s.title)}</h3><div class="row__d"><p>${esc(s.text)}</p></div></li>`;
  }).join('');
}
function pjHead(a, b, left, mid, right) {
  return `<section class="pj-head"><div class="container">
  <h1 class="pj-title" aria-label="${esc(a + b)}"><span class="reveal" aria-hidden="true">${a}</span><i class="pj-dash reveal" aria-hidden="true"></i><span class="reveal" data-delay=".1" aria-hidden="true">${b}</span></h1>
  <div class="pj-capt reveal" data-delay=".2"><p>${left}</p><p class="pj-capt__c">${mid}</p><p>${right}</p></div>
</div></section>`;
}
function headBlock(base, eyebrow, h1, lede) {
  return `<section class="page-head"><div class="container">
  <p class="eyebrow reveal">${eyebrow}</p>
  <h1 class="display" data-split>${h1}</h1>
  ${lede ? `<p class="reveal" data-delay=".15">${lede}</p>` : ''}
</div></section>`;
}

/* ---------- home ---------- */

/* ---------- editorial section pattern: numbered label bar, marquee headline, project stack, tile grid ---------- */
function label(n, title, link) {
  return `<div class="label"><span class="label__n"><i aria-hidden="true"></i>${n}</span><h2 class="label__t">${title}</h2><span class="label__a">${link || ''}</span></div>`;
}
const lastItalic = (t) => { const w = t.split(' '); return w.length > 1 ? `${esc(w.slice(0, -1).join(' '))} <i>${esc(w[w.length - 1])}</i>` : esc(t); };
const ICONS = [
  '<path d="M6 42V6l36 36z"/><path d="M6 24l18 18"/><path d="M14 42v-6M22 42v-3M30 42v-6"/>',
  '<rect x="6" y="6" width="14" height="14"/><rect x="28" y="6" width="14" height="14"/><rect x="6" y="28" width="14" height="14"/><circle cx="35" cy="35" r="7"/>',
  '<path d="M24 5l17 9.5v19L24 43 7 33.5v-19z"/><path d="M7 14.5L24 24l17-9.5M24 24v19"/>',
  '<rect x="4" y="15" width="40" height="18"/><path d="M11 15v7M18 15v5M25 15v7M32 15v5M39 15v7"/>',
  '<path d="M4 30c7-12 13-12 20 0s13 12 20 0"/><path d="M4 18c7-12 13-12 20 0s13 12 20 0"/><path d="M4 42V30M44 42V30"/>',
  '<circle cx="24" cy="24" r="8"/><path d="M24 4v7M24 37v7M4 24h7M37 24h7M10 10l5 5M33 33l5 5M38 10l-5 5M15 33l-5 5"/>'
];
const TILE_NAMES = ['Architectural design', 'Urban planning', '3D modelling', 'Working drawings', 'Tensile structures', 'Climate-responsive'];
function tile(i, extra) {
  return `<li class="tile${i === 0 ? ' tile--ink' : ''} reveal${extra || ''}"><svg class="tile__i" viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[i]}</svg><span class="tile__n">${pad2(i + 1)}</span><h3 class="tile__t">${TILE_NAMES[i]}</h3><p class="tile__d">${esc(site.services[i].text)}</p></li>`;
}

function pjCats() { return [['all', `All (${pad2(projects.length)})`]].concat([...new Map(projects.map((p) => [p.category, p.categoryLabel]))]); }
function pjThumbs(base) {
  return projects.map((p) => `<a class="pj-thumb reveal" href="${base}projects/${p.slug}.html" data-tr="${esc(p.title)}" data-cursor="View" data-row data-category="${p.category}" data-years="${p.years.join(',')}"><span class="pj-thumb__img">${img(base, p.slug, heroOf(p), { alt: '', sizes: '(min-width: 900px) 14vw, 30vw' })}</span><span class="pj-thumb__t">${esc(p.title)}</span></a>`).join('');
}
function pjItems(base, list) {
  return list.map((p, i) => `<article class="pj-item reveal" data-card data-slot="${i % 3}" data-category="${p.category}" data-years="${p.years.join(',')}">
    <a class="pj-item__img" href="${base}projects/${p.slug}.html" data-tr="${esc(p.title)}" data-cursor="View" aria-label="${esc(p.title)}">${img(base, p.slug, heroOf(p), { alt: heroAlt(p), sizes: '(min-width: 900px) 62vw, 100vw' })}</a>
    <div class="pj-item__meta"><div><h3><a href="${base}projects/${p.slug}.html" data-tr="${esc(p.title)}">${esc(p.title)}</a></h3><p>${esc(p.location)}</p><p>${esc(p.categoryLabel)}</p></div><span class="pj-item__yr">${p.number} &nbsp;/&nbsp; ${esc(p.year)}</span></div>
  </article>`).join('');
}


/* ---------- minimal white layer ---------- */
function mnHead(label, h1, lede) {
  return `<section class="mn-head"><div class="container">
  <p class="mn-label reveal">${label}</p>
  <h1 class="mn-h1 reveal" data-delay=".05">${h1}</h1>
  ${lede ? `<p class="mn-lede reveal" data-delay=".12">${lede}</p>` : ''}
</div></section>`;
}
function mnCard(base, p, i = 0) {
  return `<a class="mn-card pj-thumb reveal" data-zig="${i % 2}" href="${base}projects/${p.slug}.html" data-tr="${esc(p.title)}" data-cursor="View" data-card data-row data-category="${p.category}" data-years="${p.years.join(',')}">
  <span class="pj-thumb__img">${img(base, p.slug, heroOf(p), { alt: heroAlt(p), sizes: '(min-width: 1100px) 56vw, 100vw' })}</span>
  <span class="mn-card__cap"><span class="mn-card__n">${p.number}.</span><span class="mn-card__t">${esc(p.title)}</span><span class="mn-card__m">${esc(p.city)} &middot; ${esc(p.year)}</span></span>
</a>`;
}
function mnFilters() {
  return `<div class="mn-filter reveal" role="group" aria-label="Filter by category">${pjCats().map(([k, l], i) => `<button type="button" data-cat="${k}" aria-pressed="${i === 0 ? 'true' : 'false'}">${esc(l)}</button>`).join('')}</div>`;
}
const mnList = (rows) => `<ul class="mn-table">${rows.map(([when, a, b]) => `<li><span>${esc(when)}</span><div><b>${esc(a)}</b><em>${esc(b)}</em></div></li>`).join('')}</ul>`;

function home() {
  const slides = [projects[0], projects[1], projects[2]];
  const slideHtml = slides.map((p, i) => `<div class="hero__slide${i === 0 ? ' is-active' : ''}" data-title="${esc(p.title)}" data-href="projects/${p.slug}.html" data-gl="${src('', p.slug, '01', 1600)}">${img('', p.slug, '01', { alt: p.images[0].alt, sizes: '(min-width: 901px) 56vw, 100vw', eager: i === 0 })}</div>`).join('');
  const segs = slides.map((p, i) => `<button type="button" aria-label="Show ${esc(p.title)}"><i></i></button>`).join('');

  const rail = projects.map((p) => `<a class="rail__panel" href="projects/${p.slug}.html" data-tr="${esc(p.title)}" data-cursor="View">
      <div class="rail__media">${img('', p.slug, heroOf(p), { alt: heroAlt(p), sizes: '(min-width: 900px) 46vw, 100vw' }).replace(' loading="lazy"', ' loading="eager"')}</div>
      <div class="rail__cap"><div><h3 class="rail__title"><span>${esc(p.title)}</span></h3><p class="rail__meta">${esc(p.city)} &middot; ${esc(p.year)} &middot; ${esc(p.categoryLabel)}</p></div><span class="rail__num">${p.number}</span></div>
    </a>`).join('');

  const marqueeItems = ['Sports <i>architecture</i>', 'Residential', 'Tensile <i>structures</i>', 'Pavilions', 'Working <i>drawings</i>', 'Climate-responsive']
    .map((t) => `<span class="marquee__item">${t}</span>`).join('');

  const body = `
<section class="hero" data-hero aria-label="Featured projects">
  <div class="hero__panel">
    <div class="hero__top">
      <a class="hero__brand" href="index.html" aria-label="${esc(site.name)}, home">${markSvg('', 'solid')}<span class="hero__brandword">${esc(site.wordmark[0])}<span>${esc(site.wordmark[1])}</span></span></a>
      <p class="hero__kicker">${esc(site.name)} &mdash; ${esc(site.descriptor)}</p>
      <h1 class="hero__title" data-split="hero">Designing with <em>climate,</em> material and place.</h1>
    </div>
    <nav class="hero__menu" aria-label="Primary">
      ${[['Projects', 'projects.html'], ['About', 'about.html'], ['Services', 'services.html'], ['Contact', 'contact.html']].map(([l, h], i) => `<a href="${h}"><span class="hm-in"><span class="hm-n">${pad2(i + 1)}</span><span class="hm-t">${l}</span><span class="hm-a" aria-hidden="true">&rarr;</span></span></a>`).join('')}
    </nav>
    <div class="hero__foot"><span class="hero__coord">26.1445&deg; N &nbsp; 91.7362&deg; E &nbsp; Guwahati</span><a class="hero__tel" href="${site.phoneHref}">${esc(site.phone)}</a></div>
  </div>
  <div class="hero__media">
    <div class="hero__slides">${slideHtml}</div>
    <div class="hero__shade"></div>
    <div class="hero__marks" aria-hidden="true"><span class="m1"></span><span class="m2"></span></div>
    <div class="hero__scroll" aria-hidden="true">Scroll</div>
    <div class="hero__bar">
      <div class="hero__segs">${segs}</div>
      <div class="hero__now"><a href="projects/${slides[0].slug}.html" data-hero-title data-cursor="View">${esc(slides[0].title)}</a><span data-hero-count>01 / ${pad2(slides.length)}</span>
        <button type="button" data-hero-prev aria-label="Previous project"><svg width="16" height="10" viewBox="0 0 16 10" fill="none" stroke="currentColor"><path d="M15 5H1M5 1L1 5l4 4"/></svg></button>
        <button type="button" data-hero-next aria-label="Next project"><svg width="16" height="10" viewBox="0 0 16 10" fill="none" stroke="currentColor"><path d="M1 5h14M11 1l4 4-4 4"/></svg></button>
      </div>
    </div>
  </div>
</section>

<section class="mn-intro"><div class="container mn-split">
  <p class="mn-label reveal">Studio</p>
  <div>
    <p class="mn-statement reveal">${esc(site.name)} is an architecture and planning studio in Guwahati. We design buildings that answer to their climate, their materials and the people who use them.</p>
    <a class="mn-link reveal" href="about.html" data-tr="About">About the studio <span aria-hidden="true">&rarr;</span></a>
  </div>
</div></section>

<section class="mn-projects" id="work" data-sp>
  <div class="container" data-filters>
    <div class="mn-bar"><p class="mn-label reveal">Selected projects</p>
      <div class="sp-ctrl reveal">
        <a class="mn-link" href="projects.html" data-tr="Projects">All projects <span aria-hidden="true">&rarr;</span></a>
        <div class="sp-tabs" role="tablist" aria-label="Project layout">
          <button type="button" role="tab" id="sp-t1" aria-controls="sp-v1" aria-selected="true" data-sp-tab="1" aria-label="Layout 1: columns">1</button>
          <button type="button" role="tab" id="sp-t2" aria-controls="sp-v2" aria-selected="false" tabindex="-1" data-sp-tab="2" aria-label="Layout 2: index">2</button>
        </div>
      </div>
    </div>
    <div class="sp-view" id="sp-v1" role="tabpanel" aria-labelledby="sp-t1" data-sp-view="1">
      ${mnFilters()}
      <div class="mn-grid mn-tall">${projects.map((p, i) => mnCard('', p, i)).join('')}</div>
      <p class="empty" data-empty hidden>No projects match this filter.</p>
    </div>
    <div class="sp-view" id="sp-v2" role="tabpanel" aria-labelledby="sp-t2" data-sp-view="2" hidden>
      <div class="sp-ix">
        <a class="sp-ix__stage" href="projects/${projects[0].slug}.html" data-tr="${esc(projects[0].title)}" data-cursor="View" data-sp-stage aria-label="Open the selected project">
          <span class="sp-ix__frame">${projects.map((p, i) => `<span class="sp-ix__img${i === 0 ? ' is-on' : ''}" data-i="${i}">${img('', p.slug, heroOf(p), { alt: '', sizes: '(min-width: 900px) 40vw, 0px' })}</span>`).join('')}</span>
          <span class="sp-ix__cap"><span><b data-sp-n>01</b> / ${pad2(projects.length)}</span><span data-sp-c>${esc(projects[0].categoryLabel)}</span></span>
        </a>
        <ol class="sp-ix__list">${projects.map((p, i) => `<li><a class="sp-ix__row${i === 0 ? ' is-on' : ''}" href="projects/${p.slug}.html" data-tr="${esc(p.title)}" data-cursor="View" data-i="${i}" data-c="${esc(p.categoryLabel)}">
          <span class="sp-ix__n">${p.number}</span>
          <span class="sp-ix__th">${img('', p.slug, heroOf(p), { alt: '', sizes: '88px' })}</span>
          <span class="sp-ix__t">${esc(p.title)}</span>
          <span class="sp-ix__m"><span>${esc(p.city)}</span><span>${esc(p.year)}</span></span>
          <span class="sp-ix__go" aria-hidden="true">&rarr;</span></a></li>`).join('')}</ol>
      </div>
    </div>
  </div>
</section>

<section class="mn-model" aria-label="3D representation">
  <div class="container mn-split">
    <div class="mn-side reveal"><p class="mn-label">3D representation</p><h2 class="mn-h2">Hatigaon Residence</h2><p>Guwahati, Assam</p><p class="mn-small">Floor plans revised and drawn as isometric 3D views, placing the building in its context. Turning on its own; drag to rotate.</p></div>
    <div class="mn-model__stage pj-model__stage feature__img" data-clay>${img('', 'hatigaon-residence', '01', { alt: 'Isometric 3D view of the Hatigaon Residence with its jali screens and balconies', sizes: '(min-width: 900px) 62vw, 100vw' })}</div>
  </div>
</section>

<section class="mn-services" aria-label="Services">
  <div class="container mn-split">
    <div class="mn-sticky"><p class="mn-label reveal">Services</p><p class="mn-count reveal" data-live="${site.services.length}" aria-label="${site.services.length} services"><span aria-hidden="true">(</span><span class="mn-count__d" data-col="0" aria-hidden="true"><b>${[0, 1].map(n => `<i>${n}</i>`).join('')}</b></span><span class="mn-count__d" data-col="1" aria-hidden="true"><b>${[...Array(10).keys()].map(n => `<i>${n}</i>`).join('')}</b></span><span aria-hidden="true">)</span><small class="mn-count__of" aria-hidden="true">of ${pad2(site.services.length)}</small></p><a class="mn-link reveal" href="services.html" data-tr="Services">All services <span aria-hidden="true">&rarr;</span></a></div>
    <ol class="mn-list">${site.services.map((sv, i) => `<li class="reveal"><a class="mn-row" href="services.html" data-tr="Services"><span class="mn-list__n">${pad2(i + 1)}</span><h3>${esc(sv.title)}</h3><p>${esc(sv.text)}</p><span class="mn-row__go" aria-hidden="true">&rarr;</span></a></li>`).join('')}</ol>
  </div>
</section>

<section class="mn-practice" aria-label="Practice">
  <div class="container mn-split">
    <p class="mn-label reveal">Practice</p>
    <div>
      <p class="mn-statement mn-statement--s reveal">${esc(site.name)} is led by a Council of Architecture registered architect (${esc(site.registration)}), with training in architecture and urban planning and experience in design offices in New Delhi and Assam.</p>
      <div class="mn-cols">
        <div class="reveal"><p class="mn-k">Experience</p>${mnList(site.experience)}</div>
        <div class="reveal"><p class="mn-k">Education</p>${mnList(site.education)}</div>
      </div>
    </div>
  </div>
</section>
${cta('')}`;
  page({
    file: 'index.html', home: true, gl: true,
    description: 'RKAAYStudio is an architecture and planning studio in Guwahati, Assam. Selected work includes a tennis academy, a flood-resilient microhouse and a tensile fabric pavilion.',
    body
  });
}

/* ---------- projects index ---------- */
function projectsIndex() {
  const cats = [['all', `All (${pad2(projects.length)})`]].concat([...new Map(projects.map((p) => [p.category, p.categoryLabel]))]);
  const thumbs = projects.map((p) => `<a class="pj-thumb reveal" href="projects/${p.slug}.html" data-tr="${esc(p.title)}" data-cursor="View" data-row data-category="${p.category}" data-years="${p.years.join(',')}"><span class="pj-thumb__img">${img('', p.slug, heroOf(p), { alt: '', sizes: '(min-width: 900px) 14vw, 30vw' })}</span><span class="pj-thumb__t">${esc(p.title)}</span></a>`).join('');
  const items = projects.map((p, i) => `<article class="pj-item reveal" data-card data-slot="${i % 3}" data-category="${p.category}" data-years="${p.years.join(',')}">
    <a class="pj-item__img" href="projects/${p.slug}.html" data-tr="${esc(p.title)}" data-cursor="View" aria-label="${esc(p.title)}">${img('', p.slug, heroOf(p), { alt: heroAlt(p), sizes: '(min-width: 900px) 62vw, 100vw' })}</a>
    <div class="pj-item__meta"><div><h3><a href="projects/${p.slug}.html" data-tr="${esc(p.title)}">${esc(p.title)}</a></h3><p>${esc(p.location)}</p><p>${esc(p.categoryLabel)}</p></div><span class="pj-item__yr">${p.number} &nbsp;/&nbsp; ${esc(p.year)}</span></div>
  </article>`).join('');
  const body = `
${mnHead('Projects', 'Selected work', 'Architecture, planning and technical work from 2020 to 2023: sports architecture, flood-resilient housing, tensile structures and working drawings. Each project begins with the site and the climate it has to answer to.')}
<section class="mn-projects mn-projects--page">
  <div class="container" data-filters>
    ${mnFilters()}
    <div class="mn-grid">${projects.map((p, i) => mnCard('', p, i)).join('')}</div>
    <p class="empty" data-empty hidden>No projects match this filter.</p>
  </div>
</section>
${cta('')}`;
  page({
    file: 'projects.html', active: 'projects', title: 'Projects',
    description: 'Selected architecture and planning projects by RKAAYStudio: Tennis Academy, Chang Ghar, Tensile Fabric Pavilion, Hatigaon Residence, House of Cigarettes and working drawings.',
    body
  });
}

/* ---------- project pages ---------- */
const GALLERY_CYCLE = ['full', 'p6', 'p6', 'l8', 'r8', 'full'];
function projectPage(p, i) {
  const base = '../';
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const h = heroOf(p);

  const COORDS = {
    'tennis-academy': ['Noida', 28.5355, 77.3910],
    'chang-ghar': ['North Guwahati', 26.1888, 91.7519],
    'tensile-fabric': ['Greater Noida', 28.4744, 77.5040],
    'hatigaon-residence': ['Hatigaon, Guwahati', 26.1397, 91.8000],
    'house-of-cigarettes': ['Imphal', 24.8170, 93.9368],
    'working-drawings': [['Noida', 28.5355, 77.3910], ['Tingkhong', 27.4900, 95.3000], ['Nagaon', 26.3500, 92.6833]]
  };
  const fmtC = (la, lo) => `${Math.abs(la).toFixed(4)}\u00b0 ${la >= 0 ? 'N' : 'S'}\u2002\u2002${Math.abs(lo).toFixed(4)}\u00b0 ${lo >= 0 ? 'E' : 'W'}`;
  const cc = COORDS[p.slug];
  const coordHtml = cc ? (Array.isArray(cc[0]) ? cc : [cc]).map(([n, la, lo]) => `<span>${fmtC(la, lo)}\u2002\u2002${esc(n)}</span>`).join('') : '';
  const facts = p.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  const abstract = p.abstract.map((t, k) => `<p class="reveal${k === 0 ? ' lead' : ''}">${esc(t)}</p>`).join('');

  const sections = p.sections.map((s) => {
    const paras = (s.paragraphs || []).map((t) => `<p class="reveal">${esc(t)}</p>`).join('');
    const items = (s.items && s.items.length)
      ? `<dl class="defs">${s.items.map(([a, b]) => b ? `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>` : `<div class="solo"><dt>${esc(a)}</dt></div>`).join('')}</dl>` : '';
    return `<section class="p-block"><div class="container grid-12"><h2 class="display" data-split>${esc(s.title)}</h2><div class="p-block__body">${paras}${items}</div></div></section>`;
  }).join('');

  const rest = p.images.slice(1);
  const figs = rest.map((im, k) => {
    const cls = GALLERY_CYCLE[k % GALLERY_CYCLE.length];
    const m = meta(p.slug, im.n);
    const sizes = cls === 'full' ? '100vw' : '(min-width: 760px) 55vw, 100vw';
    return `<figure class="fig fig--${cls}"><button type="button" data-lb="${biggest(base, p.slug, im.n)}" data-alt="${esc(im.alt)}" data-cursor="Enlarge" aria-label="Enlarge image: ${esc(im.alt)}"><div class="px clip"><img src="${src(base, p.slug, im.n, mid(p.slug, im.n))}" srcset="${srcset(base, p.slug, im.n)}" sizes="${sizes}" width="${m.w}" height="${m.h}" alt="${esc(im.alt)}" loading="lazy" decoding="async"></div></button><figcaption><span>${esc(im.alt)}</span></figcaption></figure>`;
  }).join('');
  const gallery = rest.length ? `<section class="container"><div class="gallery-head"><h2 class="display" data-split>Gallery</h2><span class="eyebrow">${rest.length + 1} images</span></div><div class="gallery">${figs}</div></section>` : '';

  const sheets = p.drawings.length ? `<section class="container sheets-wrap"><div class="gallery-head"><h2 class="display" data-split>Drawings</h2><span class="eyebrow">${p.drawings.length} ${p.drawings.length === 1 ? 'sheet' : 'sheets'}</span></div><div class="sheets">${p.drawings.map((d, k) => {
    const m = meta(p.slug, d.n);
    return `<figure class="sheet reveal"><button type="button" data-lb="${biggest(base, p.slug, d.n)}" data-alt="${esc(d.caption)}" data-cursor="Enlarge" aria-label="Enlarge drawing: ${esc(d.caption)}"><img src="${src(base, p.slug, d.n, 1800)}" srcset="${srcset(base, p.slug, d.n)}" sizes="(min-width: 1500px) 1440px, 100vw" width="${m.w}" height="${m.h}" alt="${esc(d.caption)}" loading="lazy" decoding="async"></button><figcaption><span>${esc(d.caption)}</span></figcaption></figure>`;
  }).join('')}</div></section>` : '';

  const heroBlock = p.heroSheet ? '' : `<div class="p-hero" data-lb="${biggest(base, p.slug, h)}" data-alt="${esc(p.images[0].alt)}" data-cursor="Enlarge" role="button" tabindex="0" aria-label="Enlarge image: ${esc(p.images[0].alt)}"><img src="${src(base, p.slug, h, mid(p.slug, h))}" srcset="${srcset(base, p.slug, h)}" sizes="100vw" width="${meta(p.slug, h).w}" height="${meta(p.slug, h).h}" alt="${esc(p.images[0].alt)}" fetchpriority="high" decoding="async"></div>`;

  const model = `<section class="container model" data-viewer-single="${p.slug}">
  <div class="gallery-head"><h2 class="display" data-split>3D model</h2><span class="eyebrow">Drag to rotate &middot; Hover to explode</span></div>
  <div class="viewer__stage viewer__stage--wide" data-cursor="Drag" role="img" aria-label="Interactive 3D model of ${esc(p.title)}"></div>
  <div class="viewer__bar"><div><p class="viewer__note">${esc(MODEL_NOTE[p.slug])}</p><p class="viewer__fine">Illustrative model built from the project description, not a construction model.</p></div><div class="viewer__actions">${WIRE_BTN}</div></div>
</section>`;
  const nh = heroOf(next);
  const body = `
<section class="p-head"><div class="container">
  <a class="back" href="${base}projects.html" data-tr="Projects"><span aria-hidden="true">&larr;</span> All projects</a>
  <div class="p-head__row"><h1 class="display" data-split>${esc(p.title)}</h1><span class="p-head__num" aria-hidden="true">${p.number}</span></div>
  <div class="p-head__meta reveal"><span><small>Location</small>${esc(p.city)}</span><span><small>Year</small>${esc(p.year)}</span><span><small>Type</small>${esc(p.categoryLabel)}</span>${coordHtml ? `<span class="coord"><small>Coordinates</small>${coordHtml}</span>` : ''}</div>
</div></section>
${heroBlock}
<section class="p-info"><div class="container grid-12">
  <dl class="facts reveal">${facts}</dl>
  <div class="p-text"><p class="lead reveal">${esc(p.tagline)}</p>${abstract}</div>
</div></section>
${sections}
${gallery}
${sheets}
<div class="container"><div class="p-share"><button type="button" data-share data-magnetic>Share this project</button><output data-share-out aria-live="polite"></output></div></div>
<div class="container prevp"><a href="${prev.slug}.html" data-tr="${esc(prev.title)}"><span aria-hidden="true">&larr;</span> ${esc(prev.title)}</a><a href="${base}projects.html" data-tr="Projects">All projects</a></div>
<a class="nextp" href="${next.slug}.html" data-tr="${esc(next.title)}" data-cursor="Next">
  <img src="${src(base, next.slug, nh, mid(next.slug, nh))}" srcset="${srcset(base, next.slug, nh)}" sizes="100vw" width="${meta(next.slug, nh).w}" height="${meta(next.slug, nh).h}" alt="" loading="lazy">
  <div class="nextp__in container"><p class="eyebrow"><span>Next project</span><span>${next.number}</span></p><strong>${esc(next.title)}</strong></div>
</a>`;
  page({
    file: `projects/${p.slug}.html`, base, active: 'projects', title: p.title, progress: true,
    description: `${p.title}: ${p.tagline} ${p.location}, ${p.year}.`,
    body
  });
}

/* ---------- about ---------- */
function about() {
  const tl = (rows) => `<ul class="timeline">${rows.map(([when, a, b]) => `<li class="reveal"><span class="when">${esc(when)}</span><div><h3>${esc(a)}</h3><p>${esc(b)}</p></div></li>`).join('')}</ul>`;
  const body = `
${mnHead('About', 'The studio', 'An architecture and planning studio in Guwahati, Assam.')}
<section class="section--tight intro"><div class="container grid-12">
  <p class="eyebrow reveal">Our approach</p>
  <div class="intro__body about-intro">
    <p class="intro__text" data-scrub>Buildings that answer to their context. A stadium sunk below the road, a house lifted above the flood, a fabric roof tuned to the sun.</p>
    <p class="reveal">${esc(site.name)} is an architecture and planning studio in Guwahati, Assam. Our work spans sports architecture, flood-resilient housing, tensile fabric structures and the technical drawings that carry a design through to construction.</p>
    <p class="reveal">We start from the site: its climate, its water, its materials and the people who will use it. The studio is led by a Council of Architecture registered architect (${esc(site.registration)}) with postgraduate training in urban planning and experience across design offices in New Delhi and Assam.</p>
  </div>
</div></section>
<div class="container"><div class="px clip wide-img"><img src="${src('', 'tensile-fabric', '01', 1600)}" srcset="${srcset('', 'tensile-fabric', '01')}" sizes="100vw" width="${meta('tensile-fabric', '01').w}" height="${meta('tensile-fabric', '01').h}" alt="Perforated fabric pavilion with a V-shaped roof" loading="lazy"></div></div>

<section class="section"><div class="container split">
  <div class="split__l"><h2 class="display" data-split>Experience</h2></div>
  <div class="split__r">${tl(site.experience)}</div>
</div></section>
<section class="section section--line"><div class="container split">
  <div class="split__l"><h2 class="display" data-split>Education</h2></div>
  <div class="split__r">${tl(site.education)}</div>
</div></section>
<section class="section section--line"><div class="container split">
  <div class="split__l"><h2 class="display" data-split>Recognition and studies</h2></div>
  <div class="split__r">${tl(site.recognition)}</div>
</div></section>
<section class="section section--line"><div class="container split">
  <div class="split__l"><h2 class="display" data-split>Tools and languages</h2></div>
  <div class="split__r reveal">
    <p class="eyebrow">Software</p>
    <ul class="chips chips--a">${site.software.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <p class="eyebrow">Languages</p>
    <ul class="chips chips--b">${site.languages.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
  </div>
</div></section>
${cta('')}`;
  page({
    file: 'about.html', active: 'about', title: 'About',
    description: 'About RKAAYStudio: an architecture and planning studio in Guwahati, Assam. Experience, education and registration.',
    body
  });
}

/* ---------- services ---------- */
function services() {
  const body = `
${mnHead('Services', 'What we do', 'From early concept and site studies to the working drawings used on site.')}
<section class="container pb-xl"><ul class="rows">${servicesRows('')}</ul></section>
${cta('')}`;
  page({
    file: 'services.html', active: 'services', title: 'Services',
    description: 'Architectural design, urban planning, 3D rendering, working drawings, tensile structures and climate-responsive construction from RKAAYStudio, Guwahati.',
    body
  });
}

/* ---------- contact ---------- */
function contact() {
  const map = `https://www.google.com/maps?q=${encodeURIComponent(site.mapQuery)}&output=embed`;
  const body = `
${mnHead('Contact', 'Get in touch', 'Tell us about your site, your brief and your timeline. We reply to every enquiry.')}
<section class="container"><div class="contact-grid">
  <form class="contact-form reveal" id="contact-form" data-api="${esc(process.env.API_BASE_URL ? process.env.API_BASE_URL.replace(/\/$/, '') : '')}" data-mailto="${esc(site.email)}" data-w3f="${esc(site.web3formsKey || '')}" novalidate>
    <div class="two">
      <div class="field"><label for="f-name">Name</label><input id="f-name" name="name" type="text" autocomplete="name" required><p class="err" role="alert"></p></div>
      <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required><p class="err" role="alert"></p></div>
    </div>
    <div class="two">
      <div class="field"><label for="f-phone">Phone (optional)</label><input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="14" placeholder="98765 43210"><p class="err" role="alert"></p></div>
      <div class="field"><label for="f-type">Project type</label><select id="f-type" name="projectType">
        <option>Residential</option><option>Commercial</option><option>Sports and public</option><option>Pavilion or structure</option><option>Working drawings</option><option>Other</option></select></div>
    </div>
    <div class="field"><label for="f-message">Message</label><textarea id="f-message" name="message" required></textarea><p class="err" role="alert"></p></div>
    <div class="hp" aria-hidden="true"><label for="f-website">Leave this field empty</label><input id="f-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
    <button class="btn" type="submit" data-magnetic><span>Send enquiry</span>${ARROW}</button>
    <p class="form-status" id="form-status" role="status" aria-live="polite"></p>
  </form>
  <aside class="contact-info">
    <section class="reveal"><h2>Studio</h2><p>${site.address.map(esc).join('<br>')}</p></section>
    <section class="reveal"><h2>Phone</h2><p><a href="${site.phoneHref}">${esc(site.phone)}</a></p><p><a href="${site.whatsapp}" target="_blank" rel="noopener">Message on WhatsApp</a></p></section>
    <section class="reveal"><h2>Email</h2><p><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></p></section>
  </aside>
</div></section>
<div class="container"><div class="map map--card is-live reveal" data-map="${map}">
  <div class="map__grid" aria-hidden="true"><span class="map__pin"></span></div>
  <iframe class="map__frame" title="Map showing the studio location in Guwahati" src="${map}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
  <div class="map__info"><p class="mn-k">Studio</p><p class="map__addr">${site.address.map(esc).join('<br>')}</p>
    <div class="map__act"><a class="mn-link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.mapQuery)}" target="_blank" rel="noopener">Open in Maps <span aria-hidden="true">&rarr;</span></a></div></div>
</div></div>
<div class="spacer"></div>`;
  page({
    file: 'contact.html', active: 'contact', title: 'Contact',
    description: 'Contact RKAAYStudio, 4th Floor Panacea Square, Rajgarh Road, Bhangagarh, Guwahati. Phone +91 7099051010.',
    body
  });
}

/* ---------- 404 ---------- */
function notFound() {
  const body = `<section class="not-found"><div class="container"><p class="eyebrow">Error 404</p><h1 class="display nf-title" data-split>Page not <em>found</em></h1><p><a class="link-arrow" href="/index.html">Back to home <span aria-hidden="true">&rarr;</span></a></p></div></section>`;
  page({ file: '404.html', base: '/', title: 'Page not found', description: 'The page you are looking for could not be found.', body });
}

/* ---------- analytics (optional) ---------- */
if (GA_ID) {
  fs.writeFileSync(path.join(PUB, 'js/analytics.js'),
`window.dataLayer = window.dataLayer || [];
function gtag(){ dataLayer.push(arguments); }
gtag('js', new Date());
gtag('config', '${GA_ID}');
(function(){ var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=${GA_ID}'; document.head.appendChild(s); })();
`);
}

/* ---------- run ---------- */
home();
projectsIndex();
projects.forEach(projectPage);
about();
services();
contact();
notFound();
console.log(`Built ${3 + projects.length + 3} pages${GA_ID ? ' with analytics' : ''}.`);
