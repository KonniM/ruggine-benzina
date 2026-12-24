/* face.js — RB.face: one painted head for every scene (quests, episodes, story, side stories, cafe, library, cinema).
   BUILT from art-src/face/src/*.js by art-src/face/src/build.sh — change the parts, not this file.
   The head is a small relief in space: muscles move the skin, the light falls on it and is cut into angular painted planes;
   brush marks, brows, folds, scars, freckles and tears stick to the skin. So every turn (front … profile) and every feeling
   works for every person. Feelings come ONLY from the face: no symbols, ever.
   - var a = RB.face.make(cast)            cast = person data of the scene (skin, hair, hairStyle, beard, hat, glasses, age, child, scar …) or 'rider'
   - a.set(expr, {k: 0..1.2, sec, hard})   feeling, strength (0.4-0.6 = held back), sec = fades to a trace afterwards, hard = without a change-over
   - a.listen(expr, k)                     listening face that answers what the other one shows; a.set(null) = attentive listening
   - a.look(x, y)                          gaze target -1..1 as seen on the screen (x right, y down); a.talk(level 0..1)
   - a.goggles('brow'|'eyes'|'neck')       rider: pull the goggles down to hide the eyes; a.scarf(0..1) = scarf over mouth and nose
   - a.visor(0..1, hard)                   black knight: 0 = raised, 1 = shut (only the eyes glint in the slit)
   - a.step(dt)
   - a.draw(ctx, x, y, s, {turn, flip, pitch, roll, light, rim, tint, tintA, neck, still, detail}) → true, or false = could not draw
       x/y = between the eyes, s = half head width in px; crown at -1.42 s, chin at 1.3 s. s = 1 means STAGE units (crown -60, chin 60, no neck).
       turn: 0 front, ±0.5 three-quarter, ±1 profile, + = to the right of the screen. Default 0.5; flip = the same to the left.
       light: -1 from the left, 1 from the right; rim = colour of the light edge (false = none); neck: false = the scene draws it.
   - a.back(ctx, x, y, s, o)               only the hair that hangs behind the shoulders; then pass {noBack: 1} to draw
   Never throws; loads without a DOM. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var PI = Math.PI, TAU = PI * 2, api = {};
  function cl(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sm(a, b, v) { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rng(s) { return function () { s = (s * 16807 + 11) % 2147483647; return (s & 0xfffffff) / 0x10000000; }; }
  function sid(s) { var h = 7; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return h + 3; }
  function g2(x, y, cx, cy, rx, ry) { x = (x - cx) / rx; y = (y - cy) / ry; return Math.exp(-(x * x + y * y)); }
  // ---- colour
  function rgb(h) { if (typeof h !== 'string' || h.charAt(0) !== '#') return [160, 120, 90]; if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; var n = parseInt(h.slice(1, 7), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { a = rgb(a); b = rgb(b); var o = '#'; for (var i = 0; i < 3; i++) o += ('0' + Math.round(cl(lerp(a[i], b[i], t), 0, 255)).toString(16)).slice(-2); return o; }
  // 10 tones dark → light: shadows go to violet, lights to straw, never grey or black
  function ramp(base, o) {
    o = o || {}; var d = o.deep || '#2a1230', w = o.light || '#ffe6b4', m = o.mid || '#7a2f42', k = o.k || 1;
    return [mix(base, d, 0.78 * k), mix(base, d, 0.64 * k), mix(mix(base, m, 0.34), d, 0.40 * k), mix(mix(base, m, 0.30), d, 0.22 * k), mix(mix(base, m, 0.15), d, 0.09 * k), base, mix(base, w, 0.20 * k), mix(base, w, 0.38 * k), mix(base, w, 0.56 * k), mix(base, w, 0.76 * k)];
  }
  // ---- tables
  function tab(t) { return function (y) { var n = t.length; if (y <= t[0][0]) return t[0][1]; for (var i = 1; i < n; i++) if (y <= t[i][0]) { var a = t[i - 1], b = t[i], p = t[i - 2] || a, q = t[i + 1] || b, h = b[0] - a[0], u = (y - a[0]) / h, m0 = i > 1 ? (b[1] - p[1]) / (b[0] - p[0]) * h : b[1] - a[1], m1 = i < n - 1 ? (q[1] - a[1]) / (q[0] - a[0]) * h : b[1] - a[1], u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * m1; } return t[n - 1][1]; }; }
  var T_W = tab([[-1.42, 0.02], [-1.36, 0.34], [-1.22, 0.60], [-0.95, 0.85], [-0.6, 0.97], [-0.3, 0.99], [0, 0.95], [0.22, 0.95], [0.42, 0.90], [0.62, 0.83], [0.82, 0.73], [1.0, 0.57], [1.14, 0.41], [1.25, 0.24], [1.30, 0.04]]);
  var T_F = tab([[-1.42, -0.2], [-1.36, 0.12], [-1.22, 0.47], [-0.95, 0.77], [-0.6, 0.93], [-0.3, 0.97], [0, 0.93], [0.3, 0.92], [0.6, 0.93], [0.8, 0.94], [1.0, 0.90], [1.14, 0.88], [1.25, 0.76], [1.30, 0.56]]);
  var T_M = tab([[-1.42, -0.3], [-1.2, -0.2], [-0.6, -0.12], [0, -0.06], [0.4, -0.04], [0.62, 0.02], [0.82, 0.16], [1.0, 0.34], [1.14, 0.46], [1.30, 0.55]]);
  var T_B = tab([[-1.42, -0.4], [-1.36, -0.66], [-1.22, -0.92], [-0.95, -1.2], [-0.55, -1.38], [-0.1, -1.36], [0.25, -1.14], [0.48, -0.82], [0.64, -0.48], [0.82, -0.14], [1.0, 0.12], [1.14, 0.32], [1.30, 0.54]]);
  var T_N = tab([[-0.34, 0], [-0.16, 0.03], [0, 0.085], [0.2, 0.21], [0.36, 0.315], [0.43, 0.325], [0.49, 0.24], [0.545, 0.08], [0.60, 0]]);
  // ---- the personal shape
  var DEF = { jaw: 1, chin: 1, cheek: 1, nose: 1, noseW: 1, hook: 0, brow: 1, eye: 1, eyeX: 0.385, eyeY: 0, lips: 1, mouthW: 1, long: 1, full: 0, tiltE: 0, browTh: 1, browArch: 1, wide: 1, high: 1, ear: 1, neck: 1, gaunt: 0.5, gx: 0.62, gy: 0.68 };
  function feat(F, x, y) {
    var a = Math.abs(x), z = 0, s = 0.066 + 0.045 * sm(0.0, 0.42, y) * F.noseW, r = a / s;
    z += T_N(y) * F.nose * Math.exp(-Math.pow(r, 2.4) * 0.72) + F.hook * 0.05 * g2(x, y, 0, 0.13, 0.08, 0.12);
    z += 0.125 * F.nose * g2(a, y, 0.135 * F.noseW, 0.455, 0.062 * F.noseW, 0.066);
    z -= 0.135 * g2(a, y, 0.36, 0.0, 0.23, 0.15); z -= 0.05 * g2(a, y, 0.17, -0.04, 0.08, 0.12);
    z += 0.080 * F.brow * g2(a, y, 0.36, -0.27, 0.32, 0.085) + 0.03 * F.brow * g2(x, y, 0, -0.24, 0.16, 0.09);
    z += 0.085 * F.cheek * g2(a, y, 0.58, 0.27, 0.22, 0.14); z -= 0.10 * F.gaunt * g2(a, y, F.gx, F.gy, 0.17, 0.22); z += 0.08 * F.full * g2(a, y, 0.55, 0.55, 0.28, 0.25);
    z += 0.055 * g2(x, y, 0, 0.78, 0.27, 0.16); z -= 0.055 * g2(x, y, 0, 0.965, 0.2, 0.05); z += 0.085 * F.chin * g2(x, y, 0, 1.12, 0.2, 0.1);
    return z;
  }
  function surf(F, x, y) {                                                          // z of the skin at rest
    var W = T_W(y) * F.w(y), a = Math.abs(x), q = cl(a / Math.max(W, 0.01), 0, 1), c = Math.sqrt(1 - Math.pow(q, 2.1)), zm = T_M(y);
    return zm + (T_F(y) - zm) * Math.pow(c, 0.72) + feat(F, x, y);
  }
  // ---- muscles: name → f(|x|, y) = [outwards, down, forwards]; each one exists left and right
  var MUS = {
    brIn: function (a, y) { var w = g2(a, y, 0.15, -0.31, 0.19, 0.24); return [-0.035 * w, -0.20 * w, 0.012 * w]; },
    brOut: function (a, y) { var w = g2(a, y, 0.60, -0.33, 0.30, 0.25); return [0, -0.165 * w, 0]; },
    brDn: function (a, y) { var w = g2(a, y, 0.20, -0.29, 0.24, 0.15), v = g2(a, y, 0.55, -0.30, 0.22, 0.14); return [-0.075 * w, 0.150 * w + 0.030 * v, 0.045 * w]; },
    ckUp: function (a, y) { var w = g2(a, y, 0.50, 0.36, 0.27, 0.22); return [0.02 * w, -0.115 * w, 0.085 * w]; },
    noWr: function (a, y) { var w = g2(a, y, 0.13, 0.36, 0.13, 0.2), v = g2(a, y, 0.08, -0.05, 0.12, 0.1); return [0.015 * w, -0.075 * w, 0.02 * w + 0.03 * v]; },
    nost: function (a, y) { var w = g2(a, y, 0.16, 0.46, 0.08, 0.08); return [0.045 * w, -0.012 * w, 0.03 * w]; },
    lcUp: function (a, y) { var w = g2(a, y, 0.34, 0.76, 0.22, 0.2), v = g2(a, y, 0.50, 0.50, 0.22, 0.2); return [0.12 * w + 0.03 * v, -0.10 * w - 0.05 * v, -0.03 * w + 0.075 * v]; },
    lcDn: function (a, y) { var w = g2(a, y, 0.34, 0.86, 0.2, 0.18); return [0.01 * w, 0.085 * w, 0.02 * w]; },
    upUp: function (a, y) { var w = g2(a, y, 0.16, 0.66, 0.17, 0.12); return [0.01 * w, -0.06 * w, 0.03 * w]; },
    strt: function (a, y) { var w = g2(a, y, 0.36, 0.84, 0.24, 0.2); return [0.11 * w, 0.03 * w, -0.04 * w]; },
    puck: function (a, y) { var w = g2(a, y, 0.2, 0.8, 0.24, 0.16); return [-0.09 * w, 0, 0.09 * w]; },
    jaw: function (a, y) { var w = sm(0.72, 1.02, y) * (1 - 0.45 * sm(0.45, 0.95, a)); return [-0.05 * w * a, 0.36 * w, -0.10 * w]; },
    chUp: function (a, y) { var w = g2(a, y, 0, 1.07, 0.24, 0.14); return [0, -0.075 * w, 0.045 * w]; },
    clen: function (a, y) { var w = g2(a, y, 0.78, 0.72, 0.16, 0.2); return [0.05 * w, 0, 0.02 * w]; }
  };
  var MN = Object.keys(MUS), XN = ['lid', 'low', 'pup', 'lwDn', 'pres', 'skew', 'wet', 'red', 'pale', 'sore', 'neck'];   // XN: no skin muscles

  // =================================================================== feelings
  // [left, right] or one value. lid 0 shut · 1 normal · 1.4 wide; low = lower lid raised. h: tl tilt, pt nod down+, tn turn away, up lift
  // g = gaze offset [x (+ = the way the head is turned), y]; br = breath, bl = blink rate
  var EX = {
    neutral: { lid: 0.92, low: 0.06, lcUp: [0.10, 0.02], brIn: [0.08, 0], brOut: [0, 0.10] },
    happy: { lid: 0.90, low: 0.42, ckUp: [0.75, 0.62], lcUp: [1.0, 0.80], brOut: [0.22, 0.12], brIn: 0.08, upUp: 0.28, lwDn: 0.22, jaw: 0.07, pup: 0.25, red: 0.2, h: { tl: 0.07, up: 0.02, pt: -0.03 } },
    laugh: { lid: 0.20, low: 0.92, ckUp: [1.1, 1.0], lcUp: [1.0, 0.92], brOut: [0.5, 0.36], brIn: 0.3, upUp: 0.55, lwDn: 0.3, jaw: 0.74, noWr: 0.35, red: 0.35, h: { tl: -0.10, pt: -0.20, up: 0.04, tn: -0.22 }, laugh: 1 },
    love: { lid: 0.80, low: 0.30, ckUp: 0.42, lcUp: 0.80, brIn: 0.46, brOut: 0.20, jaw: 0.02, pup: 0.8, wet: 0.55, red: 0.34, h: { tl: 0.12, pt: 0.03 }, tender: 1, bl: 0.6 },
    proud: { lid: 0.62, low: 0.22, ckUp: 0.3, lcUp: [0.58, 0.44], brOut: [0.62, 0.55], brIn: 0.22, chUp: 0.35, pres: 0.35, h: { pt: -0.24, up: 0.05, tl: -0.03 }, g: [0, 0.10] },
    sad: { lid: 0.58, low: 0.10, brIn: [1.0, 0.86], brDn: [0.10, 0.06], lcDn: [0.85, 0.66], chUp: 0.62, pup: 0.2, wet: 0.45, pale: 0.12, h: { pt: 0.17, tl: 0.07, up: -0.03 }, g: [0.02, 0.42], bl: 0.5 },
    cry: { lid: 0.46, low: 0.58, brIn: [1.25, 1.10], brDn: [0.42, 0.34], brOut: -0.25, ckUp: 0.42, noWr: 0.30, lcDn: [0.9, 0.74], strt: [0.62, 0.5], upUp: 0.34, lwDn: 0.40, jaw: 0.20, chUp: 0.8, wet: 1, sore: 1, red: 0.45, h: { pt: 0.13, tl: -0.07, up: -0.03 }, g: [0, 0.2] },
    worried: { lid: 1.10, low: 0.16, brIn: [0.92, 0.76], brDn: [0.30, 0.22], lcDn: [0.34, 0.24], pres: 0.75, chUp: 0.25, pup: -0.1, h: { pt: 0.05, tl: -0.05 }, dart: 1 },
    scared: { lid: 1.42, low: 0.28, brIn: [1.05, 0.95], brOut: 0.55, brDn: [0.42, 0.36], strt: [0.95, 0.82], lwDn: 0.52, upUp: 0.12, jaw: 0.24, pup: -0.65, pale: 0.55, neck: 0.9, nost: 0.4, h: { pt: -0.02, tl: -0.05, back: 1 }, br: 2.4, bl: 0.3, tremble: 1 },
    shocked: { lid: 1.48, low: -0.10, brIn: 0.95, brOut: [1.15, 1.0], jaw: 0.80, puck: 0.30, pup: -0.45, pale: 0.35, h: { pt: -0.08, back: 1, tn: -0.24 }, bl: 0.15 },
    angry: { lid: 0.92, low: 0.55, brDn: [1.2, 1.08], brOut: 0.14, noWr: 0.42, nost: 0.9, ckUp: 0.18, upUp: [0.50, 0.34], lwDn: 0.42, strt: 0.34, lcDn: 0.42, jaw: 0.11, clen: 0.9, neck: 0.7, pup: -0.3, red: 0.4, h: { pt: 0.14, tl: 0.03, fwd: 1 }, g: [0, -0.14], bl: 0.3 },
    disgust: { side: -1, lid: 0.60, low: [0.80, 0.55], brDn: [0.95, 0.72], noWr: [1.35, 1.05], upUp: [1.25, 0.50], ckUp: [0.85, 0.35], lcUp: [0.12, 0], lcDn: [0.30, 0.60], chUp: 0.35, lwDn: 0.05, pale: 0.12, h: { tl: -0.10, tn: -0.32, pt: -0.07 }, g: [0.36, 0.08] },
    sly: { side: 1, lid: [0.55, 0.68], low: 0.45, brOut: [-0.10, 0.98], brIn: [0, 0.35], brDn: [0.42, 0], lcUp: [0.12, 0.98], ckUp: [0.10, 0.55], pres: 0.2, h: { tl: 0.09, pt: 0.06 }, g: [0.30, 0.02] },
    determined: { lid: 0.84, low: 0.34, brDn: [0.86, 0.78], pres: 0.55, chUp: 0.45, clen: 1, nost: 0.45, lcUp: [0.06, 0.0], h: { pt: 0.06, fwd: 0.5 }, bl: 0.4 },
    tired: { lid: [0.24, 0.31], low: 0.10, brOut: [-0.50, -0.38], brIn: [0.14, 0.22], lcDn: [0.20, 0.12], jaw: 0.15, pale: 0.45, sore: 0.40, h: { pt: 0.20, tl: 0.13, up: -0.05 }, g: [0, 0.12], bl: 1.6, slow: 1, nod: 1 },
    thinking: { side: 1, lid: [0.80, 0.94], low: 0.20, brOut: [0.05, 0.75], brDn: [0.42, 0.05], brIn: [0, 0.22], pres: 0.4, puck: 0.32, skew: 0.75, h: { tl: -0.09, pt: -0.05 }, g: [0.26, -0.42] },
    confused: { side: 1, lid: [0.76, 1.02], low: [0.26, 0.10], brOut: [0.0, 1.00], brIn: [0.12, 0.92], brDn: [0.50, 0], jaw: 0.10, upUp: [0, 0.15], strt: [0, 0.30], lcDn: [0.22, 0.05], skew: 0.80, h: { tl: 0.25, back: 0.25 }, g: [0.42, -0.14], dart: 0.35 },
    deadpan: { lid: 0.48, low: 0.12, brDn: 0.10, brOut: -0.12, lcDn: 0.10, pres: 0.30, h: {}, bl: 0.35, slow: 1, still: 1 },
    pain: { lid: [0.0, 0.26], low: 1, brDn: [1.05, 0.92], brIn: [0.55, 0.45], ckUp: [1.0, 0.8], noWr: 0.75, strt: [0.95, 0.8], upUp: 0.62, lwDn: 0.55, jaw: 0.10, neck: 0.8, red: 0.35, h: { tl: -0.14, pt: 0.14, tn: -0.08 }, br: 1.8, tremble: 0.6 },
    sing: { lid: 0.0, low: 0.78, brIn: [0.92, 0.82], brOut: [1.05, 1.15], jaw: 0.56, puck: 0.56, lcUp: 0.24, ckUp: 0.38, red: 0.18, h: { pt: -0.27, tl: 0.09, up: 0.07, tn: -0.18 }, sing: 1 },
    wink: { side: 1, lid: [0.88, 0.0], low: [0.3, 0.8], ckUp: [0.35, 0.95], lcUp: [0.55, 1.0], brOut: [0.45, -0.1], upUp: 0.12, h: { tl: 0.10 } }
  };
  // listening faces: what the partner shows → a small answer
  var LIS = {
    listen: { lid: 0.98, low: 0.14, brIn: [0.30, 0.12], brOut: [0.05, 0.28], lcUp: [0.20, 0.04], h: { tl: 0.04, pt: 0.03 } },
    warm: { lid: 0.86, low: 0.28, brIn: [0.40, 0.26], ckUp: 0.24, lcUp: [0.52, 0.22], pup: 0.3, h: { tl: 0.06, pt: 0.02 } },
    care: { lid: 0.94, low: 0.16, brIn: [0.78, 0.58], brDn: [0.16, 0.10], lcDn: 0.16, pres: 0.38, wet: 0.2, h: { tl: 0.07, pt: 0.06 } },
    doubt: { side: 1, lid: [0.72, 0.92], low: 0.24, brDn: [0.36, 0], brOut: [0, 0.60], pres: 0.25, skew: 0.35, lcUp: [0, 0.16], h: { tl: -0.05, pt: 0.02 } },
    fun: { lid: 0.86, low: 0.38, ckUp: [0.22, 0.44], lcUp: [0.18, 0.66], pres: 0.5, brOut: [0.05, 0.3], h: { tl: 0.05 } },
    guilt: { lid: 0.62, low: 0.14, brIn: [0.62, 0.48], pres: 0.62, lcDn: 0.22, chUp: 0.25, h: { pt: 0.13, tn: -0.06 }, g: [-0.3, 0.45] },
    alarm: { lid: 1.22, low: 0.1, brIn: 0.5, brOut: 0.52, brDn: 0.15, jaw: 0.14, h: { back: 0.4 } }
  };
  var ANSW = { neutral: 'listen', happy: 'warm', laugh: 'fun', love: 'warm', proud: 'fun', sad: 'care', cry: 'care', worried: 'care', scared: 'alarm', shocked: 'alarm', angry: 'guilt', disgust: 'doubt', sly: 'doubt', determined: 'listen', tired: 'care', thinking: 'listen', confused: 'fun', deadpan: 'doubt', pain: 'care', wink: 'fun', sing: 'warm' };
  var ALIAS = { serious: 'determined', smile: 'happy', smirk: 'sly', fear: 'scared', surprised: 'shocked', surprise: 'shocked', tender: 'love', hurt: 'pain', bored: 'deadpan', annoyed: 'angry', cool: 'sly', sleepy: 'tired', talk: 'neutral', crying: 'cry', ashamed: 'sad', suspicious: 'sly', hopeful: 'love', grin: 'happy', evil: 'sly', singing: 'sing', nervous: 'worried' };
  function exName(e) { return EX[e] || LIS[e] ? e : ALIAS[e] || 'neutral'; }
  function exOf(e) { e = exName(e); return EX[e] || LIS[e]; }
  // =================================================================== the cast: ONE look per person, for every file (decisions: CAST.md). RB.face.CAST
  var CAST = {
    rider: {name: {it: "Tu", de: "Du", es: "Tú"}, col: "#ffb25a", skin: "#c98a5e", hair: "#3b2218", hairStyle: "strand", hat: "pilot", glasses: "goggles", outfit: "coat", top: "#7a5a38", bottom: "#2f3d4d", accent: "#c8372d", scarf: 1, build: 0.98, tall: 1, age: 0.2, kind: "rider", iris: "#7f9a6a"},
    nonna: {name: {it: "Nonna Carmela", de: "Nonna Carmela", es: "Nonna Carmela"}, col: "#ffd27a", skin: "#e2b08a", hair: "#e8e4dc", hairStyle: "bun", glasses: "round", outfit: "apron", top: "#6a4478", bottom: "#533562", accent: "#f3ead8", build: 1.12, tall: 0.82, age: 1, fem: 1, lash: 1, ear: "#f6c35b"},
    guze: {name: {it: "Ġużè", de: "Ġużè", es: "Ġużè"}, col: "#7df9ff", skin: "#c98d63", hair: "#a9a39a", hairStyle: "short", beard: "moustache", outfit: "overalls", top: "#3f6f8f", bottom: "#2f556e", accent: "#e59a2f", build: 1.2, tall: 1.02, age: 0.7, hat: "cap", flatCap: 1, bigMoustache: 1, pencil: "#e59a2f", hatCol: "#5b93bd"},
    corsaro: {name: {it: "Corsaro", de: "Korsar", es: "Corsario"}, col: "#ff7a4a", skin: "#b98560", hair: "#2a211d", hairStyle: "long", beard: "stubble", hat: "bandana", glasses: "patch", outfit: "armor", top: "#5a4238", bottom: "#332a28", accent: "#b4542a", build: 1.16, tall: 1.08, age: 0.4, scar: 1},
    pescatore: {name: {it: "Il pescatore pazzo", de: "Der Verrückte Fischer", es: "El pescador loco"}, col: "#6fd0ff", skin: "#c88f62", hair: "#d8d2c4", hairStyle: "curly", beard: "full", hat: "straw", outfit: "stripes", top: "#e9e2cf", bottom: "#29506b", accent: "#e2a72e", build: 1.12, tall: 1, age: 0.7},
    rottame: {name: {it: "Il re dei rottami", de: "Der Schrottkönig", es: "El rey de la chatarra"}, col: "#e8b04a", skin: "#b87f58", hair: "#3a2c22", hairStyle: "bald", beard: "full", hat: "crown", outfit: "armor", top: "#6d4a2c", bottom: "#3a2e26", accent: "#d99a2b", build: 1.4, tall: 1.08, age: 0.55, metal: 1},
    cavaliere: {name: {it: "Il cavaliere nero", de: "Der Schwarze Ritter", es: "El caballero negro"}, col: "#c9d3e6", skin: "#caa184", hair: "#1c1a1e", hairStyle: "long", beard: "goatee", hat: "knight", outfit: "armor", top: "#2c3038", bottom: "#1f2228", accent: "#a11d22", build: 1.22, tall: 1.16, age: 0.4, hatCol: "#1c2233", steel: 1},
    strega: {name: {it: "La strega della tempesta", de: "Die Sturmhexe", es: "La bruja de la tormenta"}, col: "#b9a2ff", skin: "#bfb1b4", hair: "#efe9ff", hairStyle: "long", hat: "hood", outfit: "robe", top: "#3d3560", bottom: "#2a2546", accent: "#8d7bff", build: 0.86, tall: 1.05, age: 0.7, fem: 1, lash: 1, glow: "#b59bff"},
    gigante: {name: {it: "Il gigante", de: "Der Riese", es: "El gigante"}, col: "#d9c9a0", skin: "#b9a888", hair: "#7d8a55", hairStyle: "curly", beard: "full", outfit: "robe", top: "#8d7d60", bottom: "#6d5f48", accent: "#7d8a55", build: 1.5, tall: 1.3, age: 0.8, stone: 1},
    corsaro_grande: {name: {it: "Il grande corsaro", de: "Der Grosse Korsar", es: "El gran corsario"}, col: "#ff5a3a", skin: "#a9704c", hair: "#6d1f14", hairStyle: "long", beard: "full", hat: "pirate", outfit: "armor", top: "#4a1816", bottom: "#241b1c", accent: "#d9a13a", build: 1.36, tall: 1.18, age: 0.5, scar: "brow", scarBrow: 1},
    treno: {name: {it: "Il macchinista fantasma", de: "Der Geister-Lokführer", es: "El maquinista fantasma"}, col: "#9affd8", skin: "#a9c9bd", hair: "#dfeee8", hairStyle: "short", beard: "moustache", hat: "cap", outfit: "uniform", top: "#26323c", bottom: "#1c252c", accent: "#d9a13a", build: 1.05, tall: 1.1, age: 0.8, glow: "#8affd0"},
    elefante: {name: {it: "L'elefante di ferro", de: "Der Eisenelefant", es: "El elefante de hierro"}, col: "#d8b28a", skin: "#8b8178", hair: "#5a524c", hairStyle: "bald", outfit: "armor", top: "#6a5b4e", bottom: "#4b4038", accent: "#c4703a", build: 1.5, tall: 1.2, age: 0.7, trunk: 1, metal: 1, glow: "#ffb14a"},
    regina: {name: {it: "La regina della ruggine", de: "Die Rostkönigin", es: "La reina del óxido"}, col: "#ff8a4a", skin: "#c99a80", hair: "#8a2f14", hairStyle: "long", hat: "crown", outfit: "dress", top: "#7a2c16", bottom: "#4d1b10", accent: "#e39a3a", build: 0.92, tall: 1.14, age: 0.45, fem: 1, lash: 1, metal: 1, glow: "#ff9a3a"},
    gabbiere: {name: {it: "Il gabbiere", de: "Der Ausguck", es: "El vigía"}, col: "#8fd8ff", skin: "#d3a27c", hair: "#c9772f", hairStyle: "spiky", beard: "goatee", glasses: "monocle", outfit: "stripes", top: "#e6e0d2", bottom: "#3b4b60", accent: "#c4442e", build: 0.84, tall: 1.12, age: 0.35},
    ammiraglio: {name: {it: "L'ammiraglio", de: "Der Admiral", es: "El almirante"}, col: "#ffd45a", skin: "#c99f82", hair: "#d8d8d8", hairStyle: "short", beard: "full", hat: "captain", outfit: "uniform", top: "#22314f", bottom: "#1a2338", accent: "#e2b341", build: 1.22, tall: 1.16, age: 0.75, metal: 1, glow: "#ff5a3a"},
    orologiaio: {name: {it: "L'orologiaio", de: "Der Uhrmacher", es: "El relojero"}, col: "#d7b0ff", skin: "#d8c3b4", hair: "#1c1720", hairStyle: "short", beard: "goatee", hat: "tophat", topH: 2.42, topW: 0.84, brimW: 1.30, glasses: "monocle", outfit: "coat", top: "#33203f", bottom: "#1d1526", accent: "#d9a441", build: 0.8, tall: 1.2, age: 0.55, clockEye: 1},
    marinaia: {name: {it: "La marinaia", de: "Die Matrosin", es: "La marinera"}, col: "#9ae6c8", skin: "#a86f4a", hair: "#231a1a", hairStyle: "braid", hat: "bandana", outfit: "stripes", top: "#efe8d8", bottom: "#34495c", accent: "#2f8f7a", build: 0.92, tall: 1, age: 0.25, fem: 1, lash: 1},
    bambina: {name: {it: "La bambina", de: "Das Mädchen", es: "La niña"}, col: "#ffb7d0", skin: "#d9a077", hair: "#2f1d16", hairStyle: "ponytail", outfit: "dress", top: "#e0a52e", bottom: "#c8851f", accent: "#ffffff", build: 0.84, tall: 0.62, age: 0, fem: 1, lash: 1},
    ragazzo: {name: {it: "Il ragazzo", de: "Der Junge", es: "El chico"}, col: "#a8e07a", skin: "#c68b60", hair: "#1f1714", hairStyle: "curly", outfit: "shirt", top: "#4c8a4a", bottom: "#38404c", accent: "#f2e7c9", build: 0.82, tall: 0.88, age: 0.08},
    professore: {name: {it: "Il professore", de: "Der Professor", es: "El profesor"}, col: "#c9e2ff", skin: "#e2b999", hair: "#bdb7ae", hairStyle: "spiky", beard: "full", glasses: "round", outfit: "coat", top: "#8a7350", bottom: "#4a4034", accent: "#6d2f2f", build: 0.94, tall: 1.02, age: 0.85},
    pescivendola: {name: {it: "La pescivendola", de: "Die Fischfrau", es: "La pescadera"}, col: "#8fe3ff", skin: "#cc9468", hair: "#7a2f1c", hairStyle: "curly", hat: "headscarf", outfit: "apron", top: "#2f7f8c", bottom: "#245f69", accent: "#eef3ee", build: 1.22, tall: 0.98, age: 0.5, fem: 1, lash: 1},
    poliziotto: {name: {it: "Il poliziotto", de: "Der Polizist", es: "El policía"}, col: "#9db8ff", skin: "#d5a47d", hair: "#33261d", hairStyle: "short", beard: "moustache", hat: "captain", outfit: "uniform", top: "#28406e", bottom: "#1f2c48", accent: "#e8e8e8", build: 1.05, tall: 1.06, age: 0.45},
    cavaliere_vecchio: {name: {it: "Il vecchio cavaliere", de: "Der Alte Ritter", es: "El viejo caballero"}, col: "#dfe6ee", skin: "#dcb596", hair: "#eeeeea", hairStyle: "long", beard: "full", outfit: "armor", top: "#8f98a3", bottom: "#5b626c", accent: "#8d1f24", build: 1.04, tall: 1.06, age: 0.95},
    gatto: {name: {it: "Il gatto", de: "Der Kater", es: "El gato"}, col: "#ffc48a", rig: "cat", skin: "#d98a3d", accent: "#fff1da", tall: 0.4, build: 1, age: 0, kind: "cat", top: "#e08a3a"},
    radio: {name: {it: "Radio", de: "Radio", es: "Radio"}, col: "#9cff9a", rig: "radio", skin: "#8a4a2a", accent: "#f0d9a4", tall: 0.42, build: 1, age: 0, kind: "radio"},
    carmnu: {name: {it: "Carmnu", de: "Carmnu", es: "Carmnu"}, skin: "#c58a62", hair: "#f2efe8", hairStyle: "bald", beard: "full", hat: "captain", outfit: "uniform", top: "#d9882b", accent: "#fff1cf", age: 1, build: 1.2},
    gorga: {name: {it: "Ġorġa, la postina", de: "Ġorġa, die Postbotin", es: "Ġorġa, la cartera"}, skin: "#b97a52", hair: "#3a2418", hairStyle: "curly", hat: "cap", outfit: "uniform", top: "#2f4f8a", accent: "#f0c23a", age: 0.5, fem: 1, lash: 1},
    nina: {name: {it: "Nina", de: "Nina", es: "Nina"}, skin: "#d79c70", hair: "#5a3018", hairStyle: "ponytail", outfit: "stripes", top: "#e2574c", accent: "#fff", age: 0, child: 1, fem: 1, lash: 1},
    nannu: {name: {it: "Il nonno di Nina", de: "Ninas Opa", es: "El abuelo de Nina"}, skin: "#c08a66", hair: "#efece4", hairStyle: "short", beard: "stubble", glasses: "dark", outfit: "coat", top: "#5b4a3a", accent: "#c9b08a", age: 1},
    salvu: {name: {it: "Salvu", de: "Salvu", es: "Salvu"}, skin: "#b77b52", hair: "#cfcac0", hairStyle: "long", beard: "goatee", hat: "helmet", outfit: "coat", top: "#4a2c1c", accent: "#d9b36a", age: 0.9},
    bice: {name: {it: "L'ispettrice Bice", de: "Inspektorin Bice", es: "La inspectora Bice"}, skin: "#e0ac86", hair: "#7a2a1c", hairStyle: "bob", soft: 1, hat: "tophat", topH: 1.48, topW: 0.88, brimW: 1.34, hatCol: "#6a4a34", glasses: "monocle", outfit: "coat", top: "#8a6a3c", accent: "#3c2a18", age: 0.4, fem: 1, lash: 1},
    toni: {name: {it: "Toni, il barista", de: "Toni, der Barista", es: "Toni, el barista"}, skin: "#c58b62", hair: "#1f1612", hairStyle: "spiky", beard: "stubble", outfit: "apron", top: "#262a30", accent: "#8a4f2c", age: 0.3, scar: 1},
    rita: {name: {it: "Rita, la pescivendola", de: "Rita, die Fischhändlerin", es: "Rita, la pescadera"}, skin: "#bf8058", hair: "#241812", hairStyle: "bun", hat: "headscarf", outfit: "apron", top: "#1f7f86", accent: "#fff", age: 0.5, build: 1.2, fem: 1, lash: 1, hatCol: "#5f8f94"},
    marju: {name: {it: "Marju, il guardiano del faro", de: "Marju, der Leuchtturmwärter", es: "Marju, el farero"}, skin: "#b87850", hair: "#59504a", hairStyle: "short", beard: "full", hat: "beanie", outfit: "stripes", top: "#24456e", accent: "#fff", age: 0.6, build: 1.2},
    censu: {name: {it: "Ċensu, il minatore", de: "Ċensu, der Bergmann", es: "Ċensu, el minero"}, skin: "#a97452", hair: "#d8d4cc", hairStyle: "bald", beard: "full", hat: "miner", outfit: "overalls", top: "#5a5148", accent: "#ffd45a", age: 1},
    nottola: {name: {it: "Il professor Nottola", de: "Professor Nottola", es: "El profesor Nottola"}, skin: "#e3b590", hair: "#8c8378", hairStyle: "spiky", glasses: "round", outfit: "coat", top: "#3c5a42", accent: "#cde4c0", age: 0.6, build: 0.85},
    voce: {kind: "voice", name: {it: "La Voce", de: "Die Stimme", es: "La Voz"}},
    wistin: {name: {it: "Wistin, il custode", de: "Wistin, der Museumswärter", es: "Wistin, el vigilante"}, skin: "#cf9870", hair: "#4a3a2e", hairStyle: "bald", beard: "moustache", hat: "captain", outfit: "uniform", top: "#4d3f6b", accent: "#e8c45a", age: 0.7, build: 1.3},
    pawlinu: {name: {it: "Pawlinu", de: "Pawlinu", es: "Pawlinu"}, skin: "#c98f66", hair: "#2b1b12", hairStyle: "curly", outfit: "shirt", top: "#3fa7c9", accent: "#fff", age: 0, child: 1},
    leli: {name: {it: "Leli, suo padre", de: "Leli, sein Vater", es: "Leli, su padre"}, skin: "#bd8158", hair: "#2b1b12", hairStyle: "curly", beard: "stubble", outfit: "shirt", top: "#7d8a94", accent: "#fff", age: 0.4},
    speranza: {name: {it: "Speranza, il meteo", de: "Speranza, das Wetter", es: "Speranza, el tiempo"}, skin: "#e2ae88", hair: "#d9a441", hairStyle: "long", outfit: "dress", top: "#c23a6a", accent: "#ffd9e6", age: 0.4, fem: 1, lash: 1},
    lola: {name: {it: "Lola, la meccanica", de: "Lola, die Mechanikerin", es: "Lola, la mecánica"}, skin: "#c99872", hair: "#f4f1ea", hairStyle: "bob", hat: "bandana", outfit: "overalls", top: "#56683f", accent: "#c23a2a", age: 1, build: 0.85, fem: 1, lash: 1},
    berto: {name: {it: "Berto, marinaio dell'Arca", de: "Berto, Matrose der Arche", es: "Berto, marinero del Arca"}, skin: "#dba47c", hair: "#a5562a", hairStyle: "short", outfit: "stripes", top: "#6d2f2f", accent: "#f0e2c8", age: 0.2, build: 0.85},
    sette: {kind: "toy", topH: 1.72, topW: 1.20, topLean: 0.16, brimW: 1.50, hatCol: "#7a2c34", name: {it: "Numero 7", de: "Nummer 7", es: "Número 7"}, top: "#b8412f"},
    b4: {kind: "human", metal: 1, name: {it: "B-4", de: "B-4", es: "B-4"}, skin: "#86b8a4", hair: "#33584c", hairStyle: "bald", bot: 1, outfit: "coat", top: "#5fb08a", accent: "#ffd24a", iris: "#ffd24a", age: 0.2},
    doppio: {kind: "rider", ghost: 1, name: {it: "Il tuo doppio", de: "Dein Doppelgänger", es: "Tu doble"}},
    marija: {name: {it: "Marija, l'orologiaia", de: "Marija, die Uhrmacherin", es: "Marija, la relojera"}, skin: "#d8a47e", hair: "#4b3a4f", hairStyle: "braid", glasses: "monocle", outfit: "coat", top: "#3b3f63", accent: "#d9b45a", age: 0.5, fem: 1, lash: 1},
    capitano: {name: {it: "Il Capitano", de: "Der Kapitän", es: "El Capitán"}, col: "#9cc6ff", skin: "#a9704c", hair: "#6d1f14", hairStyle: "long", beard: "full", hat: "captain", outfit: "uniform", top: "#27405e", bottom: "#241b1c", accent: "#d9a13a", build: 1.36, tall: 1.18, age: 0.5, scar: "brow", scarBrow: 1, face: "corsaro_grande", hatCol: "#27405e"},
    mila: {name: {it: "Mila", de: "Mila", es: "Mila"}, col: "#ffd84a", skin: "#c98a62", hair: "#4a2a1a", hairStyle: "ponytail", outfit: "coat", top: "#f2c230", bottom: "#38404c", accent: "#7a4a28", build: 0.82, tall: 0.97, age: 0.2, iris: "#6f8a5c", freckles: 1, loose: 1, fem: 1, lash: 1.5},
    melita: {name: {it: "Prof.ssa Melita", de: "Frau Professor Melita", es: "Profesora Melita"}, col: "#bfe0c8", skin: "#e2b08a", hair: "#8d8f94", hairStyle: "bun", glasses: "round", outfit: "dress", top: "#3f5a4c", bottom: "#2f463a", accent: "#d8c79a", build: 0.8, tall: 1.1, age: 0.75, fem: 1, lash: 1},
    frutt: {name: {it: "Il Fruttivendolo", de: "Der Obsthändler", es: "El Frutero"}, col: "#a8dc7a", skin: "#c88f62", hair: "#6a5a48", hairStyle: "curly", beard: "moustache", hat: "straw", outfit: "apron", top: "#4f8a3c", bottom: "#5a4630", accent: "#e8dcc0", build: 1.12, tall: 1, age: 0.7},
    francesco: {name: {it: "Francesco", de: "Francesco", es: "Francesco"}, col: "#ff9c8a", skin: "#c99670", hair: "#43343a", hairStyle: "curly", wavy: 1, roar: 1, iris: "#8a7436", beard: "full", glasses: "round", glassCol: "#c99a34", noseLen: 0.20, outfit: "coat", top: "#7a5534", bottom: "#4a4034", accent: "#6d2f2f", build: 0.94, tall: 1.02, age: 0.35, pencil: "#e0402c", whiskers: 0.62, beardLen: 0.62, bulb: 0.17},
    aaron: {name: {it: "Aaron", de: "Aaron", es: "Aaron"}, col: "#f0ec5a", skin: "#d8a07c", hair: "#d6d3cc", hairStyle: "short", beard: "moustache", hat: "cap", capBand: "#dfa637", badge: 1, whiskers: 1, wildBrows: 1, bags: 1, redNose: 1, bulb: 0.21, noseLen: 0.15, roar: 1, hatLight: "#86b0a6", heavy: 1, peakCol: "#2f6f93", iris: "#94a83a", outfit: "uniform", top: "#e6e23a", bottom: "#1f2c48", accent: "#d9dfe2", build: 1.05, tall: 1.06, age: 0.65, hatCol: "#234c5a"},
    faro: {name: {it: "Il guardiano del faro", de: "Der Leuchtturmwärter", es: "El farero"}, col: "#8fd8ff", skin: "#d3a27c", hair: "#c9772f", hairStyle: "spiky", beard: "goatee", outfit: "stripes", top: "#e6e0d2", bottom: "#3b4b60", accent: "#c4442e", build: 0.84, tall: 1.12, age: 0.35, hat: "cap"},
    madre: {name: {it: "La donna di Birgu", de: "Die Frau von Birgu", es: "La mujer de Birgu"}, col: "#ffc0a0", skin: "#c99068", hair: "#3a2a24", hairStyle: "bun", outfit: "apron", top: "#7b3b2a", bottom: "#4d2a22", accent: "#f3ead8", build: 0.96, tall: 0.96, age: 0.45, fem: 1, lash: 1, hat: "headscarf", hatCol: "#7f9a94"},
    gan: {name: {it: "Il bambino", de: "Der Junge", es: "El niño"}, col: "#d7b0ff", skin: "#c68b60", hair: "#1f1714", hairStyle: "curly", outfit: "shirt", top: "#8a7a5a", bottom: "#38404c", accent: "#f2e7c9", build: 0.82, tall: 0.65, age: 0, hat: "cap"},
    topo: {kind: "mouse", name: {it: "Il topo", de: "Die Maus", es: "El ratón"}, skin: "#8f8078"}
  };
  Object.keys(CAST).forEach(function (k) { CAST[k].id = k; });
  // =================================================================== the last word on a face: the episodes put some people together from others (base: 'nonna', other hair …). Whatever comes in, age, sex and part have to be seen at once.
  // same: this person has ONE look, the one of CAST · on: only for this base · set: what is laid over it. Clothes, name, size and wear of the day stay as the story wants them.
  var LOOK = {
    pina: { set: { hairStyle: 'rollers', hair: '#ecd9a2', hat: null, glasses: null, beard: null, age: 0.95, fem: 1, lash: 1.3, skin: '#e6b48c', lipCol: '#c4163c', shade: '#3f8fa6', creo: '#e8b93c', creoR: 0.19, mole: 1, crease: 1, browCol: '#6a3226', iris: '#4a8a9c', ear: null, shape: { wide: 0.92, high: 1.0, jaw: 0.86, full: 0, long: 1.08, chin: 1.35, cheek: 2.0, nose: 1.30, noseW: 0.80, hook: 1.1, eye: 1.10, eyeX: 0.385, lips: 1.35, mouthW: 0.98, browTh: 0.55, browArch: 2.1, brow: 0.2, tiltE: 0.12, neck: 0.74, ear: 1.05, gaunt: 0.8 } } },      // Carmela's rival: rollers, creoles, painted lips, a sharp vain look; thin where Carmela is round
    madre: { same: 1, set: { lipCol: '#a8443c' } }, frutt: { same: 1 }, aaron: { same: 1 }, francesco: { same: 1 }, mila: { same: 1 }, capitano: { same: 1 },
    signora: { set: { crease: 0.8, fem: 1, lash: 1.1, age: 0.78, lipCol: '#a83c4c', creo: '#f2ead8', creoR: 0.075, hair: '#8f8a92' } },
    passante: { set: { fem: 1, lash: 1.2, lipCol: '#b8327a', shade: '#7a6ad0', creo: '#7af0ff', creoR: 0.13, age: 0.35 } },
    custode: { on: 'pescivendola', set: { crease: 0.9, fem: 1, lash: 1, age: 0.8, hair: '#c9c2bc', lipCol: '#b0483e', creo: '#d9b45a', creoR: 0.08 } },
    giovane: { set: { age: 0.08, freckles: 1, hairStyle: 'curly', shape: { wide: 0.98, jaw: 0.90, full: 0.25, long: 0.93, chin: 0.7, cheek: 0.8, nose: 0.80, noseW: 0.95, hook: 0, eye: 1.20, eyeX: 0.39, brow: 0.4, browTh: 0.85, lips: 1.05, neck: 0.76, gaunt: 0, ear: 1.25 } } },
    statua: { own: 1, set: { stone: 1, skin: '#a8743c', hair: '#6d4a26', iris: '#c99a56', hatCol: '#8a5c2c', freckles: null, tint: '#a8743a', tintA: 0.52 } }, doppio: { own: 1, set: {} },
    guida: { set: { bot: 1 } }, piccolo: { set: { bot: 1 } }, giardiniere: { set: { bot: 1 } },
    soldato: { set: { cheeks: 1, hat: 'captain', hatCol: '#a82a24' } }, soldato2: { set: { cheeks: 1, hat: 'captain', hatCol: '#982622' } },
    gorga: { set: { lipCol: '#b23c38', creo: '#f0c23a', creoR: 0.11, lash: 1.2 } }, speranza: { set: { lipCol: '#c8384c', shade: '#d98a4a', creo: '#f0c23a', creoR: 0.13, lash: 1.3 } },
    melita: { set: { crease: 0.7, lipCol: '#a04448', creo: '#f2ead8', creoR: 0.07, lash: 1 } }, lola: { set: { crease: 0.9, lipCol: '#b8324a', creo: '#d9b45a', creoR: 0.12, lash: 1.1 } },
    regina: { set: { lipCol: '#7c1226', shade: '#7a3a2a', creo: '#d9a13a', creoR: 0.14, lash: 1.4 } }, strega: { set: { lipCol: '#5e2f78', shade: '#6a5ab0', lash: 1.3 } }, marija: { set: { lipCol: '#9a3a52', creo: '#d9b45a', creoR: 0.08 } },
    bice: { set: { lipCol: '#a02a30', lash: 1.1 } }, rita: { set: { lipCol: '#b23c40', creo: '#e8b93c', creoR: 0.11 } }, pescivendola: { set: { lipCol: '#a83a34', creo: '#e8b93c', creoR: 0.10 } }, marinaia: { set: { lipCol: '#b04440', creo: '#e8b93c', creoR: 0.10 } }
  }, WEAR = /^(name|col|top|bottom|outfit|accent|tall|build|grease|scarf|gloves|bareHand|id|base|kind|rig|ghost|metal|stone)$/, OFF = /^(hat|hatCol|hair|hairStyle|beard|beardLen|bigMoustache|glasses|ear|pencil|age|fem|lash|iris|skin|scar|scarBrow|freckles)$/;
  function lastWord(o) {
    var w = o && LOOK[o.id], r, k, C; if (!w || w.on && o.base !== w.on) return o; r = {}; for (k in o) r[k] = o[k];
    if (w.same && (C = CAST[o.id])) { for (k in r) if (OFF.test(k)) r[k] = null; for (k in C) if (!WEAR.test(k)) r[k] = C[k]; }
    for (k in w.set) r[k] = w.set[k]; return r;
  }

  // =================================================================== the relief
  var NR = 64, NC = 76, NW = NC + 1, NV = NR * NW, MID = NC >> 1;                  // rows crown → chin, columns back-left → front → back-right
  function phiOf(j) { var t = j / NC * 2 - 1; return PI * (0.50 * t + 0.50 * t * t * t); }
  function rowY(i) { var t = i / (NR - 1); return i === NR - 1 ? 1.30 : -1.42 + 2.72 * (t < 0.1 ? t * 0.55 : 0.055 + (t - 0.1) * 1.05); }
  // big planes of a face (one side; the other is mirrored): the light is evened out inside each, so the edges between them read as cuts
  var FACETS = [[0, -1.2], [0, -0.92], [0.13, -0.62], [0.42, -0.72], [0.70, -0.62], [0.45, -1.0], [0.90, -0.45], [0, -0.36], [0.30, -0.42], [0.62, -0.36], [0.88, -0.12], [0.16, -0.10], [0.36, -0.10], [0.60, -0.04], [0.36, 0.10], [0, -0.05], [0, 0.18], [0.085, 0.10], [0.09, 0.27], [0, 0.40], [0.155, 0.46], [0, 0.56], [0.28, 0.27], [0.50, 0.24], [0.72, 0.18], [0.90, 0.20], [0.29, 0.50], [0.48, 0.50], [0.68, 0.46], [0.82, 0.55], [0.15, 0.65], [0.36, 0.72], [0.56, 0.76], [0.72, 0.80], [0.22, 0.98], [0, 0.97], [0.40, 0.98], [0.55, 1.02], [0, 1.12], [0.17, 1.13], [0.30, 1.16], [0.08, 1.25]];
  function Mesh(F) {
    var P = this.P = new Float32Array(NV * 3), A = this.A = new Float32Array(NV), Nz = this.noise = new Float32Array(NV), i, j, n, v, r = rng(F.seed), self = this;
    var XY = this.XY = new Float32Array(NV * 2), fr = this.front = new Float32Array(NV), FC = this.fc = new Int16Array(NV), sites = [];
    FACETS.forEach(function (q) { [-1, 1].forEach(function (s) { if (!q[0] && s < 0) return; var j = q[0] > 0.4 && q[1] > 0.1 && q[1] < 0.85 ? 0.16 : 0.045; sites.push([s * q[0] + (r() - 0.5) * j, q[1] + (r() - 0.5) * j]); }); }); this.nf = sites.length;
    for (i = 0; i < NR; i++) for (j = 0; j < NW; j++) {
      var y = rowY(i), ph = phiOf(j), s = Math.sin(ph), c = Math.cos(ph), W = T_W(y) * F.w(y), zm = T_M(y), sg = s < 0 ? -1 : 1, x = W * sg * Math.pow(Math.abs(s), 0.95), z; n = i * NW + j;
      if (c >= 0) { z = zm + (T_F(y) - zm) * Math.pow(c, 0.72); var a = Math.abs(x); z += feat(F, x, y) * sm(0, 0.25, c); x += sg * (0.06 * F.cheek * g2(a, y, 0.85, 0.24, 0.25, 0.16) - 0.07 * F.gaunt * g2(a, y, 0.8, F.gy, 0.2, 0.2)); }
      else z = zm + (T_B(y) - zm) * Math.pow(-c, 0.85);
      P[n * 3] = x; P[n * 3 + 1] = y > 0 ? y * F.long : F.yy(y); P[n * 3 + 2] = z; XY[n * 2] = x; XY[n * 2 + 1] = y; fr[n] = c;
      var ax = Math.abs(x), ao = 0;
      if (c > 0) ao = 0.15 * g2(ax, y, 0.18, -0.06, 0.10, 0.12) + 0.10 * g2(ax, y, 0.36, -0.12, 0.26, 0.07) + 0.26 * g2(x, y, 0, 0.60, 0.17, 0.05) + 0.12 * g2(x, y, 0, 0.965, 0.2, 0.045) + 0.07 * g2(ax, y, 0.30, 0.58, 0.05, 0.12) + 0.09 * g2(ax, y, F.gx + 0.04, F.gy, 0.16, 0.2) * F.gaunt;
      ao += 0.42 * sm(1.17, 1.29, y) + 0.12 * sm(0.85, 1.15, y) * sm(0.35, 0.6, ax); A[n] = ao; Nz[n] = r() - 0.5;
      FC[n] = -1; if (c > 0.12) { var bd = 9; for (v = 0; v < sites.length; v++) { var dx = x - sites[v][0], dy = y - sites[v][1], d = dx * dx + dy * dy; if (d < bd) { bd = d; FC[n] = v; } } }
    }
    for (i = 1; i < NR - 1; i++) for (j = 1; j < NC; j++) { n = i * NW + j; Nz[n] = Nz[n] * 0.5 + (Nz[n - 1] + Nz[n + 1] + Nz[n - NW] + Nz[n + NW]) * 0.2; }
    this.mus = {};
    MN.forEach(function (m) { ['L', 'R'].forEach(function (sd, q) {
      var idx = [], d = [], sg = q ? 1 : -1, f = MUS[m];
      for (var v = 0; v < NV; v++) { if (fr[v] <= 0.02 && m !== 'jaw') continue; var X = XY[v * 2], Y = XY[v * 2 + 1], sw = sm(-0.10, 0.10, X * sg); if (sw < 0.01) continue; var o = f(Math.abs(X), Y), g = sw * (m === 'jaw' ? 1 : sm(0, 0.25, fr[v])); if (Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) < 0.0015) continue; idx.push(v); d.push(o[0] * sg * g, o[1] * g, o[2] * g); }
      self.mus[m + sd] = [new Uint16Array(idx), new Float32Array(d)];
    }); });
  }
  Mesh.prototype.bind = function (x, y) {                                            // glue a point of the front to the relief
    var i, j, XY = this.XY, best = -1; for (i = 0; i < NR - 2; i++) if (rowY(i + 1) >= y) break;
    for (j = Math.floor(NC * 0.2); j < NC * 0.8; j++) { var n = i * NW + j; if (XY[n * 2] <= x && XY[n * 2 + 2] > x) { best = j; break; } }
    if (best < 0) best = x < 0 ? Math.floor(NC * 0.22) : Math.floor(NC * 0.78);
    var a = i * NW + best; return [a, cl((x - XY[a * 2]) / Math.max(1e-4, XY[a * 2 + 2] - XY[a * 2]), 0, 1), cl((y - rowY(i)) / (rowY(i + 1) - rowY(i)), 0, 1)];
  };

  // =================================================================== planes: closed outlines of "field > 0" on the relief (angular, as cut with a knife)
  var W2 = NW + 2, nxt = new Int32Array((NR + 3) * W2 * 2), used = [], fld = new Float32Array((NR + 2) * W2), stat = { paths: 0 };
  function put(a, b) { nxt[a] = b + 1; used.push(a); }
  function nodeOf(n) { return cl(Math.floor(n / W2) - 1, 0, NR - 1) * NW + cl(n % W2 - 1, 0, NC); }
  function outline(c, G, f, mk, off, j0, j1) {
    var i, j, k, n, X = G.X, Y = G.Y, any = false; j0 = j0 || 0; j1 = j1 == null ? NC : j1; stat.paths++;
    for (i = 0; i < used.length; i++) nxt[used[i]] = 0; used.length = 0;
    for (i = 0; i < NR + 2; i++) for (j = 0; j < W2; j++) { var ii = i - 1, jj = j - 1, v = -0.0005; if (ii >= 0 && jj >= j0 && ii < NR && jj <= j1) { v = f[ii * NW + jj] - off; if (mk) { var m = mk[ii * NW + jj]; if (m < v) v = m; } } fld[i * W2 + j] = v; }
    for (i = 0; i < NR + 1; i++) for (j = j0; j <= j1 + 1; j++) {
      n = i * W2 + j; var q = (fld[n] > 0 ? 1 : 0) | (fld[n + 1] > 0 ? 2 : 0) | (fld[n + W2 + 1] > 0 ? 4 : 0) | (fld[n + W2] > 0 ? 8 : 0); if (q === 0 || q === 15) continue;
      var t = n * 2, r = (n + 1) * 2 + 1, b = (n + W2) * 2, l = n * 2 + 1;
      switch (q) { case 1: put(l, t); break; case 2: put(t, r); break; case 3: put(l, r); break; case 4: put(r, b); break; case 5: put(l, t); put(r, b); break; case 6: put(t, b); break; case 7: put(l, b); break; case 8: put(b, l); break; case 9: put(b, t); break; case 10: put(t, r); put(b, l); break; case 11: put(b, r); break; case 12: put(r, l); break; case 13: put(r, t); break; case 14: put(t, l); break; }
    }
    for (k = 0; k < used.length; k++) {
      var e = used[k]; if (nxt[e] <= 0) continue; var p = [], guard = 0;
      while (nxt[e] > 0 && guard++ < 6000) { var en = nxt[e] - 1; nxt[e] = -1; n = e >> 1; var n2 = e & 1 ? n + W2 : n + 1, fa = fld[n], fb = fld[n2], u = fa / (fa - fb), a = nodeOf(n), z = nodeOf(n2); p.push(X[a] + (X[z] - X[a]) * u, Y[a] + (Y[z] - Y[a]) * u); e = en; }
      if (p.length < 8) continue; simplify(p, G.tol, c); any = true;
    }
    return any;
  }
  // long straight cuts: drop every point that lies closer than tol to the line of its neighbours
  function simplify(p, tol, c) {
    var n = p.length / 2, i, ax = p[0], ay = p[1], last = 0; c.moveTo(ax, ay);
    for (i = 2; i < n; i++) { var bx = p[i * 2], by = p[i * 2 + 1], dx = bx - ax, dy = by - ay, l = Math.sqrt(dx * dx + dy * dy) || 1e-4, bad = i - last > 26, k; for (k = last + 1; !bad && k < i; k++) { var d = Math.abs((p[k * 2] - ax) * dy - (p[k * 2 + 1] - ay) * dx) / l; if (d > tol) bad = true; } if (bad) { last = i - 1; ax = p[last * 2]; ay = p[last * 2 + 1]; c.lineTo(ax, ay); } }
    c.lineTo(p[n * 2 - 2], p[n * 2 - 1]); c.closePath();
  }

  // =================================================================== a person
  var PRE = [                                                                      // the main cast: each one has to be known by the black outline alone
    [/nonna/, { wide: 1.08, high: 0.92, jaw: 1.14, full: 0.62, long: 0.93, chin: 0.75, cheek: 1.5, nose: 0.98, noseW: 1.25, hook: 0.35, eye: 1.04, eyeX: 0.375, lips: 0.95, mouthW: 1.06, browTh: 0.75, brow: 0.35, ear: 1.05, neck: 0.92, tiltE: -0.05, gaunt: 0.05, warm: 1 }],
    [/gu[zż]|ġuż/, { wide: 1.17, high: 0.88, jaw: 1.24, full: 0.70, gaunt: 0, long: 0.94, chin: 0.9, nose: 1.5, noseW: 2.05, hook: 0, eye: 1.0, eyeX: 0.375, browTh: 1.5, brow: 1.3, ear: 1.25, neck: 1.28 }],
    [/carmnu/, { wide: 0.98, high: 1.04, jaw: 1.02, long: 1.08, nose: 1.25, noseW: 1.05, hook: 1.0, eye: 0.92, browTh: 1.4, ear: 1.15, brow: 1.2 }],
    [/[gġ]or[gġ]a/, { wide: 0.93, high: 1.05, jaw: 0.88, long: 1.08, chin: 1.0, nose: 1.22, noseW: 0.95, hook: 1.1, eye: 1.0, eyeX: 0.365, cheek: 1.5, neck: 0.84, lips: 1.25, browTh: 1.0 }],
    [/^mila/, { wide: 0.96, high: 1.03, jaw: 0.80, full: 0.35, gaunt: 0, long: 0.91, chin: 0.55, nose: 0.80, noseW: 0.80, hook: 0.45, eye: 1.20, eyeX: 0.39, cheek: 1.0, brow: 0.35, neck: 0.68, lips: 1.62, mouthW: 0.96, browTh: 0.72, browArch: 1.35, tiltE: 0.05 }],
    [/toni/, { wide: 1.07, high: 0.95, jaw: 1.36, long: 0.97, chin: 1.7, nose: 1.22, noseW: 1.45, hook: 0, eye: 0.88, eyeX: 0.37, neck: 1.35, browTh: 1.6, brow: 1.5, mouthW: 1.12, lips: 0.85, cheek: 0.7, gaunt: 0.15, ear: 1.1 }],
    [/marinaia/, { wide: 1.02, high: 1.02, jaw: 1.0, long: 0.90, chin: 0.6, nose: 0.74, noseW: 1.40, hook: 0, cheek: 1.8, lips: 1.55, eye: 1.13, eyeX: 0.41, browTh: 0.85, browArch: 1.6, neck: 0.80, tiltE: 0.08, gaunt: 0.05 }],
    [/bice/, { wide: 0.90, high: 1.06, jaw: 0.86, long: 1.12, chin: 1.25, nose: 1.16, noseW: 0.78, hook: 0.4, eye: 0.96, neck: 0.78, cheek: 1.6 }],
    [/rita/, { wide: 1.10, high: 0.96, jaw: 1.16, full: 0.5, long: 0.96, nose: 0.86, noseW: 1.2, eye: 1.02, neck: 1.05, lips: 1.35 }],
    [/nottola|professor/, { wide: 0.92, high: 1.12, jaw: 0.80, long: 1.08, chin: 0.7, nose: 1.32, noseW: 0.85, hook: 0.7, eye: 1.05, ear: 1.3, neck: 0.72 }],
    [/wistin/, { wide: 1.14, high: 0.92, jaw: 1.32, full: 0.7, long: 0.96, chin: 0.7, nose: 0.95, noseW: 1.35, eye: 0.9, neck: 1.35 }],
    [/lola/, { wide: 0.94, high: 1.0, jaw: 0.94, long: 1.0, chin: 1.2, nose: 0.92, cheek: 1.8, eye: 0.98, neck: 0.85 }],
    [/corsaro_grande/, { wide: 1.08, high: 1.02, jaw: 1.20, long: 1.05, chin: 1.3, nose: 1.22, noseW: 1.2, hook: 0.55, browTh: 1.6, brow: 1.4, eye: 0.98, neck: 1.35, ear: 1.05 }],
    [/melita/, { wide: 0.90, high: 1.08, jaw: 0.86, long: 1.10, chin: 0.9, nose: 1.12, noseW: 0.82, cheek: 1.6, neck: 0.74, browTh: 0.7, lips: 0.8, full: 0 }],
    [/francesco/, { wide: 0.86, high: 0.92, jaw: 0.90, long: 1.04, chin: 1.0, nose: 1.6, noseW: 1.05, hook: 0.6, eye: 1.08, gaunt: 0.35, browTh: 1.3, neck: 0.80, ear: 1.05 }],
    [/aaron/, { wide: 0.87, high: 0.88, jaw: 1.04, full: 0.15, gaunt: 0.35, gy: 0.60, long: 0.98, chin: 1.2, nose: 1.75, noseW: 1.35, hook: 0.4, eye: 1.16, browTh: 2.1, brow: 1.5, neck: 0.86, ear: 1.25, cheek: 1.2 }],
    [/ammiraglio/, { wide: 0.97, high: 1.05, jaw: 1.08, long: 1.14, chin: 1.4, nose: 1.30, noseW: 0.9, hook: 1.1, brow: 1.5, eye: 0.90, cheek: 1.8, neck: 1.1 }],
    [/corsaro/, { wide: 1.02, jaw: 1.16, long: 1.06, chin: 1.45, nose: 1.15, noseW: 1.1, hook: 0.8, browTh: 1.5, neck: 1.25 }]
  ];
  // six kinds of skull for everybody without a shape of their own: 0 round, 1 long, 2 square, 3 pointed, 4 hawk, 5 pear
  var KIND = [{ wide: 1.12, high: 0.93, jaw: 1.20, long: 0.92, chin: 0.6, nose: 0.88, noseW: 1.6, hook: 0, full: 0.6, brow: 0.8, neck: 1.2, gaunt: 0 }, { wide: 0.89, high: 1.06, jaw: 0.92, long: 1.17, chin: 1.5, nose: 1.45, noseW: 0.85, hook: 0.3, full: 0, brow: 1.0, neck: 0.82, gaunt: 0.7 }, { wide: 1.05, high: 0.93, jaw: 1.40, long: 1.0, chin: 1.8, nose: 1.1, noseW: 1.4, hook: 0.2, full: 0.1, brow: 1.7, browTh: 1.5, neck: 1.42, gaunt: 0.3 }, { wide: 1.05, high: 1.13, jaw: 0.78, long: 1.0, chin: 1.0, nose: 0.95, noseW: 0.8, hook: 0.7, full: 0, brow: 0.8, eye: 1.08, neck: 0.74, gaunt: 0.4 }, { wide: 0.96, high: 0.98, jaw: 0.98, long: 1.08, chin: 0.45, nose: 1.65, noseW: 1.1, hook: 1.6, full: 0, brow: 1.45, cheek: 1.8, neck: 0.95, gaunt: 0.55 }, { wide: 0.93, high: 0.97, jaw: 1.44, long: 1.0, chin: 0.6, nose: 1.15, noseW: 1.7, hook: 0, full: 0.55, brow: 0.9, neck: 1.28, gaunt: 0 }];
  var WHO = { pescatore: 4, rottame: 2, cavaliere: 1, strega: 3, gigante: 5, treno: 0, regina: 1, gabbiere: 3, orologiaio: 3, ragazzo: 3, pescivendola: 5, poliziotto: 2, cavaliere_vecchio: 1, carmnu: 4, nannu: 5, salvu: 4, marju: 2, censu: 0, pawlinu: 3, leli: 5, speranza: 3, berto: 1, sette: 0, marija: 4, frutt: 0, faro: 1, madre: 0, doppio: -1 };
  function buildShape(d, id) {
    var h = sid(id), r = rng(h), F = {}, k, i; for (k in DEF) F[k] = DEF[k]; function v(a) { return (r() + r() - 1) * a; }
    var child = d.child || (d.age != null && d.age < 0.05 && !d.metal) || num(d.tall, 1) < 0.7, old = cl(num(d.age, 0.35), 0, 1), fem = !!d.fem, b = num(d.build, 1) - 1;
    F.wide += v(0.13) + b * 0.22; F.high += v(0.10); F.jaw += v(0.24) + b * 0.40; F.cheek += v(0.8); F.nose += v(0.44) + old * 0.16; F.noseW += v(0.44) + b * 0.4; F.hook = Math.max(0, r() - 0.45) * 1.8; F.eyeX += v(0.03); F.ear += v(0.24) + old * 0.18; F.neck += b * 0.9 + v(0.12);
    F.brow += v(0.8); F.lips += v(0.5) - old * 0.22; F.mouthW += v(0.18); F.long += v(0.15) - b * 0.1; F.browTh += v(0.7); F.tiltE = v(0.16); F.full = cl(b * 1.6, 0, 0.7); F.chin += v(1.0); F.gx += v(0.10); F.gy += v(0.14); F.gaunt = cl(0.38 + v(0.42) + old * 0.35 - F.full, 0, 1);
    var kd = WHO[String(id).toLowerCase()]; if (kd == null) kd = h % 6; if (kd >= 0 && !child) for (k in KIND[kd]) F[k] = KIND[kd][k] + (F[k] - DEF[k]) * 0.22;
    if (fem) { F.jaw -= 0.10; F.brow -= 0.4; F.nose -= 0.10; F.lips += 0.25; F.browTh -= 0.22; F.browArch = 1.3; F.neck -= 0.14; F.chin -= 0.15; F.gaunt *= 0.45; }
    if (child) { F.wide = 1.02; F.high = 1.10; F.jaw = 0.86; F.nose = 0.46; F.noseW = 0.84; F.hook = 0; F.brow = 0.2; F.full = 0.8; F.eye = 1.28; F.eyeY = 0.10; F.eyeX = 0.40; F.long = 0.86; F.chin = 0.45; F.lips = 0.95; F.browTh = 0.72; F.cheek = 0.6; F.neck = 0.62; F.ear = 1.05; F.gaunt = 0; }
    else { var nm = String(id).toLowerCase(); for (i = 0; i < PRE.length; i++) if (PRE[i][0].test(nm)) { for (k in PRE[i][1]) F[k] = PRE[i][1][k]; break; } }
    if (fem && !child && !/nonna/.test(String(id).toLowerCase())) { F.lips = Math.max(F.lips, 1.4); F.jaw = Math.min(F.jaw, 1.02); F.chin = Math.min(F.chin, 1.0); F.neck *= 0.88; F.browTh = Math.min(F.browTh, 0.82); F.browArch = Math.max(F.browArch, 1.4); F.eye = Math.max(F.eye, 1.09); F.brow = Math.min(F.brow, 0.5); }      // a woman is seen as a woman at medium shot size
    if (d.shape) for (k in d.shape) F[k] = d.shape[k];
    F.child = child ? 1 : 0; F.old = child ? 0 : old; F.fem = fem; F.seed = h; F.jaw = Math.max(0.78, F.jaw);
    F.w = function (y) { return F.wide * (1 + (F.jaw - 1) * sm(0.2, 0.95, y) + F.full * 0.12 * g2(0, y, 0, 0.62, 1, 0.35) + (child ? 0.05 * g2(0, y, 0, -0.5, 1, 0.5) : 0)); };
    F.yy = function (y) { return y < -0.3 ? -0.3 + (y + 0.3) * F.high : y; };
    return F;
  }
  // the rider: a face of its own, not a mask
  var RIDER = { skin: '#c98a5e', hair: '#3b2218', hairStyle: 'strand', hat: 'pilot', glasses: 'goggles', age: 0.24, iris: '#6f8a5c', sun: 1, freckles: 1, scarBrow: 1, scarLip: 1, breakBrow: 1, scarf: 1, crooked: 1, dust: 1, shape: { jaw: 0.95, chin: 1.05, cheek: 1.35, nose: 1.02, noseW: 0.96, hook: 0.5, brow: 0.95, eye: 1.02, lips: 1.08, mouthW: 1.02, long: 1.02, browTh: 1.18, browArch: 0.9, tiltE: -0.03 } };
  var FEM = /nonna|strega|regina|marinaia|bambina|pescivendola|gorga|nina|bice|rita|speranza|lola|marija|melita|mila/;
  // what build() makes never changes afterwards: heads with the same face share it
  var SHAPES = {}, shN = 0, BUILT = ['marks', 'brows', 'folds', 'fore', 'sadF', 'dots', 'scars', 'stub', 'trk', 'clumps', 'hm'];
  function shapeKey(d) { var o = {}; Object.keys(d).sort().forEach(function (k) { if (!/^(name|col|top|bottom|accent|outfit|base|kind|__n|iris|hatCol|tint|tintA|voice|rig)$/.test(k)) o[k] = d[k]; }); return JSON.stringify(o); }
  function Head(cast) {
    var d = {}, k, src = lastWord(typeof cast === 'string' ? { kind: cast === 'rider' ? 'rider' : 'human', id: cast } : (cast || {})), rid = src.kind === 'rider' || src.id === 'rider' || src.rig === 'rider';
    if (rid) for (k in RIDER) d[k] = RIDER[k]; for (k in src) if (src[k] != null && !(rid && !(LOOK[src.id] || {}).own && /^(hat|glasses|hairStyle|skin|hair|age|beard|build|scarf)$/.test(k))) d[k] = src[k];
    d.id = src.id || src.key || (src.name && src.name.it) || (rid ? 'rider' : 'x' + (src.skin || '') + (src.hair || '') + (src.hat || '')); if (d.fem == null && FEM.test(String(d.id).toLowerCase())) d.fem = 1;
    this.d = d; this.rider = rid; var sk = shapeKey(d), sh = SHAPES[sk]; this.F = sh ? sh.F : buildShape(d, d.face || d.id); this.M = sh ? sh.M : new Mesh(this.F); this.seed = this.F.seed; this.skin = d.skin || '#c98d63'; if (d.ghost) this.skin = mix(this.skin, '#8fd6d0', 0.55);
    this.pal(); this.born();
    var self = this; ['X', 'Y', 'Z', 'L', 'N', 'NXs', 'tmp', 'm1', 'lt', 'hl', 'rt'].forEach(function (q) { self[q] = new Float32Array(NV); }); this.Q = new Float32Array(NV * 3); this.NN = new Float32Array(NV * 3); this.S = { X: new Float32Array(NV), Y: new Float32Array(NV), tol: 1 };
    if (sh) BUILT.forEach(function (q) { self[q] = sh[q]; }); else { this.build(); if (shN++ > 80) { SHAPES = {}; shN = 0; } sh = SHAPES[sk] = { F: this.F, M: this.M }; BUILT.forEach(function (q) { sh[q] = self[q]; }); } this.set('neutral', { hard: 1 });
  }
  Head.prototype.born = function () {
    this.v = {}; this.sv = {}; this.tg = {}; this.dl = {}; this.expr = 'neutral'; this.k = 1; this.via = null; this.viaT = 0; this.hold = 0;
    this.t = hash(this.seed) * 20; this.bl = 0; this.blT = 1 + hash(this.seed + 1) * 2; this.gx = this.gy = this.tx = this.ty = this.dx = this.dy = 0; this.dt = 0.4;
    this.hd = { tl: 0, pt: 0, tn: 0, up: 0, fwd: 0, back: 0 }; this.hv = { tl: 0, pt: 0, tn: 0, up: 0, fwd: 0, back: 0 };
    this.lev = 0; this.vis = [0, 0, 0]; this.vtg = [0, 0, 0]; this.vt = 0; this.cryT = 0; this.vz = this.vzT = this.gog = this.gogT = this.sc = this.scT = this.lag = this.lagV = this.lastYaw = this.sw = 0; this.swT = 3;
  };
  Head.prototype.pal = function () {
    var s = this.skin, d = this.d; this.rs = ramp(s); this.lipC = d.lipCol ? mix(s, d.lipCol, 0.78) : mix(s, d.fem ? '#8e2f38' : '#8a3a38', d.fem ? 0.52 : 0.40); this.hairC = d.hair || '#3a2a20'; if (d.ghost) this.hairC = mix(this.hairC, '#bff0e6', 0.6);
    var h = rgb(this.hairC), lum = (h[0] + h[1] + h[2]) / 765; this.rh = ramp(this.hairC, { deep: lum > 0.6 ? '#4a3a5a' : '#140a1a', mid: lum > 0.6 ? this.hairC : mix(this.hairC, '#7a2a1c', 0.55), light: lum > 0.6 ? '#fff6e0' : mix(this.hairC, '#ff9a5a', 0.52), k: lum > 0.6 ? 0.85 : 0.95 });
    this.browC = lum > 0.62 ? mix(this.hairC, '#5a4650', 0.42) : mix(this.hairC, '#1a0f14', 0.45); if (d.wildBrows) this.browC = '#e4e0d8'; if (d.browCol) this.browC = d.browCol; this.ink = mix(s, '#1c0c1a', 0.86); this.iris = d.iris || d.glow || ['#6f8f8a', '#7a5a34', '#5f7f9a', '#80703a', '#5a4430', '#7f8f5a'][this.seed % 6];
  };
  // ------------------------------------------------ everything that sticks to the skin
  Head.prototype.build = function () {
    var M = this.M, F = this.F, r = rng(this.seed + 5), i, s, k, u, self = this, d = this.d, B = function (x, y) { return M.bind(x, y); };
    function ln(p) { return p.map(function (q) { return B(q[0], q[1]); }); }
    this.marks = [];                                                               // brush marks along the forms, hatching for the shadows
    for (i = 0; i < 420; i++) {
      var x = (r() * 2 - 1) * 0.86, y = -1.0 + r() * 2.22, a = Math.abs(x), sg = x < 0 ? -1 : 1, an; if (a > T_W(y) * F.w(y) * 0.95) continue;
      if (a < 0.62 && a > 0.14 && Math.abs(y - F.eyeY) < 0.13) continue; if (a < 0.33 && Math.abs(y - 0.80) < 0.10) continue; var hat = i > 290;
      an = hat ? 1.05 + (r() - 0.5) * 0.12 : y < -0.25 ? 0.12 * sg + (r() - 0.5) * 0.6 : a < 0.14 && y < 0.5 ? PI / 2 + (r() - 0.5) * 0.4 : (y < 0.62 ? 0.95 : 1.15) * -sg + (sg > 0 ? PI : 0) + (r() - 0.5) * 0.6;
      var big = !hat && r() < 0.35, len = hat ? 0.05 + r() * 0.08 : big ? 0.06 + r() * 0.10 : 0.035 + r() * 0.07, dx = Math.cos(an) * len, dy = Math.sin(an) * len, cv = hat ? 0 : (r() - 0.5) * len * 0.3; if (a < 0.2 && y < 0.55) { dx *= 0.4; dy *= 0.7; }
      this.marks.push({ p: [B(x - dx, y - dy), B(x - dy * cv, y + dx * cv), B(x + dx, y + dy)], b: big, w: hat ? 0.007 + r() * 0.006 : big ? 0.034 + r() * 0.034 : 0.007 + r() * 0.012, t: hat ? -1 - r() : (r() - 0.48) * 2.6, a: hat ? 0.6 : big ? 0.42 + r() * 0.40 : 0.30 + r() * 0.34, c: r(), h: hat });
    }
    this.brows = [];
    for (s = -1; s <= 1; s += 2) {
      var top = [], bot = [], hs = [], arch = 0.055 * F.browArch, brk = d.breakBrow && s > 0;
      for (i = 0; i <= 8; i++) { u = i / 8; var bx = 0.125 + u * 0.565, by = F.eyeY * 0.8 - 0.272 - arch * Math.sin(Math.pow(u, 0.75) * PI * 0.86) + (brk ? -0.030 * g2(u, 0, 0.68, 0, 0.16, 1) : 0) + 0.055 * u * u, th = 0.042 * F.browTh * (0.72 + 0.55 * Math.sin(Math.min(1, u * 1.5 + 0.2) * PI / 2)) * (1 - 0.85 * Math.pow(u, 2.6)); top.push([s * bx, by - th]); bot.push([s * bx, by + th * 0.85]); }
      for (i = 0; i < 46; i++) { u = Math.pow(r(), 0.9) * 0.97; if (d.scarBrow && s > 0 && Math.abs(u - 0.70) < 0.045) continue; k = Math.min(7, Math.floor(u * 8)); var f = u * 8 - k, v = r(), yy = lerp(lerp(top[k][1], top[k + 1][1], f), lerp(bot[k][1], bot[k + 1][1], f), v), tx = lerp(top[k][0], top[k + 1][0], f), up = lerp(-1.25, 0.18, Math.min(1, u * 1.5 + 0.1)) + (v - 0.5) * 0.7, l = (0.055 + r() * 0.045) * (d.wildBrows ? 1.9 : 1); if (d.wildBrows) up -= 0.35 * r(); hs.push({ a: B(tx, yy), b: B(tx + s * Math.cos(up) * l, yy + Math.sin(up) * l), w: 0.0075 + r() * 0.008, c: r() }); }
      this.brows.push({ s: s, top: ln(top), bot: ln(bot), hairs: hs, cut: d.scarBrow && s > 0 ? ln([[0.47, -0.42], [0.51, -0.30], [0.555, -0.19]]) : null });
    }
    this.folds = [];                                                               // their strength comes from the muscles and the age
    function fold(n, p, w) { for (var sd = -1; sd <= 1; sd += 2) self.folds.push({ n: n, s: sd, p: ln(p.map(function (o) { return [o[0] * sd, o[1]]; })), w: w }); }
    fold('naso', [[0.185, 0.43], [0.27, 0.52], [0.355, 0.66], [0.395, 0.80]], 0.022); fold('mario', [[0.345, 0.85], [0.375, 0.93], [0.36, 1.02]], 0.014); fold('bag', [[0.20, 0.13], [0.32, 0.195], [0.46, 0.185], [0.56, 0.12]], 0.013); fold('bag2', [[0.22, 0.19], [0.36, 0.265], [0.52, 0.235]], 0.010);
    fold('glab', [[0.060, -0.36], [0.052, -0.28], [0.072, -0.19]], 0.017); fold('glab2', [[0.115, -0.40], [0.105, -0.33], [0.12, -0.27]], 0.009); fold('crow', [[0.645, -0.03], [0.72, -0.07], [0.79, -0.13]], 0.010); fold('crow', [[0.65, 0.02], [0.74, 0.025], [0.81, 0.01]], 0.010); fold('crow', [[0.64, 0.07], [0.72, 0.11], [0.78, 0.14]], 0.009);
    fold('bunny', [[0.05, 0.02], [0.10, 0.06], [0.13, 0.13]], 0.010); fold('bunny', [[0.04, -0.06], [0.08, -0.03], [0.11, 0.01]], 0.009); fold('chin', [[0.03, 1.05], [0.07, 1.09], [0.05, 1.14]], 0.011); fold('chin', [[0.12, 1.04], [0.14, 1.09], [0.12, 1.13]], 0.009); fold('cheekL', [[0.53, 0.50], [0.60, 0.66], [0.55, 0.84]], 0.013);
    this.fore = [-0.60, -0.71, -0.82].map(function (yy, q) { var p = []; for (var u = -4; u <= 4; u++) p.push([u * 0.135, yy + 0.035 * Math.cos(u * 0.9) * (q % 2 ? 1 : 0.6) + 0.012 * Math.sin(u * 2.3 + q)]); return ln(p); });
    this.sadF = [-0.52, -0.61].map(function (yy) { return ln([[-0.27, yy + 0.05], [-0.13, yy - 0.01], [0, yy - 0.025], [0.13, yy - 0.01], [0.27, yy + 0.05]]); });
    this.dots = []; for (i = 0; i < (d.freckles ? 46 : 12); i++) { var fx = (r() * 2 - 1) * 0.62, fy = 0.10 + r() * 0.34 - Math.abs(fx) * 0.10; if (Math.abs(fx) > 0.1 && fy < 0.14) fy += 0.09; this.dots.push({ p: B(fx, fy), r: 0.006 + r() * 0.009, a: 0.25 + r() * 0.35 }); }
    this.scars = []; if (d.scarLip) this.scars.push({ p: ln([[-0.150, 0.655], [-0.128, 0.71], [-0.135, 0.765]]), w: 0.017 });
    if (d.scar && d.scar !== 'brow') this.scars.push({ p: ln([[0.60, -0.42], [0.585, -0.33], [0.57, -0.24]]), w: 0.018 }, { p: ln([[0.55, 0.14], [0.52, 0.30], [0.45, 0.44]]), w: 0.022 }); if (d.dust || r() < 0.4) this.scars.push({ p: ln([[-0.60, 0.33], [-0.55, 0.40], [-0.53, 0.47]]), w: 0.010 });
    this.stub = []; var bd = d.beard || 'none';
    if (bd !== 'none') for (i = 0; i < (bd === 'stubble' ? 300 : 120); i++) { var qx = (r() * 2 - 1) * 0.78, qy = 0.50 + r() * 0.75, qa = Math.abs(qx); if (qa > T_W(qy) * F.w(qy) * 0.96 || (qy < 0.62 && qa < 0.5) || (qa < 0.34 && qy > 0.72 && qy < 0.90) || (qa > 0.36 && qa < 0.52 && qy < 0.78)) continue; this.stub.push([B(qx, qy), B(qx + (r() - 0.5) * 0.02, qy + 0.025 + r() * 0.02), r()]); }
    this.trk = [-1, 1].map(function (q) { return ln([[q * 0.345, 0.135], [q * 0.350, 0.22], [q * 0.372, 0.31], [q * 0.395, 0.40], [q * 0.425, 0.50], [q * 0.452, 0.60], [q * 0.462, 0.70], [q * 0.450, 0.80], [q * 0.425, 0.90], [q * 0.385, 1.00], [q * 0.345, 1.09], [q * 0.310, 1.16]]); });
    this.buildHair(r);
  };
  // ------------------------------------------------ hair: pointed clumps in space, roots on the skull
  function skull(phi, y, lift) { var W = T_W(y), c = Math.cos(phi), s = Math.sin(phi), zm = T_M(y), z = c >= 0 ? zm + (T_F(y) - zm) * Math.pow(c, 0.72) : zm + (T_B(y) - zm) * Math.pow(-c, 0.85), x = W * (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), 0.95), l = Math.sqrt(x * x + (y + 0.15) * (y + 0.15) * 0.8 + (z + 0.2) * (z + 0.2)) || 1; return [x * (1 + lift / l), y + (y + 0.15) * 0.8 * lift / l, z + (z + 0.2) * lift / l]; }
  Head.prototype.buildHair = function (r) {
    var st = this.d.hairStyle || 'short', H = this.clumps = [], i, k, n, u, y, ph, p, sd, an, hat = this.d.hat && this.d.hat !== 'none' && this.d.hat !== 'crown', F = this.F, mk = this.hm = new Float32Array(NV), XY = this.M.XY, fr = this.M.front, a, q0, bald = st === 'bald', rec = bald ? 0.9 : F.fem ? 0 : F.old * 0.10;
    for (i = 0; i < NV; i++) { var x = Math.abs(XY[i * 2]), c = fr[i], line, v; y = XY[i * 2 + 1]; if (c > 0) line = -0.80 - rec + 0.03 * Math.sin(x * 9) - rec * 0.6 * g2(x, 0, 0.5, 0, 0.2, 1) + (0.62 + 0.45 * sm(0.30, 0.02, c)) * Math.pow(sm(0.70, 0.98, x + 0.10 * sm(0.45, 0.2, c)), 1.3); else line = 0.62; v = (line - y) * 1.3 + this.M.noise[i] * 0.10; if (bald) v = Math.min(v, (y + 0.42) * 1.2, 0.5) - (c > 0.3 ? 1 : 0); mk[i] = v; }
    function add(p, w, o) { o = o || {}; o.p = p; o.w = w; o.r = r(); o.r2 = r(); H.push(o); }
    function comb(a0, y0, a1, y1, l0, l1, l2, w, o) { var p = []; for (var k = 0; k <= 4; k++) { var u = k / 4; p.push(skull(lerp(a0, a1, u), lerp(y0, y1, u), u < 0.5 ? lerp(l0, l1, u * 2) : lerp(l1, l2, u * 2 - 1))); } add(p, w, o); }
    function hang(ph, y0, len, w, o) { var p = [], a = skull(ph, y0, 0.03), out = o && o.out || 0.10, sx = Math.sin(ph), cz = Math.cos(ph), b = skull(ph, Math.min(0.1, y0 + 0.55), 0.10), wv = o && o.wave || 0, of = o && o.off || 0; for (var k = 0; k <= 5; k++) { var u = k / 5, q = u < 0.45 ? u / 0.45 : 1; var e = of * (1 - Math.pow(u, 1.6)); p.push([lerp(a[0], b[0], q) + sx * (o && o.roll ? out * Math.sin(u * 2.75) * 1.25 - 0.10 * Math.pow(u, 4) : out * u) + Math.sin(u * 7 + ph * 5) * wv + cz * e, y0 + len * u, lerp(a[2], b[2], q) + cz * out * 0.5 * u + Math.cos(u * 6 + ph * 3) * wv - sx * e]); } add(p, w, o); }
    function lock(ph, y0, len, w, o) { for (var k = -1; k <= 1; k++) { var q = {}, z; for (z in o) q[z] = o[z]; q.off = k * w * 0.62; if (!k) q.base = 1; hang(ph, y0 + r() * 0.03, len * (k ? 0.90 + r() * 0.08 : 1), k ? w * 0.62 : w * 1.25, q); } }
    if (st === 'strand') { for (i = 0; i < 10; i++) { sd = i % 2 ? 1 : -1; hang(sd * (1.16 + (i >> 1) * 0.055 + r() * 0.03), -0.44 + r() * 0.10, 0.30 + r() * 0.42, 0.05 + r() * 0.05, { out: 0.02 + r() * 0.02, near: 1, wave: 0.012 }); } [[0.10, 0.62, 0.16], [0.26, 0.74, 0.11], [-0.06, 0.50, 0.08], [0.40, 0.44, 0.07]].forEach(function (q, k) { var p = [], x0 = q[0]; for (var z = 0; z <= 5; z++) { u = z / 5; p.push([x0 + 0.34 * u * (k === 2 ? -0.7 : 1) + 0.09 * Math.sin(u * 3.0), -0.80 + q[1] * u - 0.03 * Math.sin(u * 3), 1.0 + 0.17 * Math.sin(u * 2.6) - (0.10 + x0 * 0.3) * u]); } add(p, q[2] * 0.62, { front: 1, sway: 1 }); }); for (i = 0; i < 6; i++) { sd = i % 2 ? 1 : -1; lock(sd * (1.9 + i * 0.18), 0.12, 0.44 + r() * 0.26, 0.13, { out: 0.10, sway: 1 }); } return; }
    if (hat && !/long|braid|bob|ponytail|curly|bun/.test(st)) { if (!bald) for (i = 0; i < 14; i++) { sd = i % 2 ? 1 : -1; hang(sd * (1.42 + i * 0.10), -0.10 + (i % 3) * 0.05, 0.30 + r() * 0.16, 0.10, { out: 0.03 }); } return; }
    if (bald) return;
    if (st === 'short' || st === 'spiky') {
      var sp = st === 'spiky' ? 1 : 0;
      for (i = 0; i < 26; i++) { u = i / 25; ph = lerp(-1.15, 1.15, u); comb(ph, -0.84 - 0.10 * Math.cos(ph * 1.3) - r() * 0.05, ph * 0.75 + 0.42 + (r() - 0.5) * 0.3, -1.22 - r() * 0.12, 0.02, 0.12 + sp * 0.06, 0.12 + sp * (0.22 + r() * 0.20), 0.17 + r() * 0.05, { front: 1 }); }
      for (i = 0; i < 9; i++) comb(-0.95 + i * 0.22, -0.98, -0.30 + i * 0.26, -0.74 - r() * 0.12, 0.08, 0.16, 0.10 + sp * 0.12, 0.13, { front: 1 });
      for (i = 0; i < 26; i++) { sd = i % 2 ? 1 : -1; ph = sd * (1.28 + (i / 26) * 1.8); comb(ph, -0.95 + r() * 0.5, ph + sd * 0.42, -0.35 + r() * 0.75 * (i > 6 ? 1 : 0.5), 0.05, 0.10, 0.05 + sp * 0.16, 0.16, {}); }
    } else if (st === 'curly') {
      if (this.d.wavy) {                                                           // large waves with one light side, small curls only at the forehead and the edge
        for (i = 0; i < 60; i++) { sd = i % 2 ? 1 : -1; u = (i >> 1) / 29; ph = sd * lerp(0.10, 2.9, u); var y1 = -1.30 + 0.34 * r(), dr = lerp(0.42, 1.45, sm(0.15, 0.6, u)) * (0.75 + r() * 0.4), sp1 = sd * lerp(0.75, 0.25, u), o1 = r() * 6; p = []; for (k = 0; k <= 6; k++) { var uu = k / 6; p.push(skull(ph + sp1 * uu, y1 + dr * uu + 0.05 * Math.sin(o1 + uu * 7), 0.20 + 0.13 * Math.sin(o1 + uu * 9) + 0.05 * r())); } add(p, 0.25, { front: Math.cos(ph) > 0.2 ? 1 : 0, base: i % 3 ? 0 : 1 }); }
        for (i = 0; i < 16; i++) { ph = -1.15 + i * 0.153; a = skull(ph, -0.80 + 0.10 * Math.pow(Math.abs(ph), 2), 0.13); p = []; q0 = i * 1.7; for (k = 0; k <= 5; k++) { an = q0 + k * 0.85 * (i % 2 ? 1 : -1); p.push([a[0] + Math.cos(an) * 0.11, a[1] + Math.sin(an) * 0.10 + k * 0.012, a[2] + 0.05]); } add(p, 0.13, { curl: 1, front: 1 }); }
      }
      for (i = 0; i < (this.d.wavy ? 16 : 92); i++) { ph = (r() * 2 - 1) * PI; y = -1.30 + r() * (Math.abs(ph) > 1.25 ? 1.75 : 0.62); if (hat && y < -0.35) continue; a = skull(ph, y, 0.10 + r() * 0.12); var R = 0.10 + r() * 0.07; q0 = r() * 6; p = []; for (k = 0; k <= 5; k++) { an = q0 + k * 0.95; p.push([a[0] + Math.cos(an) * R + Math.sin(ph) * 0.05, a[1] + Math.sin(an) * R + k * 0.016, a[2] + Math.cos(an) * R * 0.4 + Math.cos(ph) * 0.06]); } add(p, 0.17, { curl: 1, front: Math.cos(ph) > 0 && y < -0.5 ? 1 : 0 }); }
    } else {
      var L = st === 'bob' ? 1.05 : 2.05, up = st === 'bun' || st === 'rollers' || st === 'ponytail' || st === 'braid';
      if (!hat) for (i = 0; i < 24; i++) { u = i / 23; ph = lerp(-1.5, 1.5, u); var par = ph < -0.28 ? -1 : 1; if (up) comb(ph, -0.86 + 0.30 * Math.pow(Math.abs(ph) / 1.5, 2), par * (Math.abs(ph) * 0.6 + 1.9), -0.95 + r() * 0.35, 0.02, 0.09, 0.05, 0.16, { front: 1 }); else comb(-0.28 + (r() - 0.5) * 0.2, -1.25 + r() * 0.22, ph + par * 0.35, -0.55 - 0.35 * Math.cos(ph) + r() * 0.12, 0.06, 0.13, 0.08, 0.17, { front: 1 }); }
      if (!up) for (i = 0; i < 14; i++) { sd = i % 2 ? 1 : -1; ph = sd * (1.18 + (i / 14) * 1.9); hang(ph, -0.60, L * (0.72 + r() * 0.22) + 0.2, this.d.soft ? 0.24 : 0.34, { roll: this.d.soft, out: this.d.soft ? 0.16 : st === 'bob' ? 0.05 : 0.13, sway: 1, near: Math.abs(ph) < 1.5 ? 1 : 0, long: 1, base: 1 }); }
      if (!up) for (i = 0; i < 20; i++) { sd = i % 2 ? 1 : -1; ph = sd * (1.14 + (i / 20) * 1.95); lock(ph, -0.66 + r() * 0.12, L * (this.d.soft ? 0.62 + r() * 0.52 : 0.74 + r() * 0.34) + 0.2, this.d.soft ? 0.09 + r() * 0.07 : 0.20 + r() * 0.12, { roll: this.d.soft, out: this.d.soft ? 0.14 + r() * 0.10 : st === 'bob' ? 0.06 + r() * 0.04 : 0.12 + r() * 0.12, wave: st === 'long' ? 0.045 : this.d.soft ? 0.030 : 0.012, sway: 1, near: Math.abs(ph) < 1.5 ? 1 : 0, long: 1 }); }
      else for (i = 0; i < 26; i++) { sd = i % 2 ? 1 : -1; ph = sd * (1.25 + (i / 26) * 1.6); comb(ph, -0.75 + r() * 0.75, sd * 2.9, -0.35 + r() * 0.35, 0.03, 0.08, 0.06, 0.17, {}); }
      for (i = 0; i < 4; i++) { sd = i % 2 ? 1 : -1; hang(sd * (1.12 + r() * 0.12), -0.52, 0.72 + r() * 0.5, 0.035, { out: 0.05, sway: 1, near: 1 }); }
      if (st === 'bun') for (i = 0; i < 16; i++) { an = i / 16 * TAU; p = []; for (k = 0; k <= 5; k++) { var e = an + k * 0.42; p.push([Math.cos(e) * 0.36 * (1 - k * 0.05), -1.24 + Math.sin(e) * 0.30, -0.92 - 0.20 * Math.sin(k)]); } add(p, 0.17, { knot: 1 }); }
      if (this.d.loose) [[-1.02, -0.62, 1.25, 0.055], [-1.12, -0.52, 0.95, 0.075], [1.05, -0.60, 1.35, 0.060], [1.16, -0.50, 0.85, 0.075], [0.62, -0.78, 0.62, 0.045]].forEach(function (q) { hang(q[0], q[1], q[2], q[3], { out: 0.10, near: 1, wave: 0.045, sway: 1 }); });      // strands that slipped out
      if (st === 'ponytail') for (i = 0; i < 12; i++) { p = []; an = i / 12 - 0.5; for (k = 0; k <= 5; k++) { u = k / 5; p.push([an * 0.62 * (0.35 + 1.1 * Math.sin(Math.min(1, u * 1.15) * PI)) * (1 - 0.5 * u * u), -0.75 - 0.22 * Math.sin(u * 2.4) + u * u * 1.35, -1.35 - 0.42 * Math.sin(u * 2.0) + (r() - 0.5) * 0.06]); } add(p, 0.19, { sway: 1 }); }
      if (st === 'braid') for (n = 0; n < 9; n++) { var by = 0.25 + n * 0.20, w = 0.155 * (1 - n * 0.055); for (var m = -1; m <= 1; m += 2) add([[0.84 + m * w, by - 0.10, -0.22], [0.88 + m * w * 0.7, by, -0.12], [0.88, by + 0.09, -0.08], [0.88 - m * w * 0.6, by + 0.16, -0.14]], 0.15, { sway: 0.5, near: 1, braid: 1 }); }
    }
  };

  // =================================================================== life
  Head.prototype.set = function (e, o) {
    o = o || {}; if (typeof o === 'number') o = { k: o }; if (e == null) e = 'listen';
    var nm = exName(e), was = this.expr, k = num(o.k, nm === 'neutral' ? 1 : 0.9); if (o.fx) k += 0.15; this.k = cl(k, 0, 1.3); this.expr = this.rider && nm === 'neutral' ? 'listen' : nm; this.hold = num(o.sec, 0); this.via = null;
    if (o.hard) { this.cut = 1; this.aim(exOf(this.expr), this.k, 1); if (nm === 'cry') this.cryT = Math.max(this.cryT, num(o.cryT, 1.7)); return this; }
    if (was !== this.expr) {                                                       // the short in-between: surprise before joy, holding back before crying
      if (nm === 'cry' && this.cryT <= 0) { this.via = { lid: 1.05, low: 0.4, brIn: [0.9, 0.7], pres: 0.95, chUp: 0.75, wet: 0.85, h: { pt: 0.05 }, g: [0, 0.1] }; this.viaT = 0.30; }
      else if (nm === 'laugh' || nm === 'happy') { this.via = { lid: 1.14, brOut: 0.35, brIn: 0.3, jaw: 0.05, h: { up: 0.02 } }; this.viaT = 0.15; }
      else if (nm === 'sad' || nm === 'love') this.bl = 0.26; else if (nm === 'shocked' || nm === 'scared') this.blT = 2.5; else if (this.bl <= 0 && hash(this.t) < 0.6) this.bl = 0.17;
    }
    this.aim(this.via || exOf(this.expr), this.via ? Math.max(0.7, this.k) : this.k, 0); return this;
  };
  Head.prototype.aim = function (q, k, hard) {
    var self = this, nat = this.d.crooked ? 0.10 : 0, r = this.seed, lead = hash(r + 3) < 0.5 ? 'L' : 'R', z, flip = q.side ? (this.dir > 0) === (q.side > 0) : false; this.aimDir = this.dir;       // the side that acts is the one we see best
    function ch(n, v, sd, dly) { var key = n + sd, j = 0.93 + 0.14 * hash(r + n.length * 7 + sd.charCodeAt(0)), tg = n === 'lid' ? 0.95 + (v - 0.95) * k : v * k * j; if (n === 'lcUp') tg += sd === 'L' ? nat * 0.8 : -nat * 0.3; if (n === 'brOut' && sd === 'R') tg += nat * 0.7; self.tg[key] = tg; if (hard) { self.v[key] = tg; self.sv[key] = 0; self.dl[key] = 0; } else { self.dl[key] = dly; if (self.v[key] == null) { self.v[key] = 0; self.sv[key] = 0; } } }
    MN.concat(XN).forEach(function (n) { var v = q[n], a = v == null ? (n === 'lid' ? 0.95 : 0) : v, two = typeof a === 'object', g = n === 'lid' || n === 'low' || n === 'pup' ? 0 : /^br/.test(n) ? 0.05 : 0.10, side = 0.035 + 0.045 * hash(r + n.length); if (n === 'skew' && flip && !two) a = -a; ch(n, two ? a[flip ? 1 : 0] : a, 'L', g + (lead === 'L' ? 0 : side)); ch(n, two ? a[flip ? 0 : 1] : a, 'R', g + (lead === 'R' ? 0 : side)); });
    this.hq = q; this.hk = k; if (hard) { var h = q.h || {}; for (z in this.hd) { this.hd[z] = num(h[z], 0) * k; this.hv[z] = 0; } }
  };
  Head.prototype.listen = function (partner, k) { return this.set(ANSW[exName(partner)] || 'listen', { k: num(k, 0.75) }); };
  Head.prototype.look = function (x, y, hard) { this.tx = cl(num(x, 0), -1, 1); this.ty = cl(num(y, 0), -1, 1); if (hard) { this.gx = this.tx; this.gy = this.ty; } return this; };
  Head.prototype.talk = function (l) { this.lev = l === true ? 0.7 : cl(num(l, 0), 0, 1); return this; };
  Head.prototype.visor = function (v, hard) { this.vzT = cl(num(v, 0), 0, 1); if (hard) this.vz = this.vzT; return this; };
  Head.prototype.goggles = function (m, hard) { this.gogT = m === 'eyes' || m === 1 ? 1 : m === 'neck' || m === -1 ? -1 : 0; if (hard) this.gog = this.gogT; return this; };
  Head.prototype.scarf = function (v, hard) { this.scT = cl(num(v, v ? 1 : 0), 0, 1); if (hard) this.sc = this.scT; return this; };
  Head.prototype.step = function (dt) {
    dt = cl(num(dt, 0.016), 0, 0.1); var n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, k, i, q = exOf(this.expr); this.t += dt;
    if (this.via) { this.viaT -= dt; if (this.viaT <= 0) { this.via = null; this.aim(q, this.k, 0); } }
    if (this.hold > 0) { this.hold -= dt; if (this.hold <= 0) { this.k *= 0.45; this.aim(q, this.k, 0); } }
    for (k in this.tg) {
      if (this.dl[k] > 0) { this.dl[k] -= dt; continue; }
      var nm = k.slice(0, -1), grow = Math.abs(this.tg[k]) > Math.abs(this.v[k]), eye = nm === 'lid' || nm === 'low', w = eye ? 24 : nm.charAt(0) === 'b' ? 17 : nm === 'wet' && this.expr === 'cry' ? 9 : /wet|red|pale|sore/.test(nm) ? 1.6 : 12, z = 0.72; if (!grow && !eye) { w *= 0.42; z = 1; } if (q.slow) w *= 0.6;
      for (i = 0; i < n; i++) { this.sv[k] += ((this.tg[k] - this.v[k]) * w * w - this.sv[k] * 2 * z * w) * h; this.v[k] += this.sv[k] * h; }
    }
    var hq = (this.hq && this.hq.h) || {}, wh = 6.5; for (k in this.hd) for (i = 0; i < n; i++) { this.hv[k] += ((num(hq[k], 0) * this.hk - this.hd[k]) * wh * wh - this.hv[k] * 1.55 * wh) * h; this.hd[k] += this.hv[k] * h; }
    this.blT -= dt * num(q.bl, 1); if (this.blT <= 0) { this.bl = q.slow || q === EX.sad ? 0.36 : 0.18; this.blT = hash(this.t * 3.1) < 0.18 ? 0.3 : 1.7 + hash(this.t) * 3.4; } if (this.bl > 0) this.bl = Math.max(0, this.bl - dt);
    this.dt -= dt; if (this.dt <= 0) { this.dt = q.dart ? 0.28 + hash(this.t * 7) * 0.5 : 0.7 + hash(this.t * 7) * 1.9; var am = q.dart ? 0.34 * q.dart : q.still ? 0 : 0.075; this.dx = (hash(this.t * 11) - 0.5) * 2 * am; this.dy = (hash(this.t * 13) - 0.5) * am; if (q.tender) { this.dx = (hash(this.t * 11) - 0.5) * 0.16; this.dy = hash(this.t * 13) < 0.35 ? 0.24 : 0; } }
    var ke = 1 - Math.exp(-dt * 30); this.gx += (this.tx + this.dx - this.gx) * ke; this.gy += (this.ty + this.dy - this.gy) * ke;
    if (this.lev > 0.01) { this.vt -= dt; if (this.vt <= 0) { this.vt = 0.075 + hash(this.t * 17) * 0.07; var a = hash(this.t * 19); this.vtg = a < 0.2 ? [0, 0, 0] : a < 0.45 ? [0.25, 0.55, 0] : a < 0.65 ? [0.3, 0, 0.75] : [0.45 + a * 0.35, 0.15, 0]; } } else this.vtg = [0, 0, 0];
    var kv = 1 - Math.exp(-dt * 22); for (i = 0; i < 3; i++) this.vis[i] += (this.vtg[i] * Math.min(1, 0.35 + this.lev) - this.vis[i]) * kv;
    if (this.expr === 'cry') { if (!this.via) this.cryT += dt; } else if (this.cryT > 0) this.cryT = Math.max(0, this.cryT - dt * (this.cryT > 6 ? 8 : 0.7));
    this.swT -= dt; if (this.swT <= 0) { this.sw = 1; this.swT = /cry|sad|worried|guilt/.test(this.expr) ? 2.6 + hash(this.t) * 2 : 7 + hash(this.t) * 8; } this.sw = Math.max(0, this.sw - dt * 1.7);
    if (isFinite(dt)) this.vz += (this.vzT - this.vz) * (1 - Math.exp(-dt * 11)); this.gog += (this.gogT - this.gog) * (1 - Math.exp(-dt * 9)); this.sc += (this.scT - this.sc) * (1 - Math.exp(-dt * 8)); for (i = 0; i < n; i++) { this.lagV += (-this.lag * 90 - this.lagV * 9) * h; this.lag += this.lagV * h; }
    return this;
  };
  Head.prototype.m = function (n, s) { return this.v[n + (s < 0 ? 'L' : 'R')] || 0; };

  // =================================================================== one picture of the relief
  Head.prototype.move = function (o, s, still) {                                     // what the muscles and the head do now
    var k, self = this, t = this.t, q = exOf(this.expr), V = this.vis, cw = this.cw = {};
    MN.forEach(function (m) { cw[m + 'L'] = self.v[m + 'L'] || 0; cw[m + 'R'] = self.v[m + 'R'] || 0; });
    var tr = 0, ln = 0, sob = 0, cry = this.expr === 'cry'; if (!still) { if (q.tremble) tr = q.tremble * this.k * Math.sin(t * 43) * 0.05; if (q.laugh) ln = Math.pow(Math.max(0, Math.sin(t * 13)), 1.5) * (0.55 + 0.45 * Math.sin(t * 1.7)); if (cry && !this.via) sob = Math.pow(Math.max(0, Math.sin(t * 1.9)), 6); }
    this.burst = ln; this.sob = sob; this.quiv = cry && !still ? (Math.sin(t * 31) + Math.sin(t * 47)) * 0.5 * this.k * (this.via ? 0.6 : 1) : tr * 12;
    ['L', 'R'].forEach(function (sd) { cw['jaw' + sd] = cl(cw['jaw' + sd] + V[0] * 0.55 + ln * 0.10 + sob * 0.12, 0, 1.15); cw['strt' + sd] += V[1] * 0.5; cw['puck' + sd] = Math.max(cw['puck' + sd], V[2] * 0.8); cw['chUp' + sd] += self.quiv * 0.10; cw['brIn' + sd] += sob * 0.08; if (!still && (self.expr === 'determined' || self.expr === 'listen')) cw['clen' + sd] += 0.22 * Math.max(0, Math.sin(t * 2.3)); });
    var hd = this.hd, yaw = num(o.turn, 0.5) * (o.flip ? -1 : 1), dir = yaw < -0.02 ? -1 : 1; yaw = cl(yaw * 1.42 + hd.tn * dir + this.tx * 0.05, -1.5, 1.5); this.dir = dir; this.yaw = yaw;
    var pt = num(o.pitch, 0) + hd.pt; if (!still) { pt += (q.nod ? 0.10 * Math.pow(Math.max(0, Math.sin(t * 0.8)), 3) : 0) - ln * 0.05 + sob * 0.06; var dy = yaw - this.lastYaw; if (Math.abs(dy) < 0.6) this.lagV -= dy * 14; this.lagV += (ln - (this._ln || 0)) * 0.35; this._ln = ln; } this.lastYaw = yaw;
    if (this.d.roar && this.expr === 'angry' && !this.via) ['L', 'R'].forEach(function (z) { var rr = self.k * cl(cw['brDn' + z], 0, 1); cw['jaw' + z] = cl(cw['jaw' + z] + 0.62 * rr, 0, 1.05); cw['upUp' + z] += 0.35 * rr; self.rr = rr; }); else this.rr = 0;      // the teachers roar as in the fight
    this.sway = 0; if (q.sing && !still) { var ml = Math.sin(t * 2.3) * 0.6 + Math.sin(t * 3.7 + 1) * 0.4; ['L', 'R'].forEach(function (z) { cw['jaw' + z] = cl(cw['jaw' + z] + ml * 0.20, 0.08, 0.8); cw['puck' + z] = cl(cw['puck' + z] - ml * 0.22, 0, 0.8); cw['brIn' + z] += ml * 0.15; }); pt -= ml * 0.05; this.sway = Math.sin(t * 1.15) * 0.075; }      // the melody moves mouth, brows and head
    this.pt = pt;
  };
  Head.prototype.pose = function () {                                               // the relief in this state
    var P = this.M.P, Q = this.Q, N = this.NN, i, j, k, n, s = this.s, cw = this.cw, yaw = this.yaw, pt = this.pt; Q.set(P);
    for (k in cw) { var w = cw[k]; if (Math.abs(w) < 0.012) continue; var ms = this.M.mus[k], id = ms[0], d = ms[1]; for (i = 0; i < id.length; i++) { n = id[i] * 3; Q[n] += d[i * 3] * w; Q[n + 1] += d[i * 3 + 1] * w; Q[n + 2] += d[i * 3 + 2] * w; } }
    for (i = 0; i < NR; i++) for (j = 0; j < NW; j++) { n = i * NW + j; var l = (j > 0 ? n - 1 : n) * 3, r = (j < NC ? n + 1 : n) * 3, u = (i > 0 ? n - NW : n) * 3, b = (i < NR - 1 ? n + NW : n) * 3, ax = Q[r] - Q[l], ay = Q[r + 1] - Q[l + 1], az = Q[r + 2] - Q[l + 2], bx = Q[b] - Q[u], by = Q[b + 1] - Q[u + 1], bz = Q[b + 2] - Q[u + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, le = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; N[n * 3] = nx / le; N[n * 3 + 1] = ny / le; N[n * 3 + 2] = nz / le; }
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pt), sp = Math.sin(pt), e = this.R = [cy, -sp * sy, cp * sy, 0, cp, sp, -sy, -sp * cy, cp * cy];      // nod first, then turn
    var lx = this.lx, aw = sm(0, 0.6, this.yaw * -lx), Lx = lerp(0.62, 0.40, aw) * lx, Ly = -0.52, Lz = lerp(0.60, 0.75, aw), XY = this.M.XY, X = this.X, Y = this.Y, Z = this.Z, L = this.L, C = this.N, A = this.M.A, no = this.M.noise, NS = this.NXs, FC = this.M.fc, sum = new Float32Array(this.M.nf), cnt = new Uint16Array(this.M.nf);
    for (n = 0; n < NV; n++) {
      var x = Q[n * 3], y = Q[n * 3 + 1] - 0.1, z = Q[n * 3 + 2] + 0.12, a = N[n * 3], c = N[n * 3 + 1], g = N[n * 3 + 2]; X[n] = (e[0] * x + e[1] * y + e[2] * z) * s; Y[n] = (e[4] * y + e[5] * z + 0.1) * s; Z[n] = e[6] * x + e[7] * y + e[8] * z; nx = e[0] * a + e[1] * c + e[2] * g; ny = e[4] * c + e[5] * g; nz = e[6] * a + e[7] * c + e[8] * g; C[n] = nz; NS[n] = nx;
      var df = nx * Lx + ny * Ly + nz * Lz; L[n] = 0.20 + 0.66 * (df > 0 ? df : df * 0.35) + 0.07 * Math.max(0, ny) - A[n]; if (aw > 0 && g > -0.2) { var ex = Math.abs(XY[n * 2]), ey = XY[n * 2 + 1]; L[n] += aw * (0.11 * g2(ex, ey, 0.16, 0.80, 0.36, 0.24) + 0.07 * g2(ex, ey, 0.36, -0.08, 0.30, 0.20)); } if (FC[n] >= 0) { sum[FC[n]] += L[n]; cnt[FC[n]]++; }
    }
    var bm = [0, 0], bw = [0, 0], bq; for (n = 0; n < NV; n++) { bq = g2(Math.abs(XY[n * 2]), XY[n * 2 + 1], 0.46, 0.34, 0.22, 0.20); if (bq > 0.3 && C[n] > 0) { var bs = XY[n * 2] < 0 ? 0 : 1; bm[bs] += L[n] * bq; bw[bs] += bq; } } for (n = 0; n < NV; n++) { bq = g2(Math.abs(XY[n * 2]), XY[n * 2 + 1], 0.46, 0.34, 0.22, 0.20); if (bq > 0.1) { bs = XY[n * 2] < 0 ? 0 : 1; if (bw[bs]) L[n] = lerp(L[n], Math.max(L[n], bm[bs] / bw[bs] - 0.015), Math.min(1, bq * 1.6)); } }      // the cheek below the eye keeps one tone, no spot
    var T = this.tmp; for (n = 0; n < NV; n++) { var ow = 0.24 + 0.52 * g2(Math.abs(XY[n * 2]), XY[n * 2 + 1], 0.44, 0.34, 0.20, 0.20); T[n] = FC[n] >= 0 ? L[n] * ow + sum[FC[n]] / cnt[FC[n]] * (1 - ow) : L[n]; }      // no single dark facet under the eye
    for (n = 0; n < NV; n++) { j = n % NW; L[n] = (n < NW || n >= NV - NW || !j || j === NC ? T[n] : T[n] * 0.6 + (T[n - 1] + T[n + 1] + T[n - NW] + T[n + NW]) * 0.10) + no[n] * 0.016; }
  };
  Head.prototype.pr = function (x, y, z) { var e = this.R, s = this.s; y -= 0.1; z += 0.12; return [(e[0] * x + e[1] * y + e[2] * z) * s, (e[4] * y + e[5] * z + 0.1) * s, e[6] * x + e[7] * y + e[8] * z]; };
  Head.prototype.at = function (b) { var a = b[0], u = b[1], v = b[2], X = this.X, Y = this.Y, d = a + NW, p = (1 - u) * (1 - v), q = u * (1 - v), r = (1 - u) * v, w = u * v; return [X[a] * p + X[a + 1] * q + X[d] * r + X[d + 1] * w, Y[a] * p + Y[a + 1] * q + Y[d] * r + Y[d + 1] * w]; };
  Head.prototype.fcg = function (b) { return this.N[b[0]]; };

  // ---- small drawing helpers
  function curve(c, p) { var n = p.length; if (n < 3) { c.lineTo(p[n - 1][0], p[n - 1][1]); return; } for (var i = 1; i < n - 1; i++) { var e = i === n - 2; c.quadraticCurveTo(p[i][0], p[i][1], e ? p[n - 1][0] : (p[i][0] + p[i + 1][0]) / 2, e ? p[n - 1][1] : (p[i][1] + p[i + 1][1]) / 2); } }
  function taper(c, p, w, t0, t1) {                                                 // filled stroke through points, pointed ends
    var n = p.length, i, l = [], r = []; for (i = 0; i < n; i++) { var a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], e = Math.sqrt(dx * dx + dy * dy) || 1, u = i / (n - 1), k = w * 0.5 * (u < t0 ? 0.12 + 0.88 * u / t0 : u > 1 - t1 ? 0.06 + 0.94 * (1 - u) / t1 : 1); l.push([p[i][0] - dy / e * k, p[i][1] + dx / e * k]); r.push([p[i][0] + dy / e * k, p[i][1] - dx / e * k]); }
    c.moveTo(l[0][0], l[0][1]); curve(c, l); c.lineTo(r[n - 1][0], r[n - 1][1]); r.reverse(); curve(c, r); c.closePath();
  }
  function stroke(c, p, w, col, a, t0, t1) { if (p.length < 2) return; stat.paths++; c.globalAlpha = a == null ? 1 : a; c.fillStyle = col; c.beginPath(); taper(c, p, w, t0 == null ? 0.4 : t0, t1 == null ? 0.5 : t1); c.fill(); c.globalAlpha = 1; }
  function shape(c, p, sharp) { var n = p.length, i; if (sharp) { c.moveTo(p[0][0], p[0][1]); for (i = 1; i < n; i++) c.lineTo(p[i][0], p[i][1]); c.closePath(); return; } c.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); for (i = 0; i < n; i++) { var b = p[(i + 1) % n]; c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + b[0]) / 2, (p[i][1] + b[1]) / 2); } c.closePath(); }
  function fill(c, p, col, a, sharp) { if (p.length < 3) return; stat.paths++; c.globalAlpha = a == null ? 1 : a; c.fillStyle = col; c.beginPath(); shape(c, p, sharp); c.fill(); c.globalAlpha = 1; }
  function ell(x, y, a, b) { var p = []; for (var i = 0; i < 12; i++) { var t = i / 12 * TAU; p.push([x + Math.cos(t) * a * 1.035, y + Math.sin(t) * b * 1.035]); } return p; }
  function rev(a) { return a.slice().reverse(); }
  function shift(p, x, y) { return p.map(function (q) { return [q[0] + x, q[1] + y]; }); }

  // ------------------------------------------------ skin in planes
  var LV = [0.15, 0.24, 0.335, 0.435, 0.535, 0.645, 0.76], LT = [1, 2, 3, 5, 6, 8, 9];                       // few steps, clear edges
  function toneOf(l) { var q = 0; while (q < LV.length && l > LV[q]) q++; return q ? LT[q - 1] : 0; }
  Head.prototype.planes = function (c, G, L, rm, o) {
    o = o || {}; var i, tmp = this.tmp, N = this.N, mk = o.mask, step = this.lod > 1 ? 2 : 1; for (i = 0; i < NV; i++) { var v = N[i] * 1.2; tmp[i] = mk && mk[i] < v ? mk[i] : v; }
    if (o.edge) { c.save(); c.translate(-this.lx * o.ew * 0.8, o.ew * 0.7); c.fillStyle = o.edge; c.beginPath(); outline(c, G, tmp, null, 0.004, o.j0, o.j1); c.fill(); c.restore(); }      // a dark edge only on the side away from the light
    c.fillStyle = rm[0]; c.beginPath(); outline(c, G, tmp, null, 0.004, o.j0, o.j1); c.fill();
    for (i = 0; i < LV.length; i += step) { c.fillStyle = rm[LT[i]]; c.beginPath(); if (outline(c, G, L, tmp, LV[i], o.j0, o.j1)) c.fill(); }
  };
  Head.prototype.brush = function (c) {
    if (this.lod > 1) return; var i, M = this.marks, l1 = this.lod, m, s = this.s, L = this.L, rs = this.rs, red = mix(this.skin, '#d8583a', 0.42), teal = mix(rs[2], '#3f7a80', 0.40), plum = mix(rs[2], '#8a3a5a', 0.35);
    for (i = 0; i < M.length; i++) {
      m = M[i]; var a = m.p[1][0], f = this.N[a], l = L[a], q, col; if (f < 0.16 || (l1 && !m.b)) continue; q = toneOf(l);
      if (m.h) { if (q > 4) continue; col = m.c < 0.34 ? teal : m.c < 0.6 ? plum : rs[cl(q - 2, 0, 9)]; } else col = m.c < 0.10 ? red : rs[cl(Math.round(q + m.t), 0, 9)];
      c.globalAlpha = m.a * Math.min(1, f * 2.2); c.fillStyle = col; stat.paths++; c.beginPath(); taper(c, [this.at(m.p[0]), this.at(m.p[1]), this.at(m.p[2])], m.w * s * (l1 && m.b ? 1.25 : 1), m.b ? 0.06 : 0.35, m.b ? 0.12 : 0.45); c.fill();
    } c.globalAlpha = 1;
  };
  // ------------------------------------------------ folds
  Head.prototype.fold = function (c, far) {
    var i, f, s = this.s, w = this.cw, o = this.F.old, ch = this.F.child, dk = this.rs[1], lt = this.rs[8], self = this, A = function (b) { return self.at(b); }, V = function (p) { return p.filter(function (b) { return self.fcg(b) > 0.12; }).map(A); };
    function S(n, sd) { var q = sd < 0 ? 'L' : 'R', g = function (m) { return Math.max(0, w[m + q] || 0); }; switch (n) {
      case 'naso': return g('lcUp') * 0.85 + g('noWr') * 0.8 + g('ckUp') * 0.35 + g('upUp') * 0.25 + g('strt') * 0.35 + o * 0.82; case 'mario': return g('lcDn') * 0.8 + g('chUp') * 0.2 + o * 0.62;
      case 'bag': return (self.d.bags ? 0.45 : 0) + 0.18 + g('ckUp') * 0.55 + self.m('low', sd) * 0.35 + o * 0.65 + self.m('pale', sd) * 0.4 + self.m('sore', sd) * 0.3; case 'bag2': return o * 0.85 + self.m('pale', sd) * 0.35; case 'glab': return g('brDn') * 1.1 + g('brIn') * 0.18 + o * 0.12; case 'glab2': return g('brDn') * 0.8 - 0.2;
      case 'crow': return g('ckUp') * 0.9 - 0.12 + o * 0.85; case 'bunny': return g('noWr') * 1.5 - 0.1; case 'chin': return g('chUp') * 0.9 - 0.15; case 'cheekL': return g('ckUp') * g('lcUp') * 0.5 + o * 0.62; } return 0; }
    for (i = 0; i < this.folds.length; i++) { f = this.folds[i]; if ((f.s === this.dir) !== far) continue; var k = Math.min(1.1, S(f.n, f.s) * (ch ? 0.55 : 1)); if (k < 0.06 || this.fcg(f.p[1]) < 0.12) continue; var p = f.p.map(A); stroke(c, p, f.w * s * (0.5 + 0.7 * k), dk, 0.28 + 0.50 * k, 0.35, 0.6); if (k > 0.3 && this.lod < 2) stroke(c, shift(p, f.s * 0.018 * s, 0.006 * s), f.w * s * 0.6, lt, 0.34 * k, 0.4, 0.6); }
    if (far) return; var up = (Math.max(0, w.brOutL) + Math.max(0, w.brOutR)) * 0.38 + (w.brInL + w.brInR) * 0.12 + o * 0.5, sad = Math.min(w.brInL, w.brInR) - 0.3 - (w.brOutL + w.brOutR) * 0.3;
    if (up > 0.15 && sad < 0.4) this.fore.forEach(function (p, q) { if (q > 1 && up < 0.5) return; var df = w.brOutL - w.brOutR; if (Math.abs(df) > 0.7) p = df > 0 ? p.slice(0, 5) : p.slice(4); p = V(p); if (p.length < 3) return; stroke(c, p, 0.014 * s, dk, Math.min(0.55, up * 0.55) * (ch ? 0.4 : 1), 0.4, 0.4); stroke(c, shift(p, 0, 0.017 * s), 0.012 * s, lt, Math.min(0.35, up * 0.35), 0.4, 0.4); });
    if (sad > 0.05) this.sadF.forEach(function (p) { p = V(p); if (p.length > 2) stroke(c, p, 0.015 * s, dk, Math.min(0.6, sad * 0.8), 0.4, 0.4); });
  };
  // ------------------------------------------------ soft colour planes: blood, pallor, sun, sore lids, cool sockets
  Head.prototype.flush = function (c) {
    var self = this, red = (this.m('red', 1) + this.m('red', -1)) / 2, pal = this.m('pale', 1), sore = this.m('sore', 1), k; if (this.lod > 1) return; this.pc = this.pc || {};
    function patch(id, x, y, rx, ry, col, a) { if (a < 0.02) return; var K = id + x, b = self.pc[K]; if (!b) { b = self.pc[K] = [self.M.bind(x, y)]; for (var i = 0; i < 8; i++) { var an = i / 8 * TAU + 0.2, w = 0.8 + 0.4 * hash(i * 3.3 + x * 7 + y); b.push(self.M.bind(x + Math.cos(an) * rx * w, y + Math.sin(an) * ry * w)); } } var f = self.fcg(b[0]); if (f < 0.05) return; fill(c, b.slice(1).map(function (q) { return self.at(q); }), col, a * Math.min(1, f * 2), 1); }
    for (k = -1; k <= 1; k += 2) {
      var sun = this.d.sun ? 0.10 : 0.05; patch('s', k * 0.36, -0.03, 0.27, 0.16, mix(this.rs[3], '#4a2a5a', 0.4), 0.30); patch('b', k * 0.36, 0.15, 0.20, 0.06, mix(this.skin, '#54406e', 0.7), 0.20 + pal * 0.35 + this.F.old * 0.12 + (this.d.bags ? 0.25 : 0));
      patch('c', k * 0.50, 0.33, 0.24, 0.12, '#b8402c', sun + red * 0.20); patch('d', k * 0.46, 0.30, 0.13, 0.07, '#c44a30', sun * 0.4 + red * 0.18); if (sore > 0.05) { patch('r', k * 0.35, 0.10, 0.19, 0.045, '#a8323a', sore * 0.36); patch('u', k * 0.37, -0.12, 0.19, 0.04, '#a8323a', sore * 0.22); }
    }
    patch('n', 0, 0.42, 0.085, 0.07, '#b8402c', 0.10 + red * 0.12 + sore * 0.28 + (this.d.sun ? 0.08 : 0)); if (this.d.redNose) { patch('N', 0, 0.40, 0.13, 0.13, '#c2402e', 0.42); patch('O', 0, 0.36, 0.07, 0.07, '#d9543a', 0.35); } if (pal > 0.05) { patch('m', 0, 0.85, 0.26, 0.14, '#8f9aa0', pal * 0.20); patch('f', 0, -0.6, 0.45, 0.16, '#aab0ae', pal * 0.16); }
  };

  // ------------------------------------------------ eyes
  Head.prototype.eye = function (c, sd) {
    var F = this.F, s = this.s, R = 0.262 * F.eye, cx = sd * F.eyeX, cy = F.eyeY, cz = surf(F, cx, cy) - R + 0.050, self = this, lash = F.fem || this.d.lash, i, u, a, w = this.cw, q = sd < 0 ? 'L' : 'R', lid = this.m('lid', sd) * (this.d.heavy ? 0.80 : 1), low = this.m('low', sd), wet = this.m('wet', sd), sore = this.m('sore', sd);
    var ang = cl(Math.max(0, w['brDn' + q]) - Math.max(0, w['brIn' + q]) * 0.6, 0, 1), sad = cl(Math.max(0, w['brIn' + q]) - Math.max(0, w['brOut' + q]) * 0.7, 0, 1), bl = this.bl > 0 && !this.still ? Math.sin(Math.min(1, this.bl / 0.18) * PI * 0.5) : 0; if (this.expr === 'laugh') lid += (1 - this.burst) * 0.12; lid = cl(lid * (1 - bl) - (low > 0.6 ? 0.05 : 0), 0, 1.5);
    function P(az, el) { var ce = Math.cos(el); return self.pr(cx + sd * Math.sin(az) * ce * R, cy - Math.sin(el) * R, cz + Math.cos(az) * ce * R); }
    var U = [], D = [], CR = [], LS = [], BG = [], n = 10, AZ = 1.02;
    for (i = 0; i <= n; i++) {
      u = i / n * 2 - 1; var az = u * AZ + 0.04, pk = Math.pow(1 - Math.pow(Math.abs(u), 2.3), 0.86) * (1 - 0.13 * u), cor = lerp(-0.13, 0.08 + F.tiltE, (u + 1) / 2), eu = cor + pk * (0.52 * lid - 0.20 * (1 - Math.min(1, lid))) - ang * 0.26 * sm(0.5, -0.9, u) * pk - sad * 0.20 * sm(-0.3, 1, u) * pk, ed = cor - Math.pow(1 - u * u, 0.8) * (0.40 - 0.31 * cl(low, -0.4, 1.1)) * (1 + 0.12 * u); if (lid < 0.12) ed = Math.min(ed, eu); if (lid < 0.12 && low > 0.6) { eu += pk * (low - 0.6) * 0.75; ed = eu - 0.012; } if (eu < ed + 0.012) eu = ed + 0.012;
      U.push(P(az, eu)); D.push(P(az, ed)); CR.push(P(az * 1.03, eu + (0.24 + 0.10 * (1 - Math.min(1, lid))) * (0.35 + 0.65 * pk) * (1 - 0.45 * ang * sm(0.5, -0.9, u)) + 0.02)); LS.push([u, eu, az]); BG.push(P(az * 1.02, ed - 0.10 - 0.05 * pk));
    }
    this.eyeP = this.eyeP || {}; this.eyeP[sd] = null; if (U[5][2] < 0.05 && U[8][2] < 0 && U[2][2] < 0) return;
    var l0 = this.L[this.M.bind(cx, cy - 0.16)[0]], tn = toneOf(l0);
    fill(c, U.concat(rev(CR)), this.rs[cl(tn + (lid < 0.5 ? 1 : 0), 1, 7)], 0.92, 1); if (!this.lod) fill(c, U.slice(3, 9).concat(rev(CR.slice(4, 8))), this.rs[cl(tn + 2, 1, 8)], 0.45, 1); stroke(c, CR, 0.020 * s, this.rs[0], 0.75, 0.3, 0.35);
    fill(c, D.concat(rev(BG)), this.rs[cl(tn + 1, 1, 7)], 0.75, 1); stroke(c, BG, 0.011 * s, this.rs[1], 0.50, 0.4, 0.4); var H = Math.max(2, D[5][1] - U[5][1]);
    if (lid > 0.10) {
      c.save(); c.beginPath(); shape(c, U.concat(rev(D)), 1); c.clip(); var sc = this.d.bot ? '#17302f' : mix('#efe4d0', this.skin, 0.14); if (sore > 0.1) sc = mix(sc, '#e08a80', sore * 0.35); c.fillStyle = sc; c.fillRect(-s * 1.6, -s * 1.6, s * 3.2, s * 3.4);
      fill(c, [P(-1.1, 0.9), P(-1.1, -0.9), P(-0.62, -0.5), P(-0.72, 0.4)], mix(sc, '#a8707a', 0.45), 0.8, 1); fill(c, [P(0.72, 0.7), P(1.2, 0.7), P(1.2, -0.7), P(0.8, -0.5)], mix(sc, '#7a6a8a', 0.40), 0.8, 1);
      var qx = this.hq && this.hq.g ? this.hq.g : [0, 0], ca = cl((this.gx + qx[0] * this.hk * this.dir) * 0.40, -0.34, 0.34) * sd - 0.02, ge = cl(-(this.gy + qx[1] * this.hk) * 0.36, -0.32, 0.30), ir = 0.56 * (F.child ? 1.1 : 1), ic = mix(this.iris, '#2a2030', 0.16), ring = function (rad, m) { var p = []; for (var z = 0; z < m; z++) { var a = z / m * TAU; p.push(P(ca + Math.cos(a) * rad, ge + Math.sin(a) * rad)); } return p; };
      fill(c, ring(ir, 14), mix(ic, '#0f0a16', 0.72)); fill(c, ring(ir * 0.86, 14), ic);
      if (!this.lod) for (i = 0; i < 16; i++) { a = i / 16 * TAU + 0.1; var r0 = ir * (0.42 + 0.12 * hash(i)); stroke(c, [P(ca + Math.cos(a) * r0, ge + Math.sin(a) * r0), P(ca + Math.cos(a) * ir * 0.84, ge + Math.sin(a) * ir * 0.84)], 0.011 * s, i % 3 ? mix(ic, '#fff0c0', 0.40) : mix(ic, '#1a1020', 0.5), 0.6, 0.2, 0.2); }
      var lw = []; for (i = 0; i <= 6; i++) { a = PI + 0.35 + (PI - 0.7) * i / 6; lw.push(P(ca + Math.cos(a) * ir * 0.80, ge + Math.sin(a) * ir * 0.80)); } for (i = 6; i >= 0; i--) { a = PI + 0.35 + (PI - 0.7) * i / 6; lw.push(P(ca + Math.cos(a) * ir * 0.52, ge + Math.sin(a) * ir * 0.46)); } fill(c, lw, mix(ic, '#fff2c4', 0.52), 0.75);
      fill(c, ring(ir * cl(0.46 * (1 + this.m('pup', sd) * 0.4), 0.34, 0.62), 12), '#120a14'); fill(c, U.concat(rev(U.map(function (p, z) { return [p[0], p[1] + Math.min(H * 0.34, 0.062 * s) * (0.5 + 0.5 * Math.sin(z / n * PI))]; }))), '#3a2038', 0.46, 1);
      var lx = this.lx, hp = P(ca * 0.8 + 0.22 * sd * lx, ge * 0.8 + 0.24), hs = 0.023 * s * (1 + 0.25 * wet); if (lid > 0.35) { fill(c, [[hp[0] - hs, hp[1] - hs * 0.9], [hp[0] + hs * 0.8, hp[1] - hs * 1.1], [hp[0] + hs * 0.9, hp[1] + hs * 0.7], [hp[0] - hs * 0.9, hp[1] + hs * 0.8]], '#fffaf0', 1, 1); var h2 = P(ca - 0.24 * sd * lx, ge - 0.24); fill(c, [[h2[0] - hs * 0.4, h2[1]], [h2[0], h2[1] - hs * 0.45], [h2[0] + hs * 0.45, h2[1]], [h2[0], h2[1] + hs * 0.4]], '#e9f2f0', 0.75, 1); }
      if (wet > 0.05) { var wl = D.map(function (p, z) { return [p[0], p[1] - (0.016 + 0.022 * wet) * s * Math.sin(z / n * PI)]; }); fill(c, D.concat(rev(wl)), '#dfeef0', 0.45 + 0.3 * wet, 1); stroke(c, wl.slice(1, 9), 0.009 * s, '#ffffff', 0.85 * Math.min(1, wet + 0.2), 0.3, 0.3); if (wet > 0.35) stroke(c, wl.slice(lx * sd > 0 ? 6 : 2, lx * sd > 0 ? 9 : 5), 0.024 * s, '#ffffff', 0.95, 0.5, 0.5); }
      c.restore();
    }
    // lash mass: thin at the nose, heavy outside
    var ou = [], th = (lash ? 0.052 * Math.max(1, num(this.d.lash, 1)) : 0.038) * s, wing = lash ? 0.75 : 0.4, tip = P(AZ + 0.16, LS[n][1] + 0.10); for (i = 0; i <= n; i++) ou.push([U[i][0], U[i][1] - th * (0.35 + 0.65 * sm(-1, 0.6, LS[i][0])) * (i === n ? 0.3 : 1)]); fill(c, shift(U, 0, 0.006 * s).concat([[lerp(U[n][0], tip[0], wing), lerp(U[n][1], tip[1], wing)]], rev(ou)), this.ink, 1, 1);
    if (!this.lod) { var nl = lash ? 10 : 6, k, f, g, b, out; for (i = 0; i < nl; i++) { u = lerp(lash ? -0.2 : 0.15, 0.98, i / (nl - 1)); k = (u + 1) / 2 * n; f = Math.min(n - 1, Math.floor(k)); g = k - f; b = [lerp(U[f][0], U[f + 1][0], g), lerp(U[f][1], U[f + 1][1], g)]; out = P(u * AZ + 0.14 + u * 0.08, lerp(LS[f][1], LS[f + 1][1], g) + (lash ? 0.26 * Math.max(1, num(this.d.lash, 1)) : 0.17) * (lid < 0.2 ? -0.6 : 1)); stroke(c, [b, [(b[0] + out[0]) / 2, (b[1] + out[1]) / 2 + 0.006 * s], out], 0.014 * s, this.ink, 0.95, 0.01, 0.9); }
      for (i = 0; i < 5; i++) { k = Math.floor(5 + i * 0.9); stroke(c, [D[k], P(LS[k][2] + 0.07, -0.56 + 0.33 * cl(low, 0, 1))], 0.008 * s, this.ink, 0.55, 0.01, 0.9); } }
    stroke(c, D.slice(3), 0.011 * s, mix(this.ink, this.skin, 0.25), 0.85, 0.5, 0.2); fill(c, [D[0], [D[0][0] + sd * 0.028 * s, D[0][1] - 0.014 * s], [D[0][0] + sd * 0.034 * s, D[0][1] + 0.016 * s]], '#a8504c', 0.8, 1); this.eyeP[sd] = { U: U, D: D, h: H };
  };
  // ------------------------------------------------ brows
  Head.prototype.brow = function (c, sd) {
    var b = this.brows[sd < 0 ? 0 : 1], self = this, s = this.s, i, A = function (q) { return self.at(q); }, vis = [], lo = []; for (i = 0; i < b.top.length; i++) if (this.fcg(b.top[i]) > -0.02) { vis.push(A(b.top[i])); lo.push(A(b.bot[i])); } if (vis.length < 3) return;
    fill(c, vis.concat(rev(lo)), this.browC, 0.9, 1);
    if (!this.lod) { var lt = mix(this.browC, this.rh[7], 0.45), dk = mix(this.browC, '#120810', 0.5); for (i = 0; i < b.hairs.length; i++) { var h = b.hairs[i]; if (this.fcg(h.a) < 0.03) continue; stroke(c, [A(h.a), A(h.b)], h.w * s, h.c < 0.22 ? lt : h.c < 0.6 ? dk : this.browC, 0.92, 0.01, 0.8); } }
    if (this.lod < 2) stroke(c, shift(vis, 0, -0.012 * s), 0.018 * s, this.rs[7], 0.55, 0.3, 0.5);                       // light on the bone above the brow
    if (b.cut && this.fcg(b.cut[1]) > 0.05) { var q = b.cut.map(A); stroke(c, q, 0.030 * s, mix(this.skin, '#e8a088', 0.45), 1, 0.4, 0.5); stroke(c, shift(q, -0.007 * s, 0), 0.010 * s, mix(this.skin, '#fff0dc', 0.6), 0.9, 0.4, 0.5); }
  };
  // ------------------------------------------------ nose: nostrils, wings, light on the ridge
  Head.prototype.nose = function (c) {
    var self = this, s = this.s, w = this.cw, k, i, yw = Math.abs(this.yaw), nw = this.F.noseW, rs = this.rs, P = function (x, y) { return self.at(self.M.bind(x, y)); };
    for (k = -1; k <= 1; k += 2) { var fl = 1 + Math.max(0, w['nost' + (k < 0 ? 'L' : 'R')]) * 0.4, farN = k === this.dir && yw > 0.55; if (farN && yw > 0.95) continue; fill(c, [P(k * 0.035, 0.515), P(k * 0.105 * nw, 0.485), P(k * 0.155 * nw * fl, 0.505), P(k * 0.12 * nw, 0.535), P(k * 0.06, 0.54)], '#2a1020', farN ? 0.7 : 0.92); if (!farN) stroke(c, [P(k * 0.165 * nw, 0.375), P(k * 0.215 * nw * fl, 0.43), P(k * 0.205 * nw * fl, 0.50), P(k * 0.15 * nw, 0.53)], 0.020 * s, rs[1], 0.75, 0.55, 0.4); }
    if (yw < 1) stroke(c, [P(-0.10, 0.535), P(-0.04, 0.555), P(0.04, 0.555), P(0.10, 0.535)], 0.022 * s, rs[1], 0.6);
    if (this.lod < 2) { var lx = this.lx * 0.022; fill(c, [P(lx - 0.022, 0.33), P(lx + 0.022, 0.32), P(lx + 0.034, 0.40), P(lx, 0.435), P(lx - 0.034, 0.40)], rs[9], 0.62, 1); fill(c, [P(lx - 0.015, 0.02), P(lx + 0.016, 0.0), P(lx + 0.018, 0.26), P(lx - 0.014, 0.27)], rs[8], 0.42, 1); }
    if (this.d.bulb) {                                                              // the long nose of the two teachers: one form from the bridge to a round tip
      var t = P(0, 0.40), b = this.d.bulb * s, dr = this.dir, g = dr * Math.min(1, yw * 1.25), red = (this.d.redNose ? 0.68 : 0.35) + 0.35 * this.m('red', 1), rm = ramp(mix(this.skin, '#c4452f', 0.62 * red)), X = t[0] + g * num(this.d.noseLen, 0.1) * s, Y = t[1] + 0.10 * s, lt = this.lx * dr > 0 ? 1 : 0, B = P(0, -0.10), K = P(-dr * 0.08, 0.12), W = P(-dr * 0.19 * nw, 0.42), U = P(-dr * 0.12 * nw, 0.55), ml = [lerp(B[0], X, 0.58), lerp(B[1], Y - b, 0.52) - 0.02 * s];
      var form = [B, ml, [X - g * b * 0.5, Y - b * 0.98], [X + g * b * 0.55, Y - b * 0.80], [X + g * b * 1.0, Y - b * 0.10], [X + g * b * 0.80, Y + b * 0.62], [X + g * b * 0.1, Y + b * 0.95], [lerp(X, U[0], 0.5), lerp(Y + b * 0.8, U[1], 0.5)], U, W, K];
      if (yw < 0.12) form = null; if (form) { fill(c, shift(form, -this.lx * 0.012 * s, 0.018 * s), rs[0], 0.7); fill(c, form, rs[lt ? 5 : 3]); fill(c, [B, ml, [X - g * b * 0.5, Y - b * 0.98], [X + g * b * 0.5, Y - b * 0.75], [X - g * b * 0.1, Y - b * 0.30], [lerp(K[0], X, 0.45), lerp(K[1], Y, 0.45)], K], rs[lt ? 8 : 5], 0.95, 1); fill(c, [W, [lerp(W[0], X, 0.5), lerp(W[1], Y + b * 0.35, 0.5)], [X + g * b * 0.5, Y + b * 0.45], [X + g * b * 0.1, Y + b * 0.95], [lerp(X, U[0], 0.5), lerp(Y + b * 0.8, U[1], 0.5)], U], rs[lt ? 2 : 1], 0.9, 1); }
      k = function (q, a, z) { fill(c, q.map(function (e) { return [X + e[0] * b * (dr || 1), Y + e[1] * b]; }), rm[a], z == null ? 1 : z, 1); };
      k([[-1.35, -0.45], [-0.6, -0.98], [0.45, -0.88], [0.98, -0.25], [0.90, 0.40], [0.35, 0.92], [-0.45, 0.88], [-1.25, 0.40]], lt ? 5 : 3, 0.50 + 0.4 * red); k([[-0.70, -0.55], [-0.35, -0.90], [0.45, -0.82], [0.88, -0.25], [0.72, 0.15], [0.0, 0.20], [-0.55, -0.05]], lt ? 6 : 4, 0.85); k([[-0.10, -0.62], [0.35, -0.70], [0.68, -0.28], [0.35, -0.12], [0.0, -0.25]], lt ? 8 : 6, 0.9); k([[-0.80, 0.55], [0.0, 0.40], [0.82, 0.45], [0.35, 0.90], [-0.45, 0.88]], 2, 0.75);
      stroke(c, [[X - g * b * 1.05, Y + b * 0.66], [X - g * b * 0.62, Y + b * 0.50], [X - g * b * 0.15, Y + b * 0.70]], b * 0.34, '#24101c', 0.95, 0.35, 0.5); stroke(c, [[W[0] + g * 0.03 * s, W[1] - 0.10 * s], [W[0] - g * 0.02 * s, W[1]], [U[0], U[1] - 0.02 * s]], 0.024 * s, rs[1], 0.85, 0.4, 0.4);
      if (this.lod < 2) for (i = 0; i < 9; i++) { var u = hash(i * 3.1), v = hash(i * 5.7) - 0.3, mx = lerp(B[0], X, u), my = lerp(B[1], Y, u) + v * b; stroke(c, [[mx, my], [mx + g * 0.05 * s, my + 0.03 * s], [mx + g * 0.10 * s, my + 0.07 * s]], 0.020 * s, rs[i % 2 ? 9 : 3], 0.40, 0.3, 0.6); }
    }
  };
  // ------------------------------------------------ mouth
  Head.prototype.mouth = function (c) {
    var F = this.F, self = this, w = this.cw, s = this.s, n = 14, i, u, V = this.vis, M = function (m, sd) { return w[m + (sd < 0 ? 'L' : 'R')] || 0; }, jaw = (w.jawL + w.jawR) / 2, pres = cl((this.m('pres', 1) + this.m('pres', -1)) / 2 - V[0] * 1.4, 0, 1), pk = (w.puckL + w.puckR) / 2, sk = this.m('skew', 1), ch = (w.chUpL + w.chUpR) / 2, lwD = (this.m('lwDn', 1) + this.m('lwDn', -1)) / 2 + (this.rr || 0) * 0.4, y0 = 0.795 - 0.022 * ch - 0.012 * pk + 0.01 * pres, qv = this.quiv, UI = [], LI = [], UO = [], LO = [];
    function P(x, y, dz) { var yy = Math.min(1.18, y - jaw * 0.36 * sm(0.72, 1.02, y - jaw * 0.2)); return self.pr(x, y * F.long, surf(F, x, cl(yy, 0.6, 1.1)) + dz - jaw * 0.05 * sm(0.8, 1.1, y)); }
    for (i = 0; i <= n; i++) {
      u = i / n * 2 - 1; var sd = u < 0 ? -1 : 1, a = Math.abs(u), up = M('lcUp', sd), dn = M('lcDn', sd), st = Math.max(0, M('strt', sd)), x = u * 0.292 * F.mouthW * (1 + 0.34 * st + 0.40 * Math.max(0, up) - 0.42 * pk - 0.10 * jaw - 0.05 * pres) + sk * 0.06 * (1 - 0.3 * a);
      var cy = -0.150 * up + 0.085 * dn + 0.02 * st + 0.10 * jaw + (sk * u > 0 ? -0.018 * Math.abs(sk) : 0), ln = y0 + cy * Math.pow(a, dn > up ? 2.7 : 1.7) + 0.030 * Math.max(0, up) + 0.010 * Math.cos(u * 6) * (1 - jaw) * (1 - 0.7 * Math.max(0, up)), bow = Math.pow(1 - Math.pow(a, 2.2 + 1.8 * st), 0.62), oU = 0.004 + 0.075 * Math.max(0, M('upUp', sd)) * (0.55 + 0.45 * g2(a, 0, 0.45, 0, 0.4, 1)) + 0.05 * jaw, oL = 0.004 + 0.345 * jaw + 0.085 * lwD + 0.02 * pk; if (pres > 0.2) { oU *= 1 - pres; oL *= 1 - pres; }
      var tU = 0.070 * F.lips * (1 - 0.55 * pres) * (1 + 0.25 * pk) * (1 - 0.28 * jaw) * (1 - 0.35 * st) * (1 - 0.16 * up), tL = 0.098 * F.lips * (1 - 0.58 * pres) * (1 + 0.3 * pk) * (1 - 0.22 * jaw) * (1 - 0.30 * st) * (1 + 0.18 * ch), cup = Math.pow(1 - a, 0.55) * (1 - 0.24 * Math.exp(-u * u * 60)) * (1 + 0.10 * Math.exp(-Math.pow((a - 0.22) / 0.14, 2))), yU = ln - oU * bow, yL = ln + oL * bow + qv * 0.012 * (1 - a);
      UI.push(P(x, yU, 0.045)); LI.push(P(x, yL, 0.040)); UO.push(P(x, yU - tU * cup - 0.004, 0.012 + 0.03 * bow)); LO.push(P(x, yL + tL * Math.pow(1 - a * a, 0.62) + 0.004, 0.016 + 0.03 * bow));
    }
    var i0 = 0, i1 = n; if (this.yaw > 0) while (i1 > n / 2 && UI[i1][0] < UI[i1 - 1][0] + 0.0005 * s) i1--; else while (i0 < n / 2 && UI[i0][0] > UI[i0 + 1][0] - 0.0005 * s) i0++;      // only the side we see
    function cut(a) { return a.slice(i0, i1 + 1); } UI = cut(UI); LI = cut(LI); UO = cut(UO); LO = cut(LO); var m = UI.length - 1, mid = cl(Math.round(n / 2) - i0, 0, m), gap = LI[mid][1] - UI[mid][1], rl = ramp(mix(this.lipC, '#8d8a90', this.m('pale', 1) * 0.45 + pres * 0.15), { light: '#ffd8bd' }), dark = '#2a0d18';
    if (gap > 0.012 * s) {
      c.save(); c.beginPath(); shape(c, UI.concat(rev(LI)), 1); c.clip(); c.fillStyle = dark; c.fillRect(-s * 1.6, -s * 1.6, s * 3.2, s * 3.4);
      if (jaw > 0.25) { var tg = LI.map(function (p, z) { return [p[0], p[1] - Math.min(gap * 0.42, 0.13 * s) * Math.sin(z / m * PI)]; }); fill(c, LI.concat(rev(tg)), '#8e3440', 1, 1); fill(c, tg.slice(3, m - 2).concat(rev(LI.slice(4, m - 3))), '#b4525a', 0.7, 1); }
      var tt = Math.min(gap * (jaw < 0.15 && lwD < 0.3 ? ((w.noWrL + w.noWrR) > 0.8 ? 0.94 : 0.30) : 0.62), 0.095 * s), te = UI.map(function (p, z) { return [p[0], p[1] + tt * (0.55 + 0.45 * Math.sin(z / m * PI)) * (1 + 0.05 * Math.sin(z * 2.1))]; }); fill(c, shift(UI, 0, -3).concat(rev(te)), mix('#efe2cb', this.skin, 0.10), 1, 1); fill(c, UI.concat(rev(shift(UI, 0, tt * 0.35))), '#7a4450', 0.45, 1); if (!this.lod) for (i = 1; i < m; i++) stroke(c, [[UI[i][0], UI[i][1] + tt * 0.35], [UI[i][0], te[i][1] - 0.004 * s]], 0.006 * s, '#8c6a62', 0.55, 0.3, 0.4);
      if (lwD > 0.3 && gap > 0.05 * s) fill(c, shift(LI, 0, 3).concat(rev(shift(LI, 0, -Math.min(gap * 0.32, 0.05 * s)))), mix('#d8c4ae', this.skin, 0.25), 0.95, 1); fill(c, UI.slice(0, 3).concat(rev(LI.slice(0, 3))), dark, 0.7, 1); fill(c, UI.slice(m - 2).concat(rev(LI.slice(m - 2))), dark, 0.7, 1); c.restore();
    }
    fill(c, UO.concat(rev(UI)), rl[3], 1, 1); fill(c, LI.concat(rev(LO)), rl[5], 1, 1);                                   // upper lip in shade, lower one takes the light
    if (this.lod < 2) {
      var lm = function (f) { return function (p, z) { return [p[0], lerp(p[1], LO[z][1], f)]; }; }, h0 = this.lx < 0 ? 0 : Math.floor(m * 0.45), h1 = h0 + Math.ceil(m * 0.55), up2 = UO.map(function (p, z) { return [p[0], lerp(p[1], UI[z][1], 0.42)]; }), a0 = Math.max(1, Math.round(m * (this.lx < 0 ? 0.18 : 0.42))), a1 = Math.min(m - 1, Math.round(m * (this.lx < 0 ? 0.60 : 0.84)));
      fill(c, UO.slice(h0, h1).concat(rev(up2.slice(h0, h1))), rl[4], 0.85, 1); fill(c, LI.map(lm(0.70)).concat(rev(LO)), rl[3], 0.5, 1); fill(c, LI.map(lm(0.24)).slice(a0, a1 + 1).concat(rev(LI.map(lm(0.66)).slice(a0, a1 + 1))), rl[7], 0.62 * (1 - pres * 0.6), 1);
      if (!this.lod) for (i = 1; i < m; i++) { stroke(c, [[LI[i][0], lerp(LI[i][1], LO[i][1], 0.08)], [LI[i][0] + (i - mid) * 0.0015 * s, lerp(LI[i][1], LO[i][1], 0.55 + 0.25 * hash(i))]], 0.007 * s, i % 3 ? rl[2] : rl[8], 0.45, 0.2, 0.7); if (i % 2) stroke(c, [[UI[i][0], lerp(UO[i][1], UI[i][1], 0.3)], UI[i]], 0.007 * s, rl[1], 0.40, 0.4, 0.3); }
    }
    var ink = mix(this.ink, '#5a1a24', 0.35); stroke(c, UI, (gap > 0.012 * s ? 0.013 : 0.019) * s * (1 + pres * 0.3), ink, 0.95, 0.2, 0.2); [0, m].forEach(function (z) { var sd = z ? 1 : -1; if (sd > 0 ? i1 < n : i0 > 0) return; var p = UI[z]; stroke(c, [[p[0] - sd * 0.022 * s, p[1]], p, [p[0] + sd * 0.028 * s, p[1] - 0.030 * (M('lcUp', sd) - M('lcDn', sd)) * s]], 0.020 * s, ink, 0.80, 0.3, 0.7); });
    stroke(c, shift(LO.slice(2, m - 1), 0, 0.012 * s), 0.020 * s, this.rs[2], 0.42, 0.4, 0.4); var B = function (x, y) { return self.at(self.M.bind(x, y)); }; if (this.fcg(this.M.bind(0, 0.64)) > 0.2 && !this.lod) { stroke(c, [B(-0.028, 0.585), B(-0.034, 0.65), B(-0.040, 0.695)], 0.012 * s, this.rs[2], 0.4); stroke(c, [B(0.028, 0.585), B(0.034, 0.65), B(0.040, 0.695)], 0.012 * s, this.rs[7], 0.5); }
  };
  // ------------------------------------------------ ears
  Head.prototype.ear = function (c, sd) {
    if (this.d.bot) return this.bolt(c, sd);
    var s = this.s, g = this.F.ear, w = this.F.wide * 0.95, a = this.pr(sd * w, 0.10, -0.12), bx = this.pr(sd * (w + 0.16 * g), 0.10, -0.12 - 0.36 * g), by = this.pr(sd * w, 0.10 + 0.50 * g, -0.12); if (this.R[6] * sd * 0.92 + this.R[8] * 0.40 < 0.02) return;
    var l = this.lx * sd > 0 ? 5 : 3, r = this.rs, q = this.F.old * 0.12; function T(i) { return r[cl(l + i, 0, 9)]; } function f(p, col, al) { fill(c, p.map(function (z) { return [z[0] * s, z[1] * s]; }), col, al, 1); }
    c.save(); c.transform((bx[0] - a[0]) / s, (bx[1] - a[1]) / s, (by[0] - a[0]) / s, (by[1] - a[1]) / s, a[0], a[1]);
    f([[-0.08, -0.12], [0.18, -0.46], [0.50, -0.58], [0.84, -0.46], [1.02, -0.14], [0.86, 0.25], [0.55, 0.52], [0.36, 0.86 + q], [0.10, 0.90 + q], [-0.12, 0.60]], T(0)); f([[0.30, -0.44], [0.66, -0.46], [0.93, -0.18], [0.80, 0.18], [0.70, 0.12], [0.76, -0.16], [0.62, -0.32], [0.34, -0.30]], mix(T(2), '#d8604a', 0.15)); f([[0.12, -0.16], [0.44, -0.26], [0.62, -0.10], [0.56, 0.16], [0.34, 0.42], [0.12, 0.34], [0.06, 0.06]], T(-2)); f([[0.10, 0.02], [0.28, -0.04], [0.32, 0.20], [0.14, 0.30]], r[0], 0.9); f([[0.40, -0.10], [0.52, -0.08], [0.48, 0.12], [0.38, 0.22]], T(1), 0.8); f([[0.06, 0.54], [0.30, 0.50], [0.26, 0.76], [0.06, 0.74]], mix(T(1), '#d8604a', 0.22), 0.8);
    if (this.d.ear) { f([[0.12, 0.80], [0.24, 0.80], [0.28, 0.96], [0.18, 1.06], [0.08, 0.96]], this.d.ear); f([[0.13, 0.88], [0.17, 0.86], [0.17, 0.95]], '#fff6d8'); } c.restore();
  };

  // ------------------------------------------------ hair clumps
  Head.prototype.hair = function (c, back, only) {                                  // only: 1 = just the long hair behind, 0 = without it, null = all
    var i, k, H = this.clumps, s = this.s, list = [], rh = this.rh, lag = cl(this.lag, -0.5, 0.5), wind = this.still || back ? 0 : Math.round(Math.sin(this.t * 1.3) * 2.5) * 0.005, lx = this.lx;
    for (i = 0; i < H.length; i++) { var h = H[i], n = h.p.length, p = [], z = 0; if (back && only != null && !!h.long !== !!only) continue; for (k = 0; k < n; k++) { var q = h.p[k], u = k / (n - 1), sw = h.sway ? h.sway * (lag * 0.55 + wind * (1 + h.r)) * u * u : 0, v = this.pr(q[0] * this.F.wide, this.F.yy(q[1]), q[2]); p.push([v[0] + sw * s, v[1]]); z += v[2]; } z /= n; if ((z < (h.front ? -0.35 : h.near ? -0.30 : -0.02)) !== back) continue; list.push([z, p, h]); }
    list.sort(function (a, b) { return (a[0] - (a[2].base ? 0.12 : 0)) - (b[0] - (b[2].base ? 0.12 : 0)); });
    for (i = 0; i < list.length; i++) {
      p = list[i][1]; h = list[i][2]; var m = p[p.length >> 1], b = cl(Math.round((this.d.wavy ? 4.9 : h.long && !back ? 4.3 : 3.4) + m[0] / s * lx * 1.7 - (m[1] / s + 0.5) * 0.9 + (h.r - 0.5) * 2.4 - (back ? 2.2 : 0) - (h.base ? 1 : 0)), 0, 7), w = h.w * s; stroke(c, p, w * 1.12, rh[cl(b - 2, 0, 9)], 1, h.curl ? 0.2 : 0.22, h.curl ? 0.3 : h.base ? 0.4 : 0.85); if (this.lod > 1) continue; stroke(c, shift(p, lx * w * 0.10, -w * 0.06), w * 0.72, rh[b], 1, 0.3, 0.8);
      if (h.r2 > 0.28) stroke(c, shift(p.slice(0, -1), lx * w * 0.16, -w * 0.12), w * 0.26, rh[cl(b + 2, 0, 9)], 0.92, 0.5, 0.7); if (h.r2 > 0.62 && !this.lod) stroke(c, shift(p, -lx * w * 0.24, w * 0.05), w * 0.09, rh[cl(b + 3, 0, 9)], 0.75, 0.4, 0.7);
    }
  };
  // ------------------------------------------------ shells on the skull: caps, helmets, scarf
  Head.prototype.shell = function (c, lift, mask, rm, o) {
    o = o || {}; var Q = this.M.P, S = this.S, i, e = this.R, s = this.s, m = this.m1, XY = this.M.XY, fr = this.M.front, lt = this.lt;
    for (i = 0; i < NV; i++) { var X = XY[i * 2], y0 = XY[i * 2 + 1], x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2], l = Math.sqrt(x * x + (y + 0.1) * (y + 0.1) + (z + 0.2) * (z + 0.2)) || 1, k = 1 + (typeof lift === 'function' ? lift(Math.abs(X), y0, fr[i]) : lift) / l; m[i] = mask(Math.abs(X), y0, fr[i], X, i); x *= k; y = (y + 0.1) * k - 0.2; z = (z + 0.2) * k - 0.08; S.X[i] = (e[0] * x + e[1] * y + e[2] * z) * s; S.Y[i] = (e[4] * y + e[5] * z + 0.1) * s; lt[i] = this.L[i] + this.M.A[i] + (o.lum ? o.lum(X, y0) : 0); }
    S.tol = this.tol; this.planes(c, S, lt, rm, { mask: m, edge: o.edge, ew: o.ew });
  };
  Head.prototype.skl = function (pts, lift) { var self = this; return pts.map(function (q) { var p = skull(q[0], q[1], lift); return self.pr(p[0] * self.F.wide, self.F.yy(p[1]), p[2]); }); };
  function seen(l, z0) { var best = [], cur = []; l.forEach(function (p) { if (p[2] > z0) cur.push(p); else { if (cur.length > best.length) best = cur; cur = []; } }); return cur.length > best.length ? cur : best; }
  Head.prototype.band = function (c, y0, y1, lift, rm) {                            // strap or band around the head; y0/y1 = functions of phi
    var a = [], b = [], i, n = 34, s = this.s, p = [], q = []; for (i = 0; i <= n; i++) { var ph = lerp(-PI, PI, i / n); a.push([ph, y0(ph)]); b.push([ph, y1(ph)]); } a = this.skl(a, lift); b = this.skl(b, lift); for (i = 0; i <= n; i++) if (a[i][2] > -0.05) { p.push(a[i]); q.push(b[i]); } if (p.length < 3) return;
    fill(c, p.concat(rev(q)), rm[4], 1, 1); var k = p.length, h = this.lx < 0 ? 0 : k >> 1, e = h + (k >> 1) + 1; fill(c, p.slice(h, e).concat(rev(q.slice(h, e).map(function (z, w) { var t = p[h + w]; return [lerp(z[0], t[0], 0.45), lerp(z[1], t[1], 0.45)]; }))), rm[6], 0.9, 1); stroke(c, q, 0.022 * s, rm[1], 0.9, 0.1, 0.1); stroke(c, p, 0.012 * s, rm[8], 0.7, 0.2, 0.2);
  };
  // =================================================================== hats
  function K(v) { return function () { return v; }; }
  Head.prototype.hatBack = function (c) {
    var h = this.d.hat, s = this.s, z = this.R[2] * -0.18 * s; if (h === 'hood') fill(c, [[-0.9, 0.2], [0.9, 0.2], [0.98, 0.9], [0.86, 1.65], [-0.86, 1.65], [-0.98, 0.9]].map(function (p) { return [p[0] * s + z, p[1] * s]; }), ramp(this.hatCol())[1], 1, 1);
    if (h === 'straw') this.brim(c, 1.95, -0.62, ramp('#d8b262'), true, 0.10); if (h === 'tophat') this.brim(c, num(this.d.brimW, 1.42), -0.72, ramp(this.d.hatCol ? mix(this.d.hatCol, '#1a1020', 0.35) : '#3a2d3c'), true, 0.05); if (h === 'miner') this.brim(c, 1.24, -0.62, ramp('#c8902e'), true, 0.03);
  };
  Head.prototype.hatCol = function () { var h = this.d.hat, d = this.d, a = d.accent || '#c8902e', q; q = d.hatCol || (h === 'miner' ? '#c8902e' : h === 'straw' ? '#d8b262' : h === 'knight' ? '#6a717c' : h === 'captain' ? '#2a3450' : h === 'bandana' || h === 'headscarf' ? a : h === 'cap' ? mix(d.top || '#3f6f8f', '#2a2430', 0.15) : d.top || '#8a3a2c'); if ((h === 'headscarf' || h === 'bandana') && rgb(q)[0] > 215 && rgb(q)[2] > 190) q = h === 'bandana' ? '#a83a2c' : '#b98a4a'; return q; };
  Head.prototype.brim = function (c, R, y, rm, back, drop) {
    var n = 30, i, p = [], q = [], s = this.s, by = function (a, b) { return a[0] - b[0]; }; for (i = 0; i <= n; i++) { var a = i / n * TAU, v = this.pr(Math.sin(a) * R * 0.92 * this.F.wide, this.F.yy(y) + drop * (1 + Math.cos(a * 2) * 0.6), Math.cos(a) * R - 0.15); if ((v[2] < -0.05) === back || Math.abs(v[2]) < 0.12) { p.push(v); q.push(this.pr(Math.sin(a) * 0.98 * this.F.wide, this.F.yy(y) - 0.02, Math.cos(a) * 1.05 - 0.15)); } }
    if (p.length < 3) return; p.sort(by); q.sort(by); fill(c, p.concat(rev(q)), rm[back ? 2 : 5], 1, 1); if (!back) { var h = p.length >> 1, u = this.lx < 0 ? 1 : h, e = this.lx < 0 ? h : p.length - 1; fill(c, p.slice(u, e).concat(rev(q.slice(u, e))), rm[7], 0.8, 1); stroke(c, shift(p, 0, 0.02 * s), 0.05 * s, rm[2], 1, 0.1, 0.1); }
  };
  Head.prototype.hatFront = function (c) {
    var h = this.d.hat, s = this.s, d = this.d, ac = d.accent || '#c8902e', self = this, lx = this.lx, ink = '#1c0e1a', rm, i, pir = h === 'pirate'; if (!h || h === 'none') return; if (pir) h = 'captain';
    function dome(yf, ys, yb) { return function (a, y, f) { return ((f > 0 ? lerp(ys, yf, sm(0, 0.8, f)) : lerp(ys, yb, sm(0, 0.8, -f))) - y) * 1.6; }; }
    function seam(p0, y0, p1, y1, lift, w, col, al) { var p = []; for (var i = 0; i <= 8; i++) p.push([lerp(p0, p1, i / 8), lerp(y0, y1, i / 8)]); p = seen(self.skl(p, lift), 0.08); if (p.length > 2) stroke(c, p, w * s, col, al, 0.15, 0.15); return p; }
    function stitch(p, col) { if (self.lod) return; for (var i = 0; i < p.length - 1; i++) for (var k = 0; k < 2; k++) { var a = p[i], b = p[i + 1]; stroke(c, [[lerp(a[0], b[0], k / 2 + 0.05), lerp(a[1], b[1], k / 2 + 0.05)], [lerp(a[0], b[0], k / 2 + 0.36), lerp(a[1], b[1], k / 2 + 0.36)]], 0.013 * s, col, 0.85, 0.1, 0.1); } }
    function wear(lift, y0, y1) { if (self.lod > 1) return; for (var z = 0; z < 16; z++) { var h0 = (hash(z * 4.7) * 2 - 1) * 2.4, h1 = lerp(y0, y1, hash(z * 8.3)), v = seen(self.skl([[h0, h1], [h0 + 0.14, h1 - 0.02], [h0 + 0.30, h1 + 0.03]], lift), 0.15); if (v.length > 2) { var tn = toneOf(0.50 + v[1][0] / s * self.lx * 0.34 - (v[1][1] / s + 0.9) * 0.2) + (hash(z * 2.9) < 0.5 ? -1 : 1); stroke(c, v, (0.05 + 0.05 * hash(z * 6.1)) * s, rm[cl(tn, 0, 9)], 0.55, 0.08, 0.15); } } if (self.lod) return; for (var i = 0; i < 30; i++) { var ph = (hash(i * 3.1) * 2 - 1) * 2.2, y = lerp(y0, y1, hash(i * 5.7)), p = seen(self.skl([[ph, y], [ph + 0.08, y + 0.05], [ph + 0.17, y + 0.03 + hash(i) * 0.1]], lift), 0.15); if (p.length > 2) stroke(c, p, (0.008 + 0.014 * hash(i * 2.2)) * s, hash(i * 9.1) < 0.6 ? rm[8] : rm[1], 0.5, 0.4, 0.5); } }
    if (h === 'pilot' || h === 'helmet') {
      rm = ramp(d.ghost ? '#5f8f8a' : '#8a4c28', { light: '#ffcf8a' }); this.shell(c, 0.10, function (a, y, f) { return ((f > 0.18 ? lerp(-0.30, -0.635, sm(0.18, 0.62, f)) + 0.02 * Math.sin(a * 9) : f > -0.55 ? lerp(0.80, -0.30, sm(-0.02, 0.30, f)) : 0.62) - y) * 1.5; }, rm, { edge: ink, ew: 0.030 * s });
      stitch(seam(0, -1.40, 0, -0.66, 0.115, 0.022, rm[1], 0.9), '#e2b074'); [-1, 1].forEach(function (k) { stitch(seam(k * 1.05, -1.25, k * 1.32, -0.35, 0.115, 0.020, rm[1], 0.85), '#e2b074'); seam(k * 1.40, -0.2, k * 1.52, 0.74, 0.115, 0.018, rm[2], 0.7); }); wear(0.105, -1.25, -0.6);
    } else if (h === 'tophat') { rm = ramp(this.d.hatCol || '#4a3a4c', { light: '#ffd9a8' }); var tp = this.pr(num(this.d.topLean, 0), -num(this.d.topH, 1.95), -0.1), w0 = 0.93 * s * this.F.wide, w1 = s * this.F.wide * num(this.d.topW, 1), bs = this.pr(0, this.F.yy(-0.76), 0), x0 = bs[0], yb = bs[1], fy = 0.10 * s, k = lx; fill(c, [[x0 - w0, yb], [tp[0] - w1, tp[1]], [tp[0] - w1 * 0.5, tp[1] - fy], [tp[0] + w1 * 0.5, tp[1] - fy], [tp[0] + w1, tp[1]], [x0 + w0, yb], [x0 + w0 * 0.5, yb + fy * 1.4], [x0 - w0 * 0.5, yb + fy * 1.4]], rm[2], 1, 1); fill(c, [[x0 + k * w0 * 0.98, yb], [tp[0] + k * w1 * 0.98, tp[1]], [tp[0] + k * w1 * 0.40, tp[1] - fy * 0.6], [x0 + k * w0 * 0.30, yb + fy]], rm[4], 1, 1); fill(c, [[x0 + k * w0 * 0.92, yb], [tp[0] + k * w1 * 0.94, tp[1]], [tp[0] + k * w1 * 0.65, tp[1] - fy * 0.5], [x0 + k * w0 * 0.66, yb + fy]], rm[6], 0.85, 1); fill(c, [[x0 - w0, yb - 0.22 * s], [x0 + w0, yb - 0.22 * s], [x0 + w0, yb], [x0 + w0 * 0.5, yb + fy * 1.4], [x0 - w0 * 0.5, yb + fy * 1.4], [x0 - w0, yb]], mix(ac, '#5a2a2a', 0.4), 1, 1); this.brim(c, num(this.d.brimW, 1.42), -0.72, rm, false, 0.05);
    } else if (h === 'crown') { rm = ramp('#c9962e', { light: '#fff2b0' }); this.band(c, K(-0.98), K(-0.72), 0.12, rm); for (i = -4; i <= 4; i++) { var p2 = i * 0.42, q = this.skl([[p2 - 0.19, -0.96], [p2, -1.02], [p2 + 0.19, -0.96]], 0.12); if (q[1][2] < 0) continue; var tz = [q[1][0] * 1.06, q[1][1] - (i % 2 ? 0.30 : 0.46) * s]; fill(c, [q[0], tz, q[2]], rm[i * lx > 0 ? 7 : 4], 1, 1); stroke(c, [q[0], tz], 0.02 * s, rm[1], 0.8); fill(c, ell(q[1][0], q[1][1] + 0.12 * s, 0.05 * s, 0.05 * s), i % 2 ? '#a8282c' : '#2f7f8c'); }
    } else {
      var d = this.d, flat = h === 'cap' && d.flatCap, col = this.hatCol(), wide = h === 'knight' || h === 'hood' || h === 'headscarf', yf = h === 'hood' ? -0.72 : h === 'beanie' ? -0.52 : -0.60; rm = d.steel ? STEEL : ramp(col, { light: d.hatLight || '#fff0c4' });
      this.shell(c, function (a, y) { return h === 'captain' ? 0.12 + 0.27 * sm(-0.75, -1.25, y) : h === 'cap' ? (flat ? 0.15 + 0.19 * sm(-0.62, -0.88, y) - 0.27 * sm(-0.98, -1.36, y) : 0.11 + (d.badge ? 0.13 : 0.06) * sm(-0.7, -1.2, y)) : h === 'straw' || h === 'miner' ? 0.13 + 0.12 * sm(-0.6, -1.1, y) : h === 'hood' ? 0.20 : 0.10; }, wide ? function (a, y, f) { return ((f > 0.30 ? lerp(0.9, yf, sm(0.30, 0.62, f)) : 1.25) - y) * 1.5; } : dome(yf, h === 'headscarf' ? 0.10 : -0.42, h === 'headscarf' ? 0.6 : -0.02), rm, { edge: ink, ew: 0.026 * s }); wear(0.12, -1.25, -0.7);
      if (h === 'cap' || h === 'captain') {
        var V = [], W = []; for (i = 0; i <= 12; i++) { var a = lerp(-1.02, 1.02, i / 12), b0 = skull(a, -0.60, 0.10), t = Math.cos(a * 1.45); V.push(this.pr(b0[0] * this.F.wide, this.F.yy(b0[1]), b0[2])); W.push(this.pr(b0[0] * this.F.wide * (1 + 0.10 * t), this.F.yy(-0.60) + (d.peakCol ? -0.02 : 0.20) * t, b0[2] + (h === 'cap' ? (flat ? 0.36 : d.badge ? 1.02 : 0.62) : 0.40) * t)); }
        if (!flat) [[-0.7, -1.3, -0.85, -0.68], [0.7, -1.3, 0.85, -0.68], [0, -1.4, 0, -0.66]].forEach(function (q) { seam(q[0], q[1], q[2], q[3], 0.16, 0.022, rm[1], 0.8); seam(q[0] + 0.05, q[1], q[2] + 0.05, q[3], 0.16, 0.014, rm[8], 0.6); });
        if (d.capBand) { this.band(c, K(-0.76), K(-0.61), 0.14, ramp(d.capBand, { light: '#ffe9a0' })); }
        if (d.badge) { var bp = this.pr(-0.22 * this.dir, -1.00, 1.18); if (bp[2] > 0.2) { var br = 0.20 * s, bw = Math.max(0.5, Math.min(1, bp[2])), wh = '#3a2028'; fill(c, ell(bp[0], bp[1], br * bw, br), '#8a5a1c'); fill(c, ell(bp[0] - 0.008 * s, bp[1] - 0.010 * s, br * bw * 0.93, br * 0.93), '#e6bc3c'); fill(c, ell(bp[0] + lx * 0.03 * s, bp[1] - 0.05 * s, br * bw * 0.6, br * 0.45), '#fbe58a', 0.8); c.globalAlpha = 1; c.strokeStyle = wh; c.lineWidth = 0.026 * s; c.beginPath(); shape(c, ell(bp[0], bp[1], br * bw * 0.60, br * 0.60)); c.closePath(); c.stroke(); [[-0.55, 0], [0.55, 0], [0, 0.58]].forEach(function (z) { stroke(c, [[bp[0], bp[1]], [bp[0] + z[0] * br * bw * 0.5, bp[1] + z[1] * br * 0.5], [bp[0] + z[0] * br * bw, bp[1] + z[1] * br]], 0.028 * s, wh, 1, 0.5, 0.9); }); } }
        if (h === 'captain') { this.band(c, K(-0.80), K(-0.62), 0.13, ramp('#b88a34')); var bd = this.pr(0, -0.92, 1.12); if (bd[2] > 0.2) { fill(c, [[bd[0] - 0.10 * s, bd[1]], [bd[0], bd[1] - 0.14 * s], [bd[0] + 0.10 * s, bd[1]], [bd[0], bd[1] + 0.13 * s]], '#d9a94a', 1, 1); fill(c, [[bd[0] - 0.05 * s, bd[1]], [bd[0], bd[1] - 0.08 * s], [bd[0] + 0.02 * s, bd[1]]], '#fff0b8', 0.9, 1); } }
        if (d.peakCol) {                                                          // a long peak with body: root, high middle, tip, and the shaded underside
          var pk = ramp(d.peakCol, { light: '#d8f0e8' }), M1 = [], W1 = [], U1 = [], hf = lx < 0 ? 0 : 5; for (i = 0; i <= 12; i++) { a = lerp(-1.02, 1.02, i / 12); b0 = skull(a, -0.60, 0.10); t = Math.cos(a * 1.45); var bx = b0[0] * this.F.wide, y9 = this.F.yy(-0.60); M1.push(this.pr(bx * (1 + 0.06 * t), y9 - 0.13 * t, b0[2] + 0.50 * t)); W1.push(this.pr(bx * (1 + 0.04 * t), y9 + 0.10 * t, b0[2] + 1.02 * t)); U1.push(this.pr(bx * (1 + 0.06 * t), y9 + 0.19 * t, b0[2] + 0.55 * t)); }
          var al = hull2(V.concat(M1, W1, U1)); fill(c, shift(al, -lx * 0.015 * s, 0.022 * s), '#160d18', 1); fill(c, al, pk[2], 1); fill(c, V.concat(rev(M1)), pk[4], 1, 1); fill(c, M1.concat(rev(W1)), pk[5], 1, 1); fill(c, M1.slice(hf, hf + 8).concat(rev(W1.slice(hf, hf + 8))), pk[6], 0.95, 1); fill(c, V.slice(hf, hf + 8).concat(rev(M1.slice(hf, hf + 8))), pk[7], 0.6, 1);
          if (this.lod < 2) for (i = 0; i < 16; i++) { var c0 = Math.floor(hash(i * 2.3) * 11), f0 = hash(i * 4.9), f1 = f0 + 0.35, A0 = [lerp(M1[c0][0], W1[c0][0], f0), lerp(M1[c0][1], W1[c0][1], f0)], A1 = [lerp(M1[c0 + 1][0], W1[c0 + 1][0], f1), lerp(M1[c0 + 1][1], W1[c0 + 1][1], f1)]; stroke(c, [A0, [(A0[0] + A1[0]) / 2, (A0[1] + A1[1]) / 2 - 0.01 * s], A1], 0.035 * s, pk[hash(i) < 0.5 ? 3 : 8], 0.5, 0.2, 0.5); } stroke(c, W1.slice(hf, hf + 8), 0.022 * s, pk[9], 0.9, 0.3, 0.3);
        } else { var bl = ramp(h === 'cap' ? col : '#1c2030'); fill(c, V.concat(rev(W)), bl[2], 1, 1); var e0 = lx < 0 ? 1 : 6; fill(c, V.slice(e0, e0 + 6).concat(rev(W.slice(e0, e0 + 6))), bl[5], 0.9, 1); stroke(c, W, 0.030 * s, ink, 0.9, 0.2, 0.2); stroke(c, shift(W.slice(e0, e0 + 6), 0, -0.022 * s), 0.014 * s, bl[9], 0.9, 0.4, 0.4); }
        if (pir) {                                                                 // the pirate hat sits on top of the captain's cap, which looks out below
          var hr = ramp('#3c1d22', { light: '#ffc08a' }), wd = this.F.wide, lo = [], hi = [], bk = [], tt; for (i = -8; i <= 8; i++) { tt = i / 8; var aa = tt * 1.62; lo.push(this.pr(Math.sin(aa) * 1.10 * wd, this.F.yy(-0.92) + 0.06 * tt * tt, Math.cos(aa) * 1.12)); hi.push(this.pr(Math.sin(aa) * (1.20 + 0.42 * tt * tt) * wd, this.F.yy(-1.10) - 0.52 * (1 - Math.pow(Math.abs(tt), 1.4)), Math.cos(aa) * 1.26)); bk.push(this.pr(Math.sin(aa) * (1.05 + 0.5 * tt * tt) * wd, this.F.yy(-1.12) - 0.62 * (1 - Math.pow(Math.abs(tt), 2)), -Math.cos(aa) * 0.9)); }
          fill(c, bk.concat(rev(lo)), hr[1], 1, 1); fill(c, hi.concat(rev(lo)), hr[3], 1, 1); var h0 = lx < 0 ? 1 : 8; fill(c, hi.slice(h0, h0 + 8).concat(rev(lo.slice(h0, h0 + 8))), hr[5], 0.9, 1); fill(c, hi.slice(h0 + 1, h0 + 5).concat(rev(lo.slice(h0 + 1, h0 + 5))), hr[6], 0.6, 1); stroke(c, hi, 0.055 * s, '#6a4420', 1, 0.05, 0.05); stroke(c, shift(hi, 0, -0.012 * s), 0.026 * s, '#d9a94a', 1, 0.1, 0.1); stroke(c, lo, 0.03 * s, hr[0], 0.9, 0.1, 0.1);
          if (!this.lod) for (i = 0; i < 26; i++) { var u1 = hash(i * 3.3) * 14 + 1, j1 = Math.floor(u1), q1 = lerp(0.1, 0.8, hash(i * 7.7)), p1 = [lerp(lo[j1][0], hi[j1][0], q1), lerp(lo[j1][1], hi[j1][1], q1)], p3 = [lerp(lo[j1 + 1][0], hi[j1 + 1][0], q1), lerp(lo[j1 + 1][1], hi[j1 + 1][1], q1)]; stroke(c, [p1, [(p1[0] + p3[0]) / 2, (p1[1] + p3[1]) / 2], p3], 0.03 * s, hr[hash(i) < 0.5 ? 2 : 7], 0.5, 0.2, 0.4); }
        }
      }
      if (h === 'bandana' || h === 'headscarf') [[-0.9, -0.70, 1.4, -1.05], [-1.1, -0.85, 0.9, -1.25], [-0.4, -0.62, 1.7, -0.62]].forEach(function (q) { seam(q[0], q[1], q[2], q[3], 0.11, 0.028, rm[1], 0.6); seam(q[0], q[1] - 0.04, q[2], q[3] - 0.05, 0.11, 0.020, rm[8], 0.55); });
      if (h === 'beanie') this.band(c, K(-0.78), K(-0.50), 0.15, ramp(mix(col, '#ffffff', 0.12)));
      if (h === 'miner') { this.band(c, K(-0.74), K(-0.62), 0.15, ramp('#4a3226')); this.brim(c, 1.24, -0.62, rm, false, 0.03); var lp = this.pr(0, -0.95, 1.18), lz = Math.max(0.3, lp[2] / 1.2); if (lp[2] > 0.1) { fill(c, ell(lp[0], lp[1], 0.17 * s * lz, 0.17 * s), '#3a3034'); fill(c, ell(lp[0], lp[1], 0.12 * s * lz, 0.12 * s), '#ffe9a0'); } }
      if (h === 'straw') { if (!this.lod) for (i = 0; i < 24; i++) seam(-1.5 + i * 0.12, -1.3 + hash(i) * 0.1, -1.4 + i * 0.12, -0.8, 0.2, 0.010, i % 2 ? rm[2] : rm[8], 0.5); this.band(c, K(-0.78), K(-0.64), 0.17, ramp(ac)); this.brim(c, 1.95, -0.62, rm, false, 0.10); }
      if (h === 'knight') { if (d.steel) this.steelF(c, 0); seam(0, -1.4, 0, -0.62, 0.115, 0.05, rm[8], 0.9); seam(-1.0, -0.62, 1.0, -0.62, 0.115, 0.04, rm[1], 0.9); [-1, 1].forEach(function (k) { for (var z = 0; z < 5; z++) { var q = self.skl([[k * 1.12, -0.55 + z * 0.30]], 0.12)[0]; if (q[2] > 0.1) fill(c, ell(q[0], q[1], 0.03 * s, 0.03 * s), rm[8]); } }); }
      if (h === 'hood') [-1, 1].forEach(function (k) { seam(k * 1.35, -1.1, k * 1.2, 1.0, 0.21, 0.035, rm[1], 0.7); seam(k * 1.6, -1.1, k * 1.5, 1.0, 0.21, 0.03, rm[7], 0.5); });
    }
  };
  // ------------------------------------------------ the knight's visor: a pointed plate that swings from the brow over the face
  var STEEL = ramp('#171c2b', { light: '#465574', mid: '#15162a', deep: '#05050b' });
  function hull2(p) { return hull(p); }
  Head.prototype.steelF = function (c, k) {                                          // a narrow warm edge light and scratches on black steel
    var t = this.rt, i, l = this.lx, m = this.m1, s = this.s; for (i = 0; i < NV; i++) t[i] = Math.min(this.NXs[i] * l - 0.925 + this.M.noise[i] * 0.05, m[i], 0.42 - this.N[i]); c.fillStyle = '#ffc07a'; c.globalAlpha = 0.95; c.beginPath(); if (outline(c, this.S, t, null, 0)) c.fill(); c.globalAlpha = 1;
    if (this.lod < 2) for (i = 0; i < 13; i++) { var a = (hash(i * 5.3 + k) * 2 - 1) * 1.5, y = k ? lerp(-0.45, 0.85, hash(i * 2.7 + 3)) * this.vz - 0.9 * (1 - this.vz) : lerp(-1.25, -0.72, hash(i * 2.7)), d = (hash(i * 9.1) - 0.3) * 0.22, p = seen(this.skl([[a, y], [a + 0.08, y + d * 0.5], [a + 0.17, y + d]], k ? 0.24 : 0.12), 0.1); if (p.length > 2) stroke(c, p, 0.013 * s, i % 4 ? '#8b9cbb' : '#e0a874', 0.7, 0.3, 0.5); }
  };
  Head.prototype.visorF = function (c) {
    if (this.d.hat !== 'knight') return; var v = this.vz, s = this.s, self = this, lx = this.lx, rm = this.d.steel ? STEEL : ramp(this.d.visorCol || '#3a3e49', { light: '#ffe2b0' }), hi = this.d.steel ? '#d79a62' : rm[9], i, k, top = lerp(-1.22, -0.68, v), bot = lerp(-0.70, 1.20, v);
    function off(a, y) { var u = (y - top) / (bot - top); return 0.17 + (0.08 + 0.26 * v) * Math.exp(-a * a / 0.10) * Math.max(0, Math.sin(cl(u, 0, 1) * PI)); }
    function at(ph, y) { return self.skl([[ph, y]], off(Math.abs(Math.sin(ph)), y))[0]; }
    this.shell(c, off, function (a, y, f) { return Math.min(y - top + 0.10 * a * a * v, bot - 0.22 * a * a * v - y, (f - 0.10) * 0.8) * 1.5; }, rm, { edge: '#07060c', ew: 0.030 * s }); if (this.d.steel) this.steelF(c, 1);
    function rim(y, d) { var p = []; for (var z = -8; z <= 8; z++) { var a = z / 8 * 1.35, sa = Math.abs(Math.sin(a)); p.push(at(a, y + d * sa * sa)); } return seen(p, 0.05); }
    [[rim(top + 0.05, -0.08 * v), 0], [rim(bot - 0.06, -0.20 * v), 1]].forEach(function (q) { if (q[0].length < 3) return; stroke(c, q[0], 0.045 * s, rm[1], 0.9, 0.1, 0.1); stroke(c, shift(q[0], 0, -0.02 * s), 0.014 * s, hi, 0.8, 0.3, 0.3); });
    var rg = []; for (i = 0; i <= 8; i++) rg.push(at(0, lerp(top + 0.06, bot - 0.08, i / 8))); stroke(c, rg, 0.020 * s, hi, 0.85, 0.2, 0.3); stroke(c, shift(rg, -lx * 0.03 * s, 0), 0.030 * s, rm[1], 0.6, 0.2, 0.3);
    for (k = -1; k <= 1; k += 2) {
      var ys = lerp(-0.98, -0.02, v), h = lerp(0.03, 0.075, v), U = [], D = [], tilt = 0.05 * v; for (i = 0; i <= 7; i++) { var a = k * lerp(0.13, 0.95, i / 7), w = Math.sin(Math.min(1, (i + 0.6) / 7) * PI * 0.62); U.push(at(a, ys - h * w - tilt * i / 7)); D.push(at(a, ys + h * w - tilt * i / 7)); }
      if (U[2][2] > 0.05) {
        fill(c, U.concat(rev(D)), '#0b0710', 1, 1); stroke(c, D, 0.020 * s, rm[8], 0.85, 0.2, 0.3); stroke(c, shift(U, 0, -0.012 * s), 0.018 * s, rm[1], 0.9, 0.2, 0.2);
        if (v > 0.75) {                                                           // the eyes in the dark: iris and one hard light, they look and blink
          var gz = cl((this.gx + (this.hq && this.hq.g ? this.hq.g[0] * this.hk * this.dir : 0)) * 0.10, -0.12, 0.12), lid = cl(this.m('lid', k) * (this.bl > 0 && !this.still ? 0.1 : 1), 0.1, 1.2), e = at(k * 0.44 + gz, ys - 0.015), r = 0.062 * s, al = (v - 0.75) * 4, hh = r * Math.min(1, 0.25 + 0.65 * lid), col = this.d.glow || '#ffb54a';
          c.save(); c.beginPath(); shape(c, U.concat(rev(D)), 1); c.clip(); fill(c, ell(e[0], e[1], r * 2.4, r * 1.5), mix('#0b0710', col, 0.30), 0.55 * al); fill(c, [[e[0] - r * 1.5, e[1]], [e[0] - r * 0.4, e[1] - hh], [e[0] + r * 0.6, e[1] - hh * 0.9], [e[0] + r * 1.5, e[1] + 0.01 * s], [e[0], e[1] + hh]], col, al, 1); fill(c, ell(e[0] + lx * r * 0.25, e[1] - hh * 0.2, r * 0.42, hh * 0.5), '#fff6d8', al); c.restore();
        }
      }
      if (v > 0.4) for (i = 0; i < 9; i++) { var b = at(k * (0.24 + (i % 3) * 0.17), lerp(0.42, 0.80, (i / 3 | 0) / 2) + (i % 3) * -0.03); if (b[2] < 0.1) continue; fill(c, ell(b[0], b[1], 0.024 * s, 0.032 * s), '#0f0a14', v); fill(c, ell(b[0] - lx * 0.012 * s, b[1] + 0.022 * s, 0.012 * s, 0.010 * s), rm[8], 0.7 * v); }
      var pv = self.skl([[k * 1.30, -0.50]], 0.20)[0]; if (pv[2] > -0.1) { fill(c, ell(pv[0], pv[1], 0.105 * s, 0.105 * s), rm[1]); fill(c, ell(pv[0] + lx * 0.012 * s, pv[1] - 0.012 * s, 0.08 * s, 0.08 * s), rm[5]); fill(c, ell(pv[0] + lx * 0.03 * s, pv[1] - 0.03 * s, 0.032 * s, 0.032 * s), rm[9]); }
    }
  };
  // ------------------------------------------------ glasses and goggles: rings in space
  Head.prototype.lens = function (sd, cx, cy, R, wrap, o) {
    var self = this, z0 = surf(this.F, sd * cx, cl(cy, -1.0, 0.4)) + o.dz, n = 22, i, out = [], inn = [], cz = this.F.yy(cy), ck = Math.cos(wrap), sk = Math.sin(wrap), tl = o.tl || 0; function P(a, r) { var u = Math.cos(a) * r * (o.wx || 1), v = Math.sin(a) * r; return self.pr(sd * cx + u * ck, cz + v, z0 - sd * u * sk + v * tl); }
    for (i = 0; i < n; i++) { var a = i / n * TAU; out.push(P(a, R)); inn.push(P(a, R - (o.rw || 0.03))); } return { out: out, inn: inn, P: P, face: this.R[8] * ck + this.R[6] * sd * sk };
  };
  Head.prototype.glasses = function (c, sd) {
    var g = this.d.glasses, s = this.s, self = this, F = this.F, lx = this.lx, i; if (!g || g === 'none' || g === 'goggles' || ((g === 'monocle' || g === 'patch') && sd < 0)) return;
    if (g === 'patch') { var b = this.M; if (this.fcg(b.bind(0.4, 0)) > 0.02) { var p = [[0.16, -0.10], [0.36, -0.17], [0.60, -0.10], [0.62, 0.05], [0.46, 0.20], [0.28, 0.18], [0.15, 0.06]].map(function (q) { return self.at(b.bind(q[0], q[1])); }); fill(c, p, '#241820', 1, 1); fill(c, p.slice(0, 4), '#5a4448', 0.7, 1); } var st = function (d) { return function (ph) { return d + (Math.abs(ph) < 1.8 ? 0.30 * Math.sin(ph) : 0.2 * (ph < 0 ? -1 : 1)); }; }; this.band(c, st(-0.38), st(-0.33), 0.03, ramp('#3a2830')); return; }
    var ov = this.d.glassCol ? 1 : 0, gl = { rw: 0.035, dz: 0.16, wx: ov ? 1.22 : 1 }, L = function (q) { return self.lens(q, F.eyeX + ov * 0.03, F.eyeY + 0.03, ov ? 0.25 : 0.29, 0.20, gl); }, l = L(sd), dark = g === 'dark', met = ramp(dark ? '#3a2c30' : this.d.glassCol || '#a87a3c', { light: '#fff4c8' }), hl = []; if (l.face < 0.03) return;
    fill(c, l.inn, dark ? '#1c1a28' : '#cfe8e4', dark ? 0.88 : 0.13); fill(c, [l.P(3.5, 0.24), l.P(4.3, 0.24), l.P(1.2, 0.05), l.P(2.4, 0.2)], '#ffffff', dark ? 0.16 : 0.12, 1); c.lineJoin = 'round'; c.strokeStyle = met[0]; var gk = this.d.glassCol ? 1.7 : 1; c.lineWidth = 0.050 * gk * s; c.beginPath(); shape(c, l.out); c.stroke(); c.strokeStyle = met[4]; c.lineWidth = 0.030 * gk * s; c.stroke(); for (i = 0; i < 5; i++) hl.push(l.P((lx < 0 ? 3.5 : 4.9) + i * 0.24, 0.29)); stroke(c, hl, 0.018 * s, met[9], 0.95, 0.4, 0.4);
    if (g === 'monocle') { var ch = l.P(1.2, 0.29); stroke(c, [ch, [ch[0] + 0.12 * s, ch[1] + 0.5 * s], [ch[0] + 0.05 * s, ch[1] + 1.0 * s], [ch[0] + 0.2 * s, ch[1] + 1.4 * s]], 0.014 * s, met[6], 0.9, 0.05, 0.1); return; }
    if (this.R[6] * sd > -0.25) { var e0 = l.P(sd > 0 ? 0 : PI, 0.29), e1 = this.pr(sd * 1.0, F.eyeY - 0.02, -0.15); stroke(c, [e0, [(e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2 - 0.01 * s], e1], 0.04 * s, met[1], 1, 0.05, 0.05); } if (sd !== this.dir) stroke(c, [L(-1).P(0, 0.29), this.pr(0, F.eyeY - 0.06, 1.14), L(1).P(PI, 0.29)], 0.034 * s, met[3], 1, 0.05, 0.05);
  };
  Head.prototype.gogg = function (c) {
    if (this.d.glasses !== 'goggles' || this.gog < -0.5) return; var s = this.s, g = cl(this.gog, 0, 1), self = this, F = this.F, lx = this.lx, up = this.d.hat && this.d.hat !== 'none' ? 0.12 : 0.05, rim = ramp(this.d.ghost ? '#6f9a94' : '#8a6a42', { light: '#ffe9b0' }), R = 0.315, r2 = R - 0.075, i;
    var y = lerp(-0.80, F.eyeY + 0.01, g) + (this.gog < 0 ? -this.gog * 2.2 : 0) + this.lag * 0.05, dz = lerp(up + 0.09, 0.13, g), tl = lerp(0.52, 0, g), sl = function (d) { return function (ph) { return y + d + (Math.abs(ph) > 1.2 ? 0.10 : 0); }; }; this.band(c, sl(-0.09), sl(0.08), up + 0.03, ramp('#4a3028'));
    [this.dir, -this.dir].forEach(function (sd) {
      var l = self.lens(sd, 0.385, y, R, 0.34, { rw: 0.075, dz: dz, tl: tl, wx: 1.06 }), P = l.P, ho = []; if (l.face < 0.02) return; fill(c, shift(l.out, -self.R[2] * 0.10 * s, 0.035 * s), '#22141a'); fill(c, l.out, rim[2]); for (i = 0; i < 8; i++) ho.push(P((lx < 0 ? 2.7 : 4.0) + i * 0.30, R - 0.02)); stroke(c, ho, 0.055 * s, rim[7], 1, 0.4, 0.4); fill(c, l.inn, '#16202a');
      c.save(); c.beginPath(); shape(c, l.inn); c.clip(); fill(c, [P(0.2, r2 * 1.2), P(1.3, r2 * 1.2), P(2.6, r2 * 1.2), P(2.9, r2 * 0.3), P(0.4, r2 * 0.1)], '#b0623a', 0.75, 1); fill(c, [P(0.5, r2 * 1.2), P(1.4, r2 * 1.2), P(2.3, r2 * 1.2), P(1.6, r2 * 0.5)], '#e8a452', 0.8, 1); fill(c, [P(3.3, r2 * 1.2), P(4.5, r2 * 1.2), P(5.9, r2 * 1.2), P(5.5, r2 * 0.3), P(3.6, r2 * 0.3)], '#3f7f8a', 0.85, 1); fill(c, [P(3.5, r2 * 0.95), P(4.2, r2 * 0.95), P(4.5, r2 * 0.2), P(3.2, r2 * 0.35)], '#eaf6ee', 0.75, 1); stroke(c, [P(5.2, r2 * 0.8), P(5.8, r2 * 0.2), P(0.6, r2 * 0.7)], 0.012 * s, '#cfe0dc', 0.5); c.restore();
      c.strokeStyle = '#1c1016'; c.lineWidth = 0.018 * s; c.beginPath(); shape(c, l.inn); c.stroke(); if (!self.lod) for (i = 0; i < 6; i++) { var b = P(i / 6 * TAU + 0.4, R - 0.036); fill(c, ell(b[0], b[1], 0.013 * s, 0.013 * s), rim[9], 0.8); }
    });
    var zz = surf(F, 0, cl(y, -1, 0)) + dz + 0.05, a = this.pr(-0.07, y, zz), b = this.pr(0.07, y, zz); stroke(c, [a, [(a[0] + b[0]) / 2, a[1] - 0.02 * s], b], 0.075 * s, rim[3], 1, 0.02, 0.02);
  };
  // ------------------------------------------------ small things: headband, pencil in the hair, hoop in the ear
  Head.prototype.trim = function (c) {
    var d = this.d, s = this.s, e, k = -this.dir; if (d.headband) { this.band(c, function (p) { return -1.00 - 0.12 * Math.cos(p); }, function (p) { return -0.74 - 0.10 * Math.cos(p); }, 0.17, ramp(typeof d.headband === 'string' ? d.headband : '#2f8f8c')); }
    if (d.hoop) { e = this.pr(k * 0.98 * this.F.wide, 0.66, -0.12); if (this.R[6] * k * 0.92 + this.R[8] * 0.40 > 0.02) { var r = ramp(typeof d.hoop === 'string' ? d.hoop : '#d9a43a', { light: '#fff4c8' }), x = e[0], y = e[1] + 0.13 * s; c.lineWidth = 0.045 * s; c.strokeStyle = r[3]; c.beginPath(); shape(c, ell(x, y, 0.10 * s, 0.13 * s)); c.stroke(); stroke(c, [[x - 0.09 * s, y - 0.04 * s], [x - 0.08 * s, y + 0.06 * s], [x, y + 0.13 * s]], 0.03 * s, r[9], 1, 0.3, 0.4); } }
    if (d.pencil) {                                                                // a real pencil: body, light side, sharpened tip
      var x0 = this.F.wide * (/curly/.test(d.hairStyle || '') ? 1.16 : 1.10), up = d.flatCap ? 0 : 1, a = this.pr(k * (x0 + 0.10), up ? -0.40 : 0.02, -0.62), b = this.pr(k * (x0 - 0.02), up ? 0.10 : -0.16, 0.50), w = 0.050 * s, dx = b[0] - a[0], dy = b[1] - a[1], le = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / le, uy = dy / le, nx = -uy * w, ny = ux * w, tp = 0.15 * s; if (ny > 0) { nx = -nx; ny = -ny; } if (this.R[6] * k * 0.92 + this.R[8] * 0.40 < 0.02) return; e = ramp(typeof d.pencil === 'string' ? d.pencil : '#e2a32c');
      var e1 = [b[0] - ux * tp, b[1] - uy * tp]; fill(c, [[a[0] + nx, a[1] + ny], [e1[0] + nx, e1[1] + ny], [e1[0] - nx, e1[1] - ny], [a[0] - nx, a[1] - ny]], e[3], 1, 1); fill(c, [[a[0] + nx, a[1] + ny], [e1[0] + nx, e1[1] + ny], e1, a], e[6], 1, 1); fill(c, [[e1[0] + nx, e1[1] + ny], b, [e1[0] - nx, e1[1] - ny]], '#d8b078', 1, 1); fill(c, [[b[0] - ux * tp * 0.4 + nx * 0.4, b[1] - uy * tp * 0.4 + ny * 0.4], b, [b[0] - ux * tp * 0.4 - nx * 0.4, b[1] - uy * tp * 0.4 - ny * 0.4]], '#2a1a20', 1, 1);
    }
  };
  // ------------------------------------------------ beards
  Head.prototype.beardMask = function () { var m = this.bm = new Float32Array(NV), XY = this.M.XY, fr = this.M.front, i; for (i = 0; i < NV; i++) { var x = Math.abs(XY[i * 2]), y = XY[i * 2 + 1], l = lerp(0.98, 0.60, sm(0.18, 0.42, x)); if (num(this.d.beardLen, 1) < 1) l = lerp(lerp(0.99, 0.90, sm(0.18, 0.42, x)), 0.30, sm(0.60, 0.98, x + (fr[i] < 0.35 ? 0.10 : 0))); else l = lerp(l, 0.12, sm(0.60, 0.90, x + (fr[i] < 0.35 ? 0.15 : 0))); m[i] = fr[i] < -0.25 ? -1 : (y - l) * 1.4 + this.M.noise[i] * 0.10; } return m; };
  Head.prototype.beardF = function (c, ms) {                                        // ms = only the moustache: it belongs to the living parts and acts
    var b = this.d.beard, s = this.s, self = this, i, F = this.F, rh = this.rh, q = this.stub, col = mix(this.hairC, '#2a1a24', 0.35); if (!b || b === 'none' || (ms && b === 'stubble')) return; if (!ms && b === 'full') { for (i = 0; i < NV; i++) this.hl[i] = this.L[i] * 0.85 + this.M.noise[i] * 0.2; this.planes(c, this, this.hl, rh, { mask: this.bm || this.beardMask() }); }
    if (!ms && this.lod < 2) for (i = 0; i < q.length; i += this.lod ? 2 : 1) if (this.fcg(q[i][0]) > 0.12) stroke(c, [this.at(q[i][0]), this.at(q[i][1])], 0.009 * s, q[i][2] < 0.25 ? rh[7] : col, b === 'stubble' ? 0.55 : 0.4, 0.1, 0.8); if (b === 'stubble') return;
    if (!this.bd) {
      var r = rng(this.seed + 77), B = this.bd = [], u, a, x, y, add = function (x, y, dx, dy, w, z) { B.push({ b: self.M.bind(x, y), x: dx, y: dy, w: w, r: r(), r2: r(), z: z }); };
      if (b === 'full') for (i = 0; i < 120; i++) { u = r() * 2 - 1; a = Math.abs(u); var row = i / 120; x = u * lerp(0.86, 0.40, row); y = lerp(0.60 + 0.12 * (1 - a), 1.16, row) - (a > 0.75 ? (a - 0.75) * (1 - row) : 0); if (Math.abs(x) < 0.34 && y < 0.95) y = 0.97 + r() * 0.1; if (Math.abs(x) > T_W(y) * F.w(y) * 0.97) x *= 0.9; var bl = num(this.d.beardLen, 1); if (bl < 1) y = Math.max(y, lerp(1.04, 0.55, sm(0.30, 0.85, a))); add(x, y, u * 0.10, (0.26 + 0.28 * row * (1 - a * 0.4) + r() * 0.12) * (bl < 1 ? (a > 0.45 ? 0.42 : bl + 0.25) : 1), (0.15 + r() * 0.05) * (bl < 1 ? 0.8 : 1), row); }
      if (b === 'goatee') for (i = 0; i < 20; i++) { u = r() * 2 - 1; add(u * 0.20, 0.97 + 0.18 * i / 20, -u * 0.06, 0.24 + 0.34 * (1 - Math.abs(u)) * i / 20, 0.10, 1); }
      for (i = 0; i < 26; i++) { var k = i % 2 ? 1 : -1, v = (i >> 1) / 12; add(k * (0.03 + 0.16 * v), 0.612 + 0.03 * v + r() * 0.03, k * (0.17 + 0.15 * v), 0.10 + 0.12 * v + r() * 0.04 + (b === 'full' ? 0.03 : 0), 0.135, 2); }
      if (this.d.bigMoustache) { this.bd = B = B.filter(function (h) { return h.z !== 2; }); for (i = 0; i < 46; i++) { k = i % 2 ? 1 : -1; v = 1 - (i >> 1) / 22; add(k * (0.02 + 0.30 * v), 0.605 + 0.075 * v * v + r() * 0.03, k * (0.05 + 0.13 * v), 0.115 + 0.145 * v * v + r() * 0.03, 0.115, 2); } }      // a brush: dense, short in the middle, so that the lower lip shows
      if (this.d.whiskers) { var wk = num(this.d.whiskers, 1); this.bd = B = B.filter(function (h) { return h.z !== 2; }); for (i = 0; i < (wk < 1 ? 10 : 18); i++) { k = i % 2 ? 1 : -1; v = (i >> 1) / (wk < 1 ? 4 : 8); add(k * (0.02 + 0.12 * v), 0.60 + r() * 0.03, k * (0.14 + 0.62 * v + r() * 0.08) * wk, wk < 1 ? 0.13 - 0.17 * v : 0.40 - 0.18 * v + r() * 0.08, (0.12 + r() * 0.04) * (wk < 1 ? 0.72 : 1), 2); } }
    }
    var w0 = this.cw, big = this.d.bigMoustache ? 1.5 : 1, lift = { L: 0, R: 0 }, cy = Math.cos(this.yaw), trm = this.quiv + (this.still || !/guilt|worried|scared|sly|sad/.test(this.expr) ? 0 : Math.sin(this.t * 29) * 0.35 * Math.max(0, Math.sin(this.t * 1.7))); ['L', 'R'].forEach(function (z) { lift[z] = (0.15 * w0['lcUp' + z] + 0.05 * w0['ckUp' + z] + 0.11 * Math.max(0, w0['upUp' + z]) + 0.05 * w0['noWr' + z] - 0.115 * w0['lcDn' + z] - 0.03 * w0['brIn' + z]) * big; });
    this.bd.forEach(function (h) { var mo = h.z === 2; if (mo !== !!ms || self.fcg(h.b) < (mo ? 0.10 : -0.02) || (mo && Math.abs(self.yaw) > 0.95 && h.x * self.dir > 0)) return; var ms1 = mo, a = self.at(h.b), li0 = mo ? lift[h.x < 0 ? 'L' : 'R'] * Math.pow(Math.min(1, Math.abs(h.x) * 3), 1.7) + trm * 0.022 * (h.r - 0.2) : 0, e = [a[0] + h.x * cy * s + (ms1 ? 0 : self.lag * 0.12 * s), a[1] + (h.y - li0) * s], m = [(a[0] + e[0]) / 2 + h.x * 0.35 * s * (ms1 ? 1 : 0.6), (a[1] + e[1]) / 2 - (ms1 ? (0.035 - li0 * 0.10) * s : 0)], li = cl(Math.round(4.2 + self.lx * (a[0] / s) * 1.6 - h.z * 0.2 + (h.r - 0.5) * 2.4), 1, 7), w = h.w * s; stroke(c, [a, m, e], w, rh[cl(li - 2, 0, 9)], 1, 0.25, 0.8); if (self.lod > 1) return; stroke(c, [[a[0], a[1] - w * 0.1], [m[0] + self.lx * w * 0.1, m[1] - w * 0.08], e], w * 0.62, rh[li], 1, 0.3, 0.8); if (h.r2 > 0.4 && !self.lod) stroke(c, [a, [m[0] + self.lx * w * 0.2, m[1]], [lerp(m[0], e[0], 0.7), lerp(m[1], e[1], 0.7)]], w * 0.18, rh[cl(li + 2, 0, 9)], 0.85, 0.4, 0.7); });
  };
  // =================================================================== special heads: cat, mouse, radio — other bodies, the same muscles and the same timing
  function Spec(cast, kind) {
    var d = {}, k; for (k in cast) if (cast[k] != null) d[k] = cast[k]; this.d = d; this.kind = kind; this.rider = false; this.seed = sid(d.id || kind); this.F = { child: 0, old: 0, fem: false };
    this.skin = d.skin || (kind === 'radio' ? '#8a4a2a' : kind === 'mouse' ? '#8f8078' : d.top || '#d98a3d'); this.acc = d.accent || (kind === 'radio' ? '#f0d9a4' : '#fff1da'); this.rs = ramp(this.skin); this.ra = ramp(this.acc); this.ink = mix(this.skin, '#1c0c1a', 0.88); this.iris = d.iris || (kind === 'cat' ? '#b9b23c' : kind === 'mouse' ? '#4a3026' : '#ffc45a');
    this.born(); this.set('neutral', { hard: 1 });
  }
  Spec.prototype = Object.create(Head.prototype); Spec.prototype.constructor = Spec;
  Spec.prototype.pose = function () { };
  Spec.prototype.move = function (o, s, still) {
    var self = this, t = this.t, q = exOf(this.expr), V = this.vis, cw = this.cw = {}, hd = this.hd, ln = 0; MN.forEach(function (m) { cw[m + 'L'] = self.v[m + 'L'] || 0; cw[m + 'R'] = self.v[m + 'R'] || 0; });
    if (!still && q.laugh) ln = Math.pow(Math.max(0, Math.sin(t * 13)), 1.5); this.burst = ln; this.sob = 0; this.quiv = this.expr === 'cry' && !still ? Math.sin(t * 31) * this.k : 0; ['L', 'R'].forEach(function (sd) { cw['jaw' + sd] = cl(cw['jaw' + sd] + V[0] * 0.55 + ln * 0.1, 0, 1.15); });
    var yaw = num(o.turn, 0.5) * (o.flip ? -1 : 1), dir = yaw < -0.02 ? -1 : 1, pt = num(o.pitch, 0) + hd.pt - ln * 0.05, dy; yaw = cl(yaw * 0.88 + hd.tn * dir + this.tx * 0.05, -1.3, 1.3); this.dir = dir; this.yaw = yaw; this.pt = pt; if (!still) { dy = yaw - this.lastYaw; if (Math.abs(dy) < 0.6) this.lagV -= dy * 14; } this.lastYaw = yaw;
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pt), sp = Math.sin(pt); this.R = [cy, -sp * sy, cp * sy, 0, cp, sp, -sy, -sp * cy, cp * cy];
  };
  // one eye: a disc in space with real lids; the slant comes from the brow muscles
  Spec.prototype.eyeS = function (c, sd, x, y, z, rx, ry, st) {
    var s = this.s, q = sd < 0 ? 'L' : 'R', w = this.cw, self = this, n = 12, i, u, bl = this.bl > 0 && !this.still ? Math.sin(Math.min(1, this.bl / 0.18) * PI * 0.5) : 0, lid = cl(this.m('lid', sd) * (1 - bl), 0, 1.5), low = this.m('low', sd), dn = Math.max(0, w['brDn' + q]), up = Math.max(0, w['brIn' + q]), sl = dn * 0.55 - up * 0.50, U = [], D = [], ck = 0.9, sk = st.wrap || 0.35;
    function P(a, b) { return self.pr(sd * x + a * rx * ck, y + b * ry, z - sd * a * rx * sk); } var fc = this.R[8] * ck + this.R[6] * sd * sk; if (fc < 0.05) return null;
    for (i = 0; i <= n; i++) { u = i / n * 2 - 1; var pk = Math.sqrt(1 - u * u * 0.96), o = u * sd, eu = -pk * cl(lid * 0.92, 0.0, 1.25) + sl * (0.5 - o * 0.6) * pk * Math.min(1, lid), ed = pk * (1 - 0.72 * cl(low, -0.2, 1.1)); if (lid < 0.1) ed = Math.min(ed, 0.35 * pk * (low > 0.6 ? -0.4 : 1)); if (eu > ed - 0.04) eu = ed - 0.04; U.push(P(u, eu)); D.push(P(u, ed)); }
    fill(c, shift(ell(0, 0, 1, 1).map(function (e) { return P(e[0] * 1.16, e[1] * 1.16); }), 0, 0), st.socket, 1);
    if (lid > 0.08) {
      c.save(); c.beginPath(); shape(c, U.concat(rev(D)), 1); c.clip(); c.fillStyle = st.white; c.fillRect(-s * 1.6, -s * 1.6, s * 3.2, s * 3.4); var g = this.hq && this.hq.g ? this.hq.g : [0, 0], gx = cl(this.gx + g[0] * this.hk * this.dir, -1, 1) * 0.38, gy = cl(this.gy + g[1] * this.hk, -1, 1) * 0.35, ir = st.ir, pu = 1 + this.m('pup', sd) * 0.8, disc = function (a, b) { return ell(0, 0, 1, 1).map(function (e) { return P(gx + e[0] * a, gy + e[1] * b); }); };
      fill(c, disc(ir, ir * rx / ry), mix(this.iris, '#180c14', 0.6)); fill(c, disc(ir * 0.88, ir * 0.88 * rx / ry), this.iris); fill(c, disc(ir * 0.7, ir * 0.4).map(function (p) { return [p[0], p[1] + ry * 0.25 * s]; }), mix(this.iris, '#fff2c0', 0.5), 0.7); fill(c, disc(ir * cl(st.slit * pu, 0.10, 0.7), ir * 0.72 * rx / ry * cl(0.6 + 0.4 * pu, 0.6, 1.1)), '#140a12');
      var sh = U.map(function (p) { return [p[0], p[1] + ry * 0.28 * s]; }); fill(c, U.concat(rev(sh)), '#2a1430', 0.45, 1); var h = P(gx + 0.2 * this.lx, gy - 0.34), r = rx * 0.12 * s; fill(c, [[h[0] - r, h[1] - r], [h[0] + r, h[1] - r * 1.1], [h[0] + r * 0.9, h[1] + r], [h[0] - r, h[1] + r * 0.9]], '#fffaf0', 1, 1);
      if (this.m('wet', sd) > 0.05) { var wl = D.map(function (p, j) { return [p[0], p[1] - 0.03 * s * Math.sin(j / n * PI)]; }); fill(c, D.concat(rev(wl)), '#e8f4f4', 0.85, 1); } c.restore();
    }
    stroke(c, U, 0.045 * s, this.ink, 1, 0.3, 0.2); stroke(c, D, 0.022 * s, this.ink, 0.9, 0.3, 0.3); return { U: U, D: D };
  };
  Spec.prototype.browS = function (c, sd, x, y, z, len, th, col) { var w = this.cw, q = sd < 0 ? 'L' : 'R', s = this.s, up = w['brIn' + q], ou = w['brOut' + q], dn = w['brDn' + q], a = this.pr(sd * (x - len - dn * 0.03), y - up * 0.13 + dn * 0.15, z + 0.05), m = this.pr(sd * x, y - 0.05 - ou * 0.10 - up * 0.04 + dn * 0.05, z + 0.03), b = this.pr(sd * (x + len), y + 0.02 - ou * 0.13 + dn * 0.01, z - 0.10); stroke(c, [a, m, b], th * s, col, 1, 0.10, 0.7); };
  Spec.prototype.dropS = function (c, e, sd) { if (this.cryT < 0.05 || !e) return; var s = this.s, a = e.D[7], q = this.still ? 0.6 : (this.cryT / 2.6 + (sd > 0 ? 0.4 : 0)) % 1, l = q * q * 0.75 * s, p = [[a[0], a[1]], [a[0] + sd * 0.03 * s, a[1] + l * 0.5], [a[0] + sd * 0.02 * s, a[1] + l]]; stroke(c, p, 0.05 * s, this.rs[2], 0.45, 0.1, 0.1); stroke(c, p, 0.018 * s, '#ffffff', 0.85, 0.5, 0.1); stroke(c, [[p[2][0], p[2][1] - 0.09 * s], p[2], [p[2][0], p[2][1] + 0.03 * s]], 0.06 * s, '#eaf6f6', 0.9, 0.8, 0.2); };
  Spec.prototype.furS = function (c, x, y, rx, ry, n, rm, a0, a1, dirX) { for (var i = 0; i < n; i++) { var a = lerp(a0, a1, hash(i * 3.7 + x)), r = 0.25 + 0.72 * hash(i * 1.9 + y), px = x + Math.cos(a) * rx * r, py = y + Math.sin(a) * ry * r, l = (0.10 + 0.12 * hash(i * 7.3)) * this.s, lit = cl(Math.round(4.6 + (px - x) / rx * this.lx * 2.2 - (py - y) / ry * 1.6 + (hash(i * 5.1) - 0.5) * 3), 0, 9); stroke(c, [[px, py], [px + (dirX || Math.cos(a)) * l * 0.5, py + l * 0.35], [px + (dirX || Math.cos(a)) * l * 0.8, py + l]], (0.014 + 0.022 * hash(i * 2.3)) * this.s, rm[lit], 0.7, 0.2, 0.8); } };
  // ---- helpers for the animals: outline of points in space, fur along an edge, planes that know whether we see them
  function hull(p) { p = p.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); function half(q) { var h = []; q.forEach(function (z) { while (h.length > 1) { var a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (z[1] - a[1]) - (b[1] - a[1]) * (z[0] - a[0]) > 0) break; h.pop(); } h.push(z); }); h.pop(); return h; } return half(p).concat(half(p.slice().reverse())); }
  Spec.prototype.tufts = function (c, poly, n, len, rm, o) {                         // pointed clumps that break the outline
    o = o || {}; var s = this.s, i, L = 0, seg = [], cx = 0, cy = 0, lx = this.lx, m = poly.length; for (i = 0; i < m; i++) { var a = poly[i], b = poly[(i + 1) % m], l = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])); seg.push(l); L += l; cx += a[0] / m; cy += a[1] / m; } if (this.lod > 1) n = Math.round(n / 2);
    for (i = 0; i < n; i++) { var t = (i + 0.6 * hash(i * 3.1 + n)) / n * L, k = 0; while (k < m - 1 && t > seg[k]) t -= seg[k++]; var p = poly[k], q = poly[(k + 1) % m], f = seg[k] ? t / seg[k] : 0, x = lerp(p[0], q[0], f), y = lerp(p[1], q[1], f), nx = x - cx, ny = y - cy, d = Math.sqrt(nx * nx + ny * ny) || 1; nx /= d; ny /= d; if (o.skip && o.skip(x, y)) continue; var w = len * s * (0.6 + 0.8 * hash(i * 7.7)), tx = nx * 0.75 - ny * 0.25 * (nx > 0 ? -1 : 1), ty = ny * 0.6 + 0.45, v = cl(Math.round(4.2 + nx * lx * 2.4 - ny * 1.7 + (hash(i * 2.9) - 0.5) * 2), 0, 9); stroke(c, [[x - nx * w * 0.9, y - ny * w * 0.9], [x + tx * w * 0.15, y + ty * w * 0.1], [x + tx * w * 0.85, y + ty * w * 0.85]], w * 0.62, rm[v], 1, 0.35, 0.9); if (!this.lod && hash(i) > 0.5) stroke(c, [[x - nx * w * 0.7, y - ny * w * 0.7], [x, y], [x + tx * w * 0.6, y + ty * w * 0.6]], w * 0.14, rm[cl(v + 2, 0, 9)], 0.8, 0.3, 0.8); }
  };
  Spec.prototype.face3 = function (c, sd, pts, col, al) { var self = this, p = pts.map(function (q) { return self.pr(sd * q[0], q[1], q[2]); }), a = 0, i; for (i = 0; i < p.length; i++) { var u = p[i], v = p[(i + 1) % p.length]; a += u[0] * v[1] - v[0] * u[1]; } if (a * sd < 0.004 * this.s * this.s) return; fill(c, p, col, al, 1); };
  // ---- cat and mouse
  Spec.prototype.animal = function (c) {
    var s = this.s, self = this, w = this.cw, ms = this.kind === 'mouse', r = this.rs, a = this.ra, k, i, P = function (x, y, z) { return self.pr(x, y, z); }, up = (w.lcUpL + w.lcUpR) / 2, dn = (w.lcDnL + w.lcDnR) / 2, jaw = (w.jawL + w.jawR) / 2, dir = this.dir, fear = cl((this.m('pale', 1) + w.brDnL * 0.7 + this.m('wet', 1) * 0.4), 0, 1), lift = cl((w.brOutL + w.brOutR) * 0.3, 0, 0.5), lx = this.lx, pink = ramp('#c98070', { light: '#ffd8b8' });
    function ear(sd) {
      var back = fear * 0.35, flick = self.lag * 0.25, li = sd * lx > 0 ? 1 : -1, p, inn, z;
      if (ms) { p = ell(0, 0, 1, 1).map(function (e) { return P(sd * (0.80 + e[0] * 0.50), -0.84 + e[1] * 0.56 + back * 0.4 + e[0] * 0.08, -0.25); }); inn = ell(0, 0, 1, 1).map(function (e) { return P(sd * (0.83 + e[0] * 0.36), -0.80 + e[1] * 0.42 + back * 0.4, -0.16); }); fill(c, p, r[3 + li], 1); self.tufts(c, p, 26, 0.11, r); fill(c, inn, pink[3 + li], 1); fill(c, inn.map(function (q) { return [lerp(q[0], inn[3][0], 0.45), lerp(q[1], inn[3][1], 0.40)]; }), pink[1], 0.75); for (z = 0; z < 4; z++) stroke(c, [P(sd * 0.68, -0.52 + back * 0.4, -0.12), P(sd * (0.70 + z * 0.09), -0.80 + back * 0.4, -0.14), P(sd * (0.62 + z * 0.17), -1.10 + z * 0.06 + back * 0.4, -0.16)], 0.022 * s, pink[z % 2 ? 6 : 1], 0.7, 0.2, 0.8); return; }
      p = [P(sd * 0.22, -0.72, 0.05), P(sd * (0.66 + back * 0.6 + flick), -1.46 + back * 0.75 - lift * 0.1, -0.12), P(sd * 0.82, -0.95 + back * 0.4, -0.2), P(sd * 0.98, -0.34, -0.2)]; inn = [P(sd * 0.40, -0.70, 0.06), P(sd * (0.67 + back * 0.55 + flick), -1.24 + back * 0.7, -0.05), P(sd * 0.88, -0.44, -0.08)]; fill(c, p, r[3 + li], 1, 1); fill(c, [p[0], p[1], P(sd * 0.40, -0.92, 0.05)], r[5 + li], 1, 1); fill(c, inn, pink[2 + li], 1, 1); fill(c, [inn[1], inn[2], P(sd * 0.66, -0.70, 0)], pink[1], 0.8, 1);
      for (z = 0; z < 8; z++) stroke(c, [P(sd * (0.34 + z * 0.075), -0.56, 0.08), P(sd * (0.44 + z * 0.055), -0.80, 0.05), P(sd * (0.50 + z * 0.045 + (z % 2) * 0.05), -0.98 - (z % 3) * 0.06, 0.02)], 0.055 * s, a[5 + (z % 3) + li], 0.95, 0.15, 0.9); for (z = 0; z < 3; z++) stroke(c, [p[1], [p[1][0] + sd * (z - 1) * 0.03 * s, p[1][1] - 0.08 * s], [p[1][0] + sd * (0.02 + z * 0.03) * s, p[1][1] - (0.16 - z * 0.03) * s]], 0.04 * s, r[2], 1, 0.4, 0.9);
    }
    var pts = ell(0, 0, 1, 1).map(function (e) { return ms ? P(e[0] * 0.84, -0.06 + e[1] * 0.74, 0) : P(e[0] * 0.95, -0.02 + e[1] * 0.82, 0.02); }); if (ms) { ell(0, 0, 1, 1).forEach(function (e) { pts.push(P(e[0] * 0.44, 0.22 + e[1] * 0.40, 0.95), P(e[0] * 0.17, 0.36 + e[1] * 0.15, 1.62)); }); } else pts.push(P(1.03, 0.34, 0.08), P(-1.03, 0.34, 0.08), P(0.34, 0.82, 0.5), P(-0.34, 0.82, 0.5));
    var H = hull(pts), tip = P(0, 0.36, 1.6); ear(dir); ear(-dir); this.tufts(c, H, ms ? 58 : 66, ms ? 0.13 : 0.16, r, ms ? { skip: function (x, y) { var d = (x - tip[0]) * (x - tip[0]) + (y - tip[1]) * (y - tip[1]); return d < 0.42 * 0.42 * s * s; } } : null); fill(c, H, r[2], 1, 1);
    [dir, -dir].forEach(function (sd) {
      var l = sd === lx ? 6 : 3, F3 = function (p, n, al) { self.face3(c, sd, p, r[cl(l + n, 0, 9)], al); };
      if (ms) { F3([[0, -0.78, 0.25], [0.46, -0.64, 0.2], [0.52, -0.34, 0.52], [0.20, -0.12, 1.0], [0, -0.16, 1.02]], 1); F3([[0.52, -0.34, 0.52], [0.46, -0.64, 0.2], [0.80, -0.30, 0.05], [0.82, 0.12, 0.05], [0.44, 0.20, 0.90], [0.20, -0.12, 1.0]], 0); F3([[0.44, 0.20, 0.90], [0.82, 0.12, 0.05], [0.66, 0.46, 0.05], [0.24, 0.58, 0.92]], -2); F3([[0, -0.16, 1.02], [0.20, -0.12, 1.0], [0.12, 0.22, 1.60], [0, 0.20, 1.66]], 2); F3([[0.20, -0.12, 1.0], [0.44, 0.20, 0.90], [0.17, 0.38, 1.58], [0.12, 0.22, 1.60]], 0); F3([[0.44, 0.20, 0.90], [0.24, 0.58, 0.92], [0.10, 0.50, 1.56], [0.17, 0.38, 1.58]], -2); F3([[0.30, -0.50, 0.42], [0.46, -0.58, 0.28], [0.50, -0.38, 0.50], [0.30, -0.28, 0.80]], 2, 0.8); }
      else { F3([[0, -0.84, 0.3], [0.52, -0.72, 0.25], [0.62, -0.42, 0.60], [0.24, -0.30, 0.92], [0, -0.35, 0.96]], 1); F3([[0.62, -0.42, 0.60], [0.52, -0.72, 0.25], [0.92, -0.28, 0.12], [1.0, 0.24, 0.10], [0.72, 0.28, 0.60], [0.68, 0, 0.70]], -1); F3([[0.20, 0.02, 1.0], [0.62, 0.10, 0.76], [0.72, 0.28, 0.60], [0.50, 0.55, 0.62], [0.28, 0.26, 0.96]], 1); F3([[0.72, 0.28, 0.60], [1.0, 0.24, 0.10], [0.80, 0.62, 0.12], [0.34, 0.80, 0.45], [0.50, 0.55, 0.62]], -2); F3([[0, -0.35, 0.96], [0.15, -0.30, 0.94], [0.17, 0.20, 1.10], [0, 0.18, 1.16]], 2); F3([[0.12, -0.76, 0.42], [0.42, -0.70, 0.36], [0.44, -0.50, 0.62], [0.16, -0.46, 0.82]], 2, 0.75); }
    });
    if (this.lod < 2) { c.save(); c.beginPath(); shape(c, H, 1); c.clip(); var o = this.pr(0, 0.05, 0.3); this.furS(c, o[0], o[1], 0.9 * s, 0.75 * s, this.lod ? 40 : 100, r, 0, TAU); c.restore(); }
    if (!ms) {
      for (i = -2; i <= 2; i++) stroke(c, [P(i * 0.13, -0.84, 0.35), P(i * 0.16, -0.62, 0.68), P(i * 0.10, -0.42 + Math.abs(i) * 0.03, 0.88)], (0.10 - Math.abs(i) * 0.012) * s, r[1], 0.9, 0.3, 0.8);
      for (k = -1; k <= 1; k += 2) { if (this.R[8] * 0.5 + this.R[6] * k * 0.86 < 0.02) continue; for (i = 0; i < 3; i++) stroke(c, [P(k * 0.97, -0.06 + i * 0.20, 0.0), P(k * 0.82, 0.02 + i * 0.17, 0.42), P(k * (0.60 + i * 0.03), 0.10 + i * 0.12, 0.68)], (0.095 - i * 0.012) * s, r[1], 0.85, 0.2, 0.9); for (i = 0; i < 9; i++) { var b0 = P(k * (0.94 - i * 0.055), 0.36 + i * 0.045, 0.14 + i * 0.03); stroke(c, [b0, [b0[0] + k * 0.08 * s, b0[1] + 0.12 * s], [b0[0] + k * (0.14 - i * 0.012) * s, b0[1] + (0.27 + 0.06 * hash(i)) * s]], 0.10 * s, a[cl((k === lx ? 6 : 3) + (i % 3) - 1, 0, 9)], 1, 0.3, 0.9); } }
    }
    var ey = {}, st = { socket: mix(r[1], '#1c0c1a', 0.4), white: ms ? '#2a1a18' : mix(this.iris, '#fff2c0', 0.55), ir: ms ? 0.9 : 0.66, slit: ms ? 0.5 : 0.30, wrap: ms ? 0.7 : 0.42 }; [dir, -dir].forEach(function (sd) { ey[sd] = ms ? self.eyeS(c, sd, 0.41, -0.16, 0.76, 0.165, 0.165, st) : self.eyeS(c, sd, 0.43, -0.10, 0.80, 0.245, 0.235, st); if (ms) self.browS(c, sd, 0.41, -0.42, 0.68, 0.20, 0.075, r[1]); else { self.browS(c, sd, 0.42, -0.46, 0.78, 0.24, 0.10, a[5]); self.browS(c, sd, 0.42, -0.475, 0.78, 0.20, 0.035, a[8]); } if (!ms && ey[sd]) stroke(c, [ey[sd].D[sd > 0 ? 0 : 12], P(sd * 0.20, 0.10, 1.0), P(sd * 0.18, 0.24, 1.06)], 0.05 * s, r[1], 0.7, 0.2, 0.8); });
    var mz = ms ? 1.62 : 1.06, my = ms ? 0.36 : 0.34, q0 = ms ? 0.60 : 1, ch = -0.05 * (w.ckUpL + w.ckUpR) * 0.5;
    function pad(sd) { var m = P(sd * 0.20 * q0, my + 0.10 * q0 + ch * 0.4, mz - 0.10), q = sd < 0 ? 'L' : 'R', z; m[1] -= w['upUp' + q] * 0.05 * s; for (z = 0; z < 5; z++) stroke(c, [[m[0] + sd * 0.10 * q0 * s, m[1]], [m[0] + sd * 0.24 * q0 * s, m[1] + (0.02 + z * 0.03) * s], [m[0] + sd * (0.33 - z * 0.04) * q0 * s, m[1] + (0.06 + z * 0.055) * q0 * s]], 0.09 * q0 * s, a[3 + (z % 2)], 1, 0.3, 0.9); fill(c, ell(m[0], m[1], 0.27 * q0 * s, 0.20 * q0 * s), a[3]); fill(c, ell(m[0] + lx * 0.03 * s, m[1] - 0.03 * s, 0.22 * q0 * s, 0.15 * q0 * s), a[5]); fill(c, ell(m[0] + lx * 0.07 * q0 * s, m[1] - 0.06 * q0 * s, 0.12 * q0 * s, 0.07 * q0 * s), a[8], 0.8); for (z = 0; z < 6; z++) fill(c, ell(m[0] + (hash(z) - 0.5) * 0.28 * q0 * s, m[1] + (hash(z + 9) - 0.5) * 0.16 * q0 * s, 0.012 * s, 0.012 * s), a[1], 0.8); }
    var chn = P(0, my + 0.36 * q0 + jaw * 0.26, mz - 0.22); fill(c, ell(chn[0], chn[1], 0.20 * q0 * s, 0.13 * s), a[3]); fill(c, ell(chn[0] + lx * 0.03 * s, chn[1] - 0.02 * s, 0.14 * q0 * s, 0.08 * s), a[5]); var c0 = P(0, my + 0.20 * q0, mz), op = jaw * 0.30 + Math.max(0, this.m('lwDn', 1)) * 0.04;
    if (op > 0.03) { fill(c, [[c0[0] - 0.21 * q0 * s, c0[1] + 0.02 * s], [c0[0], c0[1] - 0.03 * s], [c0[0] + 0.21 * q0 * s, c0[1] + 0.02 * s], [c0[0] + 0.13 * q0 * s, c0[1] + op * s], [c0[0], c0[1] + (op + 0.05) * s], [c0[0] - 0.13 * q0 * s, c0[1] + op * s]], '#2a0d18', 1); fill(c, ell(c0[0], c0[1] + op * 0.85 * s, 0.10 * q0 * s, op * 0.36 * s), '#b4525a'); }
    if (ms) for (k = -1; k <= 1; k += 2) { var tx = c0[0] + k * 0.036 * s; fill(c, [[tx - 0.036 * s, c0[1]], [tx + 0.036 * s, c0[1]], [tx + 0.030 * s, c0[1] + 0.19 * s], [tx - 0.030 * s, c0[1] + 0.18 * s]], k === lx ? '#ecc268' : '#c08a3c', 1, 1); }
    pad(dir); pad(-dir); if (!ms && (op > 0.05 || w.upUpL > 0.6)) for (k = -1; k <= 1; k += 2) { var f = [c0[0] + k * 0.12 * s, c0[1] + 0.05 * s]; fill(c, [[f[0] - 0.028 * s, f[1]], [f[0] + 0.028 * s, f[1]], [f[0], f[1] + 0.13 * s]], '#fff6e4', 1, 1); }
    var nz = P(0, my - (ms ? 0.05 : 0.10), mz + 0.06); stroke(c, [[nz[0], nz[1] + 0.05 * s], [c0[0], c0[1] - 0.04 * s], [c0[0], c0[1] + 0.02 * s]], 0.022 * s, this.ink, 0.9, 0.1, 0.1);
    for (k = -1; k <= 1; k += 2) { var q = k < 0 ? 'L' : 'R', v = w['lcUp' + q] - w['lcDn' + q], e1 = P(k * (0.33 + 0.06 * Math.abs(v)) * (ms ? 0.8 : 1), my + (0.23 - 0.17 * v) * (ms ? 0.8 : 1), mz - (ms ? 0.40 : 0.18)); stroke(c, [[c0[0], c0[1] + 0.02 * s], [lerp(c0[0], e1[0], 0.5), c0[1] + (0.07 + (v > 0 ? 0.03 : -0.06 * -v)) * s], e1], 0.032 * s, this.ink, 1, 0.2, 0.5); }
    if (ms) { fill(c, ell(nz[0], nz[1], 0.115 * s, 0.095 * s), pink[3]); fill(c, ell(nz[0] + lx * 0.02 * s, nz[1] - 0.02 * s, 0.080 * s, 0.060 * s), pink[5]); fill(c, ell(nz[0] + lx * 0.04 * s, nz[1] - 0.04 * s, 0.032 * s, 0.022 * s), pink[9]); for (k = -1; k <= 1; k += 2) fill(c, ell(nz[0] + k * 0.045 * s, nz[1] + 0.045 * s, 0.018 * s, 0.014 * s), '#2a1020'); }
    else { fill(c, [[nz[0] - 0.13 * s, nz[1] - 0.05 * s], [nz[0], nz[1] - 0.08 * s], [nz[0] + 0.13 * s, nz[1] - 0.05 * s], [nz[0] + 0.05 * s, nz[1] + 0.07 * s], [nz[0] - 0.05 * s, nz[1] + 0.07 * s]], '#a8504c', 1, 1); fill(c, [[nz[0], nz[1] - 0.07 * s], [nz[0] + lx * 0.11 * s, nz[1] - 0.045 * s], [nz[0] + lx * 0.03 * s, nz[1] + 0.01 * s]], '#e09a84', 0.9, 1); for (k = -1; k <= 1; k += 2) stroke(c, [[nz[0] + k * 0.035 * s, nz[1] + 0.02 * s], [nz[0] + k * 0.07 * s, nz[1] + 0.005 * s], [nz[0] + k * 0.09 * s, nz[1] - 0.02 * s]], 0.024 * s, '#2a1020', 0.9, 0.3, 0.6); }
    var wh = fear * 0.25 - up * 0.10 + dn * 0.18; for (k = -1; k <= 1; k += 2) for (i = 0; i < 5; i++) { var b = P(k * 0.27 * q0, my + (0.03 + i * 0.045) * q0, mz - 0.12), ln = 0.55 + 0.50 * hash(i * 3.3 + k), an = -0.34 + i * 0.17 + 0.10 * (hash(i * 7.1 - k) - 0.5) + wh; stroke(c, [b, [b[0] + k * ln * 0.45 * s, b[1] + (an * 0.45 - 0.05) * s], [b[0] + k * ln * 0.80 * s, b[1] + (an * 0.85) * s], [b[0] + k * ln * s, b[1] + (an + 0.10 + 0.08 * hash(i)) * s]], (0.014 + 0.012 * hash(i * 4.4)) * s, i % 3 === 1 ? a[6] : '#fff4dc', 0.95, 0.05, 0.95); } this.dropS(c, ey[dir], dir); this.dropS(c, ey[-dir], -dir);
  };
  // ---- the iron elephant: his own skull with two domes, ears like sails, tusks, and a trunk that shows the mood
  Spec.prototype.elephant = function (c, o) {
    var s = this.s, self = this, w = this.cw, r = this.rs, lx = this.lx, dir = this.dir, i, k, P = function (x, y, z) { return self.pr(x, y, z); }, up = (w.lcUpL + w.lcUpR) / 2, dn = (w.lcDnL + w.lcDnR) / 2, jaw = (w.jawL + w.jawR) / 2, br = (w.brInL + w.brInR) / 2, ang = (w.brDnL + w.brDnR) / 2, fear = this.m('pale', 1), iv = ramp('#d9c8a0', { light: '#fff6dc' }), rust = '#a8572c';
    function rivet(p, q) { fill(c, ell(p[0], p[1], q * s, q * s), r[0]); fill(c, ell(p[0] + lx * 0.008 * s, p[1] - 0.010 * s, q * 0.68 * s, q * 0.68 * s), r[7]); }
    if (o.neck !== false) { var y1 = num(o.neckTo, 1.95), nk = [P(-0.70, 0.35, -0.5), P(0.70, 0.35, -0.5)]; fill(c, [nk[0], nk[1], [nk[1][0] + 0.30 * s, y1 * s], [nk[0][0] - 0.30 * s, y1 * s]], r[1], 1, 1); var ne = lx > 0 ? 1 : 0; fill(c, [[nk[ne][0], nk[ne][1]], [nk[ne][0] - lx * 0.45 * s, nk[ne][1]], [nk[ne][0] - lx * 0.30 * s, y1 * s], [nk[ne][0] + lx * 0.28 * s, y1 * s]], r[3], 1, 1); }
    function ear(sd) {
      var li = sd * lx > 0 ? 5 : 2, fl = -self.lag * 0.35 * sd + fear * 0.25 - ang * 0.20 + (self.still ? 0 : Math.sin(self.t * 0.9 + sd) * 0.03), Z = -0.35 + fl, p = [[0.72, -0.92, 0], [1.25, -1.22, 0.5], [1.78, -1.05, 0.9], [2.02, -0.55, 1], [1.95, 0.10, 1], [1.62, 0.78, 0.8], [1.22, 1.28, 0.5], [1.00, 1.05, 0.3], [0.86, 0.55, 0]].map(function (q) { return P(sd * (q[0] - fear * 0.1 * q[2]), q[1], -0.20 + Z * q[2]); });
      fill(c, shift(p, -lx * 0.025 * s, 0.03 * s), '#1c0f18', 1, 1); fill(c, p, r[li], 1, 1); fill(c, [p[0], p[1], p[2], p[3], [lerp(p[0][0], p[3][0], 0.62), lerp(p[0][1], p[3][1], 0.55)]], r[li + 2], 1, 1); fill(c, [p[8], [lerp(p[8][0], p[4][0], 0.55), lerp(p[8][1], p[4][1], 0.4)], p[5], p[6], p[7]], r[li - 1], 1, 1); fill(c, [p[0], [lerp(p[0][0], p[3][0], 0.35), lerp(p[0][1], p[3][1], 0.3)], [lerp(p[8][0], p[5][0], 0.4), lerp(p[8][1], p[5][1], 0.3)], p[8]], r[li - 2], 0.9, 1);
      if (self.lod < 2) { for (i = 0; i < 5; i++) { var e = p[2 + i], b = [lerp(p[0][0], p[8][0], i / 4), lerp(p[0][1], p[8][1], i / 4)], m = [lerp(b[0], e[0], 0.5), lerp(b[1], e[1], 0.5) + 0.05 * s]; stroke(c, [b, m, [lerp(b[0], e[0], 0.93), lerp(b[1], e[1], 0.93)]], 0.030 * s, r[0], 0.65, 0.2, 0.5); stroke(c, shift([b, m, [lerp(b[0], e[0], 0.9), lerp(b[1], e[1], 0.9)]], 0, 0.022 * s), 0.014 * s, r[8], 0.5, 0.2, 0.5); } for (i = 1; i < 7; i++) rivet([lerp(p[i][0], p[8][0], 0.08), lerp(p[i][1], p[8][1], 0.08)], 0.028); fill(c, [p[5], [p[5][0] - sd * 0.16 * s, p[5][1] - 0.10 * s], [p[5][0] - sd * 0.22 * s, p[5][1] + 0.16 * s], [p[5][0] - sd * 0.12 * s, p[5][1] + 0.20 * s]], rust, 0.65, 1); }
      stroke(c, sd === lx ? [p[1], p[2], p[3], p[4]] : [p[0], p[1], p[2]], 0.022 * s, r[9], 0.8, 0.3, 0.4);
    }
    ear(dir); ear(-dir);
    var pts = []; [[0.42, -1.36, 0.0], [0.80, -1.10, -0.05], [0.95, -0.60, 0], [0.92, 0.0, 0.05], [0.78, 0.50, 0.15], [0.52, 0.86, 0.35], [0.34, -1.22, 0.42], [0.55, -0.70, 0.68], [0.40, 0.2, 0.95], [0.36, 0.70, 0.88]].forEach(function (q) { pts.push(P(q[0], q[1], q[2]), P(-q[0], q[1], q[2])); }); var H = hull(pts); fill(c, shift(H, -lx * 0.022 * s, 0.022 * s), '#1c0f18', 1, 1); fill(c, H, r[2], 1, 1);
    [dir, -dir].forEach(function (sd) {
      var l = sd === lx ? 6 : 3, F3 = function (p, n, al) { self.face3(c, sd, p, r[cl(l + n, 0, 9)], al); };
      F3([[0, -1.16, 0.40], [0.42, -1.36, 0.0], [0.34, -1.22, 0.42], [0.55, -0.70, 0.68], [0.20, -0.50, 0.88], [0, -0.55, 0.92]], 1); F3([[0.34, -1.22, 0.42], [0.42, -1.36, 0], [0.80, -1.10, -0.05], [0.95, -0.60, 0], [0.55, -0.70, 0.68]], 0); F3([[0.55, -0.70, 0.68], [0.95, -0.60, 0], [0.92, 0, 0.05], [0.50, 0.12, 0.85], [0.24, -0.20, 0.95]], -1); F3([[0.24, -0.20, 0.95], [0.50, 0.12, 0.85], [0.44, 0.62, 0.86], [0.22, 0.55, 1.0]], 1); F3([[0.50, 0.12, 0.85], [0.92, 0, 0.05], [0.78, 0.50, 0.15], [0.52, 0.86, 0.35], [0.44, 0.62, 0.86]], -2); F3([[0.10, -1.05, 0.52], [0.28, -1.12, 0.46], [0.38, -0.76, 0.72], [0.14, -0.66, 0.82]], 3, 0.7);
      if (self.lod < 2 && self.R[8] * 0.6 + self.R[6] * sd * 0.8 > 0.05) { stroke(c, [P(sd * 0.56, -0.70, 0.70), P(sd * 0.76, -0.68, 0.36), P(sd * 0.96, -0.60, 0.02)], 0.028 * s, r[0], 0.9, 0.2, 0.3); stroke(c, [P(sd * 0.92, 0.02, 0.08), P(sd * 0.72, 0.08, 0.48), P(sd * 0.51, 0.13, 0.86)], 0.024 * s, r[0], 0.8, 0.2, 0.3); [[0.64, -0.80, 0.48], [0.82, -0.76, 0.18], [0.84, -0.44, 0.16], [0.80, 0.14, 0.28], [0.62, 0.22, 0.60], [0.68, 0.48, 0.32]].forEach(function (q) { rivet(P(sd * q[0], q[1], q[2]), 0.030); }); stroke(c, [P(sd * 0.80, 0.16, 0.30), P(sd * 0.78, 0.32, 0.28), P(sd * 0.74, 0.46, 0.26)], 0.06 * s, rust, 0.6, 0.2, 0.9); }
    });
    var ey = {}; [dir, -dir].forEach(function (sd) { ey[sd] = self.eyeS(c, sd, 0.60, -0.12, 0.68, 0.175, 0.150, { socket: '#1c1018', white: '#3a2a20', ir: 0.80, slit: 0.36, wrap: 0.75 }); if (!ey[sd]) return; self.browS(c, sd, 0.60, -0.36, 0.68, 0.24, 0.15, r[1]); self.browS(c, sd, 0.60, -0.375, 0.69, 0.22, 0.08, r[sd === lx ? 7 : 4]); for (i = 0; i < 3; i++) stroke(c, [P(sd * 0.44, 0.08 + i * 0.055, 0.86), P(sd * 0.60, 0.12 + i * 0.06, 0.72), P(sd * 0.76, 0.06 + i * 0.07, 0.48)], 0.016 * s, r[0], 0.6, 0.3, 0.5); });
    // lower jaw, then the tusks, then the trunk in front
    var jy = 0.82 + jaw * 0.34 - w.chUpL * 0.03, J = [P(-0.40, 0.66, 0.72), P(0.40, 0.66, 0.72), P(0.30, jy + 0.10, 0.80), P(0, jy + 0.24, 0.92), P(-0.30, jy + 0.10, 0.80)]; if (jaw > 0.06) fill(c, [P(-0.36, 0.60, 0.80), P(0.36, 0.60, 0.80), P(0.28, jy + 0.06, 0.86), P(-0.28, jy + 0.06, 0.86)], '#2a0d18', 1, 1); fill(c, jaw > 0.06 ? [P(-0.32, jy - 0.02, 0.84), P(0.32, jy - 0.02, 0.84), J[2], J[3], J[4]] : J, r[2], 1, 1); fill(c, [P(lx * 0.30, jy - 0.01, 0.84), P(0, jy + 0.02, 0.92), J[3], lx > 0 ? J[2] : J[4]], r[5], 1, 1);
    function tusk(sd) { var a = P(sd * 0.36, 0.52, 0.86), b = P(sd * 0.50, 0.98, 1.10), d = P(sd * 0.52, 1.18, 1.55), e = P(sd * 0.42, 0.98, 1.95), p = [a, b, d, e]; stroke(c, p, 0.21 * s, iv[1], 1, 0.7, 0.9); stroke(c, shift(p, lx * 0.012 * s, -0.014 * s), 0.16 * s, iv[5], 1, 0.7, 0.9); stroke(c, shift(p, lx * 0.03 * s, -0.035 * s), 0.05 * s, iv[9], 0.9, 0.4, 0.8); fill(c, ell(a[0], a[1] + 0.02 * s, 0.13 * s, 0.10 * s), r[1]); fill(c, ell(a[0] + lx * 0.01 * s, a[1], 0.10 * s, 0.07 * s), r[4]); }
    tusk(dir); tusk(-dir);
    var wv = this.lag * 0.25 + (this.still ? 0 : Math.sin(this.t * 1.1) * 0.05), g = dir * cl(Math.abs(this.yaw) * 1.6, 0.35, 1), cu = cl(up * 0.55 + br * 0.15 + w.puckL * 0.3 - dn * 0.25 - ang * 0.1, -0.3, 0.8), t0 = P(0, -0.18, 0.92), t1 = P(0, 0.38, 1.16), T = [t0, t1, [t1[0] + g * 0.16 * s, t1[1] + (0.48 - cu * 0.10) * s], [t1[0] + (g * (0.26 + cu * 0.25) + wv) * s, t1[1] + (0.98 - cu * 0.45) * s], [t1[0] + (g * (0.52 + cu * 0.35) + wv * 1.4) * s, t1[1] + (1.22 - cu * 0.95) * s], [t1[0] + (g * (0.80 + cu * 0.20) + wv * 1.6) * s, t1[1] + (1.10 - cu * 1.35) * s]], N = 22, LQ = [], RQ = [], MQ = [];
    for (i = 0; i <= N; i++) { var u = i / N * 5, z = Math.min(4, Math.floor(u)), f = u - z, p0 = T[Math.max(0, z - 1)], p1 = T[z], p2 = T[z + 1], p3 = T[Math.min(5, z + 2)], h = function (q) { return 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * f + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * f * f + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * f * f * f); }, wd = (0.30 * (1 - i / N * 0.62) + (i === N ? 0.03 : 0)) * s; MQ.push([h(0), h(1), wd]); }
    for (i = 0; i <= N; i++) { var A = MQ[Math.max(0, i - 1)], B = MQ[Math.min(N, i + 1)], dx = B[0] - A[0], dy = B[1] - A[1], le = Math.sqrt(dx * dx + dy * dy) || 1, M = MQ[i]; LQ.push([M[0] - dy / le * M[2], M[1] + dx / le * M[2]]); RQ.push([M[0] + dy / le * M[2], M[1] - dx / le * M[2]]); }
    var lit = lx > 0 ? RQ : LQ, sh = lx > 0 ? LQ : RQ, mixP = function (f) { return lit.map(function (q, n) { return [lerp(q[0], sh[n][0], f), lerp(q[1], sh[n][1], f)]; }); }; fill(c, shift(LQ.concat(rev(RQ)), -lx * 0.022 * s, 0.022 * s), '#1c0f18', 1, 1); fill(c, LQ.concat(rev(RQ)), r[2], 1, 1); fill(c, lit.concat(rev(mixP(0.62))), r[5], 1, 1); fill(c, mixP(0.10).concat(rev(mixP(0.36))), r[7], 0.9, 1);
    for (i = 2; i < N; i += this.lod ? 3 : 1) { var a1 = LQ[i], b1 = RQ[i], md = [(a1[0] + b1[0]) / 2 + (MQ[i][0] - MQ[i - 1][0]) * 0.7, (a1[1] + b1[1]) / 2 + (MQ[i][1] - MQ[i - 1][1]) * 0.7]; stroke(c, [a1, md, b1], 0.020 * s, r[0], 0.75, 0.1, 0.1); if (!this.lod) stroke(c, shift([lit[i], [(lit[i][0] + md[0]) / 2, (lit[i][1] + md[1]) / 2], md], 0, 0.018 * s), 0.012 * s, r[9], 0.6, 0.2, 0.7); }
    var en = MQ[N]; fill(c, ell(en[0], en[1], en[2] * 0.75, en[2] * 0.62), '#2a0d18'); this.dropS(c, ey[dir], dir); this.dropS(c, ey[-dir], -dir);
  };
  // ---- the radio (and the Voice): lamps with shutters, a needle that shakes, a loudspeaker that speaks
  Spec.prototype.radio = function (c) {
    var s = this.s, self = this, w = this.cw, r = this.rs, a = this.ra, dir = this.dir, lx = this.lx, i, k, br = ramp('#a87a3c', { light: '#fff4c8' }), P = function (x, y, z) { return self.pr(x, y, z == null ? 0.55 : z); }; function q(x0, y0, x1, y1, z) { return [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)]; }
    var an = P(0.70, -0.92, -0.2), sw = self.lag * 0.5, tip = P(1.02 + sw, -1.75 + (w.brDnL * 0.3), -0.3); stroke(c, [an, [lerp(an[0], tip[0], 0.5), lerp(an[1], tip[1], 0.5)], tip], 0.045 * s, br[5], 1, 0.02, 0.3); fill(c, ell(tip[0], tip[1], 0.05 * s, 0.05 * s), br[8]);
    var sx = -(this.yaw < 0 ? -1 : 1) * 1.15; fill(c, [P(sx, -0.95, 0.55), P(sx, -0.95, -0.55), P(sx, 1.0, -0.55), P(sx, 1.0, 0.55)], r[sx * lx > 0 ? 4 : 1], 1, 1); fill(c, [P(-1.15, -0.95, 0.55), P(-1.15, -0.95, -0.55), P(1.15, -0.95, -0.55), P(1.15, -0.95, 0.55)], r[7], 1, 1);
    var f = [P(-1.15, -0.78), P(-0.98, -0.95), P(0.98, -0.95), P(1.15, -0.78), P(1.15, 0.84), P(1.0, 1.0), P(-1.0, 1.0), P(-1.15, 0.84)]; fill(c, f, r[4], 1, 1); c.save(); c.beginPath(); shape(c, f, 1); c.clip(); for (i = 0; i < 26; i++) { var y = -0.95 + 1.95 * i / 25; stroke(c, [P(-1.15, y), P(0, y + 0.03 * Math.sin(i * 2)), P(1.15, y + 0.02)], (0.02 + 0.04 * hash(i)) * s, r[hash(i * 3.3) < 0.5 ? 3 : 5], 0.55, 0.2, 0.3); } c.restore(); stroke(c, [f[0], f[1], f[2], f[3]], 0.03 * s, r[9], 0.8, 0.2, 0.2); stroke(c, [f[4], f[5], f[6], f[7]], 0.05 * s, r[0], 0.9, 0.2, 0.2);
    var ey = {}; [dir, -dir].forEach(function (sd) { fill(c, ell(0, 0, 1, 1).map(function (e) { return P(sd * 0.52 + e[0] * 0.40, -0.28 + e[1] * 0.40, 0.58); }), br[2]); fill(c, ell(0, 0, 1, 1).map(function (e) { return P(sd * 0.52 + e[0] * 0.37 + lx * 0.02, -0.28 + e[1] * 0.37 - 0.02, 0.60); }), br[6]); ey[sd] = self.eyeS(c, sd, 0.52, -0.28, 0.64, 0.30, 0.30, { socket: br[3], white: '#ffe9b0', ir: 0.55, slit: 0.42, wrap: 0 }); self.browS(c, sd, 0.52, -0.72, 0.68, 0.30, 0.13, br[1]); self.browS(c, sd, 0.52, -0.735, 0.68, 0.28, 0.05, br[7]); });
    fill(c, q(-0.80, 0.24, 0.80, 0.88, 0.57), r[1], 1, 1); var up = [w.lcUpL - w.lcDnL, w.lcUpR - w.lcDnR], jaw = (w.jawL + w.jawR) / 2; c.save(); c.beginPath(); shape(c, q(-0.77, 0.27, 0.77, 0.85, 0.57), 1); c.clip(); c.fillStyle = '#2a1018'; c.fillRect(-s * 1.6, -s * 1.6, s * 3.2, s * 3.4); for (i = 0; i < 5; i++) { var p = [], y0 = 0.56 + (i - 2) * (0.070 + 0.075 * jaw); for (k = -4; k <= 4; k++) { var u = k / 4; p.push(P(u * 0.70, y0 - 0.20 * u * u * up[u < 0 ? 0 : 1] + 0.05 * (up[0] + up[1]) * 0.5 + this.quiv * 0.01 * Math.sin(k * 3), 0.59)); } stroke(c, p, 0.055 * s, a[3], 1, 0.06, 0.06); stroke(c, shift(p, 0, -0.012 * s), 0.022 * s, a[8], 0.9, 0.2, 0.2); } c.restore(); this.dropS(c, ey[dir], dir); this.dropS(c, ey[-dir], -dir);
    fill(c, q(-0.10, -0.55, 0.10, 0.10, 0.60), '#ffdf9a', 1, 1); var nd = cl((up[0] + up[1]) * 0.3, -1, 1) + (this.still ? 0 : this.lev * 0.3 * Math.sin(this.t * 19)); stroke(c, [P(-0.09, -0.22 - nd * 0.26, 0.61), P(0.09, -0.22 - nd * 0.26, 0.61)], 0.03 * s, '#b8322a', 1, 0.05, 0.05);
  };
  Spec.prototype.paint = function (c, s, o, W) {
    stat.paths = 0; if (!W) this.prep(s, o); if (o.onlyBack) return; var hd = this.hd;
    c.save(); c.translate((hd.fwd * 0.05 - hd.back * 0.06) * this.dir * s, -hd.up * s + this.burst * 0.02 * s); c.rotate(num(o.roll, 0) + hd.tl * this.dir); if (this.kind === 'radio') this.radio(c); else if (this.kind === 'elephant') this.elephant(c, o); else this.animal(c); c.restore(); this.count = stat.paths;
  };
  // ------------------------------------------------ people of metal, stone, wood: seams and rivets on the same skin; trunk, clock eye
  Head.prototype.bolt = function (c, sd) {                                           // a machine has no ears: a drum with a bolt and a small aerial
    var s = this.s, w = this.F.wide * 0.97, r = ramp('#8a6a3a', { light: '#fff0b8' }), a = this.pr(sd * w, 0.08, -0.10), fc = this.R[6] * sd * 0.92 + this.R[8] * 0.40, t, p; if (fc < 0.02) return; t = Math.max(0.35, Math.abs(this.R[6])); p = this.pr(sd * (w + 0.10), 0.08, -0.14);
    stroke(c, [p, [p[0] + sd * 0.04 * s, p[1] - 0.45 * s], [p[0] + sd * 0.10 * s, p[1] - 0.92 * s]], 0.045 * s, r[4], 1, 0.02, 0.4); fill(c, ell(p[0] + sd * 0.10 * s, p[1] - 0.92 * s, 0.055 * s, 0.055 * s), this.iris); fill(c, ell(a[0], a[1], 0.27 * t * s, 0.30 * s), r[0]); fill(c, ell(p[0], p[1], 0.24 * t * s, 0.27 * s), r[3]); fill(c, ell(p[0] + this.lx * 0.02 * s, p[1] - 0.02 * s, 0.18 * t * s, 0.20 * s), r[6]); fill(c, ell(p[0], p[1], 0.09 * t * s, 0.10 * s), r[1]); fill(c, ell(p[0] + this.lx * 0.012 * s, p[1] - 0.015 * s, 0.05 * t * s, 0.055 * s), r[9]);
  };
  Head.prototype.extra = function (c) {
    var d = this.d, s = this.s, self = this, r = this.rs; if (!(d.metal || d.stone || d.toy || d.trunk || d.clockEye)) return; function A(p) { return p.map(function (q) { return self.M.bind(q[0], q[1]); }).filter(function (b) { return self.fcg(b) > 0.1; }).map(function (b) { return self.at(b); }); }
    var L = d.toy ? [[[-0.26, 0.86], [-0.25, 1.0], [-0.22, 1.2]], [[0.26, 0.86], [0.25, 1.0], [0.22, 1.2]]] : d.stone ? [[[-0.62, -0.5], [-0.5, -0.38], [-0.56, -0.24], [-0.44, -0.14]], [[0.3, 0.32], [0.42, 0.44], [0.36, 0.58], [0.5, 0.72]], [[-0.1, -0.8], [0.02, -0.66], [-0.05, -0.5]]] : [[[-0.72, 0.30], [-0.45, 0.42], [-0.40, 0.72], [-0.30, 1.05]], [[0.72, 0.30], [0.45, 0.42], [0.40, 0.72], [0.30, 1.05]], [[0, -0.95], [0.01, -0.6], [0, -0.4]]];
    if (d.metal || d.stone || d.toy) L.forEach(function (p) { var q = A(p); if (q.length < 3) return; stroke(c, q, 0.022 * s, r[0], 0.9, 0.1, 0.2); stroke(c, shift(q, 0.016 * s, 0), 0.012 * s, r[9], 0.6, 0.2, 0.3); }); if (d.metal) [[-0.66, 0.36], [-0.5, 0.46], [-0.46, 0.68], [0.66, 0.36], [0.5, 0.46], [0.46, 0.68], [0.05, -0.85], [0.05, -0.6]].forEach(function (p) { var b = A([p])[0]; if (b) { fill(c, ell(b[0], b[1], 0.026 * s, 0.026 * s), r[1]); fill(c, ell(b[0] - 0.006 * s, b[1] - 0.008 * s, 0.016 * s, 0.016 * s), r[8]); } });
    if (d.toy || d.cheeks) [-0.5, 0.5].forEach(function (x) { var p = A(ell(x, 0.36, 0.17, 0.15)); if (p.length > 5) fill(c, p, '#c23a2c', 0.55); });
    if (d.trunk) { var t = this.pr(0, 0.30, 1.05), g = this.dir, wv = this.lag * 0.2 + (this.still ? 0 : Math.sin(this.t * 1.1) * 0.05), up = (this.cw.lcUpL + this.cw.lcUpR) * 0.18, p = [[t[0], t[1] - 0.18 * s], [t[0] + g * 0.22 * s, t[1] + 0.35 * s], [t[0] + g * (0.26 + wv) * s, t[1] + 0.95 * s], [t[0] + g * (0.50 + wv) * s, t[1] + (1.30 - up) * s], [t[0] + g * (0.80 + wv) * s, t[1] + (1.22 - up * 2) * s]]; stroke(c, p, 0.50 * s, r[1], 1, 0.25, 0.7); stroke(c, shift(p, this.lx * 0.03 * s, 0), 0.42 * s, r[4], 1, 0.25, 0.7); stroke(c, shift(p, this.lx * 0.09 * s, 0), 0.16 * s, r[7], 0.8, 0.3, 0.7); for (var i = 1; i < 9; i++) { var u = i / 9 * 3.99, z = Math.floor(u), f = u - z, x = lerp(p[z][0], p[z + 1][0], f), y = lerp(p[z][1], p[z + 1][1], f), w = 0.19 * (1 - i * 0.055) * s; stroke(c, [[x - w, y], [x, y + 0.03 * s], [x + w, y]], 0.02 * s, r[0], 0.8, 0.2, 0.2); } }
    if (d.bot) {                                                                     // plates instead of skin: skull cap, cheek vents, a jaw on hinges
      var ln = function (p, w) { var q = A(p); if (q.length < 2) return; stroke(c, q, w * s, r[0], 0.95, 0.05, 0.05); stroke(c, shift(q, self.lx * 0.004 * s, 0.018 * s), w * 0.45 * s, r[9], 0.7, 0.1, 0.1); };
      ln([[-0.92, -0.42], [-0.6, -0.50], [-0.2, -0.54], [0.2, -0.54], [0.6, -0.50], [0.92, -0.42]], 0.034); for (var bz = -1; bz <= 1; bz += 2) { ln([[bz * 0.86, 0.36], [bz * 0.62, 0.52], [bz * 0.46, 0.62], [bz * 0.40, 0.82], [bz * 0.36, 1.16]], 0.034); for (var vq = 0; vq < 4; vq++) { var vt = A([[bz * 0.52, 0.24 + vq * 0.07], [bz * 0.62, 0.225 + vq * 0.07], [bz * 0.74, 0.20 + vq * 0.07]]); if (vt.length > 2) { stroke(c, vt, 0.034 * s, '#0f1c1c', 0.95, 0.15, 0.15); stroke(c, shift(vt, 0, 0.022 * s), 0.012 * s, r[9], 0.7, 0.2, 0.2); } } }
      [[-0.78, -0.62], [-0.4, -0.68], [0, -0.70], [0.4, -0.68], [0.78, -0.62], [-0.52, 0.70], [0.52, 0.70], [-0.50, 0.92], [0.50, 0.92]].forEach(function (p) { var b = A([p])[0]; if (b) { fill(c, ell(b[0], b[1], 0.036 * s, 0.036 * s), r[0]); fill(c, ell(b[0] + self.lx * 0.008 * s, b[1] - 0.010 * s, 0.024 * s, 0.024 * s), r[8]); } });
      var rs1 = A([[-0.40, -0.95], [-0.22, -0.90], [-0.26, -0.74], [-0.42, -0.78]]); if (rs1.length > 3) fill(c, rs1, '#a8572c', 0.6, 1); var lp = A([[0.16, -0.40], [0.28, -0.44], [0.30, -0.36], [0.18, -0.33]]); if (lp.length > 3) fill(c, lp, '#ff6a3a', 0.95, 1);
    }
    if (d.clockEye) { var l = this.lens(1, 0.385, 0.02, 0.27, 0.25, { rw: 0.05, dz: 0.10 }), br = ramp('#b88a3c', { light: '#fff4c8' }); if (l.face > 0.05) { fill(c, l.out, br[3]); fill(c, l.inn, '#f3e6c4'); for (i = 0; i < 12; i++) { var a = i / 12 * TAU; stroke(c, [l.P(a, 0.20), l.P(a, 0.165)], 0.014 * s, '#3a2030', 1, 0.1, 0.1); } var m = (this.cw.brInR - this.cw.brDnR) * 0.8, h = this.still ? 0.4 : this.t * 0.4; stroke(c, [l.P(0, 0), l.P(PI + 0.4 + m, 0.12)], 0.028 * s, '#3a2030', 1, 0.05, 0.5); stroke(c, [l.P(0, 0), l.P(-0.5 - m, 0.17)], 0.020 * s, '#3a2030', 1, 0.05, 0.5); stroke(c, [l.P(h, 0.03), l.P(h, 0.18)], 0.008 * s, '#b8322a', 1); } }
  };
  // =================================================================== paint, creoles, rollers
  Head.prototype.powder = function (c, sd) {                                             // eye shadow and beauty spot, on the skin
    var d = this.d, s = this.s, self = this, F = this.F; if (!d.shade && !d.mole && !d.crease) return; function A(p) { return p.map(function (q) { return self.M.bind(q[0], q[1]); }).filter(function (b) { return self.fcg(b) > 0.06; }).map(function (b) { return self.at(b); }); }
    if (d.shade) [sd].forEach(function (k) { var x = k * F.eyeX, y = F.eyeY, p = A([[x - k * 0.20, y - 0.10], [x - k * 0.06, y - 0.24], [x + k * 0.14, y - 0.25], [x + k * 0.33, y - 0.17], [x + k * 0.30, y - 0.02], [x, y - 0.04]]); if (p.length > 3) fill(c, p, d.shade, 0.55, 1); });
    if (d.crease) { var r = this.rs, e = d.crease; [sd].forEach(function (k) {     // over seventy: the lines that a medium shot still shows
      var x = k * F.eyeX, y = F.eyeY; [[[k * 0.24, 0.30], [k * 0.40, 0.46], [k * 0.46, 0.66]], [[k * 0.33, 0.70], [k * 0.36, 0.82], [k * 0.32, 0.94]], [[x - k * 0.20, y + 0.17], [x + k * 0.02, y + 0.25], [x + k * 0.26, y + 0.19]], [[x - k * 0.16, y + 0.25], [x + k * 0.04, y + 0.32], [x + k * 0.22, y + 0.27]], [[x + k * 0.33, y - 0.02], [x + k * 0.46, y - 0.07]], [[x + k * 0.33, y + 0.05], [x + k * 0.47, y + 0.07]], [[x + k * 0.31, y + 0.12], [x + k * 0.43, y + 0.20]], [[k * 0.62, 0.34], [k * 0.60, 0.52], [k * 0.52, 0.70]], [[k * 0.72, 0.36], [k * 0.70, 0.54], [k * 0.62, 0.72]]].forEach(function (p, i) { var q = A(p); if (q.length < 2) return; var w = i < 2 ? 0.032 : 0.017; stroke(c, shift(q, self.lx * -0.016 * s, 0.006 * s), w * 0.8 * s, r[8], 0.55 * e, 0.3, 0.5); stroke(c, q, w * s, r[1], (i < 2 ? 0.75 : 0.6) * e, 0.3, 0.6); }); });
      if (sd !== this.dir) [[[-0.42, -0.46], [0, -0.50], [0.42, -0.46]], [[-0.36, -0.58], [0.02, -0.62], [0.38, -0.57]]].forEach(function (p) { var q = A([p[0], [(p[0][0] + p[1][0]) / 2, p[1][1] + 0.01], p[1], [(p[1][0] + p[2][0]) / 2, p[1][1] + 0.01], p[2]]); if (q.length > 2) stroke(c, q, 0.017 * s, r[1], 0.55 * e, 0.3, 0.4); }); }
    if (d.mole && sd !== this.dir) { var m = A([[-this.dir * 0.36, 0.44]])[0]; if (m) fill(c, ell(m[0], m[1], 0.024 * s, 0.026 * s), '#3a1a1c', 0.95); }
  };
  Head.prototype.creole = function (c) {                                             // rings at the near ear; they swing a little behind the head
    var d = this.d, s = this.s, r, sd = -this.dir, p, w; if (!d.creo || /long|bob/.test(d.hairStyle || '') || Math.abs(this.yaw) < 0.05) return; r = num(d.creoR, 0.12) * s; p = this.pr(sd * this.F.wide * 1.0, 0.56 * this.F.ear, -0.10); w = r * 0.62; var x = p[0] - (this.still ? 0 : this.lag * 0.10 * s), y = p[1] + r * 0.95, e = ramp(d.creo, { light: '#fff8d8' });
    if (d.creoR < 0.09) { fill(c, ell(p[0], p[1] + r * 0.6, r, r * 1.05), e[1]); fill(c, ell(p[0] - r * 0.1, p[1] + r * 0.5, r * 0.8, r * 0.85), e[6]); fill(c, ell(p[0] - r * 0.3, p[1] + r * 0.2, r * 0.3, r * 0.3), '#fffdf2'); return; }
    function ring(k, col, dx, dy) { c.strokeStyle = col; c.lineWidth = k * s; c.beginPath(); c.ellipse(x + dx * s, y + dy * s, w, r, 0.12 * this_dir, 0, TAU); c.stroke(); } var this_dir = this.dir; ring(0.062, e[0], 0.006, 0.010); ring(0.044, e[4], 0, 0); c.strokeStyle = e[9]; c.lineWidth = 0.018 * s; c.beginPath(); c.ellipse(x - 0.004 * s, y - 0.004 * s, w, r, 0.12 * this_dir, 2.4, 4.6); c.stroke();
  };
  Head.prototype.rollers = function (c) {                                            // hair wound on pink rollers, row by row round the skull
    var d = this.d, s = this.s, self = this, F = this.F, L = [], h = this.rh, pk = ramp('#e27a94', { light: '#ffe2dc' }), lx = this.lx; if (d.hairStyle !== 'rollers') return;
    function at(a, y) { var b = skull(a, y, 0.17); return self.pr(b[0] * F.wide, F.yy(b[1]), b[2]); }
    [[-0.74, 1.08, 0.54, 0.0], [-0.96, 2.6, 0.58, 0], [-1.20, 2.8, 0.93, 0.46], [-0.66, 3.1, 0.5, 0.1, 1.45], [-0.36, 3.1, 0.46, 0, 1.40], [-0.06, 3.1, 0.46, 0.2, 1.75]].forEach(function (q) { for (var a = -q[1] + q[3]; a <= q[1] + 0.01; a += q[2]) { if (q[4] && Math.abs(a) < q[4]) continue; var p = at(a, q[0]), o = self.pr(0, F.yy(q[0]) * 0.75, -0.05), u = at(a - 0.14, q[0]), v = at(a + 0.14, q[0]), dx = v[0] - u[0], dy = v[1] - u[1], l = Math.sqrt(dx * dx + dy * dy) || 1, f = p[2] - o[2]; if (q[4] && Math.abs(self.yaw) > 0.12 && p[0] * self.dir > 0.1 * s) continue; if (f < -0.35 && Math.abs(p[0]) < 0.9 * s && p[1] > -1.1 * s) continue; L.push({ p: p, z: p[2], ux: dx / l, uy: dy / l, k: cl(l / (0.27 * s), 0.35, 1) }); } });
    L.sort(function (a, b) { return a.z - b.z; }).forEach(function (q, i) {
      var x = q.p[0], y = q.p[1], hl = 0.205 * s * q.k, r = 0.135 * s, ux = q.ux, uy = q.uy, nx = -uy, ny = ux; if (ny < 0) { nx = -nx; ny = -ny; } function P(t, n) { return [x + ux * hl * t + nx * r * n, y + uy * hl * t + ny * r * n]; } function cap(t, k, col) { var m = P(t, 0), o = [], z, a; for (z = 0; z < 12; z++) { a = z / 12 * TAU; o.push([m[0] + ux * Math.cos(a) * r * (1.05 - q.k * 0.72) * k + nx * Math.sin(a) * r * k, m[1] + uy * Math.cos(a) * r * (1.05 - q.k * 0.72) * k + ny * Math.sin(a) * r * k]); } fill(c, o, col); }
      fill(c, [P(-1.12, -1.1), P(1.12, -1.1), P(1.14, 1.2), P(-1.14, 1.2)], h[0]); cap(-1.12, 1.12, pk[1]); cap(1.12, 1.12, pk[1]); cap(-1.12, 0.94, pk[5]); cap(1.12, 0.94, pk[4]); cap(-lx * -1.12, 0.5, pk[1]);
      fill(c, [P(-0.92, -1.06), P(0.92, -1.06), P(0.92, 1.06), P(-0.92, 1.06)], h[4]); fill(c, [P(-0.92, -0.85), P(0.92, -0.85), P(0.92, -0.1), P(-0.92, -0.1)], h[7]); fill(c, [P(-0.8, -0.66), P(0.5, -0.66), P(0.4, -0.40), P(-0.7, -0.40)], h[9], 0.9); fill(c, [P(-0.92, 0.45), P(0.92, 0.45), P(0.92, 1.06), P(-0.92, 1.06)], h[2]);
      if (self.lod < 2) for (var z = 0; z < 4; z++) { var t = -0.7 + z * 0.46 + (hash(i * 3 + z) - 0.5) * 0.2; stroke(c, [P(t, -1), P(t + 0.07, 0), P(t, 1)], 0.014 * s, h[z % 2 ? 1 : 8], 0.6, 0.2, 0.3); }
    });
  };

  // ------------------------------------------------ tears: real water on the skin
  var turnNo = 0;                                                                  // two heads in one shot redraw in turns, never in the same frame
  Head.prototype.tears = function (c) {
    if (this.cryT < 0.02 || !this.eyeP || this.lod > 1) return; var self = this, s = this.s, T = this.cryT + 0.10, first = this.dir > 0 ? -1 : 1, brd = this.d.beard === 'full', still = this.still, fade = this.expr === 'cry' ? 1 : cl(this.cryT / 1.5, 0, 1), lx = this.lx;
    [first, -first].forEach(function (sd, w) {
      var tr = self.trk[sd < 0 ? 0 : 1], t = T - w * 1.1, e = self.eyeP[sd]; if (t < 0 || !e || (sd > 0 && self.d.glasses === 'patch') || self.fcg(tr[3]) < 0.10) return; var p = tr.map(function (b) { return self.at(b); }), end = brd ? 5.2 : 10.6, cyc = 3.9 + w * 0.7, n = Math.floor(t / cyc), q = t - n * cyc; p[0] = [e.D[6][0], e.D[6][1]];
      function pos(v) { v = cl(v, 0, 10.99); var i = Math.floor(v), f = v - i; return [lerp(p[i][0], p[i + 1][0], f), lerp(p[i][1], p[i + 1][1], f)]; }
      function run(q) { if (q < 0.35) return 0.5 * q / 0.35; q -= 0.35; if (q < 0.9) return 0.5 + 3.6 * Math.pow(q / 0.9, 1.7); q -= 0.9; if (q < 0.5) return 4.1 + 0.25 * q; q -= 0.5; return 4.23 + 6.4 * Math.pow(q / 1.1, 1.6); }
      var h = still ? (brd ? 4.1 : 6.4) : Math.min(end, run(q)), to = n > 0 || still ? end : h, line = [], v; for (v = 0; v <= to; v += 0.4) line.push(pos(v));                     // wet track: darker skin, broken shine at its edge
      if (line.length > 3) { stroke(c, line, 0.046 * s, self.rs[3], 0.55 * fade, 0.06, 0.15); [[0.04, 0.24], [0.30, 0.44], [0.52, 0.80], [0.86, 0.97]].forEach(function (g) { var a = line.slice(Math.floor(g[0] * line.length), Math.ceil(g[1] * line.length)); if (a.length > 2) stroke(c, shift(a, lx * 0.009 * s, 0), 0.015 * s, '#fdf6ea', 0.95 * fade, 0.4, 0.4); }); }
      if (h < end - 0.02 || (q < cyc - 1.0 && !brd)) { var a = pos(h), b = pos(Math.max(0, h - 0.5)), r = (h > 4 ? 0.030 : 0.022) * s, M = [lerp(b[0], a[0], 0.6), lerp(b[1], a[1], 0.6)]; stroke(c, [b, M, a, [a[0] + (a[0] - b[0]) * 0.08, a[1] + r * 0.9]], r * 2.1, self.rs[4], 0.55 * fade, 0.7, 0.22); stroke(c, [[M[0] + lx * r * 0.3, M[1]], [a[0] + lx * r * 0.4, a[1] - r * 0.2], [a[0] + lx * r * 0.2, a[1] + r * 0.5]], r * 0.8, '#ffffff', 0.95 * fade, 0.6, 0.3); stroke(c, [[a[0] - r * 0.8, a[1] + r * 0.9], [a[0], a[1] + r * 1.35], [a[0] + r * 0.8, a[1] + r * 0.9]], r * 0.5, self.rs[1], 0.5 * fade); }
    });
  };
  // ------------------------------------------------ neck and scarf
  Head.prototype.neck = function (c, o) {
    var s = this.s, r = this.rs, y1 = num(o.neckTo, 1.95), b = 0.55 * this.F.neck, zx = this.R[2] * -0.30 * s, l = this.lx, n = this.m('neck', 1), x = zx * 0.5, k; function f(p, col, a) { fill(c, p.map(function (q) { return [q[2] + q[0] * b * s, q[1] * s]; }), col, a, 1); }
    f([[-1, 0.55, zx], [1, 0.55, zx], [1.02, 1.35, zx * 0.6], [1.28, y1, zx * 0.3], [-1.28, y1, zx * 0.3], [-1.02, 1.35, zx * 0.6]], r[2]); f([[l * 0.98, 0.9, x], [l * 0.35, 1.2, x], [l * 0.30, y1, x], [l * 1.2, y1, x]], r[4], 0.95); f([[l * 0.95, 1.35, x], [l * 0.62, 1.45, x], [l * 0.62, y1, x], [l * 1.15, y1, x]], r[6], 0.8); fill(c, [[zx - b * s, 0.7 * s], [zx + b * s, 0.7 * s], [zx * 0.7 + b * s, 1.32 * s], [x + this.dir * 0.2 * s, 1.50 * s], [zx * 0.7 - b * s, 1.30 * s]], r[0], 0.75, 1);
    for (k = -1; k <= 1; k += 2) stroke(c, [[x + k * b * 0.85 * s, 0.95 * s], [x + k * b * 0.55 * s, 1.45 * s], [x + k * b * 0.16 * s, y1 * s]], (0.09 + 0.05 * n) * s, r[k * l > 0 ? 5 : 1], 0.30 + 0.5 * n, 0.4, 0.3); if (!this.F.fem && !this.F.child && !this.lod && y1 > 1.7) { var ay = (1.50 - Math.sin(this.sw * PI) * 0.05) * s, ax = x + this.dir * Math.min(1, Math.abs(this.yaw)) * b * 0.75 * s; stroke(c, [[ax - 0.05 * s, ay - 0.13 * s], [ax + this.dir * 0.05 * s, ay], [ax - 0.05 * s, ay + 0.12 * s]], 0.09 * s, r[4], 0.6); }
  };
  Head.prototype.scarfF = function (c) {
    if (this.sc < 0.03 || !this.d.scarf) return; var rm = ramp(this.d.scarfCol || '#b5352a', { light: '#ffc27a' }), k = this.sc, s = this.s, top = lerp(1.35, 0.36, k), self = this;
    this.shell(c, function (a, y) { return 0.13 + 0.05 * sm(0.5, 1.2, y); }, function (a, y, f, x) { return f < -0.35 ? -1 : (y - top - 0.10 * a * a * (1 - k * 0.6) - 0.03 * Math.sin(x * 11)) * 1.5; }, rm, { edge: '#2a0d16', ew: 0.024 * s, lum: function (x, y) { return 0.10 * Math.sin(y * 26 + x * 5 + Math.sin(x * 6) * 2) - 0.03; } });
    [[-0.8, 0.70, 0.9, 0.58], [-0.9, 0.92, 0.7, 0.80], [-0.4, 1.08, 0.9, 0.90]].forEach(function (q) { if (q[1] < top + 0.1) return; var p = []; for (var i = 0; i <= 8; i++) p.push([lerp(q[0], q[2], i / 8), lerp(q[1], q[3], i / 8) + 0.04 * Math.sin(i * 1.3)]); p = seen(self.skl(p, 0.18), 0.1); if (p.length > 2) { stroke(c, p, 0.035 * s, rm[1], 0.6); stroke(c, shift(p, 0, -0.03 * s), 0.022 * s, rm[8], 0.55); } });
  };
  // ------------------------------------------------ marks: freckles, scars, dust, pale goggle mark
  Head.prototype.skinMarks = function (c) {
    var i, s = this.s, self = this, d = this.d, col = mix(this.skin, '#7a2f1c', 0.62), k; if (this.lod > 1) return;
    if (d.sun) for (k = -1; k <= 1; k += 2) { var p = [[0.40, -0.21], [0.68, -0.13], [0.72, 0.06], [0.56, 0.22], [0.36, 0.245], [0.20, 0.18]].map(function (q) { return self.M.bind(k * q[0], q[1]); }); if (this.fcg(p[1]) > 0.1) { p = p.map(function (b) { return self.at(b); }); stroke(c, p.slice(1), 0.030 * s, this.rs[7], 0.34, 0.3, 0.3); stroke(c, shift(p.slice(2), k * 0.02 * s, 0.03 * s), 0.022 * s, '#a8452c', 0.22, 0.3, 0.3); } }
    if (!this.lod) for (i = 0; i < this.dots.length; i++) { var f = this.dots[i]; if (this.fcg(f.p) < 0.15) continue; var a = this.at(f.p); fill(c, ell(a[0], a[1], f.r * s, f.r * 0.8 * s), col, f.a); }
    this.scars.forEach(function (q) { if (self.fcg(q.p[1]) < 0.1) return; var v = q.p.map(function (b) { return self.at(b); }); stroke(c, v, q.w * 1.5 * s, mix(self.skin, '#8a3030', 0.6), 0.8, 0.4, 0.4); stroke(c, shift(v, -0.006 * s, 0), q.w * 0.7 * s, mix(self.skin, '#fff0dc', 0.62), 0.95, 0.4, 0.4); });
  };
  // the near half is painted aside and laid over in one go, so no seam shows where it begins
  var side = null;
  Head.prototype.nearHalf = function (c, sd, near) {
    var self = this, s = this.s; function all(g) { self.planes(g, self, self.L, self.rs, near); self.flush(g); self.brush(g); self.skinMarks(g); }
    if (typeof document === 'undefined') { c.save(); c.beginPath(); this.half(c, sd); c.clip(); all(c); c.restore(); return; }
    var W = Math.ceil(s * 1.8) * 2, H = W, g; if (!side) side = document.createElement('canvas'); if (side.width < W + 4) side.width = side.height = W + 4; g = side.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W + 4, H + 4); g.translate(W / 2, H / 2); all(g);      // 4 more: a larger head before this one must not shine in at the edge
   
    c.save(); c.beginPath(); this.half(c, sd); c.clip(); c.drawImage(side, 0, 0, W, H, -W / 2, -H / 2, W, H); c.restore();
  };
  Head.prototype.half = function (c, sd) { var X = this.X, Y = this.Y, i, a = Math.floor(NR * 0.30), b = Math.floor(NR * 0.80), n, k; for (i = a; i <= b; i++) { n = i * NW + MID; var x = X[n], y = Y[n]; for (k = 1; k <= 3; k++) { var z = n - sd * k; if ((X[z] - x) * -sd > 0 && this.N[z] > -0.05) { x = X[z]; y = Y[z]; } } if (i === a) c.moveTo(x, y); else c.lineTo(x, y); } c.lineTo(sd * this.s * 3, Y[b * NW + MID] + this.s * 0.2); c.lineTo(sd * this.s * 3, Y[a * NW + MID] - this.s * 0.2); c.closePath(); };
  Head.prototype.edgeL = function (c, col, side) { var t = this.rt, i, l = this.lx * side, e = side > 0 ? 0.80 : 0.97; for (i = 0; i < NV; i++) t[i] = Math.min(this.NXs[i] * l - e + this.M.noise[i] * 0.22 - 0.10 * Math.sin(this.M.XY[i * 2 + 1] * 7 + this.seed), this.N[i] + 0.05, (side > 0 ? 0.42 : 0.28) - this.N[i]); c.fillStyle = col; c.globalAlpha = 0.9; c.beginPath(); if (outline(c, this, t, null, 0)) c.fill(); c.globalAlpha = 1; };      // light edge: uneven and broken

  // =================================================================== the whole head at 0/0
  // under = skin, folds, nose, hair behind · then the living parts (eyes, mouth, tears) · over = brows, hair, beard, hat, glasses.
  // under and over are painted once per state of the muscles and the turn and kept; the living parts are painted every time.
  var COV = /pilot|helmet|hood|knight|headscarf/;
  Head.prototype.under = function (c, o) {
    var dir = this.dir, s = this.s; this.hatBack(c); this.hair(c, true, o.noBack ? 0 : null); if (!COV.test(this.d.hat || '')) this.ear(c, dir);
    this.planes(c, this, this.L, this.rs, { edge: this.rs[0], ew: 0.018 * s }); this.flush(c); this.brush(c); this.skinMarks(c); this.powder(c, dir); this.fold(c, true); if (Math.abs(this.yaw) > 0.16) this.nearHalf(c, -dir, dir > 0 ? { j1: MID + 3 } : { j0: MID - 3 });      // the nose covers what is behind it
    if (o.rim !== false) { this.edgeL(c, '#e07a42', -1); this.edgeL(c, o.rim || '#ffe2a8', 1); } this.powder(c, -dir); this.fold(c, false); this.nose(c);
  };
  Head.prototype.far = function (c, f) { if (Math.abs(this.yaw) <= 0.16) { f(); return; } var b = this.s * 6; c.save(); c.beginPath(); c.rect(-b, -b, b * 2, b * 2); this.half(c, -this.dir); c.clip('evenodd'); f(); c.restore(); };
  Head.prototype.over = function (c) {
    var d = this.d, dir = this.dir, cov = COV.test(d.hat || ''), i, self = this; this.extra(c); this.far(c, function () { self.brow(c, dir); self.glasses(c, dir); }); this.brow(c, -dir); this.glasses(c, -dir);
    if (!cov) { for (i = 0; i < NV; i++) this.hl[i] = this.L[i] * (this.d.wavy ? 0.42 : 0.86) + 0.05 * Math.sin(this.M.XY[i * 2] * 14 + this.M.XY[i * 2 + 1] * 5); this.planes(c, this, this.hl, this.rh, { mask: this.hm }); if (/curly|long|bob/.test(d.hairStyle || '') && (!d.hat || d.hat === 'none' || d.hat === 'crown')) { var hm = this.hm; this.shell(c, d.hairStyle === 'curly' ? 0.13 : 0.09, function (a, y, f, x, n) { return hm[n] - 0.04; }, this.rh); } }
    this.beardF(c); if (!cov && !/long|bob/.test(d.hairStyle || '')) this.ear(c, -dir); if (d.hairStyle === 'strand') { this.scarfF(c); this.hatFront(c); this.hair(c, false); } else { this.hair(c, false); this.rollers(c); this.scarfF(c); this.hatFront(c); } this.creole(c); this.gogg(c); this.visorF(c); this.trim(c);
  };
  // where no body follows, the neck runs out softly instead of ending in a cut (o.fade: 1 = always, 0 = never; without it: when the caller gave no neckTo)
  function neckEnd(c, y1, s, o) { if (o.fade == null ? o.neckTo != null : !o.fade) return; var g = c.createLinearGradient(0, y1 - 0.62 * s, 0, y1 - 0.04 * s); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,1)'); c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(-4 * s, y1 - 0.62 * s, 8 * s, 2 * s); c.restore(); }
  Head.prototype.stateKey = function (o) { var k, a = [Math.round(this.s * 4), Math.round(this.yaw * 80), Math.round(this.pt * 60), this.lx, this.lod, o.noBack ? 1 : 0, o.rim], w = this.cw; for (k in w) a.push(Math.round(w[k] * (/jaw|puck|strt/.test(k) && this.lev > 0.01 ? 9 : 22))); ['low', 'wet', 'red', 'pale', 'sore'].forEach(function (n) { a.push(Math.round((this.v[n + 'L'] || 0) * 9), Math.round((this.v[n + 'R'] || 0) * 9)); }, this); return a.join(); };
  Head.prototype.sheet = function (n, W, H, k, f, oy) { var cv = this[n]; if (!cv) cv = this[n] = document.createElement('canvas'); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; this[n + 'k'] = null; } if (this[n + 'k'] !== k) { var g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.translate(W / 2, oy); f(g); this[n + 'k'] = k; } return cv; };
  Head.prototype.prep = function (s, o) { this.s = s; this.lx = num(o.light, -1) < 0 ? -1 : 1; this.lod = o.detail === 0 || s < 26 ? 2 : s < 62 ? 1 : 0; this.tol = Math.max(0.4, s * 0.012); this.still = !!o.still; this.move(o, s, this.still); if (this.d.roar) { var rq = Math.round(cl(this.m('red', 1) + (this.expr === 'angry' ? 0.6 * this.k * cl(this.cw.brDnL, 0, 1) : 0), 0, 1) * 8); if (rq !== this.rq) { this.rq = rq; this.rs0 = this.rs0 || this.rs; this.rs = rq ? ramp(mix(this.skin, '#b5382a', rq * 0.062)) : this.rs0; } } if (exOf(this.expr).side && this.dir !== this.aimDir && !this.via) { this.aim(exOf(this.expr), this.k, this.still || this.aimDir == null); this.move(o, s, this.still); } };
  Head.prototype.wind = function () { return this.still ? 0 : Math.round(Math.sin(this.t * 1.3) * 2.5); };
  // everything that can be seen in the picture, rounded to what the eye can tell apart
  Head.prototype.lifeKey = function (o) {
    var a = [this.stateKey(o)], k, w = this.cw, h = this.hd, st = this.still, f = Math.floor(this.t * 24); ['lid', 'lwDn', 'pres', 'skew', 'pup'].forEach(function (n) { a.push(Math.round(this.m(n, -1) * 40), Math.round(this.m(n, 1) * 40)); }, this); ['jaw', 'puck', 'strt', 'lcUp', 'lcDn', 'upUp', 'chUp'].forEach(function (n) { a.push(Math.round(w[n + 'L'] * 45), Math.round(w[n + 'R'] * 45)); });
    a.push(Math.round((this.sway || 0) * 160), Math.round(this.gx * 45), Math.round(this.gy * 45), Math.round(this.quiv * 5), st ? 0 : Math.round(this.bl * 40), Math.round(this.burst * 20), Math.round(cl(this.lag, -0.5, 0.5) * 25), this.wind(), Math.round(this.gog * 40), Math.round(this.vz * 50), Math.round(this.sc * 30)); for (k in h) a.push(Math.round(h[k] * 160));
    if (this.d.beard && this.d.beard !== 'stubble' && !st && /guilt|worried|scared|sly|sad/.test(this.expr) && Math.sin(this.t * 1.7) > 0) a.push('m' + f); if (this.cryT > 0.02 && !st) a.push('c' + f); if (this.sw > 0 && o.neck !== false && !st) a.push('s' + f); if (this.d.clockEye && !st) a.push('u' + Math.floor(this.t * 2)); if (this.kind && !st && this.lev > 0) a.push('v' + f); return a.join();
  };
  // the picture is only as large as this person needs: [half width, up, down] in s
  Head.prototype.size = function (o) { var d = this.d, h = d.hat, l = /long|braid|bob|ponytail/.test(d.hairStyle || ''), w = this.F.wide || 1; if (this.kind === 'elephant') return [2.5, 1.9, Math.max(2.35, o.neck === false ? 0 : num(o.neckTo, 1.95) + 0.05)]; return [(d.badge ? 2.0 : h === 'straw' ? 2.35 : h === 'pirate' ? 2.0 : h === 'tophat' ? 1.85 : this.kind ? 1.75 : l || d.trunk ? 1.95 : 1.72) * Math.max(1, w), h === 'tophat' ? Math.max(2.3, num(d.topH, 1.95) + 0.5) : this.kind ? 2.0 : (h === 'crown' || h === 'pirate' || h === 'captain' || d.hairStyle === 'bun' || d.hairStyle === 'spiky' || d.hairStyle === 'curly' || d.hairStyle === 'rollers' ? 2.1 : 1.84) * Math.max(1, this.F.high || 1), Math.max(d.trunk || l ? 2.3 : d.beard === 'full' ? 2.0 : 1.6, o.neck === false ? 0 : num(o.neckTo, 1.95) + 0.05)]; };
  Head.prototype.paint = function (c, s, o, W, H, oy) {
    stat.paths = 0; if (!W) this.prep(s, o); if (this.pm && W) { this.paintP(c, s, o); return; }
    var hd = this.hd, dir = this.dir, q = exOf(this.expr), self = this, ky = W ? this.stateKey(o) : null; this.lazy = false;
    if (ky && this.posed && ky !== this.posed && !this.still && !this.kind && this.t - this.layT < 0.075 && this.t >= this.layT && Math.abs(this.yaw - this.layY) < 0.03 && this.layS === s) { ky = this.posed; this.lazy = true; }      // skin and hat follow at half the pace of eyes and mouth
    if (!ky || ky !== this.posed) { this.pose(); this.posed = ky; this.layT = this.t; this.layY = this.yaw; this.layS = s; }
    c.save(); c.translate((hd.fwd * 0.05 - hd.back * 0.06) * dir * s, -hd.up * s + this.burst * 0.02 * s); if (o.neck !== false && !o.onlyBack) { this.neck(c, o); if (W) neckEnd(c, num(o.neckTo, 1.95) * s, s, o); } c.rotate(num(o.roll, 0) + hd.tl * dir + (this.sway || 0));
    if (o.onlyBack) { this.hair(c, true, 1); c.restore(); return; }
    var lg = Math.round(cl(this.lag, -0.5, 0.5) * 25); function lay(n, k, f) { if (!W) { f(c); return; } var cv = self.sheet(n, W, H, k, f, oy); c.drawImage(cv, -W / 2, -oy); }
    lay('uv', ky + '|' + lg, function (g) { self.under(g, o); });
    this.far(c, function () { self.eye(c, dir); }); if (Math.abs(this.yaw) > 0.3) { var mt = this.rt, mi; for (mi = 0; mi < NV; mi++) mt[mi] = this.N[mi]; c.save(); c.beginPath(); outline(c, this, mt, null, 0.004); c.clip(); this.mouth(c); c.restore(); } else this.mouth(c); this.beardF(c, 1);      // the mouth never leaves the outline of the face
    this.eye(c, -dir); this.tears(c);
    lay('ov', ky + '|' + lg + '|' + this.wind() + '|' + Math.round(this.gog * 40) + (this.d.hat === 'knight' ? '|v' + Math.round(this.vz * 50) + (this.vz > 0.75 ? '|' + Math.round(this.gx * 20) + (this.bl > 0 && !this.still ? 'b' : '') : '') : '') + '|' + Math.round(this.sc * 30) + (this.d.clockEye && !this.still ? '|' + Math.floor(this.t * 2) : ''), function (g) { self.over(g); });
    c.restore(); this.count = stat.paths;
  };
  // =================================================================== drawing: painted again only when something visible changed (at most 24 times a second); breath and trembling move the finished picture
  Head.prototype.draw = function (ctx, x, y, s, o) {
    o = o || {}; try {
      if (!ctx || !(s > 0)) return false; if (s === 1) { s = 44.1; y += 2.6; if (o.neck == null) { var q = {}, z; for (z in o) q[z] = o[z]; q.neck = false; o = q; } }                          // STAGE units
      if (this.d.tint && !o.tint) { var qt = {}, zt; for (zt in o) qt[zt] = o[zt]; qt.tint = this.d.tint; qt.tintA = this.d.tintA; o = qt; }      // bronze from hat to neck
      var k = 1; if (ctx.getTransform) { var m = ctx.getTransform(); if (m) k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1; } if (s * k > 300) k = 300 / s; var px = Math.round(s * k * 4) / 4 || 1; k = px / s;
      if (typeof document === 'undefined' || o.direct) { ctx.save(); ctx.translate(x, y); this.paint(ctx, s, o); ctx.restore(); return true; }
      var pn = this.painted(o), e = exOf(this.expr), z4 = pn ? [2.3, 1.9, 2.4] : this.size(o), W = Math.ceil(px * z4[0]) * 2, oy = Math.ceil(px * z4[1]), H = oy + Math.ceil(px * z4[2]), nm = o.onlyBack ? 'cb' : 'cv', cv = this[nm], tick = o.still ? -1 : Math.floor(this.t * (px > 60 ? 24 : 12) + (this.phase == null ? (this.phase = (turnNo++ % 2) * 0.5) : this.phase)), ok = [W, H, num(o.turn, 0.5), o.flip ? 1 : 0, num(o.light, -1), o.tint, o.tintA, o.rim, o.fade, num(o.pitch, 0), Math.round(num(o.roll, 0) * 160), o.neck, o.neckTo, o.noBack, o.detail, o.key, pn].join('|');
      if (!cv) cv = this[nm] = document.createElement('canvas'); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; this[nm + 'k'] = null; }
      if (this[nm + 'k'] == null || o.still || this[nm + 't'] !== tick || this[nm + 'o'] !== ok) {
        this[nm + 't'] = tick; this[nm + 'o'] = ok; this.prep(px, o); var key = ok + this.lifeKey(o);
        if (key !== this[nm + 'k']) { this[nm + 'k'] = key; var c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.translate(W / 2, oy); this.paint(c, px, o, W, H, oy); if (this.lazy) this[nm + 'k'] = ''; if (o.tint) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = cl(num(o.tintA, 0.25), 0, 1); c.fillStyle = o.tint; c.fillRect(0, 0, W, H); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; } }
      }
      var br = o.still ? 0 : Math.sin(this.t * 1.5 * num(e.br, 1)) * 0.006 * s, tr = e.tremble && !o.still ? Math.sin(this.t * 61) * 0.005 * s * this.k : 0; ctx.drawImage(cv, x + tr - W / 2 / k, y + br - oy / k, W / k, H / k); return true;
    } catch (e2) { fail(e2); return false; }
  };
  Head.prototype.back = function (ctx, x, y, s, o) { var q = {}, z; for (z in o || {}) q[z] = o[z]; q.onlyBack = 1; return this.draw(ctx, x, y, s, q); };
  function fail(e) { if (!api.lastError && root.console && root.console.error) root.console.error('[face]', e); api.lastError = e; }
  // =================================================================== API
  function me() { return this; } function no() { return false; } var none = { set: me, listen: me, look: me, talk: me, goggles: me, visor: me, scarf: me, step: me, draw: no, back: no, expr: 'neutral' };
  var TOY = { skin: '#dba878', hair: '#2a1408', hairStyle: 'short', beard: 'moustache', hat: 'tophat', accent: '#f0c23a', age: 0.3, toy: 1 };
  var ALT = { cat: 'gatto', mouse: 'topo', voice: 'voce', toy: 'sette', robot: 'b4', gran_corsaro: 'corsaro_grande', captain: 'capitano' };
  function born(cast) {
    var o = typeof cast === 'string' ? CAST[cast] || CAST[ALT[cast]] || { id: cast } : cast || {}, k = o.rig || o.kind || o.id, d = {}, z; if (k === 'gatto') k = 'cat'; if (k === 'voice' || k === 'voce') k = 'radio'; if (k === 'topo') k = 'mouse';
    if (k === 'elephant' || o.trunk) return new Spec(o, 'elephant'); if (k === 'cat' || k === 'radio' || k === 'mouse') return new Spec(o, k);
    if (k === 'toy' || k === 'robot') { d = k === 'toy' ? { id: 'toy' } : { id: 'robot', skin: '#86b8a4', hair: '#33584c', hairStyle: 'bald', metal: 1, bot: 1, iris: '#ffd24a' }; if (k === 'toy') for (z in TOY) d[z] = TOY[z]; for (z in o) if (o[z] != null && z !== 'kind') d[z] = o[z]; return new Head(d); }
    return new Head(o);
  }
  // =================================================================== the two teachers, painted: the same muscles move the layers of the boss heads (art-src/face/teachers.js)
  // The painter's coordinates look to the left; the point 475/366 (behind the eyes) is the origin of the head. Until all layers are there, and for anybody with changed clothes, the drawn head stays.
  var PM = { aaron: { p: 'a', u: 1 / 216, t: [0.985, 0.92], st: 342, sw: 150, tb: 1 }, francesco: { p: 'f', u: 1 / 209, t: [0.92, 0.88], st: 346, sw: 100 } }, PIC = {}, OPEN = [1.1, 0.9, 0.72, 0.56, 0.40, 0.24, 0.05];
  var ELSE = { smile: ['smug'], smug: ['smile'], sad: ['grim'], ajar: ['open'], open: ['shout'], round: ['open', 'shout'], grin: ['shout'], press: [], grim: ['sad'] };      // stand-ins for shapes that are not painted yet
  function clock() { return typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000; }
  function warm(S, id) {                                                               // unpack every picture and draw it once out of sight, a few at a time, so that no running shot has to wait for it
    var l = Object.keys(S.im).map(function (k) { return S.im[k].img; }), cv = document.createElement('canvas'), g, i = 0; cv.width = cv.height = 420; g = cv.getContext('2d');
    function some() { var t = clock(); try { while (i < l.length && clock() - t < 0.004) { g.clearRect(0, 0, 420, 420); g.drawImage(l[i++], 0, 0); } } catch (e) { i++; } if (i < l.length) setTimeout(some, 8); else setTimeout(play, 8); }
    var h = null, v = 0; function play() { try { h = h || born(id); h.pm = true; h.draw(g, 210, 210, 150, { turn: v % 2 ? 1 : 0.6 }); h.set(['happy', 'sad', 'angry', 'laugh'][v % 4], { hard: 1 }); } catch (e) { v = 9; } if (++v < 4) setTimeout(play, 8); else S.ok = true; }      // a rehearsal: the first draw of a head is the slow one
    var n = 0; function one() { if (n >= l.length) return some(); var m = l[n++]; if (m.decode) m.decode().then(one, one); else one(); } one();
  }
  function pics(id) {                                                              // asks for the layers; {ok: all there, im: {name: entry}}
    var m = PM[id], I = RB.artIndex, S = PIC[id], k, n = 0, e, f = 0; if (S && S.ok) return S; if (!m || !I || !RB.paint || !RB.paint.art) return null; S = PIC[id] = PIC[id] || { ok: false, im: {} };
    for (k in I) { var q = [].concat(m.p).filter(function (p) { return k.indexOf('face/' + p + '_') === 0; })[0], nm; if (!q || m.hat && k.indexOf('_hat') > 0 && k.slice(-m.hat.length) !== m.hat) continue; nm = Array.isArray(m.p) ? k.slice(5) : k.slice(7); n++; e = S.im[nm]; if (e) { f++; continue; } e = RB.paint.art(k); if (e.ready && e.img) { S.im[nm] = { img: e.img, w: e.w, h: e.h, px: e.px, py: e.py }; f++; } }
    if (n > 20 && f === n && !S.warm) { S.warm = 1; warm(S, id); } return S;
  }
  // The drawn heads: their first pictures are slow as well. A few are made out of sight, then everybody of this scene who is not painted: the shape of the head stays in SHAPES, so make() is cheap later.
  var DRYQ = [], DRYD = {}, dryG = null, dryN = 0, FEW = ['toni', 'pina', 'marju', 'rita', 'corsaro', 'speranza'];
  function dry(l) {
    if (typeof document === 'undefined') return; var idle = !DRYQ.length;
    (dryN ? [] : FEW).concat(l).forEach(function (q) { var k = typeof q === 'string' ? q : JSON.stringify(q); if (!DRYD[k]) { DRYD[k] = 1; DRYQ.push(q); } }); dryN = 1; if (idle && DRYQ.length) setTimeout(dryOne, 0);
  }
  function dryOne() {
    var q = DRYQ[0]; if (!dryG) { dryG = document.createElement('canvas'); dryG.width = dryG.height = 420; dryG = dryG.getContext('2d'); }
    try { var n = DRYQ.length % 2, h = born(q); h.pmNo = 1; h.set(n ? 'angry' : 'worried', { hard: 1 }); h.draw(dryG, 210, 210, n ? 90 : 150, { turn: n ? 0.6 : -0.6 }); } catch (e) { fail(e); }
    DRYQ.shift(); if (DRYQ.length) setTimeout(dryOne, 12);
  }
  api.files = function (q) { var id = q && q.id || q, m = PM[id = PM[id] ? id : ALT[id] || id], I = RB.artIndex; if (!m || !I) return []; return Object.keys(I).filter(function (k) { return [].concat(m.p).some(function (p) { return k.indexOf('face/' + p + '_') === 0; }) && !(m.hat && k.indexOf('_hat') > 0 && k.slice(-m.hat.length) !== m.hat); }); };      // the pictures of a painted head
  api.preload = function (l) {                                                     // names or cast objects of the scene → Promise(true when the painted heads are there and the drawn ones have been rehearsed)
    var t0 = clock(), rest = []; l = [].concat(l || []).map(function (q) { var id = q && q.id || q; id = PM[id] ? id : ALT[id] || id; if (PM[id]) return id; if (typeof q === 'object' && q || CAST[id]) rest.push(q); return id; }).filter(function (q) { return PM[q]; }); dry(rest); function all() { return l.every(function (q) { var s = pics(q); return s && s.ok; }) && !DRYQ.length; }
    return typeof Promise === 'undefined' ? null : new Promise(function (ok) { (function look() { var a = false; try { a = all(); } catch (e) { fail(e); } if (a || !RB.artIndex || clock() - t0 > 6) ok(a); else setTimeout(look, 60); })(); });
  };
  Head.prototype.painted = function (o) {                                          // decided only at a cut: first picture, set({hard}), or after a pause
    var id = this.d.id, m = PM[id], C, S, now = clock(), gap = now - (this.pmT || -9) > 0.3; if (!m || this.pmNo || o.direct || typeof document === 'undefined') return false;
    if (this.pm == null) { C = CAST[id]; if (['hat', 'hairStyle', 'beard', 'ghost', 'metal', 'stone', 'child'].some(function (k) { return (this.d[k] || '') !== (C[k] || ''); }, this)) { this.pmNo = 1; return false; } }
    this.pmT = now; S = this.pm ? PIC[id] : pics(id); if (!this.pm && (gap || this.cut)) this.pm = !!(S && S.ok); if (gap || this.cut) this.vwC = 1; this.cut = 0; return !!this.pm;
  };
  Head.prototype.paintP = function (c, s, o) {
    if (Array.isArray(PM[this.d.id].p)) return this.paintQ(c, s, o);
    var id = this.d.id, m = PM[id], im = PIC[id].im, self = this, w = this.cw, hd = this.hd, dir = this.dir, near = -dir, k = s * m.u, tx = m.t[0], ty = m.t[1], i, still = this.still, t = this.t;
    function M(n, sd) { return self.m(n, sd); } function av(n) { return w[n + 'L'] != null ? (w[n + 'L'] + w[n + 'R']) / 2 : (M(n, 1) + M(n, -1)) / 2; } function X(x) { return (x - 475) * tx; } function Y(y) { return (y - 366) * ty; }
    function lay(n, a) { var e = im[n]; if (!e || a <= 0.01) return; c.globalAlpha = a == null ? 1 : Math.min(1, a); c.drawImage(e.img, -e.px, -e.py, e.w, e.h); c.globalAlpha = 1; }
    function part(n, x0, x1, sh, dy, piv) { var e = im[n], f = e.img.width / e.w, a = cl(X(x0) + e.px, 0, e.w), b = cl(X(x1) + e.px, 0, e.w); if (b - a < 1) return; c.save(); c.transform(1, sh, 0, 1, 0, dy - sh * X(piv)); c.drawImage(e.img, a * f, 0, (b - a) * f, e.img.height, a - e.px, -e.py, b - a, e.h); c.restore(); }      // a piece of a layer, moved and slanted about x = piv
    var rage = sm(0.40, 0.85, this.rr || 0), jaw = av('jaw'), sgn = av('lcUp') - av('lcDn'), skew = Math.abs(w.lcUpL - w.lcUpR), pk = av('puck'), mo;
    // which mouth: the lower face is one painting per shape; it changes at most every 70 ms, as in drawn animation
    if (rage > 0.5) mo = jaw > 0.95 ? 'r:shout' : jaw > 0.40 ? 'r:snarl' : ''; else if (this.expr === 'angry' && this.lev < 0.05) mo = 'grim'; else if (jaw > 0.58) mo = sgn > 0.45 ? 'grin' : pk > 0.2 ? 'round' : 'shout'; else if (jaw > 0.27) mo = sgn > 0.45 ? 'grin' : pk > 0.35 ? 'round' : 'open'; else if (jaw > 0.09 && jaw < 0.26 && sgn < -0.10 && this.lev < 0.05) mo = 'sad'; else if (jaw > 0.09) mo = sgn > 0.55 ? 'smile' : pk > 0.4 ? 'round' : 'ajar'; else if (sgn > 0.36) mo = skew > 0.4 ? 'smug' : 'smile'; else if (sgn < -0.28) mo = av('brDn') > 0.5 ? 'grim' : 'sad'; else if (av('brDn') > 0.7) mo = 'grim'; else mo = av('pres') > 0.45 ? 'press' : '';
    if (!still && this.moT != null && t - this.moT < 0.07 && t >= this.moT) mo = this.mo; else if (mo !== this.mo) { this.mo = mo; this.moT = t; }
    function mouth(n) { if (n.slice(0, 2) === 'r:') return 'r_' + n.slice(2); if (im['m_' + n]) return 'm_' + n; return (ELSE[n] || []).map(function (q) { return 'm_' + q; }).filter(function (q) { return im[q]; })[0]; }
    var mn = mo ? mouth(mo) : null; if (mo === 'ajar' && !im.m_ajar && jaw < 0.19) mn = null; var ch = -8 * cl(av('ckUp'), 0, 1);
    c.save(); c.imageSmoothingQuality = 'high'; c.translate((hd.fwd * 0.05 - hd.back * 0.06) * dir * s, -hd.up * s + this.burst * 0.02 * s);
    if (o.neck !== false && !o.onlyBack) { c.save(); c.scale(dir > 0 ? -k : k, k); c.beginPath(); c.rect(-900, -900, 1800, 900 + num(o.neckTo, 1.95) / m.u); c.clip(); lay('neck'); c.restore(); neckEnd(c, num(o.neckTo, 1.95) * s, s, o); }
    c.rotate(num(o.roll, 0) + hd.tl * dir + (this.sway || 0) + this.pt * 0.62 * dir); c.scale(dir > 0 ? -k : k, k);
    if (!o.noBack) lay('back'); if (o.onlyBack) { c.restore(); return; }
    lay('skin'); lay('skinr', Math.max(rage, 0.30 * cl(av('red'), 0, 1))); if (mn) lay(mn);
    // eyes: white and lids are painted for seven openings, the iris moves behind the lid
    var tot = this.gx + (this.hq && this.hq.g ? this.hq.g[0] * this.hk * dir : 0), lx = cl(-dir * tot * 0.95 - 0.28, -1.05, 1.0), ly = cl((this.gy + (this.hq && this.hq.g ? this.hq.g[1] * this.hk : 0)) * 0.9, -1, 1), bl = this.bl > 0 && !still ? Math.sin(Math.min(1, this.bl / 0.18) * PI * 0.5) : 0;
    [-near, near].forEach(function (sd) {
      var fr = sd !== near, lid = Math.max(0, M('lid', sd)), op = Math.max(0, 0.78 * Math.min(1, lid) + 0.8 * Math.max(0, lid - 1) - 0.17 * cl(M('low', sd), 0, 1)) * (1 - bl), n, b = 0, W = fr ? 62 : 104, cx0 = fr ? 290 : 426, H, ov; if (rage > 0.5) { n = op > 0.3 ? 'eyr0' : 'eyr1'; ov = op > 0.3 ? 0.62 : 0.05; } else { for (i = 1; i < OPEN.length; i++) if (Math.abs(OPEN[i] - op) < Math.abs(OPEN[b] - op)) b = i; n = 'eye' + b; ov = OPEN[b]; }
      if (!im[n]) return; part(n, fr ? 200 : 338, fr ? 338 : 560, 0, 0, 0); if (ov < 0.2) return; H = W * 0.42 * ov * (fr ? 0.95 : 1); var q = fr ? -1 : 1, e = im.iris, r = W / 104, lsh = 0.050 * W;
      c.save(); c.beginPath(); shape(c, [[-0.50, 0.13], [-0.36, -0.12], [-0.12, -0.46], [0.14, -0.50], [0.36, -0.26], [0.50, 0.02], [0.34, 0.34], [0.06, 0.52], [-0.22, 0.42], [-0.42, 0.22]].map(function (p, j) { return [X(cx0 + q * p[0] * W * 0.97), Y(366 + p[1] * H * (j < 6 ? 1.1 : 0.95) + (j < 6 ? lsh : -0.01 * W))]; })); c.clip();
      var pw = 1 + 0.12 * cl(M('pup', sd), -1, 1), ix = X(cx0 + (lx * 0.17 + 0.01 * q) * W), iy = Y(366 + ly * H * 0.25 - H * 0.03), ew = e.w * r * pw, eh = e.h * r * pw; c.drawImage(e.img, ix - ew / 2, iy - eh / 2, ew, eh); c.restore();
    });
    this.tearsP(c, X, Y, im, [[[424, 394], [430, 414], [436, 440], [440, 470], [442, 500], [441, 530], [437, 560], [430, 590], [420, 618], [406, 644], [390, 664]], [[284, 388], [277, 400], [270, 412], [264, 425], [259, 438], [256, 452], [254, 465], [253, 478], [253, 490], [253, 500], [254, 510]]], 1); lay('furrow', rage);
    [-near, near].forEach(function (sd) {                                          // brows: inner and outer end move on their own
      var fr = sd !== near, dn = M('brDn', sd), up = M('brIn', sd), ou = M('brOut', sd), bi = 32 * dn - 26 * up - 6 * ou, bo = -10 * dn + 12 * Math.max(0, up - ou) - 24 * ou, a = fr ? 318 : 376, b = fr ? 258 : 506; bi = cl(bi, -28, 36); bo = cl(bo, -30, 26); if (m.tb && bi + bo < 0 && bo > -14) { bi = bi * 0.45 + 4; bo += 9; } else if (m.tb) { bi = Math.max(bi, -13); bo = Math.max(bo, -15); } if (fr) bo = Math.max(bo * 0.5, -8);      // under the peak of a cap a sad brow falls outside instead of rising inside
      part('brows', fr ? 200 : 345, fr ? 345 : 560, (bo - bi) / (b - a) / tx, bi * ty, a);
    });
    if (!im.neck) return c.restore(); var ml = cl(28 * sgn + 24 * av('upUp') + 14 * jaw + (this.lev > 0.01 ? 5 * this.vis[0] : 0) + (/guilt|scared|worried/.test(this.expr) && !still ? 4 * Math.sin(t * 19) : 0), -30, 48), my = -5 * av('upUp') + (mo === 'smile' || mo === 'grin' ? -2 : 0); part('stache', 100, m.st, ml / m.sw / tx, my, m.st); part('stache', m.st, 600, -ml / m.sw / tx, my, m.st);
    if (im.glasses) { c.save(); c.translate(0, ch * 0.25 - 3 * cl(av('noWr'), 0, 1)); lay('glasses'); c.restore(); } lay('front'); c.restore();
  };
  Head.prototype.water = function (c, line, p, v, fade, far, z) {                     // wet skin: darker and warmer than the dry skin, a soft light on the left edge; the drop is heavy at the bottom
    z = z || 1.15; var w = (far ? 9 : 13) * z, i, a; if (line.length > 3) { stroke(c, line, w, '#8c4a3e', 0.30 * fade, 0.25, 0.25); stroke(c, shift(line, w * 0.10, 0), w * 0.55, '#f3cda8', 0.45 * fade, 0.3, 0.3); [[0.06, 0.30], [0.46, 0.70]].forEach(function (g) { a = line.slice(Math.floor(g[0] * line.length), Math.ceil(g[1] * line.length)); if (a.length > 2) stroke(c, shift(a, -w * 0.18, 0), w * 0.26, '#fffaf0', 0.75 * fade, 0.5, 0.5); }); }
    if (!p) return; var r = (far ? 7.5 : 11) * z, x = p[0], y = p[1], dx = (v[0] - x) * 0.5; c.save(); c.globalAlpha = fade;
    function drop(k, ox, oy, col) { var R = r * k; c.fillStyle = col; c.beginPath(); c.moveTo(x + ox + dx, y + oy - R * 2.3); c.bezierCurveTo(x + ox + R * 0.35, y + oy - R * 1.2, x + ox + R, y + oy - R * 0.5, x + ox + R, y + oy + R * 0.2); c.bezierCurveTo(x + ox + R, y + oy + R * 1.35, x + ox - R, y + oy + R * 1.35, x + ox - R, y + oy + R * 0.2); c.bezierCurveTo(x + ox - R, y + oy - R * 0.5, x + ox - R * 0.35 + dx * 0.5, y + oy - R * 1.2, x + ox + dx, y + oy - R * 2.3); c.fill(); }
    drop(1.12, 1.5, 2.5, 'rgba(96,42,48,0.55)'); drop(1, 0, 0, '#c98f74'); drop(0.74, r * 0.12, r * 0.30, '#f6d9b8'); c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(x - r * 0.42, y - r * 0.30, r * 0.22, r * 0.42, 0.35, 0, 7); c.fill(); c.restore();
  };
  Head.prototype.tearsP = function (c, X, Y, im, trk, wet) {                                 // the same water as on the drawn heads, on the painted cheeks
    if (this.cryT < 0.02 || this.lod > 1) return; var self = this, u = 230, tw = (PM[this.d.id] || {}).tw, T = this.cryT + 0.10, fade = this.expr === 'cry' ? 1 : cl(this.cryT / 1.5, 0, 1), brd = this.d.beard === 'full';
    (trk || [[[430, 390], [440, 412], [452, 440], [462, 470], [470, 500], [474, 530], [470, 560], [460, 590], [444, 620], [424, 650], [404, 680]], [[280, 386], [273, 396], [267, 408], [262, 421], [258, 435], [255, 450], [253, 464], [252, 478], [252, 490], [252, 500], [252, 510]]]).forEach(function (tr, n) {
      var t = T - n * 1.1, end = n ? 7 : brd ? 5 : 9.6, cyc = 3.9 + n * 0.7, h, q, p, v, line = []; if (t < 0) return; q = t % cyc * (brd ? 0.75 : 1); function pos(v) { var i = Math.floor(v), f = v - i, a = tr[i], b = tr[Math.min(10, i + 1)]; return [X(lerp(a[0], b[0], f)), Y(lerp(a[1], b[1], f))]; }
      h = self.still ? (brd ? 4.1 : 6.2) : Math.min(end, q < 0.35 ? 1.4 * q : q < 1.25 ? 0.5 + 3.6 * Math.pow((q - 0.35) / 0.9, 1.7) : q < 1.75 ? 4.1 + 0.25 * (q - 1.25) : 4.23 + 6 * Math.pow((q - 1.75) / 1.1, 1.6)); for (v = 0; v <= (t > cyc || self.still ? end : h); v += 0.4) line.push(pos(v));
      if (wet) { self.water(c, line, h < end - 0.02 ? pos(h) : null, h < end - 0.02 ? pos(Math.max(0, h - 0.6)) : null, fade, n, tw); return; }
      if (line.length > 3) { stroke(c, line, 0.050 * u, '#8a4f42', 0.42 * fade, 0.06, 0.15); [[0.04, 0.24], [0.30, 0.44], [0.52, 0.80]].forEach(function (g) { var a = line.slice(Math.floor(g[0] * line.length), Math.ceil(g[1] * line.length)); if (a.length > 2) stroke(c, shift(a, -2, 0), 0.015 * u, '#fdf0dc', 0.9 * fade, 0.4, 0.4); }); }
      if (h < end - 0.02) { p = pos(h); v = pos(Math.max(0, h - 0.5)); stroke(c, [v, [(v[0] + p[0]) / 2, (v[1] + p[1]) / 2], p, [p[0], p[1] + 6]], 14, '#d9a27c', 0.7 * fade, 0.7, 0.22); stroke(c, [[p[0] - 3, p[1] - 9], [p[0] - 4, p[1] - 2], [p[0] - 2, p[1] + 4]], 5, '#ffffff', 0.95 * fade, 0.6, 0.3); }
    });
  };
  // =================================================================== the people of the story, painted in two views (three-quarter, profile): art-src/face/_people.js. Lids, brows, mouth and jaw follow the same muscles as the drawn head.
  X2('rider', { p: ['r', 'rs'], u: 1 / 212, t: [0.985, 0.92], ey: [[290, 66, 0.04], [426, 106, -0.02]], gog: 184, scarf: 205, iw: 106 });
  X2('nonna', { p: ['n', 'ns'], u: 1 / 212, t: [0.985, 0.92], ey: [[290, 62, 0.04], [426, 100, -0.02]], iw: 100, slip: [-10, 26] });
  X2('guze', { p: ['g', 'gs'], u: 1 / 212, t: [0.985, 0.92], ey: [[290, 62, 0.04], [426, 94, -0.02]], iw: 94, st: [322, 100, 232, 110] });
  X2('mila', { p: ['m', 'ms'], u: 1 / 212, t: [0.985, 0.92], ey: [[290, 70, 0.04], [426, 112, -0.02]], iw: 112 });
  ['corsaro_grande', 'capitano'].forEach(function (id, i) { X2(id, { p: ['c', 'cs'], u: 1 / 212, t: [0.985, 0.92], ey: [[290, 62, 0.04], [426, 96, -0.02]], iw: 96, st: [322, 110, 226, 120], bd: 1, tw: 1.45, tr: [[[[414, 392], [412, 412], [410, 440], [408, 470], [406, 500], [404, 530], [403, 560], [402, 590], [401, 618], [400, 644], [399, 664]], [[284, 388], [278, 402], [272, 418], [267, 434], [263, 450], [261, 464], [260, 478], [260, 492], [261, 506], [262, 520], [264, 534]]], [[[314, 392], [313, 414], [312, 440], [310, 470], [309, 500], [308, 530], [307, 560], [306, 590], [305, 620], [304, 645], [303, 660]]]], hat: i ? 'hatC' : 'hatP' }); });      // one man, two hats
  var DROP = { grin: 22, laugh: 70, cry: 40, scared: 30, snarl: 40, yuck: 6, ajar: 9, open: 33, round: 47 };      // how far each mouth takes the beard down
  // lids as they are painted: [upper, lower, slant (+ anger, - grief), arc]
  var LIDS = [[1.42, 1.12, 0, 0], [1, 1, 0, 0], [0.92, 0.55, 0, 0.05], [0.72, 0.90, 0, 0], [0.33, 0.85, 0, 0], [0.50, 0.42, 0, 0.12], [0, 0, 0, 0.45], [0, 0, 0, -0.12], [0.85, 0.90, -0.7, 0], [0.58, 0.70, -0.8, 0], [0.34, 0.45, -0.8, 0], [1.12, 0.85, 1.0, 0], [0.60, 0.55, 0.9, 0], [1.32, 1.1, -0.4, 0]];
  // mouths as points in the space of the muscles: jaw, corners (+ up), stretched, nose and lip pulled up, pursed, one-sided, pressed
  var MV = { calm: [0, 0.06, 0, 0, 0, 0, 0], hint: [0.02, 0.40, 0, 0, 0, 0.15, 0.1], smile: [0.03, 0.80, 0, 0.1, 0, 0.15, 0.1], grin: [0.12, 0.95, 0, 0.24, 0, 0.15, 0], laugh: [0.72, 0.90, 0, 0.4, 0, 0.1, 0], smirk: [0, 0.55, 0, 0, 0, 0.75, 0.2], sad: [0, -0.70, 0, 0, 0, 0, 0.05], cry: [0.24, -0.72, 0.45, 0.3, 0, 0, 0.3], scared: [0.24, 0, 0.85, 0.05, 0, 0, 0.3], snarl: [0.18, -0.30, 0.40, 0.45, 0, 0, 0.8], yuck: [0, -0.35, 0, 1.0, 0, 0.1, 0.6], press: [0, -0.18, 0, 0, 0, 0, 0.62], ajar: [0.16, 0, 0, 0, 0, 0, 0], open: [0.48, 0.05, 0, 0, 0, 0, 0], round: [0.55, 0, 0, 0, 0.42, 0, 0] }, MW = [2.6, 1, 0.8, 1, 1, 0.7, 0.7];
  function X2(id, m) { PM[id] = m; }
  function lidPts(p, w, low, side) {                                               // the edge of the open eye, the same curves as in the painter
    var up = p[0], dn = p[1], sl = p[2], h = side ? 40 : w * 0.40, W = side ? 68 : w, arc = p[3] * h, U = side ? [[-0.42, -0.34, 0.6], [-0.20, -0.62, 0.9], [0.14, -0.42, 0.7], [0.50, 0.04, 0]] : [[-0.50, 0.16, 0], [-0.37, -0.14, 0.62], [-0.13, -0.50, 0.95], [0.14, -0.55, 0.8], [0.37, -0.30, 0.45], [0.51, 0, 0.1]], D = side ? [[0.12, 0.42], [-0.18, 0.50], [-0.38, 0.36], [-0.46, 0]] : [[0.35, 0.34], [0.07, 0.50], [-0.21, 0.42], [-0.41, 0.26]], c0 = side ? 0.1 : 0.30, b = side ? 3 : 4, l = side ? 0.06 : 0.08;
    return U.map(function (q) { return [q[0] * W * 0.985, (q[1] < 0 ? q[1] * up : q[1]) * h + sl * h * (sl < 0 ? (-0.05 - q[0]) * (q[0] > (side ? 0.4 : 0.3) ? (side ? 0.35 : 0.9) : q[2]) : (c0 - q[0]) * q[2]) * (side ? 0.9 : 0.8) - arc * (1 - b * q[0] * q[0]) + W * 0.040]; }).concat(D.map(function (q) { return [q[0] * W * 0.985, (q[1] > 0.1 ? l + (q[1] - l) * dn : q[1]) * h - arc * (1 - b * q[0] * q[0]) - W * 0.008]; }));
  }
  Head.prototype.paintQ = function (c, s, o) {
    var id = this.d.id, m = PM[id], IM = PIC[id].im, self = this, w = this.cw, hd = this.hd, dir = this.dir, near = -dir, k = s * m.u, tx = m.t[0], ty = m.t[1], i, still = this.still, t = this.t, v = Math.abs(num(o.turn, 0.5));
    // the view: free at a cut, otherwise it changes late, and behind a blink
    var vw = this.vw == null || this.vwC ? (v > 0.76 ? 1 : 0) : this.vw ? (v < 0.66 ? 0 : 1) : v > 0.86 ? 1 : 0; if (this.vw != null && vw !== this.vw && !this.vwC && !still && !(this.bl > 0)) this.bl = 0.17; this.vw = vw; this.vwC = 0; var pr = m.p[vw] + '_';
    function M(n, sd) { return self.m(n, sd); } function av(n) { return w[n + 'L'] != null ? (w[n + 'L'] + w[n + 'R']) / 2 : (M(n, 1) + M(n, -1)) / 2; } function X(x) { return (x - 475) * tx; } function Y(y) { return (y - 366) * ty; }
    function lay(n, a, dy) { var e = IM[pr + n]; if (!e || a <= 0.01) return; if (a != null && a < 1) c.globalAlpha = a; c.drawImage(e.img, -e.px, (dy || 0) * ty - e.py, e.w, e.h); c.globalAlpha = 1; }
    function part(n, x0, x1, sh, dy, piv) { var e = IM[pr + n]; if (!e) return; var f = e.img.width / e.w, a = cl(X(x0) + e.px, 0, e.w), b = cl(X(x1) + e.px, 0, e.w); if (b - a < 1) return; c.save(); c.transform(1, sh, 0, 1, 0, dy - sh * X(piv)); c.drawImage(e.img, a * f, 0, (b - a) * f, e.img.height, a - e.px, -e.py, b - a, e.h); c.restore(); }
    c.save(); c.imageSmoothingQuality = 'high'; c.translate((hd.fwd * 0.05 - hd.back * 0.06) * dir * s, -hd.up * s + this.burst * 0.02 * s);
    if (o.neck !== false && !o.onlyBack) { c.save(); c.scale(dir > 0 ? -k : k, k); c.beginPath(); c.rect(-900, -900, 1800, 900 + num(o.neckTo, 1.95) / m.u); c.clip(); lay('neck'); c.restore(); neckEnd(c, num(o.neckTo, 1.95) * s, s, o); }
    c.rotate(num(o.roll, 0) + hd.tl * dir + (this.sway || 0) + this.pt * 0.62 * dir); c.scale(dir > 0 ? -k : k, k);
    if (!o.noBack) lay('back'); if (o.onlyBack) { c.restore(); return; }
    // the mouth nearest to what the muscles do; it changes at most every 70 ms, as in drawn animation
    var dnA = av('brDn'), jaw = av('jaw'), V = [jaw, (av('lcUp') - av('lcDn')) * (this.expr === 'proud' ? 1.5 : 1), av('strt'), Math.max(av('noWr'), 0.7 * av('upUp')), av('puck'), Math.abs((w.lcUpL - w.lcDnL) - (w.lcUpR - w.lcDnR)), Math.max(av('pres'), jaw < 0.35 ? 0.8 * dnA : 0)], mo, n, d, best = 1e9, j;
    for (n in MV) { if (!IM[pr + 'm_' + n]) continue; d = 0; for (j = 0; j < 7; j++) d += MW[j] * Math.pow(V[j] - MV[n][j], 2); if (n === this.mo) d *= 0.86; if (d < best) { best = d; mo = n; } }
    if (!still && this.moT != null && t - this.moT < 0.07 && t >= this.moT) mo = this.mo; else if (mo !== this.mo) { this.mo = mo; this.moT = t; }
    lay('skin'); lay('m_' + mo); if (!IM[pr + 'm_' + mo]) lay('m_calm'); if (m.bd) lay('cheek'); if (m.bd) lay('beard', 1, DROP[mo] || 0);
    var up = Math.max(av('brIn'), av('brOut')); lay('lines', sm(0.35, 0.95, up) * 0.9);
    // eyes
    var tot = this.gx + (this.hq && this.hq.g ? this.hq.g[0] * this.hk * dir : 0), lx = cl(-dir * tot * 0.95 - 0.28, -1.05, 1.0), ly = cl((this.gy + (this.hq && this.hq.g ? this.hq.g[1] * this.hk : 0)) * 0.9, -1, 1), bl = this.bl > 0 && !still ? Math.sin(Math.min(1, this.bl / 0.18) * PI * 0.5) : 0;
    this.lidN = this.lidN || {}; (vw ? [near] : [-near, near]).forEach(function (sd) {
      var fr = sd !== near, lid = Math.max(0, M('lid', sd)), lo = cl(M('low', sd), 0, 1), dn = M('brDn', sd), a = [vw && self.expr === 'sly' ? lid * 0.74 : lid, 1.10 - 0.95 * lo, cl(0.95 * dn - 0.80 * cl(M('brIn', sd) - Math.max(0, M('brOut', sd)) * 0.8, 0, 1), -0.8, 0.9)], b = 1, z = 1e9, q, g, e, pt, R;
      if (bl > 0.55 || lid < 0.13 || lid < 0.27 && lo > 0.6) b = lo > 0.6 ? 6 : 7; else for (i = 0; i < LIDS.length; i++) { q = LIDS[i]; if (!q[0]) continue; g = 2.2 * Math.pow(q[0] - a[0], 2) + 0.9 * Math.pow(q[1] - a[1], 2) + 0.6 * Math.pow(q[2] - a[2], 2); if (i === self.lidN[sd]) g *= 0.8; if (g < z) { z = g; b = i; } } self.lidN[sd] = b; q = LIDS[b];
      if (vw) lay('e' + b); else part('e' + b, fr ? 200 : 338, fr ? 338 : 560, 0, 0, 0); if (q[0] < 0.1) return;
      e = IM[pr + 'iris']; g = vw ? [312, 68, 0] : m.ey[fr ? 0 : 1]; R = fr && !vw ? -1 : 1; pt = lidPts(q, g[1], 0, vw); var co = Math.cos(g[2]), si = Math.sin(g[2]);
      c.save(); c.beginPath(); shape(c, pt.map(function (p) { var x = p[0] * R, y = p[1]; return [X(g[0] + x * co - y * si), Y(366 + x * si + y * co)]; })); c.clip();
      var r = vw ? 1 : g[1] / m.iw, sq = vw && q[0] < 0.7 ? 6 : 0, pw = (1 + 0.12 * cl(M('pup', sd), -1, 1)) * r, ix = vw ? X(312 - 20.4 + lx * 6 + sq) : X(g[0] + (lx * 0.17 + 0.01 * R) * g[1]), iy = Y(366 + (vw ? ly * 8 - 1 : (ly * 0.25 - 0.05) * g[1] * 0.40)); c.drawImage(e.img, ix - e.w * pw / 2, iy - e.h * pw / 2, e.w * pw, e.h * pw); c.restore();
      var we = cl(M('wet', sd), 0, 1); if (we > 0.12 && self.lod < 2) { var pool = pt.slice(vw ? 4 : 6).map(function (p) { var x = p[0] * R * 0.92, y = p[1] - g[1] * 0.012; return [X(g[0] + x * co - y * si), Y(366 + x * si + y * co)]; }); stroke(c, pool, g[1] * 0.085, '#f0dccb', 0.55 * we, 0.35, 0.35); stroke(c, shift(pool, 0, -1), g[1] * 0.034, '#ffffff', 0.95 * we, 0.4, 0.4); c.fillStyle = 'rgba(255,255,255,' + (0.8 * we) + ')'; c.beginPath(); c.ellipse(ix + e.w * 0.17, iy + e.h * 0.20, g[1] * 0.038, g[1] * 0.026, -0.4, 0, 7); c.fill(); }      // wet eyes: water stands on the lower lid
    });
    this.tearsP(c, X, Y, IM, m.tr ? m.tr[vw] : vw ? [[[322, 392], [326, 414], [331, 440], [335, 470], [337, 500], [337, 530], [333, 560], [325, 590], [314, 620], [302, 645], [292, 660]]] : [[[424, 392], [429, 412], [434, 440], [437, 470], [438, 500], [437, 530], [433, 560], [426, 590], [416, 618], [402, 644], [386, 664]], [[284, 388], [278, 402], [272, 418], [267, 434], [263, 450], [261, 464], [260, 478], [260, 492], [261, 506], [262, 520], [264, 534]]], 1); lay('furrow', Math.max(sm(0.35, 0.9, dnA), 0.55 * sm(0.75, 1.1, av('brIn'))));
    if (m.st) { var sg0 = V[1], ml = cl(26 * sg0 + 22 * av('upUp') + 12 * jaw + (this.lev > 0.01 ? 6 * this.vis[0] : 0) + (/guilt|scared|worried|cry/.test(this.expr) && !still ? 4 * Math.sin(t * 19) : 0) + (this.expr === 'tired' ? -26 * this.k : 0) + (vw && this.expr === 'sly' ? 20 * this.k : 0), -30, 44), my = -6 * av('upUp') - 5 * cl(av('noWr'), 0, 1) + (jaw > 0.3 ? -3 : 0); if (vw) part('stache', 100, 600, -ml / m.st[3] / tx, my, m.st[2]); else { part('stache', 100, m.st[0], ml / m.st[1] / tx, my, m.st[0]); part('stache', m.st[0], 700, -ml / m.st[1] / tx, my, m.st[0]); } }      // the moustache acts
    // brows: the inner and the outer end move on their own
    (vw ? [near] : [-near, near]).forEach(function (sd) {
      var fr = sd !== near, dn = M('brDn', sd), ui = M('brIn', sd), ou = M('brOut', sd), bi = cl(34 * dn - 34 * ui - 5 * ou + (self.expr === 'angry' ? 7 * self.k : 0), -36, 46), bo = cl(-10 * dn + 17 * Math.max(0, ui - ou) - 26 * ou, -31, 28); if (fr) bo = cl(bo * 0.7, -20, 16); var gr = dn < 0.6 && ui - ou > (self.gr === sd ? 0.30 : 0.42) && IM[pr + 'browg'], bn = 'brows'; if (gr) { bn = 'browg'; bi = cl(18 - 32 * ui + 20 * dn, -16, 18); bo = cl(34 - 12 * ui - 24 * ou, 0, 30); if (fr) { bo = bo * 0.25 - 4; bi = Math.max(bi, -10); } if (vw) { bo *= 0.35; bi = Math.max(bi, -10); } }
      if (vw) part(bn, 200, 420, (bo - bi) / 108 / tx, bi * ty, 252); else part(bn, fr ? 200 : 346, fr ? 346 : 560, (bo - bi) / (fr ? -60 : 134) / tx, bi * ty, fr ? 320 : 374);
    });
    if (m.slip) { var sg = this.expr === 'sly' ? cl(this.k, 0, 1) : 0; this.slp = still || this.slp == null ? sg : this.slp + (sg - this.slp) * 0.15; c.save(); c.translate(m.slip[0] * this.slp * (vw ? 1.6 : 1), m.slip[1] * this.slp - 5 * cl(av('noWr'), 0, 1)); lay('glasses'); c.restore(); }      // sly: she looks over the rim
    lay('front'); if (m.hat) lay(m.hat); lay('lock'); var g = this.gog, S = this.sc;
    if (m.scarf && this.d.scarf && S > 0.03) lay('scarf', 1, (1 - S) * m.scarf);
    if (m.gog && g > -0.35) { if (g < 0.5) lay('gogB', 1, Math.max(0, g) * m.gog); else lay('gogE', 1, (g - 1) * m.gog); }
    c.restore();
  };
  api.make = function (cast) { try { var hq = born(cast); if (PM[hq.d && hq.d.id] && typeof document !== 'undefined') pics(hq.d.id); return hq; } catch (e) { fail(e); return Object.create(none); } };
  api.list = Object.keys(EX); api.has = function (e) { return !!(EX[e] || ALIAS[e] || LIS[e]); }; api.answer = function (e) { return ANSW[exName(e)] || 'listen'; };
  api.CAST = CAST; api.stage = true;                                                                 // the units of the stage (s = 1) are understood
  RB.face = api;
})();
