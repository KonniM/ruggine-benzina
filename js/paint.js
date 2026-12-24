/* paint.js — RB.paint: the one brush of the game. Everything that is drawn can go through here so that it looks
   like one hand: brushed tone planes, hard key light, coloured shadows, rim light, drawn (12 per second) effects;
   and the baked pictures (art-src/bake.js → img/, js/art-index.js): art, preload, drawArt, release.
   Rules: loads without a DOM, never throws, nothing here simulates. Heavy painting belongs into baked pictures or cached
   sprites (stamp / sprite); smoke, dust, spark, burst, strokes, edge and grade are cheap enough for each frame.
   Paths: a function (c) { c.moveTo… }, an array of points [[x, y], …] (see blob for round ones), a Path2D or an svg path string.
   Coordinates: always those of the ctx you hand in; metres with y up work too. (lx, ly) points TO the light. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max,
    floor = Math.floor, ceil = Math.ceil, sqrt = Math.sqrt, round = Math.round, atan2 = Math.atan2, hyp = function (a, b) { return sqrt(a * a + b * b); };

  // ================================================================ small helpers
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function ss(a, b, v) { v = clamp((v - a) / (b - a || 1e-9), 0, 1); return v * v * (3 - 2 * v); }
  function rng(s) { s = (floor(num(s, 1) * 7919) ^ 0x5bd1e995) >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(n) { n = sin(n * 127.1 + 311.7) * 43758.5453; return n - floor(n); }
  function quiet(fn, d) { return function () { try { return fn.apply(null, arguments); } catch (e) { if (RB.paint) RB.paint.lastError = e; return d; } }; }
  function mk(w, h) {
    try {
      if (typeof document === 'undefined' || !document.createElement) return null;
      var c = document.createElement('canvas'); c.width = max(1, ceil(w)); c.height = max(1, ceil(h)); return c;
    } catch (e) { return null; }
  }
  function cx(c, read) { try { return c && c.getContext ? c.getContext('2d', read ? { willReadFrequently: true } : undefined) : null; } catch (e) { return null; } }
  function pixels(c, w, h) { try { var d = c.getImageData(0, 0, w, h); return d && d.data && d.data.length === w * h * 4 ? d : null; } catch (e) { return null; } }
  function blank(c, w, h) { try { var d = c && c.createImageData ? c.createImageData(w, h) : null; return d && d.data && d.data.length === w * h * 4 ? d : null; } catch (e) { return null; } }

  // value noise on a 256 table
  var NT = new Float32Array(256), NP = new Uint8Array(512);
  (function () { var r = rng(77), i, j, t, p = []; for (i = 0; i < 256; i++) { NT[i] = r(); p[i] = i; } for (i = 255; i > 0; i--) { j = floor(r() * (i + 1)); t = p[i]; p[i] = p[j]; p[j] = t; } for (i = 0; i < 512; i++) NP[i] = p[i & 255]; })();
  function vn(x, y) {
    var xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi, a, b; xi &= 255; yi &= 255;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    a = NP[xi] + yi; b = NP[(xi + 1) & 255] + yi;
    var a0 = NT[NP[a & 511]], a1 = NT[NP[(a + 1) & 511]], b0 = NT[NP[b & 511]], b1 = NT[NP[(b + 1) & 511]];
    a0 += (b0 - a0) * fx; a1 += (b1 - a1) * fx; return a0 + (a1 - a0) * fy;
  }

  // ================================================================ colour (OKLab, so shadows stay clean)
  function rgb(c) {
    if (c && c.length === 3 && typeof c !== 'string') return c;
    var m, n; c = String(c || '#808080');
    if (c.charAt(0) === '#') { c = c.slice(1); if (c.length < 6) c = c.charAt(0) + c.charAt(0) + c.charAt(1) + c.charAt(1) + c.charAt(2) + c.charAt(2); n = parseInt(c.slice(0, 6), 16); if (n !== n) n = 0x808080; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    m = c.match(/-?[\d.]+/g); return m && m.length >= 3 ? [+m[0], +m[1], +m[2]] : [128, 128, 128];
  }
  function hex(a) { return '#' + ((1 << 24) | (clamp(round(a[0]), 0, 255) << 16) | (clamp(round(a[1]), 0, 255) << 8) | clamp(round(a[2]), 0, 255)).toString(16).slice(1); }
  function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function gam(v) { v = clamp(v, 0, 1); return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); }
  function toLab(c) {
    c = rgb(c); var r = lin(c[0]), g = lin(c[1]), b = lin(c[2]),
      l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function fromLab(o) {
    var l = o[0] + 0.3963377774 * o[1] + 0.2158037573 * o[2], m = o[0] - 0.1055613458 * o[1] - 0.0638541728 * o[2], s = o[0] - 0.0894841775 * o[1] - 1.2914855480 * o[2];
    l = l * l * l; m = m * m * m; s = s * s * s;
    return [gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)];
  }
  var MEMO = {}, MEMN = 0;
  function memo(k, fn) { var v = MEMO[k]; if (v === undefined) { if (++MEMN > 4000) { MEMO = {}; MEMN = 0; } v = MEMO[k] = fn(); } return v; }
  function mix(a, b, u) { return memo('m' + a + b + u, function () { var p = toLab(a), q = toLab(b); return hex(fromLab([lerp(p[0], q[0], u), lerp(p[1], q[1], u), lerp(p[2], q[2], u)])); }); }
  /* tone('#c98b45', -0.5)  darker: t -1..0, lighter: 0..1. warmCool: 1 = warm light, cool shadow (default), -1 = cool light, warm shadow. */
  function tone(c, t, wc) {
    t = clamp(num(t, 0), -1, 1); wc = clamp(num(wc, 1), -1, 1);
    return memo('t' + c + t + '|' + wc, function () {
      var o = toLab(c), k = abs(t), warm = o[2] > 0.02, L, tint, q;
      if (t < 0) { L = o[0] * (1 - 0.74 * k); tint = wc >= 0 ? (warm ? [0.026, -0.012] : [-0.030, -0.034]) : [0.044, 0.026]; q = 0.62 * k * abs(wc); }
      else { L = o[0] + (0.97 - o[0]) * 0.86 * k; tint = wc >= 0 ? [0.022, 0.088] : [-0.030, -0.036]; q = 0.58 * k * abs(wc); }
      return hex(fromLab([L, lerp(o[1] * (t < 0 ? 1 - 0.18 * k : 1), tint[0], q), lerp(o[2] * (t < 0 ? 1 - 0.18 * k : 1), tint[1], q)]));
    });
  }
  function rgba(c, a) { c = rgb(c); return 'rgba(' + round(c[0]) + ',' + round(c[1]) + ',' + round(c[2]) + ',' + a + ')'; }
  // turn the hue a little (small colour changes inside one tone)
  function turn(c, da, dl) { var o = toLab(c), s = sin(da), k = cos(da); return hex(fromLab([o[0] + (dl || 0), o[1] * k - o[2] * s, o[1] * s + o[2] * k])); }

  /* One colour script for all groups: sky = top → horizon, ground = lit → shadow, haze, ink (foreground), key light, accent */
  var PAL = {
    1: { sky: ['#6e8f8a', '#b9ae83', '#e8bd6c', '#f7d98a'], ground: ['#e3a85a', '#b56a35', '#6b3324'], haze: '#eac384', ink: '#2a1716', key: '#ffe2a0', accent: '#38d6c4' },
    2: { sky: ['#14201d', '#27352a', '#4a4a2c', '#7c6a35'], ground: ['#8b6a3e', '#54432f', '#26282a'], haze: '#5b5c3c', ink: '#0f1413', key: '#ffc777', accent: '#8dff5a' },
    3: { sky: ['#274b63', '#5b8794', '#a9b9a6', '#f0d9a2'], ground: ['#d8c39a', '#8f8070', '#3e4a59'], haze: '#c8cdb8', ink: '#17222e', key: '#fff0c4', accent: '#8fd8ff' },
    4: { sky: ['#3b2f45', '#7d4c4c', '#cf7f45', '#f6c66a'], ground: ['#d19450', '#8a4c36', '#40232e'], haze: '#d99a62', ink: '#20131d', key: '#ffd98c', accent: '#b98cff' },
    '1565': { sky: ['#54333a', '#a2493a', '#e07c3e', '#f9c46a'], ground: ['#d9a05b', '#94502f', '#451f22'], haze: '#dd8c56', ink: '#231014', key: '#ffd28a', accent: '#ff3b2f' },
    '3000': { sky: ['#10253a', '#23475a', '#6a6d78', '#e5a06c'], ground: ['#9d8a78', '#4f5a66', '#1c2836'], haze: '#5e7480', ink: '#0b1420', key: '#ffd0a0', accent: '#ff4fd0', accent2: '#3fe6ff' },
    clock: { sky: ['#2b2038', '#573a52', '#a86a49', '#eec163'], ground: ['#c69650', '#7a4a3f', '#33203a'], haze: '#a9785a', ink: '#170f1e', key: '#ffdd8a', accent: '#a47bff', accent2: '#ffc94a' },
    aaron: { sky: ['#22302b', '#4a4f33', '#8d7b3a', '#d9c052'], ground: ['#a8894a', '#5e4b35', '#282628'], haze: '#8f8547', ink: '#121512', key: '#fff08a', accent: '#d8ff2e', accent2: '#ff3320' },
    francesco: { sky: ['#5a4a3a', '#9a7c55', '#d9b67c', '#f3e0b0'], ground: ['#e0c28c', '#a37a4e', '#4e2f28'], haze: '#dcc192', ink: '#2a1a16', key: '#fff0c8', accent: '#d4232a' },
    cafe: { sky: ['#24161a', '#4d2a22', '#8f4d28', '#e09a45'], ground: ['#b87840', '#6d3e29', '#2c191c'], haze: '#a3602f', ink: '#160c10', key: '#ffc070', accent: '#ff9a3c' },
    library: { sky: ['#2f2a2c', '#6a5236', '#b98d48', '#f2d27e'], ground: ['#d3a45a', '#85582f', '#38252a'], haze: '#c39d5c', ink: '#1a1214', key: '#ffe6a6', accent: '#ffce58' },
    night: { sky: ['#0c1c26', '#16323d', '#2f4a4e', '#7a5a44'], ground: ['#6d5a4c', '#3a3f45', '#14222c'], haze: '#35505a', ink: '#070f16', key: '#a9d6dc', accent: '#ff7a3a' }
  };
  function pal(w) { return PAL[w] || PAL[1]; }

  // ================================================================ paths
  function Rec() { this.s = []; this.p = null; this.m = [1, 0, 0, 1, 0, 0]; this.k = []; }          // flattens a path function into polylines
  Rec.prototype = {
    pt: function (x, y) { var m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; },
    moveTo: function (x, y) { this.p = [this.pt(x, y)]; this.s.push(this.p); this.l = [x, y]; this.o = [x, y]; },
    lineTo: function (x, y) { if (!this.p) return this.moveTo(x, y); this.p.push(this.pt(x, y)); this.l = [x, y]; },
    quadraticCurveTo: function (a, b, x, y) { if (!this.p) this.moveTo(a, b); var l = this.l, i, u, v; for (i = 1; i <= 8; i++) { u = i / 8; v = 1 - u; this.p.push(this.pt(v * v * l[0] + 2 * u * v * a + u * u * x, v * v * l[1] + 2 * u * v * b + u * u * y)); } this.l = [x, y]; },
    bezierCurveTo: function (a, b, c, d, x, y) { if (!this.p) this.moveTo(a, b); var l = this.l, i, u, v; for (i = 1; i <= 12; i++) { u = i / 12; v = 1 - u; this.p.push(this.pt(v * v * v * l[0] + 3 * v * v * u * a + 3 * v * u * u * c + u * u * u * x, v * v * v * l[1] + 3 * v * v * u * b + 3 * v * u * u * d + u * u * u * y)); } this.l = [x, y]; },
    ellipse: function (x, y, rx, ry, ro, a0, a1, cc) {
      var d = a1 - a0, i, n, a, X, Y, c = cos(ro || 0), s = sin(ro || 0); if (cc) { if (d > 0) d = d % TAU - TAU; if (d < -TAU) d = -TAU; } else { if (d < 0) d = d % TAU + TAU; if (d > TAU) d = TAU; }
      n = max(4, ceil(abs(d) / 0.26)); for (i = 0; i <= n; i++) { a = a0 + d * i / n; X = cos(a) * rx; Y = sin(a) * ry; this.lineTo(x + X * c - Y * s, y + X * s + Y * c); }
    },
    arc: function (x, y, r, a0, a1, cc) { this.ellipse(x, y, r, r, 0, a0, a1, cc); },
    arcTo: function (a, b, c, d) { this.lineTo(a, b); this.lineTo(c, d); },
    rect: function (x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); },
    roundRect: function (x, y, w, h) { this.rect(x, y, w, h); },
    closePath: function () { if (this.p && this.p.length > 1) { this.p.push(this.p[0].slice()); this.p.closed = true; this.l = this.o; this.p = null; } },
    beginPath: function () { this.s = []; this.p = null; }, save: function () { this.k.push(this.m.slice()); }, restore: function () { if (this.k.length) this.m = this.k.pop(); },
    transform: function (a, b, c, d, e, f) { var m = this.m; this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; },
    translate: function (x, y) { this.transform(1, 0, 0, 1, x, y); }, scale: function (x, y) { this.transform(x, 0, 0, y, 0, 0); }, rotate: function (a) { this.transform(cos(a), sin(a), -sin(a), cos(a), 0, 0); }
  };
  function px(p) { return p.x === undefined ? p[0] : p.x; }
  function py(p) { return p.y === undefined ? p[1] : p.y; }
  function isP2(p) { return typeof Path2D !== 'undefined' && p instanceof Path2D; }
  function norm(p) { if (typeof p === 'string') { try { return new Path2D(p); } catch (e) { return null; } } return p; }
  function trace(c, p) {                                    // puts a path on the context; true when it is a Path2D (use c.fill(p))
    if (isP2(p)) return true;
    c.beginPath();
    if (typeof p === 'function') { p(c); return false; }
    if (p && p.length) { c.moveTo(px(p[0]), py(p[0])); for (var i = 1; i < p.length; i++) c.lineTo(px(p[i]), py(p[i])); c.closePath(); }
    return false;
  }
  function fillP(c, p) { if (trace(c, p)) c.fill(p); else c.fill(); }
  function clipP(c, p) { if (trace(c, p)) c.clip(p); else c.clip(); }
  function flat(p) { if (isP2(p) || !p) return null; var r = new Rec(); trace(r, p); return r.s; }
  function scaleOf(c) { try { var m = c.getTransform(); if (m && isFinite(m.a)) return { k: sqrt(abs(m.a * m.d - m.b * m.c)) || 1, m: m }; } catch (e) {} return { k: 1, m: null }; }
  function boxOf(c, p, o) {
    var b, s, i, j, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    if (o && (b = o.box) && b.length === 4) return b;
    s = flat(p);
    if (s) { for (i = 0; i < s.length; i++) for (j = 0; j < s[i].length; j++) { b = s[i][j]; if (b[0] < x0) x0 = b[0]; if (b[0] > x1) x1 = b[0]; if (b[1] < y0) y0 = b[1]; if (b[1] > y1) y1 = b[1]; } return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null; }
    // a Path2D has no box: draw it small and look (twice, the second time closer)
    var N = 96, cv = mk(N, N), q = cx(cv, true), m = scaleOf(c).m, W = (c.canvas && c.canvas.width) || 1000, H = (c.canvas && c.canvas.height) || 1000, r, d, t, x, y;
    if (!q || !m) return null;
    t = m.a * m.d - m.b * m.c || 1; r = [1e9, 1e9, -1e9, -1e9];
    [[0, 0], [W, 0], [0, H], [W, H]].forEach(function (v) { var X = v[0] - m.e, Y = v[1] - m.f, a = (m.d * X - m.c * Y) / t, e = (m.a * Y - m.b * X) / t; r = [min(r[0], a), min(r[1], e), max(r[2], a), max(r[3], e)]; });
    for (t = 0; t < 2; t++) {
      var w = r[2] - r[0], h = r[3] - r[1]; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, N, N); q.setTransform(N / w, 0, 0, N / h, -r[0] * N / w, -r[1] * N / h); q.fill(p); d = pixels(q, N, N); if (!d) return null;
      x0 = y0 = 1e9; x1 = y1 = -1; for (y = 0; y < N; y++) for (x = 0; x < N; x++) if (d.data[(y * N + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return null;
      r = [r[0] + (x0 - 0.5) * w / N, r[1] + (y0 - 0.5) * h / N, r[0] + (x1 + 1.5) * w / N, r[1] + (y1 + 1.5) * h / N];
    }
    return [r[0], r[1], r[2] - r[0], r[3] - r[1]];
  }
  /* blob(points, round 0..1) → a path function with soft corners; a point [x, y, 0] keeps its corner sharp. open = no closing line */
  function blob(pts, r, open) {
    r = clamp(num(r, 1), 0, 1); pts = pts || [];
    return function (c) {
      var n = pts.length, i, a, b, d, k, e, f; if (n < 2) return;
      for (i = 0; i < n; i++) {
        b = pts[i]; a = pts[(i + n - 1) % n]; d = pts[(i + 1) % n];
        if (open && (i === 0 || i === n - 1)) { if (i) c.lineTo(px(b), py(b)); else c.moveTo(px(b), py(b)); continue; }
        k = (b.length > 2 ? num(b[2], 1) : 1) * r * 0.5; e = [lerp(px(b), px(a), k), lerp(py(b), py(a), k)]; f = [lerp(px(b), px(d), k), lerp(py(b), py(d), k)];
        if (i === 0) c.moveTo(e[0], e[1]); else c.lineTo(e[0], e[1]);
        if (k > 0) c.quadraticCurveTo(px(b), py(b), f[0], f[1]);
      }
      if (!open) c.closePath();
    };
  }

  // ================================================================ the brushes: eight strokes, painted once, tinted when needed
  var BW = 256, BH = 48, BN = 8, ATLAS = null, TINT = {}, TINTL = [], USE = {}, USEN = 0, ONE = null;
  function atlas() {
    if (ATLAS !== null) return ATLAS;
    var cv = mk(BW, BH * BN), c = cx(cv, true), d, r, x, y, u, v, a, e, e0, e1, dry, b, hw, i; ATLAS = false;
    d = blank(c, BW, BH * BN); if (!d) return false;
    for (r = 0; r < BN; r++) {
      dry = [0.10, 0.22, 0.45, 0.65, 0.12, 0.30, 0.55, 0.05][r];        // rows 0-3 flat brush (wet → dry), 4-6 pointed, 7 round dab
      for (y = 0; y < BH; y++) for (x = 0; x < BW; x++) {
        u = x / (BW - 1); v = (y + 0.5) / BH * 2 - 1; i = ((r * BH + y) * BW + x) * 4;
        b = vn(y * 0.55 + r * 31, u * 3.2 + r * 7) * 0.65 + vn(y * 1.35 + r * 17, u * 7 + 3) * 0.35;                  // bristles run along u
        if (r === 7) { hw = sqrt(max(0, 1 - Math.pow(abs(u * 2 - 1), 2.6))) * 0.86; }
        else if (r >= 4) hw = 0.9 * Math.pow(sin(PI * Math.pow(u, r === 5 ? 0.55 : 0.75)), 0.9);
        else hw = 0.84 + 0.1 * vn(u * 5 + r * 9, r);
        v += (vn(u * 2.2 + r * 3, 40 + r) - 0.5) * 0.22;                                                             // the hand is never straight
        e = ss(hw + 0.05, hw - 0.10, abs(v) + (vn(u * 22, y * 0.2 + r * 5) - 0.5) * 0.16);
        e0 = r >= 4 ? 1 : ss(0, 0.055, u - 0.03 - 0.07 * vn(y * 0.42 + r * 13, 2)); e1 = r >= 4 ? 1 : ss(0, 0.05, 1 - u - 0.02 - (0.10 + 0.30 * dry) * vn(y * 0.5 + r * 23, 9));
        a = 1 - ss(0.62, 0.42, b + (1 - dry) * 0.42 - u * dry * 0.42);                                              // the paint runs out to the end
        a = e * e0 * e1 * lerp(1, a, 0.9);
        d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = round(255 * clamp(a, 0, 1) * (0.86 + 0.14 * b));
      }
    }
    c.putImageData(d, 0, 0); return (ATLAS = cv);
  }
  function tinted(col, kind) {                              // → [canvas, y of the row]; a colour gets its own atlas when it comes back often
    var a = atlas(), q, k, cv, c; if (!a) return null;
    q = rgb(col); q = [round(q[0] / 6) * 6, round(q[1] / 6) * 6, round(q[2] / 6) * 6]; k = hex(q);
    if (TINT[k]) return [TINT[k], kind * BH];
    if (++USEN > 5000) { USE = {}; USEN = 0; }
    if ((USE[k] = (USE[k] || 0) + 1) < 5) {
      if (!ONE) { ONE = mk(BW, BH); ONE.c = cx(ONE, true); } c = ONE.c; if (!c) return null; c.globalCompositeOperation = 'copy'; c.drawImage(a, 0, kind * BH, BW, BH, 0, 0, BW, BH); c.globalCompositeOperation = 'source-in'; c.fillStyle = k; c.fillRect(0, 0, BW, BH); return [ONE, 0];
    }
    cv = mk(BW, BH * BN); c = cx(cv); if (!c) return null;
    c.drawImage(a, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = k; c.fillRect(0, 0, BW, BH * BN);
    TINTL.push(k); if (TINTL.length > api.tints) delete TINT[TINTL.shift()];
    TINT[k] = cv; return [cv, kind * BH];
  }
  function dab(c, kind, col, x, y, len, wid, ang, a) {      // one stamped stroke, (x, y) = middle
    kind = kind & 7; var t = tinted(col, kind), ga; if (!t) return;
    ga = c.globalAlpha; c.save(); c.globalAlpha = ga * num(a, 1); c.translate(x, y); c.rotate(ang || 0); c.drawImage(t[0], 0, t[1], BW, BH, -len / 2, -wid / 2, len, wid); c.restore();
  }

  // ================================================================ form: brushed tone planes
  function blur(src, w, h, r) {                             // two box passes
    var a = src, b = new Float32Array(w * h), i, x, y, s, n = 2 * r + 1, p;
    for (p = 0; p < 2; p++) {
      for (y = 0; y < h; y++) { s = 0; i = y * w; for (x = -r; x <= r; x++) s += x >= 0 && x < w ? a[i + x] : 0; for (x = 0; x < w; x++) { b[i + x] = s / n; s += (x + r + 1 < w ? a[i + x + r + 1] : 0) - (x - r >= 0 ? a[i + x - r] : 0); } }
      a = new Float32Array(w * h);
      for (x = 0; x < w; x++) { s = 0; for (y = -r; y <= r; y++) s += y >= 0 && y < h ? b[y * w + x] : 0; for (y = 0; y < h; y++) { a[y * w + x] = s / n; s += (y + r + 1 < h ? b[(y + r + 1) * w + x] : 0) - (y - r >= 0 ? b[(y - r) * w + x] : 0); } }
    }
    return a;
  }
  function lightDir(c, o) {                                 // unit vector to the light, in the caller's coordinates
    var x = num(o.lx, NaN), y = num(o.ly, NaN), m, d, l;
    if (x !== x || y !== y) { x = -0.55; y = -0.83; m = scaleOf(c).m; if (m) { d = m.a * m.d - m.b * m.c || 1; l = (m.d * x - m.c * y) / d; y = (m.a * y - m.b * x) / d; x = l; } }
    l = hyp(x, y) || 1; return [x / l, y / l];
  }
  function ramp(o) {
    var base = hex(rgb(o.base || '#b98550')), wc = num(o.warmCool, 1), li = o.light ? hex(rgb(o.light)) : tone(base, 0.36, wc), sh = o.shadow ? hex(rgb(o.shadow)) : tone(base, -0.42, wc);
    return [o.deep ? hex(rgb(o.deep)) : tone(sh, -0.36, wc), sh, base, li, o.hi ? hex(rgb(o.hi)) : tone(li, 0.42, wc)];
  }
  function formImpl(c, path, o) {
    o = o || {}; path = norm(path); if (!c || !path) return false;
    var R = ramp(o), L = lightDir(c, o), b = boxOf(c, path, o), sc = scaleOf(c), ok = false;
    if (b && b[2] > 0 && b[3] > 0 && atlas()) ok = paintForm(c, path, o, R, L, b, sc.k);
    if (!ok) { c.save(); c.fillStyle = R[2]; fillP(c, path); c.restore(); }
    return ok;
  }
  function paintForm(c, path, o, R, L, b, k) {
    var S = max(b[2], b[3]), dev = S * k, FQ = min(num(o.res, api.res), max(24, ceil(dev))), f = FQ / S, pad = 3, w = ceil(b[2] * f) + pad * 2, h = ceil(b[3] * f) + pad * 2;
    var cv = mk(w, h), q = cx(cv, true), d, D, n = w * h, i, x, y, seed = num(o.seed, 1), r = rng(seed + 0.37); if (!q) return false;
    q.setTransform(f, 0, 0, f, pad - b[0] * f, pad - b[1] * f); q.fillStyle = '#fff'; fillP(q, path); d = pixels(q, w, h); if (!d) return false; D = d.data;
    var M = new Float32Array(n), area = 0; for (i = 0; i < n; i++) { M[i] = D[i * 4 + 3] / 255; area += M[i]; } if (area < 2) return false;
    var thick = area / FQ, r1 = max(1, round(min(thick * 0.42, FQ * 0.2))), r2 = max(1, round(r1 * 0.34)), B1 = blur(M, w, h, r1), B2 = r1 > 2 ? blur(M, w, h, r2) : B1;
    var vol = clamp(num(o.vol, 0.72), 0, 1), planes = clamp(round(num(o.planes, 5)), 2, 5), rough = num(o.rough, 1), T, a0, dirA;
    // main direction of the brush: along the form (principal axis) unless given
    if (typeof o.stroke === 'number') dirA = o.stroke; else { var mx = 0, my = 0, xx = 0, yy = 0, xy = 0; a0 = 0; for (y = 0; y < h; y += 2) for (x = 0; x < w; x += 2) { i = M[y * w + x]; a0 += i; mx += i * x; my += i * y; xx += i * x * x; yy += i * y * y; xy += i * x * y; } a0 = a0 || 1; mx /= a0; my /= a0; dirA = 0.5 * atan2(2 * (xy / a0 - mx * my), (xx / a0 - mx * mx) - (yy / a0 - my * my)) + 0.12; }
    var ca = cos(dirA), sa = sin(dirA), g1 = r1 * 1.15, g2 = r2 * 1.1, G = num(o.grit, 1), lenF = 5.5 / FQ, crossF = 34 / FQ, V = new Float32Array(n), N1, N2, nx, ny, li, pr, pmax = 0.5 * (abs(L[0]) * w + abs(L[1]) * h), sx = seed * 13.7 % 97, sy = seed * 7.3 % 89, u, v, wa;
    // where the tones change (value -1 shadow … 1 light); shift > 0 = more light
    T = planes === 5 ? [-0.62, -0.10, 0.36, 0.74] : planes === 4 ? [-9, -0.12, 0.34, 0.76] : planes === 3 ? [-9, -0.06, 0.45, 9] : [-9, 0.02, 9, 9]; var shift = num(o.shift, 0), keep = num(o.soft, 0.5);
    var C = R.map(toLab), bo = o.bounce ? toLab(o.bounce) : [lerp(C[1][0], C[2][0], 0.35), lerp(C[1][1], C[2][1], 0.5), lerp(C[1][2], C[2][2], 0.5)], bk = o.bounce === false ? 0 : (o.bounce ? 0.75 : 0.5), lut = tables(C), val, so, t, j, br, z, dl, dh;
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x; if (M[i] === 0 && M[i - 1] === 0 && M[i + 1] === 0 && M[i - w] === 0 && M[i + w] === 0) continue;
      nx = (B1[i - 1] - B1[i + 1]) * g1 * 0.9 + (B2[i - 1] - B2[i + 1]) * g2 * 0.55; ny = (B1[i - w] - B1[i + w]) * g1 * 0.9 + (B2[i - w] - B2[i + w]) * g2 * 0.55;
      li = nx * L[0] + ny * L[1]; li = li / (0.42 + 0.6 * abs(li)); pr = ((x - w / 2) * L[0] + (y - h / 2) * L[1]) / (pmax || 1);
      wa = (vn(x * 7 / FQ + sx, y * 7 / FQ + sy) - 0.5) * 3.6; u = (x * ca + y * sa) * lenF + sx; v = (-x * sa + y * ca) * crossF + wa + sy;
      N1 = vn(u, v) - 0.5; N2 = vn(u * 2.1 + 9, v * 2.7 + 5) - 0.5;                                                  // long strokes and bristles
      val = V[i] = vol * li * 1.25 + (1 - vol * 0.55) * pr * 0.85 + shift + 0.10 + rough * (N1 * 0.40 + N2 * 0.15);
      so = 0.018 + keep * 0.34 * ss(0.38, 0.78, vn(x * 5 / FQ + sy + 40, y * 5 / FQ + sx)); t = 0;                    // lost and found edges
      for (j = 0; j < 4; j++) t += ss(T[j] - so, T[j] + so, val);
      br = bk * ss(-0.18, -0.75, li) * ss(0.05, 0.6, 1 - B2[i]) * ss(1.4, 0.4, t); dl = G * (N1 * 0.030 + N2 * 0.030 + (vn(x * 11 / FQ + 60, y * 11 / FQ + sx) - 0.5) * 0.034); dh = G * (vn(x * 4 / FQ + 90 + sx, y * 4 / FQ + sy) - 0.5) * 0.030;
      z = (min(254, t * 63.5) | 0) * 3; put(D, i * 4, lut[z] + (bo[0] - lut[z]) * br + dl, lut[z + 1] + (bo[1] - lut[z + 1]) * br + dh, lut[z + 2] + (bo[2] - lut[z + 2]) * br - dh * 0.7);
    }
    q.setTransform(1, 0, 0, 1, 0, 0); q.putImageData(d, 0, 0);
    var X0 = b[0] - pad / f, Y0 = b[1] - pad / f, W = w / f, H = h / f, cnt = round(clamp(dev / 9, 5, 34) * num(o.detail, 1)), ii, tx, ty, tv, an, col, le, th = thick / f;
    c.save(); clipP(c, path); c.fillStyle = R[2]; c.fillRect(X0, Y0, W, H); c.imageSmoothingEnabled = true; c.drawImage(cv, X0, Y0, W, H);
    function at(ax, ay) { return clamp(round((ay - Y0) * f), 0, h - 1) * w + clamp(round((ax - X0) * f), 0, w - 1); }
    function toneAt(z2) { var tt = 0, jj; for (jj = 0; jj < 4; jj++) if (V[z2] > T[jj]) tt++; return tt; }
    for (ii = 0; ii < cnt; ii++) {                           // single strokes on top: a neighbour tone, or the same one turned a little
      tx = b[0] + r() * b[2]; ty = b[1] + r() * b[3]; i = at(tx, ty); if (M[i] < 0.5) continue;
      tv = toneAt(i); an = dirA + (r() - 0.5) * 0.7; nx = B1[max(0, i - 1)] - B1[min(n - 1, i + 1)]; ny = B1[max(0, i - w)] - B1[min(n - 1, i + w)];
      if (hyp(nx, ny) * r1 > 0.25) an = atan2(nx, -ny);                                                              // near the edge the brush follows the contour
      col = R[clamp(tv + (r() < 0.24 ? (r() < 0.5 ? -1 : 1) : 0), planes < 5 ? 1 : 0, 4)]; col = turn(col, (r() - 0.5) * 0.35, (r() - 0.5) * 0.045);
      le = lerp(0.35, 1.0, r()) * min(S * 0.42, th * 1.1); dab(c, floor(r() * 7), col, tx, ty, le, le * lerp(0.10, 0.26, r()), an, lerp(0.22, 0.6, r()));
    }
    c.restore();
    if (o.rim) rimImpl(c, path, { color: o.rim === true ? tone(R[4], 0.3) : o.rim, lx: num(o.rx, L[0]), ly: num(o.ry, L[1]), w: num(o.rimW, max(S * 0.014, 1.3 / k)), box: b, seed: seed });
    if (typeof o.stroke === 'string' || o.edge) edgeImpl(c, path, { color: typeof o.stroke === 'string' ? o.stroke : (o.edge === true ? R[0] : o.edge), w: num(o.edgeW, max(S * 0.012, 1 / k)), lx: L[0], ly: L[1], seed: seed });
    // a few loose strokes over the border, on the shadow side
    var loose = o.loose === true ? 3 : round(num(o.loose, 0)), pls = loose ? flat(path) : null, p, e, tries = 0;
    if (pls && pls.length) while (loose > 0 && tries++ < 40) {
      p = pls[floor(r() * pls.length)]; if (!p || p.length < 3) continue; e = floor(r() * (p.length - 1)); tx = lerp(p[e][0], p[e + 1][0], r()); ty = lerp(p[e][1], p[e + 1][1], r()); i = at(tx, ty);
      if (V[i] > 0.1 && r() < 0.8) continue; an = atan2(p[e + 1][1] - p[e][1], p[e + 1][0] - p[e][0]); le = min(S * 0.24, th * 0.6) * lerp(0.6, 1.1, r());
      dab(c, 5 + floor(r() * 2), R[clamp(toneAt(i), 1, 3)], tx, ty, le, le * 0.13, an + (r() - 0.5) * 0.25, 0.85); loose--;
    }
    return true;
  }
  function tables(C) { var o = new Float32Array(255 * 3), i, t, a, f, j; for (i = 0; i < 255; i++) { t = min(3.9999, i / 63.5); a = floor(t); f = t - a; for (j = 0; j < 3; j++) o[i * 3 + j] = lerp(C[a][j], C[a + 1][j], f); } return o; }
  var GAM = null;
  function put(D, i, L, A, B) {                             // OKLab → bytes, with a gamma table
    if (!GAM) { GAM = new Uint8ClampedArray(4097); for (var g = 0; g <= 4096; g++) GAM[g] = gam(g / 4096); }
    var l = L + 0.3963377774 * A + 0.2158037573 * B, m = L - 0.1055613458 * A - 0.0638541728 * B, s = L - 0.0894841775 * A - 1.2914855480 * B, r, gg, b; l = l * l * l; m = m * m * m; s = s * s * s;
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s; gg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s; b = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
    D[i] = GAM[r <= 0 ? 0 : r >= 1 ? 4096 : (r * 4096) | 0]; D[i + 1] = GAM[gg <= 0 ? 0 : gg >= 1 ? 4096 : (gg * 4096) | 0]; D[i + 2] = GAM[b <= 0 ? 0 : b >= 1 ? 4096 : (b * 4096) | 0]; D[i + 3] = 255;
  }

  // ================================================================ rim light and contour
  function outline(p) { var s = flat(p), o = [], i, j, q, r, d, l; if (!s) return null; for (i = 0; i < s.length; i++) { q = s[i]; if (q.length < 2) continue; r = [q[0]]; for (j = 1; j < q.length; j++) { d = q[j]; l = r[r.length - 1]; if (hyp(d[0] - l[0], d[1] - l[1]) > 1e-6) r.push(d); } if (r.length > 1) { r.closed = q.closed; o.push(r); } } return o; }
  function areaOf(q) { var a = 0, i, j; for (i = 0; i < q.length; i++) { j = (i + 1) % q.length; a += q[i][0] * q[j][1] - q[j][0] * q[i][1]; } return a / 2; }
  function resample(q, step) { var o = [], i, d, n, j; for (i = 0; i < q.length - 1; i++) { d = hyp(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]); n = max(1, min(60, round(d / step))); for (j = 0; j < n; j++) o.push([lerp(q[i][0], q[i + 1][0], j / n), lerp(q[i][1], q[i + 1][1], j / n)]); } o.push(q[q.length - 1]); return o; }
  // draws the contour as a line of changing width; wfn(facing -1..1, noise 0..1) → width in units of w (0 = gap); side 1 = inside, 0 = middle
  function contour(c, path, w, seed, L, side, wfn) {
    var os = outline(path), k, q, n, i, a, b, t, s, sg, P, ww, run, len; if (!os) return false;
    c.beginPath();
    for (k = 0; k < os.length; k++) {
      q = os[k]; len = 0; for (i = 1; i < q.length; i++) len += hyp(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); q = resample(q, max(w * 1.3, len / 220)); n = q.length; if (n < 3) continue; sg = areaOf(q) > 0 ? 1 : -1; run = [];
      for (i = 0; i < n; i++) {
        a = q[max(0, i - 1)]; b = q[min(n - 1, i + 1)]; t = hyp(b[0] - a[0], b[1] - a[1]) || 1; P = [(b[1] - a[1]) / t * sg, -(b[0] - a[0]) / t * sg];     // outward normal
        s = vn(i * 0.11 + seed * 5.1 + k * 17, seed) * 0.7 + vn(i * 0.43 + seed, 7 + k) * 0.3; ww = w * wfn(P[0] * L[0] + P[1] * L[1], s, i / n);
        if (ww > w * 0.06) run.push([q[i], P, ww]); if ((ww <= w * 0.06 || i === n - 1) && run.length) { if (run.length > 2) ribbon(c, run, side); run = []; }
      }
    }
    return true;
  }
  function ribbon(c, r, side) { var i, e, t, n = r.length, o = side ? 0.12 : 0.5; for (i = 0; i < n; i++) { e = r[i]; t = min(1, i / 3, (n - 1 - i) / 3) * e[2] * o; if (i) c.lineTo(e[0][0] + e[1][0] * t, e[0][1] + e[1][1] * t); else c.moveTo(e[0][0] + e[1][0] * t, e[0][1] + e[1][1] * t); } for (i = n - 1; i >= 0; i--) { e = r[i]; t = min(1, i / 3, (n - 1 - i) / 3) * e[2] * (1 - o); c.lineTo(e[0][0] - e[1][0] * t, e[0][1] - e[1][1] * t); } c.closePath(); }
  function dashLine(c, path, col, w, seed) { var r = rng(seed), d = [], i; for (i = 0; i < 6; i++) d.push(w * lerp(8, 30, r()), w * lerp(1.5, 6, r())); c.save(); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; if (c.setLineDash) c.setLineDash(d); c.stroke(path); c.restore(); }
  function rimImpl(c, path, o) {
    o = o || {}; path = norm(path); if (!c || !path) return; var L = lightDir(c, o), b = o.box || boxOf(c, path, o), w = num(o.w, b ? max(b[2], b[3]) * 0.016 : 2), seed = num(o.seed, 1), col = o.color || '#ffe2a0';
    c.save(); if (o.alpha !== undefined) c.globalAlpha *= o.alpha;
    if (isP2(path)) { c.clip(path); c.translate(-L[0] * w * 0.5, -L[1] * w * 0.5); dashLine(c, path, col, w, seed); }
    else { c.fillStyle = col; if (contour(c, path, w, seed, L, 1, function (f, s) { return f < 0.12 ? 0 : ss(0.12, 0.65, f) * ss(0.20, 0.42, s) * lerp(0.55, 1.5, s); })) c.fill(); }
    c.restore();
  }
  /* edge: broken painted contour, thick in the shadow, thin or missing in the light. o: {color, w, lx, ly, gap 0..1, seed, alpha} */
  function edgeImpl(c, path, o) {
    o = o || {}; path = norm(path); if (!c || !path) return; var L = lightDir(c, o), b = o.w ? null : boxOf(c, path, o), w = num(o.w, b ? max(b[2], b[3]) * 0.014 : 2), gap = clamp(num(o.gap, 0.4), 0, 1), seed = num(o.seed, 1), col = o.color || '#2a1716';
    c.save(); if (o.alpha !== undefined) c.globalAlpha *= o.alpha;
    if (isP2(path)) dashLine(c, path, col, w, seed);
    else { c.fillStyle = col; if (contour(c, path, w, seed, L, 0, function (f, s) { return lerp(1.5, 0.35, ss(-0.7, 0.7, f)) * ss(gap * 0.55 - 0.02 + 0.12 * f, gap * 0.55 + 0.18 + 0.12 * f, s) * lerp(0.6, 1.4, s); })) c.fill(); }
    c.restore();
  }

  // ================================================================ strokes: one brush stroke along points
  function crv(g, a, b, d, e, t) { return 0.5 * (2 * g(b) + (g(d) - g(a)) * t + (2 * g(a) - 5 * g(b) + 4 * g(d) - g(e)) * t * t + (3 * g(b) - g(a) - 3 * g(d) + g(e)) * t * t * t); }
  function smooth(p, n) { var o = [], i, j, a, b, d, e, m = p.length; if (m < 3) n = min(n, 5); for (i = 0; i < m - 1; i++) { a = p[max(0, i - 1)]; b = p[i]; d = p[i + 1]; e = p[min(m - 1, i + 2)]; for (j = 0; j < n; j++) o.push([crv(px, a, b, d, e, j / n), crv(py, a, b, d, e, j / n)]); } o.push([px(p[m - 1]), py(p[m - 1])]); return o; }
  /* strokes(ctx, points or list of points, {w, color, taper: [in, out], hair: 0..3 bristle lines, hi, lo, alpha, seed}) */
  function strokesImpl(c, pts, o) {
    o = o || {}; if (!c || !pts || !pts.length) return; var f = pts[0], i;
    if (f && f.length && typeof f[0] === 'object') { for (i = 0; i < pts.length; i++) strokesImpl(c, pts[i], Object.assign({}, o, { seed: num(o.seed, 1) + i * 3.1 })); return; }
    if (pts.length < 2) return;
    var q = smooth(pts, 6), n = q.length, w = num(o.w, 6), tp = o.taper || [0.25, 0.6], t0 = num(tp[0], 0.25), t1 = num(tp[1], 0.6), seed = num(o.seed, 1), col = o.color || '#2a1716', A = [], B = [], N = [], u, a, b, l, ww, k, hr = num(o.hair, 1), s, i0, i1;
    for (i = 0; i < n; i++) {
      u = i / (n - 1); a = q[max(0, i - 1)]; b = q[min(n - 1, i + 1)]; l = hyp(b[0] - a[0], b[1] - a[1]) || 1;
      ww = w * 0.5 * (t0 > 0 ? Math.pow(min(1, u / t0), 0.7) : 1) * (t1 > 0 ? Math.pow(min(1, (1 - u) / t1), 0.8) : 1) * (0.86 + 0.28 * vn(u * 7 + seed * 3, seed)); N[i] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, ww];
      A.push([q[i][0] + N[i][0] * ww, q[i][1] + N[i][1] * ww]); s = ww * (0.9 + 0.2 * vn(u * 9, seed + 5)); B.push([q[i][0] - N[i][0] * s, q[i][1] - N[i][1] * s]);
    }
    c.save(); if (o.alpha !== undefined) c.globalAlpha *= o.alpha; c.fillStyle = col; c.beginPath(); c.moveTo(A[0][0], A[0][1]); for (i = 1; i < n; i++) c.lineTo(A[i][0], A[i][1]); for (i = n - 1; i >= 0; i--) c.lineTo(B[i][0], B[i][1]); c.closePath(); c.fill();
    for (k = 0; k < hr * 2; k++) {                           // bristle lines: light on one side, dark on the other
      s = (hash(seed * 3 + k * 7.7) * 0.8 + 0.1) * (k % 2 ? -1 : 1); i0 = floor(n * hash(seed + k) * 0.4); i1 = min(n - 1, floor(n * lerp(0.6, 0.96, hash(seed + k + 40)))); if (i1 - i0 < 2) continue;
      c.fillStyle = k % 2 ? (o.lo || tone(col, -0.22)) : (o.hi || tone(col, 0.2)); c.beginPath();
      for (i = i0; i <= i1; i++) { a = N[i][2] * s; if (i === i0) c.moveTo(q[i][0] + N[i][0] * a, q[i][1] + N[i][1] * a); else c.lineTo(q[i][0] + N[i][0] * a, q[i][1] + N[i][1] * a); }
      for (i = i1; i >= i0; i--) { u = (i - i0) / (i1 - i0); a = N[i][2] * (s + 0.24 * sin(PI * u)); c.lineTo(q[i][0] + N[i][0] * a, q[i][1] + N[i][1] * a); } c.closePath(); c.fill();
    }
    c.restore();
  }

  // ================================================================ brushFill: skies, walls, ground
  /* colours: along the ramp (default top → bottom of the screen). o: {dir: angle of the strokes, scale: size of the strokes (1), seed, ramp: angle of the colour run, rough, soft, detail,
     sun: {x, y, r, color, core}, clip: path} */
  function brushFillImpl(c, x, y, w, h, cols, o) {
    o = o || {}; if (!c || !(w > 0) || !(h > 0)) return false; if (!cols || !cols.length) cols = PAL[1].sky; if (typeof cols === 'string') cols = [tone(cols, 0.12), cols, tone(cols, -0.14)]; if (cols.length === 1) cols = [cols[0], cols[0]];
    var sc = scaleOf(c), up = sc.m && sc.m.d < 0, S = max(w, h), FQ = min(num(o.res, api.res * 1.8), max(24, ceil(S * sc.k))), f = FQ / S, W = max(2, ceil(w * f)), H = max(2, ceil(h * f)), cv = atlas() ? mk(W, H) : null, q = cx(cv, true), d = q ? blank(q, W, H) : null, i, X, Y, n = cols.length, seed = num(o.seed, 1), r = rng(seed + 3), dirA = num(o.dir, 0), scl = max(0.05, num(o.scale, 1)), j, g;
    if (o.clip) { c.save(); clipP(c, norm(o.clip)); }
    if (!d) {
      try { g = up ? c.createLinearGradient(0, y + h, 0, y) : c.createLinearGradient(0, y, 0, y + h); for (i = 0; i < n; i++) g.addColorStop(i / (n - 1), hex(rgb(cols[i]))); c.fillStyle = g; } catch (e2) { c.fillStyle = cols[0]; }
      c.fillRect(x, y, w, h); if (o.clip) c.restore(); return false;
    }
    var ra = num(o.ramp, up ? -PI / 2 : PI / 2), rx = cos(ra), ry = sin(ra), pm = (abs(rx) * W + abs(ry) * H) / 2, ca = cos(dirA), sa = sin(dirA), lab = cols.map(toLab), lenF = 3.2 / (FQ * scl), crF = 26 / (FQ * scl), rough = num(o.rough, 1), soft = num(o.soft, 0.6), sx = seed * 11.3 % 91, sy = seed * 5.9 % 83, sun = o.sun, SL, SC, sr, Sx, Sy, D = d.data, p, wa, u, v, N1, N2, t, a, k, so, l0, l1, l2;
    if (sun) { Sx = (sun.x - x) * f; Sy = (sun.y - y) * f; sr = max(1, num(sun.r, S * 0.25) * f); SL = toLab(sun.color || '#ffd27a'); SC = toLab(sun.core || '#fff3cf'); }
    for (Y = 0; Y < H; Y++) for (X = 0; X < W; X++) {
      p = ((X - W / 2) * rx + (Y - H / 2) * ry) / pm * 0.5 + 0.5; wa = (vn(X * 4 / FQ + sx, Y * 4 / FQ + sy) - 0.5) * 2.6; u = (X * ca + Y * sa) * lenF + sx; v = (-X * sa + Y * ca) * crF + wa + sy; N1 = vn(u, v) - 0.5; N2 = vn(u * 2.3 + 7, v * 2.9 + 3) - 0.5; t = p * (n - 1) + rough * (N1 * 0.95 + N2 * 0.25);
      t = clamp(t, 0, n - 1.0001); a = floor(t); k = t - a; so = clamp(0.05 + 0.45 * soft + 0.3 * (vn(X * 5 / FQ + sy, Y * 5 / FQ + 50) - 0.5), 0.03, 0.5); k = ss(0.5 - so, 0.5 + so, k);
      l0 = lerp(lab[a][0], lab[a + 1][0], k); l1 = lerp(lab[a][1], lab[a + 1][1], k); l2 = lerp(lab[a][2], lab[a + 1][2], k);
      if (sun) { k = hyp(X - Sx, (Y - Sy) * 1.12) / sr + (N1 * 0.34 + N2 * 0.12) * rough; a = k < 1 ? 1 - k : 0; if (a > 0) { a = min(1, a * a * 0.55 + a * 0.45); so = floor(a * 6) / 6; a = lerp(a, so + ss(0.55, 0.95, a * 6 - floor(a * 6)) / 6, 0.6); l0 = lerp(l0, SL[0], a); l1 = lerp(l1, SL[1], a); l2 = lerp(l2, SL[2], a); k = ss(0.55, 0.95, a); l0 = lerp(l0, SC[0], k); l1 = lerp(l1, SC[1], k); l2 = lerp(l2, SC[2], k); } }
      a = (vn(X * 3 / FQ + 90 + sx, Y * 6 / FQ + sy) - 0.5) * 0.026; put(D, (Y * W + X) * 4, l0 + rough * (N1 * 0.022 + N2 * 0.026), l1 + a, l2 - a * 0.8);
    }
    q.putImageData(d, 0, 0); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.imageSmoothingEnabled = true; c.drawImage(cv, x, y, w, h);
    var cnt = round(46 * num(o.detail, 1) * clamp(w * h / (S * S) * 1.6, 0.4, 1.4) / clamp(scl, 0.6, 2)), le, tx, ty, col;
    for (j = 0; j < cnt; j++) {
      tx = r() * w; ty = r() * h; X = min(W - 1, floor(tx * f)); Y = min(H - 1, floor(ty * f)); i = (Y * W + X) * 4; col = hex([D[i], D[i + 1], D[i + 2]]); le = S * scl * lerp(0.08, 0.30, r() * r());
      dab(c, floor(r() * 4), turn(col, (r() - 0.5) * 0.3, (r() - 0.5) * 0.07), x + tx, y + ty, le, le * lerp(0.07, 0.2, r()), dirA + (r() - 0.5) * 0.24, lerp(0.15, 0.42, r()));
    }
    c.restore(); if (o.clip) c.restore(); return true;
  }

  // ================================================================ sprites painted at run time
  var SPR = new Map(), SPB = 0, small = null;
  function phone() { if (small === null) { try { small = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches); } catch (e) { small = false; } } return small; }
  function limit() { return num(api.memory, phone() ? 48 : 110) * 1048576; }
  /* sprite(key, w, h, draw, {scale: pixels per unit, up: y up}) → canvas (or null without a DOM). draw(ctx, w, h) gets units of w × h with (0, 0) top left (up: bottom left). */
  function sprite(key, w, h, draw, o) {
    o = o || {}; var s = num(o.scale, 0) || min(2, num(root.devicePixelRatio, 1) || 1), k, e, cv, c, b;
    if (!(w > 0) || !(h > 0)) return null; s = min(s, 2048 / max(w, h)); k = key + '|' + round(w * 100) + 'x' + round(h * 100) + '@' + round(s * 20) + (o.up ? 'u' : '');
    e = SPR.get(k); if (e) { SPR.delete(k); SPR.set(k, e); return e.cv; }
    cv = mk(w * s, h * s); c = cx(cv); if (!c) return null;
    c.setTransform(s, 0, 0, o.up ? -s : s, 0, o.up ? h * s : 0); try { if (draw) draw(c, w, h); } catch (er) { api.lastError = er; }
    c.setTransform(1, 0, 0, 1, 0, 0); cv.lw = w; cv.lh = h; b = cv.width * cv.height * 4; SPR.set(k, { cv: cv, b: b }); SPB += b;
    if (SPB > limit()) SPR.forEach(function (v, n) { if (SPB > limit() && n !== k) { SPB -= v.b; SPR.delete(n); } });
    return cv;
  }
  /* stamp(ctx, key, x, y, w, h, draw, o): paints the sprite the first time and only copies it afterwards. Picks the resolution from ctx, works with y up, draws directly without a DOM. (x, y) = smallest x and y. */
  function stampImpl(c, key, x, y, w, h, draw, o) {
    if (!c) return false; var s = scaleOf(c), up = !!((o && o.up) || (s.m && s.m.d < 0 && s.m.a > 0)), k = Math.pow(2, ceil(Math.log(max(1e-6, s.k)) / Math.LN2 * 2) / 2), cv = sprite(key, w, h, draw, Object.assign({ scale: k }, o, { up: up }));
    if (!cv) { c.save(); c.translate(x, y); try { draw(c, w, h); } catch (e) { api.lastError = e; } c.restore(); return false; }
    if (up) { c.save(); c.translate(x, y + h); c.scale(1, -1); c.drawImage(cv, 0, 0, w, h); c.restore(); } else c.drawImage(cv, x, y, w, h);
    return true;
  }
  function forget(key) { if (key === undefined) { SPR.clear(); SPB = 0; return; } SPR.forEach(function (v, n) { if (n.indexOf(key + '|') === 0) { SPB -= v.b; SPR.delete(n); } }); }

  // ================================================================ baked pictures (art-src/bake.js → img/<group>/<id>.webp, js/art-index.js)
  // An entry: {id, img, ready, failed, w, h, px, py}: w × h and the pivot in the units of the painter, img has twice as many pixels.
  var ART = new Map(), ARB = 0, NONE = { id: '', img: null, ready: false, failed: true, w: 0, h: 0, px: 0, py: 0 }, TNT = new Map();
  function index() { return RB.artIndex || {}; }
  function artLimit() { var m = num(api.artMemory, phone() ? 110 : 180) * 1048576, h = 0; if (HELD) { ART.forEach(function (e) { if (HELD[e.id]) h += e.b; }); m = max(m, h + 45 * 1048576); } return m; }      // a ride needs up to 131 MB; a scene on the way gets 45 MB on top
  // Safari unpacks a picture only when it is drawn for the first time, and the page waits for it: so it is drawn once right after it has been loaded
  var tiny = null;
  function unpack(im) { if (!phone() || tiny === false) return; try { if (!tiny) tiny = cx(mk(2, 2)) || false; if (tiny) tiny.drawImage(im, 0, 0, 2, 2); } catch (e) { tiny = false; } }
  function load(id) {
    var e = ART.get(id), I, im; if (e) return e; I = index()[id]; if (!I) return NONE; if (HELD && FILM.test(id) && api.riding && api.riding()) return { id: id, img: null, ready: false, failed: false, w: I[1], h: I[2], px: I[3], py: I[4], used: 0, b: 0, wait: [] };
    e = { id: id, img: null, ready: false, failed: false, w: I[1], h: I[2], px: I[3], py: I[4], used: now(), b: 0, wait: [] }; ART.set(id, e);
    function done(ok) { if (e.ready || e.failed) return; if (ART.get(id) !== e) ok = false; e.failed = !ok; if (ok) { e.b = (im.naturalWidth || im.width || 0) * (im.naturalHeight || im.height || 0) * 4; ARB += e.b; e.img = im; e.ready = true; unpack(im); trim(id); } var q = e.wait; e.wait = []; q.forEach(function (f) { f(ok); }); }
    e.stop = function () { try { im.onload = im.onerror = null; im.src = ''; } catch (x) { /* it comes in for nothing */ } done(false); };
    try {
      if (typeof Image === 'undefined') { e.failed = true; return e; }
      im = new Image(); im.decoding = 'async'; im.onload = function () { try { if (im.decode) im.decode().then(function () { done(true); }, function () { done(true); }); else done(true); } catch (x) { done(true); } }; im.onerror = function () { var n = e.tries = (e.tries || 0) + 1; if (n > 3 || typeof setTimeout === 'undefined' || ART.get(id) !== e) { done(false); if (n > 3 && typeof setTimeout !== 'undefined') setTimeout(function () { if (ART.get(id) === e && e.failed) ART.delete(id); }, 20000); return; } setTimeout(function () { im.src = api.artBase + I[0] + '?v=' + I[5] + '&r=' + n; }, 500 * n * n); };      // a bad connection: three more tries
      im.src = api.artBase + I[0] + '?v=' + I[5];
    } catch (x) { e.failed = true; }
    return e;
  }
  // The pictures of the running ride are held: nothing takes them away, whatever else is loaded meanwhile (a scene on the way, a film that was skipped). Before, a film before the
  // ride or a scene in it pushed enemies and houses out of the memory that were still to come: flat old drawings on the road, everything painted a second time, a stutter.
  // riding(), set by loading.js: true while the wheels turn. The leftovers of a skipped film that still ask for faces and rooms then get a "not yet".
  var HELD = null, FILM = /^(face|body|stage|vista|close|cinema)\//;
  function hold(l) {
    var k = {}, L; HELD = null; if (l === undefined || l === null) { trim(''); return 0; }
    L = ids(l); L.forEach(function (i) { k[i] = 1; }); release(null, k); HELD = k; L.forEach(function (i) { load(i).used = now(); }); return L.length;
  }
  // rideMB: budget of one ride in MB of unpacked pictures (stats().heldBytes: width × height × 4 of the file; the size of the webp says nothing). Painted ground and sprites take up to 265 MB on top.
  function held(id) { return !!(HELD && HELD[id]); }
  function drop(id) { var e = ART.get(id); if (!e) return; if (held(id)) return; ART.delete(id); if (!e.ready && !e.failed && e.stop) e.stop(); ARB -= e.b; e.ready = false; e.img = null; TNT.forEach(function (v, k) { if (k.indexOf(id + '|') === 0) TNT.delete(k); }); }
  function trim(keep) { var lim = artLimit(), l = []; if (ARB <= lim) return; ART.forEach(function (e) { if (e.ready && e.id !== keep && !held(e.id)) l.push(e); }); l.sort(function (a, b) { return a.used - b.used; }); for (var i = 0; i < l.length && ARB > lim; i++) if (now() - l[i].used > 3) drop(l[i].id); }
  /* art(id) → the entry; starts loading when needed. Use it only when .ready, otherwise draw the old version */
  function art(id) { var e = ART.get(id) || load(id); if (e !== NONE) e.used = now(); return e; }
  function ids(l) { var o = [], I = index(), k, i, g; l = l === undefined || l === null ? [] : typeof l === 'string' ? [l] : l; for (i = 0; i < l.length; i++) { g = String(l[i]); if (I[g]) { o.push(g); if (I[g + '_rim']) o.push(g + '_rim'); continue; } g = g.slice(-1) === '*' ? g.slice(0, -1) : g + '/'; for (k in I) if (k.indexOf(g) === 0) o.push(k); } return o; }
  /* preload(['boss/x_head', 'boss/x'], {keep: true: release everything else, max: seconds (1.5), done: fn}) → Promise of {ready, failed, late}; 'boss' = the whole folder, 'boss/x*' = all that begin so */
  function preload(l, o) {
    o = o || {}; var L = ids(l), n = L.length, ok = 0, bad = 0, over = false, t, res, k = {};
    if (o.keep) { L.forEach(function (i) { k[i] = 1; }); release(null, k); }
    function fin() { if (over) return; over = true; if (t) clearTimeout(t); var r = { ready: ok, failed: bad, late: n - ok - bad }; if (typeof o.done === 'function') { try { o.done(r); } catch (e) { api.lastError = e; } } if (res) res(r); }
    var p = typeof Promise !== 'undefined' ? new Promise(function (f) { res = f; }) : null;
    L.forEach(function (id) { var e = load(id); e.used = now(); if (e.ready) ok++; else if (e.failed) bad++; else e.wait.push(function (g) { if (g) ok++; else bad++; if (ok + bad === n) fin(); }); });
    if (ok + bad === n) fin(); else if (typeof setTimeout !== 'undefined') t = setTimeout(fin, num(o.max, 1.5) * 1000);
    return p;
  }
  /* release('boss' | ids): frees pictures; release(): all */
  function release(l, keep) { var L = l === undefined || l === null ? Array.from(ART.keys()) : ids(l); L.forEach(function (i) { if (!keep || !keep[i]) drop(i); }); }
  function tintArt(e, col, a) {                             // a tinted copy of a picture, kept for the scene
    var k = e.id + '|' + col + '|' + round(a * 10), v = TNT.get(k), cv, c; if (v) return v; cv = mk(e.img.naturalWidth || e.img.width, e.img.naturalHeight || e.img.height); c = cx(cv); if (!c) return null;
    c.drawImage(e.img, 0, 0); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = round(a * 10) / 10; c.fillStyle = col; c.fillRect(0, 0, cv.width, cv.height); if (TNT.size > 24) TNT.delete(TNT.keys().next().value); TNT.set(k, cv); return cv;
  }
  /* drawArt(ctx, id, x, y, {scale, w or h: wanted size, rot, flip, alpha, up, tint, tintA (0.35), rim: colour of the light layer id_rim, rimA}) → true when drawn, false = draw your old version.
     (x, y) is the pivot. With y up (metres) the picture stands upright by itself; rot always turns the way ctx.rotate would. */
  function drawArt(c, id, x, y, o) {
    var e = art(id), s, m, up, im, r; if (!c || !e.ready || !e.img) return false; o = o || {}; s = o.h ? o.h / e.h : o.w ? o.w / e.w : num(o.scale, 1); m = scaleOf(c).m; up = o.up === undefined ? !!(m && m.a * m.d - m.b * m.c < 0 && m.d < 0) : o.up;
    im = o.tint && num(o.tintA, 0.35) > 0 ? tintArt(e, o.tint, num(o.tintA, 0.35)) || e.img : e.img;
    c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); c.scale(o.flip ? -s : s, up ? -s : s); if (o.alpha !== undefined) c.globalAlpha *= o.alpha; c.drawImage(im, -e.px, -e.py, e.w, e.h);
    if (o.rim && (r = art(id + '_rim')).ready) { im = tintArt(r, o.rim, 1) || r.img; c.globalAlpha *= num(o.rimA, 1); c.drawImage(im, -r.px, -r.py, r.w, r.h); }
    c.restore(); return true;
  }

  // ================================================================ drawn effects: flat angular shapes, 12 drawings a second. t = seconds since the start
  function twos(t) { return floor(num(t, 0) * 12 + 1e-6) / 12; }
  function lump(c, x, y, r, s, n, sq, wob) { var i, a, q, X, Y; for (i = 0; i < n; i++) { a = i / n * TAU + hash(s) * 6; q = r * (0.80 + 0.34 * hash(s * 3.3 + i * 7.1) + wob * (hash(s + i * 3.7 + wob * 91) - 0.5)); X = x + cos(a) * q; Y = y + sin(a) * q * sq; if (i === 0) c.moveTo(X, Y); else if (i % 3 === 1) c.quadraticCurveTo(x + cos(a - PI / n) * q * 1.22, y + sin(a - PI / n) * q * 1.22 * sq, X, Y); else c.lineTo(X, Y); } c.closePath(); }
  function puffs(c, P, L, cols, sq, tw) {                   // P: [x, y, r, seed]; three flat tones, the light ones moved to the light
    var k, i, p, off = [0, 0.24, 0.50], sz = [1, 0.76, 0.40]; for (k = 0; k < 3; k++) { c.fillStyle = cols[k]; c.beginPath(); for (i = 0; i < P.length; i++) { p = P[i]; if (p[2] <= 0 || (k === 2 && i % 2)) continue; lump(c, p[0] + L[0] * p[2] * off[k], p[1] + L[1] * p[2] * off[k], p[2] * sz[k], p[3] + k * 5 + tw, 9 - k, sq, 0.10); } c.fill(); }
  }
  function upSign(c) { var m = scaleOf(c).m; return m && m.d < 0 ? 1 : -1; }
  function fxCols(o, d) { if (o.colors && o.colors.length >= 3) return o.colors; var b = o.color || d; return memo('f' + b, function () { return [tone(b, -0.40), b, tone(b, 0.38)]; }); }
  /* smoke: a rising column. o: {r: size, life (s) or loop: true, h: height, wind, color | colors [dark, mid, light], n, seed, lx, ly} */
  function smokeImpl(c, x, y, t, o) {
    o = o || {}; t = twos(t); var r = num(o.r, 20), life = num(o.life, 2.2), n = num(o.n, 7), h = num(o.h, r * 4.5), wind = num(o.wind, r * 1.4), s = num(o.seed, 1), up = upSign(c), P = [], i, u, e, L = lightDir(c, o), cy; if (!o.loop && t > life * 1.5) return;
    for (i = 0; i < n; i++) { u = t / life + (o.loop ? i / n : -i / n * 0.5); cy = o.loop ? floor(u) : 0; if (o.loop) u -= cy; if (u <= 0 || u >= 1) continue; e = sqrt(u); P.push([x + wind * u * u + (hash(s + i * 3 + cy) - 0.5) * r * 1.1 * e, y + up * h * (e * 0.7 + u * 0.3), r * (0.35 + 0.85 * e) * (1 - ss(0.62, 1, u)) * (0.75 + 0.5 * hash(s + i * 9 + cy)), s + i * 13 + cy]); }
    if (P.length) { P.sort(function (a, b) { return (b[1] - a[1]) * up; }); puffs(c, P, L, fxCols(o, '#7d6a5c'), 0.9, floor(t * 6) % 3); }
  }
  /* dust: a low cloud that rolls away from (x, y). o: {r, life, dir: -1 | 1 | 0 both sides, color, n, seed} */
  function dustImpl(c, x, y, t, o) {
    o = o || {}; t = twos(t); var r = num(o.r, 16), life = num(o.life, 0.8), n = num(o.n, 6), s = num(o.seed, 1), dir = num(o.dir, 0), u = t / life, up = upSign(c), P = [], i, e, k; if (u < 0 || u >= 1) return; e = 1 - (1 - u) * (1 - u);
    for (i = 0; i < n; i++) { k = dir || (i % 2 ? 1 : -1); P.push([x + k * r * e * (0.4 + 2.6 * (i + 1) / n * (0.7 + 0.6 * hash(s + i))), y + up * r * (0.16 + 0.55 * e * hash(s * 2 + i * 5)), r * (0.32 + 0.55 * e) * (1 - ss(0.45 + 0.4 * hash(s + i * 7), 1, u)) * (1.1 - 0.5 * i / n), s + i * 11]); }
    puffs(c, P, lightDir(c, o), fxCols(o, '#d9a860'), 0.66, floor(t * 6) % 2);
  }
  /* spark: sharp slivers. o: {r: reach, life, n, dir (angle), spread, color, core, seed, grav} */
  function sparkImpl(c, x, y, t, o) {
    o = o || {}; t = twos(t); var r = num(o.r, 40), life = num(o.life, 0.35), n = num(o.n, 9), s = num(o.seed, 1), u = t / life, up = upSign(c), i, a, d, l, w, q, k, X, Y, sp = num(o.spread, TAU), g = num(o.grav, 0.5), v, ca, sa; if (u < 0 || u >= 1) return;
    for (k = 0; k < 2; k++) { c.fillStyle = k ? (o.core || '#fff6d8') : (o.color || '#ff9a3c'); c.beginPath(); for (i = 0; i < n; i++) { v = 0.45 + 0.65 * hash(s + i * 5.3); a = num(o.dir, 0) + (hash(s * 1.7 + i * 2.9) - 0.5) * sp; q = 1 - (1 - u) * (1 - u); d = r * v * (0.15 + 0.85 * q); l = r * v * 0.42 * (1 - u); w = r * 0.045 * (1 - u * 0.7) * (k ? 0.45 : 1); ca = cos(a); sa = sin(a); X = x + ca * d; Y = y + sa * d - up * g * r * u * u * 0.6; c.moveTo(X + ca * l * 0.5, Y + sa * l * 0.5); c.lineTo(X - sa * w, Y + ca * w); c.lineTo(X - ca * l, Y - sa * l); c.lineTo(X + sa * w, Y - ca * w); c.closePath(); } c.fill(); }
  }
  function star(c, x, y, r, n, inr, s, a0) { var i, a, q; for (i = 0; i < n * 2; i++) { a = a0 + i / (n * 2) * TAU + (hash(s + i * 3.1) - 0.5) * 1.5 / n; q = i % 2 ? r * inr * (0.8 + 0.4 * hash(s + i)) : r * (0.6 + 0.55 * hash(s * 2 + i * 1.7)); if (i) c.lineTo(x + cos(a) * q, y + sin(a) * q); else c.moveTo(x + cos(a) * q, y + sin(a) * q); } c.closePath(); }
  /* burst: explosion in four drawings: star, fire ball, torn smoke, rest. o: {r, life, color, core, smoke, seed} */
  function burstImpl(c, x, y, t, o) {
    o = o || {}; t = twos(t); var r = num(o.r, 60), life = num(o.life, 0.75), s = num(o.seed, 1), u = t / life, col = o.color || '#ff8a2a', P, i, a, up = upSign(c), k; if (u < 0 || u >= 1) return;
    if (u > 0.16) { P = []; for (i = 0; i < 8; i++) { a = i / 8 * TAU + hash(s + i); k = r * (0.25 + 0.62 * sqrt(u)) * (0.7 + 0.5 * hash(s + i * 4)); P.push([x + cos(a) * k, y + sin(a) * k * 0.86 + up * r * 0.35 * u, r * 0.40 * (1 - ss(0.45, 1, u)) * (0.7 + 0.6 * hash(s + i * 6)), s + i * 9]); } puffs(c, P, lightDir(c, o), fxCols({ color: o.smoke || '#6b4a3c' }), 1, floor(t * 12) % 3); }
    if (u < 0.55) { k = u < 0.12 ? 1.05 : 0.95 * (1 - ss(0.12, 0.55, u)); c.fillStyle = tone(col, -0.28); c.beginPath(); star(c, x, y, r * k, 11, 0.52, s, 0.2); c.fill(); c.fillStyle = col; c.beginPath(); star(c, x, y, r * k * 0.80, 10, 0.55, s + 4, 0.5); c.fill(); c.fillStyle = o.core || '#fff1c4'; c.beginPath(); star(c, x, y, r * k * (u < 0.12 ? 0.62 : 0.40), 8, 0.6, s + 8, 0.1); c.fill(); }
  }

  // ================================================================ impact frames
  var IMP = { on: false, kind: '', t: 0, o: null, last: -9 }, rmq = null;
  function now() { try { return (root.performance && root.performance.now ? root.performance.now() : Date.now()) / 1000; } catch (e) { return 0; } }
  function reduced() {
    var s = RB.save && RB.save.settings; if (s && (s.reducedMotion || s.lowFx || s.reducedEffects || s.effects === false)) return true;
    if (rmq === null) { try { rmq = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e2) { rmq = false; } } return rmq;
  }
  /* impact(kind, {x, y (0..1 of the screen), color, dark, light, dir}) asks for one: 'hit' | 'crash' | 'boom' | 'slash' | 'power'. At most two in a second, none with reduced effects. */
  function impact(kind, o) { var t = now(); if (reduced() || t - IMP.last < 0.5) return false; IMP.on = true; IMP.kind = kind || 'hit'; IMP.o = o || {}; IMP.t = IMP.last = t; return true; }
  /* render.js / cine.js call this last, with the identity transform in pixels. true = something was drawn */
  function impactFrame(c, W, H) { if (!IMP.on || !c) return false; var a = now() - IMP.t; if (a > 0.125) { IMP.on = false; return false; } paintImpact(c, W, H, IMP.kind, a < 0.045 ? 0 : 1, IMP.o); return true; }
  function paintImpact(c, W, H, kind, step, o) {
    if (!c || !(W > 0) || !(H > 0)) return; o = o || {}; var x = num(o.x, 0.5) * W, y = num(o.y, 0.5) * H, D = hyp(W, H), col = o.color || { hit: '#ffb03a', crash: '#ff5a2a', boom: '#ff8a2a', slash: '#ffe9b8', power: '#a47bff' }[kind] || '#ffb03a', ink = o.dark || '#1c0d16', li = o.light || '#fff2cf', n = kind === 'slash' ? 0 : 26, i, a, w, r0, s = step * 17 + 3, ux, uy, ox, oy;
    c.save();
    // squeeze the picture to few hues, then ink and light shapes
    c.globalCompositeOperation = 'saturation'; c.globalAlpha = 0.85; c.fillStyle = '#777'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = step ? 'multiply' : 'color-dodge'; c.globalAlpha = 1; c.fillStyle = step ? mix(col, ink, 0.35) : mix(col, ink, 0.45); c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
    c.fillStyle = step ? li : ink; c.beginPath();
    for (i = 0; i < n; i++) { a = (i + hash(s + i) * 0.8) / n * TAU; w = lerp(0.010, 0.045, hash(s + i * 3)); r0 = D * lerp(0.20, 0.46, hash(s + i * 7)); c.moveTo(x + cos(a) * r0, y + sin(a) * r0); c.lineTo(x + cos(a - w) * D * 1.1, y + sin(a - w) * D * 1.1); c.lineTo(x + cos(a + w) * D * 1.1, y + sin(a + w) * D * 1.1); c.closePath(); }
    if (kind === 'slash') { a = num(o.dir, -0.5); ux = cos(a); uy = sin(a); for (i = -2; i <= 2; i++) { w = H * lerp(0.012, 0.06, hash(s + i + 9)) * (i ? 0.5 : 1); ox = x - uy * i * H * 0.12; oy = y + ux * i * H * 0.12; c.moveTo(ox - ux * D, oy - uy * D); c.lineTo(ox - uy * w, oy + ux * w); c.lineTo(ox + ux * D, oy + uy * D); c.lineTo(ox + uy * w * 0.4, oy - ux * w * 0.4); c.closePath(); } }
    c.fill();
    if (kind !== 'slash') { r0 = H * (kind === 'boom' ? 0.36 : kind === 'crash' ? 0.29 : 0.22); c.fillStyle = step ? ink : col; c.beginPath(); star(c, x, y, r0, 11, 0.46, s, 0.3); c.fill(); c.fillStyle = step ? col : li; c.beginPath(); star(c, x, y, r0 * 0.70, 9, 0.44, s + 5, 0.1); c.fill(); if (step) { c.fillStyle = li; c.beginPath(); star(c, x, y, r0 * 0.36, 7, 0.5, s + 9, 0.6); c.fill(); } }
    c.restore();
  }

  // ================================================================ grade: canvas texture, tint and darker edges over the finished picture
  var GR = {}, GRL = [];
  function gradeTex(W, H, world, night) {
    var w = 400, h = clamp(round(w * H / W / 40) * 40, 120, 400), k, cv, c, d, x, y, i, P = pal(world), t, D, u, v, e, s, s2, wv, gl; if (H > W) { h = 400; w = clamp(round(h * W / H / 40) * 40, 120, 400); }
    k = world + '|' + night + '|' + w + 'x' + h; if (GR[k] !== undefined) return GR[k]; GR[k] = null; cv = mk(w, h); c = cx(cv, true); d = blank(c, w, h); if (!d) return null; D = d.data;
    var wm = rgb(night ? '#1c3440' : P.ink), kw = rgb(night ? '#5d8b95' : P.key);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = (y * w + x) * 4; u = x / w * 2 - 1; v = y / h * 2 - 1; e = ss(0.55, 1.5, sqrt(u * u * 0.9 + v * v) + (vn(x * 0.019, y * 0.031) - 0.5) * 0.35); wv = (vn(x * 0.01 + 20, y * 0.013) - 0.5) * 38; s = vn((x + y * 0.2) * 0.025, (y - x * 0.2 + wv) * 0.25) - 0.5; s2 = vn((x - y * 0.25) * 0.047 + 50, (y + x * 0.25 - wv) * 0.46) - 0.5; wv = ((x & 1) ^ (y & 1) ? 1 : -1) * 0.8 + (NT[(x * 57 + y * 131 + ((x * y) >> 3)) & 255] - 0.5) * 5;
      t = 128 + s * 11 + s2 * 9 + wv; gl = (1 - e) * 0.05 * (1 - v) / 2;
      D[i] = lerp(t, wm[0] * 0.9, e * 0.52) + (kw[0] - 128) * gl; D[i + 1] = lerp(t, wm[1] * 0.9, e * 0.55) + (kw[1] - 128) * gl; D[i + 2] = lerp(t, wm[2], e * 0.55) + (kw[2] - 128) * gl; D[i + 3] = 255;
    }
    c.putImageData(d, 0, 0); GRL.push(k); if (GRL.length > 4) delete GR[GRL.shift()]; return (GR[k] = cv);
  }
  function gradeImpl(c, W, H, o) {
    o = o || {}; var a = clamp(num(o.strength, 1), 0, 1), q = num(o.quality, api.quality), g; if (!c || !(W > 0) || !(H > 0) || a <= 0 || q <= 0 || reduced()) return false; g = gradeTex(W, H, o.world === undefined ? 1 : o.world, o.night ? 1 : 0); if (!g) return false;
    c.save(); if (!o.local) c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = a; c.globalCompositeOperation = 'overlay'; c.drawImage(g, 0, 0, W, H);      // W, H are canvas pixels; with o.local they are units of the current transform
    c.restore(); return true;
  }

  /* gradeFlat: the same look as one see-through picture for normal painting (exact for middle tones), so that a phone needs no overlay blend over the whole
     screen in every frame. c = the canvas that is kept (the vignette of render.js), painted over it once. */
  function gradeFlatImpl(c, W, H, o) {
    o = o || {}; var a = clamp(num(o.strength, 1), 0, 1), g, q, d, D, i, r, s, b, m, cv; if (!c || a <= 0 || reduced()) return false; g = gradeTex(W, H, o.world === undefined ? 1 : o.world, o.night ? 1 : 0); if (!g) return false;
    cv = mk(g.width, g.height); q = cx(cv, true); if (!q) return false; q.drawImage(g, 0, 0); d = pixels(q, g.width, g.height); if (!d) return false; D = d.data;
    for (i = 0; i < D.length; i += 4) {
      r = (D[i] / 127.5 - 1) * a; s = (D[i + 1] / 127.5 - 1) * a; b = (D[i + 2] / 127.5 - 1) * a; m = max(abs(r), abs(s), abs(b), 1 / 255);
      D[i] = 127.5 * (1 + r / m); D[i + 1] = 127.5 * (1 + s / m); D[i + 2] = 127.5 * (1 + b / m); D[i + 3] = round(m * 255);
    }
    q.putImageData(d, 0, 0); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.drawImage(cv, 0, 0, W, H); c.restore(); cv.width = cv.height = 0; return true;
  }

  // ================================================================ public
  var api = {
    version: 1, quality: 1, res: 230, tints: 40, memory: undefined, artMemory: undefined, rideMB: 180, riding: null, artBase: '', lastError: null, PAL: PAL,
    form: quiet(formImpl, false), brushFill: quiet(brushFillImpl, false), strokes: quiet(strokesImpl), edge: quiet(edgeImpl), rim: quiet(rimImpl),
    dab: quiet(function (c, x, y, len, wid, ang, col, a, kind) { if (c) dab(c, num(kind, 1), col || '#c98b45', x, y, len, wid, ang, a); }),
    blob: blob, tone: quiet(tone, '#808080'), mix: quiet(mix, '#808080'), turn: quiet(turn, '#808080'), rgba: quiet(rgba, 'rgba(0,0,0,0)'), pal: pal, accent: function (w) { return pal(w).accent; },
    sprite: quiet(sprite, null), stamp: quiet(stampImpl, false), forget: quiet(forget),
    art: quiet(art, NONE), preload: quiet(preload, null), release: quiet(function (l) { release(l); }), hold: quiet(hold, 0), holding: function () { return !!HELD; }, held: held, drawArt: quiet(drawArt, false), artIds: quiet(function (l) { return ids(l); }, []),
    twos: twos, smoke: quiet(smokeImpl), dust: quiet(dustImpl), spark: quiet(sparkImpl), burst: quiet(burstImpl),
    prepare: quiet(function (W, H, o) { o = o || {}; atlas(); if (W > 0 && H > 0) gradeTex(W, H, o.world === undefined ? 1 : o.world, o.night ? 1 : 0); }), impact: quiet(impact, false), impactFrame: quiet(impactFrame, false), paintImpact: quiet(paintImpact), grade: quiet(gradeImpl, false), gradeFlat: quiet(gradeFlatImpl, false), reduced: quiet(reduced, false),
    stats: function () { var h = 0; if (HELD) ART.forEach(function (e) { if (HELD[e.id]) h += e.b; }); return { heldBytes: h, sprites: SPR.size, bytes: SPB, tints: TINTL.length, art: ART.size, artBytes: ARB, held: HELD ? Object.keys(HELD).length : 0 }; },
    _k: { num: num, clamp: clamp, lerp: lerp, ss: ss, rng: rng, hash: hash, vn: vn, mk: mk, cx: cx, pixels: pixels, blank: blank, rgb: rgb, hex: hex, toLab: toLab, fromLab: fromLab, put: put, tables: tables, blur: blur, fillP: fillP, clipP: clipP, trace: trace, flat: flat, boxOf: boxOf, scaleOf: scaleOf, lightDir: lightDir, ramp: ramp, smooth: smooth, outline: outline }
  };
  RB.paint = api;
})();
