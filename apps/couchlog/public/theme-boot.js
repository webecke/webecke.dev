// Puts the theme on the page before it first paints, so it never flashes another one.
// A plain script, not inline: the page's CSP allows scripts from this site only.
// Keep the key, names, bar colors and default in step with src/lib/theme.ts.
(function () {
  // Classic is plain styles.css: no data-theme, and the bar color in index.html.
  var bars = { 'classic': null, 'slick': '#0f0f14', 'movie-night': '#6d1120', 'cozy': '#a84e36', 'retro-tv': '#1d3fcf' };
  var DEFAULT = 'retro-tv';
  var t = DEFAULT;
  try {
    // Nothing saved, or a theme that's gone (Fantasy and Anime were removed): the default.
    var saved = localStorage.getItem('couchlog-theme');
    if (saved && Object.prototype.hasOwnProperty.call(bars, saved)) t = saved;
  } catch (e) {
    // Storage blocked: the default it is.
  }
  if (t === 'classic') return;
  document.documentElement.setAttribute('data-theme', t);
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', bars[t]);
})();
