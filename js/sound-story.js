/* sound-story.js — RB.soundStory: sound as part of the STORY (rules: w4/SOUND.md, plan: w4/sound/SOUNDMAP.md).
   Objects with a meaning (spoon, radio + match, empty plate, telephone, freewheel, loose tin, the gap in the ticking …), the sign of every
   boss before it is seen, inner sound, silence, and one sound bridge for every join of the film.
   - No files: every sound is computed once into a small buffer (plain maths, 32 kHz mono) and then only played. Cheap on phones.
   - Music and hits belong to audio.js (RB.audio.score), place / weather / terrain to ambience.js. This file only decides WHEN.
   - Loads in plain node, never throws, silent when sound is off. Speech always wins: '@g' waits for the gap after a line.
   API: play(motif, {at, pan, k, state, v}) · sign(boss, 0..1) · inner(on, k) · hush(sec) · bridge(from, to, inSec)
        sceneStart(id, scene, o) · shot(sh, {dur, last}) · sceneEnd(id, {skipped}) · pause(on) · rideStart(session) / update(state, dt, session) / finish()
        _dsp: render(name, state) → {x, sr} for tests. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  var SR = 32000, TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function log(e) { if (root.console && !log.n) { log.n = 1; console.error('[soundStory]', e); } }
  function settings() { return (RB.save && RB.save.settings) || {}; }

  // =================================================================== 1. small sound workshop (pure maths)
  var seed = 1;
  function rn() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function rr(a, b) { return a + (b - a) * rn(); }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // md: something struck. modes = [[ratio, level, seconds until it is gone], …]
  function md(b, t, f, modes, v, att) {
    var x = b.x, i0 = Math.max(0, Math.floor(t * SR)), n0 = b.n, j, m, w, r, c, s, re, im, k, n, q, a = Math.max(1, Math.floor((att || 0.0015) * SR));
    for (j = 0; j < modes.length; j++) {
      m = modes[j]; w = TAU * f * m[0] / SR; if (w > 2.9) continue;
      r = Math.pow(0.001, 1 / (m[2] * SR)); c = Math.cos(w) * r; s = Math.sin(w) * r; re = 0; im = v * m[1]; n = Math.min(n0 - i0, Math.floor(m[2] * 1.15 * SR));
      for (k = 0; k < n; k++) { x[i0 + k] += (k < a ? k / a : 1) * re; q = re * c + im * s; im = im * c - re * s; re = q; }
    }
  }
  // ns: noise through a moving filter. o: {f, f2, q, v, a (attack), k: 'bp'|'lp'|'hp', flat: 1 = no decay, only fade at the end, am: [rate, depth]}
  function ns(b, t, d, o) {
    var x = b.x, i0 = Math.max(0, Math.floor(t * SR)), n = Math.min(b.n - i0, Math.floor(d * SR)), a = Math.max(8, (o.a || 0.002) * SR), f = o.f, f2 = o.f2 || f, q = 1 / (o.q || 0.8), k = o.k || 'bp', i, g = 0, h = 0, s1 = 0, s2 = 0, hp, bp, lp, w, u, e, y, dec = Math.pow(0.0015, 1 / Math.max(1, n - a));
    var env = 1, amR = o.am ? TAU * o.am[0] / SR : 0, amD = o.am ? o.am[1] : 0, tail = Math.min(n * 0.4, 0.12 * SR), gn = k === 'bp' ? Math.sqrt(o.q || 0.8) * 1.6 : 1;
    for (i = 0; i < n; i++) {
      if ((i & 31) === 0) { u = i / n; g = Math.tan(Math.PI * clamp(f * Math.pow(f2 / f, u), 20, SR * 0.45) / SR); h = 1 / (1 + g * (g + q)); }
      w = rn() * 2 - 1; hp = (w - (g + q) * s1 - s2) * h; bp = g * hp + s1; s1 = g * hp + bp; lp = g * bp + s2; s2 = g * bp + lp;
      if (i < a) e = i / a; else if (o.flat) e = Math.min(1, (n - i) / tail); else { env *= dec; e = env; }
      y = k === 'bp' ? bp * q * gn : (k === 'lp' ? lp : hp); if (amD) e *= 1 - amD * (0.5 + 0.5 * Math.sin(i * amR));
      x[i0 + i] += y * e * o.v;
    }
  }
  // tn: a held tone. o: {f, f2, v, a, r, w: 'sin'|'saw'|'sq', lp, vib: [rate, semitones], dec: 1 = dies away}
  function tn(b, t, d, o) {
    var x = b.x, i0 = Math.max(0, Math.floor(t * SR)), n = Math.min(b.n - i0, Math.floor(d * SR)), a = Math.max(8, (o.a || 0.01) * SR), r = Math.max(8, (o.r || 0.05) * SR), p = o.ph || 0, i, y, e, dp, f = o.f, f2 = o.f2 || f, vr = o.vib ? TAU * o.vib[0] / SR : 0, vd = o.vib ? o.vib[1] / 12 : 0, z = 0, z2 = 0, lc = o.lp ? 1 - Math.exp(-TAU * o.lp / SR) : 1, w = o.w || 'sin', fr = f, env = 1, dec = o.dec ? Math.pow(0.0015, 1 / n) : 1;
    for (i = 0; i < n; i++) {
      if ((i & 15) === 0) fr = f * Math.pow(f2 / f, i / n) * (vd ? Math.pow(2, vd * Math.sin(i * vr)) : 1);
      dp = fr / SR; p += dp; if (p >= 1) p -= 1;
      if (w === 'sin') y = Math.sin(TAU * p); else { y = 2 * p - 1 - blep(p, dp); if (w === 'sq') { var p2 = (p + 0.5) % 1; y = y - (2 * p2 - 1 - blep(p2, dp)); } }
      if (o.lp) { z += lc * (y - z); z2 += lc * (z - z2); y = z2; }
      env *= dec; e = Math.min(1, i / a, (n - i) / r) * env; x[i0 + i] += y * e * o.v;
    }
  }
  function blep(p, d) { if (p < d) { p /= d; return p + p - p * p - 1; } if (p > 1 - d) { p = (p - 1) / d; return p * p + p + p + 1; } return 0; }
  // pl: a plucked string, a spoke, a wire
  function pl(b, t, f, d, v, dull) {
    var N = Math.max(2, Math.round(SR / f)), l = new Float32Array(N), i, i0 = Math.floor(t * SR), n = Math.min(b.n - i0, Math.floor(d * SR)), k = 0, g = Math.pow(0.001, 1 / (d * f)), y, z = 0; dull = dull || 0.5;
    for (i = 0; i < N; i++) l[i] = rn() * 2 - 1;
    for (i = 0; i < n; i++) { y = l[k]; z = z * dull + y * (1 - dull); l[k] = z * g; b.x[i0 + i] += y * v * Math.min(1, (n - i) / 200); k = (k + 1) % N; }
  }
  // gr: many small things between t and t + d. fn(time, share, i)
  function gr(b, t, d, n, fn, even) { for (var i = 0; i < n; i++) { var u = even ? i / n : (i + rn()) / n; fn(t + u * d, u, i); } }

  // materials
  var POT = [[1, 1, 0.75], [2.32, 0.55, 0.5], [4.25, 0.3, 0.3], [6.63, 0.16, 0.16]], WOOD = [[1, 1, 0.09], [2.57, 0.5, 0.055], [4.9, 0.22, 0.03]], IRON = [[1, 1, 0.5], [2.76, 0.7, 0.4], [5.4, 0.45, 0.26], [8.93, 0.25, 0.15]],
    TIN = [[1, 0.8, 0.13], [1.47, 0.9, 0.11], [2.09, 0.8, 0.09], [2.56, 0.6, 0.08], [3.7, 0.5, 0.06], [5.2, 0.35, 0.05]], CHINA = [[1, 1, 0.22], [2.4, 0.7, 0.16], [3.9, 0.45, 0.1], [6.1, 0.2, 0.07]], GLASS = [[1, 1, 0.9], [2.65, 0.4, 0.55], [4.6, 0.2, 0.3]],
    BELL = [[0.5, 0.5, 4], [1, 1, 3.4], [1.19, 0.55, 2.6], [1.5, 0.3, 2], [2, 0.6, 1.7], [2.74, 0.28, 1], [3.76, 0.14, 0.6]], STONE = [[1, 1, 0.06], [1.8, 0.6, 0.05], [3.1, 0.35, 0.03]], BIG = [[1, 1, 0.5], [1.62, 0.5, 0.3], [2.3, 0.35, 0.2], [4.4, 0.2, 0.08]];
  function click(b, t, f, v, d) { ns(b, t, d || 0.012, { f: f, q: 1.2, v: v }); }
  function spoonHit(b, t, v, f) { f = f || 415; md(b, t, f, POT, 0.55 * v, 0.001); md(b, t, 980, WOOD, 0.4 * v); click(b, t, 2100, 0.5 * v, 0.01); }
  function crack(b, t, d, v, dens) { gr(b, t, d, Math.round(d * (dens || 34)), function (q) { click(b, q, rr(1300, 4200), v * Math.pow(rn(), 2) * 1.3, rr(0.002, 0.012)); }); }
  function wheelTick(b, t, v, f) { click(b, t, (f || 3100) * rr(0.95, 1.05), 0.8 * v, 0.007); md(b, t, 1850 * rr(0.98, 1.02), [[1, 0.5, 0.03], [2.3, 0.3, 0.02]], 0.4 * v); }
  function tock(b, t, v, hi) { md(b, t, hi ? 1500 : 1130, WOOD, 0.7 * v); md(b, t, hi ? 3900 : 3100, [[1, 0.4, 0.05]], 0.3 * v); click(b, t, 4200, 0.4 * v, 0.005); }
  function tinHit(b, t, v, f) { md(b, t, f || rr(380, 760), TIN, 0.5 * v); ns(b, t, 0.05, { f: 2600, q: 0.7, v: 0.35 * v }); }
  function creak(b, t, d, f, v, n) { var i, q = t; n = n || Math.round(d * 24); for (i = 0; i < n && q < t + d; i++) { var u = i / n; md(b, q, f * (1 + 0.25 * Math.sin(u * 3)), [[1, 1, 0.045], [2.1, 0.5, 0.03], [3.7, 0.3, 0.02]], v * Math.sin(Math.PI * Math.min(1, u + 0.08))); q += rr(0.6, 1.4) * d / n; } }
  function drop(b, t, v, f) { f = f || rr(700, 1300); tn(b, t, 0.09, { f: f, f2: f * 2.1, v: 0.6 * v, a: 0.002, dec: 1 }); click(b, t, 3000, 0.12 * v, 0.006); }
  function breath(b, t, d, v, inn) { ns(b, t, d, { f: inn ? 900 : 1500, f2: inn ? 2100 : 620, q: 0.9, v: 0.5 * v, a: d * (inn ? 0.6 : 0.25), flat: 1 }); ns(b, t, d, { f: inn ? 400 : 520, q: 1.4, v: 0.25 * v, a: d * 0.4, flat: 1 }); }
  function heart(b, t, v) { tn(b, t, 0.13, { f: 118, f2: 58, v: 0.9 * v, a: 0.006, dec: 1 }); ns(b, t, 0.07, { f: 260, q: 0.9, v: 0.5 * v }); tn(b, t + 0.24, 0.12, { f: 104, f2: 54, v: 0.6 * v, a: 0.006, dec: 1 }); ns(b, t + 0.24, 0.06, { f: 220, q: 0.9, v: 0.3 * v }); }
  function phoneBell(b, t, d, v) { gr(b, t, d, Math.round(d * 22), function (q, u, i) { md(b, q, i % 2 ? 1230 : 1540, [[1, 1, 0.5], [2.7, 0.5, 0.25], [5.1, 0.2, 0.1]], v * 0.28 * Math.min(1, (1 - u) * 6)); }, 1); }
  function reverse(b) { for (var i = 0, j = b.n - 1, q; i < j; i++, j--) { q = b.x[i]; b.x[i] = b.x[j]; b.x[j] = q; } }
  // the notes come from audio.js (RB.audio.motifs), so that the objects quote the music and never a second melody
  var FALL = { theme: { bpm: 100, notes: [[62, 0.5], [69, 1], [69, 0.5], [70, 0.5], [69, 0.5], [67, 1]] }, corsair: { bpm: 100, notes: [[36, 1], [37, 0.5], [43, 2.5]] } };
  function motif(id) { var m = RB.audio && RB.audio.motifs && RB.audio.motifs[id], f = FALL[id], l = m && (m.notes || m); if (!Array.isArray(l) || !l.length || !Array.isArray(l[0])) l = f.notes; return { q: 60 / num(m && m.bpm, f.bpm), notes: l.slice(0, id === 'theme' ? 6 : 4) }; }
  function quote(id, slow, fn) { var m = motif(id), t = 0; m.notes.forEach(function (n, i) { if (n[0] != null) fn(t, n[0], n[1] * m.q * slow, i); t += n[1] * m.q * slow; }); return t; }

  // =================================================================== 2. the sounds. G[name] = [seconds, wet (share for the room), loudness, painter(b, state)]
  // seconds may be an object by state ('' = default). Whoever asks for an unknown state gets the default one.
  var G = {
    // ---- the people and ideas of the story
    spoon: [{ '': 1.5, one: 1, theme: 4.6, robot: 1.4, dong: 4.6, broken: 1.2 }, 0.25, 0.5, function (b, s) {        // Nonna: wooden spoon on the pot
      if (s === 'one') spoonHit(b, 0, 1);
      else if (s === 'robot') { md(b, 0, 520, IRON, 0.5); md(b, 0.5, 520, IRON, 0.5); md(b, 1, 520, IRON, 0.5); }                                    // exact, metal, no warmth
      else if (s === 'broken') { spoonHit(b, 0, 0.8); spoonHit(b, 0.24, 0.45); }                                                                       // the last knock does not come
      else if (s === 'dong') { md(b, 0, 293.7, [[1, 1, 3.6], [2, 0.5, 2.4], [2.32, 0.4, 1.6], [3, 0.2, 1.4], [4.25, 0.18, 0.7]], 0.8, 0.002); md(b, 0, 146.8, [[1, 0.5, 3]], 0.7); spoonHit(b, 0, 0.35, 587); }   // the thirteenth stroke
      else if (s === 'theme') quote('theme', 1, function (t, m) { md(b, t, hz(m), POT, 0.6); click(b, t, 1800, 0.3, 0.012); });
      else { spoonHit(b, 0, 0.8); spoonHit(b, 0.19, 0.6); spoonHit(b, 0.52, 1); }
    }],
    radio: [{ '': 1.35, on: 0.55, off: 0.16, dead: 2.2, weak: 1.5, open: 1.6, lie: 1.1, static: 1.1 }, 0.06, 0.34, function (b, s) {                    // Ġużè: crackle, and a match
      if (s === 'off') { click(b, 0, 1500, 1, 0.02); md(b, 0, 620, WOOD, 0.8); ns(b, 0.02, 0.1, { f: 900, q: 1, v: 0.1 }); return; }
      if (s === 'dead') { ns(b, 0, 2.2, { f: 2400, q: 0.5, v: 0.3, a: 0.3, flat: 1 }); crack(b, 0.2, 1.8, 0.35, 9); return; }
      click(b, 0, 1700, 0.8, 0.016); ns(b, 0.01, s === 'on' ? 0.5 : (s === 'open' ? 1.5 : 1), { f: 1900, f2: 1500, q: 0.7, v: 0.3, a: 0.02, flat: 1 }); crack(b, 0.02, s === 'on' ? 0.45 : 0.9, 0.8);
      if (s === 'weak') { ns(b, 0.5, 0.9, { f: 1500, f2: 700, q: 1.5, v: 0.4, am: [13, 1] }); return; }
      if (s === 'open') { tn(b, 0.1, 1.45, { f: 220, v: 0.13, a: 0.5, r: 0.4 }); tn(b, 0.1, 1.45, { f: 330.5, v: 0.08, a: 0.7, r: 0.4 }); return; }
      if (s === 'lie') { ns(b, 0.45, 0.28, { f: 4200, q: 0.8, v: 0.25, a: 0.02 }); return; }                                                         // strikes the match, it does not catch
      if (s === '') { ns(b, 0.5, 0.2, { f: 3800, f2: 5600, q: 0.7, v: 0.55, a: 0.06, flat: 1 }); ns(b, 0.64, 0.7, { f: 5200, f2: 900, q: 0.6, v: 0.7, a: 0.03 }); }
    }],
    plate: [{ '': 0.55, slide: 0.8, two: 1.1, table: 2.6, 'break': 1 }, 0.22, 0.42, function (b, s) {                                                    // the empty plate
      var put = function (t, v, f) { md(b, t, f, CHINA, 0.6 * v); md(b, t, 240, WOOD, 0.5 * v); md(b, t + 0.045, f * 1.01, CHINA, 0.24 * v); md(b, t + 0.08, f * 1.02, CHINA, 0.1 * v); };
      if (s === 'slide') { ns(b, 0, 0.75, { f: 2300, f2: 1800, q: 1.6, v: 0.4, a: 0.12, flat: 1 }); md(b, 0.72, 1650, CHINA, 0.3); return; }
      if (s === 'break') { md(b, 0, 1300, CHINA, 0.6); gr(b, 0, 0.8, 14, function (t, u) { md(b, t, rr(1500, 4200), CHINA, 0.45 * (1 - u)); }); return; }
      put(0, 1, 1650); if (s === 'two') put(0.55, 0.85, 1840); if (s === 'table') gr(b, 0.3, 2, 8, function (t, u, i) { put(t, rr(0.4, 0.8), 1500 + (i * 137) % 500); });
    }],
    phone: [{ '': 1.7, far: 1.7, 'breath': 2.4, line: 1.6, cut: 1.2, crackle: 1.4 }, 0.3, 0.34, function (b, s) {                                       // the red telephone; later only its breath
      if (s === 'line' || s === 'cut') { tn(b, 0, s === 'cut' ? 0.7 : 1.6, { f: 425, v: 0.3, a: 0.02, r: 0.004 }); tn(b, 0, s === 'cut' ? 0.7 : 1.6, { f: 50, w: 'saw', lp: 700, v: 0.12, r: 0.004 }); if (s === 'cut') { click(b, 0.7, 1600, 1, 0.02); md(b, 0.7, 700, WOOD, 0.6); } return; }
      if (s === 'breath') { tn(b, 0, 2.4, { f: 100, w: 'saw', lp: 500, v: 0.06, a: 0.4, r: 0.5 }); breath(b, 0.15, 0.9, 0.6, 1); breath(b, 1.2, 1.1, 0.7); return; }
      if (s === 'crackle') { ns(b, 0, 1.4, { f: 1100, q: 2, v: 0.2, flat: 1, a: 0.05 }); crack(b, 0, 1.4, 1, 26); return; }
      phoneBell(b, 0, 1.15, 1);
    }],
    tick: [{ '': 1.12, one: 0.2, two: 0.75, gap: 2.24, late: 2.4, rev: 1.12, big: 0.6, all: 2.2, none: 1.6 }, 0.3, 0.42, function (b, s) {                // time. 'gap': beat three is missing (108 bpm, like the music)
      var q = 60 / 108;
      if (s === 'one') tock(b, 0, 1, 1); else if (s === 'two') { tock(b, 0, 1, 1); tock(b, q, 0.9, 0); }
      else if (s === 'gap') { tock(b, 0, 1, 1); tock(b, q, 0.8, 0); tock(b, 3 * q, 0.8, 0); }
      else if (s === 'late') { tock(b, 0, 1, 1); tock(b, q * 1.5, 0.6, 0); tock(b, q * 3.6, 0.35, 1); }
      else if (s === 'big') { md(b, 0, 210, BIG, 0.8); tock(b, 0, 0.8, 0); ns(b, 0, 0.2, { f: 700, q: 0.7, v: 0.4 }); }
      else if (s === 'all') gr(b, 0, 2.1, 46, function (t, u, i) { tock(b, t, rr(0.2, 0.7) * (0.4 + u), i % 3); });
      else if (s === 'none') { var t = 0, g = 0.09, i = 0; while (t < 1.45) { tock(b, t, 0.9 - t * 0.4, i++ % 2); t += g; g *= 1.0; } }                       // faster than any clock, then nothing
      else { tock(b, 0, 1, 1); tock(b, q, 0.8, 0); } if (s === 'rev') reverse(b);
    }],
    wheel: [{ '': 1.4, stop: 2, hesitate: 1.3, card: 0.9, tic: 0.06, one: 0.05, start: 1.1, brake: 1.9, last: 1.5 }, 0.12, 0.36, function (b, s) {                              // the rider: the freewheel
      var t = 0, g, v = 1;
      if (s === 'card') { gr(b, 0, 0.85, 7, function (q) { ns(b, q, 0.03, { f: 1300, q: 1.5, v: 0.9 }); md(b, q, 850, WOOD, 0.4); }, 1); return; }           // ticket 300 between the spokes: tic tic tic
      if (s === 'tic') { ns(b, 0, 0.03, { f: 1300, q: 1.5, v: 0.9 }); md(b, 0, 850, WOOD, 0.4); return; } if (s === 'one') { wheelTick(b, 0, 1); return; }
      if (s === 'last') { wheelTick(b, 0, 1); wheelTick(b, 0.62, 0.8, 2700); return; }
      if (s === 'brake') { ns(b, 0, 0.8, { f: 2300, f2: 1500, q: 14, v: 0.45, a: 0.05, flat: 1 }); ns(b, 0, 0.8, { f: 700, q: 0.8, v: 0.25, flat: 1, a: 0.05 }); wheelTick(b, 1.0, 0.8); wheelTick(b, 1.5, 0.6); return; }
      g = s === 'start' ? 0.2 : (s === 'hesitate' ? 0.06 : 0.055);
      while (t < b.n / SR - 0.05) { wheelTick(b, t, v * rr(0.7, 1)); t += g; g *= s === 'stop' ? 1.17 : (s === 'start' ? 0.82 : (s === 'hesitate' ? 1.1 : 1.012)); if (g < 0.02) g = 0.02; if (s === 'hesitate' && t > 0.6) break; v *= s === 'stop' ? 0.97 : 1; }
    }],
    tin: [{ '': 0.9, one: 0.5, bolt: 1.2, many: 1.6, motif: 3, fall: 1.5 }, 0.2, 0.42, function (b, s) {                                                  // the Corsairs of Rust: loose tin
      if (s === 'one') tinHit(b, 0, 1, 520); else if (s === 'bolt') { gr(b, 0, 1, 9, function (t, u) { md(b, t, 2100 * rr(0.9, 1.1), IRON.slice(0, 3), 0.4 * (1 - u)); }); }
      else if (s === 'motif') quote('corsair', 1, function (t, m) { md(b, t, hz(m + 24), TIN.concat([[0.5, 1, 0.4]]), 0.5); ns(b, t, 0.08, { f: 1800, q: 0.7, v: 0.25 }); });
      else gr(b, 0, s === 'fall' ? 1.1 : b.n / SR - 0.3, s === 'many' ? 14 : (s === 'fall' ? 11 : 6), function (t, u) { tinHit(b, t, (s === 'fall' ? 1 - u * 0.8 : rr(0.3, 0.9))); });
    }],
    horn: [{ '': 2.6, far: 3, near: 3, broken: 1.2, ship: 2 }, 0.6, 0.46, function (b, s) {                                                                // the ferry's midnight horn
      var d = b.n / SR - 0.1, k = s === 'far' ? 320 : 900; [116.5, 117.4, 174.6].forEach(function (f, i) { tn(b, 0, d, { f: s === 'ship' ? f * 1.5 : f, w: 'saw', lp: k, v: i === 2 ? 0.25 : 0.4, a: 0.22, r: s === 'broken' ? 0.01 : 0.5 }); }); ns(b, 0, d, { f: 500, q: 0.7, v: 0.09, a: 0.2, flat: 1 });
    }],
    bikebell: [{ '': 1.5, one: 1, theme: 4.6 }, 0.2, 0.34, function (b, s) {                                                                                // the rider's voice when words are missing
      if (s === 'theme') quote('theme', 1, function (t, m) { md(b, t, hz(m + 24), GLASS, 0.5); }); else { md(b, 0, 2350, GLASS, 0.7); if (s !== 'one') md(b, 0.17, 2350, GLASS, 0.6); click(b, 0, 5000, 0.2); }
    }],
    leaves: [{ '': 2.4, one: 0.8, burnt: 2.4 }, 0.15, 0.22, function (b, s) {                                                                                // Ċikku's tree in the window
      if (s === 'burnt') { ns(b, 0, 2.4, { f: 380, q: 0.6, v: 0.12, a: 0.6, flat: 1 }); crack(b, 0.1, 2.1, 0.7, 7); return; }
      ns(b, 0, b.n / SR, { f: 3600, f2: 2900, q: 0.6, v: 0.5, a: 0.5, flat: 1, am: [s === 'one' ? 3 : 1.3, 0.8] }); gr(b, 0.1, b.n / SR - 0.3, s === 'one' ? 5 : 22, function (t) { click(b, t, rr(2600, 5200), 0.3 * rn(), 0.03); });
    }],
    hook: [{ '': 2.6, chain: 1.6, swing: 2.4 }, 0.5, 0.46, function (b, s) {                                                                                 // the Arca: a chain under load, from above
      gr(b, 0, b.n / SR - 0.8, s === 'chain' ? 9 : 6, function (t, u) { md(b, t, rr(300, 420), IRON, 0.45 * (0.5 + 0.5 * u)); md(b, t, rr(900, 1300), IRON, 0.15); }); creak(b, 0.2, b.n / SR - 0.8, 170, 0.5);
      if (s === '') tn(b, 0, 2.5, { f: 82, f2: 78, w: 'saw', lp: 260, v: 0.3, a: 0.8, r: 0.6 });
    }],
    flake: [{ '': 0.7, grow: 1.6, many: 2 }, 0.25, 0.3, function (b, s) {                                                                                     // rust: falls when something true is said, grows when not
      if (s === 'grow') { crack(b, 0, 1.6, 0.9, 50); ns(b, 0, 1.6, { f: 700, f2: 1500, q: 1.5, v: 0.15, a: 1.2, flat: 1 }); return; }
      gr(b, 0, s === 'many' ? 1.6 : 0.01, s === 'many' ? 12 : 1, function (t) { ns(b, t, 0.05, { f: 5200, q: 1, v: 0.5 }); md(b, t + 0.12, rr(2500, 3300), [[1, 1, 0.12], [1.52, 0.7, 0.1], [2.6, 0.4, 0.06]], 0.5); md(b, t + 0.21, rr(2700, 3500), [[1, 1, 0.06]], 0.2); });
    }],
    lens: [{ '': 2.2, flash: 2.9 }, 0.5, 0.3, function (b, s) {                                                                                               // the lighthouse: three long flashes
      if (s === 'flash') [0, 0.8, 1.6].forEach(function (t) { md(b, t, 587.3, [[1, 1, 1.2], [2, 0.4, 0.8], [3.01, 0.15, 0.4]], 0.5, 0.12); }); gr(b, 0, b.n / SR - 0.1, s === 'flash' ? 9 : 14, function (t) { click(b, t, 1100, 0.3, 0.02); md(b, t, 480, STONE, 0.25); }, 1);
    }],
    lever: [{ '': 0.35, pull: 1 }, 0.1, 0.3, function (b, s) { md(b, 0, 1900, IRON.slice(0, 2), 0.35); click(b, 0, 2800, 0.6, 0.008); if (s === 'pull') { creak(b, 0.05, 0.4, 900, 0.3, 7); md(b, 0.5, 640, IRON, 0.5); } }],   // the right brake: new, shiny, unused — until 74
    whistle: [{ '': 1.1, theme: 4.6, back: 1.1, sniff: 0.8 }, 0.45, 0.26, function (b, s) {
      if (s === 'sniff') { [0, 0.17, 0.42].forEach(function (t) { ns(b, t, 0.12, { f: 2400, q: 1.2, v: 0.8, a: 0.03 }); }); return; }
      var w = function (t, f, f2, d) { tn(b, t, d, { f: f, f2: f2, v: 0.5, a: 0.03, r: 0.05, vib: [5.5, 0.18] }); ns(b, t, d, { f: f, q: 9, v: 0.12, flat: 1, a: 0.03 }); };
      if (s === 'theme') quote('theme', 1, function (t, m, d) { w(t, hz(m + 12) * 0.97, hz(m + 12), d * 0.94); }); else { w(0, 1175, 1175, 0.2); w(0.26, 1568, 1568, 0.2); w(0.54, s === 'back' ? 1160 : 1319, s === 'back' ? 1080 : 1319, 0.42); }
    }],
    // ---- inner sound
    breath: [{ '': 1.9, 'in': 0.9, out: 1.2, held: 0.7, two: 3.2, huge: 3 }, 0.05, 0.24, function (b, s) {
      if (s === 'in' || s === 'held') breath(b, 0, s === 'held' ? 0.6 : 0.85, 1, 1); else if (s === 'out') breath(b, 0, 1.1, 1); else if (s === 'huge') { ns(b, 0, 1.5, { f: 240, f2: 620, q: 0.8, v: 0.9, a: 1, flat: 1 }); ns(b, 1.6, 1.4, { f: 600, f2: 190, q: 0.8, v: 1, a: 0.3, flat: 1 }); }
      else { breath(b, 0, 0.75, 0.9, 1); breath(b, 0.85, 1, 1); if (s === 'two') { breath(b, 1.5, 0.7, 0.6, 1); breath(b, 2.25, 0.9, 0.65); } }
    }],
    heart: [{ '': 0.6, slow: 0.9, deep: 1, machine: 1 }, 0.1, 0.6, function (b, s) { heart(b, 0, 1); if (s === 'machine') { md(b, 0, 160, IRON, 0.4); ns(b, 0, 0.5, { f: 420, q: 1, v: 0.2 }); } if (s === 'deep') md(b, 0, 98, BELL.slice(0, 3), 0.4); }],
    // ---- small things
    match: [{ '': 1, fail: 0.7 }, 0.1, 0.3, function (b, s) { if (s === 'fail') { [0, 0.34].forEach(function (t) { ns(b, t, 0.2, { f: 3400, f2: 4700, q: 0.8, v: 0.6, a: 0.05 }); }); return; } ns(b, 0, 0.18, { f: 3800, f2: 5600, q: 0.7, v: 0.6, a: 0.06, flat: 1 }); ns(b, 0.14, 0.8, { f: 5200, f2: 900, q: 0.6, v: 0.7, a: 0.03 }); }],
    paper: [{ '': 0.8, plane: 1.2, fold: 0.5, tear: 0.7, pencil: 1.3, stop: 0.8, stamp: 0.3 }, 0.1, 0.24, function (b, s) {
      var d = b.n / SR; if (s === 'pencil' || s === 'stop') { gr(b, 0, d - 0.15, Math.round(d * 9), function (t) { ns(b, t, rr(0.05, 0.13), { f: rr(2600, 4200), q: 1.3, v: rr(0.4, 0.9), a: 0.02, flat: 1 }); }); if (s === 'stop') click(b, d - 0.1, 1800, 0.8, 0.02); return; }
      if (s === 'stamp') { md(b, 0, 190, WOOD, 1); ns(b, 0, 0.08, { f: 700, q: 0.7, v: 0.8 }); return; }
      ns(b, 0, d, { f: s === 'plane' ? 1400 : 2600, f2: s === 'tear' ? 5200 : 3400, q: 0.7, v: s === 'plane' ? 0.25 : 0.35, a: 0.05, flat: 1, am: [s === 'plane' ? 17 : 9, 0.9] }); gr(b, 0, d - 0.05, s === 'tear' ? 40 : 14, function (t) { click(b, t, rr(1800, 5200), rr(0.2, 0.9), 0.012); });
    }],
    coin: [{ '': 1, spin: 1.5, one: 0.5 }, 0.15, 0.28, function (b, s) { var t = 0, g = 0.26, v = 1; md(b, 0, 3300, IRON.slice(0, 3), 0.5); if (s !== 'one') while (t < b.n / SR - 0.25) { t += g; g *= s === 'spin' ? 0.84 : 0.66; v *= 0.86; if (g < 0.018) break; md(b, t, 3350 * rr(0.98, 1.02), [[1, 1, 0.09], [2.76, 0.5, 0.05]], 0.45 * v); } }],
    keys: [{ '': 0.8, fall: 1.2 }, 0.5, 0.36, function (b, s) { gr(b, 0, s === 'fall' ? 0.5 : 0.6, s === 'fall' ? 16 : 9, function (t, u) { md(b, t, rr(1900, 4400), IRON.slice(0, 3), 0.4 * (1 - u * 0.6)); }); if (s === 'fall') md(b, 0, 900, IRON, 0.6); }],
    lock: [{ '': 0.5, peg: 0.12, door: 0.9 }, 0.15, 0.32, function (b, s) { if (s === 'peg') { md(b, 0, 1400, WOOD, 1); click(b, 0.05, 2400, 0.5); return; } if (s === 'door') { md(b, 0, 120, BIG, 0.9); ns(b, 0, 0.35, { f: 380, q: 0.6, v: 0.8 }); md(b, 0.05, 700, IRON, 0.25); return; } click(b, 0, 2600, 0.9, 0.012); md(b, 0, 1200, IRON.slice(0, 2), 0.3); click(b, 0.2, 2100, 1, 0.014); md(b, 0.2, 980, IRON.slice(0, 2), 0.35); }],
    chalk: [{ '': 0.9, squeak: 0.6 }, 0.15, 0.24, function (b, s) { if (s === 'squeak') { tn(b, 0, 0.35, { f: 2500, f2: 3100, w: 'saw', lp: 4500, v: 0.25, a: 0.03 }); ns(b, 0, 0.5, { f: 3000, q: 3, v: 0.4, flat: 1 }); return; } [0, 0.2, 0.36, 0.62].forEach(function (t) { md(b, t, 1700, STONE, 0.7); ns(b, t, 0.13, { f: 3600, q: 1.4, v: 0.5 }); }); }],
    // the year 3000 far below: a very wide low fifth that opens slowly
    deep: [{ future: 9 }, 0.25, 0.42, function (b) { [[36.7, 0.8], [36.95, 0.6], [55.05, 0.5], [73.5, 0.3], [110.4, 0.16]].forEach(function (q, i) { tn(b, 0, 9, { f: q[0], w: i ? 'saw' : 'sin', lp: 130 + i * 130, v: q[1], a: 2.2 + 0.5 * i, r: 3.2, vib: [0.11 + 0.04 * i, 0.08] }); }); ns(b, 0.5, 8, { f: 260, f2: 420, q: 3, v: 0.12, a: 3, flat: 1 }); }],
    glass: [{ '': 1, clink: 0.7, rub: 1.6, shiver: 1, burst: 1.1, shards: 2.6 }, 0.3, 0.26, function (b, s) { if (s === 'burst') { ns(b, 0, 0.5, { f: 3200, f2: 900, q: 0.4, v: 1.1 }); md(b, 0, 150, BIG, 0.7); gr(b, 0, 0.35, 34, function (t, u) { md(b, t, rr(1300, 5200), GLASS, 0.34 * (1 - u * 0.6)); }); return; } if (s === 'shards') { gr(b, 0.05, 2.3, 70, function (t, u) { md(b, t, rr(2100, 6800), GLASS, 0.4 * (1 - u) * rr(0.3, 1)); if (rn() < 0.3) click(b, t, rr(3000, 7000), 0.4 * (1 - u), 0.006); }); return; } if (s === 'rub') { tn(b, 0, 1.6, { f: 880, v: 0.4, a: 0.6, r: 0.5, vib: [4, 0.1] }); return; } if (s === 'shiver') { gr(b, 0, 0.8, 12, function (t, u) { md(b, t, 2600, GLASS, 0.3 * (1 - u)); }, 1); return; } md(b, 0, 1980, GLASS, 0.6); if (s === 'clink') md(b, 0.02, 2470, GLASS, 0.5); }],
    fork: [{ '': 0.9, one: 0.5 }, 0.2, 0.26, function (b, s) { gr(b, 0, s === 'one' ? 0.01 : 0.7, s === 'one' ? 1 : 4, function (t) { md(b, t, rr(2100, 2900), IRON.slice(0, 3), 0.5); md(b, t, 1600, CHINA, 0.2); }); }],
    drop: [{ '': 0.3, three: 1.8, oil: 1.2, splash: 1, big: 1.1 }, 0.7, 0.34, function (b, s) {
      if (s === 'splash' || s === 'big') { ns(b, 0, s === 'big' ? 1 : 0.6, { f: 900, f2: 2600, q: 0.6, v: 0.7, a: 0.01 }); gr(b, 0.08, 0.6, 8, function (t, u) { drop(b, t, 0.4 * (1 - u)); }); if (s === 'big') tn(b, 0, 0.25, { f: 210, f2: 90, v: 0.6, dec: 1 }); return; }
      if (s === 'three') { drop(b, 0, 1, 900); drop(b, 0.7, 0.7, 1150); drop(b, 1.45, 0.5, 800); } else if (s === 'oil') { drop(b, 0, 0.9, 330); drop(b, 0.7, 0.7, 300); } else drop(b, 0, 1, 980);
    }],
    bubble: [{ '': 1.2, lake: 2.2 }, 0.35, 0.3, function (b, s) { gr(b, 0, b.n / SR - 0.2, s === 'lake' ? 16 : 8, function (t) { var f = rr(180, 480); tn(b, t, 0.13, { f: f, f2: f * 1.7, v: rr(0.3, 0.8), a: 0.01, dec: 1 }); }); }],
    wave: [{ '': 2.6, small: 1.4, lap: 0.9 }, 0.12, 0.3, function (b, s) { var d = b.n / SR; ns(b, 0, d, { f: 420, f2: 260, q: 0.5, v: 0.8, a: d * 0.35, flat: 1 }); ns(b, d * 0.15, d * 0.85, { f: 2600, f2: 900, q: 0.5, v: 0.5, a: d * 0.25 }); }],
    gust: [{ '': 2.4, 'in': 1.6, cut: 1.1, door: 1, low: 2.6 }, 0.12, 0.3, function (b, s) { var d = b.n / SR; if (s === 'cut') { ns(b, 0, d, { f: 400, f2: 1500, q: 2, v: 0.9, a: d * 0.95, flat: 1 }); for (var i = 0, n = 0.006 * SR; i < n; i++) b.x[b.n - 1 - i] *= i / n; return; } ns(b, 0, d, { f: s === 'low' ? 220 : 380, f2: s === 'in' ? 900 : 520, q: 1.4, v: 0.9, a: d * (s === 'in' ? 0.85 : 0.4), flat: 1 }); ns(b, d * 0.2, d * 0.7, { f: 900, f2: 1300, q: 7, v: 0.3, a: d * 0.3, flat: 1 }); }],
    rain: [{ '': 2.2, tin: 2.2, glass: 2.4, off: 0.7 }, 0.1, 0.24, function (b, s) { var d = b.n / SR; ns(b, 0, d, { f: 3400, q: 0.4, v: 0.35, a: s === 'off' ? 0.02 : 0.5, flat: 1 }); gr(b, 0, d - 0.08, s === 'off' ? 20 : 60, function (t, u) { var v = rr(0.1, 0.6) * (s === 'off' ? 1 : Math.min(1, u * 3)); if (s === 'tin') md(b, t, rr(700, 1500), TIN.slice(0, 4), 0.5 * v); else if (s === 'glass') md(b, t, rr(2400, 4200), [[1, 1, 0.03]], 0.6 * v); else click(b, t, rr(1500, 3600), v, 0.01); }); if (s === 'off') for (var i = 0, n = 0.01 * SR; i < n; i++) b.x[b.n - 1 - i] *= i / n; }],
    thunder: [{ '': 3.2, far: 3.2 }, 0.2, 0.55, function (b, s) { if (s !== 'far') { ns(b, 0, 0.35, { f: 1300, f2: 400, q: 0.5, v: 0.8 }); } ns(b, 0.03, 3.1, { f: s === 'far' ? 190 : 330, f2: 110, q: 0.6, v: 1, a: s === 'far' ? 0.5 : 0.05, am: [2.3, 0.6] }); }],
    petard: [{ '': 1.1, far: 1.4, three: 2.2 }, 0.6, 0.42, function (b, s) { var p = function (t, v) { ns(b, t, 0.5, { f: s === 'far' ? 300 : 620, f2: 140, q: 0.5, v: v }); tn(b, t, 0.2, { f: 170, f2: 70, v: 0.5 * v, dec: 1 }); if (s !== 'far') crack(b, t + 0.12, 0.5, 0.35, 26); }; p(0, 1); if (s === 'three') { p(0.55, 0.8); p(1.05, 0.9); } }],
    gull: [{ '': 1.1, one: 0.4, stops: 0.5 }, 0.3, 0.22, function (b, s) { gr(b, 0, s === '' ? 0.8 : 0.01, s === '' ? 3 : 1, function (t) { tn(b, t, s === 'stops' ? 0.2 : 0.27, { f: 1650, f2: 1020, w: 'saw', lp: 3000, v: 0.5, a: 0.04, r: s === 'stops' ? 0.004 : 0.06, vib: [28, 0.4] }); }, 1); }],
    cicada: [{ '': 1.8, stops: 1.2 }, 0.08, 0.16, function (b, s) { ns(b, 0, b.n / SR, { f: 4900, q: 9, v: 0.9, a: s === 'stops' ? 0.1 : 0.7, flat: 1, am: [24, 0.95] }); if (s === 'stops') for (var i = 0, n = 0.02 * SR; i < n; i++) b.x[b.n - 1 - i] *= i / n; }],
    bird: [{ '': 1.3 }, 0.25, 0.2, function (b) { gr(b, 0, 1.1, 7, function (t) { var f = rr(2600, 3900); tn(b, t, 0.08, { f: f, f2: f * rr(0.8, 1.3), v: rr(0.4, 0.8), a: 0.01, r: 0.03 }); }); }],
    crowd: [{ '': 2.4, stops: 1.4, cheer: 2.2, shout: 1 }, 0.3, 0.26, function (b, s) { var d = b.n / SR, up = s === 'cheer' || s === 'shout'; gr(b, 0, d - 0.35, Math.round(d * (up ? 26 : 17)), function (t) { var f = rr(up ? 180 : 110, up ? 330 : 240), q = rr(0.14, 0.34), F = [[560, 1100], [420, 1900], [680, 1300], [330, 800]][Math.floor(rn() * 4)]; F.forEach(function (z) { ns(b, t, q, { f: z * (up ? 1.25 : 1), q: 5, v: rr(0.15, 0.5), a: 0.04, flat: 1, am: [f, 0.9] }); }); }); }],
    trumpet: [{ '': 1.3, fair: 2.2 }, 0.4, 0.32, function (b, s) {
      if (s === 'fair') { for (var k = 0; k < 4; k++) { tn(b, k * 0.48, 0.2, { f: 74, f2: 46, v: 0.8, a: 0.004, r: 0.08 }); ns(b, k * 0.48 + 0.24, 0.07, { f: 480, q: 0.8, v: 0.12 }); tn(b, k * 0.48 + 0.24, 0.18, { f: k % 4 === 3 ? 65 : 55, w: 'saw', lp: 210, v: 0.4, a: 0.01, r: 0.05 }); } return; }      // a club at the other end of the bay: only the bass comes through the walls
      [[0, 62], [0.28, 62], [0.42, 66.6], [0.75, 63.7]].forEach(function (q, i) { tn(b, q[0], i === 3 ? 0.5 : 0.24, { f: hz(q[1]) * 0.97, f2: hz(q[1]), w: 'saw', lp: 2600, v: 0.35, a: 0.03, r: 0.03, vib: [6, 0.15] }); }); }],
    drum: [{ '': 0.7, roll: 1.6, tin: 1.2, alarm: 1.4 }, 0.35, 0.5, function (b, s) { var h = function (t, v) { if (s === 'tin' || s === 'alarm') { md(b, t, 310, TIN, 0.6 * v); ns(b, t, 0.1, { f: 1900, q: 0.6, v: 0.5 * v }); } else { md(b, t, 128, BIG, 0.9 * v); ns(b, t, 0.12, { f: 900, q: 0.6, v: 0.4 * v }); } }; if (s === '') h(0, 1); else if (s === 'roll') gr(b, 0, 1.45, 24, function (t, u) { h(t, 0.25 + 0.6 * u * u); }, 1); else gr(b, 0, 1, s === 'alarm' ? 9 : 5, function (t, u, i) { h(t, i % 3 ? 0.55 : 0.95); }, 1); }],
    steps: [{ '': 1.2, far: 1.4, late: 1.9, iron: 1.7, giant: 1.7, run: 1.1, water: 1.3, sand: 1.2 }, 0.35, 0.4, function (b, s) {
      var h = function (t, v) { if (s === 'iron') { md(b, t, 250, BIG, 0.6 * v); md(b, t, 730, IRON, 0.35 * v); tinHit(b, t + 0.05, 0.25 * v, 1100); } else if (s === 'giant') { md(b, t, 98, BIG, v); ns(b, t, 0.3, { f: 340, q: 0.6, v: 0.8 * v }); gr(b, t + 0.1, 0.4, 5, function (q) { md(b, q, rr(700, 1500), STONE, 0.2 * v); }); } else if (s === 'water') { ns(b, t, 0.16, { f: 1300, f2: 2400, q: 0.7, v: 0.6 * v }); drop(b, t + 0.08, 0.3 * v); } else { ns(b, t, 0.07, { f: s === 'sand' ? 2600 : 900, q: 0.7, v: 0.7 * v }); if (s !== 'sand') md(b, t, 210, STONE, 0.7 * v); ns(b, t + 0.07, 0.06, { f: 2200, q: 0.8, v: 0.2 * v }); } };
      if (s === 'run') gr(b, 0, 1, 5, function (t) { h(t, rr(0.7, 1)); }, 1); else if (s === 'late') { h(0, 0.9); h(1.0, 0.8); h(1.55, 0.5); } else { h(0, 0.9); h(s === 'giant' || s === 'iron' ? 0.85 : 0.52, 1); if (s === 'far' || s === '') h(1.02, 0.7); }
    }],
    creak: [{ '': 1.2, rope: 1.6, door: 1.3, bench: 0.6, quay: 1.8, spring: 0.7, springs: 1.8, chair: 0.8 }, 0.25, 0.32, function (b, s) { var d = b.n / SR - 0.1; if (s === 'chair') { ns(b, 0, 0.6, { f: 330, f2: 420, q: 6, v: 0.6, a: 0.05, flat: 1 }); ns(b, 0, 0.6, { f: 1100, q: 2, v: 0.3, a: 0.05, flat: 1, am: [40, 0.8] }); return; } if (s === 'spring') { pl(b, 0, 190, 0.6, 0.6, 0.3); creak(b, 0, 0.5, 1500, 0.2); return; } if (s === 'springs') { gr(b, 0, 1.4, 16, function (t, u) { pl(b, t, rr(150, 420), 0.4, 0.25 + 0.3 * u, 0.3); }); return; } creak(b, 0, d, s === 'door' ? 420 : (s === 'bench' ? 300 : (s === 'quay' ? 150 : 250)), 0.7); if (s === 'quay') md(b, d * 0.8, 105, BIG, 0.4); }],
    scale: [{ '': 1.6, fall: 1.4, one: 0.8 }, 0.25, 0.34, function (b, s) { if (s === 'fall') { md(b, 0, 560, IRON, 0.7); gr(b, 0.1, 0.9, 8, function (t, u) { md(b, t, rr(700, 1600), IRON.slice(0, 3), 0.5 * (1 - u)); }); return; } md(b, 0, 1050, GLASS, 0.5); if (s !== 'one') { md(b, 0.55, 1190, GLASS, 0.35); creak(b, 0.1, 1.1, 1300, 0.15, 6); } }],
    visor: [{ '': 0.7, one: 0.35 }, 0.25, 0.4, function (b, s) { creak(b, 0, 0.12, 900, 0.3, 4); md(b, 0.14, 610, IRON, 0.6); click(b, 0.14, 1800, 0.8, 0.02); if (s !== 'one') { md(b, 0.32, 640, IRON, 0.35); click(b, 0.32, 1800, 0.4, 0.02); } }],
    chew: [{ '': 1.5, stops: 1.1 }, 0.05, 0.3, function (b, s) { gr(b, 0, s === 'stops' ? 0.7 : 1.4, s === 'stops' ? 3 : 5, function (t) { gr(b, t, 0.14, 8, function (q) { click(b, q, rr(700, 1900), rr(0.3, 0.9), 0.014); }); }, 1); }],
    goat: [0.6, 0.15, 0.24, function (b) { tn(b, 0, 0.5, { f: 430, f2: 370, w: 'saw', lp: 1900, v: 0.5, a: 0.03, r: 0.12, vib: [11, 0.9] }); }],
    cough: [0.5, 0.2, 0.26, function (b) { [0, 0.24].forEach(function (t) { ns(b, t, 0.16, { f: 800, q: 1.2, v: 1, a: 0.01 }); tn(b, t, 0.12, { f: 150, w: 'saw', lp: 900, v: 0.3, dec: 1 }); }); }],
    gulp: [0.4, 0.05, 0.3, function (b) { tn(b, 0, 0.12, { f: 260, f2: 420, v: 0.6, a: 0.01, dec: 1 }); tn(b, 0.14, 0.14, { f: 380, f2: 190, v: 0.5, a: 0.01, dec: 1 }); }],
    // ---- machines
    engine: [{ '': 1.6, die: 1.6, kick: 1, plane: 2.6, planes: 2.8, far: 2.4 }, 0.15, 0.34, function (b, s) {
      var d = b.n / SR, t = 0, g = s === 'plane' || s === 'planes' ? 0.032 : 0.07, i = 0, one = function (q, v, f) { tn(b, q, 0.07, { f: f, f2: f * 0.6, v: 0.6 * v, a: 0.002, dec: 1 }); ns(b, q, 0.045, { f: f * 5, q: 0.8, v: 0.5 * v }); };
      if (s === 'kick') { ns(b, 0, 0.14, { f: 500, q: 0.8, v: 0.7 }); one(0.2, 0.5, 95); one(0.34, 0.7, 100); one(0.45, 0.8, 105); one(0.54, 0.8, 110); one(0.62, 0.7, 112); one(0.7, 0.6, 114); return; }
      while (t < d - 0.08) { var u = t / d; one(t, (s === 'plane' || s === 'planes' ? Math.sin(Math.PI * Math.min(1, u + 0.1)) : 1 - u * 0.3) * (i++ % 4 ? 0.6 : 1), s === 'plane' || s === 'planes' ? 150 : 92); if (s === 'planes' && i % 9 === 0) one(t + 0.011, 0.8, 131); t += g * rr(0.97, 1.03); if (s === 'die') g *= 1.075; }
    }],
    hum: [{ '': 2.4, stone: 2.6, neon: 2.2, even: 2.4, up: 1.4 }, 0.15, 0.24, function (b, s) { var d = b.n / SR, f = s === 'stone' ? 73.4 : 100; tn(b, 0, d, { f: f, f2: s === 'up' ? f * 1.5 : f, w: 'saw', lp: s === 'neon' ? 2200 : 620, v: 0.4, a: s === 'up' ? 0.02 : 0.5, r: 0.4 }); tn(b, 0, d, { f: f * 3.005, v: 0.2, a: 0.5, r: 0.4 }); if (s === 'stone') tn(b, 0, d, { f: 220.6, v: 0.18, a: 1, r: 0.6 }); }],
    rail: [{ '': 2.6, joints: 2.8, whistle: 2.4 }, 0.5, 0.3, function (b, s) { if (s === 'joints') { var t = 0, g = 0.42; while (t < 2.5) { md(b, t, 320, IRON, 0.6); md(b, t + 0.12, 300, IRON, 0.45); ns(b, t, 0.08, { f: 700, q: 0.8, v: 0.4 }); t += g; g *= 1.28; } return; } if (s === 'whistle') { [523, 622, 784].forEach(function (f) { tn(b, 0, 2.3, { f: f * 1.02, f2: f * 0.94, w: 'saw', lp: 2400, v: 0.2, a: 0.2, r: 0.7, vib: [5, 0.1] }); }); ns(b, 0, 2.3, { f: 2600, q: 0.8, v: 0.25, a: 0.1, flat: 1 }); return; } [660, 1002, 1571].forEach(function (f, i) { tn(b, 0, 2.6, { f: f * 0.985, f2: f, v: 0.3 / (i + 1), a: 1.4, r: 0.6, vib: [6.3 + i, 0.06] }); }); ns(b, 0, 2.6, { f: 1570, q: 18, v: 0.2, a: 1.5, flat: 1 }); }],
    gear: [{ '': 1, clunk: 0.8, turn: 2, stop: 1.6, key: 1.9 }, 0.35, 0.44, function (b, s) { if (s === 'clunk' || s === '') { md(b, 0, 150, BIG, 0.9); md(b, 0, 470, IRON, 0.4); ns(b, 0, 0.15, { f: 800, q: 0.7, v: 0.6 }); return; } var t = 0, g = s === 'key' ? 0.13 : 0.16; while (t < b.n / SR - 0.35) { md(b, t, s === 'key' ? 520 + t * 160 : 340, IRON.slice(0, 3), 0.4); click(b, t, 1700, 0.6, 0.012); t += g; if (s === 'stop') g *= 1.18; if (s === 'key') g *= 1.03; } if (s === 'stop') md(b, t, 140, BIG, 0.6); }],
    servo: [{ '': 0.7, ok: 0.6 }, 0.15, 0.2, function (b, s) { if (s === 'ok') { tn(b, 0, 0.12, { f: 988, v: 0.5, r: 0.03 }); tn(b, 0.16, 0.25, { f: 1319, v: 0.5, r: 0.1 }); return; } tn(b, 0, 0.6, { f: 310, f2: 520, w: 'saw', lp: 1500, v: 0.35, a: 0.05, r: 0.08 }); }],
    steam: [{ '': 1.4, lid: 1.2 }, 0.12, 0.24, function (b, s) { ns(b, 0, b.n / SR, { f: 3200, f2: 4200, q: 0.5, v: 0.7, a: 0.15 }); if (s === 'lid') gr(b, 0, 0.9, 9, function (t) { md(b, t, 760, POT, 0.35 * rn()); }); }],
    alarm: [{ '': 1.5, bell: 1.4, off: 0.7 }, 0.3, 0.28, function (b, s) { if (s === 'bell' || s === 'off') { gr(b, 0, b.n / SR - 0.4, Math.round((b.n / SR - 0.4) * 11), function (t) { md(b, t, 880, IRON, 0.5); }, 1); return; } [0, 0.5, 1].forEach(function (t) { tn(b, t, 0.24, { f: 740, w: 'sq', lp: 2000, v: 0.3, r: 0.01 }); tn(b, t + 0.25, 0.22, { f: 587, w: 'sq', lp: 2000, v: 0.3, r: 0.01 }); }); }],
    jingle: [{ '': 1.3, lift: 1.4, shop: 1.2 }, 0.3, 0.26, function (b, s) { (s === 'lift' ? [784, 659, 523] : (s === 'shop' ? [523, 659, 784, 1047] : [659, 784, 587])).forEach(function (f, i) { md(b, i * 0.26, f, GLASS, 0.5, 0.004); }); }],     // three soft notes of the weather lady
    mic: [{ '': 0.9, horn: 0.9, squeal: 1 }, 0.3, 0.3, function (b, s) { md(b, 0, 150, WOOD, 1); click(b, 0, 900, 0.8, 0.03); if (s === 'squeal') tn(b, 0.1, 0.7, { f: 2100, f2: 2230, v: 0.3, a: 0.4, r: 0.03 }); else { ns(b, 0.03, 0.8, { f: 1300, q: 0.8, v: 0.12, flat: 1, a: 0.05 }); if (s === 'horn') tinHit(b, 0.1, 0.4, 900); } }],
    // ---- stone, fire, body
    stone: [{ '': 0.6, slide: 2, crack: 1.4, fall: 2, grind: 2.2, echo: 2.2, ruts: 1.6 }, 0.5, 0.42, function (b, s) { var d = b.n / SR; if (s === 'slide' || s === 'grind' || s === 'ruts') { ns(b, 0, d, { f: s === 'grind' ? 170 : 260, q: 0.7, v: 0.9, a: 0.2, flat: 1, am: [s === 'grind' ? 17 : 9, 0.7] }); ns(b, 0, d, { f: 1100, q: 0.8, v: 0.3, a: 0.3, flat: 1 }); return; } if (s === 'crack') { md(b, 0, 260, STONE, 1); crack(b, 0, 0.7, 1.2, 40); ns(b, 0, 0.3, { f: 700, q: 0.6, v: 0.7 }); return; } if (s === 'fall') { gr(b, 0, 1.6, 16, function (t, u) { md(b, t, rr(120, 520), STONE, rr(0.4, 1)); ns(b, t, 0.12, { f: 500, q: 0.6, v: 0.4 }); }); return; } if (s === 'echo') { [0, 0.5, 1, 1.5].forEach(function (t, i) { md(b, t, 330, STONE, Math.pow(0.5, i)); ns(b, t, 0.06, { f: 1200, q: 0.8, v: 0.5 * Math.pow(0.5, i) }); }); return; } md(b, 0, 230, STONE, 1); ns(b, 0, 0.1, { f: 900, q: 0.7, v: 0.6 }); }],
    seed: [0.5, 0.1, 0.24, function (b) { click(b, 0, 2200, 1, 0.01); crack(b, 0.02, 0.2, 0.7, 40); md(b, 0.12, 1300, WOOD, 0.4); }],                          // the earth cracks two millimetres
    fire: [{ '': 2.2, big: 2.2 }, 0.1, 0.3, function (b, s) { ns(b, 0, 2.2, { f: s === 'big' ? 300 : 420, q: 0.5, v: 0.6, a: 0.5, flat: 1, am: [5, 0.4] }); crack(b, 0, 2.1, 0.9, 16); }],
    sand: [{ '': 1.8, dig: 1.5 }, 0.06, 0.22, function (b, s) { if (s === 'dig') { [0, 0.45, 0.85].forEach(function (t) { ns(b, t, 0.35, { f: 2600, f2: 1700, q: 0.6, v: 0.8, a: 0.05 }); }); return; } ns(b, 0, 1.8, { f: 5200, f2: 4300, q: 0.7, v: 0.6, a: 0.4, flat: 1, am: [7, 0.35] }); }],
    // the wall of sand: wall = it stands on the horizon and comes, roar = inside, grit = grains and pebbles on metal, out = a door falls shut behind it
    storm: [{ wall: 5.5, roar: 3.6, grit: 2.2, out: 1.8 }, 0.16, 0.62, function (b, s) {
      var d = b.n / SR; if (s === 'grit') { gr(b, 0, d - 0.1, 90, function (t, u) { var v = rr(0.08, 0.5) * Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.05)); if (rn() < 0.25) md(b, t, rr(620, 1700), TIN.slice(0, 4), 0.9 * v); else click(b, t, rr(2200, 6500), v, 0.008); }); ns(b, 0, d, { f: 5200, f2: 3600, q: 0.6, v: 0.16, a: 0.5, flat: 1, am: [5.3, 0.6] }); return; }
      if (s === 'out') { ns(b, 0, d, { f: 1500, f2: 130, q: 0.6, v: 1.1, a: 0.01, k: 'lp' }); ns(b, 0, d, { f: 95, f2: 45, q: 0.7, v: 1.3, a: 0.01, k: 'lp' }); return; }
      var w = s === 'wall', a = w ? d * 0.72 : 0.25; ns(b, 0, d, { f: w ? 55 : 110, f2: w ? 120 : 85, q: 0.9, v: 1.9, a: a * 0.6, k: 'lp', flat: 1, am: [1.7, 0.45] }); ns(b, 0, d, { f: w ? 150 : 420, f2: w ? 520 : 330, q: 0.8, v: w ? 0.75 : 1, a: a, flat: 1, am: [0.83, 0.5] });
      ns(b, w ? d * 0.3 : 0, w ? d * 0.7 : d, { f: 900, f2: w ? 2100 : 1500, q: 0.7, v: w ? 0.3 : 0.55, a: w ? d * 0.5 : 0.3, flat: 1, am: [2.9, 0.7] }); tn(b, 0, d, { f: 38, f2: 34, v: w ? 0.35 : 0.5, a: a * 0.8, r: 0.6 });
    }],
    bones: [{ '': 1.2, settle: 1.6 }, 0.35, 0.34, function (b, s) { gr(b, 0, b.n / SR - 0.2, 10, function (t, u) { md(b, t, rr(520, 1300), WOOD, (s === 'settle' ? 1 - u : 0.7) * 0.8); }); }],
    trunk: [{ '': 1.2, tiny: 0.5 }, 0.4, 0.34, function (b, s) { var y = s === 'tiny'; tn(b, 0, b.n / SR, { f: y ? 720 : 210, f2: y ? 980 : 330, w: 'saw', lp: y ? 2600 : 1500, v: 0.5, a: 0.08, r: 0.12, vib: [9, 0.7] }); }],
    net: [1.2, 0.1, 0.3, function (b) { [0, 0.3, 0.55, 0.75, 0.92].forEach(function (t, i) { ns(b, t, 0.26, { f: 500 + i * 150, f2: 1300 + i * 200, q: 1.2, v: 0.5 + i * 0.12, a: 0.1, flat: 1 }); }); }],
    wings: [{ '': 0.9, one: 0.35 }, 0.12, 0.3, function (b, s) { gr(b, 0, s === 'one' ? 0.01 : 0.7, s === 'one' ? 1 : 4, function (t) { ns(b, t, 0.15, { f: 380, f2: 900, q: 0.8, v: 0.9, a: 0.04 }); }, 1); }],
    spore: [{ '': 0.35, many: 1.4 }, 0.4, 0.3, function (b, s) { gr(b, 0, s === 'many' ? 1.1 : 0.01, s === 'many' ? 9 : 1, function (t) { tn(b, t, 0.08, { f: rr(260, 420), f2: 130, v: 0.8, a: 0.003, dec: 1 }); ns(b, t + 0.015, 0.2, { f: 4200, q: 0.7, v: 0.4, a: 0.01 }); }); }],
    indicator: [0.72, 0.05, 0.3, function (b) { click(b, 0, 1900, 1, 0.012); md(b, 0, 1350, WOOD, 0.7); click(b, 0.36, 1500, 0.8, 0.012); md(b, 0.36, 1020, WOOD, 0.6); }],     // Aaron: somewhere behind you
    squeak: [0.35, 0.1, 0.22, function (b) { tn(b, 0, 0.14, { f: 2300, f2: 3300, v: 0.6, a: 0.02, r: 0.03 }); tn(b, 0.17, 0.12, { f: 3000, f2: 2500, v: 0.4, a: 0.02, r: 0.03 }); }],
    schoolbell: [1.6, 0.3, 0.3, function (b) { gr(b, 0, 1.1, 14, function (t) { md(b, t, 1480, IRON, 0.5); }, 1); }],
    bell: [{ '': 4, broken: 0.5, far: 4, small: 2, great: 4.8, peal: 5 }, 0.6, 0.42, function (b, s) { var p = function (t, f, v) { md(b, t, f, BELL, 0.45 * v, s === 'far' ? 0.02 : 0.003); if (s !== 'far') md(b, t, f * 5.2, IRON.slice(0, 2), 0.08 * v); }; if (s === 'small') { md(b, 0, 1175, [[1, 1, 1.6], [2.4, 0.4, 0.8], [0.5, 0.4, 1.6]], 0.6); return; } if (s === 'broken') { p(0, 262, 1); for (var i = 0, n = 0.05 * SR; i < n; i++) b.x[b.n - 1 - i] *= i / n; return; } if (s === 'peal') { p(0, 294, 1); p(1, 262, 0.9); p(2, 220, 0.9); return; } p(0, s === 'great' ? 147 : 262, 1); }]
  };

  // =================================================================== 3. playing. A cue is a short text: 'name:state@time*level<pan' ('@g' = in the gap after the line, '@e-0.5' = before the end of the shot)
  var ctx = null, out = null, wet = null, dry = null, lite = false, bufs = {}, live = [], queue = [], timer = null;
  var MAX = 14;
  function on() { return settings().sound !== false; }
  function attach() {
    var A = RB.audio, b = null; if (!A || !A.bus || !on() || A.ready === false) return false;
    try { b = A.bus('story') || A.bus('sfx'); } catch (e) { b = null; } if (!b || !b.ctx || !b.out) return false;
    if (b.ctx !== ctx) { ctx = b.ctx; bufs = {}; live = []; queue = []; dry = null; }
    lite = !!b.lite; MAX = lite ? 8 : 14;
    if (!dry) { dry = ctx.createGain(); dry.gain.value = 1; dry.connect(b.out); wet = ctx.createGain(); wet.gain.value = lite ? 0.5 : 0.8; if (b.reverbSend) { wet.connect(b.reverbSend); wet._used = 1; } out = b.out; }
    return true;
  }
  function pick(g, s) { var d = g[0]; return typeof d === 'object' ? (d[s] != null ? s : '') : ''; }
  function render(name, s) {
    var g = G[name]; if (!g) return null; s = pick(g, s || ''); var d = typeof g[0] === 'object' ? g[0][s] : g[0], b = { n: Math.ceil(d * SR), x: null }, i, m = 0, f;
    b.x = new Float32Array(b.n); seed = 7 + name.length * 131 + s.length * 977 + name.charCodeAt(0) * 17; g[3](b, s);
    for (i = 0; i < b.n; i++) { f = Math.abs(b.x[i]); if (f > m) m = f; } m = m > 0 ? g[2] / m : 0; f = Math.min(b.n, 0.012 * SR);
    for (i = 0; i < b.n; i++) b.x[i] *= m * (i > b.n - f ? (b.n - i) / f : 1);
    return { x: b.x, sr: SR, d: d, wet: g[1], state: s };
  }
  function buffer(name, s) {
    var g = G[name]; if (!g || !ctx) return null; s = pick(g, s || ''); var k = name + ':' + s, r = bufs[k]; if (r) return r;
    r = render(name, s); r.b = ctx.createBuffer(1, r.x.length, SR); if (r.b.copyToChannel) r.b.copyToChannel(r.x, 0); else r.b.getChannelData(0).set(r.x); r.x = null; return (bufs[k] = r);
  }
  function over() { var S = RB.audio && RB.audio.score, set = RB.save && RB.save.settings; return S && S.on && S.mood && S.mood !== 'silence' && !(set && set.music === false) ? 1.45 : 1; }          // the recorded music is denser than silence: 3 dB more while it plays
  function voice(c, at) {        // c: {n, s, v, p, r}; at: time of the audio clock
    var r = buffer(c.n, c.s), t = ctx.currentTime, i; if (!r) return null; at = Math.max(t + 0.003, at);
    for (i = live.length - 1; i >= 0; i--) if (live[i].end < t) live.splice(i, 1);
    if (live.length >= MAX) { var q = live.shift(); fade(q, 0.03); }
    var s = ctx.createBufferSource(), g = ctx.createGain(), p = null, w = null; s.buffer = r.b; if (c.r && c.r !== 1) s.playbackRate.value = c.r; g.gain.value = c.v * over(); s.connect(g);
    if (c.p && ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = clamp(c.p, -1, 1); g.connect(p); } var o = p || g; o.connect(dry);
    if (wet._used && r.wet > 0.01) { w = ctx.createGain(); w.gain.value = r.wet * (c.w == null ? 1 : c.w); o.connect(w); w.connect(wet); }
    var L = { s: s, g: g, end: at + r.d / (c.r || 1), tag: c.tag }; s.onended = function () { try { s.disconnect(); g.disconnect(); if (p) p.disconnect(); if (w) w.disconnect(); } catch (e) { } };
    s.start(at); live.push(L); if (log.trace) log.trace.push({ n: c.n, s: r.state, t: at, v: c.v, p: c.p || 0, d: r.d, tag: c.tag }); return L;
  }
  function fade(L, sec) { var t = ctx.currentTime; try { L.g.gain.cancelScheduledValues(t); L.g.gain.setValueAtTime(L.g.gain.value, t); L.g.gain.linearRampToValueAtTime(0.0001, t + sec); L.s.stop(t + sec + 0.01); } catch (e) { } L.end = t + sec; }
  function killAll(sec, keep) { for (var i = live.length - 1; i >= 0; i--) if (!keep || live[i].tag !== keep) { fade(live[i], sec); live.splice(i, 1); } queue = keep ? queue.filter(function (q) { return q.tag === keep; }) : []; }

  var RE = /^(!?)([a-z]+)(?::([a-z0-9]+))?(?:@([ge]?)(-?[\d.]+)?)?(?:\*([\d.]+))?(?:<(-?[\d.]+))?(?:\^([\d.]+))?$/;
  var parsed = {};
  function parse(str) {
    if (parsed[str]) return parsed[str];
    return (parsed[str] = String(str || '').split(/\s+/).filter(Boolean).map(function (w) { var m = RE.exec(w); if (!m || !(G[m[2]] || CMD[m[2]])) return { bad: w }; return { n: m[2], s: m[3] || '', ref: m[4] || '', t: num(m[5], 0), v: num(m[6], 1), p: num(m[7], 0), r: num(m[8], 1) }; }));
  }
  // commands inside a cue: hush@0.5*1.2 = 1.2 s of silence · inner*0.8 = inner sound from here to the end of the shot · place*0.3 = the place at 30 % · outer = back
  var CMD = {
    hush: function (c, at) { hush(c.v, at - ctx.currentTime); },
    inner: function (c, at, d) { innerAt(true, c.v, at); queue.push({ t: at + num(d, 3), c: { n: 'outer' }, tag: 'always' }); },
    outer: function (c, at) { innerAt(false, 0, at); },
    place: function (c, at) { scenePlace.k = c.v; }
  };
  function put(str, base, tag, o) {              // base: time of the audio clock for t = 0
    parse(str).forEach(function (c) {
      if (c.bad) return; o = o || {}; var q = { n: c.n, s: c.s, v: clamp(c.v * num(o.v, 1), 0, 1.6), p: c.p, r: c.r, tag: tag };
      if (c.ref === 'g') gaps.push({ c: q, d: c.t, tag: tag }); else queue.push({ t: base + (c.ref === 'e' ? num(o.dur, 3) : 0) + c.t, c: q, tag: tag, d: Math.max(0.5, num(o.dur, 3) - c.t) });
    });
    pump();
  }
  function fire(q) { if (CMD[q.c.n]) CMD[q.c.n](q.c, q.t, q.d); else voice(q.c, q.t); }
  function pump() {
    if (!ctx) return; var t = ctx.currentTime, i, q, go = [];
    for (i = queue.length - 1; i >= 0; i--) if (queue[i].t <= t + 0.12) go.push(queue.splice(i, 1)[0]);
    go.sort(function (a, b) { return a.t - b.t; }); for (i = 0; i < go.length; i++) { q = go[i]; if (q.t < t - 0.4 && !CMD[q.c.n]) continue; try { fire(q); } catch (e) { log(e); } }
  }
  // the gap after a line: neither the voice nor the reading time is running
  var gaps = [];
  function talking() { var d = 1; try { d = num(RB.audio && RB.audio.duck, 1); } catch (e) { } return d < 0.9 || (cur && ctx.currentTime < cur.said); }
  function gapTick() { if (!gaps.length) return; if (talking()) { gapTick.t = 0; return; } var t = ctx.currentTime; gaps.forEach(function (g) { queue.push({ t: t + 0.02 + Math.max(0, g.d), c: g.c, tag: g.tag, d: 2 }); }); gaps = []; }

  function tick() {
    try {
      if (!ctx) return; if (!on()) { stop(); return; } if (ctx.state && ctx.state !== 'running') return;
      gapTick(); pump(); signTick(); innerTick();
      if (cur) { var A = RB.ambience; if (A && A.scene) A.scene({ set: cur.set, time: cur.time, weather: cur.weather, k: scenePlace.k, level: cur.n, frozen: cur.frozen, id: cur.id }, 0.05); }
      if (!cur && !queue.length && !gaps.length && !live.length && !signs.length && !inn.on && !ride) { root.clearInterval(timer); timer = null; }
    } catch (e) { log(e); }
  }
  function wake() { if (timer == null && root.setInterval && ctx) { timer = root.setInterval(tick, 50); if (timer && timer.unref) timer.unref(); } }
  function stop() { gaps = []; signs = []; if (ctx) killAll(0.02); innerAt(false, 0); queue = []; unhold(); }

  function play(name, o) {
    o = o || {}; if (!attach() || !G[name]) return false; wake(); var k = clamp(num(o.k, 1), 0, 1.5);
    queue.push({ t: ctx.currentTime + Math.max(0, num(o.at, 0)), c: { n: name, s: o.state || '', v: k * num(o.v, 1), p: num(o.pan, 0), r: num(o.rate, 1), tag: o.tag }, tag: o.tag }); pump(); return true;
  }

  // =================================================================== 4. silence and inner sound
  var scenePlace = { k: 1 };
  function hush(sec, inS) {            // the place goes away, then comes back. The music gets its own 'silence' from the stage (score / hit); here it is asked too
    if (!attach()) return false; sec = clamp(num(sec, 1), 0.2, 4); inS = Math.max(0, num(inS, 0));
    var S = RB.audio.score; try { if (S && S.on && S.hit) S.hit('silence', { at: inS, dur: sec }); } catch (e) { log(e); }
    scenePlace.k = 0; if (RB.ambience && RB.ambience.hush) RB.ambience.hush(sec + inS); queue.push({ t: ctx.currentTime + inS + sec, c: { n: 'place', v: 1 }, tag: 'always' }); wake(); return true;
  }
  var inn = { on: false, k: 0, next: 0, beat: 0 };
  function innerAt(onNow, k, at) {
    if (!!onNow === inn.on && inn.k === k) return; inn.on = !!onNow; inn.k = onNow ? clamp(num(k, 0.8), 0, 1) : 0; if (!ctx) return; inn.next = num(at, ctx.currentTime) + 0.25; inn.beat = 0;
    if (RB.ambience && RB.ambience.focus) RB.ambience.focus(1 - 0.75 * inn.k);
    try { if (RB.audio && RB.audio.muffle) RB.audio.muffle(inn.k, onNow ? 0.35 : 0.8); } catch (e) { log(e); }
  }
  function innerTick() {           // own heart and breath, close. 62 beats a minute, faster with k
    if (!inn.on) return; var t = ctx.currentTime, g = lerp(1.05, 0.62, inn.k); if (inn.next < t - 1) inn.next = t + 0.05;
    while (inn.next < t + 0.12) { voice({ n: 'heart', s: inn.k < 0.5 ? 'slow' : '', v: 0.35 + 0.45 * inn.k, p: 0, w: 0, tag: 'inner' }, inn.next); if (inn.beat++ % 3 === 0) voice({ n: 'breath', s: '', v: 0.6, p: 0, w: 0, tag: 'inner' }, inn.next + 0.3); inn.next += g; }
  }

  // =================================================================== 5. signs: every boss is heard before it is seen
  // [cue, gap at the start, gap at the end, where: 'ahead' | 'behind' | 'above' | 'round'], further voices join from the given strength on
  var SIGN = {
    boss_pescatore: { at: 'ahead', v: [[0, 'net', 2.6, 1.3], [0.3, 'creak:rope', 3, 2], [0.7, 'drop:splash', 2.2, 1.2]] },
    boss_rottame: { at: 'ahead', v: [[0, 'scale:one', 2.2, 0.8], [0.25, 'hook:chain', 3, 1.9], [0.7, 'engine:kick', 2.4, 1.4]] },
    boss_cavaliere: { at: 'ahead', v: [[0, 'steps:iron', 2.4, 1.7], [0.6, 'visor', 3, 1.8]] },
    boss_tempesta: { at: 'above', v: [[0, 'jingle', 3.4, 2.4], [0.2, 'gust:in', 3, 1.5], [0.6, 'mic:squeal', 3.5, 2]] },
    boss_gigante: { at: 'ahead', v: [[0, 'stone', 1.7, 0.6], [0.3, 'steps:giant', 2.6, 1.7], [0.75, 'stone:grind', 3, 2]] },
    boss_corsaro: { at: 'ahead', v: [[0, 'tin:one', 1.6, 0.5], [0.3, 'horn:far', 4.5, 3], [0.6, 'tin:many', 2.4, 1.5]] },
    boss_treno: { at: 'ahead', v: [[0, 'rail', 2.2, 1.5], [0.4, 'rail:joints', 3, 2.4], [0.8, 'rail:whistle', 3.4, 2.4]] },
    boss_elefante: { at: 'ahead', v: [[0, 'bones', 2.4, 1.2], [0.25, 'breath:huge', 3.6, 3], [0.7, 'steps:giant', 2.4, 1.7]] },
    boss_regina: { at: 'round', v: [[0, 'spore', 1.1, 0.16], [0.3, 'bubble:lake', 3, 2], [0.6, 'flake:grow', 2.4, 1.5]] },
    boss_gabbiere: { at: 'above', v: [[0, 'wings', 2.4, 1], [0.2, 'lever', 1.8, 0.7], [0.7, 'alarm:bell', 2.6, 1.6]] },
    boss_gladiatori: { at: 'above', v: [[0, 'engine:plane', 2.7, 2.1], [0.35, 'engine:planes', 2.8, 2.1]] },
    boss_ammiraglio: { at: 'ahead', v: [[0, 'fork:one', 1.8, 0.7], [0.25, 'glass:shiver', 2.6, 1.3], [0.5, 'heart:machine', 1.4, 0.8]] },
    boss_basilisco: { at: 'ahead', v: [[0, 'gear:key', 2.6, 1.9], [0.4, 'creak:springs', 2.4, 1.6], [0.75, 'fire:big', 2.6, 2]] },
    boss_nonna3000: { at: 'ahead', v: [[0, 'spoon:robot', 2.2, 1.5], [0.35, 'servo', 1.7, 0.7], [0.7, 'steam', 2.2, 1.4]] },
    boss_orologiaio: { at: 'round', v: [[0, 'tick:rev', 2.4, 1.1], [0.3, 'tick:two', 1.9, 0.75], [0.65, 'tick:all', 2.4, 1.9]] },
    boss_aaron: { at: 'behind', v: [[0, 'indicator', 1.6, 0.72], [0.45, 'squeak', 2.6, 1.2], [0.8, 'indicator', 1, 0.4]] },
    boss_francesco: { at: 'ahead', v: [[0, 'chalk', 2, 1], [0.45, 'paper:pencil', 2.2, 1.4], [0.85, 'schoolbell', 3, 2]] }
  };
  // big enemies: one quiet announcement 3–7 s ahead
  var ENEMY = { zeppelin: 'engine:far', twister: 'gust:low', nembo: 'thunder:far', motocarro: 'engine:far', ariete: 'drum:roll', catapulta: 'creak:rope', ballista: 'creak:rope', talpa: 'stone:ruts', ragno: 'creak', torretta: 'servo', automa: 'creak:spring', bombarda: 'gear:key', cavaliere: 'steps:iron', spora: 'spore:many', pipistrello: 'wings', gabbiano: 'wings', tesla: 'hum:neon', vespa: 'engine:far', cecchino: 'lever', robocameriere: 'servo:ok', cucu: 'creak:spring', paradosso: 'tick:rev', minatore: 'stone', drone: 'servo', arpionista: 'hook:chain', zattera: 'wave:lap', ram: 'steps:giant' };
  var signs = [];
  function sign(boss, k, o) {
    k = clamp(num(k, 0), 0, 1); var i, s = null; for (i = 0; i < signs.length; i++) if (signs[i].id === boss) s = signs[i];
    if (!SIGN[boss] || !(k > 0)) { signs = signs.filter(function (q) { return q.id !== boss; }); return false; }
    if (!attach()) return false; if (!s) { s = { id: boss, next: [], k: 0, side: 1 }; signs.push(s); } s.k = k; s.v = num(o && o.v, 1); s.seen = ctx.currentTime + num(o && o.hold, 0); wake(); signTick(); return true;
  }
  function signTick() {
    var t = ctx ? ctx.currentTime : 0; signs = signs.filter(function (s) { return t - s.seen < 4; });      // nobody asked any more: gone
    signs.forEach(function (s) {
      var S = SIGN[s.id]; S.v.forEach(function (q, i) {
        if (s.k < q[0] || (i === 0 && S.v.length > 2 && s.k > 0.97 && s.done)) return; if (s.next[i] == null) s.next[i] = t + 0.02 + i * 0.35; if (s.next[i] > t + 0.12) return;
        var c = parse(q[1])[0], pan = S.at === 'ahead' ? lerp(0.75, 0.15, s.k) : (S.at === 'behind' ? lerp(-0.85, -0.3, s.k) : (S.at === 'round' ? (s.side = -s.side) * lerp(0.9, 0.5, s.k) : 0.5 * Math.sin(t * 0.7)));
        voice({ n: c.n, s: c.s, v: s.v * (0.22 + 0.68 * s.k) * (i ? 0.85 : 1), p: pan, r: 1, w: 1.6 - s.k, tag: 'sign' }, Math.max(t + 0.01, s.next[i])); s.next[i] = Math.max(t, s.next[i]) + lerp(q[2], q[3], s.k);
      });
    });
  }
  // =================================================================== 6. bridges: the sound that crosses the cut (joins of w4/story-room/LINKS.md, same ids). Times from the cut
  var ORDER = ('sliema valletta st_julians mdina st_pauls_bay mosta golden_bay mellieha anchor_bay ta_qali rabat buskett dingli hagar_qim birgu marsa blue_grotto marsaxlokk delimara hal_far cirkewwa comino chambray ramla ggantija marsalforn victoria xlendi dwejra grand_harbour ' +
    'lascaris ferrovia_floriana rifugi_mosta rifugi_birgu galleria_mdina ghar_dalam grotta_blu catacombe_rabat ghar_hasan ghar_dalam_fondo tarxien ipogeo_superiore sala_oracolo sancta_sanctorum ruggine_madre bastioni_volanti mdina_sospesa finestra_azzurra gru_del_porto nido_gabbiere ' +
    'fronte_temporale pioggia_ta_qali occhio_ciclone hal_far_cielo cielo_1940 arca_ponte arca_torrette arca_motori arca_hangar cuore_arca sant_elmo_1565 accampamento_marsa birgu_1565 catena_porto torre_assedio sliema_3000 autostrada_magnetica serra_robot gozo_cupola cucina_3000 due_orologi sala_ingranaggi clessidra ora_zero cuore_tempo').split(' ');
  var J = {     // from: [to, id in LINKS.md, cue]
    prologue: ['ch1', 'wheel_ticks', 'wheel:stop@-1.3 paper:pencil@.15*.8'], ch1: ['sliema', 'phone_line', 'engine:die@-1.6*.6 phone:line@.1*.7'], sliema: ['valletta', 'noon_gun', 'horn:ship@-.9*.7<-.5 petard@.02<.4 gull:stops@.5<-.3'],
    valletta: ['st_julians', 'far_music', 'gull@-1*.6<-.6 trumpet:fair@-.2*.28<.6'], st_julians: ['mdina', 'hush', 'coin:spin@-1.5 hush@.05*1.2'], mdina: ['st_pauls_bay', 'waves', 'crowd:stops@-1.3*.5<-.6 wave@-.6'],
    st_pauls_bay: ['boss_pescatore_intro', 'net_whirl', 'net@-.8<.5'], boss_pescatore_intro: ['boss_pescatore_defeat', 'horn_water', 'horn:broken@-1.1*.7 wave:lap@.1 drop@1*.7'], boss_pescatore_defeat: ['mosta', 'one_tick', 'wave:lap@-1*.6 tick:one@.25'],
    mosta: ['golden_bay', 'tick_wave', 'tick:two@-1.1 wave:small@.02 wave:small@1.12*.8'], golden_bay: ['mellieha', 'midnight_horn', 'lock@-.6 horn:far@.15*.7<-.7'], mellieha: ['anchor_bay', 'megaphone', 'gust@-1*.7 mic:horn@-.1*.8<.3'],
    anchor_bay: ['ta_qali', 'wood_iron', 'lock:door@-.4*.7 tin:one@.06<.4'], ta_qali: ['boss_rottame_intro', 'scales_far', 'hook:chain@-1.1*.6<.5 scale:one@-.2<.6 engine:far@.1*.5'], boss_rottame_intro: ['boss_rottame_defeat', 'scales', 'scale@-1 scale:fall@.02'],
    boss_rottame_defeat: ['ch2', 'paper', 'sand@-1*.6 paper@.05'], ch2: ['rabat', 'stone_echo', 'radio:on@-.8*.5 stone:echo@-.1'], rabat: ['buskett', 'cicadas', 'stone:echo@-1.2*.6 cicada@-.3'], buskett: ['dingli', 'gust', 'crowd:shout@-1*.6<-.4 gust:in@-.4<.4'],
    dingli: ['hagar_qim', 'radio_crackle', 'gust@-1.2*.7<.5 radio:static@-.1<-.3'], hagar_qim: ['birgu', 'trumpet', 'gust:cut@-1.1 lock:door@-.02 trumpet@.35*.7<.5'], birgu: ['boss_cavaliere_intro', 'iron_steps', 'steps:iron@-1<.7'],
    boss_cavaliere_intro: ['boss_cavaliere_defeat', 'visor', 'visor:one@-.35 visor:one@.02*.7'], boss_cavaliere_defeat: ['marsa', 'oil_drip', 'creak@-1.1*.6 drop:oil@.05'], marsa: ['blue_grotto', 'under_arches', 'engine:far@-1.4*.6<.6 drop:three@.05'],
    blue_grotto: ['marsaxlokk', 'market', 'crowd@-1.1*.7<-.3 crowd@-.1*.9<.4 coin@.6*.5'], marsaxlokk: ['delimara', 'lens_turns', 'crowd:stops@-1.3*.5 lens@-.2*.9<.4'], delimara: ['hal_far', 'jingle', 'lens@-1.4*.7 jingle@-.05<-.4'], hal_far: ['boss_tempesta_intro', 'mic_on', 'hush@-1.1*1 mic@-.05'],
    boss_tempesta_intro: ['boss_tempesta_defeat', 'wind_stops', 'gust:cut@-1.1'], boss_tempesta_defeat: ['ch3', 'sea_night', 'wave@-.6*.8'], ch3: ['cirkewwa', 'rain_tin', 'rain:tin@-.7'], cirkewwa: ['comino', 'breath_held', 'breath:held@-.75 drop:big@.05'],
    comino: ['chambray', 'polite_cough', 'breath:out@-1.3*.7 cough@-.1<.5'], chambray: ['ramla', 'dead_air', 'radio:dead@-.9 wave:small@.5*.6'], ramla: ['ggantija', 'late_steps', 'steps:giant@-1.4*.6<.7 steps:giant@.1*.8<.5'], ggantija: ['boss_gigante_intro', 'chewing_stops', 'chew:stops@-1.1<.4'],
    boss_gigante_intro: ['boss_gigante_defeat', 'stone_birds', 'stone:grind@-1.9*.8 bird@.15'], boss_gigante_defeat: ['marsalforn', 'loud_ciao', 'stone:echo@-1.1*.5 wave:small@.1*.6'], marsalforn: ['victoria', 'chalk', 'steps:sand@-1.1 chalk@-.05'],
    victoria: ['xlendi', 'radio_empty', 'paper:stop@-.9 radio:dead@.05*.8'], xlendi: ['dwejra', 'only_water', 'wave:lap@-1.2*.9<-.3 wave:lap@.05*1<.3'], dwejra: ['grand_harbour', 'boom_feast', 'thunder@-.7*1 petard@.1*.9<.4 petard:three@.7*.7<-.4'], grand_harbour: ['boss_corsaro_intro', 'band_stops', 'bell:peal@-1.3*.5<-.5 horn@.1*.8<.4'],
    boss_corsaro_intro: ['boss_corsaro_defeat', 'small_bell', 'horn:broken@-1.2 bell:small@.1'], boss_corsaro_defeat: ['ending', 'two_breaths', 'wave:lap@-1*.6 breath:two@-.3'], ending: ['crollo', 'quay_creak', 'crowd:cheer@-2.1*.6 hush@-.4*.8 creak:quay@.4'], crollo: ['ch4', 'pencil_bubble', 'bubble@-.9 paper:pencil@.05'],
    ch4: ['lascaris', 'old_ring', 'phone:far@-.7*.7<-.4'], lascaris: ['ferrovia_floriana', 'whistle_one', 'phone:cut@-1.2*.7 drop:three@.2*.6 whistle@.5<.5'], ferrovia_floriana: ['rifugi_mosta', 'whistle_two', 'whistle:back@-.9*.7<.6 whistle:sniff@.05<.4'],
    rifugi_mosta: ['rifugi_birgu', 'held_breath', 'breath:in@-.8*.9 breath:out@.25*.9<.4'], rifugi_birgu: ['galleria_mdina', 'tunnel_wind', 'breath:out@-1 gust:low@-.1*.8'], galleria_mdina: ['boss_treno_intro', 'rail_hum', 'rail@-.9<.4'], boss_treno_intro: ['boss_treno_defeat', 'long_whistle', 'rail:whistle@-2.3*.8 steam@.05*.8'],
    boss_treno_defeat: ['ch5', 'rail_joints', 'rail:joints@-1.6'], ch5: ['ghar_dalam', 'no_no', 'spoon:one@-.4*.6 phone:crackle@.05*.7'], ghar_dalam: ['grotta_blu', 'clear_drop', 'creak:door@-1.2 drop@.15'], grotta_blu: ['catacombe_rabat', 'whisper', 'drop:three@-1.7*.6 phone:breath@.05*.5<-.7'],
    catacombe_rabat: ['ghar_hasan', 'surf', 'paper:tear@-.7*.8 wave@-.2'], ghar_hasan: ['ghar_dalam_fondo', 'nobody_breathes', 'stone:fall@-1.8 hush@.1*1 breath:held@.5'], ghar_dalam_fondo: ['boss_elefante_intro', 'echo_eaten', 'stone:echo@-.7*.7 breath:huge@.3*.6<.5'],
    boss_elefante_intro: ['boss_elefante_defeat', 'tiny_sound', 'trunk@-1.1 trunk:tiny@.25*.7'], boss_elefante_defeat: ['ch6', 'bones_pencil', 'bones:settle@-1.6*.8 paper:pencil@.05'], ch6: ['tarxien', 'stone_hum', 'hum@-.8*.6 hum:stone@-.05'], tarxien: ['ipogeo_superiore', 'one_drop', 'drop@-.6*1.2 stone:echo@-.1*.9 drop@.8*1.2<.4'],
    ipogeo_superiore: ['sala_oracolo', 'echo_first', 'stone:echo@-.5*.7<-.6 steps@.9*.5'], sala_oracolo: ['sancta_sanctorum', 'practising', 'steps:late@-1.1*1.1 hum:stone@.1*.5'], sancta_sanctorum: ['ruggine_madre', 'stone_slides', 'stone:slide@-.7*.9 bubble:lake@-.05*.9'],
    ruggine_madre: ['boss_regina_intro', 'breath_in', 'breath:in@-.85 breath:in@-.8*.8<-.7^.8 breath:in@-.82*.8<.7^1.2'], boss_regina_intro: ['boss_regina_defeat', 'no_voice', 'breath:in@-1*1 hush@.02*1.1'], boss_regina_defeat: ['finale2', 'words_fade', 'flake:many@-1.6*.8 leaves:one@.2*.7'],
    finale2: ['eruzione', 'heartbeat_deep', 'hush@-.9*1 heart:deep@.35'], eruzione: ['ch7', 'paper_wind', 'gust@-1 paper@.05*.8<.4'], ch7: ['bastioni_volanti', 'peg_wind', 'lock:peg@-.2 gust:in@-.05'], bastioni_volanti: ['mdina_sospesa', 'bells_alone', 'bell:peal@-1*.6<.4'],
    mdina_sospesa: ['finestra_azzurra', 'wind_turns', 'gull@-1*.7 gust:in@-.2<-.5'], finestra_azzurra: ['gru_del_porto', 'chains', 'paper:plane@-1.1 hook@-.2'], gru_del_porto: ['nido_gabbiere', 'two_clicks', 'lock:peg@-.4 lever@.05'], nido_gabbiere: ['boss_gabbiere_intro', 'reporting', 'lever@-.5 wings@-.1<.6'],
    boss_gabbiere_intro: ['boss_gabbiere_defeat', 'alarm_off', 'alarm:off@-.7 hush@.02*.9'], boss_gabbiere_defeat: ['ch8', 'three_notes', 'lens:flash@-1.6*.8 thunder:far@.3*.8'], ch8: ['fronte_temporale', 'weather_jingle', 'jingle@-.7'], fronte_temporale: ['pioggia_ta_qali', 'rain_noise', 'radio:static@-1 rain@-.25'],
    pioggia_ta_qali: ['occhio_ciclone', 'rain_off', 'rain:off@-.7 hush@.02*1.2'], occhio_ciclone: ['hal_far_cielo', 'cable_hum', 'glass@-.7*.7 hum@-.1'], hal_far_cielo: ['cielo_1940', 'old_engine', 'phone:cut@-1.2*.6 engine:plane@-.2*.6<-.8'], cielo_1940: ['boss_gladiatori_intro', 'three_engines', 'engine:planes@-.8<.5'],
    boss_gladiatori_intro: ['boss_gladiatori_defeat', 'wires', 'engine:planes@-2.4*.9 gust@.05*.6'], boss_gladiatori_defeat: ['ch9', 'engines_pencil', 'engine:far@-1.4*.5<.8 paper:pencil@.05'], ch9: ['arca_ponte', 'velvet', 'radio:off@-.12 jingle:lift@.05*.5'], arca_ponte: ['arca_torrette', 'needle', 'fork@-.9 lock:peg@.1*.6'],
    arca_torrette: ['arca_motori', 'one_shot', 'petard@-.2 hush@.3*1.3'], arca_motori: ['arca_hangar', 'slow_ticks', 'wheel:stop@-1.4 wheel:last@.6*.7'], arca_hangar: ['cuore_arca', 'heart_beats', 'heart:machine@-1.7*.7 heart:machine@-.2*1'], cuore_arca: ['boss_ammiraglio_intro', 'chairs_beat', 'heart:machine@-.8 creak:chair@-.75*.5 heart:machine@.1 creak:chair@.15*.6'],
    boss_ammiraglio_intro: ['boss_ammiraglio_defeat', 'glass', 'glass:shiver@-.6 plate:break@.02*.9'], boss_ammiraglio_defeat: ['finale3', 'heart_slow', 'heart:machine@-1.1*.8 heart:slow@.3*.6'], finale3: ['frattura', 'feast_far', 'trumpet:fair@-2*.35<.6 wave:lap@.1 hush@1*.9'], frattura: ['ch10', 'tin_drum', 'gust@-1*.7 drum:tin@.05*.8'],
    ch10: ['sant_elmo_1565', 'drum_roll', 'drum:roll@-.6'], sant_elmo_1565: ['accampamento_marsa', 'springs', 'creak:spring@-.6 creak:springs@.05'], accampamento_marsa: ['birgu_1565', 'fire', 'drum:alarm@-1.4*.8 paper:tear@-.1 fire:big@.05'], birgu_1565: ['catena_porto', 'only_water', 'wave:lap@-1.2*.8 wave:lap@.1*.9'],
    catena_porto: ['torre_assedio', 'voice_above', 'creak:spring@-.7 tick:one@.3*.8<.5'], torre_assedio: ['boss_basilisco_intro', 'great_key', 'gear:key@-1.1<.5'], boss_basilisco_intro: ['boss_basilisco_defeat', 'clack_out', 'gear:stop@-.9'], boss_basilisco_defeat: ['ch11', 'lift_jingle', 'lock:door@-.3 jingle:lift@.15'],
    ch11: ['sliema_3000', 'welcome', 'jingle:shop@-.2*.8 hum:neon@.05'], sliema_3000: ['autostrada_magnetica', 'even_hum', 'alarm@-1.4*.7 hum:even@-.1'], autostrada_magnetica: ['serra_robot', 'soft_talk', 'hum:even@-2.3*.7 leaves:one@.15*.6 servo@.7*.4'], serra_robot: ['gozo_cupola', 'rain_glass', 'seed@-.5 rain:glass@.05'],
    gozo_cupola: ['cucina_3000', 'steam_hiss', 'tick:two@-1 steam@.05'], cucina_3000: ['boss_nonna3000_intro', 'data_ok', 'servo:ok@-.1'], boss_nonna3000_intro: ['boss_nonna3000_defeat', 'spoon_falls', 'servo:ok@-.6*.6 keys:fall@.02'], boss_nonna3000_defeat: ['ch12', 'taste_tick', 'gulp@-1.1 hush@-.6*1.1 tick:one@.6'],
    ch12: ['due_orologi', 'kitchen_missing', 'spoon:broken@-1.2 hush@-.3*1.4'], due_orologi: ['sala_ingranaggi', 'tick_inside', 'tick:one@-1.1*.8 tick:one@-.55*.9 tick:big@.02'], sala_ingranaggi: ['clessidra', 'trickle', 'gear:stop@-1.6*.8 sand@-.6*.8 sand@.5*.9<.3'], clessidra: ['ora_zero', 'no_sound', 'radio:weak@-1.5*.8 radio:off@-.05*.4 hush@.02*1.6'],
    ora_zero: ['cuore_tempo', 'deep_beat', 'heart:deep@-1.3*.7 heart:deep@-.1*1 heart:deep@1*1'], cuore_tempo: ['boss_orologiaio_intro', 'all_clocks', 'tick:all@-.3'], boss_orologiaio_intro: ['boss_orologiaio_defeat', 'ticks_none', 'tick:none@-1.5 hush@.02*1'], boss_orologiaio_defeat: ['finale4', 'thirteenth', 'bell:great@-3 hush@-.6*1.8 spoon:dong@1.4']
  };
  var INTO = {}; (function () { for (var k in J) INTO[J[k][0]] = k; })();

  // =================================================================== 7. cues by scene, matched by WHAT HAPPENS, not by number, so that they survive changes of the text
  // f first · e last · i:prop an insert of it · p:prop anywhere · r:who a silent reaction · l:words said (Italian) · s:set · x:colossus · t:type · c a choice · & = both · #2 = the second time
  var C = {
    sliema: [['f', 'wave@.6*.5<.5 gull@1.5*.5<-.6'], ['n1', 'gull:one@g*.4<.6'], ['n2', 'wheel:stop@.05*.5 spoon@g*.45<.4'], ['n3', 'creak:chair@g*.5<.4'], ['n4', 'plate@.1*.7<-.3 spoon@g*.6'], ['n5', 'plate:slide@g*.6'], ['n6', 'horn:ship@g*.35<.7'], ['n8', 'wheel:start@.1*.45 gust@g*.4'], ['n9', 'spoon:theme@g*.7']],
    valletta: [['f', 'bell@.7*.5<.5 crowd@1.6*.35<-.5'], ['n1', 'steps@g*.4<.6'], ['n3', 'paper@g*.35<.5'], ['n4', 'wheel:stop@.05*.6 stone:echo@g*.5'], ['n5', 'paper@.1*.7 paper:fold@g*.7'], ['n6', 'creak:door@.05*.7 stone:echo@g*.3'], ['n7', 'paper@.1*.6'], ['n8', 'gust:low@.2*.5 trumpet:fair@g*.3<.7']],
    st_julians: [['f', 'gust:low@.3*.6 bird@2.2*.25<.7'], ['n1', 'horn:far@g*.4<.7'], ['n2', 'wheel:stop@.05*.7 tin:one@g*.4'], ['n3', 'coin@g*.6'], ['n4', 'coin:one@g*.6'], ['n5', 'coin:one@g*.6 coin:one@g.35*.6 coin:one@g.7*.7'], ['n8', 'engine:far@.2*.8<.6 horn:far@g*.5<.7'], ['n9', 'coin:spin@.1*.8 hush@g*1']],
    mdina: [['f', 'bell:far@.7*.6<.5 gust:low@1.6*.4'], ['n1', 'steps:far@g*.3<.6'], ['n2', 'lock@.1*.6<.4'], ['n3', 'engine:far@.2*.9<.5'], ['n4', 'bell:small@g*.3'], ['n5', 'coin:one@g*.7 coin:one@g.3*.5'], ['n7', 'steps:sand@g*.4'], ['n8', 'gust:low@.2*.6 wave:lap@g*.4<.7']],
    st_pauls_bay: [['f', 'creak:quay@.8*.6<.4 wave@2*.5<-.5'], ['n1', 'steps:sand@.2*.4 wave:lap@g*.5'], ['n2', 'creak:rope@g*.6<.5'], ['n3', 'stone@g*.35'], ['n5', 'creak@g*.6'], ['n6', 'wave:small@g*.5'], ['n7', 'net@g*.5<.6'], ['e', 'engine:kick@g*.7<.4']],
    mosta: [['f', 'gust:low@.5*.4 tick:two@2*.4<.5'], ['n1', 'paper:tear@g*.2<.6'], ['n2', 'stone:echo@g*.5 hush@g.6*.8'], ['n3', 'spoon@g*.4<-.5'], ['n4', 'tin:one@g*.4<.7'], ['n5', 'tin:fall@.05*.7<.5'], ['n6', 'radio:off@g*.4'], ['n7', 'engine:far@.1*1<.5'], ['n8', 'tick@g*.6']],
    golden_bay: [['f', 'gust:low@.3*.4 wave@1.4*.6<.5'], ['n1', 'wave:small@g*.5'], ['n2', 'paper:fold@.1*.5 wave:small@g*.5'], ['n3', 'gull:one@g*.4<.6'], ['n4', 'hush@g*1.1'], ['n5', 'wave@.2*.6 gull:one@1.9*.3<.7'], ['n6', 'wave:lap@g*.5'], ['n8', 'wave:small@g*.5<-.4'], ['n9', 'radio@.05*.6'], ['e', 'gust@g*.5']],
    mellieha: [['f', 'bird@.9*.5<.5 wave@1.7*.3<-.6'], ['n1', 'spoon@g*.5<.4'], ['n2', 'drop@g*.6 drop@g.4*.4'], ['n3', 'plate@.1*.6 creak:chair@g*.5'], ['n4', 'creak:door@.02*.6<.6'], ['n5', 'spoon:one@g*.5'], ['n6', 'keys@g*.6'], ['n7', 'gust@.2*.6 wheel@1.2*.3'], ['n8', 'petard:far@.3*.6<.6 gust:low@g*.5'], ['n9', 'wheel:start@g*.4']],
    anchor_bay: [['f', 'wave:small@.4*.5 fire@1.2*.4<.6'], ['n1', 'creak:door@g*.5<.6'], ['n2', 'steps@g*.4<.6'], ['n3', 'steps:run@g*.6<.5'], ['n4', 'wheel:start@g*.6'], ['n5', 'engine:planes@.05*.6<-.5'], ['n6', 'gust:in@.05*.8'], ['n7', 'creak@.5*.5<.5 engine:kick@g*.7<-.5'], ['n8', 'breath:held@.05*.7 heart@.7*.6 wheel@1*.5'], ['n9', 'tin:fall@.1*.6<.4'], ['n10', 'stone:slide@g*.4']],
    ta_qali: [['f', 'scale@.8*.5<.5 tin:many@2*.4<-.4'], ['n1', 'hook:chain@g*.5<.5'], ['n2', 'tin:one@g*.5'], ['n3', 'scale:one@g*.5<.4'], ['n4', 'wheel:card@.1*.7 hush@g*.9'], ['n5', 'tin@g*.5<.6'], ['n6', 'wheel@g*.5'], ['n7', 'tin:motif@g*.6<.4'], ['e', 'hook:swing@g*.8<.5']],
    rabat: [['f', 'drop@.9*.6<.5 stone:echo@2.2*.4<-.5'], ['n1', 'wheel@g*.35'], ['n2', 'drop:three@g*.5<.6'], ['n3', 'stone:echo@g*.5'], ['n4', 'match@.1*.6 plate@g*.4'], ['n5', 'drop@g*.5'], ['n6', 'drop@g*.4<-.6'], ['n7', 'gust@g*.5<.6 bird@g.8*.3<.7'], ['n8', 'plate@g*.6']],
    buskett: [['f', 'cicada@.3*.6<-.6 bird@1.8*.5<.6'], ['n1', 'leaves@g*.7<-.4'], ['n2', 'spoon@g*.6<.5'], ['n3', 'plate@g*.5<-.3'], ['n4', 'spoon@g*.6<-.5 spoon@g.5*.6<.5'], ['n5', 'cicada:stops@g*.7<-.5 hush@g.5*.8'], ['n6', 'drop:splash@.5*.5'], ['n7', 'engine:far@.1*.7<.5'], ['n8', 'steps:run@g*.4'], ['e', 'wheel:start@.1*.5 gust@g*.5']],
    dingli: [['f', 'gust@.4*.7<-.6 stone:fall@2.4*.5<.5'], ['n1', 'stone:fall@g*.5<.4'], ['n2', 'gust:in@g*.8<.4 wings:one@g.9*.4<.7'], ['n3', 'gust:low@g*.4'], ['n4', 'paper:fold@g*.3'], ['n5', 'leaves@.6*.6<.3 match@g*.5'], ['n6', 'wheel:tic@g*.6'], ['n7', 'wings:one@.1*.7<.3 wings:one@.6*.5<.6 gust@g*.5<.6'], ['n8', 'wheel:start@g*.6']],
    hagar_qim: [['f', 'gust:low@.6*.5 stone:echo@2.2*.4'], ['n1', 'paper@g*.4'], ['n2', 'steps:sand@.1*.5<.5'], ['n3', 'hum:stone@g*.4'], ['n4', 'hook:chain@.6*.8<-.4 creak:quay@1.6*.6<.5'], ['n5', 'gust:low@g*.4'], ['n6', 'steps@g*.3'], ['n7', 'sand@g*.3'], ['e', 'horn:ship@g*.4<.7']],
    birgu: [['f', 'bell:far@.7*.5<-.5 gust:low@1.8*.4'], ['n1', 'lock@.4*.6'], ['n2', 'steps:iron@g*.4<.5'], ['n3', 'plate@g*.6<.4'], ['n4', 'coin:one@g*.3 coin:one@g.3*.3'], ['n5', 'spoon@.6*.6<-.2 plate@1.5*.5<.2'], ['n6', 'plate@g*.6'], ['n7', 'plate:slide@g*.5'], ['e', 'visor@g*.8<.4']],
    marsa: [['f', 'creak:quay@.8*.7<.4 hook:chain@2*.5<-.5'], ['n1', 'tin:many@g*.4<.6'], ['n2', 'drop:oil@g*.6'], ['n3', 'tin:one@g*.6<.5'], ['n4', 'steps@g*.5<.6 hush@g.5*.8'], ['n5', 'breath:held@g*.6'], ['n6', 'tin:fall@.3*.6'], ['n7', 'wheel:start@.05*.8 sand:dig@.2*.6'], ['n8', 'engine:planes@.1*.7<-.6'], ['n9', 'engine:far@.4*.6<-.8']],
    blue_grotto: [['f', 'wave@.5*.7<.5 gull:one@2*.4<-.5'], ['n1', 'wave:lap@g*.6'], ['n2', 'creak:rope@.1*.7'], ['n3', 'drop@.5*.7<.5 drop:three@1.6*.6<-.4 wave:lap@2.3*.4'], ['n4', 'creak:rope@.1*.6 hum@g*.4'], ['n5', 'lock:peg@g*.5 hush@g.2*1'], ['n6', 'wave:small@g*.4'], ['e', 'engine:kick@.1*.4<-.4 wave@g*.5']],
    marsaxlokk: [['f', 'gull@.5*.6<.5 wave:small@1.6*.5<-.4 crowd@2*.3'], ['n1', 'coin@g*.5<.5'], ['n2', 'paper@g*.5'], ['n3', 'steps:run@g*.6<.6'], ['n4', 'tin:motif@.05*.6<.4 steps:run@.2*.6'], ['n5', 'tin@g*.5<.6'], ['n6', 'drop:splash@g*.6'], ['n7', 'chew@g*.6<.4'], ['e', 'gust:low@.3*.6']],
    delimara: [['f', 'wave@.6*.6<-.5 gust:low@1.8*.6'], ['n1', 'wheel@g*.3'], ['n2', 'match@g*.5'], ['n3', 'horn:ship@.6*.6<-.5 creak:quay@g*.5'], ['n4', 'lock:peg@g*.4'], ['n5', 'gust@g*.6<.5'], ['n7', 'hum:up@g*.5<.7']],
    hal_far: [['f', 'storm:wall@.1*.9'], ['n1', 'gust:in@g*.7<-.5'], ['n2', 'gust:cut@g*.7'], ['n3', 'jingle@.1*.4'], ['n4', 'hush@g*.8'], ['n5', 'thunder@g*.8'], ['n6', 'visor:one@.05*.8'], ['n7', 'storm:wall@.05*.8 gust:in@g*.8']],
    // 21: the memory: the ticket turns in the spokes, the rain stops, and the horn of that night is heard from inside
    cirkewwa: [['f', 'horn:ship@.5*.8<.4 wave@2.2*.5'], ['n1', 'rain@g*.4'], ['n2', 'paper@g*.4<.4'], ['n3', 'wheel:card@.1*.6 wave:lap@g*.4'], ['n4', 'creak:quay@.8*.7 horn:broken@g*.7'], ['n5', 'wave:lap@g*.5<.5'], ['n6', 'engine:kick@.02*.6'], ['n7', 'gust:cut@.05*.7 hush@g*.7']],
    comino: [['f', 'wave:small@.4*.6<-.4 gull@1.8*.4<.6'], ['n1', 'wave:small@g*.5'], ['n2', 'spoon@g*.4<-.4'], ['n3', 'paper:fold@.1*.6'], ['n4', 'phone:line@g*.4 phone:cut@g.9*.5'], ['n5', 'wave@g*.4'], ['n6', 'breath@g*.5'], ['n7', 'horn:ship@g*.5<.6']],
    // 23: Ġużè switches off. From here to 28 there is no crackle and no match anywhere
    chambray: [['f', 'gust:low@.4*.5 trumpet@1.8*.35<.6'], ['n1', 'steps:iron@g*.5<.4'], ['n2', 'visor:one@g*.6'], ['n3', 'steps:far@g*.5<.6'], ['n4', 'wings:one@g*.5'], ['n5', 'heart@.3*.7 heart@1.2*.7'], ['n6', 'steps:giant@g*.3<.7'], ['n7', 'drop@.3*.6<.5 stone:echo@g*.4']],
    ramla: [['f', 'gust:low@.3*.6 sand@1.4*.6'], ['n1', 'sand:dig@g*.4'], ['n2', 'paper@g*.3'], ['n3', 'steps:giant@g*.4<.7'], ['n4', 'storm:wall@.05*1 wings@1.2*.5<.5'], ['n5', 'storm:grit@.02*.8 heart@.3*.6'], ['n6', 'gust:in@g*.8<-.6'], ['n7', 'storm:wall@.05*1.1 storm:grit@1.4*.6<.5 heart:deep@1.2*.8 heart:deep@2.4*.9']],
    ggantija: [['f', 'gust:low@.5*.4 steps:giant@2*.4<.6'], ['n1', 'stone:echo@g*.5'], ['n2', 'steps:giant@.02*.9 stone:fall@g*.6'], ['n3', 'stone@g*.3'], ['n4', 'breath:huge@g*.6'], ['n5', 'stone:slide@g*.4'], ['n6', 'steps:giant@g*.6'], ['n7', 'steps:giant@.5*.5<.3 heart@g*.7']],
    marsalforn: [['f', 'wave:small@.5*.6 bird@1.8*.3<.6'], ['n1', 'wheel@g*.35'], ['n2', 'creak:quay@.4*.7 drop@1.7*.5<.5'], ['n3', 'tin:one@g*.5<.5'], ['n4', 'paper@.1*.7 paper@g*.5'], ['n5', 'steps@g*.5<.5'], ['n6', 'paper:fold@g*.4'], ['n7', 'creak@g*.5'], ['n8', 'gust@.3*.5 bell:far@1.3*.5<.5']],
    victoria: [['f', 'bell:far@.5*.7<.4 gust:low@1.8*.4'], ['n1', 'creak@g*.4 stone:echo@g.4*.3'], ['n2', 'paper@.1*.5'], ['n3', 'paper@.1*.6'], ['n4', 'tick:one@g*.6 hush@g.3*1.4'], ['n5', 'creak:quay@.6*.8 horn:broken@1.9*.8'], ['n6', 'bell:small@g*.4<.5'], ['e', 'gust@g*.4']],
    // 28, key episode: five times nothing where his crackle should be; then crackle AND match, and this time it catches
    xlendi: [['f', 'wave@.5*.5<.4 gust:low@1.4*.5'], ['n1', 'keys@g*.5<.4'], ['n2', 'creak@g*.3'], ['n3', 'wave:lap@g*.4'], ['n4', 'horn:broken@.6*.8<-.3 radio:weak@g*.8<.4'], ['n5', 'radio:off@g*.8'], ['n6', 'wave:small@g*.5'], ['n7', 'horn:ship@.8*.4<.6 engine:far@g*.5'], ['n8', 'match@.1*.5 wheel:start@g*.5']],
    dwejra: [['f', 'thunder:far@.8*.6<.5 horn:far@2.2*.5<.6'], ['n1', 'hook:chain@g*.4<.6'], ['n2', 'paper@g*.4'], ['n3', 'gear:turn@.8*.8'], ['n4', 'horn:far@g*.5<.6'], ['n5', 'wave:lap@g*.6'], ['n6', 'storm:wall@.05*.9'], ['n7', 'gust:in@.05*.8 storm:grit@.3*.6'], ['e', 'storm:out@.02*.5 wave:lap@.3*.7 drop@1.7*.4']],
    // 30: everybody makes noise at the same time; the bicycle bell is the only quiet thing, and it is the one that counts
    grand_harbour: [['f', 'petard:three@.3*.7<-.5 crowd:cheer@1.6*.35<.6'], ['n1', 'hook:chain@g*.7<-.3'], ['n2', 'steps:iron@g*.6<.3'], ['n3', 'wave:lap@g*.5'], ['n4', 'wave:lap@g*.35 hush@g.4*.9'], ['n5', 'petard@g*.7<.5'], ['n6', 'visor:one@g*.3'], ['e', 'rain@.2*.5 heart@1*.7 engine:kick@2*.4']],

    lascaris: [['f', 'drop@.5*.5<.6 phone@1.3*.6<.4'], ['n1', 'radio@g*.4'], ['n2', 'wheel@g*.4'], ['n3', 'phone:line@.05*.6 phone:crackle@g*.5'], ['n4', 'phone:cut@.05*.8 hush@g*.8'], ['n5', 'steps@g*.3<.6'], ['n6', 'flake:many@.6*.7<.4 flake:grow@g*.6<-.4'], ['n7', 'breath:in@g*.5'], ['n8', 'gust:low@g*.5<.6'], ['e', 'wheel:start@.1*.5 stone:echo@1.4*.5<.5']],
    ferrovia_floriana: [['f', 'drop@.8*.6<-.5 stone:echo@2*.5<.5'], ['n1', 'flake@g*.5<.4'], ['n2', 'wheel:stop@.05*.6 creak@g*.5<.5'], ['n3', 'whistle@g*.3<.6'], ['n4', 'steam@.1*.7<-.4 whistle:theme@.8*.6 rail:joints@1.2*.5<.4'], ['n5', 'breath@g*.4'], ['n6', 'creak@g*.7<.4'], ['n7', 'wheel:start@g*.5'], ['e', 'rail@.2*.6 drop@1.7*.4<.5']],
    rifugi_mosta: [['f', 'drop@.6*.6<.5 stone:echo@1.9*.4<-.6'], ['n1', 'creak:bench@g*.4<.5'], ['n2', 'steps:run@g*.4<.7'], ['n3', 'sand:dig@g*.6<.4'], ['n4', 'tin:one@g*.5<.4'], ['n5', 'breath@g*.3'], ['n6', 'stone:slide@.7*.6<.5 sand:dig@g*.6'], ['n7', 'stone:echo@g*.6<-.5'], ['e', 'wheel@.1*.4 drop@1.8*.5<.6']],
    rifugi_birgu: [['f', 'match@.4*.5<.5 breath@1.7*.4<-.4'], ['n1', 'breath@g*.3<.5'], ['n2', 'flake@g*.5<-.4'], ['n3', 'steps@.1*.5<.5 plate@g*.4<.4'], ['n4', 'hush@g*.9'], ['n5', 'lock:peg@g*.3'], ['n6', 'plate@g*.4'], ['n7', 'wheel:card@.1*.6 rail@g*.5']],
    galleria_mdina: [['f', 'drop@.9*.5<-.5 gust:low@1.8*.5'], ['n1', 'stone:echo@g*.5'], ['n2', 'tick:one@g*.6 hush@g.3*.9'], ['n3', 'rail@g*.6<.6'], ['n4', 'gulp@g*.3'], ['n5', 'rail:joints@.6*.7<.6 steam@2.2*.7<.4'], ['n6', 'heart@.1*.8'], ['n7', 'rail:joints@.1*.8 steam@g*.6<.6'], ['n8', 'rail:joints@.1*.7<.4 steam@g*.6<.3 heart@g.2*.7']],
    ghar_dalam: [['f', 'steps@.6*.4<.5 stone:echo@1.9*.5<-.5'], ['n1', 'wheel:stop@.05*.6 stone:echo@g*.4'], ['n2', 'flake@g*.6<.4'], ['n3', 'flake:grow@g*.5'], ['n4', 'bones@g*.6<.5'], ['n5', 'steps:giant@.3*.35<.5 trunk:tiny@g*.6<-.4'], ['n6', 'drop@.4*.6<.5 flake:many@g*.6<-.4'], ['n7', 'wave:lap@g*.5<.6']],
    grotta_blu: [['f', 'wave:lap@.4*.6<.4 drop:three@1.6*.5<-.5'], ['n1', 'glass:rub@g*.4<.5'], ['n2', 'flake:grow@.1*.6<-.4 stone:grind@.7*.7<-.3'], ['n3', 'breath:out@g*.5'], ['n4', 'flake:many@.1*.7'], ['n5', 'tin:one@g*.4<.5'], ['n6', 'radio@g*.4'], ['n7', 'flake@.3*.5<.6 wave:lap@g*.4'], ['e', 'flake@.2*.6 drop@1.2*.4<.6']],
    catacombe_rabat: [['f', 'match@.4*.5<.3 drop@1.7*.5<-.6'], ['n1', 'stone:echo@g*.5<.5'], ['n2', 'phone:breath@g*.6<.7'], ['n3', 'heart:slow@g*.5'], ['n4', 'wheel:start@.1*.5'], ['n5', 'wheel:brake@.02*.8 stone:fall@g*.8'], ['n6', 'phone:crackle@.05*.5<.6 heart@g*.7'], ['n7', 'stone:slide@g*.5<.5'], ['e', 'wave@.4*.4<.6 breath:out@1.2*.5']],
    ghar_hasan: [['f', 'gust@.2*.7<-.4 wave@1.2*.6<.5 gull:one@2.4*.4<.6'], ['n1', 'jingle@g*.5<.4'], ['n2', 'storm:wall@.05*.8 flake:many@g*.6'], ['n3', 'gust:low@g*.5'], ['n4', 'trunk@g*.25<.6'], ['n5', 'tick:one@g*.6 tick:one@g.6*.6'], ['n6', 'stone:crack@g*.9'], ['e', 'gust:in@.05*.6 stone:fall@.9*.9']],
    ghar_dalam_fondo: [['f', 'stone:slide@.2*.6 drop@1.9*.5<.6'], ['n1', 'breath:huge@g*.7'], ['n2', 'breath:huge@g*.4<.6'], ['n3', 'breath:huge@g*.4<.5'], ['n4', 'hush@.02*1.2'], ['n5', 'stone:echo@g*.8 stone:echo@g.6*.4<.6'], ['n6', 'breath:held@g*.6'], ['n7', 'creak:quay@.6*.7 steps:giant@1.4*.8 trunk@g*.9'], ['e', 'breath:huge@.2*.8 heart@1.6*.8 heart@2.5*.8']],
    tarxien: [['f', 'cicada@.4*.4<-.6 stone:echo@2*.4<.4'], ['n1', 'wheel:stop@.05*.4'], ['n2', 'leaves@g*.5<.4'], ['n3', 'breath:out@g*.4'], ['n4', 'leaves:one@g*.5<.4'], ['n5', 'hush@g*.8'], ['n6', 'spoon:one@g*.4'], ['n7', 'match@g*.4'], ['e', 'gust:low@.4*.4 leaves@2.2*.4<.5']],
    ipogeo_superiore: [['f', 'match@.4*.5 stone:echo@1.9*.5<.5'], ['n1', 'steps@g*.4<.4'], ['n2', 'stone@g*.4'], ['n3', 'hum:stone@g*.4<.5'], ['n4', 'hush@.6*1'], ['n5', 'drop@g*.5<.5'], ['n6', 'hum:stone@g*.5<-.5'], ['n7', 'lock@g*.3'], ['e', 'steps:late@.2*.5<.4 drop@1.6*.5<-.5']],
    sala_oracolo: [['f', 'drop@.9*.5<.6 hum:stone@1.9*.5'], ['n1', 'radio@g*.4'], ['n2', 'phone:breath@.05*.5<-.7 phone:breath@g*.5<.7'], ['n3', 'heart:slow@g*.5'], ['n4', 'phone:crackle@g*.4<.6'], ['n5', 'hush@.02*.8 drop@g*.7<.5'], ['n6', 'flake@g*.7<.6'], ['n7', 'flake:many@.4*.8 phone:crackle@g*.6'], ['e', 'steps@.1*.5 stone:echo@g*.5<.4']],
    // 44: he practises an apology on a wall while the radio is on; then somebody is really there
    sancta_sanctorum: [['f', 'hum:stone@.4*.6 stone:echo@2*.5<.5'], ['n1', 'heart:slow@g*.5'], ['n2', 'paper@g*.6<.3'], ['n3', 'drop@g*.4<.6'], ['n4', 'paper:fold@g*.6'], ['n5', 'drop@.4*.4<.6 radio@g*.4'], ['n6', 'breath:in@g*.6 lock@g.5*.7'], ['e', 'lock:door@.05*.8 stone:grind@.7*.9']],
    // 45: Nonna's three words. Two seconds of nothing; then only the tree
    ruggine_madre: [['f', 'bubble:lake@.3*.7 bubble:lake@2*.6<.5'], ['n1', 'bubble@g*.6<-.4'], ['n2', 'flake:many@.3*.8 bubble:lake@g*.5'], ['n3', 'radio@g*.4'], ['n4', 'hush@g*1.2'], ['n5', 'stone:fall@.7*.9 drop:splash@1.6*.8<.4 flake:many@2*.6<-.4'], ['n6', 'bubble@g*.6<.4'], ['n7', 'stone:crack@.05*.7 stone:fall@g*.8'], ['e', 'heart:deep@.2*.9 heart:deep@1.3*.9']],

    bastioni_volanti: [['f', 'gust:low@.2*.7 stone:fall@1.8*.6<.5'], ['n1', 'stone:slide@g*.4<-.5'], ['n2', 'gust@g*.5<.6'], ['n3', 'creak:quay@.7*.7 hook:chain@g*.8<.4'], ['n4', 'horn:far@g*.5'], ['n5', 'leaves@.4*.4<-.4 gust:low@g*.4'], ['n6', 'breath:in@g*.4'], ['n7', 'stone:fall@.8*.4<.6'], ['n8', 'wheel:start@g*.5']],
    mdina_sospesa: [['f', 'gust:low@.2*.6 bell:far@1.6*.5<.5'], ['n1', 'stone:slide@g*.4'], ['n2', 'stone:crack@g*.6<-.4'], ['n3', 'creak:quay@.6*.8 hook:chain@g*.9<.4'], ['n4', 'stone:crack@.3*.7'], ['n5', 'stone:fall@g*.7<.5'], ['n6', 'gust:low@g*.4'], ['n7', 'stone@g*.5<.6'], ['n8', 'steps@g*.3'], ['e', 'gust@.2*.6 stone:fall@1.8*.4<-.6']],
    finestra_azzurra: [['f', 'gust:low@.2*.5 stone@1.4*.5<.5'], ['n1', 'steps:run@g*.4<.5'], ['n2', 'stone@g*.4<.4'], ['n3', 'wheel:card@g*.3'], ['n4', 'steps:run@g*.7<.4'], ['n5', 'stone:crack@.1*.7 stone:slide@.6*.7'], ['n6', 'gust:in@.05*.7 stone:fall@.5*.7<.5'], ['n7', 'steps@g*.4'], ['n8', 'hook:swing@.6*.7<.4 creak:quay@g*.6'], ['n9', 'gust:low@g*.5'], ['e', 'hook:chain@.6*.5<.5 gust:low@.1*.5']],
    gru_del_porto: [['f', 'creak:quay@.4*.8<.4 gust:low@1.6*.6'], ['n1', 'hook:chain@g*.8<.4'], ['n2', 'creak:spring@g*.5<-.4'], ['n3', 'paper@g*.4'], ['n4', 'paper:fold@.1*.6'], ['n5', 'drop:splash@.5*.8 hook:chain@1.2*.6<.4 hum:up@g*.4'], ['n6', 'creak:quay@g*.6<-.5'], ['n7', 'gull:one@g*.4<.6'], ['e', 'gust@.2*.6 creak:rope@1.6*.5<.5']],
    nido_gabbiere: [['f', 'gust:low@.2*.5 gull@1.4*.6<.5'], ['n1', 'creak:rope@g*.5<.5'], ['n2', 'gull:one@g*.5<-.5'], ['n3', 'lens@g*.5'], ['n4', 'gull:one@g*.4<.5'], ['n5', 'breath@g*.7<.3'], ['n6', 'spoon:one@g*.4'], ['n7', 'wings@.5*.7<-.5 gull@g*.7 wings@g.4*.6<.5'], ['e', 'gust:in@.1*.7 wings@1*.6']],
    fronte_temporale: [['f', 'storm:wall@.05*.8 thunder:far@1.7*.7<.5'], ['n1', 'jingle@g*.4<.5'], ['n2', 'hook:chain@g*.5<.5'], ['n3', 'thunder:far@g*.5<-.6'], ['n4', 'thunder@g*.9<.4'], ['n5', 'gust:in@.05*.8'], ['n6', 'thunder:far@g*.6<.6'], ['n7', 'rain@g*.4'], ['n8', 'tin:many@g*.4'], ['e', 'gust:low@.2*.6 thunder:far@1.4*.5<-.6']],
    pioggia_ta_qali: [['f', 'rain:tin@.2*.6<-.4 creak@1.8*.4<.5'], ['n1', 'creak:rope@g*.5<.5'], ['n2', 'rain:tin@g*.4<.4'], ['n3', 'paper@g*.6'], ['n4', 'paper:fold@.1*.6'], ['n5', 'bird@.8*.5<.5 rain:off@.1*.5'], ['n6', 'bikebell@g*.5'], ['n7', 'gust:low@g*.4 hook:chain@g.4*.5<.5'], ['n8', 'engine:kick@g*.4<-.5'], ['n9', 'gust:low@.3*.5']],
    // 53: steam and hand stand still while the radio is silent: the small things of the place stop too, and start again with one tick
    occhio_ciclone: [['f', 'gust:cut@.05*.6 bird@2*.3<.6'], ['n1', 'plate@g*.5<.3'], ['n2', 'creak:rope@g*.3<.6'], ['n3', 'plate@g*.6'], ['n4', 'breath:out@g*.5'], ['n5', 'spoon:one@g*.4<.4'], ['n6', 'plate:slide@g*.3'], ['n7', 'paper@g*.4'], ['n8', 'hum@g*.3<.6'], ['e', 'gust:low@.3*.5']],
    hal_far_cielo: [['f', 'hum@.3*.5<.4 gust:low@1.5*.5'], ['n1', 'creak@g*.4<.5'], ['n2', 'lock:peg@g*.7'], ['n3', 'radio:static@g*.6'], ['n4', 'hush@.7*1.2 radio:weak@.05*.4'], ['n5', 'breath:out@g*.5'], ['n6', 'gust:low@g*.3'], ['n7', 'wave:lap@.3*.6 horn:ship@g*.4<.6'], ['n8', 'phone:cut@.05*.6 hush@g*.7'], ['n9', 'engine:planes@g*.5<.6']],
    cielo_1940: [['f', 'engine:planes@.4*.8<-.6 gust:low@.1*.4'], ['n1', 'engine:plane@g*.6<.6'], ['n2', 'wings@g*.3'], ['n3', 'flake:many@g*.6<.4'], ['n4', 'bird@.5*.4<.5 engine:planes@g*.5<.6'], ['n5', 'gust:low@.2*.5 engine:plane@.6*.5<-.7'], ['n6', 'breath:in@g*.5'], ['n7', 'engine:planes@g*.7<.5'], ['e', 'engine:plane@.1*.9<.5']],
    arca_ponte: [['f', 'engine:far@.1*.6 creak:quay@1.4*.6<.4'], ['n1', 'jingle@.1*.5 steps:iron@g*.5<.5'], ['n2', 'steps:iron@g*.5<-.4'], ['n3', 'engine:far@g*.4'], ['n4', 'steps:iron@g*.5<.4'], ['n5', 'gust:low@.3*.6 hook:chain@1.5*.6<.5'], ['n6', 'creak@g*.4'], ['n7', 'plate@g*.6<.4'], ['n8', 'gear:turn@g*.5<.6']],
    // 57: he switches the radio off himself: one click, then 2.4 s without anything: no place, no music, only his own breath
    arca_torrette: [['f', 'creak:quay@.4*.6<.5 gust@1.8*.5'], ['n1', 'gear:turn@g*.5<.6'], ['n2', 'lever@g*.4'], ['n3', 'jingle@.1*.4 mic@g*.4<.5'], ['n4', 'hum@g*.6<.5'], ['n5', 'steps:iron@g*.4'], ['n6', 'gear:turn@.5*.9 gear:stop@g*.8'], ['n7', 'wheel:start@g*.4'], ['n8', 'breath:in@g*.4'], ['n9', 'hush@.1*.9'], ['n10', 'gear:turn@.2*.7<.4 heart:slow@g*.9']],
    arca_motori: [['f', 'gust:low@1.4*.6 tin:fall@2.3*.5<.5'], ['n1', 'lever@g*.5'], ['n2', 'fire@.3*.6<.4'], ['n3', 'heart:slow@g*.6'], ['n4', 'fire@.1*.4<.5 leaves:burnt@g*.6'], ['n5', 'leaves:burnt@g*.4<.4'], ['n6', 'gust:low@g*.4'], ['n7', 'breath:out@g*.4'], ['n8', 'lever:pull@g*.8']],
    // 59: everybody answers; Nonna's radio only clicks on, she breathes, and it clicks off. Nobody mentions it, and the kitchen is silent (see ambience.js)
    arca_hangar: [['f', 'stone:echo@.6*.5<.5 creak:quay@1.8*.5<-.5'], ['n1', 'steps:iron@g*.4'], ['n2', 'creak:rope@.5*.6<.5 steps:run@g*.5'], ['n3', 'spoon:one@g*.6'], ['n4', 'plate@g*.4<.4'], ['n5', 'heart:machine@g*.7<.6'], ['n6', 'creak:door@g*.8'], ['n7', 'gear:clunk@.4*.9'], ['n8', 'creak:door@.1*.6 heart:machine@g*.6']],
    // 60: her first words since 58, alone in the silence; after 'Allora sbrigati' spoon and plate are back
    cuore_arca: [['f', 'heart:machine@.4*.8 heart:machine@2*.8'], ['n1', 'steps:iron@g*.4'], ['n2', 'steps:iron@g*.6<.4'], ['n3', 'heart:machine@g*.5'], ['n4', 'hush@g*1 steps:iron@g.6*.3<.5'], ['n5', 'creak:chair@g*.4<.4'], ['n6', 'breath@g*.5'], ['n7', 'lever:pull@.4*.9 alarm@1*.4'], ['n8', 'heart:machine@g*.9']],

    sant_elmo_1565: [['f', 'gust:low@.2*.6 fire@1.6*.5<.5'], ['n1', 'drum:tin@g*.5<.6'], ['n2', 'tick:none@.02*.7 hush@g*1'], ['n3', 'steps:iron@g*.6<.4'], ['n4', 'tin:one@g*.5<.4'], ['n5', 'drum@g*.4<-.5'], ['n6', 'creak:rope@.4*.5<.4 fire@g*.4'], ['n7', 'gear:key@.1*.8 gear:turn@g*.7']],
    accampamento_marsa: [['f', 'creak:rope@.4*.5<.4 bird@1.8*.4<-.5'], ['n1', 'trumpet@g*.5<.4 tin:many@g.3*.5'], ['n2', 'gear:turn@g*.5<.4'], ['n3', 'steps:run@.4*.6<.6'], ['n4', 'gear:key@g*.5'], ['n5', 'gear:clunk@g*.4'], ['n6', 'drum:tin@g*.6<.5']],
    birgu_1565: [['f', 'wings@.7*.6<.5 fire:big@1.6*.6<-.5'], ['n1', 'wings@.05*.8<-.5 stone:crack@.6*.7'], ['n2', 'stone:fall@g*.5<.6'], ['n3', 'creak:door@.05*.7 fire@g*.4<.5'], ['n4', 'plate@g*.6<.3'], ['n5', 'plate:slide@g*.5'], ['n6', 'bell:far@.4*.6<.5 wave:lap@g*.6'], ['n7', 'plate@.1*.5 hush@g*.8']],
    catena_porto: [['f', 'wave:lap@.4*.6 hook:chain@1.8*.6<.5'], ['n1', 'gear:turn@g*.4<.4'], ['n2', 'wave:lap@g*.4<-.4'], ['n3', 'bell:far@.3*.7<.4 horn:ship@g*.4<.7'], ['n4', 'tin:one@g*.4<.4'], ['n5', 'wave:lap@g*.4'], ['n6', 'tick:big@g*.7<.5'], ['n7', 'tick:one@g*.8 hush@g.3*.9']],
    torre_assedio: [['f', 'tick:big@.5*.6<.4 fire@1.8*.4<-.5'], ['n1', 'stone:echo@g*.5'], ['n2', 'tick:big@g*.8'], ['n3', 'tick:none@g*.6'], ['n4', 'gear:turn@.2*1 steam@1.5*.6<.3 fire:big@2.2*.8'], ['n5', 'steps:giant@g*.6<.6'], ['n6', 'gear:key@.1*.9'], ['n7', 'gear:turn@g*.8 engine:kick@g.3*.4']],
    sliema_3000: [['f', 'deep:future@.1*.5 jingle:lift@1.8*.4<.5'], ['n1', 'servo@g*.6<.4'], ['n2', 'servo:ok@g*.5'], ['n3', 'hum:neon@g*.5'], ['n4', 'creak:bench@g*.6'], ['n5', 'servo@g*.4<.4'], ['n6', 'hum:even@g*.4'], ['e', 'wheel:start@.1*.5 hum:up@g*.4']],
    autostrada_magnetica: [['f', 'deep:future@.1*.5 hum:up@1.6*.5<.5'], ['n1', 'servo:ok@g*.4<.5'], ['n2', 'hum:neon@g*.5<-.4'], ['n3', 'hum:neon@.05*.4 tick:one@g*.6'], ['n4', 'hum:even@g*.4'], ['n5', 'tick:none@.05*.6 hush@g*1.1'], ['n6', 'jingle:lift@g*.4<.5'], ['n7', 'hum:up@g*.5']],
    serra_robot: [['f', 'deep:future@.1*.5 gust:low@1.4*.5<.5'], ['n1', 'servo@g*.4<.4'], ['n2', 'seed@.2*.8'], ['n3', 'leaves@.4*.6<.4 bird@g*.4<-.5'], ['n4', 'leaves:burnt@g*.4'], ['n5', 'seed@g*.8'], ['n6', 'servo@g*.4<-.4 gust:low@g.3*.6'], ['n7', 'deep:future@.05*.8 gust:in@1.6*.5 heart:slow@1.2*.6']],
    gozo_cupola: [['f', 'rain:glass@.2*.6 bell:broken@1.9*.5<.5'], ['n1', 'rain:glass@g*.4<-.5'], ['n2', 'creak:door@.05*.7 tick:two@g*.5<.4'], ['n3', 'tick:two@g*.4<-.4'], ['n4', 'wave:lap@.3*.5 bell:far@g*.5<.5'], ['n5', 'tick:none@g*.6'], ['n6', 'tick@.05*.8 tick:rev@g*.8'], ['n7', 'paper@g*.6<.4'], ['n8', 'paper@.1*.7']],
    cucina_3000: [['f', 'deep:future@.1*.35 spoon:robot@1.4*.6<.4'], ['n1', 'servo@g*.5<.4'], ['n2', 'spoon:robot@g*.5'], ['n3', 'plate:table@.4*.6 servo@g*.4'], ['n4', 'spoon:robot@g*.4'], ['n5', 'creak:door@g*.6<.5'], ['n6', 'steam:lid@g*.7 hush@.02*.4']],
    due_orologi: [['f', 'tick:none@.1*.7 stone:echo@2.2*.4<.5'], ['n1', 'steps@.1*.4'], ['n2', 'radio:weak@g*.4<.4'], ['n3', 'seed@g*.7'], ['n4', 'hush@g*.8'], ['n5', 'bell:broken@.5*.7<-.4 tick:gap@g*.8<.4'], ['n6', 'tick:big@g*.8<.4']],
    sala_ingranaggi: [['f', 'gear:turn@.3*.8 tick:big@1.8*.7<.5'], ['n1', 'gear:clunk@g*.8<-.4'], ['n2', 'tin:motif@g*.6'], ['n3', 'gear:stop@.7*.9 visor@g*.5<.5'], ['n4', 'gear@g*.6'], ['n5', 'tick@g*.5'], ['n6', 'sand@g*.8<.4']],
    // 73: one voice after the other goes out; at the end a sentence without its end, and nothing
    clessidra: [['f', 'sand@.2*.8 gust:low@1.6*.5'], ['n1', 'radio:weak@g*.5<.5'], ['n2', 'sand:dig@.1*.6 sand@g*.5'], ['n3', 'wave:lap@.3*.5'], ['n4', 'phone:line@.05*.5 phone:cut@g*.8'], ['n5', 'hush@g*1'], ['n6', 'sand@g*.5<-.4'], ['n7', 'radio:dead@g*.6 storm:grit@g.5*.4']],
    ora_zero: [['f', 'gust:low@.3*.6 bell:broken@1.9*.35<.4'], ['n1', 'match@g*.4<.4'], ['n2', 'breath@g*.4<.4'], ['n3', 'heart:slow@g*.6'], ['n4', 'tick:none@.1*.7 bell:far@g*.7'], ['n5', 'lens@g*.4<.4'], ['e', 'tick:one@.6*.6 tick:one@1.6*.7 tick:one@2.6*.8']],
    // 75: the cut-off sentence of the prologue once more ('Ti vo—'): same click, same nothing; when it is said to its end, the line stays open
    cuore_tempo: [['f', 'tick:big@.5*.8 gear:turn@1.6*.7<.4'], ['n1', 'gear:clunk@g*.8<.4'], ['n2', 'tick:one@g*.6'], ['n3', 'tick:none@g*.7'], ['n4', 'sand@g*.7'], ['n5', 'creak:spring@g*.5 gear:stop@g*.8'], ['n6', 'tick:big@g*.8'], ['n7', 'plate@.1*.5 hush@g*1.2'], ['n8', 'breath@.6*.7']],

    gzira: [['f', 'wave@.5*.5<-.4 bikebell@1.9*.4'], ['n1', 'gull:one@g*.4<.6'], ['n2', 'plate:slide@g*.7'], ['n3', 'plate@g*.5<.5'], ['n4', 'wheel@g*.4'], ['n5', 'fork:one@g*.6 fork:one@g.3*.5'], ['n6', 'match@g*.4'], ['n7', 'wave:small@.4*.5 gull:one@1.7*.3<.6']],
    scuola_guida: [['f', 'gust:low@.3*.3 indicator@1.3*.6<.4 indicator@2.02*.6<.4'], ['n1', 'keys@g*.6'], ['n2', 'engine:kick@.05*.5 indicator@g*.6'], ['n3', 'breath:in@g*.6'], ['n4', 'squeak@.02*.7'], ['n5', 'engine:die@.1*.7 hush@.9*.7'], ['n6', 'chew@g*.7<.3'], ['n7', 'squeak@g*.4<.7']],
    il_qaws: [['f', 'gust:low@.4*.5 cicada@1.5*.4<.6'], ['n1', 'paper@g*.5<.4'], ['n2', 'stone:fall@g*.6'], ['n3', 'paper@g*.6'], ['n4', 'paper@.1*.7 paper:fold@g*.5'], ['n5', 'gust@.2*.6 gull@2*.4<.6'], ['n6', 'goat@g*.7'], ['e', 'goat@g*.4<-.6']],
    dingli_rock: [['f', 'gust:low@.4*.6 stone:fall@2.1*.5<.4'], ['n1', 'stone@g*.4'], ['n2', 'spoon@g*.4'], ['n3', 'goat@g*.6<.4'], ['n4', 'chew@g*.6<.4'], ['n5', 'heart@.2*.7'], ['n6', 'steps@g*.5<.4 hush@.02*.6'], ['e', 'steps:run@.1*.6<.3 stone:fall@1*.5']],
    wied_babu: [['f', 'drop@.6*.6<.5 gust:low@1.4*.5'], ['n1', 'stone:slide@.1*.5'], ['n2', 'lock@g*.7'], ['n3', 'paper@.1*.7'], ['n4', 'horn:ship@g*.5<.5'], ['n5', 'lock:peg@g*.6'], ['n6', 'stone:slide@.05*.8'], ['e', 'gust@.3*.5 bird@1.6*.4<.5']],
    aula_francesco: [['f', 'schoolbell@.7*.35<.4 gust:low@1.8*.4'], ['n1', 'wheel@g*.3'], ['n2', 'gulp@g*.5'], ['n3', 'keys@.1*.6 stone:echo@g*.3'], ['n4', 'chalk@g*.3<.6'], ['n5', 'paper@g*.5<.4'], ['n6', 'chalk@g*.6'], ['n7', 'chalk:squeak@g*.4<.6']],
    ta_cenc: [['f', 'gust:low@.4*.5 steps:giant@2.1*.4<.6'], ['n1', 'steps:giant@g*.5'], ['n2', 'stone:ruts@g*.5'], ['n3', 'breath:huge@g*.4'], ['n4', 'stone:ruts@.3*.8 steps:giant@1.6*.6'], ['n5', 'goat@g*.4<.7'], ['n6', 'goat@.3*.8'], ['n7', 'steps:giant@g*.8 steps:giant@g1.2*.5<-.6']],

    // side scenes: only their one sign at the start and one at the end
    side_radio: [['f', 'radio@.2'], ['e', 'spoon@.3*.35']], side_seme: [['f', 'seed@.6'], ['e', 'leaves:one@.6']], side_sera: [['f', 'wave@.3*.7'], ['e', 'lens:flash@.4*.4']], side_capitano: [['f', 'horn:far@.3*.5'], ['e', 'coin:one@.6']], side_biglietto: [['f', 'rail@.2*.6'], ['e', 'rail:whistle@.5*.4<.6']],
    side_elefantino: [['f', 'trunk:tiny@.6'], ['e', 'bones:settle@.4*.5']], side_fratello: [['f', 'paper:plane@.2'], ['e', 'lens:flash@.3']], side_pentola: [['f', 'steam:lid@.3'], ['e', 'spoon:one@.6']], side_mestolo: [['f', 'plate@.4 spoon@1.2*.5'], ['e', 'spoon:one@.6']], side_orologiaio: [['f', 'tick:late@.4'], ['e', 'tick:rev@.4']],
    serata_nativos: [['f', 'crowd@.1*.5'], ['e', 'glass:clink@.6']], cafe_intro: [['f', 'glass:clink@.8*.6'], ['e', 'plate@.6*.6']], cafe_arrive: [['f', 'crowd@.1*.5']], aaron_cafe: [['f', 'indicator@.4*.5<-.7'], ['e', 'squeak@.6*.6']], francesco_cafe: [['f', 'glass:clink@.5*.5'], ['e', 'paper:pencil@.4*.5']],
    boss_aaron_defeat: [['f', 'indicator@.3*.5'], ['e', 'squeak@.8*.6']], boss_francesco_defeat: [['f', 'chalk@.3*.5'], ['e', 'paper:fold@.6*.7']], punished: [['e', 'coin:spin@.3*.6']]
  };
  // a thing in close-up has a sound even without a cue of its own (each once per scene)
  var THING = { ticket: 'wheel:card', letter: 'paper', photo: 'paper:fold', map: 'paper', book: 'paper', pot: 'spoon:one', spoon: 'spoon:one', coin: 'coin', key: 'keys', watch: 'tick:two', clock: 'tick:gap', phone: 'phone:line', radio: 'radio:on', bell: 'bikebell', boat: 'wave:lap', tyre: 'creak', gear: 'gear:clunk', bolt: 'tin:bolt', candle: 'match', lantern: 'match', bottle: 'glass:clink', cup: 'plate', rope: 'creak:rope', anchor: 'hook:chain', chain: 'hook:chain', bone: 'bones', wrench: 'keys', helmet: 'visor:one', shell: 'wave:small', compass: 'lock:peg', hourglass: 'sand', '🧳': 'lock', '🍽️': 'plate' };
  // the wide views (vista) and things in a picture without a cue of its own
  var VIEW = { islands: 'gust:low@.3*.6 stone:fall@1.8*.4<.5', cathedral: 'drop@.7*.5<.5 stone:echo@2*.4<-.5', cliffs: 'gust:low@.3*.5 wave@1.4*.4<.5', city: 'gust:low@.4*.4 bell:far@1.2*.4<.5', dunes: 'gust:low@.3*.5 sand@1.2*.4', storm: 'storm:wall@.05*.8', ark: 'creak:quay@.6*.6<.4 hook:chain@1.8*.5<-.5',
    convoy: 'engine:far@.2*.8<.6', siege: 'drum:tin@.6*.4<.6 fire@1.5*.4<-.5', neon: 'hum:neon@.2*.6 jingle:lift@1.6*.3<.5', temple: 'stone:echo@.6*.5', wreck: 'creak:quay@.6*.6<.4', clock: 'gear:clunk@.5*.7 tick:big@1.5*.7', ramp: 'wave@.3*.5' };
  var SEEN = { '🚪': 'creak:door', '🐐': 'goat', '🐴': 'steps:run', '🧳': 'lock', '🍲': 'spoon:one', '🍰': 'fork:one', '🍽️': 'plate', '🫖': 'plate', boat: 'wave:lap', ferry: 'horn:ship', '⛴️': 'horn:ship', van: 'engine:far', '🚗': 'engine:kick', '🚃': 'rail:joints', '🚂': 'steam', '🛩️': 'engine:planes', '🐦': 'bird', '🕊️': 'wings', '⛺': 'creak:rope',
    '🌳': 'leaves', tree: 'leaves', '🪝': 'hook:chain', gear: 'gear:clunk', candle: 'match', rust: 'flake:grow', elephant: 'trunk', crystal: 'glass:rub', door: 'creak:door', '🛸': 'hum', '⛪': 'bell:far', bench: 'creak:bench', tyre: 'creak', coin: 'coin:one', key: 'keys', letter: 'paper', book: 'paper', hourglass: 'sand' };
  // the shot already has this effect of audio.js: my own sound of the same thing at the cut would only double it
  var SAME = { radio: 'radio', horn: 'horn', midnight: 'horn', plate: 'plate', tick: 'tick', whistle: 'whistle', splash: 'drop', thunder: 'thunder', schoolbell: 'schoolbell', chalk: 'chalk', explode: 'petard', clank: 'tin', rockfall: 'stone', windup: 'gear', land: 'steps' };
  // effects the episodes ask for and audio.js does not have
  var EXTRA = { tick: 'tick:one' };
  function fxNames(v) { return (Array.isArray(v) ? v : [v]).map(function (q) { return typeof q === 'string' ? q : (q && (q.name || q.id || q.n || q.sfx)) || ''; }); }
  function known(n) { try { var A = RB.audio; if (!A || !A.sfxNames) return true; known.l = known.l || A.sfxNames(); return known.l.indexOf(n) >= 0; } catch (e) { return true; } }
  // between 23 and 28 Ġużè's radio is off: nobody else may crackle there either
  function radioOff(n) { return n >= 24 && n <= 28; }

  // =================================================================== 8. the rides: [state of the story, mood of the picture, what the place tells on the way: 'share cue' …]
  var RIDE = {
    sliema: ['whole', 'open', '.3 bikebell*.4 .7 gull*.6<-.5'], valletta: ['whole', 'open', '.35 crowd*.35<.6 .7 petard:far*.6<.6'], st_julians: ['whole', 'open', '.2 trumpet:fair*.25<.7 .6 tin:many*.5<-.7'], mdina: ['whole', 'memory', '.3 bell:far*.5<.6 .65 lock:peg*.5<-.6'], st_pauls_bay: ['whole', 'hunted', '.4 creak:rope*.5<.6'],
    mosta: ['whole', 'memory', '.2 tick:two*.6<.6 .55 tick:gap*.7<.5 .85 tick:rev*.5<-.6'], golden_bay: ['whole', 'open', '.5 wave*.5<.6'], mellieha: ['whole', 'open', '.4 gust*.5<-.6 .75 fire*.4<.7'], anchor_bay: ['whole', 'open', '.3 mic:squeal*.35<-.7 .6 glass*.5<.6'], ta_qali: ['whole', 'hunted', '.3 tin*.5<.6 .6 hook:chain*.5<.6'],
    rabat: ['whole', 'memory', '.4 stone:echo*.4<-.5'], buskett: ['whole', 'open', '.3 bird*.6<-.6 .7 tin:one*.5<.7'], dingli: ['broken', 'memory', '.3 gust*.6<.6 .7 wings:one*.5<.4'], hagar_qim: ['whole', 'memory', '.4 sand*.6<-.7 .8 jingle*.35<.5'], birgu: ['whole', 'hunted', '.35 trumpet*.4<.6 .65 steps:iron*.4<.7'],
    marsa: ['whole', 'hunted', '.4 tin:many*.5<.7 .75 horn:far*.4<-.6'], blue_grotto: ['whole', 'open', '.4 drop:three*.6<.5'], marsaxlokk: ['whole', 'open', '.15 crowd*.4<-.6 .5 steam:lid*.5 .8 steam:lid*.5'], delimara: ['broken', 'storm', '.5 lens:flash*.4<.6 .85 lens:flash*.5<.3'], hal_far: ['whole', 'hunted', '.3 jingle*.4<.5 .6 thunder:far*.6<-.5'],
    cirkewwa: ['whole', 'open', '.5 horn:ship*.5<.7'], comino: ['whole', 'open', '.4 gull*.6<.6'], chambray: ['whole', 'hunted', '.55 steps:iron*.5<-.6 .75 visor*.4<-.5'], ramla: ['broken', 'storm', '.4 steps:late*.4<-.6'], ggantija: ['whole', 'hunted', '.35 chew*.5<.6 .7 steps:giant*.4<.7'], marsalforn: ['whole', 'open', '.4 wave:small*.6<-.6'],
    victoria: ['whole', 'memory', '.4 bell:far*.5<.5 .75 paper*.4'], xlendi: ['broken', 'memory', '.5 radio*.5<-.5'], dwejra: ['whole', 'storm', '.3 thunder:far*.6<.5 .7 horn:far*.5<.7'], grand_harbour: ['whole', 'hunted', '.1 petard:three*.5<-.6 .35 petard:three*.5<.6 .6 bell:peal*.3<-.6 .8 horn*.5<.6'],
    lascaris: ['broken', 'deep', '.3 phone:far*.5<.7 .7 phone:far*.35<.8'], ferrovia_floriana: ['broken', 'hunted', '.35 whistle:back*.4<.8 .75 rail*.35<.7'], rifugi_mosta: ['broken', 'deep', '.4 sand:dig*.5<-.6 .8 tick:gap*.4<.7'], rifugi_birgu: ['whole', 'deep', '.5 wheel:card*.4'], galleria_mdina: ['broken', 'hunted', '.4 flake:grow*.5<.5 .7 rail:joints*.35<.8'],
    ghar_dalam: ['broken', 'deep', '.4 bones*.5<.6'], grotta_blu: ['whole', 'deep', '.3 flake*.6 .6 drop:three*.7<-.5 .8 flake*.6'], catacombe_rabat: ['broken', 'deep', '.3 phone:breath*.4<-.8 .65 phone:breath*.45<.8'], ghar_hasan: ['whole', 'deep', '.3 stone:fall*.4<-.6 .7 steps:giant*.35<.5'], ghar_dalam_fondo: ['broken', 'deep', '.35 breath:huge*.5<.6'],
    tarxien: ['whole', 'deep', '.5 hum:stone*.5'], ipogeo_superiore: ['broken', 'deep', '.4 stone:echo*.5<-.6'], sala_oracolo: ['broken', 'deep', '.35 phone:breath*.4<.7 .75 flake:grow*.5<-.6'], sancta_sanctorum: ['whole', 'deep', '.5 flake:many*.5'], ruggine_madre: ['broken', 'deep', '.3 bubble:lake*.5<.6 .7 flake:grow*.6<-.6'],
    bastioni_volanti: ['whole', 'sky', '.4 hook:chain*.5<-.5'], mdina_sospesa: ['whole', 'sky', '.35 bell:far*.6<.6 .7 tick:gap*.4<.6'], finestra_azzurra: ['whole', 'sky', '.3 stone*.5<.5 .6 paper:plane*.4<.7'], gru_del_porto: ['broken', 'sky', '.35 hook*.5<.4 .75 hook:swing*.5<-.4'], nido_gabbiere: ['whole', 'sky', '.4 lens:flash*.25<-.7 .7 wings*.5<.7'],
    fronte_temporale: ['whole', 'storm', '.3 thunder*.5<.6 .55 jingle*.3<-.5'], pioggia_ta_qali: ['broken', 'storm', '.4 paper:plane*.5<.7'], occhio_ciclone: ['broken', 'storm', '.5 glass:rub*.3<.5'], hal_far_cielo: ['whole', 'storm', '.4 hum*.5<.6'], cielo_1940: ['whole', 'sky', '.3 engine:planes*.5<-.6'],
    arca_ponte: ['whole', 'machine', '.4 jingle:lift*.35<.6'], arca_torrette: ['broken', 'machine', '.22 gear:key*.4<.6 .94 petard:far*.6<-.7'], arca_motori: ['broken', 'machine', '.5 wheel:last*.4'], arca_hangar: ['whole', 'machine', '.2 bikebell*.35<-.7 .4 horn:ship*.35<.7 .6 jingle*.3<.6 .8 whistle*.35<-.6'], cuore_arca: ['whole', 'machine', '.3 heart:machine*.6 .33 heart:machine*.6 .6 horn:ship*.4<-.6'],
    sant_elmo_1565: ['missing', 'siege', '.3 drum:tin*.5<.6 .7 bell:broken*.5'], accampamento_marsa: ['missing', 'siege', '.4 creak:springs*.5<-.6 .7 steps:run*.4<.7'], birgu_1565: ['missing', 'siege', '.3 fire:big*.6<-.6 .7 spoon*.35<.5'], catena_porto: ['missing', 'siege', '.35 hook:chain*.5<.5 .8 wave:lap*.6<.8'], torre_assedio: ['missing', 'siege', '.4 gear:turn*.5<.6 .7 tick:one*.6<-.6'],
    sliema_3000: ['missing', 'future', '.3 jingle:shop*.4<.6'], autostrada_magnetica: ['missing', 'future', '.5 horn:far*.35<.8'], serra_robot: ['missing', 'future', '.4 leaves*.5<-.5'], gozo_cupola: ['missing', 'future', '.5 tick:rev*.4<.6'], cucina_3000: ['missing', 'future', '.4 spoon:robot*.5<.6'],
    due_orologi: ['missing', 'time', '.3 tick:gap*.6<.5 .65 radio:open*.4<-.6'], sala_ingranaggi: ['missing', 'time', '.3 gear:clunk*.6<-.5 .6 crowd*.3 .85 gear:clunk*.6<.5'], clessidra: ['missing', 'time', '.3 radio:weak*.4<-.6 .6 sand*.6 .85 radio:weak*.3<-.7'], ora_zero: ['missing', 'time', '.4 wheel*.35<.8'], cuore_tempo: ['all', 'time', '.15 radio*.5<-.5 .4 crowd:cheer*.35 .7 horn:ship*.4<.6'],
    gzira: ['whole', 'open', '.5 fork*.4<.6'], scuola_guida: ['whole', 'hunted', '.25 indicator*.5<-.8 .55 indicator*.6<-.8'], il_qaws: ['whole', 'open', '.4 goat*.5<.6'], dingli_rock: ['whole', 'open', '.5 chew*.5<.4'], wied_babu: ['whole', 'open', '.5 drop:splash*.5'], aula_francesco: ['whole', 'memory', '.4 chalk*.5<.6'], ta_cenc: ['whole', 'storm', '.5 stone:ruts*.4']
  };

  // =================================================================== 9. scenes
  // the scenes of story.js name a painted picture instead of a set: which place is that? exceptions by scene, 'boss' = the place of the boss
  var PAINT = { night_city: 'night', cable: 'mare', tankers: 'mare', convoy: 'strada', flags: 'harbour', workshop: 'officina', hero: 'strada', brake: 'officina', map: 'nero', duo: 'desert', nonna: 'cucina', south: 'desert', ferry: 'mare', cafe_ext: 'strada', cafe_int: 'cafe',
    cortado: 'cafe', cable_fix: 'harbour', depot: 'harbour', sea_dawn: 'mare', fireworks: 'night', collapse: 'mine', under: 'mine', eruption: 'cave', sky: 'isole', side_dock: 'harbour', side_radio: 'officina', side_seme: 'cucina', side_sera: 'cafe', side_serata: 'cafe', side_capitano: 'mare',
    side_biglietto: 'strada', side_elefantino: 'cave', side_fratello: 'coast', side_pentola: 'cucina', side_mestolo: 'assedio', side_orologiaio: 'orologio', side_aaron: 'strada', side_francesco: 'chiesa', punish: 'nero', sahur_ultra: 'night', boss: 'harbour' };
  var PAINT_IN = { ch3: { boss: 'temple' }, ch4: { boss: 'mine' }, ch5: { under: 'cave' }, ch6: { under: 'hypogeum', boss: 'hypogeum' }, finale2: { under: 'hypogeum' }, ch7: { boss: 'isole' }, ch8: { sky: 'tempesta', boss: 'tempesta' }, ch9: { sky: 'arca', boss: 'arca' }, finale3: { sky: 'arca' }, frattura: { under: 'mare' },
    ch10: { boss: 'assedio', convoy: 'mare' }, ch11: { night_city: 'futuro', hero: 'futuro', boss: 'futuro' }, ch12: { under: 'orologio', boss: 'orologio' }, finale4: { under: 'orologio' }, aaron_cafe: { side_aaron: 'cafe' }, francesco_cafe: { side_francesco: 'cafe' } };
  var BOSS_SET = { boss_rottame: 'desert', boss_tempesta: 'storm', boss_gigante: 'temple', boss_treno: 'mine', boss_elefante: 'cave', boss_regina: 'hypogeum', boss_gabbiere: 'isole', boss_gladiatori: 'tempesta', boss_ammiraglio: 'arca', boss_basilisco: 'assedio', boss_nonna3000: 'futuro', boss_orologiaio: 'orologio' };
  function painted(id, p) { if (typeof p !== 'string') return null; var q = PAINT_IN[id]; if (q && q[p]) return q[p]; if (p === 'boss') return BOSS_SET[String(id).replace(/_(intro|defeat)$/, '')] || PAINT.boss; return PAINT[p] || null; }
  var cur = null, bridged = null;
  function it(o) { if (!o) return ''; if (typeof o === 'string') return o; if (o.L) return it(o.L.it || o.L.de || o.L.es); return String(o.it || ''); }
  function levelNo(id) { return ORDER.indexOf(String(id)) + 1; }
  // the level a scene belongs to: boss scenes and chapters stand next to it in the chain of joins
  function numberOf(id) { var k = id, i, n; for (i = 0; i < 5 && k; i++) { n = levelNo(k); if (n) return n; k = INTO[k]; } k = id; for (i = 0; i < 5 && k; i++) { n = levelNo(k); if (n) return n; k = J[k] && J[k][0]; } return 0; }
  function words(sh) { return (it(sh.line) + (sh.line2 ? ' ' + it(sh.line2) : '')).replace(/\*/g, ''); }
  function test1(m, sh, S) {
    var i = m.indexOf(':'), k = i < 0 ? m : m.slice(0, i), a = i < 0 ? '' : m.slice(i + 1), tx, P;
    if (/^n\d+$/.test(k)) return S.i === +k.slice(1);
    switch (k) {
      case 'f': return !!S.first; case 'e': return !!S.last; case 'c': return S.type === 'choice'; case 't': return S.type === a; case 's': return S.set === a; case 'x': return sh.colossus === a; case 'v': return vistaName(sh) === a; case 'w': return sh.weather === a; case 'k': return sh.who === a || sh.who2 === a; case 'q': return !words(sh) && !sh.rule; case 'r': return S.type === 'reaction' && sh.who === a;
      case 'i': return S.type === 'insert' && sh.prop === a;
      case 'p': if (sh.prop === a) return true; P = sh.props || []; for (i = 0; i < P.length; i++) if (P[i] === a || (P[i] && P[i].id === a)) return true; return false;
      case 'l': tx = words(sh); if (a === '^$') return !tx && !sh.rule; return new RegExp(a).test(tx);
    } return false;
  }
  function vistaName(sh) { return typeof sh.vista === 'string' ? sh.vista : (sh.vista && sh.vista.name) || ''; }
  function matches(m, sh, S) { return m.split('&').every(function (q) { return test1(q, sh, S); }); }
  function typeOf(sh) { if (sh.choice) return 'choice'; if (sh.type) return sh.type; if (sh.frame === 'insert') return 'insert'; if (sh.frame === 'two') return 'two'; if (sh.frame === 'pov') return 'pov'; return /^(ews|ws|fs)$/.test(sh.size) ? 'wide' : (/^(cu|ecu)$/.test(sh.size) ? 'close' : 'medium'); }
  // which cues does this shot call? (pure: also used by the tests). fired / seen live as long as the scene
  function cuesOf(id, sh, S, fired, seen) {
    var list = C[id] || [], r = [], i, m, nth; for (i = 0; i < list.length; i++) {
      if (fired[i]) continue; m = list[i][0]; nth = /#(\d+)$/.exec(m); if (nth) m = m.slice(0, nth.index); if (!matches(m, sh, S)) continue;
      if (nth) { seen[i] = (seen[i] || 0) + 1; if (seen[i] < +nth[1]) continue; } fired[i] = 1; r.push(i);
    } return r;
  }
  function need(sc) {              // the moods of an episode are files: ask for them before their shot comes
    var S = RB.audio && RB.audio.score, l = [], w; if (!S || !S.need || !sc || !sc.shots) return; if (typeof sc.score === 'string') l.push(sc.score);
    (w = function (q) { q.forEach(function (s) { if (!s) return; var c = s.choice || s; if (typeof s.score === 'string' && l.indexOf(s.score) < 0) l.push(s.score); (c.options || []).forEach(function (o) { if (o && Array.isArray(o.then)) w(o.then); }); }); })(sc.shots); S.need(l.filter(function (m) { return m !== 'silence'; }));
  }
  function place(sh) {             // the number of this shot in the list of the scene: it does not move when an answer opened a side branch
    var l = (cur.sc && cur.sc.shots) || [], i; for (i = 0; i < l.length; i++) if (l[i] === sh) return (cur.at = i); return cur.at = cur.i;
  }
  function sceneStart(id, sc, o) {
    o = o || {}; if (o.silent) return false; if (cur) leave(0.25); if (!attach()) return false; unhold(); signs = []; gaps = []; queue = queue.filter(function (q) { return q.tag === 'always'; });
    cur = { id: id, sc: sc || {}, n: numberOf(id), i: -1, set: (sc && sc.set) || null, time: (sc && sc.time) || 'day', weather: null, said: 0, fired: {}, seen: {}, things: {}, frozen: false, boss: null };
    var b = /^(boss_[a-z0-9]+)_intro$/.exec(id); if (b) cur.boss = b[1];
    need(sc); scenePlace.k = 1; var from = INTO[id]; if (from && bridged !== id) put(later(J[from][2]), ctx.currentTime, 'always', { v: 0.8 }); bridged = null; wake(); return true;
  }
  function later(str) { return str.split(' ').filter(function (w) { return parse(w)[0].t >= -0.1; }).map(function (w) { return w.replace(/@-[\d.]+/, '@0'); }).join(' '); }          // of a bridge only what lies behind the cut
  function shot(sh, o) {            // at every cut. o: {dur, last, t (seconds already gone), set, time}
    if (!cur || !sh || !attach()) return; o = o || {}; var S, i, L, d = num(o.dur, 3), ln, got = false, base = ctx.currentTime - num(o.t, 0), tag = 'shot', fx = fxNames(sh.sfx), dup = known(fx[0]) ? SAME[fx[0]] : null, mute = radioOff(cur.n);
    queue = queue.filter(function (q) { return q.tag !== 'shot'; }); ln = words(sh).length + it(sh.rule).length;
    if (gaps.length && !ln) gaps.forEach(function (g) { queue.push({ t: base + 0.05 + Math.max(0, g.d), c: g.c, tag: tag, d: 2 }); }); gaps = [];
    cur.i++; cur.set = sh.set || o.set || cur.sc.set || painted(cur.id, sh.paint) || cur.set; cur.time = sh.time || o.time || cur.sc.time || cur.time; cur.weather = sh.weather || o.weather || cur.sc.weather || null; cur.frozen = !!sh.frozen; cur.said = ln ? ctx.currentTime + 0.3 + ln / 15 : 0;
    S = { first: cur.i === 0, last: !!o.last, type: typeOf(sh), set: cur.set, i: place(sh) };
    if (S.type === 'words' || S.type === 'rule' || S.type === 'check') { if (inn.on) innerAt(false, 0, ctx.currentTime); return; }                          // learning comes first: only the place
    fx.forEach(function (q, j) { if (q && EXTRA[q] && !known(q)) put(EXTRA[q] + '@' + (num(sh.sfx[j] && sh.sfx[j].at, 0) || 0.05) + '*.8', base, tag, { dur: d }); });
    L = cuesOf(cur.id, sh, S, cur.fired, cur.seen);
    for (i = 0; i < L.length; i++) { got = true; put(C[cur.id][L[i]][1].split(' ').filter(function (w) { var c = parse(w)[0]; return !(dup && c.n === dup && !c.ref && c.t < 0.5); }).join(' '), base, tag, { dur: d }); }
    if (!got && S.type === 'insert' && THING[sh.prop] && !dup && !cur.things[sh.prop] && !(mute && sh.prop === 'radio')) { cur.things[sh.prop] = 1; put(THING[sh.prop] + (ln ? '@g*.6' : '@.25*.7'), base, tag, { dur: d }); }
    if (!got && !fx[0] && !sh.hit) got = auto(sh, S, ln, base, tag, d);
    if (!got && !dup && !mute && (sh.radio || S.type === 'split') && sh.radio !== false && !cur.things.split) { cur.things.split = 1; put('radio:on@0*.5<' + (sh.who === 'rider' ? '.4' : '-.4'), base, tag, { dur: d }); }
    if (cur.boss) sign(cur.boss, sh.card ? 0 : clamp(0.25 + cur.i * 0.22, 0, 0.9), { v: 0.6, hold: d });
  }
  // what a picture sounds like when nobody wrote a cue for it: the wide view once, then things seen for the first time
  function auto(sh, S, ln, base, tag, d) {
    var v = vistaName(sh), c = v && !cur.things['v' + v] && (VIEW[v + ':' + cur.time] || VIEW[v]), i, p, l = sh.props || [];
    if (c) cur.things['v' + v] = 1; else if (S.type !== 'insert' && cur.i - (cur.autoAt == null ? -9 : cur.autoAt) > 1) for (i = 0; i < l.length && !c; i++) { p = (l[i] && l[i].id) || l[i]; if (p && SEEN[p] && !cur.things[p]) { cur.things[p] = 1; c = SEEN[p] + (ln ? '@g*.5' : '@.4*.5') + '<' + (l[i].x > 0.15 ? '.5' : (l[i].x < -0.15 ? '-.5' : '0')); } }
    if (!c) return false; cur.autoAt = cur.i; put(c, base, tag, { dur: d }); return true;
  }
  function leave(sec) { signs = []; gaps = []; if (ctx) { queue = queue.filter(function (q) { return q.tag === 'always'; }); for (var i = live.length - 1; i >= 0; i--) if (live[i].tag !== 'always') { fade(live[i], sec); live.splice(i, 1); } } innerAt(false, 0); cur = null; if (RB.ambience && RB.ambience.scene) RB.ambience.scene(null); scenePlace.k = 1; }
  function sceneEnd(id, o) { if (!cur || (id && cur.id !== id)) return; if (o && o.skipped) { leave(0.02); killAll(0.02); } else leave(0.5); }
  // film: call when less than ~3 s are left (calling it often is fine). The bridge is planned on the audio clock around the cut
  function bridge(from, to, inSec) {
    if (!attach()) return false; var q = J[from]; if (!q || q[0] !== to) return false; if (bridged === to) return true; bridged = to; put(q[2], ctx.currentTime + Math.max(0, num(inSec, 0)), 'always', {}); wake(); return true;
  }
  var held = 0;
  function unhold() { if (held) pause(false); }          // stopped or started anew while paused: never stay mute
  function pause(onNow) {
    if (!ctx || !dry) return; var i, d;
    if (onNow) { if (held) return; held = ctx.currentTime; dry.gain.setTargetAtTime(0, held, 0.02); wet.gain.setTargetAtTime(0, held, 0.02); if (timer != null) { root.clearInterval(timer); timer = null; } if (RB.ambience && RB.ambience.scene) RB.ambience.scene(null); return; }
    if (!held) return; d = ctx.currentTime - held; held = 0; for (i = 0; i < queue.length; i++) queue[i].t += d; if (cur) cur.said += d; signs.forEach(function (s) { s.seen += d; }); dry.gain.setTargetAtTime(1, ctx.currentTime, 0.05); wet.gain.setTargetAtTime(lite ? 0.5 : 0.8, ctx.currentTime, 0.05); wake();
  }

  // =================================================================== 10a. the great moments of a ride: bus event 'setpiece' {id, phase, t} and session.setpiece {id, phase, k, wind} (ENEMIES)
  // leap: glass, runup, takeoff, land, short, end · storm: seen, chase, inside, jump, flash, caught, burst, end. t = real seconds until the next phase
  var sp = null;
  function hold(level, sec, o) { try { if (RB.audio && RB.audio.musicHold) RB.audio.musicHold(level, sec, o); } catch (e) { log(e); } }
  function blow(kind, v) { try { var S = RB.audio.score; if (S && S.hit) S.hit(kind, { v: v }); } catch (e) { log(e); } }
  function wide(n, s, v, at, r) { var q = n + (s ? ':' + s : '') + '@' + (at || 0) + '*' + v; put(q + '<-.75^' + r + ' ' + q + '<.75^' + (r * 1.012).toFixed(3), ctx.currentTime, 'big'); }
  function killTag(tag, sec) { var i; queue = queue.filter(function (q) { return q.tag !== tag; }); for (i = live.length - 1; i >= 0; i--) if (live[i].tag === tag) { fade(live[i], sec || 0.06); live.splice(i, 1); } }
  function late3000() { var id = ride && ride.id; return id === 'serra_robot' || id === 'autostrada_magnetica'; }          // the tone below the leap belongs to the year 3000 only
  function holding() { return !!sp && (sp.p === 'takeoff' || sp.p === 'burst'); }          // nothing of the way may speak into the silence
  function bigEvent(e) {
    if (RB.game && RB.game.session && RB.game.session.over) return;          // the empty battery ends the storm as well
    var p = e.phase, t, d, i; if (!/^(leap|storm|convoy)$/.test(e.id) || !p || !attach()) return; t = ctx.currentTime; d = clamp(num(e.t, 0), 0, 60);
    if (p === 'flash') { if (sp) { i = 0.35 + 0.6 * Math.random(); put('thunder@' + i.toFixed(2) + '*' + (1.15 - i * 0.4).toFixed(2) + '<' + (Math.random() * 1.2 - 0.6).toFixed(2) + ({ giant: ' steps:giant@1.3*.8', statue: ' hum:stone@.7*.5', wreck: ' creak:quay@.9*.6' }[e.shape] || ''), t, 'big'); } return; }
    if (p === 'end') { bigEnd(1.2); return; }
    if (!sp || sp.id !== e.id) sp = { id: e.id, m: { id: e.id, still: 0, near: 0, rumble: 0, roar: 0, grit: 0, air: 0, trucks: 0, tc: 0.4 } };
    sp.p = p; sp.at = t; sp.d = d; sp.seen = t; sp.grit = t + 1; wake();
    if (e.id === 'leap') {
      if (p === 'glass') { wide('glass', 'burst', 0.9, 0, 1); wide('glass', 'shards', 0.55, 0.1, 0.8); hold(0.25, 0.05, { max: 4 }); }
      else if (p === 'runup') { hold(1, 0.7); if (late3000()) wide('deep', 'future', 0.6, 0, 1); put('gust:in@' + Math.max(0, (d || 6) - 1.6).toFixed(2) + '*.7', t, 'big'); }
      else if (p === 'takeoff') {          // everything stops. Only air, a heart, and the deep tone far below
        killTag('big'); hold(0, 0.12, { max: (d || 5) + 4 }); if (late3000()) wide('deep', 'future', 0.2, 0.9, 0.89); else wide('gust', 'low', 0.3, 1.2, 0.7); put('breath:held@.12*.6', t, 'big');
        for (i = 0.95; i < (d || 5) - 0.6; i += 0.98) put('heart@' + i.toFixed(2) + '*' + Math.min(0.95, 0.5 + 0.08 * i).toFixed(2), t, 'big');
      } else if (p === 'land') { killTag('big'); hold(1, 0, { go: true }); blow('boom', 1); put('steps:giant@0*.7 stone:fall@.12*.9<-.4 storm:out@.02*.5 stone:fall@.7*.6<.5 breath:out@.9*.5', t, 'big'); }
      else if (p === 'short') { killTag('big'); put('stone:slide@0*.9 tin:fall@.08*.7 breath:out@.7*.7', t, 'big'); hold(1, 0.9); }
    } else if (e.id === 'convoy') {          // dark lorries come from behind, stay beside the rider and pull away
      put('engine:far@0*.6<-.8 horn:far@.5*.5<-.6 hook:chain@1.6*.4<.5', t, 'big'); hold(0.6, 0.8, { max: 20 });
    } else if (e.id === 'storm') {
      if (p === 'seen') { wide('storm', 'wall', 0.35, 0, 0.8); hold(0.45, 1.2, { max: 40 }); }
      else if (p === 'chase') { wide('storm', 'wall', 0.4, 0, 0.93); put('wings@.6*.6<-.4 paper:plane@1.1*.6<.5 wings@1.7*.5<.6', t, 'big'); hold(0.6, 5, { max: 40 }); }
      else if (p === 'inside') { wide('storm', 'roar', 0.8, 0, 1); wide('storm', 'grit', 0.7, 0.25, 1); hold(0.35, 0.5, { max: 40 }); }
      else if (p === 'jump') { hold(0.12, 0.15, { max: 40 }); put('gust:cut@0*.8 breath:held@.1*.6 heart@.3*1 heart@1.05*1.1 heart@1.8*1.1 heart@2.5*1.2', t, 'big'); }
      else if (p === 'caught') { wide('storm', 'grit', 0.8, 0, 1.1); put('gust:in@0*.9 cough@.7*.5', t, 'big'); }
      else if (p === 'burst') { killTag('big'); hold(0, 0.05, { max: 6 }); wide('storm', 'out', 0.75, 0, 1); put('breath:out@.75*.6', t, 'big'); queue.push({ t: t + 1.15, c: { n: 'musicback', v: 1 }, tag: 'always' }); }
    }
  }
  CMD.musicback = function () { hold(1, 2.2); };
  function bigEnd(sec) { if (!sp) return; sp = null; if (ctx) queue = queue.filter(function (q) { return q.c.n !== 'musicback'; }); hold(1, sec); if (RB.ambience && RB.ambience.moment) RB.ambience.moment(null); }
  function bigTick(session, t) {          // every frame of the ride: where are we in it?
    if (!sp) return; if (session.over) { killTag('big', 0.5); bigEnd(0.8); return; } var q = session.setpiece, m = sp.m, k = m.near, u = t - sp.at, p = sp.p, fly, w, inside;
    if (q && q.id === sp.id) { sp.seen = t; k = clamp(num(q.k, 0), 0, 1); } if (t - sp.seen > 1.5) { killTag('big', 0.5); bigEnd(0.8); return; }          // broken off without a word: crash, rewind
    m.near = k; m.tc = 0.4; m.calm = 0;
    if (sp.id === 'convoy') { m.trucks = Math.pow(k, 1.2); m.calm = 0.4 * k; m.tc = 0.25; }
    else if (sp.id === 'leap') { fly = p === 'takeoff'; m.still = fly ? 1 : (p === 'glass' ? 0.8 : 0); m.air = fly ? 0.06 + 0.94 * Math.pow(clamp((u - 0.8) / 2.6, 0, 1), 1.5) : 0;          // first almost nothing, then the air comes slowly
      m.tc = fly || p === 'land' ? 0.06 : 0.3; }
    else {
      w = clamp(num(q && q.wind, 1), 0, 1.3); inside = p === 'inside' || p === 'caught'; m.still = 0; m.rumble = p === 'seen' ? 0.25 + 0.4 * k : 0.3 + 0.7 * k * k;
      m.roar = p === 'seen' ? 0.12 * k : (p === 'chase' ? 0.12 + 0.6 * k * k * k : (inside ? 0.85 + 0.15 * w : 0.3)); m.grit = p === 'seen' ? 0 : (p === 'chase' ? 0.5 * k * k : (inside ? 1 : 0.25)); if (p === 'jump') { m.tc = 0.12; m.calm = 0.75; m.rumble = 0.3; m.roar = 0.1; m.grit = 0.08; }
      if (p === 'seen') { m.calm = 0.8 * clamp(u / 1.2, 0, 1); m.tc = 0.5; } else if (p === 'chase') m.calm = clamp(0.95 - k, 0, 0.8);          // the calm before it: birds and wind stop, only the deep sound behind the rider
      if (p === 'burst') { m.roar = m.grit = 0; m.still = u < 1 ? 1 : Math.max(0, 1 - (u - 1) / 1.6); m.rumble = u < 1.2 ? 0 : 0.3 * Math.max(0, 1 - (u - 1.2) / 7); m.tc = u > 1 ? 0.5 : 0.05; }
      if (inside && t > sp.grit) { sp.grit = t + 1.3 + 1.3 * Math.random(); voice({ n: 'storm', s: 'grit', v: 0.4 + 0.35 * Math.random(), p: 1.6 * Math.random() - 0.8, r: 0.85 + 0.3 * Math.random(), tag: 'big' }, t + 0.02); }
    }
    if (RB.ambience && RB.ambience.moment) RB.ambience.moment(m);
  }

  // =================================================================== 10. the ride (called by ambience.js every frame)
  var ride = null;
  function rideStart(s) {
    ride = null; bigEnd(0.1); var d = s && s.def; if (!d) return; var id = d.id, R = RIDE[id], n = levelNo(id); if (cur) leave(0.4);
    ride = { s: s, id: id, n: n, len: 0, way: [], bx: d.boss && isFinite(+d.boss.x0) ? +d.boss.x0 : null, boss: d.boss && d.boss.type, foes: (d.enemies || []).filter(function (e) { return e && ENEMY[e.type] && isFinite(+e.x); }).slice().sort(function (a, b) { return a.x - b.x; }), told: {}, next: 0, tick: 0, trav: 0, fast: 0, end: false };
    if (R && R[2]) { var p = R[2].split(' '), i; for (i = 0; i + 1 < p.length; i += 2) ride.way.push([+p[i], p[i + 1]]); }
    try { if (R && RB.audio && RB.audio.musicState) RB.audio.musicState({ theme: R[0], mood: R[1] }); } catch (e) { log(e); }
    if (attach()) { unhold(); var bs = RB.bikeSound; put(!bs ? 'wheel:start@.05*.6 engine:kick@.3*.45' : (bs.pedals ? 'wheel:start@.05*.6' : (bs.roll < 0.2 ? 'engine:kick@.3*.2' : 'engine:kick@.3*.45')), ctx.currentTime, 'ride'); wake(); }
  }
  function flag(k) { try { return RB.storyLevels && RB.storyLevels.flag ? RB.storyLevels.flag(k) : null; } catch (e) { return null; } }
  function update(state, dt, session) {
    if (!state || !session) return; if (!ride || ride.s !== session) rideStart(session); if (!ride || !attach()) return;
    bigTick(session, ctx.currentTime); if (holding()) return;
    var r = ride, t = ctx.currentTime, x = num(state.x, 0), sp = Math.abs(num(state.speed, num(state.vx, 0))), W = state.wheels || [], ground = !!((W[0] && W[0].onGround) || (W[1] && W[1].onGround));
    if (state.finished) { if (!r.end) { r.end = true; finish(); } return; } r.end = false; if (session.quiz || state.crashed) return;
    wheel(r, dt, sp, ground, t); if (t < r.next) return; r.next = t + 0.12;
    if (!r.len) { var L = (session.sim && session.sim.level) || session.level || {}; r.x0 = num(L.startX, x); r.len = Math.max(50, num(L.finishX, num(session.def && session.def.length, 600)) - r.x0); if (r.boss && r.bx == null) r.bx = r.x0 + r.len - 280; }
    var u = (x - r.x0) / r.len; while (r.way.length && u >= r.way[0][0]) { var w = r.way.shift(); if (u < w[0] + 0.12) { put(w[1], t, 'ride'); break; } }
    if (r.bx != null) { var tt = (r.bx - x) / Math.max(7, sp); if (tt > 0 && tt < 8) sign(r.boss, clamp(1 - tt / 8, 0.05, 1), { v: 0.9 }); else if (tt <= 0) { sign(r.boss, 0); r.bx = null; } }
    while (r.foes.length && r.foes[0].x < x + 6) r.foes.shift();
    if (r.foes.length && r.foes[0].x - x < Math.max(7, sp) * 5) { var f = r.foes.shift(); if (!(r.told[f.type] > t - 25)) { r.told[f.type] = t; var c = parse(ENEMY[f.type])[0]; voice({ n: c.n, s: c.s, v: 0.42, p: 0.7, w: 1.6, tag: 'ride' }, t + 0.01); } }
  }
  // the rider's own sound: the freewheel ticks while the bike rolls without gas; ticket 300 clicks in the spokes (levels 1–20, unless it was pawned)
  function wheel(r, dt, sp, ground, t) {
    var I = RB.input || {}, g; dt = clamp(num(dt, 0.016), 0, 0.1); r.fast = Math.max(r.fast - dt * 1.5, sp);
    if (!RB.bikeSound && ground && !I.gas && sp > 1.5 && sp < 26) { g = clamp(1.1 / sp, 0.075, 0.4); if (r.tick < t - 0.5) r.tick = t; if (r.tick <= t + 0.03) { voice({ n: 'wheel', s: 'one', v: 0.16, p: 0, w: 0.4, tag: 'ride' }, r.tick + 0.01); r.tick += g; } }
    if (!(RB.bikeSound && !RB.bikeSound.pedals) && ground && sp < 0.6 && r.fast > 6 && !(r.stop > t - 12)) { r.stop = t; r.fast = 0; voice({ n: 'wheel', s: 'stop', v: 0.3, p: 0, tag: 'ride' }, t); }
    if (r.n && r.n <= 20 && ground && sp > 1 && sp < 11) { r.trav += sp * dt; if (r.trav > 2.1) { r.trav = 0; if (r.pawn == null) r.pawn = flag('ticket') === 'pawned' && r.n > 10; if (!r.pawn) voice({ n: 'wheel', s: 'tic', v: 0.13 * (1 - sp / 14), p: 0, w: 0, tag: 'ride' }, t + 0.005); } }
  }
  function finish() {            // from the finish into the next scene: the first half of the bridge is already heard
    signs = []; innerAt(false, 0); var q = ride && J[ride.id], pre; if (!q || !attach()) return;
    pre = q[2].split(' ').filter(function (w) { var c = parse(w)[0]; return c.t < 0 && !CMD[c.n]; }).join(' '); if (pre) put(pre, ctx.currentTime + 3.2, 'always', { v: 0.6 }); wake();
  }
  function wire() {
    if (wire.on || !RB.bus || !RB.bus.on) return; wire.on = 1; var h = function (e, f) { RB.bus.on(e, function (x) { try { f(x || {}); } catch (err) { log(err); } }); };
    h('screen', function (e) { var id = e.id || e; if (id !== 'play' && sp) { killTag('big'); bigEnd(0.2); } if (id !== 'play' && ride) { signs = []; ride = null; if (!cur) innerAt(false, 0); queue = queue.filter(function (q) { return q.tag !== 'ride'; }); } });
    h('lastStand', function () { if (!attach()) return; innerAt(true, 0.75, ctx.currentTime); queue.push({ t: ctx.currentTime + 3.2, c: { n: 'outer' }, tag: 'always' }); wake(); });       // nearly out: the rider's own heart
    h('setpiece', bigEvent); h('bossStart', function () { signs = []; });
    h('bossDefeated', function (e) { var b = e.boss, id = e.type || (b && (b.type || b.id || b)), s = SIGN[id]; if (s && attach()) { put(s.v[0][1] + '@2.6*.35', ctx.currentTime, 'ride'); wake(); } });      // the sign once more, small: no monster any more
  }

  function safe(f) { return function () { try { return f.apply(null, arguments); } catch (e) { log(e); return false; } }; }
  RB.soundStory = {
    play: safe(play), sign: safe(sign), inner: safe(function (onNow, k) { if (!attach()) return false; innerAt(!!onNow, num(k, 0.8), ctx.currentTime); wake(); return true; }), hush: safe(hush), bridge: safe(bridge),
    sceneStart: safe(sceneStart), shot: safe(shot), sceneEnd: safe(sceneEnd), pause: safe(pause), stop: safe(function () { cur = null; stop(); if (RB.ambience && RB.ambience.scene) RB.ambience.scene(null); }),
    rideStart: safe(rideStart), update: safe(update), finish: safe(finish),
    motifs: function () { return Object.keys(G); }, states: function (n) { var d = G[n] && G[n][0]; return d && typeof d === 'object' ? Object.keys(d) : ['']; }, signs: function () { return Object.keys(SIGN); }, level: levelNo, scene: function () { return cur && cur.id; },
    _dsp: { render: render, parse: parse, SR: SR }, _t: { J: J, C: C, RIDE: RIDE, SIGN: SIGN, ENEMY: ENEMY, THING: THING, ORDER: ORDER, G: G, cuesOf: cuesOf, painted: painted, typeOf: typeOf, words: words, tick: tick, cmd: CMD, trace: function (a) { log.trace = a; } }
  };
  if (RB.bus) wire(); else if (root.setTimeout) { var w8 = root.setTimeout(wire, 0); if (w8 && w8.unref) w8.unref(); }
})();
