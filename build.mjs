// Static site builder. No dependencies.
//   node build.mjs               draft build: shows amber "to confirm" markers, noindex, banner
//   node build.mjs --production  launch build: refuses to build until the owner has signed off
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');
const argOf = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const dist = argOf('--out') || join(root, 'dist');
// Production = an explicit --production flag, or a Vercel production deployment. Previews stay in draft.
const production = process.argv.includes('--production') || process.env.VERCEL_ENV === 'production';
const cfg = JSON.parse(readFileSync(argOf('--config') || join(root, 'site.config.json'), 'utf8'));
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

// Frequently asked questions: answers use only what the site already states. Nothing here promises prices, timescales, guarantees or home visits.
const faqs = [
  { q: 'How Much Does Re-Upholstery Cost?', a: 'Every job is different, so we quote for each one. We look at the frame, springs and cushions, then agree the work and the price in writing before any work starts. Ring us or call in and tell us what you have.' },
  { q: 'Is It Worth Re-Upholstering a Sofa or Chair?', a: 'Often, when the frame is sound. Re-covering keeps a well-made piece and renews the covering, padding and springs. We check the frame first and tell you if it is not worth the work.' },
  { q: 'What Can You Re-Cover?', a: 'Sofas, three-piece suites, armchairs, fireside chairs, dining chairs, stools, headboards and antique chairs.' },
  { q: 'Can I See Fabrics and Leathers Before I Decide?', a: 'Yes. Come into our showroom on Plungington Road to see samples in person, or read our Fabric and Leather Guide first to narrow down the choice.' },
  { q: 'Can You Repair a Torn or Worn Leather Sofa?', a: 'Tears, scuffs, cracks and worn areas on leather can be repaired and colour-matched. If the cushion or frame has failed, re-upholstery may suit it better, and we will tell you when we assess it.' },
  { q: 'My Cushions Have Lost Their Shape. Can You Replace the Foam?', a: 'Yes. We supply new foam cushion interiors, and we can re-spring seats that have sagged.' },
  { q: 'Do You Deliver?', a: 'Yes. Call us to arrange a delivery.' },
  { q: 'Where Are You and When Are You Open?', a: `We are at ${addressLine}. We are open ${hoursText}.` }
];
const faqHtml = faqs.map((f) => `<div class="faq-item"><h2>${esc(f.q)}</h2><p>${esc(f.a)}</p></div>`).join('\n');
const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };

