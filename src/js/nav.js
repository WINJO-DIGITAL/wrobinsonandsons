// Mobile menu: a "Menu" button in the top right opens the page links full screen.
// On wide screens the links always show in the header. Without JavaScript the links stay visible.
(() => {
  const btn = document.querySelector('.menu-toggle');
  const panel = document.getElementById('site-nav');
  if (!btn || !panel) return;

  const mobile = window.matchMedia('(max-width: 799px)');
  document.documentElement.classList.add('js');

  const isOpen = () => btn.getAttribute('aria-expanded') === 'true';
  const setOpen = (open, { returnFocus = false } = {}) => {
    btn.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    panel.classList.toggle('open', open);
    if (!open && returnFocus) btn.focus();
  };
  const sync = () => {
    if (mobile.matches) setOpen(false);
    else { panel.hidden = false; panel.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
  };
  sync();
  mobile.addEventListener('change', sync);

  btn.addEventListener('click', () => setOpen(!isOpen()));
  const close = document.querySelector('.menu-close');
  if (close) close.addEventListener('click', () => setOpen(false, { returnFocus: true }));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) setOpen(false, { returnFocus: true });
  });

  document.addEventListener('click', (e) => {
    if (isOpen() && !panel.contains(e.target) && !btn.contains(e.target)) setOpen(false);
  });

  // Close when keyboard focus leaves the menu.
  panel.addEventListener('focusout', (e) => {
    if (isOpen() && !panel.contains(e.relatedTarget) && e.relatedTarget !== btn) setOpen(false);
  });
})();
