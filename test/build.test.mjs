import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const base = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));

function build(overrides = {}, args = []) {
  const dir = mkdtempSync(join(tmpdir(), 'wr-'));
  const cfg = { ...base, ...overrides };
  writeFileSync(join(dir, 'config.json'), JSON.stringify(cfg));
  execFileSync('node', [join(root, 'build.mjs'), '--config', join(dir, 'config.json'), '--out', join(dir, 'out'), ...args], { stdio: 'pipe' });
  return (p) => readFileSync(join(dir, 'out', p), 'utf8');
}
const ready = {
  contactForm: true, email: 'owner@example.com', responseTime: 'by the next working day', retention: '12 months',
  turnstileSiteKey: 'test-key', legalName: 'W. Robinson & Son', siteUrl: 'https://example.test',
  confirmed: Object.fromEntries(Object.keys(base.confirmed).map((k) => [k, true]))
};

test('phone-only build has no form and no thank-you page', () => {
  const out = build();
  assert.doesNotMatch(out('contact/index.html'), /<form/);
  assert.equal(existsSync(join(root, 'dist', 'thanks')), false);
});

test('form build has every field, a honeypot, consent and the form script', () => {
  const out = build({ contactForm: true, email: 'owner@example.com', responseTime: 'soon', retention: '12 months' });
  const html = out('contact/index.html');
  for (const f of ['name="name"', 'name="phone"', 'name="email"', 'name="need"', 'name="message"', 'name="website_url"', 'name="consent"', 'name="photos_input"']) assert.ok(html.includes(f), f);
  assert.match(html, /src="\/js\/form\.js"/);
  assert.match(out('thanks/index.html'), /We have your enquiry/);
  assert.match(out('privacy/index.html'), /Resend/);
});

test('every form option matches the handler needs list', () => {
  const html = build({ contactForm: true })('contact/index.html');
  for (const n of base.needs) assert.ok(html.includes(`<option>${n}</option>`), n);
});

test('footer headings are not duplicate H2s and the FAQ is linked', () => {
  const html = build()('index.html');
  assert.doesNotMatch(html, /<footer[\s\S]*<h2>/);
  assert.match(html, /href="\/faq\/"/);
});

test('re-upholstery is the first service on the home page and links to its page', () => {
  const html = build()('index.html');
  assert.ok(html.indexOf('href="/re-upholstery/"') < html.indexOf('href="/made-to-measure-suites/"'));
});

test('production build adds structured data: services, breadcrumbs, FAQ', () => {
  const out = build(ready, ['--production']);
  const ld = (p) => [...out(p).matchAll(/application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert.ok(ld('index.html')[0].hasOfferCatalog.itemListElement.length >= 8);
  assert.equal(ld('services/index.html')[0]['@type'], 'BreadcrumbList');
  assert.ok(ld('faq/index.html').some((o) => o['@type'] === 'FAQPage'));
  assert.match(out('sitemap.xml'), /\/faq\//);
  assert.doesNotMatch(out('sitemap.xml'), /thanks|privacy/);
});

test('FAQ makes no promises the site has not confirmed', () => {
  const text = build()('faq/index.html').replace(/<[^>]+>/g, ' ');
  for (const banned of [/guarantee/i, /home visit/i, /free (quote|estimate)/i, /weeks/i, /£/]) assert.doesNotMatch(text, banned);
});

test('reviews: strongest first, strip on services and contact, no source links until confirmed', () => {
  const out = build();
  assert.match(out('index.html'), /second to none[\s\S]*patient in advising/);
  assert.match(out('services/index.html'), /reviews-strip/);
  assert.match(out('contact/index.html'), /reviews-strip/);
  assert.doesNotMatch(out('about/index.html'), /Read our Google reviews/);
  const prod = build(ready, ['--production']);
  assert.doesNotMatch(prod('about/index.html'), /review-sources/);
});

test('reviews: confirmed source links appear and join the structured data', () => {
  const links = { google: 'https://example.test/google-reviews', cylex: 'https://example.test/cylex' };
  const out = build({ ...ready, reviewLinks: links }, ['--production']);
  assert.match(out('about/index.html'), /Read our Google reviews/);
  assert.match(out('index.html'), /Read our reviews on Cylex/);
  assert.ok(out('index.html').includes('"sameAs"') && out('index.html').includes(links.google));
});
