/* loading.js: RB.loading, the short loading picture before every stage.
   Everything a ride needs is fetched, unpacked and painted while this picture is up: the pictures of the road, the enemies and the boss, the fonts, the first
   frame and everything big beside the road. The ride stands still until then (RB.loading.holding() in the main loop of core.js), so nothing is loaded while riding.
     ride(def, kind, start)  picture up → pictures → start() builds the ride → painted ahead → picture away. false = no picture possible, the caller starts by itself.
     film(def, play)         the same picture until the first shot of the film is there. false = the caller plays by itself.
   It never blocks: slow or missing files only cost the time limits below. No DOM → always false. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var MAX_PIC = 12, MAX_PAINT = 8, MIN = 0.7, MIN_AGAIN = 0.3;      // seconds
  var dom = null, job = null, lastId = '';

  function log(e) { if (root.console && console.warn) console.warn('[loading]', e && e.stack || e); }
  function now() { return (root.performance && performance.now ? performance.now() : Date.now()) / 1000; }
  function T(o) { var l = RB.save && RB.save.settings && RB.save.settings.learn; return o ? (l && o[l]) || o.it || '' : ''; }
  function usable() { return api.enabled && typeof document !== 'undefined' && !!document.body && typeof document.body.appendChild === 'function' && typeof root.requestAnimationFrame === 'function'; }
  function el(cls, par, tag) { var e = document.createElement(tag || 'div'); e.className = cls; if (par) par.appendChild(e); return e; }

  function build() {
    if (dom) return dom;
    var d = { el: el('ld') }, box;
    d.el.setAttribute('role', 'status');
    el('ld-sky', d.el); el('ld-far', d.el); el('ld-near', d.el);
    box = el('ld-box', d.el); d.no = el('ld-no', box); d.name = el('ld-name', box);
    d.road = el('ld-road', box); d.bar = el('ld-bar', d.road); d.wheel = el('ld-wheel', d.road);
    d.wheel.innerHTML = '<svg viewBox="-50 -50 100 100"><circle r="43" fill="none" stroke="#17100f" stroke-width="13"/><circle r="43" fill="none" stroke="#4a3a34" stroke-width="13" stroke-dasharray="5 8.5"/>' +
      '<circle r="35" fill="none" stroke="#c98a3c" stroke-width="4"/><g stroke="#d9b98a" stroke-width="2.2">' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<path d="M-34 0H34" transform="rotate(' + i * 30 + ')"/>'; }).join('') + '</g><circle r="9" fill="#3f8f5a"/><circle r="4" fill="#17100f"/></svg>';
    d.say = el('ld-say', box);
    document.body.appendChild(d.el); return (dom = d);
  }
  function show(def, kind) {
    var d = build(), list = RB.levels && RB.levels.all || [], n = def && def.n || 0, i; for (i = 0; !n && i < list.length; i++) if (list[i].id === def.id) n = i + 1;
    d.no.textContent = kind === 'trip' || !n ? '' : String(n); d.no.style.display = d.no.textContent ? '' : 'none';
    d.name.textContent = T(def && def.name); d.say.textContent = T({ it: 'Sto caricando la tappa …', de: 'Die Etappe wird geladen …', es: 'Cargando la etapa …' });
    d.p = 0; progress(0, true); d.el.classList.remove('off'); d.el.classList.add('on');
  }
  function progress(p, hard) {
    if (!dom) return; if (!hard && p < dom.p) p = dom.p; dom.p = p = Math.max(0, Math.min(1, p));
    dom.bar.style.transform = 'scaleX(' + p.toFixed(3) + ')'; dom.wheel.style.left = (p * 100).toFixed(1) + '%'; dom.wheel.firstChild.style.transform = 'rotate(' + Math.round(p * 1080) + 'deg)';
  }
  function hide() {
    var d = dom; if (!d) return; d.el.classList.add('off');
    root.setTimeout(function () { if (!job) d.el.classList.remove('on', 'off'); }, 260);
  }
  function frames(fn) { root.requestAnimationFrame(function () { root.requestAnimationFrame(fn); }); }      // the picture has to be on the screen before the work starts
  function safe(fn) { try { return fn(); } catch (e) { log(e); return null; } }

  // the pictures of the enemies and the boss of a stage
  function foes(def) {
    var B = RB.bossArt, l = [], t = {}; if (!B) return l;
    (def.enemies || []).forEach(function (e) { if (e && e.type) t[e.type] = 1; });
    Object.keys(t).forEach(function (k) { if (B.foeIds) l = l.concat(B.foeIds(k) || []); });
    if (def.boss && B.artIds) l = l.concat(B.artIds(def.boss.type || def.boss) || []);
    if (RB.enemies && RB.enemies.pictures) l = l.concat(RB.enemies.pictures(def));      // painted warnings and blows, helpers the boss calls
    return l;
  }
  function ride(def, kind, start) {
    if (!usable() || !def) return false;
    if (job) end(job, true);
    var me = job = { t0: now(), kind: kind, hold: true, min: lastId === def.id ? MIN_AGAIN : MIN }; lastId = def.id;
    show(def, kind);
    frames(function () {
      if (job !== me) return;
      var got = 0, parts = [], P = RB.paint;
      function part(p) { if (p && p.then) parts.push(p.then(function () { got++; }, function () { got++; })); }
      // the complete list of the ride: it is held until the ride is over, everything else (menus, the film before) is let go now and not in the middle of the road
      safe(function () { var l = RB.render && RB.render.pictures ? RB.render.pictures(def) : foes(def); if (P && P.hold) P.hold(l); if (l.length && P && P.preload) part(P.preload(l, { max: MAX_PIC })); });
      safe(function () { if (RB.face && RB.face.preload) part(RB.face.preload([])); });      // heads of a skipped film that are still being drawn
      safe(function () { if (document.fonts && document.fonts.ready) part(document.fonts.ready); });
      var t1 = now();
      (function wait() {
        if (job !== me) return;
        var t = now() - t1, all = got >= parts.length; if (all && t < 6 && safe(function () { return RB.places && RB.places.ahead(def); })) all = false;      // the person who waits beside the road and the pictures of the scene
        progress(all ? 0.7 : Math.min(0.68, 0.12 + 0.5 * got / Math.max(1, parts.length) + 0.2 * (1 - Math.exp(-t / 2))));
        if (!all && t < MAX_PIC + 0.5) { root.requestAnimationFrame(wait); return; }
        if (safe(start) === null && !(RB.game && RB.game.session)) { end(me); return; }
        paint(me, now());
      })();
    });
    return true;
  }
  // the ride is built and stands still: everything beside the road is painted, a few frames at a time so that the wheel keeps turning
  function paint(me, t2) {
    var n = 0;
    (function step() {
      if (job !== me) return;
      var ready = safe(function () { return !RB.render || !RB.render.warm || RB.render.warm(40); }), t = now(); if (n === 3 && RB.places) safe(RB.places.paint);
      n++; progress(0.7 + 0.3 * (1 - Math.exp(-n / 14)));
      if ((ready !== false && n > 5 && t - me.t0 >= me.min) || t - t2 > MAX_PAINT) { progress(1); end(me); return; }
      root.requestAnimationFrame(step);
    })();
  }
  function end(me, quiet) {
    if (job !== me) return; job = null; me.hold = false;
    if (RB.input && RB.input.clear) safe(function () { RB.input.clear(); });
    if (!quiet) hide();
    safe(function () { var P = RB.paint, b = P && P.stats ? P.stats().heldBytes / 1048576 : 0; if (b > P.rideMB && root.console) console.warn('[loading] this ride holds ' + Math.round(b) + ' MB of pictures, the budget is ' + P.rideMB); });
  }
  // true while the wheels turn: no loading picture, no film, no scene
  function riding() {
    var g = RB.game, a = RB.story, b = RB.storyLevels; if (!g || !g.session || g.screen !== 'play' || (job && job.hold)) return false;
    return !(a && a.playing && a.playing()) && !(b && b.playing && b.playing()) && !(RB.lesson && RB.lesson.playing && RB.lesson.playing());
  }
  if (RB.paint) RB.paint.riding = function () { return !!safe(riding); };
  if (RB.bus && RB.bus.on) RB.bus.on('screen', function (e) { if (e && e.id !== 'play' && !job && RB.paint && RB.paint.hold) RB.paint.hold(null); });
  // a film before the stage: it starts underneath, the picture goes when its first shot is there
  function film(def, play) {
    if (!usable() || !def) return false;
    if (job) end(job, true);
    if (RB.paint && RB.paint.hold) RB.paint.hold(null);
    var me = job = { t0: now(), kind: 'film', hold: false };
    show(def, 'level');
    frames(function () {
      if (job !== me) return;
      safe(play); if (job !== me) return;                               // nothing to play: the ride has taken over the picture
      var t1 = now();
      (function wait() {
        if (job !== me) return; var t = now() - t1, S = RB.storyLevels, ok = !(S && S.waiting && S.waiting());
        progress(ok ? 1 : 0.15 + 0.75 * (1 - Math.exp(-t / 1.2)));
        if ((ok && t > 0.25) || t > 5) { job = null; hide(); return; }
        root.requestAnimationFrame(wait);
      })();
    });
    return true;
  }

  var api = RB.loading = { enabled: true, ride: ride, film: film, holding: function () { return !!(job && job.hold); }, open: function () { return !!job; }, foes: foes };
})();
