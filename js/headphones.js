/* First thing on screen: black, thin white headphones, one short line. Goes by itself, a tap or key is faster. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var T = {
    it: 'Usa le cuffie per un’esperienza migliore',
    de: 'Mit Kopfhörern ist das Erlebnis am besten',
    es: 'Usa auriculares para una mejor experiencia'
  };
  var HELP = { it: 'de', de: 'it', es: 'de' };
  var HOLD = 3400, FADE = 700, el = null, timer = 0;

  function lang() { try { var l = RB.italian.learn(); return T[l] ? l : 'it'; } catch (e) { return 'it'; } }
  function onKey(e) {
    if (!el) return;
    try { RB.audio.unlock(); } catch (x) { }
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) hide();
  }
  function hide() {
    if (!el) return;
    var x = el; el = null; clearTimeout(timer);
    x.style.opacity = '0'; x.style.pointerEvents = 'none';
    setTimeout(function () { if (x.parentNode) x.parentNode.removeChild(x); }, FADE);
  }
  function show() {
    if (el || typeof document === 'undefined' || !document.body) return false;
    var l = lang(), h = HELP[l];
    el = document.createElement('div');
    el.id = 'headphones'; el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;inset:0;z-index:200;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box;cursor:pointer;transition:opacity ' + FADE + 'ms ease';
    el.innerHTML = '<style>@keyframes hpIn{from{opacity:0}to{opacity:1}}#headphones>*{animation:hpIn .9s ease both}</style>' +
      '<svg width="112" height="98" viewBox="0 0 112 98" fill="none" stroke="#fff" stroke-width="1.6" aria-hidden="true">' +
      '<path stroke-width="2.4" d="M18 44V40a38 38 0 0 1 76 0v4"/>' +
      '<rect x="3" y="44" width="32" height="50" rx="13"/><path d="M29 47v44"/>' +
      '<rect x="77" y="44" width="32" height="50" rx="13"/><path d="M83 47v44"/></svg>' +
      '<div lang="' + l + '" style="margin-top:24px;font:300 17px/1.4 system-ui,-apple-system,\'Segoe UI\',sans-serif;letter-spacing:.01em">' + T[l] + '</div>' +
      '<div lang="' + h + '" style="margin-top:6px;font:300 13px/1.4 system-ui,-apple-system,\'Segoe UI\',sans-serif;color:#9a9a9a">' + T[h] + '</div>';
    el.addEventListener('click', function (e) { e.stopPropagation(); hide(); });
    document.body.appendChild(el);
    timer = setTimeout(hide, HOLD);
    return true;
  }
  // registered first of all scripts, so the menu behind never sees the key
  if (typeof document !== 'undefined' && root.addEventListener) root.addEventListener('keydown', onKey, true);
  // called before RB.boot(): shows with the first screen, when the save (and so the language) is loaded
  function atStart() { var done = false; RB.bus.on('screen', function () { if (!done) { done = true; show(); } }); }
  RB.headphones = { atStart: atStart, show: show, hide: hide, get on() { return !!el; }, TEXT: T };
})();