const services = [
  { id: 're-upholstery', title: 'Re-Upholstery', text: 'Re-covering and rebuilding sofas and chairs so they look and feel like new, with the frame kept where it is sound.', photo: 'red-velvet-armchair', alt: 'Armchair in red velvet with a red and cream floral back and seat', page: '/re-upholstery/' },
  { id: 'suites', title: 'Made-to-Measure Suites', text: 'New sofas and chairs made to fit your room and your taste.', photo: 'grey-floral-armchair', alt: 'Grey armchair with a floral back and seat and a diamond-pattern cushion', page: '/made-to-measure-suites/' },
  { id: 'repairs', title: 'Repairs and Re-Springing', text: 'Sagging seats, broken springs and worn frames put right, so a good piece of furniture lasts longer.', photo: 'chair-stripped-to-frame', alt: 'Wooden-framed armchair stripped back to the frame, with upholstery tools on the floor' },
  { id: 'foam', title: 'New Foam Cushion Interiors', text: 'Replacement foam for cushions that have lost their shape.', photo: 'leather-three-seater', alt: 'Brown leather three-seater sofa' },
  { id: 'leather-repairs', title: 'Leather Repairs', text: 'Tears, scuffs and worn areas on leather sofas and chairs, repaired and colour-matched.', photo: 'leather-armchair', alt: 'Brown leather armchair', page: '/leather-repairs/' },
  { id: 'antiques', title: 'Antique Restoration', text: 'Careful re-covering and repair of older and antique chairs and furniture.', photo: 'antique-chair-striped-seat', alt: 'Dark wooden antique chair with a carved back and a striped green, red and gold seat' },
  { id: 'chairs', title: 'Chairs, Stools and Headboards', text: 'Single chairs, fireside chairs, dining chairs, stools and headboards, re-covered to look like new.', photo: 're-upholstery', alt: 'Close-up of a chair seat re-covered in striped green, red and gold fabric with brass studs', page: '/re-upholstery/' },
  { id: 'furniture', title: 'Furniture, Beds and Fitted Carpets', text: 'Furniture including Bridgecraft, Sealy beds and fitted carpets, from our showroom on Plungington Road.', photo: 'showroom', alt: 'A display of fabric sofas and chairs with table lamps' }
];
// Simple line icons for the home "What We Do" list (decorative, so aria-hidden). Stroke colour comes from CSS.
const svcIcon = {
  suites: '<path d="M3 17 17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  're-upholstery': '<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2z"/><path d="M4 18v2M20 18v2"/>',
  repairs: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  foam: '<rect x="3" y="7" width="18" height="10" rx="4"/><path d="M8 12h8"/>',
  'leather-repairs': '<path d="M3 21 15 9"/><path d="M15 9l3-3 2 2-3 3"/><path d="M12 12c2 2 4 4 6 6"/>',
  antiques: '<path d="M6 2h12M6 22h12"/><path d="M7 2c0 5 10 5 10 10S7 17 7 22"/><path d="M17 2c0 5-10 5-10 10s10 5 10 10"/>',
  chairs: '<path d="M6 11V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6"/><path d="M4 11h16v3H4z"/><path d="M6 14v7M18 14v7"/>',
  furniture: '<path d="M3 18V6M3 14h18v4M21 14v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11" r="2"/>'
};
// Home "What We Do" is grouped by the kind of job, so people can find their piece quickly.
const svcGroups = [
  { title: 'Upholstery', ids: ['re-upholstery', 'suites', 'chairs'] },
  { title: 'Repair and Restoration', ids: ['repairs', 'leather-repairs', 'antiques', 'foam'] },
  { title: 'Furniture and Carpets', ids: ['furniture'] }
];
const svcItem = (s) => `<li><a href="${s.page || `/services/#${s.id}`}"><svg class="svc-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${svcIcon[s.id] || ''}</svg><span>${esc(s.title)}</span><span class="svc-arr" aria-hidden="true">›</span></a></li>`;
const servicesHome = `<div class="svc-groups">${svcGroups
  .map((g) => `<section class="svc-group"><h3>${esc(g.title)}</h3><ul class="svc-list">${g.ids
    .map((id) => services.find((s) => s.id === id))
    .filter(Boolean)
    .map(svcItem)
    .join('')}</ul></section>`)
  .join('')}</div>`;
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

