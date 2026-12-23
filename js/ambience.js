/* ambience.js — RB.ambience: the sound of the PLACE (sea, cicadas, bells, dripping caves, sky, siege, neon, clock),
   of the WEATHER (rain, hissing sand, thunder, embers) and of the TERRAIN under the tyres (stone, gravel, mud, sand,
   rock, planks, metal, water, conveyor), plus tyre skids and a surface-coloured landing thud.
   Fully procedural. audio.js owns the context: RB.audio.bus('ambience') = {ctx, out, reverbSend}; out sits behind the
   master gain, so speech ducking, the quiz duck and the volume apply. audio.js calls RB.ambience.update(state, dt, session)
   every frame, or update(null) while paused / muted. Without calls every node fades out and is freed.
   In story scenes and films sound-story.js calls RB.ambience.scene({set, time, weather, k, level, frozen}) every 50 ms, scene(null) at the end:
   the place of every picture, and what the story has done to it (blackout: no cable hums; the tree in the kitchen until 58; …).
   RB.ambience.hush(sec) = nothing for a moment, RB.ambience.focus(k) = the world steps back (inner sound).
   Read by audio.js: RB.ambience.tunnel (0..1 smoothed echo amount for the engine's reverb send). */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  // ------------------------------------------------------------------ helpers
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function rnd(a, b) { return a + (b - a) * Math.random(); }
  function nowMs() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }
  function settings() { return (RB.save && RB.save.settings) || {}; }

  var ctx = null, dest = null, send = null;          // audio context, dry bus, reverb input (may be null)
  var out = null, echoIn = null, echoNodes = null;   // our own gain, a small feedback echo for caves
  var white = null, brown = null;                    // noise buffers (one set per context)
  var layers = {};                                   // live continuous layers by name
  var ends = [];                                     // end times of running one-shots (voice budget)
  var MAX_SHOTS = 14, LEVEL = 0.9;
  var lastCall = 0, watch = null, wired = false;
  var st = { tunnel: 0, place: '', surface: '', nextAt: {}, clockN: 0, bell: null, flash: 0, pPrev: null, roll: 0, trav: 0, skid: 0, wAng: [null, null], vSlow: 0, scene: 0, set: '', hush: 0, focus: 1, wind: 0, gustLate: 0, flapAt: 0, eye: 0 };
  var grit = null;

  function set(p, v, t, tc) { try { p.setTargetAtTime(v, t, tc); } catch (e) { try { p.value = v; } catch (e2) { } } }
  function gain(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  function filt(type, f, q) { var b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; }
  function osc(type, f) { var o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
  function pan(v) {
    if (!ctx.createStereoPanner) return gain(1);
    var p = ctx.createStereoPanner(); p.pan.value = clamp(v, -1, 1); return p;
  }
  function makeNoise(kind) {
    var n = Math.floor(ctx.sampleRate * 3), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), last = 0, i, w, mx = 0, x = 512;
    for (i = 0; i < n; i++) {
      w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.03 * w) / 1.03; d[i] = last; } else d[i] = w;
      if (Math.abs(d[i]) > mx) mx = Math.abs(d[i]);
    }
    for (i = 0; i < n; i++) d[i] /= mx || 1;
    for (i = 0; i < x; i++) d[n - x + i] = d[n - x + i] * (1 - i / x) + d[i] * (i / x);   // soft loop seam
    return b;
  }
  function noiseSrc(kind, rate) {
    var s = ctx.createBufferSource(); s.buffer = kind === 'brown' ? brown : white; s.loop = true;
    if (rate) s.playbackRate.value = rate;
    return s;
  }

  // the gust that everybody hears = the gust that weather.js moves the pictures with (scenes: the same formula)
  function gustNow(i) { return i.gs == null ? i.gust : i.gs; }
  function windOf(tt, ph) { return Math.sin(tt * 1.1 + ph) * 0.6 + Math.sin(tt * 2.7 + ph * 2) * 0.4; }
  function makeGrains() {
    var sr = ctx.sampleRate, n = Math.floor(sr * 2.9), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), k, i, at, f, v, len, soft;
    for (k = 0; k < 150; k++) { at = Math.floor(Math.random() * (n - 900)); soft = k % 4 === 0; f = soft ? rnd(900, 1500) : rnd(2600, 7200); v = 0.1 + 0.9 * Math.pow(Math.random(), 3); len = soft ? 700 : 260;
      for (i = 0; i < len; i++) d[at + i] += v * 0.5 * Math.exp(-i / (len / 6)) * (Math.sin(i * f * 6.2832 / sr) + (soft ? 0 : 0.6 * (Math.random() * 2 - 1))); }
    return b;
  }

  // ------------------------------------------------------------------ connection to audio.js
  function attach() {
    var b = null;
    try { b = RB.audio && RB.audio.bus && RB.audio.bus('ambience'); } catch (e) { b = null; }
    if (!b || !b.ctx || !b.out) return false;
    if (b.ctx !== ctx) { kill(); ctx = b.ctx; white = brown = grit = null; }
    dest = b.out; send = b.reverbSend || null; MAX_SHOTS = b.lite ? 9 : 14;      // fewer voices on phones
    if (!white) { white = makeNoise('white'); brown = makeNoise('brown'); }
    if (!out) {
      out = gain(0); out.connect(dest);
      // slap echo for caves and halls (cheap: one delay line), it also feeds the shared reverb
      echoIn = gain(1);
      var dl = ctx.createDelay(1), fb = gain(0.42), lp = filt('lowpass', 2300), wet = gain(0.5);
      dl.delayTime.value = 0.27;
      echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(out);
      if (send) echoIn.connect(send);
      echoNodes = [echoIn, dl, fb, lp, wet];
    }
    return true;
  }
  // stop and disconnect everything (nodes are rebuilt on demand)
  function kill() {
    var k, i;
    for (k in layers) freeLayer(layers[k]);
    layers = {}; ends = [];
    if (echoNodes) for (i = 0; i < echoNodes.length; i++) { try { echoNodes[i].disconnect(); } catch (e) { } }
    if (out) { try { out.disconnect(); } catch (e2) { } }
    out = echoIn = echoNodes = null;
    st.nextAt = {};
    if (watch != null) { root.clearInterval(watch); watch = null; }
  }
  function fadeOut() { if (out) set(out.gain, 0, ctx.currentTime, 0.12); }
  // the ride can end without another update(): fade after 0.25 s of silence from the caller, free after 1.4 s
  function watchdog() {
    if (watch != null || !root.setInterval) return;
    watch = root.setInterval(function () {
      var gone = nowMs() - lastCall;
      if (gone > 250) fadeOut();
      if (gone > 1400) kill();
    }, 200);
    if (watch && watch.unref) watch.unref();
  }

  // ------------------------------------------------------------------ continuous layers
  // LAYER[name]() → {g: output gain, srcs: started sources, nodes, set(level, info, t)}; freed after 2.5 s at level 0
  var LAYER = {
    sea: function () {          // two breaths of surf: a deep body and a hissing wash that follows it
      var a = noiseSrc('brown', 0.9), lp = filt('lowpass', 520, 0.4), ga = gain(0.7);
      var b = noiseSrc('white', 0.8), bp = filt('bandpass', 1500, 0.5), gb = gain(0.05);
      var g = gain(0), ph = Math.random() * 6;
      a.connect(lp); lp.connect(ga); ga.connect(g); b.connect(bp); bp.connect(gb); gb.connect(g);
      return { g: g, srcs: [a, b], nodes: [lp, ga, bp, gb], tick: function (i, t) {
        ph += i.dt * 0.75;
        var s = Math.pow(0.5 + 0.5 * Math.sin(ph), 2), w = Math.pow(0.5 + 0.5 * Math.sin(ph - 0.9), 4);
        set(ga.gain, 0.35 + 0.75 * s, t, 0.3); set(gb.gain, 0.015 + 0.13 * w, t, 0.2);
        set(bp.frequency, 900 + 1500 * w, t, 0.3); set(lp.frequency, 260 + 420 * s, t, 0.3);
      } };
    },
    cicadas: function () {      // two rasping choirs, slightly apart, swelling in and out of step
      var a = noiseSrc('white', 1), b1 = filt('bandpass', 4700, 11), b2 = filt('bandpass', 6100, 14);
      var am1 = gain(0.5), am2 = gain(0.5), l1 = osc('square', 23), l2 = osc('square', 31), d1 = gain(0.5), d2 = gain(0.5);
      var p1 = pan(-0.6), p2 = pan(0.6), g = gain(0), ph = Math.random() * 6;
      a.connect(b1); a.connect(b2); b1.connect(am1); b2.connect(am2); l1.connect(d1); d1.connect(am1.gain); l2.connect(d2); d2.connect(am2.gain);
      am1.connect(p1); am2.connect(p2); p1.connect(g); p2.connect(g);
      return { g: g, srcs: [a, l1, l2], nodes: [b1, b2, am1, am2, d1, d2, p1, p2], tick: function (i, t) {
        ph += i.dt * 0.5;
        var u = 0.5 + 0.5 * Math.sin(ph), v = 0.5 + 0.5 * Math.sin(ph * 0.63 + 2);
        set(d1.gain, 0.15 + 0.4 * u, t, 0.3); set(am1.gain, 0.15 + 0.4 * u, t, 0.3);
        set(d2.gain, 0.1 + 0.35 * v, t, 0.3); set(am2.gain, 0.1 + 0.35 * v, t, 0.3);
      } };
    },
    breeze: function () {       // dry air over open land
      var a = noiseSrc('white', 0.6), bp = filt('bandpass', 420, 0.7), g = gain(0), ph = Math.random() * 6;
      a.connect(bp); bp.connect(g);
      return { g: g, srcs: [a], nodes: [bp], tick: function (i, t) { ph += i.dt * 0.4; set(bp.frequency, 380 + 160 * Math.sin(ph) + 70 * Math.sin(ph * 2.3), t, 0.4); } };
    },
    cave: function () {         // the resonance of a stone hall: air through a gap plus a very low hum
      var a = noiseSrc('brown', 0.7), b1 = filt('bandpass', 130, 5), b2 = filt('bandpass', 310, 9), g2 = gain(0.6), o = osc('sine', 52), og = gain(0.1), g = gain(0), ph = Math.random() * 6;
      a.connect(b1); a.connect(b2); b1.connect(g); b2.connect(g2); g2.connect(g); o.connect(og); og.connect(g);
      return { g: g, srcs: [a, o], nodes: [b1, b2, g2, og], tick: function (i, t) { ph += i.dt * 0.23; set(b2.frequency, 300 + 50 * Math.sin(ph), t, 0.5); set(og.gain, 0.07 + 0.05 * Math.sin(ph * 1.7), t, 0.4); } };
    },
    deep: function () {         // hypogeum: three slowly beating tones, like a chamber that sings by itself
      var f = [55, 82.8, 110.7], srcs = [], nodes = [], g = gain(0), ph = Math.random() * 6, gs = [], k;
      for (k = 0; k < 3; k++) { var o = osc('sine', f[k]), x = gain(0.2 / (k + 1)); o.connect(x); x.connect(g); srcs.push(o); nodes.push(x); gs.push(x); }
      return { g: g, srcs: srcs, nodes: nodes, tick: function (i, t) { ph += i.dt * 0.3; for (var q = 0; q < 3; q++) set(gs[q].gain, (0.18 + 0.1 * Math.sin(ph * (1 + q * 0.37) + q)) / (1 + q * 0.6), t, 0.5); } };
    },
    skywind: function () {      // thin, high air with a wandering whistle
      var a = noiseSrc('white', 0.9), bp = filt('bandpass', 1300, 0.8), wh = filt('bandpass', 1900, 26), wg = gain(2.2), g = gain(0), ph = Math.random() * 6;
      a.connect(bp); bp.connect(g); a.connect(wh); wh.connect(wg); wg.connect(g);
      return { g: g, srcs: [a], nodes: [bp, wh, wg], tick: function (i, t) {
        ph += i.dt * 0.45; var s = Math.sin(ph) * Math.sin(ph * 0.37 + 1);
        set(bp.frequency, 1150 + 550 * s, t, 0.4); set(wh.frequency, 1700 + 700 * Math.sin(ph * 0.8), t, 0.5); set(wg.gain, 1 + 2 * Math.max(0, s), t, 0.4);
      } };
    },
    machine: function () {      // the Arca's engines through the deck
      var o1 = osc('sawtooth', 41), o2 = osc('sawtooth', 61.7), lp = filt('lowpass', 170, 1.5), am = gain(0.7), l = osc('sine', 3.1), ld = gain(0.3), n = noiseSrc('brown', 1), nl = filt('lowpass', 300), ng = gain(0.5), g = gain(0);
      o1.connect(lp); o2.connect(lp); lp.connect(am); l.connect(ld); ld.connect(am.gain); am.connect(g); n.connect(nl); nl.connect(ng); ng.connect(g);
      return { g: g, srcs: [o1, o2, l, n], nodes: [lp, am, ld, nl, ng] };
    },
    fire: function () {         // big fires at a distance (crackles are one-shots)
      var a = noiseSrc('brown', 1.3), bp = filt('lowpass', 480, 0.8), am = gain(0.7), n = noiseSrc('white', 0.02), nd = gain(0.5), g = gain(0);
      a.connect(bp); bp.connect(am); n.connect(nd); nd.connect(am.gain); am.connect(g);   // slowed-down noise flickers the flame
      return { g: g, srcs: [a, n], nodes: [bp, am, nd] };
    },
    neon: function () {         // transformer hum and a faint glassy buzz
      var o = osc('sawtooth', 100), bp = filt('bandpass', 200, 2.5), o2 = osc('square', 50), hp = filt('bandpass', 2600, 5), hg = gain(0.12), pad = osc('sine', 330), pad2 = osc('sine', 331.6), pg = gain(0.05), g = gain(0), ph = 0;
      o.connect(bp); bp.connect(g); o2.connect(hp); hp.connect(hg); hg.connect(g); pad.connect(pg); pad2.connect(pg); pg.connect(g);
      return { g: g, srcs: [o, o2, pad, pad2], nodes: [bp, hp, hg, pg], tick: function (i, t) { ph += i.dt; set(hg.gain, Math.random() < i.dt * 1.2 ? 0.02 : 0.12, t, 0.03); set(pg.gain, 0.04 + 0.02 * Math.sin(ph * 0.6), t, 0.4); } };
    },
    gears: function () {        // the works of the clock: a slow ratchet behind the wall
      var a = noiseSrc('white', 0.5), bp = filt('bandpass', 760, 3), am = gain(0), l = osc('sawtooth', 5.2), ld = gain(0.5), lo = osc('triangle', 36), lg = gain(0.25), g = gain(0);
      a.connect(bp); bp.connect(am); l.connect(ld); ld.connect(am.gain); am.connect(g); lo.connect(lg); lg.connect(g);
      return { g: g, srcs: [a, l, lo], nodes: [bp, am, ld, lg], tick: function (i, t) { set(l.frequency, 5.2 * i.timeK, t, 0.2); set(lo.frequency, 36 * Math.sqrt(i.timeK), t, 0.2); } };
    },
    rain: function () {         // a wide curtain; inside a tunnel only the dull roar on the roof is left
      var a = noiseSrc('white', 1), hp = filt('highpass', 1800, 0.3), air = filt('lowpass', 5200, 0.3), top = gain(0.5), b = noiseSrc('white', 0.45), bp = filt('bandpass', 620, 0.6), low = gain(0.35), g = gain(0);
      a.connect(hp); hp.connect(air); air.connect(top); top.connect(g); b.connect(bp); bp.connect(low); low.connect(g);
      return { g: g, srcs: [a, b], nodes: [hp, air, top, bp, low], tick: function (i, t) { set(top.gain, 0.8 * (1 - 0.93 * i.tunnel), t, 0.12); set(hp.frequency, 1900 - 900 * i.wk, t, 0.4); } };
    },
    sand: function () {         // sand on the road and in the air: the hiss swells and brightens with every gust
      var a = noiseSrc('white', 1.1), bp = filt('bandpass', 3400, 0.8), g2 = gain(0.3), p = pan(0), g = gain(0);
      a.connect(bp); bp.connect(g2); g2.connect(p); p.connect(g);
      return { g: g, srcs: [a], nodes: [bp, g2, p], tick: function (i, t) {
        var s = gustNow(i); set(g2.gain, (0.12 + 1.1 * s * s) * (1 - 0.85 * i.tunnel), t, 0.12); set(bp.frequency, 2300 + 3200 * s, t, 0.15); if (p.pan) set(p.pan, clamp(st.wind * 0.9, -0.9, 0.9), t, 0.25);
      } };
    },
    stormwind: function () {    // the wall of wind, four bands that never move together: pressure below, body, tearing edge, whistle on wires
      var lo = noiseSrc('brown', 0.55), w = noiseSrc('white', 0.8), w2 = noiseSrc('white', 1), l1 = filt('lowpass', 120, 0.7), b1 = filt('bandpass', 420, 0.9), b2 = filt('bandpass', 1150, 1.3), wh = filt('bandpass', 900, 30);
      var g0 = gain(1), g1 = gain(0), g2 = gain(0), g3 = gain(0), p1 = pan(-0.5), p2 = pan(0.5), p3 = pan(0.7), g = gain(0), ph = 0;
      lo.connect(l1); l1.connect(g0); g0.connect(g); w.connect(b1); b1.connect(g1); g1.connect(p1); p1.connect(g); w2.connect(b2); b2.connect(g2); g2.connect(p2); p2.connect(g); w2.connect(wh); wh.connect(g3); g3.connect(p3); p3.connect(g);
      return { g: g, srcs: [lo, w, w2], nodes: [l1, b1, b2, wh, g0, g1, g2, g3, p1, p2, p3], tick: function (i, t) {
        ph += i.dt; var s = gustNow(i), a = st.wind, late = st.gustLate += (s - st.gustLate) * Math.min(1, i.dt * 1.6), o = 1 - 0.8 * i.tunnel;
        set(g0.gain, 0.5 + 0.8 * s, t, 0.15); set(g1.gain, (0.4 + 1.6 * s) * o, t, 0.12); set(b1.frequency, 260 + 520 * s, t, 0.12); set(g2.gain, (0.08 + 1.5 * s * s) * o, t, 0.1); set(b2.frequency, 750 + 1300 * s, t, 0.1);
        set(g3.gain, 3.2 * late * late * o, t, 0.2); set(wh.frequency, 620 + 760 * late + 60 * Math.sin(ph * 7), t, 0.12);
        if (p1.pan) { set(p1.pan, clamp(-0.15 + a * 1.2, -1, 1), t, 0.3); set(p2.pan, clamp(0.15 + a * 1.3, -1, 1), t, 0.2); set(p3.pan, clamp(a * 0.95, -1, 1), t, 0.5); }
      } };
    },
    // --- the great moments of a ride (sound-story.js says when): a wall of sand coming up, and the air during a very long leap
    wall: function () {         // more pressure than sound: two slow bands of brown noise and a tone one feels
      var a = noiseSrc('brown', 0.4), b = noiseSrc('brown', 0.9), l1 = filt('lowpass', 70, 1.1), l2 = filt('bandpass', 170, 0.8), g1 = gain(1.5), g2 = gain(0.6), o = osc('sine', 36), o2 = osc('sine', 54.4), og = gain(0.16), p = pan(-0.3), g = gain(0), ph = 0;
      a.connect(l1); l1.connect(g1); g1.connect(g); b.connect(l2); l2.connect(g2); g2.connect(p); p.connect(g); o.connect(og); o2.connect(og); og.connect(g);
      return { g: g, srcs: [a, b, o, o2], nodes: [l1, l2, g1, g2, og, p], tick: function (i, t) { ph += i.dt; var k = st.mom ? num(st.mom.near, 0) : 0; set(g1.gain, 1.2 + 0.5 * Math.sin(ph * 1.9) + 0.3 * Math.sin(ph * 4.3), t, 0.1); set(l1.frequency, 60 + 70 * k, t, 0.2); set(l2.frequency, 120 + 260 * k, t, 0.2); set(g2.gain, 0.35 + 0.8 * k + 0.2 * Math.sin(ph * 1.1), t, 0.12); } };
    },
    trucks: function () {       // several heavy lorries beside the rider: slow uneven diesels, each on its own side, and big tyres
      var g = gain(0), srcs = [], nodes = [], M = [[31, -0.6, 0.9], [36.5, 0.15, 1], [41, 0.65, 0.8]], ph = 0, ty = noiseSrc('brown', 1.1), tf = filt('bandpass', 260, 0.6), tg = gain(0.5);
      M.forEach(function (q) { var o = osc('sawtooth', q[0]), o2 = osc('square', q[0] * 2.01), l = filt('lowpass', 150, 1.4), h = gain(0.3), v = gain(0.3 * q[2]), p = pan(q[1]); o.connect(l); o2.connect(h); h.connect(l); l.connect(v); v.connect(p); p.connect(g); srcs.push(o, o2); nodes.push(l, h, v, p); q.push(o, o2, l, v); });
      ty.connect(tf); tf.connect(tg); tg.connect(g); srcs.push(ty); nodes.push(tf, tg);
      return { g: g, srcs: srcs, nodes: nodes, tick: function (i, t) { ph += i.dt; var k = st.mom ? num(st.mom.near, 0) : 0; M.forEach(function (q, n) { var f = q[0] * (1 + 0.05 * Math.sin(ph * (0.5 + 0.17 * n) + n * 2) + 0.1 * k); set(q[3].frequency, f, t, 0.15); set(q[4].frequency, f * 2.01, t, 0.15); set(q[5].frequency, 110 + 330 * k, t, 0.2); set(q[6].gain, 0.3 * q[2] * (0.8 + 0.2 * Math.sin(ph * (5.3 + n * 1.7) + n)), t, 0.05); }); set(tf.frequency, 180 + 260 * k, t, 0.2); } };
    },
    air: function () {          // the wind round a body that flies: wide, soft, a little whistle that falls with it
      var a = noiseSrc('white', 0.5), b = noiseSrc('brown', 1), f1 = filt('bandpass', 620, 0.7), f2 = filt('bandpass', 1450, 9), lo = filt('lowpass', 210, 0.7), g1 = gain(0.5), g2 = gain(0.2), g3 = gain(0.5), p1 = pan(-0.45), p2 = pan(0.55), g = gain(0), ph = 0;
      a.connect(f1); f1.connect(g1); g1.connect(p1); p1.connect(g); a.connect(f2); f2.connect(g2); g2.connect(p2); p2.connect(g); b.connect(lo); lo.connect(g3); g3.connect(g);
      return { g: g, srcs: [a, b], nodes: [f1, f2, lo, g1, g2, g3, p1, p2], tick: function (i, t) { ph += i.dt; var k = st.mom ? num(st.mom.near, 0) : 0, up = Math.sin(Math.PI * clamp(k, 0, 1)); set(f1.frequency, 700 - 280 * up + 60 * Math.sin(ph * 1.7), t, 0.12); set(f2.frequency, 1750 - 700 * k + 80 * Math.sin(ph * 2.6), t, 0.12); set(g2.gain, 0.32 - 0.22 * up, t, 0.15); set(g1.gain, 0.55 + 0.25 * Math.sin(ph * 2.1), t, 0.15); } };
    },
    grains: function () {       // single grains on tank, visor and helmet: two loops of ticks that never line up
      if (!grit) grit = makeGrains();
      var a = ctx.createBufferSource(), b = ctx.createBufferSource(), pa = pan(-0.55), pb = pan(0.55), ga = gain(0.3), gb = gain(0.3), g = gain(0);
      a.buffer = b.buffer = grit; a.loop = b.loop = true; b.playbackRate.value = 0.83; a.connect(ga); ga.connect(pa); pa.connect(g); b.connect(gb); gb.connect(pb); pb.connect(g);
      return { g: g, srcs: [a, b], nodes: [pa, pb, ga, gb], tick: function (i, t) { var s = gustNow(i), o = (1 - 0.95 * i.tunnel); set(ga.gain, (0.2 + s * (1 - 0.7 * st.wind)) * o, t, 0.1); set(gb.gain, (0.2 + s * (1 + 0.7 * st.wind)) * o, t, 0.1); } };
    },
    // tyres: body (low, the weight of the bike) + grain (the texture), both shaped by SURF below
    simmer: function () {       // a pot on a small flame: a soft roll of bubbles
      var a = noiseSrc('brown', 0.8), b = noiseSrc('white', 0.5), bp = filt('bandpass', 420, 1.6), hp = filt('bandpass', 3400, 0.6), h = gain(0.05), g = gain(0), ph = 0;
      a.connect(bp); bp.connect(g); b.connect(hp); hp.connect(h); h.connect(g);
      return { g: g, srcs: [a, b], nodes: [bp, hp, h], tick: function (i, t) { ph += i.dt; set(bp.frequency, 380 + 90 * Math.sin(ph * 5.1) + 60 * Math.sin(ph * 8.7), t, 0.05); } };
    },
    leaves: function () {       // Ċikku's tree outside the kitchen window
      var a = noiseSrc('white', 0.7), bp = filt('bandpass', 3300, 0.6), am = gain(0.3), p = pan(0.55), g = gain(0), ph = 0;
      a.connect(bp); bp.connect(am); am.connect(p); p.connect(g);
      return { g: g, srcs: [a], nodes: [bp, am, p], tick: function (i, t) { ph += i.dt; set(am.gain, 0.22 + 0.2 * Math.sin(ph * 0.9) + 0.12 * Math.sin(ph * 2.3), t, 0.2); } };
    },
    cable: function () {        // mains hum: only where there is power again
      var o = osc('sawtooth', 100), lp = filt('lowpass', 480), g = gain(0); o.connect(lp); lp.connect(g);
      return { g: g, srcs: [o], nodes: [lp] };
    },
    murmur: function () {       // people talking further away, no words
      var a = noiseSrc('white', 0.6), b = noiseSrc('white', 0.8), f1 = filt('bandpass', 520, 4), f2 = filt('bandpass', 1350, 5), g1 = gain(0.5), g2 = gain(0.2), g = gain(0), ph = 0;
      a.connect(f1); f1.connect(g1); g1.connect(g); b.connect(f2); f2.connect(g2); g2.connect(g);
      return { g: g, srcs: [a, b], nodes: [f1, f2, g1, g2], tick: function (i, t) { ph += i.dt; set(g1.gain, 0.35 + 0.3 * Math.sin(ph * 11.3) * Math.sin(ph * 2.9), t, 0.03); set(g2.gain, 0.16 + 0.14 * Math.sin(ph * 14.7) * Math.sin(ph * 3.7), t, 0.03); set(f1.frequency, 480 + 160 * Math.sin(ph * 3.3), t, 0.05); } };
    },
    roll: function () {
      var a = noiseSrc('brown', 1), f1 = filt('lowpass', 220, 0.7), g1 = gain(0), b = noiseSrc('white', 1), f2 = filt('bandpass', 1200, 0.7), g2 = gain(0), g = gain(1);
      a.connect(f1); f1.connect(g1); g1.connect(g); b.connect(f2); f2.connect(g2); g2.connect(g);
      return { g: g, srcs: [a, b], nodes: [f1, g1, f2, g2], f1: f1, g1: g1, f2: f2, g2: g2, a: a, b: b };
    },
    skid: function () {         // squeal on hard ground (two sliding resonances) or a dry scrape on loose ground
      var a = noiseSrc('white', 1), r1 = filt('bandpass', 1050, 18), r2 = filt('bandpass', 1570, 22), sq = gain(0), sc = filt('bandpass', 900, 0.8), sg = gain(0), g = gain(1);
      a.connect(r1); a.connect(r2); r1.connect(sq); r2.connect(sq); sq.connect(g); a.connect(sc); sc.connect(sg); sg.connect(g);
      return { g: g, srcs: [a], nodes: [r1, r2, sq, sc, sg], r1: r1, r2: r2, sq: sq, sc: sc, sg: sg };
    }
  };
  function freeLayer(L) {
    var i;
    for (i = 0; i < L.srcs.length; i++) { try { L.srcs[i].stop(); } catch (e) { } try { L.srcs[i].disconnect(); } catch (e1) { } }
    for (i = 0; i < L.nodes.length; i++) { try { L.nodes[i].disconnect(); } catch (e2) { } }
    try { L.g.disconnect(); } catch (e3) { }
  }
  function need(name) {
    var L = layers[name];
    if (L) return L;
    L = LAYER[name](); L.zero = 0; L.lvl = 0;
    L.g.connect(out);
    for (var i = 0; i < L.srcs.length; i++) { try { L.srcs[i].start(ctx.currentTime, L.srcs[i].buffer ? Math.random() * 2.5 : 0); } catch (e) { } }
    layers[name] = L;
    return L;
  }
  function layer(name, lvl, info, t) {
    var L = layers[name];
    if (!(lvl > 0.0005)) {
      if (!L) return;
      if (L.lvl !== 0) { L.lvl = 0; set(L.g.gain, 0, t, info.tc || 0.5); }
      L.zero += info.dt;
      if (L.zero > 2.5) { freeLayer(L); delete layers[name]; }
      return;
    }
    if (!L) L = need(name);
    L.zero = 0; L.lvl = lvl;
    set(L.g.gain, lvl, t, info.tc || 0.45);
    if (L.tick) L.tick(info, t);
  }

  // ------------------------------------------------------------------ one-shots
  function room(t) { var k = 0, i; for (i = 0; i < ends.length; i++) if (ends[i] > t) ends[k++] = ends[i]; ends.length = k; return k < MAX_SHOTS; }
  // a voice: envelope → optional pan → dry bus (+ echo); everything disconnects itself when it ends
  function voice(t, a, peak, d, p, echo) {
    var g = ctx.createGain(), last = g;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + Math.max(0.002, a)); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, d));
    if (p) { last = pan(p); g.connect(last); }
    last.connect(out);
    if (echo > 0) { var e = gain(echo); last.connect(e); e.connect(echoIn); g._e = e; }
    g._l = last; ends.push(t + d);
    return g;
  }
  function done(src, g, extra) {
    src.onended = function () {
      try { src.disconnect(); g.disconnect(); if (g._l !== g) g._l.disconnect(); if (g._e) g._e.disconnect(); if (extra) extra.disconnect(); } catch (e) { }
    };
  }
  function tone(o) {   // {t,f,f2,slide,a,d,v,type,pan,echo}
    if (!room(o.t)) return;
    var g = voice(o.t, o.a || 0.004, o.v, o.d, o.pan, o.echo || 0), s = osc(o.type || 'sine', o.f);
    if (o.f2) { s.frequency.setValueAtTime(o.f, o.t); s.frequency.exponentialRampToValueAtTime(o.f2, o.t + (o.slide || o.d)); }
    s.connect(g); s.start(o.t); s.stop(o.t + o.d + 0.05); done(s, g);
    return s;
  }
  function burst(o) {  // {t,d,a,v,type,f,f2,Q,rate,kind,pan,echo}
    if (!room(o.t)) return;
    var g = voice(o.t, o.a || 0.002, o.v, o.d, o.pan, o.echo || 0), s = noiseSrc(o.kind, o.rate || 1), b = filt(o.type || 'bandpass', o.f, o.Q == null ? 1 : o.Q);
    if (o.f2) { b.frequency.setValueAtTime(o.f, o.t); b.frequency.exponentialRampToValueAtTime(o.f2, o.t + o.d); }
    s.connect(b); b.connect(g); s.start(o.t, Math.random() * 2.5); s.stop(o.t + o.d + 0.05); done(s, g, b);
  }
  var SHOT = {
    gull: function (t, v) {
      var p = rnd(-0.8, 0.8), n = 1 + Math.floor(rnd(1, 4)), f = rnd(1150, 1500), k;
      for (k = 0; k < n; k++) {
        tone({ t: t + k * 0.27, type: 'triangle', f: f * 1.25, f2: f * 0.78, a: 0.03, d: 0.24, v: 0.05 * v * (1 - k * 0.15), pan: p, echo: 0.15 });
        burst({ t: t + k * 0.27, f: f * 2.1, Q: 5, a: 0.03, d: 0.2, v: 0.03 * v, pan: p });
      }
    },
    lap: function (t, v) { burst({ t: t, kind: 'brown', type: 'bandpass', f: rnd(300, 480), f2: 170, Q: 1.4, a: 0.06, d: 0.45, v: 0.35 * v, pan: rnd(-0.6, 0.6) }); },
    creak: function (t, v) {   // rope / chain under load: a slow stick-slip
      var p = rnd(-0.7, 0.7), n = 5 + Math.floor(rnd(0, 6)), f = rnd(420, 640), k, tt = t;
      for (k = 0; k < n; k++) { burst({ t: tt, f: f * (1 + k * 0.03), Q: 14, d: 0.05, v: 0.5 * v * Math.sin(Math.PI * (k + 1) / (n + 1)), pan: p, echo: 0.2 }); tt += rnd(0.05, 0.1); }
    },
    chain: function (t, v) { var p = rnd(-0.7, 0.7), k, tt = t; for (k = 0; k < 4; k++) { tone({ t: tt, f: rnd(1500, 2700), d: 0.12, v: 0.03 * v, pan: p, echo: 0.3 }); tt += rnd(0.04, 0.11); } },
    bell: function (t, v, o) { // a far church: soft attack, few partials, long tail
      var f = (o && o.f) || 262, L = [[0.5, 0.5, 3.2], [1, 1, 2.8], [1.19, 0.5, 2], [2, 0.35, 1.4], [2.74, 0.16, 0.8]], k, p = (o && o.pan) || 0.3;
      for (k = 0; k < L.length; k++) tone({ t: t, f: f * L[k][0], a: 0.012, d: L[k][2], v: 0.05 * v * L[k][1], pan: p, echo: 0.25 });
    },
    drip: function (t, v) {
      var f = rnd(750, 1700), p = rnd(-0.9, 0.9);
      tone({ t: t, f: f, f2: f * 1.7, slide: 0.05, a: 0.002, d: 0.09, v: 0.16 * v, pan: p, echo: 0.9 });
    },
    cricket: function (t, v) { var f = rnd(4000, 4700), p = rnd(-0.9, 0.9), k; for (k = 0; k < 4; k++) tone({ t: t + k * 0.034, f: f, a: 0.006, d: 0.03, v: 0.035 * v, pan: p }); },
    rubble: function (t, v) { var p = rnd(-0.8, 0.8), k, tt = t; for (k = 0; k < 5; k++) { burst({ t: tt, f: rnd(500, 1300), Q: 3, d: 0.06, v: 0.12 * v * (1 - k * 0.15), pan: p, echo: 0.7 }); tt += rnd(0.05, 0.16); } },
    horn: function (t, v) { tone({ t: t, type: 'sawtooth', f: 87, a: 0.3, d: 2.4, v: 0.012 * v, pan: -0.4, echo: 0.6 }); tone({ t: t, f: 87.5, a: 0.3, d: 2.6, v: 0.12 * v, pan: -0.4, echo: 0.6 }); },
    drum: function (t, v) { tone({ t: t, f: 92, f2: 46, slide: 0.14, a: 0.004, d: 0.6, v: 0.34 * v, pan: -0.35, echo: 0.35 }); burst({ t: t, kind: 'brown', type: 'lowpass', f: 260, d: 0.22, v: 0.2 * v, pan: -0.35 }); },
    boom: function (t, v) { burst({ t: t, kind: 'brown', type: 'lowpass', f: 210, f2: 60, a: 0.02, d: 1.6, v: 0.9 * v, pan: rnd(-0.7, 0.7), echo: 0.4 }); },
    crackle: function (t, v) { burst({ t: t, f: rnd(1400, 4200), Q: 2.5, a: 0.001, d: rnd(0.012, 0.04), v: 0.28 * v, pan: rnd(-0.8, 0.8) }); },
    hover: function (t, v) {   // a hover car sweeps past, left to right or back
      if (!room(t)) return;
      var d = rnd(1.8, 2.8), g = ctx.createGain(), p = pan(0), o = osc('sawtooth', 150), lp = filt('lowpass', 700, 3), dir = Math.random() < 0.5 ? -1 : 1, f = rnd(110, 180);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 * v, t + d * 0.5); g.gain.linearRampToValueAtTime(0.0001, t + d);
      o.frequency.setValueAtTime(f * 1.12, t); o.frequency.setValueAtTime(f * 1.12, t + d * 0.4); o.frequency.linearRampToValueAtTime(f * 0.88, t + d * 0.62);
      if (p.pan) { p.pan.setValueAtTime(-0.9 * dir, t); p.pan.linearRampToValueAtTime(0.9 * dir, t + d); }
      o.connect(lp); lp.connect(g); g.connect(p); p.connect(out); g._l = p; ends.push(t + d);
      o.start(t); o.stop(t + d + 0.05); done(o, g, lp);
    },
    blip: function (t, v) { var f = [1320, 1760, 1980][Math.floor(Math.random() * 3)], p = rnd(-0.9, 0.9); tone({ t: t, f: f, d: 0.1, v: 0.022 * v, pan: p, echo: 0.5 }); tone({ t: t + 0.12, f: f * 1.5, d: 0.14, v: 0.018 * v, pan: p, echo: 0.5 }); },
    flap: function (t, v) {     // a loose sheet of metal: it beats faster while the gust holds it
      var p = clamp(st.wind + rnd(-0.4, 0.4), -0.9, 0.9), f = rnd(170, 260), n = 3 + Math.floor(rnd(0, 5)), k, tt = t, gap = rnd(0.16, 0.24);
      for (k = 0; k < n; k++) { burst({ t: tt, f: f * 2.1, Q: 1.6, a: 0.002, d: 0.09, v: 0.42 * v * (0.6 + 0.4 * Math.random()), pan: p, echo: 0.1 }); tone({ t: tt, type: 'triangle', f: f * (k % 2 ? 2.76 : 2.32), d: 0.2, v: 0.07 * v, pan: p }); tt += gap; gap *= rnd(0.72, 0.95); }
    },
    slam: function (t, v) { burst({ t: t, kind: 'brown', type: 'lowpass', f: 240, f2: 70, a: 0.09, d: 1.5, v: 0.8 * v, pan: rnd(-0.6, 0.6), echo: 0.35 }); burst({ t: t + 0.25, f: 2100, f2: 900, Q: 0.6, a: 0.25, d: 1.5, v: 0.07 * v, pan: rnd(-0.4, 0.4) }); },   // surf in the caves below
    shutter: function (t, v) { var p = rnd(-0.8, 0.8); burst({ t: t, f: 520, f2: 640, Q: 16, a: 0.1, d: 0.35, v: 0.35 * v, pan: p, echo: 0.3 }); burst({ t: t + 0.55, f: 330, Q: 1.5, d: 0.08, v: 0.4 * v, pan: p, echo: 0.4 }); },
    pigeon: function (t, v) { var p = rnd(-0.8, 0.8), k; for (k = 0; k < 7; k++) burst({ t: t + k * 0.075, f: 900 + k * 60, Q: 1.2, a: 0.012, d: 0.04, v: 0.22 * v * (1 - k * 0.1), pan: clamp(p + k * 0.06, -1, 1), echo: 0.4 }); },
    ratchet: function (t, v) { var p = rnd(-0.6, 0.6), n = 6 + Math.floor(rnd(0, 7)), k; for (k = 0; k < n; k++) burst({ t: t + k * 0.052, f: 2900, Q: 7, d: 0.02, v: 0.3 * v, pan: p, echo: 0.12 }); },
    spanner: function (t, v) { var p = rnd(-0.7, 0.7), f = rnd(1450, 1800), k; for (k = 0; k < 3; k++) { tone({ t: t + [0, 0.17, 0.27][k], f: f, d: 0.35, v: 0.05 * v * (1 - k * 0.3), pan: p, echo: 0.3 }); tone({ t: t + [0, 0.17, 0.27][k], f: f * 2.71, d: 0.14, v: 0.03 * v * (1 - k * 0.3), pan: p }); } },
    steam: function (t, v) { burst({ t: t, f: 4200, f2: 5200, Q: 0.7, a: 0.12, d: 1.3, v: 0.12 * v, pan: 0.45, echo: 0.1 }); },
    moan: function (t, v) { burst({ t: t, f: rnd(170, 215), f2: rnd(150, 190), Q: 24, a: 0.8, d: 2.4, v: 1.3 * v, pan: rnd(-0.5, 0.5), echo: 0.5 }); },                    // wind in a doorway of standing stones
    step: function (t, v) { var p = rnd(-0.6, 0.6), k; for (k = 0; k < 4; k++) burst({ t: t + k * 0.62, f: 760, Q: 2, d: 0.05, v: 0.2 * v * (0.7 + 0.1 * k), pan: clamp(p + k * 0.1, -1, 1), echo: 0.9 }); },
    cloth: function (t, v) { var p = rnd(-0.6, 0.6), k, tt = t; for (k = 0; k < 6; k++) { burst({ t: tt, f: rnd(420, 700), Q: 0.8, a: 0.01, d: 0.06, v: 0.2 * v, pan: p }); tt += rnd(0.07, 0.14); } },
    clink: function (t, v) { var f = rnd(1900, 2700), p = rnd(-0.7, 0.7); tone({ t: t, f: f, d: 0.25, v: 0.035 * v, pan: p, echo: 0.2 }); tone({ t: t + 0.03, f: f * 1.5, d: 0.12, v: 0.016 * v, pan: p }); },
    tick: function (t, v, o) { // the giant clock: wood and iron, tick higher than tock
      var hi = o && o.hi;
      burst({ t: t, f: hi ? 1900 : 1250, Q: 6, d: 0.05, v: 0.5 * v, echo: 0.5 });
      tone({ t: t, f: hi ? 640 : 430, d: 0.13, v: 0.13 * v, echo: 0.5 });
      tone({ t: t, f: hi ? 104 : 82, f2: 55, slide: 0.08, d: 0.22, v: 0.2 * v });
    },
    thunder: function (t, v) {
      burst({ t: t, f: 900, f2: 240, Q: 0.5, a: 0.01, d: 0.5, v: 0.35 * v * v, pan: rnd(-0.5, 0.5) });
      burst({ t: t + 0.04, kind: 'brown', type: 'lowpass', f: 420, f2: 60, a: 0.06, d: 3.2, v: 0.85 * v, pan: rnd(-0.5, 0.5), echo: 0.3 });
      burst({ t: t + rnd(0.5, 0.9), kind: 'brown', type: 'lowpass', f: 230, f2: 55, a: 0.25, d: 2.6, v: 0.5 * v, pan: rnd(-0.5, 0.5) });
    }
  };
  // Poisson-like timer: plays `name` every lo..hi seconds
  function every(name, lo, hi, v, t, o) {
    if (!(v > 0.01)) return;
    var n = st.nextAt[name];
    if (n == null) { st.nextAt[name] = t + rnd(0.15, 1) * hi; return; }
    if (t >= n) { SHOT[name](t + 0.02, v, o); st.nextAt[name] = t + rnd(lo, hi); }
  }

  // ------------------------------------------------------------------ places
  var TOWN_BELLS = [233, 262, 294, 196];
  var PLACE_OF = {
    coast: 'coast', harbour: 'harbour', cliffs: 'cliffs', city: 'town', night: 'night', desert: 'dunes', temple: 'stones', storm: 'plain',
    mine: 'mine', cave: 'cave', hypogeum: 'hypogeum', isole: 'sky', tempesta: 'skystorm', arca: 'ark',
    assedio: 'siege', futuro: 'neon', orologio: 'clock'
  };
  function placeOf(def) {
    var p = def && PLACE_OF[def.theme];
    if (p) return p;
    var w = def && def.world;
    return w === 4 ? 'clock' : (w === 3 ? 'sky' : (w === 2 ? 'cave' : 'inland'));
  }
  // PLACES[p](i, t, open, L): open = 1 outside, → 0 in a tunnel; L(name, level) sets a layer
  var PLACES = {
    coast: function (i, t, o, L) { L('sea', 0.24 * o); every('gull', 5, 13, 1.3 * o * i.day, t); if (i.hot) L('cicadas', 0.16 * o); },
    harbour: function (i, t, o, L) { L('sea', 0.14 * o); every('lap', 0.9, 2.6, 0.55 * o, t); every('creak', 4, 9, 0.5 * o, t); every('gull', 8, 18, 0.6 * o * i.day, t); every('horn', 24, 45, 0.5 * o, t); },
    cliffs: function (i, t, o, L) { L('breeze', 0.12 * o); if (i.sea) { L('sea', 0.1 * o); every('slam', 5, 10, 0.8 * o, t); } L('cicadas', (i.sea ? 0.16 : 0.34) * o * i.dry); every('gull', 10, 22, 0.5 * o * i.day * (i.sea ? 1 : 0), t); },
    inland: function (i, t, o, L) { L('cicadas', 0.42 * o * i.dry); L('breeze', 0.07 * o); },
    dunes: function (i, t, o, L) { L('breeze', 0.16 * o); L('sand', 0.05 * o); L('grains', 0.03 * o); L('cicadas', 0.1 * o * i.dry); every('flap', 14, 28, 0.35 * o, t); },
    stones: function (i, t, o, L) { L('cicadas', 0.26 * o * i.dry); L('breeze', 0.06 * o); every('moan', 6, 13, 0.7 * o, t); every('rubble', 20, 38, 0.25 * o, t); },
    plain: function (i, t, o, L) { L('breeze', 0.2 * o); if (i.sea) L('sea', 0.12 * o); },
    town: function (i, t, o, L) { L('breeze', 0.05 * o); L('cicadas', 0.09 * o * i.dry); bells(i, t, 1.5 * o); every('gull', 16, 32, 0.35 * o, t); every('pigeon', 9, 20, 0.6 * o * i.day, t); every('shutter', 12, 26, 0.5 * o, t); },
    night: function (i, t, o, L) { L('breeze', 0.05 * o); if (i.sea) L('sea', 0.13 * o); every('cricket', 0.25, 0.9, 1 * o * i.dry, t); bells(i, t, 1 * o); },
    mine: function (i, t, o, L) { L('cave', 0.3); every('drip', 0.7, 2.8, 0.7, t); every('creak', 7, 15, 0.55, t); every('rubble', 11, 24, 0.7, t); },
    cave: function (i, t, o, L) { L('cave', 0.34); every('drip', 0.35, 1.7, 1, t); every('rubble', 18, 36, 0.5, t); if (i.sea) every('lap', 1.2, 3, 0.6, t); },
    hypogeum: function (i, t, o, L) { L('deep', 0.17); L('cave', 0.16); every('drip', 1.6, 4.5, 0.65, t); },
    sky: function (i, t, o, L) { L('skywind', 0.13 * o); every('chain', 3, 8, 0.9 * o, t); every('creak', 6, 13, 0.55 * o, t); },
    skystorm: function (i, t, o, L) { L('skywind', 0.18 * o); every('chain', 2, 5, 1 * o, t); every('boom', 9, 20, 0.5, t); },
    ark: function (i, t, o, L) { L('machine', 0.07); L('skywind', 0.06 * o); every('creak', 5, 11, 0.7, t); every('chain', 5, 12, 0.6, t); },
    siege: function (i, t, o, L) {
      L('fire', 0.22 * (0.35 + 0.65 * o)); every('crackle', 0.05, 0.35, 0.7 * o, t); every('boom', 7, 17, 0.55, t);
      if (i.sea) L('sea', 0.07 * o);
      // far drums: a slow march, two bars on, two bars off
      var n = st.nextAt.march; if (n == null) n = st.nextAt.march = t + 1;
      if (t >= n) { var b = st.clockN++ % 16; if (b < 8 && b !== 3 && b !== 6) SHOT.drum(t + 0.02, (b % 4 === 0 ? 0.75 : 0.45) * (0.4 + 0.6 * o)); st.nextAt.march = Math.max(t, n) + 0.62; }
    },
    neon: function (i, t, o, L) { L('neon', 0.11); every('hover', 2.5, 7, 0.8 * (0.3 + 0.7 * o), t); every('blip', 3, 9, 0.8, t); },
    clock: function (i, t, o, L) {
      L('gears', 0.16); L('deep', 0.05);
      var n = st.nextAt.tick; if (n == null) n = st.nextAt.tick = t + 0.3;
      if (t >= n) { st.clockN++; SHOT.tick(t + 0.02, 0.62, { hi: st.clockN % 2 === 1 }); st.nextAt.tick = Math.max(t, n) + 1 / i.timeK; }   // the clock obeys the time fields
      every('chain', 7, 15, 0.5, t);
      if (st.clockN && st.clockN % 60 === 0 && st.bell !== st.clockN) { st.bell = st.clockN; SHOT.bell(t + 0.05, 1.1, { f: 98, pan: 0 }); }
    }
  };
  // the rooms and places that only the story has. i.n = level number of the scene (0 = unknown): the story changes how a place sounds.
  // power: 0 in the blackout (…30), comes and goes until 45, then 1
  function power(n, t) { return !n || n > 45 ? 1 : (n <= 30 ? 0 : (Math.sin(t * 1.7) + Math.sin(t * 0.61) > -0.5 ? 0.8 : 0)); }
  var ROOMS = {
    nero: function () { },
    cucina: function (i, t, o, L) {
      if (i.n === 59) return;                                               // Nonna is silent: so is her kitchen
      L('simmer', 0.13); if (!i.n || i.n < 58) L('leaves', 0.05); L('cable', 0.012 * i.pw); every('clink', 7, 16, 0.6, t);
      if (i.night) every('cricket', 0.6, 1.8, 0.4, t); else if (!i.n || i.n < 58) every('gull', 18, 34, 0.25, t);
    },
    officina: function (i, t, o, L) { L('breeze', 0.04); L('cable', 0.016 * i.pw); every('ratchet', 6, 13, 0.7, t); every('spanner', 11, 24, 0.6, t); every('chain', 9, 18, 0.6, t); if (i.night) every('cricket', 0.7, 2, 0.35, t); },
    cafe: function (i, t, o, L) { L('murmur', 0.09); L('cable', 0.01 * i.pw); every('clink', 1.6, 5, 1, t); every('steam', 9, 18, 0.9, t); if (i.sea) L('sea', 0.04); },
    mare: function (i, t, o, L) { L('sea', 0.26); every('lap', 0.7, 2, 0.8, t); every('creak', 3, 8, 0.6, t); every('gull', 7, 16, 0.7 * i.day, t); },
    strada: function (i, t, o, L) { L('breeze', 0.12); L('cicadas', 0.2 * i.day * i.dry); L('cable', 0.014 * i.pw); if (i.night) every('cricket', 0.3, 1, 0.9, t); },
    cielo: function (i, t, o, L) { L('skywind', 0.1); L('breeze', 0.08); every('cloth', 2.5, 6, 0.8, t); },
    chiesa: function (i, t, o, L) { L('cave', 0.12); every('step', 9, 18, 0.7, t); every('creak', 9, 20, 0.35, t); every('pigeon', 14, 30, 0.6, t); },
    serra: function (i, t, o, L) { L('leaves', 0.06); L('neon', 0.03); every('drip', 1.2, 4, 0.7, t); every('blip', 9, 20, 0.35, t); }
  };
  var OUTSIDE = { coast: 1, city: 1, harbour: 1, night: 1, cliffs: 1, desert: 1, temple: 1, mare: 1, strada: 1, cucina: 1, officina: 1, cielo: 1 };
  var SCENE = 0.62, inScene = { dt: 0.05 };
  function scene(o, dt) {
    if (!o) { if (st.scene) { st.scene = 0; st.set = ''; fadeOut(); lastCall = Math.min(lastCall, nowMs() - 251); } return; }
    if (settings().sound === false || !attach() || (ctx.state && ctx.state !== 'running')) return;
    var set1 = String(o.set || ''), t = ctx.currentTime, i = inScene, n = num(o.level, 0), tm = String(o.time || 'day'), w = String(o.weather || ''), want = {}, k, still;
    if (st.set !== set1 || !st.scene) { st.set = set1; st.nextAt = {}; st.bell = null; st.cutAt = t; }
    st.scene = lastCall = nowMs(); watchdog();
    i.dt = dt > 0 && dt < 0.25 ? dt : 0.05; i.tc = t - (st.cutAt || 0) < 0.4 ? 0.06 : 0.4; i.n = n; i.night = tm === 'night'; i.day = tm === 'night' || tm === 'dark' ? 0 : (tm === 'dusk' ? 0.4 : 1); i.pw = power(n, t);
    i.tunnel = 0; i.wet = 0; i.flash = 0; st.eye = o.eye ? 1 : 0; st.wind = clamp(1.4 * windOf(t, 1.3), -1, 1); i.gs = i.gust = clamp(0.5 + 0.55 * Math.abs(st.wind), 0, 1); i.sea = set1 !== 'desert' && set1 !== 'city'; i.hot = false; i.timeK = 1;
    if (!w && tm === 'storm' && /^(tempesta|cielo|isole|arca|mare)$/.test(set1)) w = 'storm';      // up there and at sea a storm has no sand
    i.wtype = /storm|rain|lightning/.test(w) ? (/rain/.test(w) ? 'rain' : 'storm') : (/dust|sand/.test(w) || set1 === 'storm' || (!w && tm === 'storm') ? 'dust' : 'clear'); i.wk = i.wtype === 'clear' ? 0 : clamp(num(o.weatherK, 0.5), 0, 1); i.dry = /rain|storm/.test(i.wtype) ? 0 : (tm === 'overcast' ? 0.3 : i.day);
    var L = function (nm, v) { if (v > (want[nm] || 0)) want[nm] = v; };
    still = o.frozen || (n >= 71 && n <= 74 && OUTSIDE[set1]);              // the hour that does not pass: no wind, no gull, no pot
    if (still) L('deep', 0.035); else { (ROOMS[set1] || PLACES[PLACE_OF[set1]] || PLACES.inland)(i, t, 1, L); if (n > 45 && /city|harbour|night/.test(set1)) L('cable', 0.01); weather(i, t, L); }
    var cover = i.wtype === 'dust' || i.wtype === 'storm' ? 1 - 0.7 * i.wk * (1 - st.eye) : 1;        // the storm covers the place
    for (k = 0; k < ALL.length; k++) layer(ALL[k], (want[ALL[k]] || 0) * (STORMY[ALL[k]] ? 1 : cover), i, t);
    set(out.gain, LEVEL * SCENE * clamp(num(o.k, 1), 0, 1) * st.focus * (t < st.hush ? 0 : 1), t, t < st.hush ? 0.03 : 0.12);
  }
  // church bells far away: every 25–50 s a short peal of 3–6 strokes
  function bells(i, t, v) {
    var n = st.nextAt.peal;
    if (n == null) { st.nextAt.peal = t + rnd(3, 14); return; }
    if (t < n || !(v > 0.02)) return;
    if (!st.bell || typeof st.bell !== 'object' || st.bell.left <= 0) st.bell = { f: TOWN_BELLS[Math.floor(Math.random() * TOWN_BELLS.length)], pan: rnd(-0.7, 0.7), left: 3 + Math.floor(rnd(0, 4)) };
    SHOT.bell(t + 0.02, v, st.bell); st.bell.left--;
    st.nextAt.peal = t + (st.bell.left > 0 ? 1.35 : rnd(25, 50));
  }

  // ------------------------------------------------------------------ terrain
  // body: [lowpass Hz, level, noise rate]; grain: [bandpass Hz, Q, level, noise rate]; ev: metres between texture hits;
  // hard = squeals when skidding; thud: [f, f2, seconds, level, grit Hz, grit level]
  var SURF = {
    asphalt:  { body: [170, 0.55, 0.9], grain: [800, 0.7, 0.04, 0.9], hard: 1, thud: [120, 55, 0.2, 0.4, 900, 0.12] },
    stone:    { body: [230, 0.6, 1], grain: [1500, 0.8, 0.045, 1], hard: 1, ev: 1.4, hit: 'joint', thud: [150, 65, 0.18, 0.4, 1700, 0.2] },
    rock:     { body: [300, 0.7, 1], grain: [2000, 0.8, 0.06, 0.8], hard: 0.7, ev: 0.9, hit: 'pebble', thud: [165, 70, 0.17, 0.42, 2300, 0.25] },
    gravel:   { body: [260, 0.4, 1], grain: [2700, 0.7, 0.075, 0.55], hard: 0, ev: 0.35, hit: 'pebble', thud: [130, 60, 0.18, 0.3, 2900, 0.4] },
    dirt:     { body: [200, 0.65, 0.8], grain: [520, 0.8, 0.07, 0.7], hard: 0, ev: 1.2, hit: 'pebble', thud: [105, 50, 0.22, 0.45, 600, 0.2] },
    sand:     { body: [140, 0.3, 0.7], grain: [4600, 0.6, 0.05, 0.8], hard: 0, thud: [90, 45, 0.2, 0.3, 3600, 0.28] },
    mud:      { body: [330, 0.8, 0.5], grain: [430, 2.2, 0.2, 0.4], hard: 0, ev: 0.55, hit: 'squelch', thud: [95, 48, 0.25, 0.42, 420, 0.5] },
    wood:     { body: [260, 0.8, 1], grain: [560, 2.5, 0.13, 0.9], hard: 0.5, ev: 0.7, hit: 'plank', thud: [185, 95, 0.22, 0.42, 520, 0.35] },
    metal:    { body: [190, 0.6, 1], grain: [2200, 6, 0.13, 1], hard: 1, ev: 1.6, hit: 'plate', thud: [140, 70, 0.2, 0.35, 1500, 0.2] },
    water:    { body: [420, 0.5, 0.8], grain: [2500, 0.5, 0.11, 0.9], hard: 0, ev: 0.9, hit: 'splash', thud: [110, 55, 0.2, 0.25, 1800, 0.6] },
    conveyor: { body: [150, 0.6, 1], grain: [1150, 5, 0.14, 1], hard: 0.8, ev: 0.5, hit: 'link', thud: [140, 70, 0.2, 0.35, 1400, 0.25] }
  };
  var HIT = {
    joint: function (t, v, f) { burst({ t: t, kind: 'brown', type: 'bandpass', f: 260 * f, Q: 1.5, d: 0.05, v: 0.4 * v }); },
    pebble: function (t, v, f) { burst({ t: t, f: rnd(1500, 4200) * f, Q: 4, a: 0.001, d: 0.022, v: 0.26 * v, pan: rnd(-0.4, 0.4) }); },
    squelch: function (t, v) { burst({ t: t, f: rnd(260, 420), f2: rnd(700, 1100), Q: 5, a: 0.012, d: 0.1, v: 0.5 * v }); },
    plank: function (t, v, f) { tone({ t: t, f: rnd(170, 215) * f, f2: 120, slide: 0.06, a: 0.002, d: 0.09, v: 0.17 * v }); burst({ t: t, f: 760 * f, Q: 5, d: 0.035, v: 0.34 * v }); },
    plate: function (t, v, f) { tone({ t: t, f: 620 * f, d: 0.16, v: 0.035 * v, echo: 0.2 }); tone({ t: t, f: 1490 * f, d: 0.1, v: 0.024 * v }); burst({ t: t, f: 950, Q: 3, d: 0.04, v: 0.2 * v }); },
    splash: function (t, v) { burst({ t: t, f: rnd(900, 1500), f2: 3200, Q: 0.7, a: 0.02, d: 0.22, v: 0.35 * v, pan: rnd(-0.4, 0.4) }); },
    link: function (t, v) { burst({ t: t, f: 1900, Q: 7, a: 0.001, d: 0.03, v: 0.35 * v }); }
  };
  var BASE = {
    coast: 'stone', city: 'stone', harbour: 'stone', night: 'asphalt', temple: 'dirt', cliffs: 'dirt', desert: 'sand', storm: 'asphalt',
    mine: 'gravel', cave: 'rock', hypogeum: 'rock', isole: 'stone', tempesta: 'stone', arca: 'metal', assedio: 'dirt', futuro: 'asphalt', orologio: 'metal'
  };
  var BASE_ID = { golden_bay: 'sand', ramla: 'sand', anchor_bay: 'sand', mellieha: 'sand', ta_qali: 'asphalt', pioggia_ta_qali: 'asphalt', hal_far_cielo: 'asphalt', dwejra: 'rock', clessidra: 'sand', serra_robot: 'metal', sliema: 'asphalt', valletta: 'stone', gzira: 'asphalt', xlendi: 'stone' };
  var SOLID = { bridge: 'wood', ramp: 'wood', car_wreck: 'metal', boulder: 'rock', rock: 'rock', block: 'stone', wall: 'stone', stairs: 'stone', temple_stone: 'stone' };
  var road = { lev: null, base: 'stone', tun: [], wood: [], zones: [], belts: [], solids: [] };
  function readRoad(lev, def) {
    var i, o, k, x0, x1, y1, L = lev || {};
    road = { lev: lev, base: (def && (BASE_ID[def.id] || BASE[def.theme])) || 'stone', tun: [], wood: [], zones: [], belts: [], solids: [], eye: [] };
    if (L.marks && L.marks.occhio != null) { x1 = L.marks.occhio + 300; for (i = 0; i < (L.objects || []).length; i++) { o = L.objects[i]; if (o.type === 'windzone' && !o.fan && o.x > L.marks.occhio) x1 = Math.min(x1, o.x - (o.w || 0) / 2); } road.eye.push([L.marks.occhio, x1]); }      // the calm middle of the cyclone
    for (i = 0; i < (L.features || []).length; i++) {
      o = L.features[i];
      if (o.type === 'tunnel') road.tun.push([o.x0, o.x1, o.style]);
      else if (o.type === 'bridge') road.wood.push([o.x0, o.x1, def && (def.theme === 'arca' || def.theme === 'futuro' || def.theme === 'orologio') ? 'metal' : 'wood']);
    }
    for (i = 0; i < (L.objects || []).length; i++) { o = L.objects[i]; if (o.type === 'surface') road.zones.push([o.x - o.w / 2, o.x + o.w / 2, SURF[o.kind] ? o.kind : 'rock']); }
    for (i = 0; i < (L.belts || []).length; i++) road.belts.push([L.belts[i].x0, L.belts[i].x1]);
    for (i = 0; i < (L.solids || []).length; i++) {
      o = L.solids[i]; if (!o || !o.poly || o.ceiling || !SOLID[o.kind]) continue;
      x0 = 1e9; x1 = -1e9; y1 = -1e9;
      for (k = 0; k < o.poly.length; k++) { x0 = Math.min(x0, o.poly[k][0]); x1 = Math.max(x1, o.poly[k][0]); y1 = Math.max(y1, o.poly[k][1]); }
      road.solids.push([x0, x1, y1, SOLID[o.kind], Math.min.apply(null, o.poly.map(function (p) { return p[1]; }))]);
    }
  }
  function within(list, x) { for (var i = 0; i < list.length; i++) if (x >= list[i][0] && x <= list[i][1]) return list[i]; return null; }
  function surfaceAt(x, yb, state) {
    var L = road.lev || {}, i, s, z;
    if (state && state.skimming) return 'water';
    if (yb != null && L.waterY != null && yb < L.waterY - 0.05) return 'water';
    if (within(road.belts, x)) return 'conveyor';
    if (yb != null) for (i = 0; i < road.solids.length; i++) { s = road.solids[i]; if (x >= s[0] - 0.1 && x <= s[1] + 0.1 && yb >= s[4] - 0.1 && yb <= s[2] + 0.25) return s[3]; }
    z = within(road.wood, x); if (z) return z[2];
    z = within(road.zones, x); if (z) return z[2];
    return road.base;
  }

  function terrain(state, i, t) {
    var W = state.wheels || [], g = false, sp = Math.abs(num(state.speed, 0)), slip = 0, k, w, om, wh = null;
    for (k = 0; k < 2; k++) {
      w = W[k]; if (!w) continue;
      if (st.wAng[k] != null && i.dt > 0.004) { om = (w.angle - st.wAng[k]) / i.dt; if (w.onGround && Math.abs(om) < 400) slip = Math.max(slip, Math.abs(num(state.speed, 0) + om * num(w.r, 0.33))); }
      st.wAng[k] = w.angle;
      if (w.onGround) { g = true; if (!wh) wh = w; }
    }
    var x = wh ? wh.x : num(state.x, 0), name = wh ? surfaceAt(wh.x, wh.y - num(wh.r, 0.33), state) : (st.surface || road.base), S = SURF[name] || SURF.stone;
    st.surface = name;
    var moving = name === 'conveyor' ? Math.max(sp, 3) : sp, v = g ? clamp(moving / 22, 0, 1) : 0, lv = Math.pow(v, 0.7) * (g ? 1 : 0);
    // short dropouts of ground contact on bumps should not chop the sound
    st.roll += (lv - st.roll) * (1 - Math.exp(-i.dt * (lv > st.roll ? 14 : 9)));
    var wetK = i.wet * (name === 'sand' || name === 'mud' || i.tunnel > 0.6 ? 0 : 1);
    if (st.roll > 0.004 || layers.roll) {
      layer('roll', st.roll > 0.004 ? (i.ord == null ? 1 : i.ord) * (RB.bikeSound ? RB.bikeSound.roll : 1) * (i.wtype === 'dust' || i.wtype === 'storm' ? 1 - 0.55 * i.wk * (1 - st.eye) : 1) : 0, i, t);          // tyres that hover or do not exist roll silently
      var R = layers.roll;
      if (R && st.roll > 0.004) {
        set(R.f1.frequency, S.body[0] * (0.75 + 0.9 * v), t, 0.06); set(R.g1.gain, 0.32 * S.body[1] * st.roll, t, 0.05);
        // a wet road hisses: brighter and wider spray on top of the surface's own grain
        set(R.f2.frequency, (S.grain[0] * (1 - wetK) + 3300 * wetK) * (0.7 + 0.6 * v), t, 0.06); set(R.f2.Q, S.grain[1] * (1 - 0.7 * wetK), t, 0.08);
        set(R.g2.gain, 2.1 * (S.grain[2] + 0.045 * wetK) * st.roll, t, 0.05);
        set(R.a.playbackRate, S.body[2] * (0.7 + 0.6 * v), t, 0.08); set(R.b.playbackRate, S.grain[3] * (0.75 + 0.5 * v), t, 0.08);
      }
    }
    // texture hits by distance travelled (at most ~14 per second)
    if (g && S.ev && moving > 0.6 && !(i.ord < 0.3) && !(RB.bikeSound && RB.bikeSound.roll < 0.05)) {
      st.trav += moving * i.dt;
      var step = Math.max(S.ev, moving / 14);
      if (st.trav >= step) { st.trav = 0; HIT[S.hit](t + rnd(0.004, 0.03), clamp(0.3 + v, 0.3, 1) * 0.8, rnd(0.92, 1.08)); }
    }
    // skid: spinning / locked tyres, or hard braking at speed
    var brk = 0; try { brk = num(RB.input && RB.input.brake, 0); } catch (e) { brk = 0; }
    var sk = g && !state.crashed && !(i.ord < 0.3) ? clamp((slip - 2.2) / 7, 0, 1) : 0;
    if (g && brk > 0.5 && !(i.ord < 0.3) && sp > 4 && num(state.speed, 0) > 0) sk = Math.max(sk, clamp((sp - 4) / 14, 0, 0.75));
    st.skid += (sk - st.skid) * (1 - Math.exp(-i.dt * (sk > st.skid ? 16 : 9)));
    if (st.skid > 0.02 || layers.skid) {
      layer('skid', st.skid > 0.02 ? 1 : 0, i, t);
      var K = layers.skid;
      if (K && st.skid > 0.02) {
        var hard = S.hard * (1 - 0.65 * wetK);
        set(K.sq.gain, 0.55 * hard * st.skid, t, 0.04); set(K.sg.gain, (0.34 - 0.24 * hard) * st.skid, t, 0.04);
        set(K.sc.frequency, name === 'gravel' || name === 'sand' ? 2300 : (name === 'mud' ? 380 : 1000), t, 0.05);
        var f = 880 + 420 * st.skid + 50 * Math.sin(t * 31); set(K.r1.frequency, f, t, 0.04); set(K.r2.frequency, f * 1.49, t, 0.04);
      }
    }
    return x;
  }

  function thud(e) {
    if (!out || !ctx || nowMs() - lastCall > 400) return;
    var S = SURF[st.surface] || SURF.stone, T = S.thud, k = clamp(num(e && e.impact, 4) / 9, 0.15, 1), t = ctx.currentTime + 0.005;
    tone({ t: t, f: T[0], f2: T[1], slide: T[2] * 0.6, a: 0.003, d: T[2] + 0.08, v: 0.7 * T[3] * k, echo: st.tunnel * 0.5 });
    burst({ t: t, f: T[4], Q: 0.9, d: T[2] + 0.05, v: 0.8 * T[5] * k, echo: st.tunnel * 0.5 });
    if (S.hit === 'plank' || S.hit === 'plate' || S.hit === 'splash') HIT[S.hit](t + 0.02, 0.6 + 0.6 * k, 0.85);
  }

  // ------------------------------------------------------------------ weather
  function weather(i, t, L) {
    var ty = i.wtype, k = i.wk, o = 1 - i.tunnel;
    L('rain', (ty === 'rain' ? 0.17 : (ty === 'storm' ? 0.27 : 0)) * k);
    if (ty === 'snowash') L('sand', 0.05 * k);
    if (ty === 'dust' || ty === 'storm') {     // the storm: wind that moves, grains, loose metal. In the eye it is almost still: single grains fall
      var e = 1 - 0.94 * st.eye, dust = ty === 'dust', s = gustNow(i);
      var kk = Math.pow(k, 0.7) * e; L('stormwind', (dust ? 0.8 : 0.42) * kk); if (dust) { L('sand', 0.62 * kk); L('grains', Math.max(0.6 * kk, 0.05 * st.eye)); }
      if (s > 0.72 && t > st.flapAt && o > 0.4) { st.flapAt = t + rnd(1.6, 4); if (e > 0.5) { SHOT.flap(t + 0.03, 0.9 * k * o); if (Math.random() < 0.5) SHOT.chain(t + rnd(0.2, 0.7), 1.3 * k * o); } }
    } else st.eye = 0;
    if (ty === 'embers') every('crackle', 0.06, 0.3, 0.8 * k * (0.3 + 0.7 * o), t);
    if (ty === 'fog' && i.sea) every('horn', 15, 28, 0.8 * k * o, t);
    // lightning → thunder after 0.25–1.6 s; the later, the softer
    if (i.flash > 0.45 && st.flash <= 0.45) { var d = rnd(0.25, 1.6); SHOT.thunder(t + d, clamp(1.05 - d * 0.4, 0.3, 1) * (1 - 0.45 * i.tunnel)); }
    st.flash = i.flash;
  }

  // ------------------------------------------------------------------ update
  var ALL = ['sea', 'cicadas', 'breeze', 'cave', 'deep', 'skywind', 'machine', 'fire', 'neon', 'gears', 'rain', 'sand', 'simmer', 'leaves', 'cable', 'murmur', 'stormwind', 'grains', 'wall', 'air', 'trucks'];
  var STORMY = { stormwind: 1, grains: 1, sand: 1, rain: 1 };
  function update(state, dt, session) {
    if (state && RB.bikeSound) RB.bikeSound.update(state, dt, session || (RB.game && RB.game.session));      // the bike itself
    if (state && RB.soundStory) RB.soundStory.update(state, dt, session || (RB.game && RB.game.session));
    if (!state && st.scene && nowMs() - st.scene < 300 && settings().sound !== false) return;          // a scene or film owns the place
    if (!state || settings().sound === false) { fadeOut(); lastCall = Math.min(lastCall, nowMs() - 251); return; }   // the watchdog frees the nodes
    if (!attach() || (ctx.state && ctx.state !== 'running')) return;
    dt = (dt > 0 && dt < 0.25) ? dt : 0.016;
    lastCall = nowMs(); watchdog();
    var s = session || (RB.game && RB.game.session) || null, def = (s && s.def) || {}, t = ctx.currentTime;
    var lev = (s && s.sim && s.sim.level) || (s && s.level) || null;
    if (lev !== road.lev) {
      readRoad(lev, def); st.nextAt = {}; st.clockN = 0; st.bell = null; st.tunnel = 0; st.trav = 0; st.wAng = [null, null]; st.roll = 0; st.skid = 0;
    }
    var W = (RB.weather && RB.weather.state) || {}, x = num(state.x, 0);
    var under = def.world === 2, inT = within(road.tun, x) ? 1 : (under ? 0.6 : (def.theme === 'orologio' ? 0.4 : 0));
    st.tunnel += (inT - st.tunnel) * (1 - Math.exp(-dt * 5));
    var place = placeOf(def), wt = String(W.type || 'clear'), wk = wt === 'clear' ? 0 : clamp(num(W.k, 0), 0, 1), rainy = (wt === 'rain' || wt === 'storm') ? wk : 0;
    st.place = place;
    var inn = clamp(under ? 0 : st.tunnel, 0, 1);
    var info = {
      dt: dt, tunnel: under ? 1 : inn, wtype: wt, wk: wk, wet: clamp(num(W.wet, 0), 0, 1), gust: clamp(Math.abs(num(W.gust, 0)), 0, 1), flash: num(W.flash, 0),
      sea: def.sea != null, day: 1 - 0.8 * rainy, dry: (1 - rainy) * (wt === 'heat' ? 1.35 : 1), hot: wt === 'heat', timeK: clamp(num(state.timeK, 1), 0.3, 2)
    };
    var peak = { dust: 1.6, storm: 1.4, snowash: 0.5, embers: 0.4 }[wt] || 1; st.wind = wk > 0.02 ? clamp(1.4 * num(W.gust, 0) / (peak * wk), -1, 1) : 0; info.gs = clamp(0.25 + 0.8 * Math.abs(st.wind), 0, 1) * (0.5 + 0.5 * wk);
    st.eye += ((within(road.eye, x) ? 1 : 0) - st.eye) * (1 - Math.exp(-dt * 1.4));
    // several sources may ask for the same layer: the loudest wins, the rest go silent
    var want = {}, k;
    var L = function (n, v) { if (v > (want[n] || 0)) want[n] = v; };
    var mom = st.mom, ord = mom ? 1 - clamp(num(mom.still, 0), 0, 1) : 1, own = {};          // a great moment: how much of the ordinary world is left
    st.ord = ord; info.ord = ord; if (mom) ord *= 1 - clamp(num(mom.calm, 0), 0, 1); st.air = ord;          // calm: the weather holds its breath, the bike does not
    if (mom && mom.roar > 0.02) info.gs = Math.max(info.gs, clamp(0.45 + 0.35 * mom.roar + 0.2 * Math.sin(t * 1.3) * Math.sin(t * 0.47), 0, 1));
    (PLACES[place] || PLACES.inland)(info, t, (1 - inn) * ord, L);
    if (/town|harbour|night/.test(place) && RB.soundStory && RB.soundStory.level(def.id) > 45) L('cable', 0.012);        // the light is back
    if (inn > 0.05 && !under) { L('cave', 0.2 * inn); every('drip', 1, 3.5, 0.55 * inn, t); }
    if (mom && mom.id === 'storm') info.flash = 0;          // its lightning brings its own thunder
    weather(info, t, L);
    var cover = info.wtype === 'dust' || info.wtype === 'storm' ? 1 - 0.7 * info.wk * (1 - st.eye) : 1;        // the storm covers the place
    if (mom) { own.wall = 0.95 * num(mom.rumble, 0); own.air = 0.27 * num(mom.air, 0); own.trucks = 0.8 * num(mom.trucks, 0); own.stormwind = 1.15 * num(mom.roar, 0); own.sand = 0.8 * num(mom.roar, 0); own.grains = 0.95 * num(mom.grit, 0); info.tc = mom.tc; }
    for (k = 0; k < ALL.length; k++) layer(ALL[k], Math.max((want[ALL[k]] || 0) * (STORMY[ALL[k]] ? 1 : cover) * ord, own[ALL[k]] || 0), info, t);
    info.tc = 0; terrain(state, info, t);
    var duck = (s && s.quiz) ? 0.4 : 1;
    if (state.crashed) duck *= 0.7; if (state.finished) duck *= 0.7;
    set(out.gain, LEVEL * duck * st.focus * (t < st.hush ? 0 : 1), t, t < st.hush ? 0.03 : 0.15);
    if (!wired && RB.bus && RB.bus.on) { wired = true; RB.bus.on('land', function (e) { try { thud(e); } catch (e2) { } }); }
  }

  RB.ambience = {
    update: function (state, dt, session) { try { update(state, dt, session); } catch (e) { if (root.console && !st.err) { st.err = 1; console.error('[ambience]', e); } } },
    scene: function (o, dt) { try { scene(o, dt); } catch (e) { if (root.console && !st.err) { st.err = 1; console.error('[ambience]', e); } } },
    hush: function (sec) { if (ctx) st.hush = ctx.currentTime + clamp(num(sec, 1), 0, 6); },
    moment: function (o) { st.mom = o || null; if (!o) st.ord = 1; },          // {id, still, near, rumble, roar, grit, air, tc} 0..1 each, every frame; null = over
    focus: function (k) { st.focus = clamp(num(k, 1), 0.1, 1); },
    stop: function () { try { fadeOut(); lastCall = nowMs() - 2000; if (watch == null) kill(); } catch (e) { } },
    get tunnel() { return st.tunnel; },
    get place() { return st.place; },
    get surface() { return st.surface; },
    get set() { return st.set; },
    get open() { return ctx && ctx.currentTime < st.hush ? 0 : st.focus * (st.ord == null ? 1 : st.ord); },        // 0 = silence, < 1 = inner sound: bike-sound.js steps back with the place
    get still() { return st.mom ? 1 - num(st.air, 1) : 0; },          // for the riding wind (audio.js): 1 = none
    get motor() { return st.mom ? num(st.ord, 1) : 1; },          // for the motor (bike-sound.js)
    get wind() { return { dir: st.wind, eye: st.eye }; },        // −1..1 from the left / right, for pictures that want to move with the sound
    get active() { var n = 0, k; for (k in layers) n++; return { layers: n, shots: ends.length, built: !!out }; },   // tests / debug
    placeOf: placeOf,
    surfaceAt: function (level, def, x, yBottom) { if (road.lev !== level) readRoad(level, def); return surfaceAt(x, yBottom); },
    SURFACES: Object.keys(SURF)
  };
})();
