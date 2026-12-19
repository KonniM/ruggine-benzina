/* audio.js — RB.audio: fully procedural WebAudio (engine synth per motor type, SFX, music loop).
   One exception (v11): the "TIKI TIKI" hype clip, a short AAC file (RB.audio.HYPE) loaded once after the
   first gesture. Everything silently no-ops when WebAudio is unavailable (e.g. node). */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  var AC = root.AudioContext || root.webkitAudioContext || null;
  var HAS_DOM = (typeof document !== 'undefined');

  var ctx = null;              // AudioContext (created only inside unlock())
  var master = null, comp = null, sfxBus = null, engineBus = null, musicBus = null, bedBus = null;
  var calmBus = null, intenseBus = null, windBus = null;
  var noiseBuf = null;
  var wired = false;
  var tickTimer = null;
  var gestureInstalled = false;
  var htmlUnlocked = false;

  // ------------------------------------------------------------------ helpers
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function settings() { return (RB.save && RB.save.settings) || {}; }
  function soundOn() { return settings().sound !== false; }
  function musicSetting() { return settings().music !== false; }
  function nowMs() {
    try { if (root.performance && root.performance.now) return root.performance.now(); } catch (e) { }
    return Date.now();
  }
  function running() { return !!(ctx && ctx.state === 'running'); }
  function midiHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function set(param, v, t, tc) {
    if (!param) return;
    try { param.setTargetAtTime(v, t, tc); } catch (e) { try { param.value = v; } catch (e2) { } }
  }

  function makeNoiseBuffer() {
    var len = Math.floor(ctx.sampleRate * 2);
    var b = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function noiseSource(rate) {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf; s.loop = true;
    if (rate) s.playbackRate.value = rate;
    return s;
  }
  function osc(type, f) {
    var o = ctx.createOscillator();
    o.type = type; o.frequency.value = f;
    return o;
  }
  function gain(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  function filt(type, f, q) {
    var bq = ctx.createBiquadFilter();
    bq.type = type; bq.frequency.value = f; if (q != null) bq.Q.value = q;
    return bq;
  }
  function shaper(k) {
    var ws = ctx.createWaveShaper();
    var n = 1024, c = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
    ws.curve = c;
    return ws;
  }
  function chain(nodes) { for (var i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; }
  function startAll(list, t) { for (var i = 0; i < list.length; i++) { try { list[i].start(t, list[i]._off || 0); } catch (e) { } } }
  function stopAll(list, t) { for (var i = 0; i < list.length; i++) { try { list[i].stop(t); } catch (e) { } } }

  function silentWavURI() {
    // 0.05 s, 8 kHz, 8-bit mono silence
    var n = 400, sr = 8000;
    function u32(v) { return String.fromCharCode(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255); }
    function u16(v) { return String.fromCharCode(v & 255, (v >> 8) & 255); }
    var s = 'RIFF' + u32(36 + n) + 'WAVEfmt ' + u32(16) + u16(1) + u16(1) + u32(sr) + u32(sr) + u16(1) + u16(8) + 'data' + u32(n);
    for (var i = 0; i < n; i++) s += String.fromCharCode(128);
    return 'data:audio/wav;base64,' + root.btoa(s);
  }

  // ------------------------------------------------------------------ context / unlock
  function createContext() {
    if (ctx || !AC) return ctx;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) {
      try { ctx = new AC(); } catch (e2) { ctx = null; return null; }
    }
    try {
      master = gain(0.9);
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
      comp.attack.value = 0.004; comp.release.value = 0.2;
      master.connect(comp); comp.connect(ctx.destination);
      sfxBus = gain(0.85); sfxBus.connect(master);
      // v11: music, engine and wind run through one "bed" gain so the hype clip can duck them together
      bedBus = gain(1); bedBus.connect(master);
      engineBus = gain(0.75); engineBus.connect(bedBus);
      musicBus = gain(0); musicBus.connect(bedBus);
      // v2: the music has two layers — a calm Mediterranean loop and an intense war layer
      calmBus = gain(1); calmBus.connect(musicBus);
      intenseBus = gain(0); intenseBus.connect(musicBus);
      windBus = gain(0.8); windBus.connect(bedBus);
      noiseBuf = makeNoiseBuffer();
    } catch (e) { ctx = null; return null; }
    return ctx;
  }

  function tryResume() {
    if (!ctx) return;
    if (ctx.state !== 'running' && ctx.resume) {
      try { var p = ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
    }
  }

  function playSilentBuffer() {
    try {
      var b = ctx.createBuffer(1, 1, 22050);
      var s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination);
      if (s.start) s.start(0); else if (s.noteOn) s.noteOn(0);
    } catch (e) { }
  }

  function iosMuteWorkaround() {
    // Newer Safari: ask for a "playback" session so the silent switch doesn't mute game audio.
    try { if (root.navigator && root.navigator.audioSession) root.navigator.audioSession.type = 'playback'; } catch (e) { }
    // Older Safari: playing an HTML media element once switches the page's audio category.
    if (htmlUnlocked || !HAS_DOM || typeof root.Audio === 'undefined' || !root.btoa) return;
    try {
      var a = new root.Audio();
      a.setAttribute('playsinline', '');
      a.setAttribute('x-webkit-airplay', 'deny');
      a.preload = 'auto';
      a.volume = 0.01;
      a.src = silentWavURI();
      var p = a.play();
      // only a play() that really started counts; a rejected one is retried on the next gesture
      if (p && p.then) p.then(function () { htmlUnlocked = true; }, function () { });
      else htmlUnlocked = true;
    } catch (e) { }
  }

  function onGesture() {
    if (ctx && ctx.state !== 'running') tryResume();
    if (ctx && !htmlUnlocked) iosMuteWorkaround();
  }
  function installGestureResume() {
    if (gestureInstalled || !HAS_DOM || !root.addEventListener) return;
    gestureInstalled = true;
    var opts = { capture: true, passive: true };
    try {
      // pointerdown carries no user activation on touch devices: listen on the release instead
      root.addEventListener('pointerup', onGesture, opts);
      root.addEventListener('touchend', onGesture, opts);
      root.addEventListener('click', onGesture, opts);
      root.addEventListener('keydown', onGesture, opts);
      document.addEventListener('visibilitychange', function () {
        if (!ctx) return;
        if (document.hidden) {
          try { var p = ctx.suspend && ctx.suspend(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
        } else tryResume();
      });
      root.addEventListener('pageshow', function () { tryResume(); });
    } catch (e) { }
  }

  function wire() {
    if (wired || !RB.bus) return;
    wired = true;
    RB.bus.on('screen', function () { musicTick(); });
    RB.bus.on('boostStart', function () { if (engine.voice) engine.boostKick = true; });
    RB.bus.on('land', function (e) {
      if (e && !e.hard && e.airTime > 0.35) play('softland');
    });
    RB.bus.on('flip', function () { play('flip'); });
    RB.bus.on('damage', function (e) {
      if (!e) return;
      var src = String(e.source || '');
      if (e.zone === 'rider' || /head|helmet/.test(src)) { play('helmetBump'); return; }
      if (/rock/.test(src)) { play('rockfall'); return; }
      // enemy attacks already sound through 'playerHit'
      if (running() && lastPlayed.playerHit != null && ctx.currentTime - lastPlayed.playerHit < 0.2) return;
      if (e.amount > 2) play('clank');
    });
    RB.bus.on('respawn', function () { engine.rpm = 0; engine.thr = 0; engine.deadT = 0; });
    // ---- v2 events
    var on = function (evt, fn) { RB.bus.on(evt, function (e) { try { fn(e || {}); } catch (err) { } }); };
    on('trick', function (e) { play('trick', e); });
    on('comboEnd', function (e) { if (e.points > 0) play('combo', e); });
    on('comboLost', function () { play('comboLost'); });
    on('enemyHit', function (e) { play('enemyHit', e); });
    on('enemyKilled', function (e) { if (!(e.enemy && e.enemy.boss)) play('enemyKilled', e); });   // bosses get 'bossDefeated'
    on('playerHit', function (e) {
      var src = String(e.source || '');
      if (/molotov|fire|flame/.test(src)) play('molotov');
      else if (/rock/.test(src)) play('rockfall');
      play('playerHit', e);
    });
    on('shot', function (e) { var n = SHOT[String(e.weapon || '')]; if (n) play(n, e); });
    on('rockfall', function () { play('rockfall'); });
    on('grapple', function () { play('grapple'); });                    // v14: the grappling hook yanks the bike over the void
    on('enemySpawn', function (e) { var ty = e.enemy && e.enemy.type; if (ty === 'zeppelin' || ty === 'arpionista' || ty === 'boss_gladiatori') play('propeller'); });
    on('bossStart', function (e) { play('bossStart', e); music_.bossHold = 4; musicTick(); });
    on('bossPhase', function (e) { play('bossPhase', e); });
    on('bossDefeated', function (e) { play('bossDefeated', e); music_.bossHold = 0; });
    on('stew', function () { play('stew'); });
    on('cooked', function () { play('cooked'); });
    on('robbed', function () { play('robbed'); });
    // v11: Tung Tung Tung Sahur drumming his bat on the road, the "six seven" jingle, and the hype clip
    on('tung', function (e) { play('tung', e); });
    on('sahurWarn', function (e) { play('sahurWarn', e); });            // Phase A: Ultra drum roll before he enters
    on('sixseven', function () { play('sixseven'); hypeWant(2, 'sixseven'); });
    on('trick', function (e) {
      var id = String(e.id || ''), mult = +e.mult || 1;
      if (/^(back|front)flip[23]$/.test(id) || id === 'sahur' || id === 'super_corsaro' || mult >= 4) hypeWant(2, id);
      else if (/^(back|front)flip$/.test(id) || id === 'schivata' || mult >= 3) hypeWant(1, id);
    });
    on('bossDefeated', function () { hypeWant(2, 'boss'); });
  }
  // weapon (player or enemy) → sound
  var SHOT = {
    flamer: 'shot_flamer', flamer_gun: 'shot_flamer', fire: 'shot_flamer',
    pastizzi: 'shot_cannon', cannon: 'shot_cannon', pastizzi_cannon: 'shot_cannon', bomb: 'shot_cannon',
    scrap: 'shot_scrap', scrap_cannon: 'shot_scrap', shotgun: 'shot_scrap', sniper: 'shot_scrap', bolt: 'shot_scrap', cecchino: 'shot_scrap',
    harpoon: 'harpoon', arpione: 'harpoon', net: 'harpoon',
    tesla: 'tesla', tesla_coil: 'tesla', lightning: 'tesla',
    skyharpoon: 'grapple', sky_harpoon: 'grapple', thunder: 'thunder', thunder_cannon: 'thunder', missile: 'missile', rust_missiles: 'missile',
    molotov: 'molotov'
  };

  // ------------------------------------------------------------------ speech ducking
  // iOS plays speechSynthesis far quieter than WebAudio: while an utterance is queued/speaking ('tts')
  // or a listening question is open ('quiz') the whole master bus (music, engine, wind, sfx) is ramped
  // down hard. Reasons are counted separately; the lowest level wins.
  var MASTER = 0.9;
  var DUCK_LEVEL = { tts: 0.12, quiz: 0.22 };
  var duckReasons = {};
  function duckLevel() {
    var l = 1;
    for (var k in duckReasons) if (duckReasons[k]) l = Math.min(l, duckReasons[k]);
    return l;
  }
  function applyDuck() {
    if (!ctx || !master) return;
    var lvl = duckLevel();
    try { master.gain.cancelScheduledValues(ctx.currentTime); } catch (e) { }
    set(master.gain, MASTER * lvl, ctx.currentTime, lvl < 1 ? 0.04 : 0.3);
  }
  function duckForSpeech(on, reason) {
    reason = reason || 'tts';
    if (on) duckReasons[reason] = DUCK_LEVEL[reason] || 0.15;
    else delete duckReasons[reason];
    applyDuck();
    return duckLevel();
  }

  function unlock() {
    if (!AC) return;
    if (!ctx) { if (!createContext()) { return; } applyDuck(); }
    tryResume();
    playSilentBuffer();
    iosMuteWorkaround();
    installGestureResume();
    wire();
    hypeLoad();
    if (!tickTimer && root.setInterval) tickTimer = root.setInterval(tick, 50);
    musicTick();
  }

  // ------------------------------------------------------------------ voice budget
  var endTimes = [];
  var lastPlayed = {};
  function budgetOk(name, minGap, important) {
    var t = ctx.currentTime;
    var lp = lastPlayed[name];
    if (lp != null && t - lp < minGap) return false;
    var k = 0;
    for (var i = 0; i < endTimes.length; i++) if (endTimes[i] > t) endTimes[k++] = endTimes[i];
    endTimes.length = k;
    if (!important && endTimes.length > 26) return false;
    lastPlayed[name] = t;
    return true;
  }
  function track(tEnd) { endTimes.push(tEnd); }

  // ------------------------------------------------------------------ SFX building blocks
  // envelope gain: 0 → peak (attack) → ~0 (exp decay until t+dur)
  function envGain(dest, t, a, peak, dur) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.max(0.002, a));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, dur));
    g.connect(dest);
    return g;
  }
  // o: {type,f,f2,slide,t,a,d,v,filter:{type,f,f2,Q},detune,dest}
  function tone(o) {
    var t = o.t, d = o.d || 0.2;
    var g = envGain(o.dest || sfxBus, t, o.a || 0.005, o.v || 0.2, d);
    var src = osc(o.type || 'sine', o.f);
    if (o.detune) src.detune.value = o.detune;
    if (o.f2) {
      src.frequency.setValueAtTime(o.f, t);
      src.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t + (o.slide || d));
    }
    var last = src;
    if (o.filter) {
      var bq = filt(o.filter.type || 'lowpass', o.filter.f, o.filter.Q);
      if (o.filter.f2) {
        bq.frequency.setValueAtTime(o.filter.f, t);
        bq.frequency.exponentialRampToValueAtTime(o.filter.f2, t + d);
      }
      src.connect(bq); last = bq;
    }
    last.connect(g);
    src.start(t); src.stop(t + d + 0.05);
    track(t + d);
    return src;
  }
  // o: {t,d,v,a,type,f,f2,Q,rate,dest}
  function noise(o) {
    var t = o.t, d = o.d || 0.2;
    var g = envGain(o.dest || sfxBus, t, o.a || 0.003, o.v || 0.2, d);
    var src = noiseSource(o.rate || 1);
    var bq = filt(o.type || 'bandpass', o.f || 1000, o.Q != null ? o.Q : 1);
    if (o.f2) {
      bq.frequency.setValueAtTime(o.f, t);
      bq.frequency.exponentialRampToValueAtTime(o.f2, t + (o.slide || d));
    }
    src.connect(bq); bq.connect(g);
    src.start(t, Math.random() * 1.5); src.stop(t + d + 0.05);
    track(t + d);
    return src;
  }
  // inharmonic partials (bells, metal)
  function partials(t, base, list, v, dest) {
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      tone({ type: 'sine', f: base * p[0], t: t + (p[3] || 0), a: 0.002, d: p[2], v: v * p[1], dest: dest });
    }
  }

  // ------------------------------------------------------------------ SFX library
  var SFX = {
    click: function (t) {
      tone({ type: 'triangle', f: 1500, f2: 900, slide: 0.03, t: t, d: 0.05, v: 0.12 });
      noise({ t: t, d: 0.02, v: 0.05, type: 'highpass', f: 4000 });
    },
    pickup: function (t) {
      tone({ type: 'square', f: 523, t: t, d: 0.08, v: 0.07, filter: { type: 'lowpass', f: 3000 } });
      tone({ type: 'square', f: 784, t: t + 0.06, d: 0.1, v: 0.07, filter: { type: 'lowpass', f: 3000 } });
      tone({ type: 'triangle', f: 1046, f2: 1568, slide: 0.12, t: t + 0.12, d: 0.2, v: 0.12 });
    },
    scrap: function (t) {
      var b = 1650 * (0.9 + Math.random() * 0.22);
      partials(t, b, [[1, 0.5, 0.18], [1.62, 0.35, 0.12], [2.43, 0.3, 0.09], [3.18, 0.2, 0.06], [4.7, 0.12, 0.04]], 0.22);
      noise({ t: t, d: 0.03, v: 0.06, type: 'highpass', f: 5000 });
      if (Math.random() < 0.5) partials(t + 0.05, b * 1.12, [[1, 0.3, 0.08], [2.43, 0.2, 0.05]], 0.12);
    },
    crate: function (t) {
      var notes = [84, 88, 91, 96, 100];
      for (var i = 0; i < notes.length; i++) {
        var f = midiHz(notes[i]);
        tone({ type: 'sine', f: f, t: t + i * 0.055, a: 0.003, d: 0.7 - i * 0.06, v: 0.11 });
        tone({ type: 'sine', f: f * 2.76, t: t + i * 0.055, a: 0.002, d: 0.25, v: 0.03 });
      }
      noise({ t: t, d: 0.6, v: 0.05, type: 'highpass', f: 7000, a: 0.05 });
      tone({ type: 'triangle', f: midiHz(72), t: t, d: 0.5, v: 0.06 });
    },
    quiz: function (t) {
      // tense minor-second tremolo + rising filtered saw + low hit
      var g = envGain(sfxBus, t, 0.02, 0.12, 1.0);
      var am = gain(0.5); am.connect(g);
      var lfo = osc('square', 14), lg = gain(0.5); lfo.connect(lg); lg.connect(am.gain);
      var a = osc('sawtooth', midiHz(62)), b = osc('sawtooth', midiHz(63));
      var lp = filt('lowpass', 600, 6);
      lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(3500, t + 0.9);
      a.connect(lp); b.connect(lp); lp.connect(am);
      [a, b, lfo].forEach(function (n) { n.start(t); n.stop(t + 1.05); });
      track(t + 1);
      tone({ type: 'sine', f: 90, f2: 45, slide: 0.3, t: t, d: 0.45, v: 0.3 });
      noise({ t: t, d: 0.25, v: 0.08, type: 'bandpass', f: 400, Q: 0.7 });
      tone({ type: 'triangle', f: midiHz(86), t: t + 0.1, d: 0.6, v: 0.04, a: 0.2 });
    },
    correct: function (t) {
      var seq = [72, 76, 79, 84];
      for (var i = 0; i < seq.length; i++) {
        tone({ type: 'triangle', f: midiHz(seq[i]), t: t + i * 0.075, d: 0.22, v: 0.15 });
        tone({ type: 'square', f: midiHz(seq[i] + 12), t: t + i * 0.075, d: 0.12, v: 0.035, filter: { type: 'lowpass', f: 4000 } });
      }
      tone({ type: 'sine', f: midiHz(88), t: t + 0.3, d: 0.6, v: 0.09 });
      tone({ type: 'sine', f: midiHz(91), t: t + 0.3, d: 0.6, v: 0.06 });
    },
    wrong: function (t) {
      for (var i = 0; i < 2; i++) {
        var tt = t + i * 0.17;
        tone({ type: 'sawtooth', f: 116, t: tt, a: 0.005, d: 0.14, v: 0.12, filter: { type: 'lowpass', f: 900 } });
        tone({ type: 'sawtooth', f: 110, t: tt, a: 0.005, d: 0.14, v: 0.12, filter: { type: 'lowpass', f: 900 } });
      }
      tone({ type: 'square', f: 98, f2: 70, slide: 0.25, t: t + 0.34, d: 0.25, v: 0.07, filter: { type: 'lowpass', f: 700 } });
    },
    explode: function (t) {
      noise({ t: t, d: 1.2, v: 0.55, a: 0.004, type: 'lowpass', f: 4000, f2: 180, Q: 0.8 });
      noise({ t: t, d: 0.35, v: 0.25, type: 'bandpass', f: 1800, f2: 500, Q: 0.6 });
      tone({ type: 'sine', f: 110, f2: 32, slide: 0.5, t: t, d: 0.7, v: 0.6 });
      tone({ type: 'triangle', f: 60, f2: 28, slide: 0.6, t: t + 0.02, d: 0.8, v: 0.3 });
      for (var i = 0; i < 4; i++) noise({ t: t + 0.15 + Math.random() * 0.5, d: 0.05, v: 0.06, type: 'highpass', f: 3000 });
    },
    boost: function (t) {
      noise({ t: t, d: 0.7, v: 0.32, a: 0.06, type: 'bandpass', f: 350, f2: 3200, slide: 0.45, Q: 1.2 });
      tone({ type: 'sawtooth', f: 180, f2: 720, slide: 0.35, t: t, d: 0.45, v: 0.08, filter: { type: 'lowpass', f: 1500, f2: 4000 } });
      tone({ type: 'sine', f: 70, f2: 40, slide: 0.2, t: t, d: 0.25, v: 0.25 });
    },
    boostsoft: function (t) {
      noise({ t: t, d: 0.5, v: 0.18, a: 0.05, type: 'bandpass', f: 300, f2: 2400, slide: 0.35, Q: 1.2 });
    },
    land: function (t) {
      tone({ type: 'sine', f: 130, f2: 45, slide: 0.15, t: t, d: 0.25, v: 0.5 });
      noise({ t: t, d: 0.18, v: 0.22, type: 'lowpass', f: 1200, f2: 300 });
      partials(t + 0.01, 420, [[1, 0.4, 0.1], [2.3, 0.3, 0.07], [3.7, 0.2, 0.05]], 0.12);
    },
    softland: function (t) {
      tone({ type: 'sine', f: 110, f2: 55, slide: 0.1, t: t, d: 0.14, v: 0.22 });
      noise({ t: t, d: 0.08, v: 0.07, type: 'lowpass', f: 900 });
    },
    crash: function (t) {
      tone({ type: 'sine', f: 120, f2: 38, slide: 0.3, t: t, d: 0.45, v: 0.55 });
      for (var i = 0; i < 5; i++) {
        var tt = t + i * 0.055 + Math.random() * 0.03;
        noise({ t: tt, d: 0.09 + Math.random() * 0.08, v: 0.28 - i * 0.03, type: 'bandpass', f: 600 + Math.random() * 2400, Q: 1.5 });
      }
      partials(t + 0.02, 520 + Math.random() * 120, [[1, 0.5, 0.35], [1.47, 0.35, 0.25], [2.09, 0.3, 0.2], [2.9, 0.25, 0.15], [4.1, 0.15, 0.1]], 0.2);
      partials(t + 0.24, 780, [[1, 0.4, 0.2], [1.73, 0.3, 0.12], [2.61, 0.2, 0.1]], 0.12);
      noise({ t: t + 0.3, d: 0.5, v: 0.1, type: 'lowpass', f: 2500, f2: 400 });
    },
    splash: function (t) {
      noise({ t: t, d: 0.9, v: 0.4, a: 0.01, type: 'lowpass', f: 5000, f2: 500, Q: 0.5 });
      noise({ t: t + 0.02, d: 0.4, v: 0.18, type: 'highpass', f: 2500 });
      tone({ type: 'sine', f: 140, f2: 60, slide: 0.2, t: t, d: 0.3, v: 0.35 });
      for (var i = 0; i < 7; i++) {
        var f = 500 + Math.random() * 900;
        tone({ type: 'sine', f: f, f2: f * 1.9, slide: 0.06, t: t + 0.25 + Math.random() * 0.7, d: 0.07, v: 0.05 });
      }
    },
    checkpoint: function (t) {
      // church bell: hum, prime, minor tierce, quint, nominal — "ding-dong" of two bells
      var bell = [[0.5, 0.5, 2.6], [1, 0.6, 2.0], [1.19, 0.35, 1.6], [1.5, 0.25, 1.2], [2, 0.4, 1.0], [2.66, 0.15, 0.6], [3.01, 0.1, 0.45]];
      partials(t, 392, bell, 0.16);
      partials(t + 0.5, 311, bell, 0.14);
      noise({ t: t, d: 0.03, v: 0.06, type: 'bandpass', f: 2500, Q: 2 });
      noise({ t: t + 0.5, d: 0.03, v: 0.05, type: 'bandpass', f: 2000, Q: 2 });
    },
    finish: function (t) {
      var brass = function (m, tt, d, v) {
        tone({ type: 'sawtooth', f: midiHz(m), t: tt, a: 0.03, d: d, v: v, filter: { type: 'lowpass', f: 2600, Q: 1 } });
        tone({ type: 'sawtooth', f: midiHz(m), detune: 9, t: tt, a: 0.03, d: d, v: v * 0.7, filter: { type: 'lowpass', f: 2000 } });
      };
      var s = 0.13;
      brass(67, t, 0.12, 0.08); brass(67, t + s, 0.12, 0.08); brass(67, t + 2 * s, 0.12, 0.08);
      brass(72, t + 3 * s, 0.35, 0.1);
      brass(70, t + 3 * s + 0.36, 0.14, 0.08);
      brass(72, t + 3 * s + 0.52, 0.14, 0.08);
      var tc = t + 3 * s + 0.7;
      brass(76, tc, 1.4, 0.08); brass(72, tc, 1.4, 0.06); brass(79, tc, 1.4, 0.06); brass(60, tc, 1.4, 0.07);
      tone({ type: 'sine', f: 65, f2: 40, slide: 0.3, t: tc, d: 0.5, v: 0.35 });
      noise({ t: tc, d: 1.4, v: 0.05, type: 'highpass', f: 6000, a: 0.02 });
    },
    buy: function (t) {
      noise({ t: t, d: 0.025, v: 0.15, type: 'bandpass', f: 3000, Q: 3 });
      noise({ t: t + 0.07, d: 0.025, v: 0.15, type: 'bandpass', f: 2500, Q: 3 });
      noise({ t: t + 0.1, d: 0.22, v: 0.08, type: 'lowpass', f: 600 });
      partials(t + 0.16, 2093, [[1, 0.5, 0.7], [1.5, 0.3, 0.5], [2.01, 0.3, 0.4], [2.76, 0.15, 0.3]], 0.16);
      partials(t + 0.16, 2637, [[1, 0.4, 0.6]], 0.12);
    },
    horn: function (t) {
      var seq = [[67, 0.11], [71, 0.11], [74, 0.11], [79, 0.3], [0, 0.08], [74, 0.11], [79, 0.38]];
      var tt = t;
      for (var i = 0; i < seq.length; i++) {
        var m = seq[i][0], d = seq[i][1];
        if (m) {
          var f = midiHz(m - 12);
          tone({ type: 'square', f: f, t: tt, a: 0.01, d: d, v: 0.1, filter: { type: 'bandpass', f: 900, Q: 1.2 } });
          tone({ type: 'square', f: f * 1.26, t: tt, a: 0.01, d: d, v: 0.08, filter: { type: 'bandpass', f: 1100, Q: 1.2 } });
        }
        tt += d + 0.02;
      }
    },
    empty: function (t) {
      var gaps = [0, 0.14, 0.31, 0.53, 0.82, 1.2];
      for (var i = 0; i < gaps.length; i++) {
        var tt = t + gaps[i], v = 0.32 * (1 - i / gaps.length);
        tone({ type: 'sine', f: 85 - i * 6, f2: 40, slide: 0.08, t: tt, d: 0.1, v: v });
        noise({ t: tt, d: 0.07, v: v * 0.45, type: 'bandpass', f: 900 - i * 80, Q: 1 });
      }
      tone({ type: 'sawtooth', f: 520, f2: 60, slide: 1.1, t: t, d: 1.2, v: 0.05, filter: { type: 'lowpass', f: 1500, f2: 300 } });
    },
    radio: function (t) {
      noise({ t: t, d: 0.18, v: 0.14, a: 0.005, type: 'bandpass', f: 1800, f2: 900, Q: 2.5 });
      tone({ type: 'square', f: 1200, t: t + 0.16, d: 0.06, v: 0.04, filter: { type: 'lowpass', f: 3000 } });
      tone({ type: 'square', f: 1600, t: t + 0.23, d: 0.07, v: 0.04, filter: { type: 'lowpass', f: 3000 } });
      noise({ t: t + 0.3, d: 0.06, v: 0.06, type: 'bandpass', f: 2200, Q: 3 });
    },
    flip: function (t) {
      tone({ type: 'triangle', f: midiHz(79), t: t, d: 0.12, v: 0.1 });
      tone({ type: 'triangle', f: midiHz(84), t: t + 0.07, d: 0.25, v: 0.1 });
      noise({ t: t, d: 0.3, v: 0.04, type: 'highpass', f: 6000 });
    },
    clank: function (t) {
      partials(t, 700 + Math.random() * 300, [[1, 0.5, 0.12], [1.83, 0.35, 0.09], [2.7, 0.25, 0.06]], 0.13);
      noise({ t: t, d: 0.05, v: 0.08, type: 'bandpass', f: 1500, Q: 1 });
    },

    // ---------------------------------------------------------------- v2: weapons
    shot_flamer: function (t) {
      noise({ t: t, d: 0.45, v: 0.3, a: 0.03, type: 'bandpass', f: 450, f2: 1500, slide: 0.2, Q: 0.8 });
      noise({ t: t, d: 0.4, v: 0.28, a: 0.02, type: 'lowpass', f: 320, Q: 0.7 });
      tone({ type: 'sine', f: 75, f2: 50, slide: 0.2, t: t, d: 0.25, v: 0.18 });
      for (var i = 0; i < 4; i++) noise({ t: t + 0.04 + Math.random() * 0.3, d: 0.02, v: 0.08, type: 'highpass', f: 2600 });
    },
    shot_cannon: function (t) {   // the pastizzi cannon: a deep boom and a comic "plop"
      tone({ type: 'sine', f: 160, f2: 40, slide: 0.18, t: t, d: 0.38, v: 0.55 });
      noise({ t: t, d: 0.32, v: 0.35, type: 'lowpass', f: 2600, f2: 220, Q: 0.7 });
      tone({ type: 'sine', f: 300, f2: 950, slide: 0.08, t: t + 0.04, d: 0.11, v: 0.09 });
      tone({ type: 'sine', f: 1900, f2: 850, slide: 0.6, t: t + 0.12, d: 0.6, v: 0.025 });
    },
    shot_scrap: function (t) {     // scrap shotgun: blast + rattling bolts
      noise({ t: t, d: 0.12, v: 0.45, a: 0.001, type: 'highpass', f: 1200 });
      noise({ t: t, d: 0.3, v: 0.22, type: 'lowpass', f: 2200, f2: 300, Q: 0.8 });
      tone({ type: 'sine', f: 105, f2: 44, slide: 0.16, t: t, d: 0.22, v: 0.42 });
      for (var i = 0; i < 5; i++) {
        var b = 1500 + Math.random() * 2600;
        partials(t + 0.03 + Math.random() * 0.2, b, [[1, 0.5, 0.05], [1.71, 0.3, 0.035]], 0.07);
      }
    },
    harpoon: function (t) {
      noise({ t: t, d: 0.25, v: 0.16, type: 'bandpass', f: 2200, f2: 600, Q: 1.4 });
      tone({ type: 'sawtooth', f: 185, f2: 150, slide: 0.5, t: t + 0.03, d: 0.5, v: 0.09, filter: { type: 'lowpass', f: 1900, f2: 400 } });
      tone({ type: 'triangle', f: 370, f2: 300, slide: 0.4, t: t + 0.03, d: 0.4, v: 0.05 });
      for (var i = 0; i < 8; i++) noise({ t: t + 0.06 + i * 0.033, d: 0.016, v: 0.06 - i * 0.005, type: 'bandpass', f: 2800 + Math.random() * 1200, Q: 4 });
    },
    tesla: function (t) {
      for (var i = 0; i < 10; i++) {
        tone({ type: 'square', f: 200 + Math.random() * 1700, t: t + i * 0.028, d: 0.035, v: 0.045, filter: { type: 'bandpass', f: 2200, Q: 0.8 } });
      }
      noise({ t: t, d: 0.35, v: 0.12, type: 'highpass', f: 3000 });
      tone({ type: 'sawtooth', f: 60, t: t, a: 0.01, d: 0.38, v: 0.08, filter: { type: 'lowpass', f: 900 } });
      noise({ t: t + 0.3, d: 0.05, v: 0.22, type: 'bandpass', f: 5000, Q: 0.8 });
    },
    // ---------------------------------------------------------------- v2: combat
    enemyHit: function (t) {
      partials(t, 300 + Math.random() * 140, [[1, 0.5, 0.12], [2.1, 0.35, 0.08], [3.3, 0.2, 0.05]], 0.16);
      noise({ t: t, d: 0.06, v: 0.16, type: 'bandpass', f: 900, Q: 1 });
      tone({ type: 'sine', f: 140, f2: 60, slide: 0.1, t: t, d: 0.13, v: 0.26 });
    },
    enemyKilled: function (t) {
      noise({ t: t, d: 0.8, v: 0.42, a: 0.004, type: 'lowpass', f: 3200, f2: 160, Q: 0.8 });
      tone({ type: 'sine', f: 95, f2: 30, slide: 0.45, t: t, d: 0.55, v: 0.5 });
      for (var i = 0; i < 5; i++) {
        partials(t + 0.12 + Math.random() * 0.5, 500 + Math.random() * 1400, [[1, 0.5, 0.08], [1.9, 0.3, 0.05]], 0.07);
      }
      tone({ type: 'triangle', f: midiHz(88), t: t + 0.22, d: 0.18, v: 0.06 });
      tone({ type: 'triangle', f: midiHz(93), t: t + 0.3, d: 0.3, v: 0.06 });
    },
    playerHit: function (t) {
      tone({ type: 'sine', f: 95, f2: 38, slide: 0.2, t: t, d: 0.3, v: 0.55 });
      noise({ t: t, d: 0.18, v: 0.3, type: 'bandpass', f: 1200, Q: 0.8 });
      noise({ t: t, d: 0.25, v: 0.2, type: 'lowpass', f: 420 });
      partials(t + 0.01, 480 + Math.random() * 120, [[1, 0.45, 0.15], [1.53, 0.3, 0.1], [2.4, 0.2, 0.07]], 0.12);
    },
    molotov: function (t) {
      for (var i = 0; i < 6; i++) tone({ type: 'sine', f: 2500 + Math.random() * 3500, t: t + Math.random() * 0.12, d: 0.06 + Math.random() * 0.09, v: 0.04 });
      noise({ t: t, d: 0.15, v: 0.16, type: 'highpass', f: 4000 });
      noise({ t: t + 0.05, d: 0.75, v: 0.36, a: 0.06, type: 'lowpass', f: 200, f2: 1700, slide: 0.25, Q: 0.8 });
      for (i = 0; i < 5; i++) noise({ t: t + 0.2 + Math.random() * 0.6, d: 0.02, v: 0.07, type: 'highpass', f: 2400 });
    },
    rockfall: function (t) {
      noise({ t: t, d: 1.4, v: 0.34, a: 0.25, type: 'lowpass', f: 180, Q: 0.7 });
      for (var i = 0; i < 5; i++) {
        var tt = t + 0.2 + i * 0.17 + Math.random() * 0.1;
        tone({ type: 'sine', f: 85, f2: 40, slide: 0.12, t: tt, d: 0.18, v: 0.3 - i * 0.03 });
        noise({ t: tt, d: 0.12, v: 0.2, type: 'lowpass', f: 900, f2: 200 });
      }
    },
    // ---------------------------------------------------------------- v2: tricks
    trick: function (t, o) {
      var n = clamp((o && (o.combo || o.mult)) | 0, 1, 8);
      var base = 72 + [0, 2, 4, 7, 9, 12, 14, 16][n - 1];
      var step = [0, 4, 7, 12];
      for (var i = 0; i < step.length; i++) {
        tone({ type: 'triangle', f: midiHz(base + step[i]), t: t + i * 0.045, d: 0.16, v: 0.1 });
        tone({ type: 'square', f: midiHz(base + step[i] + 12), t: t + i * 0.045, d: 0.08, v: 0.025, filter: { type: 'lowpass', f: 4500 } });
      }
      var id = String((o && o.id) || '');
      if (/flip/.test(id)) noise({ t: t, d: 0.35, v: 0.1, a: 0.05, type: 'bandpass', f: 600, f2: 3500, slide: 0.3, Q: 1.2 });
      if (o && o.big) {
        tone({ type: 'sine', f: midiHz(base + 19), t: t + 0.2, d: 0.6, v: 0.07 });
        noise({ t: t + 0.18, d: 0.6, v: 0.05, type: 'highpass', f: 7000, a: 0.03 });
        tone({ type: 'sine', f: 70, f2: 45, slide: 0.2, t: t, d: 0.3, v: 0.3 });
      }
    },
    combo: function (t, o) {
      var coins = clamp(2 + ((o && o.scrap) | 0), 3, 9);
      for (var i = 0; i < coins; i++) {
        var b = 1700 * (0.92 + Math.random() * 0.2);
        partials(t + i * 0.05, b, [[1, 0.5, 0.15], [1.62, 0.3, 0.1], [2.43, 0.25, 0.07]], 0.12);
      }
      var tc = t + coins * 0.05 + 0.04;
      var big = o && o.mult >= 3;
      var chord = big ? [62, 66, 69, 74] : [67, 71, 74];
      for (i = 0; i < chord.length; i++) {
        tone({ type: 'sawtooth', f: midiHz(chord[i]), t: tc, a: 0.02, d: big ? 0.8 : 0.45, v: 0.06, filter: { type: 'lowpass', f: 2600, Q: 1 } });
        tone({ type: 'sawtooth', f: midiHz(chord[i]), detune: 10, t: tc, a: 0.02, d: big ? 0.8 : 0.45, v: 0.04, filter: { type: 'lowpass', f: 2000 } });
      }
      tone({ type: 'sine', f: 70, f2: 42, slide: 0.2, t: tc, d: 0.3, v: 0.3 });
    },
    comboLost: function (t) {   // "wah-wah-waaah"
      var seq = [[58, 57, 0.2], [57, 56, 0.2], [56, 52, 0.55]];
      var tt = t;
      for (var i = 0; i < seq.length; i++) {
        tone({ type: 'sawtooth', f: midiHz(seq[i][0]), f2: midiHz(seq[i][1]), slide: seq[i][2], t: tt, a: 0.02, d: seq[i][2], v: 0.09, filter: { type: 'lowpass', f: 1100, f2: 500 } });
        tt += seq[i][2] + 0.03;
      }
      tone({ type: 'sine', f: 80, f2: 45, slide: 0.2, t: t, d: 0.2, v: 0.2 });
    },
    // ---------------------------------------------------------------- v2: bosses
    bossStart: function (t) {
      var horn = [38, 45, 50];
      for (var i = 0; i < horn.length; i++) {
        tone({ type: 'sawtooth', f: midiHz(horn[i]), t: t, a: 0.12, d: 1.7, v: 0.1, filter: { type: 'lowpass', f: 500, f2: 1500, Q: 1.5 } });
        tone({ type: 'sawtooth', f: midiHz(horn[i]), detune: 14, t: t, a: 0.12, d: 1.7, v: 0.07, filter: { type: 'lowpass', f: 450, f2: 1300 } });
      }
      partials(t + 0.05, 104, [[1, 0.5, 3], [1.47, 0.4, 2.4], [2.09, 0.3, 2], [2.56, 0.25, 1.6], [3.2, 0.2, 1.2], [4.1, 0.12, 0.9]], 0.2);
      var hits = [0, 0.32, 0.48, 1.0];
      for (i = 0; i < hits.length; i++) warDrum(t + hits[i], 1, sfxBus);
      noise({ t: t, d: 1.6, v: 0.08, a: 1.2, type: 'bandpass', f: 300, f2: 2500, slide: 1.5, Q: 0.7 });
    },
    bossPhase: function (t) {
      for (var i = 0; i < 4; i++) tone({ type: 'square', f: i % 2 ? 660 : 880, t: t + i * 0.13, d: 0.12, v: 0.05, filter: { type: 'bandpass', f: 1200, Q: 1 } });
      noise({ t: t + 0.5, d: 0.5, v: 0.28, type: 'bandpass', f: 1500, Q: 0.6 });
      partials(t + 0.5, 430, [[1, 0.5, 0.5], [1.47, 0.35, 0.35], [2.09, 0.3, 0.3], [2.9, 0.2, 0.2]], 0.18);
      for (i = 0; i < 8; i++) noise({ t: t + i * 0.055 * (1 - i * 0.06), d: 0.05, v: 0.12 + i * 0.02, type: 'lowpass', f: 700 });
      warDrum(t + 0.5, 1.2, sfxBus);
    },
    bossDefeated: function (t) {
      SFX.explode(t);
      SFX.explode(t + 0.38);
      tone({ type: 'sine', f: 70, f2: 25, slide: 1.2, t: t + 0.7, d: 1.4, v: 0.5 });
      var brass = function (m, tt, d, v) {
        tone({ type: 'sawtooth', f: midiHz(m), t: tt, a: 0.03, d: d, v: v, filter: { type: 'lowpass', f: 2800, Q: 1 } });
        tone({ type: 'sawtooth', f: midiHz(m), detune: 9, t: tt, a: 0.03, d: d, v: v * 0.7, filter: { type: 'lowpass', f: 2100 } });
      };
      var tf = t + 1.0, s = 0.15;
      brass(62, tf, 0.14, 0.08); brass(66, tf + s, 0.14, 0.08); brass(69, tf + 2 * s, 0.14, 0.08);
      brass(74, tf + 3 * s, 0.4, 0.1);
      brass(72, tf + 3 * s + 0.42, 0.14, 0.08);
      var tc = tf + 3 * s + 0.6;
      brass(74, tc, 1.8, 0.08); brass(78, tc, 1.8, 0.06); brass(81, tc, 1.8, 0.06); brass(50, tc, 1.8, 0.08);
      partials(tc, 147, [[1, 0.5, 2.5], [1.47, 0.35, 2], [2.09, 0.3, 1.6], [2.76, 0.2, 1.2]], 0.15);
      warDrum(tc, 1.2, sfxBus);
      noise({ t: tc, d: 1.8, v: 0.05, type: 'highpass', f: 6000, a: 0.02 });
    },
    // ---------------------------------------------------------------- v2: Nonna's stew, the trip
    stew: function (t) {   // slurp + bubbling pot + a happy "mmm!"
      noise({ t: t, d: 0.38, v: 0.2, a: 0.04, type: 'bandpass', f: 380, f2: 2300, slide: 0.32, Q: 4 });
      noise({ t: t + 0.42, d: 0.22, v: 0.14, a: 0.03, type: 'bandpass', f: 500, f2: 2600, slide: 0.18, Q: 4 });
      for (var i = 0; i < 9; i++) {
        var f = 180 + Math.random() * 320;
        tone({ type: 'sine', f: f, f2: f * 1.7, slide: 0.05, t: t + 0.1 + Math.random() * 0.9, d: 0.06, v: 0.06 });
      }
      tone({ type: 'triangle', f: midiHz(72), t: t + 0.8, a: 0.04, d: 0.25, v: 0.08 });
      tone({ type: 'triangle', f: midiHz(76), t: t + 1.02, a: 0.04, d: 0.45, v: 0.08 });
      tone({ type: 'sine', f: midiHz(88), t: t + 1.02, d: 0.5, v: 0.03 });
    },
    cooked: function (t) {  // Nonna's pot bubbling, the kitchen bell, a mandolin flourish
      for (var i = 0; i < 12; i++) {
        var f = 160 + Math.random() * 260;
        tone({ type: 'sine', f: f, f2: f * 1.8, slide: 0.05, t: t + Math.random() * 0.8, d: 0.06, v: 0.06 });
      }
      noise({ t: t, d: 0.9, v: 0.04, a: 0.2, type: 'lowpass', f: 500 });
      partials(t + 0.7, 2637, [[1, 0.5, 0.9], [2.01, 0.25, 0.5], [2.76, 0.15, 0.35]], 0.14);
      var fl = [74, 78, 81, 86, 81, 86];
      for (i = 0; i < fl.length; i++) tone({ type: 'triangle', f: midiHz(fl[i]), t: t + 0.95 + i * 0.07, d: i === fl.length - 1 ? 0.6 : 0.12, v: 0.08 });
    },
    robbed: function (t) {  // coins spilling, a dramatic "dun-dun-duuun" and a pirate laugh
      for (var i = 0; i < 10; i++) {
        var b = 2200 - i * 90 + Math.random() * 200;
        partials(t + i * 0.06 + Math.random() * 0.03, b, [[1, 0.5, 0.12], [1.62, 0.3, 0.08]], 0.1);
      }
      var dun = [[55, 0.18], [55, 0.18], [51, 0.9]], tt = t + 0.65;
      for (i = 0; i < dun.length; i++) {
        tone({ type: 'sawtooth', f: midiHz(dun[i][0] - 12), t: tt, a: 0.02, d: dun[i][1], v: 0.11, filter: { type: 'lowpass', f: 900 } });
        tone({ type: 'sawtooth', f: midiHz(dun[i][0]), detune: 8, t: tt, a: 0.02, d: dun[i][1], v: 0.07, filter: { type: 'lowpass', f: 1400 } });
        tt += dun[i][1] + 0.05;
      }
      for (i = 0; i < 4; i++) {
        var hf = 210 - i * 14;
        tone({ type: 'sawtooth', f: hf, f2: hf * 0.85, slide: 0.12, t: tt + 0.05 + i * 0.16, a: 0.01, d: 0.12, v: 0.08, filter: { type: 'bandpass', f: 750, Q: 4 } });
      }
    },
    sputter: function (t) {   // worn motor: coughs (combustion) or arcing crackle (electric)
      var comb = !!COMBUSTION[engine.vtype || ''];
      var n = 2 + Math.floor(Math.random() * 3), tt = t;
      for (var i = 0; i < n; i++) {
        if (comb) {
          noise({ t: tt, d: 0.045, v: 0.2, type: 'bandpass', f: 380 + Math.random() * 350, Q: 1.2 });
          tone({ type: 'sine', f: 75, f2: 38, slide: 0.05, t: tt, d: 0.07, v: 0.16 });
        } else {
          noise({ t: tt, d: 0.03, v: 0.09, type: 'highpass', f: 3000 });
          tone({ type: 'square', f: 110 + Math.random() * 40, t: tt, d: 0.05, v: 0.04, filter: { type: 'lowpass', f: 1500 } });
        }
        tt += 0.05 + Math.random() * 0.09;
      }
    },
    // v11: a hollow wooden knock (Tung Tung Tung Sahur's bat on the road); o.dist fades it with distance
    tung: function (t, o) {
      var d = o && isFinite(o.dist) ? o.dist : 6, v = clamp(1.15 - d / 26, 0.12, 1) * (o && o.big ? 1.3 : 1);
      var f = o && o.big ? 150 : (o && o.i === 2 ? 210 : 180);
      tone({ type: 'sine', f: f * 1.6, f2: f, slide: 0.05, t: t, a: 0.002, d: 0.22, v: 0.32 * v });
      tone({ type: 'triangle', f: f * 2.9, f2: f * 2.2, slide: 0.04, t: t, a: 0.001, d: 0.07, v: 0.12 * v });
      noise({ t: t, d: 0.04, v: 0.16 * v, type: 'bandpass', f: 900, Q: 2.5 });
      if (o && o.big) noise({ t: t, d: 0.18, v: 0.12, type: 'lowpass', f: 600, f2: 120 });
    },
    // Phase A (Ultra): a war-drum roll that swells for ~2.4 s, then three huge booms (TUNG … TUNG … TUNG)
    sahurWarn: function (t) {
      var tt = t, i, n = 26;
      for (i = 0; i < n; i++) {
        var k = i / n, v = 0.05 + 0.2 * k;
        tone({ type: 'sine', f: 120 + 40 * k, f2: 70, slide: 0.06, t: tt, a: 0.002, d: 0.12, v: v });
        noise({ t: tt, d: 0.03, v: 0.05 + 0.08 * k, type: 'bandpass', f: 700, Q: 2 });
        tt += 0.11 - 0.05 * k;
      }
      for (i = 0; i < 3; i++) {
        var tb = tt + 0.12 + i * 0.3;
        tone({ type: 'sine', f: 190, f2: 55, slide: 0.12, t: tb, a: 0.002, d: 0.45, v: 0.42 });
        tone({ type: 'triangle', f: 420, f2: 260, slide: 0.05, t: tb, a: 0.001, d: 0.08, v: 0.14 });
        noise({ t: tb, d: 0.25, v: 0.18, type: 'lowpass', f: 700, f2: 110 });
      }
    },
    // v11: "six … seven!" — two bouncy notes, a hand-clap and a sparkle run
    sixseven: function (t) {
      var n = [[79, 0], [84, 0.17], [88, 0.34], [91, 0.42], [96, 0.5]];
      for (var i = 0; i < n.length; i++) {
        var big = i < 2;
        tone({ type: 'square', f: midiHz(n[i][0]), t: t + n[i][1], a: 0.004, d: big ? 0.16 : 0.12, v: big ? 0.1 : 0.06, filter: { type: 'lowpass', f: 3800 } });
        tone({ type: 'triangle', f: midiHz(n[i][0] - 12), t: t + n[i][1], d: big ? 0.2 : 0.1, v: big ? 0.14 : 0.05 });
      }
      noise({ t: t + 0.17, d: 0.06, v: 0.14, type: 'bandpass', f: 1600, Q: 0.9 });
      noise({ t: t + 0.34, d: 0.06, v: 0.14, type: 'bandpass', f: 1700, Q: 0.9 });
      partials(t + 0.5, midiHz(96), [[1, 0.5, 0.6], [2.76, 0.2, 0.3], [5.4, 0.1, 0.15]], 0.1);
    },
    // ---------------------------------------------------------------- v14 world 3 "Malta nel Cielo"
    thunder: function (t) {        // a thunderclap: sharp crack, then a low rolling rumble
      noise({ t: t, d: 0.09, v: 0.4, a: 0.001, type: 'highpass', f: 2500 });
      tone({ type: 'square', f: 1800, f2: 300, slide: 0.06, t: t, d: 0.08, v: 0.05, filter: { type: 'bandpass', f: 2400, Q: 0.7 } });
      noise({ t: t + 0.03, d: 1.1, v: 0.34, a: 0.02, type: 'lowpass', f: 900, f2: 120, Q: 0.7 });
      tone({ type: 'sine', f: 70, f2: 38, slide: 0.9, t: t + 0.02, a: 0.02, d: 0.95, v: 0.3 });
    },
    grapple: function (t) {        // a hook fired on a chain: twang + rattling links + clunk
      tone({ type: 'sawtooth', f: 520, f2: 260, slide: 0.12, t: t, d: 0.16, v: 0.07, filter: { type: 'lowpass', f: 2600 } });
      noise({ t: t, d: 0.18, v: 0.14, type: 'bandpass', f: 3000, f2: 900, Q: 1.2 });
      for (var i = 0; i < 6; i++) noise({ t: t + 0.05 + i * 0.035, d: 0.018, v: 0.07 - i * 0.008, type: 'bandpass', f: 3200 + i * 150, Q: 5 });
      tone({ type: 'sine', f: 150, f2: 70, slide: 0.08, t: t + 0.26, d: 0.12, v: 0.22 });
    },
    missile: function (t) {        // a rust rocket leaves the rack: pop + whoosh
      tone({ type: 'sine', f: 180, f2: 60, slide: 0.1, t: t, d: 0.14, v: 0.24 });
      noise({ t: t, d: 0.5, v: 0.2, a: 0.01, type: 'bandpass', f: 600, f2: 2600, Q: 0.9 });
      noise({ t: t + 0.05, d: 0.35, v: 0.08, type: 'highpass', f: 4000 });
    },
    propeller: function (t) {      // a sky ship comes into hearing: a short putter of a propeller engine
      for (var i = 0; i < 7; i++) tone({ type: 'square', f: 64 + (i % 2) * 6, t: t + i * 0.07, a: 0.004, d: 0.05, v: 0.05, filter: { type: 'lowpass', f: 500 } });
      noise({ t: t, d: 0.5, v: 0.05, a: 0.1, type: 'bandpass', f: 380, Q: 2 });
    },
    helmetBump: function (t) {   // "bonk!" plus a few cartoon birds
      tone({ type: 'triangle', f: 540, f2: 250, slide: 0.07, t: t, d: 0.13, v: 0.26 });
      tone({ type: 'sine', f: 1080, t: t, d: 0.08, v: 0.06 });
      noise({ t: t, d: 0.025, v: 0.13, type: 'bandpass', f: 1800, Q: 1.5 });
      for (var i = 0; i < 3; i++) tone({ type: 'sine', f: 2600 + i * 180, f2: 3200 + i * 150, slide: 0.06, t: t + 0.14 + i * 0.09, d: 0.07, v: 0.025 });
    }
  };
  var GAP = {
    scrap: 0.035, click: 0.03, clank: 0.15, softland: 0.15, radio: 0.2, checkpoint: 0.4, finish: 1, quiz: 0.3, crash: 0.4, explode: 0.08,
    shot_flamer: 0.12, shot_cannon: 0.1, shot_scrap: 0.08, harpoon: 0.2, tesla: 0.12, enemyHit: 0.06, enemyKilled: 0.08,
    playerHit: 0.12, molotov: 0.12, rockfall: 0.6, trick: 0.08, combo: 0.3, comboLost: 0.6, bossStart: 2, bossPhase: 0.8,
    bossDefeated: 3, stew: 0.5, cooked: 1, robbed: 1.5, sputter: 0.25, helmetBump: 0.2, tung: 0.06, sahurWarn: 2, sixseven: 0.5,
    thunder: 0.25, grapple: 0.15, missile: 0.08, propeller: 2.5
  };
  var IMPORTANT = {
    finish: 1, crash: 1, explode: 1, checkpoint: 1, correct: 1, wrong: 1, quiz: 1, splash: 1, empty: 1,
    bossStart: 1, bossPhase: 1, bossDefeated: 1, combo: 1, comboLost: 1, robbed: 1, stew: 1, cooked: 1, playerHit: 1, enemyKilled: 1, sixseven: 1, sahurWarn: 1
  };

  // ------------------------------------------------------------------ v11 hype clip ("TIKI TIKI")
  // The one sampled sound: a few seconds of the player's song, played when something crazy happens.
  // Change the file / excerpt only here: src (served path), start (s into the file), dur (s, null = to the end).
  // Quick version (single salto, x3 combo, perfect dodge): `short` seconds starting `shortStart` s into the excerpt;
  // the full excerpt plays for big moments (boss, double/triple flips, 67 bonus, combo x4+). tiki.mp4 (v4.4: 7.5 s, song
  // 6.5–14.0 s, audio only) is quiet build-up until the drop at 2.10 s, then the "tiki tiki" part; the quick version
  // starts at the drop and runs 4 s.
  var HYPE = { src: 'audio/tiki.mp4', start: 0, dur: null, short: 4.0, shortStart: 2.07, fade: 0.3, vol: 0.95, cooldown: 4.0, duck: 0.3 };
  var hype_ = { buf: null, el: null, loading: false, failed: false, mode: null, lastAt: -1e9, until: 0, want: 0, why: null, timer: null, plays: 0, err: null };
  function hypeAllowed() { return soundOn() && settings().hype !== false; }
  function pageOk() {
    var loc = root.location, pr = loc && loc.protocol;
    return HAS_DOM && (pr === 'http:' || pr === 'https:' || pr === 'file:');
  }
  // once, lazily, from unlock() (= inside the first user gesture, so iOS lets the element / context play)
  function hypeLoad() {
    if (hype_.loading || hype_.buf || hype_.el || hype_.failed || !pageOk()) return;
    hype_.loading = true;
    var fileUrl = root.location.protocol === 'file:';
    if (ctx && root.fetch && !fileUrl) {
      root.fetch(HYPE.src).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      }).then(function (ab) {
        return new Promise(function (res, rej) {
          var p = ctx.decodeAudioData(ab, res, rej);       // old Safari: callbacks only
          if (p && p.then) p.then(res, rej);
        });
      }).then(function (buf) {
        hype_.buf = buf; hype_.mode = 'buffer'; hype_.loading = false;
      }).catch(function (e) { hype_.err = String(e && e.message || e); hypeElement(); });
    } else hypeElement();
  }
  // fallback (file://, no fetch, decode failed): a plain media element, without ducking precision
  function hypeElement() {
    hype_.loading = false;
    if (typeof root.Audio === 'undefined') { hype_.failed = true; return; }
    try {
      var a = new root.Audio();
      if (a.setAttribute) { a.setAttribute('playsinline', ''); a.setAttribute('x-webkit-airplay', 'deny'); }
      a.preload = 'auto'; a.src = HYPE.src;
      if (a.load) a.load();
      hype_.el = a; hype_.mode = 'element';
    } catch (e) { hype_.failed = true; hype_.err = String(e && e.message || e); }
  }
  // triggers ask for a level (1 = short, 2 = full) — requests of one moment (a landing fires several tricks)
  // are merged for 40 ms, then the clip plays once; never stacked, cooldown from the start of the last one
  function hypeWant(level, why) {
    if (!hypeAllowed() || !(hype_.buf || hype_.el)) return;
    if (level > hype_.want) { hype_.want = level; hype_.why = why; }
    if (!hype_.timer && root.setTimeout) hype_.timer = root.setTimeout(hypeFlush, 40);
  }
  function hypeFlush() {
    var lv = hype_.want, why = hype_.why;
    hype_.timer = null; hype_.want = 0; hype_.why = null;
    if (lv) hypePlay(lv >= 2, why);
  }
  // → {off: seconds into the file, len: seconds to play}
  function hypeSpan(full) {
    var total = hype_.buf ? hype_.buf.duration - HYPE.start : (hype_.el && isFinite(hype_.el.duration) ? hype_.el.duration - HYPE.start : 4);
    var len = HYPE.dur != null ? Math.min(HYPE.dur, total) : total;
    if (full) return { off: HYPE.start, len: Math.max(0.3, len) };
    var ss = clamp(+HYPE.shortStart || 0, 0, Math.max(0, len - 0.5));
    return { off: HYPE.start + ss, len: Math.max(0.3, Math.min(len - ss, HYPE.short)) };
  }
  function hypePlay(full, why) {
    if (!hypeAllowed()) return false;
    var now = nowMs() / 1000;
    if (now < hype_.until || now - hype_.lastAt < HYPE.cooldown) return false;
    var span = hypeSpan(full), len = span.len, fade = Math.min(HYPE.fade, len * 0.3);
    if (hype_.buf && running()) {
      var t = ctx.currentTime + 0.02;
      var src = ctx.createBufferSource(); src.buffer = hype_.buf;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(HYPE.vol, t + 0.012);
      g.gain.setValueAtTime(HYPE.vol, t + len - fade);
      g.gain.linearRampToValueAtTime(0.0001, t + len);
      src.connect(g); g.connect(sfxBus);
      src.start(t, span.off, len + 0.02);
      track(t + len);
      if (bedBus) {                                      // duck music, engine and wind under the clip
        var bg = bedBus.gain;
        try { bg.cancelScheduledValues(t); } catch (e) { }
        bg.setValueAtTime(bg.value, t); bg.linearRampToValueAtTime(HYPE.duck, t + 0.08);
        bg.setValueAtTime(HYPE.duck, t + len - 0.05); bg.linearRampToValueAtTime(1, t + len + 0.45);
      }
    } else if (hype_.el) {
      var a = hype_.el;
      try {
        if (a.pause) a.pause();
        a.currentTime = span.off; a.volume = HYPE.vol;
        var p = a.play(); if (p && p.catch) p.catch(function () { });
        var stopAt = len, steps = 5;
        for (var k = 1; k <= steps; k++) (function (k) {
          root.setTimeout(function () { try { a.volume = Math.max(0, HYPE.vol * (1 - k / steps)); if (k === steps && a.pause) a.pause(); } catch (e) { } }, (stopAt - fade + fade * k / steps) * 1000);
        })(k);
      } catch (e) { return false; }
    } else return false;
    hype_.lastAt = now; hype_.until = now + len; hype_.plays++;
    if (RB.bus) RB.bus.emit('hype', { full: !!full, reason: why || null, len: len });
    return true;
  }

  function play(name, opts) {
    if (!running() || !soundOn()) return;
    var fn = SFX[name];
    if (!fn) return;
    if (!budgetOk(name, GAP[name] != null ? GAP[name] : 0.05, !!IMPORTANT[name])) return;
    try { fn(ctx.currentTime + 0.01, opts || null); } catch (e) { }
  }

  // big war drum (shared by boss stingers and the intense music layer)
  function warDrum(t, v, dest) {
    tone({ type: 'sine', f: 72, f2: 40, slide: 0.22, t: t, a: 0.003, d: 0.55, v: 0.5 * v, dest: dest });
    tone({ type: 'triangle', f: 150, f2: 70, slide: 0.06, t: t, d: 0.12, v: 0.12 * v, dest: dest });
    noise({ t: t, d: 0.1, v: 0.16 * v, type: 'lowpass', f: 1100, f2: 250, dest: dest });
  }

  // ------------------------------------------------------------------ engine voices
  // Each builder returns {out, srcs, set(p, t), pop(t, amt)}. p = {rpm, thr, air, dead}
  var TC = 0.045;

  function vtwinBuffer() {
    // 4 uneven firing cycles (two pulses per 720°: at 0 and ~0.44 of the cycle) at base 7.5 Hz
    var sr = ctx.sampleRate, cyc = Math.floor(sr / 7.5), n = cyc * 4;
    var b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    var lp = 0;
    for (var c = 0; c < 4; c++) {
      var jitter = [0, 0.44 + (Math.random() - 0.5) * 0.03];
      for (var k = 0; k < 2; k++) {
        var start = c * cyc + Math.floor(jitter[k] * cyc) + Math.floor((Math.random() - 0.5) * cyc * 0.02);
        var amp = (k === 0 ? 1 : 0.85) * (0.9 + Math.random() * 0.2);
        var len = Math.floor(cyc * 0.42);
        for (var i = 0; i < len; i++) {
          var idx = (start + i + n) % n, tt = i / sr;
          var env = Math.exp(-tt * 38);
          var nz = Math.random() * 2 - 1; lp += (nz - lp) * 0.15;
          d[idx] += amp * env * (0.75 * Math.sin(2 * Math.PI * 52 * tt) + 0.35 * Math.sin(2 * Math.PI * 107 * tt + 1) + 0.9 * lp);
        }
      }
    }
    var mx = 0;
    for (var j = 0; j < n; j++) mx = Math.max(mx, Math.abs(d[j]));
    if (mx > 0) for (j = 0; j < n; j++) d[j] = d[j] / mx * 0.9;
    return b;
  }
  var vtwinBuf = null;

  function crackleNode(out, f) {
    var src = noiseSource(1); src._off = Math.random();
    var hp = filt('bandpass', f || 2200, 0.8);
    var g = gain(0);
    chain([src, hp, g, out]);
    return { src: src, g: g };
  }
  function popAt(cr, t, amt) {
    try {
      cr.g.gain.setValueAtTime(amt, t);
      cr.g.gain.setTargetAtTime(0, t + 0.004, 0.012);
    } catch (e) { }
  }

  var BUILD = {
    electric_weak: function () {
      var out = gain(0);
      var whine = osc('sawtooth', 200);
      var wob = osc('sine', 6.5), wobG = gain(5); wob.connect(wobG); wobG.connect(whine.frequency);
      var bp = filt('bandpass', 500, 2.5), wg = gain(0.9);
      chain([whine, bp, wg, out]);
      var cog = osc('square', 50), clp = filt('lowpass', 300, 1), cg = gain(0.25);
      chain([cog, clp, cg, out]);
      // rattle of the friction roller: noise gated by a square LFO
      var nz = noiseSource(1); nz._off = Math.random();
      var rbp = filt('bandpass', 1900, 1.6), ram = gain(0.5), rg = gain(0.1);
      chain([nz, rbp, ram, rg, out]);
      var lfo = osc('square', 10), lfoG = gain(0.5); lfo.connect(lfoG); lfoG.connect(ram.gain);
      return {
        out: out, srcs: [whine, wob, cog, nz, lfo],
        set: function (p, t) {
          var f = 170 + p.rpm * 780 + p.thr * 40;
          set(whine.frequency, f, t, TC);
          set(bp.frequency, f * 2.2, t, TC);
          set(cog.frequency, f * 0.25, t, TC);
          set(lfo.frequency, 6 + p.rpm * 26, t, TC);
          set(rg.gain, 0.06 + p.rpm * 0.3 + p.thr * 0.1, t, TC);
          set(out.gain, p.dead ? 0 : clamp(p.thr * 0.6 + p.rpm * 0.5, 0, 1) * 0.24, t, p.dead ? 0.15 : TC);
        },
        pop: function () { }
      };
    },
    electric: function () {
      var out = gain(0);
      var o1 = osc('triangle', 300), o2 = osc('sine', 600), o3 = osc('sine', 900);
      var g1 = gain(0.6), g2 = gain(0.25), g3 = gain(0.08);
      var lp = filt('lowpass', 6000, 0.7);
      o1.connect(g1); o2.connect(g2); o3.connect(g3); g1.connect(lp); g2.connect(lp); g3.connect(lp); lp.connect(out);
      var nz = noiseSource(1); nz._off = Math.random();
      var hbp = filt('bandpass', 4200, 1.2), hg = gain(0);
      chain([nz, hbp, hg, out]);
      return {
        out: out, srcs: [o1, o2, o3, nz],
        set: function (p, t) {
          var f = 260 + p.rpm * 1900 + p.thr * 30;
          set(o1.frequency, f, t, TC); set(o2.frequency, f * 2, t, TC); set(o3.frequency, f * 3.01, t, TC);
          set(hg.gain, p.rpm * 0.25, t, TC);
          set(lp.frequency, 2500 + p.thr * 4000, t, TC);
          set(out.gain, p.dead ? 0 : clamp(p.thr * 0.5 + p.rpm * 0.6, 0, 1) * 0.17, t, p.dead ? 0.15 : TC);
        },
        pop: function () { }
      };
    },
    twostroke: function () {
      var out = gain(0);
      var a = osc('sawtooth', 60), b = osc('square', 120), bg = gain(0.4);
      var mix = gain(0.7);
      a.connect(mix); b.connect(bg); bg.connect(mix);
      var am = gain(0.65);
      var lfo = osc('square', 30), lfoG = gain(0.3); lfo.connect(lfoG); lfoG.connect(am.gain);
      var ws = shaper(2.5), lp = filt('lowpass', 1200, 5);
      chain([mix, am, ws, lp, out]);
      var nz = noiseSource(1); nz._off = Math.random();
      var nbp = filt('bandpass', 400, 2), ng = gain(0.05);
      chain([nz, nbp, ng, out]);
      var cr = crackleNode(out, 2400);
      return {
        out: out, srcs: [a, b, lfo, nz, cr.src],
        set: function (p, t) {
          var f = 42 + p.rpm * 180 + p.thr * 10;
          set(a.frequency, f, t, TC); set(b.frequency, f * 2.01, t, TC); set(lfo.frequency, f * 0.5, t, TC);
          set(nbp.frequency, f * 6, t, TC);
          set(ng.gain, 0.04 + p.thr * 0.12, t, TC);
          set(lp.frequency, 700 + p.thr * 2200 + p.rpm * 1800, t, TC);
          set(out.gain, p.dead ? 0 : 0.07 + p.thr * 0.13 + p.rpm * 0.06, t, p.dead ? 0.25 : TC);
        },
        pop: function (t, amt) { popAt(cr, t, amt * 0.9); }
      };
    },
    vtwin: function () {
      var out = gain(0);
      if (!vtwinBuf) vtwinBuf = vtwinBuffer();
      var src = ctx.createBufferSource(); src.buffer = vtwinBuf; src.loop = true;
      var ws = shaper(1.6), lp = filt('lowpass', 500, 2);
      chain([src, ws, lp, out]);
      var sub = osc('sine', 15), sg = gain(0.25);
      chain([sub, sg, out]);
      var cr = crackleNode(out, 1500);
      return {
        out: out, srcs: [src, sub, cr.src],
        set: function (p, t) {
          var rate = 1 + p.rpm * 5.5 + p.thr * 0.3;
          set(src.playbackRate, rate, t, TC);
          set(sub.frequency, 7.5 * rate * 2, t, TC);
          set(lp.frequency, 350 + p.thr * 1300 + p.rpm * 900, t, TC);
          set(out.gain, p.dead ? 0 : 0.16 + p.thr * 0.18 + p.rpm * 0.06, t, p.dead ? 0.3 : TC);
        },
        pop: function (t, amt) { popAt(cr, t, amt * 1.1); }
      };
    },
    jet: function () {
      var out = gain(0);
      var nz = noiseSource(1); nz._off = Math.random();
      var lp = filt('lowpass', 600, 0.9), rg = gain(0.6);
      chain([nz, lp, rg, out]);
      var nz2 = noiseSource(0.5); nz2._off = Math.random();
      var lp2 = filt('lowpass', 140, 1), rum = gain(0.5);
      chain([nz2, lp2, rum, out]);
      var w1 = osc('sine', 1500), w2 = osc('sine', 2250), wg = gain(0.02), w2g = gain(0.4);
      w1.connect(wg); w2.connect(w2g); w2g.connect(wg); wg.connect(out);
      return {
        out: out, srcs: [nz, nz2, w1, w2],
        set: function (p, t) {
          set(lp.frequency, 250 + p.rpm * 2600 + p.thr * 1800, t, TC);
          set(rum.gain, 0.4 + p.thr * 0.6, t, TC);
          var wf = 1100 + p.rpm * 2800;
          set(w1.frequency, wf, t, TC); set(w2.frequency, wf * 1.5, t, TC);
          set(wg.gain, 0.012 + p.rpm * 0.03 + p.thr * 0.02, t, TC);
          set(out.gain, p.dead ? 0 : 0.12 + p.thr * 0.18 + p.rpm * 0.08, t, p.dead ? 0.4 : TC);
        },
        pop: function () { }
      };
    }
  };
  // how fast the audible revs follow the sim (jet spools slowly)
  var SPOOL = { electric_weak: 10, electric: 12, twostroke: 9, vtwin: 6, jet: 2.2 };
  var COMBUSTION = { twostroke: 1, vtwin: 1, jet: 1 };

  var engine = {
    type: null,          // requested sound type
    voice: null, vtype: null,
    boost: null,         // {src, bp, g}
    gainNode: null,      // per-voice-set master (engine on/off + quiz duck)
    rpm: 0, thr: 0, prevThr: 0,
    lastUpdate: 0, silentFor: 0, deadT: 0,
    boostKick: false,
    sput: null, sputCd: 0.5   // v2 worn-motor sputter gate
  };

  function destroyVoice(fadeSec) {
    if (!engine.voice) return;
    var v = engine.voice, b = engine.boost, g = engine.gainNode;
    var t = ctx.currentTime;
    try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fadeSec); } catch (e) { }
    stopAll(v.srcs, t + fadeSec + 0.05);
    if (b) stopAll([b.src], t + fadeSec + 0.05);
    root.setTimeout && root.setTimeout(function () { try { g.disconnect(); } catch (e) { } }, (fadeSec + 0.3) * 1000);
    engine.voice = null; engine.vtype = null; engine.boost = null; engine.gainNode = null; engine.sput = null;
  }

  function buildVoice(type) {
    if (!BUILD[type]) type = 'electric_weak';
    var g = gain(0); g.connect(engineBus);
    var v;
    try { v = BUILD[type](); } catch (e) { try { g.disconnect(); } catch (e2) { } return; }
    // sputter gate: a worn motor briefly cuts out (v2 wear system)
    var sg = gain(1);
    v.out.connect(sg); sg.connect(g);
    engine.sput = sg; engine.sputCd = 0.5;
    // shared boost whoosh layer
    var bs = noiseSource(1); bs._off = Math.random();
    var bbp = filt('bandpass', 600, 0.9), bg = gain(0);
    chain([bs, bbp, bg, g]);
    var t = ctx.currentTime + 0.02;
    startAll(v.srcs, t); startAll([bs], t);
    engine.voice = v; engine.vtype = type; engine.gainNode = g;
    engine.boost = { src: bs, bp: bbp, g: bg };
    engine.silentFor = 0;
  }

  function currentType() {
    if (engine.type) return engine.type;
    try { var s = RB.game && RB.game.session; if (s && s.stats && s.stats.sound) return s.stats.sound; } catch (e) { }
    return 'electric_weak';
  }

  function setEngine(type) {
    engine.type = BUILD[type] ? type : 'electric_weak';
    if (!ctx) return;
    if (engine.voice && engine.vtype !== engine.type) destroyVoice(0.25);
    engine.rpm = 0; engine.thr = 0; engine.deadT = 0;
  }

  function engineFadeOut(dt) {
    if (!engine.voice) return;
    var t = ctx.currentTime;
    set(engine.gainNode.gain, 0, t, 0.12);
    set(engine.boost.g.gain, 0, t, 0.08);
    engine.silentFor += dt;
    if (engine.silentFor > 1.2) destroyVoice(0.05);
  }

  // ------------------------------------------------------------------ wind ambience (v2)
  // One looping noise source feeds: a broad "rush" band, a low rumble and two narrow resonant
  // "howl" bands (storms). Levels follow |state.wind| (+ updrafts, gusts, own slow swells).
  var wind = {
    v: null, silentFor: 0,
    slowW: 0, swellPh: Math.random() * 6, drift: Math.random() * 6, gustAmt: 0
  };
  function buildWind() {
    var src = noiseSource(1); src._off = Math.random();
    var out = gain(0); out.connect(windBus);
    var rbp = filt('bandpass', 600, 0.6), rg = gain(0);
    var lp = filt('lowpass', 160, 0.7), lg = gain(0);
    var h1 = filt('bandpass', 420, 14), h2 = filt('bandpass', 640, 16), hg = gain(0);
    src.connect(rbp); rbp.connect(rg); rg.connect(out);
    src.connect(lp); lp.connect(lg); lg.connect(out);
    src.connect(h1); src.connect(h2); h1.connect(hg); h2.connect(hg); hg.connect(out);
    var t = ctx.currentTime + 0.02;
    startAll([src], t);
    set(out.gain, 1, t, 0.6);
    wind.v = { src: src, out: out, rbp: rbp, rg: rg, lg: lg, h1: h1, h2: h2, hg: hg };
    wind.silentFor = 0;
  }
  function destroyWind(fade) {
    var w = wind.v; if (!w) return;
    var t = ctx.currentTime;
    try { w.out.gain.cancelScheduledValues(t); w.out.gain.setValueAtTime(w.out.gain.value, t); w.out.gain.linearRampToValueAtTime(0, t + fade); } catch (e) { }
    stopAll([w.src], t + fade + 0.05);
    root.setTimeout && root.setTimeout(function () { try { w.out.disconnect(); } catch (e) { } }, (fade + 0.3) * 1000);
    wind.v = null;
  }
  function windFadeOut(dt) {
    if (!wind.v) return;
    set(wind.v.out.gain, 0, ctx.currentTime, 0.25);
    wind.silentFor += dt;
    if (wind.silentFor > 1.5) destroyWind(0.05);
  }
  function stormFactor(s, state) {
    var f = 0;
    try {
      var def = s && s.def;
      if (def && def.theme === 'storm') f = 1;
      if (def && def.chase && def.chase.type === 'storm') f = Math.max(f, state && state.chaseX != null ? 0.9 : 0.5);
      var b = s && s.enemies && s.enemies.boss;
      if (b && !b.dead && b.type === 'boss_tempesta') f = 1;
    } catch (e) { }
    return f;
  }
  function updateWind(state, dt, t) {
    if (!wind.v) buildWind();
    var w = wind.v; if (!w) return;
    wind.silentFor = 0;
    var s = null; try { s = RB.game && RB.game.session; } catch (e) { }
    var wx = Math.abs(+state.wind || 0), wy = Math.abs(+state.windY || 0);
    if (!isFinite(wx)) wx = 0; if (!isFinite(wy)) wy = 0;
    // gusts: wind rising faster than its slow average swells the sound
    wind.slowW += (wx - wind.slowW) * (1 - Math.exp(-dt / 2.5));
    var gust = clamp((wx - wind.slowW) / 4, 0, 1);
    wind.gustAmt += (gust - wind.gustAmt) * (1 - Math.exp(-dt * (gust > wind.gustAmt ? 6 : 1.2)));
    wind.swellPh += dt * (0.35 + 0.25 * Math.sin(wind.drift * 0.37));
    wind.drift += dt * 0.6;
    var swell = 0.5 + 0.5 * Math.sin(wind.swellPh) * Math.sin(wind.swellPh * 0.43 + 1.3);
    var storm = stormFactor(s, state);
    var a = clamp(wx / 16, 0, 1.25);
    var spd = Math.abs(+state.speed || 0);
    var rush = state.airborne ? clamp(spd / 25, 0, 1) * 0.45 : clamp(spd / 30, 0, 1) * 0.12;
    var lvl = clamp(0.05 + a * (0.7 + 0.3 * swell) + wind.gustAmt * 0.5 + clamp(wy / 8, 0, 1) * 0.4 + rush + storm * 0.25, 0, 1.5);
    var howl = clamp((wx - 8) / 10, 0, 1) * 0.8 + storm * (0.35 + 0.65 * a);
    howl = clamp(howl, 0, 1.2) * (0.55 + 0.45 * swell + wind.gustAmt * 0.5);
    var duck = 1;
    try { if (s && s.quiz) duck = 0.45; } catch (e) { }
    if (state.finished) duck *= 0.6;
    set(w.rg.gain, lvl * 0.85, t, 0.12);
    set(w.rbp.frequency, 320 + lvl * 850 + wind.gustAmt * 600, t, 0.2);
    set(w.lg.gain, lvl * 2.4, t, 0.15);
    set(w.hg.gain, howl * 5, t, 0.2);
    var hf = 360 + 200 * Math.sin(wind.drift * 0.71) + 120 * Math.sin(wind.drift * 1.9) + lvl * 180;
    set(w.h1.frequency, hf, t, 0.25);
    set(w.h2.frequency, hf * 1.52 + 40 * Math.sin(wind.drift * 1.3), t, 0.3);
    set(w.out.gain, duck, t, 0.1);
  }

  function update(state, dt) {
    if (!ctx) return;
    dt = (dt > 0 && dt < 0.25) ? dt : 0.016;
    engine.lastUpdate = nowMs();
    if (!state || !soundOn() || !running()) { engineFadeOut(dt); windFadeOut(dt); return; }
    try { updateWind(state, dt, ctx.currentTime); } catch (e) { }
    var type = currentType();
    if (engine.voice && engine.vtype !== type) destroyVoice(0.2);
    if (!engine.voice) { buildVoice(type); if (!engine.voice) return; }
    engine.silentFor = 0;

    var t = ctx.currentTime;
    var thrIn = clamp(+state.throttle || 0, 0, 1);
    var rpmIn = clamp(+state.rpm || 0, 0, 1.3);
    var dead = !!(state.crashed || state.outOfEnergy || (state.energy != null && state.energy <= 0));
    if (dead) thrIn = 0;
    var target = rpmIn;
    if (state.airborne && thrIn > 0.05) target = Math.max(target, Math.min(1.15, rpmIn + 0.35 * thrIn + 0.15));
    if (COMBUSTION[type]) target = Math.max(target, 0.06 + thrIn * 0.12);   // idle + load
    if (state.boosting) target = Math.min(1.3, target + 0.12);
    if (state.finished) thrIn *= 0.4;

    var k = 1 - Math.exp(-dt * (SPOOL[type] || 8));
    engine.rpm += (target - engine.rpm) * k;
    engine.thr += (thrIn - engine.thr) * (1 - Math.exp(-dt * 14));

    // overrun crackle for combustion engines: throttle chopped at high revs
    if (!dead && (type === 'twostroke' || type === 'vtwin')) {
      var drop = engine.prevThr - thrIn;
      if (drop > 0.4 && engine.rpm > 0.35) {
        var nPops = 2 + Math.floor(Math.random() * 3);
        for (var i = 0; i < nPops; i++) engine.voice.pop(t + 0.02 + i * (0.05 + Math.random() * 0.07), 0.25 + Math.random() * 0.25);
      } else if (thrIn < 0.1 && engine.rpm > 0.45 && Math.random() < dt * 3) {
        engine.voice.pop(t + 0.01, 0.12 + Math.random() * 0.15);
      }
    }
    engine.prevThr = thrIn;

    // worn motor (state.wear.motor > 0.5): random cut-outs + coughs, more often under load
    var wm = (state.wear && +state.wear.motor) || 0;
    if (!dead && wm > 0.5 && engine.sput && !state.finished) {
      engine.sputCd -= dt;
      var rate = (wm - 0.5) * 2 * (0.35 + thrIn * 1.3) * 1.6;   // cut-outs per second
      if (engine.sputCd <= 0 && Math.random() < rate * dt) {
        engine.sputCd = 0.35 + Math.random() * 0.6 * (1.4 - wm);
        var sp = engine.sput.gain, len = 0.05 + Math.random() * 0.1 * (0.5 + wm), dips = Math.random() < 0.5 ? 2 : 1;
        try {
          sp.cancelScheduledValues(t);
          sp.setValueAtTime(1, t);
          var tt = t;
          for (var di = 0; di < dips; di++) {
            sp.linearRampToValueAtTime(0.1, tt + 0.025);
            sp.setValueAtTime(0.1, tt + 0.025 + len);
            sp.linearRampToValueAtTime(1, tt + 0.06 + len);
            tt += 0.08 + len;
          }
        } catch (e) { }
        engine.rpm *= 0.86;
        play('sputter');
      }
    }

    if (dead) engine.deadT += dt; else engine.deadT = 0;
    engine.voice.set({ rpm: engine.rpm, thr: engine.thr, air: !!state.airborne, dead: dead }, t);

    // boost whoosh layer
    var bo = engine.boost;
    if (state.boosting && !dead) {
      if (engine.boostKick) { engine.boostKick = false; play('boostsoft'); }
      set(bo.g.gain, 0.22, t, 0.03);
      set(bo.bp.frequency, 900 + engine.rpm * 1800, t, 0.15);
    } else {
      engine.boostKick = false;
      set(bo.g.gain, 0, t, 0.12);
      set(bo.bp.frequency, 500, t, 0.3);
    }

    // master engine level: duck during the slowed-down quiz
    var duck = 1;
    try { var s = RB.game && RB.game.session; if (s && s.quiz) duck = 0.3; } catch (e) { }
    set(engine.gainNode.gain, duck, t, 0.08);
  }

  // ------------------------------------------------------------------ music (Andalusian cadence in D minor, ~95 bpm)
  var BPM = 95, EIGHTH = 60 / BPM / 2;
  var CHORDS = [   // 8-bar form
    [62, 65, 69], [60, 64, 67], [58, 62, 65], [57, 61, 64],
    [62, 65, 69], [55, 58, 62], [57, 61, 64], [57, 61, 64]
  ];
  var ARP = [
    [0, 2, 4, 3, 5, 3, 4, 2],
    [0, 1, 2, 4, 3, 2, 1, 2],
    [3, 2, 0, 2, 4, 2, 5, 4],
    [0, 2, 1, 3, 2, 4, 3, 5]
  ];
  var SCALE = [69, 70, 73, 74, 76, 77, 79, 81, 82];   // D harmonic minor, upper register
  var DRUM = ['D', 'T', '', 'T', 'D', '', 'T', ''];   // maqsum-ish
  var music_ = {
    requested: true, on: false, step: 0, next: 0, cycle: 0,
    drone: null, plucks: {}, melIdx: 4, pattern: 0,
    // v2 intense layer (war drums + distorted bass ostinato) for chases and bosses
    intensity: 0, target: 0, boss: false, bossHold: 0, lastT: 0, bass: null
  };

  // --- intense layer ------------------------------------------------------------
  // 2-bar war-drum pattern on the eighth grid: B = big war drum, m = tom, M = tom flam, A = anvil (scrap metal)
  var WAR = ['B', '', 'm', 'B', 'A', 'm', '', 'm', 'B', '', 'm', 'B', 'A', 'm', 'M', 'M'];
  // bass ostinato in sixteenths relative to the bar's chord root (2 per eighth)
  var OST = [0, 0, 12, 0, 0, 0, 7, 0, 0, 0, 12, 0, 0, 7, 10, 12];

  function bassChain() {
    if (music_.bass) return music_.bass;
    var inp = gain(1), ws = shaper(4), lp = filt('lowpass', 700, 2.5), out = gain(0.32);
    chain([inp, ws, lp, out, intenseBus]);
    music_.bass = { inp: inp, lp: lp };
    return music_.bass;
  }
  function bassNote(m, t, d, v) {
    var b = bassChain();
    var o = osc('sawtooth', midiHz(m));
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(b.inp);
    o.start(t); o.stop(t + d + 0.03);
  }
  function tom(t, v, f) {
    tone({ type: 'sine', f: f || 150, f2: (f || 150) * 0.6, slide: 0.1, t: t, d: 0.24, v: 0.3 * v, dest: intenseBus });
    noise({ t: t, d: 0.05, v: 0.08 * v, type: 'bandpass', f: 420, Q: 1, dest: intenseBus });
  }
  function anvil(t, v) {
    partials(t, 980 + Math.random() * 40, [[1, 0.5, 0.25], [2.76, 0.3, 0.15], [5.4, 0.15, 0.08]], 0.1 * v, intenseBus);
    noise({ t: t, d: 0.06, v: 0.12 * v, type: 'highpass', f: 2500, dest: intenseBus });
  }
  function scheduleIntense(t, stepInBar, chord) {
    var it = music_.intensity;
    var pos = music_.step % 16, hit = WAR[pos];
    var hard = it > 0.75 || music_.boss;
    if (hit === 'B') warDrum(t, 0.9, intenseBus);
    else if (hit === 'm') tom(t, 0.8, 150);
    else if (hit === 'M') { tom(t, 0.7, 165); tom(t + EIGHTH / 2, 0.85, 175); }
    else if (hit === 'A' && it > 0.3) anvil(t, hard ? 1 : 0.6);
    if (hard && hit === '' ) tom(t + EIGHTH / 2, 0.35, 190);   // ghost notes when it gets hot
    // distorted bass ostinato
    var root = chord[0] - 24;
    for (var k = 0; k < 2; k++) {
      var idx = stepInBar * 2 + k;
      var acc = (idx % 4 === 0) ? 1 : 0.7;
      bassNote(root + OST[idx], t + k * EIGHTH / 2, EIGHTH * 0.48, 0.5 * acc);
    }
    // boss fights: brass stabs on the downbeat of each bar
    if (music_.boss && stepInBar === 0) {
      for (var i = 0; i < 3; i++) {
        tone({ type: 'sawtooth', f: midiHz(chord[i] - 12), t: t, a: 0.02, d: 0.42, v: 0.05, dest: intenseBus, filter: { type: 'lowpass', f: 1600, f2: 500 } });
        tone({ type: 'sawtooth', f: midiHz(chord[i] - 12), detune: 12, t: t, a: 0.02, d: 0.42, v: 0.035, dest: intenseBus, filter: { type: 'lowpass', f: 1400 } });
      }
    }
  }

  // how dangerous is the ride right now? (0 = calm, 1 = boss fight)
  function dangerTarget() {
    music_.boss = false;
    var g = RB.game;
    if (!g || g.screen !== 'play') return 0;
    var s = g.session;
    if (!s || !s.sim || !s.sim.state) return 0;
    var st = s.sim.state;
    if (st.finished || s.over) return 0;
    var v = 0;
    var en = s.enemies;
    if (en) {
      var b = en.boss;
      if (b && !b.dead) { v = 1; music_.boss = true; }
      else if (en.list && en.list.length) {
        var n = 0;
        for (var i = 0; i < en.list.length; i++) {
          var e = en.list[i];
          if (e && !e.dead && Math.abs((+e.x || 0) - st.x) < 45) n++;
        }
        if (n) v = Math.min(0.8, 0.35 + 0.13 * n);
      }
    }
    if (music_.bossHold > 0 && !music_.boss) { v = Math.max(v, 0.9); music_.boss = true; }
    if (s.def && s.def.chase && st.chaseX != null) {
      var gap = (+st.x || 0) - st.chaseX;
      v = Math.max(v, 0.55 + 0.4 * (1 - clamp(gap / 40, 0, 1)));
    }
    if (s.kind === 'trip' || (s.def && s.def.kind === 'trip')) v = Math.max(v, 0.4);
    if (st.crashed) v *= 0.4;
    if (s.paused) v *= 0.5;
    return clamp(v, 0, 1);
  }

  function pluckBuffer(m) {
    var key = m;
    if (music_.plucks[key]) return music_.plucks[key];
    var sr = ctx.sampleRate, f = midiHz(m);
    var n = Math.floor(sr * 0.9);
    var b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    var D = sr / f - 0.5;                 // fractional delay for exact tuning
    var decay = 0.9965 - (m - 55) * 0.00006;
    var p0 = Math.ceil(D) + 2, lp = 0;
    for (var i = 0; i < p0 && i < n; i++) {
      var r = Math.random() * 2 - 1; lp += (r - lp) * 0.55;   // slightly darkened pick noise
      d[i] = lp * (1 - i / p0 * 0.3);
    }
    for (i = p0; i < n; i++) {
      var pos = i - D, i0 = Math.floor(pos), fr = pos - i0;
      var a = d[i0] * (1 - fr) + d[i0 + 1] * fr;
      var bb = d[i0 - 1] * (1 - fr) + d[i0] * fr;
      d[i] = decay * 0.5 * (a + bb);
    }
    var mx = 0;
    for (i = 0; i < n; i++) mx = Math.max(mx, Math.abs(d[i]));
    if (mx > 0) for (i = 0; i < n; i++) d[i] /= mx;
    // gentle fade at the very end so the buffer never clicks off
    var fl = Math.floor(sr * 0.05);
    for (i = 0; i < fl; i++) d[n - 1 - i] *= i / fl;
    music_.plucks[key] = b;
    return b;
  }

  function pluck(m, t, v, rate) {
    var s = ctx.createBufferSource();
    s.buffer = pluckBuffer(m);
    if (rate) s.playbackRate.value = rate;
    var g = gain(v);
    s.connect(g); g.connect(calmBus);
    s.start(t);
  }

  function drum(kind, t, v) {
    if (kind === 'D') {
      tone({ type: 'sine', f: 120, f2: 58, slide: 0.12, t: t, d: 0.28, v: 0.32 * v, dest: calmBus });
    } else if (kind === 'T') {
      noise({ t: t, d: 0.05, v: 0.12 * v, type: 'highpass', f: 3500, dest: calmBus });
      tone({ type: 'triangle', f: 640, t: t, d: 0.04, v: 0.04 * v, dest: calmBus });
    }
  }

  function startDrone(t) {
    if (music_.drone) return;
    var a = osc('sawtooth', midiHz(38)), b = osc('sawtooth', midiHz(45)), c = osc('sine', midiHz(50));
    b.detune.value = 4;
    var lp = filt('lowpass', 420, 0.8);
    var g = gain(0);
    var ag = gain(0.5), bg = gain(0.35), cg = gain(0.4);
    a.connect(ag); b.connect(bg); c.connect(cg); ag.connect(lp); bg.connect(lp); cg.connect(lp); lp.connect(g); g.connect(calmBus);
    var lfo = osc('sine', 0.13), lg = gain(160); lfo.connect(lg); lg.connect(lp.frequency);
    var srcs = [a, b, c, lfo];
    startAll(srcs, t);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 2.5);
    music_.drone = { srcs: srcs, g: g };
  }
  function stopDrone(t) {
    var d = music_.drone; if (!d) return;
    try { d.g.gain.cancelScheduledValues(t); d.g.gain.setValueAtTime(d.g.gain.value, t); d.g.gain.linearRampToValueAtTime(0, t + 0.6); } catch (e) { }
    stopAll(d.srcs, t + 0.7);
    music_.drone = null;
  }

  function scheduleStep(t) {
    var stepInBar = music_.step % 8;
    var bar = Math.floor(music_.step / 8) % CHORDS.length;
    if (music_.step % 64 === 0) { music_.cycle++; music_.pattern = Math.floor(Math.random() * ARP.length); }
    var chord = CHORDS[bar];
    var tones = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12, chord[2] + 12];
    var hot = music_.intensity;
    var melodic = (music_.cycle % 2 === 0) && hot < 0.5;   // every other 8-bar cycle carries a melody (calm only)
    var arp = ARP[(music_.pattern + (bar >= 4 ? 1 : 0)) % ARP.length];
    var swing = (stepInBar % 2 === 1) ? EIGHTH * 0.08 : 0;
    var tt = t + swing;

    // arpeggio (lighter under the melody)
    var note = tones[arp[stepInBar]];
    var acc = stepInBar === 0 ? 1 : (stepInBar % 2 === 0 ? 0.8 : 0.6);
    pluck(note, tt, (melodic ? 0.12 : 0.17) * acc);
    if (stepInBar === 0) pluck(chord[0] - 12, t, 0.16);   // bass on the downbeat

    // melody: quarter notes, random walk on D harmonic minor, landing on chord tones
    if (melodic && stepInBar % 2 === 0 && Math.random() < 0.8) {
      var mv = [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)];
      music_.melIdx = clamp(music_.melIdx + mv, 0, SCALE.length - 1);
      var mn = SCALE[music_.melIdx];
      if (stepInBar === 0) {   // snap downbeat to nearest chord tone (+12/+24)
        var best = mn, bd = 99;
        for (var i = 0; i < 3; i++) for (var o = 0; o <= 24; o += 12) {
          var c = chord[i] + o; if (Math.abs(c - mn) < bd) { bd = Math.abs(c - mn); best = c; }
        }
        mn = best;
      }
      if (stepInBar === 6 && Math.random() < 0.5) {
        for (var r = 0; r < 4; r++) pluck(mn, tt + r * EIGHTH / 2, 0.11 * (1 - r * 0.15));   // mandolin tremolo
      } else pluck(mn, tt, 0.15);
    }
    // percussion
    if (DRUM[stepInBar] && hot < 0.5) drum(DRUM[stepInBar], t, music_.cycle > 0 ? 1 : 0.6);
    // v2: war drums + distorted bass while chased / fighting (skipped entirely when calm: saves CPU)
    if (hot > 0.02 || music_.target > 0.02) scheduleIntense(t, stepInBar, chord);
    music_.step++;
  }

  function musicWanted() {
    if (!running() || !music_.requested || !musicSetting()) return false;
    var sc = RB.game && RB.game.screen;
    return !!sc;   // any menu screen or play
  }

  function musicTick() {
    if (!ctx) return;
    var t = ctx.currentTime;
    var want = musicWanted();
    var sc = RB.game && RB.game.screen;
    var level = sc === 'play' ? 0.55 : 1;
    try { var s = RB.game && RB.game.session; if (sc === 'play' && s && s.paused) level = 0.8; } catch (e) { }
    if (want && !music_.on) {
      music_.on = true;
      music_.next = t + 0.1;
      music_.step = 0;
      startDrone(t);
    } else if (!want && music_.on) {
      music_.on = false;
      stopDrone(t);
    }
    set(musicBus.gain, want ? 0.42 * level : 0, t, want ? 0.6 : 0.15);
    // v2 intensity: fades in fast (~1 s) when danger appears, out slowly (~3 s)
    var dtm = clamp(t - (music_.lastT || t), 0, 0.5);
    music_.lastT = t;
    if (music_.bossHold > 0) music_.bossHold = Math.max(0, music_.bossHold - dtm);
    var tgt = 0;
    try { tgt = want ? dangerTarget() : 0; } catch (e) { tgt = 0; }
    music_.target = tgt;
    music_.intensity += (tgt - music_.intensity) * (1 - Math.exp(-dtm * (tgt > music_.intensity ? 1.6 : 0.4)));
    if (music_.intensity < 0.005 && tgt === 0) music_.intensity = 0;
    var it = music_.intensity;
    set(intenseBus.gain, it * 0.95, t, 0.12);
    set(calmBus.gain, 1 - 0.65 * it, t, 0.12);
    if (music_.bass) set(music_.bass.lp.frequency, 450 + it * 1300, t, 0.2);
    if (!music_.on) return;
    if (music_.next < t - 0.3) music_.next = t + 0.05;   // after a suspend / throttled timer
    var guard = 0;
    while (music_.next < t + 0.25 && guard++ < 16) {
      try { scheduleStep(music_.next); } catch (e) { }
      music_.next += EIGHTH;
    }
  }

  function tick() {
    if (!ctx) return;
    try {
      if (nowMs() - engine.lastUpdate > 250) { engineFadeOut(0.05); windFadeOut(0.05); }
      musicTick();
    } catch (e) { }
  }

  // ------------------------------------------------------------------ public API
  RB.audio = {
    unlock: function () { try { unlock(); } catch (e) { } },
    update: function (state, dt) { try { update(state, dt); } catch (e) { } },
    setEngine: function (soundType) { try { setEngine(soundType); } catch (e) { } },
    sfx: function (name, opts) { try { play(name, opts); } catch (e) { } },
    music: function (on) {
      music_.requested = !!on;
      try { musicTick(); } catch (e) { }
    },
    get ready() { return running(); },
    // speech priority: duck the master bus while speech plays (on=false releases that reason)
    duckForSpeech: function (on, reason) { try { return duckForSpeech(on, reason); } catch (e) { return 1; } },
    get duck() { return duckLevel(); },
    // v2 introspection (debug / tests): current music danger level 0..1 and the SFX names
    get intensity() { return music_.intensity; },
    // v11 hype clip: config (edit in one place), manual trigger (level: true = full clip), state for tests/debug
    HYPE: HYPE,
    hype: function (full, why) { try { return hypePlay(!!full, why); } catch (e) { return false; } },
    get hypeState() { return { mode: hype_.mode, loaded: !!(hype_.buf || hype_.el), loading: hype_.loading, failed: hype_.failed, plays: hype_.plays, err: hype_.err, duration: hype_.buf ? hype_.buf.duration : null }; },
    sfxNames: function () { return Object.keys(SFX); }
  };
})();
