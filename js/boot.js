/* Runs before first paint: decides which motion features this visit gets. */
(function () {
  var d = document.documentElement;
  var rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  d.classList.add('js');
  if (rm) return;
  d.classList.add('motion');
  try {
    if (d.hasAttribute('data-home') && !sessionStorage.getItem('rk-pre')) d.classList.add('tr-in', 'arrive', 'ld-draft'); /* remove 'ld-draft' here to go back to the dark curtain loader */
    else if (sessionStorage.getItem('rk-tr')) d.classList.add('tr-in');
  } catch (e) {}
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) d.classList.add('has-cursor');
})();
