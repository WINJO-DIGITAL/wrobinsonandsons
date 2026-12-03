// Quote form handler (Vercel Node function).
// Order of checks: method, origin, body shape, honeypot, rate limit, validation, Turnstile, send.
import biz from './_business.js';

export const NEEDS = biz.needs;
const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 1.2 * 1024 * 1024;
const RATE_LIMIT = 5; // submissions per IP per hour (best effort: per function instance)
const hits = new Map();

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const oneLine = (s) => s.replace(/[\r\n]+/g, ' ');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function send(res, status, json, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(json));
}

function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < 3600_000)) hits.delete(k);
  return recent.length > RATE_LIMIT;
}

function photoKind(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 7 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 11 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

export function validate(body) {
  const errors = {};
  const v = {
    name: clean(body.name, 100),
    phone: clean(body.phone, 30),
    email: clean(body.email, 200),
    need: clean(body.need, 100),
    message: clean(body.message, 1500)
  };
  const consent = body.consent === true || body.consent === 'true' || body.consent === 'yes' || body.consent === 'on';
  if (!v.name) errors.name = 'Please tell us your name.';
  if (!v.phone && !v.email) errors.contact = 'Please give a phone number or an email address.';
  if (v.email && !EMAIL.test(v.email)) errors.email = 'That email address does not look right.';
  if (v.phone && v.phone.replace(/\D/g, '').length < 7) errors.phone = 'That phone number looks too short.';
  if (!NEEDS.includes(v.need)) errors.need = 'Please choose what you need doing.';
  if (!consent) errors.consent = 'Please tick the box so we can use your details to reply.';

  const photos = [];
  const raw = Array.isArray(body.photos) ? body.photos : [];
  if (raw.length > MAX_PHOTOS) errors.photos = 'You can add up to 3 photos.';
  else {
    for (const p of raw) {
      const buf = Buffer.from(String(p?.data ?? ''), 'base64');
      const kind = photoKind(buf);
      if (!kind) { errors.photos = 'Only JPG, PNG or WebP photos can be sent.'; break; }
      if (buf.length > MAX_PHOTO_BYTES) { errors.photos = 'One of the photos is too big.'; break; }
      photos.push({ filename: `photo-${photos.length + 1}.${kind}`, content: buf.toString('base64') });
    }
  }
  return { errors, values: v, photos };
}

async function turnstileOk(token, ip, secret) {
  if (!token) return false;
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) })
  });
  const j = await r.json().catch(() => ({}));
  return j.success === true;
}

async function resend(apiKey, payload) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!r.ok) throw new Error(`Resend responded ${r.status}`);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' });

  const wantsJson = String(req.headers['content-type'] || '').includes('json');
  const fail = (status, json) => {
    if (wantsJson) return send(res, status, json);
    res.statusCode = status;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const items = json.errors ? Object.values(json.errors).map((e) => `<li>${esc(e)}</li>`).join('') : `<li>${esc(json.error || 'Something went wrong.')}</li>`;
    res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Enquiry not sent</title><body style="font:18px system-ui;max-width:36em;margin:2em auto;padding:0 1em"><h1>Your enquiry was not sent</h1><ul>${items}</ul><p><a href="/contact/">Go back to the form</a></p>`);
  };

  // Same-origin only (when the browser tells us where the request came from).
  const origin = req.headers.origin;
  if (origin && req.headers.host && new URL(origin).host !== req.headers.host) return fail(403, { error: 'Not allowed.' });

  const body = req.body && typeof req.body === 'object' ? req.body : null;
  if (!body) return fail(400, { error: 'We could not read that form.' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';

  // Honeypot: pretend success, send nothing.
  if (clean(body.website_url, 200)) return wantsJson ? send(res, 200, { ok: true }) : (res.statusCode = 303, res.setHeader('Location', '/thanks/'), res.end());

  if (limited(ip)) return fail(429, { error: 'Too many enquiries. Please wait a while, or phone us.' });

  const { errors, values, photos } = validate(body);
  if (Object.keys(errors).length) return fail(400, { errors });

  const env = process.env;
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret && env.ALLOW_NO_TURNSTILE !== '1') {
    console.error('TURNSTILE_SECRET_KEY is not set; refusing to accept enquiries without a spam check.');
    return fail(503, { error: 'Sorry, the form is not working just now. Please phone us instead.' });
  }
  if (secret && !(await turnstileOk(clean(body.turnstileToken ?? body['cf-turnstile-response'], 4096), ip, secret).catch(() => false))) {
    return fail(400, { errors: { turnstile: 'The spam check did not pass. Please try again.' } });
  }

  const apiKey = env.RESEND_API_KEY;
  const to = env.ENQUIRY_TO;
  const from = env.ENQUIRY_FROM;
  if (!apiKey || !to || !from) {
    console.error('RESEND_API_KEY, ENQUIRY_TO and ENQUIRY_FROM must all be set.');
    return fail(503, { error: 'Sorry, the form is not working just now. Please phone us instead.' });
  }

  const sentAt = new Date().toLocaleString('en-GB', { timeZone: 'Europe/London' });
  const page = env.SITE_URL ? `${env.SITE_URL}/contact/` : '/contact/';
  const lines = [
    ['Name', values.name], ['Phone', values.phone || 'not given'], ['Email', values.email || 'not given'],
    ['Needs', values.need], ['Message', values.message || '(none)'], ['Photos', photos.length ? `${photos.length} attached` : 'none'],
    ['Sent', sentAt], ['Page', page]
  ];
  const text = lines.map(([k, v]) => `${k}: ${v}`).join('\n');
  const html = `<table cellpadding="6" style="font:16px system-ui;border-collapse:collapse">${lines.map(([k, v]) => `<tr><th align="left" valign="top">${esc(k)}</th><td>${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`;
  const owner = {
    from, to: to.split(',').map((s) => s.trim()).filter(Boolean),
    ...(env.ENQUIRY_BCC ? { bcc: env.ENQUIRY_BCC.split(',').map((s) => s.trim()).filter(Boolean) } : {}),
    ...(EMAIL.test(values.email) ? { reply_to: values.email } : {}),
    subject: oneLine(`New enquiry: ${values.need} – ${values.name}`),
    text, html,
    ...(photos.length ? { attachments: photos } : {})
  };

  try {
    await resend(apiKey, owner);
  } catch (e) {
    console.error('Owner email failed:', e.message);
    return fail(502, { error: 'Sorry, we could not send that. Please phone us instead.' });
  }

  // Customer confirmation: best effort, never fails the request.
  if (values.email) {
    const when = biz.responseTime ? ` and will come back to you ${biz.responseTime}` : ' and will come back to you soon';
    const phone = biz.phone ? ` please phone us on ${biz.phone}.` : ' please phone us.';
    const body = `Hello ${values.name},\n\nThank you for getting in touch about "${values.need}". We have received your message${when}.\n\nIf it is urgent,${phone} We are open ${biz.hoursText}.\n\n${biz.tradingName}\n${biz.addressLine}\n`;
    try {
      await resend(apiKey, { from, to: [values.email], subject: `We have your enquiry – ${biz.tradingName}`, text: body, html: `<p>${esc(body).replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>')}</p>` });
    } catch (e) {
      console.error('Auto-reply failed:', e.message);
    }
  }

  if (wantsJson) return send(res, 200, { ok: true });
  res.statusCode = 303;
  res.setHeader('Location', '/thanks/');
  res.end();
}
