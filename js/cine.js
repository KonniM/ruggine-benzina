/* cine.js — the shot engine of the cutscenes (RB.cine). Loaded before story.js; story.js still works without it.
   A shot is data:  cine: { pal, light:{x,y,r}, layers:[[depth, 'setName', {options}], …], cam:[x0,y0,z0,x1,y1,z1], fx:{dust,shafts,…}, rack:{…} }
   depth 0 = horizon … 1 = right in front of the lens. Far layers are hazed (atmospheric perspective) and move less (parallax).
   Still layers are pre-rendered once per shot into offscreen canvases; live layers (figures, wheels, water) are drawn every frame.
   Stage: K.W × 720 logical px (K.W ≥ 960). x options ≤ 3 in absolute value are fractions of the stage width, everything else is px. */
(function (root) {
  'use strict';
  var RB = root.RB = root.RB || {};
  var HAS_DOM = typeof document !== 'undefined' && !!document.createElement;
  var H = 720, PI = Math.PI, TAU = PI * 2, MX = 190, MY = 90;

  // ------------------------------------------------------------------ small helpers
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function outC(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  var RC = {};
  function rgb(col) {
    if (RC[col]) return RC[col];
    var n = parseInt(String(col).slice(1), 16) || 0;
    return (RC[col] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]);
  }
  function rgba(col, a) { var v = rgb(col); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }
  function hex(v) { return '#' + ((1 << 24) + (clamp(v[0], 0, 255) << 16) + (clamp(v[1], 0, 255) << 8) + (clamp(v[2], 0, 255) | 0)).toString(16).slice(1); }
  function mix(a, b, t) { var p = rgb(a), q = rgb(b); return hex([Math.round(lerp(p[0], q[0], t)), Math.round(lerp(p[1], q[1], t)), Math.round(lerp(p[2], q[2], t))]); }
  function lit(col, k) { return k >= 0 ? mix(col, '#ffffff', k) : mix(col, '#000000', -k); }
  function rect(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
  function poly(c, p, col) { c.fillStyle = col; c.beginPath(); c.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); }
  function line(c, x0, y0, x1, y1, col, w) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function disc(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0.001, r), 0, TAU); c.fill(); }
  function ell(c, x, y, rx, ry, col, rot) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, Math.max(0.001, rx), Math.max(0.001, ry), rot || 0, 0, TAU); c.fill(); }
  function ring(c, x, y, r, col, w) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, Math.max(0.001, r), 0, TAU); c.stroke(); }
  function rr(c, x, y, w, h, r, col) {
    r = Math.max(0, Math.min(r, w / 2, h / 2)); c.fillStyle = col; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill();
  }
  function vgrad(c, y0, y1, cols) { var g = c.createLinearGradient(0, y0, 0, y1); for (var i = 0; i < cols.length; i++) g.addColorStop(cols.length < 2 ? 0 : i / (cols.length - 1), cols[i]); return g; }
  function hgrad(c, x0, x1, cols) { var g = c.createLinearGradient(x0, 0, x1, 0); for (var i = 0; i < cols.length; i++) g.addColorStop(i / (cols.length - 1), cols[i]); return g; }
  function glow(c, x, y, r, col, a) { r = Math.max(1, r); var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(0.35, rgba(col, a * 0.42)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  function mkcv(w, h) { var cv = document.createElement('canvas'); cv.width = Math.max(2, Math.round(w)); cv.height = Math.max(2, Math.round(h)); return cv; }
  function kit() { return (RB.story && RB.story.kit) || {}; }

  // ------------------------------------------------------------------ palettes: one hue family + one accent per place
  // sky: top → horizon; haze: colour of the air; light: the single light source; stone/ink: materials; accent: the one foreign colour
  var PAL = {
    dusk:   { sky: ['#160d20', '#55243a', '#c25a34', '#ffb765'], haze: '#d9803f', light: '#ffdba0', stone: '#a06a48', ink: '#1a0c12', accent: '#43f3ff', hz: 0.86 },
    night:  { sky: ['#03050f', '#0a1430', '#1c2c58', '#3a4c7a'], haze: '#23345f', light: '#dbe6ff', stone: '#3c4668', ink: '#04060e', accent: '#ffb25a', hz: 0.8 },
    dawn:   { sky: ['#1e2442', '#6d4a66', '#e08a68', '#ffdca4'], haze: '#eaa47c', light: '#fff0cc', stone: '#b98a68', ink: '#2a1a26', accent: '#d8342a', hz: 0.86 },
    noon:   { sky: ['#b9733a', '#dc9c5a', '#f0c88c', '#fbe6be'], haze: '#efc48a', light: '#fffaf0', stone: '#b98652', ink: '#3a2010', accent: '#b8261e', hz: 0.92 },
    red:    { sky: ['#160304', '#4a0c0a', '#a82a14', '#f07a34'], haze: '#c2482a', light: '#ffc890', stone: '#8a4430', ink: '#120304', accent: '#43f3ff', hz: 0.84 },
    under:  { sky: ['#050203', '#120506', '#2c0c0a', '#5e1c12'], haze: '#6a2014', light: '#ff8a48', stone: '#5a342a', ink: '#060203', accent: '#43f3ff', hz: 0.8 },
    war:    { sky: ['#030606', '#08110f', '#12241e', '#2c5a42'], haze: '#1c3a2e', light: '#ffcf8a', stone: '#4a5248', ink: '#030505', accent: '#7affb0', hz: 0.78 },
    ash:    { sky: ['#101216', '#2c3036', '#6a6e74', '#c0beb8'], haze: '#8c8e90', light: '#fff2dc', stone: '#7a7872', ink: '#0c0d10', accent: '#ff5a30', hz: 0.82 },
    bone:   { sky: ['#08090c', '#171a1e', '#3a3a34', '#8a7a5a'], haze: '#6a6048', light: '#ffe6b4', stone: '#8a7a5c', ink: '#0a0a0c', accent: '#ff6a3a', hz: 0.82 },
    cloud:  { sky: ['#23406c', '#5a86b4', '#b9cfd8', '#fbe8c8'], haze: '#d6dee2', light: '#fff6dc', stone: '#b99a72', ink: '#232a3c', accent: '#c8372d', hz: 0.86 },
    storm:  { sky: ['#07090e', '#161c26', '#343f4c', '#6c7880'], haze: '#4a5664', light: '#e6efff', stone: '#4a5260', ink: '#05070a', accent: '#ffb25a', hz: 0.84 },
    siege:  { sky: ['#24140c', '#744420', '#cc8a3c', '#fad68c'], haze: '#d49a50', light: '#fff0c4', stone: '#b98a4e', ink: '#1e1008', accent: '#c8241c', hz: 0.86 },
    sand:   { sky: ['#2a1c14', '#6a4426', '#a8743e', '#d8a868'], haze: '#b8844a', light: '#ffe2b0', stone: '#8a6238', ink: '#1a0f08', accent: '#8af0ff', hz: 0.95 },
    lake:   { sky: ['#070203', '#1c0506', '#4a0e0a', '#a8301a'], haze: '#8a2412', light: '#ff6a3a', stone: '#5a2c24', ink: '#080203', accent: '#ffd27a', hz: 0.82 },
    future: { sky: ['#02080e', '#07222e', '#136068', '#7ad6c4'], haze: '#2a8488', light: '#dcfff6', stone: '#2c5a66', ink: '#020a10', accent: '#ff4a84', hz: 0.84 },
    clock:  { sky: ['#07040c', '#1a1022', '#3c2430', '#86603e'], haze: '#5c3e3a', light: '#ffdc94', stone: '#8a6a3c', ink: '#070408', accent: '#ff3420', hz: 0.82 },
    gold:   { sky: ['#4a2a3a', '#b0603c', '#f4b060', '#fff0c0'], haze: '#f6c080', light: '#fff6da', stone: '#c49660', ink: '#2e1820', accent: '#2a9a8a', hz: 0.84 },
    home:   { sky: ['#120a0c', '#2c1712', '#6a3a1e', '#c88444'], haze: '#8a4e28', light: '#ffd28a', stone: '#8a5a38', ink: '#0e0708', accent: '#5aa83a', hz: 0.5 },
    mono:   { sky: ['#0a0a0c', '#1c1c20', '#4a4a50', '#a8a6a0'], haze: '#77756f', light: '#ffffff', stone: '#6a6864', ink: '#0a0a0c', accent: '#ff3420', hz: 0.84 }
  };
  function pal(p) {
    if (typeof p === 'object' && p) {
      if (!p.base) return p;
      var b = PAL[p.base] || PAL.dusk, o = {}, k;
      for (k in b) o[k] = b[k];
      for (k in p) o[k] = p[k];
      return o;
    }
    return PAL[p] || PAL.dusk;
  }

  // ------------------------------------------------------------------ settings
  var rmq = null;
  function reduced() {
    var s = (RB.save && RB.save.settings) || {};
    if (s.reducedMotion || s.lowFx || s.reducedEffects || s.effects === false) return true;
    if (rmq === null) { try { rmq = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { rmq = false; } }
    return rmq;
  }

  // ------------------------------------------------------------------ sprites (cached for the whole session, tiny)
  var SPR = {};
  function soft(col) {      // round soft puff
    var k = 's' + col; if (SPR[k]) return SPR[k];
    var cv = mkcv(64, 64), c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, rgba(col, 0.9)); g.addColorStop(0.4, rgba(col, 0.42)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    return (SPR[k] = cv);
  }
  function puff(c, x, y, rx, ry, col, a) { if (a <= 0.004) return; var g0 = c.globalAlpha; c.globalAlpha = clamp(a, 0, 1) * (typeof g0 === 'number' ? g0 : 1); c.drawImage(soft(col), x - rx, y - ry, rx * 2, ry * 2); c.globalAlpha = typeof g0 === 'number' ? g0 : 1; }
  function grainTile() {
    if (SPR.grain) return SPR.grain;
    var cv = mkcv(192, 192), c = cv.getContext('2d');
    for (var i = 0; i < 5200; i++) { var v = hash(i * 3.3) > 0.5 ? 255 : 0; c.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.1 + hash(i) * 0.3).toFixed(2) + ')'; c.fillRect(hash(i * 1.7) * 192, hash(i * 2.9) * 192, 1.3, 1.3); }
    return (SPR.grain = cv);
  }
  function blurred(cv, k) { // soft focus without ctx.filter (Safari has none): shrink step by step, grow back
    var a = cv, w = cv.width, h = cv.height, n = Math.max(1, Math.round(k));
    for (var i = 0; i < n; i++) { w = Math.max(8, w / 2); h = Math.max(8, h / 2); var b = mkcv(w, h), x = b.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(a, 0, 0, b.width, b.height); a = b; }
    var b2 = mkcv(a.width * 2, a.height * 2), x2 = b2.getContext('2d'); x2.drawImage(a, 0, 0, b2.width, b2.height);
    return b2;
  }

  // ------------------------------------------------------------------ the painter's hand
  function brush(c, x, y, len, w, ang, n) {      // one stroke: tapered, with a frayed end. x,y = start
    var a = Math.cos(ang), b = Math.sin(ang), j = hash(n) * 0.5, k = hash(n * 3) * 0.6;
    var P = [0, 0, 0.16, -0.42, 0.55, -0.5, 0.86 + j * 0.2, -0.36, 0.8, -0.1, 1, 0.02 + k * 0.2, 0.82, 0.18, 0.93 - j * 0.3, 0.42, 0.5, 0.5, 0.14, 0.34];
    c.beginPath(); for (var i = 0; i < P.length; i += 2) { var u = P[i] * len, v = P[i + 1] * w; c.lineTo(x + u * a - v * b, y + u * b + v * a); } c.closePath(); c.fill();
  }
  // Repaints a finished picture with strokes: every stroke takes the colour that lies under it, moved to one of a few tones
  // (lights warm, darks cool), and follows the form. o: {k: strength, dir: direction where nothing leads, seed, edge: ragged outline, res, n: density}
  function paintOver(cv, o) {
    o = o || {}; var k = o.k == null ? 0.6 : o.k; if (k <= 0) return cv;
    var c = cv.getContext('2d'), W = cv.width, HH = cv.height, sw = Math.max(24, Math.min(o.n > 1 ? 300 : 220, Math.round(W / 4))), sh = Math.max(16, Math.round(sw * HH / W)), sm = mkcv(sw, sh), x = sm.getContext('2d', { willReadFrequently: true }), D = null;
    x.drawImage(cv, 0, 0, sw, sh); try { D = x.getImageData(0, 0, sw, sh).data; } catch (e) { }
    if (!D || !D.length) return cv;
    var res = o.res || 1, seed = o.seed || 1, area = Math.min(1.3, W * HH / (res * res) / 1500000) * (o.n || 1), dir = o.dir || 0;
    var lum = function (i, j) { i = clamp(i, 0, sw - 1); j = clamp(j, 0, sh - 1); var q = (j * sw + i) * 4; return (D[q] * 0.3 + D[q + 1] * 0.59 + D[q + 2] * 0.11) * D[q + 3] / 255; };
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    var pass = function (n, l0, l1, w0, w1, al, jit, over) {
      c.globalCompositeOperation = over ? 'source-over' : 'source-atop';
      for (var m = 0; m < n; m++) {
        var h = seed * 17.3 + m * 1.37 + l0, i = Math.floor(hash(h) * sw), j = Math.floor(hash(h * 1.7 + 3) * sh), q = (j * sw + i) * 4, A = D[q + 3]; if (A < 30 || (over && (A < 60 || A > 235))) continue;
        var gx = lum(i + 1, j) - lum(i - 1, j), gy = lum(i, j + 1) - lum(i, j - 1), ang = Math.abs(gx) + Math.abs(gy) > 9 ? Math.atan2(gx, -gy) : dir + (hash(h * 5) - 0.5) * 0.5;
        var r = D[q], g = D[q + 1], b = D[q + 2], L = (r * 0.3 + g * 0.59 + b * 0.11) / 255, d = (Math.round(L * 7) / 7 - L) * 140, t = (hash(h * 7) - 0.5) * 2 * jit;
        r += d; g += d; b += d;
        if (t > 0) { r += (255 - r) * t; g += (226 - g) * t; b += (176 - b) * t; } else { r += (r - 22) * t; g += (g - 26) * t; b += (b - 46) * t; }
        var len = (l0 + hash(h * 2.3) * (l1 - l0)) * res, w = (w0 + hash(h * 3.1) * (w1 - w0)) * res, px = (i + hash(h * 11)) / sw * W, py = (j + hash(h * 13)) / sh * HH;
        c.globalAlpha = al * (0.55 + 0.45 * hash(h * 9)); c.fillStyle = 'rgb(' + clamp(r | 0, 0, 255) + ',' + clamp(g | 0, 0, 255) + ',' + clamp(b | 0, 0, 255) + ')';
        brush(c, px - Math.cos(ang) * len * 0.5, py - Math.sin(ang) * len * 0.5, len, w, ang, m);
      }
    };
    pass(Math.round(300 * area), 110, 260, 26, 62, 0.6 * k, 0.07); pass(Math.round(1100 * area * (0.4 + k * 0.6)), 34, 110, 7, 20, 0.72 * k, 0.13); pass(Math.round(520 * area), 18, 70, 1.6, 4.6, 0.6 * Math.max(k, 0.45), 0.3);
    if (o.edge) pass(Math.round(1500 * area), 14, 46, 3, 9, 0.85, 0.12, true);
    c.restore(); kill(sm); return cv;
  }
  function kill(cv) { if (cv) { cv.width = 1; cv.height = 1; } }
  // how strongly each still set is repainted: big forms a lot, small detail a little. [strength, direction, ragged edge]
  var HAND = { dunes: [0.9, 0.06, 1], floor: [0.75, 0.02, 0], cliff: [0.9, 1.35, 1], cave: [0.9, 1.3, 1], town: [0.3, 1.5, 0], church: [0.36, 1.5, 0], bastion: [0.5, 1.45, 0], clouds: [0.95, 0.1, 1], stormclouds: [0.95, 0.25, 1], hull: [0.6, 0.1, 0], cranes: [0.4, 1.5, 0], fg: [0.8, 0.5, 1], towers: [0.32, 1.5, 0], isles: [0.6, 1.2, 1],
    sandwall: [0.95, 1.2, 1], tracks: [0.8, 0.05, 0], megaliths: [0.75, 1.4, 1], scrap: [0.5, 0.4, 1], tunnel: [0.6, 1.1, 0], ribs: [0.55, 1.3, 1], spirals: [0.4, 0, 1], hangar: [0.5, 1.5, 0], kitchen3000: [0.36, 1.5, 0], room: [0.7, 1.4, 0], table: [0.4, 1.2, 0], cafefront: [0.42, 1.5, 0] };
  function brushTile() {      // loose light and dark strokes for things that move
    if (SPR.brush) return SPR.brush;
    var n = 512, cv = mkcv(n, n), c = cv.getContext('2d'), i;
    for (i = 0; i < 420; i++) { c.fillStyle = i % 2 ? 'rgba(255,232,196,' + (0.05 + hash(i) * 0.14).toFixed(3) + ')' : 'rgba(18,20,44,' + (0.07 + hash(i) * 0.17).toFixed(3) + ')'; brush(c, hash(i * 1.7) * n, hash(i * 2.9) * n, 16 + hash(i * 3.3) * 70, 3 + hash(i * 5) * 13, 1.1 + (hash(i * 7) - 0.5) * 0.9, i); }
    return (SPR.brush = cv);
  }
  function canvasTile() {     // the ground of the picture: broad strokes and a weave, laid softly over the finished frame
    if (SPR.canvas) return SPR.canvas;
    var w = 768, h = 432, cv = mkcv(w, h), c = cv.getContext('2d'), i, l; c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
    for (i = 0; i < 900; i++) { l = hash(i * 1.3) > 0.5; c.fillStyle = (l ? 'rgba(236,214,178,' : 'rgba(44,42,66,') + (0.05 + hash(i) * 0.13).toFixed(3) + ')'; brush(c, hash(i * 3.1) * (w + 80) - 60, hash(i * 4.7) * h, 30 + hash(i * 5) * 120, 4 + hash(i * 6) * 18, (hash(i * 8) - 0.5) * 1.1, i); }
    for (i = 0; i < h; i += 2) { c.fillStyle = i % 4 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; c.fillRect(0, i, w, 1); }
    return (SPR.canvas = cv);
  }
  function twos(t) { return Math.floor(t * 12) / 12; }
  function lump(c, x, y, r, col, lite, a, n, lx) {     // a flat, angular cloud of smoke or dust: shade and light shape
    if (a <= 0.02) return; var g0 = c.globalAlpha, k, m, v; if (typeof g0 !== 'number') g0 = 1; c.globalAlpha = g0 * clamp(a, 0, 1);
    for (k = 0; k < 2; k++) { c.fillStyle = k ? lite : col; var f = k ? 0.62 : 1, ox = k ? lx * r * 0.26 : 0, oy = k ? -r * 0.24 : 0; c.beginPath(); for (m = 0; m < 8; m++) { v = r * f * (0.72 + 0.46 * hash(n * 7.1 + m * 3.3 + k)); c.lineTo(x + ox + Math.cos(m / 8 * TAU + n) * v, y + oy + Math.sin(m / 8 * TAU + n) * v * 0.86); } c.closePath(); c.fill(); }
    c.globalAlpha = g0;
  }

  // ------------------------------------------------------------------ sets: name → fn(c, K, o). K: {W,H,pal,time,t,dt,d(depth),live}
  var SETS = {}, LIVE = {};
  function set(name, fn, opt) { SETS[name] = fn; if (opt && opt.live) LIVE[name] = true; else delete LIVE[name]; }
  function X(K, v, def) { if (v == null) v = def; return Math.abs(v) <= 3 ? v * K.W : v; }

  // ---- figures drawn through a scratch canvas: ink (0..1 towards the silhouette colour), haze by depth, a rim of light
  var scr = null, scr2 = null;
  function fig(c, K, box, fn, o) {
    o = o || {};
    var s = K.res, x0 = box[0], y0 = box[1], w = box[2] - box[0], h = box[3] - box[1];
    if (!HAS_DOM || w < 1 || h < 1) return;
    var pw = Math.min(2200, Math.ceil(w * s)), ph = Math.min(1500, Math.ceil(h * s)), sx = pw / w, sy = ph / h;
    if (!scr) { scr = mkcv(pw, ph); scr2 = mkcv(pw, ph); }
    if (scr.width < pw || scr.height < ph) { scr.width = Math.max(scr.width, pw); scr.height = Math.max(scr.height, ph); scr2.width = scr.width; scr2.height = scr.height; }
    var q = scr.getContext('2d');
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, scr.width, scr.height);
    q.setTransform(sx, 0, 0, sy, -x0 * sx, -y0 * sy);
    q.save(); fn(q); q.restore();
    q.globalCompositeOperation = 'source-atop'; q.globalAlpha = 1;
    var ink = o.ink == null ? 0.35 : o.ink;
    if (ink > 0) { q.fillStyle = rgba(o.col || K.pal.ink, ink); q.fillRect(x0, y0, w, h); }
    if (o.shade !== false) { q.fillStyle = vgrad(q, y0, y0 + h, [rgba(K.pal.ink, 0), rgba(K.pal.ink, 0.5)]); q.fillRect(x0, y0, w, h); }
    if (w > 90 && o.brush !== 0) { q.globalAlpha = o.brush == null ? 1 : o.brush; q.setTransform(sx, 0, 0, sy, 0, 0); q.fillStyle = q.createPattern(brushTile(), 'repeat'); q.fillRect(0, 0, w, h); q.globalAlpha = 1; q.setTransform(sx, 0, 0, sy, -x0 * sx, -y0 * sy); }
    hazeOver(q, K, o.haze == null ? K.d : o.haze, x0, y0, w, h);
    q.globalCompositeOperation = 'source-over';
    c.save();
    if (o.alpha != null) c.globalAlpha = o.alpha;
    var L = K.light, rim = o.rim == null ? 2.2 : o.rim;
    if (rim > 0) {
      var r = scr2.getContext('2d'); r.setTransform(1, 0, 0, 1, 0, 0); r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, pw, ph); r.drawImage(scr, 0, 0, pw, ph, 0, 0, pw, ph);
      r.globalCompositeOperation = 'source-in'; r.fillStyle = o.rimCol || K.pal.light; r.fillRect(0, 0, pw, ph);
      var dx = L.x - (x0 + w / 2), dy = L.y - (y0 + h / 2), m = Math.max(1, Math.sqrt(dx * dx + dy * dy)), ga = o.alpha == null ? 1 : o.alpha;
      c.globalAlpha = ga * (o.rimA == null ? 0.8 : o.rimA); c.drawImage(scr2, 0, 0, pw, ph, x0 + dx / m * rim, y0 + dy / m * rim, w, h); c.globalAlpha = ga;
    }
    c.drawImage(scr, 0, 0, pw, ph, x0, y0, w, h);
    c.restore();
  }
  function hazeOver(q, K, d, x, y, w, h) {
    var a = K.pal.hz * K.hazeK * Math.pow(1 - clamp(d, 0, 1), 1.15);
    if (a > 0.01) { q.fillStyle = vgrad(q, y, y + h, [rgba(K.pal.haze, a * 0.72), rgba(K.pal.haze, Math.min(0.97, a * 1.08))]); q.fillRect(x, y, w, h); }
  }

  // ---- terrain
  // one dune: lit face, shade face, sinuous crest
  function dune(c, x, y, w, h, a, b, flip) {
    c.save(); c.translate(x, y); if (flip) c.scale(-1, 1);
    c.fillStyle = a; c.beginPath(); c.moveTo(-w * 0.62, 0); c.bezierCurveTo(-w * 0.34, -h * 0.12, -w * 0.16, -h * 0.94, 0, -h); c.bezierCurveTo(w * 0.1, -h * 0.72, w * 0.3, -h * 0.1, w * 0.58, 0); c.lineTo(w * 0.58, 400); c.lineTo(-w * 0.62, 400); c.closePath(); c.fill();
    c.fillStyle = b; c.beginPath(); c.moveTo(0, -h); c.bezierCurveTo(w * 0.02, -h * 0.7, -w * 0.12, -h * 0.5, -w * 0.02, -h * 0.28); c.bezierCurveTo(w * 0.05, -h * 0.14, -w * 0.03, 0, -w * 0.06, h * 0.12); c.lineTo(w * 0.58, h * 0.12); c.lineTo(w * 0.58, 0); c.bezierCurveTo(w * 0.3, -h * 0.1, w * 0.1, -h * 0.72, 0, -h); c.fill();
    c.restore();
  }
  set('dunes', function (c, K, o) {
    var base = o.y || 560, amp = o.h || 90, seed = o.seed || 1, n = o.n || 5, col = o.col || mix(K.pal.stone, K.pal.light, 0.18), dark = o.dark || mix(col, K.pal.ink, 0.55), W = K.W;
    rect(c, -MX, base - 2, W + 2 * MX, H - base + MY + 10, dark);
    for (var i = 0; i < n; i++) {
      var x = lerp(-120, W + 120, (i + 0.2 + hash(seed + i) * 0.6) / n), h = amp * (0.45 + 0.7 * hash(seed * 3 + i * 1.7)), w = h * (4.2 + 3 * hash(seed + i * 5));
      dune(c, x, base + 6 + (i % 2) * h * 0.12, w, h, col, dark, K.light.x > x);
    }
    c.fillStyle = vgrad(c, base, H + 20, [mix(col, dark, 0.35), mix(dark, K.pal.ink, 0.35)]); c.fillRect(-MX, base, W + 2 * MX, H - base + MY);
    if (o.ripple) {
      c.lineWidth = 1.6;
      for (var r = 0; r < 26; r++) {
        var yy = base + 8 + Math.pow(r / 26, 1.7) * (H - base); c.strokeStyle = rgba(r % 2 ? K.pal.light : K.pal.ink, 0.09 + 0.1 * r / 26); c.beginPath();
        for (var q = -MX; q < W + MX; q += 26) { var y2 = yy + Math.sin(q * 0.012 + r * 1.3 + seed) * (3 + r * 0.35) + Math.sin(q * 0.05 + r) * 1.4; if (q === -MX) c.moveTo(q, y2); else c.lineTo(q, y2); }
        c.stroke();
      }
    }
  });
  // a flat stage floor with a lit edge (road, quay, bridge)
  set('floor', function (c, K, o) {
    var y = o.y || 600, col = o.col || mix(K.pal.stone, K.pal.ink, 0.55), i;
    c.fillStyle = vgrad(c, y, H + MY, [col, mix(col, K.pal.ink, 0.8)]); c.fillRect(-MX, y, K.W + 2 * MX, H - y + MY);
    rect(c, -MX, y, K.W + 2 * MX, 3, rgba(K.pal.light, 0.4));
    if (o.sheen !== false) { c.save(); c.beginPath(); c.rect(-MX, y, K.W + 2 * MX, H); c.clip(); glow(c, K.light.x, y + 20, K.W * 0.5, K.pal.light, 0.16); c.restore(); }
    if (o.slabs) for (i = -6; i < 40; i++) line(c, i * 90 + (hash(i) * 30), y + 3, i * 90 - 60 + hash(i) * 30, H + MY, rgba(K.pal.ink, 0.35), 2);
    if (o.rubble) for (i = 0; i < 40; i++) { var x = hash(i * 3.1) * K.W, s = 3 + hash(i) * 13; poly(c, [x, y + 2, x + s * 0.4, y - s * 0.7, x + s, y - s * 0.5, x + s * 1.3, y + 2], mix(col, K.pal.stone, hash(i * 2) * 0.6)); }
  });
  // cliff / rock mass that leaves the frame at the top; side -1 left, 1 right
  set('cliff', function (c, K, o) {
    var side = o.side || -1, w = X(K, o.w, 0.3), y = o.y || 600, top = o.top == null ? -100 : o.top, seed = o.seed || 3, col = o.col || K.pal.stone, W = K.W, i, f;
    var ex = function (f) { return (hash(seed + Math.floor(f * 9)) * 0.7 + 0.3 * Math.sin(f * 21 + seed)) * w * 0.28; };
    c.save(); if (side > 0) { c.translate(W, 0); c.scale(-1, 1); }
    c.fillStyle = vgrad(c, top, y, [mix(col, K.pal.light, 0.1), mix(col, K.pal.ink, 0.65)]); c.beginPath(); c.moveTo(-MX, top);
    for (i = 0; i <= 18; i++) { f = i / 18; c.lineTo(w * (0.62 + 0.4 * f) + ex(f), lerp(top, y + 80, f)); }
    c.lineTo(-MX, y + 80); c.closePath(); c.fill();
    for (i = 0; i < 26; i++) { var yy = lerp(top, y, i / 26 + hash(i + seed) * 0.02), ww = w * (0.62 + 0.4 * i / 26) + ex(i / 26); rect(c, -MX, yy, ww + MX - hash(i * 7) * 30, 2 + hash(i) * 5, rgba(K.pal.ink, 0.12 + 0.2 * hash(i * 3))); if (hash(i * 5) > 0.5) rect(c, ww - 14 - hash(i) * 26, yy - 12, 4 + hash(i) * 10, 16 + hash(i * 2) * 26, rgba(K.pal.light, 0.16)); }
    c.restore();
  });
  set('cave', function (c, K, o) {       // rock ceiling with stalactites and red veins; y = how low it hangs
    var y = o.y || 150, seed = o.seed || 2, col = o.col || mix(K.pal.stone, K.pal.ink, 0.5), W = K.W, n = o.n || 22, i;
    c.fillStyle = vgrad(c, -MY, y + 120, [K.pal.ink, col]); c.beginPath(); c.moveTo(-MX, -MY);
    for (i = 0; i <= n; i++) { var x = lerp(-MX, W + MX, i / n), arch = Math.pow(Math.abs(i / n - 0.5) * 2, 2.2) * (o.arch == null ? 320 : o.arch), h = y + arch + (hash(seed + i) - 0.3) * 60; c.lineTo(x - 18, h); if (hash(seed + i * 3) > 0.42) c.lineTo(x, h + 40 + hash(seed + i * 7) * (o.st || 120)); c.lineTo(x + 18, h + 8); }
    c.lineTo(W + MX, -MY); c.closePath(); c.fill();
    if (o.veins) for (i = 0; i < 9; i++) { var vx = hash(seed + i * 11) * W, vy = -20; c.strokeStyle = rgba(K.pal.light, 0.5); c.lineWidth = 2.5; c.beginPath(); c.moveTo(vx, vy); for (var k = 0; k < 7; k++) { vx += (hash(seed + i * 5 + k) - 0.5) * 70; vy += 22 + hash(k + i) * 20; c.lineTo(vx, vy); } c.stroke(); glow(c, vx, vy, 60, K.pal.light, 0.25); }
  });

  // ---- Maltese architecture
  function win(c, x, y, w, h, on, K) { rect(c, x, y, w, h, on ? K.pal.light : K.pal.ink); if (on) rect(c, x, y + h * 0.5, w, 1.2, rgba(K.pal.ink, 0.6)); else rect(c, x + w, y, 1.2, h, rgba(K.pal.light, 0.25)); }
  function house(c, K, x, base, w, h, seed, col, lights) {
    var L = K.light.x < x, a = mix(col, K.pal.light, 0.22), b = mix(col, K.pal.ink, 0.42), sw = Math.min(w * 0.28, 26), i, j;
    c.fillStyle = vgrad(c, base - h, base, [a, mix(a, K.pal.ink, 0.3)]); c.fillRect(x, base - h, w, h + 40);
    rect(c, L ? x + w - sw : x, base - h, sw, h + 40, b);
    rect(c, x - 2, base - h - 4, w + 4, 6, lit(a, 0.12)); rect(c, x - 2, base - h + 2, w + 4, 2, rgba(K.pal.ink, 0.35));
    var cols = Math.max(1, Math.floor((w - sw - 6) / 20)), rows = Math.max(1, Math.floor((h - 18) / 30));
    for (i = 0; i < cols; i++) for (j = 0; j < rows; j++) {
      var wx = (L ? x : x + sw) + 7 + i * 20, wy = base - h + 14 + j * 30, r = hash(seed + i * 7 + j * 13);
      if (r > 0.82 && rows > 1) { rect(c, wx - 3, wy - 2, 15, 19, mix(K.pal.accent, col, 0.62)); rect(c, wx - 1, wy + 2, 11, 9, K.pal.ink); rect(c, wx - 3, wy + 15, 15, 2, rgba(K.pal.ink, 0.5)); }    // gallarija
      else if (r > 0.12) win(c, wx, wy, 8, 13, hash(seed + i * 3 + j * 5 + 0.5) < (lights || 0), K);
    }
    if (hash(seed * 1.3) > 0.45) { var tx = x + w * (0.2 + hash(seed) * 0.5); rect(c, tx, base - h - 14, 12, 10, b); line(c, tx + 18, base - h - 4, tx + 18, base - h - 26, b, 1.5); line(c, tx + 12, base - h - 22, tx + 24, base - h - 22, b, 1.2); }
  }
  // the church: dome with lantern, two bell towers, two clocks (right clock may show another hour)
  function church(c, K, x, base, s, o) {
    o = o || {};
    var col = o.col || K.pal.stone, a = mix(col, K.pal.light, 0.26), b = mix(col, K.pal.ink, 0.45), L = K.light.x < x, i;
    c.save(); c.translate(x, base); c.scale(s, s);
    // drum + dome
    c.fillStyle = hgrad(c, -56, 56, L ? [a, col, b] : [b, col, a]); c.fillRect(-50, -186, 100, 60);
    c.beginPath(); c.moveTo(-54, -186); c.bezierCurveTo(-54, -250, -26, -276, 0, -278); c.bezierCurveTo(26, -276, 54, -250, 54, -186); c.closePath(); c.fill();
    for (i = -2; i <= 2; i++) { c.strokeStyle = rgba(K.pal.ink, 0.3); c.lineWidth = 2; c.beginPath(); c.moveTo(i * 21, -186); c.quadraticCurveTo(i * 20, -250, i * 3, -276); c.stroke(); }
    for (i = -2; i <= 2; i++) rr(c, i * 19 - 5, -174, 10, 30, 5, rgba(K.pal.ink, 0.75));
    rect(c, -9, -302, 18, 26, col); rect(c, -11, -304, 22, 4, a); c.beginPath(); c.fillStyle = col; c.arc(0, -304, 9, PI, 0); c.fill(); line(c, 0, -312, 0, -334, b, 2.4); line(c, -6, -326, 6, -326, b, 2.4);
    // body with pediment and door
    c.fillStyle = vgrad(c, -128, 0, [a, mix(a, K.pal.ink, 0.35)]); c.fillRect(-92, -128, 184, 170);
    poly(c, [-58, -128, 58, -128, 0, -164], a); rect(c, -96, -132, 192, 6, lit(a, 0.15)); rect(c, -92, -70, 184, 5, rgba(K.pal.ink, 0.25));
    for (i = -1; i <= 1; i++) { rect(c, i * 40 - 26, -126, 4, 126, rgba(K.pal.ink, 0.18)); rect(c, i * 40 + 22, -126, 4, 126, rgba(K.pal.ink, 0.18)); }
    rr(c, -15, -52, 30, 60, 15, K.pal.ink); rr(c, -8, -112, 16, 30, 8, K.pal.ink);
    // towers
    [-1, 1].forEach(function (k) {
      var tx = k * 84 - 22, ta = (L ? k < 0 : k > 0) ? a : mix(a, K.pal.ink, 0.28);
      c.fillStyle = vgrad(c, -240, 0, [ta, mix(ta, K.pal.ink, 0.35)]); c.fillRect(tx, -206, 44, 250); rect(c, L ? tx + 34 : tx, -206, 10, 250, rgba(K.pal.ink, 0.35));
      rect(c, tx - 4, -210, 52, 6, lit(ta, 0.15)); rect(c, tx - 3, -134, 50, 4, rgba(K.pal.ink, 0.3)); rr(c, tx + 13, -198, 18, 34, 9, K.pal.ink); ell(c, tx + 22, -174, 6, 6, mix(col, K.pal.light, 0.4));
      c.fillStyle = ta; c.beginPath(); c.moveTo(tx + 2, -210); c.quadraticCurveTo(tx + 6, -240, tx + 22, -250); c.quadraticCurveTo(tx + 38, -240, tx + 42, -210); c.fill(); line(c, tx + 22, -250, tx + 22, -268, b, 2);
      if (o.clocks !== false) {
        var h1 = k < 0 ? (o.h1 == null ? 0.45 : o.h1) : (o.h2 == null ? 0.93 : o.h2), cc = tx + 22, cy = -112;
        if (o.ck) { c.save(); c.translate(cc, cy); c.scale(o.ck, o.ck); c.translate(-cc, -cy); } disc(c, cc, cy, 15, b); disc(c, cc, cy, 13, k > 0 && o.evil ? K.pal.accent : lit(a, 0.45));
        line(c, cc, cy, cc + Math.sin(h1 * TAU) * 7, cy - Math.cos(h1 * TAU) * 7, K.pal.ink, 2.4); line(c, cc, cy, cc + Math.sin(h1 * TAU * 12) * 11, cy - Math.cos(h1 * TAU * 12) * 11, K.pal.ink, 1.6); if (o.ck) { for (var u = 0; u < 12; u++) disc(c, cc + Math.sin(u / 12 * TAU) * 11.2, cy - Math.cos(u / 12 * TAU) * 11.2, 0.6, K.pal.ink); c.restore(); }
      }
    });
    c.restore();
  }
  set('town', function (c, K, o) {
    var x = X(K, o.x0, -0.1), x1 = X(K, o.x1, 1.1), base = o.y || 520, s = o.s || 1, seed = o.seed || 7, i = 0, col = o.col || K.pal.stone, hill = o.hill || 0, x00 = x;
    var y = function (q) { var f = (q - x00) / Math.max(1, x1 - x00); return base - hill * Math.sin(clamp(f, 0, 1) * PI); };
    c.fillStyle = mix(col, K.pal.ink, 0.45); c.beginPath(); c.moveTo(x - 40, H + MY); for (var q = 0; q <= 20; q++) c.lineTo(lerp(x - 40, x1 + 40, q / 20), y(lerp(x, x1, q / 20)) - 2); c.lineTo(x1 + 40, H + MY); c.fill();
    for (var row = (o.rows || 2) - 1; row >= 0; row--) {
      x = x00 + row * 17; i = row * 50;
      while (x < x1) { var w = (34 + hash(seed + i) * 54) * s, h = (44 + hash(seed + i * 2.1) * 74 + row * 42) * s; house(c, K, x, y(x + w / 2) + 6, w, h, seed + i, mix(col, row ? K.pal.haze : K.pal.stone, row * 0.25 + hash(seed + i * 9) * 0.14), o.lights); x += w - 1 + (hash(seed + i * 4) > 0.8 ? 8 * s : 0); i++; }
    }
    (o.churches || []).forEach(function (h) { var hx = X(K, h[0], 0.5); church(c, K, hx, y(hx) + 6, (h[1] || 0.8) * s, o.church || {}); });
  });
  set('church', function (c, K, o) { church(c, K, X(K, o.x, 0.5), o.y || 600, o.s || 2, o); });
  // fort walls: a sloping bastion with masonry, cordon, merlons and a gardjola; taller than the frame if you like
  set('bastion', function (c, K, o) {
    var x = X(K, o.x, 0.6), w = X(K, o.w, 0.6), top = o.top == null ? 200 : o.top, y = o.y || 620, col = o.col || K.pal.stone, sl = o.slope == null ? 0.12 : o.slope, h = y - top, a = mix(col, K.pal.light, 0.22), i, j, L = K.light.x < x + w / 2;
    var xl = function (yy) { return x - (yy - top) * sl; }, xr = function (yy) { return x + w + (yy - top) * sl; };
    for (i = 0; i < Math.floor(w / 74); i++) { rect(c, x + i * 74 + 4, top - 30, 48, 34, mix(a, col, 0.5)); rect(c, x + i * 74 + 4, top - 30, 48, 4, lit(a, 0.18)); }
    c.fillStyle = hgrad(c, xl(y), xr(y), L ? [a, col, mix(col, K.pal.ink, 0.5)] : [mix(col, K.pal.ink, 0.5), col, a]); c.beginPath(); c.moveTo(x, top); c.lineTo(x + w, top); c.lineTo(xr(y + 60), y + 60); c.lineTo(xl(y + 60), y + 60); c.closePath(); c.fill();
    c.save(); c.clip();
    var bh = o.brick || 18;
    for (j = 0; j < h / bh; j++) { var yy = top + j * bh; rect(c, xl(y) - 5, yy, w + 2 * h * sl + 10, 1.6, rgba(K.pal.ink, 0.2)); for (i = 0; i < (w + 2 * h * sl) / (bh * 2.4); i++) { var bx = xl(y) + i * bh * 2.4 + (j % 2) * bh * 1.2, r = hash(i * 7.7 + j * 3.3 + top); rect(c, bx, yy, 1.4, bh, rgba(K.pal.ink, 0.16)); if (r > 0.8) rect(c, bx, yy, bh * 2.4, bh, rgba(r > 0.9 ? K.pal.light : K.pal.ink, 0.09)); } }
    for (i = 0; i < 9; i++) { var sx = xl(y) + hash(i * 5 + w) * (w + h * sl * 2); c.fillStyle = vgrad(c, top, y, [rgba(K.pal.ink, 0.28), rgba(K.pal.ink, 0)]); c.fillRect(sx, top, 14 + hash(i) * 40, h * (0.4 + 0.6 * hash(i * 2))); }
    c.fillStyle = vgrad(c, y - h * 0.4, y + 20, [rgba(K.pal.ink, 0), rgba(K.pal.ink, 0.55)]); c.fillRect(xl(y + 60), y - h * 0.4, w + 3 * h * sl + 60, h * 0.4 + 60);
    c.restore();
    rect(c, x - 8, top + 26, w + 16, 9, lit(a, 0.12)); rect(c, x - 8, top + 35, w + 16, 5, rgba(K.pal.ink, 0.4));
    if (o.gard) { var gx = x + w * o.gard, gs = o.gs || 1; rr(c, gx - 22 * gs, top - 86 * gs, 44 * gs, 76 * gs, 4, a); rect(c, gx - 27 * gs, top - 90 * gs, 54 * gs, 7 * gs, lit(a, 0.15)); c.fillStyle = col; c.beginPath(); c.moveTo(gx - 24 * gs, top - 90 * gs); c.quadraticCurveTo(gx, top - 126 * gs, gx + 24 * gs, top - 90 * gs); c.fill(); poly(c, [gx - 22 * gs, top - 12 * gs, gx + 22 * gs, top - 12 * gs, gx, top + 30 * gs], mix(col, K.pal.ink, 0.35)); rect(c, gx - 6 * gs, top - 66 * gs, 12 * gs, 26 * gs, K.pal.ink); }
    if (o.gate) { var qx = x + w * o.gate, gw = (o.gw || 110), gh = gw * 1.5; rr(c, qx - gw * 0.7, y - gh * 1.16, gw * 1.4, gh * 1.3, 8, mix(a, col, 0.4)); c.fillStyle = K.pal.ink; c.beginPath(); c.moveTo(qx - gw / 2, y + 50); c.lineTo(qx - gw / 2, y - gh * 0.6); c.arc(qx, y - gh * 0.6, gw / 2, PI, 0); c.lineTo(qx + gw / 2, y + 50); c.fill(); if (o.gateLight) glow(c, qx, y - gh * 0.3, gw * 1.6, K.pal.light, 0.7); }
  });
  // ---- water, sky things
  set('sea', function (c, K, o) {
    var y = o.y || 520, col = o.col || mix(K.pal.haze, K.pal.ink, 0.35), W = K.W, i, f;
    c.fillStyle = vgrad(c, y, H + MY, [mix(col, K.pal.haze, 0.55), col, mix(col, K.pal.ink, 0.7)]); c.fillRect(-MX, y, W + 2 * MX, H - y + MY);
    for (i = 0; i < 70; i++) { f = Math.pow(hash(i * 3.7), 1.6); var yy = y + 3 + f * (H - y), len = 14 + f * 120, xx = ((hash(i * 9.1) * (W + 300) + K.time * (4 + f * 26)) % (W + 300)) - 150; rect(c, xx, yy, len, 1 + f * 2.4, rgba(i % 3 ? K.pal.ink : K.pal.light, 0.1 + 0.1 * f)); }
    if (o.glit !== 0) for (i = 0; i < 60; i++) { f = i / 60; var sp = 10 + f * 130, tw = 0.5 + 0.5 * Math.sin(K.time * (2.2 + hash(i) * 2.4) + i * 1.9); rect(c, K.light.x + (hash(i * 5.3) - 0.5) * 2 * sp - 12, y + 3 + f * f * (H - y), 10 + f * 44, 1.2 + f * 3, rgba(K.pal.light, (o.glit || 0.55) * tw * (1 - f * 0.5))); }
    rect(c, -MX, y - 1, W + 2 * MX, 2.4, rgba(K.pal.light, 0.4));
  }, { live: true });
  function cloudRow(c, K, y, s, seed, n, topCol, botCol) {
    for (var i = 0; i < n; i++) {
      var x = lerp(-MX, K.W + MX, (i + hash(seed + i) * 0.9) / n), r = s * (0.6 + hash(seed + i * 3) * 0.9);
      for (var k = 0; k < 7; k++) { var px = x + (hash(seed + i * 7 + k) - 0.5) * r * 2.6, py = y - hash(seed + i * 5 + k * 3) * r * 0.62, pr = r * (0.42 + hash(k + i) * 0.4); puff(c, px, py, pr * 1.25, pr, topCol, 0.85); puff(c, px + pr * 0.16, py + pr * 0.5, pr * 1.3, pr * 0.85, botCol, 0.7); }
    }
    c.fillStyle = vgrad(c, y - s * 0.1, y + s * 1.1, [rgba(botCol, 0), rgba(botCol, 1)]); c.fillRect(-MX, y - s * 0.1, K.W + 2 * MX, H - y + MY + s);
  }
  set('clouds', function (c, K, o) { cloudRow(c, K, o.y || 560, o.s || 90, o.seed || 1, o.n || 9, o.top || mix(K.pal.haze, K.pal.light, 0.72), o.bot || mix(K.pal.haze, K.pal.stone, 0.35)); });
  set('stormclouds', function (c, K, o) { var y = o.y || 90, s = o.s || 150; for (var i = 0; i < 60; i++) { var x = hash(i * 3 + (o.seed || 1)) * (K.W + 300) - 150, r = s * (0.5 + hash(i) * 0.9); puff(c, x, y - hash(i * 7) * 190 + 40, r * 1.7, r, i % 3 ? K.pal.ink : mix(K.pal.ink, K.pal.haze, 0.5), 0.75); } });
  set('smoke', function (c, K, o) {      // rising columns of drawn, angular smoke, twelve drawings a second
    var x = X(K, o.x, 0.5), y = o.y || 520, n = o.n || 16, h = o.h || 420, w = o.w || 60, col = mix(o.col || K.pal.ink, K.pal.haze, 0.25 + (1 - K.d) * 0.3), lite = mix(col, K.pal.light, 0.22), dr = o.drift == null ? 130 : o.drift, T = twos(K.time), lx = K.light.x < x ? -1 : 1;
    for (var i = n - 1; i >= 0; i--) { var f = (i / n + T * (o.v || 0.06)) % 1, r = w * (0.4 + f * 1.5); lump(c, x + f * f * dr + Math.sin(i * 2.4 + T * 0.5) * w * 0.4 * f, y - f * h, r, col, lite, (o.a || 0.55) * 1.5 * Math.min(1, f * 6) * Math.pow(1 - f, 0.8), i + Math.floor(f * 9) * 0.31, lx); }
  }, { live: true });
  set('fire', function (c, K, o) {
    var x = X(K, o.x, 0.5), y = o.y || 560, s = o.s || 60, T = Math.floor(K.time * 12), i, k; glow(c, x, y - s * 0.5, s * 4, o.col || '#ff7a2a', 0.42 + 0.08 * hash(T));
    ['#b8301a', '#ff7a2a', '#ffd88a'].forEach(function (col, n) { var f = 1 - n * 0.28; c.fillStyle = col; c.beginPath(); c.moveTo(x - s * 0.62 * f, y); for (i = 0; i < 5; i++) { k = (i - 2) / 2; var tx = x + k * s * 0.5 * f + (hash(T + i * 3 + n) - 0.5) * s * 0.3, ty = y - s * f * (1.9 - Math.abs(k) * 1.0) * (0.75 + 0.5 * hash(T * 3 + i * 5 + n)); c.lineTo(tx, ty); c.lineTo(x + (k + 0.28) * s * 0.52 * f, y - s * f * 0.5); } c.lineTo(x + s * 0.62 * f, y); c.closePath(); c.fill(); });
  }, { live: true });
  set('birds', function (c, K, o) { var x = X(K, o.x, 0.3), y = o.y || 220, n = o.n || 6, s = o.s || 9; for (var i = 0; i < n; i++) { var bx = x + hash(i) * 200 + K.time * (o.v || 16) * (0.8 + hash(i * 3) * 0.4), by = y + hash(i * 5) * 90 + Math.sin(K.time + i) * 6, w = Math.sin(K.time * 6 + i * 2) * s * 0.5; c.strokeStyle = rgba(o.col || K.pal.ink, 0.8); c.lineWidth = 2; c.beginPath(); c.moveTo(bx - s, by - w); c.quadraticCurveTo(bx - s * 0.4, by - s * 0.4, bx, by); c.quadraticCurveTo(bx + s * 0.4, by - s * 0.4, bx + s, by - w); c.stroke(); } }, { live: true });
  set('lightning', function (c, K, o) {
    var per = o.per || 2.4, ph = (K.time + (o.off || 0)) % per, a = ph < 0.09 ? 1 : (ph > 0.15 && ph < 0.24 ? 0.7 : 0); if (!a) return;
    if (reduced()) a *= 0.35;
    var n = Math.floor((K.time + (o.off || 0)) / per), x = X(K, o.x, 0.6) + (hash(n) - 0.5) * 240, y = o.y0 || 40; glow(c, x, 200, 620, K.pal.light, 0.42 * a);
    c.strokeStyle = rgba('#ffffff', a); c.lineWidth = 3.4; c.beginPath(); c.moveTo(x, y); for (var i = 0; i < 9; i++) { x += (hash(n * 9 + i) - 0.5) * 78; y += ((o.y1 || 560) - (o.y0 || 40)) / 9; c.lineTo(x, y); } c.stroke();
  }, { live: true });
  set('haze', function (c, K, o) {       // a drifting bank of dust between two layers
    var y = o.y || 560, h = o.h || 90, col = o.col || K.pal.haze, a = o.a == null ? 0.5 : o.a, v = o.v == null ? 14 : o.v;
    for (var i = 0; i < 9; i++) { var w = K.W * 0.34, x = ((hash(i * 7 + y) * (K.W + 2 * w) + K.time * v * (0.6 + hash(i)) + 100 * (K.W + 2 * w)) % (K.W + 2 * w)) - w; puff(c, x, y + Math.sin(i * 2.1) * h * 0.3, w, h * (0.7 + hash(i * 3) * 0.6), col, a); }
  }, { live: true });
  set('glow', function (c, K, o) { var pu = o.pulse ? 0.75 + 0.25 * Math.sin(K.time * o.pulse) : 1; glow(c, X(K, o.x, 0.5), o.y || 300, o.r || 260, o.col || K.pal.light, (o.a == null ? 0.6 : o.a) * pu); }, { live: true });
  set('flash', function (c, K, o) { var a = clamp(1 - (K.time - (o.at || 0)) / (o.d || 0.5), 0, 1); if (K.time >= (o.at || 0) && a > 0) glow(c, X(K, o.x, 0.5), o.y || 360, o.r || 800, o.col || K.pal.light, a * (reduced() ? 0.4 : 1)); }, { live: true });
  set('fade', function (c, K, o) { var a = lerp(o.a0 || 0, o.a1 == null ? 1 : o.a1, smooth((K.time - (o.at || 0)) / (o.d || 1))); if (a > 0.003) { c.fillStyle = rgba(o.col || '#000000', a); c.fillRect(-MX * 2, -MY * 2, K.W + 4 * MX, H + 4 * MY); } }, { live: true });

  // ---- vehicles, crowds, wrecks
  set('rider', function (c, K, o) {       // our hero; s = wheel radius (total height ≈ 5 s). v: px/s, x moves from o.x
    var kk = kit(), s = o.s || 8, x = X(K, o.x, 0.33) + (o.v || 0) * K.time, y = (o.y || 600) + (o.vy || 0) * K.time, moving = o.v || o.spin, rot = o.rot || 0;
    if (!kk.heroBike) return;
    if (o.shadow !== false) { c.fillStyle = rgba(K.pal.ink, 0.42); var dir = K.light.x < x ? 1 : -1; c.beginPath(); c.ellipse(x + dir * s * 2.4, y + 1, s * 4.2, s * 0.32, 0, 0, TAU); c.fill(); }
    fig(c, K, [x - s * 4.2, y - s * 6, x + s * 4.2, y + s * (rot ? 4 : 0.6)], function (q) { q.translate(x, y); q.rotate(rot); if (o.flip) q.scale(-1, 1); kk.heroBike(q, 0, 0, s, { rider: o.rider !== false, spin: moving ? K.time * (o.spin || Math.abs(o.v) / s) : 0, scarfT: K.time * (o.wind || 0.8), fixed: o.fixed }); }, { ink: o.ink == null ? 0.45 : o.ink, haze: o.haze == null ? Math.max(K.d, 0.8) : o.haze, rim: Math.max(0.8, s * 0.1), shade: false });
    if (moving && o.dust !== 0) for (var i = 0; i < 9; i++) { var f = (i / 9 + K.time * 0.9) % 1; puff(c, x - (o.flip || (o.v || 0) < 0 ? -1 : 1) * (s * 2 + f * s * 9), y - f * s * 1.4, s * (0.5 + f * 2), s * (0.4 + f * 1.3), mix(K.pal.haze, K.pal.light, 0.3), 0.4 * (1 - f)); }
  }, { live: true });
  // the painted bosses of the game (boss-art.js) when they exist, else the figures of story.js.
  // k: metres → units of story.js, mx: mirror so that they face the rider on the left, fly: units above the ground, u / ds: the detail (metres) and its scale (px per metre)
  var REAL = {
    boss_pescatore: { k: 1.7, mx: 1, ph: 2, u: [1.0, 2.9], ds: 270 }, boss_rottame: { k: 1.25, ph: 3, u: [0.8, 4.2], ds: 220 }, boss_cavaliere: { k: 1.75, ph: 2, dir: 1, mx: 1, u: [0.1, 3.0], ds: 270 }, boss_tempesta: { k: 1.15, ph: 3, fly: 6.2, mx: 1, u: [0.5, 1.0], ds: 240 },
    boss_gigante: { k: 1.05, ph: 2, u: [0, 5.7], ds: 170 }, boss_corsaro: { k: 1.5, ph: 3, u: [4.1, 5.9], ds: 200 }, boss_treno: { k: 1.35, ph: 3, mx: 1, u: [5.4, 2.6], ds: 170 }, boss_elefante: { k: 1.35, ph: 2, u: [-2.9, 3.2], ds: 210 }, boss_regina: { k: 1.5, ph: 3, fly: 6.6, u: [0, 1.4], ds: 260 },
    boss_gabbiere: { k: 2.4, ph: 2, u: [-0.3, 7.0], ds: 200 }, boss_gladiatori: { k: 2.1, ph: 3, fly: 9, mx: 1, u: [1.2, 0.2], ds: 230 }, boss_ammiraglio: { k: 1.75, ph: 4, u: [-0.5, 7.1], ds: 200 }, boss_basilisco: { k: 2.0, ph: 2, u: [-4.2, 2.8], ds: 190 }, boss_nonna3000: { k: 2.45, ph: 3, u: [0, 5.9], ds: 200 }, boss_orologiaio: { k: 1.6, ph: 4, u: [0, 9.4], ds: 190 }, boss_aaron: { k: 1.6, ph: 2, u: [0, 2], ds: 240 }, boss_francesco: { k: 1.6, ph: 2, u: [0, 3], ds: 220 }
  };
  var ACT = {};
  function realBoss(type) { return !!(REAL[type] && RB.bossArt && RB.bossArt.covers && RB.bossArt.covers(type)); }
  function drawBoss(c, type, x, y, s, t, down, metres, form) {
    if (realBoss(type)) {
      var B = REAL[type], m = metres ? s : s * B.k, e = ACT[type] || (ACT[type] = { type: type, boss: true, x: 0, y: 0, dir: B.dir || -1, hpMax: 100, phases: B.ph, atk: null, def: {}, seq: 0, hasStone: true, strikes: 0, ball: { x: -5.4, y: 4.6 } });
      e.hp = down ? 24 : 100; e.phase = 1; e.st = down ? 'stun' : 'idle'; e.tm = 1; e.grounded = !!down; e.wheel = down ? 1 : t * 1.4; e.form = form || null; e.morph = form ? 1 : 0;
      c.save(); c.translate(x, y - (metres ? 0 : (B.fly || 0) * s * (down ? 0.45 : 1))); c.scale(m * (B.mx ? -1 : 1), -m); if (down) c.rotate(type === 'boss_treno' || type === 'boss_corsaro' ? 0.03 : 0.1);
      var V = { t: t + 3, ppm: m, dpr: 1, na: null, wu: 0, px: -11, py: 0, cue: 0 }; RB.bossArt.draw(c, e, V); if (type === 'boss_rottame' && RB.bossArt.ball) RB.bossArt.ball(c, e, V); c.restore(); return true;
    }
    var f = (kit().BOSS_DRAW || {})[type]; if (!f) return false; f(c, x, y, s, t, down); return true;
  }
  set('boss', function (c, K, o) {        // any boss from the game; big s → a colossus the frame cannot hold
    var real = realBoss(o.type), e = o.enter ? outC(K.time / o.enter) : 1, s = lerp(o.s || 30, o.s1 || o.s || 30, smooth(K.t)), x = X(K, o.x, 0.66) + (1 - e) * K.W * 0.7 + (o.v || 0) * K.time, y = (o.y || 600) + (o.vy || 0) * K.time, m = 0, B = REAL[o.type];
    if (o.u) { if (real) { s = B.ds * (o.zoom || 1); m = 1; x -= (B.mx ? -1 : 1) * B.u[0] * s; y += B.u[1] * s; } else { x -= o.u[0] * s; y -= o.u[1] * s; } }
    var bx = m || o.u ? [-MX, -MY, K.W + MX, H + MY] : (o.box ? [x + o.box[0] * s, y + o.box[1] * s, x + o.box[2] * s, y + o.box[3] * s] : [x - 17 * s, y - 24 * s, x + 17 * s, y + 3 * s]);
    fig(c, K, [Math.max(-MX, bx[0]), Math.max(-MY, bx[1]), Math.min(K.W + MX, bx[2]), Math.min(H + MY, bx[3])], function (q) { if (o.flip) { q.translate(2 * x, 0); q.scale(-1, 1); } drawBoss(q, o.type, x, y, s, o.still ? 1 : K.time * (o.speed || 1), !!o.down, m); }, { ink: o.ink == null ? 0.25 : o.ink, col: o.col, haze: o.haze == null ? K.d : o.haze, rim: o.rim == null ? Math.max(1.5, m ? 5 : s * 0.03) : o.rim, rimA: o.rimA, rimCol: o.rimCol, alpha: o.alpha, brush: real ? 0 : 1 });
  }, { live: true });
  set('kit', function (c, K, o) {         // any figure of the story kit by name: {fn:'buggy', x, y, s, a, b}
    var f = kit()[o.fn]; if (!f) return; var x = X(K, o.x, 0.5) + (o.v || 0) * K.time, y = o.y || 600, s = o.s || 14;
    fig(c, K, [x - 8 * s, y - 8 * s, x + 8 * s, y + s], function (q) { if (o.flip) { q.translate(2 * x, 0); q.scale(-1, 1); } f(q, x, y, s, o.a, o.still ? 0 : K.time, o.b); }, { ink: o.ink, haze: o.haze, rim: o.rim });
  }, { live: true });
  // a convoy of the four gangs in the dust; n vehicles crossing at v px/s
  set('convoy', function (c, K, o) {
    var kk = kit(), n = o.n || 6, y = o.y || 560, s = o.s || 7, v = o.v == null ? 34 : o.v, sp = o.gap || 150; if (!kk.buggy) return;
    var one = function (i) {
      var x = X(K, o.x, 0) + i * sp + hash(i * 3) * 40 + v * K.time, yy = y + hash(i * 7) * s * 1.2, g = kk.GANGS[i % 4], big = i % 3 === 1;
      fig(c, K, [x - 6 * s, yy - 7 * s, x + 6 * s, yy + s * 0.4], function (q) { if (v < 0) { q.translate(2 * x, 0); q.scale(-1, 1); } (big ? kk.truck : kk.buggy)(q, x, yy, s, g, K.time + i); }, { ink: o.ink == null ? 0.6 : o.ink, haze: K.d, rim: 1.2 });
      for (var k = 0; k < 7; k++) { var f = (k / 7 + K.time * 0.5 + i * 0.13) % 1; puff(c, x - (v < 0 ? -1 : 1) * (s * 2 + f * s * 16), yy - f * s * 4, s * (1.2 + f * 5), s * (0.9 + f * 3.4), mix(K.pal.haze, K.pal.light, 0.25), 0.42 * (1 - f)); }
    };
    for (var i = 0; i < n; i++) one(i);
  }, { live: true });
  // a stranded tanker, bow towards the viewer, bigger than the frame (the rider is an ant next to it)
  set('hull', function (c, K, o) {
    var x = X(K, o.x, 0.72), y = o.y || 610, s = o.s || 1, col = o.col || mix(K.pal.stone, '#6a2c1c', 0.6), i, a = mix(col, K.pal.light, 0.2), b = mix(col, K.pal.ink, 0.6);
    c.save(); c.translate(x, y); c.scale(s, s); c.rotate(o.tilt == null ? -0.05 : o.tilt);
    c.fillStyle = hgrad(c, -260, 500, [a, col, b]); c.beginPath(); c.moveTo(-300, -640); c.bezierCurveTo(-220, -420, -170, -200, -40, 40); c.lineTo(760, 60); c.lineTo(760, -620); c.lineTo(140, -590); c.closePath(); c.fill();
    c.fillStyle = b; c.beginPath(); c.moveTo(-300, -640); c.bezierCurveTo(-240, -420, -200, -190, -40, 40); c.bezierCurveTo(-120, -190, -160, -430, -240, -634); c.fill();
    for (i = 0; i < 11; i++) { c.strokeStyle = rgba(K.pal.ink, 0.26); c.lineWidth = 2; c.beginPath(); c.moveTo(-262 + i * 22, -590 + i * 54); c.lineTo(760, -560 + i * 56); c.stroke(); }
    for (i = 0; i < 14; i++) line(c, -140 + i * 66, -600 + hash(i) * 40, -110 + i * 66, 40, rgba(K.pal.ink, 0.16), 2);
    for (i = 0; i < 26; i++) { var rx = -140 + hash(i * 3) * 860, ry = -560 + hash(i * 5) * 420; c.fillStyle = vgrad(c, ry, ry + 160, [rgba('#8a3a18', 0.5), rgba('#8a3a18', 0)]); c.fillRect(rx, ry, 5 + hash(i) * 22, 60 + hash(i * 7) * 130); }
    ell(c, -100, -420, 26, 34, K.pal.ink, 0.3); line(c, -100, -400, -150, 60, b, 13); for (i = 0; i < 12; i++) ell(c, -104 - i * 4.2, -380 + i * 37, 11, 17, i % 2 ? b : mix(b, K.pal.light, 0.16), 0.1);
    c.restore();
  });
  set('cranes', function (c, K, o) {
    var n = o.n || 4, y = o.y || 560, s = o.s || 1;
    var one = function (i) {
      var x = X(K, o.x, 0.5) + i * (o.gap || 170) * s, h = (300 + hash(i * 3 + (o.seed || 0)) * 120) * s, col = mix(K.pal.stone, K.pal.ink, 0.72);
      [-1, 1].forEach(function (k) { line(c, x + k * 34 * s, y + 10, x + k * 18 * s, y - h, col, 7 * s); });
      for (var j = 0; j < 6; j++) line(c, x - 30 * s, y - h * j / 6, x + 28 * s, y - h * (j + 1) / 6, col, 3 * s);
      rect(c, x - 30 * s, y - h - 22 * s, 60 * s, 28 * s, col); line(c, x + 60 * s, y - h, x - 230 * s, y - h - 130 * s, col, 8 * s); line(c, x, y - h - 60 * s, x - 230 * s, y - h - 130 * s, col, 2.4 * s); line(c, x - 215 * s, y - h - 124 * s, x - 215 * s, y - h * 0.5, col, 1.8 * s); rect(c, x - 222 * s, y - h * 0.5, 14 * s, 18 * s, col);
    };
    for (var i = 0; i < n; i++) one(i);
  });
  // foreground: big dark shapes right at the lens
  set('fg', function (c, K, o) {
    var k = o.k || 'rock', W = K.W, col = o.col || K.pal.ink, side = o.side || -1, i;
    c.save(); if (side > 0) { c.translate(W, 0); c.scale(-1, 1); }
    if (k === 'rock') { c.fillStyle = col; c.beginPath(); c.moveTo(-MX, H + MY); c.lineTo(-MX, 430); c.bezierCurveTo(40, 430, 90, 520, 190, 560); c.bezierCurveTo(290, 600, 380, 660, W * 0.55, H + MY); c.fill(); }
    if (k === 'palm') { for (i = 0; i < 9; i++) { var a = -0.6 + i * 0.33; c.strokeStyle = col; c.lineWidth = 7; c.beginPath(); c.moveTo(-60, -40); var ex = -60 + Math.cos(a) * 440, ey = -40 + Math.sin(a) * 440 + 70; c.quadraticCurveTo(-60 + Math.cos(a) * 250, -120 + Math.sin(a) * 260, ex, ey); c.stroke(); for (var j = 2; j < 15; j++) { var f = j / 15, px = lerp(-60, ex, f), py = lerp(-40, ey, f) - Math.sin(f * PI) * 60; line(c, px, py, px + 20 - f * 40, py + 74 * (1 - f * 0.5), col, 4.5); } } }
    if (k === 'rail') { for (i = 0; i < 14; i++) rect(c, -MX + i * 150, 560, 15, 220, col); rect(c, -MX, 552, W + 2 * MX, 20, col); rect(c, -MX, 628, W + 2 * MX, 10, col); }
    if (k === 'chain') { for (i = 0; i < 9; i++) { c.save(); c.translate(120 + i * 7, -60 + i * 78); c.rotate(i % 2 ? 0.2 : 1.45); c.strokeStyle = col; c.lineWidth = 19; c.beginPath(); c.ellipse(0, 0, 56, 30, 0, 0, TAU); c.stroke(); c.restore(); } }
    if (k === 'frame') { rect(c, -MX, -MY, 260, H + 2 * MY, col); rect(c, W - 70, -MY, 300, H + 2 * MY, col); rect(c, -MX, -MY, W + 2 * MX, 160, col); }
    if (k === 'grass') { for (i = 0; i < 80; i++) { var gx = hash(i * 3) * W * 1.1 - 40, gh = 50 + hash(i * 7) * 150; c.strokeStyle = col; c.lineWidth = 3 + hash(i) * 3; c.beginPath(); c.moveTo(gx, H + MY); c.quadraticCurveTo(gx + 10, H - gh * 0.5, gx + 34 + hash(i) * 40, H - gh * (o.h || 0.9)); c.stroke(); } }
    if (k === 'arch') { c.fillStyle = col; c.beginPath(); c.moveTo(-MX, -MY); c.lineTo(W + MX, -MY); c.lineTo(W + MX, H + MY); c.lineTo(W * 0.86, H + MY); c.lineTo(W * 0.86, 330); c.bezierCurveTo(W * 0.84, 60, W * 0.16, 60, W * 0.14, 330); c.lineTo(W * 0.14, H + MY); c.lineTo(-MX, H + MY); c.closePath(); c.fill(); }
    if (k === 'cables') { for (i = 0; i < 5; i++) { c.strokeStyle = col; c.lineWidth = 5 + i * 2; c.beginPath(); c.moveTo(-MX, 60 + i * 26); c.quadraticCurveTo(W * 0.4, 190 + i * 40, W + MX, -40 + i * 30); c.stroke(); } }
    c.restore();
  });

  // ---- places of the story
  set('megaliths', function (c, K, o) {
    var y = o.y || 600, s = o.s || 1, x0 = X(K, o.x, 0.4), col = o.col || K.pal.stone, i;
    var st = function (x, w, h, k) { var a = mix(col, K.pal.light, 0.24), b = mix(col, K.pal.ink, 0.5); c.fillStyle = hgrad(c, x, x + w, K.light.x < x ? [a, col, b] : [b, col, a]); c.beginPath(); c.moveTo(x, y + 30); c.lineTo(x + w * 0.05, y - h * 0.9); c.quadraticCurveTo(x + w * 0.14, y - h * 1.02, x + w * 0.5, y - h); c.quadraticCurveTo(x + w * 0.9, y - h * 0.98, x + w * 0.95, y - h * 0.86); c.lineTo(x + w, y + 30); c.fill(); for (var j = 0; j < 14; j++) ell(c, x + w * (0.15 + 0.7 * hash(k * 7 + j)), y - h * hash(k * 3 + j * 5) * 0.9, 2 + hash(j) * 6 * s, 1.5 + hash(j + k) * 4 * s, rgba(K.pal.ink, 0.22)); };
    for (i = 0; i < (o.n || 7); i++) st(x0 + i * 118 * s, (92 + hash(i) * 30) * s, (150 + hash(i * 3 + 1) * 130) * s, i);
    if (o.door) { var dx = X(K, o.door, 0.5); st(dx - 150 * s, 74 * s, 390 * s, 31); st(dx + 80 * s, 74 * s, 390 * s, 32); c.save(); c.translate(0, -384 * s); c.fillStyle = vgrad(c, y - 70 * s, y + 10, [mix(col, K.pal.light, 0.3), mix(col, K.pal.ink, 0.35)]); c.beginPath(); c.moveTo(dx - 190 * s, y); c.lineTo(dx - 176 * s, y - 74 * s); c.lineTo(dx + 186 * s, y - 82 * s); c.lineTo(dx + 200 * s, y); c.fill(); c.restore(); }
  });
  set('scrap', function (c, K, o) {      // hills of scrap metal
    var y = o.y || 580, h = o.h || 160, seed = o.seed || 1, n = o.n || 5, i, j, cols = ['#7a4a30', '#5a5650', '#8a5a34', '#4a3a34'];
    for (i = 0; i < n; i++) {
      var x = lerp(-60, K.W + 60, (i + hash(seed + i) * 0.7) / n), hh = h * (0.5 + hash(seed + i * 3) * 0.7), w = hh * 1.9; poly(c, [x - w, y + 40, x - w * 0.4, y - hh * 0.72, x, y - hh, x + w * 0.35, y - hh * 0.6, x + w, y + 40], mix(K.pal.stone, K.pal.ink, 0.5));
      for (j = 0; j < 34; j++) { var f = hash(seed + i * 9 + j), px = x + (hash(i * 5 + j * 3) - 0.5) * 2 * w * (1 - f) * 0.9, py = y - hh * f * 0.95, ss = 7 + hash(j * 7 + i) * 26, col = mix(cols[(i + j) % 4], K.pal.stone, 0.3); c.save(); c.translate(px, py); c.rotate(hash(j + i) * 3); if (j % 7 === 0) ring(c, 0, 0, ss * 0.8, mix(col, K.pal.ink, 0.5), ss * 0.36); else { rect(c, -ss, -ss * 0.35, ss * 2, ss * 0.7, col); rect(c, -ss, -ss * 0.35, ss * 2, ss * 0.14, mix(col, K.pal.light, 0.45)); } c.restore(); }
    }
  });
  set('tunnel', function (c, K, o) {     // a rail tunnel seen along its axis; light at the end
    var W = K.W, vx = X(K, o.x, 0.6), vy = o.y || 330, i, f, n = 11;
    for (i = 0; i < n; i++) {
      f = 1 - i / n; var r = 40 + Math.pow(f, 2.1) * W * 0.86, t = i / n, col = mix(mix(K.pal.stone, K.pal.ink, 0.55), K.pal.haze, t * 0.75);
      c.fillStyle = i % 2 ? col : mix(col, K.pal.ink, 0.28); c.beginPath(); if (i === 0) c.rect(-MX, -MY, W + 2 * MX, H + 2 * MY); else { c.arc(vx, vy, r, PI, 0); c.lineTo(vx + r, vy + r * 0.62); c.lineTo(vx - r, vy + r * 0.62); c.closePath(); } c.fill();
      if (i && i < n - 1) { c.strokeStyle = rgba(K.pal.light, 0.05 + t * 0.16); c.lineWidth = 2; c.beginPath(); c.arc(vx, vy, r, PI, 0); c.stroke(); }
      if (i > 1 && i < n - 1 && i % 2) glow(c, vx - r * 0.72, vy - r * 0.42, r * 0.22, K.pal.light, 0.6);
    }
    glow(c, vx, vy, 210, K.pal.light, 0.75);
    var by = vy + 60; [-0.42, 0.42].forEach(function (k) { poly(c, [vx + k * 60 - 1, by - 24, vx + k * 60 + 1, by - 24, vx + k * W * 0.86 + 9, H + MY, vx + k * W * 0.86 - 9, H + MY], rgba(K.pal.light, 0.5)); });
    for (i = 0; i < 15; i++) { f = Math.pow(i / 15, 2.2); var yy = by - 20 + f * (H - by + 60), hw = 34 + f * W * 0.55; rect(c, vx - hw, yy, hw * 2, 2 + f * 20, rgba(K.pal.ink, 0.6)); }
  });
  set('ribs', function (c, K, o) {       // ancient bones: a rib cage like a cathedral
    var x = X(K, o.x, 0.5), y = o.y || 610, s = o.s || 1, col = o.col || mix('#d8c8a0', K.pal.stone, 0.3), i; line(c, x - 330 * s, y - 330 * s, x + 340 * s, y - 380 * s, mix(col, K.pal.ink, 0.3), 26 * s);
    var rib = function (bx, h, d, k) { c.strokeStyle = mix(col, K.pal.ink, d); c.lineWidth = (k ? 17 : 12) * s; c.lineCap = 'round'; c.beginPath(); c.moveTo(bx + (k ? 0 : 18 * s), y - 345 * s - i * 5 * s); c.bezierCurveTo(bx - 90 * s, y - h * 0.7, bx - 70 * s, y - 60 * s, bx + 30 * s, y + 20 * s); c.stroke(); };
    for (i = 0; i < 9; i++) { var bx = x - 310 * s + i * 78 * s, h = 330 * s * (0.8 + 0.3 * Math.sin(i / 8 * PI)); rib(bx, h, 0.45, 0); rib(bx, h, 0, 1); disc(c, bx, y - 348 * s - i * 5 * s, 20 * s, col); } c.lineCap = 'butt';
  });
  set('spirals', function (c, K, o) { var i, k, col = o.col || '#c8482a'; for (i = 0; i < 5; i++) { var x = K.W * (0.12 + i * 0.2), y = (o.y || 170) + hash(i * 3) * 60, r = 34 + hash(i) * 34, d = i % 2 ? 1 : -1; c.strokeStyle = rgba(col, 0.75); c.lineWidth = 9; c.beginPath(); for (k = 0; k < 70; k++) { var a = k * 0.21, q = r * k / 70; c.lineTo(x + Math.cos(a) * q * d, y + Math.sin(a) * q); } c.quadraticCurveTo(x + 60 * d, y + r, x + 90 * d, y + r + 60); c.stroke(); } });
  set('hangar', function (c, K, o) {     // inside the Arca: ribs of steel, catwalks, hanging chains
    var W = K.W, i, j, col = mix(K.pal.stone, K.pal.ink, 0.5);
    for (i = 0; i < 7; i++) { var x = (i + 0.3) * W / 6; c.fillStyle = hgrad(c, x - 26, x + 26, [mix(col, K.pal.light, 0.2), col, K.pal.ink]); c.beginPath(); c.moveTo(x - 26, H + MY); c.lineTo(x - 22, 260); c.quadraticCurveTo(x - 14, 60, x + 130, -MY); c.lineTo(x + 190, -MY); c.quadraticCurveTo(x + 30, 90, x + 24, 270); c.lineTo(x + 28, H + MY); c.fill(); for (j = 0; j < 12; j++) disc(c, x, 280 + j * 34, 3.4, rgba(K.pal.light, 0.35)); }
    [250, 420].forEach(function (y) { rect(c, -MX, y, W + 2 * MX, 13, mix(col, K.pal.ink, 0.3)); rect(c, -MX, y, W + 2 * MX, 3, rgba(K.pal.light, 0.35)); for (i = 0; i < 40; i++) line(c, i * 44 - 40, y, i * 44 - 40, y - 38, mix(col, K.pal.ink, 0.3), 2.4); line(c, -MX, y - 38, W + MX, y - 38, mix(col, K.pal.ink, 0.3), 3); });
    for (i = 0; i < 6; i++) { c.setLineDash([12, 7]); line(c, W * (0.08 + i * 0.17), -MY, W * (0.08 + i * 0.17) + 10, 180 + hash(i) * 180, K.pal.ink, 6); c.setLineDash([]); }
  });
  set('kitchen3000', function (c, K, o) { // tubes of grey powder, rows of identical plates
    var W = K.W, i, j, col = mix(K.pal.stone, K.pal.ink, 0.35); c.fillStyle = vgrad(c, 0, H, [mix(col, K.pal.ink, 0.6), col]); c.fillRect(-MX, -MY, W + 2 * MX, H + 2 * MY);
    for (i = 0; i < 16; i++) { var x = i * W / 14 - 30, f = 0.3 + hash(i * 3) * 0.6; rr(c, x, 70, 44, 330, 22, mix(col, K.pal.ink, 0.45)); rr(c, x + 6, 390 - 300 * f, 32, 300 * f, 14, mix(['#8a9a98', '#6aa89a', '#a86a8a'][i % 3], K.pal.stone, 0.35)); rect(c, x + 9, 82, 5, 300, rgba(K.pal.light, 0.35)); }
    for (j = 0; j < 2; j++) { rect(c, -MX, 440 + j * 80, W + 2 * MX, 10, mix(col, K.pal.light, 0.3)); for (i = 0; i < 26; i++) { ell(c, i * W / 22, 434 + j * 80, 24, 7, mix(K.pal.light, col, 0.3)); ell(c, i * W / 22, 431 + j * 80, 12, 4, '#8a9a98'); } }
  });
  set('table', function (c, K, o) {      // the long table at Nonna's
    var y = o.y || 500, W = K.W, i, w = '#f0e4d0'; c.fillStyle = vgrad(c, y, H + 40, [mix(w, K.pal.light, 0.3), mix(w, K.pal.ink, 0.45)]); c.beginPath(); c.moveTo(W * 0.1, y); c.lineTo(W * 0.9, y); c.lineTo(W * 1.04, H + MY); c.lineTo(-W * 0.04, H + MY); c.fill();
    for (i = 0; i < 22; i++) poly(c, [W * (0.1 + i * 0.8 / 22), y, W * (0.1 + (i + 0.5) * 0.8 / 22), y, W * (-0.04 + (i + 0.5) * 1.08 / 22), H + MY, W * (-0.04 + i * 1.08 / 22), H + MY], rgba('#b8322a', i % 2 ? 0.2 : 0.06));
    for (i = 0; i < 7; i++) { var x = W * (0.17 + i * 0.11), yy = y + 34 + (i % 2) * 26; ell(c, x, yy, 42, 12, '#fffaf0'); ell(c, x, yy - 2, 28, 7, '#a8622a'); rr(c, x + 50, yy - 30, 13, 28, 4, rgba('#c83a2a', 0.75)); }
    rr(c, W * 0.44, y - 40, W * 0.12, 66, 14, '#8a2a1a'); ell(c, W * 0.5, y - 40, W * 0.06, 12, '#a8622a'); for (i = 0; i < 4; i++) { var cx = W * (0.24 + i * 0.17); rect(c, cx, y - 34, 6, 40, '#f4ecd8'); glow(c, cx + 3, y - 40, 90, '#ffd890', 0.8); ell(c, cx + 3, y - 42, 4, 9, '#fff4d0'); }
  });
  set('waiter', function (c, K, o) {     // the robot waiter of the year 3000: one wheel, a bow tie, endless politeness
    var x = X(K, o.x, 0.62), y = o.y || 640, s = o.s || 1, t = K.time, b = Math.sin(t * 2) * 6, w = '#dfeef0', d = '#3a5058', pk = K.pal.accent;
    fig(c, K, [x - 270 * s, y - 560 * s, x + 220 * s, y + 20 * s], function (q) {
      q.translate(x, y); q.scale(s, s); q.rotate(Math.sin(t * 1.3) * 0.02); disc(q, 0, -46, 46, d); ring(q, 0, -46, 34, w, 7); for (var i = 0; i < 6; i++) line(q, 0, -46, Math.cos(t * 2 + i * TAU / 6) * 34, -46 + Math.sin(t * 2 + i * TAU / 6) * 34, w, 4); rect(q, -12, -170, 24, 110, d); q.translate(0, b);
      rr(q, -82, -372, 164, 214, 54, hgrad(q, -82, 82, [w, '#a8c0c4', d])); poly(q, [-82, -330, -8, -330, -30, -170, -70, -190], d); poly(q, [82, -330, 8, -330, 30, -170, 70, -190], '#24363c'); poly(q, [0, -342, -34, -362, -34, -322], pk); poly(q, [0, -342, 34, -362, 34, -322], pk);
      rect(q, -13, -400, 26, 34, d); rr(q, -78, -506, 156, 112, 46, hgrad(q, -78, 78, [w, '#b8ccd0', d])); rr(q, -64, -484, 128, 62, 26, '#0a1a1e'); var bl = (t * 0.4) % 1 < 0.04; [-28, 28].forEach(function (e) { ell(q, e, -454, 12, bl ? 2 : 15, '#7affe8'); }); rect(q, -14, -432, 28, 4, '#7affe8'); line(q, 0, -506, 0, -536, d, 5); disc(q, 0, -540, 8, pk);
      line(q, -76, -320, -170, -300, d, 22); line(q, -170, -300, -186, -388, w, 18); ell(q, -186, -396, 76, 12, '#e8f4f4'); ell(q, -186, -402, 40, 9, '#8a9a98'); poly(q, [-214, -404, -158, -404, -186, -430], '#9aaaa6'); line(q, 76, -320, 116, -230, d, 22); poly(q, [98, -240, 140, -240, 134, -160, 104, -160], '#ffffff');
    }, { ink: 0.05, haze: 1, rim: 3 });
  }, { live: true });
  set('core', function (c, K, o) {       // the heart of the Arca on the sea floor; it cracks at o.at
    var x = X(K, o.x, 0.6), y = o.y || 360, r = o.r || 150, t = K.time - (o.at == null ? 99 : o.at), p = 0.6 + 0.4 * Math.sin(K.time * 2.2), k = clamp(t * 3, 0, 1), i, j; glow(c, x, y, r * (3 + k * 2), '#ff6a30', 0.4 * p + k * 0.4); disc(c, x, y, r, '#3a1612');
    var g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 4, x, y, r * 0.94); g.addColorStop(0, '#ffb070'); g.addColorStop(0.5, '#c23a1a'); g.addColorStop(1, '#4a120c'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 0.92, 0, TAU); c.fill();
    for (i = 0; i < 5; i++) { c.strokeStyle = '#1e0e0c'; c.lineWidth = r * 0.09; c.beginPath(); c.ellipse(x, y, r * Math.abs(Math.cos(i * 0.62)) + 2, r * 1.02, 0, 0, TAU); c.stroke(); } ring(c, x, y, r * 1.02, '#1e0e0c', r * 0.12);
    if (k > 0) { for (i = 0; i < 7; i++) { var a = i * 0.9 + 0.3, px = x, py = y; c.strokeStyle = '#fff0c8'; c.lineWidth = 7 * (1 - i * 0.05); c.beginPath(); c.moveTo(px, py); for (j = 1; j <= 5; j++) { a += (hash(i * 9 + j) - 0.5) * 0.9; px = x + Math.cos(a) * r * 0.24 * j * k; py = y + Math.sin(a) * r * 0.24 * j * k; c.lineTo(px, py); } c.stroke(); } glow(c, x, y, r * 4 * k, '#fff0c8', 0.35 * Math.max(0.3, 1 - t * 0.4)); }
  }, { live: true });
  set('bubbles', function (c, K, o) { for (var i = 0; i < (o.n || 30); i++) { var f = (hash(i * 3) + K.time * (0.05 + hash(i) * 0.1)) % 1; ring(c, hash(i * 7) * K.W + Math.sin(K.time * 2 + i) * 9, 720 - f * 760, 2 + hash(i * 5) * 9, rgba(K.pal.light, 0.4 * (1 - f)), 1.8); } }, { live: true });
  set('fireworks', function (c, K, o) {
    var n = o.n || 5, i, k; for (i = 0; i < n; i++) {
      var T = K.time + i * 0.63, per = 2.6, m = Math.floor(T / per), f = (T % per) / per, x = K.W * (0.12 + 0.76 * hash(i * 3 + m)), y = 150 + hash(i * 7 + m) * 170, col = ['#ffd27a', '#ff6a4a', '#7af0ff', '#b0ff8a', '#ffffff'][(i + m) % 5];
      if (f < 0.25) { line(c, x, 620 - (620 - y) * f / 0.25, x, 640 - (620 - y) * f / 0.25, rgba('#ffe8b0', 0.8), 2.5); continue; }
      var g = (f - 0.25) / 0.75, r = 170 * outC(g) * (0.7 + hash(i) * 0.5); glow(c, x, y, r * 1.5, col, 0.4 * (1 - g)); for (k = 0; k < 34; k++) { var a = k / 34 * TAU + i, q = r * (0.6 + 0.4 * hash(k + m)); disc(c, x + Math.cos(a) * q, y + Math.sin(a) * q + g * g * 60, 2.6 * (1 - g) + 0.5, rgba(col, 1 - g)); }
    }
  }, { live: true });

  // ---- clockwork
  function gear(c, x, y, r, n, rot, col, o) {
    o = o || {};
    var th = r * (o.tooth || 0.14), a = o.lite || lit(col, 0.18), b = o.dark || lit(col, -0.45), i;
    c.save(); c.translate(x, y); c.rotate(rot || 0);
    var body = function (f) { c.beginPath(); for (i = 0; i < n; i++) { var p = i / n * TAU, q = TAU / n; c.lineTo(Math.cos(p) * f, Math.sin(p) * f); c.lineTo(Math.cos(p + q * 0.22) * (f + th), Math.sin(p + q * 0.22) * (f + th)); c.lineTo(Math.cos(p + q * 0.5) * (f + th), Math.sin(p + q * 0.5) * (f + th)); c.lineTo(Math.cos(p + q * 0.7) * f, Math.sin(p + q * 0.7) * f); } c.closePath(); };
    var sp = o.sp || 6, holes = function () { for (i = 0; i < sp; i++) { var m = i / sp * TAU, w = TAU / sp * 0.34, r0 = r * 0.34, r1 = r * 0.76; c.moveTo(Math.cos(m - w * 0.7) * r0, Math.sin(m - w * 0.7) * r0); c.lineTo(Math.cos(m - w) * r1, Math.sin(m - w) * r1); c.arc(0, 0, r1, m - w, m + w); c.lineTo(Math.cos(m + w * 0.7) * r0, Math.sin(m + w * 0.7) * r0); c.closePath(); } };
    c.save(); c.translate(r * 0.02, r * 0.025); c.fillStyle = b; body(r); holes(); c.fill('evenodd'); c.restore();
    body(r); holes();
    var g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, a); g.addColorStop(0.5, col); g.addColorStop(1, b); c.fillStyle = g; c.fill('evenodd');
    ring(c, 0, 0, r * 0.88, rgba('#000000', 0.25), r * 0.02); ring(c, 0, 0, r * 0.8, rgba('#ffffff', 0.12), r * 0.014);
    disc(c, 0, 0, r * 0.2, b); disc(c, 0, 0, r * 0.15, a); rect(c, -r * 0.13, -r * 0.02, r * 0.26, r * 0.04, b);
    for (i = 0; i < sp; i++) disc(c, Math.cos((i + 0.5) / sp * TAU) * r * 0.27, Math.sin((i + 0.5) / sp * TAU) * r * 0.27, r * 0.022, b);
    c.restore();
  }
  var GS = {};      // cached gear sprites: turning a picture is much cheaper than turning a path
  function gearSpr(K, r, n, col, o) {
    var px = Math.min(900, Math.round(r * 2.4 * Math.min(1.6, K.res))), k = [px, n, col, o && o.sp].join('|');
    if (GS[k]) return GS[k];
    var cv = mkcv(px, px), c = cv.getContext('2d'), f = px / (r * 2.4); c.setTransform(f, 0, 0, f, px / 2, px / 2); gear(c, 0, 0, r, n, 0, col, o); paintOver(cv, { k: 0.7, dir: 0.8, seed: n, res: Math.max(0.35, f), edge: 1 });
    return (GS[k] = cv);
  }
  // gears: {list:[[x,y,r,teeth,dir,spokes,phase],…], v, col, stop:t, start:t, beat}
  set('gears', function (c, K, o) {
    var tt = o.stop != null ? (K.time < o.stop ? K.time : o.stop - 0.06 * Math.exp(-(K.time - o.stop) * 5) * Math.sin((K.time - o.stop) * 26)) : (o.start != null ? Math.max(0, K.time - o.start) * smooth((K.time - o.start) / 1.4) : K.time);
    (o.list || [[0.5, 360, 200, 18, 1]]).forEach(function (g, i) {
      var col = o.cols ? o.cols[i % o.cols.length] : (o.col || K.pal.stone), r = g[2], cv = gearSpr(K, r, g[3] || 16, mix(col, K.pal.haze, K.pal.hz * K.hazeK * Math.pow(1 - K.d, 1.2)), { sp: g[5] || 6 }), a = tt * (o.v || 0.5) * (g[4] || 1) * 180 / r + (g[6] || 0);
      if (o.beat) { var bt = Math.floor(tt * o.beat), fr = clamp((tt * o.beat - bt) * 5, 0, 1); a = (bt + outC(fr)) * TAU / (g[3] || 16) * (g[4] || 1); }
      if (!o.cols && arts('sets/ob_gear')) { c.save(); c.translate(X(K, g[0], 0.5), g[1]); glow(c, r * 0.05, r * 0.09, r * 1.3, '#000000', 0.45); RB.paint.drawArt(c, 'sets/ob_gear', 0, 0, { h: r * 2.24, rot: a, tint: mix(K.pal.haze, K.pal.stone, 0.3), tintA: 0.34 }); c.restore(); return; }
      c.save(); c.translate(X(K, g[0], 0.5), g[1]); c.rotate(a); c.drawImage(cv, -r * 1.2, -r * 1.2, r * 2.4, r * 2.4); c.restore();
    });
  }, { live: true });
  function clockFace(c, K, r, o) {
    o = o || {};
    var brass = o.brass || mix(K.pal.stone, K.pal.light, 0.25), dark = mix(brass, K.pal.ink, 0.7), face = o.face || mix(K.pal.light, brass, 0.3), i, a, N = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    var g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, lit(brass, 0.3)); g.addColorStop(0.5, brass); g.addColorStop(1, dark); disc(c, 0, 0, r, dark); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 0.985, 0, TAU); c.fill();
    ring(c, 0, 0, r * 0.9, rgba('#000000', 0.45), r * 0.02);
    var g2 = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r * 0.88); g2.addColorStop(0, lit(face, 0.2)); g2.addColorStop(0.7, face); g2.addColorStop(1, mix(face, dark, 0.55)); c.fillStyle = g2; c.beginPath(); c.arc(0, 0, r * 0.88, 0, TAU); c.fill();
    for (i = 0; i < 24; i++) { a = i / 24 * TAU; disc(c, Math.cos(a) * r * 0.942, Math.sin(a) * r * 0.942, r * 0.013, dark); }
    ring(c, 0, 0, r * 0.84, dark, r * 0.008); ring(c, 0, 0, r * 0.62, dark, r * 0.008);
    for (i = 0; i < 60; i++) { a = i / 60 * TAU; var k = i % 5 ? 0.81 : 0.785; line(c, Math.sin(a) * r * 0.84, -Math.cos(a) * r * 0.84, Math.sin(a) * r * k, -Math.cos(a) * r * k, dark, r * (i % 5 ? 0.005 : 0.013)); }
    c.fillStyle = dark; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 ' + Math.max(4, r * 0.15).toFixed(1) + 'px Georgia, serif';
    for (i = 0; i < 12; i++) { c.save(); c.rotate(i / 12 * TAU); c.fillText(N[i], 0, -r * 0.71); c.restore(); }
    for (i = 0; i < 8; i++) { c.save(); c.rotate(i / 8 * TAU); poly(c, [0, -r * 0.5, r * 0.05, -r * 0.2, 0, -r * 0.1, -r * 0.05, -r * 0.2], rgba(dark, 0.35)); c.restore(); }
    for (i = 0; i < 20; i++) { var q = hash(i * 3) * TAU, r2 = r * (0.3 + hash(i * 7) * 0.5); ell(c, Math.cos(q) * r2, Math.sin(q) * r2, r * 0.03 * hash(i), r * 0.05 * hash(i * 2), rgba('#7a3a18', 0.18)); }
    if (o.crack) {
      c.strokeStyle = K.pal.ink; c.lineWidth = r * 0.014; var cr = [[0, 0]], ca = -0.7;
      for (i = 1; i < 9; i++) { ca += (hash(i * 5) - 0.5) * 0.6; cr.push([Math.cos(ca) * r * 0.11 * i, Math.sin(ca) * r * 0.11 * i]); }
      c.beginPath(); cr.forEach(function (p, n) { if (n) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke(); c.lineWidth = r * 0.007;
      for (i = 2; i < 8; i++) { c.beginPath(); c.moveTo(cr[i][0], cr[i][1]); c.lineTo(cr[i][0] + (hash(i) - 0.5) * r * 0.5, cr[i][1] + (hash(i * 9) - 0.3) * r * 0.4); c.stroke(); }
    }
  }
  // painted pieces (art-src/special/*.js): true when all of them are there, else they start to load and the old drawing stays
  function arts() { var A = RB.paint, n = 0, i; if (!(A && A.art && A.drawArt && RB.artIndex)) return false; for (i = 0; i < arguments.length; i++) { var a = RB.artIndex[arguments[i]] ? A.art(arguments[i]) : null; if (a && a.ready) n++; } return n === arguments.length; }
  function hand(c, a, len, w, col, back) { c.save(); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(-w * 0.4, back || len * 0.18); c.lineTo(-w * 0.5, -len * 0.55); c.quadraticCurveTo(-w * 1.6, -len * 0.7, 0, -len); c.quadraticCurveTo(w * 1.6, -len * 0.7, w * 0.5, -len * 0.55); c.lineTo(w * 0.4, back || len * 0.18); c.closePath(); c.fill(); c.restore(); disc(c, 0, 0, w * 1.5, col); }
  // clock: {x,y,r,h (hour 0..12), v (hours per second), tick, dir, stop, crack, face, hand}
  set('clock', function (c, K, o) {
    if (arts('special/clk_dial', 'special/clk_h', 'special/clk_m')) {
      var R = o.r || 220, D = RB.paint.drawArt, k = R / 46 / 4.4, T0 = K.time, v0 = o.v == null ? 0.02 : o.v, amb = { tint: mix(K.pal.haze, K.pal.stone, 0.3), tintA: 0.28 }; if (o.stop != null && T0 > o.stop) T0 = o.stop - 0.05 * Math.exp(-(T0 - o.stop) * 6) * Math.sin((T0 - o.stop) * 30);
      var h0 = (o.h == null ? 10.1 : o.h) + T0 * v0; if (o.tick) h0 = (o.h || 0) + (Math.floor(T0 * o.tick) + outC(((T0 * o.tick) % 1) * 6)) / 60 * (o.dir || 1);
      c.save(); c.translate(X(K, o.x, 0.6), (o.y == null ? 330 : o.y)); if (o.rot) c.rotate(o.rot); if (o.sx) c.scale(o.sx, 1); if (o.shadow !== 0) glow(c, R * 0.06, R * 0.1, R * 1.35, '#000000', 0.6);
      D(c, 'special/clk_dial', 0, 0, { scale: k, tint: amb.tint, tintA: amb.tintA }); [[R * 0.014, R * 0.024, 0.3], [0, 0, 1]].forEach(function (z) { D(c, 'special/clk_h', z[0], z[1], { scale: k, rot: h0 / 12 * TAU, alpha: z[2] }); D(c, 'special/clk_m', z[0], z[1], { scale: k, rot: h0 * TAU, alpha: z[2] }); }); c.restore(); return;
    }
    var r = o.r || 220, key = ['ck', Math.round(r), K.pal.stone, o.crack, o.face, K.res.toFixed(2), K.d].join('|'), px = Math.min(1500, r * 2.04 * Math.min(1.5, K.res));
    if (!K.cache[key]) { var cv = mkcv(px, px), q = cv.getContext('2d'), f = px / (r * 2.04); q.setTransform(f, 0, 0, f, px / 2, px / 2); clockFace(q, K, r, o); paintOver(cv, { k: 0.22, dir: 0.8, seed: 7, res: Math.max(0.4, f) }); q.setTransform(f, 0, 0, f, px / 2, px / 2); q.globalCompositeOperation = 'source-atop'; hazeOver(q, K, K.d, -r * 1.1, -r * 1.1, r * 2.2, r * 2.2); K.cache[key] = cv; }
    var tm = K.time, v = o.v == null ? 0.02 : o.v; if (o.stop != null && tm > o.stop) tm = o.stop - 0.05 * Math.exp(-(tm - o.stop) * 6) * Math.sin((tm - o.stop) * 30);
    var hr = (o.h == null ? 10.1 : o.h) + tm * v; if (o.tick) { hr = (o.h || 0) + (Math.floor(tm * o.tick) + outC(((tm * o.tick) % 1) * 6)) / 60 * (o.dir || 1); }
    c.save(); c.translate(X(K, o.x, 0.6), (o.y == null ? 330 : o.y)); if (o.rot) c.rotate(o.rot); if (o.sx) c.scale(o.sx, 1);
    if (o.shadow !== 0) glow(c, r * 0.06, r * 0.1, r * 1.35, '#000000', 0.7);
    c.drawImage(K.cache[key], -r * 1.02, -r * 1.02, r * 2.04, r * 2.04);
    var hc = o.hand || K.pal.ink; c.save(); c.translate(r * 0.012, r * 0.02); hand(c, hr / 12 * TAU, r * 0.46, r * 0.045, 'rgba(0,0,0,0.3)'); hand(c, hr * TAU, r * 0.74, r * 0.032, 'rgba(0,0,0,0.3)'); c.restore();
    hand(c, hr / 12 * TAU, r * 0.46, r * 0.045, hc); hand(c, hr * TAU, r * 0.74, r * 0.032, hc); disc(c, 0, 0, r * 0.035, mix(K.pal.stone, K.pal.light, 0.5));
    if (o.glass !== 0) ell(c, -r * 0.25, -r * 0.34, r * 0.5, r * 0.28, 'rgba(255,255,255,0.1)', -0.6);
    c.restore();
  }, { live: true });
  function windKey(c, x, y, s, a, col) { var cs = Math.cos(a); if (Math.abs(cs) < 0.05) cs = 0.05; c.save(); c.translate(x, y); rect(c, -s * 0.09, 0, s * 0.18, s * 0.7, lit(col, -0.3)); c.scale(cs, 1); [-1, 1].forEach(function (k) { ring(c, k * s * 0.42, -s * 0.3, s * 0.32, lit(col, 0.12), s * 0.17); ring(c, k * s * 0.42, -s * 0.3, s * 0.37, rgba('#ffffff', 0.25), s * 0.03); }); rr(c, -s * 0.16, -s * 0.42, s * 0.32, s * 0.5, s * 0.08, col); c.restore(); }
  set('key', function (c, K, o) { var s = o.s || 200; windKey(c, X(K, o.x, 0.5), o.y || 360, s, K.time * (o.v == null ? 0.9 : o.v) + 0.5, o.col || mix(K.pal.stone, K.pal.light, 0.35)); }, { live: true });
  // wind-up knights (toys of both sides look alike)
  function automaton(c, x, y, s, t, o) {
    o = o || {};
    var dir = o.dir || 1, st = Math.sin(t * 7 + (o.ph || 0)), m = o.metal || '#9a8a6a', d = lit(m, -0.45), a = lit(m, 0.22), ac = o.acc || '#b8261e', i;
    c.save(); c.translate(x, y); c.scale(dir * s, s);
    windKey(c, -1.0, -2.75, 0.95, t * 3 + (o.ph || 0), o.key || '#c9a24a');
    line(c, -0.32, -1.5, -0.32 + st * 0.35, -0.12, d, 0.42); line(c, 0.32, -1.5, 0.32 - st * 0.35, -0.12, m, 0.42); rect(c, -0.6 + st * 0.35, -0.22, 0.7, 0.22, d); rect(c, 0.04 - st * 0.35, -0.22, 0.7, 0.22, m);
    c.fillStyle = m; c.beginPath(); c.moveTo(-0.78, -1.3); c.lineTo(-0.88, -2.9); c.quadraticCurveTo(0, -3.3, 0.88, -2.9); c.lineTo(0.78, -1.3); c.closePath(); c.fill(); rect(c, 0.3, -2.95, 0.5, 1.62, a); rect(c, -0.8, -1.62, 1.6, 0.2, d); poly(c, [-0.24, -2.9, 0.24, -2.9, 0.24, -1.65, 0, -1.4, -0.24, -1.65], ac);
    for (i = 0; i < 3; i++) { disc(c, -0.6, -2.6 + i * 0.4, 0.06, d); disc(c, 0.6, -2.6 + i * 0.4, 0.06, d); }
    rr(c, -0.56, -4.2, 1.12, 1.14, 0.4, m); rect(c, 0.1, -4.1, 0.4, 0.95, a); rect(c, -0.1, -3.76, 0.72, 0.15, '#0a0608'); disc(c, 0.4, -3.69, 0.07, o.eye || '#ffcf6a'); for (i = 0; i < 3; i++) rect(c, 0.08 + i * 0.17, -3.46, 0.07, 0.2, d); poly(c, [-0.1, -4.2, -0.75, -4.9 + st * 0.06, -0.9, -4.3, 0.1, -4.1], ac);
    line(c, 0.75, -2.7, 1.25, -2.0, a, 0.3);
    if (o.arm !== 'none') { line(c, 1.3, -0.2, 1.3, -5.4, '#4a3018', 0.13); poly(c, [1.12, -5.3, 1.48, -5.3, 1.3, -6.2], lit(m, 0.45)); if (o.flag) { c.fillStyle = ac; c.beginPath(); c.moveTo(1.26, -5.2); c.quadraticCurveTo(0.6, -5.4 + st * 0.12, -0.1, -5.05 + st * 0.2); c.lineTo(-0.1, -4.4 + st * 0.2); c.quadraticCurveTo(0.6, -4.5 - st * 0.1, 1.26, -4.3); c.fill(); } }
    c.restore();
  }
  set('army', function (c, K, o) {
    var n = o.n || 14, y = o.y || 560, s = o.s || 12, dir = o.dir || 1, x0 = X(K, o.x, 0), gap = o.gap || s * 3.2, tm = o.stop != null ? Math.min(K.time, o.stop) : K.time, rows = o.rows || 1;
    for (var r = rows - 1; r >= 0; r--) for (var i = 0; i < n; i++) {
      var x = x0 + i * gap + (r % 2) * gap * 0.5 + dir * tm * (o.v == null ? 12 : o.v), yy = y - r * s * 1.1; if (x < -MX || x > K.W + MX) continue;
      var hz = clamp((1 - K.d) * K.pal.hz + r * 0.1, 0, 0.92);
      automaton(c, x, yy, s * (1 - r * 0.07), o.still ? 0.3 : tm, { dir: dir, ph: i * 0.7 + r, metal: mix(o.metal || K.pal.stone, K.pal.haze, hz), acc: mix(o.acc || K.pal.accent, K.pal.haze, hz * 0.9), key: mix('#c9a24a', K.pal.haze, hz), flag: (i + r) % 5 === 0, eye: o.eye });
    }
  }, { live: true });
  set('automaton', function (c, K, o) { var x = X(K, o.x, 0.6), y = o.y || 640, s = o.s || 90; fig(c, K, [Math.max(-MX, x - 2.8 * s), Math.max(-MY, y - 6.6 * s), Math.min(K.W + MX, x + 2.6 * s), Math.min(H + MY, y + 0.3 * s)], function (q) { automaton(q, x, y, s, o.still ? 0.4 : K.time * (o.speed || 0.6), { dir: o.dir || -1, metal: o.metal || K.pal.stone, acc: o.acc || K.pal.accent, eye: o.eye, arm: o.arm }); }, { ink: o.ink == null ? 0.2 : o.ink, haze: o.haze, rim: o.rim == null ? 3.5 : o.rim }); }, { live: true });
  // sixteenth-century galleys: toys too (a key turns at every stern)
  set('fleet', function (c, K, o) {
    var n = o.n || 6, y = o.y || 520, s0 = o.s || 1;
    var one = function (i) {
      var s = s0 * (0.7 + hash(i * 3 + (o.seed || 1)) * 0.6), x = X(K, o.x, 0.02) + i * (o.gap || 190) * s0 + hash(i) * 60 + K.time * (o.v == null ? 5 : o.v), yy = y + hash(i * 5) * 26 * s0 + Math.sin(K.time * 0.9 + i) * 2.4 * s, f = clamp((1 - K.d) * K.pal.hz, 0, 0.93), hl = mix(mix('#4a2c18', K.pal.ink, 0.35), K.pal.haze, f), sa = mix(i % 2 ? '#d8c49a' : (o.acc || K.pal.accent), K.pal.haze, f);
      c.save(); c.translate(x, yy); c.scale(s, s);
      c.fillStyle = hl; c.beginPath(); c.moveTo(-86, -16); c.quadraticCurveTo(-60, 10, 0, 10); c.lineTo(62, 8); c.quadraticCurveTo(84, 0, 90, -30); c.lineTo(68, -30); c.lineTo(62, -14); c.lineTo(-50, -12); c.lineTo(-124, -20); c.closePath(); c.fill();
      for (var k = 0; k < 11; k++) line(c, -48 + k * 9, -4, -60 + k * 9 + Math.sin(K.time * 1.6 + i) * 6, 14, hl, 1.6);
      [[-22, 104], [28, 84]].forEach(function (m) { line(c, m[0], -10, m[0], -m[1], hl, 3); c.fillStyle = sa; c.beginPath(); c.moveTo(m[0] - 34, -20); c.quadraticCurveTo(m[0] - 2, -m[1] * 0.55, m[0] + 24, -m[1] - 22); c.quadraticCurveTo(m[0] + 34, -46, m[0] + 16, -18); c.closePath(); c.fill(); line(c, m[0] - 40, -14, m[0] + 28, -m[1] - 28, hl, 2.4); });
      windKey(c, 82, -52, 24, K.time * 2 + i, mix('#c9a24a', K.pal.haze, f));
      c.restore();
    };
    for (var i = 0; i < n; i++) one(i);
  }, { live: true });
  // Malta 3000: tapered towers with ribs of light, sky-bridges, hover traffic
  set('towers', function (c, K, o) {
    var n = o.n || 9, y = o.y || 640, seed = o.seed || 4, s = o.s || 1, i, j, col = o.col || K.pal.stone;
    for (i = 0; i < n; i++) {
      var x = X(K, o.x0, -0.05) + (i + hash(seed + i) * 0.7) / n * X(K, o.w, 1.1), h = (220 + hash(seed + i * 3) * 420) * s, w = (34 + hash(seed + i * 5) * 52) * s, a = mix(col, K.pal.light, 0.2), kind = hash(seed + i * 7), k = K.light.x < x ? 1 : -1;
      c.fillStyle = hgrad(c, x - w, x + w, k > 0 ? [a, col, mix(col, K.pal.ink, 0.6)] : [mix(col, K.pal.ink, 0.6), col, a]); c.beginPath(); c.moveTo(x - w, y + 60);
      if (kind < 0.4) { c.bezierCurveTo(x - w * 0.8, y - h * 0.5, x - w * 0.2, y - h * 0.8, x, y - h); c.bezierCurveTo(x + w * 0.2, y - h * 0.8, x + w * 0.8, y - h * 0.5, x + w, y + 60); }
      else if (kind < 0.7) { c.lineTo(x - w * 0.7, y - h * 0.86); c.quadraticCurveTo(x - w * 0.6, y - h, x, y - h); c.quadraticCurveTo(x + w * 0.6, y - h, x + w * 0.7, y - h * 0.86); c.lineTo(x + w, y + 60); }
      else { c.lineTo(x - w * 0.4, y - h * 0.6); c.bezierCurveTo(x - w * 1.8, y - h * 0.8, x - w * 1.2, y - h, x, y - h * 1.02); c.bezierCurveTo(x + w * 1.2, y - h, x + w * 1.8, y - h * 0.8, x + w * 0.4, y - h * 0.6); c.lineTo(x + w, y + 60); }
      c.closePath(); c.fill(); c.save(); c.clip();
      for (j = 0; j < h / 13; j++) if (hash(seed + i * 11 + j) > 0.35) rect(c, x - w * 1.8, y - h + 20 + j * 13, w * 3.6 * (0.3 + 0.7 * hash(i + j * 3)), 2.2, rgba(hash(j * 7 + i) > 0.86 ? K.pal.accent : K.pal.light, 0.2 + 0.45 * hash(j + i * 5)));
      c.restore(); line(c, x, y - h, x, y - h - 60 * s, mix(col, K.pal.ink, 0.4), 2.5); disc(c, x, y - h - 60 * s, 3, K.pal.accent); glow(c, x, y - h - 60 * s, 22, K.pal.accent, 0.8);
      if (i % 3 === 1) { rect(c, x, y - h * 0.5, 190 * s, 9 * s, mix(col, K.pal.ink, 0.3)); rect(c, x, y - h * 0.5, 190 * s, 2, rgba(K.pal.light, 0.8)); }
    }
  });
  set('traffic', function (c, K, o) { var n = o.n || 22; for (var i = 0; i < n; i++) { var ln = i % 4, y = (o.y || 280) + ln * (o.gap || 46) + Math.sin(i) * 5, d = ln % 2 ? 1 : -1, x = ((hash(i * 7) * (K.W + 200) + d * K.time * (60 + ln * 40) + 4000 * (K.W + 200)) % (K.W + 200)) - 100, s = (o.s || 1) * (0.6 + ln * 0.24); rect(c, x - 8 * s, y - 2 * s, 16 * s, 4 * s, rgba(K.pal.ink, 0.7)); rect(c, x + d * 8 * s, y - 1 * s, 3 * s, 2 * s, K.pal.light); puff(c, x + d * 12 * s, y, 13 * s, 4 * s, K.pal.light, 0.6); puff(c, x - d * 20 * s, y, 22 * s, 2.4 * s, d > 0 ? K.pal.accent : K.pal.light, 0.7); } }, { live: true });

  // ---- islands and the Arca
  function isle(c, K, x, y, s, seed, o) {
    var col = K.pal.stone, a = mix(col, K.pal.light, 0.25), b = mix(col, K.pal.ink, 0.55), i, w = 150;
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = vgrad(c, 0, 250, [col, b]); c.beginPath(); c.moveTo(-w, 0); for (i = 0; i <= 10; i++) { var f = i / 10; c.lineTo(lerp(-w, w, f), 8 + Math.sin(f * PI) * 170 * (0.7 + hash(seed + i) * 0.6)); } c.lineTo(w, 0); c.fill();
    for (i = 0; i < 9; i++) { var px = -120 + i * 28; poly(c, [px, 8, px + 15, 8, px + 9 + hash(i) * 8, 60 + hash(seed + i * 3) * 80], rgba(i % 2 ? K.pal.light : K.pal.ink, 0.14)); }
    for (i = 0; i < 4; i++) line(c, -100 + i * 60, 40 + Math.sin(i) * 20, -104 + i * 60, 130 + hash(i + seed) * 70, rgba(K.pal.ink, 0.6), 2.4);
    if (o && o.church) church(c, K, 6, 4, 0.52, {}); else for (i = 0; i < 6; i++) house(c, K, -w + 14 + i * 44, 4, 40, 40 + hash(seed + i * 5) * 56, seed + i, col, 0);
    ell(c, 0, 4, w + 4, 6, a);
    c.restore();
  }
  set('isles', function (c, K, o) { (o.list || [[0.2, 300, 0.7], [0.75, 220, 1.1]]).forEach(function (q, i) { isle(c, K, X(K, q[0], 0.5), q[1], q[2], (o.seed || 1) + i * 7, { church: q[3] }); }); });
  set('arca', function (c, K, o) { var f = kit().arcaShip; if (!f) return; var x = X(K, o.x, 0.6) + (o.v || 0) * K.time, y = (o.y || 220) + (o.vy || 0) * K.time, s = o.s || 1; fig(c, K, [Math.max(-MX, x - 640 * s), Math.max(-MY, y - 300 * s), Math.min(K.W + MX, x + 620 * s), Math.min(H + MY, y + 480 * s)], function (q) { f(q, x, y, s, K.time, { heart: o.heart, chains: o.chains, tilt: o.tilt || 0, col: o.col }); }, { ink: o.ink == null ? 0.45 : o.ink, haze: o.haze, rim: o.rim == null ? 2.5 : o.rim }); }, { live: true });

  // ---- close-ups (inserts). All sized for the full frame; x/y/s move them.
  function at(c, K, o, dx, dy, fn) { c.save(); c.translate(X(K, o.x, dx), o.y == null ? dy : o.y); c.scale(o.s || 1, o.s || 1); if (o.rot) c.rotate(o.rot); fn(); c.restore(); }
  function grip(c, K, o) {           // glove closing on the throttle
    var tw = o.twist === false ? 0 : smooth((K.time - (o.at || 0.5)) / 0.35), L = K.pal.light, D = K.pal.ink, gl = '#4a2e1e', i;
    c.fillStyle = vgrad(c, -46, 46, ['#6a6460', '#2a2628', '#0c0a0c']); c.fillRect(-900, -40, 840, 80); rect(c, -900, -36, 840, 5, rgba(L, 0.5));
    c.strokeStyle = '#c03028'; c.lineWidth = 8; c.beginPath(); c.moveTo(-900, 60); c.quadraticCurveTo(-340, 100, -80, 34); c.stroke(); c.strokeStyle = '#2a62b8'; c.beginPath(); c.moveTo(-900, 90); c.quadraticCurveTo(-320, 130, -90, 40); c.stroke();
    rr(c, -96, -70, 60, 140, 12, '#1a1618'); rect(c, -90, -64, 8, 128, rgba(L, 0.35));
    c.fillStyle = vgrad(c, -56, 56, ['#3a3436', '#161214', '#060506']); c.fillRect(-40, -54, 420, 108); for (i = 0; i < 16; i++) { var gy = -54 + ((i * 13 + tw * 26) % 108); rect(c, -40, gy, 420, 3, 'rgba(0,0,0,0.5)'); } rr(c, 368, -64, 34, 128, 10, '#0c0a0c');
    c.save(); c.translate(150, 0); c.rotate(-tw * 0.1);
    c.fillStyle = vgrad(c, -150, 40, [mix(gl, L, 0.3), gl, mix(gl, D, 0.5)]); c.beginPath(); c.moveTo(140, -70); c.bezierCurveTo(190, -150, 380, -230, 900, -340); c.lineTo(960, -90); c.bezierCurveTo(420, -20, 260, 30, 150, 60); c.closePath(); c.fill();
    c.save(); c.translate(280, -90); c.rotate(-0.3); rr(c, -26, -96, 52, 190, 14, mix(gl, D, 0.35)); c.restore();
    for (i = 0; i < 4; i++) { var fx = -96 + i * 62; c.fillStyle = vgrad(c, -84 - tw * 6, 74, [mix(gl, L, 0.42), gl, mix(gl, D, 0.7)]); c.beginPath(); c.moveTo(fx, 40); c.bezierCurveTo(fx - 8, -40, fx, -92 - tw * 8, fx + 32, -94 - tw * 8); c.bezierCurveTo(fx + 62, -92, fx + 64, -40, fx + 58, 44); c.bezierCurveTo(fx + 44, 76, fx + 12, 76, fx, 40); c.fill(); c.strokeStyle = rgba(D, 0.55); c.lineWidth = 3; c.beginPath(); c.moveTo(fx + 6, -22); c.quadraticCurveTo(fx + 30, -32, fx + 54, -22); c.stroke(); rr(c, fx + 10, -84 - tw * 8, 36, 22, 8, mix(gl, '#a8784a', 0.45)); }
    c.fillStyle = mix(gl, D, 0.3); c.beginPath(); c.moveTo(-120, 34); c.bezierCurveTo(-40, 20, 60, 40, 170, 20); c.lineTo(170, 70); c.bezierCurveTo(60, 96, -60, 90, -120, 66); c.fill();
    c.restore();
  }
  function reflect(c, K, what) {
    var B = kit().BOSS_DRAW || {}, L = K.pal.light, i;
    if (B[what] || realBoss(what)) { c.save(); c.globalAlpha = 0.9; drawBoss(c, what, 0, 86, 15, K.time, false); c.restore(); return; }
    if (what === 'clock') { disc(c, 0, -40, 74, rgba(L, 0.75)); c.save(); c.translate(0, -40); hand(c, 0.2, 40, 5, K.pal.ink); hand(c, K.time * 0.6, 62, 4, K.pal.ink); c.restore(); }
    if (what === 'fire') { for (i = 0; i < 7; i++) puff(c, -140 + i * 46, 60 - hash(i + Math.floor(K.time * 8)) * 60, 60, 90, i % 2 ? '#ff7a2a' : '#ffd27a', 0.7); }
    if (what === 'city') { for (i = 0; i < 16; i++) rect(c, -200 + i * 26, 60 - hash(i) * 90, 22, 120, rgba(K.pal.ink, 0.85)); }
  }
  function eye(c, K, o) {              // goggles, very close: the world is mirrored in the glass
    var L = K.pal.light, D = K.pal.ink, bl = Math.abs(((K.time * 0.37 + 0.55) % 1) - 0.5) < 0.016, i, sk = '#a87850';
    c.fillStyle = vgrad(c, -400, 400, [mix(sk, D, 0.62), mix(sk, D, 0.18), mix(sk, D, 0.7)]); c.fillRect(-1300, -560, 2600, 1120);
    c.fillStyle = vgrad(c, -460, -170, ['#1c2414', '#3c4a2c', '#161c10']); c.beginPath(); c.moveTo(-1300, -560); c.lineTo(1300, -560); c.lineTo(1300, -230); c.quadraticCurveTo(0, -300, -1300, -210); c.fill();
    rect(c, -1300, -70, 2600, 130, '#1a1210'); rect(c, -1300, -66, 2600, 5, rgba(L, 0.25));
    [-1, 1].forEach(function (k) {
      c.save(); c.translate(k * 300, 0);
      rr(c, -262, -190, 524, 380, 150, '#0c0808'); rr(c, -250, -178, 500, 356, 140, mix('#8a6a3a', L, 0.15)); rr(c, -236, -164, 472, 328, 128, '#1a1008');
      c.save(); c.beginPath(); c.ellipse(0, 0, 226, 154, 0, 0, TAU); c.clip();
      c.fillStyle = vgrad(c, -160, 160, [K.pal.sky[0], K.pal.sky[2], K.pal.sky[3]]); c.fillRect(-240, -170, 480, 340);
      ell(c, 0, 26, 150, bl ? 8 : 78, rgba('#f4e8d8', 0.22)); if (!bl) { var ix = k * -14 + (o.look || 0) * 30; disc(c, ix, 26, 66, rgba('#3a2412', 0.75)); disc(c, ix, 26, 30, rgba('#000000', 0.85)); }
      if (o.reflect) { c.save(); c.translate(0, 40); reflect(c, K, o.reflect); c.restore(); }
      glow(c, -60, -70, 200, L, 0.6); poly(c, [-200, -160, -90, -160, -190, 160, -300, 160], 'rgba(255,255,255,0.26)');
      c.restore();
      c.strokeStyle = rgba(L, 0.55); c.lineWidth = 4; c.beginPath(); c.ellipse(0, 0, 230, 158, 0, PI * 1.05, PI * 1.7); c.stroke();
      c.restore();
    });
    rr(c, -52, -40, 104, 60, 20, '#1a1008');
    for (i = 0; i < 26; i++) disc(c, (hash(i * 3) - 0.5) * 1500, 190 + hash(i * 5) * 220, 2 + hash(i) * 5, rgba(D, 0.35));
  }
  function tyre(c, K, o) {             // the front wheel, low, eating the ground
    var a = K.time * (o.v == null ? 7 : o.v), i, L = K.pal.light;
    disc(c, 0, 0, 330, '#0c0a0a'); for (i = 0; i < 46; i++) { c.save(); c.rotate(a + i / 46 * TAU); rr(c, -13, -346, 26, 34, 5, i % 2 ? '#191514' : '#241e1c'); c.restore(); }
    disc(c, 0, 0, 262, rgba(K.pal.haze, 0.55));
    ring(c, 0, 0, 268, '#8a8a88', 20); ring(c, 0, 0, 276, rgba(L, 0.35), 4); ring(c, 0, 0, 300, 'rgba(255,255,255,0.05)', 20);
    for (i = 0; i < 28; i++) { var q = a + i / 28 * TAU, z = i % 2 ? 0.16 : -0.16; line(c, Math.cos(q) * 34, Math.sin(q) * 34, Math.cos(q + z) * 260, Math.sin(q + z) * 260, rgba('#c8c4bc', 0.6), 2.6); }
    disc(c, 0, 0, 40, '#5a5654'); disc(c, 0, 0, 24, '#1a1818');
    line(c, 0, 0, -230, -640, '#5e6d34', 34); line(c, -14, -6, -244, -640, rgba(L, 0.3), 5);
    c.strokeStyle = '#0c0a0a'; c.lineWidth = 26; c.beginPath(); c.arc(0, 0, 376, PI * 1.12, PI * 1.92); c.stroke();
    c.save(); c.translate(262, -268); c.rotate(-0.8); rr(c, -110, -56, 220, 112, 14, '#141214'); rect(c, -100, -50, 200, 7, rgba(L, 0.4)); for (i = 0; i < 6; i++) rect(c, -80 + i * 28, -34, 8, 68, '#2c282a'); c.restore();
    if (o.spark !== 0) for (i = 0; i < 18; i++) { var f = (i / 18 + K.time * 1.6) % 1, r2 = hash(i * 3); c.fillStyle = rgba('#ffd890', 1 - f); c.fillRect(-60 - f * 420 * (0.5 + r2), 326 - Math.sin(f * PI) * 150 * r2, 9 * (1 - f) + 2, 3); }
  }
  function radio(c, K, o) {
    var L = K.pal.light, i, j, on = 0.6 + 0.4 * Math.sin(K.time * 9) * Math.sin(K.time * 5.3);
    line(c, 240, -170, 400, -520, '#8a8684', 8); rr(c, -330, -180, 660, 370, 34, '#2a1a12'); rr(c, -318, -170, 636, 346, 28, vgrad(c, -180, 190, [mix('#7a4a28', L, 0.2), '#6a3c20', '#2c160c']));
    disc(c, -170, 6, 128, '#120a08'); for (i = 0; i < 9; i++) for (j = 0; j < 9; j++) { var dx = (i - 4) * 25, dy = (j - 4) * 25; if (dx * dx + dy * dy < 12100) disc(c, -170 + dx, 6 + dy, 7, '#3a241a'); } ring(c, -170, 6, 128, rgba(L, 0.35), 5);
    rr(c, 10, -116, 264, 92, 10, '#0c0604'); glow(c, 142, -70, 210, '#ffb050', 0.5 * on); rr(c, 18, -108, 248, 76, 8, mix('#ffb050', '#ffe6b0', on)); for (i = 0; i < 22; i++) rect(c, 30 + i * 10.6, -96, 2, i % 5 ? 14 : 26, '#4a2410'); rect(c, 60 + 80 * (0.5 + 0.5 * Math.sin(K.time * 0.7)), -106, 4, 72, '#c8241c');
    [[78, 98], [206, 186]].forEach(function (k) { disc(c, k[0], 72, 46, '#1a0e0a'); disc(c, k[0], 72, 38, '#c9a468'); line(c, k[0], 72, k[1], 46, '#2a1810', 6); });
    rect(c, -300, -164, 600, 5, rgba(L, 0.45));
  }
  function pot(c, K, o) {
    var L = K.pal.light, i, f, st = o.food || '#8a4a1e';
    c.fillStyle = hgrad(c, -330, 330, [mix('#8a2a1a', L, 0.3), '#8a2a1a', '#2c0a08']); c.beginPath(); c.moveTo(-330, -40); c.lineTo(-300, 230); c.quadraticCurveTo(-290, 270, -240, 272); c.lineTo(240, 272); c.quadraticCurveTo(290, 270, 300, 230); c.lineTo(330, -40); c.fill();
    [-1, 1].forEach(function (k) { c.strokeStyle = '#3a1210'; c.lineWidth = 26; c.beginPath(); c.arc(k * 326, 60, 44, k > 0 ? -PI / 2 : PI / 2, k > 0 ? PI / 2 : PI * 1.5); c.stroke(); });
    ell(c, 0, -40, 340, 74, '#5a1c14'); ell(c, 0, -36, 316, 62, '#2a0e08'); c.save(); c.beginPath(); c.ellipse(0, -30, 310, 56, 0, 0, TAU); c.clip(); c.fillStyle = st; c.fillRect(-320, -90, 640, 130);
    for (i = 0; i < 30; i++) { var x = (hash(i * 3) - 0.5) * 560, y = -30 + (hash(i * 7) - 0.5) * 76, r = 12 + hash(i) * 20; ell(c, x + Math.sin(K.time * 0.6 + i) * 4, y, r * 1.3, r * 0.6, o.grey ? ['#8a9a98', '#9aaaa8', '#7a8a88'][i % 3] : ['#e0a83a', '#c8602a', '#6a8a2a', '#f0cc70', '#b03a1e'][i % 5]); ell(c, x - r * 0.3, y - r * 0.2, r * 0.5, r * 0.16, rgba(L, 0.5)); }
    for (i = 0; i < 9; i++) { f = (K.time * 0.8 + hash(i * 9)) % 1; ring(c, (hash(i * 13) - 0.5) * 480, -30 + (hash(i * 17) - 0.5) * 60, 14 * f, rgba(L, 0.5 * (1 - f)), 2.5); } c.restore();
    if (o.spoon !== false) line(c, 70 + Math.sin(K.time * 1.4) * 50, -34, 300 + Math.sin(K.time * 1.4) * 26, -330, '#6a4424', 24);
    for (i = 0; i < 16; i++) { f = (i / 16 + K.time * 0.16) % 1; puff(c, (hash(i * 5) - 0.5) * 380 + Math.sin(K.time + i) * 30, -60 - f * 380, 60 + f * 90, 50 + f * 90, o.steam || mix(L, '#ffffff', 0.4), 0.26 * Math.sin(f * PI)); }
  }
  function lever(c, K, o) {            // the one good brake lever and the broken stump of the other
    var L = K.pal.light;
    c.fillStyle = vgrad(c, -30, 30, ['#7a7674', '#2c282a', '#0c0a0c']); c.fillRect(-620, -26, 1240, 52); rect(c, -620, -22, 1240, 4, rgba(L, 0.5)); rr(c, -70, -48, 140, 96, 16, '#232023'); rr(c, -26, -110, 52, 100, 12, '#2c282a');
    [-1, 1].forEach(function (k) { c.fillStyle = vgrad(c, -44, 44, ['#38302e', '#151112', '#060505']); c.fillRect(k > 0 ? 330 : -900, -42, 570, 84); rr(c, k * 270 - 30, -40, 60, 80, 10, '#3a3638'); });
    c.lineCap = 'round'; c.strokeStyle = '#c8ccce'; c.lineWidth = 24; c.beginPath(); c.moveTo(-270, 24); c.quadraticCurveTo(-330, 110, -590, 118); c.stroke(); c.strokeStyle = rgba('#ffffff', 0.6); c.lineWidth = 5; c.beginPath(); c.moveTo(-276, 18); c.quadraticCurveTo(-334, 100, -590, 108); c.stroke();
    if (o.fixed) { c.strokeStyle = '#eef2f4'; c.lineWidth = 24; c.beginPath(); c.moveTo(270, 24); c.quadraticCurveTo(330, 110, 590, 118); c.stroke(); glow(c, 430, 90, 260, K.pal.accent, 0.35); }
    else { c.strokeStyle = '#8a4a2a'; c.lineWidth = 24; c.beginPath(); c.moveTo(270, 24); c.lineTo(306, 66); c.stroke(); poly(c, [292, 74, 322, 54, 330, 84, 312, 78, 306, 98], '#b0643a'); }
    c.lineCap = 'butt';
  }
  function giunto(c, K, o) {           // the Joint: heavy brass coupling with a glowing core
    var L = K.pal.light, p = 0.6 + 0.4 * Math.sin(K.time * 2.4), i, j; glow(c, 0, 0, 420, K.pal.accent, 0.3 * p);
    for (i = -1; i <= 1; i += 2) { c.fillStyle = vgrad(c, -90, 90, ['#f0c878', '#9a6a2a', '#2c1a0a']); c.fillRect(i > 0 ? 90 : -290, -86, 200, 172); for (j = 0; j < 6; j++) { c.fillStyle = vgrad(c, -98, 98, j % 2 ? ['#c89a50', '#7a5220', '#2a1808'] : ['#ffe0a0', '#c08a3c', '#4a2c10']); c.fillRect((i > 0 ? 104 : -276) + j * 31, -98, 18, 196); } }
    c.fillStyle = vgrad(c, -130, 130, [mix('#c8903c', L, 0.4), '#a8702c', '#3a200c']); c.fillRect(-104, -128, 208, 256); rr(c, -62, -70, 124, 140, 30, '#120806'); rr(c, -50, -58, 100, 116, 24, mix(K.pal.accent, '#ffffff', 0.4 * p)); glow(c, 0, 0, 170, K.pal.accent, 0.85 * p); for (i = 0; i < 4; i++) disc(c, (i % 2 ? 1 : -1) * 84, (i < 2 ? -1 : 1) * 104, 12, '#4a2c10');
  }
  function cup(c, K, o) {
    if (arts('special/cup')) { for (var j = 0; j < 10; j++) { var q = (j / 10 + K.time * 0.12) % 1; puff(c, Math.sin(j * 4 + K.time * 0.8) * 60, -110 - q * 320, 50 + q * 70, 60 + q * 80, K.pal.light, 0.22 * Math.sin(q * PI)); } RB.paint.drawArt(c, 'special/cup', 0, 30, { scale: 1.02, tint: K.pal.light, tintA: 0.06 }); return; }
    var L = K.pal.light, i; ell(c, 0, 150, 300, 46, '#c8bba4'); ell(c, 0, 142, 290, 42, '#efe6d6');
    c.strokeStyle = '#d8ccb8'; c.lineWidth = 24; c.beginPath(); c.arc(160, 10, 52, -1.3, 1.5); c.stroke();
    c.fillStyle = hgrad(c, -170, 170, ['#fffaf0', '#e4d8c4', '#8a7a68']); c.beginPath(); c.moveTo(-170, -60); c.quadraticCurveTo(-150, 130, -70, 140); c.lineTo(70, 140); c.quadraticCurveTo(150, 130, 170, -60); c.fill();
    ell(c, 0, -60, 172, 38, '#f4ecde'); ell(c, 0, -57, 156, 31, '#6a3a1c'); ell(c, -10, -57, 104, 19, '#d8a870'); ell(c, 14, -58, 44, 8, '#f6e2c0');
    for (i = 0; i < 12; i++) { var f = (i / 12 + K.time * 0.14) % 1; puff(c, Math.sin(i * 4 + K.time * 0.8) * 60, -80 - f * 320, 50 + f * 70, 60 + f * 80, L, 0.3 * Math.sin(f * PI)); }
  }
  var INS = { grip: [grip, 0.42, 400], eye: [eye, 0.5, 350], tyre: [tyre, 0.62, 330], radio: [radio, 0.6, 400], pot: [pot, 0.6, 390], lever: [lever, 0.5, 360], giunto: [giunto, 0.5, 360], cup: [cup, 0.6, 380] };
  set('insert', function (c, K, o) { var q = INS[o.k]; if (q) at(c, K, o, q[1], q[2], function () { q[0](c, K, o); }); }, { live: true });
  function insert(name, fn, dx, dy) { INS[name] = [fn, dx == null ? 0.5 : dx, dy == null ? 360 : dy]; }

  // ---- people seen from behind or in half profile, painted in planes. s = px per metre (height ≈ 1.75), o: {coat, hair, hat, hood, tall, wide, skirt, arm: 0..1 raised, sit, flip, scarf}
  function scarfOf(c, o, sh, t) { var S = o.scarf === 1 || o.scarf === true ? '#c0392b' : o.scarf, D = mix(S, '#1a1428', 0.45), E = mix(S, '#ffd0a0', 0.4), k, up = [], dn = [], y0 = -sh - 0.04;
    for (k = 0; k <= 7; k++) { var x = -0.08 - k * 0.075, y = y0 + 0.02 + k * 0.012 + Math.sin(t * 4.2 - k * 0.8) * k * 0.0065; up.push(x, y - 0.032 + k * 0.001); dn.unshift(x + (k === 7 ? 0.03 : 0), y + 0.034 + k * 0.003); }
    poly(c, up.concat(dn), S); for (k = 1; k < 7; k += 2) poly(c, [up[k * 2], up[k * 2 + 1] + 0.01, up[k * 2 + 2], up[k * 2 + 3] + 0.012, up[k * 2 + 2] + 0.01, up[k * 2 + 3] + 0.032], k % 4 === 1 ? E : D);
    poly(c, [-0.11, y0 - 0.045, -0.02, y0 - 0.01, 0.07, y0 - 0.02, 0.115, y0 - 0.055, 0.125, y0 + 0.03, 0.05, y0 + 0.085, -0.06, y0 + 0.08, -0.125, y0 + 0.02], S); poly(c, [0.03, y0 - 0.012, 0.115, y0 - 0.055, 0.125, y0 + 0.03, 0.05, y0 + 0.085, 0.02, y0 + 0.04], D); poly(c, [-0.105, y0 - 0.035, -0.02, y0, 0.03, y0 + 0.002, -0.02, y0 + 0.02, -0.11, y0 - 0.005], E); line(c, -0.09, y0 + 0.03, 0.05, y0 + 0.05, D, 0.01); }
  function person(c, x, y, s, t, o) {
    var co = o.coat || '#5a4a44', d = mix(co, '#1a1428', 0.45), l = mix(co, '#ffe2b0', 0.35), h = (o.tall || 1.75), w = (o.wide || 1), i, br = Math.sin(t * 1.6 + x) * 0.012, sk = o.skin || '#b98258', sit = o.sit ? 0.42 : 0;
    c.save(); c.translate(x, y); c.scale(o.flip ? -s : s, s); c.translate(0, sit);
    if (!o.sit) { poly(c, [-0.17 * w, -0.8, 0, -0.8, -0.03, 0, -0.2 * w, 0], '#241a20'); poly(c, [0.02, -0.8, 0.18 * w, -0.8, 0.2 * w, 0, 0.05, 0], '#32262a'); if (o.skirt) { poly(c, [-0.24 * w, -0.9, 0.24 * w, -0.9, 0.36 * w, -0.3, -0.34 * w, -0.28], co); poly(c, [0.06 * w, -0.9, 0.24 * w, -0.9, 0.36 * w, -0.3, 0.1 * w, -0.27], d); poly(c, [-0.2 * w, -0.9, -0.12 * w, -0.9, -0.2 * w, -0.28, -0.3 * w, -0.28], l); } }
    else { poly(c, [-0.2 * w, -0.72, 0.5, -0.66, 0.52, -0.44, -0.2 * w, -0.5], '#32262a'); poly(c, [0.36, -0.6, 0.52, -0.62, 0.5, -0.42, 0.34, -0.42], '#241a20'); }
    var sh = h * 0.8 + br, dd = mix(co, '#1a1428', 0.68), ll = mix(co, '#ffe2b0', 0.58), hem = -0.6;
    // coat: sloping shoulders, waist, belt, open collar, folds that hang from the belt
    var a = (o.arm || 0) * 2.3 + Math.sin(t * 2.2) * (o.arm ? 0.06 : 0.015), armOf = function (k, r) { c.save(); c.translate(k * 0.185 * w, -sh + 0.08); c.rotate(r); var A = k < 0 ? co : d, B = k < 0 ? l : mix(co, '#1a1428', 0.3), e = k * 0.055;
      poly(c, [-0.075, -0.03, 0.0, -0.06, 0.075, -0.02, 0.07 + e, 0.3, 0.05 + e * 1.1, 0.35, -0.055 + e, 0.34, -0.07 + e * 0.6, 0.16], A); poly(c, [-0.055 + e, 0.3, 0.065 + e, 0.29, 0.07 + e * 0.3, 0.5, 0.05 + e * 0.1, 0.57, -0.045 + e * 0.1, 0.57, -0.052 + e * 0.6, 0.44], A);
      poly(c, k < 0 ? [-0.07, -0.01, -0.02, -0.045, -0.025 + e, 0.2, -0.06 + e, 0.3] : [-0.06, 0.0, -0.02, -0.02, -0.01 + e, 0.26, -0.045 + e, 0.3], B); poly(c, [-0.05 + e, 0.3, 0.05 + e, 0.25, 0.035 + e, 0.33, -0.04 + e, 0.36], dd); poly(c, [0.01 + e, 0.34, 0.055 + e, 0.32, 0.045 + e * 0.3, 0.54, 0.015 + e * 0.2, 0.56], mix(A, '#1a1428', 0.35));
      poly(c, [-0.052 + e * 0.1, 0.515, 0.056 + e * 0.1, 0.51, 0.054 + e * 0.1, 0.565, -0.049 + e * 0.1, 0.575], dd); poly(c, [-0.036, 0.57, 0.034, 0.565, 0.044, 0.62, 0.026, 0.68, -0.006, 0.695, -0.034, 0.655], sk); poly(c, [0.008, 0.567, 0.034, 0.565, 0.044, 0.62, 0.026, 0.68, 0.006, 0.66], mix(sk, '#1a1428', 0.4)); line(c, 0.0, 0.64, -0.004, 0.69, mix(sk, '#1a1428', 0.6), 0.006); c.restore(); };
    armOf(1, -a);
    poly(c, [-0.055, -sh - 0.06, 0.055, -sh - 0.06, 0.15 * w, -sh - 0.015, 0.215 * w, -sh + 0.06, 0.2 * w, -sh + 0.26, 0.165 * w, -0.98, 0.205 * w, -0.8, 0.235 * w, hem, 0.08 * w, hem + 0.03, -0.06 * w, hem + 0.015, -0.225 * w, hem - 0.01, -0.205 * w, -0.8, -0.165 * w, -0.98, -0.2 * w, -sh + 0.26, -0.215 * w, -sh + 0.06, -0.15 * w, -sh - 0.015], co);
    poly(c, [-0.055, -sh - 0.06, -0.15 * w, -sh - 0.015, -0.215 * w, -sh + 0.06, -0.2 * w, -sh + 0.26, -0.165 * w, -0.98, -0.2 * w, -0.78, -0.12 * w, -0.82, -0.105 * w, -1.05, -0.13 * w, -sh + 0.2], l); poly(c, [-0.07, -sh - 0.05, -0.15 * w, -sh - 0.012, -0.2 * w, -sh + 0.05, -0.12 * w, -sh + 0.05], ll);
    poly(c, [0.055, -sh - 0.06, 0.15 * w, -sh - 0.015, 0.215 * w, -sh + 0.06, 0.2 * w, -sh + 0.26, 0.165 * w, -0.98, 0.235 * w, hem, 0.12 * w, hem + 0.02, 0.075 * w, -0.98, 0.1 * w, -sh + 0.22], d);
    poly(c, [-0.05, -sh - 0.05, 0.055, -sh - 0.05, 0.05, -sh + 0.1, 0.02, -sh + 0.2, -0.02, -sh + 0.1], mix(o.shirt || '#d8c8a8', '#1a1428', 0.25)); poly(c, [-0.06, -sh - 0.075, -0.1, -sh - 0.02, -0.075, -sh + 0.11, 0.02, -sh + 0.22, -0.02, -sh + 0.06], ll); poly(c, [0.06, -sh - 0.075, 0.105, -sh - 0.015, 0.1, -sh + 0.1, 0.02, -sh + 0.22, 0.05, -sh + 0.04], dd); line(c, 0.02, -sh + 0.22, 0.014, hem + 0.02, dd, 0.012);
    for (i = 0; i < 4; i++) ell(c, 0.043, -sh + 0.3 + i * 0.125, 0.011, 0.011, i % 2 ? '#c8a060' : '#e8c890'); for (i = 0; i < 6; i++) { var u = (-0.16 + i * 0.062) * w; poly(c, [u, -0.95, u + 0.012, -0.95, u * 1.28 + 0.026, hem - 0.03, u * 1.28 + 0.002, hem - 0.05], i < 2 ? d : dd); } poly(c, [-0.13 * w, -sh + 0.34, -0.06, -sh + 0.32, -0.065, -sh + 0.35, -0.128 * w, -sh + 0.37], d);
    poly(c, [-0.17 * w, -1.005, 0.17 * w, -1.0, 0.172 * w, -0.945, -0.17 * w, -0.95], '#3a2620'); poly(c, [-0.17 * w, -1.005, 0.0, -1.003, 0.0, -0.99, -0.17 * w, -0.992], '#8a6040'); poly(c, [-0.024, -1.015, 0.036, -1.015, 0.036, -0.935, -0.024, -0.935], '#d8a850'); poly(c, [-0.01, -0.997, 0.022, -0.997, 0.022, -0.953, -0.01, -0.953], '#3a2620');
    armOf(-1, o.both ? a : 0);
    var hy = -h + 0.12 + br; poly(c, [-0.05, hy + 0.08, 0.06, hy + 0.08, 0.07, -sh + 0.03, -0.06, -sh + 0.03], mix(sk, '#1a1428', 0.35)); ell(c, 0, hy, 0.115, 0.14, sk); poly(c, [0.02, hy - 0.13, 0.115, hy - 0.05, 0.11, hy + 0.08, 0.02, hy + 0.13], mix(sk, '#1a1428', 0.4));
    if (o.cast && s > 60 && !o.back) { var AA = actor(o.cast, { time: t, dt: o.dt }, o); if (AA) { AA.look(o.flip ? -0.4 : 0.4, 0); c.save(); c.scale(0.01, 0.01); if (o.flip) c.scale(-1, 1); var okk = AA.draw(c, 0, (hy + 0.01) * 100, 15.5, { turn: o.flip ? -0.62 : 0.62, light: o.lx || -1, neckTo: 1.9 }); c.restore(); if (okk) { if (o.scarf) scarfOf(c, o, sh, t); c.restore(); return; } } }
    if (s > 90 && !o.back) { var dk = '#241418', md = o.mood || 'calm', bl = Math.sin(t * 0.9 + x) > 0.985;
      poly(c, [-0.1, hy - 0.07, 0.02, hy - 0.07, 0.03, hy + 0.05, -0.02, hy + 0.12, -0.08, hy + 0.08], mix(sk, '#ffe2b0', 0.3)); poly(c, [0.03, hy - 0.035, 0.066, hy + 0.035, 0.02, hy + 0.042], mix(sk, '#ffe2b0', 0.42)); poly(c, [0.03, hy + 0.042, 0.066, hy + 0.035, 0.04, hy + 0.054], mix(sk, '#1a1428', 0.6));
      [[-0.025, 1], [0.08, 0.7]].forEach(function (e) { var ex = e[0], k = e[1]; poly(c, [ex - 0.028 * k, hy - 0.004, ex, hy - 0.022, ex + 0.028 * k, hy - 0.004, ex, hy + 0.008], bl ? mix(sk, '#1a1428', 0.4) : '#efe2cc'); if (!bl) ell(c, ex + 0.007 * k, hy - 0.007, 0.0115 * k, 0.0135, dk); line(c, ex - 0.032 * k, hy - 0.006, ex, hy - 0.024, dk, 0.008); line(c, ex, hy - 0.024, ex + 0.032 * k, hy - 0.006, dk, 0.008); line(c, ex - 0.034 * k, hy - 0.046 + (md === 'sad' ? 0.004 : 0), ex + 0.034 * k, hy - 0.046 - (md === 'sad' ? 0.018 * (ex < 0 ? 1 : -1) : 0.004), mix(o.hair || dk, dk, 0.4), 0.013); });
      c.strokeStyle = mix(sk, '#5a1a1a', 0.7); c.lineWidth = 0.011; c.beginPath(); c.moveTo(0.0, hy + 0.082 + (md === 'joy' ? -0.006 : md === 'sad' ? 0.008 : 0)); c.quadraticCurveTo(0.035, hy + (md === 'joy' ? 0.1 : md === 'sad' ? 0.072 : 0.085), 0.075, hy + 0.08 + (md === 'joy' ? -0.01 : md === 'sad' ? 0.01 : 0)); c.stroke(); if (md === 'joy') poly(c, [0.012, hy + 0.084, 0.062, hy + 0.081, 0.036, hy + 0.094], '#efe2cc');
      if (o.beard) { poly(c, [-0.1, hy + 0.03, -0.05, hy + 0.06, -0.01, hy + 0.066, 0.04, hy + 0.06, 0.1, hy + 0.04, 0.09, hy + 0.13, 0.03, hy + 0.2, -0.05, hy + 0.15], o.beard); poly(c, [0.03, hy + 0.07, 0.1, hy + 0.04, 0.09, hy + 0.13, 0.03, hy + 0.2], mix(o.beard, '#1a1428', 0.4)); line(c, 0.0, hy + 0.092, 0.06, hy + 0.09, dk, 0.01); }
      if (o.glasses) { [[-0.025, 0.034], [0.078, 0.026]].forEach(function (g) { c.strokeStyle = '#3a2418'; c.lineWidth = 0.009; c.beginPath(); c.ellipse(g[0], hy - 0.006, g[1], 0.034, 0, 0, TAU); c.stroke(); }); line(c, 0.009, hy - 0.01, 0.052, hy - 0.01, '#3a2418', 0.009); }
    }
    if (o.hood) { poly(c, [-0.17, hy + 0.16, -0.17, hy - 0.08, -0.07, hy - 0.21, 0.08, hy - 0.2, 0.17, hy - 0.06, 0.17, hy + 0.16], co); poly(c, [0.03, hy - 0.2, 0.08, hy - 0.2, 0.17, hy - 0.06, 0.17, hy + 0.16, 0.05, hy + 0.12], d); poly(c, [-0.16, hy + 0.02, -0.15, hy - 0.08, -0.06, hy - 0.19, -0.08, hy - 0.02], l); }
    else { var hc = o.hair || '#2a1a18'; poly(c, [-0.125, hy + 0.04, -0.13, hy - 0.08, -0.06, hy - 0.17, 0.06, hy - 0.17, 0.13, hy - 0.07, 0.12, hy + 0.06, 0.05, hy - 0.02, -0.06, hy - 0.04], hc); poly(c, [-0.12, hy - 0.06, -0.05, hy - 0.16, 0.0, hy - 0.16, -0.06, hy - 0.05], mix(hc, '#ffe2b0', 0.35)); if (o.bun) ell(c, 0.02, hy - 0.19, 0.07, 0.06, mix(hc, '#ffe2b0', 0.15)); }
    if (o.helm) { poly(c, [-0.135, hy - 0.02, -0.15, hy - 0.1, -0.09, hy - 0.2, 0.05, hy - 0.215, 0.135, hy - 0.13, 0.13, hy - 0.06], '#b0783e'); poly(c, [0.03, hy - 0.214, 0.05, hy - 0.215, 0.135, hy - 0.13, 0.13, hy - 0.06, 0.05, hy - 0.05], '#6a3a26'); poly(c, [-0.13, hy - 0.1, -0.08, hy - 0.185, -0.03, hy - 0.195, -0.07, hy - 0.1], '#e0a860'); poly(c, [-0.14, hy - 0.075, 0.135, hy - 0.1, 0.133, hy - 0.07, -0.138, hy - 0.045], '#1c1418'); [[-0.035, 0.05], [0.075, 0.042]].forEach(function (g) { poly(c, [g[0] - g[1], hy - 0.08, g[0] - 0.02, hy - 0.118, g[0] + 0.024, hy - 0.12, g[0] + g[1], hy - 0.086, g[0] + 0.022, hy - 0.052, g[0] - 0.024, hy - 0.048], '#a8783e'); poly(c, [g[0] - g[1] * 0.72, hy - 0.082, g[0] - 0.014, hy - 0.108, g[0] + 0.018, hy - 0.11, g[0] + g[1] * 0.72, hy - 0.086, g[0] + 0.015, hy - 0.062, g[0] - 0.018, hy - 0.058], '#e8c890'); }); poly(c, [-0.13, hy - 0.04, -0.105, hy - 0.04, -0.05, hy + 0.13, -0.075, hy + 0.12], '#1c1418'); }
    if (o.hat) { poly(c, [-0.2, hy - 0.06, 0.2, hy - 0.06, 0.18, hy - 0.1, -0.18, hy - 0.1], mix(o.hat, '#1a1428', 0.4)); poly(c, [-0.12, hy - 0.1, -0.1, hy - 0.24, 0.1, hy - 0.24, 0.12, hy - 0.1], o.hat); }
    if (o.scarf) scarfOf(c, o, sh, t);
    c.restore();
  }
  set('people', function (c, K, o) {       // {list:[{x, y, k, coat…}], s}: a group, rim-lit as one shape
    var L = o.list || [], s = o.s || 150; if (!L.length) return; var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    L.forEach(function (q) { var x = X(K, q.x, 0.5), y = q.y || o.y || 620, k = s * (q.k || 1); x0 = Math.min(x0, x - k); x1 = Math.max(x1, x + k + Math.abs(q.v || 0) * 8); y0 = Math.min(y0, y - k * 2.6); y1 = Math.max(y1, y + k * 0.6); });
    fig(c, K, [Math.max(-MX, x0), Math.max(-MY, y0), Math.min(K.W + MX, x1), Math.min(H + MY, y1)], function (q) { L.forEach(function (p) { p.dt = K.dt; p.lx = K.light.x < X(K, p.x, 0.5) ? -1 : 1; person(q, X(K, p.x, 0.5) + (p.v || 0) * K.time, p.y || o.y || 620, s * (p.k || 1), K.time + (p.ph || 0), p); }); }, { ink: o.ink == null ? 0.12 : o.ink, haze: o.haze, rim: o.rim == null ? Math.max(1.5, s * 0.016) : o.rim, rimA: o.rimA, brush: clamp(1.1 - s / 200, 0, 0.7) });
  }, { live: true });
  set('ferry', function (c, K, o) {        // Mila's ferry: white iron, rows of lit windows
    var x = X(K, o.x, 0.6) + (o.v || 0) * K.time, y = (o.y || 560) + Math.sin(K.time * 0.7) * 3, s = o.s || 1;
    fig(c, K, [Math.max(-MX, x - 420 * s), Math.max(-MY, y - 340 * s), Math.min(K.W + MX, x + 420 * s), Math.min(H + MY, y + 40 * s)], function (q) {
      q.translate(x, y); q.scale(s * (o.flip ? -1 : 1), s); var i, k;
      poly(q, [-390, -110, 330, -110, 400, -128, 352, 14, -350, 14], '#d8d2c4'); poly(q, [-390, -110, 330, -110, 400, -128, 392, -104, -384, -84], '#f4ecd8'); poly(q, [-372, -40, 370, -44, 352, 14, -350, 14], '#a8352a'); poly(q, [-364, -14, 361, -16, 352, 14, -350, 14], '#6a1e1e');
      [[-330, 250, '#e8e0d0'], [-290, 190, '#d8d0c0'], [-200, 120, '#e8e0d0']].forEach(function (d, n) { var yy = -110 - n * 54; poly(q, [d[0], yy, d[0] + 12, yy - 52, d[1] - 10, yy - 52, d[1], yy], d[2]); poly(q, [d[0] + (d[1] - d[0]) * 0.6, yy, d[0] + (d[1] - d[0]) * 0.6, yy - 52, d[1] - 10, yy - 52, d[1], yy], '#9a94a0'); for (i = 0; i < (d[1] - d[0]) / 26 - 1; i++) { k = hash(i * 3 + n * 11); poly(q, [d[0] + 16 + i * 26, yy - 38, d[0] + 31 + i * 26, yy - 38, d[0] + 31 + i * 26, yy - 18, d[0] + 16 + i * 26, yy - 18], k > 0.22 ? '#ffd890' : '#4a5068'); } });
      poly(q, [-150, -272, -90, -272, -78, -330, -138, -330], '#a8352a'); poly(q, [-110, -272, -90, -272, -78, -330, -98, -330], '#6a1e1e'); poly(q, [-142, -312, -80, -312, -78, -324, -140, -324], '#241a20'); line(q, 60, -270, 60, -322, '#5a5460', 4); line(q, 60, -318, 330, -112, '#5a5460', 1.6);
      for (i = 0; i < 22; i++) rect(q, -380 + i * 34, -124, 2.5, 14, '#8a8690'); for (i = 0; i < 12; i++) poly(q, [-340 + i * 62, -80, -336 + i * 62, -80, -338 + i * 62 + hash(i) * 10, -48], 'rgba(138,74,42,0.5)');
    }, { ink: o.ink == null ? 0.1 : o.ink, rim: 3, haze: o.haze });
    for (var i = 0; i < 5; i++) glow(c, x + (-240 + i * 120) * s, y - 150 * s, 90 * s, '#ffc870', 0.4 * K.d + 0.15);
  }, { live: true });
  set('lighthouse', function (c, K, o) {   // three flashes, a pause
    var x = X(K, o.x, 0.2), y = o.y || 560, s = o.s || 1, p = K.time % 3.4, on = p < 1.5 && p % 0.5 < 0.22 ? 1 : 0.12;
    c.save(); c.translate(x, y); c.scale(s, s); var st = mix(K.pal.stone, K.pal.haze, (1 - K.d) * 0.6), d = mix(st, K.pal.ink, 0.5); poly(c, [-34, 0, -20, -230, 20, -230, 34, 0], st); poly(c, [4, 0, 4, -230, 20, -230, 34, 0], d); poly(c, [-30, -60, 30, -60, 27, -100, -27, -100], mix('#a8352a', K.pal.haze, 0.3)); poly(c, [-30, -230, 30, -230, 30, -240, -30, -240], d); poly(c, [-18, -240, 18, -240, 18, -276, -18, -276], mix('#ffe0a0', d, 1 - on)); poly(c, [-24, -276, 0, -304, 24, -276], d);
    glow(c, 0, -258, 60 + 220 * on, '#ffe6b0', 0.4 + 0.6 * on); c.globalCompositeOperation = 'lighter'; c.fillStyle = rgba('#ffe6b0', 0.24 * on); c.beginPath(); c.moveTo(0, -258); c.lineTo(1500, -330); c.lineTo(1500, -120); c.closePath(); c.fill(); c.restore();
  }, { live: true });
  set('towerdoor', function (c, K, o) {    // a heavy door in the clock tower; open: 0..1 (opens slowly at o.at)
    var x = X(K, o.x, 0.6), y = o.y || 640, w = 150, h = 400, u = o.open == null ? 0 : o.open * smooth((K.time - (o.at || 1.2)) / 1.4), st = K.pal.stone, i, j;
    for (i = -1; i < 10; i++) for (j = 0; j < 13; j++) { var bx = i * 170 - (j % 2) * 85 - 60, by = j * 62 - 30; poly(c, [bx + 3, by + 3, bx + 166, by + 2, bx + 165, by + 58, bx + 4, by + 59], mix(mix(st, K.pal.ink, 0.45 + 0.2 * hash(i * 3 + j * 7)), K.pal.light, clamp(0.2 - Math.abs(bx - x + 200) / 4000, 0, 0.2))); }
    poly(c, [x - w - 34, y, x - w - 34, y - h + 30, x - w * 0.5, y - h - 70, x + w * 0.5, y - h - 70, x + w + 34, y - h + 30, x + w + 34, y], mix(st, K.pal.light, 0.12)); poly(c, [x - w, y, x - w, y - h + 40, x - w * 0.4, y - h - 30, x + w * 0.4, y - h - 30, x + w, y - h + 40, x + w, y], '#ffc478');
    var dx = u * w * 0.5; poly(c, [x - w + dx, y, x - w + dx, y - h + 40 + u * 20, x - w * 0.4 + dx, y - h - 30 + u * 20, x + w * 0.4, y - h - 30, x + w, y - h + 40, x + w, y], '#4a2e1e'); for (i = 0; i < 7; i++) line(c, x - w + dx + 20 + i * (2 * w - dx) / 7, y, x - w + dx + 20 + i * (2 * w - dx) / 7, y - h + 30, '#2a1812', 4); [0.25, 0.7].forEach(function (f) { rect(c, x - w + dx + 10, y - h * f, 2 * w - dx - 20, 16, '#241a20'); }); disc(c, x - w + dx + 34, y - 170, 11, '#c8a050');
    if (u > 0) { glow(c, x - w + dx * 0.5, y - 200, 420, '#ffb860', 0.7 * u); c.save(); c.globalCompositeOperation = 'lighter'; poly(c, [x - w, y, x - w + dx, y, x - w - 100, 740, x - w - 360, 740], rgba('#ffb860', 0.34 * u)); c.restore(); }
  }, { live: true });
  insert('ladle', function (c, K, o) {     // the ladle strikes the pot like a bell
    pot(c, K, { spoon: false }); var at0 = o.at || 0.5, u = clamp((K.time - at0) / 0.16, 0, 1), b = K.time > at0 + 0.16 ? Math.exp(-(K.time - at0 - 0.16) * 4) * 0.12 : 0, L = K.pal.light;
    c.save(); c.translate(420, -330); c.rotate(-0.55 + 0.5 * (1 - u * u) + b); if (arts('special/ladle')) { c.save(); c.translate(-62, 160); c.rotate(PI + 0.38); RB.paint.drawArt(c, 'special/ladle', 0, 0, { scale: 1.25 }); c.restore(); } else { line(c, 0, 0, -120, 300, '#8a8478', 22); line(c, -5, 0, -125, 300, mix('#c8c2b4', L, 0.4), 6); ell(c, -138, 330, 66, 44, '#6a645c', 0.3); ell(c, -144, 322, 50, 30, mix('#b8b2a4', L, 0.3), 0.3); } c.restore();
    for (var i = 0; i < 3; i++) { var f = (K.time - at0 - 0.16) * 0.7 - i * 0.16; if (f > 0 && f < 1) ring(c, 290, 0, 60 + f * 420, rgba(L, 0.5 * (1 - f)), 7 * (1 - f) + 1); }
  }, 0.44, 420);
  insert('plate', function (c, K, o) {     // the empty plate; beside it a flowerpot with a crack of green
    var i; ell(c, 14, 44, 330, 84, 'rgba(10,6,14,0.45)'); ell(c, 0, 20, 320, 88, '#b8a88e'); ell(c, 0, 8, 320, 86, '#f0e4cc'); ell(c, -26, 2, 262, 66, '#fff6e2'); ell(c, 10, 12, 214, 52, '#d8c8ae'); ell(c, 0, 16, 206, 47, '#efe2c8'); for (i = 0; i < 26; i++) { var a = i / 26 * TAU; ell(c, Math.cos(a) * 284, 8 + Math.sin(a) * 74, 9, 4, i % 2 ? '#2a62a8' : '#c8503a', a); }
    line(c, -420, 46, -372, -60, '#b8b4b0', 14); line(c, -424, 44, -378, -58, '#f4f0e8', 4);
    if (o.pot !== false) { var x = 480; poly(c, [x - 110, -130, x + 110, -130, x + 82, 70, x - 82, 70], '#b8623a'); poly(c, [x + 20, -130, x + 110, -130, x + 82, 70, x + 26, 70], '#6a3230'); poly(c, [x - 104, -128, x - 60, -128, x - 60, 66, x - 78, 66], '#e89a62'); poly(c, [x - 124, -166, x + 124, -166, x + 116, -122, x - 116, -122], '#c8703f'); poly(c, [x + 24, -166, x + 124, -166, x + 116, -122, x + 24, -122], '#7a3c34'); ell(c, x, -164, 112, 20, '#3a2418'); ell(c, x - 20, -166, 74, 11, '#5a3a24');
      if (o.sprout !== false) { var u = outC(clamp((K.time - (o.at || 1.6)) / 1.6, 0, 1)); poly(c, [x - 40, -166, x - 8, -171, x + 30, -164, x - 4, -161], '#160c08'); c.save(); c.translate(x - 4, -166); c.scale(1, u); poly(c, [-5, 0, 5, 0, 3, -26, -3, -26], '#6aa83a'); poly(c, [0, -24, -22, -40, -16, -22], '#9ad85a'); poly(c, [0, -24, 20, -46, 18, -24], '#5a9a34'); c.restore(); glow(c, x, -180, 130, '#c8ff8a', 0.35 * u); } }
  }, 0.4, 440);
  insert('screw', function (c, K, o) {     // Nonna's hand opens: the missing screw of the radio
    var L = K.pal.light, u = outC(clamp((K.time - 0.4) / 0.9, 0, 1)), sk = '#c88e66', i; poly(c, [-560, 330, -420, 60, -200, -10, 200, -20, 420, 60, 620, 340], '#e8dcc4'); poly(c, [100, -18, 200, -20, 420, 60, 620, 340, 260, 340], '#a89a98');
    poly(c, [-210, 320, -200, 130, -130, 60, 110, 50, 190, 120, 210, 320], sk); poly(c, [60, 54, 110, 50, 190, 120, 210, 320, 110, 320], mix(sk, '#2a2040', 0.45)); poly(c, [-190, 140, -126, 70, -40, 62, -80, 110, -150, 170], mix(sk, L, 0.45));
    for (i = 0; i < 4; i++) { var x = -140 + i * 72, up = i % 3 ? 20 : 0; c.save(); c.translate(x, 74); c.rotate((i - 1.5) * 0.12 * u); c.scale(1, 0.35 + 0.65 * u); poly(c, [-30, 0, 30, 0, 27, -120, 14, -150 - up, -16, -148 - up, -28, -120], i > 2 ? mix(sk, '#2a2040', 0.35) : sk); poly(c, [-28, 0, -10, 0, -12, -140, -26, -118], mix(sk, L, 0.4)); poly(c, [-26, -62, 26, -62, 25, -56, -26, -56], mix(sk, '#2a2040', 0.4)); c.restore(); }
    poly(c, [180, 130, 262, 60, 290, 74, 214, 220], mix(sk, '#2a2040', 0.3)); [[-120, 150, 60, 168], [-90, 200, 80, 190], [-60, 110, 30, 128]].forEach(function (p) { line(c, p[0], p[1], p[2], p[3], mix(sk, '#2a1430', 0.45), 4); });
    c.save(); c.translate(-10, 130); c.rotate(-0.5); poly(c, [-24, -16, 24, -16, 24, 4, -24, 4], '#e8dcb8'); poly(c, [4, -16, 24, -16, 24, 4, 4, 4], '#7a6e64'); rect(c, -14, -9, 28, 5, '#241a20'); for (i = 0; i < 7; i++) poly(c, [-9, 4 + i * 11, 9, 7 + i * 11, 9, 13 + i * 11, -9, 10 + i * 11], i % 2 ? '#8a7e74' : '#d8ccb0'); c.restore(); glow(c, -10, 140, 150, L, 0.3 * u);
  }, 0.52, 380);
  set('cable', function (c, K, o) {        // the broken cable on the sea floor: two torn ends, sparks; join: second at which the Joint closes the gap
    var x = X(K, o.x, 0.56), y = o.y || 430, i, f, j = o.join != null ? smooth((K.time - o.join) / 0.5) : 0, g = 150 * (1 - j), T = Math.floor(K.time * 12), col = ['#1a1218', '#3a2c30', '#6a5a50'];
    [-1, 1].forEach(function (k) { c.save(); c.translate(x + k * (g / 2 + 10), y); c.scale(k, 1); for (i = 0; i < 3; i++) { var oy = i === 2 ? -24 : 0; c.strokeStyle = mix(col[i], K.pal.haze, 0.2); c.lineWidth = [96, 74, 20][i]; c.beginPath(); c.moveTo(0, oy); c.bezierCurveTo(180, oy + 6, 420, 130 + oy, 1000, 150 + oy); c.stroke(); } for (i = 0; i < 9; i++) poly(c, [30 + i * 66, -46 + i * i * 1.4, 40 + i * 66, -46 + i * i * 1.4, 46 + i * 66, 48 + i * i * 1.4, 34 + i * 66, 48 + i * i * 1.4], '#120c10'); if (j < 1) for (i = 0; i < 7; i++) line(c, 4, -36 + i * 12, -30 - hash(i) * 46 * (1 - j), -44 + i * 15 + Math.sin(K.time * 3 + i) * 5, i % 2 ? '#e89a4a' : '#a85a2a', 6); c.restore(); });
    if (!(o.dead && K.time > o.dead)) { glow(c, x, y, 320, K.pal.accent, 0.35 + 0.35 * hash(T)); for (i = 0; i < 5; i++) { c.strokeStyle = i % 2 ? '#ffffff' : K.pal.accent; c.lineWidth = 3 + hash(T + i) * 3; c.beginPath(); c.moveTo(x - g / 2, y - 30 + i * 14); for (f = 1; f < 5; f++) c.lineTo(x - g / 2 + g * f / 5, y - 40 + i * 16 + (hash(T * 3 + i * 7 + f) - 0.5) * 80); c.lineTo(x + g / 2, y - 30 + i * 14); c.stroke(); } }
    if (j > 0) { poly(c, [x - 120 * j, y - 66, x + 120 * j, y - 66, x + 120 * j, y + 66, x - 120 * j, y + 66], '#b8833c'); poly(c, [x - 110 * j, y - 60, x + 40 * j, y - 60, x + 20 * j, y - 40, x - 110 * j, y - 34], '#ffe0a0'); poly(c, [x + 40 * j, y - 60, x + 110 * j, y - 60, x + 110 * j, y + 60, x + 20 * j, y + 60], '#6a4020'); glow(c, x, y, 420, '#ffe6b0', 0.6 * j * (o.rust ? 0.3 : 1)); if (o.rust) { var ru = smooth(K.time / 0.8); for (i = 0; i < 16; i++) { f = 6 + hash(i * 3) * 20 * ru; ell(c, x + 30 + (hash(i) - 0.5) * 120 * ru, y + (hash(i * 7) - 0.4) * 80 * ru, f, f * 0.6, rgba(i % 3 ? '#a8401a' : '#5a1c0e', 0.75)); } } }
  }, { live: true });
  set('tankers', function (c, K, o) {      // the tankers that never came: silhouettes on the horizon
    var y = o.y || 520; [[0.2, 0.7], [0.5, 1.1], [0.84, 0.8]].forEach(function (q) { var x = q[0] * K.W + K.time * 5, s = q[1] * (o.s || 1), col = mix(K.pal.ink, K.pal.haze, 0.35), j; poly(c, [x - 200 * s, y - 34 * s, x + 170 * s, y - 34 * s, x + 206 * s, y - 52 * s, x + 188 * s, y + 6, x - 190 * s, y + 6], col); poly(c, [x - 190 * s, y - 34 * s, x - 190 * s, y - 96 * s, x - 130 * s, y - 96 * s, x - 130 * s, y - 34 * s], col); poly(c, [x - 174 * s, y - 96 * s, x - 170 * s, y - 122 * s, x - 150 * s, y - 122 * s, x - 150 * s, y - 96 * s], col); for (j = 0; j < 7; j++) rect(c, x - 100 * s + j * 36 * s, y - 42 * s, 14 * s, 9 * s, col); poly(c, [x - 200 * s, y - 34 * s, x + 170 * s, y - 34 * s, x + 170 * s, y - 31 * s, x - 200 * s, y - 31 * s], rgba(K.pal.light, 0.5)); });
  }, { live: true });
  set('split', function (c, K, o) {        // the ground tears open: a jagged gap with red light. at: when, w: final width
    var x = X(K, o.x, 0.55), y = o.y || 560, u = outC(clamp((K.time - (o.at || 1)) / (o.d || 0.7), 0, 1)), w = (o.w || 240) * u, i, P, q; if (u <= 0) return; P = [x - w * 0.5, y];
    for (i = 1; i < 7; i++) P.push(x - w * 0.5 * (1 - i / 8) + (hash(i) - 0.5) * 60, y + i * 40); for (i = 6; i > 0; i--) P.push(x + w * 0.5 * (1 - i / 8) + (hash(i + 9) - 0.5) * 60, y + i * 40); P.push(x + w * 0.5, y);
    poly(c, P, '#ff6a2a'); q = P.map(function (v, k) { return k % 2 ? v + 16 : x + (v - x) * 0.7; }); poly(c, q, '#ffd88a'); glow(c, x, y, 520, '#ff5a20', 0.75 * u); c.save(); c.globalCompositeOperation = 'lighter'; poly(c, [x - w * 0.4, y, x + w * 0.4, y, x + w * 1.6, -40, x - w * 1.6, -40], rgba('#ff5a20', 0.16 * u)); c.restore();
  }, { live: true });
  set('column', function (c, K, o) {       // a pillar of red fire through the island, drawn on twos
    var x = X(K, o.x, 0.55), y = o.y || 640, w = o.w || 110, T = Math.floor(K.time * 12), u = outC(clamp((K.time - (o.at || 0)) / 0.5, 0, 1)), top = lerp(y, -120, u), k, i; if (u <= 0) return;
    glow(c, x, (y + top) / 2, 620, '#ff4a1a', 0.6); ['#a8240f', '#ff5a20', '#ffc870', '#fff4d8'].forEach(function (col, n) { k = w * (1 - n * 0.25); c.fillStyle = col; c.beginPath(); c.moveTo(x - k * 1.4, y); for (i = 1; i <= 9; i++) c.lineTo(x - k * (0.8 + 0.5 * hash(T + i * 3 + n)), lerp(y, top, i / 9)); for (i = 9; i >= 1; i--) c.lineTo(x + k * (0.8 + 0.5 * hash(T * 2 + i * 5 + n)), lerp(y, top, i / 9)); c.lineTo(x + k * 1.4, y); c.closePath(); c.fill(); });
  }, { live: true });
  // a wall of dust: billows that climb out of the ground, lit from one side. x: where it begins (fraction), h: height, w: width
  set('sandwall', function (c, K, o) {
    var y = o.y || 590, h = o.h || 620, x0 = X(K, o.x, 0.3), w = X(K, o.w, 0.95), sd = o.seed || 1, k = K.light.x < x0 + w / 2 ? -1 : 1, dk = mix(K.pal.stone, K.pal.ink, 0.62), md = mix(K.pal.stone, K.pal.haze, 0.35), li = mix(K.pal.haze, K.pal.light, 0.4), n = o.n || 7, i, j, m, p, a, g;
    g = c.createLinearGradient(x0 - 200, 0, x0 + w * 0.5, 0); g.addColorStop(0, rgba(dk, 0)); g.addColorStop(1, rgba(dk, 0.9)); c.fillStyle = g; c.fillRect(x0 - 200, -MY, w + 400 + MX, y + MY);
    for (i = 0; i < n; i++) {          // columns, the far ones first
      var f = i / (n - 1 || 1), bx = x0 + w * (0.06 + ((i * 0.37) % 1) * 0.94), hh = h * (0.45 + 0.6 * ((bx - x0) / w)) * (0.8 + hash(sd + i) * 0.4), r0 = 46 + hash(sd + i * 3) * 40, bend = (hash(sd + i * 5) - 0.3) * 260;
      for (j = 0; j < 26; j++) {
        a = j / 25; var q = bx + bend * a * a + Math.sin(a * 5 + i) * 22, yy = y - a * hh, r = r0 * (0.75 + a * 1.25) * (0.7 + 0.6 * hash(sd + i * 11 + j));
        for (m = 0; m < 3; m++) { c.fillStyle = [dk, mix(md, dk, 0.35 * a + 0.2 * (1 - f)), mix(li, md, 0.3 + 0.5 * a)][m]; var r1 = r * [1, 0.76, 0.42][m], ox = k * r * [0, 0.24, 0.52][m], oy = -r * [0, 0.14, 0.3][m]; c.globalAlpha = m === 2 ? 0.55 : 0.8; c.beginPath(); for (p = 0; p < 11; p++) { var v = r1 * (0.8 + 0.34 * hash(sd + i * 7 + j * 3 + p)); c.lineTo(q + ox + Math.cos(p / 11 * TAU) * v, yy + oy + Math.sin(p / 11 * TAU) * v * 0.82); } c.fill(); }
      }
    }
    for (i = 0; i < 34; i++) { var fx = x0 - 60 + (i / 34) * (w + 120), fr = 26 + hash(sd + i * 9) * 52; for (m = 0; m < 3; m++) { c.globalAlpha = 0.9; ell(c, fx + k * fr * [0, 0.2, 0.44][m], y - fr * [0.3, 0.42, 0.62][m], fr * [1.2, 0.95, 0.5][m], fr * [0.8, 0.62, 0.34][m], [dk, md, li][m]); } }
    c.globalAlpha = 1;
  });
  set('tracks', function (c, K, o) {       // seen from straight above: sand ripples and the line of one tyre
    var i, j, L = K.pal.light, D = K.pal.ink, n = o.n || 1; rect(c, -MX, -MY, K.W + 2 * MX, H + 2 * MY, mix(K.pal.stone, K.pal.haze, 0.5)); for (i = 0; i < 46; i++) { c.strokeStyle = i % 2 ? rgba(L, 0.16) : rgba(D, 0.14); c.lineWidth = 3 + hash(i) * 6; c.beginPath(); for (j = 0; j <= 20; j++) c.lineTo(-MX + j / 20 * (K.W + 2 * MX), -MY + i * 20 + Math.sin(j * 0.8 + i * 0.35) * 14); c.stroke(); }
    for (i = 0; i < n; i++) { var y0 = (o.y || 380) + i * 34; [[12, rgba(D, 0.4), 3], [8, rgba(L, 0.3), -3]].forEach(function (q) { c.strokeStyle = q[1]; c.lineWidth = q[0]; c.beginPath(); for (j = 0; j <= 30; j++) c.lineTo(-MX + j / 30 * (X(K, o.to, 1.2) + MX), y0 + q[2] + Math.sin(j * 0.33 + i) * 40); c.stroke(); }); }
  });

  set('jump', function (c, K, o) {         // the first sign: sand grains and pebbles leap from the ground at every step of something heavy. per: seconds between the steps
    var y = o.y || 560, per = o.per || 0.7, u = (K.time % per) / per, a = (o.a || 1) * (0.5 + 0.5 * Math.min(1, K.time / 1.2)), i, h, x, f = Math.sin(Math.min(1, u * 1.5) * PI);
    for (i = 0; i < 90; i++) { x = hash(i * 3.7) * K.W; h = hash(i * 7.3); var py = y + hash(i * 5.1) * 110 - f * a * (20 + h * 130), r = 2 + hash(i * 9) * 8; if (i % 4 === 0) ell(c, x, y + 8 + hash(i * 5.1) * 110, r * 1.4, r * 0.4, rgba(K.pal.ink, 0.35)); poly(c, [x - r, py, x - r * 0.2, py - r * 0.9, x + r, py - r * 0.2, x + r * 0.3, py + r * 0.7], i % 3 ? mix(K.pal.stone, K.pal.ink, 0.5) : mix(K.pal.stone, K.pal.light, 0.5)); }
    for (i = 0; i < 9; i++) lump(c, hash(i * 11) * K.W, y + 40 - f * 26 * a, 30 + hash(i) * 50 * (0.4 + u), mix(K.pal.stone, K.pal.haze, 0.5), mix(K.pal.haze, K.pal.light, 0.4), 0.5 * (1 - u) * a, i, -1);
  }, { live: true });
  set('hip', function (c, K, o) {          // over the hip: the rider's leg and the glove with the wrench, dark, huge; the opponent is small behind it
    var x = X(K, o.x, 0.2), f = o.flip ? -1 : 1, b = Math.sin(K.time * 1.5) * 3, tw = Math.sin(twos(K.time) * 5) * (K.time % 1.6 < 0.4 ? 0.03 : 0), D = K.pal.ink, st = mix('#5a4636', D, 0.55), L = K.pal.light, i;
    c.save(); c.translate(x, 330 + b); c.scale(f, 1); poly(c, [-230, -330, 60, -330, 78, -120, 96, 60, 70, 460, -90, 460, -120, 120, -260, 460, -420, 460, -300, 40], st); poly(c, [44, -330, 60, -330, 78, -120, 96, 60, 70, 460, 54, 460, 78, 60, 60, -120], mix(st, L, 0.7)); poly(c, [-240, -110, 84, -130, 88, -84, -250, -58], mix(st, D, 0.6)); poly(c, [-40, -120, 20, -124, 24, -78, -38, -72], '#a8783e'); poly(c, [-30, -112, 12, -115, 14, -100, -28, -96], '#f0c878');
    for (i = 0; i < 6; i++) poly(c, [-200 + i * 40, 20 + i * 14, -194 + i * 40, 18 + i * 14, -170 + i * 44, 180 + i * 22, -180 + i * 44, 184 + i * 22], mix(st, i % 2 ? D : L, 0.2));
    c.save(); c.translate(150, -250); c.rotate(0.12 + tw); poly(c, [-90, -200, 10, -200, 34, 40, 20, 130, -60, 126, -80, 20], mix('#7a4a2e', D, 0.5)); poly(c, [2, -200, 10, -200, 34, 40, 20, 130, 8, 130, 20, 40], mix('#c88a5a', L, 0.45)); poly(c, [-64, 120, 26, 122, 46, 176, 34, 250, -20, 268, -66, 236, -74, 170], mix('#4a2e1e', D, 0.4)); poly(c, [30, 140, 46, 176, 34, 250, 20, 254, 32, 178], mix('#a87a4a', L, 0.4));
    poly(c, [-26, 190, 6, 186, 34, 560, -4, 564], '#2e2a2e'); poly(c, [-2, 188, 6, 186, 34, 560, 24, 560], mix('#9a9690', L, 0.5)); poly(c, [-18, 540, 44, 534, 70, 580, 54, 632, 34, 600, 8, 604, -4, 640, -34, 596], '#3a363a'); poly(c, [30, 536, 44, 534, 70, 580, 54, 632, 50, 590], mix('#9a9690', L, 0.4)); c.restore(); c.restore();
  }, { live: true });
  set('shoulder', function (c, K, o) {     // over the shoulder: helmet and scarf from behind
    var x = X(K, o.x, 0.2), b = Math.sin(K.time * 1.4) * 3, D = K.pal.ink, L = K.pal.light, G = mix('#a8703a', D, 0.5), J = mix('#6a5038', D, 0.55), t = twos(K.time), k, f = o.flip ? -1 : 1;
    c.save(); c.translate(x, 330 + b); c.scale(f, 1); poly(c, [-420, 460, -380, 210, -200, 120, -60, 96, 90, 110, 230, 190, 280, 460], J); poly(c, [90, 110, 230, 190, 280, 460, 262, 460, 214, 204, 84, 128], mix(J, L, 0.65)); poly(c, [-160, 60, -20, 90, 110, 60, 126, 130, -10, 168, -170, 130], mix('#c0392b', D, 0.4)); poly(c, [96, 64, 110, 60, 126, 130, 100, 138], mix('#f08a5a', L, 0.3));
    c.fillStyle = mix('#c0392b', D, 0.3); c.beginPath(); c.moveTo(-150, 90); for (k = 1; k < 7; k++) c.lineTo(-150 - k * 60, 90 + Math.sin(t * 5 - k) * k * 5); for (k = 6; k >= 0; k--) c.lineTo(-150 - k * 56, 140 + k * 2 + Math.sin(t * 5 - k) * k * 6); c.fill();
    poly(c, [-150, 70, -170, -40, -140, -150, -60, -210, 40, -208, 110, -150, 134, -40, 112, 70, -20, 100], G); poly(c, [40, -208, 110, -150, 134, -40, 112, 70, 98, 74, 116, -40, 96, -142, 32, -196], mix('#9ab86a', L, 0.6)); poly(c, [-168, -50, 132, -70, 134, -30, -170, -8], mix('#2a1c18', D, 0.3)); poly(c, [112, -68, 132, -70, 134, -30, 116, -28], mix('#a87a4a', L, 0.4)); [-90, -20, 46].forEach(function (q) { poly(c, [q, -196, q + 12, -198, q + 16, -90, q + 2, -88], mix(G, D, 0.5)); }); c.restore();
  }, { live: true });
  set('banners', function (c, K, o) {      // the flags of the gangs, torn, in a hard wind
    var cols = o.cols || ['#b8261e', '#2a7a8a', '#b86a2a', '#6a4a8a'], y = o.y || 640, t = twos(K.time), n = cols.length, i, j, k;
    for (i = 0; i < n; i++) {
      var x = K.W * (0.2 + i * (0.72 / Math.max(1, n - 1))), h = 330 + hash(i * 3) * 130, w = 210 + hash(i) * 40, col = cols[i], ph = t * 6 + i, fx = x - w * 0.42, fy = y - h + 78 + Math.sin(ph - 3) * 8; poly(c, [x - 6, y, x - 4, y - h - 26, x + 4, y - h - 26, x + 7, y], mix(K.pal.ink, K.pal.stone, 0.25)); poly(c, [x - 9, y - h - 26, x, y - h - 56, x + 9, y - h - 26], '#a8783e');
      for (k = 0; k < 3; k++) { c.fillStyle = [mix(col, K.pal.ink, 0.5), col, mix(col, K.pal.light, 0.4)][k]; c.beginPath(); var a = [0, 0.03, 0.06][k], b = [1, 0.72, 0.34][k]; for (j = 0; j <= 9; j++) c.lineTo(x - j / 9 * w, y - h + a * 150 + Math.sin(ph - j * 0.8) * j * 2.6 + j * 3); for (j = 9; j >= 0; j--) c.lineTo(x - j / 9 * w * (1 - (j > 7 ? 0.12 * hash(j + i) : 0)), y - h + 150 * b + Math.sin(ph - j * 0.8 + 0.5) * j * 3 + j * 4 + (j % 2) * (k ? 0 : 12)); c.fill(); }
      disc(c, fx, fy, 26, mix(K.pal.ink, col, 0.2)); [-1, 1].forEach(function (e) { poly(c, [fx + e * 11, fy - 9, fx + e * 3, fy, fx + e * 12, fy + 6], K.pal.light); });
    }
  }, { live: true });
  set('luzzi', function (c, K, o) {        // small painted fishing boats with eyes on the bow
    (o.list || [[0.2, 540, 0.8], [0.52, 580, 1.3], [0.82, 530, 0.6]]).forEach(function (q, i) {
      var s = q[2], x = X(K, q[0], 0.5) + K.time * (o.v == null ? 7 : o.v) * s, y = q[1] + Math.sin(K.time * 1.1 + i * 2) * 5 * s, h = clamp((1 - K.d) * K.pal.hz, 0, 0.9), m = function (z) { return mix(z, K.pal.haze, h); };
      c.save(); c.translate(x, y); c.scale(s, s); c.rotate(Math.sin(K.time * 0.9 + i) * 0.03); person(c, -60, 16, 46, K.time + i, { coat: m(['#c8703f', '#4a6a8a', '#7a5a8a'][i % 3]), hat: m('#e8d8a8') });
      poly(c, [-120, -30, -70, -18, 60, -18, 118, -54, 128, -50, 96, 10, 60, 26, -70, 26, -104, 8], m('#2a6a9a')); poly(c, [-120, -30, -70, -18, 60, -18, 118, -54, 114, -40, 62, -4, -72, -4, -114, -18], m('#e8b83a')); poly(c, [-110, -6, -70, 8, 62, 8, 106, -18, 96, 10, 60, 26, -70, 26, -104, 8], m('#a8322a')); poly(c, [-20, 8, 62, 8, 106, -18, 96, 10, 60, 26, -10, 26], m('#6a1e22')); ell(c, 84, -20, 9, 5, m('#fff4dc'), -0.4); disc(c, 86, -20, 3, m('#1a1218')); line(c, -20, -18, -20, -96, m('#4a3424'), 5); poly(c, [-16, -94, 50, -40, -16, -34], m('#f0e0c0')); poly(c, [-16, -94, 16, -66, 10, -38, -16, -34], m('#fff4dc')); c.restore(); glow(c, x + 60 * s, y + 20 * s, 60 * s, K.pal.light, 0.2);
    });
  }, { live: true });

  // ---- pictures that join two scenes (first and last frames)
  set('storm', function (c, K, o) {        // the painted dust storm of render-weather.js; without it the wall of sand
    var f = RB.renderWeather && RB.renderWeather.storm; if (!f) return;
    c.save(); try { c.translate(-MX, 0); f(c, K.W + 2 * MX, H, { t: K.time * (o.speed || 1), k: o.k == null ? 1 : o.k, horizon: o.horizon || 0.82, flip: !!o.flip, night: o.night || 0, over: !!o.over, cam: K.time * (o.v || 12) }); } catch (e) { } c.restore();
  }, { live: true });
  // the painted map (art-src/special/map.js); the marks lie at the same places as in the old drawing below
  function paperMap(c, K, o) {
    var W = K.W, D = RB.paint.drawArt, t = K.time, i, j, u, x, y, a, sg = [];
    function put(id, x, y, z) { D(c, 'special/map' + id, x, y, z); }
    function stroke(P, n) { P.forEach(function (q, k) { if (k < n) put('_dash', q[0], q[1], { scale: 0.5 * (q[3] || 1), rot: q[2] }); }); }      // red pencil, stroke by stroke
    c.fillStyle = '#c9a067'; c.fillRect(-MX, -MY, W + 2 * MX, H + 2 * MY); c.drawImage(RB.paint.art('special/map').img, -205 / 1280 * W, -95, 1690 / 1280 * W, 910);
    if (o.rose) { a = (1 - outC(clamp(t / 2.2, 0, 1))) * -2.4 + 0.012 * Math.sin(t * 2.1); glow(c, o.rose[0] * W + 12, o.rose[1] + 20, o.rose[2] * 1.32, '#1a0c08', 0.75); put('_rose', o.rose[0] * W, o.rose[1], { scale: o.rose[2] / 100 / 2.2, rot: a }); }
    if (o.line) { var A = [o.line[0] * W, o.line[1] * H], B = [o.line[2] * W, o.line[3] * H], Q = o.lead ? [[o.lead[0] * W, o.lead[1] * H], A, B] : [A, B]; for (j = 0; j + 1 < Q.length; j++) { var dx = Q[j + 1][0] - Q[j][0], dy = Q[j + 1][1] - Q[j][1], n = Math.max(2, Math.round(Math.sqrt(dx * dx + dy * dy) / 31)); for (i = 0; i < n; i++) sg.push([Q[j][0] + dx * (i + 0.5) / n, Q[j][1] + dy * (i + 0.5) / n, Math.atan2(dy, dx) + (hash(i + j * 9) - 0.5) * 0.12]); } var ld = o.lead ? sg.length - n : 0; stroke(sg, ld + (sg.length - ld) * smooth((t - 0.8) / 2)); }
    if (o.ring) { u = smooth(clamp((t - (o.ring[3] || 0)) / 0.9, 0, 1)); sg = []; for (i = 0; i < 62; i++) { a = i / 58 * TAU - 1.2; var r = o.ring[2] * (1 + 0.035 * Math.sin(i * 0.4) - i * 0.0009); sg.push([o.ring[0] * W + Math.cos(a) * r * 1.5, o.ring[1] * H + Math.sin(a) * r, Math.atan2(Math.cos(a), -Math.sin(a) * 1.5), 1.05]); } stroke(sg, 62 * u); }
    if (o.house) { x = o.house[0] * W; y = o.house[1] * H; for (i = 0; i < 5; i++) { u = clamp(t * 1.4 - 0.3 - i * 0.2, 0, 1); if (u > 0) put('_storm', x - 200 + i * 76, y - 130 + Math.sin(i * 2) * 30, { scale: (0.62 + 0.42 * hash(i * 3)) * (0.5 + 0.5 * outC(u)), rot: t * (0.5 + 0.2 * hash(i)) + i, alpha: 0.86 * u }); } put('_light', x, y + 34, { scale: 1 }); glow(c, x, y - 35, 74, '#ffe9a8', 0.75 + 0.25 * Math.sin(t * 3)); }
    if (o.marks) for (i = 0; i < 3; i++) { u = outC(clamp(t * 0.9 - i * 0.12 + 0.2, 0, 1)); put('_aero', o.marks[0] * W + (i - 1) * 104 - (1 - u) * 260 + t * 9, o.marks[1] * H + (i === 1 ? -50 : 26) + Math.sin(t * 1.7 + i * 2) * 3 + (1 - u) * 60, { scale: 1.05, rot: -0.14 + 0.03 * Math.sin(t * 1.3 + i) }); }
    if (o.pin) { u = 1 - Math.pow(1 - clamp(t * 3.2, 0, 1), 3); put(o.pinCol ? '_ping' : '_pin', o.pin[0] * W, o.pin[1] * H - (1 - u) * 90, { scale: o.pin[2] / 17 / 1.1, alpha: clamp(t * 8, 0, 1) }); }
    c.save(); c.globalCompositeOperation = 'multiply'; var g = c.createRadialGradient(W * 0.4, H * 0.34, 220, W * 0.5, H * 0.5, W * 0.78); g.addColorStop(0, '#fff6e2'); g.addColorStop(0.55, '#e2bd8a'); g.addColorStop(1, '#4a2c22'); c.fillStyle = g; c.fillRect(-MX, -MY, W + 2 * MX, H + 2 * MY); c.restore();
  }
  set('mapview', function (c, K, o) {      // the old map from above. rose: [x, y, r] turning in, pin: [x, y, r], ring: [x, y, r, at] drawn with a red pencil, line: [x0, y0, x1, y1]
    var W = K.W, i, j, L = K.pal.light, key = 'mapv'; if (arts('special/map', 'special/map_rose', 'special/map_pin', 'special/map_ping', 'special/map_dash', 'special/map_light', 'special/map_storm', 'special/map_aero')) { paperMap(c, K, o); return; } if (!K.cache[key]) {
      var f = Math.min(1.2, Math.max(0.6, K.res)), cv = K.cache[key] = mkcv((W + 2 * MX) * f, (H + 2 * MY) * f), q = cv.getContext('2d'); q.setTransform(f, 0, 0, f, MX * f, MY * f); q.fillStyle = '#c9a874'; q.fillRect(-MX, -MY, W + 2 * MX, H + 2 * MY);
      for (i = 0; i < 26; i++) ell(q, hash(i) * W, hash(i * 3) * H, 60 + hash(i * 5) * 190, 40 + hash(i * 7) * 120, rgba(i % 2 ? '#e8cc98' : '#8a6438', 0.12)); for (i = 1; i < 6; i++) { line(q, W * i / 6, -MY, W * i / 6 + 6, H + MY, rgba('#6a4424', 0.35), 3); line(q, W * i / 6 + 5, -MY, W * i / 6 + 11, H + MY, rgba('#fff0c8', 0.35), 4); }
      var isl = [[[0.34, 0.30], [0.42, 0.24], [0.52, 0.30], [0.60, 0.27], [0.69, 0.36], [0.80, 0.42], [0.86, 0.55], [0.80, 0.70], [0.70, 0.79], [0.58, 0.76], [0.50, 0.66], [0.42, 0.58], [0.36, 0.46]], [[0.10, 0.12], [0.18, 0.07], [0.27, 0.12], [0.28, 0.20], [0.20, 0.25], [0.11, 0.21]], [[0.295, 0.235], [0.325, 0.225], [0.33, 0.255], [0.30, 0.26]]];
      isl.forEach(function (I, n) { for (j = 0; j < 4; j++) { q.strokeStyle = rgba('#3a6a72', 0.34 - j * 0.07); q.lineWidth = 9; q.beginPath(); I.forEach(function (p, k) { var cx = n ? (n > 1 ? 0.31 : 0.19) : 0.6, cy = n ? (n > 1 ? 0.24 : 0.16) : 0.52, z = 1 + j * (n > 1 ? 0.3 : n ? 0.09 : 0.035) + 0.02; q.lineTo((cx + (p[0] - cx) * z) * W, (cy + (p[1] - cy) * z) * H); }); q.closePath(); q.stroke(); }
        var P = []; I.forEach(function (p, k) { var nx = I[(k + 1) % I.length], m; for (m = 0; m < 5; m++) P.push((lerp(p[0], nx[0], m / 5) + (hash(k * 9 + m) - 0.5) * 0.012) * W, (lerp(p[1], nx[1], m / 5) + (hash(k * 5 + m) - 0.5) * 0.02) * H); }); poly(q, P, '#d8b47c'); q.strokeStyle = '#3a2418'; q.lineWidth = 4; q.stroke(); });
      for (i = 0; i < 46; i++) { var hx = (0.4 + hash(i * 3) * 0.4) * W, hy = (0.36 + hash(i * 7) * 0.32) * H, z = 7 + hash(i) * 9; poly(q, [hx - z, hy, hx, hy - z * 1.2, hx + z, hy], rgba('#6a4424', 0.5)); poly(q, [hx, hy - z * 1.2, hx + z, hy, hx + z * 0.2, hy], rgba('#2a1812', 0.5)); }
      paintOver(cv, { k: 0.35, dir: 0.5, seed: 21, res: f * 0.6, n: 1 }); }
    c.drawImage(K.cache[key], -MX, -MY, W + 2 * MX, H + 2 * MY);
    if (o.rose) { var r = o.rose[2], a = (1 - outC(clamp(K.time / 2.2, 0, 1))) * -2.4; c.save(); c.translate(o.rose[0] * W, o.rose[1]); disc(c, 0, 0, r, rgba('#e8c878', 0.85)); c.rotate(a); ring(c, 0, 0, r * 0.96, '#7a4a1e', r * 0.05); ring(c, 0, 0, r * 0.74, '#b8863c', r * 0.02); for (i = 0; i < 32; i++) { c.save(); c.rotate(i / 32 * TAU); rect(c, -1.5, -r * 0.94, 3, r * (i % 4 ? 0.07 : 0.16), '#3a2418'); c.restore(); }
      for (i = 0; i < 16; i++) { c.save(); c.rotate(i / 16 * TAU); var len = r * (i % 4 === 0 ? 0.88 : i % 2 === 0 ? 0.62 : 0.4), ww = r * (i % 4 === 0 ? 0.13 : 0.08); poly(c, [0, -len, ww, -ww, 0, 0], '#7a2a1c'); poly(c, [0, -len, -ww, -ww, 0, 0], i % 4 ? '#d8a04a' : '#f4dca0'); c.restore(); } disc(c, 0, 0, r * 0.09, '#3a2418'); disc(c, -2, -2, r * 0.05, '#f4dca0'); c.restore(); }
    if (o.line) { var u = smooth((K.time - 0.8) / 2); c.strokeStyle = '#a82a1e'; c.lineWidth = 6; c.setLineDash([18, 12]); c.beginPath(); if (o.lead) c.moveTo(o.lead[0] * W, o.lead[1] * H); c[o.lead ? 'lineTo' : 'moveTo'](o.line[0] * W, o.line[1] * H); c.lineTo(lerp(o.line[0], o.line[2], u) * W, lerp(o.line[1], o.line[3], u) * H); c.stroke(); c.setLineDash([]); }
    if (o.ring) { var v = smooth(clamp((K.time - (o.ring[3] || 0)) / 0.9, 0, 1)); for (j = 0; j < 2; j++) { c.strokeStyle = j ? rgba('#ff7a5a', 0.5) : '#a81e14'; c.lineWidth = j ? 3 : 10; c.beginPath(); for (i = 0; i <= 40 * v; i++) { var b = i / 40 * TAU * 1.06 - 1.2, rr2 = o.ring[2] * (1 + 0.04 * Math.sin(i * 0.5)); c.lineTo(o.ring[0] * W + Math.cos(b) * rr2 * 1.5, o.ring[1] * H + Math.sin(b) * rr2); } c.stroke(); } }
    if (o.house) { var hx2 = o.house[0] * W, hy2 = o.house[1] * H, hr = o.house[2]; for (i = 0; i < 7; i++) { var vv = clamp(K.time * 1.4 - 0.4 - i * 0.2, 0, 1); if (vv > 0) for (j = 0; j < 3; j++) ring(c, hx2 - 190 + i * 62, hy2 - 120 + Math.sin(i * 2) * 26, (22 + hash(i) * 22 + j * 5) * vv, rgba('#2a2a3a', 0.55), 4); } poly(c, [hx2 - hr * 0.5, hy2 + hr * 1.6, hx2 - hr * 0.3, hy2 - hr * 0.6, hx2 + hr * 0.3, hy2 - hr * 0.6, hx2 + hr * 0.5, hy2 + hr * 1.6], '#3a2418'); poly(c, [hx2 - hr * 0.38, hy2 + hr * 1.5, hx2 - hr * 0.2, hy2 - hr * 0.5, hx2 + hr * 0.2, hy2 - hr * 0.5, hx2 + hr * 0.38, hy2 + hr * 1.5], '#f4ecd8'); glow(c, hx2, hy2 - hr * 0.7, hr * 3, '#ffffff', 0.7 + 0.3 * Math.sin(K.time * 3)); disc(c, hx2, hy2 - hr * 0.7, hr * 0.34, '#fffdf0'); }
    if (o.marks) for (i = 0; i < 3; i++) { var mk = clamp(K.time * 3 - i * 0.3 + 1, 0, 1), mx = o.marks[0] * W + (i - 1) * 46, my = o.marks[1] * H + (i === 1 ? -22 : 12); poly(c, [mx - 34, my + 7, mx - 34 + 68 * mk, my - 5, mx - 34 + 68 * mk, my + 5], '#8a5a12'); poly(c, [mx + 34, my, mx + 14, my - 12, mx + 18, my + 10], '#c8921e'); }
    if (o.pin) { var px = o.pin[0] * W, py = o.pin[1] * H, pr = o.pin[2]; ell(c, px + pr * 1.1, py + pr * 0.9, pr * 1.1, pr * 0.6, 'rgba(20,8,4,0.45)', 0.5); disc(c, px, py, pr, mix(o.pinCol || '#d8382a', '#200c08', 0.4)); disc(c, px - pr * 0.12, py - pr * 0.12, pr * 0.8, o.pinCol || '#d8382a'); disc(c, px - pr * 0.36, py - pr * 0.36, pr * 0.28, '#ffd0b0'); }
    c.save(); c.globalCompositeOperation = 'multiply'; var g = c.createRadialGradient(W * 0.36, H * 0.3, 160, W * 0.5, H * 0.5, W * 0.72); g.addColorStop(0, '#fff2d8'); g.addColorStop(0.55, '#c8945c'); g.addColorStop(1, '#2a1614'); c.fillStyle = g; c.fillRect(-MX, -MY, W + 2 * MX, H + 2 * MY); c.restore();
  }, { live: true });
  set('cloth', function (c, K, o) {        // an oily cloth on a washing line, two pegs, moving in the wind. x, y = middle, h = height
    var x = X(K, o.x, 0.4), y = o.y || 324, h = o.h || 252, w = h * 0.86, t = K.time, i, j, n = 9, top = y - h / 2, L = K.pal.light, sw = function (u, v) { return Math.sin(t * 2.1 - v * 2.6 + u * 2) * 15 * v; };
    c.strokeStyle = '#2a1a18'; c.lineWidth = 5; c.beginPath(); c.moveTo(-MX, top - 34); c.quadraticCurveTo(x, top + 20, K.W + MX, top - 60); c.stroke(); line(c, -MX, top - 36, x, top - 7, rgba(L, 0.35), 1.6);
    var P = function (u, v) { return [x + (u - 0.5) * w + sw(u, v), top + v * h + Math.sin(u * PI) * 9 * (1 - v) + Math.sin(u * 7 + t * 1.6) * 5 * v]; }, Q = function (u0, u1, v0, v1, col) { var a = [], q; for (j = 0; j <= 6; j++) { q = P(u0, lerp(v0, v1, j / 6)); a.push(q[0], q[1]); } for (j = 6; j >= 0; j--) { q = P(u1, lerp(v0, v1, j / 6)); a.push(q[0], q[1]); } poly(c, a, col); };
    for (i = 0; i < n; i++) { var s = Math.sin(i * 1.7 + t * 1.2); Q(i / n, (i + 1) / n + 0.006, 0, 1, mix(mix('#f4ead4', '#8a7484', clamp(0.32 - s * 0.32 + i / n * 0.2, 0, 1)), L, 0.12)); }
    Q(0, 1, 0, 0.035, '#fff6e4'); Q(0.02, 0.98, 0.955, 0.985, rgba('#c0392b', 0.75)); Q(0.02, 0.98, 0.915, 0.93, rgba('#c0392b', 0.6));
    [[0.3, 0.42, 0.11], [0.44, 0.5, 0.07], [0.68, 0.7, 0.09], [0.24, 0.72, 0.05], [0.62, 0.28, 0.04]].forEach(function (q, k) { var a = [], m, z; for (m = 0; m < 9; m++) { z = P(q[0] + Math.cos(m / 9 * TAU) * q[2] * (0.75 + hash(m + k * 9) * 0.5), q[1] + Math.sin(m / 9 * TAU) * q[2] * (0.7 + hash(m * 3 + k) * 0.5)); a.push(z[0], z[1]); } poly(c, a, rgba('#2a1c22', k < 3 ? 0.62 : 0.42)); });      // oil
    [0.08, 0.92].forEach(function (u) { var q = P(u, 0); poly(c, [q[0] - 7, q[1] - 24, q[0] + 7, q[1] - 24, q[0] + 5, q[1] + 24, q[0] - 5, q[1] + 24], '#b07a40'); poly(c, [q[0] + 1, q[1] - 24, q[0] + 7, q[1] - 24, q[0] + 5, q[1] + 24, q[0] + 1, q[1] + 24], '#6a4020'); line(c, q[0] - 7, q[1] - 2, q[0] + 7, q[1] - 2, '#d8d0c0', 3); });
  }, { live: true });
  // the one detail that ends a boss intro and opens the defeat: same place, same size, afterwards broken. k, x, y, r, hurt
  var EMB = {
    speaker: function (c, K, r) { var L = K.pal.light, i, j, v = 1 + 0.03 * Math.sin(twos(K.time) * 34) * (0.5 + 0.5 * Math.sin(K.time * 5)); rr(c, -r * 2.2, -r * 2, r * 6.6, r * 4.2, r * 0.3, '#2a1610'); rr(c, -r * 2.1, -r * 1.9, r * 6.4, r * 4, r * 0.26, hgrad(c, -r * 2, r * 4, [mix('#8a5630', L, 0.35), '#7a4424', '#2c160c'])); for (i = 0; i < 14; i++) line(c, -r * 2, -r * 1.8 + i * r * 0.29, r * 4.2, -r * 1.76 + i * r * 0.29 + hash(i) * 8, rgba(i % 2 ? '#e0a060' : '#2a120a', 0.16), 5); disc(c, r * 0.06, r * 0.08, r * 1.16, '#120808'); disc(c, 0, 0, r * 1.1, '#c8964a'); disc(c, r * 0.03, r * 0.03, r, '#241418'); for (i = -6; i <= 6; i++) for (j = -6; j <= 6; j++) { var d = Math.hypot(i, j); if (d < 6.3) disc(c, i * r * 0.145 * v, j * r * 0.145 * v, r * 0.048 * (1.25 - d * 0.06), d < 3 ? '#8a5a3a' : '#5a3426'); } ring(c, -2, -2, r * 1.08, mix('#ffe0a0', L, 0.4), r * 0.03); rr(c, r * 1.5, -r * 1.2, r * 2.5, r * 1.1, 10, '#160c0a'); rr(c, r * 1.56, -r * 1.14, r * 2.38, r * 0.98, 8, '#e8a850'); for (i = 0; i < 13; i++) rect(c, r * (1.7 + i * 0.17), -r * 1.06, 3, r * (i % 4 ? 0.24 : 0.44), '#3a1a0c'); rect(c, r * (2.4 + 0.05 * Math.sin(K.time * 0.8)), -r * 1.1, 5, r * 0.9, '#c0281e'); [1.95, 3.5].forEach(function (x, n) { disc(c, r * x + 5, r * 0.98, r * 0.42, '#120808'); disc(c, r * x, r * 0.92, r * 0.4, '#5a3a26'); disc(c, r * (x - 0.05), r * 0.87, r * 0.32, '#a87a4a'); var a = n ? 0.4 : Math.sin(K.time * 0.9) * 0.5; line(c, r * x, r * 0.92, r * x + Math.sin(a) * r * 0.3, r * 0.92 - Math.cos(a) * r * 0.3, '#fff0d0', 6); }); glow(c, r * 2.7, -r * 0.6, r * 2.4, '#ffb050', 0.4); },
    eye: function (c, K, r, h) { var L = K.pal.light, i; ell(c, 0, 0, r * 1.9, r, '#f0e4c8'); ell(c, r * 0.3, r * 0.14, r * 1.5, r * 0.8, '#b8a890'); ring(c, 0, 0, 0, '#000', 0); c.save(); c.beginPath(); c.ellipse(0, 0, r * 1.8, r * 0.92, 0, 0, TAU); c.clip(); ell(c, 0, 0, r * 1.8, r * 0.92, '#fff6e0'); var lx = h ? r * 0.2 : Math.sin(K.time * 1.2) * r * 0.16; disc(c, lx, 0, r * 0.8, '#123a5a'); disc(c, lx, 0, r * 0.7, '#2a7ab0'); for (i = 0; i < 18; i++) line(c, lx + Math.cos(i * 0.35) * r * 0.36, Math.sin(i * 0.35) * r * 0.36, lx + Math.cos(i * 0.35) * r * 0.66, Math.sin(i * 0.35) * r * 0.66, i % 2 ? '#7ac8e8' : '#174a70', r * 0.05); disc(c, lx, 0, r * 0.36, '#0a0a12'); poly(c, [lx - r * 0.5, -r * 0.5, lx - r * 0.22, -r * 0.56, lx - r * 0.3, -r * 0.2], '#ffffff');
        if (h) { poly(c, [-r * 2, -r, r * 2, -r, r * 2, -r * 0.05, r * 0.4, r * 0.12, -r * 2, -r * 0.1], '#2a5a7a'); poly(c, [-r * 2, -r * 0.16, r * 0.4, r * 0.06, r * 2, -r * 0.11, r * 2, 0, r * 0.4, r * 0.18, -r * 2, -r * 0.04], '#123048'); } c.restore(); c.strokeStyle = '#1a1a24'; c.lineWidth = r * 0.12; c.beginPath(); c.ellipse(0, 0, r * 1.86, r * 0.97, 0, 0, TAU); c.stroke(); if (h) for (i = 0; i < 9; i++) { var a = hash(i) * TAU, q = r * (1 + hash(i * 3)); poly(c, [Math.cos(a) * q, Math.sin(a) * q * 0.7, Math.cos(a) * q + r * 0.24, Math.sin(a) * q * 0.7 + r * 0.05, Math.cos(a) * q + r * 0.1, Math.sin(a) * q * 0.7 + r * 0.2], i % 2 ? '#7a5a3c' : '#5a3e2a'); } else poly(c, [-r * 1.5, -r * 1.3, r * 0.2, -r * 1.5, r * 1.8, -r * 1.05, r * 0.3, -r * 1.32], '#a8322a'); },
    pan: function (c, K, r, h) { var L = K.pal.light, i, sw = h ? 0.16 : Math.sin(K.time * 1.7) * 0.07; c.rotate(sw); if (!h) [-1, 0, 1].forEach(function (k) { for (i = 0; i < 9; i++) ring(c, k * r * 0.95 * (1 - i / 9), -r * 0.1 - i * r * 0.34, r * 0.1, i % 2 ? '#8a7e74' : '#5a5048', r * 0.05); }); ell(c, r * 0.1, r * 0.42, r * 1.15, r * 0.34, 'rgba(8,4,8,0.6)'); ell(c, 0, r * 0.12, r * 1.24, r * 0.46, '#4a4240'); ell(c, 0, 0, r * 1.24, r * 0.44, '#8a7e76'); ell(c, r * 0.06, r * 0.04, r * 1.04, r * 0.34, '#3a3232'); ell(c, -r * 0.2, r * 0.06, r * 0.7, r * 0.2, '#5e5450'); c.strokeStyle = mix('#b8aca0', L, 0.6); c.lineWidth = r * 0.05; c.beginPath(); c.ellipse(0, 0, r * 1.2, r * 0.42, 0, PI * 0.9, PI * 1.7); c.stroke();
        if (h) { c.rotate(-0.4); poly(c, [-r * 0.62, r * 0.16, -r * 0.7, -r * 0.5, -r * 0.36, -r * 0.16, -r * 0.1, -r * 0.66, r * 0.18, -r * 0.14, r * 0.56, -r * 0.44, r * 0.52, r * 0.18], '#b87a2a'); poly(c, [-r * 0.62, r * 0.16, -r * 0.7, -r * 0.5, -r * 0.5, -r * 0.3, -r * 0.44, r * 0.14], '#ffe0a0'); poly(c, [r * 0.2, -r * 0.12, r * 0.56, -r * 0.44, r * 0.52, r * 0.18, r * 0.2, r * 0.17], '#5a3416'); poly(c, [-r * 0.62, r * 0.02, r * 0.52, r * 0.04, r * 0.52, r * 0.18, -r * 0.62, r * 0.16], '#8a5a20'); } },
    visor: function (c, K, r, h) { var L = K.pal.light, i; if (h) c.rotate(0.14); poly(c, [-r * 5, -r * 4, r * 5, -r * 4, r * 5.4, r * 5, -r * 5.4, r * 5], '#17141c'); poly(c, [-r * 5, -r * 4, -r * 1.2, -r * 4, -r * 1.7, r * 5, -r * 5.4, r * 5], '#2e2a36'); poly(c, [-r * 0.3, -r * 4, r * 0.1, -r * 4, r * 0.24, r * 5, -r * 0.5, r * 5], '#5a5260'); poly(c, [-r * 0.24, -r * 4, -r * 0.08, -r * 4, -r * 0.22, r * 5, -r * 0.44, r * 5], mix('#a89aa8', L, 0.6)); poly(c, [-r * 4.4, -r * 0.66, r * 4.4, -r * 0.66, r * 4.1, r * 0.6, -r * 4.1, r * 0.6], '#3e3844'); poly(c, [-r * 4.1, -r * 0.44, r * 4.1, -r * 0.44, r * 3.8, r * 0.4, -r * 3.8, r * 0.4], '#050308');
        var bl = h && K.time % 1.4 > 1.1; [-1, 1].forEach(function (k) { var half = h && k > 0 && bl; ell(c, k * r * 1.7, 0, r * 0.62, r * (half ? 0.05 : h ? 0.2 : 0.27), '#ffb060'); ell(c, k * r * 1.7, 0, r * 0.3, r * (half ? 0.03 : 0.2), '#fff0c8'); glow(c, k * r * 1.7, 0, r * 2.2, '#ff8a30', h ? 0.35 : 0.8); }); for (i = 0; i < 12; i++) { var x = -r * 3.6 + i * r * 0.66; rr(c, x - r * 0.07, r * 1.3, r * 0.14, r * 1.7, r * 0.05, '#050308'); } for (i = 0; i < 8; i++) disc(c, -r * 4 + i * r * 1.14, -r * 1.1, r * 0.13, i < 4 ? mix('#8a7e8a', L, 0.4) : '#2a2430'); if (h) line(c, r * 0.8, -r * 3, r * 2.6, -r * 0.7, '#050308', r * 0.12); },
    shell: function (c, K, r, h) { var i, T = '#2ad8d0'; c.strokeStyle = '#241e2a'; c.lineWidth = r * 0.42; c.beginPath(); c.arc(-r * 1.9, r * 0.2, r * 2.5, -PI * 0.62, -PI * 0.1); c.stroke(); c.strokeStyle = '#6a6070'; c.lineWidth = r * 0.1; c.beginPath(); c.arc(-r * 1.9, r * 0.2, r * 2.62, -PI * 0.62, -PI * 0.1); c.stroke(); disc(c, r * 0.1, r * 0.08, r * 1.12, '#120e18'); disc(c, 0, 0, r * 1.05, '#2a2432'); disc(c, 0, 0, r * 0.86, h ? '#1e4a50' : '#0e6a70'); disc(c, -r * 0.06, -r * 0.06, r * 0.72, h ? '#2a5a60' : T); disc(c, 0, 0, r * 0.5, h ? '#14343a' : '#0c4a54'); for (i = 0; i < 12; i++) disc(c, Math.cos(i / 12 * TAU) * r * 0.95, Math.sin(i / 12 * TAU) * r * 0.95, r * 0.05, i > 5 && i < 10 ? '#c8bcc8' : '#0c0810'); poly(c, [-r * 0.6, -r * 0.4, -r * 0.2, -r * 0.7, r * 0.1, -r * 0.68, -r * 0.5, -r * 0.1], rgba('#ffffff', h ? 0.18 : 0.5));
        if (!h) { var on = K.time % 0.9 < 0.14 || K.time % 0.9 > 0.22 && K.time % 0.9 < 0.3; if (on) { c.strokeStyle = '#f4ffff'; c.lineWidth = r * 0.06; c.beginPath(); c.moveTo(-r * 0.1, -r * 0.6); c.lineTo(r * 0.12, -r * 0.2); c.lineTo(-r * 0.12, -r * 0.05); c.lineTo(r * 0.16, r * 0.5); c.stroke(); glow(c, 0, 0, r * 2, '#8affff', 0.8); } else glow(c, 0, 0, r * 1.7, T, 0.3); c.strokeStyle = '#120e18'; c.lineWidth = r * 0.12; c.beginPath(); c.moveTo(r * 0.2, r); c.quadraticCurveTo(r * 0.4, r * 2.2, r * 2.4, r * 2.8); c.stroke(); } else { c.strokeStyle = '#120e18'; c.lineWidth = r * 0.12; c.beginPath(); c.moveTo(r * 0.2, r); c.quadraticCurveTo(r * 0.3, r * 1.6, r * 0.66 + Math.sin(K.time * 2) * r * 0.05, r * 1.9); c.stroke(); for (i = 0; i < 4; i++) line(c, r * 0.66, r * 1.9, r * (0.7 + i * 0.09), r * (2.2 - i * 0.05), i % 2 ? '#e0905a' : '#d8d0c0', r * 0.03); line(c, -r * 0.7, -r * 0.5, r * 0.4, r * 0.5, '#08060c', r * 0.05); } },
    stone: function (c, K, r, h) { var i, P = [], L = K.pal.light; for (i = 0; i < 18; i++) P.push(Math.cos(i / 18 * TAU) * r * (0.96 + 0.1 * hash(i)), Math.sin(i / 18 * TAU) * r * (0.96 + 0.1 * hash(i))); poly(c, P, '#8a6a4a'); poly(c, [-r * 0.9, r * 0.1, -r * 0.7, -r * 0.66, -r * 0.1, -r * 0.98, r * 0.3, -r * 0.7, -r * 0.3, -r * 0.4, -r * 0.56, r * 0.2], mix('#d8b080', L, 0.4)); poly(c, [r * 0.3, -r * 0.8, r * 0.86, -r * 0.3, r * 0.9, r * 0.36, r * 0.3, r * 0.94, -r * 0.3, r * 0.92, r * 0.3, r * 0.4, r * 0.46, -r * 0.2], '#4a3430'); for (i = 0; i < 40; i++) { var a = hash(i) * TAU, q = Math.sqrt(hash(i * 3)) * r * 0.84; ell(c, Math.cos(a) * q, Math.sin(a) * q, r * (0.02 + hash(i * 5) * 0.05), r * 0.02, i % 2 ? '#5a4030' : '#c8a070'); }
        if (h) { c.strokeStyle = '#1c1014'; c.lineWidth = r * 0.07; c.beginPath(); c.moveTo(-r * 0.6, r * 0.06); c.lineTo(-r * 0.38, r * 0.34); c.lineTo(-r * 0.06, r * 0.4); c.lineTo(r * 0.24, r * 0.38); c.lineTo(r * 0.6, -r * 0.02); c.stroke(); poly(c, [-r * 1.6, r * 0.96, r * 1.7, r * 0.96, r * 1.9, r * 1.4, -r * 1.9, r * 1.4], '#6a4e38'); } else [-1, 1].forEach(function (k) { for (i = 0; i < 4; i++) { c.save(); c.translate(k * r * 0.98, -r * 0.45 + i * r * 0.3); rr(c, k > 0 ? -r * 0.4 : -r * 0.5, 0, r * 0.9, r * 0.25, r * 0.1, k > 0 ? '#5a4438' : '#b8946a'); c.restore(); } }); },
    button: function (c, K, r, h) { var i, a = h ? '#6a5438' : '#c8963c'; poly(c, [-r * 4, -r * 3, r * 4, -r * 3, r * 4, r * 3.4, -r * 4, r * 3.4], '#1c1a24'); for (i = 0; i < 9; i++) poly(c, [-r * 3.6 + i * r * 0.9, -r * 3, -r * 3.4 + i * r * 0.9, -r * 3, -r * 3 + i * r * 0.9, r * 3.4, -r * 3.3 + i * r * 0.9, r * 3.4], i % 2 ? '#262430' : '#100e16'); disc(c, r * 0.12, r * 0.14, r * 1.04, '#08060c'); disc(c, 0, 0, r, mix(a, '#1a1010', 0.5)); disc(c, -r * 0.03, -r * 0.03, r * 0.92, a); disc(c, r * 0.03, r * 0.03, r * 0.78, mix(a, '#1a1010', 0.3)); disc(c, 0, 0, r * 0.74, mix(a, '#ffffff', 0.08)); var d = mix(a, '#1a1010', 0.62), l = mix(a, '#fff0c0', 0.6); poly(c, [-r * 0.54, r * 0.08, r * 0.54, r * 0.08, r * 0.4, r * 0.3, -r * 0.4, r * 0.3], d); poly(c, [-r * 0.36, r * 0.08, -r * 0.36, -r * 0.14, r * 0.3, -r * 0.14, r * 0.3, r * 0.08], d); poly(c, [-r * 0.12, -r * 0.14, -r * 0.12, -r * 0.36, r * 0.06, -r * 0.36, r * 0.06, -r * 0.14], d); poly(c, [-r * 0.54, r * 0.06, r * 0.54, r * 0.06, r * 0.52, r * 0.1, -r * 0.52, r * 0.1], l); for (i = 0; i < 3; i++) line(c, -r * 0.5 + i * r * 0.36, r * 0.42, -r * 0.3 + i * r * 0.36, r * 0.46, d, r * 0.05); c.strokeStyle = l; c.lineWidth = r * 0.07; c.beginPath(); c.arc(0, 0, r * 0.88, PI * 0.95, PI * 1.6); c.stroke();
        if (h) { var u = smooth(K.time / 1.1); for (i = 0; i < 26; i++) ell(c, (hash(i) - 0.5) * r * 1.6, (hash(i * 3) - 0.5) * r * 1.5, r * 0.16, r * 0.1, rgba('#14101a', 0.5 * (1 - u * 0.7))); c.save(); c.translate(lerp(r * 0.7, -r * 0.3, u), r * 0.5); c.rotate(-0.6); poly(c, [-r * 0.32, -r * 0.4, -r * 0.1, -r * 0.62, r * 0.2, -r * 0.6, r * 0.36, -r * 0.3, r * 0.5, r * 2.6, -r * 0.4, r * 2.6], '#a8744e'); poly(c, [r * 0.1, -r * 0.6, r * 0.2, -r * 0.6, r * 0.36, -r * 0.3, r * 0.5, r * 2.6, r * 0.1, r * 2.6], '#5a3a34'); poly(c, [-r * 0.2, -r * 0.38, -r * 0.04, -r * 0.54, r * 0.14, -r * 0.5, r * 0.18, -r * 0.24, -r * 0.18, -r * 0.2], '#e0b48c'); c.restore(); } },
    muzzle: function (c, K, r, h) { var i; disc(c, 0, 0, r * 1.5, '#241a1c'); disc(c, -r * 0.05, -r * 0.05, r * 1.4, '#5a4a48'); disc(c, r * 0.04, r * 0.05, r * 1.26, '#2e2426'); for (i = 0; i < 10; i++) { var a = i / 10 * TAU; disc(c, Math.cos(a) * r * 1.32, Math.sin(a) * r * 1.32, r * 0.09, i > 4 && i < 8 ? '#c8b8a8' : '#0e080a'); } for (i = 0; i < 14; i++) { c.save(); c.rotate(i / 14 * TAU); poly(c, [-r * 0.15, -r * 1.18, r * 0.15, -r * 1.18, 0, -r * 0.8], i % 2 ? '#d8c8a8' : '#8a7a68'); c.restore(); } ring(c, 0, 0, r, h ? '#4a3a38' : '#ff8a3a', r * 0.12); disc(c, 0, 0, r * 0.92, '#0a0406'); if (!h) { for (i = 4; i > 0; i--) disc(c, 0, 0, r * 0.2 * i, ['#fff4c8', '#ffc860', '#e8641e', '#6a1a10'][i - 1]); glow(c, 0, 0, r * 3, '#ff7a2a', 0.6 + 0.4 * Math.sin(K.time * 7)); } else { var u = K.time * 0.5; c.globalAlpha = clamp(1.2 - u, 0, 0.8); ring(c, r * 0.1 + u * r, -r * u * 1.6, r * (0.24 + u * 0.4), '#c8c0b8', r * 0.12); c.globalAlpha = 1; } },
    lens: function (c, K, r, h) { var i, C = '#5af0ff'; c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip(); disc(c, 0, 0, r, h ? '#c8b8a8' : '#062a3a'); if (!h) { c.font = '700 ' + Math.round(r * 0.2) + 'px Rubik, sans-serif'; c.textAlign = 'center'; for (i = 0; i < 40; i++) { c.fillStyle = rgba(i % 5 ? C : '#ffffff', 0.4 + 0.5 * hash(i)); c.fillText(String(Math.floor(hash(i + Math.floor(K.time * 8 + i * 0.3)) * 10)), (i % 7 - 3) * r * 0.29, ((i * 0.27 + K.time * 1.2) % 2.4 - 1.2) * r); } } else for (i = 0; i < 16; i++) { ell(c, (hash(i) - 0.5) * r * 1.8, (hash(i * 3) - 0.5) * r * 1.8 - (K.time * 14) % 30, r * 0.4, r * 0.26, rgba(i % 2 ? '#fff0dc' : '#e8b080', 0.35)); } if (h) for (i = 0; i < 5; i++) line(c, (hash(i * 5) - 0.5) * r * 1.4, -r * 0.6, (hash(i * 5) - 0.5) * r * 1.4 + 4, -r * 0.6 + clamp(K.time * 0.5 + hash(i), 0, 1.2) * r, rgba('#8a6a5a', 0.6), r * 0.04); poly(c, [-r * 0.8, -r * 0.3, -r * 0.3, -r * 0.8, r * 0.1, -r * 0.86, -r * 0.7, r * 0.2], rgba('#ffffff', 0.24)); c.restore(); ring(c, 0, 0, r * 1.05, '#241a30', r * 0.16); ring(c, -r * 0.02, -r * 0.02, r * 1.08, h ? '#e0a070' : '#ff5ac8', r * 0.05); if (!h) glow(c, 0, 0, r * 2, C, 0.4); },
    lamp: function (c, K, r, h) { var i, L = '#d8ffe8', q = h ? 0.55 + 0.1 * Math.sin(K.time * 1.4) : 1; poly(c, [-r * 2.4, -r * 2.2, r * 2.2, -r * 2.4, r * 2.6, r * 2.6, -r * 2.6, r * 2.4], '#1c2420'); poly(c, [-r * 2.4, -r * 2.2, -r * 0.4, -r * 2.3, -r * 0.9, r * 2.5, -r * 2.6, r * 2.4], '#3a4a40'); for (i = 0; i < 9; i++) { disc(c, -r * 2 + i * r * 0.5 + 3, r * 1.9 + 3, r * 0.09, '#0c1210'); disc(c, -r * 2 + i * r * 0.5, r * 1.9, r * 0.085, i < 4 ? '#8a9a80' : '#4a5a50'); } disc(c, r * 0.1, r * 0.12, r * 1.26, '#0a0e0c'); disc(c, 0, 0, r * 1.2, '#6a5a34'); ring(c, -2, -2, r * 1.14, '#c8b070', r * 0.05); disc(c, 0, 0, r, mix('#2a4a3a', L, 0.5 * q)); for (i = 0; i < 14; i++) { c.fillStyle = rgba(i % 2 ? '#ffffff' : '#5aa080', 0.3 * q); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * 0.96, i / 14 * TAU, i / 14 * TAU + 0.24); c.fill(); } disc(c, 0, 0, r * 0.52, mix('#7ac0a0', '#ffffff', q)); glow(c, 0, 0, r * (h ? 3 : 6), '#a8ffd0', h ? 0.45 : 0.9); if (!h) for (i = 0; i < 3; i++) poly(c, [-r * 0.1, -3, -r * 12, -r * (1 + i), -r * 12, -r * (0.4 + i * 0.6)], rgba('#d8ffe8', 0.1)); else for (i = 0; i < 4; i++) line(c, r * (hash(i) - 0.5), -r * 0.8, r * (hash(i + 4) - 0.5) * 1.6, r * 0.7, rgba('#16241e', 0.7), 3); },
    beast: function (c, K, r, h) { var i, C = h ? '#6a4a2a' : '#ff9a2a', B = '#b8a888'; for (i = 0; i < 26; i++) { c.fillStyle = [B, '#8a7a60', '#d8c8a0', '#5a4c40'][i % 4]; brush(c, -r * 3.4 + hash(i) * r * 5.6, -r * 2.4 + hash(i * 3) * r * 4.8, r * (1 + hash(i * 5)), r * (0.3 + 0.4 * hash(i * 7)), 0.6 + hash(i * 9) * 1.4, i); } poly(c, [-r * 1.9, r * 0.1, -r * 1.1, -r * 1.1, r * 0.4, -r * 1.3, r * 1.9, -r * 0.3, r * 1.2, r * 0.9, -r * 0.4, r * 1.2], '#3a2c28'); poly(c, [-r * 1.6, r * 0.1, -r * 0.8, -r * 0.8, r * 0.5, -r * 0.95, r * 1.6, -r * 0.2, r * 0.9, r * 0.66, -r * 0.4, r * 0.9], '#160c0c'); disc(c, 0, 0, r * 0.72, mix(C, '#1a0c08', 0.45)); disc(c, 0, 0, r * 0.62, C); for (i = 0; i < 20; i++) line(c, Math.cos(i * 0.314) * r * 0.2, Math.sin(i * 0.314) * r * 0.2, Math.cos(i * 0.314) * r * 0.58, Math.sin(i * 0.314) * r * 0.58, i % 2 ? mix(C, '#fff0b0', 0.5) : mix(C, '#3a1408', 0.4), 3); ell(c, 0, 0, r * (h ? 0.34 : 0.13), r * 0.42, '#0c0606'); rect(c, -r * 0.3, -r * 0.36, r * 0.16, r * 0.16, '#fff8e0'); if (h) poly(c, [-r * 1.7, r * 0.1, -r * 0.8, -r * 0.95, r * 0.5, -r * 1.1, r * 1.7, -r * 0.2, r * 0.6, -r * 0.26, -r * 0.6, -r * 0.18], '#8a7a60'); else glow(c, 0, 0, r * 3, '#ff8a20', 0.7); for (i = 0; i < 6; i++) line(c, -r * 1.7 + i * r * 0.5, r * (1 + 0.1 * i % 0.3), -r * 1.4 + i * r * 0.5, r * (1.4 + hash(i) * 0.4), '#4a3c34', 4); },
    crown: function (c, K, r, h) { var i, a, f, q = h ? K.time : 0; glow(c, 0, 0, r * 3.4, '#ff4a20', h ? 0.3 : 0.7); for (i = 0; i < 22; i++) { a = i / 22 * TAU + (h ? 0 : K.time * 0.25); f = q * q * 90 * (0.4 + hash(i)); c.save(); c.translate(Math.cos(a) * r + (hash(i * 3) - 0.5) * q * 60, Math.sin(a) * r * 0.86 + f); c.rotate(a + 1.57 + q * (hash(i * 5) - 0.5) * 3); poly(c, [-r * 0.17, r * 0.12, -r * 0.1, -r * 0.42 - hash(i) * r * 0.3, r * 0.06, -r * 0.5, r * 0.18, r * 0.08, 0, r * 0.2], ['#6a1c10', '#a83a1a', '#d86a2a'][i % 3]); poly(c, [-r * 0.08, r * 0.06, -r * 0.06, -r * 0.36, r * 0.02, -r * 0.38, r * 0.02, r * 0.06], mix('#ff9a4a', K.pal.light, 0.3)); c.restore(); } if (!h) { disc(c, 0, 0, r * 0.5, '#2a0a0a'); [-1, 1].forEach(function (k) { poly(c, [k * r * 0.08, -r * 0.02, k * r * 0.34, -r * 0.16, k * r * 0.3, r * 0.04], '#ffd070'); }); } },
    spy: function (c, K, r, h) { var i; for (i = 3; i >= 0; i--) { disc(c, i * r * 0.16 + 4, i * r * 0.1 + 5, r * (1.3 + i * 0.1), '#14100e'); disc(c, i * r * 0.16, i * r * 0.1, r * (1.26 + i * 0.1), i % 2 ? '#8a5a2a' : '#d8a04a'); } ring(c, -2, -2, r * 1.14, '#ffe8b0', r * 0.05); c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip(); disc(c, 0, 0, r, '#a8c8d0'); poly(c, [-r, r * 0.3, -r * 0.2, r * 0.16, r, r * 0.34, r, r, -r, r], '#d8b080'); poly(c, [-r, r * 0.5, r * 0.1, r * 0.3, r, r * 0.6, r, r, -r, r], '#a87a50'); try { drawKitTiny(c, K, r * 0.1, r * 0.42, r * 0.052); } catch (e) { } poly(c, [-r * 0.9, -r * 0.5, -r * 0.4, -r * 0.9, r * 0.2, r, -r * 0.3, r], rgba('#ffffff', 0.2)); c.strokeStyle = rgba('#20303a', 0.7); c.lineWidth = 2; line(c, -r, 0, r, 0, rgba('#20303a', 0.5), 1.5); line(c, 0, -r, 0, r, rgba('#20303a', 0.5), 1.5); if (h) { for (i = 0; i < 9; i++) line(c, r * 0.24, -r * 0.2, r * 0.24 + Math.cos(i * 0.72) * r * 1.6, -r * 0.2 + Math.sin(i * 0.72) * r * 1.6, '#f4fbff', 3); } c.restore(); if (h) { var u = K.time % 1.5; if (u < 0.12 || (u > 0.3 && u < 0.42) || (u > 0.6 && u < 0.72)) glow(c, -r * 0.3, -r * 0.3, r * 1.6, '#ffffff', 0.9); } },
    prop: function (c, K, r, h) { var i, a = h ? 0.3 + K.time * Math.max(0, 5 - K.time * 3) : K.time * 38; for (i = 0; i < 16; i++) { c.save(); c.rotate(i / 16 * TAU); poly(c, [-r * 0.22, -r * 1.7, r * 0.2, -r * 1.76, r * 0.1, -r * 0.5, -r * 0.1, -r * 0.5], i % 2 ? '#5a4c3a' : '#3a3230'); rect(c, -r * 0.14, -r * 1.5, r * 0.04, r * 0.9, '#a89878'); c.restore(); } ring(c, 0, 0, r * 1.78, '#241c1a', r * 0.16); ring(c, -3, -3, r * 1.72, '#c8a050', r * 0.04); if (!h) { disc(c, 0, 0, r * 2.3, rgba('#ffe0a0', 0.12)); for (i = 0; i < 9; i++) { c.fillStyle = rgba(i % 2 ? '#ffe8b8' : '#6a5030', 0.2); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * 2.3, a + i * 0.7, a + i * 0.7 + 0.32); c.fill(); } } else for (i = 0; i < 3; i++) { c.save(); c.rotate(a + i * TAU / 3); poly(c, [-r * 0.14, 0, -r * 0.2, -r * 1.2, r * 0.1, -r * 2, r * 0.5, -r * 2.2, r * 0.3, -r * 1.3, r * 0.14, 0], '#8a7850'); poly(c, [-r * 0.14, 0, -r * 0.2, -r * 1.2, -r * 0.02, -r * 1.6, 0, 0], '#d8c088'); poly(c, [r * 0.1, -r * 2, r * 0.5, -r * 2.2, r * 0.42, -r * 1.8], '#c83a2a'); c.restore(); } disc(c, 0, 0, r * 0.42, '#241c1a'); disc(c, -2, -3, r * 0.36, '#c8a050'); disc(c, -r * 0.08, -r * 0.1, r * 0.16, '#fff0c0'); },
    watch: function (c, K, r, h) { var i, j, a = -K.time * 0.5; c.strokeStyle = '#a8b0b8'; c.lineWidth = 9; for (i = 0; i < 9; i++) { c.beginPath(); c.ellipse(-r * 1.2 - i * r * 0.36, -r * 1.3 - Math.sin(i * 0.5) * r * 0.5, r * 0.2, r * 0.11, i % 2 ? 0.5 : -0.4, 0, TAU); c.stroke(); } rr(c, -r * 0.2, -r * 1.56, r * 0.4, r * 0.5, 8, '#8a929a'); disc(c, r * 0.08, r * 0.1, r * 1.24, '#121418'); disc(c, 0, 0, r * 1.2, '#8a929a'); ring(c, -2, -3, r * 1.12, '#f0f4f8', r * 0.07); disc(c, 0, 0, r, '#d8d4c8'); disc(c, r * 0.04, r * 0.05, r * 0.92, '#f4efe0'); for (i = 0; i < 60; i++) { c.save(); c.rotate(i / 60 * TAU); rect(c, -1.5, -r * 0.92, 3, r * (i % 5 ? 0.06 : 0.18), i ? '#2a2a34' : '#a82a1e'); c.restore(); } [[-0.105 + Math.floor(K.time * 2) * -0.004, 0.76, 0.05, '#1c1c26'], [-0.0087, 0.48, 0.075, '#1c1c26'], [a * 4, 0.82, 0.018, '#a82a1e']].forEach(function (q) { c.save(); c.rotate(q[0]); poly(c, [-r * q[2], r * 0.12, -r * q[2] * 0.6, -r * q[1], r * q[2] * 0.6, -r * q[1], r * q[2], r * 0.12], q[3]); c.restore(); }); disc(c, 0, 0, r * 0.07, '#a82a1e'); if (h) { poly(c, [r * 0.1, -r * 0.2, r * 0.9, -r * 0.5, r * 0.96, r * 0.1], rgba('#20242c', 0.35)); for (i = 0; i < 9; i++) line(c, r * 0.16, r * 0.1, r * 0.16 + Math.cos(i * 0.71) * r * (0.7 + hash(i) * 0.5), r * 0.1 + Math.sin(i * 0.71) * r * (0.6 + hash(i) * 0.3), '#ffffff', 2.6); } else poly(c, [-r * 0.8, -r * 0.3, -r * 0.3, -r * 0.8, r * 0.2, -r * 0.84, -r * 0.72, r * 0.2], rgba('#ffffff', 0.45)); },
    dial: function (c, K, r, h) { var i, a = -K.time * (h ? 0 : 5 + K.time * 4); disc(c, r * 0.08, r * 0.1, r * 1.2, 'rgba(6,2,10,0.7)'); disc(c, 0, 0, r * 1.16, '#6a4a1c'); ring(c, 0, 0, r * 1.08, '#e8c070', r * 0.08); disc(c, 0, 0, r, h ? '#8a8078' : '#e8dcc0'); disc(c, r * 0.05, r * 0.06, r * 0.9, h ? '#a89c90' : '#fff4d8'); for (i = 0; i < 12; i++) { c.save(); c.rotate(i / 12 * TAU); rect(c, -r * (i % 3 ? 0.015 : 0.035), -r * 0.92, r * (i % 3 ? 0.03 : 0.07), r * (i % 3 ? 0.12 : 0.2), '#2a1a30'); c.restore(); } if (!h) { [[a, 0.84, 0.08], [a * 0.3 + 1, 0.56, 0.11]].forEach(function (q) { c.save(); c.rotate(q[0]); poly(c, [-r * q[2], 0, 0, -r * q[1], r * q[2], 0, 0, r * 0.2], '#1c1026'); poly(c, [0, -r * q[1], r * q[2], 0, r * 0.02, 0], '#a88ac8'); c.restore(); }); glow(c, 0, 0, r * 2, '#a864ff', 0.4); } else { for (i = 0; i < 5; i++) line(c, r * 0.1, 0, Math.cos(i * 1.3) * r * 0.9, Math.sin(i * 1.3) * r * 0.9, rgba('#2a1a30', 0.7), r * 0.025); [[0.7, 1.5, 0.6], [-0.9, 1.4, 2.2]].forEach(function (q) { c.save(); c.translate(r * q[0], r * q[1]); c.rotate(q[2]); poly(c, [-r * 0.07, r * 0.3, 0, -r * 0.4, r * 0.07, r * 0.3], '#1c1026'); c.restore(); }); } disc(c, 0, 0, r * 0.08, '#c8a050'); },
    keyhole: function (c, K, r) { var L = K.pal.light, i; poly(c, [-r * 12, -r * 9, r * 12, -r * 9, r * 12, r * 9, -r * 12, r * 9], '#1c1822'); poly(c, [-r * 12, -r * 9, -r * 3, -r * 9, -r * 5, r * 9, -r * 12, r * 9], '#322c3a'); poly(c, [-r * 1.4, -r * 9, 0, -r * 9, -r * 1.6, r * 9, -r * 3.2, r * 9], mix('#6a6070', L, 0.25)); for (i = 0; i < 10; i++) disc(c, -r * 10 + i * r * 2.2, -r * 5, r * 0.34, i < 4 ? '#a89aa8' : '#3a3240'); disc(c, 0, 0, r * 1.7, '#8a6a2a'); disc(c, -r * 0.1, -r * 0.1, r * 1.5, '#d8a84a'); disc(c, r * 0.05, r * 0.05, r * 1.22, '#6a4a1c'); disc(c, 0, 0, r, '#050308'); poly(c, [-r * 0.3, 0, r * 0.3, 0, r * 0.5, r * 1.4, -r * 0.5, r * 1.4], '#050308'); c.strokeStyle = '#fff0c0'; c.lineWidth = r * 0.1; c.beginPath(); c.arc(0, 0, r * 1.55, PI, PI * 1.6); c.stroke(); }
  };
  function drawKitTiny(c, K, x, y, s) { var L = '#2a1c18'; ring(c, x - s * 1.6, y, s * 1.1, L, s * 0.3); ring(c, x + s * 1.6, y, s * 1.1, L, s * 0.3); line(c, x - s * 1.6, y, x, y - s * 1.6, '#3f8a4a', s * 0.4); line(c, x, y - s * 1.6, x + s * 1.6, y, '#3f8a4a', s * 0.4); poly(c, [x - s * 0.8, y - s * 1.6, x - s * 0.2, y - s * 3.8, x + s * 0.8, y - s * 3.6, x + s * 0.3, y - s * 1.4], '#8a6a48'); disc(c, x + s * 0.5, y - s * 4.4, s * 0.8, '#a8703a'); poly(c, [x, y - s * 3.8, x - s * 2.6, y - s * 4, x - s * 2.4, y - s * 3.3, x, y - s * 3.2], '#c0392b'); }
  set('emblem', function (c, K, o) { var f = EMB[o.k]; if (!f) return; c.save(); c.translate(X(K, o.x, 0.62), o.y == null ? 324 : o.y); f(c, K, o.r || 108, !!o.hurt); c.restore(); }, { live: true });
  set('scanline', function (c, K, o) {   // a bright bar, first still, then it grows and wipes to the left; the figure stands behind it
    var u = smooth((K.time - 0.6) / 0.5), v = smooth((K.time - 1.0) / 1.9), x = lerp(X(K, o.x, 0.6), -60, v), y = o.y || 288, h = lerp(72, 1100, u), C = o.col || '#7df9ff'; glow(c, x, y, 130 + 160 * u, C, 0.8); c.fillStyle = vgrad(c, y - h / 2, y + h / 2, [rgba(C, 0), C, C, rgba(C, 0)]); c.fillRect(x - 5, y - h / 2, 10, h); c.fillStyle = rgba('#ffffff', 0.9); c.fillRect(x - 1.5, y - h * 0.4, 3, h * 0.8); if (u > 0.2) { c.fillStyle = hgrad(c, x, x + 260, [rgba(C, 0.3), rgba(C, 0)]); c.fillRect(x, -MY, 260, H + 2 * MY); }
  }, { live: true });
  insert('ganeye', function (c, K) {       // the eye of the boy; while we look, it grows old and gets its brass ring
    var t = K.time, u = smooth((t - 0.9) / 1.6), i, sk = mix('#c89468', '#8a7484', u), T = tones(sk, K), C = '#c9973f', a; poly(c, [-900, -500, 900, -500, 900, 500, -900, 500], T.sh); poly(c, [-900, -500, 60, -500, -60, -210, -420, -60, -900, 60], T.mid); poly(c, [-900, 120, -380, 170, 0, 230, 260, 500, -900, 500], T.li); poly(c, [-620, 210, -260, 236, -40, 320, -300, 420, -640, 380], T.hi); poly(c, [330, -500, 900, -500, 900, 500, 420, 500, 520, 60], T.dk);
    for (i = 0; i < 46; i++) { c.fillStyle = rgba([T.hi, T.dk, T.li, T.sh][i % 4], 0.24); brush(c, (hash(i) - 0.5) * 1500, (hash(i * 3) - 0.5) * 860, 90 + hash(i * 5) * 170, 9 + hash(i * 7) * 22, -0.3 + hash(i * 9) * 0.8, i); }
    if (u > 0) { c.globalAlpha = u; for (i = 0; i < 7; i++) { c.strokeStyle = rgba(T.dk, 0.75); c.lineWidth = 7 - i * 0.5; c.beginPath(); c.moveTo(-380 - i * 14, 40 + i * 30); c.quadraticCurveTo(-60, 190 + i * 34, 340 + i * 12, 70 + i * 36); c.stroke(); } for (i = 0; i < 4; i++) line(c, 380, -30 + i * 26, 560 + i * 12, -90 + i * 62, T.dk, 6); c.globalAlpha = 1; }
    c.save(); c.beginPath(); c.moveTo(-330, 34); c.quadraticCurveTo(-120, -178, 90, -164); c.quadraticCurveTo(250, -140, 336, 6); c.quadraticCurveTo(140, 156, -60, 146); c.quadraticCurveTo(-230, 130, -330, 34); c.clip(); rect(c, -340, -200, 700, 380, '#efe2cc'); poly(c, [90, -200, 360, -200, 360, 180, 130, 180, 190, 0], '#a898a4'); poly(c, [-340, 20, -280, 10, -290, 70, -340, 80], '#c86a5a');
    var ex = Math.sin(t * 0.6) * 5; disc(c, ex, -4, 150, '#3a2408'); disc(c, ex, -4, 140, C); for (i = 0; i < 40; i++) { a = i / 40 * TAU; line(c, ex + Math.cos(a) * 58, -4 + Math.sin(a) * 58, ex + Math.cos(a) * (100 + hash(i) * 34), -4 + Math.sin(a) * (100 + hash(i) * 34), i % 3 ? mix(C, '#fff0b0', 0.4) : mix(C, '#3a1c04', 0.45), 5); } c.save(); c.globalAlpha = u; for (i = 0; i < 12; i++) { a = i / 12 * TAU; line(c, ex + Math.cos(a) * 112, -4 + Math.sin(a) * 112, ex + Math.cos(a) * 134, -4 + Math.sin(a) * 134, '#241208', i % 3 ? 5 : 10); } c.restore();
    disc(c, ex, -4, 60 - 8 * u, '#0c0608'); c.save(); c.translate(ex, -4); [[-0.105 - Math.floor(t * 4) * 0.02, 126, 6], [-0.0087, 80, 9]].forEach(function (q) { c.save(); c.globalAlpha = u; c.rotate(q[0]); poly(c, [-q[2], 14, -q[2] * 0.5, -q[1], q[2] * 0.5, -q[1], q[2], 14], '#1c0e08'); poly(c, [-q[2], 14, -q[2] * 0.5, -q[1], 0, -q[1], 0, 14], '#ffe8a8'); c.restore(); }); c.restore(); rect(c, ex - 74, -84, 34, 34, '#fffdf4'); rect(c, ex + 40, 46, 14, 14, rgba('#ffe8c0', 0.8)); c.fillStyle = vgrad(c, -190, -40, [rgba('#1c1018', 0.75), rgba('#1c1018', 0)]); c.fillRect(-340, -200, 700, 170);
    ell(c, 40, 132, 260, 16, rgba('#fff4e0', 0.7)); c.restore();
    c.strokeStyle = '#20100e'; c.lineWidth = 16; c.beginPath(); c.moveTo(-336, 36); c.quadraticCurveTo(-120, -184, 90, -168); c.quadraticCurveTo(256, -144, 344, 4); c.stroke(); for (i = 0; i < 13; i++) poly(c, [40 + i * 24, -168 + i * i * 0.9, 56 + i * 24, -164 + i * i * 0.95, 80 + i * 28, -216 + i * i * 0.96], '#20100e'); line(c, -300, 60, -60, 150, rgba('#20100e', 0.6), 6);
    var td = clamp((t - 0.1) / 2.6, 0, 1); poly(c, [262, 78, 280, 74, 292 + td * 14, 90 + td * 260, 270 + td * 12, 92 + td * 262], rgba('#fff4e0', 0.4)); ell(c, 282 + td * 12, 92 + td * 262, 13, 19, rgba('#ffffff', 0.85)); ell(c, 286 + td * 12, 97 + td * 262, 8, 11, rgba('#c8a070', 0.8));
    if (u > 0) { c.globalAlpha = u; for (i = 0; i < 30; i++) { c.save(); c.rotate(i / 30 * TAU + t * 0.12); poly(c, [-22, -408, 22, -408, 14, -448, -14, -448], i % 2 ? '#8a5a1e' : '#b8863c'); c.restore(); } ring(c, 5, 7, 392, '#1c0e08', 40); ring(c, 0, 0, 390, '#a8742c', 30); ring(c, -3, -4, 398, '#ffe0a0', 5); c.globalAlpha = 1; }
  });
  set('redlake', function (c, K, o) { var x = X(K, o.x, 0.5), y = o.y || 446, r = o.r || 108, i, f = 0.85 + 0.15 * Math.sin(K.time * 1.6); var cool = o.cool ? smooth((K.time - 0.5) / o.cool) : 0; glow(c, x, y, r * 4, mix('#ff4a20', '#3a8aa0', cool), 0.5 * f); ell(c, x + 6, y + 14, r * 1.62, r * 1.05, K.pal.ink); ell(c, x, y, r * 1.5, r, mix('#5a120a', '#0a2a3a', cool)); ell(c, x, y + 4, r * 1.38, r * 0.88, mix('#b82a12', '#1e5a70', cool)); ell(c, x - r * 0.1, y, r * 1.05, r * 0.6, mix('#ff6a2a', '#3a8aa0', cool)); ell(c, x - r * 0.2, y - 6, r * 0.6, r * 0.26, mix('#ffc070', '#a8e0e8', cool)); if (o.crack) { c.strokeStyle = '#fff8e8'; c.lineWidth = 7; c.beginPath(); for (i = 0; i < 9; i++) c.lineTo(x - r * 1.3 + i * r * 0.325, y + (hash(i * 3) - 0.5) * r * 0.5); c.stroke(); } for (i = 0; i < 16; i++) { var a = i / 16 * TAU, b = 0.5 + 0.5 * hash(i); c.strokeStyle = rgba(i % 2 ? '#ffd890' : '#5a120a', 0.5); c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, r * 1.4 * b, r * 0.9 * b, 0, a + K.time * 0.1, a + 0.7 + K.time * 0.1); c.stroke(); } }, { live: true });
  set('shade', function (c, K, o) { var u = smooth(K.time / (o.d || 2.4)), x = X(K, o.x, 0.6), y = o.y || 432, r = (o.r || 144) * (0.4 + 0.6 * u), i, P = []; for (i = 0; i < 22; i++) P.push(x + Math.cos(i / 22 * TAU) * r * (1.9 + 0.3 * hash(i)), y + Math.sin(i / 22 * TAU) * r * (0.9 + 0.2 * hash(i * 3))); poly(c, P, rgba(K.pal.ink, 0.66)); poly(c, [x - r * 0.5, y - r * 0.8, x - r * 0.3, y - r * 1.7, x + r * 0.4, y - r * 1.7, x + r * 0.6, y - r * 0.8], rgba(K.pal.ink, 0.66)); }, { live: true });
  set('lantern', function (c, K, o) { var x = X(K, o.x, 0.7), y = o.y || 360, r = o.r || 20, f = 0.85 + 0.15 * Math.sin(K.time * 5) * Math.sin(K.time * 3.1); glow(c, x, y, r * 9, o.col || '#E8923A', 0.6 * f); poly(c, [x - r * 0.7, y - r * 0.7, x, y - r * 1.2, x + r * 0.7, y - r * 0.7, x + r * 0.6, y + r * 0.9, x - r * 0.6, y + r * 0.9], '#2a1812'); poly(c, [x - r * 0.45, y - r * 0.6, x + r * 0.45, y - r * 0.6, x + r * 0.4, y + r * 0.7, x - r * 0.4, y + r * 0.7], '#ffd890'); if (o.sea) for (var i = 0; i < 9; i++) ell(c, x + Math.sin(K.time * 1.6 + i) * 6, o.sea + i * 13, r * (1.5 - i * 0.12) * (0.6 + 0.4 * hash(i + Math.floor(K.time * 6))), 2.6, rgba('#ffb860', 0.6 - i * 0.06)); }, { live: true });
  set('litwindow', function (c, K, o) {    // the kitchen window from outside, at night; Nonna behind the glass. tree: false after the fire (then a stump)
    var x = X(K, o.x, 0.62), y = o.y || 360, h = o.h || 360, w = h * 0.86, st = mix(K.pal.stone, K.pal.ink, 0.45), i, j, t = twos(K.time);
    rect(c, -MX, -MY, K.W + 2 * MX, H + 2 * MY, mix(st, K.pal.ink, 0.3)); for (i = -1; i < 11; i++) for (j = -1; j < 12; j++) { var bx = i * 150 - (j & 1) * 75, by = j * 68, dd = Math.hypot(bx + 70 - x, by + 30 - y); poly(c, [bx + 3, by + 3, bx + 146, by + 2, bx + 145, by + 64, bx + 4, by + 65], mix(mix(st, K.pal.ink, 0.2 + 0.35 * hash(i * 3 + j * 7)), '#E8923A', clamp(0.42 - dd / 1100, 0, 0.36))); }
    rect(c, x - w / 2 - 20, y - h / 2 - 20, w + 40, h + 40, mix(st, '#ffd8a0', 0.3)); c.save(); c.beginPath(); c.rect(x - w / 2, y - h / 2, w, h); c.clip(); c.fillStyle = vgrad(c, y - h / 2, y + h / 2, ['#c8702a', '#ffb860', '#e8923a']); c.fillRect(x - w / 2, y - h / 2, w, h); for (i = 0; i < 7; i++) rr(c, x - w * 0.45 + i * w * 0.14, y - h * 0.36 - hash(i) * 12, w * 0.08, h * 0.1 + hash(i) * 12, 4, '#7a3c1c'); rect(c, x - w * 0.5, y - h * 0.25, w, 6, '#6a3418');
    person(c, x + w * 0.06, y + h * 1.02, h * 0.56, t, { cast: 'nonna', ex: 'worry', dt: K.dt, coat: '#6a4478', hair: '#e8d8c8', bun: 1, tall: 1.6, arm: 0.34 + 0.08 * Math.sin(t * 2) }); for (i = 0; i < 6; i++) { var f = (K.time * 0.2 + i / 6) % 1; puff(c, x - w * 0.24 + Math.sin(K.time + i) * 12, y + h * 0.4 - f * h * 0.6, 20 + f * 34, 20 + f * 30, '#fff0d8', 0.3 * Math.sin(f * PI)); } c.restore();
    rect(c, x - 5, y - h / 2, 10, h, '#3a2018'); rect(c, x - w / 2, y - 5, w, 10, '#3a2018'); rect(c, x - w / 2 - 34, y + h / 2 + 18, w + 68, 18, mix(st, '#ffd8a0', 0.45)); glow(c, x, y, h * 1.5, '#E8923A', 0.5);
  }, { live: true });
  set('whitedoor', function (c, K, o) { var x = X(K, o.x, 0.5), h = o.h || 432, y = (o.y || 360) + h / 2, w = h * 0.34, u = o.at == null ? 1 : outC(clamp((K.time - o.at) / 0.3, 0, 1));
    if (arts('special/door', 'special/door_l')) {      // painted: stones, light inside, two wings that swing open
      var s = h / 183, D = RB.paint.drawArt; glow(c, x, y - h / 2, h * 1.7, '#fff4e0', 0.6 * u); D(c, 'special/door', x, y, { scale: s / 1.6 });
      c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); c.moveTo(-49, 0); c.lineTo(-49, -134); c.arc(0, -134, 49, PI, 0); c.lineTo(49, 0); c.closePath(); c.clip(); [-1, 1].forEach(function (d) { c.save(); c.translate(d * 49, 0); c.scale(-d * (1 - 0.86 * u), 1); D(c, 'special/door_l', 0, 0, { scale: 1 / 1.6 }); if (u > 0) { c.globalAlpha = 0.35 * u; c.fillStyle = '#ffd48c'; c.fillRect(0, -190, 49, 190); } c.restore(); }); c.restore();
      glow(c, x, y - h / 2, h * 1.1, '#fff4e0', 0.5 * u); c.save(); c.globalCompositeOperation = 'lighter'; poly(c, [x - w * 0.8, y, x + w * 0.8, y, x + w * 3, H + MY, x - w * 3, H + MY], rgba('#fff0d8', 0.3 * u)); c.restore(); return;
    }
    poly(c, [x - w * 1.16, y, x - w * 1.16, y - h * 0.62, x - w * 0.6, y - h * 1.04, x + w * 0.6, y - h * 1.04, x + w * 1.16, y - h * 0.62, x + w * 1.16, y], mix(K.pal.ink, K.pal.stone, 0.5)); c.save(); c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w, y - h * 0.62); c.quadraticCurveTo(x - w * 0.7, y - h, x, y - h); c.quadraticCurveTo(x + w * 0.7, y - h, x + w, y - h * 0.62); c.lineTo(x + w, y); c.closePath(); c.clip(); rect(c, x - w, y - h, w * 2, h, '#fffaf0'); if (u < 1) poly(c, [x - w + 2 * w * u, y, x - w + 2 * w * u, y - h, x + w, y - h, x + w, y], '#5a3a28'); c.restore(); glow(c, x, y - h / 2, h * 1.6, '#fff4e0', 0.8 * u); c.save(); c.globalCompositeOperation = 'lighter'; poly(c, [x - w, y, x + w, y, x + w * 3, H + MY, x - w * 3, H + MY], rgba('#fff0d8', 0.35 * u)); c.restore(); }, { live: true });
  insert('page', function (c, K, o) {      // the torn page of the cook's book: two o'clock
    var L = K.pal.light, i, b = Math.sin(K.time * 2.1) * 3; c.rotate(-0.06); poly(c, [-260, -230, 180, -262, 214, -236, 236, 170, 190, 196, 150, 178, 96, 214, 40, 186, -30, 222, -96, 190, -160, 214, -250, 180], '#d8bc8a'); poly(c, [-250, -222, 60, -246, 20, 180, -30, 210, -96, 180, -160, 202, -240, 172], '#f0dcae'); poly(c, [236, 170, 190, 196, 150, 178, 170, 120, 232, 60], '#8a6440');
    for (i = 0; i < 9; i++) { var y = -170 + i * 40; if (i > 2 && i < 7) { line(c, 40, y, 40 + 90 + hash(i) * 60, y - 6, rgba('#4a2c1c', 0.6), 5); } else line(c, -210, y, 60 + hash(i) * 110, y - 14, rgba('#4a2c1c', 0.6), 5); }
    disc(c, -90, 10, 92, rgba('#8a2a1c', 0.2)); ring(c, -90, 10, 88, '#6a2018', 8); for (i = 0; i < 12; i++) line(c, -90 + Math.cos(i / 12 * TAU) * 70, 10 + Math.sin(i / 12 * TAU) * 70, -90 + Math.cos(i / 12 * TAU) * 82, 10 + Math.sin(i / 12 * TAU) * 82, '#4a2018', i % 3 ? 4 : 8); line(c, -90, 10, -90, -56, '#3a1410', 8); line(c, -90, 10, -90 + 40, 10 - 23, '#3a1410', 11); disc(c, -90, 10, 8, '#3a1410'); c.font = '700 58px Rubik, sans-serif'; c.textAlign = 'left'; c.fillStyle = '#6a2018'; c.fillText('2:00', 36, -96);
    [[-300, 250, 0.35, 1], [250, 250, -0.4, -1]].forEach(function (q, n) { c.save(); c.translate(q[0], q[1] + b); c.rotate(q[2]); c.scale(q[3], 1); poly(c, [-150, 320, -120, 40, -60, -40, 20, -60, 70, -20, 60, 60, 40, 320], '#4a2e1e'); poly(c, [-120, 40, -60, -40, 20, -60, 26, -44, -50, -20, -100, 60], n ? '#7a5236' : mix('#c08a5a', L, 0.3)); poly(c, [0, -58, 60, -110, 92, -92, 60, -20, 20, 10], '#5a3a26'); for (i = 0; i < 3; i++) line(c, -90 + i * 34, 10 - i * 14, -76 + i * 34, 90, '#2a1812', 6); c.restore(); });
  }, 0.52, 350);
  insert('pottop', function (c, K, o) {    // the pot from straight above, steam turning
    var r = 266, i, a, f; disc(c, 14, 22, r * 1.14, 'rgba(10,4,8,0.5)'); [-1, 1].forEach(function (k) { rr(c, k * r * 1.12 - 36, -46, 72, 92, 26, '#6a1c14'); }); disc(c, 0, 0, r * 1.06, '#8a2a1a'); ring(c, -3, -3, r * 1.02, '#e88a5a', 9); disc(c, 0, 0, r * 0.94, '#3a120a'); disc(c, 0, 0, r * 0.88, '#a8561e'); for (i = 0; i < 64; i++) { a = hash(i) * TAU + K.time * 0.12; f = Math.sqrt(hash(i * 3)) * r * 0.78; var q = 12 + hash(i * 5) * 22; ell(c, Math.cos(a) * f, Math.sin(a) * f, q * 1.2, q * 0.8, ['#e0a83a', '#c8602a', '#6a8a2a', '#f0cc70', '#b03a1e', '#7a3a18'][i % 6], a); ell(c, Math.cos(a) * f - q * 0.3, Math.sin(a) * f - q * 0.3, q * 0.4, q * 0.2, 'rgba(255,244,214,0.6)', a); }
    for (i = 0; i < 22; i++) { f = (i / 22 + K.time * 0.1) % 1; a = i * 2.4 - K.time * 0.9 - f * 3; puff(c, Math.cos(a) * f * r * 1.1, Math.sin(a) * f * r * 1.1, 60 + f * 90, 44 + f * 60, '#fff0dc', 0.3 * Math.sin(f * PI)); }
  }, 0.64, 360);

  // ---- portraits: head and shoulders in the light of one lamp. who: hero | nonna | guze | (register more with RB.cine.bust)
  var BUST = {};
  function skin(c, x, y, w, h, r, col, K, L) { rr(c, x, y, w, h, r, hgrad(c, x, x + w, L ? [mix(col, K.pal.light, 0.35), col, mix(col, K.pal.ink, 0.62)] : [mix(col, K.pal.ink, 0.62), col, mix(col, K.pal.light, 0.35)])); }
  function lr(c, x0, x1, L, cols) { return hgrad(c, x0, x1, L ? cols : cols.slice().reverse()); }
  // Faces are built from planes of light: the lit half warm, the other half a cool shape, one hard edge between them.
  // u < 0 is always the lit side; m turns that into left or right. Body and head are painted once (cached), eyes, brows and mouth live.
  function tones(col, K) { var cool = mix(K.pal.ink, '#2c3a5e', 0.45); return { hi: mix(col, mix(K.pal.light, '#ffffff', 0.25), 0.6), li: mix(col, K.pal.light, 0.3), mid: mix(col, K.pal.haze, 0.12), sh: mix(mix(col, K.pal.haze, 0.2), cool, 0.52), dk: mix(col, cool, 0.78), bo: mix(mix(col, K.pal.haze, 0.5), cool, 0.2) }; }
  function pl(c, m, p, col) { c.fillStyle = col; c.beginPath(); for (var i = 0; i < p.length; i += 2) c.lineTo(p[i] * m, p[i + 1]); c.closePath(); c.fill(); }
  function strand(c, m, x0, y0, cx, cy, x1, y1, w, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x0 * m, y0); c.quadraticCurveTo((cx - w) * m, cy, x1 * m, y1); c.quadraticCurveTo((cx + w) * m, cy, (x0 + w * 0.9) * m, y0); c.fill(); }
  function head(c, K, m, col, j) {      // j: width of the jaw 0.7 … 1.15
    var T = tones(col, K);
    pl(c, m, [-34 * j, 130, 46 * j, 130, 66 * j, 230, -60 * j, 230], T.dk); pl(c, m, [-34 * j, 150, -6, 178, -10, 230, -60 * j, 230], T.sh);
    pl(c, m, [-104, -112, -118, -30, -112, 58, -84 * j, 128, -40 * j, 176, 0, 188, 42 * j, 176, 86 * j, 128, 112, 58, 118, -30, 104, -112], T.mid);
    pl(c, m, [18, -112, 26, -52, 14, -26, 30, 4, 22, 24, 52, 40, 34, 78, 48, 108, 24, 148, 4, 188, 42 * j, 176, 86 * j, 128, 112, 58, 118, -30, 104, -112], T.sh);          // the shadow half is one shape
    pl(c, m, [84, -104, 74, -40, 92, 20, 80, 78, 86 * j, 128, 112, 58, 118, -30, 104, -112], T.dk); pl(c, m, [104, 40, 112, 58, 86 * j, 128, 56 * j, 164, 74 * j, 116], T.bo);        // bounce light on the jaw
    pl(c, m, [-100, -100, -8, -106, 2, -62, -46, -56, -92, -44, -110, -40], T.li); pl(c, m, [-88, -96, -30, -100, -40, -72, -84, -62], T.hi);                       // brow plane
    pl(c, m, [-108, 14, -72, 24, -38, 40, -46, 78, -78, 104, -100, 62], T.li); pl(c, m, [-94, 20, -62, 28, -56, 50, -82, 56], T.hi);                                   // cheek
    pl(c, m, [-96, -34, -20, -38, -12, -8, -30, 16, -78, 16, -102, -6], T.sh); pl(c, m, [22, -38, 92, -36, 98, -4, 78, 18, 32, 16, 18, -8], T.dk);                    // eye sockets
    pl(c, m, [-16, -40, 4, -44, 8, 34, -4, 56, -24, 46, -14, 10], T.li); pl(c, m, [-10, -20, 1, -24, 3, 34, -10, 42], T.hi); pl(c, m, [6, -40, 18, -16, 34, 44, 24, 62, -6, 58, 8, 34], T.dk); ell(c, -13 * m, 55, 7, 4, T.dk);      // nose
    pl(c, m, [-46, 92, -14, 82, -4, 88, -6, 98, -40, 104], T.sh); pl(c, m, [-40, 142, -2, 138, 2, 176, -30, 170], T.li); pl(c, m, [-34, 128, 30, 126, 14, 140, -20, 140], T.sh);     // mouth plane, chin
    return T;
  }
  // brow inner / outer height, lid (< 0 wide, 1 closed), corners of the mouth, iris, jaw open 0..1, lower lid 0..1, one-sidedness 0..1, lips pressed 0..1
  var EX = {
    neutral: [-2, 0, 0.12, 2, 1, 0, 0.1, 0.4, 0], happy: [-4, 1, 0.12, 13, 1.06, 0.12, 0.6, 0.45, 0], sad: [-16, 9, 0.3, -11, 1, 0, 0.1, 0.25, 0.3], angry: [14, -6, 0.22, -8, 0.88, 0, 0.55, 0.2, 0.7], shock: [-18, -13, -0.28, -3, 0.7, 0.8, 0, 0.15, 0],
    tired: [-3, 7, 0.46, -4, 1, 0, 0.15, 0.3, 0], sly: [5, -8, 0.36, 9, 1, 0, 0.45, 1, 0], worry: [-13, 4, -0.05, -5, 0.95, 0, 0.2, 0.35, 0.8], scared: [-17, -4, -0.3, -9, 0.66, 0.28, 0.1, 0.2, 0], tender: [-8, 2, 0.24, 7, 1.16, 0.04, 0.35, 0.6, 0],
    firm: [9, -1, 0.14, -2, 0.95, 0, 0.35, 0.25, 0.7], swallow: [-9, 5, 0.5, -6, 1, 0, 0.3, 0.3, 1], smile: [-3, -3, 0.16, 9, 1.05, 0, 0.45, 1, 0], pain: [15, 2, 0.78, -9, 1, 0.22, 0.8, 0.5, 0], proud: [-3, -5, 0.3, 7, 1, 0, 0.3, 0.4, 0.2], cry: [-19, 8, 0.4, -12, 1, 0.2, 0.55, 0.3, 0]
  };
  function exOf(o, d, t) { var v = exRaw(o, d, t); return o.who === 'hero' ? [v[0] * 1.35, v[1] * 1.4, v[2], v[3] * 1.35, v[4], Math.min(1, v[5] * 1.2), v[6], v[7], v[8]] : v; }
  function exRaw(o, d, t) {
    var q = o.ex || d || 'neutral', a, b, i, u; if (typeof q === 'string') return EX[q] || EX.neutral; a = EX[q[0]] || EX.neutral;
    for (i = 1; i < q.length - 1; i += 2) { if (t < q[i]) break; b = EX[q[i + 1]] || EX.neutral; u = clamp((t - q[i]) / 0.4, 0, 1); u = 1 + 1.4 * Math.pow(u - 1, 3) + 0.4 * Math.pow(u - 1, 2); a = a.map(function (v, k) { return v + (b[k] - v) * u; }); } return a;      // a small overshoot, then rest
  }
  function eyes(c, K, m, o, E) {     // E: {T, iris, brow, bw, y}
    var x0 = exOf(o, E.ex, K.time), t = K.time, tn = o.turnL || 0, bl = o.blink === false ? 0 : ((t * 0.29 + (E.p || 0)) % 1 < 0.03 ? 1 : 0), L = K.pal.light, dk = '#1c1016', y = E.y || -8, sc = E.es || 1, lk = (o.look || 0) * 8 + Math.sin(t * 0.6) * 1.2 + (Math.sin(t * 1.7) > 0.93 ? 3 : 0), i;
    [-1, 1].forEach(function (k) {
      var w1 = k > 0 ? 1 - x0[7] * 0.45 : 1, x = [x0[0] * w1, x0[1] * (k > 0 ? 1 - x0[7] * 0.7 : 1), x0[2] * (k > 0 ? 1.1 : 1), x0[3], x0[4]], cx = k * 50, sh = k > 0, lid = clamp(bl ? 1 : x[2], -0.3, 1), up = lid < 0 ? 5 : 0; c.save(); c.translate(cx * m, y); c.scale(m * k * sc, sc);           // the inner corner is at -x now
      c.beginPath(); c.moveTo(-28, 5); c.lineTo(-15, -11 - up); c.lineTo(8, -15 - up); c.lineTo(29, -3); c.lineTo(17, 11); c.lineTo(-8, 13); c.closePath(); c.save(); c.clip();
      c.fillStyle = sh ? '#9a94a4' : '#efe2cc'; c.fillRect(-32, -24, 64, 44); poly(c, [-28, 5, -12, 2, -16, 14, -28, 14], rgba('#c86a5a', 0.45));
      var ix = 1 + lk * m * k, r = 13.5 * x[4]; disc(c, ix, -1, r, mix(E.iris, '#000000', 0.62)); disc(c, ix, -1, r * 0.82, E.iris); for (i = 0; i < 9; i++) line(c, ix + Math.cos(i * 0.7) * r * 0.42, -1 + Math.sin(i * 0.7) * r * 0.42, ix + Math.cos(i * 0.7) * r * 0.8, -1 + Math.sin(i * 0.7) * r * 0.8, i % 2 ? mix(E.iris, '#000000', 0.35) : mix(E.iris, '#ffffff', 0.3), 1.6);
      c.fillStyle = mix(E.iris, '#ffffff', 0.45); c.beginPath(); c.moveTo(ix - r * 0.7, 1); c.lineTo(ix, r * 0.75); c.lineTo(ix + r * 0.7, 1); c.lineTo(ix, r * 0.3); c.fill(); disc(c, ix, -1, r * 0.4, '#0c080c');
      c.fillStyle = rgba('#20182c', 0.5); c.fillRect(-32, -22, 64, 13 + Math.max(0, lid) * 6);
      if (lid > 0) { c.fillStyle = E.T.sh; c.fillRect(-32, -24, 64, 9 + lid * 28); } if (x0[6] > 0.15) { c.fillStyle = sh ? E.T.sh : E.T.li; c.beginPath(); c.moveTo(-32, 18); c.lineTo(-32, 14 - x0[6] * 6); c.quadraticCurveTo(0, 12 - x0[6] * 14, 32, 12 - x0[6] * 8); c.lineTo(32, 20); c.fill(); }
      c.restore();
      if (!bl) { c.fillStyle = '#fffdf4'; c.fillRect(ix - 6 * m * k - 2, -8 + Math.max(0, lid) * 9, 5.5, 5.5); c.fillStyle = rgba(L, 0.8); c.fillRect(ix + 4 * m * k, 3, 3, 3); }
      var ly = lid > 0 ? lid * 17 : (lid < 0 ? -5 : 0); poly(c, [-31, 6, -16, -13 + ly, 8, -18 + ly, 30, -6 + ly * 0.4, 39, -9 + ly * 0.3, 28, 1, 8, -11 + ly, -13, -6 + ly], dk); for (i = 0; i < 4; i++) poly(c, [12 + i * 6, -14 + i * 3 + ly * 0.7, 17 + i * 6, -11 + i * 3 + ly * 0.7, 22 + i * 6, -20 + i * 3 + ly * 0.6], dk); poly(c, [-10, 14, 16, 12, 30, 0, 18, 16, -6, 17], rgba(dk, 0.55));
      poly(c, [-20, -20 + ly * 0.3, 8, -27 + ly * 0.3, 30, -15, 8, -23 + ly * 0.3], rgba(E.T.dk, 0.8)); poly(c, [-14, 21, 14, 19, 22, 14, 6, 26, -10, 26], rgba(mix(E.T.dk, '#4a3a6a', 0.4), 0.45));
      var bw = E.bw || 11, c0 = sh ? mix(E.brow, K.pal.ink, 0.4) : E.brow, by = function (u) { return u < 8 ? lerp(-30 + x[0], -40 + (x[0] + x[1]) / 2, (u + 34) / 42) : lerp(-40 + (x[0] + x[1]) / 2, -30 + x[1], (u - 8) / 34); };
      poly(c, [-34, by(-34), -31, by(-34) - bw, 8, by(8) - bw * 0.7, 42, by(42), 10, by(8) + 3], c0); for (i = 0; i < 13; i++) { var u = -33 + i * 5.6; c.fillStyle = i % 3 ? mix(c0, '#000000', 0.25) : mix(c0, L, 0.28); brush(c, u, by(u) + 2, 15, 3.4, -0.75 + i * 0.075, i); }
      c.restore();
    });
  }
  function mouth(c, K, m, o, M) {      // M: {y, w, lip}
    var x = exOf(o, M.ex, K.time), t = twos(K.time), tk = o.talk ? Math.max(0, Math.sin(t * 9.1) * Math.sin(t * 3.3)) : 0, y = M.y || 108, w = M.w || 40, up = x[3], u2 = up > 0 ? up * (1 - x[7] * 0.85) : up * (1 - x[7] * 0.5); tk = Math.max(tk, x[5]);
    var op = tk * 21; c.save(); c.translate(-3 * m, y); c.scale(m, 1);
    if (op > 1.5) { poly(c, [-w * 0.8, -up * 0.5, -w * 0.3, -5, w * 0.3, -5, w * 0.8, -u2 * 0.5, w * 0.45, op * 0.8, 0, op + 3, -w * 0.45, op * 0.8], '#2c0e14'); poly(c, [-w * 0.45, -4, w * 0.4, -4, w * 0.3, 2, -w * 0.32, 2], '#e8dcc8'); poly(c, [-w * 0.3, op * 0.75, w * 0.3, op * 0.75, 0, op + 2], '#a8413a'); }
    else poly(c, [-w, -up, -w * 0.35, -2, 0, 1, w * 0.35, -2, w, -u2, w * 0.35, 4, 0, 5, -w * 0.35, 4], '#3a141a');
    var pr = 1 - (x[8] || 0) * 0.75; poly(c, [-w * 0.5, -4, -6, -4 - 6 * pr, 0, -4 - 3 * pr, 8, -4 - 6 * pr, w * 0.45, -4, 0, -2], mix(M.lip, K.pal.ink, 0.35)); if (x[3] > 6) poly(c, [-w - 12, -up - 12, -w - 5, -up - 5, -w - 7, -up + 9, -w - 11, -up], rgba(K.pal.ink, 0.35));
    poly(c, [-w * 0.55, op + 7, 0, op + 5, w * 0.4, op + 7, 0, op + 7 + 8 * pr], M.lip); poly(c, [-w * 0.4, op + 8, -4, op + 7, -8, op + 12], mix(M.lip, K.pal.light, 0.45)); c.restore();
  }
  function painted(c, K, key, fn) {    // body and head: painted once per shot
    var k = 'bust' + key + (K.fe ? 'f' : ''), f = Math.min(1.3, Math.max(0.6, K.res)), cv = K.cache[k];
    if (!cv) { cv = K.cache[k] = mkcv(780 * f, 900 * f); var q = cv.getContext('2d'); q.setTransform(f, 0, 0, f, 390 * f, 350 * f); fn(q); paintOver(cv, { k: 0.2, dir: 1.1, seed: 3, res: f * 0.4, edge: 1, n: 3 }); }
    c.drawImage(cv, -390, -350, 780, 900);
  }
  function body(c, K, m, col, w) {
    var T = tones(col, K); pl(c, m, [-w, 560, -w * 0.94, 330, -w * 0.62, 236, -60, 194, 70, 194, w * 0.6, 240, w * 0.95, 340, w, 560], T.mid); pl(c, m, [10, 194, 70, 194, w * 0.6, 240, w * 0.95, 340, w, 560, 40, 560, 60, 330], T.sh); pl(c, m, [w * 0.6, 260, w * 0.95, 340, w, 560, w * 0.7, 560, w * 0.72, 380], T.dk); pl(c, m, [-w * 0.94, 330, -w * 0.62, 236, -70, 204, -100, 250, -w * 0.6, 290, -w * 0.8, 400], T.li); pl(c, m, [-w * 0.86, 312, -w * 0.6, 244, -120, 220, -w * 0.56, 268], T.hi);
    for (var i = 0; i < 7; i++) { var u = -w * 0.8 + i * w * 0.26; pl(c, m, [u, 300 + hash(i) * 40, u + 14, 296 + hash(i) * 40, u + 34 + hash(i * 3) * 30, 430 + hash(i * 5) * 60, u + 20, 440 + hash(i * 5) * 60], i % 2 ? T.sh : (u < 0 ? T.li : T.dk)); }      // folds
    return T;
  }
  BUST.hero = function (c, K, o, L) {
    var t = twos(K.time), m = L ? 1 : -1, i, k, T0 = tones('#c0392b', K);
    for (i = 0; i < 2; i++) { c.fillStyle = i ? T0.mid : T0.dk; c.beginPath(); c.moveTo(-60, 170 + i * 12); for (k = 1; k <= 9; k++) c.lineTo(-60 - k * 66, 168 + i * 20 - k * 7 + Math.sin(t * 5 - k * 0.7 + i) * k * 6); for (k = 9; k >= 0; k--) c.lineTo(-52 - k * 62, 232 + i * 8 - k * 3 + Math.sin(t * 5 - k * 0.7 + i) * k * 6.8); c.fill(); }
    c.fillStyle = T0.li; c.beginPath(); for (k = 1; k <= 9; k++) c.lineTo(-60 - k * 65, 192 - k * 6 + Math.sin(t * 5 - k * 0.7 + 1) * k * 6.2); for (k = 9; k >= 1; k--) c.lineTo(-58 - k * 64, 200 - k * 4 + Math.sin(t * 5 - k * 0.7 + 1) * k * 6.5); c.fill();
    var col = '#c08a60', T = tones(col, K);
    painted(c, K, 'hero' + m, function (q) {
      var J = body(q, K, m, '#8a6a48', 330); pl(q, m, [-20, 260, 24, 262, 30, 560, -30, 560], J.dk); pl(q, m, [-230, 330, -120, 316, -110, 350, -226, 366], J.sh); pl(q, m, [-226, 322, -140, 310, -200, 334], J.hi); for (i = 0; i < 9; i++) pl(q, m, [-14, 280 + i * 26, 12, 280 + i * 26, 12, 288 + i * 26, -14, 290 + i * 26], i % 2 ? '#b8a07a' : '#5a4a3a');
      if (!K.fe) { head(q, K, m, col, 0.98);
      for (i = 0; i < 9; i++) strand(q, m, -120 + i * 6, -96, -132 + i * 7, -50, -112 + i * 9, -30 + (i % 3) * 18, 9, ['#4a3022', '#2a1a18', '#7a5232'][i % 3]); for (i = 0; i < 6; i++) strand(q, m, 90 + i * 5, -96, 112 + i * 3, -40, 98 + i * 5, 10 + (i % 2) * 20, 8, i % 3 ? '#1c141c' : '#3a2a30');
      pl(q, m, [-76, 34, -70, 30, -46, 74, -52, 78], mix(col, '#7a2a20', 0.45)); pl(q, m, [-72, 34, -69, 33, -49, 70, -51, 72], T.hi); pl(q, m, [40, 70, 84, 60, 92, 84, 60, 96], rgba('#3a2a20', 0.4)); for (i = 0; i < 34; i++) ell(q, (hash(i * 3) - 0.5) * 180, 10 + hash(i * 7) * 140, 1 + hash(i) * 2.4, 1 + hash(i) * 1.6, rgba(i % 3 ? K.pal.haze : '#3a2018', 0.6));
      // helmet and goggles pushed up
      var G = tones('#a8703a', K); pl(q, m, [-132, -84, -138, -160, -104, -232, -30, -268, 44, -262, 110, -224, 136, -156, 130, -84, 40, -104, -60, -104], G.mid); pl(q, m, [20, -266, 110, -224, 136, -156, 130, -84, 44, -102, 60, -180], G.sh); pl(q, m, [90, -234, 136, -156, 130, -84, 96, -94, 104, -170], G.dk); pl(q, m, [-126, -150, -98, -222, -36, -256, -60, -200, -96, -140], G.li); pl(q, m, [-108, -168, -88, -214, -52, -238, -76, -190], G.hi); for (i = 0; i < 3; i++) pl(q, m, [-70 + i * 46, -246 + i * 2, -56 + i * 46, -248 + i * 2, -50 + i * 48, -150, -66 + i * 48, -146], G.dk);
      for (i = 0; i < 8; i++) { q.strokeStyle = i % 2 ? G.dk : '#c8a070'; q.lineWidth = 2.4; q.beginPath(); var hx = (-90 + i * 24) * m, hy = -180 - hash(i) * 44; q.moveTo(hx, hy); q.lineTo(hx + 14 + hash(i * 3) * 16, hy + 8 - hash(i * 5) * 20); q.stroke(); }                     // scratches
      pl(q, m, [-136, -138, 134, -138, 134, -108, -136, -108], '#1c1418'); pl(q, m, [-134, -136, -10, -136, -10, -130, -134, -128], '#5a4438'); [-58, 56].forEach(function (x) { pl(q, m, [x - 56, -126, x - 34, -162, x + 34, -162, x + 56, -126, x + 34, -90, x - 34, -90], '#2a1c18'); pl(q, m, [x - 52, -128, x - 33, -158, x + 30, -158, x + 26, -154, x - 30, -153, x - 46, -126], '#a8783e'); pl(q, m, [x - 44, -126, x - 28, -151, x + 28, -151, x + 44, -126, x + 28, -101, x - 28, -101], mix(K.pal.sky[2], '#201820', x > 0 ? 0.5 : 0.1)); pl(q, m, [x - 38, -112, x + 38, -118, x + 28, -101, x - 28, -101], mix(K.pal.stone, '#201820', x > 0 ? 0.6 : 0.3)); pl(q, m, [x - 40, -128, x - 26, -148, x + 2, -148, x - 18, -104, x - 28, -104], mix(K.pal.light, '#ffffff', 0.3)); pl(q, m, [x + 10, -148, x + 18, -148, x, -104, x - 7, -104], rgba('#ffffff', 0.35)); });
      pl(q, m, [-116, -100, -104, -100, -72, 120, -30, 184, -44, 190, -88, 128], '#1c1418'); pl(q, m, [-114, -98, -110, -98, -80, 116, -86, 120], '#6a5040'); }
      // scarf
      pl(q, m, [-132, 168, -70, 196, 0, 206, 80, 194, 136, 160, 150, 232, 80, 278, -20, 288, -118, 262, -150, 224], T0.mid); pl(q, m, [10, 206, 80, 194, 136, 160, 150, 232, 80, 278, 10, 286, 40, 240], T0.dk); pl(q, m, [-130, 176, -70, 202, -10, 212, -40, 226, -110, 208], T0.hi); pl(q, m, [-140, 222, -60, 244, 40, 246, -30, 260, -112, 246], T0.dk); pl(q, m, [-128, 236, -40, 262, -50, 274, -110, 256], T0.li); for (i = 0; i < 10; i++) pl(q, m, [-120 + i * 26, 250 + (i % 2) * 14, -112 + i * 26, 248 + (i % 2) * 14, -106 + i * 26, 262 + (i % 2) * 12], '#e8c890');
    });
    if (K.fe) return; eyes(c, K, m, o, { T: T, iris: '#5a8a6a', brow: '#2c1a16', bw: 12, y: -10, p: 0.2 }); mouth(c, K, m, o, { y: 108, w: 34, lip: mix('#a85a48', K.pal.haze, 0.2) });
  };
  BUST.nonna = function (c, K, o, L) {
    var m = L ? 1 : -1, i, col = '#cf9870', T = tones(col, K), ex = { ex: o.ex || 'happy', talk: o.talk !== false, look: o.look };
    painted(c, K, 'nonna' + m, function (q) {
      var A = tones('#e8dcc4', K), H1 = tones('#d8d2cc', K);
      if (!K.fe) { pl(q, m, [-84, -196, -72, -250, -20, -276, 42, -262, 74, -220, 60, -176, -40, -168], H1.mid); pl(q, m, [10, -272, 42, -262, 74, -220, 60, -176, 10, -172, 30, -220], H1.dk); pl(q, m, [-74, -210, -58, -248, -20, -264, -40, -222], H1.hi); for (i = 0; i < 9; i++) strand(q, m, -66 + i * 15, -180, -50 + i * 13, -230, -20 + i * 6, -268, 5, [H1.sh, H1.li, H1.hi][i % 3]); line(q, 50 * m, -260, 100 * m, -296, '#c8a050', 5); disc(q, 102 * m, -298, 7, '#b8322a');
      pl(q, m, [-126, 60, -142, -60, -118, -150, -50, -194, 30, -194, 108, -154, 140, -60, 126, 60], H1.sh); }
      body(q, K, m, '#6a4a86', 300); pl(q, m, [-112, 262, -60, 214, 70, 214, 124, 262, 150, 560, -150, 560], A.mid); pl(q, m, [30, 214, 70, 214, 124, 262, 150, 560, 50, 560, 60, 340], A.sh); pl(q, m, [-112, 262, -60, 214, -20, 220, -40, 400, -130, 420], A.hi); for (i = 0; i < 10; i++) { var fx = -90 + (i % 5) * 44, fy = 330 + Math.floor(i / 5) * 66; pl(q, m, [fx, fy, fx + 10, fy - 12, fx + 20, fy, fx + 10, fy + 12], '#b8322a'); pl(q, m, [fx + 10, fy + 12, fx + 20, fy + 24, fx + 8, fy + 20], '#4a7a3a'); } pl(q, m, [-60, 300, -20, 296, -14, 350, -50, 356], rgba('#b8622a', 0.35));
      if (K.fe) return; head(q, K, m, col, 0.9);
      for (i = 0; i < 11; i++) strand(q, m, -6 - i * 2, -172, -92 - i * 3, -154 + i * 11, -126 + i * 2, -54 + i * 12, 11, [H1.hi, H1.li, H1.mid][i % 3]); for (i = 0; i < 11; i++) strand(q, m, 0 + i * 2, -172, 88 + i * 3, -154 + i * 11, 126 - i * 2, -54 + i * 12, 11, [H1.sh, H1.dk, H1.mid][i % 3]); strand(q, m, -104, -90, -150, -30, -122, 40, 5, H1.hi); strand(q, m, -30, -168, -70, -120, -66, -86, 3, H1.hi); strand(q, m, 100, -90, 146, -20, 120, 54, 5, H1.sh);
      // age: a few cuts of the brush, not a net of lines
      [[-60, -74, -12, -82, 40, -74], [-54, -90, 0, -97, 46, -88], [-40, -60, -8, -66, 20, -60]].forEach(function (p) { q.strokeStyle = rgba(T.dk, 0.55); q.lineWidth = 3; q.beginPath(); q.moveTo(p[0] * m, p[1]); q.quadraticCurveTo(p[2] * m, p[3], p[4] * m, p[5]); q.stroke(); q.strokeStyle = rgba(T.hi, 0.5); q.lineWidth = 2; q.beginPath(); q.moveTo(p[0] * m, p[1] + 4); q.quadraticCurveTo(p[2] * m, p[3] + 4, 0, p[3] + 5); q.stroke(); }); [-1, 1].forEach(function (k) { for (i = 0; i < 3; i++) pl(q, m, [k * 86, -6 + i * 8, k * (104 + i * 2), -14 + i * 14, k * 88, -3 + i * 8], T.dk); pl(q, m, [k * 34, 62, k * 58, 100, k * 52, 104, k * 30, 70], rgba(T.dk, 0.7)); pl(q, m, [k * 60, 96, k * 68, 122, k * 63, 124], rgba(T.dk, 0.5)); });
      pl(q, m, [-92, 44, -54, 44, -60, 72, -86, 68], rgba('#d8503a', 0.35)); pl(q, m, [50, 48, 88, 46, 80, 72, 56, 72], rgba('#a83a40', 0.3)); pl(q, m, [-132, 40, -122, 40, -124, 62, -132, 60], '#e0b050'); pl(q, m, [-70, 60, -58, 58, -62, 66], rgba('#fff4e0', 0.8));      // flour on the cheek
    });
    if (K.fe) return; eyes(c, K, m, ex, { T: T, iris: '#7a5a34', brow: '#a8a2a0', bw: 9, y: -8, p: 0.6, es: 0.92 }); mouth(c, K, m, ex, { y: 106, w: 38, lip: mix('#b0564a', K.pal.haze, 0.15), ex: 'happy' });
    [-52, 52].forEach(function (x) { [['#241a20', 8, 0], [mix('#a87a40', K.pal.light, x < 0 ? 0.4 : 0), 2, -1.5]].forEach(function (g) { c.strokeStyle = g[0]; c.lineWidth = g[1]; c.beginPath(); for (i = 0; i <= 12; i++) c.lineTo((x + Math.cos(i / 12 * TAU) * 42) * m, -6 + g[2] + Math.sin(i / 12 * TAU) * 38); c.closePath(); c.stroke(); }); poly(c, [(x - 28) * m, -30, (x - 14) * m, -36, (x - 26) * m, 14, (x - 36) * m, 6], rgba(K.pal.light, x < 0 ? 0.32 : 0.14)); }); c.strokeStyle = '#241a20'; c.lineWidth = 7; c.beginPath(); c.moveTo(-11 * m, -10); c.quadraticCurveTo(0, -18, 11 * m, -10); c.stroke();
  };
  BUST.guze = function (c, K, o, L) {
    var m = L ? 1 : -1, i, col = '#b07a50', T = tones(col, K), ex = { ex: o.ex, talk: o.talk !== false, look: o.look };
    painted(c, K, 'guze' + m, function (q) {
      var C = tones('#b8341f', K), O = tones('#c8a060', K), Q = tones('#7a7a80', K), Z = tones('#28465e', K); body(q, K, m, '#3f6a8c', 344); [-1, 1].forEach(function (k) { pl(q, m, [k * 176, 236, k * 128, 214, k * 120, 560, k * 168, 560], k < 0 ? Z.mid : Z.dk); pl(q, m, [k * 172, 240, k * 164, 236, k * 158, 560, k * 164, 560], k < 0 ? Z.hi : Z.sh); for (i = 0; i < 12; i++) pl(q, m, [k * 134, 250 + i * 26, k * 130, 250 + i * 26, k * 129, 262 + i * 26, k * 133, 262 + i * 26], '#d8b070'); pl(q, m, [k * 160, 330, k * 144, 318, k * 128, 330, k * 144, 346], k < 0 ? O.hi : O.sh); });
      if (K.fe) return; pl(q, m, [-134, -30, -112, -36, -110, 34, -130, 26], T.li); pl(q, m, [-128, -18, -118, -22, -118, 18, -126, 14], T.sh); pl(q, m, [112, -34, 134, -28, 130, 28, 112, 34], T.dk);
      head(q, K, m, col, 1.14); pl(q, m, [-96, 84, -40, 108, 0, 116, 50, 106, 98, 78, 100, 126, 44, 178, 0, 190, -44, 178, -96, 126], rgba('#2a2024', 0.36)); for (i = 0; i < 70; i++) { var a = (hash(i) - 0.5) * 180, b = 112 + hash(i * 3) * 62 - Math.abs(a) * 0.22; line(q, a * m, b, (a + 3) * m, b + 6, rgba(i % 3 ? '#241a20' : '#a89a90', 0.55), 2); }      // stubble: a tone and short strokes
      for (i = 0; i < 9; i++) strand(q, m, -114 + i * 4, -80, -128 + i * 4, -40, -118 + i * 5, -14 + (i % 3) * 12, 7, [Q.li, Q.sh, Q.hi][i % 3]);
      pl(q, m, [-140, -72, -146, -150, -108, -218, -30, -246, 50, -240, 116, -204, 142, -140, 136, -72, 40, -92, -50, -94], C.mid); pl(q, m, [26, -242, 116, -204, 142, -140, 136, -72, 50, -90, 62, -170], C.dk); pl(q, m, [-136, -140, -104, -208, -38, -236, -66, -180, -104, -120], C.hi); for (i = 0; i < 5; i++) { q.strokeStyle = i < 2 ? C.sh : C.dk; q.lineWidth = 3; q.beginPath(); q.moveTo((-10 + i * 5) * m, -238); q.quadraticCurveTo((-90 + i * 48) * m, -190, (-96 + i * 52) * m, -98); q.stroke(); } pl(q, m, [-60, -98, 60, -96, 176, -78, 236, -46, 130, -58, 20, -66, -70, -72], C.sh); pl(q, m, [-60, -100, 40, -98, 120, -84, 30, -84, -60, -88], C.li);
      pl(q, m, [-30, -178, 0, -200, 30, -178, 0, -150], O.mid); pl(q, m, [-30, -178, 0, -200, 0, -176], O.hi); pl(q, m, [-100, -110, -70, -118, -74, -98, -98, -92], rgba('#1a1218', 0.4));
      pl(q, m, [54, 46, 92, 36, 96, 58, 70, 72], rgba('#140e14', 0.6)); pl(q, m, [60, 52, 78, 46, 72, 58], rgba('#5a5a70', 0.6)); pl(q, m, [-84, 52, -66, 48, -70, 62], rgba('#140e14', 0.45));
      [-1, 1].forEach(function (k) { for (var j = 0; j < 3; j++) pl(q, m, [k * 88, 0 + j * 9, k * 106, -6 + j * 14, k * 90, 4 + j * 9], T.dk); pl(q, m, [k * 36, 62, k * 66, 84, k * 60, 88, k * 32, 70], T.dk); }); pl(q, m, [-60, -62, 20, -64, 30, -58, -50, -56], T.dk);
    });
    if (K.fe) return; eyes(c, K, m, ex, { T: T, iris: '#4a7a9a', brow: '#5a5254', bw: 15, y: -10, p: 0.4 }); mouth(c, K, m, ex, { y: 120, w: 36, lip: mix('#8a4a40', K.pal.haze, 0.15) });
    var W1 = tones('#6a5e5a', K), tk = Math.sin(twos(K.time) * 9.1) * 2; pl(c, m, [0, 66, 44, 70, 96, 92, 116, 126 + tk, 84, 112, 40, 108, 2, 98], W1.dk); pl(c, m, [0, 66, -44, 70, -92, 92, -112, 126 + tk, -80, 112, -38, 108, 2, 98], W1.mid); for (i = 0; i < 26; i++) { var k = i % 2 ? 1 : -1, u = 8 + (i / 26) * 88; c.fillStyle = k < 0 ? [W1.hi, W1.li, W1.sh][i % 3] : [W1.sh, W1.dk, W1.mid][i % 3]; brush(c, k * u * m, 72 + u * 0.2, 34, 6, k * m > 0 ? 0.75 : PI - 0.75, i); }
  };
  function bust(name, fn) { BUST[name] = fn; }
  function turned(c, K, o, T, fn) {     // the picture of a frontal head bent around a cylinder: near half wider, far half narrower
    var S = 780, f = Math.min(1.25, Math.max(0.6, K.res * (o.s || 1))), cv = K.cache.turn; if (!cv || cv.f !== f) { cv = K.cache.turn = mkcv(1240 * f, 1000 * f); cv.f = f; }
    var q = cv.getContext('2d'), R0 = 170, n = 34, i, D = 46 * T; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, cv.width, cv.height); q.setTransform(f, 0, 0, f, 850 * f, 400 * f); fn(q);
    var map = function (x) { return x + D * Math.max(0, 1 - x * x / (R0 * R0)); }, ax = -850, dr = function (x0, x1) { var a = map(x0), b = map(x1); c.drawImage(cv, (x0 + 850) * f, 0, Math.max(0.5, (x1 - x0) * f), cv.height, a, -400, b - a + 0.7, 1000); };
    c.imageSmoothingEnabled = true; dr(ax, -R0); for (i = 0; i < n; i++) dr(-R0 + i * 2 * R0 / n, -R0 + (i + 1) * 2 * R0 / n); dr(R0, 390);
  }
  function busy(c, K, o, L) {          // the hands never rest. do: ladle | mic | screw | scarf | wipe | cup | brake
    var k = o['do'], t = K.time, sk = o.who === 'guze' ? '#b07a50' : o.who === 'nonna' ? '#cf9870' : '#5a3a26', T = tones(sk, K), d = T.sh, l = T.li, i, w = Math.sin(twos(t) * 2.2);
    var fist = function (x, y, r, sc, cuff) { c.save(); c.translate(x, y); c.rotate(r); c.scale(sc, sc); poly(c, [-58, 60, 58, 60, 86, 330, -86, 330], cuff); poly(c, [10, 60, 58, 60, 86, 330, 20, 330], mix(cuff, K.pal.ink, 0.45)); poly(c, [-50, 70, -62, 4, -44, -46, 40, -52, 62, -10, 54, 72], T.mid); poly(c, [16, -50, 40, -52, 62, -10, 54, 72, 14, 72, 26, 10], d); for (i = 0; i < 4; i++) { poly(c, [-54 + i * 27, -44, -32 + i * 27, -50, -28 + i * 27, -8, -48 + i * 27, -2], i < 2 ? l : (i > 2 ? T.dk : T.mid)); line(c, -29 + i * 27, -48, -27 + i * 27, -6, T.dk, 3.5); } poly(c, [-62, 2, -36, -10, 14, 4, 18, 22, -30, 24, -56, 26], l); poly(c, [-8, 0, 14, 4, 18, 22, -6, 23], T.mid); c.restore(); };
    if (k === 'ladle') { ell(c, -40, 520, 330, 70, '#2a0e08'); ell(c, -40, 512, 306, 56, '#8a4a1e'); for (i = 0; i < 16; i++) ell(c, -40 + (hash(i) - 0.5) * 500, 512 + (hash(i * 3) - 0.5) * 60, 20, 9, ['#e0a83a', '#c8602a', '#6a8a2a', '#f0cc70'][i % 4]); line(c, 150 + w * 30, 300, 20 + w * 70, 520, '#6a4424', 18); line(c, 146 + w * 30, 300, 16 + w * 70, 520, '#b88048', 5); fist(160 + w * 28, 330, -0.5, 0.95, '#6a4a86'); for (i = 0; i < 9; i++) { var f = (i / 9 + t * 0.16) % 1; puff(c, -120 + hash(i) * 260 + Math.sin(t + i) * 20, 470 - f * 330, 50 + f * 60, 40 + f * 60, '#fff0dc', 0.2 * Math.sin(f * PI)); } }
    else if (k === 'mic') { c.strokeStyle = '#1a1418'; c.lineWidth = 9; c.beginPath(); c.moveTo(150, 330); c.bezierCurveTo(230, 440, 90, 480, 240, 600); c.stroke(); c.save(); c.translate(150, 214 + w * 3); c.rotate(-0.36); rr(c, -36, -58, 72, 130, 16, '#26202a'); rr(c, -28, -50, 56, 56, 10, '#8a8288'); for (i = 0; i < 5; i++) rect(c, -22, -42 + i * 10, 44, 4, '#26202a'); rect(c, -34, -54, 6, 120, 'rgba(255,240,210,0.5)'); c.restore(); fist(176, 300, -0.3, 0.9, '#3f6a8c'); }
    else if (k === 'screw') { rr(c, -190, 440, 330, 190, 14, '#6a3c20'); rr(c, -178, 450, 306, 60, 8, '#a8683a'); for (i = 0; i < 5; i++) ring(c, -140 + i * 62, 480, 14, '#e8c070', 4); c.save(); c.translate(40, 452); c.rotate(0.5); rr(c, -7, -150, 14, 160, 3, '#c8ccd0'); rr(c, -17, -240, 34, 96, 10, '#c83a2a'); rect(c, -12, -232, 6, 80, 'rgba(255,230,200,0.6)'); c.restore(); fist(150, 290 + w * 4, 0.4 + (Math.sin(t * 5) > 0 ? 0.08 : 0), 0.95, '#3f6a8c'); }
    else if (k === 'scarf') { var u = smooth((t - (o.at || 0.6)) / 0.6); poly(c, [-118, lerp(196, 70, u), 0, lerp(206, 58, u), 112, lerp(190, 72, u), 140, 240, 0, 280, -140, 240], tones('#c0392b', K).mid); poly(c, [14, lerp(206, 60, u), 112, lerp(190, 72, u), 140, 240, 10, 280, 40, 170], tones('#c0392b', K).dk); poly(c, [-112, lerp(200, 78, u), -10, lerp(208, 68, u), -30, lerp(220, 96, u), -108, lerp(214, 104, u)], tones('#c0392b', K).hi); fist(104, lerp(290, 158, u), -0.35, 0.86, '#6a5038'); }
    else if (k === 'wipe') { fist(110 + Math.sin(t * 5) * 16, 60, -0.7, 0.86, '#6a5038'); }
    else if (k === 'cup') { fist(150, 330, -0.3, 0.9, o.cuff || '#6a5038'); rr(c, 40, 230, 110, 110, 18, '#f0e4d0'); rr(c, 110, 230, 40, 110, 14, '#a8988c'); ell(c, 95, 232, 55, 14, '#6a3a1c'); for (i = 0; i < 6; i++) { var g = (i / 6 + t * 0.2) % 1; puff(c, 95 + Math.sin(t + i) * 14, 220 - g * 170, 24 + g * 40, 24 + g * 40, '#fff4e0', 0.22 * Math.sin(g * PI)); } }
    else if (k === 'brake') { rect(c, -400, 470, 800, 34, '#2a262a'); rect(c, -400, 472, 800, 5, 'rgba(255,240,210,0.5)'); line(c, 60, 500, 330, 540, '#c8ccd0', 14); fist(180, 440, 0.1, 1, '#6a5038'); poly(c, [100, 470, 150, 440, 176, 460, 120, 512], T.li); }
  }
  // the heads come from the shared face engine (js/face.js); without it the painted heads above
  var FCAST = {
    hero: 'rider', rider: 'rider',
    nonna: { id: 'nonna', skin: '#e6b893', hair: '#e2ddd5', hairStyle: 'bun', glasses: 'round', top: '#6a4478', accent: '#f4ecda', age: 0.95, fem: 1, lash: 1, ear: '#f6c35b' },
    guze: { id: 'guze', skin: '#c98d63', hair: '#6d6a66', hairStyle: 'short', beard: 'moustache', hat: 'cap', top: '#3f6f8f', accent: '#e59a2f', age: 0.7 },
    bambina: { id: 'bambina', skin: '#d9a077', hair: '#2f1d16', hairStyle: 'ponytail', top: '#e0a52e', accent: '#ffffff', age: 0, child: 1, fem: 1, lash: 1 },
    mila: { id: 'mila', skin: '#d9a077', hair: '#4a2a1a', hairStyle: 'ponytail', top: '#f2c230', accent: '#7a4a28', age: 0.25, fem: 1, lash: 1 },
    gan: { of: 'orologiaio', hat: 'none', glasses: 'none', clockEye: 0, hair: '#8a8078', top: '#7a6a5a', id: 'orologiaio', skin: '#d8c3b4', hairStyle: 'short', beard: 'goatee', accent: '#d9a441', age: 0.7 },      // the Watchmaker, free: hat, monocle and clock eye are gone
    madre: { id: 'madre', skin: '#cf9a74', hair: '#2a1c18', hairStyle: 'bun', top: '#7a4a5a', accent: '#d8b08a', age: 0.5, fem: 1, lash: 1 },
    pescatore: { id: 'pescatore', skin: '#c88f62', hair: '#d8d2c4', hairStyle: 'curly', beard: 'full', hat: 'straw', top: '#29506b', accent: '#e2a72e', age: 0.7 },
    corsaro: { id: 'capitano', skin: '#a9704c', hair: '#6d1f14', hairStyle: 'long', beard: 'full', top: '#5c1a16', accent: '#d9a13a', age: 0.5, scar: 1 },
    pirata: { id: 'corsaro', skin: '#b98560', hair: '#2a211d', hairStyle: 'long', beard: 'stubble', hat: 'bandana', glasses: 'patch', top: '#5a4238', accent: '#b4542a', age: 0.4, scar: 1 },
    strega: { id: 'strega', skin: '#bfb1b4', hair: '#efe9ff', hairStyle: 'long', top: '#3d3560', accent: '#8d7bff', age: 0.7, fem: 1, lash: 1 },
    ammiraglio: { id: 'ammiraglio', skin: '#c99f82', hair: '#d8d8d8', hairStyle: 'short', beard: 'full', hat: 'captain', top: '#22314f', accent: '#e2b341', age: 0.75 }
  };
  var FEEL = { neutral: [null], happy: ['happy', 0.85], sad: ['sad', 0.7], angry: ['angry', 0.75], shock: ['shocked', 0.8], tired: ['tired', 0.7], sly: ['sly', 0.7], worry: ['worried', 0.75], scared: ['scared', 0.8], tender: ['love', 0.55], firm: ['determined', 0.8], swallow: ['sad', 0.4], smile: ['happy', 0.5], pain: ['pain', 0.8], proud: ['proud', 0.65], cry: ['cry', 0.75], joy: ['laugh', 0.8] };
  var FACES = {};
  function mixo(a, b) { var r = {}, k; for (k in a) r[k] = a[k]; for (k in b) r[k] = b[k]; return r; }
  function actor(who, K, o) {         // the person of this shot at this second: feeling by the clock of the shot, so a change happens inside the picture
    if (!RB.face || !RB.face.make || !FCAST[who]) return null;
    var A = FACES[who], q = o.ex || 'neutral', n = 0, name, i, f, fresh; if (!A) { try { var fd = FCAST[who], ONE = RB.face.CAST || {}; A = FACES[who] = { a: RB.face.make(fd === 'rider' ? fd : fd.of && ONE[fd.of] ? mixo(ONE[fd.of], fd) : ONE[fd.id] || fd) }; } catch (e) { return null; } }
    if (typeof q === 'string') name = q; else { name = q[0]; for (i = 1; i < q.length - 1; i += 2) if (K.time >= q[i]) { name = q[i + 1]; n = i; } }
    if (o.cry && K.time >= (o.cryAt || 0.4)) { name = 'cry'; n = 99; }
    fresh = A.o !== o || K.time < A.t - 0.05; f = FEEL[name] || [name, 0.6];
    if (fresh) { A.o = o; A.n = -1; A.a.goggles && who === 'hero' && A.a.goggles(o.gog === true ? 'eyes' : 'brow'); A.g = false; if (A.a.scarf) A.a.scarf(0); }
    if (A.n !== n) { A.n = n; if (f[0]) A.a.set(f[0], { k: o.k && n < 99 ? o.k : n === 99 ? o.cry : f[1], hard: fresh ? 1 : 0 }); else A.a.listen(o.listen || 'worried'); }
    if (typeof o.gog === 'number' && !A.g && K.time > o.gog) { A.g = true; A.a.goggles('eyes'); }
    A.t = K.time; A.a.talk(o.talk ? Math.max(0, Math.sin(K.time * 11) * Math.sin(K.time * 3.7 + 1)) * 0.8 + 0.1 : 0); if (!(reduced() && K.time > 1)) A.a.step(fresh ? 0.016 : Math.min(0.1, K.dt || 0.016)); return A.a;
  }
  set('bust', function (c, K, o) {       // turn: -1 left … 1 right on the screen (default: into the picture), tilt: radians, look: gaze, do: what the hands do
    var who = o.who || 'hero', x = X(K, o.x, 0.66), y = o.y || 380, s = o.s || 1, L = K.light.x < x, b = BUST[who]; if (!b) return;
    var fl = o.flip ? -1 : 1, w = who === 'hero' ? 720 : 420, side = x < K.W / 2 ? 1 : -1, T = (o.turn == null ? side * 0.85 : o.turn) * fl, z = {}, k; for (k in o) z[k] = o[k]; z.look = (o.look == null ? (o.turn === 0 ? 0 : side * 0.8) : o.look) * fl; z.who = who; T += Math.sin(K.time * 0.5) * 0.05 * (T ? 1 : 0);
    fig(c, K, [Math.max(-MX, x - (fl > 0 ? w : 420) * s), Math.max(-MY, y - 360 * s), Math.min(K.W + MX, x + (fl > 0 ? 420 : w) * s), Math.min(H + MY, y + 560 * s)], function (q) {
      q.translate(x, y); q.scale(fl * s, s); q.rotate((o.tilt == null ? T * 0.05 : o.tilt * fl) + Math.sin(K.time * 0.7) * 0.008); q.translate(0, Math.sin(K.time * 1.7) * 2.5);
      var lit = fl > 0 ? L : !L, z2 = { ex: o.ex, k: o.k, cry: o.cry, cryAt: o.cryAt, gog: o.gog, listen: o.listen, talk: o.talk == null ? who !== 'hero' && K.speaker === who : o.talk }, A = actor(who, K, o.__a || (o.__a = z2)); z2 = o.__a; z2.talk = o.talk == null ? K.speaker === (who === 'hero' ? 'rider' : who) : o.talk;
      if (A && K.time * 1 < 1e9) {
        A.look(clamp(z.look * fl * 0.5, -0.55, 0.55), o.lookY || 0.05); K.fe = true; q.save(); q.scale(fl, 1);
        var ok = A.draw(q, 0, who === 'nonna' ? 6 : -10, who === 'nonna' ? 128 : 138, { turn: clamp(T * fl * 0.72, -1, 1), light: L ? -1 : 1, rim: K.pal.light, neckTo: 2.1 }); q.restore();
        if (ok) { b(q, K, z, lit); K.fe = false; if (o['do']) busy(q, K, z, lit); return; } K.fe = false;
      }
      var paint = function (g) { b(g, K, z, lit); if (o.cry && RB.tears && RB.tears.over) try { var tk = { t: K.time - (o.cryAt || 0.4), k: o.cry, skin: '#c08a60', lx: lit ? -1 : 1, eyes: [{ x: -50, y: -8, w: 28, h: 12, s: -1 }, { x: 50, y: -8, w: 28, h: 12, s: 1 }], jaw: 170, hw: 112, cx: 0, seed: 3, still: reduced() }; if (tk.t > 0) RB.tears.over(g, tk); } catch (e) { } };
      if (Math.abs(T) > 0.02) turned(q, K, o, T, paint); else paint(q); if (o['do']) busy(q, K, z, lit);
    }, { ink: o.ink == null ? 0.1 : o.ink, haze: o.haze == null ? 1 : o.haze, rim: o.rim == null ? 5 : o.rim, shade: true, brush: 0 });
  }, { live: true });
  set('bokeh', function (c, K, o) { var n = o.n || 16, a = o.a || 0.5; for (var i = 0; i < n; i++) { var x = hash(i * 3 + (o.seed || 0)) * K.W, y = 80 + hash(i * 7 + (o.seed || 0)) * 420, r = 14 + hash(i * 11) * 44, f = 0.6 + 0.4 * Math.sin(K.time * (0.5 + hash(i)) + i); disc(c, x, y, r, rgba(i % 5 === 0 ? K.pal.accent : K.pal.light, a * f * (0.25 + 0.5 * hash(i * 5)))); } }, { live: true });
  // a room: dark walls, a window or lamp, shelves
  set('room', function (c, K, o) {
    var W = K.W, i, j, w = mix(K.pal.stone, K.pal.ink, 0.5); c.fillStyle = vgrad(c, 0, H, [mix(w, K.pal.ink, 0.5), w, mix(w, K.pal.ink, 0.6)]); c.fillRect(-MX, -MY, W + 2 * MX, H + 2 * MY);
    if (o.window != null) { var wx = X(K, o.window, 0.2); rr(c, wx - 110, 130, 220, 280, 8, K.pal.ink); c.fillStyle = vgrad(c, 140, 400, [K.pal.sky[1], K.pal.sky[2], K.pal.sky[3]]); c.fillRect(wx - 98, 142, 196, 256); rect(c, wx - 5, 142, 10, 256, K.pal.ink); rect(c, wx - 98, 262, 196, 9, K.pal.ink); glow(c, wx, 270, 420, K.pal.light, 0.35); }
    if (o.shelf !== 0) for (i = 0; i < 2; i++) { var sy = 250 + i * 130, sx = X(K, o.shelf, 0.62); rect(c, sx, sy, W * 0.5, 12, mix(w, K.pal.light, 0.2)); for (j = 0; j < 13; j++) { var h = 24 + hash(i * 20 + j) * 50; rr(c, sx + 14 + j * 44, sy - h, 24 + hash(j + i) * 14, h, 5, mix(['#8a3a24', '#c9a24a', '#4a6a3a', '#3a5a6a'][(j + i) % 4], K.pal.ink, 0.45)); } }
    if (o.table) { rect(c, -MX, o.table, W + 2 * MX, H, mix(K.pal.stone, K.pal.ink, 0.35)); rect(c, -MX, o.table, W + 2 * MX, 5, rgba(K.pal.light, 0.4)); }
    if (o.lamp != null) { var lx = X(K, o.lamp, 0.5); line(c, lx, -MY, lx, 90, K.pal.ink, 5); poly(c, [lx - 70, 130, lx - 26, 84, lx + 26, 84, lx + 70, 130], mix(K.pal.accent, K.pal.ink, 0.4)); glow(c, lx, 140, 520, K.pal.light, 0.6); }
  });
  set('fn', function (c, K, o) { if (o.draw) o.draw(c, K, o); }, { live: true });       // free drawing inside a shot
  set('still', function (c, K, o) { if (o.draw) o.draw(c, K, o); });
  set('caferoom', function (c, K, o) {     // RB.cafeArt, else the old drawing
    if (RB.cafeArt && RB.cafeArt.draw) { c.save(); var ok = RB.cafeArt.draw(c, K.W, H, K.time, { live: !!o.live, cup: !!o.cup, bike: o.bike, all: true, calm: reduced() }); c.restore(); if (ok) return; }
    var P = kit().PAINT; if (P && P.cafe_int) P.cafe_int(c, { W: K.W, t: K.t, time: K.time, dt: K.dt, p: { music: !!o.live } });
  }, { live: true });
  set('cafefront', function (c, K, o) {    // the street front: honey stone, a green sign, a glass door, number 6; o.dusk = lamps on
    var W = K.W, g = 612, i, k, x, y, L = K.pal.light, S = tones('#c99a5e', K), G = tones('#2f6a4e', K), Q = tones('#6a4430', K), cx = W * 0.5, nig = o.dusk || o.evening, GL = nig ? '#ffc860' : '#e8b468';
    c.fillStyle = S.mid; c.fillRect(-MX, -MY, W + 2 * MX, g + MY);
    for (y = -MY; y < g; y += 44) for (x = -MX - ((y + MY) / 44 % 2) * 46; x < W + MX; x += 92) { k = hash(x * 0.13 + y * 0.7); poly(c, [x + 2, y + 2, x + 90, y + 1, x + 89, y + 42, x + 1, y + 43], k < 0.25 ? S.li : k < 0.42 ? S.hi : k < 0.72 ? S.mid : S.sh); if (k > 0.5) brush(c, x + 40, y + 22, 50, 9, 0.05, x); }
    poly(c, [-MX, -MY, W * 0.13, -MY, W * 0.13, g, -MX, g], rgba('#4a2c4a', 0.5)); poly(c, [W * 0.87, -MY, W + MX, -MY, W + MX, g, W * 0.87, g], rgba('#4a2c4a', 0.62));
    [[0.055, '#2a5a7a'], [0.935, '#7a2a2a']].forEach(function (n) { var u = W * n[0], N = tones(n[1], K); poly(c, [u - 52, 330, u + 52, 330, u + 52, g, u - 52, g], S.dk); [-1, 1].forEach(function (q) { poly(c, [u + q * 3, 338, u + q * 45, 338, u + q * 45, g, u + q * 3, g], q < 0 ? N.li : N.sh); for (i = 0; i < 3; i++) poly(c, [u + q * 9, 352 + i * 84, u + q * 38, 352 + i * 84, u + q * 38, 420 + i * 84, u + q * 9, 420 + i * 84], q < 0 ? N.mid : N.dk); }); });
    var B = function (u, w) {               // the closed wooden balconies above
      poly(c, [u - w, 26, u + w, 26, u + w, 190, u - w, 190], G.mid); poly(c, [u + w * 0.5, 26, u + w, 26, u + w, 190, u + w * 0.5, 190], G.dk); poly(c, [u - w - 10, 14, u + w + 10, 14, u + w + 4, 30, u - w - 4, 30], G.li); poly(c, [u - w - 8, 188, u + w + 8, 188, u + w - 6, 206, u - w + 6, 206], G.sh);
      for (i = 0; i < 4; i++) { var z = u - w + 10 + i * (w * 2 - 14) / 4, zw = (w * 2 - 14) / 4 - 8; poly(c, [z, 42, z + zw, 42, z + zw, 126, z, 126], nig && (i + (u > cx ? 1 : 0)) % 3 ? GL : '#3a4a5a'); poly(c, [z, 42, z + zw * 0.5, 42, z, 100], rgba('#ffffff', 0.18)); line(c, z + zw / 2, 42, z + zw / 2, 126, G.sh, 4); poly(c, [z, 136, z + zw, 136, z + zw, 180, z, 180], i < 2 ? G.li : G.sh); }
      [-1, 1].forEach(function (q) { poly(c, [u + q * w * 0.7 - 9, 204, u + q * w * 0.7 + 9, 204, u + q * w * 0.7 + 4, 238, u + q * w * 0.7 - 7, 230], S.sh); }); };
    B(cx - 210, 108); B(cx + 210, 108);
    poly(c, [cx - 372, 332, cx + 372, 332, cx + 372, g, cx - 372, g], Q.dk); poly(c, [cx - 372, 332, cx + 372, 332, cx + 366, 344, cx - 366, 344], Q.hi);
    [[-356, -112], [112, 356]].forEach(function (z, n) { var a = cx + z[0], b = cx + z[1]; c.fillStyle = vgrad(c, 352, 540, [nig ? '#ffd27a' : '#c89860', nig ? '#e8923a' : '#8a5a3a', nig ? '#8a4a24' : '#4a3028']); c.fillRect(a, 352, b - a, 188); poly(c, [a, 470, b, 470, b, 540, a, 540], '#5a3422');
      for (i = 0; i < 3; i++) { var p = a + 48 + i * 74; line(c, p, 352, p, 384, '#2a1a18', 3); poly(c, [p - 17, 404, p - 7, 384, p + 7, 384, p + 17, 404], '#3a241c'); ell(c, p, 406, 8, 6, '#fff0c0'); } line(c, a + 8, 436, b - 8, 436, '#4a2a1c', 6); for (i = 0; i < 9; i++) { k = hash(i + n * 9); poly(c, [a + 18 + i * 25, 433, a + 18 + i * 25, 419 - k * 10, a + 32 + i * 25, 419 - k * 10, a + 32 + i * 25, 433], ['#e8dcc0', '#2f6a4e', '#a8442a'][i % 3]); }
      [0.28, 0.66].forEach(function (f, m) { var u = a + (b - a) * f, s = m ? 0.95 : 1; poly(c, [u - 30 * s, 540, u - 26 * s, 488, u - 10, 476, u + 12, 476, u + 28 * s, 490, u + 32 * s, 540], '#3a2028'); poly(c, [u - 13, 478, u - 15, 452, u, 440, u + 14, 452, u + 12, 478], '#4a2a2a'); poly(c, [u - 15, 456, u - 8, 440, u + 8, 438, u + 15, 452, u, 448], '#1e1218'); poly(c, [u - 26 * s, 490, u - 12, 478, u - 16, 536], '#8a4a30'); });
      poly(c, [a + 20, 352, a + 74, 352, a + 14, 540, a, 540, a, 420], rgba('#fff4d8', 0.16)); poly(c, [a + 92, 352, a + 106, 352, a + 44, 540, a + 30, 540], rgba('#fff4d8', 0.14)); line(c, (a + b) / 2, 352, (a + b) / 2, 540, Q.dk, 7); poly(c, [a - 6, 540, b + 6, 540, b + 6, 552, a - 6, 552], Q.li); for (i = 0; i < 4; i++) poly(c, [a + 6 + i * 60, 560, a + 56 + i * 60, 560, a + 56 + i * 60, 602, a + 6 + i * 60, 602], i % 2 ? Q.mid : Q.sh); });
    poly(c, [cx - 84, 352, cx + 84, 352, cx + 84, g, cx - 84, g], G.sh); c.fillStyle = vgrad(c, 366, 560, [nig ? '#ffe09a' : '#d8a868', nig ? '#f0a040' : '#9a6840', '#5a3424']); c.fillRect(cx - 64, 368, 128, 178); poly(c, [cx - 64, 368, cx - 10, 368, cx - 64, 500], rgba('#ffffff', 0.2)); poly(c, [cx + 16, 368, cx + 34, 368, cx - 40, 546, cx - 58, 546], rgba('#ffffff', 0.14)); poly(c, [cx - 64, 558, cx + 64, 558, cx + 64, 602, cx - 64, 602], G.mid); line(c, cx + 50, 430, cx + 50, 496, '#e8c070', 6);
    var T = function (s, x, y, f, col) { c.font = f + 'px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); };
    ring(c, cx, 440, 26, '#f4e8c8', 3); T('N', cx, 442, '700 30', '#f4e8c8');
    poly(c, [cx - 384, 252, cx + 384, 252, cx + 380, 326, cx - 380, 326], G.sh); poly(c, [cx - 376, 258, cx + 376, 258, cx + 372, 318, cx - 372, 318], G.mid); poly(c, [cx - 376, 258, cx + 376, 258, cx + 376, 263, cx - 376, 263], G.hi); poly(c, [cx + 150, 263, cx + 376, 263, cx + 372, 318, cx + 100, 318], rgba('#12261e', 0.3)); T('N A T I V O S', cx + 3, 292, '800 46', 'rgba(10,20,16,0.6)'); T('N A T I V O S', cx, 289, '800 46', '#f8ecc8');
    poly(c, [cx - 428, 392, cx - 392, 392, cx - 392, 432, cx - 428, 432], '#2a5a7a'); line(c, cx - 428, 392, cx - 392, 392, '#e8dcc0', 3); T('6', cx - 410, 413, '700 28', '#f4ecd8');
    [-404, 404].forEach(function (q) { line(c, cx + q, 300, cx + q, 330, '#1e1418', 5); poly(c, [cx + q - 13, 330, cx + q + 13, 330, cx + q + 9, 362, cx + q - 9, 362], nig ? '#ffe6a0' : '#c8a878'); line(c, cx + q - 15, 329, cx + q + 15, 329, '#1e1418', 6); });
    [-392, -98, 98, 392].forEach(function (q, n) { var u = cx + q; poly(c, [u - 22, 566, u + 22, 566, u + 16, g + 4, u - 16, g + 4], n < 2 ? '#c0693a' : '#8a4428'); for (i = 0; i < 16; i++) { k = hash(i * 3 + n * 17); var an = -PI / 2 + (k - 0.5) * 2.3, r = 36 + hash(i + n * 5) * 42; poly(c, [u - 3, 568, u + Math.cos(an - 0.16) * r * 0.6, 568 + Math.sin(an - 0.16) * r * 0.6, u + Math.cos(an) * r, 568 + Math.sin(an) * r, u + Math.cos(an + 0.16) * r * 0.6, 568 + Math.sin(an + 0.16) * r * 0.6], [G.mid, G.li, G.dk, G.hi][i % 4]); } });
    for (i = 0; i < 26; i++) { x = cx - 380 + i * 30.4; k = hash(i * 7); for (var z = 0; z < 2 + k * 3; z++) poly(c, [x + z % 2 * 6, 322 + z * 9, x + 9 - z % 2 * 14, 328 + z * 9, x + 2, 338 + z * 9], [G.li, G.mid, G.dk][(z + i) % 3]); }
    c.fillStyle = vgrad(c, g, H + MY, [mix('#b07a50', K.pal.haze, 0.2), '#4a2c30']); c.fillRect(-MX, g, W + 2 * MX, H + MY - g); poly(c, [-MX, g, W + MX, g, W + MX, g + 10, -MX, g + 10], S.li); for (i = 0; i < 40; i++) { k = hash(i * 5 + 1); poly(c, [k * W * 1.1 - 40, g + 18 + (i % 8) * 13, k * W * 1.1 + 40 + (i % 5) * 16, g + 17 + (i % 8) * 13, k * W * 1.1 + 30, g + 23 + (i % 8) * 13], i % 3 ? rgba('#2a1828', 0.35) : rgba(L, 0.25)); }
    c.save(); c.globalCompositeOperation = 'multiply'; poly(c, [W * 0.56, -MY, W + MX, -MY, W + MX, g, W * 0.74, g], 'rgba(110,70,110,0.55)'); poly(c, [-MX, -MY, W + MX, -MY, W + MX, 90, -MX, 20], 'rgba(130,86,110,0.45)'); c.restore();      // the evening shadow of the houses opposite
    if (nig) { [[-234, 440, 250], [0, 440, 170], [234, 440, 250], [-404, 346, 120], [404, 346, 120]].forEach(function (q) { glow(c, cx + q[0], q[1], q[2], '#ffb040', 0.42); }); [-234, 0, 234].forEach(function (q) { poly(c, [cx + q - 90, g + 4, cx + q + 90, g + 4, cx + q * 1.3 + 150, H + MY, cx + q * 1.3 - 150, H + MY], 'rgba(255,190,90,0.2)'); }); }
  });
  set('old', function (c, K, o) { var P = kit().PAINT; if (P && P[o.paint]) P[o.paint](c, { W: K.W, t: K.t, time: K.time, dt: K.dt, p: o.p || {} }); }, { live: true });

  // ------------------------------------------------------------------ planes: pre-rendered layers
  var cur = null, nxt = null;      // prepared shots: {spec, W, res0, list, K, sky}
  function mkK(spec, W, res) {
    var p = pal(spec.pal), L = spec.light || {}, lx = L.x == null ? 0.7 : L.x;
    return { W: W, H: H, pal: p, res: res, light: { x: Math.abs(lx) <= 3 ? lx * W : lx, y: L.y == null ? 380 : L.y, r: L.r == null ? 46 : L.r, a: L.a == null ? 1 : L.a, halo: L.halo == null ? 1 : L.halo }, hazeK: spec.haze == null ? 1 : spec.haze, time: 0, t: 0, dt: 0, d: 1, cache: {} };
  }
  function build(spec, W, res) {
    var r = Math.min(res, 1900 / (W + 2 * MX));
    return { spec: spec, W: W, res0: res, K: mkK(spec, W, Math.min(res, 1.7)), r: r, sky: null, list: (spec.layers || []).map(function (l) { return { d: l[0], name: l[1], o: l[2] || {}, live: !!LIVE[l[1]], cv: null, bl: null }; }) };
  }
  function drawSky(P) {
    var K = P.K, L = K.light, W = K.W, cv = mkcv((W + 2 * MX) * 0.6, (H + 2 * MY) * 0.6), c = cv.getContext('2d'), s = P.spec.sky || K.pal.sky, i;
    c.setTransform(0.6, 0, 0, 0.6, MX * 0.6, MY * 0.6);
    var hy = P.spec.horizon || 580, g = c.createLinearGradient(0, 0, 0, hy); g.addColorStop(0, s[0]); g.addColorStop(0.4, s[1]); g.addColorStop(0.78, s[2]); g.addColorStop(1, s[3]); c.fillStyle = g; c.fillRect(-MX, -MY, W + 2 * MX, H + 2 * MY);
    if (P.spec.stars) for (i = 0; i < 190; i++) { var a = hash(i * 3.3); rect(c, hash(i * 1.9) * (W + 200) - 100, Math.pow(hash(i * 5.7), 1.3) * hy * 0.9, 1.2 + a * 1.9, 1.2 + a * 1.9, rgba('#fff6e0', (0.25 + 0.7 * a) * P.spec.stars)); }
    if (L.a > 0) { glow(c, L.x, L.y, W * 0.75 * L.halo, K.pal.light, 0.34 * L.a); glow(c, L.x, L.y, W * 0.3 * L.halo, K.pal.light, 0.5 * L.a); if (L.r > 0) { glow(c, L.x, L.y, L.r * 3.4, K.pal.light, 0.8 * L.a); disc(c, L.x, L.y, L.r, mix(K.pal.light, '#ffffff', 0.55)); } }
    if (P.spec.bands !== 0) for (i = 0; i < 9; i++) { var y = hy * (0.3 + 0.62 * hash(i * 7 + 2)), w = W * (0.2 + 0.4 * hash(i * 3)); puff(c, hash(i * 11) * W, y, w, 6 + hash(i) * 13, i % 2 ? K.pal.light : mix(K.pal.haze, K.pal.ink, 0.35), 0.16); }
    P.sky = paintOver(cv, { k: 0.85, dir: 0.04, seed: 5 + L.x * 0.01, res: 0.75 });
    c.setTransform(0.6, 0, 0, 0.6, MX * 0.6, MY * 0.6); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (P.spec.stars) for (i = 0; i < 90; i++) { a = hash(i * 3.3); rect(c, hash(i * 1.9) * (W + 200) - 100, Math.pow(hash(i * 5.7), 1.3) * hy * 0.8, 1.4 + a * 2.2, 1.4 + a * 2.2, rgba('#fff6e0', (0.3 + 0.7 * a) * P.spec.stars)); }
    if (L.a > 0 && L.r > 0) { c.fillStyle = mix(K.pal.light, '#ffffff', 0.5); c.beginPath(); for (i = 0; i < 26; i++) { a = i / 26 * TAU; c.lineTo(L.x + Math.cos(a) * L.r * (0.95 + 0.08 * hash(i)), L.y + Math.sin(a) * L.r * (0.95 + 0.08 * hash(i * 3))); } c.fill(); }
  }
  function drawPlane(P, l) {
    var K = P.K, W = K.W, r = P.r, cv = mkcv((W + 2 * MX) * r, (H + 2 * MY) * r), c = cv.getContext('2d'), hd = l.o.hz == null ? l.d : l.o.hz;
    c.setTransform(r, 0, 0, r, MX * r, MY * r); K.d = l.d; K.live = false;
    var f = SETS[l.name]; if (f) { c.save(); try { f(c, K, l.o); } catch (e) { if (root.console && console.warn) console.warn('cine set', l.name, e); } c.restore(); }
    var hn = HAND[l.name] || [0.45, 0.3, 0]; if (hn[0] > 0 && l.o.paint !== 0) paintOver(cv, { k: hn[0], dir: hn[1], edge: hn[2], seed: (l.o.seed || 1) + l.d * 13, res: r });
    c.setTransform(r, 0, 0, r, MX * r, MY * r); c.globalAlpha = 1; c.globalCompositeOperation = 'source-atop';
    var a = K.pal.hz * K.hazeK * Math.pow(1 - clamp(hd, 0, 1), 1.15);
    if (a > 0.01) { hazeOver(c, K, hd, -MX, 60, W + 2 * MX, 560); c.fillStyle = rgba(K.pal.haze, a * 0.72); c.fillRect(-MX, -MY, W + 2 * MX, 60 + MY); c.fillStyle = rgba(K.pal.haze, Math.min(0.97, a * 1.08)); c.fillRect(-MX, 620, W + 2 * MX, 300); }
    if (l.o.wrap !== 0 && K.light.a > 0) glow(c, K.light.x, K.light.y, W * 0.5, K.pal.light, 0.42 * K.light.a * (1 - l.d * 0.55));     // light wraps round the edges near the source
    if (l.o.dim) { c.fillStyle = rgba(K.pal.ink, l.o.dim); c.fillRect(-MX, -MY, W + 2 * MX, H + 2 * MY); }
    l.cv = l.o.blur ? blurred(cv, l.o.blur) : cv;
    if (P.spec.rack && !l.o.blur) l.bl = blurred(cv, 3);
  }
  function step(P, all) {        // builds one missing plane (true when complete)
    if (!P.sky) { drawSky(P); if (!all) return false; }
    for (var i = 0; i < P.list.length; i++) { var l = P.list[i]; if (!l.live && !l.cv) { drawPlane(P, l); if (!all) return false; } }
    return true;
  }
  function drop(P) { if (!P) return; kill(P.sky); P.sky = null; P.list.forEach(function (l) { kill(l.cv); kill(l.bl); l.cv = l.bl = null; }); for (var k in P.K.cache) kill(P.K.cache[k]); P.K.cache = {}; }
  function prepare(spec, W, res) {   // called with the NEXT shot while the current one runs: one plane per call, no hitch at the cut
    if (!HAS_DOM || !spec || (cur && cur.spec === spec)) return true;
    if (!nxt || nxt.spec !== spec || nxt.W !== W || nxt.res0 !== res) { drop(nxt); nxt = build(spec, W, res); }
    return step(nxt, false);
  }
  function free() { drop(cur); drop(nxt); cur = nxt = null; for (var k in GS) kill(GS[k]); GS = {}; if (scr) { kill(scr); kill(scr2); scr = scr2 = null; } }

  // ------------------------------------------------------------------ one camera for every scene engine (see w4/SHOTS.md)
  // camera(q, u, t, o) → {x, y, z, rot, bg, smear, soft}: q = a shot {size, frame, angle, focus, move, cam, amt, at0, lean}, u = 0..1 through the shot, t = seconds in it,
  // o = {W, dur, seed}. x, y: px the camera has moved at full depth (a layer of depth d moves by x·par), z: zoom around the middle, rot: radians,
  // bg: extra zoom of the far layers (dollyzoom), smear: px of sideways smear (whip), soft: 0..1 (memory)
  function camera(q, u, t, o) {            // q.joint 'in' | 'out': at the cut to the neighbour scene the camera stands exactly on the picture
    var j = q && q.joint, C, E; if (j && /^(crane|tilt)/.test(q.move || '')) { E = {}; for (C in q) E[C] = q[C]; E.amt = (q.amt == null ? 1 : q.amt) * 0.35; q = E; } C = cameraRaw(q, u, t, o); if (!j) return C;
    E = cameraRaw(q, j === 'in' ? 0 : 1, j === 'in' ? 0 : (o && o.dur) || 4, o); C.x -= E.x; C.y -= E.y; C.rot -= E.rot; C.z = Math.max(1, C.z / E.z); return C;
  }
  function cameraRaw(q, u, t, o) {
    o = o || {}; q = q || {}; var dur = o.dur || 4, rm = reduced(), a = q.amt == null ? 1 : q.amt, m = q.move, k = rm ? 0.5 : lerp(clamp(u, 0, 1), smooth(u), 0.75), v = k - 0.5, C = { x: 0, y: 0, z: 1.02, rot: 0, bg: 1, smear: 0, soft: 0 }, n, w, h;
    if (!m && q.cam) { n = q.cam; C.x = lerp(n[0], n[3], k); C.y = lerp(n[1], n[4], k); C.z = lerp(n[2], n[5], k); }
    else if (m === 'push') C.z = 1 + 0.08 * a * k; else if (m === 'pull') C.z = 1 + 0.09 * a * (1 - k);
    else if (m === 'pan') C.x = 130 * a * v; else if (m === 'track') C.x = 190 * a * v; else if (m === 'crab') { C.x = 170 * a * v; C.z = 1.03; }
    else if (m === 'tiltup') { C.y = -120 * a * v; C.z = 1.05; } else if (m === 'tiltdown') { C.y = 120 * a * v; C.z = 1.05; }
    else if (m === 'crane') { C.y = -150 * a * v; C.x = 44 * a * v; C.z = 1.06 - 0.05 * k; } else if (m === 'drone') { C.x = 110 * a * v; C.y = 34 * a * v; C.z = 1 + 0.06 * a * k; }
    else if (m === 'arc') { C.x = 150 * a * Math.sin(v * 1.9); C.z = 1.04 + 0.02 * Math.cos(v * 3); C.bg = 1 + 0.03 * v; }
    else if (m === 'dollyzoom' && !rm) C.bg = 1 + 0.42 * a * k;
    else if (m === 'zoom' && !rm) C.z = 1.01 + 0.34 * a * outC(clamp((t - (q.at0 == null ? 0.9 : q.at0)) / 0.22, 0, 1));
    else if (m === 'whip' && !rm) { w = clamp((t - (dur - 0.24)) / 0.24, 0, 1); C.x = 1100 * a * w * w * w; C.smear = 240 * w * w; }
    if (m === 'hand' && !rm) { h = t * 1.7 + (o.seed || 0); C.x += (Math.sin(h * 1.3) + Math.sin(h * 2.9 + 1) * 0.5) * 7 * a; C.y += (Math.sin(h * 1.7 + 2) + Math.sin(h * 3.7) * 0.4) * 6 * a; C.rot += Math.sin(h * 1.1) * 0.006 * a; C.z = 1.035; }
    if (q.angle === 'low') { C.y -= 26; C.z += 0.01; } else if (q.angle === 'ground' || q.angle === 'knee') { C.y -= 38; C.z += 0.01; } else if (q.angle === 'high' || q.angle === 'aerial') { C.y += 26; C.z += 0.01; }
    else if (q.angle === 'dutch') { C.rot += (q.lean || 1) * 0.085; C.z += 0.1; }
    if (q.focus === 'soft') C.soft = 1;
    return C;
  }

  // ------------------------------------------------------------------ the frame
  // draw(c, S, spec, res): S = {W, t:0..1, time, dt}. c is already scaled to the logical stage.
  // shot: the shot itself, for size / angle / focus / move (without move: spec.cam)
  function draw(c, S, spec, res, shot) {
    var W = S.W; res = res || 1;
    if (!cur || cur.spec !== spec || cur.W !== W || cur.res0 !== res) { if (nxt && nxt.spec === spec && nxt.W === W && nxt.res0 === res) { drop(cur); cur = nxt; nxt = null; } else { drop(cur); cur = build(spec, W, res); } step(cur, true); }
    var P = cur, K = P.K, rm = reduced(), q = shot || spec, C;
    K.speaker = S.who || null; K.time = S.time; K.t = clamp(S.t, 0, 1); K.dt = S.dt; K.live = true;
    C = camera({ joint: q.joint, move: q.move, amt: q.amt, at0: q.at0, angle: q.angle, lean: q.lean, focus: q.focus, cam: spec.cam || [0, 0, 1, 0, 0, 1.05] }, K.t, S.time, { W: W, dur: S.dur, seed: W % 7 });
    var cx = C.x, cy = C.y + (S.film ? 0 : spec.lift == null ? 34 : spec.lift), z = C.z, foc = q.focus;
    if (C.rot) { c.save(); c.translate(W / 2, H / 2); c.rotate(C.rot); c.translate(-W / 2, -H / 2); }
    c.save(); c.translate(W / 2 - cx * 0.06, H / 2 - cy * 0.06); c.scale((1 + (z - 1) * 0.25) * C.bg, (1 + (z - 1) * 0.25) * C.bg); c.translate(-W / 2, -H / 2); c.drawImage(P.sky, -MX, -MY, W + 2 * MX, H + 2 * MY); c.restore();
    var fx = spec.fx || {}, rk = spec.rack || (foc && foc.rack), shaftAt = fx.shaftD == null ? 0.7 : fx.shaftD, done = false;
    for (var i = 0; i < P.list.length; i++) {
      var l = P.list[i], par = l.o.par == null ? 0.12 + l.d * 1.1 : l.o.par, zz = (1 + (z - 1) * (0.3 + l.d)) * lerp(C.bg, 1, clamp(l.d * 1.5, 0, 1));
      if (l.o.until != null && S.time >= l.o.until) continue;
      if (fx.shafts && !done && l.d >= shaftAt) { shafts(c, K, fx.shafts); done = true; }
      c.save(); c.translate(W / 2 - cx * par, H / 2 - cy * par); c.scale(zz, zz); c.translate(-W / 2, -H / 2); K.d = l.d;
      var al = l.o.from != null ? smooth((S.time - l.o.from) / (l.o.fadeIn || 0.8)) : 1;
      if (al > 0) {
        c.globalAlpha = al;
        if (l.live) { var f = SETS[l.name]; if (f) try { f(c, K, l.o); } catch (err) { if (!draw.w) { draw.w = 1; if (root.console && console.warn) console.warn('cine set', l.name, err); } } }
        else if (l.cv) {
          var b = foc === 'soft' ? 1 : (foc === 'shallow' ? clamp((Math.abs(l.d - (q.fd == null ? 0.8 : q.fd)) - 0.12) / 0.3, 0, 1) : (foc === 'tilt' ? clamp((Math.abs(l.d - 0.5) - 0.18) / 0.25, 0, 1) : 0)); if (rk) { var fz = lerp(rk.from, rk.to, smooth((S.time - rk.at) / (rk.d || 0.9))); b = clamp(Math.abs(l.d - fz) / (rk.range || 0.45), 0, 1); }
          if (l.o.sway && !rm) c.translate(Math.sin(S.time * 0.8) * l.o.sway, 0);
          if (b > 0.02 && !l.bl) l.bl = blurred(l.cv, 3);
          if (b > 0.02 && l.bl) { c.drawImage(l.bl, -MX, -MY, W + 2 * MX, H + 2 * MY); if (b < 0.98) { c.globalAlpha = al * (1 - b); c.drawImage(l.cv, -MX, -MY, W + 2 * MX, H + 2 * MY); } }
          else c.drawImage(l.cv, -MX, -MY, W + 2 * MX, H + 2 * MY);
        }
      }
      c.restore();
    }
    if (fx.shafts && !done) shafts(c, K, fx.shafts);
    particles(c, K, fx);
    if (C.rot) c.restore();
    if (C.soft) { c.save(); c.globalAlpha = 0.3; c.fillStyle = K.pal.light; c.globalCompositeOperation = 'soft-light'; c.fillRect(0, 0, W, H); c.restore(); }
    if (C.smear > 4) { c.save(); for (i = 0; i < 40; i++) { c.globalAlpha = clamp(C.smear / 300, 0, 0.7) * (0.4 + 0.6 * hash(i)); c.fillStyle = [K.pal.haze, K.pal.light, K.pal.stone, K.pal.ink][i % 4]; brush(c, hash(i * 3) * W - 400, hash(i * 7) * H, 500 + hash(i) * 700, 8 + hash(i * 5) * 34, 0, i); } c.restore(); }
  }
  function shafts(c, K, o) {         // volumetric beams from the light source
    var n = o.n || 5, a = (o.a || 0.16), L = K.light, x = o.x == null ? L.x : X(K, o.x, 0.5), y = o.y == null ? L.y : o.y, len = o.len || 1100, dir = o.dir == null ? PI / 2 : o.dir, sp = o.spread || 1.5;
    c.save(); c.globalCompositeOperation = 'lighter';
    // soft beams: each is laid in five thin veils, the source lies a little outside, so that no edge and no tip is seen
    for (var i = 0; i < n; i++) { var q = dir + ((i + 0.5) / n - 0.5) * sp + (hash(i * 5) - 0.5) * 0.12 + Math.sin(K.time * 0.12 + i * 2) * 0.03, w = 0.02 + hash(i * 3) * 0.05, al = (a * (0.5 + 0.5 * Math.sin(K.time * 0.4 + i * 1.7)) + a * 0.3) * 0.13, x0 = x - Math.cos(q) * 150, y0 = y - Math.sin(q) * 150, L1 = (len + 150) * (0.7 + 0.3 * hash(i * 7)), g = c.createRadialGradient(x0, y0, 60, x0, y0, L1), k; g.addColorStop(0, rgba(K.pal.light, 0)); g.addColorStop(0.2, rgba(K.pal.light, al)); g.addColorStop(1, rgba(K.pal.light, 0)); c.fillStyle = g;
      for (k = 1; k <= 5; k++) { var v = w * (0.25 + k * 0.28), u = 9 * k; c.beginPath(); c.moveTo(x0 + Math.sin(q) * u, y0 - Math.cos(q) * u); c.lineTo(x0 + Math.cos(q - v) * L1 + Math.sin(q) * u, y0 + Math.sin(q - v) * L1 - Math.cos(q) * u); c.lineTo(x0 + Math.cos(q + v) * L1 - Math.sin(q) * u, y0 + Math.sin(q + v) * L1 + Math.cos(q) * u); c.lineTo(x0 - Math.sin(q) * u, y0 + Math.cos(q) * u); c.closePath(); c.fill(); } }
    c.restore();
  }
  function particles(c, K, fx) {
    var W = K.W, t = K.time, i, n, x, y, f, rm = reduced();
    n = Math.round((fx.dust == null ? 26 : fx.dust) * (rm ? 0.4 : 1));
    for (i = 0; i < n; i++) { var dep = hash(i * 7.7), v = (fx.wind == null ? 22 : fx.wind) * (0.4 + dep * 1.8); x = ((hash(i * 3.1) * (W + 80) + t * v + 1000 * (W + 80)) % (W + 80)) - 40; y = ((hash(i * 5.3) * 640 + Math.sin(t * 0.5 + i) * 18 - t * (fx.rise || 4) * dep + 6400) % 640) + 40; var near = clamp(1 - Math.abs(x - K.light.x) / (W * 0.6), 0.15, 1); f = 1.4 + dep * dep * 7; puff(c, x, y, f, f, K.pal.light, (0.12 + 0.5 * near * (1 - dep * 0.6)) * (0.6 + 0.4 * Math.sin(t * 1.3 + i * 2))); }
    if (fx.sand) for (i = 0; i < fx.sand; i++) { f = hash(i * 3.3); x = ((hash(i * 9.1) * (W + 300) + t * (420 + f * 700)) % (W + 300)) - 150; y = 300 + Math.pow(hash(i * 7.3), 0.7) * 400 + Math.sin(t * 3 + i) * 8; rect(c, x, y, 26 + f * 90, 1 + f * 1.8, rgba(K.pal.light, 0.1 + 0.2 * f)); }
    if (fx.embers) for (i = 0; i < fx.embers; i++) { f = (hash(i * 3.9) + t * (0.08 + hash(i) * 0.12)) % 1; x = hash(i * 7.1) * W + Math.sin(t * 1.2 + i) * 40 + f * 90; y = 680 - f * 620; f = Math.sin(f * PI); disc(c, x, y, 1 + hash(i * 5) * 2.4, rgba(fx.emberCol || '#ffa04a', f)); if (i % 3 === 0) puff(c, x, y, 13, 13, fx.emberCol || '#ff7a2a', 0.5 * f); }
    if (fx.rain) { c.strokeStyle = rgba(K.pal.light, 0.26); c.lineWidth = 1.5; c.beginPath(); for (i = 0; i < fx.rain; i++) { f = 0.6 + hash(i) * 0.8; x = ((hash(i * 3.7) * (W + 300) - t * 220 * f + 9000 * (W + 300)) % (W + 300)) - 100; y = ((hash(i * 9.7) * 800 + t * 1300 * f) % 800) - 40; c.moveTo(x, y); c.lineTo(x - 7 * f, y + 42 * f); } c.stroke(); }
    if (fx.flour) for (i = 0; i < fx.flour; i++) { f = (hash(i * 3.1) + t * 0.1) % 1; puff(c, hash(i * 7) * W, 120 + f * 520, 3 + hash(i) * 5, 3 + hash(i) * 5, '#ffffff', 0.5 * Math.sin(f * PI)); }
    if (fx.debris) for (i = 0; i < fx.debris; i++) { f = (hash(i * 5.1) + t * (0.12 + 0.2 * hash(i))) % 1; x = hash(i * 2.3) * W; y = fx.up ? 760 - f * 860 : f * 860 - 60; c.save(); c.translate(x, y); c.rotate(t * (1 + hash(i) * 3) + i); var s = 4 + hash(i * 9) * 18; poly(c, [-s, -s * 0.4, s * 0.3, -s * 0.7, s, s * 0.2, -s * 0.2, s * 0.6], mix(K.pal.stone, K.pal.ink, 0.4 + 0.5 * hash(i * 3))); c.restore(); }
  }
  // the lens: vignette, grain, letterbox. Also used for shots painted the old way. o: {bars 0..1, vig, grain, maxBar}
  function barH(W, max) { return clamp((H - W / 2.39) / 2, 26, max || 96); }
  function lens(c, S, o) {
    o = o || {};
    var W = S.W, g = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.68), v = o.vig == null ? 0.62 : o.vig; g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,' + (v * 0.22).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,0,0,' + v.toFixed(3) + ')'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (!reduced() && o.grain !== 0) { var n = Math.floor(S.time * 14), gx = hash(n) * 190, gy = hash(n * 3) * 190; try { var p = c.createPattern(grainTile(), 'repeat'); c.save(); c.globalAlpha = o.grain || 0.085; c.translate(-gx, -gy); c.fillStyle = p; c.fillRect(0, 0, W + 200, H + 200); c.restore(); } catch (e) { } }
    if (RB.paint && typeof RB.paint.grade === 'function') { try { RB.paint.grade(c, W, H, { strength: 0.8, local: true }); } catch (e) { } }
    else { c.save(); c.globalCompositeOperation = 'soft-light'; c.globalAlpha = 0.6; c.drawImage(canvasTile(), 0, 0, W, H); c.restore(); }
    if (o.noBars) return;
    var b = barH(W, o.maxBar) * smooth(o.bars == null ? 1 : o.bars); c.fillStyle = '#000'; c.fillRect(-4, -4, W + 8, b + 4); c.fillRect(-4, H - b, W + 8, b + 6);
  }
  // two drawn impact frames: first the picture turned into pure contrast, then shards of light in the accent colour. t = seconds since the hit
  function impact(c, W, t, spec) {
    var f = Math.floor(t * 12); if (t < 0 || f > 1) return;
    var P = pal(spec && spec.pal), cx = W * 0.6, cy = H * 0.45, i; c.save();
    if (f === 0) { c.globalCompositeOperation = 'difference'; c.fillStyle = '#e8dcc8'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'color'; c.fillStyle = P.haze; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; }
    for (i = 0; i < 26; i++) { var a = (i + hash(i * 3 + f)) / 26 * TAU, w = 0.012 + hash(i * 5 + f) * 0.05, r0 = 170 + hash(i * 7 + f) * 240; c.globalAlpha = f ? 0.55 : 0.95; c.fillStyle = f ? (i % 5 ? P.light : P.accent) : P.ink; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.7); c.lineTo(cx + Math.cos(a - w) * W, cy + Math.sin(a - w) * W); c.lineTo(cx + Math.cos(a + w) * W, cy + Math.sin(a + w) * W); c.fill(); }
    c.restore();
  }
  function cue(name) { try { if (name && RB.audio && typeof RB.audio.cue === 'function') RB.audio.cue(name); } catch (e) { } }

  // =================================================================== the shared camera (w4/SHOTS.md): one shot in, plain numbers out. Pure, no canvas, no state.
  // norm(shot) → {size, frame, angle, focus, rack, move, dir}. at(n, t, dur, {reduced, tone}) → where the camera is at second t:
  //   z = scale of the figures, bz = extra scale of the background, x / y = shift (1 = one parallax unit), rot, turn = figure turns (-1..1),
  //   near / far = blur 0..1 of figures / background, horizon = shift of the ground line as a share of the height (+ = lower), smear 0..1, soft 0..1
  var CAM = (function () {
    var SIZE = { ews: 0.05, ws: 0.27, fs: 0.84, mws: 1.02, cowboy: 1.14, ms: 1.26, mcu: 1.5, cu: 1.72, ecu: 3.7 };      // height of a grown person as a share of the picture height
    var BY_TYPE = { wide: 'ws', medium: 'ms', two: 'mcu', over: 'mcu', split: 'mcu', close: 'cu', reaction: 'cu', insert: 'ecu', pov: 'mws' };
    var FRAME = { two: 'two', over: 'ots', pov: 'pov', insert: 'insert' };
    var MOVE = { push: 'push', pull: 'pull', left: 'pan', right: 'pan', up: 'tiltup', down: 'tiltdown', still: 'static', crash: 'zoom', tilt: 'push', hand: 'hand' };
    function cl(v, a, b) { return v < a ? a : v > b ? b : v; }
    function es(u) { u = cl(u, 0, 1); return u * u * (3 - 2 * u); }
    function norm(sh) {
      var t = sh.type || '', o = {}, c = sh.cam;
      o.size = SIZE[sh.size] ? sh.size : (sh.colossus && t === 'wide' ? 'ews' : (BY_TYPE[t] || 'ms'));
      o.frame = sh.frame || FRAME[t] || 'single';
      o.angle = sh.angle || (c === 'tilt' ? 'dutch' : 'eye');
      var f = sh.focus; o.rack = f && f.rack || null; o.focus = o.rack ? 'rack' : (f || (/^(ews|ws|fs|mws|cowboy)$/.test(o.size) || o.frame === 'pov' ? 'deep' : 'shallow'));
      o.move = sh.move || MOVE[c] || (t === 'wide' || (!t && /^(ews|ws)$/.test(o.size)) ? 'pull' : 'push');
      o.dir = sh.dir === 'left' || (!sh.dir && c === 'left') ? -1 : 1; return o;
    }
    function at(n, t, dur, o) {
      o = o || {}; var u = cl(t / Math.max(0.1, dur), 0, 1), e = es(u), r = { z: 1, bz: 1, x: 0, y: 0, rot: 0, turn: 0, near: 0, far: 0, horizon: 0, smear: 0, soft: 0 }, big = n.size === 'ews' || n.size === 'ws' ? 0.6 : 1, m = n.move, d = n.dir;
      if (o.reduced) m = 'static';
      if (m === 'push') r.z = 1 + 0.075 * e; else if (m === 'pull') r.z = 1.085 - 0.085 * e;
      else if (m === 'pan') r.x = d * (e - 0.5) * 1.1;
      else if (m === 'tiltup') r.y = (1 - e) * -1.5; else if (m === 'tiltdown') r.y = (1 - e) * 1.5;
      else if (m === 'whip') { var w = cl((t - (dur - 0.24)) / 0.24, 0, 1); r.x = d * w * w * 5; r.smear = w; r.z = 1 + 0.03 * e; }
      else if (m === 'track') { r.x = d * (t * 0.85 - dur * 0.42); r.y = Math.sin(t * 7.1) * 0.02; }
      else if (m === 'crab') r.x = d * (e - 0.5) * 2.2;
      else if (m === 'arc') { r.x = d * (e - 0.5) * 1.7; r.turn = d * (0.5 - e) * 1.5; r.bz = 1.06; }
      else if (m === 'crane') { r.y = (1 - e) * 1.25; r.z = 1.14 - 0.14 * e; }
      else if (m === 'drone') { r.z = 1 + 0.16 * e; r.bz = 1 + 0.05 * e; r.y = (0.5 - e) * 0.6; r.x = d * (e - 0.5) * 0.5; }
      else if (m === 'hand') { r.x = Math.sin(t * 1.9) * 0.05 + Math.sin(t * 4.7) * 0.02; r.y = Math.sin(t * 2.7) * 0.06; r.rot = Math.sin(t * 1.3) * 0.007; r.z = 1.035; }
      else if (m === 'zoom') { var k = cl((t - 0.25) / 0.2, 0, 1), s = 1.70158, q = k - 1; r.z = 1 + 0.42 * (k <= 0 ? 0 : q * q * ((s + 1) * q + s) + 1); }
      else if (m === 'dollyzoom') { r.z = 1.02; r.bz = 1 + 0.42 * e; }
      r.z = 1 + (r.z - 1) * (m === 'zoom' || m === 'crane' || m === 'drone' ? 1 : big * 0.4 + 0.6);
      if (n.angle === 'dutch') { r.rot += 0.075 * d; r.z *= 1.1; }
      else if (n.angle === 'low') r.horizon = 0.13; else if (n.angle === 'knee') r.horizon = 0.08; else if (n.angle === 'ground') r.horizon = 0.19; else if (n.angle === 'high') r.horizon = -0.16; else if (n.angle === 'shoulder') r.horizon = -0.04;
      if (n.focus === 'shallow') r.far = 1; else if (n.focus === 'soft') { r.soft = 0.6; r.far = 1; }
      else if (n.focus === 'rack' && n.rack) { var a = n.rack.at == null ? 0.5 : n.rack.at, v = es((t - a * dur + 0.22) / 0.44), toFar = n.rack.to === 'far', fromFar = n.rack.from === 'far', f0 = fromFar ? 1 : 0, f1 = toFar ? 1 : 0, f = f0 + (f1 - f0) * v; r.near = f; r.far = 1 - f; r.rack = v; }
      return r;
    }
    return { norm: norm, at: at, SIZE: SIZE, sizes: Object.keys(SIZE), frames: ['single', 'dirty', 'two', 'three', 'ots', 'hip', 'pov', 'insert'], angles: ['eye', 'low', 'high', 'ground', 'knee', 'shoulder', 'dutch', 'top', 'aerial'], focuses: ['deep', 'shallow', 'soft', 'split', 'tilt', 'rack'], moves: ['static', 'push', 'pull', 'pan', 'tiltup', 'tiltdown', 'whip', 'track', 'crab', 'arc', 'crane', 'drone', 'hand', 'zoom', 'dollyzoom'] };
  })();

  RB.cine = {
    cam: CAM, camera: camera, draw: draw, prepare: prepare, free: free, lens: lens, impact: impact, paintOver: paintOver, brush: brush, lump: lump, drawBoss: drawBoss, barH: barH, cue: cue, reduced: reduced,
    set: set, sets: SETS, live: LIVE, insert: insert, bust: bust, pal: PAL,
    k: { clamp: clamp, lerp: lerp, smooth: smooth, outC: outC, hash: hash, rgba: rgba, mix: mix, lit: lit, rect: rect, poly: poly, line: line, disc: disc, ell: ell, ring: ring, rr: rr, vgrad: vgrad, hgrad: hgrad, glow: glow, puff: puff, X: X, fig: fig, gear: gear, church: church, house: house, clockFace: clockFace, hand: hand, windKey: windKey, automaton: automaton, person: person, isle: isle, dune: dune, skin: skin, lr: lr, MX: MX, MY: MY }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = RB.cine;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
