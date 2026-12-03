// Static site builder. No dependencies.
//   node build.mjs               draft build: shows amber "to confirm" markers, noindex, banner
//   node build.mjs --production  launch build: refuses to build until the owner has signed off
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');
const dist = join(root, 'dist');
// Production = an explicit --production flag, or a Vercel production deployment. Previews stay in draft.
const production = process.argv.includes('--production') || process.env.VERCEL_ENV === 'production';
const cfg = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const phoneOnly = cfg.contactForm === false; // no online form: phone and visit only
// Absolute site address for canonical links, sitemap and social previews. Falls back to the Vercel production address.
const base = (cfg.siteUrl || (production && process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '')).replace(/\/$/, '');

// ---------- launch gate (brief section 8.6) ----------
if (production) {
  const problems = [];
  for (const [key, ok] of Object.entries(cfg.confirmed)) {
    if (phoneOnly && key === 'email') continue;
    if (!ok) problems.push(`confirmed.${key} is not true (owner has not signed this off)`);
  }
  const required = phoneOnly ? ['phone'] : ['legalName', 'phone', 'email', 'responseTime', 'retention', 'siteUrl', 'turnstileSiteKey'];
  for (const key of required) {
    if (!cfg[key]) problems.push(`${key} is not set in site.config.json`);
  }
  if (problems.length) {
    console.error('\nProduction build refused. The launch gate is not met:\n');
    for (const p of problems) console.error('  - ' + p);
    console.error('\nSee README.md and docs/client-brief.md (sections 8 and 9).\n');
    process.exit(1);
  }
}

// ---------- helpers ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tbc = (label) => `<span class="tbc" title="Waiting for the owner to confirm">${esc(label)}</span>`;
const toTel = (n) => '+44' + n.replace(/\s+/g, '').replace(/^0/, '');
const { address: a } = cfg;
const addressLine = `${a.line1}, ${a.area}, ${a.town}, ${a.postcode}`;
const mapsUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${cfg.tradingName} ${addressLine}`);

function claim(key) {
  const c = cfg.claims[key];
  const isSet = c.value === undefined || c.value;
  if (c.confirmed && isSet) return c.value ? `${c.text} ${esc(c.value)}` : c.text;
  if (!production) return tbc(c.value === undefined ? c.text : `${c.text} …`);
  return '';
}

const phoneHtml = cfg.phone
  ? `<a class="call" href="tel:${toTel(cfg.phone)}">${esc(cfg.phone)}</a>`
  : tbc('Phone number to confirm');
const phoneBlock = cfg.phone
  ? `<a href="tel:${toTel(cfg.phone)}">${esc(cfg.phone)}</a>`
  : tbc(`Phone to confirm (van: ${cfg.phoneCandidates[0]}, Yell: ${cfg.phoneCandidates[1]})`);
const emailHtml = cfg.email ? `<a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>` : tbc('Email address to confirm');

const hoursTable = `<table class="hours"><caption class="visually-hidden">Opening hours</caption><tbody>${cfg.hours
  .map((h) => `<tr><th scope="row">${esc(h.days)}</th><td>${h.closed ? 'Closed' : `${h.open} to ${h.close}`}</td></tr>`)
  .join('')}</tbody></table>${cfg.confirmed.hours || production ? '' : `<p>${tbc('Hours to confirm')}</p>`}`;
const hoursText = cfg.hours.map((h) => `${h.days}: ${h.closed ? 'closed' : `${h.open} to ${h.close}`}`).join('; ');

const services = [
  { id: 'suites', title: 'Made-to-measure suites', text: 'New sofas and chairs made to fit your room and your taste.', photo: 'grey-floral-armchair', alt: 'Grey armchair with a floral back and seat and a diamond-pattern cushion' },
  { id: 'repairs', title: 'Repairs and re-springing', text: 'Sagging seats, broken springs and worn frames put right, so a good piece of furniture lasts longer.', photo: 'chair-stripped-to-frame', alt: 'Wooden-framed armchair stripped back to the frame, with upholstery tools on the floor' },
  { id: 'foam', title: 'New foam cushion interiors', text: 'Replacement foam for cushions that have lost their shape.', photo: 'leather-three-seater', alt: 'Brown leather three-seater sofa' },
  { id: 'antiques', title: 'Antique restoration', text: 'Careful re-covering and repair of older and antique chairs and furniture.', photo: 'antique-chair-striped-seat', alt: 'Dark wooden antique chair with a carved back and a striped green, red and gold seat' },
  { id: 'chairs', title: 'Chairs, stools and headboards', text: 'Single chairs, fireside chairs, dining chairs, stools and headboards, re-covered to look like new.', photo: 'red-velvet-armchair', alt: 'Armchair in red velvet with a red and cream floral back and seat' }
];
const arrow = '<svg class="i" aria-hidden="true"><use href="#i-arrow"/></svg>';
const servicesHome = `<ul class="svc-list">${services
  .map(
    (s) => `<li class="svc-row" data-reveal><a href="/services/#${s.id}">
  <img src="/img/${s.photo}.webp" alt="${esc(s.alt)}" width="800" height="800" loading="lazy">
  <span class="svc-text"><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></span>${arrow}
</a></li>`
  )
  .join('')}</ul>`;
const parker = claim('parkerKnoll');
const servicesFull = services
  .map((s, i) => {
    const extra = s.id === 'chairs' && parker ? `<p class="extra">${parker}</p>` : '';
    return `<article class="service" id="${s.id}" data-reveal>
  <div class="service-media"><img src="/img/${s.photo}.webp" alt="${esc(s.alt)}" width="800" height="800" loading="lazy"></div>
  <div class="service-copy"><p class="service-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</p><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>${extra}<p><a class="btn btn-quiet" href="/contact/">Contact us about this ${arrow}</a></p></div>
