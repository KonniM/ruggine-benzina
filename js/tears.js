/* tears.js — RB.tears: how every face in the game cries (quests.js, story-levels.js, story.js, cine.js, cinema.js).
   A tear is water on skin, never a blue drop: the lower lid fills and glints, one tear hangs, breaks loose, runs in jerks
   along the cheek, leaves a thin wet track, disappears in a beard or falls from the jaw. One eye first, the other later.
   Coordinates are those of the caller (y down). Loads without a DOM, never throws, keeps no state: everything follows from t.

   o = { t: seconds since the crying began, k: 0..1 strength, skin: '#c98f66', lx: -1 light from the left | 1 from the right,
         eyes: [{ x, y, w, h, s }]   centre, half width, half height as it is open now, s = -1 left | 1 right,
         jaw: y where a drop leaves the face, beard: y where hair begins (optional), hw: half width of the face at the cheeks,
         cx: middle of the face, seed, still: true for reduced motion, night: 0..1 less light }
   under(c, o)  before the eyes: sore lids, wet hollow, creases between the brows
   over(c, o)   after eyes, nose and mouth (before beard, glasses and hat if there are any): water line, tracks, drops
   move(t, k)   small offsets for the rig: { lip, brow, lid, sob, head } in -1..1 */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var PI = Math.PI, sin = Math.sin, abs = Math.abs, min = Math.min, max = Math.max;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function ss(a, b, v) { v = clamp((v - a) / (b - a || 1e-9), 0, 1); return v * v * (3 - 2 * v); }
  function hash(n) { n = sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }
  function rgb(c) {
    if (Array.isArray(c)) return c; c = String(c || '#c98f66'); var m;
    if (c.charAt(0) === '#') { c = c.slice(1); if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2]; return [parseInt(c.slice(0, 2), 16) || 0, parseInt(c.slice(2, 4), 16) || 0, parseInt(c.slice(4, 6), 16) || 0]; }
    m = c.match(/[\d.]+/g); return m && m.length > 2 ? [+m[0], +m[1], +m[2]] : [201, 143, 102];
  }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function css(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }
  function tones(o) {
    var sk = rgb(o.skin), n = clamp(o.night || 0, 0, 1);
    return { sore: mix(sk, [176, 44, 52], 0.62), wet: mix(sk, [52, 22, 50], 0.62), deep: mix(sk, [40, 14, 34], 0.8), lit: mix(mix(sk, [255, 250, 240], 0.72), [150, 170, 200], n * 0.5), spec: mix([255, 253, 246], [190, 214, 236], n * 0.6) };
  }

  // the way over the cheek: out of the lower lid, around the cheekbone, towards the jaw. u 0..1
  function way(e, o, v) {
    var w = e.w, cx = o.cx || 0, off = (v ? 0.34 : -0.12) * e.s, end = min(o.jaw, o.beard == null ? o.jaw : o.beard + w * 0.35), x0 = e.x + off * w, y0 = e.y + e.h * 0.92, L = max(w, end - y0),
      side = o.hw || w * 4.4, x1 = x0 + e.s * w * (v ? 0.5 : 0.16), x2 = v ? cx + e.s * min(side * 0.82, abs(x0 - cx) + w * 0.5) : x0 + e.s * w * 0.02, sd = (o.seed || 0) + e.s * 3 + v * 7;
    return function (u) {
      var a = 1 - u, x = a * a * x0 + 2 * a * u * x1 + u * u * x2;
      return [x + (sin(u * 7 + sd) * 0.05 + sin(u * 17 + sd * 2) * 0.022) * w * ss(0, 0.2, u), y0 + L * u];
    };
  }
  // jerky fall: sticks on the skin, lets go, sticks again. a = seconds since it broke loose → 0..1
  function slide(a, sd) {
    var h1 = 0.16 + 0.1 * hash(sd), h2 = 0.5 + 0.14 * hash(sd + 1);
    if (a < 0.45) return h1 * ss(0, 0.45, a) * 0.9 + h1 * 0.1 * (a / 0.45);
    if (a < 0.85) return h1 + 0.03 * (a - 0.45) / 0.4;
    if (a < 1.25) return h1 + 0.03 + (h2 - h1 - 0.03) * Math.pow((a - 0.85) / 0.4, 1.7);
    if (a < 1.55) return h2 + 0.025 * (a - 1.25) / 0.3;
    return min(1, h2 + 0.025 + (0.975 - h2) * Math.pow((a - 1.55) / 0.5, 1.5));
  }
  function ribbon(c, f, u0, u1, wf, dx) {
    var n = max(4, Math.ceil((u1 - u0) * 22)), i, u, p, q, w, L = [], R = [];
    for (i = 0; i <= n; i++) { u = u0 + (u1 - u0) * i / n; p = f(u); q = f(min(1, u + 0.02)); w = wf(u); L.push([p[0] - w + dx, p[1]]); R.push([p[0] + w + dx, p[1]]); }
    c.beginPath(); c.moveTo(L[0][0], L[0][1]); for (i = 1; i <= n; i++) c.lineTo(L[i][0], L[i][1]); for (i = n; i >= 0; i--) c.lineTo(R[i][0], R[i][1]); c.closePath(); c.fill();
  }
  function track(c, f, e, o, T, to, a, sd) {
    if (to < 0.02 || a < 0.02) return;
    var w = e.w, lx = o.lx || -1, th = function (u) { return w * (0.05 + 0.035 * sin(u * 9 + sd) * sin(u * 4 + sd) + 0.022 * u) * ss(0, 0.05, u + 0.02); }, i, u0, u1, p, q;
    c.fillStyle = css(T.wet, 0.34 * a); ribbon(c, f, 0, to, function (u) { return th(u) * 1.7; }, -lx * w * 0.045);
    c.fillStyle = css(T.lit, 0.4 * a); ribbon(c, f, 0, to, th, 0);
    // broken glints on the light side
    c.lineCap = 'round'; c.strokeStyle = css(T.spec, 0.9 * a);
    for (i = 0; i < 6; i++) {
      u0 = (i + 0.25 * hash(sd + i * 3)) / 6; u1 = min(to, u0 + 0.045 + 0.075 * hash(sd + i * 5 + 1)); if (u0 >= to - 0.02 || hash(sd + i * 11) < 0.25) continue;
      p = f(u0); q = f(u1); c.lineWidth = w * (0.03 + 0.03 * hash(sd + i)); c.beginPath(); c.moveTo(p[0] + lx * w * 0.02, p[1]); c.lineTo(q[0] + lx * w * 0.02, q[1]); c.stroke();
    }
  }
  function bead(c, x, y, r, st, o, T, a) {               // st = stretch upwards
    var lx = o.lx || -1, g;
    c.fillStyle = css(T.deep, 0.32 * a); c.beginPath(); c.ellipse(x - lx * r * 0.35, y + r * 0.4, r * 0.95, r * 1.15, 0, 0, PI * 2); c.fill();
    c.beginPath(); c.moveTo(x, y - r * (1.1 + st)); c.bezierCurveTo(x + r * 0.35, y - r * (0.5 + st * 0.3), x + r, y - r * 0.35, x + r, y + r * 0.2); c.bezierCurveTo(x + r, y + r * 1.25, x - r, y + r * 1.25, x - r, y + r * 0.2); c.bezierCurveTo(x - r, y - r * 0.35, x - r * 0.35, y - r * (0.5 + st * 0.3), x, y - r * (1.1 + st)); c.closePath();
    g = c.createLinearGradient(x + lx * r, y - r, x - lx * r * 0.6, y + r); g.addColorStop(0, css(T.wet, 0.55 * a)); g.addColorStop(0.5, css(T.lit, 0.5 * a)); g.addColorStop(1, css(T.spec, 0.92 * a)); c.fillStyle = g; c.fill();
    c.fillStyle = css(T.spec, a); c.beginPath(); c.ellipse(x + lx * r * 0.36, y - r * 0.2, r * 0.2, r * 0.36, lx * 0.3, 0, PI * 2); c.fill();
  }

  function under(c, o) {
    try {
      var T = tones(o), t = o.t || 0, k = clamp(o.k == null ? 1 : o.k, 0, 1) * ss(0, 1.2, t + 0.3), i, e, g, w, m;
      if (k < 0.02) return; c.save();
      (o.eyes || []).forEach(function (e) {
        w = e.w; c.save(); c.translate(e.x, e.y); c.scale(1.75, 1.25);
        g = c.createRadialGradient(0, w * 0.18, w * 0.3, 0, w * 0.18, w * 1.05); g.addColorStop(0, css(T.sore, 0.6 * k)); g.addColorStop(0.55, css(T.sore, 0.34 * k)); g.addColorStop(1, css(T.sore, 0)); c.fillStyle = g; c.fillRect(-w * 1.2, -w * 1.1, w * 2.4, w * 2.4); c.restore();
        // two short folds under the lid
        c.strokeStyle = css(T.wet, 0.6 * k); c.lineCap = 'round';
        for (i = 0; i < 2; i++) { c.lineWidth = w * (0.09 - i * 0.03); c.beginPath(); c.moveTo(e.x - e.s * w * (0.85 - i * 0.1), e.y + e.h + w * (0.2 + i * 0.24)); c.quadraticCurveTo(e.x, e.y + e.h + w * (0.55 + i * 0.26), e.x + e.s * w * (0.62 - i * 0.2), e.y + e.h + w * (0.3 + i * 0.26)); c.stroke(); }
      });
      if (o.eyes && o.eyes.length > 1) {                  // creases where the brows meet
        e = o.eyes; m = (e[0].x + e[1].x) / 2; w = e[0].w; var y = (e[0].y + e[1].y) / 2 - w * 1.55; c.fillStyle = css(T.wet, 0.62 * k);
        for (i = -1; i <= 1; i += 2) { c.beginPath(); c.moveTo(m + i * w * 0.3, y - w * 0.75); c.quadraticCurveTo(m + i * w * 0.12, y - w * 0.1, m + i * w * 0.36, y + w * 0.6); c.quadraticCurveTo(m + i * w * 0.26, y - w * 0.05, m + i * w * 0.3, y - w * 0.75); c.fill(); }
      }
      c.restore();
    } catch (x) { if (RB.tears) RB.tears.lastError = x; }
  }
  function over(c, o) {
    try {
      var T = tones(o), t = max(0, o.t || 0), k = clamp(o.k == null ? 1 : o.k, 0, 1), sd0 = o.seed || 0; if (k < 0.02) return;
      c.save();
      (o.eyes || []).forEach(function (e, n) {
        var w = e.w, h = e.h, lead = n === (hash(sd0 + 4) > 0.5 ? 1 : 0) ? 0 : 1.7, P = 5.4 + hash(sd0 + n) * 1.4, q, fill, v, i, x, y, f, a, p, r, wet, tt = o.still ? 3.1 + lead : t, tw = o.still ? 0 : t;
        // the water line: it fills, trembles, and sinks a little when a tear leaves
        q = tt - 0.7 - lead; var cyc = q < 0 ? -1 : Math.floor(q / P), ph = q < 0 ? 0 : q - cyc * P;
        fill = ss(0, 0.9, tt) * (cyc >= 0 ? 0.72 + 0.28 * ss(1.2, P, ph) : 0.6 + 0.4 * ss(0, 0.7 + lead, tt)) * k;
        if (h > w * 0.1) {
          var lift = h * (0.2 + 0.24 * fill) * (1 + 0.1 * sin(tw * 6.3 + n)), bx = -0.12 * e.s * w;
          c.beginPath(); c.moveTo(e.x - w * 0.98, e.y + h * 0.18); c.quadraticCurveTo(e.x + bx, e.y + h * 1.62, e.x + w * 0.98, e.y + h * 0.18); c.quadraticCurveTo(e.x + bx, e.y + h * 1.62 - lift * 2, e.x - w * 0.98, e.y + h * 0.18); c.closePath();
          c.fillStyle = css(T.lit, 0.62 * fill); c.fill(); c.strokeStyle = css(T.spec, 0.85 * fill); c.lineWidth = w * 0.045; c.lineCap = 'round';
          c.beginPath(); c.moveTo(e.x - w * 0.62, e.y + h * 0.56); c.quadraticCurveTo(e.x + bx, e.y + h * 1.12, e.x + w * 0.5, e.y + h * 0.66); c.stroke();
          for (i = 0; i < 3; i++) { x = e.x + w * (-0.46 + i * 0.42) + sin(tw * (3 + i) + i * 2 + n) * w * 0.05; y = e.y + h * (0.6 + (i === 1 ? 0.2 : 0)); c.fillStyle = css(T.spec, fill * (0.65 + 0.35 * sin(tw * (5 + i * 1.7) + i * 4))); c.beginPath(); c.ellipse(x, y, w * (i === 1 ? 0.1 : 0.06), w * 0.05, 0, 0, PI * 2); c.fill(); }
          // second light in the pupil: a wet eye has more than one glint
          c.fillStyle = css(T.spec, 0.75 * fill); c.beginPath(); c.ellipse(e.x + w * 0.2 * (o.lx || -1) * -1, e.y + h * 0.3, w * 0.09, h * 0.13, 0, 0, PI * 2); c.fill();
        }
        if (cyc < 0) { if (q > -0.7) { f = way(e, o, 0); p = f(0.01); bead(c, p[0], p[1], w * 0.13 * ss(-0.7, 0, q), 0.2, o, T, k); } return; }
        // tracks of earlier tears stay wet for a while, the newest runs with its drop
        for (i = max(0, cyc - 1); i <= cyc; i++) {
          a = q - i * P; v = i % 3 === 1 ? 1 : 0; f = way(e, o, v); p = slide(a, sd0 + n * 5 + i); wet = i === cyc ? 1 : 1 - ss(P * 0.6, P * 1.9, a) * 0.8;
          track(c, f, e, o, T, p, k * wet, sd0 + n * 9 + i * 4);
          if (i === cyc && a < 2.05) {
            r = w * (0.15 - 0.045 * p); x = f(p); bead(c, x[0], x[1], r, 0.25 + 1.3 * clamp((slide(a, sd0 + n * 5 + i) - slide(a - 0.05, sd0 + n * 5 + i)) * 14, 0, 1), o, T, k * (o.beard != null ? 1 - ss(0.86, 1, p) : 1));
          } else if (i === cyc && o.beard == null && a < 3.1) {       // hangs at the jaw, then falls
            y = f(1); x = a - 2.05; r = w * 0.12; if (x < 0.45) bead(c, y[0], y[1] + r * x, r * (1 + 0.25 * x), 0.3, o, T, k); else { x -= 0.45; bead(c, y[0], y[1] + r * 0.5 + x * x * w * 22, r, 0.8, o, T, k * (1 - ss(0.25, 0.6, x))); }
          }
          if (i === cyc && ph > P - 0.7) { p = way(e, o, (i + 1) % 3 === 1 ? 1 : 0)(0.01); bead(c, p[0], p[1], w * 0.13 * ss(P - 0.7, P, ph), 0.2, o, T, k); }
        }
      });
      c.restore();
    } catch (x) { if (RB.tears) RB.tears.lastError = x; }
  }
  // the body cries too: a held breath, a sob every few seconds, a lip that will not stay still
  function move(t, k) {
    k = k == null ? 1 : k; var c = 3.1, p = (t % c) / c, sob = ss(0.0, 0.05, p) * (1 - ss(0.05, 0.22, p)) + 0.6 * ss(0.12, 0.16, p) * (1 - ss(0.16, 0.3, p)), q = 0.35 + 0.65 * abs(sin(t * 0.9));
    return { lip: k * q * sin(t * 31) * sin(t * 4.3), brow: k * (0.6 * sin(t * 2.1) * 0.3 + sob * 0.7), lid: k * (0.25 * sin(t * 17) * q * 0.5 + sob), sob: k * sob, head: k * (sin(t * 1.1) * 0.4 - sob * 0.6) };
  }
  RB.tears = { under: under, over: over, move: move, lastError: null };
})();
