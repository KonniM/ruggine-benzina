/* setpiece.js — RB.setpiece: the huge moments inside a ride (the great leap, the sandstorm).
   Physics owns the rules (level.leap -> sim.state.leap); this file owns the show: real-time phases, slow motion, wide camera, black bars, the word.
   Bus: 'setpiece' {id, phase, t}: t = real seconds until the next phase. RB.game.session.setpiece = {id, phase, k, wind} while one runs, else null.
   core.js calls tick(session, dt) -> time factor; render.js calls cam(st, dt, aspect, portrait) -> {e, x, y, vis, ay, bars} or null. */
(function (root) {
  'use strict';
  var RB = root.RB = root.RB || {}, DOC = root.document;
  var A = null;                                   // the running show: {s, id, phase, t, ...}
  var CAM = { e: 0, x: 0, y: 0, vis: 40, ax: 0.5, ay: 0.5, color: null, bars: 0, fade: 0 };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function calm() {
    try { var o = RB.save && RB.save.settings; if (o && o.reducedMotion) return true; return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function emit(phase, t, more) {
    var e = { id: A.id, phase: phase, t: Math.round(t * 100) / 100 }, k;
    for (k in more || {}) e[k] = more[k];
    A.phase = phase; A.pt = 0; A.until = t;
    RB.bus.emit('setpiece', e);
  }

  // ------------------------------------------------------------------ the great leap
  var SLOW = 0.42, known = {};
  function done(s) { var id = s.def && s.def.id, q = RB.save && RB.save.levels && RB.save.levels[id]; return !!(known[id] || q && q.done); }
  var GLASS = 1.1;
  // time factor over the flight (u 0..1): full speed off the ramp, slow through the middle, back before the wheels touch
  // slow the first time; about 4 s when the player knows the leap already; no slow motion at all with reduced motion
  function flightK(u) { var lo = calm() ? 1 : A && A.quick ? 0.76 : SLOW; return 1 - (1 - lo) * smooth(u / 0.26) * smooth((1 - u) / 0.24); }
  function flightReal(T) { var s = 0, i; for (i = 0; i < 60; i++) s += T / 60 / flightK((i + 0.5) / 60); return s; }
  function leap(s, L, st, dt) {
    var q = st.leap, k = 1, u;
    if (!A || A.s !== s || A.id !== 'leap') {
      if (st.x < L.glassX || st.x > L.x1 || q.s >= 3 || st.crashed) return 1;
      A = { s: s, id: 'leap', phase: '', pt: 0, until: 0, wide: 0, bars: 0, u: 0, seen: q.n, quick: done(s) || !!L.look };
      if (!L.broken && !L.look) { L.broken = true; emit('glass', GLASS); } else emit('runup', runT(L, st));
    }
    A.pt += dt;
    if (st.crashed) { end(s); return 1; }
    if (A.phase === 'glass') { k = calm() ? 1 : 0.35 + 0.65 * smooth((A.pt - GLASS * 0.62) / (GLASS * 0.38)); if (A.pt >= GLASS) emit('runup', runT(L, st)); }
    if (A.phase === 'short') { if (q.s === 0) emit('runup', runT(L, st)); }
    else if (q.s === 2) { A.u = 0; word('Quasi!', 'Fast!', '\u00a1Casi!'); emit('short', q.hang); }
    else if (q.s === 1) {
      if (A.phase !== 'takeoff') { if (q.n > 0) A.quick = true; A.real = flightReal(q.T); emit('takeoff', A.real); }
      A.u = u = clamp(q.t / Math.max(0.5, q.T), 0, 1); k = flightK(u);
    } else if (q.s === 3 && A.phase === 'takeoff') { if (s.def) known[s.def.id] = 1; emit('land', 1.5, { impact: q.impact }); word('Che volo!', 'Was f\u00fcr ein Flug!', '\u00a1Qu\u00e9 vuelo!'); if (RB.render && RB.render.shake && !calm()) { try { RB.render.shake(12); } catch (e) { /* only a shake */ } } }
    if (A.phase === 'land' && A.pt >= 1.5) { emit('end', 0); end(s); return 1; }
    // falling short: black, the rider on the ledge, black, back at the run-up
    A.fade = q.s === 2 ? Math.max(1 - smooth(A.pt / 0.35), smooth((A.pt - A.until + 0.3) / 0.25)) : A.phase === 'runup' && q.n > 0 ? 1 - smooth(A.pt / 0.35) : 0;
    if (st.x > L.x0 && st.x < L.x1 && q.s < 2) A.fade = Math.max(A.fade, clamp((L.y0 - 2.5 - st.y) / 3.2, 0, 1) * (st.x < L.x1 - 1 ? 1 : 0));
    var fly = A.phase === 'takeoff', want = fly ? 1 : 0;
    A.bars += clamp(want - A.bars, -dt / 0.7, dt / 0.45);
    if (calm() && A.real) { var ct = fly ? Math.min(A.pt, Math.abs(A.real - 0.35 - A.pt)) : 1; if (fly) A.fade = Math.max(A.fade, 1 - smooth(ct / 0.3)); }      // reduced motion: a short fade instead of the flight of the camera
    // the camera leaves with the wheels, stays far away and falls back onto the rider in the last part of the flight
    if (calm()) A.wide = fly && A.pt < A.real - 0.35 ? 1 : 0;
    else if (fly) A.wide = smooth(A.pt / (A.quick ? 0.9 : 1.5)) * smooth((A.real - A.pt) / (A.quick ? 0.7 : 0.9) + 0.12); else A.wide = Math.max(0, A.wide - dt / 0.5);
    s.setpiece = { id: 'leap', phase: A.phase, k: fly ? A.u : A.phase === 'land' ? 1 : 0, wind: fly ? 1 : 0.4 };
    quiet(fly);
    return k;
  }
  function runT(L, st) { return clamp((L.x0 - st.x) / Math.max(8, (Math.max(st.vx, 6) + 16) / 2), 1, 12); }

  // ------------------------------------------------------------------ the sandstorm
  // seen (the wall stands behind the rider) -> chase -> inside (flashes, one jump) -> burst. Rules: physics.js (state.storm)
  var SEEN = 3.2, SHAPES = ['wreck', 'statue', 'giant'];
  function flash(st, shape, len) {
    A.fl = len; A.flN = len; A.sh = shape;
    RB.bus.emit('setpiece', { id: 'storm', phase: 'flash', shape: shape >= 0 ? SHAPES[shape] : null, t: len });
  }
  function storm(s, g, st, dt) {
    var q = st.storm, k = 1, v = Math.max(5, st.vx || 0);
    if (!A || A.s !== s || A.id !== 'storm') {
      if (q.s < 1 || q.s > 2 || st.crashed) return 1;
      A = { s: s, id: 'storm', phase: '', pt: 0, until: 0, e: 0, vis: 30, ax: 0.4, fl: 0, flN: 1, sh: -1, next: 1.25, n: 0, inT: 0, bars: 0, glow: 0, hint: false, air: false };
      emit('seen', SEEN);
    }
    A.pt += dt;
    if (st.crashed || q.s === 0) { st.stormIn = null; end(s); return 1; }
    if (A.phase === 'seen' && A.pt >= SEEN) emit('chase', clamp((g.xi - st.x) / v, 1, 40));
    if (q.s === 1) {
      if (q.caught && !A.caught && A.phase === 'chase') { A.caught = true; emit('caught', 2); word('Pi\u00f9 veloce!', 'Schneller!', '\u00a1M\u00e1s r\u00e1pido!'); }
      if (A.phase === 'caught' && !q.caught) { A.caught = false; emit('chase', clamp((g.xi - st.x) / v, 1, 40)); }
    }
    if (q.s === 2) {
      if (A.phase === 'seen' || A.phase === 'chase' || A.phase === 'caught') { emit('inside', clamp((g.lip - st.x) / v, 1, 20)); A.inT = 0; }
      A.inT += dt; A.next -= dt;
      // the ramp is announced: a flash shows it, and the word says what to do
      if (!A.hint && (g.lip - st.x) / v < 1.9 && st.x < g.lip && A.fl <= 0) { A.hint = true; if (A.inT > 1.2) flash(st, -1, 0.7); word('Tieni il gas!', 'Bleib auf dem Gas!', '\u00a1No sueltes el gas!'); A.next = 9; }
      if (A.phase === 'inside' && !A.air && st.airborne && st.x > g.lip) { A.air = true; A.jt = 0; emit('jump', Math.max(0.8, (g.land - st.x) / v / 0.6)); }
      if (A.phase === 'jump') {
        A.jt += dt; k = calm() ? 1 : 0.6;
        if (!A.lit && A.jt > 0.45) { A.lit = true; flash(st, -1, calm() ? 1.8 : 1.1); }                    // only this light shows where the ground is
        if (!st.airborne || st.x > g.land + 8) { emit('inside', clamp((g.xb - st.x) / v, 0.5, 20)); A.next = 0.4; A.n = 1; }
      }
      if (A.next <= 0 && A.n < 3) { flash(st, A.n++, 0.5); A.next = 1.35; }
    }
    if (q.s === 3 && A.phase !== 'burst') { emit('burst', 3.2); A.glow = 1; if (RB.render && RB.render.shake && !calm()) { try { RB.render.shake(8); } catch (e) { /* only a shake */ } } }
    A.fl = Math.max(0, A.fl - dt);
    if (q.s === 1 || q.s === 2) {
      // how deep the rider is inside the wall; a fast swell and a slow fall for each flash
      var deep = smooth(((st.chaseX == null ? -99 : st.chaseX) - st.x + 1) / 6), f = A.fl > 0 ? smooth((A.flN - A.fl) / 0.06) * smooth(A.fl / (A.flN * 0.7)) : 0;
      if (calm()) f = A.fl > 0 ? 0.55 * smooth((A.flN - A.fl) / (A.flN * 0.4)) * smooth(A.fl / (A.flN * 0.4)) : 0;      // no flash, a soft light
      if (deep > 0.004) { SI.k = deep; SI.flash = f; SI.shape = A.sh; st.stormIn = SI; } else st.stormIn = null;
    } else st.stormIn = null;
    if (A.phase === 'burst') {
      k = A.pt < 1 ? (calm() ? 1 : 0.42) : (calm() ? 1 : 0.42) + (calm() ? 0 : 0.58) * smooth((A.pt - 1) / 0.6);
      A.glow = Math.max(0, 1 - A.pt / 1.1);
      if (A.pt >= 3.2) { emit('end', 0); end(s); return 1; }
    }
    // camera: far back when the wall appears, the rider in the middle while it hunts them, close inside it, far back again outside
    var P = A.phase, wide = P === 'seen' ? 0 : P === 'burst' ? 3 : P === 'jump' ? 4 : q.s === 2 ? 2 : 1, on = P === 'burst' ? smooth((3.2 - A.pt) / 1.1) : 1;
    var T = A.port ? [30, 21, 17, 40, 21][wide] : [50, 31, 24, 62, 34][wide], X = [0.68, 0.48, 0.4, 0.66, 0.34][wide], r = 1 - Math.exp(-dt * (wide === 3 ? 3.4 : 1.6));
    if (calm()) { T = A.port ? 20 : 31; X = 0.46; }
    A.vis += (T - A.vis) * r; A.ax += (X - A.ax) * r; A.e = on * Math.min(1, A.e + dt / 0.9);
    A.bars += clamp((P === 'seen' || P === 'burst' && A.pt < 2.2 ? 1 : 0) - A.bars, -dt / 0.6, dt / 0.5);
    A.lift = (A.lift || 0) + ((P === 'jump' ? (A.port ? 0.1 : 0.26) : 0) - (A.lift || 0)) * (1 - Math.exp(-dt * 3));                       // in the air there is more ground in the picture
    A.veil = q.s === 1 ? smooth((q.k - 0.4) / 0.6) : Math.max(0, (A.veil || 0) - dt / 0.5);                                              // the view closes in during the chase
    quiet(P === 'seen' && A.pt < 2.6 || P === 'burst' && A.pt < 2.4 || q.s === 2, true);
    s.setpiece = { id: 'storm', phase: P, k: P === 'burst' ? 0 : q.k, wind: P === 'burst' ? 0.1 : q.k };
    return k;
  }
  // ------------------------------------------------------------------ the convoy (level.convoy = x): for a few seconds the raiders' trucks drive beside the rider,
  // dark against a low sun, the camera near the ground. A picture only: nothing of it touches the rider.
  var PASS = 7, ROW = [
    { k: 'rig', at: -2, a: 0.0, z: 1.15, s: 9 }, { k: 0, at: 8.5, a: 0.5, z: 1.1, s: 7 }, { k: 1, at: -10, a: 0.3, z: 1.1, s: 8 },
    { k: 2, at: 4, a: 0.9, z: 0.74, s: 6, far: 1 }, { k: 0, at: -6.5, a: 0.2, z: 0.74, s: 6, far: 1 }, { k: 1, at: 13, a: 0.7, z: 0.74, s: 5, far: 1 }];
  function convoy(s, x, st, dt) {
    if (!A || A.s !== s || A.id !== 'convoy') {
      if (s._convoy || st.x < x || st.x > x + 40 || st.crashed) return 1;
      s._convoy = true; A = { s: s, id: 'convoy', phase: '', pt: 0, until: 0, e: 0, bars: 0, gy: {} }; emit('pass', PASS);
    }
    A.pt = Math.max(A.pt + dt, PASS * (st.x - x) / 104);                    // over before the road gets rough, however fast the bike is
    if (st.crashed || A.pt >= PASS) { emit('end', 0); end(s); return 1; }
    A.e = calm() ? 0 : smooth(A.pt / 1.1) * smooth((PASS - A.pt) / 1.2); A.bars = A.e; quiet(A.pt > 0.9 && A.pt < PASS - 1.1, true);
    s.setpiece = { id: 'convoy', phase: 'pass', k: smooth(A.pt / 1.6) * smooth((PASS - A.pt) / 1.6), wind: 0.5 };
    return 1;
  }
  // the big truck, metres, y up, wheels at 0; a plain dark shape (no real model)
  function rig(c) {
    var i, w = [-5.1, -3.9, -1.4, 3.1, 4.5];
    c.beginPath(); c.moveTo(-6, 0.9); c.lineTo(-6, 1.2); c.lineTo(1.6, 1.2); c.lineTo(1.9, 0.8); c.lineTo(5.6, 0.8); c.lineTo(5.9, 1.3); c.lineTo(5.7, 2.0); c.lineTo(4.0, 2.25); c.lineTo(3.5, 3.4); c.lineTo(1.9, 3.5); c.lineTo(1.7, 1.2); c.lineTo(-6, 1.2); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-5.9, 1.4); c.quadraticCurveTo(-6.3, 2.5, -5.6, 3.3); c.lineTo(0.7, 3.3); c.quadraticCurveTo(1.4, 2.4, 0.9, 1.4); c.closePath(); c.fill();
    for (i = 0; i < 5; i++) { c.beginPath(); c.arc(w[i], 0.62, 0.62, 0, 6.3); c.fill(); }
    for (i = 0; i < 7; i++) { c.beginPath(); c.moveTo(-5.4 + i * 0.95, 3.25); c.lineTo(-5.2 + i * 0.95, 3.95 + (i % 2) * 0.25); c.lineTo(-5.0 + i * 0.95, 3.25); c.fill(); }
    c.fillRect(-6, 0.8, 11.6, 0.42); for (i = 0; i < 4; i++) c.fillRect(-5.4 + i * 1.6, 1.1, 0.5, 0.5);
    c.fillRect(5.5, 0.55, 0.5, 0.6); c.fillRect(2.2, 3.4, 0.9, 0.22);
    c.fillRect(1.45, 2.4, 0.16, 2.3); c.fillRect(1.75, 2.4, 0.14, 2.0); c.fillRect(-3.1, 3.2, 0.1, 2.5);
    c.beginPath(); c.moveTo(-3.05, 5.7); c.quadraticCurveTo(-4.2, 5.9, -5.0, 5.4); c.lineTo(-4.8, 4.8); c.quadraticCurveTo(-4.0, 5.1, -3.05, 4.8); c.fill();
    c.fillRect(-1.2, 3.3, 0.9, 0.5); c.beginPath(); c.arc(-0.75, 4.35, 0.24, 0, 6.3); c.fill(); c.fillRect(-0.95, 3.7, 0.42, 0.5);
  }
  var SPR = {};
  // dark shape with a warm rim on the side of the sun, painted once per size
  function shape(k, p, o) {
    var P = Math.max(14, Math.round(p / 6) * 6), key = k + ':' + P, q = SPR[key]; if (q) return q;
    var w = k === 'rig' ? 13.4 : 5, h = k === 'rig' ? 6.6 : 3.4, ax = k === 'rig' ? 6.7 : 2.5, cv = DOC.createElement('canvas'), cr = DOC.createElement('canvas'), c, d;
    cv.width = cr.width = Math.ceil(w * P); cv.height = cr.height = Math.ceil(h * P); c = cv.getContext && cv.getContext('2d'); d = cr.getContext && cr.getContext('2d'); if (!c || !d) return null;
    if (k === 'rig') { c.setTransform(P, 0, 0, -P, ax * P, (h - 0.2) * P); c.fillStyle = '#000'; rig(c); } else o.buggy(c, ax * P, (h - 0.2) * P, 0, P, 0, k);
    d.drawImage(cv, 0, 0); d.globalCompositeOperation = 'source-atop'; d.fillStyle = '#ffb257'; d.fillRect(0, 0, cr.width, cr.height); d.globalCompositeOperation = 'source-over';
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(30,14,12,0.93)'; c.fillRect(0, 0, cv.width, cv.height);
    for (k in SPR) if (Object.keys(SPR).length > 14) delete SPR[k];
    d.drawImage(cv, -0.05 * P, 0.06 * P);
    return (SPR[key] = { c: cr, w: w, h: h, ax: ax });
  }
  // called by render.js between the background and the road
  function back(c, o) {
    if (!A || A.id !== 'convoy') return;
    var st = A.s.sim.state, k = A.s.setpiece ? A.s.setpiece.k : 0, i, j, q, v, x, gy, X, Y, p = o.p, u = A.pt / PASS, g, z, ph;
    if (k <= 0.01) return;
    X = o.W * 0.6; Y = o.H * 0.5; z = Math.max(o.W, o.H) * 0.75;
    c.save(); c.globalAlpha = k; g = c.createRadialGradient(X, Y, 0, X, Y, z);
    g.addColorStop(0, 'rgba(255,232,170,0.98)'); g.addColorStop(0.1, 'rgba(255,196,104,0.92)'); g.addColorStop(0.4, 'rgba(238,122,44,0.72)'); g.addColorStop(1, 'rgba(120,44,24,0.55)'); c.fillStyle = g; c.fillRect(0, 0, o.W, o.H);
    for (j = 1; j >= 0; j--) for (i = 0; i < ROW.length; i++) {
      v = ROW[i]; if ((v.far || 0) !== j) continue;
      // from behind, level with the rider for a while, then away to the front
      x = st.x + v.at - 34 * (1 - smooth((A.pt - v.a * 0.8) / 2.2)) + 40 * smooth((u - 0.74 + v.a * 0.04) / 0.26) + Math.sin(A.pt * 0.9 + v.s) * 1.2;
      gy = o.gy(x); if (gy == null) gy = A.gy[i]; if (gy == null) gy = st.y - 0.6; A.gy[i] = A.gy[i] == null ? gy : A.gy[i] + (gy - A.gy[i]) * 0.12;
      q = shape(v.k, p * v.z, o); if (!q) continue;
      X = o.sx(x); Y = o.sy(A.gy[i] + (j ? 1.15 : 0.25)) + Math.sin(o.t * 17 + i * 2) * 0.03 * p; z = p * v.z;
      if (X < -9 * p || X > o.W + 9 * p) continue;
      c.globalAlpha = Math.min(1, k * 2.4) * (j ? 0.62 : 1); c.drawImage(q.c, X - q.ax * z, Y - (q.h - 0.2) * z, q.w * z, q.h * z);
      // dust behind the wheels, lit from behind
      for (ph = 0; ph < 5; ph++) { var a = (o.t * 0.9 + ph * 0.2 + i * 0.13) % 1, d = (1 + 3.2 * a) * z; c.globalAlpha = k * 0.42 * Math.sin(a * 3.14) * (j ? 0.7 : 1); c.drawImage(puff(), X - (q.ax * 0.7 + 4.5 * a) * z - d / 2, Y - d * 0.62, d, d * 0.8); }
    }
    c.restore();
  }
  var PF = null;
  function puff() {
    if (PF) return PF; PF = DOC.createElement('canvas'); PF.width = PF.height = 64; var c = PF.getContext('2d'); if (!c) return PF;
    var g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,206,130,1)'); g.addColorStop(0.5, 'rgba(236,150,74,0.6)'); g.addColorStop(1, 'rgba(200,100,50,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return PF;
  }
  var SI = { k: 0, flash: 0, shape: -1 };

  // ------------------------------------------------------------------ common
  function end(s) { A = null; CAM.e = 0; CAM.bars = 0; CAM.fade = 0; if (s) s.setpiece = null; quiet(false); }
  function tick(s, dt) {
    if (A && A.s !== s) end(A.s);
    var st = s && s.sim && s.sim.state, L = s && s.level && (s.level.leap || s.level.flight);
    if (!st || s.over && !A) { if (s) s.setpiece = null; return 1; }
    if (L && st.leap) return leap(s, L, st, Math.min(dt, 0.1));
    if (s.level && s.level.convoy) return convoy(s, s.level.convoy, st, Math.min(dt, 0.1));
    var g = s.level && s.level.storm;
    if (g && st.storm) { if (RB.weather && RB.weather.state) RB.weather.state.cap = st.storm.s === 3 ? 0.08 : st.storm.s ? 0.04 : null;      return storm(s, g, st, Math.min(dt, 0.1)); }
    return 1;
  }
  function cam(st, dt, aspect, portrait) {
    if (!A || !st) return null;
    var L = A.s.level && (A.s.level.leap || A.s.level.flight), w;
    if (A.id === 'convoy') {      // low beside the wheels
      CAM.e = A.e; CAM.bars = A.bars; CAM.vis = portrait ? 13 : 21; CAM.ax = 0.46; CAM.x = st.x; CAM.y = null; CAM.lift = portrait ? -0.1 : -0.17; CAM.veil = CAM.fade = 0;
      return CAM;
    }
    if (A.id === 'storm') {
      A.port = portrait; CAM.e = A.e; CAM.bars = A.bars; CAM.vis = A.vis; CAM.ax = A.ax; CAM.x = st.x; CAM.y = null; CAM.lift = calm() ? 0 : A.lift; CAM.veil = A.veil; CAM.fade = calm() ? 0 : A.glow * 0.9; CAM.color = '#ffe2a0';
      return CAM;
    }
    if (A.id === 'leap' && L) {
      CAM.ax = 0.5; CAM.color = null; CAM.lift = CAM.veil = 0;
      w = L.x1 - L.x0;
      CAM.e = A.wide; CAM.bars = A.bars; CAM.fade = A.fade || 0;
      if (CAM.e <= 0.001 && CAM.bars <= 0.001 && CAM.fade <= 0.004) return null;
      CAM.vis = portrait ? w + 11 : Math.max(w + 22, 34 * aspect);
      CAM.x = (L.x0 + L.x1) / 2 + (A.u - 0.5) * (portrait ? 1.5 : 5);
      CAM.y = (L.y0 + L.y1) / 2; CAM.ay = portrait ? 0.5 : 0.56;
      if (L.look === 'below') { CAM.y = L.y0 - 1; CAM.ay = portrait ? 0.68 : 0.84; }      // from far below: stones at the lower edge, sky above
      return CAM;
    }
    return null;
  }

  // the word in the learned language with the help word below it; the displays step aside meanwhile
  var el = null, elT = 0, quietOn = null;
  function host() { return DOC && DOC.getElementById ? DOC.getElementById('ui') : null; }
  function style() {
    if (!DOC || !DOC.head || !DOC.createElement || style.done) return; style.done = true;
    var c = DOC.createElement('style');
    c.textContent = '#ui > .sp-word{position:absolute;inset:26% 0 auto 0;text-align:center;pointer-events:none;z-index:7;opacity:0;transition:opacity .3s}' +
      '#ui > .sp-word.on{opacity:1}.sp-word b{display:block;font:italic 900 clamp(34px,8vmin,64px)/1.05 "Rubik",system-ui,sans-serif;color:#ffe9c4;text-shadow:0 3px 0 rgba(30,10,4,.85),0 0 24px rgba(20,6,2,.6)}' +
      '.sp-word small{display:block;margin-top:4px;font:600 clamp(16px,3.6vmin,24px)/1.2 "Rubik",system-ui,sans-serif;color:#fff;text-shadow:0 2px 0 rgba(30,10,4,.85)}' +
      '.sp-quiet .hud,.sp-quiet .hfx-layer,.sp-quiet .boss-bar,.sp-quiet .layer-toasts,.sp-quiet .qst-track,.sp-quiet .trick-pop,.sp-quiet .combo{opacity:0!important;transition:opacity .25s}.sp-said .hfx-chips,.sp-said .hfx-chip,.sp-said .layer-toasts,.sp-said .trick-pop,.sp-said .combo{opacity:0!important}.sp-quiet .controls{opacity:.22!important;transition:opacity .25s}.sp-soft .controls{opacity:.62!important}';
    DOC.head.appendChild(c);
  }
  function word(it, de, es) {
    var h = host(), p; if (!h) return;
    style();
    try {
      p = RB.italian && RB.italian.pair ? RB.italian.pair(it, de, es) : { main: it, help: de };
      if (!el) { el = DOC.createElement('div'); el.className = 'sp-word'; el.innerHTML = '<b></b><small></small>'; }
      var b = el.querySelector('b'), m = el.querySelector('small'); if (!b || !m) { el = null; return; }
      b.textContent = p.main; m.textContent = p.help || '';
      if (el.parentNode !== h) h.appendChild(el);
      el.className = 'sp-word on'; h.classList.add('sp-said'); root.clearTimeout(elT);
      elT = root.setTimeout(function () { if (el) el.className = 'sp-word'; h.classList.remove('sp-said'); }, 1900);
    } catch (e) { el = null; }
  }
  function quiet(on, soft) {
    var h = host(); on = !!on; if (!h || !h.classList || quietOn === on) return;
    h.classList.toggle('sp-soft', on && !!soft);
    if (on) style();
    quietOn = on; h.classList.toggle('sp-quiet', on);
  }

  RB.setpiece = { tick: tick, cam: cam, back: back, word: word, flightReal: flightReal, get running() { return A; } };
})(typeof window !== 'undefined' ? window : globalThis);
