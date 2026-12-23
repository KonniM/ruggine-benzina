/* stage-sets.js — RB.stageSets: the painted rooms and places of the story scenes. Pictures: art-src/sets/*.js, baked by art-src/bake.js
   into img/sets. Loads without a DOM, never throws, keeps no picture across frames (RB.paint may free them at any time).
   preload(names) → Promise        key(name) → 'p' when every picture of the set is there, '' before (goes into the cache key of the stage)
   paint(c, name, plane 0-4, PW, tm, o) → true = this plane is painted; c in stage units (y −80 … 800, ground 590). false: the stage draws its own.
   soft(c, name, w, h, tm, o) → true = the closer picture for behind heads, out of focus, calm in the middle; c in pixels w x h
   o = { time, W, story: { plates, tree: 'tree|burnt|sprout', bench, lights: false = no electric power yet, shelf: function (c, x, y, w) } }
   has(name), names(), release() */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, floor = Math.floor, round = Math.round;
  function hs(n) { n = sin(n * 127.1 + 311.7) * 43758.5453; return n - floor(n); }
  function cvs(w, h) { var c = document.createElement('canvas'); c.width = max(1, round(w)); c.height = max(1, round(h)); return c; }
  function art(id) { var P = RB.paint, A = RB.artIndex, e; id = id.indexOf('/') < 0 ? 'sets/' + id : id; if (!P || !P.art || !A || !A[id]) return null; try { e = P.art(id); } catch (x) { return null; } return e && e.ready && e.img ? e : null; }

  // the light of the day over a room: everything is multiplied by this colour, lamps and fire cut their pool out of it. [colour, strength, lamp burns, how much bright day lifts the shadows]
  var DAY = { golden: ['#ffe9cc', 0.5, 0, 0.22], day: ['#f2f6f4', 0.5, 0, 0.55], dawn: ['#cbb0c4', 0.8, 0], dusk: ['#9a7ca4', 0.86, 1], night: ['#44559c', 0.96, 1], overcast: ['#b4bec2', 0.8, 0, 0.2], storm: ['#66769a', 0.9, 1], dark: ['#54486c', 0.92, 1] };
  // the same outdoors; [colour, strength, lamps, lift, how much of the haze lies on the planes 1 and 2]
  var OUT = { golden: ['#ffc890', 0.72, 0, 0.2, 0.34, 0.12], day: ['#ffffff', 0, 0, 0.3, 0.26, 0.06], dawn: ['#e0a8b4', 0.7, 0, 0.16, 0.24, 0.08], dusk: ['#a4709e', 0.84, 1, 0, 0.34, 0.12], night: ['#4a63b0', 0.88, 1, 0, 0.3, 0.12], overcast: ['#a6b4c2', 0.82, 0, 0.16, 0.36, 0.12], storm: ['#6c7ea0', 0.88, 1, 0, 0.42, 0.14], dark: ['#6a4c50', 0.9, 1, 0, 0.3, 0.1] };
  function day(o, out) { var T = out ? OUT : DAY; return T[o && o.time] || T.golden; }

  function mx(a, b, t) { function h(v, i) { return parseInt(v.substr(1 + i * 2, 2), 16); } return 'rgb(' + [0, 1, 2].map(function (i) { return round(h(a, i) + (h(b, i) - h(a, i)) * t); }).join(',') + ')'; }
  // one brush mark in any context
  function dab(c, x, y, a, l, w) { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(-l * 0.5, -w * 0.1); c.quadraticCurveTo(-l * 0.2, -w * 0.62, l * 0.42, -w * 0.3); c.lineTo(l * 0.36, -w * 0.05); c.lineTo(l * 0.5, w * 0.1); c.quadraticCurveTo(0, w * 0.62, -l * 0.46, w * 0.3); c.closePath(); c.fill(); c.restore(); }
  // a pool of light: ragged brushed rings, strong inside. x, y, r in stage units
  function pool(c, p, seed) { var n, i, a, q, r; for (n = 0; n < 6; n++) { r = p.r * (1 - n * 0.155); c.globalAlpha = (p.a == null ? 1 : p.a) * [0.14, 0.17, 0.2, 0.24, 0.28, 0.32][n]; c.beginPath(); for (i = 0; i < 40; i++) { a = i / 40 * TAU; q = r * (0.93 + 0.1 * hs(seed + i * 3.1 + n * 7)); c.lineTo(p.x + cos(a) * q, p.y + sin(a) * q * (p.f || 0.86)); } c.closePath(); c.fill(); for (i = 0; i < 26; i++) { a = hs(seed + i * 5.7 + n) * TAU; dab(c, p.x + cos(a) * r, p.y + sin(a) * r * (p.f || 0.86), a + PI / 2 + (hs(i + n) - 0.5) * 0.5, r * 0.34, r * 0.09); } } c.globalAlpha = 1; }
  // whole plane under the light of the day; q = pixels per unit; pools of warm light stay out of the dark
  function grade(c, W, o, pools, solid, out) {
    var D = day(o, out), cv = c.canvas, T = c.getTransform(), q = T.a, s = 0.4, keep = null, g = cvs(cv.width * s, cv.height * s), x = g.getContext('2d'); if (!g.width || !cv.width) return;
    x.fillStyle = D[0]; x.globalAlpha = D[1]; x.fillRect(0, 0, g.width, g.height); x.globalAlpha = 1; x.setTransform(q * s, 0, 0, q * s, T.e * s, T.f * s);
    if (!solid) { keep = cvs(cv.width, cv.height); keep.getContext('2d').drawImage(cv, 0, 0); }
    if (D[2] || (pools[0] && pools.some(function (p) { return p.always; }))) { x.globalCompositeOperation = 'destination-out'; pools.forEach(function (p, i) { if (D[2] || p.always) pool(x, p, i * 11 + 3); }); }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = true; c.globalCompositeOperation = 'multiply'; c.drawImage(g, 0, 0, cv.width, cv.height);
    if (D[3]) { c.globalCompositeOperation = 'soft-light'; c.globalAlpha = D[3]; c.fillStyle = '#fff4dc'; c.fillRect(0, 0, cv.width, cv.height); c.globalAlpha = 1; }
    if (D[2] && pools.length) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, g.width, g.height); x.setTransform(q * s, 0, 0, q * s, T.e * s, T.f * s); x.fillStyle = '#ff9a3c'; pools.forEach(function (p, i) { if (!p.cool) pool(x, { x: p.x, y: p.y, r: p.r * 0.86, f: p.f, a: (p.a == null ? 1 : p.a) * 0.55 }, i * 11 + 5); }); c.globalCompositeOperation = 'soft-light'; c.globalAlpha = 0.85; c.drawImage(g, 0, 0, cv.width, cv.height); }
    if (keep) { c.globalAlpha = 1; c.globalCompositeOperation = 'destination-in'; c.drawImage(keep, 0, 0); keep.width = 1; }
    c.restore(); g.width = 1;
  }

  // what one plane gets: k.a(id, x, y, scale, {flip, al}) draws a piece at its pivot; k.wide(id, x, y, w, capL, capR) stretches only the middle
  function Kit(c, W, tm, o, out) {
    var k = { c: c, W: W, tm: tm, o: o, st: o.story || {}, n: W < 900, D: day(o, out) };
    k.a = function (id, x, y, s, q) { var e = art(id); if (!e) throw new Error('set picture missing ' + id); q = q || {}; s = s || 1; c.save(); c.translate(x, y); c.scale(q.flip ? -s : s, q.sy || s); if (q.al != null) c.globalAlpha *= q.al; c.drawImage(e.img, -e.px, -e.py, e.w, e.h); c.restore(); };
    k.wide = function (id, x, y, w, l, r) { var e = art(id); if (!e) throw new Error('set picture missing ' + id); var z = (e.img.naturalWidth || e.img.width) / e.w, H = e.h, m = max(1, w - l - r), Y = y - e.py; function p(sx, sw, dx, dw) { c.drawImage(e.img, sx * z, 0, sw * z, H * z, dx, Y, dw, H); } p(l, e.w - l - r, x + l - 0.5, m + 1); p(0, l, x, l); p(e.w - r, r, x + w - r, r); };
    // a picture as wide as the plane: middle on the middle, mirrored on if the plane is wider
    k.fill = function (id, y, at) { var e = art(id); if (!e) throw new Error('set picture missing ' + id); var x = W * (at == null ? 0.5 : at) - e.w * (at == null ? 0.5 : at), u; c.drawImage(e.img, x, y - e.py, e.w, e.h); if (x > 0) for (u = 0; u < 2; u++) { c.save(); c.translate(u ? x + e.w * 2 : x, y - e.py); c.scale(-1, 1); c.drawImage(e.img, 0, 0, e.w, e.h); c.restore(); } };
    // what one sees through a window: sky of the hour, the town, the tree of the kitchen
    k.view = function (x, y, w, h, more, arch) {
      var i, g, z = max(w / 250, 0.6), D = k.D, out = { night: ['#263a78', 0.9], dusk: ['#7a5688', 0.72], dawn: ['#c090a0', 0.55], storm: ['#46587a', 0.8], overcast: ['#8c98a2', 0.55], dark: ['#1c2448', 0.95], golden: ['#f0a868', 0.35], day: ['#ffffff', 0] }[o.time] || ['#f0a868', 0.35];
      c.save(); c.beginPath(); if (arch) { c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, PI, TAU); c.lineTo(x + w, y + h); } else c.rect(x, y, w, h); c.clip(); g = c.createLinearGradient(0, y, 0, y + h * 0.8); g.addColorStop(0, tm.top); g.addColorStop(0.55, tm.mid); g.addColorStop(1, tm.hor); c.fillStyle = g; c.fillRect(x, y, w, h);
      for (i = 0; i < 26; i++) { c.globalAlpha = 0.2; c.fillStyle = i % 3 ? tm.hor : tm.top; dab(c, x + hs(i) * w, y + h * (0.1 + 0.6 * hs(i + 9)), -0.12, w * (0.3 + 0.4 * hs(i + 4)), 5 + 9 * hs(i * 3)); }
      if (tm.stars) for (i = 0; i < 14; i++) { c.globalAlpha = 0.8 * tm.stars * hs(i + 2); c.fillStyle = '#fff6da'; c.fillRect(x + hs(i * 7) * w, y + hs(i * 5) * h * 0.5, 1.8, 1.8); } c.globalAlpha = 1;
      var t = cvs(w * 1.6, h * 1.6), q = t.getContext('2d'), e = art('vw_town'); q.scale(1.6, 1.6); if (e) q.drawImage(e.img, (w - e.w * z) / 2, h - e.h * z, e.w * z, e.h * z); if (more) more(q, w, h); q.globalCompositeOperation = 'source-atop'; q.globalAlpha = out[1]; q.fillStyle = out[0]; if (out[1] > 0) { q.globalCompositeOperation = 'multiply'; var kp = cvs(t.width, t.height); kp.getContext('2d').drawImage(t, 0, 0); q.fillRect(0, 0, w, h); q.globalAlpha = 1; q.globalCompositeOperation = 'destination-in'; q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(kp, 0, 0); }
      c.drawImage(t, x, y, w, h); t.width = 1;
      if (tm.lamps) for (i = 0; i < (k.st.lights === false ? 3 : 15); i++) { c.globalAlpha = 0.9; c.fillStyle = k.st.lights === false ? '#e8903c' : '#ffce74'; c.fillRect(x + w * (0.04 + 0.92 * hs(i * 3 + 1)), y + h - (12 + 34 * hs(i * 5 + 2)) * z, 2.6 * z, 3.4 * z); }
      c.restore();
    };
    // slanting light with dust in it, from the window at x, y
    k.shaft = function (x, y, w, l, ang) { var T = { golden: ['#ffdf94', 0.2], day: ['#fff6d8', 0.18], dawn: ['#ffc4a4', 0.16], night: ['#8fb2f0', 0.1], dusk: ['#f09a78', 0.12], overcast: ['#dfe8ea', 0.08] }[o.time], i, u; if (!T) return; c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = T[0]; for (i = 0; i < 9; i++) { u = i / 9; c.globalAlpha = T[1] * (0.5 + 0.8 * hs(i + 3)); c.beginPath(); c.moveTo(x + w * u, y); c.lineTo(x + w * (u + 0.13), y); c.lineTo(x + w * (u * 1.5 + 0.2) + cos(ang) * l, y + sin(ang) * l * (0.9 + 0.2 * hs(i))); c.lineTo(x + w * u * 1.5 + cos(ang) * l, y + sin(ang) * l * (0.86 + 0.2 * hs(i + 5))); c.fill(); } for (i = 0; i < 46; i++) { u = hs(i * 3.3); c.globalAlpha = T[1] * 2.6 * hs(i + 1); dab(c, x + w * hs(i * 7) * (1 + u * 0.5) + cos(ang) * l * u, y + sin(ang) * l * u, hs(i) * 3, 4 + 4 * hs(i * 2), 2.4); } c.restore(); };
    // a picture in one colour over its own drawing (clouds)
    k.tint = function (id, x, y, s, col, a, al, flip) { var e = art(id), t, q; if (!e) return; t = cvs(e.w * s * 0.8, e.h * s * 0.8); q = t.getContext('2d'); q.drawImage(e.img, 0, 0, t.width, t.height); q.globalCompositeOperation = 'source-atop'; q.globalAlpha = a; q.fillStyle = col; q.fillRect(0, 0, t.width, t.height); c.save(); c.globalAlpha = al; c.translate(x, y); c.scale(flip ? -1 : 1, 1); c.drawImage(t, -e.px * s, -e.py * s, e.w * s, e.h * s); c.restore(); t.width = 1; };
    // brushed sky of the hour, down to the horizon y; sun or moon where the light table has it
    k.sky = function (hor, seed) {
      var g = c.createLinearGradient(0, -80, 0, hor), i, u, S = tm.sun, x, y, C = [tm.top, tm.mid, tm.hor], n = tm.clouds === 2 ? 11 : tm.clouds ? 8 : 5, col; g.addColorStop(0, tm.top); g.addColorStop(0.55, tm.mid); g.addColorStop(1, tm.hor); c.fillStyle = g; c.fillRect(0, -80, W, 880);
      for (i = 0; i < 330; i++) { u = hs(seed + i * 1.7); y = -80 + u * (hor + 80); col = u + (hs(seed + i * 3) - 0.5) * 0.5; c.globalAlpha = 0.13; c.fillStyle = col < 0.33 ? C[0] : col < 0.74 ? C[1] : C[2]; dab(c, hs(seed + i * 5.3) * W, y, -0.1 + (hs(i) - 0.5) * 0.3, 130 + 240 * hs(i + 4), 16 + 34 * hs(i * 2.2) * (1.2 - u * 0.7)); }
      if (tm.stars) for (i = 0; i < 90; i++) { c.globalAlpha = tm.stars * (0.25 + 0.6 * hs(i + 2)); c.fillStyle = i % 5 ? '#e8eeff' : '#ffe2b0'; u = 1.6 + 2 * hs(i * 11); c.fillRect(hs(seed + i * 7) * W, -80 + hs(seed + i * 5) * hor * 0.9, u, u); }
      if (S) { x = S[0] * W; y = S[1] * 720; if (y < hor + 30) { c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = tm.hor; pool(c, { x: x, y: y, r: S[2] * 7, a: o.time === 'night' ? 0.22 : o.time === 'day' ? 0.2 : 0.55, f: 0.8 }, seed); c.fillStyle = S[3]; pool(c, { x: x, y: y, r: S[2] * 2.4, a: o.time === 'day' || o.time === 'night' ? 0.34 : 0.7, f: 0.96 }, seed + 4); c.restore(); c.globalAlpha = 1; c.fillStyle = S[3]; c.beginPath(); for (i = 0; i < 30; i++) c.lineTo(x + cos(i / 30 * TAU) * S[2] * (0.97 + 0.05 * hs(i)), y + sin(i / 30 * TAU) * S[2] * (0.97 + 0.05 * hs(i + 9))); c.fill(); if (o.time === 'night') for (i = 0; i < 7; i++) { c.globalAlpha = 0.25; c.fillStyle = '#9fb4dc'; dab(c, x + (hs(i) - 0.4) * S[2], y + (hs(i + 5) - 0.4) * S[2], hs(i) * 3, S[2] * 0.7, S[2] * 0.3); } } }
      for (i = 0; i < n; i++) { u = (i + 0.2 + 0.6 * hs(seed + i)) / n; k.tint('world/cloud_' + 'abcd'.charAt((i + seed) % 4), u * W, hor * (0.24 + 0.62 * hs(seed + i * 3.7)), 0.7 + 0.7 * hs(i + seed), tm.clouds ? tm.haze : tm.hor, tm.stars === 1 ? 0.86 : tm.clouds ? 0.6 : 0.42, tm.stars === 1 ? 0.4 : 0.75, i % 2); } c.globalAlpha = 1;
    };
    // glitter of sun or moon on the water below the horizon y
    k.glitter = function (y, h) { var S = tm.sun, i, u; if (!S) return; c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = S[3]; for (i = 0; i < 120; i++) { u = hs(i * 1.9); u *= u; c.globalAlpha = 0.62 * (1 - u) * (0.4 + 0.6 * hs(i)); dab(c, S[0] * W + (hs(i * 7) - 0.5) * (40 + 240 * u), y + 2 + u * h, 0, 14 + 54 * u * hs(i + 3) + 10, 2 + 5 * u); } c.restore(); };
    // haze from the horizon up over a finished plane
    k.haze = function (y0, y1, a) { var g = c.createLinearGradient(0, y0, 0, y1), i, h = tm.hor; c.save(); c.globalCompositeOperation = 'source-atop'; g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, h); c.globalAlpha = a; c.fillStyle = g; c.fillRect(0, y0, W, y1 - y0); c.restore(); };
    // the band where people stand (wide shots: y 400 … 640): one light tone over it takes contrast and colour out of houses and boats, the upper part stays rich
    k.calm = function (a, y0, y1) { var H = { day: ['#f4e2bc', 0.4], golden: ['#ffe0a4', 0.4], dawn: ['#f0c4a4', 0.4], overcast: ['#c4ccce', 0.42], dusk: ['#b8748a', 0.4], night: ['#3a5490', 0.4], storm: ['#66788c', 0.4], dark: ['#6a4838', 0.3] }[o.time] || ['#ffe0a4', 0.4], i, col = mx(H[0], /^#[0-9a-f]{6}$/i.test(tm.hor) ? tm.hor : H[0], 0.35), q; c.save(); c.globalCompositeOperation = 'source-atop'; q = c.createLinearGradient(0, y0 || 300, 0, y1 || 470); q.addColorStop(0, col.replace('rgb', 'rgba').replace(')', ',0)')); q.addColorStop(1, col); c.globalAlpha = a * H[1]; c.fillStyle = q; c.fillRect(0, y0 || 300, W, 900); c.fillStyle = col; for (i = 0; i < 26; i++) { c.globalAlpha = a * H[1] * 0.16; dab(c, hs(i * 3.3) * W, (y1 || 470) + (hs(i * 7) - 0.4) * 130, 0, 260 + 200 * hs(i), 46); } c.restore(); };
    k.strip = function (id, y, s, at) { var e = art(id), w, x, i; if (!e) throw new Error('set picture missing ' + id); w = e.w * s; x = W * 0.5 - w * (at == null ? 0.5 : at); for (i = -2; i < 4; i++) { if (x + (i + 1) * w < 0 || x + i * w > W) continue; c.save(); c.translate(x + i * w + (i % 2 ? w : 0), y - e.py * s); c.scale(i % 2 ? -s : s, s); c.drawImage(e.img, 0, 0, e.w + 0.3, e.h); c.restore(); } };
    k.lamps = k.D[2] && k.st.lights !== false; k.nolight = k.D[2] && k.st.lights === false;
    // windows with light. No power on the island yet: only a few narrow slices of the picture, candles
    k.lit = function (id, y, some) { var i; if (!k.D[2]) return; c.save(); c.globalAlpha = o.time === 'dusk' ? 0.85 : 1; if (k.nolight) { c.beginPath(); for (i = 0; i < (some || 9); i++) c.rect(W * hs(i * 3.1 + y), -80, 26, 900); c.clip(); c.globalAlpha = 0.72; } k.fill(id, y); c.restore(); };
    k.glow = function (x, y, r, a) { c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = '#ffa848'; pool(c, { x: x, y: y, r: r, a: a || 0.5, f: 1 }, 2); c.restore(); };
    k.shade = function (x, y, w, h, col, al) { c.save(); c.globalAlpha = al; c.fillStyle = col; for (var i = 0; i < 9; i++) dab(c, x + w * (hs(i) - 0.5) * 0.3, y + h * (hs(i + 4) - 0.5), 0, w * (0.8 + 0.3 * hs(i + 8)), h); c.restore(); };
    return k;
  }

  // ================================================================ the sets: [pictures, five planes (called with the kit k), pools of light; over = drawn after the light of the day, for things that glow]
  var SET = {
    cucina: {
      ids: ['cu_wall', 'cu_window', 'cu_tree', 'cu_burnt', 'cu_sprout', 'cu_rail', 'cu_peppers', 'cu_rack', 'cu_board', 'cu_stove', 'cu_pot', 'cu_fire', 'cu_sink', 'cu_floor', 'cu_table', 'cu_bench', 'cu_plate', 'cu_stew', 'cu_lamp', 'cu_fgr', 'cu_fgl', 'vw_town'],
      at: function (W, n) { return { win: n ? W * 0.17 : W * 0.205, stove: n ? W * 0.93 : W * 0.76, lamp: n ? W * 0.5 : W * 0.435 }; },
      pools: function (W, n) { var p = this.at(W, n); return [{ x: p.lamp, y: 178, hy: 102, r: n ? 330 : 500, a: 0.8, f: 0.92 }, { x: n ? W * 0.44 : W * 0.41, y: 560, r: n ? 330 : 520, a: 0.74, f: 0.42 }, { x: p.stove + 6, y: 545, r: 230, a: 0.75, always: 1 }]; },
      planes: [
        function (k) { var p = this.at(k.W, k.n), T = k.st.tree || 'tree'; k.fill('cu_wall', 0); k.view(p.win - 100, 98, 200, 230, function (q, w, h) { var e = art(T === 'tree' ? 'cu_tree' : T === 'burnt' ? 'cu_burnt' : 'cu_sprout'); if (e) q.drawImage(e.img, w * 0.44 - 100, h + 14 - 196, 200, 200); }); k.a('cu_window', p.win, 213); },
        function (k) { var W = k.W, n = k.n; if (!n) { k.a('cu_rail', W * 0.352, 76); k.a('cu_rack', W * 0.585, 128, 0.94); k.a('cu_peppers', W * 0.288, 330, 0.86); } var x = n ? W * 0.34 : W * 0.31, w = n ? W * 0.44 : W * 0.335; k.wide('cu_board', x, 306, w, 60, 60); if (k.st.shelf) k.st.shelf(k.c, x + 8, 306, w - 16); k.shaft(this.at(W, n).win - 90, 110, 190, 560, 0.86); },
        function (k) { var p = this.at(k.W, k.n); if (!k.n) k.a('cu_sink', k.W * 0.195, 402); k.a('cu_stove', p.stove, 0); k.a('cu_pot', p.stove - 4, 452); k.a('cu_lamp', p.lamp, -84, 1.12); if (!k.D[2]) { k.c.fillStyle = '#8d7f6e'; k.c.globalAlpha = 0.8; k.c.beginPath(); k.c.ellipse(p.lamp, 104, 15, 29, 0, 0, TAU); k.c.fill(); k.c.globalAlpha = 1; } },
        function (k) {
          var c = k.c, W = k.W, n = k.st.plates || 2, w = min(W * 0.5, 170 + n * 46), x = W * 0.4 - w / 2, i, u, gap = (w - 60) / max(1, n - 1); k.fill('cu_floor', 590); k.shade(W * 0.4, 612, w * 1.06, 16, '#2a1230', 0.13); if (k.st.bench) k.wide('cu_bench', x + 14, 562, w - 28, 60, 60);
          k.wide('cu_table', x, 514, w, 60, 60); for (i = 0; i < n; i++) { u = x + 30 + i * gap; k.a(i ? 'cu_plate' : 'cu_stew', u, 514, min(0.9, gap / 46)); }
        },
        function (k) { if (k.n) return; k.a('cu_fgr', k.W * 0.86, -92, 1.1, { flip: 1 }); k.a('cu_fgl', k.W * 0.135, 560, 1); }
      ],
      over: [null, null, function (k) { var p = this.at(k.W, k.n); k.a('cu_fire', p.stove, 540, 1); }]
    },
    // the bay of the first ride: a town on the water left, open sea in the middle, headland with a watch tower right
    coast: {
      out: 1, ids: ['ou_sea', 'co_bay', 'co_bay_lit', 'hb_boat', 'ou_shore', 'ou_rail', 'ou_fg', 'ou_pear', 'world/palm'],
      planes: [
        function (k) { k.sky(432, 5); },
        function (k) { k.fill('ou_sea', 430); },
        function (k) { (k.n ? [[0.2, 0.62, 520], [0.74, 0.9, 562]] : [[0.17, 0.6, 506], [0.4, 0.78, 532], [0.655, 0.62, 512], [0.86, 1.04, 556]]).forEach(function (b, i) { k.a('hb_boat', k.W * b[0], b[2], b[1], { flip: i % 2 }); }); },
        function (k) { var x; k.fill('ou_shore', 588); for (x = -80; x < k.W; x += 400) k.a('ou_rail', x, 592); if (!k.n) k.a('world/palm', k.W * 0.095, 606, 3.1); },
        function (k) { if (k.n) return; k.a('ou_fg', k.W * 0.02, 800, 1); k.a('ou_fg', k.W * 0.985, 806, 0.94, { flip: 1 }); }
      ],
      // things of plane 1 that stand on the sea, and what glows
      far: function (k) { k.fill('co_bay', 442); }, sea: 430, lit: function (k) { k.lit('co_bay_lit', 442, 7); }
    },
    cliffs: {
      out: 1, ids: ['ou_sea', 'cl_far', 'cl_stack', 'cl_near', 'ou_garrigue', 'ou_pear', 'ou_fg', 'world/tower'],
      planes: [
        function (k) { k.sky(422, 23); },
        function (k) { k.fill('ou_sea', 420); },
        function (k) { k.a('cl_near', k.n ? -k.W * 0.3 : -20, 640, k.n ? 0.8 : 0.98); },
        function (k) { k.fill('ou_garrigue', 592); if (!k.n) { k.a('ou_pear', k.W * 0.885, 618, 0.86); k.a('ou_pear', k.W * 0.135, 612, 0.62, { flip: 1 }); } },
        function (k) { if (k.n) return; k.a('ou_fg', k.W * 0.02, 800, 1); k.a('ou_fg', k.W * 0.985, 806, 0.94, { flip: 1 }); }
      ],
      far: function (k) { var W = k.W; k.a('world/tower', W * (k.n ? 0.9 : 0.86), 148, 0.62); k.a('cl_far', k.n ? W * 0.45 : W * 0.56, 456, k.n ? 0.9 : 1.02); if (!k.n) k.a('cl_stack', W * 0.475, 462, 0.9); }, sea: 420
    },
    // the fortress town across the harbour, cranes, painted boats, the quay
    harbour: {
      out: 1, ids: ['ou_sea', 'hb_town', 'hb_town_lit', 'hb_crane', 'hb_boat', 'ou_quay', 'hb_gear', 'ct_lamp', 'ou_fg'],
      planes: [
        function (k) { k.sky(436, 19); },
        function (k) { k.fill('ou_sea', 434); },
        function (k) { var W = k.W; if (!k.n) k.a('hb_crane', W * 0.155, 596, 0.94); k.a('hb_crane', W * (k.n ? 0.96 : 0.875), 590, k.n ? 0.74 : 0.84, { flip: 1 }); k.a('hb_boat', W * (k.n ? 0.3 : 0.36), 566, k.n ? 0.8 : 1.02); if (!k.n) k.a('hb_boat', W * 0.645, 548, 0.82, { flip: 1 }); },
        function (k) { var W = k.W; k.fill('ou_quay', 590); if (!k.n) { k.a('hb_gear', W * 0.17, 622, 0.8); k.a('hb_gear', W * 0.9, 616, 0.72, { flip: 1 }); k.a('ct_lamp', W * 0.265, 606, 1); } },
        function () { }
      ],
      far: function (k) { k.fill('hb_town', 446); }, sea: 434, lit: function (k) { k.lit('hb_town_lit', 446, 9); },
      pools: function (k, i) { return i === 3 && k.lamps && !k.n ? [{ x: k.W * 0.265, y: 610, r: 330, a: 0.7, f: 0.4 }] : []; },
      over: [null, null, null, function (k) { if (k.lamps && !k.n) k.glow(k.W * 0.265, 346, 80, 0.75); }]
    },
    // a square between houses with closed wooden balconies, domes behind
    city: {
      out: 1, ids: ['ct_far', 'ct_far_lit', 'ct_mid', 'ct_mid_lit', 'ct_lamp', 'ou_paving'], hz: [80, 560],
      planes: [
        function (k) { k.sky(470, 9); },
        function (k) { k.fill('ct_far', 540); },
        function (k) { k.fill('ct_mid', 598); },
        function (k) { k.fill('ou_paving', 590); k.a('ct_lamp', k.W * (k.n ? 0.14 : 0.235), 612, 1.04); if (!k.n) k.a('ct_lamp', k.W * 0.765, 612, 1.04); },
        function () { }
      ],
      lit: function (k) { k.lit('ct_far_lit', 540, 6); },
      pools: function (k, i) { if (!k.lamps || i < 2) return []; return (k.n ? [0.14] : [0.235, 0.765]).map(function (u) { return i === 2 ? { x: k.W * u, y: 400, r: 300, a: 0.62, f: 0.9 } : { x: k.W * u, y: 612, r: 400, a: 0.76, f: 0.36 }; }); },
      over: [null, null, function (k) { k.lit('ct_mid_lit', 598, 7); }, function (k) { if (k.lamps) (k.n ? [0.14] : [0.235, 0.765]).forEach(function (u) { k.glow(k.W * u, 342, 88, 0.8); }); }]
    },
    // inside the great walking ship: riveted plates, boilers, turning wheels
    arca: {
      ids: ['in_hall', 'in_rib', 'in_iron', 'cu_lamp', 'w4/ck_g1', 'w4/ck_g2'],
      pools: function (W, n) { return [{ x: W * 0.5 - 10, y: 370, r: n ? 360 : 470, a: 0.7, f: 0.7, always: 1 }, { x: W * 0.45, y: 600, r: n ? 340 : 620, a: 0.72, f: 0.36, always: 1 }, { x: W * 0.5 - 410, y: 370, r: 230, a: 0.5, always: 1 }, { x: W * 0.5 + 390, y: 370, r: 230, a: 0.4, always: 1 }]; },
      planes: [
        function (k) { k.fill('in_hall', 0); },
        function (k) { if (k.n) return; k.a('w4/ck_g1', k.W * 0.11, 250, 1.2, { al: 0.95 }); k.a('w4/ck_g2', k.W * 0.235, 160, 0.9); k.a('w4/ck_g1', k.W * 0.93, 190, 1.25); k.a('w4/ck_g2', k.W * 0.83, 330, 0.8); },
        function (k) { (k.n ? [0.03, 0.97] : [0.04, 0.33, 0.655, 0.965]).forEach(function (u) { k.a('in_rib', k.W * u, 0, 1); }); },
        function (k) { k.fill('in_iron', 590); },
        function () { }
      ],
      over: [function (k) { [-410, -10, 390].forEach(function (x, i) { ember(k.c, k.W * 0.5 + x, 370, 54, i * 9 + 2); k.glow(k.W * 0.5 + x, 370, 150, 0.42); }); }]
    },
    // the old fortress under siege: broken battlements, camp and towers behind, fires
    assedio: {
      out: 1, calm: 0.75, ids: ['w4/sg_port', 'w4/sg_camp', 'as_wall', 'ou_quay', 'w4/pc_fire0', 'ou_fg'], hz: [160, 520],
      planes: [
        function (k) { k.sky(450, 53); }, function (k) { k.strip('w4/sg_port', 470, 2.3, 0.62); }, function (k) { k.fill('as_wall', 604); }, function (k) { k.fill('ou_quay', 590); },
        function (k) { if (k.n) return; k.a('ou_fg', k.W * 0.02, 800, 1); k.a('ou_fg', k.W * 0.985, 806, 0.94, { flip: 1 }); }
      ],
      far: function (k) { k.strip('w4/sg_port', 470, 2.3, 0.62); k.strip('w4/sg_camp', 560, 2.1, 0.36); },
      pools: function (k, i) { return i > 1 ? [{ x: k.W * 0.3, y: 600, r: 360, a: 0.6, f: 0.5 }, { x: k.W * 0.72, y: 600, r: 330, a: 0.5, f: 0.5 }] : []; },
      over: [null, null, function (k) { [0.415, 0.6].forEach(function (u, i) { k.a('w4/pc_fire0', k.W * u, 602, i ? 1.1 : 1.35, { flip: i }); k.glow(k.W * u, 570, 120, 0.4); }); }]
    },
    // high above the clouds
    cielo: {
      out: 1, ids: ['world/cloud_a', 'world/cloud_b', 'world/cloud_c', 'world/cloud_d'], calm: 0.3,
      planes: [
        function (k) { k.sky(700, 83); }, function (k) { clouds(k, 9, 520, 150, 1.5, 7); }, function (k) { clouds(k, 8, 690, 110, 2.1, 21); }, function () { }, function () { }
      ]
    },
    chiesa: {
      ids: ['ch_wall', 'ch_bench', 'ou_paving', 'of_lamp', 'of_oil'],
      pools: function (W, n) { return [{ x: W * 0.44, y: 300, r: n ? 340 : 620, a: 0.72, f: 0.8 }, { x: W * 0.44, y: 604, r: n ? 330 : 620, a: 0.74, f: 0.36 }]; },
      planes: [
        function (k) { k.fill('ch_wall', 0); }, function (k) { var i; for (i = -1; i < 2; i++) k.shaft(k.W * 0.5 + i * 390 - 80, 120, 110, 560, 2.0); }, function (k) { if (k.n) return; k.a('ch_bench', k.W * 0.12, 600, 0.92); k.a('ch_bench', k.W * 0.9, 600, 0.92, { flip: 1 }); },
        function (k) { k.fill('ou_paving', 590); }, function () { }
      ],
      over: [function (k) { candles(k, [0.2, 0.225, 0.62, 0.76, 0.785], 368); }]
    },
    // sand has taken the town of tomorrow back, a few signs still burn
    futuro: {
      out: 1, ids: ['w4/fu_far', 'w4/fu_domes', 'w4/fu_mid', 'w4/fu_street', 'st_road', 'ou_fg'], hz: [140, 540],
      planes: [
        function (k) { k.sky(480, 59); }, function (k) { k.strip('w4/fu_far', 470, 2.5, 0.4); k.strip('w4/fu_domes', 520, 2.2, 0.52); }, function (k) { k.strip('w4/fu_mid', 574, 2.3, 0.3); }, function (k) { k.fill('st_road', 590); },
        function (k) { if (k.n) return; k.a('ou_fg', k.W * 0.02, 800, 1); k.a('ou_fg', k.W * 0.985, 806, 0.94, { flip: 1 }); }
      ],
      over: [null, null, function (k) {   // signs that still burn: broken strokes of light on the towers, their shine soft around them
        if (!k.D[2]) return; var c = k.c, i, j, x, y, g, h, col; c.save(); c.globalCompositeOperation = 'screen'; for (i = 0; i < 13; i++) { x = k.W * (0.03 + i * 0.078 + 0.03 * hs(i)); y = 250 + 130 * hs(i * 3 + 1); h = 50 + 90 * hs(i + 4); col = i % 3 === 2 ? '255,190,90' : i % 2 ? '255,84,150' : '70,214,224'; g = c.createRadialGradient(x, y + h / 2, 2, x, y + h / 2, 120); g.addColorStop(0, 'rgba(' + col + ',.62)'); g.addColorStop(0.4, 'rgba(' + col + ',.14)'); g.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = g; c.fillRect(x - 120, y - 100, 240, 260); c.fillStyle = 'rgb(' + col + ')'; for (j = 0; j < h / 11; j++) { if (hs(i * 7 + j) < 0.24) continue; c.globalAlpha = 0.85; dab(c, x, y + j * 11, (hs(j + i) - 0.5) * 0.3, 17 + 8 * hs(j), 7); } c.globalAlpha = 1; } c.restore();
      }]
    },
    mine: {
      ids: ['mn_wall', 'mn_frame', 'mn_rail', 'in_rock', 'cv_hang', 'of_oil'],
      at: function (W, n) { return n ? [0.5] : [0.3, 0.6, 0.9]; },
      pools: function (W, n) { return this.at(W, n).map(function (u, i) { return { x: W * u, y: 300, r: i === 2 ? 260 : 400, a: i === 2 ? 0.5 : 0.76, f: 0.9, always: 1 }; }).concat({ x: W * 0.45, y: 606, r: n ? 340 : 620, a: 0.74, f: 0.36, always: 1 }); },
      planes: [
        function (k) { k.fill('mn_wall', 0); }, function (k) { if (!k.n) k.a('mn_frame', k.W * 0.45, 584, 0.8); }, function (k) { var W = k.W; (k.n ? [0.5] : [0.13, 0.77]).forEach(function (u) { k.a('mn_frame', W * u, 604, 1.16); }); },
        function (k) { k.fill('in_rock', 590); k.fill('mn_rail', 604); }, function (k) { k.c.save(); k.c.globalAlpha = 0.9; k.fill('cv_hang', -84); k.c.restore(); }
      ],
      over: [null, null, function (k) { this.at(k.W, k.n).forEach(function (u) { k.c.fillStyle = '#1c1220'; k.c.fillRect(k.W * u - 1.5, -84, 3, 140); k.a('of_oil', k.W * u, 46, 0.8); k.glow(k.W * u, 172, 120, 0.6); }); }]
    },
    desert: {
      out: 1, ids: ['ds_dune', 'ou_shore', 'world/tower', 'w4/ck_g1', 'ou_fg'], hz: [180, 540],
      planes: [
        function (k) { k.sky(500, 31); }, function (k) { k.a('world/tower', k.W * (k.n ? 0.8 : 0.755), 476, 1.05); k.strip('ds_dune', 640, 1, 0.3); }, function (k) { if (!k.n) k.a('w4/ck_g1', k.W * 0.885, 500, 1.05); k.a('w4/ck_g1', k.W * 0.13, 530, 0.9); k.strip('ds_dune', 716, 1.12, 0.72); }, function (k) { k.fill('ou_shore', 592); },
        function (k) { if (k.n) return; k.a('ou_fg', k.W * 0.02, 800, 1); k.a('ou_fg', k.W * 0.985, 806, 0.94, { flip: 1 }); }
      ]
    },
    hypogeum: {
      ids: ['hy_wall', 'in_rock', 'cv_hang'],
      pools: function (W, n) { return [{ x: W * 0.46, y: 330, r: n ? 360 : 560, a: 0.86, f: 0.84, always: 1 }, { x: W * 0.45, y: 604, r: n ? 330 : 600, a: 0.76, f: 0.36, always: 1 }]; },
      planes: [ function (k) { k.fill('hy_wall', 0); }, function () { }, function () { }, function (k) { k.fill('in_rock', 590); }, function (k) { k.fill('cv_hang', -90); } ],
      over: [function (k) { candles(k, k.n ? [0.12, 0.9] : [0.115, 0.13, 0.335, 0.62, 0.86, 0.875], 588); }]
    },
    isole: {
      out: 1, ids: ['is_rock', 'ou_garrigue', 'ou_pear', 'world/cloud_a', 'world/cloud_b', 'world/cloud_c', 'world/cloud_d'], hz: [260, 700], calm: 0.6,
      planes: [
        function (k) { k.sky(640, 43); }, function (k) { var W = k.W; k.a('is_rock', W * (k.n ? 0.16 : 0.18), 300, 0.94); k.a('is_rock', W * 0.8, 230, 1.12, { flip: 1 }); if (!k.n) k.a('is_rock', W * 0.52, 372, 0.5); }, function (k) { clouds(k, 8, 580, 70, 1.3, 5); }, function (k) { k.fill('ou_garrigue', 592); if (!k.n) k.a('ou_pear', k.W * 0.9, 618, 0.8); }, function () { }
      ]
    },
    // a cave open to the sea: the light comes from the water
    cave: {
      ids: ['cv_wall', 'cv_hang', 'in_rock', 'ou_sea', 'cl_stack', 'cl_far'],
      pools: function (W, n) { return [{ x: W * 0.49, y: 420, r: n ? 420 : 620, a: 0.72, f: 0.86, always: 1, cool: 1 }, { x: W * 0.47, y: 604, r: n ? 330 : 600, a: 0.7, f: 0.34, always: 1, cool: 1 }]; },
      planes: [ function (k) { var c = k.c, g = c.createLinearGradient(0, 100, 0, 470); g.addColorStop(0, '#2a7a90'); g.addColorStop(1, '#a8e0d0'); c.fillStyle = g; c.fillRect(0, -80, k.W, 900); for (var i = 0; i < 90; i++) { c.globalAlpha = 0.16; c.fillStyle = i % 3 ? '#d8f4e0' : '#1f6880'; dab(c, k.W * 0.49 + (hs(i) - 0.5) * 800, 120 + 330 * hs(i * 3), -0.1, 170, 26); } c.globalAlpha = 1; k.a('cl_far', k.W * 0.49 + 110, 486, 0.6, { al: 0.8 }); k.a('cl_stack', k.W * 0.49 - 170, 484, 0.62, { al: 0.85 }); k.fill('ou_sea', 470); }, function () { }, function (k) { k.fill('cv_wall', 0); }, function (k) { k.fill('in_rock', 590); }, function (k) { k.fill('cv_hang', -84); } ],
      over: [function (k) { var c = k.c, i; c.save(); c.globalCompositeOperation = 'screen'; var g = c.createRadialGradient(k.W * 0.49, 440, 20, k.W * 0.49, 440, 430); g.addColorStop(0, 'rgba(90,190,180,.5)'); g.addColorStop(1, 'rgba(40,120,130,0)'); c.fillStyle = g; c.fillRect(0, -80, k.W, 900); c.fillStyle = '#d8fff0'; for (i = 0; i < 60; i++) { c.globalAlpha = 0.3 * hs(i); dab(c, k.W * 0.49 + (hs(i * 3) - 0.5) * 560, 474 + hs(i * 7) * 110, 0, 30 + 40 * hs(i), 3); } c.restore(); }]
    },
    temple: {
      out: 1, ids: ['ou_sea', 'world/temple', 'ds_dune', 'ou_garrigue', 'ou_pear', 'ou_fg'], sea: 448, hz: [200, 520], calm: 0.5,
      planes: [
        function (k) { k.sky(450, 37); }, function (k) { k.fill('ou_sea', 448); }, function (k) { var W = k.W; if (!k.n) k.a('world/temple', W * 0.235, 604, 1.9); k.a('world/temple', W * (k.n ? 0.7 : 0.765), 606, k.n ? 2 : 2.3, { flip: 1 }); }, function (k) { k.fill('ou_garrigue', 592); if (!k.n) k.a('ou_pear', k.W * 0.94, 622, 0.84); },
        function (k) { if (k.n) return; k.a('ou_fg', k.W * 0.02, 800, 1); k.a('ou_fg', k.W * 0.985, 806, 0.94, { flip: 1 }); }
      ],
      far: function (k) { k.strip('ds_dune', 590, 0.8, 0.4); if (!k.n) k.a('world/temple', k.W * 0.49, 520, 0.8); }
    },
    mare: {
      out: 1, calm: 0.6, ids: ['ou_sea', 'co_bay', 'co_bay_lit', 'hb_boat', 'mr_rim'], sea: 420,
      planes: [ function (k) { k.sky(422, 67); }, function (k) { k.fill('ou_sea', 420); }, function (k) { k.a('hb_boat', k.W * 0.84, 500, 0.6); }, function (k) { k.fill('mr_rim', 588); }, function () { } ],
      far: function (k) { k.strip('co_bay', 426, 0.6, 0.18); }
    },
    strada: {
      out: 1, ids: ['ds_dune', 'hb_town', 'hb_town_lit', 'st_wall', 'st_road', 'world/carob', 'ou_pear', 'ou_fg'], hz: [220, 540],
      planes: [
        function (k) { k.sky(480, 71); }, function (k) { k.strip('hb_town', 500, 0.56, 0.36); k.strip('ds_dune', 640, 1, 0.6); }, function (k) { var x; if (!k.n) { k.a('world/carob', k.W * 0.11, 576, 2.4); k.a('world/carob', k.W * 0.9, 572, 2, { flip: 1 }); } for (x = -60; x < k.W; x += 498) k.a('st_wall', x, 600); }, function (k) { k.fill('st_road', 590); },
        function (k) { if (k.n) return; k.a('ou_fg', k.W * 0.02, 800, 1); k.a('ou_fg', k.W * 0.985, 806, 0.94, { flip: 1 }); }
      ]
    },
    storm: {
      out: 1, ids: ['ou_sea', 'cl_far', 'world/tower', 'ou_garrigue', 'ou_fg'], sea: 430,
      planes: [ function (k) { k.sky(432, 41); }, function (k) { k.fill('ou_sea', 430); }, function (k) { k.a('world/tower', k.W * (k.n ? 0.16 : 0.18), 606, 2.05); }, function (k) { k.fill('ou_garrigue', 592); }, function (k) { if (k.n) return; k.a('ou_fg', k.W * 0.02, 800, 1); k.a('ou_fg', k.W * 0.985, 806, 0.94, { flip: 1 }); } ],
      far: function (k) { k.a('cl_far', k.W * (k.n ? 0.5 : 0.62), 466, 0.92); }
    },
    tempesta: {
      out: 1, ids: ['is_rock', 'tp_deck', 'world/cloud_a', 'world/cloud_b', 'world/cloud_c', 'world/cloud_d'], hz: [200, 640], calm: 0.6,
      planes: [ function (k) { k.sky(700, 47); }, function (k) { clouds(k, 8, 400, 150, 1.7, 5); k.a('is_rock', k.W * 0.76, 320, 0.86); }, function (k) { clouds(k, 8, 600, 70, 1.9, 17); }, function (k) { k.fill('tp_deck', 592); }, function () { } ]
    },
    orologio: {                                              // always evening light in the clock hall
      hour: 'dusk', rich: 1, ids: ['w4/ck_deep', 'w4/ck_dial', 'w4/ck_hour', 'w4/ck_min', 'w4/ck_hall', 'w4/ck_g1', 'w4/ck_g2', 'w4/ck_g3', 'in_iron'],
      pools: function (W, n) { return [{ x: W * 0.52, y: 290, r: n ? 400 : 560, a: 0.8, f: 0.8, always: 1 }, { x: W * 0.46, y: 604, r: n ? 330 : 600, a: 0.74, f: 0.36, always: 1 }]; },
      planes: [
        function (k) { k.strip('w4/ck_deep', -90, 3.1); k.strip('w4/ck_hall', 560, 2.7, 0.55); }, function (k) { var x = k.W * 0.52, z = k.n ? 1.5 : 1.95; k.shade(x + 26, 300, 400 * z / 1.95, 330, '#2a1236', 0.1); k.a('w4/ck_dial', x, 268, z); [['w4/ck_hour', 5.2], ['w4/ck_min', 6.05]].forEach(function (q) { k.c.save(); k.c.translate(x, 268); k.c.rotate(q[1]); k.a(q[0], 0, 0, z * 0.8); k.c.restore(); }); if (!k.n) k.a('w4/ck_g2', k.W * 0.705, 236, 1.1); },
        function (k) { var W = k.W; k.a('w4/ck_g1', W * 0.1, 520, 1.3); k.a('w4/ck_g3', W * (k.n ? 0.28 : 0.215), 396, 1.05); if (!k.n) { k.a('w4/ck_g1', W * 0.9, 480, 1.5); k.a('w4/ck_g2', W * 0.79, 560, 0.9); } }, function (k) { k.fill('in_iron', 590); }, function () { }
      ]
    },
    serra: {
      rich: 1, ids: ['w4/fu_far', 'w4/fu_domes', 'sr_glass', 'sr_plants', 'in_iron', 'of_lamp'],
      pools: function (W, n) { return [{ x: W * 0.6, y: 330, r: n ? 360 : 560, a: 0.8, f: 0.9, hy: 104 }, { x: W * 0.44, y: 604, r: n ? 330 : 600, a: 0.74, f: 0.36 }]; },
      planes: [ function (k) { k.sky(470, 12); k.strip('w4/fu_far', 470, 2.5, 0.4); k.strip('w4/fu_domes', 520, 2.2, 0.52); }, function (k) { var i, n = k.n ? 3 : 7; k.fill('sr_glass', 0); for (i = 0; i < n; i++) k.a('sr_plants', k.W * (i + 0.5) / n, 420, 0.56, { flip: i % 2 }); k.c.fillStyle = '#4c5866'; k.c.fillRect(0, 418, k.W, 9); }, function (k) { (k.n ? [0.1, 0.92] : [0.11, 0.38, 0.65, 0.92]).forEach(function (u, i) { k.a('sr_plants', k.W * u, 602, 0.9, { flip: i % 2 }); }); k.a('of_lamp', k.W * 0.6, -84, 1); }, function (k) { k.fill('in_iron', 590); }, function () { } ]
    },
    cafe: {
      ids: ['of_wall', 'of_window', 'of_shelf', 'cf_bar', 'cf_coffee', 'cu_floor', 'of_lamp', 'of_oil', 'vw_town'],
      at: function (W, n) { return n ? [0.3, 0.72] : [0.36, 0.6, 0.84]; },
      pools: function (W, n) { return this.at(W, n).map(function (u) { return { x: W * u, y: 240, r: 330, a: 0.7, f: 0.9 }; }).concat({ x: W * 0.42, y: 604, r: n ? 330 : 600, a: 0.74, f: 0.36 }); },
      planes: [ function (k) { k.fill('of_wall', 0); if (!k.n) { k.view(k.W * 0.15 - 116, 98, 232, 238, null, true); k.a('of_window', k.W * 0.15, 214); } }, function (k) { k.a('of_shelf', k.W * 0.58, 236); if (!k.n) k.a('of_shelf', k.W * 0.86, 236, 1, { flip: 1 }); }, function (k) { this.at(k.W, k.n).forEach(function (u) { k.a(k.st.lights === false ? 'of_oil' : 'of_lamp', k.W * u, -84, 0.86); }); k.a('cf_bar', k.W * 0.74, 606, 1); k.a('cf_coffee', k.W * 0.86, 454, 0.9); }, function (k) { k.fill('cu_floor', 590); }, function () { } ]
    },
    officina: {
      ids: ['of_wall', 'of_window', 'of_board', 'of_shelf', 'of_lamp', 'of_oil', 'of_half', 'of_bench', 'of_tyres', 'of_hoist', 'of_floor', 'of_fg', 'vw_town'],
      at: function (W, n) { return { win: n ? W * 0.72 : W * 0.655, lamp: n ? W * 0.5 : W * 0.47, bench: n ? W * 0.12 : W * 0.262 }; },
      pools: function (W, n) { var p = this.at(W, n); return [{ x: p.lamp - 20, y: 260, r: n ? 360 : 590, a: 0.86, f: 0.82, hy: 104 }, { x: p.lamp + 10, y: 590, r: n ? 330 : 560, a: 0.74, f: 0.36 }]; },
      planes: [
        function (k) { var p = this.at(k.W, k.n); k.fill('of_wall', 0); k.view(p.win - 116, 98, 232, 238, null, true); k.a('of_window', p.win, 214); },
        function (k) { var W = k.W, n = k.n; k.a('of_board', n ? W * 0.16 : W * 0.262, 206, n ? 0.8 : 1); if (!n) k.a('of_shelf', W * 0.835, 236); k.shaft(this.at(W, n).win - 100, 120, 200, 540, 0.98); },
        function (k) { var W = k.W, p = this.at(W, k.n); if (!k.n) { k.a('of_hoist', W * 0.548, -84, 1); k.a('of_half', W * 0.765, 606, 1.02); } k.a(k.st.lights === false ? 'of_oil' : 'of_lamp', p.lamp, -84, 1.06); if (!k.D[2]) { k.c.fillStyle = '#a39a86'; k.c.globalAlpha = 0.75; k.c.beginPath(); if (k.st.lights === false) k.c.ellipse(p.lamp, 83, 17, 27, 0, 0, TAU); else k.c.ellipse(p.lamp, 105, 42, 11.5, 0, 0, TAU); k.c.fill(); k.c.globalAlpha = 1; } },
        function (k) { var W = k.W, p = this.at(W, k.n); k.fill('of_floor', 590); k.shade(p.bench, 606, 600, 18, '#1c1028', 0.14); k.a('of_bench', p.bench, 484); if (!k.n) { k.shade(W * 0.868, 612, 210, 16, '#1c1028', 0.14); k.a('of_tyres', W * 0.868, 614); } },
        function (k) { if (!k.n) k.a('of_fg', k.W * 0.128, -96, 1.15); }
      ]
    }
  };

  SET.night = SET.city;
  // small helpers of the sets
  function clouds(k, n, y, dy, s, seed) { for (var i = 0; i < n; i++) k.tint('world/cloud_' + 'abcd'.charAt((i + seed) % 4), k.W * (i + 0.3 + 0.4 * hs(seed + i)) / n, y + (hs(seed + i * 3) - 0.3) * dy, s * (0.8 + 0.5 * hs(i + seed)), k.tm.hor, 0.22, 0.92, i % 2); }
  function ember(c, x, y, r, seed) { c.save(); c.fillStyle = '#7a2a18'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.clip(); for (var i = 0; i < 46; i++) { c.globalAlpha = 0.85; c.fillStyle = ['#d8581e', '#f08a2c', '#ffc454', '#fff0b0'][floor(hs(seed + i) * 4 * (0.4 + 0.6 * i / 46))]; dab(c, x + (hs(seed + i * 3) - 0.5) * r * 1.5, y + r * 0.7 - hs(seed + i * 5) * r * 1.2, -PI / 2 + (hs(i) - 0.5) * 0.8, r * (0.4 + 0.4 * hs(i * 2)), r * 0.2); } c.restore(); }
  function candles(k, l, y) { var c = k.c; if (!k.D[2]) return; l.forEach(function (u, i) { var x = k.W * u, h = 12 + 12 * hs(i); c.fillStyle = '#e8d8b0'; c.fillRect(x - 3, y - h, 6, h); c.fillStyle = '#ffc860'; dab(c, x, y - h - 7, -PI / 2, 15, 6); c.fillStyle = '#fff6d0'; dab(c, x, y - h - 5, -PI / 2, 8, 3); k.glow(x, y - h - 6, 70, 0.55); }); }

  function ready(n) { return SET[n].ids.every(function (i) { return !!art(i); }); }
  var warned = {};
  function paint(c, name, i, W, tm, o) {
    var S = SET[name], k, f; if (!S || !S.planes[i] || !c || typeof document === 'undefined') return false; o = o || {};
    try {
      if (!ready(name)) return false; c.save(); try { if (S.hour) o = { time: S.hour, W: o.W, story: o.story }; k = Kit(c, W, tm, o, S.out); S.planes[i].call(S, k); if (S.out) { outside(S, k, i); return true; } f = S.pools ? S.pools(W, k.n) : []; if (S.inside !== false) grade(c, W, o, i === 4 ? [] : f, i === 0); if (S.over && S.over[i]) S.over[i].call(S, k); if (k.D[2] && f[0] && f[0].hy !== undefined && i === 2) halo(c, f[0]); if (!i && !S.rich) band(k); } finally { c.restore(); } return true;
    } catch (e) { if (!warned[name + i]) { warned[name + i] = 1; if (root.console && console.warn) console.warn('stageSets', name, i, e); } return false; }
  }
  // outdoors: plane 0 is the sky and has the hour already; sea, far land and ground get the light, then the haze, then the lamps
  function outside(S, k, i) {
    var c = k.c, f = S.pools ? S.pools(k, i) : [], b, q; if (!i) return;
    if (k.D[2] && k.o.time !== 'dusk' && (i === 2 || i === 3)) f = f.concat({ x: k.W * 0.44, y: i === 2 ? 520 : 612, r: k.n ? 420 : 640, a: i === 2 ? 0.22 : 0.4, f: i === 2 ? 0.5 : 0.3, always: 1, cool: 1 });   // moonlight where the people stand
    if (i === 1 && S.sea) { k.haze(S.sea + 170, S.sea, 0.4); grade(c, k.W, k.o, [], false, 1); k.haze(S.sea + 50, S.sea, 0.7); k.glitter(S.sea, 230); }
    if (S.far && i === 1) { b = cvs(c.canvas.width, c.canvas.height); q = b.getContext('2d'); q.setTransform(c.getTransform()); var z = Kit(q, k.W, k.tm, k.o, 1); S.far.call(S, z); grade(q, k.W, k.o, f, false, 1); z.haze(S.hz ? S.hz[0] : 60, S.hz ? S.hz[1] : 460, k.D[4]); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(b, 0, 0); c.restore(); b.width = 1; }
    else if (i !== 1 || !S.sea) { grade(c, k.W, k.o, i === 4 ? [] : f, false, 1); if (i === 1) k.haze(100, 520, k.D[4]); }
    if (i === 2) { k.haze(200, 640, k.D[5]); k.calm(S.calm == null ? 1 : S.calm); } else if (i === 1) k.calm(S.calm == null ? 0.55 : S.calm * 0.4);
    if (S.lit && i === 1) S.lit.call(S, k); if (S.over && S.over[i]) { S.over[i].call(S, k); if (i === 2) k.calm(0.7); }
  }
  // indoors the wall behind the people is calmer too
  function band(k) { k.calm(0.42, 330, 500); }
  function halo(c, p) { c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = '#ffb04c'; pool(c, { x: p.x, y: p.hy || p.y - 76, r: 120, a: 0.42, f: 1 }, 2); c.restore(); }
  // the picture behind heads: planes 0 to 2 nearer, then out of focus with broad soft strokes left in it; the middle is veiled
  function soft(c, name, w, h, tm, o) {
    var S = SET[name], W, q, t, x, i, a, b, y; if (!S || typeof document === 'undefined') return false; o = o || {};
    try {
      if (!ready(name)) return false; W = w / h * 880; q = h / 880; t = cvs(w, h); x = t.getContext('2d');
      for (i = 0; i < 4; i++) { a = cvs(w, h); y = a.getContext('2d'); y.setTransform(q, 0, 0, q, 0, 80 * q); if (!paint(y, name, i, W, tm, o)) return false; x.drawImage(a, 0, 0); a.width = 1; }
      b = cvs(w / 5, h / 5); y = b.getContext('2d'); y.imageSmoothingEnabled = true; y.drawImage(t, 0, 0, b.width, b.height); a = cvs(w / 11, h / 11); y = a.getContext('2d'); y.imageSmoothingEnabled = true; y.drawImage(b, 0, 0, a.width, a.height);
      c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(b, 0, 0, w, h); c.globalAlpha = 0.72; c.drawImage(a, 0, 0, w, h); c.globalAlpha = 1; var d = y.getImageData(floor(a.width * 0.42), floor(a.height * 0.45), 1, 1).data; c.fillStyle = 'rgb(' + round(d[0] * 0.8) + ',' + round(d[1] * 0.78) + ',' + round(d[2] * 0.84) + ')';
      for (i = 0; i < 40; i++) { c.globalAlpha = 0.07; dab(c, w * (0.44 + (hs(i) - 0.5) * 0.3), h * (0.5 + (hs(i + 7) - 0.5) * 0.5), -0.4 + hs(i + 3) * 0.5, w * 0.24, h * 0.13); } c.restore(); t.width = a.width = b.width = 1; return true;
    } catch (e) { return false; }
  }
  RB.stageSets = {
    has: function (n) { return !!SET[n]; }, names: function () { return Object.keys(SET); }, ids: function (n) { return SET[n] ? SET[n].ids.map(function (i) { return i.indexOf('/') < 0 ? 'sets/' + i : i; }) : []; },
    key: function (n) { try { return SET[n] && ready(n) ? 'p' : ''; } catch (e) { return ''; } },
    preload: function (l) { var ids = []; [].concat(l || []).forEach(function (n) { if (SET[n]) RB.stageSets.ids(n).forEach(function (i) { if (ids.indexOf(i) < 0 && RB.artIndex && RB.artIndex[i]) ids.push(i); }); }); try { return ids.length && RB.paint && RB.paint.preload ? Promise.resolve(RB.paint.preload(ids)) : Promise.resolve(); } catch (e) { return Promise.resolve(); } },
    paint: paint, soft: soft, release: function () { try { if (RB.paint && RB.paint.release) RB.paint.release('sets'); } catch (e) { /* nothing to free */ } }
  };
})();