</article>`;
  })
  .join('\n');

const gallery = [
  { g: 'Chairs', f: 'red-velvet-armchair', alt: 'Armchair in red velvet with a red and cream floral back and seat', cap: 'Armchair in red velvet with a floral back' },
  { g: 'Chairs', f: 'grey-floral-armchair', alt: 'Grey armchair with a floral back and seat and a diamond-pattern cushion', cap: 'Grey armchair with a floral back and seat' },
  { g: 'Antiques', f: 'antique-chair-striped-seat', alt: 'Dark wooden antique chair with a carved back and a striped green, red and gold seat', cap: 'Antique chair with a striped silk-effect seat and brass studs' },
  { g: 'Leather suites', f: 'leather-three-seater', alt: 'Brown leather three-seater sofa', cap: 'Brown leather three-seater sofa' },
  { g: 'Leather suites', f: 'leather-armchair', alt: 'Brown leather armchair', cap: 'Brown leather armchair' },
  { g: 'Showroom', f: 'showroom', alt: 'A display of fabric sofas and chairs with table lamps', cap: 'Our showroom on Plungington Road' },
  { g: 'In the workshop', f: 'chair-stripped-to-frame', alt: 'Wooden-framed armchair stripped back to the frame, with a staple gun, hammer and scissors on the floor', cap: 'A chair stripped back to the frame, ready to be rebuilt' }
];
const slug = (g) => g.replace(/\W+/g, '-').toLowerCase();
const galleryHtml = ['Chairs', 'Antiques', 'Leather suites', 'Showroom', 'In the workshop']
  .map(
    (g) => `<section class="gallery-group" aria-labelledby="g-${slug(g)}">