// ---------- enquiry form (only when contactForm is not false) ----------
const hasForm = !phoneOnly;
const formBlock = hasForm
  ? `<form class="enquiry" id="enquiry" method="post" action="/api/contact" novalidate>
  <h2>Send Us an Enquiry</h2>
  <p>Tell us what you have. ${cfg.responseTime ? `We reply ${esc(cfg.responseTime)}.` : tbc('Response time to confirm')} Or ring us: ${phoneHtml}.</p>
  <div class="form-errors" role="alert" tabindex="-1" hidden></div>
  <div class="field"><label for="f-name">Your name</label><input id="f-name" name="name" type="text" autocomplete="name" required maxlength="100"><p class="field-error" id="e-name" hidden></p></div>
  <div class="field"><label for="f-phone">Phone number</label><input id="f-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="30" aria-describedby="e-phone"><p class="field-error" id="e-phone" hidden></p></div>
  <div class="field"><label for="f-email">Email address</label><input id="f-email" name="email" type="email" autocomplete="email" maxlength="200" aria-describedby="e-email"><p class="field-hint">Give a phone number or an email address, so we can reply.</p><p class="field-error" id="e-email" hidden></p><p class="field-error" id="e-contact" hidden></p></div>
  <div class="field"><label for="f-need">What do you need doing?</label><select id="f-need" name="need" required><option value="">Choose one</option>${needsOptions}</select><p class="field-error" id="e-need" hidden></p></div>
  <div class="field"><label for="f-message">Tell us more <span class="optional">(optional)</span></label><textarea id="f-message" name="message" rows="5" maxlength="1500"></textarea></div>
  <div class="field js-only"><label for="f-photos">Photos <span class="optional">(optional, up to 3)</span></label><input id="f-photos" name="photos_input" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple><p class="field-hint">Photos help us tell you what the job involves.</p><p class="field-error" id="e-photos" hidden></p></div>
  <div class="hp" aria-hidden="true"><label for="f-web">Leave this empty</label><input id="f-web" name="website_url" type="text" tabindex="-1" autocomplete="off"></div>
  <div class="field consent"><input id="f-consent" name="consent" type="checkbox" value="yes" required><label for="f-consent">I agree to ${esc(cfg.tradingName)} using the details I have entered to reply to my enquiry. My details will be kept for ${retention} and I can ask for them to be deleted at any time. See our <a href="/privacy/">privacy notice</a>.</label><p class="field-error" id="e-consent" hidden></p></div>
  ${turnstile}<p class="field-error" id="e-turnstile" hidden></p>
  <p class="actions"><button class="btn btn-large" type="submit">Send Enquiry</button></p>
  <p class="form-status" role="status" aria-live="polite"></p>
</form>`
  : '';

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

const footerServices = `<ul class="footer-links">${services.map((s) => `<li><a href="${s.page || `/services/#${s.id}`}">${esc(s.title)}</a></li>`).join('')}</ul>`;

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
  { q: 'The quality, price of the furniture and personal service are second to none.', who: 'Customer review on Cylex' },
  { q: 'He was patient in advising my disabled friend of the best height and features of the chair and sofa she was choosing.', who: 'Customer review on Cylex' },
  { q: 'He even visited her new retirement home, with a display sofa, to ensure it could fit through the doors and look right in her room.', who: 'Customer review on Cylex' },
  { q: '…was immediately polite and professional.', who: 'Customer review on Cylex' }
];
const reviewCard = (r) => `<figure class="review">
  <div class="stars" role="img" aria-label="Rated 5 out of 5">★★★★★</div>
  <blockquote><p>${r.q}</p></blockquote>
  <figcaption>${esc(r.who)}</figcaption>
</figure>`;
// Links to where the reviews live. Only real, owner-confirmed URLs are shown; previews flag the gap.
const reviewLinks = cfg.reviewLinks || {};
const sameAsAll = [...new Set([...(cfg.sameAs || []), reviewLinks.google, reviewLinks.cylex].filter(Boolean))];
const reviewSources = [
  reviewLinks.google ? `<a href="${esc(reviewLinks.google)}" rel="noopener">Read our Google reviews</a>` : '',
  reviewLinks.cylex ? `<a href="${esc(reviewLinks.cylex)}" rel="noopener">Read our reviews on Cylex</a>` : ''
].filter(Boolean);
const reviewSourceLinks = reviewSources.length
  ? `<p class="more-link review-sources">${reviewSources.join(' <span aria-hidden="true">·</span> ')}</p>`
  : production ? '' : `<p>${tbc('Links to our Google and Cylex reviews')}</p>`;
