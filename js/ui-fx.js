/* ui-fx.js — small UI moments for the "Smalto e calcare" theme (css/ui-theme.css).
   RB.uiFx: eye(), strake(), spark(el), dust(el), stamp(el), reduced(), enabled. Loaded after ui.js.
   At load: one passive click listener and three small pictures (img/ui); every call is safe without a DOM. */
(function (root) {
  'use strict';
  var RB = root.RB = root.RB || {};
  var doc = root.document;
  var HAS_DOM = !!(doc && doc.createElement && doc.addEventListener && doc.body);
  var live = 0, MAX_LIVE = 24;

  function reduced() {
    try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function inRide() { return !!(RB.game && RB.game.screen === 'play'); }   // also true while a quiz or the pause lies over the ride

  // the eye of the luzzu, the painted Maltese fishing boat; decorative, so hidden from screen readers
  function eye(cls) {
    return '<svg class="' + (cls || 'fx-eye') + '" viewBox="0 0 60 32" aria-hidden="true">' +
      '<path d="M2 17C12 3 40 1 58 15 44 29 16 31 2 17Z" fill="#f6e6c1" stroke="#2b1709" stroke-width="2.4"/>' +
      '<circle cx="31" cy="15.6" r="9" fill="#1f5a96" stroke="#2b1709" stroke-width="1.6"/>' +
      '<circle cx="31" cy="15.6" r="4.2" fill="#2b1709"/><circle cx="34" cy="12.6" r="1.7" fill="#fff"/></svg>';
  }
  function strake(cls) {
    return '<svg class="' + (cls || 'fx-strake') + '" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M0 0h100v4.4H0z" fill="#1f5a96"/><path d="M0 4.4h100v1H0z" fill="#f6e6c1"/>' +
      '<path d="M0 5.4h100v2.4H0z" fill="#f2b430"/><path d="M0 7.8h100V10H0z" fill="#b9341f"/></svg>';
  }

  // a handful of brass sparks from the lower edge of a button; never in the ride
  function spark(el) {
    if (!fx.enabled || !HAS_DOM || !el || !el.getBoundingClientRect || reduced() || inRide()) return false;
    var r = el.getBoundingClientRect();
    if (!r.width) return false;
    for (var i = 0; i < 9 && live < MAX_LIVE; i++) one(r.left + r.width * (0.1 + 0.8 * Math.random()), r.bottom - 3);
    return true;
  }
  function one(x, y) {
    var p = doc.createElement('i');
    if (!p.animate) return;
    p.className = 'fx-spark' + (Math.random() < 0.4 ? ' b' : '');
    p.style.left = x + 'px'; p.style.top = y + 'px';
    var dx = (Math.random() - 0.5) * 90, up = -14 - Math.random() * 26;
    doc.body.appendChild(p); live++;
    var gone = false;
    function end() { if (gone) return; gone = true; live--; if (p.parentNode) p.parentNode.removeChild(p); }
    twos(p, 6, function (k) {
      return 'translate(' + (dx * k).toFixed(1) + 'px,' + (up * 4 * k * (1 - k) + 34 * k * k).toFixed(1) + 'px) rotate(' + Math.round((dx < 0 ? 180 : 0) + 50 * k) + 'deg) scale(' + (1 - 0.7 * k).toFixed(2) + ')';
    }, end);
  }

  // drawn on twos: n drawings, 12 a second, each one held (no tweening between them)
  function twos(p, n, pose, end) {
    var fr = [];
    for (var i = 0; i <= n; i++) fr.push({ transform: pose(i / n), easing: 'steps(1, end)' });
    var a = p.animate(fr, { duration: n * 1000 / 12 });
    a.onfinish = end; a.oncancel = end;
  }

  // flat angular dust to both sides of an element's lower edge; never in the ride
  function dust(el) {
    if (!fx.enabled || !HAS_DOM || !el || !el.getBoundingClientRect || reduced() || inRide()) return false;
    var r = el.getBoundingClientRect();
    if (!r.width) return false;
    [[0.06, -1], [0.3, -0.5], [0.7, 0.5], [0.94, 1]].forEach(function (q) { puff(r.left + r.width * q[0], r.bottom, q[1]); });
    return true;
  }
  function puff(x, y, dir) {
    var p = doc.createElement('i');
    if (!p.animate || live >= MAX_LIVE) return;
    p.className = 'fx-dust'; p.style.left = x + 'px'; p.style.top = y + 'px';
    doc.body.appendChild(p); live++;
    var gone = false;
    twos(p, 5, function (k) {
      return 'translate(' + Math.round(dir * 46 * k) + 'px,' + Math.round(-10 * k) + 'px) scale(' + ((dir < 0 ? -1 : 1) * (0.5 + 1.1 * k * (1.5 - k))).toFixed(2) + ',' + (k > 0.8 ? 0.35 : 0.6 + 0.5 * k).toFixed(2) + ')';
    }, function () { if (gone) return; gone = true; live--; if (p.parentNode) p.parentNode.removeChild(p); });
  }

  // the element lands like a rubber stamp (medal, "done" sign)
  function stamp(el) {
    if (!fx.enabled || !el || !el.classList || reduced() || inRide()) return false;
    el.classList.remove('fx-stamp'); void el.offsetWidth; el.classList.add('fx-stamp'); dust(el);
    return true;
  }

  var fx = { enabled: true, eye: eye, strake: strake, spark: spark, dust: dust, stamp: stamp, reduced: reduced, plates: [] };
  RB.uiFx = fx;

  if (HAS_DOM) {
    // fetch the painted plates early, so that no panel changes its look while it opens
    if (root.Image) fx.plates = ['iron', 'pietra', 'enamel'].map(function (n) { var im = new root.Image(); im.src = 'img/ui/' + n + '.webp'; return im; });
    doc.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('.btn-fire') : null;
      if (t && !t.disabled && !t.classList.contains('disabled')) spark(t);
    }, { capture: true, passive: true });
  }
})(typeof window !== 'undefined' ? window : globalThis);
