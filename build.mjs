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

const phones = [cfg.phone, cfg.phone2].filter(Boolean);
const phoneLink = (n, cls) => `<a${cls ? ` class="${cls}"` : ''} href="tel:${toTel(n)}">${esc(n)}</a>`;
const phoneHtml = phones.length ? phones.map((n) => phoneLink(n, 'call')).join(' <span class="amp">&amp;</span> ') : tbc('Phone number to confirm');
const headerPhone = phones.length ? phoneLink(phones[0], 'call') : tbc('Phone number to confirm');
const phoneBlock = phones.length ? phones.map((n) => phoneLink(n)).join('<br>') : tbc('Phone to confirm');
const emailHtml = cfg.email ? `<a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>` : tbc('Email address to confirm');

const to12 = (t) => {
  const [hh, mm] = String(t).split(':').map(Number);
  const h12 = hh % 12 || 12;
  return `${h12}${mm ? ':' + String(mm).padStart(2, '0') : ''}${hh < 12 ? 'am' : 'pm'}`;
};
const hoursTable = `<table class="hours"><caption class="visually-hidden">Opening Hours</caption><tbody>${cfg.hours
  .map((h) => `<tr><th scope="row">${esc(h.days)}</th><td>${h.closed ? 'Closed' : `${to12(h.open)} to ${to12(h.close)}`}</td></tr>`)
  .join('')}</tbody></table>${cfg.confirmed.hours || production ? '' : `<p>${tbc('Hours to confirm')}</p>`}`;
const hoursText = cfg.hours.map((h) => `${h.days}: ${h.closed ? 'closed' : `${to12(h.open)} to ${to12(h.close)}`}`).join('; ');

const services = [
  { id: 'suites', title: 'Made-to-Measure Suites', text: 'New sofas and chairs made to fit your room and your taste.', photo: 'grey-floral-armchair', alt: 'Grey armchair with a floral back and seat and a diamond-pattern cushion', page: '/made-to-measure-suites/' },
  { id: 'repairs', title: 'Repairs and Re-Springing', text: 'Sagging seats, broken springs and worn frames put right, so a good piece of furniture lasts longer.', photo: 'chair-stripped-to-frame', alt: 'Wooden-framed armchair stripped back to the frame, with upholstery tools on the floor' },
  { id: 'foam', title: 'New Foam Cushion Interiors', text: 'Replacement foam for cushions that have lost their shape.', photo: 'leather-three-seater', alt: 'Brown leather three-seater sofa' },
  { id: 'leather-repairs', title: 'Leather Repairs', text: 'Tears, scuffs and worn areas on leather sofas and chairs, repaired and colour-matched.', photo: 'leather-armchair', alt: 'Brown leather armchair', page: '/leather-repairs/' },
  { id: 'antiques', title: 'Antique Restoration', text: 'Careful re-covering and repair of older and antique chairs and furniture.', photo: 'antique-chair-striped-seat', alt: 'Dark wooden antique chair with a carved back and a striped green, red and gold seat' },
  { id: 'chairs', title: 'Chairs, Stools and Headboards', text: 'Single chairs, fireside chairs, dining chairs, stools and headboards, re-covered to look like new.', photo: 'red-velvet-armchair', alt: 'Armchair in red velvet with a red and cream floral back and seat', page: '/re-upholstery/' },
  { id: 'furniture', title: 'Furniture, Beds and Fitted Carpets', text: 'Furniture including Bridgecraft, Sealy beds and fitted carpets, from our showroom on Plungington Road.', photo: 'showroom', alt: 'A display of fabric sofas and chairs with table lamps' }
];
const servicesHome = `<ul class="svc-grid svc-track" tabindex="0" aria-label="What We Do, swipe sideways to see more">${services
  .map(
    (s) => `<li><a href="/services/#${s.id}">
  <img src="/img/${s.photo}.webp" srcset="/img/${s.photo}-480.webp 480w, /img/${s.photo}.webp 800w" sizes="(min-width: 800px) 380px, 80vw" alt="${esc(s.alt)}" width="800" height="800" loading="lazy">
  <h3>${esc(s.title)}</h3>
