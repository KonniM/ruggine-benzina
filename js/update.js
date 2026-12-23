/* update.js: RB.update, the button "Aktualisieren" that appears as soon as a newer version of the game is online.
   Every js and css file is asked for as file.js?v=N, so the page itself says which version it is: the same page is fetched again (past every cache) and its
   list is compared with the one that is running. Looked up at the start, on the title and the map (at most once a minute), when the player comes back to the
   tab, and every five minutes. The button stands only on the title and the map, never over a ride, and nothing ever reloads by itself.
   Off on the Claude page (RB_PACK): that page gets its new versions by itself. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var AGAIN = 60e3, EVERY = 300e3, WHERE = { title: 1, map: 1 };
  var last = 0, busy = false, found = false, going = false, el = null;

  function now() { return Date.now(); }
  function lang() { var s = RB.save && RB.save.settings; return s && s.learn || 'it'; }
  function T(o) { return o[lang()] || o.it; }
  var GO = { it: 'Aggiorna', de: 'Aktualisieren', es: 'Actualizar' };
  var NEW = 'Neue Version ist da';      // the small line is German, as on every button
  var WAIT = { it: 'Un momento …', de: 'Einen Moment …', es: 'Un momento …' };

  // "…js/core.js?v=24…" → { 'js/core.js': 24, … }
  function list(text) {
    var o = {}, n = 0, m, re = /((?:js|css)\/[\w-]+\.(?:js|css))\?v=(\d+)/g;
    while ((m = re.exec(text))) { o[m[1]] = +m[2]; n++; }
    return n ? o : null;
  }
  function mine() {
    var t = [], e = document.querySelectorAll('script[src], link[href]'), i;
    for (i = 0; i < e.length; i++) t.push(e[i].getAttribute('src') || e[i].getAttribute('href') || '');
    return list(t.join('\n'));
  }
  // is b newer than a? An older copy from some cache on the way is not, a login page (no list at all) is not either.
  function newer(a, b) {
    var k, up = false; if (!a || !b || !b['js/core.js']) return false;
    for (k in b) { if (!(k in a) || b[k] > a[k]) up = true; else if (b[k] < a[k]) return false; }
    return up;
  }
  function usable() { return api.enabled && !root.RB_PACK && typeof document !== 'undefined' && typeof root.fetch === 'function' && !!root.location && /^http/.test(root.location.protocol || ''); }
  function page() { return root.location.href.split(/[?#]/)[0]; }
  function get(url, cache) { return root.fetch(url, { cache: cache, credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : ''; }); }

  function check(force) {
    if (found || busy || !usable() || document.hidden || (!force && now() - last < AGAIN)) return;
    busy = true; last = now();
    get(page() + '?u=' + last, 'no-store').then(function (t) { busy = false; if (newer(mine(), list(t))) { found = true; paint(); } }, function () { busy = false; });      // offline or logged out: next time
  }

  function paint() {
    var on = found && RB.game && WHERE[RB.game.screen], ui = document.getElementById('ui');
    if (!el && (!on || !ui)) return;
    if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'btn btn-green upd'; el.addEventListener('click', go); }
    if (ui && el.parentNode !== ui) ui.appendChild(el);
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span><b></b><small></small></span>';
    el.querySelector('b').textContent = T(going ? WAIT : GO); el.querySelector('small').textContent = NEW;
    el.disabled = going; el.classList.toggle('on', !!on);
  }

  function go() {
    if (going) return; going = true; paint();
    try { RB.store.save(); } catch (e) { /* the save of the last ten seconds is there */ }
    var done = false;
    function load(fresh) { if (done) return; done = true; if (fresh) root.location.reload(); else root.location.replace(page() + (RB.openAll ? '?alles&neu=' : '?neu=') + now()); }      // a new address gets past a cache that still has the old page
    root.setTimeout(function () { load(false); }, 6000);
    get(root.location.href.split('#')[0], 'reload').then(function (t) { load(newer(mine(), list(t))); }, function () { load(false); });      // puts the new page into the browser's own cache
  }

  function start() {
    if (!usable()) return;
    if (RB.bus && RB.bus.on) RB.bus.on('screen', function () { if (found) paint(); else if (RB.game && WHERE[RB.game.screen]) check(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
    root.setInterval(function () { check(); }, EVERY);
    root.setTimeout(function () { check(true); }, 1500);
  }

  var api = RB.update = { enabled: true, start: start, check: check, go: go, ready: function () { return found; }, _list: list, _newer: newer };
})();
