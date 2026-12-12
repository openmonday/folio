/* Apply the saved or system theme before the stylesheet paints.
 *
 * A classic script on purpose: it must run while the head is still parsing.
 * Keep the storage key and colours in sync with js/theme.js and tokens.css. */
(function () {
  "use strict";
  var mode = "system";
  try {
    var saved = window.localStorage.getItem("unfold.theme") || window.localStorage.getItem("folio.theme");
    if (saved === "light" || saved === "dark" || saved === "system") mode = saved;
  } catch (_) { /* storage disabled */ }
  var dark = false;
  try { dark = window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (_) { /* old browser */ }
  var theme = mode === "system" ? (dark ? "dark" : "light") : mode;
  var root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.themeMode = mode;
  root.style.colorScheme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === "dark" ? "#1b1b1c" : "#faf9f5";
})();