</a></li>`
  )
  .join('')}</ul>`;
const parker = claim('parkerKnoll');
const servicesFull = services
  .map((s) => {
    const extra = s.id === 'chairs' && parker ? `<p class="extra">${parker}</p>` : '';
    return `<article class="service" id="${s.id}">
  <div class="service-media"><img src="/img/${s.photo}.webp" srcset="/img/${s.photo}-480.webp 480w, /img/${s.photo}.webp 800w" sizes="(min-width: 800px) 33vw, 50vw" alt="${esc(s.alt)}" width="800" height="800" loading="lazy"></div>
  <div class="service-copy"><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>${s.page ? `<p class="more-link"><a href="${s.page}">Find out more</a></p>` : ''}${extra}</div>
</article>`;
  })
  .join('\n');

const gallery = [
  { g: 'Chairs', f: 'red-velvet-armchair', alt: 'Armchair in red velvet with a red and cream floral back and seat', cap: 'Armchair in Red Velvet with a Floral Back' },
  { g: 'Chairs', f: 'grey-floral-armchair', alt: 'Grey armchair with a floral back and seat and a diamond-pattern cushion', cap: 'Grey Armchair with a Floral Back and Seat' },
  { g: 'Antiques', f: 'antique-chair-striped-seat', alt: 'Dark wooden antique chair with a carved back and a striped green, red and gold seat', cap: 'Antique Chair with a Striped Silk-Effect Seat and Brass Studs' },
  { g: 'Leather Suites', f: 'leather-three-seater', alt: 'Brown leather three-seater sofa', cap: 'Brown Leather Three-Seater Sofa' },
  { g: 'Leather Suites', f: 'leather-armchair', alt: 'Brown leather armchair', cap: 'Brown Leather Armchair' },
  { g: 'Showroom', f: 'showroom', alt: 'A display of fabric sofas and chairs with table lamps', cap: 'Our Showroom on Plungington Road' },
  { g: 'In the Workshop', f: 'chair-stripped-to-frame', alt: 'Wooden-framed armchair stripped back to the frame, with a staple gun, hammer and scissors on the floor', cap: 'A Chair Stripped Back to the Frame, Ready to Be Rebuilt' }
];
const altFor = (i) => (i.alt.trim().toLowerCase() === i.cap.trim().toLowerCase() ? '' : esc(i.alt));
const slug = (g) => g.replace(/\W+/g, '-').toLowerCase();
const galleryHtml = ['Chairs', 'Antiques', 'Leather Suites', 'Showroom', 'In the Workshop']
  .map(
    (g) => `<section class="gallery-group gg-${Math.min(gallery.filter((i) => i.g === g).length, 2)}" aria-labelledby="g-${slug(g)}">
<h2 id="g-${slug(g)}">${g}</h2>
<ul class="gallery">${gallery
      .filter((i) => i.g === g)
      .map(
        (i) => `<li><a class="gallery-link" href="/img/${i.f}.webp" data-caption="${esc(i.cap)}"><img src="/img/${i.f}.webp" alt="${altFor(i)}" srcset="/img/${i.f}-480.webp 480w, /img/${i.f}.webp 800w" sizes="(min-width: 800px) 45vw, 100vw" width="800" height="800" loading="lazy"><span class="gallery-cap">${esc(i.cap)}</span></a></li>`
      )
      .join('')}</ul></section>`
  )
  .join('\n');

const trust = [claim('established')]
  .filter(Boolean)
  .map((t) => `<li>${t}</li>`)
  .join('');

