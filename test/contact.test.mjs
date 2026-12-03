import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import handler, { NEEDS } from '../api/contact.js';

const cfg = JSON.parse(readFileSync(new URL('../site.config.json', import.meta.url), 'utf8'));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64').toString('base64');

function call(body, { headers = {}, env = {}, json = true } = {}) {
  Object.assign(process.env, { TURNSTILE_SECRET_KEY: 's', RESEND_API_KEY: 'k', ENQUIRY_TO: 'owner@example.com', ENQUIRY_FROM: 'enquiries@example.com' }, env);
  let n = 0;
  const req = { method: 'POST', headers: { 'content-type': json ? 'application/json' : 'application/x-www-form-urlencoded', host: 'site.test', 'x-forwarded-for': headers.ip || `10.0.0.${++n + Math.floor(Math.random() * 200)}`, ...headers }, body };
  const out = { status: 0, headers: {}, body: '' };
  const res = { set statusCode(v) { out.status = v; }, get statusCode() { return out.status; }, setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; }, end: (b = '') => { out.body = b; } };
  return handler(req, res).then(() => ({ ...out, json: out.body.startsWith('{') ? JSON.parse(out.body) : null }));
}

const good = () => ({ name: 'Sam Smith', phone: '01772 000000', email: 'sam@example.com', need: NEEDS[0], message: 'Two dining chairs', consent: true, website_url: '', turnstileToken: 'tok', photos: [] });
let sent;
function mockFetch({ turnstile = true, resend = true } = {}) {
  sent = [];
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('turnstile')) return { ok: true, json: async () => ({ success: turnstile }) };
    sent.push(JSON.parse(opts.body));
    return { ok: resend, status: resend ? 200 : 500, json: async () => ({}) };
  };
}

test('needs list in the form handler matches site.config.json', () => assert.deepEqual(NEEDS, cfg.needs));

test('valid enquiry sends owner email and customer auto-reply', async () => {
  mockFetch();
  const r = await call(good());
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0].to, ['owner@example.com']);
  assert.equal(sent[0].reply_to, 'sam@example.com');
  assert.match(sent[0].subject, /New enquiry/);
  assert.deepEqual(sent[1].to, ['sam@example.com']);
  assert.match(sent[1].text, /We have received your message/);
});

test('phone-only enquiry sends owner email and no auto-reply', async () => {
  mockFetch();
  const r = await call({ ...good(), email: '' });
  assert.equal(r.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].reply_to, undefined);
});

test('neither phone nor email is refused', async () => {
  mockFetch();
  const r = await call({ ...good(), phone: '', email: '' });
  assert.equal(r.status, 400);
  assert.ok(r.json.errors.contact);
  assert.equal(sent.length, 0);
});

test('consent unticked is refused', async () => {
  mockFetch();
  const r = await call({ ...good(), consent: false });
  assert.equal(r.status, 400);
  assert.ok(r.json.errors.consent);
});

test('unknown "need" is refused', async () => {
  mockFetch();
  assert.equal((await call({ ...good(), need: 'Free sofa' })).status, 400);
});

test('honeypot: looks like success, sends nothing', async () => {
  mockFetch();
  const r = await call({ ...good(), website_url: 'http://spam.example' });
  assert.equal(r.status, 200);
  assert.equal(sent.length, 0);
});

test('failed Turnstile check sends nothing', async () => {
  mockFetch({ turnstile: false });
  const r = await call(good());
  assert.equal(r.status, 400);
  assert.ok(r.json.errors.turnstile);
  assert.equal(sent.length, 0);
});

test('missing Turnstile secret fails closed', async () => {
  mockFetch();
  delete process.env.TURNSTILE_SECRET_KEY;
  const r = await call(good(), { env: { TURNSTILE_SECRET_KEY: '' } });
  assert.equal(r.status, 503);
  assert.equal(sent.length, 0);
});

test('three photos attach; a fourth is refused', async () => {
  mockFetch();
  const p = { name: 'a.png', type: 'image/png', data: PNG };
  const ok = await call({ ...good(), photos: [p, p, p] });
  assert.equal(ok.status, 200);
  assert.equal(sent[0].attachments.length, 3);
  const four = await call({ ...good(), photos: [p, p, p, p] });
  assert.equal(four.status, 400);
  assert.ok(four.json.errors.photos);
});

test('a non-image file is refused even if called .jpg', async () => {
  mockFetch();
  const r = await call({ ...good(), photos: [{ name: 'x.jpg', type: 'image/jpeg', data: Buffer.from('<script>alert(1)</script>').toString('base64') }] });
  assert.equal(r.status, 400);
  assert.ok(r.json.errors.photos);
});

test('an oversize photo is refused', async () => {
  mockFetch();
  const big = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(1.3 * 1024 * 1024)]).toString('base64');
  const r = await call({ ...good(), photos: [{ name: 'big.jpg', type: 'image/jpeg', data: big }] });
  assert.equal(r.status, 400);
});

test('email failure returns 502 so the customer is told to phone', async () => {
  mockFetch({ resend: false });
  const r = await call(good());
  assert.equal(r.status, 502);
});

test('HTML and header injection in fields are neutralised', async () => {
  mockFetch();
  await call({ ...good(), name: 'Eve\r\nBcc: x@evil.test', message: '<img src=x onerror=alert(1)>' });
  assert.ok(!/[\r\n]/.test(sent[0].subject));
  assert.ok(!sent[0].html.includes('<img'));
});

test('sixth enquiry from one address in an hour is rate limited', async () => {
  mockFetch();
  const ip = '203.0.113.9';
  let last;
  for (let i = 0; i < 6; i++) last = await call(good(), { headers: { ip } });
  assert.equal(last.status, 429);
});

test('cross-origin POST is refused', async () => {
  mockFetch();
  const r = await call(good(), { headers: { origin: 'https://evil.test' } });
  assert.equal(r.status, 403);
});

test('GET is refused', async () => {
  const req = { method: 'GET', headers: {}, body: null };
  let status = 0;
  await handler(req, { setHeader() {}, end() {}, set statusCode(v) { status = v; } });
  assert.equal(status, 405);
});

test('no-JS form post redirects to the thank-you page', async () => {
  mockFetch();
  const r = await call({ ...good(), consent: 'yes' }, { json: false });
  assert.equal(r.status, 303);
  assert.equal(r.headers.location, '/thanks/');
});
