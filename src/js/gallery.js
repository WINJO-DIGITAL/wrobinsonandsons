// Gallery lightbox. Without JavaScript each photo link simply opens the image.
(() => {
  const links = document.querySelectorAll('.gallery-link');
  if (!links.length || typeof HTMLDialogElement === 'undefined') return;
  const dlg = document.createElement('dialog');
  dlg.className = 'lightbox';
  dlg.setAttribute('aria-label', 'Photo viewer');
  dlg.innerHTML = '<div class="lightbox-inner"><img alt=""><p class="lightbox-cap"></p><button type="button" aria-label="Close photo">&times;</button></div>';
  document.body.appendChild(dlg);
  const img = dlg.querySelector('img');
  const cap = dlg.querySelector('.lightbox-cap');
  let opener = null;
  links.forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    opener = a;
    const thumb = a.querySelector('img');
    img.src = a.getAttribute('href');
    img.alt = thumb ? thumb.alt : '';
    cap.textContent = a.dataset.caption || '';
    dlg.showModal();
    dlg.querySelector('button').focus();
  }));
  dlg.querySelector('button').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.classList.contains('lightbox-inner')) dlg.close(); });
  dlg.addEventListener('close', () => { if (opener) opener.focus(); });
})();
