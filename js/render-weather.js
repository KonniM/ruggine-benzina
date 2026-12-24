/* render-weather.js — RB.renderWeather: how the weather looks (RB.weather decides what it is).
   draw(ctx, layer, v)   layer 'back'  = after the backdrop, before the terrain
                         layer 'front' = after the bike and the enemies, before the vignette
   v = { W, H, ppm, x, y (camera, world m), sx(x), sy(y), groundY(x), clock, dt, theme, night, level, inTunnel(x), state }
   Types: rain, storm, dust, fog, heat, embers, snowash (clear / missing state = nothing is drawn).
   storm(ctx, W, H, o) = the great dust storm as a backdrop for scenes, see scene().
   Look: painted by hand. Angular masses in 4-5 flat tones (warm light, plum / petrol shadow), brushed borders, broken rim
   light; puffs, gusts, splashes and flames are drawn frames that change on twos (12 a second) while they move smoothly.
   All painting happens once per level into cached sprites (tiles that repeat seamlessly, frame sheets). Per frame there
   are only drawImage calls and a few paths, no gradients, no allocations. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var RB = root.RB = root.RB || {};
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, floor = Math.floor, min = Math.min, max = Math.max;
  var TYPES = { rain: 1, storm: 1, dust: 1, fog: 1, heat: 1, embers: 1, snowash: 1 };

  // ------------------------------------------------------------------ small helpers
  function num(a, d) { a = +a; return isFinite(a) ? a : d; }
  function clamp(a, lo, hi) { return a < lo ? lo : (a > hi ? hi : a); }
  function wrap(a, n) { a %= n; return a < 0 ? a + n : a; }
  function hash(i, s) { var n = sin(i * 127.1 + s * 311.7) * 43758.5453; return n - floor(n); }
  function hex(c) {
    if (typeof c !== 'string') return null;
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c); if (!m) return null;
    c = m[1]; if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var n = parseInt(c, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function hexOf(c) { return '#' + ((1 << 24) | (clamp(c[0] | 0, 0, 255) << 16) | (clamp(c[1] | 0, 0, 255) << 8) | clamp(c[2] | 0, 0, 255)).toString(16).slice(1); }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function css(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; }
  function mk(w, h) {
    var c = null;
    if (typeof document !== 'undefined' && document.createElement) c = document.createElement('canvas');
    if (!c) return null;
    c.width = max(1, w | 0); c.height = max(1, h | 0);
    return c;
  }
  function c2d(c) { try { return c && c.getContext('2d'); } catch (e) { return null; } }

  // ------------------------------------------------------------------ sprites (per level, freed on change)
  var sprites = {};
  function sprite(key, w, h, paint) {
    var s = sprites[key];
    if (s) return s.ok ? s : null;
    s = sprites[key] = { cv: mk(w, h), w: w, h: h, ok: false };
    var c = c2d(s.cv);
    if (c) { try { paint(c, w, h); s.ok = true; } catch (e) { s.ok = false; } }
    return s.ok ? s : null;
  }
  function freeSprites() {
    for (var k in sprites) { var c = sprites[k].cv; if (c) { try { c.width = 0; c.height = 0; } catch (e) { /* ignore */ } } }
    sprites = {};
  }
  // ---- painting tools (load time only)
  function rng(seed) { var a = (seed * 7919 + 17) | 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // canvas in drawing units w x h, real size x q (sharper on big screens)
  function painted(key, w, h, paint) {
    return sprite(key, Math.round(w * S.q), Math.round(h * S.q), function (c, rw, rh) { c.scale(rw / w, rh / h); c.lineJoin = 'round'; c.lineCap = 'round'; paint(c, w, h); });
  }
  // one brush stroke: tapered, with a dry, split end
  function brush(c, R, x, y, len, wid, ang, col, a, bend) {
    var w = wid / 2, b = bend || 0, i, e, D = RB.paint && RB.paint.dab;
    if (D && len > 40 && wid > 5) {                  // long loose strokes: the shared brush of js/paint.js, so all groups have one hand
      try { D(c, x + cos(ang) * len * 0.5, y + sin(ang) * len * 0.5, len * (0.9 + 0.2 * R()), wid * 1.25, ang, hexOf(col), a, 1 + floor(R() * 6)); return; } catch (x2) { /* own stroke instead */ }
    }
    c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = css(col, a);
    c.beginPath(); c.moveTo(0, -w * 0.2); c.quadraticCurveTo(len * 0.3, -w * 1.1 + b, len * (0.86 + 0.14 * R()), -w * 0.5);
    for (i = 0; i < 3; i++) { e = -w * 0.5 + (i + 0.6) * w * 0.42; c.lineTo(len * (0.68 + 0.12 * R()), e); c.lineTo(len * (0.84 + 0.18 * R()), e + w * 0.16); }
    c.quadraticCurveTo(len * 0.35, w * 1.05 + b, 0, w * 0.3); c.closePath(); c.fill();
    c.restore();
  }
  // angular outline of a mass; flat < 1 squeezes the underside, over < 1 the top, lean pushes the crown sideways
  function outline(R, rx, ry, o) {
    var n = o.lobes || 0, p = [], i, j, a, q, x, y, a0 = R(), L = [0.86, 1.02, 1.09, 1.0], m = n ? 4 : 1, big;
    if (!n) n = 9 + floor(R() * 4);
    for (i = 0; i < n; i++) for (j = 0, big = 0.84 + 0.24 * R(); j < m; j++) {      // billows: every lobe is a small faceted bulge
      a = (i + a0 + j / m + (R() - 0.5) * (m > 1 ? 0.1 : 0.55)) * TAU / n; q = m > 1 ? L[j] * big : 0.8 + 0.26 * R(); x = cos(a) * rx * q; y = sin(a) * ry * q;
      y *= y > 0 ? o.flat : o.over; p.push(x - y * o.lean, y);
    }
    return p;
  }
  function poly(c, p, k, dx, dy) { c.beginPath(); for (var i = 0; i < p.length; i += 2) { if (i) c.lineTo(p[i] * k + dx, p[i + 1] * k + dy); else c.moveTo(p[0] * k + dx, p[1] * k + dy); } c.closePath(); }
  // a painted mass. T = [rim, light, middle, shadow, deep]; o = { lx, ly (towards the light), flat, over, lean }
  function mass(c, seed, x, y, rx, ry, T, o) {
    var R = rng(seed), p = outline(R, rx, ry, o), i, k, a, m, lx = o.lx, ly = o.ly;
    c.save(); c.translate(x, y);
    poly(c, p, 1, 0, 0); c.fillStyle = css(T[3], 1); c.fill();
    c.save(); c.clip();
    poly(c, p, 0.9, lx * rx * 0.2, ly * ry * 0.24); c.fillStyle = css(T[2], 1); c.fill();
    var p2 = outline(R, rx, ry, o); poly(c, p2, 0.66, lx * rx * 0.36, ly * ry * 0.42); c.fillStyle = css(T[1], 1); c.fill();
    if (!o.lobes) { poly(c, p, 0.4, -lx * rx * 0.62, -ly * ry * 0.7); c.fillStyle = css(T[4], 0.75); c.fill(); }
    else { poly(c, outline(R, rx, ry, o), 0.34, lx * rx * 0.1 - rx * 0.3, ly * ry * 0.3); c.fillStyle = css(T[1], 0.7); c.fill(); }
    // strokes across the borders of the planes, following the form
    for (i = o.st == null ? 8 : o.st; i > 0; i--) {
      a = R() * TAU; k = 0.35 + 0.45 * R(); m = (cos(a) * lx + sin(a) * ly) * k;
      brush(c, R, cos(a) * rx * k, sin(a) * ry * k, rx * (0.25 + 0.35 * R()), ry * (0.07 + 0.09 * R()), Math.atan2(cos(a) * ry, -sin(a) * rx) + (R() - 0.5) * 0.5, m > 0.18 ? T[1] : (m > -0.15 ? T[2] : T[3]), 0.8);
    }
    c.restore();
    // broken rim light on the lit side
    c.strokeStyle = css(T[0], 0.95); c.lineCap = 'butt';
    if (o.rim !== 0) for (i = 0; i < p.length; i += 2) {
      k = (i + 2) % p.length; m = ((p[i] + p[k]) / 2 / rx) * lx + ((p[i + 1] + p[k + 1]) / 2 / ry) * ly; if (m < 0.42 || R() < (o.lobes ? 0.45 : 0.2)) continue;
      a = 0.06 + 0.1 * R(); c.lineWidth = ry * (o.lobes ? 0.012 + 0.03 * m * R() : 0.03 + 0.05 * m * R()) + 0.8; c.beginPath(); c.moveTo(p[i] + (p[k] - p[i]) * a, p[i + 1] + (p[k + 1] - p[i + 1]) * a); c.lineTo(p[k] - (p[k] - p[i]) * a, p[k + 1] - (p[k + 1] - p[i + 1]) * a); c.stroke();
    }
    c.restore();
  }
  function tones(T, C, k) { var o = [], i; for (i = 0; i < T.length; i++) o.push(mix(T[i], C, k)); return o; }
  // a bank that repeats seamlessly: rows of masses, brushed over, with a torn edge
  // o: rows, n (masses in the first row), y0..y1 (rows), size, wide, solid ('up' | 'down' | ''), tear ('up' | 'down' | 'both'), haze (colour), hz (amount in the far rows)
  function bank(key, w, h, T, o) {
    return painted('bank' + key, w, h, function (c) {
      var R = rng(o.seed), j, i, n, x, y, rx, ry, sd, d, TT, u, q, O = {}; for (i in o) O[i] = o[i];
      if (o.solid) { c.fillStyle = css(o.sink ? mix(T[2], T[3], o.sink) : T[3], 1); if (o.solid === 'up') c.fillRect(0, 0, w, h * (o.y0 + 0.22)); else c.fillRect(0, h * (o.y0 + 0.1), w, h); }
      for (j = 0; j < o.rows; j++) {
        u = o.rows > 1 ? j / (o.rows - 1) : 1; n = o.n + j; TT = tones(T, o.haze || T[2], (o.hz || 0) * (1 - u)); if (o.melt) TT = tones(TT, T[2], o.melt * u);
        if (o.sink) TT = tones(tones(TT, TT[2], 0.35), T[3], o.sink * u * 0.8);      // one big fall of light: pale crown, dusky foot
        for (i = 0; i < n; i++) {
          x = (i + 0.7 * R()) / n * w; y = h * (o.y0 + (o.y1 - o.y0) * u) + h * 0.09 * (R() - 0.5); q = 0.7 + 0.6 * R();
          O.rim = o.rims == null || j < o.rims ? 1 : 0; rx = w / n * o.wide * q; ry = h * o.size * q * (1 - 0.2 * u); sd = o.seed * 100 + j * 31 + i;
          for (d = -1; d <= 1; d++) if (x + d * w + rx * 1.4 > 0 && x + d * w - rx * 1.4 < w) mass(c, sd, x + d * w, y, rx, ry, TT, O);
        }
      }
      // plumes: the wind tears long strokes off the crests
      for (i = 0; i < (o.plumes || 0); i++) {
        u = R(); x = R() * w; y = h * (o.y0 - o.size * (0.05 + 0.75 * R()) + 0.2 * u); rx = w * (0.07 + 0.13 * R()); ry = h * (0.02 + 0.045 * R()); q = -PI + 0.02 + 0.2 * R(); sd = R() * 1e4 | 0; TT = tones(T, o.haze || T[1], 0.4);
        for (d = 0; d <= 1; d++) brush(c, rng(sd), x + d * w, y, rx, ry, q, TT[u < 0.3 ? 0 : (u < 0.75 ? 1 : 2)], 0.6, ry * 0.9);
      }
      // long loose strokes in the direction of the wind
      for (i = 0; i < (o.strokes || 0); i++) {
        x = R() * w; y = h * (o.y0 + (o.y1 - o.y0 + 0.1) * R()); rx = w * (0.05 + 0.13 * R()); ry = h * (0.012 + 0.03 * R()); q = R(); sd = R() * 1e4 | 0; u = clamp((y / h - o.y0) / (o.y1 - o.y0), 0, 1);
        var SC = o.sink ? mix(mix(mix(T[1], T[2], 0.3 + 0.4 * u), T[3], o.sink * u * 0.8), q < 0.55 ? T[0] : T[3], 0.2) : (q < 0.3 ? T[1] : (q < 0.7 ? T[2] : T[3]));
        for (d = -1; d <= 0; d++) brush(c, rng(sd), x + d * w, y, rx, ry, (o.tilt || 0) + (q - 0.5) * 0.12, SC, o.sink ? 0.5 : 0.75, ry * 0.6);
      }
      tear(c, w, h, R, o.tear);
    });
  }
  // dissolve an edge with brush strokes instead of a plain fade
  function tear(c, w, h, R, side) {
    if (!side) return;
    c.globalCompositeOperation = 'destination-out';
    var i, k, x, y, u, l, up, sd, g;
    for (k = 0; k < 2; k++) {
      up = k === 0; if (side !== 'both' && side !== (up ? 'up' : 'down')) continue;
      g = c.createLinearGradient(0, up ? 0 : h, 0, up ? h * 0.3 : h * 0.6); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.25, 'rgba(0,0,0,0.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, up ? 0 : h * 0.6, w, up ? h * 0.3 : h * 0.4);
      for (i = 0; i < 46; i++) {
        u = R(); y = up ? h * 0.26 * u : h * (1 - 0.36 * u); x = R() * w; l = w * (0.06 + 0.14 * R()); sd = R() * 1e4 | 0;
        brush(c, rng(sd), x, y, l, h * (0.02 + 0.05 * (1 - u)), 0, [0, 0, 0], 0.9 - 0.4 * u); brush(c, rng(sd), x - w, y, l, h * (0.02 + 0.05 * (1 - u)), 0, [0, 0, 0], 0.9 - 0.4 * u);
      }
    }
    c.globalCompositeOperation = 'source-over';
  }
  // drawn puff: 8 frames, it bursts out, rolls and tears into scraps. Cell 160 x 112, foot of the puff at y = 100
  var PF = 8, PW = 160, PH = 112;
  function puffs(key, T, seed, o) {
    return painted('puff' + key, PW * PF, PH, function (c) {
      var f, i, u, R, x, y, r, O = { lx: o.lx, ly: o.ly, flat: 0.7, over: 1, lean: o.lean || 0, lobes: 6, rim: 0 },
        A = [mix(T[0], T[1], 0.4), mix(T[0], T[1], 0.7), T[1], T[2], T[3]], AL = [0.45, 0.8, 1, 1, 0.92, 0.78, 0.56, 0.32];
      for (f = 0; f < PF; f++) {
        u = f / (PF - 1); c.save(); c.beginPath(); c.rect(f * PW, 0, PW, PH); c.clip(); c.translate(f * PW + PW / 2, 100); c.globalAlpha = AL[f];
        R = rng(seed + 3); for (i = 0; i < 9; i++) { x = -34 + 58 * R(); y = -2 - 44 * R() * (0.35 + 0.65 * u); brush(c, R, x, y, 34 + 34 * R(), 4 + 9 * R(), 0.02 + 0.16 * (R() - 0.7), i % 3 ? A[2] : A[3], 0.7, -3); }      // the tail streams away upwind
        for (i = 0; i < 6; i++) {
          R = rng(seed + i * 7); x = (i - 2.9) * 15 * (0.7 + 0.6 * u) + 9 * (R() - 0.5); r = (15 + 10 * R()) * (0.62 + 0.72 * Math.sqrt(u)) * (1 - 0.17 * abs(i - 1.8));
          y = -r * 0.5 - (10 + 30 * R()) * u * (1 - 0.2 * abs(i - 1.8)); if (r > 3) mass(c, seed + i * 7 + (f >> 1), x, y, r * 1.5, r, A, O);
        }
        R = rng(seed + 31); for (i = 0; i < 8; i++) brush(c, R, -60 + 70 * R(), 1 - 7 * R(), 36 + 40 * R(), 3 + 4 * R(), 0, i % 2 ? A[2] : A[3], 0.8);      // it sits on the road without an outline
        R = rng(seed + 99); for (i = 0; i < 6; i++) { x = (R() - 0.3) * 118 * (0.5 + 0.5 * u); y = -8 - R() * 74 * u; r = 4 * R() + 2; if (u > 0.3) brush(c, R, x, y, r * 4, r, -0.2 * R(), A[1 + i % 2], 0.9); }
        c.globalAlpha = 1; if (u > 0.4) { c.globalCompositeOperation = 'destination-out'; R = rng(seed + 55); for (i = 0; i < 10; i++) brush(c, R, (R() - 0.6) * 130, -4 - R() * 62, 34 * u + 16, (u - 0.32) * 22, (R() - 0.5) * 0.4, [0, 0, 0], 1); }
        c.restore();
      }
    });
  }
  function puff(ctx, sp, f, x, y, w, h, a) { var cw = sp.w / PF; ctx.globalAlpha = a; ctx.drawImage(sp.cv, f * cw, 0, cw, sp.h, x - w / 2, y - h * 0.9, w, h); }
  // drawn gust: 8 frames of a curling ribbon, the head runs ahead, the tail follows. Cell 384 x 72 (rows)
  var GF = 8, GW = 384, GH = 72;
  function gusts(key, T) {
    return painted('gust' + key, GW, GH * GF, function (c) {
      var f, k, i, n = 26, s0, s1, s, x, y, w, L, Rr;
      function pt(q, k2) {                                         // wind runs to the left; the last part rolls up into a hook
        var m = min(q, 0.74) / 0.74, xx = GW * 0.93 - m * GW * 0.72, yy = 40 + 9 * k2 - 9 * sin(m * 4.4 + k2) , e;
        if (q > 0.74) { e = (q - 0.74) / 0.26 * 4.6; xx -= sin(e) * (17 - 2.4 * e); yy -= (1 - cos(e)) * (11 - 1.4 * e); }
        return [xx, yy];
      }
      for (f = 0; f < GF; f++) for (k = 0; k < 3; k++) {
        s1 = clamp((f + 1.2 - k * 0.5) / 5.4, 0, 1); s0 = clamp((f - 2.4 - k * 0.4) / 5, 0, 1); if (s1 - s0 < 0.04) continue;
        L = []; Rr = [];
        for (i = 0; i <= n; i++) { s = s0 + (s1 - s0) * i / n; x = pt(s, k); y = pt(min(1.001, s + 0.01), k); w = (k === 0 ? 5.5 : 2.6) * sin(PI * Math.pow(i / n, 0.7)) + 0.3; var nx = -(y[1] - x[1]), ny = y[0] - x[0], nl = Math.hypot(nx, ny) || 1; L.push(x[0] + nx / nl * w, x[1] + ny / nl * w); Rr.unshift(x[0] - nx / nl * w * 0.6, x[1] - ny / nl * w * 0.6); }
        var P2 = L.concat(Rr);
        c.fillStyle = css(k === 0 ? T[1] : (k === 1 ? T[0] : T[3]), 0.95); poly(c, P2, 1, 0, f * GH); c.fill();
      }
    });
  }
  // a hard shaft of light: flat, straight edges, dry brushed foot
  function shaftSprite(col) {
    return painted('shaft', 128, 512, function (c, w, h) {
      var R = rng(5), i; c.fillStyle = css(col, 0.62); c.fillRect(14, 0, 100, h); c.fillStyle = css(mix(col, [255, 255, 255], 0.5), 0.75); c.fillRect(30, 0, 26, h); c.fillRect(82, 0, 9, h);
      c.globalCompositeOperation = 'destination-out'; var g = c.createLinearGradient(0, h * 0.35, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.9)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (i = 0; i < 40; i++) { var u = R(); brush(c, R, 8 + R() * 104, h * (1.02 - 0.5 * u * u), h * (0.1 + 0.2 * R()), 3 + 8 * R(), -PI / 2, [0, 0, 0], 0.7); }
    });
  }
  // the shafts lean away from the sun (right half of the sky) and swing very slowly
  function shafts(ctx, v, col, a, n, top) {
    var sp = shaftSprite(col), i, x, w, H = v.H, sw = 3.4 * H; if (!sp || a < 0.01) return;
    for (i = 0; i < n; i++) {
      w = H * (0.07 + 0.17 * hash(i, 301)); x = wrap(hash(i, 302) * sw * 0.3 + i * sw / n - S.cx * 0.05, sw) - 0.2 * H; if (x - H * 0.75 > v.W) continue;
      ctx.save(); ctx.transform(1, 0, -0.55 - 0.05 * sin(v.clock * 0.13 + i), 1, x, top || 0); ctx.globalAlpha = a * (0.6 + 0.4 * sin(v.clock * 0.35 + i * 2.1)); ctx.drawImage(sp.cv, 0, 0, w, H * (0.72 + 0.2 * hash(i, 303))); ctx.restore();
    }
  }

  // ------------------------------------------------------------------ state of this module
  var S = { cx: 0, cy: 0, lx: null, ly: null, tw: 0, q: 1, level: null, type: '', k: 0, wet: 0, clock: -1, slow: 0, low: false, tunnel: 0, windPx: 0, gust: 0, flash: 0, pal: null };
  var ox1 = 0, oy1 = 0, ox2 = 0, oy2 = 0, ox3 = 0, drift = 0;      // integrated offsets (so a changing wind never makes things jump)
  var bolt = { on: false, t: 0, x: 0, pts: [], br: [] };
  var NS = 44, splash = [], NP = 34, spray = [], i0;
  for (i0 = 0; i0 < NS; i0++) splash.push({ on: false, x: 0, y: 0, t: 0, s: 1 });
  for (i0 = 0; i0 < NP; i0++) spray.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 1, r: 0.1 });
  var splashAcc = 0, sprayAcc = 0, hz = null;

  function reduced() {
    var st = RB.save && RB.save.settings;
    if (st && (st.reducedMotion || st.lowFx || st.reducedEffects || st.effects === false)) return true;
    if (S.rm === undefined) { try { S.rm = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { S.rm = false; } }
    return S.rm;
  }
  function palette(v) {
    var def = (v.level && (v.level.def || v.level)) || {}, P = def.palette || {}, dim = v.night ? 0.5 : 1;
    function c(a, d) { return hex(a) || hex(d); }
    var sky = c(P.skyBottom, '#e8b27a'), top = c(P.skyTop, '#4a5a7a'), gr = c(P.groundTop, '#e0c08a'), neon = v.theme === 'futuro' || v.theme === 'malta3000', nt = [22, 26, 52];
    function ramp(a, tint, k) { var o = [], i, m; for (i = 0; i < a.length; i++) { m = tint ? mix(a[i], tint, k * (i < 3 ? 1 : 0.5)) : a[i]; o.push(v.night ? mix(m, nt, i ? 0.52 : 0.35) : m); } return o; }
    var cloud = neon ? [[255, 112, 214], [86, 74, 140], [58, 48, 108], [36, 30, 78], [22, 18, 54]] : ramp([[255, 214, 160], [142, 156, 156], [92, 114, 124], [54, 76, 92], [36, 46, 66]], sky, 0.12);
    return {
      neon: neon, sky: sky, top: top,
      rain: neon ? [150, 235, 255] : mix([214, 230, 238], sky, 0.14),
      gloom: neon ? [16, 14, 40] : mix([40, 58, 76], top, 0.2), veil: neon ? [120, 104, 190] : [132, 156, 172],
      sheen: neon ? [120, 240, 255] : mix([222, 232, 236], sky, 0.4),
      cloud: cloud, storm: neon ? cloud : ramp([[240, 196, 156], [104, 118, 130], [66, 82, 98], [40, 52, 72], [28, 30, 52]], sky, 0.06),
      dust: ramp([[255, 234, 182], [240, 192, 118], [214, 146, 80], [152, 86, 84], [98, 56, 82]], gr, 0.2),
      fog: ramp([[255, 244, 222], [226, 222, 212], [194, 203, 205], [150, 170, 182], [112, 134, 154]], sky, 0.22),
      smoke: [[255, 158, 78], [146, 92, 66], [92, 62, 58], [58, 42, 50], [36, 28, 40]],
      gold: ramp([[255, 240, 188], [240, 204, 128], [204, 158, 116], [136, 104, 146], [88, 66, 116]], sky, 0.1)
    };
  }
  // make the level's sprites while it loads (≈ 30–50 ms once), so a shower that starts mid-ride never stutters
  function prepare(v) {
    var def = (v.level && (v.level.def || v.level)) || {}, t = def.weather, c, k;
    if (!TYPES[t]) return;
    c = c2d(mk(8, 8)); if (!c) return;
    k = S.k; S.k = 0.5; S.type = t;
    try { BACK[t](c, v); FRONT[t](c, v); if (t === 'rain' || t === 'storm') { S.wet = 1; wetRoad(c, v); drawSpray(c, v); } } catch (e) { /* made on first use instead */ }
    S.k = k; S.type = ''; S.wet = 0;
  }
  function pickState(v) { return v.state && v.state.type ? v.state : ((RB.weather && RB.weather.state) || null); }

  function advance(v, st) {
    var lev = v.level || null, dt = clamp(num(v.dt, 0), 0, 0.1), type = st && TYPES[st.type] ? st.type : '';
    if (lev !== S.level || v.H !== S.H || v.theme !== S.theme) { S.level = lev; S.H = v.H; S.theme = v.theme; reset(); S.pal = palette(v); S.q = clamp(v.H / 800, 0.55, 1.35); prepare(v); }
    if (!S.pal) S.pal = palette(v);
    var k = type ? clamp(num(st.k, 1), 0, 1) : 0;
    if (type !== S.type) {                      // fade the old one out before the new one starts
      if (S.type && S.k > 0.03 && dt > 0) k = 0; else { S.type = type; S.k = 0; }
    }
    if (S.fresh && dt > 0) { S.k = k; S.fresh = false; }           // a level starts in its weather, no fade-in
    S.k += (k - S.k) * (dt > 0 ? 1 - Math.exp(-dt * 1.8) : (S.fresh ? 1 : 0));
    S.wet = st ? clamp(num(st.wet, type === 'rain' || type === 'storm' ? S.k : 0), 0, 1) : 0;
    S.gust += (clamp(num(st && st.gust, 0), -1, 1) - S.gust) * (dt > 0 ? 1 - Math.exp(-dt * 3) : 0);
    var fl = clamp(num(st && st.flash, 0), 0, 1);
    if (fl > S.flash + 0.35 && type === 'storm') strike(v);
    S.flash = fl;
    if (S.lx != null && abs(v.x - S.lx) < 5) { S.cx += (v.x - S.lx) * v.ppm; S.cy += (v.y - S.ly) * v.ppm; }     // camera way in px, free of jumps when the zoom changes
    S.lx = v.x; S.ly = v.y;
    S.tw = floor(v.clock * 12 + 0.01);             // drawings change on twos, the same 12 a second as RB.paint.twos
    if (dt > 0) {
      S.low = num(v.q, 0) >= 2;                                    // a struggling phone gets fewer particles (quality level of js/render.js)
      var g = S.gust, ag = abs(g), p = v.ppm;
      var w = 0; try { w = num(root.RB.render && RB.render.wind && (RB.render.wind().x || 0), 0); } catch (e) { w = 0; }
      S.wind = clamp((isFinite(w) ? w * 0.4 : 0) + g * 4, -9, 9);
      var fall = S.type === 'storm' ? 21 : 17;
      S.slant = (S.type === 'storm' ? -0.24 : -0.1) + S.wind * 0.035;
      oy1 += fall * p * dt; ox1 += fall * S.slant * p * dt; oy2 += fall * 0.62 * p * dt; ox2 += fall * 0.62 * S.slant * p * dt;
      ox3 += (S.type === 'dust' ? (-6 - 9 * ag) : -0.5 - S.wind * 0.12) * p * dt;
      if (oy1 > 1e6) { oy1 = 0; ox1 = 0; oy2 = 0; ox2 = 0; }
      var tick = 1;
      if (S.type === 'snowash') { var m = wrap(v.clock, 9); tick = m < 0.5 ? 0 : (m < 0.95 ? -1.4 : 1); }   // time hiccups: stands still, runs back, goes on
      drift += dt * tick;
      if (bolt.on) { bolt.t += dt; if (bolt.t > 0.42) bolt.on = false; }
      var tn = 0; try { tn = v.inTunnel && v.inTunnel(v.x) ? 1 : 0; } catch (e2) { tn = 0; }
      S.tunnel += (tn - S.tunnel) * (1 - Math.exp(-dt * 5));
      if (S.type === 'rain' || S.type === 'storm' || S.wet > 0.05) wetTick(v, dt);
    }
  }
  // the bolt is a cut-out shape: thick at the top, sharp kinks, thin branches (built once per strike)
  function limb(x, y, dx, len, n, w0, w1, out) {
    var a = [], b = [], k, u, w, sgn = Math.random() < 0.5 ? -1 : 1, pts = [];
    for (k = 0; k <= n; k++) {
      u = k / n; w = (w0 + (w1 - w0) * u) * (k % 2 ? 1.25 : 0.7); a.push(x - w, y - w * 0.4); b.unshift(y + w * 0.4); b.unshift(x + w); pts.push(x, y);
      x += dx / n + sgn * len * (0.05 + 0.07 * Math.random()); sgn = -sgn; y += len / n * (0.7 + 0.6 * Math.random());
    }
    out.push(a.concat(b)); return pts;
  }
  function strike(v) {
    var x = v.W * (0.14 + 0.72 * Math.random()), H = v.H, t = min(H, v.W * 0.9), p, k;
    bolt.on = true; bolt.t = 0; bolt.x = x; bolt.pts.length = 0;
    p = limb(x, -H * 0.02, (Math.random() - 0.5) * H * 0.3, H * 0.6, 9, t * 0.011, t * 0.0025, bolt.pts);
    for (k = 3; k < 8; k += 2) limb(p[k * 2], p[k * 2 + 1], (Math.random() < 0.5 ? -1 : 1) * H * 0.16, H * 0.15, 4, t * 0.004, t * 0.001, bolt.pts);
  }
  function gy(v, x) { var y = v.groundY(x); return typeof y === 'number' && isFinite(y) ? y : null; }

  // splashes on the road, spray behind the wheels
  function wetTick(v, dt) {
    var i, s, hw = v.W / v.ppm / 2, cx = (v.W / 2 - v.sx(0)) / v.ppm, x, y, rate = S.k * (S.low ? 34 : 78), rain = S.type === 'rain' || S.type === 'storm';
    for (i = 0; i < NS; i++) if (splash[i].on) { splash[i].t += dt * 4.2; if (splash[i].t >= 1) splash[i].on = false; }
    splashAcc = min(6, splashAcc + (rain ? rate * dt : 0));
    for (i = 0; i < NS && splashAcc >= 1; i++) {
      s = splash[i]; if (s.on) continue; splashAcc--;
      x = cx + (Math.random() * 2 - 1) * hw; y = gy(v, x);
      if (y == null || (v.inTunnel && v.inTunnel(x))) continue;
      s.on = true; s.x = x; s.y = y; s.t = 0; s.s = 0.7 + Math.random() * 0.7;
    }
    for (i = 0; i < NP; i++) { s = spray[i]; if (!s.on) continue; s.t += dt; if (s.t > s.life) { s.on = false; continue; } s.vy -= 7 * dt; s.vx *= 1 - 1.5 * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
    var st = null; try { st = RB.game && RB.game.session && RB.game.session.sim && RB.game.session.sim.state; } catch (e) { st = null; }
    if (!st || !st.wheels || S.wet < 0.12) return;
    var sp = abs(num(st.vx, 0)); if (sp < 3) return;
    sprayAcc = min(4, sprayAcc + dt * S.wet * min(46, sp * 3.2) * (S.low ? 0.5 : 1));
    for (i = 0; i < NP && sprayAcc >= 1; i++) {
      s = spray[i]; if (s.on) continue; sprayAcc--;
      var w = st.wheels[Math.random() < 0.65 ? 0 : 1]; if (!w || !w.onGround || (v.inTunnel && v.inTunnel(w.x))) continue;
      s.on = true; s.t = 0; s.life = 0.28 + Math.random() * 0.3; s.r = 0.1 + Math.random() * 0.14;
      s.x = w.x - 0.1 * (st.vx > 0 ? 1 : -1); s.y = w.y - (w.r || 0.35) + 0.06;
      s.vx = st.vx * 0.35 - (st.vx > 0 ? 1 : -1) * (1 + Math.random() * 2.5); s.vy = 1 + Math.random() * (1 + sp * 0.12);
    }
  }

  // ------------------------------------------------------------------ drawing blocks
  // seamless row of a painted bank: w,h in px, par = parallax 0 (sky) .. 1 (moves with the road)
  function row(ctx, v, sp, y, w, h, par, off, a) {
    if (!sp || a <= 0.004) return;
    w = Math.round(w); var x = Math.round(wrap(off - S.cx * par, w)) - w; ctx.globalAlpha = min(1, a);
    for (; x < v.W; x += w) ctx.drawImage(sp.cv, x, Math.round(y), w, Math.round(h));
  }
  function wash(ctx, v, col, a) {
    if (v.phone || v.q > 0) {                    // phones: the same darkening as plain painting (exact for middle tones), no multiply over the whole screen
      var A = min(1, a), r = 1 - A * (1 - col[0] / 255), g = 1 - A * (1 - col[1] / 255), b = 1 - A * (1 - col[2] / 255), m = max(1 - r, 1 - g, 1 - b), u = 127.5 / (m || 1);
      if (m < 0.004) return; ctx.globalAlpha = m; ctx.fillStyle = css([(r - 1 + m) * u, (g - 1 + m) * u, (b - 1 + m) * u], 1); ctx.fillRect(0, 0, v.W, v.H); return;
    }
    ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = min(1, a); ctx.fillStyle = css(col, 1); ctx.fillRect(0, 0, v.W, v.H); ctx.globalCompositeOperation = 'source-over'; }
  // streaks (rain, blown sand): one path per call
  function streaks(ctx, v, n, seed, par, ox, oy, len, dx, dy, lw, style, a, top, bot, dodge) {
    var W = v.W + len * 2, H = bot - top, i, x, y, m, g, q, cam = S.cx * par, camy = S.cy * par, wx, k = v.ppm;
    ctx.beginPath();
    for (i = 0; i < n; i++) {
      x = wrap(hash(i, seed) * W + ox * (0.9 + 0.2 * hash(i, seed + 3)) - cam, W) - len; y = top + wrap(hash(i, seed + 1) * H + oy * (0.85 + 0.3 * hash(i, seed + 2)) + camy, H);
      if (dodge) {                                      // not under a roof, and it stops at the road
        m = clamp(floor((x + dx * 0.5) / v.W * MN), 0, MN - 1); if (mask[m]) continue;
        g = gline[m]; if (y > g - dy * 0.25) continue;
        if (y + dy > g) { q = (g - y) / dy; ctx.moveTo(x, y); ctx.lineTo(x + dx * q, g); continue; }
      }
      ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy);
    }
    ctx.globalAlpha = a; ctx.lineWidth = max(1, lw * k); ctx.strokeStyle = style; ctx.stroke();
  }
  // which parts of the screen are under a roof (no rain there)
  var MN = 32, mask = [], gline = []; for (i0 = 0; i0 < MN; i0++) { mask.push(false); gline.push(0); }
  function buildMask(v) {
    var i, g, any = false, x0 = -v.sx(0) / v.ppm, st = v.W / v.ppm / MN;
    for (i = 0; i < MN; i++) { mask[i] = !!(v.inTunnel && v.inTunnel(x0 + (i + 0.5) * st)); any = any || mask[i]; g = gy(v, x0 + (i + 0.5) * st); gline[i] = g == null ? 1e9 : v.sy(g); }
    return any;
  }

  // ---- rain and storm
  function rainBack(ctx, v) {
    var P = S.pal, k = S.k, storm = S.type === 'storm', W = v.W, H = v.H, T = storm ? P.storm : P.cloud, n, L;
    wash(ctx, v, P.veil, (storm ? 0.95 : 0.7) * k);
    if (bolt.on && bolt.t < 0.085 && !reduced()) { ctx.globalAlpha = 0.6; ctx.fillStyle = P.neon ? '#d9b8ff' : '#cfdcf2'; ctx.fillRect(0, 0, W, H * 0.8); }      // the sky lights up behind the clouds
    // low sun: the clouds are lit from the horizon
    var hi = bank('hi', 1024, 300, T, { seed: 3, lobes: 8, rows: 4, n: 4, y0: 0.14, y1: 0.6, size: 0.21, wide: 0.66, solid: 'up', tear: 'down', flat: 0.75, over: 1, lean: 0.5, lx: 0.6, ly: 0.62, strokes: 26, tilt: -0.04, haze: T[3], hz: 0.45 }),
      lo = bank('lo', 1024, 200, tones(T, T[4], 0.22), { seed: 8, lobes: 8, rows: 2, n: 4, y0: 0.4, y1: 0.55, size: 0.2, wide: 0.5, solid: '', tear: 'both', flat: 0.5, over: 0.8, lean: 0.8, lx: 0.6, ly: 0.62, strokes: 18, tilt: -0.05 });
    row(ctx, v, hi, -H * 0.05, H * 1.7, H * (storm ? 0.52 : 0.43), 0.03, ox3 * 0.6, 1.25 * k);
    if (bolt.on) drawBolt(ctx, v);
    // curtains of rain: slanting flat sheets
    if (!S.low) row(ctx, v, painted('curtain', 1024, 256, function (c, w, h) {
      var R = rng(77), i, d, x, ww, b, a; for (i = 0; i < 17; i++) { x = R() * w; ww = 14 + 46 * R(); b = h; a = 0.07 + 0.09 * R(); for (d = -1; d <= 1; d++) { c.fillStyle = css(i % 3 ? T[1] : P.rain, a); c.beginPath(); c.moveTo(x + d * w, 0); c.lineTo(x + ww + d * w, 0); c.lineTo(x + ww * 0.8 - 60 + d * w, b * 0.9); c.lineTo(x + ww * 0.5 - 60 + d * w, b); c.lineTo(x - 66 + d * w, b * 0.86); c.closePath(); c.fill(); } }
      tear(c, w, h, R, 'down');
    }), H * 0.26, H * 1.8, H * 0.5, 0.05, ox3 * 0.8, 0.9 * k);
    if (!S.low) row(ctx, v, lo, H * (storm ? 0.2 : 0.14), H * 1.45, H * 0.27, 0.07, ox3 * 1.2, (storm ? 1 : 0.75) * k);
    L = 0.5 * v.ppm; n = floor((S.low ? 46 : 90) * k * min(1.5, W / H / 1.4));
    streaks(ctx, v, n, 21, 0.45, ox2, oy2, L, L * S.slant, L, 0.015, css(P.rain, 1), 0.26 * k + 0.02, 0, H, false);
    ctx.globalAlpha = 1;
  }
  function drawBolt(ctx, v) {
    var a = bolt.t < 0.085 ? 1 : (bolt.t < 0.16 ? 0.2 : (bolt.t < 0.25 ? 0.95 : max(0, 1 - (bolt.t - 0.25) / 0.17))), i;
    ctx.lineJoin = 'miter';
    ctx.beginPath(); for (i = 0; i < bolt.pts.length; i++) { var p = bolt.pts[i], j; ctx.moveTo(p[0], p[1]); for (j = 2; j < p.length; j += 2) ctx.lineTo(p[j], p[j + 1]); ctx.closePath(); }
    ctx.globalAlpha = 0.5 * a; ctx.strokeStyle = S.pal.neon ? '#ff5ad0' : '#7fb4ff'; ctx.lineWidth = min(v.H, v.W * 0.9) * 0.012; ctx.stroke();
    ctx.globalAlpha = a; ctx.fillStyle = '#fbfaf0'; ctx.fill(); ctx.globalAlpha = 1;
  }
  // the wet road: a dark soaked band, a bright film on the edge, puddles with the sky in them, light smears below
  function wetRoad(ctx, v) {
    var w = S.wet; if (w < 0.03) return;
    var P = S.pal, p = v.ppm, W = v.W, st = 0.5, x0 = floor((-v.sx(0) / p - 1) / st) * st, x1 = x0 + W / p + 2, x, y, on = false, i, m, a, b, g, fx, ww, hh, t = v.clock, prev = null;
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    for (i = 0; i < 2; i++) {
      var dy = i ? -0.005 : 0.2; on = false; prev = null;
      ctx.beginPath();
      for (x = x0; x <= x1; x += st) {
        y = v.inTunnel && v.inTunnel(x) ? null : gy(v, x);
        if (y == null || (prev != null && abs(y - prev) > 1.2)) { on = false; prev = y; continue; }
        if (on) ctx.lineTo(v.sx(x), v.sy(y - dy)); else { ctx.moveTo(v.sx(x), v.sy(y - dy)); on = true; } prev = y;
      }
      ctx.globalAlpha = (i ? 0.8 : 0.46) * w; ctx.strokeStyle = css(i ? P.sheen : mix(P.gloom, [0, 0, 0], 0.4), 1); ctx.lineWidth = i ? max(1, 0.03 * p) : 0.4 * p; ctx.stroke();
    }
    // puddles + smears, at fixed places on flat road
    var pud = painted('puddle', 192, 32, function (c, cw, ch) {      // flat planes: sky light, cloud, dark rim, two hard glints
      var lt = P.neon ? [170, 245, 255] : mix(P.sheen, [255, 244, 220], 0.5), md = P.neon ? [96, 70, 170] : mix(P.cloud[1], P.sky, 0.15), dk = P.neon ? [40, 26, 90] : P.cloud[3], R = rng(31), i2;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(cw, 0); c.lineTo(cw * 0.95, ch * 0.42); c.lineTo(cw * 0.78, ch * 0.74); c.lineTo(cw * 0.6, ch * 0.98); c.lineTo(cw * 0.36, ch * 0.88); c.lineTo(cw * 0.17, ch * 0.62); c.lineTo(cw * 0.05, ch * 0.4); c.closePath(); c.fillStyle = css(dk, 0.95); c.fill(); c.clip();
      c.fillStyle = css(md, 1); c.beginPath(); c.moveTo(0, 0); c.lineTo(cw, 0); c.lineTo(cw * 0.92, ch * 0.4); c.lineTo(cw * 0.76, ch * 0.66); c.lineTo(cw * 0.56, ch * 0.86); c.lineTo(cw * 0.34, ch * 0.72); c.lineTo(cw * 0.12, ch * 0.42); c.closePath(); c.fill();
      c.fillStyle = css(lt, 1); c.beginPath(); c.moveTo(0, 0); c.lineTo(cw, 0); c.lineTo(cw * 0.8, ch * 0.16); c.lineTo(cw * 0.52, ch * 0.3); c.lineTo(cw * 0.24, ch * 0.17); c.closePath(); c.fill();
      for (i2 = 0; i2 < 6; i2++) brush(c, R, cw * (0.12 + 0.6 * R()), ch * (0.3 + 0.45 * R()), cw * (0.08 + 0.12 * R()), 2.2, 0, i2 % 2 ? lt : md, 0.9);
    });
    var smW = smear('w', P.neon ? [90, 240, 255] : mix(P.sheen, P.sky, 0.3)), smB = smear('b', P.neon ? [255, 70, 200] : mix(P.sheen, P.top, 0.3));
    for (m = floor(x0 / 3.1); m * 3.1 < x1; m++) {
      fx = m * 3.1 + 2.4 * hash(m, 91); if (hash(m, 92) > 0.72) continue;
      ww = 1.2 + 2 * hash(m, 93); a = gy(v, fx - ww / 2); b = gy(v, fx + ww / 2); g = gy(v, fx);
      if (a == null || b == null || g == null || abs(a - b) > 0.09 * ww || abs((a + b) / 2 - g) > 0.05 || (v.inTunnel && v.inTunnel(fx))) continue;
      var grow = clamp((w - 0.25 * hash(m, 94)) * 1.5, 0, 1); if (grow < 0.05) continue;
      ww *= 0.5 + 0.5 * grow; hh = 0.24;
      if (pud) { ctx.save(); ctx.translate(v.sx(fx), v.sy(g)); ctx.rotate(-Math.atan2(b - a, ww)); ctx.globalAlpha = 0.95 * grow; ctx.drawImage(pud.cv, -ww * p / 2, -0.02 * p, ww * p, hh * p); ctx.restore(); }
      var sm = m & 1 ? smB : smW;
      if (sm) for (i = 0; i < 2; i++) {
        var sxw = 0.3 + 0.3 * hash(m, 95 + i), shim = 0.65 + 0.35 * sin(S.tw / 12 * (3.2 + i) + m * 1.9);
        ctx.globalAlpha = (P.neon ? 0.7 : 0.5) * grow * shim; ctx.drawImage(sm.cv, v.sx(fx + (i - 0.5) * ww * 0.45 - sxw / 2), v.sy(g) + 0.1 * p, sxw * p, (0.55 + 0.5 * hash(m, 97 + i)) * p * (P.neon ? 1.35 : 1));
      }
    }
    ctx.globalAlpha = 1;
  }
  function smear(n, col) {                          // reflection: stacked flat dabs that get shorter
    return painted('smear' + n, 24, 72, function (c, w, h) { var R = rng(61), i, u, ww; for (i = 0; i < 9; i++) { u = i / 9; ww = w * (0.95 - 0.55 * u) * (0.7 + 0.3 * R()); brush(c, R, (w - ww) / 2 + 3 * (R() - 0.5), u * h + 3, ww, 5.6 - 2.6 * u, 0, col, 0.95 - 0.75 * u); } });
  }
  function rainFront(ctx, v) {
    var P = S.pal, k = S.k, storm = S.type === 'storm', p = v.ppm, i, s, f, a, sp, L = (storm ? 0.95 : 0.75) * p;
    buildMask(v);
    sp = painted('splash', 160, 24, function (c) {      // 5 frames: hit, crown, crown, falling drops, ring. Sharp slivers, two tones
      var lt = mix(P.rain, [255, 255, 255], 0.6), dk = mix(P.rain, P.gloom, 0.35), f2, d, u, cx, h2, ex;
      for (f2 = 0; f2 < 5; f2++) {
        cx = f2 * 32 + 16; u = f2 / 4; c.fillStyle = css(dk, 0.9 - 0.5 * u); c.beginPath(); c.moveTo(cx - 4 - 9 * u, 21.4); c.lineTo(cx, 20 - 0.6 * (1 - u)); c.lineTo(cx + 4 + 9 * u, 21.2); c.lineTo(cx + 1, 22.8); c.closePath(); c.fill();
        c.fillStyle = css(lt, 1);
        if (f2 < 3) for (d = -2; d <= 2; d++) { h2 = (13 - 3 * abs(d)) * sin(PI * (0.3 + 0.42 * u)); ex = cx + d * (2.2 + 4.2 * u); c.beginPath(); c.moveTo(cx + d * 1.6 - 1.1, 21); c.lineTo(ex, 21 - h2); c.lineTo(cx + d * 1.6 + 1.1, 21); c.fill(); }
        else if (f2 === 3) for (d = -2; d <= 2; d++) { ex = cx + d * 4.6; h2 = 10 - 2.5 * abs(d); c.beginPath(); c.moveTo(ex, 21 - h2 - 2.4); c.lineTo(ex + 1, 21 - h2); c.lineTo(ex, 21 - h2 + 1.4); c.lineTo(ex - 1, 21 - h2); c.fill(); }
      }
    });
    if (sp) for (i = 0; i < NS; i++) {
      s = splash[i]; if (!s.on) continue; f = min(4, floor(s.t * 5)); a = 0.42 * s.s;
      ctx.globalAlpha = 0.8; ctx.drawImage(sp.cv, f * sp.w / 5, 0, sp.w / 5, sp.h, v.sx(s.x) - a * p / 2, v.sy(s.y) - a * 0.66 * p, a * p, a * 0.75 * p);
    }
    // near rain: a fine layer and a few long drops close to the lens
    var n = floor((S.low ? 40 : 84) * k * min(1.5, v.W / v.H / 1.4));
    streaks(ctx, v, n, 51, 1, ox1, oy1, L, L * S.slant, L, 0.018, css(P.rain, 1), 0.2 + 0.2 * k, 0, v.H, true);
    streaks(ctx, v, floor(n * 0.16), 71, 1.35, ox1 * 1.3, oy1 * 1.3, L * 1.8, L * 1.8 * S.slant, L * 1.8, 0.034, css(mix(P.rain, [255, 255, 255], 0.4), 1), 0.15 * k, 0, v.H, true);
    if (P.neon) streaks(ctx, v, floor(n * 0.3), 81, 1, ox1, oy1, L, L * S.slant, L, 0.02, 'rgb(255,110,215)', 0.32 * k, 0, v.H, true);
    // spindrift: thin drawn sheets the gusts tear off the wet road
    if (storm || S.wet > 0.5) gustRow(ctx, v, gusts('rain', [mix(P.rain, [255, 255, 255], 0.4), P.rain, P.rain, P.cloud[2], P.cloud[3]]), storm ? 5.2 : 8, 0.12, 0.5, (storm ? 0.5 : 0.25) * k, 9);
    if (S.flash > 0.02) { ctx.globalAlpha = 0.3 * S.flash * (1 - 0.7 * S.tunnel) * (reduced() ? 0.35 : 1); ctx.fillStyle = '#d5e2ff'; ctx.fillRect(0, 0, v.W, v.H); }
    ctx.globalAlpha = 1;
  }
  function drawSpray(ctx, v) {
    var P = S.pal, i, s, u, r, g = painted('spray', 128, 32, function (c) {      // 4 frames of thrown water: slivers in two tones
      var f, j, R, a, d; for (f = 0; f < 4; f++) for (j = 0; j < 9; j++) { R = rng(j + 5); a = R() * TAU; d = (3 + 9 * R()) * (0.5 + f * 0.2); brush(c, R, f * 32 + 16 + cos(a) * d, 16 + sin(a) * d, 7 - f, 3.6 - 0.7 * f, a * 0.3 - 0.5, j % 3 ? mix(P.rain, [255, 255, 255], 0.55) : P.cloud[1], 0.95); }
    }); if (!g) return;
    for (i = 0; i < NP; i++) { s = spray[i]; if (!s.on) continue; u = s.t / s.life; r = s.r * (0.9 + 1.3 * u) * v.ppm; ctx.globalAlpha = 0.9 * (1 - u * u); ctx.drawImage(g.cv, min(3, floor(u * 4)) * g.w / 4, 0, g.w / 4, g.h, v.sx(s.x) - r, v.sy(s.y) - r, 2 * r, 2 * r); }
    ctx.globalAlpha = 1;
  }

  // ---- scirocco
  // puffs that stand on the road and roll with the wind: each lives its 8 drawings, then starts again somewhere else
  function puffRow(ctx, v, sp, st, w, par, a, seed, sink, life) {
    if (!sp || a < 0.01) return;
    var p = v.ppm, x0 = -v.sx(0) / p, off = ox3 / p * par, i = floor((x0 - w - off) / st), x, y, u, f, n, ww, L = life || 0.55;
    for (; (x = i * st + off) < x0 + v.W / p + w; i++) {
      u = S.tw / 12 * L * (0.8 + 0.4 * hash(i, seed)) + hash(i, seed + 1); n = floor(u); f = min(PF - 1, floor((u - n) * PF)); x += st * 0.9 * hash(i + n * 13, seed + 2);
      if (hash(i + n * 7, seed + 3) > 0.8 || (v.inTunnel && v.inTunnel(x))) continue;
      y = gy(v, x); if (y == null) continue; ww = w * (0.6 + 0.6 * hash(i + n * 5, seed + 4)) * p; puff(ctx, sp, f, v.sx(x), v.sy(y) + sink * p, ww, ww * 0.7, a);
    }
  }
  function gustRow(ctx, v, sp, st, lo, hi, a, seed) {
    if (!sp || a < 0.01) return;
    var p = v.ppm, x0 = -v.sx(0) / p, off = ox3 / p * 1.5, w = 4.6, i = floor((x0 - w - off) / st), x, y, u, f, n, ww, ch = sp.h / GF;
    for (; (x = i * st + off) < x0 + v.W / p + w; i++) {
      u = S.tw / 12 * 0.95 + hash(i, seed) * 3; n = floor(u); f = floor((u - n) * (GF + 3)); if (f >= GF) continue; x += st * 0.8 * hash(i + n * 13, seed + 1);
      y = gy(v, x); if (y == null || (v.inTunnel && v.inTunnel(x))) continue; ww = w * (0.6 + 0.7 * hash(i + n * 5, seed + 2)) * p;
      ctx.globalAlpha = a; ctx.drawImage(sp.cv, 0, f * ch, sp.w, ch, v.sx(x) - ww / 2, v.sy(y + lo + (hi - lo) * hash(i + n * 3, seed + 3)) - ww * 0.12, ww, ww * GH / GW);
    }
  }
  // The storm: leaning columns of dust that leave the picture at the top, billows at their foot, a low flat plain, and
  // one calm bright corner ahead of the rider. Light always comes from the calm side (right).
  function gloomOf(T) { return mix(T[4], [66, 36, 24], 0.55); }
  function calmOf(T) { return mix(T[0], [255, 238, 226], 0.7); }
  function stormSky(T) {
    return painted('stormsky', 720, 400, function (c, w, h) {
      var R = rng(131), i, x, y, u, q, dk = gloomOf(T), md = mix(T[3], T[2], 0.35), lt = calmOf(T), col, a;
      function at(px, py) { var d = Math.hypot((px / w - 0.9) * 1.25, (py / h - 0.97) * 0.95), t = clamp(d * 1.16 - 0.05, 0, 1); return t < 0.42 ? mix(lt, mix(T[1], T[2], 0.3), Math.pow(t / 0.42, 1.25)) : (t < 0.72 ? mix(mix(T[1], T[2], 0.35), md, (t - 0.42) / 0.3) : mix(md, dk, (t - 0.72) / 0.28)); }
      for (y = 0; y < h; y += 20) for (x = 0; x < w; x += 24) { c.fillStyle = css(at(x + 12, y + 10), 1); c.fillRect(x, y, 25, 21); }
      for (i = 0; i < 620; i++) {                    // strokes sweep around the light like a slow whirl
        x = R() * w * 1.1 - w * 0.05; y = R() * h; u = R(); q = Math.atan2(y - h * 0.97, x - w * 0.9) + PI / 2; col = mix(at(x, y), u < 0.5 ? T[0] : dk, 0.05 + 0.09 * R());
        brush(c, R, x, y, 60 + 130 * R(), 9 + 22 * R(), q + (R() - 0.5) * 0.3, col, 0.5, 8);
      }
      c.globalCompositeOperation = 'destination-out';      // the far town still shimmers through in the calm corner
      for (i = 0; i < 26; i++) { a = R(); brush(c, R, w * (0.6 + 0.4 * R()), h * (0.8 + 0.2 * a), 120 + 90 * R(), 16 + 16 * R(), 0, [0, 0, 0], 0.16); }
    });
  }
  // one column: a ribbed trunk of dust. fx = foot, tx = top (0..1 of the width), r = half width at the waist
  function column(c, w, h, seed, fx, tx, r, T, hazy) {
    var R = rng(seed), n = 15, i, k, u, x, y, rr, TT, dk = gloomOf(T), pts = [], a, q, sd, O = { lx: 0.85, ly: -0.3, flat: 1, over: 1, lean: 0.35, lobes: 8, rim: 0, st: 3 };
    function sp(t) { var b = t * t * (3 - 2 * t); return [w * (fx + (tx - fx) * (0.35 * t + 0.65 * b) - 0.05 * sin(t * PI)), h * (0.95 - 1.05 * t), r * (0.62 + 0.55 * Math.pow(1 - t, 3) + 1.15 * Math.pow(t, 1.7))]; }
    for (i = n; i >= 0; i--) {
      u = i / n; pts = sp(u); rr = pts[2] * (0.86 + 0.2 * sin(i * 1.9 + seed) + 0.12 * sin(i * 0.8 + seed * 2));      // it bulges and thins out
      for (k = -1; k <= 1; k++) {
        TT = tones(k < 0 ? tones(T, T[4], 0.62) : (k === 0 ? tones(T, T[3], 0.34) : T), k < 0 ? dk : hazy, k < 0 ? 0.35 : 0.22); TT = tones(TT, dk, 0.5 * u * u);
        q = 0.5 + 0.62 * R() * R() + 0.12 * R(); mass(c, seed * 50 + i * 3 + k, pts[0] + k * rr * 0.62 + rr * 0.2 * (R() - 0.5), pts[1] + h * 0.03 * R(), rr * q * (k > 0 ? 0.62 : 0.8), h * (0.055 + 0.1 * R()), TT, O);
      }
    }
    for (i = 0; i < 28; i++) {                       // the wind tears strips off both flanks
      u = 0.12 + 0.88 * R(); k = R() < 0.6 ? -1 : 1; pts = sp(u); a = sp(u + 0.08); q = Math.atan2(a[1] - pts[1], a[0] - pts[0]) - k * (-0.08 - 0.26 * R());
      brush(c, R, pts[0] + k * pts[2] * (0.75 + 0.3 * R()), pts[1], h * (0.1 + 0.13 * R()), 8 + 15 * R(), q, mix(k < 0 ? mix(T[4], T[3], 0.4) : mix(T[1], hazy, 0.4), dk, 0.55 * u), 0.7, k * 12);
    }
    for (i = 0; i < 90; i++) {                       // ribs: long strokes that climb with the column
      u = 0.05 + 0.8 * R(); k = R() * 2 - 1; pts = sp(u); a = sp(u + 0.1); x = pts[0] + k * pts[2]; y = pts[1]; q = Math.atan2(a[1] - y, a[0] + k * a[2] - x);
      TT = k > 0.35 ? (R() < 0.6 ? mix(T[0], T[1], 0.45) : T[2]) : (k > -0.25 ? (R() < 0.4 ? T[1] : T[3]) : (R() < 0.3 ? T[3] : mix(T[4], dk, 0.5)));
      brush(c, R, x, y, h * (0.08 + 0.14 * R()), 4 + 9 * R(), q, mix(mix(TT, hazy, 0.15), dk, 0.5 * u * u), 0.62, k * 6);
    }
  }
  // billows rolling out at the foot, from tall on the left to nothing at x1
  function foot(c, w, h, seed, x0, x1, size, T, o) {
    var R = rng(seed), i, j, x, y, r, u, q, n = o.n;
    for (j = 0; j < 3; j++) for (i = 0; i < n; i++) {
      u = clamp((i + 0.8 * R()) / n, 0, 1); x = w * (x0 + (x1 - x0) * u); q = Math.pow(1 - u, 0.7) * (0.7 + 0.5 * abs(sin(u * 9 + seed))) + 0.12; r = size * h * q * (0.75 + 0.4 * R()) * (1 - 0.17 * j); y = h * o.y - r * (0.95 - 0.42 * j);
      mass(c, seed * 90 + j * 40 + i, x, y, r * 1.3, r, tones(tones(T, T[3], (j === 0 ? 0.42 : (j === 1 ? 0.18 : 0))), o.haze, o.hz), { lx: 0.8, ly: -0.5, flat: 0.8, over: 1, lean: -0.25, lobes: 9, rim: j === 2 ? 1 : 0 });
    }
    for (i = 0; i < 44; i++) { u = R(); brush(c, R, w * (x0 + (x1 - x0) * u), h * (o.y - 0.035 * R()), w * (0.05 + 0.1 * R()), h * (0.012 + 0.02 * R()), 0, mix(R() < 0.5 ? T[1] : T[3], o.haze, o.hz), 0.7); }      // the foot blurs into the plain
  }
  function towers(T, near) {
    return painted(near ? 'towers1' : 'towers0', 1024, 520, function (c, w, h) {
      var hz = mix(T[1], T[2], 0.5);
      if (near) { column(c, w, h, 5, 0.2, -0.02, w * 0.085, T, T[1]); column(c, w, h, 9, 0.5, 0.36, w * 0.062, T, T[1]); foot(c, w, h, 3, -0.04, 0.84, 0.2, T, { n: 11, y: 0.965, haze: T[1], hz: 0.05 }); }
      else { var F = tones(T, hz, 0.42); column(c, w, h, 14, 0.36, 0.14, w * 0.07, F, hz); column(c, w, h, 17, 0.7, 0.62, w * 0.042, F, hz); foot(c, w, h, 7, 0.1, 0.98, 0.12, T, { n: 13, y: 0.96, haze: hz, hz: 0.45 }); }
      c.globalCompositeOperation = 'destination-out'; var g = c.createLinearGradient(0, h * 0.955, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.7, '#000'); c.fillStyle = g; c.fillRect(0, h * 0.955, w, h * 0.05);
    });
  }
  function plain(T) {                                // flat land under the storm, combed by the wind; repeats
    return painted('plain', 1024, 160, function (c, w, h) {
      var R = rng(151), i, x, y, u, l, sd, col, d; for (y = 0; y < h; y += 8) { c.fillStyle = css(mix(mix(T[1], T[2], 0.55), mix(T[3], T[2], 0.4), y / h), 1); c.fillRect(0, y, w, 9); }
      for (i = 0; i < 150; i++) { u = R(); x = R() * w; y = h * (0.02 + 0.96 * u); l = w * (0.07 + 0.2 * R()); sd = R() * 1e4 | 0; col = R() < 0.42 ? mix(T[0], T[1], 0.5) : (R() < 0.6 ? T[3] : T[2]); for (d = -1; d <= 0; d++) brush(c, rng(sd), x + d * w, y, l, 1.6 + 7 * u * R() + 1.4, 0, col, 0.5); }
    });
  }
  function snakes(T) {                               // sand running over the plain in thin pointed streaks; repeats
    return painted('snakes', 1024, 128, function (c, w, h) { var R = rng(163), i, x, y, l, sd, d, u; for (i = 0; i < 64; i++) { u = R(); x = R() * w; y = h * (0.04 + 0.92 * u); l = w * (0.06 + 0.16 * R()); sd = R() * 1e4 | 0; for (d = -1; d <= 0; d++) brush(c, rng(sd), x + d * w, y, l, 1.4 + 3.4 * u, 0, i % 4 ? T[0] : T[1], 0.85, 1.5); } });
  }
  // z = { W, H, base (px, foot of the picture's plain), k, T, clock, tw, cam (px), wind (px), gust, low, ground (px, where the plain ends) }
  function stormWall(ctx, z) {
    var W = z.W, k = z.k, T = z.T, hz = z.base - z.H * 0.085, w = max(W * 0.86, hz * 1.35), h = hz * 1.06, near = towers(T, 1), far = towers(T, 0), sky = stormSky(T), x, i, r, q, f, sh, pl = plain(T), sn = snakes(T), pw = Math.round(z.H * 2.2), P = puffs('dust', T, 41, { lx: 0.72, ly: -0.62, lean: 0.3 });
    if (sky) { ctx.globalAlpha = min(1, 1.25 * k); ctx.drawImage(sky.cv, 0, 0, W, hz + z.H * 0.012); }
    // it leans in when it blows and steps back in a lull
    x = W * 0.74 - w - W * 0.16 * (1 - k);
    if (far) { sh = 0.02 * sin(z.clock * 0.21); ctx.save(); ctx.transform(1, 0, sh, 1, x + W * 0.13 - sh * hz - wrapSoft(z.cam * 0.012, W * 0.05), hz - h * 0.955); ctx.globalAlpha = min(1, 1.2 * k); ctx.drawImage(far.cv, 0, 0, w, h); ctx.restore(); }
    if (near) { sh = 0.03 * sin(z.clock * 0.16 + 1); ctx.save(); ctx.transform(1, 0, sh, 1, x - sh * hz - wrapSoft(z.cam * 0.02, W * 0.08), hz - h * 0.955); ctx.globalAlpha = min(1, 1.3 * k); ctx.drawImage(near.cv, 0, 0, w, h); ctx.restore(); }
    // the plain, with the sand running over it
    if (pl) { q = Math.round(max(z.H * 0.2, (z.ground || 0) - hz)); ctx.globalAlpha = min(1, 1.3 * k); for (i = Math.round(-wrap(z.cam * 0.1, pw)); i < W; i += pw) ctx.drawImage(pl.cv, i, Math.round(hz), pw, q);
      if (sn) { ctx.globalAlpha = min(1, 0.85 * k); for (i = Math.round(wrap(z.wind * 0.55 - z.cam * 0.12, pw)) - pw; i < W; i += pw) ctx.drawImage(sn.cv, i, Math.round(hz + z.H * 0.004), pw, Math.round(q * 0.9)); } }
    // the foot keeps boiling: drawn puffs, bigger under the columns
    if (P && !z.low) for (i = 0; i < 7; i++) { q = z.tw / 12 * (0.34 + 0.12 * hash(i, 261)) + hash(i, 262); f = floor(q); r = z.H * (0.3 - 0.028 * i) * (0.8 + 0.4 * hash(i + f * 7, 263)); puff(ctx, P, min(PF - 1, floor((q - f) * PF)), W * (0.02 + 0.095 * i + 0.05 * hash(i + f * 5, 264)) - W * 0.16 * (1 - k), hz + z.H * 0.012, r * 1.5, r, 0.8 * k); }
    ctx.globalAlpha = 1;
  }
  function wrapSoft(a, n) { return n * sin(a / n); }      // parallax that sways instead of running out of the picture
  var Z = {};
  function dustBack(ctx, v) {
    var P = S.pal, T = P.dust, k = S.k, H = v.H, g0 = gy(v, v.x), aim = clamp(g0 == null ? H * 0.62 : v.sy(g0), H * 0.45, H * 0.86);
    S.base = S.base == null || abs(S.base - aim) > H * 0.3 ? aim : S.base + (aim - S.base) * min(1, num(v.dt, 0) * 1.2);      // a calm horizon, whatever the road does
    Z.W = v.W; Z.H = H; Z.base = S.base; Z.k = clamp(k * 1.15, 0, 1); Z.T = T; Z.clock = v.clock; Z.tw = S.tw; Z.cam = S.cx; Z.wind = ox3; Z.low = S.low; Z.ground = H;
    stormWall(ctx, Z);
    puffRow(ctx, v, puffs('dust', T, 41, { lx: 0.72, ly: -0.62, lean: 0.3 }), S.low ? 4.8 : 3, 3.6, 0.6, 0.7 * k, 211, 0.35, 0.4);
    ctx.globalAlpha = 1;
  }
  // for scenes (any transform, 0,0 = top left): the same storm. o = { t, k, horizon (0..1), night, flip (storm on the right), over (keep what is already painted in the calm corner) , cam, colors (5 tones: rim, light, middle, shadow, deep) }
  function scene(ctx, W, H, o) {
    if (!ctx || !(W > 2) || !(H > 2)) return false; o = o || {};
    if (!S.H) S.q = clamp(H * num(o.scale, 1) / 800, 0.7, 1.35);
    var t = num(o.t, 0), T = o.colors && o.colors.length === 5 ? o.colors.map(function (c) { return typeof c === 'string' ? hex(c) || [200, 150, 90] : c; }) : (S.pal ? S.pal.dust : palette({ night: o.night }).dust);
    ctx.save();
    try { ctx.globalCompositeOperation = 'source-over'; if (o.flip) { ctx.translate(W, 0); ctx.scale(-1, 1); } if (!o.over) { ctx.globalAlpha = clamp(num(o.k, 1), 0, 1); ctx.fillStyle = css(calmOf(T), 1); ctx.fillRect(0, 0, W, H); } stormWall(ctx, { W: W, H: H, base: H * (num(o.horizon, 0.72) + 0.085), k: clamp(num(o.k, 1), 0, 1), T: T, clock: t, tw: floor(t * 12 + 0.01), cam: num(o.cam, 0), wind: -t * H * 0.35, low: false, ground: H }); }
    catch (e) { if (!S.err && root.console) { S.err = true; console.error('[weather art]', e); } }
    ctx.restore(); return true;
  }
  function dustFront(ctx, v) {
    var P = S.pal, T = P.dust, k = S.k * (1 - 0.85 * S.tunnel), p = v.ppm, H = v.H, g = abs(S.gust), g0 = gy(v, v.x), base = g0 == null ? H * 0.62 : v.sy(g0), L = (0.6 + 0.8 * g) * p;
    buildMask(v);
    puffRow(ctx, v, puffs('dust', T, 41, { lx: 0.72, ly: -0.62, lean: 0.3 }), S.low ? 3.4 : 1.9, 1.7, 1.1, 0.6 * k, 221, 0.08, 0.75);
    gustRow(ctx, v, gusts('dust', T), S.low ? 6 : 3.4, 0.2, 3.4, (0.62 + 0.3 * g) * k, 231);
    // blown grains: short hard dashes, thickest just over the road
    streaks(ctx, v, floor((S.low ? 20 : 44) * k), 101, 1, ox3 * 2.4, sin(v.clock * 1.3) * 0.3 * p, L, L, 0.05 * L, 0.024, css(T[0], 1), 0.5 * k, 0, H, true);
    streaks(ctx, v, floor((S.low ? 14 : 30) * k), 111, 1, ox3 * 3, sin(v.clock * 0.9) * 0.2 * p, L * 0.7, L * 0.7, 0, 0.034, css(T[3], 1), 0.5 * k, max(0, base - 1.1 * p), base + 0.1 * p, true);
    // now and then a torn sheet of sand passes close to the lens
    if (!S.low) {
      var near = bank('dnear', 768, 300, T, { seed: 47, plumes: 20, lobes: 10, rims: 0, melt: 0.5, rows: 2, n: 3, y0: 0.42, y1: 0.58, size: 0.15, wide: 0.42, solid: '', tear: 'both', flat: 0.7, over: 0.8, lean: 0.8, lx: 0.72, ly: -0.6, strokes: 46, tilt: 0.04 }), ww = H * 2.2, x = wrap(ox3 * 1.7 - S.cx * 1.3, v.W + ww * 2.2) - ww;
      if (near) { ctx.globalAlpha = min(0.42, (0.2 + 0.25 * g) * k); ctx.drawImage(near.cv, x, H * 0.02, ww, H * 0.95); }
    }
    ctx.globalAlpha = 1;
  }

  // ---- fog: flat sheets, one behind the other, warm on top and cool below
  function fogTile(key, T, seed) {
    return bank(key, 1024, 220, T, { seed: seed, lobes: 9, rims: 0, melt: 0.6, rows: 3, n: 3, y0: 0.36, y1: 0.62, size: 0.15, wide: 0.72, solid: 'down', tear: 'down', flat: 0.6, over: 1, lean: 1.4, lx: 0.5, ly: -0.8, strokes: 80, tilt: 0 });
  }
  function fogBack(ctx, v) {
    var P = S.pal, T = P.fog, k = S.k, H = v.H, g0 = gy(v, v.x), base = g0 == null ? H * 0.62 : clamp(v.sy(g0), H * 0.4, H * 0.9);
    ctx.globalAlpha = 0.42 * k; ctx.fillStyle = css(T[2], 1); ctx.fillRect(0, 0, v.W, H);
    row(ctx, v, fogTile('fog1', tones(T, T[1], 0.55), 53), base - H * 0.44, H * 2.1, H * 0.4, 0.04, ox3 * 0.25, 0.75 * k);
    shafts(ctx, v, T[0], 0.4 * k, 5);
    if (!S.low) row(ctx, v, fogTile('fog2', tones(T, T[2], 0.3), 57), base - H * 0.29, H * 1.8, H * 0.32, 0.12, -ox3 * 0.3, 0.72 * k);
    row(ctx, v, fogTile('fog3', T, 59), base - H * 0.15, H * 1.5, H * 0.26, 0.3, ox3 * 0.6, 0.78 * k);
    ctx.globalAlpha = 1;
  }
  function fogFront(ctx, v) {
    var P = S.pal, T = P.fog, k = S.k * (1 - 0.7 * S.tunnel), p = v.ppm, i, x, y, w = 6.4, st = 3.6, x0 = -v.sx(0) / p, off = ox3 / p * 0.8,
      b = painted('wisp', 512, 128, function (c, cw, ch) {      // one low wisp: long lens shapes, torn at both ends
        var R = rng(67), j, u; for (j = 0; j < 3; j++) mass(c, 670 + j, cw * (0.34 + 0.16 * j), ch * (0.62 + 0.05 * j), cw * (0.3 - 0.05 * j), ch * (0.2 - 0.03 * j), T, { lx: 0.4, ly: -0.8, flat: 0.5, over: 1, lean: 1.6, lobes: 9, rim: 0 });
        for (j = 0; j < 26; j++) { u = R(); brush(c, R, cw * (0.02 + 0.66 * R()), ch * (0.42 + 0.4 * u), cw * (0.14 + 0.2 * R()), 3 + 8 * R(), (R() - 0.5) * 0.08, T[u < 0.35 ? 1 : (u < 0.75 ? 2 : 3)], 0.8); }
      });
    if (b) for (i = floor((x0 - w - off) / st); (x = i * st + off) < x0 + v.W / p; i++) {      // they lie on the road
      y = gy(v, x + w / 2); if (y == null || hash(i, 66) > 0.8) continue;
      ctx.globalAlpha = (0.34 + 0.2 * hash(i, 63) + 0.08 * sin(v.clock * 0.5 + i)) * k; ctx.drawImage(b.cv, v.sx(x), v.sy(y) - (0.85 + 0.3 * hash(i, 64)) * p, w * p, 1.25 * p);
    }
    if (!S.low && b) { var ww = v.H * 2.4; ctx.globalAlpha = 0.22 * k; ctx.drawImage(b.cv, wrap(ox3 * 1.6 - S.cx * 1.25, v.W + ww * 1.6) - ww, v.H * 0.16, ww, v.H * 0.62); }
    ctx.globalAlpha = 1;
  }

  // ---- heat: the horizon really wobbles (one copy of the band, drawn back in slices)
  function heatBack(ctx, v) {
    var P = S.pal, k = S.k, H = v.H, W = v.W, g0 = gy(v, v.x), base = g0 == null ? H * 0.62 : clamp(v.sy(g0), H * 0.3, H), bh = floor(H * 0.3), y0 = floor(base - bh), i, n = 20, sh, dx, c, sc = 0.5;
    if (!reduced() && !S.low && ctx.canvas && k > 0.05 && y0 > 0) {
      var cw = floor(W * sc), ch = floor(bh * sc);
      if (!hz || hz.width !== cw || hz.height !== ch) hz = mk(cw, ch);
      c = c2d(hz);
      if (c) {
        c.drawImage(ctx.canvas, 0, y0 * num(v.ry, 1), W * num(v.rx, 1), bh * num(v.ry, 1), 0, 0, cw, ch);
        ctx.globalAlpha = 0.85; sh = bh / n;
        for (i = 0; i < n; i++) {
          var u = i / (n - 1); dx = (sin(S.tw * 0.43 + i * 0.95) + 0.6 * sin(S.tw * 0.69 + i * 1.7)) * H * 0.0042 * k * (0.25 + 0.75 * u);
          ctx.drawImage(hz, 0, i * ch / n, cw, ch / n, dx, y0 + i * sh + sin(S.tw * 0.33 + i) * H * 0.0012, W, sh + 1);
        }
      }
    }
    // bands of glare over the horizon, flat, each paler than the one above
    var sun = mix(P.sky, [255, 226, 160], 0.6), hot = mix(P.sky, [255, 150, 70], 0.5);
    row(ctx, v, painted('glare', 1024, 256, function (c, w, h) {
      var R = rng(91), j, i3, yy, col, d, x, l, ww, sd; for (j = 0; j < 4; j++) {
        yy = h * (0.3 + 0.18 * j); col = mix(hot, mix(sun, [255, 246, 214], 0.5), j / 3); c.fillStyle = css(col, 0.42); c.fillRect(0, yy, w, h * (j < 3 ? 0.18 : 0.2));
        for (i3 = 0; i3 < 16; i3++) { x = R() * w; l = w * (0.06 + 0.16 * R()); ww = h * (0.02 + 0.05 * R()); sd = i3 * 7 + j; for (d = -1; d <= 0; d++) brush(c, rng(sd), x + d * w, yy + (R(), 0) - ww * 0.2, l, ww, 0, col, 0.42); }
      }
      tear(c, w, h, R, 'down');
    }), base - H * 0.36, H * 2, H * 0.42, 0.03, 0, 0.72 * k);
    shafts(ctx, v, mix(sun, [255, 240, 200], 0.5), 0.34 * k, 5);
    ctx.globalAlpha = 1;
  }
  function heatFront(ctx, v) {
    var P = S.pal, k = S.k * (1 - S.tunnel), p = v.ppm, m, x0 = -v.sx(0) / p, x1 = x0 + v.W / p, x, y, a, b, u, w, mid = v.x,
      mir = painted('mirage', 192, 14, function (c, cw, ch) { var R = rng(23), wt = mix(P.top, [225, 244, 250], 0.65), i; for (i = 0; i < 9; i++) brush(c, R, cw * (0.02 + 0.5 * R()), 2 + (i % 4) * 3.2, cw * (0.2 + 0.28 * R()), 3, 0, i % 3 ? wt : mix(P.top, wt, 0.35), 0.95); }),
      th = painted('thread', 160, 96, function (c, w2, h2) {      // 4 drawings of a rising, wavering ribbon of hot air
        for (var f = 0; f < 4; f++) for (var j = 0; j < 2; j++) { var L = [], Q = [], i, q, xx, hw; for (i = 0; i <= 14; i++) { q = i / 14; xx = f * 40 + 15 + j * 10 + sin(q * 8 + f * 1.57 + j) * 5; hw = (j ? 1 : 2) * sin(PI * q) + 0.15; L.push(xx - hw, h2 * (0.98 - 0.94 * q)); Q.unshift(xx + hw, h2 * (0.98 - 0.94 * q)); } poly(c, L.concat(Q), 1, 0, 0); c.fillStyle = css(j ? [255, 214, 150] : [255, 242, 210], 0.8); c.fill(); }
      });
    // false water that keeps its distance: only well ahead of / behind the bike
    if (mir) for (m = floor(x0 / 4.3); m * 4.3 < x1; m++) {
      x = m * 4.3 + 2 * hash(m, 121); u = clamp((abs(x - mid) - 4.5) / 4, 0, 1); if (u <= 0) continue;
      y = gy(v, x); w = 2 + 2 * hash(m, 122); a = gy(v, x - w / 2); b = gy(v, x + w / 2); if (y == null || a == null || b == null || abs(a - b) > 0.12 * w) continue;
      ctx.globalAlpha = 0.6 * k * u * (0.7 + 0.3 * sin(v.clock * 6 + m)); ctx.drawImage(mir.cv, v.sx(x - w / 2), v.sy(y) - 0.09 * p, w * p, 0.13 * p);
    }
    if (th) for (m = floor(x0 / 2.7); m * 2.7 < x1; m++) {
      x = m * 2.7 + 1.6 * hash(m, 125); y = gy(v, x); if (y == null) continue; u = wrap(v.clock * (0.3 + 0.2 * hash(m, 126)) + hash(m, 127), 1);
      ctx.globalAlpha = 0.42 * k * sin(PI * u); ctx.drawImage(th.cv, ((S.tw >> 1) + m & 3) * th.w / 4, 0, th.w / 4, th.h, v.sx(x + 0.12 * sin(v.clock * 2 + m)), v.sy(y + 0.1 + u * 0.9) - 1.3 * p, 0.45 * p, 1.4 * p);
    }
    ctx.globalAlpha = 1;
  }

  // ---- embers of the siege
  function embersBack(ctx, v) {
    var P = S.pal, T = P.smoke, k = S.k, H = v.H, i, i0b, x, r, f, g0 = gy(v, v.x), base = g0 == null ? H * 0.62 : clamp(v.sy(g0), H * 0.4, H * 0.9),
      O = { lobes: 8, rows: 3, n: 4, y0: 0.28, y1: 0.6, size: 0.2, wide: 0.56, solid: '', tear: 'both', flat: 0.7, over: 0.9, lean: 0.7, lx: 0.35, ly: 0.8, strokes: 26, tilt: -0.05, seed: 71 };      // lit from the fires below
    wash(ctx, v, [255, 206, 168], 0.7 * k);
    row(ctx, v, bank('smoke', 1024, 300, T, O), -H * 0.07, H * 1.6, H * 0.44, 0.05, ox3 * 0.7, 0.85 * k);
    // fires behind the walls: a flat stepped glow and drawn flames
    var gl = painted('fireglow', 256, 160, function (c, w, h) {      // tongues of light, strokes fanning up from the fire
        var j, R = rng(83), a, C = [[206, 78, 40], [238, 120, 48], [255, 184, 96]]; for (j = 0; j < 42; j++) { a = -PI / 2 + (R() - 0.5) * 2.6; brush(c, R, w / 2 + cos(a) * 8, h * 0.94, (34 + 92 * R()) * (1 - 0.28 * floor(j / 14)) * (0.75 + 0.25 * abs(cos(a))), 26 - 5 * floor(j / 14), a, C[floor(j / 14)], 0.17); }
      }),
      fl = painted('flame', 384, 96, function (c) {      // 4 drawings, 3 tones, sharp tongues
        var C = [[196, 58, 30], [246, 128, 40], [255, 222, 130]], f2, j, n; for (f2 = 0; f2 < 4; f2++) for (j = 0; j < 3; j++) { var R = rng(f2 * 9 + 3), w = 40 - 11 * j, h2 = 84 - 24 * j; c.beginPath(); c.moveTo(f2 * 96 + 48 - w, 94); for (n = 0; n < 5; n++) { c.lineTo(f2 * 96 + 48 - w + (n + 0.35 + 0.3 * R()) * w * 0.4, 94 - h2 * (0.45 + 0.55 * R()) * (1 - 0.28 * abs(n - 2))); c.lineTo(f2 * 96 + 48 - w + (n + 1) * w * 0.4, 94 - h2 * 0.2 * (n < 4 ? 1 : 0)); } c.closePath(); c.fillStyle = css(C[j], 1); c.fill(); }
      });
    i0b = floor(S.cx * 0.12 / (H * 0.8)) - 1;
    for (i = i0b; i < i0b + 6; i++) {
      x = (i + 0.6 * hash(i, 131)) * H * 0.8 - S.cx * 0.12; r = H * (0.2 + 0.12 * hash(i, 132)); f = (S.tw >> 1) + i * 3 & 3;
      if (gl) { ctx.globalAlpha = (0.75 + 0.15 * (f & 1)) * k; ctx.drawImage(gl.cv, x - r * 1.4, base - r * 1.45, r * 2.8, r * 1.75); }
      if (fl && hash(i, 133) < 0.7) { ctx.globalAlpha = 0.9 * k; ctx.drawImage(fl.cv, f * fl.w / 4, 0, fl.w / 4, fl.h, x - r * 0.3, base - r * 0.72, r * 0.6, r * 0.6); }
    }
    embers(ctx, v, S.low ? 14 : 30, 0.4, 0.7, 141, 0.85 * k);
    ctx.globalAlpha = 1;
  }
  // sparks are cut slivers with a pale heart and a flat halo; the drawing changes on twos, the flight is smooth
  function embers(ctx, v, n, par, size, seed, a) {
    var sh = painted('spark', 128, 32, function (c) {
        var f, h2 = [[15, 0.2], [11, 0.9], [13, -0.5], [8, 0.4]], g; for (f = 0; f < 4; f++) { g = h2[f]; c.save(); c.translate(f * 32 + 16, 16); c.rotate(g[1]); poly(c, [0, -g[0], 5.5, -2, 4, 6, 0, g[0] * 0.8, -6, 3, -4, -5], 1, 0, 0); c.fillStyle = 'rgba(232,84,28,0.42)'; c.fill(); poly(c, [0, -g[0] * 0.8, 3, 0, 0, g[0] * 0.6, -3, 1], 1, 0, 0); c.fillStyle = 'rgb(255,150,48)'; c.fill(); poly(c, [0, -g[0] * 0.45, 1.5, 0, 0, g[0] * 0.3, -1.5, 0], 1, 0, 0); c.fillStyle = 'rgb(255,240,190)'; c.fill(); c.restore(); }
      }), p = v.ppm, W = v.W + 2 * p, H = v.H * 1.1, i, t, u, x, y, r, rise, cw; if (!sh) return;
    cw = sh.w / 4;
    for (i = 0; i < n; i++) {
      rise = 0.7 + 1.3 * hash(i, seed); t = drift * rise + hash(i, seed + 1) * 60; u = wrap(t * p / H * 1.1, 1); y = H * (1 - u);
      x = wrap(hash(i, seed + 2) * W + (ox3 * 1.4 - S.cx) * par + (sin(t * 1.7 + i) * 0.5 + sin(t * 3.1 + i * 2) * 0.18) * p, W) - p;
      r = (0.1 + 0.12 * hash(i, seed + 4)) * size * p; ctx.globalAlpha = a * min(1, (1 - u) * 2.4) * min(1, u * 8) * (hash(i + (S.tw >> 1), seed + 3) < 0.15 ? 0.35 : 1);
      ctx.drawImage(sh.cv, ((S.tw >> 1) + i & 3) * cw, 0, cw, sh.h, x - r, y - r, 2 * r, 2 * r);
    }
  }
  function embersFront(ctx, v) {
    var k = S.k * (1 - 0.6 * S.tunnel);
    puffRow(ctx, v, puffs('smoke', S.pal.smoke, 43, { lx: 0.35, ly: 0.8, lean: 0.3 }), 6, 1.8, 1, 0.42 * k, 241, 0.06, 0.45);
    embers(ctx, v, S.low ? 20 : 44, 1, 1, 151, k);
    flakes(ctx, v, S.low ? 5 : 12, 1, 161, 0.7 * k, 'ash');
    ctx.globalAlpha = 1;
  }

  // ---- clock dust: pale ash, now and then a tiny cog, a hand, a numeral; time stutters in it
  function flakeSheet(kind) {
    return sprite('flake' + kind, 128, 32, function (c) {
      var ash = kind === 'ash', col = ash ? [92, 82, 78] : [206, 160, 88], hi = ash ? [156, 136, 122] : [255, 240, 200], sd = ash ? [54, 44, 54] : [116, 84, 128], i, j;
      for (i = 0; i < 4; i++) {
        c.save(); c.translate(i * 32 + 16, 16); c.fillStyle = css(col, 0.95); c.strokeStyle = css(hi, 0.95); c.lineWidth = 2;
        if (i < 2 || ash) { c.beginPath(); for (j = 0; j < 7; j++) { var a = j * TAU / 7, r = 6 + 6 * hash(j + i * 9, 171); if (j) c.lineTo(cos(a) * r, sin(a) * r); else c.moveTo(cos(a) * r, sin(a) * r); } c.closePath(); c.fillStyle = css(sd, 1); c.fill(); c.clip(); c.fillStyle = css(col, 1); c.beginPath(); c.moveTo(-14, -14); c.lineTo(14, -14); c.lineTo(9, 1); c.lineTo(-12, 7); c.fill(); c.fillStyle = css(hi, 1); c.beginPath(); c.moveTo(-10, -12); c.lineTo(6, -12); c.lineTo(1, -3); c.lineTo(-9, -1); c.fill(); }
        else if (i === 2) { for (j = 0; j < 8; j++) { c.rotate(TAU / 8); c.fillRect(-2, -13, 4, 6); } c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, 3, 0, TAU); c.fill(); }
        else { c.beginPath(); c.moveTo(0, -14); c.lineTo(3, 6); c.lineTo(0, 12); c.lineTo(-3, 6); c.closePath(); c.fill(); }
        c.restore();
      }
    });
  }
  function flakes(ctx, v, n, par, seed, a, kind) {
    var sh = flakeSheet(kind); if (!sh) return;
    var p = v.ppm, W = v.W + 2 * p, H = v.H + p, i, t, x, y, r, f, q, up = kind === 'ash' ? 0.8 : 0.55;
    for (i = 0; i < n; i++) {
      t = drift * (0.6 + 0.7 * hash(i, seed)) + hash(i, seed + 1) * 80;
      y = wrap(hash(i, seed + 2) * H + t * up * p + S.cy * par * 0.6, H) - p * 0.5;
      x = wrap(hash(i, seed + 3) * W + (sin(t * 0.9 + i) * 0.55 + sin(t * 2.3 + i * 3) * 0.12) * p + (ox3 * 0.8 - S.cx) * par, W) - p;
      f = hash(i, seed + 4); f = f < 0.44 ? 0 : (f < 0.86 ? 1 : (f < 0.94 ? 2 : 3)); r = (f > 1 ? 0.17 : 0.06 + 0.06 * hash(i, seed + 5)) * p * (par > 0.8 ? 1.15 : 0.8);
      q = floor(t * 12) / 12 * (1 + hash(i, seed + 6)) * (i & 1 ? 1 : -1);
      ctx.save(); ctx.translate(x, y); ctx.rotate(q); ctx.scale(1, 0.35 + 0.65 * abs(cos(q * 1.3)));      // it tumbles
      ctx.globalAlpha = a * (0.6 + 0.4 * hash(i, seed + 7)); ctx.drawImage(sh.cv, f * 32, 0, 32, 32, -r, -r, 2 * r, 2 * r); ctx.restore();
    }
  }
  function ashBack(ctx, v) {
    var P = S.pal, T = P.gold, k = S.k, H = v.H, st, d = v.w4 ? null : painted('dial', 512, 512, function (c, w) {      // a dial of dust in the sky (the clock levels have a painted one already): broken strokes, twelve marks
      var R = rng(19), i, a, q; c.translate(w / 2, w / 2);
      for (i = 0; i < 44; i++) { a = i / 44 * TAU; if (R() < 0.18) continue; q = 236 - 5 * R(); brush(c, R, cos(a) * q, sin(a) * q, 30 + 14 * R(), 5 + 7 * R(), a + PI / 2 + 0.05, T[i % 3], 0.8); if (i % 2) brush(c, R, cos(a) * 176, sin(a) * 176, 26, 4, a + PI / 2 + 0.06, T[3], 0.7); }
      for (i = 0; i < 12; i++) { a = i / 12 * TAU; brush(c, R, cos(a) * 222, sin(a) * 222, i % 3 ? 22 : 44, i % 3 ? 7 : 13, a + PI, T[0], 0.95); }
    });
    wash(ctx, v, mix(T[1], [255, 255, 255], 0.35), 0.6 * k);
    if (d) {                                        // it advances in ticks, each with a small overshoot
      st = floor(drift); var e = drift - st, tk = (st + (e < 0.12 ? e / 0.12 * 1.25 : (e < 0.2 ? 1.25 - (e - 0.12) / 0.08 * 0.25 : 1))) * TAU / 60, r = H * 0.46;
      ctx.save(); ctx.translate(v.W * 0.6, H * 0.36); ctx.rotate(tk); ctx.globalAlpha = 0.34 * k; ctx.drawImage(d.cv, -r, -r, 2 * r, 2 * r); ctx.restore();
    }
    shafts(ctx, v, T[0], 0.42 * k, 5);
    row(ctx, v, bank('gold', 1024, 240, T, { seed: 73, lobes: 9, rims: 1, rows: 2, n: 4, y0: 0.4, y1: 0.6, size: 0.16, wide: 0.62, solid: '', tear: 'both', flat: 0.6, over: 1, lean: 0.9, lx: 0.6, ly: -0.7, strokes: 40, tilt: -0.03 }), H * 0.3, H * 1.7, H * 0.36, 0.07, ox3 * 0.4, 0.6 * k);
    flakes(ctx, v, S.low ? 18 : 40, 0.35, 181, 0.7 * k, 'gold');
    ctx.globalAlpha = 1;
  }
  function ashFront(ctx, v) {
    puffRow(ctx, v, puffs('gold', S.pal.gold, 45, { lx: 0.6, ly: -0.7, lean: 0.3 }), 4.4, 1.6, 1, 0.42 * S.k, 251, 0.06, 0.4);
    flakes(ctx, v, S.low ? 20 : 46, 1, 191, S.k, 'gold');
    ctx.globalAlpha = 1;
  }

  var BACK = { rain: rainBack, storm: rainBack, dust: dustBack, fog: fogBack, heat: heatBack, embers: embersBack, snowash: ashBack };
  var FRONT = { rain: rainFront, storm: rainFront, dust: dustFront, fog: fogFront, heat: heatFront, embers: embersFront, snowash: ashFront };

  function draw(ctx, layer, v) {
    if (!ctx || !v || !(v.W > 2) || !(v.H > 2) || !(v.ppm > 0)) return false;
    if (v.clock !== S.clock || (v.level || null) !== S.level) {      // the clock stands still behind the loading picture, a new level is prepared there all the same
      S.clock = v.clock; advance(v, pickState(v)); }
    var on = S.type && S.k > 0.01, wet = layer === 'front' && S.wet > 0.03;
    if (!on && !wet) return false;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.lineCap = 'round';
    try {
      if (wet) { wetRoad(ctx, v); drawSpray(ctx, v); }
      if (on) (layer === 'back' ? BACK : FRONT)[S.type](ctx, v);
    } catch (e) { if (!S.err && root.console) { S.err = true; console.error('[weather art]', e); } }
    ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    return true;
  }
  function reset() {
    var i; freeSprites(); S.type = ''; S.k = 0; S.fresh = true; S.gust = 0; S.flash = 0; S.tunnel = 0; S.wind = 0; S.slant = -0.1; S.pal = null; S.clock = -1; S.lx = null; S.base = null; bolt.on = false;
    for (i = 0; i < NS; i++) splash[i].on = false; for (i = 0; i < NP; i++) spray[i].on = false;
  }

  RB.renderWeather = {
    draw: draw, reset: reset, storm: scene, types: Object.keys(TYPES),
    // true while this module paints rain itself (render.js can then skip its old world-3 streaks)
    // how much of the sun is left (render.js: fade its god rays and the sun glow with this)
    sun: function () { return 1 - S.k * ({ rain: 0.85, storm: 1, fog: 0.8, dust: 0.6, embers: 0.6, snowash: 0.3 }[S.type] || 0); },
    raining: function () { return (S.type === 'rain' || S.type === 'storm') && S.k > 0.01; },
    get k() { return S.k; }, get type() { return S.type; }
  };
})();
