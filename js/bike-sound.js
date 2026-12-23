/* bike-sound.js — RB.bikeSound: what the bike itself sounds like, put together from the parts that are fitted (RB.save.loadout, parts.js).
   The motor voice stays in audio.js. The ground under the wheels stays in ambience.js, which asks `roll` how much of it is heard.
   - Nothing runs by itself: every sound follows the ride (gas, speed, wheel angle, suspension, brake, landing, damage).
   - Quiet: goes through the 'ambience' bus (ducked by speech, hype clip, inner sound), sinks in storms and gets softer when the ride is steady.
   - A frame without pedals never pedals. Better parts and upgrades squeak less, tick finer and run more evenly.
   - At most 12 voices (8 on phones), 4 of them loops. Sounds are rendered once, when a bike first needs them (32 kHz, mono, under 2 s each).
   API: update(state, dt, session) every frame of a ride (called by ambience.js) · taste(partId) in the workshop · reset()
   pedals (does the fitted frame have pedals) · roll (0..1, share of the rolling noise of the ground) · engineK (0..1, how loud audio.js should play the motor right now) · active */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {}, SR = 32000, PI2 = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { v = +v; return isFinite(v) ? v : (d || 0); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  // ------------------------------------------------------------------ workshop: small additive and noise tools on a Float32Array
  function M(b, t, f, P, v, a) {                 // struck body: P = [[ratio, level, decay s], …]
    var o = Math.floor(t * SR), i, k, w, n, d, l, at = Math.max(8, (a || 0.0008) * SR);
    for (k = 0; k < P.length; k++) { w = PI2 * f * P[k][0] / SR; if (w > 2.9) continue; d = P[k][2] * SR; l = v * P[k][1]; n = Math.min(b.length - o, Math.floor(d * 6));
      for (i = 0; i < n; i++) b[o + i] += l * Math.min(1, i / at) * Math.exp(-i / d) * Math.sin(w * i); }
  }
  function N(b, t, d, f, q, v, o) {              // noise through a band; o: {f2, a (attack share), am, amd}
    o = o || {}; var s = Math.floor(t * SR), n = Math.min(b.length - s, Math.floor(d * SR)), x1 = 0, x2 = 0, y1 = 0, y2 = 0, i, u, w, al, c, x, y, e, a = o.a == null ? 0.05 : o.a, g = Math.sqrt(q + 0.3) * 1.4;
    for (i = 0; i < n; i++) { u = i / n; if (i % 32 === 0) { w = PI2 * clamp(f + ((o.f2 || f) - f) * u, 20, SR * 0.45) / SR; al = Math.sin(w) / (2 * q); c = Math.cos(w); }
      x = Math.random() * 2 - 1; y = (al * x - al * x2 + 2 * c * y1 - (1 - al) * y2) / (1 + al); x2 = x1; x1 = x; y2 = y1; y1 = y;
      e = u < a ? u / a : Math.pow(1 - (u - a) / (1 - a), o.p || 2); if (o.flat) e = Math.min(1, u / a, (1 - u) / a); if (o.am) e *= 1 - o.amd * (0.5 + 0.5 * Math.sin(PI2 * o.am * i / SR)); b[s + i] += y * v * g * e; }
  }
  function T(b, t, d, f, f2, v, o) {             // tone; o: {h: overtones, a, vib: [hz, depth]}
    o = o || {}; var s = Math.floor(t * SR), n = Math.min(b.length - s, Math.floor(d * SR)), ph = 0, i, u, k, h = o.h || [1], a = o.a || 0.08, y, e;
    for (i = 0; i < n; i++) { u = i / n; ph += PI2 * (f + (f2 - f) * u) * (o.vib ? 1 + o.vib[1] * Math.sin(PI2 * o.vib[0] * i / SR) : 1) / SR; e = u < a ? u / a : Math.pow(1 - (u - a) / (1 - a), o.p || 1.5); if (o.flat) e = Math.min(1, u / a, (1 - u) / a); for (y = 0, k = 0; k < h.length; k++) y += h[k] * Math.sin(ph * (k + 1)); b[s + i] += y * v * e; }
  }
  function creak(b, t, d, f, v, q, n) { for (var k = 0, x = 0; k < n; k++) { x = d * Math.pow(k / n, 0.8); N(b, t + x, 0.03 + 0.02 * Math.random(), f * (1 + 0.25 * k / n) * rnd(0.97, 1.03), q || 12, v * Math.sin(Math.PI * (k + 0.7) / (n + 0.4)), { a: 0.1 }); } }     // stick and slip
  function many(b, t, d, n, fn) { for (var k = 0; k < n; k++) fn(t + d * (k + rnd(0, 0.8)) / n, k / n, k); }
  function every(b, hz, jit, fn) { var n = Math.round(hz * b.length / SR), k; for (k = 0; k < n; k++) fn((k + 0.1 + jit * Math.random()) / hz, k); }           // for loops: a whole number of events
  var TIN = [[1, 1, 0.03], [2.76, 0.6, 0.022], [5.1, 0.3, 0.014]], IRON = [[1, 1, 0.07], [2.32, 0.6, 0.05], [4.25, 0.35, 0.03], [6.6, 0.2, 0.02]], PLATE = [[1, 1, 0.12], [1.59, 0.7, 0.09], [2.92, 0.5, 0.06], [4.1, 0.25, 0.04]],
    WOOD = [[1, 1, 0.035], [2.4, 0.5, 0.02], [4.3, 0.2, 0.01]], BRASS = [[1, 1, 0.1], [2.01, 0.45, 0.07], [3.02, 0.3, 0.05], [5.4, 0.2, 0.03]], BELL = [[0.5, 0.3, 0.5], [1, 1, 0.45], [1.19, 0.4, 0.3], [2, 0.3, 0.2], [2.74, 0.15, 0.12]];

  // name: [seconds, peak, variants, paint(b, variant), loop?]. Everything soft at the edges: heard for ten minutes
  var S = {
    // --- pedals, chain, hub
    stroke: [0.42, 0.5, 4, function (b, k) { N(b, 0, 0.3, 260, 0.8, 0.5, { a: 0.35 }); many(b, 0.03, 0.27, 7, function (t, u) { N(b, t, 0.012, 2300 + 300 * k, 2.5, 0.35 * Math.sin(Math.PI * (u + 0.1))); M(b, t, 3100 + 170 * k, [[1, 1, 0.006]], 0.06); }); }],
    strokedry: [0.42, 0.5, 4, function (b, k) { N(b, 0, 0.32, 230, 0.8, 0.5, { a: 0.35 }); many(b, 0.02, 0.3, 6, function (t, u) { N(b, t, 0.02, 1500 + 150 * k, 4, 0.5 * Math.sin(Math.PI * (u + 0.1))); }); creak(b, 0.1, 0.12, 900, 0.18, 14, 4); }],
    pedal: [0.08, 0.4, 3, function (b, k) { M(b, 0, 1250 + 160 * k, [[1, 1, 0.006], [2.3, 0.4, 0.004]], 0.6); N(b, 0, 0.012, 3200, 1.5, 0.3); }],
    squeak: [0.2, 0.3, 4, function (b, k) { var f = [1020, 1130, 960, 1210][k]; T(b, 0, 0.12, f, f * 1.22, 0.5, { h: [1, 0.35, 0.2], a: 0.3, vib: [38, 0.02] }); N(b, 0, 0.12, f * 2, 6, 0.15, { a: 0.3 }); }],
    shift: [0.16, 0.4, 2, function (b, k) { M(b, 0, 1700, [[1, 1, 0.008]], 0.5); M(b, 0.045 + 0.01 * k, 980, TIN, 0.6); }],
    hubcheap: [2, 0.4, 1, function (b) { every(b, 14, 0.07, function (t) { var v = rnd(0.7, 1); M(b, t, rnd(1500, 1640), [[1, 1, 0.007], [2.1, 0.5, 0.005], [0.4, 0.5, 0.008]], 0.6 * v); N(b, t, 0.008, 2600, 1.2, 0.35 * v); }); }, 1],
    hubfine: [2, 0.4, 1, function (b) { every(b, 24, 0.03, function (t) { var v = rnd(0.75, 1); M(b, t, rnd(3300, 3450), [[1, 1, 0.004], [1.7, 0.5, 0.003]], 0.6 * v); }); }, 1],
    bead: [0.09, 0.4, 3, function (b, k) { M(b, 0, 1750 + 260 * k, [[1, 1, 0.012], [2.6, 0.25, 0.005]], 0.7); }],
    spokes: [1.5, 0.4, 1, function (b) { N(b, 0, 1.5, 620, 2.2, 0.5, { flat: 1, a: 0.001, am: 18, amd: 0.5 }); }, 1],
    // --- frames
    fender: [0.3, 0.4, 3, function (b, k) { many(b, 0, 0.16, 4, function (t, u) { M(b, t, 640 + 60 * k, TIN, 0.7 * (1 - u)); N(b, t, 0.02, 1900, 1.5, 0.25 * (1 - u)); }); }],
    basket: [0.3, 0.35, 3, function (b, k) { many(b, 0, 0.18, 6, function (t, u) { M(b, t, rnd(2100, 3300), [[1, 1, 0.02], [1.5, 0.4, 0.012]], 0.35 * (1 - 0.7 * u)); }); }],
    tube: [0.14, 0.5, 3, function (b, k) { M(b, 0, 390 + 45 * k, [[1, 1, 0.022], [2.76, 0.4, 0.012]], 0.8); }],
    leather: [0.5, 0.35, 3, function (b, k) { creak(b, 0, 0.36, 330 + 50 * k, 0.6, 8, 9); }],
    drive: [1.5, 0.35, 1, function (b) { every(b, 60, 0.03, function (t) { M(b, t, rnd(2500, 2700), [[1, 1, 0.003]], rnd(0.25, 0.4)); }); N(b, 0, 1.5, 1500, 2, 0.12, { flat: 1, a: 0.001 }); }, 1],
    clunk: [0.28, 0.5, 3, function (b, k) { M(b, 0, 168 + 12 * k, [[1, 1, 0.035], [2.4, 0.6, 0.025], [6.1, 0.3, 0.012]], 0.8); M(b, 0.035, 720, TIN, 0.35); N(b, 0, 0.03, 900, 1, 0.3); }],
    chrome: [0.3, 0.35, 3, function (b, k) { M(b, 0, 1480 + 210 * k, [[1, 1, 0.05], [2.7, 0.3, 0.02]], 0.5); M(b, 0.07, 1320 + 210 * k, [[1, 1, 0.04]], 0.3); }],
    fork: [0.5, 0.4, 2, function (b, k) { creak(b, 0, 0.3, 520 + 60 * k, 0.6, 16, 7); }],
    scrap: [0.45, 0.45, 4, function (b, k) { many(b, 0, 0.2, 3, function (t, u) { M(b, t, [310, 420, 365, 505][k] * rnd(0.97, 1.05), PLATE, 0.7 * (1 - 0.6 * u)); }); N(b, 0, 0.05, 1500, 1, 0.2); }],
    armor: [0.4, 0.4, 4, function (b, k) { many(b, 0, 0.14, 2, function (t, u) { M(b, t, [690, 820, 760, 905][k], PLATE, 0.6 * (1 - 0.5 * u)); }); }],
    mail: [0.4, 0.3, 3, function (b) { many(b, 0, 0.3, 16, function (t, u) { M(b, t, rnd(3600, 6200), [[1, 1, 0.01]], 0.3 * Math.sin(Math.PI * (u + 0.05))); }); }],
    slab: [0.6, 0.5, 3, function (b, k) { M(b, 0, 118 + 14 * k, [[1, 1, 0.08], [2.1, 0.7, 0.06], [3.7, 0.4, 0.04], [6.3, 0.25, 0.03]], 0.8); N(b, 0, 0.08, 420, 0.8, 0.3); }],
    airbrake: [0.8, 0.3, 2, function (b) { N(b, 0, 0.75, 3600, 0.6, 0.6, { a: 0.03, f2: 2200, p: 2.6 }); }],
    axle: [0.8, 0.4, 3, function (b, k) { creak(b, 0, 0.6, 190 + 22 * k, 0.7, 9, 13); }],
    flag: [0.5, 0.35, 3, function (b, k) { many(b, 0, 0.36, 4, function (t, u) { N(b, t, 0.08, 380 + 60 * k, 0.9, 0.6 * (1 - 0.6 * u), { a: 0.2 }); }); }],
    coins: [0.4, 0.3, 3, function (b) { many(b, 0, 0.22, 7, function (t, u) { M(b, t, rnd(2300, 3700), [[1, 1, 0.03], [1.48, 0.4, 0.02]], 0.3 * (1 - 0.6 * u)); }); }],
    plank: [0.6, 0.45, 4, function (b, k) { creak(b, 0, 0.44, [245, 290, 265, 325][k], 0.7, 11, 11); }],
    plankhit: [0.3, 0.5, 3, function (b, k) { M(b, 0, 172 + 20 * k, WOOD, 0.9); M(b, 0.05, 236 + 20 * k, WOOD, 0.4); }],
    rope: [0.5, 0.35, 3, function (b, k) { creak(b, 0, 0.36, 610 + 70 * k, 0.5, 18, 8); M(b, 0.4, 480, WOOD, 0.25); }],
    slosh: [0.9, 0.35, 3, function (b, k) { N(b, 0, 0.7, 520, 1, 0.5, { a: 0.4, f2: 280 + 40 * k, am: 7, amd: 0.6 }); many(b, 0.25, 0.4, 3, function (t) { T(b, t, 0.05, rnd(420, 640), rnd(700, 900), 0.2); }); }],
    chime: [1.4, 0.3, 5, function (b, k) { M(b, 0, [880, 1047, 1175, 1397, 1568][k], BELL, 0.5, 0.004); }],
    organ: [1.1, 0.25, 2, function (b, k) { var f = k ? 196 : 147; T(b, 0, 1, f, f, 0.4, { h: [1, 0.5, 0.25, 0.1], a: 0.3, flat: 1 }); T(b, 0, 1, f * 1.5, f * 1.5, 0.22, { h: [1, 0.4], a: 0.3, flat: 1 }); N(b, 0, 1, 900, 0.8, 0.08, { flat: 1, a: 0.3 }); }],
    scales: [0.45, 0.35, 3, function (b, k) { many(b, 0, 0.34, 11, function (t, u) { M(b, t, 1450 + 700 * u + 90 * k, [[1, 1, 0.012], [2.5, 0.4, 0.007]], 0.35 * Math.sin(Math.PI * (u + 0.05))); }); }],
    bellows: [1.1, 0.4, 3, function (b, k) { N(b, 0, 1, 430 + 40 * k, 0.9, 0.6, { a: 0.35, f2: 240 }); N(b, 0.05, 0.8, 105, 2, 0.35, { a: 0.4 }); }],
    sail: [0.7, 0.45, 3, function (b, k) { N(b, 0, 0.2, 260, 0.8, 0.8, { a: 0.12 }); N(b, 0.16, 0.4, 520 + 60 * k, 0.8, 0.3, { a: 0.2, am: 13, amd: 0.7 }); }],
    drill: [1.6, 0.4, 1, function (b) { every(b, 15, 0.04, function (t, k) { M(b, t, k % 2 ? 260 : 232, [[1, 1, 0.02], [3.1, 0.4, 0.01]], 0.5); N(b, t, 0.04, 760, 1.5, 0.3); }); }, 1],
    pebbles: [0.35, 0.4, 3, function (b) { many(b, 0, 0.25, 5, function (t, u) { M(b, t, rnd(900, 1700), [[1, 1, 0.008]], 0.5 * (1 - 0.6 * u)); }); }],
    railjoint: [0.5, 0.5, 2, function (b, k) { [0, 0.13].forEach(function (t, i) { M(b, t, (i ? 205 : 230) + 8 * k, [[1, 1, 0.045], [2.7, 0.5, 0.03], [5.2, 0.2, 0.015]], i ? 0.6 : 0.8); N(b, t, 0.03, 500, 1, 0.3); }); }],
    pump: [0.7, 0.35, 2, function (b, k) { creak(b, 0, 0.24, k ? 560 : 470, 0.6, 15, 6); M(b, 0.36, 250, IRON, 0.5); }],
    ring: [0.5, 0.4, 2, function (b, k) { N(b, 0, 0.46, 330 + 40 * k, 1.6, 0.7, { a: 0.5, f2: 640 }); }],
    geiger: [0.05, 0.35, 2, function (b, k) { M(b, 0, 2100 + 400 * k, [[1, 1, 0.003]], 0.8); N(b, 0, 0.004, 4200, 1, 0.5); }],
    step: [0.6, 0.55, 4, function (b, k) { M(b, 0, 74 + 5 * (k % 3), [[1, 1, 0.07], [2.2, 0.6, 0.04], [4, 0.3, 0.02]], 0.9, 0.004); N(b, 0.01, 0.16, 330, 0.8, 0.5); M(b, 0.09, 640 + 40 * k, WOOD, 0.22); }],
    bones: [0.35, 0.4, 4, function (b, k) { M(b, 0, 870 + 90 * k, WOOD, 0.7); M(b, 0.08 + 0.01 * k, 1090 + 60 * k, WOOD, 0.45); }],
    servo: [0.45, 0.25, 3, function (b, k) { T(b, 0, 0.36, 210 + 30 * k, 330 + 30 * k, 0.4, { h: [1, 0.5, 0.35, 0.2], a: 0.15, flat: 1 }); }],
    flutter: [1.5, 0.4, 1, function (b) { N(b, 0, 1.5, 720, 0.7, 0.5, { flat: 1, a: 0.001, am: 14, amd: 0.8 }); }, 1],
    tink: [0.35, 0.25, 3, function (b, k) { M(b, 0, 2500 + 330 * k, [[1, 1, 0.05], [1.51, 0.3, 0.03]], 0.4); }],
    wires: [2, 0.35, 1, function (b) { [185, 186.5, 278, 371.5, 556].forEach(function (f, i) { T(b, 0, 2, f, f, 0.3 / (i + 1), { h: [1, 0.3, 0.15], flat: 1, a: 0.001 }); }); N(b, 0, 2, 1100, 1.5, 0.12, { flat: 1, a: 0.001, am: 4, amd: 0.6 }); }, 1],
    canvas: [0.4, 0.4, 3, function (b, k) { M(b, 0, 118 + 10 * k, [[1, 1, 0.05], [1.6, 0.5, 0.035]], 0.8, 0.003); N(b, 0, 0.12, 420, 1, 0.3); }],
    hum: [2, 0.4, 1, function (b) { [110, 110.5, 165, 220, 331].forEach(function (f, i) { T(b, 0, 2, f, f, [0.5, 0.35, 0.3, 0.25, 0.1][i], { flat: 1, a: 0.001 }); }); }, 1],
    wobble: [0.8, 0.4, 2, function (b, k) { T(b, 0, 0.75, k ? 190 : 165, 96, 0.6, { h: [1, 0.3], a: 0.15, vib: [9, 0.05] }); }],
    hoof: [0.3, 0.5, 4, function (b, k) { var f = [560, 640, 520, 700][k]; M(b, 0, f, [[1, 1, 0.022], [2.1, 0.5, 0.014], [3.9, 0.25, 0.008]], 0.8); M(b, 0, 150, [[1, 1, 0.025]], 0.5); M(b, 0.004, f * 4.1, BRASS, 0.08); }],
    works: [1.5, 0.35, 1, function (b) { every(b, 20, 0.03, function (t, k) { M(b, t, k % 4 ? 2350 : 1900, [[1, 1, 0.006], [2.4, 0.3, 0.004]], k % 4 ? 0.35 : 0.6); }); }, 1],
    zing: [0.7, 0.3, 2, function (b, k) { T(b, 0, 0.6, 720 + 90 * k, 540, 0.4, { h: [1, 0.2, 0.3], a: 0.02, vib: [23, 0.03] }); }],
    esc: [0.16, 0.5, 2, function (b, k) { M(b, 0, k ? 1180 : 1560, [[1, 1, 0.01], [2.6, 0.5, 0.007], [0.42, 0.6, 0.02]], 0.7); M(b, 0.018, k ? 2300 : 2700, [[1, 1, 0.006]], 0.25); }],
    glassrev: [0.9, 0.25, 2, function (b, k) { var n = Math.floor(0.85 * SR), c = new Float32Array(n), i; M(c, 0, 1320 + 160 * k, [[1, 1, 0.14], [1.5, 0.5, 0.12], [2.02, 0.3, 0.08]], 0.5); for (i = 0; i < n; i++) b[i] += c[n - 1 - i] * Math.min(1, (n - i) / 300); }],
    screw: [0.25, 0.35, 4, function (b, k) { many(b, 0, 0.14, 4, function (t, u) { M(b, t, 1900 + 230 * k, [[1, 1, 0.01], [1.8, 0.4, 0.006]], 0.5 * (1 - 0.7 * u)); }); }],
    // --- suspension
    sus_rigid: [0.16, 0.5, 3, function (b, k) { M(b, 0, 215 + 25 * k, [[1, 1, 0.024], [2.6, 0.5, 0.014]], 0.8); N(b, 0, 0.02, 1300, 1, 0.2); }],
    sus_spring: [0.45, 0.35, 3, function (b, k) { T(b, 0, 0.2, 430 + 40 * k, 610 + 40 * k, 0.35, { h: [1, 0.5, 0.3], a: 0.2, vib: [31, 0.03] }); T(b, 0.2, 0.2, 560 + 40 * k, 420, 0.2, { h: [1, 0.5, 0.3], a: 0.2 }); }],
    sus_dual: [0.3, 0.45, 3, function (b, k) { M(b, 0, 108 + 9 * k, [[1, 1, 0.04], [2, 0.4, 0.02]], 0.8, 0.004); N(b, 0, 0.2, 700, 0.8, 0.15, { a: 0.2 }); }],
    sus_air: [0.5, 0.35, 3, function (b, k) { M(b, 0, 96, [[1, 1, 0.04]], 0.5, 0.005); N(b, 0.03, 0.4, 2600 + 300 * k, 0.8, 0.3, { a: 0.1, f2: 1500 }); }],
    sus_long: [0.6, 0.4, 3, function (b, k) { N(b, 0, 0.5, 330 + 40 * k, 1, 0.5, { a: 0.3, f2: 190 }); M(b, 0, 82, [[1, 1, 0.05]], 0.5, 0.006); }],
    sus_leaf: [0.7, 0.45, 3, function (b, k) { creak(b, 0, 0.42, 300 + 40 * k, 0.6, 13, 8); M(b, 0, 142, IRON, 0.5); }],
    sus_gyro: [0.6, 0.3, 3, function (b, k) { T(b, 0, 0.5, 640 + 60 * k, 470, 0.35, { h: [1, 0.15], a: 0.15 }); M(b, 0, 2100, [[1, 1, 0.02]], 0.2); }],
    sus_mag: [0.7, 0.4, 3, function (b, k) { T(b, 0, 0.6, 142 + 12 * k, 88, 0.6, { h: [1, 0.35, 0.1], a: 0.1, vib: [7, 0.04] }); }],
    // --- tyres: loops at 8 m/s; they run with the wheel
    t_old: [1.65, 0.4, 1, function (b) { N(b, 0, 1.65, 300, 0.7, 0.2, { flat: 1, a: 0.001 }); every(b, 3.636, 0, function (t) { N(b, t, 0.06, 240, 1, 0.8, { a: 0.3 }); }); }, 1],
    t_knobby: [1, 0.4, 1, function (b) { every(b, 44, 0.02, function (t) { N(b, t, 0.018, 330, 1, rnd(0.6, 0.9), { a: 0.3 }); }); }, 1],
    t_cross: [1, 0.4, 1, function (b) { every(b, 34, 0.02, function (t, k) { N(b, t, 0.022, k % 2 ? 260 : 300, 1, rnd(0.6, 0.9), { a: 0.3 }); }); }, 1],
    t_fat: [1, 0.4, 1, function (b) { every(b, 22, 0.02, function (t) { N(b, t, 0.04, 170, 0.8, rnd(0.6, 0.9), { a: 0.4 }); }); }, 1],
    t_spiked: [1.5, 0.35, 1, function (b) { every(b, 26, 0.5, function (t) { M(b, t, rnd(2200, 3300), [[1, 1, 0.005], [1.6, 0.4, 0.003]], rnd(0.25, 0.6)); }); N(b, 0, 1.5, 300, 0.8, 0.1, { flat: 1, a: 0.001 }); }, 1],
    t_chain: [1.5, 0.4, 1, function (b) { every(b, 14, 0.25, function (t, k) { M(b, t, rnd(900, 1500), TIN, rnd(0.3, 0.6)); N(b, t, 0.02, 1900, 1, 0.2); if (k % 5 === 0) M(b, t + 0.01, 620, IRON, 0.3); }); }, 1],
    t_tractor: [1, 0.45, 1, function (b) { every(b, 13, 0.03, function (t) { N(b, t, 0.07, 135, 1, 0.9, { a: 0.35 }); N(b, t, 0.03, 420, 1, 0.25); }); }, 1],
    t_war: [1.5, 0.4, 1, function (b) { every(b, 16, 0.05, function (t) { N(b, t, 0.05, 160, 1, 0.8, { a: 0.35 }); M(b, t + rnd(0, 0.02), rnd(1500, 2200), [[1, 1, 0.006]], rnd(0.1, 0.35)); }); }, 1],
    t_tracks: [2, 0.4, 1, function (b) { every(b, 12, 0.05, function (t, k) { M(b, t, k % 2 ? 330 : 385, [[1, 1, 0.022], [2.7, 0.6, 0.014], [5.3, 0.3, 0.008]], rnd(0.5, 0.7)); }); creak(b, 0.7, 0.3, 780, 0.12, 16, 6); }, 1],
    t_cog: [1, 0.4, 1, function (b) { every(b, 16, 0.02, function (t) { M(b, t, rnd(470, 500), [[1, 1, 0.014], [2.3, 0.6, 0.01], [4.4, 0.3, 0.006]], rnd(0.5, 0.7)); }); }, 1],
    t_gear: [1, 0.35, 1, function (b) { every(b, 30, 0.02, function (t, k) { M(b, t, k % 3 ? 1650 : 1390, [[1, 1, 0.008], [2.01, 0.4, 0.005]], rnd(0.35, 0.55)); }); }, 1],
    t_cushion: [1.5, 0.35, 1, function (b) { N(b, 0, 1.5, 620, 0.6, 0.5, { flat: 1, a: 0.001, am: 6, amd: 0.3 }); }, 1],
    // --- brakes
    b_rim: [1.5, 0.3, 1, function (b) { T(b, 0, 1.5, 1240, 1240, 0.22, { h: [1, 0.4, 0.15], flat: 1, a: 0.001, vib: [6, 0.012] }); N(b, 0, 1.5, 1900, 1, 0.3, { flat: 1, a: 0.001, am: 4, amd: 0.5 }); }, 1],
    b_rub: [1.5, 0.35, 1, function (b) { N(b, 0, 1.5, 1300, 0.7, 0.4, { flat: 1, a: 0.001, am: 4, amd: 0.4 }); }, 1],
    b_disc: [1.5, 0.3, 1, function (b) { N(b, 0, 1.5, 4300, 1.2, 0.4, { flat: 1, a: 0.001, am: 8, amd: 0.6 }); }, 1],
    b_hydr: [1.5, 0.3, 1, function (b) { N(b, 0, 1.5, 850, 0.6, 0.4, { flat: 1, a: 0.001 }); }, 1],
    b_crane: [2, 0.4, 1, function (b) { every(b, 9, 0.2, function (t) { N(b, t, 0.06, rnd(180, 230), 7, 0.7, { a: 0.2 }); }); N(b, 0, 2, 480, 0.8, 0.1, { flat: 1, a: 0.001 }); }, 1],
    b_anchor: [2, 0.4, 1, function (b) { N(b, 0, 2, 700, 0.8, 0.25, { flat: 1, a: 0.001, am: 5, amd: 0.6 }); every(b, 9, 0.4, function (t) { M(b, t, rnd(480, 900), IRON, rnd(0.2, 0.5)); }); }, 1],
    b_chain: [2, 0.4, 1, function (b) { every(b, 10, 0.12, function (t, k) { M(b, t, k % 2 ? 300 : 245, IRON, rnd(0.45, 0.65)); }); }, 1],
    release: [0.3, 0.3, 2, function (b) { N(b, 0, 0.26, 3000, 0.8, 0.5, { a: 0.05, f2: 1900 }); }],
    pop: [0.6, 0.5, 2, function (b) { N(b, 0, 0.16, 220, 0.8, 0.9, { a: 0.06 }); N(b, 0.1, 0.45, 560, 0.7, 0.3, { a: 0.1, am: 16, amd: 0.7 }); }]
  };

  // ------------------------------------------------------------------ what each part does
  // step: [sound, metres, jitter 0..1, level, from m/s, to m/s] while rolling · time: [sound, seconds, jitter, level, from m/s, to m/s] · bump: [sound, chance, level] · land: [sound, level]
  // loop: [sound, level, from m/s, pitch at rest, pitch per m/s] · gas / off: sound when the gas comes or goes · halt: when it comes to a stop · roll: share of the ground noise · gears: speeds of the shifts
  var FRAME = {
    citybike_olive: { pedals: 'strokedry', hub: 'hubcheap', squeak: 0.75, spokes: 1, gears: [5, 9], shift: 'shift', bump: [['fender', 0.8, 0.8], ['basket', 0.5, 0.6]], land: ['fender', 1] },
    bmx_rust: { pedals: 'stroke', hub: 'hubfine', squeak: 0.12, spokes: 0.7, bump: [['tube', 0.6, 0.6]], land: ['tube', 0.9] },
    bmx_festa: { pedals: 'stroke', hub: 'hubfine', squeak: 0.04, spokes: 0.5, step: [['bead', 1.7, 0.7, 0.45, 0.6, 8]], bump: [['tube', 0.5, 0.5], ['bead', 0.7, 0.6]], land: ['bead', 0.9] },
    chopper_scrap: { gears: [4.5, 8.5, 13], shift: 'clunk', time: [['leather', 3.4, 0.6, 0.7, 1, 60], ['fork', 5, 0.6, 0.5, 2, 60]], bump: [['chrome', 0.7, 0.6]], land: ['fork', 0.8], halt: 'chrome' },
    raider_frame: { gears: [5, 10, 15], shift: 'clunk', step: [['scrap', 17, 0.6, 0.4, 2, 60]], bump: [['scrap', 0.8, 0.8], ['mail', 0.3, 0.6]], land: ['scrap', 1] },
    moto_frame: { loop: ['drive', 0.35, 1, 0.55, 0.05], gears: [4.5, 8, 12, 16.5], shift: 'shift', shiftV: 1.4, bump: [['tube', 0.35, 0.5]], time: [['tink', 6, 0.7, 0.4, 0, 1.5]], land: ['tube', 0.5] },
    rally: { loop: ['drive', 0.25, 1, 0.55, 0.05], gears: [4.5, 8, 12, 16.5], shift: 'shift', shiftV: 1.4, step: [['pebbles', 13, 0.8, 0.55, 5, 60]], bump: [['pebbles', 0.6, 0.6]], land: ['pebbles', 0.9] },
    knight_frame: { gears: [5, 10, 15], shift: 'clunk', step: [['mail', 5, 0.4, 0.5, 1, 60]], bump: [['armor', 0.8, 0.7]], land: ['armor', 1], halt: 'armor' },
    warrig_frame: { gears: [4, 8, 12, 17], shift: 'clunk', shiftV: 1.3, step: [['axle', 17, 0.6, 0.7, 1, 60], ['slab', 11, 0.5, 0.4, 1, 60]], bump: [['slab', 0.85, 0.8]], land: ['slab', 1], halt: 'airbrake' },
    corsaro_rig: { gears: [4, 8, 12, 17], shift: 'clunk', time: [['flag', 1.7, 0.5, 0.5, 5, 60]], step: [['coins', 11, 0.6, 0.45, 1, 60]], bump: [['slab', 0.6, 0.6], ['coins', 0.8, 0.8]], land: ['slab', 0.9], halt: 'coins' },
    luzzu_boat: { roll: 0.6, time: [['slosh', 5.5, 0.5, 0.5, 1, 60], ['rope', 6.5, 0.6, 0.5, 0, 60]], step: [['plank', 9, 0.6, 0.6, 0.8, 60]], bump: [['plankhit', 0.8, 0.7], ['slosh', 0.4, 0.6]], land: ['slosh', 1], halt: 'slosh' },
    cattedrale_festa: { roll: 0.7, step: [['chime', 9, 0.7, 0.4, 1, 60]], time: [['organ', 8, 0.5, 0.5, 6, 60]], bump: [['chime', 0.8, 0.6]], land: ['chime', 1], halt: 'organ' },
    drago_chopper: { roll: 0.7, time: [['bellows', 3.1, 0.3, 0.6, 0, 60]], step: [['scales', 6, 0.5, 0.6, 1, 60]], bump: [['scales', 0.8, 0.8]], land: ['bellows', 0.9], gas: 'bellows' },
    veliero_sail: { roll: 0.5, time: [['sail', 3, 0.6, 0.6, 3, 60], ['rope', 4.5, 0.6, 0.55, 0, 60]], step: [['plank', 14, 0.6, 0.5, 1, 60]], bump: [['plankhit', 0.6, 0.6]], land: ['sail', 1], gas: 'sail', off: 'rope' },
    talpa_drill: { roll: 0.8, loop: ['drill', 0.5, 0.4, 0.6, 0.05], step: [['pebbles', 8, 0.7, 0.55, 1, 60]], bump: [['servo', 0.5, 0.5], ['slab', 0.4, 0.5]], land: ['slab', 0.8], halt: 'servo' },
    draisina_ghost: { roll: 0.5, step: [['railjoint', 9.5, 0.04, 0.75, 1, 60]], time: [['pump', 2.4, 0.15, 0.45, 1, 60]], bump: [['railjoint', 0.3, 0.5]], land: ['railjoint', 1], halt: 'airbrake' },
    monociclo: { roll: 0.6, step: [['ring', 5.4, 0.05, 0.6, 1.5, 60]], time: [['geiger', 0.45, 0.95, 0.75, 0, 60]], bump: [['geiger', 0.9, 0.8]], land: ['ring', 1] },
    elefante_exo: { roll: 0.3, step: [['step', 3.4, 0.08, 0.9, 0.5, 60], ['bones', 6.8, 0.3, 0.4, 0.5, 60]], bump: [['bones', 0.7, 0.6]], land: ['step', 1], halt: 'servo' },
    jet_wing: { roll: 0.6, loop: ['flutter', 0.5, 4, 0.6, 0.035], time: [['tink', 3.5, 0.7, 0.6, 0, 4], ['servo', 6, 0.6, 0.4, 3, 60]], bump: [['tink', 0.5, 0.6]], land: ['servo', 0.7] },
    biplane_frame: { roll: 0.6, loop: ['wires', 0.6, 5, 0.65, 0.026], time: [['canvas', 2.6, 0.7, 0.5, 4, 60]], step: [['plank', 18, 0.7, 0.35, 1, 60]], bump: [['canvas', 0.8, 0.7]], land: ['canvas', 1] },
    hover_frame: { roll: 0, hover: 1, loop: ['hum', 0.4, -1, 0.75, 0.028], time: [['wobble', 5, 0.5, 0.3, 0, 60]], bump: [['wobble', 0.5, 0.4]], land: ['wobble', 0.9] },
    clockwork_steed: { roll: 0.12, tyre: 0.2, gait: 1, loop: ['works', 0.4, 0.3, 0.7, 0.03], bump: [['zing', 0.35, 0.4]], land: ['hoof', 1], halt: 'zing' },
    time_frame: { roll: 0.5, tyre: 0.7, esc: 1, time: [['glassrev', 7, 0.5, 0.45, 2, 60]], bump: [['glassrev', 0.25, 0.4]], land: ['glassrev', 0.9] }
  };
  var TYRE = {           // [loop, level on hard ground, level on soft ground, share of the ground noise, metres per second of the recording]
    old_city: ['t_old', 0.45, 0.3, 1], knobby: ['t_knobby', 0.6, 0.25, 0.9], fat: ['t_fat', 0.6, 0.45, 0.8], spiked: ['t_spiked', 0.55, 0.12, 0.85], tracks: ['t_tracks', 0.6, 0.35, 0.4], cog_wheels: ['t_cog', 0.6, 0.25, 0.45], cushion_tires: ['t_cushion', 0.45, 0.45, 0.08], gear_tires: ['t_gear', 0.5, 0.25, 0.4], holo_tires: [null, 0, 0, 0],
    tires_cross: ['t_cross', 0.6, 0.35, 0.9], tires_chain: ['t_chain', 0.55, 0.3, 0.8], tires_tractor: ['t_tractor', 0.65, 0.55, 0.75], tires_war: ['t_war', 0.6, 0.35, 0.8]
  };
  var BRAKE = {          // loop, level, begin, end; long = keeps sounding while it slows down
    left_only: ['b_rim', 0.55, null, 'squeak'], vbrake: ['b_rub', 0.6, 'pedal', null], disc: ['b_disc', 0.6, null, null], brakes_ceramic: ['b_disc', 0.35, 'pedal', null], hydraulic: ['b_hydr', 0.6, null, 'release'], brakes_crane: ['b_crane', 0.7, 'release', 'airbrake'],
    anchor: ['b_anchor', 0.7, 'slab', 'coins'], air_brake: ['flutter', 0.7, 'pop', 'flag'], chain_brake: ['b_chain', 0.65, 'clunk', 'coins']
  };
  var SUSP = { rigid: 'sus_rigid', spring_fork: 'sus_spring', dual: 'sus_dual', susp_air: 'sus_air', long_travel: 'sus_long', leaf_springs: 'sus_leaf', gyro_susp: 'sus_gyro', maglev_susp: 'sus_mag' };
  var SHIFTS = { twostroke: 1, vtwin: 1, supercharged_v8: 1, cuore_ruggine: 1 };              // motors with a gearbox
  var SOFT = { asphalt: 0, stone: 0, rock: 0.1, metal: 0, wood: 0.1, conveyor: 0.1, gravel: 0.5, dirt: 0.7, sand: 1, mud: 1, water: 1 };

  // ------------------------------------------------------------------ audio
  var ctx = null, dest = null, out = null, wet = null, lite = false, bufs = {}, live = [], loops = {}, watch = null, last = 0, err = 0;
  function nowMs() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }
  function log(e) { if (!err && root.console) { err = 1; console.error('[bike-sound]', e); } }
  function on() { var s = RB.save && RB.save.settings; return !(s && s.sound === false); }
  function attach() {
    var A = RB.audio, b = null; try { b = A && A.bus && (A.bus('bike') || A.bus('ambience')); } catch (e) { b = null; } if (!b || !b.ctx || !b.out || !on()) return false;
    if (b.ctx !== ctx) { ctx = b.ctx; bufs = {}; live = []; loops = {}; out = null; }
    lite = !!b.lite;
    if (!out || dest !== b.out) { dest = b.out; out = ctx.createGain(); out.gain.value = 0; out.connect(dest); wet = ctx.createGain(); wet.gain.value = 0; out.connect(wet); if (b.reverbSend) wet.connect(b.reverbSend); }
    return !ctx.state || ctx.state === 'running';
  }
  function render(name, k) {
    var d = S[name], b = new Float32Array(Math.floor(d[0] * SR)), i, m = 0, x, e = Math.floor(0.004 * SR); d[3](b, k || 0);
    if (!d[4]) for (i = 0; i < e; i++) { x = i / e; b[b.length - 1 - i] *= x; } else for (i = 0; i < e; i++) { x = i / e; b[b.length - 1 - i] = b[b.length - 1 - i] * x + b[i] * (1 - x) * x; }
    for (i = 0; i < b.length; i++) { if (!(b[i] === b[i])) b[i] = 0; m = Math.max(m, Math.abs(b[i])); } m = m ? d[1] / m : 0; for (i = 0; i < b.length; i++) b[i] *= m; return b;
  }
  function buf(name, k) { var key = name + k, f, b; if (bufs[key]) return bufs[key]; f = render(name, k); b = ctx.createBuffer(1, f.length, SR); b.getChannelData(0).set(f); return (bufs[key] = b); }
  var trace = null;
  function shot(name, v, t, o) {                // one sound; every one a little different
    if (!S[name] || !(v > 0.012)) return; o = o || {}; var now = ctx.currentTime, i, k, s, g, p, r; t = Math.max(t || 0, now + 0.004); for (i = live.length - 1; i >= 0; i--) if (live[i] <= now) live.splice(i, 1);
    if (live.length + count(loops) >= (lite ? 8 : 12) - (o.low ? 3 : 0)) return; k = o.k != null ? o.k % S[name][2] : Math.floor(Math.random() * S[name][2]);
    s = ctx.createBufferSource(); s.buffer = buf(name, k); r = (o.r || 1) * (1 + (o.j == null ? 0.035 : o.j) * (Math.random() * 2 - 1)); s.playbackRate.value = r; g = ctx.createGain(); g.gain.value = v * rnd(0.82, 1); s.connect(g);
    if (ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = clamp(num(o.p, 0) + rnd(-0.12, 0.12), -1, 1); g.connect(p); p.connect(o.out || out); } else g.connect(o.out || out);
    s.start(t); live.push(t + S[name][0] / r); s.onended = function () { try { s.disconnect(); g.disconnect(); if (p) p.disconnect(); } catch (e) { } }; if (trace) trace.push({ n: name, t: t, v: v, k: k });
  }
  function busy() { var n = count(loops), now = ctx.currentTime, i; for (i = 0; i < live.length; i++) if (live[i] > now) n++; return n; }
  function count(o) { var n = 0, k; for (k in o) n++; return n; }
  function loop(slot, name, v, rate, tc) {      // one loop per slot (tyre, frame, hub, brake, spokes)
    var L = loops[slot], t = ctx.currentTime;
    if (L && (L.n !== name || (v < 0.004 && L.idle > 0.6))) { L.g.gain.setTargetAtTime(0, t, 0.05); L.s.stop(t + 0.4); live.push(t + 0.4); (function (q) { q.s.onended = function () { try { q.s.disconnect(); q.g.disconnect(); } catch (e) { } }; })(L); delete loops[slot]; L = null; }
    if (!name) return; if (!L) { if (v < 0.004 || busy() >= (lite ? 8 : 12) || (lite && slot === 'spokes')) return; L = loops[slot] = { n: name, s: ctx.createBufferSource(), g: ctx.createGain(), idle: 0 }; L.s.buffer = buf(name, 0); L.s.loop = true; L.g.gain.value = 0; L.s.connect(L.g); L.g.connect(out); L.s.start(t, Math.random() * S[name][0]); if (trace) trace.push({ n: name, t: t, v: v, loop: 1 }); }
    L.idle = v < 0.004 ? L.idle + st.dt : 0; L.g.gain.setTargetAtTime(v, t, tc || 0.07); L.s.playbackRate.setTargetAtTime(clamp(rate, 0.25, 2.6), t, 0.06); L.v = v;
  }
  function silence() { var k, t = ctx ? ctx.currentTime : 0; for (k in loops) { try { loops[k].g.gain.setTargetAtTime(0, t, 0.05); loops[k].s.stop(t + 0.3); } catch (e) { } } loops = {}; if (out) out.gain.setTargetAtTime(0, t, 0.06); }
  function watchdog() { if (watch != null || !root.setInterval) return; watch = root.setInterval(function () { if (nowMs() - last > 260) { silence(); root.clearInterval(watch); watch = null; } }, 200); if (watch && watch.unref) watch.unref(); }

  // ------------------------------------------------------------------ the bike that is ridden
  var st = { dt: 0.016 }, bike = null, prep = [];
  function part(slot, id) { try { return id && RB.parts && RB.parts.get ? RB.parts.get(id) : null; } catch (e) { return null; } }
  function fit(lo) {
    lo = lo || (RB.save && RB.save.loadout) || {}; var up = (RB.save && RB.save.upgrades) || {}, g = {}, q = {}, b;
    ['frame', 'motor', 'tires', 'brakes', 'suspension'].forEach(function (s) { var p = part(s, lo[s]); g[s] = p ? { id: p.id, kind: (p.visual && p.visual.kind) || '', tier: num(p.tier, 1) } : { id: '', kind: '', tier: 1 }; q[s] = clamp((g[s].tier - 1) / 5 * 0.5 + clamp(num(up[g[s].id], 0) / 12, 0, 1) * 0.5, 0, 1); });
    var F = g.frame.id === 'frame_rally' ? FRAME.rally : (g.frame.id === 'frame_bmx_festa' ? FRAME.bmx_festa : (FRAME[g.frame.kind] || FRAME.citybike_olive));
    b = { key: JSON.stringify([lo.frame, lo.motor, lo.tires, lo.brakes, lo.suspension]), F: F, id: g.frame.id, q: q, tyre: TYRE[g.tires.id] || TYRE[g.tires.kind] || TYRE.old_city, brake: BRAKE[g.brakes.id] || BRAKE[g.brakes.kind] || BRAKE.vbrake, susp: SUSP[g.suspension.id] || SUSP[g.suspension.kind] || 'sus_rigid', gears: F.pedals ? !!F.gears : !!SHIFTS[g.motor.kind], loud: SHIFTS[g.motor.kind] || g.motor.kind === 'jet' ? 1.55 : 1 };      // beside a petrol motor the frame has to speak up
    b.hover = !!F.hover; b.ground = b.hover ? 0 : num(F.roll, 1) * b.tyre[3]; return b;
  }
  function names(b) {                           // everything this bike can need, rendered little by little before and during the first seconds
    var r = [], F = b.F, add = function (n) { if (n && S[n]) for (var k = 0; k < S[n][2]; k++) r.push([n, k]); };
    [F.pedals, F.pedals && 'pedal', F.hub, b.tyre[0], F.loop && F.loop[0], F.gait && 'hoof', F.esc && 'esc', b.susp, F.land && F.land[0], F.shift, b.brake[0], b.brake[2], b.brake[3], F.squeak && 'squeak', F.spokes && 'spokes', F.gas, F.off, F.halt].forEach(add);
    ['step', 'time', 'bump'].forEach(function (g) { (F[g] || []).forEach(function (q) { add(q[0]); }); }); add('screw'); return r;
  }
  function start(session) {
    for (var k in loops) loop(k, null, 0, 1); bike = fit(); prep = names(bike);
    st = { ses: session, dt: 0.016, crank: null, ang: null, gas: false, brk: false, susp: [null, null], bumpAt: 0, susAt: 0, gear: 0, steady: 0, dist: 0, next: {}, gaitN: 0, gaitD: 0, escT: 0, escN: 0, moved: false, air: false, haltAt: 0, turns: 0 };
  }
  function due(tab, tag, x, fn) { for (var i = 0; tab && i < tab.length; i++) { var q = tab[i], k = tag + i; if (st.next[k] == null) st.next[k] = x + q[1] * rnd(0.3, 1); if (x >= st.next[k]) { st.next[k] = x + q[1] * (1 + q[2] * (Math.random() - 0.5)); if (st.v >= q[4] && st.v <= q[5]) fn(q); } } }

  function update(state, dt, session) {
    if (!state) return; if (!attach()) return; last = nowMs(); watchdog(); if (!bike || st.ses !== session || bike.key !== key()) start(session);
    if (prep.length) { var pr = prep.shift(); buf(pr[0], pr[1]); }
    var I = RB.input || {}, A = RB.ambience || {}, W = (RB.weather && RB.weather.state) || {}, t = ctx.currentTime, w = state.wheels || [], g0 = !!(w[0] && w[0].onGround), g1 = !!(w[1] && w[1].onGround), ground = g0 || g1, dead = state.crashed || state.outOfEnergy;
    dt = clamp(num(dt, 0.016), 0.001, 0.1); st.dt = dt; var v = st.v = Math.abs(num(state.speed, num(state.vx, 0))), gas = !dead && !state.finished && num(state.throttle, num(I.gas, 0)) > 0.12, brk = !!I.brake && !dead && v > 1.2 && ground, r = Math.max(0.2, num(w[0] && w[0].r, 0.36));
    // steady riding: the ear knows it now, everything that repeats steps back. Any change brings it forward again
    if (gas !== st.gas || brk !== st.brk || !ground !== st.air) st.steady *= 0.35; else st.steady += dt; var calm = 1 - 0.5 * clamp((st.steady - 2.5) / 7, 0, 1);
    var eye = A.wind ? num(A.wind.eye, 0) : 0, storm = W.type === 'dust' || W.type === 'storm' ? 1 - 0.55 * clamp(num(W.k, 0), 0, 1) * (1 - eye) : 1, open = A.open == null ? 1 : num(A.open, 1), F = bike.F, quiz = session && session.quiz ? 0.25 : 1;
    out.gain.setTargetAtTime(LEVEL * storm * open * quiz * (state.crashed ? 0.4 : 1), t, 0.08); wet.gain.setTargetAtTime(0.75 * clamp(num(A.tunnel, 0), 0, 1), t, 0.15); if (quiz < 1) { loop('tyre', bike.tyre[0], 0, 1); loop('hub', F.hub, 0, 1); loop('brake', bike.brake[0], 0, 1); loop('spokes', 'spokes', 0, 1); if (F.loop) loop('frame', F.loop[0], 0, 1); return; }
    var q = bike.q, rough = 1 - q.frame, soft = SOFT[A.surface] == null ? 0.3 : SOFT[A.surface], roll = ground ? 1 : 0;
    // --- pedals: only frames that have them. The crank of the picture turns with 0.45 × the wheel
    if (F.pedals) {
      var a = num(w[0] && w[0].angle, 0) * 0.45 / PI2, n = Math.floor(Math.abs(a)); if (st.crank == null) st.crank = n;
      if (n !== st.crank) { st.crank = n; st.turns++; if (gas && ground && v > 0.5 && !state.boosting && (v < 11 || st.turns % 2 === 0)) {
        var load = clamp(1.15 - v / 24, 0.35, 1) * calm; shot(F.pedals, 0.62 * load, t, { p: 0.05 }); shot('pedal', 0.22 * load, t + 0.02, { p: -0.1, low: 1 });
        if (Math.random() < F.squeak * (1 - 0.85 * q.frame) * (v < 9 ? 1 : 0.4)) shot('squeak', 0.2 * load, t + 0.1, { p: 0.08, low: 1, k: st.turns % 2 }); } }
      var fw = !gas && ground && v > 0.8 && !brk; loop('hub', F.hub, fw ? (0.34 - 0.14 * q.frame) * clamp(1.15 - v / 26, 0.4, 1) * calm : 0, 0.42 + v * 0.085, fw ? 0.04 : 0.02);
      loop('spokes', 'spokes', v > 9 ? F.spokes * 0.16 * clamp((v - 9) / 9, 0, 1) * calm : 0, 0.6 + v * 0.03, 0.3);
    }
    // --- gears
    if (bike.gears && F.gears && ground) { var gr = 0, i; for (i = 0; i < F.gears.length; i++) if (v > F.gears[i] + (st.gear > i ? -0.9 : 0)) gr = i + 1; if (gr !== st.gear) { if (gr > st.gear ? gas : v > 1) shot(F.shift, 0.4 * bike.loud * num(F.shiftV, 1), t, { r: 1 + 0.03 * gr }); st.gear = gr; } }
    // --- tyres
    var ty = bike.tyre, tv = ty[0] && !bike.hover ? (ty[1] * (1 - soft) + ty[2] * soft) * num(F.tyre, 1) * roll * clamp(v / 5, 0, 1) * (v > 14 ? 14 / v : 1) : 0; loop('tyre', bike.hover ? null : ty[0], 0.33 * bike.loud * tv * (0.55 + 0.45 * calm), 0.3 + v * 0.0875, roll ? 0.07 : 0.03);
    // --- what the frame does by itself
    if (F.loop) { var fl = F.loop, need = v > fl[2]; loop('frame', fl[0], need ? 0.4 * fl[1] * clamp((v - fl[2]) / 6 + 0.35, 0, 1) * (0.6 + 0.4 * calm) * (gas ? 1 : 0.75) : 0, fl[3] + fl[4] * v, 0.2); }
    if (ground) { st.dist += v * dt; due(F.step, 's', st.dist, function (z) { shot(z[0], 0.74 * bike.loud * z[3] * calm, t, { low: 1 }); }); }
    due(F.time, 't', state.t != null ? num(state.t) : t, function (z) { shot(z[0], 0.74 * bike.loud * z[3] * calm, t, { low: 1, p: 0.1 }); });
    if (F.gait && ground && v > 0.4) {          // walk 4 beats, trot 2, gallop 3 and a breath
      var G = v < 3 ? [0.42, 0.42, 0.42, 0.42] : (v < 8 ? [1.15, 1.15] : [0.75, 0.75, 1.1, 3.2]); st.gaitD += v * dt; if (st.gaitD > G[st.gaitN % G.length] * (v > 13 ? v / 13 : 1)) { st.gaitD = 0; st.gaitN++; shot('hoof', (v < 3 ? 0.4 : 0.55) * (0.45 + 0.55 * calm) * (1 - 0.4 * soft), t, { k: st.gaitN % 4, p: st.gaitN % 2 ? 0.12 : -0.12, j: 0.02 }); } }
    if (F.esc) { st.escT -= dt; if (st.escT <= 0) { st.escT = 0.5 / (1 + v * 0.07) * (st.escN % 8 === 6 ? 2 : 1); st.escN++; shot('esc', 0.36 * calm, t, { k: st.escN % 2, j: 0.01, p: st.escN % 2 ? 0.1 : -0.1 }); } }      // one beat in eight is missing
    if (gas !== st.gas) { if (gas && F.gas) shot(F.gas, 0.4, t); if (!gas && F.off) shot(F.off, 0.35, t); if (gas && F.pedals && ground && v < 4) { shot('pedal', 0.3, t); shot(F.pedals, 0.6, t + 0.03, { p: 0.05 }); } }
    // --- brakes
    var B = bike.brake, bv = brk && !st.slip ? B[1] * clamp(v / 7, 0.25, 1) * (1 - 0.35 * q.brakes) : 0; if (brk && !st.brk && B[2]) shot(B[2], 0.4, t); if (!brk && st.brk && B[3] && t - st.brkAt > 0.35) shot(B[3], 0.3, t); if (brk && !st.brk) st.brkAt = t; loop('brake', B[0], 0.36 * bv, 0.72 + clamp(v, 0, 16) * 0.03, 0.06);
    // --- bumps, springs, loose screws
    var s = state.susp || [], big = 0, j; for (j = 0; j < 2; j++) { if (st.susp[j] != null && s[j] != null) big = Math.max(big, Math.abs(s[j] - st.susp[j]) / dt); st.susp[j] = s[j]; }
    if (ground && !st.air && big > 2.6 && t > st.bumpAt) { var bk = clamp((big - 2) / 8, 0.15, 1) * (0.6 + 0.4 * calm); st.bumpAt = t + rnd(0.28, 0.5) + 0.05 * st.steady; bump(bk, rough, t); if (big > 4.5 && t > st.susAt) { st.susAt = t + 0.7; shot(bike.susp, 0.4 * bk, t, { low: 1 }); }
      var hurt = 1 - clamp(num(state.hp, 1) / Math.max(1, num(state.hpMax, 1)), 0, 1); if (hurt > 0.3 && Math.random() < hurt) shot('screw', 0.3 * hurt * bk + 0.08, t + 0.05, { p: 0.2, low: 1 }); }
    if (v > 2) st.moved = true; if (st.moved && ground && v < 0.35 && t - st.haltAt > 4) { st.moved = false; st.haltAt = t; if (F.halt) shot(F.halt, 0.35, t); }
    st.gas = gas; st.brk = brk; st.air = !ground;
  }
  var LEVEL = 0.92;
  function key() { var l = (RB.save && RB.save.loadout) || {}; return JSON.stringify([l.frame, l.motor, l.tires, l.brakes, l.suspension]); }
  function bump(k, rough, t) { (bike.F.bump || []).forEach(function (q, i) { if (Math.random() < q[1] * (0.45 + 0.55 * rough)) shot(q[0], 0.62 * bike.loud * q[2] * k, t + 0.03 * i, { p: i ? 0.2 : -0.15, low: 1 }); }); }
  function land(e) { if (!bike || !ctx || nowMs() - last > 400 || !on()) return; e = e || {}; var k = clamp(num(e.impact, 4) / 9, 0.2, 1) * (num(e.airTime, 0.5) > 0.25 ? 1 : 0.5), t = ctx.currentTime, L = bike.F.land; st.susAt = t + 0.7; st.bumpAt = t + 0.4; shot(bike.susp, 0.62 * bike.loud * k, t); if (L) shot(L[0], 0.55 * bike.loud * L[1] * k, t + 0.035); if (bike.F.pedals && k > 0.5) shot('pedal', 0.3 * k, t + 0.09); }

  // ------------------------------------------------------------------ workshop: what a part does, in about a second
  function taste(id) {
    var p = part(null, id); if (!p || !attach()) return false; var lo = {}, k, l = (RB.save && RB.save.loadout) || {}, b, F, seq, t = ctx.currentTime + 0.12, g; for (k in l) lo[k] = l[k]; lo[p.slot] = id; b = fit(lo); F = b.F;
    var bus = null; try { bus = RB.audio.bus('sfx'); } catch (e) { } g = ctx.createGain(); g.gain.value = 0.5; g.connect((bus && bus.out) || dest); var put = function (n, at, v, o) { o = o || {}; o.out = g; shot(n, v, t + at, o); }, cut = function (n, at, v, d, r) { var s = ctx.createBufferSource(), q = ctx.createGain(); s.buffer = buf(n, 0); s.loop = true; s.playbackRate.value = r[0]; s.playbackRate.linearRampToValueAtTime(r[1], t + at + d); q.gain.setValueAtTime(0, t + at); q.gain.linearRampToValueAtTime(v, t + at + 0.1); q.gain.linearRampToValueAtTime(0, t + at + d); s.connect(q); q.connect(g); s.start(t + at); s.stop(t + at + d + 0.05); live.push(t + at + d); if (trace) trace.push({ n: n, t: t + at, v: v, loop: 1 }); };
    if (p.slot === 'frame') { if (F.pedals) { put(F.pedals, 0, 0.6); put(F.pedals, 0.38, 0.55); if (F.squeak > 0.3) put('squeak', 0.46, 0.2); cut(F.hub, 0.75, 0.35, 0.8, [1.3, 0.6]); } if (F.loop) cut(F.loop[0], 0, 0.4 * F.loop[1] + 0.1, 1.2, [F.loop[3], F.loop[3] + F.loop[4] * 10]); if (F.gait) [0, 0.16, 0.32, 0.6, 0.76, 0.92].forEach(function (x, i) { put('hoof', x, 0.55, { k: i }); }); if (F.esc) [0, 0.25, 0.5, 1].forEach(function (x, i) { put('esc', x, 0.5, { k: i }); });
      seq = (F.step || []).concat(F.time || []); seq.slice(0, 2).forEach(function (z, i) { put(z[0], 0.1 + 0.45 * i, 0.55); }); if (F.shift && !F.pedals) put(F.shift, 0.9, 0.5); if (!F.pedals && F.bump) put(F.bump[0][0], 1.1, 0.4); }
    else if (p.slot === 'tires') { if (b.tyre[0]) cut(b.tyre[0], 0, 0.6, 1.2, [0.5, 1.4]); else { put('glassrev', 0, 0.4); } }
    else if (p.slot === 'brakes') { if (b.brake[2]) put(b.brake[2], 0, 0.5); cut(b.brake[0], 0.05, 0.5, 0.8, [1.15, 0.75]); if (b.brake[3]) put(b.brake[3], 0.85, 0.4); }
    else if (p.slot === 'suspension') { put(b.susp, 0, 0.7); put(b.susp, 0.42, 0.4); }
    else if (p.slot === 'motor') { put('clunk', 0, 0.4); if (SHIFTS[p.visual && p.visual.kind]) put('shift', 0.3, 0.4); }                       // the motor voice itself: audio.js
    else return false;
    return true;
  }
  // how loud the motor should be: a small electric motor leaves room for the pedals, a storm covers it, a tunnel does not
  function engineK() { return engineK0() * (RB.ambience && RB.ambience.motor != null ? clamp(num(RB.ambience.motor, 1), 0, 1) : 1); }          // a great moment (the long leap) takes the motor away as well
  function engineK0() { var W = (RB.weather && RB.weather.state) || {}, A = RB.ambience, eye = A && A.wind ? num(A.wind.eye, 0) : 0, k = W.type === 'dust' || W.type === 'storm' ? 1 - 0.42 * clamp(num(W.k, 0), 0, 1) * (1 - eye) : 1; return !bike ? k : (bike.F.pedals ? k * 0.8 : (bike.loud > 1 ? k * 0.85 : k)); }

  function safe(f) { return function () { try { return f.apply(null, arguments); } catch (e) { log(e); return false; } }; }
  RB.bikeSound = {
    update: safe(update), taste: safe(taste), reset: safe(function () { silence(); bike = null; }),
    get roll() { return bike && nowMs() - last < 400 ? bike.ground : 1; }, get pedals() { try { return !!fit().F.pedals; } catch (e) { return true; } }, get engineK() { try { return engineK(); } catch (e) { return 1; } }, get active() { return { shots: live.length, loops: count(loops) }; },
    _t: { S: S, FRAME: FRAME, TYRE: TYRE, BRAKE: BRAKE, SUSP: SUSP, render: render, fit: fit, names: names, SR: SR, trace: function (a) { trace = a; }, loops: function () { return loops; } }
  };
  function wire() { if (wire.on || !RB.bus || !RB.bus.on) return; wire.on = 1; RB.bus.on('land', safe(land)); RB.bus.on('screen', safe(function (e) { if ((e && e.id) !== 'play') { silence(); bike = null; } })); }
  wire(); if (!wire.on && root.setTimeout) { var w8 = root.setTimeout(wire, 0); if (w8 && w8.unref) w8.unref(); }
})();
