/* Aurora tabs sidebar on the browsing page. frame.js creates and closes the
   tabs; this only shows, hides and counts them. */
(function () {
  var side = document.getElementById('au-tabs');
  var fab = document.getElementById('au-tabs-fab');
  var scrim = document.getElementById('au-tabs-scrim');
  var hideBtn = document.getElementById('au-tabs-collapse');
  var list = document.getElementById('tab-list');
  var count = document.getElementById('au-tabs-count');
  var newTab = document.getElementById('new-tab');
  if (!side || !fab || !list) return;

  var KEY = 'au-tabs-hidden';
  var narrow = function () { return window.matchMedia('(max-width: 800px)').matches; };
  var remember = function (v) { try { localStorage.setItem(KEY, v); } catch (e) {} };

  try { if (localStorage.getItem(KEY) === '1') side.classList.add('au-collapsed'); } catch (e) {}

  var hide = function () {
    if (narrow()) side.classList.remove('au-open');
    else { side.classList.add('au-collapsed'); remember('1'); }
  };
  var show = function () {
    if (narrow()) side.classList.add('au-open');
    else { side.classList.remove('au-collapsed'); remember('0'); }
  };
  hideBtn.onclick = hide;
  fab.onclick = show;
  scrim.onclick = function () { side.classList.remove('au-open'); };

  // On a phone, pick a tab or open a new one and the sidebar gets out of the way.
  list.addEventListener('click', function (e) {
    if (narrow() && e.target.closest('.tab-chip-open')) side.classList.remove('au-open');
  });
  if (newTab) newTab.addEventListener('click', function () {
    if (narrow()) side.classList.remove('au-open');
  });

  var update = function () { if (count) count.textContent = String(list.children.length || 1); };
  new MutationObserver(update).observe(list, { childList: true });
  update();
})();
