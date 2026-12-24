/* places.js: RB.places, the people behind the places on the map. Each place stays locked until its owner has stopped the rider once,
   half-way along one of the first stages: Ġużè (workshop) in stage 1, Melita (library) in 2, the greengrocer in 3, the barista of the Nativos in 4.
   The person waits beside the road; a short scene (meet_* in story-side.js, trigger 'road') plays and the ride goes on where it stopped.
   Whoever has already finished that stage, or a later one, keeps the place open; the scene still plays once on the next ride there.
     open(id)  met(id)  list  rideStart(session)  update(session)  draw(ctx, V)  ahead(def) → true while pictures of the scene are on their way
   Saved in RB.save.places {id: 1}. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var LIST = [
    { id: 'officina', level: 'sliema', x: 207, who: 'guze', scene: 'meet_officina', name: { it: 'l\'Officina di Ġużè', de: 'Ġużès Werkstatt', es: 'el taller de Ġużè' } },
    { id: 'library', level: 'valletta', x: 259, who: 'melita', scene: 'meet_biblioteca', name: { it: 'la Biblioteca', de: 'die Bibliothek', es: 'la biblioteca' } },
    { id: 'frutti', level: 'st_julians', x: 238.5, who: 'frutt', scene: 'meet_frutti', prop: 'sp_donkey', name: { it: 'il Fruttivendolo', de: 'der Obsthändler', es: 'la frutería' } },
    { id: 'cafe', level: 'mdina', x: 276.5, who: 'cameriere', scene: 'meet_cafe', name: { it: 'il Nativos Coffee', de: 'das Nativos Coffee', es: 'el Nativos Coffee' } }
  ], BY = {}, BYL = {}, on = null;
  LIST.forEach(function (p) { BY[p.id] = p; BYL[p.level] = p; });
  function log(e) { if (root.console && console.warn) console.warn('[places]', e && e.stack || e); }
  function sv() { var s = RB.save || {}; if (!s.places || typeof s.places !== 'object' || Array.isArray(s.places)) s.places = {}; return s.places; }
  function done(id) { var l = RB.save && RB.save.levels && RB.save.levels[id]; return !!(l && l.done); }
  function met(id) { return sv()[id] === 1; }
  // open: met, or the stage (or any stage of the story after it) is already behind the player
  function open(id) {
    var p = BY[id], l, i, on1 = false; if (!p || met(id)) return true; if (id === 'cafe' && done('gzira')) return true;
    l = (RB.levels && RB.levels.all) || []; for (i = 0; i < l.length; i++) { if (l[i].id === p.level) on1 = true; if (on1 && done(l[i].id)) return true; }
    return false;
  }
  function has(p) { var S = RB.story; return !!(S && S.enabled !== false && S.scenes && S.scenes[p.scene]); }
  function rideStart(s) {
    on = null; var p = s && s.kind === 'level' && s.def && BYL[s.def.id]; if (!p || met(p.id) || !has(p)) return;
    on = { p: p, s: s, cv: null };
    // nothing else stands where the person waits
    var o = s.level && s.level.objects; if (o) for (var i = o.length - 1; i >= 0; i--) if (o[i].type === 'deco' && Math.abs(o[i].x - p.x) < 3.4) o.splice(i, 1);
  }
  function update(s) {
    var q = on, p, st; if (!q || q.s !== s) return; p = q.p; st = s.sim && s.sim.state;
    if (!st || st.x < p.x - 2.4 || st.x > s.level.finishX - 12) return;
    if (st.crashed || st.airborne || s.over || s.quiz || s.paused || s._finishPending || (s.quizQueue && s.quizQueue.length)) return;
    q.gone = true; on = null; meet(p);
  }
  function meet(p) {
    sv()[p.id] = 1; try { if (RB.store) RB.store.save(); } catch (e) { log(e); }
    var after = function () { try { if (RB.input && RB.input.clear) RB.input.clear(); if (RB.ui && RB.ui.toast) RB.ui.toast('Nuovo sulla mappa: ' + p.name.it, 'Neu auf der Karte: ' + p.name.de, { kind: 'info', speak: false, es: 'Nuevo en el mapa: ' + p.name.es, duration: 3 }); } catch (e) { log(e); } };
    try { if (RB.story && RB.story.play) { RB.story.play(p.scene, after); return; } } catch (e2) { log(e2); }
    after();
  }
  // ---- the person beside the road: painted once into a canvas (joints, head and all), afterwards only copied
  var PX = 150, FIG = 1.92;      // pixels per metre of the picture, height of a grown-up in metres
  // a whole donkey with fruit baskets, feet at x, y, one unit = one centimetre; its head is the painted picture of the stage
  function donkey(c, x, y, k, head) {
    var seed = 7, ok = false; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function shape(p, col) { c.beginPath(); c.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 6) c.bezierCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]); c.closePath(); c.fillStyle = col; c.fill(); }
    // brush strokes inside a shape: light from the upper left, shadow below
    function strokes(p, base, x0, y0, w, h, n, tones, tilt) {
      c.save(); shape(p, base); c.clip();
      for (var i = 0; i < n; i++) { var u = rnd(), v = rnd(), q = Math.min(tones.length - 1, Math.max(0, Math.floor((v * 0.75 + u * 0.2 + rnd() * 0.25) * tones.length))); c.save(); c.translate(x0 + u * w, y0 + v * h); c.rotate(tilt + (rnd() - 0.5) * 0.7); c.globalAlpha = 0.75; c.fillStyle = tones[q]; c.beginPath(); c.moveTo(-5 - rnd() * 5, -1); c.lineTo(5 + rnd() * 4, -1.8); c.lineTo(6 + rnd() * 4, 1); c.lineTo(-6, 1.7); c.fill(); c.restore(); }
      c.restore();
    }
    var FUR = ['#cfc3aa', '#b3a893', '#948a80', '#786f70', '#5a5060', '#443b4e'], DARK = ['#8a8078', '#6b6268', '#544a58', '#3d3446'];
    function leg(lx, far) {
      var t = far ? DARK : FUR.slice(1), L = [lx - 8, -66, lx - 8, -50, lx - 4, -42, lx - 4.5, -34, lx - 5, -24, lx - 4, -14, lx - 5, -6, lx + 1, -5, lx + 4, -5, lx + 5, -6, lx + 5, -18, lx + 5, -26, lx + 5.5, -34, lx + 9, -46, lx + 12, -54, lx + 11, -66, lx + 6, -68, lx - 4, -68, lx - 8, -66];
      strokes(L, far ? '#544a58' : '#857c78', lx - 9, -68, 22, 64, 34, t, 1.45);
      c.fillStyle = far ? '#1d1720' : '#2c2229'; c.beginPath(); c.moveTo(lx - 5.5, -7); c.lineTo(lx + 5.5, -7); c.lineTo(lx + 6.5, 0); c.lineTo(lx - 8, 0); c.fill();
    }
    c.save(); c.translate(x, y); c.scale(k, k); c.lineCap = 'round';
    c.fillStyle = 'rgba(30,14,24,.3)'; c.beginPath(); c.ellipse(4, 0, 62, 7, 0, 0, Math.PI * 2); c.fill();
    leg(-22, true); leg(46, true);
    c.strokeStyle = '#544a58'; c.lineWidth = 4; c.beginPath(); c.moveTo(60, -98); c.quadraticCurveTo(72, -84, 68, -58); c.stroke(); c.strokeStyle = '#2c2229'; c.lineWidth = 7; c.beginPath(); c.moveTo(68, -60); c.lineTo(66, -46); c.stroke();
    strokes([-40, -100, -20, -112, 10, -106, 34, -110, 56, -113, 68, -100, 64, -78, 62, -60, 44, -54, 20, -54, -8, -52, -36, -52, -42, -70, -46, -82, -48, -94, -40, -100], '#8b827c', -48, -112, 116, 62, 210, FUR, 0.12);
    leg(-34, false); leg(54, false);
    strokes([-66, -128, -56, -138, -44, -134, -34, -118, -26, -108, -16, -104, -14, -98, -22, -80, -40, -70, -46, -78, -52, -92, -58, -108, -66, -128], '#8b827c', -68, -138, 56, 70, 90, FUR, 0.95);
    c.strokeStyle = '#3f2a28'; c.lineWidth = 5; c.beginPath(); c.moveTo(-46, -136); c.quadraticCurveTo(-30, -122, -18, -107); c.stroke();
    // blanket, straps and a basket of oranges and lemons
    shape([-6, -112, 8, -106, 26, -107, 40, -111, 43, -98, 43, -88, 42, -80, 26, -76, 8, -76, -7, -80, -8, -92, -8, -102, -6, -112], '#a83a2c'); c.strokeStyle = '#e6b45a'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-7, -83); c.quadraticCurveTo(18, -76, 42, -83); c.stroke();
    [[3, -101, '#e8822c'], [12, -104, '#f0c23c'], [21, -103, '#e8822c'], [30, -103, '#f0a03c'], [8, -97, '#f0c23c'], [26, -97, '#e8822c'], [17, -98, '#d8662a'], [34, -98, '#f0c23c']].forEach(function (f) { c.fillStyle = f[2]; c.beginPath(); c.arc(f[0], f[1], 5.6, 0, Math.PI * 2); c.fill(); c.fillStyle = 'rgba(255,240,200,.55)'; c.beginPath(); c.arc(f[0] - 1.8, f[1] - 2, 1.7, 0, Math.PI * 2); c.fill(); });
    shape([-3, -96, 8, -93, 28, -93, 40, -96, 39, -84, 37, -74, 33, -67, 24, -64, 12, -64, 4, -67, 0, -74, -2, -84, -3, -96], '#9a6a36'); c.strokeStyle = '#5e3c20'; c.lineWidth = 1.6; for (var r = 0; r < 4; r++) { c.beginPath(); c.moveTo(-2 + r, -89 + r * 6.5); c.quadraticCurveTo(18, -86 + r * 6.5, 39 - r, -89 + r * 6.5); c.stroke(); } for (r = 0; r < 7; r++) { c.beginPath(); c.moveTo(1 + r * 6, -94); c.lineTo(5 + r * 4.6, -66); c.stroke(); }
    c.restore();
    c.save(); c.translate(x - 66 * k, y - 126 * k); c.scale(0.62 * k, 0.62 * k); try { ok = !!RB.stageProps && RB.stageProps.draw(c, head, 0, 0, 100, 0, { still: true, calm: true }) !== false; } catch (e) { log(e); } c.restore();
    return ok;
  }
  function figure(q) {
    var B = RB.stageBodies, F = RB.face, p = q.p, cv, c, f, h, k, ok = false, wd = p.prop ? 4.6 : 2.4;
    if (!B || !F || !F.make || typeof document === 'undefined' || !document.createElement || !B.has(p.who)) return null;
    if (p.prop && RB.stageProps && RB.stageProps.preload) RB.stageProps.preload([p.prop]);
    cv = document.createElement('canvas'); cv.width = Math.round(wd * PX); cv.height = Math.round(2.5 * PX); c = cv.getContext && cv.getContext('2d'); if (!c) return null;
    f = F.make(p.who); if (!f) return null; f.set('happy', { hard: 1, k: 0.7 }); if (f.step) f.step(0.6);
    h = B.headUp(null, p.who, 'full') + 34; k = FIG * PX / h;
    c.save(); c.translate(1.2 * PX, cv.height - 0.1 * PX); c.scale(k, k);
    try {
      ok = B.draw(c, { id: p.who, c: { id: p.who }, pose: 'wave', t: 0.35, expr: 'happy', p: {}, bt: -1, turn: -0.6, frozen: false }, { kind: 'full', calm: true,
        back: function (b) { if (f.back) f.back(b, 0, 0, 1, { turn: 0.5, flip: true }); }, head: function (b) { f.draw(b, 0, 0, 42, { turn: 0.5, flip: true, light: -1, rim: false, neck: false, noBack: 1, still: true }); } });
    } catch (e) { log(e); }
    c.restore(); if (!ok) return null;
    if (p.prop && !donkey(c, 3.45 * PX, cv.height - 0.1 * PX, PX / 100, p.prop)) return null;
    return { cv: cv, w: wd, h: 2.5, ax: 1.2 };
  }
  function draw(c, V) {
    var q = on, p, x, y, k, g; if (!q || !V) return; p = q.p; x = V.sx(p.x); k = V.ppm; if (x < -6 * k || x > V.W + 6 * k) return;
    if (!q.cv && (q.n = (q.n || 0) + 1) < 200 && q.n % 5 === 1) q.cv = figure(q);
    g = V.groundY ? V.groundY(p.x) : null; if (!q.cv || g == null) return; y = V.sy(g);
    c.save(); c.fillStyle = 'rgba(30,14,24,.3)'; c.beginPath(); c.ellipse(x, y, 0.55 * k, 0.09 * k, 0, 0, Math.PI * 2); c.fill();
    c.drawImage(q.cv.cv, x - q.cv.ax * k, y - (q.cv.h - 0.1) * k, q.cv.w * k, q.cv.h * k); c.restore();
  }
  function ahead(def) {
    var p = def && BYL[def.id]; if (!p || met(p.id) || !has(p) || !RB.storySide || !RB.storySide.ahead) return false;
    if (RB.stageBodies && RB.stageBodies.preload) RB.stageBodies.preload([p.who]); if (p.prop && RB.stageProps && RB.stageProps.preload) RB.stageProps.preload([p.prop]);
    return RB.storySide.ahead(p.scene);
  }
  // the figure is painted while the loading picture is up
  function paint() { if (on && !on.cv) on.cv = figure(on); return !on || !!on.cv; }
  RB.places = { list: LIST, by: BY, open: open, met: met, rideStart: rideStart, update: update, draw: draw, ahead: ahead, paint: paint, _on: function () { return on; } };
})();
