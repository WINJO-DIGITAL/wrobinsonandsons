// Gallery lightbox. Without JavaScript each photo link simply opens the image.
// In the viewer you can swipe left or right (touch), use the arrow buttons, or use the arrow keys.
(() => {
  const links = Array.prototype.slice.call(document.querySelectorAll('.gallery-link'));
  if (!links.length || typeof HTMLDialogElement === 'undefined') return;
  const dlg = document.createElement('dialog');
  dlg.className = 'lightbox';
  dlg.setAttribute('aria-label', 'Photo viewer');
  dlg.innerHTML = '<div class="lightbox-inner"><button type="button" class="lb-prev" aria-label="Previous photo">&lsaquo;</button><div class="lb-stage"><img alt=""></div><button type="button" class="lb-next" aria-label="Next photo">&rsaquo;</button><p class="lightbox-cap" aria-live="polite"></p><button type="button" class="lb-close" aria-label="Close photo">&times;</button></div>';
  document.body.appendChild(dlg);
  const img = dlg.querySelector('img');
  const stage = dlg.querySelector('.lb-stage');
  const cap = dlg.querySelector('.lightbox-cap');
  const prevBtn = dlg.querySelector('.lb-prev');
  const nextBtn = dlg.querySelector('.lb-next');
  const closeBtn = dlg.querySelector('.lb-close');
  let opener = null;
  let index = 0;
  let busy = false;

  function show(i, dir) {
    index = (i + links.length) % links.length;
    const a = links[index];
    const thumb = a.querySelector('img');
    const swap = () => {
      img.src = a.getAttribute('href');
      img.alt = thumb ? thumb.alt : '';
      cap.textContent = a.dataset.caption || '';
    };
    if (!dir) { swap(); return; }
    // Slide the current photo out, bring the next one in from the other side.
    busy = true;
    img.style.transition = 'transform .25s ease, opacity .25s ease';
    img.style.transform = 'translateX(' + (-dir * 110) + '%)';
    img.style.opacity = '0';
    setTimeout(() => {
      img.style.transition = 'none';
      swap();
      img.style.transform = 'translateX(' + (dir * 110) + '%)';
      void img.offsetWidth;
      img.style.transition = 'transform .25s ease, opacity .25s ease';
      img.style.transform = 'translateX(0)';
      img.style.opacity = '1';
      setTimeout(() => { busy = false; }, 260);
    }, 250);
  }

  links.forEach((a, i) => a.addEventListener('click', (e) => {
    e.preventDefault();
    opener = a;
    show(i, 0);
    dlg.showModal();
    closeBtn.focus();
  }));

  prevBtn.addEventListener('click', () => { if (!busy) show(index - 1, 1); });
  nextBtn.addEventListener('click', () => { if (!busy) show(index + 1, -1); });
  closeBtn.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.classList.contains('lightbox-inner')) dlg.close(); });
  dlg.addEventListener('close', () => { if (opener) opener.focus(); });
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); if (!busy) show(index - 1, 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); if (!busy) show(index + 1, -1); }
  });

  // Touch swipe: the photo follows the finger, then either moves on or springs back.
  let startX = 0, startY = 0, dx = 0, tracking = false;
  stage.addEventListener('touchstart', (e) => {
    if (busy || e.touches.length !== 1) return;
    startX = e.touches[0].clientX; startY = e.touches[0].clientY; dx = 0; tracking = true;
    img.style.transition = 'none';
  }, { passive: true });
  stage.addEventListener('touchmove', (e) => {
    if (!tracking) return;
    const t = e.touches[0];
    dx = t.clientX - startX;
    if (Math.abs(t.clientY - startY) > Math.abs(dx)) return;
    img.style.transform = 'translateX(' + dx + 'px)';
  }, { passive: true });
  stage.addEventListener('touchend', () => {
    if (!tracking) return;
    tracking = false;
    const w = stage.clientWidth || 300;
    if (Math.abs(dx) > Math.min(60, w * 0.2)) {
      const dir = dx > 0 ? 1 : -1;
      img.style.transition = 'transform .2s ease';
      img.style.transform = 'translateX(' + (dir * w) + 'px)';
      setTimeout(() => { show(index - dir, dir); }, 180);
    } else {
      img.style.transition = 'transform .2s ease';
      img.style.transform = 'translateX(0)';
    }
    dx = 0;
  });
})();
