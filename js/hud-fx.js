/* hud-fx.js — RB.hudFx: the ride HUD's "read it at a glance" layer.
   - DODGE MOMENT prompt (bus 'dodgeCue' warn → now → end): a ring closes on a bolted plate next to the bike. Colour, shape and word all
     change together: warn = orange square plate + "SCHIVA!", now = cyan starburst, ok = green tick, perfect = gold star, fail = red cross.
     When the shrinking ring touches the bright band the press window is open.
   - counter window after a good dodge (glow on the boss bar + a draining chip above it)
   - small chips beside the wear icons: weather, slow / fast time field, golden hour
   Reads session.enemies.dodgeCue, sim.state.{timeK, golden, t}, RB.weather.state. Everything is optional: missing siblings = nothing shown.
   ui.js calls RB.hudFx.update(session, dt) once per frame while the ride runs (dt 0 while paused). */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  var DOC = (typeof document !== 'undefined') ? document : null;

  var LEAD = 0.35;            // seconds before the impact in which the press window is open (drawn as the bright band)
  var COUNTER = 2;            // s, counter window after a dodged signature attack
  var RESULT_T = 0.95;        // s the result stays up
  var GROW = 0.95;            // the closing ring starts at (1 + GROW) × the target radius

  function L3(it, de, es) { return { it: it, de: de, es: es }; }
  var TXT = {
    warn: L3('Schiva!', 'Ausweichen!', '¡Esquiva!'),
    tap: L3('Tocca lo schermo!', 'Tippe aufs Bild!', '¡Toca la pantalla!'),
    now: L3('ORA!', 'JETZT!', '¡AHORA!'),
    ok: L3('Schivato!', 'Ausgewichen!', '¡Esquivado!'),
    perfect: L3('Perfetto!', 'Perfekt!', '¡Perfecto!'),
    fail: L3('Colpito!', 'Getroffen!', '¡Te dio!'),
    counter: L3('Contrattacco!', 'Gegenangriff!', '¡Contraataque!'),
    slow: L3('Tempo lento', 'Zeitlupe', 'Tiempo lento'),
    fast: L3('Tempo veloce', 'Zeitraffer', 'Tiempo rápido'),
    golden: L3('Ora d\'oro', 'Goldene Stunde', 'Hora de oro'),
    rain: L3('Pioggia', 'Regen', 'Lluvia'),
    storm: L3('Temporale', 'Gewitter', 'Tormenta'),
    dust: L3('Scirocco', 'Sandsturm', 'Siroco'),
    fog: L3('Nebbia', 'Nebel', 'Niebla'),
    heat: L3('Afa', 'Hitze', 'Bochorno'),
    embers: L3('Scintille', 'Funkenflug', 'Chispas'),
    snowash: L3('Polvere del tempo', 'Zeitstaub', 'Polvo del tiempo')
  };
  function pair(k) {
    var o = TXT[k] || k;
    if (typeof o === 'string') o = L3(o, o, o);
    try { if (RB.italian && RB.italian.pair) { var p = RB.italian.pair(o); if (p && p.main) return p; } } catch (e) { }
    return { main: o.it, help: o.de };
  }

  function svg(inner, box) { return '<svg viewBox="0 0 ' + (box || 24) + ' ' + (box || 24) + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>'; }
  var CLOUD = '<path d="M7 14.5a3.8 3.8 0 0 1 .5-7.5 5 5 0 0 1 9.4 1.2 3.2 3.2 0 0 1 .1 6.3z"/>';
  var ICO = {
    rain: svg(CLOUD + '<path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3"/>'),
    storm: svg(CLOUD + '<path d="M13 13l-3 4.5h4L11.5 22" stroke="#ffe36b"/>'),
    dust: svg('<path d="M3 7h11a2.6 2.6 0 1 0-2.4-3.6M3 12h16a2.4 2.4 0 1 1-2.2 3.4M3 17h8a2.2 2.2 0 1 1-2 3.1"/>'),
    fog: svg('<path d="M4 7h13M7 11h13M3 15h14M8 19h11"/>'),
    heat: svg('<circle cx="12" cy="8.2" r="3.6"/><path d="M12 1.6v1.2M5.6 8.2H4.4M19.6 8.2h-1.2M5 17c2-2 3.4 1.6 5.6 0s3.6-1.4 5.4 0 2.4.8 3 0M5 21.4c2-2 3.4 1.6 5.6 0s3.6-1.4 5.4 0 2.4.8 3 0"/>'),
    embers: svg('<path d="M12 3c.6 3.4 4.6 5 4.6 9.4a4.7 4.7 0 0 1-9.4.2C7.2 10 9 9.4 9.4 7c1 .6 1.6 1.4 1.8 2.4C12.2 7.6 12.4 5.4 12 3z"/><path d="M5 20.5h.01M12 21h.01M19 19.5h.01" stroke-width="3"/>'),
    snowash: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.2 2"/><path d="M3 3.5h.01M21 20.5h.01M20.5 3.5h.01" stroke-width="3"/>'),
    slow: svg('<path d="M6.5 3h11M6.5 21h11M8 3c0 5 8 5.5 8 9s-8 4-8 9M16 3c0 5-8 5.5-8 9s8 4 8 9"/>'),
    fast: svg('<path d="M4 5l7 7-7 7M12.5 5l7 7-7 7"/>'),
    golden: svg('<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3L19 19M19 5l-1.7 1.7M6.7 17.3L5 19"/>'),
    sword: svg('<path d="M20 4L9.5 14.5M20 4h-4.5M20 4v4.5M6 12.5l5.5 5.5M7.5 16.5L4 20"/>')
  };

  // ------------------------------------------------------------------ state
  var els = null, cue = null, counter = 0, counterMax = COUNTER, simT = null, sess = null;
  var chip = { w: null, t: null }, chipOpen = { w: 0, t: 0 }, layoutT = 0, layoutB = 0, pos = { x: 0, y: 0, set: false }, barOn = false;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function calm() { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function el(tag, cls, html) { var e = DOC.createElement(tag); e.className = cls; if (html) e.innerHTML = html; return e; }
  function q(sel) { try { return DOC.querySelector(sel); } catch (e) { return null; } }
  function text(e, s) { if (e._tx !== s) { e._tx = s; e.textContent = s; } }
  function cls(e, c) { if (e._cl !== c) { e._cl = c; e.className = c; } }

  function mount() {
    if (!DOC) return false;
    var host = DOC.getElementById('ui'); if (!host) return false;
    if (!els) {
      var l = el('div', 'hfx-layer');
      l.innerHTML = '<div class="hfx-edge"></div>' +
        '<div class="hfx-tint"></div>' +
        '<div class="hfx-chips"><span class="hfx-chip hfx-w"><i class="hfx-ci"></i><b class="hfx-cl"></b></span>' +
          '<span class="hfx-chip hfx-t"><i class="hfx-ci"></i><b class="hfx-cl"></b><em class="hfx-cv"></em><u class="hfx-cb"><s></s></u></span></div>' +
        '<div class="hfx-cue" role="status"><canvas class="hfx-ring" width="10" height="10"></canvas>' +
          '<div class="hfx-word"><b></b><small></small><kbd>Q</kbd></div></div>' +
        '<div class="hfx-counter"><i class="hfx-ci">' + ICO.sword + '</i><b></b><em>+40 %</em><u class="hfx-cb"><s></s></u></div>';
      var g = function (s) { return l.querySelector(s); };
      els = { l: l, edge: g('.hfx-edge'), tint: g('.hfx-tint'), chips: g('.hfx-chips'),
        w: g('.hfx-w'), wi: g('.hfx-w .hfx-ci'), wl: g('.hfx-w .hfx-cl'),
        t: g('.hfx-t'), ti: g('.hfx-t .hfx-ci'), tl: g('.hfx-t .hfx-cl'), tv: g('.hfx-t .hfx-cv'), tb: g('.hfx-t .hfx-cb s'),
        cue: g('.hfx-cue'), ring: g('.hfx-ring'), word: g('.hfx-word b'), help: g('.hfx-word small'),
        ct: g('.hfx-counter'), ctl: g('.hfx-counter b'), ctb: g('.hfx-counter .hfx-cb s') };
      if (!els.cue || !els.ring || !els.ct) { els = null; return false; }     // a DOM stub without real queries: stay off
    }
    if (els.l.parentNode !== host) host.appendChild(els.l);
    return true;
  }

  function vw() { return root.innerWidth || 800; }
  function vh() { return root.innerHeight || 450; }

  // ------------------------------------------------------------------ dodge cue
  function onCue(e) {
    e = e || {};
    if (e.phase === 'warn') {
      var t = clamp(num(e.t, 1.1), 0.3, 4);
      cue = { phase: 'warn', t0: t, rem: t, life: 0, attack: e.attack, hold: 0, lead: clamp(num(e.lead, LEAD), 0.15, t * 0.8) };
      pos.set = false;
    } else if (e.phase === 'now') {
      if (!cue || cue.phase === 'end') { cue = { phase: 'now', t0: num(e.t, LEAD), rem: num(e.t, LEAD), life: 0, hold: 0, lead: LEAD }; pos.set = false; }
      cue.phase = 'now'; cue.life = 0;
    } else if (e.phase === 'end') {
      if (e.cancelled) { cue = null; return; }
      if (!cue) { cue = { t0: 1, rem: 0, lead: LEAD }; pos.set = false; }
      cue.phase = 'end'; cue.life = 0; cue.res = e.ok ? (e.perfect ? 'perfect' : 'ok') : 'fail';
      if (e.ok) { counterMax = clamp(num(e.window, COUNTER), 0.3, 10); counter = counterMax; }
    }
  }
  function clearAll() {
    cue = null; counter = 0; simT = null; sess = null; chip.w = chip.t = null;
    if (!els) return;
    cls(els.cue, 'hfx-cue'); cls(els.edge, 'hfx-edge'); cls(els.tint, 'hfx-tint'); cls(els.ct, 'hfx-counter');
    cls(els.w, 'hfx-chip hfx-w'); cls(els.t, 'hfx-chip hfx-t');
    button(''); bar(false);
  }
  function button(state) {
    var h = els && els.l.parentNode, on = !!state;                                        // the radio box fades while the prompt is up
    if (h && h.classList && h._hfxQ !== on) { h._hfxQ = on; h.classList.toggle('hfx-quiet', on); }
  }
  function bar(on) {
    if (on === barOn && !on) return;
    barOn = on;
    var b = q('.boss-bar'); if (b && b.classList) b.classList.toggle('hfx-open', on);
  }

  // The prompt sits above the rider, never on the bike or on the ground (that is where the danger zones are).
  function place(st, dt) {
    var W = vw(), H = vh(), r = els.cue.getBoundingClientRect ? els.cue.getBoundingClientRect() : null;
    var w = (r && r.width) || 200, h = (r && r.height) || 90, land = W > H;
    var bx = W * 0.35, top = H * 0.45;
    try {
      var v = RB.render && RB.render.getView && RB.render.getView();
      if (v && v.ppm > 0) {
        var k = v.ppm, vwUnits = (v.x1 - v.x0) * k, s = vwUnits > 0 ? W / vwUnits : 1;      // css px per canvas unit
        bx = (st.x - v.x0) * k * s; top = (v.y1 - (st.rider && st.rider.head ? st.rider.head.y + 0.45 : st.y + 1.9)) * k * s;
      }
    } catch (e) { }
    var minY = land ? Math.max(64, H * 0.15) : H * 0.27;                                  // below the top HUD and the chips
    if (land && layoutB > 0) minY = Math.max(minY, Math.min(layoutB + 8, H * 0.36));
    var x = land ? bx : W / 2, y = top - 10 - h;
    if (y < minY) {
      if (minY + h <= top + 10) y = minY;                                                  // a tight fit still clears the helmet
      else if (land) { y = minY; x = bx > W * 0.5 ? bx - w / 2 - 90 : bx + w / 2 + 90; }   // big air: beside the rider, high above the road
      else y = Math.max(H * 0.1, y);                                                       // portrait: over the radio box, never down on the road or the buttons
    }
    x = clamp(x, w / 2 + 10, W - w / 2 - 10);
    if (!pos.set) { pos.x = x; pos.y = y; pos.set = true; }
    else { var a = 1 - Math.exp(-dt * 5); pos.x += (x - pos.x) * a; pos.y += (y - pos.y) * a; }
    els.cue.style.transform = 'translate(' + (pos.x - w / 2).toFixed(1) + 'px,' + pos.y.toFixed(1) + 'px)';
  }

  function plate(c, r, shape) {
    var i, n, a, rr;
    c.beginPath();
    if (shape === 'burst') { n = 24; for (i = 0; i < n; i++) { a = i / n * Math.PI * 2 - Math.PI / 2; rr = i % 2 ? r * 0.8 : r * 1.04; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } }
    else if (shape === 'star') { n = 10; for (i = 0; i < n; i++) { a = i / n * Math.PI * 2 - Math.PI / 2; rr = i % 2 ? r * 0.58 : r * 1.1; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } }
    else if (shape === 'round') { c.arc(0, 0, r * 0.94, 0, Math.PI * 2); }
    else { n = 4; for (i = 0; i < n; i++) { a = i / n * Math.PI * 2 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }   // warn: diamond road sign
    c.closePath();
  }
  function swoosh(c, r) {           // the dodge arrow 
    c.lineWidth = r * 0.17; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-r * 0.5, r * 0.3); c.quadraticCurveTo(-r * 0.02, r * 0.26, r * 0.36, -r * 0.2); c.stroke();
    c.beginPath(); c.moveTo(r * 0.02, -r * 0.3); c.lineTo(r * 0.42, -r * 0.27); c.lineTo(r * 0.38, r * 0.14); c.stroke();
  }
  function drawRing() {
    var cv = els.ring, dpr = clamp(root.devicePixelRatio || 1, 1, 2), css = cv.clientWidth || 132, px = Math.round(css * dpr);
    if (cv.width !== px || cv.height !== px) { cv.width = px; cv.height = px; }
    var c = cv.getContext && cv.getContext('2d'); if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, px, px); c.translate(px / 2, px / 2);
    var R = px / 2 / (1 + GROW) * 0.96, P = R * 0.8, ph = cue.phase, res = cue.res, t0 = Math.max(0.3, cue.t0);
    var pop = clamp(1 - cue.life / 0.16, 0, 1), col, dark, shape, i, a;
    if (ph === 'end') {
      col = res === 'perfect' ? '#ffd23e' : (res === 'ok' ? '#6df07a' : '#ff4a3a'); dark = res === 'perfect' ? '#4a2c00' : (res === 'ok' ? '#04310d' : '#3b0400');
      shape = res === 'perfect' ? 'star' : (res === 'ok' ? 'round' : 'burst');
      var k = clamp(cue.life / 0.45, 0, 1);
      if (res !== 'fail' && k < 1) { c.globalAlpha = 1 - k; c.strokeStyle = col; c.lineWidth = R * 0.16 * (1 - k) + dpr; c.beginPath(); c.arc(0, 0, R * (1 + GROW * 0.9 * k), 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1; }
    } else {
      var now = ph === 'now', rem = Math.max(0, cue.rem);
      col = now ? '#45f0ff' : '#ff8a1f'; dark = now ? '#00323a' : '#2b1000'; shape = now ? 'burst' : 'diamond';
      var bw = R * GROW * cue.lead / t0;                                                  // the press window as a band
      c.beginPath(); c.arc(0, 0, R + bw / 2, 0, Math.PI * 2); c.lineWidth = bw; c.strokeStyle = now ? 'rgba(69,240,255,.55)' : 'rgba(20,8,2,.55)'; c.stroke();
      c.beginPath(); c.arc(0, 0, R + bw, 0, Math.PI * 2); c.lineWidth = 1.5 * dpr; c.strokeStyle = now ? '#e9fdff' : 'rgba(69,240,255,.95)'; c.stroke();
      c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
      var rr = R * (1 + GROW * clamp(rem / t0, 0, 1));
      c.beginPath(); c.arc(0, 0, rr, 0, Math.PI * 2); c.lineWidth = R * 0.24; c.strokeStyle = 'rgba(15,6,2,.85)'; c.stroke();
      c.lineWidth = R * 0.14; c.strokeStyle = now ? '#ffffff' : '#ffb13b'; c.stroke();
      c.fillStyle = now ? '#ffffff' : '#ffb13b';                                          // four teeth on the closing ring: motion is visible without colour
      for (i = 0; i < 4; i++) { a = i * Math.PI / 2 + Math.PI / 4; c.save(); c.rotate(a); c.beginPath(); c.moveTo(rr - R * 0.26, 0); c.lineTo(rr + R * 0.02, -R * 0.15); c.lineTo(rr + R * 0.02, R * 0.15); c.closePath(); c.fill(); c.restore(); }
    }
    c.save(); c.scale(1 + pop * 0.3, 1 + pop * 0.3);
    plate(c, P, shape); c.lineWidth = R * 0.22; c.lineJoin = 'round'; c.strokeStyle = 'rgba(15,6,2,.9)'; c.stroke(); c.fillStyle = col; c.fill();
    c.strokeStyle = dark;
    if (ph === 'end' && res !== 'perfect') {
      c.lineWidth = P * 0.2; c.lineCap = 'round'; c.beginPath();
      if (res === 'ok') { c.moveTo(-P * 0.42, 0); c.lineTo(-P * 0.1, P * 0.34); c.lineTo(P * 0.45, -P * 0.32); }
      else { c.moveTo(-P * 0.33, -P * 0.33); c.lineTo(P * 0.33, P * 0.33); c.moveTo(P * 0.33, -P * 0.33); c.lineTo(-P * 0.33, P * 0.33); }
      c.stroke();
    } else swoosh(c, P * (ph === 'end' ? 0.72 : 0.9));
    c.restore();
  }

  function stepCue(s, st, dt, gdt) {
    if (!cue) { cls(els.cue, 'hfx-cue'); cls(els.edge, 'hfx-edge'); button(''); return; }
    cue.life += dt;
    if (cue.phase !== 'end') {
      var m = s.enemies && s.enemies.dodgeCue, k = num(st.timeK, 1);
      cue.rem -= gdt * (k > 0 ? k : 1);
      if (m && isFinite(+m.t) && +m.t >= 0 && +m.t <= cue.t0 + 0.05) cue.rem = +m.t;       // the boss's own clock wins
      if (st.crashed || st.finished) { cue = null; return stepCue(s, st, dt, gdt); }
      cue.hold = cue.rem <= 0 ? cue.hold + gdt : 0;
      if (cue.hold > 0.7) { cue = null; return stepCue(s, st, dt, gdt); }                  // the 'end' event never came
    } else if (cue.life > RESULT_T) { cue = null; return stepCue(s, st, dt, gdt); }
    var key = cue.phase === 'end' ? cue.res : cue.phase, p = pair(key);
    text(els.word, p.main); text(els.help, key === 'warn' || key === 'now' ? pair(RB.input && RB.input.keyboard ? 'warn' : 'tap').help : (p.help === p.main ? '' : p.help));
    cls(els.cue, 'hfx-cue on ' + key + (p.main.length > 10 ? ' long' : '') + (RB.input && RB.input.keyboard ? ' kbd' : ''));
    cls(els.edge, 'hfx-edge ' + (key === 'warn' || key === 'now' || key === 'fail' ? key : ''));
    button(cue.phase === 'end' ? '' : cue.phase);
    place(st, dt); drawRing();
  }
  function stepCounter(st, gdt) {
    if (counter > 0) counter -= gdt;
    var b = counter > 0 && !st.crashed && !st.finished ? q('.boss-bar') : null;
    if (b && b.classList && !b.classList.contains('on')) b = null;
    bar(!!b);
    if (!b) { cls(els.ct, 'hfx-counter'); return; }
    var r = b.getBoundingClientRect();
    text(els.ctl, pair('counter').main);
    cls(els.ct, 'hfx-counter on');
    els.ct.style.left = Math.round(r.left + r.width / 2) + 'px'; els.ct.style.top = Math.round(r.top) + 'px';
    els.ctb.style.transform = 'scaleX(' + clamp(counter / counterMax, 0, 1).toFixed(3) + ')';
  }

  // ------------------------------------------------------------------ chips: weather, time
  function stepChips(st, dt) {
    layoutT -= dt || 0.016;
    if (layoutT <= 0) {                                                                     // right of the wear icons, wherever the HUD put them
      layoutT = 0.5;
      var row = q('.wear-row'), l = els.chips.style;
      if (row) {
        var last = null, kids = row.children, i, r;
        for (i = 0; i < kids.length; i++) { r = kids[i].getBoundingClientRect(); if (r.width > 0) last = r; }
        if (last) { l.left = Math.round(last.right + 7) + 'px'; l.top = Math.round(last.top) + 'px'; l.height = Math.round(last.height) + 'px'; layoutB = last.bottom; }
      }
    }
    // weather
    var w = RB.weather && RB.weather.state, wt = w && w.type && w.type !== 'clear' && ICO[w.type] && num(w.k, 1) > 0.12 ? w.type : null;
    if (wt !== chip.w) { chip.w = wt; chipOpen.w = 3; if (wt) { els.wi.innerHTML = ICO[wt]; text(els.wl, pair(wt).main); } }
    if (chipOpen.w > 0) chipOpen.w -= dt;
    var lv = wt ? (num(w.k, 1) > 0.66 ? 3 : (num(w.k, 1) > 0.36 ? 2 : 1)) : 0;
    cls(els.w, 'hfx-chip hfx-w' + (wt ? ' on k' + lv : '') + (chipOpen.w > 0 ? ' open' : ''));
    // time: golden hour first, then the field
    var k = num(st.timeK, 1), g = num(st.golden, 0), tt = g > 0.02 ? 'golden' : (k < 0.95 ? 'slow' : (k > 1.05 ? 'fast' : null));
    if (tt !== chip.t) { chip.t = tt; chipOpen.t = 2.4; chip.gmax = g; if (tt) { els.ti.innerHTML = ICO[tt]; text(els.tl, pair(tt).main); } }
    if (g > (chip.gmax || 0)) chip.gmax = g;
    if (chipOpen.t > 0) chipOpen.t -= dt;
    if (tt === 'golden') { text(els.tv, g.toFixed(1)); els.tb.style.transform = 'scaleX(' + clamp(g / Math.max(0.1, chip.gmax), 0, 1).toFixed(3) + ')'; }
    else if (tt) text(els.tv, '×' + (Math.round(k * 10) / 10).toString().replace('.', ','));
    cls(els.t, 'hfx-chip hfx-t' + (tt ? ' on ' + tt : '') + (chipOpen.t > 0 ? ' open' : ''));
    cls(els.tint, 'hfx-tint ' + (tt || ''));
  }

  function update(session, dt) {
    var st = session && session.sim && session.sim.state;
    if (!st || !mount()) return;
    if (session !== sess) { clearAll(); sess = session; }
    dt = clamp(num(dt, 0), 0, 0.1);
    // game time from the simulation clock (slow-motion, pause and the frozen quiz are already in it)
    var gdt = simT == null || !isFinite(+st.t) ? dt : clamp(+st.t - simT, 0, 0.1);
    simT = isFinite(+st.t) ? +st.t : null;
    if (session.quiz && cue && cue.phase !== 'end') cue = null;                             // never two questions at once
    stepCue(session, st, dt, gdt); stepCounter(st, gdt); stepChips(st, dt);
  }

  RB.hudFx = {
    _err: null,
    update: function (s, dt) { try { update(s, dt); } catch (e) { if (root.console && !RB.hudFx._err) { RB.hudFx._err = String(e && e.stack || e); console.error('[hudFx]', e); } } },
    clear: function () { try { clearAll(); } catch (e) { } },
    get state() { return { cue: cue ? { phase: cue.phase, rem: cue.rem, res: cue.res || null } : null, counter: Math.max(0, counter), weather: chip.w, time: chip.t }; },
    calm: calm
  };
  if (RB.bus && RB.bus.on) {
    RB.bus.on('dodgeCue', onCue);
    RB.bus.on('screen', function (s) { if (!s || s.id !== 'play') RB.hudFx.clear(); });
  }
})();
