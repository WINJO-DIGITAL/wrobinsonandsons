// Home page: the bottom call bar stays hidden while the hero buttons are on screen,
// and slides up once they scroll out of view. Other pages keep the bar visible.
(function () {
  var cta = document.querySelector('.hero-actions');
  if (!cta || !('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('bar-reveal');
  var io = new IntersectionObserver(function (entries) {
    document.documentElement.classList.toggle('bar-shown', !entries[0].isIntersecting);
  });
  io.observe(cta);
})();
