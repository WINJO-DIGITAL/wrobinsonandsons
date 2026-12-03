// Scroll progress: a thin bar along the bottom edge of the header that fills as the page is read.
(() => {
  const bar = document.querySelector('.progress');
  if (!bar) return;
  let queued = false;
  const update = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar.style.transform = `scaleX(${p})`;
    const h = document.querySelector('.site-header');
    if (h) h.classList.toggle('scrolled', window.scrollY > 40);
  };
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  update();
})();