<h2 id="g-${slug(g)}">${g}</h2>
<ul class="gallery">${gallery
      .filter((i) => i.g === g)
      .map(
        (i) => `<li data-reveal><a class="gallery-link" href="/img/${i.f}.webp" data-caption="${esc(i.cap)}"><img src="/img/${i.f}.webp" alt="${esc(i.alt)}" width="800" height="800" loading="lazy"><span class="gallery-cap">${esc(i.cap)}</span><span class="zoom" aria-hidden="true"><svg class="i"><use href="#i-plus"/></svg></span></a></li>`
      )
      .join('')}</ul></section>`
  )
  .join('\n');

const trust = [
  claim('freeEstimates'),
  claim('established'),
  cfg.hours[0] && !cfg.hours[0].closed ? `Open ${cfg.hours[0].days}, ${cfg.hours[0].open} to ${cfg.hours[0].close}` : ''
]
  .filter(Boolean)
  .map((t) => `<li>${t}</li>`)
  .join('');

const h0 = cfg.hours[0];
const hoursShortPlain = h0 && !h0.closed ? `${h0.days.replace('Monday to Friday', 'Mon–Fri')}, ${h0.open}–${h0.close}` : '';
const hoursShort = production || cfg.confirmed.hours ? esc(hoursShortPlain) : tbc(hoursShortPlain);
const needsOptions = cfg.needs.map((n) => `<option>${esc(n)}</option>`).join('');
const retention = cfg.retention ? esc(cfg.retention) : tbc('retention period to confirm');
const turnstile = cfg.turnstileSiteKey
  ? `<div class="cf-turnstile" data-sitekey="${esc(cfg.turnstileSiteKey)}" data-theme="light"></div>`
  : production ? '' : `<p class="notice">${tbc('Cloudflare Turnstile site key not set: the spam check is off in this preview')}</p>`;
const turnstileScript = cfg.turnstileSiteKey ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : '';
const payments = claim('payments');

const phoneTel = cfg.phone ? `tel:${toTel(cfg.phone)}` : '#';
const phoneText = cfg.phone ? esc(cfg.phone) : tbc('Phone to confirm');
const openStatus =
  h0 && !h0.closed && h0.days === 'Monday to Friday'
    ? `<p class="open-status" data-days="1,2,3,4,5" data-open="${esc(h0.open)}" data-close="${esc(h0.close)}" hidden><span class="os-text"></span></p>`
    : '';

const faqItems = [
  ['Where are you?', `We are at ${esc(addressLine)}. <a href="${esc(mapsUrl)}">Get directions</a>.`],
  ['When are you open?', `We are open ${esc(hoursText)}.`],
  ['How do I get a quote?', `Ring us on ${phoneHtml} or call in during opening hours and tell us what you have. We will talk through what it needs and what it would cost.`],
  ['What do you work on?', 'Re-upholstery, repairs and re-springing, new foam cushions, antique restoration, made-to-measure suites, and chairs, stools and headboards.']
];
const faq = `<div class="faq-list">${faqItems.map(([q, ans]) => `<details><summary>${q}</summary><p>${ans}</p></details>`).join('')}</div>`;

const bentoFiles = ['red-velvet-armchair', 'antique-chair-striped-seat', 'leather-three-seater', 'grey-floral-armchair', 'leather-armchair', 'chair-stripped-to-frame'];
const bento = `<ul class="bento">${bentoFiles
  .map((f) => gallery.find((g) => g.f === f))
  .map(
    (i) => `<li data-reveal><a class="gallery-link" href="/img/${i.f}.webp" data-caption="${esc(i.cap)}"><img src="/img/${i.f}.webp" alt="${esc(i.alt)}" width="800" height="800" loading="lazy"><span class="gallery-cap">${esc(i.cap)}</span><span class="zoom" aria-hidden="true"><svg class="i"><use href="#i-plus"/></svg></span></a></li>`
  )
  .join('')}</ul>`;

const footerServices = `<ul class="footer-links">${services.map((s) => `<li><a href="/services/#${s.id}">${esc(s.title)}</a></li>`).join('')}</ul>`;

const contactBand = `<section class="section cta contact-band">
  <div class="wrap band-grid">
    <div>
      <p class="eyebrow">Get in touch</p>
      <h2>Got something that needs doing?</h2>
      <p>Ring us or call in during opening hours. We are happy to talk through what you have.</p>
      <p class="band-phone">${phoneHtml}</p>
      <p class="actions"><a class="btn btn-large" href="${esc(mapsUrl)}">Get directions</a><a class="btn btn-large btn-ghost" href="/contact/">Contact details</a></p>
    </div>
    <div class="band-card">
      <h3>Find us</h3>
      <address>${esc(a.line1)}<br>${esc(a.area)}, ${esc(a.town)}<br>${esc(a.postcode)}</address>
      <h3>Opening hours</h3>
      ${hoursTable}
    </div>
  </div>
</section>`;

// ---------- data available to templates ----------
const data = {
  tradingName: esc(cfg.tradingName),
  descriptor: esc(cfg.descriptor),
  legalName: cfg.legalName ? esc(cfg.legalName) : tbc('Legal name to confirm'),
  addressLine: esc(addressLine),
  addressBlock: `${esc(a.line1)}<br>${esc(a.area)}, ${esc(a.town)}<br>${esc(a.postcode)}`,
  mapsUrl: esc(mapsUrl),
  phone: phoneBlock,
  email: emailHtml,
  hoursTable,
  hoursText: esc(hoursText),
  hoursShort,
  infoAddress: esc(`${a.line1}, ${a.area}, ${a.town}`),
  badgeClaim: claim('established'),
  servicesHome,
  faq,
  bento,
  footerServices,
  contactBand,
  openStatus,
  phoneTel,
  phoneText,
  servicesFull,
  gallery: galleryHtml,
  trust,
  needsOptions,
  retention,
  turnstile,
  turnstileScript,
  payments: payments ? `<p class="payments">${payments}</p>` : '',
  responseTime: cfg.responseTime ? esc(cfg.responseTime) : tbc('response time to confirm'),
  emailFallback: cfg.email ? `email us at <a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>` : `email us ${tbc('email to confirm')}`,
  draft: production ? '' : '1'
};

// ---------- templating ----------
const read = (p) => readFileSync(p, 'utf8');
function render(tpl, vars) {
  tpl = tpl.replace(/\{\{#if (\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, k, body) => (vars[k] ? body : ''));
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in vars)) throw new Error(`Template uses unknown variable {{${k}}}`);
    return vars[k];
  });
}
function parsePage(file) {
  const raw = read(file);
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file} needs a front-matter block`);
  const meta = Object.fromEntries(m[1].split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  return { meta, body: m[2] };
}

