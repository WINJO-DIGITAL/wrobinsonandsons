// Home hero: a slow slideshow of recent work. It moves on by itself, but:
// - pressing anywhere on it stops it (so people can look at a photo for as long as they like),
// - the Play/Pause button, and the dots, also control it,
// - it never starts moving for people who ask their device for reduced motion.
// Without JavaScript the first photo is simply shown.
(function () {
  var root = document.querySelector('[data-hero-carousel]');
  if (!root) return;

  var slides = Array.prototype.slice.call(root.querySelectorAll('.hc-slide'));
  var dots = Array.prototype.slice.call(root.querySelectorAll('.hc-dot'));
  var toggle = root.querySelector('.hc-toggle');
  var DELAY = 2500; // ms on each photo
  var index = 0;
  var timer = null;
  var playing = !window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (slides.length < 2) return;

  document.documentElement.classList.add('hc-ready');

  function show(i) {
    index = (i + slides.length) % slides.length;
    slides.forEach(function (s, n) {
      var on = n === index;
      s.classList.toggle('is-on', on);
      s.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    dots.forEach(function (d, n) {
      d.setAttribute('aria-current', n === index ? 'true' : 'false');
    });
  }

  function schedule() {
    clearTimeout(timer);
    if (playing) timer = setTimeout(function () { show(index + 1); schedule(); }, DELAY);
  }

  function setPlaying(on) {
    playing = on;
    if (toggle) {
      toggle.setAttribute('aria-pressed', on ? 'false' : 'true');
      toggle.textContent = on ? 'Pause' : 'Play';
      toggle.setAttribute('aria-label', on ? 'Pause the photos' : 'Play the photos');
    }
    schedule();
  }

  // Pressing on the photos stops the slideshow.
  root.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.hc-toggle, .hc-dot')) return;
    if (playing) setPlaying(false);
  });

  if (toggle) toggle.addEventListener('click', function () { setPlaying(!playing); });

  dots.forEach(function (d, n) {
    d.addEventListener('click', function () { show(n); schedule(); });
  });

  // Pause while the hero is off screen, so nothing moves unseen.
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) { clearTimeout(timer); }
      else { schedule(); }
    });
    io.observe(root);
  }

  show(0);
  if (toggle) setPlaying(playing);
  else schedule();
})();
