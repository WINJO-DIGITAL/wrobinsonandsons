// Enquiry form: checks the fields, shrinks photos in the browser, sends JSON to /api/contact.
// Without JavaScript the form still posts normally (photos are not sent in that case).
(function () {
  var form = document.getElementById('enquiry');
  if (!form) return;
  var summary = form.querySelector('.form-errors');
  var status = form.querySelector('.form-status');
  var button = form.querySelector('button[type="submit"]');
  var fieldIds = ['name', 'phone', 'email', 'contact', 'need', 'photos', 'consent', 'turnstile'];
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var MAX_PHOTOS = 3;
  var MAX_BYTES = 1.1 * 1024 * 1024;

  function clearErrors() {
    summary.hidden = true;
    summary.textContent = '';
    fieldIds.forEach(function (k) {
      var el = document.getElementById('e-' + k);
      if (el) { el.hidden = true; el.textContent = ''; }
    });
    form.querySelectorAll('[aria-invalid]').forEach(function (i) { i.removeAttribute('aria-invalid'); });
  }
  function showErrors(errors) {
    var first = null;
    var list = [];
    Object.keys(errors).forEach(function (k) {
      var el = document.getElementById('e-' + k);
      list.push(errors[k]);
      if (!el) return;
      el.textContent = errors[k];
      el.hidden = false;
      var input = form.querySelector('[name="' + (k === 'contact' ? 'phone' : k === 'photos' ? 'photos_input' : k) + '"]');
      if (input) { input.setAttribute('aria-invalid', 'true'); if (!first) first = input; }
    });
    summary.textContent = 'Please fix this and try again: ' + list.join(' ');
    summary.hidden = false;
    if (first) first.focus(); else summary.focus();
  }
  function localCheck(v) {
    var e = {};
    if (!v.name) e.name = 'Please tell us your name.';
    if (!v.phone && !v.email) e.contact = 'Please give a phone number or an email address.';
    if (v.email && !EMAIL.test(v.email)) e.email = 'That email address does not look right.';
    if (v.phone && v.phone.replace(/\D/g, '').length < 7) e.phone = 'That phone number looks too short.';
    if (!v.need) e.need = 'Please choose what you need doing.';
    if (!v.consent) e.consent = 'Please tick the box so we can use your details to reply.';
    return e;
  }
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Please choose JPG or PNG photos. Photos in other formats (such as HEIC) cannot be sent.'));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var q = 0.82;
        (function attempt() {
          c.toBlob(function (blob) {
            if (blob && blob.size > MAX_BYTES && q > 0.4) { q -= 0.12; return attempt(); }
            if (!blob || blob.size > MAX_BYTES) return reject(new Error('One of the photos is too big.'));
            var r = new FileReader();
            r.onload = function () { resolve({ data: String(r.result).split(',')[1] }); };
            r.onerror = function () { reject(new Error('We could not read one of the photos.')); };
            r.readAsDataURL(blob);
          }, 'image/jpeg', q);
        })();
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('We could not read one of the photos. Please choose JPG or PNG.')); };
      img.src = url;
    });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    clearErrors();
    var fd = new FormData(form);
    var v = {
      name: String(fd.get('name') || '').trim(),
      phone: String(fd.get('phone') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      need: String(fd.get('need') || ''),
      message: String(fd.get('message') || '').trim(),
      consent: form.elements.consent.checked
    };
    var errors = localCheck(v);
    var files = Array.prototype.slice.call(form.elements.photos_input ? form.elements.photos_input.files : []);
    if (files.length > MAX_PHOTOS) errors.photos = 'You can add up to 3 photos.';
    if (Object.keys(errors).length) return showErrors(errors);

    button.disabled = true;
    status.textContent = 'Sending…';
    Promise.all(files.map(shrink))
      .then(function (photos) {
        return fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: v.name, phone: v.phone, email: v.email, need: v.need, message: v.message, consent: true,
            website_url: String(fd.get('website_url') || ''),
            turnstileToken: String(fd.get('cf-turnstile-response') || ''),
            photos: photos
          })
        });
      })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (res.ok && res.j.ok) { window.location.href = '/thanks/'; return; }
        button.disabled = false;
        status.textContent = '';
        if (window.turnstile) try { window.turnstile.reset(); } catch (e) {}
        if (res.j.errors) return showErrors(res.j.errors);
        showErrors({ form: res.j.error || 'Something went wrong. Please ring us instead.' });
      })
      .catch(function (err) {
        button.disabled = false;
        status.textContent = '';
        var msg = err && err.message ? err.message : 'Something went wrong. Please ring us instead.';
        if (/photo/i.test(msg)) showErrors({ photos: msg }); else showErrors({ form: msg });
      });
  });
})();