const h0 = cfg.hours[0];
const hoursShortPlain = h0 && !h0.closed ? `${h0.days.replace('Monday to Friday', 'Mon–Fri')}, ${to12(h0.open)}–${to12(h0.close)}` : '';
const hoursShort = production || cfg.confirmed.hours ? esc(hoursShortPlain) : tbc(hoursShortPlain);
const needsOptions = cfg.needs.map((n) => `<option>${esc(n)}</option>`).join('');
const retention = cfg.retention ? esc(cfg.retention) : tbc('retention period to confirm');
const turnstile = cfg.turnstileSiteKey
  ? `<div class="cf-turnstile" data-sitekey="${esc(cfg.turnstileSiteKey)}" data-theme="light"></div>`
  : production ? '' : `<p class="notice">${tbc('Cloudflare Turnstile site key not set: the spam check is off in this preview')}</p>`;
const turnstileScript = cfg.turnstileSiteKey ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : '';
const payments = claim('payments');

const phoneTel = phones.length ? `tel:${toTel(phones[0])}` : '#';
const phoneText = phones.length ? esc(phones[0]) : tbc('Phone to confirm');
const homeWorkFiles = ['red-velvet-armchair', 'antique-chair-striped-seat', 'leather-three-seater', 'grey-floral-armchair', 'leather-armchair', 'chair-stripped-to-frame'];
const homeWork = `<div class="work-carousel" data-carousel>
<ul class="gallery work-track" tabindex="0" aria-label="Our work, swipe sideways to see more photos">${homeWorkFiles
  .map((f) => gallery.find((g) => g.f === f))
  .map(
    (i) => `<li><a class="gallery-link" href="/img/${i.f}.webp" data-caption="${esc(i.cap)}"><img src="/img/${i.f}.webp" alt="${altFor(i)}" srcset="/img/${i.f}-480.webp 480w, /img/${i.f}.webp 800w" sizes="(min-width: 800px) 33vw, 50vw" width="800" height="800" loading="lazy"><span class="gallery-cap">${esc(i.cap)}</span></a></li>`
  )
  .join('')}</ul>
<div class="work-nav" hidden>
  <button type="button" class="work-prev" aria-label="Previous photo">&lsaquo;</button>
  <div class="work-dots"></div>
  <button type="button" class="work-next" aria-label="Next photo">&rsaquo;</button>
</div>
</div>`;

const footerServices = `<ul class="footer-links">${services.map((s) => `<li><a href="/services/#${s.id}">${esc(s.title)}</a></li>`).join('')}</ul>`;

const mapEmbed = `https://maps.google.com/maps?q=${encodeURIComponent(`${cfg.tradingName}, ${addressLine}`)}&z=16&hl=en&output=embed`;
const mapFrame = `<div class="map-frame">
      <iframe src="${esc(mapEmbed)}" title="Map showing W. Robinson &amp; Son, ${esc(addressLine)}" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
      <a class="map-open" href="${esc(mapsUrl)}">Open in Google Maps</a>
    </div>`;
const mapBlock = `<section class="map-block" aria-label="Map">
  <div class="wrap">${mapFrame}</div>
</section>`;

// Customer reviews: wording is exactly as written on Cylex. Only the excerpts change.
const reviewItems = [
  { q: '…was immediately polite and professional.', who: 'Customer review on Cylex' },
  { q: 'He was patient in advising my disabled friend of the best height and features of the chair and sofa she was choosing.', who: 'Customer review on Cylex' },
  { q: 'He even visited her new retirement home, with a display sofa, to ensure it could fit through the doors and look right in her room.', who: 'Customer review on Cylex' },
  { q: 'The quality, price of the furniture and personal service are second to none.', who: 'Customer review on Cylex' }
];
const reviewCard = (r) => `<figure class="review">
  <div class="stars" role="img" aria-label="Rated 5 out of 5">★★★★★</div>
  <blockquote><p>${r.q}</p></blockquote>
  <figcaption>${esc(r.who)}</figcaption>
</figure>`;
const reviewsHome = `<section class="section reviews-section" aria-labelledby="rev-h">
  <div class="wrap">
    <h2 id="rev-h">What Our Customers Say</h2>
    <div class="review-grid">${reviewItems.slice(0, 3).map(reviewCard).join('')}</div>
    <p class="more-link"><a href="/about/#reviews">Read All Our Reviews</a></p>
  </div>
</section>`;
const reviewsFull = `<section class="section reviews-section" id="reviews" aria-labelledby="rev-f">
  <div class="wrap">
    <h2 id="rev-f">What Our Customers Say</h2>
    <div class="review-grid">${reviewItems.map(reviewCard).join('')}</div>
  </div>
</section>`;

