// Quote form: validation, photo resizing, submission. Works without JS for text-only enquiries.
(() => {
  const form = document.getElementById('quote-form');
  if (!form) return;

  const MAX_PHOTOS = 3;
  const MAX_ORIGINAL = 5 * 1024 * 1024;
  const MAX_SENT = 800 * 1024;
  const $ = (id) => document.getElementById(id);
  const summary = $('error-summary');
  const statusBox = $('form-status');
  const submitBtn = $('submit-btn');
  const photoField = $('photo-field');
  const photoInput = $('photos');
  const photoList = $('photo-list');
  /** @type {{name:string,type:string,data:string,preview:string}[]} */
  let photos = [];

  photoField.hidden = false; // photo upload needs JavaScript

  const msg = $('message');
  const count = $('message-count');
  msg.addEventListener('input', () => { count.textContent = msg.value.length; });

  function clearErrors() {
    summary.hidden = true;
    summary.textContent = '';
    form.querySelectorAll('.error').forEach((e) => { e.hidden = true; e.textContent = ''; });
    form.querySelectorAll('[aria-invalid]').forEach((e) => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); });
  }

  function showErrors(errors) {
    const entries = Object.entries(errors);
    for (const [field, text] of entries) {
      const p = $(field + '-error');
      const input = $(field) || (field === 'contact' ? $('phone') : null);
      if (p) { p.textContent = text; p.hidden = false; }
      if (input && p) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', p.id); }
    }
    summary.innerHTML = '<strong>Please fix the following:</strong><ul></ul>';
    const ul = summary.querySelector('ul');
    for (const [field, text] of entries) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      const target = field === 'contact' ? 'phone' : field === 'turnstile' ? 'quote-form' : field;
      a.href = '#' + target;
      a.textContent = text;
      a.addEventListener('click', (e) => { e.preventDefault(); const t = $(target); if (t) t.focus(); });
      li.append(a);
      ul.append(li);
    }
    summary.hidden = false;
    summary.focus();
  }

  function validate() {
    const errors = {};
    if (!$('name').value.trim()) errors.name = 'Please tell us your name.';
    const phone = $('phone').value.trim();
    const email = $('email').value.trim();
    if (!phone && !email) errors.contact = 'Please give a phone number or an email address.';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'That email address does not look right.';
    if (phone && phone.replace(/\D/g, '').length < 7) errors.phone = 'That phone number looks too short.';
    if (!$('need').value) errors.need = 'Please choose what you need doing.';
    if (!$('consent').checked) errors.consent = 'Please tick the box so we can use your details to reply.';
    return errors;
  }

  // ----- photos -----
  const fileToBitmap = async (file) => {
    if ('createImageBitmap' in window) {
      try { return await createImageBitmap(file); } catch { /* fall through */ }
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  };
  const blobToDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });

  async function shrink(file) {
    const bmp = await fileToBitmap(file);
    const w0 = bmp.width, h0 = bmp.height;
    let scale = Math.min(1, 1600 / Math.max(w0, h0));
    for (let attempt = 0; attempt < 5; attempt++) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w0 * scale);
      canvas.height = Math.round(h0 * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      for (const q of [0.82, 0.7, 0.55]) {
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
        if (blob && blob.size <= MAX_SENT) return blob;
      }
      scale *= 0.75;
    }
    throw new Error('too big');
  }

  function renderPhotos() {
    photoList.textContent = '';
    photos.forEach((p, i) => {
      const li = document.createElement('li');
      const img = document.createElement('img');
      img.src = p.preview;
      img.alt = '';
      const span = document.createElement('span');
      span.textContent = p.name;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Remove';
      btn.setAttribute('aria-label', 'Remove photo ' + p.name);
      btn.addEventListener('click', () => { photos.splice(i, 1); renderPhotos(); photoInput.focus(); });
      li.append(img, span, btn);
      photoList.append(li);
    });
  }

  function photoError(text) {
    const p = $('photos-error');
    p.textContent = text;
    p.hidden = !text;
  }

  photoInput.addEventListener('change', async () => {
    photoError('');
    const files = Array.from(photoInput.files || []);
    photoInput.value = '';
    for (const file of files) {
      if (photos.length >= MAX_PHOTOS) { photoError('You can add up to 3 photos. The others were left out.'); break; }
      if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
        photoError('Sorry, "' + file.name + '" is not a JPG, PNG, WebP or HEIC photo.');
        continue;
      }
      if (file.size > MAX_ORIGINAL) { photoError('Sorry, "' + file.name + '" is over 5 MB.'); continue; }
      try {
        const blob = await shrink(file);
        const data = (await blobToDataUrl(blob)).split(',')[1];
        photos.push({ name: file.name.replace(/\.[^.]+$/, '') + '.jpg', type: 'image/jpeg', data, preview: URL.createObjectURL(blob) });
      } catch {
        photoError('Sorry, this browser cannot read "' + file.name + '". Try a JPG or PNG, or email the photo to us.');
      }
    }
    renderPhotos();
  });

  // ----- submit -----
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const errors = validate();
    if (Object.keys(errors).length) { showErrors(errors); return; }

    const tokenField = form.querySelector('[name="cf-turnstile-response"]');
    const body = {
      name: $('name').value.trim(),
      phone: $('phone').value.trim(),
      email: $('email').value.trim(),
      need: $('need').value,
      message: $('message').value.trim(),
      consent: true,
      website_url: $('website_url').value,
      turnstileToken: tokenField ? tokenField.value : '',
      photos: photos.map(({ name, type, data }) => ({ name, type, data }))
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending…';
    try {
      const res = await fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
      let json = {};
      try { json = await res.json(); } catch { /* ignore */ }
      if (res.ok && json.ok) {
        form.hidden = true;
        statusBox.hidden = false;
        statusBox.textContent = 'Thank you. We have your enquiry and will be in touch.';
        statusBox.focus();
        statusBox.scrollIntoView({ block: 'center' });
        photos = [];
        return;
      }
      if (res.status === 400 && json.errors) { showErrors(json.errors); }
      else if (res.status === 429) { showErrors({ form: 'You have sent a few enquiries just now. Please wait a while, or phone us.' }); }
      else { showErrors({ form: json.error || 'Sorry, something went wrong. Please phone us instead.' }); }
      if (window.turnstile) { try { window.turnstile.reset(); } catch { /* ignore */ } }
    } catch {
      showErrors({ form: 'Sorry, we could not send that. Please check your connection and try again, or phone us.' });
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send enquiry';
    }
  });
})();
