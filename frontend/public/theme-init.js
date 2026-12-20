// Applies the saved theme before first paint. Mirrors src/lib/theme.js.
(function () {
  var choice;
  try {
    choice = localStorage.getItem('theme');
  } catch {
    choice = null;
  }
  var dark =
    choice === 'dark' ||
    (choice !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