const reviewsStrip = `<section class="section reviews-section reviews-strip" aria-label="What customers say">
  <div class="wrap">
    <div class="review-grid review-grid-2">${[reviewItems[0], reviewItems[1]].map(reviewCard).join('')}</div>
    <p class="more-link"><a href="/about/#reviews">Read more of what customers say</a></p>
  </div>
</section>`;
const reviewsHome = `<section class="section reviews-section reviews-home" aria-labelledby="rev-h">
  <div class="wrap">
    <h2 id="rev-h">What Our Customers Say</h2>
    <div class="review-grid">${reviewItems.slice(0, 3).map(reviewCard).join('')}</div>
    <p class="more-link"><a href="/about/#reviews">Read All Our Reviews</a></p>
    ${reviewSourceLinks}
  </div>
</section>`;
const reviewsFull = `<section class="section reviews-section" id="reviews" aria-labelledby="rev-f">
  <div class="wrap">
    <h2 id="rev-f">What Our Customers Say</h2>
    <div class="review-grid">${reviewItems.map(reviewCard).join('')}</div>
    ${reviewSourceLinks}
  </div>
</section>`;

const howSteps = [
  { t: 'Ring Us or Come In', d: `Call ${cfg.phone}, or call in during opening hours.` },
  { t: 'Tell Us What You Need', d: 'Describe the piece, or bring a photo.' },
  { t: 'We Help You Choose the Finish', d: 'Look at fabrics and leathers in our showroom.' }
];
const howItWorks = `<section class="section how" aria-labelledby="how-h">
  <div class="wrap">
    <h2 id="how-h">How It Works</h2>
    <ol class="how-timeline">${howSteps.map((x, i) => `
      <li><span class="how-n" aria-hidden="true">${i + 1}</span><div><p class="how-t">${esc(x.t)}</p><p class="how-d">${esc(x.d)}</p></div></li>`).join('')}
    </ol>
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
  reviewsStrip,
  phoneTel,
  phoneText,
  servicesFull,
  faqHtml,
  formBlock,
  hasForm: hasForm ? '1' : '',
  phoneOnlyFlag: hasForm ? '' : '1',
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
  if (meta.requires === 'form' && !hasForm) continue;
  const path = meta.path;
  const nav = navItems
    .map(([href, label]) => `<li><a href="${href}"${href === path ? ' aria-current="page"' : ''}>${label}</a></li>`)
    .join('');
  const indexable = meta.index !== 'no' && production;
  const hasAll = phones.length && base;
  const ld = [];
  if (production && hasAll) {
    if (path === '/') {
      ld.push({
        '@context': 'https://schema.org',
        '@type': ['LocalBusiness', 'FurnitureStore'],
        name: cfg.tradingName,
        url: base,
        telephone: phones.map(toTel),
        ...(cfg.email ? { email: cfg.email } : {}),
        image: base + '/img/van-hero.webp',
        address: { '@type': 'PostalAddress', streetAddress: a.line1, addressLocality: a.town, addressRegion: 'Lancashire', postalCode: a.postcode, addressCountry: 'GB' },
        openingHoursSpecification: cfg.hours.filter((h) => !h.closed).map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: h.open, closes: h.close })),
        ...(cfg.claims.established.confirmed && cfg.claims.established.value ? { foundingDate: String(cfg.claims.established.value) } : {}),
        ...(sameAsAll.length ? { sameAs: sameAsAll } : {}),
        hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Upholstery and furnishing services', itemListElement: services.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.title, description: s.text } })) }
      });
    } else if (path !== '/404.html' && meta.index !== 'no') {
      ld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: base + '/' }, { '@type': 'ListItem', position: 2, name: meta.title.split(' | ')[0], item: base + path }] });
    }
    if (path === '/faq/') ld.push(faqLd);
  }
  const jsonld = ld.map((o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n');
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
    pageScripts: hasForm && path === '/contact/' ? `<script src="/js/form.js" defer></script>\n${turnstileScript}` : '',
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
if (!argOf('--out')) writeFileSync(
  join(root, 'api', '_business.js'),
  `// Generated by build.mjs from site.config.json. Do not edit by hand.\nexport default ${JSON.stringify(
    { tradingName: cfg.tradingName, phone: cfg.phone, responseTime: cfg.responseTime, hoursText, addressLine, needs: cfg.needs },
    null,
    2
  )};\n`
);

console.log(`Built ${production ? 'PRODUCTION' : 'draft'} site to dist/`);