const howItWorks = `<section class="section how" aria-labelledby="how-h">
  <div class="wrap">
    <h2 id="how-h">How It Works</h2>
    <ul class="how-list">
      <li>Ring us or come in</li>
      <li>Tell us what you need</li>
      <li>We help you choose the finish</li>
    </ul>
  </div>
</section>`;
const visitBlock = `<section class="section visit">
  <div class="wrap visit-grid">
    <div class="visit-details">
      <h2>Visit or Call Us</h2>
      <p class="big-phone">${phoneHtml}</p>
      <address>${esc(a.line1)}<br>${esc(a.area)}, ${esc(a.town)}<br>${esc(a.postcode)}</address>
      ${hoursTable}
      <p class="actions"><a class="btn" href="${esc(mapsUrl)}">Get Directions</a></p>
    </div>
    <div class="visit-map">${mapFrame}</div>
  </div>
</section>`;

const deliveryBlock = `<section class="section delivery" aria-labelledby="delivery-h">
  <div class="wrap delivery-grid">
    <div class="delivery-copy">
      <h2 id="delivery-h">Delivery</h2>
      <p class="delivery-lead">Call Us to Arrange a Delivery.</p>
      <p class="big-phone">${phoneHtml}</p>
      ${claim('deliveryArea') ? `<p class="delivery-area">${claim('deliveryArea')}</p>` : ''}
      <p class="actions"><a class="btn btn-quiet" href="/contact/">Contact Us</a></p>
    </div>
    <figure class="delivery-photo">
      <img src="/img/van-delivery.webp" srcset="/img/van-delivery-640.webp 640w, /img/van-delivery-960.webp 960w, /img/van-delivery.webp 1448w" sizes="(min-width: 800px) 50vw, 100vw" alt="The W. Robinson & Son delivery van, white with burgundy panels and gold lettering" width="1448" height="1086" loading="lazy">
    </figure>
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
  homeWork,
  footerServices,
  visitBlock,
  deliveryBlock,
  howItWorks,
  mapBlock,
  reviewsHome,
  reviewsFull,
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
  ['/services/', 'What We Do'],
  ['/our-work/', 'Our Work'],
  ['/about/', 'About Us'],
  ['/contact/', 'Contact Us']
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
  const hasAll = phones.length && base;
  const jsonld =
    path === '/' && production && hasAll
      ? `<script type="application/ld+json">${JSON.stringify({
          '@context': 'https://schema.org',
          '@type': ['LocalBusiness', 'FurnitureStore'],
          name: cfg.tradingName,
          url: base,
          telephone: phones.map(toTel),
          ...(cfg.email ? { email: cfg.email } : {}),
          image: base + '/img/van-hero.webp',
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
          ['property', 'og:image', base + '/img/van-hero.webp'], ['property', 'og:image:width', '1448'], ['property', 'og:image:height', '1086'],
          ['property', 'og:image:alt', 'The W. Robinson & Son van, upholsterers and furnishers in Preston'],
          ['name', 'twitter:card', 'summary'], ['name', 'twitter:title', meta.title], ['name', 'twitter:description', meta.description],
          ['name', 'twitter:image', base + '/img/van-hero.webp']
        ].map(([k, n, v]) => `<meta ${k}="${n}" content="${esc(v)}">`).join('\n')
      : '',
    jsonld,
    nav,
    headerCall: phoneHtml,
    headerPhone,
    draftBanner: production ? '' : '<div class="draft-banner" role="note">Draft preview. Items marked <span class="tbc">like this</span> are waiting for the owner to confirm. Not for publishing.</div>',
    bodyClass: meta.bodyClass || '',
    onContact: path === '/contact/' ? '1' : '',
    notContact: path === '/contact/' ? '' : '1'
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
