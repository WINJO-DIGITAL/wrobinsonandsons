// Home "Our Work": one large photo at a time. Swiping works without this script (plain scroll-snap);
// the arrows and dots are added here only when the script runs.
(function () {
  var root = document.querySelector('[data-carousel]');
  if (!root) return;
  var track = root.querySelector('.work-track');
  var nav = root.querySelector('.work-nav');
  var dotsBox = root.querySelector('.work-dots');
  var prev = root.querySelector('.work-prev');
  var next = root.querySelector('.work-next');
  var items = Array.prototype.slice.call(track.children);
  if (!track || !nav || items.length < 2) return;

  var dots = items.map(function (_, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'work-dot';
    b.setAttribute('aria-label', 'Show photo ' + (i + 1) + ' of ' + items.length);
    b.addEventListener('click', function () { go(i); });
    dotsBox.appendChild(b);
    return b;
  });

  function current() {
    var x = track.scrollLeft, best = 0, bestDist = Infinity;
    items.forEach(function (el, i) {
      var d = Math.abs(el.offsetLeft - track.offsetLeft - x);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    return best;
  }
  function go(i) {
    var el = items[Math.max(0, Math.min(items.length - 1, i))];
    track.scrollTo({ left: el.offsetLeft - track.offsetLeft, behavior: 'smooth' });
  }
  function mark() {
    var c = current();
    dots.forEach(function (d, i) { d.setAttribute('aria-current', i === c ? 'true' : 'false'); });
    prev.disabled = c === 0;
    next.disabled = c === items.length - 1;
  }
  prev.addEventListener('click', function () { go(current() - 1); });
  next.addEventListener('click', function () { go(current() + 1); });
  track.addEventListener('scroll', function () { window.requestAnimationFrame(mark); }, { passive: true });
  track.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(current() + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(current() - 1); }
  });
  nav.hidden = false;
  mark();
})();
