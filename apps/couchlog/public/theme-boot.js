// Puts the saved theme on the page before it first paints, so it never flashes Classic.
// A plain script, not inline: the page's CSP allows scripts from this site only.
// Keep the key, names and bar colors in step with src/lib/theme.ts.
(function () {
  try {
    // A theme that's gone (Fantasy and Anime were removed) leaves the page on Classic.
    var bars = { 'slick': '#0f0f14', 'movie-night': '#6d1120', 'cozy': '#a84e36', 'retro-tv': '#1d3fcf' };
    var t = localStorage.getItem('couchlog-theme');
    if (!t || !bars[t]) return;
    document.documentElement.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', bars[t]);
  } catch (e) {
    // Storage blocked: Classic it is.
  }
})();