const navItems = [
  ['/', 'Home'],
  ['/services/', 'What we do'],
  ['/our-work/', 'Our work'],
  ['/about/', 'About us'],
  ['/contact/', 'Contact us']
];
const layout = read(join(src, 'layout.html'));

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const dir of ['css', 'js', 'img', 'fonts']) cpSync(join(src, dir), join(dist, dir), { recursive: true });
cpSync(join(src, 'favicon.svg'), join(dist, 'favicon.svg'));

const sitemap = [];
for (const file of readdirSync(join(src, 'pages')).sort()) {
  const { meta, body } = parsePage(join(src, 'pages', file));
  const path = meta.path;
  const nav = navItems
    .map(([href, label]) => `<li><a href="${href}"${href === path ? ' aria-current="page"' : ''}>${label}</a></li>`)
    .join('');
  const indexable = meta.index !== 'no' && production;
  const hasAll = cfg.phone && base;
  const jsonld =
    path === '/' && production && hasAll
      ? `<script type="application/ld+json">${JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'LocalBusiness',
          name: cfg.tradingName,
          url: base,
          telephone: cfg.phone,
          ...(cfg.email ? { email: cfg.email } : {}),
          image: base + '/img/red-velvet-armchair.webp',
          address: { '@type': 'PostalAddress', streetAddress: a.line1, addressLocality: a.town, addressRegion: 'Lancashire', postalCode: a.postcode, addressCountry: 'GB' },
          openingHoursSpecification: cfg.hours.filter((h) => !h.closed).map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: h.open, closes: h.close }))
        })}</script>`
      : '';
  const pageVars = {
    ...data,
    title: esc(meta.title),
    description: esc(meta.description),
    robots: indexable ? '' : '<meta name="robots" content="noindex">',
    canonical: base && indexable ? `<link rel="canonical" href="${esc(base + path)}">` : '',
    social: base && indexable
      ? [
          ['property', 'og:type', 'website'], ['property', 'og:locale', 'en_GB'], ['property', 'og:site_name', cfg.tradingName],
          ['property', 'og:title', meta.title], ['property', 'og:description', meta.description], ['property', 'og:url', base + path],
          ['property', 'og:image', base + '/img/red-velvet-armchair.webp'], ['property', 'og:image:width', '800'], ['property', 'og:image:height', '800'],
          ['property', 'og:image:alt', 'Armchair in red velvet with a red and cream floral back and seat'],
          ['name', 'twitter:card', 'summary'], ['name', 'twitter:title', meta.title], ['name', 'twitter:description', meta.description],
          ['name', 'twitter:image', base + '/img/red-velvet-armchair.webp']
        ].map(([k, n, v]) => `<meta ${k}="${n}" content="${esc(v)}">`).join('\n')
      : '',
    jsonld,
    nav,
    headerCall: phoneHtml,
    draftBanner: production ? '' : '<div class="draft-banner" role="note">Draft preview. Items marked <span class="tbc">like this</span> are waiting for the owner to confirm. Not for publishing.</div>',
    bodyClass: meta.bodyClass || ''
  };
  pageVars.content = render(body, pageVars);
  const html = render(layout, pageVars);
  const outDir = path === '/404.html' ? dist : join(dist, path);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path === '/404.html' ? join(dist, '404.html') : join(outDir, 'index.html'), html);
  if (indexable) sitemap.push(path);
}

if (production && base) {
  writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map((p) => `<url><loc>${base}${p}</loc></url>`).join('\n')}\n</urlset>\n`);
  writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
} else {
  writeFileSync(join(dist, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
}

// Business details the form handler needs for the customer auto-reply.
writeFileSync(
  join(root, 'api', '_business.js'),
  `// Generated by build.mjs from site.config.json. Do not edit by hand.\nexport default ${JSON.stringify(
    { tradingName: cfg.tradingName, phone: cfg.phone, responseTime: cfg.responseTime, hoursText, addressLine, needs: cfg.needs },
    null,
    2
  )};\n`
);

console.log(`Built ${production ? 'PRODUCTION' : 'draft'} site to dist/`);
