/* Ruggine & Benzina — world 4 "Malta nel Tempo": art module (RB.renderW4)
   theme(def) → flags for render.js + picks the backdrop · backdrop(ctx, V) · ground(c, seg, yBot, x0, x1, L) (cached tiles)
   deco(ctx, kind, X, Y, V) · objects(ctx, V, layer) (clock hammers, belts, time fields) · geo(kind, hw, r) + part(ctx, kind, o)
   (bike space: metres, y up) · eterno(ctx, slot, level, o) (upgrade levels 16..20). Everything here is original, painted by code.
   The premise: the Devil's Watchmaker replays the ages of Malta as a wind-up toy theatre, so suns hang on chains. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, min = Math.min, max = Math.max, abs = Math.abs, floor = Math.floor, ceil = Math.ceil,
    round = Math.round, sqrt = Math.sqrt, atan2 = Math.atan2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function rng(s) { s = (s | 0) || 1; return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(a, b) { var h = Math.imul((a | 0) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul((b | 0) + 0x7F4A7C15, 0xC2B2AE35); h = Math.imul(h ^ h >>> 13, 0x5BD1E995); return ((h ^ h >>> 15) >>> 0) / 4294967296; }
  var colCache = {}, nCol = 0;
  function col(c) {
    var o = colCache[c]; if (o) return o;
    var s = String(c), m;
    if (s.charAt(0) === '#') { if (s.length === 4) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]; o = [parseInt(s.substr(1, 2), 16), parseInt(s.substr(3, 2), 16), parseInt(s.substr(5, 2), 16)]; }
    else if ((m = s.match(/[\d.]+/g)) && m.length > 2) o = [+m[0], +m[1], +m[2]];
    if (!o || !isFinite(o[0] + o[1] + o[2])) o = [128, 128, 128];
    if (++nCol > 900) { colCache = {}; nCol = 0; }
    return (colCache[c] = o);
  }
  function hx(v) { v = clamp(round(v), 0, 255); return (v < 16 ? '0' : '') + v.toString(16); }
  function mix(a, b, t) { a = col(a); b = col(b); return '#' + hx(lerp(a[0], b[0], t)) + hx(lerp(a[1], b[1], t)) + hx(lerp(a[2], b[2], t)); }
  function rgba(c, a) { c = col(c); return 'rgba(' + round(c[0]) + ',' + round(c[1]) + ',' + round(c[2]) + ',' + (+a).toFixed(3) + ')'; }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = max(1, round(w)); c.height = max(1, round(h)); return c; }
  function c2d(c) { try { return c ? c.getContext('2d') : null; } catch (e) { return null; } }
  function free(c) { if (c) { c.width = 0; c.height = 0; } }
  function kitOf(v) { return (v && v.kit) || (RB.render && RB.render.kit) || null; }
  var SERIF = '"Cinzel","Times New Roman",Georgia,serif', SANS = '"Russo One","RB Malta","Rubik",system-ui,sans-serif';
  var ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

  // ------------------------------------------------------------------ pen (current context g; same meaning as in render.js, y up)
  var g = null;
  function Bf(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function B(x, y, w, h, c) {
    g.fillStyle = c; g.fillRect(x, y, w, h);
    var e = min(0.03, min(w, h) * 0.24);
    g.fillStyle = 'rgba(255,255,255,0.26)'; g.fillRect(x, y + h - e, w, e); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y, w, e);
  }
  function T(x1, y1, x2, y2, th, c) {
    var dx = x2 - x1, dy = y2 - y1, l = sqrt(dx * dx + dy * dy) || 0.001, nx = -dy / l, ny = dx / l; if (ny < 0) { nx = -nx; ny = -ny; }
    g.lineCap = 'round';
    g.lineWidth = th; g.strokeStyle = shade(c, -0.36); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.lineWidth = th * 0.7; g.strokeStyle = c; g.beginPath(); g.moveTo(x1 + nx * th * 0.1, y1 + ny * th * 0.1); g.lineTo(x2 + nx * th * 0.1, y2 + ny * th * 0.1); g.stroke();
    g.lineWidth = th * 0.2; g.strokeStyle = 'rgba(255,255,255,0.42)'; g.beginPath(); g.moveTo(x1 + nx * th * 0.24, y1 + ny * th * 0.24); g.lineTo(x2 + nx * th * 0.24, y2 + ny * th * 0.24); g.stroke();
  }
  function Ci(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  function El(x, y, rx, ry, rot, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); }
  function Ri(x, y, r, lw, c) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); }
  function Ar(x, y, r, a, b, lw, c) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, a, b, b < a); g.stroke(); }
  function pathOf(p) { g.beginPath(); g.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); }
  function Ln(p, lw, c) { g.lineWidth = lw; g.strokeStyle = c; pathOf(p); g.stroke(); }
  function Pg(p, c) { g.fillStyle = c; pathOf(p); g.closePath(); g.fill(); }
  function Qd(x0, y0, cx, cy, x1, y1, lw, c) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); }
  function Gl(x, y, w, h, c) { var e = min(w, h) * 0.7; g.fillStyle = rgba(c, 0.28); g.fillRect(x - e, y - e, w + 2 * e, h + 2 * e); g.fillStyle = c; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x + w * 0.2, y + h * 0.3, w * 0.6, h * 0.4); }
  function Rv(x, y, r, c) { Ci(x, y, r, shade(c, -0.45)); Ci(x + r * 0.15, y + r * 0.2, r * 0.62, shade(c, 0.35)); }
  function grad(x0, y0, x1, y1, st) { return planes(g.createLinearGradient(x0, y0, x1, y1), st, 5); }
  function rgrad(x, y, r0, r1, st) { var q = g.createRadialGradient(x, y, r0, x, y, r1); for (var i = 0; i < st.length; i += 2) q.addColorStop(st[i], st[i + 1]); return q; }
  // upright text in a y-up pen
  function Tx(s, x, y, size, c, font, al) { g.save(); g.translate(x, y); g.scale(size / 100, -size / 100); g.font = '700 100px ' + (font || SERIF); g.textAlign = al || 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); }
  // gear outline (n teeth) around 0,0 into the current path of c
  function gearPath(c, r, n, d, off) {
    var i, a, s = TAU / n; off = off || 0;
    for (i = 0; i < n; i++) {
      a = i * s + off;
      if (!i) c.moveTo(cos(a - s * 0.31) * (r - d), sin(a - s * 0.31) * (r - d)); else c.lineTo(cos(a - s * 0.31) * (r - d), sin(a - s * 0.31) * (r - d));
      c.lineTo(cos(a - s * 0.19) * r, sin(a - s * 0.19) * r); c.lineTo(cos(a + s * 0.19) * r, sin(a + s * 0.19) * r); c.lineTo(cos(a + s * 0.31) * (r - d), sin(a + s * 0.31) * (r - d));
    }
    c.closePath();
  }
  // a full brass / iron wheel painted around 0,0 (unit = caller's). sp = spokes, C = colour
  function gearPaint(c, r, n, sp, C, dark) {
    var i, a, q, d = r * TAU / n * 0.42, ri = r - d;
    c.save(); c.lineJoin = 'round';
    c.beginPath(); gearPath(c, r, n, d); c.arc(0, 0, ri * 0.76, 0, TAU, true);
    q = c.createLinearGradient(-r * 0.7, -r * 0.7, r * 0.7, r * 0.7); planes(q, [0, shade(C, -0.5 - (dark || 0)), 0.45, C, 1, shade(C, 0.42)], 4);
    c.fillStyle = q; c.fill('evenodd');
    c.lineWidth = r * 0.012; c.strokeStyle = shade(C, 0.45); c.beginPath(); c.arc(0, 0, ri * 0.97, 0, TAU); c.stroke();
    c.strokeStyle = shade(C, -0.6); c.beginPath(); c.arc(0, 0, ri * 0.765, 0, TAU); c.stroke(); c.lineWidth = r * 0.008; c.beginPath(); c.arc(0, 0, ri * 0.88, 0, TAU); c.stroke();
    for (i = 0; i < sp; i++) {
      a = i * TAU / sp; c.save(); c.rotate(a);
      c.beginPath(); c.moveTo(r * 0.12, -r * 0.075); c.quadraticCurveTo(ri * 0.45, -r * 0.03, ri * 0.79, -r * 0.09); c.lineTo(ri * 0.79, r * 0.09); c.quadraticCurveTo(ri * 0.45, r * 0.03, r * 0.12, r * 0.075); c.closePath();
      c.fillStyle = mix(C, cos(a - 0.8) > 0 ? '#fff0c0' : '#1a0c04', 0.22); c.fill();
      c.lineWidth = r * 0.008; c.strokeStyle = shade(C, 0.4); c.beginPath(); c.moveTo(r * 0.2, 0); c.lineTo(ri * 0.74, 0); c.stroke();
      c.restore();
    }
    for (i = 0; i < sp * 2; i++) { a = (i + 0.5) * TAU / (sp * 2); c.fillStyle = shade(C, -0.55); c.beginPath(); c.arc(cos(a) * ri * 0.875, sin(a) * ri * 0.875, r * 0.024, 0, TAU); c.fill(); }
    c.fillStyle = shade(C, -0.35); c.beginPath(); c.arc(0, 0, r * 0.2, 0, TAU); c.fill(); c.fillStyle = shade(C, 0.12); c.beginPath(); c.arc(r * 0.01, r * 0.01, r * 0.15, 0, TAU); c.fill();
    c.fillStyle = shade(C, -0.65); c.beginPath(); c.arc(0, 0, r * 0.06, 0, TAU); c.fill();
    c.restore();
  }
  // dial: cream face with roman numerals (unit = caller's, y down). st: 'plain' | 'broken'
  function dialPaint(c, r, face, ink, rim) {
    var i, a, q = c.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    q.addColorStop(0, shade(face, 0.35)); q.addColorStop(0.7, face); q.addColorStop(1, shade(face, -0.25));
    c.fillStyle = shade(rim, -0.4); c.beginPath(); c.arc(0, 0, r * 1.1, 0, TAU); c.fill();
    c.lineWidth = r * 0.1; c.strokeStyle = rim; c.beginPath(); c.arc(0, 0, r * 1.04, 0, TAU); c.stroke();
    c.lineWidth = r * 0.02; c.strokeStyle = shade(rim, 0.5); c.beginPath(); c.arc(0, 0, r * 1.075, -PI * 0.9, PI * 0.1); c.stroke();
    c.fillStyle = q; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.strokeStyle = ink; c.lineWidth = r * 0.012; c.beginPath(); c.arc(0, 0, r * 0.95, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, r * 0.88, 0, TAU); c.stroke();
    c.fillStyle = ink;
    for (i = 0; i < 60; i++) { a = i * TAU / 60; c.save(); c.rotate(a); c.fillRect(-r * (i % 5 ? 0.006 : 0.014), -r * 0.95, r * (i % 5 ? 0.012 : 0.028), r * 0.07); c.restore(); }
    c.font = '700 ' + (r * 0.24).toFixed(2) + 'px ' + SERIF; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (i = 0; i < 12; i++) { a = i * TAU / 12; c.save(); c.rotate(a); c.translate(0, -r * 0.71); c.scale(0.72, 1); c.fillText(ROMAN[i], 0, 0); c.restore(); }
    c.lineWidth = r * 0.01; c.beginPath(); c.arc(0, 0, r * 0.55, 0, TAU); c.stroke();
    for (i = 0; i < 12; i++) { a = i * TAU / 12; c.save(); c.rotate(a); c.beginPath(); c.moveTo(0, -r * 0.53); c.lineTo(r * 0.055, -r * 0.24); c.lineTo(0, -r * 0.12); c.lineTo(-r * 0.055, -r * 0.24); c.closePath(); c.fillStyle = rgba(ink, i % 3 ? 0.1 : 0.26); c.fill(); c.restore(); }
  }
  // ornate clock hand pointing up (y down), length l
  function handPaint(c, l, C) {
    c.fillStyle = C; c.beginPath(); c.moveTo(-l * 0.028, l * 0.16); c.lineTo(l * 0.028, l * 0.16); c.lineTo(l * 0.018, -l * 0.52); c.lineTo(l * 0.07, -l * 0.66); c.lineTo(0, -l); c.lineTo(-l * 0.07, -l * 0.66); c.lineTo(-l * 0.018, -l * 0.52); c.closePath(); c.fill();
    c.lineWidth = l * 0.022; c.strokeStyle = C; c.beginPath(); c.arc(0, -l * 0.44, l * 0.065, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, l * 0.2, l * 0.05, 0, TAU); c.stroke();
    c.beginPath(); c.arc(0, 0, l * 0.055, 0, TAU); c.fill();
  }
  // soft round glow sprites by colour (additive use)
  var glows = {};
  function glow(c) {
    var s = glows[c], q, x; if (s) return s;
    s = glows[c] = mk(128, 128); x = c2d(s); if (!x) return s;
x.scale(2, 2); [[30, 0.07], [24, 0.1], [17, 0.15], [10, 0.3], [5, 0.55]].forEach(function (z, i) { q = rgba(i > 3 ? shade(c, 0.6) : c, z[1]); x.fillStyle = q; for (var j = 0; j < 2; j++) { x.beginPath(); shard(x, 32, 32, z[0] * (1 - j * 0.14), i * 7 + j, 1); x.fill(); } }); return s;
  }
  function glowAt(c, colr, x, y, r, a) { if (a <= 0.004) return; c.globalAlpha = min(1, a); c.drawImage(glow(colr), x - r, y - r, r * 2, r * 2); }

  // ================================================================== the brush: hue-shifted tones, stepped planes, strokes over finished sprites
  var INK = { assedio: ['#2b0f1e', '#ffe6ae', '#ffe0a0'], futuro: ['#08222c', '#ffdfb4', '#ffc890'], orologio: ['#1d0d38', '#ffe7a4', '#ffdf98'] }, TON = INK.assedio; // [shadow, light, rim]
  // shadows are never black and lights never white: they lean to the cool dark and the warm light of the era
  function shade(c, f) { return f >= 0 ? mix(c, TON[1], min(1, f * 1.05)) : mix(c, TON[0], min(1, -f * 1.08)); }
  // a colour ramp becomes a few flat planes with narrow, slightly uneven borders
  function planes(q, st, n) {
    function at(p) { var i; for (i = 2; i < st.length; i += 2) if (p <= st[i]) return i; return st.length - 2; }
    function cAt(p) { var i = at(p), a = st[i - 2], b = st[i], t = clamp((p - a) / ((b - a) || 1), 0, 1), A = /^rgba/.test(st[i - 1]) ? +st[i - 1].split(',')[3].replace(')', '') : 1, B0 = /^rgba/.test(st[i + 1]) ? +st[i + 1].split(',')[3].replace(')', '') : 1; return A === 1 && B0 === 1 ? mix(st[i - 1], st[i + 1], t) : rgba(mix(st[i - 1], st[i + 1], t), lerp(A, B0, t)); }
    n = n || 4; for (var k = 0; k < n; k++) { var e0 = k / n + (k ? 0.03 * (hash(k, n) - 0.5) : 0), e1 = (k + 1) / n + (k < n - 1 ? 0.03 * (hash(k + 1, n) - 0.5) : 0), cc = cAt((k + 0.5) / n); q.addColorStop(clamp(e0 + (k ? 0.012 : 0), 0, 1), cc); q.addColorStop(clamp(e1 - (k < n - 1 ? 0.012 : 0), 0, 1), cc); }
    return q;
  }
  // one tapered, angular stroke into context x (px)
  function dab(x, X, Y, a, l, w, k) {
    var ca = cos(a), sa = sin(a), h = l / 2, v = w / 2; x.fillStyle = k; x.beginPath();
    x.moveTo(X - ca * h, Y - sa * h); x.lineTo(X - ca * h * 0.62 - sa * v, Y - sa * h * 0.62 + ca * v); x.lineTo(X + ca * h * 0.55 - sa * v * 0.8, Y + sa * h * 0.55 + ca * v * 0.8); x.lineTo(X + ca * h, Y + sa * h - 0.2 * v); x.lineTo(X + ca * h * 0.5 + sa * v, Y + sa * h * 0.5 - ca * v); x.lineTo(X - ca * h * 0.7 + sa * v * 0.7, Y - sa * h * 0.7 - ca * v * 0.7); x.fill();
  }
  // Paint over a finished picture: its own colours are picked up and laid down again as brush strokes that follow the forms,
  // big ones first, small ones where there is detail; then a broken rim light and a broken shadow edge.
  // o = {s: base stroke px, flow: fn(x, y) → angle | number, amt: colour variation, rim: colour, rimA, sh: colour, seed, wrap, a: strength, fine: 0..1}
  function paintOver(cv, o) {
    var W = cv.width, H = cv.height, x = c2d(cv), d, Q = rng(o.seed || 5), s, p, X, Y, i, k, n = 0; if (!x || W < 12 || H < 12) return cv; try { d = x.getImageData(0, 0, W, H).data; } catch (e) { return cv; }
    function L(a, b) { a = a < 0 ? 0 : a >= W ? W - 1 : a | 0; b = b < 0 ? 0 : b >= H ? H - 1 : b | 0; var z = (b * W + a) * 4; return d[z + 3] < 40 ? -1 : d[z] * 0.3 + d[z + 1] * 0.55 + d[z + 2] * 0.15; }
    function put(X, Y, a, l, w, kk) { dab(x, X, Y, a, l, w, kk); if (o.wrap) { if (X < l) dab(x, X + W, Y, a, l, w, kk); else if (X > W - l) dab(x, X - W, Y, a, l, w, kk); } }
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; var amt = o.amt == null ? 13 : o.amt, S = [[o.s, 1.05, 0.62], [o.s * 0.48, 1.25, 0.6]];
    for (i = 0; i < 2; i++) {
      s = max(2, S[i][0]); var st = s * S[i][1], dd = max(1, s * 0.5);
      for (Y = 0; Y < H + st; Y += st) for (X = 0; X < W + st; X += st) {
        var px = X + (Q() - 0.5) * st, py = Y + (Q() - 0.5) * st, q0 = Q(), xi = clamp(px, 0, W - 1) | 0, yi = clamp(py, 0, H - 1) | 0, z = (yi * W + xi) * 4; if (d[z + 3] < 110) continue;
        var l0 = L(xi - dd, yi), l1 = L(xi + dd, yi), l2 = L(xi, yi - dd), l3 = L(xi, yi + dd), gx = l0 < 0 || l1 < 0 ? 0 : l1 - l0, gy = l2 < 0 || l3 < 0 ? 0 : l3 - l2, m = abs(gx) + abs(gy);
        if (i === 0 ? m > 30 : (m < 8 ? q0 > (o.fine == null ? 0.3 : o.fine) : m > 95)) continue;
        var a = m > 14 ? atan2(gy, gx) + PI / 2 : typeof o.flow === 'function' ? o.flow(xi, yi) : (o.flow || 0); a += (Q() - 0.5) * 0.5; k = (Q() - 0.5) * 2 * amt; var w = (Q() - 0.5) * amt * 0.9, len = s * (m > 14 ? 1.7 : 2.4 + Q() * 2.2);
        var hc = cos(a) * len * 0.46, hs = sin(a) * len * 0.46, lc = L(xi, yi), e1 = L(xi + hc, yi + hs), e2 = L(xi - hc, yi - hs), lim = i ? 20 : 34; if ((e1 >= 0 && abs(e1 - lc) > lim) || (e2 >= 0 && abs(e2 - lc) > lim)) len *= 0.42; x.globalAlpha = S[i][2] * (o.a || 1) * (0.7 + Q() * 0.5); put(xi, yi, a, len, s * (0.55 + Q() * 0.5), 'rgb(' + clamp(d[z] + k + w, 0, 255).toFixed(0) + ',' + clamp(d[z + 1] + k, 0, 255).toFixed(0) + ',' + clamp(d[z + 2] + k * 0.8 - w, 0, 255).toFixed(0) + ')'); n++;
      }
    }
    x.globalCompositeOperation = 'source-over'; s = o.s;
    if (o.rim) { // edges against the open: top and right side catch the light, the left side falls into the shadow colour
      var step = max(2, s * 0.42), t = max(1.1, s * 0.17), al = o.rimA == null ? 0.8 : o.rimA; function A(a, b) { return a < 0 || b < 0 || a >= W || b >= H ? 0 : d[((b | 0) * W + (a | 0)) * 4 + 3]; }
      for (X = 1; X < W - 1; X += step) for (Y = 2; Y < H * (o.rimTo || 1); Y += 2) if (A(X, Y) > 180 && A(X, Y - 2) < 90) { var sl = 0; for (i = -4; i <= 4; i++) if (A(X + step, Y + i) > 180 && A(X + step, Y + i - 1) < 180) { sl = i; break; } if (hash((X / (s * 3)) | 0, (Y / 9) | 0) > 0.24) { x.globalAlpha = al * (0.5 + 0.5 * Q()); dab(x, X, Y + t * 0.4, atan2(sl, step), step * 2.3, t * (0.7 + Q()), o.rim); } }
      for (Y = 2; Y < H * (o.rimTo || 1); Y += step) for (X = 2; X < W - 2; X += 2) {
        if (A(X, Y) > 180 && A(X + 2, Y) < 90 && hash((Y / (s * 3)) | 0, (X / 9) | 0) > 0.3) { x.globalAlpha = al * 0.8; dab(x, X - t * 0.4, Y, PI / 2, step * 2.1, t * (0.7 + Q() * 0.8), o.rim); }
        else if (o.sh && A(X, Y) > 180 && A(X - 2, Y) < 90 && hash((Y / (s * 2)) | 0, X | 0) > 0.35) { x.globalAlpha = 0.5; dab(x, X + t * 0.5, Y, PI / 2, step * 2.4, t * 1.7, o.sh); }
      }
    }
    x.restore(); x.globalAlpha = 1; return cv;
  }
  function twos(t) { return floor(t * 12) / 12; }
  // jagged flat blob, k corners, into the current path of x
  function shard(x, X, Y, r, seed, sq) { for (var i = 0; i < 9; i++) { var a = i * TAU / 9 + hash(seed, i) * 0.4, q = r * (0.72 + 0.42 * hash(seed + 3, i)), px = X + cos(a) * q, py = Y + sin(a) * q * (sq || 1); if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.closePath(); }

  // ================================================================== themes
  var PALS = {
    assedio: { skyTop: '#7d3a34', skyBottom: '#f4cf8a', sun: '#fff0bf', far: '#b8705a', mid: '#a5553a', ground: '#c07a4a', groundTop: '#f0c388', rock: '#74392c', sea: '#4a7470', cloud: '#f4c08c', cloudDark: '#7c3c42' },
    futuro: { skyTop: '#0c2c38', skyBottom: '#dd8650', sun: '#ffdca6', far: '#8c6058', mid: '#4c3e4c', ground: '#b57e4c', groundTop: '#ecc486', rock: '#3a2c38', sea: null, cloud: '#e6935c', cloudDark: '#34323f' },
    orologio: { skyTop: '#21133c', skyBottom: '#cf8a3e', sun: '#ffe6a6', far: '#6c4a6c', mid: '#5a3a58', ground: '#7a4a52', groundTop: '#f0c670', rock: '#2f1d3e', sea: null, cloud: '#dca054', cloudDark: '#3c2654' }
  };
  var IDN = { sant_elmo_1565: 61, accampamento_marsa: 62, birgu_1565: 63, catena_porto: 64, torre_assedio: 65, sliema_3000: 66, autostrada_magnetica: 67, serra_robot: 68, gozo_cupola: 69, cucina_3000: 70, due_orologi: 71, sala_ingranaggi: 72, clessidra: 73, ora_zero: 74, cuore_tempo: 75 };
  var GRADES = {
    assedio: ['255,150,80,0.07', '90,30,40,0.10', '34,12,16', 0.5],
    futuro: ['255,150,90,0.06', '10,60,80,0.10', '8,22,30', 0.55],
    orologio: ['255,196,96,0.07', '60,24,90,0.12', '20,8,36', 0.6]
  };
  var SGRADE = { 61: ['255,214,190,0.08', '90,50,80,0.08', '44,22,34', 0.42], 62: ['255,236,170,0.08', '110,70,30,0.07', '46,28,14', 0.38], 63: GRADES.assedio, 64: ['255,210,150,0.05', '16,70,84,0.12', '8,24,32', 0.5], 65: ['130,150,230,0.07', '18,22,70,0.2', '8,8,28', 0.6] };
  function palFor(def) {
    var d = PALS[def.theme] || PALS.assedio, p = def.palette || {}, o = {}, k;
    for (k in d) o[k] = p[k] != null && d[k] != null ? mix(d[k], p[k], 0.2) : d[k]; // every level keeps a hint of its own colours
    return o;
  }
  function levelNo(def) { return IDN[def.id] || (def.n >= 61 && def.n <= 75 ? def.n : { assedio: 61, futuro: 66, orologio: 71 }[def.theme] || 61); }
  function theme(def) {
    var th = def && def.theme; if (!PALS[th]) { TON = INK.assedio; return null; }
    TON = INK[th]; var P = palFor(def), n = levelNo(def); wantArt(n);
    freeDeco(); freeObj();
    if (th === 'assedio') return { night: n === 65, ember: n === 63 ? 9 : n === 65 ? 8 : n === 62 ? 0 : 2, pDrum: 0.05, pFlag: 0.12, dry: true, windCol: mix(P.groundTop, '#ffffff', 0.4), grade: SGRADE[n] || GRADES.assedio };
    if (th === 'futuro') return { night: true, ember: 0, pDrum: 0, pFlag: 0, dry: false, windCol: '#ffdcae', deep: mix(mix(P.ground, P.rock, 0.6), '#0a1a24', 0.55), grade: GRADES.futuro };
    return { night: false, ember: n === 75 ? 8 : 2, pDrum: 0, pFlag: 0, dry: false, windCol: '#ffe6b0', deep: mix(mix(P.ground, P.rock, 0.7), '#150a2a', 0.55), grade: GRADES.orologio };
  }

  // ------------------------------------------------------------------ painters (layer units, y down, 0 = ground line of the layer, light from the right)
  var c = null, R = null, live = null, pass = 0, LW = 0;
  function r_(x, y, w, h, k) { c.fillStyle = k; c.fillRect(x, y, w, h); }
  function pg(p, k) { c.fillStyle = k; c.beginPath(); c.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); }
  function ln(p, w, k) { c.lineWidth = w; c.strokeStyle = k; c.beginPath(); c.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); }
  function ci(x, y, r, k) { c.fillStyle = k; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function add(o) { if (pass === 0) live.push(o); return o; }
  function vgrad(y0, y1, a, b, m) { return planes(c.createLinearGradient(0, y0, 0, y1), m ? [0, a, 0.5, m, 1, b] : [0, a, 1, b], 5); }
  function hgrad(x0, x1, a, b, m) { return planes(c.createLinearGradient(x0, 0, x1, 0), m ? [0, a, 0.55, m, 1, b] : [0, a, 1, b], 4); }
  // rolling ridge line: calls back y(x); fills down to 60
  function ridge(y0, amp, wl, k, seed) {
    var x, n = max(1, round(LW / wl)), f = function (x) { var t = x / LW * TAU; return y0 - amp * (0.5 * sin(t * n + seed) + 0.3 * sin(t * (n * 2 + 1) + seed * 2.3) + 0.2 * sin(t * (n * 5 + 2) + seed * 4.1)); };
    c.fillStyle = k; c.beginPath(); c.moveTo(-4, 70); for (x = -4; x <= LW + 4; x += 3) c.lineTo(x, f(x)); c.lineTo(LW + 4, 70); c.closePath(); c.fill();
    return f;
  }
  function crenel(x0, x1, y, s, k) { c.fillStyle = k; for (var x = x0; x < x1 - s * 0.4; x += s * 1.7) c.fillRect(x, y - s, min(s, x1 - x), s + 0.3); }
  // battered limestone wall with cordon, courses, light side, battlements
  function wall(x, y, w, h, k, o) {
    o = o || {}; var b = o.b == null ? h * 0.12 : o.b, i, j, s = o.s || 3;
    c.fillStyle = hgrad(x - b, x + w + b, shade(k, -0.2), shade(k, 0.13)); c.beginPath(); c.moveTo(x, y - h); c.lineTo(x + w, y - h); c.lineTo(x + w + b, y); c.lineTo(x - b, y); c.closePath(); c.fill();
    for (i = 1; i * s * 1.15 < h; i++) { var yy = y - h + i * s * 1.15, e = b * i * s * 1.15 / h; r_(x - e, yy, w + 2 * e, 0.28, rgba(shade(k, -0.55), 0.22)); for (j = 0; j < w / (s * 2.4); j++) if (R() < 0.6) r_(x + R() * (w - s), yy, s * (1 + R()), s * 1.1, rgba(R() < 0.5 ? shade(k, 0.5) : shade(k, -0.5), 0.08)); }
    r_(x - b * 0.25 - 0.8, y - h + s * 1.3, w + b * 0.5 + 1.6, 0.9, shade(k, 0.24)); r_(x - b * 0.25 - 0.8, y - h + s * 1.3 + 0.9, w + b * 0.5 + 1.6, 0.7, shade(k, -0.4));
    if (o.cr !== false) { crenel(x, x + w, y - h, s, shade(k, 0.02)); c.fillStyle = shade(k, 0.3); for (i = x; i < x + w - s * 0.4; i += s * 1.7) c.fillRect(i + s * 0.62, y - h - s, min(s, x + w - i) * 0.38, s); }
    if (o.loops) for (i = x + s * 2; i < x + w - s; i += s * 4.2) { r_(i, y - h * 0.62, 0.9, 2.6, shade(k, -0.65)); }
  }
  function domeP(x, y, r, k, o) {
    var i, h = r * ((o && o.k) || 1.06);
    r_(x - r * 1.06, y - r * 0.34, r * 2.12, r * 0.36, shade(k, -0.08)); r_(x + r * 0.5, y - r * 0.34, r * 0.56, r * 0.36, shade(k, 0.18));
    for (i = 0; i < 6; i++) r_(x - r * 0.88 + i * r * 0.33, y - r * 0.27, r * 0.12, r * 0.22, shade(k, -0.5));
    c.fillStyle = hgrad(x - r, x + r, shade(k, -0.32), shade(k, 0.36), k); c.beginPath(); c.ellipse(x, y - r * 0.34, r, h, 0, PI, TAU); c.fill();
    c.strokeStyle = rgba(shade(k, -0.6), 0.35); c.lineWidth = r * 0.025;
    for (i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(x, y - r * 0.34, r * abs(i) * 0.36 + 0.01, h, 0, i < 0 ? PI : PI * 1.5, i < 0 ? PI * 1.5 : TAU); c.stroke(); }
    r_(x - r * 0.13, y - r * 0.34 - h - r * 0.26, r * 0.26, r * 0.3, shade(k, -0.05)); r_(x + r * 0.04, y - r * 0.34 - h - r * 0.26, r * 0.09, r * 0.3, shade(k, 0.35));
    c.fillStyle = k; c.beginPath(); c.arc(x, y - r * 0.34 - h - r * 0.26, r * 0.15, PI, TAU); c.fill(); r_(x - r * 0.015, y - r * 0.34 - h - r * 0.62, r * 0.03, r * 0.24, shade(k, -0.2));
  }
  // square baroque bell tower
  function campanile(x, y, w, h, k, clock) {
    var i, yy = y; for (i = 0; i < 3; i++) { var hh = h * [0.46, 0.3, 0.24][i], ww = w * [1, 0.84, 0.66][i]; r_(x - ww / 2, yy - hh, ww, hh, shade(k, -0.1)); r_(x + ww * 0.18, yy - hh, ww * 0.32, hh, shade(k, 0.2)); r_(x - ww * 0.58, yy - hh, ww * 1.16, h * 0.022, shade(k, 0.3)); if (i) { c.fillStyle = shade(k, -0.62); c.beginPath(); c.arc(x, yy - hh * 0.6, ww * 0.17, PI, TAU); c.lineTo(x + ww * 0.17, yy - hh * 0.2); c.lineTo(x - ww * 0.17, yy - hh * 0.2); c.fill(); } yy -= hh; }
    if (clock) { ci(x, y - h * 0.34, w * 0.26, shade(k, 0.5)); ln([x, y - h * 0.34, x, y - h * 0.34 - w * 0.18], w * 0.05, '#3a2010'); ln([x, y - h * 0.34, x + w * 0.12, y - h * 0.34 + w * 0.04], w * 0.05, '#3a2010'); }
    c.fillStyle = shade(k, 0.05); c.beginPath(); c.ellipse(x, yy, w * 0.33, w * 0.4, 0, PI, TAU); c.fill(); r_(x - 0.2, yy - w * 0.7, 0.45, w * 0.32, shade(k, -0.3));
  }
  function houses(x0, x1, y, hMin, hMax, k, win) {
    var x = x0, w, h, i, j; while (x < x1) {
      w = 5 + R() * 9; h = hMin + R() * (hMax - hMin); var kk = mix(k, R() < 0.5 ? '#ffe0a8' : '#6a4a44', R() * 0.18);
      r_(x, y - h, w + 0.4, h + 3, shade(kk, -0.1)); r_(x + w * 0.62, y - h, w * 0.4, h + 3, shade(kk, 0.16)); r_(x - 0.3, y - h - 0.6, w + 0.8, 0.9, shade(kk, 0.28));
      if (win) for (i = 0; i < w / 3 - 0.8; i++) for (j = 0; j < h / 4.5 - 0.7; j++) if (R() < 0.65) r_(x + 1.2 + i * 2.9, y - h + 2.2 + j * 4.4, 1.1, 1.8, R() < win ? '#ffc766' : shade(kk, -0.55));
      x += w;
    }
  }
  // ---- 1565 pieces (all wind-up toys: keys on the backs)
  function tent(x, y, s, k) {
    pg([x - s, y, x - s * 0.72, y - s * 0.62, x, y - s * 1.35, x + s * 0.72, y - s * 0.62, x + s, y], shade(k, -0.12));
    pg([x, y - s * 1.35, x + s * 0.72, y - s * 0.62, x + s, y, x + s * 0.3, y], shade(k, 0.22)); pg([x - s * 0.72, y - s * 0.62, x, y - s * 1.35, x - s * 0.1, y, x - s * 0.55, y], shade(k, 0.04));
    pg([x - s * 0.08, y, x + s * 0.02, y - s * 0.66, x + s * 0.24, y], shade(k, -0.62));
    c.fillStyle = shade(k, -0.35); for (var i = 0; i < 7; i++) c.fillRect(x - s * 0.72 + i * s * 0.215, y - s * 0.62, s * 0.11, s * 0.13);
    r_(x - 0.25, y - s * 1.75, 0.5, s * 0.45, '#4a2f1c'); add({ t: 'flag', x: x, y: y - s * 1.75, s: s * 0.42, k: k });
  }
  function keyP(x, y, s, k) { ln([x, y, x - s * 0.9, y], s * 0.2, shade(k, -0.25)); c.lineWidth = s * 0.17; c.strokeStyle = k; c.beginPath(); c.arc(x - s * 1.15, y - s * 0.32, s * 0.3, 0, TAU); c.stroke(); c.beginPath(); c.arc(x - s * 1.15, y + s * 0.32, s * 0.3, 0, TAU); c.stroke(); }
  function siegeSil(x, y, s, k) {
    var i, w = s * 0.42; pg([x - w * 1.15, y - s * 0.06, x - w * 0.82, y - s, x + w * 0.82, y - s, x + w * 1.15, y - s * 0.06], shade(k, -0.14)); pg([x + w * 0.25, y - s * 0.06, x + w * 0.2, y - s, x + w * 0.82, y - s, x + w * 1.15, y - s * 0.06], shade(k, 0.14));
    for (i = 1; i < 6; i++) { r_(x - w * 1.12 + i * 0.05 * w, y - s * i / 6, w * 2.24 - i * 0.1 * w, s * 0.016, shade(k, -0.55)); }
    for (i = 0; i < 3; i++) r_(x - w * 0.2, y - s * (0.32 + i * 0.22), w * 0.3, s * 0.07, shade(k, -0.75));
    crenel(x - w * 0.95, x + w * 0.95, y - s, s * 0.05, shade(k, -0.05)); pg([x + w * 0.82, y - s * 0.86, x + w * 1.75, y - s * 1.03, x + w * 1.72, y - s * 1.0, x + w * 0.82, y - s * 0.8], shade(k, -0.35));
    ci(x - w * 0.75, y - s * 0.02, s * 0.075, shade(k, -0.6)); ci(x + w * 0.75, y - s * 0.02, s * 0.075, shade(k, -0.6)); ci(x - w * 0.75, y - s * 0.02, s * 0.03, shade(k, 0.2)); ci(x + w * 0.75, y - s * 0.02, s * 0.03, shade(k, 0.2));
    add({ t: 'key', x: x - w * 1.0, y: y - s * 0.5, s: s * 0.2, k: '#d9a441' }); add({ t: 'flag', x: x, y: y - s * 1.24, s: s * 0.12, k: '#b8452e' }); r_(x - 0.3, y - s * 1.24, 0.6, s * 0.24, '#3a2616');
  }
  function catapult(x, y, s, k) {
    ln([x - s, y, x + s, y], s * 0.14, shade(k, -0.3)); ln([x - s * 0.4, y, x, y - s * 0.8, x + s * 0.5, y], s * 0.1, k); ln([x - s * 1.1, y - s * 1.5, x + s * 0.5, y - s * 0.4], s * 0.09, shade(k, 0.15)); ci(x - s * 1.1, y - s * 1.5, s * 0.16, shade(k, -0.3)); r_(x + s * 0.35, y - s * 0.55, s * 0.32, s * 0.4, '#5c5048'); ci(x - s * 0.7, y, s * 0.18, shade(k, -0.5)); ci(x + s * 0.7, y, s * 0.18, shade(k, -0.5));
  }
  function galley(x, y, s, k, sail) {
    var i; pg([x - s, y - s * 0.16, x + s * 0.92, y - s * 0.12, x + s * 1.32, y - s * 0.22, x + s * 0.8, y + s * 0.06, x - s * 0.88, y + s * 0.06], shade(k, -0.25)); ln([x - s, y - s * 0.15, x + s * 0.94, y - s * 0.115, x + s * 1.3, y - s * 0.21], s * 0.03, '#e0b04a');
    pg([x - s, y - s * 0.16, x - s * 1.06, y - s * 0.36, x - s * 0.68, y - s * 0.36, x - s * 0.66, y - s * 0.15], shade(k, 0.05));
    for (i = 0; i < 10; i++) ln([x - s * 0.6 + i * s * 0.14, y - s * 0.05, x - s * 0.72 + i * s * 0.14, y + s * 0.13], s * 0.018, shade(k, 0.25));
    [[-0.12, 1], [0.52, 0.74]].forEach(function (m) {
      var mx = x + s * m[0], q = s * m[1]; ln([mx, y - s * 0.1, mx, y - q * 1.02], s * 0.035, '#4a2f1c');
      c.fillStyle = hgrad(mx - q * 0.5, mx + q * 0.4, shade(sail, -0.2), shade(sail, 0.2)); c.beginPath(); c.moveTo(mx - q * 0.52, y - q * 0.42); c.quadraticCurveTo(mx + q * 0.02, y - q * 1.02, mx + q * 0.36, y - q * 1.3); c.quadraticCurveTo(mx + q * 0.62, y - q * 0.6, mx + q * 0.28, y - q * 0.22); c.quadraticCurveTo(mx - q * 0.1, y - q * 0.28, mx - q * 0.52, y - q * 0.42); c.fill();
      ln([mx - q * 0.6, y - q * 0.36, mx + q * 0.4, y - q * 1.36], s * 0.026, '#5a3a22'); c.strokeStyle = 'rgba(150,50,30,0.42)'; c.lineWidth = q * 0.07; c.beginPath(); c.moveTo(mx - q * 0.18, y - q * 0.36); c.quadraticCurveTo(mx + q * 0.2, y - q * 0.7, mx + q * 0.4, y - q * 1.12); c.stroke();
    });
    add({ t: 'key', x: x - s * 0.9, y: y - s * 0.4, s: s * 0.13, k: '#d9a441' });
  }
  // ---- 3000 pieces
  var NEON = ['#ff4fb0', '#3fe0f0', '#ffb070', '#3fe0f0', '#ff4fb0'];
  function tower3(x, y, w, h, k, o) {
    o = o || {}; var i, j, n = NEON[floor(R() * 5)], st = o.st == null ? floor(R() * 5) : o.st, top = y - h, sx = 2.4, sy = 3.3, d = o.dens || 0.42;
    c.fillStyle = hgrad(x, x + w, shade(k, -0.28), shade(k, 0.1)); c.beginPath();
    if (st === 0) { c.moveTo(x, y); c.lineTo(x, top + w * 0.5); c.quadraticCurveTo(x, top, x + w, top - w * 0.3); c.lineTo(x + w, y); }
    else if (st === 1) { c.moveTo(x, y); c.lineTo(x, top); c.lineTo(x + w * 0.3, top); c.lineTo(x + w * 0.3, top - h * 0.12); c.lineTo(x + w * 0.7, top - h * 0.12); c.lineTo(x + w * 0.7, top); c.lineTo(x + w, top); c.lineTo(x + w, y); }
    else if (st === 2) { c.moveTo(x, y); c.lineTo(x + w * 0.1, top); c.quadraticCurveTo(x + w * 0.5, top - w * 0.8, x + w * 0.9, top); c.lineTo(x + w, y); }
    else if (st === 3) { c.moveTo(x - w * 0.12, y); c.quadraticCurveTo(x + w * 0.2, y - h * 0.5, x + w * 0.08, top); c.lineTo(x + w * 0.92, top); c.quadraticCurveTo(x + w * 0.8, y - h * 0.5, x + w * 1.12, y); }
    else { c.moveTo(x, y); c.lineTo(x, top); c.lineTo(x + w, top + w * 0.35); c.lineTo(x + w, y); }
    c.closePath(); c.fill();
    if (o.win !== 0) for (j = 0; j < (h - w * 0.5) / sy; j++) { var on = R() < 0.82; for (i = 0; i < floor((w - 1.5) / sx); i++) if (on && R() < d) { var f = R(); r_(x + 1.1 + i * sx, y - h + w * 0.55 + j * sy, 1.35, 1.1, rgba(f < 0.55 ? '#ffd9a0' : f < 0.8 ? '#9fe9ff' : n, 0.35 + R() * 0.55)); } }
    r_(x + w - 0.5, st === 4 ? top + w * 0.35 : top + 1, 0.5, h - 2, rgba(shade(n, 0.2), 0.5));
    if (o.neon) { var yy = y - h * (0.35 + R() * 0.45); r_(x - 0.4, yy, w + 0.8, 1, n); r_(x - 1.4, yy - 1.4, w + 2.8, 3.8, rgba(n, 0.22)); if (R() < 0.5) { r_(x - 0.4, yy + 4, w + 0.8, 0.7, n); } }
    if (o.ring && h > 60) { c.strokeStyle = n; c.lineWidth = 0.9; c.beginPath(); c.ellipse(x + w / 2, top + h * 0.22, w * 0.95, w * 0.22, 0, 0, PI); c.stroke(); add({ t: 'ring', x: x + w / 2, y: top + h * 0.22, rx: w * 0.95, ry: w * 0.22, k: n, ph: R() * 6 }); }
    if (st === 1 || st === 2 || R() < 0.3) { ln([x + w / 2, top - (st === 1 ? h * 0.12 : st === 2 ? w * 0.4 : 0), x + w / 2, top - h * 0.12 - w * 0.9], 0.5, shade(k, 0.2)); add({ t: 'blink', x: x + w / 2, y: top - h * 0.12 - w * 0.9, k: '#ff4a5a', ph: R() * 6 }); }
    return n;
  }
  // Maltese closed balcony, year 3000: a glowing glass box on a limestone bracket
  function gallarija(x, y, w, h, k, n) { r_(x - 1, y - h - 1, w + 2, 1.2, shade(k, 0.3)); r_(x, y - h, w, h, shade(k, -0.4)); for (var i = 0; i < 4; i++) { r_(x + 0.7 + i * (w - 0.8) / 4, y - h + 0.9, (w - 0.8) / 4 - 0.7, h * 0.55, rgba(i & 1 ? '#fff0c8' : n, 0.85)); } r_(x, y - h * 0.32, w, h * 0.32, n === '#8dff6a' ? '#2f7a4a' : mix(n, '#101030', 0.55)); pg([x, y, x + w, y, x + w * 0.8, y + 2.4, x + w * 0.2, y + 2.4], shade(k, -0.2)); }
  function holoSign(x, y, txt, s, k, vert) {
    var i, a; c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = s + 'px ' + SANS;
    var w = vert ? s * 1.25 : c.measureText(txt).width + s * 0.9, h = vert ? txt.length * s * 1.02 + s * 0.6 : s * 1.6;
    r_(x - w / 2, y - h / 2, w, h, 'rgba(10,6,34,0.82)'); c.strokeStyle = k; c.lineWidth = s * 0.09; c.strokeRect(x - w / 2, y - h / 2, w, h); c.strokeStyle = rgba(k, 0.25); c.lineWidth = s * 0.42; c.strokeRect(x - w / 2, y - h / 2, w, h);
    for (a = 0; a < 2; a++) { c.fillStyle = a ? shade(k, 0.7) : rgba(k, 0.35); c.lineWidth = s * 0.16; c.strokeStyle = rgba(k, 0.35); if (vert) for (i = 0; i < txt.length; i++) { if (!a) c.strokeText(txt[i], x, y - h / 2 + s * 0.85 + i * s * 1.02); c.fillText(txt[i], x, y - h / 2 + s * 0.85 + i * s * 1.02); } else { if (!a) c.strokeText(txt, x, y); c.fillText(txt, x, y); } }
    c.restore(); add({ t: 'sign', x: x, y: y, w: w, h: h, k: k, ph: R() * 9 });
  }
  function glassDome(x, y, r, k, n, inside) {
    var i, j, q; c.save(); c.beginPath(); c.ellipse(x, y, r, r * 0.9, 0, PI, TAU); c.closePath(); c.save(); c.clip();
    q = c.createLinearGradient(0, y - r, 0, y); q.addColorStop(0, rgba(n, 0.16)); q.addColorStop(1, rgba(n, 0.5)); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r); if (inside) inside(); c.restore();
    c.strokeStyle = rgba(shade(n, 0.4), 0.5); c.lineWidth = r * 0.012; for (i = -3; i <= 3; i++) { c.beginPath(); c.ellipse(x, y, r * abs(i) / 3.5 + 0.01, r * 0.9, 0, i < 0 ? PI : PI * 1.5, i < 0 ? PI * 1.5 : TAU); c.stroke(); }
    for (j = 1; j < 4; j++) { var hh = r * 0.9 * sin(j * 0.36), ww = r * cos(j * 0.36); ln([x - ww, y - hh, x + ww, y - hh], r * 0.01, rgba(shade(n, 0.4), 0.42)); }
    c.strokeStyle = shade(n, 0.45); c.lineWidth = r * 0.028; c.beginPath(); c.ellipse(x, y, r, r * 0.9, 0, PI, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = r * 0.03; c.beginPath(); c.ellipse(x, y, r * 0.88, r * 0.78, 0, PI * 1.62, PI * 1.8); c.stroke();
    r_(x - r * 1.06, y - 1, r * 2.12, 3, shade(k, 0.1)); r_(x - r * 1.06, y - 1, r * 2.12, 0.7, n); c.restore();
  }
  // ---- clockwork pieces
  function column(x, y, w, h, k) {
    var i; r_(x - w / 2, y - h, w, h, hgrad(x - w / 2, x + w / 2, shade(k, -0.5), shade(k, -0.05), shade(k, 0.12))); for (i = 1; i < 5; i++) r_(x - w / 2 + i * w / 5, y - h, w * 0.035, h, 'rgba(0,0,0,0.28)');
    for (i = 0; i < 5; i++) { var yy = y - h * i / 4.4; r_(x - w * 0.62, yy - w * 0.16, w * 1.24, w * 0.16, shade(k, 0.18)); r_(x - w * 0.62, yy, w * 1.24, w * 0.07, shade(k, -0.6)); ci(x - w * 0.5, yy - w * 0.08, w * 0.035, shade(k, 0.5)); ci(x + w * 0.5, yy - w * 0.08, w * 0.035, shade(k, 0.5)); }
  }
  function archRow(x0, w, y, h, k, open) {
    // gothic iron arch between two columns with tracery
    c.strokeStyle = k; c.lineWidth = w * 0.045; c.beginPath(); c.moveTo(x0, y - h * 0.55); c.quadraticCurveTo(x0 + w * 0.06, y - h * 0.9, x0 + w / 2, y - h); c.quadraticCurveTo(x0 + w * 0.94, y - h * 0.9, x0 + w, y - h * 0.55); c.stroke();
    c.lineWidth = w * 0.018; c.strokeStyle = shade(k, 0.3); c.beginPath(); c.moveTo(x0, y - h * 0.565); c.quadraticCurveTo(x0 + w * 0.06, y - h * 0.915, x0 + w / 2, y - h * 1.015); c.stroke();
    c.strokeStyle = k; c.lineWidth = w * 0.022; c.beginPath(); c.arc(x0 + w / 2, y - h * 0.8, w * 0.13, 0, TAU); c.stroke(); for (var i = 0; i < 8; i++) { var a = i * TAU / 8; ln([x0 + w / 2 + cos(a) * w * 0.05, y - h * 0.8 + sin(a) * w * 0.05, x0 + w / 2 + cos(a) * w * 0.13, y - h * 0.8 + sin(a) * w * 0.13], w * 0.012, k); }
    pg([x0, y - h * 0.55, x0, y - h * 1.12, x0 + w / 2, y - h * 1.12, x0 + w / 2, y - h, x0 + w * 0.06, y - h * 0.86], rgba(k, open ? 0.0 : 0.9)); pg([x0 + w, y - h * 0.55, x0 + w, y - h * 1.12, x0 + w / 2, y - h * 1.12, x0 + w / 2, y - h, x0 + w * 0.94, y - h * 0.86], rgba(k, open ? 0.0 : 0.9));
  }
  function chain(x, y0, y1, s, k) { for (var y = y0, i = 0; y < y1; y += s * 1.35, i++) { c.strokeStyle = i & 1 ? shade(k, 0.18) : shade(k, -0.15); c.lineWidth = s * 0.26; c.beginPath(); c.ellipse(x, y + s, i & 1 ? s * 0.18 : s * 0.42, s * 0.85, 0, 0, TAU); c.stroke(); } }
  function mostaRotunda(x, y, s, k) {
    var i; r_(x - s * 1.25, y - s * 0.62, s * 2.5, s * 0.62, shade(k, -0.12)); r_(x + s * 0.5, y - s * 0.62, s * 0.75, s * 0.62, shade(k, 0.1)); r_(x - s * 1.3, y - s * 0.68, s * 2.6, s * 0.07, shade(k, 0.28));
    domeP(x, y - s * 0.66, s * 0.98, k, { k: 0.95 });
    for (i = 0; i < 6; i++) { r_(x - s * 0.55 + i * s * 0.2, y - s * 0.52, s * 0.08, s * 0.52, shade(k, 0.24)); } pg([x - s * 0.66, y - s * 0.52, x, y - s * 0.82, x + s * 0.66, y - s * 0.52], shade(k, 0.14)); r_(x - s * 0.1, y - s * 0.36, s * 0.2, s * 0.36, shade(k, -0.7));
    campanile(x - s * 1.12, y, s * 0.42, s * 1.5, k); campanile(x + s * 1.12, y, s * 0.42, s * 1.5, k);
    [-1.12, 1.12].forEach(function (q, j) { var cx = x + s * q, cy = y - s * 0.52; ci(cx, cy, s * 0.185, '#6a4a1c'); ci(cx, cy, s * 0.155, j ? '#f7ecc8' : '#d9b0a0'); add({ t: 'hands', x: cx, y: cy, r: s * 0.14, v: j ? 0.05 : -0.9, k: j ? '#2a1608' : '#7a1408' }); });
  }
  // positions of everything that moves on the baked layers (written by w4-art/bake, units of the layer)
  var ALIVE = {"ck_far":[],"ck_mosta":[{"t":"hands","x":144.56,"y":-28.72,"r":8.68,"v":-0.9,"k":"#7a1408"},{"t":"hands","x":283.44,"y":-28.72,"r":8.68,"v":0.05,"k":"#2a1608"}],"ck_hall":[{"t":"fall","x":64,"y":8,"h":126},{"t":"fall","x":320,"y":12,"h":130},{"t":"fall","x":470,"y":10,"h":128}],"ck_works":[],"ck_near":[{"t":"lamp","x":60,"y":-28.8,"s":4.8,"k":"#ffb84e"},{"t":"lamp","x":188,"y":-28.8,"s":4.8,"k":"#ffb84e"},{"t":"lamp","x":316,"y":-28.8,"s":4.8,"k":"#ffb84e"},{"t":"lamp","x":444,"y":-28.8,"s":4.8,"k":"#ffb84e"},{"t":"lamp","x":572,"y":-28.8,"s":4.8,"k":"#ffb84e"},{"t":"fall","x":90,"y":60,"h":50},{"t":"fall","x":300,"y":60,"h":50},{"t":"fall","x":520,"y":60,"h":50}],"ck_frame":[{"t":"lamp","x":30,"y":30.5,"s":6,"k":"#ffb84e"},{"t":"lamp","x":158,"y":37.5,"s":6,"k":"#ffb84e"},{"t":"lamp","x":286,"y":44.5,"s":6,"k":"#ffb84e"},{"t":"lamp","x":414,"y":30.5,"s":6,"k":"#ffb84e"},{"t":"lamp","x":542,"y":37.5,"s":6,"k":"#ffb84e"}],"fu_far":[{"t":"blink","x":81.59,"y":-66.38,"k":"#ff5a48","ph":1.59},{"t":"blink","x":377.67,"y":-102.04,"k":"#ff5a48","ph":4.34},{"t":"blink","x":449.39,"y":-76.17,"k":"#ff5a48","ph":1.65},{"t":"blink","x":516.17,"y":-91.91,"k":"#ff5a48","ph":0.22},{"t":"blink","x":591.39,"y":-66.04,"k":"#ff5a48","ph":5.94},{"t":"ring","x":214,"y":-78,"rx":27,"ry":8.1,"k":"#3fe0ee","ph":214},{"t":"ring","x":470,"y":-58,"rx":20,"ry":6,"k":"#3fe0ee","ph":470}],"fu_mid":[{"t":"blink","x":4.21,"y":-75.9,"k":"#ff5a48","ph":1.89},{"t":"sign","x":27.66,"y":-29.27,"w":8.09,"h":24.28,"k":"#ff4fa6","ph":4.12},{"t":"blink","x":48.96,"y":-55.09,"k":"#ff5a48","ph":5.55},{"t":"sign","x":115.37,"y":-34.98,"w":8.44,"h":16.88,"k":"#3fe0ee","ph":1.91},{"t":"blink","x":181.42,"y":-80.68,"k":"#ff5a48","ph":3.08},{"t":"sign","x":200.65,"y":-35.49,"w":6.86,"h":13.71,"k":"#ff4fa6","ph":4.17},{"t":"blink","x":217.88,"y":-63.44,"k":"#ff5a48","ph":1.31},{"t":"sign","x":286.01,"y":-35.67,"w":8.34,"h":25.03,"k":"#3fe0ee","ph":7.31},{"t":"blink","x":341.73,"y":-67.88,"k":"#ff5a48","ph":1.54},{"t":"sign","x":370.35,"y":-24.88,"w":6.14,"h":12.27,"k":"#3fe0ee","ph":2.11},{"t":"sign","x":464.93,"y":-50.73,"w":7.98,"h":31.91,"k":"#3fe0ee","ph":2.52},{"t":"blink","x":527.16,"y":-76.82,"k":"#ff5a48","ph":0.34},{"t":"sign","x":551.62,"y":-31.24,"w":7.48,"h":14.96,"k":"#ff4fa6","ph":0.59},{"t":"blink","x":621.38,"y":-93.11,"k":"#ff5a48","ph":1.26},{"t":"sign","x":640.47,"y":-27.17,"w":5.73,"h":17.18,"k":"#ff4fa6","ph":6.25}],"fu_domes":[{"t":"sign","x":243.06,"y":-28.68,"w":7.5,"h":22.5,"k":"#ff4fa6","ph":5.38},{"t":"sign","x":521.24,"y":-13.74,"w":6.06,"h":24.25,"k":"#ffb45e","ph":3.79}],"fu_gozo":[{"t":"blink","x":15.14,"y":-44.8,"k":"#ff5a48","ph":5.3},{"t":"sign","x":238.91,"y":-28.27,"w":6.85,"h":13.7,"k":"#3fe0ee","ph":8.0},{"t":"blink","x":499.66,"y":-78.8,"k":"#ff5a48","ph":1.24},{"t":"sign","x":521.32,"y":-27.44,"w":5.46,"h":21.85,"k":"#3fe0ee","ph":1.09},{"t":"blink","x":611.55,"y":-60.8,"k":"#ff5a48","ph":3.93}],"fu_street":[{"t":"lamp","x":184.58,"y":-12.07,"s":4.55,"k":"#ffb45e"},{"t":"lamp","x":211.26,"y":-16.28,"s":3.85,"k":"#ffb45e"},{"t":"lamp","x":296.58,"y":-9.98,"s":4.55,"k":"#ffb45e"},{"t":"lamp","x":323.92,"y":-12.27,"s":4.2,"k":"#ffb45e"},{"t":"lamp","x":563.92,"y":-10.3,"s":4.2,"k":"#ffb45e"},{"t":"lamp","x":598.58,"y":-14.78,"s":4.55,"k":"#ffb45e"},{"t":"sign","x":254.3,"y":-42.28,"w":4.6,"h":14,"k":"#ff4fa6","ph":0.18},{"t":"sign","x":384.3,"y":-35.28,"w":4.6,"h":14,"k":"#ff4fa6","ph":5.43},{"t":"sign","x":624.3,"y":-35.67,"w":4.6,"h":14,"k":"#ff4fa6","ph":8.22}],"fu_near":[{"t":"sign","x":33.71,"y":-13,"w":6,"h":14,"k":"#ff4fa6","ph":7.13},{"t":"sign","x":278.69,"y":-13,"w":6,"h":14,"k":"#3fe0ee","ph":5.18},{"t":"sign","x":555.46,"y":-13,"w":6,"h":14,"k":"#ff4fa6","ph":6.61}],"fu_frame":[{"t":"lamp","x":40.48,"y":29.12,"s":5.7,"k":"#3fe0ee"},{"t":"lamp","x":150.49,"y":30.58,"s":5.7,"k":"#ffb45e"},{"t":"lamp","x":261.03,"y":34.91,"s":5.7,"k":"#ff4fa6"},{"t":"lamp","x":357.65,"y":35.41,"s":5.7,"k":"#3fe0ee"},{"t":"lamp","x":447.85,"y":26.47,"s":5.7,"k":"#ffb45e"},{"t":"lamp","x":559.27,"y":28.52,"s":5.7,"k":"#ff4fa6"}],"sg_fort":[{"t":"flag","x":328,"y":-99,"s":17,"k":"#d8321e"},{"t":"fire","x":548,"y":-10.65,"s":5}],"sg_pavilion":[{"t":"flag","x":16.25,"y":-30.5,"s":4.42,"k":"#d8321e"},{"t":"flag","x":62.83,"y":-25.31,"s":3.94,"k":"#d8321e"},{"t":"flag","x":129.52,"y":-39.82,"s":5.71,"k":"#d8321e"},{"t":"flag","x":170.55,"y":-37.77,"s":4.44,"k":"#d8321e"},{"t":"flag","x":211.17,"y":-28.41,"s":4.28,"k":"#d8321e"},{"t":"flag","x":408.59,"y":-39.59,"s":5.56,"k":"#d8321e"},{"t":"flag","x":465.98,"y":-26.93,"s":4.26,"k":"#d8321e"},{"t":"flag","x":502.75,"y":-35.18,"s":5.14,"k":"#d8321e"},{"t":"flag","x":558.16,"y":-37.31,"s":4.75,"k":"#d8321e"},{"t":"flag","x":611.76,"y":-26.78,"s":4.17,"k":"#d8321e"},{"t":"flag","x":272,"y":-43.25,"s":11.34,"k":"#d8321e"},{"t":"flag","x":372,"y":-43.25,"s":11.34,"k":"#d8321e"},{"t":"flag","x":322,"y":-85,"s":21.84,"k":"#d8321e"},{"t":"key","x":138.87,"y":-38.97,"s":11.16,"k":"#dca53f","m":1},{"t":"flag","x":118,"y":-88.57,"s":8.06,"k":"#d8321e"},{"t":"flag","x":30,"y":-29.04,"s":5.81,"k":"#d8321e"},{"t":"flag","x":226,"y":-25.96,"s":6.22,"k":"#d8321e"},{"t":"flag","x":420,"y":-27.42,"s":5.71,"k":"#d8321e"},{"t":"flag","x":470,"y":-17.94,"s":4.82,"k":"#d8321e"},{"t":"flag","x":610,"y":-19.72,"s":5.06,"k":"#d8321e"}],"sg_city":[{"t":"smoke","x":241,"y":-110,"s":18,"k":"#4a2430","a":0.6},{"t":"fire","x":238,"y":-104,"s":15},{"t":"smoke","x":495,"y":-54,"s":15.6,"k":"#4a2430","a":0.6},{"t":"fire","x":492,"y":-48,"s":13},{"t":"smoke","x":63,"y":-50,"s":10.8,"k":"#4a2430","a":0.6},{"t":"fire","x":60,"y":-44,"s":9},{"t":"smoke","x":357,"y":-46,"s":13.2,"k":"#4a2430","a":0.6},{"t":"fire","x":354,"y":-40,"s":11},{"t":"smoke","x":591,"y":-42,"s":10.8,"k":"#4a2430","a":0.6},{"t":"fire","x":588,"y":-36,"s":9}],"sg_port":[{"t":"key","x":267.6,"y":-15.84,"s":5.76,"k":"#d9a441"},{"t":"key","x":178,"y":-13.8,"s":3.2,"k":"#d9a441"},{"t":"key","x":535.7,"y":-14.88,"s":4.32,"k":"#d9a441"},{"t":"flag","x":96,"y":-115.44,"s":9,"k":"#d8321e"},{"t":"lamp","x":96,"y":-63.64,"s":9,"k":"#ffb45a"},{"t":"flag","x":416,"y":-115.44,"s":9,"k":"#d8321e"},{"t":"lamp","x":416,"y":-63.64,"s":9,"k":"#ffb45a"}],"sg_far":[{"t":"key","x":279.5,"y":-34,"s":9.36,"k":"#dca53f","m":1},{"t":"flag","x":262,"y":-75.6,"s":6.76,"k":"#d8321e"},{"t":"key","x":334.12,"y":-26,"s":7.92,"k":"#dca53f","m":1},{"t":"flag","x":322,"y":-61.2,"s":5.72,"k":"#d8321e"},{"t":"key","x":609.52,"y":-37,"s":10.44,"k":"#dca53f","m":1},{"t":"flag","x":590,"y":-83.4,"s":7.54,"k":"#d8321e"},{"t":"smoke","x":40,"y":-34,"s":14.08,"k":"#94655c","a":0.55},{"t":"smoke","x":170,"y":-38,"s":15.07,"k":"#94655c","a":0.55},{"t":"smoke","x":300,"y":-20,"s":13.68,"k":"#94655c","a":0.55},{"t":"smoke","x":450,"y":-32,"s":16.44,"k":"#94655c","a":0.55},{"t":"smoke","x":560,"y":-36,"s":14.91,"k":"#94655c","a":0.55}],"sg_sea":[{"t":"flag","x":432,"y":-94,"s":8,"k":"#d8321e"},{"t":"key","x":63,"y":-11.2,"s":4.8,"k":"#d9a441"},{"t":"key","x":180.7,"y":-11.48,"s":2.72,"k":"#d9a441"},{"t":"key","x":584.8,"y":-7.32,"s":4.48,"k":"#d9a441"},{"t":"flash","x":350,"y":-30,"s":8,"ph":0},{"t":"flash","x":404,"y":-40,"s":8,"ph":2.3},{"t":"flash","x":500,"y":-30,"s":8,"ph":4.6},{"t":"smoke","x":470,"y":-40,"s":13,"k":"#74404a","a":0.6}],"sg_camp":[{"t":"key","x":194.91,"y":-51.95,"s":13.32,"k":"#dca53f","m":1},{"t":"flag","x":170,"y":-111.15,"s":9.62,"k":"#d8321e"},{"t":"key","x":515.07,"y":-36.44,"s":11.16,"k":"#dca53f","m":1},{"t":"flag","x":498,"y":-86.04,"s":8.06,"k":"#d8321e"},{"t":"flag","x":40.15,"y":-38.53,"s":6.28,"k":"#d8321e"},{"t":"flag","x":114.96,"y":-28.73,"s":5.4,"k":"#d8321e"},{"t":"flag","x":209.2,"y":-32.03,"s":6.89,"k":"#d8321e"},{"t":"flag","x":274.36,"y":-35.71,"s":6.05,"k":"#d8321e"},{"t":"flag","x":345.98,"y":-27.12,"s":5.95,"k":"#d8321e"},{"t":"flag","x":428.79,"y":-27.57,"s":5.03,"k":"#d8321e"},{"t":"flag","x":543.85,"y":-33.81,"s":5.09,"k":"#d8321e"},{"t":"flag","x":582.31,"y":-34.99,"s":7.34,"k":"#d8321e"},{"t":"fire","x":60,"y":-4.52,"s":5},{"t":"smoke","x":60,"y":-11.52,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":236,"y":-3.64,"s":6},{"t":"smoke","x":236,"y":-10.64,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":352,"y":-2.56,"s":5},{"t":"smoke","x":352,"y":-9.56,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":450,"y":-4.72,"s":6},{"t":"smoke","x":450,"y":-11.72,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":560,"y":-13.03,"s":5},{"t":"smoke","x":560,"y":-20.03,"s":8,"k":"#7a4a48","a":0.5}],"sg_towers":[{"t":"key","x":202.99,"y":-63.95,"s":17.64,"k":"#dca53f","m":1},{"t":"flag","x":170,"y":-142.35,"s":12.74,"k":"#d8321e"},{"t":"key","x":521.13,"y":-47.44,"s":15.12,"k":"#dca53f","m":1},{"t":"flag","x":498,"y":-114.64,"s":10.92,"k":"#d8321e"},{"t":"key","x":361.56,"y":-39.45,"s":12.6,"k":"#dca53f","m":1},{"t":"flag","x":338,"y":-95.45,"s":9.1,"k":"#d8321e"},{"t":"flag","x":17.78,"y":-36.13,"s":6.91,"k":"#d8321e"},{"t":"flag","x":111.18,"y":-37.75,"s":6.62,"k":"#d8321e"},{"t":"flag","x":238.22,"y":-32.51,"s":6.33,"k":"#d8321e"},{"t":"flag","x":289.09,"y":-37.57,"s":6.21,"k":"#d8321e"},{"t":"flag","x":351.72,"y":-27.35,"s":5.78,"k":"#d8321e"},{"t":"flag","x":441.4,"y":-30.75,"s":5.42,"k":"#d8321e"},{"t":"flag","x":524.18,"y":-42.25,"s":7.13,"k":"#d8321e"},{"t":"flag","x":585.25,"y":-25.61,"s":5.76,"k":"#d8321e"},{"t":"fire","x":60,"y":-4.52,"s":5},{"t":"smoke","x":60,"y":-11.52,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":236,"y":-3.64,"s":6},{"t":"smoke","x":236,"y":-10.64,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":352,"y":-2.56,"s":5},{"t":"smoke","x":352,"y":-9.56,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":450,"y":-4.72,"s":6},{"t":"smoke","x":450,"y":-11.72,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":560,"y":-13.03,"s":5},{"t":"smoke","x":560,"y":-20.03,"s":8,"k":"#7a4a48","a":0.5}],"sg_tents":[{"t":"key","x":194.91,"y":-51.95,"s":13.32,"k":"#dca53f","m":1},{"t":"flag","x":170,"y":-111.15,"s":9.62,"k":"#d8321e"},{"t":"key","x":515.07,"y":-36.44,"s":11.16,"k":"#dca53f","m":1},{"t":"flag","x":498,"y":-86.04,"s":8.06,"k":"#d8321e"},{"t":"flag","x":13.32,"y":-33.02,"s":5.94,"k":"#d8321e"},{"t":"flag","x":65.05,"y":-29.45,"s":6.84,"k":"#d8321e"},{"t":"flag","x":97.34,"y":-30.2,"s":5.51,"k":"#d8321e"},{"t":"flag","x":201.24,"y":-25.29,"s":5.92,"k":"#d8321e"},{"t":"flag","x":236.14,"y":-29.89,"s":6.19,"k":"#d8321e"},{"t":"flag","x":231.75,"y":-23.89,"s":4.96,"k":"#d8321e"},{"t":"flag","x":265.56,"y":-26.22,"s":4.63,"k":"#d8321e"},{"t":"flag","x":327.67,"y":-33.05,"s":6.78,"k":"#d8321e"},{"t":"flag","x":360.08,"y":-28.86,"s":5.86,"k":"#d8321e"},{"t":"flag","x":400.77,"y":-41.52,"s":7.25,"k":"#d8321e"},{"t":"flag","x":453.83,"y":-37.42,"s":7.5,"k":"#d8321e"},{"t":"flag","x":541.39,"y":-34.45,"s":5.19,"k":"#d8321e"},{"t":"flag","x":532.76,"y":-39.1,"s":6.17,"k":"#d8321e"},{"t":"flag","x":581.53,"y":-30.25,"s":6.6,"k":"#d8321e"},{"t":"flag","x":620.48,"y":-31.18,"s":6.16,"k":"#d8321e"},{"t":"fire","x":60,"y":-4.52,"s":5},{"t":"smoke","x":60,"y":-11.52,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":236,"y":-3.64,"s":6},{"t":"smoke","x":236,"y":-10.64,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":352,"y":-2.56,"s":5},{"t":"smoke","x":352,"y":-9.56,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":450,"y":-4.72,"s":6},{"t":"smoke","x":450,"y":-11.72,"s":8,"k":"#7a4a48","a":0.5},{"t":"fire","x":560,"y":-13.03,"s":5},{"t":"smoke","x":560,"y":-20.03,"s":8,"k":"#7a4a48","a":0.5}],"sg_near":[{"t":"fire","x":37.57,"y":-40,"s":7.5},{"t":"fire","x":129,"y":-40,"s":7.5},{"t":"fire","x":220.43,"y":-40,"s":7.5},{"t":"fire","x":311.86,"y":-40,"s":7.5},{"t":"fire","x":403.29,"y":-40,"s":7.5},{"t":"fire","x":494.71,"y":-40,"s":7.5},{"t":"fire","x":586.14,"y":-40,"s":7.5}],"sg_frame":[{"t":"lamp","x":74,"y":26.5,"s":6,"k":"#e86a2c"},{"t":"lamp","x":114,"y":33.5,"s":6,"k":"#e86a2c"},{"t":"lamp","x":288,"y":29.5,"s":6,"k":"#e86a2c"},{"t":"lamp","x":328,"y":36.5,"s":6,"k":"#e86a2c"},{"t":"lamp","x":502,"y":32.5,"s":6,"k":"#e86a2c"},{"t":"lamp","x":542,"y":39.5,"s":6,"k":"#e86a2c"}]};

  // ------------------------------------------------------------------ skies (static canvas, half resolution; K = px per unit there)
  // painted clouds: layered noise in a small picture, lit from the sun's side, stretched over the sky
  // o = {y0, y1 (units), cov 0..1, sx, sy (size of the billows, units), dark, lit, a, wisp}
  function cloudField(S, o) {
    var w = 440, uw = S.WU / w, h = max(8, round((o.y1 - o.y0) / uw)), cv = mk(w, h), x = c2d(cv), im, d, i, j, k, s0 = floor(R() * 9999); if (!x) return;
    function vn(a, b, z) { var m = floor(a), n = floor(b), u = a - m, v = b - n; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); m += z * 57; return lerp(lerp(hash(m, n + s0), hash(m + 1, n + s0), u), lerp(hash(m, n + 1 + s0), hash(m + 1, n + 1 + s0), u), v); }
    function den(X, Y) { var q = vn(X, Y, 1) * 0.5 + vn(X * 2.1, Y * 2.1, 2) * 0.27 + vn(X * 4.3, Y * 4.3, 3) * 0.15 + vn(X * 8.7, Y * 8.7, 4) * 0.08; if (!o.wisp) q += 0.1 * (0.5 - abs(vn(X * 1.7, Y * 1.7, 5) - 0.5) * 2); return q; }
    im = x.createImageData(w, h); d = im.data; var D = col(o.dark), Lc = col(o.lit), lx = (S.sx / uw), ly = (S.sy - o.y0) / uw;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      var X = i * uw / o.sx, Y = j * uw / o.sy, f = j / h, edge = min(1, f * 5) * min(1, (1 - f) * 4), th = 1 - o.cov, q = den(X, Y), al = clamp((q * (0.7 + 0.3 * edge) - th) * 26, 0, 1); if (al <= 0.004) continue;
      var dx = lx - i, dy = ly - j, dl = sqrt(dx * dx + dy * dy) || 1, q2 = den(X + dx / dl * 0.22, Y + dy / dl * 0.22 - 0.1), li = clamp(0.54 + (q - q2) * 2.7 + max(0, 1 - dl / 170) * 0.35 - clamp((q - th) * 1.1, 0, 0.3), 0, 1); li = floor(li * 3.999 + (hash(i >> 1, j) - 0.5) * 0.5); li = clamp(li, 0, 3) / 3; al *= o.a; k = (j * w + i) * 4;
      d[k] = lerp(D[0], Lc[0], li); d[k + 1] = lerp(D[1], Lc[1], li); d[k + 2] = lerp(D[2], Lc[2], li); d[k + 3] = al * 255;
    }
    x.putImageData(im, 0, 0); c.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in c) c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, o.y0, S.WU, o.y1 - o.y0); free(cv);
  }
  function skyBase(S, P, k1) {
    var q = planes(c.createLinearGradient(0, 0, 0, S.hzU + 6), [0, P.skyTop, 0.45, mix(P.skyTop, P.skyBottom, k1 || 0.42), 0.8, P.skyBottom, 1, mix(P.skyBottom, P.sun, 0.35)], 9); c.fillStyle = q; c.fillRect(0, 0, S.WU, S.HU);
  }
  function rgl(x, y, r0, r, k, a, m) { var q = planes(c.createRadialGradient(x, y, r0, x, y, r), [0, rgba(k, a), m || 0.4, rgba(k, a * 0.32), 1, rgba(k, 0)], 7); c.fillStyle = q; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
  function shafts(x, y, n, a0, a1, len, k, a) { c.save(); c.globalCompositeOperation = 'lighter'; for (var i = 0; i < n; i++) { var b = lerp(a0, a1, (i + R() * 0.7) / n), w = 0.012 + R() * 0.03, q = c.createRadialGradient(x, y, 0, x, y, len); q.addColorStop(0, rgba(k, a * (0.5 + R() * 0.5))); q.addColorStop(1, rgba(k, 0)); c.fillStyle = q; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(b - w) * len, y + sin(b - w) * len); c.lineTo(x + cos(b + w) * len, y + sin(b + w) * len); c.fill(); } c.restore(); }
  var SKY = {
    assedio: function (S, P, n) {
      var i, W = S.WU, h = S.hzU, sx = S.sx, sy = S.sy; skyBase(S, P);
      if (n === 63 || n === 65) { rgl(W * 0.3, h + 10, 0, W * 0.5, '#e0301c', n === 63 ? 0.5 : 0.3); }
      rgl(sx, sy, 4, 150, P.sun, 0.75, 0.3); rgl(sx, sy, 2, 60, '#fff3cf', 0.7);
      cloudField(S, { y0: -6, y1: h * 0.55, cov: 0.5, sx: 74, sy: 15, dark: mix(P.cloudDark, P.skyTop, 0.45), lit: P.cloud, a: 0.5, wisp: 1 });
      cloudField(S, { y0: h * 0.16, y1: h * 0.98, cov: n === 63 || n === 65 ? 0.56 : 0.51, sx: 58, sy: 24, dark: P.cloudDark, lit: mix(P.cloud, P.sun, 0.35), a: 0.92 });
      shafts(sx, sy, 9, PI * 0.56, PI * 1.12, 230, P.sun, 0.2);
    },
    futuro: function (S, P, n) {
      var i, j, x, y, W = S.WU, h = S.hzU, a; skyBase(S, P, 0.3); rgl(W * 0.4, h + 8, 0, W * 0.55, '#ffc07a', 0.5); rgl(W * 0.9, h, 0, W * 0.3, '#ff4fb0', 0.16);
      for (i = 0; i < 190; i++) { x = R() * W; y = R() * R() * h * 0.95; a = R(); r_(x, y, a > 0.94 ? 0.9 : 0.45, a > 0.94 ? 0.9 : 0.45, rgba(a > 0.7 ? '#bfe9ff' : a > 0.5 ? '#ffd7f2' : '#ffffff', 0.25 + R() * 0.7)); }
      c.save(); c.translate(W * 0.36, h * 0.34); c.rotate(-0.42); for (i = 0; i < 26; i++) { x = (R() - 0.5) * W * 0.9; y = (R() - 0.5) * 22; rgl(x, y, 0, 12 + R() * 22, R() < 0.6 ? '#3f8f94' : '#c0705c', 0.09, 0.5); } c.restore();
      var q;
      cloudField(S, { y0: h * 0.12, y1: h * 1.0, cov: 0.5, sx: 84, sy: 18, dark: P.cloudDark, lit: P.cloud, a: 0.86, wisp: 1 });
      // broken moon with an orbital ring
      x = S.sx; y = S.sy; rgl(x, y, 10, 85, '#ffdcae', 0.34); c.save(); c.translate(x, y); c.rotate(-0.3); c.strokeStyle = 'rgba(140,235,255,0.55)'; c.lineWidth = 0.8; c.beginPath(); c.ellipse(0, 0, 44, 10, 0, PI, TAU); c.stroke(); c.lineWidth = 2.2; c.strokeStyle = 'rgba(140,235,255,0.16)'; c.stroke(); c.restore();
      q = c.createRadialGradient(x + 8, y - 8, 2, x, y, 25); planes(q, [0, '#fff0d2', 0.6, '#e8b98e', 1, '#7c5a62'], 4); c.fillStyle = q; c.beginPath(); c.arc(x, y, 24, 0, TAU); c.fill();
      c.save(); c.beginPath(); c.arc(x, y, 24, 0, TAU); c.clip(); for (i = 0; i < 15; i++) { a = R() * TAU; j = sqrt(R()) * 22; var cr = 1 + R() * 4; ci(x + cos(a) * j, y + sin(a) * j, cr, 'rgba(120,70,70,0.34)'); ci(x + cos(a) * j - cr * 0.18, y + sin(a) * j + cr * 0.18, cr * 0.8, 'rgba(240,232,255,0.22)'); } c.restore();
      c.save(); c.translate(x, y); c.rotate(-0.3); c.strokeStyle = '#a8f2ff'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(0, 0, 44, 10, 0, 0, PI); c.stroke(); c.lineWidth = 3; c.strokeStyle = 'rgba(140,235,255,0.2)'; c.stroke(); for (i = 0; i < 9; i++) { a = PI * (i + 0.5) / 9; r_(cos(a) * 44 - 1, sin(a) * 10 - 0.8, 2, 1.6, '#eaffff'); } c.restore();
    },
    orologio: function (S, P, n) {
      var i, W = S.WU, h = S.hzU, x = S.dx, y = S.dy, r = S.dr, hot = n === 75 ? '#ff7a2e' : n === 74 ? '#b9c4ff' : '#ffcf7a', a, k, q;
      q = c.createRadialGradient(x, y, r * 0.4, x, y, max(W, h) * 0.85); planes(q, [0, mix(P.skyBottom, hot, 0.45), 0.3, P.skyBottom, 0.6, mix(P.skyTop, P.skyBottom, 0.32), 1, P.skyTop], 9); c.fillStyle = q; c.fillRect(0, 0, W, S.HU);
      for (i = 0; i < 120; i++) { k = R(); r_(R() * W, R() * h, 0.35 + k * 0.5, 0.35 + k * 0.5, rgba('#ffe9b8', 0.12 + R() * 0.4)); }
      rgl(x, y, r * 0.5, r * 2.3, hot, 0.62, 0.35);
      cloudField(S, n === 73 ? { y0: h * 0.2, y1: h, cov: 0.5, sx: 90, sy: 16, dark: mix(P.cloudDark, '#c98a3a', 0.6), lit: P.cloud, a: 0.7, wisp: 1 } : { y0: h * 0.1, y1: h * 1.02, cov: 0.46, sx: 66, sy: 26, dark: P.cloudDark, lit: P.cloud, a: 0.4 });
      // ghost gear train engraved in the dark
      c.save(); for (i = 0; i < 9; i++) { a = 14 + R() * 38; c.save(); c.translate(R() * W, R() * h * 0.95); c.rotate(R()); c.globalAlpha = 0.1; c.strokeStyle = hot; c.lineWidth = 0.7; c.beginPath(); gearPath(c, a, floor(a * 0.8), a * 0.09); c.stroke(); c.beginPath(); c.arc(0, 0, a * 0.7, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, a * 0.2, 0, TAU); c.stroke(); c.restore(); } c.restore();
      if (n !== 75) {
        c.save(); c.translate(x, y); dialPaint(c, r, n === 74 ? '#dfe4ff' : '#ffedbb', n === 74 ? '#2a2c55' : '#5a3410', n === 74 ? '#7d86b8' : '#c08a34');
        if (n === 74) { c.strokeStyle = 'rgba(30,30,70,0.8)'; for (i = 0; i < 9; i++) { a = R() * TAU; q = 0; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-6, 4); for (k = 1; k < 7; k++) { a += (R() - 0.5) * 0.7; c.lineTo(-6 + cos(a) * r * k / 6, 4 + sin(a) * r * k / 6); } c.stroke(); } }
        c.restore();
        c.save(); c.globalCompositeOperation = 'lighter'; rgl(x, y, 0, r * 1.05, hot, 0.26, 0.6); c.restore();
      }
      shafts(x, y, 13, PI * 0.08, PI * 0.92, 270, hot, n === 74 ? 0.13 : 0.2);
    }
  };

  // ------------------------------------------------------------------ parallax layers. {f: speed, off: line below the horizon, up: height (u), q: resolution, ha: haze, paint}
  var LAY = {
    assedio: function (S, P, n) {
      var fire = n === 63 || n === 65, sea = P.sea || '#2c7f8c', st = P.far, md = P.mid;
      return [
        { f: 0.035, off: 2, up: 74, q: 0.55, ha: 0.62, paint: function () {
          ridge(-9, 9, 150, shade(st, -0.12), 1.3); var i, x = LW * 0.12;
          wall(x, 0, 74, 17, st, { s: 2.2 }); wall(x + 18, -15, 40, 13, shade(st, 0.06), { s: 2 }); houses(x + 20, x + 56, -27, 4, 12, st); campanile(x + 34, -27, 7, 32, shade(st, 0.08)); domeP(x + 49, -30, 7.5, st);
          houses(x + 80, x + 142, -4, 5, 15, st); domeP(x + 112, -14, 9, shade(st, 0.05)); campanile(x + 96, -10, 6, 27, st);
          wall(LW * 0.68, 0, 58, 14, st, { s: 2.2 }); siegeSil(LW * 0.63, 0, 25, mix(st, '#7a5236', 0.5)); siegeSil(LW * 0.9, 2, 22, mix(st, '#7a5236', 0.5));
          for (i = 0; i < 4; i++) add({ t: 'smoke', x: x + 15 + i * LW * 0.21, y: -18, s: 9 + R() * 7, k: fire ? '#4a3038' : '#8a6f70', a: 0.5 });
          if (fire) for (i = 0; i < 5; i++) add({ t: 'fire', x: x + 8 + i * 28, y: -14 - R() * 10, s: 4 + R() * 3 });
        } },
        { f: 0.08, off: 6, up: 78, q: 0.7, ha: 0.42, paint: function () {
          var i, x; r_(-4, -9, LW + 8, 80, vgrad(-9, 26, mix(sea, P.skyBottom, 0.55), shade(sea, -0.3))); for (i = 0; i < 95; i++) { x = R() * LW; var y = -8 + R() * R() * 26; r_(x, y, 3 + R() * 9, 0.35 + (y + 8) * 0.02, rgba(R() < 0.7 ? mix(P.sun, '#ffffff', 0.4) : shade(sea, -0.5), 0.16 + R() * 0.32)); }
          // the star fort on its rock (Sant'Elmo) with the lighthouse tower
          x = LW * 0.6; pg([x - 62, 4, x - 52, -10, x - 20, -13, x + 40, -12, x + 58, -7, x + 70, 5], shade(P.rock, 0.1)); wall(x - 44, -9, 88, 19, md, { s: 2.8, loops: 1 }); pg([x - 16, -9, x, -33, x + 16, -9], shade(md, 0.16)); pg([x, -33, x + 16, -9, x + 4, -9], shade(md, 0.3)); wall(x - 24, -26, 46, 12, shade(md, 0.06), { s: 2.4 }); wall(x - 6, -36, 11, 21, shade(md, 0.12), { s: 1.9, loops: 1 }); add({ t: 'flag', x: x, y: -66, s: 6, k: '#c94a30' }); r_(x - 0.35, -66, 0.7, 10, '#4a2f1c');
          galley(LW * 0.15, 3, 17, '#5a3a24', '#f0dcb0'); galley(LW * 0.33, -3, 11, '#5a3a24', '#e8d0a0'); if (n === 64 || n === 61) galley(LW * 0.9, 6, 19, '#5a3a24', '#f0dcb0');
          for (i = 0; i < 3; i++) add({ t: 'flash', x: x - 40 + i * 38, y: -20, s: 6, ph: i * 2.3 + R() });
          add({ t: 'smoke', x: x + 24, y: -30, s: 11, k: '#6a5358', a: 0.6 }); if (fire) { add({ t: 'fire', x: x + 22, y: -28, s: 7 }); add({ t: 'fire', x: x - 28, y: -27, s: 5 }); }
          if (n === 64) { c.save(); c.translate(0, 0); for (x = -4; x < LW; x += 5.2) { c.strokeStyle = ((x / 5.2) & 1) ? '#3b3f46' : '#575d66'; c.lineWidth = 1.5; var yy = -2 + 5 * sin(x / LW * TAU * 3); c.beginPath(); c.ellipse(x, yy, 3.2, ((x / 5.2) & 1) ? 0.9 : 1.9, 0, 0, TAU); c.stroke(); } c.restore(); }
        } },
        { f: 0.17, off: 14, up: 84, q: 0.85, ha: 0.24, paint: function () {
          var i, x, k = mix(md, '#a8743c', 0.35), y = ridge(-7, 6, 120, k, 3.1); r_(-4, 1, LW + 8, 70, vgrad(1, 30, k, shade(k, -0.35)));
          var T = ['#e8d3a4', '#c9573a', '#d9b25a', '#e6cfa8', '#8f9f6a'], N = n === 62 ? 13 : 7; for (i = 0; i < N; i++) { x = (i + 0.2 + R() * 0.5) * LW / N; tent(x, y(x) + 3 + R() * 6, 9 + R() * 7, T[floor(R() * 5)]); }
          siegeSil(LW * 0.24, y(LW * 0.24) + 4, n === 65 ? 72 : 50, '#7a4f2e'); if (n === 65 || n === 61) siegeSil(LW * 0.78, y(LW * 0.78) + 6, n === 65 ? 62 : 44, '#7a4f2e');
          catapult(LW * 0.44, y(LW * 0.44) + 5, 11, '#80542f'); catapult(LW * 0.92, y(LW * 0.92) + 5, 9, '#80542f');
          for (i = 0; i < 40; i++) { x = R() * LW; r_(x, y(x) + 2 + R() * 14, 1 + R() * 3, 0.6, rgba(R() < 0.5 ? '#fff0c0' : '#4a2a14', 0.25)); }
          for (i = 0; i < 3; i++) { x = (i + 0.5) * LW / 3; add({ t: 'fire', x: x, y: y(x) + 3, s: 4.5 }); add({ t: 'smoke', x: x, y: y(x), s: 6, k: '#5a4a4c', a: 0.45 }); }
        } },
        { f: 0.34, off: 30, up: 70, q: 1, ha: 0.08, paint: function () {
          var i, x, w, k = mix(P.rock, '#8a5a34', 0.3); r_(-4, -3, LW + 8, 80, vgrad(-3, 30, k, shade(k, -0.5)));
          for (x = 0, i = 0; x < LW; i++) { w = 42 + R() * 34; if (i % 3 === 1) { for (var j = 0; j < w / 4; j++) { var h = 15 + R() * 5; pg([x + j * 4, 2, x + j * 4, -h, x + j * 4 + 1.8, -h - 4, x + j * 4 + 3.6, -h, x + j * 4 + 3.6, 2], j & 1 ? '#5e3c22' : '#6f4829'); r_(x + j * 4 + 2.6, -h, 0.9, h, 'rgba(255,214,150,0.18)'); } r_(x, -10, w, 1.5, '#3f2716'); r_(x, -10.4, w, 0.5, 'rgba(255,214,150,0.4)'); }
            else if (i % 3 === 2) { for (j = 0; j < 4; j++) gabion(x + 5 + j * 10.5, 0, 9, 14 + (j & 1) * 1.5); gabion(x + 11, -14, 9, 12); }
            else { wall(x + 2, 2, w - 6, 21 + R() * 8, mix(P.rock, md, 0.5), { s: 4.4, loops: 1 }); } x += w; }
          for (i = 0; i < 4; i++) { x = (i + 0.4) * LW / 4; ln([x, -16, x + 1, -38], 1.3, '#3a2415'); r_(x - 1.6, -41, 5, 3.6, '#2a1c14'); add({ t: 'fire', x: x + 1, y: -41, s: 6.5 }); }
        } }
      ];
    },
    futuro: function (S, P, n) {
      var fa = P.far, md = P.mid;
      return [
        { f: 0.03, off: 2, up: 122, q: 0.55, ha: 0.6, paint: function () {
          var x = -6, i; while (x < LW + 4) { var w = 7 + R() * 13; tower3(x, 4, w, 24 + R() * R() * 84, mix(fa, '#4a5a66', R() * 0.5), { dens: 0.1 }); x += w * (0.7 + R() * 0.6); }
          c.strokeStyle = 'rgba(150,230,255,0.35)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(0, -46); for (i = 0; i <= 60; i++) c.lineTo(LW * i / 60, -46 - 14 * sin(i / 60 * TAU)); c.stroke(); drift(-10, 16, 170, mix(P.ground, P.skyBottom, 0.35), 2.2);
        } },
        { f: 0.075, off: 7, up: 128, q: 0.7, ha: 0.36, paint: function () {
          var x = 0, i, w; r_(-4, 0, LW + 8, 80, shade(md, -0.2));
          while (x < LW - 6) { w = 11 + R() * 14; tower3(x, 4, w, 30 + R() * 62, mix(md, fa, 0.45), { dens: 0.16, neon: R() < 0.3, ring: R() < 0.35 }); x += w * (0.95 + R() * 0.7); }
          // floating limestone isle with a dome on it (Gozo travels)
          x = LW * 0.34; var yy = -84, r = n === 69 ? 27 : 17; pg([x - r * 1.5, yy, x + r * 1.5, yy, x + r * 0.9, yy + r * 0.5, x + r * 0.2, yy + r * 1.15, x - r * 0.5, yy + r * 0.62], '#8a7a8e'); pg([x + r * 0.2, yy, x + r * 1.5, yy, x + r * 0.9, yy + r * 0.5, x + r * 0.2, yy + r * 1.15], '#b09aa2'); for (i = 0; i < 6; i++) r_(x - r * 1.2 + i * r * 0.4, yy + 2 + R() * 4, r * 0.3, 0.7, 'rgba(40,20,60,0.4)');
          glassDome(x, yy, r * 1.2, '#cdb9a0', n === 68 ? '#6dff9a' : '#6ff0ff', function () { houses(x - r * 0.9, x + r * 0.8, yy, r * 0.16, r * 0.4, '#d8bf98', 0.7); domeP(x, yy - r * 0.12, r * 0.32, '#e8cfa4'); }); r_(x - r * 0.2, yy + r * 1.15, 0.8, 3, '#35e6ff'); add({ t: 'beam', x: x, y: yy + r * 1.15, k: '#6ff0ff', s: 38 }); drift(-8, 22, 190, mix(P.ground, P.far, 0.2), 4.6); add({ t: 'fall', x: x - r * 0.9, y: yy + r * 0.45, h: 62 });
        } },
        { f: 0.16, off: 14, up: 122, q: 0.85, ha: 0.16, paint: function () {
          var i, x, w, h, yy, k = mix(md, '#123640', 0.3); r_(-4, 0, LW + 8, 80, vgrad(0, 34, shade(k, 0.02), shade(k, -0.5)));
          if (n === 68 || n === 69) { for (i = 0; i < 3; i++) { x = (i + 0.5) * LW / 3; w = 40 + R() * 14; glassDome(x, 2, w, k, n === 68 ? '#59ff9a' : '#7fe8ff', function () { for (var j = 0; j < 12; j++) { var xx = x - w * 0.85 + j * w * 0.155, hh = 10 + R() * 18; ln([xx, 2, xx, -hh], 1, '#1c4a38'); ci(xx, -hh, 4 + R() * 4, R() < 0.5 ? '#2f9a5a' : '#46c06a'); ci(xx + 2, -hh - 2, 2.4, '#9affa8'); } if (n === 69) { houses(x - w * 0.6, x + w * 0.6, 2, 7, 20, '#caa878', 0.6); campanile(x - w * 0.18, 0, 7, 30, '#d8bb88'); domeP(x + w * 0.16, -12, 8, '#e0c08a'); } r_(x - w, -1, w * 2, 3, '#ff5fc0'); }); } }
          else {
            x = 4; i = 0; while (x < LW - 24) { w = 20 + R() * 16; h = 32 + R() * 46; var nn = tower3(x, 4, w, h, k, { dens: 0.22, neon: i % 2 === 0, ring: i % 3 === 2 }); for (var j = 0; j < 3; j++) if (R() < 0.7) gallarija(x + 3 + R() * (w - 13), -8 - j * 13, 9, 7.5, '#8f86b0', nn); if (i % 2 === 0) holoSign(x + w * 0.5 + (R() - 0.5) * 6, -h * 0.62, ['PASTIZZI', 'CAFÉ', 'MALTA', 'STUFATO', 'MAGNETE'][floor(i / 2) % 5], 5.6, nn, i % 4 === 0); x += w + 8 + R() * 22; i++; }
            // a church keeps standing between the towers, its edges in neon
            x = LW * 0.72; r_(x - 21, -26, 42, 30, '#6a5058'); domeP(x, -24, 14, '#7c5c5c'); campanile(x - 19, 2, 8, 50, '#72555a'); campanile(x + 19, 2, 8, 50, '#82625e'); c.strokeStyle = '#ff4fb0'; c.lineWidth = 0.7; c.beginPath(); c.ellipse(x, -28.8, 14, 14.8, 0, PI, TAU); c.stroke(); c.strokeStyle = 'rgba(255,79,176,0.25)'; c.lineWidth = 2.6; c.stroke(); r_(x - 21, -26.4, 42, 0.8, '#ff4fb0');
          }
          if (n === 70) for (i = 0; i < 4; i++) { x = (i + 0.3) * LW / 4; r_(x - 5, -64, 10, 66, hgrad(x - 5, x + 5, '#344e56', '#c6b89c')); r_(x - 7, -66, 14, 4, '#f0dcb8'); r_(x - 5, -44, 10, 1.4, '#ff8a3d'); add({ t: 'smoke', x: x, y: -66, s: 9, k: '#d8c8f0', a: 0.5 }); }
          if (n === 67) { c.save(); for (j = 0; j < 2; j++) { yy = -44 - j * 24; c.lineWidth = 6; c.strokeStyle = 'rgba(80,60,150,0.55)'; c.beginPath(); for (i = 0; i <= 40; i++) { var X = LW * i / 40, Y = yy + 9 * sin(i / 40 * TAU * (j + 1)); if (i) c.lineTo(X, Y); else c.moveTo(X, Y); } c.stroke(); c.lineWidth = 0.9; c.strokeStyle = j ? '#ff3fb4' : '#35e6ff'; c.stroke(); } c.restore(); }
          drift(-6, 24, 150, mix(P.ground, '#8a5238', 0.25), 1.4);
        } },
        { f: 0.34, off: 30, up: 66, q: 1, ha: 0.03, paint: function () {
          var i, x, w, h, k = mix(P.rock, '#0c2a34', 0.35); r_(-4, -4, LW + 8, 90, vgrad(-4, 36, k, '#0a1a24')); 
          for (x = 0, i = 0; x < LW - 10; i++) { w = 26 + R() * 26; h = 10 + R() * 16; r_(x, -h - 4, w, h + 4, hgrad(x, x + w, shade(k, 0.02), shade(k, 0.14))); r_(x - 1, -h - 5, w + 2, 1.8, shade(k, 0.26)); for (var j = 0; j < w / 8 - 0.6; j++) { r_(x + 3 + j * 8, -h, 5, 6, R() < 0.55 ? rgba(['#ffcf8a', '#ff9ad8', '#9ff0ff'][floor(R() * 3)], 0.8) : shade(k, -0.4)); r_(x + 5.2 + j * 8, -h, 0.5, 6, shade(k, -0.2)); }
            if (i % 3 === 0) { ln([x + w * 0.5, -h - 5, x + w * 0.5, -h - 20], 1.2, '#28444e'); for (j = 0; j < 3; j++) { pg([x + w * 0.5 - 11 + j * 8, -h - 18 - j * 2, x + w * 0.5 - 4 + j * 8, -h - 21 - j * 2, x + w * 0.5 - 2 + j * 8, -h - 17 - j * 2, x + w * 0.5 - 9 + j * 8, -h - 14 - j * 2], j & 1 ? '#1f5a78' : '#2f7f98'); } }
            else if (i % 3 === 1) { r_(x + 4, -h - 13, 8, 8, '#4c5c60'); r_(x + 14, -h - 10, 6, 5, '#28444e'); add({ t: 'blink', x: x + 8, y: -h - 14, k: '#8dff6a', ph: i }); add({ t: 'smoke', x: x + 17, y: -h - 10, s: 4.5, k: '#a89ad8', a: 0.35 }); }
            else { for (j = 0; j < 5; j++) { ln([x + 4 + j * 4, -h - 5, x + 4 + j * 4, -h - 11 - R() * 5], 0.7, '#2f7a4a'); ci(x + 4 + j * 4, -h - 12 - R() * 4, 2, '#59e07a'); } r_(x + 2, -h - 5.4, 22, 1, '#ff5fd0'); }
            x += w + (R() < 0.3 ? 10 : 1); }
          drift(-3, 17, 120, mix(P.ground, P.rock, 0.22), 3.3);
        } }
      ];
    },
    orologio: function (S, P, n) {
      var fa = P.far, md = P.mid, br = n === 74 ? '#8086b4' : '#c8913a', ir = n === 74 ? '#3c3f66' : n === 75 ? '#5a2440' : '#4a3058', L = [], U = ceil(S.hzU + 26); // U: up to the top edge of the picture and a bit more
      if (n === 73) return [
        { f: 0.04, off: 2, up: 90, q: 0.55, ha: 0.55, paint: function () { var i; ridge(-16, 14, 170, mix(fa, '#d8a050', 0.5), 0.6); hourglassSil(LW * 0.24, -12, 58, '#a87838'); hourglassSil(LW * 0.76, -8, 40, '#a87838'); for (i = 0; i < 3; i++) add({ t: 'gear', x: LW * (0.45 + i * 0.09), y: -9, r: 13 - i * 2, v: i & 1 ? -0.2 : 0.16, k: '#a87838', sp: 6 }); } },
        { f: 0.09, off: 8, up: 80, q: 0.7, ha: 0.34, paint: function () { dunes(-9, 15, 130, mix(md, '#e2a850', 0.62), 1.9); mostaRotunda(LW * 0.55, 6, 24, '#d8a868'); half(LW * 0.13, 6, 34); add({ t: 'fall', x: LW * 0.36, y: -S.hzU - 20, h: S.hzU + 18 }); } },
        { f: 0.18, off: 16, up: 70, q: 0.85, ha: 0.16, paint: function () { dunes(-6, 17, 160, mix(md, '#d89a40', 0.62), 4.2); half(LW * 0.42, 10, 40); column(LW * 0.75, 4, 9, 48, br); column(LW * 0.81, 8, 9, 30, br); } },
        { f: 0.35, off: 32, up: 60, q: 1, ha: 0.03, paint: function () { dunes(-7, 13, 150, mix(P.ground, '#a8702c', 0.5), 2.7); var i, x; for (i = 0; i < 5; i++) { x = R() * LW; c.save(); c.translate(x, -2); c.rotate(-0.5 + R()); r_(-1.5, -20 - R() * 12, 3, 34, '#8a5a24'); r_(0.4, -20, 0.8, 24, '#e8b860'); pg([-4, -20, 0, -33, 4, -20], '#a87030'); c.restore(); } } }
      ];
      L.push({ f: 0.045, off: 6, up: U, q: 0.6, ha: 0.48, paint: function () {
        var i, x; r_(-4, -4, LW + 8, 90, shade(ir, 0.12)); for (i = 0; i < 5; i++) { x = i * LW / 5; column(x, 4, 9, U + 4, mix(ir, fa, 0.5)); if (n === 72) r_(x, -U, LW / 5, U - 176, rgba(mix(ir, fa, 0.45), 0.9)); archRow(x + 4, LW / 5 - 8, 0, 158, mix(ir, fa, 0.45), n !== 72); }
        for (i = 0; i < 7; i++) { x = (i + 0.5) * LW / 7; add({ t: 'gear', x: x, y: -14 - R() * 30, r: 17 + R() * 17, v: (i & 1 ? -1 : 1) * (0.1 + R() * 0.1), k: mix(br, fa, 0.35), sp: 5 + (i % 4) }); }
        if (n === 72) for (i = 0; i < 4; i++) add({ t: 'gear', x: (i + 0.2) * LW / 4, y: -92 - R() * 26, r: 26 + R() * 14, v: (i & 1 ? 1 : -1) * 0.09, k: mix(br, fa, 0.45), sp: 8 }); drift(-3, 10, 160, mix('#c98f4c', fa, 0.35), 1.7);
      } });
      L.push({ f: 0.095, off: 10, up: U, q: 0.75, ha: 0.28, paint: function () {
        var i, x, j; r_(-4, 0, LW + 8, 80, shade(ir, 0.02));
        if (n === 71 || n === 74) { mostaRotunda(LW * 0.3, 2, 44, n === 74 ? '#9aa0c8' : '#cfa468'); houses(LW * 0.46, LW * 0.62, 2, 9, 24, n === 74 ? '#8088b0' : '#b98a52', 0.5); }
        else if (n === 75) { for (i = 0; i < 7; i++) { x = (i + 0.5) * LW / 7; pg([x - 9, 4, x - 3, -40 - R() * 50, x + 2, -34, x + 11, 4], mix('#7a2a16', br, R() * 0.4)); r_(x - 1, -40, 1.2, 40, '#ff8a3d'); } }
        for (i = 0; i < 4; i++) { x = LW * (0.12 + i * 0.25); chain(x, -U, -60 + R() * 26, 2.6, mix(br, ir, 0.4)); add({ t: 'pend', x: x + 26, y: -U, l: U - 58 + R() * 30, ph: R() * 6, k: br, r: 9 }); }
        x = LW * 0.78; for (j = 0; j < 3; j++) column(x + j * 25, 2, 7, 84 - j * 14, mix(ir, br, 0.4)); r_(x - 7, -88, 66, 5, mix(br, ir, 0.3)); r_(x - 7, -88, 66, 1, shade(br, 0.4));
        for (i = 0; i < 4; i++) add({ t: 'gear', x: x - 4 + i * 21, y: -96 + (i & 1) * 9 - 6, r: 13 + (i & 1) * 5, v: (i & 1 ? -0.42 : 0.5), k: br, sp: 5 }); drift(-2, 13, 140, mix('#cf9450', ir, 0.25), 3.9); add({ t: 'fall', x: LW * 0.2, y: -U, h: U - 4 }); add({ t: 'fall', x: LW * 0.68, y: -U, h: U - 6 });
      } });
      L.push({ f: 0.18, off: 18, up: 118, q: 0.9, ha: 0.12, paint: function () {
        var i, x, k = mix(ir, br, 0.18), j; r_(-4, -2, LW + 8, 90, vgrad(-2, 34, k, shade(k, -0.6)));
        for (i = 0; i < 6; i++) { x = (i + 0.3 + R() * 0.3) * LW / 6; add({ t: 'gear', x: x, y: -2 - R() * 14, r: 20 + R() * 16, v: (i & 1 ? -1 : 1) * (0.28 + R() * 0.2), k: mix(br, ir, 0.12), sp: 5 + i % 3 }); }
        for (i = 0; i < 3; i++) { x = (i + 0.72) * LW / 3; column(x, 4, 8, 74 + R() * 28, mix(ir, br, 0.35)); ln([x, -56, x + 22, -74, x + 40, -74], 2.4, mix(ir, br, 0.45)); add({ t: 'pend', x: x + 38, y: -74, l: 54, ph: i * 2, k: br, r: 7 }); }
        for (i = 0; i < 5; i++) { x = (i + R() * 0.7) * LW / 5; pipeRun(x, -6 - R() * 16, 40 + R() * 40, 2.6, '#a8602c'); } drift(1, 13, 120, mix('#c88a48', ir, 0.2), 0.8); add({ t: 'fall', x: LW * 0.46, y: -112, h: 112 });
      } });
      L.push({ f: 0.35, off: 34, up: 62, q: 1, ha: 0.0, paint: function () {
        var i, x, k = shade(mix(ir, '#140a04', 0.4), 0.02), s = LW / floor(LW / 13); r_(-4, -6, LW + 8, 90, vgrad(-6, 30, k, shade(k, -0.65))); for (x = 0; x < LW - 1; x += s) { pg([x + s * 0.12, -5.8, x + s * 0.24, -12, x + s * 0.62, -12, x + s * 0.74, -5.8], shade(k, 0.1)); r_(x + s * 0.24, -12, s * 0.38, 0.9, br); } r_(-4, -6.2, LW + 8, 0.8, br);
        for (i = 0; i < 26; i++) ci((i + 0.5) * LW / 26, 0, 0.9, shade(br, -0.2));
        for (i = 0; i < 4; i++) { x = (i + 0.35) * LW / 4; for (var j = 0; j < 4; j++) { var hh = 7 + R() * 12; r_(x + j * 5, -12 - hh, 3.4, hh, hgrad(x + j * 5, x + j * 5 + 3.4, '#c8b894', '#fff4d8')); add({ t: 'fire', x: x + j * 5 + 1.7, y: -12.6 - hh, s: 2.6 }); } r_(x - 2, -13, 23, 1.6, br); }
        for (i = 0; i < 3; i++) { x = (i + 0.8) * LW / 3; add({ t: 'gear', x: x, y: 4, r: 24 + R() * 7, v: i & 1 ? 0.5 : -0.5, k: mix(br, '#2a1040', 0.35), sp: 6 }); } drift(-5, 9, 110, mix('#b87a44', ir, 0.3), 2.4);
      } });
      return L;
    }
  };
  // what lies below the road level: rock with ledges, a lit city canyon, a shaft full of wheels
  function abyss(S, P, n) {
    var i, j, x, y, a, k, w, h; if (S.th === 'assedio') {
      k = mix(P.rock, '#8a5a34', 0.3); r_(-4, 26, LW + 8, 140, vgrad(26, 150, shade(k, -0.44), shade(k, -0.8))); for (j = 0; j < 9; j++) { y = 14 + j * 14; a = 0.34 - j * 0.03; for (x = -10, i = 0; x < LW + 10; i++) { w = 16 + R() * 34; h = 5 + R() * 9; pg([x, y + R() * 3, x + w * 0.3, y - h * 0.4, x + w, y, x + w * 0.94, y + h, x + w * 0.1, y + h * 1.1], rgba(R() < 0.5 ? shade(k, -0.72) : shade(k, -0.25), a * (0.5 + R() * 0.5))); ln([x, y, x + w * 0.3, y - h * 0.4, x + w, y], 0.5, rgba('#ffd9a0', a * 0.45)); x += w * (0.8 + R() * 0.5); } }
      for (i = 0; i < 26; i++) { x = R() * LW; y = 6 + R() * 60; for (j = -2; j < 3; j++) ln([x, y, x + j * 1.3, y - 3 - R() * 3], 0.5, 'rgba(110,120,60,0.55)'); }
    } else if (S.th === 'futuro') {
      r_(-4, 20, LW + 8, 140, vgrad(20, 150, '#14343c', '#0a1a24')); for (x = -4; x < LW;) { w = 12 + R() * 22; k = mix(mix(P.rock, '#12343e', 0.5), P.ground, R() * 0.16); r_(x, 6 + R() * 16, w, 150, k); var nn = NEON[floor(R() * 5)]; for (j = 0; j < 30; j++) if (R() < 0.75) for (i = 0; i < w / 3 - 1; i++) if (R() < 0.2) r_(x + 1.5 + i * 3, 26 + j * 4, 1.7, 1.4, rgba(R() < 0.6 ? '#ffcf8a' : nn, (0.75 - j * 0.02) * (0.4 + R() * 0.6))); if (R() < 0.6) { y = 32 + R() * 60; r_(x, y, w, 0.9, nn); r_(x - 1, y - 1.4, w + 2, 3.7, rgba(nn, 0.2)); } x += w + 1 + R() * 9; }
      for (i = 0; i < 9; i++) { x = R() * LW; y = 12 + R() * 40; w = 14 + R() * 26; pg([x, y, x + w * 0.4, y - 5, x + w, y + 1, x + w * 0.7, y + 6, x + w * 0.52, y + 60 + R() * 60, x + w * 0.46, y + 7, x + w * 0.2, y + 5], rgba(P.ground, 0.7)); }
    } else if (n === 73) { k = P.ground; r_(-4, 20, LW + 8, 140, vgrad(20, 150, shade(k, -0.25), shade(k, -0.72))); for (i = 0; i < 60; i++) { x = R() * LW; y = 12 + R() * 110; c.strokeStyle = R() < 0.5 ? 'rgba(255,232,170,0.2)' : 'rgba(70,34,8,0.28)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 14, y - 3, x + 30 + R() * 20, y + 1); c.stroke(); }
    } else {
      r_(-4, 16, LW + 8, 140, vgrad(16, 150, '#2c1a40', '#140a26')); rgl(LW * 0.5, 170, 0, 170, n === 75 ? '#ff6a1e' : n === 74 ? '#6a78d8' : '#d98a2e', 0.55, 0.45); k = n === 74 ? '#6a7098' : '#8a5f28'; for (i = 0; i < 15; i++) { c.save(); c.translate((i + R() * 0.6) * LW / 15, 30 + R() * 92); a = 11 + R() * 21; c.rotate(R() * 6); gearPaint(c, a, 10 + floor(a / 2.5), 5 + (i % 3), mix(k, '#1c0e34', 0.25 + R() * 0.4)); c.restore(); }
      for (i = 0; i < 7; i++) chain((i + R() * 0.6) * LW / 7, -2, 70 + R() * 70, 1.9, mix(k, '#1c0e34', 0.2)); for (i = 0; i < 6; i++) { x = (i + R() * 0.5) * LW / 6; r_(x, 0, 5, 150, hgrad(x, x + 5, '#1a0f30', '#4a2c4c', '#8a5a48')); }
    }
  }
  // wind-blown sand lying against whatever stands in the layer; streams of it run down the ledges
  function drift(y0, amp, wl, k, seed) { var f = dunes(y0, amp, wl, k, seed), i, x; for (i = 0; i < 9; i++) { x = R() * LW; c.fillStyle = rgba(shade(k, 0.5), 0.35); c.beginPath(); c.moveTo(x, f(x) + 1); c.quadraticCurveTo(x + 9, f(x + 9) - 1.5, x + 22, f(x + 22) + 0.6); c.quadraticCurveTo(x + 9, f(x + 9) + 1.6, x, f(x) + 1); c.fill(); } return f; }
  function gabion(x, y, w, h) { r_(x - w / 2, y - h, w, h, hgrad(x - w / 2, x + w / 2, '#4a3018', '#a87a44', '#7d5730')); for (var i = 0; i < h / 2.4; i++) r_(x - w / 2 - 0.4, y - h + i * 2.4, w + 0.8, 0.8, i & 1 ? '#5a3a1e' : '#b08650'); for (i = 0; i < 4; i++) r_(x - w / 2 + 0.7 + i * w / 4, y - h, 0.7, h, 'rgba(30,14,4,0.4)'); ci(x - w * 0.2, y - h, w * 0.28, '#8a7258'); ci(x + w * 0.2, y - h, w * 0.3, '#a58c6c'); ci(x, y - h - w * 0.12, w * 0.26, '#b89e7a'); }
  function pipeRun(x, y, w, s, k) { r_(x, y - s, w, s, vgrad(y - s, y, shade(k, 0.35), shade(k, -0.5))); for (var i = 0; i <= 3; i++) { r_(x + i * w / 3 - s * 0.4, y - s * 1.25, s * 0.8, s * 1.5, vgrad(y - s * 1.25, y + s * 0.25, shade(k, 0.45), shade(k, -0.5))); } r_(x + w - s, y - s, s, 30, k); }
  function dunes(y0, amp, wl, k, seed) {
    var x, n = max(1, round(LW / wl)), f = function (x) { var t = x / LW * n + seed * 0.13, u = t - floor(t), v = u < 0.7 ? u / 0.7 : 1 - (u - 0.7) / 0.3; return y0 - amp * v * v * (3 - 2 * v) - amp * 0.18 * sin(x / LW * TAU * (n * 2 + 1) + seed); }, u;
    c.fillStyle = vgrad(y0 - amp, y0 + 26, shade(k, 0.24), shade(k, -0.32)); c.beginPath(); c.moveTo(-4, 90); for (x = -4; x <= LW + 4; x += 1.5) c.lineTo(x, f(x)); c.lineTo(LW + 4, 90); c.closePath(); c.fill();
    c.fillStyle = rgba(shade(k, -0.55), 0.42); for (u = -1; u <= n; u++) { var a = (u + 0.7 - seed * 0.13 % 1) * LW / n, b = a + 0.3 * LW / n; c.beginPath(); c.moveTo(a, f(a)); for (x = a; x <= b; x += 1.5) c.lineTo(x, f(x)); c.quadraticCurveTo(a + 4, f(a) + amp * 1.3, a, f(a)); c.fill(); }
    c.strokeStyle = 'rgba(255,240,190,0.55)'; c.lineWidth = 0.55; c.beginPath(); for (x = -4; x <= LW + 4; x += 1.5) { if (x < 0) c.moveTo(x, f(x)); else c.lineTo(x, f(x)); } c.stroke();
    c.lineWidth = 0.35; for (u = 0; u < 34; u++) { x = R() * LW; var y = f(x) + 3 + R() * 18, w = 8 + R() * 18; c.strokeStyle = R() < 0.5 ? 'rgba(255,236,180,0.2)' : 'rgba(80,40,10,0.2)'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y - 1.8, x + w, y + 0.6); c.stroke(); }
    return f;
  }
  function hourglassSil(x, y, s, k) {
    var w = s * 0.36; pg([x - w * 0.86, y - s * 0.94, x + w * 0.86, y - s * 0.94, x + w * 0.08, y - s * 0.5, x + w * 0.86, y - s * 0.06, x - w * 0.86, y - s * 0.06, x - w * 0.08, y - s * 0.5], 'rgba(255,240,200,0.34)'); pg([x - w * 0.5, y - s * 0.75, x + w * 0.5, y - s * 0.75, x, y - s * 0.5], '#ffd27a'); pg([x - w * 0.8, y - s * 0.06, x, y - s * 0.3, x + w * 0.8, y - s * 0.06], '#ffd27a');
    r_(x - w * 1.1, y - s, w * 2.2, s * 0.07, shade(k, 0.1)); r_(x - w * 1.1, y - s * 0.07, w * 2.2, s * 0.07, shade(k, -0.1)); r_(x - w, y - s, s * 0.035, s, k); r_(x + w - s * 0.035, y - s, s * 0.035, s, shade(k, 0.3));
  }
  // half-buried clock face
  function half(x, y, r) { c.save(); c.beginPath(); c.rect(x - r * 1.3, y - r * 1.4, r * 2.6, r * 1.42); c.clip(); c.translate(x, y + r * 0.22); c.rotate(-0.24); dialPaint(c, r, '#e8cf98', '#5a3414', '#a87430'); c.save(); c.rotate(0.9); handPaint(c, r * 0.8, '#4a2a10'); c.restore(); c.restore(); }

  // ------------------------------------------------------------------ scene cache (one scene; canvases are given back on a change)
  var SC = null;
  // blow a soft low-resolution picture up once, so that every frame can copy it pixel by pixel (far cheaper than scaling
  // each time); big screens keep the small one, their GPU scales it
  function native(cv, w, h) { if (w * h > 1.9e6 || (cv.width === w && cv.height === h)) return cv; var o = mk(w, h), x = c2d(o); if (!x) return cv; x.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in x) x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, w, h); free(cv); return o; }
  function freeScene() { if (!SC) return; free(SC.sky); SC.lay.forEach(function (l) { free(l.cv); }); for (var k in SC.spr) free(SC.spr[k].cv); SC = null; }
  function sceneOf(V) {
    var def = V.def, key = def.id + '|' + def.theme + '|' + V.W + 'x' + V.H; if (SC && SC.key === key) return SC;
    if (!PALS[def.theme]) return null; freeScene();
    var n = levelNo(def), P = palFor(def), W = V.W, H = V.H, K = V.portrait ? W / 215 : H / 300, hz = V.hz != null ? V.hz : H * 0.61, i, L, l, q, cv, x;
    var S = SC = { key: key, n: n, th: def.theme, P: P, K: K, W: W, H: H, hz: hz, lay: [], spr: {}, WU: W / K, HU: H / K, hzU: hz / K, cars: [], birds: [] };
    S.sx = S.WU * 0.73; S.sy = S.hzU - (def.theme === 'futuro' ? 112 : 88); S.dx = S.WU * (V.portrait ? 0.5 : 0.62); S.dr = V.portrait ? 74 : 72; S.dy = S.hzU - 92;
    var seed = (def.seed | 0) || n * 97, pc = c, pr = R; R = rng(seed + 5); live = []; pass = 0;
    try {
      q = min(0.5, 900 / W); S.sky = mk(W * q, H * q); c = c2d(S.sky); if (!c) { freeScene(); return null; }
      c.setTransform(K * q, 0, 0, K * q, 0, 0); SKY[def.theme](S, P, n);
      var fx = (def.theme === 'orologio' ? S.dx : S.sx) * K * q, fy = (def.theme === 'orologio' ? S.dy : S.sy) * K * q; // strokes sweep round the light and flatten out into the haze
      paintOver(S.sky, { s: max(7, 8.5 * K * q), seed: seed, amt: 15, fine: 0.35, flow: function (X, Y) { var r = sqrt((X - fx) * (X - fx) + (Y - fy) * (Y - fy)) / (110 * K * q); return r < 1.2 ? atan2(Y - fy, X - fx) + PI / 2 : 0.16 * sin(X * 0.011 + Y * 0.03) - 0.06; } });
      S.sky = native(S.sky, W, H);
      S.haze = mix(P.skyBottom, P.sun, 0.2); L = LAY[def.theme](S, P, n); LW = max(S.WU * 1.12, 330);
      for (i = 0; i < L.length; i++) {
        l = L[i]; q = min(l.q, 2300 / (LW * K)); var dn = i === L.length - 1 ? 150 : 46; cv = mk(LW * K * q, (l.up + dn) * K * q); c = c2d(cv); if (!c) break;
        l.cv = cv; l.w = LW * K; l.h = (l.up + dn) * K; live = l.live = [];
        for (x = 0; x < 3; x++) { pass = [0, 1, -1][x]; R = rng(seed * 7 + i * 131); c.setTransform(cv.width / LW, 0, 0, cv.height / (l.up + dn), pass * cv.width, cv.height * l.up / (l.up + dn)); c.lineCap = 'butt'; c.lineJoin = 'round'; l.paint(); if (i === L.length - 1) abyss(S, P, n); }
        var f1 = cv.height * l.up / (l.up + dn); paintOver(cv, { s: max(4, (i < 2 ? 4.6 : 6.4) * K * q), seed: seed + i, amt: 13, wrap: true, fine: 0.22, rim: TON[2], rimA: 0.75, sh: TON[0], rimTo: l.up / (l.up + dn) + 0.06, flow: function (X, Y) { return Y > f1 - 3 * K * q ? 0.1 * sin(X * 0.02) : ((X >> 5) + (Y >> 6)) & 1 ? PI / 2 - 0.12 : 0.08; } });
        // aerial perspective: the whole layer sinks into the haze, most of all at its foot; a warm edge towards the light
        c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; var gr = c.createLinearGradient(0, 0, 0, cv.height), f0 = l.up / (l.up + dn); gr.addColorStop(0, rgba(S.haze, l.ha * 0.55)); gr.addColorStop(f0, rgba(S.haze, min(0.92, l.ha * 1.2))); gr.addColorStop(1, rgba(S.haze, l.ha * 0.7)); c.fillStyle = gr; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-over';
        var px = null; try { px = c.getImageData(cv.width >> 1, cv.height - 2, 1, 1).data; } catch (e) { px = null; } l.below = px && px[3] ? 'rgb(' + px[0] + ',' + px[1] + ',' + px[2] + ')' : mix(P.mid, '#000000', 0.5);
        l.cv = native(l.cv, round(l.w), round(l.h)); if (l.cv.width === round(l.w)) { l.w = l.cv.width; l.h = l.cv.height; l.one = true; } S.lay.push(l);
      }
      R = rng(seed + 99); for (i = 0; i < 26; i++) S.cars.push([R(), 46 + floor(R() * 4) * 17 + R() * 3, (R() < 0.5 ? -1 : 1) * (0.02 + R() * 0.03), R() < 0.5]); for (i = 0; i < 7; i++) S.birds.push([R(), R(), 0.6 + R() * 0.6, R() * 6]);
    } finally { c = pc; R = pr; live = null; }
    return S;
  }
  function sprG(S, k, sp) { // rotating gear sprite, shared by colour and spokes
    var key = 'g' + k + sp, s = S.spr[key]; if (s) return s; var R0 = clamp(26 * S.K, 40, 150), cv = mk(R0 * 2 + 4, R0 * 2 + 4), x = c2d(cv); if (x) { x.translate(R0 + 2, R0 + 2); gearPaint(x, R0, 10 + sp * 2, sp, k); paintOver(cv, { s: max(4, R0 * 0.09), seed: sp, amt: 16, fine: 0.5, flow: function (X, Y) { return atan2(Y - R0, X - R0) + PI / 2; } }); } return (S.spr[key] = { cv: cv, r: R0 + 2, f: (R0 + 2) / R0 });
  }
  function sprPuff(S, k, v) { // drawn smoke: a dark torn shape, the body, the lit planes on the side of the light
    var key = 'p' + k + (v | 0), s = S.spr[key]; if (s) return s.cv; var cv = mk(96, 96), x = c2d(cv), i, z = (v | 0) * 17 + 3; if (x) { [[shade(k, -0.32), 0, 0, 1], [k, 4, -5, 0.84], [shade(k, 0.3), 9, -11, 0.52]].forEach(function (q, j) { x.fillStyle = q[0]; for (i = 0; i < 4; i++) { x.beginPath(); shard(x, 48 + q[1] + (hash(z, i) - 0.5) * 34 * q[3], 48 + q[2] + (hash(z + 1, i) - 0.5) * 30 * q[3], (19 - i * 2) * q[3] + 3, z + i, 0.86); x.fill(); } }); } S.spr[key] = { cv: cv }; return cv;
  }
  function sprHand(S, k) { var s = S.spr['h' + k]; if (s) return s.cv; var cv = mk(60, 260), x = c2d(cv); if (x) { x.translate(30, 205); handPaint(x, 200, k); } S.spr['h' + k] = { cv: cv }; return cv; }
  // a small flame made of three tongues; x,y = foot, s = height (px)
  function flame(x, X, Y, s, t, ph) {
    if (s > 13) { var pf = loose('pc_fire' + (hash(floor(t * 12) + floor(ph * 7), 3) * 4 | 0)); if (pf) { x.save(); x.translate(X, Y); x.scale((hash(floor(t * 12), floor(ph * 7)) < 0.5 ? -1 : 1) * s, s * 1.02); x.drawImage(pf.cv, -pf.px, -pf.py, pf.w, pf.h); x.restore(); return; } }
    var i, h, w, l, f = floor(t * 12) + floor(ph * 7), a; for (i = 0; i < 3; i++) { h = s * [1.3, 0.92, 0.5][i] * (0.82 + 0.34 * hash(f, i)); w = s * [0.42, 0.28, 0.15][i]; l = (hash(f, i + 5) - 0.5) * s * 0.3; a = 0.5 + 0.2 * hash(f, i + 9); x.fillStyle = ['#d8381c', '#ff9a34', '#fff0b4'][i]; x.beginPath(); x.moveTo(X - w * 0.7, Y); x.lineTo(X - w, Y - h * 0.3); x.lineTo(X - w * 0.5, Y - h * 0.42); x.lineTo(X - w * 0.62 + l * 0.3, Y - h * a * 1.2); x.lineTo(X + l, Y - h); x.lineTo(X + w * 0.45 + l * 0.2, Y - h * 0.55); x.lineTo(X + w * 0.95, Y - h * 0.66); x.lineTo(X + w * 0.86, Y - h * 0.2); x.lineTo(X + w * 0.55, Y); x.fill(); }
  }
  // things that move inside a layer; (X, Y) = canvas px of the item, u = px per unit
  var LIVE = {
    fire: function (x, o, X, Y, u, t) { x.globalCompositeOperation = 'lighter'; glowAt(x, '#ff7a20', X, Y - o.s * u * 0.5, o.s * u * 2.4, 0.3 + 0.1 * hash(floor(t * 12), o.x | 0)); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; flame(x, X, Y, o.s * u, t, o.x); },
    smoke: function (x, o, X, Y, u, t, S) { t = twos(t); var i, q, r, p; for (i = 0; i < 9; i++) { p = sprPuff(S, o.k, i % 3); q = ((t * 0.05 + i / 9 + o.x * 0.013) % 1 + 1) % 1; r = o.s * u * (0.55 + q * 2.6); x.globalAlpha = o.a * min(1, q * 8) * min(1, (1 - q) * 2.2) * 0.8; x.drawImage(p, X - r + sin(q * 5 + o.x) * o.s * u * 0.5 - q * q * o.s * u * 4.2, Y - r * 0.8 - q * o.s * u * 5.6, r * 2, r * 2); } x.globalAlpha = 1; },
    // a thin fall of sand: a pale and a dark thread, torn grains, a little heap of dust where it lands
    fall: function (x, o, X, Y, u, t, S) { var h = o.h * u, w = 1.5 * u, i, y, l, f = floor(t * 12); x.fillStyle = rgba(S.P.groundTop, 0.5); x.beginPath(); x.moveTo(X - w * 0.5, Y); x.lineTo(X + w * 0.5, Y); x.lineTo(X + w * 1.1, Y + h); x.lineTo(X - w * 1.2, Y + h); x.fill(); x.fillStyle = shade(S.P.groundTop, 0.4); for (i = 0; i < 7; i++) { y = (t * 0.55 + i / 7 + hash(i, 4) * 0.1) % 1; l = u * (9 + 14 * hash(i, 2)); y = Y + y * h; if (y + l > Y + h) l = max(0, Y + h - y); x.beginPath(); x.moveTo(X + (hash(i, 6) - 0.5) * w * 1.3, y); x.lineTo(X + (hash(i, 6) - 0.2) * w * 1.4, y + l * 0.6); x.lineTo(X + (hash(i, 6) - 0.5) * w * 1.6, y + l); x.fill(); } x.fillStyle = rgba(S.P.groundTop, 0.4); for (i = 0; i < 3; i++) { x.beginPath(); shard(x, X + (i - 1) * 4 * u, Y + h, (2.6 + 1.4 * hash(f, i)) * u, f % 5 + i * 9, 0.5); x.fill(); } },
    lamp: function (x, o, X, Y, u, t) { x.globalCompositeOperation = 'lighter'; glowAt(x, o.k, X, Y, o.s * u * 1.9, 0.34 + 0.09 * sin(t * 2.1 + o.x) + 0.05 * hash(floor(t * 12), o.x | 0)); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; },
    flag: function (x, o, X, Y, u, t) { t = twos(t); var s = o.s * u, w = sin(t * 4 + o.x) * s * 0.14; x.fillStyle = o.k; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + s * 0.5, Y - w, X + s * 1.25, Y + s * 0.3 + w); x.quadraticCurveTo(X + s * 0.5, Y + s * 0.45 + w, X, Y + s * 0.62); x.fill(); x.fillStyle = 'rgba(255,240,200,0.3)'; x.fillRect(X, Y, s * 0.12, s * 0.6); },
    key: function (x, o, X, Y, u, t) { var s = o.s * u, a = cos(t * 1.3 + o.x), r = s * 0.42; x.strokeStyle = shade(o.k, -0.35); x.lineWidth = s * 0.17; x.beginPath(); x.moveTo(X, Y); x.lineTo(X - s * 0.7, Y); x.stroke(); x.strokeStyle = a > 0 ? o.k : shade(o.k, -0.2); x.lineWidth = s * 0.16; x.beginPath(); x.ellipse(X - s * 0.78, Y - r * a, max(1, s * 0.2), max(0.5, r * abs(a) * 0.8), 0, 0, TAU); x.stroke(); x.beginPath(); x.ellipse(X - s * 0.78, Y + r * a, max(1, s * 0.2), max(0.5, r * abs(a) * 0.8), 0, 0, TAU); x.stroke(); },
    flash: function (x, o, X, Y, u, t) { var q = (t * 0.17 + o.ph) % 1; if (q > 0.035) return; x.globalCompositeOperation = 'lighter'; glowAt(x, '#ffc060', X, Y, o.s * u * 3, 1 - q / 0.035); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; },
    blink: function (x, o, X, Y, u, t) { var a = sin(t * 2.4 + o.ph); if (a < 0) return; x.globalCompositeOperation = 'lighter'; glowAt(x, o.k, X, Y, 5 * u, a * 0.8); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = '#fff'; x.fillRect(X - u * 0.5, Y - u * 0.5, u, u); },
    ring: function (x, o, X, Y, u, t) { var i, a; x.fillStyle = shade(o.k, 0.5); for (i = 0; i < 5; i++) { a = t * 0.9 + o.ph + i * TAU / 5; if (sin(a) < 0) continue; x.fillRect(X + cos(a) * o.rx * u - u, Y + sin(a) * o.ry * u - u * 0.8, 2 * u, 1.6 * u); } },
    sign: function (x, o, X, Y, u, t) { var q = sin(t * 1.7 + o.ph), f = sin(t * 23 + o.ph) > 0.7 && q > 0.86; x.globalCompositeOperation = 'lighter'; glowAt(x, o.k, X, Y, max(o.w, o.h) * u * 0.95, f ? 0.05 : 0.3 + 0.08 * q); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; if (f) { x.fillStyle = 'rgba(10,6,34,0.55)'; x.fillRect(X - o.w * u / 2, Y - o.h * u / 2, o.w * u, o.h * u); } },
    beam: function (x, o, X, Y, u, t) { var a = sin(t * 0.5 + o.x) * 0.22, l = o.s * u; x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.2; var q = x.createLinearGradient(X, Y, X, Y + l); q.addColorStop(0, rgba(o.k, 0.8)); q.addColorStop(1, rgba(o.k, 0)); x.fillStyle = q; x.beginPath(); x.moveTo(X - u, Y); x.lineTo(X + a * l - l * 0.22, Y + l); x.lineTo(X + a * l + l * 0.22, Y + l); x.lineTo(X + u, Y); x.fill(); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; },
    gear: function (x, o, X, Y, u, t, S, ha) { var s = sprG(S, o.k, o.sp), r = o.r * u * s.f; if (Y - r > S.H) return; x.save(); x.translate(X, Y); x.rotate((S.n === 74 ? 0.02 * sin(t * 9 + o.x) : t * o.v) + o.x); x.globalAlpha = 1; x.drawImage(s.cv, -r, -r, 2 * r, 2 * r); x.restore(); },
    pend: function (x, o, X, Y, u, t, S) { var a = (S.n === 74 ? 0.3 : 0.34 * sin(t * 1.7 + o.ph)), l = o.l * u, ex = X + sin(a) * l, ey = Y + cos(a) * l, r = o.r * u; x.strokeStyle = shade(o.k, -0.3); x.lineWidth = 1.3 * u; x.beginPath(); x.moveTo(X, Y); x.lineTo(ex, ey); x.stroke(); dppm = dppm || 60; x.drawImage(bobSpr(), ex - r, ey - r, 2 * r, 2 * r); },
    hands: function (x, o, X, Y, u, t, S) { var r = o.r * u, a = S.n === 74 ? 0 : t * o.v, i; for (i = 0; i < 2; i++) { var b = i ? a : a / 12 + 1, l = r * (i ? 0.9 : 0.6); x.strokeStyle = o.k; x.lineWidth = max(1, r * 0.1); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + sin(b) * l, Y - cos(b) * l); x.stroke(); } }
  };
  function chainPx(x, X, Y, u) { var y = Y, i = 0; x.lineWidth = u * 0.7; while (y > -4 * u) { x.strokeStyle = i & 1 ? '#a87a30' : '#6a4518'; x.beginPath(); x.ellipse(X, y, i & 1 ? u * 0.4 : u * 1.1, u * 2, 0, 0, TAU); x.stroke(); y -= u * 3; i++; } }
  // hung from above / shining behind everything: sun on chains, orbiting lights, the great dial's hands, the golden heart
  function celestial(x, S, V, t) {
    var K = S.K, sx = S.sx * K, sy = S.sy * K + V.vshift * 0.02, i, a, r;
    if (S.th === 'assedio') {
      chainPx(x, sx - 7 * K, sy - 17 * K, K * 0.8); chainPx(x, sx + 7 * K, sy - 17 * K, K * 0.8); x.globalCompositeOperation = 'lighter'; glowAt(x, '#ffd27a', sx, sy, 62 * K, 0.5 + 0.08 * sin(t)); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
      var s = sprG(S, '#e0a840', 8); r = 21 * K; x.save(); x.translate(sx, sy); x.rotate(t * 0.08); x.drawImage(s.cv, -r, -r, 2 * r, 2 * r); x.restore(); a = planes(x.createRadialGradient(sx + 4 * K, sy - 4 * K, 0, sx, sy, 17 * K), [0, '#fff8dc', 0.6, '#ffe09a', 1, '#e8a04a'], 4); x.fillStyle = a; x.beginPath(); x.arc(sx, sy, 14.6 * K, 0, TAU); x.fill();
      // a calm toy face, half asleep
      x.strokeStyle = 'rgba(140,80,20,0.6)'; x.lineWidth = K * 0.7; x.beginPath(); x.arc(sx - 5 * K, sy - 1.6 * K, 2.2 * K, 0.1 * PI, 0.9 * PI); x.stroke(); x.beginPath(); x.arc(sx + 5 * K, sy - 1.6 * K, 2.2 * K, 0.1 * PI, 0.9 * PI); x.stroke(); x.beginPath(); x.arc(sx, sy + 3 * K, 4 * K, 0.2 * PI, 0.8 * PI); x.stroke(); x.beginPath(); x.moveTo(sx, sy - 1 * K); x.lineTo(sx - 1.2 * K, sy + 3 * K); x.lineTo(sx + 0.6 * K, sy + 3.2 * K); x.stroke();
      x.strokeStyle = 'rgba(60,40,50,0.55)'; x.lineWidth = K * 0.7; for (i = 0; i < S.birds.length; i++) { var b = S.birds[i], bx = ((b[0] + t * 0.008 * b[2]) % 1) * S.W * 1.1 - S.W * 0.05, by = S.hz - (70 + b[1] * 70) * K + sin(t * 0.7 + b[3]) * 4 * K, w = 3.4 * K * b[2], f = sin(t * 6 + b[3]) * w * 0.6; x.beginPath(); x.moveTo(bx - w, by - f); x.quadraticCurveTo(bx - w * 0.4, by - w * 0.3, bx, by); x.quadraticCurveTo(bx + w * 0.4, by - w * 0.3, bx + w, by - f); x.stroke(); }
    } else if (S.th === 'futuro') {
      x.globalCompositeOperation = 'lighter'; for (i = 0; i < 14; i++) { a = 0.5 + 0.5 * sin(t * (0.8 + i * 0.13) + i * 2.1); glowAt(x, i & 1 ? '#fff0d0' : '#a8dce0', hash(i, 3) * S.W, hash(i, 8) * S.hz * 0.6, 3 * K, a * 0.8); }
      a = t * 0.35; glowAt(x, '#62f1ff', sx + (cos(a) * 44 * cos(0.3) + sin(a) * 10 * sin(0.3)) * K, sy + (-cos(a) * 44 * sin(0.3) + sin(a) * 10 * cos(0.3)) * K, 6 * K, sin(a) > -0.2 ? 0.95 : 0.2);
      // a shooting star now and then
      a = (t * 0.09) % 1; if (a < 0.08) { i = floor(t * 0.09); r = a / 0.08; x.globalAlpha = 1 - r; x.strokeStyle = '#dff6ff'; x.lineWidth = K * 0.8; sx = hash(i, 1) * S.W * 0.8; sy = hash(i, 2) * S.hz * 0.3; x.beginPath(); x.moveTo(sx + r * 80 * K, sy + r * 30 * K); x.lineTo(sx + (r * 80 + 26) * K, sy + (r * 30 + 10) * K); x.stroke(); } x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    } else {
      sx = S.dx * K; sy = S.dy * K; r = S.dr * K;
      if (S.n === 75) { heart(x, sx, sy, r * 0.62, t); return; }
      var hk = S.n === 74 ? '#23264a' : '#3a1f0a', h = sprHand(S, hk), m = S.n === 74 ? 0 : t * 0.06, j = S.n === 74 ? 0.012 * sin(t * 31) * (sin(t * 1.1) > 0.6 ? 1 : 0) : 0, sec = floor(t) + smooth(((t % 1) - 0.8) * 5);
      [[m / 12 - 0.02 + j, 0.52], [S.n === 74 ? 0 : -m - 0.4 + j, 0.82]].forEach(function (q) { x.save(); x.translate(sx, sy); x.rotate(q[0]); a = r * q[1] / 200; x.scale(a, a); x.drawImage(h, -30, -205); x.restore(); });
      if (S.n !== 74) { x.save(); x.translate(sx, sy); x.rotate(-sec * TAU / 60); x.fillStyle = '#a8301a'; x.fillRect(-K * 0.35, -r * 0.88, K * 0.7, r * 1.1); x.beginPath(); x.arc(0, -r * 0.7, K * 1.8, 0, TAU); x.fill(); x.restore(); }
      x.fillStyle = '#c99a48'; x.beginPath(); x.arc(sx, sy, r * 0.05, 0, TAU); x.fill();
    }
  }
  // the heart of time: a golden sun in turning rings
  function heart(x, X, Y, r, t) {
    var i, a, p = 0.5 + 0.5 * sin(t * 2.2); x.globalCompositeOperation = 'lighter'; glowAt(x, '#ff9a3a', X, Y, r * (2.9 + 0.2 * p), 0.85); glowAt(x, '#ffe08a', X, Y, r * 1.5, 0.9); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    for (i = 0; i < 4; i++) { a = t * (0.3 + i * 0.13) + i; ringHalf(x, X, Y, r * (0.86 + i * 0.17), a, i, false); }
    var q = planes(x.createRadialGradient(X + r * 0.16, Y - r * 0.18, 0, X, Y, r * 0.6), [0, '#fffbe6', 0.55, '#ffdc86', 1, '#e8803a'], 5); x.fillStyle = q; x.beginPath(); x.arc(X, Y, r * (0.5 + 0.04 * p), 0, TAU); x.fill();
    for (i = 0; i < 4; i++) { a = t * (0.3 + i * 0.13) + i; ringHalf(x, X, Y, r * (0.86 + i * 0.17), a, i, true); }
  }
  function ringHalf(x, X, Y, r, a, i, front) { x.save(); x.translate(X, Y); x.rotate(i * 0.8 + 0.3 * sin(a * 0.7)); var ry = max(0.5, r * abs(sin(a)) * 0.96); x.beginPath(); x.ellipse(0, 0, r, ry, 0, front ? 0 : PI, front ? PI : TAU); x.lineWidth = r * 0.075; x.strokeStyle = front ? '#8a5418' : '#5a3410'; x.stroke(); x.lineWidth = r * 0.045; x.strokeStyle = front ? '#e8b048' : '#9a6a26'; x.stroke(); x.lineWidth = r * 0.012; x.strokeStyle = front ? '#fff0b8' : '#c08a3a'; x.stroke(); x.restore(); }
  function traffic(x, S, V, t, k, y0) { // streams of flying cars between the towers
    var i, o, X, Y, u = S.K; x.globalCompositeOperation = 'lighter'; for (i = k; i < S.cars.length; i += 2) { o = S.cars[i]; X = (((o[0] + t * o[2] - V.camX * 0.0009 * (1 + k)) % 1 + 1) % 1) * S.W * 1.1 - S.W * 0.05; Y = y0 - o[1] * u; x.globalAlpha = 0.8; x.fillStyle = o[2] > 0 ? '#ffd9a0' : '#ff4a6a'; x.fillRect(X, Y, 2.2 * u, 0.9 * u); x.globalAlpha = 0.3; x.fillRect(X - (o[2] > 0 ? 9 : -2) * u, Y + 0.2 * u, 9 * u, 0.5 * u); } x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  }
  function backdrop(x, V) {
    if (!V || !V.def || !(V.W > 1)) return false; if (V.def.id === 'autostrada_magnetica' && RB.renderPlaces && RB.renderPlaces.haze && RB.renderPlaces.haze(x, { W: V.W, H: V.H, X: V.camX * V.ppmRef, hz: V.hz != null ? V.hz : V.H * 0.61, vs: V.vshift || 0, t: V.clock || 0, calm: V.calm })) return true;
    var S = artScene(V); if (S && S.wait) { x.fillStyle = PALS[V.def.theme].skyBottom; x.fillRect(0, 0, V.W, V.H); return true; } if (S) return artBackdrop(x, V, S); S = sceneOf(V); if (!S || !S.sky) return false;
    var t = V.clock || 0, vs = V.vshift || 0, i, j, l, y, off, X, o, u = S.K, m = 40 * u; x.globalAlpha = 1; off = round(V.H) * clamp((S.hz + (S.lay[0] ? S.lay[0].off + 6 : 40) * u + max(0, vs * 0.05)) / V.H, 0.1, 1); off = ceil(off) / V.H; // only what the first layer leaves free
    x.drawImage(S.sky, 0, 0, S.sky.width, S.sky.height * off, 0, 0, V.W, V.H * off); celestial(x, S, V, t);
    for (i = 0; i < S.lay.length; i++) {
      l = S.lay[i]; y = S.hz + l.off * u + vs * l.f; off = ((V.camX * V.ppmRef * l.f) % l.w + l.w) % l.w;
      // rows hidden behind the next, opaque layer (or below the screen) are not drawn
      o = S.lay[i + 1]; var y0 = l.one ? round(y - l.up * u) : y - l.up * u, hh = min(l.h, V.H - y0, o ? S.hz + (o.off + 14) * u + vs * o.f - y0 : l.h), sh = l.cv.height * hh / l.h; if (hh < 1) continue; if (l.one) { off = round(off); hh = ceil(hh); sh = min(hh, l.cv.height); hh = sh; }
      for (X = -off; X < V.W; X += l.w) {
        for (j = 0; j < l.live.length; j++) if (l.live[j].t === 'gear') liveOne(x, l.live[j]); 
        x.drawImage(l.cv, 0, 0, l.cv.width, sh, X, y0, l.one ? l.w : l.w + 1, hh);
        for (j = 0; j < l.live.length; j++) if (l.live[j].t !== 'gear') liveOne(x, l.live[j]);
      }
      o = y + l.h - l.up * u - 1; if (i === S.lay.length - 1 && o < V.H) { x.fillStyle = l.below; x.fillRect(0, o, V.W, V.H - o); }
      if (S.th === 'futuro' && i < 2) traffic(x, S, V, t, i, y);
    }
    return true;
    function liveOne(x, o) { var px = X + o.x * u, py = y + o.y * u, f = LIVE[o.t], r = (o.r || o.s || 0) * u * 2 + m; if (f && px > -r && px < V.W + r) f(x, o, px, py, u, t, S); }
  }
  // ------------------------------------------------------------------ baked scenes: art-src/w4 → RB.paint.art. The painters above stay as fallback.
  // [sky, sunX, sunY (units of the sky), light, layers [id, speed, line below the horizon], frame, tint]
  var ASET = (function () {
    var sg = '#ffe9b0', fu = '#ffdca0', ck = '#ffe8a8', o = {};
    function S(sky, l, a, b, tint) { return { sky: 'sg_' + sky, sun: [170, 158], k: sg, lay: [['sg_far', 0.035, 2], ['sg_sea', 0.08, 7], [a, 0.17, 15], ['sg_near', 0.34, 32]], frame: 'sg_frame', tint: tint }; }
    function F(sky, m, tint) { return { sky: 'fu_' + sky, sun: [170, 158], k: fu, lay: [['fu_far', 0.03, 3], [m, 0.08, 8], ['fu_street', 0.17, 15], ['fu_near', 0.34, 32]], frame: 'fu_frame', tint: tint }; }
    function C(sky, m, tint) { return { sky: 'ck_' + sky, sun: [300, 104], k: ck, lay: [['ck_far', 0.04, 3]].concat(m ? [[m, 0.09, 8]] : [], [['ck_works', 0.18, 18], ['ck_near', 0.35, 34]]), frame: 'ck_frame', tint: tint }; }
    // 1565: each level has its own light and its own landmark. col: tint per layer, mul: night, hz: [colour, middle, near] haze behind the rider
    function T(sky, k, k2, lay, col, a, hz, x) { var q = { sky: 'sg_' + sky, sun: [170, 158], k: k, k2: k2, lay: lay, frame: 'sg_frame', col: col, a: a, hz: hz }, n; for (n in x) q[n] = x[n]; return q; }
    o[61] = T('dawn', '#fff0cc', '#ffc890', [['sg_sea', 0.05, 5], ['sg_fort', 0.15, 14], ['sg_near', 0.34, 32]], '#f2c4b4', 0.3, ['#f6d2ba', 0.2, 0.46], { calm: 1 });
    o[62] = T('noon', '#fff6cc', '#ffe09a', [['sg_far', 0.035, 2], ['sg_pavilion', 0.15, 14], ['sg_near', 0.34, 32]], '#f0d894', 0.3, ['#f4e0a4', 0.16, 0.5], { calm: 1, day: 1, deco: ['#f2e2b8', 0.6] });
    o[63] = T('skyhot', '#ffd890', '#ff7a30', [['sg_far', 0.03, 2], ['sg_city', 0.14, 13], ['sg_near', 0.34, 32]], '#7a2018', 0.12, ['#ffd09a', 0.34, 0.6]);
    o[64] = T('gulf', '#ffe6a8', '#ffb060', [['sg_port', 0.14, 13], ['sg_near', 0.34, 34]], '#4f8a86', 0.1, ['#9fc0a4', 0.1, 0.46], { sun: [170, 180], calm: 1 });
    o[65] = T('night', '#cfdcff', '#7a90e0', [['sg_far', 0.035, 2], ['sg_towers', 0.17, 16], ['sg_near', 0.34, 32]], '#2a3468', 0.1, ['#5a6296', 0.1, 0.42], { sun: [170, 92], mul: '#6872b0', moon: 1 });
    o[66] = F('sky', 'fu_mid'); o[67] = F('dusk', 'fu_mid', '#1f4a68'); o[68] = F('sky', 'fu_domes', '#5a8a60'); o[69] = F('dusk', 'fu_gozo', '#e09a50'); o[70] = F('dusk', 'fu_mid', '#a03a5a');
    o[71] = C('sky', 'ck_mosta'); o[72] = C('deep', 'ck_hall'); o[73] = C('sky', null, '#ffc860'); o[74] = C('deep', 'ck_mosta', '#2a3a78'); o[75] = C('deep', 'ck_hall', '#e08a40'); return o;
  })();
  var AREQ = null, ASC = null;
  function artIds(A) { return ['w4/' + A.sky, 'w4/' + A.frame].concat(A.lay.map(function (l) { return 'w4/' + l[0]; }), A.sky.indexOf('ck') ? [] : ['w4/ck_dial', 'w4/ck_hour', 'w4/ck_min']); }
  // loose pictures by era (decos, hammers, moving pieces): asked for with the level, nothing waits for them
  var AMORE = { assedio: ['dc_siege_tower', 'dc_palisade0', 'dc_palisade1', 'dc_torch', 'dc_banner_plain', 'dc_cannonballs', 'dc_toy_key', 'pc_hang0', 'pc_hang1', 'pc_hang2', 'pc_hang3', 'pc_key', 'hm_assedio', 'gn_assedio', 'sh_assedio', 'ck_g1', 'ck_g3'], futuro: ['tl_futuro', 'dc_neon_sign0', 'dc_neon_sign1', 'dc_neon_sign2', 'dc_neon_sign3', 'dc_holo_palm', 'pc_palm', 'dc_solar_tree', 'dc_robot_arm', 'pc_arm', 'pc_joint', 'pc_crate', 'dc_data_pylon0', 'dc_data_pylon1', 'dc_hydroponic0', 'dc_hydroponic1', 'hm_futuro', 'gn_futuro', 'sh_futuro', 'ck_g1', 'ck_g3'], orologio: ['tl_orologio', 'dc_giant_gear', 'dc_clock_post0', 'dc_clock_post1', 'deco/hourglass', 'dc_pendulum', 'pc_bob', 'dc_candle0', 'dc_candle1', 'dc_broken_dial0', 'dc_broken_dial1', 'hm_orologio', 'gn_orologio', 'sh_orologio', 'ck_g1', 'ck_g2', 'ck_g3'] };
  function moreIds(n) { return AMORE[n < 66 ? 'assedio' : n < 71 ? 'futuro' : 'orologio'].concat(['pc_fire0', 'pc_fire1', 'pc_fire2', 'pc_fire3', 'deco/impact']).filter(hasArt).map(aid); }
  function aid(id) { id = String(id); return id.indexOf('/') < 0 ? 'w4/' + id : id; }      // names without a folder are pictures of img/w4
  function pictures(def) { if (!def || !PALS[def.theme]) return []; var n = levelNo(def), A = ASET[n]; return !A || !hasArt(A.sky) ? [] : artIds(A).concat(moreIds(n)); } // for RB.render.preload
  function hasArt(id) { return !!(RB.paint && RB.paint.art && RB.artIndex && RB.artIndex[aid(id)]); }
  function wantArt(n) { // asks for the pictures of a level, gives those of the last one back
    var A = ASET[n], l; if (!A || !hasArt(A.sky)) { AREQ = null; return null; } if (AREQ && AREQ.n === n) return AREQ; l = artIds(A);
    if (AREQ && RB.paint.release) { var mo = l.concat(moreIds(n)), old = AREQ.ids.concat(moreIds(AREQ.n)).filter(function (i) { return mo.indexOf(i) < 0; }); if (old.length) RB.paint.release(old); } AREQ = { n: n, ids: l, t: now() }; l.concat(moreIds(n)).forEach(function (i) { RB.paint.art(i); }); return AREQ;
  }
  function now() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  function artState(q) { var r = 1, i, e; for (i = 0; i < q.ids.length; i++) { e = RB.paint.art(q.ids[i]); if (e.failed) return -1; if (!e.ready) r = 0; } return r || now() - q.t < 1600 ? r : -1; } // 1 there, 0 wait a moment, -1 paint it here
  function freeArt() { if (!ASC) return; free(ASC.sky); free(ASC.glow); free(ASC.frame.cv); ASC.lay.forEach(function (l) { free(l.cv); }); for (var k in ASC.spr) free(ASC.spr[k].cv); ASC = null; }
  function artLayer(id, K, tint, ta, max, mul, hz, ha) { // copied once at screen size (or at the size of the picture when that is smaller)
    var e = RB.paint.art('w4/' + id), im = e.img, w = round(e.w * K), h = round(e.h * K), one = w * h <= max && w < 4096, q = one ? 1 : min(1, im.width / w), cv = mk(round(w * q), round(h * q)), x = c2d(cv); if (!x) return null; if ('imageSmoothingQuality' in x) x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, cv.width, cv.height);
    if (tint) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = ta; x.fillStyle = tint; x.fillRect(0, 0, cv.width, cv.height); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; } if (mul) { x.globalCompositeOperation = 'multiply'; x.fillStyle = mul; x.fillRect(0, 0, cv.width, cv.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0, cv.width, cv.height); x.globalCompositeOperation = 'source-over'; } if (ha) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = ha; x.fillStyle = hz; x.fillRect(0, 0, cv.width, cv.height); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; } return { cv: cv, w: w, h: h, up: e.py, one: one && q === 1, roof: id === 'ck_hall' };
  }
  // an uneven round disc in brush strokes, a halo of three pale brushed rings around it
  function moonDisc(x, X, Y, r, k) {
    var i, a, q, h, z; function disc(q, col, al, sd, w) { x.globalAlpha = al; x.fillStyle = col; x.beginPath(); for (i = 0; i < 48; i++) { a = i / 48 * TAU; z = q * (1 + w * sin(a * 3 + sd) + w * 0.7 * sin(a * 5 - sd * 2) + (hash(sd, i) - 0.5) * w); if (i) x.lineTo(X + cos(a) * z, Y + sin(a) * z); else x.moveTo(X + z, Y); } x.closePath(); x.fill(); }
    for (i = 0; i < 220; i++) { a = hash(i, 3) * TAU; h = hash(i, 5); q = r * (1.1 + 1.5 * h * h); x.save(); x.translate(X + cos(a) * q, Y + sin(a) * q); x.rotate(a + PI / 2); x.globalAlpha = 0.13 * (1 - h * 0.8); x.fillStyle = k; x.beginPath(); x.ellipse(0, 0, r * (0.3 + 0.3 * hash(i, 7)), r * 0.09, 0, 0, TAU); x.fill(); x.restore(); }
    disc(r * 1.22, k, 0.24, 2, 0.014); disc(r, '#dfe6fb', 1, 5, 0.01); x.save(); x.beginPath(); x.arc(X, Y, r * 0.99, 0, TAU); x.clip();
    for (i = 0; i < 90; i++) { q = (hash(i, 11) - 0.5) * 2 * r; h = (hash(i, 13) - 0.5) * 2 * r; x.save(); x.translate(X + q, Y + h); x.rotate(-0.5 + hash(i, 17) * 0.6); x.globalAlpha = 0.3; x.fillStyle = q + h > r * 0.5 ? '#a9b6e2' : q + h < -r * 0.2 ? '#fffdf2' : hash(i, 19) < 0.3 ? '#bcc8ea' : '#edf0fb'; x.beginPath(); x.ellipse(0, 0, r * 0.26, r * 0.07, 0, 0, TAU); x.fill(); x.restore(); }
    x.restore(); x.globalAlpha = 1;
  }
  function artScene(V) {
    var def = V.def, n = levelNo(def), A = ASET[n]; if (!A || !PALS[def.theme] || !hasArt(A.sky)) return null; var key = n + '|' + V.W + 'x' + V.H; if (ASC && ASC.key === key) return ASC;
    var q = wantArt(n), st = q ? artState(q) : -1; if (st < 0) return null; if (!st) return { wait: true }; freeArt(); freeScene();
    var P = palFor(def), W = V.W, H = V.H, K = V.portrait ? W / 215 : H / 300, hz = V.hz != null ? V.hz : H * 0.61, i, j, l, x, s, big = 3.4e6;
    var S = { key: key, n: n, th: def.theme, P: P, K: K, W: W, H: H, hz: hz, lay: [], spr: {}, WU: W / K, HU: H / K, hzU: hz / K, cars: [], birds: [], A: A };
    s = max(W / 500, hz / 196); S.sx = def.theme === 'orologio' ? W * (V.portrait ? 0.5 : 0.62) : W * 0.24; S.sy = A.sun[1] * s + hz - 196 * s; var ox = clamp(A.sun[0] * s - S.sx, 0, 500 * s - W), sh = 312 * s, sy = hz - 196 * s; S.sx = A.sun[0] * s - ox;
    S.sky = mk(W, min(H, ceil(hz + 60 * K))); x = c2d(S.sky); if (!x) return null; x.imageSmoothingQuality = 'high'; x.drawImage(RB.paint.art('w4/' + A.sky).img, -ox, sy, 500 * s, sh); if (sy > 0) x.drawImage(RB.paint.art('w4/' + A.sky).img, 0, 0, 1500, 8, -ox, 0, 500 * s, sy + 1); if (A.tint) { x.globalAlpha = 0.13; x.fillStyle = A.tint; x.fillRect(0, 0, W, S.sky.height); x.globalAlpha = 1; }
    if (def.theme !== 'orologio') { if (A.moon) moonDisc(x, S.sx, S.sy, 19 * K, A.k); else { x.fillStyle = rgba(A.k, 0.5); x.beginPath(); shard(x, S.sx, S.sy, 25 * K, 3, 0.94); x.fill(); x.fillStyle = A.moon ? '#eef2ff' : '#fff8dc'; x.beginPath(); shard(x, S.sx, S.sy, 18 * K, 8, 0.96); x.fill(); } }
    for (i = 0; i < A.lay.length; i++) { j = A.lay.length - 1 - i; l = artLayer(A.lay[i][0], K, A.col || A.tint, A.col ? A.a * (1 - i * 0.25) : 0.1 - i * 0.015, big, A.mul, A.hz ? A.hz[0] : mix(A.k, P.far, 0.45), A.hz ? (j ? j === 1 ? A.hz[1] : 0 : A.hz[2]) : j ? 0 : 0.16); if (!l) { freeArt(); return null; } l.f = A.lay[i][1]; l.off = A.lay[i][2]; l.live = (ALIVE[A.lay[i][0]] || []).filter(function (o) { return !(A.calm && o.t === 'smoke') && !(A.day && (o.t === 'fire' || o.t === 'lamp')); }); S.lay.push(l); }
    if (n === 63 && !A.col) S.lay[0].live = S.lay[0].live.concat([[150, -34, 7], [450, -30, 8], [560, -34, 6]].map(function (q) { return { t: 'fire', x: q[0], y: q[1], s: q[2] }; }));
    S.frame = artLayer(A.frame, K, null, 0, big); S.frame.live = ALIVE[A.frame] || []; if (!S.frame) return null;
    var g = S.glow = mk(256, 256), y = c2d(g); y.fillStyle = planes(y.createRadialGradient(128, 128, 0, 128, 128, 128), [0, rgba(A.k, 0.8), 0.16, rgba(mix(A.k, A.k2 || '#ffa040', 0.35), 0.5), 0.45, rgba(mix(A.k, A.k2 || '#f07030', 0.5), 0.17), 1, rgba(A.k2 || '#f07030', 0)], 22); y.fillRect(0, 0, 256, 256);
    x = c2d(l.cv); var px = null; try { px = x.getImageData(l.cv.width >> 1, l.cv.height - 2, 1, 1).data; } catch (e) { px = null; } S.below = px ? 'rgb(' + px[0] + ',' + px[1] + ',' + px[2] + ')' : P.rock;
    var pr = R; R = rng(n * 31 + 7); for (i = 0; i < 20; i++) S.cars.push([R(), 46 + floor(R() * 4) * 17 + R() * 3, (R() < 0.5 ? -1 : 1) * (0.02 + R() * 0.03), R() < 0.5]); R = pr; return (ASC = S);
  }
  // the great dial in the sky of the clock, its hands run apart
  function skyDial(x, S, t) {
    var K = S.K, X = S.sx, Y = S.sy, r = 66 * K, e, h, m, j, i, a; if (S.n === 75) { heart(x, X, Y, r * 0.55, t); return; } e = RB.paint.art('w4/ck_dial'); if (!e.ready) return;
    if (!S.spr.dial) { var cv = mk(r * 2.3, r * 2.3), y = c2d(cv); y.drawImage(e.img, 0, 0, cv.width, cv.height); y.globalCompositeOperation = 'source-atop'; y.fillStyle = S.n === 74 ? 'rgba(60,60,130,0.4)' : 'rgba(255,214,130,0.42)'; y.fillRect(0, 0, cv.width, cv.height); S.spr.dial = { cv: cv }; } x.globalAlpha = 0.82; x.drawImage(S.spr.dial.cv, round(X - r * 1.15), round(Y - r * 1.15)); x.globalAlpha = 1;
    m = S.n === 74 ? 0 : t * 0.06; j = S.n === 74 ? 0.012 * sin(t * 31) * (sin(t * 1.1) > 0.6 ? 1 : 0) : 0; for (i = 0; i < 2; i++) { h = RB.paint.art(i ? 'w4/ck_min' : 'w4/ck_hour'); if (!h.ready) continue; a = i ? (S.n === 74 ? 0 : -m - 0.4 + j) : m / 12 - 0.02 + j; x.save(); x.translate(X, Y); x.rotate(a); a = r * (i ? 1.05 : 0.7) / h.h; x.scale(a, a); x.drawImage(h.img, -h.px, -h.py, h.w, h.h); x.restore(); }
  }
  function artBackdrop(x, V, S) {
    var t = V.clock || 0, vs = V.vshift || 0, u = S.K, i, j, l, o, y, off, X, y0, hh, sh, m = 40 * u, L = S.lay; x.globalAlpha = 1;
    hh = min(S.sky.height, ceil(S.hz + (L[0].off + 12) * u + max(0, vs * L[0].f))); x.drawImage(S.sky, 0, 0, S.W, hh, 0, 0, S.W, hh); if (S.th === 'orologio') skyDial(x, S, t);
    for (i = 0; i < L.length; i++) {
      l = L[i]; o = L[i + 1]; y = S.hz + l.off * u + vs * l.f; off = ((V.camX * V.ppmRef * l.f) % l.w + l.w) % l.w; y0 = y - l.up * u; if (l.one) { off = round(off); y0 = round(y0); }
      hh = min(l.h, V.H - y0, o ? S.hz + (o.off + 17) * u + vs * o.f - y0 : l.h); sh = l.cv.height * hh / l.h; if (l.one) { hh = min(ceil(hh), l.cv.height); sh = hh; } if (hh < 1) continue;
      for (X = -off; X < V.W; X += l.w) { strip(l, X); for (j = 0; j < l.live.length; j++) one(l.live[j]); }
      if (!o && y0 + l.h < V.H) { x.fillStyle = S.below; x.fillRect(0, y0 + l.h - 1, V.W, V.H - y0 - l.h + 2); }
      if (i === 0) { j = 118 * u; x.drawImage(S.glow, S.sx - j, S.sy - j, j * 2, j * 2); } if (S.th === 'futuro' && i < 2) traffic(x, S, V, t, i, y);
    }
    // dark beams and lamps close to the eye
    l = S.frame; off = round(((V.camX * V.ppmRef * 0.5) % l.w + l.w) % l.w); y0 = round(-7 * u); y = -u; hh = l.h; sh = l.cv.height; for (X = -off; X < V.W; X += l.w) { strip(l, X); for (j = 0; j < l.live.length; j++) one(l.live[j]); }
    return true;
    function strip(l, X) { var a, b; if (l.roof && y0 > 0) { a = max(0, -X); b = min(l.w, V.W - X); if (b > a) { j = l.cv.width / l.w; x.drawImage(l.cv, a * j, 2, (b - a) * j, 2, X + a, 0, b - a, y0 + 2); } } if (!l.one) { x.drawImage(l.cv, 0, 0, l.cv.width, sh, X, y0, l.w + 1, hh); return; } a = max(0, -X); b = min(l.w, V.W - X); if (b > a) x.drawImage(l.cv, a, 0, b - a, sh, X + a, y0, b - a, hh); }
    function one(o) { var px = X + o.x * u, py = y + o.y * u, f = LIVE[o.t], r = (o.r || o.s || 0) * u * 2 + m; if (f && px > -r && px < V.W + r) f(x, o, px, py, u, t, S); }
  }

  // ================================================================== ground tiles (metres, y up; world aligned → no seams). false = the usual limestone
  function gy(src, x) { var n = src.length, lo = 0, hi = n - 1, m; if (n < 2 || x < src[0][0] || x > src[n - 1][0]) return null; while (hi - lo > 1) { m = (lo + hi) >> 1; if (src[m][0] <= x) lo = m; else hi = m; } return lerp(src[lo][1], src[hi][1], (x - src[lo][0]) / ((src[hi][0] - src[lo][0]) || 1)); }
  // brush strokes in the ground, fixed to the world so that tiles meet; they follow the surface near the top and lie flat below
  function gbrush(q, src, x0, x1, yBot, top, seed, dk, lt, a, sz) {
    var cw = 1.15 * sz, ch = 0.34 * sz, m, k, h, h2, x, y, s0, s1, sl, w, l; for (m = floor((x0 - 3) / cw); m * cw < x1 + 3; m++) for (k = floor((yBot - 2) / ch); k * ch < top + 0.5; k++) {
      h = hash(m * 3 + seed, k); if (h < 0.34) continue; h2 = hash(k + 11, m + seed); x = m * cw + h2 * cw; y = k * ch + h * ch; s0 = gy(src, x - 0.5); s1 = gy(src, x + 0.5); sl = s0 == null || s1 == null ? 0 : (s1 - s0) * clamp(1.15 - ((s0 + s1) / 2 - y) * 0.2, 0, 1); l = (0.7 + h2 * 1.1) * sz; w = (0.07 + h * 0.13) * sz; q.fillStyle = rgba(h2 < 0.52 ? dk : lt, a * (0.35 + h * 0.65)); q.beginPath();
      q.moveTo(x - l, y - l * sl); q.lineTo(x - l * 0.6, y - l * 0.6 * sl + w); q.lineTo(x + l * 0.5, y + l * 0.5 * sl + w * 0.8); q.lineTo(x + l, y + l * sl); q.lineTo(x + l * 0.4, y + l * 0.4 * sl - w); q.lineTo(x - l * 0.7, y - l * 0.7 * sl - w * 0.6); q.fill();
    }
  }
  // sand lying on the road: thick in the hollows, thin on the humps, its lower border torn; runs down the wall here and there
  function sandCap(q, src, x0, x1, seed, sc, thin) {
    var x, y, d, st = 0.35, i, pts = [], h; function dep(x) { return thin * (0.42 + 0.34 * sin(x * 0.37 + seed) + 0.22 * sin(x * 0.93 + seed * 2) + 0.2 * hash(round(x / 0.35), seed)); }
    [[shade(sc, -0.3), 1.45], [sc, 1], [shade(sc, 0.26), 0.45]].forEach(function (z) { q.fillStyle = z[0]; q.beginPath(); i = 0; pts = []; for (x = floor((x0 - 1) / st) * st; x < x1 + 1.2; x += st) { y = gy(src, clamp(x, src[0][0], src[src.length - 1][0])); if (y == null) continue; if (i++) q.lineTo(x, y + 0.3); else q.moveTo(x, y + 0.3); d = max(0.08, dep(x)) * z[1]; pts.push(x, y - d); } for (i = pts.length - 2; i >= 0; i -= 2) q.lineTo(pts[i], pts[i + 1]); q.fill(); });
    for (i = floor((x0 - 1) / 4.3); i * 4.3 < x1 + 1; i++) { h = hash(i, seed + 21); if (h > 0.42) continue; x = i * 4.3 + h * 9; y = gy(src, x); if (y == null) continue; d = 1 + hash(i, 5) * 2.6; q.fillStyle = sc; q.beginPath(); var hw1 = 0.12 + 0.2 * hash(i, 8); q.moveTo(x - hw1 - 0.1, y - 0.2); q.lineTo(x + hw1 + 0.2, y - 0.2); q.lineTo(x + hw1, y - thin * 0.6); q.lineTo(x + 0.1, y - 0.3 - d * 0.5); q.lineTo(x + 0.15, y - d); q.lineTo(x + 0.02, y - d - 0.5); q.lineTo(x - 0.08, y - d * 0.6); q.fill(); q.fillStyle = shade(sc, 0.35); q.beginPath(); q.moveTo(x, y - 0.2); q.lineTo(x + hw1, y - 0.2); q.lineTo(x + 0.08, y - d * 0.7); q.fill(); }
  }
  function wall(q, id, yBot, x0, x1, top) { var e = pic(id), m, k; if (!e || !e.ready) return false; for (m = floor((x0 - 1) / 11.2); m * 11.2 < x1 + 1; m++) for (k = floor((yBot - 2) / 5.6); k * 5.6 < top + 1; k++) { q.save(); q.translate(m * 11.2, k * 5.6 + 5.6); q.scale(1, -1); q.drawImage(e.img, 0, 0, 11.21, 5.61); q.restore(); } return true; }
  // behind the glass wall of serra_robot (level.leap) the metal ends: bare rock and sand in the one orange of that place
  var LEAPP = { ground: '#a8542a', groundTop: '#f2a85a', rock: '#5a2416' };
  function ground(q, seg, yBot, x0, x1, L) {
    var lp = L.level && L.level.leap, gx = lp ? lp.glassX - 4.2 : 1e9, r;
    if (x1 <= gx) return groundOf(q, seg, yBot, x0, x1, L);
    if (x0 >= gx) return groundOf(q, seg, yBot, x0, x1, L, LEAPP);
    r = groundOf(q, seg, yBot, x0, x1, L); q.save(); q.beginPath(); q.rect(gx, yBot - 5, x1 - gx + 2, 400); q.clip(); groundOf(q, seg, yBot, x0, x1, L, LEAPP); q.restore(); return r;
  }
  function groundOf(q, seg, yBot, x0, x1, L0, PX) {
    var L = PX ? { def: L0.def, seed: L0.seed, deep: RB.renderPlaces ? RB.renderPlaces.LEAP_DEEP : L0.deep } : L0;
    var th = L.def.theme; if (th !== 'futuro' && th !== 'orologio') return false;
    var p = seg.pts, src = seg.src, n = p.length, P = PX || palFor(L.def), seed = L.seed, no = levelNo(L.def), top = -Infinity, i, k, m, x, y, h, a = src[0][0], b = src[src.length - 1][0], fut = th === 'futuro' && !PX, sand = no === 73 || !!PX;
    function path(d) { q.beginPath(); q.moveTo(p[0][0], p[0][1] + d); for (var z = 1; z < n; z++) q.lineTo(p[z][0], p[z][1] + d); }
    function st(w, cc, d) { q.lineWidth = w; q.strokeStyle = cc; path(d || 0); q.stroke(); }
    for (i = 0; i < n; i++) if (p[i][1] > top) top = p[i][1];
    q.save(); path(0); q.lineTo(p[n - 1][0], yBot - 2); q.lineTo(p[0][0], yBot - 2); q.closePath(); q.clip(); q.fillStyle = L.deep; q.fillRect(x0 - 1, yBot - 2, x1 - x0 + 2, top - yBot + 4); q.lineJoin = 'round'; q.lineCap = 'butt';
    if (fut) {
      var ac = ['#3fe0f0', '#ff4fb0', '#3fe0f0', '#ff4fb0', '#3fe0f0'][(no - 66 + 5) % 5], wl = mix('#4d6a70', P.rock, 0.35), sc = P.ground; // old road plates under the sand
      st(9, mix(L.deep, wl, 0.35)); st(5, mix(L.deep, wl, 0.65)); st(2.6, wl); gbrush(q, src, x0, x1, yBot, top, seed, '#0c2630', '#c79a72', 0.2, 1.25);
      if (wall(q, 'tl_futuro', yBot, x0, x1, top)) { st(14, rgba(L.deep, 0.22)); st(9, rgba(L.deep, 0)); } else for (k = floor((yBot - 2) / 1.4); k * 1.4 < top + 1; k++) for (m = floor((x0 - 3) / 2.8); m * 2.8 < x1 + 3; m++) { // plates
        x = m * 2.8 + (k & 1) * 1.4; y = k * 1.4; h = hash(m, k + seed); q.fillStyle = h < 0.4 ? 'rgba(240,190,140,0.09)' : 'rgba(6,28,36,0.14)'; q.fillRect(x, y, 2.8, 1.4); q.fillStyle = 'rgba(2,2,20,0.4)'; q.fillRect(x, y, 2.8, 0.045); q.fillRect(x, y, 0.045, 1.4); q.fillStyle = 'rgba(255,215,165,0.2)'; q.fillRect(x + 0.05, y + 1.32, 2.7, 0.04);
        q.fillStyle = 'rgba(255,220,180,0.24)'; q.fillRect(x + 0.16, y + 0.16, 0.07, 0.07); q.fillRect(x + 2.56, y + 0.16, 0.07, 0.07); q.fillRect(x + 0.16, y + 1.16, 0.07, 0.07); q.fillRect(x + 2.56, y + 1.16, 0.07, 0.07);
        if (h > 0.84) { q.fillStyle = '#0a1c24'; q.fillRect(x + 0.6, y + 0.36, 1.5, 0.66); for (i = 0; i < 5; i++) { q.fillStyle = rgba(ac, hash(m + i, k) < 0.45 ? 0.12 : 0.85); q.fillRect(x + 0.7 + i * 0.28, y + 0.46, 0.18, 0.46); } }
        else if (h > 0.7) { q.strokeStyle = rgba(ac, 0.42); q.lineWidth = 0.05; q.beginPath(); q.moveTo(x + 0.3, y + 0.5); q.lineTo(x + 1.0, y + 0.5); q.lineTo(x + 1.3, y + 0.9); q.lineTo(x + 2.4, y + 0.9); q.stroke(); q.fillStyle = ac; q.fillRect(x + 2.36, y + 0.84, 0.12, 0.12); q.fillRect(x + 0.24, y + 0.44, 0.12, 0.12); }
      }
      st(1.5, 'rgba(8,28,36,0.3)'); st(0.24, rgba(ac, 0.28), -0.86); st(0.1, ac, -0.86); st(0.03, '#fff4e0', -0.86); sandCap(q, src, x0, x1, seed, sc, 0.95); gbrush(q, src, x0, x1, top - 1.4, top, seed + 5, shade(sc, -0.4), shade(sc, 0.5), 0.12, 0.6); st(0.26, P.groundTop); st(0.09, shade(P.groundTop, 0.6));
    } else if (sand) {
      st(10, mix(L.deep, P.ground, 0.4)); st(6, mix(L.deep, P.ground, 0.72)); st(3, P.ground); gbrush(q, src, x0, x1, yBot, top, seed, shade(P.ground, -0.55), shade(P.ground, 0.5), 0.24, 1.3);
      for (k = 1; k < 9; k++) { q.lineWidth = 0.05 + hash(k, 2) * 0.12; q.strokeStyle = k & 1 ? 'rgba(255,236,176,0.16)' : 'rgba(90,44,10,0.2)'; path(-0.35 - k * 0.42 - hash(k, seed) * 0.2); q.stroke(); }
      for (m = floor(x0 / 3.1); m * 3.1 < x1 + 2; m++) { h = hash(m, seed + 3); if (h > 0.42) continue; x = m * 3.1 + h * 3; y = gy(src, x); if (y == null) continue; q.save(); q.translate(x, y - 1.3 - hash(m, 4) * 2.2); q.rotate(h * 9); q.fillStyle = rgba(shade(P.ground, -0.5), 0.8); q.beginPath(); i = 0.3 + hash(m, 6) * 0.3; gearPath(q, i, 9, i * 0.22); q.arc(0, 0, i * 0.4, 0, TAU, true); q.fill('evenodd'); q.restore(); }
      st(0.6, 'rgba(120,64,14,0.16)'); st(0.34, P.groundTop); st(0.1, shade(P.groundTop, 0.55));
    } else {
      var C = P.ground, cold = no === 74; st(9, mix(L.deep, C, 0.32)); st(5.4, mix(L.deep, C, 0.6)); st(2.8, C); gbrush(q, src, x0, x1, yBot, top, seed, '#1d0d38', '#e8b070', 0.2, 1.2);
      if (!wall(q, 'tl_orologio', yBot, x0, x1, top)) for (m = floor((x0 - 3) / 2.6); m * 2.6 < x1 + 3; m++) { // engraved brass plates with wheels behind little windows
        x = m * 2.6; h = hash(m, seed + 1); y = gy(src, clamp(x + 1.3, a, b)); if (y == null) continue; q.fillStyle = 'rgba(24,10,44,0.5)'; q.fillRect(x, yBot - 2, 0.05, 40); q.fillStyle = 'rgba(255,230,160,0.2)'; q.fillRect(x + 0.05, yBot - 2, 0.04, 40); q.fillStyle = h < 0.5 ? 'rgba(255,224,150,0.05)' : 'rgba(30,10,0,0.08)'; q.fillRect(x, yBot - 2, 2.6, 40);
        for (k = 0; k < 6; k++) { q.fillStyle = 'rgba(30,14,2,0.6)'; q.beginPath(); q.arc(x + 0.2, y - 0.9 - k * 1.0, 0.075, 0, TAU); q.fill(); q.fillStyle = 'rgba(255,238,190,0.5)'; q.beginPath(); q.arc(x + 0.22, y - 0.88 - k * 1.0, 0.035, 0, TAU); q.fill(); }
        if (h > 0.36 && x + 0.5 > a && x + 2.4 < b) { k = 0.62 + hash(m, 9) * 0.26; q.save(); q.translate(x + 1.35, y - 2.0 - hash(m, 7) * 1.4); q.fillStyle = shade(C, -0.35); q.beginPath(); q.arc(0, 0, k + 0.13, 0, TAU); q.fill(); q.fillStyle = '#1a0c30'; q.beginPath(); q.arc(0, 0, k + 0.03, 0, TAU); q.fill(); q.rotate(h * 20); q.scale(k * 0.92, k * 0.92); gearPaint(q, 1, 12, 5, cold ? '#8088b4' : ['#d9a441', '#b87333', '#c9c2b0'][floor(h * 31) % 3]); q.restore(); q.strokeStyle = 'rgba(255,240,200,0.4)'; q.lineWidth = 0.05; q.beginPath(); q.arc(x + 1.35, y - 2.0 - hash(m, 7) * 1.4, k + 0.1, 0.2, 1.9); q.stroke(); }
      }
      st(1.4, 'rgba(0,0,0,0.2)'); st(0.86, shade(C, -0.55));
      for (m = floor((x0 - 1) / 0.42); m * 0.42 < x1 + 1; m++) { x = m * 0.42; y = gy(src, x + 0.12); if (y == null) continue; q.fillStyle = shade(C, 0.08); q.fillRect(x, y - 0.44, 0.24, 0.24); } // tooth row under the rim
      sandCap(q, src, x0, x1, seed, mix('#cf9450', C, 0.15), 0.42); st(0.3, P.groundTop); st(0.09, shade(P.groundTop, 0.55));
    }
    i = q.createLinearGradient(0, yBot, 0, yBot + 4); i.addColorStop(0, L.deep); i.addColorStop(0.12, L.deep); i.addColorStop(1, rgba(L.deep, 0)); q.fillStyle = i; q.fillRect(x0 - 1, yBot - 2, x1 - x0 + 2, 6);   // melts into the flat fill below the tile
    if (seg.capL) { q.fillStyle = rgba(TON[0], 0.3); q.fillRect(a, yBot - 2, 0.5, 60); q.fillStyle = fut ? 'rgba(255,212,158,0.7)' : 'rgba(255,226,150,0.5)'; q.fillRect(a, yBot - 2, 0.07, 60); }
    if (seg.capR) { q.fillStyle = rgba(TON[0], 0.3); q.fillRect(b - 0.5, yBot - 2, 0.5, 60); q.fillStyle = fut ? 'rgba(255,212,158,0.7)' : 'rgba(255,226,150,0.5)'; q.fillRect(b - 0.07, yBot - 2, 0.07, 60); }
    q.restore(); return true;
  }

  // ================================================================== deco. DEC[kind] = {w, h, paint (metres, y up, foot = 0,0), live(x, u, t, seed, V, X, Y)}
  var dspr = {}, dppm = 0;
  function freeDeco() { for (var k in dspr) free(dspr[k].cv); dspr = {}; }
  var HAZY = { palisade: 0.34, siege_tower: 0.22, toy_key: 0.12, broken_dial: 0.12, hydroponic: 0.12 }; // big things right behind the rider stay lighter than he is
  function decoSprite(kind, D, va, ppm) {
    var key = kind + va, s = dspr[key], d = clamp(round(ppm), 40, 130), cv, x, pg0 = g, im; if (s && (s.art || !s.want)) return s; im = pic('dc_' + kind + va) || kind === 'hourglass' && pic('deco/hourglass') || pic('dc_' + kind); if (im && im.ready) { if (s) free(s.cv); cv = fitPic(im, d / 60); var A = AREQ && ASET[AREQ.n]; if (HAZY[kind] && A && (x = c2d(cv))) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = A.deco && HAZY[kind] > 0.2 ? A.deco[1] : HAZY[kind]; x.fillStyle = A.deco ? A.deco[0] : A.hz ? A.hz[0] : A.k; x.fillRect(0, 0, cv.width, cv.height); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; } return (dspr[key] = { cv: cv, w: im.w / 60, h: im.h / 60, art: true }); } if (s) return s; if (D.w * d > 1400) d = 1400 / D.w; if (D.h * d > 1400) d = 1400 / D.h;
    cv = mk(D.w * d, D.h * d); x = c2d(cv); if (!x) return null; g = x; try { x.setTransform(d, 0, 0, -d, cv.width / 2, cv.height - 0.1 * d); x.lineCap = 'round'; x.lineJoin = 'round'; D.paint(va); } finally { g = pg0; } paintOver(cv, { s: max(4, d * 0.12), seed: va + 3, amt: 15, fine: 0.4, rim: TON[2], sh: TON[0], flow: PI / 2 - 0.1 }); return (dspr[key] = { cv: cv, w: D.w, h: D.h, want: !!im && !im.failed });
  }
  // baked pieces (60 units = 1 m): the entry or null; fitPic = a copy at the size of the screen, so that a frame only copies pixels
  function pic(id) { return hasArt(id) ? RB.paint.art(aid(id)) : null; }
  function fitPic(e, k) { var w = max(1, round(e.w * k)), h = max(1, round(e.h * k)), q = min(1, e.img.width / w), cv = mk(round(w * q), round(h * q)), x = c2d(cv); if (x) { if ('imageSmoothingQuality' in x) x.imageSmoothingQuality = 'high'; x.drawImage(e.img, 0, 0, cv.width, cv.height); } return cv; }
  var PMAP = { arm: 'pc_arm', bob: 'pc_bob', 'hang#b8402c': 'pc_hang0', 'hang#2f6f8a': 'pc_hang1', 'hang#d9a441': 'pc_hang2', 'hang#6f7f3a': 'pc_hang3', shassedio: 'sh_assedio', shfuturo: 'sh_futuro', shorologio: 'sh_orologio' };
  function loose(id, d) { var k = '_a' + id, s = dspr[k], e; if (s) return s; e = pic(id); if (!e || !e.ready) return null; return (dspr[k] = { cv: fitPic(e, clamp(round(d || dppm || 60), 40, 130) / 60), w: e.w / 60, h: e.h / 60, px: e.px / 60, py: e.py / 60 }); }
  // what moves on top of the baked decos where it differs from the drawn ones
  var ALV = {
    holo_palm: function (x, u, t, s) { var p = loose('pc_palm'), i, n = 9, h, f, sw, gl = sin(t * 31 + s) > 0.86 && sin(t * 0.7 + s) > 0.7; if (!p) return; t = twos(t); h = p.cv.height / n; x.globalAlpha = 0.11; x.fillStyle = '#48e0c0'; x.beginPath(); x.moveTo(-0.3 * u, -0.45 * u); x.lineTo(-1.3 * u, -5 * u); x.lineTo(1.3 * u, -5 * u); x.lineTo(0.3 * u, -0.45 * u); x.fill(); x.globalAlpha = gl ? 0.35 : 0.68; for (i = 0; i < n; i++) { f = 1 - i / n; sw = sin(t * 0.9 + s) * 0.2 * f * f * u + (gl && i % 3 === 1 ? 0.18 * u : 0); x.drawImage(p.cv, 0, i * h, p.cv.width, h, -p.w * u / 2 + sw, -(p.h + 0.36 - i * p.h / n) * u, p.w * u, p.h * u / n + 1); } x.globalAlpha = 1; },
    data_pylon: function (x, u, t, s) { var i, y, j, r; t = twos(t); x.fillStyle = '#8ff4ff'; for (i = 0; i < 2; i++) { y = (t * 0.4 + i / 2) % 1; r = (0.95 - y * 0.35) * u; x.globalAlpha = (1 - y) * 0.8; for (j = 0; j < 5; j++) dab(x, cos(j * 0.62 + 0.33) * r, -(0.6 + y * 6.8) * u + sin(j * 0.62 + 0.33) * 0.17 * u, -cos(j * 0.62 + 0.33) * 0.3, 0.42 * u, 0.07 * u, j & 1 ? '#3fe0ee' : '#c8faff'); } x.globalCompositeOperation = 'lighter'; glowAt(x, '#ff5a48', 0, -8.0 * u, 0.7 * u, 0.5 + 0.4 * sin(t * 3 + s)); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; },
    clock_post: function (x, u, t, s) { hands2(x, 0, -4.9 * u, 0.86 * u, t + s * 7, '#3a2040'); },
    hourglass: function (x, u, t, s) { var i, y; t = twos(t); for (i = 0; i < 6; i++) { y = (t * 0.9 + i / 6) % 1; dab(x, (hash(i, 3) - 0.5) * 0.07 * u, -(2.4 - y * 1.25) * u, PI / 2, 0.24 * u, 0.05 * u, i & 1 ? '#fff0c0' : '#d8903c'); } for (i = 0; i < 4; i++) dab(x, (hash(i + floor(t * 12), 5) - 0.5) * 0.7 * u, -(1.12 + 0.12 * hash(i, floor(t * 12))) * u, 0.4 * (i - 1.5), 0.16 * u, 0.05 * u, '#ffe6a4'); },
    candle: function (x, u, t, s) { x.globalCompositeOperation = 'lighter'; glowAt(x, '#ffb040', 0, -2.0 * u, 1.7 * u, 0.3 + 0.05 * sin(t * 7 + s)); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; (s % 2 ? [[-0.4, 1.3], [0.38, 0.9], [0, 2.0]] : [[-0.3, 1.6], [0.3, 1.05]]).forEach(function (q, i) { flame(x, q[0] * u, -(0.4 + q[1]) * u, 0.42 * u, t * 0.7, s + i * 2); }); }
  };
  // a painted loose piece (metres, y down, 0,0 = top left) for things that move
  function pspr(key, w, h, draw, o) {
    var am = PMAP[key] || (key.indexOf('gan') === 0 ? 'gn_' + key.replace(/^gan([a-z]+).*/, '$1') : null), ap = am && loose(am); if (ap) return ap.cv; key = '_p' + key; var s = dspr[key], d = clamp(round(dppm || 60), 40, 130), cv, x, pg0 = g; if (s) return s.cv; if (h * d > 1400) d = 1400 / h; cv = mk(w * d, h * d); x = c2d(cv); if (x) { x.setTransform(d, 0, 0, d, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round'; g = x; try { draw(x); } finally { g = pg0; } o = o || {}; paintOver(cv, { s: max(4, d * 0.12), seed: 11, amt: 15, fine: 0.4, rim: TON[2], sh: TON[0], flow: o.flow == null ? PI / 2 - 0.1 : o.flow }); }
    dspr[key] = { cv: cv }; return cv;
  }
  function wood(x, y, w, h, k) { B(x, y, w, h, k); for (var i = 1; i < 4; i++) Bf(x + (w > h ? 0 : w * i / 4), y + (w > h ? h * i / 4 : 0), w > h ? w : 0.02, w > h ? 0.02 : h, 'rgba(30,12,2,0.28)'); }
  function plank(x1, y1, x2, y2, t, k) { T(x1, y1, x2, y2, t, k); }
  function brass(y0, y1, k) { return grad(0, y0, 0, y1, [0, shade(k, -0.45), 0.5, k, 1, shade(k, 0.4)]); }
  function wheelW(x, y, r) { Ci(x, y, r, '#2f1d10'); Ri(x, y, r * 0.86, r * 0.2, '#6f4829'); for (var i = 0; i < 4; i++) { var a = i * PI / 4; Ln([x - cos(a) * r * 0.8, y - sin(a) * r * 0.8, x + cos(a) * r * 0.8, y + sin(a) * r * 0.8], r * 0.13, '#8a5c36'); } Ri(x, y, r * 0.98, r * 0.07, '#4a4d54'); Rv(x, y, r * 0.2, '#8d939c'); }
  function keyShape(s, k) { // wind-up key, shaft to the right end at 0,0; bow on the left
    T(0, 0, -s, 0, s * 0.17, shade(k, -0.12)); Ri(-s * 1.24, s * 0.36, s * 0.3, s * 0.19, shade(k, -0.4)); Ri(-s * 1.24, -s * 0.36, s * 0.3, s * 0.19, shade(k, -0.4)); Ri(-s * 1.24, s * 0.37, s * 0.3, s * 0.13, k); Ri(-s * 1.24, -s * 0.35, s * 0.3, s * 0.13, k); Ar(-s * 1.24, s * 0.38, s * 0.31, 0.5, 2.6, s * 0.035, shade(k, 0.6)); Ar(-s * 1.24, -s * 0.34, s * 0.31, 0.5, 2.6, s * 0.035, shade(k, 0.6)); B(-s * 0.3, -s * 0.15, s * 0.14, s * 0.3, k);
  }
  function plinthR(w, h, k) { B(-w / 2, 0, w, h * 0.5, shade(k, -0.12)); B(-w * 0.43, h * 0.5, w * 0.86, h * 0.5, k); Bf(w * 0.2, 0, w * 0.3, h * 0.5, 'rgba(255,240,200,0.12)'); }
  var DEC = {
    siege_tower: { w: 6.6, h: 10.4, foot: [2.2, 2], paint: function (va) {
      var i, k = '#7a5130', y; Pg([-1.9, 0.5, -1.45, 8.3, 1.45, 8.3, 1.9, 0.5], '#4a2e1a'); // hide-covered body
      for (i = 0; i < 9; i++) { y = 0.55 + i * 0.86; var e = 1.9 - 0.45 * i / 9; Pg([-e, y, -e + 0.045, y + 0.82, e - 0.045, y + 0.82, e, y], i % 3 === 1 ? '#8b5f38' : i % 3 === 2 ? '#74492a' : '#815433'); Bf(-e + 0.05, y + 0.76, 2 * e - 0.1, 0.05, 'rgba(255,220,160,0.28)'); Bf(-e, y, 2 * e, 0.06, 'rgba(20,8,0,0.45)'); for (var j = 0; j < 6; j++) { Rv(-e + 0.25 + j * (2 * e - 0.5) / 5, y + 0.4, 0.045, '#9a9fa6'); } }
      Pg([0.55, 0.5, 0.5, 8.3, 1.45, 8.3, 1.9, 0.5], 'rgba(255,214,150,0.14)'); Pg([-1.9, 0.5, -1.45, 8.3, -1.0, 8.3, -1.2, 0.5], 'rgba(20,6,0,0.22)');
      [2.2, 4.4, 6.5].forEach(function (yy) { Bf(-0.52, yy, 1.04, 0.72, '#1a0d06'); Bf(-0.52, yy, 1.04, 0.12, '#ffb24a'); Bf(-0.4, yy + 0.12, 0.8, 0.12, 'rgba(255,150,50,0.35)'); B(-0.62, yy - 0.12, 1.24, 0.12, '#a87848'); B(-0.62, yy + 0.72, 1.24, 0.1, '#a87848'); });
      T(-1.86, 0.5, 1.5, 8.2, 0.14, '#5d3b20'); T(1.86, 0.5, -1.5, 8.2, 0.14, '#6b4526'); T(-1.93, 0.5, -1.48, 8.4, 0.2, '#6b4526'); T(1.93, 0.5, 1.48, 8.4, 0.2, '#94683e');
      wood(-1.85, 8.25, 3.7, 0.26, '#8b5f38'); for (i = 0; i < 5; i++) wood(-1.8 + i * 0.78, 8.5, 0.5, 0.62, i & 1 ? '#8b5f38' : '#7a5130'); T(1.5, 7.2, 3.0, 8.7, 0.16, '#94683e'); Ln([1.5, 8.5, 2.98, 8.72], 0.045, '#c9b48a'); // drawbridge
      wood(-2.15, 0.36, 4.3, 0.3, '#5d3b20'); wheelW(-1.45, 0.48, 0.5); wheelW(1.45, 0.48, 0.5); wheelW(0, 0.44, 0.44); T(0, 8.4, 0, 10.2, 0.09, '#4a2f1c');
      g.save(); g.translate(-1.72, 4.9); Rv(0, 0, 0.3, '#b98630'); g.restore();
    }, live: function (x, u, t) { keyLive(-1.8 * u, -4.9 * u, 1.05 * u, t * 0.9, x); cloth(x, 0, -10.1 * u, 1.35 * u, 0.7 * u, t, '#b8402c', '#f0d9a0'); } },
    palisade: { w: 5.2, h: 3.0, foot: [2.3, 0], paint: function (va) {
      for (var i = 0; i < 13; i++) { var x = -2.4 + i * 0.37, h = 1.9 + hash(i, va + 2) * 0.55, k = ['#7d5432', '#6b4527', '#8b6039'][floor(hash(i, va) * 3)], l = (hash(i, va + 5) - 0.5) * 0.12; Pg([x, -0.1, x + l, h, x + l + 0.17, h + 0.36, x + l + 0.34, h, x + 0.34, -0.1], shade(k, -0.3)); Pg([x + 0.03, -0.1, x + l + 0.03, h, x + l + 0.17, h + 0.3, x + l + 0.26, h, x + 0.26, -0.1], k); Pg([x + 0.2, -0.1, x + l + 0.2, h, x + l + 0.18, h + 0.3, x + l + 0.29, h, x + 0.29, -0.1], 'rgba(255,220,160,0.3)'); Ln([x + 0.12, 0.3, x + 0.14 + l * 0.5, h * 0.7], 0.018, 'rgba(30,12,2,0.4)'); }
      T(-2.45, 1.5, 2.45, 1.42, 0.13, '#5d3b20'); T(-2.45, 0.62, 2.45, 0.66, 0.13, '#5d3b20'); for (i = 0; i < 6; i++) { Ln([-2.2 + i * 0.86, 1.36, -2.05 + i * 0.86, 1.6], 0.05, '#c9b48a'); Ln([-2.05 + i * 0.86, 1.36, -2.2 + i * 0.86, 1.6], 0.05, '#c9b48a'); }
      if (va) { Ci(1.2, 1.05, 0.42, '#5a3a22'); Ri(1.2, 1.05, 0.4, 0.07, '#a7adb5'); Rv(1.2, 1.05, 0.12, '#c9a04a'); for (i = 0; i < 6; i++) Rv(1.2 + cos(i) * 0.28, 1.05 + sin(i) * 0.28, 0.03, '#c9ced6'); }
    } },
    torch: { w: 1.6, h: 3.4, foot: [0.25, 0], paint: function () { T(0, 0, 0, 2.3, 0.13, '#5d3b20'); T(-0.42, 0, 0, 0.75, 0.08, '#6b4526'); T(0.42, 0, 0, 0.75, 0.08, '#7d5432'); Pg([-0.16, 2.18, -0.33, 2.62, 0.33, 2.62, 0.16, 2.18], '#2b2d32'); Ln([-0.33, 2.62, 0.33, 2.62], 0.06, '#7d838c'); Ln([-0.24, 2.4, 0.24, 2.4], 0.05, '#565b63'); for (var i = 0; i < 4; i++) Ci(-0.2 + i * 0.13, 2.64, 0.08, i & 1 ? '#ff8a2a' : '#4a2010'); Ln([-0.07, 1.4, 0.07, 1.5], 0.04, '#c9b48a'); Ln([-0.07, 1.5, 0.07, 1.6], 0.04, '#c9b48a'); },
      live: function (x, u, t, s, V) { x.globalCompositeOperation = 'lighter'; glowAt(x, '#ff8a2a', 0, -3 * u, 1.9 * u, 0.42 + 0.08 * sin(t * 11 + s)); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; flame(x, 0, -2.62 * u, 0.85 * u, t, s); }, light: [2.9, 3.2, 0.3, 0] },
    banner_plain: { w: 1.4, h: 4.8, foot: [0.2, 0], paint: function () { T(0, 0, 0, 4.4, 0.1, '#6b4526'); T(-0.05, 4.1, 1.15 - 0.5, 4.1, 0.07, '#8b5f38'); Ci(0, 4.5, 0.12, '#d9a441'); Ci(0.03, 4.53, 0.05, '#fff0b8'); Pg([-0.35, 0, 0, 0.5, 0.35, 0], '#8a6f52'); },
      live: function (x, u, t, s) { hang(x, 0.06 * u, -4.06 * u, 1.05 * u, 2.3 * u, t + s, ['#b8402c', '#2f6f8a', '#d9a441', '#6f7f3a'][s % 4]); } },
    cannonballs: { w: 2.6, h: 1.7, foot: [1.0, 1], paint: function () { wood(-1.1, 0, 2.2, 0.16, '#6b4526'); [[-0.75, 0.38], [-0.25, 0.38], [0.25, 0.38], [0.75, 0.38], [-0.5, 0.79], [0, 0.79], [0.5, 0.79], [-0.25, 1.2], [0.25, 1.2]].forEach(function (q) { Ci(q[0], q[1], 0.245, '#17181b'); El(q[0] + 0.02, q[1] + 0.03, 0.21, 0.2, 0, '#33363c'); El(q[0] + 0.07, q[1] + 0.09, 0.11, 0.08, 0.6, '#6b7078'); Ci(q[0] + 0.1, q[1] + 0.12, 0.035, '#dfe4ea'); }); T(1.02, 0.1, 1.18, 1.3, 0.05, '#8b5f38'); Ci(1.19, 1.36, 0.09, '#c9b48a'); } },
    toy_key: { w: 5.4, h: 4.4, foot: [0.9, 0], paint: function (va) { plinthR(2.2, 0.5, '#b7936a'); Pg([-0.72, 0.5, -0.5, 1.6, 0.5, 1.6, 0.72, 0.5], '#6a4a26'); Pg([0.1, 0.5, 0.1, 1.6, 0.5, 1.6, 0.72, 0.5], '#8f6836'); Ci(0, 2.0, 0.66, '#5a3b16'); Ci(0, 2.0, 0.56, '#c08a34'); Ri(0, 2.0, 0.5, 0.05, '#f0cf7a'); for (var i = 0; i < 8; i++) Rv(cos(i * TAU / 8) * 0.44, 2 + sin(i * TAU / 8) * 0.44, 0.05, '#e8c066'); g.save(); g.translate(0.3, 2.0); g.restore(); },
      live: function (x, u, t, s) { keyLive(0, -2.0 * u, 1.55 * u, tick(t * 0.8 + s) * 0.9, x); } },
    neon_sign: { w: 3.8, h: 5.4, foot: [0.35, 0], paint: function (va) {
      T(-0.9, 0, -0.9, 4.8, 0.16, '#3c5860'); T(0.9, 0, 0.9, 4.8, 0.16, '#587078'); B(-1.05, 0, 0.3, 0.3, '#28444e'); B(0.75, 0, 0.3, 0.3, '#28444e'); var W = ['PASTIZZI', 'STUFATO', 'BENZINA', 'GELATO'][va % 4], k = NEON[va % 5], i;
      B(-1.6, 2.5, 3.2, 2.3, '#0c222a'); g.strokeStyle = rgba(k, 0.28); g.lineWidth = 0.26; g.strokeRect(-1.5, 2.6, 3.0, 2.1); g.strokeStyle = k; g.lineWidth = 0.07; g.strokeRect(-1.5, 2.6, 3.0, 2.1); g.strokeStyle = shade(k, 0.75); g.lineWidth = 0.025; g.strokeRect(-1.5, 2.6, 3.0, 2.1);
      g.save(); g.translate(0, 3.05); g.scale(0.005, -0.005); g.font = '700 100px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; var fw = min(1, 540 / (g.measureText(W).width || 1)); g.scale(fw, 1); g.lineWidth = 26; g.strokeStyle = rgba(k, 0.3); g.strokeText(W, 0, 0); g.lineWidth = 11; g.strokeStyle = k; g.strokeText(W, 0, 0); g.fillStyle = shade(k, 0.82); g.fillText(W, 0, 0); g.restore(); // picture above the word
      var q = NEON[(va + 2) % 5]; [[0.16, rgba(q, 0.3)], [0.055, q], [0.02, '#fff']].forEach(function (z) { if (va % 4 === 0) { g.lineWidth = z[0]; g.strokeStyle = z[1]; g.beginPath(); g.ellipse(0, 3.95, 0.72, 0.3, 0, 0, TAU); g.stroke(); Ln([-0.4, 3.85, -0.2, 4.1, 0, 3.85, 0.2, 4.1, 0.4, 3.85], z[0], z[1]); } else if (va % 4 === 1) { Ar(0, 4.1, 0.55, PI, TAU, z[0], z[1]); Ln([-0.75, 4.1, 0.75, 4.1], z[0], z[1]); Qd(-0.2, 4.22, -0.05, 4.32, -0.2, 4.48, z[0], z[1]); Qd(0.2, 4.22, 0.35, 4.32, 0.2, 4.48, z[0], z[1]); } else if (va % 4 === 2) { Ln([-0.35, 3.55, -0.35, 4.4, 0.2, 4.4, 0.2, 3.55, -0.35, 3.55], z[0], z[1]); Ln([0.2, 3.8, 0.45, 3.8, 0.45, 4.2, 0.3, 4.35], z[0], z[1]); } else { Ln([-0.35, 4.0, 0, 3.5, 0.35, 4.0, -0.35, 4.0], z[0], z[1]); Ar(0, 4.02, 0.33, 0, PI, z[0], z[1]); } }); Bf(-1.6, 4.86, 3.2, 0.07, '#a3a694'); }, vars: 4,
      live: function (x, u, t, s) { var k = NEON[(s % 4) % 5], f = sin(t * 27 + s) > 0.6 && sin(t * 1.3 + s) > 0.8; x.globalCompositeOperation = 'lighter'; glowAt(x, k, 0, -3.7 * u, 2.9 * u, f ? 0.05 : 0.36); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; if (f) { x.fillStyle = 'rgba(8,4,28,0.6)'; x.fillRect(-1.6 * u, -4.8 * u, 3.2 * u, 2.3 * u); } }, light: [3.6, 3.6, 0.3, 1] },
    holo_palm: { w: 5.2, h: 6.4, foot: [0.45, 0], paint: function () { B(-0.6, 0, 1.2, 0.26, '#28444e'); B(-0.42, 0.26, 0.84, 0.2, '#587078'); Gl(-0.34, 0.42, 0.68, 0.06, '#59ffd0'); }, live: function (x, u, t, s) {
      var i, j, a, y, sw = sin(t * 0.9 + s) * 0.18, gl = (sin(t * 31 + s) > 0.86 && sin(t * 0.7 + s) > 0.7) ? 0.18 : 0; x.globalCompositeOperation = 'lighter'; var q = x.createLinearGradient(0, -0.4 * u, 0, -5 * u); q.addColorStop(0, 'rgba(89,255,208,0.34)'); q.addColorStop(1, 'rgba(89,255,208,0)'); x.fillStyle = q; x.beginPath(); x.moveTo(-0.32 * u, -0.45 * u); x.lineTo(-1.7 * u, -5 * u); x.lineTo(1.7 * u, -5 * u); x.lineTo(0.32 * u, -0.45 * u); x.fill();
      x.lineCap = 'round'; function px(f) { return (0.36 * sin(f * 2.2) + sw * f * f + (f > 0.45 && f < 0.56 ? gl : 0)) * u; }
      for (j = -1; j <= 1; j += 2) { x.beginPath(); for (i = 0; i <= 12; i++) { a = i / 12; y = -(0.46 + a * 3.8) * u; x.lineTo(px(a) + j * (0.21 - 0.09 * a) * u, y); } x.strokeStyle = 'rgba(60,240,190,0.4)'; x.lineWidth = 0.15 * u; x.stroke(); x.strokeStyle = '#c8fff0'; x.lineWidth = 0.035 * u; x.stroke(); }
      x.strokeStyle = 'rgba(120,255,220,0.75)'; x.lineWidth = 0.045 * u; x.beginPath(); for (i = 0; i < 13; i++) { a = (i + 0.5) / 13; y = -(0.46 + a * 3.8) * u; var hw0 = (0.21 - 0.09 * a) * u; x.moveTo(px(a) - hw0, y + 0.05 * u); x.quadraticCurveTo(px(a), y - 0.1 * u, px(a) + hw0, y + 0.05 * u); } x.stroke();
      var tx = (0.36 * sin(2.2) + sw) * u, ty = -4.25 * u; for (i = 0; i < 9; i++) { a = -PI * 0.08 + i * PI * 1.16 / 8; var l = (1.5 + 0.35 * sin(i * 2.3)) * u, dx = cos(a) * l + sw * u, dy = -sin(a) * l * 0.75, dr = (0.35 + abs(cos(a)) * 0.75) * u; x.strokeStyle = i & 1 ? 'rgba(80,255,200,0.75)' : 'rgba(110,220,255,0.7)'; x.lineWidth = 0.075 * u; x.beginPath(); x.moveTo(tx, ty); x.quadraticCurveTo(tx + dx * 0.6, ty + dy * 1.25, tx + dx, ty + dy + dr); x.stroke(); x.lineWidth = 0.03 * u; x.beginPath(); for (j = 1; j < 8; j++) { var f = j / 8, bx = tx + dx * f * (1.2 - 0.2 * f), by = ty + dy * (2.5 * f * (1 - f) + f * f) + dr * f * f; x.moveTo(bx, by); x.lineTo(bx - 0.05 * u, by + (0.34 - 0.16 * f) * u); } x.stroke(); }
      x.fillStyle = 'rgba(255,120,220,0.85)'; for (i = 0; i < 3; i++) { x.beginPath(); x.arc(tx + (i - 1) * 0.17 * u, ty + 0.16 * u, 0.1 * u, 0, TAU); x.fill(); } y = ((t * 0.35 + s * 0.1) % 1); x.fillStyle = 'rgba(200,255,240,0.2)'; x.fillRect(-1.7 * u, -(0.5 + y * 5) * u, 3.4 * u, 0.1 * u); x.globalCompositeOperation = 'source-over'; }, light: [3.2, 3.4, 0.15, 2] },
    solar_tree: { w: 5.4, h: 6.6, foot: [0.4, 0], paint: function (va) { T(0, 0, 0.12, 3.4, 0.28, '#aaa696'); T(0.12, 3.2, -1.5, 4.7, 0.15, '#85908a'); T(0.12, 3.2, 1.6, 4.9, 0.15, '#c8baa0'); T(0.12, 3.3, 0.1, 5.5, 0.15, '#aaa696'); B(-0.4, 0, 0.8, 0.24, '#587078'); Gl(-0.02, 1.0, 0.1, 1.5, '#ffb53d');
      [[-1.55, 4.75, 0.28], [1.6, 4.95, -0.2], [0.05, 5.6, 0.05], [-0.75, 3.9, 0.36], [0.95, 4.0, -0.3]].forEach(function (q, i) { g.save(); g.translate(q[0], q[1]); g.rotate(q[2]); var w = i < 3 ? 1.75 : 1.15, h = i < 3 ? 0.72 : 0.5; Pg([-w / 2, -h * 0.3, -w * 0.36, h * 0.5, w * 0.6, h * 0.5, w / 2, -h * 0.3], '#0d1c4e'); g.fillStyle = grad(-w / 2, 0, w / 2, h, [0, '#1746b8', 0.5, '#2f7dff', 1, '#a9dcff']); pathOf([-w / 2 + 0.05, -h * 0.24, -w * 0.33, h * 0.44, w * 0.55, h * 0.44, w / 2 - 0.05, -h * 0.24]); g.fill(); for (var j = 1; j < 5; j++) Ln([-w / 2 + j * w / 5, -h * 0.24, -w * 0.33 + j * w * 0.18, h * 0.44], 0.022, 'rgba(210,235,255,0.6)'); Ln([-w * 0.42, h * 0.1, w * 0.52, h * 0.1], 0.022, 'rgba(210,235,255,0.6)'); Ln([-w / 2, -h * 0.3, w / 2, -h * 0.3], 0.05, '#e8d8b8'); g.restore(); }); },
      live: function (x, u, t, s) { var q = (t * 0.25 + s * 0.13) % 1; if (q < 0.3) { x.globalCompositeOperation = 'lighter'; glowAt(x, '#bfe6ff', (-1.8 + q * 11) * u, -5.0 * u, 0.6 * u, sin(q / 0.3 * PI) * 0.8); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; } } },
    robot_arm: { w: 2.4, h: 1.4, foot: [0.8, 0], paint: function () { B(-0.85, 0, 1.7, 0.34, '#28444e'); for (var i = 0; i < 5; i++) Pg([-0.8 + i * 0.34, 0.04, -0.63 + i * 0.34, 0.04, -0.5 + i * 0.34, 0.28, -0.67 + i * 0.34, 0.28], '#ffb53d'); Pg([-0.55, 0.34, -0.38, 0.95, 0.38, 0.95, 0.55, 0.34], '#dccbac'); Pg([0.08, 0.34, 0.1, 0.95, 0.38, 0.95, 0.55, 0.34], '#ffffff'); Gl(-0.2, 0.52, 0.12, 0.12, '#ff3fb4'); }, live: function (x, u, t, s) {
      var a = 1.9 + 0.35 * sin(t * 0.7 + s), b = a - 1.35 + 0.5 * sin(t * 0.9 + s * 2), X = 0, Y = -1.05 * u, x1 = cos(a) * 2.1 * u, y1 = Y - sin(a) * 2.1 * u, x2 = x1 + cos(b) * 1.75 * u, y2 = y1 - sin(b) * 1.75 * u, gr = 0.16 + 0.1 * sin(t * 2 + s), i, pp = g; g = x;
      var arm = pspr('arm', 2.4, 0.62, function () { Pg([0.1, 0.08, 1.2, 0.0, 2.3, 0.1, 2.36, 0.46, 1.1, 0.6, 0.06, 0.5], '#d9c6a2'); Pg([0.08, 0.34, 1.2, 0.36, 2.34, 0.3, 2.36, 0.46, 1.1, 0.6, 0.06, 0.5], '#4a6468'); Pg([0.14, 0.09, 1.2, 0.01, 2.28, 0.11, 1.2, 0.13], '#fff0cc'); Pg([0.75, 0.2, 1.7, 0.18, 1.62, 0.32, 0.7, 0.34], '#c4603a'); }, { flow: 0 });
      [[X, Y, x1, y1, 0.62], [x1, y1, x2, y2, 0.48]].forEach(function (q) { var l = sqrt((q[2] - q[0]) * (q[2] - q[0]) + (q[3] - q[1]) * (q[3] - q[1])); x.save(); x.translate(q[0], q[1]); x.rotate(atan2(q[3] - q[1], q[2] - q[0])); if (q[2] < q[0]) x.scale(1, -1); x.drawImage(arm, -0.12 * u, -q[4] * u / 2, l + 0.24 * u, q[4] * u); x.restore(); });
      var jn = loose('pc_joint'), cr = loose('pc_crate'); if (jn && cr) { for (i = -1; i <= 1; i += 2) { Ln([x2, y2, x2 + i * (0.25 + gr) * u, y2 + 0.32 * u, x2 + i * gr * u, y2 + 0.62 * u], 0.13 * u, '#3a2834'); Ln([x2, y2, x2 + i * (0.25 + gr) * u, y2 + 0.32 * u, x2 + i * gr * u, y2 + 0.62 * u], 0.07 * u, '#a08a7c'); } x.drawImage(cr.cv, x2 - 0.3 * u, y2 + 0.38 * u, 0.6 * u, 0.6 * u); [[X, Y, 0.42], [x1, y1, 0.36], [x2, y2, 0.25]].forEach(function (q) { x.drawImage(jn.cv, q[0] - q[2] * u, q[1] - q[2] * u, 2 * q[2] * u, 2 * q[2] * u); }); g = pp; return; }
      Ci(X, Y, 0.36 * u, '#28444e'); Ci(X, Y, 0.2 * u, '#35e6ff'); Ci(x1, y1, 0.31 * u, '#28444e'); Ci(x1, y1, 0.16 * u, '#35e6ff'); Ci(x2, y2, 0.2 * u, '#28444e'); for (i = -1; i <= 1; i += 2) Ln([x2, y2, x2 + i * (0.25 + gr) * u, y2 + 0.32 * u, x2 + i * gr * u, y2 + 0.62 * u], 0.1 * u, '#a3a694'); B(x2 - 0.2 * u, y2 + 0.42 * u, 0.4 * u, 0.4 * u, '#ff5fc0'); g = pp; } },
    data_pylon: { w: 2.6, h: 8.2, foot: [0.6, 0], paint: function (va) { var i; B(-0.7, 0, 1.4, 0.4, '#28444e'); Pg([-0.5, 0.4, -0.22, 7.2, 0.22, 7.2, 0.5, 0.4], '#2b2f58'); Pg([0.05, 0.4, 0.05, 7.2, 0.22, 7.2, 0.5, 0.4], '#4c6a70'); for (i = 0; i < 9; i++) { var y = 0.7 + i * 0.72, e = 0.5 - 0.28 * i / 9; Bf(-e, y, 2 * e, 0.07, '#a3a694'); for (var j = 0; j < 3; j++) Bf(-e * 0.7 + j * e * 0.5, y + 0.2, e * 0.32, 0.3, hash(i * 3 + j, va) < 0.5 ? '#35e6ff' : '#1a5a80'); } B(-0.42, 7.2, 0.84, 0.18, '#a3a694'); T(0, 7.3, 0, 8.0, 0.06, '#e2d2b2'); }, live: function (x, u, t, s) { var i, y; x.globalCompositeOperation = 'lighter'; for (i = 0; i < 3; i++) { y = ((t * 0.5 + i / 3) % 1); x.strokeStyle = rgba('#62f1ff', (1 - y) * 0.9); x.lineWidth = 0.06 * u; x.beginPath(); x.ellipse(0, -(0.6 + y * 6.8) * u, (0.9 - y * 0.35) * u, 0.18 * u, 0, 0, TAU); x.stroke(); } glowAt(x, '#ff3fb4', 0, -8.0 * u, 0.7 * u, 0.5 + 0.5 * sin(t * 3 + s)); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }, light: [4.4, 3, 0.2, 1] },
    hydroponic: { w: 3.8, h: 3.5, foot: [1.6, 0], paint: function (va) { var i, j, y; for (i = 0; i < 4; i++) T(-1.6 + i * 1.066, 0, -1.6 + i * 1.066, 3.1, 0.07, '#a3a694'); for (j = 0; j < 3; j++) { y = 0.35 + j * 0.98; B(-1.68, y, 3.36, 0.2, '#dccbac'); Bf(-1.62, y + 0.14, 3.24, 0.05, '#59ff9a'); for (i = 0; i < 9; i++) { var x = -1.45 + i * 0.36, k = hash(i + j * 9, va); Qd(x, y + 0.2, x - 0.02, y + 0.35, x - 0.1, y + 0.46, 0.035, '#2f8a4a'); Qd(x, y + 0.2, x + 0.02, y + 0.35, x + 0.11, y + 0.44, 0.035, '#2f8a4a'); El(x - 0.09, y + 0.42, 0.11, 0.06, 0.6, '#46c06a'); El(x + 0.1, y + 0.4, 0.11, 0.06, -0.6, '#6fe08a'); if (k > 0.5) { Ci(x, y + 0.36, 0.085, k > 0.75 ? '#ff5a3d' : '#ffd34d'); Ci(x + 0.02, y + 0.39, 0.025, '#fff'); } } Bf(-1.6, y + 0.78, 3.2, 0.06, '#ff7ad9'); Bf(-1.6, y + 0.5, 3.2, 0.28, 'rgba(255,90,210,0.1)'); } B(-1.75, 3.08, 3.5, 0.12, '#587078'); }, light: [1.6, 2.4, 0.22, 2], live: function (x, u, t, s) { x.fillStyle = 'rgba(160,240,255,0.8)'; for (var i = 0; i < 4; i++) { var q = (t * 0.8 + i * 0.27 + s) % 1; x.fillRect((-1.3 + i * 0.86) * u, -(1.3 - q * 0.75) * u, 0.05 * u, 0.1 * u); } } },
    giant_gear: { w: 2.6, h: 2.0, foot: [1.3, 0], paint: function (va) { Pg([-1.2, 0, -0.3, 1.7, 0.3, 1.7, 1.2, 0, 0.75, 0, 0, 1.25, -0.75, 0], '#5a3b1c'); Ln([-1.1, 0, -0.26, 1.66], 0.05, '#a87838'); B(-1.25, 0, 2.5, 0.16, '#7a5226'); }, live: function (x, u, t, s) { var a = (s & 1 ? -1 : 1) * tick(t * 1.4) * 0.262 + s; gearDraw(x, 0, -2.35 * u, 2.15 * u, a, '#c8923a', 7, u); gearDraw(x, 2.35 * u * (s & 2 ? 1 : -1), -1.0 * u, 0.86 * u, -a * 2.4, '#b0683a', 5, u); } },
    clock_post: { w: 2.4, h: 6.2, foot: [0.45, 0], paint: function (va) { B(-0.55, 0, 1.1, 0.26, '#4a3018'); B(-0.38, 0.26, 0.76, 0.34, '#6b4a26'); g.fillStyle = grad(-0.17, 0, 0.17, 0, [0, '#3a2412', 0.6, '#b98a3c', 1, '#6b4a26']); g.fillRect(-0.15, 0.6, 0.3, 3.4); [1.2, 2.4, 3.8].forEach(function (y) { B(-0.24, y, 0.48, 0.13, '#d9a441'); }); Qd(-0.1, 3.2, -0.8, 3.5, -0.62, 4.1, 0.07, '#b98a3c'); Qd(0.1, 3.2, 0.8, 3.5, 0.62, 4.1, 0.07, '#d9ab55'); g.save(); g.translate(0, 4.8); g.scale(1, -1); dialPaint(g, 0.8, '#fff0c4', '#4a2a10', '#c08a34'); g.restore(); Pg([-0.34, 5.62, 0, 6.1, 0.34, 5.62], '#b98a3c'); Ci(0, 6.1, 0.08, '#f0cf7a'); }, live: function (x, u, t, s) { hands2(x, 0, -4.8 * u, 0.8 * u, t + s * 7, '#3a1f0a'); x.globalCompositeOperation = 'lighter'; glowAt(x, '#ffcf7a', 0, -4.8 * u, 1.7 * u, 0.26); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }, light: [4.8, 2.8, 0.22, 4] },
    hourglass: { w: 3.4, h: 5.0, foot: [1.35, 0], paint: function () { B(-1.4, 0, 2.8, 0.3, '#6b4a26'); B(-1.25, 0.3, 2.5, 0.16, '#d9a441'); B(-1.4, 4.4, 2.8, 0.3, '#8a6232'); B(-1.25, 4.24, 2.5, 0.16, '#d9a441'); g.fillStyle = grad(-1.1, 0, 1.1, 0, [0, 'rgba(180,220,230,0.2)', 0.6, 'rgba(230,245,240,0.3)', 1, 'rgba(255,255,255,0.45)']); hgPath(g, 1); g.fill(); g.lineWidth = 0.07; g.strokeStyle = 'rgba(240,250,245,0.85)'; hgPath(g, 1); g.stroke(); [-1.18, 1.18].forEach(function (x) { T(x, 0.45, x, 4.25, 0.14, x < 0 ? '#a87430' : '#e0b050'); Ci(x, 2.35, 0.14, '#e8c066'); }); Qd(0.62, 3.9, 0.92, 3.3, 0.42, 2.8, 0.07, 'rgba(255,255,255,0.65)'); }, live: function (x, u, t, s) {
      var q = ((t * 0.045 + s * 0.13) % 1), pp = g; x.save(); x.scale(1, -1); hgPath(x, u * 0.96); x.clip(); x.fillStyle = '#f0b850'; x.fillRect(-1.1 * u, 2.4 * u, 2.2 * u, (1.45 * (1 - q)) * u); x.fillStyle = '#ffd98a'; x.beginPath(); x.ellipse(0, (2.4 + 1.45 * (1 - q)) * u, 1.0 * u, 0.1 * u, 0, 0, TAU); x.fill(); x.fillStyle = '#e0a23c'; x.beginPath(); x.moveTo(-1.1 * u, 0.45 * u); x.lineTo(-1.1 * u, (0.5 + q * 0.5) * u); x.lineTo(0, (0.75 + q * 1.05) * u); x.lineTo(1.1 * u, (0.5 + q * 0.5) * u); x.lineTo(1.1 * u, 0.45 * u); x.fill(); x.fillStyle = '#ffe2a0'; x.fillRect(-0.03 * u, 0.7 * u, 0.06 * u, 1.75 * u); x.restore(); g = pp; } },
    pendulum: { w: 4.6, h: 7.0, foot: [1.8, 0], paint: function () { T(-1.9, 0, -0.5, 6.4, 0.2, '#6b4a26'); T(1.9, 0, 0.5, 6.4, 0.2, '#a87838'); T(-1.35, 2.5, 1.35, 2.5, 0.1, '#5a3b1c'); B(-0.85, 6.3, 1.7, 0.3, '#b98a3c'); g.save(); g.translate(0, 6.45); gearPaint(g, 0.42, 12, 4, '#d9a441'); g.restore(); B(-2.15, 0, 0.6, 0.16, '#7a5226'); B(1.55, 0, 0.6, 0.16, '#7a5226'); }, live: function (x, u, t, s) { var a = 0.42 * sin(t * 1.9 + s), l = 4.6 * u, X = sin(a) * l, Y = -6.4 * u + cos(a) * l, r = 0.62 * u; x.lineCap = 'round'; x.strokeStyle = '#5a3b1c'; x.lineWidth = 0.13 * u; x.beginPath(); x.moveTo(0, -6.4 * u); x.lineTo(X, Y); x.stroke(); x.strokeStyle = '#f0cf7a'; x.lineWidth = 0.04 * u; x.stroke(); x.drawImage(bobSpr(), X - r, Y - r, 2 * r, 2 * r); } },
    candle: { w: 2.0, h: 3.4, foot: [0.7, 0], vars: 2, paint: function (va) { g.fillStyle = brass(0, 0.5, '#c08a34'); g.fillRect(-0.72, 0.1, 1.44, 0.2); El(0, 0.12, 0.8, 0.14, 0, '#8a5f22'); El(0, 0.32, 0.72, 0.1, 0, '#e8c066'); (va ? [[-0.36, 1.3, 0.24], [0.32, 0.9, 0.22], [0, 2.0, 0.26]] : [[-0.3, 1.6, 0.26], [0.3, 1.05, 0.26]]).forEach(function (q) { g.fillStyle = grad(q[0] - q[2], 0, q[0] + q[2], 0, [0, '#b9a27a', 0.55, '#f6e8c6', 1, '#fffaf0']); g.fillRect(q[0] - q[2], 0.32, 2 * q[2], q[1]); El(q[0], 0.32 + q[1], q[2], 0.07, 0, '#ffe9b0'); for (var i = 0; i < 4; i++) { var h = 0.15 + hash(i, va + 3) * 0.5; Ln([q[0] - q[2] + 0.05 + i * q[2] * 0.6, 0.32 + q[1], q[0] - q[2] + 0.05 + i * q[2] * 0.6, 0.32 + q[1] - h], 0.09, '#fff6dc'); } Ln([q[0], 0.32 + q[1], q[0] + 0.02, 0.44 + q[1]], 0.035, '#2a1608'); }); }, live: function (x, u, t, s) { var va = s % 2; x.globalCompositeOperation = 'lighter'; glowAt(x, '#ffb040', 0, -1.9 * u, 1.9 * u, 0.36 + 0.05 * sin(t * 7 + s)); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; (va ? [[-0.36, 1.3], [0.32, 0.9], [0, 2.0]] : [[-0.3, 1.6], [0.3, 1.05]]).forEach(function (q, i) { flame(x, q[0] * u, -(0.42 + q[1]) * u, 0.42 * u, t * 0.7, s + i * 2); }); }, light: [2.1, 3.0, 0.3, 4] },
    broken_dial: { w: 5.6, h: 3.6, foot: [2.0, 0], paint: function (va) { g.save(); g.beginPath(); g.moveTo(-2.8, -0.1); g.lineTo(-2.8, 2.2); g.lineTo(-1.5, 2.5); g.lineTo(-0.9, 3.4); g.lineTo(0.1, 2.75); g.lineTo(0.9, 3.4); g.lineTo(2.8, 2.6); g.lineTo(2.8, -0.1); g.clip(); g.translate(0, 0.95); g.rotate(va ? 0.42 : -0.3); g.scale(1, -1); dialPaint(g, 2.05, '#ecd9a8', '#4a2a10', '#b07c30'); g.strokeStyle = 'rgba(50,24,6,0.85)'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(-0.3, 0.2); g.lineTo(0.4, -0.5); g.lineTo(0.3, -1.0); g.lineTo(0.9, -1.7); g.moveTo(0.4, -0.5); g.lineTo(1.2, -0.4); g.lineTo(1.9, -0.8); g.moveTo(-0.3, 0.2); g.lineTo(-1.1, -0.2); g.lineTo(-1.9, -0.1); g.stroke(); g.save(); g.rotate(2.2); handPaint(g, 1.55, '#3a1f0a'); g.restore(); g.save(); g.rotate(-0.7); handPaint(g, 1.05, '#3a1f0a'); g.restore(); Ci(0, 0, 0.13, '#d9a441'); g.restore(); Pg([-2.5, 0, -2.1, 0.55, -1.7, 0.1, -1.5, 0], '#d9c48e'); Pg([1.7, 0, 2.0, 0.7, 2.35, 0.3, 2.5, 0], '#ecd9a8'); g.save(); g.translate(2.35, 0.22); g.rotate(0.5); gearPaint(g, 0.36, 9, 4, '#b98a3c'); g.restore(); }, vars: 2 }
  };
  function bobSpr() { return pspr('bob', 1.3, 1.3, function () { Ci(0.65, 0.65, 0.63, '#5a2c3c'); Ci(0.67, 0.63, 0.58, '#b9782e'); Pg([0.3, 0.2, 0.9, 0.12, 1.2, 0.5, 1.0, 0.82, 0.62, 0.86, 0.36, 0.6], '#e0a848'); Pg([0.66, 0.2, 0.94, 0.24, 1.08, 0.5, 0.86, 0.56, 0.68, 0.4], '#ffe6a4'); Ri(0.65, 0.65, 0.44, 0.03, '#6b3426'); }, { flow: 0.8 }); }
  function hgPath(x, u) { x.beginPath(); x.moveTo(-0.95 * u, 4.24 * u); x.bezierCurveTo(-1.0 * u, 3.0 * u, -0.09 * u, 2.8 * u, -0.07 * u, 2.35 * u); x.bezierCurveTo(-0.09 * u, 1.9 * u, -1.0 * u, 1.7 * u, -0.95 * u, 0.46 * u); x.lineTo(0.95 * u, 0.46 * u); x.bezierCurveTo(1.0 * u, 1.7 * u, 0.09 * u, 1.9 * u, 0.07 * u, 2.35 * u); x.bezierCurveTo(0.09 * u, 2.8 * u, 1.0 * u, 3.0 * u, 0.95 * u, 4.24 * u); x.closePath(); }
  // stepping like a clock: whole steps with a short springy move between
  function tick(t) { var f = floor(t), q = t - f; q = q > 0.75 ? (q - 0.75) * 4 : 0; return f + q * q * (3 - 2 * q) + (q > 0.6 && q < 1 ? 0.06 * sin((q - 0.6) * 7.8) : 0); }
  function gearDraw(x, X, Y, r, a, k, sp, u) { var ag = loose(k === '#c8923a' ? 'ck_g1' : sp & 1 ? 'ck_g2' : 'ck_g3', (dppm || u) * 1.2); if (ag) { x.save(); x.translate(X, Y); x.rotate(a); r *= ag.w / (ag.w - 4 / 60); x.globalAlpha = 1; x.drawImage(ag.cv, -r, -r, 2 * r, 2 * r); x.restore(); return; } var key = '_g' + k + sp, s = dspr[key], R0; if (!s) { R0 = clamp(2.15 * (dppm || u), 50, 260); var cv = mk(R0 * 2 + 4, R0 * 2 + 4), q = c2d(cv); if (!q) return; q.translate(R0 + 2, R0 + 2); gearPaint(q, R0, 10 + sp * 2, sp, k); paintOver(cv, { s: max(4, R0 * 0.09), seed: sp, amt: 17, fine: 0.5, flow: function (X, Y) { return atan2(Y - R0, X - R0) + PI / 2; } }); s = dspr[key] = { cv: cv, f: (R0 + 2) / R0 }; } x.save(); x.translate(X, Y); x.rotate(a); r *= s.f; x.globalAlpha = 1; x.drawImage(s.cv, -r, -r, 2 * r, 2 * r); x.restore(); }
  function hands2(x, X, Y, r, t, k) { x.save(); x.translate(X, Y); x.lineCap = 'round'; x.strokeStyle = k; x.fillStyle = k; x.save(); x.rotate(-t * 0.02 - 1); handPaint(x, r * 0.5, k); x.restore(); x.save(); x.rotate(-tick(t) * TAU / 60); handPaint(x, r * 0.8, k); x.restore(); x.fillStyle = '#d9a441'; x.beginPath(); x.arc(0, 0, r * 0.07, 0, TAU); x.fill(); x.restore(); }
  function keyLive(X, Y, s, a, x) { var ak = loose('pc_key'); if (ak) { a = cos(twos(a * 2) / 2); if (abs(a) < 0.09) a = a < 0 ? -0.09 : 0.09; x.save(); x.translate(X, Y); x.scale(s, s * a); x.drawImage(ak.cv, -1.62, -ak.h / 2, ak.w, ak.h); x.restore(); return; } var pp = g, k = '#dca53f', ca = cos(a), r = 0.3 * s; g = x; x.save(); x.translate(X, Y); x.lineCap = 'round'; x.lineJoin = 'round'; Ln([0, 0, -s, 0], s * 0.2, shade(k, -0.5)); Ln([0, 0, -s, 0], s * 0.13, k); Ln([-s * 0.1, -s * 0.03, -s, -s * 0.03], s * 0.035, '#fff0b8');
    [1, -1].forEach(function (d) { var y = d * ca * s * 0.42, ry = max(s * 0.04, r * abs(ca)); [[0.24, shade(k, -0.5)], [0.16, d * ca > 0 ? shade(k, 0.08) : shade(k, -0.18)], [0.04, '#fff0b8']].forEach(function (z, i) { x.lineWidth = s * z[0]; x.strokeStyle = z[1]; x.beginPath(); x.ellipse(-s * 1.12 + (i === 2 ? s * 0.02 : 0), y - (i === 2 ? s * 0.02 : 0), s * 0.17 + r * 0.45, ry + s * 0.04, 0, i === 2 ? PI * 1.1 : 0, i === 2 ? PI * 1.7 : TAU); x.stroke(); }); }); x.restore(); g = pp; }
  function cloth(x, X, Y, w, h, t, k, k2) { var i, n = 6, f = function (q) { return sin(t * 5 - q * 5) * h * 0.16 * q; }; x.beginPath(); x.moveTo(X, Y); for (i = 1; i <= n; i++) x.lineTo(X + w * i / n, Y + f(i / n) + h * 0.12 * i / n); x.lineTo(X + w * 0.72, Y + h * 0.5 + f(0.72)); for (i = n; i >= 0; i--) x.lineTo(X + w * i / n, Y + h + f(i / n) - h * 0.02 * i); x.closePath(); x.fillStyle = k; x.fill(); x.fillStyle = k2; x.beginPath(); x.arc(X + w * 0.32, Y + h * 0.5 + f(0.32), h * 0.2, 0, TAU); x.fill(); x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(X, Y, w * 0.08, h); }
  function hang(x, X, Y, w, h, t, k) { // a long pennon: plain colour with a gear, no arms of anybody; painted once, then moved in strips, twelve drawings a second
    var cv = pspr('hang' + k, 1.05, 2.3, function (q) { q.scale(1.05, 2.3); Pg([0, 0, 0.95, 0, 0.94, 0.4, 0.96, 0.84, 0.72, 0.9, 0.5, 1, 0.3, 0.9, 0.02, 0.86, 0.03, 0.5], k); Pg([0, 0, 0.2, 0, 0.14, 0.42, 0.22, 0.88, 0.02, 0.86], shade(k, -0.42)); Pg([0.36, 0, 0.48, 0, 0.42, 0.5, 0.5, 1, 0.38, 0.94], shade(k, -0.28)); Pg([0.62, 0, 0.84, 0, 0.78, 0.5, 0.86, 0.86, 0.72, 0.9, 0.66, 0.4], shade(k, 0.26)); Bf(0, 0, 0.96, 0.03, shade(k, -0.6)); q.fillStyle = '#f0d9a0'; q.save(); q.translate(0.48, 0.4); q.scale(1, 0.46); q.beginPath(); gearPath(q, 0.27, 10, 0.06, 0); q.arc(0, 0, 0.1, 0, TAU, true); q.fill('evenodd'); q.restore(); });
    var i, n = 10, q = cv.height / n; t = twos(t); for (i = 0; i < n; i++) x.drawImage(cv, 0, i * q, cv.width, q, X + sin(t * 2.1 + i * 0.42) * w * 0.012 * i, Y + h * i / n, w, h / n + 1);
  }
  function deco(x, kind, X, Y, V) {
    var D = DEC[kind]; if (!D) return false; var o = V.obj || {}, sc = clamp(+o.scale || 1, 0.5, 2), u = V.ppm * sc, s = (V.seed | 0) || 0, va = s % (D.vars || 2); if (X < -4 * u || X > V.W + 4 * u || Y - D.h * u > V.H) return true;
    dppm = V.ppmRef || V.ppm; var S = decoSprite(kind, D, va, dppm); if (!S) return false;
    x.save(); x.translate(X, Y); if (V.rot) x.rotate(-V.rot); x.drawImage(S.cv, -S.w * u / 2, -S.h * u + 0.1 * u, S.w * u, S.h * u); var lv = S.art && ALV[kind] || D.live; if (lv) lv(x, u, V.clock || 0, s, V, X, Y); x.restore();
    if (D.light) { var K = kitOf(V); if (K && K.addLight) { var l = D.light; K.addLight(o.x, V.y + (V.sy ? (V.sy(V.y) - Y) / V.ppm : 0) + l[0] * sc, l[1] * sc, l[2] * (V.night ? 1.2 : 0.8), l[3]); } } return true;
  }
  var FOOT = {}; (function () { for (var k in DEC) FOOT[k] = DEC[k].foot; })();

  // ================================================================== clock hammers, belts, time fields
  var CYAN = '#62f1ff';
  function simT(V) { var s = V.state || {}; return typeof s.time === 'number' ? s.time : typeof s.t === 'number' ? s.t : V.clock || 0; }
  function hamPos(h, t) {
    var f = RB.physics && RB.physics.hammerPos, o; if (f) { try { o = f(h, t); if (o) return o; } catch (e) { /* own calculation below */ } }
    var P = max(1.8, +h.period || 3), q = ((t / P + (+h.phase || 0)) % 1 + 1) % 1 * P, left = P - q, u = q < 0.3 ? 1 : q < 1.4 ? 1 - smooth((q - 0.3) / 1.1) : 0; if (left < 0.2) u = max(u, (1 - left / 0.2) * (1 - left / 0.2));
    return { u: u, impact: q < 0.12, warn: left < 0.8 ? 1 - left / 0.8 : 0, next: left };
  }
  var hspr = {};
  function freeObj() { for (var k in hspr) free(hspr[k].cv); hspr = {}; }
  function hamSprite(th, w, ppm) { // the head: w wide, 1.5 w... painted once (metres, y up, foot of the head at 0)
    var key = th + w.toFixed(1), s = hspr[key], hh = 2.5, W = w + 1, cv, x, pg0 = g, d = clamp(round(ppm), 40, 130), i, ah; if (s && (s.art || !s.want)) return s; ah = pic('hm_' + th); if (ah && ah.ready) { if (s) free(s.cv); return (hspr[key] = { cv: fitPic(ah, d / 60), w: 4.2 * w / 3.2, h: 2.6, foot: 0.1, art: true }); } if (s) return s;
    cv = mk(W * d, hh * d); x = c2d(cv); if (!x) return null; g = x; x.setTransform(d, 0, 0, -d, cv.width / 2, cv.height); x.lineCap = 'round'; x.lineJoin = 'round'; var a = w / 2;
    if (th === 'futuro') {
      B(-a, 0, w, 0.36, '#20363e'); for (i = -1; i < w / 0.42; i++) { g.save(); g.beginPath(); g.rect(-a, 0.04, w, 0.28); g.clip(); Pg([-a + i * 0.42, 0.04, -a + i * 0.42 + 0.21, 0.04, -a + i * 0.42 + 0.45, 0.32, -a + i * 0.42 + 0.24, 0.32], '#ffb53d'); g.restore(); }
      g.fillStyle = grad(-a, 0, a, 0, [0, '#3c5860', 0.55, '#bab49c', 1, '#f0e0c0']); g.fillRect(-a * 0.94, 0.36, w * 0.94, 1.1); Bf(-a * 0.94, 1.38, w * 0.94, 0.08, '#fff0d0'); Bf(-a * 0.94, 0.36, w * 0.94, 0.08, 'rgba(0,0,20,0.4)'); for (i = 0; i < 4; i++) { Rv(-a * 0.8 + i * a * 0.533, 1.18, 0.07, '#8c9890'); } B(-a * 0.6, 0.58, a * 1.2, 0.46, '#0c222a'); Gl(-a * 0.52, 0.68, a * 1.04, 0.24, '#ff3fb4'); Pg([-a * 0.6, 1.46, -a * 0.32, 2.05, a * 0.32, 2.05, a * 0.6, 1.46], '#587078'); Pg([a * 0.1, 1.46, a * 0.08, 2.05, a * 0.32, 2.05, a * 0.6, 1.46], '#a3a694'); B(-0.3, 2.0, 0.6, 0.5, '#e2d2b2');
    } else if (th === 'orologio') {
      g.fillStyle = grad(-a, 0, a, 0, [0, '#5a3410', 0.3, '#b98630', 0.62, '#f0cb72', 0.8, '#d9a441', 1, '#7a4d18']); g.beginPath(); g.moveTo(-a, 0); g.lineTo(a, 0); g.quadraticCurveTo(a * 1.02, 0.4, a * 0.82, 0.62); g.lineTo(a * 0.82, 1.2); g.quadraticCurveTo(a * 0.8, 1.6, a * 0.34, 1.72); g.lineTo(-a * 0.34, 1.72); g.quadraticCurveTo(-a * 0.8, 1.6, -a * 0.82, 1.2); g.lineTo(-a * 0.82, 0.62); g.quadraticCurveTo(-a * 1.02, 0.4, -a, 0); g.fill();
      Bf(-a, 0, w, 0.1, '#5a3410'); Ln([-a * 0.82, 0.62, a * 0.82, 0.62], 0.07, '#6b4316'); Ln([-a * 0.82, 0.67, a * 0.82, 0.67], 0.025, '#fff0b8'); Ln([-a * 0.82, 1.24, a * 0.82, 1.24], 0.05, '#6b4316'); g.save(); g.translate(0, 0.95); g.scale(1, -1); dialPaint(g, 0.34, '#fff0c4', '#4a2a10', '#8a5a1e'); g.restore(); for (i = -1; i <= 1; i += 2) { g.save(); g.translate(i * a * 0.52, 0.94); gearPaint(g, 0.25, 9, 4, '#8a5a24'); g.restore(); } Pg([-a * 0.34, 1.7, -0.18, 2.5, 0.18, 2.5, a * 0.34, 1.7], '#8a5a24'); Pg([0.02, 1.7, 0.02, 2.5, 0.18, 2.5, a * 0.34, 1.7], '#d9a441');
    } else {
      for (i = 0; i < 5; i++) { B(-a * 0.92, 0.5 + i * 0.28, w * 0.92, 0.27, i & 1 ? '#7a5130' : '#8b6039'); Ln([-a * 0.7 + hash(i, 1) * a, 0.62 + i * 0.28, -a * 0.2 + hash(i, 2) * a, 0.63 + i * 0.28], 0.02, 'rgba(30,12,2,0.5)'); } Bf(a * 0.35, 0.5, a * 0.57, 1.4, 'rgba(255,220,160,0.13)');
      g.fillStyle = grad(-a, 0, a, 0, [0, '#26282d', 0.6, '#6d737c', 0.8, '#9aa1ab', 1, '#4a4e56']); g.beginPath(); g.moveTo(-a, 0.1); g.lineTo(-a * 0.92, 0); g.lineTo(a * 0.92, 0); g.lineTo(a, 0.1); g.lineTo(a, 0.52); g.lineTo(-a, 0.52); g.fill(); Bf(-a, 0.47, w, 0.05, '#c9ced6'); for (i = 0; i < 6; i++) Rv(-a * 0.86 + i * a * 0.344, 0.28, 0.07, '#aab0ba');
      [-0.62, 0.62].forEach(function (q) { B(a * q - 0.13, 0.5, 0.26, 1.42, '#4a4e56'); Rv(a * q, 0.8, 0.06, '#aab0ba'); Rv(a * q, 1.6, 0.06, '#aab0ba'); }); Ri(0, 2.12, 0.22, 0.1, '#3a3d44'); Ri(0, 2.14, 0.22, 0.05, '#8d939c'); B(-0.3, 1.88, 0.6, 0.14, '#4a4e56');
    }
    g = pg0; paintOver(cv, { s: max(4, d * 0.13), seed: 9, amt: 16, fine: 0.4, rim: TON[2], sh: TON[0], flow: th === 'assedio' ? 0.04 : PI / 2 - 0.08 }); return (hspr[key] = { cv: cv, w: W, h: hh, foot: 0, want: !!ah && !ah.failed });
  }
  // the frame a hammer hangs in, painted once per size (metres, y up)
  function gantry(th, w, top) {
    return pspr('gan' + th + w.toFixed(1) + top.toFixed(1), w + 4.4, top + 1.1, function (x) {
      var C = (w + 4.4) / 2, a = w / 2, i, yb = top + 1.0; x.translate(C, yb); x.lineCap = 'butt'; [-1, 1].forEach(function (s) { var X = s * (a + 0.42), lit = s > 0;
        if (th === 'futuro') { Bf(X - 0.24, -top, 0.48, top, lit ? '#33525a' : '#1c3840'); Bf(X + 0.04, -top, 0.16, top, lit ? '#a8a08a' : '#5a7074'); for (i = 0; i < 7; i++) { Pg([X - 0.24, -i * 1.3 - 0.4, X + 0.24, -i * 1.3 - 1.2, X + 0.24, -i * 1.3 - 1.04, X - 0.24, -i * 1.3 - 0.24], '#122a32'); } Pg([X - 0.6, 0.04, X - 0.42, -0.34, X + 0.42, -0.34, X + 0.64, 0.04], '#3c5860'); Pg([X - 0.9, 0.05, X - 0.2, -0.22, X + 0.5, -0.1, X + 0.95, 0.05], '#d0a066'); }
        else if (th === 'orologio') { Bf(X - 0.2, -top, 0.4, top, '#3a2050'); Bf(X - 0.1, -top, 0.26, top, lit ? '#c08a3c' : '#8a5a44'); Bf(X + 0.06, -top, 0.08, top, '#ffe0a0'); for (i = 0; i < 5; i++) { Bf(X - 0.32, -(0.24 + i * 2.1), 0.64, 0.24, '#7a4a3c'); Bf(X - 0.3, -(0.24 + i * 2.1), 0.6, 0.1, '#eebc62'); } }
        else { Ln([X + s * 0.8, 0, X, -top], 0.38, '#3a1c18'); Ln([X + s * 0.8 + 0.05, 0, X + 0.05, -top], 0.22, lit ? '#9c5f38' : '#6e3f2c'); Ln([X - s * 0.1, 0, X, -top], 0.28, '#532c22'); Ln([X - s * 0.1 + 0.06, 0, X + 0.06, -top], 0.1, '#8c5434'); for (i = 0; i < 5; i++) if (i * 1.5 + 2 < top) Ln([X + s * 0.62, -(i + 1) * 1.5, X - s * 0.04, -(i + 1) * 1.5 - 0.5], 0.13, '#7c4a2e'); Pg([X + s * 0.35 - 0.8, 0.05, X + s * 0.35 - 0.7, -0.22, X + s * 0.35 + 0.72, -0.2, X + s * 0.35 + 0.84, 0.05], '#4a2820'); }
      });
      var k = th === 'futuro' ? ['#1c3840', '#4c6a70', '#c8b898'] : th === 'orologio' ? ['#3a2050', '#8a5a44', '#eebc62'] : ['#3a1c18', '#6e3f2c', '#b87848']; Pg([-a - 1.0, -top - 0.5, a + 1.0, -top - 0.56, a + 0.9, -top + 0.1, -a - 0.9, -top + 0.06], k[0]); Pg([-a - 1.0, -top - 0.5, a + 1.0, -top - 0.56, a + 0.96, -top - 0.16, -a - 0.95, -top - 0.2], k[1]); Pg([-a - 1.0, -top - 0.5, a + 1.0, -top - 0.56, a + 0.98, -top - 0.42, -a - 0.98, -top - 0.38], k[2]);
    });
  }
  function shaftSpr(th) { return pspr('sh' + th, 0.6, 8, function () { if (th === 'futuro') { Bf(0.06, 0, 0.48, 8, '#33525a'); Bf(0.2, 0, 0.34, 8, '#a8a08a'); Bf(0.36, 0, 0.12, 8, '#fff0d0'); } else if (th === 'orologio') { Bf(0.14, 0, 0.32, 8, '#3a2050'); Bf(0.22, 0, 0.22, 8, '#c08a3c'); Bf(0.34, 0, 0.07, 8, '#ffe6a4'); } else [0.1, 0.38].forEach(function (d) { Bf(d, 0, 0.12, 8, '#4a2820'); for (var i = 0; i < 34; i++) Pg([d, i * 0.24, d + 0.12, i * 0.24 + 0.09, d + 0.12, i * 0.24 + 0.2, d, i * 0.24 + 0.11], '#d8b27c'); }); }); }
  function hammer(x, V, h, layer, t) {
    var th = V.theme, u = V.ppm, X = V.sx(h.x), Y = V.sy(h.y), p = hamPos(h, t), w = +h.w || 3.2, a = w / 2 * u, H = (+h.h || 5) * u, hy = Y - H * (1 - p.u), i, q, P = max(1.8, +h.period || 3), since = P - (p.next == null ? P : p.next), top = H + 3.6 * u, pp = g; if (X < -a * 3 || X > V.W + a * 3) return; g = x; x.lineCap = 'round'; x.lineJoin = 'round';
    var K = kitOf(V), wc = th === 'futuro' ? '#ff4fb0' : th === 'orologio' ? '#b070ff' : '#f0341c';
    if (layer !== 'front') { // gantry behind the road, the marked strip, the shadow
      dppm = V.ppmRef || u; q = gantry(th, w, top / u); x.drawImage(q, X - (w / 2 + 2.2) * u, Y - top - 1.0 * u, (w + 4.4) * u, top + 1.1 * u);
      if (th === 'futuro') { x.fillStyle = rgba(wc, 0.35 + 0.65 * p.warn); [-1, 1].forEach(function (s) { for (i = 0; i < 6; i++) x.fillRect(X + s * (a + 0.42 * u) - 0.12 * u, Y - (0.8 + i * 1.3) * u, 0.12 * u, 0.5 * u); }); }
      else if (th === 'orologio') { gearDraw(x, X, Y - top - 0.1 * u, 1.25 * u, t * TAU / P * 1.0, '#c8923a', 7, u); gearDraw(x, X - 1.9 * u, Y - top + 0.15 * u, 0.72 * u, -t * TAU / P * 1.75, '#9a5a6a', 5, u); gearDraw(x, X + 1.9 * u, Y - top + 0.15 * u, 0.72 * u, -t * TAU / P * 1.75 + 0.3, '#9a5a6a', 5, u); }
      else { gearDraw(x, X, Y - top - 0.2 * u, 0.62 * u, p.u * 5, '#8b5a38', 4, u); keyLive(X - a - 1.0 * u, Y - top - 0.24 * u, 0.9 * u, twos(t) * 2.2, x); }
      // marked strip: chevrons that brighten while the head gets ready, and its shadow
      x.save(); x.beginPath(); x.rect(X - a, Y - 0.05 * u, 2 * a, 0.34 * u); x.clip(); x.fillStyle = 'rgba(20,10,6,0.62)'; x.fillRect(X - a, Y - 0.05 * u, 2 * a, 0.4 * u); x.fillStyle = rgba(p.warn > 0 ? wc : '#ffb53d', 0.55 + 0.45 * p.warn * (0.6 + 0.4 * sin(t * 26))); for (i = -1; i < w / 0.5 + 1; i++) { q = X - a + i * 0.5 * u; x.beginPath(); x.moveTo(q, Y + 0.3 * u); x.lineTo(q + 0.25 * u, Y + 0.3 * u); x.lineTo(q + 0.5 * u, Y - 0.05 * u); x.lineTo(q + 0.25 * u, Y - 0.05 * u); x.fill(); } x.restore();
      if (p.warn > 0) { x.fillStyle = wc; for (i = 0; i < 3; i++) { x.globalAlpha = 0.13 * p.warn; q = (0.7 + i * 0.75) * u * (0.9 + 0.2 * hash(i, floor(t * 12))); x.beginPath(); x.moveTo(X - a, Y); x.lineTo(X - a * (1 - i * 0.05), Y - q); x.lineTo(X - a * 0.3, Y - q * 1.12); x.lineTo(X + a * 0.35, Y - q * 0.9); x.lineTo(X + a * (1 - i * 0.05), Y - q * 1.05); x.lineTo(X + a, Y); x.fill(); } x.globalAlpha = 1; }
      x.fillStyle = 'rgba(0,0,0,' + (0.18 + 0.4 * p.u).toFixed(2) + ')'; x.beginPath(); x.ellipse(X, Y, a * (0.6 + 0.42 * p.u), 0.13 * u, 0, 0, TAU); x.fill();
    } else {
      var S = hamSprite(th, w, V.ppmRef || u), r0, rt = Y - top, jt = p.warn > 0 && p.u < 0.05 ? sin(t * 70) * 0.03 * u * p.warn : 0; if (!S) { g = pp; return; } q = hy - 2.3 * u;
      var sh = shaftSpr(th), sl = max(0, q + 0.3 * u - rt); if (sl > 0) x.drawImage(sh, 0, 0, sh.width, max(1, sh.height * min(1, sl / (8 * u))), X - 0.3 * u, rt, 0.6 * u, sl); if (th === 'futuro') { x.fillStyle = '#28444e'; x.fillRect(X - 0.4 * u, rt, 0.8 * u, min(1.2 * u, max(0, q - rt))); }
      if (p.u > 0.2 && since > P * 0.9) { x.fillStyle = 'rgba(255,240,210,0.16)'; for (i = 0; i < 6; i++) dab(x, X - a * 0.85 + i * a * 0.34, hy - (3.2 + hash(i, 3)) * u, PI / 2, (2.2 + hash(i, 4) * 1.6) * u, 0.16 * u, 'rgba(255,236,196,0.42)'); }
      x.drawImage(S.cv, X - S.w * u / 2 + jt, hy - (S.h - S.foot) * u, S.w * u, S.h * u);
      if (p.warn > 0) { q = floor(t * 12); for (i = 0; i < 7; i++) { r0 = (i / 6 - 0.5) * 2; x.globalAlpha = p.warn * (0.55 + 0.4 * hash(i, q)); dab(x, X + r0 * a * 0.95, hy + (0.12 + 0.2 * hash(i, q + 3)) * u, PI / 2 + r0 * 0.5, (0.3 + 0.5 * hash(i, q + 7)) * u * (0.4 + p.warn), 0.1 * u, i & 1 ? wc : shade(wc, 0.6)); } x.globalAlpha = 1; }
      if (since < 0.55) { // shock ring, dust, chips / sound rings of the chime
        q = max(0.04, twos(since) / 0.55); var kd = th === 'futuro' ? ['#7a5a4c', '#c08a5c', '#f0c890'] : th === 'orologio' ? ['#5a3a58', '#b98048', '#f6d08a'] : ['#7c3c34', '#c07c50', '#f4cc94'];
        // a torn crown of dust in three tones to both sides, stones, and two sharp shock strokes along the road
        var bl = pic('deco/impact'); if (bl && !bl.ready) bl = null;
        for (var j = bl ? 3 : 0; j < 3; j++) { x.fillStyle = kd[j]; x.globalAlpha = min(1, (1 - q) * 1.7); for (i = 0; i < 10; i++) { var s = i & 1 ? 1 : -1, r = hash(i, h.x * 7 | 0), dx = s * (a * 0.92 + (0.2 + r * 2.4) * q * u * 1.5) + j * 0.05 * u, dy = (0.12 + r * 1.3 * q * (1.5 - q)) * u + j * 0.07 * u; x.beginPath(); shard(x, X + dx, Y - dy, (0.3 + 0.75 * q * (0.5 + r)) * u * (1 - j * 0.3) * (1 - q * 0.35), i + (floor(since * 12) % 3) * 11, 0.72); x.fill(); } }
        x.globalAlpha = 1 - q; x.fillStyle = kd[0]; for (i = 0; i < 8; i++) { r = hash(i, 77); dx = (i & 1 ? 1 : -1) * (a * 0.7 + (0.8 + r * 3) * q * u * 1.4); dy = (1 + r * 4) * q * u - 5 * q * q * u; if (dy < 0) continue; x.beginPath(); shard(x, X + dx, Y - dy, (0.08 + 0.08 * r) * u, i, 0.9); x.fill(); }
        [-1, 1].forEach(function (s) { dab(x, X + s * (a + q * 3.2 * u), Y - 0.12 * u, s * -0.05, (2.4 - q) * u, 0.2 * u * (1 - q), kd[2]); }); if (bl) { r = w / 3.2 * (0.8 + 0.45 * q) * u / 60; x.globalAlpha = min(1, (1 - q) * 1.5); x.drawImage(bl.img, X - bl.px * r, Y - bl.py * r, bl.w * r, bl.h * r); } else if (th === 'orologio') { x.strokeStyle = '#ffe6a4'; for (i = 1; i < 4; i++) { x.lineWidth = 0.1 * u * (1 - q); x.beginPath(); x.arc(X, Y - 1.2 * u, (1 + q * 5 + i * 0.5) * u, PI * (1.08 + 0.05 * i), PI * (1.9 - 0.04 * i)); x.stroke(); } } x.globalAlpha = 1;
        if (since < 0.12 && bl) { x.globalCompositeOperation = 'lighter'; glowAt(x, '#ffc070', X, Y - 0.1 * u, a * 1.7, 0.34); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }
        else if (since < 0.09) { x.fillStyle = '#fff2cc'; x.beginPath(); for (i = 0; i < 18; i++) { r = (i & 1 ? 0.5 : 1.25 + 0.5 * hash(i, 5)) * a; q = PI + i * PI / 17; if (i) x.lineTo(X + cos(q) * r * 1.5, Y + sin(q) * r * 0.8); else x.moveTo(X + cos(q) * r * 1.5, Y); } x.fill(); }
        if (K && K.addLight && since < 0.2) K.addLight(h.x, h.y + 0.5, 4, 0.5, th === 'futuro' ? 1 : 4);
      }
    } g = pp;
  }
  function belt(x, V, b) {
    var u = V.ppm, a = max(b.x0, V.wx0 - 1), e = min(b.x1, V.wx1 + 1), v = +b.v || 0, fw = v > 0, i, y, X, Y, ang, t = simT(V), pp = g, r, k = fw ? '#3fe0f0' : '#f0341c', X0; if (e <= a) return; g = x; x.lineCap = 'butt'; x.lineJoin = 'round';
    var gyw = V.groundY, pts = []; for (X = a; X < e; X += 0.8) { y = gyw(X); if (y != null) pts.push(V.sx(X), V.sy(y)); } y = gyw(e); if (y != null) pts.push(V.sx(e), V.sy(y)); if (pts.length < 4) { g = pp; return; }
    var off = ((v * t) % 1.2 + 1.2) % 1.2, br = V.theme !== 'futuro'; x.save(); x.translate(0, 0.17 * u); Ln(pts, 0.5 * u, br ? TON[0] : '#0b1c22'); x.restore(); x.save(); x.translate(0, 0.08 * u); Ln(pts, 0.26 * u, br ? '#7a4634' : '#203a42'); x.restore(); Ln(pts, 0.07 * u, br ? '#f0cf7a' : '#f2dab2');
    // running cleats / teeth and arrows
    X0 = floor((a - off) / 1.2) * 1.2 + off; for (X = X0; X < e; X += 0.6) { if (X < a || X > e - 0.1) continue; y = gyw(X); if (y == null) continue; i = V.sx(X); Y = V.sy(y); r = hash(round((X - off) / 0.6), 5); x.fillStyle = br ? (r < 0.4 ? '#b9782e' : r < 0.75 ? '#d9a046' : '#8a5138') : (r < 0.5 ? '#8c9890' : '#c8b898'); if (b.teeth || br) { x.beginPath(); x.moveTo(i, Y + 0.03 * u); x.lineTo(i + (0.03 + 0.03 * r) * u, Y - 0.12 * u); x.lineTo(i + 0.24 * u, Y - (0.09 + 0.04 * r) * u); x.lineTo(i + 0.28 * u, Y + 0.03 * u); x.fill(); dab(x, i + 0.13 * u, Y + 0.17 * u, 0.1 - 0.2 * r, 0.3 * u, 0.09 * u, br ? (r < 0.5 ? '#a8663a' : '#54283a') : (r < 0.5 ? '#4c6a70' : '#122a32')); } else x.fillRect(i, Y - 0.05 * u, 0.1 * u, 0.18 * u); }
    for (X = X0; X < e - 0.5; X += 1.2) { if (X < a + 0.2) continue; y = gyw(X + 0.3); if (y == null) continue; i = V.sx(X + 0.3); Y = V.sy(y) + 0.13 * u; var s = fw ? 1 : -1, z = 0.13 * u; [[0.13, rgba(k, 0.35)], [0.055, k]].forEach(function (w) { x.lineWidth = w[0] * u; x.strokeStyle = w[1]; x.beginPath(); x.moveTo(i - s * z, Y - z * 0.75); x.lineTo(i + s * z * 0.7, Y); x.lineTo(i - s * z, Y + z * 0.75); x.stroke(); }); }
    for (X = ceil(a / 2.4) * 2.4; X < e; X += 2.4) { y = gyw(X); if (y == null || X < b.x0 + 0.4 || X > b.x1 - 0.4) continue; if (br) gearDraw(x, V.sx(X), V.sy(y) + 0.62 * u, 0.36 * u, v * t / 0.36, '#c8923a', 5, u); else if ((r = loose('pc_joint'))) { x.save(); x.translate(V.sx(X), V.sy(y) + 0.6 * u); x.rotate(v * t / 0.2); x.drawImage(r.cv, -0.25 * u, -0.25 * u, 0.5 * u, 0.5 * u); x.restore(); } else { i = V.sx(X); Y = V.sy(y) + 0.6 * u; Ci(i, Y, 0.22 * u, '#0b1c22'); Ci(i, Y, 0.17 * u, '#8c9890'); ang = v * t / 0.2; Ln([i - cos(ang) * 0.14 * u, Y - sin(ang) * 0.14 * u, i + cos(ang) * 0.14 * u, Y + sin(ang) * 0.14 * u], 0.05 * u, '#0b1c22'); } }
    // end drums with a lamp in the colour of the direction
    [b.x0, b.x1].forEach(function (xe, j) { if (xe < a - 0.01 || xe > e + 0.01) return; y = gyw(xe); if (y == null) return; i = V.sx(xe); Y = V.sy(y) + 0.26 * u; gearDraw(x, i, Y, 0.42 * u, v * t / 0.42, br ? '#c8923a' : '#8c9890', 4, u); x.save(); x.translate(i, Y); x.rotate(0.3 + j); [[0.18, TON[0], 0], [0.125, shade(k, -0.45), 0], [0.1, k, -0.012], [0.045, shade(k, 0.7), -0.035]].forEach(function (z) { var q = z[0] * u, d = z[2] * u; Pg([d - q, d - q * 0.35, d - q * 0.4, d - q, d + q * 0.45, d - q * 0.92, d + q, d - q * 0.3, d + q * 0.9, d + q * 0.5, d + q * 0.3, d + q, d - q * 0.55, d + q * 0.85], z[1]); }); x.restore(); x.globalCompositeOperation = 'lighter'; glowAt(x, k, i, Y, 0.7 * u, 0.24 + 0.12 * sin(t * 6 + j)); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }); g = pp;
  }
  var tDial = {}, tGl = {};
  function zoneDial(slow) { var k = slow ? 's' : 'f', s = tDial[k], x, i, a, C = slow ? '#c9a8f0' : '#ffd88a'; if (s) return s; s = tDial[k] = mk(640, 640); x = c2d(s); if (!x) return s; x.scale(2, 2); x.translate(160, 160); x.strokeStyle = C; x.fillStyle = C; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 152, 0, TAU); x.stroke(); x.lineWidth = 1.4; x.beginPath(); x.arc(0, 0, 140, 0, TAU); x.stroke(); x.beginPath(); x.arc(0, 0, 88, 0, TAU); x.stroke(); for (i = 0; i < 60; i++) { x.save(); x.rotate(i * TAU / 60); x.fillRect(-1, -151, i % 5 ? 2 : 5, 11); x.restore(); } x.font = '700 34px ' + SERIF; x.textAlign = 'center'; x.textBaseline = 'middle'; for (i = 0; i < 12; i++) { a = i * TAU / 12; x.save(); x.rotate(a); x.fillText(ROMAN[i], 0, -113); x.restore(); } return s; }
  function glyph(i, k) { var key = i + k, s = tGl[key], x; if (s) return s; s = tGl[key] = mk(96, 96); x = c2d(s); if (!x) return s; x.scale(2, 2); x.font = '700 27px ' + SERIF; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = rgba(k, 0.28); x.lineWidth = 7; x.strokeText(ROMAN[i % 12], 24, 25); x.fillStyle = shade(k, 0.55); x.fillText(ROMAN[i % 12], 24, 25); return s; }
  function zone(x, V, z, layer) {
    var u = V.ppm, X0 = V.sx(z.x0), X1 = V.sx(z.x1); if (X1 < 0 || X0 > V.W) return; var a = max(0, X0), e = min(V.W, X1), slow = z.k < 1, k = slow ? '#8a5ad0' : '#f0a63c', t = V.clock || 0, sp = slow ? 0.35 : 2.2, i, q, X, Y, r;
    if (layer !== 'front') {
      q = planes(x.createLinearGradient(0, 0, 0, V.H), [0, rgba(k, 0.08), 0.55, rgba(k, 0.22), 1, rgba(k, 0.12)], 5); x.fillStyle = q; x.fillRect(a, 0, e - a, V.H);
      // sand in the air: hanging still, or torn along in long strokes
      x.fillStyle = slow ? '#d9bff0' : '#ffe2a4'; for (i = 0; i < 22; i++) { X = V.sx(z.x0 + ((hash(i, 31) + (slow ? 0.0015 : -0.16) * t * (0.6 + hash(i, 32))) % 1 + 1) % 1 * (z.x1 - z.x0)); if (X < a - 3 * u || X > e) continue; Y = V.H * (0.08 + 0.72 * hash(i, 33)) + (slow ? sin(t * 0.4 + i) * 0.2 * u : 0); r = (slow ? 0.07 + 0.08 * hash(i, 34) : 0.05) * u; x.globalAlpha = 0.34; if (slow) { x.beginPath(); shard(x, X, Y, r * 1.6, i, 0.8); x.fill(); } else dab(x, X, Y, 0.03, (1.6 + 2.4 * hash(i, 35)) * u, r * 1.8, x.fillStyle); } x.globalAlpha = 1;
      // great translucent dials standing in the field, their hands run at the field's pace
      x.globalCompositeOperation = 'lighter'; for (var dx = z.x0 + 9; dx < z.x1 - 4; dx += 22) { X = V.sx(dx); r = 4.6 * u; if (X < -r || X > V.W + r) continue; Y = V.sy((V.groundY(dx) || V.y) + 4.9); x.globalAlpha = 0.2; x.drawImage(zoneDial(slow), X - r, Y - r, 2 * r, 2 * r); x.globalAlpha = 0.34; x.strokeStyle = slow ? '#cfcaff' : '#ffe6b0'; x.lineCap = 'round'; for (i = 0; i < 2; i++) { q = t * sp * (i ? 1 : 0.0833) + dx; x.lineWidth = (i ? 0.09 : 0.16) * u; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + sin(q) * r * (i ? 0.78 : 0.5), Y - cos(q) * r * (i ? 0.78 : 0.5)); x.stroke(); } }
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    } else {
      x.globalCompositeOperation = 'lighter';
      // drifting numerals: hanging like honey, or streaming past
      for (i = 0; i < 9; i++) { var wsp = max(8, z.x1 - z.x0), wx = z.x0 + ((hash(i, 5) + (slow ? 0.004 : -0.09) * t * (0.6 + hash(i, 8))) % 1 + 1) % 1 * wsp; X = V.sx(wx); if (X < 0 || X > V.W) continue; Y = V.sy((V.groundY(wx) || V.y) + 1.5 + hash(i, 6) * 6.5 + 0.3 * sin(t * sp + i)); r = (0.34 + hash(i, 7) * 0.3) * u; x.globalAlpha = 0.6; x.drawImage(glyph(i, k), X - r, Y - r, 2 * r, 2 * r); if (!slow) { x.globalAlpha = 0.18; x.fillStyle = k; x.fillRect(X, Y - 0.03 * u, 2.4 * u, 0.06 * u); } }
      // the border is a curtain of falling sand in three tones, drawn twelve times a second
      x.globalCompositeOperation = 'source-over'; var tw = twos(t); [z.x0, z.x1].forEach(function (wx, j) { X = V.sx(wx); if (X < -2 * u || X > V.W + 2 * u) return; for (i = 0; i < 30; i++) { var h = hash(i, 41 + j), l = (1.6 + 2.6 * hash(i, 42)) * u, yy = ((hash(i, 43) + tw * (slow ? 0.03 : 0.75) * (0.6 + h)) % 1) * (V.H + 2 * l) - l; x.globalAlpha = 0.3 + 0.4 * hash(i, 44); dab(x, X + (h - 0.5) * 0.85 * u, yy, PI / 2 + 0.05 * sin(i), l, (0.06 + 0.13 * hash(i, 45)) * u, i % 3 === 0 ? shade(k, -0.35) : i % 3 === 1 ? k : shade(k, 0.6)); } });
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    }
  }
  function objects(x, V, layer) {
    var L = V.level || {}, i, t = simT(V), a; a = L.timeZones; if (a) for (i = 0; i < a.length; i++) zone(x, V, a[i], layer);
    if (layer !== 'front') { a = L.belts; if (a) for (i = 0; i < a.length; i++) belt(x, V, a[i]); }
    a = L.hammers; if (a) for (i = 0; i < a.length; i++) hammer(x, V, a[i], layer, t); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }

  // ================================================================== bike parts (metres, y up, origin = midpoint of the axles, +x forward)
  var WB = { clockwork_steed: 1.56, time_frame: 1.56 };
  function geo(kind, hw, r) {
    if (kind === 'clockwork_steed') return { col: '#b98a3c', th: 0.06, bb: [-0.12, 0.02], st: [-0.3, 0.6], ht: [hw - 0.36, 0.64], hb: [hw - 0.3, 0.42], seat: [-0.16, 0.72], grip: [hw - 0.42, 1.04], rack: [-hw + 0.0, r + 0.3], eng: [0.02, 0.2], peg: [0.0, -0.02], shock: [-0.34, 0.46] };
    if (kind === 'time_frame') return { col: '#e2b85a', th: 0.055, bb: [-0.14, 0.0], st: [-0.3, 0.44], ht: [hw - 0.34, 0.7], hb: [hw - 0.28, 0.46], seat: [-0.18, 0.56], grip: [hw - 0.46, 0.92], rack: [-hw + 0.02, r + 0.2], eng: [0.0, 0.16], peg: [-0.04, -0.02], shock: [-0.26, 0.4] };
    return null;
  }
  var HEXRE = /^#[0-9a-fA-F]{6}$/;
  function tc(o, def) { var q = o.cols || (o.pose && o.pose.colors), v = q && q[o.slot]; return typeof v === 'string' && HEXRE.test(v) ? v : def; }
  // painted pieces of the parts (S/art-src/w4/parts.js), copied once per size; a colour of the player is laid over the painting
  var bits = {}, bitN = 0;
  function bit(id, c) {
    var e = pic(id), m, k, b, key, s, x; if (!e || !e.ready) return null; m = g.getTransform ? g.getTransform() : null; k = m ? sqrt(m.a * m.a + m.b * m.b) : 160; b = k <= 70 ? 70 : k <= 105 ? 105 : k <= 160 ? 160 : k <= 240 ? 240 : 400; key = id + b + (c || ''); s = bits[key]; if (s) return s;
    if (bitN > 160) { for (m in bits) free(bits[m].cv); bits = {}; bitN = 0; } s = { cv: fitPic(e, b / 200), w: e.w / 200, h: e.h / 200, px: e.px / 200, py: e.py / 200 };
    if (c && (x = c2d(s.cv))) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.5; x.fillStyle = c; x.fillRect(0, 0, s.cv.width, s.cv.height); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.6; x.drawImage(fitPic(e, b / 200), 0, 0, s.cv.width, s.cv.height); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; } bitN++; return (bits[key] = s);
  }
  function put(id, x, y, a, sx, sy, c) { var s = bit(id, c); if (!s) return false; g.save(); g.translate(x, y); if (a) g.rotate(a); g.scale(sx || 1, -(sy || sx || 1)); g.drawImage(s.cv, -s.px, -s.py, s.w, s.h); g.restore(); return true; }
  function own(o) { var q = o.cols || (o.pose && o.pose.colors), v = q && q[o.slot]; return typeof v === 'string' && HEXRE.test(v) ? v : ''; } // the player's own colour or ''
  function dash(p, w, c, n, t, s) { // light as loose strokes on twos along a line [x, y, …]
    var q = floor(t * 12), i, j, m = p.length / 2 - 1; g.fillStyle = c; for (i = 0; i < n; i++) { var f = hash(i + s, q >> 1) * m, k = min(m - 1, floor(f)); f -= k; j = k * 2; var x = lerp(p[j], p[j + 2], f), y = lerp(p[j + 1], p[j + 3], f), a = atan2(p[j + 3] - p[j + 1], p[j + 2] - p[j]), l = w * (2 + 4 * hash(i, q + s)), ca = cos(a) * l, sa = sin(a) * l, nx = -sin(a) * w * 0.5, ny = cos(a) * w * 0.5; g.beginPath(); g.moveTo(x - ca, y - sa); g.lineTo(x + nx, y + ny); g.lineTo(x + ca, y + sa); g.lineTo(x - nx, y - ny); g.fill(); } }
  var BITS = { gear_tires: 'bk_gear', holo_tires: 'bk_holohub', clockwork_steed: 'bk_horse', time_frame: 'bk_sleigh', maglev_susp: 'bk_mag', chain_brake: 'bk_anchor', knight_armor: 'bk_breast', fusion_cell: 'bk_star', quantum_motor: 'bk_bed', eternity_engine: 'bk_core', nonna_bot: 'bk_nonna', rewind_watch: 'bk_watch', siege_ballista: 'bk_stock', prism_laser: 'bk_laser', clock_hands: 'bk_hand' };
  var MORE = { gear_tires: ['bk_gearhub'], clockwork_steed: ['bk_neck', 'bk_head', 'bk_thigh', 'bk_shin', 'bk_hoof', 'pc_key'], time_frame: ['bk_dial'], knight_armor: ['bk_guardf', 'bk_guardr', 'bk_flank'], eternity_engine: ['bk_foot'], nonna_bot: ['bk_nhead', 'bk_spoon'], siege_ballista: ['bk_limb', 'bk_bolt'], prism_laser: ['bk_prism'], clock_hands: ['bk_boss'] };
  function bikePictures(kinds) { var l = ['w4/bk_jewel', 'w4/bk_ring']; kinds.forEach(function (k) { if (BITS[k]) [BITS[k]].concat(MORE[k] || []).forEach(function (i) { l.push('w4/' + i); }); }); return l; }      // what the mounted parts need, for the list of the ride
  function baked(kind) { var l = [BITS[kind]].concat(MORE[kind] || []), ok = true, e; l.forEach(function (i) { e = pic(i); if (!e || !e.ready) ok = false; }); return ok; }
  // the painted versions: same places and motion as PART, which stays as the fallback
  var PIX = {
    gear_tires: function (o) { var c = own(o), k = o.r / 0.35; g.translate(o.x, o.y); if (o.wob > 0.02) g.scale(1 + o.wob * 0.04, 1 - o.wob * 0.1); put('bk_gear', 0, 0, o.ang, k, k, c); put('bk_gearhub', 0, 0, -o.ang * 1.4, k, k, c); },
    holo_tires: function (o) {
      var r = o.r, k = tc(o, '#46e8ff'), t = o.t || 0, i, a, q = floor(t * 12); g.translate(o.x, o.y); if (o.wob > 0.02) g.scale(1 + o.wob * 0.04, 1 - o.wob * 0.1); Ci(0, 0, r - 0.02, 'rgba(14,34,52,0.45)');
      g.save(); g.rotate(o.ang); g.lineCap = 'butt'; [[r - 0.032, 0.07, shade(k, -0.62), 0.8, 9, 0.66], [r - 0.024, 0.034, mix(k, '#2a6a80', 0.45), 0.9, 9, 0.5], [r - 0.014, 0.018, k, 0.9, 9, 0.34], [r - 0.01, 0.008, '#e8ffff', 0.95, 9, 0.16], [r - 0.095, 0.014, '#d04a90', 0.8, 5, 0.6]].forEach(function (z, n) { g.globalAlpha = z[3]; g.lineWidth = z[1]; g.strokeStyle = z[2]; for (i = 0; i < z[4]; i++) { a = i * TAU / z[4] + n * 0.05 + 0.05 * hash(i, q + n); g.beginPath(); g.arc(0, 0, z[0], a, a + z[5] * (0.85 + 0.3 * hash(i + 3, q))); g.stroke(); } });
      for (i = 0; i < 5; i++) { a = i * TAU / 5; g.globalAlpha = 0.45; Pg([cos(a) * 0.08, sin(a) * 0.08, cos(a + 0.1) * (r - 0.12), sin(a + 0.1) * (r - 0.12), cos(a - 0.03) * (r - 0.09), sin(a - 0.03) * (r - 0.09)], k); g.globalAlpha = 0.9; Ln([cos(a) * 0.1, sin(a) * 0.1, cos(a) * (r - 0.12), sin(a) * (r - 0.12)], 0.007, '#e8ffff'); } g.globalAlpha = 1; put('bk_holohub', 0, 0, 0, 1); g.restore();
    },
    clockwork_steed: function (o) {
      var G = o.G, c = own(o), a0 = wAng(o, 0), a1 = wAng(o, 1), R0 = o.rear, F0 = o.front, i, t = o.t || 0, tw = floor(t * 12) / 12, sp = min(1, (o.spd || 0) / 12), bob = 0.018 * sin(a0 * 2) * (0.3 + sp), cr = 0.2, k = c || '#c08a3c';
      function leg(hx0, hy0, ax, ay, ang, far, l) { var fx = ax + cos(ang) * cr, fy = ay + sin(ang) * cr * 0.85, w = far ? '#4a2f38' : c, a; knee(hx0, hy0, fx, fy, l, l, 1); a = atan2(fy - kn[1], fx - kn[0]); put('bk_shin', kn[0], kn[1], a, l / 0.37, far ? 0.9 : 1, far ? w : ''); put('bk_thigh', hx0, hy0, atan2(kn[1] - hy0, kn[0] - hx0), l / 0.37, far ? 0.9 : 1, w); put('bk_hoof', fx, fy, clamp(cos(ang) * 0.5, -0.5, 0.5), 1, 1, far ? w : ''); }
      leg(-0.42, 0.4, R0[0], R0[1], a0 + PI, true, 0.37); leg(0.36, 0.38, F0[0], F0[1], a1 + PI * 1.15, true, 0.38);
      for (i = 0; i < 7; i++) { var ty = 0.6 + bob - i * 0.012, w = 0.05 * sin(tw * 7 + i) * (0.4 + sp), ex = -0.9 - 0.08 * sp - 0.03 * hash(i, 4), ey = ty - 0.22 + 0.28 * sp - i * 0.035 + w; g.fillStyle = [shade(k, -0.5), k, shade(k, 0.4)][i % 3]; g.beginPath(); g.moveTo(-0.52, ty + 0.014); g.quadraticCurveTo(-0.72 - 0.03 * i, ty + 0.13 - 0.05 * i * (1 - sp), ex, ey); g.quadraticCurveTo(-0.71 - 0.03 * i, ty + 0.085 - 0.05 * i * (1 - sp), -0.52, ty - 0.014); g.fill(); }
      g.save(); g.translate(0, bob); put('bk_horse', 0, 0, 0, 1, 1, c); g.save(); g.beginPath(); g.ellipse(-0.02, 0.43, 0.155, 0.1, 0, 0, TAU); g.clip(); put('bk_gearhub', 0.075, 0.47, -a0 * 1.15, 0.8, 0.8, '#b0683a'); put('bk_gearhub', -0.03, 0.42, a0 * 0.8, 1.05); put('bk_gearhub', 0.09, 0.35, a0 * 1.7, 0.6); g.restore();
      var nod = 0.035 * sin(a1 * 2 + 1) * sp; g.save(); g.translate(0.4, 0.58); g.rotate(nod); put('bk_neck', 0, 0, 0, 1, 1, c); g.translate(0.07, 0.5); g.rotate(-0.5 - nod * 1.5); put('bk_head', 0, 0, 0, 1, 1, c); if (o.boost || o.fury) for (i = 0; i < 4; i++) { var h1 = hash(i, floor(t * 12)); g.globalAlpha = 0.8 - i * 0.16; Pg([0.38 + i * 0.05, 0.03, 0.43 + i * 0.06, 0.05 + h1 * 0.04, 0.45 + i * 0.06, 0.01, 0.4 + i * 0.05, -0.02 - h1 * 0.02], i & 1 ? '#d8b090' : '#f4e0c8'); } g.globalAlpha = 1; g.restore();
      Qd(0.67, 0.93, 0.5, 0.9, G.grip[0], G.grip[1] - bob, 0.02, '#4a1f1a'); Qd(0.67, 0.936, 0.5, 0.908, G.grip[0], G.grip[1] - bob + 0.006, 0.008, '#c0523a'); T(G.grip[0] - 0.05, G.grip[1] - bob, G.grip[0] + 0.05, G.grip[1] - bob + 0.02, 0.03, '#4a2a22'); g.restore();
      leg(-0.44, 0.42 + bob, R0[0], R0[1], a0, false, 0.37); leg(0.38, 0.4 + bob, F0[0], F0[1], a1 + PI * 0.15, false, 0.38); keyLive(-0.5, 0.56 + bob, 0.24, t * (1.2 + (o.thr || 0) * 5), g);
    },
    time_frame: function (o) {
      var G = o.G, c = own(o), k = c || '#d0a04c', t = o.t || 0, i, a, sp = o.spd || 0, R0 = o.rear, F0 = o.front, x = -0.5, y = 0.74, q = floor(t * 12); put('bk_dial', x, y, 0, 0.94, 0.94, c); a = -t * 0.9; g.save(); g.translate(x, y); g.rotate(a); Pg([-0.05, -0.014, 0.13, -0.012, 0.15, -0.032, 0.19, 0, 0.15, 0.032, 0.13, 0.012, -0.05, 0.014], '#3a2040'); g.rotate(-t * (3 + sp * 0.4)); Pg([-0.08, -0.008, 0.27, 0, -0.08, 0.008], '#b03a26'); Ci(0, 0, 0.028, '#8a5a30'); Ci(-0.005, 0.006, 0.014, '#ffe0a0'); g.restore();
      [[0.07, shade(k, -0.55), 0], [0.05, shade(k, -0.12), 0.003], [0.014, shade(k, 0.5), 0.016]].forEach(function (z) { g.lineWidth = z[0]; g.strokeStyle = z[1]; g.beginPath(); g.moveTo(R0[0], R0[1] + z[2]); g.quadraticCurveTo(-0.62, 0.1 + z[2], -0.47, 0.11 + z[2]); g.moveTo(R0[0], R0[1] + z[2]); g.quadraticCurveTo(-0.6, 0.22 + z[2], -0.45, 0.365 + z[2]); g.stroke(); }); put('bk_sleigh', 0, 0, 0, 1, 1, c);
      g.globalAlpha = 0.95; [[-0.02, 0.09, 0.3], [0.09, 0.1, 0.28]].forEach(function (p, j) { for (i = 0; i < 3; i++) { a = ((floor(t * 12) / 12 * 0.9 + j * 0.5 + i / 3) % 1) * (p[2] - 0.05) + p[1] + 0.025; Pg([p[0] - 0.024, a, p[0], a + 0.035, p[0] + 0.024, a, p[0], a - 0.012], i & 1 ? '#c8a0ff' : '#b8ffff'); } }); g.globalAlpha = 1;
      [R0, F0].forEach(function (p, j) { for (i = 0; i < 3; i++) { Ar(p[0], p[1], 0.105 + i * 0.036, 0.35 * PI, 0.95 * PI, 0.026, '#6a3426'); Ar(p[0], p[1], 0.108 + i * 0.036, 0.36 * PI, 0.94 * PI, 0.014, i & 1 ? '#c07848' : '#e8a060'); } var ap = [], n; for (n = 0; n < 6; n++) ap.push(p[0] + cos(PI * (0.35 + n * 0.12)) * 0.16, p[1] + sin(PI * (0.35 + n * 0.12)) * 0.16); dash(ap, 0.014, '#b8ffff', 3 + round(4 * (o.thr || 0)), t, j * 9); });
      T(G.ht[0] - 0.02, G.ht[1] + 0.02, G.grip[0], G.grip[1], 0.034, k); T(G.grip[0] - 0.06, G.grip[1], G.grip[0] + 0.05, G.grip[1] + 0.015, 0.03, '#4a2a22'); a = 0.12 + 0.3 * (o.thr || 0); T(0.16, 0.46, 0.16 + sin(a) * 0.22, 0.46 + cos(a) * 0.22, 0.022, '#a89486'); put('bk_jewel', 0.16 + sin(a) * 0.24, 0.46 + cos(a) * 0.24, -a, 0.5);
    },
    maglev_susp: function (o) {
      var G = o.G, c = own(o), k = tc(o, '#8ab0ff'), hb = G.hb, F = o.front, R0 = o.rear, i, t = o.t || 0, q = floor(t * 12); [[hb[0], hb[1], F[0], F[1], 1], [G.shock[0], G.shock[1], lerp(G.bb[0], R0[0], 0.62), lerp(G.bb[1], R0[1], 0.62) + 0.02, 0.8]].forEach(function (p, j) { var dx = p[2] - p[0], dy = p[3] - p[1], l = sqrt(dx * dx + dy * dy) || 1, z = p[4], m = l * 0.5 + 0.012 * sin(t * 5 + j), gap = 0.05, s = (l * 0.5 - gap) / 0.23; g.save(); g.translate(p[0], p[1]); g.rotate(atan2(dy, dx)); put('bk_mag', m - gap, 0, 0, s, z, c); g.save(); g.translate(m + gap, 0); g.scale(-1, 1); put('bk_mag', 0, 0, 0, s, z, c); g.restore();
        for (i = 0; i < 4; i++) { var y = (i - 1.5) * 0.036 * z, b = (hash(i, q) - 0.5) * 0.04; g.fillStyle = i & 1 ? '#f0f8ff' : k; g.beginPath(); g.moveTo(m - gap, y - 0.007); g.lineTo(m, y * 1.5 + b - 0.009); g.lineTo(m + gap, y); g.lineTo(m, y * 1.5 + b + 0.009); g.fill(); } g.restore(); }); Ri(F[0], F[1], 0.118, 0.028, '#4a4456'); Ar(F[0], F[1], 0.122, 1.4, 3.6, 0.009, '#d8b090');
    },
    chain_brake: function (o) {
      var G = o.G, i, a, R0 = o.rear, F = o.front, t = o.t || 0, dn = o.brake ? 1 : 0, q = floor(t * 12), k = own(o) || '#8f8488', on = dn && (o.spd || 0) > 1; [R0, F].forEach(function (p, j) { for (i = 0; i < 11; i++) { a = i * TAU / 11 + (j ? wAng(o, 1) : wAng(o, 0)); g.save(); g.translate(p[0] + cos(a) * 0.135, p[1] + sin(a) * 0.135); g.rotate(a + PI / 2); g.lineWidth = 0.024; g.strokeStyle = '#3a2a34'; g.beginPath(); g.ellipse(0, 0, 0.04, i & 1 ? 0.008 : 0.022, 0, 0, TAU); g.stroke(); g.lineWidth = 0.012; g.strokeStyle = i & 1 ? shade(k, -0.2) : shade(k, 0.3); g.stroke(); g.restore(); } if (on) for (i = 0; i < 6; i++) { a = hash(i + j * 7, q) * TAU; Pg([p[0] + cos(a) * 0.13, p[1] + sin(a) * 0.13, p[0] + cos(a + 0.2) * 0.2, p[1] + sin(a + 0.2) * 0.2, p[0] + cos(a + 0.5) * 0.15, p[1] + sin(a + 0.5) * 0.15], i & 1 ? '#ffd27a' : '#e8702a'); } });
      var x0 = G.rack[0] - 0.02, y0 = G.rack[1] - 0.04, x1 = x0 - 0.2 - dn * 0.14, y1 = (dn ? -G.r + 0.2 : y0 - 0.2) + 0.012 * sin(t * 6), n = dn ? 8 : 4; for (i = 0; i <= n; i++) { a = i / n; Ri(lerp(x0, x1, a) - sin(a * PI) * 0.03, lerp(y0, y1, a) - sin(a * PI) * 0.03, 0.019, 0.015, '#3a2a34'); Ri(lerp(x0, x1, a) - sin(a * PI) * 0.03, lerp(y0, y1, a) - sin(a * PI) * 0.03 + 0.002, 0.019, 0.007, shade(k, i & 1 ? -0.1 : 0.35)); }
      put('bk_anchor', x1, y1 - 0.02, dn ? -0.5 : 0.08 * sin(t * 4), 1.1, 1.1, own(o)); if (dn && (o.spd || 0) > 2) for (i = 0; i < 7; i++) { a = hash(q + i, 5); n = hash(q, i); Pg([x1 - 0.05, -G.r + 0.02, x1 - 0.1 - a * 0.35, -G.r + 0.05 + n * 0.2, x1 - 0.08 - a * 0.22, -G.r + 0.02 + n * 0.1], i & 1 ? '#ffd27a' : '#e8702a'); }
    },
    knight_armor: function (o) { var G = o.G, c = own(o), ht = G.ht, r = G.r / 0.35, t = floor((o.t || 0) * 12) / 12, bl = clamp((o.spd || 0) / 14, 0, 1), i; put('bk_guardf', o.front[0], o.front[1], 0, r, r, c); put('bk_guardr', o.rear[0], o.rear[1], 0, r, r, c); for (i = 0; i < 7; i++) { var x = ht[0] - 0.2 - bl * 0.12 - i * 0.018, y = ht[1] + 0.27 - i * 0.04 + 0.025 * sin(t * 9 + i); g.fillStyle = ['#7a2a22', '#b8452e', '#e07a4a'][i % 3]; g.beginPath(); g.moveTo(ht[0] + 0.005, ht[1] + 0.085); g.quadraticCurveTo(ht[0] - 0.06 - i * 0.015, ht[1] + 0.31 - bl * 0.05 - i * 0.02, x, y); g.quadraticCurveTo(ht[0] - 0.07 - i * 0.01, ht[1] + 0.23 - bl * 0.05 - i * 0.02, ht[0] - 0.03, ht[1] + 0.08); g.fill(); } put('bk_breast', ht[0], ht[1], 0, 1, 1, c); put('bk_flank', G.st[0], G.bb[1], 0, 1, 1, c); },
    fusion_cell: function (o) {
      var G = o.G, k = tc(o, '#59f0c8'), x = G.rack[0], y = G.rack[1], t = o.t || 0, i, j, q = floor(t * 12), a; Ln([x + 0.18, y + 0.03, -0.3, y - 0.05, G.eng[0] - 0.05, G.eng[1] + 0.05], 0.03, '#2a1c28'); Ln([x + 0.18, y + 0.035, -0.3, y - 0.045, G.eng[0] - 0.05, G.eng[1] + 0.055], 0.01, '#8a5a48'); put('bk_star', x, y, 0, 1, 1, own(o)); g.save(); g.translate(x, y + 0.18);
      for (i = 0; i < 9; i++) { a = i * TAU / 9 + hash(i, q >> 1) * 0.5; j = 0.07 + 0.05 * hash(i, q); g.globalAlpha = 0.85; Pg([cos(a - 0.22) * 0.04, sin(a - 0.22) * 0.04, cos(a) * j, sin(a) * j, cos(a + 0.22) * 0.04, sin(a + 0.22) * 0.04], i & 1 ? k : shade(k, -0.25)); } g.globalAlpha = 1; for (i = 0; i < 2; i++) { g.save(); g.rotate(i ? 0.5 : -0.5); g.lineWidth = 0.013; g.strokeStyle = i ? '#d8fff2' : k; for (j = 0; j < 3; j++) { a = j * TAU / 3 + t * 2 + 0.3 * hash(j, q); g.beginPath(); g.ellipse(0, 0, 0.125, 0.045, 0, a, a + 1.4); g.stroke(); } a = t * (6 + i) + i * 2; Ci(cos(a) * 0.125, sin(a) * 0.045, 0.014, '#fff'); g.restore(); } Pg([-0.045, 0, -0.02, 0.04, 0.025, 0.042, 0.047, 0.005, 0.02, -0.04, -0.025, -0.038], '#d0fff0'); Pg([-0.03, 0.005, -0.01, 0.028, 0.02, 0.022, 0.025, -0.01, -0.005, -0.025], '#ffffff'); g.restore();
    },
    quantum_motor: function (o) {
      var G = o.G, k = tc(o, '#b04dff'), x = G.eng[0], y = G.eng[1], t = o.t || 0, th = o.thr || 0, i, j, a, sp = 2 + th * 9 + (o.boost ? 6 : 0), q = floor(t * 12); put('bk_bed', x, y, 0, 1, 1, own(o)); [1, 2].forEach(function (n) { a = hash(q, n) * TAU; g.globalAlpha = 0.45; Pg([x + cos(a) * 0.05 - 0.055, y + sin(a) * 0.05, x + cos(a) * 0.05, y + sin(a) * 0.05 + 0.06, x + cos(a) * 0.05 + 0.055, y + sin(a) * 0.05, x + cos(a) * 0.05, y + sin(a) * 0.05 - 0.06], n > 1 ? '#48c8d8' : k); }); g.globalAlpha = 1;
      for (i = 0; i < 8; i++) { a = i * TAU / 8 + hash(i, q >> 1); j = 0.09 + (0.05 + 0.05 * th) * hash(i, q); Pg([x + cos(a - 0.25) * 0.055, y + sin(a - 0.25) * 0.055, x + cos(a) * j, y + sin(a) * j, x + cos(a + 0.25) * 0.055, y + sin(a + 0.25) * 0.055], i & 1 ? k : shade(k, -0.35)); } Ci(x, y, 0.062, '#1a0c30'); Ar(x, y, 0.054, 1.2, 3.8, 0.016, shade(k, 0.4)); Pg([x - 0.022, y + 0.018, x - 0.004, y + 0.032, x + 0.002, y + 0.012], '#fff');
      for (i = 0; i < 3; i++) { g.save(); g.translate(x, y); g.rotate(i * PI / 3 + t * 0.4); g.lineWidth = 0.026; g.strokeStyle = '#3a2a40'; g.beginPath(); g.ellipse(0, 0, 0.165, 0.05, 0, 0, TAU); g.stroke(); g.lineWidth = 0.013; g.strokeStyle = i === 1 ? '#a08a94' : '#dcc4b0'; g.stroke(); a = t * sp + i * 2.1; Ci(cos(a) * 0.165, sin(a) * 0.05, 0.02, i === 1 ? '#7af0ff' : '#ff9ae0'); g.restore(); } tail(o, x, y, th, k, '#a89486', 0.13, 0.15);
    },
    eternity_engine: function (o) {
      var G = o.G, k = tc(o, '#ffd35a'), x = G.eng[0], y = G.eng[1] + 0.01, t = o.t || 0, th = o.thr || 0, i, a, l, R1 = 0.17, q = floor(t * 12), S = 0.7 + th * 2.6 + (o.boost ? 2 : 0); put('bk_foot', x, y, 0, 1, 1, own(o));
      function half(j, front) { a = t * S * (0.6 + j * 0.23) + j * 1.3; var rx = R1 * (0.86 + j * 0.16), ry = max(0.006, rx * abs(sin(a)) * 0.95); g.save(); g.translate(x, y); g.rotate(j * 1.05 + 0.25); [[0.032, front ? '#6a3c22' : '#4a2a24'], [0.02, front ? '#c08a3c' : '#7a4e2c'], [0.007, front ? '#ffe6a8' : '#a87434']].forEach(function (z) { g.beginPath(); g.ellipse(0, z[0] < 0.01 ? 0.004 : 0, rx, ry, 0, front ? PI : 0, front ? TAU : PI); g.lineWidth = z[0]; g.strokeStyle = z[1]; g.stroke(); }); g.restore(); }
      for (i = 0; i < 3; i++) half(i, false); for (i = 0; i < 11; i++) { a = i * TAU / 11 + 0.3 * hash(i, q >> 1); l = 0.105 + (0.03 + 0.05 * th) * hash(i, q); Pg([x + cos(a - 0.2) * 0.07, y + sin(a - 0.2) * 0.07, x + cos(a) * l, y + sin(a) * l, x + cos(a + 0.2) * 0.07, y + sin(a + 0.2) * 0.07], i % 3 ? '#e8852c' : k); } put('bk_core', x, y, 0, 1, 1, own(o)); for (i = 0; i < 3; i++) half(i, true); tail(o, x, y, th, k, '#c08a3c', 0.1, 0.17);
    },
    nonna_bot: function (o) {
      var G = o.G, t = o.t || 0, x = G.rack[0] - 0.3, y = G.rack[1] + 0.02, b = 0.012 * sin(t * 9), wv = o.boost || (o.pose && o.pose.airborne), ax = x + 0.2, ay; T(G.st[0], G.st[1] - 0.06, x, y, 0.035, '#6a5a60'); B(x - 0.13, y - 0.02, 0.26, 0.035, '#6a5a60'); y += b; ay = y + (wv ? 0.34 + 0.04 * sin(t * 16) : 0.2 + 0.02 * sin(t * 5)); function arm(x0, y0, x1, y1, x2, y2) { Ln([x0, y0, x1, y1, x2, y2], 0.036, '#5a4a54'); Ln([x0, y0 + 0.005, x1, y1 + 0.005, x2, y2 + 0.005], 0.014, '#c0aca4'); Ci(x1, y1, 0.021, '#8a7a7c'); Ci(x2, y2, 0.024, '#d8ccc0'); }
      arm(x - 0.08, y + 0.2, x - 0.17, y + 0.12, x - 0.12, y + 0.04); put('bk_nonna', x, y, 0, 1, 1, own(o)); put('bk_spoon', ax, ay, 0.9, 1); arm(x + 0.07, y + 0.2, x + 0.15, y + 0.16, ax, ay); Bf(x - 0.02, y + 0.235, 0.04, 0.035, '#6a5a60'); put('bk_nhead', x, y + 0.34, 0.05 * sin(t * 1.7) + (wv ? 0.12 : 0), 1);
    },
    rewind_watch: function (o) {
      var G = o.G, c = own(o), k = c || '#c89848', t = o.t || 0, x = G.rack[0] - 0.34, y = G.rack[1] + 0.2, r = 0.19, sw = 0.05 * sin(t * 2.3) - clamp((o.spd || 0) * 0.008, 0, 0.15), i, a; T(G.st[0], G.st[1] - 0.04, x + 0.02, y - r - 0.01, 0.032, '#7a4a30'); for (i = 0; i < 7; i++) { a = i / 7; Ri(lerp(x + 0.02, G.st[0], a), lerp(y + r + 0.09, G.st[1] + 0.05, a) - sin(a * PI) * 0.09, 0.016, 0.012, '#6a3c26'); Ri(lerp(x + 0.02, G.st[0], a), lerp(y + r + 0.09, G.st[1] + 0.05, a) - sin(a * PI) * 0.09 + 0.002, 0.016, 0.005, shade(k, 0.4)); }
      g.save(); g.translate(x, y); g.rotate(sw); put('bk_watch', 0, 0, 0, 1, 1, c); for (i = 0; i < 5; i++) { a = t * 2 + i * 0.32; g.globalAlpha = 0.25 + i * 0.13; Ar(0, 0, 0.07, a, a + 0.24, 0.016, '#7a48d8'); } g.globalAlpha = 1; g.save(); g.rotate(PI / 2 + t * 0.3); Pg([-0.03, -0.009, 0.06, -0.008, 0.07, -0.02, 0.095, 0, 0.07, 0.02, 0.06, 0.008, -0.03, 0.009], '#3a2040'); g.restore(); g.save(); g.rotate(PI / 2 + t * 2.4); Pg([-0.04, -0.006, 0.13, 0, -0.04, 0.006], '#3a2040'); g.restore(); Ci(0, 0, 0.014, '#b03a26'); g.restore();
    },
    siege_ballista: function (o) {
      var ht = o.G.ht, c = own(o), f = o.fire || 0, x = ht[0] + 0.1, y = ht[1] + 0.17, st = -0.2 + 0.26 * f; T(ht[0] + 0.02, ht[1] + 0.04, x, y, 0.04, '#6a5a60'); g.save(); g.translate(x, y); g.rotate(0.05); var a = 1.9 - 0.25 * f, bx = 0.23, tx = bx + cos(a) * 0.31, ty = 0.03 + sin(a) * 0.31; [1, -1].forEach(function (s) { Ln([tx, s * ty, st, 0.02], 0.015, '#6a4a38'); Ln([tx, s * ty, st, 0.02], 0.007, '#f0dcb8'); }); g.save(); g.scale(1, -1); put('bk_limb', bx, 0.03, a, 1, 1, c); g.restore(); put('bk_stock', 0, 0, 0, 1, 1, c); put('bk_limb', bx, 0.03, a, 1, 1, c); if (f < 0.35) put('bk_bolt', st, 0.045, 0, (0.56 - st) / 0.6, 1); put('bk_gearhub', -0.24, -0.005, (o.t || 0) * (f > 0 ? 9 : 0.4), 0.6); keyLive(-0.3, -0.005, 0.12, (o.t || 0) * 1.5, g); g.restore();
    },
    prism_laser: function (o) {
      var ht = o.G.ht, k = tc(o, '#ff4fd8'), f = o.fire || 0, t = o.t || 0, x = ht[0] + 0.1, y = ht[1] + 0.17, i, a, l, h, q = floor(t * 12), C = ['#e85a4a', '#ffb04a', '#fff0a0', '#7ae08a', '#4ad8e8', '#a878f0']; T(ht[0] + 0.02, ht[1] + 0.04, x, y, 0.038, '#6a5a60'); g.save(); g.translate(x, y); for (i = 0; i < 6; i++) { a = (i - 2.5) * 0.055; h = 0.008 + (f > 0 ? 0.016 : 0) + 0.006 * hash(i, q); l = f > 0 ? 0.6 + f * 0.7 + 0.2 * hash(i, q + 4) : 0.13 + 0.05 * hash(i, q); Pg([0.17, 0, 0.17 + cos(a) * l * 0.6 - sin(a) * h, sin(a) * l * 0.6 + cos(a) * h, 0.17 + cos(a) * l, sin(a) * l, 0.17 + cos(a) * l * 0.6 + sin(a) * h, sin(a) * l * 0.6 - cos(a) * h], C[i]); } if (f > 0) Pg([0.17, -0.02, 0.7, -0.03 * f, 1.5, 0, 0.7, 0.03 * f, 0.17, 0.02], '#fff8f0');
      put('bk_laser', 0, 0, 0, 1, 1, own(o)); for (i = 0; i < 4; i++) Bf(-0.19 + i * 0.05, 0.012, 0.03, 0.024, i < 1 + (t * 5 % 4) ? k : '#5c3060'); if (f > 0) for (i = 0; i < 9; i++) { a = i * TAU / 9 + hash(i, q); l = 0.13 + 0.12 * f * hash(i, q + 9); Pg([0.155 + cos(a - 0.16) * 0.08, sin(a - 0.16) * 0.08, 0.155 + cos(a) * l, sin(a) * l, 0.155 + cos(a + 0.16) * 0.08, sin(a + 0.16) * 0.08], i & 1 ? '#ffd8f0' : k); } put('bk_prism', 0.155, 0, 0.08 * sin(t * 3), 1.1); g.restore();
    },
    clock_hands: function (o) { var ht = o.G.ht, c = own(o), f = o.fire || 0, t = o.t || 0, x = ht[0] + 0.1, y = ht[1] + 0.19, i, j, a, l; T(ht[0] + 0.02, ht[1] + 0.04, x, y, 0.036, '#7a4a30'); put('bk_boss', x, y, 0, 0.9); for (i = 0; i < 2; i++) { l = i ? 1 : 0.75; a = -t * (f > 0 ? 22 : 1.1) * (i ? 1 : 0.6) + i * 2.4; if (f > 0.25) for (j = 0; j < 4; j++) { g.globalAlpha = f * (0.6 - j * 0.13); Ar(x, y, l * 0.32, a + 0.15 + j * 0.42, a + 0.5 + j * 0.42, 0.05 - j * 0.01, j & 1 ? '#c89ae8' : '#ffe6a0'); } g.globalAlpha = 1; put('bk_hand', x, y, a, l, 1, c); } Ci(x, y, 0.024, '#8a3a26'); Ci(x - 0.005, y + 0.006, 0.01, '#ffb08a'); }
  };
  function tail(o, x, y, th, k, metal, y0, y1) { // exhaust horn with a flat flame on twos
    var hw = o.G.hw, i, q = floor((o.t || 0) * 12), a, ex = -hw - 0.09; [[0.054, shade(metal, -0.55), 0], [0.036, metal, 0.003], [0.01, shade(metal, 0.5), 0.012]].forEach(function (z) { Ln([x - 0.14, y - 0.08 + z[2], -hw + 0.16, y0 + z[2], ex, y1 + z[2]], z[0], z[1]); }); Pg([ex + 0.04, y1 + 0.028, ex - 0.02, y1 + 0.05, ex - 0.02, y1 - 0.045, ex + 0.04, y1 - 0.03], shade(metal, -0.25)); Pg([ex + 0.035, y1 + 0.024, ex - 0.018, y1 + 0.044, ex - 0.018, y1 + 0.02], shade(metal, 0.4));
    if (th > 0.1 || o.boost) { a = 0.14 + th * 0.24 + (o.boost ? 0.25 : 0); [[1, 0.036, shade(k, -0.35)], [0.75, 0.026, k], [0.45, 0.014, '#fffbe8']].forEach(function (z, n) { i = hash(n, q); Pg([ex - 0.02, y1 + z[1], ex - a * z[0] * 0.45, y1 + z[1] * (0.5 + i), ex - a * z[0] * (0.85 + 0.3 * i), y1 + (i - 0.5) * 0.03, ex - a * z[0] * 0.5, y1 - z[1] * (0.6 + 0.6 * i), ex - 0.02, y1 - z[1]], z[2]); }); } if (o.exh) { o.exh[0] = ex - 0.02; o.exh[1] = y1; }
  }
  function add2(f) { var p = g.globalCompositeOperation, a = g.globalAlpha; g.globalCompositeOperation = 'lighter'; f(); g.globalCompositeOperation = p; g.globalAlpha = a; }
  function gl(k, x, y, r, a) { g.globalAlpha = min(1, a); g.drawImage(glow(k), x - r, y - r, 2 * r, 2 * r); }
  function gear(x, y, r, n, a, k, sp) { // small gear drawn as a path (bike parts are few)
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = shade(k, -0.35); g.beginPath(); gearPath(g, r, n, r * 0.24); g.arc(0, 0, r * 0.5, 0, TAU, true); g.fill('evenodd'); g.fillStyle = k; g.beginPath(); gearPath(g, r * 0.93, n, r * 0.22); g.arc(0, 0, r * 0.54, 0, TAU, true); g.fill('evenodd');
    for (var i = 0; i < (sp || 4); i++) { var b = i * TAU / (sp || 4); Ln([0, 0, cos(b) * r * 0.58, sin(b) * r * 0.58], r * 0.16, k); } Ci(0, 0, r * 0.2, shade(k, -0.45)); Ci(r * 0.03, r * 0.03, r * 0.11, shade(k, 0.4)); g.restore(); Ar(x, y, r * 0.66, 0.4, 1.9, r * 0.06, 'rgba(255,245,205,0.7)');
  }
  function key2(x, y, s, a, k) { var r = s * 0.34, q = cos(a), i; Ln([x, y, x - s * 0.6, y], s * 0.2, shade(k, -0.4)); Ln([x, y, x - s * 0.6, y], s * 0.11, k); for (i = -1; i <= 1; i += 2) { g.lineWidth = s * 0.2; g.strokeStyle = shade(k, -0.45); g.beginPath(); g.ellipse(x - s * 0.76, y + i * q * s * 0.36, s * 0.17, max(0.004, r * abs(q)), 0, 0, TAU); g.stroke(); g.lineWidth = s * 0.12; g.strokeStyle = i * q > 0 ? shade(k, 0.18) : shade(k, -0.12); g.stroke(); } }
  // two-bone leg: hip (hx, hy) → foot, knee to the side sd; returns the knee
  var kn = [0, 0];
  function knee(hx0, hy0, fx, fy, l1, l2, sd) { var dx = fx - hx0, dy = fy - hy0, d = clamp(sqrt(dx * dx + dy * dy), 0.02, l1 + l2 - 0.002), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = sqrt(max(0, l1 * l1 - a * a)) * sd, ux = dx / d, uy = dy / d; kn[0] = hx0 + ux * a - uy * h; kn[1] = hy0 + uy * a + ux * h; }
  function wAng(o, i) { var w = o.pose && o.pose.wa; return w && isFinite(w[i]) ? w[i] : -(o.t || 0) * (o.spd || 0) / 0.35; }

  var PART = {
    // ---- wheels (o.x, o.y, o.r, o.ang)
    gear_tires: function (o) {
      var r = o.r, k = tc(o, '#c79a3a'), i, a; g.translate(o.x, o.y); if (o.wob > 0.02) g.scale(1 + o.wob * 0.04, 1 - o.wob * 0.1); g.rotate(o.ang);
      g.fillStyle = '#17150f'; g.beginPath(); gearPath(g, r + 0.012, 14, 0.062); g.arc(0, 0, r - 0.1, 0, TAU, true); g.fill('evenodd'); // rubber teeth
      g.fillStyle = 'rgba(255,240,210,0.16)'; for (i = 0; i < 14; i++) { a = i * TAU / 14; g.save(); g.rotate(a); g.fillRect(r - 0.035, -0.02, 0.03, 0.04); g.restore(); }
      Ri(0, 0, r - 0.085, 0.055, shade(k, -0.4)); Ri(0, 0, r - 0.083, 0.036, k); Ri(0, 0, r - 0.074, 0.008, shade(k, 0.6));
      for (i = 0; i < 6; i++) { a = i * TAU / 6; g.save(); g.rotate(a); Pg([0.04, -0.03, r - 0.1, -0.016, r - 0.1, 0.016, 0.04, 0.03], shade(k, -0.18)); Ln([0.05, 0.006, r - 0.11, 0.004], 0.008, shade(k, 0.45)); Rv(r - 0.085, 0, 0.014, '#6b4a1a'); g.restore(); }
      g.rotate(-o.ang * 2.4); g.fillStyle = shade(k, 0.1); g.beginPath(); gearPath(g, 0.1, 9, 0.026); g.fill(); Ci(0, 0, 0.05, shade(k, -0.5)); Ci(0.006, 0.006, 0.026, '#e9e4d2');
    },
    holo_tires: function (o) {
      var r = o.r, k = tc(o, '#46e8ff'), i, a, t = o.t || 0, fl = sin(t * 37 + o.x) > 0.93 ? 0.45 : 1; g.translate(o.x, o.y); if (o.wob > 0.02) g.scale(1 + o.wob * 0.04, 1 - o.wob * 0.1);
      Ci(0, 0, r - 0.03, 'rgba(10,30,60,0.42)');
      add2(function () { gl(k, 0, 0, r * 1.75, 0.4 * fl); Ri(0, 0, r - 0.02, 0.1, rgba(k, 0.24 * fl)); Ri(0, 0, r - 0.012, 0.022, rgba(k, 0.95 * fl)); Ri(0, 0, r - 0.075, 0.01, rgba('#ff5fd0', 0.9 * fl)); });
      g.save(); g.rotate(o.ang); g.strokeStyle = rgba(shade(k, 0.55), 0.9 * fl); g.lineWidth = 0.016; g.beginPath(); for (i = 0; i < 9; i++) { a = i * TAU / 9; g.moveTo(cos(a) * (r - 0.075), sin(a) * (r - 0.075)); g.lineTo(cos(a + 0.22) * r, sin(a + 0.22) * r); } g.stroke();
      g.strokeStyle = rgba(k, 0.6 * fl); g.lineWidth = 0.01; g.beginPath(); for (i = 0; i < 3; i++) { a = i * TAU / 3; g.moveTo(cos(a) * 0.09, sin(a) * 0.09); g.lineTo(cos(a) * (r - 0.08), sin(a) * (r - 0.08)); g.arc(0, 0, r - 0.13, a, a + 1.2); } g.stroke(); g.restore();
      Ci(0, 0, 0.085, '#1b2036'); Ri(0, 0, 0.085, 0.018, '#c9d6ff'); g.save(); g.rotate(o.ang); for (i = 0; i < 3; i++) { a = i * TAU / 3; Ci(cos(a) * 0.05, sin(a) * 0.05, 0.013, k); } g.restore(); Ci(0, 0, 0.022, '#fff');
    },
    // ---- frames
    clockwork_steed: function (o) {
      var G = o.G, k = tc(o, '#b98a3c'), hi = shade(k, 0.35), lo = shade(k, -0.45), a0 = wAng(o, 0), a1 = wAng(o, 1), R0 = o.rear, F0 = o.front, i, t = o.t || 0, sp = min(1, (o.spd || 0) / 12), bob = 0.018 * sin(a0 * 2) * (0.3 + sp), cr = 0.2, air = o.pose && o.pose.airborne;
      function leg(hx0, hy0, ax, ay, ang, sd, far, l1, l2) {
        var fx = ax + cos(ang) * cr, fy = ay + sin(ang) * cr * 0.85, c1 = far ? shade(k, -0.42) : shade(k, 0.02), c2 = far ? '#4a4038' : '#a7adb5'; knee(hx0, hy0, fx, fy, l1, l2, sd);
        T(hx0, hy0, kn[0], kn[1], 0.11, c1); T(kn[0], kn[1], fx, fy, 0.058, c2); Ci(kn[0], kn[1], 0.043, far ? '#3a2a18' : lo); if (!far) { Ci(kn[0], kn[1], 0.028, hi); Ci(hx0, hy0, 0.062, lo); Ri(hx0, hy0, 0.045, 0.012, hi); }
        g.save(); g.translate(fx, fy); g.rotate(clamp(cos(ang) * 0.5, -0.5, 0.5)); Pg([-0.055, 0.05, 0.035, 0.05, 0.085, -0.05, -0.065, -0.05], far ? '#1c1712' : '#2f2a26'); if (!far) Bf(-0.065, -0.062, 0.15, 0.022, '#c9ced6'); g.restore();
      }
      leg(-0.42, 0.4, R0[0], R0[1], a0 + PI, 1, true, 0.37, 0.37); leg(0.36, 0.38, F0[0], F0[1], a1 + PI * 1.15, 1, true, 0.38, 0.38);
      // tail: watch springs streaming back
      for (i = 0; i < 4; i++) { var ty = 0.6 + bob - i * 0.02, w = 0.05 * sin(t * 7 + i) * (0.4 + sp); Qd(-0.54, ty, -0.72 - 0.05 * i, ty + 0.1 - 0.1 * i * (1 - sp), -0.92 - 0.07 * sp, ty - 0.2 + 0.26 * sp - i * 0.06 + w, 0.022, i & 1 ? hi : shade(k, -0.2)); }
      g.save(); g.translate(0, bob);
      // body: barrel of riveted brass plates, open ribs show the train inside
      g.fillStyle = grad(0, 0.24, 0, 0.68, [0, shade(k, -0.6), 0.45, k, 0.85, hi, 1, shade(k, 0.1)]); g.beginPath(); g.moveTo(-0.58, 0.5); g.bezierCurveTo(-0.6, 0.7, -0.36, 0.7, -0.24, 0.63); g.bezierCurveTo(-0.05, 0.57, 0.1, 0.6, 0.24, 0.65); g.bezierCurveTo(0.42, 0.72, 0.53, 0.6, 0.5, 0.42); g.bezierCurveTo(0.48, 0.26, 0.3, 0.24, 0.16, 0.25); g.bezierCurveTo(-0.05, 0.25, -0.12, 0.31, -0.26, 0.29); g.bezierCurveTo(-0.46, 0.24, -0.57, 0.32, -0.58, 0.5); g.closePath(); g.fill(); g.lineWidth = 0.014; g.strokeStyle = lo; g.stroke();
      El(-0.02, 0.43, 0.17, 0.115, 0, '#1c0f06'); g.save(); g.beginPath(); g.ellipse(-0.02, 0.43, 0.165, 0.11, 0, 0, TAU); g.clip(); gear(-0.07, 0.43, 0.1, 10, a0 * 0.8, '#d9a441', 4); gear(0.09, 0.47, 0.07, 8, -a0 * 1.15 + 0.2, '#b0683a', 3); gear(0.06, 0.35, 0.045, 7, a0 * 1.7, '#c9ced6', 3); g.restore(); g.lineWidth = 0.02; g.strokeStyle = hi; g.beginPath(); g.ellipse(-0.02, 0.43, 0.17, 0.115, 0, 0, TAU); g.stroke();
      Qd(-0.28, 0.63, -0.22, 0.46, -0.27, 0.3, 0.012, lo); Qd(0.24, 0.64, 0.3, 0.46, 0.22, 0.26, 0.012, lo); for (i = 0; i < 5; i++) { Rv(-0.31 + 0.012 * sin(i * 0.9), 0.36 + i * 0.055, 0.011, hi); Rv(0.285, 0.33 + i * 0.065, 0.011, hi); }
      // neck and head
      var nod = 0.035 * sin(a1 * 2 + 1) * sp; g.save(); g.translate(0.4, 0.58); g.rotate(nod); g.fillStyle = grad(-0.1, 0, 0.2, 0.2, [0, shade(k, -0.35), 0.5, k, 1, hi]); g.beginPath(); g.moveTo(-0.17, 0.02); g.quadraticCurveTo(-0.02, 0.2, 0.0, 0.47); g.lineTo(0.13, 0.52); g.quadraticCurveTo(0.19, 0.22, 0.13, -0.12); g.closePath(); g.fill(); g.strokeStyle = lo; g.lineWidth = 0.012; g.stroke();
      for (i = 0; i < 5; i++) Ln([-0.1 + i * 0.022, 0.1 + i * 0.08, 0.15 + i * 0.002, 0.05 + i * 0.088], 0.012, 'rgba(60,30,6,0.55)');
      for (i = 0; i < 7; i++) { var mx = -0.13 + i * 0.022 - (i < 2 ? 0.02 : 0), my = 0.08 + i * 0.07; Pg([mx, my, mx - 0.09 - 0.02 * sin(t * 8 + i) * sp, my + 0.03, mx + 0.02, my + 0.075], i & 1 ? '#c9563a' : '#8f3322'); } // mane of red spring steel
      g.translate(0.07, 0.5); g.rotate(-0.5 - nod * 1.5); g.fillStyle = grad(0, -0.1, 0, 0.12, [0, shade(k, -0.4), 0.6, k, 1, hi]); g.beginPath(); g.moveTo(-0.08, 0.05); g.quadraticCurveTo(0.0, 0.12, 0.1, 0.085); g.lineTo(0.31, 0.035); g.quadraticCurveTo(0.37, 0.0, 0.33, -0.055); g.lineTo(0.2, -0.065); g.quadraticCurveTo(0.08, -0.12, -0.04, -0.09); g.closePath(); g.fill(); g.lineWidth = 0.012; g.strokeStyle = lo; g.stroke(); Pg([-0.03, 0.08, -0.03, 0.2, 0.05, 0.1], hi); Pg([-0.08, 0.05, -0.1, 0.17, -0.02, 0.09], lo); Ln([0.31, -0.02, 0.19, -0.03], 0.012, lo); Ci(0.31, 0.012, 0.012, '#1c0f06'); Ln([0.2, 0.07, 0.17, -0.07], 0.018, '#8f3322'); Rv(0.185, 0.0, 0.02, hi); Ci(0.075, 0.03, 0.03, '#2a1608'); Ci(0.075, 0.03, 0.02, CYAN); add2(function () { gl(CYAN, 0.075, 0.03, 0.12, 0.7); });
      if (o.boost || o.fury) for (i = 0; i < 3; i++) { g.globalAlpha = 0.5 - i * 0.14; Ci(0.38 + i * 0.05, 0.02 + i * 0.02 + 0.01 * sin(t * 20), 0.03 + i * 0.015, '#f4ead8'); } g.globalAlpha = 1; g.restore();
      Qd(0.67, 0.93, 0.5, 0.92, G.grip[0], G.grip[1] - bob, 0.016, '#5a2a1a'); T(G.grip[0] - 0.05, G.grip[1] - bob, G.grip[0] + 0.05, G.grip[1] - bob + 0.02, 0.03, '#2a1c14'); // reins = handlebar
      // saddle, blanket, the key on the flank
      Pg([-0.38, 0.65, -0.03, 0.62, -0.05, 0.36, -0.12, 0.33, -0.36, 0.4], '#8f3322'); Ln([-0.36, 0.41, -0.12, 0.345, -0.055, 0.37], 0.016, '#f0cf7a'); g.fillStyle = '#3a1f12'; g.beginPath(); g.moveTo(-0.42, 0.74); g.quadraticCurveTo(-0.2, 0.62, 0.04, 0.72); g.lineTo(0.02, 0.655); g.quadraticCurveTo(-0.18, 0.58, -0.38, 0.655); g.fill(); Qd(-0.4, 0.735, -0.2, 0.635, 0.03, 0.712, 0.012, '#a8643a');
      g.restore(); leg(-0.44, 0.42 + bob, R0[0], R0[1], a0, 1, false, 0.37, 0.37); leg(0.38, 0.4 + bob, F0[0], F0[1], a1 + PI * 0.15, 1, false, 0.38, 0.38);
      Ci(-0.5, 0.56 + bob, 0.055, lo); Ri(-0.5, 0.56 + bob, 0.042, 0.012, hi); key2(-0.5, 0.56 + bob, 0.24, t * (1.2 + (o.thr || 0) * 5), '#e8b84a');
    },
    time_frame: function (o) {
      var G = o.G, k = tc(o, '#e2b85a'), hi = shade(k, 0.45), lo = shade(k, -0.5), t = o.t || 0, i, a, hw = G.hw, sp = (o.spd || 0), dx = -0.5, dy = 0.74, dr = 0.36, pu = 0.5 + 0.5 * sin(t * 4), R0 = o.rear, F0 = o.front;
      // the great dial behind the seat, turning with the ride
      Ri(dx, dy, dr, 0.06, lo); Ri(dx, dy, dr, 0.036, k); Ri(dx, dy, dr + 0.012, 0.008, hi); Ci(dx, dy, dr - 0.025, 'rgba(255,240,196,0.9)'); El(dx - 0.02, dy + 0.02, dr * 0.8, dr * 0.8, 0, 'rgba(255,250,228,0.55)');
      g.save(); g.translate(dx, dy); g.rotate(-t * 0.5 - (o.pose && o.pose.wa ? -wAng(o, 0) * 0.12 : 0)); for (i = 0; i < 12; i++) { a = i * TAU / 12; Ln([cos(a) * (dr - 0.05), sin(a) * (dr - 0.05), cos(a) * (dr - (i % 3 ? 0.085 : 0.12)), sin(a) * (dr - (i % 3 ? 0.085 : 0.12))], i % 3 ? 0.014 : 0.024, '#4a2a10'); } g.restore();
      Ri(dx, dy, dr * 0.52, 0.01, '#8a5a24'); a = -t * 0.9; Ln([dx, dy, dx + cos(a) * dr * 0.44, dy + sin(a) * dr * 0.44], 0.03, '#3a1f0a'); a = -t * (4 + sp * 0.4); Ln([dx - cos(a) * 0.05, dy - sin(a) * 0.05, dx + cos(a) * dr * 0.74, dy + sin(a) * dr * 0.74], 0.016, '#a8301a'); Ci(dx, dy, 0.035, lo); Ci(dx, dy, 0.022, hi);
      // sleigh rails of polished brass
      g.lineCap = 'round'; [[0.075, lo], [0.05, k], [0.014, hi]].forEach(function (z, j) { var d = j === 2 ? 0.014 : 0; g.lineWidth = z[0]; g.strokeStyle = z[1]; g.beginPath(); g.moveTo(R0[0], R0[1] + d); g.bezierCurveTo(-0.5, 0.18 + d, -0.42, 0.02 + d, -0.1, 0.0 + d); g.bezierCurveTo(0.2, -0.02 + d, 0.3, 0.16 + d, G.hb[0], G.hb[1] + d); g.bezierCurveTo(G.ht[0] + 0.02, G.ht[1] + d, G.ht[0] + 0.0, G.ht[1] + 0.16 + d, G.ht[0] + 0.13, G.ht[1] + 0.17 + d); g.stroke(); g.beginPath(); g.moveTo(R0[0], R0[1] + d); g.quadraticCurveTo(-0.52, 0.4 + d, G.st[0], G.st[1] + d); g.quadraticCurveTo(0.1, G.st[1] + 0.02 + d, G.hb[0], G.hb[1] + d); g.stroke(); });
      Ri(G.ht[0] + 0.13, G.ht[1] + 0.115, 0.055, 0.026, k); T(G.bb[0], G.bb[1] + 0.02, G.st[0], G.st[1], 0.04, k); T(0.16, 0.05, 0.12, G.st[1] + 0.01, 0.032, k);
      // glass tubes with light that climbs
      [[-0.02, 0.09, 0.3], [0.09, 0.1, 0.28]].forEach(function (q, j) { Bf(q[0] - 0.034, q[1], 0.068, q[2], 'rgba(120,230,255,0.24)'); add2(function () { gl('#62f1ff', q[0], q[1] + q[2] * ((t * 0.9 + j * 0.5) % 1), 0.13, 0.9); gl('#b46bff', q[0], q[1] + q[2] / 2, 0.24, 0.35 + 0.3 * pu); }); Ln([q[0] + 0.016, q[1] + 0.04, q[0] + 0.016, q[1] + q[2] - 0.05], 0.011, 'rgba(255,255,255,0.75)'); B(q[0] - 0.045, q[1] - 0.025, 0.09, 0.035, k); B(q[0] - 0.045, q[1] + q[2] - 0.01, 0.09, 0.035, k); });
      // glowing coils over both hubs
      [R0, F0].forEach(function (q, j) { for (i = 0; i < 3; i++) Ar(q[0], q[1], 0.1 + i * 0.042, 0.35 * PI, 0.95 * PI, 0.02, i & 1 ? '#b87333' : '#d98a4a'); add2(function () { gl('#62f1ff', q[0], q[1], 0.3, 0.35 + 0.35 * (o.thr || 0) + 0.15 * pu); Ar(q[0], q[1], 0.142, 0.35 * PI, 0.95 * PI, 0.008, 'rgba(140,240,255,0.9)'); }); });
      // buttoned velvet seat
      g.fillStyle = grad(-0.4, 0, 0.0, 0, [0, '#4a0f1c', 1, '#a82c40']); g.beginPath(); g.moveTo(-0.38, 0.5); g.quadraticCurveTo(-0.42, 0.86, -0.36, 0.9); g.quadraticCurveTo(-0.28, 0.9, -0.29, 0.62); g.lineTo(0.02, 0.6); g.quadraticCurveTo(0.06, 0.54, 0.0, 0.5); g.closePath(); g.fill(); g.lineWidth = 0.014; g.strokeStyle = k; g.stroke(); for (i = 0; i < 3; i++) { Ci(-0.345, 0.66 + i * 0.08, 0.011, '#f0cf7a'); Ci(-0.22 + i * 0.09, 0.555, 0.011, '#f0cf7a'); }
      // lever with a crystal knob
      T(G.ht[0] - 0.02, G.ht[1] + 0.02, G.grip[0], G.grip[1], 0.03, k); T(G.grip[0] - 0.06, G.grip[1], G.grip[0] + 0.05, G.grip[1] + 0.015, 0.03, '#2a1c14'); a = 0.12 + 0.3 * (o.thr || 0); T(0.16, 0.46, 0.16 + sin(a) * 0.22, 0.46 + cos(a) * 0.22, 0.02, '#c9ced6'); Ci(0.16 + sin(a) * 0.22, 0.46 + cos(a) * 0.22, 0.032, '#b46bff'); Ci(0.165 + sin(a) * 0.22, 0.47 + cos(a) * 0.22, 0.012, '#fff'); Gl(G.ht[0] + 0.02, G.ht[1] - 0.12, 0.05, 0.05, '#ffe9a8');
    },
    // ---- suspension
    maglev_susp: function (o) {
      var G = o.G, k = tc(o, '#6f7dff'), hb = G.hb, F = o.front, R0 = o.rear, i, t = o.t || 0; [[hb[0], hb[1], F[0], F[1], 1], [G.shock[0], G.shock[1], lerp(G.bb[0], R0[0], 0.62), lerp(G.bb[1], R0[1], 0.62) + 0.02, 0.8]].forEach(function (q, j) {
        var dx = q[2] - q[0], dy = q[3] - q[1], l = sqrt(dx * dx + dy * dy) || 1, z = q[4], gap = 0.1 + 0.02 * sin(t * 5 + j); g.save(); g.translate(q[0], q[1]); g.rotate(atan2(dy, dx));
        T(0, 0, l * 0.36, 0, 0.05 * z, '#c9d2ea'); T(l * 0.36 + gap, 0, l, 0, 0.045 * z, '#c9d2ea'); // two halves that never touch
        [l * 0.36, l * 0.36 + gap].forEach(function (x, n) { B(x - (n ? 0.0 : 0.05), -0.075 * z, 0.05, 0.15 * z, '#39406a'); Bf(x - (n ? 0.0 : 0.05) + 0.01, -0.06 * z, 0.012, 0.12 * z, '#d98a4a'); Bf(x - (n ? 0.0 : 0.05) + 0.03, -0.06 * z, 0.012, 0.12 * z, '#d98a4a'); });
        add2(function () { gl(k, l * 0.36 + gap / 2, 0, 0.2 * z, 0.75); for (i = 0; i < 3; i++) { var y = (i - 1) * 0.045 * z; Qd(l * 0.36, y, l * 0.36 + gap / 2, y * (1.9 + 0.4 * sin(t * 13 + i)), l * 0.36 + gap, y, 0.009, i === 1 ? '#ffffff' : rgba(shade(k, 0.4), 0.95)); } }); g.restore(); });
      Ri(F[0], F[1], 0.12, 0.022, '#39406a'); add2(function () { Ri(F[0], F[1], 0.12, 0.008, k); });
    },
    // ---- brakes: harbour chain round the hub, a little anchor that drops when you brake
    chain_brake: function (o) {
      var G = o.G, k = tc(o, '#7b8088'), i, a, R0 = o.rear, F = o.front, an = -wAng(o, 0), t = o.t || 0, dn = o.brake ? 1 : 0; [R0, F].forEach(function (q, j) { var n = 11, r = 0.135; for (i = 0; i < n; i++) { a = i * TAU / n + (j ? wAng(o, 1) : wAng(o, 0)); g.save(); g.translate(q[0] + cos(a) * r, q[1] + sin(a) * r); g.rotate(a + PI / 2); g.lineWidth = 0.018; g.strokeStyle = i & 1 ? shade(k, -0.4) : shade(k, 0.25); g.beginPath(); g.ellipse(0, 0, 0.044, i & 1 ? 0.01 : 0.024, 0, 0, TAU); g.stroke(); g.restore(); } if (dn && (o.spd || 0) > 1) add2(function () { gl('#ff8a2a', q[0], q[1], 0.26, 0.6 + 0.3 * sin(t * 40)); }); });
      var x0 = G.rack[0] - 0.02, y0 = G.rack[1] - 0.04, x1 = x0 - 0.2 - dn * 0.14, y1 = (dn ? -G.r + 0.2 : y0 - 0.2) + 0.012 * sin(t * 6), n = dn ? 8 : 4; for (i = 0; i <= n; i++) { a = i / n; Ri(lerp(x0, x1, a) - sin(a * PI) * 0.03, lerp(y0, y1, a) - sin(a * PI) * 0.03, 0.019, 0.011, i & 1 ? shade(k, -0.35) : shade(k, 0.3)); }
      g.save(); g.translate(x1, y1); g.rotate(dn ? -0.5 : 0.08 * sin(t * 4)); Ln([0, 0, 0, -0.17], 0.036, shade(k, -0.45)); Ln([0, 0, 0, -0.17], 0.02, shade(k, 0.2)); Ln([-0.055, -0.04, 0.055, -0.04], 0.022, k); Ar(0, -0.08, 0.1, PI * 1.08, PI * 1.92, 0.034, shade(k, -0.4)); Ar(0, -0.08, 0.1, PI * 1.08, PI * 1.92, 0.018, shade(k, 0.15)); Pg([-0.13, -0.075, -0.075, -0.09, -0.1, -0.14], k); Pg([0.13, -0.075, 0.075, -0.09, 0.1, -0.14], shade(k, 0.3)); Ri(0, 0.02, 0.022, 0.012, k); g.restore();
      if (dn && (o.spd || 0) > 2) for (i = 0; i < 6; i++) { a = hash(floor(t * 24) + i, 5); Ln([x1 - 0.05, -G.r + 0.02, x1 - 0.1 - a * 0.35, -G.r + 0.04 + hash(floor(t * 24), i) * 0.2], 0.014, i & 1 ? '#ffd27a' : '#ff8a2a'); }
    },
    // ---- armour: engraved plate, visor lines, a crest of brass
    knight_armor: function (o) {
      var G = o.G, k = tc(o, '#c9ccd2'), ht = G.ht, hw = G.hw, r = G.r, F = o.front, R0 = o.rear, hi = shade(k, 0.55), lo = shade(k, -0.55), au = '#d9a441', i, a;
      function plate(p, y0, y1) { g.fillStyle = grad(p[0], y0, p[0] + 0.24, y1, [0, shade(k, -0.42), 0.45, k, 0.62, hi, 0.75, k, 1, shade(k, -0.12)]); pathOf(p); g.closePath(); g.fill(); g.lineWidth = 0.018; g.strokeStyle = lo; g.stroke(); g.lineWidth = 0.009; g.strokeStyle = au; g.stroke(); }
      // poleyn guards over the wheels: three overlapping lames each
      [[F, 0.2, 1.65], [R0, 1.0, 2.75]].forEach(function (q) { for (i = 0; i < 3; i++) { var b0 = lerp(q[1], q[2], i / 3), b1 = lerp(q[1], q[2], (i + 1) / 3) + 0.05, rr = r + 0.055 + (i & 1) * 0.012; Ar(q[0][0], q[0][1], rr, b0, b1, 0.07, lo); Ar(q[0][0], q[0][1], rr, b0, b1, 0.052, shade(k, -0.05 + i * 0.1)); Ar(q[0][0], q[0][1], rr + 0.016, b0 + 0.04, b1 - 0.04, 0.01, hi); a = b0 + 0.05; Rv(q[0][0] + cos(a) * rr, q[0][1] + sin(a) * rr, 0.013, au); } });
      // breastplate in front of the frame
      plate([ht[0] - 0.06, ht[1] + 0.1, ht[0] + 0.15, ht[1] + 0.05, ht[0] + 0.21, ht[1] - 0.16, ht[0] + 0.08, ht[1] - 0.38, ht[0] - 0.13, ht[1] - 0.45, ht[0] - 0.16, ht[1] - 0.14], ht[1] - 0.4, ht[1]); Qd(ht[0] + 0.05, ht[1] + 0.07, ht[0] + 0.12, ht[1] - 0.16, ht[0] - 0.04, ht[1] - 0.42, 0.01, hi);
      g.save(); g.translate(ht[0] + 0.01, ht[1] - 0.15); g.strokeStyle = 'rgba(40,30,20,0.75)'; g.lineWidth = 0.009; g.beginPath(); gearPath(g, 0.075, 10, 0.018); g.stroke(); Ri(0, 0, 0.032, 0.009, 'rgba(40,30,20,0.75)'); for (i = 0; i < 4; i++) { a = i * TAU / 4 + 0.6; g.strokeStyle = 'rgba(217,164,65,0.95)'; g.lineWidth = 0.008; g.beginPath(); g.moveTo(cos(a) * 0.09, sin(a) * 0.09); g.quadraticCurveTo(cos(a + 0.5) * 0.15, sin(a + 0.5) * 0.15, cos(a + 0.9) * 0.1, sin(a + 0.9) * 0.1); g.stroke(); } g.restore();
      // flank plate with visor slits
      var sx = G.st[0], sy = G.bb[1]; plate([sx - 0.02, sy + 0.32, sx + 0.3, sy + 0.34, sx + 0.38, sy + 0.2, sx + 0.27, sy - 0.02, sx + 0.04, sy - 0.02, sx - 0.05, sy + 0.14], sy, sy + 0.34); for (i = 0; i < 4; i++) Bf(sx + 0.08 + i * 0.055, sy + 0.16, 0.022, 0.09, '#17130f'); Ln([sx + 0.03, sy + 0.07, sx + 0.29, sy + 0.07], 0.01, au); for (i = 0; i < 3; i++) Rv(sx + 0.06 + i * 0.1, sy + 0.028, 0.012, au);
      // crest
      var t = o.t || 0, bl = clamp((o.spd || 0) / 14, 0, 1); for (i = 0; i < 5; i++) Qd(ht[0] - 0.02, ht[1] + 0.1, ht[0] - 0.08 - i * 0.02, ht[1] + 0.3 - bl * 0.05 - i * 0.015, ht[0] - 0.2 - bl * 0.12 - i * 0.02, ht[1] + 0.24 - i * 0.05 + 0.02 * sin(t * 9 + i), 0.03, i & 1 ? '#a8301f' : '#d9482e');
    },
    // ---- energy: a bottled star
    fusion_cell: function (o) {
      var G = o.G, k = tc(o, '#59f0c8'), x = G.rack[0], y = G.rack[1], t = o.t || 0, i, pu = 0.5 + 0.5 * sin(t * 5); B(x - 0.19, y, 0.38, 0.06, '#39406a'); B(x - 0.19, y + 0.3, 0.38, 0.05, '#39406a'); Bf(x - 0.16, y + 0.06, 0.32, 0.24, 'rgba(20,40,60,0.6)');
      add2(function () { gl(k, x, y + 0.18, 0.42, 0.55 + 0.2 * pu); }); g.save(); g.translate(x, y + 0.18); for (i = 0; i < 2; i++) { g.save(); g.rotate(i ? 0.5 : -0.5); g.lineWidth = 0.03; g.strokeStyle = rgba(k, 0.55); g.beginPath(); g.ellipse(0, 0, 0.13, 0.045, 0, 0, TAU); g.stroke(); g.lineWidth = 0.01; g.strokeStyle = '#eafffa'; g.stroke(); var a = t * (6 + i) + i * 2; Ci(cos(a) * 0.13, sin(a) * 0.045, 0.014, '#fff'); g.restore(); } Ci(0, 0, 0.042 + 0.008 * pu, '#ffffff'); g.restore();
      [-0.165, 0.135].forEach(function (d) { B(x + d, y + 0.05, 0.03, 0.26, '#c9d2ea'); }); for (i = 0; i < 3; i++) Bf(x - 0.19, y + 0.012 + i * 0.016, 0.38, 0.005, 'rgba(255,255,255,0.18)'); Ln([x + 0.1, y + 0.33, x + 0.06, y + 0.29, x + 0.12, y + 0.12], 0.012, 'rgba(255,255,255,0.7)'); Gl(x - 0.14, y + 0.31, 0.05, 0.022, '#7dff9a'); Gl(x - 0.06, y + 0.31, 0.05, 0.022, k); Ln([x + 0.18, y + 0.03, -0.3, y - 0.05, G.eng[0] - 0.05, G.eng[1] + 0.05], 0.024, '#1b2036'); Ln([x + 0.18, y + 0.03, -0.3, y - 0.05, G.eng[0] - 0.05, G.eng[1] + 0.05], 0.007, k);
    },
    // ---- motors
    quantum_motor: function (o) {
      var G = o.G, k = tc(o, '#b04dff'), x = G.eng[0], y = G.eng[1], t = o.t || 0, th = o.thr || 0, i, a, sp = 2 + th * 9 + (o.boost ? 6 : 0), q = floor(t * 14); B(x - 0.17, y - 0.13, 0.34, 0.07, '#2b2f4a'); T(x - 0.15, y - 0.1, x - 0.12, y + 0.12, 0.035, '#c9d2ea'); T(x + 0.15, y - 0.1, x + 0.12, y + 0.12, 0.035, '#c9d2ea');
      add2(function () { gl(k, x, y, 0.42 + 0.1 * th, 0.6 + 0.3 * th); for (i = 0; i < 2; i++) { a = hash(q, i) * TAU; g.globalAlpha = 0.35; Ci(x + cos(a) * 0.05, y + sin(a) * 0.05, 0.06, i ? '#46e8ff' : k); } }); g.globalAlpha = 1; // it is here and there at once
      Ci(x, y, 0.062, '#120828'); Ri(x, y, 0.062, 0.014, shade(k, 0.55)); Ci(x + 0.012, y + 0.014, 0.018, '#fff'); for (i = 0; i < 3; i++) { g.save(); g.translate(x, y); g.rotate(i * PI / 3 + t * 0.4); g.lineWidth = 0.02; g.strokeStyle = i === 1 ? '#8f9ad0' : '#d8dff0'; g.beginPath(); g.ellipse(0, 0, 0.165, 0.05, 0, 0, TAU); g.stroke(); a = t * sp + i * 2.1; Ci(cos(a) * 0.165, sin(a) * 0.05, 0.02, i === 1 ? '#46e8ff' : '#ff7ae0'); Ci(cos(a - 0.35) * 0.165, sin(a - 0.35) * 0.05, 0.012, 'rgba(255,180,255,0.6)'); g.restore(); }
      T(x - 0.14, y - 0.06, -G.hw + 0.16, 0.13, 0.05, '#4a5278'); T(-G.hw + 0.16, 0.13, -G.hw - 0.08, 0.15, 0.075, '#c9d2ea'); if (th > 0.1 || o.boost) add2(function () { a = 0.12 + th * 0.24 + (o.boost ? 0.25 : 0) + 0.03 * sin(t * 50); Pg([-G.hw - 0.08, 0.185, -G.hw - 0.08 - a, 0.15, -G.hw - 0.08, 0.115], rgba(k, 0.85)); Pg([-G.hw - 0.08, 0.17, -G.hw - 0.08 - a * 0.6, 0.15, -G.hw - 0.08, 0.13], '#fff'); }); if (o.exh) { o.exh[0] = -G.hw - 0.1; o.exh[1] = 0.15; }
    },
    eternity_engine: function (o) {
      var G = o.G, k = tc(o, '#ffd35a'), x = G.eng[0], y = G.eng[1] + 0.01, t = o.t || 0, th = o.thr || 0, i, a, R1 = 0.17, br = '#c08a34', pu = 0.5 + 0.5 * sin(t * 3.3), S = 0.7 + th * 2.6 + (o.boost ? 2 : 0);
      B(x - 0.12, y - 0.225, 0.24, 0.05, '#6b4316'); Pg([x - 0.09, y - 0.18, x - 0.03, y - 0.13, x + 0.03, y - 0.13, x + 0.09, y - 0.18], br); add2(function () { gl('#ff9a2e', x, y, 0.55 + 0.12 * th, 0.6 + 0.3 * th); gl(k, x, y, 0.3, 0.9); });
      function half(j, front) { a = t * S * (0.6 + j * 0.23) + j * 1.3; var rx = R1 * (0.86 + j * 0.16), ry = max(0.006, rx * abs(sin(a)) * 0.95); g.save(); g.translate(x, y); g.rotate(j * 1.05 + 0.25); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, front ? PI : 0, front ? TAU : PI); g.lineWidth = 0.027; g.strokeStyle = front ? '#7a4d18' : '#4a2f10'; g.stroke(); g.lineWidth = 0.017; g.strokeStyle = front ? br : '#8a5f22'; g.stroke(); if (front) { g.lineWidth = 0.005; g.strokeStyle = '#fff2c4'; g.stroke(); } g.restore(); }
      for (i = 0; i < 3; i++) half(i, false); g.strokeStyle = '#ffb53d'; g.lineWidth = 0.012; for (i = 0; i < 8; i++) { a = i * TAU / 8 + t * 0.6; Ln([x + cos(a) * 0.075, y + sin(a) * 0.075, x + cos(a) * (0.1 + 0.018 * sin(t * 9 + i * 2)), y + sin(a) * (0.1 + 0.018 * sin(t * 9 + i * 2))], 0.014, '#ffb53d'); }
      g.fillStyle = rgrad(x + 0.02, y + 0.02, 0, 0.078, [0, '#ffffff', 0.5, '#fff0b0', 1, '#ffab30']); g.beginPath(); g.arc(x, y, 0.074 + 0.006 * pu, 0, TAU); g.fill(); for (i = 0; i < 3; i++) half(i, true); Ci(x, y + R1 * 1.2, 0.022, '#f0cf7a'); Ci(x, y - R1 * 1.0, 0.018, br);
      T(x - 0.15, y - 0.14, -G.hw + 0.12, 0.1, 0.045, br); T(-G.hw + 0.12, 0.1, -G.hw - 0.1, 0.17, 0.062, '#e2b85a'); Ri(-G.hw - 0.1, 0.17, 0.034, 0.014, '#fff0b8'); if (th > 0.1 || o.boost) add2(function () { gl('#ffb53d', -G.hw - 0.16, 0.18, 0.2 + 0.2 * th, 0.9); a = 0.14 + th * 0.26 + (o.boost ? 0.25 : 0); Pg([-G.hw - 0.12, 0.215, -G.hw - 0.12 - a, 0.2 + 0.02 * sin(t * 40), -G.hw - 0.12, 0.135], 'rgba(255,196,80,0.9)'); }); if (o.exh) { o.exh[0] = -G.hw - 0.12; o.exh[1] = 0.18; }
    },
    // ---- extras
    nonna_bot: function (o) {
      var G = o.G, k = tc(o, '#ff9ab0'), t = o.t || 0, x = G.rack[0] - 0.3, y = G.rack[1] + 0.02, b = 0.012 * sin(t * 9), lk = sin(t * 0.7) > 0 ? 0.012 : -0.012, i, wv = o.boost || (o.pose && o.pose.airborne); T(G.st[0], G.st[1] - 0.06, x, y, 0.035, '#55585e'); B(x - 0.13, y - 0.02, 0.26, 0.035, '#55585e'); y += b;
      Pg([x - 0.13, y + 0.02, x - 0.085, y + 0.24, x + 0.085, y + 0.24, x + 0.13, y + 0.02], shade(k, -0.4)); Pg([x - 0.115, y + 0.02, x - 0.075, y + 0.235, x + 0.08, y + 0.235, x + 0.12, y + 0.02], k); Pg([x - 0.03, y + 0.02, x - 0.01, y + 0.21, x + 0.075, y + 0.21, x + 0.105, y + 0.02], '#fff6ea'); for (i = 0; i < 3; i++) Ci(x + 0.035, y + 0.06 + i * 0.05, 0.009, '#d9482e'); for (i = 0; i < 5; i++) Ci(x - 0.1 + i * 0.05, y + 0.026, 0.02, '#fff6ea'); // apron
      a_(x - 0.08, y + 0.2, x - 0.17, y + 0.12, x - 0.12, y + 0.04); var ax = x + 0.2, ay = y + (wv ? 0.34 + 0.04 * sin(t * 16) : 0.2 + 0.02 * sin(t * 5)); a_(x + 0.07, y + 0.2, x + 0.15, y + 0.16, ax, ay); function a_(x0, y0, x1, y1, x2, y2) { Ln([x0, y0, x1, y1, x2, y2], 0.03, '#7d838c'); Ci(x1, y1, 0.019, '#c9ced6'); Ci(x2, y2, 0.022, '#c9ced6'); }
      T(ax, ay, ax + 0.1, ay + 0.13, 0.022, '#a8743c'); El(ax + 0.12, ay + 0.16, 0.045, 0.03, 0.9, '#c9935a'); // wooden spoon
      Bf(x - 0.02, y + 0.235, 0.04, 0.035, '#7d838c'); Ci(x, y + 0.34, 0.1, '#8d939c'); Ci(x + 0.008, y + 0.345, 0.088, '#e4e8ee'); Ci(x - 0.085, y + 0.425, 0.05, '#b9bec6'); Ci(x - 0.08, y + 0.43, 0.036, '#eef1f5'); Ar(x, y + 0.35, 0.095, PI * 0.12, PI * 0.95, 0.03, '#c9ced6'); // steel bun
      for (i = 0; i < 2; i++) { var ex = x + 0.012 + i * 0.062; Ci(ex, y + 0.345, 0.028, '#2a2a30'); Ci(ex, y + 0.345, 0.021, '#ffd98a'); Ci(ex + lk, y + 0.345, 0.009, '#5a2a10'); Ri(ex, y + 0.345, 0.03, 0.008, '#d9a441'); } Ar(x + 0.045, y + 0.308, 0.026, PI * 1.1, PI * 1.9, 0.01, '#d9482e'); Ci(x - 0.01, y + 0.305, 0.014, 'rgba(255,110,130,0.7)'); Ln([x, y + 0.44, x + 0.01, y + 0.5], 0.01, '#7d838c'); Ci(x + 0.01, y + 0.51, 0.014, (floor(t * 2) & 1) ? '#7dff9a' : '#2f7a4a');
    },
    rewind_watch: function (o) {
      var G = o.G, k = tc(o, '#f0cf72'), t = o.t || 0, x = G.rack[0] - 0.34, y = G.rack[1] + 0.2, r = 0.19, sw = 0.05 * sin(t * 2.3) - clamp((o.spd || 0) * 0.008, 0, 0.15), i, a; T(G.st[0], G.st[1] - 0.04, x + 0.02, y - r - 0.01, 0.032, '#6b4316'); g.save(); g.translate(x, y); g.rotate(sw);
      add2(function () { gl('#b46bff', 0, 0, 0.42, 0.28 + 0.1 * sin(t * 3)); }); Ci(0, 0, r, shade(k, -0.5)); Ri(0, 0, r - 0.018, 0.034, k); Ar(0, 0, r - 0.012, 0.3, 2.3, 0.009, '#fffbe2'); Ci(0, 0, r - 0.036, '#fbf0cf'); for (i = 0; i < 12; i++) { a = i * TAU / 12; Ln([cos(a) * (r - 0.045), sin(a) * (r - 0.045), cos(a) * (r - (i % 3 ? 0.06 : 0.078)), sin(a) * (r - (i % 3 ? 0.06 : 0.078))], i % 3 ? 0.008 : 0.014, '#4a2a10'); }
      a = PI / 2 + t * 2.4; Ln([0, 0, cos(a) * 0.115, sin(a) * 0.115], 0.013, '#3a1f0a'); a = PI / 2 + t * 0.3; Ln([0, 0, cos(a) * 0.075, sin(a) * 0.075], 0.02, '#3a1f0a'); Ar(0, 0, 0.055, 0.4, 5.2, 0.01, '#7a3bd0'); Pg([0.055, 0.0, 0.028, 0.03, 0.066, 0.036], '#7a3bd0'); Ci(0, 0, 0.016, '#a8301a'); // hands run backwards
      B(-0.026, r - 0.005, 0.052, 0.045, shade(k, -0.1)); Ri(0, r + 0.072, 0.036, 0.015, k); El(-0.05, 0.07, 0.07, 0.028, 0.7, 'rgba(255,255,255,0.4)'); g.restore(); for (i = 0; i < 6; i++) Ri(lerp(x + 0.02, G.st[0], i / 6), lerp(y + r + 0.09, G.st[1] + 0.05, i / 6) - sin(i / 6 * PI) * 0.09, 0.016, 0.008, i & 1 ? shade(k, -0.3) : k);
    },
    // ---- weapons (mount: ht + (.1, .16))
    siege_ballista: function (o) {
      var ht = o.G.ht, k = tc(o, '#8a5f36'), f = o.fire || 0, x = ht[0] + 0.1, y = ht[1] + 0.17, dr = f > 0 ? f : 0, st = -0.2 + 0.26 * dr, i; T(ht[0] + 0.02, ht[1] + 0.04, x, y, 0.04, '#4a4e56'); g.save(); g.translate(x, y); g.rotate(0.05);
      B(-0.3, -0.032, 0.62, 0.062, k); Bf(-0.28, 0.018, 0.58, 0.012, 'rgba(255,225,170,0.35)'); B(0.2, -0.05, 0.07, 0.1, '#4a4e56'); B(-0.1, -0.05, 0.05, 0.1, '#4a4e56'); var bx = 0.23, tx = 0.06 - 0.05 * (1 - dr), ty = 0.3; [1, -1].forEach(function (s) { Qd(bx, s * 0.03, bx + 0.06, s * 0.2, tx, s * ty, 0.052, shade(k, -0.45)); Qd(bx, s * 0.03, bx + 0.06, s * 0.2, tx, s * ty, 0.034, shade(k, 0.1)); Ci(tx, s * ty, 0.02, '#c9ced6'); Ln([bx - 0.02, s * 0.06, bx + 0.03, s * 0.1], 0.02, '#c9b48a'); Ln([tx, s * ty, st, 0.02], 0.013, '#f0e2c0'); });
      if (f < 0.35) { Ln([st, 0.045, 0.42, 0.045], 0.026, '#c9935a'); Pg([0.4, 0.095, 0.56, 0.045, 0.4, -0.005, 0.43, 0.045], '#e9eef4'); Pg([st, 0.045, st - 0.06, 0.095, st + 0.03, 0.06], '#c9482e'); Pg([st, 0.045, st - 0.06, -0.005, st + 0.03, 0.03], '#8f3322'); } gear(-0.24, -0.005, 0.062, 8, (o.t || 0) * (f > 0 ? 9 : 0.4), '#d9a441', 4); key2(-0.3, -0.005, 0.12, (o.t || 0) * 1.5, '#e8b84a'); g.restore();
    },
    prism_laser: function (o) {
      var ht = o.G.ht, k = tc(o, '#ff4fd8'), f = o.fire || 0, t = o.t || 0, x = ht[0] + 0.1, y = ht[1] + 0.17, i, C = ['#ff5a5a', '#ffb53d', '#fff06a', '#6dff8a', '#46e8ff', '#a56bff']; T(ht[0] + 0.02, ht[1] + 0.04, x, y, 0.038, '#4a5278'); g.save(); g.translate(x, y); B(-0.24, -0.06, 0.3, 0.12, '#d8dff0'); Pg([-0.24, -0.06, -0.31, -0.03, -0.31, 0.05, -0.24, 0.06], '#8f9ad0'); Bf(-0.2, -0.045, 0.2, 0.022, '#39406a'); for (i = 0; i < 4; i++) Gl(-0.19 + i * 0.05, 0.012, 0.028, 0.026, i < 1 + (t * 5 % 4) ? k : '#5c3060');
      T(0.05, 0.075, 0.25, 0.075, 0.018, '#8f9ad0'); T(0.05, -0.075, 0.25, -0.075, 0.018, '#8f9ad0'); add2(function () { gl(k, 0.15, 0, 0.24 + 0.25 * f, 0.55 + 0.4 * f); }); g.save(); g.translate(0.155, 0); g.rotate(0.08 * sin(t * 3)); Pg([-0.075, -0.06, 0, 0.085, 0.075, -0.06], 'rgba(200,240,255,0.8)'); Pg([0, 0.085, 0.075, -0.06, 0.012, -0.03], 'rgba(255,255,255,0.75)'); Pg([-0.075, -0.06, 0.075, -0.06, 0.012, -0.03], 'rgba(255,120,220,0.55)'); g.lineWidth = 0.01; g.strokeStyle = '#fff'; pathOf([-0.075, -0.06, 0, 0.085, 0.075, -0.06]); g.closePath(); g.stroke(); g.restore();
      add2(function () { for (i = 0; i < 6; i++) { var a = (i - 2.5) * 0.055, l = f > 0 ? 0.5 + f * 0.7 : 0.15 + 0.03 * sin(t * 6 + i); g.globalAlpha = f > 0 ? 0.9 : 0.55; Ln([0.2, 0, 0.2 + cos(a) * l, sin(a) * l], f > 0 ? 0.03 : 0.014, C[i]); } if (f > 0) { g.globalAlpha = f; Ln([0.2, 0, 1.5, 0], 0.05, '#ffffff'); } }); g.globalAlpha = 1; g.restore();
    },
    clock_hands: function (o) {
      var ht = o.G.ht, k = tc(o, '#f5e1a4'), f = o.fire || 0, t = o.t || 0, x = ht[0] + 0.1, y = ht[1] + 0.19, i, a; T(ht[0] + 0.02, ht[1] + 0.04, x, y, 0.036, '#6b4316'); Ci(x, y, 0.1, '#6b4316'); Ri(x, y, 0.09, 0.02, '#d9a441'); Ci(x, y, 0.074, '#fbf0cf'); for (i = 0; i < 12; i++) { a = i * TAU / 12; Ln([x + cos(a) * 0.07, y + sin(a) * 0.07, x + cos(a) * 0.056, y + sin(a) * 0.056], 0.008, '#4a2a10'); }
      for (i = 0; i < 2; i++) { var l = i ? 0.36 : 0.27, sp = f > 0 ? 22 : 1.1; a = -t * sp * (i ? 1 : 0.6) + i * 2.4; if (f > 0.25) { add2(function () { g.globalAlpha = 0.5 * f; Ar(x, y, l * 0.9, a, a + 1.6, 0.05, '#ffe9a8'); }); g.globalAlpha = 1; } g.save(); g.translate(x, y); g.rotate(a); Pg([-0.06, -0.016, l * 0.5, -0.013, l * 0.66, -0.055, l, 0, l * 0.66, 0.055, l * 0.5, 0.013, -0.06, 0.016], '#4a3414'); Pg([-0.05, -0.008, l * 0.52, -0.006, l * 0.67, -0.04, l * 0.96, 0, l * 0.67, 0.04, l * 0.52, 0.006, -0.05, 0.008], k); Pg([l * 0.67, 0.04, l * 0.96, 0, l * 0.6, 0.0], '#fffdf0'); Ri(l * 0.44, 0, 0.026, 0.012, k); g.restore(); } Ci(x, y, 0.026, '#a8301a'); Ci(x + 0.005, y + 0.006, 0.011, '#ffb08a');
    }
  };
  function part(x, kind, o) {
    var f = PART[kind], pg0 = g; if (!f || !o) return false; if (PIX[kind] && baked(kind)) f = PIX[kind]; if (kind !== 'gear_tires' && kind !== 'holo_tires' && !o.G) return false; g = x; x.lineCap = 'round'; x.lineJoin = 'round';
    try { f(o); } finally { g = pg0; } return true;
  }

  // ================================================================== ETERNO: upgrade levels 16..20 (violet night + white gold)
  var VIO = '#8b5cff', VID = '#3a1f8a', WGO = '#fff0c8', PRIS = ['#ff5f7a', '#ffb04a', '#fff27a', '#74ff9a', '#5ad8ff', '#a77bff'];
  function at(o, s) { // centre and size of a slot on the bike
    var G = o.G, h = G.ht; switch (s) {
      case 'frame': return [lerp(G.bb[0], h[0], 0.45), lerp(G.bb[1], h[1], 0.62), 0.3]; case 'motor': return [o.mot ? o.mot[0] : G.eng[0], o.mot ? o.mot[1] : G.eng[1], 0.17]; case 'energy': return [G.rack[0], G.rack[1] + 0.14, 0.2]; case 'tires': return [o.rear[0], o.rear[1], G.r]; case 'brakes': return [o.front[0], o.front[1], 0.13];
      case 'suspension': return [lerp(G.hb[0], o.front[0], 0.45), lerp(G.hb[1], o.front[1], 0.45), 0.13]; case 'armor': return [h[0] + 0.04, h[1] - 0.14, 0.2]; case 'weapon': return [h[0] + 0.14, h[1] + 0.17, 0.18]; case 'extra': return [G.rack[0] - 0.3, G.rack[1] + 0.3, 0.17]; } return [0, 0.3, 0.3];
  }
  function outline(o, s, dx, dy) { // the inlay line of a slot into the current path (false = this slot wears a jewel instead)
    var G = o.G, F = o.front, R0 = o.rear, h = G.ht, a; g.beginPath(); if (s === 'frame') { g.moveTo(G.st[0] + dx, G.st[1] + dy); g.lineTo(h[0] + dx, h[1] - 0.03 + dy); g.lineTo(G.hb[0] + dx, G.hb[1] + dy); g.lineTo(G.bb[0] + dx, G.bb[1] + 0.03 + dy); return true; }
    if (s === 'tires') { a = G.r - 0.075; g.arc(R0[0] + dx, R0[1] + dy, a, 0, TAU); g.moveTo(F[0] + dx + a, F[1] + dy); g.arc(F[0] + dx, F[1] + dy, a, 0, TAU); return true; }
    if (s === 'suspension') { g.moveTo(G.hb[0] + dx, G.hb[1] + dy); g.lineTo(F[0] + dx, F[1] + dy); return true; } if (s === 'armor') { g.moveTo(h[0] + 0.15 + dx, h[1] + 0.05 + dy); g.lineTo(h[0] + 0.2 + dx, h[1] - 0.16 + dy); g.lineTo(h[0] + 0.07 + dx, h[1] - 0.38 + dy); return true; }
    if (s === 'weapon') { a = at(o, s); g.moveTo(a[0] - 0.18 + dx, a[1] + dy); g.lineTo(a[0] + 0.22 + dx, a[1] + 0.012 + dy); return true; } return false;
  }
  function jewel(x, y, s, t) { var i, a, q = floor(t * 12), l; for (i = 0; i < 4; i++) { a = i * PI / 2 + 0.4 * hash(q >> 2, i); l = s * (1.7 + 1.3 * hash(i, q >> 1)); Pg([x + cos(a - 0.3) * s, y + sin(a - 0.3) * s, x + cos(a) * l, y + sin(a) * l, x + cos(a + 0.3) * s, y + sin(a + 0.3) * s], i & 1 ? '#c8a0ff' : '#8a5cf0'); } if (put('bk_jewel', x, y, 0, s / 0.06)) return; add2(function () { gl(VIO, x, y, s * 3.4, 0.55 + 0.15 * sin(t * 3 + x * 5)); }); Pg([x, y + s * 1.35, x + s, y, x, y - s * 1.35, x - s, y], WGO); Pg([x, y + s * 1.02, x + s * 0.72, y, x, y - s * 1.02, x - s * 0.72, y], VIO); Pg([x, y + s * 1.02, x + s * 0.72, y, x, y], '#c9a8ff'); Pg([x, y - s * 1.02, x - s * 0.72, y, x, y], VID); }
  function panel(o, s) { var G = o.G, a = at(o, s); g.beginPath(); if (s === 'frame') { g.moveTo(G.st[0] + 0.05, G.st[1] - 0.05); g.lineTo(G.ht[0] - 0.03, G.ht[1] - 0.08); g.lineTo(G.hb[0] - 0.05, G.hb[1] - 0.02); g.lineTo(G.bb[0] + 0.04, G.bb[1] + 0.07); g.closePath(); return true; } if (s === 'tires') { g.arc(o.rear[0], o.rear[1], G.r - 0.09, 0, TAU); g.moveTo(o.front[0] + G.r - 0.09, o.front[1]); g.arc(o.front[0], o.front[1], G.r - 0.09, 0, TAU); return true; } if (s === 'armor') { var h = G.ht; g.moveTo(h[0] - 0.03, h[1] + 0.07); g.lineTo(h[0] + 0.14, h[1] + 0.02); g.lineTo(h[0] + 0.17, h[1] - 0.16); g.lineTo(h[0] + 0.02, h[1] - 0.35); g.lineTo(h[0] - 0.1, h[1] - 0.2); g.closePath(); return true; } return false; }
  function eterno(x, slot, lv, o) {
    if (!o || !o.G || !(lv >= 16)) return; var pg0 = g, t = o.t || 0, i, a, p, sp = clamp((o.spd || 0) / 16, 0, 1), n; g = x; x.lineCap = 'round'; x.lineJoin = 'round';
    try {
      if (slot === 'all') { all(o, lv, t, sp); return; }
      a = at(o, slot); n = SLOTI[slot] || 0;
      // 19: a window into the night sky inside the panels
      if (lv >= 19) { if (panel(o, slot)) { x.save(); x.fillStyle = slot === 'tires' ? 'rgba(26,12,74,0.2)' : 'rgba(26,12,74,0.34)'; x.fill(); x.clip(); var bx = slot === 'tires' ? [o.rear, o.front] : [a]; bx.forEach(function (q, z) { for (i = 0; i < 9; i++) { var hx0 = ((hash(i, n + z * 7) - t * 0.03 * (1 + (i & 1))) % 1 + 1) % 1, s = 0.006 + hash(i, n + 2) * 0.008; x.globalAlpha = 0.45 + 0.55 * sin(t * (2 + i * 0.4) + i * 2); if (x.globalAlpha > 0.05) Bf(q[0] + (hx0 - 0.5) * 0.7, q[1] + (hash(i, n + 5) - 0.5) * 0.6, s, s, i % 3 ? '#ffffff' : '#c9b4ff'); } x.globalAlpha = 0.35; El(q[0], q[1], 0.26, 0.07, 0.7, '#a56bff'); }); x.restore(); x.globalAlpha = 1; } }
      // 18: after-images: torn violet strokes left behind in time
      var tw = floor(t * 12) / 12; if (lv >= 18 && sp > 0.06 && (slot === 'frame' || slot === 'tires' || slot === 'weapon')) { x.lineCap = 'butt'; x.setLineDash([0.16, 0.05, 0.3, 0.09]); for (i = 3; i > 0; i--) { x.lineDashOffset = floor(t * 12) * 0.07 * i; outline(o, slot, -i * 0.15 * (0.35 + sp), 0.012 * i); x.globalAlpha = 0.3 - i * 0.07; x.lineWidth = 0.04 - i * 0.007; x.strokeStyle = i === 1 ? '#d8b0f0' : i === 2 ? '#8a5cd8' : '#4a5cc0'; x.stroke(); } x.setLineDash([]); x.lineCap = 'round'; x.globalAlpha = 1; }
      // 16: a white-gold inlay in a violet groove, sand of light running along it; the small parts carry a cut stone
      if (outline(o, slot, 0, 0)) { x.globalAlpha = 0.5; x.lineWidth = 0.026; x.strokeStyle = '#3f2378'; x.stroke(); x.lineWidth = 0.016; x.strokeStyle = '#8a5cd8'; x.stroke(); x.globalAlpha = 1; x.lineCap = 'butt'; x.setLineDash([0.13, 0.035, 0.06, 0.03]); x.lineDashOffset = -tw * 0.35; x.lineWidth = 0.011; x.strokeStyle = '#ffe2a0'; x.stroke(); x.setLineDash([]); x.lineCap = 'round'; }
      if (slot === 'tires') { p = (t * 0.6) % 1 * TAU; [o.rear, o.front].forEach(function (q) { x.globalAlpha = 0.6; for (i = 0; i < 2; i++) Ar(q[0], q[1], o.G.r - 0.075, p - i * 0.22, p - i * 0.22 + 0.16, 0.022 - i * 0.005, i & 1 ? '#d8b0ff' : '#fff4d8'); x.globalAlpha = 1; }); }
      else if (slot === 'motor') { for (i = 0; i < 3; i++) { p = t * 1.4 + i * TAU / 3; Ar(a[0], a[1], 0.155, p, p + 1.1, 0.024, '#4a2a90'); Ar(a[0], a[1], 0.157, p + 0.1, p + 0.9, 0.011, '#ffe2a0'); } }
      else if (slot === 'brakes') { jewel(o.rear[0], o.rear[1], 0.034, t); jewel(o.front[0], o.front[1], 0.034, t); }
      else if (slot === 'energy') jewel(o.G.rack[0], o.G.rack[1] + 0.02, 0.04, t); else if (slot === 'extra') jewel(o.G.st[0] - 0.04, o.G.st[1] - 0.05, 0.036, t); else if (slot === 'armor') jewel(o.G.ht[0] + 0.13, o.G.ht[1] - 0.06, 0.04, t); else if (slot === 'weapon') jewel(a[0] - 0.2, a[1], 0.028, t);
      // 17: numerals in orbit round the bike, one per slot
      if (lv >= 17) { var b = t * 0.9 + n * TAU / 9, R2 = o.G.hw + o.G.r + 0.16, s2 = 0.075 * (1 + 0.25 * sin(b)); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.26 + 0.2 * sin(b); x.save(); x.translate(cos(b) * R2, 0.36 + sin(b) * R2 * 0.36 + 0.02 * sin(t * 3 + n)); x.scale(1, -1); x.drawImage(glyph((n * 3 + 1) % 12, n & 1 ? VIO : '#ffe6a0'), -s2, -s2, 2 * s2, 2 * s2); x.restore(); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
    } finally { g = pg0; }
  }
  var SLOTI = { frame: 0, motor: 1, energy: 2, tires: 3, brakes: 4, suspension: 5, armor: 6, weapon: 7, extra: 8 };
  // once per bike, on top of the slots: violet aura, a great dial round the bike, at 20 the prismatic trail
  function all(o, lv, t, sp) {
    var G = o.G, hw = G.hw, r = G.r, i, j, s, x = g, cy = 0.42, R1 = hw + r + 0.32; var tq = floor(t * 12), tw = tq / 12, z, e; // flat violet veils behind, sand of light streaming off them
    for (i = 0; i < 12; i++) { z = (tw * (0.5 + 0.4 * hash(i, 2)) + hash(i, 7)) % 1; e = 0.75 - z * (1.5 + sp * 0.8); j = 0.05 + hash(i, 9) * 1.0 + 0.05 * sin(tw * 3 + i); s = (0.05 + 0.13 * hash(i, 4)) * (0.5 + sp); x.globalAlpha = 0.38 * sin(z * PI); Pg([e - s, j - 0.02, e, j + 0.012, e + s * 0.4, j, e, j - 0.008], ['#8a5cd8', '#ffe2a0', '#c8a0f0', '#e8a850'][i & 3]); } x.globalAlpha = 1;
    if (lv >= 17 && bit('bk_ring')) { x.save(); x.translate(0, cy); x.globalAlpha = 0.85; put('bk_ring', 0, 0, -floor(t * 6) / 6 * 0.25, R1 / 1.27); for (i = 0; i < 4; i++) { j = i * PI / 2 - tw * 0.25; x.save(); x.translate(cos(j) * (R1 + 0.09), sin(j) * (R1 + 0.09)); x.scale(1, -1); x.drawImage(glyph(i * 3, '#ffe6a0'), -0.11, -0.11, 0.22, 0.22); x.restore(); } x.restore(); x.globalAlpha = 1; }
    else if (lv >= 17) { x.save(); x.translate(0, cy); x.globalAlpha = 0.38; Ri(0, 0, R1, 0.012, '#d8c4ff'); Ri(0, 0, R1 - 0.07, 0.006, WGO); x.rotate(-t * 0.25); for (i = 0; i < 12; i++) { j = i * TAU / 12; x.save(); x.rotate(j); Bf(R1 - 0.07, -0.01, i % 3 ? 0.05 : 0.09, i % 3 ? 0.014 : 0.026, WGO); if (i % 3 === 0) { x.translate(R1 + 0.09, 0); x.rotate(-j + t * 0.25); x.scale(1, -1); x.globalAlpha = 0.8; x.drawImage(glyph(i, '#ffe6a0'), -0.11, -0.11, 0.22, 0.22); x.globalAlpha = 0.38; } x.restore(); } x.restore(); }
    if (lv >= 20) { var L = 0.5 + 2.1 * sp, x0 = -hw - 0.1, y0 = r + 0.12, w = 0.052, C = ['#d8503c', '#f0a040', '#f8e08a', '#78c888', '#4ab8d0', '#8a5cd8'], f, yy, up, dn; for (i = 0; i < 6; i++) { up = []; dn = []; var le = L * (0.78 + 0.35 * hash(i, tq >> 1)); for (j = 0; j <= 7; j++) { f = j / 7; yy = y0 + (2.5 - i) * w * (1 + f * 0.7) + sin(tw * 7 - f * 5) * 0.07 * f; e = w * 0.56 * (j ? 1 - f * f * 0.85 : 0.6) * (0.8 + 0.4 * hash(i * 9 + j, tq >> 1)); up.push(x0 - le * f, yy + e); dn.unshift(x0 - le * f, yy - e); } x.globalAlpha = 0.8; Pg(up.concat(dn), C[i]); x.globalAlpha = 0.55; j = 2 + (tq + i) % 3; Pg([up[j * 2], up[j * 2 + 1], up[j * 2 + 4], up[j * 2 + 5], up[j * 2 + 2], up[j * 2 + 3] - w * 0.4], '#fff2d0'); }
      for (i = 0; i < 9; i++) { z = (tw * 0.8 + i / 9) % 1; s = 0.034 * (1 - z * 0.6); e = x0 - z * L * 1.05; j = y0 + (hash(i, 3) - 0.5) * 0.55; x.globalAlpha = 1 - z; Pg([e - s, j, e, j + s * 1.6, e + s, j, e, j - s * 1.6], i & 1 ? '#fff4d8' : '#ffd27a'); } }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }

  function release() { freeScene(); freeArt(); freeDeco(); var k; for (k in hspr) free(hspr[k].cv); hspr = {}; for (k in bits) free(bits[k].cv); bits = {}; bitN = 0; }
  RB.renderW4 = { theme: theme, backdrop: backdrop, pictures: pictures, bikePictures: bikePictures, ground: ground, deco: deco, objects: objects, geo: geo, wheelbase: WB, footprint: FOOT, part: part, eterno: eterno, free: release, KINDS: { deco: Object.keys(DEC), part: Object.keys(PART) } };
})();
