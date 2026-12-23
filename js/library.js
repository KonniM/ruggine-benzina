/* library.js — RB.library: "La Biblioteca", Malta's rescued library, where the skill tree grows.
   A two-storey reading room (canvas, one-point perspective, our own drawing) around a glass atrium with golden timber;
   the tree inside the atrium IS the skill tree of RB.skills (skills.js). Studying at a desk = 3 questions of
   RB.italian; 2 right answers learn the node. Shelves: glossary of the words met, grammar rules, secret books.
   RB.library.open(done) shows the overlay, done() runs when it closes. Must be loaded BEFORE ui.js (keyboard). */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var RB = root.RB = root.RB || {};
  var HAS_DOM = typeof document !== 'undefined' && !!document.createElement;
  var TAU = Math.PI * 2;

  // ------------------------------------------------------------------ helpers
  function L3(it, de, es) { return { it: it, de: de, es: es }; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function log(e) { if (root.console && root.console.error) root.console.error('[library]', e); }
  function settings() { return (RB.save && RB.save.settings) || {}; }
  function lang() { var l = settings().learn; return (l === 'de' || l === 'es') ? l : 'it'; }
  function hlang() { return lang() === 'de' ? 'it' : 'de'; }
  function M(o) { return o == null ? '' : (typeof o !== 'object' ? String(o) : (o[lang()] || o.it || '')); }
  function H(o) { return o == null || typeof o !== 'object' ? '' : (o[hlang()] || ''); }
  function helpShown() { return settings().german !== 'hide'; }
  function pair(o, tag) { var m = M(o), h = H(o), t = tag || 'b'; return '<' + t + '>' + esc(m) + '</' + t + '>' + (h && h !== m && helpShown() ? '<span class="lib-h">' + esc(h) + '</span>' : ''); }
  function sfx(n, alt) {
    try {
      var a = RB.audio; if (!a || !a.sfx) return;
      if (a.sfxNames && a.sfxNames().indexOf(n) < 0) n = alt || 'click';
      a.sfx(n);
    } catch (e) { }
  }
  function say(text, l) { try { if (settings().tts !== false && RB.italian && RB.italian.speak) RB.italian.speak(text, 0.95, { lang: l || lang(), prio: 1 }); } catch (e) { } }
  function calm() { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function hash(i, j) { var v = Math.sin(i * 127.1 + (j || 0) * 311.7) * 43758.5453; return v - Math.floor(v); }
  function rgb(h) { h = String(h); if (h.charAt(0) === 'r') return h.match(/[\d.]+/g).slice(0, 3).map(Number); h = h.replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; var n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { a = rgb(a); b = rgb(b); return 'rgb(' + Math.round(lerp(a[0], b[0], t)) + ',' + Math.round(lerp(a[1], b[1], t)) + ',' + Math.round(lerp(a[2], b[2], t)) + ')'; }
  function hexA(h, a) { h = rgb(h); return 'rgba(' + h[0] + ',' + h[1] + ',' + h[2] + ',' + a + ')'; }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function SK() { return RB.skills || null; }

  // ------------------------------------------------------------------ state
  var ui = { el: null, open: false, view: 'room', done: null, W: 0, H: 0, dpr: 1, t: 0, last: 0, raf: 0, cam: null, from: null, to: null, k: 1, dur: 1,
    branch: null, node: null, study: null, line: null, lineT: 0, grow: null, dirty: true, shelf: 'words', q: '', more: 1, topic: null, book: null, focus: null, ask: false, catT: -9 };
  var forced = {};                                     // tests: hour, weather, still

  // ------------------------------------------------------------------ light: time of day and weather outside
  var LIGHT = {
    dawn:   { s0: '#8d9db4', s1: '#ffd6a0', far: '#c99a86', near: '#8e6470', dune: '#c98a5a', duneS: '#7d5464', mul: '#ffeedd', beam: 0.22, beamC: '255,206,142', lamp: 0.35, star: 0, sun: 0.6 },
    day:    { s0: '#b3b48e', s1: '#ffdd94', far: '#dcb98c', near: '#b98a6c', dune: '#e0a864', duneS: '#a96a58', mul: '#ffffff', beam: 0.24, beamC: '255,222,150', lamp: 0.12, star: 0, sun: 0.85 },
    golden: { s0: '#8f7f9c', s1: '#ffb45c', far: '#b9705a', near: '#75424e', dune: '#d07f3c', duneS: '#7a3f4c', mul: '#ffe0bc', beam: 0.34, beamC: '255,176,84', lamp: 0.5, star: 0, sun: 1 },
    night:  { s0: '#0c1a2e', s1: '#2a5560', far: '#1b3a45', near: '#122a33', dune: '#24434c', duneS: '#142a33', mul: '#6f97a4', beam: 0.07, beamC: '160,200,235', lamp: 1, star: 1, sun: 0 }
  };
  function hourNow() { return forced.hour != null ? forced.hour : new Date().getHours() + new Date().getMinutes() / 60; }
  function lightName() { var h = hourNow(); return h < 5.5 || h >= 20 ? 'night' : (h < 8 ? 'dawn' : (h < 17 ? 'day' : 'golden')); }
  function wx() { if (forced.weather) return forced.weather; var d = new Date(); return ['clear', 'clear', 'rain', 'clear', 'dust'][(d.getDate() * 7 + (d.getHours() / 6 | 0)) % 5]; }

  // ------------------------------------------------------------------ one-point perspective (metres: x right, y up, z into the room)
  var cam = null, ctx = null;
  var NEAR = 0.35;
  function PX(x, z) { return cam.cx + cam.f * (x - cam.x) / (z - cam.z); }
  function PY(y, z) { return cam.hy - cam.f * (y - cam.y) / (z - cam.z); }
  function PS(z) { return cam.f / (z - cam.z); }
  function poly(p, fill, alpha) {                      // p = [[x,y,z],...]; clipped against the near plane
    var n = p.length, out = [], zn = cam.z + NEAR, i, a, b, t;
    for (i = 0; i < n; i++) {
      a = p[i]; b = p[(i + 1) % n];
      if (a[2] >= zn) out.push(a);
      if ((a[2] >= zn) !== (b[2] >= zn)) { t = (zn - a[2]) / (b[2] - a[2]); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), zn]); }
    }
    if (out.length < 3) return false;
    ctx.beginPath();
    for (i = 0; i < out.length; i++) { var X = PX(out[i][0], out[i][2]), Y = PY(out[i][1], out[i][2]); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
    ctx.closePath();
    if (alpha != null) ctx.globalAlpha = alpha;
    ctx.fillStyle = fill; ctx.fill();
    if (alpha != null) ctx.globalAlpha = 1;
    return true;
  }
  function vis(z) { return z > cam.z + NEAR; }
  function rectZ(x0, y0, x1, y1, z, fill, alpha) {     // rectangle facing the camera
    if (!vis(z)) return;
    var a = PX(x0, z), b = PX(x1, z), c = PY(y1, z), d = PY(y0, z);
    if (b < -5 || a > ui.W + 5 || d < -5 || c > ui.H + 5) return;
    if (alpha != null) ctx.globalAlpha = alpha;
    ctx.fillStyle = fill; ctx.fillRect(a, c, Math.max(0.6, b - a), Math.max(0.6, d - c));
    if (alpha != null) ctx.globalAlpha = 1;
  }
  function wallX(x, y0, y1, z0, z1, fill, alpha) { poly([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], fill, alpha); }
  function flat(x0, x1, y, z0, z1, fill, alpha) { poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], fill, alpha); }
  function box(x0, y0, z0, x1, y1, z1, front, side, top, under) {
    if (z1 <= cam.z + NEAR) return;
    if (top && y1 < cam.y) flat(x0, x1, y1, z0, z1, top);
    if (y0 > cam.y) flat(x0, x1, y0, z0, z1, under || side || front);
    if (typeof side === 'string') side = x1 < cam.x ? mix(side, '#ffd489', 0.34 * sun()) : (x0 > cam.x ? mix(side, '#3a2a48', 0.36) : side);
    if (typeof front === 'string') front = mix(front, '#54364e', 0.16);
    if (side) { if (x1 < cam.x) wallX(x1, y0, y1, z0, z1, side); else if (x0 > cam.x) wallX(x0, y0, y1, z0, z1, side); }
    rectZ(x0, y0, x1, y1, z0, front);
  }
  function sun() { return LT && LT.sun ? LT.sun * (wx() === 'rain' ? 0.2 : (wx() === 'dust' ? 0.5 : 1)) : 0; }
  // contact shadow on the floor: plum, never grey
  function shade(x0, x1, z0, z1, a, y) { y = y || 0.004; for (var i = 5; i >= 0; i--) flat(x0 - i * 0.055, x1 + i * 0.055, y, z0 - 0.06 - i * 0.05, z1 + i * 0.03, 'rgba(44,24,52,' + a * 0.36 + ')'); }
  function lineg(x0, y0, x1, y1, stops) { var g = ctx.createLinearGradient(x0, y0, x1, y1); for (var i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]); return g; }
  function glow(x, y, r, rgbS, a) {
    if (!(r > 0.5) || !isFinite(x + y + r)) return;
    var g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + rgbS + ',' + a + ')'); g.addColorStop(0.4, 'rgba(' + rgbS + ',' + a * 0.35 + ')'); g.addColorStop(1, 'rgba(' + rgbS + ',0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // ------------------------------------------------------------------ materials
  var C = {
    beech: '#c98f52', beechL: '#f0c07a', beechD: '#94603a', beechDD: '#5f3a34',
    gold: '#e09a24', goldL: '#ffcf66', goldD: '#a4601c', goldDD: '#6b3a24',
    white: '#ead6b2', whiteS: '#b39c8a', whiteD: '#8a7f84', steel: '#b8b09c', steelD: '#6f6a70', carpet: '#5f6365', carpetD: '#3c4248', dark: '#2a2028'
  };
  var TEX = {};
  // a bookcase front with five shelves, baked once per seed
  function bookTex(seed) {
    if (TEX['b' + seed]) return TEX['b' + seed];
    var w = 220, h = 250, cv = mk(w, h), c = cv.getContext('2d'); if (!c) return cv;
    var COLS = ['#8a3a2a', '#b45a32', '#2f5058', '#4a6248', '#cf9a40', '#55384e', '#e6cf9e', '#263840', '#94683a', '#c0623c', '#5a7470', '#dfb468', '#43342f', '#702a32'];
    c.fillStyle = '#3a2716'; c.fillRect(0, 0, w, h);
    var rows = 5, rh = (h - 14) / rows;
    for (var r = 0; r < rows; r++) {
      var y1 = 8 + rh * (r + 1) - 6, x = 9, k = 0, base = (seed * 3 + r * 5) % COLS.length;
      var g = c.createLinearGradient(0, y1 - rh + 6, 0, y1); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,.1)'); c.fillStyle = g; c.fillRect(8, y1 - rh + 6, w - 16, rh - 6);
      while (x < w - 12) {
        var u = hash(seed * 17 + r, k++), bw = 4 + u * 6, bh = rh * (0.62 + 0.24 * hash(seed + r * 9, k * 3));
        if (u > 0.95) { x += bw * 1.6; continue; }
        c.fillStyle = COLS[(base + (hash(k, seed + r) < 0.55 ? (k / 7 | 0) : k * 3)) % COLS.length];
        if (u < 0.05) { c.save(); c.translate(x + bw, y1); c.rotate(-0.22); c.fillRect(-bw, -bh, bw, bh); c.restore(); x += bw + 7; continue; }
        c.fillRect(x, y1 - bh, bw - 0.8, bh);
        c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x, y1 - bh, 1.2, bh);
        c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x + bw - 2, y1 - bh, 1.2, bh);
        if (u > 0.4) { c.fillStyle = u > 0.7 ? 'rgba(255,226,150,.75)' : 'rgba(245,240,225,.8)'; c.fillRect(x + 1, y1 - bh * 0.72, bw - 3, 3); c.fillRect(x + 1, y1 - bh * 0.25, bw - 3, 5); }
        x += bw;
      }
      c.fillStyle = C.beech; c.fillRect(0, y1, w, 6); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, y1 + 5, w, 2);
    }
    c.fillStyle = C.beech; c.fillRect(0, 0, 8, h); c.fillRect(w - 8, 0, 8, h); c.fillRect(0, 0, w, 8);
    c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(0, 0, w, 2); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(7, 8, 2, h);
    return (TEX['b' + seed] = cv);
  }
  function texZ(cv, x0, y0, x1, y1, z) { if (!vis(z)) return; var a = PX(x0, z), b = PX(x1, z), c = PY(y1, z), d = PY(y0, z); if (b < 0 || a > ui.W || d < 0 || c > ui.H) return; ctx.drawImage(cv, a, c, b - a, d - c); }
  // texture on a wall x = const, drawn as vertical slices
  function texX(cv, x, y0, y1, z0, z1) {
    z0 = Math.max(z0, cam.z + NEAR); if (z1 <= z0) return;
    var a = PX(x, z0), b = PX(x, z1), n = clamp(Math.ceil(Math.abs(b - a) / 3), 1, 90), len = z1 - z0;
    for (var i = 0; i < n; i++) {
      // equal steps on the screen → perspective-correct z
      var s0 = lerp(a, b, i / n), s1 = lerp(a, b, (i + 1) / n), zA = cam.z + cam.f * (x - cam.x) / (s0 - cam.cx), zB = cam.z + cam.f * (x - cam.x) / (s1 - cam.cx), zm = (zA + zB) / 2;
      var u0 = clamp((zA - z0) / len, 0, 1), u1 = clamp((zB - z0) / len, 0, 1), l = Math.min(s0, s1), w = Math.abs(s1 - s0) + 0.7;
      ctx.drawImage(cv, Math.min(u0, u1) * cv.width, 0, Math.max(1, Math.abs(u1 - u0) * cv.width), cv.height, l, PY(y1, zm), w, PY(y0, zm) - PY(y1, zm));
    }
  }

  // ------------------------------------------------------------------ outside: sky, sea and a limestone town
  var LT = null;
  function backdrop() {
    var W = ui.W, Hh = ui.H, y = PY(1.2, cam.z + 90), i;
    ctx.fillStyle = lineg(0, y - Hh * 0.75, 0, y, [0, LT.s0, 1, LT.s1]); ctx.fillRect(0, 0, W, Hh);
    if (LT.star) for (i = 0; i < 70; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.6 * hash(i, 3)) + ')'; ctx.fillRect(hash(i, 1) * W, hash(i, 2) * y * 0.95, 1.4, 1.4); }
    var w = wx();
    if (w === 'clear' && !LT.star) { glow(cam.cx + W * 0.13, y - Hh * 0.42, Hh * 0.36, LT.beamC, 0.8); }
    if (LT.star) { ctx.fillStyle = '#f4ecd2'; ctx.beginPath(); ctx.arc(cam.cx + W * 0.10, y - Hh * 0.40, Hh * 0.026, 0, TAU); ctx.fill(); glow(cam.cx + W * 0.10, y - Hh * 0.40, Hh * 0.2, '220,226,255', 0.35); }
    // town silhouette in two layers: domes, bell towers, flat roofs
    for (var l = 0; l < 2; l++) {
      var s = Hh * (l ? 0.11 : 0.075), base = y + (l ? Hh * 0.05 : 0), off = -cam.x * (l ? 9 : 5);
      ctx.fillStyle = l ? mix(LT.near, LT.s1, 0.35) : mix(LT.far, LT.s1, 0.55);
      ctx.beginPath(); ctx.moveTo(-10, Hh);
      for (i = -2; i < 26; i++) {
        var bw = s * 0.95, x = cam.cx + off + (i - 12) * bw, u = hash(i, l + 5), h = s * (0.35 + 0.6 * u);
        ctx.lineTo(x, base - h);
        if (u > 0.82) { ctx.lineTo(x + bw * 0.15, base - h); ctx.bezierCurveTo(x + bw * 0.15, base - h - s * 0.62, x + bw * 0.85, base - h - s * 0.62, x + bw * 0.85, base - h); }
        else if (u < 0.14) { ctx.lineTo(x, base - h - s * 0.9); ctx.lineTo(x + bw * 0.16, base - h - s * 1.15); ctx.lineTo(x + bw * 0.32, base - h - s * 0.9); ctx.lineTo(x + bw * 0.32, base - h); }
        ctx.lineTo(x + bw, base - h);
      }
      ctx.lineTo(W + 10, Hh); ctx.closePath(); ctx.fill();
      if (LT.star) for (i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(255,205,120,.75)'; ctx.fillRect(hash(i, 8 + l) * W, base - s * 0.45 * hash(i, 9), 1.8, 2.2); }
    }
    for (l = 0; l < 3; l++) {                          // dunes swallow the town: lit flank, plum shadow flank
      var dy = y + Hh * (0.03 + l * 0.075), amp = Hh * (0.045 + l * 0.02), sh = -cam.x * (12 + l * 8);
      for (i = -1; i < 5; i++) {
        var dx = cam.cx + sh + (i - 1.6 + l * 0.37) * W * 0.34, dw = W * 0.30, pk = dx + dw * (0.1 - 0.3 * hash(i, l + 50)), hy = dy - amp * (0.7 + 0.8 * hash(i, l + 60));
        ctx.fillStyle = mix(LT.dune, LT.s1, 0.5 - l * 0.2); ctx.beginPath(); ctx.moveTo(dx - dw, dy + amp); ctx.quadraticCurveTo(pk - dw * 0.4, dy, pk, hy); ctx.quadraticCurveTo(pk + dw * 0.5, dy - amp * 0.1, dx + dw, dy + amp); ctx.lineTo(dx + dw, Hh); ctx.lineTo(dx - dw, Hh); ctx.fill();
        ctx.fillStyle = mix(LT.duneS, LT.s1, 0.46 - l * 0.18); ctx.beginPath(); ctx.moveTo(dx - dw, dy + amp); ctx.quadraticCurveTo(pk - dw * 0.4, dy, pk, hy); ctx.quadraticCurveTo(pk - dw * 0.06, dy, pk - dw * 0.2, dy + amp * 1.6); ctx.fill();
      }
    }
    if (w === 'rain') { ctx.fillStyle = 'rgba(70,96,108,.42)'; ctx.fillRect(0, 0, W, Hh); }
    if (w === 'dust') { ctx.fillStyle = 'rgba(224,150,74,.36)'; ctx.fillRect(0, 0, W, Hh); }
  }

  // ------------------------------------------------------------------ the room
  var AT = { x: 4.7, z0: 17, z1: 25, top: 8.6 }, TZ = 21, CEIL = 7.6, GAL = 3.75, GX = -5.7, RX = 8.7;
  var GRY = [0, 1.05, 1.9, 2.75, 3.75, 4.75, 5.6, 6.45, 7.6];
  // golden timber grid in the plane z (front or back of the atrium)
  function gridZ(z, a, d, xs, ys) {
    if (a <= 0.01) return; ctx.globalAlpha = a;
    var i, t = 0.16;
    for (i = 0; i < ys.length; i++) {
      var th = (i === 0 || ys[i] === GAL || i === ys.length - 1) ? 0.16 : 0.052;
      if (ys[i] + th < cam.y) flat(-AT.x, AT.x, ys[i] + th, z, z + d, C.goldL); else if (ys[i] - th > cam.y) flat(-AT.x, AT.x, ys[i] - th, z, z + d, C.goldDD);
      ctx.globalAlpha = a; rectZ(-AT.x, ys[i] - th, AT.x, ys[i] + th, z, C.gold); ctx.globalAlpha = a;
      rectZ(-AT.x, ys[i] + th - 0.045, AT.x, ys[i] + th, z, C.goldL);
    }
    for (i = 0; i < xs.length; i++) {
      var x = xs[i];
      if (x + t < cam.x) wallX(x + t, 0, CEIL, z, z + d, C.goldD); else if (x - t > cam.x) wallX(x - t, 0, CEIL, z, z + d, C.goldD);
      ctx.globalAlpha = a; rectZ(x - t, 0, x + t, CEIL, z, C.gold); rectZ(x - t, 0, x - t + 0.06, CEIL, z, C.goldL); rectZ(x + t - 0.05, 0, x + t, CEIL, z, C.goldD);
    }
    ctx.globalAlpha = 1;
  }
  // everything behind the front glass, without the tree
  function drawBack() {
    backdrop();
    var z = AT.z1, i, near = clamp((cam.z - 4) / 8, 0, 1);
    // the far side of the building beyond the courtyard: a pale gallery with lit shelves
    rectZ(-AT.x - 9, -0.2, AT.x + 9, 0.9, z + 9, LT.star ? '#1a2c3a' : '#cdb490');
    for (i = -1; i <= 1; i += 2) {
      rectZ(i < 0 ? -AT.x - 9 : 2.1, GAL - 0.3, i < 0 ? -2.1 : AT.x + 9, GAL, z + 6, LT.star ? '#2a4152' : '#ecd3a4');
      for (var k = 0; k < 4; k++) { ctx.globalAlpha = 0.75; texZ(bookTex(20 + k), i * (3.1 + k * 1.9) - 0.85, GAL, i * (3.1 + k * 1.9) + 0.85, GAL + 1.7, z + 6.4); ctx.globalAlpha = 1; }
      for (k = 0; k < 5; k++) rectZ(i < 0 ? -AT.x - 9 : 2.1, GAL + 0.25 + k * 0.2, i < 0 ? -2.1 : AT.x + 9, GAL + 0.275 + k * 0.2, z + 5.9, LT.star ? '#46527a' : '#c3c9cd');
    }
    ctx.fillStyle = LT.star ? 'rgba(16,26,54,.45)' : 'rgba(250,214,140,' + (0.3 + 0.08 * near) + ')'; ctx.fillRect(0, 0, ui.W, ui.H);
    // gravel court, stones, small herbs
    flat(-AT.x, AT.x, 0, AT.z0, AT.z1, LT.star ? '#3d4c58' : '#dcb981');
    for (i = 0; i < 260; i++) {
      var gx = (hash(i, 1) * 2 - 1) * AT.x, gz = AT.z0 + hash(i, 2) * (AT.z1 - AT.z0), s = PS(gz); if (!vis(gz + 0.2)) continue;
      ctx.fillStyle = hash(i, 3) > 0.5 ? 'rgba(255,240,200,.55)' : 'rgba(120,76,72,.42)'; ctx.beginPath(); ctx.ellipse(PX(gx, gz), PY(0, gz), s * 0.09 * (0.4 + hash(i, 4)), s * 0.035, 0, 0, TAU); ctx.fill();
    }
    for (i = 0; i < 9; i++) { gx = [-3.9, -3.1, 3.4, 4.1, -2.3, 2.6, -4.2, 3.9, 1.7][i]; gz = AT.z1 - 0.7 - hash(i, 6) * 5; tuft(gx, 0, gz, 0.55 + 0.4 * hash(i, 7), i); }
    // warm light falling on the back grid
    gridZ(z, 1, 0.18, [-AT.x, -1.6, 1.6, AT.x], GRY);
    for (i = -1; i <= 1; i += 2) {                     // side walls of the glass box
      for (k = 0; k < GRY.length; k++) wallX(i * AT.x, GRY[k] - 0.08, GRY[k] + 0.08, AT.z0, AT.z1, k % 2 ? C.goldD : '#c07a20', 0.95);
      for (k = 1; k < 4; k++) wallX(i * AT.x, 0, CEIL, AT.z0 + k * 2, AT.z0 + k * 2 + 0.16, C.goldD);
    }
    // skylight ribs
    for (k = 0; k < 5; k++) { flat(-AT.x, AT.x, CEIL, AT.z0 + k * 2 - 0.09, AT.z0 + k * 2 + 0.09, C.goldD, 0.9); }
    for (k = -1; k <= 1; k++) flat(k * 2.35 - 0.07, k * 2.35 + 0.07, CEIL, AT.z0, AT.z1, C.goldDD, 0.7);
    if (near < 1) { ctx.fillStyle = LT.star ? 'rgba(20,30,60,' + 0.12 * (1 - near) + ')' : 'rgba(255,250,232,' + 0.10 * (1 - near) + ')'; }
  }
  function tuft(x, y, z, s, seed) {
    if (!vis(z)) return; var p = PS(z) * s, X = PX(x, z), Y = PY(y, z);
    for (var i = 0; i < 11; i++) { var a = -Math.PI / 2 + (i - 5) * 0.2, l = p * (0.55 + 0.45 * hash(seed, i)); ctx.strokeStyle = i % 2 ? '#5d8a45' : '#87ab58'; ctx.lineWidth = Math.max(0.7, p * 0.05); ctx.beginPath(); ctx.moveTo(X, Y); ctx.quadraticCurveTo(X + Math.cos(a) * l * 0.4, Y + Math.sin(a) * l * 0.8, X + Math.cos(a) * l, Y + Math.sin(a) * l * 0.75); ctx.stroke(); }
  }
  // the golden window wall along the right side
  function rightWall() {
    var x = RX, z, k, zs = [], z0 = -1, step = 2.3;
    for (z = z0; z < AT.z0; z += step) zs.push(z);
    wallX(x, 0, CEIL, Math.max(z0, cam.z + NEAR), AT.z0, LT.star ? 'rgba(30,44,84,.35)' : 'rgba(255,255,250,.28)');
    for (k = 0; k < GRY.length; k++) {
      var th = (k === 0 || GRY[k] === GAL || k === GRY.length - 1) ? 0.2 : 0.08;
      wallX(x, GRY[k] - th, GRY[k] + th, z0, AT.z0, C.gold); wallX(x, GRY[k] + th - 0.05, GRY[k] + th, z0, AT.z0, C.goldL);
      if (GRY[k] + th < cam.y) flat(x - 0.16, x, GRY[k] + th, z0, AT.z0, C.goldL); else flat(x - 0.16, x, GRY[k] - th, z0, AT.z0, C.goldDD);
    }
    box(x - 0.24, 0, AT.z0 - 0.4, x + 0.3, CEIL, AT.z0, C.gold, C.goldD, null);
    for (k = zs.length - 1; k >= 0; k--) box(x - 0.2, 0, zs[k], x + 0.02, CEIL, zs[k] + 0.34, C.goldD, C.gold, null);
  }
  function drawRoom() {                                // everything in front of (and beside) the atrium
    var i, k, z, fade = 1 - clamp((cam.z - 5) / 5, 0, 1), W = ui.W;
    var FL = lineg(0, PY(0, AT.z0), 0, ui.H, [0, '#a8967c', 0.2, '#7f7a74', 0.55, '#55595e', 1, '#33383f']);
    // glass front of the atrium
    if (fade > 0) {
      ctx.globalAlpha = fade * (LT.star ? 0.10 : 0.13); ctx.fillStyle = '#eaf6f4';
      for (i = 0; i < 3; i++) { var g0 = PX(-3.4 + i * 3.1, AT.z0), sc = PS(AT.z0), yb = PY(0.2, AT.z0), yt = PY(7.4, AT.z0); ctx.beginPath(); ctx.moveTo(g0, yb); ctx.lineTo(g0 + sc * 0.7, yb); ctx.lineTo(g0 + sc * 2.2, yt); ctx.lineTo(g0 + sc * 1.5, yt); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    gridZ(AT.z0, fade, 0.2, [-AT.x, -1.6, 1.6, AT.x], GRY);
    // wall beside the atrium, windows under the gallery
    rectZ(-13, 0, -AT.x - 0.16, CEIL, AT.z0, C.white); rectZ(AT.x + 0.16, 0, RX + 0.3, CEIL, AT.z0, C.white);
    for (i = 0; i < 4; i++) { rectZ(-12.6 + i * 1.9, 1.0, -11 + i * 1.9, 2.9, AT.z0 - 0.01, LT.star ? '#1d3a50' : '#ffe9b0'); rectZ(-12.6 + i * 1.9, 1.0, -11 + i * 1.9, 1.5, AT.z0 - 0.015, LT.star ? '#1a2c38' : '#d99c5a'); }
    [[-13, -AT.x - 0.16], [AT.x + 0.16, RX]].forEach(function (w) { if (!vis(AT.z0)) return; var t = PY(CEIL, AT.z0), b = PY(0, AT.z0); rectZ(w[0], 0, w[1], CEIL, AT.z0 - 0.005, lineg(0, t, 0, b, [0, 'rgba(84,54,84,.46)', 0.2, 'rgba(96,66,84,.16)', 0.6, 'rgba(96,66,84,.05)', 1, 'rgba(84,52,60,.40)'])); });
    worn(); doorway();
    // under the small gallery: shelves, a tall window, a wall clock from a railway station
    if (vis(AT.z0)) { var ks = PS(AT.z0), kx = PX(AT.x + 2.1, AT.z0), ky = PY(6.75, AT.z0), hh = hourNow() % 12; ctx.fillStyle = '#3b3f45'; ctx.beginPath(); ctx.arc(kx, ky, ks * 0.42, 0, TAU); ctx.fill(); ctx.fillStyle = '#fbf7ea'; ctx.beginPath(); ctx.arc(kx, ky, ks * 0.35, 0, TAU); ctx.fill(); ctx.strokeStyle = '#23262b'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, ks * 0.05); [[hh / 12, 0.18], [hh % 1, 0.28]].forEach(function (q) { var a = q[0] * TAU - Math.PI / 2; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + Math.cos(a) * ks * q[1], ky + Math.sin(a) * ks * q[1]); ctx.stroke(); }); }
    // far left wall: a band of windows
    wallX(-13, 0, CEIL, cam.z + NEAR, AT.z0, C.whiteS);
    for (z = 0; z < 17; z += 2.1) { wallX(-12.99, 1.0, 3.0, z, z + 1.8, LT.star ? '#1d3a50' : '#ffe6a8'); wallX(-12.98, 1.0, 1.7, z, z + 1.8, LT.star ? '#1a2c36' : '#dba35c'); wallX(-12.99, 5.0, 6.6, z, z + 1.8, LT.star ? '#1d3a50' : '#ffedc0'); }
    // floor with a light reflection of the atrium
    flat(-13, RX, 0, cam.z + NEAR, AT.z0, FL);
    ctx.globalAlpha = LT.star ? 0.08 : 0.2; flat(-3.6, 3.6, 0.002, 9.5, AT.z0, lineg(0, PY(0, AT.z0), 0, PY(0, Math.max(9.5, cam.z + 1)), [0, 'rgba(255,243,206,1)', 1, 'rgba(255,243,206,0)'])); ctx.globalAlpha = 1;
    for (z = 2; z < 17; z += 1.5) flat(-13, RX, 0.001, z, z + 0.02, 'rgba(30,16,36,.10)');
    sunFloor(); tracks(); drift(6.5, 15.7, 2.1, 0.5, 1); drift(4.6, 14.6, 1.3, 0.2, 2); drift(-5.2, 16.4, 1.4, 0.26, 3);
    // ceiling with long light strips, a patched hole and salvaged lamps
    flat(-13, RX, CEIL, cam.z + NEAR, AT.z0, lineg(0, 0, 0, PY(CEIL, AT.z0), [0, '#4a434e', 0.45, '#8a7a76', 1, '#e0c496']));
    [-11.5, -9.6, -7.7, -4.2, 4.4, 6.6].forEach(function (lx) { flat(lx - 0.22, lx + 0.22, CEIL - 0.02, cam.z + NEAR, 16.4, 'rgba(255,226,160,.30)'); flat(lx - 0.09, lx + 0.09, CEIL - 0.03, cam.z + NEAR, 16.4, LT.star ? '#8e8a80' : '#ffeec0'); });
    roofPatch();
    rightWall();
    underGallery();
    gallery();
    furniture();
    clutter();
    drift(-4.2, 7.0, 1.0, 0.13, 5); drift(3.4, 5.2, 1.5, 0.16, 6);
    hangLamps();
    foreground();
    ctx.globalAlpha = 1;
  }
  // low sun through the timber grid of the right wall: hard light planes on the floor
  function sunFloor() {
    var a = sun(), z, k; if (a <= 0.05) return; var K = 1.55, D = 0.5;
    ctx.globalCompositeOperation = 'source-over';
    for (z = -1; z < 17; z += 2.3) for (k = 0; k < GRY.length - 1; k++) {
      var y0 = GRY[k] + 0.1, y1 = GRY[k + 1] - 0.1, q = [[RX - y0 * K, 0.003, z + 0.36 - y0 * D], [RX - y0 * K, 0.003, z + 2.2 - y0 * D], [RX - y1 * K, 0.003, z + 2.2 - y1 * D], [RX - y1 * K, 0.003, z + 0.36 - y1 * D]];
      q.forEach(function (c) { c[2] = Math.min(c[2], AT.z0); });
      poly(q, LT === LIGHT.golden ? '#ffa94e' : '#ffcf7c', (0.62 - k * 0.055) * a);
    }
  }
  // the door to the desert: always open, the sand has long since come in to read
  function doorway() {
    var z = AT.z0 - 0.03, x0 = 5.75, x1 = 7.75, h = 2.75, i; if (!vis(z)) return;
    rectZ(x0 - 0.16, 0, x1 + 0.16, h + 0.18, z, C.beechDD); rectZ(x0, 0, x1, h, z - 0.01, LT.star ? '#23415a' : LT.s1); rectZ(x0, 0, x1, 1.25, z - 0.012, LT.star ? '#24394a' : LT.dune);
    var s = PS(z), X = PX(x0, z), Y = PY(1.25, z); ctx.fillStyle = LT.duneS; ctx.beginPath(); ctx.moveTo(X, Y + s * 0.5); ctx.lineTo(X + s * 0.7, Y - s * 0.12); ctx.lineTo(X + s * 0.9, Y + s * 0.3); ctx.lineTo(X + s * 0.5, Y + s * 0.8); ctx.lineTo(X, Y + s * 1.2); ctx.fill();
    if (!LT.star) { ctx.fillStyle = '#fff6d2'; ctx.beginPath(); ctx.arc(X + s * 1.45, Y - s * 0.55, s * 0.2, 0, TAU); ctx.fill(); }
    poly([[x1, 0, z], [x1 + 0.25, 0, z - 1.5], [x1 + 0.25, h, z - 1.5], [x1, h, z]], C.beechDD); // the open leaf
    if (!LT.star) for (i = 0; i < 2; i++) poly([[x0 + i * 1.05, 0.003, z], [x0 + 0.95 + i * 1.05, 0.003, z], [x0 - 0.7 + i * 1.3, 0.003, z - 5.5], [x0 - 2.0 + i * 1.3, 0.003, z - 5.5]], '#ffd890', 0.42 * sun());
  }
  function worn() {                                    // the back wall: plaster has come off, limestone blocks and cracks show, a cable runs along
    var z = AT.z0 - 0.008, i, k; if (!vis(z)) return; var s = PS(z);
    [[-11.8, 5.4, 1.5, 0.9, 1], [-8.4, 6.3, 1.1, 0.7, 2], [-6.1, 4.9, 0.7, 1.2, 3], [5.5, 5.2, 0.55, 0.9, 4], [8.1, 6.4, 0.6, 0.8, 5], [5.25, 1.2, 0.35, 0.9, 6], [-6.3, 1.5, 0.6, 1.1, 7]].forEach(function (b) {
      ctx.fillStyle = LT.star ? '#6b6258' : '#b98a5e'; ctx.beginPath(); for (i = 0; i < 11; i++) { var a = i * TAU / 11, q = 0.75 + 0.45 * hash(i, b[4]), X = PX(b[0] + Math.cos(a) * b[2] * q, z), Y = PY(b[1] + Math.sin(a) * b[3] * q, z); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); } ctx.closePath(); ctx.save(); ctx.fill(); ctx.clip();
      for (k = -4; k < 5; k++) { rectZ(b[0] - 3, b[1] + k * 0.32, b[0] + 3, b[1] + k * 0.32 + 0.035, z, '#7a4c44'); for (i = -3; i < 4; i++) { rectZ(b[0] + i * 0.62 + (k & 1) * 0.3, b[1] + k * 0.32, b[0] + i * 0.62 + (k & 1) * 0.3 + 0.03, b[1] + k * 0.32 + 0.32, z, '#7a4c44'); rectZ(b[0] + i * 0.62 + (k & 1) * 0.3 + 0.34, b[1] + k * 0.32 + 0.2, b[0] + i * 0.62 + (k & 1) * 0.3 + 0.6, b[1] + k * 0.32 + 0.31, z, hash(i, k + b[4]) > 0.5 ? '#dba96c' : '#a06e54'); } }
      ctx.restore();
      ctx.strokeStyle = 'rgba(84,44,56,.7)'; ctx.lineWidth = Math.max(0.8, s * 0.022); ctx.beginPath(); X = PX(b[0] + b[2] * 0.7, z); Y = PY(b[1] - b[3] * 0.6, z); ctx.moveTo(X, Y); for (i = 1; i < 6; i++) ctx.lineTo(X + s * (i * 0.13 + 0.12 * hash(i, b[4] + 9)), Y + s * i * 0.2 * (hash(i, b[4]) + 0.4)); ctx.stroke();
    });
    ctx.strokeStyle = '#3a2430'; ctx.lineWidth = Math.max(1, s * 0.03); [[5.0, 8.6, 7.2], [-12.5, -5.0, 7.15]].forEach(function (c) { ctx.beginPath(); ctx.moveTo(PX(c[0], z), PY(c[2], z)); for (i = 0; i < 4; i++) { var x0 = lerp(c[0], c[1], i / 4), x1 = lerp(c[0], c[1], (i + 1) / 4); ctx.quadraticCurveTo(PX((x0 + x1) / 2, z), PY(c[2] - 0.32, z), PX(x1, z), PY(c[2], z)); } ctx.stroke(); });
  }
  function crate(x, z, w, h, y) {                      // a salvaged book crate: slats, a stencil, a rope handle
    y = y || 0; box(x, y, z, x + w, y + h, z + 0.5, '#8a5a38', '#a06c40', '#c08a54'); if (!vis(z)) return; for (var i = 1; i < 4; i++) rectZ(x, y + h * i / 4 - 0.012, x + w, y + h * i / 4 + 0.012, z - 0.002, '#4a2a2c'); rectZ(x + 0.05, y, x + 0.12, y + h, z - 0.003, '#b98050'); rectZ(x + w - 0.12, y, x + w - 0.05, y + h, z - 0.003, '#c8935c');
    rectZ(x + w * 0.3, y + h * 0.35, x + w * 0.7, y + h * 0.66, z - 0.004, '#e6cf9e'); rectZ(x + w * 0.35, y + h * 0.44, x + w * 0.65, y + h * 0.48, z - 0.005, '#702a32'); rectZ(x + w * 0.35, y + h * 0.54, x + w * 0.56, y + h * 0.58, z - 0.005, '#702a32');
  }
  function clutter() {
    var i, z;
    crate(5.0, 14.4, 0.8, 0.5); crate(5.08, 14.42, 0.7, 0.42, 0.5); pile(5.4, 14.5, 0.92, 3, 3); crate(7.7, 11.6, 0.8, 0.55); pile(8.0, 11.7, 0.55, 4, 5); pile(4.5, 14.2, 0, 4, 2); crate(-4.0, 5.4, 0.9, 0.5); pile(-3.6, 5.5, 0.5, 3, 7);
    for (i = 0; i < 13; i++) {                          // loose pages on the floor
      z = 4.4 + hash(i, 71) * 11; var x = -3.4 + hash(i, 72) * 8, a = hash(i, 73) * 3, w = 0.1, d = 0.14, c = Math.cos(a), q = Math.sin(a); if (Math.abs(x) < 0.7 && z > 9.5) continue; poly([[x - w * c, 0.006, z - w * q], [x + d * q, 0.006, z - d * c], [x + w * c, 0.006, z + w * q], [x - d * q, 0.006, z + d * c]], i % 3 ? '#e9d3a2' : '#b99a80');
    }
    if (cam.z < 5) {                                   // bolts, dents and rust runs where the timbers of the court cross
      [-AT.x, -1.6, 1.6, AT.x].forEach(function (bx) { GRY.forEach(function (by, k) { var s = PS(AT.z0), X = PX(bx, AT.z0), Y = PY(by, AT.z0); ctx.fillStyle = '#6b3a24'; ctx.fillRect(X - s * 0.05, Y - s * 0.045, s * 0.1, s * 0.1); ctx.fillStyle = '#ffdf8c'; ctx.fillRect(X + s * 0.005, Y - s * 0.045, s * 0.04, s * 0.035); if (hash(k, bx * 3) > 0.55) { ctx.fillStyle = 'rgba(120,48,28,.6)'; ctx.fillRect(X - s * 0.02, Y + s * 0.05, s * 0.035, s * (0.2 + 0.5 * hash(k, bx))); } }); });
      // cables from lamp to lamp
      ctx.strokeStyle = '#3a2430'; ctx.lineWidth = 1.3; [[[-2.7, 9.4], [-0.9, 7.2]], [[1.4, 11.6], [2.9, 8.8]], [[-3.6, 12.6], [-2.7, 9.4]], [[2.9, 8.8], [6.6, 9.4]]].forEach(function (c) { if (!vis(c[0][1]) || !vis(c[1][1])) return; var x0 = PX(c[0][0], c[0][1]), y0 = PY(CEIL - 0.05, c[0][1]), x1 = PX(c[1][0], c[1][1]), y1 = PY(CEIL - 0.05, c[1][1]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + PS(10) * 0.7, x1, y1); ctx.stroke(); });
    }
  }
  function drift(x, z, w, h, seed) {                   // a drift of sand: lit crest, plum lee side, a few ripples
    if (!vis(z)) return; var s = PS(z), X = PX(x, z), Y = PY(0, z), i, d = s * 0.32 * clamp((cam.y) / (z - cam.z) * 1.6, 0.3, 1.2), n = LT.star, pk = X - w * s * (0.1 + 0.2 * hash(seed, 1));
    ctx.fillStyle = 'rgba(60,30,50,.22)'; ctx.beginPath(); ctx.ellipse(X - s * 0.08, Y + d * 0.35, w * s * 1.06, d * 0.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = n ? '#566470' : '#e6b26c'; ctx.beginPath(); ctx.moveTo(X - w * s, Y + d * 0.2); ctx.quadraticCurveTo(X - w * s * 0.5, Y - h * s * 0.6, pk, Y - h * s); ctx.quadraticCurveTo(X + w * s * 0.4, Y - h * s * 0.5, X + w * s, Y); ctx.quadraticCurveTo(X + w * s * 0.3, Y + d, X - w * s, Y + d * 0.2); ctx.fill();
    ctx.fillStyle = n ? '#35434f' : '#a86a56'; ctx.beginPath(); ctx.moveTo(X - w * s, Y + d * 0.2); ctx.quadraticCurveTo(X - w * s * 0.5, Y - h * s * 0.6, pk, Y - h * s); ctx.quadraticCurveTo(pk - s * w * 0.06, Y, pk + s * w * 0.12, Y + d * 0.62); ctx.quadraticCurveTo(X - w * s * 0.4, Y + d * 0.6, X - w * s, Y + d * 0.2); ctx.fill();
    ctx.strokeStyle = n ? 'rgba(150,175,190,.4)' : 'rgba(255,224,150,.8)'; ctx.lineWidth = Math.max(0.8, s * 0.025); for (i = 0; i < 4; i++) { var u = 0.22 + i * 0.18; ctx.beginPath(); ctx.moveTo(pk + w * s * u, Y - h * s * (0.72 - u * 0.6)); ctx.quadraticCurveTo(pk + w * s * (u + 0.05), Y, pk + w * s * (u - 0.02), Y + d * 0.55); ctx.stroke(); }
  }
  function tracks() {                                  // the tyre track from the door to the bike
    for (var i = 0; i < 44; i++) { var u = i / 44, z = (1 - u) * (1 - u) * 15.4 + 2 * u * (1 - u) * 9.6 + u * u * 8.4, x = (1 - u) * (1 - u) * 6.3 + 2 * u * (1 - u) * 4.6 - u * u * 2.6; flat(x, x + 0.13, 0.004, z, z + 0.24, LT.star ? 'rgba(110,130,140,.16)' : 'rgba(226,170,100,.55)'); }
  }
  function foreground() {                              // dark painted frame: a beam, a cable and a lamp close to the eye
    var a = clamp((3 - cam.z) / 2.2, 0, 1), W = ui.W, Hh = ui.H, P = portrait(); if (a <= 0) return;
    var D = '#2a1a24', R = LT.star ? '#5a7488' : '#d08a3a', w = P ? 13 : W * 0.03, i;
    ctx.globalAlpha = a;
    ctx.fillStyle = D; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 12); ctx.lineTo(W * 0.72, 22); ctx.lineTo(W * 0.38, 26); ctx.lineTo(w * 1.7, 44); ctx.lineTo(w * 1.1, 62); ctx.lineTo(w * 0.92, Hh * 0.4); ctx.lineTo(w * 1.12, Hh * 0.72); ctx.lineTo(w * 1.5, Hh); ctx.lineTo(0, Hh); ctx.fill();
    ctx.fillStyle = '#4a2c30'; ctx.beginPath(); ctx.moveTo(w * 0.35, 60); ctx.lineTo(w * 0.7, 62); ctx.lineTo(w * 0.62, Hh * 0.5); ctx.lineTo(w * 0.8, Hh); ctx.lineTo(w * 0.42, Hh); ctx.fill();
    ctx.strokeStyle = R; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(w * 1.1, 64); ctx.lineTo(w * 0.93, Hh * 0.4); ctx.moveTo(w * 0.97, Hh * 0.47); ctx.lineTo(w * 1.12, Hh * 0.72); ctx.stroke();
    var X = P ? W * 0.86 : W * 0.155, Y = P ? Hh * 0.215 : Hh * 0.36, q = P ? 25 : 27;
    ctx.strokeStyle = D; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(X - 4, 12); ctx.lineTo(X, Y - q); ctx.stroke();
    ctx.fillStyle = D; ctx.beginPath(); ctx.moveTo(X - q * 0.26, Y - q * 1.05); ctx.lineTo(X + q * 0.2, Y - q * 1.1); ctx.lineTo(X + q * 0.42, Y - q * 0.62); ctx.lineTo(X + q * 1.05, Y + q * 0.02); ctx.lineTo(X - q, Y + q * 0.08); ctx.lineTo(X - q * 0.4, Y - q * 0.58); ctx.fill();
    ctx.fillStyle = '#7a4630'; ctx.beginPath(); ctx.moveTo(X + q * 0.12, Y - q * 1.02); ctx.lineTo(X + q * 0.34, Y - q * 0.6); ctx.lineTo(X + q * 0.92, Y - q * 0.03); ctx.lineTo(X + q * 0.5, Y); ctx.lineTo(X + q * 0.16, Y - q * 0.56); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.moveTo(X - q * 0.72, Y + q * 0.07); ctx.lineTo(X + q * 0.74, Y + q * 0.03); ctx.lineTo(X + q * 0.4, Y + q * 0.17); ctx.lineTo(X - q * 0.36, Y + q * 0.19); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function roofPatch() {                               // where the roof was hit: riveted sheet metal, planks, a tarpaulin
    var y = CEIL - 0.04, cols = ['#6f7c7c', '#a0522c', '#5f6f6a', '#b86f34', '#75696c', '#8a4228'];
    for (var i = 0; i < 6; i++) { var x = -2.3 + (i % 3) * 1.35, z = 10.6 + (i / 3 | 0) * 1.5; poly([[x, y, z + 0.1 * i % 0.2], [x + 1.42, y, z], [x + 1.36, y, z + 1.6], [x - 0.06, y, z + 1.52]], cols[i]); for (var r = 1; r < 6; r++) flat(x + r * 0.23, x + r * 0.23 + 0.05, y - 0.005, z + 0.06, z + 1.5, 'rgba(0,0,0,.18)'); }
    poly([[-2.7, y - 0.02, 12.0], [2.2, y - 0.02, 12.5], [2.2, y - 0.02, 12.72], [-2.7, y - 0.02, 12.24]], '#a8794a');
  }
  // salvaged car and ship lamps on long cables
  function hangLamps() {
    [[-2.7, 9.4, 5.9, 0], [2.9, 8.8, 6.15, 1], [-0.9, 7.2, 6.3, 2], [1.4, 11.6, 6.0, 0], [-3.6, 12.6, 6.1, 1], [3.9, 13.2, 5.9, 2]].sort(function (a, b) { return b[1] - a[1]; }).forEach(function (l) {
      if (!vis(l[1] + 0.3)) return; var s = PS(l[1]), X = PX(l[0], l[1]), Y = PY(l[2], l[1]), t = PY(CEIL, l[1]);
      ctx.strokeStyle = '#4a4d52'; ctx.lineWidth = Math.max(0.7, s * 0.02); ctx.beginPath(); ctx.moveTo(X, t); ctx.lineTo(X, Y - s * 0.2); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter'; glow(X, Y + s * 0.06, s * (0.7 + 0.7 * LT.lamp), '255,214,140', 0.3 + 0.16 * LT.lamp); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = ['#2f6f74', '#a8542c', '#6f7a80'][l[3]];
      if (l[3] === 1) { ctx.beginPath(); ctx.arc(X, Y, s * 0.2, Math.PI, 0); ctx.lineTo(X + s * 0.2, Y + s * 0.03); ctx.lineTo(X - s * 0.2, Y + s * 0.03); ctx.fill(); }
      else if (l[3] === 0) { ctx.beginPath(); ctx.moveTo(X - s * 0.06, Y - s * 0.2); ctx.lineTo(X + s * 0.06, Y - s * 0.2); ctx.lineTo(X + s * 0.28, Y + s * 0.03); ctx.lineTo(X - s * 0.28, Y + s * 0.03); ctx.fill(); }
      else { ctx.fillRect(X - s * 0.1, Y - s * 0.24, s * 0.2, s * 0.06); ctx.fillStyle = 'rgba(255,236,190,.95)'; ctx.beginPath(); ctx.ellipse(X, Y - s * 0.05, s * 0.12, s * 0.16, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#6f7a80'; ctx.lineWidth = Math.max(0.8, s * 0.022); for (var i = -1; i <= 1; i++) { ctx.beginPath(); ctx.ellipse(X, Y - s * 0.05, Math.abs(i) * s * 0.13 + 0.1, s * 0.18, 0, 0, TAU); ctx.stroke(); } }
      if (l[3] < 2) { ctx.fillStyle = '#fff0c4'; ctx.beginPath(); ctx.ellipse(X, Y + s * 0.03, s * 0.13, s * 0.045, 0, 0, TAU); ctx.fill(); }
    });
  }
  function column(x, z, r) {
    if (!vis(z)) return; var a = PX(x - r, z), b = PX(x + r, z), t = PY(CEIL, z), d = PY(0, z);
    ctx.fillStyle = 'rgba(44,24,52,.22)'; ctx.beginPath(); ctx.ellipse((a + b) / 2, d, (b - a) * 0.9, (b - a) * 0.2, 0, 0, TAU); ctx.fill();
    var cw = b - a;
    [[0, 1, '#a48f86'], [0, 0.3, '#75626f'], [0.3, 0.5, '#a48f86'], [0.5, 0.9, LT.star ? '#cbb89c' : '#f1d9ac'], [0.68, 0.88, LT.star ? '#d8c8a8' : '#fff0c6'], [0.92, 1, '#b98f68']].forEach(function (q) { ctx.fillStyle = q[2]; ctx.fillRect(a + cw * q[0], t, cw * (q[1] - q[0]) + 0.4, d - t); });
    ctx.fillStyle = 'rgba(84,48,64,.45)'; ctx.fillRect(a, t, cw, Math.min(d - t, PS(z) * 0.5)); ctx.fillStyle = 'rgba(214,150,84,.5)'; ctx.fillRect(a, d - PS(z) * 0.45, cw, PS(z) * 0.45);
  }
  function deskRow(x0, x1, z0, z1, o) {                // beech desk, closed front like in the reading rooms
    o = o || {}; var h = 0.76;
    if (z1 < cam.z + NEAR) return;
    shade(x0, x1, z0, z1, 0.3);
    box(x0, 0, z0, x1, h, z1, lineg(0, PY(h, Math.max(z0, cam.z + 1)), 0, PY(0, Math.max(z0, cam.z + 1)), [0, C.beech, 1, C.beechD]), C.beechD, C.beechL);
    rectZ(x0, h - 0.05, x1, h, z0 - 0.002, C.beechL);
    if (x1 - x0 > 2.4) for (var i = 1; i < 4; i++) rectZ(lerp(x0, x1, i / 4) - 0.008, 0.02, lerp(x0, x1, i / 4) + 0.008, h - 0.06, z0 - 0.003, 'rgba(90,55,20,.5)');
    if (o.divX) box((x0 + x1) / 2 - 0.04, h, z0 + 0.05, (x0 + x1) / 2 + 0.04, h + 0.28, z1 - 0.05, C.beechD, C.beech, C.beechL);
    if (o.divZ) box(x0 + 0.05, h, (z0 + z1) / 2 - 0.03, x1 - 0.05, h + 0.26, (z0 + z1) / 2 + 0.03, C.beech, C.beechD, C.beechL);
  }
  function lamp(x, z, h, on) {                         // thin steel desk lamp
    if (!vis(z)) return; var s = PS(z), X = PX(x, z), Y = PY(h, z); if (s < 7) return;
    ctx.strokeStyle = '#dfe4e8'; ctx.lineWidth = Math.max(1, s * 0.035); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - s * 0.62); ctx.moveTo(X - s * 0.30, Y - s * 0.55); ctx.lineTo(X + s * 0.1, Y - s * 0.66); ctx.stroke();
    ctx.strokeStyle = '#8c959c'; ctx.lineWidth = Math.max(0.6, s * 0.012); ctx.beginPath(); ctx.moveTo(X + s * 0.015, Y); ctx.lineTo(X + s * 0.015, Y - s * 0.6); ctx.stroke();
    if (on > 0) { ctx.globalCompositeOperation = 'lighter'; glow(X - s * 0.16, Y - s * 0.45, s * 0.95, '255,206,120', 0.5 * on); ctx.globalCompositeOperation = 'source-over'; }
  }
  function openBook(x, z, h, s0, tone) {
    if (!vis(z)) return; var s = PS(z) * (s0 || 1), X = PX(x, z), Y = PY(h, z), sq = clamp((cam.y - h) / (z - cam.z), 0.08, 0.7);
    ctx.fillStyle = tone || '#7d3a2c'; ctx.fillRect(X - s * 0.21, Y - s * 0.30 * sq - 1, s * 0.42, s * 0.31 * sq + 2);
    ctx.fillStyle = '#fbf6e6'; ctx.fillRect(X - s * 0.195, Y - s * 0.29 * sq, s * 0.19, s * 0.28 * sq); ctx.fillStyle = '#f1e9d3'; ctx.fillRect(X + s * 0.005, Y - s * 0.29 * sq, s * 0.19, s * 0.28 * sq);
  }
  function pile(x, z, h, n, seed) { var c = ['#8a2f27', '#2f5570', '#c9a04c', '#3f6b52', '#5b4570']; if (!vis(z)) return; for (var i = 0; i < n; i++) { var w = 0.15 + 0.05 * hash(seed, i), d = (hash(seed + 3, i) - 0.5) * 0.06; box(x - w + d, h + i * 0.055, z, x + w + d, h + i * 0.055 + 0.05, z + 0.22, c[(seed + i) % 5], c[(seed + i) % 5], '#efe6d0'); } }
  function chair(x, z, flip) {
    if (!vis(z)) return; var s = PS(z), X = PX(x, z), Y = PY(0, z); if (s < 6) return;
    ctx.strokeStyle = '#8b939a'; ctx.lineWidth = Math.max(0.8, s * 0.03); ctx.beginPath(); ctx.moveTo(X - s * 0.18, Y); ctx.lineTo(X - s * 0.15, Y - s * 0.45); ctx.moveTo(X + s * 0.18, Y); ctx.lineTo(X + s * 0.15, Y - s * 0.45); ctx.stroke();
    ctx.fillStyle = '#25262b'; ctx.fillRect(X - s * 0.21, Y - s * 0.49, s * 0.42, s * 0.07);
    rr(X - s * 0.2, Y - s * 0.92, s * 0.4, s * 0.3, s * 0.07); ctx.fill();
  }
  function rr(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  // a reader sitting behind a desk (desk top at y): body, head bent over the book
  var FOLK = [];
  function reader(x, z, o) {
    if (!vis(z)) return; var s = PS(z), X = PX(x, z), Y = PY(0.72, z); if (s < 6 || X < -40 || X > ui.W + 40) return;
    var lean = o.lean || 0;
    ctx.fillStyle = '#25262b'; rr(X - s * 0.23, Y - s * 0.32, s * 0.46, s * 0.34, s * 0.06); ctx.fill();
    ctx.fillStyle = o.top; ctx.beginPath(); ctx.moveTo(X - s * 0.25, Y + 1); ctx.quadraticCurveTo(X - s * 0.27, Y - s * 0.42, X - s * 0.08, Y - s * 0.47); ctx.lineTo(X + s * 0.08, Y - s * 0.47); ctx.quadraticCurveTo(X + s * 0.27, Y - s * 0.42, X + s * 0.25, Y + 1); ctx.fill();
    ctx.fillStyle = LT.star ? 'rgba(255,190,100,.22)' : 'rgba(255,206,126,.42)'; ctx.beginPath(); ctx.moveTo(X + s * 0.05, Y + 1); ctx.quadraticCurveTo(X + s * 0.12, Y - s * 0.35, X + s * 0.08, Y - s * 0.47); ctx.quadraticCurveTo(X + s * 0.27, Y - s * 0.42, X + s * 0.25, Y + 1); ctx.fill();
    var hx = X + lean * s * 0.08, hy = Y - s * 0.57;
    ctx.fillStyle = 'rgba(44,24,60,.34)'; ctx.beginPath(); ctx.moveTo(X - s * 0.25, Y + 1); ctx.quadraticCurveTo(X - s * 0.27, Y - s * 0.42, X - s * 0.08, Y - s * 0.47); ctx.lineTo(X - s * 0.06, Y + 1); ctx.fill();
    ctx.fillStyle = o.skin; ctx.fillRect(hx - s * 0.04, hy + s * 0.05, s * 0.08, s * 0.1); ctx.beginPath(); ctx.ellipse(hx, hy, s * 0.105, s * 0.13, lean * 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = o.hair;
    if (o.kind === 'helm') { ctx.beginPath(); ctx.ellipse(hx, hy - s * 0.02, s * 0.135, s * 0.155, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#17181b'; ctx.fillRect(hx - s * 0.09, hy - s * 0.02, s * 0.18, s * 0.035); ctx.fillStyle = '#c8543a'; ctx.beginPath(); ctx.moveTo(hx, hy - s * 0.17); ctx.lineTo(hx - s * 0.03, hy - s * 0.33); ctx.lineTo(hx + s * 0.03, hy - s * 0.33); ctx.fill(); }
    else if (o.kind === 'bun') { ctx.beginPath(); ctx.ellipse(hx, hy - s * 0.05, s * 0.115, s * 0.10, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(hx, hy - s * 0.17, s * 0.055, 0, TAU); ctx.fill(); }
    else if (o.kind === 'long') { ctx.beginPath(); ctx.ellipse(hx, hy - s * 0.02, s * 0.13, s * 0.15, 0, Math.PI, 0); ctx.lineTo(hx + s * 0.14, hy + s * 0.16); ctx.lineTo(hx + s * 0.08, hy); ctx.lineTo(hx - s * 0.08, hy); ctx.lineTo(hx - s * 0.14, hy + s * 0.16); ctx.fill(); }
    else { ctx.beginPath(); ctx.ellipse(hx, hy - s * 0.05, s * 0.115, s * 0.095, 0, Math.PI, 0); ctx.fill(); if (o.kind === 'goggles') { ctx.fillStyle = '#e0a13a'; ctx.fillRect(hx - s * 0.1, hy - s * 0.1, s * 0.2, s * 0.045); } }
    if (s > 16 && o.kind !== 'helm') { ctx.fillStyle = 'rgba(40,20,10,.75)'; ctx.fillRect(hx - s * 0.05, hy + s * 0.015, s * 0.03, s * 0.012); ctx.fillRect(hx + s * 0.025, hy + s * 0.015, s * 0.03, s * 0.012); }
    ctx.strokeStyle = o.top; ctx.lineWidth = s * 0.085; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X - s * 0.2, Y - s * 0.28); ctx.lineTo(X - s * 0.15, Y - s * 0.03); ctx.moveTo(X + s * 0.2, Y - s * 0.28); ctx.lineTo(X + s * 0.15, Y - s * 0.03); ctx.stroke();
    FOLK.push({ x: X, y: Y, s: s, seed: x * 7 + z });
  }
  var SKIN = ['#d9a077', '#b87a52', '#8a5a3c', '#e7b994'];
  function underGallery() {
    var z, i;
    if (vis(AT.z0)) { rectZ(-13, 0, GX, GAL - 0.4, AT.z0 - 0.006, LT.star ? '#15283a' : '#5a4660', 0.5); flat(-13, GX + 0.5, 0.004, cam.z + NEAR, AT.z0, '#3a2a48', 0.5); wallX(-12.96, 0, GAL - 0.4, cam.z + NEAR, AT.z0, '#4a3654', 0.42); }
    // bookcases along the far left, desks with readers in the window light
    for (z = 15.5; z > 0; z -= 3) { box(-13, 0, z, -11.6, 2.3, z + 0.5, C.beechD, C.beech, C.beechL); texZ(bookTex(z * 2 | 0), -12.95, 0.05, -11.62, 2.26, z - 0.01); }
    for (i = 6; i >= 0; i--) {
      z = 1.6 + i * 2.2;
      for (var k = 0; k < 2; k++) {
        var x0 = k ? -8.4 : -11.1; deskRow(x0, x0 + 1.9, z, z + 0.9, { divZ: false });
        var u = hash(i, k + 40);
        if (u > 0.45) reader(x0 + 0.95, z + 1.15, { top: ['#a33b32', '#3e5f86', '#e8e3d6', '#4c7a5a', '#30333c'][(i * 2 + k) % 5], skin: SKIN[(i + k) % 4], hair: ['#2a1c14', '#6d4324', '#c79a4e', '#1a1a1e'][(i * 3 + k) % 4], kind: ['short', 'bun', 'long', 'goggles'][(i + k * 2) % 4], lean: u - 0.7 });
        else chair(x0 + 0.95, z - 0.45);
        openBook(x0 + 0.95, z + 0.35, 0.765, 1, '#46627a');
        lamp(x0 + 1.7, z + 0.6, 0.76, LT.lamp);
      }
    }
  }
  function gallery() {
    var z, i, x = GX, y = GAL, th = 0.42;
    if (cam.y < y) flat(-13, x, y - th, cam.z + NEAR, AT.z0, '#8d7a7c');
    flat(-13, x, y, cam.z + NEAR, AT.z0, lineg(PX(-13, 12), 0, PX(x, 12), 0, [0, '#5d5a62', 1, '#9a8872']));
    // tall beech cases standing across the gallery, one behind the other
    for (z = 16.0; z > cam.z + 0.5; z -= 1.75) {
      box(-12.4, y, z, -7.0, y + 2.35, z + 0.42, C.beechD, lineg(PX(-7, z + 0.42), 0, PX(-7, Math.max(z, cam.z + 1)), 0, [0, C.beechD, 1, C.beechL]), C.beechL);
      for (i = 0; i < 3; i++) texZ(bookTex(i + (z * 4 | 0) % 11), -12.4 + i * 1.8, y + 0.04, -10.6 + i * 1.8, y + 2.32, z - 0.01);
      if ((z * 4 | 0) % 7 === 0) { reader(-6.35, z + 0.4, { top: '#e9e4d8', skin: SKIN[1], hair: '#241a15', kind: 'bun' }); }
    }
    // white edge of the slab
    wallX(x, y - th, y, cam.z + NEAR, AT.z0, lineg(0, PY(y, AT.z0 - 4), 0, PY(y - th, 9), [0, '#ffeabc', 1, '#cfae84']));
    wallX(x + 0.005, y - 0.05, y, cam.z + NEAR, AT.z0, '#fff2cc');
    // exit sign under the edge
    if (vis(14)) { var s = PS(14), X = PX(-6.5, 14), Y = PY(3.0, 14); ctx.fillStyle = '#12a25a'; ctx.fillRect(X, Y - s * 0.3, s * 0.62, s * 0.3); ctx.fillStyle = '#fff'; ctx.fillRect(X + s * 0.33, Y - s * 0.18, s * 0.17, s * 0.055); ctx.beginPath(); ctx.moveTo(X + s * 0.48, Y - s * 0.24); ctx.lineTo(X + s * 0.58, Y - s * 0.15); ctx.lineTo(X + s * 0.48, Y - s * 0.06); ctx.fill(); ctx.beginPath(); ctx.arc(X + s * 0.17, Y - s * 0.23, s * 0.035, 0, TAU); ctx.fill(); ctx.fillRect(X + s * 0.13, Y - s * 0.19, s * 0.08, s * 0.14); glow(X + s * 0.3, Y - s * 0.15, s * 0.8, '60,255,150', 0.25); }
    // railing: steel posts, five thin bars, beech handrail
    for (i = 0; i < 5; i++) wallX(x - 0.03, y + 0.2 + i * 0.165, y + 0.225 + i * 0.165, cam.z + NEAR, AT.z0, '#d5dade');
    for (z = 16.4; z > cam.z + NEAR; z -= 1.6) box(x - 0.06, y - 0.1, z, x, y + 1.02, z + 0.06, '#8c959c', '#e3e7ea', null);
    wallX(x + 0.02, y + 1.0, y + 1.1, cam.z + NEAR, AT.z0, '#c08a4c'); flat(x - 0.12, x + 0.02, y + 1.1, cam.z + NEAR, AT.z0, C.beechL);
    column(x + 0.15, 16.2, 0.24); column(x + 0.15, 11.2, 0.24); column(x + 0.15, 6.2, 0.24); column(x + 0.15, 1.6, 0.24);
    // small gallery on the right, next to the atrium
    box(AT.x + 0.5, GAL - 0.36, 14.6, RX, GAL, AT.z0, '#e6cda2', '#a48c84', '#8a7c70', '#7d6a72');
    texZ(bookTex(5), 6.0, GAL, 7.5, GAL + 2.2, 16.6); texZ(bookTex(8), 7.5, GAL, 8.6, GAL + 2.2, 16.6);
    for (i = 0; i < 5; i++) { rectZ(AT.x + 0.5, GAL + 0.2 + i * 0.165, RX, GAL + 0.225 + i * 0.165, 14.6, '#c4cbd0'); }
    for (i = 0; i < 4; i++) rectZ(AT.x + 0.52 + i * 1.12, GAL - 0.05, AT.x + 0.57 + i * 1.12, GAL + 1.05, 14.59, '#dfe4e7');
    rectZ(AT.x + 0.5, GAL + 1.0, RX, GAL + 1.09, 14.58, C.beech);
  }
  function pot(x, z, s0) {
    if (!vis(z)) return; var s = PS(z) * s0, X = PX(x, z), Y = PY(0, z), i;
    ctx.fillStyle = 'rgba(44,24,52,.3)'; ctx.beginPath(); ctx.ellipse(X, Y, s * 0.5, s * 0.12, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#6d5234'; ctx.lineWidth = s * 0.06; ctx.lineCap = 'round';
    var tops = [[-0.2, 1.05], [0.06, 1.65], [0.26, 1.25], [-0.05, 0.75], [0.16, 0.7]];
    tops.forEach(function (p) { ctx.beginPath(); ctx.moveTo(X + p[0] * s * 0.3, Y - s * 0.4); ctx.quadraticCurveTo(X + p[0] * s * 0.5, Y - s * p[1] * 0.7, X + p[0] * s, Y - s * p[1]); ctx.stroke(); });
    tops.forEach(function (p, j) {                      // a crown of long arching leaves
      for (i = 0; i < 26; i++) {
        var a = (i / 26) * TAU + j, l = s * (0.42 + 0.2 * hash(i, j)), dx = Math.cos(a) * l, up = (0.35 + 0.5 * hash(j, i)) * l, x0 = X + p[0] * s, y0 = Y - s * p[1];
        ctx.fillStyle = ['#2c5c3c', '#5a8a3a', '#1f4440', '#8fae44'][i % 4]; ctx.beginPath(); ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0 + dx * 0.45, y0 - up - s * 0.035, x0 + dx, y0 - up * 0.1 + l * 0.35 * Math.abs(Math.sin(a) * 0.4 + 0.5)); ctx.quadraticCurveTo(x0 + dx * 0.45, y0 - up + s * 0.05, x0, y0 + s * 0.03); ctx.fill();
      }
    });
    ctx.fillStyle = lineg(X - s * 0.38, 0, X + s * 0.38, 0, [0, '#8f7a80', 0.34, '#a08c86', 0.36, '#e0c79e', 0.62, '#e0c79e', 0.64, '#fff0c8', 0.9, '#f2d7a4', 1, '#b98f68']);
    ctx.beginPath(); ctx.moveTo(X - s * 0.38, Y - s * 0.42); ctx.lineTo(X + s * 0.38, Y - s * 0.42); ctx.lineTo(X + s * 0.33, Y - s * 0.05); ctx.quadraticCurveTo(X, Y + s * 0.06, X - s * 0.33, Y - s * 0.05); ctx.fill();
    ctx.fillStyle = '#4a3423'; ctx.beginPath(); ctx.ellipse(X, Y - s * 0.42, s * 0.37, s * 0.075, 0, 0, TAU); ctx.fill();
  }
  function stairs() {                                  // steel stairs to the gallery, down on the left
    var n = 11, x0 = -5.5, x1 = -4.1, z0 = 5.0, i;
    shade(x0, x1, z0, z0 + 5.2, 0.26);
    for (i = n - 1; i >= 0; i--) { var z = z0 + i * 0.46, y = (i + 1) * GAL / n; box(x0, y - 0.07, z, x1, y, z + 0.44, '#c98f4f', '#a87238', C.beech); }
    poly([[x1, 0, z0 - 0.1], [x1, 0.3, z0 - 0.1], [x1, GAL + 0.1, z0 + n * 0.46], [x1, GAL - 0.25, z0 + n * 0.46]], '#c6ccd1');
    for (i = 0; i < 4; i++) { var d = 0.28 + i * 0.22; poly([[x1, d + 0.12, z0], [x1, d + 0.155, z0], [x1, GAL + d + 0.035, z0 + n * 0.46], [x1, GAL + d, z0 + n * 0.46]], '#e2e6e9'); }
    poly([[x1 + 0.02, 1.1, z0], [x1 + 0.02, 1.18, z0], [x1 + 0.02, GAL + 1.06, z0 + n * 0.46], [x1 + 0.02, GAL + 0.98, z0 + n * 0.46]], C.beech);
    for (i = 0; i <= n; i += 2) box(x1 - 0.03, i * GAL / n, z0 + i * 0.46, x1 + 0.03, i * GAL / n + 1.1, z0 + i * 0.46 + 0.05, '#dfe4e8', '#9aa3aa', null);
  }
  function bike(x, z, s0) {                            // the rider's bike leaning by the stairs
    if (!vis(z)) return; var s = PS(z) * s0, X = PX(x, z), Y = PY(0, z), r = s * 0.33;
    ctx.fillStyle = 'rgba(44,24,52,.28)'; ctx.beginPath(); ctx.ellipse(X, Y + 1, s * 0.95, s * 0.09, 0, 0, TAU); ctx.fill();
    [-0.55, 0.55].forEach(function (d) {
      ctx.strokeStyle = '#26221f'; ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.arc(X + d * s, Y - r, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(210,215,218,.8)'; ctx.lineWidth = Math.max(0.5, s * 0.012); for (var i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(X + d * s, Y - r); ctx.lineTo(X + d * s + Math.cos(i * TAU / 8) * r * 0.88, Y - r + Math.sin(i * TAU / 8) * r * 0.88); ctx.stroke(); }
    });
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = '#a4481f'; ctx.lineWidth = s * 0.065;
    ctx.beginPath(); ctx.moveTo(X - 0.55 * s, Y - r); ctx.lineTo(X - 0.05 * s, Y - r * 0.95); ctx.lineTo(X - 0.2 * s, Y - s * 0.78); ctx.lineTo(X + 0.36 * s, Y - s * 0.76); ctx.lineTo(X - 0.05 * s, Y - r * 0.95); ctx.moveTo(X - 0.55 * s, Y - r); ctx.lineTo(X - 0.17 * s, Y - s * 0.66); ctx.moveTo(X + 0.55 * s, Y - r); ctx.lineTo(X + 0.33 * s, Y - s * 0.92); ctx.stroke();
    ctx.strokeStyle = '#33302d'; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.moveTo(X + 0.33 * s, Y - s * 0.92); ctx.lineTo(X + 0.5 * s, Y - s * 1.02); ctx.moveTo(X - 0.35 * s, Y - s * 0.86); ctx.lineTo(X - 0.08 * s, Y - s * 0.86); ctx.stroke();
    ctx.fillStyle = '#7c8a90'; ctx.fillRect(X - s * 0.18, Y - s * 0.5, s * 0.34, s * 0.2); ctx.fillStyle = '#e8a52d'; ctx.beginPath(); ctx.arc(X + s * 0.44, Y - s * 0.84, s * 0.06, 0, TAU); ctx.fill();
  }
  function furniture() {
    var i, z;
    // two long rows leading to the glass
    for (i = 2; i >= 0; i--) {
      z = 11.8 + i * 1.45;
      [[-3.4, -1.5], [1.5, 3.4]].forEach(function (d, k) {
        deskRow(d[0], d[1], z, z + 1.44, { divX: true });
        lamp((d[0] + d[1]) / 2, z + 0.7, 0.95, LT.lamp);
        if ((i + k) % 2 === 0) { reader(d[k ? 1 : 0] + (k ? 0.28 : -0.28), z + 0.7, { top: k ? '#2d3138' : '#b8452f', skin: SKIN[i], hair: '#241a15', kind: k ? 'goggles' : 'long', lean: k ? -0.8 : 0.8 }); openBook(d[k ? 1 : 0] + (k ? -0.42 : 0.42), z + 0.6, 0.77, 1); }
        else pile(d[0] + 0.4, z + 0.4, 0.76, 3, i + k);
      });
    }
    pot(0, 10.9, 1.25);
    stairs();
    // the low case with the cat, right in the window light
    box(5.2, 0, 9.6, 7.9, 1.15, 10.15, C.beechD, C.beech, C.beechL); texZ(bookTex(3), 5.24, 0.04, 6.56, 1.1, 9.59); texZ(bookTex(9), 6.56, 0.04, 7.86, 1.1, 9.59);
    pile(7.4, 9.8, 1.15, 4, 2);
    bike(-3.1, 7.2, 1.1);
    // front desk with the helmet reader, laptop, books: the place where you study
    deskRow(0.3, 6.0, 6.7, 8.1, { divZ: true });
    for (i = 0; i < 3; i++) lamp(1.2 + i * 1.95, 7.42, 0.95, Math.max(LT.lamp, 0.12));
    reader(4.6, 8.35, { top: '#6f7a80', skin: SKIN[0], hair: '#9aa4aa', kind: 'helm' }); openBook(4.6, 7.65, 0.77, 1.2, '#8a2f27');
    openBook(1.7, 6.95, 0.77, 1.3, '#2f5570'); pile(3.0, 6.9, 0.76, 4, 1);
    if (vis(6.9)) { box(4.9, 0.76, 7.0, 5.35, 0.775, 7.3, '#33363c', '#33363c', '#4a4e55'); poly([[4.9, 0.77, 7.3], [5.35, 0.77, 7.3], [5.35, 1.06, 7.38], [4.9, 1.06, 7.38]], '#b9dcef'); }
    // near things: only a tall (portrait) picture sees them
    deskRow(-3.9, 0.1, 2.9, 4.1, { divZ: true }); lamp(-2.9, 3.5, 0.95, LT.lamp); lamp(-0.9, 3.5, 0.95, LT.lamp); openBook(-1.9, 3.15, 0.77, 1.3, '#3f6b52'); pile(-0.5, 3.2, 0.76, 5, 4); pile(-3.3, 3.2, 0.76, 2, 6);
    pot(2.6, 3.4, 1.0);
  }

  // ------------------------------------------------------------------ the tree (drawn in the plane z = TZ, metres)
  var TREE = null;
  function branches() { var s = SK(); return (s && s.branches) || []; }
  function nodeList() { var s = SK(); return (s && s.nodes) || []; }
  function nodeOf(id) { var n = nodeList(); for (var i = 0; i < n.length; i++) if (n[i].id === id) return n[i]; return null; }
  function status(id) { try { return SK().status(id); } catch (e) { return { rank: 0, max: 1, state: 'locked', can: false, cost: 1, now: null, next: null, reason: null }; } }
  function portrait() { return ui.W < ui.H; }
  function layout() {
    var P = portrait(), key = (P ? 'p' : 'l') + nodeList().length;
    if (TREE && TREE.key === key) return TREE;
    // branch slots: 0 outer left, 1 inner left, 2 inner right, 3 outer right
    var T = { key: key, pos: {}, limbs: [], sign: {}, box: {}, trunk: P ? [[0.05, 0], [-0.08, 1.2], [0.07, 2.7], [-0.03, 4.55]] : [[0.06, 0], [-0.06, 1.0], [0.05, 2.0], [0, 3.0]] };
    branches().forEach(function (b, i) {
      var dir = i < 2 ? -1 : 1, outer = i === 0 || i === 3, c = [], t, sp;
      for (t = 1; t <= 4; t++) {
        if (P) c.push([dir * (t === 4 ? 1.12 : 1.2), (outer ? 1.66 : 5.24) + (t - 1) * 0.78 - (t === 4 ? 0.02 : 0)]);
        else c.push(outer ? [dir * (1.62 + (t - 1) * 0.98), 2.38 + [0, 0.06, 0.16, 0.24][t - 1]] : [dir * (1.2 + (t - 1) * 0.3), 3.95 + (t - 1) * 0.93]);
      }
      sp = P ? 0.68 : 0.76;
      nodeList().forEach(function (n) {
        if (n.branch !== b.id) return;
        var q = c[clamp(n.tier, 1, 4) - 1], s = n.side || 0;
        T.pos[n.id] = (P || !outer) ? [q[0] + s * sp, q[1] + (s ? -0.05 : 0.05)] : [q[0] + (s ? 0 : dir * 0.05), q[1] + s * sp];
      });
      var start = P ? (outer ? [0, 1.05] : [0, 4.45]) : (outer ? [0, 1.75] : [0, 2.85]);
      T.limbs.push({ b: b.id, p: [start].concat(c), w: outer ? 0.26 : 0.24 });
      T.sign[b.id] = P ? [dir * 1.2, (outer ? 1.66 : 5.24) - 0.64] : (outer ? [dir * 3.1, 1.12] : [dir * 4.3, 5.0]);
      T.box[b.id] = P ? [dir * 1.2, (outer ? 1.66 : 5.24) + 1.08, 2.3, 3.4] : (outer ? [dir * 3.02, 2.35, 4.2, 3.05] : [dir * 1.62, 5.17, 3.3, 4.2]);
    });
    return (TREE = T);
  }
  function spline(p, t) {                              // Catmull-Rom through the points, t 0..1
    var n = p.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, f | 0), u = f - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
    function k(j) { return 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u); }
    return [k(0), k(1)];
  }
  function limb(p, w0, w1, col, hi) {
    var n = 26, s = PS(TZ), i, a, L = [], R = [];
    for (i = 0; i <= n; i++) {
      a = spline(p, i / n); var b = spline(p, Math.min(1, i / n + 0.01)), c = spline(p, Math.max(0, i / n - 0.01)), dx = b[0] - c[0], dy = b[1] - c[1], l = Math.sqrt(dx * dx + dy * dy) || 1, w = lerp(w0, w1, Math.pow(i / n, 0.8)) / 2 * (1 + 0.08 * Math.sin(i * 1.9));
      L.push([PX(a[0] - dy / l * w, TZ), PY(a[1] + dx / l * w, TZ)]); R.push([PX(a[0] + dy / l * w, TZ), PY(a[1] - dx / l * w, TZ)]);
    }
    ctx.fillStyle = col; ctx.beginPath(); L.forEach(function (q, k) { if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); R.reverse().forEach(function (q) { ctx.lineTo(q[0], q[1]); }); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = hi; ctx.lineWidth = Math.max(0.8, s * w0 * 0.16); ctx.beginPath(); L.forEach(function (q, k) { var r = R[n - k], x = lerp(q[0], r[0], 0.8), y = lerp(q[1], r[1], 0.8); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
    ctx.strokeStyle = 'rgba(52,24,52,.6)'; ctx.lineWidth = Math.max(0.8, s * w0 * 0.24); ctx.beginPath(); L.forEach(function (q, k) { var r = R[n - k], x = lerp(q[0], r[0], 0.2), y = lerp(q[1], r[1], 0.2); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
  }
  // a clump of leaves, baked: tone 0 dark, 1 mid, 2 sunlit
  function leafTex(tone, seed) {
    var k = 'l' + tone + seed; if (TEX[k]) return TEX[k];
    var cv = mk(190, 170), c = cv.getContext('2d'); if (!c) return cv;
    var PAL = [['#1c3f3c', '#24503f', '#23324a', '#2f5e3c'], ['#2f6640', '#4a7d3c', '#28544a', '#6b933f'], ['#7da23c', '#a8b848', '#5c8a3c', '#e0cf62']][tone];
    for (var i = 0; i < 230; i++) {
      var a = hash(seed * 31 + tone, i) * TAU, r = Math.sqrt(hash(seed * 13 + tone, i + 500)), x = 95 + Math.cos(a) * r * 76, y = 85 + Math.sin(a) * r * 62, l = 9 + 7 * hash(i, seed), rot = hash(i, seed + 7) * TAU;
      c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = PAL[(hash(i, 2) * 4) | 0]; c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, -l * 0.52, l, 0); c.quadraticCurveTo(0, l * 0.52, -l, 0); c.fill();
      if (i % 3 === 0) { c.strokeStyle = 'rgba(255,255,220,.16)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-l, 0); c.lineTo(l, 0); c.stroke(); } c.restore();
    }
    return (TEX[k] = cv);
  }
  function clump(x, y, r, tone, seed, a) { var s = PS(TZ) * r, X = PX(x, TZ), Y = PY(y, TZ); ctx.globalAlpha = a == null ? 1 : a; ctx.drawImage(leafTex(tone, seed % 5), X - s, Y - s * 0.9, s * 2, s * 1.8); ctx.globalAlpha = 1; }
  function drawTree(noNew) {
    if (!vis(TZ)) return;
    var T = layout(), s = PS(TZ), i, P = portrait(), night = LT.star, total = 0;
    // shadow and roots
    ctx.fillStyle = 'rgba(40,30,20,.28)'; ctx.beginPath(); ctx.ellipse(PX(0.2, TZ), PY(0, TZ), s * 2.1, s * 0.3, 0, 0, TAU); ctx.fill();
    // back foliage: dark mass that carries the crown even while nothing is learned
    var lush = {};
    branches().forEach(function (b) { var pts = 0; try { pts = SK().branchPoints(b.id); } catch (e) { } lush[b.id] = clamp(pts / 9, 0, 1); total += pts; });
    T.limbs.forEach(function (L, j) {
      for (i = 0; i < 9; i++) {
        var q = spline(L.p, 0.24 + i * 0.095), k = j * 20 + i;
        clump(q[0] + (hash(k, 1) - 0.5) * 1.1, q[1] + 0.12 + (hash(k, 2) - 0.5) * 0.9, 0.62 + 0.3 * hash(k, 3), 0, k, 0.85);
      }
    });
    // wood
    limb(T.trunk, 0.62, 0.24, '#5f4029', '#d99a56');
    limb([[-0.55, -0.05], [-0.25, 0.08], [-0.02, 0.55]], 0.08, 0.3, '#5f4029', '#c08448'); limb([[0.65, -0.05], [0.3, 0.1], [0.06, 0.6]], 0.08, 0.3, '#573a25', '#c08448');
    T.limbs.forEach(function (L) { limb(L.p, L.w, 0.05, '#654529', '#dd9f58'); });
    // leaves of the branches: more and brighter with every point
    T.limbs.forEach(function (L, j) {
      var n = 5 + Math.round(13 * lush[L.b]);
      for (i = 0; i < n; i++) {
        var q = spline(L.p, 0.2 + 0.8 * hash(j, i + 60)), k = j * 40 + i;
        clump(q[0] + (hash(k, 11) - 0.5) * 1.5, q[1] + 0.1 + (hash(k, 12) - 0.5) * 1.25, 0.3 + 0.26 * hash(k, 13), hash(k, 14) < 0.35 + lush[L.b] * 0.5 ? 2 : 1, k, 0.92);
      }
    });
    if (night) { ctx.fillStyle = 'rgba(8,16,44,.30)'; }
    // twigs = the requirements: from the needed node (or the limb) to the node
    nodeList().forEach(function (n) {
      var p = T.pos[n.id]; if (!p) return; var st = status(n.id), from = [], L = null;
      T.limbs.forEach(function (l) { if (l.b === n.branch) L = l; });
      (n.need || []).forEach(function (id) { if (T.pos[id]) from.push([T.pos[id], status(id).rank > 0]); });
      if (!from.length && L) from.push([L.p[0][1] ? spline(L.p, 0.12) : L.p[0], true]);
      from.forEach(function (f) {
        var on = f[1] && st.rank > 0, half = f[1] && st.rank === 0, x0 = PX(f[0][0], TZ), y0 = PY(f[0][1], TZ), x1 = PX(p[0], TZ), y1 = PY(p[1], TZ), mx = (x0 + x1) / 2 + (y1 - y0) * 0.10, my = (y0 + y1) / 2 - (x1 - x0) * 0.10;
        [[0.105, 'rgba(24,14,6,.75)'], [0.062, on ? '#ffd257' : (half ? '#e39a35' : '#7a6a58')]].forEach(function (w) { ctx.strokeStyle = w[1]; ctx.lineWidth = Math.max(1, s * w[0]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke(); });
      });
    });
    // blossoms around learned nodes, in the colour of the branch
    nodeList().forEach(function (n, j) {
      var p = T.pos[n.id], st = status(n.id); if (!p || !st.rank || (noNew && ui.grow && ui.grow.id === n.id)) return;
      blossom(p, n, st.rank, j, 1);
    });
  }
  function blossom(p, n, rank, seed, k) {
    var s = PS(TZ), b = null, i; branches().forEach(function (x) { if (x.id === n.branch) b = x; });
    clump(p[0], p[1] + 0.05, 0.56 * k, 2, seed, 0.95);
    for (i = 0; i < 3 + rank * 3; i++) {
      var a = hash(seed, i) * TAU, r = 0.36 + 0.18 * hash(seed + 5, i), X = PX(p[0] + Math.cos(a) * r * k, TZ), Y = PY(p[1] + 0.05 + Math.sin(a) * r * 0.85 * k, TZ), q = s * 0.05 * k;
      ctx.fillStyle = (b && b.color) || '#ffd257'; for (var j = 0; j < 5; j++) { ctx.beginPath(); ctx.arc(X + Math.cos(j * TAU / 5) * q, Y + Math.sin(j * TAU / 5) * q, q * 0.8, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(X, Y, q * 0.7, 0, TAU); ctx.fill();
    }
  }

  // ------------------------------------------------------------------ node glyphs (24 × 24, stroked)
  var GL = {
    book: 'M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14', bubble: 'M4 5h16v11h-9l-5 4v-4H4zM8 9h8M8 12h5', star: 'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.500l6.300-.7z',
    ear: 'M7 10a5 5 0 0 1 10 0c0 4-4 4-4 8a3 3 0 0 1-5 1M10 10a2 2 0 0 1 4 0c0 2-2 2-2 4', again: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5', crown: 'M4 18h16M4 18L3 8l5 4 4-7 4 7 5-4-1 10',
    wing: 'M3 17c5 1 13-1 18-11-6 0-9 2-11 4M6 14c-1-2-1-4 0-6 3 3 6 4 9 4M8 17c3 0 6-1 8-3', dash: 'M3 8h8M3 12h11M3 16h8M14 5l7 7-7 7', land: 'M4 20h16M12 3v11M7 10l5 5 5-5', combo: 'M12 4a8 8 0 1 0 8 8M12 8a4 4 0 1 0 4 4M12 4l3-2M12 4l3 2', bolt: 'M13 2L5 14h6l-1 8 9-13h-7z',
    wrench: 'M20 6a5 5 0 0 1-7 6l-7 8-3-3 8-7a5 5 0 0 1 6-7l-3 3 3 3z', gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3', coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 9c-1-2-6-2-6 0s6 2 6 5-5 3-6 1M12 6v12', fuel: 'M5 21V4h9v17M3 21h13M7 8h5M14 11h3v6a2 2 0 0 0 4 0V9l-3-3',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2', heart: 'M12 20C4 14 3 10 4 7c2-4 7-3 8 1 1-4 6-5 8-1 1 3 0 7-8 13z', pot: 'M4 10h16v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM2 12h2M20 12h2M9 7c-1-2 1-2 0-4M14 7c-1-2 1-2 0-4', shield: 'M12 3l8 3c0 7-2 12-8 15-6-3-8-8-8-15z', people: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-5 3-7 6-7s6 2 6 7M14 14c4-2 8 1 8 6',
    target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 1v5M12 18v5M1 12h5M18 12h5', wheel: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 3v7M12 14v7M3 12h7M14 12h7', balance: 'M12 4v16M6 20h12M4 8h16M4 8l-2 6h5zM20 8l-3 6h5z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
    cross: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z', drop: 'M12 3c4 6 6 8 6 12a6 6 0 0 1-12 0c0-4 2-6 6-12z', flame: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-6 2 1 3 2 3 3 1-2 2-4 1-8z', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3'
  };
  var DEFG = { lingua: ['bubble', 'book', 'ear', 'again', 'star', 'sun', 'crown'], guida: ['wheel', 'wing', 'dash', 'land', 'balance', 'combo', 'crown'], officina: ['wrench', 'gear', 'fuel', 'coin', 'target', 'bolt', 'crown'], cuore: ['heart', 'pot', 'shield', 'people', 'cross', 'flame', 'crown'] };
  var GMAP = { orecchio: 'ear', curiosa: 'sun', spinta: 'bubble', perdono: 'drop', retorica: 'flame', oro: 'clock', seconda: 'again',
    polso: 'balance', presa: 'wheel', atterraggio: 'land', schivata: 'dash', catena: 'combo', riflessi: 'wing', contrattempo: 'bolt',
    risparmio: 'drop', olio: 'pot', grilletto: 'target', sconto: 'coin', serbatoio: 'fuel', rottamaio: 'gear', mani_oro: 'wrench',
    tempra: 'shield', ricetta: 'pot', ardore: 'flame', amici: 'people', fiamma: 'sun', tasche: 'lock', cuore_malta: 'heart' };
  var PC = {};
  function glyph(name, x, y, s, col, w) {
    if (typeof Path2D === 'undefined') return; var p = PC[name] || (PC[name] = new Path2D(GL[name] || GL.star));
    ctx.save(); ctx.translate(x - s / 2, y - s / 2); ctx.scale(s / 24, s / 24); ctx.strokeStyle = col; ctx.lineWidth = w || 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(p); ctx.restore();
  }
  function glyphOf(n) { if (GMAP[n.id]) return GMAP[n.id]; var b = null; branches().forEach(function (x) { if (x.id === n.branch) b = x; }); var i = b && b.nodes ? b.nodes.indexOf(n.id) : 0; return (DEFG[n.branch] || DEFG.lingua)[clamp(i, 0, 6)]; }
  function disc(x, y, r, col, sd) { var n = r < 9 ? 10 : 20; ctx.fillStyle = col; ctx.beginPath(); for (var i = 0; i < n; i++) { var a = i * TAU / n, q = r * (1 + (hash(i, sd) - 0.5) * 0.055); if (i) ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else ctx.moveTo(x + q, y); } ctx.closePath(); ctx.fill(); }
  function nodeR(n) { var s = PS(TZ); return clamp(s * (n.corona ? 0.36 : 0.285), 3, n.corona ? 42 : 32); }
  function drawNode(n, t) {
    var T = layout(), p = T.pos[n.id]; if (!p || !vis(TZ)) return;
    var st = status(n.id), x = PX(p[0], TZ), y = PY(p[1], TZ), r = nodeR(n), g, i, b = null, still = calm() || forced.still;
    branches().forEach(function (q) { if (q.id === n.branch) b = q; }); var bc = (b && b.color) || '#f2a81d';
    if (cam.z < 11) {                                  // seen from the reading room: small lights
      r = Math.max(2, PS(TZ) * 0.15);
      ctx.globalCompositeOperation = 'lighter'; glow(x, y, r * 2.4, st.rank ? '190,255,120' : (st.can ? '255,190,70' : '120,140,170'), st.rank ? 0.55 : (st.can ? 0.6 : 0.15)); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = st.rank ? '#d8ff8c' : (st.can ? '#ffc24a' : '#6d7886'); ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, TAU); ctx.fill(); return;
    }
    var pulse = st.can && !still ? 0.5 + 0.5 * Math.sin(t * 3 + p[0] * 2) : 0.5, sel = ui.node === n.id;
    if (st.can || st.rank) { ctx.globalCompositeOperation = 'lighter'; glow(x, y, r * (1.9 + 0.3 * pulse), st.rank ? '170,235,90' : '255,176,56', st.can ? 0.35 + 0.35 * pulse : 0.32); ctx.globalCompositeOperation = 'source-over'; }
    if (n.corona) { ctx.fillStyle = st.rank ? '#ffd257' : (st.can ? '#ffb53c' : '#59626f'); for (i = 0; i < 10; i++) { var a = i * TAU / 10 - Math.PI / 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a - 0.2) * r, y + Math.sin(a - 0.2) * r); ctx.lineTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3); ctx.lineTo(x + Math.cos(a + 0.2) * r, y + Math.sin(a + 0.2) * r); ctx.fill(); } }
    // lantern body: metal ring and glass in brushed planes, lit from the upper right
    var TN = st.rank ? ['#2f6a3c', '#1d4238', '#6fae3e', '#c4dc62'] : (st.can ? ['#d9801c', '#97441f', '#f7ac34', '#ffe08a'] : (st.state === 'open' ? ['#6d4a2a', '#472c2c', '#8d673a', '#b98a4c'] : ['#3a4450', '#262a3a', '#4d5a62', '#76828a']));
    disc(x, y, r * 1.12, '#21141c', p[0]); disc(x, y, r * 1.03, st.rank ? '#d99a2c' : (st.state === 'open' ? '#a8642a' : '#5b5560'), p[1]);
    ctx.strokeStyle = st.rank || st.state === 'open' ? '#ffdf8a' : '#8f8a8c'; ctx.lineWidth = Math.max(1, r * 0.07); ctx.beginPath(); ctx.arc(x, y, r * 0.99, -1.5, 0.25); ctx.stroke();
    disc(x, y, r * 0.9, TN[0], p[0] + p[1]);
    if (r > 7) {
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r * 0.89, 0, TAU); ctx.clip();
      ctx.fillStyle = TN[1]; ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.5); ctx.lineTo(x - r * 0.52, y - r * 0.12); ctx.lineTo(x - r * 0.3, y + r * 0.42); ctx.lineTo(x + r * 0.22, y + r * 0.66); ctx.lineTo(x + r * 0.5, y + r); ctx.lineTo(x - r, y + r); ctx.fill();
      ctx.fillStyle = TN[2]; ctx.beginPath(); ctx.moveTo(x - r * 0.3, y - r); ctx.lineTo(x - r * 0.12, y - r * 0.5); ctx.lineTo(x + r * 0.42, y - r * 0.3); ctx.lineTo(x + r * 0.6, y + r * 0.2); ctx.lineTo(x + r, y + r * 0.34); ctx.lineTo(x + r, y - r); ctx.fill();
      ctx.fillStyle = TN[3]; ctx.beginPath(); ctx.moveTo(x + r * 0.1, y - r * 0.84); ctx.lineTo(x + r * 0.52, y - r * 0.62); ctx.lineTo(x + r * 0.8, y - r * 0.16); ctx.lineTo(x + r * 0.56, y - r * 0.36); ctx.lineTo(x + r * 0.2, y - r * 0.62); ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = hexA(bc, st.rank || st.can ? 0.95 : 0.55); ctx.lineWidth = Math.max(1, r * 0.09); ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0.5, 2.5); ctx.moveTo(x + Math.cos(2.8) * r * 0.8, y + Math.sin(2.8) * r * 0.8); ctx.arc(x, y, r * 0.8, 2.8, 5.1); ctx.stroke();
    glyph(glyphOf(n), x, y, r * 1.05, st.rank ? '#fff6d8' : (st.can ? '#351608' : (st.state === 'open' ? '#f3d9a6' : '#b9bcc0')), 2.5);
    if (st.state === 'locked' && r > 15) { ctx.fillStyle = '#17120d'; ctx.beginPath(); ctx.arc(x + r * 0.78, y - r * 0.74, r * 0.36, 0, TAU); ctx.fill(); glyph('lock', x + r * 0.78, y - r * 0.76, r * 0.46, '#c4ccd6', 3); }
    if (st.can) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + r * 0.78, y - r * 0.74, r * 0.36, 0, TAU); ctx.fill(); ctx.strokeStyle = '#b45c00'; ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.beginPath(); ctx.moveTo(x + r * 0.58, y - r * 0.74); ctx.lineTo(x + r * 0.98, y - r * 0.74); ctx.moveTo(x + r * 0.78, y - r * 0.94); ctx.lineTo(x + r * 0.78, y - r * 0.54); ctx.stroke(); }
    // rank pips
    var pw = r * 0.34, px = x - (st.max - 1) * pw * 0.62;
    for (i = 0; i < st.max; i++) { ctx.fillStyle = '#17120d'; ctx.beginPath(); ctx.arc(px + i * pw * 1.24, y + r * 1.04, pw * 0.56, 0, TAU); ctx.fill(); ctx.fillStyle = i < st.rank ? '#ffe27a' : '#6d6254'; ctx.beginPath(); ctx.arc(px + i * pw * 1.24, y + r * 1.04, pw * 0.38, 0, TAU); ctx.fill(); }
    if (sel) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, r * 0.1); ctx.beginPath(); ctx.arc(x, y, r * 1.32, 0, TAU); ctx.stroke(); }
  }
  function drawNodes(t) {
    var z = ui.view === 'tree' && ui.branch;           // zoomed in: the other branches step back
    if (z) { ctx.globalAlpha = 0.34; nodeList().forEach(function (n) { if (n.branch !== z) drawNode(n, 0); }); ctx.globalAlpha = 1; }
    nodeList().forEach(function (n) { if ((!z || n.branch === z) && !(ui.grow && ui.grow.id === n.id)) drawNode(n, t); });
  }

  // ------------------------------------------------------------------ the painter: brush strokes over a finished layer
  // Every stroke takes its colour from the picture below, runs along the form and stops at an edge; big strokes
  // for quiet areas, small ones where there is detail. Works in small steps, so a room is painted over a few frames.
  function later(cv, q, o) { var f = null; return function (ms) { if (!f) { f = painter(cv, q, o); if (!f) return true; if (ms) return false; } return f(ms); }; }   // reading the picture back takes a frame of its own
  function painter(cv, q, o) {
    o = o || {}; var w = Math.round(cv.width / q), h = Math.round(cv.height / q), small = mk(w, h), sc = small.getContext('2d', { willReadFrequently: true }), c = cv.getContext('2d'), d;
    if (!sc || !c) return null;
    try { sc.drawImage(cv, 0, 0, w, h); d = sc.getImageData(0, 0, w, h).data; } catch (e) { return null; }
    var lum = new Uint8Array(w * h), i, sd = 7 + (o.seed || 0); for (i = 0; i < w * h; i++) lum[i] = d[i * 4 + 3] < 190 ? 0 : (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8;
    function rnd() { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }
    var SETS = o.sets || [[10, 34, 10, 0, 70, 0.92], [5.2, 17, 4.6, 0, 150, 0.9], [3.1, 9, 2.1, 46, 999, 0.88]], set = 0, x = 0, y = 0, jit = o.jit || 15, D = o.cold ? [-3, 3, 5] : [7, -5, 13];   // what the darks lean to: petrol at night, plum by day
    function walk(x0, y0, ax, ay, max, l0, k0) {
      var n = 0, k, X, Y, a; for (; n < max; n += 2) { X = (x0 + ax * (n + 2)) | 0; Y = (y0 + ay * (n + 2)) | 0; if (X < 0 || Y < 0 || X >= w || Y >= h) return n + 4; k = Y * w + X; a = k * 4; if (d[a + 3] < 190 || Math.abs(lum[k] - l0) > 17 || Math.abs(d[a] - d[k0]) + Math.abs(d[a + 2] - d[k0 + 2]) > 46) return n; } return n;
    }
    return function (ms) {                              // true when the picture is finished
      var t0 = root.performance ? root.performance.now() : 0, cnt = 0; c.setTransform(q, 0, 0, q, 0, 0); c.globalCompositeOperation = 'source-over';
      while (set < SETS.length) {
        var S = SETS[set], px = x + rnd() * S[0], py = y + rnd() * S[0]; x += S[0]; if (x >= w) { x = 0; y += S[0]; if (y >= h) { y = 0; set++; } }
        if (!(++cnt & 127) && ms && root.performance.now() - t0 > ms) { c.globalAlpha = 1; return false; }
        var X = px | 0, Y = py | 0; if (X < 3 || Y < 3 || X >= w - 3 || Y >= h - 3) { if (X >= w || Y >= h) continue; X = clamp(X, 3, w - 4); Y = clamp(Y, 3, h - 4); }
        var K = Y * w + X, A = K * 4; if (d[A + 3] < 190) continue;
        var gx = lum[K + 2] - lum[K - 2] + (lum[K + 2 - w] - lum[K - 2 - w] + lum[K + 2 + w] - lum[K - 2 + w]) / 2, gy = lum[K + 2 * w] - lum[K - 2 * w] + (lum[K + 2 * w - 1] - lum[K - 2 * w - 1] + lum[K + 2 * w + 1] - lum[K - 2 * w + 1]) / 2, m = Math.abs(gx) + Math.abs(gy);
        if (m < S[3] || m > S[4]) continue;
        var an = m > 9 ? Math.atan2(gy, gx) + Math.PI / 2 : -0.62 + 0.55 * Math.sin(X * 0.011 + Y * 0.017) + (rnd() - 0.5) * 0.7, ax = Math.cos(an), ay = Math.sin(an), l0 = lum[K], f = walk(X, Y, ax, ay, S[1] / 2, l0, A), b = walk(X, Y, -ax, -ay, S[1] / 2, l0, A);
        var wd = S[2] * (0.65 + rnd() * 0.6), len = f + b; if (len < wd * 0.9 && set < 2) continue; if (len < 3) continue;
        // tone planes: steps of light, cool in the dark, warm in the light
        var st = (Math.round(l0 / 15) * 15 - l0) * 0.7 + (rnd() - 0.5) * jit, wm = (rnd() - 0.5) * jit * 0.7, dk = l0 < 95 ? (95 - l0) / 95 : 0, li = l0 > 165 ? (l0 - 165) / 90 : 0;
        c.fillStyle = 'rgb(' + ((d[A] + st + wm + dk * D[0] + li * 5) | 0) + ',' + ((d[A + 1] + st + dk * D[1] + li * 1) | 0) + ',' + ((d[A + 2] + st - wm + dk * D[2] - li * 12) | 0) + ')'; c.globalAlpha = S[5];
        var x0 = px - ax * b, y0 = py - ay * b, x1 = px + ax * f, y1 = py + ay * f, bend = (rnd() - 0.5) * wd * 0.7, mx = (x0 + x1) / 2 - ay * bend, my = (y0 + y1) / 2 + ax * bend, nx = -ay * wd, ny = ax * wd;
        c.beginPath(); c.moveTo(x0 + nx * 0.22, y0 + ny * 0.22); c.quadraticCurveTo(mx + nx * 0.75, my + ny * 0.75, x1, y1); c.lineTo(x1 - nx * 0.2, y1 - ny * 0.2); c.quadraticCurveTo(mx - nx * 0.75, my - ny * 0.75, x0 - nx * 0.3, y0 - ny * 0.3); c.fill();
      }
      c.globalAlpha = 1; return true;
    };
  }
  // canvas weave and slightly darker, warmer edges; one drawImage per frame
  function gradeTex() {
    var k = 'grade' + ui.W + 'x' + ui.H + (LT.star ? 'n' : ''); if (TEX.gradeKey === k) return TEX.grade;
    var cv = mk(ui.W, ui.H), c = cv.getContext('2d'), W = ui.W, Hh = ui.H, i; if (!c) return cv;
    for (i = 0; i < W * Hh / 260; i++) { var x = hash(i, 1) * W, y = hash(i, 2) * Hh, l = 14 + 50 * hash(i, 3); c.strokeStyle = hash(i, 4) > 0.5 ? 'rgba(255,236,190,.045)' : 'rgba(50,20,50,.05)'; c.lineWidth = 0.6 + hash(i, 5); c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y - l * 0.62); c.stroke(); }
    var g = c.createRadialGradient(W / 2, Hh * 0.46, Math.min(W, Hh) * 0.42, W / 2, Hh * 0.5, Math.sqrt(W * W + Hh * Hh) * 0.56); g.addColorStop(0, 'rgba(58,22,26,0)'); g.addColorStop(1, LT.star ? 'rgba(14,14,34,.5)' : 'rgba(62,24,26,.44)'); c.fillStyle = g; c.fillRect(0, 0, W, Hh);
    TEX.gradeKey = k; return (TEX.grade = cv);
  }
  function twos(t) { return Math.floor(t * 12) / 12; }

  // ------------------------------------------------------------------ Professoressa Melita (bust; x,y = middle of the lower edge, s = her height in px)
  // painted once per expression: large planes of light, brushed over, the eyes set last
  var FACE = {
    //        brow left in/out, brow right in/out, lids l/r, look x, mouth
    neutral: { b: [0, 0, 0, 0], l: [1, 1], x: 0, m: 0 }, talk: { b: [-1, 1, -4, -2], l: [1.05, 1.1], x: 0, m: 3 }, look: { b: [1, 0, -5, -5], l: [0.95, 1.12], x: 4.2, m: -1 },
    sly: { b: [4, 2, -9, -5], l: [0.5, 1.08], x: 2.4, m: 1 }, happy: { b: [-3, 0, -5, -1], l: [0.66, 0.7], x: 0.5, m: 2 }
  };
  function melitaArt(mood, mouth, blink) {
    var key = 'mel' + mood + mouth + (blink ? 'b' : ''); if (TEX[key]) return TEX[key];
    var S = 340, cv = mk(S, S), c = cv.getContext('2d'); if (!c) return cv; var F = FACE[mood] || FACE.neutral, u = S / 212;
    c.setTransform(u, 0, 0, u, S / 2, S); c.lineJoin = 'round'; c.lineCap = 'round';
    function P(col, a) { c.fillStyle = col; c.beginPath(); for (var i = 0; i < a.length; i += 2) { if (i) c.lineTo(a[i], a[i + 1]); else c.moveTo(a[0], a[1]); } c.closePath(); c.fill(); }
    function L(col, w, a) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a[0], a[1]); if (a.length === 6) c.quadraticCurveTo(a[2], a[3], a[4], a[5]); else for (var i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]); c.stroke(); }
    // hair behind the head and the bun with her pencil
    P('#3f3a4c', [-40, -132, -38, -160, -24, -178, 0, -184, 24, -178, 38, -160, 40, -134, 34, -118, -34, -114]);
    P('#4a4456', [-20, -176, -22, -190, -8, -199, 12, -199, 25, -189, 23, -175, 6, -169]); P('#8f8784', [0, -198, 12, -199, 25, -189, 23, -177, 12, -180, 6, -190]); P('#d8c6a0', [12, -196, 22, -189, 21, -181, 15, -186]);
    L('#2f2a3a', 1.6, [-17, -186, 0, -178, 18, -186]); L('#6d6670', 1.8, [-12, -194, 2, -186, 8, -176]);
    L('#5a2c22', 5, [-32, -192, 34, -176]); L('#e8a02c', 3.4, [-32, -192.8, 30, -178]); P('#f3dcb0', [30, -180, 40, -174.5, 32, -174]);
    // dress, collar, ochre scarf
    P('#33504a', [-88, 0, -84, -34, -62, -58, -30, -70, 28, -70, 60, -60, 82, -36, 88, 0]); P('#1d3038', [-88, 0, -84, -34, -62, -58, -30, -70, -20, -52, -34, -20, -28, 0]); P('#213a3c', [-52, 0, -60, -30, -50, -44, -40, -18, -36, 0]);
    P('#5f7550', [34, -68, 60, -60, 82, -36, 88, 0, 70, 0, 62, -30, 44, -50]); P('#b9a862', [60, -60, 82, -36, 87, -8, 78, -22, 66, -46]); P('#2a443f', [28, 0, 34, -30, 42, -40, 44, 0]);
    P('#8a4f46', [-16, -92, 16, -92, 22, -62, 0, -50, -22, -62]); P('#6b3a44', [-16, -94, 18, -94, 10, -84, -4, -78, -18, -72]); P('#a8674e', [-6, -78, 8, -82, 10, -62, -2, -56]); P('#7a4444', [-4, -80, -1, -80, -3, -58, -6, -60]); P('#d3935f', [8, -82, 17, -90, 21, -64, 10, -60]);
    P('#e9d3a6', [-26, -70, -10, -56, 4, -22, 0, 0, -16, 0, -20, -34]); P('#a08a86', [-26, -70, -10, -56, -8, -30, -18, -20, -20, -34]); P('#fff0c6', [24, -70, 12, -54, 4, -24, 8, 0, 20, 0, 26, -40]);
    P('#c07a24', [-30, -76, -8, -60, 14, -62, 30, -78, 34, -64, 14, -46, -10, -44, -32, -60]); P('#7a3f2c', [-30, -76, -8, -60, -6, -44, -20, -50, -32, -60]); P('#f0b548', [10, -61, 30, -78, 34, -65, 18, -50, 12, -52]); P('#a35e20', [-10, -46, 6, -46, -2, -18, -10, 2, -26, 0, -18, -24]); P('#e0982e', [-2, -46, 6, -46, 0, -20, -6, -4, -10, -6, -5, -26]);
    // key brooch, date stamp in the breast pocket
    L('#4a2430', 4.6, [46, -36, 46, -14]); L('#f6c65a', 2.6, [46, -34, 46, -14, 51, -14]); L('#f6c65a', 2.6, [46, -20, 51, -20]); c.beginPath(); c.arc(46, -39, 5, 0, TAU); c.stroke();
    // ears, face mass
    P('#7c4650', [-36, -138, -41, -132, -38, -114, -31, -110]); P('#e3a269', [34, -138, 41, -134, 38, -115, 31, -110]); P('#b5714f', [35, -130, 38, -128, 36, -118, 33, -116]);
    P('#bd7c57', [-34, -142, -31, -160, -16, -171, 10, -171, 28, -161, 35, -142, 34, -120, 27, -98, 10, -83, -8, -83, -24, -95, -33, -118]);
    // shadow side, large light shapes
    P('#94594f', [-34, -142, -31, -160, -16, -171, -14, -160, -22, -146, -25, -134, -19, -118, -25, -106, -16, -94, -8, -83, -24, -95, -33, -118]); P('#6f4354', [-34, -142, -31, -152, -29, -130, -31, -113, -22, -96, -24, -95, -33, -118]); P('#a9684f', [-24, -118, -14, -119, -9, -108, -13, -98, -21, -104]); P('#c98a5e', [-27, -158, -16, -168, -8, -166, -13, -150, -24, -146]); P('#dda06a', [-21, -118, -12, -118, -10, -110, -17, -110]);
    P('#e4a970', [0, -168, 12, -169, 28, -160, 34, -144, 20, -142, 6, -146, -2, -152]); P('#ffd79a', [14, -166, 27, -159, 32, -148, 20, -151]); P('#cf9062', [-14, -166, -2, -168, -3, -152, -14, -148]);
    P('#eab077', [10, -119, 24, -122, 34, -130, 33, -116, 26, -104, 16, -106]); P('#ffd596', [20, -119, 33, -126, 32, -116, 25, -109]); P('#a4614f', [13, -98, 25, -104, 30, -110, 27, -98, 12, -84, 6, -85]); P('#cf7f5c', [-20, -116, -10, -118, -8, -106, -16, -104]);
    P('#d99b68', [-6, -92, 8, -93, 12, -86, 8, -83, -6, -83]);
    // eye sockets: cool; bags under the eyes: a librarian reads at night
    P('#7a4c5e', [-27, -136, -14, -141, -5, -136, -5, -126, -14, -121, -25, -125]); P('#94606a', [6, -137, 17, -142, 30, -137, 29, -127, 19, -121, 7, -126]); P('#8b6a78', [-23, -124, -14, -121, -7, -124, -12, -117.5, -20, -119]); P('#a57a7c', [9, -124, 18, -121, 27, -125, 23, -118, 13, -117.5]);
    // nose
    P('#e8ae74', [-1, -141, 6, -141, 8, -124, 14, -112, 9, -107, 1, -108, -1, -120]); P('#ffdca4', [2, -139, 5.5, -139, 7, -122, 11, -113, 6, -112, 3, -122]); P('#75424f', [-1, -141, -1, -120, 1, -108, -7, -107, -10, -112, -5, -120, -5, -134]); P('#5b2f42', [-6, -107, 1, -105.5, 9, -106.5, 5, -103.5, -3, -103.5]);
    // folds of sixty years of whispering
    L('#8a4c4a', 1.6, [13, -109, 19, -101, 16, -93]); L('#5b3048', 1.8, [-11, -109, -17, -101, -14, -93]);  L('#a4614f', 1.1, [30, -128, 33, -131]); L('#a4614f', 1.1, [30, -125, 34, -125]);
    // planes of an old, amused face: temple, chin, upper lip, jowls, ear shell; then strokes for wrinkles, age spots, dust
    P('#f2bf84', [29, -146, 34, -142, 33, -130, 29, -134]); P('#d08a5e', [22, -106, 28, -110, 26, -100, 20, -95]); P('#edb27a', [-3, -89.5, 5, -90, 8, -86, 2, -83.6]); P('#c27a56', [-7, -104, 0, -102.5, 6, -103, 9, -99, 0, -99.6, -8, -99.4]); P('#e3a46e', [2, -102.4, 6, -102.8, 8, -99.6, 3, -99.8]); P('#8e4c48', [37.5, -131, 39.5, -124, 36.5, -116, 35.6, -122]); P('#ffd9a0', [38, -134, 41, -132, 40, -125, 39, -129]);
    function st(col, w, a) { for (var i = 0; i < a.length; i += 6) { var x0 = a[i], y0 = a[i + 1], cx = a[i + 2], cy = a[i + 3], x1 = a[i + 4], y1 = a[i + 5], dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2; c.fillStyle = col; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx + nx, cy + ny, x1, y1); c.quadraticCurveTo(cx - nx, cy - ny, x0, y0); c.fill(); } }
    st('#8a4c46', 1.7, [29, -133, 33, -135, 36, -138, 29.5, -130, 33, -130, 36.5, -131, 29, -127, 32, -124.5, 35, -123, -27, -133, -30, -135, -33, -139, -27, -129, -30, -128, -33, -128]);
    st('#a8674e', 1.5, [-13, -160, 2, -165, 21, -159, -15, -153.6, 3, -158, 25, -151.6, 24, -116, 27, -111, 25, -105, 28, -118, 31, -113, 29, -107, -24, -114, -26, -108, -22, -101]);
    st('#ffe0a8', 1.3, [26, -115, 29, -110, 26.6, -104, 14, -121, 20, -119.6, 26, -122.6, 4, -136, 5, -126, 9, -116]);
    st('#7d454a', 1.1, [-5, -101, -5.4, -99, -5, -97.4, -1, -101, -1, -99, -0.6, -97.6, 4, -101, 4.4, -99, 4, -97.6, 8, -101, 8.8, -99, 9, -97.4, 0, -141.6, -1, -146, 0, -150, 5, -142, 6.4, -146, 6, -150]);
    c.fillStyle = 'rgba(122,62,52,.5)'; [[27, -140, 1.3], [24, -143, 0.8], [31, -121, 1], [15, -107, 0.7], [-20, -113, 1.1], [-26, -121, 0.8], [11, -152, 0.9], [-12, -154, 1.1]].forEach(function (q) { P('rgba(122,62,52,.5)', [q[0] - q[2], q[1], q[0], q[1] - q[2] * 0.8, q[0] + q[2] * 1.2, q[1] + 0.2, q[0] + 0.1, q[1] + q[2]]); });
    // mouth
    var my = -96, up = F.m === 2 ? 4.5 : (F.m === 1 ? 1 : (F.m === -1 ? -1 : 0)), ru = F.m === 1 ? 5.5 : up, op = mouth * 2.6;
    if (op) { P('#3a1626', [-10, my - 0.5, 0, my - 2 - op * 0.3, 11, my - 1, 8, my + op, 1, my + op + 2, -7, my + op]); P('#f3dfc0', [-7, my - 1, 8, my - 1.4, 6, my + 1.2, -5, my + 1.2]); }
    P('#8c3b42', [-12, my - up * 0.6, -4, my - 3.2 - op * 0.3, 0.5, my - 2.2 - op * 0.3, 5, my - 3.4 - op * 0.3, 13, my - ru * 0.75, 5, my + 0.2 - op * 0.2, -4, my + 0.4 - op * 0.2]);
    P('#b9564f', [-9, my + 0.6 + op, 1, my + 1 + op, 10, my + op - 0.2, 6, my + 4.2 + op, -4, my + 4.4 + op]); P('#e98d70', [2, my + 1.4 + op, 8, my + 0.9 + op, 5, my + 3.2 + op, 1, my + 3 + op]); L('#4a1c2c', 1.3, [-13, my - up * 0.7, 1, my + 1.6 - op * 0.3, 14, my - ru * 0.85]);
    // hair in front: angular strands swept to the bun
    P('#5b5462', [-35, -130, -38, -150, -30, -168, -12, -180, 6, -181, -8, -171, -21, -160, -28, -146, -30, -132]); P('#8f8784', [6, -181, 24, -176, 37, -160, 38, -140, 34, -130, 33, -146, 26, -159, 10, -169, -6, -172, -10, -178]); P('#d8c6a0', [14, -178, 26, -173, 36, -160, 37, -148, 30, -160, 18, -169, 4, -173]); P('#fff0c4', [24, -172, 33, -163, 35, -155, 28, -164]);
    P('#b6aca0', [-26, -166, -10, -177, 4, -178, -12, -169, -22, -160]); L('#3f3a4c', 1.4, [-30, -160, -14, -174, 6, -178]); L('#6b6370', 1.4, [30, -166, 16, -174, 0, -176]); L('#c9bda8', 1.5, [-32, -152, -40, -136, -36, -120]); L('#f3dfb4', 1.3, [35, -150, 43, -136, 38, -118]); L('#8f8784', 1.2, [8, -172, 14, -162, 10, -154]);
    // hair: pointed clumps from the hairline up to the bun, three tones, a few that got away
    for (var hi = 0; hi < 22; hi++) { var hu = hi / 21, hx = lerp(-35, 36, hu), hy = -138 - Math.sin(hu * 3.14) * 34 + (hu > 0.5 ? -4 : 0), tx = lerp(-14, 20, hu), ty = -179 + Math.abs(hu - 0.5) * 6, mx2 = lerp(-38, 40, hu), my2 = -160 - Math.sin(hu * 3.14) * 18, tone = hu < 0.32 ? ['#514a5e', '#6f6875', '#8d8790'] : (hu < 0.62 ? ['#77707a', '#9c948f', '#c4b69c'] : ['#8a8280', '#cbb992', '#fff0c4']); st(tone[hi % 3], 5.2, [hx, hy, mx2, my2, tx, ty]); st(tone[(hi + 1) % 3], 2, [hx + 1.6, hy - 1, mx2 + 1.6, my2 - 1, tx + 1, ty]); }
    st('#8d8790', 2, [-33, -140, -40, -124, -35, -108, -30, -146, -36, -134, -33, -126]); st('#f3dfb4', 1.9, [35, -146, 42, -130, 37, -112, 31, -156, 40, -148, 41, -138, 12, -196, 22, -203, 30, -200]); st('#4a4456', 1.8, [-14, -196, -22, -202, -28, -199, 2, -198, 4, -204, 11, -207]);
    // knitting and mending on the dress: rows of small strokes, a patch with stitches
    for (hi = 0; hi < 70; hi++) { var kx = lerp(-80, 80, hash(hi, 81)), ky = -4 - 54 * hash(hi, 82) * (1 - Math.abs(kx) / 130); if (Math.abs(kx) < 30) continue; st(kx > 0 ? (hi % 2 ? '#7f9258' : '#3d5a48') : (hi % 2 ? '#3f5f5a' : '#16262e'), 1.7, [kx, ky, kx + 3, ky - 3, kx + 7, ky - 1]); }
    P('#8a4a34', [-66, -34, -50, -38, -46, -22, -62, -17]); st('#e8c78a', 1.3, [-67, -30, -65, -30.5, -62, -31, -65.6, -24, -63, -24.5, -60.5, -25, -58, -38.6, -57.5, -36, -57, -33.6, -51, -34, -49, -34, -46, -34.6, -49, -26, -47, -26, -44.4, -26.6]);
    var job = painter(cv, u, { seed: 31, jit: 13, sets: [[6, 17, 5, 0, 60, 0.75], [3.4, 11, 2.6, 0, 240, 0.72], [2, 6, 1.25, 50, 999, 0.75]] }); if (job) job(0);
    c.setTransform(u, 0, 0, u, S / 2, S); c.globalAlpha = 1;
    // the focus, painted last: eyes, brows, glasses
    [[-15, 0], [18, 1]].forEach(function (e) {
      var x = e[0], y = -130, k = e[1], op2 = blink ? 0 : F.l[k], hh = 4.6 * op2, lit = k === 1;
      if (op2 > 0.15) {
        c.save(); c.beginPath(); c.moveTo(x - 9.5, y + 1); c.quadraticCurveTo(x - 2, y - hh * 1.75, x + 9.5, y - 0.6); c.quadraticCurveTo(x + 2, y + hh * 1.35, x - 9.5, y + 1); c.clip();
        c.fillStyle = lit ? '#f3e2c4' : '#c9b0ac'; c.fillRect(x - 11, y - 11, 22, 22); c.fillStyle = 'rgba(80,46,78,.55)'; c.fillRect(x - 11, y - 11, 22, 11 - hh * 0.3);
        var ix = x + F.x; c.fillStyle = '#2b1a20'; c.beginPath(); c.arc(ix, y - 0.6, 5, 0, TAU); c.fill(); c.fillStyle = '#7d5a24'; c.beginPath(); c.arc(ix, y - 0.6, 4.2, 0, TAU); c.fill(); c.fillStyle = '#e0a63c'; c.beginPath(); c.moveTo(ix, y - 0.6); c.arc(ix, y - 0.6, 3.9, 0.15, 2.3); c.fill(); c.fillStyle = '#170d14'; c.beginPath(); c.arc(ix, y - 0.8, 2, 0, TAU); c.fill();
        c.fillStyle = '#fffbe8'; c.beginPath(); c.moveTo(ix + 0.8, y - 3.6); c.lineTo(ix + 3, y - 2.8); c.lineTo(ix + 1.7, y - 1.1); c.fill(); c.restore();
      }
      c.strokeStyle = '#2b1420'; c.lineWidth = 2.3; c.beginPath(); c.moveTo(x - 10.5, y + 1.6); c.quadraticCurveTo(x - 2, blink ? y + 3.4 : y - hh * 1.75, x + 10.8, y - 1.2); c.stroke();
      c.strokeStyle = '#6a3a48'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 7, y + 2.6 + hh * 0.2); c.quadraticCurveTo(x + 1, y + hh * 1.4 + 1, x + 8, y + 1); c.stroke(); c.strokeStyle = lit ? '#b9745a' : '#5b3048'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - 8, y - 2.5 - hh * 0.7); c.quadraticCurveTo(x, y - 4.5 - hh * 1.3, x + 9, y - 3.5 - hh * 0.5); c.stroke();
    });
    var B = F.b;                                       // brows: a mass of single strokes
    [[-5, -28, B[0], B[1], '#3d3546', '#6d6470'], [7, 32, B[2], B[3], '#5d5358', '#d8c6a0']].forEach(function (b, k) { for (var i = 0; i < 9; i++) { var q = i / 8, x = lerp(b[0], b[1], q), y = -137.6 + lerp(b[2], b[3], q) - Math.sin(q * 2.6) * 6, dir = k ? 1 : -1; st(b[4], 4.4 - q * 1.6, [x - dir * 1.5, y + 2.6, x + dir * 2, y - 1.4, x + dir * 6, y - 1.6 + q * 2]); if (i % 3 === 1) st(b[5], 1.5, [x, y + 0.6, x + dir * 2.4, y - 2, x + dir * 6, y - 2.4 + q * 2]); } });
    c.lineWidth = 2.1; c.strokeStyle = '#6a2f26'; c.beginPath(); c.ellipse(-15, -128, 13.2, 11.6, 0, 0, TAU); c.moveTo(31.6, -128); c.ellipse(18, -128, 13.6, 11.8, 0, 0, TAU); c.moveTo(-2, -130); c.quadraticCurveTo(1.5, -133, 4.6, -130); c.moveTo(-28, -130); c.lineTo(-37, -133); c.moveTo(31.6, -130); c.lineTo(38, -133); c.stroke();
    c.lineWidth = 1.2; c.strokeStyle = '#ffd27a'; c.beginPath(); c.ellipse(18, -128, 13.6, 11.8, 0, -1.7, 0.35); c.stroke(); c.beginPath(); c.ellipse(-15, -128, 13.2, 11.6, 0, -1.5, -0.4); c.stroke(); c.fillStyle = 'rgba(255,240,200,.30)'; P('rgba(255,240,200,.28)', [22, -138, 27, -135, 19, -119, 14, -119]);
    c.strokeStyle = '#e0a63c'; c.lineWidth = 1.3; c.setLineDash([2.4, 1.5]); c.beginPath(); c.moveTo(-37, -132); c.quadraticCurveTo(-50, -96, -36, -66); c.moveTo(38, -132); c.quadraticCurveTo(50, -96, 36, -68); c.stroke(); c.setLineDash([]);
    P('#efe0bd', [-1.4, -134, 4.2, -134.4, 4.6, -129.4, -1, -129]); st('#a08a78', 0.9, [0.4, -134, 0.8, -131.6, 0.6, -129.4, 2.6, -134, 3, -132, 2.8, -129.4]); // the bridge is mended with tape
    P('#3c4a72', [22, -108, 28, -111, 27, -108, 24, -105.5]); P('rgba(236,190,120,.75)', [-22, -110, -18, -111, -20, -108.6]); L('#ffe4a4', 1.7, [35.4, -146, 35.4, -122]); L('#ffe4a4', 1.5, [33.4, -117, 27.6, -99, 14, -86]); L('#ffe4a4', 1.8, [66, -55, 81, -37, 86.6, -8]);
    return (TEX[key] = cv);
  }
  function melita(c, x, y, s, mood, t) {
    var still = calm() || forced.still, tt = still ? 0 : twos(t), blink = !still && (tt % 3.75) < 0.17, mouth = mood === 'talk' && !still ? [0, 1, 2, 1, 2, 0, 1][Math.floor(tt * 9) % 7] : 0, nod = still ? 0 : Math.sin(tt * 1.1) * s * 0.006, W = s * 1.02;
    var a = melitaArt(mood, mouth, blink); c.drawImage(a, x - W / 2, y - W + nod, W, W);
  }
  function cat(x, z, h, t) {
    if (!vis(z)) return; var s = PS(z), X = PX(x, z), Y = PY(h, z), br = calm() || forced.still ? 0 : Math.sin(t * 1.6) * 0.02, awake = ui.t - ui.catT < 2.4;
    if (s < 6) return; ctx.save(); ctx.translate(X, Y);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-s * 0.36, -1, s * 0.72, 2);
    ctx.fillStyle = '#d98032'; ctx.beginPath(); ctx.ellipse(0, -s * (0.13 + br / 2), s * 0.33, s * (0.15 + br), 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#b3601e'; ctx.lineWidth = Math.max(0.8, s * 0.025); for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(s * (0.02 + i * 0.075), -s * 0.27); ctx.lineTo(s * (0.05 + i * 0.075), -s * 0.17); ctx.stroke(); }
    var hy = -s * (awake ? 0.27 : 0.12);
    ctx.fillStyle = '#e58d3c'; ctx.beginPath(); ctx.ellipse(-s * 0.24, hy, s * 0.125, s * 0.105, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(-s * 0.35, hy - s * 0.05); ctx.lineTo(-s * 0.33, hy - s * 0.17); ctx.lineTo(-s * 0.26, hy - s * 0.09); ctx.moveTo(-s * 0.22, hy - s * 0.09); ctx.lineTo(-s * 0.14, hy - s * 0.17); ctx.lineTo(-s * 0.13, hy - s * 0.04); ctx.fill();
    ctx.strokeStyle = '#4a2410'; ctx.lineWidth = Math.max(0.7, s * 0.016); ctx.beginPath();
    if (awake) { ctx.fillStyle = '#d9f27a'; ctx.fillRect(-s * 0.3, hy - s * 0.03, s * 0.04, s * 0.045); ctx.fillRect(-s * 0.21, hy - s * 0.03, s * 0.04, s * 0.045); }
    else { ctx.arc(-s * 0.28, hy - s * 0.01, s * 0.022, 0.1, Math.PI - 0.1); ctx.moveTo(-s * 0.172, hy - s * 0.01); ctx.arc(-s * 0.194, hy - s * 0.01, s * 0.022, 0.1, Math.PI - 0.1); ctx.stroke(); }
    ctx.strokeStyle = '#d98032'; ctx.lineWidth = s * 0.075; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(s * 0.28, -s * 0.07); ctx.quadraticCurveTo(s * 0.5, s * (0.02 + br * 2), s * 0.38, s * 0.2); ctx.stroke();
    ctx.restore();
    if (awake) { ctx.fillStyle = '#fff'; ctx.font = '700 ' + Math.max(11, s * 0.16) + 'px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('prrr…', X, Y - s * 0.55 - (ui.t - ui.catT) * 6); }
    else if (!calm()) { ctx.fillStyle = 'rgba(90,60,30,.7)'; ctx.font = '700 ' + Math.max(8, s * 0.13) + 'px Rubik, sans-serif'; ctx.fillText('z', X - s * 0.2 + ((t * 0.4) % 1) * s * 0.12, Y - s * 0.32 - ((t * 0.4) % 1) * s * 0.25); }
  }

  // ------------------------------------------------------------------ texts
  var TXT = {
    title: L3('La Biblioteca', 'Die Bibliothek', 'La Biblioteca'), close: L3('Chiudi', 'Schließen', 'Cerrar'), back: L3('Indietro', 'Zurück', 'Atrás'),
    tree: L3('L’albero', 'Der Baum', 'El árbol'), shelves: L3('Gli scaffali', 'Die Regale', 'Las estanterías'), secret: L3('Libri segreti', 'Geheime Bücher', 'Libros secretos'),
    points: L3('punti', 'Punkte', 'puntos'), level: L3('Livello', 'Level', 'Nivel'), study: L3('Studia', 'Lernen', 'Estudiar'), now: L3('Adesso', 'Jetzt', 'Ahora'), next: L3('Dopo', 'Danach', 'Después'),
    cost: L3('Costo', 'Kosten', 'Coste'), pt1: L3('1 punto', '1 Punkt', '1 punto'), rank: L3('Grado', 'Stufe', 'Grado'), full: L3('Imparato del tutto', 'Vollständig gelernt', 'Aprendido del todo'),
    hint: L3('Tocca una lanterna', 'Tippe auf eine Laterne', 'Toca un farol'), prune: L3('Pota l’albero', 'Baum zurückschneiden', 'Podar el árbol'),
    pruneQ: L3('Riprendi tutti i punti. Costa', 'Du bekommst alle Punkte zurück. Es kostet', 'Recuperas todos los puntos. Cuesta'), pruneYes: L3('Sì, pota', 'Ja, schneiden', 'Sí, poda'), no: L3('No', 'Nein', 'No'),
    lesson: L3('Prima ripassiamo', 'Erst wiederholen wir', 'Primero repasamos'), rule: L3('La regola', 'Die Regel', 'La regla'), ready: L3('Sono pronto: 3 domande', 'Ich bin bereit: 3 Fragen', 'Estoy listo: 3 preguntas'), go: L3('Avanti', 'Weiter', 'Siguiente'),
    right: L3('Giusto!', 'Richtig!', '¡Correcto!'), wrong: L3('Non proprio.', 'Nicht ganz.', 'No exactamente.'), sol: L3('Giusto è:', 'Richtig ist:', 'Lo correcto es:'),
    won: L3('Imparato!', 'Gelernt!', '¡Aprendido!'), lost: L3('Quasi! Riprova quando vuoi.', 'Fast! Versuch es, wann du willst.', '¡Casi! Inténtalo cuando quieras.'), lostS: L3('Non hai perso niente: né punti né rottami.', 'Du hast nichts verloren: weder Punkte noch Schrott.', 'No has perdido nada: ni puntos ni chatarra.'), again: L3('Ancora una volta', 'Noch einmal', 'Otra vez'), toTree: L3('Torna all’albero', 'Zurück zum Baum', 'Volver al árbol'),
    words: L3('Parole', 'Wörter', 'Palabras'), rules: L3('Regole', 'Regeln', 'Reglas'), search: L3('Cerca una parola…', 'Wort suchen …', 'Busca una palabra…'), more: L3('Mostra altre', 'Mehr zeigen', 'Mostrar más'),
    noWords: L3('Ancora nessuna parola: corri e rompi qualche cassa!', 'Noch keine Wörter: Fahr los und zerbrich ein paar Kisten!', 'Aún no hay palabras: ¡corre y rompe unas cajas!'), noHit: L3('Nessuna parola trovata.', 'Kein Wort gefunden.', 'Ninguna palabra encontrada.'),
    noRules: L3('Ancora nessuna regola: le trovi nei livelli.', 'Noch keine Regeln: Du findest sie in den Leveln.', 'Aún no hay reglas: las encuentras en los niveles.'), sure: L3('sicura', 'sitzt', 'segura'),
    opens: L3('Si apre al livello', 'Öffnet sich auf Level', 'Se abre en el nivel'), listen: L3('Ascolta', 'Anhören', 'Escuchar'), melita: L3('Professoressa Melita', 'Professorin Melita', 'Profesora Melita')
  };
  // what she says; `if` picks lines that fit, the rest is small talk
  var LINES = [
    { m: 'talk', if: function (c) { return c.level <= 2 && !c.spent; }, t: L3('Benvenuto. Qui si parla piano, anche con il casco.', 'Willkommen. Hier spricht man leise, auch mit Helm.', 'Bienvenido. Aquí se habla bajito, incluso con casco.') },
    { m: 'sly', if: function (c) { return c.points > 0; }, t: L3('L’albero ha sete di sapere. E tu hai dei punti.', 'Der Baum dürstet nach Wissen. Und du hast Punkte.', 'El árbol tiene sed de saber. Y tú tienes puntos.') },
    { m: 'look', if: function (c) { return c.points > 3; }, t: L3('Quanti punti! Non si mettono in banca, sai?', 'So viele Punkte! Die bringt man nicht zur Bank, weißt du?', '¡Cuántos puntos! No se guardan en el banco, ¿sabes?') },
    { m: 'talk', if: function (c) { return !c.points && c.level < 40; }, t: L3('Niente punti? Allora corri, poi torna a leggere.', 'Keine Punkte? Dann fahr, und komm danach lesen.', '¿Sin puntos? Pues corre y luego vuelve a leer.') },
    { m: 'happy', if: function (c) { return c.spent >= 6; }, t: L3('Guarda che foglie! Le ho contate due volte.', 'Schau, diese Blätter! Ich habe sie zweimal gezählt.', '¡Mira qué hojas! Las he contado dos veces.') },
    { m: 'happy', if: function (c) { return c.spent >= 24; }, t: L3('Quest’albero è più colto di molti generali.', 'Dieser Baum ist gebildeter als viele Generäle.', 'Este árbol es más culto que muchos generales.') },
    { m: 'sly', if: function (c) { return c.corona; }, t: L3('Una corona! Adesso non montarti la testa.', 'Eine Krone! Jetzt bild dir bloß nichts ein.', '¡Una corona! Ahora no te lo creas demasiado.') },
    { m: 'sly', if: function (c) { return c.night; }, t: L3('È tardi. I libri dormono, ma non dicono niente.', 'Es ist spät. Die Bücher schlafen, aber sie verraten nichts.', 'Es tarde. Los libros duermen, pero no dicen nada.') },
    { m: 'look', if: function (c) { return c.rain; }, t: L3('Piove. Il secchio è sotto il tetto, tu sotto i libri.', 'Es regnet. Der Eimer steht unterm Dach, du unter den Büchern.', 'Llueve. El cubo está bajo el techo, y tú bajo los libros.') },
    { m: 'sly', if: function (c) { return c.bond('nonna') >= 2; }, t: L3('Nonna parla bene di te. Con me non lo fa mai.', 'Nonna spricht gut von dir. Von mir nie.', 'La Nonna habla bien de ti. De mí, nunca.') },
    { m: 'look', if: function (c) { return c.bond('nonna') <= -2; }, t: L3('Nonna è triste. Io non ho detto niente. Per ora.', 'Nonna ist traurig. Ich habe nichts gesagt. Bis jetzt.', 'La Nonna está triste. Yo no he dicho nada. De momento.') },
    { m: 'sly', if: function (c) { return c.bond('guze') >= 2; }, t: L3('Ġużè ha riportato un libro. Dopo undici anni.', 'Ġużè hat ein Buch zurückgebracht. Nach elf Jahren.', 'Ġużè ha devuelto un libro. Después de once años.') },
    { m: 'sly', t: L3('Il pirata con l’elmo legge poesie. Non lo sai da me.', 'Der Pirat mit dem Helm liest Gedichte. Das weißt du nicht von mir.', 'El pirata del casco lee poemas. Yo no te he dicho nada.') },
    { m: 'talk', t: L3('Il gatto si chiama Silenzio. È l’unico che lo rispetta.', 'Der Kater heißt Stille. Er ist der Einzige, der sie einhält.', 'El gato se llama Silencio. Es el único que lo respeta.') },
    { m: 'talk', t: L3('Questo albero è una multa. Pagata con un seme.', 'Dieser Baum ist eine Strafgebühr. Bezahlt mit einem Samen.', 'Este árbol es una multa. Pagada con una semilla.') },
    { m: 'look', t: L3('Quella bici perde olio. Io perdo la pazienza.', 'Dieses Rad verliert Öl. Ich verliere die Geduld.', 'Esa bici pierde aceite. Yo pierdo la paciencia.') },
    { m: 'sly', t: L3('So chi ha rubato il miele. Ma nessuno me lo chiede.', 'Ich weiß, wer den Honig gestohlen hat. Aber niemand fragt mich.', 'Sé quién robó la miel. Pero nadie me lo pregunta.') },
    { m: 'happy', t: L3('Un errore qui non costa niente. Un ritardo, sì.', 'Ein Fehler kostet hier nichts. Verspätung schon.', 'Aquí un error no cuesta nada. Un retraso, sí.') }
  ];
  var LOSE_LINE = L3('Anche l’albero perde foglie. Poi ricrescono.', 'Auch der Baum verliert Blätter. Dann wachsen sie nach.', 'El árbol también pierde hojas. Luego crecen otra vez.');
  var PRAISE = [L3('Brava testa! E con il casco, pure.', 'Kluger Kopf! Und das mit Helm.', '¡Buena cabeza! Y encima con casco.'), L3('Bene. Quasi sorrido.', 'Gut. Ich lächle beinahe.', 'Bien. Casi sonrío.'), L3('Una foglia nuova. La scrivo nel registro.', 'Ein neues Blatt. Das kommt ins Buch.', 'Una hoja nueva. La apunto en el registro.'), L3('Silenzio ha aperto un occhio. È un applauso.', 'Stille hat ein Auge geöffnet. Das ist Applaus.', 'Silencio ha abierto un ojo. Eso es un aplauso.')];
  var BOOKS = [
    { lv: 2, c: '#8a2f27', t: L3('Il tetto e il seme', 'Das Dach und der Samen', 'El techo y la semilla'), p: [
      L3('Una notte il cielo è caduto sulla biblioteca. Il tetto si è rotto, ma i libri sono rimasti asciutti.', 'Eines Nachts fiel der Himmel auf die Bibliothek. Das Dach brach, doch die Bücher blieben trocken.', 'Una noche el cielo cayó sobre la biblioteca. El techo se rompió, pero los libros quedaron secos.'),
      L3('Poi è arrivato Ċikku, con un libro in ritardo. Non aveva soldi per la multa. Aveva un seme.', 'Dann kam Ċikku mit einem überfälligen Buch. Geld für die Strafe hatte er nicht. Er hatte einen Samen.', 'Luego llegó Ċikku, con un libro atrasado. No tenía dinero para la multa. Tenía una semilla.'),
      L3('«Va bene», ha detto Melita. «Ma niente rumore.» Da allora la multa cresce in silenzio.', '„Na gut“, sagte Melita. „Aber kein Lärm.“ Seitdem wächst die Strafe in aller Stille.', '«Está bien», dijo Melita. «Pero sin ruido.» Desde entonces la multa crece en silencio.')] },
    { lv: 5, c: '#2f5570', t: L3('Il registro dei prestiti', 'Das Ausleihbuch', 'El registro de préstamos'), p: [
      L3('Pagina quaranta: «Storia di un’ora». È il prestito più vecchio di tutti.', 'Seite vierzig: „Geschichte einer Stunde“. Es ist die älteste Ausleihe von allen.', 'Página cuarenta: «Historia de una hora». Es el préstamo más antiguo de todos.'),
      L3('Al posto del nome c’è solo una lettera: Ġ. «Non sono io», giura Ġużè.', 'Statt eines Namens steht da nur ein Buchstabe: Ġ. „Ich war es nicht“, schwört Ġużè.', 'En lugar del nombre hay solo una letra: Ġ. «No soy yo», jura Ġużè.'),
      L3('Accanto Melita ha scritto: «In ritardo». Poi, più piccolo: «Spero che stia bene».', 'Daneben schrieb Melita: „Überfällig“. Und dann, kleiner: „Hoffentlich geht es ihm gut“.', 'Al lado Melita escribió: «Con retraso». Y luego, más pequeño: «Espero que esté bien».')] },
    { lv: 9, c: '#c9922e', t: L3('Come dorme un gatto', 'Wie ein Kater schläft', 'Cómo duerme un gato'), p: [
      L3('Regola uno: scegli il libro più importante. Poi siediti sopra.', 'Regel eins: Such dir das wichtigste Buch. Dann setz dich drauf.', 'Regla uno: elige el libro más importante. Luego siéntate encima.'),
      L3('Regola due: se arrivano i pirati, non aprire gli occhi. Si vergognano e vanno via.', 'Regel zwei: Wenn Piraten kommen, mach die Augen nicht auf. Sie schämen sich und gehen.', 'Regla dos: si llegan los piratas, no abras los ojos. Les da vergüenza y se van.'),
      L3('Regola tre non c’è. L’autore si è addormentato.', 'Regel drei gibt es nicht. Der Autor ist eingeschlafen.', 'La regla tres no existe. El autor se durmió.')] },
    { lv: 13, c: '#3f6b52', t: L3('Lettere mai spedite', 'Nie abgeschickte Briefe', 'Cartas nunca enviadas'), p: [
      L3('«Cara Carmela, il tuo stufato era troppo salato. Non volevo dirlo davanti a tutti.»', '„Liebe Carmela, dein Eintopf war zu salzig. Ich wollte es nicht vor allen sagen.“', '«Querida Carmela, tu guiso estaba muy salado. No quería decirlo delante de todos.»'),
      L3('«Adesso sono passati vent’anni. Mi manca il tuo stufato. Mi manchi anche tu.»', '„Jetzt sind zwanzig Jahre vergangen. Dein Eintopf fehlt mir. Du fehlst mir auch.“', '«Ya han pasado veinte años. Echo de menos tu guiso. También te echo de menos a ti.»'),
      L3('La firma è una sola lettera: M. La busta è ancora chiusa.', 'Die Unterschrift ist nur ein Buchstabe: M. Der Umschlag ist noch zu.', 'La firma es una sola letra: M. El sobre sigue cerrado.')] },
    { lv: 18, c: '#5b4570', t: L3('Poesie di un pirata', 'Gedichte eines Piraten', 'Poemas de un pirata'), p: [
      L3('«Ho rubato cento motori, ma nessuno cantava come il mare.»', '„Ich stahl hundert Motoren, doch keiner sang wie das Meer.“', '«Robé cien motores, pero ninguno cantaba como el mar.»'),
      L3('«Ho rubato anche una penna. È l’unica cosa che uso ancora.»', '„Ich stahl auch einen Stift. Er ist das Einzige, was ich noch benutze.“', '«También robé una pluma. Es lo único que todavía uso.»'),
      L3('Sul retro: «Se trovi questo libro, porto l’elmo. Non ridere».', 'Hinten steht: „Wenn du dieses Buch findest: Ich trage den Helm. Lach nicht.“', 'Detrás dice: «Si encuentras este libro, llevo el casco. No te rías».')] },
    { lv: 23, c: '#7b4a24', t: L3('La mappa sotto la mappa', 'Die Karte unter der Karte', 'El mapa bajo el mapa'), p: [
      L3('Chi gratta la carta di Malta trova un’altra isola, più vecchia.', 'Wer an der Karte von Malta kratzt, findet eine andere, ältere Insel.', 'Quien rasca el mapa de Malta encuentra otra isla, más vieja.'),
      L3('Sotto quella c’è una terza. Ha le stesse strade, ma le ore sono diverse.', 'Darunter liegt eine dritte. Sie hat dieselben Straßen, aber andere Stunden.', 'Debajo hay una tercera. Tiene las mismas calles, pero otras horas.'),
      L3('Melita ha scritto a matita: «Non grattare più».', 'Melita schrieb mit Bleistift dazu: „Nicht weiter kratzen.“', 'Melita escribió a lápiz: «No rasques más».')] },
    { lv: 29, c: '#1f5f63', t: L3('Chi ha salvato i libri', 'Wer die Bücher rettete', 'Quién salvó los libros'), p: [
      L3('Quando il tetto si è rotto, Melita ha riempito quaranta casse di libri.', 'Als das Dach brach, füllte Melita vierzig Kisten mit Büchern.', 'Cuando se rompió el techo, Melita llenó cuarenta cajas de libros.'),
      L3('Le ha mandate a Gozo con l’ultimo traghetto. Sulla ricevuta c’è scritto: «Pesano come una vita».', 'Sie schickte sie mit der letzten Fähre nach Gozo. Auf der Quittung steht: „Schwer wie ein Leben“.', 'Las mandó a Gozo con el último ferry. En el recibo pone: «Pesan como una vida».'),
      L3('«Torneranno», dice ogni sera. «I libri tornano sempre. Qualche volta in ritardo.»', '„Sie kommen zurück“, sagt sie jeden Abend. „Bücher kommen immer zurück. Manchmal zu spät.“', '«Volverán», dice cada noche. «Los libros siempre vuelven. A veces con retraso.»')] },
    { lv: 36, c: '#a47a1c', t: L3('L’ultima pagina', 'Die letzte Seite', 'La última página'), p: [
      L3('Questa pagina era bianca. Melita la mostra solo a chi torna.', 'Diese Seite war leer. Melita zeigt sie nur denen, die wiederkommen.', 'Esta página estaba en blanco. Melita solo la enseña a quien vuelve.'),
      L3('«Un albero non cresce perché lo guardi. Cresce perché torni.»', '„Ein Baum wächst nicht, weil du ihn ansiehst. Er wächst, weil du wiederkommst.“', '«Un árbol no crece porque lo mires. Crece porque vuelves.»'),
      L3('Sotto c’è posto per un nome. La matita è già lì.', 'Darunter ist Platz für einen Namen. Der Bleistift liegt schon da.', 'Debajo hay sitio para un nombre. El lápiz ya está ahí.')] }
  ];

  function info() { try { return SK().info(); } catch (e) { return { level: 1, xp: 0, into: 0, need: 1, points: 0, spent: 0 }; } }
  function bond(id) { try { if (RB.storyLevels && RB.storyLevels.bond) return RB.storyLevels.bond(id) || 0; } catch (e) { } var s = RB.save && RB.save.story; return (s && s.bonds && s.bonds[id]) || 0; }
  function pickLine() {
    var i = info(), c = { level: i.level, points: i.points, spent: i.spent, night: lightName() === 'night', rain: wx() === 'rain', bond: bond, corona: nodeList().some(function (n) { return n.corona && status(n.id).rank > 0; }) }, fit = [], any = [];
    LINES.forEach(function (l) { if (l === ui.line) return; if (!l.if) any.push(l); else { try { if (l.if(c)) fit.push(l); } catch (e) { } } });
    var pool = fit.length && (!ui.line || Math.random() < 0.6) ? fit : (any.length ? any : fit);
    if (!ui.line && c.level <= 2 && !c.spent) pool = [LINES[0]];
    ui.line = pool[(Math.random() * pool.length) | 0]; ui.lineT = ui.t;
  }

  // ------------------------------------------------------------------ study: three questions that fit the branch
  var STUDY = { guida: ['direzioni', 'azione', 'viaggio'], officina: ['veicolo', 'numeri'], cuore: ['cibo', 'emozioni', 'saluti'] };
  function srsWords() {                                // words already met in this learning mode, the shakiest first
    var I = RB.italian, s = (RB.save && RB.save.srs) || {}, l = lang(), out = [], k;
    if (!I || !I.word) return out;
    for (k in s) if (Object.prototype.hasOwnProperty.call(s, k)) {
      var m = /^(de|es):/.exec(k), e = s[k]; if ((m ? m[1] : 'it') !== l || !e) continue;
      var w = I.word(k); if (w && w[l]) out.push({ w: w, box: e.box | 0, due: +e.due || 0 });
    }
    out.sort(function (a, b) { return a.box - b.box || a.due - b.due; });
    return out;
  }
  function playable(q) { return !!q && ((q.opts && q.opts.length > 1 && q.a >= 0) || (q.kind === 'order' && q.tiles && q.tiles.length)); }
  function metRules() {
    var I = RB.italian, seen = (RB.save && RB.save.lessonsSeen) || [], out = []; if (!I) return out;
    (I.grammarTopics || []).forEach(function (t) {
      var has = seen.indexOf(t) >= 0; if (!has) { try { has = I.grammarItems(t).some(function (g) { return !!I.srsEntry(g.id); }); } catch (e) { } }
      if (has) out.push(t);
    });
    return out;
  }
  function makeStudy(id) {
    var I = RB.italian, n = nodeOf(id), st = { id: id, step: 'lesson', i: 0, right: 0, qs: [], words: [], rule: null, ans: null, order: [] }, used = {}, q, i; if (!I || !n) return null;
    var tops = STUDY[n.branch], weak = srsWords().filter(function (e) { return e.box <= 2 && !(I.topics[e.w.topic] || {}).manual; });
    function addWord(w, kind) { if (!w || used[w.id] || st.qs.length >= 3) return; var x = null; try { x = I.wordQuestion(w.id, kind); } catch (e) { log(e); } for (var k = 0; k < 4 && !playable(x); k++) { try { x = I.wordQuestion(w.id, k % 2 ? 'recog' : 'prod'); } catch (e2) { x = null; } } if (playable(x)) { used[w.id] = 1; st.qs.push(x); st.words.push(w); } }
    var KIND = ['recog', 'prod', 'order'];
    if (!tops) {                                       // Lingua: one shaky word, then the rules
      var r = metRules(); if (!r.length) r = ['presente', 'articoli'];
      st.rule = r[(Math.random() * r.length) | 0];
      if (weak.length) addWord(weak[(Math.random() * Math.min(4, weak.length)) | 0].w, 'prod');
      for (i = 0; i < 5 && st.qs.length < 3; i++) (I.practice(st.rule, 3) || []).forEach(function (x) { if (playable(x) && !used[x.itemId] && st.qs.length < 3) { used[x.itemId] = 1; st.qs.push(x); } });
      if (st.qs.length > 1 && st.words.length) st.qs.push(st.qs.shift());
    } else {
      weak.filter(function (e) { return tops.indexOf(e.w.topic) >= 0; }).slice(0, 2).forEach(function (e) { addWord(e.w, KIND[st.qs.length]); });
      if (st.qs.length < 2) weak.slice(0, 1).forEach(function (e) { addWord(e.w, KIND[st.qs.length]); });
      var pool = I.words(tops[(Math.random() * tops.length) | 0]).filter(function (w) { return w.lvl !== 'B1' && w[lang()]; });
      for (i = 0; i < 40 && st.qs.length < 3 && pool.length; i++) addWord(pool[(Math.random() * pool.length) | 0], KIND[st.qs.length]);
    }
    for (i = 0; i < 12 && st.qs.length < 3; i++) { q = I.nextQuestion({}); if (playable(q) && !used[q.itemId]) { used[q.itemId] = 1; st.qs.push(q); } }
    return st.qs.length === 3 ? st : null;
  }

  // ------------------------------------------------------------------ DOM
  function svg(name) { return '<svg class="lib-i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + GL[name] + '"/></svg>'; }
  GL.x = 'M5 5l14 14M19 5L5 19'; GL.left = 'M15 4l-8 8 8 8'; GL.say = 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.500 6a8 8 0 0 1 0 12'; GL.tree = 'M12 21v-7M12 14c-5 1-8-1-8-4 0-2 1-3 3-3 0-3 2-4 5-4s5 1 5 4c2 0 3 1 3 3 0 3-3 5-8 4zM8 21h8'; GL.shelf = 'M3 4h18v16H3zM3 12h18M7 4v8M10 4v8M14 6l2 6M8 12v8M12 12v8M16 12v8'; GL.key = 'M8 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h9v4M17 12v3'; GL.cut = 'M6 6l12 12M18 6L6 18M5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM19 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'; GL.ok = 'M4 13l5 5L20 6';
  function btn(act, cls, inner, extra) { return '<button type="button" class="lib-b ' + (cls || '') + '" data-l="' + act + '"' + (extra || '') + '>' + inner + '</button>'; }
  function sayB(text, l) { return '<button type="button" class="lib-say" data-l="say" data-t="' + esc(text) + '" data-g="' + (l || lang()) + '" aria-label="' + esc(M(TXT.listen) + ': ' + text) + '">' + svg('say') + '</button>'; }
  function build() {
    if (!HAS_DOM || !document.body) return false;
    if (ui.el) return true;
    var el = document.createElement('div'); el.className = 'lib'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<canvas class="lib-cv"></canvas><div class="lib-nodes"></div><div class="lib-body"></div><div class="lib-head"></div><div class="lib-live" aria-live="polite"></div>';
    document.body.appendChild(el); ui.el = el; ui.cv = el.querySelector('.lib-cv'); ui.body = el.querySelector('.lib-body'); ui.head = el.querySelector('.lib-head'); ui.nodes = el.querySelector('.lib-nodes');
    el.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-l]') : null;
      if (b && !b.disabled) act(b.getAttribute('data-l'), b); else if (e.target === ui.cv || e.target === ui.nodes) tapScene(e.clientX, e.clientY);
    });
    el.addEventListener('input', function (e) { if (e.target && e.target.classList.contains('lib-q')) { ui.q = e.target.value; ui.more = 1; fillWords(); } });
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }); });
    return true;
  }
  function live(s) { var l = ui.el && ui.el.querySelector('.lib-live'); if (l) l.textContent = s; }
  function pt(n) { return n === 1 ? TXT.pt1 : L3(n + ' punti', n + ' Punkte', n + ' puntos'); }

  function render() {
    var i = info(), sub = ui.view !== 'room';
    ui.el.className = 'lib on v-' + ui.view + (ui.node ? ' has-card' : '') + (ui.branch ? ' zoomed' : '') + (helpShown() ? '' : ' no-help') + (lightName() === 'night' ? ' night' : '');
    var pc = clamp(i.max ? 100 : Math.round(100 * i.into / Math.max(1, i.need)), 0, 100);
    ui.head.innerHTML = btn(sub ? 'back' : 'close', 'lib-ic', svg(sub ? 'left' : 'x'), ' aria-label="' + esc(M(sub ? TXT.back : TXT.close)) + '"') +
      '<div class="lib-t"><b>' + esc(M(TXT.title)) + '</b></div>' +
      '<div class="lib-xp" role="img" aria-label="' + esc(M(TXT.level) + ' ' + i.level + ', ' + i.into + '/' + i.need + ' XP') + '"><span class="lib-lv"><small>' + esc(M(TXT.level)) + '</small><b>' + i.level + '</b></span><span class="lib-bar"><i style="width:' + pc + '%"></i><em>' + (i.max ? 'MAX' : i.into + ' / ' + i.need + ' XP') + '</em></span></div>' +
      '<div class="lib-pts' + (i.points ? ' on' : '') + '" title="' + esc(M(TXT.points)) + '">' + svg('star') + '<b>' + i.points + '</b><small>' + esc(i.points === 1 ? M(L3('punto', 'Punkt', 'punto')) : M(TXT.points)) + '</small></div>';
    var h = '';
    if (ui.view === 'room') {
      h = '<div class="lib-foot"><button type="button" class="lib-speech" data-l="line"><canvas class="lib-face" width="176" height="176"></canvas><span><em>' + esc(M(TXT.melita)) + '</em>' + pair(ui.line && ui.line.t) + '</span></button>' +
        '<div class="lib-acts">' + btn('tree', 'main', svg('tree') + '<span>' + pair(TXT.tree) + '</span>' + (i.points ? '<i class="lib-badge">' + i.points + '</i>' : '')) + btn('shelf', '', svg('shelf') + '<span>' + pair(TXT.shelves) + '</span>') + btn('secret', '', svg('key') + '<span>' + pair(TXT.secret) + '</span>') + '</div></div>';
    } else if (ui.view === 'tree') h = treeHTML(i);
    else if (ui.view === 'study') h = studyHTML();
    else if (ui.view === 'shelf') h = shelfHTML();
    else if (ui.view === 'secret') h = secretHTML(i);
    ui.body.innerHTML = h;
    if (ui.view === 'shelf' && ui.shelf === 'words') fillWords();
    placeNodes(); face();
  }
  function treeHTML(i) {
    var h = '';
    if (ui.node) h = cardHTML(ui.node);
    else {
      h = '<div class="lib-tfoot"><span class="lib-hint">' + pair(TXT.hint, 'span') + '</span>' + (i.spent ? btn('prune', 'small', svg('cut') + '<span>' + esc(M(TXT.prune)) + '</span>') : '') + '</div>';
      if (ui.ask) { var c = 0; try { c = SK().resetCost(); } catch (e) { } h += '<div class="lib-veil"><div class="lib-ask">' + pair(TXT.prune, 'h3') + '<p>' + esc(M(TXT.pruneQ)) + ' <b>' + c + ' ⚙</b>.</p>' + (helpShown() ? '<p class="lib-h">' + esc(H(TXT.pruneQ)) + ' ' + c + ' ⚙.</p>' : '') + '<div class="lib-row">' + btn('pruneNo', '', '<span>' + pair(TXT.no) + '</span>') + btn('pruneYes', 'main', '<span>' + pair(TXT.pruneYes) + '</span>') + '</div></div></div>'; }
    }
    return h;
  }
  function pips(r, m) { var s = ''; for (var i = 0; i < m; i++) s += '<i' + (i < r ? ' class="on"' : '') + '></i>'; return '<span class="lib-pips" role="img" aria-label="' + esc(M(TXT.rank)) + ' ' + r + '/' + m + '">' + s + '</span>'; }
  function cardHTML(id) {
    var n = nodeOf(id), s = status(id), b = null; branches().forEach(function (x) { if (x.id === n.branch) b = x; });
    var h = '<div class="lib-card s-' + s.state + (s.can ? ' can' : '') + '" style="--bc:' + (b ? b.color : '#f2a81d') + '"><button type="button" class="lib-cx" data-l="unpick" aria-label="' + esc(M(TXT.close)) + '">' + svg('x') + '</button>' +
      '<div class="lib-cbr">' + esc(M(b && b.name)) + '</div><div class="lib-cn">' + pair(n.name, 'h3') + pips(s.rank, s.max) + '</div>';
    if (s.now) h += '<div class="lib-ef"><small>' + esc(M(TXT.now)) + '</small><div>' + pair(s.now, 'span') + '</div></div>';
    if (s.next) h += '<div class="lib-ef next"><small>' + esc(M(TXT.next)) + '</small><div>' + pair(s.next, 'span') + '</div></div>';
    if (s.state === 'max') h += '<div class="lib-max">' + svg('ok') + '<span>' + pair(TXT.full) + '</span></div>';
    else if (s.can) h += btn('study', 'main wide', svg('book') + '<span>' + pair(TXT.study) + '</span><em>' + esc(M(pt(s.cost))) + '</em>');
    else h += '<div class="lib-why">' + svg(s.state === 'locked' ? 'lock' : 'star') + '<span>' + pair(s.reason, 'span') + '</span></div>';
    return h + '</div>';
  }
  // transparent buttons over the drawn lanterns: touch, keyboard and screen readers work by themselves
  function placeNodes() {
    if (!ui.nodes) return;
    if (ui.view !== 'tree' || ui.k < 1 || !cam) { ui.nodes.innerHTML = ''; return; }
    var T = layout(), old = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-n'), h = '', s = PS(TZ), P = portrait();
    nodeList().forEach(function (n) {
      if (ui.branch && n.branch !== ui.branch) return;
      var p = T.pos[n.id], st = status(n.id), x = PX(p[0], TZ), y = PY(p[1], TZ), d = Math.max(44, nodeR(n) * 2.2);
      if (!ui.branch) d = Math.min(d, s * 0.8);
      h += '<button type="button" class="lib-n" data-l="node" data-n="' + n.id + '" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + d.toFixed(0) + 'px;height:' + d.toFixed(0) + 'px" aria-label="' + esc(M(n.name) + ', ' + M(TXT.rank) + ' ' + st.rank + '/' + st.max) + '"></button>';
      if (ui.branch) h += '<span class="lib-nl' + (st.rank ? ' got' : (st.can ? ' can' : '')) + (ui.node === n.id ? ' sel' : '') + '" style="left:' + x.toFixed(1) + 'px;top:' + (y + nodeR(n) * 1.42).toFixed(1) + 'px;max-width:' + Math.round(s * (P || n.branch === 'guida' || n.branch === 'officina' ? 1.62 : 0.98)) + 'px">' + esc(M(n.name)) + '</span>';
    });
    if (!ui.branch) branches().forEach(function (b) {
      var q = T.sign[b.id], pts = 0, m = 0; try { pts = SK().branchPoints(b.id); } catch (e) { } nodeList().forEach(function (n) { if (n.branch === b.id) m += n.max * n.cost; });
      h += '<button type="button" class="lib-sign" data-l="branch" data-b="' + b.id + '" style="left:' + PX(q[0], TZ).toFixed(1) + 'px;top:' + PY(q[1], TZ).toFixed(1) + 'px;--bc:' + b.color + '"><b>' + esc(M(b.name)) + '</b>' + (helpShown() ? '<small>' + esc(H(b.name)) + '</small>' : '') + '<em>' + pts + '/' + m + '</em></button>';
    });
    ui.nodes.innerHTML = h;
    if (old) { var o = ui.nodes.querySelector('[data-n="' + old + '"]'); if (o) o.focus({ preventScroll: true }); }
  }
  function firstText(o) { return String(o || '').split(/\s*[;\/]\s*/)[0]; }
  function studyHTML() {
    var s = ui.study, n = nodeOf(s.id), h = '', T = lang(), He = hlang();
    if (s.step === 'lesson') {
      var left = '';
      if (s.rule) {
        var L = null; try { L = RB.italian.lesson(s.rule); } catch (e) { log(e); }
        L = L || { title: {}, intro: {}, examples: [] };
        var intro = String(L.intro[He] || L.intro.de || L.intro.it || ''), cut = intro;
        if (intro.length > 230) { cut = ''; intro.split(/(?<=[.!?])\s+/).some(function (x) { if (cut && (cut + x).length > 230) return true; cut += (cut ? ' ' : '') + x; return false; }); }
        left = '<small class="lib-k">' + esc(M(TXT.rule)) + '</small><h3>' + esc(L.title[T] || L.title.it || '') + '</h3><p class="lib-rule">' + esc(cut) + '</p><ul class="lib-ex">' + (L.examples || []).slice(0, 3).map(function (x) { return '<li>' + sayB(x[T] || x.it, T) + '<div><b>' + esc(x[T] || x.it) + '</b>' + (helpShown() ? '<span class="lib-h">' + esc(x[He] || '') + '</span>' : '') + '</div></li>'; }).join('') + '</ul>';
      } else {
        left = '<small class="lib-k">' + esc(M(TXT.words)) + '</small><ul class="lib-ex words">' + s.words.map(function (w) { return '<li>' + sayB(firstText(w[T]), T) + '<div><b>' + esc(w[T]) + '</b><span class="lib-h always">' + esc(w[He]) + '</span>' + (w.ex && w.ex[T] ? '<i>' + esc(w.ex[T]) + '</i>' : '') + '</div></li>'; }).join('') + '</ul>';
      }
      h = '<div class="lib-pg l">' + left + '</div><div class="lib-pg r"><small class="lib-k">' + esc(M(TXT.lesson)) + '</small><canvas class="lib-face big" width="240" height="240"></canvas>' + pair(n.name, 'h3') + btn('ready', 'main wide', '<span>' + pair(TXT.ready) + '</span>') + '</div>';
    } else if (s.step === 'quiz') {
      var q = s.qs[s.i], done = s.ans !== null, dots = '';
      for (var i = 0; i < 3; i++) dots += '<i class="' + (s.res[i] === true ? 'ok' : (s.res[i] === false ? 'ko' : (i === s.i ? 'cur' : ''))) + '"></i>';
      h = '<div class="lib-pg l"><div class="lib-dots" role="img" aria-label="' + (s.i + 1) + ' / 3">' + dots + '</div><p class="lib-ask1">' + esc(q.ask) + '</p>' + (q.prompt ? '<div class="lib-pr">' + esc(q.prompt) + (q.speak ? sayB(q.speak, q.speakLang) : '') + '</div>' : '') + (q.sub && (helpShown() || q.kind === 'order' || q.kind === 'article' || q.kind === 'grammar') ? '<p class="lib-h always">' + esc(q.sub) + '</p>' : '') +
        (done ? '<div class="lib-fb ' + (s.ans ? 'ok' : 'ko') + '">' + pair(s.ans ? TXT.right : TXT.wrong) + (s.ans ? '' : '<p>' + esc(M(TXT.sol)) + ' <b>' + esc(q.answer) + '</b></p>') + (q.explain && q.explain.main ? '<p class="lib-xm">' + esc(q.explain.main) + sayB(q.explain.main, q.speakLang) + '</p>' : '') + (q.explain && q.explain.help ? '<p class="lib-h always">' + esc(q.explain.help) + '</p>' : '') + '</div>' : '') + '</div><div class="lib-pg r">';
      if (q.opts && q.opts.length) h += '<div class="lib-opts">' + q.opts.map(function (o, k) { return '<button type="button" class="lib-o' + (done ? (k === q.a ? ' ok' : (k === s.pick ? ' ko' : ' off')) : '') + '" data-l="opt" data-k="' + k + '"' + (done ? ' disabled' : '') + '><kbd>' + (k + 1) + '</kbd>' + esc(o) + '</button>'; }).join('') + '</div>';
      else {
        h += '<div class="lib-line">' + (s.order.map(function (k) { return '<button type="button" class="lib-tile" data-l="untile" data-k="' + k + '"' + (done ? ' disabled' : '') + '>' + esc(q.tiles[k]) + '</button>'; }).join('') || '&nbsp;') + '</div>';
        if (!done) h += '<div class="lib-tiles">' + q.tiles.map(function (t, k) { return s.order.indexOf(k) >= 0 ? '' : '<button type="button" class="lib-tile" data-l="tile" data-k="' + k + '">' + esc(t) + '</button>'; }).join('') + '</div>';
      }
      h += (done ? btn('next', 'main wide', '<span>' + pair(TXT.go) + '</span>') : '') + '</div>';
    } else {
      var won = s.right >= 2;
      h = '<div class="lib-pg l end"><canvas class="lib-face big" width="240" height="240"></canvas><div class="lib-dots">' + s.res.map(function (r) { return '<i class="' + (r ? 'ok' : 'ko') + '"></i>'; }).join('') + '</div><p class="lib-say1">' + pair(won ? (ui.praise || TXT.won) : LOSE_LINE, 'span') + '</p></div><div class="lib-pg r end">' +
        (won ? '<div class="lib-win">' + pair(TXT.won, 'h2') + '<b class="lib-got">' + esc(M(n.name)) + '</b>' + (s.effect ? '<p>' + esc(M(s.effect)) + '</p>' + (helpShown() ? '<p class="lib-h">' + esc(H(s.effect)) + '</p>' : '') : '') + '</div>' + btn('grow', 'main wide', svg('tree') + '<span>' + pair(TXT.toTree) + '</span>')
          : '<div class="lib-win no">' + pair(TXT.lost, 'h3') + '<p>' + esc(M(TXT.lostS)) + '</p>' + (helpShown() ? '<p class="lib-h">' + esc(H(TXT.lostS)) + '</p>' : '') + '</div>' + btn('again', 'main wide', svg('again') + '<span>' + pair(TXT.again) + '</span>') + btn('toTree', 'wide', '<span>' + pair(TXT.toTree) + '</span>')) + '</div>';
    }
    return '<div class="lib-bookw"><div class="lib-book step-' + s.step + (s.fresh ? ' open' : '') + '"><div class="lib-spine"></div>' + h + '</div></div>';
  }
  function shelfHTML() {
    var h = '<div class="lib-panel"><div class="lib-tabs" role="tablist">' + ['words', 'rules'].map(function (k) { return '<button type="button" role="tab" aria-selected="' + (ui.shelf === k) + '" class="' + (ui.shelf === k ? 'on' : '') + '" data-l="tab" data-k="' + k + '">' + pair(TXT[k]) + '</button>'; }).join('') + '</div>';
    if (ui.shelf === 'words') h += '<input class="lib-q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(M(TXT.search)) + '" aria-label="' + esc(M(TXT.search)) + '" value="' + esc(ui.q) + '"><div class="lib-list" tabindex="-1"></div>';
    else if (ui.topic) {
      var L = null, T = lang(), He = hlang(); try { L = RB.italian.lesson(ui.topic); } catch (e) { log(e); } L = L || { title: {}, intro: {}, table: [], examples: [], tip: {} };
      h += '<div class="lib-list les">' + btn('topics', 'small', svg('left') + '<span>' + esc(M(TXT.rules)) + '</span>') + '<h3>' + esc(L.title[T] || L.title.it || '') + '</h3><p>' + esc(L.intro[He] || L.intro.de || L.intro.it || '') + '</p>' +
        (L.table && L.table.length ? '<div class="lib-tw"><table>' + L.table.map(function (r, i) { return '<tr>' + r.map(function (c) { return (i ? '<td>' : '<th>') + esc(c) + (i ? '</td>' : '</th>'); }).join('') + '</tr>'; }).join('') + '</table></div>' : '') +
        '<ul class="lib-ex">' + (L.examples || []).map(function (x) { return '<li>' + sayB(x[T] || x.it, T) + '<div><b>' + esc(x[T] || x.it) + '</b><span class="lib-h always">' + esc(x[He] || '') + '</span></div></li>'; }).join('') + '</ul>' + (L.tip && (L.tip[He] || L.tip.de || L.tip.it) ? '<p class="lib-tip">' + esc(L.tip[He] || L.tip.de || L.tip.it) + '</p>' : '') + '</div>';
    } else {
      var r = metRules();
      h += '<div class="lib-list">' + (r.length ? r.map(function (t) { return '<button type="button" class="lib-rl" data-l="topic" data-k="' + t + '">' + svg('book') + '<span>' + pair(RB.italian.topics[t]) + '</span></button>'; }).join('') : '<div class="lib-none">' + pair(TXT.noRules, 'p') + '</div>') + '</div>';
    }
    return h + '</div>';
  }
  function fold(s) { s = String(s || '').toLowerCase(); try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { } return s; }
  function fillWords() {
    var box = ui.body.querySelector('.lib-list'); if (!box) return; var T = lang(), He = hlang(), all = srsWords(), q = fold(ui.q).trim();
    all.sort(function (a, b) { return fold(a.w[T].replace(/^(il|lo|la|gli|le|i|l'|un|una|uno|der|die|das|el|los|las)\s*/i, '')).localeCompare(fold(b.w[T].replace(/^(il|lo|la|gli|le|i|l'|un|una|uno|der|die|das|el|los|las)\s*/i, ''))); });
    var hit = q ? all.filter(function (e) { return fold(e.w[T]).indexOf(q) >= 0 || fold(e.w[He]).indexOf(q) >= 0; }) : all, n = 40 * ui.more;
    box.innerHTML = !all.length ? '<div class="lib-none">' + pair(TXT.noWords, 'p') + '</div>' : (!hit.length ? '<div class="lib-none">' + pair(TXT.noHit, 'p') + '</div>' :
      '<small class="lib-k">' + hit.length + ' ' + esc(M(TXT.words)) + '</small>' + hit.slice(0, n).map(function (e) { return '<div class="lib-w">' + sayB(firstText(e.w[T]), T) + '<div><b>' + esc(e.w[T]) + '</b><span class="lib-h always">' + esc(e.w[He] || '') + '</span></div>' + pips(clamp(e.box, 0, 5), 5) + '</div>'; }).join('') + (hit.length > n ? btn('more', 'wide', esc(M(TXT.more)) + ' (' + (hit.length - n) + ')') : ''));
  }
  function secretHTML(i) {
    if (ui.book != null) {
      var b = BOOKS[ui.book];
      return '<div class="lib-bookw"><div class="lib-book lore open" style="--cv:' + b.c + '"><div class="lib-spine"></div><div class="lib-pg l"><small class="lib-k">' + esc(M(TXT.secret)) + '</small>' + pair(b.t, 'h2') + '<div class="lib-orn">❧</div></div><div class="lib-pg r">' + b.p.map(function (x) { return '<div class="lib-pp">' + sayB(M(x)) + '<div><p>' + esc(M(x)) + '</p>' + (helpShown() ? '<p class="lib-h">' + esc(H(x)) + '</p>' : '') + '</div></div>'; }).join('') + '</div></div></div>';
    }
    return '<div class="lib-panel sec"><div class="lib-ph">' + pair(TXT.secret, 'h3') + '</div><div class="lib-list lib-sb">' + BOOKS.map(function (b, k) {
      var open = i.level >= b.lv;
      return '<button type="button" class="lib-bk' + (open ? '' : ' shut') + '" data-l="book" data-k="' + k + '" style="--cv:' + b.c + '"' + (open ? '' : ' disabled') + '><span class="lib-cov">' + svg(open ? 'book' : 'lock') + '</span><span>' + (open ? pair(b.t) : '<b>???</b><span class="lib-h">' + esc(M(TXT.opens)) + ' ' + b.lv + '</span>') + '</span></button>';
    }).join('') + '</div></div>';
  }
  function face() {                                    // her portrait in the panels
    if (!ui.el) return; var f = ui.el.querySelector('.lib-face'); if (!f) return; var c = f.getContext('2d'); if (!c) return; var w = f.width, mood = 'happy';
    c.clearRect(0, 0, w, w);
    if (ui.view === 'room') mood = ui.line ? (ui.t - ui.lineT < 1.8 ? 'talk' : ui.line.m) : 'happy'; else if (ui.study && ui.study.step === 'end') mood = ui.study.right >= 2 ? 'happy' : 'sly';
    if (mood === 'talk' && ui.t - ui.lineT >= 1.8) mood = 'happy';
    melita(c, w / 2, w, w * 0.98, mood, ui.t);
  }

  // ------------------------------------------------------------------ actions
  function setView(v, dur) { ui.view = v; go(dur); render(); }
  function act(a, el) {
    var k = el ? el.getAttribute('data-k') : null, s = ui.study;
    if (a === 'say') { say(el.getAttribute('data-t'), el.getAttribute('data-g')); return; }
    if (a === 'close') { close(); return; }
    if (a === 'line') { pickLine(); sfx('click'); say(M(ui.line.t)); live(M(ui.line.t)); render(); refocus('[data-l="line"]'); return; }
    if (a === 'back') { back(); return; }
    if (a === 'tree') { sfx('cardflip'); ui.branch = ui.node = null; setView('tree', 1.5); return; }
    if (a === 'shelf') { sfx('cardflip'); ui.topic = null; setView('shelf', 1.2); return; }
    if (a === 'secret') { sfx('cardflip'); ui.book = null; setView('secret', 1.2); return; }
    if (a === 'branch') { sfx('click'); ui.branch = el.getAttribute('data-b'); ui.node = null; go(0.7); render(); return; }
    if (a === 'node') { sfx('click'); ui.node = el.getAttribute('data-n'); var n = nodeOf(ui.node), was = ui.branch; ui.branch = n.branch; go(was === n.branch ? 0.35 : 0.7); render(); live(M(n.name)); if (ui.kb) refocus('.lib-card .main, .lib-cx'); return; }
    if (a === 'unpick') { var id = ui.node; ui.node = null; go(0.35); render(); refocus('[data-n="' + id + '"]'); return; }
    if (a === 'prune') { ui.ask = true; render(); refocus('[data-l="pruneNo"]'); return; }
    if (a === 'pruneNo') { ui.ask = false; render(); return; }
    if (a === 'pruneYes') { var r = null; try { r = SK().reset(); } catch (e) { log(e); } ui.ask = false; sfx(r && r.ok ? 'reelstop' : 'wrong'); ui.dirty = true; render(); if (r && !r.ok && r.reason) { note(r.reason); } return; }
    if (a === 'study' || a === 'again') {
      var nid = a === 'again' ? s.id : ui.node, st = status(nid); if (!st.can) { sfx('wrong'); return; }
      var m = makeStudy(nid); if (!m) { sfx('wrong'); return; }
      ui.study = m; m.res = []; m.fresh = true; sfx('cardflip'); setView('study', a === 'again' ? 0.01 : 1.3); m.fresh = false; return;
    }
    if (a === 'ready') { s.step = 'quiz'; sfx('cardflip'); render(); autoSay(); refocus('.lib-o, .lib-tile'); return; }
    if (a === 'opt') { answer(+k === s.qs[s.i].a, +k); return; }
    if (a === 'tile') { s.order.push(+k); sfx('click'); if (s.order.length === s.qs[s.i].tiles.length) { var q = s.qs[s.i]; answer(s.order.map(function (j) { return q.tiles[j]; }).join(' ') === q.solution.join(' '), -1); } else { render(); refocus('.lib-tiles .lib-tile'); } return; }
    if (a === 'untile') { s.order = s.order.filter(function (j) { return j !== +k; }); render(); return; }
    if (a === 'next') { nextStep(); return; }
    if (a === 'grow') { var gid = s.id; ui.study = null; ui.node = null; ui.branch = nodeOf(gid).branch; ui.grow = { id: gid, t: -1, seed: nodeList().map(function (x) { return x.id; }).indexOf(gid) }; setView('tree', 1.3); return; }
    if (a === 'toTree') { ui.study = null; setView('tree', 1.1); return; }
    if (a === 'tab') { ui.shelf = k; ui.topic = null; sfx('click'); render(); refocus('.lib-tabs .on'); return; }
    if (a === 'topic') { ui.topic = k; sfx('cardflip'); render(); refocus('[data-l="topics"]'); return; }
    if (a === 'topics') { ui.topic = null; render(); return; }
    if (a === 'more') { ui.more++; fillWords(); return; }
    if (a === 'book') { ui.book = +k; sfx('cardflip'); render(); return; }
  }
  function note(o) { live(M(o)); try { if (RB.ui && RB.ui.toast) RB.ui.toast(o.it, o.de, { kind: 'info', es: o.es }); } catch (e) { } }
  function autoSay() { var s = ui.study, q = s && s.qs[s.i]; if (q && (q.kind === 'listen' || q.kind === 'spell') && q.speak) say(q.speak, q.speakLang); }
  function answer(ok, pick) {
    var s = ui.study, q = s.qs[s.i]; if (s.ans !== null) return;
    s.ans = !!ok; s.pick = pick; s.res[s.i] = !!ok; if (ok) s.right++;
    try { RB.italian.answer(q, !!ok); } catch (e) { log(e); }
    sfx(ok ? 'correct' : 'wrong'); live(M(ok ? TXT.right : TXT.wrong) + ' ' + q.answer); render(); if (!ok && q.say) say(q.say, q.speakLang); refocus('[data-l="next"]');
  }
  function nextStep() {
    var s = ui.study; sfx('cardflip'); s.i++; s.ans = null; s.pick = -1; s.order = [];
    if (s.i < 3) { render(); autoSay(); refocus('.lib-o, .lib-tile'); return; }
    s.step = 'end'; ui.praise = PRAISE[(Math.random() * PRAISE.length) | 0];
    if (s.right >= 2) {
      try { SK().award('study'); } catch (e) { log(e); }
      var r = null; try { r = SK().learn(s.id); } catch (e2) { log(e2); }
      if (r && r.ok) { try { s.effect = SK().effectText(s.id, r.rank); } catch (e3) { } sfx('win', 'finish'); } else { log(new Error('learn refused: ' + (r && r.code))); }
      try { if (RB.store && RB.store.save) RB.store.save(); } catch (e4) { }
    } else sfx('lose', 'clank');
    render(); refocus('.lib-b.main');
  }
  function back() {
    sfx('click');
    if (ui.view === 'tree') { if (ui.ask) { ui.ask = false; render(); return; } if (ui.node) { act('unpick'); return; } if (ui.branch) { ui.branch = null; go(0.7); render(); return; } setView('room', 1.3); return; }
    if (ui.view === 'study') { if (ui.study.step === 'end' && ui.study.right >= 2) { act('grow'); return; } ui.study = null; setView('tree', 1.1); return; }
    if (ui.view === 'shelf' && ui.topic) { ui.topic = null; render(); return; }
    if (ui.view === 'secret' && ui.book != null) { ui.book = null; render(); return; }
    setView('room', 1.2);
  }
  function refocus(sel) { if (!ui.kb) return; var e = null; sel.split(', ').some(function (q) { return (e = ui.el.querySelector(q)); }); if (e) { try { e.focus({ preventScroll: true }); } catch (x) { } } }
  function tapScene(px, py) {
    if (ui.k < 1 || !cam) return; var r = ui.cv.getBoundingClientRect(); px -= r.left; py -= r.top;
    if (ui.view === 'tree') { if (ui.node) act('unpick'); return; }
    if (ui.view !== 'room') return;
    var s = PS(9.8), cx = PX(5.95, 9.8), cy = PY(1.35, 9.8);
    if (Math.abs(px - cx) < s * 0.5 && Math.abs(py - cy) < s * 0.45) { ui.catT = ui.t; sfx('pickup'); return; }
    s = PS(8.6); if (Math.abs(px - PX(2.5, 8.6)) < s * 0.45 && py > PY(1.9, 8.6) && py < PY(0.4, 8.6)) { act('line'); return; }
    if (px > PX(-AT.x, AT.z0) && px < PX(AT.x, AT.z0) && py > PY(CEIL, AT.z0) && py < PY(0, AT.z0)) { act('tree'); return; }
    if (px < PX(GX, 9) && py < PY(GAL - 0.3, 9)) act('shelf');
  }
  function open(done) {
    if (!build() || !SK()) return false;
    ui.done = typeof done === 'function' ? done : null; ui.focus = document.activeElement || null;
    ui.open = true; ui.view = 'room'; ui.branch = ui.node = ui.study = ui.grow = null; ui.ask = false; ui.q = ''; ui.more = 1; ui.topic = null; ui.book = null; ui.line = null; ui.last = 0; ui.t = 0; ui.catT = -9; ui.kb = false; ui.dirty = true; ui.dry = null; ui.jobs = null;
    pickLine(); size(true); ui.cam = null; go(0.01); sfx('cardflip'); render(); loop();
    try { if (RB.bus && RB.bus.emit) RB.bus.emit('library', { open: true }); } catch (e) { }
    return true;
  }
  function close() {
    if (!ui.open) return; ui.open = false; ui.el.className = 'lib'; ui.body.innerHTML = ''; ui.nodes.innerHTML = '';
    if (ui.raf && root.cancelAnimationFrame) root.cancelAnimationFrame(ui.raf); ui.raf = 0; LAY = {};
    try { if (RB.italian && RB.italian.stopSpeak) RB.italian.stopSpeak(); } catch (e) { }
    try { if (RB.bus && RB.bus.emit) RB.bus.emit('library', { open: false }); } catch (e2) { }
    try { if (ui.focus && ui.focus.focus) ui.focus.focus(); } catch (e3) { }
    var d = ui.done; ui.done = null; if (d) { try { d(); } catch (e4) { log(e4); } }
  }
  if (root.addEventListener) root.addEventListener('keydown', function (e) {
    if (!ui.open) return; var code = e.code || '', t = e.target, typing = t && t.tagName === 'INPUT';
    e._rbUI = true; if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else if (e.stopPropagation) e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return; ui.kb = true; ui.el.classList.add('kb');
    if (code === 'Escape' || (code === 'Backspace' && !typing)) { e.preventDefault(); if (typing && ui.q) { ui.q = ''; t.value = ''; fillWords(); } else if (ui.view === 'room') close(); else back(); return; }
    var d = /^(Digit|Numpad)([1-9])$/.exec(code);
    if (d && !typing && ui.view === 'study' && ui.study.step === 'quiz') { var o = ui.body.querySelectorAll(ui.study.qs[ui.study.i].opts.length ? '.lib-o' : '.lib-tiles .lib-tile')[+d[2] - 1]; if (o && !o.disabled) o.click(); return; }
    if (code === 'Tab' || (/^Arrow/.test(code) && !(typing && /Left|Right/.test(code)))) {
      var L = Array.prototype.filter.call(ui.el.querySelectorAll('button, input'), function (b) { return !b.disabled && b.offsetParent !== null; }), i = L.indexOf(document.activeElement); if (!L.length) return; e.preventDefault();
      if (code !== 'Tab' && i >= 0) { var g = nearestTo(L, L[i], code); if (g) { g.focus(); if (g.scrollIntoView && !g.classList.contains('lib-n')) g.scrollIntoView({ block: 'nearest' }); return; } if (ui.view === 'tree') return; }
      if (i < 0) { var m = ui.el.querySelector('.lib-body .lib-b.main') || ui.el.querySelector('.lib-n') || ui.el.querySelector('.lib-body button'); (m || L[0]).focus(); return; }
      L[(i + ((code === 'Tab' ? e.shiftKey : /Left|Up/.test(code)) ? -1 : 1) + L.length) % L.length].focus();
    }
  }, true);
  if (root.addEventListener) root.addEventListener('pointerdown', function () { if (ui.open && ui.kb) { ui.kb = false; ui.el.classList.remove('kb'); } }, true);
  function nearestTo(L, a, code) {
    var r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, best = null, bd = 1e9;
    L.forEach(function (b) { if (b === a) return; var q = b.getBoundingClientRect(), dx = q.left + q.width / 2 - x, dy = q.top + q.height / 2 - y, f = code === 'ArrowLeft' ? -dx : (code === 'ArrowRight' ? dx : (code === 'ArrowUp' ? -dy : dy)), s = Math.abs(code === 'ArrowLeft' || code === 'ArrowRight' ? dy : dx); if (f < 6) return; var d = f + s * 2.2; if (d < bd) { bd = d; best = b; } });
    return best;
  }

  // ------------------------------------------------------------------ camera and frames
  function camFor() {
    var W = ui.W, Hh = ui.H, P = portrait(), T, b, s, top = 56, w = W, h, z;
    if (ui.view === 'tree') {
      T = layout(); h = Hh - top - 34; var cx = W / 2, cy, bx, side = !P && ui.node ? Math.min(320, W * 0.4) : 0, sheet = P && ui.node ? Math.min(Hh * 0.42, 300) : 0;
      if (ui.branch) { b = T.box[ui.branch]; h = Hh - top - 16 - sheet; s = Math.min((W - side) / b[2], h / b[3]); if (P && ui.node) s = Math.max(s, 78); cx = (W - side) / 2; cy = top + h / 2; bx = b; }
      else { bx = P ? [0, 4.3, 4.6, 7.5] : [0, 3.95, 9.6, 5.9]; s = Math.min(W / bx[2], h / bx[3]); cy = top + h / 2; }
      z = TZ - 7.4; var f = s * (TZ - z);
      return { x: bx[0] * 0.75, y: 3.6, z: z, f: f, cx: cx - bx[0] * 0.25 * s, hy: cy + (bx[1] - 3.6) * s };
    }
    if (ui.view === 'study') return P ? { x: 1.7, y: 2.1, z: 3.6, f: W * 1.5, cx: W / 2, hy: Hh * 0.2 } : { x: 2.4, y: 2.2, z: 2.6, f: Hh * 1.3, cx: W / 2, hy: Hh * 0.3 };
    if (ui.view === 'shelf' || ui.view === 'secret') return P ? { x: -4.2, y: 5.5, z: 1.5, f: W * 1.25, cx: W * 0.82, hy: Hh * 0.3 } : { x: -4.4, y: 5.5, z: 1.8, f: Hh * 1.35, cx: W * 0.36, hy: Hh * 0.52 };
    return P ? { x: 0.2, y: 4.9, z: -3.4, f: W * 1.42, cx: W * 0.5, hy: Hh * 0.33 } : { x: -0.1, y: 5.0, z: -2.9, f: Hh * 1.4, cx: W * 0.5, hy: Hh * 0.385 };
  }
  function go(dur) {
    var to = camFor(); if (!ui.cam || calm() || forced.still || dur < 0.05) { ui.cam = to; ui.from = ui.to = to; ui.k = 1; ui.dirty = true; if (ui.grow && ui.grow.t < 0) ui.grow.t = 0; return; }
    ui.from = {}; for (var k in ui.cam) ui.from[k] = ui.cam[k]; ui.to = to; ui.k = 0; ui.dur = dur || 1;
    if (ui.nodes) ui.nodes.innerHTML = '';
  }
  function size(force) {
    var W = ui.el.clientWidth || root.innerWidth || 800, Hh = ui.el.clientHeight || root.innerHeight || 400, d = Math.min(2, root.devicePixelRatio || 1);
    if (!force && W === ui.W && Hh === ui.H && d === ui.dpr) return;
    ui.W = W; ui.H = Hh; ui.dpr = d; ui.cv.width = Math.round(W * d); ui.cv.height = Math.round(Hh * d); ui.cv.style.width = W + 'px'; ui.cv.style.height = Hh + 'px'; LAY = {};
    if (ui.cam) { ui.cam = null; go(0.01); placeNodes(); }
  }
  var LAY = {};
  function layer(name, q, fn, clear) {                 // draw into an offscreen layer (q = pixels per css px)
    var L = LAY[name], w = Math.round(ui.W * q), h = Math.round(ui.H * q);
    if (!L || L.width !== w || L.height !== h) L = LAY[name] = mk(w, h);
    var keep = ctx; ctx = L.getContext('2d'); if (!ctx) { ctx = keep; return L; }
    ctx.setTransform(q, 0, 0, q, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; if (clear) ctx.clearRect(0, 0, ui.W, ui.H);
    fn(); ctx = keep; return L;
  }
  function enclose() {                                 // the glass court is the one bright source, the room around it sinks into umber and plum
    var x = PX(0, AT.z0), y = PY(3.2, AT.z0), P = portrait(), R = Math.max(ui.W, ui.H) * (P ? 0.74 : 0.66), g = ctx.createRadialGradient(x, y, R * 0.2, x, y, R), n = LT.star; if (!vis(AT.z0)) return;
    [[0, 0], [0.22, 0.12], [0.5, 0.4], [0.78, 0.62], [1, 0.76]].forEach(function (k) { g.addColorStop(k[0], (n ? 'rgba(8,24,34,' : 'rgba(46,22,34,') + k[1] * (n ? 0.5 : 0.86) + ')'); });
    ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = g; ctx.fillRect(0, 0, ui.W, ui.H); ctx.globalCompositeOperation = 'source-over';
    // light that finds its way in stays on top of the dark: floor planes and the edges facing the court
    if (sun() > 0.1 && cam.z < 6) { ctx.globalCompositeOperation = 'source-atop'; [[-1.4, 1.5], [-4.6, -3.6], [3.7, 4.5]].forEach(function (b, i) { poly([[b[0], 0.004, 16.8], [b[1], 0.004, 16.8], [b[1] + (i === 2 ? 1.1 : (i ? -0.8 : 0.5)), 0.004, 9.2], [b[0] + (i === 2 ? 0.5 : (i ? -1.8 : -0.6)), 0.004, 9.2]], '#ffc766', 0.2 * sun()); }); ctx.globalCompositeOperation = 'source-over'; }
  }
  function grade(front) {                              // time of day over the finished layer
    if (front && LT.star) {                            // night: a real multiply that keeps the glass openings clear
      var L = ctx.canvas, m = LAY.mask; if (!m || m.width !== L.width || m.height !== L.height) m = LAY.mask = mk(L.width, L.height); var c = m.getContext('2d');
      if (c) { c.globalCompositeOperation = 'copy'; c.drawImage(L, 0, 0); ctx.globalCompositeOperation = 'multiply'; var g = ctx.createLinearGradient(0, 0, 0, ui.H); g.addColorStop(0, '#668e98'); g.addColorStop(0.5, '#a0958c'); g.addColorStop(1, '#5e7880'); ctx.fillStyle = g; ctx.fillRect(0, 0, ui.W, ui.H); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(m, 0, 0); ctx.setTransform(L.width / ui.W, 0, 0, L.height / ui.H, 0, 0); ctx.globalCompositeOperation = 'source-over'; return; }
    }
    if (LT.mul !== '#ffffff') { ctx.globalCompositeOperation = front ? 'source-atop' : 'multiply'; ctx.globalAlpha = front ? (LT.star ? 0.34 : 0.13) : 1; ctx.fillStyle = front ? (LT.star ? '#123c48' : '#ff9d4a') : LT.mul; ctx.fillRect(0, 0, ui.W, ui.H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  }
  function lampLight() {
    if (LT.lamp <= 0) return; ctx.globalCompositeOperation = 'lighter';
    [[1.2, 7.42], [3.15, 7.42], [5.1, 7.42], [-2.45, 12.5], [2.45, 12.5], [-2.45, 14], [2.45, 14], [-2.45, 15.4], [2.45, 15.4], [-2.9, 3.5], [-0.9, 3.5]].forEach(function (l) { if (vis(l[1] + 0.3)) { var s = PS(l[1]); glow(PX(l[0], l[1]), PY(0.9, l[1]), Math.min(s * 1.9, 400), '255,184,92', (l[1] > 10 ? 0.22 : 0.3) * LT.lamp); } });
    if (LT.star) [[-2.7, 9.4, 5.9], [2.9, 8.8, 6.15], [-0.9, 7.2, 6.3], [1.4, 11.6, 6], [-3.6, 12.6, 6.1], [3.9, 13.2, 5.9]].forEach(function (l) { if (vis(l[1] + 0.3)) { var s = PS(l[1]); glow(PX(l[0], l[1]), PY(l[2] - 0.1, l[1]), Math.min(s * 1.5, 320), '255,172,84', 0.13); } });
    ctx.globalCompositeOperation = 'source-over';
  }
  function draw(dt) {
    LT = LIGHT[lightName()]; var moving = ui.k < 1, q = moving ? 1 : ui.dpr, inTree;
    if (moving) { ui.k = Math.min(1, ui.k + dt / ui.dur); var e = ease(ui.k), c = {}; for (var k in ui.to) c[k] = lerp(ui.from[k], ui.to[k], e); ui.cam = c; if (ui.k >= 1) { ui.cam = ui.to; ui.dirty = true; if (ui.grow && ui.grow.t < 0) ui.grow.t = 0; } }
    cam = ui.cam; inTree = cam.z > 11;
    if (moving || ui.dirty) {
      FOLK = []; ui.jobs = null;
      // the same view again (a new leaf, a new hour): paint it aside and swap it in when it is dry
      var same = !moving && ui.dry === cam && LAY.back, nb = same ? 'back2' : 'back', nf = same ? 'front2' : 'front';
      layer(nb, q, function () { drawBack(); drawTree(true); if (inTree || cam.z > 5 || LT.star) grade(false); });
      if (!inTree) layer(nf, q, function () { drawRoom(); enclose(); grade(true); lampLight(); }, true);
      ui.dirty = moving;
      if (!moving) {
        ui.jobs = [later(LAY[nb], q, { seed: 3, cold: LT.star }), inTree ? null : later(LAY[nf], q, { seed: 11, cold: LT.star })].filter(Boolean); ui.swap = same;
        if (calm() && !same) { ui.jobs.forEach(function (J) { J(0); }); ui.jobs = null; ui.dry = cam; }
      } else ui.dry = null;
      if (ui.k >= 1 && moving) placeNodes();
    }
    if (ui.jobs) {
      if (ui.jobs.length && ui.jobs[0](9)) ui.jobs.shift();
      if (!ui.jobs.length) { ui.jobs = null; ui.dry = cam; if (ui.swap) { ['back', 'front'].forEach(function (n) { if (LAY[n + '2']) { LAY[n] = LAY[n + '2']; delete LAY[n + '2']; } }); ui.swap = false; } }
    }
    var o = ui.cv.getContext('2d'); if (!o) return; ctx = o; o.setTransform(1, 0, 0, 1, 0, 0);
    o.drawImage(LAY.back, 0, 0, ui.cv.width, ui.cv.height); o.setTransform(ui.dpr, 0, 0, ui.dpr, 0, 0);
    if (inTree || cam.z > -9) { drawNodes(ui.t); if (ui.grow) growStep(dt); }
    if (!inTree) { o.setTransform(1, 0, 0, 1, 0, 0); o.drawImage(LAY.front, 0, 0, ui.cv.width, ui.cv.height); o.setTransform(ui.dpr, 0, 0, ui.dpr, 0, 0); alive(); }
    air(inTree);
    if (!(RB.paint && RB.paint.grade && RB.paint.grade(ctx, ui.cv.width, ui.cv.height, { world: 'library', night: !!LT.star, strength: 0.5 }))) ctx.drawImage(gradeTex(), 0, 0, ui.W, ui.H);
  }
  function growStep(dt) {                              // the learned leaf grows: light climbs the trunk, blossoms open
    var g = ui.grow; if (g.t < 0) return; g.t += dt; var T = layout(), p = T.pos[g.id], n = nodeOf(g.id), st = status(g.id), L = null, i; T.limbs.forEach(function (l) { if (l.b === n.branch) L = l; });
    if (calm()) g.t = 9;
    var a = clamp(g.t / 0.9, 0, 1), b = clamp((g.t - 0.8) / 0.9, 0, 1), s = PS(TZ);
    if (a < 1) { ctx.globalCompositeOperation = 'lighter'; for (i = 0; i < 14; i++) { var u = clamp(a * 1.15 - i * 0.022, 0, 1), k = u < 0.45 ? spline(T.trunk, u / 0.45 * 0.6) : spline(L.p, (u - 0.45) / 0.55 * clamp((n.tier + 0.2) / 4, 0, 1)), v = Math.max(0, (u - 0.85) / 0.15), x = lerp(k[0], p[0], v), y = lerp(k[1], p[1], v); glow(PX(x, TZ), PY(y, TZ), s * 0.34 * (1 - i / 16), '190,255,110', 0.8); } ctx.globalCompositeOperation = 'source-over'; }
    if (!g.rang && a >= 1) { g.rang = true; sfx('dodgePerfect', 'pickup'); }
    if (b > 0) {
      var o = 1 + 2.7 * Math.pow(b - 1, 3) + 1.7 * Math.pow(b - 1, 2); blossom(p, n, st.rank, g.seed, Math.max(0.02, o));
      ctx.save(); var X = PX(p[0], TZ), Y = PY(p[1], TZ); ctx.translate(X, Y); ctx.scale(o, o); ctx.translate(-X, -Y); drawNode(n, ui.t); ctx.restore();
      for (i = 0; i < 18; i++) { var w = i * TAU / 18, r = s * (0.4 + b * (0.9 + 0.5 * hash(i, 3))); ctx.globalAlpha = 1 - b; ctx.fillStyle = i % 2 ? '#ffe27a' : '#b9f07a'; ctx.beginPath(); ctx.ellipse(X + Math.cos(w) * r, Y + Math.sin(w) * r + b * b * s * 0.5, s * 0.06, s * 0.03, w + b * 4, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
    } else if (st.rank > 1) drawNode(n, ui.t);
    if (g.t >= 1.75) { ui.grow = null; ui.dirty = true; placeNodes(); }
  }
  function alive() {                                   // small movements in the reading room
    var t = forced.still ? 1 : ui.t, still = calm() || forced.still, i;
    cat(5.95, 9.8, 1.15, t);
    if (vis(8.6)) { var s = PS(8.6), m = ui.view === 'room' && ui.line ? (ui.t - ui.lineT < 1.8 ? 'talk' : ui.line.m) : 'happy'; if (s < 260) melita(ctx, PX(2.5, 8.6), PY(0.7, 8.6), s * 1.2, m, t); }
    if (!still) FOLK.forEach(function (f, j) {          // somebody turns a page now and then
      var c = (t * 0.22 + hash(j, 4)) % 1; if (c > 0.1 || f.s < 9) return; var u = c / 0.1, w = f.s * 0.17 * Math.cos(u * Math.PI);
      ctx.fillStyle = 'rgba(255,252,240,.95)'; ctx.beginPath(); ctx.moveTo(f.x, f.y + f.s * 0.12); ctx.lineTo(f.x + w, f.y + f.s * 0.10 - Math.sin(u * Math.PI) * f.s * 0.1); ctx.lineTo(f.x + w, f.y + f.s * 0.02 - Math.sin(u * Math.PI) * f.s * 0.12); ctx.lineTo(f.x, f.y + f.s * 0.03); ctx.fill();
    });
    if (wx() === 'rain' && !still && vis(11.6)) {      // the bucket under the patched roof: a drop every two seconds
      var c2 = (t * 0.55) % 1, X = PX(-1.15, 11.6), y0 = PY(CEIL, 11.6), y1 = PY(0.3, 11.6), q = PS(11.6);
      ctx.fillStyle = 'rgba(150,200,235,.9)'; if (c2 < 0.5) ctx.fillRect(X, lerp(y0, y1, c2 * c2 * 4), Math.max(1, q * 0.03), q * 0.14); ctx.fillStyle = '#8a949b'; ctx.beginPath(); ctx.moveTo(X - q * 0.16, y1); ctx.lineTo(X + q * 0.18, y1); ctx.lineTo(X + q * 0.14, y1 + q * 0.3); ctx.lineTo(X - q * 0.12, y1 + q * 0.3); ctx.fill();
    }
  }
  function air(inTree) {                               // light beams, dust or rain, falling leaves
    var W = ui.W, Hh = ui.H, t = forced.still ? 3 : ui.t, i, still = calm() || forced.still, w = wx();
    if (LT.beam > 0 && w !== 'rain') {
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < 4; i++) {
        var x0, y0, x1, y1, a = LT.beam * (0.55 + 0.25 * Math.sin(t * 0.3 + i * 2));
        if (inTree) { x0 = W * (0.62 + i * 0.13); y0 = -10; x1 = x0 - Hh * 0.75; y1 = Hh; a *= 0.6; } else { x0 = PX(-2.6 + i * 1.9, AT.z0); y0 = PY(CEIL - 0.6, AT.z0); x1 = x0 - W * 0.10 - i * W * 0.02; y1 = PY(0, Math.max(9, cam.z + 6)); }
        var bw = W * 0.035, g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(' + LT.beamC + ',' + a + ')'); g.addColorStop(1, 'rgba(' + LT.beamC + ',0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0 - bw * 0.5, y0); ctx.lineTo(x0 + bw * 0.5, y0); ctx.lineTo(x1 + bw * 1.6, y1); ctx.lineTo(x1 - bw * 1.6, y1); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (still) return;
    var t2 = twos(t), px, py;
    for (i = 0; i < 40; i++) { px = (hash(i, 1) * W + t2 * (5 + 9 * hash(i, 2))) % W; py = ((hash(i, 3) * Hh - t2 * (2 + 5 * hash(i, 4))) % Hh + Hh) % Hh; var z2 = 0.9 + 2.1 * hash(i, 5), a2 = t2 * (0.6 + hash(i, 6)) + i; ctx.fillStyle = i % 3 ? 'rgba(' + LT.beamC + ',' + (0.3 + 0.35 * hash(i, 7)) + ')' : 'rgba(150,92,70,.4)'; ctx.beginPath(); ctx.moveTo(px + Math.cos(a2) * z2, py + Math.sin(a2) * z2); ctx.lineTo(px + Math.cos(a2 + 2.3) * z2 * 0.8, py + Math.sin(a2 + 2.3) * z2 * 0.8); ctx.lineTo(px + Math.cos(a2 + 4) * z2, py + Math.sin(a2 + 4) * z2); ctx.fill(); }
    if (!inTree && w !== 'rain' && vis(15)) {           // sand blows in through the open door
      for (i = 0; i < 9; i++) { var c3 = (t2 * 0.16 + i / 9) % 1, zz = 16.6 - c3 * 7, xx = 6.6 - c3 * 3.8 + hash(i, 41), s3 = PS(zz), X3 = PX(xx, zz), Y3 = PY(0.1 + 0.3 * hash(i, 42) * Math.sin(c3 * 3.1), zz), l3 = s3 * (0.5 + 0.5 * hash(i, 43)); ctx.globalAlpha = 0.5 * Math.sin(c3 * Math.PI); ctx.fillStyle = LT.star ? '#8fa6b4' : '#f0c27c'; ctx.beginPath(); ctx.moveTo(X3 - l3, Y3); ctx.lineTo(X3 - l3 * 0.1, Y3 - s3 * 0.07); ctx.lineTo(X3 + l3, Y3 + s3 * 0.05); ctx.lineTo(X3 + l3 * 0.1, Y3 + s3 * 0.06); ctx.fill(); } ctx.globalAlpha = 1;
    }
    if (inTree) {
      if (w === 'rain') { ctx.strokeStyle = 'rgba(190,215,240,.35)'; ctx.lineWidth = 1; ctx.beginPath(); for (i = 0; i < 40; i++) { px = hash(i, 21) * W * 1.1; py = (hash(i, 22) * Hh + t * 620) % (Hh + 40) - 20; ctx.moveTo(px, py); ctx.lineTo(px - 3, py + 14); } ctx.stroke(); }
      for (i = 0; i < 5; i++) { var c = (t * 0.07 + hash(i, 31)) % 1, lx = W * (0.15 + 0.7 * hash(i, 32)) + Math.sin(t * 1.3 + i) * 18, ly = Hh * (0.12 + c); ctx.save(); ctx.translate(lx, ly); ctx.rotate(Math.sin(t * 1.7 + i) * 0.9); ctx.globalAlpha = Math.min(1, (1 - c) * 3); ctx.fillStyle = i % 2 ? '#a2cf63' : '#e2b64a'; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(0, -4, 6, 0); ctx.quadraticCurveTo(0, 4, -6, 0); ctx.fill(); ctx.restore(); }
      ctx.globalAlpha = 1;
    }
  }
  function loop() {
    if (!root.requestAnimationFrame) return;
    ui.raf = root.requestAnimationFrame(function f(now) {
      if (!ui.open) return; var dt = ui.last ? Math.min(0.05, (now - ui.last) / 1000) : 0.016; ui.last = now; ui.t += dt;
      try { size(false); draw(dt); if (ui.el.querySelector('.lib-face') && (now | 0) % 2 === 0) face(); } catch (e) { log(e); ui.open = false; close2(); return; }
      ui.raf = root.requestAnimationFrame(f);
    });
  }
  function close2() { ui.open = true; close(); }        // a drawing error must never trap the player in here

  RB.library = {
    open: open, close: close, isOpen: function () { return ui.open; },
    books: BOOKS, lines: LINES, _study: makeStudy, _melita: melita, _words: srsWords,
    _force: function (o) { forced = o || {}; ui.dirty = true; }, _state: function () { return { view: ui.view, node: ui.node, branch: ui.branch, study: ui.study, k: ui.k, wet: !!(ui.jobs || ui.dirty) }; }
  };
})();
