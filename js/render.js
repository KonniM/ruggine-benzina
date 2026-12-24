/* render.js — RB.render: canvas renderer (sky, parallax Malta, cached limestone terrain, blocky bikes,
   rider, objects, particles, chase, garage preview, attract backdrop). Plain canvas 2D, no deps. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min,
    max = Math.max, floor = Math.floor, ceil = Math.ceil, sqrt = Math.sqrt, atan2 = Math.atan2, round = Math.round;
  var FONT = '"Russo One","RB Malta","Rubik",system-ui,-apple-system,sans-serif';
  var CYAN = '#62f1ff', ORANGE = '#ff8a2a';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(a, b) {
    var h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function strHash(s) {
    var h = 7, i; s = String(s);
    for (i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
    return h >>> 0;
  }
  function nowSec() {
    if (root.performance && root.performance.now) return root.performance.now() / 1000;
    return Date.now() / 1000;
  }

  // ------------------------------------------------------------------ colours
  var colCache = {}, mixCache = {};
  function parseCol(c) {
    var k = colCache[c]; if (k) return k;
    var r = 128, g2 = 128, b = 128;
    if (typeof c === 'string') {
      if (c.charAt(0) === '#') {
        var h = c.slice(1);
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        var n = parseInt(h.slice(0, 6), 16);
        if (!isNaN(n)) { r = (n >> 16) & 255; g2 = (n >> 8) & 255; b = n & 255; }
      } else {
        var m = c.match(/(\d+)[^\d]+(\d+)[^\d]+(\d+)/);
        if (m) { r = +m[1]; g2 = +m[2]; b = +m[3]; }
      }
    }
    return (colCache[c] = [r, g2, b]);
  }
  function hex(r, g2, b) {
    return '#' + ((1 << 24) | (clamp(round(r), 0, 255) << 16) | (clamp(round(g2), 0, 255) << 8) | clamp(round(b), 0, 255)).toString(16).slice(1);
  }
  function mix(a, b, t) {
    var key = a + '|' + b + '|' + t, v = mixCache[key];
    if (v) return v;
    var A = parseCol(a), Bc = parseCol(b);
    return (mixCache[key] = hex(A[0] + (Bc[0] - A[0]) * t, A[1] + (Bc[1] - A[1]) * t, A[2] + (Bc[2] - A[2]) * t));
  }
  // lighter = towards warm cream, darker = towards plum (never white or black: the whole picture is painted with one hand)
  function shade(c, f) { return f >= 0 ? mix(c, '#fff4da', f) : mix(c, '#170a18', -f); }
  function rgba(c, a) { var p = parseCol(c); return 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + a + ')'; }

  // ------------------------------------------------------------------ brush tools (all of it goes into cached canvases)
  // one tapered brush stroke: blunt start, belly, ragged dry end. Works in any unit; sd makes it repeatable
  function bru(c, x, y, a, len, w, sd) {
    var ca = cos(a), sa = sin(a), h1 = hash(sd, 1), h2 = hash(sd, 2), h3 = hash(sd, 3), b = (h1 - 0.5) * w * 0.9;
    function P(u, v) { c.lineTo(x + ca * u - sa * v, y + sa * u + ca * v); }
    c.beginPath(); c.moveTo(x - sa * w * 0.12, y + ca * w * 0.12);
    P(len * 0.06, w * 0.42); P(len * (0.3 + h2 * 0.1), w * 0.5 + b * 0.5); P(len * 0.68, w * 0.4 + b);
    P(len * (0.86 + h3 * 0.14), w * 0.24 + b); P(len * (0.76 + h2 * 0.08), w * 0.1 + b); P(len, b + w * 0.02); P(len * (0.8 + h1 * 0.08), -w * 0.12 + b); P(len * (0.9 + h2 * 0.1), -w * 0.26 + b);
    P(len * 0.6, -w * 0.42 + b * 0.8); P(len * (0.25 + h3 * 0.1), -w * 0.48 + b * 0.3); P(len * 0.04, -w * 0.3);
    c.closePath(); c.fill();
  }
  // a field of strokes over a rectangle, anchored to a grid of the world, so neighbouring tiles continue each other.
  // o = {dx, dy (grid), len, w, ang, jit, cols:[…], a (alpha), den 0..1, sd, px, py (periods in cells for tileable textures)}
  function brushField(c, x0, y0, x1, y1, o) {
    var i, j, h, k, n = o.cols.length, L0 = o.len * 1.3, ii, jj, x, y;
    for (j = floor((y0 - L0) / o.dy); j * o.dy < y1 + L0; j++) for (i = floor((x0 - L0) / o.dx); i * o.dx < x1 + L0; i++) {
      ii = o.px ? pmod(i, o.px) : i; jj = o.py ? pmod(j, o.py) : j; k = ii * 131 + jj * 17 + (o.sd | 0);
      h = hash(k, 11); if (h > (o.den || 0.8)) continue;
      x = (i + hash(k, 12)) * o.dx; y = (j + hash(k, 13)) * o.dy;
      c.fillStyle = o.cols[(hash(k, 14) * n) | 0]; c.globalAlpha = o.a * (0.55 + 0.45 * hash(k, 15));
      bru(c, x, y, o.ang + (hash(k, 16) - 0.5) * (o.jit || 0.4), o.len * (0.6 + 0.7 * hash(k, 17)), o.w * (0.6 + 0.8 * hash(k, 18)), k);
    }
    c.globalAlpha = 1;
  }
  // angular blobs (puffs of dust, smoke, clouds): 8 variants of a ragged nine-cornered shape
  var BLOB = (function () { var a = [], i, j, q, rr; for (i = 0; i < 8; i++) { q = []; for (j = 0; j < 9; j++) { rr = 0.78 + 0.4 * hash(i * 9 + j, 5); q.push(cos((j + 0.6 * hash(i, j)) / 9 * TAU) * rr, sin((j + 0.6 * hash(i, j)) / 9 * TAU) * rr); } a.push(q); } return a; })();
  function blob(c, x, y, sx1, sy1, v) { var q = BLOB[v & 7], i; c.moveTo(x + q[0] * sx1, y + q[1] * sy1); for (i = 2; i < 18; i += 2) c.lineTo(x + q[i] * sx1, y + q[i + 1] * sy1); c.closePath(); }
  function twos() { return floor(clock * 12); }          // effects are drawn on twos: 12 drawings a second
  // finished sprite → painted object: brushed light and shadow planes inside its silhouette, a bright broken rim on the sun's side
  var rimCv = null;
  function rimCol() { return !L ? '#ffe2a8' : L.under ? '#ffc27a' : L.night ? '#9fd8ff' : L.w4 ? '#ffe6b0' : mix(L.P.sun, '#fff4da', 0.45); }
  function paintSprite(cvs, c, seed, o) {
    var w = cvs.width, h = cvs.height, u = SPPM, i, n, k, a, rc, d, lit = rimCol(), cool = L && L.night ? '#0f2a3c' : '#3a1c3c';
    if (w < 12 || h < 12) return;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop';
    n = w * h < u * u * 2.6 ? 0 : min(150, 8 + (w * h / (u * u) * 6 | 0));
    for (i = 0; i < n; i++) {
      k = seed + i * 7; a = i % 2; d = min(min(w, h) * 0.16 + u * 0.1, u * 0.5);
      c.fillStyle = a ? lit : cool; c.globalAlpha = (a ? 0.12 * ((o && o.dim) || 1) : 0.1) * (0.5 + hash(k, 1));
      bru(c, w * (a ? 0.6 * hash(k, 2) : 0.2 + hash(k, 2) * 0.7), h * (a ? hash(k, 3) * 0.7 : 0.25 + 0.75 * hash(k, 3)), (o && o.ang != null ? o.ang : 1.15) + (hash(k, 4) - 0.5) * 0.9, d * (0.7 + 1.2 * hash(k, 5)), d * 0.3 * (0.5 + hash(k, 6)), k);
    }
    if (!(o && o.norim)) {
      if (!rimCv) rimCv = mk(8, 8);
      if (rimCv.width < w || rimCv.height < h) { rimCv.width = max(rimCv.width, w); rimCv.height = max(rimCv.height, h); }
      rc = c2d(rimCv); d = max(1, u * 0.03);
      if (rc) {
        rc.setTransform(1, 0, 0, 1, 0, 0); rc.globalCompositeOperation = 'source-over'; rc.globalAlpha = 1; rc.clearRect(0, 0, rimCv.width, rimCv.height);
        rc.drawImage(cvs, 0, 0); rc.globalCompositeOperation = 'destination-out'; rc.drawImage(cvs, d, d * 1.1);
        for (i = 0; i < 5; i++) bru(rc, w * hash(seed + i, 21), h * hash(seed + i, 22), 0.9, w * 0.3, h * 0.09, i);      // the line breaks here and there
        rc.globalCompositeOperation = 'source-in'; rc.fillStyle = lit; rc.fillRect(0, 0, w, h);
        c.globalAlpha = 0.72; c.drawImage(rimCv, 0, 0, w, h, 0, 0, w, h);
      }
    }
    c.restore();
  }

  // ------------------------------------------------------------------ baked pictures (art-src/world → img/world, RB.paint.art)
  // They are only ever drawn into our cached canvases (strips, sprites, sky), tinted once to the light of the level, so a frame
  // costs the same as before. Until a picture is there (or without paint.js) the drawn version stays.
  var WART = { house: ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f'], cloud: ['cloud_a', 'cloud_b', 'cloud_c', 'cloud_d'] },
    DART = { palm: 'palm', prickly_pear: 'prickly_pear', luzzu: 'luzzu', church: 'church', cart: 'cart', tower: 'tower', wreck: 'wreck', skull_rock: 'skull_rock', cactus: 'cactus', lamp: 'lamp', statue: 'statue', garrigue: 'garrigue', rubble_wall: 'rubble_wall', carob: 'carob', temple: 'temple', crane: 'crane', windmill: 'deco/mill' },
    // moving pieces of a painted thing beside the road (blades, envelope, cloth): asked for together with it
    DMORE = { windmill: ['deco/mill_blades'], propeller: ['deco/prop_blades'], balloon: ['deco/balloon_env'], windsock: ['deco/sock'] }, FLAGS = ['deco/pole', 'deco/cloth0', 'deco/cloth1', 'deco/cloth2'],
    artWait = null, artSeen = {}, tArt = {};
  // art-src/deco → img/deco: 60 units = 1 metre, foot at the pivot
  ['mine_lamp', 'timber', 'minecart', 'stalagmite', 'crystal', 'fungus', 'bones', 'spiral_stone', 'gardjola', 'chain_post', 'balloon', 'balloon_env', 'lightning_rod', 'windsock', 'deck_gun', 'vent', 'rust_pipe', 'propeller', 'hangar_lamp', 'cone', 'lplate', 'traffic_light', 'cheese', 'blackboard', 'book_stack', 'school_desk', 'globe'].forEach(function (k) { DART[k] = 'deco/' + k; });
  function aid(id) { return id.indexOf('/') < 0 ? 'world/' + id : id; }      // names without a folder are pictures of img/world
  function hasArt(id) { return !!(RB.artIndex && RB.artIndex[aid(id)] && mod('paint', 'art')); }
  // picture or null; a missing one is remembered, and when it has arrived everything cached is painted again once
  var artFor = null;      // 'scene' while the background is painted, 'tile' in the ground, 'all' at the start of a level
  function wart(id) {
    if (!hasArt(id)) return null;
    var e = null; try { e = RB.paint.art(aid(id)); } catch (x) { modErr('paint', 'art', x); }
    if (!e || e.failed) return null;
    if (!e.ready) { if (!artWait) artWait = {}; artWait[id] = artWait[id] === 'all' ? 'all' : artFor || (lc ? 'scene' : 'sprite'); return null; }
    artSeen[id] = 1; return e;
  }
  // what a level needs: from its def (map, briefing) and, once it is built, from its objects and tunnels
  function artList(def, o, ceils, sol) {
    var l = [], i, k, th = themeOf(def), under = !!UNDER_TH[th], w4 = w4Theme(def), night = th === 'night';
    function add(a) { for (var n = 0; n < a.length; n++) if (l.indexOf(a[n]) < 0) l.push(a[n]); }
    function tun(st) { add(['hall_' + st, st === 'cave' || st === 'catacomb' ? 'tile_rock' : st === 'hangar' ? 'tile_steel' : 'tile_stone']); }
    if (!w4) add(WART.cloud);
    if (!w4 && !under) {
      add(WART.house); if (night) add(WART.house.map(function (h) { return h + '_lit'; }));
      add(['palm', 'carob', 'prickly_pear', 'cactus', 'rock_a', 'rock_b', 'church', 'tower', 'windmill', 'temple', 'bastion', 'wreck', 'lamp']);
      if (th === 'harbour' || th === 'coast' || th === 'cliffs') add(['luzzu', 'crane', 'ship']);
    }
    add(['tile_lime', 'sign_a', 'sign_b', 'sign_post']); add(BLA); if (def && def.boss) { add(['shut_wall']); k = def.boss.type || def.boss; if (k === 'boss_aaron') add(['learner_car', 'learner_wheel', 'morph_back', 'morph_mouse', 'morph_whirl', 'morph_tuft', 'morph_vest']); if (k === 'boss_francesco') add(['exam_back', 'exam_giant', 'exam_whirl', 'exam_sheet0', 'exam_sheet1', 'exam_sheet2', 'exam_ink']); }
    for (i = 0; o && i < o.length; i++) { k = o[i].kind; k = DECO_ALIAS[k] || k; if (k === 'balcony') add(['front_a', 'front_b', 'front_c']); else if (DART[k]) add([DART[k]]); if (DMORE[k]) add(DMORE[k]); }
    if (o || (def && def.kind === 'trip')) add(FLAGS); if (night || th === 'city' || th === 'harbour') add(['deco/fire_pan']);
    if (ceils) for (i = 0; i < ceils.length; i++) if (ceils[i].sty === 'fort') add([DART.gardjola]);
    if (ceils) for (i = 0; i < ceils.length; i++) { if (ceils[i].sty) tun(ceils[i].sty); }
    else if (under) tun('cave');
    if (o) add(roadList(def, o, ceils, sol));
    return l.filter(hasArt);
  }
  // ask for everything at the start of a level, so that the pictures come in together and not one by one
  function wantArt(level) { artFor = 'all'; try { artList(L.def, level.objects, L.ceils, level.solids).forEach(wart); } finally { artFor = null; } }
  // the first grade of a size costs about 30 ms, so its texture is made while the level loads
  function prepGrade(def, night) { var pt = mod('paint', 'prepare'); if (pt && W > 1 && H > 1) { try { pt.prepare(W, H, { world: (def && def.world) || 1, night: !!night }); } catch (x) { modErr('paint', 'prepare', x); } } }
  function artTick() {
    if (!artWait || frameNo % 6) return;
    if (!mod('paint', 'art')) { artWait = null; return; }
    var k, e; for (k in artWait) { e = RB.paint.art(aid(k)); if (!e.ready && !e.failed) return; }
    // painting everything again costs 50 to 170 ms on a fast Mac: only what the late picture belongs to is done again
    var w = {}; for (k in artWait) w[artWait[k]] = 1;
    artWait = null; if (w.all) resetSprites(false); else if (w.sprite) for (k in spr) if (!spr[k].art) { sprDead.push(spr[k].cv); delete spr[k]; sprN--; }
    if (w.all || w.scene) dropScenes(); if (w.all || w.tile) dropTiles(); if (L && w.all) L.warm = undefined;
  }
  // Everything big that stands beside the road is painted before the ride starts. Unpacking and tinting a picture at the moment it comes into view costs 10 to 20 ms
  // on a fast Mac and more on a phone, and the engine of Safari does it while the page waits: that was the stutter in front of every church and house.
  function warmList() {
    var q = [], seen = {}, objs = L.level.objects || [], x0 = L.level.startX || 0, i, o, k, sp, ONE = { barrel: 'barrel', trickramp: 'salta', rockfall: 'massi', jackfruit: 'jackfruit', stew: 'stew' };
    function add(key, x, fn) { if (!seen[key]) { seen[key] = 1; q.push({ d: abs(x - x0), fn: fn }); } }
    function deco(kind, v) { add('d|' + kind + '|' + v, o.x, function () { decoSprite(kind, v); }); }
    for (i = 0; i < objs.length; i++) {
      o = objs[i]; if (!o || typeof o.x !== 'number') continue;
      if (o.type === 'deco') {
        if (o._v == null) o._v = strHash(o.id == null ? o.x : o.id) % 8;
        k = o.kind; if (L.w4 || DECO_FIRE[k] || DECO_FLAG[k] || SKYFX[k] || /^(officina|garage|cafe|nativo|nativos_cafe)$/.test(k)) continue;
        if (!DECO[k] && DECO_ALIAS[k]) k = DECO_ALIAS[k]; if (DECO[k] && !SKYFX[k]) deco(k, o._v);
      } else if (o.type === 'crate') { if (o._v == null) o._v = strHash(o.id == null ? o.x : o.id) % 2; (function (v, x) { add('crate' + v, x, function () { OBJ.crate(v); }); })(o._v, o.x); }
      else if (ONE[o.type]) (function (n, x) { add(n, x, function () { OBJ[n](); }); })(ONE[o.type], o.x);
    }
    for (i = 0; i < L.ceils.length; i++) { sp = L.ceils[i]; if (sp.sty) (function (st, x) { add('wt' + st, x, function () { wallTile(st); }); add('hall' + st, x, function () { hallTile(st); }); })(sp.sty, sp.x0); }
    add('finish', L.level.finishX || 0, function () { OBJ.finish(); });
    q.sort(function (a, b) { return a.d - b.d; }); return holding() ? q.concat(aheadList()) : q;
  }
  function holding() { try { return !!(RB.loading && RB.loading.holding()); } catch (e) { return false; } }
  // Behind the loading picture there is time for everything the ride would otherwise paint when it comes into view:
  //   the whole road is looked at once, piece by piece (signs, pickups, gates, drums, glows, the machines of world 4),
  //   the ground is painted to the end. A piece of ground (8 m) costs as much as a whole picture of the ride (7 ms on a fast Mac): on a phone that was a late picture every 8 metres.
  function aheadList() {
    var q = [], lv = L.level, x0 = lv.startX || 0, x1 = (lv.finishX || 0) + 14, x, i;
    q.push({ road: 1, fn: function () { for (var k = 0; k < GLOWC.length; k++) glowSprite(k); ['#ffd34d', CYAN].forEach(halo); OBJ.thistle(); if (L.trip) for (k = 0; k < 4; k++) OBJ.guze(k); } });
    for (x = x0; x < x1; x += 18) (function (at) { q.push({ road: 1, fn: function () { lookAt(at); } }); })(x);
    if (RB.bossArt && RB.bossArt.rehearse) try { RB.bossArt.rehearse(L.def, W / (portrait ? 13 : 22)).forEach(function (fn) { q.push({ road: 1, fn: fn }); }); } catch (e) { modErr('bossArt', 'rehearse', e); }
    for (i = floor((x0 - 24) / TILE); i <= ceil(x1 / TILE) + 1; i++) (function (n) { q.push({ road: 1, fn: function () { if (!L.tiles[n] && L.bytes < tileRoom() * 0.92) putTile(n); } }); })(i);
    q.push({ road: 1, fn: bikeAhead });
    return q;
  }
  // the camera stands at x for a moment; nothing moves, nothing is simulated, the next picture starts afresh
  function lookAt(x) {
    var y = groundY(x), s = cur.sim, st = s && s.state, o = { x: view.x, y: view.y, ppm: view.ppm, init: view.init }; if (!s || !st) return;
    if (y == null) y = groundY(x + 5); view.x = x; view.y = (y == null ? o.y : y) + 1; view.ppm = W / (portrait ? 12 : 19); frameDt = 0; fillView(st, 0);
    ctx.save();
    try { drawTunnels(); drawObjects(s, 0); drawProps(st, 0); drawTorches(0); drawObjects(s, 1); objects4('back'); drawQuests(); objects4('front'); }
    finally { ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; nLights = 0; view.x = o.x; view.y = o.y; view.ppm = o.ppm; view.init = o.init; fillView(st, 0); }
  }
  // the rider's limbs are kept in the size of the screen: every size the riding camera uses
  function bikeAhead() {
    if (!riderArt()) return; var k, z = bScale, c = mk(4, 4), x = c2d(c); if (!x) return;
    try { withPen(x, function () { for (k = 1; k < 6; k++) { bScale = 40 * Math.pow(1.4142, k - 0.5); RIDER.forEach(function (id) { rPic(id, 0, 0, 0, false); if (/thigh|shin|boot|arm/.test(id)) rPic(id, 0, 0, 0, true); }); } });
      if (lastBike) for (k = 13; k < 40; k *= 1.2) { x.setTransform(1, 0, 0, 1, 0, 0); drawBike(x, lastBike[0], lastBike[1], W / k); }
    } finally { bScale = z; }
  }
  // waits until the graphics chip has really finished what was painted ahead: otherwise it would still be busy with it during the first seconds of the ride
  var fenceCv = null;
  function fence(cvs) {
    try { if (!fenceCv) fenceCv = mk(1, 1); var x = c2d(fenceCv); if (cvs && cvs.width) x.drawImage(cvs, 0, 0, 1, 1, 0, 0, 1, 1); x.getImageData(0, 0, 1, 1); } catch (e) { /* no matter */ }
  }
  function warmUp(ms) {
    var t, q = L.warm, first = q === undefined; if (artWait || q === null) return;       // the pictures are still on their way
    if (first) { q = L.warm = warmList(); if (texts.length === 0) textPic({ text: '+2 ⚙ ♥ ★ ⚡ ✦ 🌱 🔥 Bravo!', col: '#ffd34d' }, round((portrait ? 17 : 20) * DPR)); }      // the browser looks for the fonts of these signs once (20 ms)
    var n = 0, hold = holding(); t = nowMs();
    while (q.length) {      // all of it in the frame in which the level appears, the rest one by one
      var e0 = q.shift(); if (!e0.road && sprN >= 100) continue;
      try { e0.fn(); } catch (e) { modErr('render', 'warm', e); }
      if (hold && e0.road && ++n % 4 === 0) fence(lastTile && lastTile.cv || cv);
      if (nowMs() - t > (ms || (hold ? 60 : first ? 300 : 4))) return;
    }
    if (hold) fence(lastTile && lastTile.cv || cv);
    L.warm = null;
  }
  // light of the level: colour the pictures are multiplied with
  function ambient(th, night, under, P) {
    return night ? '#6d7fa6' : under ? '#8f7a78' : th === 'storm' ? '#dfa27c' : th === 'arca' ? '#b9765e' : th === 'tempesta' ? '#8f9aa8' : th === 'isole' ? '#f2f2ee' : th === 'desert' ? '#ffe6c4' : th === 'temple' ? '#fff0d6' : mix('#ffffff', P.skyBottom, 0.14);
  }
  // picture → canvas of pw × ph pixels, multiplied with mul, then hazed towards hz by ha
  function tinted(e, pw, ph, mul, hz, ha) {
    var c = mk(max(1, ceil(pw)), max(1, ceil(ph))), x = c2d(c); if (!x) return null;
    x.imageSmoothingQuality = 'high'; x.drawImage(e.img, 0, 0, c.width, c.height);
    if (mul && mul !== '#ffffff') { x.globalCompositeOperation = 'multiply'; x.fillStyle = mul; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(e.img, 0, 0, c.width, c.height); }
    if (ha > 0.01) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = ha; x.fillStyle = hz; x.fillRect(0, 0, c.width, c.height); }
    return c;
  }
  // into the backdrop strip: (x, y) = left/bottom of the picture box, w × h in strip units
  function lPic(id, x, y, w, h, flip, col) {
    var e = wart(id), k, t, am = col ? mix(lAmb, col, 0.24) : lAmb; if (!e || !lc) return false;
    k = id + '|' + round(lHa * 20) + '|' + round(h * lK / 24) + (col || ''); t = tArt[k];
    if (!t) t = tArt[k] = tinted(e, min(w * lK * 1.05, e.img.naturalWidth || 9999), min(h * lK * 1.05, e.img.naturalHeight || 9999), am, lHz, lHa * 0.92);
    if (!t) return false;
    if (flip) { lc.save(); lc.translate(x + w, y - h); lc.scale(-1, 1); lc.drawImage(t, 0, 0, w, h); lc.restore(); } else lc.drawImage(t, x, y - h, w, h);
    return true;
  }
  function lPicH(id, cx, y, h, flip) { var I = hasArt(id) && RB.artIndex[aid(id)], w; if (!I) return false; w = h * I[1] / I[2]; return lPic(id, cx - w * I[3] / I[1], y + h * (1 - I[4] / I[2]), w, h, flip); }
  function dropTinted() { for (var k in tArt) freeCv(tArt[k]); tArt = {}; }
  var lAmb = '#ffffff';
  // sprite from a picture: size in metres (20 units = 1 m, um overrides)
  function artSprite(key, id, um, lit) {      // lit 0..1: how much of its own light it keeps (pickups and warning boards have to be seen at night too)
    var e = wart(id), c, th; if (!e) return null;
    th = L ? L.theme || L.def.theme : 'coast';
    c = ambient(th, !!(L && L.night), !!(L && L.under), L ? L.P : DEF_PAL); if (lit) c = mix(c, '#ffffff', lit);
    c = tinted(e, min(e.img.naturalWidth, e.w * 6), min(e.img.naturalHeight, e.h * 6), c, '#000000', 0);
    if (!c) return null; um = um || 20; sprN++;
    return (spr[key] = { cv: c, w: e.w / um, h: e.h / um, ax: e.px / um, ay: (e.h - e.py) / um, ok: true, art: true });
  }

  var DEF_PAL = { skyTop: '#2b3a67', skyBottom: '#f4a259', sun: '#ffd27a', far: '#b98a5e', mid: '#a8743f', ground: '#d9a441', groundTop: '#f3d27a', rock: '#8a6a3a', sea: '#1fa3a8' };
  function palOf(def) {
    var p = (def && def.palette) || null, o = {}, k;
    for (k in DEF_PAL) o[k] = (p && typeof p[k] === 'string' && p[k]) ? p[k] : DEF_PAL[k];
    if (p && !(typeof p.sea === 'string' && p.sea)) o.sea = null;
    if (def && (!def.world || def.world === 1)) {
      if (/night/.test(String(def.theme))) { o.skyTop = mix(o.skyTop, '#0c2c3a', 0.45); o.skyBottom = mix(o.skyBottom, '#7a3f34', 0.3); o.ground = mix(o.ground, '#7d4632', 0.3); o.groundTop = mix(o.groundTop, '#c99a78', 0.25); }
      else { o.skyBottom = mix(o.skyBottom, '#f6cf86', 0.28); o.skyTop = mix(o.skyTop, '#5a7f86', 0.18); o.ground = mix(o.ground, '#c9833c', 0.22); o.groundTop = mix(o.groundTop, '#f3d79c', 0.3); o.rock = mix(o.rock, '#7c4a2e', 0.2); o.far = mix(o.far, '#d3a070', 0.2); }
    }
    return o;
  }

  // ------------------------------------------------------------------ state
  var cv = null, ctx = null, W = 0, H = 0, DPR = 1, portrait = false, inited = false, wired = false;
  var view = { x: 0, y: 0, ppm: 60, ax: 0.38, ay: 0.6, ox: 0, oy: 0, vis: 22, init: false };
  var clock = 0, frameNo = 0, mode = '', frameDt = 0;
  var HURT_CAP = 0.45;        // hit pulses stay a thin edge vignette; full red only below 30 % hp
  var SHAKE_MAX = 26, furyK = 0, furyOn = false;   // v6: camera shake cap (css px × DPR); FURIA TOTALE fade 0..1
  var shake = 0, flash = 0, flashCol = '255,214,150', punch = 0, hurt = 0, impact = 0, impactCol = '#62f1ff', tunnelK = 0, spin = 0;
  var wind = { x: 0, y: 0, v: 0, abs: 0 };          // x/y = real wind (m/s), v = visual wind (never quite calm), abs = |v|
  var SLOW = 0.3501, slowmo = { sess: null, until: 0, last: 0 }, fireT = -9;
  // sprite / ground resolution: never coarser than ~60 % of the screen scale (the brushwork has to stay crisp), capped for memory
  function texPpm(lo, hi) { return round(max(lo * DPR, min(hi, W / (portrait ? 10 : 15) * 0.62))); }
  var SPPM = 52;                    // sprite resolution px / m
  var cur = { session: null, sim: null, level: null, stats: null, vis: null };
  var L = null;                     // level cache

  function sx(wx) { return (wx - view.x) * view.ppm + W * view.ax + view.ox; }
  function sy(wy) { return H * view.ay - (wy - view.y) * view.ppm + view.oy; }

  function mk(w, h) {
    var c;
    if (typeof document !== 'undefined' && document.createElement) c = document.createElement('canvas');
    else c = { getContext: function () { return null; } };
    c.width = max(1, w | 0); c.height = max(1, h | 0);
    return c;
  }
  function c2d(c) { try { return c.getContext('2d'); } catch (e) { return null; } }
  // Canvas backing stores are only returned to the browser when the GC collects the element, and
  // iOS Safari caps the total canvas memory of a page. Shrinking a canvas to 0x0 frees it at once.
  function freeCv(c) { if (c) { try { c.width = 0; c.height = 0; } catch (e) { /* ignore */ } } }
  var tilePool = [], TILE_POOL_MAX = 16;
  // a pooled canvas keeps no backing store (0x0); buildTile() sizes it again, which also resets it
  function poolTile(t) {
    var c = t && t.cv; if (!c) return;
    t.cv = null; freeCv(c);
    if (tilePool.length < TILE_POOL_MAX) tilePool.push(c);
  }
  function dropTiles() {
    if (!L) return;
    for (var k in L.tiles) poolTile(L.tiles[k]);
    L.tiles = {}; L.count = 0; L.bytes = 0; L.retryAt = 0; lastTile = null;
  }
  function tileCanvas(w, h) {
    var c = tilePool.pop();
    if (!c) return mk(w, h);
    c.width = max(1, w | 0); c.height = max(1, h | 0);
    return c;
  }

  // ------------------------------------------------------------------ pen (units = metres, y up unless noted)
  var g = null;
  var HI = 'rgba(255,255,255,0.26)', SH = 'rgba(34,14,30,0.30)';
  function Bf(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  // the painted bike: baked light and wear (art-src/bike/stock.js) over the part colours. Set while drawBike runs; without the pictures the flat pen stays
  var bPaint = null, bSkin = {}, BSK = ['tube', 'plate', 'brush', 'tyre', 'tyre_fat', 'lead', 'lithium'];
  function skinReady() {                     // asks again every time: paint.js may free a picture when memory runs short, and asking marks it as used
    var i, e, k, ok = true, P0 = mod('paint', 'art'); if (!RB.artIndex || !RB.artIndex['bike/st_tube'] || !P0) return null;
    for (i = 0; i < BSK.length; i++) { k = BSK[i]; try { e = RB.paint.art('bike/st_' + k); } catch (x) { return null; } if (!e || !e.ready || !e.img) { ok = false; continue; } if (bSkin[k] !== e) { bSkin[k] = e; bSkin.pat = undefined; } }
    return ok ? bSkin : null;
  }
  function skinBox(x, y, w, h, flip) {       // light and shade over a box; long ones get a piece of the tube strip in its own proportion
    var e, iw, ih, k, q; if (min(w, h) * bScale < 3) return false;
    if (w < h * 2 && h < w * 2) { e = bPaint.plate.img; g.save(); g.translate(x, y + h); g.scale(1, -1); g.drawImage(e, 0, 0, w, h); g.restore(); return true; }
    e = bPaint.tube.img; iw = e.naturalWidth; ih = e.naturalHeight; g.save();
    if (h > w) { g.translate(x, y); g.rotate(PI / 2); k = w; w = h; h = k; g.translate(0, -h); } else g.translate(x, y);
    q = min(iw, w / h * ih); k = (iw - q) * ((abs(x * 7.31 + w * 13.7) * 10) % 1);
    if (!flip) { g.translate(0, h); g.scale(1, -1); } g.drawImage(e, k, 0, q, ih, 0, 0, w, h); g.restore(); return true;
  }
  function skinPoly(a) {                     // strokes inside the shape, a broken light on the edges that face the sun
    var p = bPaint.pat, i, n = a.length, j, s2 = 0, dx, dy, l; if (p === undefined) { try { p = g.createPattern(bPaint.brush.img, 'repeat'); p.setTransform(new root.DOMMatrix([0.0024, 0, 0, -0.0024, 0, 0])); } catch (e) { p = null; } bPaint.pat = p; } if (!p) return;
    g.fillStyle = p; g.fill();
    for (i = 0; i < n; i += 2) { j = (i + 2) % n; s2 += a[i] * a[j + 1] - a[j] * a[i + 1]; } s2 = s2 < 0 ? -1 : 1; if (abs(s2) < 1e-9) return;
    g.strokeStyle = 'rgba(255,238,204,0.62)'; g.lineWidth = 0.011; g.lineCap = 'butt'; g.beginPath();
    for (i = 0; i < n; i += 2) { j = (i + 2) % n; dx = a[j] - a[i]; dy = a[j + 1] - a[i + 1]; l = sqrt(dx * dx + dy * dy); if (l < 0.05 || (dy * -0.5 - dx * 0.87) * s2 < l * 0.3) continue; g.moveTo(a[i] + dx * 0.08, a[i + 1] + dy * 0.08); g.lineTo(a[i] + dx * 0.55, a[i + 1] + dy * 0.55); g.moveTo(a[i] + dx * 0.64, a[i + 1] + dy * 0.64); g.lineTo(a[i] + dx * 0.86, a[i + 1] + dy * 0.86); }
    g.stroke(); g.lineCap = 'round';
  }
  function B(x, y, w, h, c, flip) {
    g.fillStyle = c; g.fillRect(x, y, w, h);
    if (bPaint && skinBox(x, y, w, h, flip)) return;
    var e = (w < h ? w : h) * 0.24; if (e > 0.03) e = 0.03;
    g.fillStyle = HI; g.fillRect(x, y + h - e, w, e);
    g.fillStyle = SH; g.fillRect(x, y, w, e);
  }
  function T(x1, y1, x2, y2, th, c) {
    var t;
    if (x2 < x1) { t = x1; x1 = x2; x2 = t; t = y1; y1 = y2; y2 = t; }
    var dx = x2 - x1, dy = y2 - y1, l = sqrt(dx * dx + dy * dy);
    if (l < 1e-4) return;
    g.save(); g.translate(x1, y1); g.rotate(atan2(dy, dx));
    B(-th * 0.3, -th / 2, l + th * 0.6, th, c, dy < -1.7 * dx);
    g.restore();
  }
  function Ci(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  function El(x, y, rx, ry, rot, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); g.fill(); }
  function Ri(x, y, r, lw, c) { if (r <= 0) return; g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); }
  function Ar(x, y, r, a0, a1, lw, c) {
    g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke();
    if (!bPaint || lw < 0.024) return; var u = max(a0, 1.25), v = min(a1, 2.9), k, w; if (v - u < 0.2) return;       // light on the upper left of a mudguard, in broken strokes
    g.lineCap = 'butt'; g.strokeStyle = 'rgba(255,232,194,0.55)'; g.lineWidth = lw * 0.2; g.beginPath(); for (k = 0; k < 3; k++) { w = u + (v - u) * [0.04, 0.5, 0.86][k]; g.moveTo(x + cos(w) * (r + lw * 0.3), y + sin(w) * (r + lw * 0.3)); g.arc(x, y, r + lw * 0.3, w, w + (v - u) * [0.4, 0.3, 0.08][k]); } g.stroke();
    g.strokeStyle = 'rgba(42,16,48,0.4)'; g.lineWidth = lw * 0.34; g.beginPath(); g.arc(x, y, r - lw * 0.3, a0, a1); g.stroke(); g.lineCap = 'round';
  }
  function Ln(a, lw, c) {
    g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(a[0], a[1]);
    for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]);
    g.stroke();
  }
  function Pg(a, c) {
    g.fillStyle = c; g.beginPath(); g.moveTo(a[0], a[1]);
    for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]);
    g.closePath(); g.fill(); if (bPaint && typeof c === 'string' && c.charAt(0) === '#') skinPoly(a);
  }
  function Hz(x, y, r, col, a) { var q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba(col, a)); q.addColorStop(0.4, rgba(col, a * 0.35)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  function Gl(x, y, w, h, c) {
    var p = (w < h ? w : h) * 0.55; if (p > 0.028) p = 0.028;
    g.fillStyle = c; g.globalAlpha = 0.28; g.fillRect(x - p, y - p, w + 2 * p, h + 2 * p);
    g.globalAlpha = 1; g.fillRect(x, y, w, h);
  }
  function Spring(x1, y1, x2, y2, wd, n, lw, c) {
    var dx = x2 - x1, dy = y2 - y1, l = sqrt(dx * dx + dy * dy) || 1e-4, ux = dx / l, uy = dy / l, i, s, t;
    g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x1, y1);
    for (i = 1; i < n * 2; i++) { t = i / (n * 2); s = (i % 2 ? 1 : -1) * wd * 0.5; g.lineTo(x1 + dx * t - uy * s, y1 + dy * t + ux * s); }
    g.lineTo(x2, y2); g.stroke();
  }
  // upright text inside a y-up coordinate system; size in local units
  function Tx(s, x, y, size, col, weight, align) {
    g.save(); g.translate(x, y); g.scale(size / 100, -size / 100);
    g.font = (weight || '800') + ' 100px ' + FONT; g.textAlign = align || 'center'; g.textBaseline = 'middle';
    g.fillStyle = col; g.fillText(s, 0, 0);
    g.restore();
  }
  function textW(s) {            // width of s at size 1 (uses current g)
    var w = 0;
    try { g.save(); g.font = '800 100px ' + FONT; var m = g.measureText(s); w = (m && typeof m.width === 'number') ? m.width / 100 : 0; g.restore(); } catch (e) { w = 0; }
    return w > 0 ? w : String(s).length * 0.6;
  }
  function withPen(c, fn) { var pg = g; g = c; try { fn(); } finally { g = pg; } }

  // ------------------------------------------------------------------ optional art modules (world 4, weather)
  // js/render-w4.js (RB.renderW4) and js/render-weather.js (RB.renderWeather) load as separate scripts. Every call goes
  // through mod(): missing module or function = false, an exception is logged once and that function switched off.
  // V is the view object handed to them (rebuilt every frame, one instance); V.kit = this file's drawing helpers.
  var V = {}, modOff = {};
  function mod(m, fn) { var o = RB[m]; return (o && typeof o[fn] === 'function' && !modOff[m + fn]) ? o : null; }
  function modErr(m, fn, e) { modOff[m + fn] = 1; if (root.console && console.error) console.error('[render] ' + m + '.' + fn, e); }
  function call4(fn, a, b, c, d, e, f) {
    var o = mod('renderW4', fn); if (!o) return false;
    var id = fn + (typeof b === 'string' ? ':' + b : '');         // one broken part or deco kind must not take the others with it
    if (modOff['renderW4' + id]) return false;
    try { return o[fn](a, b, c, d, e, f) || false; } catch (x) { modErr('renderW4', id, x); return false; }
  }
  function drawWeather(layer) {
    var o = mod('renderWeather', 'draw'); if (!o) return;
    ctx.save();
    try { o.draw(ctx, layer, V); } catch (x) { modErr('renderWeather', 'draw', x); }
    ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  // how much of the sun the weather leaves (1 = clear)
  function sunLeft() { var o = mod('renderWeather', 'sun'), v = o ? +o.sun() : 1; return isFinite(v) ? clamp(v, 0, 1) : 1; }
  // lightning comes from one source: in a weather storm js/render-weather.js draws the bolt, this file only lights up the dark
  function weatherStorm() { var w = RB.weather && RB.weather.state; return w && w.type === 'storm' && mod('renderWeather', 'draw') ? w : null; }
  function w4Theme(def) { return def && def.world === 4 ? (call4('theme', def) || null) : null; }
  function fillView(st, dt) {
    V.W = W; V.H = H; V.DPR = DPR; V.portrait = portrait; V.ppm = view.ppm; V.x = view.x; V.y = view.y; V.ax = view.ax; V.ay = view.ay;
    V.clock = clock; V.t = clock; V.dt = dt; V.frame = frameNo; V.state = st; V.wind = wind; V.lights = nLights;
    V.q = gov.q; V.rx = RX; V.ry = RY; V.phone = onPhone(); V.level = L.level; V.def = L.def; V.P = L.P; V.theme = L.w4 ? L.def.theme : L.theme; V.night = L.night; V.under = L.under; V.sky = L.sky; V.w4 = L.w4;
    V.wx0 = view.x - (W * view.ax + view.ox) / view.ppm; V.wx1 = V.wx0 + W / view.ppm; V.tunnelK = tunnelK;
  }

  // ------------------------------------------------------------------ level cache + ground lookup
  var TILE = 8, DEPTH = 7, PADX = 7;
  function samePts(a, b) { if (!a || !b || a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) return false; return true; }
  function sameRoad(a, b) {
    var i, p = a && a.chunks, q = b && b.chunks; if (!p || !q || p.length !== q.length) return false;
    for (i = 0; i < p.length; i++) if (!samePts(p[i].pts, q[i].pts)) return false;
    p = a.solids || []; q = b.solids || []; if (p.length !== q.length) return false;
    for (i = 0; i < p.length; i++) if (p[i].kind !== q[i].kind || !samePts(p[i].poly, q[i].poly)) return false;
    return true;
  }
  function setLevel(level) {
    var def = (level && level.def) || {}, P = palOf(def), keepT = null, tp = texPpm(32, 54);
    if (L && !artWait && L.count && L.def === def && L.tppm === tp && sameRoad(L.level, level)) { keepT = { t: L.tiles, n: L.count, b: L.bytes }; L.tiles = {}; L.count = L.bytes = 0; }      // the same stage again: its ground is still there
    dropTiles();
    L = {
      level: level, def: def, P: P, tiles: keepT ? keepT.t : {}, count: keepT ? keepT.n : 0, bytes: keepT ? keepT.b : 0, retryAt: 0, seed: (def.seed | 0) || 1, ci: 0,
      tppm: texPpm(32, 54),
      deep: mix(mix(P.ground, P.rock, 0.55), '#0c0503', 0.56),
      g3: mix(mix(P.ground, P.rock, 0.5), '#1a0c05', 0.42),
      g2: mix(P.ground, P.rock, 0.42),
      g1: P.ground, stA: mix(P.ground, '#f2dfb4', 0.32), stB: mix(mix(P.ground, P.rock, 0.5), '#2a160b', 0.12), soil: rgba(mix(P.ground, '#4a1c24', 0.5), 0.42)
    };
    var th = themeOf(def), tags = sceneTags(def), txt = (String(def.id || '') + ' ' + String((def.name && def.name.it) || '')).toLowerCase();
    L.theme = th; L.night = th === 'night'; L.under = !!UNDER_TH[th]; L.trip = def.kind === 'trip'; L.tags = tags; L.props = {}; L.ceils = []; L.off = undefined;
    L.stormy = th === 'storm' || !!(def.boss && /tempesta/.test(String(def.boss.type)));
    L.caveAbove = /catacomb|tunnel|cave|grott|sotterr|ipoge|hypog/.test(txt);
    L.cave = mix(mix(P.rock, P.ground, 0.2), '#070403', 0.8); L.mouth = null;
    L.pDrum = ({ night: 0.5, storm: 0.3, desert: 0.25, harbour: 0.2, city: 0.14 }[th] || 0.08) + (tags.fire ? 0.14 : 0); L.pFlag = L.under ? 0.04 : 0.3;
    L.ember = ({ storm: 6, desert: 3, night: 2 }[th] || 0) + (tags.fire ? 2.5 : 0);
    L.dry = th === 'desert' || th === 'storm' || th === 'temple' || th === 'cliffs' || L.trip;
    L.windCol = L.night ? '#cfe0ff' : mix(P.groundTop, '#ffffff', 0.5);
    // world 4: RB.renderW4.theme(def) may set {night, ember, pDrum, pFlag, dry, windCol, deep, cave, grade}
    L.w4 = w4Theme(def);
    L.sand = (def.world && def.world !== 1) || L.under ? 0 : L.stormy || th === 'desert' ? 1 : L.night ? 0.35 : 0.6;
    if (L.w4) for (var wk in { night: 1, ember: 1, pDrum: 1, pFlag: 1, dry: 1, windCol: 1, deep: 1, cave: 1 }) if (L.w4[wk] !== undefined) L[wk] = L.w4[wk];
    L.sky = !!SKY_TH[th]; L.arcaDeck = th === 'arca'; L.rain = false; L.cloudY = null; L.bridges = null;
    if (L.sky) {
      var sp3 = skyPal(def, P);
      L.stormy = L.stormy || th === 'tempesta' || !!def.storm; L.rain = th === 'tempesta' || !!def.storm;
      L.pDrum = L.arcaDeck ? 0.16 : 0.03; L.pFlag = 0.22; L.ember = L.arcaDeck ? 1.5 : 0; L.dry = false;
      L.cloud = sp3.cloud; L.cloudDark = sp3.cloudDark; L.cloudY = skyCloudY(level);
      if (L.arcaDeck) { L.deep = mix(mix(P.rock, '#4a2a1a', 0.5), '#120806', 0.45); L.deepLo = mix(L.deep, '#0a0504', 0.4); L.rim = '#8a4a26'; L.rootC = '#2b2d31'; }
      else { L.deep = mix(mix(P.ground, P.rock, 0.6), '#1a0d08', 0.42); L.deepLo = mix(L.deep, sp3.cloudDark, 0.35); L.rim = mix(P.rock, '#000000', 0.3); L.rootC = mix(P.rock, '#2a1a10', 0.5); }
      if (L.rain) L.windCol = '#dfe8f5';
    }
    resetSprites(true);
    findCeilings(level);
    wantArt(level); prepGrade(L.def, L.night);
  }
  // solids that hang over the road (catacombs, tunnels): explicit kinds, or anything wide floating >= 1.5 m above the ground
  var NOT_CEIL = { bridge: 1, ramp: 1, stairs: 1, car_wreck: 1 };
  var TUN_STY = { gate: 1, fort: 1, cave: 1, catacomb: 1, hangar: 1 };
  function tunnelStyle(level, x, kind) {
    var f = level.features || [], i, st;
    for (i = 0; i < f.length; i++) if (f[i].type === 'tunnel' && x >= f[i].x0 - 0.5 && x <= f[i].x1 + 0.5) { st = String(f[i].style || ''); if (TUN_STY[st]) return st; }
    if (L.arcaDeck || L.theme === 'tempesta') return 'hangar';
    return kind === 'wall' && !L.under ? 'fort' : 'cave';
  }
  function findCeilings(level) {
    var sol = level.solids || [], i, s, bb, gy, k, raw = [], named, c, out = [];
    for (i = 0; i < sol.length; i++) {
      s = sol[i]; if (!s || !s.poly || s.poly.length < 3) continue;
      bb = s._bb || (s._bb = polyBox(s.poly)); k = String(s.kind || '');
      named = s.ceiling === true || /ceil|roof|tunnel|catacomb|cave|vault/.test(k);
      s._ceil = false;
      if (!named) {
        if (NOT_CEIL[k] || s.flush || bb.x1 - bb.x0 < 2.5) continue;
        gy = groundY((bb.x0 + bb.x1) / 2); if (gy == null) gy = groundY(bb.x0 + 0.3); if (gy == null) gy = groundY(bb.x1 - 0.3);
        if (gy == null || bb.y0 - gy < 1.5) continue;
      }
      s._ceil = true;
      // the roof line: the middle of the slab at its left and right end (the interior is filled up to there, hidden
      // behind the slab itself, so no strip of sky shows between the back wall and an uneven underside)
      var la = 1e9, lb = -1e9, ra = 1e9, rb = -1e9, v, q;
      for (v = 0; v < s.poly.length; v++) {
        q = s.poly[v];
        if (q[0] < bb.x0 + 0.25) { la = min(la, q[1]); lb = max(lb, q[1]); }
        if (q[0] > bb.x1 - 0.25) { ra = min(ra, q[1]); rb = max(rb, q[1]); }
      }
      if (la > lb) { la = bb.y0; lb = bb.y1; } if (ra > rb) { ra = bb.y0; rb = bb.y1; }
      raw.push({ x0: bb.x0, x1: bb.x1, y0: bb.y0, y1: bb.y1, named: named, top: [[bb.x0, (la + lb) / 2], [bb.x1, (ra + rb) / 2]],
        roof: [[bb.x0, lb], [bb.x1, rb]], low: [[bb.x0, la], [bb.x1, ra]], sty: (s._sty = tunnelStyle(level, (bb.x0 + bb.x1) / 2, k)) });
    }
    raw.sort(function (a, b) { return a.x0 - b.x0; });
    for (i = 0; i < raw.length; i++) {
      c = out[out.length - 1];
      if (c && raw[i].x0 <= c.x1 + 0.8) { c.x1 = max(c.x1, raw[i].x1); c.y0 = min(c.y0, raw[i].y0); c.y1 = max(c.y1, raw[i].y1); c.named = c.named || raw[i].named; c.top = c.top.concat(raw[i].top); c.roof = c.roof.concat(raw[i].roof); c.low = c.low.concat(raw[i].low); }
      else out.push(raw[i]);
    }
    L.ceils = out;
  }
  function inTunnel(x) {
    var c = L && L.ceils, i;
    if (!c) return false;
    for (i = 0; i < c.length; i++) if (x >= c[i].x0 && x <= c[i].x1) return true;
    return false;
  }
  function interp(p, x) {
    var n = p.length;
    if (n < 2 || x < p[0][0] || x > p[n - 1][0]) return null;
    var lo = 0, hi = n - 1, m;
    while (hi - lo > 1) { m = (lo + hi) >> 1; if (p[m][0] <= x) lo = m; else hi = m; }
    var a = p[lo], b = p[hi], d = b[0] - a[0];
    return d > 1e-9 ? a[1] + (b[1] - a[1]) * (x - a[0]) / d : a[1];
  }
  function groundY(x) {
    if (!L || !L.level) return null;
    var ch = L.level.chunks; if (!ch) return null;
    var n = ch.length, k, i, p, y;
    for (k = 0; k < n; k++) {
      i = (L.ci + k) % n; p = ch[i] && ch[i].pts;
      if (!p || p.length < 2) continue;
      if (x >= p[0][0] && x <= p[p.length - 1][0]) { y = interp(p, x); if (y != null) { L.ci = i; return y; } }
    }
    return null;
  }
  function groundAng(x) {
    var a = groundY(x - 0.4), b = groundY(x + 0.4);
    if (a == null || b == null) return 0;
    return atan2(b - a, 0.8);
  }
  // ---- grounding of things that stand on the terrain: sample the ground under the whole footprint
  // (both ends, the middle and, for wide ones, the quarter points). Results land in GF (no allocations).
  // Returns false when there is no ground under the middle nor under either end.
  var GF = { l: 0, m: 0, r: 0, lo: 0, hi: 0, edge: false };
  function footprint(x0, x1) {
    var xm = (x0 + x1) / 2, a = groundY(x0), m = groundY(xm), b = groundY(x1), q, lo, hi;
    GF.edge = a == null || b == null;
    if (m == null) m = a != null ? (b != null ? (a + b) / 2 : a) : b;
    if (m == null) return false;
    if (a == null) a = m; if (b == null) b = m;
    lo = min(a, m, b); hi = max(a, m, b);
    if (x1 - x0 > 3) {
      q = groundY((x0 + xm) / 2); if (q != null) { if (q < lo) lo = q; if (q > hi) hi = q; }
      q = groundY((xm + x1) / 2); if (q != null) { if (q < lo) lo = q; if (q > hi) hi = q; }
    }
    GF.l = a; GF.m = m; GF.r = b; GF.lo = lo; GF.hi = hi;
    return true;
  }
  // Maltese limestone block plinth from top down to bot (world m) between x0 and x1: staggered ashlar
  // courses, a lighter cap ledge, a shadow line under the building. Joints are anchored in world space.
  function plinthCols() {
    if (L.stone) return;
    var c = mix(mix(L.P.ground, L.P.rock, 0.25), '#ecd9ae', 0.38);
    L.stone = c; L.stoneJ = shade(c, -0.3); L.stoneHi = shade(c, 0.18); L.stoneLo = shade(c, -0.14);
  }
  function drawPlinth(x0, x1, top, bot, seed) {
    var p = view.ppm, X0 = sx(x0), X1 = sx(x1), Yt = sy(top), Yb = sy(bot), ch = 0.45 * p, lw = max(1, 0.035 * p), y, row, xx, bw, k;
    if (Yb - Yt < 1 || X1 < -2 || X0 > W + 2) return;
    plinthCols();
    if (Yb > H + 2) Yb = H + 2;
    if (stoneArt(x0, x1, top, bot, 1)) return;
    ctx.fillStyle = L.stone; ctx.fillRect(X0, Yt, X1 - X0, Yb - Yt);
    ctx.fillStyle = L.stoneLo; ctx.fillRect(X1 - 0.18 * p, Yt, 0.18 * p, Yb - Yt);
    ctx.fillStyle = L.stoneJ;
    for (y = Yt + ch, row = 1; y < Yb; y += ch, row++) ctx.fillRect(X0, y, X1 - X0, lw);
    for (y = Yt, row = 0; y < Yb && row < 40; y += ch, row++) {
      xx = x0 + (row & 1 ? 0.45 : 0) + hash(row, seed) * 0.3;
      for (k = 0; xx < x1 - 0.2 && k < 40; k++) { bw = 0.75 + hash(k + row * 7, seed + 3) * 0.5; xx += bw; if (xx < x1 - 0.2) ctx.fillRect(sx(xx), y, lw, min(ch, Yb - y)); }
    }
    ctx.fillStyle = L.stoneHi; ctx.fillRect(X0 - 0.07 * p, Yt - 0.05 * p, X1 - X0 + 0.14 * p, max(1, 0.13 * p));
    ctx.fillStyle = 'rgba(30,16,6,0.28)'; ctx.fillRect(X0, Yt + 0.08 * p, X1 - X0, max(1, 0.1 * p));
  }

  // ------------------------------------------------------------------ terrain tiles
  function polyBox(poly) {
    var b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }, i;
    for (i = 0; i < poly.length; i++) {
      if (poly[i][0] < b.x0) b.x0 = poly[i][0]; if (poly[i][0] > b.x1) b.x1 = poly[i][0];
      if (poly[i][1] < b.y0) b.y0 = poly[i][1]; if (poly[i][1] > b.y1) b.y1 = poly[i][1];
    }
    return b;
  }
  function buildTile(i) {
    var lev = L.level, x0 = i * TILE, x1 = x0 + TILE, segs = [], gmin = Infinity, gmax = -Infinity,
      chunks = lev.chunks || [], solids = lev.solids || [], sl = [], smin = Infinity, smax = -Infinity, k, j, p, pts, px, y, n, bb;
    for (k = 0; k < chunks.length; k++) {
      p = chunks[k] && chunks[k].pts; if (!p || p.length < 2) continue; n = p.length;
      if (p[0][0] >= x1 || p[n - 1][0] <= x0) continue;
      pts = [];
      for (j = 0; j < n; j++) {
        px = p[j][0];
        if (px < x0 - PADX) { if (j + 1 < n && p[j + 1][0] >= x0 - PADX) pts.push(p[j]); continue; }
        pts.push(p[j]);
        if (px >= x0 && px <= x1) { if (p[j][1] < gmin) gmin = p[j][1]; if (p[j][1] > gmax) gmax = p[j][1]; }
        if (px > x1 + PADX) break;
      }
      if (pts.length < 2) continue;
      var a = max(x0, p[0][0]), b = min(x1, p[n - 1][0]);
      y = interp(p, a); if (y != null) { if (y < gmin) gmin = y; if (y > gmax) gmax = y; }
      y = interp(p, b); if (y != null) { if (y < gmin) gmin = y; if (y > gmax) gmax = y; }
      segs.push({ pts: pts, src: p, capL: p[0][0] > x0 - PADX, capR: p[n - 1][0] < x1 + PADX, a: a, b: b });
    }
    for (k = 0; k < solids.length; k++) {
      p = solids[k] && solids[k].poly; if (!p || p.length < 3) continue;
      bb = solids[k]._bb || (solids[k]._bb = polyBox(p));
      if (bb.x1 <= x0 || bb.x0 >= x1) continue;
      sl.push(solids[k]);
      if (bb.y0 < smin) smin = bb.y0; if (bb.y1 > smax) smax = bb.y1;
    }
    if (!segs.length && !sl.length) return { empty: true };
    if (gmin === Infinity && segs.length) { gmin = 0; gmax = 0; }
    var yTop = max(gmax, smax) + 0.6, yBot;
    if (segs.length) {
      yBot = gmin - DEPTH;
      if (typeof lev.killY === 'number' && lev.killY - 6 > yBot && lev.killY - 6 < gmin - 2) yBot = lev.killY - 6;
      if (smin - 0.3 < yBot) yBot = smin - 0.3;
    } else yBot = smin - 0.3;
    if (yTop - yBot < 1) yBot = yTop - 1;
    var ppm = L.tppm, hM = yTop - yBot;
    if (hM * ppm > 1400) ppm = 1400 / hM;
    var cw = max(8, ceil(TILE * ppm)), chh = max(8, ceil(hM * ppm));
    var can = tileCanvas(cw, chh), c = c2d(can);
    // no context = out of canvas memory, not an empty tile: give the canvas back and let the caller retry
    if (!c) { poolTile({ cv: can }); return null; }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.setTransform(cw / TILE, 0, 0, -chh / hM, -x0 * cw / TILE, yTop * chh / hM);
    for (k = 0; k < segs.length; k++) paintGround(c, segs[k], yBot, x0, x1);
    for (k = 0; k < sl.length; k++) paintSolid(c, sl[k]);
    var spans = [];
    for (k = 0; k < segs.length; k++) spans.push([segs[k].a, segs[k].b]);
    return { cv: can, x0: x0, yTop: yTop, yBot: yBot, spans: spans };
  }

  // painted beds of limestone: a baked picture of light and shade over the ground colours of the level, sinking into the dark further down
  function limeBeds(c, e, p, yBot, x0, x1) {
    var w = e.w / 40, h = e.h / 40, X, Y, k, q, n = p.length, top = -Infinity;
    for (q = 0; q < n; q++) if (p[q][1] > top) top = p[q][1];
    c.save(); c.scale(1, -1); c.imageSmoothingQuality = 'high'; c.globalAlpha = L.under ? 0.7 : 0.88;
    for (Y = floor(yBot / h) * h; Y < top; Y += h) for (X = floor(x0 / w) * w; X < x1; X += w) c.drawImage(e.img, X, -(Y + h), w, h);
    c.restore(); c.fillStyle = L.deep;
    for (k = 0; k < 7; k++) {
      var d = 2.3 + k * 0.62; c.globalAlpha = 0.2; c.beginPath(); c.moveTo(p[0][0], p[0][1] - d);
      for (q = 1; q < n; q++) c.lineTo(p[q][0], p[q][1] - d - 0.3 * hash(floor(p[q][0] / 1.3), k + 90)); c.lineTo(p[n - 1][0], yBot - 3); c.lineTo(p[0][0], yBot - 3); c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
  }
  function paintGround(c, seg, yBot, x0, x1) {
    if (L.w4 && call4('ground', c, seg, yBot, x0, x1, L)) return;
    if (L.arcaDeck) { paintDeck(c, seg, yBot, x0, x1); return; }
    var p = seg.pts, P = L.P, n = p.length, i, k, m, y, x, gy, seed = L.seed;
    function path() { c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (var q = 1; q < n; q++) c.lineTo(p[q][0], p[q][1]); }
    function stroke(lw, col) { c.lineWidth = lw; c.strokeStyle = col; path(); c.stroke(); }
    c.save();
    path(); if (L.sky) skyUnderPath(c, seg, yBot); else { c.lineTo(p[n - 1][0], yBot - 2); c.lineTo(p[0][0], yBot - 2); } c.closePath(); c.clip();
    c.fillStyle = L.deep; c.fillRect(x0 - 1, yBot - 2, TILE + 2, 400);
    c.lineJoin = 'round'; c.lineCap = 'butt';
    // depth: warm limestone at the top sinking into the dark, in soft steps
    for (k = 0; k < 12; k++) stroke(12.4 - k * 0.85, k < 5 ? mix(L.deep, L.g3, (k + 1) / 5) : k < 9 ? mix(L.g3, L.g2, (k - 4) / 4) : mix(L.g2, L.g1, (k - 8) / 3));
    // painted earth: strokes that follow the road, light ochre on top, burnt orange, umber and plum below, ragged borders between the tones
    var tones = [[shade(L.g1, 0.22), mix(L.g1, '#ffd58a', 0.35), L.g1, mix(L.g1, '#b8562a', 0.25)], [L.g1, mix(L.g1, '#a8502a', 0.35), L.g2, mix(L.g1, '#ffd58a', 0.18)],
      [L.g2, mix(L.g2, '#7a3228', 0.35), mix(L.g2, '#4a2140', 0.3), mix(L.g1, L.g2, 0.5)], [L.g3, mix(L.g3, '#3a1838', 0.4), mix(L.g2, '#4a2140', 0.4), L.deep]], sl;
    for (k = 15; k >= 0; k--) {
      var dp = 0.2 + k * 0.42, tn = tones[min(3, floor((dp + 0.25) / 1.45))];
      for (m = floor((x0 - 3) / 1.05); m * 1.05 < x1 + 1; m++) {
        var hk = m * 57 + k * 13 + seed; if (hash(hk, 3) > 0.86) continue;
        x = m * 1.05 + hash(hk, 4) * 1.0; gy = interp(seg.src, x); if (gy == null) continue; y = interp(seg.src, x + 1.2); sl = y == null ? 0 : atan2(y - gy, 1.2);
        c.fillStyle = tn[(hash(hk, 5) * 4) | 0]; c.globalAlpha = 0.34 + 0.34 * hash(hk, 6);
        bru(c, x, gy - dp + (hash(hk, 7) - 0.5) * 0.36, sl + (hash(hk, 8) - 0.5) * 0.16, 1.1 + 1.7 * hash(hk, 9), 0.2 + 0.3 * hash(hk, 10), hk);
      }
    }
    artFor = 'tile'; var lm = wart('tile_lime'); artFor = null;
    if (lm) limeBeds(c, lm, p, yBot, x0, x1); else {
    // hard light planes under the crust: slanting facets of sunlit earth, the plum shadow beside them
    for (m = floor((x0 - 2.5) / 2.1); m * 2.1 < x1 + 1; m++) {
      var hf = hash(m, seed + 61); if (hf > 0.72) continue;
      x = m * 2.1 + hash(m, seed + 62) * 1.4; gy = interp(seg.src, x); y = interp(seg.src, x + 1.5); if (gy == null || y == null) continue; k = 0.5 + hf * 1.7;
      c.globalAlpha = 0.3; c.fillStyle = mix(P.groundTop, L.g1, 0.4); c.beginPath(); c.moveTo(x, gy); c.lineTo(x + 1.5, y); c.lineTo(x + 1.05, y - k * 0.55); c.lineTo(x + 0.8, y - k * 0.5); c.lineTo(x + 0.45, gy - k); c.lineTo(x + 0.22, gy - k * 0.62); c.closePath(); c.fill();
      c.globalAlpha = 0.26; c.fillStyle = mix(L.g2, '#4a2140', 0.5); c.beginPath(); c.moveTo(x, gy); c.lineTo(x + 0.22, gy - k * 0.62); c.lineTo(x + 0.45, gy - k); c.lineTo(x - 0.1, gy - k * 0.9); c.lineTo(x - 0.5, gy - k * 0.35); c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
    // a few hewn beds of limestone, hand-drawn
    var top = -Infinity; for (i = 0; i < n; i++) if (p[i][1] > top) top = p[i][1];
    for (k = floor(yBot / 0.95); k * 0.95 < top; k++) for (m = floor((x0 - 3) / 2.6); m * 2.6 < x1 + 1; m++) {
      if (hash(m + 91, k + seed) > 0.42) continue;
      y = k * 0.95 + (hash(k, seed) - 0.5) * 0.4; x = m * 2.6 + hash(m, k + seed) * 2;
      c.fillStyle = 'rgba(58,24,40,0.26)'; bru(c, x, y, 0.01, 2.2 + hash(m, k) * 1.6, 0.07, m * 7 + k); c.fillStyle = 'rgba(255,232,184,0.16)'; bru(c, x + 0.1, y - 0.07, 0.01, 1.8 + hash(m, k) * 1.2, 0.05, m * 7 + k + 1);
    }
    // cracks from the surface
    c.lineJoin = 'miter';
    for (m = floor((x0 - 2) / 4); m * 4 < x1 + 2; m++) {
      if (hash(m, seed + 5) > 0.62) continue;
      x = m * 4 + hash(m, seed + 11) * 4; gy = interp(seg.src, x); if (gy == null) continue;
      c.beginPath(); c.moveTo(x, gy); y = gy;
      for (k = 0; k < 5; k++) { x += (hash(m * 7 + k, seed + 13) - 0.5) * 0.55; y -= 0.22 + hash(m * 5 + k, seed + 17) * 0.36; c.lineTo(x, y); }
      c.lineWidth = 0.035; c.strokeStyle = 'rgba(48,22,8,0.42)'; c.stroke();
    }
    // stones bedded in the soil: warm light on the crown, a shadow under the belly
    for (m = floor((x0 - 1.5) / 0.9); m * 0.9 < x1 + 1.5; m++) {
      var hp = hash(m, seed + 23); if (hp > 0.62) continue;
      x = m * 0.9 + hash(m, seed + 29) * 0.8; gy = interp(seg.src, x); if (gy == null) continue;
      var rs = 0.07 + hash(m, seed + 37) * (hp < 0.12 ? 0.42 : 0.16), ry = rs * (0.55 + hash(m, seed + 38) * 0.25); y = gy - 0.42 - ry - hash(m, seed + 31) * 2.9;
      k = (hp * 97) | 0;
      c.fillStyle = 'rgba(48,18,36,0.4)'; c.beginPath(); blob(c, x - 0.03, y - 0.05, rs * 1.08, ry * 1.12, k); c.fill();
      c.fillStyle = hp < 0.3 ? L.stA : L.stB; c.beginPath(); blob(c, x, y, rs, ry, k); c.fill();
      if (rs > 0.13) { c.fillStyle = 'rgba(74,33,64,0.34)'; c.beginPath(); c.moveTo(x + rs * 0.85, y); c.lineTo(x + rs * 0.1, y - ry * 0.05); c.lineTo(x - rs * 0.25, y - ry * 0.9); c.lineTo(x + rs * 0.5, y - ry * 0.85); c.closePath(); c.fill(); }
      c.fillStyle = 'rgba(255,240,205,0.36)'; c.beginPath(); c.moveTo(x + rs * 0.2, y + ry * 0.2); c.lineTo(x - rs * 0.1, y + ry * 0.85); c.lineTo(x - rs * 0.72, y + ry * 0.55); c.lineTo(x - rs * 0.5, y + ry * 0.12); c.closePath(); c.fill();
    }
    // shells and fossils, now and then
    c.lineWidth = 0.03; c.strokeStyle = 'rgba(255,236,196,0.34)';
    for (m = floor((x0 - 1) / 6.5); m * 6.5 < x1 + 1; m++) {
      if (hash(m, seed + 47) > 0.5) continue;
      x = m * 6.5 + hash(m, seed + 48) * 5.5; gy = interp(seg.src, x); if (gy == null) continue; y = gy - 1.1 - hash(m, seed + 49) * 1.6;
      c.beginPath(); for (k = 0; k <= 16; k++) { var fa = k * 0.62, fr = 0.02 + k * 0.011; if (k) c.lineTo(x + cos(fa) * fr, y + sin(fa) * fr); else c.moveTo(x + fr, y); } c.stroke();
    }
    }
    c.lineJoin = 'round';
    // the soil: a dark damp band with a ragged lower edge, the trodden crust on top of it
    stroke(0.95, 'rgba(34,14,30,0.13)');
    c.fillStyle = L.soil;
    for (m = floor((x0 - 1) / 0.55); m * 0.55 < x1 + 1; m++) {
      x = m * 0.55; gy = interp(seg.src, x); if (gy == null) continue; k = 0.2 + hash(m, seed + 53) * 0.34;
      bru(c, x, gy + 0.05, -PI / 2 + (hash(m, seed + 55) - 0.5) * 1.1, 0.25 + k * 1.7, 0.34 + 0.4 * hash(m, seed + 56), m + seed); if (m % 2) bru(c, x - 0.3, gy - 0.12, 0.04, 1.3, 0.3, m * 3 + seed);
      if (hash(m, seed + 54) < 0.16 && !L.under) { c.lineWidth = 0.028; c.strokeStyle = 'rgba(52,28,12,0.5)'; c.beginPath(); c.moveTo(x, gy - 0.2); c.quadraticCurveTo(x + 0.12, gy - 0.6, x - 0.04 + hash(m, 3) * 0.2, gy - 0.9 - hash(m, 4) * 0.4); c.stroke(); }
    }
    stroke(0.32, P.groundTop);
    // the crust: broken strokes of light instead of one even line
    for (m = floor((x0 - 2) / 0.62); m * 0.62 < x1 + 0.5; m++) {
      x = m * 0.62 + hash(m, seed + 71) * 0.4; gy = interp(seg.src, x); y = interp(seg.src, x + 0.7); if (gy == null || y == null) continue;
      k = hash(m, seed + 72); c.globalAlpha = 0.8; c.fillStyle = k < 0.5 ? shade(P.groundTop, 0.5) : k < 0.8 ? shade(P.groundTop, 0.22) : mix(P.groundTop, '#b8562a', 0.35);
      bru(c, x, gy - 0.03 - (k > 0.5 ? 0.09 : 0), atan2(y - gy, 0.7), 0.7 + k * 0.9, k < 0.5 ? 0.09 : 0.12, m * 3 + seed);
    }
    c.globalAlpha = 1;
    // cliff faces at chunk ends
    if (seg.capL) { x = seg.src[0][0]; c.fillStyle = 'rgba(34,14,30,0.14)'; c.fillRect(x, yBot - 2, 0.9, 400); c.fillStyle = 'rgba(34,14,30,0.2)'; c.fillRect(x, yBot - 2, 0.3, 400); }
    if (seg.capR) { x = seg.src[seg.src.length - 1][0]; c.fillStyle = 'rgba(34,14,30,0.14)'; c.fillRect(x - 0.9, yBot - 2, 0.9, 400); c.fillStyle = 'rgba(34,14,30,0.2)'; c.fillRect(x - 0.3, yBot - 2, 0.3, 400); }
    c.restore();
    if (L.sand) for (m = floor((x0 - 9) / 7.3); m * 7.3 < x1 + 1; m++) {
      if (hash(m, seed + 81) > 0.35 + L.sand * 0.4) continue;
      x = m * 7.3 + hash(m, seed + 82) * 4; k = 2.4 + hash(m, seed + 83) * 4; if (inTunnel(x + k * 0.5)) continue;
      var hs = 0.09 + 0.1 * hash(m, seed + 84), si, sj, sw = shade(mix(P.groundTop, '#f3d08c', 0.5), 0.12);
      for (sj = 0; sj < 3; sj++) {            // low drift: lee shadow, body, sunlit crest
        c.fillStyle = sj === 0 ? mix(sw, '#8a4a3c', 0.45) : sj === 1 ? sw : shade(sw, 0.4); c.globalAlpha = sj === 0 ? 0.6 : 0.95; c.beginPath();
        for (si = 0; si <= 8; si++) { i = si / 8; gy = interp(seg.src, x + k * i); if (gy == null) break; y = gy + hs * Math.pow(sin(PI * Math.pow(i, 0.7)), 1.3) * (sj === 2 ? 1 : sj ? 0.97 : 1.05) - (sj ? 0.0 : 0.05); if (si) c.lineTo(x + k * i, y); else c.moveTo(x, y - 0.02); }
        if (si < 9) continue;
        for (si = 8; si >= 0; si--) { i = si / 8; gy = interp(seg.src, x + k * i); c.lineTo(x + k * i, gy + (sj === 2 ? hs * Math.pow(sin(PI * Math.pow(i, 0.7)), 1.3) - 0.035 * (0.4 + hash(si, m)) : -0.1 - 0.05 * hash(si, m + 3))); }
        c.closePath(); c.fill();
      }
      c.globalAlpha = 1;
    }
    // dry scrub tufts on top
    // (grass, thyme with purple tips, loose stones; underground and in halls only stones)
    var tuft = mix(P.groundTop, '#56682c', 0.6), tuftD = shade(tuft, -0.25), bare = L.under;
    for (m = floor(x0 / 1.15); m * 1.15 < x1; m++) {
      k = hash(m, seed + 41); if (k > 0.52) continue;
      x = m * 1.15 + hash(m, seed + 43) * 0.95; if (x < x0 + 0.3 || x > x1 - 0.3) continue; gy = interp(seg.src, x); if (gy == null) continue;
      if (k < 0.14 || bare || inTunnel(x)) {
        k = 0.05 + hash(m, seed + 44) * 0.07; c.fillStyle = L.stB; c.beginPath(); c.ellipse(x, gy + k * 0.4, k * 1.5, k, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,240,205,0.35)'; c.fillRect(x - k * 0.7, gy + k * 0.85, k * 1.2, 0.025);
        continue;
      }
      var th2 = 0.12 + hash(m, seed + 45) * (L.dry ? 0.12 : 0.2), nb = 5, b2;
      for (b2 = 0; b2 < nb; b2++) {
        var bx = x + (b2 - 2) * 0.05, ln = (b2 - 2) * 0.05 + (hash(m, b2) - 0.5) * 0.05, bh = th2 * (1.15 - abs(b2 - 2) * 0.2);
        c.fillStyle = b2 % 2 ? tuftD : tuft; c.beginPath(); c.moveTo(bx - 0.03, gy - 0.03); c.lineTo(bx + ln, gy + bh); c.lineTo(bx + 0.035, gy - 0.03); c.closePath(); c.fill();
      }
      if (k > 0.46 && !L.dry) { c.fillStyle = hash(m, 5) < 0.5 ? '#a26ac0' : '#e8c84a'; c.beginPath(); c.arc(x - 0.06, gy + th2 * 1.05, 0.035, 0, TAU); c.arc(x + 0.07, gy + th2 * 0.9, 0.03, 0, TAU); c.fill(); }
    }
  }

  // ---- gates, forts, hangars, caves: the slabs over the road (tile space, metres, y up). The masonry and the rock
  // bands are aligned to the world, so slab, facade and end towers read as one building.
  var MAS = 6;                                   // pattern period (m)
  function pmod(a, n) { a %= n; return a < 0 ? a + n : a; }
  function masonry(c, x0, x1, y0, y1, base) {
    var k, m, y, x, off, h, w, ch = 0.5, hi = shade(base, 0.16), lo = shade(base, -0.13), j = shade(base, -0.34);
    c.fillStyle = base; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (k = floor(y0 / ch); k * ch < y1; k++) {
      y = k * ch; off = pmod(k, 2) * 0.5;
      for (m = floor((x0 - off) / 1) - 1; m + off < x1; m++) {
        x = m + off; h = hash(pmod(m, MAS), pmod(k, 12) + 311); w = 1;
        if (h < 0.3) { c.fillStyle = h < 0.12 ? hi : lo; c.globalAlpha = 0.55; c.fillRect(x, y, w, ch); c.globalAlpha = 1; }
        c.fillStyle = j; c.globalAlpha = 0.55; c.fillRect(x, y, 0.035, ch); c.globalAlpha = 0.4; c.fillStyle = hi; c.fillRect(x + 0.035, y + ch - 0.06, w - 0.05, 0.03); c.globalAlpha = 1;
        if (h > 0.9) { c.fillStyle = 'rgba(60,30,10,0.2)'; c.fillRect(x + 0.2, y + 0.12, 0.3, 0.1); }
      }
      c.fillStyle = j; c.globalAlpha = 0.6; c.fillRect(x0, y, x1 - x0, 0.035); c.globalAlpha = 1;
    }
  }
  function rockFace(c, x0, x1, y0, y1, base, seed) {
    var k, m, x, y, h, w, hh, lo = shade(base, -0.2), hi = shade(base, 0.12);
    c.fillStyle = base; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (k = floor(y0 / 0.9) - 1; k * 0.9 < y1; k++) for (m = floor(x0 / 1.5) - 1; m * 1.5 < x1; m++) {
      h = hash(pmod(m, 8), pmod(k, 8) + seed); if (h > 0.72) continue;
      x = m * 1.5 + h * 1.2; y = k * 0.9 + hash(pmod(m, 8) + 9, pmod(k, 8) + seed) * 0.7; w = 0.7 + h * 1.3; hh = 0.35 + hash(pmod(m, 8) + 5, pmod(k, 8) + seed) * 0.5;
      c.fillStyle = h < 0.36 ? hi : lo; c.globalAlpha = 0.5;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * 0.3, y + hh); c.lineTo(x + w * 0.85, y + hh * 0.8); c.lineTo(x + w, y + hh * 0.15); c.lineTo(x + w * 0.55, y - hh * 0.12); c.closePath(); c.fill();
      c.globalAlpha = 0.35; c.strokeStyle = h < 0.36 ? lo : '#120804'; c.lineWidth = 0.035; c.beginPath(); c.moveTo(x + w * 0.85, y + hh * 0.8); c.lineTo(x + w, y + hh * 0.15); c.lineTo(x + w * 0.55, y - hh * 0.12); c.stroke();
      c.globalAlpha = 1;
    }
  }
  // brushwork over a wall: warm lights, plum shades; per = period in metres for tileable textures
  function brushWall(c, x0, x1, y0, y1, base, per, perY, ang) {
    var d = per ? per / 8 : 0.75, dy = perY ? perY / 9 : 0.66;
    brushField(c, x0, y0, x1, y1, { dx: d, dy: dy, len: 1.25, w: 0.42, ang: ang == null ? -0.5 : ang, jit: 0.9, cols: [shade(base, 0.2), shade(base, 0.12), mix(base, '#e8a04e', 0.25), mix(base, '#4a2140', 0.3), mix(base, '#4a2140', 0.18), mix(base, '#6a3a30', 0.3)], a: 0.36, den: 0.85, sd: 401, px: per ? 8 : 0, py: perY ? 9 : 0 });
  }
  function steelCol() { return L.arcaDeck ? '#7a4a34' : mix('#5e6872', L.P.ground, 0.18); }
  function steelSheet(c, x0, x1, y0, y1, base) {
    var m, x, k;
    c.fillStyle = base; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (m = floor(x0 / 0.3); m * 0.3 < x1; m++) { x = m * 0.3; c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(x, y0, 0.09, y1 - y0); c.fillStyle = 'rgba(34,14,30,0.16)'; c.fillRect(x + 0.17, y0, 0.07, y1 - y0); }
    for (m = floor(x0 / 3) - 1; m * 3 < x1; m++) for (k = floor(y0 / 2) - 1; k * 2 < y1; k++) {
      if (hash(pmod(m, 2), pmod(k, 3) + 77) < 0.5) { c.fillStyle = 'rgba(176,86,36,0.3)'; c.fillRect(m * 3 + 0.4, k * 2 + 0.3, 1.2, 0.7); c.fillStyle = 'rgba(176,86,36,0.18)'; c.fillRect(m * 3 + 0.6, k * 2 - 0.5, 0.5, 0.8); }
      c.fillStyle = 'rgba(34,14,30,0.28)'; c.fillRect(m * 3, k * 2, 3, 0.05); c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(m * 3, k * 2 + 0.05, 3, 0.03);
    }
  }
  function rockCol() { return L.under ? mix(mix(L.P.rock, L.P.ground, 0.25), '#0d0705', 0.42) : mix(mix(L.P.rock, L.P.ground, 0.45), '#1a0d06', 0.12); }
  function paintSlab(c, s, bb, path, ccw) {
    var poly = s.poly, n = poly.length, st = s._sty || 'cave', w = bb.x1 - bb.x0, i, e0, e1, ex, ey, el, eny, t, x, y, k, stone = st === 'gate' || st === 'fort', sd = L.seed, up;
    plinthCols();
    c.save(); path(); c.clip();
    var wt = wallTile(st), wm, wk;
    if (wt.art) {          // the same painted wall as the facade, aligned to the world
      for (wm = floor(bb.x0 / wt.w); wm * wt.w < bb.x1; wm++) for (wk = floor(bb.y0 / wt.h); wk * wt.h < bb.y1; wk++) { c.save(); c.translate(wm * wt.w, (wk + 1) * wt.h); c.scale(1, -1); c.drawImage(wt.cv, 0, 0, wt.w + 0.02, wt.h + 0.02); c.restore(); }
    } else if (stone) masonry(c, bb.x0 - 0.1, bb.x1 + 0.1, bb.y0 - 0.1, bb.y1 + 0.1, L.stone);
    else if (st === 'hangar') steelSheet(c, bb.x0 - 0.1, bb.x1 + 0.1, bb.y0 - 0.1, bb.y1 + 0.1, steelCol());
    else rockFace(c, bb.x0 - 0.1, bb.x1 + 0.1, bb.y0 - 0.1, bb.y1 + 0.1, rockCol(), sd % 97);
    if (!wt.art) brushWall(c, bb.x0 - 0.1, bb.x1 + 0.1, bb.y0 - 0.1, bb.y1 + 0.1, stone ? L.stone : st === 'hangar' ? steelCol() : rockCol(), 0, 0, st === 'hangar' ? 1.45 : null);
    // the roof casts its shadow on the lower half of the face
    c.fillStyle = 'rgba(20,9,3,0.10)'; c.fillRect(bb.x0 - 0.1, bb.y0 - 0.1, w + 0.2, 1.5); c.fillRect(bb.x0 - 0.1, bb.y0 - 0.1, w + 0.2, 0.8);
    c.restore();
    c.lineJoin = 'round'; c.lineCap = 'butt';
    for (i = 0; i < n; i++) {
      e0 = poly[i]; e1 = poly[(i + 1) % n]; if (e1[0] < e0[0]) { t = e0; e0 = e1; e1 = t; eny = 1; } else eny = -1;
      if (!ccw) eny = -eny;
      ex = e1[0] - e0[0]; ey = e1[1] - e0[1]; el = sqrt(ex * ex + ey * ey) || 1e-6;
      if (ex < 0.5 * el) continue;                                  // the vertical sides vanish between neighbours
      up = eny > 0;
      c.save(); c.translate(e0[0], e0[1]); c.rotate(atan2(ey, ex));
      if (up) { /* the wall, roof or hill behind carries on above the slab */ }
      else if (stone) {
        // voussoirs along the arch: wedge stones with a light edge and a dark reveal
        c.fillStyle = L.stoneHi; c.fillRect(-0.02, 0, el + 0.04, 0.42); c.fillStyle = L.stoneJ;
        for (k = 0; k < el; k += 0.5) c.fillRect(k, 0, 0.035, 0.42);
        c.fillRect(-0.02, 0.42, el + 0.04, 0.04); c.fillStyle = 'rgba(20,9,3,0.55)'; c.fillRect(-0.02, -0.02, el + 0.04, 0.09);
      } else if (st === 'hangar') {
        c.fillStyle = '#23272c'; c.fillRect(-0.02, 0, el + 0.04, 0.3); c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(-0.02, 0.25, el + 0.04, 0.05);
        if (!slabEdge(c, 'hazard', e0[0], el, 0.17)) for (k = 0; k < el; k += 0.6) { c.fillStyle = (k / 0.6 | 0) % 2 ? '#d9a92e' : '#1b1a19'; c.fillRect(k, 0, 0.6, 0.1); }
        c.fillStyle = '#8d949c'; for (k = 0.2; k < el; k += 0.6) c.fillRect(k, 0.16, 0.06, 0.06);
      } else {
        // hanging rock teeth
        if (slabEdge(c, 'teeth', e0[0], el, 0)) { c.restore(); continue; }
        c.fillStyle = shade(rockCol(), -0.18);
        for (k = 0.1; k < el - 0.1; k += 0.3) {
          t = hash(((e0[0] + k) * 5) | 0, sd + 61); if (t < 0.4) continue;
          y = 0.1 + t * t * 0.42; x = 0.12 + hash(((e0[0] + k) * 5) | 0, sd + 67) * 0.2;
          c.beginPath(); c.moveTo(k - x, 0.1); c.quadraticCurveTo(k - x * 0.3, 0, k, -y); c.quadraticCurveTo(k + x * 0.35, 0, k + x * 1.2, 0.1); c.closePath(); c.fill();
        }
        c.fillStyle = 'rgba(255,190,120,0.18)'; c.fillRect(0, 0.02, el, 0.06);
      }
      c.restore();
    }
  }

  // a rounded outcrop of layered limestone (kind 'boulder'), painted into the clipped form: beds that follow the crown, each with a lit lip and a
  // shadow under it, cool belly, open joints, sand and dry grass at the foot. Only ever painted into a tile of the ground
  function paintMound(c, poly, bb, base, v) {
    var w = bb.x1 - bb.x0, h = bb.y1 - bb.y0, n = poly.length, i, j, k, x, y, d, u, sl, T = [shade(base, -0.55), mix(shade(base, -0.34), '#5a3a6a', 0.25), mix(base, '#b8703c', 0.24), mix(base, '#f0c888', 0.3), shade(base, 0.34), shade(base, 0.6)], bed = 0.2;
    function top(X) { var t = bb.y0, a, b, q; for (q = 0; q < n; q++) { a = poly[q]; b = poly[(q + 1) % n]; if ((X - a[0]) * (X - b[0]) <= 0 && a[0] !== b[0]) t = max(t, a[1] + (b[1] - a[1]) * (X - a[0]) / (b[0] - a[0])); } return t; }
    c.fillStyle = T[2]; c.fillRect(bb.x0, bb.y0, w, h);
    k = 260 + min(500, w * h * 90 | 0);
    for (i = 0; i < k; i++) {
      x = bb.x0 + hash(i, v + 301) * w; d = hash(i, v + 302); y = top(x); d *= y - bb.y0; sl = atan2(top(min(bb.x1, x + 0.3)) - top(max(bb.x0, x - 0.3)), 0.6); u = (x - bb.x0) / w;
      j = d / bed % 1; j = 3.1 - u * 1.5 - d / h * 1.7 - sl * -1.1 + (j < 0.28 ? 1 : j > 0.8 ? -1.3 : 0) + (hash(i, v + 303) - 0.5) * 1.6;
      c.fillStyle = T[clamp(round(j), 0, 5)]; c.globalAlpha = 0.5 + 0.4 * hash(i, v + 304); bru(c, x - 0.2, y - d, sl * (1 - 0.5 * d / h) + (hash(i, v + 305) - 0.5) * 0.24, 0.3 + 0.4 * hash(i, v + 306), 0.06 + 0.09 * hash(i, v + 307), i);
    }
    for (i = 0; i < w * 1.3; i++) {      // open joints between the blocks
      x = bb.x0 + (0.1 + 0.8 * hash(i, v + 311)) * w; y = top(x) - 0.03 - hash(i, v + 312) * h * 0.3; c.fillStyle = T[0]; c.globalAlpha = 0.8; bru(c, x, y, -1.75 + 0.5 * hash(i, v + 313), 0.22 + 0.3 * hash(i, v + 314), 0.05, i + 40);
      c.fillStyle = T[5]; c.globalAlpha = 0.6; bru(c, x + 0.05, y, -1.75 + 0.5 * hash(i, v + 313), 0.2 + 0.22 * hash(i, v + 314), 0.03, i + 70);
    }
    c.globalAlpha = 0.85; for (x = bb.x0; x < bb.x1; x += 0.24) { sl = atan2(top(min(bb.x1, x + 0.24)) - top(x), 0.24); u = (x - bb.x0) / w; if (hash(floor(x * 9), v + 321) < 0.16) continue; c.fillStyle = T[sl > -0.12 ? 5 : u < 0.8 ? 4 : 3]; bru(c, x, top(x) - 0.05, sl, 0.36, 0.09, floor(x * 9)); }
    for (i = 0; i < w * 9; i++) { x = bb.x0 + hash(i, v + 331) * w; c.globalAlpha = 0.75; c.fillStyle = i % 3 ? mix(L.P.groundTop, '#8a5a50', 0.3) : L.P.groundTop; bru(c, x, bb.y0 + 0.13 + hash(i, v + 332) * 0.1, (hash(i, v + 333) - 0.5) * 0.3, 0.3 + 0.3 * hash(i, v + 334), 0.07, i); }
    for (i = 0; i < w * 3; i++) { x = bb.x0 + (0.06 + 0.88 * hash(i, v + 341)) * w; c.globalAlpha = 0.8; c.fillStyle = i % 2 ? '#8f8a48' : '#5f6238'; for (j = 0; j < 3; j++) bru(c, x + j * 0.05, bb.y0 + 0.1 + (hash(i, 7) < 0.3 ? max(0, top(x) - bb.y0) * 0.5 : 0), 1.57 + (j - 1) * 0.4, 0.14 + 0.12 * hash(i + j, v + 342), 0.03, i + j); }
    c.globalAlpha = 1; return 1;
  }

  function paintSolid(c, s) {
    var poly = s.poly, n = poly.length, i, P = L.P, kind = s.kind || 'rock', bb = s._bb || polyBox(poly),
      w = bb.x1 - bb.x0, h = bb.y1 - bb.y0, x, y, k, m, base, area = 0;
    for (i = 0; i < n; i++) { var q = poly[(i + 1) % n]; area += poly[i][0] * q[1] - q[0] * poly[i][1]; }
    var ccw = area >= 0;
    function path() { c.beginPath(); c.moveTo(poly[0][0], poly[0][1]); for (var z = 1; z < n; z++) c.lineTo(poly[z][0], poly[z][1]); c.closePath(); }
    if (s._ceil) { paintSlab(c, s, bb, path, ccw); return; }
    switch (kind) {
      case 'block': base = shade(mix(P.ground, P.groundTop, 0.5), 0.06); break;
      case 'wall': base = mix(P.ground, P.rock, 0.38); break;
      case 'stairs': base = mix(P.ground, P.groundTop, 0.4); break;
      case 'ramp': base = '#8e4a26'; break;
      case 'bridge': base = '#7b5331'; break;
      case 'car_wreck': base = '#7d3b1e'; break;
      case 'temple_stone': base = mix(P.rock, '#cdb88c', 0.55); break;
      case 'boulder': base = mix(mix(P.rock, '#e2c98e', 0.5), P.ground, 0.12 + ((s.v || 0) % 4) * 0.05); break;
      default: base = mix(P.rock, P.ground, 0.28);
    }
    c.save(); path(); c.fillStyle = base; c.fill(); c.clip();
    var dk = 'rgba(40,18,6,0.22)', lt = 'rgba(255,240,205,0.14)';
    var art = kind === 'boulder' ? paintMound(c, poly, bb, base, (s.v || 0) * 7) : solidArt(c, kind, poly, bb, base, ccw);
    if (art) { /* painted: art-src/road */ }
    else if (kind === 'block' || kind === 'wall') {
      var ch2 = kind === 'wall' ? 0.36 : 0.45, jw = kind === 'wall' ? 0.75 : 0.95;
      for (k = 0, y = bb.y0; y < bb.y1; y += ch2, k++) {
        c.fillStyle = dk; c.fillRect(bb.x0, y, w, 0.035);
        c.fillStyle = lt; c.fillRect(bb.x0, y + 0.035, w, 0.03);
        c.fillStyle = dk;
        for (x = bb.x0 + (k % 2 ? jw * 0.5 : 0) + hash(k, 5) * 0.2; x < bb.x1; x += jw) c.fillRect(x, y, 0.035, ch2);
      }
      if (kind === 'wall') { c.fillStyle = 'rgba(30,14,5,0.18)'; c.fillRect(bb.x0, bb.y0, w, h * 0.3); }
    } else if (kind === 'stairs') {
      for (y = bb.y0; y < bb.y1; y += 0.25) { c.fillStyle = dk; c.fillRect(bb.x0, y, w, 0.04); c.fillStyle = lt; c.fillRect(bb.x0, y + 0.2, w, 0.05); }
    } else if (kind === 'ramp') {
      c.fillStyle = 'rgba(40,16,6,0.3)';
      for (x = bb.x0 + 0.5; x < bb.x1; x += 0.9) c.fillRect(x, bb.y0, 0.05, h);
      c.fillStyle = 'rgba(255,170,90,0.18)';
      for (m = 0; m < 7; m++) c.fillRect(bb.x0 + hash(m, 3) * w, bb.y0 + hash(m, 9) * h, 0.3, 0.12);
      c.strokeStyle = 'rgba(30,12,4,0.35)'; c.lineWidth = 0.06;
      c.beginPath(); c.moveTo(bb.x0, bb.y0); c.lineTo(bb.x1, bb.y1); c.moveTo(bb.x0, bb.y1); c.lineTo(bb.x1, bb.y0); c.stroke();
    } else if (kind === 'bridge') {
      for (k = 0, x = bb.x0; x < bb.x1; x += 0.34, k++) {
        c.fillStyle = hash(k, 2) < 0.4 ? 'rgba(255,220,170,0.1)' : 'rgba(30,14,5,0.1)'; c.fillRect(x, bb.y0, 0.34, h);
        c.fillStyle = 'rgba(30,14,5,0.4)'; c.fillRect(x, bb.y0, 0.03, h);
      }
      c.fillStyle = 'rgba(20,9,3,0.35)'; c.fillRect(bb.x0, bb.y0, w, min(0.12, h * 0.4));
    } else if (kind === 'car_wreck') {
      c.fillStyle = 'rgba(52,128,128,0.5)'; c.fillRect(bb.x0, bb.y0 + h * 0.36, w, h * 0.1);
      c.fillStyle = '#17110d'; c.fillRect(bb.x0 + w * 0.26, bb.y0 + h * 0.56, w * 0.2, h * 0.3); c.fillRect(bb.x0 + w * 0.5, bb.y0 + h * 0.56, w * 0.2, h * 0.3);
      c.fillStyle = 'rgba(20,9,3,0.55)'; c.fillRect(bb.x0 + w * 0.475, bb.y0, 0.04, h);
      c.fillStyle = '#120c08'; c.beginPath(); c.arc(bb.x0 + w * 0.2, bb.y0, h * 0.3, 0, TAU); c.fill(); c.beginPath(); c.arc(bb.x0 + w * 0.8, bb.y0, h * 0.3, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,150,70,0.2)';
      for (m = 0; m < 6; m++) c.fillRect(bb.x0 + hash(m, 13) * w, bb.y0 + hash(m, 19) * h, 0.35, 0.1);
      c.fillStyle = 'rgba(255,233,168,0.5)'; c.fillRect(bb.x1 - 0.22, bb.y0 + h * 0.4, 0.14, 0.1);
    } else if (kind === 'boulder') {
      // globigerina: honey limestone, sunlit crown, shaded belly, weathering pits (alveoli), a crack, lichen voxels
      var bv = s.v || 0, cxm = (bb.x0 + bb.x1) / 2;
      c.fillStyle = 'rgba(255,244,210,0.2)'; c.beginPath(); c.ellipse(cxm - w * 0.08, bb.y1 - h * 0.12, w * 0.36, h * 0.3, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(60,30,8,0.22)'; c.fillRect(bb.x0, bb.y0, w, h * 0.32);
      c.fillStyle = 'rgba(60,30,8,0.14)'; c.fillRect(bb.x0 + w * 0.62, bb.y0, w * 0.38, h);
      for (m = 0; m < 4 + (w * h * 1.2 | 0) && m < 18; m++) {
        x = bb.x0 + w * (0.1 + 0.8 * hash(m, bv + 71)); y = bb.y0 + h * (0.2 + 0.65 * hash(m, bv + 73)); k = 0.04 + hash(m, bv + 79) * 0.07;
        c.fillStyle = 'rgba(70,38,12,0.42)'; c.beginPath(); c.ellipse(x, y, k * 1.4, k, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,240,200,0.25)'; c.fillRect(x - k, y + k * 0.6, k * 1.6, 0.025);
      }
      c.strokeStyle = 'rgba(48,22,6,0.45)'; c.lineWidth = 0.035; c.beginPath();
      x = bb.x0 + w * (0.3 + hash(bv, 83) * 0.4); c.moveTo(x, bb.y1); c.lineTo(x + 0.08, bb.y1 - h * 0.35); c.lineTo(x - 0.05, bb.y1 - h * 0.62); c.stroke();
      for (m = 0; m < 5; m++) { c.fillStyle = m % 2 ? 'rgba(150,160,70,0.55)' : 'rgba(214,190,90,0.5)'; c.fillRect(bb.x0 + w * (0.15 + 0.6 * hash(m, bv + 89)), bb.y1 - h * (0.08 + 0.2 * hash(m, bv + 97)), 0.09, 0.06); }
    } else if (kind === 'temple_stone') {
      c.fillStyle = 'rgba(52,26,10,0.26)';
      for (k = 0, y = bb.y0 + 0.2; y < bb.y1; y += 0.28, k++) for (x = bb.x0 + 0.15 + (k % 2) * 0.14; x < bb.x1; x += 0.28) c.fillRect(x, y, 0.05, 0.05);
      if (w > 1.2 && h > 1.2) {
        var cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2, sr = min(w, h) * 0.26;
        c.strokeStyle = 'rgba(52,26,10,0.42)'; c.lineWidth = 0.06; c.beginPath();
        for (m = 0; m <= 40; m++) { var aa = m * 0.42, rr = sr * m / 40; if (m === 0) c.moveTo(cx, cy); else c.lineTo(cx + cos(aa) * rr, cy + sin(aa) * rr); }
        c.stroke();
      }
    } else {
      var mx = (bb.x0 + bb.x1) / 2, my = (bb.y0 + bb.y1) / 2;
      c.fillStyle = 'rgba(255,238,200,0.13)'; c.beginPath(); c.moveTo(bb.x0, bb.y1); c.lineTo(bb.x1, bb.y1); c.lineTo(mx + w * 0.08, my); c.lineTo(bb.x0, my - h * 0.1); c.closePath(); c.fill();
      c.fillStyle = 'rgba(30,14,5,0.2)'; c.beginPath(); c.moveTo(bb.x1, bb.y0); c.lineTo(bb.x1, bb.y1); c.lineTo(mx + w * 0.08, my); c.lineTo(mx - w * 0.1, bb.y0); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(40,18,6,0.35)'; c.lineWidth = 0.04; c.beginPath(); c.moveTo(mx + w * 0.08, my); c.lineTo(mx - w * 0.15, my + h * 0.2); c.lineTo(mx - w * 0.3, my + h * 0.05); c.stroke();
    }
    if (h > 0.35 && !art) brushField(c, bb.x0, bb.y0, bb.x1, bb.y1, { dx: 0.5, dy: 0.42, len: 0.9, w: 0.3, ang: kind === 'bridge' ? 1.5 : 0.5, jit: 0.9, cols: [shade(base, 0.22), mix(base, '#f0b060', 0.3), mix(base, '#4a2140', 0.35), mix(base, '#6a3a30', 0.35)], a: 0.34, den: 0.85, sd: 77 });
    if (kind !== 'boulder' && h > 0.5 && art !== 2) {
      y = c.createLinearGradient(0, bb.y0, 0, bb.y1); y.addColorStop(0, 'rgba(24,10,3,0.3)'); y.addColorStop(0.45, 'rgba(24,10,3,0.04)'); y.addColorStop(1, 'rgba(255,240,205,0.12)');
      c.fillStyle = y; c.fillRect(bb.x0, bb.y0, w, h);
      if (kind === 'block' || kind === 'wall' || kind === 'rock' || kind === 'stairs' || kind === 'temple_stone') {     // chips and weather stains
        for (m = 0; m < 3 + (w * h * 0.8 | 0) && m < 16; m++) {
          x = bb.x0 + hash(m, 171 + (bb.x0 | 0)) * w; y = bb.y0 + hash(m, 173 + (bb.x0 | 0)) * h; k = 0.05 + hash(m, 177) * 0.12;
          c.fillStyle = m % 3 ? 'rgba(50,24,8,0.2)' : 'rgba(255,240,205,0.2)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + k, y + k * 0.5); c.lineTo(x + k * 1.7, y - k * 0.1); c.lineTo(x + k * 0.8, y - k * 0.5); c.closePath(); c.fill();
        }
      }
    }
    c.restore();
    c.lineJoin = 'round'; c.lineCap = 'round'; if (kind === 'boulder') return;
    path(); c.lineWidth = 0.05; c.strokeStyle = 'rgba(30,14,5,0.6)'; c.stroke();
    // top highlights (and hazard stripes on ramps)
    var hl = kind === 'ramp' ? '#d9a54a' : kind === 'bridge' ? '#a87a48' : kind === 'car_wreck' ? '#b0623a' : shade(base, 0.3);
    for (i = 0; i < n; i++) {
      var a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = sqrt(dx * dx + dy * dy) || 1e-6;
      var ny = (ccw ? -dx : dx) / len;
      if (ny < 0.25) continue;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineWidth = 0.08; c.strokeStyle = hl; c.stroke();
      if (kind === 'ramp' && len > 0.6 && !art) {
        c.save(); c.translate(a[0], a[1]); c.rotate(atan2(dy, dx));
        var sgn = ccw ? 1 : -1;
        for (k = 0, x = 0.05; x < len - 0.2; x += 0.3, k++) { c.fillStyle = k % 2 ? '#1b1a19' : '#e8b62c'; c.fillRect(x, sgn > 0 ? 0.03 : -0.17, 0.3, 0.14); }
        c.restore();
      }
    }
  }

  // ------------------------------------------------------------------ v13 world 3 terrain: floating islands / the Arca's deck
  // depth (m) of an island's underside below its surface at x (chunk spans a..b): thin at the edges, hanging lobes
  // down to ~20 m in the middle; the Arca's hull is smoother and shallower
  function skyD(x, a, b) {
    var e = x - a < b - x ? x - a : b - x, s = L.seed, i, f, j, body;
    if (e < 0) e = 0;
    if (L.arcaDeck) { body = 9 + 3.5 * max(0, sin(x * 0.045 + s)); return min(1.1 + e * 0.85, body); }
    i = floor(x / 0.9); f = x / 0.9 - i; j = hash(i, s + 7) * (1 - f) + hash(i + 1, s + 7) * f;
    body = 7 + 7 * max(0, sin(x * 0.17 + (s % 97))) + 5 * max(0, sin(x * 0.061 + 1.3 + (s % 31))) + j * 2.2;
    return min(1.4 + e * 1.3, body);
  }
  // continue a tile clip path from the last surface point back along the underside (clamped to the tile bottom)
  function skyUnderPath(c, seg, yBot) {
    var p = seg.pts, src = seg.src, a = src[0][0], b = src[src.length - 1][0], xs = p[p.length - 1][0], xe = p[0][0], x, gy;
    for (x = xs; ; x -= 0.5) {
      if (x < xe) x = xe;
      gy = interp(src, x);
      if (gy != null) c.lineTo(x, max(gy - skyD(x, a, b), yBot - 2));
      if (x <= xe) break;
    }
  }
  // chapter IX: the ground is the Arca's deck: riveted rust plates, a row of lit portholes, hazard stripes on the edge
  function paintDeck(c, seg, yBot, x0, x1) {
    var p = seg.pts, src = seg.src, P = L.P, n = p.length, a = src[0][0], b = src[src.length - 1][0], seed = L.seed, i, k, m, x, y, gy, q, top = -Infinity;
    function path(dy) { c.beginPath(); c.moveTo(p[0][0], p[0][1] + dy); for (var z = 1; z < n; z++) c.lineTo(p[z][0], p[z][1] + dy); }
    for (i = 0; i < n; i++) if (p[i][1] > top) top = p[i][1];
    c.save();
    path(0); skyUnderPath(c, seg, yBot); c.closePath(); c.clip();
    c.fillStyle = L.deep; c.fillRect(x0 - 1, yBot - 2, TILE + 2, top - yBot + 4);
    c.lineJoin = 'round'; c.lineCap = 'butt';
    c.lineWidth = 3.2; c.strokeStyle = '#4a2e1f'; path(-1.0); c.stroke();
    for (k = floor((yBot - 2) / 1.1); k * 1.1 < top + 1; k++) {
      y = k * 1.1;
      c.fillStyle = 'rgba(34,14,30,0.32)'; c.fillRect(x0 - 1, y, TILE + 2, 0.06);
      c.fillStyle = 'rgba(255,170,110,0.09)'; c.fillRect(x0 - 1, y + 0.06, TILE + 2, 0.05);
      for (m = floor((x0 - 3) / 2.6); m * 2.6 < x1 + 3; m++) {
        x = m * 2.6 + (k & 1) * 1.3;
        c.fillStyle = 'rgba(34,14,30,0.28)'; c.fillRect(x, y, 0.05, 1.1);
        c.fillStyle = 'rgba(255,205,160,0.2)';
        for (q = 0.22; q < 2.5; q += 0.42) c.fillRect(x + q, y + 0.17, 0.07, 0.07);
        if (hash(m * 3 + 1, k + seed) < 0.3) { c.fillStyle = 'rgba(170,74,26,0.28)'; c.fillRect(x + 0.3 + hash(m, k + seed + 2) * 1.2, y + 0.3, 0.7, 0.45); }
        if (hash(m * 5 + 2, k + seed) < 0.12) { c.fillStyle = 'rgba(40,20,10,0.35)'; c.fillRect(x + 0.9, y - 0.9, 0.05, 1.0); }
      }
    }
    for (m = floor((x0 - 3) / 3.4); m * 3.4 < x1 + 3; m++) {
      x = m * 3.4 + 1.2; gy = interp(src, x);
      if (gy == null || skyD(x, a, b) < 3.6) continue;
      y = gy - 2.6;
      c.fillStyle = '#5a3a26'; c.beginPath(); c.arc(x, y, 0.36, 0, TAU); c.fill();
      c.fillStyle = hash(m, seed + 5) < 0.65 ? '#ffb24a' : '#21150f'; c.beginPath(); c.arc(x, y, 0.24, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,240,200,0.5)'; c.fillRect(x - 0.12, y + 0.05, 0.08, 0.08);
    }
    c.restore();
    c.lineJoin = 'round'; c.lineCap = 'butt';
    c.lineWidth = 0.8; c.strokeStyle = 'rgba(34,14,30,0.2)'; path(0); c.stroke();
    c.lineWidth = 0.42; c.strokeStyle = '#3a2418'; path(0); c.stroke();
    c.lineWidth = 0.2; c.strokeStyle = P.groundTop; path(0); c.stroke();
    c.lineWidth = 0.06; c.strokeStyle = shade(P.groundTop, 0.35); path(0.05); c.stroke();
    c.setLineDash([0.45, 0.45]); c.lineWidth = 0.1; c.strokeStyle = '#e8b62c'; path(-0.3); c.stroke(); c.setLineDash([]);
    c.lineCap = 'round';
  }
  // per frame, under the cached tiles: the rest of each island's underside down to its tip (two flat fills, a rim,
  // a few roots / chains swinging under it). Tiles cover the upper part, so this starts 4.5 m under the surface.
  var uX = [], uA = [], uB = [];
  function drawUndersides() {
    var ch = L.level.chunks || [], p = view.ppm, wx0 = view.x - (W * view.ax + view.ox) / p - 1, wx1 = wx0 + W / p + 2, k, pts, a, b, xa, xb, x, gy, d, n, i, m, hl, hx, any, st = 0.75;
    ctx.lineJoin = 'round';
    for (k = 0; k < ch.length; k++) {
      pts = ch[k] && ch[k].pts; if (!pts || pts.length < 2) continue;
      a = pts[0][0]; b = pts[pts.length - 1][0]; if (b < wx0 || a > wx1) continue;
      xa = max(a, wx0); xb = min(b, wx1); n = 0; any = false;
      for (x = xa; ; x += st) {
        if (x > xb) x = xb;
        gy = interp(pts, x);
        if (gy != null) { d = skyD(x, a, b); uX[n] = sx(x); uA[n] = sy(gy - min(4.5, d)); uB[n] = sy(gy - d); if (uA[n] < H && uB[n] > 0) any = true; n++; }
        if (x >= xb) break;
      }
      if (n < 2 || !any) continue;
      ctx.fillStyle = L.deep; ctx.beginPath(); ctx.moveTo(uX[0], uA[0]);
      for (i = 1; i < n; i++) ctx.lineTo(uX[i], uA[i]);
      for (i = n - 1; i >= 0; i--) ctx.lineTo(uX[i], uB[i]);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = L.deepLo; ctx.beginPath(); ctx.moveTo(uX[0], uB[0] - (uB[0] - uA[0]) * 0.42);
      for (i = 1; i < n; i++) ctx.lineTo(uX[i], uB[i] - (uB[i] - uA[i]) * 0.42);
      for (i = n - 1; i >= 0; i--) ctx.lineTo(uX[i], uB[i]);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = L.rim; ctx.lineWidth = max(1, 0.1 * p); ctx.beginPath(); ctx.moveTo(uX[0], uB[0]);
      for (i = 1; i < n; i++) ctx.lineTo(uX[i], uB[i]);
      ctx.stroke();
      ctx.strokeStyle = L.rootC; ctx.lineWidth = max(1, (L.arcaDeck ? 0.08 : 0.05) * p); ctx.beginPath();
      for (m = ceil(xa / 5); m * 5 < xb; m++) {
        if (hash(m, L.seed + 77) > 0.42) continue;
        x = m * 5 + hash(m, L.seed + 79) * 2; gy = interp(pts, x); if (gy == null) continue;
        d = skyD(x, a, b); if (d < 3) continue;
        hl = 0.8 + hash(m, L.seed + 83) * (L.arcaDeck ? 4 : 2.6); hx = sin(clock * 1.3 + m) * 0.12 * hl;
        ctx.moveTo(sx(x), sy(gy - d + 0.3)); ctx.quadraticCurveTo(sx(x + hx * 0.3), sy(gy - d - hl * 0.6), sx(x + hx), sy(gy - d - hl));
      }
      ctx.stroke();
    }
  }
  // the painted rock (or hull) under the road; back = only the far wall of the gaps, before the tiles
  function hangRock(kind, wx0, wx1, back) {
    var t;
    if (!L.hangT) {
      t = [mix(L.P.ground, L.deep, 0.22), '#8e6e58'].map(function (h) { return [1, 3, 5].map(function (q) { return parseInt(h.substr(q, 2), 16); }); });
      L.hangT = 'rgb(' + [0, 1, 2].map(function (q) { return min(255, round(t[0][q] / t[1][q] * 255)); }).join(',') + ')';
      L.hangD = [rgba(L.deep, L.under || L.night ? 0.5 : 0.36), rgba(L.deep, 0.66), rgba(L.deep, 0)];
    }
    ctx.save();
    try { RB.renderPlaces.hang(ctx, { id: L.def.id, kind: kind, back: back, sea: typeof L.level.waterY === 'number', arca: L.arcaDeck, chunks: L.level.chunks || [], wx0: wx0 - 0.5, wx1: wx1 + 1, sx: sx, sy: sy, p: view.ppm, H: H, depth: skyD, interp: interp, tone: L.hangT, deep: L.deep, deep0: L.hangD[0], deep1: L.hangD[1], clear: L.hangD[2], stone: L.rim, t: clock, calm: calm(), mk: mk, c2d: c2d, free: freeCv }); } catch (e) { modErr('renderPlaces', 'hang', e); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function skyCloudY(level) {
    var ch = level.chunks || [], lo = Infinity, k, j, p;
    if (typeof level.killY === 'number' && isFinite(level.killY)) return level.killY + 6;
    for (k = 0; k < ch.length; k++) { p = ch[k] && ch[k].pts; if (!p) continue; for (j = 0; j < p.length; j++) if (p[j][1] < lo) lo = p[j][1]; }
    return lo < Infinity ? lo - 8 : null;
  }
  // the cloud deck under the islands (world anchored, a cached strip of cloud tops + a flat fill below)
  function drawCloudDeck(S) {
    if (!S.fog || L.cloudY == null) return;
    var Y = sy(L.cloudY), fh = S.fogH, fw = S.fogW, y0 = round(Y - fh * 0.5), off;
    if (y0 > H) return;
    off = (view.x * view.ppm + clock * 6 * DPR) % fw; if (off < 0) off += fw; off = round(off);
    ctx.globalAlpha = 0.93;
    ctx.drawImage(S.fog, -off, y0);
    if (fw - off < W) ctx.drawImage(S.fog, fw - off, y0);
    if (2 * fw - off < W) ctx.drawImage(S.fog, 2 * fw - off, y0);
    ctx.globalAlpha = 1;
    if (y0 + fh < H) { ctx.fillStyle = S.fogFill; ctx.fillRect(0, y0 + fh - 1, W, H - y0 - fh + 1); }
  }
  // chain bridges over the void: iron posts, a sagging main chain and hangers down to the planks
  function drawChainBridges() {
    var f = L.level.features, p = view.ppm, wx0 = view.x - (W * view.ax + view.ox) / p - 4, wx1 = wx0 + W / p + 8, i, k, fb, pts, n, xa, xb, ya, yb, u, x, y, dy, q;
    if (!f || !f.length) return;
    for (i = 0; i < f.length; i++) {
      fb = f[i];
      if (!fb || fb.type !== 'bridge' || !fb.pts || fb.pts.length < 2 || fb.x1 < wx0 || fb.x0 > wx1) continue;
      pts = fb.pts; n = pts.length; xa = pts[0][0] - 0.35; ya = pts[0][1]; xb = pts[n - 1][0] + 0.35; yb = pts[n - 1][1];
      if (!isFinite(xa + xb + ya + yb) || xb - xa < 0.5) continue;
      ctx.fillStyle = '#2b2d31';
      ctx.fillRect(sx(xa) - 0.11 * p, sy(ya + 2.0), 0.22 * p, 2.3 * p); ctx.fillRect(sx(xb) - 0.11 * p, sy(yb + 2.0), 0.22 * p, 2.3 * p);
      ctx.fillStyle = '#8a4a22'; ctx.fillRect(sx(xa) - 0.16 * p, sy(ya + 2.12), 0.32 * p, 0.16 * p); ctx.fillRect(sx(xb) - 0.16 * p, sy(yb + 2.12), 0.32 * p, 0.16 * p);
      ctx.strokeStyle = '#3a3a3e'; ctx.lineWidth = max(1, 0.03 * p); ctx.beginPath();
      for (x = ceil(xa + 0.6); x < xb - 0.5; x += 1) {
        u = (x - xa) / (xb - xa); q = interp(pts, clamp(x, pts[0][0], pts[n - 1][0])); if (q == null) continue;
        y = q + 0.45 + 1.55 * (2 * u - 1) * (2 * u - 1);
        ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x), sy(q));
      }
      ctx.stroke();
      ctx.setLineDash([max(2, 0.16 * p), max(1, 0.08 * p)]); ctx.lineWidth = max(1.5, 0.09 * p); ctx.strokeStyle = '#2e2e32'; ctx.beginPath();
      for (k = 0; k <= 16; k++) {
        u = k / 16; x = lerp(xa, xb, u); dy = interp(pts, clamp(x, pts[0][0], pts[n - 1][0])); if (dy == null) dy = lerp(ya, yb, u);
        y = dy + 0.45 + 1.55 * (2 * u - 1) * (2 * u - 1);
        if (k) ctx.lineTo(sx(x), sy(y)); else ctx.moveTo(sx(x), sy(y));
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // storm rain in front of everything (one path of slanted streaks)
  function drawRain() {
    var n = portrait ? 60 : 90, i, t = clock, len = H * 0.035, vx = clamp(wind.v, -14, 14) * 0.05, span = W + 160 * DPR, u, x, y, dl = sqrt(1 + vx * vx);
    ctx.strokeStyle = 'rgba(205,218,240,0.3)'; ctx.lineWidth = max(1, DPR); ctx.lineCap = 'butt'; ctx.beginPath();
    for (i = 0; i < n; i++) {
      u = (hash(i, 21) + t * (1.3 + hash(i, 23) * 0.7)) % 1;
      y = u * (H + len) - len;
      x = (hash(i, 25) * span + u * H * vx) % span; if (x < 0) x += span; x -= 80 * DPR;
      ctx.moveTo(x, y); ctx.lineTo(x + vx * len / dl, y + len / dl);
    }
    ctx.stroke(); ctx.lineCap = 'round';
  }
  // low-gravity fields: a faint violet column with motes drifting up
  function drawGravityZones(z) {
    var p = view.ppm, wx0 = view.x - (W * view.ax + view.ox) / p - 2, wx1 = wx0 + W / p + 4, i, k, zz, X0, X1, x, u, t = clock, ew = max(1, 0.06 * p);
    for (i = 0; i < z.length; i++) {
      zz = z[i];
      if (!zz || !isFinite(zz.x0 + zz.x1) || zz.x1 < wx0 || zz.x0 > wx1 || zz.x1 <= zz.x0) continue;
      X0 = sx(zz.x0); X1 = sx(zz.x1);
      ctx.fillStyle = '#b59aff'; ctx.globalAlpha = 0.06 + 0.025 * sin(t * 2 + i); ctx.fillRect(X0, 0, X1 - X0, H);
      ctx.globalAlpha = 0.22; ctx.fillRect(X0, 0, ew, H); ctx.fillRect(X1 - ew, 0, ew, H);
      ctx.fillStyle = '#efe6ff';
      for (k = 0; k < 18; k++) {
        u = (t * (0.06 + hash(k, i + 5) * 0.08) + hash(k, i + 9)) % 1;
        x = zz.x0 + hash(k, i + 3) * (zz.x1 - zz.x0);
        ctx.globalAlpha = 0.6 * sin(u * PI);
        ctx.fillRect(sx(x) + sin(t * 2 + k) * 4 * DPR, H * (1.05 - u * 1.1), 2 * DPR, 2 * DPR);
      }
    }
    ctx.globalAlpha = 1;
  }
  // grappling hook: chain from the bike's nose to the hook, which bites into the next island
  function drawGrapple(st) {
    var gr = st.grapple; if (!gr || typeof gr !== 'object') return;
    var t = +gr.t, tx = +gr.tx, ty = +gr.ty, p = view.ppm;
    if (!isFinite(t + tx + ty) || t <= 0) return;
    var ext = clamp((0.8 - t) / 0.18, 0, 1), ca = bikeW.ca, sa = bikeW.sa, hx = bikeW.ox + 0.55 * ca - 0.75 * sa, hy = bikeW.oy + 0.55 * sa + 0.75 * ca,
      ex = lerp(hx, tx, ext), ey = lerp(hy, ty, ext), mx = (hx + ex) / 2, my = (hy + ey) / 2 - 0.35 * (1 - ext * 0.7), a = atan2(ey - hy, ex - hx);
    if (!isFinite(hx + hy)) return;
    ctx.lineCap = 'butt';
    ctx.setLineDash([max(2, 0.14 * p), max(1, 0.07 * p)]); ctx.strokeStyle = '#2b2b2e'; ctx.lineWidth = max(1.5, 0.08 * p);
    ctx.beginPath(); ctx.moveTo(sx(hx), sy(hy)); ctx.quadraticCurveTo(sx(mx), sy(my), sx(ex), sy(ey)); ctx.stroke();
    ctx.setLineDash([]); ctx.strokeStyle = '#9aa0a6'; ctx.lineWidth = max(1, 0.025 * p);
    ctx.beginPath(); ctx.moveTo(sx(hx), sy(hy)); ctx.quadraticCurveTo(sx(mx), sy(my), sx(ex), sy(ey)); ctx.stroke();
    ctx.save(); ctx.translate(sx(ex), sy(ey)); ctx.rotate(-a); ctx.scale(p, -p);
    withPen(ctx, function () {
      T(-0.25, 0, 0.05, 0, 0.06, '#55585e'); Ri(-0.28, 0, 0.05, 0.025, '#9aa0a6');
      Ln([0.0, 0, 0.12, 0.14, 0.04, 0.2], 0.04, '#c9ccd2'); Ln([0.0, 0, 0.12, -0.14, 0.04, -0.2], 0.04, '#c9ccd2'); Ln([0.0, 0, 0.18, 0], 0.04, '#c9ccd2');
    });
    ctx.restore(); ctx.lineCap = 'round';
    if (ext >= 1) addLight(ex, ey, 1.6, 0.4 * clamp(t / 0.6, 0, 1), 0);
  }
  // updraft fan over the void: rusty housing, a spinning rotor, a column of rising streaks
  var fanCv = null;
  function drawFan(o, t) {
    var p = view.ppm, s = max(2, +o.w || 4), h = max(3, +o.h || 10), gy = groundY(o.x), base = typeof o.y === 'number' && isFinite(o.y) ? o.y : (gy != null ? gy : 0),
      f = clamp(abs(+o.force || 8) / 8, 0.6, 2), k, x, y, u, l, X, Y, a, bw;
    // the column of air: flat brush shapes that taper to a point at both ends, so that no straight edge stands in the sky
    ctx.fillStyle = '#d9f6f4';
    for (k = 0; k < 11; k++) {
      u = (t * (0.22 + hash(k, 23) * 0.2) * f + hash(k, 29)) % 1; bw = s * (0.05 + 0.09 * hash(k, 31)); x = o.x + (hash(k, 37) - 0.5) * s * 0.74; y = base + 0.9 + u * h * 0.86; l = h * (0.14 + 0.16 * hash(k, 41));
      ctx.globalAlpha = 0.1 * sin(u * PI); ctx.beginPath(); ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x - bw), sy(y + l * 0.3)); ctx.lineTo(sx(x - bw * 0.6), sy(y + l * 0.72)); ctx.lineTo(sx(x + bw * 0.2), sy(y + l)); ctx.lineTo(sx(x + bw), sy(y + l * 0.55)); ctx.lineTo(sx(x + bw * 0.7), sy(y + l * 0.2)); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = '#e9fbff'; ctx.lineCap = 'butt'; ctx.lineWidth = max(1, 0.04 * p); ctx.beginPath();
    for (k = 0; k < 16; k++) {
      u = (t * (0.5 + hash(k, 3) * 0.45) * f + hash(k, 7)) % 1;
      x = o.x + (hash(k, 11) - 0.5) * s * 0.9 + sin(t * 3 + k) * 0.15; y = base + 0.9 + u * h; l = (0.6 + hash(k, 17) * 1.2) * sin(u * PI) * f;
      ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x), sy(y + l));
    }
    ctx.stroke(); ctx.globalAlpha = 1; ctx.lineCap = 'round';
    drawSprite(OBJ.fan(), o.x, base, 0);
    X = sx(o.x); Y = sy(base + 0.98); a = t * 14 * f;
    ctx.globalAlpha = 0.3; ctx.fillStyle = '#c9ccd2'; ctx.beginPath(); ctx.ellipse(X, Y, 1.3 * p, 0.09 * p, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    if ((l = OBJ.rotor())) for (k = 0; k < 2; k++) { bw = max(0.04, abs(cos(a + k * PI / 2))) * 1.3 * p; ctx.drawImage(l.cv, X - bw, Y - 0.12 * p, 2 * bw, 0.24 * p); }
    else for (k = 0; k < 2; k++) { bw = abs(cos(a + k * PI / 2)) * 1.25 * p; ctx.fillStyle = k ? '#8a5a3a' : '#a8703f'; ctx.fillRect(X - bw, Y - 0.05 * p, 2 * bw, 0.1 * p); }
    ctx.fillStyle = '#2b2d31'; ctx.fillRect(X - 0.12 * p, Y - 0.08 * p, 0.24 * p, 0.16 * p);
  }
  // world-3 deco that moves: chains off the edge, tethered balloons, spinning propellers, steam, windsocks, sparking rods
  var SKYFX = { chain_post: 1, balloon: 1, propeller: 1, vent: 1, windsock: 1, lightning_rod: 1 };
  function skyDeco(o, dk, base, rot) {
    var p = view.ppm, t = clock, k, bx, by, X, Y;
    if (dk === 'chain_post') {
      var fl = groundY(o.x + 1.6) == null ? false : groundY(o.x - 1.6) == null ? true : !!(o._v & 1);
      drawSprite(decoSprite('chain_post', 0), o.x, base, 0, fl); return;
    }
    if (dk === 'balloon') {
      drawSprite(decoSprite('balloon', 0), o.x, base, 0);
      bx = o.x + 0.6 * sin(t * 0.5 + o.x) + clamp(wind.v * 0.12, -1.2, 1.2); by = base + 5.2 + 0.35 * sin(t * 0.8 + o.x * 0.7);
      k = decoPart('deco/balloon_env'); if (k) by -= 3.5; ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = max(1, 0.035 * p); ctx.beginPath(); ctx.moveTo(sx(o.x), sy(base + (k ? 1.12 : 0.5)));
      ctx.quadraticCurveTo(sx((o.x + bx) / 2 + 0.3), sy(k ? (base + by) / 2 + 0.4 : base + 2.2), sx(bx), sy(by)); ctx.stroke();
      if (k) { drawSprite(k, bx, by, sin(t * 0.7 + o.x) * 0.05); return; }
      drawSprite(decoSprite('balloon_env', 0), bx, by, sin(t * 0.7 + o.x) * 0.05); return;
    }
    drawSprite(decoSprite(dk, o._v), o.x, base, rot, FLIPPABLE[dk] && (o._v & 1));
    if (dk === 'propeller' && (k = decoPart('deco/prop_blades'))) drawSprite(k, o.x, base + 4.85, -(t * 7 + o.x));
    else if (dk === 'propeller') {
      X = sx(o.x); Y = sy(base + 4.85);
      ctx.save(); ctx.translate(X, Y); ctx.rotate(t * 7 + o.x);
      for (k = 0; k < 3; k++) { ctx.rotate(TAU / 3); ctx.fillStyle = '#7a3a1c'; ctx.fillRect(0.1 * p, -0.13 * p, 1.8 * p, 0.26 * p); ctx.fillStyle = '#a8562a'; ctx.fillRect(0.1 * p, -0.13 * p, 1.8 * p, 0.07 * p); }
      ctx.fillStyle = '#2b2d31'; ctx.beginPath(); ctx.arc(0, 0, 0.22 * p, 0, TAU); ctx.fill(); ctx.restore();
    } else if (dk === 'vent') {
      if (frameDt > 0 && Math.random() < frameDt * 7) spawn(0, o.x + rnd(-0.2, 0.2), base + 1.4, wind.v * 0.15 + rnd(-0.3, 0.3), rnd(1.2, 2.4), rnd(0.9, 1.6), rnd(0.1, 0.18), '#e6e9ec', -0.3, 1.2, 0.7, false, 0.45);
    } else if (dk === 'windsock') { if (!drawFlag('deco/sock', o.x + 0.06, base + 3.5, 1.4, 0.48, o.x, 0.24)) drawCloth(o.x + 0.05, base + 3.5, 1.3, 0.4, '#ff7a1a', '#f4f1e8', o.x, 0.55); }
    else if (dk === 'lightning_rod' && L.stormy) {
      var ph = (t * 0.6 + hash(o._v, 3) * 3) % 3;
      if (ph < 0.22) {
        X = sx(o.x); Y = sy(base + 5.6);
        ctx.strokeStyle = '#eaf4ff'; ctx.lineWidth = max(1, 0.05 * p); ctx.beginPath(); ctx.moveTo(X, Y);
        for (k = 1; k <= 4; k++) ctx.lineTo(X + (hash(k, floor(t * 20)) - 0.5) * 0.6 * p, Y - k * 0.5 * p);
        ctx.stroke(); addLight(o.x, base + 5.6, 2.6, 0.6, 1);
      }
    }
  }
  // the painted ground stays as long as there is room for it (a whole stage is 45 to 100 MB)
  var lastTile = null;
  function tileRoom() { return (onPhone() ? 130 : 220) * 1048576; }
  function putTile(i) {
    var t = buildTile(i); if (!t) { tileFail(); return null; }
    t.b = t.cv ? t.cv.width * t.cv.height * 4 : 0; L.bytes += t.b; L.tiles[i] = t; L.count++; lastTile = t; return t;
  }
  function takeTile(k) { L.bytes -= L.tiles[k].b || 0; poolTile(L.tiles[k]); delete L.tiles[k]; L.count--; }
  function sceneOn() { var a = RB.story, b = RB.storyLevels; try { return !!(a && a.playing && a.playing() || b && b.playing && b.playing()); } catch (e) { return false; } }
  function drawTerrain() {
    if (!L) return;
    var p = view.ppm, wx0 = view.x - (W * view.ax + view.ox) / p - 0.5, wx1 = wx0 + W / p + 1,
      i0 = floor(wx0 / TILE), i1 = floor(wx1 / TILE), i, t, k, built = 0;
    var hk = mod('renderPlaces', 'hang') ? RB.renderPlaces.hangKind(L.def) : '', hung = hk && RB.renderPlaces.hangReady(hk);      // painted undersides and deep ground (js/render-places.js)
    if (hung) hangRock(hk, wx0, wx1, true); else if (L.sky) drawUndersides();
    for (i = i0; i <= i1; i++) {
      t = L.tiles[i];
      if (!t) {
        if (frameNo < L.retryAt) continue;
        t = putTile(i); if (!t) continue; built++;
      }
      if (t.empty) continue;
      var dx = floor(sx(t.x0)), dy = floor(sy(t.yTop)), dw = ceil(TILE * p) + 1, dh = ceil((t.yTop - t.yBot) * p) + 1;
      if (dy < H && dy + dh > 0) ctx.drawImage(t.cv, dx, dy, dw, dh);
      var by = dy + dh - 1;
      if (by < H && !L.sky) {
        ctx.fillStyle = L.level.leap && t.x0 > L.level.leap.glassX - 4.2 && RB.renderPlaces ? RB.renderPlaces.LEAP_DEEP : L.deep;
        for (k = 0; k < t.spans.length; k++) ctx.fillRect(floor(sx(t.spans[k][0])), by, ceil((t.spans[k][1] - t.spans[k][0]) * p) + 1, H - by);
      }
    }
    if (hung) hangRock(hk, wx0, wx1, false);
    if (!built && !L.tiles[i1 + 1] && frameNo >= L.retryAt) {
      putTile(i1 + 1);
    }
    // keep what is on screen plus a margin (the view spans more tiles when zoomed out at speed)
    var keep = (i1 - i0) / 2 + 3;
    // a scene in the middle of the ride needs up to 250 MB for its own rooms and heads, and the canvases of a page may hold 384 MB on an iPhone: the ground outside the picture makes room for it
    if (L.bytes > 40 * 1048576 && onPhone() && sceneOn()) { for (k in L.tiles) if (abs(k - (i0 + i1) / 2) > keep) takeTile(k); while (tilePool.length > 2) freeCv(tilePool.pop()); }
    if (L.count > 2 * keep + 3 && L.bytes > tileRoom()) {
      var mid = (i0 + i1) / 2;
      for (k in L.tiles) if (mid - k > keep) takeTile(k);      // first what lies behind the rider
      if (L.bytes > tileRoom()) for (k in L.tiles) if (k - mid > keep) { takeTile(k); if (L.bytes < tileRoom() * 0.9) break; }
    }
  }
  // a tile could not get a 2D context: free every cache that can be rebuilt and try again shortly
  function tileFail() {
    var k, mid = view.x / TILE;
    L.retryAt = frameNo + 20;
    for (k in L.tiles) if (abs(k - mid) > 3) takeTile(k);
    while (tilePool.length > 2) tilePool.pop();
    resetSprites(false);
  }

  // ------------------------------------------------------------------ sprites
  var spr = {}, sprN = 0, sprDead = [], NOBRUSH = { lampcone: 1, wt_stone: 1, wt_steel: 1, wt_hill: 1 }, SEAMLESS = { norim: 1, dim: 0.3 };
  // now = true: nothing is being drawn with these sprites, free them at once. now = false: a caller may
  // still hold a sprite returned earlier in this frame (drawing a 0x0 canvas throws), so the canvases are
  // parked and freed at the start of the next frame.
  function resetSprites(now) {
    var k;
    if (now) flushSprites();
    for (k in spr) { if (now) freeCv(spr[k].cv); else sprDead.push(spr[k].cv); }
    spr = {}; sprN = 0;
  }
  function flushSprites() { while (sprDead.length) freeCv(sprDead.pop()); }
  function sprite(key, w, h, ax, ay, paint) {
    var s = spr[key]; if (s) return s;
    if (sprN > 120) resetSprites(false);
    var c = mk(ceil(w * SPPM), ceil(h * SPPM)), c2 = c2d(c);
    s = { cv: c, w: w, h: h, ax: ax, ay: ay, ok: !!c2 };
    if (c2) {
      c2.setTransform(SPPM, 0, 0, -SPPM, ax * SPPM, (h - ay) * SPPM);
      c2.lineCap = 'round'; c2.lineJoin = 'round';
      withPen(c2, paint);
      if (!NOBRUSH[key]) paintSprite(c, c2, strHash(key) % 997, /^(wt_|hall_|cave)/.test(key) ? SEAMLESS : null);
    }
    spr[key] = s; sprN++;
    return s;
  }
  function drawSprite(s, wx, wy, rot, flip) {
    if (!s.ok) return;
    var p = view.ppm, X = sx(wx), Y = sy(wy);
    if (!rot && !flip) { ctx.drawImage(s.cv, X - s.ax * p, Y - (s.h - s.ay) * p, s.w * p, s.h * p); return; }
    ctx.save(); ctx.translate(X, Y); if (rot) ctx.rotate(-rot); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(s.cv, -s.ax * p, -(s.h - s.ay) * p, s.w * p, s.h * p);
    ctx.restore();
  }

  // ------------------------------------------------------------------ bike (design space: metres, y up,
  // origin = midpoint between the two axles at rest, at axle height; +x = forward)
  var STARTER_VIS = { frame: 'citybike_olive', motor: 'friction_dc', energy: 'lead_battery', tires: 'old_city', brakes: 'left_only', suspension: 'rigid', armor: 'none', weapon: 'none', extra: 'none' };
  var FRAME_WB = { citybike_olive: 1.08, bmx_rust: 1.0, chopper_scrap: 1.28, moto_frame: 1.22, warrig_frame: 1.36, raider_frame: 1.24, knight_frame: 1.3, corsaro_rig: 1.5,
    // v6 "Follia" frames
    luzzu_boat: 1.4, cattedrale_festa: 1.42, drago_chopper: 1.44, veliero_sail: 1.48, monociclo: 1.54, talpa_drill: 1.48, draisina_ghost: 1.5, elefante_exo: 1.56,
    // v13 world-3 frames
    jet_wing: 1.44, biplane_frame: 1.46, hover_frame: 1.45 };   // = the physics wheelbases
  // v6: per-slot upgrade levels 0..10 (1..5 normal, 6..10 "Follia"), optional slot tints, fury flag — set by bikeBody from the pose
  var bU = null, bCols = null, bFury = false, bBoost = false, bWind = 0, bVx = 0, bWa0 = 0;
  var UPG_SLOTS = ['frame', 'motor', 'energy', 'tires', 'brakes', 'suspension', 'armor', 'weapon', 'extra'];
  function UL(slot) { var v = bU ? +bU[slot] : 0; return v > 0 ? (v > 10 ? 10 : floor(v)) : 0; }
  var HEXRE = /^#[0-9a-fA-F]{6}$/;
  function tc(slot, def) { var c = bCols ? bCols[slot] : null; return (typeof c === 'string' && HEXRE.test(c)) ? c : def; }
  var FESTA = ['#ff3b3b', '#ffd34d', '#62f1ff', '#7dff9a', '#ff7ad9'];
  var HEAT = []; (function () { for (var i = 0; i <= 10; i++) HEAT.push(i < 2 ? '#b4b8be' : i < 6 ? mix('#b4b8be', '#ff7a1a', (i - 1) / 5) : mix('#ff7a1a', '#fff1c0', (i - 6) * 0.2)); })();
  var visIn = null, visOut = null;
  function normVis(v) {
    if (v && v === visIn) return visOut;
    var o = {}, k, s = v || {};
    for (k in STARTER_VIS) o[k] = (typeof s[k] === 'string' && s[k]) ? s[k] : STARTER_VIS[k];
    var w4 = RB.renderW4;
    if (!FRAME_WB[o.frame] && w4 && w4.wheelbase && w4.wheelbase[o.frame]) FRAME_WB[o.frame] = w4.wheelbase[o.frame];
    if (!FRAME_WB[o.frame]) o.frame = 'citybike_olive'; o.parts = s.parts || null;
    visIn = v || null; visOut = o;
    return o;
  }
  var geoCache = {};
  function geo(kind, hw, r) {
    var key = kind + '|' + hw.toFixed(3) + '|' + r.toFixed(3), G = geoCache[key];
    if (G) return G;
    G = { kind: kind, hw: hw, r: r, pedals: false, peg: null };
    var g4 = FRAMES[kind] ? null : call4('geo', kind, hw, r);
    if (g4) { for (var gk in g4) G[gk] = g4[gk]; G.w4 = true; }
    else if (kind === 'bmx_rust') {
      G.col = '#a8552b'; G.th = 0.055; G.pedals = true;
      G.bb = [-0.05, -0.02]; G.st = [-0.19, 0.33]; G.ht = [hw - 0.21, 0.54]; G.hb = [hw - 0.165, 0.37];
      G.seat = [-0.22, 0.43]; G.grip = [hw - 0.27, 0.86]; G.rack = [-hw + 0.02, r + 0.12]; G.eng = [0.07, 0.15];
      G.shock = [-0.17, 0.3];
    } else if (kind === 'chopper_scrap') {
      G.col = '#45434a'; G.th = 0.06;
      G.bb = [0.02, -0.06]; G.st = [-hw + 0.14, 0.33]; G.ht = [hw - 0.40, 0.70]; G.hb = [hw - 0.34, 0.52];
      G.seat = [-hw + 0.30, 0.38]; G.grip = [hw - 0.47, 1.0]; G.rack = [-hw - 0.02, r + 0.14]; G.eng = [-0.02, 0.17];
      G.peg = [0.26, -0.03]; G.shock = [-hw + 0.2, 0.33];
    } else if (kind === 'moto_frame') {
      G.col = '#c23b22'; G.th = 0.036;
      G.bb = [-0.12, 0.05]; G.st = [-0.22, 0.44]; G.ht = [hw - 0.30, 0.64]; G.hb = [hw - 0.25, 0.45];
      G.seat = [-0.16, 0.56]; G.grip = [hw - 0.40, 0.75]; G.rack = [-hw + 0.10, 0.68]; G.eng = [0.02, 0.17];
      G.peg = [-0.10, 0.0]; G.shock = [-0.2, 0.42];
    } else if (kind === 'warrig_frame') {
      G.col = '#75654a'; G.th = 0.085;
      G.bb = [-0.30, -0.06]; G.st = [-0.28, 0.56]; G.ht = [hw - 0.34, 0.74]; G.hb = [hw - 0.28, 0.50];
      G.seat = [-0.26, 0.69]; G.grip = [hw - 0.50, 0.96]; G.rack = [-hw, r + 0.20]; G.eng = [-0.04, 0.2];
      G.peg = [-0.02, -0.03]; G.shock = [-0.3, 0.5];
    } else if (kind === 'raider_frame') {
      G.col = '#6a2f1c'; G.th = 0.05;
      G.bb = [-0.1, 0.02]; G.st = [-0.24, 0.42]; G.ht = [hw - 0.32, 0.66]; G.hb = [hw - 0.26, 0.46];
      G.seat = [-0.2, 0.52]; G.grip = [hw - 0.44, 0.82]; G.rack = [-hw + 0.06, r + 0.16]; G.eng = [0.02, 0.17];
      G.peg = [-0.06, -0.02]; G.shock = [-0.2, 0.4];
    } else if (kind === 'knight_frame') {
      G.col = '#9aa0aa'; G.th = 0.07;
      G.bb = [-0.16, 0.0]; G.st = [-0.26, 0.5]; G.ht = [hw - 0.33, 0.7]; G.hb = [hw - 0.27, 0.48];
      G.seat = [-0.22, 0.62]; G.grip = [hw - 0.46, 0.9]; G.rack = [-hw + 0.02, r + 0.18]; G.eng = [0.0, 0.18];
      G.peg = [-0.04, -0.02]; G.shock = [-0.26, 0.46];
    } else if (kind === 'corsaro_rig') {
      G.col = '#4a3a33'; G.th = 0.095;
      G.bb = [-0.3, -0.04]; G.st = [-0.32, 0.6]; G.ht = [hw - 0.36, 0.8]; G.hb = [hw - 0.3, 0.54];
      G.seat = [-0.3, 0.74]; G.grip = [hw - 0.54, 1.02]; G.rack = [-hw - 0.02, r + 0.24]; G.eng = [-0.02, 0.22];
      G.peg = [0.0, -0.03]; G.shock = [-0.34, 0.54];
    } else if (kind === 'luzzu_boat' || kind === 'veliero_sail' || kind === 'cattedrale_festa') {
      G.col = kind === 'luzzu_boat' ? '#2a63b8' : kind === 'veliero_sail' ? '#6a4a2b' : '#d8c08a'; G.th = 0.06;
      G.bb = [-0.22, -0.03]; G.st = [-0.26, 0.5]; G.ht = [hw - 0.32, 0.72]; G.hb = [hw - 0.26, 0.5];
      G.seat = [-0.22, 0.65]; G.grip = [hw - 0.48, 0.94]; G.rack = [-hw + 0.04, r + 0.2]; G.eng = [0.0, 0.18];
      G.peg = [-0.04, -0.02]; G.shock = [-0.26, 0.46];
    } else if (kind === 'drago_chopper') {
      G.col = '#2f6b3a'; G.th = 0.06;
      G.bb = [0.0, -0.05]; G.st = [-hw + 0.16, 0.36]; G.ht = [hw - 0.38, 0.72]; G.hb = [hw - 0.32, 0.52];
      G.seat = [-hw + 0.34, 0.42]; G.grip = [hw - 0.46, 1.0]; G.rack = [-hw + 0.0, r + 0.14]; G.eng = [-0.02, 0.17];
      G.peg = [0.24, -0.03]; G.shock = [-hw + 0.22, 0.34];
    } else if (kind === 'monociclo') {
      G.col = '#c9a227'; G.th = 0.05;
      G.bb = [-0.08, -0.02]; G.st = [-0.2, 0.45]; G.ht = [hw - 0.3, 0.62]; G.hb = [hw - 0.24, 0.44];
      G.seat = [-0.2, 0.58]; G.grip = [hw - 0.42, 0.82]; G.rack = [-hw + 0.1, r + 0.12]; G.eng = [0.02, 0.16];
      G.peg = [-0.06, -0.02]; G.shock = [-0.2, 0.4];
    } else if (kind === 'talpa_drill') {
      G.col = '#7a5a3a'; G.th = 0.07;
      G.bb = [-0.24, -0.05]; G.st = [-0.27, 0.52]; G.ht = [hw - 0.36, 0.7]; G.hb = [hw - 0.3, 0.48];
      G.seat = [-0.24, 0.64]; G.grip = [hw - 0.52, 0.92]; G.rack = [-hw + 0.02, r + 0.18]; G.eng = [-0.02, 0.2];
      G.peg = [-0.04, -0.03]; G.shock = [-0.28, 0.48];
    } else if (kind === 'draisina_ghost') {
      G.col = '#3a4a48'; G.th = 0.05;
      G.bb = [-0.1, 0.0]; G.st = [-0.22, 0.42]; G.ht = [hw - 0.28, 0.62]; G.hb = [hw - 0.22, 0.42];
      G.seat = [-0.2, 0.52]; G.grip = [hw - 0.44, 0.84]; G.rack = [-hw + 0.06, r + 0.1]; G.eng = [0.02, 0.16];
      G.peg = [-0.06, 0.0]; G.shock = [-0.2, 0.38];
    } else if (kind === 'elefante_exo') {
      G.col = '#4a4f57'; G.th = 0.08;
      G.bb = [-0.28, -0.04]; G.st = [-0.3, 0.56]; G.ht = [hw - 0.4, 0.78]; G.hb = [hw - 0.34, 0.52];
      G.seat = [-0.28, 0.7]; G.grip = [hw - 0.56, 1.0]; G.rack = [-hw + 0.0, r + 0.22]; G.eng = [-0.02, 0.2];
      G.peg = [0.0, -0.03]; G.shock = [-0.32, 0.52];
    } else if (kind === 'jet_wing' || kind === 'hover_frame') {
      G.col = kind === 'jet_wing' ? '#5a6470' : '#d3dae4'; G.th = 0.052;
      G.bb = [-0.14, 0.0]; G.st = [-0.24, 0.46]; G.ht = [hw - 0.32, 0.66]; G.hb = [hw - 0.26, 0.46];
      G.seat = [-0.2, 0.58]; G.grip = [hw - 0.44, 0.86]; G.rack = [-hw + 0.04, r + 0.16]; G.eng = [0.0, 0.17];
      G.peg = [-0.06, -0.02]; G.shock = [-0.22, 0.42];
    } else if (kind === 'biplane_frame') {
      G.col = '#5f6e4a'; G.th = 0.05;
      G.bb = [-0.16, 0.0]; G.st = [-0.26, 0.48]; G.ht = [hw - 0.32, 0.68]; G.hb = [hw - 0.26, 0.46];
      G.seat = [-0.22, 0.6]; G.grip = [hw - 0.46, 0.88]; G.rack = [-hw + 0.02, r + 0.16]; G.eng = [0.0, 0.18];
      G.peg = [-0.04, -0.02]; G.shock = [-0.24, 0.44];
    } else {
      G.kind = 'citybike_olive'; G.col = '#7f8b5c'; G.th = 0.048; G.pedals = true;
      G.bb = [-0.12, -0.03]; G.st = [-0.25, 0.50]; G.ht = [hw - 0.24, 0.62]; G.hb = [hw - 0.19, 0.43];
      G.seat = [-0.28, 0.64]; G.grip = [hw - 0.40, 0.80]; G.rack = [-hw - 0.08, r + 0.12]; G.eng = [0.10, 0.2];
      G.shock = [-0.22, 0.42];
    }
    G.jet = [(-hw + G.bb[0]) * 0.5 - 0.04, max(0.26, r * 0.55 + 0.08)];
    geoCache[key] = G;
    return G;
  }

  var bR = [0, 0], bF = [0, 0], bExh = [0, 0], bMot = [0, 0], bT = 0, bThr = 0, bAng = 0, bSpd = 0, ikT = [0, 0, 0, 0];
  function ik(ax, ay, bx, by, l1, l2, s) {
    var dx = bx - ax, dy = by - ay, d = sqrt(dx * dx + dy * dy) || 1e-4, dd = min(d, l1 + l2 - 1e-3);
    var a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), h = sqrt(max(0, l1 * l1 - a * a)), ux = dx / d, uy = dy / d;
    ikT[0] = ax + ux * a - uy * h * s; ikT[1] = ay + uy * a + ux * h * s;
    ikT[2] = ax + ux * dd; ikT[3] = ay + uy * dd;
  }

  // ut / ub = tyre / brake upgrade level 0..10 (0 = the plain look)
  var P4 = { slot: '', G: null, vis: null, pose: null, rear: null, front: null, mot: null, exh: null, x: 0, y: 0, r: 0, ang: 0, t: 0, thr: 0, spd: 0, level: 0, boost: false, brake: false, fury: false, fire: 0, wob: 0 };
  // a part kind this file does not know: RB.renderW4.part(ctx, kind, o) → true if drawn. bike space: metres, y up
  function part4(slot, kind, G, vis, pose) {
    if (!kind || kind === 'none' || !mod('renderW4', 'part')) return false;
    P4.slot = slot; P4.G = G; P4.vis = vis; P4.pose = pose; P4.rear = bR; P4.front = bF; P4.mot = bMot; P4.exh = bExh; P4.t = bT; P4.thr = bThr; P4.spd = bSpd; P4.cols = bCols;
    P4.level = bU ? +bU[slot] || 0 : 0; P4.boost = bBoost; P4.brake = bBrake; P4.fury = bFury; P4.fire = (pose && pose.fire) || 0; P4.r = G ? G.r : P4.r;
    g.save();
    var ok = call4('part', g, kind, P4);
    g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    return !!ok;
  }
  var KNOWN_TIRE = { old_city: 1, fat: 1, knobby: 1, spiked: 1, cog_wheels: 1, cushion_tires: 1, tracks: 1 };
  function wheel(x, y, r, ang, tire, brake, hubMotor, wob, ut, ub) {
    if (!KNOWN_TIRE[tire]) { P4.x = x; P4.y = y; P4.r = r; P4.ang = ang; P4.wob = wob; if (part4('tires', tire, null, null, null)) return; }
    var old = tire === 'old_city', fat = tire === 'fat', knob = tire === 'knobby', spk = tire === 'spiked', cog = tire === 'cog_wheels', cush = tire === 'cushion_tires';
    var tw = cush ? 0.115 : fat ? 0.125 : knob ? 0.078 : spk ? 0.088 : cog ? 0.07 : 0.05, i, a, n;
    ut = ut > 0 ? ut : 0; ub = ub > 0 ? ub : 0;
    g.save(); g.translate(x, y); g.rotate(ang);
    if (wob > 0.02) { g.translate(wob * 0.014, 0); g.scale(1 + wob * 0.04, 1 - wob * 0.1); }   // buckled rim: an egg that rolls
    if (cog && fPic('p_cog', 0, 0, 0, r / 0.35, r / 0.35)) { if (brake === 'disc' || brake === 'hydraulic' || ub > 0) { Ri(0, 0, r * 0.42, 0.045, HEAT[ub]); g.setLineDash([0.02, 0.045]); Ri(0, 0, r * 0.42, 0.02, '#5d6066'); g.setLineDash([]); } g.restore(); return; }
    if (cog) {
      // brass gear: square teeth all round, a dark tyre band inside them
      g.fillStyle = tc('tires', '#9a6f24'); g.beginPath();
      for (i = 0; i < 16; i++) {
        a = i * TAU / 16;
        g.moveTo(cos(a - 0.1) * (r - 0.05), sin(a - 0.1) * (r - 0.05)); g.lineTo(cos(a - 0.085) * (r + 0.012), sin(a - 0.085) * (r + 0.012));
        g.lineTo(cos(a + 0.085) * (r + 0.012), sin(a + 0.085) * (r + 0.012)); g.lineTo(cos(a + 0.1) * (r - 0.05), sin(a + 0.1) * (r - 0.05));
      }
      g.fill();
      Ri(0, 0, r - 0.06, 0.05, '#c9a24a'); Ri(0, 0, r - 0.085, 0.012, '#6b4a1a');
    } else Ri(0, 0, r - tw / 2, tw, old ? '#2b2927' : cush ? '#2a3442' : '#19181a');
    g.lineCap = 'butt';
    if (cog) { for (i = 0; i < 8; i++) { a = i * TAU / 8 + 0.2; Ci(cos(a) * (r - 0.06), sin(a) * (r - 0.06), 0.011, '#5a3f14'); } }
    else if (old) Ri(0, 0, r - tw - 0.004, 0.012, '#7b6a52');
    else if (spk) {
      g.fillStyle = '#cfc9bc'; g.beginPath();
      for (i = 0; i < 12; i++) {
        a = i * TAU / 12;
        g.moveTo(cos(a - 0.08) * (r - 0.012), sin(a - 0.08) * (r - 0.012));
        g.lineTo(cos(a) * (r + 0.07), sin(a) * (r + 0.07));
        g.lineTo(cos(a + 0.08) * (r - 0.012), sin(a + 0.08) * (r - 0.012));
      }
      g.fill();
      g.setLineDash([0.03, 0.06]); Ri(0, 0, r - 0.014, 0.026, '#050505'); g.setLineDash([]);
    } else if (cush) {
      Ri(0, 0, r - tw * 0.55, 0.035, '#3d4a5c'); Ri(0, 0, r - tw * 0.2, 0.012, '#55657a');
      g.globalAlpha = 0.55 + 0.3 * sin(bT * 6); Ri(0, 0, r - 0.01, 0.022, '#62b8ff'); g.globalAlpha = 1;
    } else { g.setLineDash([0.045, 0.05]); Ri(0, 0, r - 0.014, fat ? 0.036 : 0.028, '#050505'); g.setLineDash([]); }
    var ri = r - tw - 0.018;
    if (cog) ri = r - 0.11;
    Ri(0, 0, ri, 0.03, old ? '#a39c8e' : fat ? '#2c2d31' : spk ? '#5b554d' : cog ? '#7a5a22' : '#c4bdaa');
    if (fat) Ri(0, 0, ri - 0.03, 0.012, ORANGE);
    if (knob) Ri(0, 0, ri - 0.028, 0.01, CYAN);
    if (cush) Ri(0, 0, ri - 0.03, 0.014, '#62b8ff');
    n = old ? 12 : knob ? 8 : fat ? 5 : cog ? 4 : 6;
    g.strokeStyle = old ? '#b9b3a7' : knob ? '#d6d0c0' : fat ? '#3a3c42' : cog ? '#8a6320' : '#77716a';
    g.lineWidth = old ? 0.008 : knob ? 0.014 : fat ? 0.055 : cog ? 0.05 : 0.03; g.beginPath();
    for (i = 0; i < n; i++) {
      a = i * TAU / n;
      g.moveTo(cos(a) * 0.03, sin(a) * 0.03);
      g.lineTo(cos(a + (old ? 0.45 : 0)) * ri, sin(a + (old ? 0.45 : 0)) * ri);
    }
    g.stroke();
    if (brake === 'disc' || brake === 'hydraulic' || ub > 0) {
      var dr = r * (brake === 'hydraulic' ? 0.5 : 0.42);
      Ri(0, 0, dr, 0.045 + (ub > 5 ? 0.012 : 0), HEAT[ub]); g.setLineDash([0.02, 0.045]); Ri(0, 0, dr, 0.02, ub > 3 ? '#3a2a22' : '#5d6066'); g.setLineDash([]);
      if (ub > 5) { g.globalAlpha = 0.25 + 0.12 * (ub - 5) * (0.75 + 0.25 * sin(bT * 13)); Ri(0, 0, dr, 0.1, '#ff5a1a'); g.globalAlpha = 1; }
    }
    if (ut > 0) {
      // upgraded tyres: deeper lugs → spikes → glowing rims (sparks come from the emitter)
      var lu = ut > 5 ? 5 : ut;
      g.setLineDash([0.03, 0.045]); Ri(0, 0, r - 0.004 + lu * 0.002, 0.014 + lu * 0.006, '#0b0b0b'); g.setLineDash([]);
      if (ut >= 3) {
        var ns = 6 + 2 * min(ut, 7), sl = 0.025 + 0.012 * min(ut - 2, 6);
        for (var pass = 0; pass < (ut >= 8 ? 2 : 1); pass++) {
          g.fillStyle = pass ? '#ff7a1a' : '#cfc9bc'; g.beginPath();
          for (i = 0; i < ns; i++) {
            a = (i + 0.5) * TAU / ns;
            var r0 = pass ? r + sl * 0.55 : r - 0.01, r1 = r + sl, aw = pass ? 0.03 : 0.07;
            g.moveTo(cos(a - aw) * r0, sin(a - aw) * r0); g.lineTo(cos(a) * r1, sin(a) * r1); g.lineTo(cos(a + aw) * r0, sin(a + aw) * r0);
          }
          g.fill();
        }
      }
      if (ut >= 6) {
        g.globalAlpha = 0.55 + 0.35 * sin(bT * 8);
        Ri(0, 0, ri, 0.026 + (ut - 6) * 0.004, ut >= 9 ? '#ff3bd0' : ut >= 8 ? '#ff7a1a' : CYAN);
        g.globalAlpha = 1;
      }
    }
    if (hubMotor) {
      Ci(0, 0, 0.135, '#22252b'); Ri(0, 0, 0.1, 0.018, CYAN);
      for (i = 0; i < 3; i++) Ci(cos(i * 2.094) * 0.06, sin(i * 2.094) * 0.06, 0.014, '#9aa0a6');
    } else { Ci(0, 0, 0.045, '#55585e'); Ci(0, 0, 0.02, '#c9ccd2'); }
    g.lineCap = 'round';
    if (bPaint && !cog && r * bScale > 9) { var ty = (tw > 0.1 ? bPaint.tyre_fat : bPaint.tyre), tq = (r + 0.002) / 98; g.rotate(-ang); g.strokeStyle = 'rgba(255,240,210,0.75)'; g.lineWidth = 0.011; g.beginPath(); g.arc(0, 0, ri + 0.004, 1.7, 2.35); g.moveTo(cos(2.45) * (ri + 0.004), sin(2.45) * (ri + 0.004)); g.arc(0, 0, ri + 0.004, 2.45, 2.75); g.stroke(); g.strokeStyle = 'rgba(42,16,48,0.38)'; g.lineWidth = 0.034; g.beginPath(); g.arc(0, 0, ri, -1.75, 0.35); g.stroke(); g.scale(tq, -tq); g.drawImage(ty.img, -100, -100, 200, 200); }      // the light stays while the wheel turns
    g.restore();
  }

  // v5 "I cingoli": a rusty excavator track belt around both wheels. Design space, rear axle (ax,ay) → front (bx,by).
  // r = contact radius (belt outer face). wa = rear wheel angle (links + sprocket turn with it). brake/hub as wheel().
  var TRK_RUST = '#7a5233', TRK_DARK = '#2e2219', TRK_LINK = '#9a6a3c', TRK_PIN = '#c9b89a';
  function trackPart(ax, ay, bx, by, r, wa, wob, brake, hubMotor) {
    var dx = bx - ax, dy = by - ay, D = sqrt(dx * dx + dy * dy) || 1e-3, th = atan2(dy, dx), i, a, x;
    var Rb = r - 0.04, roll = -wa * r;                        // belt centre-line radius, belt travel (m)
    g.save(); g.translate(ax, ay); g.rotate(th);
    if (wob > 0.3) g.translate(0, sin(wa * 3) * 0.008 * wob);
    function loop(rr) { g.beginPath(); g.arc(D, 0, rr, PI / 2, -PI / 2, true); g.arc(0, 0, rr, -PI / 2, -PI * 1.5, true); g.closePath(); }
    // belt body, grousers (outer teeth), link plates, pins — dashes travel with the belt
    loop(Rb); g.lineJoin = 'round'; g.lineCap = 'butt';
    g.strokeStyle = TRK_DARK; g.lineWidth = 0.1; g.stroke();
    loop(Rb + 0.045); g.setLineDash([0.04, 0.05]); g.lineDashOffset = roll; g.strokeStyle = '#1c1410'; g.lineWidth = 0.035; g.stroke();
    loop(Rb); g.setLineDash([0.068, 0.022]); g.lineDashOffset = roll; g.strokeStyle = TRK_RUST; g.lineWidth = 0.072; g.stroke();
    g.setLineDash([0.02, 0.07]); g.lineDashOffset = roll - 0.024; g.strokeStyle = TRK_LINK; g.lineWidth = 0.03; g.stroke();
    loop(Rb - 0.026); g.setLineDash([0.014, 0.076]); g.lineDashOffset = roll + 0.03; g.strokeStyle = TRK_PIN; g.lineWidth = 0.016; g.stroke();
    g.setLineDash([]); g.lineDashOffset = 0;
    // a few voxel rust blotches that ride along the top run
    for (i = 0; i < 4; i++) {
      x = (((i * 0.37 + roll) % D) + D) % D;
      Bf(x - 0.02, Rb - 0.012, 0.04, 0.026, i % 2 ? '#a3562a' : '#5d3a20');
    }
    // bogie beam with rivets
    var ri = Rb - 0.05;
    B(0, -0.045, D, 0.09, '#5b4636');
    Bf(0, 0.02, D, 0.018, '#8a6a4a');
    for (x = 0.16; x < D - 0.1; x += 0.17) Ci(x, 0, 0.013, TRK_PIN);
    // road wheels along the lower run
    var nr = D > 1.15 ? 3 : 2, rw = min(0.1, ri * 0.42), ra = roll / rw;
    for (i = 1; i <= nr; i++) {
      x = D * i / (nr + 1);
      Ci(x, -ri + rw, rw, '#3b2c22'); Ri(x, -ri + rw, rw - 0.016, 0.022, '#8d6a48');
      for (a = 0; a < 3; a++) T(x, -ri + rw, x + cos(-ra + a * 2.094) * rw * 0.6, -ri + rw + sin(-ra + a * 2.094) * rw * 0.6, 0.016, '#5e4634');
      Ci(x, -ri + rw, 0.018, TRK_PIN);
    }
    // drive sprocket (rear) and idler (front)
    function hub(cx, sprocket) {
      Ci(cx, 0, ri, '#3a2a1f');
      if (sprocket) {
        g.fillStyle = '#6b4a2f'; g.beginPath();
        for (i = 0; i < 10; i++) { a = wa + i * TAU / 10; g.moveTo(cx + cos(a - 0.12) * (ri - 0.03), sin(a - 0.12) * (ri - 0.03)); g.lineTo(cx + cos(a) * (ri + 0.012), sin(a) * (ri + 0.012)); g.lineTo(cx + cos(a + 0.12) * (ri - 0.03), sin(a + 0.12) * (ri - 0.03)); }
        g.fill();
      }
      Ri(cx, 0, ri - 0.045, 0.03, sprocket ? '#a0764c' : '#8d6a48');
      for (i = 0; i < 5; i++) { a = wa + i * TAU / 5; Ci(cx + cos(a) * (ri - 0.09), sin(a) * (ri - 0.09), 0.022, '#22180f'); }
      if (sprocket && hubMotor) { Ci(cx, 0, 0.12, '#22252b'); Ri(cx, 0, 0.09, 0.016, CYAN); }
      else { Ci(cx, 0, 0.05, '#55585e'); Ci(cx, 0, 0.022, '#c9ccd2'); }
      if (brake === 'disc' || brake === 'hydraulic') Ri(cx, 0, ri * 0.55, 0.03, '#b4b8be');
    }
    hub(0, true); hub(D, false);
    g.restore();
    g.lineCap = 'round'; g.lineJoin = 'round';
  }

  function drivetrain(G, ca) {
    var bb = G.bb;
    Ci(bb[0], bb[1], 0.085, '#3a3733'); Ri(bb[0], bb[1], 0.07, 0.012, '#8d877c');
    Ln([bb[0], bb[1] + 0.085, bR[0], bR[1] + 0.038], 0.014, '#5d4a37');
    Ln([bb[0], bb[1] - 0.085, bR[0], bR[1] - 0.038], 0.014, '#5d4a37');
    Ci(bR[0], bR[1], 0.04, '#4a4640');
  }

  var FRAMES = {
    citybike_olive: function (G, vis) {
      var c = G.col, d = shade(c, -0.18), bb = G.bb, st = G.st, ht = G.ht, hb = G.hb, th = G.th, r = G.r, ry = G.rack[1], k;
      // black curved mudguards
      Ar(bR[0], bR[1], r + 0.055, 0.3, 3.5, 0.036, '#18181a');
      Ar(bF[0], bF[1], r + 0.055, 0.7, 2.95, 0.036, '#18181a');
      Ln([bR[0], bR[1], bR[0] + cos(2.95) * (r + 0.05), bR[1] + sin(2.95) * (r + 0.05)], 0.012, '#8d8d8d');
      Ln([bF[0], bF[1], bF[0] + cos(2.7) * (r + 0.05), bF[1] + sin(2.7) * (r + 0.05)], 0.012, '#8d8d8d');
      // rear luggage rack
      T(bR[0], bR[1], bR[0] - 0.2, ry - 0.02, 0.018, '#4a4a4c'); T(bR[0], bR[1], bR[0] + 0.1, ry - 0.02, 0.018, '#4a4a4c');
      T(st[0] - 0.02, st[1] - 0.06, bR[0] + 0.2, ry - 0.015, 0.018, '#4a4a4c');
      B(bR[0] - 0.34, ry - 0.03, 0.56, 0.03, '#3a3a3d');
      Gl(bR[0] - 0.355, ry - 0.07, 0.025, 0.04, '#d2281e');
      // diamond frame
      T(bb[0], bb[1], bR[0], bR[1], 0.036, d); T(st[0], st[1], bR[0], bR[1], 0.034, d);
      T(bb[0], bb[1], st[0], st[1], th, c);
      T(st[0], st[1] - 0.03, ht[0], ht[1] - 0.05, th, c);
      T(bb[0], bb[1], hb[0], hb[1] + 0.02, th * 1.1, c);
      T(hb[0], hb[1], ht[0], ht[1] + 0.02, th * 1.3, c);
      // rust spots
      Bf(st[0] - 0.02, st[1] - 0.09, 0.035, 0.05, '#8a4a22'); Bf(bb[0] + 0.16, bb[1] + 0.13, 0.05, 0.03, '#8a4a22');
      Bf(ht[0] - 0.2, ht[1] - 0.075, 0.06, 0.022, '#93552a'); Bf(bb[0] - 0.03, bb[1] + 0.2, 0.03, 0.05, '#93552a');
      // seat post + worn saddle
      T(st[0], st[1], st[0] - 0.03, st[1] + 0.12, 0.028, '#9a9a9a');
      B(G.seat[0] - 0.15, G.seat[1] - 0.035, 0.27, 0.06, '#2a211b'); Bf(G.seat[0] + 0.1, G.seat[1] - 0.03, 0.06, 0.035, '#2a211b');
      // stem, swept bars, grip
      var sx0 = ht[0] - 0.02, sy0 = ht[1] + 0.02;
      T(sx0, sy0, sx0 - 0.02, sy0 + 0.13, 0.03, '#a8a8a8');
      T(G.grip[0] + 0.04, G.grip[1], sx0 - 0.02, sy0 + 0.13, 0.028, '#2b2b2b');
      T(G.grip[0] - 0.07, G.grip[1] - 0.006, G.grip[0] + 0.04, G.grip[1], 0.046, '#101010');
      // headlamp
      B(ht[0] + 0.03, ht[1] - 0.07, 0.06, 0.06, '#b9bcc2'); Gl(ht[0] + 0.085, ht[1] - 0.06, 0.012, 0.04, '#ffe9a8');
      // DIY e-bike wiring: control box at the stem, coloured strands taped along the top tube to the rack
      B(ht[0] - 0.1, ht[1] + 0.1, 0.1, 0.065, '#151515');
      Bf(ht[0] - 0.09, ht[1] + 0.165, 0.014, 0.02, '#d22'); Bf(ht[0] - 0.068, ht[1] + 0.165, 0.014, 0.025, '#28f'); Bf(ht[0] - 0.046, ht[1] + 0.165, 0.014, 0.018, '#fc2');
      var wc = ['#d6281e', '#2a6fe0', '#f2c21e'];
      for (k = 0; k < 3; k++) {
        var o = (k - 1) * 0.016;
        g.strokeStyle = wc[k]; g.lineWidth = 0.012; g.beginPath();
        g.moveTo(ht[0] - 0.06 + o, ht[1] + 0.12);
        g.bezierCurveTo(ht[0] - 0.16, ht[1] - 0.1 + o * 2, st[0] + 0.3, st[1] + 0.13 + o * 3, st[0] + 0.07, st[1] + 0.035 + o);
        g.quadraticCurveTo(st[0] - 0.1, st[1] - 0.12 - o * 2, bR[0] - 0.06 + o * 4, ry + 0.1);
        g.stroke();
      }
      var ux = ht[0] - st[0], uy = ht[1] - 0.05 - (st[1] - 0.03), ul = sqrt(ux * ux + uy * uy); ux /= ul; uy /= ul;
      for (k = 0; k < 2; k++) {
        var px = st[0] + ux * ul * (0.32 + k * 0.4), py = st[1] - 0.03 + uy * ul * (0.32 + k * 0.4);
        T(px - ux * 0.018, py - uy * 0.018, px + ux * 0.018, py + uy * 0.018, th + 0.024, '#141414');
      }
      Ar(ht[0] + 0.07, ht[1] + 0.03, 0.11, -0.7, 2.6, 0.012, '#161616');
      Ar(ht[0] + 0.05, ht[1] - 0.07, 0.15, -1.0, 1.8, 0.012, '#161616');
    },
    bmx_rust: function (G, vis) {
      var c = G.col, d = shade(c, -0.2), bb = G.bb, st = G.st, ht = G.ht, hb = G.hb, th = G.th, K = G.rack;
      T(st[0] - 0.02, st[1], K[0] + 0.1, K[1] - 0.02, 0.02, '#444'); T(bR[0], bR[1], K[0] - 0.08, K[1] - 0.02, 0.02, '#444');
      B(K[0] - 0.16, K[1] - 0.028, 0.32, 0.028, '#333');
      T(bb[0], bb[1], bR[0], bR[1], 0.04, d); T(st[0], st[1], bR[0], bR[1], 0.038, d);
      T(bb[0], bb[1], st[0], st[1], th, c);
      T(st[0], st[1] - 0.02, ht[0], ht[1] - 0.06, th, c);
      T(bb[0], bb[1], hb[0], hb[1], th * 1.15, c);
      Pg([ht[0] - 0.02, ht[1] - 0.08, ht[0] - 0.18, ht[1] - 0.1, hb[0] - 0.12, hb[1] - 0.02, hb[0], hb[1] + 0.02], d);
      T(hb[0], hb[1], ht[0], ht[1] + 0.02, th * 1.25, c);
      Bf(bb[0] + 0.12, bb[1] + 0.1, 0.05, 0.03, '#6b2f14'); Bf(st[0] + 0.14, st[1] + 0.02, 0.06, 0.025, '#d9783a');
      T(st[0], st[1], st[0] - 0.02, st[1] + 0.07, 0.03, '#999');
      B(G.seat[0] - 0.11, G.seat[1] - 0.03, 0.22, 0.055, '#1d1d1f');
      T(ht[0] - 0.01, ht[1], ht[0] - 0.03, ht[1] + 0.1, 0.032, '#bbb');
      T(ht[0] - 0.03, ht[1] + 0.1, G.grip[0] + 0.03, G.grip[1] - 0.01, 0.03, '#cfcfcf');
      T(ht[0] - 0.05, ht[1] + 0.2, ht[0] + 0.03, ht[1] + 0.2, 0.024, '#cfcfcf');
      T(G.grip[0] - 0.06, G.grip[1], G.grip[0] + 0.04, G.grip[1], 0.046, '#101010');
      B(ht[0] + 0.035, ht[1] + 0.02, 0.028, 0.17, '#e9dfc4'); Gl(ht[0] + 0.04, ht[1] + 0.08, 0.02, 0.05, ORANGE);
      Bf(bR[0] - 0.02, bR[1] - 0.02, 0.1, 0.04, '#c9ccd2'); Bf(bF[0] - 0.02, bF[1] - 0.02, 0.1, 0.04, '#c9ccd2');
    },
    chopper_scrap: function (G, vis) {
      var c = G.col, d = shade(c, -0.22), bb = G.bb, s0 = G.st, ht = G.ht, hb = G.hb, hw = G.hw, r = G.r, K = G.rack, m0 = [-0.02, 0.45];
      Ar(bR[0], bR[1], r + 0.06, 0.5, 2.7, 0.05, '#2a2a2d');
      T(s0[0], s0[1], bR[0], bR[1], 0.05, d); T(bb[0], bb[1], bR[0], bR[1], 0.055, d);
      T(m0[0], m0[1], bb[0], bb[1], 0.045, d);
      T(m0[0], m0[1], ht[0], ht[1], 0.065, c); T(s0[0], s0[1], m0[0], m0[1], 0.06, c);
      T(bb[0], bb[1], hb[0], hb[1], 0.06, c);
      T(hb[0], hb[1], ht[0], ht[1] + 0.02, 0.075, c);
      Ln([ht[0] - 0.05, ht[1] + 0.012, m0[0] + 0.04, m0[1] + 0.03], 0.014, ORANGE);
      Bf(m0[0] + 0.1, m0[1] + 0.05, 0.06, 0.03, '#7a3a1c'); Bf(bb[0] + 0.1, bb[1] + 0.16, 0.05, 0.03, '#7a3a1c');
      T(-hw + 0.12, 0.33, -hw - 0.03, 0.84, 0.03, '#b9bcc2'); Ci(-hw - 0.03, 0.85, 0.03, ORANGE);
      B(-hw + 0.12, 0.34, 0.38, 0.075, '#5a3a22'); Bf(-hw + 0.12, 0.34, 0.05, 0.13, '#4a2f1b');
      B(K[0] - 0.16, K[1] - 0.028, 0.3, 0.028, '#333');
      T(ht[0], ht[1], ht[0] - 0.03, ht[1] + 0.08, 0.035, '#b9bcc2');
      T(G.grip[0] + 0.02, G.grip[1] - 0.02, ht[0] - 0.03, ht[1] + 0.08, 0.03, '#b9bcc2');
      T(G.grip[0] - 0.07, G.grip[1], G.grip[0] + 0.03, G.grip[1], 0.046, '#101010');
      Ci(ht[0] + 0.09, ht[1] - 0.05, 0.062, '#b9bcc2'); Ci(ht[0] + 0.105, ht[1] - 0.05, 0.038, '#ffe9a8');
      T(bb[0], bb[1], G.peg[0], G.peg[1], 0.03, '#777');
    },
    moto_frame: function (G, vis) {
      var c = G.col, k = '#2c2e33', pv = G.bb, f = G.st, a = G.ht, b = G.hb, hw = G.hw, r = G.r, cN = [0.0, 0.44], dN = [0.04, 0.1], th = G.th;
      Ar(bF[0], bF[1], r + 0.05, 0.6, 2.2, 0.04, c);
      T(pv[0], pv[1], bR[0], bR[1], 0.075, k);
      Pg([dN[0] + 0.1, dN[1] - 0.02, pv[0] - 0.02, -0.07, dN[0] - 0.04, -0.15, dN[0] + 0.14, -0.1], k);
      T(a[0], a[1], cN[0], cN[1], th, c); T(b[0], b[1], cN[0], cN[1], th, c); T(b[0], b[1], dN[0], dN[1], th, c);
      T(cN[0], cN[1], dN[0], dN[1], th, c); T(cN[0], cN[1], f[0], f[1], th, c); T(dN[0], dN[1], pv[0], pv[1], th, c);
      T(pv[0], pv[1], f[0], f[1], th, c); T(cN[0], cN[1], pv[0], pv[1], th, c);
      T(b[0], b[1], a[0], a[1] + 0.02, 0.07, k);
      Pg([f[0] - 0.02, f[1], -hw + 0.04, 0.6, -hw - 0.07, 0.67, -hw - 0.02, 0.72, f[0] + 0.14, 0.58, f[0] + 0.1, f[1]], '#3a3d44');
      Gl(-hw + 0.02, 0.655, 0.2, 0.016, CYAN); Gl(-hw - 0.07, 0.668, 0.03, 0.035, '#ff3b2f');
      B(-0.3, 0.505, 0.32, 0.06, '#17171a');
      if (vis.energy !== 'fuel_tank_big') {
        Pg([cN[0] - 0.06, cN[1] + 0.05, a[0] - 0.05, a[1] + 0.02, a[0] - 0.1, a[1] + 0.13, cN[0] + 0.02, cN[1] + 0.16, cN[0] - 0.05, cN[1] + 0.13], '#3a3d44');
        Gl(cN[0] + 0.02, cN[1] + 0.1, 0.16, 0.016, ORANGE);
      }
      Pg([a[0] + 0.03, a[1] + 0.12, a[0] + 0.14, a[1] + 0.02, a[0] + 0.12, a[1] - 0.1, a[0] + 0.03, a[1] - 0.08], '#3a3d44');
      Gl(a[0] + 0.105, a[1] - 0.06, 0.028, 0.07, '#ffe9a8');
      T(a[0], a[1] + 0.02, G.grip[0], G.grip[1], 0.03, '#222');
      T(G.grip[0] - 0.06, G.grip[1], G.grip[0] + 0.03, G.grip[1], 0.046, '#101010');
      B(G.rack[0] - 0.14, G.rack[1] - 0.025, 0.26, 0.025, '#2c2e33');
    },
    warrig_frame: function (G, vis) {
      var c = G.col, k = '#2b2c30', A = G.ht, Bn = G.hb, C = G.st, E = G.bb, D = [0.12, -0.08], hw = G.hw, r = G.r, K = G.rack, i;
      Ar(bR[0], bR[1], r + 0.07, 0.4, 2.8, 0.06, c); Ar(bF[0], bF[1], r + 0.07, 0.7, 2.3, 0.06, c);
      T(E[0], E[1], bR[0], bR[1], 0.09, k); T(C[0], C[1], bR[0], bR[1], 0.06, k);
      T(-0.5, 0.28, -0.6, 1.08, 0.055, '#55585e'); T(-0.42, 0.28, -0.5, 1.0, 0.045, '#44474d');
      Bf(-0.635, 1.07, 0.07, 0.03, '#1b1b1d'); Bf(-0.53, 0.99, 0.06, 0.03, '#1b1b1d');
      T(C[0], C[1], K[0] - 0.1, K[1] - 0.04, 0.03, k); T(bR[0], bR[1], K[0] + 0.05, K[1] - 0.04, 0.03, k);
      B(K[0] - 0.22, K[1] - 0.04, 0.44, 0.04, k);
      T(C[0], C[1], D[0], D[1], 0.05, k);
      B(-0.22, 0.02, 0.36, 0.36, '#3b3d42');
      for (i = 0; i < 3; i++) Bf(-0.18, 0.09 + i * 0.07, 0.16, 0.025, '#17181a');
      Gl(-0.2, 0.335, 0.32, 0.02, ORANGE); Ri(0.07, 0.16, 0.05, 0.02, '#c9a227'); Ci(0.07, 0.16, 0.018, '#c9a227');
      T(C[0], C[1], A[0], A[1], 0.085, c); T(D[0], D[1], Bn[0], Bn[1], 0.085, c); T(E[0], E[1], D[0], D[1], 0.085, c); T(E[0], E[1], C[0], C[1], 0.08, c);
      T(Bn[0], Bn[1], A[0], A[1] + 0.03, 0.1, k);
      // hazard dashes on the backbone
      var dx = A[0] - C[0], dy = A[1] - C[1], l = sqrt(dx * dx + dy * dy);
      g.save(); g.translate(C[0], C[1]); g.rotate(atan2(dy, dx));
      for (i = 0; i < 4; i++) Bf(l * 0.3 + i * 0.07, -0.02, 0.07, 0.035, i % 2 ? '#1b1a19' : '#e8b62c');
      g.restore();
      B(-0.44, 0.6, 0.38, 0.09, '#231f1c'); T(-0.44, 0.62, -0.52, 1.0, 0.05, k); B(-0.6, 0.98, 0.16, 0.04, k);
      B(A[0] + 0.03, A[1] - 0.14, 0.1, 0.11, k); Gl(A[0] + 0.105, A[1] - 0.12, 0.028, 0.07, '#ffe9a8');
      Pg([Bn[0] + 0.04, Bn[1] + 0.06, Bn[0] + 0.17, Bn[1] - 0.02, D[0] + 0.17, D[1] + 0.02, D[0] + 0.04, D[1] - 0.05], '#55585e');
      Ln([Bn[0] + 0.15, Bn[1] - 0.05, D[0] + 0.15, D[1] + 0.04], 0.012, ORANGE);
      T(A[0], A[1] + 0.02, A[0] - 0.04, A[1] + 0.13, 0.04, k); T(G.grip[0], G.grip[1], A[0] - 0.04, A[1] + 0.13, 0.04, k);
      T(G.grip[0] - 0.07, G.grip[1], G.grip[0] + 0.03, G.grip[1], 0.05, '#101010');
      Pg([G.grip[0] + 0.02, G.grip[1] + 0.07, G.grip[0] + 0.12, G.grip[1] + 0.02, G.grip[0] + 0.1, G.grip[1] - 0.06, G.grip[0] + 0.03, G.grip[1] - 0.04], c);
    },
    // spiky scrap raider bike: welded gussets, bone spikes, skull lamp, tattered war flag
    raider_frame: function (G, vis) {
      var c = G.col, k = '#1d1a19', bb = G.bb, st = G.st, ht = G.ht, hb = G.hb, th = G.th, r = G.r, K = G.rack, i, a, qx, qy;
      Ar(bR[0], bR[1], r + 0.06, 0.5, 2.6, 0.05, k);
      for (i = 0; i < 4; i++) {
        a = 0.75 + i * 0.5;
        Pg([bR[0] + cos(a - 0.1) * (r + 0.07), bR[1] + sin(a - 0.1) * (r + 0.07), bR[0] + cos(a) * (r + 0.24), bR[1] + sin(a) * (r + 0.24), bR[0] + cos(a + 0.1) * (r + 0.07), bR[1] + sin(a + 0.1) * (r + 0.07)], '#c9c2b0');
      }
      T(bb[0], bb[1], bR[0], bR[1], 0.06, k); T(st[0], st[1], bR[0], bR[1], 0.045, k);
      Pg([st[0] + 0.03, st[1] - 0.05, ht[0] - 0.1, ht[1] - 0.09, hb[0] - 0.08, hb[1] + 0.03, bb[0] + 0.12, bb[1] + 0.15], shade(c, -0.3));
      T(bb[0], bb[1], st[0], st[1], th, c); T(st[0], st[1] - 0.02, ht[0], ht[1] - 0.05, th, c); T(bb[0], bb[1], hb[0], hb[1], th * 1.15, c);
      T(hb[0], hb[1], ht[0], ht[1] + 0.02, th * 1.4, k);
      Ln([st[0] + 0.08, st[1] - 0.06, (st[0] + ht[0]) / 2, (st[1] + ht[1]) / 2 - 0.1, hb[0] - 0.1, hb[1]], 0.012, ORANGE);
      Bf(bb[0] + 0.14, bb[1] + 0.12, 0.06, 0.03, '#8a4a22'); Bf(st[0] + 0.2, st[1], 0.07, 0.025, '#93552a');
      for (i = 0; i < 3; i++) { qx = st[0] + 0.3 + i * 0.12; qy = lerp(st[1], ht[1], (qx - st[0]) / (ht[0] - st[0])) - 0.01; Pg([qx - 0.025, qy, qx + 0.01, qy + 0.1, qx + 0.03, qy + 0.004], '#c9c2b0'); }
      B(G.seat[0] - 0.16, G.seat[1] - 0.04, 0.3, 0.07, '#2a1c14'); Bf(G.seat[0] - 0.16, G.seat[1] - 0.04, 0.05, 0.12, '#3a2518');
      T(ht[0], ht[1], ht[0] - 0.04, ht[1] + 0.13, 0.035, '#77736b'); T(G.grip[0] + 0.02, G.grip[1], ht[0] - 0.04, ht[1] + 0.13, 0.03, '#77736b');
      T(G.grip[0] - 0.07, G.grip[1], G.grip[0] + 0.03, G.grip[1], 0.046, '#101010');
      B(ht[0] + 0.03, ht[1] - 0.11, 0.13, 0.13, '#d8cfb8'); Bf(ht[0] + 0.05, ht[1] - 0.14, 0.09, 0.04, '#b9b09a');
      Bf(ht[0] + 0.05, ht[1] - 0.05, 0.035, 0.035, '#1b1410'); Gl(ht[0] + 0.105, ht[1] - 0.05, 0.035, 0.035, '#ff4a2a');
      B(K[0] - 0.16, K[1] - 0.03, 0.32, 0.03, k);
      T(K[0] - 0.12, K[1], K[0] - 0.2, K[1] + 0.72, 0.022, '#6b6b6b');
      pennant(K[0] - 0.2, K[1] + 0.72, 0.36, 0.2, '#1b1a19', '#b3261e', 0);
      T(bb[0], bb[1], G.peg[0], G.peg[1], 0.03, '#777777');
    },
    // boss trophy of the Black Knight: polished steel, red tabard with the white eight-pointed cross, a lance
    knight_frame: function (G, vis) {
      var c = G.col, d = shade(c, -0.32), gold = '#d8b04a', bb = G.bb, st = G.st, ht = G.ht, hb = G.hb, th = G.th, r = G.r, K = G.rack, hw = G.hw;
      Ar(bR[0], bR[1], r + 0.065, 0.4, 2.8, 0.055, c); Ar(bF[0], bF[1], r + 0.065, 0.7, 2.4, 0.055, c);
      Ar(bR[0], bR[1], r + 0.1, 0.5, 2.7, 0.012, gold); Ar(bF[0], bF[1], r + 0.1, 0.8, 2.3, 0.012, gold);
      T(bb[0], bb[1], bR[0], bR[1], 0.075, d); T(st[0], st[1], bR[0], bR[1], 0.05, d);
      Pg([st[0] + 0.05, st[1] - 0.07, ht[0] - 0.1, ht[1] - 0.1, hb[0] - 0.08, hb[1] + 0.02, bb[0] + 0.1, bb[1] + 0.12], '#a8241c');
      maltCross((st[0] + hb[0]) / 2 + 0.02, (st[1] + bb[1]) / 2 + 0.13, 0.1, '#f4f1e8');
      T(bb[0], bb[1], st[0], st[1], th, c); T(st[0], st[1] - 0.02, ht[0], ht[1] - 0.05, th, c); T(bb[0], bb[1], hb[0], hb[1], th, c);
      T(hb[0], hb[1], ht[0], ht[1] + 0.02, th * 1.3, d);
      Ln([st[0] + 0.02, st[1] + 0.02, ht[0] - 0.04, ht[1] - 0.01], 0.012, gold);
      B(G.seat[0] - 0.17, G.seat[1] - 0.04, 0.32, 0.075, '#3a1c14'); Pg([G.seat[0] - 0.2, G.seat[1] - 0.04, G.seat[0] + 0.06, G.seat[1] - 0.04, G.seat[0] + 0.02, G.seat[1] - 0.17, G.seat[0] - 0.09, G.seat[1] - 0.13, G.seat[0] - 0.2, G.seat[1] - 0.18], '#a8241c');
      T(-hw - 0.12, 0.44, hw + 0.5, 0.6, 0.03, '#e9dfc4'); Pg([hw + 0.48, 0.565, hw + 0.7, 0.625, hw + 0.47, 0.64], '#c9ccd2');
      pennant(hw + 0.42, 0.66, 0.22, 0.1, '#a8241c', '#f4f1e8', 1);
      T(ht[0], ht[1], ht[0] - 0.04, ht[1] + 0.14, 0.04, d); T(G.grip[0] + 0.02, G.grip[1], ht[0] - 0.04, ht[1] + 0.14, 0.035, d);
      T(G.grip[0] - 0.07, G.grip[1], G.grip[0] + 0.03, G.grip[1], 0.05, '#101010');
      Pg([ht[0] + 0.06, ht[1] + 0.03, ht[0] - 0.07, ht[1] + 0.16, ht[0] + 0.11, ht[1] + 0.03], '#a8241c');
      B(ht[0] + 0.03, ht[1] - 0.13, 0.13, 0.16, '#b4b8be'); Bf(ht[0] + 0.07, ht[1] - 0.05, 0.09, 0.022, '#1b1410'); Gl(ht[0] + 0.14, ht[1] - 0.11, 0.02, 0.05, '#ffe9a8');
      B(K[0] - 0.16, K[1] - 0.03, 0.32, 0.03, d);
      T(bb[0], bb[1], G.peg[0], G.peg[1], 0.03, '#b9bcc2');
    },
    // boss trophy of the Gran Corsaro: a colossal black land-ship with stacks, portholes, bowsprit ram and a mast
    corsaro_rig: function (G, vis) {
      var c = G.col, k = '#17151a', gold = '#d8a52b', A = G.ht, Bn = G.hb, C = G.st, E = G.bb, hw = G.hw, r = G.r, K = G.rack, i;
      Ar(bR[0], bR[1], r + 0.08, 0.3, 2.9, 0.07, k); Ar(bF[0], bF[1], r + 0.08, 0.7, 2.3, 0.07, k);
      Ar(bR[0], bR[1], r + 0.125, 0.4, 2.8, 0.014, gold);
      T(E[0], E[1], bR[0], bR[1], 0.1, k); T(C[0], C[1], bR[0], bR[1], 0.07, k);
      for (i = 0; i < 3; i++) { T(-hw + 0.12 + i * 0.09, 0.32, -hw + 0.0 + i * 0.07, 1.14 - i * 0.09, 0.05, i % 2 ? '#55585e' : '#6c6f75'); Bf(-hw - 0.035 + i * 0.07, 1.13 - i * 0.09, 0.07, 0.03, '#1b1b1d'); }
      Pg([E[0] - 0.16, 0.36, Bn[0] - 0.04, 0.42, Bn[0] + 0.06, 0.1, E[0] + 0.2, -0.14, E[0] - 0.2, -0.1], '#3b2a20');
      for (i = 0; i < 3; i++) Ln([E[0] - 0.17, 0.27 - i * 0.12, Bn[0] - 0.02 + i * 0.03, 0.32 - i * 0.12], 0.012, '#22160f');
      Gl(E[0] - 0.12, 0.345, Bn[0] - E[0] + 0.04, 0.02, gold);
      for (i = 0; i < 3; i++) { Ci(E[0] + 0.04 + i * 0.17, 0.12, 0.042, gold); Ci(E[0] + 0.04 + i * 0.17, 0.12, 0.026, '#ff8a2a'); }
      T(C[0], C[1], A[0], A[1], 0.095, c); T(E[0], E[1], C[0], C[1], 0.09, c); T(Bn[0], Bn[1], A[0], A[1] + 0.03, 0.11, k);
      B(G.seat[0] - 0.2, G.seat[1] - 0.05, 0.38, 0.09, '#5a1a14'); T(G.seat[0] - 0.2, G.seat[1] - 0.02, G.seat[0] - 0.3, G.seat[1] + 0.36, 0.06, '#5a1a14'); Ci(G.seat[0] - 0.3, G.seat[1] + 0.4, 0.035, gold);
      Pg([Bn[0] + 0.04, Bn[1] + 0.08, hw + 0.44, 0.36, Bn[0] + 0.06, Bn[1] - 0.08], k); Ln([Bn[0] + 0.06, Bn[1] + 0.06, hw + 0.42, 0.365], 0.014, gold);
      B(A[0] + 0.03, A[1] - 0.13, 0.1, 0.12, k); Gl(A[0] + 0.1, A[1] - 0.11, 0.03, 0.08, '#ffe9a8');
      B(K[0] - 0.24, K[1] - 0.04, 0.48, 0.04, k);
      T(K[0] - 0.18, K[1], K[0] - 0.24, K[1] + 0.95, 0.03, '#6a4a2b');
      pennant(K[0] - 0.24, K[1] + 0.95, 0.5, 0.3, '#121114', gold, 2);
      T(A[0], A[1] + 0.02, A[0] - 0.05, A[1] + 0.14, 0.045, k); T(G.grip[0], G.grip[1], A[0] - 0.05, A[1] + 0.14, 0.04, k);
      T(G.grip[0] - 0.07, G.grip[1], G.grip[0] + 0.03, G.grip[1], 0.05, '#101010');
      T(E[0], E[1], G.peg[0], G.peg[1], 0.035, '#777777');
    }
  };
  // ------------------------------------------------------------------ v6 "Follia" frames
  // shared skeleton: tubes, saddle, bars, peg (the special bodywork is painted around it)
  function coreFrame(G, c, d, sc, bc) {
    var bb = G.bb, st = G.st, ht = G.ht, hb = G.hb, th = G.th;
    T(bb[0], bb[1], bR[0], bR[1], th * 0.9, d); T(st[0], st[1], bR[0], bR[1], th * 0.7, d);
    T(bb[0], bb[1], st[0], st[1], th, c); T(st[0], st[1] - 0.02, ht[0], ht[1] - 0.05, th, c); T(bb[0], bb[1], hb[0], hb[1], th * 1.1, c);
    T(hb[0], hb[1], ht[0], ht[1] + 0.02, th * 1.25, d);
    B(G.seat[0] - 0.16, G.seat[1] - 0.04, 0.3, 0.07, sc);
    T(ht[0], ht[1], ht[0] - 0.04, ht[1] + 0.13, 0.035, bc); T(G.grip[0] + 0.02, G.grip[1], ht[0] - 0.04, ht[1] + 0.13, 0.03, bc);
    T(G.grip[0] - 0.07, G.grip[1], G.grip[0] + 0.03, G.grip[1], 0.046, '#101010');
    if (G.peg) T(bb[0], bb[1], G.peg[0], G.peg[1], 0.03, '#777777');
  }
  function lamp(G, c) { B(G.ht[0] + 0.03, G.ht[1] - 0.12, 0.1, 0.1, c); Gl(G.ht[0] + 0.1, G.ht[1] - 0.1, 0.026, 0.06, '#ffe9a8'); }
  // painted wooden hull (luzzu / galleon): returns nothing, draws around the axles
  function hull(G, c, top, band, keel) {
    var hw = G.hw, i;
    Pg([-hw - 0.3, 0.62, -hw - 0.16, 0.14, hw - 0.05, 0.1, hw + 0.2, 0.36, hw + 0.3, 0.8, hw + 0.17, 0.5], c);
    for (i = 1; i < 4; i++) Ln([-hw - 0.29 + i * 0.03, 0.62 - i * 0.12, hw + 0.17 + i * 0.012, 0.5 - i * 0.1], 0.008, shade(c, -0.25));
    Ln([-hw - 0.29, 0.6, hw + 0.17, 0.49, hw + 0.29, 0.78], 0.04, top);
    Ln([-hw - 0.26, 0.53, hw + 0.15, 0.43], 0.018, band);
    Ln([-hw - 0.17, 0.16, hw - 0.05, 0.13, hw + 0.19, 0.37], 0.04, keel);
  }
  function bone(x1, y1, x2, y2, w, c) {
    T(x1, y1, x2, y2, w, c);
    var dx = x2 - x1, dy = y2 - y1, l = sqrt(dx * dx + dy * dy) || 1, nx = -dy / l * w * 0.45, ny = dx / l * w * 0.45;
    Ci(x1 + nx, y1 + ny, w * 0.62, c); Ci(x1 - nx, y1 - ny, w * 0.62, c); Ci(x2 + nx, y2 + ny, w * 0.62, c); Ci(x2 - nx, y2 - ny, w * 0.62, c);
  }
  FRAMES.luzzu_boat = function (G, vis) {
    var c = tc('frame', G.col), hw = G.hw;
    hull(G, c, '#f2c21e', '#c62828', '#2e8b57');
    // the eye of Osiris on the bow, stem and stern posts
    El(hw + 0.07, 0.31, 0.065, 0.036, -0.15, '#f4f1e8'); Ci(hw + 0.08, 0.31, 0.022, '#1b1b1b'); Ln([hw - 0.0, 0.36, hw + 0.13, 0.355], 0.012, '#1b1b1b');
    T(hw + 0.18, 0.5, hw + 0.33, 0.9, 0.05, '#f2c21e'); Ci(hw + 0.33, 0.9, 0.03, '#c62828');
    T(-hw - 0.28, 0.6, -hw - 0.36, 0.86, 0.05, '#c62828');
    coreFrame(G, shade(c, -0.35), '#1d2a3a', '#3a2518', '#55585e');
    lamp(G, '#2b2d31');
  };
  // a painted body of a frame (art-src/tune/frames.js), 300 units = 1 m; false = not there (yet), then the pen draws it
  function fPic(id, x, y, a, sx, sy) {
    var c = tHas(id) ? tuArt(id) : null; if (!c) return false;
    g.save(); g.translate(x || 0, y || 0); if (a) g.rotate(a); g.scale((sx || 1) / 300, -(sy || 1) / 300); g.drawImage(c, -c.tpx, -c.tpy, c.tw, c.th); g.restore(); return true;
  }
  function festaLights(G) {
    var hw = G.hw, ax = -hw, ay = 1.16, bx = G.ht[0], by = G.ht[1] + 0.14, i, t2, x, y, ph = floor(bT * 3);
    g.strokeStyle = '#2a1a22'; g.lineWidth = 0.009; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - 0.24, bx, by); g.stroke();
    for (i = 0; i < 8; i++) { t2 = (i + 0.5) / 8; x = lerp(ax, bx, t2); y = lerp(ay, by, t2) - sin(t2 * PI) * 0.12; Ci(x, y - 0.02, 0.026, '#3a1c24'); Ci(x, y - 0.022, 0.02, FESTA[(i + ph) % 5]); Ci(x - 0.006, y - 0.016, 0.007, '#fff6e0'); }
  }
  FRAMES.cattedrale_festa = function (G, vis) {
    if (fPic('f_cattedrale')) { coreFrame(G, '#8a6a4a', '#5f4a36', '#3a1c14', '#77736b'); festaLights(G); pennant(-G.hw, 1.2, 0.26, 0.13, '#f4f1e8', '#c62828', 3); lamp(G, '#55585e'); return; }
    var st0 = tc('frame', G.col), sd = shade(st0, -0.22), hw = G.hw, i, ph = floor(bT * 3), x, y, t2;
    Ci(0.06, 0.5, 0.16, '#b3261e'); Ar(0.06, 0.5, 0.16, 0.2, 2.9, 0.012, '#7a1a14'); Bf(0.04, 0.64, 0.04, 0.08, st0); Ci(0.06, 0.74, 0.02, '#d8b04a');
    B(-hw - 0.08, 0.06, 0.17, 0.92, st0); Pg([-hw - 0.1, 0.98, -hw + 0.005, 1.12, -hw + 0.11, 0.98], sd); Bf(-hw - 0.03, 0.74, 0.07, 0.1, '#3a2a1f'); Ci(-hw + 0.005, 0.77, 0.028, '#d8b04a');
    B(-0.46, 0.06, 0.76, 0.34, st0); Pg([-0.48, 0.4, -0.08, 0.56, 0.32, 0.4], sd);
    Bf(-0.13, 0.06, 0.12, 0.15, '#3a2a1f'); Ci(-0.07, 0.21, 0.06, '#3a2a1f'); Ci(-0.08, 0.47, 0.035, '#2a6fe0');
    for (i = 0; i < 3; i++) Bf(-0.44 + i * 0.26, 0.08, 0.03, 0.3, sd);
    B(0.24, 0.06, 0.13, 0.6, st0); Pg([0.22, 0.66, 0.305, 0.78, 0.39, 0.66], sd); Bf(0.27, 0.48, 0.07, 0.08, '#3a2a1f');
    coreFrame(G, '#8a6a4a', '#5f4a36', '#3a1c14', '#77736b');
    // festa light strings: bulbs chase along the wire
    var ax = -hw, ay = 1.1, bx = G.ht[0], by = G.ht[1] + 0.14;
    g.strokeStyle = '#2a2a2a'; g.lineWidth = 0.008; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - 0.24, bx, by); g.stroke();
    for (i = 0; i < 8; i++) {
      t2 = (i + 0.5) / 8; x = lerp(ax, bx, t2); y = lerp(ay, by, t2) - sin(t2 * PI) * 0.12;
      Ci(x, y - 0.02, 0.024, FESTA[(i + ph) % 5]);
    }
    for (i = 0; i < 6; i++) Ci(-0.44 + i * 0.145, 0.41 + (i % 2) * 0.01, 0.02, FESTA[(i + ph + 2) % 5]);
    pennant(-hw, 1.12, 0.26, 0.13, '#f4f1e8', '#c62828', 3);
    lamp(G, '#55585e');
  };
  FRAMES.drago_chopper = function (G, vis) {
    var c = tc('frame', G.col), d = shade(c, -0.32), belly = '#c9a24a', st = G.st, ht = G.ht, hw = G.hw, i, x, y;
    // tail curling off the back, folded wing
    var sw = sin(bT * 4) * 0.05;
    Ln([st[0], st[1], -hw - 0.08, 0.5, -hw - 0.32, 0.6 + sw, -hw - 0.42, 0.8 + sw * 1.5], 0.06, c);
    Pg([-hw - 0.42, 0.8 + sw * 1.5, -hw - 0.56, 0.86 + sw * 1.5, -hw - 0.45, 0.98 + sw * 1.5, -hw - 0.36, 0.88 + sw * 1.5], d);
    var fl = 0.06 * sin(bT * 5) + min(0.12, abs(bSpd) * 0.008);
    Pg([st[0] + 0.06, st[1] + 0.08, st[0] - 0.5, st[1] + 0.42 + fl, st[0] - 0.36, st[1] + 0.22 + fl * 0.6, st[0] - 0.22, st[1] + 0.25 + fl * 0.4, st[0] - 0.1, st[1] + 0.1], shade(c, -0.15));
    Ln([st[0] + 0.06, st[1] + 0.08, st[0] - 0.5, st[1] + 0.42 + fl], 0.016, d);
    coreFrame(G, c, d, '#2a1c14', '#77736b');
    Pg([G.bb[0] - 0.2, 0.05, G.hb[0] - 0.05, G.hb[1] - 0.1, G.hb[0] - 0.12, 0.0, G.bb[0], -0.08], belly);
    for (i = 0; i < 5; i++) { x = lerp(st[0], ht[0], 0.12 + i * 0.18); y = lerp(st[1], ht[1], 0.12 + i * 0.18); Pg([x - 0.04, y + 0.02, x, y + 0.1, x + 0.04, y + 0.02], d); }
    // head on a neck over the head tube; the jaw drops when it breathes fire
    var hx = ht[0] + 0.2, hy = ht[1] + 0.1, br = bFury || bBoost || bThr > 0.6, jo = br ? 0.06 : 0.01;
    T(ht[0] - 0.02, ht[1], hx, hy, 0.09, c);
    Pg([hx - 0.02, hy - 0.06, hx + 0.24, hy - 0.08 - jo, hx + 0.21, hy - 0.12 - jo, hx - 0.02, hy - 0.11], d);
    Pg([hx - 0.1, hy + 0.1, hx + 0.24, hy + 0.04, hx + 0.29, hy - 0.04, hx + 0.05, hy - 0.06, hx - 0.1, hy - 0.03], c);
    for (i = 0; i < 3; i++) Pg([hx + 0.08 + i * 0.06, hy - 0.05, hx + 0.1 + i * 0.06, hy - 0.09, hx + 0.12 + i * 0.06, hy - 0.05], '#f4f1e8');
    Pg([hx - 0.06, hy + 0.08, hx - 0.24, hy + 0.24, hx - 0.02, hy + 0.11], '#e9dfc4'); Pg([hx + 0.0, hy + 0.08, hx - 0.12, hy + 0.26, hx + 0.05, hy + 0.09], '#d8cfb8');
    Gl(hx + 0.06, hy + 0.015, 0.04, 0.026, br ? '#ff5a1a' : '#ffcf3a');
    if (br) {
      var mx = hx + 0.27, my = hy - 0.08, f = 0.22 + 0.08 * sin(bT * 41) * sin(bT * 17) + (bFury ? 0.35 : 0) + (bBoost ? 0.18 : 0);
      Pg([mx, my + 0.03, mx + f * 1.1, my + 0.1, mx + f * 1.7, my - 0.02 + 0.03 * sin(bT * 23), mx + f * 1.0, my - 0.14, mx, my - 0.05], 'rgba(255,122,26,0.85)');
      Pg([mx, my + 0.015, mx + f * 0.8, my + 0.05, mx + f * 1.1, my - 0.01, mx + f * 0.7, my - 0.07, mx, my - 0.035], '#ffe9a8');
    }
  };
  FRAMES.veliero_sail = function (G, vis) {
    var c = tc('frame', G.col), hw = G.hw, m = -hw + 0.18, belly = clamp((bWind - bVx) * 0.02, -0.24, 0.24), i;
    if (fPic('f_veliero')) {
      pennant(m, 1.98, 0.3, 0.12, '#c62828', '#f4f1e8', 4); g.save(); g.translate(m, 1.82); g.transform(1, 0, -belly * 0.5, 1, 0, 0); fPic('f_sail', 0, 0, 0, 1 - abs(belly) * 0.35, 1); g.restore();
      coreFrame(G, shade(c, -0.25), shade(c, -0.45), '#5a1a14', '#55585e'); lamp(G, '#3a2a1f'); return;
    }
    // mast + square sail that bellies with the apparent wind
    T(m, 0.5, m, 1.92, 0.05, '#5a3a22');
    Ln([m, 1.9, hw + 0.3, 0.8], 0.008, '#2a1c14'); Ln([m, 1.9, -hw - 0.34, 0.84], 0.008, '#2a1c14');
    T(m - 0.36, 1.8, m + 0.36, 1.8, 0.035, '#5a3a22'); T(m - 0.33, 1.0, m + 0.33, 1.0, 0.03, '#5a3a22');
    g.fillStyle = '#efe6cf'; g.beginPath(); g.moveTo(m - 0.34, 1.79); g.lineTo(m + 0.34, 1.79);
    g.quadraticCurveTo(m + 0.34 + belly * 1.8, 1.4, m + 0.31, 1.01); g.lineTo(m - 0.31, 1.01);
    g.quadraticCurveTo(m - 0.34 + belly * 1.8, 1.4, m - 0.34, 1.79); g.closePath(); g.fill();
    g.globalAlpha = 0.18; Bf(m - 0.3 + belly * 0.9, 1.05, 0.12, 0.7, '#5a4a30'); g.globalAlpha = 1;
    maltCross(m + belly * 0.8, 1.4, 0.13, '#c62828');
    pennant(m, 1.98, 0.3, 0.12, '#c62828', '#f4f1e8', 4);
    hull(G, c, '#d8a52b', '#1b1410', shade(c, -0.3));
    for (i = 0; i < 3; i++) { Ci(-0.3 + i * 0.3, 0.3, 0.04, '#d8a52b'); Ci(-0.3 + i * 0.3, 0.3, 0.025, '#1b1410'); }
    T(hw + 0.17, 0.5, hw + 0.6, 0.62, 0.03, '#5a3a22');
    coreFrame(G, shade(c, -0.25), shade(c, -0.45), '#5a1a14', '#55585e');
    lamp(G, '#3a2a1f');
  };
  FRAMES.monociclo = function (G, vis) {
    var c = tc('frame', G.col), hw = G.hw, r = G.r, rx = hw + r + 0.1, ry = 0.72, cy = 0.3, i, a, k;
    if (fPic('f_monociclo', 0, 0, 0, rx / 1.22)) {
      g.setLineDash([0.035, 0.175]); g.lineDashOffset = bWa0 * r; g.lineCap = 'round'; g.strokeStyle = '#ffe9a8'; g.lineWidth = 0.034; g.beginPath(); g.ellipse(0, cy, rx, ry, 0, 0, TAU); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
      coreFrame(G, c, shade(c, -0.35), '#1d1d1f', '#9aa0a6'); g.globalAlpha = 0.25 + 0.2 * sin(bT * 7); Ci(-0.05, 0.28, 0.1, '#7dff9a'); g.globalAlpha = 1;
      for (k = 0; k < 3; k++) { a = bT * (5 + k) + k * 2.1; Ci(-0.05 + cos(a) * 0.19 * cos(k * PI / 3) - sin(a) * 0.06 * sin(k * PI / 3), 0.28 + cos(a) * 0.19 * sin(k * PI / 3) + sin(a) * 0.06 * cos(k * PI / 3), 0.018, '#eaffd8'); }
      return;
    }
    // the giant hoop (behind the rider) with studs that roll with the wheels
    g.beginPath(); g.ellipse(0, cy, rx, ry, 0, 0, TAU); g.strokeStyle = '#26282d'; g.lineWidth = 0.1; g.stroke();
    g.strokeStyle = c; g.lineWidth = 0.045; g.stroke();
    g.setLineDash([0.05, 0.16]); g.lineDashOffset = bWa0 * r; g.strokeStyle = '#f1e3c0'; g.lineWidth = 0.06; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
    for (i = 0; i < 4; i++) { a = i * PI / 2 + PI / 4; T(-0.05, 0.28, cos(a) * rx * 0.96, cy + sin(a) * ry * 0.96, 0.025, '#55585e'); }
    coreFrame(G, c, shade(c, -0.35), '#1d1d1f', '#9aa0a6');
    // atomic core: pulsing nucleus, three tilted electron orbits
    var ax = -0.05, ay = 0.28, pu = 0.5 + 0.5 * sin(bT * 7);
    Ci(ax, ay, 0.12, '#1b1d22'); g.globalAlpha = 0.5 + 0.4 * pu; Ci(ax, ay, 0.075, '#7dff9a'); g.globalAlpha = 1; Ci(ax, ay, 0.035, '#eaffff');
    g.strokeStyle = CYAN; g.lineWidth = 0.009;
    for (k = 0; k < 3; k++) { g.beginPath(); g.ellipse(ax, ay, 0.19, 0.06, k * PI / 3, 0, TAU); g.stroke(); }
    for (k = 0; k < 3; k++) {
      a = bT * (5 + k) + k * 2.1; var ox = cos(a) * 0.19, oy = sin(a) * 0.06, rr = k * PI / 3;
      Ci(ax + ox * cos(rr) - oy * sin(rr), ay + ox * sin(rr) + oy * cos(rr), 0.02, '#ffffff');
    }
  };
  FRAMES.talpa_drill = function (G, vis) {
    var c = tc('frame', G.col), hw = G.hw, i, x0 = hw - 0.02, spin = bT * (3 + abs(bSpd) * 0.5 + bThr * 5), u, x, hh;
    if (fPic('f_talpa')) {
      fPic('f_drill', hw, 0.4); g.save(); g.beginPath(); g.moveTo(hw, 0.64); g.lineTo(hw + 0.65, 0.4); g.lineTo(hw, 0.16); g.closePath(); g.clip(); g.strokeStyle = 'rgba(42,20,30,0.5)'; g.lineWidth = 0.03; g.beginPath();
      for (i = 0; i < 5; i++) { u = (((i / 5 + spin * 0.2) % 1) + 1) % 1; x = hw + u * 0.62; g.moveTo(x, 0.64); g.lineTo(x + 0.1, 0.16); } g.stroke(); g.restore();
      coreFrame(G, shade(c, -0.2), shade(c, -0.4), '#2a1c14', '#55585e'); lamp(G, '#2b2d31'); return;
    }
    // armoured capsule body with rivets
    B(-hw - 0.12, 0.12, 2 * hw - 0.02, 0.36, c); Ci(-hw - 0.12, 0.3, 0.18, c);
    Bf(-hw - 0.1, 0.42, 2 * hw - 0.05, 0.04, shade(c, 0.2)); Bf(-hw - 0.1, 0.13, 2 * hw - 0.05, 0.04, shade(c, -0.3));
    for (i = 0; i < 6; i++) Ci(-hw + 0.02 + i * (2 * hw - 0.16) / 5, 0.38, 0.014, '#d8c9a8');
    Ci(hw - 0.22, 0.32, 0.03, '#1b1410'); Ci(hw - 0.215, 0.33, 0.01, '#ffffff');
    // spinning drill nose: flutes travel along the cone
    B(x0 - 0.05, 0.26, 0.07, 0.46, '#3a3d42');
    Pg([x0, 0.7, x0 + 0.64, 0.48, x0, 0.28], '#9aa0a6'); Pg([x0, 0.7, x0 + 0.64, 0.48, x0, 0.56], '#c9ccd2');
    g.strokeStyle = '#55585e'; g.lineWidth = 0.028; g.beginPath();
    for (i = 0; i < 5; i++) {
      u = (((i / 5 + spin * 0.2) % 1) + 1) % 1; x = x0 + u * 0.58; hh = 0.21 * (1 - (x - x0) / 0.64);
      g.moveTo(x, 0.49 + hh); g.lineTo(x + 0.07, 0.49 - hh);
    }
    g.stroke();
    // digging claws
    Pg([hw - 0.3, 0.14, hw - 0.12, 0.02, hw - 0.2, 0.0, hw - 0.36, 0.1], '#c9c2b0');
    coreFrame(G, shade(c, -0.2), shade(c, -0.4), '#2a1c14', '#55585e');
    lamp(G, '#2b2d31');
  };
  FRAMES.draisina_ghost = function (G, vis) {
    var c = tc('frame', G.col), glow = '#7dffd0', hw = G.hw, i, ph, a = sin(bT * (3 + abs(bSpd) * 0.6)) * 0.35;
    // ghostly wisps trailing behind
    for (i = 0; i < 3; i++) {
      ph = (bT * 0.7 + i / 3) % 1;
      g.globalAlpha = (1 - ph) * 0.28; El(-hw - 0.2 - ph * 0.7, 0.4 + ph * 0.35 + sin(bT * 3 + i) * 0.05, 0.14 * (1 - ph * 0.4), 0.05, 0.2, glow);
    }
    g.globalAlpha = 1;
    if (tHas('f_draisina') && tuArt('f_draisina')) {
      T(bR[0], bR[1], -hw + 0.1, 0.2, 0.05, c); T(bF[0], bF[1], hw - 0.1, 0.2, 0.05, c); fPic('f_draisina'); fPic('f_lever', 0.08, 0.79, a);
      coreFrame(G, c, shade(c, -0.3), '#1d1b18', '#55585e'); g.globalAlpha = 0.2 + 0.12 * sin(bT * 5); Ci(-0.81, 0.99, 0.15, glow); g.globalAlpha = 1; return;
    }
    // rail bogie deck + pump handle see-saw
    T(bR[0], bR[1], -hw + 0.1, 0.2, 0.05, c); T(bF[0], bF[1], hw - 0.1, 0.2, 0.05, c);
    B(-hw - 0.14, 0.17, 2 * hw + 0.28, 0.08, '#4a3a2e'); Bf(-hw - 0.14, 0.17, 2 * hw + 0.28, 0.02, '#2a1c14');
    g.globalAlpha = 0.45 + 0.25 * sin(bT * 4); Ln([-hw - 0.12, 0.16, hw + 0.12, 0.16], 0.02, glow); g.globalAlpha = 1;
    T(0.08, 0.24, 0.08, 0.78, 0.04, '#2b2d31');
    T(0.08 - cos(a) * 0.4, 0.78 - sin(a) * 0.4, 0.08 + cos(a) * 0.4, 0.78 + sin(a) * 0.4, 0.035, '#55585e');
    Bf(0.08 - cos(a) * 0.4 - 0.03, 0.78 - sin(a) * 0.4 - 0.02, 0.06, 0.04, '#1b1b1b'); Bf(0.08 + cos(a) * 0.4 - 0.03, 0.78 + sin(a) * 0.4 - 0.02, 0.06, 0.04, '#1b1b1b');
    Ci(0.08, 0.78, 0.03, '#9aa0a6');
    coreFrame(G, c, shade(c, -0.3), '#1d1b18', '#55585e');
    // ghost lamp on a pole
    T(-hw + 0.02, 0.25, -hw - 0.04, 1.06, 0.03, '#2b2d31');
    g.globalAlpha = 0.22 + 0.12 * sin(bT * 5); Ci(-hw - 0.04, 1.02, 0.16, glow); g.globalAlpha = 1;
    B(-hw - 0.1, 0.94, 0.12, 0.16, '#2b2d31'); Gl(-hw - 0.075, 0.97, 0.07, 0.1, glow);
  };
  FRAMES.elefante_exo = function (G, vis) {
    var iron = tc('frame', G.col), d = shade(iron, -0.3), bn = '#c9c2b0', hw = G.hw, i, x, sx0 = hw + 0.04, sy0 = 0.74;
    if (tHas('f_elefante') && tuArt('f_elefante')) {
      T(-hw + 0.05, 0.62, bR[0], bR[1], 0.11, d); T(hw - 0.12, 0.66, bF[0], bF[1], 0.11, d);
      var s9 = sin(bT * 3) * 0.2 + clamp(bSpd * 0.012, -0.3, 0.3), x9 = sx0 + 0.17, y9 = sy0 - 0.05, a9 = 0.12;
      for (i = 0; i < 6; i++) { fPic('f_trunk', x9, y9, a9, 1.15 - i * 0.12, 1); x9 += sin(a9) * 0.076; y9 -= cos(a9) * 0.076; a9 += 0.07 + s9 * 0.32; }
      fPic('f_elefante'); coreFrame(G, iron, d, '#3a1c14', '#55585e'); if (bFury) Gl(sx0 + 0.07, sy0 + 0.01, 0.03, 0.03, '#ff3a1a'); return;
    }
    // legs to the axles, ribs hanging from the spine
    T(-hw + 0.05, 0.62, bR[0], bR[1], 0.11, d); T(hw - 0.12, 0.66, bF[0], bF[1], 0.11, d);
    for (i = 0; i < 5; i++) { x = -0.44 + i * 0.17; Ln([x, 0.78 - i * 0.004, x + 0.12, 0.5, x + 0.05, 0.16], 0.03, iron); }
    Ln([-hw - 0.16, 0.55, -0.2, 0.8, hw - 0.2, 0.74], 0.07, iron);
    for (i = 0; i < 6; i++) Ci(-hw - 0.08 + i * 0.22, 0.6 + sin(i * 0.6) * 0.13 + (i > 1 ? 0.06 : 0), 0.022, '#7a4322');
    Pg([-hw - 0.2, 0.62, -hw + 0.12, 0.66, -hw + 0.06, 0.38, -hw - 0.14, 0.4], d);
    coreFrame(G, iron, d, '#3a1c14', '#55585e');
    // ear plate, skull, tusks, a swinging trunk
    Pg([sx0 - 0.16, 0.88, sx0 - 0.44, 0.98, sx0 - 0.47, 0.52, sx0 - 0.2, 0.56], shade(iron, -0.15));
    Ci(sx0 - 0.4, 0.9, 0.014, '#d8c9a8'); Ci(sx0 - 0.42, 0.6, 0.014, '#d8c9a8');
    El(sx0, sy0, 0.2, 0.17, 0, iron); Bf(sx0 - 0.15, sy0 + 0.1, 0.24, 0.03, shade(iron, 0.15));
    Ci(sx0 + 0.06, sy0 + 0.03, 0.04, '#140f0c'); Gl(sx0 + 0.05, sy0 + 0.02, 0.025, 0.02, bFury ? '#ff3a1a' : '#ff8a2a');
    var sw = sin(bT * 3) * 0.2 + clamp(bSpd * 0.012, -0.3, 0.3), px = sx0 + 0.16, py = sy0 - 0.08, nx, ny, k;
    for (k = 0; k < 5; k++) {
      nx = px + 0.035 + sin(sw * (k + 1) * 0.5) * 0.04; ny = py - 0.085;
      T(px, py, nx, ny, 0.075 - k * 0.01, k % 2 ? d : iron); px = nx; py = ny;
    }
    Ar(px + 0.03, py, 0.03, PI, TAU + 0.6, 0.025, d);
    Ln([sx0 + 0.1, sy0 - 0.12, sx0 + 0.32, sy0 - 0.2, sx0 + 0.46, sy0 - 0.1], 0.045, bn);
  };
  // white eight-pointed cross (four arrowheads meeting at the centre)
  function maltCross(x, y, s, col) {
    g.save(); g.translate(x, y); g.fillStyle = col; g.beginPath();
    for (var i = 0; i < 4; i++) { g.moveTo(0, 0); g.lineTo(s * 0.42, s); g.lineTo(0, s * 0.7); g.lineTo(-s * 0.42, s); g.closePath(); g.rotate(PI / 2); }
    g.fill(); g.restore();
  }
  // small cloth flag on a bike (design space): trails backwards, flutters harder with speed
  var penA = [];
  function pennant(x, y, len, h, c1, c2, ph) {
    var i, n = 4, sw = 0.012 + min(0.035, abs(bSpd) * 0.003), w;
    penA.length = 0;
    for (i = 0; i <= n; i++) { w = sin(bT * 9 - i * 1.3 + ph) * sw * i; penA.push(x - len * i / n, y + w); }
    for (i = n; i >= 0; i--) penA.push(x - len * i / n, penA[i * 2 + 1] - h * (1 - 0.3 * i / n));
    Pg(penA, c1);
    if (c2) Ln([penA[0], penA[1] - h * 0.5, penA[4], penA[5] - h * 0.46, penA[8], penA[9] - h * 0.4], h * 0.2, c2);
  }

  // stacked steel leaves (cart springs) between two points, longest on top, clamped in the middle
  function leafStack(x1, y1, x2, y2, n, c) {
    var dx = x2 - x1, dy = y2 - y1, l = sqrt(dx * dx + dy * dy) || 1e-3, i, w;
    g.save(); g.translate(x1, y1); g.rotate(atan2(dy, dx));
    for (i = 0; i < n; i++) { w = l * (0.5 - i * 0.09); Bf(l / 2 - w, 0.03 - i * 0.022, 2 * w, 0.017, i % 2 ? shade(c, -0.25) : c); }
    Ri(0, 0.04, 0.02, 0.01, c); Ri(l, 0.04, 0.02, 0.01, c);
    B(l / 2 - 0.03, -0.06 - n * 0.006, 0.06, 0.1 + n * 0.022, '#2b2d31');
    g.restore();
  }
  function fork(G, vis) {
    var k = vis.suspension, hb = G.hb, fx = bF[0], fy = bF[1], mx, my, t;
    if (k === 'spring_fork' || k === 'dual') {
      mx = lerp(hb[0], fx, 0.5); my = lerp(hb[1], fy, 0.5);
      T(hb[0], hb[1], mx, my, 0.036, '#cfd3d8'); T(mx, my, fx, fy, 0.062, k === 'dual' ? '#3a3d42' : '#2b2d31');
      Spring(hb[0] - 0.012, hb[1] + 0.005, lerp(hb[0], fx, 0.42) - 0.012, lerp(hb[1], fy, 0.42), 0.075, 5, 0.014, k === 'dual' ? '#d8402c' : '#e2b93b');
    } else if (k === 'long_travel') {
      t = 0.56; mx = lerp(hb[0], fx, t); my = lerp(hb[1], fy, t);
      T(mx, my, fx, fy, 0.045, '#d5d9de'); T(hb[0], hb[1], mx, my, 0.08, '#c9a227');
      Gl(lerp(hb[0], fx, 0.2) - 0.02, lerp(hb[1], fy, 0.2) - 0.01, 0.04, 0.02, CYAN);
      B(fx - 0.05, fy - 0.03, 0.1, 0.1, '#2b2d31');
    } else if (k === 'gyro_susp') {
      mx = lerp(hb[0], fx, 0.45); my = lerp(hb[1], fy, 0.45);
      T(hb[0], hb[1], mx, my, 0.04, '#cfd3d8'); T(mx, my, fx, fy, 0.055, '#2b2d31'); gyro(mx, my, 0.1);
      t = lerp(G.bb[0], bR[0], 0.5); T(G.shock[0], G.shock[1], t, lerp(G.bb[1], bR[1], 0.5) + 0.02, 0.035, '#2b2d31'); gyro(lerp(G.shock[0], t, 0.5), lerp(G.shock[1], G.bb[1], 0.5) + 0.02, 0.085);
    } else if (k === 'leaf_springs') {
      T(hb[0], hb[1], fx, fy, 0.05, '#3a3d42');
      leafStack(lerp(hb[0], fx, 0.25), lerp(hb[1], fy, 0.25), lerp(hb[0], fx, 0.9), lerp(hb[1], fy, 0.9), 4, tc('suspension', '#55585e'));
      leafStack(G.bb[0] + 0.04, G.bb[1] + 0.06, bR[0] + 0.06, bR[1] + 0.07, 4, tc('suspension', '#55585e'));
    } else {
      T(hb[0], hb[1], fx, fy, 0.042, G.kind === 'chopper_scrap' ? '#b9bcc2' : shade(G.col, -0.1));
      if (G.kind === 'chopper_scrap') Spring(hb[0] + 0.03, hb[1], lerp(hb[0], fx, 0.3) + 0.03, lerp(hb[1], fy, 0.3), 0.05, 4, 0.012, '#8d8f94');
    }
    Bf(hb[0] - 0.04, hb[1] - 0.025, 0.08, 0.04, '#9a9da2');
    if (k === 'dual' || k === 'long_travel') {
      var sx1 = G.shock[0], sy1 = G.shock[1], sx2 = lerp(G.bb[0], bR[0], 0.62), sy2 = lerp(G.bb[1], bR[1], 0.62);
      T(sx1, sy1, sx2, sy2, k === 'dual' ? 0.03 : 0.045, '#2b2d31');
      Spring(sx1, sy1, sx2, sy2, k === 'dual' ? 0.085 : 0.115, 5, k === 'dual' ? 0.018 : 0.024, '#d8402c');
      if (k === 'long_travel') { B(sx1 - 0.1, sy1 - 0.03, 0.09, 0.13, '#3a3d42'); Gl(sx1 - 0.09, sy1 + 0.03, 0.07, 0.016, CYAN); }
    }
  }

  function skinPic(e, x, y) { g.save(); g.translate(x, y); g.scale(1 / 300, -1 / 300); g.drawImage(e.img, -e.px, -e.py, e.w, e.h); g.restore(); }
  // ---- painted single parts (art-src/tune/parts.js): the part itself, or the first part of its kind; false = no picture (yet), then the pen draws
  var bParts = null;
  function pPic(slot, def, x, y, a, sx, sy) { var id = bParts && bParts[slot]; return fPic('p_' + (id && tHas('p_' + id) ? id : def), x, y, a, sx, sy); }
  function isPart(slot, id) { return !!bParts && bParts[slot] === id; }
  function motorPic(G, m, pose) {
    var ex = G.eng[0], ey = G.eng[1], hw = G.hw, i, sh, zf, zx, zy;
    if (m === 'gokart_electric') {
      if (!tHas('p_motor_gokart')) return false; sh = isPart('motor', 'motor_brushless') ? 0.04 : 0.045;
      Ln([ex - 0.12, ey + sh, bR[0], bR[1] + 0.07], 0.016, '#2b2024'); Ln([ex - 0.12, ey - sh, bR[0], bR[1] - 0.07], 0.016, '#2b2024'); Ri(bR[0], bR[1], 0.07, 0.016, '#9aa0a6');
      if (!pPic('motor', 'motor_gokart', ex, ey)) return false; bExh[0] = ex + 0.15; bExh[1] = ey; return true;
    }
    if (m === 'twostroke') {
      if (!tHas('p_motor_twostroke')) return false; T(-hw + 0.08, ey - 0.04, ex - 0.24, ey - 0.15, 0.045, '#8d9096'); T(-hw - 0.06, ey - 0.04, -hw + 0.1, ey - 0.04, 0.07, '#3a3032'); Ci(-hw - 0.075, ey - 0.04, 0.024, '#150c12');
      if (!pPic('motor', 'motor_twostroke', ex, ey)) return false; bExh[0] = -hw - 0.08; bExh[1] = ey - 0.04; return true;
    }
    if (m === 'vtwin') {
      if (!tHas('p_motor_vtwin')) return false; Ln([ex + 0.14, ey + 0.2, ex + 0.23, ey + 0.02, ex + 0.05, ey - 0.15, -hw - 0.2, ey - 0.13], 0.056, '#5d6066'); Ln([ex + 0.14, ey + 0.21, ex + 0.225, ey + 0.03, ex + 0.05, ey - 0.14, -hw - 0.2, ey - 0.12], 0.03, '#d6d4c8');
      Ln([ex - 0.1, ey + 0.18, ex - 0.21, ey, -hw - 0.24, ey - 0.05], 0.056, '#4c4a50'); Ln([ex - 0.1, ey + 0.19, ex - 0.205, ey + 0.01, -hw - 0.24, ey - 0.04], 0.028, '#b9b6aa'); Bf(-hw - 0.27, ey - 0.08, 0.06, 0.06, '#1b1b1d'); Bf(-hw - 0.23, ey - 0.16, 0.06, 0.06, '#1b1b1d');
      if (!pPic('motor', 'motor_vtwin', ex, ey)) return false; bExh[0] = -hw - 0.27; bExh[1] = ey - 0.09; return true;
    }
    if (m === 'supercharged_v8') {
      sh = sin(bT * 55) * 0.004 * (0.3 + bThr); if (!pPic('motor', 'motor_v8', ex, ey + sh)) return false;
      if (bThr > 0.55 || pose.boosting) for (i = 0; i < 4; i++) {
        zf = 0.07 + 0.05 * sin(bT * 43 + i * 2) + (pose.boosting ? 0.1 : 0); zx = ex - 0.3 + i * 0.07 + (i ? 0 : 0.067); zy = ey + (i ? 0.24 : 0.19); sh = isPart('motor', 'motor_atomico');
        Pg([zx - 0.02, zy - 0.01, zx - 0.05 - zf * 0.75, zy + 0.03 + zf, zx + 0.015, zy + 0.02], sh ? '#4ff08a' : '#ff7a1a'); Pg([zx - 0.01, zy, zx - 0.035 - zf * 0.4, zy + 0.02 + zf * 0.55, zx + 0.01, zy + 0.015], sh ? '#eaffea' : '#ffe9a8');
      }
      bExh[0] = ex - 0.33; bExh[1] = ey + 0.27; bMot[1] = ey + 0.2; return true;
    }
    return false;
  }
  function energyPic(G, e) {
    var K = G.rack;
    if (e === 'fuel_tank_big') {
      var st = G.st, ht = G.ht, mx = (st[0] + ht[0]) / 2 + 0.03, my = (st[1] + ht[1]) / 2 - 0.02; Ln([mx - 0.05, my - 0.03, G.eng[0], G.eng[1] + 0.1], 0.016, '#2a1a20');
      return pPic('energy', 'energy_tank_big', mx, my, atan2(ht[1] - st[1], ht[0] - st[0]));
    }
    if (e === 'lithium_pack') return !!bParts && bParts.energy !== 'energy_lithium' && tHas('p_' + bParts.energy) && pPic('energy', 'energy_lithium_xl', K[0], K[1]);
    return e === 'hybrid_cell' && pPic('energy', 'energy_hybrid', K[0], K[1]);
  }
  function armorPic(G, k, miss) {
    var bb = G.bb, hb = G.hb, ht = G.ht, r = G.r, mx = (bb[0] + hb[0]) / 2, i, aa, c, e, x;
    if (k === 'scrap_plates') {
      if (!pPic('armor', 'armor_scrap', mx, 0.26, 0, 1.08, 1.08)) return false; x = isPart('armor', 'armor_shutters'); c = x ? '#2f7550' : '#8a5a34'; e = x ? '#96cc8c' : '#d8a06a';
      if (miss < 2) { Pg([bR[0] - 0.3, bR[1] + r + 0.11, bR[0] - 0.27, bR[1] + r + 0.04, bR[0] + 0.12, bR[1] + r + 0.06, bR[0] + 0.14, bR[1] + r + 0.13], c); Ln([bR[0] - 0.3, bR[1] + r + 0.11, bR[0] + 0.14, bR[1] + r + 0.13], 0.014, e); }
      if (miss < 1) { Pg([ht[0] + 0.05, ht[1] + 0.08, ht[0] + 0.15, ht[1] + 0.02, ht[0] + 0.17, hb[1] - 0.1, ht[0] + 0.08, hb[1] - 0.14], x ? '#3a8a5c' : '#8a6a4a'); Ln([ht[0] + 0.05, ht[1] + 0.08, ht[0] + 0.15, ht[1] + 0.02], 0.014, e); for (i = 0; i < 3 && x; i++) Ln([ht[0] + 0.07, ht[1] + 0.02 - i * 0.07, ht[0] + 0.145, ht[1] - 0.02 - i * 0.07], 0.012, '#12261f'); }
      return true;
    }
    if (k === 'full_armor') {
      if (!tHas('p_armor_full') || !tuArt('p_armor_full') && !isPart('armor', 'armor_luzzu')) return false; x = isPart('armor', 'armor_luzzu'); c = x ? '#2a5cae' : '#5a616a'; e = x ? '#f2c230' : '#b9b6a8';
      if (miss < 2) { Pg([bR[0] - 0.34, bR[1] + r + 0.13, bR[0] - 0.3, bR[1] + r + 0.03, bR[0] + 0.16, bR[1] + r + 0.03, bR[0] + 0.2, bR[1] + r + 0.16], c); Ln([bR[0] - 0.34, bR[1] + r + 0.13, bR[0] + 0.2, bR[1] + r + 0.16], 0.02, e); if (x) Ln([bR[0] - 0.33, bR[1] + r + 0.1, bR[0] + 0.19, bR[1] + r + 0.13], 0.016, '#c23a2a'); }
      if (!pPic('armor', 'armor_full', mx - 0.1, 0.13, 0, 1.35, 1.3)) return false;
      if (miss < 1) { Pg([ht[0] - 0.02, ht[1] + 0.11, ht[0] + 0.17, ht[1] + 0.02, bF[0] + 0.1, bF[1] + r + 0.11, bF[0] - 0.03, bF[1] + r + 0.07, hb[0] - 0.02, hb[1] - 0.05], c); Ln([ht[0] - 0.02, ht[1] + 0.11, ht[0] + 0.17, ht[1] + 0.02], 0.02, e); if (x) Ln([ht[0] - 0.02, ht[1] + 0.08, ht[0] + 0.165, ht[1] - 0.01], 0.016, '#c23a2a'); Gl(ht[0] + 0.08, ht[1] - 0.09, 0.07, 0.018, ORANGE); }
      return true;
    }
    if (k !== 'bone_armor' || !pPic('armor', 'armor_ossa', mx, 0.26, 0, 1.15, 1.15)) return false;
    if (miss < 2) for (i = 0; i < 3; i++) { aa = 0.5 + i * 0.5; bone(bR[0] + cos(aa) * (r + 0.06), bR[1] + sin(aa) * (r + 0.06), bR[0] + cos(aa + 0.45) * (r + 0.08), bR[1] + sin(aa + 0.45) * (r + 0.08), 0.03, i % 2 ? '#d8c6a0' : '#ecdcb4'); }
    if (miss < 1) { fPic('p_skull', ht[0] + 0.1, ht[1] - 0.05, 0, 1.15, 1.15); if (bFury) { Gl(ht[0] + 0.1, ht[1] - 0.055, 0.025, 0.025, '#ff3a1a'); Gl(ht[0] + 0.168, ht[1] - 0.05, 0.022, 0.025, '#ff3a1a'); } }
    return true;
  }
  function extraPic(G, k, pose) {
    var ht = G.ht, K = G.rack, x, y, i, ph;
    if (k === 'instructor_paddle') { if (!tHas('p_extra_paletta')) return false; B(K[0] - 0.05, K[1], 0.1, 0.07, '#3a3e44'); return pPic('extra', 'extra_paletta', K[0], K[1] + 0.05, 0.14 + sin(bT * 11) * 0.02 * min(1, bSpd / 6 || 0) + sin(bT * 2.1) * 0.02); }
    if (k === 'nitro_tank') { x = bR[0] + 0.04; y = bR[1] + G.r * 0.6; Ln([x + 0.25, y + 0.045, G.eng[0] - 0.05, G.eng[1] + 0.12, G.eng[0], G.eng[1] + 0.05], 0.016, '#c9b89a'); return pPic('extra', 'extra_nitro', x, y); }
    if (k === 'magnet') {
      if (!tHas('p_extra_magnet')) return false; x = ht[0] + 0.24; y = ht[1] + 0.24; T(ht[0] + 0.02, ht[1] + 0.04, x - 0.08, y, 0.03, '#55585e'); if (!pPic('extra', 'extra_magnet', x, y)) return false;
      ph = (bT * 1.6) % 1; g.globalAlpha = 1 - ph; Ar(x + 0.12, y, 0.05 + ph * 0.14, -0.9, 0.9, 0.014, CYAN); g.globalAlpha = 1; return true;
    }
    if (k === 'horn') return pPic('extra', 'extra_horn', G.grip[0], G.grip[1]);
    if (k === 'stew_pot') {
      if (!tHas('p_extra_stewpot')) return false; x = bR[0] - 0.3; y = bR[1] + G.r * 0.55 + 0.1 + abs(sin(bT * 6)) * 0.008;
      Ln([K[0] - 0.12, K[1], x - 0.12, y + 0.08], 0.02, '#4a2c24'); Ln([K[0] + 0.02, K[1], x + 0.12, y + 0.08], 0.02, '#4a2c24'); if (!pPic('extra', 'extra_stewpot', x, y)) return false;
      for (i = 0; i < 3; i++) { ph = (bT * 0.8 + i / 3) % 1; g.globalAlpha = (1 - ph) * 0.42; Ci(x - 0.05 + i * 0.05 + sin(bT * 3 + i) * 0.03 - ph * 0.12, y + 0.2 + ph * 0.3, 0.03 + ph * 0.045, '#f1ead8'); } g.globalAlpha = 1; return true;
    }
    if (k !== 'grapple_hook' || !tHas('p_extra_rampino')) return false;
    x = ht[0] + 0.05; y = ht[1] + 0.12; T(ht[0] + 0.02, ht[1] + 0.03, x, y, 0.034, '#2b2d31'); if (!bGrap) fPic('p_hook', x + 0.16, y + 0.087, 0.5); if (!pPic('extra', 'extra_rampino', x, y, 0.5)) return false;
    var cx = lerp(G.bb[0], G.st[0], 0.45) + 0.08, cy = lerp(G.bb[1], G.st[1], 0.45); Ln([cx + 0.09, cy + 0.04, G.hb[0], G.hb[1] + 0.05, x - 0.08, y - 0.03], 0.018, '#6a5a50'); fPic('p_coil', cx, cy, 0, 1.05, 1.05); return true;
  }
  function weaponPic(G, k, pose) {
    var f = pose.fire || 0, ht = G.ht, mx = ht[0] + 0.1, my = ht[1] + 0.16, pl, py, px;
    if (k === 'red_pen') {
      if (!tHas('p_weapon_penna')) return false; pl = 0.2 * f; py = my - 0.02; px = mx - 0.3 + pl;
      T(ht[0] + 0.02, ht[1] + 0.04, mx - 0.06, py, 0.035, '#2b2d31'); T(G.hb[0] + 0.02, G.hb[1] + 0.06, mx + 0.1, py, 0.028, '#2b2d31');
      if (f > 0) { g.globalAlpha = f; g.strokeStyle = '#ff3b30'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(px + 0.75, py - 0.16); g.quadraticCurveTo(px + 1.35, py - 0.26, px + 1.3, py + 0.02); g.quadraticCurveTo(px + 1.26, py + 0.22, px + 0.95, py + 0.2); g.stroke(); g.globalAlpha = 1; }
      if (!pPic('weapon', 'weapon_penna', px, py, -0.05 + sin(bT * 9) * 0.004, 1.3, 1.45)) return false; Ri(mx - 0.06, py - 0.01, 0.088, 0.02, '#6a5a50'); Ri(mx + 0.1, py - 0.018, 0.084, 0.02, '#6a5a50'); return true;
    }
    if (k !== 'pastizzi_cannon' || !tHas('p_weapon_pastizzi')) return false;
    T(ht[0] + 0.02, ht[1] + 0.05, mx, my, 0.036, '#2b2d31'); if (!pPic('weapon', 'weapon_pastizzi', mx - f * 0.04, my - f * 0.02)) return false;
    if (f > 0) { g.globalAlpha = f; Ci(mx + 0.23, my + 0.16, 0.05 + 0.09 * f, '#ffe9a8'); if (isPart('weapon', 'weapon_pastizzi_double')) Ci(mx + 0.27, my + 0.06, 0.05 + 0.07 * f, '#ffe9a8'); g.globalAlpha = 1; } return true;
  }
  // what the mounted parts need, for the list of the ride
  var TMORE = { frame_veliero: ['f_veliero', 'f_sail'], frame_talpa: ['f_talpa', 'f_drill'], frame_elefante: ['f_elefante', 'f_trunk'], frame_draisina: ['f_draisina', 'f_lever'], frame_monociclo: ['f_monociclo'], frame_biplano: ['f_biplano'], frame_antigrav: ['f_antigrav'], frame_cattedrale: ['f_cattedrale'], weapon_seghe: ['p_saw'], weapon_penna_rossa: ['p_weapon_penna'], armor_ossa: ['p_skull'], extra_rampino: ['p_hook', 'p_coil'], tires_cog: ['p_cog'] };
  function partPics(ids) { var l = [], k; for (k in ids || {}) ['p_' + ids[k]].concat(TMORE[ids[k]] || []).forEach(function (i) { if (tHas(i)) l.push('tune/' + i); }); return l; }
  function energyPart(G, vis) {
    var e = vis.energy, K = G.rack, x = K[0], y = K[1], i;
    if (energyPic(G, e)) return;
    if (e === 'storm_battery') { stormJar(G); return; }
    if (e === 'fuel_tank_big') {
      var st = G.st, ht = G.ht, mx = (st[0] + ht[0]) / 2 + 0.03, my = (st[1] + ht[1]) / 2 - 0.02;
      g.save(); g.translate(mx, my); g.rotate(atan2(ht[1] - st[1], ht[0] - st[0]));
      Pg([-0.24, 0.0, -0.2, 0.13, 0.08, 0.175, 0.24, 0.12, 0.27, 0.01, 0.2, -0.035, -0.22, -0.035], '#c5622a');
      Pg([-0.19, 0.115, 0.08, 0.16, 0.22, 0.11, 0.08, 0.135], 'rgba(255,255,255,0.25)');
      Bf(-0.18, 0.05, 0.38, 0.028, '#f1e3c0'); Bf(-0.22, -0.035, 0.42, 0.025, 'rgba(34,14,30,0.3)');
      Ci(0.03, 0.175, 0.034, '#c9ccd2'); Gl(-0.1, 0.012, 0.2, 0.014, ORANGE);
      g.restore();
      Ln([mx - 0.05, my - 0.03, G.eng[0], G.eng[1] + 0.1], 0.014, '#222');
      return;
    }
    if (e === 'jerrycan') {
      B(x - 0.14, y, 0.28, 0.32, '#b5281f');
      Ln([x - 0.1, y + 0.05, x + 0.1, y + 0.27], 0.022, '#7e1a14'); Ln([x - 0.1, y + 0.27, x + 0.1, y + 0.05], 0.022, '#7e1a14');
      Bf(x - 0.1, y + 0.32, 0.14, 0.035, '#8e1f18'); Bf(x + 0.07, y + 0.32, 0.05, 0.05, '#d8b04a');
      Ln([x - 0.02, y - 0.01, x - 0.02, y + 0.32], 0.016, '#2a2a2a');
    } else if (e === 'lithium_pack' && bPaint) { skinPic(bPaint.lithium, x, y);
    } else if (e === 'lithium_pack') {
      for (i = 0; i < 3; i++) { B(x - 0.175 + i * 0.118, y, 0.108, 0.2, '#1d4f9e'); Gl(x - 0.16 + i * 0.118, y + 0.085, 0.078, 0.02, CYAN); }
      Bf(x - 0.16, y + 0.2, 0.32, 0.018, '#c9ccd2'); Gl(x - 0.02, y + 0.218, 0.04, 0.014, '#7dff9a');
    } else if (e === 'hypogeum_cell') {
      // spiral-carved limestone block from the Hypogeum, glowing ochre from inside
      var oc = tc('energy', '#e0a040'), pu = 0.5 + 0.5 * sin(bT * 2.5);
      g.globalAlpha = 0.18 + 0.16 * pu; Ci(x, y + 0.12, 0.22, oc); g.globalAlpha = 1;
      B(x - 0.16, y, 0.32, 0.25, '#c8b088'); Bf(x - 0.16, y + 0.21, 0.32, 0.04, '#e0cca0'); Bf(x - 0.16, y, 0.32, 0.03, '#8a7350');
      Spi(x - 0.07, y + 0.12, 0.07, 2.2, 0.014, '#6b5a3a', 1); Spi(x + 0.07, y + 0.12, 0.07, 2.2, 0.014, '#6b5a3a', -1);
      g.globalAlpha = 0.45 + 0.5 * pu; Spi(x - 0.07, y + 0.12, 0.07, 2.2, 0.007, oc, 1); Spi(x + 0.07, y + 0.12, 0.07, 2.2, 0.007, oc, -1); g.globalAlpha = 1;
      Ln([x + 0.12, y - 0.01, x + 0.12, y + 0.25], 0.02, '#4a3a2e');
    } else if (e === 'hybrid_cell') {
      B(x - 0.18, y, 0.2, 0.23, '#1f8a7a'); Gl(x - 0.16, y + 0.05, 0.16, 0.02, CYAN); Ri(x - 0.08, y + 0.14, 0.042, 0.014, '#baffef');
      B(x + 0.03, y, 0.15, 0.17, '#c5622a'); Bf(x + 0.08, y + 0.17, 0.05, 0.035, '#d8b04a');
      Ln([x - 0.02, y + 0.2, x + 0.06, y + 0.2, x + 0.1, y + 0.17], 0.014, '#c9ccd2');
    } else {
      // small lead battery: the black box strapped on the rack
      if (bPaint) { skinPic(bPaint.lead, x, y); return; }
      B(x - 0.16, y, 0.32, 0.17, '#1b1b1e'); Bf(x - 0.16, y + 0.135, 0.32, 0.035, '#2e2e33');
      Bf(x - 0.1, y + 0.17, 0.035, 0.03, '#c62828'); Bf(x + 0.06, y + 0.17, 0.035, 0.03, '#1e63c6');
      Bf(x - 0.12, y + 0.04, 0.13, 0.055, '#d9c24a'); Bf(x - 0.1, y + 0.06, 0.05, 0.012, '#1b1b1e');
      Ln([x + 0.05, y - 0.03, x + 0.05, y + 0.17], 0.02, '#a8322a');
    }
  }

  function motorPart(G, vis, pose) {
    var m = vis.motor, e = G.eng, ex = e[0], ey = e[1], hw = G.hw, r = G.r, i, thr = bThr;
    bExh[0] = -hw; bExh[1] = 0.1; bMot[0] = ex; bMot[1] = ey;
    if (m === 'propeller_motor' || m === 'arca_core') { skyMotor(G, m, pose); return; }
    if (motorPic(G, m, pose)) return;
    if (m === 'friction_dc') {
      // black DC motor on a bracket, roller pressed against the front tyre
      var th = 2.45, mx = bF[0] + cos(th) * (r + 0.062), my = bF[1] + sin(th) * (r + 0.062);
      var fl = sqrt((G.hb[0] - bF[0]) * (G.hb[0] - bF[0]) + (G.hb[1] - bF[1]) * (G.hb[1] - bF[1])) || 1;
      var px = bF[0] + (G.hb[0] - bF[0]) / fl * (r + 0.1), py = bF[1] + (G.hb[1] - bF[1]) / fl * (r + 0.1);
      T(mx, my, px, py, 0.022, '#9aa0a6');
      Ln([mx, my + 0.04, G.hb[0] - 0.05, G.hb[1] - 0.1, G.hb[0] - 0.03, G.hb[1] + 0.02], 0.012, '#d6281e');
      Ln([mx - 0.03, my + 0.03, G.hb[0] - 0.075, G.hb[1] - 0.09, G.hb[0] - 0.05, G.hb[1] + 0.03], 0.012, '#2a6fe0');
      g.save(); g.translate(mx, my); g.rotate(th - PI / 2);
      Bf(-0.03, -0.064, 0.06, 0.024, '#9aa0a6');
      B(-0.09, -0.045, 0.18, 0.105, '#17171a');
      Bf(-0.09, -0.045, 0.022, 0.105, '#3a3a3f'); Bf(0.068, -0.045, 0.022, 0.105, '#3a3a3f');
      Bf(-0.035, -0.012, 0.075, 0.045, '#c9a94a'); Bf(-0.025, 0.005, 0.05, 0.008, '#3a2f12');
      Bf(0.09, -0.006, 0.03, 0.026, '#aaaaaa');
      g.restore();
      bExh[0] = mx - 0.02; bExh[1] = my - 0.06; bMot[0] = mx; bMot[1] = my;
    } else if (m === 'hub_electric') {
      B(ex - 0.09, ey - 0.03, 0.18, 0.11, '#20242a'); Gl(ex - 0.07, ey + 0.035, 0.14, 0.016, CYAN);
      Ln([ex - 0.09, ey, (ex + bR[0]) * 0.5, ey - 0.12, bR[0], bR[1]], 0.014, '#17181a');
      bExh[0] = bR[0]; bExh[1] = bR[1];
    } else if (m === 'gokart_electric') {
      Ln([ex - 0.15, ey + 0.045, bR[0], bR[1] + 0.07], 0.014, '#2b2b2b'); Ln([ex - 0.15, ey - 0.045, bR[0], bR[1] - 0.07], 0.014, '#2b2b2b');
      Ri(bR[0], bR[1], 0.07, 0.016, '#9aa0a6');
      B(ex - 0.15, ey - 0.11, 0.3, 0.23, '#2a66c0');
      for (i = 0; i < 4; i++) Bf(ex - 0.11 + i * 0.065, ey - 0.09, 0.02, 0.15, '#1c4a94');
      Gl(ex - 0.12, ey + 0.075, 0.24, 0.02, CYAN);
      Ci(ex - 0.15, ey, 0.052, '#c9ccd2'); Ci(ex - 0.15, ey, 0.022, '#55585e');
      B(ex + 0.02, ey + 0.13, 0.13, 0.06, '#1c1f24'); Gl(ex + 0.11, ey + 0.15, 0.02, 0.02, ORANGE);
      bExh[0] = ex + 0.15; bExh[1] = ey;
    } else if (m === 'twostroke') {
      var tx = -hw - 0.06, ty = ey - 0.04;
      Ln([ex + 0.08, ey + 0.1, ex + 0.2, ey - 0.02, ex + 0.1, ey - 0.16], 0.05, '#a9772e');
      T(ex - 0.25, ey - 0.15, ex + 0.1, ey - 0.16, 0.115, '#c9ccd2');
      T(tx + 0.14, ty, ex - 0.25, ey - 0.15, 0.04, '#8d9096'); T(tx, ty, tx + 0.16, ty, 0.07, '#2c2c2c');
      Ci(ex, ey - 0.04, 0.09, '#8d9096'); Ci(ex, ey - 0.04, 0.035, '#55585e');
      B(ex - 0.18, ey + 0.03, 0.09, 0.07, '#55585e'); Ci(ex - 0.2, ey + 0.065, 0.04, '#d9822b');
      g.save(); g.translate(ex, ey); g.rotate(-0.35);
      B(-0.055, 0.02, 0.11, 0.17, '#b9bcc2');
      for (i = 0; i < 4; i++) Bf(-0.078, 0.05 + i * 0.035, 0.156, 0.013, '#e3e5e8');
      Bf(-0.06, 0.19, 0.12, 0.03, '#777777'); Bf(-0.012, 0.22, 0.024, 0.05, '#e9e9e9');
      g.restore();
      bExh[0] = tx - 0.02; bExh[1] = ty;
    } else if (m === 'vtwin') {
      Ln([ex + 0.14, ey + 0.22, ex + 0.23, ey + 0.02, ex + 0.05, ey - 0.15, -hw - 0.2, ey - 0.13], 0.05, '#c9ccd2');
      Ln([ex - 0.1, ey + 0.2, ex - 0.21, ey + 0.0, -hw - 0.24, ey - 0.05], 0.05, '#aeb2b9');
      Bf(-hw - 0.27, ey - 0.08, 0.06, 0.06, '#1b1b1d'); Bf(-hw - 0.23, ey - 0.16, 0.06, 0.06, '#1b1b1d');
      for (i = -1; i <= 1; i += 2) {
        g.save(); g.translate(ex, ey - 0.03); g.rotate(i * -0.44);
        B(-0.06, 0.06, 0.12, 0.2, '#c6c9cf');
        for (var q = 0; q < 5; q++) Bf(-0.08, 0.08 + q * 0.034, 0.16, 0.012, '#eceef0');
        B(-0.07, 0.25, 0.14, 0.045, '#8b8e94');
        g.restore();
      }
      Ci(ex, ey - 0.03, 0.125, '#aeb2b9'); Ci(ex, ey - 0.03, 0.065, '#6c6f75'); Ci(ex, ey - 0.03, 0.025, '#c9ccd2');
      Ci(ex, ey + 0.2, 0.05, '#d9822b'); Gl(ex - 0.03, ey - 0.17, 0.06, 0.014, ORANGE);
      bExh[0] = -hw - 0.27; bExh[1] = ey - 0.09;
    } else if (m === 'jet') {
      var jx = G.jet[0], jy = G.jet[1];
      T(jx - 0.1, jy, G.st[0], G.st[1] - 0.1, 0.03, '#2b2d31'); T(jx + 0.15, jy, G.bb[0], G.bb[1] + 0.05, 0.03, '#2b2d31');
      if (thr > 0.05 || pose.boosting) {
        var fl2 = (0.22 + 0.2 * sin(bT * 47) * sin(bT * 31)) * (0.4 + thr) + (pose.boosting ? 0.35 : 0);
        Pg([jx - 0.4, jy - 0.06, jx - 0.4 - fl2 * 1.5, jy, jx - 0.4, jy + 0.06], 'rgba(255,122,26,0.75)');
        Pg([jx - 0.4, jy - 0.035, jx - 0.4 - fl2, jy, jx - 0.4, jy + 0.035], '#ffe9a8');
      }
      Pg([jx - 0.3, jy - 0.09, jx - 0.41, jy - 0.065, jx - 0.41, jy + 0.065, jx - 0.3, jy + 0.09], '#2a2a2e');
      B(jx - 0.3, jy - 0.1, 0.56, 0.2, '#4b5058');
      Bf(jx - 0.22, jy - 0.1, 0.03, 0.2, '#33363c'); Bf(jx + 0.1, jy - 0.1, 0.03, 0.2, '#33363c');
      Gl(jx - 0.17, jy + 0.05, 0.25, 0.018, ORANGE);
      Pg([jx + 0.26, jy - 0.11, jx + 0.36, jy - 0.13, jx + 0.36, jy + 0.13, jx + 0.26, jy + 0.11], '#2b2e33');
      Bf(jx + 0.355, jy - 0.1, 0.012, 0.2, '#9aa0a6');
      Ci(jx + 0.33, jy, 0.035 + 0.01 * sin(bT * 40), '#c9ccd2');
      Ci(jx - 0.405, jy, 0.045, thr > 0.05 ? '#ffb347' : '#7a3b1e');
      bExh[0] = jx - 0.44; bExh[1] = jy; bMot[0] = jx; bMot[1] = jy;
    } else if (m === 'supercharged_v8') {
      // red V8 with a polished blower and a scoop that shakes with the revs, four zoomie pipes
      var sh = sin(bT * 55) * 0.006 * (0.3 + thr), q2;
      for (i = 0; i < 4; i++) Ln([ex - 0.12 + i * 0.07, ey, ex - 0.3 + i * 0.07, ey + 0.24], 0.038, i % 2 ? '#c9ccd2' : '#aeb2b9');
      if (thr > 0.55 || pose.boosting) {
        for (i = 0; i < 4; i += 2) {
          var zf = 0.07 + 0.05 * sin(bT * 43 + i * 2) + (pose.boosting ? 0.1 : 0), zx = ex - 0.3 + i * 0.07, zy = ey + 0.24;
          Pg([zx - 0.02, zy - 0.01, zx - 0.05 - zf * 0.75, zy + 0.03 + zf, zx + 0.015, zy + 0.02], '#ff7a1a'); Pg([zx - 0.01, zy, zx - 0.035 - zf * 0.4, zy + 0.02 + zf * 0.55, zx + 0.01, zy + 0.015], '#ffe9a8');
        }
      }
      B(ex - 0.2, ey - 0.12, 0.4, 0.2, '#3a3d44'); Bf(ex - 0.2, ey - 0.12, 0.4, 0.04, '#22242a');
      for (i = -1; i <= 1; i += 2) {
        g.save(); g.translate(ex + i * 0.07, ey + 0.05); g.rotate(i * -0.38);
        B(-0.085, 0, 0.17, 0.15, '#b3261e');
        for (q2 = 0; q2 < 4; q2++) Bf(-0.07 + q2 * 0.038, 0.115, 0.022, 0.03, '#e9e9e9');
        g.restore();
      }
      B(ex - 0.13, ey + 0.2 + sh, 0.26, 0.1, '#c9ccd2');
      for (i = 0; i < 5; i++) Bf(ex - 0.115 + i * 0.05, ey + 0.21 + sh, 0.014, 0.08, '#8d9096');
      Pg([ex - 0.1, ey + 0.3 + sh, ex + 0.12, ey + 0.3 + sh, ex + 0.17, ey + 0.41 + sh, ex - 0.06, ey + 0.4 + sh], '#d8402c');
      Bf(ex + 0.125, ey + 0.32 + sh, 0.025, 0.07, '#1b1410'); Gl(ex - 0.07, ey + 0.34 + sh, 0.16, 0.014, ORANGE);
      Ln([ex + 0.2, ey - 0.02, ex + 0.17, ey + 0.25 + sh], 0.022, '#141414');
      Ci(ex + 0.2, ey - 0.02, 0.055, '#c9ccd2'); Ci(ex + 0.2, ey - 0.02, 0.02, '#55585e'); Ci(ex + 0.17, ey + 0.25 + sh, 0.04, '#e3e5e8');
      bExh[0] = ex - 0.33; bExh[1] = ey + 0.27; bMot[1] = ey + 0.2;
    } else if (m === 'rocket') {
      // boss-trophy rocket: checkered tube, red nose and fins, shock diamonds in the plume
      var rx = G.jet[0], ry = G.jet[1] + 0.02;
      T(rx - 0.1, ry, G.st[0], G.st[1] - 0.1, 0.03, '#2b2d31'); T(rx + 0.15, ry, G.bb[0], G.bb[1] + 0.05, 0.03, '#2b2d31');
      if (thr > 0.05 || pose.boosting) {
        var f3 = (0.3 + 0.18 * sin(bT * 53) * sin(bT * 29)) * (0.5 + thr) + (pose.boosting ? 0.45 : 0);
        Pg([rx - 0.42, ry - 0.085, rx - 0.42 - f3 * 1.8, ry, rx - 0.42, ry + 0.085], 'rgba(255,122,26,0.7)');
        Pg([rx - 0.42, ry - 0.05, rx - 0.42 - f3 * 1.2, ry, rx - 0.42, ry + 0.05], '#ffe9a8');
        for (i = 1; i <= 3; i++) El(rx - 0.44 - f3 * 0.33 * i, ry, 0.028, 0.04 * (1 - i * 0.2), 0, CYAN);
      }
      Pg([rx - 0.3, ry - 0.07, rx - 0.44, ry - 0.12, rx - 0.44, ry + 0.12, rx - 0.3, ry + 0.07], '#2a2a2e');
      Pg([rx - 0.3, ry + 0.09, rx - 0.43, ry + 0.25, rx - 0.14, ry + 0.09], '#b3261e'); Pg([rx - 0.3, ry - 0.09, rx - 0.43, ry - 0.25, rx - 0.14, ry - 0.09], '#8e1f18');
      B(rx - 0.3, ry - 0.09, 0.62, 0.18, '#e9e4d8');
      for (i = 0; i < 4; i++) Bf(rx - 0.28 + i * 0.045, ry - 0.09 + (i % 2) * 0.09, 0.045, 0.09, '#17171a');
      Bf(rx - 0.06, ry - 0.09, 0.08, 0.18, '#b3261e'); Bf(rx + 0.14, ry - 0.09, 0.03, 0.18, '#17171a');
      Pg([rx + 0.32, ry - 0.09, rx + 0.54, ry, rx + 0.32, ry + 0.09], '#b3261e'); Ln([rx + 0.33, ry + 0.07, rx + 0.5, ry + 0.005], 0.012, 'rgba(255,255,255,0.4)');
      Gl(rx + 0.04, ry + 0.03, 0.09, 0.02, CYAN);
      bExh[0] = rx - 0.47; bExh[1] = ry; bMot[0] = rx; bMot[1] = ry;
    }
    else if (m === 'cuore_ruggine') {
      // rusty heart reactor: beats faster with the throttle, arteries run to the frame and the exhaust
      var hx = ex, hy = ey + 0.05, rc = tc('motor', '#8a3a22'), bp = sin(bT * (6 + thr * 10)), s = 0.12 * (1 + 0.1 * max(0, bp));
      Ln([hx - 0.05, hy + 0.04, hx - 0.25, hy + 0.2, -hw - 0.12, hy + 0.12], 0.04, '#6b3a22');
      Ln([hx + 0.03, hy + 0.08, hx + 0.1, hy + 0.28, G.st[0] + 0.12, G.st[1] - 0.02], 0.03, '#8a5a2b');
      Ln([hx - 0.02, hy - 0.06, bR[0] + 0.1, bR[1] + 0.06], 0.028, '#5a3a2a');
      Ci(hx - s * 0.5, hy + s * 0.32, s * 0.62, rc); Ci(hx + s * 0.5, hy + s * 0.32, s * 0.62, rc);
      Pg([hx - s * 1.1, hy + s * 0.2, hx, hy - s * 1.25, hx + s * 1.1, hy + s * 0.2], rc);
      Bf(hx - s * 0.9, hy + s * 0.1, s * 1.8, 0.018, '#3a2218'); Bf(hx - s * 0.6, hy - s * 0.5, s * 1.2, 0.018, '#3a2218');
      g.globalAlpha = 0.45 + 0.45 * max(0, bp); Ci(hx, hy + s * 0.05, s * 0.42, '#ff7a1a'); g.globalAlpha = 1; Ci(hx, hy + s * 0.05, s * 0.18, '#ffe9a8');
      Ci(hx - s * 0.8, hy + s * 0.5, 0.012, '#d8c9a8'); Ci(hx + s * 0.8, hy + s * 0.5, 0.012, '#d8c9a8');
      Bf(-hw - 0.16, hy + 0.08, 0.06, 0.08, '#2b2420');
      bExh[0] = -hw - 0.14; bExh[1] = hy + 0.12; bMot[0] = hx; bMot[1] = hy;
    }
    if (m === 'hub_electric') { bMot[0] = bR[0]; bMot[1] = bR[1]; }
  }

  function forkPoint(G, dist, out) {
    var dx = G.hb[0] - bF[0], dy = G.hb[1] - bF[1], l = sqrt(dx * dx + dy * dy) || 1;
    out[0] = bF[0] + dx / l * dist; out[1] = bF[1] + dy / l * dist;
  }
  var fpT = [0, 0];
  function brakePart(G, vis) {
    var k = vis.brakes, gx = G.grip[0], gy = G.grip[1], r = G.r;
    if (k === 'air_brake') { airBrake(G); return; }
    if (k === 'left_only') {
      forkPoint(G, r + 0.075, fpT);
      B(fpT[0] - 0.045, fpT[1] - 0.03, 0.09, 0.055, '#151515'); Ci(fpT[0], fpT[1], 0.014, '#b9bcc2');
      Ln([fpT[0] + 0.03, fpT[1] + 0.02, G.ht[0] + 0.1, G.ht[1] - 0.02, gx + 0.05, gy - 0.02], 0.01, '#141414');
      // the surviving left lever …
      T(gx - 0.055, gy - 0.075, gx + 0.05, gy - 0.02, 0.016, '#b9b9b9');
      // … and where the right one snapped off: rusty clamp, jagged stub, dangling cable, a strip of red tape
      Bf(gx + 0.07, gy - 0.035, 0.036, 0.055, '#6b4a2f');
      Pg([gx + 0.07, gy - 0.035, gx + 0.05, gy - 0.05, gx + 0.065, gy - 0.052, gx + 0.058, gy - 0.07, gx + 0.085, gy - 0.05, gx + 0.106, gy - 0.035], '#8d8d8d');
      Bf(gx + 0.074, gy + 0.004, 0.028, 0.012, '#d6281e');
      g.strokeStyle = '#141414'; g.lineWidth = 0.01; g.beginPath(); g.moveTo(gx + 0.09, gy - 0.03);
      g.quadraticCurveTo(gx + 0.16, gy - 0.12, gx + 0.1, gy - 0.21 + sin(bT * 5) * 0.012); g.stroke();
      Bf(gx + 0.09, gy - 0.225 + sin(bT * 5) * 0.012, 0.02, 0.014, '#b9b9b9');
      return;
    }
    if (k === 'anchor') {
      // a ship's anchor on a chain off the rack: trails behind with speed, swings a little
      var ac = tc('brakes', '#3a3d42'), px = G.rack[0] - 0.12, py = G.rack[1] - 0.02, an = clamp(-bSpd * 0.045, -1.0, 0.25) + sin(bT * 3) * 0.08,
        L2 = 0.48, axx = px + sin(an) * L2, ayy = py - cos(an) * L2;
      g.setLineDash([0.022, 0.012]); Ln([px, py, axx, ayy], 0.02, '#6b6b6b'); g.setLineDash([]);
      g.save(); g.translate(axx, ayy); g.rotate(an);
      Ri(0, 0, 0.025, 0.012, ac); T(0, -0.02, 0, -0.24, 0.03, ac); T(-0.08, -0.06, 0.08, -0.06, 0.022, ac);
      Ar(0, -0.13, 0.12, PI * 1.12, PI * 1.88, 0.03, ac);
      Pg([-0.13, -0.08, -0.09, -0.17, -0.15, -0.14], ac); Pg([0.13, -0.08, 0.09, -0.17, 0.15, -0.14], ac);
      g.restore();
      T(gx - 0.055, gy - 0.075, gx + 0.05, gy - 0.02, 0.016, '#2a2a2e');
      Ln([gx + 0.05, gy - 0.02, G.st[0], G.st[1] + 0.05, px, py], 0.01, '#141414');
      return;
    }
    T(gx - 0.055, gy - 0.075, gx + 0.05, gy - 0.02, 0.016, k === 'vbrake' ? '#c9ccd2' : '#2a2a2e');
    T(gx - 0.03, gy - 0.085, gx + 0.07, gy - 0.03, 0.014, k === 'vbrake' ? '#8d9096' : '#17171a');
    if (k === 'vbrake') {
      forkPoint(G, r + 0.01, fpT);
      T(fpT[0] - 0.02, fpT[1], fpT[0] - 0.035, fpT[1] + 0.11, 0.018, '#c9ccd2'); Bf(fpT[0] - 0.045, fpT[1] - 0.015, 0.05, 0.022, '#d6281e');
      var ax = bR[0] + cos(1.25) * (r + 0.005), ay = bR[1] + sin(1.25) * (r + 0.005);
      T(ax, ay, ax + 0.02, ay + 0.11, 0.018, '#c9ccd2'); Bf(ax - 0.025, ay - 0.012, 0.05, 0.022, '#d6281e');
      Ln([fpT[0] - 0.03, fpT[1] + 0.1, G.ht[0] + 0.08, G.ht[1], gx + 0.05, gy - 0.02], 0.01, '#141414');
    } else {
      var hyd = k === 'hydraulic', cc = hyd ? '#d12f2f' : '#2a2a2e', dr = r * (hyd ? 0.5 : 0.42);
      B(bF[0] + cos(2.0) * dr - 0.04, bF[1] + sin(2.0) * dr - 0.03, 0.085, 0.065, cc);
      B(bR[0] + cos(1.0) * dr - 0.04, bR[1] + sin(1.0) * dr - 0.03, 0.085, 0.065, cc);
      if (hyd) {
        B(gx + 0.05, gy + 0.005, 0.055, 0.045, '#d12f2f'); Gl(gx + 0.06, gy + 0.035, 0.035, 0.01, '#e0b23a');
        Ln([gx + 0.07, gy, G.ht[0] + 0.09, G.ht[1] - 0.05, bF[0] + cos(2.0) * dr, bF[1] + sin(2.0) * dr + 0.03], 0.014, '#b3261e');
      } else Ln([gx + 0.05, gy - 0.02, G.ht[0] + 0.08, G.ht[1] - 0.04, bF[0] + cos(2.0) * dr, bF[1] + sin(2.0) * dr + 0.03], 0.01, '#141414');
    }
  }

  // wf = frame wear 0..1: above 0.5 the nose plate is gone (a bent bracket remains), above 0.8 the rear plate too
  function armorStub(x, y) { T(x, y, x + 0.07, y + 0.05, 0.02, '#4a3a2e'); T(x + 0.07, y + 0.05, x + 0.05, y + 0.11, 0.016, '#6b4a2f'); Ci(x, y, 0.013, '#d8c9a8'); }
  function armorPart(G, vis, wf) {
    var k = vis.armor, bb = G.bb, hb = G.hb, ht = G.ht, r = G.r, i, miss = wf > 0.8 ? 2 : wf > 0.5 ? 1 : 0;
    if (k === 'none') return;
    var mx = (bb[0] + hb[0]) / 2, my = 0.26;
    if (miss) armorStub(ht[0] + 0.05, ht[1] - 0.02);
    if (miss > 1) armorStub(bR[0] - 0.1, bR[1] + r + 0.04);
    if (k === 'lightning_armor') { lightningArmor(G, miss); return; }
    if (armorPic(G, k === 'chain_armor' || k === 'knight_plate' || k === 'spiked_cage' || k === 'scrap_plates' || k === 'bone_armor' ? k : 'full_armor', miss)) return;
    if (k === 'knight_plate') {
      var s1 = '#c3c8d0', s2 = '#8e939c', gd = '#d8b04a';
      if (miss < 2) {
        Pg([bR[0] - 0.34, bR[1] + r + 0.14, bR[0] - 0.3, bR[1] + r + 0.03, bR[0] + 0.16, bR[1] + r + 0.03, bR[0] + 0.22, bR[1] + r + 0.17], s2);
        Ln([bR[0] - 0.34, bR[1] + r + 0.14, bR[0] + 0.22, bR[1] + r + 0.17], 0.016, gd);
      }
      Pg([mx - 0.2, my + 0.15, mx + 0.2, my + 0.15, mx + 0.2, my - 0.04, mx, my - 0.25, mx - 0.2, my - 0.04], '#a8241c');
      Ln([mx - 0.2, my + 0.15, mx + 0.2, my + 0.15, mx + 0.2, my - 0.04, mx, my - 0.25, mx - 0.2, my - 0.04, mx - 0.2, my + 0.15], 0.02, gd);
      maltCross(mx, my - 0.02, 0.1, '#f4f1e8');
      if (miss < 1) {
        Pg([ht[0] - 0.02, ht[1] + 0.12, ht[0] + 0.18, ht[1] + 0.02, bF[0] + 0.14, bF[1] + r + 0.12, bF[0] - 0.02, bF[1] + r + 0.07, hb[0] - 0.02, hb[1] - 0.05], s1);
        Ln([ht[0] - 0.02, ht[1] + 0.12, ht[0] + 0.18, ht[1] + 0.02, bF[0] + 0.14, bF[1] + r + 0.12], 0.016, gd);
        Pg([ht[0] + 0.03, ht[1] + 0.02, ht[0] + 0.12, ht[1] - 0.02, ht[0] + 0.11, ht[1] - 0.12, ht[0] + 0.05, ht[1] - 0.1], 'rgba(255,255,255,0.3)');
        Ci(ht[0] + 0.13, ht[1] - 0.03, 0.013, gd); Ci(bF[0] + 0.09, bF[1] + r + 0.13, 0.013, gd);
      }
      return;
    }
    if (k === 'chain_armor') {
      // chain-mail drape over the frame, chains hanging off fork and tail
      var cm = tc('armor', '#9aa0aa'), sw2 = sin(bT * 4) * 0.03 + clamp(-bSpd * 0.006, -0.12, 0.12);
      Pg([mx - 0.24, my + 0.16, mx + 0.22, my + 0.12, mx + 0.18, my - 0.2, mx - 0.2, my - 0.16], '#3a3d42');
      g.setLineDash([0.018, 0.01]);
      for (i = 0; i < 6; i++) Ln([mx - 0.22 + i * 0.008, my + 0.12 - i * 0.055, mx + 0.2 - i * 0.004, my + 0.09 - i * 0.055], 0.016, i % 2 ? cm : shade(cm, -0.2));
      for (i = 0; i < 3; i++) Ln([mx - 0.15 + i * 0.15, my - 0.18, mx - 0.15 + i * 0.15 + sw2, my - 0.34], 0.014, cm);
      if (miss < 1) { for (i = 0; i < 3; i++) Ln([ht[0] + 0.02 + i * 0.05, ht[1] - 0.02, ht[0] + 0.03 + i * 0.05 + sw2, ht[1] - 0.3 + i * 0.03], 0.016, cm); }
      if (miss < 2) { for (i = 0; i < 4; i++) Ln([bR[0] - 0.24 + i * 0.12, bR[1] + r + 0.08, bR[0] - 0.24 + i * 0.12 + sw2, bR[1] + r - 0.05], 0.014, cm); Ln([bR[0] - 0.28, bR[1] + r + 0.09, bR[0] + 0.14, bR[1] + r + 0.09], 0.02, cm); }
      g.setLineDash([]);
      return;
    }
    if (k === 'bone_armor') {
      // bones lashed to the frame, a skull on the nose
      var bn = tc('armor', '#e9dfc4'), bd = shade(bn, -0.25);
      for (i = 0; i < 4; i++) bone(mx - 0.2 + i * 0.12, my + 0.14, mx - 0.14 + i * 0.12, my - 0.16, 0.03, i % 2 ? bd : bn);
      bone(mx - 0.24, my - 0.02, mx + 0.22, my + 0.02, 0.028, bn);
      if (miss < 2) { for (i = 0; i < 3; i++) { var aa = 0.5 + i * 0.5; bone(bR[0] + cos(aa) * (r + 0.06), bR[1] + sin(aa) * (r + 0.06), bR[0] + cos(aa + 0.45) * (r + 0.08), bR[1] + sin(aa + 0.45) * (r + 0.08), 0.026, bn); } }
      if (miss < 1) {
        var kx = ht[0] + 0.1, ky = ht[1] - 0.06;
        B(kx - 0.08, ky - 0.08, 0.17, 0.15, bn); Bf(kx - 0.05, ky - 0.13, 0.11, 0.05, bd);
        Bf(kx - 0.055, ky - 0.03, 0.045, 0.045, '#1b1410'); Bf(kx + 0.03, ky - 0.03, 0.045, 0.045, '#1b1410');
        for (i = 0; i < 4; i++) Bf(kx - 0.05 + i * 0.03, ky - 0.13, 0.018, 0.025, '#1b1410');
        if (bFury) { Gl(kx - 0.045, ky - 0.02, 0.025, 0.025, '#ff3a1a'); Gl(kx + 0.04, ky - 0.02, 0.025, 0.025, '#ff3a1a'); }
      }
      return;
    }
    if (k === 'scrap_plates') {
      if (miss < 2) Pg([bR[0] - 0.27, bR[1] + r + 0.1, bR[0] - 0.25, bR[1] + r + 0.04, bR[0] + 0.1, bR[1] + r + 0.07, bR[0] + 0.12, bR[1] + r + 0.12], '#8a5a2b');
      Pg([mx - 0.2, my - 0.12, mx + 0.16, my - 0.14, mx + 0.2, my + 0.1, mx - 0.14, my + 0.14], '#7a4322');
      Ln([mx - 0.14, my + 0.14, mx + 0.2, my + 0.1], 0.014, '#b77a4a'); Ln([mx - 0.2, my - 0.12, mx + 0.16, my - 0.14], 0.014, '#4a260f');
      Pg([mx - 0.02, my - 0.13, mx + 0.16, my - 0.14, mx + 0.18, my - 0.02, mx + 0.0, my + 0.0], '#3f7d78');
      Ci(mx - 0.15, my - 0.08, 0.014, '#d8c9a8'); Ci(mx + 0.15, my + 0.07, 0.014, '#d8c9a8'); Ci(mx - 0.1, my + 0.1, 0.014, '#d8c9a8'); Ci(mx + 0.12, my - 0.1, 0.014, '#d8c9a8');
      if (miss < 1) {
        Pg([ht[0] + 0.06, ht[1] + 0.07, ht[0] + 0.14, ht[1] + 0.02, ht[0] + 0.16, hb[1] - 0.1, ht[0] + 0.09, hb[1] - 0.13], '#8a6a4a');
        Ln([ht[0] + 0.06, ht[1] + 0.07, ht[0] + 0.14, ht[1] + 0.02], 0.014, '#c9a57a');
        Ci(ht[0] + 0.11, ht[1] - 0.02, 0.013, '#d8c9a8'); Ci(ht[0] + 0.12, hb[1] - 0.07, 0.013, '#d8c9a8');
      }
      Gl(mx - 0.1, my + 0.02, 0.1, 0.014, ORANGE);
    } else if (k === 'spiked_cage') {
      var bar = '#35373c', sp = '#b9b3a6';
      Ln([hb[0] + 0.04, hb[1], bF[0] + 0.02, bF[1] + r + 0.14, bF[0] + r + 0.1, bF[1] + r * 0.5, bF[0] + r + 0.12, bF[1] + 0.02], 0.038, bar);
      for (i = 0; i < 4; i++) {
        var sy0 = bF[1] + 0.05 + i * (r * 0.33), sx0 = bF[0] + r + 0.11 - (i > 2 ? 0.05 : 0);
        Pg([sx0, sy0 - 0.03, sx0 + 0.15, sy0, sx0, sy0 + 0.03], sp);
      }
      Ln([bb[0] - 0.12, 0.0, hb[0] - 0.02, 0.1], 0.036, bar);
      for (i = 0; i < 3; i++) { var qx = bb[0] + 0.02 + i * 0.13; Pg([qx - 0.03, 0.02 + i * 0.022, qx, -0.11 + i * 0.022, qx + 0.03, 0.025 + i * 0.022], sp); }
      Ln([bR[0] + 0.05, bR[1] + r + 0.06, bR[0] - 0.2, bR[1] + r + 0.2, bR[0] - 0.28, 0.98], 0.038, bar);
      for (i = 0; i < 3; i++) { var hy = bR[1] + r + 0.25 + i * 0.13; Pg([bR[0] - 0.22 - i * 0.02, hy - 0.03, bR[0] - 0.39 - i * 0.02, hy + 0.01, bR[0] - 0.23 - i * 0.02, hy + 0.04], sp); }
      Gl(bF[0] + r + 0.02, bF[1] + r * 0.62, 0.06, 0.016, ORANGE);
    } else {
      var ac = '#4b5058', a2 = '#565c66';
      if (miss < 2) {
        Pg([bR[0] - 0.34, bR[1] + r + 0.13, bR[0] - 0.3, bR[1] + r + 0.03, bR[0] + 0.16, bR[1] + r + 0.03, bR[0] + 0.2, bR[1] + r + 0.16], ac);
        Ln([bR[0] - 0.34, bR[1] + r + 0.13, bR[0] + 0.2, bR[1] + r + 0.16], 0.014, '#8b929c');
      }
      Pg([bb[0] - 0.22, 0.3, hb[0] - 0.06, 0.36, hb[0] - 0.02, 0.08, bb[0] + 0.1, -0.12, bb[0] - 0.2, -0.1], a2);
      Ln([bb[0] - 0.22, 0.3, hb[0] - 0.06, 0.36], 0.016, '#99a0aa'); Ln([bb[0] + 0.1, -0.12, bb[0] - 0.2, -0.1], 0.016, '#2a2d32');
      Gl(bb[0] - 0.14, 0.2, hb[0] - bb[0] - 0.02, 0.018, CYAN);
      Bf(bb[0] - 0.05, -0.02, 0.2, 0.03, '#7a4322');
      for (i = 0; i < 4; i++) Ci(bb[0] - 0.15 + i * (hb[0] - bb[0] - 0.02) / 3, 0.03 + i * 0.012, 0.014, '#c9ccd2');
      if (miss < 1) {
        Pg([ht[0] - 0.02, ht[1] + 0.11, ht[0] + 0.17, ht[1] + 0.02, bF[0] + 0.1, bF[1] + r + 0.11, bF[0] - 0.03, bF[1] + r + 0.07, hb[0] - 0.02, hb[1] - 0.05], ac);
        Ln([ht[0] - 0.02, ht[1] + 0.11, ht[0] + 0.17, ht[1] + 0.02], 0.016, '#8b929c');
        Gl(ht[0] + 0.08, ht[1] - 0.09, 0.07, 0.018, ORANGE);
        Bf(bF[0] + 0.0, bF[1] + r + 0.085, 0.09, 0.022, '#7a4322');
      }
    }
  }

  function wingPart(G, pose, far) {
    var wx = G.bb[0] + (far ? 0.07 : 0), wy = 0.36 + (far ? 0.05 : 0), fl = pose.airborne ? 0.14 + 0.05 * sin(bT * 14) : 0.0,
      c = far ? '#5f4326' : '#8a5a2b';
    Pg([wx + 0.24, wy + 0.02, wx - 0.1, wy + 0.09, wx - 0.78, wy + 0.3 + fl, wx - 0.82, wy + 0.2 + fl, wx - 0.3, wy - 0.05], c);
    if (far) return;
    Ln([wx - 0.1, wy + 0.09, wx - 0.78, wy + 0.3 + fl], 0.016, '#c9a57a');
    Ln([wx - 0.05, wy + 0.02, wx - 0.45, wy + 0.13 + fl * 0.5], 0.012, '#5f3d1c'); Ln([wx - 0.2, wy - 0.02, wx - 0.62, wy + 0.16 + fl * 0.7], 0.012, '#5f3d1c');
    Ln([wx + 0.18, wy + 0.035, wx - 0.08, wy + 0.085], 0.016, CYAN);
    Ci(wx + 0.1, wy + 0.02, 0.016, '#d8c9a8'); Ci(wx - 0.12, wy + 0.04, 0.016, '#d8c9a8');
  }

  function extraPart(G, vis, pose) {
    var k = vis.extra, ht = G.ht, hb = G.hb, gx = G.grip[0], gy = G.grip[1], r = G.r;
    if (extraPic(G, k, pose)) return;
    if (k === 'glider' || k === 'grapple_hook') { skyExtra(G, k, pose); return; }
    if (k === 'instructor_paddle') {
      // the instructor's paddle, stuck upright in a clamp on the rack; it wobbles with the ride
      var kx = G.rack[0], ky = G.rack[1];
      B(kx - 0.05, ky, 0.1, 0.07, '#3a3e44');
      g.save(); g.translate(kx, ky + 0.05); g.rotate(0.14 + sin(bT * 11) * 0.02 * min(1, bSpd / 6 || 0) + sin(bT * 2.1) * 0.02);
      T(0, 0, 0, 0.27, 0.034, '#e9e4d6'); T(0, 0, 0, 0.1, 0.042, '#1b1b1d');
      Ci(0, 0.42, 0.172, '#7d1016'); Ci(0, 0.42, 0.162, '#d8232b'); Ci(0, 0.42, 0.112, '#f8f5ec'); Ci(0, 0.42, 0.058, '#d8232b');
      Ar(0, 0.42, 0.14, 1.7, 2.9, 0.018, 'rgba(255,255,255,0.65)');
      g.restore();
    } else if (k === 'nitro_tank') {
      var nx = bR[0] + 0.04, ny = bR[1] + r * 0.6;
      T(nx - 0.17, ny - 0.02, nx + 0.17, ny + 0.04, 0.105, '#2a6fd6');
      Ci(nx - 0.19, ny - 0.024, 0.052, '#2a6fd6'); Ci(nx + 0.19, ny + 0.044, 0.052, '#1d56ad');
      Ln([nx - 0.06, ny - 0.045, nx - 0.05, ny + 0.06], 0.03, '#f1f5ff');
      Bf(nx + 0.21, ny + 0.03, 0.05, 0.03, '#c9ccd2'); Gl(nx + 0.06, ny + 0.02, 0.03, 0.02, CYAN);
      Ln([nx + 0.25, ny + 0.045, G.eng[0] - 0.05, G.eng[1] + 0.12, G.eng[0], G.eng[1] + 0.05], 0.012, '#c9ccd2');
    } else if (k === 'flamer') {
      var tx = bF[0] + 0.2, ty = hb[1] + 0.04, f = 0.06 + 0.025 * sin(bT * 33) + (pose.boosting ? 0.3 + 0.1 * sin(bT * 51) : 0);
      T(hb[0] + 0.02, hb[1] + 0.07, tx, ty, 0.04, '#2b2b2e');
      B(hb[0] - 0.02, hb[1] + 0.09, 0.14, 0.07, '#b5281f'); Bf(tx - 0.02, ty - 0.035, 0.035, 0.07, '#55585e');
      Pg([tx + 0.01, ty - 0.03, tx + 0.02 + f * 1.6, ty + 0.005, tx + 0.01, ty + 0.03], 'rgba(255,122,26,0.85)');
      Pg([tx + 0.01, ty - 0.016, tx + 0.02 + f, ty + 0.003, tx + 0.01, ty + 0.016], '#ffe9a8');
    } else if (k === 'wings') {
      wingPart(G, pose, false);
    } else if (k === 'magnet') {
      var mx = ht[0] + 0.24, my = ht[1] + 0.24, pu = (bT * 1.6) % 1;
      T(ht[0] + 0.02, ht[1] + 0.04, mx - 0.08, my, 0.026, '#55585e');
      g.lineCap = 'butt'; Ar(mx, my, 0.07, PI / 2, PI * 1.5, 0.048, '#c62828'); g.lineCap = 'round';
      Bf(mx, my + 0.046, 0.07, 0.048, '#c62828'); Bf(mx, my - 0.094, 0.07, 0.048, '#c62828');
      Bf(mx + 0.07, my + 0.046, 0.03, 0.048, '#d5d9de'); Bf(mx + 0.07, my - 0.094, 0.03, 0.048, '#d5d9de');
      g.globalAlpha = 1 - pu; Ar(mx + 0.1, my, 0.05 + pu * 0.14, -0.9, 0.9, 0.014, CYAN); g.globalAlpha = 1;
      Ar(mx + 0.1, my, 0.05, -0.9, 0.9, 0.012, 'rgba(98,241,255,0.6)');
    } else if (k === 'horn') {
      Pg([gx + 0.08, gy + 0.06, gx + 0.3, gy + 0.15, gx + 0.3, gy - 0.02, gx + 0.08, gy + 0.035], '#d2a52b');
      Ln([gx + 0.08, gy + 0.06, gx + 0.3, gy + 0.15], 0.012, '#f6dc86');
      T(gx + 0.3, gy - 0.035, gx + 0.3, gy + 0.165, 0.03, '#b98a1e');
      Ci(gx + 0.045, gy + 0.048, 0.045, '#1b1b1b');
    } else if (k === 'rocket_pack') {
      // two rockets strapped on the rack, firing when boosting
      var K2 = G.rack, rc2 = tc('extra', '#b3261e'), j;
      for (j = 0; j < 2; j++) {
        var rx = K2[0] - 0.05, ry = K2[1] + 0.09 + j * 0.13;
        if (bBoost || bFury) {
          var fr = 0.16 + 0.08 * sin(bT * 47 + j * 3) + (bFury ? 0.1 : 0);
          Pg([rx - 0.26, ry - 0.04, rx - 0.26 - fr * 1.6, ry, rx - 0.26, ry + 0.04], 'rgba(255,122,26,0.85)'); Pg([rx - 0.26, ry - 0.02, rx - 0.26 - fr, ry, rx - 0.26, ry + 0.02], '#ffe9a8');
        }
        T(rx - 0.25, ry, rx + 0.16, ry, 0.08, '#d5d9de'); Pg([rx + 0.16, ry - 0.04, rx + 0.27, ry, rx + 0.16, ry + 0.04], rc2);
        Pg([rx - 0.25, ry + 0.035, rx - 0.3, ry + 0.08, rx - 0.17, ry + 0.035], rc2); Bf(rx - 0.02, ry - 0.04, 0.03, 0.08, '#2b2d31');
      }
    } else if (k === 'lantern') {
      // festa lantern swinging from a little gallows on the rack
      var K3 = G.rack, lx = K3[0] + 0.02, ly = K3[1] + 0.78, la = sin(bT * 2.2) * 0.15 - clamp(bSpd * 0.02, -0.45, 0.45), lpx, lpy, lc2 = tc('extra', '#ffcf6a');
      T(K3[0] + 0.06, K3[1], lx, ly, 0.025, '#2b2b2e'); T(lx, ly, lx + 0.12, ly, 0.02, '#2b2b2e');
      lpx = lx + 0.12 + sin(la) * 0.16; lpy = ly - cos(la) * 0.16;
      Ln([lx + 0.12, ly, lpx, lpy], 0.008, '#141414');
      g.globalAlpha = 0.2 + 0.1 * sin(bT * 7); Ci(lpx, lpy - 0.07, 0.14, lc2); g.globalAlpha = 1;
      B(lpx - 0.045, lpy - 0.14, 0.09, 0.12, '#3a2a1f'); Gl(lpx - 0.028, lpy - 0.12, 0.056, 0.08, lc2);
      Pg([lpx - 0.06, lpy - 0.02, lpx, lpy + 0.03, lpx + 0.06, lpy - 0.02], '#b3261e');
    } else if (k === 'stew_pot') {
      // Nonna's terracotta pot strapped beside the rear wheel like a pannier, still steaming
      var px = bR[0] - 0.3, py = bR[1] + r * 0.55 + 0.1 + abs(sin(bT * 6)) * 0.008, i, ph;
      Ln([G.rack[0] - 0.12, G.rack[1], px - 0.1, py + 0.1], 0.016, '#3a2412'); Ln([G.rack[0] + 0.02, G.rack[1], px + 0.1, py + 0.1], 0.016, '#3a2412');
      El(px, py, 0.17, 0.13, 0, '#a8552b'); Bf(px - 0.17, py + 0.01, 0.34, 0.08, '#a8552b');
      Bf(px - 0.18, py + 0.085, 0.36, 0.03, '#7a3a1c'); El(px, py + 0.125, 0.13, 0.04, 0, '#c9773f'); Ci(px, py + 0.165, 0.024, '#3a2412');
      Bf(px - 0.215, py + 0.03, 0.045, 0.03, '#3a2412'); Bf(px + 0.17, py + 0.03, 0.045, 0.03, '#3a2412');
      Ln([px - 0.13, py - 0.03, px - 0.08, py + 0.01, px - 0.03, py - 0.03, px + 0.02, py + 0.01, px + 0.07, py - 0.03, px + 0.12, py + 0.01], 0.012, '#f1e3c0');
      El(px - 0.06, py - 0.045, 0.05, 0.025, 0.3, 'rgba(255,255,255,0.18)');
      for (i = 0; i < 2; i++) {
        ph = (bT * 0.9 + i * 0.5) % 1;
        g.globalAlpha = (1 - ph) * 0.5; Ci(px - 0.04 + i * 0.08 + sin(bT * 3 + i) * 0.03 - ph * 0.12, py + 0.21 + ph * 0.3, 0.03 + ph * 0.045, '#f1ead8');
      }
      g.globalAlpha = 1;
    }
  }

  function sawBlade(x, y, R, a0, c) {
    var i, a; if (fPic('p_saw', x, y, a0, R / 0.193, R / 0.193)) return;
    g.fillStyle = c; g.beginPath();
    for (i = 0; i < 14; i++) { a = a0 + i * TAU / 14; g.lineTo(x + cos(a) * R, y + sin(a) * R); g.lineTo(x + cos(a + 0.2) * R * 0.82, y + sin(a + 0.2) * R * 0.82); }
    g.closePath(); g.fill();
    Ci(x, y, R * 0.55, shade(c, -0.2)); Ri(x, y, R * 0.35, 0.012, '#55585e'); Ci(x, y, R * 0.15, '#2b2d31');
    for (i = 0; i < 3; i++) { a = a0 + i * 2.094; Ci(x + cos(a) * R * 0.38, y + sin(a) * R * 0.38, 0.016, '#2b2d31'); }
  }
  // weapon on the bike; pose.fire 0..1 = muzzle flash / stream intensity
  function weaponPart(G, vis, pose) {
    var k = vis.weapon, ht = G.ht, hb = G.hb, r = G.r, f = pose.fire || 0, mx = ht[0] + 0.1, my = ht[1] + 0.16, i, a;
    if (!k || k === 'none') return;
    if (k === 'sky_harpoon' || k === 'thunder_cannon' || k === 'rust_missiles') { skyWeapon(G, k, pose); return; }
    if (weaponPic(G, k, pose)) return;
    if (k === 'ram_spikes') {
      var ax = bF[0] + r + 0.1, ay = bF[1];
      T(hb[0] + 0.02, hb[1] - 0.04, ax, ay + 0.18, 0.035, '#2b2d31'); T(bF[0], bF[1], ax, ay - 0.02, 0.035, '#2b2d31');
      Pg([ax - 0.03, ay + 0.3, ax + 0.07, ay + 0.26, ax + 0.1, ay - 0.16, ax - 0.03, ay - 0.2], '#55585e');
      Ln([ax - 0.03, ay + 0.3, ax + 0.07, ay + 0.26], 0.014, '#99a0aa');
      for (i = 0; i < 4; i++) Pg([ax + 0.07, ay + 0.22 - i * 0.12, ax + 0.31 - (i % 2) * 0.07, ay + 0.185 - i * 0.12, ax + 0.07, ay + 0.15 - i * 0.12], '#d5d0c2');
      Gl(ax - 0.02, ay + 0.02, 0.1, 0.016, ORANGE);
      return;
    }
    if (k === 'red_pen') {
      // a red pen as long as the bike, couched like a lance along the frame; it thrusts and leaves a red stroke when it strikes
      var pl = 0.2 * f, py = my - 0.02, px = mx - 0.3 + pl;
      T(ht[0] + 0.02, ht[1] + 0.04, mx - 0.06, py, 0.035, '#2b2d31'); T(hb[0] + 0.02, hb[1] + 0.06, mx + 0.1, py, 0.028, '#2b2d31');
      if (f > 0) { g.globalAlpha = f; g.strokeStyle = '#ff3b30'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(px + 0.75, py - 0.16); g.quadraticCurveTo(px + 1.35, py - 0.26, px + 1.3, py + 0.02); g.quadraticCurveTo(px + 1.26, py + 0.22, px + 0.95, py + 0.2); g.stroke(); g.globalAlpha = 1; }
      g.save(); g.translate(px, py); g.rotate(-0.05 + sin(bT * 9) * 0.004); g.scale(1.3, 1.45);
      Bf(-0.3, -0.05, 0.07, 0.1, '#7d1016'); Bf(-0.235, -0.056, 0.02, 0.112, '#f0d070');
      Bf(-0.22, -0.055, 0.42, 0.11, '#d8232b'); Bf(-0.22, 0.018, 0.42, 0.022, 'rgba(255,255,255,0.55)'); Bf(-0.22, -0.055, 0.42, 0.028, 'rgba(70,0,6,0.4)');
      Bf(0.2, -0.05, 0.5, 0.1, '#f4f0e4'); Bf(0.2, -0.05, 0.5, 0.026, 'rgba(60,40,30,0.2)'); Bf(0.24, -0.014, 0.44, 0.03, '#d8232b'); Bf(0.2, -0.058, 0.03, 0.116, '#f0d070');
      T(-0.2, 0.075, 0.1, 0.075, 0.018, '#f0d070'); T(-0.2, 0.05, -0.2, 0.075, 0.018, '#f0d070'); Ci(0.1, 0.068, 0.016, '#f0d070');
      Pg([0.7, -0.05, 0.7, 0.05, 0.88, 0.014, 0.88, -0.014], '#d8232b'); Pg([0.7, 0.05, 0.88, 0.014, 0.88, 0.004, 0.7, 0.026], 'rgba(255,255,255,0.4)'); Pg([0.88, -0.014, 0.88, 0.014, 0.97, 0], '#c9ccd2'); Ci(0.97, 0, 0.012, '#ff3b30');
      g.restore();
      Ri(mx - 0.06, py - 0.01, 0.088, 0.02, '#55585e'); Ri(mx + 0.1, py - 0.018, 0.084, 0.02, '#55585e');
      return;
    }
    T(ht[0] + 0.02, ht[1] + 0.05, mx, my, 0.03, '#2b2d31');
    if (k === 'flamer_gun') {
      B(mx - 0.2, my - 0.01, 0.16, 0.1, '#b5281f'); Bf(mx - 0.17, my + 0.09, 0.05, 0.03, '#d8b04a');
      T(mx - 0.05, my + 0.04, mx + 0.3, my + 0.04, 0.045, '#3a3d42'); Bf(mx + 0.28, my + 0.005, 0.05, 0.07, '#17171a');
      var fl = 0.05 + 0.02 * sin(bT * 37) + f * (0.9 + 0.2 * sin(bT * 61));
      Pg([mx + 0.33, my - 0.005 - f * 0.05, mx + 0.34 + fl * 1.5, my + 0.045 + f * 0.06 * sin(bT * 23), mx + 0.33, my + 0.085 + f * 0.05], 'rgba(255,122,26,0.85)');
      Pg([mx + 0.33, my + 0.02, mx + 0.34 + fl, my + 0.045, mx + 0.33, my + 0.065], '#ffe9a8');
    } else if (k === 'harpoon') {
      B(mx - 0.16, my - 0.02, 0.3, 0.09, '#3a3d42'); Ri(mx - 0.1, my - 0.07, 0.05, 0.022, '#c9a57a'); Ri(mx - 0.1, my - 0.07, 0.025, 0.012, '#a8875a');
      if (f < 0.45) { T(mx + 0.1, my + 0.025, mx + 0.42, my + 0.025, 0.02, '#c9ccd2'); Pg([mx + 0.4, my - 0.035, mx + 0.56, my + 0.025, mx + 0.4, my + 0.085, mx + 0.445, my + 0.025], '#e3e5e8'); }
      else { g.globalAlpha = f; Ci(mx + 0.18, my + 0.025, 0.06, '#ffe9a8'); g.globalAlpha = 1; }
      Gl(mx - 0.12, my + 0.05, 0.1, 0.014, CYAN);
    } else if (k === 'pastizzi_cannon') {
      B(mx - 0.26, my - 0.03, 0.15, 0.08, '#c9a57a');
      for (i = 0; i < 3; i++) Pg([mx - 0.255 + i * 0.045, my + 0.06, mx - 0.23 + i * 0.045, my + 0.105, mx - 0.205 + i * 0.045, my + 0.06, mx - 0.23 + i * 0.045, my + 0.04], '#e8b04a');
      g.save(); g.translate(mx, my + 0.02); g.rotate(0.5);
      B(-0.08, -0.07, 0.3 - f * 0.05, 0.14, '#8a5a2b'); Bf(0.2 - f * 0.05, -0.085, 0.04, 0.17, '#d8b04a'); Bf(-0.02, -0.07, 0.03, 0.14, '#5f3d1c');
      if (f > 0) { g.globalAlpha = f; Ci(0.32, 0, 0.05 + 0.09 * f, '#ffe9a8'); g.globalAlpha = 1; }
      g.restore();
    } else if (k === 'scrap_cannon') {
      B(mx - 0.14, my - 0.03, 0.18, 0.13, '#45434a'); Bf(mx - 0.1, my + 0.1, 0.1, 0.05, '#7a4322');
      for (i = 0; i < 3; i++) T(mx + 0.02, my + i * 0.04, mx + 0.3 - i * 0.03 - f * 0.04, my + i * 0.04, 0.034, i % 2 ? '#8d9096' : '#6c6f75');
      if (f > 0) { g.globalAlpha = f; Pg([mx + 0.3, my - 0.05, mx + 0.5 + f * 0.12, my + 0.04, mx + 0.3, my + 0.13], '#ffd98a'); g.globalAlpha = 1; }
    } else if (k === 'saw_blades') {
      // twin circular saws on an arm ahead of the front wheel
      var bx = bF[0] + r + 0.16, by = bF[1] + 0.3, sp = bT * (9 + f * 30);
      T(mx, my, bx, by, 0.04, '#2b2d31'); T(hb[0], hb[1] - 0.05, bx, by, 0.03, '#2b2d31');
      sawBlade(bx, by, 0.19, sp, tc('weapon', '#c9ccd2'));
      if (f > 0) { g.globalAlpha = f; Ci(bx + 0.18, by - 0.05, 0.05 + f * 0.05, '#ffd98a'); g.globalAlpha = 1; }
    } else if (k === 'gatling_pastizzi') {
      // rotating barrel cluster fed from a hopper of pastizzi
      var gs = bT * (2 + f * 40), q, ob;
      B(mx - 0.27, my - 0.01, 0.15, 0.1, '#8a5a2b');
      for (q = 0; q < 4; q++) Pg([mx - 0.265 + q * 0.035, my + 0.09, mx - 0.245 + q * 0.035, my + 0.13, mx - 0.225 + q * 0.035, my + 0.09, mx - 0.245 + q * 0.035, my + 0.07], '#e8b04a');
      B(mx - 0.1, my - 0.03, 0.12, 0.12, tc('weapon', '#45434a'));
      for (q = 0; q < 3; q++) { ob = sin(gs + q * 2.094) * 0.03; T(mx + 0.02, my + 0.03 + ob, mx + 0.34, my + 0.03 + ob, 0.022, cos(gs + q * 2.094) > 0 ? '#9aa0a6' : '#55585e'); }
      Bf(mx + 0.3, my - 0.02, 0.025, 0.1, '#2b2d31');
      if (f > 0) { g.globalAlpha = f; Pg([mx + 0.33, my - 0.03, mx + 0.48 + f * 0.1, my + 0.03, mx + 0.33, my + 0.09, mx + 0.4, my + 0.03], '#ffe9a8'); g.globalAlpha = 1; }
    } else if (k === 'fuochi_launcher') {
      // fireworks rack: four painted tubes angled up, fuses spitting sparks
      g.save(); g.translate(mx - 0.08, my); g.rotate(0.6);
      for (i = 0; i < 4; i++) { B(0, -0.02 + i * 0.055, 0.3, 0.045, FESTA[i]); Pg([0.3, -0.025 + i * 0.055, 0.36, 0.0025 + i * 0.055, 0.3, 0.03 + i * 0.055], '#f4f1e8'); }
      Bf(-0.02, -0.04, 0.04, 0.27, '#3a2a1f');
      for (i = 0; i < 4; i++) if (sin(bT * 23 + i * 1.7) > 0.3) Ci(-0.03, 0.0 + i * 0.055, 0.014, '#ffe9a8');
      g.restore();
      if (f > 0) { for (i = 0; i < 8; i++) { a = i * TAU / 8 + bT; Ci(mx + 0.18 + cos(a) * (0.08 + f * 0.14), my + 0.3 + sin(a) * (0.08 + f * 0.14), 0.02, FESTA[i % 5]); } }
    } else if (k === 'fulmine_cannon') {
      // lightning cannon: copper coils that glow, two prongs, a jagged bolt when it fires
      var fc = tc('weapon', '#2a6fe0');
      B(mx - 0.16, my - 0.03, 0.18, 0.12, '#2b2d31');
      T(mx, my + 0.03, mx + 0.3, my + 0.03, 0.07, '#3a3d42');
      g.globalAlpha = 0.5 + 0.5 * abs(sin(bT * 9)); for (i = 0; i < 4; i++) Bf(mx + 0.04 + i * 0.06, my - 0.01, 0.022, 0.08, i % 2 ? '#c9772e' : fc); g.globalAlpha = 1;
      Pg([mx + 0.3, my + 0.07, mx + 0.42, my + 0.09, mx + 0.32, my + 0.04], '#9aa0a6'); Pg([mx + 0.3, my - 0.01, mx + 0.42, my - 0.03, mx + 0.32, my + 0.02], '#9aa0a6');
      if (f > 0) {
        g.strokeStyle = '#eaffff'; g.lineWidth = 0.014 + f * 0.016; g.globalAlpha = 0.6 + 0.4 * f; g.beginPath(); g.moveTo(mx + 0.42, my + 0.03);
        for (i = 1; i <= 5; i++) g.lineTo(mx + 0.42 + i * (0.12 + f * 0.1), my + 0.03 + sin(bT * 97 + i * 2.3) * 0.07);
        g.stroke(); g.globalAlpha = 1;
      } else { g.globalAlpha = 0.5 + 0.5 * sin(bT * 31); Ci(mx + 0.4, my + 0.03, 0.02, CYAN); g.globalAlpha = 1; }
    } else if (k === 'tesla_coil') {
      if (!pPic('weapon', 'weapon_tesla', mx, my)) { B(mx - 0.08, my - 0.02, 0.16, 0.06, '#2b2d31');
      for (i = 0; i < 5; i++) Bf(mx - 0.045 + (i % 2) * 0.005, my + 0.045 + i * 0.035, 0.09, 0.02, '#c9772e');
      El(mx, my + 0.26, 0.09, 0.04, 0, '#c9ccd2'); El(mx - 0.02, my + 0.27, 0.04, 0.012, 0, '#ffffff'); }
      g.strokeStyle = f > 0 ? '#eaffff' : CYAN; g.lineWidth = 0.012 + f * 0.012; g.globalAlpha = 0.45 + 0.55 * abs(sin(bT * 31)); g.beginPath();
      for (i = 0; i < (f > 0 ? 3 : 1); i++) {
        a = bT * 17 + i * 2.1;
        var tx2 = mx + cos(a) * (0.16 + f * 0.3), ty2 = my + 0.26 + sin(a) * (0.12 + f * 0.2);
        g.moveTo(mx, my + 0.26); g.lineTo((mx + tx2) / 2 + sin(bT * 90 + i) * 0.04, (my + 0.26 + ty2) / 2 + cos(bT * 70 + i) * 0.04); g.lineTo(tx2, ty2);
      }
      g.stroke(); g.globalAlpha = 1;
    }
  }

  // persistent damage: scratches, soot, tape, a strip hanging loose, a glowing crack; oil and a hot glow at the motor
  function damagePart(G, wf, wm) {
    var bb = G.bb, st = G.st, ht = G.ht, hb = G.hb, x, y, s;
    if (wf > 0.15) {
      x = lerp(st[0], ht[0], 0.45); y = lerp(st[1], ht[1], 0.45) - 0.03;
      Ln([x - 0.07, y + 0.01, x + 0.05, y - 0.015], 0.01, 'rgba(235,235,225,0.7)'); Ln([x - 0.03, y - 0.02, x + 0.08, y - 0.04], 0.008, 'rgba(235,235,225,0.55)');
      El(x + 0.13, y, 0.04, 0.018, 0.2, 'rgba(15,10,8,0.5)');
    }
    if (wf > 0.3) { x = lerp(bb[0], hb[0], 0.5); y = lerp(bb[1], hb[1], 0.5); El(x, y, 0.075, 0.04, 0.6, 'rgba(15,10,8,0.6)'); Bf(x - 0.02, y - 0.01, 0.04, 0.02, '#b9bcc2'); }
    if (wf > 0.45) {
      x = lerp(bb[0], st[0], 0.55); y = lerp(bb[1], st[1], 0.55);
      g.save(); g.translate(x, y); g.rotate(atan2(st[1] - bb[1], st[0] - bb[0]));
      Bf(-0.035, -G.th * 0.75, 0.07, G.th * 1.5, '#b9b29a'); Bf(-0.035, -G.th * 0.75, 0.012, G.th * 1.5, '#8d876f'); g.restore();
    }
    if (wf > 0.6) { s = 0.5 + sin(bT * 7) * 0.25 + clamp(bSpd * 0.03, -0.5, 0.5); x = bR[0] - 0.05; y = bR[1] + G.r + 0.06; T(x, y, x - sin(s) * 0.2, y - cos(s) * 0.2, 0.022, '#6b4a2f'); }
    if (wf > 0.75) {
      x = hb[0] - 0.03; y = hb[1] + 0.05;
      Ln([x, y + 0.08, x + 0.025, y + 0.04, x - 0.01, y + 0.01, x + 0.02, y - 0.04], 0.014, '#1b1410');
      g.globalAlpha = 0.5 + 0.5 * sin(bT * 13); Ln([x + 0.025, y + 0.04, x - 0.01, y + 0.01], 0.008, ORANGE); g.globalAlpha = 1;
    }
    if (wm > 0.25) {
      x = bMot[0]; y = bMot[1];
      g.globalAlpha = 0.25 + wm * 0.35; El(x - 0.02, y - 0.02, 0.09 + wm * 0.06, 0.055 + wm * 0.04, 0, '#0c0908'); g.globalAlpha = 1;
      Ln([x - 0.04, y - 0.07, x - 0.05, y - 0.17 - wm * 0.08], 0.014, '#17110d');
      if (wm > 0.6) { g.globalAlpha = max(0, 0.35 + 0.35 * sin(bT * 23) * sin(bT * 7)); Ci(x, y, 0.06, '#ff7a1a'); g.globalAlpha = 1; }
    }
  }

  // ------------------------------------------------------------------ v6 upgrade looks (level 0 = untouched)
  // 1..5 tuned, 6..10 "Follia": each slot gets visibly crazier
  var LIGHTS = ['#62f1ff', '#ff3bd0', '#7dff9a', '#ffd34d'];
  // ---- painted upgrades (art-src/tune/up.js, glory.js): five parts per slot, each one on its place on the bike. Every level replaces one part:
  // 1-5 steel, 6-10 red copper, 11-15 gold, 16-20 violet enamel. Cells [x, y, w, h, pivot x, pivot y] in 1/300 m, a row of 68 per material
  var TU = { lug: [0, 0, 56, 40, 28, 20], pipe: [56, 0, 136, 40, 129, 22], turbo: [192, 0, 66, 66, 32, 34], cell: [258, 0, 32, 66, 16, 4], rim: [290, 0, 142, 58, 71, 118], petal: [432, 0, 56, 48, 28, 46], coil: [488, 0, 50, 26, 25, 13], scale: [538, 0, 52, 56, 25, 12], shell: [590, 0, 22, 46, 11, 22], flag: [612, 0, 82, 40, 77, 20], knob: [694, 0, 30, 30, 14, 14] };
  var TG = { wingA: [0, 0, 166, 158, 152, 146], wingB: [166, 0, 196, 188, 182, 176], sun: [0, 158, 76, 76, 38, 38], ribbon: [80, 190, 156, 32, 151, 17] };
  function tHas(id) { return !!(RB.artIndex && RB.artIndex['tune/' + id] && mod('paint', 'art')); }
  function upArt() { return tHas('up'); }
  // the picture near its size on the screen, kept (see rPic); null while it loads
  function tuArt(id) {
    var e = RB.paint.art('tune/' + id), st, k, c, q; if (!e || !e.ready || !e.img) return null;
    st = clamp(Math.ceil(Math.log(bScale / 40) * 2.885), 0, 8); k = 'tune/' + id + st; c = bArt[k];
    if (!c) { q = min(e.img.naturalWidth / e.w, 0.2 * Math.pow(1.4142, st)); c = tinted(e, e.w * q, e.h * q, null, null, 0); if (!c) return null; c.tq = q; c.tpx = e.px; c.tpy = e.py; c.tw = e.w; c.th = e.h; bArt[k] = c; bArtN++; }
    return c;
  }
  function tCell(c, b, row, x, y, a, sx, sy) {
    if (!c) return; var q = c.tq; g.save(); g.translate(x, y); if (a) g.rotate(a); g.scale(sx / 300, -sy / 300);
    g.drawImage(c, b[0] * q, (b[1] + row * 68) * q, b[2] * q, b[3] * q, -b[4], -b[5], b[2], b[3]); g.restore();
  }
  function tLv(s) { var v = bU ? +bU[s] : 0; return v > 0 ? min(20, floor(v)) : 0; }
  function tRow(l, i) { return l > i ? floor((l - 1 - i) / 5) : -1; }                 // material of part i at level l, -1 = not there yet
  function tuneFrame(G, c) {
    var l = tLv('frame'), a = atan2(G.ht[1] - G.st[1], G.ht[0] - G.st[0]), b = atan2(G.hb[1] - G.bb[1], G.hb[0] - G.bb[0]), i, r, P = [[G.bb, G.hb, 0.66, b], [G.st, G.ht, 0.74, a], [G.bb, G.hb, 0.3, b], [G.st, G.ht, 0.3, a], [G.st, G.bb, 0.42, atan2(G.st[1] - G.bb[1], G.st[0] - G.bb[0])]], k = clamp(G.th / 0.062, 0.9, 1.35);
    for (i = 0; i < 5; i++) { r = tRow(l, i); if (r >= 0) tCell(c, TU.lug, r, lerp(P[i][0][0], P[i][1][0], P[i][2]), lerp(P[i][0][1], P[i][1][1], P[i][2]), P[i][3], k, k); }
  }
  function tuneMotor(G, c) {
    var l = tLv('motor'), mx = bMot[0] - 0.05, my = bMot[1] - 0.02, i, r, a, k, x, y, hot = bThr > 0.45 || bBoost || bFury, fl; nPipes = 0;
    for (i = 4; i >= 0; i--) {
      r = tRow(l, i); if (r < 0) continue; a = -0.2 - i * 0.115; k = 1 - i * 0.045; x = mx - 0.418 * k * cos(a); y = my + i * 0.03 - 0.418 * k * sin(a);
      if (hot) {
        fl = (0.05 + 0.007 * l) * (0.75 + 0.35 * sin(bT * 37 + i * 2.3)) + (bFury ? 0.1 : 0) + (bBoost ? 0.05 : 0);
        Pg([x + 0.01, y - 0.03, x - fl * 1.5, y + fl * 0.75, x + 0.02, y + 0.03], 'rgba(255,122,26,0.85)'); Pg([x + 0.01, y - 0.016, x - fl * 0.8, y + fl * 0.4, x + 0.01, y + 0.016], '#ffe9a8');
      }
      tCell(c, TU.pipe, r, mx, my + i * 0.03, a, k, k);
    }
    for (i = 0; i < 5; i++) if (tRow(l, i) >= 0) { a = -0.2 - i * 0.115; k = 1 - i * 0.045; pipeT[nPipes * 2] = mx - 0.418 * k * cos(a); pipeT[nPipes * 2 + 1] = my + i * 0.03 - 0.418 * k * sin(a); nPipes++; }
    if (l >= 6) tCell(c, TU.turbo, floor((l - 1) / 5), bMot[0] + 0.12, bMot[1] + 0.11, 0, 0.8 + (l % 5) * 0.03, 0.8 + (l % 5) * 0.03);
  }
  function tuneEnergy(G, c) {
    var l = tLv('energy'), K = G.rack, i, r; T(K[0] - 0.19, K[1] - 0.012, K[0] + 0.19, K[1] - 0.012, 0.026, '#3a2c30'); Ln([K[0] - 0.18, K[1] - 0.005, K[0] + 0.18, K[1] - 0.005], 0.007, '#b9a58a');
    for (i = 0; i < 5; i++) { r = tRow(l, i); if (r >= 0) tCell(c, TU.cell, r, K[0] - 0.16 + i * 0.08, K[1] - 0.02, 0, 0.9, 0.78); }
  }
  function tuneWheel(c, w, r, ang, hub, track) {
    var l = tLv('tires'), i, m, k = r / 0.35 * (track ? 0.66 : 1);
    for (i = 0; i < 5; i++) { m = tRow(l, i); if (m >= 0) tCell(c, TU.rim, m, w[0], w[1], ang + i * TAU / 5, k, k); }
    l = tLv('brakes'); if (hub) return; k *= track ? 1.1 : 0.98;
    if (l) Ci(w[0], w[1], 0.05 * k, '#2a1a24');
    for (i = 0; i < 5; i++) { m = tRow(l, i); if (m >= 0) tCell(c, TU.petal, m, w[0], w[1], ang + 0.63 + i * TAU / 5, k, k); }
    if (l) tCell(c, TU.knob, tRow(l, 0), w[0], w[1], 0, k, k);
  }
  function tuneSusp(G, c) {
    var l = tLv('suspension'), i, k, r, x1, y1, x2, y2, a, z;
    for (k = 0; k < 2; k++) {
      if (k) { x1 = G.shock[0]; y1 = G.shock[1]; x2 = lerp(G.bb[0], bR[0], 0.62); y2 = lerp(G.bb[1], bR[1], 0.62); } else { x1 = lerp(G.hb[0], bF[0], 0.04); y1 = lerp(G.hb[1], bF[1], 0.04); x2 = lerp(G.hb[0], bF[0], 0.6); y2 = lerp(G.hb[1], bF[1], 0.6); }
      a = atan2(y1 - y2, x1 - x2) - PI / 2; z = sqrt((x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2)) / 5; if (z < 0.022) continue; T(x1, y1, x2, y2, 0.05, '#33262c'); Ln([x1 - 0.012, y1, x2 - 0.012, y2], 0.012, '#8d8276');
      for (i = 4; i >= 0; i--) { r = tRow(l, i); if (r >= 0) tCell(c, TU.coil, r, lerp(x1, x2, (i + 0.5) / 5), lerp(y1, y2, (i + 0.5) / 5), a, 1.02, min(1.7, z / 0.034)); }
    }
  }
  function tuneArmor(G, c) {
    var l = tLv('armor'), i, r, a, q = G.r + 0.125;
    g.lineCap = 'round'; for (i = 0; i < 2; i++) { r = i ? bF : bR; g.strokeStyle = '#2a1a20'; g.lineWidth = 0.05; g.beginPath(); g.arc(r[0], r[1], q, i ? 0.66 : 1, i ? 2.05 : 2.75); g.stroke(); g.strokeStyle = '#a08a72'; g.lineWidth = 0.012; g.beginPath(); g.arc(r[0], r[1], q + 0.016, i ? 0.66 : 1, i ? 2.05 : 2.75); g.stroke(); }
    for (i = 4; i >= 0; i--) { r = tRow(l, i); if (r < 0) continue; a = 1.12 + i * 0.36; tCell(c, TU.scale, r, bR[0] + cos(a) * q, bR[1] + sin(a) * q, a - PI / 2, 1.24, 0.9); a = 0.75 + i * 0.3; tCell(c, TU.scale, r, bF[0] + cos(a) * (q - 0.01), bF[1] + sin(a) * (q - 0.01), a - PI / 2, 1.04, 0.74); }
  }
  function tuneWeapon(G, vis, c, pose) {
    var l = tLv('weapon'), k = vis.weapon, f = pose.fire || 0, mx = G.ht[0] + 0.1, my = G.ht[1] + 0.16, i, r, x, y, fs; if (!k || k === 'none') return;
    if (k === 'ram_spikes') { for (i = 0; i < 5; i++) { r = tRow(l, i); if (r >= 0) tCell(c, TU.shell, r, bF[0] + G.r + 0.22, bF[1] + 0.27 - i * 0.085, -PI / 2, 1.25, 1.7); } return; }
    Ln([mx - 0.09, my + 0.005, mx - 0.03, my - 0.03, mx + 0.09, my - 0.045, mx + 0.21, my - 0.03, mx + 0.27, my + 0.005], 0.026, '#4a2c24');
    for (i = 0; i < 5; i++) { r = tRow(l, i); if (r >= 0) { x = mx - 0.05 + i * 0.07; y = my - 0.05 - 0.03 * sin(PI * (i + 0.5) / 5); tCell(c, TU.shell, r, x, y, (2 - i) * 0.1, 1.2, 1.05); } }
    if (f > 0) { fs = 0.06 + 0.01 * l; x = mx + 0.33; g.globalAlpha = f; Pg([x, my + 0.04 + fs * 0.5, x + fs * 1.6, my + 0.04, x, my + 0.04 - fs * 0.5, x + fs * 0.5, my + 0.04], '#ffe9a8'); g.globalAlpha = 1; }
  }
  function tuneExtra(G, c) {
    var l = tLv('extra'), x = G.rack[0] - 0.2, y = G.rack[1], i, r, k; T(x, y - 0.02, x - 0.03, y + 0.74, 0.02, '#4a2c24'); Ln([x - 0.005, y, x - 0.034, y + 0.72], 0.006, '#d8a872');
    for (i = 0; i < 5; i++) { r = tRow(l, i); if (r < 0) continue; k = 0.86 - i * 0.07; tCell(c, TU.flag, r, x - 0.028 + i * 0.004, y + 0.67 - i * 0.105, 0.1 + 0.1 * sin(bT * 5.2 - i * 0.8), k, k * (0.9 + 0.12 * sin(bT * 7.4 - i))); }
    tCell(c, TU.knob, tRow(l, 0), x - 0.03, y + 0.75, 0, 0.6, 0.6);
  }
  // behind the bike: the wing at the saddle (14+: gold, 18+: violet), silk ribbons (17+); in front: the sun badge under the saddle (16+)
  function tMax() { var i, m = 0; for (i = 0; i < UPG_SLOTS.length; i++) m = max(m, tLv(UPG_SLOTS[i])); return m; }
  function tuneBack(G) {
    var m = bU ? tMax() : 0, c, x, y, f, k; if (m < 14 || !tHas('glory')) return; c = tuArt('glory'); x = G.rack[0] + 0.14; y = G.rack[1] + 0.1; f = 0.07 * sin(bT * 2.6) + clamp(-bSpd * 0.004, -0.12, 0.12);
    if (m >= 17) { tCell(c, TG.ribbon, 0, x - 0.26, y - 0.08, 0.22 + 0.12 * sin(bT * 4.4), 1.15, 0.9 + 0.2 * sin(bT * 6)); if (m >= 19) tCell(c, TG.ribbon, 0, x - 0.26, y - 0.1, 0.42 + 0.13 * sin(bT * 4.1 + 1), 1, 0.9 + 0.2 * sin(bT * 5.6 + 2)); }
    k = m >= 18 ? 1.12 + (m - 18) * 0.09 : 1.08 + (m - 14) * 0.06; tCell(c, m >= 18 ? TG.wingB : TG.wingA, 0, x, y, f, k, k);
  }
  function tuneSun(G) { var m = tMax(); if (m >= 16 && tHas('glory')) tCell(tuArt('glory'), TG.sun, 0, G.ht[0] + 0.02, G.ht[1] - 0.06, 0, 0.62 + (m - 16) * 0.07, 0.62 + (m - 16) * 0.07); }
  // the pictures the bike of this save needs (RB.render.preload)
  function tunePics() {
    var s = statsFor(RB.save && RB.save.loadout), u = s && s.upgrades, m = 0, k; for (k in u || {}) m = max(m, +u[k] || 0);
    return (m > 0 && tHas('up') ? ['tune/up'] : []).concat(m >= 14 && tHas('glory') ? ['tune/glory'] : [], partPics(s && s.visual && s.visual.parts));
  }
  function upgFrame(G, u) {
    if (upArt()) return tuneFrame(G, tuArt('up'));
    var bb = G.bb, st = G.st, ht = G.ht, hb = G.hb, th = G.th, c = tc('frame', G.col), d = shade(c, -0.3), i, n, t2, x, y;
    var lu = u > 5 ? 5 : u;
    // welded gussets at the joints + a doubler bar under the top tube
    Pg([st[0], st[1] - 0.02, st[0] + 0.06 + lu * 0.015, st[1] - 0.03, st[0] + 0.01, st[1] - 0.1 - lu * 0.012], d);
    Pg([hb[0], hb[1], hb[0] - 0.06 - lu * 0.014, hb[1] - 0.02, ht[0] - 0.02, ht[1] - 0.06 - lu * 0.01], d);
    if (u >= 3) T(lerp(st[0], ht[0], 0.15), lerp(st[1], ht[1], 0.15) - 0.07, lerp(st[0], ht[0], 0.85), lerp(st[1], ht[1], 0.85) - 0.07, 0.024, d);
    n = 2 + lu;
    for (i = 0; i < n; i++) {
      t2 = (i + 0.5) / n;
      Ci(lerp(st[0], ht[0], t2), lerp(st[1], ht[1], t2) - 0.03, 0.011, '#d8c9a8');
      Ci(lerp(bb[0], hb[0], t2), lerp(bb[1], hb[1], t2), 0.011, '#d8c9a8');
    }
    if (u >= 6 && u <= 7) {
      // rusty plates bolted on, skull paint
      x = lerp(bb[0], hb[0], 0.45); y = lerp(bb[1], hb[1], 0.45) + 0.12;
      Pg([x - 0.17, y + 0.11, x + 0.16, y + 0.09, x + 0.14, y - 0.12, x - 0.15, y - 0.1], '#7a4322');
      Ln([x - 0.17, y + 0.11, x + 0.16, y + 0.09], 0.014, '#b77a4a');
      Ci(x, y + 0.01, 0.055, '#efe6cf'); Bf(x - 0.035, y - 0.05, 0.07, 0.03, '#efe6cf');
      Bf(x - 0.032, y, 0.024, 0.024, '#1b1410'); Bf(x + 0.008, y, 0.024, 0.024, '#1b1410'); Bf(x - 0.004, y - 0.04, 0.008, 0.02, '#1b1410');
      if (u === 7) { Pg([bR[0] - 0.3, bR[1] + G.r + 0.12, bR[0] + 0.1, bR[1] + G.r + 0.1, bR[0] + 0.08, bR[1] + G.r + 0.04, bR[0] - 0.28, bR[1] + G.r + 0.05], '#6b3a1c'); Ci(bR[0] - 0.1, bR[1] + G.r + 0.08, 0.025, '#efe6cf'); }
    }
    if (u >= 8) {
      // chrome sleeve + running light strips
      T(st[0], st[1] - 0.02, ht[0], ht[1] - 0.05, th * 0.55, '#e3e8ef'); Ln([st[0] + 0.02, st[1] - 0.005, ht[0] - 0.02, ht[1] - 0.035], 0.008, '#ffffff');
      T(bb[0], bb[1], hb[0], hb[1], th * 0.5, '#d5dbe3');
      var ph = floor(bT * 5);
      for (i = 0; i < 4; i++) {
        t2 = 0.15 + i * 0.2; x = lerp(bb[0], hb[0], t2); y = lerp(bb[1], hb[1], t2);
        Gl(x - 0.03, y - 0.012, 0.06, 0.024, LIGHTS[(i + ph) & 3]);
      }
      if (u >= 9) { for (i = 0; i < 4; i++) { t2 = 0.15 + i * 0.22; Gl(lerp(st[0], ht[0], t2) - 0.03, lerp(st[1], ht[1], t2) + 0.01, 0.06, 0.02, LIGHTS[(i + ph + 1) & 3]); } }
      if (u >= 10) { g.fillStyle = LIGHTS[ph & 3]; for (i = 0; i < 7; i++) { t2 = (i - 3) / 3 * (G.hw + 0.1); var gl = 0.12 + 0.12 * hash(i, 3); g.globalAlpha = (0.34 + 0.12 * sin(bT * 6)) * (1 - abs(i - 3) * 0.2); g.beginPath(); g.moveTo(t2 - gl, -G.r * 0.4); g.lineTo(t2 - gl * 0.2, -G.r * 0.4 + 0.03); g.lineTo(t2 + gl, -G.r * 0.4 + 0.008); g.lineTo(t2 + gl * 0.3, -G.r * 0.4 - 0.026); g.closePath(); g.fill(); } g.globalAlpha = 1; }
    }
  }
  var pipeT = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];   // up to 5 extra pipe tips (x,y) for the emitter
  var nPipes = 0;
  function upgMotor(G, u, pose) {
    if (upArt()) return tuneMotor(G, tuArt('up'));
    var mx = bMot[0], my = bMot[1], np = min(5, 1 + ceil(u / 2)), k, x1, y1, x2, y2, hot = bThr > 0.45 || bBoost || bFury;
    nPipes = 0;
    for (k = 0; k < np; k++) {
      x1 = mx - 0.04 - k * 0.045; y1 = my + 0.04;
      x2 = mx - 0.32 - k * 0.06; y2 = my + 0.1 + k * 0.05 + (u >= 6 ? 0.06 : 0);
      T(x1, y1, x2, y2, 0.034, k & 1 ? '#aeb2b9' : '#c9ccd2'); Ci(x2, y2, 0.024, '#2b2b2e');
      pipeT[nPipes * 2] = x2; pipeT[nPipes * 2 + 1] = y2; nPipes++;
      if (hot) {
        var fl = (0.04 + 0.012 * u) * (0.75 + 0.35 * sin(bT * 37 + k * 2.3)) + (bFury ? 0.1 : 0) + (bBoost ? 0.05 : 0);
        Pg([x2 - 0.02, y2, x2 - 0.05 - fl * 0.7, y2 + fl * 1.3, x2 + 0.02, y2 + 0.01], 'rgba(255,122,26,0.85)');
        Pg([x2 - 0.01, y2, x2 - 0.03 - fl * 0.35, y2 + fl * 0.7, x2 + 0.01, y2 + 0.01], '#ffe9a8');
      }
    }
    if (u >= 6) {
      // glowing turbo snail on the motor
      var tx = mx + 0.13, ty = my + 0.13, tr = 0.07 + (u - 6) * 0.006, sp = bT * (20 + bThr * 40);
      Ci(tx, ty, tr + 0.02, '#3a3d42');
      g.globalAlpha = 0.55 + 0.35 * sin(bT * 9); Ri(tx, ty, tr, 0.02, u >= 8 ? '#ff5a1a' : CYAN); g.globalAlpha = 1;
      for (k = 0; k < 4; k++) T(tx, ty, tx + cos(sp + k * 1.571) * tr * 0.8, ty + sin(sp + k * 1.571) * tr * 0.8, 0.012, '#c9ccd2');
      Ci(tx, ty, 0.016, '#e3e5e8');
      if (u >= 9) { T(tx, ty + tr, tx - 0.02, ty + tr + 0.12, 0.03, '#aeb2b9'); Gl(tx - 0.04, ty + tr + 0.12, 0.05, 0.02, '#ff5a1a'); }
    }
  }
  function upgEnergy(G, u) {
    if (upArt()) return tuneEnergy(G, tuArt('up'));
    var K = G.rack, i, n = min(5, floor(u / 2)), x, y, gc = tc('energy', CYAN), pu = 0.5 + 0.5 * sin(bT * 4);
    Gl(K[0] - 0.02, K[1] + 0.02, 0.04, 0.02, gc);
    for (i = 0; i < n; i++) {
      x = K[0] - 0.22 - (i % 3) * 0.07; y = K[1] + 0.02 + floor(i / 3) * 0.17;
      B(x - 0.028, y, 0.056, 0.15, u >= 6 ? '#2b2f36' : '#55585e'); Bf(x - 0.012, y + 0.15, 0.024, 0.02, '#c9ccd2');
      if (u >= 6) { g.globalAlpha = 0.4 + 0.5 * pu; Bf(x - 0.016, y + 0.03, 0.032, 0.09, gc); g.globalAlpha = 1; }
    }
    if (u >= 8) { g.strokeStyle = gc; g.lineWidth = 0.01; g.globalAlpha = 0.5 + 0.4 * pu; g.beginPath(); g.moveTo(K[0] - 0.2, K[1] + 0.2); g.quadraticCurveTo(K[0], K[1] + 0.45, G.eng[0], G.eng[1] + 0.15); g.stroke(); g.globalAlpha = 1; }
  }
  function upgSusp(G, u) {
    if (upArt()) return tuneSusp(G, tuArt('up'));
    var hb = G.hb, fx = bF[0], fy = bF[1], wd = 0.045 + 0.005 * min(u, 8), sc = u >= 6 ? '#ff6a2a' : u >= 3 ? '#d8402c' : '#e2b93b', lw = 0.01 + u * 0.0008;
    Spring(lerp(hb[0], fx, 0.08) + 0.03, lerp(hb[1], fy, 0.08), lerp(hb[0], fx, 0.55) + 0.03, lerp(hb[1], fy, 0.55), wd, 4 + (u >> 1), lw, sc);
    if (u >= 2) {
      var sx1 = G.shock[0], sy1 = G.shock[1], sx2 = lerp(G.bb[0], bR[0], 0.62), sy2 = lerp(G.bb[1], bR[1], 0.62);
      if (u >= 6) { g.globalAlpha = 0.2 + 0.15 * sin(bT * 10); Ln([sx1, sy1, sx2, sy2], 0.045, '#ff7a1a'); g.globalAlpha = 1; }
      Spring(sx1 + 0.03, sy1, sx2 + 0.03, sy2, wd + 0.01, 3 + (u >> 1), lw, sc);
      if (u >= 8) Spring(sx1 - 0.05, sy1 + 0.02, sx2 - 0.06, sy2 + 0.02, wd * 0.8, 5, lw * 0.8, sc);
    }
  }
  function upgArmor(G, u) {
    if (upArt()) return tuneArmor(G, tuArt('up'));
    var r = G.r, ht = G.ht, bb = G.bb, hb = G.hb, i, n = min(u, 5), x, y, sl, sp2 = u >= 9 ? '#ffb347' : '#d5d0c2';
    for (i = 0; i < n; i++) {
      x = bR[0] - 0.28 + i * 0.1; y = bR[1] + r + 0.16 + (i & 1) * 0.02;
      Pg([x, y, x + 0.09, y + 0.01, x + 0.08, y - 0.07, x, y - 0.06], i & 1 ? '#565c66' : '#4b5058'); Ci(x + 0.04, y - 0.03, 0.01, '#c9ccd2');
    }
    if (u >= 4) {
      sl = 0.06 + (u - 4) * 0.025;
      for (i = 0; i < n; i++) { x = bR[0] - 0.24 + i * 0.1; y = bR[1] + r + 0.18; Pg([x - 0.02, y, x, y + sl, x + 0.02, y], sp2); }
      for (i = 0; i < 3; i++) { x = ht[0] + 0.06 + i * 0.03; y = ht[1] - 0.04 - i * 0.12; Pg([x, y + 0.025, x + sl, y, x, y - 0.025], sp2); }
    }
    if (u >= 7) {
      var swc = sin(bT * 4) * 0.04 + clamp(-bSpd * 0.008, -0.15, 0.15);
      g.setLineDash([0.02, 0.012]);
      for (i = 0; i < 3; i++) { x = lerp(bb[0], hb[0], 0.2 + i * 0.3); y = lerp(bb[1], hb[1], 0.2 + i * 0.3); g.strokeStyle = '#9aa0aa'; g.lineWidth = 0.016; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + swc - 0.1, y - 0.2, x + swc * 2 - 0.18, y - 0.06); g.stroke(); }
      g.setLineDash([]);
    }
  }
  function upgWeapon(G, vis, u, pose) {
    if (upArt()) return tuneWeapon(G, vis, tuArt('up'), pose);
    var k = vis.weapon, f = pose.fire || 0, ht = G.ht, mx = ht[0] + 0.1, my = ht[1] + 0.16, i, L = 0.3 + 0.03 * u, nb, y;
    if (!k || k === 'none') return;
    if (k === 'ram_spikes') {
      var ax = bF[0] + G.r + 0.1, ay = bF[1];
      for (i = 0; i < min(u, 6); i++) Pg([ax + 0.08, ay + 0.28 - i * 0.075, ax + 0.26 + u * 0.02, ay + 0.255 - i * 0.075, ax + 0.08, ay + 0.23 - i * 0.075], u >= 6 ? '#ffb347' : '#e9e4d8');
      return;
    }
    if (k === 'saw_blades' && u >= 6) { sawBlade(bF[0] + G.r + 0.12, bF[1] + 0.62, 0.12 + (u - 6) * 0.015, -bT * 14, '#e3e5e8'); return; }
    nb = u >= 9 ? 3 : u >= 6 ? 2 : u >= 3 ? 1 : 0;
    // longer barrel on the main gun
    T(mx + 0.28, my + 0.04, mx + 0.28 + 0.03 * u, my + 0.04, 0.03, '#3a3d42'); Bf(mx + 0.27 + 0.03 * u, my + 0.01, 0.025, 0.06, '#17171a');
    for (i = 0; i < nb; i++) {
      y = my + 0.11 + i * 0.045;
      T(mx - 0.05, y, mx + L, y, 0.028, i & 1 ? '#6c6f75' : '#55585e'); Bf(mx + L - 0.01, y - 0.022, 0.025, 0.044, '#17171a');
    }
    if (f > 0) {
      var fs = 0.06 + 0.018 * u, bx = mx + 0.3 + 0.03 * u;
      g.globalAlpha = f; Pg([bx, my + 0.04 + fs * 0.5, bx + fs * 1.6, my + 0.04, bx, my + 0.04 - fs * 0.5, bx + fs * 0.5, my + 0.04], '#ffe9a8');
      for (i = 0; i < nb; i++) Ci(mx + L + 0.03, my + 0.11 + i * 0.045, fs * 0.5, '#ffd98a');
      g.globalAlpha = 1;
    }
  }
  function upgExtra(G, u) {
    if (upArt()) return tuneExtra(G, tuArt('up'));
    var x = G.rack[0] - 0.05, y = G.rack[1] + 0.35, k, a;
    g.globalAlpha = 0.18 + 0.02 * u + 0.08 * sin(bT * 5); Ri(x, y, 0.07 + 0.008 * u, 0.012, u >= 6 ? '#ff3bd0' : '#ffd34d'); g.globalAlpha = 1;
    if (u >= 6) for (k = 0; k < u - 4; k++) { a = bT * 4 + k * TAU / (u - 4); Ci(x + cos(a) * 0.16, y + sin(a) * 0.09, 0.017, LIGHTS[k & 3]); }
  }
  // fury: flames licking out of the exhaust, drawn on the bike (particles do the trail)
  function furyFlame() {
    var x = bExh[0], y = bExh[1], f = 0.22 + 0.1 * sin(bT * 43) * sin(bT * 19);
    Pg([x, y + 0.06, x - f * 1.8, y + 0.02 + 0.04 * sin(bT * 31), x, y - 0.06], 'rgba(255,60,30,0.8)');
    Pg([x, y + 0.03, x - f * 1.1, y + 0.01, x, y - 0.03], '#ffe9a8');
  }
  var RC = { jacket: '#7a4a2e', jacketFar: '#5a3520', pants: '#3d3b35', pantsFar: '#2a2925', boot: '#211d19', scarf: '#d43a2a' };
  // the painted rider (art-src/bike/rider.js, 100 units = 1 m): pieces on the joints; without the pictures the drawn rider stays
  var RIDER = ['head', 'torso', 'thigh', 'shin', 'boot', 'arm', 'forearm'], bArt = {}, bArtN = 0, bScale = 60, bPic = false;
  function riderArt() {
    var I = RB.artIndex, i, e, ok = true; if (!I || !I['bike/head'] || !mod('paint', 'art')) return false;
    for (i = 0; i < 7; i++) { try { e = RB.paint.art('bike/' + RIDER[i]); } catch (x) { modErr('paint', 'art', x); return false; } if (!e || !e.ready) ok = false; }
    return ok;
  }
  // piece at a joint (metres, y up), turned by a; len: stretch along the piece; kept as a small canvas near its size on the screen
  function rPic(id, x, y, a, far, sx0, sy0) {
    var e = RB.paint.art('bike/' + id), st = clamp(Math.ceil(Math.log(bScale / 40) * 2.885), 0, 8), k = id + st + (far ? 'f' : ''), c = bArt[k], q;
    if (!e.img) return;
    if (!c) { if (bArtN > 100) { for (q in bArt) freeCv(bArt[q]); bArt = {}; bArtN = 0; } q = min(e.img.naturalWidth / e.w, 0.6 * Math.pow(1.4142, st)); c = bArt[k] = tinted(e, e.w * q, e.h * q, far ? '#8d7690' : null, '#3a1f3f', far ? 0.16 : 0); bArtN++; }
    if (!c) return;
    g.save(); g.translate(x, y); g.rotate(a); g.scale((sx0 || 1) / 100, -(sy0 || 1) / 100); g.drawImage(c, -e.px, -e.py, e.w, e.h); g.restore();
  }
  function legPart(hx, hy, fx, fy, far) {
    ik(hx, hy, fx, fy + 0.085, 0.47, 0.47, 1);
    if (bPic) {
      rPic('boot', ikT[2], ikT[3], 0, far); rPic('shin', ikT[0], ikT[1], atan2(ikT[3] - ikT[1], ikT[2] - ikT[0]), far); rPic('thigh', hx, hy, atan2(ikT[1] - hy, ikT[0] - hx), far); return;
    }
    var c = far ? RC.pantsFar : RC.pants;
    T(hx, hy, ikT[0], ikT[1], 0.135, c); T(ikT[0], ikT[1], ikT[2], ikT[3], 0.105, c);
    B(ikT[2] - 0.07, ikT[3] - 0.085, 0.2, 0.085, far ? '#151311' : RC.boot);
  }
  function armPart(sx0, sy0, hx, hy, far) {
    ik(sx0, sy0, hx, hy, 0.33, 0.33, -1);
    if (bPic) { rPic('forearm', ikT[0], ikT[1], atan2(ikT[3] - ikT[1], ikT[2] - ikT[0]), far, 0.94); rPic('arm', sx0, sy0, atan2(ikT[1] - sy0, ikT[0] - sx0), far); return; }
    var c = far ? RC.jacketFar : RC.jacket;
    T(sx0, sy0, ikT[0], ikT[1], 0.1, c); T(ikT[0], ikT[1], ikT[2], ikT[3], 0.085, c);
    if (!far) Gl(lerp(sx0, ikT[0], 0.45) - 0.03, lerp(sy0, ikT[1], 0.45) - 0.012, 0.06, 0.024, ORANGE);
    B(ikT[2] - 0.05, ikT[3] - 0.04, 0.1, 0.08, '#191817');
  }

  // ------------------------------------------------------------------ v13 world-3 parts ("Malta nel Cielo")
  var bBrake = false, bGrap = false, chute = { k: 0, t: -1 }, prop = { a: 0, t: -1 };
  // advance a per-part clock by the pose time step (preview and play both drive bT)
  function partDt(o) { var d = o.t < 0 ? 0 : bT - o.t; o.t = bT; return d > 0 && d < 0.1 ? d : 0; }
  FRAMES.jet_wing = function (G, vis) {
    var c = tc('frame', G.col), d = shade(c, -0.25), hw = G.hw, ht = G.ht, f = bBoost ? 1 : bThr, i, px, py, fl;
    Pg([0.12, 0.52, -0.3, 0.6, -hw - 0.5, 0.94, -hw - 0.42, 0.84, -0.28, 0.46], shade(c, -0.38));        // far wing
    Pg([-hw - 0.06, 0.5, -hw - 0.3, 0.9, -hw - 0.17, 0.92, -hw + 0.14, 0.56], d);                         // tail fin
    coreFrame(G, c, d, '#2b2d31', '#3a3d42');
    Pg([-hw - 0.12, 0.42, -hw + 0.04, 0.55, ht[0] - 0.06, ht[1] - 0.03, ht[0] + 0.12, ht[1] - 0.13, ht[0] - 0.12, 0.33, -hw + 0.08, 0.3], c);
    Ln([-hw - 0.06, 0.5, ht[0] - 0.06, ht[1] - 0.07], 0.012, shade(c, 0.35));
    Pg([0.22, 0.45, -0.22, 0.5, -hw - 0.72, 0.8, -hw - 0.66, 0.69, -0.18, 0.37], shade(c, 0.1));          // near swept wing
    Ln([0.18, 0.44, -hw - 0.66, 0.74], 0.022, '#e8b62c');
    for (i = 0; i < 2; i++) {
      px = -0.3 - i * 0.42; py = 0.33 + i * 0.07;
      T(px - 0.17, py, px + 0.13, py, 0.095, '#3a3d42'); Ci(px + 0.13, py, 0.045, '#55585e'); Ci(px + 0.13, py, 0.025, '#17181a');
      Bf(px - 0.21, py - 0.04, 0.05, 0.08, '#1b1b1d');
      if (f > 0.08) { fl = (0.08 + 0.3 * f) * (0.8 + 0.2 * sin(bT * 47 + i * 2)); Pg([px - 0.21, py + 0.035, px - 0.21 - fl, py, px - 0.21, py - 0.035], bBoost ? '#ffb347' : CYAN); }
    }
    lamp(G, '#2b2d31');
  };
  // ghost biplane: two fabric wings with N-struts and crossed wires, a faint green glow (no national markings)
  FRAMES.biplane_frame = function (G, vis) {
    var c = tc('frame', G.col), d = shade(c, -0.25), hw = G.hw, ht = G.ht, wl = 0.3, wu = 1.5, gl = 0.16 + 0.08 * sin(bT * 2.3), i, x;
    if (fPic('f_biplano')) { coreFrame(G, c, d, '#3a2518', '#55585e'); Gl(ht[0] + 0.42, ht[1] - 0.1, 0.03, 0.05, '#c8ffd8'); return; }
    function wing(x0, x1, y, col) { Pg([x0, y, x0 + 0.06, y + 0.055, x1 - 0.12, y + 0.07, x1, y + 0.025, x1 - 0.02, y - 0.02, x0 + 0.04, y - 0.025], col); }
    g.globalAlpha = gl; Ln([-0.62, wu + 0.02, 0.34, wu + 0.04], 0.16, '#8dffb0'); Ln([-0.5, wl + 0.02, 0.44, wl + 0.04], 0.14, '#8dffb0'); g.globalAlpha = 1;
    Pg([-hw - 0.1, 0.5, -hw - 0.3, 0.88, -hw - 0.15, 0.9, -hw + 0.12, 0.55], d);
    Ln([-hw - 0.3, 0.88, -hw - 0.15, 0.9], 0.02, '#9dffb8');
    coreFrame(G, c, d, '#3a2518', '#55585e');
    Pg([-hw - 0.12, 0.44, ht[0] - 0.08, ht[1] - 0.04, ht[0] + 0.1, ht[1] - 0.16, -hw + 0.06, 0.34], shade(c, 0.05));
    for (i = 0; i < 4; i++) Ln([-hw + 0.1 + i * 0.28, 0.36 + i * 0.03, -hw + 0.12 + i * 0.28, 0.48 + i * 0.03], 0.008, d);
    wing(-0.5, 0.44, wl, shade(c, 0.12));
    for (i = 0; i < 2; i++) { x = i ? 0.24 : -0.36; T(x, wl + 0.05, x - 0.06, wu - 0.02, 0.025, '#3a2a1e'); }
    Ln([-0.36, wl + 0.06, 0.18, wu - 0.02], 0.006, '#c9ccd2'); Ln([0.24, wl + 0.06, -0.42, wu - 0.02], 0.006, '#c9ccd2');
    wing(-0.62, 0.34, wu, shade(c, 0.16));
    Bf(-0.3, wu - 0.015, 0.12, 0.05, shade(c, -0.08)); Bf(0.0, wl - 0.01, 0.1, 0.045, shade(c, -0.08));       // fabric patches
    g.globalAlpha = 0.5 + 0.3 * sin(bT * 3.1); Ln([-0.6, wu + 0.07, 0.3, wu + 0.09], 0.012, '#b8ffcc'); g.globalAlpha = 1;
    Ci(ht[0] + 0.12, ht[1] - 0.08, 0.1, '#3a3d42'); Ri(ht[0] + 0.12, ht[1] - 0.08, 0.075, 0.02, '#6c6f75'); Gl(ht[0] + 0.19, ht[1] - 0.1, 0.03, 0.05, '#c8ffd8');
  };
  // anti-gravity hover frame: glowing rings under the wheels and armour panels floating off the frame
  FRAMES.hover_frame = function (G, vis) {
    var c = tc('frame', G.col), d = shade(c, -0.3), hw = G.hw, r = G.r, ht = G.ht, bb = G.bb, i, b, pu = 0.55 + 0.35 * sin(bT * 5);
    for (i = 0; i < 2; i++) {
      var wx = i ? bF[0] : bR[0], wy = (i ? bF[1] : bR[1]) - r - 0.07 - 0.015 * sin(bT * 4 + i);
      g.globalAlpha = 0.25 * pu; El(wx, wy, r * 1.05, 0.09, 0, CYAN); g.globalAlpha = 0.85;
      g.strokeStyle = '#bff8ff'; g.lineWidth = 0.022; g.beginPath(); g.ellipse(wx, wy, r * 0.85, 0.055, 0, 0, TAU); g.stroke(); g.globalAlpha = 1;
    }
    coreFrame(G, c, d, '#1d2a3a', '#3a3d42');
    T(bb[0], bb[1] - 0.02, bR[0], bR[1], G.th, d);
    for (i = 0; i < 3; i++) {
      b = 0.03 * sin(bT * 3 + i * 2.1);
      var px = [-hw + 0.1, -0.12, ht[0] - 0.1][i], py = [0.46, 0.06, 0.36][i] + b + 0.05;
      if (fPic('f_antigrav', px, py - 0.04, 0, 1, 1)) continue;
      Pg([px - 0.17, py, px + 0.15, py + 0.02, px + 0.12, py - 0.1, px - 0.14, py - 0.11], i === 1 ? d : c);
      Gl(px - 0.14, py - 0.105, 0.26, 0.018, CYAN);
    }
    lamp(G, d); Gl(ht[0] - 0.02, ht[1] - 0.2, 0.08, 0.02, CYAN);
  };
  function gyro(x, y, R) {
    var a = bT * 9, s1 = max(0.12, abs(cos(a))), s2 = max(0.12, abs(sin(a)));
    Ci(x, y, 0.03, '#2b2d31');
    g.lineWidth = 0.016; g.strokeStyle = '#d8b04a'; g.beginPath(); g.ellipse(x, y, R * s1, R, 0, 0, TAU); g.stroke();
    g.strokeStyle = CYAN; g.beginPath(); g.ellipse(x, y, R * 0.78, R * 0.78 * s2, 0, 0, TAU); g.stroke();
    Ri(x, y, R * 1.05, 0.012, '#6c6f75');
  }
  function skyMotor(G, m, pose) {
    var e = G.eng, ex = e[0], ey = e[1], hw = G.hw, r = G.r, thr = bThr, i, a, len, px, py, dt;
    if (m === 'propeller_motor') {
      px = -hw - 0.45; py = r + 0.2; dt = partDt(prop); prop.a += dt * (3 + thr * 34 + (bBoost ? 20 : 0));
      B(ex - 0.12, ey - 0.07, 0.24, 0.16, '#4a3428'); for (i = 0; i < 3; i++) Bf(ex - 0.1 + i * 0.07, ey + 0.09, 0.04, 0.05, '#6b4a2f');
      T(ex - 0.1, ey + 0.02, px + 0.08, py, 0.045, '#55585e'); T(G.st[0], G.st[1] - 0.04, px + 0.1, py + 0.04, 0.03, '#3a3d42');
      B(px + 0.02, py - 0.07, 0.14, 0.14, '#3a2a20'); Ci(px + 0.02, py, 0.05, '#7a3a1c');
      if (thr > 0.5 || bBoost) { g.globalAlpha = 0.22; El(px, py, 0.05, 0.5, 0, '#c9b8a4'); g.globalAlpha = 1; }
      for (i = 0; i < 2; i++) {
        a = prop.a + i * PI; len = cos(a) * 0.48;
        Pg([px - 0.03, py, px - 0.045, py + len * 0.5, px - 0.03, py + len, px + 0.03, py + len, px + 0.045, py + len * 0.5, px + 0.03, py], i ? '#7a4a24' : '#8a5a2b');
        Bf(px - 0.03, py + len * 0.86 - 0.02, 0.06, 0.04, '#a8562a');
      }
      Ci(px, py, 0.035, '#2b2d31');
      bExh[0] = ex - 0.12; bExh[1] = ey + 0.05; bMot[0] = ex; bMot[1] = ey;
      return;
    }
    // arca_core: the Cuore dell'Arca, a red-orange reactor orb inside a riveted rust cage
    var hx = ex, hy = ey + 0.07, R = 0.13, pu = 0.6 + 0.4 * sin(bT * (5 + thr * 9));
    Ln([hx - 0.1, hy - 0.04, -hw - 0.08, hy + 0.02], 0.05, '#5a3420'); Ln([hx + 0.06, hy + 0.1, G.st[0] + 0.1, G.st[1] - 0.04], 0.035, '#6b3a22');
    g.globalAlpha = 0.2 + 0.25 * pu; Ci(hx, hy, R * 1.7, '#ff5a1a'); g.globalAlpha = 1;
    Ci(hx, hy, R, '#c2381a'); Ci(hx, hy, R * (0.62 + 0.1 * pu), '#ff7a1a'); Ci(hx - 0.02, hy + 0.02, R * 0.3, '#ffe2a0');
    for (i = 0; i < 4; i++) { a = i * PI / 4 + 0.3; Ln([hx + cos(a) * R * 1.15, hy + sin(a) * R * 1.15, hx - cos(a) * R * 1.15, hy - sin(a) * R * 1.15], 0.02, '#5a3a26'); }
    Ri(hx, hy, R * 1.15, 0.03, '#7a4a2a');
    for (i = 0; i < 6; i++) { a = i * TAU / 6; Ci(hx + cos(a) * R * 1.15, hy + sin(a) * R * 1.15, 0.013, '#d8c9a8'); }
    Bf(-hw - 0.14, hy - 0.02, 0.07, 0.08, '#2b2420');
    bExh[0] = -hw - 0.12; bExh[1] = hy + 0.02; bMot[0] = hx; bMot[1] = hy;
  }
  function airBrake(G) {
    var gx = G.grip[0], gy = G.grip[1], hw = G.hw, r = G.r, px = -hw - 0.3, py = r + 0.06, k, cx, cy, s, fl, dt = partDt(chute);
    chute.k += ((bBrake ? 1 : 0) - chute.k) * min(1, dt * (bBrake ? 9 : 3));
    if (dt === 0 && !bBrake) chute.k = 0;
    T(gx - 0.055, gy - 0.075, gx + 0.05, gy - 0.02, 0.016, '#b9b9b9');
    Ln([gx + 0.02, gy - 0.04, G.ht[0], G.ht[1] - 0.05, G.st[0], G.st[1], px + 0.1, py], 0.01, '#141414');
    T(G.st[0] - 0.02, G.st[1] - 0.05, px + 0.08, py + 0.02, 0.025, '#3a3d42'); T(bR[0], bR[1], px + 0.06, py - 0.04, 0.02, '#3a3d42');
    k = chute.k;
    if (k > 0.04) {
      cx = px - 0.25 - 0.75 * k; cy = py + 0.1 + 0.12 * k + 0.03 * sin(bT * 17); s = 0.34 * k; fl = 1 + 0.06 * sin(bT * 23);
      Ln([px, py + 0.04, cx, cy + s], 0.008, '#e9dfc4'); Ln([px, py, cx, cy], 0.008, '#e9dfc4'); Ln([px, py - 0.04, cx, cy - s], 0.008, '#e9dfc4');
      g.fillStyle = '#d8402c'; g.beginPath(); g.ellipse(cx, cy, 0.16 * k * fl, s, 0, PI / 2, PI * 1.5); g.closePath(); g.fill();
      g.fillStyle = '#f4f1e8'; g.beginPath(); g.ellipse(cx, cy, 0.16 * k * fl, s * 0.34, 0, PI / 2, PI * 1.5); g.closePath(); g.fill();
    }
    B(px - 0.1, py - 0.08, 0.2, 0.16, k > 0.04 ? '#4a3a2a' : '#5a4630'); Bf(px - 0.1, py + 0.05, 0.2, 0.025, '#d8402c');
    if (k <= 0.04) { Bf(px - 0.06, py - 0.04, 0.12, 0.07, '#3a2a1e'); Ci(px + 0.06, py, 0.016, '#c9ccd2'); }
  }
  function stormJar(G) {
    var K = G.rack, x = K[0], y = K[1], i, fk = floor(bT * 12), on = hash(fk, 5) < 0.45, xx, yy;
    B(x - 0.15, y, 0.3, 0.04, '#8a6320'); B(x - 0.13, y + 0.31, 0.26, 0.045, '#8a6320');
    g.globalAlpha = 0.55; Pg([x - 0.13, y + 0.04, x - 0.15, y + 0.12, x - 0.13, y + 0.31, x + 0.13, y + 0.31, x + 0.15, y + 0.12, x + 0.13, y + 0.04], '#30384a'); g.globalAlpha = 1;
    Ci(x - 0.05, y + 0.24, 0.06, '#4a5468'); Ci(x + 0.04, y + 0.25, 0.07, '#3c4558'); Ci(x, y + 0.2, 0.05, '#55607a');
    if (on) {
      xx = x - 0.03; yy = y + 0.19; var pts = [xx, yy];
      for (i = 0; i < 3; i++) { xx += (hash(fk, i + 9) - 0.5) * 0.1; yy -= 0.045; pts.push(xx, yy); }
      Ln(pts, 0.014, '#eaf4ff'); g.globalAlpha = 0.35; Ci(x, y + 0.14, 0.12, '#9fc4ff'); g.globalAlpha = 1;
    }
    g.globalAlpha = 0.35; Ln([x - 0.1, y + 0.08, x - 0.1, y + 0.27], 0.018, '#ffffff'); g.globalAlpha = 1;
    Ln([x + 0.13, y + 0.33, x + 0.2, y + 0.38, G.eng[0], G.eng[1] + 0.1], 0.012, '#b87333');
  }
  function zap(x0, y0, x1, y1, seed) {
    var i, n = 4, pts = [x0, y0], dx = x1 - x0, dy = y1 - y0, l = sqrt(dx * dx + dy * dy) || 1;
    for (i = 1; i < n; i++) pts.push(x0 + dx * i / n - dy / l * (hash(seed, i) - 0.5) * 0.12, y0 + dy * i / n + dx / l * (hash(seed, i) - 0.5) * 0.12);
    pts.push(x1, y1);
    Ln(pts, 0.03, 'rgba(160,200,255,0.45)'); Ln(pts, 0.012, '#f4f8ff');
  }
  function lightningArmor(G, miss) {
    var bb = G.bb, hb = G.hb, ht = G.ht, r = G.r, cu = '#b87333', cd = '#7a4a22', mx = (bb[0] + hb[0]) / 2, my = 0.26, fk = floor(bT * 10), rx, ry;
    if (miss < 2) {
      rx = bR[0] - 0.05; ry = bR[1] + r + 0.06;
      Pg([rx - 0.3, ry + 0.08, rx - 0.26, ry - 0.03, rx + 0.18, ry - 0.03, rx + 0.22, ry + 0.1], cu); Ln([rx - 0.28, ry + 0.02, rx + 0.2, ry + 0.02], 0.01, cd);
      T(rx - 0.2, ry + 0.06, rx - 0.26, ry + 0.5, 0.018, '#55585e'); T(rx + 0.05, ry + 0.06, rx + 0.02, ry + 0.42, 0.018, '#55585e');
      Pg([rx - 0.29, ry + 0.5, rx - 0.26, ry + 0.58, rx - 0.23, ry + 0.5], cu); Pg([rx - 0.01, ry + 0.42, rx + 0.02, ry + 0.5, rx + 0.05, ry + 0.42], cu);
      if (hash(fk, 3) < 0.35) zap(rx - 0.26, ry + 0.56, rx + 0.02, ry + 0.48, fk);
    }
    Pg([mx - 0.2, my + 0.14, mx + 0.21, my + 0.15, mx + 0.19, my - 0.06, mx - 0.02, my - 0.22, mx - 0.21, my - 0.05], cu);
    Ln([mx - 0.2, my + 0.14, mx + 0.21, my + 0.15, mx + 0.19, my - 0.06, mx - 0.02, my - 0.22, mx - 0.21, my - 0.05, mx - 0.2, my + 0.14], 0.016, cd);
    Pg([mx + 0.02, my + 0.1, mx - 0.07, my - 0.01, mx, my - 0.01, mx - 0.05, my - 0.15, mx + 0.07, my + 0.02, mx + 0.0, my + 0.02], '#ffe24a');
    for (var i = 0; i < 4; i++) Ci(mx - 0.16 + i * 0.11, my + 0.1, 0.012, '#e8c89a');
    if (miss < 1) {
      Pg([ht[0] + 0.02, ht[1] - 0.2, ht[0] + 0.2, ht[1] - 0.1, ht[0] + 0.18, ht[1] + 0.06, ht[0] + 0.02, ht[1] + 0.02], cu);
      T(ht[0] + 0.12, ht[1] + 0.04, ht[0] + 0.16, ht[1] + 0.32, 0.016, '#55585e'); Pg([ht[0] + 0.13, ht[1] + 0.32, ht[0] + 0.16, ht[1] + 0.4, ht[0] + 0.19, ht[1] + 0.32], cu);
      if (hash(fk, 7) < 0.3) zap(ht[0] + 0.16, ht[1] + 0.38, mx + 0.05, my + 0.16, fk + 3);
    }
  }
  function skyExtra(G, k, pose) {
    var gx = G.grip[0], gy = G.grip[1], hw = G.hw, st = G.st, ht = G.ht, rider = pose.rider !== false, i;
    if (k === 'glider') {
      var wy = rider ? 1.76 : 1.28, fl = pose.airborne ? 0.05 * sin(bT * 11) : 0, x0 = gx + 0.18, x1 = -hw - 0.55;
      T(st[0], st[1], -0.3, wy - 0.02, 0.025, '#3a3d42'); T(ht[0], ht[1] + 0.05, x0 - 0.2, wy, 0.025, '#3a3d42'); T(st[0] + 0.05, st[1] + 0.02, x0 - 0.2, wy, 0.018, '#55585e');
      Pg([x0, wy + 0.02, x0 - 0.3, wy + 0.13 + fl, (x0 + x1) / 2, wy + 0.16 + fl, x1 + 0.1, wy + 0.08 + fl * 2, x1, wy + 0.02 + fl * 2, (x0 + x1) / 2, wy + 0.03 + fl, x0 - 0.3, wy - 0.01], '#c9b07a');
      Bf(-0.4, wy + 0.06 + fl, 0.22, 0.07, '#8a5a2b'); Bf(x1 + 0.3, wy + 0.04 + fl * 1.5, 0.16, 0.06, '#5d7d3a'); Bf(0.05, wy + 0.06 + fl, 0.12, 0.06, '#b5452c');
      Ln([x0, wy + 0.02, x0 - 0.3, wy + 0.13 + fl, (x0 + x1) / 2, wy + 0.16 + fl, x1 + 0.1, wy + 0.08 + fl * 2], 0.02, '#5a4630');
      for (i = 0; i < 3; i++) Ln([x0 - 0.35 - i * 0.4, wy + 0.13 + fl, x0 - 0.35 - i * 0.4, wy + 0.03 + fl], 0.01, '#5a4630');
      return;
    }
    // grapple_hook: launcher tube on the bars + a coiled chain on the rack; the hook leaves when it is fired
    var K = G.rack, lx = ht[0] + 0.05, ly = ht[1] + 0.12;
    T(ht[0] + 0.02, ht[1] + 0.03, lx, ly, 0.03, '#2b2d31');
    g.save(); g.translate(lx, ly); g.rotate(0.5);
    B(-0.12, -0.04, 0.3, 0.08, '#3a3d42'); Bf(0.16, -0.05, 0.04, 0.1, '#55585e');
    if (!bGrap) { Ln([0.2, 0, 0.3, 0], 0.03, '#9aa0a6'); Ln([0.24, 0.0, 0.32, 0.07, 0.28, 0.1], 0.022, '#c9ccd2'); Ln([0.24, 0.0, 0.32, -0.07, 0.28, -0.1], 0.022, '#c9ccd2'); }
    g.restore();
    var cx0 = lerp(G.bb[0], G.st[0], 0.45) + 0.08, cy0 = lerp(G.bb[1], G.st[1], 0.45);
    for (i = 0; i < 4; i++) Ri(cx0, cy0, 0.1 - i * 0.018, 0.02, i % 2 ? '#55585e' : '#7a7d84');
    Ln([cx0 + 0.09, cy0 + 0.04, G.hb[0], G.hb[1] + 0.05, lx - 0.08, ly - 0.03], 0.016, '#55585e');
  }
  function skyWeapon(G, k, pose) {
    var ht = G.ht, f = pose.fire || 0, mx = ht[0] + 0.1, my = ht[1] + 0.16, i, fk = floor(bT * 14);
    T(ht[0] + 0.02, ht[1] + 0.05, mx, my, 0.03, '#2b2d31');
    if (k === 'sky_harpoon') {
      T(mx - 0.22, my, mx + 0.3, my + 0.05, 0.075, '#55585e'); Bf(mx - 0.26, my - 0.07, 0.08, 0.14, '#3a2a20');
      Ri(mx - 0.05, my + 0.02, 0.06, 0.02, '#8a5a2b');
      if (f < 0.4) { T(mx + 0.3, my + 0.05, mx + 0.52, my + 0.07, 0.022, '#c9ccd2'); Pg([mx + 0.5, my + 0.13, mx + 0.66, my + 0.08, mx + 0.5, my + 0.01], '#e9eef4'); Ln([mx + 0.52, my + 0.12, mx + 0.47, my + 0.17], 0.016, '#e9eef4'); Ln([mx + 0.52, my + 0.02, mx + 0.47, my - 0.03], 0.016, '#e9eef4'); }
      else Ln([mx + 0.3, my + 0.05, mx + 0.6, my + 0.12, mx + 0.9, my + 0.08], 0.014, '#b9bcc2');
      Gl(mx - 0.18, my + 0.04, 0.3, 0.012, CYAN);
    } else if (k === 'thunder_cannon') {
      T(mx - 0.18, my, mx + 0.26, my + 0.04, 0.1, '#4a3a2e');
      for (i = 0; i < 4; i++) Ri(mx - 0.08 + i * 0.09, my + 0.01 + i * 0.008, 0.06, 0.022, '#b87333');
      Ci(mx + 0.3, my + 0.045, 0.05, '#2b2d31'); Ci(mx + 0.3, my + 0.045, 0.03, f > 0.1 ? '#eaf4ff' : '#5a8acc');
      if (f > 0.1 || hash(fk, 11) < 0.25) zap(mx - 0.05, my + 0.08, mx + 0.32, my + 0.07 + (hash(fk, 2) - 0.5) * 0.08, fk);
      if (f > 0.1) { g.globalAlpha = f * 0.6; Ci(mx + 0.33, my + 0.05, 0.12, '#9fc4ff'); g.globalAlpha = 1; }
    } else {
      // rust_missiles: twin rack of rusty rockets with red noses; the top one is missing for a moment after a shot
      B(mx - 0.22, my - 0.06, 0.38, 0.14, '#4a3428'); Bf(mx - 0.22, my + 0.06, 0.38, 0.02, '#6b4a2f');
      for (i = 0; i < 2; i++) {
        if (i === 1 && f > 0.3) continue;
        var yy = my - 0.02 + i * 0.09;
        T(mx - 0.2, yy, mx + 0.22, yy, 0.06, '#8a4a22'); Pg([mx + 0.22, yy + 0.03, mx + 0.32, yy, mx + 0.22, yy - 0.03], '#c62828');
        Pg([mx - 0.2, yy + 0.03, mx - 0.27, yy + 0.07, mx - 0.25, yy], '#5a3a26'); Bf(mx - 0.05, yy - 0.01, 0.06, 0.02, '#e8b62c');
      }
      if (f > 0.3) { g.globalAlpha = f * 0.5; Ci(mx - 0.32, my + 0.07, 0.1, '#ffb347'); g.globalAlpha = 1; }
    }
  }
  // ---- LEGGENDA (upgrade levels 11..15): gold on every legendary slot, then aura, arcs, wings of sparks
  function ULX(slot) { var v = bU ? +bU[slot] : 0; return v > 0 ? (v > 15 ? 15 : floor(v)) : 0; }
  var LEG_GOLD = '#ffcf4a', LEG_DEEP = '#c98a1e';
  function legSlot(G, s) {
    var hw = G.hw, r = G.r, ht = G.ht, K = G.rack;
    if (s === 'frame') { Ln([G.st[0], G.st[1] + 0.02, ht[0], ht[1] - 0.02], 0.02, LEG_GOLD); Ln([G.bb[0], G.bb[1] + 0.02, G.hb[0], G.hb[1] + 0.03], 0.014, LEG_DEEP); }
    else if (s === 'motor') { Ri(bMot[0], bMot[1], 0.1, 0.02, LEG_GOLD); }
    else if (s === 'energy') { Bf(K[0] - 0.16, K[1] + 0.08, 0.32, 0.025, LEG_GOLD); }
    else if (s === 'tires') { Ri(bR[0], bR[1], r - 0.07, 0.014, LEG_GOLD); Ri(bF[0], bF[1], r - 0.07, 0.014, LEG_GOLD); }
    else if (s === 'brakes') { Ci(bR[0], bR[1], 0.05, LEG_DEEP); Ci(bF[0], bF[1], 0.05, LEG_DEEP); Ci(bF[0], bF[1], 0.025, LEG_GOLD); }
    else if (s === 'suspension') { Ln([G.hb[0], G.hb[1], lerp(G.hb[0], bF[0], 0.6), lerp(G.hb[1], bF[1], 0.6)], 0.022, LEG_GOLD); }
    else if (s === 'armor') { Ln([ht[0] + 0.02, ht[1] - 0.2, ht[0] + 0.2, ht[1] - 0.1], 0.02, LEG_GOLD); Ln([bR[0] - 0.3, bR[1] + r + 0.12, bR[0] + 0.2, bR[1] + r + 0.14], 0.02, LEG_GOLD); }
    else if (s === 'weapon') { Ri(ht[0] + 0.1, ht[1] + 0.16, 0.05, 0.016, LEG_GOLD); }
    else if (s === 'extra') { Ci(-hw - 0.05, r + 0.3, 0.03, LEG_GOLD); }
  }
  function leggenda(G, pose) {
    var i, s, lv, mx = 0, hw = G.hw, r = G.r, t = bT, fk, a, k, sx0, sy0;
    for (i = 0; i < UPG_SLOTS.length; i++) { s = UPG_SLOTS[i]; lv = ULX(s); if (lv >= 11) { if (!upArt()) legSlot(G, s); if (lv > mx) mx = lv; } }
    if (mx < 12) return;
    // 12: a warm golden aura (one cached glow sprite, additive)
    var go = g.globalCompositeOperation, gs = glowSprite(4);
    if (gs) {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.28 + 0.1 * sin(t * 3) + (mx >= 15 ? 0.1 : 0);
      g.drawImage(gs, -hw - r - 0.45, -r - 0.35, 2 * (hw + r + 0.45), 1.9 + r);
      g.globalAlpha = 1; g.globalCompositeOperation = go;
    }
    if (upArt()) return tuneSun(G);
    if (mx < 13) return;
    // 13: lightning arcs jumping between parts of the bike
    fk = floor(t * 12);
    for (k = 0; k < (mx >= 15 ? 2 : 1); k++) {
      if (hash(fk, 31 + k) > 0.55) continue;
      a = hash(fk, 41 + k) * TAU;
      zap(bR[0] + cos(a) * r, bR[1] + sin(a) * r, G.ht[0] + (hash(fk, 51 + k) - 0.5) * 0.2, G.ht[1] + hash(fk, 61 + k) * 0.2, fk + k * 7);
    }
    if (mx < 14) return;
    // 14: wings of sparks fanning from behind the saddle, flapping
    sx0 = G.st[0] - 0.05; sy0 = G.st[1] + 0.1; var fl = 0.25 * sin(t * 6);
    g.strokeStyle = LEG_GOLD; g.lineWidth = 0.022; g.globalAlpha = 0.75; g.beginPath();
    for (k = 0; k < 7; k++) {
      a = 2.0 + k * 0.16 + fl * (1 - k / 7); var L0 = 0.25 + k * 0.08;
      g.moveTo(sx0 + cos(a) * 0.12, sy0 + sin(a) * 0.12); g.lineTo(sx0 + cos(a) * L0, sy0 + sin(a) * L0);
    }
    g.stroke();
    g.fillStyle = '#fff1c0';
    for (k = 0; k < 7; k++) { a = 2.0 + k * 0.16 + fl * (1 - k / 7); var L1 = 0.25 + k * 0.08 + 0.03 * sin(t * 20 + k); g.fillRect(sx0 + cos(a) * L1 - 0.02, sy0 + sin(a) * L1 - 0.02, 0.04, 0.04); }
    g.globalAlpha = 1;
  }

  // world-4 part kinds (drawn by js/render-w4.js; without it the old painters show their fallback look)
  var W4_KIND = { fusion_cell: 1, quantum_motor: 1, eternity_engine: 1, chain_brake: 1, knight_armor: 1, nonna_bot: 1, rewind_watch: 1, siege_ballista: 1, prism_laser: 1, clock_hands: 1 };
  // ETERNO (upgrade levels 16..20): RB.renderW4.eterno(ctx, slot, level, o) per slot, then once with slot 'all' and the top level
  function eterno4(G, vis, pose) {
    if (upArt() || !mod('renderW4', 'eterno')) return;
    var i, lv, mx = 0;
    for (i = 0; i <= UPG_SLOTS.length; i++) {
      lv = i < UPG_SLOTS.length ? min(20, floor(+bU[UPG_SLOTS[i]] || 0)) : mx;
      if (lv > mx) mx = lv;
      if (lv < 16) continue;
      P4.slot = UPG_SLOTS[i] || 'all'; P4.G = G; P4.vis = vis; P4.pose = pose; P4.rear = bR; P4.front = bF; P4.mot = bMot; P4.exh = bExh; P4.r = G.r; P4.t = bT; P4.thr = bThr; P4.spd = bSpd; P4.level = lv;
      g.save(); call4('eterno', g, P4.slot, lv, P4); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
  }

  function bikeBody(vis, pose) {
    var r = pose.r || 0.35, wb = pose.wb || FRAME_WB[vis.frame] || 1.08, hw = wb / 2, G = geo(vis.frame, hw, r);
    bR[0] = pose.rear ? pose.rear[0] : -hw; bR[1] = pose.rear ? pose.rear[1] : 0;
    bF[0] = pose.front ? pose.front[0] : hw; bF[1] = pose.front ? pose.front[1] : 0;
    var wa0 = pose.wa ? pose.wa[0] : 0, wa1 = pose.wa ? pose.wa[1] : 0;
    bT = pose.t || 0; bThr = pose.throttle || 0; bAng = pose.angle || 0; bSpd = pose.speed || 0;
    bU = (pose.upgrades && typeof pose.upgrades === 'object') ? pose.upgrades : null;
    bCols = (pose.colors && typeof pose.colors === 'object') ? pose.colors : null;
    bParts = vis.parts || null; bFury = !!pose.fury; bBoost = !!pose.boosting; bWind = isFinite(pose.wind) ? +pose.wind : 0;
    bVx = isFinite(pose.vx) ? +pose.vx : bSpd * cos(bAng); bWa0 = isFinite(wa0) ? wa0 : 0;
    bBrake = !!pose.braking; bGrap = !!pose.grapple;
    var tUp = bU && upArt(), uT = tUp ? 0 : UL('tires'), uB = tUp ? 0 : UL('brakes');
    var rider = pose.rider !== false, crashed = !!pose.crashed;
    var ca = wa0 * 0.45, nfx, nfy, ffx, ffy;
    if (G.pedals) { nfx = G.bb[0] + cos(ca) * 0.165; nfy = G.bb[1] + sin(ca) * 0.165; ffx = G.bb[0] - cos(ca) * 0.165; ffy = G.bb[1] - sin(ca) * 0.165; }
    else { nfx = G.peg[0]; nfy = G.peg[1]; ffx = nfx + 0.04; ffy = nfy + 0.02; }
    // rider skeleton
    var hipx = G.seat[0] + (pose.hipOff ? pose.hipOff[0] : 0), hipy = G.seat[1] + 0.08 + (pose.hipOff ? pose.hipOff[1] : 0), tvx, tvy;
    if (pose.torso) { tvx = pose.torso[0]; tvy = pose.torso[1]; }
    else { var la = 0.4 - (pose.lean || 0) * 0.4; tvx = sin(la) * 0.66; tvy = cos(la) * 0.66; }
    var tl = sqrt(tvx * tvx + tvy * tvy);
    if (!(tl > 0.15)) { tvx = 0.26; tvy = 0.6; tl = 0.654; }
    var want = clamp(tl, 0.56, 0.78), ux = tvx / tl, uy = tvy / tl;
    var headx = hipx + ux * want, heady = hipy + uy * want, shx = hipx + ux * (want - 0.2), shy = hipy + uy * (want - 0.2);
    var hgx = crashed ? shx + 0.28 : G.grip[0] - 0.01, hgy = crashed ? shy - 0.42 : G.grip[1] + 0.01;

    bPic = rider && riderArt();
    if (vis.extra === 'wings') wingPart(G, pose, true);
    if (tUp) tuneBack(G);
    if (rider) legPart(hipx + 0.03, hipy + 0.01, ffx, ffy, true);
    if (G.pedals) { T(G.bb[0], G.bb[1], ffx, ffy, 0.024, '#77736b'); Bf(ffx - 0.055, ffy - 0.014, 0.11, 0.028, '#2a2a2a'); }
    var wr = pose.wear || null, wWh = wr ? clamp(+wr.wheels || 0, 0, 1) : 0, wFr = wr ? clamp(+wr.frame || 0, 0, 1) : 0, wMo = wr ? clamp(+wr.motor || 0, 0, 1) : 0;
    if (pose.hpf != null && pose.hpf < 0.5) wFr = max(wFr, (0.5 - pose.hpf) * 1.5);
    if (vis.tires === 'tracks') trackPart(bR[0], bR[1], bF[0], bF[1], r, wa0, wWh, vis.brakes, vis.motor === 'hub_electric');
    else {
      wheel(bR[0], bR[1], r, wa0, vis.tires, vis.brakes, vis.motor === 'hub_electric', wWh > 0.25 ? wWh : 0, uT, uB);
      wheel(bF[0], bF[1], r, wa1, vis.tires, vis.brakes, false, wWh > 0.55 ? wWh * 0.7 : 0, uT, uB);
    }
    if (tUp && (tLv('tires') || tLv('brakes'))) { var tC = tuArt('up'); tuneWheel(tC, bR, r, wa0, vis.motor === 'hub_electric', vis.tires === 'tracks'); tuneWheel(tC, bF, r, vis.tires === 'tracks' ? wa0 : wa1, false, vis.tires === 'tracks'); }
    if (FRAMES[G.kind]) FRAMES[G.kind](G, vis); else part4('frame', G.kind, G, vis, pose);
    var u = UL('frame'); if (u) upgFrame(G, u);
    if (!part4('suspension', vis.suspension === 'maglev_susp' ? vis.suspension : '', G, vis, pose)) fork(G, vis);
    u = UL('suspension'); if (u) upgSusp(G, u);
    if (G.pedals) drivetrain(G, ca);
    if (!(W4_KIND[vis.energy] && part4('energy', vis.energy, G, vis, pose))) energyPart(G, vis);
    u = UL('energy'); if (u) upgEnergy(G, u);
    if (W4_KIND[vis.motor]) { bExh[0] = -G.hw; bExh[1] = 0.1; bMot[0] = G.eng[0]; bMot[1] = G.eng[1]; }
    if (!(W4_KIND[vis.motor] && part4('motor', vis.motor, G, vis, pose))) motorPart(G, vis, pose);
    u = UL('motor'); nPipes = 0; if (u) upgMotor(G, u, pose);
    if (bFury) furyFlame();
    if (!(W4_KIND[vis.brakes] && part4('brakes', vis.brakes, G, vis, pose))) brakePart(G, vis);
    if (!(W4_KIND[vis.armor] && part4('armor', vis.armor, G, vis, pose))) armorPart(G, vis, wFr);
    u = UL('armor'); if (u) upgArmor(G, u);
    if (!(W4_KIND[vis.extra] && part4('extra', vis.extra, G, vis, pose))) extraPart(G, vis, pose);
    u = UL('extra'); if (u && vis.extra !== 'none') upgExtra(G, u);
    if (!(W4_KIND[vis.weapon] && part4('weapon', vis.weapon, G, vis, pose))) weaponPart(G, vis, pose);
    u = UL('weapon'); if (u) upgWeapon(G, vis, u, pose);
    if (bU) { leggenda(G, pose); eterno4(G, vis, pose); }
    if (wFr > 0.15 || wMo > 0.25) damagePart(G, wFr, wMo);
    if (G.pedals) { T(G.bb[0], G.bb[1], nfx, nfy, 0.026, '#a8a39a'); Bf(nfx - 0.055, nfy - 0.014, 0.11, 0.028, '#353535'); }
    else Bf(G.peg[0] - 0.03, G.peg[1] - 0.018, 0.11, 0.035, '#b9bcc2');
    if (!rider) { T(G.bb[0] - 0.02, G.bb[1], G.bb[0] - 0.16, -r + 0.02, 0.022, '#8d9096'); return; }

    armPart(shx + 0.03, shy + 0.02, hgx + 0.02, hgy + 0.015, true);
    legPart(hipx, hipy, nfx, nfy, false);
    // torso
    var ta = atan2(uy, ux);
    if (bPic) rPic('torso', hipx, hipy, ta - PI / 2, false, 0.96, want / 0.7);
    else { g.save(); g.translate(hipx, hipy); g.rotate(ta);
    B(want * 0.16, 0.085, want * 0.46, 0.1, '#5a4a30'); Bf(want * 0.2, 0.15, want * 0.1, 0.035, '#8d7a4a');
    B(-0.07, -0.105, want - 0.06, 0.21, RC.jacket);
    Bf(-0.07, -0.105, 0.05, 0.21, '#1d1b18'); Bf(want * 0.3, -0.105, 0.025, 0.21, '#4a2c1a');
    Gl(want * 0.5, -0.118, 0.07, 0.02, ORANGE);
    g.restore(); }
    // scarf (trails backwards in WORLD space, hangs when slow)
    // apparent wind = real wind minus the bike's own velocity (world space), mixed with gravity when it is weak
    var cA = cos(bAng), sA = sin(bAng), awx, awy;
    if (pose.vx != null) { awx = (pose.wind || 0) - pose.vx; awy = (pose.windY || 0) - (pose.vy || 0); }
    else { awx = (pose.wind || 0) - bSpd * cA; awy = -bSpd * sA; }
    var am = sqrt(awx * awx + awy * awy), sp = clamp(am / 7, 0.12, 1);
    if (am > 0.05) { awx /= am; awy /= am; } else { awx = -1; awy = 0; }
    var gwx = awx * sp, gwy = awy * sp - (1 - sp);
    var bx = gwx * cA + gwy * sA, by = -gwx * sA + gwy * cA, bl = sqrt(bx * bx + by * by) || 1; bx /= bl; by /= bl;
    var nx0 = headx - ux * 0.17 - 0.04, ny0 = heady - uy * 0.17, i, a = [nx0, ny0];
    for (i = 1; i <= 4; i++) {
      var wv = sin(bT * (8 + sp * 6) - i * 1.25) * 0.022 * i * (0.4 + sp);
      a.push(nx0 + bx * 0.12 * i - by * wv, ny0 + by * 0.12 * i + bx * wv);
    }
    Ln(a, 0.075, RC.scarf); Ln([a[0], a[1] + 0.015, a[2], a[3] + 0.015, a[4], a[5] + 0.012], 0.02, '#ff7a5a');
    // head: helmet, goggles, bandana
    if (bPic) { var ha = (ta - PI / 2) * 0.45; rPic('head', headx, heady + 0.01, ha, false, 0.94, 0.94); if (crashed) Gl(headx + 0.1, heady + 0.03, 0.08, 0.05, '#ff5340'); }
    else { g.save(); g.translate(headx, heady); g.rotate((ta - PI / 2) * 0.6);
    Bf(-0.06, -0.21, 0.12, 0.11, '#8a2f22');
    B(-0.135, -0.115, 0.27, 0.25, '#d8c9a2');
    Bf(-0.135, 0.065, 0.27, 0.04, '#b3301f'); B(-0.09, 0.135, 0.17, 0.035, '#7a3a1c');
    Bf(0.02, -0.115, 0.115, 0.075, '#8a2f22');
    Bf(-0.135, -0.035, 0.27, 0.055, '#1c1a18');
    Gl(0.03, -0.042, 0.105, 0.07, crashed ? '#ff5340' : CYAN);
    Bf(-0.135, -0.115, 0.03, 0.08, '#b9aa85');
    g.restore(); }
    armPart(shx, shy, hgx, hgy, false);
    if (pose.cat) pose.cat(g, G.rack, vis.energy, bT);      // the cat of the skill tree sits on the luggage rack (skills.js)
  }

  /* drawBike(ctx, visual, pose, scale)
     visual: stats.visual (kinds per slot; missing → starter bike)
     pose:   { x, y            canvas px of the design origin (midpoint between axles, axle height)
               angle           rad, CCW positive
               wb, r           wheelbase / wheel radius in m (defaults per frame / 0.35)
               rear, front     [x,y] actual axle positions in design space (suspension travel)
               wa              [rearAngle, frontAngle] wheel rotation
               hipOff, torso   [dx,dy] rider hip offset from the saddle, hip→head vector
               lean, t, throttle, speed, boosting, airborne, crashed, rider(false = parked, kickstand) }
     scale:  px per metre */
  function drawBike(c, visual, pose, scale) {
    if (!c) return;
    var vis = normVis(visual), pg = g;
    pose = pose || {};
    g = c; bScale = (scale || 60) * (c === ctx || !c.getTransform ? 1 : max(0.2, abs(c.getTransform().a) || 1));
    c.save();
    try {
      c.translate(pose.x || 0, pose.y || 0); c.scale(scale || 60, -(scale || 60));
      if (pose.angle) c.rotate(pose.angle);
      c.lineCap = 'round'; c.lineJoin = 'round'; c.globalAlpha = 1; bPaint = skinReady();
      bikeBody(vis, pose);
    } finally { c.restore(); g = pg; bPaint = null; }
  }

  // raider buggy (design space: metres, y up, origin on the ground between the wheels, faces +x)
  var BUG_COL = ['#7a3b1e', '#5c4630', '#3d4046'];
  function drawBuggy(c, px, py, ang, sc, t, v) {
    var pg = g, i; g = c;
    c.save();
    try {
      c.translate(px, py); c.scale(sc, -sc); c.rotate(ang); c.lineCap = 'round'; c.lineJoin = 'round';
      var wr = 0.48, bo = sin(t * 13 + v * 2.1) * 0.04, col = BUG_COL[v % 3], k = '#2b2c30';
      wheel(-1.05, wr, wr, -t * 14, 'spiked', 'none', false); wheel(1.1, wr, wr, -t * 14, 'spiked', 'none', false);
      c.translate(0, bo);
      T(-1.3, 1.0, -1.52, 1.6, 0.075, '#55585e'); T(-1.12, 1.0, -1.3, 1.5, 0.065, '#44474d');
      var f = 0.16 + 0.1 * sin(t * 37 + v);
      Pg([-1.58, 1.6, -1.52 - f * 0.6, 1.62 + f * 1.6, -1.46, 1.62], '#ff7a1a'); Pg([-1.35, 1.5, -1.3 - f * 0.5, 1.52 + f * 1.2, -1.25, 1.52], '#ffb347');
      B(-1.5, 0.45, 3.0, 0.3, col);
      B(-1.48, 0.75, 0.58, 0.3, k); for (i = 0; i < 3; i++) Bf(-1.42 + i * 0.17, 0.8, 0.07, 0.2, '#17181a');
      Pg([0.55, 0.75, 1.45, 0.75, 1.62, 0.58, 1.5, 0.45, 0.55, 0.45], shade(col, -0.15));
      Ln([0.55, 0.75, 1.45, 0.75], 0.03, shade(col, 0.3));
      Bf(1.5, 0.38, 0.08, 0.46, k);
      for (i = 0; i < 3; i++) Pg([1.58, 0.42 + i * 0.15, 2.02, 0.5 + i * 0.15, 1.58, 0.56 + i * 0.15], '#c9c2b0');
      Gl(1.52, 0.62, 0.05, 0.08, '#ffe9a8');
      Gl(-1.3, 0.56, 1.7, 0.03, '#ff6a1a');
      B(-0.32, 0.75, 0.4, 0.3, '#4a2f22'); B(-0.28, 1.02, 0.32, 0.3, '#3b2a20'); Gl(-0.04, 1.13, 0.08, 0.07, '#ff4a2a');
      Ln([-0.88, 0.75, -0.72, 1.48, 0.36, 1.48, 0.62, 0.75], 0.075, k);
      Bf(-0.7, 1.46, 1.04, 0.06, shade(col, -0.3));
      for (i = 0; i < 3; i++) Pg([-0.55 + i * 0.36, 1.52, -0.47 + i * 0.36, 1.76, -0.39 + i * 0.36, 1.52], '#c9c2b0');
      T(-0.9, 1.45, -0.96, 2.55, 0.04, '#333333');
      var w1 = sin(t * 8 + v) * 0.07, w2 = sin(t * 8 + v + 1.3) * 0.1;
      Pg([-0.96, 2.55, -1.4, 2.5 + w1, -1.85, 2.48 + w2, -1.85, 2.0 + w2, -1.4, 2.05 + w1, -0.95, 2.08], '#1b1a19');
      Pg([-0.96, 2.36, -1.4, 2.32 + w1, -1.85, 2.3 + w2, -1.85, 2.18 + w2, -1.4, 2.2 + w1, -0.95, 2.24], '#b3261e');
      Ri(-1.38, 2.27 + w1, 0.09, 0.035, '#e8b62c');
    } finally { c.restore(); g = pg; }
  }

  // ------------------------------------------------------------------ parallax scenery (layer design space:
  // units "u", y DOWN, ground line at y = LBY; strip is lDW wide and tiles seamlessly)
  var lc = null, lr = null, LBY = 300, lDW = 1000, lNight = false, lHz = '#f4a259', lHa = 0, lK = 1, lPass = 0, lFires = null;
  var BALC = ['#2f7d6b', '#a8392b', '#2b5f94', '#c99a2e', '#5d7d3a', '#7b4a8c', '#d9d2c0', '#1f6b78'];
  function tz(c) { return lHa > 0 ? mix(c, lHz, lHa) : c; }
  function lRect(x, y, w, h, c) { lc.fillStyle = tz(c); lc.fillRect(x, y, w, h); }
  function lLit(x, y, w, h, c) { lc.fillStyle = c; lc.fillRect(x, y, w, h); }
  function lPoly(a, c) {
    lc.fillStyle = tz(c); lc.beginPath(); lc.moveTo(a[0], a[1]);
    for (var i = 2; i < a.length; i += 2) lc.lineTo(a[i], a[i + 1]);
    lc.closePath(); lc.fill();
  }
  function lDisc(x, y, r, a0, a1, c) { lc.fillStyle = tz(c); lc.beginPath(); lc.arc(x, y, r, a0, a1); lc.closePath(); lc.fill(); }
  function lLine(a, lw, c) {
    lc.strokeStyle = tz(c); lc.lineWidth = lw; lc.beginPath(); lc.moveTo(a[0], a[1]);
    for (var i = 2; i < a.length; i += 2) lc.lineTo(a[i], a[i + 1]);
    lc.stroke();
  }
  function pick(arr) { return arr[(lr() * arr.length) | 0]; }
  function limes(P, i) { return [mix(P.ground, '#f6e7c1', 0.55), mix(P.mid, '#eed9a8', 0.5), mix(P.ground, '#e2c08a', 0.42), mix(P.groundTop, '#f3ead2', 0.4)][i & 3]; }

  function lRidge(base, amp, n1, n2, ph, c) {
    var x, t;
    lc.fillStyle = tz(c); lc.beginPath(); lc.moveTo(-6, LBY + 2);
    for (x = -6; x <= lDW + 6; x += 6) { t = x / lDW * TAU; lc.lineTo(x, LBY - base - amp * (0.6 * sin(t * n1 + ph) + 0.4 * sin(t * n2 + ph * 2.3))); }
    lc.lineTo(lDW + 6, LBY + 2); lc.closePath(); lc.fill();
  }
  function groundStrip(h, c) { lRect(-6, LBY - h, lDW + 12, h + 2, c); lRect(-6, LBY - h, lDW + 12, 1.2, shade(c, 0.16)); }
  function lHouse(x, w, h, wall) {
    var as = w / h, b, bd = 9, d, I, pickd = 0, q0 = lr();
    if (hasArt('house_a')) {
      for (b = 0; b < 6; b++) { I = RB.artIndex['world/' + WART.house[b]]; if (!I) continue; d = abs(Math.log(as / (I[1] / (I[2] - 26)))) + ((b * 0.37 + q0) % 1) * 0.75; if (d < bd) { bd = d; pickd = b; } }
      I = RB.artIndex['world/' + WART.house[pickd]];
      if (lPic(WART.house[pickd], x, LBY, w, h * I[2] / (I[2] - 26), false, [null, '#c98a78', '#c9b070', '#8f8aa8'][q0 * 97 % 4 | 0])) { if (lNight) { d = lHa; lHa = 0; b = lAmb; lAmb = '#ffffff'; lPic(WART.house[pickd] + '_lit', x, LBY, w, h * I[2] / (I[2] - 26)); lAmb = b; lHa = d; } return; }
    }
    var y = LBY - h, fl = max(1, round(h / 32)), fh = h / fl, cols = max(1, round(w / 20)), cw = w / cols, f, k, p;
    lRect(x, y, w, h, wall); lRect(x + w * 0.88, y, w * 0.12, h, shade(wall, -0.12));
    lRect(x - 1.5, y - 3, w + 3, 4, shade(wall, 0.14)); lRect(x, y + 1, w, 1.2, shade(wall, -0.2));
    for (f = 0; f < fl; f++) for (k = 0; k < cols; k++) {
      var wx = x + k * cw + cw * 0.27, wy = y + f * fh + fh * 0.2, ww = cw * 0.46, wh = fh * 0.52, q = lr();
      if (f === fl - 1) {
        if (k === ((cols / 2) | 0)) {
          var dc = shade(pick(BALC), -0.15);
          lRect(wx, wy + fh * 0.08, ww, fh * 0.72, dc); lDisc(wx + ww / 2, wy + fh * 0.08, ww / 2, PI, TAU, dc);
          lRect(wx + ww * 0.7, wy + fh * 0.45, 1, 1.4, '#d8b04a');
        } else if (q < 0.6) {
          if (lNight && q < 0.25) lLit(wx + ww * 0.15, wy + fh * 0.12, ww * 0.7, wh * 0.7, '#ffc66b');
          else lRect(wx + ww * 0.15, wy + fh * 0.12, ww * 0.7, wh * 0.7, '#2a211c');
        }
      } else if (q < 0.42) {
        // gallarija: enclosed painted wooden balcony
        var bc = pick(BALC), bx = wx - cw * 0.13, bw = ww + cw * 0.26, by = wy - fh * 0.06, bh = wh + fh * 0.2;
        lRect(bx, by, bw, bh, bc); lRect(bx - 1, by - 2, bw + 2, 3, shade(bc, -0.3)); lRect(bx - 1, by + bh - 2.5, bw + 2, 3, shade(bc, -0.3));
        for (p = 0; p < 3; p++) {
          if (lNight && lr() < 0.7) lLit(bx + bw * (0.08 + p * 0.31), by + bh * 0.14, bw * 0.22, bh * 0.42, '#ffd58a');
          else lRect(bx + bw * (0.08 + p * 0.31), by + bh * 0.14, bw * 0.22, bh * 0.42, shade(bc, -0.55));
        }
        lRect(bx, by + bh * 0.64, bw, 1, shade(bc, 0.25));
        lRect(bx + 1, by + bh, 2, 3, shade(wall, -0.25)); lRect(bx + bw - 3, by + bh, 2, 3, shade(wall, -0.25));
      } else {
        if (lNight && q > 0.62) lLit(wx + ww * 0.12, wy, ww * 0.76, wh, '#ffc66b'); else lRect(wx + ww * 0.12, wy, ww * 0.76, wh, '#31261f');
        var sc = pick(BALC);
        lRect(wx + ww * 0.0, wy, ww * 0.13, wh, sc); lRect(wx + ww * 0.87, wy, ww * 0.13, wh, sc);
        lRect(wx, wy + wh, ww, 1.3, shade(wall, -0.18));
      }
    }
    if (lr() < 0.5) lRect(x + w * 0.2, y - 9, 7, 6, '#8d8f92');
    if (lr() < 0.4) { lRect(x + w * 0.7, y - 16, 0.8, 13, '#3a3a3a'); lRect(x + w * 0.7 - 3, y - 15, 7, 0.8, '#3a3a3a'); }
  }
  function lDome(cx, by, r, c) {
    lRect(cx - r * 0.85, by - r * 0.45, r * 1.7, r * 0.45 + 1, shade(c, 0.1));
    lDisc(cx, by - r * 0.45, r, PI, TAU, c);
    lRect(cx - r * 0.5, by - r * 1.1, r * 0.12, r * 0.55, shade(c, 0.18));
    lRect(cx - r * 0.13, by - r * 1.68, r * 0.26, r * 0.27, shade(c, 0.12)); lDisc(cx, by - r * 1.68, r * 0.15, PI, TAU, c);
    lRect(cx - 0.5, by - r * 2.15, 1, r * 0.34, '#3a2a1a'); lRect(cx - r * 0.09, by - r * 2.05, r * 0.18, 1, '#3a2a1a');
  }
  function lBell(x, w, h, c) {
    var y = LBY - h;
    lRect(x, y, w, h, c); lRect(x + w * 0.82, y, w * 0.18, h, shade(c, -0.12));
    lRect(x - 1.5, y + h * 0.3, w + 3, 2.2, shade(c, 0.14)); lRect(x - 1.5, y - 1, w + 3, 2.2, shade(c, 0.14));
    lRect(x + w * 0.3, y + h * 0.1, w * 0.4, h * 0.15, '#2a1f18'); lDisc(x + w * 0.5, y + h * 0.1, w * 0.2, PI, TAU, '#2a1f18');
    lDisc(x + w * 0.5, y + h * 0.42, w * 0.22, 0, TAU, '#e9dfc4');
    lDisc(x + w * 0.5, y - 1, w * 0.48, PI, TAU, '#b5452c');
    lRect(x + w * 0.5 - 0.5, y - w * 0.48 - 7, 1, 7, '#3a2a1a'); lRect(x + w * 0.5 - 2, y - w * 0.48 - 5, 4, 1, '#3a2a1a');
  }
  function lChurch(x, s, wall, dc) {
    if (lPicH('church', x + 41 * s, LBY, 108 * s)) return;
    lDome(x + 40 * s, LBY - 68 * s, 24 * s, dc);
    lRect(x + 16 * s, LBY - 70 * s, 48 * s, 70 * s, wall);
    lPoly([x + 14 * s, LBY - 70 * s, x + 66 * s, LBY - 70 * s, x + 40 * s, LBY - 84 * s], shade(wall, 0.08));
    lRect(x + 16 * s, LBY - 71 * s, 48 * s, 2 * s, shade(wall, 0.18));
    lRect(x + 22 * s, LBY - 68 * s, 3 * s, 68 * s, shade(wall, 0.1)); lRect(x + 55 * s, LBY - 68 * s, 3 * s, 68 * s, shade(wall, 0.1));
    lDisc(x + 40 * s, LBY - 50 * s, 5 * s, 0, TAU, '#2a1f18');
    lRect(x + 34 * s, LBY - 24 * s, 12 * s, 24 * s, '#5a2e1c'); lDisc(x + 40 * s, LBY - 24 * s, 6 * s, PI, TAU, '#5a2e1c');
    lBell(x, 18 * s, 104 * s, shade(wall, -0.03)); lBell(x + 62 * s, 18 * s, 104 * s, shade(wall, -0.03));
  }
  function lBastion(x, w, h, c) {
    if (hasArt('bastion')) { var nb = max(1, round(w / h / 4)), ib, okb = true; for (ib = 0; ib < nb && okb; ib++) okb = lPic('bastion', x + ib * w / nb, LBY, w / nb + (ib < nb - 1 ? 3 : 0), h * 1.12); if (okb) return; }
    var b = h * 0.2, i;
    lPoly([x, LBY, x + b, LBY - h, x + w - b, LBY - h, x + w, LBY], c);
    lPoly([x + w - b, LBY - h, x + w, LBY, x + w - b * 2.2, LBY], shade(c, -0.1));
    for (i = 1; i < 5; i++) lRect(x + b * (1 - i / 5), LBY - h * (1 - i / 5), w - 2 * b * (1 - i / 5), 0.8, shade(c, -0.12));
    lRect(x + b - 1, LBY - h + h * 0.13, w - 2 * b + 2, 2, shade(c, 0.16));
    lRect(x + b - 1, LBY - h - 3, w - 2 * b + 2, 3.6, shade(c, 0.08));
    for (i = 0; i < 4; i++) lRect(x + b + (w - 2 * b) * (0.15 + i * 0.22), LBY - h - 3, 5, 2.4, '#3a2a1c');
    var gx = x + w - b;                              // gardjola (sentry box)
    lPoly([gx - 5, LBY - h + 5, gx + 5, LBY - h + 5, gx + 3, LBY - h + 12, gx - 3, LBY - h + 12], shade(c, -0.14));
    lRect(gx - 5, LBY - h - 12, 10, 17, shade(c, 0.06)); lDisc(gx, LBY - h - 12, 5.5, PI, TAU, shade(c, -0.05));
    lRect(gx - 0.6, LBY - h - 7, 1.2, 5, '#2a1f18'); lRect(gx - 0.4, LBY - h - 21, 0.8, 4, '#3a2a1a');
  }
  function lTower(x, s, c) {
    if (lPicH('tower', x + 15 * s, LBY, 72 * s)) return;
    var w = 30 * s, h = 46 * s;
    lPoly([x, LBY, x + 3 * s, LBY - h, x + w - 3 * s, LBY - h, x + w, LBY], c);
    lPoly([x + w * 0.8, LBY - h, x + w - 3 * s, LBY - h, x + w, LBY, x + w * 0.84, LBY], shade(c, -0.12));
    lRect(x + 2 * s, LBY - h - 3 * s, w - 4 * s, 3.4 * s, shade(c, 0.1));
    lRect(x + 1 * s, LBY - h - 8 * s, 7 * s, 8 * s, shade(c, 0.05)); lRect(x + w - 8 * s, LBY - h - 8 * s, 7 * s, 8 * s, shade(c, -0.04));
    lRect(x + w * 0.42, LBY - h * 0.56, 5 * s, 9 * s, '#2a1f18'); lRect(x + w * 0.2, LBY - h * 0.8, 1.6 * s, 5 * s, '#2a1f18');
    lRect(x + w * 0.5, LBY - h - 22 * s, 0.9 * s, 20 * s, '#3a3a3a');
    lRect(x + w * 0.5 + 0.9 * s, LBY - h - 22 * s, 5 * s, 6 * s, '#efe9dc'); lRect(x + w * 0.5 + 5.9 * s, LBY - h - 22 * s, 5 * s, 6 * s, '#cf142b');
  }
  function lLuzzu(x, y, s, dir) {
    if (lPicH('luzzu', x, y + 4 * s, 27 * s, dir < 0)) return;
    lc.save(); lc.translate(x, y); lc.scale(dir * s, s);
    lRect(-26, 4, 54, 1.2, '#ffffff');
    lPoly([-22, -9, -19.5, -9, -17, -3, 15, -3, 19, -11, 22, -11, 18, 4, -17, 4, -21, -2], '#e3b22e');
    lRect(-18.5, -1, 37, 1.6, '#b8312a'); lRect(-18, 0.6, 36, 1.6, '#2a62a8'); lRect(-17.5, 2.2, 35, 1.8, '#2e7d4f');
    lRect(-5, -8.5, 9, 5.5, '#efe6cc'); lRect(-3, -7, 3, 2.4, '#2a3a4a');
    lDisc(13.5, -0.3, 1.8, 0, TAU, '#f4efe2'); lDisc(13.9, -0.3, 0.85, 0, TAU, '#1a1a1a');
    lc.restore();
  }
  function lPear(x, s) {
    if (lPicH('prickly_pear', x, LBY + 1, 38 * s)) return;
    var pads = [[0, -8, 5, 8, 0], [-6, -15, 4.5, 7, 0.5], [6, -17, 4.5, 7.5, -0.4], [1, -26, 4, 6.5, 0.1], [-10, -24, 3.2, 5, 0.7], [11, -27, 3.4, 5.2, -0.6], [-11, -7, 3.6, 5, 0.9], [11, -6, 3.6, 4.8, -0.9]], i, p;
    for (i = 0; i < pads.length; i++) {
      p = pads[i];
      lc.fillStyle = tz(i % 2 ? '#547c3c' : '#63904a'); lc.beginPath(); lc.ellipse(x + p[0] * s, LBY + p[1] * s, p[2] * s, p[3] * s, p[4], 0, TAU); lc.fill();
      lc.fillStyle = tz('#86ad62'); lc.fillRect(x + (p[0] - p[2] * 0.4) * s, LBY + (p[1] - p[3] * 0.5) * s, 1.2 * s, p[3] * 0.7 * s);
    }
    lDisc(x + 1 * s, LBY - 33 * s, 1.7 * s, 0, TAU, '#d23c5c'); lDisc(x - 11 * s, LBY - 30 * s, 1.5 * s, 0, TAU, '#e8a13a');
    lDisc(x + 12 * s, LBY - 33 * s, 1.5 * s, 0, TAU, '#d23c5c'); lDisc(x - 6 * s, LBY - 23 * s, 1.4 * s, 0, TAU, '#d23c5c');
  }
  function lPalm(x, s) {
    if (lPicH('palm', x, LBY + 1, (66 + lr() * 16) * s, lr() < 0.5)) return;
    var i, a, lean = (lr() - 0.5) * 2.4, tx, ty;
    for (i = 0; i < 8; i++) lRect(x + i * lean * s - 1.6 * s, LBY - (i + 1) * 7 * s, 3.2 * s, 7.6 * s, i % 2 ? '#6b4a2c' : '#7d5934');
    tx = x + 8 * lean * s; ty = LBY - 56 * s;
    lc.lineCap = 'round';
    for (i = 0; i < 9; i++) {
      a = PI + 0.35 - i * (PI + 0.7) / 8;
      lc.strokeStyle = tz(i % 2 ? '#3f6b35' : '#55853f'); lc.lineWidth = 2.6 * s; lc.beginPath(); lc.moveTo(tx, ty);
      lc.quadraticCurveTo(tx + cos(a) * 15 * s, ty + sin(a) * 15 * s - 5 * s, tx + cos(a) * 25 * s, ty + sin(a) * 10 * s + 10 * s); lc.stroke();
    }
    lDisc(tx - 1.5 * s, ty + 2 * s, 2 * s, 0, TAU, '#5b3a1e'); lDisc(tx + 2 * s, ty + 2.5 * s, 1.8 * s, 0, TAU, '#4a2f18');
  }
  function lTree(x, s) {
    if (lPicH('carob', x, LBY + 1, 42 * s)) return;
    lRect(x - 1.5 * s, LBY - 16 * s, 3 * s, 16 * s, '#4a3320');
    lDisc(x - 7 * s, LBY - 19 * s, 9 * s, 0, TAU, '#3d5a30'); lDisc(x + 6 * s, LBY - 21 * s, 10 * s, 0, TAU, '#466a36'); lDisc(x, LBY - 28 * s, 9 * s, 0, TAU, '#527a3e');
  }
  function lTril(x, s, c) {
    lRect(x, LBY - 38 * s, 9 * s, 38 * s, c); lRect(x + 24 * s, LBY - 36 * s, 9 * s, 36 * s, shade(c, -0.07));
    lRect(x - 3 * s, LBY - 46 * s, 39 * s, 9 * s, shade(c, 0.07)); lRect(x - 3 * s, LBY - 46 * s, 39 * s, 1.5 * s, shade(c, 0.22));
    lRect(x + 6.5 * s, LBY - 38 * s, 2.5 * s, 38 * s, shade(c, -0.16)); lRect(x + 30.5 * s, LBY - 36 * s, 2.5 * s, 36 * s, shade(c, -0.2));
  }
  function lMegalith(x, s, c) {
    if (lPicH('temple', x + 38 * s, LBY, 50 * s)) return;
    var i, h;
    for (i = 0; i < 6; i++) {
      h = (22 + lr() * 18) * s;
      lRect(x + i * 12 * s, LBY - h, 10.5 * s, h, shade(c, (lr() - 0.5) * 0.12)); lRect(x + i * 12 * s, LBY - h, 10.5 * s, 1.5 * s, shade(c, 0.2));
      lRect(x + i * 12 * s + 3 * s, LBY - h * 0.6, 1 * s, 1 * s, shade(c, -0.3)); lRect(x + i * 12 * s + 6 * s, LBY - h * 0.4, 1 * s, 1 * s, shade(c, -0.3));
    }
    lTril(x + 20 * s, s * 1.05, shade(c, 0.04));
    lRect(x + 30 * s, LBY - 34 * s, 13 * s, 34 * s, '#2a1c12');
  }
  function lWreck(x, s, c) {
    if (lPicH('wreck', x + 23 * s, LBY + 1, 21 * s)) return;
    lPoly([x, LBY - 2 * s, x + 3 * s, LBY - 9 * s, x + 12 * s, LBY - 10 * s, x + 16 * s, LBY - 17 * s, x + 30 * s, LBY - 17 * s, x + 35 * s, LBY - 10 * s, x + 44 * s, LBY - 8 * s, x + 45 * s, LBY - 2 * s], c);
    lPoly([x + 17 * s, LBY - 15.5 * s, x + 22.5 * s, LBY - 15.5 * s, x + 22.5 * s, LBY - 10.5 * s, x + 14 * s, LBY - 10.5 * s], '#1d1611');
    lPoly([x + 24 * s, LBY - 15.5 * s, x + 29 * s, LBY - 15.5 * s, x + 33 * s, LBY - 10.5 * s, x + 24 * s, LBY - 10.5 * s], '#1d1611');
    lRect(x + 2 * s, LBY - 7 * s, 42 * s, 1.3 * s, '#3f7d78'); lDisc(x + 10 * s, LBY - 2 * s, 4.5 * s, 0, TAU, '#151210'); lDisc(x + 36 * s, LBY - 2 * s, 4.5 * s, PI, TAU, '#151210');
  }
  function lPile(x, w, h) {
    var i;
    lPoly([x, LBY, x + w * 0.15, LBY - h * 0.6, x + w * 0.4, LBY - h, x + w * 0.62, LBY - h * 0.8, x + w * 0.85, LBY - h * 0.45, x + w, LBY], '#5c3a22');
    for (i = 0; i < 9; i++) lRect(x + w * (0.12 + lr() * 0.7), LBY - h * (0.1 + lr() * 0.6), 4 + lr() * 9, 2 + lr() * 4, pick(['#7d3b1e', '#3f7d78', '#8d8f92', '#b5652a', '#2b2c30']));
    lLine([x + w * 0.4, LBY - h, x + w * 0.34, LBY - h - 14], 1.2, '#3a3a3a'); lLine([x + w * 0.6, LBY - h * 0.8, x + w * 0.7, LBY - h - 6], 1, '#3a3a3a');
  }
  function lWindmill(x, s, c) {
    if (lPicH('windmill', x + 9 * s, LBY, 80 * s)) return;
    var i, hx = x + 9 * s, hy = LBY - 50 * s;
    lRect(x - 8 * s, LBY - 16 * s, 34 * s, 16 * s, shade(c, -0.04));
    lPoly([x, LBY, x + 2 * s, LBY - 52 * s, x + 16 * s, LBY - 52 * s, x + 18 * s, LBY], c);
    lPoly([x + 1 * s, LBY - 52 * s, x + 9 * s, LBY - 60 * s, x + 17 * s, LBY - 52 * s], '#6b4a2c');
    lRect(x + 7 * s, LBY - 34 * s, 4 * s, 6 * s, '#2a1f18');
    lc.save(); lc.translate(hx, hy); lc.rotate(0.4);
    for (i = 0; i < 6; i++) { lc.rotate(TAU / 6); lRect(0, -0.6 * s, 26 * s, 1.2 * s, '#3a2a1a'); lRect(9 * s, -0.6 * s, 16 * s, 4.5 * s, '#d9cfb8'); }
    lc.restore();
  }
  function lPylon(x, s) {
    var t = (lr() - 0.5) * 0.3;
    lc.save(); lc.translate(x, LBY); lc.rotate(t);
    lLine([-6 * s, 0, -2 * s, -70 * s, 2 * s, -70 * s, 6 * s, 0], 1.3 * s, '#4a3a2e');
    lLine([-5 * s, -15 * s, 5 * s, -30 * s, -3.5 * s, -45 * s, 3 * s, -58 * s], 0.9 * s, '#4a3a2e');
    lLine([-14 * s, -58 * s, 14 * s, -58 * s], 1.3 * s, '#4a3a2e'); lLine([-10 * s, -68 * s, 10 * s, -68 * s], 1.3 * s, '#4a3a2e');
    lc.restore();
  }
  function lCrane(x, s) {
    if (lPicH('crane', x + 6 * s, LBY, 108 * s)) return;
    lLine([x, LBY, x + 4 * s, LBY - 80 * s], 3 * s, '#7a4322'); lLine([x + 12 * s, LBY, x + 6 * s, LBY - 80 * s], 3 * s, '#6b3a1e');
    lLine([x - 18 * s, LBY - 70 * s, x + 5 * s, LBY - 82 * s, x + 62 * s, LBY - 96 * s], 2.6 * s, '#8a4b2a');
    lLine([x + 5 * s, LBY - 82 * s, x + 5 * s, LBY - 100 * s, x + 62 * s, LBY - 96 * s], 1 * s, '#3a2a1c');
    lLine([x + 56 * s, LBY - 94 * s, x + 56 * s, LBY - 50 * s], 0.8 * s, '#2a1f18'); lRect(x + 53 * s, LBY - 50 * s, 6 * s, 5 * s, '#2a1f18');
    lRect(x - 4 * s, LBY - 60 * s, 16 * s, 12 * s, '#5c4630'); lRect(x - 1 * s, LBY - 57 * s, 6 * s, 5 * s, '#2a3a4a');
  }
  function lShip(x, y, s) {
    if (lPicH('ship', x, y, 52 * s)) return;
    lc.save(); lc.translate(x, y); lc.rotate(-0.09);
    lPoly([-60 * s, 0, -66 * s, -14 * s, 50 * s, -14 * s, 62 * s, -22 * s, 56 * s, 0], '#5a2f1c');
    lRect(-64 * s, -14 * s, 120 * s, 2.5 * s, '#7d3b1e');
    lRect(-30 * s, -30 * s, 46 * s, 16 * s, '#8a7a66'); lRect(-22 * s, -40 * s, 22 * s, 10 * s, '#75685a');
    lRect(-10 * s, -56 * s, 9 * s, 18 * s, '#3a2a22'); lRect(-10 * s, -56 * s, 9 * s, 4 * s, '#a8392b');
    for (var i = 0; i < 5; i++) lRect((-26 + i * 9) * s, -26 * s, 4 * s, 4 * s, '#1d1611');
    lc.restore();
  }
  function lLamp(x, s) {
    if (lPicH('lamp', x, LBY, 60 * s)) { if (lNight) { lc.globalCompositeOperation = 'lighter'; lc.globalAlpha = 0.6; lc.drawImage(glowSprite(0), x - 24 * s, LBY - 74 * s, 48 * s, 48 * s); lc.globalAlpha = 0.9; lc.drawImage(glowSprite(4), x - 7 * s, LBY - 57 * s, 14 * s, 14 * s); lc.globalAlpha = 1; lc.globalCompositeOperation = 'source-over'; } return; }
    lRect(x - 1 * s, LBY - 44 * s, 2 * s, 44 * s, '#2a2a2a'); lRect(x - 2.5 * s, LBY - 6 * s, 5 * s, 6 * s, '#2a2a2a');
    lRect(x - 4 * s, LBY - 53 * s, 8 * s, 9 * s, '#2a2a2a');
    if (lNight) { lc.fillStyle = 'rgba(255,205,120,0.16)'; lc.beginPath(); lc.arc(x, LBY - 48 * s, 26 * s, 0, TAU); lc.fill(); lc.beginPath(); lc.arc(x, LBY - 48 * s, 13 * s, 0, TAU); lc.fill(); }
    lLit(x - 2.8 * s, LBY - 51.5 * s, 5.6 * s, 6 * s, lNight ? '#ffe2a0' : mix('#e9dcb8', lHz, lHa));
    lPoly([x - 5 * s, LBY - 53 * s, x, LBY - 58 * s, x + 5 * s, LBY - 53 * s], '#2a2a2a');
  }
  function lCactus(x, s) {
    if (lPicH('cactus', x, LBY + 1, 46 * s)) return;
    lRect(x - 3 * s, LBY - 40 * s, 6 * s, 40 * s, '#5d8a45'); lRect(x - 12 * s, LBY - 26 * s, 9 * s, 4.5 * s, '#5d8a45'); lRect(x - 12 * s, LBY - 38 * s, 4.5 * s, 16 * s, '#547c3c');
    lRect(x + 3 * s, LBY - 20 * s, 8 * s, 4.5 * s, '#5d8a45'); lRect(x + 7 * s, LBY - 32 * s, 4.5 * s, 16 * s, '#547c3c'); lRect(x - 1 * s, LBY - 40 * s, 1.5 * s, 40 * s, '#7dab5e');
    lDisc(x, LBY - 41 * s, 2.2 * s, 0, TAU, '#e86a8a');
  }
  function lRock(x, s, c) {
    if (lPicH(lr() < 0.5 ? 'rock_a' : 'rock_b', x, LBY + 1, 24 * s)) return;
    lPoly([x - 14 * s, LBY, x - 11 * s, LBY - 12 * s, x - 3 * s, LBY - 19 * s, x + 8 * s, LBY - 16 * s, x + 14 * s, LBY - 7 * s, x + 16 * s, LBY], c);
    lPoly([x - 11 * s, LBY - 12 * s, x - 3 * s, LBY - 19 * s, x + 8 * s, LBY - 16 * s, x + 1 * s, LBY - 10 * s], shade(c, 0.16));
  }
  function stoneWall(h, c) {
    var x, k = 0, w;
    lRect(-6, LBY - h, lDW + 12, h, c);
    for (x = 0; x < lDW; x += w, k++) {
      w = 7 + lr() * 9;
      lRect(x, LBY - h - 2 - lr() * 3, w - 1, 4 + lr() * 2, shade(c, 0.1 + lr() * 0.12));
      lRect(x, LBY - h + 3, 0.8, h * 0.4, shade(c, -0.22)); lRect(x + w * 0.5, LBY - h * 0.55, 0.8, h * 0.55, shade(c, -0.22));
    }
    lRect(-6, LBY - h * 0.55, lDW + 12, 0.8, shade(c, -0.22));
  }
  function cliffRun(c, hMin, hMax, gapMax, strataCol) {
    var x = -4, w, h, j;
    while (x < lDW) {
      w = 70 + lr() * 150; h = hMin + lr() * (hMax - hMin);
      lPoly([x, LBY, x + 5, LBY - h * 0.5, x + 2, LBY - h, x + w * 0.5, LBY - h - lr() * 5, x + w - 7, LBY - h + lr() * 7, x + w - 2, LBY - h * 0.42, x + w, LBY], c);
      lPoly([x + w - 20, LBY - h + 6, x + w - 7, LBY - h + 6, x + w - 2, LBY - h * 0.42, x + w, LBY, x + w - 26, LBY], shade(c, -0.12));
      for (j = 1; j < 7; j++) lRect(x + 4, LBY - h + j * h / 7, w - 8, 1.3, strataCol || shade(c, -0.14));
      lRect(x + 2, LBY - h - 0.5, w - 9, 2.6, shade(c, 0.18));
      if (lr() < 0.45) lDisc(x + w * (0.25 + lr() * 0.4), LBY, 7 + lr() * 6, PI, TAU, shade(c, -0.4));
      x += w + (gapMax ? lr() * gapMax : -6);
    }
  }
  function skyline(P) {
    var x = -2, w, h, q;
    while (x < lDW) {
      w = 18 + lr() * 30; h = 22 + lr() * 46; q = lr();
      if (q < 0.16) lDome(x + w / 2, LBY - h, 9 + lr() * 8, shade(P.far, -0.07));
      else if (q < 0.3) lBell(x + w * 0.3, 9, h + 24 + lr() * 20, shade(P.far, -0.05));
      lRect(x, LBY - h, w + 1, h, shade(P.far, (lr() - 0.5) * 0.14));
      if (lNight) { for (var i = 0; i < 3; i++) if (lr() < 0.6) lLit(x + 3 + lr() * (w - 7), LBY - h + 4 + lr() * (h - 10), 2, 3, '#ffc66b'); }
      x += w;
    }
  }
  function townRow(P, hMin, hMax, churchEvery, gapEvery) {
    var x = 0, i = 0, w, h;
    while (x < lDW - 24) {
      if (churchEvery && i % churchEvery === churchEvery - 3) { var s = 0.8 + lr() * 0.25; lChurch(x + 6, s, limes(P, i), pick(['#b5452c', '#c9762e', '#a8392b'])); x += 92 * s; }
      else {
        w = 30 + lr() * 28; h = hMin + lr() * (hMax - hMin); lHouse(x, w, h, limes(P, (lr() * 4) | 0)); x += w;
        if (lr() < 0.22) { var gp = 10 + lr() * 16; if (lr() < 0.6) lPalm(x + gp / 2, 0.8 + lr() * 0.3); x += gp; }
      }
      i++;
      if (gapEvery && i % gapEvery === 0) x += 50 + lr() * 90;
    }
  }
  function scatter(fns, gMin, gMax, s0, s1) {
    var x = lr() * gMax;
    while (x < lDW - 10) { pick(fns)(x, s0 + lr() * (s1 - s0)); x += gMin + lr() * (gMax - gMin); }
  }
  function boats(n, y0, y1, s0, s1) {
    for (var i = 0; i < n; i++) lLuzzu((i + 0.2 + lr() * 0.6) * lDW / n, y0 + lr() * (y1 - y0), s0 + lr() * (s1 - s0), lr() < 0.5 ? 1 : -1);
  }

  var THEMES = {
    coast: function (P) {
      var g1 = mix(P.mid, P.ground, 0.45), g2 = shade(mix(P.ground, P.rock, 0.3), -0.24);
      return [
        { f: 0.03, off: 0, by: 256, ha: 0.5, paint: function () {
          lRidge(7, 5, 2, 5, 1.3, P.far); lTower(lDW * 0.22, 0.5, shade(P.far, 0.1)); lWindmill(lDW * 0.71, 0.42, shade(P.far, 0.08));
          lHa = 0.18; boats(4, 266, 292, 0.45, 0.85);
        } },
        { f: 0.1, off: 0.65, ha: 0.24, below: g1, paint: function () { townRow(P, 46, 100, 8, 5); groundStrip(8, g1); } },
        { f: 0.25, off: 1.12, ha: 0.05, below: g2, paint: function () {
          stoneWall(15, mix(P.ground, P.rock, 0.38)); scatter([lPear, lPear, lPalm, lLamp, lPear], 50, 150, 0.8, 1.25); groundStrip(6, g2);
        } }
      ];
    },
    city: function (P) {
      var g1 = mix(P.mid, P.ground, 0.4), g2 = shade(mix(P.ground, P.rock, 0.35), -0.26), bc = mix(P.ground, P.rock, 0.3);
      return [
        { f: 0.035, off: 0, ha: 0.55, below: P.far, paint: function () { skyline(P); } },
        { f: 0.11, off: 0.65, ha: 0.2, below: g1, paint: function () { townRow(P, 84, 168, 7); groundStrip(8, g1); } },
        { f: 0.25, off: 1.12, ha: 0.04, below: g2, paint: function () {
          var x = 0, w;
          while (x < lDW - 60) { w = 200 + lr() * 180; lBastion(x, w, 34 + lr() * 14, bc); x += w + 30 + lr() * 60; }
          stoneWall(10, shade(bc, -0.1)); scatter([lLamp], 110, 190, 0.85, 1.0); groundStrip(5, g2);
        } }
      ];
    },
    cliffs: function (P) {
      var g2 = shade(mix(P.ground, P.rock, 0.3), -0.24), cc = mix(P.mid, P.ground, 0.35);
      return [
        { f: 0.03, off: 0, by: 262, ha: 0.5, paint: function () { cliffRun(P.far, 16, 58, 110); lHa = 0.18; boats(3, 272, 294, 0.45, 0.8); } },
        { f: 0.09, off: 0.65, ha: 0.24, below: cc, paint: function () {
          cliffRun(cc, 80, 170, 70, mix(cc, P.rock, 0.5)); lTower(lDW * 0.3, 0.9, limes(P, 0)); lTower(lDW * 0.78, 0.7, limes(P, 1)); groundStrip(10, cc);
        } },
        { f: 0.25, off: 1.12, ha: 0.05, below: g2, paint: function () {
          stoneWall(12, mix(P.ground, P.rock, 0.4));
          scatter([lPear, lPear, function (x, s) { lRock(x, s, mix(P.rock, P.ground, 0.3)); }, lTree], 45, 130, 0.8, 1.3); groundStrip(6, g2);
        } }
      ];
    },
    harbour: function (P) {
      var g1 = mix(P.mid, P.rock, 0.3), g2 = shade(mix(P.ground, P.rock, 0.45), -0.3), bc = mix(P.ground, P.mid, 0.4);
      return [
        { f: 0.03, off: 0, by: 254, ha: 0.48, paint: function () {
          var x = 0, w;
          while (x < lDW - 80) {
            w = 150 + lr() * 160;
            lRect(x + 18, LBY - 58, w - 40, 50, shade(P.far, 0.06));
            if (lr() < 0.6) lDome(x + w * 0.5, LBY - 56, 14, shade(P.far, -0.08)); else lBell(x + w * 0.4, 9, 84, shade(P.far, -0.05));
            lBastion(x, w, 22 + lr() * 14, P.far);
            x += w + 40 + lr() * 120;
          }
          lHa = 0.2; lShip(lDW * 0.6, 280, 0.55); boats(4, 268, 294, 0.45, 0.8);
        } },
        { f: 0.1, off: 0.65, ha: 0.22, below: g1, paint: function () {
          var x = 0, w, q;
          while (x < lDW - 40) {
            q = lr();
            if (q < 0.2) { lCrane(x + 10, 0.9 + lr() * 0.3); x += 70; }
            else if (q < 0.35) { w = 120 + lr() * 60; lBastion(x, w, 60 + lr() * 20, bc); x += w; }
            else { w = 50 + lr() * 40; lHouse(x, w, 40 + lr() * 30, limes(P, (lr() * 4) | 0)); x += w + (lr() < 0.3 ? 40 + lr() * 70 : 0); }
          }
          groundStrip(9, g1);
        } },
        { f: 0.25, off: 1.12, ha: 0.05, below: g2, paint: function () {
          stoneWall(10, mix(P.ground, P.rock, 0.5));
          scatter([function (x, s) { lLuzzu(x, LBY - 12, s * 1.5, lr() < 0.5 ? 1 : -1); }, lLamp,
            function (x, s) { lRect(x - 3 * s, LBY - 18, 6 * s, 9, '#2b2c30'); lRect(x - 4.5 * s, LBY - 20, 9 * s, 3, '#3d4046'); },
            function (x, s) { lRect(x, LBY - 22, 12, 12, '#7a5230'); lRect(x + 9, LBY - 30, 10, 10, '#8a6038'); lRect(x + 13, LBY - 20, 11, 10, '#6b4728'); }], 60, 150, 0.8, 1.2);
          groundStrip(5, g2);
        } }
      ];
    },
    temple: function (P) {
      var g1 = mix(P.mid, P.ground, 0.5), g2 = shade(mix(P.ground, P.rock, 0.3), -0.24), mc = mix(P.rock, '#d2bd90', 0.55);
      return [
        { f: 0.03, off: 0, ha: 0.55, below: P.far, paint: function () { lRidge(34, 18, 2, 3, 0.4, shade(P.far, 0.08)); lRidge(18, 12, 3, 7, 2.1, P.far); lTower(lDW * 0.55, 0.4, shade(P.far, 0.1)); } },
        { f: 0.1, off: 0.65, ha: 0.24, below: g1, paint: function () {
          lRidge(16, 9, 3, 5, 1.1, g1);
          var x = 30 + lr() * 60;
          while (x < lDW - 120) { lMegalith(x, 0.9 + lr() * 0.5, mc); x += 150 + lr() * 120; if (lr() < 0.7) lTree(x - 40, 0.9 + lr() * 0.6); if (lr() < 0.3) lWindmill(x - 80, 0.6, limes(P, 1)); }
          groundStrip(8, g1);
        } },
        { f: 0.25, off: 1.12, ha: 0.05, below: g2, paint: function () {
          stoneWall(9, mix(P.ground, P.rock, 0.4));
          scatter([lPear, function (x, s) { lTril(x, s * 0.9, mc); }, function (x, s) { lRect(x, LBY - 30 * s, 11 * s, 30 * s, mc); lRect(x, LBY - 30 * s, 11 * s, 1.6 * s, shade(mc, 0.2)); },
            function (x, s) { lRock(x, s, mix(P.rock, P.ground, 0.3)); }, lPear], 50, 140, 0.8, 1.3);
          groundStrip(6, g2);
        } }
      ];
    },
    desert: function (P) {
      var g1 = mix(P.mid, P.ground, 0.5), g2 = shade(mix(P.ground, P.rock, 0.3), -0.26);
      return [
        { f: 0.03, off: 0, ha: 0.5, below: P.far, paint: function () { cliffRun(shade(P.far, 0.05), 30, 80, 160); lRidge(12, 8, 2, 5, 0.9, P.far); } },
        { f: 0.1, off: 0.65, ha: 0.24, below: g1, paint: function () {
          lRidge(14, 9, 3, 4, 2.4, g1);
          scatter([function (x, s) { lPile(x, 60 * s, 30 * s); }, function (x, s) { lWreck(x, s, '#7d3b1e'); }, function (x, s) { lPylon(x, s); },
            function (x, s) { lWindmill(x, 0.7 * s, limes(P, 2)); }, function (x, s) { lWreck(x, s * 1.2, '#5c4630'); },
            function (x, s) { lRect(x - 2, LBY - 50 * s, 2, 50 * s, '#4a3a2e'); lRect(x + 12, LBY - 50 * s, 2, 50 * s, '#4a3a2e'); lRect(x - 8, LBY - 66 * s, 28, 18 * s, '#7a4322'); lRect(x - 8, LBY - 66 * s, 28, 2, '#b77a4a'); }], 70, 170, 0.8, 1.2);
          groundStrip(7, g1);
        } },
        { f: 0.25, off: 1.12, ha: 0.05, below: g2, paint: function () {
          var x;
          for (x = 10; x < lDW; x += 46) { lRect(x, LBY - 26, 2.2, 26, '#3a2a1c'); }
          lLine([-6, LBY - 22, lDW + 6, LBY - 22], 0.7, '#2a1f18'); lLine([-6, LBY - 14, lDW + 6, LBY - 14], 0.7, '#2a1f18');
          scatter([lCactus, function (x2, s) { lWreck(x2, s * 1.5, '#6b3a1e'); }, function (x2, s) { lRock(x2, s * 1.2, mix(P.rock, P.ground, 0.3)); }, lCactus,
            function (x2, s) { lRect(x2, LBY - 16 * s, 11 * s, 16 * s, '#b3321f'); lRect(x2, LBY - 12 * s, 11 * s, 1.5 * s, '#2b2c30'); lRect(x2, LBY - 6 * s, 11 * s, 1.5 * s, '#2b2c30'); }], 55, 150, 0.8, 1.3);
          groundStrip(6, g2);
        } }
      ];
    }
  };
  THEMES.night = THEMES.city;
  THEMES.storm = function (P) { var a = THEMES.desert(P); a[0].ha = 0.62; a[1].ha = 0.4; a[2].ha = 0.16; return a; };
  // v12 world 2 (Malta di Sotto): the 'sky' is a rock wall, the strips are cave walls with dark side galleries,
  // timbering, stalagmites, megalith doorways. Glowing specks (lamps, crystals, red spirals) are painted unhazed.
  var UNDER_TH = { mine: 1, cave: 1, hypogeum: 1 };
  function lGlowDot(x, y, r, c) { var h = lHa; lHa = 0; lDisc(x, y, r * 2.4, 0, TAU, rgba(c, 0.18)); lDisc(x, y, r, 0, TAU, c); lHa = h; }
  function caveWall(P, top0, top1, col, glow, nGlow) {
    var x = -6, y, pts = [-6, LBY + 2], i, ax;
    while (x < lDW + 6) { y = LBY - top0 - lr() * (top1 - top0); pts.push(x, y); x += 18 + lr() * 40; }
    pts.push(lDW + 6, LBY - top0, lDW + 6, LBY + 2);
    lPoly(pts, col);
    for (i = 0; i < pts.length - 4; i += 2) if (lr() < 0.35) lPoly([pts[i], pts[i + 1] - 1, pts[i] + 6 + lr() * 8, pts[i + 1] + 14 + lr() * 26, pts[i] + 14, pts[i + 1] - 1], shade(col, -0.12));
    for (i = 0; i < 3 + (lr() * 3 | 0); i++) {
      ax = (i + 0.2 + lr() * 0.6) * lDW / 5.5; y = 26 + lr() * 34;
      lRect(ax - y * 0.45, LBY - y, y * 0.9, y, shade(col, -0.55)); lDisc(ax, LBY - y, y * 0.45, PI, TAU, shade(col, -0.55));
      lRect(ax - y * 0.45, LBY - y, y * 0.9, 2, shade(col, 0.12));
    }
    for (i = 0; i < nGlow; i++) lGlowDot(lr() * lDW, LBY - 8 - lr() * (top0 - 14), 0.9 + lr() * 1.4, pick(glow));
  }
  function lTimber(x, s, c) {
    lRect(x - 14 * s, LBY - 42 * s, 3.4 * s, 42 * s, c); lRect(x + 11 * s, LBY - 42 * s, 3.4 * s, 42 * s, shade(c, -0.12));
    lRect(x - 17 * s, LBY - 46 * s, 34 * s, 4.4 * s, shade(c, 0.08)); lLine([x - 11 * s, LBY - 34 * s, x - 3 * s, LBY - 42 * s], 1.4 * s, shade(c, -0.2));
  }
  function lStalag(x, s, c) { lPoly([x - 7 * s, LBY, x - 2 * s, LBY - 26 * s, x, LBY - 34 * s, x + 2.4 * s, LBY - 22 * s, x + 8 * s, LBY], c); lLine([x - 1 * s, LBY - 4 * s, x - 0.5 * s, LBY - 28 * s], 0.9 * s, shade(c, 0.14)); }
  function lSpiralSlab(x, s, c) {
    var i, a, r, pts = [];
    lRect(x - 9 * s, LBY - 22 * s, 18 * s, 22 * s, c); lRect(x - 9 * s, LBY - 22 * s, 18 * s, 1.6 * s, shade(c, 0.2));
    for (i = 0; i <= 18; i++) { a = i * 0.62; r = i * 0.36 * s; pts.push(x - 3.4 * s + cos(a) * r, LBY - 11 * s + sin(a) * r); }
    var h = lHa; lHa = 0; lLine(pts, 1.1 * s, '#c2341c'); pts.length = 0;
    for (i = 0; i <= 18; i++) { a = -i * 0.62; r = i * 0.36 * s; pts.push(x + 3.4 * s + cos(a) * r, LBY - 11 * s - sin(a) * r); }
    lLine(pts, 1.1 * s, '#c2341c'); lHa = h;
  }
  THEMES.mine = function (P) {
    var g1 = mix(P.mid, P.ground, 0.3), g2 = shade(mix(P.ground, P.rock, 0.4), -0.3), wood = '#5a3e26';
    return [
      { f: 0.03, off: 0, ha: 0.3, below: P.far, paint: function () { caveWall(P, 150, 230, P.far, ['#ffcf7a', '#ffb04a'], 9); } },
      { f: 0.1, off: 0.65, ha: 0.2, below: g1, paint: function () {
        caveWall(P, 70, 120, g1, ['#ffcf7a'], 5);
        var x = 20 + lr() * 40; while (x < lDW - 40) { lTimber(x, 0.9 + lr() * 0.3, wood); if (lr() < 0.5) lGlowDot(x + 5, LBY - 36, 1.4, '#ffd27a'); x += 70 + lr() * 60; }
        groundStrip(8, g1);
      } },
      { f: 0.25, off: 1.12, ha: 0.05, below: g2, paint: function () {
        var x;
        for (x = 4; x < lDW; x += 9) lRect(x, LBY - 4, 6, 2.2, '#3a2a1c');
        lLine([-6, LBY - 4.4, lDW + 6, LBY - 4.4], 1.1, '#8a8f96');
        scatter([function (x2, s) { lTimber(x2, s * 1.25, shade(wood, 0.06)); }, function (x2, s) { lRock(x2, s, mix(P.rock, P.ground, 0.3)); },
          function (x2, s) { lRect(x2, LBY - 12 * s, 18 * s, 9 * s, '#4a3a2e'); lRect(x2 - 1, LBY - 13 * s, 20 * s, 2, '#7a5a3a'); lDisc(x2 + 4 * s, LBY - 3, 3 * s, 0, TAU, '#1d1611'); lDisc(x2 + 14 * s, LBY - 3, 3 * s, 0, TAU, '#1d1611'); }], 60, 150, 0.8, 1.2);
        groundStrip(5, g2);
      } }
    ];
  };
  THEMES.cave = function (P) {
    var g1 = mix(P.mid, P.ground, 0.3), g2 = shade(mix(P.ground, P.rock, 0.4), -0.3), st = mix(P.rock, '#c9bfa5', 0.3);
    return [
      { f: 0.03, off: 0, ha: 0.3, below: P.far, paint: function () { caveWall(P, 160, 240, P.far, ['#9ff3ff', '#62f1ff', '#aaff78'], 14); } },
      { f: 0.1, off: 0.65, ha: 0.2, below: g1, paint: function () {
        caveWall(P, 60, 110, g1, ['#62f1ff', '#aaff78'], 7);
        scatter([function (x, s) { lStalag(x, s * 1.4, shade(st, -0.1)); }, function (x, s) { lStalag(x, s, st); lStalag(x + 9 * s, s * 0.6, shade(st, 0.05)); }], 30, 90, 0.8, 1.3);
        groundStrip(8, g1);
      } },
      { f: 0.25, off: 1.12, ha: 0.05, below: g2, paint: function () {
        scatter([function (x, s) { lStalag(x, s * 1.6, st); }, function (x, s) { lRock(x, s, mix(P.rock, P.ground, 0.3)); },
          function (x, s) { lGlowDot(x, LBY - 3 * s, 1.6 * s, '#62f1ff'); lGlowDot(x + 4 * s, LBY - 2 * s, 1.2 * s, '#9ff3ff'); }], 40, 120, 0.8, 1.3);
        groundStrip(5, g2);
      } }
    ];
  };
  THEMES.hypogeum = function (P) {
    var g1 = mix(P.mid, P.ground, 0.3), g2 = shade(mix(P.ground, P.rock, 0.4), -0.3), mc = mix(P.rock, '#d2b080', 0.45);
    return [
      { f: 0.03, off: 0, ha: 0.3, below: P.far, paint: function () { caveWall(P, 150, 220, P.far, ['#ff5a2a', '#ff8a4a'], 8); } },
      { f: 0.1, off: 0.65, ha: 0.2, below: g1, paint: function () {
        caveWall(P, 70, 110, g1, ['#ff5a2a'], 4);
        var x = 30 + lr() * 60; while (x < lDW - 100) { lTril(x, 0.9 + lr() * 0.4, mc); x += 110 + lr() * 90; if (lr() < 0.6) lSpiralSlab(x - 40, 0.9, shade(mc, -0.05)); }
        groundStrip(8, g1);
      } },
      { f: 0.25, off: 1.12, ha: 0.05, below: g2, paint: function () {
        scatter([function (x, s) { lSpiralSlab(x, s * 1.2, mc); }, function (x, s) { lMegalith(x, s * 0.7, mc); }, function (x, s) { lRock(x, s, mix(P.rock, P.ground, 0.3)); }], 60, 150, 0.8, 1.2);
        groundStrip(5, g2);
      } }
    ];
  };
  // ---- v13 world 3 "Malta nel Cielo": chunks of Malta floating over a sea of clouds, a storm front, the rust Arca.
  // Layers are painted in the same design space (y down, strip ground line LBY = 300); islands float INSIDE the
  // strip (no 'below' fill), so the cloud sea of the sky canvas shows under them.
  var SKY_TH = { isole: 1, tempesta: 1, arca: 1 }, lSky = { cloud: '#f4efe6', cloudDark: '#7d7a90' }, COLRE = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;
  function skyPal(def, P) {
    var p = (def && def.palette) || {};
    return { cloud: (typeof p.cloud === 'string' && COLRE.test(p.cloud)) ? p.cloud : mix(P.skyBottom, '#ffffff', 0.55),
      cloudDark: (typeof p.cloudDark === 'string' && COLRE.test(p.cloudDark)) ? p.cloudDark : mix(P.skyTop, '#3a3448', 0.45) };
  }
  // a floating rock: flat top at y, jagged underside tapering to a point dep below, strata, roots
  function lIsle(x, w, y, dep, c, top) {
    var n = 9, i, u, e, tipU = 0.3 + lr() * 0.4, pts = [x - 2, y + 2, x + 3, y - 1, x + w - 3, y - 1, x + w + 2, y + 2];
    for (i = n - 1; i >= 1; i--) {
      u = i / n; e = 1 - abs(u - tipU) / (u < tipU ? tipU : 1 - tipU); if (e < 0) e = 0;
      pts.push(x + w * u + (lr() - 0.5) * w * 0.05, y + 2 + dep * (0.12 + 0.88 * e * e) * (0.72 + 0.28 * lr()) * (i % 2 ? 1 : 0.84));
    }
    lPoly(pts, c);
    lc.save(); lc.beginPath(); lc.moveTo(pts[0], pts[1]); for (i = 2; i < pts.length; i += 2) lc.lineTo(pts[i], pts[i + 1]); lc.closePath(); lc.clip();
    lRect(x + w * 0.58, y, w * 0.5, dep + 6, shade(c, -0.12));
    for (i = 1; i < 6; i++) lRect(x - 2, y + 3 + i * dep * 0.15, w + 4, 1.1, shade(c, -0.2));
    lRect(x - 2, y + dep * 0.55, w + 4, dep, shade(c, -0.26));
    lc.restore();
    lRect(x - 1, y - 2, w + 2, 4.5, top); lRect(x - 1, y - 2, w + 2, 1.1, shade(top, 0.22));
    for (i = 0; i < 3; i++) {
      if (lr() > 0.65) continue;
      var k = 8 + 2 * ((lr() * (n - 1)) | 0), rx = pts[k], ry = pts[k + 1];
      lLine([rx, ry - 2, rx + (lr() - 0.5) * 6, ry + 6 + lr() * 12], 0.8, shade(c, -0.4));
    }
  }
  // floating "Azure Window" stones: an arch of rock with the sky through it
  function lArch(x, y, s, c) {
    lPoly([x, y + 14 * s, x + 2 * s, y - 30 * s, x + 12 * s, y - 44 * s, x + 54 * s, y - 48 * s, x + 64 * s, y - 34 * s, x + 66 * s, y + 16 * s, x + 57 * s, y + 4 * s,
      x + 52 * s, y - 18 * s, x + 44 * s, y - 26 * s, x + 22 * s, y - 24 * s, x + 16 * s, y - 14 * s, x + 12 * s, y + 4 * s], c);
    lPoly([x + 44 * s, y - 26 * s, x + 54 * s, y - 48 * s, x + 64 * s, y - 34 * s, x + 66 * s, y + 16 * s, x + 57 * s, y + 4 * s, x + 52 * s, y - 18 * s], shade(c, -0.14));
    lRect(x + 12 * s, y - 46 * s, 42 * s, 2 * s, shade(c, 0.18));
  }
  function lChainUp(x, y, c, s) {
    var yy;
    lLine([x, y, x, -10], 0.9 * s, c);
    for (yy = y - 3; yy > -10; yy -= 5 * s) lRect(x - 1.2 * s, yy - 2 * s, 2.4 * s, 2.6 * s, shade(c, ((yy / 5) | 0) % 2 ? 0.12 : -0.1));
  }
  function lBalloon(x, y, s, c) {
    lc.fillStyle = tz(c); lc.beginPath(); lc.ellipse(x, y, 15 * s, 9.5 * s, 0, 0, TAU); lc.fill();
    lc.fillStyle = tz(shade(c, -0.2)); lc.beginPath(); lc.ellipse(x + 3 * s, y + 2.5 * s, 11 * s, 6 * s, 0, 0, TAU); lc.fill();
    lRect(x - 7 * s, y - 4 * s, 5 * s, 4 * s, shade(c, 0.25)); lRect(x + 4 * s, y - 6.5 * s, 4 * s, 3 * s, '#5d7d3a');
    lPoly([x + 13 * s, y, x + 21 * s, y - 6 * s, x + 21 * s, y + 6 * s], shade(c, -0.1));
    lLine([x - 6 * s, y + 8 * s, x - 3 * s, y + 15 * s], 0.6 * s, '#3a2a1a'); lLine([x + 6 * s, y + 8 * s, x + 3 * s, y + 15 * s], 0.6 * s, '#3a2a1a');
    lRect(x - 3.5 * s, y + 15 * s, 7 * s, 4 * s, '#5c4630');
  }
  // Maltese sentry box on a corbel, with the carved eye and ear
  function lGardjolaL(x, s, c) {
    lPoly([x - 6 * s, LBY, x + 6 * s, LBY, x + 4 * s, LBY - 6 * s, x - 4 * s, LBY - 6 * s], shade(c, -0.15));
    lRect(x - 6 * s, LBY - 24 * s, 12 * s, 18 * s, c); lRect(x + 2 * s, LBY - 24 * s, 4 * s, 18 * s, shade(c, -0.12));
    lDisc(x, LBY - 24 * s, 6.5 * s, PI, TAU, shade(c, 0.06)); lRect(x - 0.6 * s, LBY - 34 * s, 1.2 * s, 4 * s, shade(c, -0.2));
    lRect(x - 1 * s, LBY - 18 * s, 2 * s, 7 * s, '#2a1f18');
    lDisc(x - 3 * s, LBY - 21 * s, 1.4 * s, 0, TAU, '#f2e8d2'); lDisc(x - 3 * s, LBY - 21 * s, 0.6 * s, 0, TAU, '#2a1f18');
    lDisc(x + 3.4 * s, LBY - 21 * s, 1.2 * s, -1.4, 1.4, '#5a4a38');
  }
  function lWalls(x, w, h, c) {
    var i;
    lRect(x, LBY - h, w, h, c); lRect(x + w * 0.85, LBY - h, w * 0.15, h, shade(c, -0.12));
    for (i = 0; i < w - 3; i += 6) lRect(x + i, LBY - h - 3, 3.5, 3.2, c);
    lRect(x, LBY - h * 0.35, w, 1.2, shade(c, -0.15)); lRect(x, LBY - h, w, 1.2, shade(c, 0.15));
    lRect(x + w * 0.45, LBY - h * 0.5, 7, h * 0.5, '#2a1f18'); lDisc(x + w * 0.45 + 3.5, LBY - h * 0.5, 3.5, PI, TAU, '#2a1f18');
  }
  function lRod(x, s) { lLine([x, LBY, x, LBY - 46 * s], 0.9 * s, '#3a3d42'); lPoly([x - 1.4 * s, LBY - 46 * s, x, LBY - 52 * s, x + 1.4 * s, LBY - 46 * s], '#c9772e'); }
  function lBlob(x, y, r, c) { lc.fillStyle = tz(c); lc.beginPath(); blob(lc, x, y, r, r * 0.9, (x * 3 + r) & 7); lc.fill(); }
  function lPuffRow(yTop, c, hiC) {
    var x = -24, r;
    while (x < lDW + 24) { r = 12 + lr() * 22; lBlob(x, yTop + 12 + lr() * 8, r * 1.1, c); x += r * (0.9 + lr() * 0.6); }
    x = -10;
    while (x < lDW + 24) { r = 8 + lr() * 14; lc.fillStyle = tz(hiC); bru(lc, x - r * 0.6, yTop + 8 + lr() * 8 - r * 0.3, -0.12, r * 1.5, r * 0.5, x | 0); x += r * 3 + lr() * 70; }
  }
  // a bank of cloud tops (fills down to the strip's ground line)
  function lCloudBank(yTop, c, cd, hiC) {
    lRect(-6, yTop + 12, lDW + 12, LBY - yTop - 10, c);
    lPuffRow(yTop, c, hiC);
    lRect(-6, yTop + 36, lDW + 12, 2, mix(c, cd, 0.3)); lRect(-6, yTop + 52, lDW + 12, 2.5, mix(c, cd, 0.4));
  }
  function lThunderhead(x, w, h, c, cd) {
    var i, y = LBY - 10, cx;
    for (i = 0; i < 10; i++) { cx = x + w * 0.5 + (lr() - 0.5) * w * 0.45; lDisc(cx, y - i * h / 10, w * (0.24 - i * 0.012), 0, TAU, i % 2 ? c : shade(c, 0.05)); }
    lPoly([x - w * 0.35, y - h - 4, x + w * 1.4, y - h - 12, x + w * 1.15, y - h + 10, x + w * 0.1, y - h + 14], shade(c, 0.06));
    lRect(x - w * 0.1, y - 8, w * 1.2, 22, cd);
  }
  function skyIsles(P, li, storm) {
    var x = lr() * 60, w, y, dep, s, q, k, oldB, wall = limes(P, 1),
      rockC = li ? mix(P.rock, P.mid, 0.25) : mix(P.far, P.rock, 0.3), topC = li ? P.groundTop : mix(P.far, P.groundTop, 0.4);
    if (storm) { rockC = shade(rockC, -0.18); topC = shade(topC, -0.15); }
    while (x < lDW - 40) {
      w = li ? 140 + lr() * 200 : 60 + lr() * 110; y = li ? 125 + lr() * 85 : 150 + lr() * 70; dep = min(li ? 60 + lr() * 60 : 30 + lr() * 40, 292 - y);
      if (x + w > lDW - 10) w = lDW - 10 - x;
      if (w < 40) break;
      q = lr();
      if (!li && q < 0.18) { lArch(x, y + 20, 0.7 + lr() * 0.4, rockC); x += 90 + lr() * 80; continue; }
      lIsle(x, w, y, dep, rockC, topC);
      oldB = LBY; LBY = y - 1;
      if (li) {
        if (q < 0.25) lBastion(x + 6, w - 12, 24 + lr() * 18, mix(P.ground, P.rock, 0.3));
        else if (q < 0.45) { lDome(x + w * 0.55, LBY - 26, 12, shade(P.mid, -0.05)); lWalls(x + 8, w * 0.7, 20 + lr() * 10, wall); }
        else if (q < 0.62) lChurch(x + w * 0.3, 0.4 + lr() * 0.12, limes(P, 0), pick(['#b5452c', '#c9762e', '#a8392b']));
        else if (q < 0.8) { k = x + 6; while (k < x + w - 30) { s = 24 + lr() * 20; lHouse(k, s, 22 + lr() * 26, limes(P, (lr() * 4) | 0)); k += s; } }
        else { lTower(x + w * 0.12, 0.6, limes(P, 1)); lGardjolaL(x + w * 0.62, 1.2, limes(P, 2)); }
        if (storm && lr() < 0.7) lRod(x + w * (0.15 + lr() * 0.7), 1);
      } else if (q < 0.45) lTower(x + w * 0.35, 0.4 + lr() * 0.2, shade(P.far, 0.1));
      else if (q < 0.7) lDome(x + w * 0.5, LBY, 9, shade(P.far, 0.05));
      LBY = oldB;
      if (lr() < 0.38) lChainUp(x + w * (0.2 + lr() * 0.6), y - 1, '#3a332e', li ? 1.4 : 0.9);
      if (lr() < (li ? 0.3 : 0.2)) lBalloon(x + w + 20 + lr() * 40, y - 30 - lr() * 50, li ? 0.9 : 0.55, storm ? '#5a3a2a' : '#8a4a2a');
      x += w + (li ? 60 + lr() * 140 : 40 + lr() * 110);
    }
  }
  // the Arca: long riveted hull sections (gaps between them show the clouds) carrying funnels, masts, the bridge tower,
  // deck guns, cranes, and propellers on pylons under the keel (blurred discs: they spin)
  function lFunnel(x, s, c) {
    lRect(x, LBY - 64 * s, 14 * s, 64 * s, c); lRect(x + 10 * s, LBY - 64 * s, 4 * s, 64 * s, shade(c, -0.14));
    lRect(x - 1 * s, LBY - 50 * s, 16 * s, 3 * s, '#b3261e'); lRect(x - 1 * s, LBY - 66 * s, 16 * s, 4 * s, '#1b1614');
    lSmoke(x + 7 * s, LBY - 68 * s, s * 0.8);
  }
  function lMastL(x, s, c) {
    lLine([x, LBY, x, LBY - 112 * s], 2 * s, c);
    lLine([x - 18 * s, LBY - 80 * s, x + 18 * s, LBY - 80 * s], 1.4 * s, c); lLine([x - 12 * s, LBY - 100 * s, x + 12 * s, LBY - 100 * s], 1.2 * s, c);
    lRect(x - 5 * s, LBY - 92 * s, 10 * s, 5 * s, shade(c, 0.1));
    lLine([x, LBY - 108 * s, x - 30 * s, LBY], 0.5 * s, shade(c, -0.2)); lLine([x, LBY - 108 * s, x + 30 * s, LBY], 0.5 * s, shade(c, -0.2));
    lPoly([x, LBY - 112 * s, x + 16 * s, LBY - 108 * s, x, LBY - 104 * s], '#8e1f18');
  }
  function lBridgeTower(x, s, c, li) {
    lRect(x, LBY - 70 * s, 40 * s, 70 * s, c); lRect(x + 4 * s, LBY - 92 * s, 32 * s, 22 * s, shade(c, 0.06)); lRect(x - 4 * s, LBY - 96 * s, 48 * s, 4 * s, shade(c, -0.1));
    for (var i = 0; i < 5; i++) { if (li) lLit(x + 7 * s + i * 6 * s, LBY - 86 * s, 3.4 * s, 4 * s, '#ffb24a'); else lRect(x + 7 * s + i * 6 * s, LBY - 86 * s, 3.4 * s, 4 * s, '#ffb24a'); }
    lLine([x + 20 * s, LBY - 96 * s, x + 20 * s, LBY - 124 * s], 1 * s, c); lLine([x + 12 * s, LBY - 116 * s, x + 28 * s, LBY - 116 * s], 0.8 * s, c);
  }
  function lTurretL(x, s, c) {
    lRect(x - 14 * s, LBY - 10 * s, 28 * s, 10 * s, c); lDisc(x, LBY - 10 * s, 12 * s, PI, TAU, shade(c, 0.06));
    lLine([x + 4 * s, LBY - 16 * s, x + 34 * s, LBY - 30 * s], 3 * s, shade(c, -0.15)); lLine([x + 2 * s, LBY - 12 * s, x + 32 * s, LBY - 24 * s], 3 * s, shade(c, -0.2));
  }
  function lPropPylon(x, y, s, c) {
    lLine([x, y, x, y + 26 * s], 2 * s, c); lDisc(x, y + 28 * s, 3 * s, 0, TAU, shade(c, -0.1));
    lc.globalAlpha = 0.3; lc.fillStyle = tz('#c9b8a4'); lc.beginPath(); lc.ellipse(x, y + 28 * s, 3 * s, 20 * s, 0, 0, TAU); lc.fill(); lc.globalAlpha = 1;
  }
  function arcaDeckRow(P, li, iron) {
    var dy = li ? 236 : 196, hb = li ? 44 : 36, x = -10, w, q, s = li ? 0.95 : 0.6, i, k, c = li ? shade(iron, 0.06) : mix(iron, P.far, 0.3), oldB;
    while (x < lDW + 10) {
      w = 260 + lr() * 260;
      for (i = 0; i < 2; i++) if (lr() < 0.8) lPropPylon(x + w * (0.25 + i * 0.45), dy + hb * 0.7, s, c);
      lPoly([x, dy, x + w, dy, x + w - 18, dy + hb * 0.55, x + w * 0.62, dy + hb, x + w * 0.3, dy + hb * 0.92, x + 14, dy + hb * 0.5], c);
      lRect(x, dy, w, 3, shade(c, 0.14)); lRect(x + 6, dy + 15, w - 14, 0.8, shade(c, -0.22)); lRect(x + 10, dy + 27, w - 30, 0.8, shade(c, -0.22));
      for (k = x + 10; k < x + w - 14; k += 15) { if (li) lLit(k, dy + 8, 3.2, 3.2, '#ffb24a'); else lRect(k, dy + 8, 3, 3, '#ffb24a'); }
      oldB = LBY; LBY = dy;
      k = x + 16;
      while (k < x + w - 40) {
        q = lr();
        if (q < 0.22) { lFunnel(k, s * (0.8 + lr() * 0.4), shade(c, 0.08)); k += 30 * s; }
        else if (q < 0.4) { lMastL(k + 10, s, shade(c, -0.05)); k += 40 * s; }
        else if (q < 0.52) { lBridgeTower(k, s, shade(c, 0.1), li); k += 56 * s; }
        else if (q < 0.66) { lTurretL(k + 16 * s, s, shade(c, 0.04)); k += 50 * s; }
        else if (q < 0.76) { lCrane(k, s * 0.8); k += 60 * s; }
        else { lRect(k, LBY - 18 * s, 40 * s, 18 * s, shade(c, 0.05)); lRect(k, LBY - 18 * s, 40 * s, 2 * s, shade(c, 0.2)); k += 46 * s; }
        k += 8 + lr() * 30;
      }
      LBY = oldB;
      x += w + 30 + lr() * 90;
    }
  }
  THEMES.isole = function (P) {
    var cl = lSky.cloud, cd = lSky.cloudDark, hi = mix(cl, '#ffffff', 0.45);
    return [
      { f: 0.02, off: 0, ha: 0.5, paint: function () { skyIsles(P, 0, false); lCloudBank(262, mix(cl, P.skyBottom, 0.3), cd, hi); } },
      { f: 0.07, off: 0.6, ha: 0.24, paint: function () { skyIsles(P, 1, false); lCloudBank(278, cl, cd, hi); } },
      { f: 0.2, off: 1.35, ha: 0.05, below: mix(cl, cd, 0.12), paint: function () { lCloudBank(226, cl, cd, hi); } }
    ];
  };
  THEMES.tempesta = function (P) {
    var cl = mix(lSky.cloud, lSky.cloudDark, 0.45), cd = shade(lSky.cloudDark, -0.25), hi = mix(cl, '#ffffff', 0.18);
    return [
      { f: 0.02, off: 0, ha: 0.45, paint: function () {
        var x = lr() * 200; while (x < lDW - 100) { lThunderhead(x, 70 + lr() * 90, 120 + lr() * 110, mix(cl, cd, 0.3), cd); x += 260 + lr() * 300; }
        skyIsles(P, 0, true); lCloudBank(262, mix(cl, P.skyBottom, 0.25), cd, hi);
      } },
      { f: 0.07, off: 0.6, ha: 0.22, paint: function () { skyIsles(P, 1, true); lCloudBank(278, cl, cd, hi); } },
      { f: 0.2, off: 1.35, ha: 0.05, below: mix(cl, cd, 0.3), paint: function () { lCloudBank(226, cl, cd, hi); } }
    ];
  };
  THEMES.arca = function (P) {
    var cl = lSky.cloud, cd = lSky.cloudDark, iron = mix(P.rock, '#3a2418', 0.5), hi = mix(cl, '#ffffff', 0.3);
    return [
      { f: 0.03, off: 0, ha: 0.42, paint: function () { arcaDeckRow(P, 0, iron); lCloudBank(270, mix(cl, P.skyBottom, 0.3), cd, hi); } },
      { f: 0.09, off: 0.62, ha: 0.2, paint: function () { arcaDeckRow(P, 1, iron); } },
      { f: 0.22, off: 1.35, ha: 0.05, below: mix(cl, cd, 0.15), paint: function () { lCloudBank(228, cl, cd, hi); } }
    ];
  };

  // sky canvas of the world-3 levels (screen px): we are above the clouds, the horizon is a sea of cloud tops
  function puffTower(c, x, base, w, h, body, sh, hi, rnd) {
    var i, n = 6, y, r;
    for (i = 0; i < n; i++) {
      y = base - h * i / n; r = w * (0.5 - i * 0.05) * (0.8 + rnd() * 0.4);
      c.fillStyle = sh; c.beginPath(); blob(c, x + (rnd() - 0.5) * w * 0.3, y + r * 0.25, r * 1.08, r, i); c.fill();
      c.fillStyle = body; c.beginPath(); blob(c, x + (rnd() - 0.5) * w * 0.3, y, r * 1.05, r * 0.95, i + 2); c.fill();
      c.fillStyle = hi; bru(c, x - r * 0.4, y - r * 0.3, -0.5, r * 1.2, r * 0.5, i + (x | 0));
    }
  }
  function isleScreen(c, x, y, w, col) {
    c.fillStyle = col; c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x + w / 2, y); c.lineTo(x + w * 0.3, y + w * 0.35); c.lineTo(x + w * 0.05, y + w * 0.72); c.lineTo(x - w * 0.28, y + w * 0.38); c.closePath(); c.fill();
    c.fillRect(x - w * 0.3, y - w * 0.18, w * 0.18, w * 0.18); c.fillRect(x + w * 0.05, y - w * 0.12, w * 0.25, w * 0.12);
    c.beginPath(); c.arc(x - w * 0.05, y - w * 0.1, w * 0.1, PI, TAU); c.fill();
  }
  function drawArcaSil(c, cx, cy, w, col, lit, rnd) {
    var x0 = cx - w / 2, x1 = cx + w / 2, hh = w * 0.1, i, j, x, h, bw, u = max(1, w * 0.004);
    c.strokeStyle = col; c.lineWidth = max(1, w * 0.003);
    for (i = 0; i < 4; i++) {            // chains lifting chunks of Malta into the sky
      x = x0 + w * (0.18 + i * 0.19 + rnd() * 0.05); h = hh * (1.7 + rnd() * 1.5);
      c.beginPath(); c.moveTo(x, cy + hh * 0.6); c.lineTo(x + w * 0.01, cy + h); c.stroke();
      isleScreen(c, x + w * 0.01, cy + h, w * (0.04 + rnd() * 0.04), col);
    }
    for (i = 0; i < 4; i++) {            // propellers on pylons under the keel
      x = x0 + w * (0.22 + i * 0.17);
      c.fillStyle = col; c.fillRect(x - u, cy + hh * 0.5, 2 * u, hh * 0.75);
      c.globalAlpha = 0.3; c.beginPath(); c.ellipse(x, cy + hh * 1.25, u * 1.5, hh * 0.45, 0, 0, TAU); c.fill(); c.globalAlpha = 1;
    }
    c.fillStyle = col; c.beginPath(); c.moveTo(x0, cy); c.lineTo(x1 - w * 0.06, cy - hh * 0.1); c.lineTo(x1 + w * 0.04, cy - hh * 0.3);
    c.lineTo(x1 - w * 0.03, cy + hh * 0.45); c.quadraticCurveTo(cx, cy + hh * 1.3, x0 + w * 0.08, cy + hh * 0.7); c.lineTo(x0 - w * 0.02, cy + hh * 0.2); c.closePath(); c.fill();
    for (i = 0; i < 9; i++) { x = x0 + w * (0.06 + i * 0.1 + rnd() * 0.03); bw = w * (0.03 + rnd() * 0.04); h = hh * (0.4 + rnd() * 1.1); c.fillRect(x, cy - h, bw, h + 1); }
    c.fillRect(x0 + w * 0.1, cy - hh * 2.4, w * 0.06, hh * 2.4); c.fillRect(x0 + w * 0.085, cy - hh * 2.7, w * 0.09, hh * 0.4);
    for (i = 0; i < 3; i++) {            // funnels with smoke
      x = x0 + w * (0.34 + i * 0.1); c.fillStyle = col; c.fillRect(x, cy - hh * 1.9, w * 0.025, hh * 1.9);
      c.fillStyle = 'rgba(40,28,24,0.16)';
      for (j = 0; j < 6; j++) { c.beginPath(); c.arc(x - j * w * 0.028, cy - hh * 2.1 - j * hh * 0.32, w * (0.012 + j * 0.006), 0, TAU); c.fill(); }
    }
    c.fillStyle = col;
    for (i = 0; i < 3; i++) {            // masts and flags
      x = x0 + w * (0.6 + i * 0.12); c.fillRect(x, cy - hh * 3.2, u, hh * 3.2); c.fillRect(x - w * 0.02, cy - hh * 2.5, w * 0.04, u);
      c.beginPath(); c.moveTo(x, cy - hh * 3.2); c.lineTo(x + w * 0.025, cy - hh * 3.05); c.lineTo(x, cy - hh * 2.9); c.closePath(); c.fill();
    }
    c.fillStyle = rgba('#ffb24a', lit);
    for (x = x0 + w * 0.08; x < x1 - w * 0.1; x += w * 0.028) c.fillRect(x, cy + hh * 0.22, u * 1.2, u * 1.2);
    c.fillRect(x0 + w * 0.105, cy - hh * 2.2, w * 0.05, u * 1.5);
  }
  function buildSkySky(S, c, P, rnd, hz, def) {
    var th = S.theme, sp = skyPal(def, P), cl = sp.cloud, cd = sp.cloudDark, storm = th === 'tempesta' || !!def.storm, i, k, x, y, r, grd, u,
      ak = +def.arca, sunX = S.sunX, sunY = S.sunY, sr = min(W, H) * 0.08, body, sh, hi;
    if (!(ak > 0)) ak = 0; else if (ak > 1) ak = 1;
    S.rain = storm; S.cloud = cl; S.cloudDark = cd;
    grd = c.createLinearGradient(0, 0, 0, hz + 2);
    grd.addColorStop(0, P.skyTop); grd.addColorStop(0.55, mix(P.skyTop, P.skyBottom, 0.55)); grd.addColorStop(1, P.skyBottom);
    c.fillStyle = grd; c.fillRect(0, 0, W, hz + 2);
    paintSky(c, P, hz, sunX, sunY, false, storm, (def.seed | 0) || 7);
    c.fillStyle = rgba(mix(cl, '#ffffff', 0.3), storm ? 0.08 : 0.2);
    for (i = 0; i < 14; i++) c.fillRect(rnd() * W, rnd() * hz * 0.55, W * (0.08 + rnd() * 0.2), max(1, DPR * (1 + rnd() * 2)));
    if (!storm) {
      grd = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.6);
      grd.addColorStop(0, rgba(P.sun, th === 'arca' ? 0.4 : 0.65)); grd.addColorStop(0.35, rgba(P.sun, 0.2)); grd.addColorStop(1, rgba(P.sun, 0));
      c.fillStyle = grd; c.fillRect(0, 0, W, H);
      c.fillStyle = th === 'arca' ? mix(P.sun, '#b0402a', 0.35) : mix(P.sun, '#ffffff', 0.4);
      c.beginPath(); c.arc(sunX, sunY, sr, 0, TAU); c.fill();
    }
    body = mix(cl, P.skyBottom, 0.35); sh = mix(body, cd, storm ? 0.5 : 0.3); hi = mix(body, '#ffffff', storm ? 0.08 : 0.35);
    if (storm) { body = mix(body, cd, 0.45); hi = mix(hi, cd, 0.4); }
    for (i = 0; i < 6; i++) puffTower(c, rnd() * W, hz, W * (0.05 + rnd() * 0.08), hz * (storm ? 0.25 + rnd() * 0.3 : 0.1 + rnd() * 0.2), body, sh, hi, rnd);
    if (ak > 0 && th !== 'arca' && !(mod('renderPlaces', 'ship') && RB.renderPlaces.ship(c, def, W * 0.36, hz * (0.5 - 0.12 * ak), W * (0.2 + 0.55 * ak), ak, { P: P, mk: mk, c2d: c2d, free: freeCv, rgba: rgba, mix: mix }))) drawArcaSil(c, W * 0.36, hz * (0.5 - 0.12 * ak), W * (0.2 + 0.55 * ak), mix('#2e1c14', P.skyBottom, (1 - ak) * 0.55), (0.35 + 0.5 * ak).toFixed(2), rnd);
    // the sea of clouds: rows of puffs, small and hazy far away, big and bright close by
    c.fillStyle = mix(cl, P.skyBottom, 0.5); c.fillRect(0, hz - 1, W, H - hz + 1);
    for (k = 0; k < 9; k++) {
      u = k / 8; y = hz + (H - hz) * u * u * 0.95; r = H * (0.01 + u * 0.09);
      body = mix(cl, P.skyBottom, round(50 * (1 - u)) / 100); if (storm) body = mix(body, cd, 0.4);
      sh = mix(body, cd, 0.45); hi = mix(body, '#ffffff', storm ? 0.1 : 0.35);
      for (x = -r; x < W + r; x += r * (1.1 + rnd() * 0.5)) {
        var py = y + (rnd() - 0.5) * r * 0.4, pr = r * (0.7 + rnd() * 0.6);
        i = (x + k * 31) | 0;
        c.fillStyle = sh; c.beginPath(); blob(c, x, py + pr * 0.3, pr, pr * 0.95, i); c.fill();
        c.fillStyle = body; c.beginPath(); blob(c, x, py, pr, pr * 0.9, i + 1); c.fill();
        c.fillStyle = hi; bru(c, x - pr * 0.3, py - pr * 0.35, -0.25, pr * 1.1, pr * 0.5, i);
      }
    }
    if (storm) {
      c.fillStyle = rgba(cd, 0.36); c.fillRect(0, 0, W, H);
      c.fillStyle = rgba(shade(cd, -0.3), 0.5);
      for (i = 0; i < 26; i++) { c.beginPath(); c.arc(rnd() * W, rnd() * hz * 0.26, H * (0.05 + rnd() * 0.08), 0, TAU); c.fill(); }
    }
    if (th === 'arca') { c.fillStyle = 'rgba(90,46,24,0.16)'; c.fillRect(0, 0, W, H); }
    S.wisps = [];
    for (i = 0; i < 5; i++) S.wisps.push([rnd() * W, hz * (0.15 + rnd() * 0.6), W * (0.06 + rnd() * 0.1), H * (0.008 + rnd() * 0.01), 4 + rnd() * 10]);
    // foreground cloud deck: a tileable strip of cloud tops, world-anchored under the lowest island (drawCloudDeck)
    var FW = min(2048, max(256, round(W * 1.25))), FH = max(24, round(H * 0.24)), fc, fcl = storm ? mix(cl, cd, 0.4) : cl, n, q, fhi;
    S.fog = mk(FW, FH); S.fogW = FW; S.fogH = FH; S.fogFill = mix(fcl, cd, 0.2); fc = c2d(S.fog); fhi = mix(fcl, '#ffffff', storm ? 0.1 : 0.4);
    if (fc) {
      fc.fillStyle = S.fogFill; fc.fillRect(0, round(FH * 0.58), FW, FH);
      n = max(6, round(FW / (FH * 0.32)));
      for (i = 0; i < n; i++) {
        x = (i + rnd() * 0.6) * FW / n; y = FH * (0.4 + rnd() * 0.12); r = FH * (0.16 + rnd() * 0.18);
        for (q = -1; q <= 1; q++) {
          fc.fillStyle = S.fogFill; fc.beginPath(); fc.arc(x + q * FW, y + r * 0.35, r, 0, TAU); fc.fill();
          fc.fillStyle = fcl; fc.beginPath(); fc.arc(x + q * FW, y, r, 0, TAU); fc.fill();
          fc.fillStyle = fhi; fc.beginPath(); fc.arc(x + q * FW - r * 0.2, y - r * 0.35, r * 0.5, 0, TAU); fc.fill();
        }
      }
    } else S.fog = null;
  }
  function drawWisps(S, camX, ppmRef, vshift) {
    var i, wp, span, x, t = clock;
    ctx.fillStyle = S.cloud; ctx.globalAlpha = 0.26;
    for (i = 0; i < S.wisps.length; i++) {
      wp = S.wisps[i]; span = W + wp[2] * 2;
      x = (wp[0] + t * wp[4] * DPR - camX * ppmRef * 0.012) % span; if (x < 0) x += span;
      span = wp[1] + vshift * 0.01; bru(ctx, x - wp[2] * 2, span, 0.02, wp[2] * 2, wp[3] * 1.3, i + 3); bru(ctx, x - wp[2] * 1.5, span + wp[3], -0.02, wp[2] * 1.7, wp[3] * 0.8, i + 9); bru(ctx, x - wp[2] * 1.7, span - wp[3] * 0.9, 0.01, wp[2] * 0.9, wp[3] * 0.6, i + 17);
    }
    ctx.globalAlpha = 1;
  }
  // theme names other modules might use for the new places fall back to the closest painted theme
  var THEME_ALIAS = { catacomb: 'night', catacombs: 'night', tunnel: 'mine', underground: 'cave', mine: 'mine', grotto: 'cave', hypogeum: 'hypogeum', ipogeo: 'hypogeum', festa: 'night', gozo: 'cliffs', quarry: 'desert',
    airfield: 'desert', wasteland: 'desert', dunes: 'desert', salt: 'coast', beach: 'coast', bay: 'coast', port: 'harbour', docks: 'harbour', fort: 'city',
    village: 'city', town: 'city', ruins: 'temple', tempest: 'storm', sandstorm: 'storm',
    assedio: 'city', futuro: 'night', orologio: 'temple',        // world 4 (backdrop fallback; the real art is js/render-w4.js)
    sky: 'isole', cielo: 'isole', isole_volanti: 'isole', islands: 'isole', cielo_tempesta: 'tempesta', sky_storm: 'tempesta', thunder: 'tempesta', ark: 'arca', fortress: 'arca', arca_ruggine: 'arca' };
  function themeOf(def) {
    var t = def && def.theme;
    if (typeof t === 'string' && THEMES.hasOwnProperty(t)) return t;
    if (typeof t === 'string' && THEME_ALIAS.hasOwnProperty(t)) return THEME_ALIAS[t];
    if (def && (def.sky || def.world === 3)) return def.storm ? 'tempesta' : (+def.arca >= 0.95 ? 'arca' : 'isole');
    return 'coast';
  }
  function sceneTags(def) {
    var s = (String(def.id || '') + ' ' + String(def.place || '') + ' ' + String((def.name && def.name.it) || '')).toLowerCase();
    var gozo = /gozo|victoria|cittadella|citadel|xlendi|ramla|gantija|marsalforn|asri|dwejra|xag|chambray|mgarr|m\u0121arr|nadur|sannat|pinu|comino|qala|gharb|g\u0127arb/.test(s) || def.chapter === 3 || def.chapter === 'III';
    return { gozo: gozo, mosta: !gozo && /mosta|qali|naxxar|mdina|rabat|mtarfa|attard|dingli|buskett|zebbu|\u017cebbu|trip|officina/.test(s),
      fire: !!(def.enemies && def.enemies.length) || !!def.boss || def.kind === 'trip' || !!def.chase };
  }

  // ---- massive set pieces (same layer design space)
  function lFire(x, y, s) {
    if (lPicH('deco/fire_pan', x, y - 3 * s, 19 * s)) { if (lFires && lPass === 0 && lFires.length < 14) lFires.push([x * lK, (y - 4 * s) * lK, max(1, s * lK)]); return; }
    lc.fillStyle = '#e0521a'; lc.beginPath(); lc.moveTo(x - 3 * s, y); lc.lineTo(x - 1.6 * s, y - 6 * s); lc.lineTo(x - 0.3 * s, y - 3.4 * s); lc.lineTo(x + 1.2 * s, y - 9 * s); lc.lineTo(x + 3 * s, y); lc.closePath(); lc.fill();
    lc.fillStyle = '#ffb347'; lc.beginPath(); lc.moveTo(x - 1.8 * s, y); lc.lineTo(x - 0.4 * s, y - 4 * s); lc.lineTo(x + 0.9 * s, y - 5.6 * s); lc.lineTo(x + 1.9 * s, y); lc.closePath(); lc.fill();
    lc.fillStyle = '#ffe9a8'; lc.fillRect(x - 0.7 * s, y - 2.2 * s, 1.5 * s, 2.2 * s);
    if (lFires && lPass === 0 && lFires.length < 14) lFires.push([x * lK, (y - 4 * s) * lK, max(1, s * lK)]);
  }
  function lSmoke(x, y, s) {
    for (var i = 0, h = halo('#4a3448'), r; i < 13; i++) { r = (4 + i * 1.25) * s; lc.globalAlpha = 0.34 - i * 0.02; lc.drawImage(h, x + (i * i * 0.27 + (i % 3 - 1) * 1.6) * s - r * 1.3, y - i * 3.8 * s - r, r * 2.6, r * 2); }      // soft puffs that thin out with the wind
    lc.globalAlpha = 1;
  }
  // raider fort grown into a bastion: scrap palisade, scaffold towers with war banners, fire baskets, portcullis
  function lFort(x, w, h, c) {
    var b = h * 0.2, top = LBY - h, i, px, ph, rust = ['#7d3b1e', '#5c4630', '#6b3a1e', '#3d4046'];
    lSmoke(x + w * 0.24, top - 50, 0.9);
    lBastion(x, w, h, c);
    lRect(x + w * 0.46, LBY - h * 0.42, w * 0.08, h * 0.42, '#1d140e'); lDisc(x + w * 0.5, LBY - h * 0.42, w * 0.04, PI, TAU, '#1d140e');
    for (i = 0; i < 4; i++) lRect(x + w * 0.465 + i * w * 0.02, LBY - h * 0.46, 0.8, h * 0.46, '#4a3a2e');
    for (px = x + b + 2; px < x + w - b - 8; px += 5 + lr() * 4) {
      ph = 6 + lr() * 9; lRect(px, top - 3 - ph, 4.5, ph, pick(rust));
      if (lr() < 0.4) lPoly([px, top - 3 - ph, px + 2.2, top - 9 - ph, px + 4.5, top - 3 - ph], '#c9c2b0');
    }
    for (i = 0; i < 2; i++) {
      px = x + w * (0.24 + i * 0.5);
      lLine([px - 5, top - 3, px - 3, top - 38, px + 3, top - 38, px + 5, top - 3], 1.3, '#3a2a1c'); lLine([px - 4.5, top - 14, px + 3.6, top - 26, px - 3.4, top - 32], 0.9, '#3a2a1c');
      lRect(px - 7, top - 44, 14, 6, '#5c3a22'); lRect(px - 8, top - 46, 16, 2, '#2b2c30');
      lRect(px + 5, top - 62, 0.9, 18, '#2a2a2a'); lPoly([px + 6, top - 62, px + 19, top - 58.5, px + 6, top - 53], '#b3261e'); lRect(px + 6, top - 58.6, 8, 1.3, '#1b1a19');
      lFire(px - 2, top - 44, 0.75);
    }
    lLine([x + w * 0.72, top - 2, x + w * 0.72, top + h * 0.3], 0.7, '#2a1f18'); lRect(x + w * 0.72 - 6, top + h * 0.3, 12, 5, '#6b3a1e'); lRect(x + w * 0.72 - 4, top + h * 0.3 - 3, 7, 3, '#5c4630');
    for (px = x + 6; px < x + w - 6; px += 9) lPoly([px, LBY, px + 2, LBY - 9, px + 4, LBY], '#4a3a2e');
  }
  // colossal war-rig hulk half sunk into the sand
  function lWarRig(x, s) {
    var i, k = '#2b2420', c = '#5c3a26', c2 = '#7d3b1e', wx;
    lc.save(); lc.translate(x, LBY + 3 * s); lc.rotate(-0.05); lc.scale(s, s);
    for (i = 0; i < 5; i++) { wx = 14 + i * 22 + (i > 2 ? 50 : 0); lDisc(wx, -9, 13, 0, TAU, '#17120f'); lDisc(wx, -9, 6, 0, TAU, '#4a3a2e'); lDisc(wx, -9, 2.4, 0, TAU, '#17120f'); }
    lLine([20, -46, 8, -78, 34, -92], 2.4, '#6b3a1e'); lLine([34, -92, 34, -70], 0.8, '#2a1f18'); lRect(31, -70, 6, 5, '#2a1f18');
    lPoly([0, -20, 4, -46, 96, -48, 100, -20], c); lRect(2, -34, 97, 2, shade(c, -0.25)); lRect(4, -47, 92, 2, shade(c, 0.2));
    for (i = 0; i < 7; i++) lRect(8 + i * 13, -44, 1.2, 22, shade(c, -0.3));
    lRect(30, -42, 18, 9, c2); lRect(62, -30, 22, 7, '#3f7d78');
    lRect(40, -58, 20, 11, k); lRect(58, -55, 26, 2.6, k); lDisc(50, -58, 7, PI, TAU, '#3d4046');
    for (i = 0; i < 3; i++) lRect(106 + i * 6, -74 + i * 4, 3.4, 24 - i * 4, '#3d4046');
    lPoly([104, -20, 104, -52, 136, -52, 150, -36, 156, -20], c2); lRect(124, -48, 14, 9, '#1d1611'); lRect(104, -54, 34, 3, k);
    lPoly([156, -22, 172, -4, 172, 0, 150, 0, 150, -20], '#4a4038');
    for (i = 0; i < 3; i++) lPoly([170, -6 - i * 5, 181, -4 - i * 5, 170, -2 - i * 5], '#c9c2b0');
    for (i = 0; i < 8; i++) lPoly([8 + i * 11, -47, 10.5 + i * 11, -55, 13 + i * 11, -47], '#c9c2b0');
    lc.restore();
  }
  // wreck of a freighter, bow in the air, stern under water (y = waterline)
  function lSunk(x, y, s, flip) {
    var i;
    lc.save(); lc.beginPath(); lc.rect(x - 90 * s, y - 130 * s, 180 * s, 130 * s); lc.clip();
    lc.translate(x, y + 6 * s); lc.scale(flip ? -s : s, s); lc.rotate(-0.42);
    lPoly([-60, 0, -66, -16, 52, -16, 66, -26, 58, 0], '#4a2a1c'); lRect(-64, -16, 122, 2.5, '#7d3b1e');
    lRect(-34, -32, 44, 16, '#75685a'); lRect(-26, -42, 20, 10, '#5f554a'); lRect(-14, -62, 8, 22, '#3a2a22'); lRect(-14, -62, 8, 4, '#a8392b');
    lLine([20, -16, 26, -70], 1.6, '#3a2a1c'); lLine([26, -70, 52, -18], 0.7, '#2a1f18'); lLine([26, -60, 40, -56], 1.2, '#3a2a1c');
    for (i = 0; i < 5; i++) lRect(-30 + i * 8, -27, 3.5, 3.5, '#1d1611');
    lRect(-40, -8, 26, 3, '#3f7d78');
    lc.restore();
    lLit(x - 40 * s, y - 0.6, 78 * s, 1.2, 'rgba(255,255,255,0.45)');
  }
  // megalithic temple facade in the manner of the Gozo giants' temple: concave wall of cyclopean blocks, trilithon portal
  function lGgantija(x, s, c) {
    var i, w, h, px = x;
    for (i = 0; i < 11; i++) {
      w = (15 + lr() * 9) * s; h = (26 + lr() * 14 + (5 - abs(i - 5)) * 5) * s;
      lRect(px, LBY - h, w - 1.2 * s, h, shade(c, (lr() - 0.5) * 0.14)); lRect(px, LBY - h, w - 1.2 * s, 1.6 * s, shade(c, 0.22)); lRect(px + w - 3.5 * s, LBY - h, 2.3 * s, h, shade(c, -0.16));
      if (lr() < 0.7) lRect(px + 1, LBY - h - 9 * s, w * 0.85, 8.4 * s, shade(c, 0.05 + (lr() - 0.5) * 0.1));
      if (i === 5) {
        lRect(px - 2 * s, LBY - 40 * s, w + 3 * s, 40 * s, '#20150c');
        lRect(px - 7 * s, LBY - 40 * s, 6 * s, 40 * s, shade(c, 0.03)); lRect(px + w, LBY - 40 * s, 6 * s, 40 * s, shade(c, -0.08));
        lRect(px - 9 * s, LBY - 50 * s, w + 17 * s, 10 * s, shade(c, 0.1)); lRect(px - 9 * s, LBY - 50 * s, w + 17 * s, 1.6 * s, shade(c, 0.26));
      }
      px += w;
    }
    lRect(x - 22 * s, LBY - 10 * s, 16 * s, 10 * s, shade(c, 0.04)); lRect(px + 6 * s, LBY - 7 * s, 20 * s, 7 * s, shade(c, -0.05));
  }
  // the great rotunda: giant dome, columned portico, twin bell towers
  function lMosta(x, s, c) {
    var d = shade(c, -0.1), i;
    lRect(x - 46 * s, LBY - 52 * s, 92 * s, 52 * s, c); lRect(x + 30 * s, LBY - 52 * s, 16 * s, 52 * s, d);
    lc.fillStyle = tz(shade(c, -0.05)); lc.beginPath(); lc.ellipse(x, LBY - 55 * s, 44 * s, 40 * s, 0, PI, TAU); lc.fill();
    for (i = -2; i <= 2; i++) lLine([x + i * 15 * s, LBY - 56 * s, x + i * 5 * s, LBY - 93 * s], 0.9 * s, shade(c, i < 0 ? 0.1 : -0.16));
    lRect(x - 48 * s, LBY - 56 * s, 96 * s, 4 * s, shade(c, 0.14));
    lRect(x - 5 * s, LBY - 104 * s, 10 * s, 10 * s, shade(c, 0.1)); lDisc(x, LBY - 104 * s, 5.5 * s, PI, TAU, d);
    lRect(x - 0.6 * s, LBY - 117 * s, 1.2 * s, 8 * s, '#3a2a1a'); lRect(x - 3 * s, LBY - 114 * s, 6 * s, 1.2 * s, '#3a2a1a');
    lRect(x - 30 * s, LBY - 34 * s, 60 * s, 34 * s, shade(c, 0.08));
    for (i = 0; i < 5; i++) lRect(x - 23 * s + i * 10.6 * s, LBY - 26 * s, 5.4 * s, 26 * s, '#2a1f18');
    for (i = 0; i < 6; i++) { lRect(x - 28.5 * s + i * 10.6 * s, LBY - 33 * s, 4 * s, 33 * s, shade(c, 0.2)); lRect(x - 25.5 * s + i * 10.6 * s, LBY - 33 * s, 1 * s, 33 * s, shade(c, -0.08)); }
    lRect(x - 32 * s, LBY - 37 * s, 64 * s, 4 * s, shade(c, 0.16)); lPoly([x - 33 * s, LBY - 37 * s, x, LBY - 50 * s, x + 33 * s, LBY - 37 * s], shade(c, 0.06));
    lBell(x - 47 * s, 13 * s, 76 * s, shade(c, 0.03)); lBell(x + 34 * s, 13 * s, 76 * s, shade(c, -0.03));
  }
  // fortified hilltop town: curtain walls and angled bastions on a mesa, cathedral and flag above
  function lCitadel(x, s, c) {
    var hill = shade(c, -0.12), wl = shade(c, 0.08), i;
    lPoly([x - 150 * s, LBY, x - 110 * s, LBY - 34 * s, x - 70 * s, LBY - 50 * s, x + 80 * s, LBY - 52 * s, x + 120 * s, LBY - 30 * s, x + 160 * s, LBY], hill);
    for (i = 0; i < 6; i++) lRect(x - 72 * s + i * 20 * s + (i > 2 ? 34 * s : 0), LBY - (88 + lr() * 10) * s, 15 * s, 22 * s, shade(c, (lr() - 0.4) * 0.16));
    lRect(x - 20 * s, LBY - 108 * s, 34 * s, 32 * s, shade(c, 0.14)); lPoly([x - 22 * s, LBY - 108 * s, x - 3 * s, LBY - 120 * s, x + 16 * s, LBY - 108 * s], shade(c, 0.2));
    lRect(x - 7 * s, LBY - 96 * s, 8 * s, 18 * s, '#2a1f18'); lDisc(x - 3 * s, LBY - 96 * s, 4 * s, PI, TAU, '#2a1f18');
    lRect(x + 16 * s, LBY - 122 * s, 9 * s, 46 * s, shade(c, 0.1)); lDisc(x + 20.5 * s, LBY - 122 * s, 4.5 * s, PI, TAU, '#b5452c');
    lRect(x - 50 * s, LBY - 106 * s, 0.9 * s, 28 * s, '#3a3a3a'); lRect(x - 49 * s, LBY - 106 * s, 5 * s, 5 * s, '#efe9dc'); lRect(x - 44 * s, LBY - 106 * s, 5 * s, 5 * s, '#cf142b');
    lPoly([x - 84 * s, LBY - 46 * s, x - 78 * s, LBY - 78 * s, x + 84 * s, LBY - 78 * s, x + 92 * s, LBY - 48 * s], wl);
    for (i = 1; i < 4; i++) lRect(x - 80 * s, LBY - 78 * s + i * 8 * s, 168 * s, 0.9 * s, shade(wl, -0.14));
    lPoly([x - 98 * s, LBY - 42 * s, x - 90 * s, LBY - 70 * s, x - 60 * s, LBY - 70 * s, x - 52 * s, LBY - 46 * s], shade(wl, 0.06));
    lPoly([x + 50 * s, LBY - 48 * s, x + 56 * s, LBY - 72 * s, x + 96 * s, LBY - 72 * s, x + 106 * s, LBY - 42 * s], shade(wl, -0.08));
    lRect(x - 78 * s, LBY - 80 * s, 162 * s, 2.6 * s, shade(wl, 0.2)); lRect(x - 90 * s, LBY - 72 * s, 30 * s, 2.2 * s, shade(wl, 0.22)); lRect(x + 56 * s, LBY - 74 * s, 40 * s, 2.2 * s, shade(wl, 0.1));
  }
  function setPieces(theme, li, P, tags) {
    if (SKY_TH[theme]) return;
    var rock = mix(P.rock, '#d2bd90', 0.55), bc = mix(P.ground, P.rock, 0.3), D = lDW;
    if (li === 0) {
      if (tags.mosta) lMosta(D * 0.34, 0.62, shade(P.far, 0.06));
      if (tags.gozo) lCitadel(D * 0.7, 0.5, shade(P.far, 0.05));
      if (theme === 'harbour' || theme === 'coast' || theme === 'cliffs') {
        lHa = 0.22; lSunk(D * 0.16, LBY + 16, 0.5, false);
        if (theme === 'harbour') lSunk(D * 0.83, LBY + 27, 0.78, true);
      }
      if (theme === 'desert' || theme === 'storm') lFort(D * 0.6, 150, 30, shade(P.far, -0.04));
    } else if (li === 1) {
      if (theme === 'city' || theme === 'night') lFort(D * 0.52, 190, 66, bc);
      if (theme === 'harbour') { lFort(D * 0.08, 170, 58, mix(P.ground, P.mid, 0.4)); lWarRig(D * 0.55, 0.62); }
      if (theme === 'desert' || theme === 'storm') lWarRig(D * 0.22, 0.95);
      if (theme === 'temple') lGgantija(D * 0.42, tags.gozo ? 1.15 : 0.9, rock);
      if (theme === 'cliffs' && tags.gozo) lGgantija(D * 0.1, 0.7, rock);
    }
  }

  // underground backdrop: a dark rock vault instead of the sky, crystal/lamp specks that twinkle (S.stars),
  // and a cached strip of cave ceiling with stalactites (visual only: it lives in screen space, never in the physics)
  function buildUnderSky(S, c, P, rnd, hz) {
    var i, x, y, grd = c.createLinearGradient(0, 0, 0, hz), cols = S.theme === 'cave' ? ['159,243,255', '170,255,120'] : S.theme === 'hypogeum' ? ['255,90,42', '255,170,90'] : ['255,207,122', '255,170,80'];
    grd.addColorStop(0, P.skyTop); grd.addColorStop(1, P.skyBottom);
    c.fillStyle = grd; c.fillRect(0, 0, W, hz + 2);
    for (i = 0; i < 26; i++) {           // strata and cracks in the far vault
      y = rnd() * hz; c.fillStyle = rgba(i % 3 ? P.far : '#000000', 0.18 + rnd() * 0.2);
      c.fillRect(0, y, W, max(1, DPR * (1 + rnd() * 3)));
    }
    for (i = 0; i < 40; i++) {
      x = rnd() * W; y = rnd() * hz * 0.95;
      c.fillStyle = 'rgba(' + cols[i % 2] + ',' + (0.2 + rnd() * 0.5).toFixed(2) + ')'; c.fillRect(x, y, DPR * (rnd() < 0.2 ? 2 : 1), DPR * (rnd() < 0.2 ? 2 : 1));
      if (i < 12) S.stars.push([x, y]);
    }
    S.speck = 'rgb(' + cols[0] + ')';
    // ceiling strip: tileable horizontally (all shapes are drawn at x and x - CW)
    var CW = min(2048, max(256, round(W * 1.25))), CH = max(24, round(H * 0.2)), cc, k, sx0, w, h, base = CH * 0.32, rock = mix(P.rock, '#000000', 0.55), edge = shade(mix(P.rock, P.far, 0.5), -0.2);
    S.ceil = mk(CW, CH); S.cw = CW; cc = c2d(S.ceil);
    if (!cc) { S.ceil = null; return; }
    cc.fillStyle = rock; cc.beginPath(); cc.moveTo(0, 0); cc.lineTo(CW, 0);
    var ph1 = rnd() * TAU, ph2 = rnd() * TAU;
    function edgeY(xx) { return base + CH * 0.07 * sin(xx / CW * TAU * 3 + ph1) + CH * 0.04 * sin(xx / CW * TAU * 8 + ph2); }
    for (x = CW; x >= 0; x -= CW / 64) cc.lineTo(x, edgeY(x));
    cc.closePath(); cc.fill();
    cc.strokeStyle = edge; cc.lineWidth = max(1, 1.5 * DPR); cc.beginPath();
    for (x = 0; x <= CW; x += CW / 64) { if (x === 0) cc.moveTo(x, edgeY(x)); else cc.lineTo(x, edgeY(x)); } cc.stroke();
    for (i = 0; i < 22; i++) {
      sx0 = rnd() * CW; w = (6 + rnd() * 14) * DPR; h = CH * (0.25 + rnd() * 0.6); y = edgeY(sx0) - 2;
      if (y + h > CH - 2) h = CH - 2 - y;
      for (k = 0; k < 2; k++) {
        x = sx0 - k * CW;
        cc.fillStyle = rock; cc.beginPath(); cc.moveTo(x - w / 2, y); cc.lineTo(x + w * 0.08, y + h); cc.lineTo(x + w / 2, y); cc.closePath(); cc.fill();
        cc.fillStyle = edge; cc.fillRect(x - w * 0.18, y, max(1, DPR), h * 0.7);
      }
      if (i < 10) S.tips.push([sx0, y + h]);
    }
    for (i = 0; i < 5; i++) S.drips.push({ on: false, x: 0, y: 0, v: 0, t: 0 });
  }
  function drawCeiling(S, camX, ppmRef) {
    var off = (camX * ppmRef * 0.4) % S.cw, i, d, tp, X, u = max(1, DPR), dt = frameDt;
    if (off < 0) off += S.cw;
    off = round(off);
    ctx.drawImage(S.ceil, -off, 0);
    if (S.cw - off < W) ctx.drawImage(S.ceil, S.cw - off, 0);
    // water drips from the stalactite tips (screen space, a handful of rects)
    ctx.fillStyle = S.theme === 'hypogeum' ? '#ffb090' : '#bfefff';
    for (i = 0; i < S.drips.length; i++) {
      d = S.drips[i];
      if (!d.on) {
        if (dt > 0 && S.tips.length && Math.random() < dt * 0.5) { tp = S.tips[(Math.random() * S.tips.length) | 0]; d.on = true; d.x = tp[0]; d.y = tp[1]; d.v = 0; d.t = 0; }
        continue;
      }
      d.t += dt;
      if (d.t > 0.7) { d.v += H * 2.2 * dt; d.y += d.v * dt; }
      X = d.x - off; if (X < -4) X += S.cw;
      ctx.globalAlpha = d.t < 0.7 ? 0.35 + d.t * 0.6 : 0.7;
      ctx.fillRect(X - u, d.y, 2 * u, (d.t > 0.7 ? 5 : 2.5) * u);
      if (d.y > H * 0.9) d.on = false;
    }
    ctx.globalAlpha = 1;
  }

  var scenes = {};
  function getScene(def, hzFrac, band) {
    var key = (def.id || def.theme || 'x') + '|' + (def.seed | 0) + '|' + W + 'x' + H + '|' + hzFrac + '|' + band, s = scenes[key], k, old = null, n = 0;
    if (s && s.late && frameNo % 12 === 0 && RB.renderPlaces.ready(def)) { freeScene(s); delete scenes[key]; s = null; }      // the pictures of the place came after the first frame
    if (s) { s.used = frameNo; return s; }
    for (k in scenes) { n++; if (!old || scenes[k].used < scenes[old].used) old = k; }
    if (n >= 2 && old) { freeScene(scenes[old]); delete scenes[old]; }
    artFor = 'scene'; try { s = scenes[key] = buildScene(def, hzFrac, band); } finally { artFor = null; } s.used = frameNo;
    return s;
  }
  function freeScene(S) {
    if (!S) return;
    if (S.dust && S.dust.free) S.dust.free(); S.dust = null; freeCv(S.sky); freeCv(S.haze); freeCv(S.rays); freeCv(S.ceil); freeCv(S.fog); freeCv(S.veil); S.veil = null; S.sky = S.haze = S.rays = S.ceil = S.fog = null;
    for (var i = 0; S.layers && i < S.layers.length; i++) { freeCv(S.layers[i].cv); if (S.layers[i].more) freeCv(S.layers[i].more); S.layers[i].cv = S.layers[i].more = null; }
    S.layers = [];
  }
  function dropScenes() { for (var k in scenes) freeScene(scenes[k]); scenes = {}; }
  // brushed sky: broad strokes in the colours of the hour that sweep around the sun, a warm hard-edged glow around it
  function paintSky(c, P, hz, sunX, sunY, night, storm, seed) {
    var i, n = night ? 190 : 260, k, x, y, u, col, a, w0 = W * 0.13, dx, dy, d;
    c.save(); c.beginPath(); c.rect(0, 0, W, hz + 2); c.clip();
    for (i = 0; i < n; i++) {
      k = seed * 3 + i; x = (hash(k, 31) * 1.2 - 0.15) * W; u = hash(k, 32); y = u * hz * 1.04; col = u < 0.6 ? mix(P.skyTop, P.skyBottom, u / 0.6 * 0.62) : mix(P.skyTop, P.skyBottom, 0.62 + (u - 0.6) / 0.4 * 0.38);
      a = hash(k, 33); col = a < 0.36 ? shade(col, 0.1) : a < 0.6 ? mix(col, night ? '#3a1c4a' : '#a85a5a', 0.16) : a < 0.8 ? mix(col, P.skyBottom, 0.3) : mix(col, P.skyTop, 0.35);
      dx = x - sunX; dy = y - sunY; d = sqrt(dx * dx + dy * dy) + 1;
      c.fillStyle = col; c.globalAlpha = 0.42 * (0.5 + hash(k, 34) * 0.5);
      bru(c, x, y, clamp(dx * dy / (d * d), -0.5, 0.5) * 0.5 * min(1, H * 0.8 / d) + (hash(k, 35) - 0.5) * 0.12, w0 * (0.6 + hash(k, 36) * 1.3), H * (0.014 + 0.03 * hash(k, 37)), k);
    }
    if (!storm) for (i = 0; i < (night ? 14 : 34); i++) {      // strokes of sunlight in rings around the disc
      k = seed + i * 5; a = hash(k, 41) * TAU; d = H * (0.1 + 0.34 * hash(k, 42)) * (night ? 0.6 : 1);
      c.fillStyle = mix(P.sun, '#fff4da', 0.2); c.globalAlpha = (night ? 0.07 : 0.2) * (1 - d / (H * 0.5));
      bru(c, sunX + cos(a) * d, sunY + sin(a) * d * 0.8, a + PI / 2, d * (0.5 + hash(k, 43) * 0.5), H * 0.022, k);
    }
    c.restore(); c.globalAlpha = 1;
  }
  // a finished parallax strip gets its brushwork: sun-side lights, plum shades, some hazy strokes low down (wraps around)
  function paintStrip(c, w, h, P, night, seed, ha, dark) {
    var i, k, q, a, x, y, len, wd, u = h / 300, n = min(420, w * h / (u * u * 330) | 0);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop';
    for (i = 0; i < n; i++) {
      k = seed + i * 3; a = i % 5; x = hash(k, 51) * w; y = hash(k, 52) * h; len = u * (12 + 34 * hash(k, 53)); wd = u * (3 + 7 * hash(k, 54));
      c.fillStyle = a < 2 ? mix(P.sun, '#fff4da', 0.2) : a < 4 ? (night ? '#0c2636' : '#4a2140') : P.skyBottom; c.globalAlpha = (a < 2 ? (dark ? 0.04 : 0.17) : a < 4 ? 0.17 : dark ? 0.08 : 0.2) * (1 - ha * 0.55);
      q = a === 4 ? 0.03 : 1.2 + (hash(k, 55) - 0.5) * 1.1;
      bru(c, x, y, q, len * (a === 4 ? 2 : 1), wd, k); if (x + len * 2 > w) bru(c, x - w, y, q, len * (a === 4 ? 2 : 1), wd, k);
    }
    c.restore();
  }
  // one heaped cloud (screen px): lobes over a flat base; body, shaded belly, sunlit crown
  function heapCloud(c, x, y, r, hi, lo, a, sunX, rnd) {
    var pic = wart(WART.cloud[rnd() * 4 | 0]), tc;
    if (pic) {
      u = r * (5.5 + rnd() * 5); rr = u * pic.h / pic.w; tc = tinted(pic, min(u, pic.img.naturalWidth), min(rr, pic.img.naturalHeight), mix(hi, '#ffffff', 0.35), lo, 0.12);
      if (tc) { c.save(); c.globalAlpha = min(1, a * 1.15); c.translate(x, y); if (sunX > x) c.scale(-1, 1); c.drawImage(tc, -u / 2, -rr * 0.9, u, rr); c.restore(); freeCv(tc); return; }
    }
    var n = 5 + (rnd() * 4 | 0), i, L2 = [], w = 0, u, rr, dir = sunX > x ? 1 : -1, pass, top = 0;
    for (i = 0; i < n; i++) { u = i / (n - 1); rr = r * (0.45 + 0.75 * sin(PI * (0.12 + u * 0.76))) * (0.75 + rnd() * 0.5); w += rr * 0.85; L2.push([w, rr]); w += rr * 0.35; top = max(top, rr); }
    c.save(); c.globalAlpha = a;
    for (pass = 0; pass < 4; pass++) {          // angular masses: plum belly, body, light, a few bright dabs on the sun's side
      c.fillStyle = pass === 0 ? mix(lo, hi, 0.28) : pass === 1 ? mix(lo, hi, 0.62) : pass === 2 ? hi : shade(hi, 0.4);
      for (i = 0; i < n; i++) {
        rr = L2[i][1]; u = x - w / 2 + L2[i][0];
        if (pass < 2) { c.beginPath(); blob(c, u + dir * rr * pass * 0.2, y - rr * (0.42 + pass * 0.22), rr * (1.1 - pass * 0.16), rr * (0.72 - pass * 0.14), i * 3 + pass + (x | 0)); c.fill(); }
        else if (pass === 2) { c.beginPath(); blob(c, u + dir * rr * 0.26, y - rr * 0.78, rr * 0.72, rr * 0.4, i * 5 + (y | 0)); c.fill(); bru(c, u - dir * rr * 0.5, y - rr * 0.72, dir > 0 ? -0.3 : PI + 0.3, rr * 1.15, rr * 0.42, i + (x | 0)); bru(c, u - dir * rr * 0.1, y - rr * 0.4, dir > 0 ? -0.15 : PI + 0.15, rr * 1.1, rr * 0.24, i + 5); }
        else if (rnd() < 0.6) bru(c, u + dir * rr * 0.1, y - rr * 0.98, dir > 0 ? 0.25 : PI - 0.25, rr * 0.8, rr * 0.16, i + 9);
      }
    }
    c.fillStyle = mix(lo, hi, 0.45); c.globalAlpha = a * 0.55;
    for (i = 0; i < 4; i++) bru(c, x - w * (0.75 - i * 0.2), y - r * 0.05 + i * r * 0.07, (rnd() - 0.5) * 0.04, w * (0.7 + rnd() * 0.5), r * 0.16, i + (y | 0));
    c.restore();
  }
  function buildScene(def, hzFrac, band) {
    var P = palOf(def), theme = themeOf(def), night = theme === 'night', storm = theme === 'storm', tags = sceneTags(def), under = !!UNDER_TH[theme],
      seed = (def.seed | 0) || 7, hz = round(H * hzFrac), i, rnd = rng(seed * 13 + 77);
    var skyT = !!SKY_TH[theme];
    var S = { band: band * H, P: P, theme: theme, night: night, storm: storm, hot: theme === 'desert' || theme === 'storm' || theme === 'temple', rays: null,
      hz: hz, sky: mk(W, H), layers: [], haze: mk(4, 64), stars: [], glints: [],
      sunX: W * 0.24, sunY: night ? H * 0.16 : hz - H * 0.09, sea: !!P.sea, under: under, ceil: null, cw: 0, tips: [], drips: [] };
    var c = c2d(S.sky), grd, sr = min(W, H) * (night ? 0.05 : 0.085), sunX = S.sunX, sunY = S.sunY;
    if (!c) return S;
    grd = c.createLinearGradient(0, 0, 0, hz);
    grd.addColorStop(0, P.skyTop); grd.addColorStop(0.6, mix(P.skyTop, P.skyBottom, 0.62)); grd.addColorStop(1, P.skyBottom);
    c.fillStyle = grd; c.fillRect(0, 0, W, hz + 2);
    if (!under && !skyT) paintSky(c, P, hz, sunX, sunY, night, storm, seed);
    if (skyT) { S.sky3 = true; buildSkySky(S, c, P, rnd, hz, def); }
    else if (under) buildUnderSky(S, c, P, rnd, hz);
    else if (night) {
      for (i = 0; i < 150; i++) {
        var stx = rnd() * W, sty = rnd() * hz * 0.85, ss = (rnd() < 0.15 ? 2 : 1) * DPR, sa = 0.25 + rnd() * 0.65, sk = hash(i, 44);
        // dabs of light, some warm and some cool; the big ones have a soft glow and a short cross of brush strokes
        c.save(); c.translate(stx, sty); c.rotate(sk * 3); c.globalAlpha = sa; c.fillStyle = sk < 0.25 ? '#ffd9a0' : sk < 0.5 ? '#c8d8ff' : '#fff4dc'; c.beginPath(); c.ellipse(0, 0, ss * 0.75, ss * 0.5, 0, 0, TAU); c.fill();
        if (ss > DPR * 1.5) { c.rotate(-sk * 3 + 0.2); c.globalAlpha = sa * 0.45; for (var sj = 0; sj < 2; sj++) { c.beginPath(); c.ellipse(0, 0, ss * (sj ? 1.5 : 2.4), ss * 0.16, sj * 1.57, 0, TAU); c.fill(); } c.globalAlpha = sa * 0.35; c.drawImage(glowSprite(4), -ss * 3, -ss * 3, ss * 6, ss * 6); }
        c.restore();
        if (i < 10) S.stars.push([stx, sty]);
      }
    }
    if (!under && !skyT) {
    grd = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * (night ? 0.3 : 0.6));
    grd.addColorStop(0, rgba(P.sun, night ? 0.35 : 0.6)); grd.addColorStop(0.35, rgba(P.sun, night ? 0.1 : 0.22)); grd.addColorStop(1, rgba(P.sun, 0));
    c.fillStyle = grd; c.fillRect(0, 0, W, hz + 2);
    c.fillStyle = storm ? mix(P.sun, P.skyBottom, 0.5) : mix(P.sun, '#ffffff', 0.35);
    c.beginPath(); c.arc(sunX, sunY, sr, 0, TAU); c.fill();
    if (night) { c.fillStyle = mix(P.skyTop, P.skyBottom, 0.2); c.beginPath(); c.arc(sunX + sr * 0.45, sunY - sr * 0.2, sr * 0.85, 0, TAU); c.fill(); }
    else {
      c.fillStyle = mix(P.skyBottom, P.sun, 0.3);
      for (i = 0; i < 4; i++) c.fillRect(sunX - sr - 2, sunY + sr * (0.12 + i * 0.22), sr * 2 + 4, sr * (0.05 + i * 0.035));
    }
    // clouds: long thin veils high up, chunky heaps with a flat base, lit from the sun's side
    var clHi = mix(P.skyBottom, '#ffffff', night ? 0.08 : storm ? 0.15 : 0.5), clLo = mix(mix(P.skyTop, P.skyBottom, 0.5), night ? '#0a0818' : '#6a4a5a', 0.3);
    for (i = 0; i < 5; i++) {
      var vx = rnd() * W, vy = H * 0.04 + rnd() * hz * 0.4, vw = W * (0.16 + rnd() * 0.26), vh = max(2, H * 0.007 * (0.7 + rnd()));
      c.fillStyle = rgba(clHi, night ? 0.1 : 0.24);
      for (var v2 = 0; v2 < 3; v2++) { c.beginPath(); c.ellipse(vx + (rnd() - 0.5) * vw * 0.6, vy + v2 * vh * 1.3, vw * (0.5 - v2 * 0.1), vh * (1 - v2 * 0.2), 0, 0, TAU); c.fill(); }
    }
    for (i = 0; i < 6; i++) heapCloud(c, (i + 0.15 + rnd() * 0.7) * W / 6, H * 0.13 + rnd() * hz * 0.5, H * (0.028 + rnd() * 0.04) * (portrait ? 0.7 : 1), clHi, clLo, night ? 0.34 : 0.8, sunX, rnd);
    // warm bloom in front of the clouds around the sun
    if (!night) { c.globalCompositeOperation = 'lighter'; grd = c.createRadialGradient(sunX, sunY, sr * 0.5, sunX, sunY, sr * 4.5); grd.addColorStop(0, rgba(P.sun, storm ? 0.14 : 0.3)); grd.addColorStop(0.35, rgba(P.sun, 0.1)); grd.addColorStop(1, rgba(P.sun, 0)); c.fillStyle = grd; c.fillRect(0, 0, W, hz + 2); c.globalCompositeOperation = 'source-over'; }
    }
    // below the horizon: sea or hazy land (world 3: the cloud sea was painted by buildSkySky)
    if (!skyT) {
    grd = c.createLinearGradient(0, hz, 0, H);
    if (P.sea) { grd.addColorStop(0, mix(P.sea, P.skyBottom, 0.45)); grd.addColorStop(0.12, P.sea); grd.addColorStop(1, mix(P.sea, '#04121f', 0.65)); }
    else { grd.addColorStop(0, mix(P.far, P.skyBottom, 0.6)); grd.addColorStop(1, mix(P.far, P.ground, 0.5)); }
    c.fillStyle = grd; c.fillRect(0, hz, W, H - hz);
    if (P.sea) {
      c.fillStyle = rgba(mix(P.sun, '#ffffff', 0.4), 0.55); c.fillRect(0, hz, W, max(1, DPR));
      for (i = 0; i < 30; i++) {
        var gy = hz + 2 + i * i * 0.35 * DPR + rnd() * 3, gw = (6 + i * 3.2) * DPR * (0.5 + rnd());
        if (gy > H) break;
        c.fillStyle = rgba(P.sun, 0.5 - i * 0.012); c.fillRect(sunX - gw / 2 + (rnd() - 0.5) * i * 3 * DPR, gy, gw, max(1, DPR * (1 + i * 0.05)));
      }
      for (i = 0; i < 9; i++) S.glints.push([rnd() * W, hz + H * 0.01 + rnd() * H * 0.1, (20 + rnd() * 50) * DPR, rnd() * 6]);
    }
    }
    if (storm) { c.fillStyle = rgba(mix(P.ground, '#5a2e12', 0.4), 0.28); c.fillRect(0, 0, W, H); }
    // haze strip
    var hc = c2d(S.haze);
    if (hc) {
      grd = hc.createLinearGradient(0, 0, 0, 64);
      grd.addColorStop(0, rgba(P.skyBottom, 0)); grd.addColorStop(0.7, rgba(P.skyBottom, storm ? 0.75 : 0.5)); grd.addColorStop(1, rgba(P.skyBottom, 0.25));
      hc.fillStyle = grd; hc.fillRect(0, 0, 4, 64);
    }
    // parallax layers
    var LH = max(60, round(min(H * 0.42, W * 0.55))), k = LH / 300, LW = min(4096, round(max(1.6 * W, 4.5 * LH))), DWu = LW / k,
      specs, pass, spec, can, lcx, fires;
    lAmb = ambient(theme, night, under, P);
    if (skyT) { var skp = skyPal(def, P); lSky.cloud = skp.cloud; lSky.cloudDark = skp.cloudDark; }
    specs = THEMES[theme](P);
    // js/render-places.js: painted strips of a place of its own; null (not known, picture not there yet) = the strips below
    if (mod('renderPlaces', 'build') && RB.renderPlaces.has(def.id)) {
      var plc = null; try { plc = RB.renderPlaces.build(def, { W: W, H: H, hz: hz, band: S.band, P: P, under: under, night: night, storm: storm, mk: mk, c2d: c2d, free: freeCv, rgba: rgba, mix: mix, shade: shade }); } catch (e) { modErr('renderPlaces', 'build', e); }
      if (plc) { S.layers = plc.layers; S.ease = plc.ease; S.dust = plc.dust; if (under) { freeCv(S.ceil); S.ceil = plc.ceil; S.tips = []; if (plc.ceil) S.cw = plc.ceil.width; } specs = []; } else S.late = !!mod('renderPlaces', 'build');
    }
    for (i = 0; i < specs.length; i++) {
      spec = specs[i]; can = mk(LW, LH); lcx = c2d(can);
      if (!lcx) continue;
      fires = [];
      for (pass = -1; pass <= 1; pass++) {
        lcx.setTransform(k, 0, 0, k, pass * LW, 0);
        lc = lcx; lr = rng(seed * 31 + i * 977 + 5); LBY = spec.by || 300; lHa = spec.ha || 0; lHz = P.skyBottom; lNight = night; lDW = DWu;
        lK = k; lPass = pass; lFires = fires;
        lc.lineCap = 'butt'; lc.lineJoin = 'round'; lc.globalAlpha = 1;
        spec.paint();
        lHa = spec.ha || 0; lc.globalAlpha = 1;
        try { setPieces(theme, i, P, tags); } catch (e) { /* a set piece must never cost the whole backdrop */ }
      }
      paintStrip(lcx, LW, LH, P, night, seed + i * 41, spec.ha || 0, under);
      lcx.setTransform(1, 0, 0, 1, 0, 0);
      S.layers.push({ cv: can, w: LW, h: LH, f: spec.f, off: spec.off || 0, byPx: (spec.by || 300) * k, fires: fires, below: spec.below ? mix(spec.below, P.skyBottom, spec.ha || 0) : null });
    }
    lc = null; lFires = null; dropTinted();
    // sun shafts: a quarter-resolution fan of soft beams, blended additively every frame
    if (!night && !storm && !under && (!skyT || theme === 'isole')) {
      var rw = max(8, round(W / 4)), rh = max(8, round(H / 4)), rc, a0, wd, len = rh * 1.7, qx = sunX / 4, qy = sunY / 4;
      S.rays = mk(rw, rh); rc = c2d(S.rays);
      if (rc) {
        for (i = 0; i < 7; i++) {
          a0 = PI * (0.17 + i * 0.108 + (rnd() - 0.5) * 0.04); wd = 0.02 + rnd() * 0.035;
          grd = rc.createLinearGradient(qx, qy, qx + cos(a0) * len, qy + sin(a0) * len);
          grd.addColorStop(0, rgba(P.sun, 0)); grd.addColorStop(0.1, rgba(P.sun, 0.17)); grd.addColorStop(1, rgba(P.sun, 0));
          rc.fillStyle = grd; rc.beginPath(); rc.moveTo(qx, qy);
          rc.lineTo(qx + cos(a0 - wd) * len, qy + sin(a0 - wd) * len); rc.lineTo(qx + cos(a0 + wd) * len, qy + sin(a0 + wd) * len); rc.closePath(); rc.fill();
        }
      } else S.rays = null;
    }
    return S;
  }

  // ---- sky effects: storm lightning, festa fireworks on night levels
  var bolt = { t0: -9, next: 0, pts: [], br: [], f: 0, on: false };
  var fw = [{ t0: -9, x: 0, y: 0, r: 1, c: '#fff', seed: 0 }, { t0: -9, x: 0, y: 0, r: 1, c: '#fff', seed: 0 }, { t0: -9, x: 0, y: 0, r: 1, c: '#fff', seed: 0 }], fwI = 0, fwNext = 0;
  var FWC = ['#ff4a3a', '#fff1d0', '#ffcf4a', '#6dff9a', '#62f1ff', '#ff7ad1'];
  function strike(S) {
    var x = W * (0.1 + Math.random() * 0.8), y = 0, i, n = 9, bx, by;
    bolt.t0 = clock; bolt.next = clock + 2.2 + Math.random() * 7; bolt.f = 1;
    bolt.pts.length = 0; bolt.br.length = 0; bolt.pts.push(x, 0);
    for (i = 0; i < n; i++) {
      x += (Math.random() - 0.5) * W * 0.07; y += S.hz * (0.55 + Math.random() * 0.45) / n; bolt.pts.push(x, y);
      if (i === 3 || i === 5) { bx = x + (Math.random() - 0.5) * W * 0.16; by = y + S.hz * 0.12; bolt.br.push(x, y, (x + bx) / 2 + W * 0.01, (y + by) / 2 - S.hz * 0.02, bx, by); }
    }
    try { if (RB.bus && RB.bus.emit) RB.bus.emit('thunder', {}); } catch (e) { /* optional */ }
  }
  function skyFx(S) {
    var t = clock, i, j, b, tt, e, a, v, u = max(1, DPR);
    if (bolt.on) {
      if (t > bolt.next) { if (bolt.next === 0) bolt.next = t + 1 + Math.random() * 3; else strike(S); }
      tt = t - bolt.t0;
      if (tt >= 0 && tt < 0.3 && bolt.pts.length > 3) {
        if (tt > 0.11 && tt < 0.14) bolt.f = max(bolt.f, 0.75);
        a = (tt < 0.06 || (tt > 0.11 && tt < 0.2)) ? 1 : 0.22;
        ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
        for (j = 0; j < 2; j++) {
          ctx.globalAlpha = j ? a : a * 0.25; ctx.strokeStyle = j ? '#f4f8ff' : '#9fc4ff'; ctx.lineWidth = (j ? 2 : 9) * u;
          ctx.beginPath(); ctx.moveTo(bolt.pts[0], bolt.pts[1]);
          for (i = 2; i < bolt.pts.length; i += 2) ctx.lineTo(bolt.pts[i], bolt.pts[i + 1]);
          for (i = 0; i < bolt.br.length; i += 6) { ctx.moveTo(bolt.br[i], bolt.br[i + 1]); ctx.lineTo(bolt.br[i + 2], bolt.br[i + 3]); ctx.lineTo(bolt.br[i + 4], bolt.br[i + 5]); }
          ctx.stroke();
        }
        ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      }
    }
    if (S.night && !bolt.on && mode === 'play') {
      if (t > fwNext) {
        b = fw[fwI]; fwI = (fwI + 1) % fw.length;
        b.t0 = t; b.x = W * (0.1 + Math.random() * 0.8); b.y = S.hz * (0.16 + Math.random() * 0.42); b.c = FWC[(Math.random() * FWC.length) | 0];
        b.seed = (Math.random() * 1000) | 0; b.r = min(W, H) * (0.09 + Math.random() * 0.09);
        fwNext = t + (Math.random() < 0.35 ? 0.25 + Math.random() * 0.3 : 1.3 + Math.random() * 2.8);
      }
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < fw.length; i++) {
        b = fw[i]; tt = t - b.t0;
        if (tt < 0 || tt > 2.1) continue;
        if (tt < 0.55) { ctx.globalAlpha = 0.8; ctx.fillStyle = '#ffe9a8'; ctx.fillRect(b.x - u, S.hz - (S.hz - b.y) * (tt / 0.55), 2 * u, (3 + 9 * (1 - tt / 0.55)) * u); continue; }
        tt -= 0.55; e = 1 - Math.exp(-3.2 * tt);
        if (tt < 0.14) { ctx.globalAlpha = (0.14 - tt) / 0.14 * 0.45; ctx.fillStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.55, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = clamp(1 - tt / 1.5, 0, 1); ctx.fillStyle = b.c;
        for (j = 0; j < 22; j++) {
          a = j / 22 * TAU + hash(j, b.seed) * 0.25; v = b.r * (0.55 + 0.45 * hash(j, b.seed + 7)) * e;
          ctx.fillRect(b.x + cos(a) * v - u, b.y + sin(a) * v + tt * tt * b.r * 0.22 - u, 2.4 * u, 2.4 * u);
        }
        ctx.fillStyle = '#fff6dc';
        for (j = 0; j < 9; j++) { a = j / 9 * TAU + b.seed; v = b.r * 0.42 * e; ctx.fillRect(b.x + cos(a) * v - u, b.y + sin(a) * v + tt * tt * b.r * 0.22 - u, 2 * u, 2 * u); }
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
  }

  // the empty rows above a strip cost as much as painted ones: they are looked up once (coarse copy) and left out
  function stripTop(l) {
    var h = l.cv.height, n = max(8, ceil(h / 8)), c = mk(48, n), q = c2d(c), d, i, top = 0;
    try { q.drawImage(l.cv, 0, 0, 48, n); d = q.getImageData(0, 0, 48, n).data; for (i = 3; i < d.length && !d[i]; i += 4) { /* clear */ } top = max(0, floor((i / 4 | 0) / 48) - 2) * floor(h / n); } catch (e) { top = 0; }
    freeCv(c); return min(top, h - 2);
  }
  function drawStrip(l, off, y) {
    var t = l.top, a, h = l.cv.height, w = l.cv.width; if (t === undefined) t = l.top = stripTop(l);
    if (y + h > H) h = max(t + 1, H - y); h -= t;
    a = min(w - off, W); if (a > 0) ctx.drawImage(l.cv, off, t, a, h, 0, y + t, a, h);
    if (l.w - off < W) { a = min(w, W - l.w + off); ctx.drawImage(l.cv, 0, t, a, h, l.w - off - (RX === 1 ? 0 : 1), y + t, a, h); }
  }
  function drawScene(S, camX, ppmRef, vshift) {
    var i, l, off, y, t = clock, hz = S.hz;
    ctx.drawImage(S.sky, 0, 0);
    if (!S.night && !S.under && mode === 'play') {               // bad weather pulls a veil over the sun and its glow
      var sl = 1 - sunLeft();
      if (sl > 0.03) { off = H * 0.42; if (!S.veil) { S.veil = mk(64, 64); var vc = c2d(S.veil), vg; if (vc) { vg = vc.createRadialGradient(32, 32, 4, 32, 32, 32); l = mix(S.P.skyTop, S.P.skyBottom, 0.75); vg.addColorStop(0, rgba(l, 0.92)); vg.addColorStop(0.4, rgba(l, 0.7)); vg.addColorStop(1, rgba(l, 0)); vc.fillStyle = vg; vc.fillRect(0, 0, 64, 64); } }
        ctx.globalAlpha = sl; ctx.drawImage(S.veil, S.sunX - off, S.sunY - off, 2 * off, 2 * off); ctx.globalAlpha = 1; }
    }
    if (S.night || S.under) {
      for (i = 0; i < S.stars.length; i++) {
        ctx.globalAlpha = 0.35 + 0.65 * abs(sin(t * (1.3 + i * 0.37) + i));
        if (!S.under) { ctx.drawImage(halo('#fff6dc'), S.stars[i][0] - 5 * DPR, S.stars[i][1] - 5 * DPR, 10 * DPR, 10 * DPR); ctx.drawImage(halo('#ffffff'), S.stars[i][0] - 2 * DPR, S.stars[i][1] - 2 * DPR, 4 * DPR, 4 * DPR); continue; }
        ctx.fillStyle = S.speck; ctx.fillRect(S.stars[i][0] - DPR, S.stars[i][1] - DPR, 3 * DPR, 3 * DPR);
      }
      ctx.globalAlpha = 1;
    }
    if (S.sea) {
      ctx.fillStyle = rgba(S.P.sun, 0.9);
      for (i = 0; i < S.glints.length; i++) {
        var gl = S.glints[i];
        ctx.globalAlpha = 0.1 + 0.22 * abs(sin(t * 1.4 + gl[3]));
        ctx.fillRect(gl[0] + sin(t * 0.5 + gl[3]) * 10 * DPR, gl[1] + vshift * 0.02, gl[2] * (0.6 + 0.4 * sin(t * 0.9 + gl[3] * 2)), max(1, DPR));
      }
      ctx.globalAlpha = 1;
    }
    if (S.wisps) drawWisps(S, camX, ppmRef, vshift);
    skyFx(S);
    for (i = 0; i < S.layers.length; i++) {
      l = S.layers[i];
      off = (camX * ppmRef * l.f) % l.w; if (off < 0) off += l.w; off = round(off);
      y = round(hz + l.off * S.band - l.byPx + vshift * l.f);
      // a strip with nothing painted under its ground line (the far coast over the sea) must never lift off the
      // horizon of the sky canvas, or a band of sky would show under its bastions and boats
      if (!l.below && y < hz + l.off * S.band - l.byPx) y = round(hz + l.off * S.band - l.byPx);
      drawStrip(l, off, y);
      if (l.fires && l.fires.length) {
        // painted fires flicker: two soft additive glows each
        ctx.globalCompositeOperation = 'lighter';
        for (var fi = 0; fi < l.fires.length; fi++) {
          var fr = l.fires[fi], fx = fr[0] - off, fk;
          if (fx < -60) fx += l.w;
          if (fx < -60 || fx > W + 60) continue;
          fk = 0.6 + 0.4 * sin(t * 11 + fr[0]) * sin(t * 7.3 + fr[1]);
          var gs = glowSprite(0), gr = fr[2] * (12 + 3 * fk); ctx.globalAlpha = 0.34 + 0.22 * fk; ctx.drawImage(gs, fx - gr, y + fr[1] - gr, 2 * gr, 2 * gr);
          gr = fr[2] * (4.2 + 1.2 * fk); ctx.globalAlpha = 0.4 + 0.3 * fk; ctx.drawImage(glowSprite(4), fx - gr, y + fr[1] - fr[2] * fk - gr, 2 * gr, 2 * gr);
        }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      if (l.below && y + l.h < H) { ctx.fillStyle = l.below; ctx.fillRect(0, y + l.h - 1, W, H - (y + l.h) + 1); }
      if (l.more && y + l.h < H) for (var mk0 = 0, my = y + l.h - 0.6 * l.step; my < H; mk0++, my += l.step) {      // the sea of clouds goes on (js/render-places.js), nearer rows move a little faster
        off = round((((camX * ppmRef * (l.f + 0.03 * (mk0 + 1)) + (mk0 + 1) * 0.37 * l.w) % l.w) + l.w) % l.w); ctx.drawImage(l.more, -off, round(my)); if (l.w - off < W) ctx.drawImage(l.more, l.w - off, round(my));
      }
      if (i === 0) {
        ctx.drawImage(S.haze, 0, hz - H * 0.15, W, H * 0.17);
        // heat shimmer: wavering mirage strips over the horizon
        ctx.fillStyle = rgba(S.P.skyBottom, 1);
        for (var q = 0, nq = S.hot ? 9 : 5; q < nq; q++) {
          ctx.globalAlpha = (S.hot ? 0.09 : 0.06) + 0.05 * sin(t * 2.2 + q * 1.7);
          ctx.fillRect(((q * 0.23 + 0.05 * sin(t * 0.6 + q)) * W) % W, hz - (3 + q * 5) * DPR + sin(t * 3 + q * 2.1) * 2 * DPR, W * 0.3, max(1, 1.5 * DPR));
        }
        ctx.globalAlpha = 1;
      } else if (i === 1) { ctx.globalAlpha = 0.4; ctx.drawImage(S.haze, 0, hz + S.band * 0.65 - H * 0.12, W, H * 0.13); ctx.globalAlpha = 1; }
    }
    if (S.ceil) drawCeiling(S, camX, ppmRef);
    if (S.storm) {
      ctx.fillStyle = rgba(mix(S.P.groundTop, '#ffffff', 0.2), 1);
      for (i = 0; i < 16; i++) {
        var sp = 0.5 + hash(i, 3) * 0.9, px = ((hash(i, 7) + t * sp) % 1.2) * W * 1.2 - W * 0.2;
        ctx.globalAlpha = 0.07 + hash(i, 11) * 0.1;
        ctx.fillRect(W - px, hash(i, 5) * H * 0.9 + sin(t * 2 + i) * 6 * DPR, (60 + hash(i, 13) * 160) * DPR, max(1, DPR * (1 + hash(i, 17))));
      }
      ctx.globalAlpha = 1;
    }
  }

  // ------------------------------------------------------------------ deco + object sprites (metres, y up, origin = anchor)
  function pBalcony(col, wall) {
    var i;
    B(-2.2, 0, 4.4, 7, wall); Bf(1.75, 0, 0.45, 7, shade(wall, -0.1)); B(-2.35, 6.9, 4.7, 0.3, shade(wall, 0.14));
    Bf(-0.55, 0, 1.1, 2.1, shade(col, -0.2)); g.fillStyle = shade(col, -0.2); g.beginPath(); g.arc(0, 2.1, 0.55, 0, PI); g.fill(); Ci(0.3, 1.1, 0.06, '#d8b04a');
    for (i = -1; i <= 1; i += 2) { Bf(i * 1.4 - 0.32, 0.9, 0.64, 1.1, '#2a211c'); Bf(i * 1.4 - 0.45, 0.9, 0.14, 1.1, col); Bf(i * 1.4 + 0.31, 0.9, 0.14, 1.1, col); Bf(i * 1.4 - 0.4, 0.8, 0.8, 0.1, shade(wall, -0.18)); }
    Bf(-0.95, 2.75, 0.14, 0.3, shade(wall, -0.25)); Bf(0.81, 2.75, 0.14, 0.3, shade(wall, -0.25));
    B(-1.05, 3.05, 2.1, 1.9, col); Bf(-1.12, 4.9, 2.24, 0.16, shade(col, -0.3)); Bf(-1.12, 3.0, 2.24, 0.14, shade(col, -0.3));
    for (i = 0; i < 3; i++) Bf(-0.88 + i * 0.63, 3.85, 0.5, 0.85, shade(col, -0.55));
    Bf(-1.05, 3.62, 2.1, 0.05, shade(col, 0.25));
    for (i = -1; i <= 1; i += 2) { Bf(i * 1.45 - 0.28, 5.4, 0.56, 0.95, '#2a211c'); Bf(i * 1.45 - 0.4, 5.4, 0.12, 0.95, col); Bf(i * 1.45 + 0.28, 5.4, 0.12, 0.95, col); }
    Bf(-0.25, 5.5, 0.5, 0.8, '#2a211c');
    B(-1.6, 7.2, 0.9, 0.7, '#8d8f92'); Bf(1.1, 7.2, 0.06, 1.2, '#3a3a3a'); Bf(0.8, 8.2, 0.66, 0.05, '#3a3a3a');
  }
  var DECO = {
    palm: { w: 4.6, h: 6.2, ax: 2.3, ay: 0.1, paint: function () {
      var i, a, tx = 0.5, ty = 4.4;
      for (i = 0; i < 8; i++) B(-0.15 + i * 0.065, i * 0.55, 0.3 - i * 0.012, 0.57, i % 2 ? '#7a5733' : '#6a4a2b');
      for (i = 0; i < 9; i++) {
        a = -0.35 + i * (PI + 0.7) / 8;
        g.strokeStyle = i % 2 ? '#4d7a3a' : '#5f9146'; g.lineWidth = 0.17; g.beginPath(); g.moveTo(tx, ty);
        g.quadraticCurveTo(tx + cos(a) * 1.2, ty + sin(a) * 1.2 + 0.45, tx + cos(a) * 2.0, ty + sin(a) * 0.8 - 0.75); g.stroke();
      }
      Ci(tx - 0.12, ty - 0.14, 0.13, '#5b3a1e'); Ci(tx + 0.14, ty - 0.18, 0.12, '#4a2f18');
    } },
    prickly_pear: { w: 2.6, h: 2.3, ax: 1.3, ay: 0.06, paint: function () {
      var pads = [[0, 0.45, 0.34, 0.46, 0], [-0.45, 0.95, 0.28, 0.38, 0.5], [0.42, 1.05, 0.3, 0.4, -0.4], [0, 1.5, 0.26, 0.36, 0.1], [-0.75, 1.45, 0.2, 0.28, 0.7], [0.8, 1.6, 0.2, 0.28, -0.6], [-0.85, 0.42, 0.24, 0.32, 0.9], [0.85, 0.4, 0.24, 0.3, -0.9]], i, p;
      for (i = 0; i < pads.length; i++) { p = pads[i]; El(p[0], p[1], p[2], p[3], p[4], i % 2 ? '#4f7a3c' : '#5d8a45'); Bf(p[0] - p[2] * 0.4, p[1] + p[3] * 0.1, 0.05, p[3] * 0.5, '#86ad62'); Bf(p[0] + p[2] * 0.2, p[1] - p[3] * 0.3, 0.03, 0.03, '#e9e2c0'); }
      Ci(0.02, 1.9, 0.1, '#d23c5c'); Ci(-0.8, 1.76, 0.09, '#e8a13a'); Ci(0.86, 1.92, 0.09, '#d23c5c'); Ci(-0.5, 1.36, 0.08, '#d23c5c'); Ci(0.5, 1.5, 0.08, '#e8a13a');
    } },
    luzzu: { w: 4.8, h: 2.2, ax: 2.4, ay: 0.3, paint: function () {
      Pg([-2.15, 1.0, -1.95, 1.0, -1.75, 0.55, 1.5, 0.55, 1.9, 1.2, 2.15, 1.2, 1.75, 0.05, -1.7, 0.0, -2.05, 0.5], '#e8b52c');
      Bf(-1.82, 0.36, 3.5, 0.1, '#b9302a'); Bf(-1.86, 0.25, 3.5, 0.11, '#2a64ad'); Bf(-1.8, 0.1, 3.45, 0.15, '#2f8052');
      Ln([-1.95, 1.0, -1.75, 0.55, 1.5, 0.55, 1.9, 1.2], 0.04, '#fbe08a');
      B(-0.55, 0.55, 0.95, 0.5, '#efe6cc'); Bf(-0.4, 0.72, 0.3, 0.22, '#2a3a4a'); Bf(-0.6, 1.05, 1.05, 0.06, '#b9302a');
      T(0.25, 1.05, 0.25, 1.8, 0.04, '#6a4a2b');
      El(1.42, 0.42, 0.18, 0.105, 0, '#f6f0e0'); Ci(1.46, 0.42, 0.065, '#141414'); Ln([1.22, 0.55, 1.42, 0.58, 1.62, 0.52], 0.025, '#141414');
    } },
    church: { w: 9.6, h: 11.4, ax: 4.8, ay: 0.1, paint: function () {
      var wall = mix(L ? L.P.ground : '#d9a441', '#f3e3ba', 0.6), w2 = shade(wall, -0.05), red = '#b5452c', i, tx;
      Bf(-1.5, 5.4, 3.0, 1.7, shade(wall, 0.05)); g.fillStyle = red; g.beginPath(); g.arc(0, 7.1, 1.7, 0, PI); g.fill();
      Bf(-0.9, 7.1, 0.2, 1.1, shade(red, 0.2)); B(-0.2, 8.75, 0.4, 0.5, wall); Bf(-0.04, 9.25, 0.08, 0.7, '#3a2a1a'); Bf(-0.2, 9.6, 0.4, 0.08, '#3a2a1a');
      B(-2.35, 0, 4.7, 5.7, wall); Pg([-2.5, 5.7, 2.5, 5.7, 0, 7.0], shade(wall, 0.08)); Bf(-2.5, 5.6, 5.0, 0.2, shade(wall, 0.18));
      Bf(-1.75, 0, 0.3, 5.6, shade(wall, 0.1)); Bf(1.45, 0, 0.3, 5.6, shade(wall, 0.1));
      Ci(0, 4.2, 0.52, '#2a1f18'); Ri(0, 4.2, 0.52, 0.08, shade(wall, 0.2));
      Bf(-0.62, 0, 1.24, 2.2, '#5a2e1c'); g.fillStyle = '#5a2e1c'; g.beginPath(); g.arc(0, 2.2, 0.62, 0, PI); g.fill(); Bf(-0.03, 0, 0.06, 2.7, '#3a1c10');
      for (i = -1; i <= 1; i += 2) {
        tx = i * 3.3;
        B(tx - 0.95, 0, 1.9, 8.3, w2); Bf(tx - 1.05, 5.3, 2.1, 0.2, shade(wall, 0.16)); Bf(tx - 1.05, 8.2, 2.1, 0.2, shade(wall, 0.16));
        Bf(tx - 0.35, 6.1, 0.7, 1.3, '#2a1f18'); g.fillStyle = '#2a1f18'; g.beginPath(); g.arc(tx, 7.4, 0.35, 0, PI); g.fill(); Ci(tx, 6.6, 0.2, '#b98a1e');
        Ci(tx, 4.3, 0.42, '#e9dfc4'); Ln([tx, 4.3, tx, 4.6], 0.04, '#2a1f18'); Ln([tx, 4.3, tx + 0.18, 4.3], 0.04, '#2a1f18');
        g.fillStyle = red; g.beginPath(); g.arc(tx, 8.4, 0.92, 0, PI); g.fill();
        Bf(tx - 0.04, 9.3, 0.08, 0.7, '#3a2a1a'); Bf(tx - 0.2, 9.7, 0.4, 0.08, '#3a2a1a');
      }
    } },
    balcony: { w: 5.2, h: 8.6, ax: 2.6, ay: 0.1 },
    cart: { w: 3.8, h: 2.3, ax: 1.7, ay: 0.05, paint: function () {
      var i, k, a;
      T(1.2, 0.85, 2.0, 0.35, 0.07, '#6a4a2b');
      B(-1.3, 0.78, 2.6, 0.14, '#7a5230'); B(-1.3, 0.92, 2.6, 0.4, '#b9302a'); Bf(-1.3, 1.05, 2.6, 0.1, '#e8b52c'); Bf(-1.3, 0.95, 2.6, 0.05, '#2f8052');
      for (i = 0; i < 5; i++) Bf(-1.25 + i * 0.6, 0.92, 0.06, 0.4, '#6a2018');
      B(-1.0, 1.32, 0.8, 0.45, '#8a6038'); B(-0.1, 1.32, 0.9, 0.38, '#7a5230');
      for (i = 0; i < 4; i++) Ci(-0.85 + i * 0.2, 1.8, 0.11, '#e8862a'); for (i = 0; i < 3; i++) Ci(0.1 + i * 0.25, 1.74, 0.1, '#5d8a45');
      for (k = -1; k <= 1; k += 2) {
        Ri(k * 0.75, 0.55, 0.5, 0.09, '#5a3a20'); g.strokeStyle = '#7a5230'; g.lineWidth = 0.05; g.beginPath();
        for (i = 0; i < 8; i++) { a = i * TAU / 8; g.moveTo(k * 0.75, 0.55); g.lineTo(k * 0.75 + cos(a) * 0.46, 0.55 + sin(a) * 0.46); }
        g.stroke(); Ci(k * 0.75, 0.55, 0.09, '#3a2412');
      }
    } },
    tower: { w: 5.4, h: 9.6, ax: 2.7, ay: 0.1, paint: function () {
      var c = mix(L ? L.P.ground : '#d9a441', '#ecd9ae', 0.45), y, k;
      Pg([-2.0, 0, -1.7, 6.2, 1.7, 6.2, 2.0, 0], c); Pg([1.2, 6.2, 1.7, 6.2, 2.0, 0, 1.35, 0], shade(c, -0.12));
      for (k = 0, y = 0.5; y < 6.2; y += 0.5, k++) Bf(-1.95 + y * 0.045, y, 3.9 - y * 0.09, 0.035, shade(c, -0.16));
      B(-1.85, 6.2, 3.7, 0.35, shade(c, 0.1)); B(-1.95, 6.5, 0.9, 0.9, shade(c, 0.05)); B(1.05, 6.5, 0.9, 0.9, shade(c, -0.04)); B(-0.4, 6.5, 0.8, 0.5, c);
      Bf(-0.38, 2.7, 0.76, 1.25, '#2a1f18'); Bf(-0.9, 2.55, 1.8, 0.14, shade(c, -0.2)); T(-0.9, 2.6, -2.0, 0.1, 0.12, shade(c, -0.22));
      Bf(-1.1, 4.6, 0.14, 0.6, '#2a1f18'); Bf(0.9, 4.6, 0.14, 0.6, '#2a1f18');
      Bf(-0.04, 7.0, 0.08, 2.3, '#3a3a3a'); Bf(0.04, 8.5, 0.6, 0.75, '#efe9dc'); Bf(0.64, 8.5, 0.6, 0.75, '#cf142b');
    } },
    windmill: { w: 5.4, h: 7.6, ax: 2.7, ay: 0.1, paint: function () {
      var c = mix(L ? L.P.ground : '#d9a441', '#f0dfb5', 0.5);
      B(-2.3, 0, 4.6, 2.4, shade(c, -0.04)); Bf(-2.4, 2.35, 4.8, 0.18, shade(c, 0.15));
      Bf(-1.6, 0, 0.7, 1.4, '#5a2e1c'); Bf(0.9, 0.9, 0.6, 0.8, '#2a211c'); Bf(0.8, 0.9, 0.1, 0.8, '#2b5f94'); Bf(1.5, 0.9, 0.1, 0.8, '#2b5f94');
      Pg([-1.05, 2.4, -0.82, 6.5, 0.82, 6.5, 1.05, 2.4], c); Pg([0.5, 6.5, 0.82, 6.5, 1.05, 2.4, 0.62, 2.4], shade(c, -0.12));
      Pg([-0.9, 6.5, 0, 7.4, 0.9, 6.5], '#6b4a2c'); Bf(-0.2, 4.0, 0.4, 0.6, '#2a1f18'); Ci(0, 6.0, 0.16, '#3a2a1a');
    } },
    wreck: { w: 4.8, h: 1.9, ax: 2.4, ay: 0.08, paint: function () {
      Pg([-2.1, 0.15, -2.0, 0.75, -1.2, 0.85, -0.7, 1.45, 0.7, 1.45, 1.15, 0.9, 2.0, 0.78, 2.15, 0.2], '#7d3b1e');
      Ln([-1.2, 0.85, -0.7, 1.45, 0.7, 1.45, 1.15, 0.9], 0.04, '#b0623a');
      Pg([-0.6, 1.35, -0.02, 1.35, -0.02, 0.92, -0.98, 0.92], '#17110d'); Pg([0.1, 1.35, 0.62, 1.35, 1.0, 0.92, 0.1, 0.92], '#17110d');
      Bf(-2.0, 0.5, 4.1, 0.1, '#3f7d78'); Bf(-0.02, 0.2, 0.04, 0.72, '#4a2210');
      Ri(-1.25, 0.3, 0.2, 0.16, '#1a1a1a'); g.fillStyle = '#120c08'; g.beginPath(); g.arc(1.3, 0.2, 0.38, 0, PI); g.fill();
      Bf(-1.7, 0.62, 0.35, 0.1, '#a8552b'); Bf(0.4, 0.3, 0.5, 0.1, '#a8552b'); Bf(1.6, 0.6, 0.3, 0.08, '#5a2810'); Bf(1.95, 0.5, 0.14, 0.12, '#d9cfa0');
    } },
    skull_rock: { w: 3.0, h: 2.7, ax: 1.5, ay: 0.1, paint: function () {
      var c = mix(L ? L.P.rock : '#8a6a3a', '#cdbb94', 0.45), i;
      Pg([-1.3, 0, -1.22, 1.3, -0.7, 2.2, 0.5, 2.38, 1.2, 1.6, 1.3, 0], c); Pg([-1.22, 1.3, -0.7, 2.2, 0.5, 2.38, 0.2, 1.7], shade(c, 0.16));
      Pg([0.6, 0, 1.3, 0, 1.2, 1.6, 0.75, 1.2], shade(c, -0.14));
      El(-0.45, 1.3, 0.3, 0.37, 0.2, '#20150c'); El(0.42, 1.36, 0.28, 0.35, -0.2, '#20150c'); Pg([-0.1, 0.98, 0.06, 0.98, -0.02, 0.72], '#20150c');
      for (i = 0; i < 5; i++) Bf(-0.56 + i * 0.24, 0.18, 0.16, 0.36, i % 2 ? shade(c, 0.25) : '#20150c');
      Ln([0.3, 2.3, 0.2, 1.9, 0.42, 1.75], 0.035, '#3a2a1a');
    } },
    cactus: { w: 1.9, h: 3.0, ax: 0.95, ay: 0.05, paint: function () {
      B(-0.2, 0, 0.4, 2.6, '#5d8a45'); B(-0.76, 1.0, 0.56, 0.26, '#5d8a45'); B(-0.76, 1.0, 0.26, 0.95, '#547c3c');
      B(0.2, 1.5, 0.5, 0.24, '#5d8a45'); B(0.46, 1.5, 0.24, 0.75, '#547c3c'); Bf(-0.06, 0, 0.06, 2.6, '#7dab5e'); Ci(0, 2.68, 0.12, '#e86a8a');
    } },
    lamp: { w: 1.8, h: 4.2, ax: 0.9, ay: 0.05, paint: function () {
      B(-0.18, 0, 0.36, 0.4, '#2a2a2a'); T(0, 0.3, 0, 3.1, 0.1, '#2a2a2a'); Bf(-0.13, 1.5, 0.26, 0.08, '#3a3a3a');
      Hz(0, 3.38, 0.82, '#ffcd78', 0.6);
      B(-0.24, 3.1, 0.48, 0.1, '#2a2a2a'); Gl(-0.16, 3.2, 0.32, 0.42, '#ffe2a0'); Pg([-0.3, 3.62, 0, 3.95, 0.3, 3.62], '#2a2a2a'); Bf(-0.02, 3.9, 0.04, 0.16, '#2a2a2a');
    } },
    statue: { w: 2.4, h: 4.6, ax: 1.2, ay: 0.05, paint: function () {
      var c = mix(L ? L.P.rock : '#8a6a3a', '#c9bfa5', 0.6), d = shade(c, -0.16);
      B(-0.75, 0, 1.5, 0.3, d); B(-0.6, 0.3, 1.2, 1.05, c); Bf(-0.36, 0.6, 0.72, 0.4, d); B(-0.7, 1.35, 1.4, 0.16, shade(c, 0.1));
      B(-0.3, 1.5, 0.24, 0.95, d); B(0.06, 1.5, 0.24, 0.95, c);
      B(-0.36, 2.4, 0.72, 0.9, c); B(-0.2, 3.3, 0.4, 0.4, shade(c, 0.06)); Bf(-0.22, 3.62, 0.44, 0.1, d);
      T(0.3, 3.1, 0.72, 3.75, 0.2, c); T(0.72, 3.7, 0.72, 4.3, 0.07, d); B(0.58, 4.2, 0.3, 0.14, d);
      T(-0.34, 3.1, -0.6, 2.4, 0.2, d); B(-0.86, 1.9, 0.44, 0.6, shade(c, 0.08));
    } },
    // v5 Fuoristrada: Maltese garrigue (thyme, spurge, wild fennel), a dry-stone rubble wall (ħajt tas-sejjieħ), a carob tree
    garrigue: { w: 2.4, h: 1.5, ax: 1.2, ay: 0.06, paint: function () {
      var i, x, y, cs = ['#6f7a3a', '#86904a', '#5c6a33', '#9aa25a'];
      for (i = 0; i < 16; i++) { x = -0.95 + (i % 8) * 0.27 + (i > 7 ? 0.12 : 0); y = (i > 7 ? 0.42 : 0.12) + ((i * 37) % 5) * 0.04; B(x, y - 0.12, 0.3, 0.34 + ((i * 13) % 3) * 0.08, cs[i % 4]); }
      for (i = 0; i < 6; i++) { x = -0.8 + i * 0.32; Bf(x, 0.72 + (i % 2) * 0.1, 0.08, 0.08, i % 3 ? '#c8a2d8' : '#f2e6a8'); }   // thyme flowers / fennel umbels
      T(0.55, 0.3, 0.75, 1.3, 0.04, '#9aa25a'); Bf(0.62, 1.26, 0.26, 0.06, '#e6cf5a');
    } },
    rubble_wall: { w: 4.4, h: 1.5, ax: 2.2, ay: 0.08, paint: function () {
      var c = mix(L ? L.P.rock : '#9a7a4a', '#d8c08a', 0.5), i, j, x, w2, h2;
      for (j = 0; j < 4; j++) {
        for (x = -2.0 + (j % 2) * 0.17, i = 0; x < 1.95 - j * 0.06; i++) {
          w2 = 0.26 + ((i * 7 + j * 3) % 4) * 0.06; h2 = 0.24 + ((i + j) % 3) * 0.04;
          B(x, j * 0.27, min(w2, 1.98 - x), h2, shade(c, (((i * 5 + j) % 5) - 2) * 0.05)); x += w2 + 0.03;
        }
      }
      for (i = 0; i < 9; i++) B(-1.9 + i * 0.42, 1.08, 0.36, 0.2, shade(c, -0.08 + (i % 3) * 0.06));
      Bf(-1.2, 1.28, 0.14, 0.1, '#6f7a3a'); Bf(0.9, 1.28, 0.2, 0.08, '#86904a');
    } },
    carob: { w: 4.6, h: 4.2, ax: 2.3, ay: 0.08, paint: function () {
      var i, a;
      T(0, 0, 0.12, 1.5, 0.34, '#4a3322'); T(0.1, 1.3, -0.7, 2.2, 0.18, '#4a3322'); T(0.1, 1.3, 0.85, 2.3, 0.2, '#4a3322');
      for (i = 0; i < 11; i++) { a = i * 0.57; El(cos(a) * (0.9 + (i % 3) * 0.3), 2.65 + sin(a) * 0.62, 0.62, 0.42, a, i % 2 ? '#3f5a2c' : '#4f6b34'); }
      El(0, 3.0, 1.1, 0.55, 0, '#58743a');
      for (i = 0; i < 7; i++) Bf(-1.1 + i * 0.36, 2.15 + (i % 3) * 0.2, 0.05, 0.22, '#5a2a14');   // the pods
    } },
    temple: { w: 8.4, h: 4.4, ax: 4.2, ay: 0.1, paint: function () {
      var c = mix(L ? L.P.rock : '#8a6a3a', '#d2bd90', 0.55), xs = [[-3.5, 0.9, 2.6], [-2.4, 1.0, 3.0], [-1.1, 0.78, 3.0], [0.32, 0.78, 3.0], [1.4, 1.0, 2.9], [2.6, 0.9, 2.5]], i, x, y;
      Bf(-0.4, 0, 0.8, 3.0, '#20150c');
      for (i = 0; i < xs.length; i++) {
        B(xs[i][0], 0, xs[i][1], xs[i][2], shade(c, (i % 2 ? -0.05 : 0.03))); Bf(xs[i][0] + xs[i][1] - 0.16, 0, 0.16, xs[i][2], shade(c, -0.18));
        for (y = 0.4; y < xs[i][2] - 0.3; y += 0.32) for (x = xs[i][0] + 0.18; x < xs[i][0] + xs[i][1] - 0.25; x += 0.26) Bf(x, y, 0.05, 0.05, shade(c, -0.3));
      }
      B(-1.3, 3.0, 2.6, 0.62, shade(c, 0.08)); B(-0.9, 3.62, 1.8, 0.3, c);
    } }
  };
  // v12 underground props (metres, y up). Glows are added live in drawObjects (UNDER_GLOW)
  function Spi(cx, cy, r, turns, lw, c, dir) {
    var i, n = 28, a, rr; g.strokeStyle = c; g.lineWidth = lw; g.beginPath();
    for (i = 0; i <= n; i++) { a = (dir || 1) * i / n * turns * TAU; rr = r * i / n; if (i) g.lineTo(cx + cos(a) * rr, cy + sin(a) * rr); else g.moveTo(cx, cy); }
    g.stroke();
  }
  // driving school (level 'scuola_guida')
  DECO.cone = { w: 0.9, h: 1.0, ax: 0.45, ay: 0.05, paint: function () {
    B(-0.32, 0, 0.64, 0.09, '#2a2b2f'); Pg([-0.22, 0.09, 0.22, 0.09, 0.06, 0.82, -0.06, 0.82], '#f0641e');
    Pg([-0.165, 0.3, 0.165, 0.3, 0.122, 0.48, -0.122, 0.48], '#f6f2e8'); Pg([-0.098, 0.6, 0.098, 0.6, 0.075, 0.7, -0.075, 0.7], '#f6f2e8');
    Pg([0.06, 0.09, 0.22, 0.09, 0.06, 0.82, 0.02, 0.82], 'rgba(60,14,0,0.28)'); Pg([-0.17, 0.12, -0.12, 0.12, -0.035, 0.78, -0.05, 0.78], 'rgba(255,255,255,0.35)');
    El(0, 0.82, 0.06, 0.02, 0, '#7a2c0c'); Bf(-0.32, 0.07, 0.64, 0.025, '#4a4c52');
  } };
  DECO.lplate = { w: 1.4, h: 2.5, ax: 0.7, ay: 0.05, paint: function () {
    Bf(-0.05, 0, 0.1, 1.4, '#6c7076'); Bf(-0.05, 0, 0.035, 1.4, '#a4a9b0'); B(-0.22, 0, 0.44, 0.08, '#4a4c52');
    B(-0.5, 1.3, 1.0, 1.0, '#f8f5ec'); Bf(-0.5, 1.3, 1.0, 0.06, 'rgba(34,14,30,0.12)'); Bf(-0.24, 1.48, 0.17, 0.66, '#d0202a'); Bf(-0.24, 1.48, 0.5, 0.17, '#d0202a');
    Ci(-0.42, 2.22, 0.03, '#8d949c'); Ci(0.42, 2.22, 0.03, '#8d949c'); Ci(-0.42, 1.38, 0.03, '#8d949c'); Ci(0.42, 1.38, 0.03, '#8d949c'); Pg([0.5, 1.3, 0.5, 1.52, 0.3, 1.3], 'rgba(150,74,30,0.4)');
  } };
  DECO.traffic_light = { w: 1.4, h: 4.3, ax: 0.7, ay: 0.05, paint: function () {
    B(-0.24, 0, 0.48, 0.14, '#4a4c52'); Bf(-0.07, 0.1, 0.14, 2.5, '#3a3e44'); Bf(-0.07, 0.1, 0.045, 2.5, '#6c7278');
    for (var i = 0; i < 4; i++) Bf(-0.075, 0.35 + i * 0.3, 0.15, 0.15, i % 2 ? '#1b1a19' : '#d9a92e');
    B(-0.32, 2.5, 0.64, 1.62, '#23262b'); Bf(-0.32, 2.5, 0.07, 1.62, '#3d4249');
    for (i = 0; i < 3; i++) { Ci(0, 2.77 + i * 0.52, 0.2, '#0f1113'); Ci(0, 2.77 + i * 0.52, 0.165, ['#123d22', '#4a370c', '#4a1212'][i]); Pg([-0.24, 2.97 + i * 0.52, 0.24, 2.97 + i * 0.52, 0.3, 2.87 + i * 0.52, 0.2, 2.92 + i * 0.52, -0.2, 2.92 + i * 0.52, -0.3, 2.87 + i * 0.52], '#15171a'); }
  } };
  DECO.cheese = { w: 1.7, h: 1.2, ax: 0.85, ay: 0.05, paint: function () {
    Pg([-0.72, 0, 0.72, 0, 0.72, 0.42, -0.72, 0.2], '#f2bf3c'); Pg([-0.72, 0.2, 0.72, 0.42, 0.6, 0.86, 0.3, 0.92], '#ffd965'); Pg([-0.72, 0, 0.72, 0, 0.72, 0.07, -0.72, 0.05], '#cf8f22');
    Ln([-0.72, 0.2, 0.72, 0.42], 0.03, '#fff0b0'); Pg([0.72, 0, 0.72, 0.42, 0.6, 0.86, 0.66, 0.4], '#dba02c');
    El(-0.28, 0.13, 0.1, 0.07, 0, '#c8871f'); El(0.12, 0.2, 0.13, 0.1, 0, '#c8871f'); El(0.5, 0.15, 0.08, 0.08, 0, '#c8871f'); El(0.12, 0.225, 0.1, 0.06, 0, '#a96c14'); El(0.3, 0.58, 0.12, 0.06, 0.2, '#e3a930'); El(0.02, 0.44, 0.08, 0.04, 0.2, '#e3a930');
  } };
  // the school (level 'aula_francesco')
  DECO.blackboard = { w: 3.2, h: 2.9, ax: 1.6, ay: 0.05, paint: function () {
    var ln = '', i, row; try { ln = RB.italian.learn(); } catch (e) { ln = ''; }
    row = ln === 'de' ? 'der  die  das' : ln === 'es' ? 'el  la  los' : 'il  lo  la';
    T(-1.15, 0, -1.0, 2.5, 0.09, '#5a371c'); T(1.15, 0, 1.0, 2.5, 0.09, '#5a371c'); T(-1.08, 0.45, 1.08, 0.45, 0.07, '#6d4524'); Ci(-1.15, 0.05, 0.07, '#23262a'); Ci(1.15, 0.05, 0.07, '#23262a');
    B(-1.45, 0.95, 2.9, 1.8, '#7a4c28'); Bf(-1.45, 2.67, 2.9, 0.08, '#a06a3a'); Bf(-1.33, 1.07, 2.66, 1.56, '#24483a'); Bf(-1.33, 1.07, 2.66, 0.3, 'rgba(34,14,30,0.12)');
    g.globalAlpha = 0.1; El(0.5, 1.9, 0.6, 0.2, 0.3, '#ffffff'); El(-0.6, 1.45, 0.5, 0.14, -0.2, '#ffffff'); g.globalAlpha = 1;
    Tx('A B C', -0.62, 2.32, 0.34, '#f2f0e6'); Tx(row, 0, 1.8, 0.36, '#fff6c8'); Ln([-1.0, 1.55, 1.0, 1.57], 0.025, 'rgba(255,150,140,0.85)');
    Ln([-1.05, 1.32, -0.85, 1.38, -0.7, 1.3, -0.5, 1.37, -0.3, 1.31, -0.05, 1.36], 0.022, 'rgba(242,240,230,0.7)'); Ln([0.75, 2.2, 0.85, 2.12, 1.08, 2.42], 0.035, '#ff8a7a');
    B(-0.7, 0.9, 1.4, 0.07, '#8a5a32'); for (i = 0; i < 3; i++) Bf(-0.5 + i * 0.2, 0.97, 0.13, 0.04, ['#f8f5ec', '#ff8a7a', '#fff0a0'][i]); Bf(0.3, 0.97, 0.26, 0.09, '#c9a57a');
  } };
  DECO.book_stack = { w: 1.5, h: 1.6, ax: 0.75, ay: 0.05, paint: function () {
    var C = ['#a83228', '#2f5f8a', '#d9a12e', '#3f7a4a', '#7a3f7a', '#c8642a'], y = 0, i, w, o, h;
    for (i = 0; i < 6; i++) {
      w = 1.12 - i * 0.08 + (hash(i, 5) - 0.5) * 0.16; o = (hash(i, 9) - 0.5) * 0.16; h = 0.17 + hash(i, 3) * 0.08;
      B(o - w / 2, y, w, h, C[i]); Bf(o + w / 2 - 0.12, y + 0.03, 0.12, h - 0.06, '#efe4c8'); Bf(o + w / 2 - 0.12, y + h / 2, 0.12, 0.012, '#c2b48e');
      Bf(o - w / 2 + 0.1, y, 0.05, h, '#f0cf70'); Bf(o - w / 2 + 0.2, y, 0.03, h, '#f0cf70'); Bf(o - w / 2, y + h - 0.035, w - 0.12, 0.035, 'rgba(255,255,255,0.22)'); y += h;
    }
    Ci(0.06, y + 0.14, 0.14, '#c8281e'); Ci(0.02, y + 0.19, 0.035, 'rgba(255,255,255,0.6)'); T(0.06, y + 0.26, 0.1, y + 0.35, 0.025, '#4a2d18'); El(0.17, y + 0.33, 0.07, 0.03, 0.4, '#5a8a3a');
  } };
  DECO.school_desk = { w: 2.3, h: 1.7, ax: 1.15, ay: 0.05, paint: function () {
    T(-0.8, 0, -0.62, 0.95, 0.07, '#3c4a54'); T(0.42, 0, 0.3, 0.95, 0.07, '#3c4a54'); T(-0.75, 0.25, 0.4, 0.25, 0.05, '#3c4a54'); T(0.62, 0, 0.7, 0.55, 0.06, '#3c4a54'); T(1.02, 0, 0.98, 1.2, 0.06, '#3c4a54');
    B(0.5, 0.52, 0.56, 0.08, '#b07a42'); B(0.93, 0.8, 0.09, 0.42, '#b07a42');
    B(-0.92, 0.74, 1.4, 0.2, '#8f5f30'); B(-0.98, 0.92, 1.52, 0.1, '#c08a4c'); Bf(-0.98, 0.99, 1.52, 0.03, '#e2b478'); Bf(-0.6, 0.79, 0.5, 0.05, '#4a2d18');
    Pg([-0.75, 1.02, -0.3, 1.02, -0.26, 1.07, -0.5, 1.05, -0.78, 1.08], '#f6f1e2'); Ln([-0.72, 1.07, -0.52, 1.05], 0.012, '#5a7fa8'); T(-0.12, 1.05, 0.1, 1.05, 0.035, '#e8b62c'); Pg([0.1, 1.035, 0.16, 1.05, 0.1, 1.065], '#2b2b2e');
    B(0.24, 1.02, 0.14, 0.13, '#23394f'); Ci(-0.9, 0.4, 0.0, '#000'); B(-0.66, 0.3, 0.5, 0.4, '#a83228'); Bf(-0.66, 0.52, 0.5, 0.06, '#7a2018'); Bf(-0.45, 0.5, 0.08, 0.1, '#e8c860');
  } };
  DECO.globe = { w: 1.4, h: 1.9, ax: 0.7, ay: 0.05, paint: function () {
    El(0, 0.07, 0.42, 0.07, 0, '#4a2d18'); El(0, 0.11, 0.34, 0.05, 0, '#7a4c28'); T(0, 0.1, 0, 0.42, 0.09, '#b98a1e'); Ci(0, 0.32, 0.07, '#d8b04a');
    Ar(0, 1.05, 0.6, -PI * 0.62, PI * 0.38, 0.05, '#d8b04a'); Ci(0, 1.05, 0.52, '#2f7fb0'); g.save(); g.beginPath(); g.arc(0, 1.05, 0.52, 0, TAU); g.clip();
    g.globalAlpha = 0.35; Ci(-0.16, 1.22, 0.4, '#7cc4e6'); g.globalAlpha = 1;
    Pg([-0.4, 1.4, -0.1, 1.48, 0.02, 1.34, -0.12, 1.2, -0.3, 1.16, -0.46, 1.24], '#6fa04a'); Pg([-0.16, 1.08, 0.12, 1.12, 0.2, 0.94, 0.04, 0.68, -0.08, 0.82], '#c8a24a'); Pg([0.22, 1.38, 0.5, 1.3, 0.52, 1.04, 0.32, 1.12], '#7fae52'); Pg([-0.2, 0.6, 0.2, 0.58, 0.3, 0.5, -0.3, 0.5], '#eef4f6');
    Ci(0.02, 1.24, 0.022, '#d8232b'); g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 0.014; for (var i = 1; i < 4; i++) { g.beginPath(); g.ellipse(0, 1.05, 0.52 * i / 4, 0.52, 0.2, 0, TAU); g.stroke(); }
    Pg([0.2, 0.5, 0.6, 0.5, 0.6, 1.5, 0.38, 1.45, 0.48, 1.05], 'rgba(10,20,40,0.28)'); g.restore(); El(-0.2, 1.33, 0.12, 0.06, 0.6, 'rgba(255,255,255,0.5)');
    Ci(0.21, 1.6, 0.045, '#f0d070'); Ci(-0.21, 0.5, 0.045, '#f0d070');
  } };
  DECO.mine_lamp = { w: 1.5, h: 3.1, ax: 0.5, ay: 0.05, paint: function () {
    B(-0.11, 0, 0.22, 2.75, '#5a3e26'); Bf(-0.11, 0, 0.06, 2.75, '#6e4c2e'); B(-0.12, 2.62, 0.82, 0.12, '#4a321e'); T(-0.05, 2.1, 0.4, 2.66, 0.07, '#4a321e');
    Ln([0.62, 2.62, 0.62, 2.42], 0.03, '#2a2a2a'); B(0.44, 2.36, 0.36, 0.08, '#2a2a2a');
    Hz(0.62, 2.1, 0.8, '#ffcd78', 0.55);
    Gl(0.5, 1.92, 0.24, 0.42, '#ffe2a0'); Bf(0.47, 1.88, 0.3, 0.06, '#2a2a2a'); Bf(0.6, 1.92, 0.03, 0.42, '#2a2a2a');
  } };
  DECO.timber = { w: 3.8, h: 3.5, ax: 1.9, ay: 0.05, paint: function () {
    var c = '#6b4a2c', d = '#4f3520';
    B(-1.6, 0, 0.3, 3.05, c); B(1.3, 0, 0.3, 3.05, d); B(-1.8, 3.0, 3.6, 0.34, shade(c, 0.06)); Bf(-1.8, 3.0, 3.6, 0.06, d);
    T(-1.3, 2.3, -0.6, 3.0, 0.14, d); T(1.3, 2.3, 0.6, 3.0, 0.14, d);
    for (var i = 0; i < 4; i++) Bf(-1.55 + (i % 2) * 2.9, 0.6 + i * 0.6, 0.2, 0.04, '#2e2014');
  } };
  DECO.minecart = { w: 2.2, h: 1.6, ax: 1.1, ay: 0.02, paint: function () {
    Pg([-0.95, 1.15, 0.95, 1.15, 0.78, 0.3, -0.78, 0.3], '#6a4a36'); Bf(-1.0, 1.1, 2.0, 0.1, '#8a6a4a'); Bf(-0.8, 0.62, 1.6, 0.06, '#4a3426');
    Bf(-0.5, 0.35, 0.05, 0.78, '#4a3426'); Bf(0.45, 0.35, 0.05, 0.78, '#4a3426');
    Ci(-0.45, 1.25, 0.22, '#3a3632'); Ci(0.05, 1.3, 0.25, '#4a4640'); Ci(0.5, 1.24, 0.2, '#3a3632'); Ci(0.12, 1.42, 0.12, '#d0783a');
    Ci(-0.55, 0.22, 0.22, '#1d1a18'); Ci(0.55, 0.22, 0.22, '#1d1a18'); Ci(-0.55, 0.22, 0.08, '#8a8f96'); Ci(0.55, 0.22, 0.08, '#8a8f96');
  } };
  DECO.stalagmite = { w: 1.8, h: 2.8, ax: 0.9, ay: 0.05, paint: function () {
    var c = mix(L ? L.P.rock : '#5a5048', '#c9bfa5', 0.35), d = shade(c, -0.18);
    Pg([-0.75, 0, -0.3, 1.5, -0.08, 2.6, 0.12, 1.7, 0.7, 0], c); Pg([0.05, 0, 0.12, 1.7, 0.7, 0], d);
    Pg([0.45, 0, 0.6, 0.9, 0.85, 0], shade(c, 0.05)); Bf(-0.22, 0.2, 0.05, 1.3, shade(c, 0.22));
    for (var i = 0; i < 4; i++) Bf(-0.6 + i * 0.12, 0.3 + i * 0.4, 0.9 - i * 0.2, 0.04, d);
  } };
  DECO.crystal = { w: 1.8, h: 2.0, ax: 0.9, ay: 0.05, paint: function () {
    var cs = [[-0.4, 0, 0.22, 1.2, 0.35], [0.05, 0, 0.28, 1.75, -0.05], [0.42, 0, 0.2, 1.05, -0.4], [-0.15, 0, 0.16, 0.8, 0.7]], i, q, ca, sa;
    El(0, 0.05, 0.8, 0.16, 0, '#2a3236');
    for (i = 0; i < cs.length; i++) {
      q = cs[i]; ca = cos(q[4]); sa = sin(q[4]);
      g.save(); g.translate(q[0], q[1]); g.rotate(q[4]);
      Pg([-q[2], 0, -q[2], q[3] * 0.8, 0, q[3], q[2], q[3] * 0.8, q[2], 0], i % 2 ? '#3fc8e8' : '#5fe3ff');
      Pg([0, 0, 0, q[3], q[2], q[3] * 0.8, q[2], 0], i % 2 ? '#2a9cc0' : '#3fb8dc'); Bf(-q[2] * 0.6, q[3] * 0.15, q[2] * 0.25, q[3] * 0.55, 'rgba(230,255,255,0.7)');
      g.restore();
    }
  } };
  DECO.fungus = { w: 1.8, h: 1.5, ax: 0.9, ay: 0.05, paint: function () {
    var ms = [[-0.45, 0.75, 0.32], [0.2, 1.1, 0.42], [0.62, 0.5, 0.22]], i, m;
    for (i = 0; i < ms.length; i++) {
      m = ms[i]; B(m[0] - 0.05, 0, 0.1, m[1], '#d8e8c8');
      g.fillStyle = i === 1 ? '#8cf06a' : '#a8ff86'; g.beginPath(); g.ellipse(m[0], m[1], m[2], m[2] * 0.55, 0, PI, TAU); g.fill();
      Bf(m[0] - m[2], m[1] - 0.02, m[2] * 2, 0.05, '#4e8a3a'); Ci(m[0] - m[2] * 0.4, m[1] + m[2] * 0.25, m[2] * 0.12, '#f4ffd8'); Ci(m[0] + m[2] * 0.3, m[1] + m[2] * 0.32, m[2] * 0.09, '#f4ffd8');
    }
  } };
  DECO.bones = { w: 2.2, h: 0.9, ax: 1.1, ay: 0.02, paint: function () {
    var c = '#d8d0b8', d = '#a89e86', i;
    for (i = 0; i < 4; i++) Ar(-0.2 + i * 0.22, 0.05, 0.42 - i * 0.04, 0.25, PI - 0.25, 0.06, i % 2 ? d : c);
    Bf(-0.7, 0.03, 1.3, 0.07, d); T(0.55, 0.08, 1.0, 0.18, 0.08, c); Ci(0.53, 0.09, 0.07, c); Ci(1.0, 0.18, 0.07, c);
    El(-0.78, 0.2, 0.22, 0.17, 0, c); Ci(-0.85, 0.22, 0.045, '#2a2420'); Ci(-0.7, 0.22, 0.045, '#2a2420'); Bf(-0.9, 0.05, 0.22, 0.06, d);
  } };
  DECO.spiral_stone = { w: 1.9, h: 2.2, ax: 0.95, ay: 0.05, paint: function () {
    var c = mix(L ? L.P.rock : '#5c3121', '#d2b080', 0.5);
    B(-0.8, 0, 1.6, 1.9, c); Bf(-0.8, 1.82, 1.6, 0.08, shade(c, 0.2)); Bf(0.62, 0, 0.18, 1.9, shade(c, -0.18));
    Spi(-0.34, 0.95, 0.4, 2.2, 0.08, '#b8321e', 1); Spi(0.34, 0.95, 0.4, 2.2, 0.08, '#b8321e', -1);
    Bf(-0.7, 0.25, 1.4, 0.05, shade(c, -0.15));
  } };
  // live glows of the underground props: [dx, dy, radius, alpha, glow colour index]
  var UNDER_GLOW = { mine_lamp: [0.62, 2.1, 3.4, 0.55, 0], crystal: [0, 0.9, 2.8, 0.5, 1], fungus: [0.1, 0.9, 2.4, 0.45, 2], spiral_stone: [0, 1.0, 2.4, 0.35, 3] };
  // a painted moving piece (blades, envelope, cloth, flag pole), 60 units = 1 metre; null until it is there
  function decoPart(id) { var k = 'a|' + id; return spr[k] || (hasArt(id) ? artSprite(k, id, 60) : null); }
  // the writing on the painted blackboard: chalk in the language that is learned, once per sprite
  function chalk(s) {
    var c = c2d(s.cv), k = s.cv.width / s.w, ln = '', i; if (!c) return; try { ln = RB.italian.learn(); } catch (e) { ln = ''; }
    c.save(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.9; c.setTransform(k, 0, 0, -k, s.ax * k, (s.h - s.ay) * k); c.lineCap = 'round'; c.lineJoin = 'round';
    withPen(c, function () {
      Tx('A B C', -0.62, 2.3, 0.34, '#ece8d8'); Tx(ln === 'de' ? 'der  die  das' : ln === 'es' ? 'el  la  los' : 'il  lo  la', 0, 1.8, 0.36, '#f8ecb8'); Ln([-1.0, 1.55, -0.2, 1.57, 1.0, 1.55], 0.03, 'rgba(240,150,130,0.85)');
      Ln([-1.05, 1.32, -0.85, 1.38, -0.7, 1.3, -0.5, 1.37, -0.3, 1.31, -0.05, 1.36], 0.022, 'rgba(242,240,230,0.7)'); Ln([0.75, 2.2, 0.85, 2.12, 1.08, 2.42], 0.035, '#f09080');
      c.globalAlpha = 0.5; for (i = 0; i < 60; i++) Bf(-1.15 + hash(i, 61) * 2.3, 1.45 + hash(i, 62) * 1.05, 0.03 + hash(i, 63) * 0.05, 0.014, '#33503f');      // dry chalk leaves gaps
    });
    c.restore();
  }
  function decoSprite(kind, variant) {
    var d = DECO[kind] || DECO.prickly_pear, a = DART[kind], own = a && a.indexOf('/') > 0, key = 'd|' + kind + '|' + (own ? 0 : variant);
    if (spr[key]) return spr[key];
    var as = kind === 'balcony' ? artSprite(key, 'front_' + 'abc'.charAt(variant % 3), 14.2) : a && hasArt(a) ? artSprite(key, a, own ? 60 : RB.artIndex['world/' + a][1] / (d.w * 1.08)) : null;
    if (as && kind === 'blackboard') chalk(as); if (as) return as;
    return sprite(key, d.w, d.h, d.ax, d.ay, kind === 'balcony'
      ? function () { pBalcony(BALC[variant % BALC.length], limes(L ? L.P : DEF_PAL, variant)); }
      : d.paint);
  }
  function gearPaint(col, r, teeth) {
    var i;
    g.save();
    for (i = 0; i < teeth; i++) { g.rotate(TAU / teeth); Bf(-r * 0.16, r * 0.75, r * 0.32, r * 0.42, col); }
    g.restore();
    Ci(0, 0, r * 0.85, col); Ri(0, 0, r * 0.62, r * 0.1, shade(col, 0.35)); Ci(0, 0, r * 0.3, '#1b1410');
    Ar(0, 0, r * 0.76, 0.6, 2.2, r * 0.08, 'rgba(255,255,255,0.4)');
  }
  var OBJ = {
    fuel: function (type) {
      return spr['fuel|' + type] || sprite('fuel|' + type, 1.3, 1.4, 0.65, 0.7, function () {
        if (type === 'petrol' || type === 'hybrid') {
          var ox = type === 'hybrid' ? -0.2 : 0;
          B(ox - 0.28, -0.4, 0.56, 0.7, '#c22a1f'); Ln([ox - 0.2, -0.3, ox + 0.2, 0.2], 0.05, '#8e1f18'); Ln([ox - 0.2, 0.2, ox + 0.2, -0.3], 0.05, '#8e1f18');
          Bf(ox - 0.2, 0.3, 0.26, 0.08, '#8e1f18'); Bf(ox + 0.12, 0.3, 0.1, 0.13, '#d8b04a');
        }
        if (type !== 'petrol') {
          var bx = type === 'hybrid' ? 0.22 : 0;
          B(bx - 0.24, -0.42, 0.48, 0.74, '#1d2b3a'); Bf(bx - 0.1, 0.32, 0.2, 0.09, '#c9ccd2');
          Gl(bx - 0.17, -0.34, 0.34, 0.05, CYAN); Gl(bx - 0.17, 0.2, 0.34, 0.04, CYAN);
          Pg([bx + 0.04, 0.16, bx - 0.12, -0.08, bx - 0.01, -0.08, bx - 0.05, -0.28, bx + 0.12, 0.0, bx + 0.01, 0.0], '#ffe24a');
        }
      });
    },
    scrap: function (v) {
      var tier = v >= 4 ? 2 : v >= 2 ? 1 : 0;
      return spr['scrap|' + tier] || sprite('scrap|' + tier, 1.0, 1.0, 0.5, 0.5, function () {
        if (tier === 0) { g.save(); g.rotate(0.3); B(-0.2, -0.2, 0.4, 0.4, '#b77a3a'); g.rotate(PI / 3); Bf(-0.2, -0.2, 0.4, 0.4, '#b77a3a'); g.rotate(PI / 3); Bf(-0.2, -0.2, 0.4, 0.4, '#a56a2e'); g.restore(); Ci(0, 0, 0.11, '#1b1410'); Ar(0, 0, 0.2, 0.6, 2.2, 0.03, 'rgba(255,255,255,0.4)'); }
        else gearPaint(tier === 2 ? '#f2c230' : '#c2c7cf', tier === 2 ? 0.36 : 0.3, 8);
      });
    },
    crate: function (v) {
      return spr['crate|' + v] || sprite('crate|' + v, 1.2, 1.2, 0.6, 0.6, function () {
        B(-0.46, -0.46, 0.92, 0.92, '#1c2733'); B(-0.36, -0.36, 0.72, 0.72, '#26394b');
        Gl(-0.46, 0.4, 0.92, 0.045, CYAN); Gl(-0.46, -0.445, 0.92, 0.045, CYAN); Gl(-0.46, -0.46, 0.045, 0.92, CYAN); Gl(0.415, -0.46, 0.045, 0.92, CYAN);
        Bf(-0.46, -0.46, 0.12, 0.12, '#c9ccd2'); Bf(0.34, -0.46, 0.12, 0.12, '#c9ccd2'); Bf(-0.46, 0.34, 0.12, 0.12, '#c9ccd2'); Bf(0.34, 0.34, 0.12, 0.12, '#c9ccd2');
        Tx(v ? '?' : 'Aa', 0, -0.02, v ? 0.56 : 0.42, '#eaffff');
      });
    },
    barrel: function () {
      return spr.barrel || sprite('barrel', 1.0, 1.2, 0.5, 0.6, function () {
        B(-0.32, -0.45, 0.64, 0.9, '#b3321f'); Bf(0.18, -0.45, 0.14, 0.9, 'rgba(34,14,30,0.22)'); Bf(-0.28, -0.45, 0.07, 0.9, 'rgba(255,255,255,0.18)');
        Bf(-0.34, 0.14, 0.68, 0.06, '#5a1810'); Bf(-0.34, -0.2, 0.68, 0.06, '#5a1810'); Bf(-0.34, 0.41, 0.68, 0.05, '#7a2416'); Bf(-0.34, -0.46, 0.68, 0.05, '#5a1810');
        Pg([-0.02, 0.12, -0.14, -0.08, -0.06, -0.04, -0.1, -0.17, 0.1, -0.17, 0.14, -0.02, 0.06, -0.06, 0.08, 0.04], '#ffc93a');
        Bf(-0.2, -0.38, 0.14, 0.06, '#7a3a1c'); Bf(0.02, 0.24, 0.12, 0.05, '#7a3a1c');
      });
    },
    quiz: function () {
      return spr.quiz || sprite('quiz', 6.0, 6.4, 3.0, 0.1, function () {
        var st = mix(L ? L.P.ground : '#d9a441', '#f0dfb5', 0.5), i, a;
        g.lineCap = 'butt'; Ar(0, 3.8, 1.85, 0, PI, 0.72, st); Ar(0, 3.8, 2.19, 0, PI, 0.06, shade(st, 0.25)); Ar(0, 3.8, 1.5, 0, PI, 0.06, shade(st, -0.25));
        g.strokeStyle = shade(st, -0.25); g.lineWidth = 0.04; g.beginPath();
        for (i = 1; i < 9; i++) { a = i * PI / 9; g.moveTo(cos(a) * 1.5, 3.8 + sin(a) * 1.5); g.lineTo(cos(a) * 2.2, 3.8 + sin(a) * 2.2); }
        g.stroke(); g.lineCap = 'round';
        for (i = -1; i <= 1; i += 2) {
          B(i * 1.85 - 0.36, 0, 0.72, 3.8, st); B(i * 1.85 - 0.5, 0, 1.0, 0.4, shade(st, -0.08)); B(i * 1.85 - 0.46, 3.6, 0.92, 0.28, shade(st, 0.1));
          Bf(i * 1.85 - 0.36, 1.3, 0.72, 0.04, shade(st, -0.2)); Bf(i * 1.85 - 0.36, 2.5, 0.72, 0.04, shade(st, -0.2));
          Gl(i * 1.85 - i * 0.3 - 0.03, 0.5, 0.06, 3.0, CYAN);
        }
        B(-2.75, 4.7, 5.5, 0.8, '#1c2733'); Gl(-2.75, 5.44, 5.5, 0.05, CYAN); Gl(-2.75, 4.7, 5.5, 0.05, CYAN);
        Tx('PORTA DELLA PAROLA', 0, 5.08, min(0.38, 5.1 / textW('PORTA DELLA PAROLA')), '#eaffff');
        B(-0.3, 5.55, 0.6, 0.6, '#26394b'); Tx('?', 0, 5.84, 0.44, CYAN);
      });
    },
    // big green spiky jackfruit (for Nonna's vegan stuffat)
    jackfruit: function () {
      return spr.jackfruit || sprite('jackfruit', 1.4, 1.8, 0.7, 0.9, function () {
        var i, j, x, y;
        El(0, -0.05, 0.47, 0.63, 0.12, '#6f8a2a'); El(-0.05, 0, 0.38, 0.54, 0.12, '#93b23a');
        for (j = -5; j <= 5; j++) for (i = -3; i <= 3; i++) {
          x = i * 0.12 + (j & 1) * 0.06; y = j * 0.11 - 0.05;
          if ((x * x) / 0.16 + ((y + 0.05) * (y + 0.05)) / 0.31 > 1) continue;
          Pg([x - 0.035, y - 0.03, x, y + 0.045, x + 0.035, y - 0.03], (i + j) & 1 ? '#bcd65a' : '#5f7a22');
        }
        El(-0.17, 0.2, 0.09, 0.2, 0.3, 'rgba(255,255,255,0.22)');
        T(0.05, 0.55, 0.1, 0.74, 0.07, '#5b3a1e'); Pg([0.1, 0.72, 0.48, 0.84, 0.32, 0.6], '#4d7a3a'); Ln([0.1, 0.72, 0.42, 0.79], 0.016, '#86ad62');
      });
    },
    // steaming clay pot of jackfruit stew
    stew: function () {
      return spr.stew || sprite('stew', 1.6, 1.5, 0.8, 0.65, function () {
        Bf(-0.3, -0.52, 0.6, 0.07, '#3a2412');
        El(0, -0.12, 0.5, 0.37, 0, '#a8552b'); Bf(-0.5, -0.1, 1.0, 0.27, '#a8552b'); Bf(0.3, -0.36, 0.2, 0.5, 'rgba(34,14,30,0.14)');
        Bf(-0.63, -0.02, 0.14, 0.08, '#7a3a1c'); Bf(0.49, -0.02, 0.14, 0.08, '#7a3a1c');
        El(0, 0.16, 0.51, 0.125, 0, '#7a3a1c'); El(0, 0.17, 0.43, 0.088, 0, '#b8642a');
        Ci(-0.2, 0.17, 0.05, '#e8862a'); Ci(0.1, 0.195, 0.04, '#5d8a45'); Ci(0.25, 0.15, 0.05, '#e3cf94'); Ci(-0.02, 0.14, 0.04, '#5d8a45'); Ci(-0.3, 0.2, 0.035, '#e3cf94');
        Ln([-0.42, -0.16, -0.3, -0.06, -0.18, -0.16, -0.06, -0.06, 0.06, -0.16, 0.18, -0.06, 0.3, -0.16, 0.42, -0.06], 0.03, '#f1e3c0');
        El(-0.24, -0.25, 0.11, 0.06, 0.3, 'rgba(255,255,255,0.2)');
        T(0.2, 0.18, 0.54, 0.62, 0.05, '#8a6038');
      });
    },
    salta: function () {
      return spr.salta || sprite('salta', 3.2, 4.4, 1.6, 0.05, function () {
        var i;
        B(-0.06, 0, 0.12, 3.1, '#4a4a4c'); Bf(-0.22, 0, 0.44, 0.1, '#3a3a3d');
        g.save(); g.translate(0, 3.55); g.rotate(0.1);
        B(-1.3, -0.45, 2.6, 0.9, '#17171a');
        for (i = 0; i < 13; i++) { Bf(-1.3 + i * 0.2, 0.37, 0.2, 0.08, i % 2 ? '#17171a' : '#e8b62c'); Bf(-1.3 + i * 0.2, -0.45, 0.2, 0.08, i % 2 ? '#e8b62c' : '#17171a'); }
        Tx('SALTA!', 0, -0.02, min(0.58, 2.2 / textW('SALTA!')), '#ffd34d');
        Ci(-1.18, 0.32, 0.035, '#c9ccd2'); Ci(1.18, -0.32, 0.035, '#c9ccd2');
        g.restore();
      });
    },
    massi: function () {
      return spr.massi || sprite('massi', 2.2, 3.4, 1.1, 0.05, function () {
        B(-0.05, 0, 0.1, 2.0, '#6b6b6b'); Bf(-0.2, 0, 0.4, 0.1, '#4a4a4a');
        Pg([-0.8, 1.9, 0.8, 1.9, 0, 3.25], '#cf142b'); Pg([-0.56, 2.04, 0.56, 2.04, 0, 2.98], '#f4f1e8');
        Pg([-0.3, 2.1, -0.34, 2.75, -0.2, 2.9, -0.14, 2.1], '#17171a');
        Ci(0.08, 2.52, 0.09, '#17171a'); Ci(0.22, 2.28, 0.075, '#17171a'); Ci(0.02, 2.2, 0.06, '#17171a'); Bf(0.1, 2.07, 0.32, 0.07, '#17171a');
        B(-0.62, 1.42, 1.24, 0.4, '#17171a'); Tx('MASSI!', 0, 1.62, min(0.3, 1.1 / textW('MASSI!')), '#ffd34d');
      });
    },
    rock: function (v) {
      return spr['rock|' + v] || sprite('rock|' + v, 1.3, 1.3, 0.65, 0.65, function () {
        var c = mix(L ? L.P.rock : '#8a6a3a', L ? L.P.ground : '#d9a441', 0.3);
        if (v) Pg([-0.5, -0.2, -0.38, 0.32, 0.02, 0.5, 0.42, 0.3, 0.5, -0.14, 0.22, -0.48, -0.26, -0.46], c);
        else Pg([-0.46, -0.3, -0.5, 0.12, -0.2, 0.46, 0.26, 0.44, 0.5, 0.08, 0.4, -0.36, 0, -0.5], c);
        Pg([-0.38, 0.3, 0.02, 0.48, 0.38, 0.28, 0.02, 0.1], shade(c, 0.2)); Pg([0.48, -0.12, 0.38, 0.28, 0.02, 0.1, 0.2, -0.44], shade(c, -0.2));
        Ln([0.02, 0.1, -0.22, -0.12, -0.14, -0.4], 0.03, 'rgba(30,14,5,0.5)'); Bf(-0.3, 0.02, 0.06, 0.05, 'rgba(30,14,5,0.4)');
      });
    },
    thistle: function () {
      return spr.thistle || sprite('thistle', 1.2, 1.2, 0.6, 0.6, function () {
        var i, a;
        g.lineCap = 'round';
        for (i = 0; i < 7; i++) Ar(cos(i * 2.4) * 0.1, sin(i * 2.4) * 0.1, 0.24 + (i % 3) * 0.07, i * 1.1, i * 1.1 + 3.6, 0.022, i % 2 ? '#8a6a3a' : '#6b4f2a');
        g.strokeStyle = '#a8875a'; g.lineWidth = 0.018; g.beginPath();
        for (i = 0; i < 14; i++) { a = i * TAU / 14 + 0.2; g.moveTo(cos(a) * 0.3, sin(a) * 0.3); g.lineTo(cos(a + 0.2) * 0.5, sin(a + 0.2) * 0.5); }
        g.stroke();
        for (i = 0; i < 5; i++) Ci(cos(i * 1.3 + 0.5) * 0.4, sin(i * 1.3 + 0.5) * 0.4, 0.045, i % 2 ? '#9a7bb0' : '#c9b48a');
      });
    },
    drum: function () {
      return spr.drum || sprite('drum', 1.0, 1.2, 0.5, 0.05, function () {
        var i;
        B(-0.32, 0, 0.64, 0.95, '#4a3024'); Bf(0.16, 0, 0.16, 0.95, 'rgba(34,14,30,0.25)');
        Bf(-0.34, 0.28, 0.68, 0.05, '#2a1a12'); Bf(-0.34, 0.62, 0.68, 0.05, '#2a1a12'); Bf(-0.34, 0.9, 0.68, 0.06, '#1b120c');
        for (i = 0; i < 6; i++) Gl(-0.24 + (i % 3) * 0.2 + (i > 2 ? 0.06 : 0), 0.38 + (i > 2 ? 0.3 : 0) + (i % 2) * 0.06, 0.07, 0.07, '#ff8a2a');
        Bf(-0.26, 0.06, 0.12, 0.05, '#7a3a1c'); Bf(0.02, 0.14, 0.1, 0.04, '#7a3a1c');
      });
    },
    hall_catacomb: function () { return OBJ.cave(); },
    // the halls behind the road, 6 m wide, origin top-left (hung on the underside of the roof)
    hall_gate: function () {
      return spr.hall_gate || sprite('hall_gate', 6, 7, 0, 7, function () {
        plinthCols();
        var c1 = mix(L.stone, '#2a160b', 0.52), hi = shade(c1, 0.16), dk = shade(c1, -0.4), i;
        masonry(g, 0, 6, -7, 0, c1);
        // one tall blind arch with a wooden door, one niche with a saint's lamp; a ribbed pilaster hides the seam
        Bf(1.35, -7, 2.1, 5.2, dk); g.fillStyle = dk; g.beginPath(); g.arc(2.4, -1.8, 1.05, 0, PI); g.fill(); Ar(2.4, -1.8, 1.16, 0, PI, 0.2, hi); Bf(1.14, -7, 0.2, 5.2, hi); Bf(3.46, -7, 0.2, 5.2, hi);
        Bf(1.5, -7, 1.8, 4.9, '#4a2d18'); for (i = 0; i < 6; i++) Bf(1.5 + i * 0.3, -7, 0.04, 4.9, 'rgba(34,14,30,0.4)'); for (i = 0; i < 3; i++) { Bf(1.5, -3 - i * 1.3, 1.8, 0.12, '#23262a'); Ci(1.65, -2.94 - i * 1.3, 0.04, '#8d949c'); Ci(3.15, -2.94 - i * 1.3, 0.04, '#8d949c'); }
        Bf(4.35, -3.2, 0.9, 1.4, dk); g.fillStyle = dk; g.beginPath(); g.arc(4.8, -1.8, 0.45, 0, PI); g.fill(); Bf(4.25, -3.32, 1.1, 0.14, hi); El(4.8, -2.75, 0.16, 0.34, 0, mix(c1, '#ffffff', 0.25)); Ci(4.8, -2.3, 0.13, mix(c1, '#ffffff', 0.3)); Gl(5.02, -3.1, 0.07, 0.16, '#ffcf7a');
        Bf(0, -7, 0.62, 7, shade(c1, 0.08)); Bf(0, -7, 0.08, 7, hi); Bf(0.54, -7, 0.08, 7, dk); Bf(-0.05, -0.75, 0.75, 0.22, hi); Bf(-0.05, -0.8, 0.75, 0.06, dk); Bf(0, -0.3, 6, 0.3, hi); Bf(0, -0.34, 6, 0.06, dk);
      });
    },
    hall_fort: function () {
      return spr.hall_fort || sprite('hall_fort', 6, 7, 0, 7, function () {
        plinthCols();
        var c1 = mix(L.stone, '#1d110a', 0.62), hi = shade(c1, 0.16), dk = shade(c1, -0.45), i, j;
        masonry(g, 0, 6, -7, 0, c1);
        // casemate: a wide vault with a grated window, powder barrels and a pyramid of cannonballs
        Bf(1.1, -7, 4.2, 5.4, mix(c1, '#000000', 0.32)); g.fillStyle = mix(c1, '#000000', 0.32); g.beginPath(); g.ellipse(3.2, -1.6, 2.1, 1.15, 0, 0, PI); g.fill();
        g.strokeStyle = hi; g.lineWidth = 0.24; g.beginPath(); g.ellipse(3.2, -1.6, 2.2, 1.25, 0, 0, PI); g.stroke(); for (i = 1; i < 12; i++) { var a = i * PI / 12; Ln([3.2 + cos(a) * 2.08, -1.6 + sin(a) * 1.13, 3.2 + cos(a) * 2.32, -1.6 + sin(a) * 1.37], 0.03, dk); }
        Bf(2.6, -2.5, 1.2, 0.95, mix(L.P.skyBottom, L.night ? '#1a2440' : '#ffffff', L.night ? 0.5 : 0.15)); Bf(2.6, -2.5, 1.2, 0.4, mix(L.P.skyBottom, L.P.far, 0.6)); for (i = 0; i < 5; i++) Bf(2.62 + i * 0.28, -2.55, 0.05, 1.05, '#1b1d20'); Bf(2.5, -2.62, 1.4, 0.12, hi);
        g.fillStyle = 'rgba(190,215,230,0.07)'; g.beginPath(); g.moveTo(2.6, -2.5); g.lineTo(3.8, -2.5); g.lineTo(4.6, -7); g.lineTo(2.0, -7); g.fill();
        for (j = 0; j < 3; j++) for (i = 0; i < 3 - j; i++) { Ci(1.65 + i * 0.36 + j * 0.18, -4.0 + j * 0.3, 0.18, '#26282c'); Ci(1.6 + i * 0.36 + j * 0.18, -3.95 + j * 0.3, 0.05, '#5a5f66'); }
        Bf(1.3, -4.32, 1.4, 0.14, '#3e2816');
        for (i = 0; i < 2; i++) { El(4.1 + i * 0.62, -3.85, 0.28, 0.42, 0, '#5a371c'); Bf(3.83 + i * 0.62, -3.7, 0.54, 0.06, '#2b2d31'); Bf(3.83 + i * 0.62, -4.06, 0.54, 0.06, '#2b2d31'); }
        Bf(3.7, -4.36, 1.4, 0.12, '#3e2816');
        Bf(0, -7, 0.8, 7, shade(c1, 0.06)); Bf(0, -7, 0.1, 7, hi); Bf(0.7, -7, 0.1, 7, dk); Bf(-0.05, -1.0, 0.95, 0.24, hi); Bf(0, -0.24, 6, 0.24, hi);
      });
    },
    hall_cave: function () {
      return spr.hall_cave || sprite('hall_cave', 6, 7, 0, 7, function () {
        var c1 = mix(rockCol(), '#0a0503', L.under ? 0.35 : 0.55), hi = shade(c1, 0.14), i, x, h, blue = L.theme === 'cave' ? '#7de8ff' : '#ffcf7a';
        rockFace(g, -0.1, 6.1, -7.1, 0.1, c1, (L.seed + 13) % 89);
        g.fillStyle = 'rgba(34,14,30,0.35)'; g.beginPath(); g.moveTo(1.2, -7); g.quadraticCurveTo(1.0, -2.2, 2.3, -1.9); g.quadraticCurveTo(3.7, -1.7, 3.9, -4); g.quadraticCurveTo(4.1, -6, 4.8, -7); g.closePath(); g.fill();
        for (i = 0; i < 7; i++) { x = 0.3 + i * 0.86 + hash(i, 5) * 0.3; h = 0.5 + hash(i, 9) * 1.3; Pg([x - 0.22, 0.05, x + 0.24, 0.05, x + 0.05, -h], hi); Pg([x + 0.04, 0.05, x + 0.24, 0.05, x + 0.05, -h], 'rgba(34,14,30,0.35)'); }
        for (i = 0; i < 6; i++) Ln([0, -1.2 - i * 0.95 + hash(i, 3) * 0.3, 2, -1.35 - i * 0.95 + hash(i, 4) * 0.3, 4, -1.15 - i * 0.95 + hash(i, 6) * 0.3, 6, -1.2 - i * 0.95 + hash(i, 3) * 0.3], 0.03, 'rgba(255,220,170,0.08)');
        // a cluster of crystals (sea caves: blue, dry caves: honey calcite) and a ledge with rubble
        for (i = 0; i < 5; i++) { x = 4.72 + i * 0.17; h = 0.28 + hash(i, 21) * 0.5; g.globalAlpha = 0.55; Pg([x - 0.09, -4.5, x + 0.09, -4.5, x + 0.06 + (i - 2) * 0.09, -4.5 + h * 0.8, x + (i - 2) * 0.11, -4.5 + h, x - 0.08 + (i - 2) * 0.09, -4.5 + h * 0.8], shade(blue, -0.35)); g.globalAlpha = 0.4; Pg([x - 0.05, -4.5, x + 0.0, -4.5, x + (i - 2) * 0.1, -4.5 + h * 0.9], blue); g.globalAlpha = 1; }
        for (i = 0; i < 5; i++) El(0.35 + i * 0.24, -4.6 + hash(i, 31) * 0.08, 0.17, 0.12, 0, i % 2 ? hi : shade(c1, -0.25));
      });
    },
    hall_hangar: function () {
      return spr.hall_hangar || sprite('hall_hangar', 6, 7, 0, 7, function () {
        var c1 = mix(steelCol(), '#0c0a0a', 0.6), hi = shade(c1, 0.2), dk = shade(c1, -0.5), i;
        steelSheet(g, 0, 6, -7, 0, c1);
        // strip windows, a crane rail, crates and an engine on a stand, a truss rib at the seam
        Bf(1.0, -1.9, 4.6, 0.9, L.arcaDeck ? '#d9703a' : '#8fa6bd'); Bf(1.0, -1.9, 4.6, 0.35, L.arcaDeck ? '#8a3a20' : '#5b6f84'); for (i = 0; i < 6; i++) Bf(1.0 + i * 0.92 - 0.04, -1.95, 0.08, 1, dk); Bf(0.95, -2.0, 4.7, 0.1, dk); Bf(0.95, -1.02, 4.7, 0.08, dk);
        Bf(0, -2.55, 6, 0.22, '#23272c'); Bf(0, -2.37, 6, 0.05, hi); T(4.6, -2.6, 4.6, -3.4, 0.04, '#17191c'); Ar(4.6, -3.55, 0.14, -2.4, 1.2, 0.06, '#d9a92e');
        Bf(1.1, -4.4, 1.0, 0.9, '#6a4524'); Bf(1.1, -4.4, 1.0, 0.09, '#3e2816'); Bf(1.1, -3.6, 1.0, 0.09, '#8a5c32'); Ln([1.15, -4.3, 2.05, -3.55], 0.07, '#3e2816'); Bf(2.2, -4.4, 0.7, 0.6, '#59723f'); Bf(2.2, -4.12, 0.7, 0.06, '#e8e2d0');
        Ci(3.9, -3.85, 0.42, '#2f343a'); for (i = 0; i < 7; i++) T(3.9, -3.85, 3.9 + cos(i * TAU / 7) * 0.52, -3.85 + sin(i * TAU / 7) * 0.52, 0.12, '#58616b'); Ci(3.9, -3.85, 0.17, '#b0623a'); T(3.6, -4.4, 3.9, -3.9, 0.07, dk); T(4.2, -4.4, 3.9, -3.9, 0.07, dk);
        Bf(0, -7, 0.55, 7, shade(c1, 0.06)); Bf(0, -7, 0.1, 7, hi); Bf(0.45, -7, 0.1, 7, dk); for (i = 0; i < 9; i++) Ln([0.1, -i * 0.8, 0.45, -i * 0.8 - 0.8], 0.05, dk); for (i = 0; i < 9; i++) Ci(0.05, -0.4 - i * 0.8, 0.03, '#9aa2ab');
      });
    },
    // hall lights: iron lantern (gates, forts) and a hangar lamp, origin at the flame
    lantern: function () {
      return spr.lantern || sprite('lantern', 0.7, 1.1, 0.35, 0.45, function () {
        T(0, 0.3, 0, 0.6, 0.04, '#1b1d20'); T(0, 0.6, 0.0, 0.62, 0.05, '#1b1d20'); Pg([-0.2, 0.18, 0.2, 0.18, 0, 0.38], '#23262a');
        Bf(-0.15, -0.22, 0.3, 0.4, '#ffd98a'); Bf(-0.08, -0.18, 0.16, 0.3, '#fff3cf'); Bf(-0.18, -0.26, 0.36, 0.07, '#23262a'); Bf(-0.17, -0.22, 0.04, 0.4, '#23262a'); Bf(0.13, -0.22, 0.04, 0.4, '#23262a'); Bf(-0.02, -0.22, 0.04, 0.4, 'rgba(35,38,42,0.7)');
      });
    },
    lampcone: function () {
      return spr.lampcone || sprite('lampcone', 4.4, 4, 2.2, 4, function () {
        for (var i = 0; i < 6; i++) { g.fillStyle = 'rgba(255,233,176,0.035)'; g.beginPath(); g.moveTo(-0.2 - i * 0.04, 0); g.lineTo(0.2 + i * 0.04, 0); g.lineTo(0.7 + i * 0.28, -3.9 + i * 0.2); g.lineTo(-0.7 - i * 0.28, -3.9 + i * 0.2); g.closePath(); g.fill(); }
      });
    },
    hlamp: function () {
      return spr.hlamp || sprite('hlamp', 1.0, 1.0, 0.5, 0.3, function () {
        T(0, 0.2, 0, 0.7, 0.035, '#1b1d20'); Pg([-0.42, 0, 0.42, 0, 0.16, 0.24, -0.16, 0.24], '#3c444c'); Bf(-0.42, -0.02, 0.84, 0.05, '#23272c'); Bf(-0.2, -0.08, 0.4, 0.08, '#fff1c0');
      });
    },
    torch: function () {
      return spr.torch || sprite('torch', 0.8, 1.0, 0.4, 0.7, function () {
        T(0, -0.6, 0, -0.1, 0.06, '#2a2a2a'); T(-0.18, -0.6, 0.18, -0.6, 0.05, '#2a2a2a');
        Pg([-0.16, 0, 0.16, 0, 0.1, -0.18, -0.1, -0.18], '#3a2e26'); Bf(-0.18, -0.02, 0.36, 0.05, '#55473a');
      });
    },
    cave: function () {
      // catacomb back wall tile, 6 x 4.5 m, origin top-left: pillar, lintel, two rows of arched grave niches
      return spr.cave || sprite('cave', 6, 4.5, 0, 4.5, function () {
        var P = L ? L.P : DEF_PAL, c1 = mix(mix(P.rock, P.ground, 0.25), '#120a06', 0.66), c2 = shade(c1, 0.12), dk = 'rgba(34,14,30,0.55)', i, j, x, y;
        Bf(0, -0.5, 6, 0.5, c1); Bf(0, -0.56, 6, 0.06, c2);
        Bf(0, -4.5, 0.6, 4.5, c1); Bf(0.5, -4.5, 0.1, 4.5, 'rgba(34,14,30,0.4)'); Bf(0, -4.5, 0.08, 4.5, c2); Bf(-0.0, -0.9, 0.75, 0.3, c2);
        for (j = 0; j < 2; j++) for (i = 0; i < 3; i++) {
          x = 1.15 + i * 1.6; y = -1.95 - j * 1.45;
          g.fillStyle = dk; g.fillRect(x, y, 1.25, 0.6); g.beginPath(); g.arc(x + 0.625, y + 0.6, 0.625, 0, PI); g.fill();
          Ar(x + 0.625, y + 0.6, 0.66, 0.2, PI - 0.2, 0.05, c2); Bf(x - 0.06, y - 0.07, 1.37, 0.07, c2);
          if ((i + j * 2) % 3 === 0) { Ci(x + 0.4, y + 0.17, 0.15, 'rgba(214,202,172,0.5)'); Bf(x + 0.33, y + 0.14, 0.05, 0.05, dk); Bf(x + 0.43, y + 0.14, 0.05, 0.05, dk); Bf(x + 0.6, y + 0.03, 0.4, 0.06, 'rgba(214,202,172,0.4)'); }
          else if ((i + j) % 3 === 1) { El(x + 0.8, y + 0.22, 0.14, 0.2, 0, 'rgba(160,90,50,0.55)'); Bf(x + 0.74, y + 0.4, 0.12, 0.1, 'rgba(160,90,50,0.55)'); }
        }
        g.globalAlpha = 0.35; maltCross(0.3, -2.6, 0.2, '#a8392b'); g.globalAlpha = 1;
        Ln([3.0, -3.7, 3.2, -3.3, 3.05, -2.9], 0.025, 'rgba(34,14,30,0.5)');
      });
    },
    officina: function () {
      return spr.officina || sprite('officina', 13, 8.4, 6.5, 0.1, pOfficina);
    },
    sign: function (o) {
      var lg = 'it'; try { lg = RB.italian.learn() || 'it'; } catch (e) { lg = 'it'; }      // signs speak the learned language
      var key = 'sign|' + lg + '|' + o.id;
      if (spr[key]) return spr[key];
      var txt = String(o[lg] || o.it || ''), lines = [txt], mid, i, best = -1;
      if (txt.length > 15) {
        mid = txt.length / 2;
        for (i = 0; i < txt.length; i++) if (txt.charAt(i) === ' ' && (best < 0 || abs(i - mid) < abs(best - mid))) best = i;
        if (best > 0) lines = [txt.slice(0, best), txt.slice(best + 1)];
      }
      return sprite(key, 5.0, 3.9, 2.5, 0.05, function () {
        var wm = 0, k, fs, bw, bh, q;
        for (k = 0; k < lines.length; k++) wm = max(wm, textW(lines[k]));
        fs = clamp(4.0 / max(wm, 0.01), 0.2, 0.44); bw = clamp(wm * fs + 0.6, 1.8, 4.7); bh = lines.length > 1 ? 1.5 : 1.0;
        var eb = wart(lines.length > 1 ? 'sign_b' : 'sign_a'), ep = wart('sign_post'), sc = eb ? eb.img.naturalWidth / eb.w : 1, hw = bw * 30, sh = eb ? eb.h : 0;
        if (eb && ep) {          // painted enamel: both ends of the board, the middle taken out for short names
          g.save(); g.scale(1 / 60, -1 / 60); g.imageSmoothingQuality = 'high'; g.drawImage(ep.img, -ep.w / 2, -128, ep.w, ep.h);
          g.drawImage(eb.img, 0, 0, hw * sc, eb.img.naturalHeight, -hw, -119 - sh, hw, sh); g.drawImage(eb.img, (eb.w - hw) * sc, 0, hw * sc, eb.img.naturalHeight, 0, -119 - sh, hw, sh); g.restore();
          for (k = 0; k < lines.length; k++) { q = 2.0 + bh / 2 + (lines.length > 1 ? (0.5 - k) * fs * 1.15 : 0) - fs * 0.04; Tx(lines[k], 0.018, q - 0.022, fs * 0.96, 'rgba(18,14,48,0.55)'); Tx(lines[k], 0, q, fs * 0.96, '#f6f1e4'); }
          if (L.night) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = L.def && L.def.theme === 'futuro' ? 'rgba(30,24,60,0.18)' : 'rgba(20,22,72,0.32)'; g.fillRect(-4, -1, 8, 7); g.globalCompositeOperation = 'source-over'; }
          return;
        }
        B(-0.07, 0, 0.14, 2.1, '#6b6b6b'); Bf(-0.2, 0, 0.4, 0.1, '#4a4a4a');
        B(-bw / 2, 2.0, bw, bh, '#1d4f9e');
        Bf(-bw / 2 + 0.07, 2.07, bw - 0.14, 0.04, '#f1f5ff'); Bf(-bw / 2 + 0.07, 2.0 + bh - 0.11, bw - 0.14, 0.04, '#f1f5ff');
        Bf(-bw / 2 + 0.07, 2.07, 0.04, bh - 0.14, '#f1f5ff'); Bf(bw / 2 - 0.11, 2.07, 0.04, bh - 0.14, '#f1f5ff');
        Bf(-bw / 2 + 0.3, 2.0, 0.08, 0.3, 'rgba(122,58,28,0.55)'); Bf(bw / 2 - 0.5, 2.0 + bh - 0.35, 0.3, 0.06, 'rgba(122,58,28,0.5)');
        Ci(-bw / 2 + 0.18, 2.0 + bh - 0.2, 0.035, '#c9ccd2'); Ci(bw / 2 - 0.18, 2.2, 0.035, '#c9ccd2');
        for (k = 0; k < lines.length; k++) Tx(lines[k], 0, 2.0 + bh / 2 + (lines.length > 1 ? (0.5 - k) * fs * 1.15 : 0) - fs * 0.04, fs, '#ffffff');
      });
    },
    finish: function () {
      return spr.finish || sprite('finish', 6.8, 6.2, 3.4, 0.1, function () {
        var i, j;
        for (i = -1; i <= 1; i += 2) { B(i * 2.75 - 0.17, 0, 0.34, 4.9, '#2b2c30'); B(i * 2.75 - 0.3, 0, 0.6, 0.3, '#3d4046'); Gl(i * 2.75 - 0.03, 0.5, 0.06, 3.3, ORANGE); }
        for (i = 0; i < 12; i++) for (j = 0; j < 2; j++) Bf(-2.94 + i * 0.49, 4.0 + j * 0.49, 0.49, 0.49, (i + j) % 2 ? '#f4f1e8' : '#17171a');
        Bf(-2.94, 4.94, 5.88, 0.06, '#e8b62c'); Bf(-2.94, 3.96, 5.88, 0.06, '#e8b62c');
        B(-1.35, 5.05, 2.7, 0.56, '#b3321f'); Tx('ARRIVO', 0, 5.32, 0.36, '#ffffff');
        Pg([-2.75, 4.98, -2.75, 5.7, -2.2, 5.34], '#cf142b'); Pg([2.75, 4.98, 2.75, 5.7, 3.3, 5.34], '#f4f1e8');
      });
    }
  };

  // hand-painted lettering: every glyph a little off, a brush shadow, the odd paint drip
  function handPaint(str, x, y, size, col, seed) {
    var i, ch, w;
    for (i = 0; i < str.length; i++) {
      ch = str.charAt(i); w = textW(ch) * size;
      if (ch !== ' ') {
        g.save(); g.translate(x + w / 2, y + (hash(i, seed + 3) - 0.5) * size * 0.14); g.rotate((hash(i, seed) - 0.5) * 0.16);
        Tx(ch, 0.035, -0.035, size, 'rgba(20,10,5,0.55)'); Tx(ch, 0, 0, size * (0.94 + hash(i, seed + 5) * 0.12), col);
        g.restore();
        if (hash(i, seed + 9) < 0.3) Bf(x + w * 0.4, y - size * 0.5 - 0.1 - hash(i, seed + 11) * 0.2, 0.035, 0.12 + hash(i, seed + 11) * 0.2, col);
      } else w = size * 0.34;
      x += w * 1.04;
    }
    return x;
  }
  // ---- painted things on the road (art-src/road → img/road). Every one of them keeps its drawn version above as a stand-in while a picture is missing.
  // name: [picture, units per metre, own light]; a list of pictures = one per kind
  var ROAD = { barrel: ['barrel', 50, 0.35], stew: ['stew', 50, 1], jackfruit: ['jackfruit', 50, 1], thistle: ['thistle', 50, 0], drum: ['drum', 50, 0.2], torch: ['torch', 50, 0.3], lantern: ['lantern', 50, 0.7], hlamp: ['hlamp', 50, 0.4],
      salta: ['salta', 40, 0.5], massi: ['massi', 40, 0.6], finish: ['finish', 40, 0.4], officina: ['officina', 40, 0.3] },
    ROADX = { deck: ['deck', 40, 0.1], bare: ['bare', 40, 0], gravel: ['gravel', 40, 0], mud: ['mud', 40, 0], turf: ['turf', 40, 0], teeth: ['teeth', 40, 0], hdoor: ['hdoor', 40, 0], hpost: ['hpost', 40, 0.2], vent: ['vent', 40, 0], rotor: ['rotor', 40, 0.3], chev: ['chev', 40, 1], sock: ['sock', 40, 0.4], sockpole: ['sockpole', 40, 0], cap: ['cap', 40, 0], lip: ['lip', 30, 0], oil: ['oil', 40, 0.3], wreck: ['wreck', 40, 0.2], ramp: ['ramp', 40, 0.2], hazard: ['hazard', 50, 0.3], stone: ['stone_a', 32, 1] },
    ROADV = { fuel: [{ petrol: 'fuel_p', hybrid: 'fuel_h' }, 'fuel_b', 50, 1, 'fuel|'], crate: [['crate_a', 'crate_q'], 'crate_q', 50, 1, 'crate|'], rock: [['rock0', 'rock1'], 'rock1', 50, 0.2, 'rock|'], gear: [['gear0', 'gear1', 'gear2'], 'gear2', 50, 1, 'scrap|'],
      boost: [['boost_o', 'boost_c'], 'boost_c', 50, 0.6, 'boost|'], spike: [['spike0', 'spike1'], 'spike1', 60, 0.7, 'spike|'], guze: [['guze0', 'guze1', 'guze2', 'guze3'], 'guze0', 65, 0.4, 'guze|'] },
    GUZE_W = [0, 1, 2, 3, 2, 1],
    ROADO = { scrap: ['gear0', 'gear1', 'gear2'], fuel: ['fuel_p', 'fuel_b', 'fuel_h'], crate: ['crate_a', 'crate_q'], barrel: ['barrel'], stew: ['stew'], jackfruit: ['jackfruit'], trickramp: ['salta', 'chev'], rockfall: ['massi', 'rock0', 'rock1'], windzone: ['sock', 'sockpole'], oil: ['oil'], spikes: ['spike0', 'spike1'],
      boost: ['boost_o', 'boost_c'], nativos_cafe: ['cafe'], cafe: ['cafe'], nativo: ['cafe'], officina: ['officina'], garage: ['officina'], trip: ['officina', 'guze0', 'guze1', 'guze2', 'guze3'],
      hangar: ['hlamp', 'hazard', 'hdoor', 'hpost', 'vent'], gate: ['lantern'], fort: ['lantern'], cave: ['torch', 'lip', 'teeth', 'turf'], catacomb: ['torch', 'lip', 'teeth', 'turf'],
      sf_mud: ['mud'], sf_rock: ['bare'], sf_gravel: ['gravel'], fan: ['fan', 'rotor'], bridge: ['deck'], car_wreck: ['wreck'], ramp: ['ramp', 'hazard'], temple_stone: ['stone_a'], rock: ['stone_a'], boulder: ['stone_a'], block: ['stone_a'] };
  ROADO.boostpad = ROADO.turbo = ROADO.rampa_turbo = ROADO.boost;
  (function () {
    Object.keys(ROAD).forEach(function (n) { var old = OBJ[n], r = ROAD[n]; OBJ[n] = function () { return spr[n] || artSprite(n, 'road/' + r[0], r[1], r[2]) || old(); }; });
    Object.keys(ROADX).forEach(function (n) { var r = ROADX[n], key = 'rd_' + n; OBJ[n] = function () { return spr[key] || artSprite(key, 'road/' + r[0], r[1], r[2]); }; });      // null while it is missing
    Object.keys(ROADV).forEach(function (n) { var r = ROADV[n], old = OBJ[n]; OBJ[n] = function (v) { return spr[r[4] + v] || artSprite(r[4] + v, 'road/' + (r[0][v] || r[1]), r[2], r[3]) || (old ? old(v) : null); }; });
    var scrap = OBJ.scrap; OBJ.scrap = function (v) { return OBJ.gear(v >= 4 ? 2 : v >= 2 ? 1 : 0) || scrap(v); };
  })();
  // the pictures of this group a level really uses
  function roadList(def, o, ceils, sol) {
    var l = ['finish', 'thistle', 'drum', 'cap'], i, wall = def && def.kind === 'trip';
    function add(k) { var a = ROADO.hasOwnProperty(k) && ROADO[k]; for (var n = 0; a && n < a.length; n++) if (l.indexOf(a[n]) < 0) l.push(a[n]); }
    if (wall) add('trip');
    for (i = 0; i < o.length; i++) if (o[i]) { add(o[i].type); if (o[i].type === 'surface') add(o[i].kind === 'mud' || o[i].kind === 'rock' ? 'sf_' + o[i].kind : 'sf_gravel'); if (o[i].fan) add('fan'); if (o[i].type === 'nativos_cafe') wall = true; if (o[i].type === 'deco') { add(o[i].kind); if ((DGND[o[i].kind] || DGND[DECO_ALIAS[o[i].kind]] || [0, 0])[1] === 2) wall = true; } }
    for (i = 0; ceils && i < ceils.length; i++) add(ceils[i].sty);
    for (i = 0; sol && i < sol.length; i++) if (sol[i]) add(sol[i].kind || 'rock');
    l = l.map(function (n) { return 'road/' + n; }); if (wall) l.push('tile_stone'); return l;
  }
  // a ledge of cut stone from x0 to x1, its upper edge at y
  function capStrip(x0, x1, y, k) {
    var s = OBJ.cap(), p = view.ppm, x, w, a; if (!s) return false;
    for (x = max(x0, x0 + floor((V.wx0 - x0) / (s.w * k)) * s.w * k); x < x1 && x < V.wx1; x += w) { w = min(s.w * k, x1 - x); a = w / (s.w * k); ctx.drawImage(s.cv, 0, 0, max(1, s.cv.width * a), s.cv.height, sx(x), sy(y), w * p + 0.5, s.h * k * p); }
    return true;
  }
  // a block of the painted wall with its ledge: plinths under houses, battlements
  function stoneArt(x0, x1, top, bot, k) {
    var s = wallTile('gate'), p = view.ppm, X = sx(x0), Y = sy(top), w = (x1 - x0) * p, h = (top - bot) * p; if (!s.art || !OBJ.cap()) return false;
    ctx.save(); ctx.beginPath(); ctx.rect(X, Y, w, h); ctx.clip(); fillWall(s, x0, x1, bot, top);
    ctx.fillStyle = 'rgba(40,16,34,0.3)'; ctx.fillRect(X + w - 0.16 * p, Y, 0.16 * p, h); ctx.restore();
    return capStrip(x0 - 0.07 * k, x1 + 0.07 * k, top + 0.05, k);
  }
  var FLID = ['boss/fl0', 'boss/fl1', 'boss/fl2', 'boss/fl3', 'boss/fl4', 'boss/fl5'];
  function flameArt(wx, wy, s, seed) {      // the painted flame of the bosses (always loaded), leaning with the wind
    var e, n = floor(twos() + abs(seed) * 7), p = view.ppm, w = s * p * 0.4, h = s * p * 1.12;
    if (!RB.artIndex || !RB.artIndex['boss/fl0'] || !mod('paint', 'art')) return false;
    e = RB.paint.art(FLID[n % 6]); if (!e || !e.ready || !e.img) return false;
    ctx.save(); ctx.transform(floor(abs(seed)) & 1 ? -1 : 1, 0, -clamp(wind.v * 0.04, -0.6, 0.6), 1, sx(wx), sy(wy)); ctx.drawImage(e.img, -w * 1.75, -h * 1.22, w * 3.5, h * 1.24); ctx.restore();
    return true;
  }
  // boulders at the mouth of a cave: d = 1 the cave lies on the right of x0
  function lipArt(x0, d, top, bot) {
    var s = OBJ.lip(), p = view.ppm, k; if (!s) return false;
    k = (top - bot) / 6; ctx.save(); ctx.translate(sx(x0), sy(top)); ctx.scale(d, 1);
    ctx.drawImage(s.cv, -s.ax * p, -(s.h - s.ay) * k * p, s.w * p, s.h * k * p); ctx.restore(); return true;
  }
  // a painted strip along the straight line from (xa, ya) to (xb, yb); its pattern is fixed to the world
  function stripSeg(s, xa, ya, xb, yb) {
    var p = view.ppm, x = xa, u, w, q = s.cv.width / s.w; if (sx(xb) < 0 || sx(xa) > W) return;
    ctx.save(); ctx.transform(1, (ya - yb) / (xb - xa), 0, 1, sx(xa), sy(ya));
    while (x < xb - 0.002) { u = pmod(x, s.w); w = min(s.w - u, xb - x); if (w < 0.002) w = 0.002; ctx.drawImage(s.cv, u * q, 0, max(1, w * q), s.cv.height, (x - xa) * p, -(s.h - s.ay) * p, w * p + 0.6, s.h * p); x += w; }
    ctx.restore();
  }
  function surfArt(name, a, b, o) {      // the strip on the road between a and b, thinning out at both ends of the zone
    var s = OBJ[name](), x, e, ya, yb; if (!s) return false;
    for (x = a, ya = groundY(a); x < b; x = e, ya = yb) { e = min(b, (floor(x / 0.4 + 0.001) + 1) * 0.4); yb = groundY(e); if (ya != null && yb != null) { ctx.globalAlpha = clamp((o.w / 2 - abs((x + e) / 2 - o.x)) / 1.3, 0.08, 1); stripSeg(s, x, ya, e, yb); } }
    ctx.globalAlpha = 1; return true;
  }
  // the lower edge of a roof slab, in its own coordinates (x along the edge, y up into the stone); up = how high the picture's top line lies
  function slabEdge(c, name, wx, el, up) {
    var s, was = artFor, x = 0, u, w, q; artFor = 'tile'; try { s = OBJ[name](); } finally { artFor = was; } if (!s) return false;
    q = s.cv.width / s.w; c.save(); c.scale(1, -1);
    while (x < el - 0.002) { u = pmod(wx + x, s.w); w = max(0.002, min(s.w - u, el - x)); c.drawImage(s.cv, u * q, 0, max(1, w * q), s.cv.height, x, -(s.h - s.ay) - up, w + 0.01, s.h); x += w; }
    c.restore(); return true;
  }
  function oilArt(x, w) {      // follows the road in eight pieces
    var s = OBJ.oil(), p = view.ppm, i, a, ga, gb, st = w / 8, cw; if (!s) return false; cw = s.cv.width / 8;
    for (i = 0; i < 8; i++) {
      a = x - w / 2 + i * st; ga = groundY(a); gb = groundY(a + st); if (ga == null || gb == null) continue;
      ctx.save(); ctx.transform(1, (ga - gb) / st, 0, 1, sx(a), sy(ga)); ctx.drawImage(s.cv, i * cw, 0, cw, s.cv.height, 0, -(s.h - s.ay) * p, st * p + 0.6, s.h * p); ctx.restore();
    }
    return true;
  }
  // ---- bodies the wheels ride over, painted into the tile of the ground. The path of the collision is already the clip, c is in metres with y up. 0 = not painted, 1 = stone, 2 = finished
  var WRECK_K = [0, 1.55, 2.4, 3.25, 4.5];
  function solidArt(c, kind, poly, bb, base, ccw) {
    var s, i, k, w = bb.x1 - bb.x0, h = bb.y1 - bb.y0, f = hash(floor(bb.x0 * 3), 41) < 0.5, u, n = poly.length, xs, x, was = artFor;
    function pic(sp, x0, x1, H, a, b) {      // the part a..b (metres in the picture) between x0 and x1, H = what one metre of height becomes
      var q = sp.cv.width / sp.w; c.save(); c.translate(x0, bb.y0); c.scale(1, -1); c.drawImage(sp.cv, (a + sp.ax) * q, 0, (b - a) * q, sp.cv.height, 0, -(sp.h - sp.ay) * H, x1 - x0 + 0.01, sp.h * H); c.restore();
    }
    artFor = 'tile';
    try {
      if (kind === 'car_wreck') {
        if (!(s = OBJ.wreck()) || w < 1) return 0; if (n !== 5) { pic(s, bb.x0, bb.x1, h / 0.98, 0, 4.5); return 2; }
        xs = poly.map(function (q) { return q[0]; }).sort(function (a, b) { return a - b; });
        c.save(); if (f) { c.translate(bb.x0 + bb.x1, 0); c.scale(-1, 1); xs = xs.map(function (q) { return bb.x0 + bb.x1 - q; }).reverse(); }
        for (i = 0; i < 4; i++) if (xs[i + 1] > xs[i]) pic(s, xs[i], xs[i + 1], h / 0.96, WRECK_K[i], WRECK_K[i + 1]);
        c.restore(); return 2;
      }
      if (kind === 'bridge') {      // a leaning beam: the picture leans with it
        if (n !== 4 || abs(poly[3][0] - poly[0][0]) > 0.02 || w < 0.5 || !(s = OBJ.deck())) return 0;
        c.save(); c.transform(1, (poly[2][1] - poly[3][1]) / (poly[2][0] - poly[3][0]), 0, 1, poly[3][0], poly[3][1]); if (f) { c.translate(poly[2][0] - poly[3][0], 0); c.scale(-1, 1); }
        k = abs(poly[3][1] - poly[0][1]) / 0.32; c.scale(1, -1); c.drawImage(s.cv, 0, -(s.h - s.ay) * k, abs(poly[2][0] - poly[3][0]) + 0.01, s.h * k); c.restore(); return 2;
      }
      if (kind === 'ramp') {
        if (!(s = OBJ.ramp()) || !(u = OBJ.hazard())) return 0;
        for (i = 1, k = poly[0]; i < n; i++) if (poly[i][1] > k[1]) k = poly[i];
        c.save(); if (k[0] < (bb.x0 + bb.x1) / 2) { c.translate(bb.x0 + bb.x1, 0); c.scale(-1, 1); } pic(s, bb.x0, bb.x1, h / 0.82, 0, 2.31); c.restore();
        for (i = 0; i < n; i++) {
          var a = poly[i], b = poly[(i + 1) % n], t; if ((ccw ? a[0] - b[0] : b[0] - a[0]) < 0.1) continue; if (a[0] > b[0]) { t = a; a = b; b = t; }
          t = Math.hypot(b[0] - a[0], b[1] - a[1]); c.save(); c.translate(a[0], a[1]); c.rotate(atan2(b[1] - a[1], b[0] - a[0])); c.scale(1, -1);
          for (x = 0; x < t; x += u.w) c.drawImage(u.cv, x, 0.02, u.w + 0.01, 0.17); c.restore();
        }
        return 2;
      }
      if (kind === 'temple_stone' || kind === 'rock' || kind === 'boulder' || kind === 'block') {
        if (!(s = OBJ.stone())) return 0;
        k = clamp(h / 1, 0.7, 2); c.fillStyle = shade(base, 0.3); c.fillRect(bb.x0, bb.y0, w, h); c.save(); c.globalCompositeOperation = 'multiply';
        for (x = bb.x0 - hash(floor(bb.x0 * 3), 43) * 3 * k, i = 0; x < bb.x1; x += s.w * k, i++) for (u = bb.y1; u > bb.y0; u -= s.h * k) {
          c.save(); c.translate(x + (i & 1 ? s.w * k : 0), u); c.scale(i & 1 ? -1 : 1, -1); c.drawImage(s.cv, 0, 0, s.w * k, s.h * k + 0.01); c.restore();
        }
        c.restore(); return 1;
      }
    } finally { artFor = was; }
    return 0;
  }
  // the mechanic's garage at the end of a trip: limestone hall, rusty roof, open roller door, painted sign
  function pOfficina() {
    var P = L ? L.P : DEF_PAL, wall = mix(P.ground, '#f0dfb5', 0.5), w2 = shade(wall, -0.1), i, j, x, cols = ['#b3261e', '#2a66c0', '#d8b04a', '#5d8a45'];
    B(3.6, 0, 2.4, 2.6, shade(wall, -0.06)); Pg([3.5, 2.6, 6.25, 2.6, 6.25, 2.9, 3.5, 3.35], '#7d3b1e'); Ln([3.5, 3.35, 6.25, 2.9], 0.05, '#b0623a');
    for (i = 0; i < 4; i++) { El(4.9, 0.18 + i * 0.3, 0.55, 0.17, 0, '#17171a'); El(4.9, 0.2 + i * 0.3, 0.3, 0.07, 0, '#3a3a3d'); }
    B(-5.2, 0, 8.8, 4.6, wall);
    for (j = 0; j < 9; j++) { Bf(-5.2, j * 0.5, 8.8, 0.03, shade(wall, -0.2)); for (x = -5.2 + (j % 2) * 0.45; x < 3.55; x += 0.9) Bf(x, j * 0.5, 0.03, 0.5, shade(wall, -0.16)); }
    Bf(3.1, 0, 0.5, 4.6, w2);
    Pg([-5.5, 4.6, 3.9, 4.6, 3.9, 5.0, -5.5, 5.5], '#7d3b1e');
    for (x = -5.4; x < 3.9; x += 0.32) Bf(x, 4.6, 0.06, 0.88 - (x + 5.4) * 0.052, 'rgba(40,16,6,0.35)');
    Ln([-5.5, 5.5, 3.9, 5.0], 0.07, '#b0623a'); Bf(-2.0, 4.7, 0.7, 0.3, '#3f7d78'); Bf(1.2, 4.66, 0.5, 0.22, '#5c4630');
    Bf(2.3, 4.9, 0.3, 1.25, '#3d4046'); Bf(2.22, 6.1, 0.46, 0.1, '#2b2c30');
    // open roller door with a warm interior
    Bf(-4.4, 0, 4.6, 3.3, '#1a0f0a'); Bf(-4.4, 0, 4.6, 1.6, '#3a1e0e'); Bf(-4.4, 0, 4.6, 0.7, '#5a2e12');
    Bf(-3.9, 1.9, 1.5, 0.06, '#0d0806'); Bf(-3.9, 2.45, 1.5, 0.06, '#0d0806');
    for (i = 0; i < 4; i++) { Bf(-3.8 + i * 0.36, 1.96, 0.22, 0.3, cols[i]); Bf(-3.75 + i * 0.36, 2.51, 0.2, 0.24, cols[3 - i]); }
    Bf(-1.6, 0, 0.12, 1.1, '#0d0806'); Bf(-2.4, 1.05, 1.75, 0.1, '#0d0806');
    Ri(-2.05, 1.5, 0.33, 0.07, '#0d0806'); Ri(-1.1, 1.5, 0.33, 0.07, '#0d0806'); Ln([-2.05, 1.5, -1.65, 1.95, -1.1, 1.5, -1.25, 2.05], 0.06, '#0d0806');
    Ln([-0.9, 3.3, -0.9, 2.72], 0.03, '#0d0806'); Gl(-1.05, 2.52, 0.3, 0.2, '#ffe2a0');
    B(-4.6, 3.3, 5.0, 0.42, '#55585e'); for (i = 0; i < 4; i++) Bf(-4.6, 3.36 + i * 0.09, 5.0, 0.025, '#3a3d42');
    B(-4.62, 0, 0.22, 3.3, '#4a3a2e'); B(0.2, 0, 0.22, 3.3, '#4a3a2e');
    for (i = 0; i < 6; i++) { Bf(-4.62, i * 0.3, 0.22, 0.15, '#e8b62c'); Bf(0.2, i * 0.3, 0.22, 0.15, '#e8b62c'); }
    // side door, lit window with green shutters
    Bf(1.0, 0, 1.0, 2.1, '#2f7d6b'); Bf(1.08, 0.1, 0.84, 0.9, '#256454'); Bf(1.08, 1.1, 0.84, 0.9, '#256454'); Ci(1.82, 1.05, 0.06, '#d8b04a');
    Bf(2.3, 1.5, 0.9, 1.0, '#2a211c'); Gl(2.38, 1.58, 0.74, 0.84, '#ffc66b'); Bf(2.2, 1.5, 0.12, 1.0, '#2f7d6b'); Bf(3.18, 1.5, 0.12, 1.0, '#2f7d6b'); Bf(2.76, 1.58, 0.04, 0.84, '#2a211c');
    // sign board of weathered planks on two posts
    T(-4.2, 4.9, -4.2, 5.4, 0.12, '#3a2412'); T(2.6, 4.7, 2.6, 5.4, 0.12, '#3a2412');
    B(-5.0, 5.3, 8.4, 1.55, '#5a3a22');
    for (i = 1; i < 3; i++) Bf(-5.0, 5.3 + 0.52 * i, 8.4, 0.03, '#3a2412');
    Bf(-4.0, 5.3, 0.5, 1.55, 'rgba(255,220,170,0.06)'); Bf(0.6, 5.3, 0.9, 1.55, 'rgba(34,14,30,0.08)');
    Ci(-4.85, 6.7, 0.04, '#c9ccd2'); Ci(3.25, 6.7, 0.04, '#c9ccd2'); Ci(-4.85, 5.45, 0.04, '#c9ccd2'); Ci(3.25, 5.45, 0.04, '#c9ccd2');
    var fs = min(0.66, 4.3 / max(0.01, textW('OFFICINA'))), xe;
    xe = handPaint('OFFICINA', -4.75, 6.3, fs, '#f4ead2', 11);
    handPaint('\u0120U\u017b\u00c8', xe + 0.3, 6.28, min(0.8, 2.6 / max(0.01, textW('\u0120U\u017b\u00c8'))), '#e8432c', 23);
    Ln([-4.7, 5.9, -2.6, 5.84, -0.4, 5.9], 0.05, '#e8432c');
    Tx('RIPARO TUTTO \u00b7 GOMME \u00b7 SALDATURE', -0.8, 5.58, min(0.25, 7.4 / max(0.01, textW('RIPARO TUTTO \u00b7 GOMME \u00b7 SALDATURE'))), '#e8d9b0', '700');
    // a wrench painted at the end of the board
    g.save(); g.translate(2.95, 6.0); g.rotate(0.7); Bf(-0.05, -0.4, 0.1, 0.7, '#f4ead2'); Ri(0, 0.38, 0.13, 0.08, '#f4ead2'); Bf(-0.05, 0.38, 0.1, 0.2, '#5a3a22'); g.restore();
    // drums outside, string of bulbs along the eave, flag pole
    B(-5.9, 0, 0.6, 0.9, '#2a66c0'); Bf(-5.9, 0.3, 0.6, 0.05, '#1c4a94'); Bf(-5.9, 0.6, 0.6, 0.05, '#1c4a94'); B(-6.35, 0, 0.5, 0.75, '#b3321f');
    for (i = 0; i < 10; i++) Gl(-5.2 + i * 0.95, 4.42 - 0.14 * sin(i / 9 * PI), 0.1, 0.1, i % 2 ? '#ffd58a' : '#ff8a2a');
    Bf(3.3, 5.0, 0.07, 3.0, '#3a3a3a'); Ci(3.335, 8.02, 0.06, '#d8b04a');
  }

  // ---- the café at the end of the Gżira ride: two-storey ochre limestone townhouse, sage-green sign "NATIVO",
  // big glass door + window with warm light, ivy and a round rattan lamp inside, house number 6, bistro chairs,
  // a potted plant and a steaming cup. The sign lettering is drawn live (crisp at any zoom), the rest is a sprite.
  var CAFE_SAGE = '#a9cbb2', CAFE_BROWN = '#4a3122', CAFE_FONT = '300 100px "Helvetica Neue",Helvetica,Arial,sans-serif';
  function pCafe() {
    var P = L ? L.P : DEF_PAL, wall = mix(mix(P.ground, '#d6973d', 0.55), '#ecc988', 0.3), wl = shade(wall, 0.1), wd = shade(wall, -0.12),
      jt = shade(wall, -0.2), wood = '#3b2a1e', warm = '#f2b55e', glow = '#ffe0a6', ivy = ['#3f7a35', '#5c9a45', '#78b25a'], i, j, x, y;
    // walls: ashlar courses, quoins, string course, cornice and parapet
    B(-3.0, 0, 6.0, 7.45, wall);
    for (j = 1; j < 20; j++) { y = j * 0.38; Bf(-3.0, y, 6.0, 0.025, jt); for (x = -3.0 + (j % 2) * 0.38 + 0.2; x < 2.9; x += 0.76) Bf(x, y - 0.38, 0.025, 0.38, jt); }
    for (j = 0; j < 19; j++) { Bf(-3.0, j * 0.38, j % 2 ? 0.3 : 0.44, 0.355, wl); Bf(j % 2 ? 2.7 : 2.56, j * 0.38, j % 2 ? 0.3 : 0.44, 0.355, wd); }
    B(-3.08, 0, 6.16, 0.3, shade(wall, -0.16));
    B(-3.16, 3.66, 6.32, 0.2, wl); Bf(-3.16, 3.62, 6.32, 0.05, 'rgba(40,20,8,0.3)');
    B(-3.22, 7.3, 6.44, 0.26, wl); Bf(-3.22, 7.26, 6.44, 0.05, 'rgba(40,20,8,0.32)');
    B(-3.0, 7.56, 6.0, 0.36, wall); for (i = 0; i < 6; i++) Bf(-2.7 + i * 1.04, 7.62, 0.5, 0.22, shade(wall, -0.06));
    // upper floor: shuttered window (left) and an enclosed wooden balcony (gallarija, right)
    B(-2.55, 4.45, 1.5, 2.2, wl); Bf(-2.4, 4.6, 1.2, 1.9, '#2a2420'); Gl(-2.33, 4.67, 1.06, 1.76, shade(glow, -0.25));
    for (i = 0; i < 2; i++) { Bf(-2.75 + i * 1.5, 4.6, 0.36, 1.9, '#5e8f6c'); for (y = 4.72; y < 6.4; y += 0.16) Bf(-2.72 + i * 1.5, y, 0.3, 0.04, '#46705a'); }
    Bf(-1.82, 4.67, 0.04, 1.76, '#2a2420'); Bf(-2.33, 5.5, 1.06, 0.04, '#2a2420');
    for (i = 0; i < 3; i++) Pg([0.35 + i * 0.85, 4.15, 0.62 + i * 0.85, 4.15, 0.52 + i * 0.85, 3.86, 0.45 + i * 0.85, 3.86], shade(wall, -0.18));
    B(0.15, 4.15, 2.6, 0.28, '#3d6b55'); B(0.22, 4.43, 2.46, 2.2, '#5e8f6c'); B(0.1, 6.6, 2.7, 0.3, '#3d6b55');
    for (i = 0; i < 4; i++) { Bf(0.36 + i * 0.58, 5.25, 0.42, 1.18, '#2e2622'); Gl(0.4 + i * 0.58, 5.29, 0.34, 1.1, mix(glow, '#e9a050', 0.4)); Bf(0.36 + i * 0.58, 4.58, 0.42, 0.5, '#4f8062'); Bf(0.42 + i * 0.58, 4.64, 0.3, 0.38, '#6f9e7e'); }
    Bf(0.22, 5.12, 2.46, 0.06, '#3d6b55'); Bf(0.22, 6.0, 2.46, 0.03, '#3d6b55');
    // shopfront: dark wood surround, glass door (left), big window (right), warm interior
    B(-2.72, 0.3, 5.44, 2.5, wood);
    Bf(-2.52, 0.34, 1.18, 2.32, warm); Bf(-1.12, 0.9, 3.66, 1.76, warm);
    Bf(-2.52, 1.2, 1.18, 1.46, glow); Bf(-1.12, 1.25, 3.66, 1.41, glow);
    Bf(-1.12, 0.9, 3.66, 0.42, '#6b4528'); Bf(-1.12, 1.3, 3.66, 0.05, '#4a2e1a'); Bf(-2.52, 0.34, 1.18, 0.62, '#c98a46');
    for (i = 0; i < 5; i++) { Bf(-0.9 + i * 0.36, 1.36, 0.14, 0.12, i % 2 ? '#f4efe4' : '#e2d4bc'); }
    Bf(1.1, 1.36, 1.2, 0.5, '#7a5230'); for (i = 0; i < 4; i++) Bf(1.16 + i * 0.29, 1.62, 0.18, 0.18, ['#c94a2e', '#e8b52c', '#5d8a45', '#f4efe4'][i]);
    Bf(-1.12, 2.45, 3.66, 0.21, '#e9b26a');
    // hanging ivy from the ceiling inside (door and window)
    for (i = 0; i < 13; i++) {
      x = -2.42 + i * 0.4 + (i > 2 ? 0.25 : 0); if (x > 2.45) break;
      var len = 0.35 + hash(i, 61) * 0.75;
      Bf(x - 0.008, 2.66 - len, 0.016, len, '#2f5a28');
      for (j = 0; j < 6; j++) { y = 2.62 - j * len / 6; El(x + (j % 2 ? 0.06 : -0.06), y, 0.075, 0.05, j % 2 ? 0.5 : -0.5, ivy[(i + j) % 3]); }
    }
    // the round rattan lamp hanging in the window
    Bf(0.66, 2.1, 0.02, 0.56, '#2a1c12');
    g.globalAlpha = 0.35; Ci(0.67, 1.86, 0.5, '#fff0c8'); g.globalAlpha = 1;
    Ci(0.67, 1.86, 0.3, '#d6a25a'); Ri(0.67, 1.86, 0.3, 0.03, '#a8743c');
    for (i = -2; i <= 2; i++) { Ar(0.67 + i * 0.09, 1.86, 0.3, -1.25, 1.25, 0.016, '#a8743c'); Bf(0.39, 1.86 + i * 0.1, 0.56, 0.014, '#b88446'); }
    Ci(0.67, 1.74, 0.09, '#fff3d0');
    // glazing bars, door handle, reflections
    Bf(-1.34, 0.34, 0.22, 2.32, wood); Bf(0.55, 0.9, 0.06, 1.76, wood); Bf(-2.52, 2.12, 1.18, 0.05, wood);
    Bf(-1.55, 0.95, 0.05, 0.8, '#d8b04a');
    g.globalAlpha = 0.17; Pg([-2.3, 0.4, -2.0, 0.4, -1.5, 2.6, -1.8, 2.6], '#ffffff'); Pg([-0.6, 0.95, -0.25, 0.95, 0.45, 2.6, 0.1, 2.6], '#ffffff'); Pg([1.4, 0.95, 1.55, 0.95, 2.25, 2.6, 2.1, 2.6], '#ffffff'); g.globalAlpha = 1;
    // sign board (the letters and the logo are drawn live on top)
    B(-2.9, 2.8, 5.8, 0.82, CAFE_SAGE); Bf(-2.9, 2.8, 5.8, 0.05, shade(CAFE_SAGE, -0.2)); Bf(-2.9, 3.57, 5.8, 0.05, shade(CAFE_SAGE, 0.25));
    // house number 6 on a ceramic tile, and a wall lantern
    B(-2.98, 1.62, 0.28, 0.34, '#f4efe0'); Bf(-2.95, 1.65, 0.22, 0.28, '#2b5f94'); Bf(-2.92, 1.68, 0.16, 0.22, '#f4efe0');
    Tx('6', -2.84, 1.79, 0.2, '#2b5f94', '700');
    // outside: potted plant, bistro table with a cup, two café chairs
    B(2.55, 0, 0.55, 0.5, '#b5652a'); Bf(2.5, 0.42, 0.65, 0.1, '#9a5222');
    for (i = 0; i < 9; i++) El(2.82 + cos(i * 0.9) * 0.22, 0.95 + sin(i * 1.7) * 0.32 + i * 0.03, 0.18, 0.1, i * 0.7, ivy[i % 3]);
    Bf(2.8, 0.5, 0.04, 0.5, '#5b3a1e');
    Bf(0.88, 0, 0.36, 0.05, '#2b2622'); Bf(1.03, 0.04, 0.06, 0.68, '#2b2622'); B(0.7, 0.7, 0.72, 0.06, '#2b2622');
    B(0.92, 0.76, 0.14, 0.1, '#f4efe4'); Ar(1.07, 0.81, 0.035, -1.5, 1.5, 0.018, '#f4efe4'); Bf(0.86, 0.755, 0.26, 0.02, '#e2d4bc');
    for (i = -1; i <= 1; i += 2) {
      x = 1.06 + i * 0.78;
      Bf(x - 0.22, 0, 0.035, 0.46, '#2b2622'); Bf(x + 0.19, 0, 0.035, 0.46, '#2b2622');
      B(x - 0.25, 0.44, 0.5, 0.07, '#c9955a');
      Bf(x + i * 0.22 - 0.018, 0.44, 0.035, 0.5, '#2b2622'); Ar(x + i * 0.22, 0.86, 0.12, i > 0 ? PI * 0.5 : -PI * 0.5, i > 0 ? PI * 1.5 : PI * 0.5, 0.03, '#2b2622');
      for (j = 0; j < 3; j++) Bf(x - 0.22 + j * 0.16, 0.455, 0.06, 0.04, '#a8743c');
    }
  }
  // thin single-line capitals for the sign (unit box 0..0.62 wide, 0..1 high)
  var GLY = { S: [0.62, 0.84, 0.46, 1, 0.46, 1, 0.16, 1, 0.16, 1, 0, 0.85, 0, 0.85, 0, 0.66, 0, 0.66, 0.16, 0.53, 0.16, 0.53, 0.46, 0.47, 0.46, 0.47, 0.62, 0.34, 0.62, 0.34, 0.62, 0.15, 0.62, 0.15, 0.46, 0, 0.46, 0, 0.16, 0, 0.16, 0, 0, 0.16], N: [0, 0, 0, 1, 0, 1, 0.62, 0, 0.62, 0, 0.62, 1], A: [0, 0, 0.31, 1, 0.31, 1, 0.62, 0, 0.12, 0.38, 0.5, 0.38],
    T: [0, 1, 0.62, 1, 0.31, 1, 0.31, 0], I: [0.08, 0, 0.08, 1], V: [0, 1, 0.31, 0, 0.31, 0, 0.62, 1] };
  var GLW = { N: 0.62, A: 0.62, T: 0.62, I: 0.16, V: 0.62, O: 0.74, S: 0.62 };
  function drawCafe(x, base) {
    var p = view.ppm, X = sx(x), s = spr.cafe || artSprite('cafe', 'road/cafe', 40) || sprite('cafe', 7.4, 8.3, 3.4, 0.1, pCafe), t = clock, i, k, a, h = 0.4, lx, word = 'NATIVOS', ch;
    if (X < -6 * p || X > W + 6 * p) return;
    drawSprite(s, x, base, 0);
    addLight(x + 0.6, base + 1.6, L.night ? 4.6 : 3.0, L.night ? 0.5 : 0.2, 0);
    // sign: little green circle logo with a thin "N", then N A T I V O spaced wide, and a small "Coffee" (the painted house has it on the wall)
    if (!s.art) { ctx.save(); ctx.translate(sx(x), sy(base)); ctx.scale(p, -p);
    ctx.fillStyle = '#6f9e7e'; ctx.beginPath(); ctx.arc(-2.38, 3.21, 0.27, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f4efe0'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.arc(-2.38, 3.21, 0.23, 0, TAU); ctx.stroke();
    ctx.strokeStyle = CAFE_BROWN; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 0.028; ctx.beginPath();
    ctx.moveTo(-2.47, 3.1); ctx.lineTo(-2.47, 3.32); ctx.lineTo(-2.29, 3.1); ctx.lineTo(-2.29, 3.32); ctx.stroke();
    ctx.lineWidth = 0.042; ctx.beginPath();
    lx = -1.45;
    for (i = 0; i < word.length; i++) {
      ch = word.charAt(i);
      if (ch === 'O') { ctx.moveTo(lx + 0.74 * h, 3.1 + h * 0.5); ctx.ellipse(lx + 0.37 * h, 3.1 + h * 0.5, 0.37 * h, h * 0.5, 0, 0, TAU); }
      else { a = GLY[ch]; for (k = 0; k < a.length; k += 4) { ctx.moveTo(lx + a[k] * h, 3.1 + a[k + 1] * h); ctx.lineTo(lx + a[k + 2] * h, 3.1 + a[k + 3] * h); } }
      lx += GLW[ch] * h + 0.22;
    }
    ctx.stroke();
    ctx.scale(1, -1); ctx.font = CAFE_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = CAFE_BROWN;
    ctx.save(); ctx.translate(1.62, -3.12); ctx.scale(0.0021, 0.0021); ctx.fillText('Coffee', 0, 0); ctx.restore();
    ctx.restore(); } ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // steam curling up from the cup on the table
    ctx.fillStyle = '#fff8ec';
    for (k = 0; k < 3; k++) {
      a = (t * 0.6 + k / 3 + x * 0.1) % 1;
      ctx.globalAlpha = (1 - a) * 0.4;
      ctx.beginPath(); ctx.arc(sx(x + 0.99 + sin(t * 2.2 + k * 2) * 0.05 + wind.v * 0.03 * a), sy(base + 0.92 + a * 0.6), (0.04 + a * 0.08) * p, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ live world dressing: fire, light pools, cloth in the wind
  var lights = [], nLights = 0, glowCv = [null, null, null, null, null], GLOWC = ['255,150,60', '98,241,255', '170,255,120', '255,60,36', '255,206,84'];
  (function () { for (var i = 0; i < 22; i++) lights.push({ x: 0, y: 0, r: 1, a: 0, c: 0 }); })();
  function addLight(x, y, r, a, c) {
    if (nLights >= lights.length) return;
    var l = lights[nLights++]; l.x = x; l.y = y; l.r = r; l.a = a; l.c = c || 0;
  }
  function glowSprite(i) {
    if (!glowCv[i]) {
      var cvs = mk(64, 64), c = c2d(cvs), gr;
      if (c) {
        gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(' + GLOWC[i] + ',0.85)'); gr.addColorStop(0.35, 'rgba(' + GLOWC[i] + ',0.3)'); gr.addColorStop(1, 'rgba(' + GLOWC[i] + ',0)');
        c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
      }
      glowCv[i] = cvs;
    }
    return glowCv[i];
  }
  function drawLights() {
    if (!nLights) return;
    var i, l, R, p = view.ppm;
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < nLights; i++) {
      l = lights[i]; R = l.r * p;
      ctx.globalAlpha = l.a * (0.82 + 0.18 * sin(clock * 9 + l.x * 1.7));
      ctx.drawImage(glowSprite(l.c), sx(l.x) - R, sy(l.y) - R, 2 * R, 2 * R);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; nLights = 0;
  }
  // flickering flame standing on (wx, wy), s = height in metres; leans with the wind
  function flameAt(wx, wy, s, seed) {
    if (flameArt(wx, wy, s, seed)) return;
    var p = view.ppm, X = sx(wx), Y = sy(wy), t = twos() / 12, a = sin(t * 13 + seed) * 0.5 + sin(t * 23 + seed * 2.1) * 0.5,
      h = s * p * (0.85 + 0.2 * a), w = s * p * 0.3, lean = clamp(wind.v * 0.04, -0.6, 0.6) * h + a * w * 0.3, k;
    for (k = 0; k < 2; k++) {
      ctx.fillStyle = k ? '#ffb347' : '#e0521a';
      ctx.beginPath(); ctx.moveTo(X - w, Y); ctx.quadraticCurveTo(X - w * 0.9 + lean * 0.25, Y - h * 0.5, X + lean, Y - h);
      ctx.quadraticCurveTo(X + w * 0.9 + lean * 0.25, Y - h * 0.45, X + w, Y); ctx.fill();
      h *= 0.62; w *= 0.6; lean *= 0.6;
    }
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(X, Y - h * 0.2, w * 0.55, 0, TAU); ctx.fill();
  }
  // cloth hoisted at (wx, wy): streams downwind, droops when it is calm
  var clX = [0, 0, 0, 0, 0, 0, 0], clY = [0, 0, 0, 0, 0, 0, 0];
  function drawCloth(wx, wy, len, hh, c1, c2, seed, taper) {
    var p = view.ppm, w = wind.v, str = clamp(abs(w) / 6, 0.12, 1), dir = w < 0 ? -1 : 1, n = 6, i, k, t = clock, X0 = sx(wx), Y0 = sy(wy), sp = 4 + abs(w) * 0.9;
    for (i = 0; i <= n; i++) {
      k = i / n;
      clX[i] = X0 + dir * k * len * p * (0.22 + 0.78 * str);
      clY[i] = Y0 + k * len * p * (1 - str) * 0.85 + sin(t * sp - i * 0.9 + seed) * 0.035 * p * i * (0.35 + str);
    }
    ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(clX[0], clY[0]);
    for (i = 1; i <= n; i++) ctx.lineTo(clX[i], clY[i]);
    for (i = n; i >= 0; i--) ctx.lineTo(clX[i], clY[i] + hh * p * (1 - taper * i / n));
    ctx.closePath(); ctx.fill();
    if (c2) {
      ctx.strokeStyle = c2; ctx.lineWidth = max(1, hh * p * 0.24); ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(clX[0], clY[0] + hh * p * 0.5);
      for (i = 1; i <= n; i++) ctx.lineTo(clX[i], clY[i] + hh * p * 0.5 * (1 - taper * i / n));
      ctx.stroke(); ctx.lineCap = 'round';
    }
  }
  var BANNER = [['#8e1f18', '#1b1a19'], ['#f4f1e8', '#cf142b'], ['#121114', '#d8a52b']];
  // painted cloth (len x h metres) that bends in the wind: ten upright slices of the picture along a line that sags when the wind is weak.
  // up = how much of the picture lies above the fastening point (metres). false = picture not there
  function drawFlag(id, wx, wy, len, h, seed, up) {
    var s = decoPart(id), p = view.ppm, w = wind.v, n = 10, i, k, a, x = sx(wx), y = sy(wy), dir = w < 0 ? -1 : 1, str = clamp(abs(w) / 6, 0.12, 1), t = clock, sp = 3.2 + abs(w) * 0.8, d = len * p / n, sw, c, q, on;
    if (!s || !s.ok) return false; sw = s.cv.width / n; on = L && L.night ? 0.3 : 0.2; up = (up || 0) * p;
    ctx.save(); ctx.fillStyle = '#1d1230';
    for (i = 0; i < n; i++) {
      k = (i + 0.5) / n; q = cos(t * sp - i * 0.75 + seed); a = (1 - str) * 0.95 * (0.35 + 0.75 * k) + q * (0.1 + 0.26 * k) * (0.5 + 0.5 * str); c = cos(a); a = sin(a);
      ctx.save(); ctx.transform(dir * c, a, -a * 0.3 * dir, 1, x, y); ctx.drawImage(s.cv, i * sw, 0, sw, s.cv.height, 0, -up, d + 0.8, h * p);
      if (q > 0 && i < n - 1) { ctx.globalAlpha = on * q * (0.4 + k); ctx.fillRect(0, h * p * 0.04 - up + (up ? h * p * 0.18 : 0), d, h * p * (up ? 0.56 : 0.9)); ctx.globalAlpha = 1; }      // the side of a fold that turns away from the light
      ctx.restore(); x += dir * c * d; y += a * d;
    }
    ctx.restore(); return true;
  }
  function drawBanner(x, base, hgt, v) {
    var p = view.ppm, b = BANNER[v % 3], pl = decoPart('deco/pole');
    if (pl && drawFlag('deco/cloth' + v % 3, x + 0.05, base + hgt - 0.06, 1.9, 1.15, x, 0)) { drawSprite(pl, x, base + hgt - 3.6, 0); return; }
    ctx.fillStyle = '#3a2e26'; ctx.fillRect(sx(x) - 0.05 * p, sy(base + hgt), 0.1 * p, hgt * p + 2);
    ctx.fillStyle = '#c9c2b0'; ctx.fillRect(sx(x) - 0.09 * p, sy(base + hgt + 0.12), 0.18 * p, 0.12 * p);
    drawCloth(x, base + hgt - 0.08, 1.7, 0.95, b[0], b[1], x, 0.4);
  }
  // procedural roadside props, one candidate every 26 m: burning oil drums (light pools at night), war banners
  function propAt(m) {
    var pr = L.props[m];
    if (pr !== undefined) return pr;
    var sd = L.seed, h = hash(m, sd + 101), x = m * 26 + 4 + hash(m, sd + 103) * 18, lev = L.level, gy = null, kind = null, i, sol, bb, ob;
    if (h < L.pDrum) kind = 'drum'; else if (h < L.pDrum + L.pFlag) kind = 'flag';
    if (kind) {
      gy = groundY(x);
      if (gy == null || groundY(x - 0.7) == null || groundY(x + 0.7) == null || abs(groundAng(x)) > 0.3) kind = null;
      else if (abs(x - (lev.startX || 0)) < 9 || (typeof lev.finishX === 'number' && abs(x - lev.finishX) < 13)) kind = null;
      else {
        sol = lev.solids || [];
        for (i = 0; i < sol.length && kind; i++) { if (!sol[i] || !sol[i].poly) continue; bb = sol[i]._bb || (sol[i]._bb = polyBox(sol[i].poly)); if (x > bb.x0 - 1.2 && x < bb.x1 + 1.2) kind = null; }
        ob = lev.objects || [];
        for (i = 0; i < ob.length && kind; i++) if (ob[i] && ob[i].type !== 'scrap' && abs(ob[i].x - x) < (ob[i].type === 'deco' ? 2.2 : 3.2)) kind = null;
      }
    }
    return (L.props[m] = kind ? { x: x, y: kind === 'drum' ? poleBase(x, 0.34, gy) + 0.03 : gy, kind: kind, v: (h * 977) | 0 } : null);
  }
  function officinaSpot() {
    if (L.off !== undefined) return L.off;
    var lev = L.level, fx = typeof lev.finishX === 'number' ? lev.finishX : null, d = [8, 6, 4, 2, 0], i, gy;
    L.off = null;
    if (fx == null) return null;
    for (i = 0; i < d.length; i++) { gy = groundY(fx + d[i]); if (gy != null) { L.off = { x: fx + d[i], y: gy }; break; } }
    if (L.off) { plantDeco(L.off, 'officina'); L.off.y = L.off._gB + 0.06; }
    return L.off;
  }
  function drawOfficina(st, dt) {
    var o = officinaSpot(); if (!o) return;
    var p = view.ppm, X = sx(o.x), t = clock, near, a;
    if (X < -8 * p || X > W + 8 * p) return;
    if (o._gPh) drawPlinth(o._gP0, o._gP1, o._gB + 0.02, o._gPb, 5);
    drawSprite(OBJ.officina(), o.x, o.y - 0.06, 0);
    if (!drawFlag('deco/cloth1', o.x + 3.37, o.y + 7.85, 1.55, 0.95, 3, 0)) drawCloth(o.x + 3.37, o.y + 7.85, 1.5, 0.9, '#f4f1e8', '#cf142b', 3, 0.15);
    addLight(o.x - 2.1, o.y + 1.2, 4.2, L.night ? 0.5 : 0.28, 0);
    if (dt > 0 && Math.random() < dt * 5) spawn(0, o.x + 2.45, o.y + 6.15, wind.v * 0.4 + rnd(-0.2, 0.2), rnd(0.6, 1.2), rnd(1.4, 2.2), rnd(0.12, 0.2), '#2a2420', -0.4, 0.6, 0.35, false, 0.4);
    // Guze the mechanic waves you in
    near = abs((st ? st.x : o.x) - o.x) < 30;
    a = OBJ.guze(near ? GUZE_W[floor(t * 9) % 6] : 0); if (a) { drawSprite(a, o.x + 0.62, o.y - 0.02, 0); return; }
    a = near ? 1.25 + sin(t * 7) * 0.5 : -1.2;
    ctx.save(); ctx.translate(sx(o.x + 0.62), sy(o.y)); ctx.scale(p, -p);
    withPen(ctx, function () {
      B(-0.2, 0, 0.17, 0.12, '#1b1410'); B(0.03, 0, 0.17, 0.12, '#1b1410');
      B(-0.2, 0.1, 0.4, 0.7, '#2a66c0'); B(-0.24, 0.78, 0.48, 0.58, '#2a66c0'); Bf(-0.12, 0.9, 0.24, 0.3, '#1c4a94'); Bf(-0.24, 1.25, 0.48, 0.11, '#e9e4d8');
      T(-0.24, 1.25, -0.42, 0.8, 0.13, '#c9946a'); T(-0.42, 0.8, -0.52, 0.45, 0.05, '#9aa0a6'); Ri(-0.53, 0.4, 0.06, 0.035, '#9aa0a6');
      T(0.22, 1.25, 0.22 + cos(a) * 0.5, 1.25 + sin(a) * 0.5, 0.13, '#c9946a');
      B(-0.17, 1.36, 0.34, 0.32, '#c9946a'); Bf(-0.19, 1.6, 0.4, 0.1, '#b3261e'); Bf(0.1, 1.58, 0.16, 0.04, '#8e1f18');
      Bf(-0.1, 1.42, 0.24, 0.05, '#2a1c14'); Bf(0.02, 1.52, 0.05, 0.04, '#17110d');
    });
    ctx.restore();
  }
  function drawProps(st, dt) {
    var p = view.ppm, wx0 = view.x - (W * view.ax + view.ox) / p - 3, wx1 = wx0 + W / p + 6, m, pr;
    for (m = floor((wx0 - 22) / 26); m * 26 < wx1; m++) {
      pr = propAt(m);
      if (!pr || pr.x < wx0 || pr.x > wx1) continue;
      if (pr.kind === 'drum') {
        drawSprite(OBJ.drum(), pr.x, pr.y - 0.03, 0);
        flameAt(pr.x, pr.y + 0.9, 0.95, pr.x);
        addLight(pr.x, pr.y + 1.2, L.night ? 4.4 : 2.6, L.night ? 0.5 : 0.2, 0);
        if (dt > 0 && Math.random() < dt * 4) spawn(2, pr.x + rnd(-0.15, 0.15), pr.y + 1.5, wind.v * 0.5 + rnd(-0.4, 0.4), rnd(1.2, 2.6), rnd(0.9, 1.8), rnd(0.025, 0.045), FLAME[(Math.random() * 3) | 0], -0.3, 0.4, 0, true, 0.9);
      } else drawBanner(pr.x, pr.y - 0.05, 3.6, pr.v);
    }
    if (L.trip) drawOfficina(st, dt);
  }
  // ---- gates, forts, hangars and caves: facade behind the slabs, the hall inside, the portals (before the terrain)
  function lowAt(sp, x) {        // underside of the roof at x (max of the two samples around x)
    var a = sp.low, i, v = null;
    for (i = 0; i + 1 < a.length; i++) if (x >= a[i][0] - 1e-6 && x <= a[i + 1][0] + 1e-6) { var d = a[i + 1][0] - a[i][0]; v = max(v == null ? -1e9 : v, d > 1e-6 ? lerp(a[i][1], a[i + 1][1], (x - a[i][0]) / d) : max(a[i][1], a[i + 1][1])); }
    return v == null ? sp.y0 : v;
  }
  function hallTile(sty) { return spr['hall_' + sty + '_a'] || artSprite('hall_' + sty + '_a', 'hall_' + sty, 40) || OBJ['hall_' + sty](); }
  function wallTile(sty) {       // world-aligned facade texture, MAS × MAS metres
    var hill = sty === 'cave' || sty === 'catacomb', key = 'wt_' + (hill ? 'hill' : sty === 'hangar' ? 'steel' : 'stone');
    if (spr[key]) return spr[key];
    var as = artSprite(key, hill ? 'tile_rock' : sty === 'hangar' ? 'tile_steel' : 'tile_stone', 40); if (as) return as;
    return sprite(key, hill ? 12 : MAS, hill ? 7.2 : MAS, 0, 0, function () {
      if (hill) { rockFace(g, -0.1, 12.1, -0.1, 7.3, shade(rockCol(), L.under ? -0.12 : -0.08), L.seed % 97); brushWall(g, 0, 12, 0, 7.2, shade(rockCol(), -0.1), 12, 7.2, 0.5); }
      else if (sty === 'hangar') { steelSheet(g, -0.1, MAS + 0.1, -0.1, MAS + 0.1, shade(steelCol(), -0.16)); brushWall(g, 0, MAS, 0, MAS, shade(steelCol(), -0.16), MAS, MAS, 1.45); }
      else { plinthCols(); masonry(g, -0.1, MAS + 0.1, -0.1, MAS + 0.1, shade(L.stone, -0.05)); brushWall(g, 0, MAS, 0, MAS, L.stone, MAS, MAS); }
    });
  }
  function fillWall(s, x0, x1, yLo, yHi) {          // current clip filled with the texture between the world bounds
    var p = view.ppm, m, k, wx0 = max(x0, V.wx0 - 1), wx1 = min(x1, V.wx1 + 1), a = view.y - H * (1 - view.ay) / p - 1, b = view.y + H * view.ay / p + 1;
    if (!s.ok) return;
    yLo = max(yLo, a); yHi = min(yHi, b);
    for (m = floor(wx0 / s.w); m * s.w < wx1; m++) for (k = floor(yLo / s.h); k * s.h < yHi; k++) ctx.drawImage(s.cv, floor(sx(m * s.w)), floor(sy((k + 1) * s.h)), ceil(s.w * p) + 1, ceil(s.h * p) + 1);
  }
  function merlons(x0, x1, y, w, gap, h) {
    var p = view.ppm, x, n = max(1, round((x1 - x0 + gap) / (w + gap))), st = (x1 - x0 + gap) / n;
    for (x = 0; x < n; x++) {
      var X = sx(x0 + x * st), Wd = (st - gap) * p;
      if (X + Wd < 0 || X > W || stoneArt(x0 + x * st, x0 + (x + 1) * st - gap, y + h, y - 0.02, 0.6)) continue;
      ctx.fillStyle = L.stone; ctx.fillRect(X, sy(y + h), Wd, h * p + 1); ctx.fillStyle = L.stoneHi; ctx.fillRect(X, sy(y + h), Wd, max(1, 0.09 * p));
      ctx.fillStyle = L.stoneLo; ctx.fillRect(X + Wd - 0.16 * p, sy(y + h), 0.16 * p, h * p + 1);
    }
  }
  function drawFacade(sp) {
    var p = view.ppm, st = sp.sty, x0 = sp.x0, x1 = sp.x1, i, m, X0, X1, Y, g0 = groundY(x0), g1 = groundY(x1), y1 = sp.y1, s = wallTile(st), t, w, x, y;
    if (g0 == null) g0 = sp.y0 - 4; if (g1 == null) g1 = sp.y0 - 4;
    var lo = 1e9; for (m = 0; m < sp.roof.length; m++) lo = min(lo, sp.roof[m][1]); lo = max(sp.y0 - 0.4, lo - 0.4);      // the slabs cover everything below their own roof line
    if (st === 'gate' || st === 'fort') {
      plinthCols();
      var fort = st === 'fort', top = y1 + 0.35, bat = fort ? 1.8 : 0, tw = fort ? 1.6 : 2.3, tH = top + (fort ? 0 : 1.5);
      // main wall with a string course and battlements
      ctx.save(); ctx.beginPath(); ctx.rect(sx(x0 - 0.2), sy(top), (x1 - x0 + 0.4) * p, (top - lo) * p); ctx.clip(); fillWall(s, x0 - 0.2, x1 + 0.2, lo, top); ctx.restore();
      merlons(x0 + (fort ? 0 : 0.5), x1 - (fort ? 0 : 0.5), top - 0.02, fort ? 1.5 : 0.85, fort ? 0.7 : 0.55, fort ? 0.6 : 0.8);
      if (!capStrip(x0 - 0.2, x1 + 0.2, top - 0.2, 1)) ctx.fillStyle = L.stoneHi, ctx.fillRect(sx(x0 - 0.2), sy(top - 0.25), (x1 - x0 + 0.4) * p, 0.2 * p); ctx.fillStyle = L.stoneJ; ctx.fillRect(sx(x0 - 0.2), sy(top - 0.45), (x1 - x0 + 0.4) * p, 0.07 * p);
      // end towers (gate) or battered scarps (fort), standing on the road's edge
      for (i = 0; i < 2; i++) {
        var gy = min(i ? g1 : g0, groundY(i ? x1 + tw : x0 - tw) == null ? 1e9 : groundY(i ? x1 + tw : x0 - tw)) - 0.5, xi = i ? x1 - 0.15 : x0 + 0.15, xo = i ? x1 + tw : x0 - tw, dir = i ? 1 : -1;
        if (sx(max(xi, xo) + bat) < -40 || sx(min(xi, xo) - bat) > W + 40) continue;
        ctx.save(); ctx.beginPath(); ctx.moveTo(sx(xi), sy(gy)); ctx.lineTo(sx(xi), sy(tH)); ctx.lineTo(sx(xo), sy(tH)); ctx.lineTo(sx(xo + dir * bat), sy(gy)); ctx.closePath(); ctx.clip();
        fillWall(s, min(xi, xo) - bat, max(xi, xo) + bat, gy, tH);
        // sunny side / shaded side
        ctx.fillStyle = i ? 'rgba(30,14,5,0.22)' : 'rgba(255,240,205,0.10)'; ctx.fillRect(sx(min(xi, xo) - bat), sy(tH), (abs(xi - xo) + bat) * p, (tH - gy) * p);
        ctx.fillStyle = 'rgba(20,9,3,0.28)'; ctx.fillRect(sx(i ? xi : xi - 0.35), sy(tH), 0.35 * p, (tH - gy) * p);
        ctx.restore();
        merlons(min(xi, xo), max(xi, xo), tH - 0.02, 0.6, 0.4, 0.6);
        if (!capStrip(min(xi, xo) - 0.1, max(xi, xo) + 0.1, tH - 0.12, 1)) ctx.fillStyle = L.stoneHi, ctx.fillRect(sx(min(xi, xo) - 0.08), sy(tH - 0.2), (abs(xi - xo) + 0.16) * p, 0.18 * p); ctx.fillStyle = L.stoneJ; ctx.fillRect(sx(min(xi, xo) - 0.08), sy(tH - 0.38), (abs(xi - xo) + 0.16) * p, 0.07 * p);
        if (L.sand) {                       // sand has drifted against the foot of the wall
          t = xo + dir * bat; w = groundY(t); if (w != null) for (m = 0; m < 3; m++) {
            ctx.fillStyle = m === 0 ? mix(L.P.groundTop, '#8a4a3c', 0.45) : m === 1 ? mix(L.P.groundTop, '#f3d08c', 0.4) : shade(L.P.groundTop, 0.4); y = 1 - m * 0.13;
            ctx.beginPath(); ctx.moveTo(sx(t + dir * 3.2 * y), sy(w - 0.1)); ctx.quadraticCurveTo(sx(t + dir * 0.9), sy(w + 0.22 * y), sx(t - dir * 0.15), sy(w + 0.95 * y)); ctx.lineTo(sx(t - dir * 1.0 * y), sy(w + 0.7 * y)); ctx.lineTo(sx(t - dir * 1.5 * y), sy(w - 0.1)); ctx.closePath(); if (m < 2) ctx.fill(); else { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(sx(t + dir * 2.6), sy(w)); ctx.quadraticCurveTo(sx(t + dir * 0.8), sy(w + 0.2), sx(t - dir * 0.1), sy(w + 0.88)); ctx.quadraticCurveTo(sx(t + dir * 0.6), sy(w + 0.12), sx(t + dir * 2.6), sy(w)); ctx.fill(); ctx.globalAlpha = 1; }
          }
        }
        x = (xi + xo) / 2; y = lowAt(sp, i ? x1 : x0);
        if (!fort) { ctx.fillStyle = '#1a0f0a'; ctx.fillRect(sx(x) - 0.07 * p, sy(y + 1.6), 0.14 * p, 0.95 * p); ctx.fillRect(sx(x) - 0.2 * p, sy(y + 1.2), 0.4 * p, 0.14 * p);
          drawSprite(OBJ.lantern(), x, (i ? g1 : g0) + 2.5, 0); addLight(x, (i ? g1 : g0) + 2.35, 2.6, L.night ? 0.5 : 0.22, 0);
          if (!i) drawFlag('deco/cloth1', x, tH + 2.35, 1.5, 0.9, 5, 0) || drawCloth(x, tH + 2.3, 1.5, 0.75, '#f4f1e8', '#cf142b', 5, 0.2), (ctx.fillStyle = '#4a3a2e', ctx.fillRect(sx(x) - 0.04 * p, sy(tH + 2.4), 0.08 * p, 2 * p)); }
        else if (!i) drawSprite(decoSprite('gardjola', 1), x0 - tw + 0.3, tH - 0.25, 0);
      }
      if (fort) for (m = ceil((x0 + 4) / 8); m * 8 < x1 - 3; m++) {            // gun embrasures
        X0 = sx(m * 8); Y = sy(top - 1.35); if (X0 < -2 * p || X0 > W + 2 * p) continue;
        if (top - 1.9 < lowAt(sp, m * 8) + 0.6) continue;
        ctx.fillStyle = L.stoneHi; ctx.fillRect(X0 - 0.6 * p, Y - 0.12 * p, 1.2 * p, 0.8 * p); ctx.fillStyle = '#160d08'; ctx.fillRect(X0 - 0.42 * p, Y, 0.84 * p, 0.56 * p); ctx.fillStyle = '#3a3d42'; ctx.fillRect(X0 - 0.13 * p, Y + 0.16 * p, 0.26 * p, 0.26 * p);
      }
      return;
    }
    if (st === 'hangar') {
      var rise = 1.9, base = y1 + 0.2, xa = x0 - 0.7, xb = x1 + 0.7, c0 = steelCol();
      ctx.save(); ctx.beginPath(); ctx.moveTo(sx(xa), sy(sp.y0 - 0.3)); ctx.lineTo(sx(xa), sy(base)); ctx.quadraticCurveTo(sx(xa + 0.4), sy(base + rise), sx(xa + 4), sy(base + rise)); ctx.lineTo(sx(xb - 4), sy(base + rise)); ctx.quadraticCurveTo(sx(xb - 0.4), sy(base + rise), sx(xb), sy(base)); ctx.lineTo(sx(xb), sy(sp.y0 - 0.3)); ctx.closePath();
      ctx.save(); ctx.clip(); fillWall(s, xa, xb, lo, base + rise); fillWall(s, xa, x0 + 0.2, sp.y0 - 0.4, lo); fillWall(s, x1 - 0.2, xb, sp.y0 - 0.4, lo);
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(sx(xa), sy(base + rise), (xb - xa) * p, 0.5 * p); ctx.fillStyle = 'rgba(34,14,30,0.2)'; ctx.fillRect(sx(xa), sy(base - 0.2), (xb - xa) * p, 0.25 * p);
      ctx.restore(); ctx.lineWidth = max(1.5, 0.12 * p); ctx.strokeStyle = shade(c0, -0.45); ctx.stroke(); ctx.restore();
      for (m = ceil((x0 + 2) / 6); m * 6 < x1 - 2; m++) {            // roof vents + number panels
        X0 = sx(m * 6); if (X0 < -2 * p || X0 > W + 2 * p) continue;
        if ((t = OBJ.vent())) { drawSprite(t, m * 6, base + rise, 0); continue; }
        ctx.fillStyle = shade(c0, -0.35); ctx.fillRect(X0 - 0.5 * p, sy(base + rise + 0.6), p, 0.62 * p); ctx.fillStyle = shade(c0, 0.2); ctx.fillRect(X0 - 0.62 * p, sy(base + rise + 0.72), 1.24 * p, 0.14 * p);
      }
      for (i = 0; i < 2; i++) {                                         // slid-open doors + hazard posts
        x = i ? x1 - 0.1 : x0 - 1.7; t = (i ? g1 : g0) - 0.4; y = lowAt(sp, i ? x1 : x0) + 0.25; if (sx(x + 2) < 0 || sx(x) > W) continue;
        if ((s = OBJ.hdoor()) && (w = OBJ.hpost())) { ctx.drawImage(s.cv, sx(x), sy(y), 1.8 * p, (y - t) * p); ctx.drawImage(w.cv, sx(i ? x1 - 0.28 : x0 - 0.02), sy(max(t + 4.6, y)), 0.3 * p, (max(t + 4.6, y) - t) * p); continue; }
        s = wallTile(st); ctx.save(); ctx.beginPath(); ctx.rect(sx(x), sy(y), 1.8 * p, (y - t) * p); ctx.clip(); fillWall(s, x, x + 1.8, t, y); ctx.fillStyle = 'rgba(34,14,30,0.12)'; ctx.fillRect(sx(x), sy(y), 1.8 * p, (y - t) * p); ctx.restore();
        ctx.strokeStyle = shade(c0, -0.5); ctx.lineWidth = max(1.5, 0.1 * p); ctx.strokeRect(sx(x), sy(y), 1.8 * p, (y - t) * p); ctx.beginPath(); ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x + 1.8), sy(t)); ctx.stroke();
        for (m = 0; m < 9; m++) { ctx.fillStyle = m % 2 ? '#1b1a19' : '#d9a92e'; ctx.fillRect(sx(i ? x1 - 0.28 : x0 - 0.02), sy(t + 0.4 + (m + 1) * 0.5), 0.3 * p, 0.5 * p + 1); }
      }
      return;
    }
    // caves and catacombs: the hill (above ground) or the solid rock (underground) the road runs into
    var rf = sp.roof, up = L.under ? 9 : 0.9, sd = L.seed;
    ctx.save(); ctx.beginPath();
    ctx.moveTo(sx(x0 - 1.6), sy(g0 - 1)); ctx.lineTo(sx(x0 - 1.1), sy(g0 + 1.6)); ctx.lineTo(sx(x0 - 0.7), sy(lowAt(sp, x0) + 0.2));
    if (L.under) { ctx.lineTo(sx(x0 - 1.4), sy(rf[0][1] + 1)); ctx.lineTo(sx(x0 - 3), sy(rf[0][1] + 4)); ctx.lineTo(sx(x0 - 5.5), sy(y1 + up)); ctx.lineTo(sx(x1 + 5.5), sy(y1 + up)); ctx.lineTo(sx(x1 + 3), sy(rf[rf.length - 1][1] + 4)); ctx.lineTo(sx(x1 + 1.4), sy(rf[rf.length - 1][1] + 1)); }
    else {
      ctx.lineTo(sx(x0 - 0.9), sy(rf[0][1] + 0.1));
      for (i = 0; i < rf.length; i += 2) ctx.lineTo(sx(rf[i][0]), sy(rf[i][1] + up * (0.5 + 0.5 * hash((rf[i][0] * 3) | 0, sd))));
      ctx.lineTo(sx(x1 + 0.9), sy(rf[rf.length - 1][1] + 0.1));
    }
    ctx.lineTo(sx(x1 + 0.7), sy(lowAt(sp, x1) + 0.2)); ctx.lineTo(sx(x1 + 1.1), sy(g1 + 1.6)); ctx.lineTo(sx(x1 + 1.6), sy(g1 - 1)); ctx.closePath();
    ctx.save(); ctx.clip(); fillWall(s, x0 - 6, x1 + 6, min(g0, g1, sp.y0) - 1, y1 + up); ctx.restore();
    if (L.under) {                                                       // fades into the vault
      var fd = L.fade || (L.fade = fadeSprite(L.P.skyTop)); X0 = sx(x0 - 6); ctx.clip(); ctx.drawImage(fd, X0, sy(y1 + up), (x1 - x0 + 12) * p, (up - 0.5) * p);
    } else { ctx.lineWidth = max(1, 0.07 * p); ctx.strokeStyle = shade(rockCol(), -0.3); ctx.globalAlpha = 0.7; ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
    if (!L.under && (t = OBJ.turf())) {                     // painted turf on the crest
      x = x0 - 0.9; y = rf[0][1] + 0.1;
      for (i = 0; i <= rf.length + 1; i += 2) { m = i < rf.length; X1 = m ? rf[i][0] : x1 + 0.9; Y = m ? rf[i][1] + up * (0.5 + 0.5 * hash((rf[i][0] * 3) | 0, sd)) : rf[rf.length - 1][1] + 0.1; if (X1 > x + 0.01) { stripSeg(t, x, y, X1, Y); x = X1; } y = Y; if (!m) break; }
    } else if (!L.under) for (m = 0; m < 2; m++) {          // turf on the crest
      ctx.beginPath(); ctx.moveTo(sx(x0 - 0.9), sy(rf[0][1] + 0.1));
      for (i = 0; i < rf.length; i += 2) ctx.lineTo(sx(rf[i][0]), sy(rf[i][1] + up * (0.5 + 0.5 * hash((rf[i][0] * 3) | 0, sd))));
      ctx.lineTo(sx(x1 + 0.9), sy(rf[rf.length - 1][1] + 0.1));
      ctx.lineWidth = (m ? 0.1 : 0.34) * p; ctx.strokeStyle = m ? shade(L.P.groundTop, 0.4) : mix(L.P.groundTop, '#56682c', 0.35); ctx.stroke();
    }
  }
  function fadeSprite(col) {
    var cvs = mk(4, 64), c = c2d(cvs), gr;
    if (c) { gr = c.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(0.35, rgba(col, 0.75)); gr.addColorStop(1, rgba(col, 0)); c.fillStyle = gr; c.fillRect(0, 0, 4, 64); }
    return cvs;
  }
  // ragged rock lip over the hard edge of a cave mouth (d = direction into the cave), a dark shadow behind it
  function caveMouth(sp, x0, d, seed) {
    var top = lowAt(sp, x0) + 0.25, g0 = groundY(x0), n = 7, k, j, y, w, c1, p = view.ppm;
    if (g0 == null || sx(x0) < -6 * p || sx(x0) > W + 6 * p) return;
    if (lipArt(x0, d, top, g0 - 0.5)) return;
    c1 = shade(rockCol(), L.under ? -0.12 : -0.08); g0 -= 0.5;
    for (k = 0; k < 3; k++) {
      ctx.beginPath(); ctx.moveTo(sx(x0 - d * 0.5), sy(top)); ctx.lineTo(sx(x0 + d * (2.1 - k * 0.3)), sy(top));
      for (j = 1; j <= n; j++) {
        y = top + (g0 - top) * j / n; w = 0.32 + 0.4 * hash(j, seed + (x0 | 0)) + 1.1 * Math.pow(1 - j / n, 2.4) + (j === n ? 0.45 : 0) - k * 0.2;
        ctx.lineTo(sx(x0 + d * w), sy(y + 0.12 * hash(j, 7)));
      }
      ctx.lineTo(sx(x0 - d * 0.5), sy(g0)); ctx.closePath();
      ctx.fillStyle = k === 0 ? 'rgba(34,14,30,0.4)' : k === 1 ? shade(c1, -0.28) : c1; ctx.fill();
    }
  }
  function drawTunnels() {
    var c = L.ceils, i, sp, p = view.ppm, X0, X1, wx0, wx1, m, tile, e, cc, a, b, y, gy, X, Y, bot, hb;
    if (!c.length) return;
    wx0 = V.wx0 - 7; wx1 = V.wx1 + 7;
    for (i = 0; i < c.length; i++) {
      sp = c[i]; if (sp.x1 < wx0 || sp.x0 > wx1) continue;
      X0 = floor(sx(sp.x0)); X1 = ceil(sx(sp.x1));
      drawFacade(sp);
      // lowest point of the road in view: nothing is painted below it
      a = max(sp.x0, V.wx0); b = min(sp.x1, V.wx1); if (b <= a) continue;
      bot = null; for (m = 0; m <= 12; m++) { gy = groundY(a + (b - a) * m / 12); if (gy != null && (bot == null || gy < bot)) bot = gy; }
      hb = bot == null || L.sky && !L.arcaDeck ? H : min(H, ceil(sy(bot - 0.9)));
      if (hb <= 0) continue;
      ctx.save(); ctx.beginPath(); ctx.moveTo(X0, hb);
      for (m = 0; m < sp.low.length; m++) ctx.lineTo(m === 0 ? X0 : (m === sp.low.length - 1 ? X1 : sx(sp.low[m][0])), sy(sp.low[m][1] + 0.12));
      ctx.lineTo(X1, hb); ctx.closePath();
      ctx.fillStyle = L.cave; ctx.fill(); ctx.clip();
      tile = hallTile(sp.sty);
      if (tile.ok) for (m = floor(max(sp.x0, wx0) / tile.w); m * tile.w < min(sp.x1, wx1); m++) {
        a = max(sp.x0, m * tile.w + 0.01); b = min(sp.x1, (m + 1) * tile.w - 0.01); y = max(lowAt(sp, a), lowAt(sp, b), lowAt(sp, (a + b) / 2)) + 0.05;
        X = floor(sx(m * tile.w)); Y = floor(sy(y)); e = min(1, max(0.02, (hb - Y) / (tile.h * p))); if (hb <= Y) continue;
        ctx.drawImage(tile.cv, 0, 0, tile.cv.width, tile.cv.height * e, X, Y, ceil(tile.w * p) + 1, ceil(tile.h * p * e));
        if (sy(y - tile.h) < hb) { ctx.fillStyle = tile.foot || (tile.foot = hallFoot(sp.sty)); ctx.fillRect(X, floor(sy(y - tile.h)) - 1, ceil(tile.w * p) + 1, hb - sy(y - tile.h) + 2); }
      }
      // the daylight reaches a few metres in from both mouths, the middle of a long hall lies in the dark
      e = L.mouth;
      if (!e) { e = L.mouth = mk(64, 4); cc = c2d(e); if (cc) { var gr = cc.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, rgba('#070403', 0)); gr.addColorStop(1, rgba('#070403', 0.5)); cc.fillStyle = gr; cc.fillRect(0, 0, 64, 4); } }
      a = min(6, (sp.x1 - sp.x0) / 2); gy = sy(max(lowAt(sp, sp.x0), lowAt(sp, sp.x1)) + 0.05); for (m = 0; m < sp.low.length; m++) gy = min(gy, sy(sp.low[m][1] + 0.05));
      ctx.globalAlpha = sp.sty === 'gate' ? 0.6 : 0.9;
      ctx.drawImage(e, X0, gy, a * p, max(0, hb - gy));
      ctx.save(); ctx.translate(X1, 0); ctx.scale(-1, 1); ctx.drawImage(e, 0, gy, a * p, max(0, hb - gy)); ctx.restore();
      if (X1 - X0 > 2 * a * p + 1) { ctx.fillStyle = 'rgba(7,4,3,0.5)'; ctx.fillRect(X0 + a * p, gy, X1 - X0 - 2 * a * p, max(0, hb - gy)); }
      ctx.globalAlpha = 1;
      // reveal: the inner edge of both portals
      if (sp.sty !== 'cave' && sp.sty !== 'catacomb') ctx.fillStyle = 'rgba(34,14,30,0.35)', ctx.fillRect(X0, sy(lowAt(sp, sp.x0) + 0.1), 0.16 * p, H), ctx.fillRect(X1 - 0.16 * p, sy(lowAt(sp, sp.x1) + 0.1), 0.16 * p, H);
      ctx.restore();
      if (sp.sty === 'cave' || sp.sty === 'catacomb') { caveMouth(sp, sp.x0, 1, i); caveMouth(sp, sp.x1, -1, i); }
    }
  }
  // mine levels: sleepers and a rail along the road (visual only, sampled every 1.1 m in view)
  function drawRails() {
    var p = view.ppm, wx0 = view.x - (W * view.ax + view.ox) / p - 2, wx1 = wx0 + W / p + 4, x, gy, prev = null, on = false, sl = 1.1;
    ctx.fillStyle = '#2e2218';
    for (x = floor(wx0 / sl) * sl; x < wx1; x += sl) { gy = groundY(x); if (gy != null && abs(groundAng(x)) < 0.5) ctx.fillRect(sx(x) - 0.34 * p, sy(gy + 0.07), 0.68 * p, max(1, 0.1 * p)); }
    ctx.strokeStyle = '#8a8f96'; ctx.lineWidth = max(1, 0.06 * p); ctx.beginPath();
    for (x = floor(wx0 / 0.55) * 0.55; x < wx1; x += 0.55) {
      gy = groundY(x);
      if (gy == null || (prev != null && abs(gy - prev) > 0.5)) { on = false; prev = gy; continue; }
      if (on) ctx.lineTo(sx(x), sy(gy + 0.12)); else { ctx.moveTo(sx(x), sy(gy + 0.12)); on = true; }
      prev = gy;
    }
    ctx.stroke();
  }
  // underground: the screen goes dark except for the headlight cone, a halo round the bike and the light pools.
  // Rendered into a tiny canvas (2 gradients + a few sprites per frame) and stretched over the screen.
  var DARK = { mine: ['5,3,2', 0.6], cave: ['1,4,7', 0.56], hypogeum: ['8,2,2', 0.6], tempesta: ['10,12,26', 0.34] }, darkCv = null, bgEase = 0, bgHz = 0;
  function drawDark(theme) {
    var D = DARK[theme]; if (!D) return;
    var dw = 128, dh = max(8, round(128 * H / W)), c, k = dw / W, bx = gp.x * k, by = gp.y * k, a = gp.angle || 0, ca = cos(a), sa = -sin(a), R, gr, i, l, len, hx, hy, ex, ey, nx, ny, wd;
    if (!darkCv) darkCv = mk(dw, dh); else if (darkCv.width !== dw || darkCv.height !== dh) { darkCv.width = dw; darkCv.height = dh; }
    c = c2d(darkCv); if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, dw, dh);
    c.fillStyle = 'rgba(' + D[0] + ',' + (theme === 'tempesta' ? (D[1] * (1 - 0.8 * clamp(bolt.f, 0, 1))).toFixed(3) : D[1]) + ')'; c.fillRect(0, 0, dw, dh);
    if (bgEase > 0 && tunnelK < 0.98) {      // a painted place stays visible above the horizon; road, tunnels and headlight as dark as ever
      c.globalCompositeOperation = 'destination-out'; gr = c.createLinearGradient(0, bgHz * k * 0.74, 0, (bgHz + H * 0.09) * k); gr.addColorStop(0, 'rgba(0,0,0,' + (bgEase * (1 - tunnelK)).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, dw, dh); c.globalCompositeOperation = 'source-over';
    }
    c.globalCompositeOperation = 'destination-out';
    R = 3.4 * view.ppm * k;
    gr = c.createRadialGradient(bx, by, 0, bx, by, R); gr.addColorStop(0, 'rgba(34,14,30,0.95)'); gr.addColorStop(1, 'rgba(34,14,30,0)');
    c.fillStyle = gr; c.fillRect(bx - R, by - R, 2 * R, 2 * R);
    hx = bx + ca * 0.75 * view.ppm * k; hy = by + sa * 0.75 * view.ppm * k - 0.6 * view.ppm * k * ca;
    len = dw * 0.62; ex = hx + ca * len; ey = hy + sa * len; nx = -sa; ny = ca; wd = len * 0.36;
    gr = c.createLinearGradient(hx, hy, ex, ey); gr.addColorStop(0, 'rgba(34,14,30,1)'); gr.addColorStop(0.6, 'rgba(34,14,30,0.75)'); gr.addColorStop(1, 'rgba(34,14,30,0)');
    c.fillStyle = gr;
    // nested wedges: a bright core and a soft edge
    for (i = 0; i < 6; i++) {
      l = wd * (0.4 + i * 0.16); R = 0.6 + i * 0.35; c.globalAlpha = 0.45;
      c.beginPath(); c.moveTo(hx - nx * R, hy - ny * R); c.lineTo(ex - nx * l, ey - ny * l); c.lineTo(ex + nx * l * 0.8, ey + ny * l * 0.8); c.lineTo(hx + nx * R, hy + ny * R); c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
    for (i = 0; i < nLights; i++) { l = lights[i]; R = l.r * 1.4 * view.ppm * k; c.globalAlpha = min(1, l.a * 1.6); c.drawImage(glowSprite(l.c), sx(l.x) * k - R, sy(l.y) * k - R, 2 * R, 2 * R); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    ctx.drawImage(darkCv, 0, 0, W, H);
  }
  function hallFoot(sty) {      // the plain wall below a 7 m tile (deep dips of the road)
    return sty === 'hangar' ? mix(steelCol(), '#0c0a0a', 0.7) : sty === 'cave' ? mix(rockCol(), '#0a0503', 0.6) : sty === 'catacomb' ? L.cave : (plinthCols(), mix(L.stone, '#1d110a', 0.66));
  }
  function drawTorches(dt) {
    var c = L.ceils, i, sp, p = view.ppm, wx0, wx1, k, x, gy, ty;
    if (!c.length) return;
    wx0 = view.x - (W * view.ax + view.ox) / p - 4; wx1 = wx0 + W / p + 8;
    for (i = 0; i < c.length; i++) {
      sp = c[i]; if (sp.x1 < wx0 || sp.x0 > wx1) continue;
      for (k = ceil((max(sp.x0 + 1, wx0) - 3.5) / 7); k * 7 + 3.5 < min(sp.x1 - 1, wx1); k++) {
        x = k * 7 + 3.5; gy = groundY(x);
        if (sp.sty === 'hangar' || sp.sty === 'gate' || sp.sty === 'fort') {            // hung from the roof
          ty = lowAt(sp, x) - 0.62; if (gy != null && ty < gy + 2.2) ty = gy + 2.2;
          if (sp.sty === 'hangar') { drawSprite(OBJ.hlamp(), x, ty, 0); addLight(x, ty - 0.5, 4.2, 0.42, 0); drawSprite(OBJ.lampcone(), x, ty - 0.06, 0); }
          else { drawSprite(OBJ.lantern(), x, ty, sin(clock * 1.3 + x) * 0.05); addLight(x, ty, 4.2, 0.55, 0); }
          continue;
        }
        ty = gy != null ? min(gy + 2.3, sp.y0 - 0.7) : sp.y0 - 1.3;
        drawSprite(OBJ.torch(), x, ty, 0);
        flameAt(x, ty + 0.02, 0.5, x * 3.1);
        addLight(x, ty + 0.3, 3.6, 0.5, 0);
        if (dt > 0 && Math.random() < dt * 1.5) spawn(2, x, ty + 0.4, rnd(-0.3, 0.3), rnd(0.6, 1.4), rnd(0.6, 1.2), 0.03, '#ffb347', -0.2, 0.5, 0, true, 0.9);
      }
    }
  }

  // ---- wind creatures: rolling dried thistles and dust devils
  var thistles = [{ on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, r: 0.35 }, { on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, r: 0.35 }, { on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, r: 0.35 }, { on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, r: 0.35 }];
  var devils = [{ on: false, x: 0, age: 0, life: 1, h: 6 }, { on: false, x: 0, age: 0, life: 1, h: 6 }];
  function resetAtmo() {
    var i;
    for (i = 0; i < thistles.length; i++) thistles[i].on = false;
    for (i = 0; i < devils.length; i++) devils[i].on = false;
    nLights = 0; bolt.next = 0; bolt.t0 = -9; bolt.f = 0; fwNext = clock + 1.5; tunnelK = 0; hurt = 0; impact = 0; punch = 0; fireT = -9;
  }
  function updateAtmo(dt) {
    if (dt <= 0 || !L) return;
    var p = view.ppm, wx0 = view.x - (W * view.ax) / p, wx1 = wx0 + W / p, i, th, dv, gy, w = wind.v, aw = wind.abs;
    for (i = 0; i < thistles.length; i++) {
      th = thistles[i];
      if (!th.on) {
        if (aw > 2 && Math.random() < dt * 0.22 * min(3, aw / 4)) {
          th.x = (w * 0.8 - ((cur.sim && cur.sim.state && cur.sim.state.vx) || 0)) > 0 ? wx0 - 1.5 : wx1 + 1.5; gy = groundY(th.x);
          if (gy != null && !inTunnel(th.x)) { th.on = true; th.r = rnd(0.28, 0.45); th.y = gy + th.r; th.vx = w * 0.7; th.vy = 0; th.rot = 0; }
        }
        continue;
      }
      th.vx += (w * 0.8 - th.vx) * min(1, dt * 1.5); th.vy -= 13 * dt;
      th.x += th.vx * dt; th.y += th.vy * dt; th.rot -= th.vx / th.r * dt;
      gy = groundY(th.x);
      if (gy != null && th.y < gy + th.r) { th.y = gy + th.r; th.vy = th.vy < -2.5 ? -th.vy * 0.45 : (Math.random() < dt * 2.5 ? rnd(1.5, 3.2) : 0); }
      if (th.x < wx0 - 8 || th.x > wx1 + 8 || th.y < view.y - 30) th.on = false;
    }
    for (i = 0; i < devils.length; i++) {
      dv = devils[i];
      if (!dv.on) {
        if (L.dry && aw > 1.5 && Math.random() < dt * 0.07) {
          dv.x = wx0 + rnd(0.3, 1.2) * (wx1 - wx0);
          if (groundY(dv.x) != null && !inTunnel(dv.x)) { dv.on = true; dv.age = 0; dv.life = rnd(5, 9); dv.h = rnd(4.5, 7.5); }
        }
        continue;
      }
      dv.age += dt; dv.x += w * 0.45 * dt;
      if (dv.age > dv.life || groundY(dv.x) == null || dv.x < wx0 - 10 || dv.x > wx1 + 10) dv.on = false;
    }
  }
  // sand sheets racing low over the road, drawn on twos; thicker with the wind
  function drawSand() {
    var p = view.ppm, i, n = lowQ ? 5 : 9, x, gy, sp = wind.v * 1.1 + (wind.v < 0 ? -2.5 : 2.5), wd = V.wx1 - V.wx0 + 14, u, a, len, t = twos() / 12, y2, sg = sp < 0 ? -1 : 1;
    ctx.fillStyle = L.sandCol || (L.sandCol = shade(mix(L.P.groundTop, '#f3d08c', 0.5), 0.2));
    for (i = 0; i < n; i++) {
      u = (hash(i, 91) * wd + t * sp * (0.7 + 0.6 * hash(i, 92))) % wd; if (u < 0) u += wd;
      x = floor(V.wx0 / wd) * wd + u; if (x < V.wx0 - 7) x += wd; if (x > V.wx1 + 7) x -= wd;
      gy = groundY(x); if (gy == null || inTunnel(x)) continue; len = 2.2 + 3 * hash(i, 93); y2 = groundY(x + sg * len); if (y2 == null) continue;
      a = (0.1 + 0.2 * min(1, wind.abs / 9)) * L.sand * (0.6 + 0.4 * hash(i, 94));
      ctx.globalAlpha = a; bru(ctx, sx(x), sy(gy + 0.12 + 0.35 * hash(i, 95)), atan2(-(y2 - gy), sg * len), len * p, (0.12 + 0.2 * hash(i, 96)) * p, i + (twos() >> 1));
      ctx.globalAlpha = a * 0.8; bru(ctx, sx(x + sg * 0.6), sy(gy + 0.05), atan2(-(y2 - gy), sg * len), len * 0.7 * p, 0.08 * p, i + 3);
    }
    ctx.globalAlpha = 1;
  }
  // dark, out-of-focus foreground: a strip of dunes, rocks and scrap silhouettes low on the screen, faster than the road
  var foreCv = null, foreKey = '';
  function drawFore() {
    if (lowQ || L.w4 || L.sky) return;
    var key = L.def.id + '|' + W + 'x' + H, c, w, h, i, x, k, u, off, col;
    if (foreKey !== key) {
      foreKey = key; w = min(2048, round(W * 1.3)); h = round(H * 0.13); if (foreCv) freeCv(foreCv); foreCv = mk(w, h); c = c2d(foreCv); if (!c) return;
      col = L.under ? mix(L.deep, '#0c0712', 0.6) : L.night ? '#0e0c1a' : mix(L.deep, '#22101c', 0.65); u = h / 100; k = L.seed;
      for (var ps = -1; ps <= 1; ps++) {
        c.setTransform(1, 0, 0, 1, ps * w, 0); c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
        for (i = 0; i <= 26; i++) c.lineTo(i / 26 * w, h - u * (10 + 13 * sin(i / 26 * TAU * 2 + k) + 9 * sin(i / 26 * TAU * 5 + k * 2) + 5 * hash(i % 26, k))); c.lineTo(w, h); c.closePath(); c.fill();
        for (i = 0; i < 4; i++) {
          x = (i + 0.2 + 0.6 * hash(i, k + 1)) / 4 * w; off = hash(i, k + 2);
          if (off < 0.45) { c.beginPath(); blob(c, x, h - u * 8, u * (30 + 40 * off), u * (24 + 50 * off), i + k); c.fill(); }
          else if (off < 0.75) for (var q = 0; q < 9; q++) bru(c, x + (q - 4) * u * 3, h, -PI / 2 + (q - 4) * 0.13, u * (30 + 34 * hash(q, i)), u * 5, q + i);
          else { bru(c, x, h, -1.2, u * 84, u * 9, i); bru(c, x + u * 24, h, -1.75, u * 64, u * 8, i + 1); bru(c, x - u * 12, h - u * 40, 0.12, u * 70, u * 6, i + 2); }
        }
        c.fillStyle = rimCol(); c.globalAlpha = 0.16; c.globalCompositeOperation = 'source-atop'; for (i = 0; i < 26; i++) bru(c, hash(i, k + 5) * w, h * (0.15 + 0.7 * hash(i, k + 6)), -0.2 + hash(i, 7) * 0.5, u * 26, u * 4, i); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
    }
    w = foreCv.width; h = foreCv.height; off = (view.x * V.ppmRef * 1.35) % w; if (off < 0) off += w; off = round(off);
    ctx.globalAlpha = 0.92; ctx.drawImage(foreCv, -off, H - h + 1); if (w - off < W) ctx.drawImage(foreCv, w - off, H - h + 1); ctx.globalAlpha = 1;
  }
  function drawAtmo() {
    var i, th, dv, p = view.ppm, t = clock, k, gy, a, X, Y, rx, col;
    for (i = 0; i < thistles.length; i++) { th = thistles[i]; if (th.on) { ctx.save(); ctx.translate(sx(th.x), sy(th.y)); ctx.rotate(-th.rot); k = th.r / 0.5 * p; var s = OBJ.thistle(); if (s.ok) ctx.drawImage(s.cv, -s.w / 2 * k, -s.h / 2 * k, s.w * k, s.h * k); ctx.restore(); } }
    for (i = 0; i < devils.length; i++) {
      dv = devils[i]; if (!dv.on) continue;
      gy = groundY(dv.x); if (gy == null) continue;
      a = min(1, dv.age / 1.2, (dv.life - dv.age) / 1.2); col = dustCol();
      ctx.fillStyle = col;
      for (k = 0; k < 10; k++) {
        X = sx(dv.x + sin(t * 3.1 + k * 0.75) * 0.1 * k + wind.v * 0.012 * k * k); Y = sy(gy + 0.15 + k * dv.h / 10); rx = (0.28 + k * 0.17) * p;
        ctx.globalAlpha = a * (0.2 - k * 0.012);
        ctx.beginPath(); blob(ctx, X, Y, rx, 0.3 * p, k + twos()); ctx.fill();
      }
      ctx.globalAlpha = a * 0.7; ctx.fillStyle = shade(col, -0.35);
      for (k = 0; k < 7; k++) {
        var hh = ((t * 0.35 + k * 0.143) % 1), rr = 0.3 + hh * 1.6;
        ctx.fillRect(sx(dv.x + cos(t * 7 + k * 2.3) * rr + wind.v * 0.012 * hh * hh * 100), sy(gy + hh * dv.h), max(2, 0.06 * p), max(2, 0.06 * p));
      }
      ctx.globalAlpha = 1;
    }
  }
  // falling rocks supplied by physics (sim.rocks): shadow telegraph on the ground, tumbling boulder, dust on impact
  function drawRocks(sim, dt) {
    var rocks = sim.rocks || (sim.state && sim.state.rocks), i, r, rr, gy, p = view.ppm, X, hgt, a;
    if (!rocks || !rocks.length) return;
    for (i = 0; i < rocks.length; i++) {
      r = rocks[i];
      if (!r || r.dead || r.gone || r.active === false || r.alive === false || !isFinite(r.x + r.y)) continue;
      X = sx(r.x); if (X < -3 * p || X > W + 3 * p) continue;
      rr = +r.r || +r.radius || 0.5; gy = groundY(r.x);
      if (gy != null) {
        hgt = r.y - rr - gy;
        if (hgt > 0.3) {
          a = clamp(1 - hgt / 14, 0.12, 0.6);
          ctx.globalAlpha = a; ctx.fillStyle = '#140a05'; ctx.beginPath(); ctx.ellipse(X, sy(gy - 0.02), rr * (1.1 + hgt * 0.04) * p, 0.14 * p, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = a * (0.6 + 0.4 * sin(clock * 16)); ctx.strokeStyle = '#ff5340'; ctx.lineWidth = max(1, 0.05 * p); ctx.beginPath(); ctx.ellipse(X, sy(gy - 0.02), rr * 1.5 * p, 0.2 * p, 0, 0, TAU); ctx.stroke();
          ctx.globalAlpha = 1; r._rl = false;
        } else if (r._rl === false) { r._rl = true; fxDust(r.x, gy + 0.1, 9, 3.2); shake = max(shake, 5 * DPR); }
      }
      if (r._rv == null) r._rv = (i + ((r.x * 3) | 0)) & 1;
      var s = OBJ.rock(r._rv), ang = typeof r.angle === 'number' ? r.angle : typeof r.rot === 'number' ? r.rot : clock * 3 + i, k = rr / 0.5 * p;
      if (s.ok) { ctx.save(); ctx.translate(X, sy(r.y)); ctx.rotate(-ang); ctx.drawImage(s.cv, -s.w / 2 * k, -s.h / 2 * k, s.w * k, s.h * k); ctx.restore(); }
      if (dt > 0 && (r.vy == null || r.vy < -2) && Math.random() < dt * 18) spawn(0, r.x + rnd(-rr, rr), r.y + rr * 0.5, rnd(-0.4, 0.4), rnd(0, 1), rnd(0.4, 0.8), rnd(0.08, 0.16), dustCol(), 0.5, 1.5, 0.4, false, 0.4);
    }
  }
  // enemies own their drawing: hand them the canvas in world metres, y up
  var evw = { x0: 0, x1: 0, y0: 0, y1: 0, ppm: 60, t: 0, dpr: 1 }, enemyErr = false;
  function drawEnemies(session) {
    var en = session.enemies;
    if (!en || typeof en.draw !== 'function') return;
    var p = view.ppm, ox = W * view.ax + view.ox, oy = H * view.ay + view.oy, pg = g;
    evw.x0 = view.x - ox / p; evw.x1 = evw.x0 + W / p; evw.y1 = view.y + oy / p; evw.y0 = evw.y1 - H / p; evw.ppm = p; evw.t = clock; evw.dpr = DPR;
    ctx.save();
    try {
      ctx.setTransform(p, 0, 0, -p, ox - view.x * p, oy + view.y * p);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      en.draw(ctx, evw);
      if (RB.skills && RB.skills.ride) RB.skills.ride.draw(ctx, evw);
    } catch (e) {
      if (!enemyErr) { enemyErr = true; try { if (root.console && root.console.warn) root.console.warn('RB.render: enemies.draw failed', e); } catch (e2) { /* ignore */ } }
    } finally {
      ctx.restore(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; g = pg;
    }
  }

  // ------------------------------------------------------------------ particles (pooled) + floating texts
  var MAXP = 400, parts = [], pIdx = 0, texts = [];
  (function () { for (var i = 0; i < MAXP; i++) parts.push({ on: false, type: 0, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 0.1, col: '#fff', grav: 0, drag: 0, grow: 0, add: false, a0: 1, rot: 0, vr: 0 }); })();
  var acc = { dust: 0, dust2: 0, exh: 0, boost: 0, hp: 0, storm: 0, raid: 0, grind: 0, trail: 0, wind: 0, ember: 0, rockd: 0, upg: 0, usp: 0, fury: 0 };
  function rnd(a, b) { return a + (b - a) * Math.random(); }
  function spawn(type, x, y, vx, vy, life, size, col, grav, drag, grow, add, a0) {
    var p = parts[pIdx]; pIdx = (pIdx + 1) % MAXP;
    p.on = true; p.type = type; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.size = size; p.col = col;
    p.grav = grav || 0; p.drag = drag || 0; p.grow = grow || 0; p.add = !!add; p.a0 = a0 == null ? 1 : a0;
    p.rot = Math.random() * TAU; p.vr = (Math.random() - 0.5) * 12;
    return p;
  }
  function resetFx() {
    for (var i = 0; i < MAXP; i++) parts[i].on = false;
    texts.length = 0; shake = 0; flash = 0; flashCol = '255,214,150'; furyK = 0; furyOn = false;
    for (var k in acc) acc[k] = 0;
    resetAtmo();
  }
  function updateParticles(dt) {
    if (dt <= 0) return;
    var i, p, gy, bounce = mode === 'play' && !!L;
    for (i = 0; i < MAXP; i++) {
      p = parts[i]; if (!p.on) continue;
      p.life -= dt; if (p.life <= 0) { p.on = false; continue; }
      p.vy -= p.grav * dt;
      if (p.drag) { var d = max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.size += p.grow * dt; p.rot += p.vr * dt;
      if (bounce && p.type === 1 && p.vy < 0) {
        gy = groundY(p.x);
        if (gy != null && p.y < gy + p.size * 0.5 && p.y > gy - 1) { p.y = gy + p.size * 0.5; p.vy *= -0.35; p.vx *= 0.6; p.vr *= 0.5; }
      }
    }
    for (i = texts.length - 1; i >= 0; i--) { texts[i].age += dt; if (texts[i].age > 1.5) texts.splice(i, 1); }
  }
  function drawParticles() {
    var pass, i, p, a, X, Y, s, pm = view.ppm, q;
    for (pass = 0; pass < 2; pass++) {
      if (pass === 1) ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < MAXP; i++) {
        p = parts[i]; if (!p.on || p.add !== (pass === 1)) continue;
        X = sx(p.x); Y = sy(p.y); s = p.size * pm;
        if (X < -s - 40 || X > W + s + 40 || Y < -s - 40 || Y > H + s + 40) continue;
        a = p.life / p.max;
        switch (p.type) {
          case 0:       // drawn puff: angular shape, plum belly, light on the sun's side; a new drawing 12 times a second
            q = i + (twos() >> 1); ctx.globalAlpha = min(1, a * p.a0 * 1.15); ctx.fillStyle = p.col; ctx.beginPath(); blob(ctx, X, Y, s, s * 0.86, q); ctx.fill();
            if (pass === 0 && s > 3) {
              ctx.globalAlpha *= 0.34; ctx.fillStyle = '#4a2140'; ctx.beginPath(); blob(ctx, X + s * 0.24, Y + s * 0.34, s * 0.66, s * 0.44, q + 3); ctx.fill();
              ctx.fillStyle = '#fff0cc'; ctx.beginPath(); blob(ctx, X - s * 0.26, Y - s * 0.3, s * 0.5, s * 0.36, q + 5); ctx.fill();
            }
            break;
          case 1:
            ctx.globalAlpha = min(1, a * 3); ctx.save(); ctx.translate(X, Y); ctx.rotate(p.rot);
            q = 0.35 + 0.5 * hash(i, 5);       // a splinter: every one its own shape, a lit edge
            ctx.fillStyle = p.col; ctx.beginPath(); ctx.moveTo(-s * (0.5 + 0.3 * hash(i, 9)), -s * 0.2 * q); ctx.lineTo(-s * 0.1, -s * 0.62 * q); ctx.lineTo(s * (0.55 + 0.35 * hash(i, 11)), -s * 0.3 * q); ctx.lineTo(s * 0.42, s * 0.34 * q); ctx.lineTo(-s * 0.22, s * 0.6 * q); ctx.closePath(); ctx.fill();
            ctx.fillStyle = HI; ctx.beginPath(); ctx.moveTo(-s * 0.5, -s * 0.2 * q); ctx.lineTo(-s * 0.1, -s * 0.62 * q); ctx.lineTo(s * 0.55, -s * 0.3 * q); ctx.lineTo(-s * 0.05, -s * 0.3 * q); ctx.closePath(); ctx.fill();
            ctx.restore(); break;
          case 2: ctx.globalAlpha = a * 0.85 * p.a0; ctx.fillStyle = p.col; s *= 0.35 + 0.65 * a; ctx.beginPath(); blob(ctx, X, Y, s * 0.95, s * 1.1, i + twos()); ctx.fill(); break;
          case 3:
            ctx.globalAlpha = a; ctx.strokeStyle = p.col; ctx.lineWidth = max(1, s); ctx.beginPath(); ctx.moveTo(X, Y);
            ctx.lineTo(X - p.vx * 0.035 * pm, Y + p.vy * 0.035 * pm); ctx.stroke(); break;
          case 4:       // shock ring: torn arcs, a new drawing on twos
            ctx.globalAlpha = a * 0.75; ctx.fillStyle = p.col; ctx.beginPath(); q = i * 7 + twos();
            for (var ra = 0; ra < 7; ra++) { var r0 = ra * 0.9 + hash(q, ra) * 0.5, r1 = r0 + 0.35 + 0.4 * hash(ra, q), rw = max(1.5, s * 0.16 * a) + DPR; ctx.moveTo(X + cos(r0) * s, Y + sin(r0) * s); ctx.arc(X, Y, s, r0, r1); ctx.lineTo(X + cos((r0 + r1) / 2) * (s - rw), Y + sin((r0 + r1) / 2) * (s - rw)); ctx.closePath(); }
            ctx.fill(); break;
          case 8: ctx.globalAlpha = 1; if (blast(ctx, X, Y, p.max - p.life, { r: s, life: p.max, seed: i })) break; ctx.globalAlpha = min(1, a * 1.7); try { RB.paint.burst(ctx, X, Y, p.max - p.life, { r: s, life: p.max, color: p.col, smoke: '#a07a64', seed: i }); } catch (eB) { modErr('paint', 'burst', eB); p.on = false; } break;
          case 5: ctx.globalAlpha = min(1, a * 2) * p.a0; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(X, Y, s, 0, TAU); ctx.fill(); break;
          case 7:       // wind streak: fades in and out, drawn along its own velocity
            ctx.globalAlpha = sin(a * PI) * p.a0; ctx.strokeStyle = p.col; ctx.lineWidth = max(1, s); ctx.beginPath(); ctx.moveTo(X, Y);
            ctx.lineTo(X - p.vx * 0.07 * pm, Y + p.vy * 0.07 * pm); ctx.stroke(); break;
          default:
            q = abs(sin(p.rot * 2));
            ctx.globalAlpha = min(1, a * 2.5); ctx.save(); ctx.translate(X, Y); ctx.rotate(p.rot * 0.5);
            ctx.fillStyle = p.col; ctx.fillRect(-s / 2, -s * 0.3 * q - 0.5, s, s * 0.6 * q + 1); ctx.restore();
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  // letters with an outline are slow to draw (up to 50 ms for a new line on a phone-like browser), so every line is painted once and then only copied
  var textCv = new Map();
  function textPic(t, fs) {
    var k = fs + t.col + t.text, c = textCv.get(k), x, f = '800 ' + fs + 'px ' + FONT, old; if (c) return c;
    c = mk(8, 8); x = c2d(c); if (!x) return null; x.font = f; var m = x.measureText(t.text), w = m && m.width > 0 ? m.width : t.text.length * fs * 0.6;
    c.width = ceil(w + fs * 0.6); c.height = ceil(fs * 1.7); x.font = f; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = fs * 0.22; x.strokeStyle = 'rgba(20,9,4,0.85)'; x.strokeText(t.text, c.width / 2, c.height / 2); x.fillStyle = t.col; x.fillText(t.text, c.width / 2, c.height / 2);
    if (textCv.size > 24) { old = textCv.keys().next().value; freeCv(textCv.get(old)); textCv.delete(old); }
    textCv.set(k, c); return c;
  }
  function drawTexts() {
    if (!texts.length) return;
    var i, t, a, fs = round((portrait ? 17 : 20) * DPR);
    for (i = 0; i < texts.length; i++) {
      t = texts[i]; a = t.age < 0.12 ? t.age / 0.12 : clamp((1.5 - t.age) / 0.5, 0, 1);
      var X = clamp(sx(t.x), fs * 2, W - fs * 2), Y = sy(t.y + t.age * 1.3) - (1 - min(1, t.age / 0.12)) * fs * 0.5;
      var s = textPic(t, fs); if (!s) continue;
      ctx.globalAlpha = a; ctx.drawImage(s, X - s.width / 2, Y - s.height / 2);
    }
    ctx.globalAlpha = 1;
  }
  function floatText(text, x, y, color) {
    if (text == null) return;
    if (texts.length > 12) texts.shift();
    for (var i = 0; i < texts.length; i++) if (abs(texts[i].x - x) < 2 && abs(texts[i].y - y) < 0.6 && texts[i].age < 0.5) y += 0.7;
    texts.push({ text: String(text), x: +x || 0, y: +y || 0, col: color || '#ffd34d', age: 0 });
  }

  var FLAME = ['#ffe9a8', '#ffb347', '#ff7a1a', '#e0421a'], NITRO = ['#eaffff', '#62f1ff', '#2a9bff', '#7d6bff'],
    CONF = ['#cf142b', '#f4f1e8', '#e8b62c', '#62f1ff', '#ff8a2a', '#5d8a45'];
  function dustCol() { return L ? mix(L.P.groundTop, '#ffffff', 0.15) : '#f1dcae'; }
  // blast(c, x, y, t, {r, life, seed}): the painted explosion (art-src/world/blast.js), t in seconds, drawn on twos; works in pixels and in metres (y up).
  // false = pictures missing, the caller draws its own. Also for enemies.js: RB.render.blast
  var BLA = ['ex_f0', 'ex_f1', 'ex_f2', 'ex_s0', 'ex_s1', 'ex_s2'];
  function blast(c, x, y, t, o) {
    var i, e, E = [], A = RB.artIndex, u, r = o.r || 1, up = 1, ga = c.globalAlpha, sd = o.seed || 0, m; if (!A || !A['world/ex_f0'] || !mod('paint', 'art')) return false;
    for (i = 0; i < 6; i++) { try { e = RB.paint.art('world/' + BLA[i]); } catch (x2) { return false; } if (!e || !e.ready || !e.img) return false; E.push(e); }
    t = floor(t * 12 + 0.001) / 12; u = t / (o.life || 0.7); if (u < 0 || u >= 1) return true; m = c.getTransform ? c.getTransform() : null; if (m && m.d < 0) up = -1;
    function put(k, q, a, dy, rot) { if (a <= 0.02) return; c.save(); c.globalAlpha = ga * min(1, a); c.translate(x, y - up * dy * r); c.rotate(rot); c.scale(q * r / 86 * (sd & 1 ? -1 : 1), up * q * r / 86); c.drawImage(E[k].img, -100, -100, 200, 200); c.restore(); }
    var rt = (hash(sd, 7) - 0.5) * 0.7;
    if (u < 0.14) put(0, 0.9, 1, 0, rt); else if (u < 0.34) { put(3, 0.95, 1, 0.08, rt); put(1, 1.02, 1, 0, rt + 0.3); } else if (u < 0.52) { put(3, 1.12, 1, 0.16, rt + 0.1); put(2, 0.82, 0.95, 0.04, rt + 0.5); } else if (u < 0.74) put(4, 1.2, 0.95, 0.3, rt + 0.1); else put(5, 1.3, (1 - u) * 3.4, 0.45, rt + 0.15);
    return true;
  }
  function fxExplode(x, y) {
    var i, a, v, pt = mod('paint', 'burst');
    if (pt) { spawn(8, x, y + 0.3, 0, 0, 0.8, 2.1, '#ff8a2a', 0, 0, 0, false); spawn(8, x + rnd(-0.9, 0.9), y + rnd(0.5, 1.4), 0, 0.6, 0.6, 1.2, '#e8622a', 0, 0, 0, false); }      // painted: star, fire, torn smoke
    for (i = pt ? 16 : 0; i < 16; i++) { a = rnd(0, TAU); v = rnd(1.5, 7); spawn(2, x + cos(a) * 0.3, y + sin(a) * 0.3, cos(a) * v, sin(a) * v + 1.5, rnd(0.35, 0.75), rnd(0.35, 0.75), FLAME[(Math.random() * 4) | 0], -2, 3, 0.7, true); }
    for (i = pt ? 10 : 0; i < 10; i++) { a = rnd(0, TAU); v = rnd(0.6, 3); spawn(0, x, y, cos(a) * v, sin(a) * v + 1, rnd(1.0, 1.9), rnd(0.35, 0.7), pt ? '#8a6a60' : '#2a2420', -1.3, 1.4, 0.9, false, 0.6); }
    for (i = 0; i < 14; i++) { a = rnd(0.2, PI - 0.2); v = rnd(4, 12); spawn(1, x, y + 0.2, cos(a) * v, sin(a) * v, rnd(1.2, 2.3), rnd(0.1, 0.24), ['#b3321f', '#5a1810', '#2b2c30', '#c9a227'][(Math.random() * 4) | 0], 15, 0.3); }
    for (i = 0; i < 12; i++) { a = rnd(0, TAU); v = rnd(6, 16); spawn(3, x, y, cos(a) * v, sin(a) * v, rnd(0.25, 0.5), 0.035, '#ffe9a8', 8, 1, 0, true); }
    if (!pt) spawn(4, x, y, 0, 0, 0.45, 0.5, '#fff1c0', 0, 0, 13, true);
    shake = max(shake, 17 * DPR); if (0.55 > flash) { flash = 0.55; flashCol = '255,214,150'; }
  }
  function fxDust(x, y, n, v) {
    for (var i = 0; i < n; i++) spawn(0, x + rnd(-0.3, 0.3), y + rnd(0, 0.15), rnd(-v, v), rnd(0.3, v * 0.6), rnd(0.45, 0.95), rnd(0.1, 0.22), dustCol(), -0.3, 2.2, 0.55, false, 0.5);
  }
  function fxSparks(x, y, n, col) {
    var i, a, v;
    for (i = 0; i < n; i++) { a = rnd(0, PI); v = rnd(3, 10); spawn(3, x, y, cos(a) * v, sin(a) * v, rnd(0.2, 0.5), 0.03, col || '#ffd98a', 12, 1, 0, true); }
  }
  function fxBurst(x, y, cols, n) {
    var i, a, v;
    for (i = 0; i < n; i++) { a = rnd(0, TAU); v = rnd(2, 6); spawn(1, x, y, cos(a) * v, sin(a) * v + 2, rnd(0.4, 0.8), rnd(0.07, 0.14), cols[(Math.random() * cols.length) | 0], 9, 1.5); }
    spawn(4, x, y, 0, 0, 0.35, 0.3, cols[0], 0, 0, 6, true);
  }
  function fxConfetti(x, y, cols, n, spread) {
    var i;
    for (i = 0; i < n; i++) spawn(6, x + rnd(-spread, spread), y + rnd(-0.5, 0.8), rnd(-3.5, 3.5), rnd(2, 8), rnd(1.2, 2.4), rnd(0.12, 0.2), cols[(Math.random() * cols.length) | 0], 7, 1.6);
  }
  function fxSplash(x, y) {
    var i, a, v, col = L && L.P.sea ? mix(L.P.sea, '#ffffff', 0.6) : '#c8f4f6';
    for (i = 0; i < 26; i++) { a = rnd(0.5, PI - 0.5); v = rnd(3, 10); spawn(5, x + rnd(-0.5, 0.5), y, cos(a) * v, sin(a) * v, rnd(0.6, 1.2), rnd(0.05, 0.12), col, 14, 0.4, 0, false, 0.9); }
    for (i = 0; i < 8; i++) spawn(0, x + rnd(-0.9, 0.9), y + 0.1, rnd(-1, 1), rnd(0.5, 2), rnd(0.5, 0.9), rnd(0.2, 0.4), '#ffffff', 2, 2, 0.5, false, 0.5);
    spawn(4, x, y, 0, 0, 0.6, 0.4, '#ffffff', 0, 0, 5);
    shake = max(shake, 8 * DPR);
  }
  function bikeXY(e) {
    var st = cur.sim && cur.sim.state;
    return [e && typeof e.x === 'number' ? e.x : (st ? st.x : 0), e && typeof e.y === 'number' ? e.y : (st ? st.y : 0)];
  }
  // short hit-stop: only while nobody else (quiz, pause) owns the time scale, and always handed back
  function hitStop(sec) {
    var s = cur.session, now = nowSec();
    if (!s || s.paused || s.over || now - slowmo.last < 0.6) return;
    if (s.timeScale === 1 || s.timeScale === SLOW) { s.timeScale = SLOW; slowmo.sess = s; slowmo.until = max(slowmo.until, now + sec); slowmo.last = now; }
  }
  function tickSlow() {
    var s = slowmo.sess;
    if (!s) return;
    if (s.timeScale !== SLOW) { slowmo.sess = null; return; }
    if (nowSec() >= slowmo.until || s !== cur.session || s.over || s.paused || mode !== 'play') { s.timeScale = 1; slowmo.sess = null; }
  }
  function bigHit(sh, fl, col, lines, stop) {
    shake = max(shake, sh * DPR);
    if (fl > flash) { flash = fl; flashCol = col; }
    if (lines) { if (sh >= 12 && clock - impF.t > 0.8) askImpact(sh, lines); impact = 1; impactCol = lines; punch = 1; }
    if (stop) hitStop(stop);
  }
  function wire() {
    if (wired || !RB.bus || !RB.bus.on) return;
    wired = true;
    function on(evt, fn) { RB.bus.on(evt, function (e) { if (mode !== 'play' || !L || !ctx) return; try { fn(e || {}); } catch (err) { /* fx must never break the game */ } }); }
    on('explode', function (e) {
      var p = bikeXY(e.obj && typeof e.x !== 'number' ? e.obj : e); fxExplode(p[0], p[1]);
      if (e.big || e.self) { shake = max(shake, (e.self ? 24 : 21) * DPR); if (0.6 > flash) { flash = 0.6; flashCol = '255,200,140'; } }
    });
    // v6 FURIA TOTALE
    on('furyReady', function () { var p = bikeXY(null); spawn(4, p[0], p[1] + 0.4, 0, 0, 0.45, 0.6, '#ff5a2a', 0, 0, 8, true); fxBurst(p[0], p[1] + 0.5, ['#ff3a1a', '#ffb347'], 8); });
    on('furyStart', function () {
      var p = bikeXY(null), i;
      bigHit(15, 0.5, '255,80,40', '#ff3a1a', 0.1); furyK = max(furyK, 0.6);
      for (i = 0; i < 18; i++) spawn(2, p[0] + rnd(-0.6, 0.6), p[1] + rnd(0, 1), rnd(-4, 4), rnd(1, 6), rnd(0.3, 0.7), rnd(0.15, 0.3), FLAME[(Math.random() * 4) | 0], -1, 2, 0.4, true);
    });
    on('furyEnd', function () { var p = bikeXY(null), i; for (i = 0; i < 8; i++) spawn(0, p[0] + rnd(-0.5, 0.5), p[1] + rnd(0, 0.8), rnd(-1, 1), rnd(0.5, 1.5), rnd(0.8, 1.3), rnd(0.12, 0.2), '#3a3430', -0.6, 1.2, 0.5, false, 0.5); });
    on('land', function (e) {
      var st = cur.sim && cur.sim.state, w = st && st.wheels, n = e.hard ? 12 : 5;
      if (w && w[0] && w[1]) { fxDust(w[0].x, w[0].y - (w[0].r || 0.35), n, e.hard ? 3.5 : 1.8); fxDust(w[1].x, w[1].y - (w[1].r || 0.35), n, e.hard ? 3.5 : 1.8); }
      else { var p = bikeXY(e); fxDust(p[0], p[1] - 0.5, n * 2, 2.5); }
      var air = +e.airTime || 0;
      if (e.hard) {
        shake = max(shake, (8 + min(8, air * 3)) * DPR);
        if (w && w[0] && w[1]) { fxSparks(w[0].x, w[0].y - (w[0].r || 0.35), 6 + min(8, air * 3) | 0); fxSparks(w[1].x, w[1].y - (w[1].r || 0.35), 5); }
      } else if (air > 1.4) shake = max(shake, (3 + min(4, (air - 1.4) * 3)) * DPR);
      if (!e.hard && typeof e.quality === 'number' && e.quality >= 0.9 && (+e.airTime || 0) > 0.7) { var q = bikeXY(e); spawn(4, q[0], q[1] - 0.3, 0, 0, 0.4, 0.4, '#ffffff', 0, 0, 9, true); }
    });
    on('crash', function (e) {
      var p = bikeXY(e), wy = L.level.waterY;
      if (e.reason === 'water') fxSplash(p[0], typeof wy === 'number' ? wy : p[1]);
      else if (e.reason !== 'storm') {
        fxSparks(p[0], p[1], 16); fxDust(p[0], p[1] - 0.4, 10, 3);
        for (var i = 0; i < 7; i++) spawn(1, p[0], p[1], rnd(-5, 5), rnd(3, 9), rnd(1, 2), rnd(0.07, 0.16), ['#7f8b5c', '#2b2c30', '#c9ccd2', '#d43a2a'][(Math.random() * 4) | 0], 15, 0.3);
        shake = max(shake, 13 * DPR);
        if (e.reason === 'hp') { fxExplode(p[0], p[1]); fxExplode(p[0] + rnd(-0.8, 0.8), p[1] + 0.7); shake = max(shake, 22 * DPR); }   // the bike blows up
      } else shake = max(shake, 10 * DPR);
    });
    on('pickup', function (e) {
      var o = e.obj, i; if (!o) return;
      if (o.type === 'jackfruit') { fxBurst(o.x, o.y, ['#bcd65a', '#6f8a2a', '#f1e3c0', '#4d7a3a'], 14); spawn(4, o.x, o.y, 0, 0, 0.5, 0.4, '#c8f25a', 0, 0, 8, true); }
      else if (o.type === 'stew') {
        fxBurst(o.x, o.y, ['#ffb36b', '#a8552b', '#7dff9a'], 12);
        for (i = 0; i < 10; i++) spawn(5, o.x + rnd(-0.6, 0.6), o.y + rnd(-0.3, 0.5), rnd(-0.3, 0.3), rnd(1.2, 2.6), rnd(0.6, 1.1), rnd(0.05, 0.09), '#7dff9a', -0.5, 0.8, 0, true, 0.9);
        spawn(4, o.x, o.y, 0, 0, 0.6, 0.4, '#7dff9a', 0, 0, 9, true);
      }
      else if (o.type === 'scrap') fxBurst(o.x, o.y, ['#f2c230', '#c2c7cf', '#b77a3a'], 6 + (o.value | 0));
      else if (o.type === 'fuel') fxBurst(o.x, o.y, cur.stats && cur.stats.energyType === 'petrol' ? ['#ff8a2a', '#c22a1f', '#ffd98a'] : [CYAN, '#2a9bff', '#eaffff'], 10);
      else fxBurst(o.x, o.y, ['#ffffff', CYAN], 8);
    });
    on('crate', function (e) { var o = e.obj, p = o ? [o.x, o.y] : bikeXY(e); fxBurst(p[0], p[1], [CYAN, '#26394b', '#eaffff', '#1c2733'], 14); spawn(4, p[0], p[1], 0, 0, 0.5, 0.4, CYAN, 0, 0, 9, true); });
    on('boostStart', function () {
      var st = cur.sim && cur.sim.state; if (!st) return;
      var a = st.angle || 0, i;
      for (i = 0; i < 12; i++) spawn(2, st.x - cos(a) * 0.7, st.y - sin(a) * 0.7 + 0.2, -cos(a) * rnd(3, 8) + rnd(-1, 1), -sin(a) * rnd(3, 8) + rnd(-1, 1.5), rnd(0.25, 0.5), rnd(0.15, 0.3), FLAME[(Math.random() * 4) | 0], -1, 2, 0.3, true);
      spawn(4, st.x - cos(a) * 0.6, st.y + 0.2, 0, 0, 0.35, 0.3, '#ffb347', 0, 0, 8, true);
    });
    on('boostpad', function (e) {
      var p = e.obj ? [e.obj.x, e.obj.y] : bikeXY(e), i;
      for (i = 0; i < 10; i++) spawn(3, p[0] + rnd(-0.8, 0.8), p[1] + rnd(0, 0.5), rnd(-9, -3), rnd(0, 2), rnd(0.25, 0.5), 0.04, i % 2 ? CYAN : '#ffb347', 0, 1, 0, true);
      spawn(4, p[0], p[1] + 0.3, 0, 0, 0.4, 0.4, ORANGE, 0, 0, 9, true);
    });
    on('finish', function (e) { var p = bikeXY(e); fxConfetti(p[0] + 1, p[1] + 3, CONF, 70, 4.5); shake = max(shake, 5 * DPR); });
    on('damage', function (e) {
      var p = bikeXY(e), am = +e.amount || 0, i, n;
      fxSparks(p[0], p[1] - 0.2, clamp(round(3 + am * 0.35), 3, 14), '#ffb347');
      if (am >= 8) {
        hurt = min(HURT_CAP, hurt + am / 110); shake = max(shake, min(10, 2 + am * 0.25) * DPR);
        if (e.zone === 'frame' || e.zone === 'motor' || e.zone === 'wheels') {
          n = clamp(round(am / 8), 1, 5);
          for (i = 0; i < n; i++) spawn(1, p[0], p[1], rnd(-4, 4), rnd(2, 7), rnd(0.9, 1.7), rnd(0.06, 0.13), e.zone === 'wheels' ? '#19181a' : e.zone === 'motor' ? '#3a3d44' : ['#8a5a2b', '#55585e', '#c9ccd2'][(Math.random() * 3) | 0], 15, 0.3);
        }
        if (e.zone === 'motor') spawn(0, p[0], p[1], rnd(-0.5, 0.5), rnd(1, 2), 1.1, 0.25, '#141110', -0.8, 1.2, 0.6, false, 0.55);
      }
    });
    // enemy hits: a short red edge pulse; only real blows (not fire ticks) shake the screen, and only the
    // heaviest add a brief, faint full-screen flash. The strong red is reserved for a nearly wrecked bike.
    on('playerHit', function (e) {
      var d = +e.dmg || 10, burn = e.source === 'fuoco';
      hurt = min(HURT_CAP, hurt + d / (burn ? 160 : 70));
      if (!burn) bigHit(min(10, 3 + d * 0.25), d >= 14 ? 0.1 : 0, '255,90,60', null, 0);
      if (!burn && d > 15) shake = max(shake, min(18, 6 + d * 0.3) * DPR);
    });
    on('enemyHit', function (e) {
      var en = e.enemy, p = en && isFinite(en.x + en.y) ? [en.x, en.y + 0.5] : bikeXY(null);
      fxSparks(p[0], p[1], clamp(round(4 + (+e.dmg || 0) * 0.2), 4, 12), '#ffd98a');
      if (en && en.boss) { spawn(4, p[0], p[1], 0, 0, 0.35, 0.5, '#ffb347', 0, 0, 10, true); bigHit(6, 0.16, '255,200,140', null, (+e.dmg || 0) >= 20 ? 0.08 : 0); }
    });
    on('enemyKilled', function (e) {
      var en = e.enemy, p = en && isFinite(en.x + en.y) ? [en.x, en.y + 0.5] : bikeXY(null), sh = shake, fl = flash;
      fxExplode(p[0], p[1]); shake = max(sh, 9 * DPR); flash = max(fl, 0.25);
      fxBurst(p[0], p[1] + 0.3, ['#f2c230', '#c2c7cf', '#b77a3a'], 8);
      if (e.airborne) bigHit(9, 0.3, '190,245,255', CYAN, 0.12);
    });
    on('bossStart', function () { bigHit(13, 0.4, '255,120,60', '#ff8a2a', 0); if (L.stormy) bolt.next = clock; });
    on('bossPhase', function (e) {
      var b = e.boss, p = b && isFinite(b.x + b.y) ? [b.x, b.y + 1] : bikeXY(null);
      fxExplode(p[0], p[1]); bigHit(15, 0.5, '255,200,140', '#ffb347', 0.22);
    });
    on('bossDefeated', function (e) {
      var b = e.boss, p = b && isFinite(b.x + b.y) ? [b.x, b.y + 1] : bikeXY(null), i;
      for (i = 0; i < 3; i++) fxExplode(p[0] + rnd(-2, 2), p[1] + rnd(-0.5, 2));
      fxConfetti(p[0], p[1] + 3, CONF, 60, 4); bigHit(20, 0.7, '255,240,200', '#fff1c0', 0.45);
    });
    on('trick', function (e) {
      var p = bikeXY(null), pts = +e.points || 0;
      if (pts >= 500) {
        spawn(4, p[0], p[1], 0, 0, 0.55, 0.6, '#eaffff', 0, 0, 14, true); spawn(4, p[0], p[1], 0, 0, 0.75, 0.3, '#ffd34d', 0, 0, 9, true);
        fxConfetti(p[0], p[1] + 0.6, [CYAN, '#ffd34d', '#eaffff', '#ff8a2a'], 26, 1.4);
        bigHit(8, 0.32, '190,245,255', pts >= 1500 ? '#ffd34d' : CYAN, 0.14);
      } else if (pts >= 100) spawn(4, p[0], p[1], 0, 0, 0.4, 0.4, CYAN, 0, 0, 7, true);
    });
    on('comboEnd', function (e) { if ((+e.scrap || 0) > 0) { var p = bikeXY(null); fxBurst(p[0], p[1] + 0.8, ['#f2c230', '#ffd34d', '#c2c7cf'], min(16, 6 + (e.scrap | 0))); } });
    on('comboLost', function () { var p = bikeXY(null), i; for (i = 0; i < 6; i++) spawn(0, p[0] + rnd(-0.4, 0.4), p[1] + 0.8, rnd(-1, 1), rnd(0.2, 1), 0.8, 0.14, '#6b6b6b', 0.5, 1.5, 0.3, false, 0.5); });
    on('takeoff', function () { var st = cur.sim && cur.sim.state, w = st && st.wheels; if (w && w[0]) fxDust(w[0].x, w[0].y - (w[0].r || 0.35), 5, 2.2); });
    on('nearMiss', function () { var p = bikeXY(null); spawn(4, p[0], p[1], 0, 0, 0.3, 0.5, '#ffffff', 0, 0, 12, true); });
    on('shot', function (e) {
      var ca = bikeW.ca, sa = bikeW.sa, lx = bikeW.hw + 0.05, ly = 0.85, x = bikeW.ox + lx * ca - ly * sa, y = bikeW.oy + lx * sa + ly * ca, i, wp = e.weapon, st = cur.sim && cur.sim.state,
        vx = (st && st.vx) || 0, vy = (st && st.vy) || 0;
      fireT = clock;
      if (wp === 'flamer') { for (i = 0; i < 6; i++) spawn(2, x, y, vx + ca * rnd(6, 12) - sa * rnd(-1.5, 1.5), vy + sa * rnd(6, 12) + ca * rnd(-1.5, 1.5), rnd(0.25, 0.45), rnd(0.14, 0.26), FLAME[(Math.random() * 4) | 0], -1, 1.5, 0.5, true); }
      else if (wp === 'tesla') { for (i = 0; i < 6; i++) spawn(3, x, y, vx + rnd(-9, 12), vy + rnd(-8, 9), rnd(0.1, 0.22), 0.03, i % 2 ? CYAN : '#eaffff', 0, 1, 0, true); spawn(4, x, y, 0, 0, 0.2, 0.2, CYAN, 0, 0, 8, true); }
      else if (wp !== 'ram') { fxSparks(x, y, wp === 'scrap' ? 8 : 4, '#ffe9a8'); spawn(0, x, y, vx * 0.6 + ca, vy * 0.6 + 0.6, 0.6, 0.14, '#cfc8ba', -0.4, 1.5, 0.5, false, 0.45); shake = max(shake, (wp === 'pastizzi' ? 4 : 2.5) * DPR); }
    });
    on('stew', function () {
      var p = bikeXY(null), i;
      for (i = 0; i < 14; i++) spawn(5, p[0] + rnd(-0.7, 0.7), p[1] + rnd(-0.4, 0.6), rnd(-0.3, 0.3), rnd(1.2, 3), rnd(0.6, 1.2), rnd(0.05, 0.1), i % 3 ? '#7dff9a' : '#ffb36b', -0.5, 0.8, 0, true, 0.9);
      spawn(4, p[0], p[1], 0, 0, 0.6, 0.5, '#7dff9a', 0, 0, 10, true);
      if (0.2 > flash) { flash = 0.2; flashCol = '150,255,170'; }
    });
    on('flip', function (e) { var p = bikeXY(e); spawn(4, p[0], p[1], 0, 0, 0.5, 0.6, CYAN, 0, 0, 7, true); fxBurst(p[0], p[1], [CYAN, '#eaffff'], 6); });
    on('quizResult', function (e) { var p = bikeXY(null); if (e.correct) { fxConfetti(p[0], p[1] + 1.5, [CYAN, '#7dff9a', '#eaffff', '#e8b62c'], 22, 1.2); spawn(4, p[0], p[1] + 0.5, 0, 0, 0.5, 0.5, '#7dff9a', 0, 0, 9, true); } else fxSparks(p[0], p[1], 8, '#ff5340'); });
    on('respawn', function () { view.init = false; var p = bikeXY(null); fxDust(p[0], p[1] - 0.5, 8, 2); });
  }

  // ------------------------------------------------------------------ camera
  // Portrait shows well under a second of road at the speeds of the harder levels: say so once.
  var rotateHinted = false;
  function rotateHint() {
    if (rotateHinted || !L || !(H > W * 1.05) || !((+L.def.difficulty || 0) >= 6)) return;
    if (!RB.ui || typeof RB.ui.toast !== 'function') return;
    rotateHinted = true;
    try {
      RB.ui.toast('Gira il telefono: in orizzontale vedi pi\u00f9 strada', 'Dreh das Handy: im Querformat siehst du mehr Strecke', { kind: 'info', duration: 5 });
    } catch (e) { /* the hint is optional */ }
  }
  // camera moment: RB.render.cine({x, y, zoom, bars, sec}). zoom = scale of the picture (< 1 wide shot, > 1 close-up).
  // The normal camera keeps running underneath; this blends a slowly drifting shot over it (k 0..1) and back again.
  var cineS = { on: false, t: 0, dur: 1, x: 0, y: 0, z: 1, bars: true, k: 0, b: 0, z0: 1 };
  // 0 in the open … 1 from 2.5 m inside a gate, fort or cave (soft version of inTunnel)
  function shelter(x) {
    var c = L ? L.ceils : [], i, k = 0;
    for (i = 0; i < c.length; i++) if (x > c[i].x0 && x < c[i].x1) k = max(k, min(1, min(x - c[i].x0, c[i].x1 - x) / 2.5));
    return k;
  }
  function smooth(a) { a = clamp(a, 0, 1); return a * a * a * (a * (a * 6 - 15) + 10); }
  function cineCam(dt, base) {
    var c = cineS, e, u, ppm0 = view.ppm, z;
    if (!c.on) { c.k = 0; c.b = 0; return; }
    c.t += dt; u = c.t / c.dur;
    if (u >= 1) { c.on = false; c.k = 0; c.b = 0; return; }
    // in over the first 38 %, out over the last 34 %; an opening shot starts on the target (crane down)
    e = min(c.crane ? 1 : smooth(u / 0.38), smooth((1 - u) / 0.34)); if (c.crane) e = smooth((1 - u) / 0.8);
    c.k = e; c.b = c.bars ? min(smooth(c.t / 0.35), smooth((c.dur - c.t) / 0.35)) : 0;
    // zoom blends geometrically, so the speed of the move feels even; the held shot creeps in by 5 %
    // a boss that changes its shape: the finished giant fits between the bar at the top and the buttons, feet on the ground
    var en = cur.session && cur.session.enemies, bo = en && en.boss, mo = bo && bo.st === 'morph' && bo.def && bo.def.morph, vh;
    if (mo && !c.fit) { vh = ((mo.y1 || 6) + 0.8) / (portrait ? 0.42 : 0.6); vh = max(vh, base / c.z * H / W, portrait ? 9.5 * H / W : 0); c.fit = true; c.z = base / (vh * W / H); c.y = (bo.y || 0) + (portrait ? 0.14 : 0.27) * vh; }
    z = W / base * c.z * (1 + 0.05 * u);
    view.sx0 = view.x; view.sy0 = view.y; view.sax = view.ax; view.say = view.ay;
    view.ppm = ppm0 * Math.pow(z / ppm0, e);
    view.x = lerp(view.x, c.x, e); view.y = lerp(view.y, c.y, e); view.ax = lerp(view.ax, 0.5, e); view.ay = lerp(view.ay, 0.52, e);
    c.moved = true;
  }
  function cineBars() {
    var c = cineS, h, max0;
    if (c.moved) { view.x = view.sx0; view.y = view.sy0; view.ax = view.sax; view.ay = view.say; c.moved = false; }     // the follow camera carries on from its own place
    if (c.veil > 0.01) {                          // the sandstorm closes the view around the rider
      var vx = sx(c.veilX) + W * 0.08, vr = lerp(0.62, 0.2, c.veil) * max(W, H * 0.9), vg = ctx.createRadialGradient(vx, H * 0.55, vr * 0.55, vx, H * 0.55, vr * 2.1);
      vg.addColorStop(0, 'rgba(150,62,22,' + (0.18 * c.veil).toFixed(3) + ')'); vg.addColorStop(0.55, 'rgba(142,56,22,' + (0.72 * c.veil).toFixed(3) + ')'); vg.addColorStop(1, 'rgba(104,38,18,' + (0.95 * c.veil).toFixed(3) + ')');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }
    c.veil = 0;
    if (c.fade > 0.004) { ctx.globalAlpha = min(1, c.fade); ctx.fillStyle = c.fadeC || '#060403'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } c.fade = 0;
    if (!(c.b > 0.001)) return;
    max0 = max(H * 0.07, (H - W / 2.39) / 2); max0 = min(max0, H * (portrait ? 0.14 : 0.13)); h = ceil(max0 * c.b);
    ctx.fillStyle = '#060403'; ctx.fillRect(0, 0, W, h); ctx.fillRect(0, H - h, W, h);
  }
  function cine(o) {
    o = o || {};
    if (o.stop) { cineS.t = max(cineS.t, cineS.dur * 0.7); return; }
    var c = cineS, fresh = frameNo - L_at < 3 || !view.init;
    c.x = isFinite(+o.x) ? +o.x : view.x; c.y = isFinite(+o.y) ? +o.y : view.y; c.z = clamp(+o.zoom || 1, 0.35, 3); c.bars = o.bars !== false;
    c.dur = clamp(+o.sec || 2, 0.4, 12); c.t = 0; c.on = true; c.fit = false; c.crane = o.crane != null ? !!o.crane : fresh;
  }

  // Boss fights: face and weak point (def.show = [[x, y], ...] in metres from the boss, x to the right) stay in the part of the picture that no display
  // and no button covers. First the picture moves down (the road stays above the boss bar), then it zooms out, as little as possible; last the bike
  // slides a little to the left. The road ahead gets longer, never shorter.
  // def.long: only from the wind-up to shortly after the blow and in the stun, normal in between.
  var BF = { hold: 0, v: 0, ta: 0, tay: 0 };
  function bossFrame(b, st, dt, tx, ty, ta, tay, tv) {
    var d = b.def, mo = d.morph, form = mo && b.form === mo.form, pts = form && mo.show || d.show, z = null, off = b.offset || d.offset || 11, i, q, X, Y, r;
    var acts = b.st === 'atk' || b.st === 'stun' || (b.st === 'idle' && b.tm < 0.35), cap = portrait ? (d.long ? 24 : 21) : 33;                    // 33 m across: the bike is still 45 px high at 844x390
    BF.hold = acts ? 0.7 : max(0, BF.hold - dt); BF.v = tv; BF.ta = ta; BF.tay = tay;
    if (d.long && BF.hold <= 0) return BF;
    try { z = RB.ui && RB.ui.freeZone ? RB.ui.freeZone() : null; } catch (e) { z = null; }
    var zl = z ? clamp(z.l, 0, 0.3) : 0.24, zr = z ? clamp(z.r, 0.75, 1) : 0.86, zt = z ? clamp(z.t, 0.1, portrait ? 0.3 : 0.27) : 0.22, dx = b.x - st.x, side = dx < -1 && d.behind;
    if (d.wide && !portrait) tv = max(tv, d.wide);
    if (d.behind) tv = max(tv, portrait ? 19 : 27);                                                       // the knight also winds up behind the bike
    tx -= clamp((st.vx || 0) / 5.5, 0, 5);                                                              // the picture trails a riding bike by that much
    dx = side ? max(dx, -9) : clamp(dx, off - 1, off + 5);                                              // steady while he lunges at the bike, but follows him when he slides away
    var by = (d.fly ? (b.gy || 0) + (d.alt || 0) + 0.5 : b.y || 0) - st.y; by = st.y + clamp(by, -1.5, (d.fly ? d.alt || 0 : 0) + 2.5);
    var low = z ? clamp(z.b, 0.5, 0.95) : (portrait ? 0.66 : 0.86), hard = low - 0.02, c = ty - st.y + 0.95; low = portrait ? min(0.64, low - 0.03) : min(0.8, low - 0.05);   // the lowest place for the road
    for (i = 0; i < pts.length; i++) {
      Y = by + pts[i][1] + 0.5 - ty; q = zt + 0.012;
      if (q + Y / (tv * H / W) > low - c / (tv * H / W)) tv = max(tv, min(cap, (Y + c) / (low - q) * W / H));
      tay = max(tay, min(q + Y / (tv * H / W), low - c / (tv * H / W)));
    }
    tay = min(tay, low - c / (tv * H / W));
    // as far out as it goes and still under a display: the road may go down to the boss bar
    for (i = 0; i < pts.length; i++) tay = max(tay, min(zt + 0.012 + (by + pts[i][1] + 0.5 - ty) / (tv * H / W), hard - c / (tv * H / W)));
    q = 1 - 200 * DPR / H;                                                                                // the upper edge of the rage button
    if (d.lift && !portrait) tay = clamp(q + (by + pts[0][1] - 0.45 - ty) / (tv * H / W), 0.5, tay);      // the skull of the train looks out above it
    var top = q, lo;
    if (side) { ta = max(ta, min(portrait ? 0.58 : 0.46, 0.02 + (tx - st.x - dx + 0.5) / tv)); }
    else for (i = 0; i < pts.length; i++) {
      q = pts[i]; X = st.x + dx + q[0] + 0.5 - tx; Y = by + q[1] - 0.4 - ty;
      r = portrait || tay - Y / (tv * H / W) < top + 0.001 ? 0.985 : zr - 0.005;                                 // beside the buttons, or above them right up to the edge
      if (X > (r - ta) * tv) {
        lo = min(ta, max(ta - 0.05, (portrait ? 0.03 : zl) + (1 + tx - st.x) / tv));                      // the bike never slides under the dodge button
        tv = max(tv, min(cap, X / (r - lo)));
        ta = min(ta, max(r - X / tv, (portrait ? 0.03 : zl) + (1 + tx - st.x) / tv));
        if (d.lift && !portrait) tay = clamp(top + (by + pts[0][1] - 0.45 - ty) / (tv * H / W), 0.5, tay);
      }
    }
    BF.v = tv; BF.ta = ta; BF.tay = tay; return BF;
  }
  // Ordinary rides: whoever shoots from behind (harpoon truck, raft) or flies high up comes into the picture. Only the camera moves, never the enemy,
  // and there is never less road ahead than without them.
  function foeFrame(l, st, tx, ty, ta, tay, tv) {
    var i, e, d, dx, up = 0, back = 0, front = 0, side = portrait ? 0.56 : 0.5, cap = portrait ? 22 : 26, c = ty - st.y + 0.95, low = portrait ? 0.64 : 0.78, zt = portrait ? 0.24 : 0.2, road = tv * (1 - ta), vh, x;
    BF.v = tv; BF.ta = ta; BF.tay = tay;
    for (i = 0; i < l.length; i++) {
      e = l[i]; d = e && e.def; if (!d || e.dead || e.boss || e.st === 'retreat') continue;
      dx = e.x - st.x; if (!(dx > -13 && dx < 15)) continue;
      if (d.fly) up = max(up, min(10, e.y + (d.y1 || 0.5) + 0.2 - ty));
      if (d.fly && dx > 1) front = max(front, min(dx, 10) + (d.hw || 1) + 0.2);
      if (dx < -1 && (d.fly || d.from === 'behind')) back = max(back, (d.hw || 1) + 0.3 - dx);
    }
    if (up > 0) {
      vh = tv * H / W;
      if (zt + up / vh > low - c / vh) tv = max(tv, min(cap, (up + c) / (low - zt) * W / H));
      vh = tv * H / W; tay = max(tay, min(zt + up / vh, low - c / vh));
    }
    x = tx - st.x - clamp((st.vx || 0) / 5.5, 0, 5);
    if (front > 0) tv = max(tv, min(cap, (front - x) / (0.985 - ta)));
    if (back + x > ta * tv && back > 0) { tv = max(tv, min(cap, (back + x) / side)); ta = max(ta, min(side, (back + x) / tv, 1 - road / tv)); }
    BF.v = tv; BF.ta = ta; BF.tay = tay; return BF;
  }
  // the wide picture of a set piece (setpiece.js), blended over the riding camera, which carries on underneath
  function setpieceCam(st, dt) {
    var q = RB.setpiece && RB.setpiece.cam ? RB.setpiece.cam(st, dt, W / H, portrait) : null, c = cineS, e;
    if (!q) return;
    c.b = max(c.b, q.bars); c.fade = q.fade; c.fadeC = q.color; c.veil = q.veil || 0; c.veilX = st.x; e = q.e;
    if (e > 0.001) {
      if (!c.moved) { view.sx0 = view.x; view.sy0 = view.y; view.sax = view.ax; view.say = view.ay; c.moved = true; }
      view.ppm = view.ppm * Math.pow(W / q.vis / view.ppm, e); c.k = max(c.k, e);
      view.x = lerp(view.x, q.x, e); if (q.y != null) { view.y = lerp(view.y, q.y, e); view.ay = lerp(view.ay, q.ay, e); } view.ax = lerp(view.ax, q.ax, e); view.ay -= (q.lift || 0) * e;
    }
  }
  function updateCamera(st, dt) {
    var lev = L.level, base = portrait ? 10 : 15, sp = clamp(abs(st.speed || 0) / 28, 0, 1), tv, tx, ty, ta, k;
    // the faster the bike, the more road ahead: zoom out, look further ahead and slide the bike towards the left edge
    ta = (portrait ? 0.4 : 0.36) - 0.08 * sp; var tay = portrait ? 0.5 : 0.6;
    tv = base * (1 + sp * (portrait ? 0.9 : 0.6));
    var en = cur.session && cur.session.enemies, boss = en && en.boss;
    if (boss && !boss.dead) {                      // show more of the arena during a boss fight, and tall bosses up to the head
      tv *= 1.18;
      if (!portrait) { var bm = boss.st === 'morph' && boss.def && boss.def.morph, bh = clamp((bm && bm.y1 || boss.y1 || 4) + 1.2, 5, 11.5); tay = clamp(0.6 + (bh - 5) * 0.03, 0.6, 0.76); tv = max(tv, min(33, bh / tay * W / H)); }
    }
    tx = st.x + clamp((st.vx || 0) * 0.32, -2.5, 7.5);
    ty = st.y + clamp((st.vy || 0) * 0.1, -1.6, 1.6) + (portrait ? 0.8 : 0.5);
    if (boss && !boss.dead && boss.def && boss.def.show) { k = bossFrame(boss, st, dt, tx, ty, ta, tay, tv); tv = k.v; ta = k.ta; tay = k.tay; }
    else if (en && en.list && en.list.length && !(boss && !boss.dead)) { k = foeFrame(en.list, st, tx, ty, ta, tay, tv); tv = k.v; ta = k.ta; tay = k.tay; }
    if (!view.init || abs(tx - view.x) > 14 || abs(ty - view.y) > 12 || !isFinite(view.x + view.y)) { view.x = tx; view.y = ty; view.vis = tv; view.ax = ta; view.ayF = tay; view.init = true; }
    else if (dt > 0) {
      var qk = st.leap && RB.setpiece && RB.setpiece.running ? 3 : 1;      // behind the wide picture of the leap the riding camera keeps up with the bike
      if (qk > 1) { tx -= clamp((st.vx || 0) * 0.12, 0, 3); ty -= clamp((st.vy || 0) * 0.05, -1, 1); }
      k = 1 - Math.exp(-dt * 5.5 * qk); view.x += (tx - view.x) * k;
      k = 1 - Math.exp(-dt * 4.5 * qk); view.y += (ty - view.y) * k;
      k = 1 - Math.exp(-dt * 3); view.vis += (tv - view.vis) * (en && tv < view.vis ? k * 0.4 : k);      // with enemies around it zooms back in slowly
      view.ayF += (tay - view.ayF) * k;
      view.ax += (ta - view.ax) * k;            // eased like the zoom, so a crash does not make the picture jump
    }
    if (!isFinite(view.ax) || !isFinite(view.vis) || view.vis <= 0) { view.ax = ta; view.vis = tv; }
    if (!isFinite(view.ayF)) view.ayF = tay;
    view.ay = view.ayF;
    view.ppm = W / view.vis * (1 + 0.06 * punch);
    if (dt > 0) punch = punch > 0.01 ? punch * Math.exp(-dt * 6) : 0;
    cineCam(dt, base);
    setpieceCam(st, dt);
    if (typeof lev.killY === 'number' && cineS.k < 0.01) {
      var lim = lev.killY - 1.5 + H * (1 - view.ay) / view.ppm, cap = st.y + ((boss && !boss.dead && portrait ? 0.62 : 0.72) - view.ay) * H / view.ppm;      // upright the boss bar lies higher
      if (view.y < lim) view.y = max(view.y, min(lim, cap));
    }
    if (!(shake < SHAKE_MAX * DPR)) shake = isFinite(shake) ? SHAKE_MAX * DPR : 0;
    if (shake > 0.4 && dt > 0) { view.ox = (Math.random() - 0.5) * 2 * shake; view.oy = (Math.random() - 0.5) * 2 * shake; shake *= Math.exp(-dt * 9); }
    else { view.ox = 0; view.oy = 0; if (dt > 0) shake = 0; }
  }

  // ---- v13 world-3 deco (metres, y up, origin = foot)
  function skyLime() { return mix(L ? L.P.ground : '#c9a46a', '#f6e7c1', 0.55); }
  DECO.gardjola = { w: 2.6, h: 4.2, ax: 1.3, ay: 0.05, paint: function () {
    var c = skyLime(), d = shade(c, -0.16);
    B(-1.2, 0, 2.4, 0.55, d); Bf(-1.2, 0.5, 2.4, 0.08, shade(c, 0.12));
    Pg([-0.75, 0.58, 0.75, 0.58, 0.58, 0.95, -0.58, 0.95], shade(c, -0.22));
    for (var i = 0; i < 3; i++) Bf(-0.5 + i * 0.4, 0.62, 0.2, 0.12, shade(c, -0.32));
    B(-0.62, 0.95, 1.24, 1.9, c); Bf(0.36, 0.95, 0.26, 1.9, shade(c, -0.12));
    El(0, 2.85, 0.7, 0.45, 0, shade(c, 0.06)); Bf(-0.72, 2.8, 1.44, 0.1, shade(c, -0.08));
    Bf(-0.05, 3.25, 0.1, 0.45, d); Ci(0, 3.75, 0.1, d);
    Bf(-0.09, 1.45, 0.18, 0.75, '#2a1f18');
    El(-0.33, 2.42, 0.15, 0.09, 0, '#f2e8d2'); Ci(-0.33, 2.42, 0.055, '#2a1f18'); Ln([-0.5, 2.52, -0.16, 2.54], 0.03, '#5a4a38');
    Ar(0.34, 2.42, 0.11, -1.3, 1.3, 0.045, '#5a4a38'); Ar(0.34, 2.42, 0.05, -1.2, 1.2, 0.03, '#5a4a38');
  } };
  DECO.chain_post = { w: 2.2, h: 3.0, ax: 0.45, ay: 1.9, paint: function () {
    var i, u, x, y;
    for (i = 0; i <= 12; i++) {
      u = i / 12; x = 0.05 + u * 1.3; y = 0.8 - u * 2.55 + 0.5 * u * (1 - u);
      El(x, y, i % 2 ? 0.05 : 0.09, i % 2 ? 0.09 : 0.05, -0.9, i % 2 ? '#3a3d42' : '#55585e');
    }
    B(-0.2, 0, 0.4, 1.0, '#3a3d42'); Bf(0.12, 0, 0.08, 1.0, '#2b2d31'); B(-0.26, 0.98, 0.52, 0.16, '#55585e');
    Ri(0.05, 0.8, 0.1, 0.045, '#8a8f96'); Bf(-0.2, 0.3, 0.4, 0.06, '#8a4a22');
  } };
  DECO.balloon = { w: 1.4, h: 1.0, ax: 0.7, ay: 0.05, paint: function () {
    B(-0.55, 0, 1.1, 0.35, '#5c4630'); Ci(0, 0.55, 0.24, '#3a3d42'); Ri(0, 0.55, 0.14, 0.04, '#8a8f96'); Ln([-0.4, 0.35, 0, 0.55, 0.4, 0.35], 0.06, '#2b2d31');
  } };
  DECO.balloon_env = { w: 3.6, h: 4.4, ax: 1.8, ay: 0, paint: function () {
    var c = L && L.theme === 'tempesta' ? '#7a3a2a' : '#b5452c';
    B(-0.38, 0, 0.76, 0.5, '#7a5a34'); Bf(-0.38, 0.42, 0.76, 0.08, '#5c4630');
    Ln([-0.38, 0.5, -1.0, 1.9], 0.03, '#3a2a1a'); Ln([0.38, 0.5, 1.0, 1.9], 0.03, '#3a2a1a'); Ln([0, 0.5, 0, 1.6], 0.03, '#3a2a1a');
    El(0, 2.85, 1.6, 1.45, 0, c); El(0, 2.85, 0.65, 1.45, 0, '#e8d7b0'); El(0, 2.85, 0.22, 1.45, 0, c);
    Pg([-1.0, 1.95, 1.0, 1.95, 0.45, 1.45, -0.45, 1.45], shade(c, -0.2));
    El(-0.6, 3.5, 0.35, 0.22, -0.5, 'rgba(255,255,255,0.25)'); Bf(0.7, 2.5, 0.35, 0.3, '#5d7d3a');
  } };
  DECO.crane = { w: 5.6, h: 7.2, ax: 1.2, ay: 0.05, paint: function () {
    var c = '#c98a2a', d = '#8a5a1e', i;
    B(-1.0, 0, 2.0, 0.5, '#3a3d42');
    T(-0.35, 0.5, -0.25, 6.2, 0.12, c); T(0.35, 0.5, 0.25, 6.2, 0.12, c);
    for (i = 0; i < 6; i++) Ln([-0.33, 0.6 + i * 0.95, 0.31, 1.55 + i * 0.95], 0.06, d);
    B(-0.5, 5.9, 1.0, 0.6, '#3a3d42'); Bf(-0.4, 6.1, 0.3, 0.25, '#9fc4d8');
    T(0, 6.5, 4.2, 6.8, 0.16, c); T(0, 6.5, -1.0, 6.6, 0.14, c); B(-1.2, 6.2, 0.6, 0.55, '#55585e');
    Ln([0, 7.1, 4.0, 6.82], 0.03, '#2b2d31'); Ln([0, 7.1, -1.0, 6.68], 0.03, '#2b2d31'); T(0, 6.5, 0, 7.15, 0.08, d);
    Ln([3.8, 6.75, 3.8, 3.6], 0.03, '#2b2d31'); Ar(3.8, 3.45, 0.15, PI, TAU + 1, 0.06, '#55585e');
    B(3.45, 2.7, 0.7, 0.6, '#7a5a34');
  } };
  DECO.lightning_rod = { w: 1.4, h: 6.2, ax: 0.7, ay: 0.05, paint: function () {
    B(-0.4, 0, 0.8, 0.35, '#55585e'); T(0, 0.35, 0, 5.5, 0.12, '#3a3d42');
    for (var i = 0; i < 3; i++) El(0, 1.2 + i * 1.4, 0.2, 0.07, 0, '#e8e2d0');
    Pg([-0.08, 5.45, 0, 6.1, 0.08, 5.45], '#c9772e'); Ln([-0.25, 5.2, 0, 5.45, 0.25, 5.2], 0.04, '#c9772e');
    Ln([0.06, 0.35, 0.12, 5.3], 0.025, '#b87333');
  } };
  DECO.windsock = { w: 0.8, h: 3.9, ax: 0.4, ay: 0.05, paint: function () {
    B(-0.25, 0, 0.5, 0.2, '#55585e'); T(0, 0.2, 0, 3.6, 0.08, '#4a4a4c'); Ri(0.05, 3.5, 0.12, 0.03, '#2b2c30'); Ci(0, 3.68, 0.06, '#d8402c');
  } };
  DECO.deck_gun = { w: 3.8, h: 2.4, ax: 1.3, ay: 0.05, paint: function () {
    var c = '#6a3a22', d = '#4a2a18';
    B(-1.2, 0, 2.4, 0.3, d); for (var i = 0; i < 5; i++) Ci(-1.0 + i * 0.5, 0.15, 0.04, '#d8c9a8');
    Pg([-0.9, 0.3, 0.9, 0.3, 0.7, 1.25, -0.6, 1.3], c); El(0, 1.25, 0.65, 0.4, 0, shade(c, 0.08));
    T(0.3, 1.3, 2.3, 1.75, 0.2, d); T(0.25, 1.1, 2.2, 1.5, 0.18, shade(d, -0.15)); Bf(2.15, 1.55, 0.22, 0.35, '#2b2d31');
    Bf(-0.5, 0.7, 0.9, 0.08, '#e8b62c'); Bf(-0.3, 0.9, 0.3, 0.15, '#2b2d31');
  } };
  DECO.vent = { w: 1.3, h: 1.7, ax: 0.65, ay: 0.05, paint: function () {
    B(-0.28, 0, 0.56, 1.1, '#6a3a22'); Bf(0.14, 0, 0.14, 1.1, '#4a2a18'); B(-0.45, 1.05, 0.9, 0.3, '#7a4a2a');
    for (var i = 0; i < 3; i++) Bf(-0.38, 1.1 + i * 0.07, 0.76, 0.025, '#2b1a12');
    Bf(-0.28, 0.4, 0.56, 0.05, '#e8b62c');
  } };
  DECO.rust_pipe = { w: 4.4, h: 2.0, ax: 2.2, ay: 0.05, paint: function () {
    var c = '#7a3d20';
    B(-1.7, 0, 0.25, 0.95, '#3a3d42'); B(1.45, 0, 0.25, 0.95, '#3a3d42');
    B(-2.1, 0.9, 4.2, 0.65, c); Bf(-2.1, 1.4, 4.2, 0.1, shade(c, 0.2)); Bf(-2.1, 0.9, 4.2, 0.12, shade(c, -0.25));
    for (var i = 0; i < 3; i++) { B(-1.4 + i * 1.4, 0.85, 0.2, 0.75, shade(c, -0.15)); Ci(-1.3 + i * 1.4, 1.22, 0.04, '#d8c9a8'); }
    El(0.6, 1.2, 0.3, 0.15, 0.2, '#a8562a'); El(-0.9, 1.1, 0.22, 0.1, -0.2, '#a8562a');
    B(1.9, 1.45, 0.2, 0.45, c);
  } };
  DECO.propeller = { w: 1.4, h: 5.4, ax: 0.7, ay: 0.05, paint: function () {
    Pg([-0.45, 0, 0.45, 0, 0.15, 4.6, -0.15, 4.6], '#4a3428'); Ln([-0.35, 0.3, 0.12, 4.4], 0.05, '#6b4a2f');
    El(0, 4.85, 0.55, 0.4, 0, '#3a2a20'); Bf(-0.45, 4.8, 0.9, 0.08, '#8a4a22');
  } };
  DECO.hangar_lamp = { w: 1.6, h: 4.3, ax: 0.3, ay: 0.05, paint: function () {
    B(-0.2, 0, 0.4, 0.2, '#2b2d31'); T(0, 0.2, 0, 3.85, 0.1, '#2b2d31'); T(0, 3.85, 0.75, 3.85, 0.07, '#2b2d31');
    Pg([0.4, 3.85, 1.1, 3.85, 1.25, 3.45, 0.25, 3.45], '#3d5a3a'); Bf(0.3, 3.45, 0.9, 0.04, '#1b1b1d'); El(0.75, 3.4, 0.16, 0.08, 0, '#ffe9a8');
  } };
  UNDER_GLOW.hangar_lamp = [0.75, 3.2, 4.4, 0.5, 0];
  OBJ.fan = function () {
    return spr.fan || artSprite('fan', 'road/fan', 40, 0.2) || sprite('fan', 3.4, 2.0, 1.7, 0.85, function () {
      Pg([-1.4, 0, 1.4, 0, 0.6, -0.65, -0.6, -0.65], '#4a3428'); Bf(-0.2, -0.8, 0.4, 0.2, '#2b2d31');
      for (var i = 0; i < 4; i++) Ci(-1.0 + i * 0.66, -0.15, 0.05, '#d8c9a8');
      B(-1.55, 0, 3.1, 0.75, '#6a3a22'); Bf(-1.55, 0.6, 3.1, 0.15, '#8a4a2a'); Bf(-1.55, 0, 3.1, 0.1, '#3a2418');
      for (i = 0; i < 6; i++) Bf(-1.4 + i * 0.5, 0.12, 0.08, 0.45, '#2b1a12');
      Gl(-1.4, 0.75, 2.8, 0.06, CYAN); Bf(-1.6, 0.25, 0.1, 0.2, '#e8b62c'); Bf(1.5, 0.25, 0.1, 0.2, '#e8b62c');
    });
  };
  // ------------------------------------------------------------------ world objects
  var FLIPPABLE = { palm: 1, prickly_pear: 1, wreck: 1, cactus: 1, skull_rock: 1, luzzu: 1, cart: 1, garrigue: 1, rubble_wall: 1, carob: 1, minecart: 1, school_desk: 1, stalagmite: 1, crystal: 1, fungus: 1, bones: 1, crane: 1, deck_gun: 1, hangar_lamp: 1, rust_pipe: 1 };
  var SWAY = { palm: 1, prickly_pear: 0.22, cactus: 0.1, garrigue: 0.3, carob: 0.25 };
  // deco kinds other modules might add: drawn live (fire, flags) or mapped onto the closest painted sprite
  var DECO_ALIAS = { megalith: 'temple', dolmen: 'temple', trilithon: 'temple', ruin: 'temple', burning_wreck: 'wreck', wreck_fire: 'wreck', fire_wreck: 'wreck', car_wreck: 'wreck',
    rock: 'skull_rock', boulder: 'skull_rock', tree: 'palm', bush: 'prickly_pear', fig: 'prickly_pear', thistle: 'prickly_pear', boat: 'luzzu', ship: 'luzzu', house: 'balcony',
    building: 'balcony', chapel: 'church', dome: 'church', fort: 'tower', bastion: 'tower', watchtower: 'tower', torch: 'lamp', lantern: 'lamp', streetlamp: 'lamp',
    knight: 'statue', cross: 'statue', mill: 'windmill' };
  var DECO_FIRE = { fire: 1, drum_fire: 1, fire_drum: 1, oil_drum: 1, bonfire: 1, brazier: 1 }, DECO_FLAG = { flag: 1, banner: 1, pennant: 1 }, DECO_BURN = { burning_wreck: 1, wreck_fire: 1, fire_wreck: 1 };
  function zoneDir(o, out) {
    var f = +o.force || 0, a;
    if (typeof o.fx === 'number' || typeof o.fy === 'number') { out[0] = +o.fx || 0; out[1] = +o.fy || 0; }
    else if (typeof o.dir === 'number') { out[0] = cos(o.dir); out[1] = sin(o.dir); }
    else if (o.dir === 'up' && (o.fan || (L && L.sky))) { out[0] = 0; out[1] = 1; }   // world 3: straight up (older updrafts keep their slant)
    else if (o.up || o.kind === 'updraft') { out[0] = 0.3; out[1] = 0.95; }
    else if (f >= 0) { out[0] = 0.82; out[1] = 0.57; }
    else { out[0] = -1; out[1] = 0.05; }
    a = sqrt(out[0] * out[0] + out[1] * out[1]) || 1; out[0] /= a; out[1] /= a;
  }
  var zd = [1, 0];
  // footprint half-width (m) and how a deco meets a slope: 0 = sink to the lowest ground under it (plants, poles,
  // rocks: the terrain drawn afterwards hides the buried part), 1 = tilt with the slope (boats on the quay, carts,
  // wrecks), 2 = level it on its highest ground point and build a limestone plinth down to the terrain (buildings)
  var DGND = { blackboard: [1.15, 1], book_stack: [0.55, 1], school_desk: [0.95, 1], globe: [0.42, 0], cone: [0.32, 1], lplate: [0.22, 0], traffic_light: [0.24, 0], cheese: [0.72, 1], palm: [0.25, 0], prickly_pear: [0.8, 0], cactus: [0.22, 0], lamp: [0.2, 0], skull_rock: [1.2, 0], drum: [0.34, 0], flag: [0.1, 0],
    garrigue: [0.9, 0], carob: [0.4, 0], rubble_wall: [1.9, 1],
    luzzu: [1.8, 1], cart: [0.85, 1], wreck: [1.8, 1],
    statue: [0.78, 2], balcony: [2.25, 2], church: [4.3, 2], tower: [2.05, 2], windmill: [2.85, 2], temple: [3.6, 2],
    officina: [6.3, 2], garage: [6.3, 2], nativos_cafe: [3.1, 2], nativo: [3.1, 2], cafe: [3.1, 2],
    gardjola: [1.2, 2], chain_post: [0.2, 0], balloon: [0.55, 0], crane: [1.0, 0], lightning_rod: [0.4, 0], windsock: [0.25, 0], deck_gun: [1.2, 1],
    vent: [0.45, 0], rust_pipe: [1.9, 1], propeller: [0.45, 0], hangar_lamp: [0.2, 0],
    mine_lamp: [0.15, 0], timber: [1.6, 0], stalagmite: [0.6, 0], crystal: [0.6, 0], fungus: [0.6, 0], spiral_stone: [0.8, 0], minecart: [0.85, 1], bones: [0.9, 1] };
  function plantDeco(o, kind) {
    var f4 = RB.renderW4 && RB.renderW4.footprint;                 // {kind: [half width, mode]} like DGND
    if (f4 && f4[o.kind] && !DGND[o.kind]) { DGND[o.kind] = f4[o.kind]; }
    if (o.kind && DGND[o.kind] && f4 && f4[o.kind]) kind = o.kind;
    var d = DGND[kind] || DGND.prickly_pear, hw = d[0], gy = groundY(o.x);
    o._gB = (gy != null ? gy : (typeof o.gy === 'number' ? o.gy : (o.y || 0))) - 0.04; o._gR = 0; o._gPh = false;
    if (!footprint(o.x - hw, o.x + hw)) return;
    if (d[1] === 0) o._gB = GF.lo - 0.04;
    else if (d[1] === 1) { o._gR = clamp(atan2(GF.r - GF.l, 2 * hw), -0.4, 0.4); o._gB = min(GF.m, (GF.l + GF.r) / 2) - 0.03; }
    else {
      o._gB = min(GF.hi, GF.lo + 3) - 0.02;
      if (o._gB - GF.lo > 0.06 || GF.edge) { o._gPh = true; o._gP0 = o.x - hw - 0.12; o._gP1 = o.x + hw + 0.12; o._gPb = GF.lo - (GF.edge ? 2.6 : 0.5); }
    }
  }
  // a pole with a small foot plate: stand on the lower edge of the plate so its downhill side never hovers
  function poleBase(x, hw, fb) {
    var a = groundY(x - hw), b = groundY(x + hw), m = groundY(x);
    if (m == null) return (typeof fb === 'number' ? fb : 0) - 0.04;
    return min(m, a != null ? a : m, b != null ? b : m) - 0.03;
  }
  // two-legged gates (word gate, finish) drawn over the terrain: level on the highest foot, then each foot gets
  // a footing block whose bottom follows the slope exactly (nothing floats, nothing covers the road)
  function gateBase(x, px, fw, fb) {
    var k, j, y, hi = -Infinity;
    for (k = -1; k <= 1; k += 2) for (j = -1; j <= 1; j += 2) { y = groundY(x + k * px + j * fw); if (y != null && y > hi) hi = y; }
    if (hi === -Infinity) { y = groundY(x); hi = y != null ? y : (fb || 0); }
    return hi - 0.03;
  }
  function gateFeet(x, px, fw, base, col) {
    var k, xl, xr, gl, gr, p = view.ppm;
    for (k = -1; k <= 1; k += 2) {
      xl = x + k * px - fw; xr = x + k * px + fw; gl = groundY(xl); gr = groundY(xr);
      if (gl == null || gr == null || min(gl, gr) > base - 0.02) continue;
      ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(sx(xl), sy(base + 0.05)); ctx.lineTo(sx(xr), sy(base + 0.05)); ctx.lineTo(sx(xr), sy(min(gr, base))); ctx.lineTo(sx(xl), sy(min(gl, base))); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(34,14,30,0.22)'; ctx.fillRect(sx(xl), sy(base), (xr - xl) * p, max(1, 0.05 * p));
    }
  }
  // extent of a boost plate / turbo strip: {x (centre), w|len} on the ground, an optional fixed angle (rad, or
  // degrees when > 1.6); a turbo ramp strip is stretched up to the lip of its kicker when that is within a metre
  function boostSpan(o, objs) {
    var len = +o.len || +o.w || 2.4, a = typeof o.angle === 'number' ? o.angle : null, i, tr, lip, gy;
    if (a != null && abs(a) > 1.6) a = a * PI / 180;
    o._bA = a; o._bx0 = o.x - len / 2; o._bx1 = o.x + len / 2;
    if (a != null) { o._bx0 = o.x - len / 2 * cos(a); o._bx1 = o.x + len / 2 * cos(a); gy = groundY(o.x); o._bY = (typeof o.y === 'number' ? o.y : (gy != null ? gy : 0)) - (o.x - o._bx0) * Math.tan(a); }
    else o._bY = 0;
    if (o.ramp || o.turbo) {
      for (i = 0; i < objs.length; i++) {
        tr = objs[i];
        if (!tr || tr.type !== 'trickramp' || !tr.turbo) continue;
        lip = tr.x + 0.6;
        if (lip > o._bx1 - 0.1 && lip - o._bx1 < 1.2) { o._bx1 = lip - 0.08; break; }
      }
    }
  }
  function surfY(x, a, y0, x0) { return a != null ? y0 + (x - x0) * Math.tan(a) : groundY(x); }
  // dark rubber plate following the surface, an additive orange/cyan pulse, running chevrons in pairs
  // (orange, cyan) towards the top end, and on turbo ramps two little flames licking off the upper end
  function drawBoostStrip(x0, x1, a, y0, hot, seed) {
    var p = view.ppm, t = clock, n, i, k, x, y, ya, yb, c, s, u, v, ph, any = false;
    if (x1 - x0 < 0.3 || sx(x1) < -20 || sx(x0) > W + 20) return;
    n = max(2, ceil((x1 - x0) / 0.25));
    ctx.beginPath();
    for (i = 0; i <= n; i++) {
      x = x0 + (x1 - x0) * i / n; y = surfY(x, a, y0, x0); if (y == null) continue;
      if (!any) { ctx.moveTo(sx(x), sy(y + 0.05)); any = true; } else ctx.lineTo(sx(x), sy(y + 0.05));
    }
    if (!any) return;
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.2 + 0.1 * sin(t * 7); ctx.strokeStyle = ORANGE; ctx.lineWidth = 0.7 * p; ctx.stroke();
    ctx.globalAlpha = 1; ctx.strokeStyle = '#1d1e22'; ctx.lineWidth = 0.2 * p; ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 + 0.3 * sin(t * 7 + 1.4); ctx.strokeStyle = CYAN; ctx.lineWidth = max(1, 0.04 * p); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    for (x = x0 + 0.2, k = 0; x < x1 - 0.15 && k < 40; x += 0.4, k++) {
      ya = surfY(x - 0.12, a, y0, x0); yb = surfY(x + 0.12, a, y0, x0); if (ya == null || yb == null) continue;
      y = (ya + yb) / 2; u = atan2(yb - ya, 0.24); c = cos(u); s = sin(u);
      ph = (t * 2.4 - ((k / 2) | 0) * 0.17) % 1; if (ph < 0) ph += 1;
      if ((i = OBJ.boost(k & 1))) { u = atan2(yb - ya, 0.24); ctx.globalAlpha = 1; drawSprite(i, x, y, u); if (ph < 0.35) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85 * (1 - ph / 0.42); drawSprite(i, x, y, u); ctx.globalCompositeOperation = 'source-over'; } continue; }
      ctx.globalAlpha = ph < 0.35 ? 1 : 0.85;
      ctx.fillStyle = ph < 0.12 ? '#fff4d6' : (k & 1 ? (ph < 0.35 ? CYAN : '#1f8fa0') : (ph < 0.35 ? ORANGE : '#b8501a'));
      ctx.beginPath();
      for (i = 0; i < 6; i++) {
        u = CHEV[i * 2]; v = CHEV[i * 2 + 1];
        if (i) ctx.lineTo(sx(x + u * c - v * s), sy(y + u * s + v * c)); else ctx.moveTo(sx(x + u * c - v * s), sy(y + u * s + v * c));
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'round';
    if (hot) {
      y = surfY(x1 - 0.12, a, y0, x0);
      if (y != null) { flameAt(x1 - 0.12, y + 0.06, 0.34 + 0.06 * sin(t * 9 + seed), seed); flameAt(x1 - 0.5, (surfY(x1 - 0.5, a, y0, x0) || y) + 0.06, 0.22, seed + 3); }
      y = surfY((x0 + x1) / 2, a, y0, x0);
      if (y != null) addLight((x0 + x1) / 2, y + 0.4, 2.6, 0.24 + 0.08 * sin(t * 7), 0);
    }
  }
  var CHEV = [-0.13, 0.1, 0.03, 0.1, 0.21, 0.31, 0.03, 0.52, -0.13, 0.52, 0.05, 0.31];
  // a beached luzzu rests on two wooden chocks, so a dip under the keel never shows daylight
  function drawChocks(x, base, rot) {
    var p = view.ppm, k, cx, cy, c = cos(rot), s = sin(rot);
    ctx.fillStyle = '#4a3020';
    for (k = -1; k <= 1; k += 2) { cx = x + k * 1.05 * c; cy = base + k * 1.05 * s; ctx.fillRect(sx(cx - 0.22), sy(cy + 0.12), 0.44 * p, 0.75 * p); }
  }
  // v5: terrain surface zones — mud (wet brown sheen, bubbles), gravel/scree (loose pebbles), bare rock (grey slab cracks)
  function drawSurface(o, wx0, wx1, t) {
    var p = view.ppm, a = max(o.x - o.w / 2, wx0 - 2), b = min(o.x + o.w / 2, wx1 + 2), xx, gy, k, n, h, seed = (o.x * 7) | 0;
    if (!(b > a)) return;
    var sa = surfArt(o.kind === 'mud' ? 'mud' : o.kind === 'rock' ? 'bare' : 'gravel', a, b, o); if (sa && o.kind !== 'mud') return;
    if (o.kind === 'mud') {
      if (!sa) { n = max(2, ceil((b - a) / 0.5)); ctx.beginPath();
      for (k = 0; k <= n; k++) { xx = a + (b - a) * k / n; gy = groundY(xx); if (gy == null) continue; ctx[k ? 'lineTo' : 'moveTo'](sx(xx), sy(gy + 0.07 + 0.025 * sin(xx * 2.3 + t * 0.8))); }
      for (k = n; k >= 0; k--) { xx = a + (b - a) * k / n; gy = groundY(xx); if (gy != null) ctx.lineTo(sx(xx), sy(gy - 0.32)); }
      ctx.closePath(); ctx.fillStyle = 'rgba(58,36,18,0.94)'; ctx.fill();
      ctx.strokeStyle = 'rgba(170,140,100,' + (0.35 + 0.1 * sin(t * 1.7 + o.x)).toFixed(2) + ')'; ctx.lineWidth = max(1, 1.2 * DPR); ctx.stroke(); }
      for (k = floor(a / 0.9); k * 0.9 < b; k++) {
        h = hash(k, seed); if (h > 0.5) continue;
        xx = k * 0.9 + h * 0.8; gy = groundY(xx); if (gy == null) continue;
        var ph = (t * (0.5 + h) + h * 7) % 1;
        if (!sa) ctx.fillStyle = 'rgba(120,84,48,0.7)', ctx.fillRect(sx(xx - 0.12), sy(gy + 0.02), 0.24 * p, max(1, 0.05 * p));
        if (ph < 0.3) { ctx.strokeStyle = 'rgba(190,160,120,' + (0.6 * (1 - ph / 0.3)).toFixed(2) + ')'; ctx.lineWidth = max(1, DPR); ctx.beginPath(); ctx.arc(sx(xx), sy(gy + 0.07), (0.04 + ph * 0.25) * p, PI, TAU); ctx.stroke(); }
      }
      return;
    }
    var rock = o.kind === 'rock', step = rock ? 0.7 : 0.2;
    for (k = floor(a / step); k * step < b; k++) {
      h = hash(k, seed + 3); xx = k * step + h * step; gy = groundY(xx); if (gy == null) continue;
      if (rock) {
        if (h > 0.55) continue;
        ctx.fillStyle = 'rgba(40,26,14,0.35)'; ctx.fillRect(sx(xx), sy(gy + 0.02), max(1, 0.035 * p), (0.18 + h * 0.3) * p);
        ctx.fillStyle = 'rgba(230,220,200,0.18)'; ctx.fillRect(sx(xx + 0.05), sy(gy + 0.04), 0.3 * p, max(1, 0.03 * p));
      } else {
        var sz = 0.05 + hash(k, seed + 5) * 0.09;
        ctx.fillStyle = h < 0.33 ? 'rgba(226,206,160,0.95)' : h < 0.66 ? 'rgba(160,130,92,0.95)' : 'rgba(110,86,60,0.95)';
        // a chip of stone: four uneven corners, no two alike
        var px = sx(xx), py = sy(gy + 0.01), q1 = sz * p * (0.7 + h * 0.5), q2 = sz * p * (1.3 - h * 0.7);
        ctx.beginPath(); ctx.moveTo(px - q1, py); ctx.lineTo(px - q1 * 0.5, py - q2 * 0.8); ctx.lineTo(px + q2 * 0.4, py - q2); ctx.lineTo(px + q1 * 0.9, py - q2 * 0.25); ctx.lineTo(px + q1 * 0.6, py + 1); ctx.closePath(); ctx.fill();
      }
    }
  }

  var haloCv = {};
  function halo(col) {
    var h = haloCv[col], c, gr; if (h) return h;
    h = haloCv[col] = mk(64, 64); c = c2d(h);
    if (c) { gr = c.createRadialGradient(32, 32, 6, 32, 32, 32); gr.addColorStop(0, rgba(col, 0.6)); gr.addColorStop(0.45, rgba(col, 0.26)); gr.addColorStop(1, rgba(col, 0)); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); }
    return h;
  }
  function drawObjects(sim, pass) {
    var objs = sim.objects || L.level.objects || [], p = view.ppm, wx0 = view.x - (W * view.ax + view.ox) / p - 9, wx1 = wx0 + W / p + 18,
      i, o, gy, base, X, Y, t = clock, k, wy = L.level.waterY, st = sim.state, s, rot;
    for (i = 0; i < objs.length; i++) {
      o = objs[i];
      s = o && o.type === 'surface' ? (o.w || 0) / 2 : 0;
      if (!o || !(o.x + s >= wx0 - 4 && o.x - s <= wx1 + 4)) continue;
      if ((o.type === 'deco' || o.type === 'nativos_cafe') !== (pass === 0)) continue;
      switch (o.type) {
        case 'nativos_cafe':
          if (o._v == null) o._v = strHash(o.id == null ? o.x : o.id) % 8;
          if (o._gB == null) plantDeco(o, 'nativos_cafe');
          if (o._gPh) drawPlinth(o._gP0, o._gP1, o._gB + 0.02, o._gPb, o._v * 31 + 7);
          drawCafe(o.x, o._gB);
          break;
        case 'deco':
          if (o._v == null) o._v = strHash(o.id == null ? o.x : o.id) % 8;
          gy = groundY(o.x); rot = 0; var dk = o.kind;
          if (dk === 'luzzu' && typeof wy === 'number' && (gy == null || gy < wy)) { base = wy - 0.05 + sin(t * 1.6 + o.x) * 0.06; rot = sin(t * 1.1 + o.x) * 0.05; }
          else {
            // planted on the slope: sunk to the lowest point, tilted with it, or lifted onto a limestone plinth
            if (o._gB == null) plantDeco(o, DECO_FIRE[dk] ? 'drum' : DECO_FLAG[dk] ? 'flag' : (DECO[dk] || DGND[dk]) ? dk : (DECO_ALIAS[dk] || dk));
            base = o._gB; rot = o._gR;
            if (o._gPh) drawPlinth(o._gP0, o._gP1, base + 0.02, o._gPb, o._v * 31 + 7);
            if (dk === 'luzzu' && rot) drawChocks(o.x, base, rot);
          }
          if (L.w4) { V.seed = o._v; V.rot = rot; V.obj = o; ctx.save(); var d4 = call4('deco', ctx, dk, sx(o.x), sy(base), V); ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; if (d4) break; }
          if (DECO_FIRE[dk]) { drawSprite(OBJ.drum(), o.x, base, 0); flameAt(o.x, base + 0.93, 0.95, o.x); addLight(o.x, base + 1.2, L.night ? 4.4 : 2.6, L.night ? 0.5 : 0.2, 0); break; }
          if (DECO_FLAG[dk]) { drawBanner(o.x, base, 3.6, o._v); break; }
          if (dk === 'officina' || dk === 'garage') { drawSprite(OBJ.officina(), o.x, base, 0); break; }
          if (dk === 'nativos_cafe' || dk === 'nativo' || dk === 'cafe') { drawCafe(o.x, base); break; }
          if (!DECO[dk] && DECO_ALIAS[dk]) dk = DECO_ALIAS[dk];
          if (SKYFX[dk]) { skyDeco(o, dk, base, rot); break; }
          if (SWAY[dk]) {
            // palms and prickly pears lean and shiver with the wind (sprite sheared around its foot)
            var shr = (clamp(wind.v * 0.022, -0.32, 0.32) + sin(t * (1.4 + wind.abs * 0.22) + o.x) * 0.014 * (1 + wind.abs * 0.35)) * SWAY[dk], ds = decoSprite(dk, o._v);
            if (ds.ok) {
              ctx.save(); ctx.translate(sx(o.x), sy(base)); ctx.transform(1, 0, -shr, 1, 0, 0); if (FLIPPABLE[dk] && (o._v & 1)) ctx.scale(-1, 1);
              ctx.drawImage(ds.cv, -ds.ax * p, -(ds.h - ds.ay) * p, ds.w * p, ds.h * p); ctx.restore();
            }
          } else drawSprite(decoSprite(dk, o._v), o.x, base, rot, FLIPPABLE[dk] && (o._v & 1));
          if (UNDER_GLOW[dk]) { var ug = UNDER_GLOW[dk], ugx = FLIPPABLE[dk] && (o._v & 1) ? -ug[0] : ug[0]; addLight(o.x + ugx, base + ug[1], ug[2], ug[3] * (0.85 + 0.15 * sin(t * 2.3 + o.x)), ug[4]); }
          if (dk === 'traffic_light') {            // green, amber, red
            k = (t * 0.4 + o._v * 0.7) % 3; k = k < 1.35 ? 0 : k < 1.65 ? 1 : 2; Y = base + 2.77 + k * 0.52; X = k === 0 ? '#3dff7a' : k === 1 ? '#ffc93a' : '#ff3b30';
            s = 0.75 * p; ctx.drawImage(halo(X), sx(o.x) - s, sy(Y) - s, 2 * s, 2 * s);
            if (decoSprite(dk, 0).art) { gy = halo(X); s = 0.27 * p; ctx.drawImage(gy, sx(o.x) - s, sy(Y) - s, 2 * s, 2 * s); ctx.drawImage(gy, sx(o.x) - s, sy(Y) - s, 2 * s, 2 * s); ctx.drawImage(gy, sx(o.x) - s, sy(Y) - s, 2 * s, 2 * s); gy = halo('#ffffff'); s = 0.1 * p; ctx.drawImage(gy, sx(o.x - 0.05) - s, sy(Y + 0.06) - s, 2 * s, 2 * s); break; }
            ctx.fillStyle = X; ctx.beginPath(); ctx.arc(sx(o.x), sy(Y), 0.165 * p, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(sx(o.x - 0.05), sy(Y + 0.06), 0.05 * p, 0, TAU); ctx.fill();
          }
          if (DECO_BURN[o.kind]) { flameAt(o.x - 0.3, base + 1.3, 1.3, o.x); flameAt(o.x + 0.9, base + 0.8, 0.8, o.x + 2); addLight(o.x, base + 1.6, L.night ? 5 : 3, L.night ? 0.5 : 0.22, 0); }
          if (dk === 'windmill' && (k = decoPart('deco/mill_blades'))) drawSprite(k, o.x, base + 6.0, -(spin + o.x));
          else if (dk === 'windmill') {
            ctx.save(); ctx.translate(sx(o.x), sy(base + 6.0)); ctx.rotate(spin + o.x);
            for (k = 0; k < 6; k++) { ctx.rotate(TAU / 6); ctx.fillStyle = '#3a2a1a'; ctx.fillRect(0, -0.04 * p, 2.7 * p, 0.08 * p); ctx.fillStyle = '#e4d9c0'; ctx.fillRect(0.95 * p, 0.04 * p, 1.65 * p, 0.42 * p); }
            ctx.restore();
          }
          break;
        case 'fuel': case 'scrap': case 'crate': case 'jackfruit': case 'stew':
          if (o.dead) break;
          Y = o.y + sin(t * 3 + o.x * 1.7) * 0.09; X = sx(o.x);
          s = (o.type === 'scrap' ? 0.62 : o.type === 'jackfruit' || o.type === 'stew' ? 1.15 : 1.0) * p;
          ctx.globalAlpha = 0.5 + 0.14 * sin(t * 4 + o.x); ctx.drawImage(halo(o.type === 'scrap' ? '#ffd34d' : o.type === 'jackfruit' ? '#c8f25a' : o.type === 'stew' ? '#ffb36b' : CYAN), X - s, sy(Y) - s, 2 * s, 2 * s); ctx.globalAlpha = 1;
          if (o.type === 'jackfruit') {
            drawSprite(OBJ.jackfruit(), o.x, Y, sin(t * 1.7 + o.x) * 0.2);
            ctx.globalAlpha = 0.5 + 0.5 * sin(t * 5 + o.x); ctx.fillStyle = '#f4ffd0';
            ctx.fillRect(sx(o.x + 0.42 * cos(t * 1.3 + o.x)), sy(Y + 0.55 * sin(t * 1.3 + o.x)), max(2, 0.06 * p), max(2, 0.06 * p)); ctx.globalAlpha = 1;
          } else if (o.type === 'stew') {
            drawSprite(OBJ.stew(), o.x, Y, 0);
            ctx.fillStyle = '#fff4e0';
            for (k = 0; k < 3; k++) {
              var sph = (t * 0.7 + k / 3 + o.x) % 1;
              ctx.globalAlpha = (1 - sph) * 0.42;
              ctx.beginPath(); ctx.arc(sx(o.x - 0.2 + k * 0.2 + sin(t * 2 + k) * 0.06 + wind.v * 0.05 * sph), sy(Y + 0.45 + sph * 0.85), (0.08 + sph * 0.13) * p, 0, TAU); ctx.fill();
            }
            ctx.globalAlpha = 1;
          }
          else if (o.type === 'fuel') drawSprite(OBJ.fuel(cur.stats && cur.stats.energyType || 'battery'), o.x, Y, sin(t * 2 + o.x) * 0.08);
          else if (o.type === 'scrap') drawSprite(OBJ.scrap(o.value || 1), o.x, Y, t * 2 + o.x);
          else { if (o._v == null) o._v = strHash(o.id == null ? o.x : o.id) % 2; drawSprite(OBJ.crate(o._v), o.x, Y, sin(t * 2 + o.x) * 0.12); }
          // a glint runs along a row of pickups
          k = (t * 0.9 - o.x * 0.13) % 2.2; if (k < 0) k += 2.2;
          if (k < 0.4) { k = sin(k / 0.4 * PI); s = (o.type === 'scrap' ? 0.3 : 0.42) * p * k; X += 0.13 * p; Y = sy(Y + 0.15); ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.moveTo(X, Y - s); ctx.lineTo(X + s * 0.14, Y - s * 0.14); ctx.lineTo(X + s, Y); ctx.lineTo(X + s * 0.14, Y + s * 0.14); ctx.lineTo(X, Y + s); ctx.lineTo(X - s * 0.14, Y + s * 0.14); ctx.lineTo(X - s, Y); ctx.lineTo(X - s * 0.14, Y - s * 0.14); ctx.fill(); }
          break;
        case 'barrel':
          if (o.exploded || o.dead) {
            gy = groundY(o.x); if (gy == null) break;
            ctx.globalAlpha = 0.42; ctx.fillStyle = '#140a05'; ctx.beginPath(); ctx.ellipse(sx(o.x), sy(gy - 0.03), 1.0 * p, 0.14 * p, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
          } else drawSprite(OBJ.barrel(), o.x, o.y, 0);
          break;
        case 'quiz':
          if (o._gB == null) o._gB = gateBase(o.x, 1.85, 0.5, o.y);
          base = o._gB;
          if (mod('renderGate', 'draw')) { gateFeet(o.x, 1.4, 0.42, base, RB.renderGate.feet(L.def)); if (RB.renderGate.draw(ctx, o, { def: L.def, X: sx(o.x), Y: sy(base), p: p, t: t, base: base, light: addLight })) break; }      // js/render-gate.js; the arch below stays as a stand-in
          if (!L.qcol) L.qcol = shade(mix(L.P.ground, '#f0dfb5', 0.5), -0.08);
          gateFeet(o.x, 1.85, 0.5, base, L.qcol);
          drawSprite(OBJ.quiz(), o.x, base, 0);
          if (!o.dead) {
            X = sx(o.x - 1.5); Y = sy(base + 3.8);
            ctx.fillStyle = CYAN; ctx.globalAlpha = 0.11 + 0.06 * sin(t * 4); ctx.fillRect(X, Y, 3.0 * p, 3.8 * p);
            ctx.globalAlpha = 0.32;
            for (k = 0; k < 3; k++) ctx.fillRect(X, Y + (1 - ((t * 0.45 + k / 3) % 1)) * 3.8 * p, 3.0 * p, max(1, 0.05 * p));
            ctx.globalAlpha = 1;
          }
          break;
        case 'boost': case 'boostpad': case 'turbo': case 'rampa_turbo':
          // boost plates and the "rampa turbo" strips, laid along the (curved) surface they sit on
          if (o._bx0 == null) boostSpan(o, objs);
          drawBoostStrip(o._bx0, o._bx1, o._bA, o._bY, o.ramp || o.turbo || o.type !== 'boost', o.x);
          break;
        case 'trickramp':
          // "SALTA!" board on a pole plus three pulsing chevrons pointing up the ramp
          base = poleBase(o.x, 0.22, o.y);
          drawSprite(OBJ.salta(), o.x, base, 0);
          if ((s = OBJ.chev())) {
            for (k = 0; k < 3; k++) { X = (t * 2.4 - k * 0.33) % 1; if (X < 0) X += 1; ctx.globalAlpha = X < 0.4 ? 1 : 0.4; X = k * 0.5 - 0.27; drawSprite(s, o.x + 0.2 + X * 0.752, base + 4.55 + X * 0.659, 0.72); }
            ctx.globalAlpha = 1; break;
          }
          ctx.save(); ctx.translate(sx(o.x + 0.2), sy(base + 4.55)); ctx.rotate(-0.72); ctx.scale(p, -p);
          withPen(ctx, function () {
            for (var q = 0; q < 3; q++) {
              var ph = (t * 2.4 - q * 0.33) % 1; if (ph < 0) ph += 1;
              var x0 = -0.5 + q * 0.5;
              g.globalAlpha = ph < 0.4 ? 0.95 : 0.3;
              Pg([x0, -0.27, x0 + 0.2, -0.27, x0 + 0.46, 0, x0 + 0.2, 0.27, x0, 0.27, x0 + 0.26, 0], q === 2 ? '#fff1c0' : '#ffd34d');
            }
            g.globalAlpha = 1;
          });
          ctx.restore();
          break;
        case 'rockfall':
          s = max(1, o.w || 4);
          if (o._mx == null) { o._mx = o.x - s / 2 - 1.2; for (k = 0; k < objs.length; k++) if (objs[k] && objs[k].type === 'sign' && abs(objs[k].x - o._mx) < 2.7 && groundY(objs[k].x - 2.8) != null) { o._mx = objs[k].x - 2.8; break; } }      // not in front of a road sign
          gy = groundY(o._mx); if (gy != null) drawSprite(OBJ.massi(), o._mx, poleBase(o._mx, 0.2, gy), 0);
          gy = groundY(o.x);
          if (gy != null && !o.triggered && !o.dead) {
            // grit trickling down where the rocks will come from
            acc.rockd += frameDt * 7;
            while (acc.rockd >= 1) { acc.rockd--; spawn(1, o.x + rnd(-s / 2, s / 2), gy + rnd(7, 10), rnd(-0.3, 0.3), rnd(-2, 0), rnd(0.9, 1.5), rnd(0.03, 0.07), mix(L.P.rock, L.P.ground, 0.4), 12, 0.2); }
          }
          break;
        case 'windzone':
          if (o.fan) { drawFan(o, t); break; }
          // streaks racing through the zone along the blast, and a windsock at its upwind edge
          s = max(2, o.w || 6); zoneDir(o, zd); gy = groundY(o.x); base = gy != null ? gy : (typeof o.gy === 'number' ? o.gy : (o.y || 0) - 3);
          var zh = +o.h || 7, zf = clamp(abs(+o.force || 8) / 8, 0.5, 2), zx, zy, zl, za;
          ctx.strokeStyle = L.windCol; ctx.lineCap = 'butt'; ctx.lineWidth = max(1, 0.035 * p); ctx.globalAlpha = 0.42; ctx.beginPath();
          for (k = 0; k < 12; k++) {
            za = ((t * (0.55 + hash(k, 3) * 0.5) * zf + hash(k, 7)) % 1);
            zx = o.x - s / 2 + hash(k, 11) * s + zd[0] * (za - 0.5) * s * 0.9; zy = base + 0.4 + hash(k, 13) * zh * 0.5 + (zd[1] > 0 ? za : 1 - za) * abs(zd[1]) * zh * 0.5;
            zl = (0.5 + hash(k, 17) * 1.1) * sin(za * PI) * zf;
            ctx.moveTo(sx(zx), sy(zy)); ctx.lineTo(sx(zx + zd[0] * zl), sy(zy + zd[1] * zl));
          }
          ctx.stroke(); ctx.globalAlpha = 1; ctx.lineCap = 'round';
          zx = o.x - (zd[0] >= 0 ? 1 : -1) * (s / 2 + 0.6); gy = groundY(zx);
          if (gy != null && (s = OBJ.sock()) && OBJ.sockpole()) {
            drawSprite(OBJ.sockpole(), zx, poleBase(zx, 0.18, gy), 0); zl = atan2(zd[1], zd[0]); if (zd[0] < 0) zl -= PI;
            drawSprite(s, zx, gy + 3.2, zl + sin(t * 9 + o.x) * 0.08, zd[0] < 0);
          } else if (gy != null) {
            ctx.fillStyle = '#4a4a4c'; ctx.fillRect(sx(zx) - 0.04 * p, sy(gy + 3.3), 0.08 * p, 3.3 * p + 2);
            // the sock points along the blast, whatever the level wind does
            ctx.save(); ctx.translate(sx(zx), sy(gy + 3.2)); ctx.rotate(-atan2(zd[1], zd[0]) + sin(t * 9 + o.x) * 0.08); ctx.scale(p, -p);
            withPen(ctx, function () {
              Pg([0, 0.24, 1.35, 0.1, 1.35, -0.1, 0, -0.24], '#ff7a1a'); Pg([0.34, 0.2, 0.62, 0.17, 0.62, -0.17, 0.34, -0.2], '#f4f1e8'); Pg([0.92, 0.145, 1.16, 0.12, 1.16, -0.12, 0.92, -0.145], '#f4f1e8');
              Ri(0, 0, 0.24, 0.04, '#2b2c30');
            });
            ctx.restore();
          }
          break;
        case 'sign':
          drawSprite(OBJ.sign(o), o.x, poleBase(o.x, 0.2, o.y), 0);
          break;
        case 'finish':
          if (o._gB == null) o._gB = gateBase(o.x, 2.75, 0.3, o.y);
          gateFeet(o.x, 2.75, 0.3, o._gB, OBJ.finish().art ? (plinthCols(), L.stoneLo) : '#3d4046');
          drawSprite(OBJ.finish(), o.x, o._gB, 0);
          break;
        case 'surface': drawSurface(o, wx0, wx1, t); break;
        case 'oil':
          s = max(0.5, o.w || 2); if (oilArt(o.x, s)) break;
          ctx.beginPath(); var any = false, xx;
          for (k = 0; k <= 8; k++) { xx = o.x - s / 2 + s * k / 8; gy = groundY(xx); if (gy == null) continue; if (!any) { ctx.moveTo(sx(xx), sy(gy + 0.05 * sin(k / 8 * PI))); any = true; } else ctx.lineTo(sx(xx), sy(gy + 0.05 * sin(k / 8 * PI))); }
          for (k = 8; k >= 0; k--) { xx = o.x - s / 2 + s * k / 8; gy = groundY(xx); if (gy == null) continue; ctx.lineTo(sx(xx), sy(gy - 0.05)); }
          if (any) {
            ctx.closePath(); ctx.fillStyle = 'rgba(18,12,22,0.92)'; ctx.fill();
            ctx.strokeStyle = 'rgba(150,120,255,' + (0.35 + 0.15 * sin(t * 2 + o.x)).toFixed(2) + ')'; ctx.lineWidth = max(1, 1.5 * DPR); ctx.stroke();
            gy = groundY(o.x); if (gy != null) { ctx.fillStyle = 'rgba(90,220,210,0.35)'; ctx.fillRect(sx(o.x - s * 0.2), sy(gy + 0.035), s * 0.25 * p, max(1, DPR)); }
          }
          break;
        case 'spikes':
          s = max(0.5, o.w || 2); k = max(2, floor(s / 0.26));
          if (OBJ.spike(0) && OBJ.spike(1)) { for (X = 0; X < k; X++) { Y = o.x - s / 2 + (X + 0.5) * s / k; gy = groundY(Y); if (gy != null) drawSprite(OBJ.spike(X & 1), Y, gy, groundAng(Y)); } break; }
          ctx.fillStyle = '#b9b3a6'; ctx.beginPath();
          for (var q2 = 0; q2 < k; q2++) {
            xx = o.x - s / 2 + (q2 + 0.5) * s / k; gy = groundY(xx); if (gy == null) continue;
            ctx.moveTo(sx(xx - 0.11), sy(gy - 0.02)); ctx.lineTo(sx(xx + (q2 % 2 ? 0.03 : -0.03)), sy(gy + 0.32)); ctx.lineTo(sx(xx + 0.11), sy(gy - 0.02));
          }
          ctx.fill();
          ctx.fillStyle = 'rgba(40,20,10,0.5)';
          gy = groundY(o.x); if (gy != null) ctx.fillRect(sx(o.x - s / 2), sy(gy + 0.04), s * p, max(1, 0.05 * p));
          break;
        default: break;
      }
    }
  }

  // ------------------------------------------------------------------ water, chase
  var wvY = [];
  function drawWater(wy) {
    var Y = sy(wy), p = view.ppm, t = clock, step = 26 * DPR, x, n = 0, wx, i, col = L.P.sea || '#1fa3a8';
    if (Y > H + 0.3 * p) return;
    if (!L.waterGrad || L.wgH !== H) {
      var gr = ctx.createLinearGradient(0, -0.2 * p, 0, H * 0.55);
      gr.addColorStop(0, rgba(mix(col, '#aaffff', 0.4), 0.74)); gr.addColorStop(0.2, rgba(col, 0.84)); gr.addColorStop(1, rgba(mix(col, '#031526', 0.72), 0.97));
      L.waterGrad = gr; L.wgH = H;
    }
    ctx.beginPath(); ctx.moveTo(-2, H + 2);
    for (x = -2; x <= W + step; x += step, n++) {
      wx = view.x + (x - W * view.ax - view.ox) / p;
      wvY[n] = Y - (sin(wx * 1.3 + t * 2.0) * 0.07 + sin(wx * 0.47 - t * 1.3) * 0.06) * p;
      ctx.lineTo(x, wvY[n]);
    }
    ctx.lineTo(W + step, H + 2); ctx.closePath();
    ctx.save(); ctx.translate(0, Y); ctx.fillStyle = L.waterGrad; ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = max(1, 1.5 * DPR); ctx.beginPath();
    for (i = 0, x = -2; i < n; i++, x += step) { if (i === 0) ctx.moveTo(x, wvY[i]); else ctx.lineTo(x, wvY[i]); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    var w0 = view.x - (W * view.ax) / p, m;
    for (m = floor(w0 / 3.1); m * 3.1 < w0 + W / p; m++) {
      wx = m * 3.1 + hash(m, 5) * 2 + sin(t * 0.6 + m) * 0.4;
      ctx.fillRect(sx(wx), Y + (0.25 + hash(m, 9) * 1.4) * p, (0.5 + hash(m, 3) * 0.9) * p, max(1, DPR));
    }
  }
  // the rider under water: a dark shape, light that falls from the surface, bubbles that rise
  var bkAt = [0, 0, -1];
  function drawSunk(wy, st, vis, bp) {
    var ch = st.chassis || st, d = wy - ch.y, p = view.ppm, X = sx(ch.x), Y = sy(ch.y), S0 = sy(wy), k = clamp((d + 0.1) / 0.8, 0, 1), i, a, x, g, h, u, r, bc;
    if (k < 0.02 || X < -3 * p || X > W + 3 * p || Y > H + 4 * p) return;
    h = max(2.4 * p, Y - S0 + 1.6 * p);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    g = ctx.createLinearGradient(0, S0, 0, S0 + h); g.addColorStop(0, 'rgba(190,255,240,0.34)'); g.addColorStop(0.5, 'rgba(150,240,230,0.16)'); g.addColorStop(1, 'rgba(120,220,220,0)'); ctx.fillStyle = g;
    for (var j = 0; j < 15; j++) { i = j % 5; a = X + (i - 2) * 0.85 * p + sin(clock * 0.5 + i * 2) * 0.25 * p; x = (0.22 + 0.2 * hash(i, 41)) * p * (0.5 + 0.45 * floor(j / 5)); ctx.globalAlpha = k * 0.34 * (0.6 + 0.4 * sin(clock * 0.9 + i * 1.7)); ctx.beginPath(); ctx.moveTo(a - x - 0.5 * p, S0 + 0.05 * p); ctx.lineTo(a + x - 0.5 * p, S0 + 0.05 * p); ctx.lineTo(a + x * 2.6 + 0.4 * p, S0 + h); ctx.lineTo(a - x * 1.4 + 0.4 * p, S0 + h); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
    if (bkAt[2] === frameNo && bkA && bkB && (bc = c2d(bkB))) {
      // bkB still holds the light rim: first the dark body, then a pale edge from above
      var ox = round(bkA.width * 0.5 - bkB.width * 0.5), oy = round(bkA.height * 0.6 - bkB.height * 0.62); r = max(1.5, p * 0.035);
      bc.setTransform(1, 0, 0, 1, 0, 0); bc.globalAlpha = 1; bc.globalCompositeOperation = 'copy'; bc.drawImage(bkA, -ox, -oy); bc.globalCompositeOperation = 'source-atop'; bc.fillStyle = 'rgba(3,34,48,0.8)'; bc.fillRect(0, 0, bkB.width, bkB.height);
      ctx.globalAlpha = 0.9 * k; ctx.drawImage(bkB, bkAt[0], bkAt[1]);
      bc.globalCompositeOperation = 'copy'; bc.drawImage(bkA, -ox, -oy); bc.globalCompositeOperation = 'destination-out'; bc.drawImage(bkA, -ox, r - oy); bc.globalCompositeOperation = 'source-in'; bc.fillStyle = '#b4f6ea'; bc.fillRect(0, 0, bkB.width, bkB.height);
      ctx.globalAlpha = 0.75 * k; ctx.drawImage(bkB, bkAt[0], bkAt[1]);
    } else { ctx.globalAlpha = 0.6 * k; drawBike(ctx, vis, bp, p); }
    ctx.lineWidth = max(1, 0.03 * p);
    for (i = 0; i < 16; i++) {
      a = hash(i, 71); u = (clock * (0.22 + 0.2 * a) + a * 7) % 1; g = Y - 0.5 * p - u * max(0.6 * p, Y - 0.5 * p - S0); if (g < S0 + 0.1 * p) continue;
      x = X + ((hash(i, 72) - 0.4) * 1.1 + sin(clock * 2.4 + i * 2) * 0.12 * (0.4 + u)) * p; r = (0.035 + 0.085 * hash(i, 73)) * p * (0.7 + 0.6 * u);
      ctx.globalAlpha = k * 0.85 * min(1, u * 6) * min(1, (1 - u) * 5); ctx.fillStyle = 'rgba(190,250,240,0.3)'; ctx.strokeStyle = '#d6fff4'; ctx.beginPath(); ctx.arc(x, g, r, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - r * 0.45, g - r * 0.55, max(1, r * 0.35), max(1, r * 0.35));
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  var raidY = [0, 0, 0], edgeCv = {};
  function drawRaiders(st) {
    var k, x, gy, p = view.ppm;
    for (k = 2; k >= 0; k--) {
      x = st.chaseX - 2.1 - k * 4.4;
      gy = groundY(x); if (gy == null) gy = raidY[k] || st.y - 0.6; else raidY[k] = gy;
      if (sx(x) < -4 * p || sx(x) > W + 4 * p) continue;
      drawBuggy(ctx, sx(x), sy(gy), groundAng(x), p, clock, k);
    }
  }
  // the great leap at the end of serra_robot (js/render-places.js, leap): the part behind the glass wall
  function leapPart(part) {
    if (part === 'front' && L.def && L.def.id === 'autostrada_magnetica' && mod('renderPlaces', 'hazeLight')) { try { RB.renderPlaces.hazeLight(ctx, W, H); } catch (e) { modErr('renderPlaces', 'hazeLight', e); } return; }
    var q = L.level && L.level.leap; if (!q || !mod('renderPlaces', 'leap')) return;
    ctx.save(); try { RB.renderPlaces.leap(ctx, { part: part, leap: q, sx: sx, sy: sy, gy: groundY, p: view.ppm, W: W, H: H, t: clock, calm: calm() }); } catch (e) { modErr('renderPlaces', 'leap', e); } ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  var stormGy = null, stormGx = null;
  function farGy() { var g = groundY(view.x + W * (0.68 - view.ax) / view.ppm); if (g != null) stormGx = stormGx == null ? g : stormGx + (g - stormGx) * 0.06; return stormGx == null ? null : sy(stormGx); }      // ground height under the shapes in the storm, eased
  function drawStorm(st, pic, part) {
    if (pic && mod('renderPlaces', 'storm')) {      // painted storm of rolling billows (js/render-places.js)
      var g = groundY(st.chaseX + 2); if (g != null) stormGy = g; else if (stormGy == null) stormGy = st.y - 0.6;
      if (RB.renderPlaces.storm(ctx, pic, { X: sx(st.chaseX), gy: sy(stormGy), p: view.ppm, W: W, H: H, t: clock, calm: calm(), low: gov.q > 1 || min(W, H) < 520 * DPR, part: part, in: st.stormIn || null, bx: sx(st.x), by: sy(st.y), gx: farGy() })) { ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; return; }
    }
    if (part !== 'front') return;
    var p = view.ppm, X = sx(st.chaseX), t = clock, P = L.P, j, i;
    if (X < -3.6 * p) return;
    var dust = mix(P.ground, '#6a3414', 0.5), dark = mix(dust, '#140803', 0.58), cols = [dust, mix(dust, dark, 0.5), dark],
      r0 = 2.4 * p, step = 1.7 * p, n = ceil(H / step) + 3, cy, cx, rr;
    for (j = 0; j < 3; j++) {
      ctx.fillStyle = cols[j]; ctx.globalAlpha = j === 0 ? 0.8 : 0.95; ctx.beginPath();
      for (i = 0; i < n; i++) {
        cy = i * step - ((t * 0.45 * p + j * 40) % step) - step;
        cx = X - j * 1.25 * p + sin(t * 1.3 + i * 2.1 + j * 0.7) * 0.5 * p;
        rr = r0 * (0.8 + 0.25 * sin(i * 3.1 + t * 0.9 + j));
        ctx.moveTo(cx + rr, cy); ctx.arc(cx, cy, rr, 0, TAU);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (X - 2.5 * p > 0) { ctx.fillStyle = dark; ctx.fillRect(0, 0, X - 2.5 * p, H); }
    if (sin(t * 7.3) + sin(t * 13.1) > 1.45 && X - 2 * p > 0) { ctx.fillStyle = 'rgba(255,170,80,0.2)'; ctx.fillRect(0, 0, X - 2 * p, H); }
  }
  function drawChaseEdge(st, type) {
    var left = view.x - (W * view.ax) / view.ppm, d = left - st.chaseX;
    if (!(d > 0 && d < 35)) return;
    var col = type === 'storm' ? mix(L.P.ground, '#6a3414', 0.5) : '#c22a1f', e = edgeCv[col];
    if (!e) {
      e = edgeCv[col] = mk(64, 4); var c = c2d(e);
      if (c) { var gr = c.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, rgba(col, 0.95)); gr.addColorStop(1, rgba(col, 0)); c.fillStyle = gr; c.fillRect(0, 0, 64, 4); }
    }
    ctx.globalAlpha = (1 - d / 35) * 0.75 * (0.75 + 0.25 * sin(clock * 5));
    ctx.drawImage(e, 0, 0, W * 0.24, H); ctx.globalAlpha = 1;
  }
  // colour grading + vignette per theme: [top tint, bottom tint, edge colour, edge strength]
  var GRADE = {
    isole: ['255,196,120,0.08', '110,130,200,0.10', '24,20,44', 0.5],
    tempesta: ['130,150,210,0.10', '20,24,52,0.22', '4,6,14', 0.72],
    arca: ['255,120,60,0.10', '70,24,10,0.18', '16,6,3', 0.68],
    coast: ['255,140,60,0.07', '0,70,90,0.12', '20,8,4', 0.55],
    city: ['255,150,70,0.08', '40,40,90,0.10', '20,8,4', 0.56],
    cliffs: ['255,170,90,0.06', '0,60,110,0.14', '12,10,14', 0.55],
    harbour: ['255,120,60,0.08', '0,80,90,0.16', '8,12,16', 0.58],
    temple: ['255,190,90,0.10', '110,50,10,0.10', '26,12,4', 0.55],
    desert: ['255,110,40,0.12', '120,40,0,0.12', '30,10,2', 0.6],
    night: ['40,60,150,0.14', '10,0,50,0.20', '2,3,12', 0.72],
    storm: ['170,90,30,0.16', '70,30,5,0.20', '24,10,2', 0.72],
    mine: ['255,170,80,0.06', '30,14,0,0.18', '4,3,2', 0.78],
    cave: ['60,200,255,0.06', '0,30,40,0.18', '1,4,6', 0.78],
    hypogeum: ['255,80,40,0.08', '60,0,0,0.18', '8,1,1', 0.8]
  };
  var vigCv = null, vigKey = '', hurtCv = null;
  function drawVignette(theme, own) {
    var G = own || GRADE[theme] || GRADE.coast;
    var own2 = calm() || !mod('paint', 'grade'), flat = !own2 && (onPhone() || gov.q > 0) && !!mod('paint', 'gradeFlat'), gw = (L && L.def.world) || 1, vk = theme + (L && L.under ? 'u' : '') + (L && L.night ? 'n' : '') + (own2 ? 'o' : flat ? 'f' + gw : '');
    if (!vigCv || vigKey !== vk) {
      var vw = min(1024, W), vh = max(8, round(vw * H / W)), c;
      if (!vigCv) vigCv = mk(vw, vh); else { vigCv.width = vw; vigCv.height = vh; }
      vigKey = vk; c = c2d(vigCv);
      if (c) {
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, vw, vh);
        var gr = c.createLinearGradient(0, 0, 0, vh);
        gr.addColorStop(0, 'rgba(' + G[0] + ')'); gr.addColorStop(0.5, 'rgba(34,14,30,0)'); gr.addColorStop(1, 'rgba(' + G[1] + ')');
        c.fillStyle = gr; c.fillRect(0, 0, vw, vh);
        c.save(); c.translate(vw / 2, vh / 2); c.scale(1, vh / vw);
        gr = c.createRadialGradient(0, 0, vw * 0.3, 0, 0, vw * 0.75);
        gr.addColorStop(0, 'rgba(' + G[2] + ',0)'); gr.addColorStop(1, 'rgba(' + G[2] + ',' + G[3] + ')');
        c.fillStyle = gr; c.fillRect(-vw, -vw, vw * 2, vw * 2); c.restore();
        // canvas weave and dry brush marks over the whole picture, heavier towards the edges
        for (var i = 0, dk = !!(L && (L.under || L.night)); i < (own2 ? 520 : 0); i++) {
          var vx = hash(i, 71) * vw, vy = hash(i, 72) * vh, ed = min(1, max(abs(vx / vw - 0.5), abs(vy / vh - 0.5)) * 2);
          c.fillStyle = i % 2 ? '#ffe9bd' : '#2a1022'; c.globalAlpha = (0.004 + 0.034 * ed * ed * ed) * (0.5 + hash(i, 73)) * (dk && i % 2 ? 0.2 : 1);
          bru(c, vx, vy, (hash(i, 74) - 0.5) * 0.7 + (i % 3 ? 0 : 1.2), vw * (0.03 + 0.09 * hash(i, 75)), vw * (0.004 + 0.012 * hash(i, 76)), i);
        }
        c.globalAlpha = own2 ? 0.016 : 0; c.fillStyle = '#2a1022'; for (i = 0; i < vw; i += 3) c.fillRect(i, 0, 1, vh); c.fillStyle = '#ffe9bd'; for (i = 0; i < vh; i += 3) c.fillRect(0, i, vw, 1);
        c.globalAlpha = 1;
        if (flat) try { RB.paint.gradeFlat(c, vw, vh, { world: gw, night: !!(L && L.night), strength: 0.7 }); } catch (x) { modErr('paint', 'gradeFlat', x); }     // phones: one picture instead of a full-screen overlay blend per frame
      }
    }
    ctx.drawImage(vigCv, 0, 0, W, H);
    var pt = own2 || flat ? null : mod('paint', 'grade');
    if (pt) { ctx.save(); try { pt.grade(ctx, W, H, { world: (L && L.def.world) || 1, night: !!(L && L.night), theme: theme, strength: 0.7 }); } catch (x) { modErr('paint', 'grade', x); } ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  }
  // red pulse at the screen edges when the bike is hit, heartbeat when it is nearly wrecked
  function drawHurt(st, dt) {
    var a = hurt * 0.85, c, gr, fr = st && st.hpMax ? st.hp / st.hpMax : 1;
    if (st && st.hpMax && !st.crashed && fr < 0.3) a = max(a, 0.45 + 0.25 * sin(clock * 6.5) + (0.3 - fr));     // heartbeat: nearly wrecked
    if (dt > 0) hurt = hurt > 0.01 ? hurt * Math.exp(-dt * 2.6) : 0;
    if (a < 0.02) return;
    if (!hurtCv) {
      hurtCv = mk(96, 54); c = c2d(hurtCv);
      if (c) {
        c.save(); c.translate(48, 27); c.scale(1, 54 / 96);
        gr = c.createRadialGradient(0, 0, 40, 0, 0, 64); gr.addColorStop(0, 'rgba(210,20,10,0)'); gr.addColorStop(0.55, 'rgba(210,20,10,0.25)'); gr.addColorStop(1, 'rgba(210,20,10,0.85)');
        c.fillStyle = gr; c.fillRect(-96, -96, 192, 192); c.restore();
      }
    }
    ctx.globalAlpha = min(1, a); ctx.drawImage(hurtCv, 0, 0, W, H); ctx.globalAlpha = 1;
  }
  // v6 FURIA TOTALE: a pulsing red wash with heavier edges (four cheap rects, no gradients)
  function drawFury() {
    if (furyK < 0.02) return;
    var pu = 0.5 + 0.5 * sin(clock * 9), e = max(4, min(W, H) * 0.06);
    ctx.fillStyle = '#ff2a10';
    ctx.globalAlpha = furyK * (0.05 + 0.05 * pu); ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = furyK * (0.14 + 0.12 * pu); ctx.fillRect(0, 0, W, e); ctx.fillRect(0, H - e, W, e); ctx.fillRect(0, e, e, H - 2 * e); ctx.fillRect(W - e, e, e, H - 2 * e);
    ctx.globalAlpha = 1;
  }
  // v6 emitters: upgraded exhaust pipes, Follia tyre sparks, the fury fire trail
  function emitV6(st, dt, vis) {
    if (dt <= 0 || st.crashed) return;
    if (bU && abs(st.speed || 0) > 1.5) {
      var lg = 0, li; for (li = 0; li < UPG_SLOTS.length; li++) if (ULX(UPG_SLOTS[li]) >= 15) { lg = 1; break; }
      if (lg) { acc.gold = (acc.gold || 0) + dt * 26; var ln = 0; while (acc.gold >= 1 && ln++ < 4) { acc.gold--; spawn(3, bikeW.ox - bikeW.ca * 0.7 + rnd(-0.15, 0.15), bikeW.oy - bikeW.sa * 0.7 + rnd(0.1, 0.9), (st.vx || 0) * 0.2 + rnd(-0.5, 0.5), rnd(-0.2, 0.8), rnd(0.4, 0.8), rnd(0.03, 0.06), Math.random() < 0.5 ? '#ffcf4a' : '#fff1c0', -0.3, 1.2, 0, true); } }
    }
    var ca = bikeW.ca, sa = bikeW.sa, bvx = st.vx || 0, bvy = st.vy || 0, thr = st.throttle || 0, spd = abs(st.speed || 0), n, k, px, py, wx, wy,
      w = st.wheels, w0 = w && w[0], w1 = w && w[1], uM = UL('motor'), uT = UL('tires'), dir = (st.speed || 0) < -0.3 ? -1 : 1, dry = st.outOfEnergy || (st.energy != null && st.energy <= 0);
    if (uM && nPipes && !dry && (thr > 0.3 || st.boosting || furyOn)) {
      acc.upg += dt * uM * 2.6 * (0.4 + thr); n = 0;
      while (acc.upg >= 1 && n++ < 6) {
        acc.upg--; k = (Math.random() * nPipes) | 0; px = pipeT[k * 2]; py = pipeT[k * 2 + 1];
        wx = bikeW.ox + px * ca - py * sa; wy = bikeW.oy + px * sa + py * ca;
        if (uM >= 6 || furyOn) spawn(2, wx, wy, bvx * 0.6 - ca * rnd(0.5, 2) - sa * rnd(0.5, 2), bvy * 0.6 + rnd(1, 3), rnd(0.15, 0.3), rnd(0.07, 0.11) + uM * 0.006, FLAME[(Math.random() * 4) | 0], -0.5, 2, 0.15, true);
        else spawn(0, wx, wy, bvx * 0.5 - ca * rnd(0.3, 1.5), bvy * 0.5 + rnd(0.6, 1.6), rnd(0.6, 1.0), rnd(0.05, 0.08), '#2a2624', -0.6, 1.5, 0.45, false, 0.4);
      }
    }
    if (uT >= 7 && spd > 4) {
      acc.usp += dt * (uT - 6) * 7; n = 0;
      while (acc.usp >= 1 && n++ < 4) {
        acc.usp--; var tw = (n & 1) ? w0 : w1;
        if (tw && tw.onGround) spawn(3, tw.x - dir * 0.1, tw.y - (tw.r || 0.35) + 0.03, -dir * rnd(2, 6) + bvx * 0.3, rnd(1, 4), rnd(0.15, 0.3), 0.028, uT >= 9 ? '#ff9ae8' : '#ffd98a', 12, 1, 0, true);
      }
    }
    if (furyK > 0.3 && w0) {
      acc.fury += dt * 55 * furyK; n = 0;
      while (acc.fury >= 1 && n++ < 8) {
        acc.fury--;
        if (n & 1) spawn(2, w0.x - dir * 0.2 + rnd(-0.1, 0.1), w0.y - (w0.r || 0.35) * 0.6, bvx * 0.15 + rnd(-0.8, 0.8), rnd(0.6, 2.4), rnd(0.3, 0.6), rnd(0.14, 0.26), FLAME[(Math.random() * 4) | 0], -1, 1.5, 0.35, true);
        else {
          wx = bikeW.ox + bExh[0] * ca - bExh[1] * sa; wy = bikeW.oy + bExh[0] * sa + bExh[1] * ca;
          spawn(2, wx, wy, bvx * 0.5 - ca * rnd(2, 5), bvy * 0.5 - sa * rnd(2, 5) + rnd(-0.4, 0.8), rnd(0.2, 0.4), rnd(0.1, 0.18), FLAME[(Math.random() * 4) | 0], -0.5, 2, 0.2, true);
        }
      }
      if (Math.random() < dt * 12) spawn(3, bikeW.ox + rnd(-0.6, 0.6), bikeW.oy + rnd(0, 1), bvx * 0.4 + rnd(-2, 2), rnd(1, 4), rnd(0.3, 0.6), 0.03, '#ffb347', 3, 0.5, 0, true);
    }
  }
  // radial speed lines around the bike for a heartbeat after a big trick / boss hit
  var impF = { t: -9, n: 9, col: '#62f1ff' };
  // one or two drawn frames for a heavy blow: the shared tool paints them over the finished picture; without it, ours behind the bike
  function askImpact(sh, col) {
    impF.t = clock; impF.col = col; impF.n = 0;
    var pt = mod('paint', 'impact');
    if (pt && mod('paint', 'impactFrame')) { impF.n = 9; pt.impact(sh >= 18 ? 'power' : sh >= 14 ? 'boom' : 'hit', { x: clamp(gp.x / W, 0.1, 0.9), y: clamp((gp.y - 0.4 * view.ppm) / H, 0.1, 0.9), color: col }); }
  }
  function calm() { var o = RB.save && RB.save.settings; return !!(o && (o.reducedMotion || o.lowFx || o.reducedEffects || o.effects === false)); }
  function impactFrame() {
    if (impF.n > 8 || impF.n > 1 && clock - impF.t > 0.09 || impF.t < 0) return;
    impF.n++;
    if (calm()) return;
    var cx = gp.x, cy = gp.y - 0.4 * view.ppm, k, i, a, rr, R0 = max(W, H), first = clock - impF.t < 0.045;
    ctx.globalAlpha = 0.62; ctx.fillStyle = first ? '#1d0b20' : '#3a1530'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 0.9;
    for (k = 0; k < 2; k++) {
      ctx.fillStyle = k ? '#fff4da' : impF.col; ctx.beginPath();
      for (i = 0; i < 26; i++) { a = i / 26 * TAU + hash(i, 3 + impF.n) * 0.12; rr = (i % 2 ? R0 * (0.13 + 0.42 * hash(i, 5 + impF.n)) : R0 * 0.075) * (k ? 0.74 : 1); ctx.lineTo(cx + cos(a) * rr, cy + sin(a) * rr * 0.82); }
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawImpact(dt) {
    if (impact < 0.03) { impact = 0; return; }
    var cx = gp.x, cy = gp.y - 0.5 * view.ppm, n = 22, i, a, r0, r1, m = max(W, H), sd = (clock * 3) | 0;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = impact * 0.55; ctx.strokeStyle = impactCol; ctx.lineWidth = max(1, 2.2 * DPR); ctx.lineCap = 'butt'; ctx.beginPath();
    for (i = 0; i < n; i++) {
      a = i / n * TAU + hash(i, sd) * 0.28; r0 = m * (0.14 + 0.2 * hash(i, 5) + (1 - impact) * 0.3); r1 = r0 + m * (0.08 + 0.24 * hash(i, 9));
      ctx.moveTo(cx + cos(a) * r0, cy + sin(a) * r0); ctx.lineTo(cx + cos(a) * r1, cy + sin(a) * r1);
    }
    ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineCap = 'round';
    if (dt > 0) impact *= Math.exp(-dt * 4.2);
  }

  // ------------------------------------------------------------------ wind
  var BACK_WIND = { base: -2.6, gust: 1.8, period: 7 };
  function updateWind(st, def, dt) {
    var wx = 0, wy = 0, d = def && def.wind, per, v, k;
    if (st && typeof st.wind === 'number' && isFinite(st.wind)) { wx = st.wind; wy = (typeof st.windY === 'number' && isFinite(st.windY)) ? st.windY : 0; }
    else if (d && typeof d === 'object') { per = +d.period || 6; wx = (+d.base || 0) + (+d.gust || 0) * (0.6 * sin(clock * TAU / per) + 0.4 * sin(clock * TAU / per * 2.7 + 1.3)); }
    // the island is never dead calm: below a breeze the visuals keep a gentle one (direction from the level seed)
    v = wx;
    if (abs(v) < 1.1) v = ((L && (L.seed & 1)) ? -1 : 1) * (1.1 + 0.5 * sin(clock * 0.37)) + wx;
    k = dt > 0 ? 1 - Math.exp(-dt * 4) : 1;
    wind.x += (wx - wind.x) * k; wind.y += (wy - wind.y) * k; wind.v += (v - wind.v) * k; wind.abs = abs(wind.v);
    if (dt > 0) spin += dt * (0.25 + wind.abs * 0.3) * (wind.v < 0 ? -1 : 1);
  }
  function emitWind(dt) {
    if (dt <= 0) return;
    var p = view.ppm, wx0 = view.x - (W * view.ax) / p, vw = W / p, vh = H / p, yTop = view.y + H * view.ay / p, n = 0, x, y, gy,
      rate = clamp((wind.abs - 1.3) * 3.4, 0, 26) * (L && L.stormy ? 1.5 : 1), col = L ? L.windCol : '#fff3d6', em = L ? L.ember : 0;
    acc.wind += dt * rate;
    while (acc.wind >= 1 && n++ < 5) {
      acc.wind--;
      x = wx0 + rnd(-0.1, 1.1) * vw; y = yTop - rnd(0.05, 0.95) * vh; gy = L ? groundY(x) : null;
      if (gy != null && y < gy + 0.15) y = gy + rnd(0.15, 2.5);
      spawn(7, x, y, wind.v * rnd(1.5, 2.6), wind.y * 1.5 + rnd(-0.4, 0.4), rnd(0.5, 1.0), 0.022, col, 0, 0, 0, false, rnd(0.25, 0.5));
    }
    if (em > 0) {
      acc.ember += dt * em; n = 0;
      while (acc.ember >= 1 && n++ < 3) {
        acc.ember--;
        x = wx0 + Math.random() * vw; gy = groundY(x); y = gy != null ? gy + rnd(0, 1.2) : view.y - rnd(0, 3);
        spawn(2, x, y, wind.v * 0.5 + rnd(-0.5, 0.5), rnd(0.8, 2.2), rnd(1.4, 2.8), rnd(0.025, 0.05), FLAME[(Math.random() * 3) | 0], -0.35, 0.3, 0, true, 0.9);
      }
    }
  }

  // ------------------------------------------------------------------ per-frame emitters
  var bikeW = { ox: 0, oy: 0, ca: 1, sa: 0, hw: 0.54 }, lastAng = 0;
  function inMud(x) {
    var ob = L && L.level && L.level.objects, i, o;
    if (!ob || !L.level._hasMud) { if (ob && L.level._hasMud == null) { L.level._hasMud = ob.some(function (q) { return q.type === 'surface' && q.kind === 'mud'; }); return inMud(x); } return false; }
    for (i = 0; i < ob.length; i++) { o = ob[i]; if (o.type === 'surface' && o.kind === 'mud' && abs(x - o.x) < o.w / 2) return true; }
    return false;
  }
  function emitFrame(st, dt, vis) {
    if (dt <= 0) return;
    var w = st.wheels, w0 = w && w[0], w1 = w && w[1], spd = abs(st.speed || 0), thr = st.throttle || 0, dir = (st.speed || 0) < -0.3 ? -1 : 1,
      ca = bikeW.ca, sa = bikeW.sa, ex = bikeW.ox + bExh[0] * ca - bExh[1] * sa, ey = bikeW.oy + bExh[0] * sa + bExh[1] * ca,
      bvx = (st.vx || 0), bvy = (st.vy || 0), m = vis.motor, n, rate;
    if (!st.crashed) {
      if (w0 && w0.onGround && (spd > 0.6 || thr > 0.3)) {
        acc.dust += dt * clamp(spd * 2.4 + thr * 9, 0, 42);
        while (acc.dust >= 1) { acc.dust--; spawn(0, w0.x - dir * 0.12, w0.y - (w0.r || 0.35) + 0.06, -dir * rnd(0.6, 2.4) + bvx * 0.15, rnd(0.4, 1.5), rnd(0.45, 0.9), rnd(0.08, 0.17), dustCol(), -0.35, 2.2, 0.5, false, 0.48); }
      }
      if (w0 && w0.onGround && (spd > 0.8 || thr > 0.3) && inMud(w0.x)) {
        acc.mud = (acc.mud || 0) + dt * clamp(spd * 3 + thr * 10, 0, 30);
        while (acc.mud >= 1) { acc.mud--; spawn(1, w0.x - dir * 0.2, w0.y - (w0.r || 0.35) + 0.1, -dir * rnd(1, 3.5) + bvx * 0.2, rnd(1.5, 4), rnd(0.4, 0.8), rnd(0.05, 0.11), Math.random() < 0.5 ? '#4a2f18' : '#6b4a2a', 12, 0.6); }
      }
      if (w1 && w1.onGround && spd > 4) {
        acc.dust2 += dt * clamp(spd, 0, 14);
        while (acc.dust2 >= 1) { acc.dust2--; spawn(0, w1.x - dir * 0.1, w1.y - (w1.r || 0.35) + 0.05, -dir * rnd(0.4, 1.6) + bvx * 0.15, rnd(0.3, 1), rnd(0.35, 0.7), rnd(0.06, 0.12), dustCol(), -0.3, 2.2, 0.4, false, 0.4); }
      }
      rate = 0;
      if (m === 'friction_dc') rate = thr > 0.3 ? 9 * thr : 0;
      else if (m === 'hub_electric') rate = thr > 0.2 ? 9 * thr : 0;
      else if (m === 'gokart_electric') rate = thr > 0.2 ? 12 * thr : 0;
      else if (m === 'twostroke') rate = 15 * (0.25 + thr);
      else if (m === 'vtwin') rate = 13 * (0.25 + thr);
      else if (m === 'jet') rate = thr > 0.05 ? 42 * thr : 3;
      else if (m === 'supercharged_v8') rate = 17 * (0.25 + thr);
      else if (m === 'rocket') rate = thr > 0.05 ? 46 * thr : 2;
      else if (m === 'cuore_ruggine') rate = 12 * (0.3 + thr);
      if (st.outOfEnergy || (st.energy != null && st.energy <= 0)) rate = 0;
      acc.exh += dt * rate; n = 0;
      while (acc.exh >= 1 && n++ < 8) {
        acc.exh--;
        if (m === 'friction_dc') spawn(3, ex, ey, bvx * 0.6 + rnd(-3, 1), bvy * 0.6 + rnd(1, 4), rnd(0.12, 0.28), 0.028, Math.random() < 0.3 ? CYAN : '#ffd98a', 10, 1, 0, true);
        else if (m === 'hub_electric') spawn(2, ex + rnd(-0.12, 0.12), ey + rnd(-0.12, 0.12), bvx * 0.8 + rnd(-0.5, 0.5), bvy * 0.8 + rnd(-0.3, 0.8), rnd(0.18, 0.32), rnd(0.04, 0.08), Math.random() < 0.5 ? CYAN : '#2a9bff', 0, 1, 0, true);
        else if (m === 'gokart_electric') {
          if (Math.random() < 0.5) spawn(3, ex, ey, bvx * 0.6 + rnd(-2, 3), bvy * 0.6 + rnd(0, 4), rnd(0.12, 0.25), 0.028, CYAN, 8, 1, 0, true);
          else spawn(2, ex + rnd(-0.1, 0.1), ey + rnd(-0.1, 0.1), bvx * 0.8, bvy * 0.8 + 0.5, rnd(0.2, 0.35), rnd(0.05, 0.09), '#2a9bff', 0, 1, 0, true);
        }
        else if (m === 'twostroke') spawn(0, ex, ey, bvx * 0.5 - ca * rnd(0.8, 2), bvy * 0.5 - sa * rnd(0.8, 2) + rnd(0.2, 0.8), rnd(0.7, 1.2), rnd(0.05, 0.09), '#8fa3c8', -0.6, 1.6, 0.45, false, 0.45);
        else if (m === 'cuore_ruggine') {
          if (Math.random() < 0.15 + thr * 0.2) spawn(2, ex, ey, bvx * 0.6 - ca * rnd(0.5, 2), bvy * 0.6 + rnd(0.5, 2), rnd(0.15, 0.3), rnd(0.05, 0.09), FLAME[(Math.random() * 4) | 0], -0.5, 2, 0.1, true);
          else spawn(0, ex, ey, bvx * 0.5 - ca * rnd(0.5, 2), bvy * 0.5 + rnd(0.6, 1.6), rnd(0.8, 1.3), rnd(0.07, 0.11), '#5a3a2a', -0.7, 1.5, 0.5, false, 0.42);
        }
        else if (m === 'vtwin') spawn(0, ex, ey + rnd(-0.05, 0.05), bvx * 0.5 - ca * rnd(1, 2.5), bvy * 0.5 - sa * rnd(1, 2.5) + rnd(0.2, 0.9), rnd(0.8, 1.3), rnd(0.07, 0.11), '#1e1b1a', -0.7, 1.5, 0.5, false, 0.4);
        else if (m === 'jet') {
          if (thr > 0.05) spawn(2, ex, ey + rnd(-0.03, 0.03), bvx - ca * rnd(5, 9), bvy - sa * rnd(5, 9) + rnd(-0.5, 0.5), rnd(0.18, 0.34), rnd(0.1, 0.17), FLAME[(Math.random() * 3) | 0], 0, 2, 0.1, true);
          else spawn(0, ex, ey, bvx * 0.5 - ca, bvy * 0.5 + 0.6, 0.8, 0.06, '#3a3632', -0.6, 1.5, 0.4, false, 0.4);
        }
        else if (m === 'supercharged_v8') {
          if (thr > 0.6 && Math.random() < 0.3) spawn(2, ex, ey, bvx * 0.7 - ca * rnd(1, 3), bvy * 0.7 + rnd(1.5, 3.5), rnd(0.12, 0.25), rnd(0.07, 0.12), FLAME[(Math.random() * 3) | 0], 0, 2, 0.1, true);
          else spawn(0, ex + rnd(-0.1, 0.12), ey, bvx * 0.5 - ca * rnd(0.5, 2), bvy * 0.5 + rnd(0.8, 1.8), rnd(0.8, 1.3), rnd(0.07, 0.12), '#1e1b1a', -0.8, 1.5, 0.55, false, 0.42);
        }
        else if (m === 'rocket') {
          if (thr > 0.05) {
            spawn(2, ex, ey + rnd(-0.04, 0.04), bvx - ca * rnd(6, 11), bvy - sa * rnd(6, 11) + rnd(-0.6, 0.6), rnd(0.2, 0.38), rnd(0.12, 0.2), FLAME[(Math.random() * 3) | 0], 0, 2, 0.12, true);
            if (Math.random() < 0.35) spawn(0, ex - ca * 0.5, ey - sa * 0.5, bvx * 0.3 - ca * rnd(1, 3), bvy * 0.3 - sa * rnd(1, 3) + 0.4, rnd(0.9, 1.5), rnd(0.1, 0.16), '#e6e0d4', -0.3, 1.2, 0.6, false, 0.35);
          } else spawn(0, ex, ey, bvx * 0.5 - ca, bvy * 0.5 + 0.6, 0.8, 0.06, '#cfc8ba', -0.6, 1.5, 0.4, false, 0.35);
        }
      }
      if (st.boosting) {
        var nit = vis.extra === 'nitro_tank', bx = bikeW.ox - (bikeW.hw + 0.15) * ca - 0.22 * sa, by = bikeW.oy - (bikeW.hw + 0.15) * sa + 0.22 * ca;
        acc.boost += dt * 46; n = 0;
        while (acc.boost >= 1 && n++ < 6) { acc.boost--; spawn(2, bx, by + rnd(-0.06, 0.06), bvx - ca * rnd(5, 9) + rnd(-0.6, 0.6), bvy - sa * rnd(5, 9) + rnd(-0.6, 0.6), rnd(0.22, 0.45), rnd(0.13, 0.22), (nit ? NITRO : FLAME)[(Math.random() * 4) | 0], -0.5, 2, 0.15, true); }
      }
      // damage you can see: motor smoke thickens with motor wear (and when the bike is nearly wrecked), a badly worn
      // motor coughs flames, a buckled rear wheel grinds sparks
      var wr = st.wear || null, wm = wr ? clamp(+wr.motor || 0, 0, 1) : 0, wwh = wr ? clamp(+wr.wheels || 0, 0, 1) : 0, hpf = st.hpMax ? st.hp / st.hpMax : 1,
        mxw = bikeW.ox + bMot[0] * ca - bMot[1] * sa, myw = bikeW.oy + bMot[0] * sa + bMot[1] * ca, smoke = (wm > 0.12 ? wm * 16 : 0) + (hpf < 0.35 ? 7 : 0);
      if (smoke > 0) {
        acc.hp += dt * smoke; n = 0;
        while (acc.hp >= 1 && n++ < 4) {
          acc.hp--;
          spawn(0, mxw + rnd(-0.08, 0.08), myw + 0.05, bvx * 0.4 + rnd(-0.4, 0.4) + wind.x * 0.3, bvy * 0.4 + rnd(0.8, 1.8), rnd(0.7, 1.3), rnd(0.07, 0.11) + wm * 0.06,
            wm > 0.6 || hpf < 0.2 ? '#141110' : '#3a3430', -0.8, 1.2, 0.55, false, 0.35 + wm * 0.3);
          if (Math.random() < 0.06 + wm * 0.2) fxSparks(mxw, myw, 1, '#ffb347');
        }
      }
      if (wm > 0.6 && thr > 0.5 && Math.random() < dt * 3) {
        for (n = 0; n < 4; n++) spawn(2, mxw, myw, bvx * 0.7 + rnd(-2, 2), bvy * 0.7 + rnd(0.5, 3), rnd(0.15, 0.3), rnd(0.08, 0.14), FLAME[(Math.random() * 4) | 0], -1, 2, 0.2, true);
        spawn(0, mxw, myw, bvx * 0.4 + rnd(-1, 1), bvy * 0.4 + rnd(1, 2), 1.0, 0.2, '#0f0d0c', -0.8, 1.2, 0.7, false, 0.6);
      }
      if (wwh > 0.5 && w0 && w0.onGround && spd > 5) {
        acc.grind += dt * (wwh - 0.4) * 22; n = 0;
        while (acc.grind >= 1 && n++ < 4) { acc.grind--; spawn(3, w0.x, w0.y - (w0.r || 0.35) + 0.03, -dir * rnd(2, 6) + bvx * 0.3, rnd(1, 4), rnd(0.15, 0.3), 0.028, '#ffd98a', 12, 1, 0, true); }
      }
      // flip trail: glowing ribbons off both wheels while the bike spins in the air (cyan = backflip, amber = frontflip)
      var da = (st.angle || 0) - lastAng, rr;
      if (da > PI) da -= TAU; else if (da < -PI) da += TAU;
      rr = da / dt;
      if (st.airborne && abs(rr) > 3.2 && abs(rr) < 40 && w0 && w1) {
        acc.trail += dt * 64; n = 0;
        while (acc.trail >= 1 && n++ < 6) {
          acc.trail--;
          var tw = (n & 1) ? w0 : w1;
          spawn(2, tw.x, tw.y, bvx * 0.08, bvy * 0.08, rnd(0.25, 0.45), 0.1, rr > 0 ? (n & 2 ? CYAN : '#eaffff') : (n & 2 ? '#ffb347' : '#ffe9a8'), 0, 1, -0.1, true, 0.8);
        }
      } else if (st.airborne && (st.airTime || 0) > 1.3 && Math.random() < dt * 14) spawn(3, bikeW.ox + rnd(-0.7, 0.7), bikeW.oy + rnd(-0.2, 0.9), bvx * 0.6, bvy * 0.6, 0.25, 0.03, '#ffffff', 0, 0, 0, true);
    }
    lastAng = st.angle || 0;
    if (st.chaseX != null && L.def.chase) {
      var cx = st.chaseX, left = view.x - (W * view.ax) / view.ppm, gy;
      if (cx > left - 6) {
        if (L.def.chase.type === 'storm') {
          acc.storm += dt * 16; n = 0;
          while (acc.storm >= 1 && n++ < 4) {
            acc.storm--;
            spawn(Math.random() < 0.45 ? 1 : 0, cx + rnd(-1, 2.5), view.y + rnd(-5, 7), rnd(5, 13), rnd(-1, 5), rnd(0.9, 1.7), rnd(0.07, 0.2),
              [mix(L.P.ground, '#3a1c0a', 0.5), L.P.groundTop, '#2b2420', '#7a3a1c'][(Math.random() * 4) | 0], 5, 0.25, 0.05, false, 0.7);
          }
        } else {
          acc.raid += dt * 22; n = 0;
          while (acc.raid >= 1 && n++ < 4) {
            acc.raid--;
            var rx = cx - 3 - ((Math.random() * 3) | 0) * 4.4; gy = groundY(rx);
            if (gy != null) spawn(0, rx, gy + 0.1, rnd(-3, -0.5), rnd(0.5, 2), rnd(0.6, 1.1), rnd(0.14, 0.26), dustCol(), -0.3, 2, 0.7, false, 0.5);
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------ main frame
  var simRec = { sim: null, wb: 1.08, h0: -0.25, cx: 0, hipRest: null };
  var gp = { x: 0, y: 0, angle: 0, wb: 1.08, r: 0.35, rear: [0, 0], front: [0, 0], wa: [0, 0], hipOff: null, torso: null, _h: [0, 0], _t: [0, 0],
    lean: 0, t: 0, throttle: 0, speed: 0, boosting: false, airborne: false, crashed: false, rider: true,
    vx: 0, vy: 0, wind: 0, windY: 0, wear: null, hpf: 1, fire: 0 };
  function fallbackVisual() {
    try { if (RB.game && RB.game.stats && RB.parts) { var s = RB.game.stats(); if (s && s.visual) return s.visual; } } catch (e) { /* parts not ready */ }
    return STARTER_VIS;
  }
  // the bike on the road: its own small canvas → plum shade strokes low down, warm strokes above, a thin bright rim on the
  // sun's side. lowQ (slow devices) draws it straight.
  var bkA = null, bkB = null, bkTex = null, lowQ = false;
  // the rider becomes a dark shape in front of the low sun (great leap) and inside the sandstorm
  function bikeShade() {
    var s = cur.session, st = s && s.sim && s.sim.state, q = s && s.setpiece, u; if (!st || mode !== 'play') return 0;
    if (st.leap && st.leap.s === 1 && q) { u = clamp(q.k, 0, 1); return 0.86 * clamp(u / 0.2, 0, 1) * clamp((1 - u) / 0.2, 0, 1); }
    return st.stormIn ? 0.5 * clamp(st.stormIn.k || 0, 0, 1) : 0;
  }
  var lastBike = null;
  function paintBike(vis, bp) {
    lastBike = [vis, bp];
    var p = view.ppm, w = ceil(7.4 * p), h = ceil(6.6 * p), ac, bc, x0 = bp.x, y0 = bp.y, ox, oy, d, tc2, i, k;
    if (lowQ || w > 1800 || h > 1600) { drawBike(ctx, vis, bp, p); return; }
    w = (w >> 5 << 5) + 32; h = (h >> 5 << 5) + 32;
    // the light edge only needs a window around rider and bike, not the room for flames and flags
    var rw = (ceil(4.4 * p) >> 5 << 5) + 32, rh = (ceil(3.8 * p) >> 5 << 5) + 32, rx, ry;
    if (!bkA) { bkA = mk(w, h); bkB = mk(rw, rh); }
    if (bkA.width < w || bkA.height < h || bkA.width > w * 1.7) { bkA.width = w; bkA.height = h; }
    if (bkB.width < rw || bkB.height < rh || bkB.width > rw * 1.7) { bkB.width = rw; bkB.height = rh; }
    w = bkA.width; h = bkA.height; ac = c2d(bkA); bc = c2d(bkB);
    if (!ac || !bc) { drawBike(ctx, vis, bp, p); return; }
    ox = round(x0 - w * 0.5); oy = round(y0 - h * 0.6);
    ac.setTransform(1, 0, 0, 1, 0, 0); ac.globalCompositeOperation = 'source-over'; ac.globalAlpha = 1; ac.clearRect(0, 0, w, h);
    bp.x = x0 - ox; bp.y = y0 - oy; drawBike(ac, vis, bp, p); bp.x = x0; bp.y = y0;
    if (!bkTex) {                      // brushed light and shade over the whole figure
      bkTex = mk(256, 256); tc2 = c2d(bkTex);
      if (tc2) for (i = 0; i < 150; i++) { k = i * 5; d = hash(k, 62); tc2.fillStyle = d < 0.52 ? '#ffe9bd' : '#4a2140'; tc2.globalAlpha = 0.1 + 0.13 * hash(k, 63); bru(tc2, hash(k, 61) * 256, d * 256, 0.9 + (hash(k, 64) - 0.5) * 0.7, 14 + 24 * hash(k, 65), 3 + 5 * hash(k, 66), k); }
    }
    // light, shade and storm tint first (they keep the outline): bkA is finished before bkB reads it, so the browser needs no second copy of it in every frame
    ac.setTransform(1, 0, 0, 1, 0, 0); ac.globalAlpha = 1; ac.globalCompositeOperation = 'source-atop'; ac.drawImage(bkTex, w * 0.5 - 1.6 * p, h * 0.6 - 1.9 * p, 3.2 * p, 2.7 * p);
    if ((k = bikeShade()) > 0.01) { ac.globalAlpha = k; ac.fillStyle = '#1e0c0e'; ac.fillRect(0, 0, w, h); ac.globalAlpha = 1; }
    d = max(1.2, p * 0.022); rw = bkB.width; rh = bkB.height; rx = round(w * 0.5 - rw * 0.5); ry = round(h * 0.6 - rh * 0.62);
    bc.setTransform(1, 0, 0, 1, 0, 0); bc.globalCompositeOperation = 'copy'; bc.globalAlpha = 1; bc.drawImage(bkA, -rx, -ry);
    bc.globalCompositeOperation = 'destination-out'; bc.drawImage(bkA, d - rx, d * 1.15 - ry);
    bc.globalCompositeOperation = 'source-in'; bc.fillStyle = rimCol(); bc.fillRect(0, 0, rw, rh);
    bkAt[0] = ox + rx; bkAt[1] = oy + ry; bkAt[2] = frameNo;
    ctx.drawImage(bkA, ox, oy); ctx.globalAlpha = 0.8 * (1 - 0.7 * tunnelK); ctx.drawImage(bkB, ox + rx, oy + ry); ctx.globalAlpha = 1;
  }
  function poseFromSim(sim, st, vis) {
    var ch = st.chassis || { x: st.x, y: st.y, angle: st.angle || 0 }, A = ch.angle || 0, ca = cos(A), sa = sin(A),
      w = st.wheels, w0 = w && w[0], w1 = w && w[1], l0x, l0y, l1x, l1y, dx, dy, r;
    if (w0 && w1) {
      dx = w0.x - ch.x; dy = w0.y - ch.y; l0x = dx * ca + dy * sa; l0y = -dx * sa + dy * ca;
      dx = w1.x - ch.x; dy = w1.y - ch.y; l1x = dx * ca + dy * sa; l1y = -dx * sa + dy * ca;
      r = w0.r || 0.35;
    } else { l0x = -0.54; l1x = 0.54; l0y = l1y = -0.25; r = 0.35; }
    if (simRec.sim !== sim) {
      simRec.sim = sim; simRec.wb = clamp(l1x - l0x, 0.7, 2.6); simRec.cx = (l0x + l1x) / 2;
      simRec.h0 = clamp((l0y + l1y) / 2, -0.9, 0.2); simRec.hipRest = null;
      if (!isFinite(simRec.wb + simRec.cx + simRec.h0)) { simRec.wb = FRAME_WB[vis.frame] || 1.08; simRec.cx = 0; simRec.h0 = -0.25; }
    }
    var cx = simRec.cx, h0 = simRec.h0;
    bikeW.ox = ch.x + cx * ca - h0 * sa; bikeW.oy = ch.y + cx * sa + h0 * ca; bikeW.ca = ca; bikeW.sa = sa; bikeW.hw = simRec.wb / 2;
    gp.x = sx(bikeW.ox); gp.y = sy(bikeW.oy); gp.angle = A; gp.wb = simRec.wb; gp.r = r;
    gp.rear[0] = l0x - cx; gp.rear[1] = l0y - h0; gp.front[0] = l1x - cx; gp.front[1] = l1y - h0;
    gp.wa[0] = (w0 && w0.angle) || 0; gp.wa[1] = (w1 && w1.angle) || 0;
    var rd = st.rider;
    if (rd && rd.hip && rd.head && isFinite(rd.hip.x + rd.hip.y + rd.head.x + rd.head.y)) {
      dx = rd.hip.x - ch.x; dy = rd.hip.y - ch.y;
      var hx = dx * ca + dy * sa, hy = -dx * sa + dy * ca;
      dx = rd.head.x - ch.x; dy = rd.head.y - ch.y;
      var ex = dx * ca + dy * sa, ey = -dx * sa + dy * ca, ln = rd.lean || 0;
      if (!simRec.hipRest) simRec.hipRest = [hx + 0.05 * ln, hy];
      gp._h[0] = clamp(hx - simRec.hipRest[0], -3, 3); gp._h[1] = clamp(hy - simRec.hipRest[1], -3, 3);
      gp._t[0] = ex - hx; gp._t[1] = ey - hy;
      gp.hipOff = gp._h; gp.torso = gp._t;
    } else { gp.hipOff = null; gp.torso = null; }
    gp.lean = (rd && rd.lean) || 0; gp.t = clock; gp.throttle = st.throttle || 0; gp.speed = st.speed || 0;
    gp.boosting = !!st.boosting; gp.airborne = !!st.airborne; gp.crashed = !!st.crashed; gp.rider = true;
    gp.vx = st.vx || 0; gp.vy = st.vy || 0; gp.wind = wind.x; gp.windY = wind.y;
    gp.wear = (st.wear && typeof st.wear === 'object') ? st.wear : null; gp.hpf = st.hpMax ? clamp(st.hp / st.hpMax, 0, 1) : 1;
    var fr = clamp(1 - (clock - fireT) / 0.18, 0, 1);
    if (fr < 1 && RB.input && RB.input.fire && !st.crashed && (vis.weapon === 'flamer_gun' || vis.weapon === 'tesla_coil')) fr = max(fr, 0.75);
    gp.fire = fr;
    gp.braking = !st.crashed && (!!st.braking || !!(RB.input && RB.input.brake));
    gp.grapple = !!(st.grapple && typeof st.grapple === 'object' && st.grapple.t > 0);
    return gp;
  }

  var L_at = 0;
  // quest objects on the road: RB.quests.draw(ctx, v), after the pickups and before the bike
  function drawQuests() {
    var q = mod('places', 'draw'); if (q) { ctx.save(); try { q.draw(ctx, V); } catch (x0) { modErr('places', 'draw', x0); } ctx.restore(); ctx.globalAlpha = 1; }
    q = mod('quests', 'draw'); if (!q) return;
    ctx.save();
    try { q.draw(ctx, V); } catch (x) { modErr('quests', 'draw', x); }
    ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  }
  function objects4(layer) {
    if (!mod('renderW4', 'objects')) return;
    var lv = L.level;
    if (!L.w4 && !lv.hammers && !lv.belts && !lv.timeZones) return;
    ctx.save(); call4('objects', ctx, V, layer); ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  }

  // the screen height under which only opaque ground is seen (H when a gap, an island or a missing tile lets the background through)
  function groundCut() {
    if (L.sky || L.level.leap || L.level.flight || cineS.on) return H;
    var p = view.ppm, x0 = view.x - (W * view.ax + view.ox) / p, n = 36, i, y, lo = -Infinity, hk = mod('renderPlaces', 'hangKind') ? RB.renderPlaces.hangKind(L.def) : '';
    if (hk === 'r' || hk === 'h') return H;
    for (i = floor((x0 - 0.5) / TILE); i <= floor((x0 + W / p + 0.5) / TILE); i++) if (!L.tiles[i] || L.tiles[i].empty) return H;
    for (i = 0; i <= n; i++) { y = groundY(x0 + W / p * i / n); if (y == null) return H; y = sy(y); if (y > lo) lo = y; }
    return min(H, ceil(lo + 0.5 * p));
  }

  function draw(session, dt) {
    if (!ctx || !session || !session.sim || !session.sim.state) return;
    var t0 = nowMs(); govern(t0, dt > 0 && !session.over);
    drawRide(session, dt);
    gov.cpu = nowMs() - t0;
  }
  function drawRide(session, dt) {
    checkSize(); artTick();
    if (W < 2 || H < 2) return;
    var sim = session.sim, st = sim.state, level = session.level || {};
    dt = (dt > 0 && isFinite(dt)) ? min(dt, 0.1) : 0;
    frameDt = dt;
    flushSprites();
    if (mode !== 'play') { mode = 'play'; resetFx(); view.init = false; dropTiles(); L = null; }
    if (!L || L.level !== level) { govRide(); setLevel(level); if (!(cineS.on && cineS.t === 0)) cineS.on = false; L_at = frameNo; view.init = false; resetFx(); simRec.sim = null; rotateHint(); }
    cur.session = session; cur.sim = sim; cur.level = level; cur.stats = session.stats || null;
    if (L.warm !== null) warmUp();
    tickSlow();
    var vis = normVis((session.stats && session.stats.visual) || fallbackVisual());
    clock += dt; frameNo++;
    portrait = H > W * 1.05;
    updateWind(st, L.def, dt);
    updateCamera(st, dt);
    var wst = weatherStorm();
    bolt.on = L.stormy && !wst;
    if (wst) bolt.f = max(0, +wst.flash || 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    var bandF = portrait ? 0.06 : 0.1, ayS = portrait ? 0.5 : 0.6, S = getScene(L.def, ayS + (portrait ? 0.05 : 0.108) - bandF, bandF);   // painted once for the riding camera; a moving camera only shifts it
    var sunK = V.sun = sunLeft(); bgEase = S.ease || 0; bgHz = S.hz;
    fillView(st, dt);
    V.hz = S.hz; V.band = S.band; V.camX = view.x; V.ppmRef = W / (portrait ? 10 : 15); V.vshift = clamp((view.y - (level.startY || 0)) * view.ppm * 0.25 + (view.ay - ayS) * H, -H * 0.6, H * 0.6); V.sunX = S.sunX; V.sunY = S.sunY;
    // nothing behind the solid ground is painted: the far layers, the shafts and the weather behind stop at the lowest visible road
    var cutY = groundCut(), cut = cutY < H - 24; if (cut) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, cutY); ctx.clip(); }
    ctx.save(); var bd4 = L.w4 ? call4('backdrop', ctx, V) : false; ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (!bd4) drawScene(S, V.camX, V.ppmRef, V.vshift);
    if (S.rays && !bd4 && sunK > 0.03 && !lowQ) {
      // god rays from the low sun, breathing slowly
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.55 + 0.3 * sin(clock * 0.35)) * sunK;
      ctx.drawImage(S.rays, sin(clock * 0.11) * W * 0.012, 0, W, H);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    drawWeather('back');
    if (cut) ctx.restore();
    leapPart('sky');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (st.stormIn && st.chaseX != null && S.dust) drawStorm(st, S.dust, 'far');
    drawTunnels();
    drawObjects(sim, 0);
    drawProps(st, dt);
    if (RB.setpiece && RB.setpiece.back) RB.setpiece.back(ctx, { sx: sx, sy: sy, gy: groundY, p: view.ppm, W: W, H: H, t: clock, buggy: drawBuggy });      // the convoy beside the rider
    drawTerrain();
    leapPart('face');
    if (L.sky) { drawChainBridges(); drawCloudDeck(S); }
    if (L.theme === 'mine') drawRails();
    if (L.under) drawDark(L.theme);
    else if (L.theme === 'tempesta') drawDark('tempesta');
    if (level.gravityZones && level.gravityZones.length) drawGravityZones(level.gravityZones);
    drawTorches(dt);
    drawObjects(sim, 1);
    objects4('back');
    drawQuests();
    drawRocks(sim, dt);
    updateAtmo(dt); drawAtmo();
    var chase = st.chaseX != null && L.def.chase ? (L.def.chase.type === 'storm' ? 'storm' : 'raiders') : null;
    if (chase === 'raiders') drawRaiders(st);
    if (chase === 'storm') drawStorm(st, S.dust, 'back');
    drawEnemies(session);
    var sf = session.fury;
    furyOn = !st.crashed && (!!st.fury || !!(sf && typeof sf === 'object' && sf.active));
    if (dt > 0) furyK += ((furyOn ? 1 : 0) - furyK) * (1 - Math.exp(-dt * (furyOn ? 6 : 3)));
    if (!isFinite(furyK)) furyK = 0;
    var bp = poseFromSim(sim, st, vis), sts = session.stats;
    bp.upgrades = sts && sts.upgrades && typeof sts.upgrades === 'object' ? sts.upgrades : null;
    bp.colors = sts && sts.colors && typeof sts.colors === 'object' ? sts.colors : null;
    bp.fury = furyOn;
    bp.cat = RB.skills && RB.skills.ride && RB.skills.ride.cat && !st.crashed ? RB.skills.ride.cat : null;
    if (furyK > 0.02) addLight(bikeW.ox, bikeW.oy + 0.5, 2.4 + 0.4 * sin(clock * 11), 0.55 * furyK, 3);
    impactFrame();
    paintBike(vis, bp);
    if (st.grapple) drawGrapple(st);
    objects4('front');
    if (L.sand) drawSand();
    emitFrame(st, dt, vis);
    emitV6(st, dt, vis);
    emitWind(dt);
    updateParticles(dt);
    drawParticles();
    if (L.rain && !(mod('renderWeather', 'raining') && RB.renderWeather.raining())) drawRain();
    drawWeather('front');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (typeof level.waterY === 'number') { drawWater(level.waterY); drawSunk(level.waterY, st, vis, bp); }
    if (chase === 'storm') drawStorm(st, S.dust, 'front');
    // inside a tunnel the daylight goes; torches and fires then punch warm pools into the dark
    var tk = inTunnel(st.x) ? 1 : 0;
    tunnelK += (tk - tunnelK) * (dt > 0 ? 1 - Math.exp(-dt * 4) : 0);
    if (tunnelK > 0.02) { ctx.globalAlpha = tunnelK * 0.24; ctx.fillStyle = '#060302'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    drawLights();
    drawFore();
    leapPart('front');
    drawTexts();
    if (chase) drawChaseEdge(st, chase);
    drawVignette(L.w4 && L.w4.grade ? L.def.theme : S.theme, L.w4 && L.w4.grade);
    drawHurt(st, dt);
    drawImpact(dt);
    drawFury();
    if (bolt.f > 0.02 && !wst) { ctx.globalAlpha = bolt.f * 0.34; ctx.fillStyle = '#cfe1ff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; bolt.f = dt > 0 ? bolt.f * Math.exp(-dt * 8) : bolt.f; }
    if (flash > 0.01) { ctx.globalAlpha = min(1, flash * 0.5); ctx.fillStyle = 'rgb(' + flashCol + ')'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; flash = dt > 0 ? flash * Math.exp(-dt * 7) : flash; }
    else if (flashCol !== '255,214,150') flashCol = '255,214,150';
    var pim = mod('paint', 'impactFrame'); if (pim) { pim.impactFrame(ctx, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    cineBars();
  }

  // ------------------------------------------------------------------ attract backdrop (menus)
  var BACK_DEF = { id: '__attract', theme: 'coast', seed: 1565,
    palette: { skyTop: '#27305e', skyBottom: '#f28f4b', sun: '#ffd98a', far: '#b0705a', mid: '#c98f55', ground: '#d8a24a', groundTop: '#f6d98a', rock: '#8a623a', sea: '#1c9aa6' } };
  var BACK_DECO = ['prickly_pear', 'lamp', 'palm', 'cart', 'prickly_pear', 'luzzu', 'palm', 'statue', 'lamp', 'cactus', 'wreck', 'skull_rock'];
  var bd = { x: 0, pose: { x: 0, y: 0, angle: 0, wb: 1.08, r: 0.35, wa: [0, 0], lean: 0, t: 0, throttle: 0.6, speed: 5.4, rider: true }, px: [], py: [] };
  function roadY(x) { return 0.55 * sin(x * 0.09) + 0.3 * sin(x * 0.23 + 1.3) + 0.1 * sin(x * 0.61 + 0.4); }
  function drawBackdrop(dt) {
    if (!ctx) return;
    govern(nowMs(), false);
    checkSize(); artTick();
    if (W < 2 || H < 2) return;
    dt = (dt > 0 && isFinite(dt)) ? min(dt, 0.1) : 0;
    flushSprites();
    tickSlow();
    if (mode !== 'backdrop') { mode = 'backdrop'; tickSlow(); resetFx(); dropTiles(); L = null; resetSprites(true); cur.session = cur.sim = cur.level = cur.stats = null; }
    frameDt = dt; bolt.on = false;
    clock += dt; frameNo++; bd.x += dt * 5.4;
    updateWind(null, BACK_WIND, dt);
    portrait = H > W * 1.05;
    var P = palOf(BACK_DEF), p, i, n = 0, x, m, step = 22 * DPR;
    view.ax = portrait ? 0.42 : 0.36; view.ay = portrait ? 0.87 : 0.832; view.ppm = p = W / (portrait ? 10.5 : 17);
    view.x = bd.x; view.y = 0.88 * roadY(bd.x); view.ox = view.oy = 0; view.init = false;   // the view goes along with the road, so the signs of the title never hide the rider
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    var S = getScene(BACK_DEF, view.ay - 0.13, 0.12);
    drawScene(S, bd.x, p, 0);
    if (S.rays) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.3 * sin(clock * 0.35);
      ctx.drawImage(S.rays, sin(clock * 0.11) * W * 0.012, 0, W, H);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var wx0 = bd.x - (W * view.ax) / p - 6, wx1 = wx0 + W / p + 12;
    for (m = floor(wx0 / 8.5); m * 8.5 < wx1; m++) {
      if (hash(m, 77) > 0.78) continue;
      var kind = BACK_DECO[(hash(m, 78) * BACK_DECO.length) | 0];
      x = m * 8.5 + hash(m, 79) * 4.5;
      // grounded like in a ride: boats / carts / wrecks tilt with the road, the rest sinks to its lowest point
      var dg = DGND[kind] || DGND.prickly_pear, ya = roadY(x - dg[0]), yb = roadY(x + dg[0]), yr = dg[1] === 1 ? atan2(yb - ya, 2 * dg[0]) : 0,
        yb0 = (dg[1] === 1 ? min(roadY(x), (ya + yb) / 2) : min(ya, yb, roadY(x))) - 0.06;
      if (kind === 'palm') {
        var ds = decoSprite(kind, m & 7), shr = clamp(wind.v * 0.022, -0.32, 0.32) + sin(clock * 2 + x) * 0.02;
        if (ds.ok) { ctx.save(); ctx.translate(sx(x), sy(yb0)); ctx.transform(1, 0, -shr, 1, 0, 0); if (m & 1) ctx.scale(-1, 1); ctx.drawImage(ds.cv, -ds.ax * p, -(ds.h - ds.ay) * p, ds.w * p, ds.h * p); ctx.restore(); }
      } else drawSprite(decoSprite(kind, m & 7), x, yb0, yr, FLIPPABLE[kind] && (m & 1));
      if (hash(m, 81) < 0.3) drawBanner(x + 3.6, roadY(x + 3.6) - 0.05, 3.4, m & 3);
    }
    // road: live limestone strip
    for (x = -step; x <= W + step; x += step, n++) { bd.px[n] = x; bd.py[n] = sy(roadY(view.x + (x - W * view.ax) / p)); }
    function poly(dy, col) {
      ctx.beginPath(); ctx.moveTo(bd.px[0], H + 2);
      for (i = 0; i < n; i++) ctx.lineTo(bd.px[i], bd.py[i] + dy);
      ctx.lineTo(bd.px[n - 1], H + 2); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    }
    function line(dy, lw, col) {
      ctx.beginPath();
      for (i = 0; i < n; i++) { if (i === 0) ctx.moveTo(bd.px[i], bd.py[i] + dy); else ctx.lineTo(bd.px[i], bd.py[i] + dy); }
      ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
    }
    poly(0, P.ground); poly(1.5 * p, mix(P.ground, P.rock, 0.42)); poly(3.3 * p, mix(mix(P.ground, P.rock, 0.5), '#1a0c05', 0.45));
    for (i = 1; i < 7; i++) line(i * 0.48 * p, max(1, 0.04 * p), 'rgba(64,30,10,0.17)');
    line(0.3 * p, 0.34 * p, 'rgba(34,14,30,0.1)'); line(0.1 * p, 0.2 * p, P.groundTop); line(0.03 * p, 0.06 * p, shade(P.groundTop, 0.4));
    for (m = floor(wx0 / 2.3); m * 2.3 < wx1; m++) {
      x = m * 2.3 + hash(m, 5) * 1.6;
      ctx.fillStyle = 'rgba(64,30,10,0.16)'; ctx.fillRect(sx(x), sy(roadY(x) - 0.5 - hash(m, 9) * 2.2), max(1, 0.035 * p), 0.48 * p);
    }
    // the starter bike cruising along
    var r = 0.35, wb = 1.08, xr = bd.x - wb / 2, xf = bd.x + wb / 2, yr = roadY(xr) + r, yf = roadY(xf) + r, A = atan2(yf - yr, wb), po = bd.pose;
    po.x = sx(bd.x); po.y = sy((yr + yf) / 2 + abs(sin(clock * 7.3)) * 0.012); po.angle = A; po.wa[0] = po.wa[1] = -bd.x / r; po.t = clock;
    po.lean = sin(clock * 0.7) * 0.25; po.wind = wind.x;
    drawBike(ctx, STARTER_VIS, po, p);
    if (dt > 0) {
      acc.dust += dt * 13;
      while (acc.dust >= 1) { acc.dust--; spawn(0, xr - 0.1, yr - r + 0.06, rnd(-2.2, -0.5), rnd(0.3, 1.3), rnd(0.5, 1.0), rnd(0.08, 0.16), mix(P.groundTop, '#ffffff', 0.15), -0.3, 2, 0.5, false, 0.45); }
      acc.exh += dt * 4;
      while (acc.exh >= 1) { acc.exh--; spawn(3, bd.x + bExh[0] * cos(A) - bExh[1] * sin(A), (yr + yf) / 2 + bExh[0] * sin(A) + bExh[1] * cos(A), rnd(-2, 1), rnd(1, 3), rnd(0.12, 0.25), 0.028, '#ffd98a', 10, 1, 0, true); }
    }
    emitWind(dt);
    updateParticles(dt); drawParticles();
    nLights = 0;
    drawVignette('coast');
    ctx.fillStyle = 'rgba(14,7,4,0.22)'; ctx.fillRect(0, 0, W, H);
  }

  // ------------------------------------------------------------------ garage preview
  var pv = { key: '', bg: null, a: null, b: null };
  // the garage: an old limestone workshop. Low sun through a high window on the left, dust in the light, tools as dark
  // shapes on the wall, sand on the floor. The upper left stays calm (label), the bottom 22 css px are covered by a sill.
  function paintBay(c, w, h) {
    var i, k, fy = h * 0.8, cx = w * 0.5, u = max(1, min(w, h) / 220), hf = h * 0.66, col, x, y, gr;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.fillStyle = '#3b2420'; c.fillRect(0, 0, w, h);
    // wall: umber planes, warmer where the sun falls, plum in the corners
    for (i = 0; i < 420; i++) {
      k = i * 3; x = hash(k, 1) * w; y = hash(k, 2) * hf * 1.02; var lt = clamp(1 - abs((x / w - 0.2) - (y / hf) * 0.5) * 2.6, 0, 1) * (y / hf > 0.12 ? 1 : 0.4);
      col = hash(k, 3) < 0.25 ? '#4a2a34' : hash(k, 3) < 0.6 ? '#4d3024' : '#5e3c28'; col = mix(col, '#c98442', round(lt * 6) / 6 * 0.5); if (x > w * 0.72 || y < h * 0.12) col = mix(col, '#24141f', 0.5);
      c.fillStyle = col; c.globalAlpha = 0.5; bru(c, x, y, (hash(k, 4) - 0.5) * 0.7, u * (18 + 40 * hash(k, 5)), u * (5 + 10 * hash(k, 6)), k);
    }
    c.globalAlpha = 1;
    // hewn stone joints, broken
    for (i = 0; i < 60; i++) { k = i * 7 + 400; y = (1 + (hash(k, 1) * 7 | 0)) * hf / 8; x = hash(k, 2) * w; c.fillStyle = i % 3 ? 'rgba(28,14,24,0.42)' : 'rgba(255,214,150,0.12)'; bru(c, x, y + (i % 3 ? 0 : 1.6 * u), 0, u * (20 + 34 * hash(k, 3)), u * 1.6, k); if (i % 3 === 0) { c.fillStyle = 'rgba(28,14,24,0.4)'; bru(c, x, y, PI / 2, hf / 8, u * 1.5, k + 1); } }
    // window high on the left edge with the low sun in it
    c.fillStyle = '#1d1019'; c.fillRect(-2, h * 0.17, w * 0.085, h * 0.2); c.fillStyle = '#ffe2a0'; c.fillRect(-2, h * 0.185, w * 0.073, h * 0.17); c.fillStyle = '#fff6da'; bru(c, 0, h * 0.27, -0.2, w * 0.07, h * 0.08, 3);
    c.fillStyle = '#1d1019'; c.fillRect(w * 0.032, h * 0.18, 2.4 * u, h * 0.18); c.fillRect(0, h * 0.265, w * 0.075, 2.2 * u); c.fillStyle = '#7a4c2c'; c.fillRect(-2, h * 0.368, w * 0.1, 4 * u);
    // shelf and board with tool silhouettes (right and middle), each with one edge of light
    function dark(fn) { c.save(); c.translate(1.4 * u, -1.1 * u); c.fillStyle = c.strokeStyle = 'rgba(232,160,92,0.5)'; fn(); c.restore(); c.fillStyle = c.strokeStyle = '#24141f'; fn(); }
    dark(function () { c.beginPath(); c.moveTo(w * 0.62, h * 0.335); c.lineTo(w * 1.01, h * 0.328); c.lineTo(w * 1.01, h * 0.352); c.lineTo(w * 0.622, h * 0.356); c.fill(); });
    dark(function () {
      c.lineWidth = 4 * u; c.beginPath(); c.moveTo(w * 0.7, h * 0.4); c.lineTo(w * 0.695, h * 0.55); c.stroke(); c.beginPath(); c.arc(w * 0.7, h * 0.395, 5 * u, 0.9, PI * 2 - 0.2); c.stroke();                         // spanner
      c.lineWidth = 3.4 * u; c.beginPath(); c.moveTo(w * 0.77, h * 0.42); c.lineTo(w * 0.775, h * 0.56); c.stroke(); c.fillRect(w * 0.77 - 9 * u, h * 0.385, 19 * u, 9 * u);                                     // hammer
      c.beginPath(); c.moveTo(w * 0.83, h * 0.39); c.lineTo(w * 0.93, h * 0.4); c.lineTo(w * 0.925, h * 0.44); c.lineTo(w * 0.835, h * 0.415); c.fill(); c.lineWidth = 3 * u; c.beginPath(); c.arc(w * 0.945, h * 0.42, 6 * u, 0, TAU); c.stroke();   // saw
    });
    dark(function () { c.lineWidth = 3 * u; c.beginPath(); c.arc(w * 0.93, h * 0.235, 19 * u, 0, TAU); c.stroke(); c.lineWidth = u; for (var q = 0; q < 7; q++) { c.beginPath(); c.moveTo(w * 0.93, h * 0.235); c.lineTo(w * 0.93 + cos(q * 0.9) * 19 * u, h * 0.235 + sin(q * 0.9) * 19 * u); c.stroke(); } });      // an old wheel
    dark(function () { for (var q = 0; q < 6; q++) { var bw = u * (8 + 7 * hash(q, 8)), bh = u * (12 + 15 * hash(q, 9)), bx = w * 0.64 + q * u * 17; c.beginPath(); c.moveTo(bx, h * 0.333); c.lineTo(bx + bw * 0.05, h * 0.333 - bh); c.lineTo(bx + bw * 0.4, h * 0.333 - bh - 3 * u); c.lineTo(bx + bw, h * 0.333 - bh * 0.96); c.lineTo(bx + bw * 0.97, h * 0.333); c.fill(); if (bx > w * 0.84) break; } });
    // floor: worn boards under sand, light falling across it
    c.fillStyle = '#5a3826'; c.beginPath(); c.moveTo(0, hf); c.lineTo(w, hf - 2 * u); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    c.fillStyle = 'rgba(28,14,24,0.7)'; bru(c, -10, hf, 0, w * 1.1, 5 * u, 9);
    for (i = 0; i < 260; i++) {
      k = i * 5 + 900; x = hash(k, 1) * w * 1.1 - w * 0.05; y = hf + 3 * u + hash(k, 2) * (h - hf); var ll = clamp(1 - abs(x / w - 0.42) * 2, 0, 1);
      col = hash(k, 3) < 0.3 ? '#40242a' : hash(k, 3) < 0.6 ? '#74482c' : '#8f5c34'; col = mix(col, '#e8ab60', round(ll * 5) / 5 * 0.42); c.fillStyle = col; c.globalAlpha = 0.5; bru(c, x, y, (hash(k, 4) - 0.5) * 0.12, u * (24 + 50 * hash(k, 5)), u * (3 + 7 * (y - hf) / (h - hf) + 3 * hash(k, 6)), k);
    }
    c.globalAlpha = 1;
    for (i = 0; i < 2; i++) for (k = 0; k < 3; k++) {          // sand drifts in both corners
      c.fillStyle = k === 0 ? '#7d4c38' : k === 1 ? '#cf9652' : '#f0c882'; x = i ? w : 0; var d = i ? -1 : 1, q1 = 1 - k * 0.17;
      c.beginPath(); c.moveTo(x, hf - h * 0.075 * q1); c.quadraticCurveTo(x + d * w * 0.09 * q1, hf - h * 0.01, x + d * w * (i ? 0.3 : 0.24) * q1, hf + h * 0.06 - k * u * 2); if (k < 2) { c.lineTo(x + d * w * 0.1, hf + h * 0.1); c.lineTo(x, hf + h * 0.11); } else c.quadraticCurveTo(x + d * w * 0.08, hf + h * 0.012, x, hf - h * 0.035); c.closePath(); c.fill();
    }
    // the shaft of sun with drawn edges
    c.globalCompositeOperation = 'lighter';
    for (i = 0; i < 4; i++) { gr = c.createLinearGradient(0, h * 0.2, w * 0.7, fy); gr.addColorStop(0, 'rgba(255,196,110,0.16)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); c.fillStyle = gr; c.beginPath(); c.moveTo(0, h * (0.185 + i * 0.043)); c.lineTo(0, h * (0.215 + i * 0.043)); c.lineTo(w * (0.5 - i * 0.03), h * (0.96 + i * 0.01)); c.lineTo(w * (0.8 - i * 0.13), h * (0.84 + i * 0.04)); c.closePath(); c.fill(); }
    c.globalCompositeOperation = 'source-over';
    // low stand: a round slab of old timber with an iron band, cool shadow to the right
    c.fillStyle = 'rgba(38,20,48,0.62)'; c.beginPath(); c.ellipse(cx + 12 * u, fy + 8 * u, w * 0.42, h * 0.075, 0, 0, TAU); c.fill();
    c.fillStyle = '#2c1a20'; c.beginPath(); c.ellipse(cx, fy + 6 * u, w * 0.37, h * 0.062, 0, 0, TAU); c.fill();
    c.fillStyle = '#8a5a36'; c.beginPath(); c.ellipse(cx, fy, w * 0.37, h * 0.06, 0, 0, TAU); c.fill();
    c.save(); c.clip(); for (i = 0; i < 90; i++) { k = i * 5 + 1500; x = cx + (hash(k, 1) - 0.6) * w * 0.8; c.fillStyle = hash(k, 3) < 0.35 ? '#5f3a34' : hash(k, 3) < 0.7 ? '#a56f40' : '#d99c58'; c.globalAlpha = x > cx + w * 0.08 && hash(k, 3) > 0.7 ? 0.15 : 0.5; bru(c, x, fy + (hash(k, 2) - 0.5) * h * 0.12, 0, u * (26 + 40 * hash(k, 5)), u * 3.4, k); } c.globalAlpha = 1;
    c.fillStyle = 'rgba(38,20,48,0.4)'; for (i = 0; i < 5; i++) bru(c, cx - w * 0.4, fy - h * 0.04 + i * h * 0.021, 0, w * 0.85, u * 1.2, i); c.restore();
    c.strokeStyle = '#3a2630'; c.lineWidth = 2.4 * u; c.beginPath(); c.ellipse(cx, fy, w * 0.37, h * 0.06, 0, 0, TAU); c.stroke(); c.strokeStyle = 'rgba(255,214,150,0.7)'; c.lineWidth = 1.3 * u; c.beginPath(); c.ellipse(cx, fy - 0.6 * u, w * 0.37, h * 0.06, 0, PI * 0.95, PI * 1.55); c.stroke();
  }
  function statsFor(loadout) {
    try { if (RB.parts && RB.parts.computeStats && loadout) return RB.parts.computeStats(loadout) || null; } catch (e) { /* fall through */ }
    return null;
  }
  var PV_BIG = { clockwork_steed: 1, time_frame: 1, luzzu_boat: 1, cattedrale_festa: 1, drago_chopper: 1, monociclo: 1, talpa_drill: 1, draisina_ghost: 1, jet_wing: 1, hover_frame: 1 };
  var pvPose = { x: 0, y: 0, angle: 0, wb: 1.08, r: 0.35, wa: [0, 0], t: 0, throttle: 0, speed: 0, rider: false, wear: null };
  function drawBikePreview(canvas, loadout, t) {
    if (!canvas || !canvas.getContext) return;
    var dpr = min(2, root.devicePixelRatio || 1),
      w = max(2, round((canvas.clientWidth || (canvas.width / dpr) || 320) * dpr)), h = max(2, round((canvas.clientHeight || (canvas.height / dpr) || 200) * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    var c = c2d(canvas); if (!c) return;
    var tt = (typeof t === 'number' && isFinite(t)) ? t : nowSec(), key = w + 'x' + h, bc;
    if (pv.key !== key || !pv.bg) {
      pv.key = key; pv.bg = mk(w, h); pv.a = mk(w, h); pv.b = mk(w, h);
      bc = c2d(pv.bg); if (bc) paintBay(bc, w, h);
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.drawImage(pv.bg, 0, 0);
    var stats = statsFor(loadout), vis = normVis(stats && stats.visual), r = clamp((stats && stats.wheelRadius) || 0.35, 0.2, 0.7),
      wb = max(FRAME_WB[vis.frame] || 1.08, 2 * r + 0.22), huge = vis.frame === 'corsaro_rig' || vis.frame === 'veliero_sail' || vis.frame === 'elefante_exo' || vis.frame === 'biplane_frame' || vis.frame === 'clockwork_steed' || vis.weapon === 'siege_ballista' || vis.weapon === 'clock_hands' || vis.extra === 'glider' || vis.motor === 'propeller_motor',
      big = huge || PV_BIG[vis.frame] || vis.weapon === 'saw_blades' || vis.weapon === 'red_pen' || vis.weapon === 'prism_laser' || vis.frame === 'warrig_frame' || vis.frame === 'chopper_scrap' || vis.frame === 'knight_frame' || vis.frame === 'raider_frame' || vis.weapon === 'ram_spikes',
      sc = min(w / (wb + 2 * r + (huge ? 1.5 : big ? 1.15 : 0.85)), h / (huge ? 2.6 : big ? 2.25 : 1.95)), fy = h * 0.8, cx = w * 0.5, u = max(1, min(w, h) / 220),
      bob = sin(tt * 1.7) * 0.035, ac = c2d(pv.a), bcx = c2d(pv.b);
    // plinth pulse + shadow
    c.fillStyle = 'rgba(38,20,48,0.55)'; c.beginPath(); c.ellipse(cx, fy, sc * (wb / 2 + r) * (1 - bob * 2), h * 0.022, 0, 0, TAU); c.fill();
    pvPose.x = cx + 0.04 * sc; pvPose.y = fy - (r + 0.14 + bob) * sc; pvPose.angle = sin(tt * 0.9) * 0.022; pvPose.wb = wb; pvPose.r = r;
    pvPose.wa[0] = pvPose.wa[1] = -tt * 0.9; pvPose.t = tt; pvPose.throttle = 0.12; pvPose.rider = false;
    pvPose.upgrades = stats && stats.upgrades && typeof stats.upgrades === 'object' ? stats.upgrades : null;
    pvPose.colors = stats && stats.colors && typeof stats.colors === 'object' ? stats.colors : null;
    pvPose.wear = (RB.save && RB.save.wear && typeof RB.save.wear === 'object') ? RB.save.wear : null;   // the garage shows the bike as battered as it is
    if (ac && bcx) {
      ac.setTransform(1, 0, 0, 1, 0, 0); ac.clearRect(0, 0, w, h);
      drawBike(ac, vis, pvPose, sc);
      // rim light: tinted silhouettes offset behind the bike
      bcx.setTransform(1, 0, 0, 1, 0, 0); bcx.globalCompositeOperation = 'source-over'; bcx.clearRect(0, 0, w, h); bcx.drawImage(pv.a, 0, 0);
      bcx.globalCompositeOperation = 'source-in'; bcx.fillStyle = '#ffe0a0'; bcx.fillRect(0, 0, w, h);
      c.globalAlpha = 0.9; c.drawImage(pv.b, -1.2 * u, -1.3 * u);
      bcx.fillStyle = '#3f8a94'; bcx.fillRect(0, 0, w, h); bcx.globalCompositeOperation = 'source-over';
      c.globalAlpha = 0.45; c.drawImage(pv.b, 1.2 * u, 0.5 * u);
      c.globalAlpha = 1; c.drawImage(pv.a, 0, 0);
    } else drawBike(c, vis, pvPose, sc);
    // drifting dust motes in the lamp cone
    for (var i = 0; i < 7; i++) {
      var mx = cx + sin(tt * 0.3 + i * 2.4) * w * 0.3, my = ((hash(i, 3) + tt * (0.02 + hash(i, 5) * 0.03)) % 1) * fy;
      c.fillStyle = 'rgba(255,226,170,' + (0.22 + 0.16 * sin(tt + i)).toFixed(3) + ')'; c.fillRect(mx, fy - my, 1.5 * u, 1.5 * u);
    }
  }

  // ------------------------------------------------------------------ smooth ride: canvas size and automatic quality
  // W, H, DPR stay the same in every quality level: only the real canvas behind them gets smaller (RS), the context scales by itself.
  // So a level change costs one canvas, no picture is painted again, and nothing outside of this file notices (physics never does).
  // Levels: 0 full … 2 also thinner weather … 3 also no sun shafts, no foreground, rider without the light edge … 5.
  // The page address with #fps shows the numbers, #fps=3 holds level 3.
  var RSQ = [1, 0.86, 0.75, 0.67, 0.6, 0.52], QMAX = RSQ.length - 1, RS = 1, RX = 1, RY = 1, coarse = null, GKEY = 'ruggine_benzina_gfx';
  var gov = { q: 0, hold: -1, last: 0, n: 0, sum: 0, slow: 0, fast: 0, lo: 1e9, hi: 0, skip: 45, cap: 0, sharp: -1e9, trial: null, first: null, ride: 0, down: false, good: 0, need: 2, up: false, cpu: 0 };
  function onPhone() { if (coarse === null) { try { coarse = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches); } catch (e) { coarse = false; } } return coarse; }
  // canvas pixels per css pixel: 2 at most; a phone gets about 1.1 million pixels, a tablet 2.2 million
  function screenDpr(cw, chh) {
    var d = min(2, root.devicePixelRatio || 1), m;
    if (d > 1 && onPhone() && cw > 0 && chh > 0) { m = Math.sqrt((min(cw, chh) < 560 ? 1.1e6 : 2.2e6) / (cw * chh)); d = max(1, min(d, floor(m * 20) / 20)); }
    return d;
  }
  // every transform of the picture canvas goes through the scale of the quality level; reading it gives the unscaled one back
  function scaleCtx(c) {
    var set = c.setTransform, get = c.getTransform; if (!set || !get) return false;
    try {
      c.setTransform = function (a, b, cc, d, e, f) {
        if (a && typeof a === 'object') { f = a.f; e = a.e; d = a.d; cc = a.c; b = a.b; a = a.a; } else if (a === undefined) { a = d = 1; b = cc = e = f = 0; }
        if (RX === 1 && RY === 1) set.call(c, a, b, cc, d, e, f); else set.call(c, a * RX, b * RY, cc * RX, d * RY, e * RX, f * RY);
      };
      c.resetTransform = function () { c.setTransform(1, 0, 0, 1, 0, 0); };
      c.getTransform = function () { var m = get.call(c); if (RX !== 1 || RY !== 1) { m.a /= RX; m.c /= RX; m.e /= RX; m.b /= RY; m.d /= RY; m.f /= RY; } return m; };
    } catch (e) { return false; }
    return true;
  }
  var canScale = false;
  function sizeCanvas() {
    var k = canScale ? RSQ[gov.q] : 1, nw = max(2, round(W * k)), nh = max(2, round(H * k));
    if (cv.width !== nw) cv.width = nw; if (cv.height !== nh) cv.height = nh;
    cv.artW = W; cv.artH = H;                                    // for picture sizes: the same in every level
    RS = k; RX = nw / W; RY = nh / H; ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function setQ(q) { q = clamp(q | 0, 0, QMAX); if (q === gov.q) return; gov.q = q; lowQ = q >= 3; if (ctx && W > 1) sizeCanvas(); gov.skip = 14; govWin(); }
  function govWin() { gov.n = gov.sum = gov.slow = gov.fast = gov.hi = 0; gov.lo = 1e9; }
  function govSave() { try { root.localStorage.setItem(GKEY, JSON.stringify({ v: 1, q: gov.q, good: gov.good, need: gov.need })); } catch (e) { /* private mode */ } }
  function govLoad() {
    var o = null, m; try { o = JSON.parse(root.localStorage.getItem(GKEY) || 'null'); } catch (e) { o = null; }
    if (o && o.v === 1) { gov.q = clamp(o.q | 0, 0, QMAX); gov.good = clamp(o.good | 0, 0, 99); gov.need = clamp(o.need | 0, 2, 16); }
    m = /[#&]fps(?:=(\d))?/.exec((root.location && root.location.hash) || ''); if (m) { fpsBox = fpsBox || {}; if (m[1]) { gov.hold = min(QMAX, +m[1]); gov.q = gov.hold; } }
    lowQ = gov.q >= 3;
  }
  // a better level is only tried when a new ride starts, after some rides without a slow stretch; if it was too much, the wait doubles
  function govRide() {
    if (gov.hold >= 0) return;
    if (gov.ride > 25 && !gov.down) { gov.good++; if (gov.up) gov.need = 2; if (gov.q > 0 || gov.up) govSave(); gov.up = false; }
    if (gov.ride > 0) { gov.ride = 0; if (gov.q > 0 && gov.good >= gov.need) { gov.good = 0; gov.up = true; setQ(gov.q - 1); } }
    gov.down = false; gov.trial = gov.first = null; gov.skip = 45; govWin();
  }
  function govLower(k) {
    gov.down = true; gov.good = 0; if (gov.up) { gov.up = false; gov.need = min(16, gov.need * 2); }
    setQ(gov.q + k); govSave();
  }
  function govern(t, riding) {
    var d = t - gov.last, G = gov, avg, want, T; G.last = t;
    if (fpsBox) fpsTick(t, d);
    if (!(d > 0) || d > 250) { G.skip = max(G.skip, 10); govWin(); return; }
    if (d < 21) G.sharp = t;                                     // this display does show 60 pictures a second (or more)
    if (!riding || G.hold >= 0) { if (G.n) govWin(); G.skip = max(G.skip, 20); return; }
    G.ride += d / 1000;
    if (G.skip > 0) { G.skip--; return; }
    want = max(16.7, G.cap); G.n++; G.sum += min(d, want * 2.5); if (d > want * 1.5) G.slow++; if (d < want * 0.7) G.fast++; if (d < G.lo) G.lo = d; if (d > G.hi) G.hi = d;
    if (G.sum < (G.trial ? 900 : 1500) || G.n < 16) return;
    avg = G.sum / G.n; T = G.trial;
    if (T) {                                                     // the trial: much less to paint, is it faster now?
      G.trial = null;
      if (avg < T.avg * 0.85) { setQ(T.q); govLower(avg < T.avg * 0.6 ? 2 : 1); } else { G.cap = T.avg; setQ(T.q); }      // no: the display itself is slower (low-power mode), everything goes back
      return;
    }
    if (G.cap && G.fast > G.n * 0.3) { G.cap = 0; govWin(); return; }
    if (avg > want * 1.2 && G.q === QMAX && G.first && avg > G.first.avg * 0.9) { G.cap = avg; G.down = false; setQ(G.first.q); G.first = null; govSave(); return; }      // nothing helped: it was never the picture, so it gets its quality back
    if ((avg > want * 1.2 || G.slow > G.n * 0.25) && G.q < QMAX) {
      // evenly slow and never fast in the last minute: perhaps the display only shows 30 a second
      if (G.lo > avg * 0.85 && G.hi < avg * 1.2 && t - G.sharp > 6e4) { T = { q: G.q, avg: avg }; setQ(QMAX); G.trial = T; return; }
      if (!G.first) G.first = { q: G.q, avg: avg };
      govLower(avg > want * 2 ? 2 : 1); return;
    }
    if (avg < want * 1.1) G.first = null;
    govWin();
  }
  // the counter: pictures per second, longest one, level, canvas, time of the script
  var fpsBox = null;
  function fpsTick(t, d) {
    var B = fpsBox, el = B.el, a; if (!(d > 0) || d > 1500) { B.n = B.s = B.m = B.c = 0; return; }
    if (B.s === undefined) B.n = B.s = B.m = B.c = 0;
    B.n++; B.s += d; if (d > B.m) B.m = d; B.c += gov.cpu; if (B.s < 500) return;
    if (!el) { if (typeof document === 'undefined' || !document.body) return; el = B.el = document.createElement('div'); el.id = 'fps-box'; el.style.cssText = 'position:fixed;left:50%;bottom:2px;transform:translateX(-50%);z-index:9999;pointer-events:none;padding:2px 8px;border-radius:4px;background:#120a08;color:#ffe2a8;font:600 11px/15px ui-monospace,Menlo,monospace;white-space:nowrap'; document.body.appendChild(el); }
    a = B.s / B.n; el.textContent = Math.round(1000 / a) + ' fps · max ' + Math.round(B.m) + ' ms · script ' + (B.c / B.n).toFixed(1) + ' ms · Q' + gov.q + (gov.hold >= 0 ? ' fix' : '') + (gov.cap ? ' cap ' + Math.round(1000 / gov.cap) : '') + ' · ' + cv.width + '×' + cv.height;
    B.n = B.s = B.m = B.c = 0;
  }
  function nowMs() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }

  // ------------------------------------------------------------------ init / resize
  var sizeTick = 0;
  function resize() {
    if (!cv) return;
    try {
      if (root.getComputedStyle && cv.style) {
        var pos = root.getComputedStyle(cv).position;
        if (pos !== 'fixed' && pos !== 'absolute') { cv.style.position = 'fixed'; cv.style.left = '0'; cv.style.top = '0'; cv.style.width = '100%'; cv.style.height = '100%'; }
      }
    } catch (e) { /* ignore */ }
    var cw = cv.clientWidth || root.innerWidth || 800, chh = cv.clientHeight || root.innerHeight || 450, d = screenDpr(cw, chh),
      nw = max(2, round(cw * d)), nh = max(2, round(chh * d));
    if (nw === W && nh === H && d === DPR && cv.width === round(W * RX) && cv.height === round(H * RY)) return;
    DPR = d; W = nw; H = nh; if (ctx) sizeCanvas(); else { cv.width = nw; cv.height = nh; } portrait = H > W * 1.05; SPPM = texPpm(26, 56);
    dropScenes(); freeCv(vigCv); vigCv = null; vigKey = ''; resetSprites(true); view.init = false;
    if (L) { dropTiles(); L.tppm = texPpm(32, 54); L.waterGrad = null; prepGrade(L.def, L.night); }
  }
  function checkSize() {
    if (!cv) return;
    if (W < 2 || (sizeTick++ % 30) === 0) {
      var cw = cv.clientWidth || root.innerWidth || 0, chh = cv.clientHeight || root.innerHeight || 0, d = screenDpr(cw, chh);
      if (cw && chh && (abs(round(cw * d) - W) > 1 || abs(round(chh * d) - H) > 1 || cv.width !== round(W * RX) || cv.height !== round(H * RY))) resize();
    }
  }
  function init(canvas) {
    cv = canvas || (typeof document !== 'undefined' && document.getElementById ? document.getElementById('game') : null);
    if (!cv || !cv.getContext) { ctx = null; return; }
    try { ctx = cv.getContext('2d', { alpha: false }); } catch (e) { ctx = null; }
    if (!ctx) ctx = c2d(cv);
    W = 0; H = 0; inited = true; canScale = !!ctx && scaleCtx(ctx); govLoad();
    try { document.fonts.load('20px "RB Malta"', 'ĠġĦĊċ'); } catch (e) { /* no FontFace API */ }      // canvas signs are painted once, the letters have to be there
    resize();
    wire();
  }

  // drawing helpers for the art modules. Pen functions (Bf … withPen) draw into the current pen (metres, y up):
  // inside part()/eterno() that is the bike; elsewhere use kit.withPen(ctx, fn). l* = layer helpers (kit.layer(ctx, opts, fn)).
  var kit = {
    clamp: clamp, lerp: lerp, rng: rng, hash: hash, strHash: strHash, mix: mix, shade: shade, rgba: rgba, mk: mk, c2d: c2d, freeCv: freeCv, palOf: palOf,
    Bf: Bf, B: B, T: T, Ci: Ci, El: El, Ri: Ri, Ar: Ar, Ln: Ln, Pg: Pg, Gl: Gl, Hz: Hz, Spring: Spring, Tx: Tx, textW: textW, withPen: withPen,
    sprite: sprite, drawSprite: drawSprite, drawPlinth: drawPlinth, glowSprite: glowSprite, addLight: addLight, spawn: spawn, flameAt: flameAt, drawCloth: drawCloth,
    zap: zap, gyro: gyro, ik: ik, wheel: wheel, partDt: partDt, FRAMES: FRAMES, coreFrame: coreFrame, lamp: lamp,
    lRect: lRect, lLit: lLit, lPoly: lPoly, lDisc: lDisc, lLine: lLine, lRidge: lRidge, groundStrip: groundStrip, lHouse: lHouse, lDome: lDome, lBell: lBell, lChurch: lChurch, lBastion: lBastion,
    lTower: lTower, lLuzzu: lLuzzu, lPalm: lPalm, lTree: lTree, lShip: lShip, lCrane: lCrane, lRock: lRock, lFire: lFire, lSmoke: lSmoke, lFort: lFort, lMosta: lMosta, skyline: skyline, townRow: townRow, scatter: scatter,
    // paint a parallax strip with the l* helpers: o = {k (scale), w (canvas width px), h, by (ground line, design units), haze 0..1, hazeCol, seed, night}
    layer: function (c, o, fn) {
      var k = o.k || o.h / 300, pass, fires = []; dropTinted(); lAmb = o.amb || (o.night ? '#6d7fa6' : '#ffffff');
      for (pass = -1; pass <= 1; pass++) {
        c.setTransform(k, 0, 0, k, pass * o.w, 0); lc = c; lr = rng(o.seed || 1); LBY = o.by || 300; lHa = o.haze || 0; lHz = o.hazeCol || '#888888'; lNight = !!o.night; lDW = o.w / k; lK = k; lPass = pass; lFires = fires;
        c.lineCap = 'butt'; c.lineJoin = 'round'; c.globalAlpha = 1; fn(lDW, lr, LBY);
      }
      c.setTransform(1, 0, 0, 1, 0, 0); lc = null; lFires = null; dropTinted();
      return fires;
    }
  };
  V.kit = kit; V.sx = sx; V.sy = sy; V.groundY = groundY; V.groundAng = groundAng; V.inTunnel = inTunnel; V.shelter = shelter;

  RB.render = {
    kit: kit,
    init: init,
    resize: resize,
    draw: draw,
// preload(level id or def, {max, done, keep}) → Promise: the pictures of this level (and the rider), e.g. from the map or the briefing
    blast: blast,
    // loading.js: goes on painting what stands beside the road, about ms per call → true when all of it is there
    warm: function (ms) { if (!ctx || !L || mode !== 'play') return !ctx; if (L.warm !== null) warmUp(ms); return L.warm === null && !artWait; },
    // everything the ride can ask for, foes, boss and flames included. The road is built once to see what stands beside it and through which halls it leads.
    pictures: function (def) {
      var l = RB.render.preload(def, { list: true }) || [], lv = null, o, c = [], B = RB.bossArt; if (!def) return l;
      try { lv = RB.levels.build(def); } catch (e) { lv = null; }
      if (lv) {
        (lv.features || []).forEach(function (f) { if (f.type === 'tunnel') c.push({ sty: TUN_STY[f.style] ? f.style : 'cave' }); });
        if ((lv.solids || []).some(function (s) { return s && (s.ceiling === true || /ceil|roof|tunnel|catacomb|cave|vault|wall/.test(String(s.kind || ''))); })) c.push({ sty: /^(arca|tempesta)$/.test(themeOf(def)) ? 'hangar' : 'fort' }, { sty: 'cave' });
        if (UNDER_TH[themeOf(def)]) c.push({ sty: 'cave' });
        o = artList(def, lv.objects, c, lv.solids); l = l.concat(o.map(aid));
        if (w4Theme(def)) (lv.objects || []).forEach(function (q) { if (q && q.type === 'deco' && q.kind && q.kind !== 'hourglass') { l.push('w4/dc_' + q.kind + '*'); if (q.kind === 'holo_palm') l.push('w4/pc_palm'); } });
      }
      o = statsFor(RB.save && RB.save.loadout); o = o && o.visual;
      if (o && RB.renderW4 && RB.renderW4.bikePictures) l = l.concat(RB.renderW4.bikePictures(Object.keys(o).map(function (k) { return o[k]; })));
      if (B) l = l.concat(['boss/fl*', 'boss/fj*', 'boss/it*', 'road', 'hit'],      // things that are thrown: anybody may throw them
        RB.loading && RB.loading.foes ? RB.loading.foes(def) : []);
      try { o = RB.difficulty && RB.difficulty.profile && RB.difficulty.profile(); if (o && o.tungtung) l = l.concat(['special/tung*', 'special/nx*', 'sets/n_sky', 'sets/n_dune', 'sets/ct_far', 'sets/ct_far_lit', 'sets/ct_mid', 'sets/ct_mid_lit', 'stage/moon']); } catch (e) { modErr('difficulty', 'profile', e); }      // the same list as in js/enemies.js
      return l;
    },
    preload: function (def, o) {
      var pt = mod('paint', 'preload'), l, w = null; if (!pt) return null;
      if (typeof def === 'string') def = RB.levels && RB.levels.get ? RB.levels.get(def) : null;
      l = def ? artList(def, null, null).map(aid) : [];
      if (def && w4Theme(def) && RB.renderW4 && RB.renderW4.pictures) { try { w = RB.renderW4.pictures(def); } catch (e) { modErr('renderW4', 'pictures', e); } if (w) l = l.concat(w); }
      if (def) { var w4t = w4Theme(def); prepGrade(def, w4t && w4t.night !== undefined ? w4t.night : themeOf(def) === 'night'); }
      if (def && mod('renderPlaces', 'pictures')) l = l.concat(RB.renderPlaces.pictures(def));
      if (def && RB.skills && RB.skills.ride && RB.skills.ride.pictures) l = l.concat(RB.skills.ride.pictures());
      l = l.concat(['bike'], tunePics()); if (def && mod('quests', 'ridePics')) { try { l = l.concat(RB.quests.ridePics(def.id)); } catch (e) { modErr('quests', 'ridePics', e); } }
      if (o && o.list) return l;
      return pt.preload(l, o);
    },
    drawBike: drawBike, brush: { stroke: bru, field: brushField, blob: blob, twos: twos, sprite: paintSprite, rim: rimCol },
    drawBikePreview: drawBikePreview,
    drawBackdrop: drawBackdrop,
    floatText: floatText,
    // extras (not in the contract, harmless): shake(px) for UI feedback, frame wheelbases used by the preview
    shake: function (px) { px = +px; if (isFinite(px) && px > 0) shake = max(shake, min(px, SHAKE_MAX) * DPR); },
    wheelbase: FRAME_WB,
    // v2 hooks: punch(strength 0..1, cssColour?) = flash + speed lines + zoom kick + a blink of slow motion (big tricks, boss hits);
    // wind() = the wind the renderer currently shows {x, y} in m/s
    cine: cine,
    // picture quality right now: {q 0 best … 5, scale, w, h, cap: ms per frame of a slow display}
    quality: function (q) { if (q !== undefined) { gov.hold = q < 0 ? -1 : min(QMAX, q | 0); if (q >= 0) setQ(q); } return { q: gov.q, scale: RS, w: cv ? cv.width : 0, h: cv ? cv.height : 0, cap: gov.cap, need: gov.need, good: gov.good, groundMB: L ? round(L.bytes / 1048576) : 0, tiles: L ? L.count : 0 }; },
    punch: function (k, col) { k = clamp(+k || 1, 0, 1); bigHit(8 * k, 0.32 * k, '190,245,255', typeof col === 'string' ? col : CYAN, mode === 'play' ? 0.14 * k : 0); },
    wind: function () { return { x: wind.x, y: wind.y }; },
    // the world rectangle the camera shows right now (metres, y up) + pixels per metre (canvas pixels);
    // used by the HUD for the off-screen enemy arrows
    getView: function () {
      var p = view.ppm > 0 ? view.ppm : 60, ox = W * view.ax + view.ox, oy = H * view.ay + view.oy;
      var x0 = view.x - ox / p, y1 = view.y + oy / p;
      return { x0: x0, x1: x0 + W / p, y0: y1 - H / p, y1: y1, ppm: p, dpr: DPR };
    }
  };
})();
