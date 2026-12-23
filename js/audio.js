/* audio.js — RB.audio: fully procedural WebAudio (engine synth per motor type, SFX, four selectable soundtracks,
   cutscene cues). Place / weather / terrain sound lives in ambience.js and plays through RB.audio.bus('ambience').
   One exception (v11): the "TIKI TIKI" hype clip, a short AAC file (RB.audio.HYPE) loaded once after the
   first gesture. Everything silently no-ops when WebAudio is unavailable (e.g. node). */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  var AC = root.AudioContext || root.webkitAudioContext || null;
  var HAS_DOM = (typeof document !== 'undefined');

  var ctx = null;              // AudioContext (created only inside unlock())
  var master = null, comp = null, sfxBus = null, engineBus = null, musicBus = null, musicIn = null, filmIn = null, musicHeld = null, wetHeld = null, scoreIn = null, engineTone = null, bedBus = null, mufIn = null, mufF = null, storyBus = null, voiceBus = null;
  // the three sliders (Musica, Suoni, Voci): one gain per way out, see volumes()
  var volNodes = { music: [], sound: [], voice: [] }, hallSfx = null, hallMus = null, clipBus = null, bikeBus = null, ambK = null;
  var intenseBus = null, scoreBus = null, scoreWet = null, scoreDuck = null, windBus = null;
  // world 4: cutscene cues, a duck gain for the music under them, the ambience bus and two reverbs (hall = music / cues,
  // cave = engine and effects inside tunnels, amount from RB.ambience.tunnel)
  var cueBus = null, musicDuck = null, ambBus = null, hallIn = null, caveIn = null, engineSend = null, sfxSend = null, musicWet = null, bedWet = null;
  // THE MIX, in LUFS at the output (K-weighted, sliders at 100; measured with w4/sound/lvjobs.js + lvrep.py, once more behind a 200 Hz high-pass = phone speaker):
  //   ride music -19 · boss music -17.5 · menus -20 · films -18 · place (sea, rain, tunnel) 3 to 6 below the music, a storm level with it · motor and bike -24 to -20
  //   recorded voices -15, everything else then ducked · single sounds by class (SFX_CLASS), the loudest 0.4 s: keys and clicks -31 … big blows -17
  var MIX = { place: 0.25, placeFilm: 0.42, bike: 1.9, motor: 1, ride: 2.27, boss: 1.55, cue: 1.12, voice: 1 };
  var MOTOR_TRIM = { vtwin: -4.5, twostroke: -4, jet: -0.5 };          // dB: the big engines are deeper, not louder
  var HALL = 0.9, CUE = 0.42, SCORE = 0.42;    // hall reverb return, cue level
  var LITE = false;            // phones and small machines: shorter reverb, fewer music voices
  var noiseBuf = null;
  var wired = false;
  var tickTimer = null;
  var gestureInstalled = false;
  var htmlUnlocked = false;

  // ------------------------------------------------------------------ helpers
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function settings() { return (RB.save && RB.save.settings) || {}; }
  // Volumes: settings.volMusic / volSound / volVoice (0..1, missing = 1) say how loud, the older switches music / sound / voice = false mean "muted" and keep
  // the volume for later. An old save with a switch off therefore starts at 0. (settings.tts is no volume: it says whether lines are read out by themselves.)
  var VOL = { music: 'volMusic', sound: 'volSound', voice: 'volVoice' };
  function volRaw(k) { var v = settings()[VOL[k]]; return typeof v === 'number' && isFinite(v) ? clamp(v, 0, 1) : 1; }
  function volOf(k) { return settings()[k] === false ? 0 : volRaw(k); }
  function dB(x) { return x ? Math.pow(10, x / 20) : 1; }
  function volGain(v) { return v <= 0 ? 0 : Math.pow(v, 1.7); }          // half way down sounds half as loud (-10 dB)
  function soundOn() { return volOf('sound') > 0; }
  function musicSetting() { return volOf('music') > 0; }
  // all audio goes through gain nodes: iPhones ignore the volume of media elements
  function volumes(sec) {
    if (!ctx || ctx.state === 'closed') return; var t = ctx.currentTime;
    Object.keys(VOL).forEach(function (k) { var g = volGain(volOf(k)); volNodes[k].forEach(function (n) { if (sec === 0) n.gain.value = g; else { try { n.gain.cancelScheduledValues(t); } catch (e) { } set(n.gain, g, t, (sec || 0.12) / 3); } }); });
  }
  function setVolume(k, v) {
    if (!VOL[k]) return 0; var s = settings();
    if (v === true || v === false) { s[k] = v; if (v && volRaw(k) < 0.05) s[VOL[k]] = 0.5; }                    // mute / unmute
    else { v = clamp(+v || 0, 0, 1); if (v > 0) { s[VOL[k]] = Math.round(v * 100) / 100; s[k] = true; } else s[k] = false; }
    if (k === 'music' && volOf(k) > 0) music_.requested = true;
    volumes(); applyDuck(); if (ctx) musicTick(); return volOf(k);
  }
  // two sung syllables on the way of the recorded voices: what the Voci slider does, where no line may be spoken (a film stands still)
  function voiceTest() {
    if (!running() || volOf('voice') <= 0) return false; var t = ctx.currentTime + 0.02;
    [[0, 165, 700, 1150], [0.24, 196, 420, 1900]].forEach(function (q) {
      var o = osc('sawtooth', q[1]), g = gain(0), a = filt('bandpass', q[2], 5), b = filt('bandpass', q[3], 7), p = g.gain, at = t + q[0];
      o.connect(a); o.connect(b); a.connect(g); b.connect(g); g.connect(voiceBus); p.setValueAtTime(0.0001, at); p.linearRampToValueAtTime(0.5, at + 0.04); p.setValueAtTime(0.5, at + 0.13); p.linearRampToValueAtTime(0.0001, at + 0.22); o.start(at); o.stop(at + 0.24);
    });
    return true;
  }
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
  // generated impulse response: decaying noise that gets darker, a few early reflections
  function impulse(sec, dark, chans) {
    var sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(chans, n, sr), c, i, d, lp, k, e = 0;
    for (c = 0; c < chans; c++) {
      d = b.getChannelData(c); lp = 0;
      for (i = 0; i < n; i++) {
        k = i / n;
        lp += ((Math.random() * 2 - 1) - lp) * Math.max(0.04, dark * (1 - 0.8 * k));
        d[i] = lp * Math.pow(1 - k, 2.6) * Math.min(1, i / (sr * 0.012));
      }
      for (i = 0; i < 5; i++) { k = Math.floor(sr * (0.011 + i * 0.013 + c * 0.004)); if (k < n) d[k] += 0.25 / (i + 1); }
      for (i = 0; i < n; i++) e += d[i] * d[i];
    }
    k = 1 / Math.sqrt(Math.max(1e-9, e / chans));            // unit energy: the send gains mean the same for every length
    for (c = 0; c < chans; c++) { d = b.getChannelData(c); for (i = 0; i < n; i++) d[i] *= k; }
    return b;
  }
  function reverb(sec, dark, chans, level, dest) {
    var inp = gain(1), out = gain(level), cv = ctx.createConvolver();
    try { cv.normalize = false; } catch (e) { }
    cv.buffer = impulse(sec, dark, chans);
    inp.connect(cv); cv.connect(out); out.connect(dest); inp._out = out;
    return inp;
  }
  // the last stage: linear up to 0.75, then a soft knee, so nothing ever clips hard
  function limiterCurve() {
    var n = 2048, c = new Float32Array(n), i, x, a;
    for (i = 0; i < n; i++) { x = (i / (n - 1) * 2 - 1) * 2; a = Math.abs(x); c[i] = (x < 0 ? -1 : 1) * (a < 0.75 ? a : 0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22)); }
    return c;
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
      var wetHp; master = gain(0.9); volNodes = { music: [], sound: [], voice: [] };
      var vol = function (k, to) { var g = gain(volGain(volOf(k))); volNodes[k].push(g); g.connect(to); return g; };
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
      comp.attack.value = 0.004; comp.release.value = 0.2;
      var limPre = gain(0.5), lim = ctx.createWaveShaper(); lim.curve = limiterCurve();
      master.connect(comp); comp.connect(limPre); limPre.connect(lim); lim.connect(ctx.destination);
      try { var nv = root.navigator || {}; LITE = /Android|iPhone|iPad|iPod|Mobile/i.test(nv.userAgent || '') || (nv.hardwareConcurrency > 0 && nv.hardwareConcurrency <= 4); } catch (eN) { LITE = false; }
      // low blows (landing, rock, steps of a giant) have nothing a phone can play: a little of their overtones goes along
      var lowIn = filt('lowpass', 125, 0.55), low2 = filt('lowpass', 125, 1.2), lowDrive = shaper(12), lowOut = filt('highpass', 260, 0.7), lowK = gain(0.55);
      sfxBus = gain(0.85); mufIn = gain(1); mufF = filt('lowpass', 20000, 0.5); mufIn.connect(mufF); mufF.connect(master); sfxBus.connect(vol('sound', mufIn)); sfxBus.connect(lowIn); chain([lowIn, low2, lowDrive, lowOut, lowK, volNodes.sound[0]]);      // mufIn: everything of the outside world (muffle)
      storyBus = gain(0.9); storyBus.connect(vol('sound', master)); voiceBus = gain(MIX.voice); voiceBus.connect(vol('voice', comp));      // recorded voices go past the master bus: the speech ducking must not touch them
      // v11: music, engine and wind run through one "bed" gain so the hype clip can duck them together
      bedBus = gain(1); bedBus.connect(mufIn); var musVol = vol('music', bedBus), bedVol = vol('sound', bedBus);
      clipBus = vol('music', mufIn);
      engineBus = gain(0.75 * MIX.motor); engineTone = filt('lowpass', 20000, 0.5); engineBus.connect(engineTone); engineTone.connect(bedVol);
      musicBus = gain(0); musicDuck = gain(1); musicHeld = gain(1); musicBus.connect(musicHeld); musicHeld.connect(musicDuck); musicDuck.connect(musVol);
      // tone of the synth music: sub kept short of booming, presence and air for small speakers; the reverb gets no sub at all. Recordings need none of this
      var synthTone = function (to) { var eq = [filt('highpass', 27, 0.6), filt('lowshelf', 82), filt('peaking', 1900, 0.5), filt('highshelf', 5200)]; eq[1].gain.value = -5; eq[2].gain.value = 4.5; eq[3].gain.value = 4; chain(eq).connect(to); return eq[0]; };
      musicIn = synthTone(musicBus);
      // recorded rides: quiet passages must stay audible over motor and wind, so the range is halved gently
      filmIn = ctx.createDynamicsCompressor(); filmIn.threshold.value = -32; filmIn.knee.value = 14; filmIn.ratio.value = 2; filmIn.attack.value = 0.03; filmIn.release.value = 0.6; filmIn.connect(musicBus);
      cueBus = gain(CUE); cueBus.connect(vol('music', master)); musicWet = gain(0);
      windBus = gain(0.55); windBus.connect(bedVol);
      // the place never shouts: rain, tunnel and gale are held together before they reach the mix
      var ambC = ctx.createDynamicsCompressor(); ambK = gain(MIX.place); ambC.threshold.value = -24; ambC.knee.value = 12; ambC.ratio.value = 3; ambC.attack.value = 0.03; ambC.release.value = 0.5;
      ambBus = gain(0.9); ambBus.connect(ambC); ambC.connect(ambK); ambK.connect(bedVol); bikeBus = gain(MIX.bike); bikeBus.connect(bedVol);
      noiseBuf = makeNoiseBuffer();
      hallIn = reverb(LITE ? 1.6 : 3.2, 0.55, LITE ? 1 : 2, LITE ? HALL * 0.7 : HALL, master);      // (the senders carry the duck levels)
      hallSfx = vol('sound', hallIn); hallMus = vol('music', hallIn);
      bedWet = gain(1); wetHeld = gain(1); musicWet.connect(wetHeld); wetHeld.connect(bedWet); wetHp = filt('highpass', 120, 0.5); bedWet.connect(wetHp); wetHp.connect(hallMus);      // bedWet follows bedBus under the hype clip
      scoreDuck = gain(1); scoreBus = gain(SCORE); scoreBus.connect(scoreDuck); scoreDuck.connect(musVol); scoreIn = synthTone(scoreBus);
      scoreWet = gain(SCORE); scoreWet._d = gain(1); scoreWet.connect(bedWet);
      caveIn = reverb(LITE ? 0.7 : 1.3, 0.75, LITE ? 1 : 2, 0.8, bedVol);
      engineSend = gain(0); engineTone.connect(engineSend); engineSend.connect(caveIn);
      sfxSend = gain(0); sfxBus.connect(sfxSend); sfxSend.connect(caveIn);
    } catch (e) { ctx = null; return null; }
    return ctx;
  }

  // inner sound: the world outside goes dull and far away (k 0..1), story sounds and speech stay clear
  function muffle(k, sec) {
    if (!ctx || !mufF) return false; k = clamp(+k || 0, 0, 1); var t = ctx.currentTime, tc = clamp(sec == null ? 0.6 : +sec || 0, 0.02, 10) / 3;
    set(mufF.frequency, 20000 * Math.pow(420 / 20000, k), t, tc); set(mufIn.gain, Math.pow(10, -8 * k / 20), t, tc); return true;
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
          muffle(0, 0.05);
          try { var p = ctx.suspend && ctx.suspend(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
        } else tryResume();
      });
      root.addEventListener('pageshow', function () { tryResume(); });
    } catch (e) { }
  }

  function wire() {
    if (wired || !RB.bus) return;
    wired = true;
    RB.bus.on('screen', function (e) { var p = e && e.params; if (e && e.id === 'briefing') { track_.lvl = p && p.levelId || null; track_.scr = null; } musicTick(); });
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
on('enemySpawn', function (e) { var n = SPAWN[String(e.enemy && e.enemy.type || '')]; if (n) play(n, e); });
    // world 4
    on('hammer', function (e) {
      var st = RB.game && RB.game.session && RB.game.session.sim && RB.game.session.sim.state;
      play('hammer', { dist: st && isFinite(+e.x) ? Math.abs(e.x - st.x) : 4, hit: !!e.hit });
    });
    on('timeZone', function (e) { if (+e.k !== 1) play('timeZone', e); });
    on('goldenHour', function () { play('goldenHour'); });
    on('rewind', function () { play('rewind'); });
    on('nonnabot', function () { play('nonnabot'); });
    on('bossMorph', function (e) {            // field boss says who; t (or dur) = seconds of the transformation
      var d = +e.dur || (+e.t >= 1 && +e.t <= 5 ? +e.t : 0);
      if (e.boss === 'boss_francesco') play('morphpaper', { dur: d || 2.2 }); else play('morph', { dur: d || 2.5 });
      if (running()) cueDuck(0.3, d || 2.3);
    });
    on('dodgeCue', function (e) {
      if (e.phase === 'warn') play('dodgeWarn', e);
      else if (e.phase === 'now') play('dodgeNow');
      else if (e.phase === 'end') play(e.perfect ? 'dodgePerfect' : (e.ok ? 'dodgeOk' : 'dodgeFail'));
    });
    on('bossStart', function (e) { play('bossStart', e); music_.bossHold = 4; musicTick(); });
    on('bossPhase', function (e) { play('bossPhase', e); react('phase'); });
    on('lastStand', function () { react('laststand'); });
    on('finish', function () { react('finish'); });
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
    molotov: 'molotov',
    ballista: 'ballista', siege_ballista: 'ballista', laser: 'laser', prism_laser: 'laser', clockblade: 'clockblade', clock_hands: 'clockblade',
    enemy_laser: 'laser', plate: 'plate', bombarda: 'shot_cannon'
  };
  // an enemy announces himself (one sound when he spawns)
  var SPAWN = { zeppelin: 'propeller', arpionista: 'propeller', boss_gladiatori: 'propeller', automa: 'windup', bombarda: 'windup', drone: 'scan', robocameriere: 'robot', cucu: 'cucu', paradosso: 'paradox' };

  // ------------------------------------------------------------------ speech ducking
  // iOS plays speechSynthesis far quieter than WebAudio: while an utterance is queued/speaking ('tts')
  // or a listening question is open ('quiz') the whole master bus (music, engine, wind, sfx) is ramped
  // down hard. Reasons are counted separately; the lowest level wins.
  var MASTER = 0.9;
  var DUCK_LEVEL = { tts: 0.12, quiz: 0.22, voice: 0.38 };      // voice: a recording (js/voice.js) is as loud as the music, so that may stay audible
  var duckReasons = {};
  function duckLevel() {
    var l = 1;
    if (volOf('voice') <= 0) return 1;          // nobody hears the voice: nothing has to make room for it
    for (var k in duckReasons) if (duckReasons[k]) l = Math.min(l, duckReasons[k]);
    return l;
  }
  function applyDuck() {
    if (!ctx || !master || ctx.state === 'closed') return;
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
    if (ctx && ctx.state === 'closed') { ctx = null; engine.voice = null; wind.v = null; music_.gen = null; music_.on = false; music_.bass = null; score_.gen = null; scoreDuck = null; cueLive = []; endTimes = []; film_.buf = {}; film_.st = {}; film_.q = []; film_.busy = 0; hold_.k = hold_.a = hold_.b = 1; }   // start afresh
    if (!ctx) { if (!createContext()) { return; } applyDuck(); }
    tryResume();
    playSilentBuffer();
    iosMuteWorkaround();
    installGestureResume();
    wire();
    hypeLoad();
    try { filmStart(); } catch (e) { }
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
    if (!o.dest || o.dest._mus !== true) track(t + d);        // music has its own voice budget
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
    if (!o.dest || o.dest._mus !== true) track(t + d);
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
    // one tick of an old wooden clock (o.low = the other half of the beat)
    tick: function (t, o) { var f = o && o.low ? 0.78 : 1; noise({ t: t, d: 0.012, v: 0.22, type: 'bandpass', f: 2600 * f, Q: 2 }); partials(t, 880 * f, [[1, 0.6, 0.07], [2.31, 0.4, 0.045], [3.9, 0.22, 0.025]], 0.2); },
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
    // ---------------------------------------------------------------- world 4 "Malta nel Tempo"
    hammer: function (t, o) {      // a clock hammer / press slams down: o.dist fades it, o.hit = it caught the bike
      var v = clamp(1.1 - (o && isFinite(o.dist) ? o.dist : 4) / 34, 0.08, 1) * (o && o.hit ? 1.25 : 1);
      tone({ type: 'sine', f: 105, f2: 36, slide: 0.2, t: t, a: 0.002, d: 0.6, v: 0.5 * v });
      noise({ t: t, d: 0.14, v: 0.28 * v, type: 'lowpass', f: 1800, f2: 200 });
      partials(t, 232, [[1, 0.5, 1], [1.51, 0.4, 0.7], [2.43, 0.3, 0.45], [4.1, 0.16, 0.25]], 0.2 * v);
      for (var i = 0; i < 3; i++) noise({ t: t + 0.1 + i * 0.05, d: 0.03, v: 0.06 * v, type: 'bandpass', f: 2600, Q: 3 });
    },
    timeSlow: function (t) {       // everything winds down
      tone({ type: 'sawtooth', f: 620, f2: 90, slide: 0.7, t: t, a: 0.02, d: 0.8, v: 0.07, filter: { type: 'lowpass', f: 2600, f2: 260, Q: 4 } });
      tone({ type: 'sine', f: 440, f2: 110, slide: 0.7, t: t, a: 0.02, d: 0.9, v: 0.14 });
      for (var i = 0; i < 5; i++) tone({ type: 'triangle', f: 1500 - i * 130, t: t + 0.05 + i * i * 0.035, a: 0.001, d: 0.04, v: 0.08 });
    },
    timeFast: function (t) {       // … or up
      tone({ type: 'sawtooth', f: 110, f2: 760, slide: 0.5, t: t, a: 0.02, d: 0.6, v: 0.07, filter: { type: 'lowpass', f: 400, f2: 3200, Q: 4 } });
      for (var i = 0; i < 9; i++) tone({ type: 'triangle', f: 1100 + i * 110, t: t + 0.5 * Math.sqrt(i / 9), a: 0.001, d: 0.03, v: 0.07 });
    },
    timeZone: function (t, o) { (o && +o.k > 1 ? SFX.timeFast : SFX.timeSlow)(t); },
    goldenHour: function (t) {     // a warm bell chord, the world breathes out
      [62, 69, 74, 78, 81].forEach(function (m, i) { tone({ type: 'sine', f: midiHz(m), t: t + i * 0.05, a: 0.01, d: 1.5, v: 0.09 }); tone({ type: 'sine', f: midiHz(m) * 2.76, t: t + i * 0.05, a: 0.002, d: 0.4, v: 0.02 }); });
      noise({ t: t, d: 0.9, a: 0.3, v: 0.05, type: 'bandpass', f: 5200, f2: 1200, Q: 0.8 });
    },
    rewind: function (t) {         // the tape runs backwards, tick tock tick, then a click into place
      noise({ t: t, d: 0.8, a: 0.72, v: 0.2, type: 'bandpass', f: 700, f2: 4200, Q: 1.4 });
      for (var i = 0; i < 12; i++) tone({ type: 'square', f: 900 + i * 90, f2: 1300 + i * 100, slide: 0.03, t: t + i * 0.066, a: 0.02, d: 0.05, v: 0.035, filter: { type: 'lowpass', f: 3600 } });
      tone({ type: 'sine', f: 880, t: t + 0.84, a: 0.002, d: 0.7, v: 0.16 }); tone({ type: 'sine', f: 1318, t: t + 0.84, a: 0.002, d: 0.5, v: 0.08 });
      tone({ type: 'sine', f: 120, f2: 55, slide: 0.1, t: t + 0.84, d: 0.2, v: 0.25 });
    },
    nonnabot: function (t) {       // ladle on the pot, two servo chirps and a warm "mhm-mm"
      partials(t, 620, [[1, 0.5, 0.35], [2.4, 0.3, 0.2]], 0.16);
      tone({ type: 'square', f: 700, f2: 1100, slide: 0.07, t: t + 0.14, d: 0.09, v: 0.04, filter: { type: 'lowpass', f: 2400 } });
      tone({ type: 'square', f: 1000, f2: 800, slide: 0.07, t: t + 0.25, d: 0.09, v: 0.04, filter: { type: 'lowpass', f: 2400 } });
      [[196, 0.4], [247, 0.58], [294, 0.76]].forEach(function (n) { tone({ type: 'sawtooth', f: n[0], f2: n[0] * 1.03, t: t + n[1], a: 0.04, d: 0.24, v: 0.1, filter: { type: 'bandpass', f: 640, Q: 2.5 } }); });
    },
    ballista: function (t) {       // rope creak, a huge wooden snap, the bolt hums away
      tone({ type: 'sawtooth', f: 95, f2: 150, slide: 0.08, t: t, d: 0.09, v: 0.06, filter: { type: 'bandpass', f: 900, Q: 4 } });
      tone({ type: 'triangle', f: 210, f2: 70, slide: 0.08, t: t + 0.07, a: 0.001, d: 0.3, v: 0.38 });
      noise({ t: t + 0.07, d: 0.06, v: 0.3, type: 'bandpass', f: 1500, Q: 0.8 });
      noise({ t: t + 0.09, d: 0.4, v: 0.14, type: 'bandpass', f: 2600, f2: 700, Q: 1.6 });
    },
    laser: function (t) {          // a glassy beam: two gliding tones and sizzling air
      tone({ type: 'sawtooth', f: 1900, f2: 620, slide: 0.24, t: t, a: 0.003, d: 0.26, v: 0.055, filter: { type: 'lowpass', f: 5200, f2: 1500, Q: 3 } });
      tone({ type: 'sine', f: 940, f2: 470, slide: 0.24, t: t, a: 0.003, d: 0.28, v: 0.14 });
      noise({ t: t, d: 0.2, v: 0.05, type: 'highpass', f: 6000 });
    },
    clockblade: function (t) {     // steel hand whirling out and back
      for (var i = 0; i < 6; i++) noise({ t: t + i * 0.075, d: 0.06, a: 0.02, v: 0.13 - Math.abs(i - 2) * 0.018, type: 'bandpass', f: 1700 + (i % 2) * 600 + i * 90, Q: 3 });
      partials(t, 1180, [[1, 0.4, 0.4], [2.76, 0.2, 0.25]], 0.09);
    },
    windup: function (t) {         // a clockwork key: ratchet clicks getting faster
      var tt = t; for (var i = 0; i < 9; i++) { noise({ t: tt, d: 0.018, v: 0.13, type: 'bandpass', f: 2300 + i * 80, Q: 4 }); tone({ type: 'triangle', f: 520 + i * 25, t: tt, a: 0.001, d: 0.025, v: 0.05 }); tt += 0.1 - i * 0.006; }
    },
    scan: function (t) {           // surveillance drone: two soft pings over a hum
      tone({ type: 'sine', f: 1560, t: t, a: 0.005, d: 0.16, v: 0.08 }); tone({ type: 'sine', f: 1170, t: t + 0.17, a: 0.005, d: 0.2, v: 0.08 });
      tone({ type: 'sawtooth', f: 118, f2: 128, t: t, a: 0.08, d: 0.5, v: 0.035, filter: { type: 'lowpass', f: 700 } });
    },
    robot: function (t) {          // robot waiter: polite servo phrase and a plate
      [660, 880, 740].forEach(function (f, i) { tone({ type: 'square', f: f, f2: f * 1.06, t: t + i * 0.09, a: 0.004, d: 0.075, v: 0.04, filter: { type: 'bandpass', f: 1400, Q: 1.2 } }); });
      partials(t + 0.3, 1900, [[1, 0.4, 0.3], [1.6, 0.3, 0.2]], 0.08);
    },
    plate: function (t) {          // a plate shatters
      for (var i = 0; i < 6; i++) tone({ type: 'sine', f: 1700 + Math.random() * 2600, t: t + Math.random() * 0.12, a: 0.001, d: 0.1 + Math.random() * 0.1, v: 0.05 });
      noise({ t: t, d: 0.1, v: 0.18, type: 'highpass', f: 3000 });
    },
    cucu: function (t) {           // cuck-oo, slightly mad
      [[784, 0], [622, 0.2]].forEach(function (n) { tone({ type: 'triangle', f: n[0], f2: n[0] * 0.985, t: t + n[1], a: 0.015, d: 0.19, v: 0.17 }); tone({ type: 'sine', f: n[0] * 2, t: t + n[1], a: 0.015, d: 0.12, v: 0.03 }); });
      noise({ t: t, d: 0.03, v: 0.1, type: 'bandpass', f: 1300, Q: 3 });
    },
    paradox: function (t) {        // your own echo from another time
      [0, 0.09, 0.18, 0.27].forEach(function (d, i) { tone({ type: 'sawtooth', f: 330 - i * 34, f2: 250 - i * 30, t: t + d, a: 0.03, d: 0.22, v: 0.06 * (1 - i * 0.2), filter: { type: 'bandpass', f: 900 - i * 110, Q: 5 } }); });
      tone({ type: 'sine', f: 55, f2: 82, t: t, a: 0.1, d: 0.6, v: 0.16 });
    },
    midnight: function (t) {       // one stroke of the big bell (final boss)
      partials(t, 98, [[1, 0.6, 3.2], [2, 0.4, 2.4], [2.4, 0.35, 2], [3.01, 0.25, 1.5], [4.2, 0.16, 1], [5.4, 0.1, 0.7]], 0.32);
      noise({ t: t, d: 0.05, v: 0.12, type: 'bandpass', f: 900, Q: 1 });
    },
    flamesweep: function (t) { noise({ t: t, d: 0.9, a: 0.12, v: 0.26, type: 'bandpass', f: 350, f2: 1300, Q: 0.7 }); noise({ t: t, d: 0.8, a: 0.1, v: 0.12, type: 'lowpass', f: 260 }); },
    // ---- the driving instructor who turns into a giant mouse
    whistle: function (t) {        // pea whistle, two blasts
      [[0, 0.16], [0.24, 0.42]].forEach(function (b) {
        for (var i = 0; i < Math.round(b[1] / 0.03); i++) tone({ type: 'sine', f: i % 2 ? 2650 : 2380, t: t + b[0] + i * 0.03, a: 0.004, d: 0.036, v: 0.12 });
        noise({ t: t + b[0], d: b[1], a: 0.01, v: 0.06, type: 'bandpass', f: 2600, Q: 3 });
      });
    },
    carhorn: function (t) {        // small dented car: meep-meeeep
      [[0, 0.16], [0.24, 0.5]].forEach(function (b) { [415, 523].forEach(function (f) { tone({ type: 'sawtooth', f: f, t: t + b[0], a: 0.008, d: b[1] * 1.5, v: 0.09, filter: { type: 'bandpass', f: 1100, Q: 1.1 } }); }); });
    },
    squeak: function (t) { tone({ type: 'sine', f: 1900, f2: 2900, slide: 0.06, t: t, a: 0.008, d: 0.12, v: 0.11 }); tone({ type: 'sine', f: 2500, f2: 1700, slide: 0.08, t: t + 0.1, a: 0.008, d: 0.12, v: 0.08 }); },
    squeakroar: function (t) {     // a squeak on top of something far too big
      tone({ type: 'sawtooth', f: 900, f2: 1750, slide: 0.22, t: t, a: 0.03, d: 0.85, v: 0.09, filter: { type: 'bandpass', f: 1900, Q: 1.6 } });
      tone({ type: 'sine', f: 1500, f2: 2300, slide: 0.18, t: t, a: 0.02, d: 0.5, v: 0.07 });
      tone({ type: 'sawtooth', f: 92, f2: 46, slide: 0.9, t: t + 0.05, a: 0.06, d: 1.15, v: 0.26, filter: { type: 'lowpass', f: 1300, f2: 260, Q: 2 } });
      tone({ type: 'sawtooth', f: 97, f2: 43, slide: 0.9, t: t + 0.05, a: 0.06, d: 1.1, v: 0.2, filter: { type: 'bandpass', f: 520, Q: 2 } });
      noise({ t: t + 0.05, d: 1, a: 0.08, v: 0.2, type: 'bandpass', f: 700, f2: 240, Q: 0.9 });
    },
    crunch: function (t) {         // a giant bite: snap, then crumbs
      tone({ type: 'sine', f: 170, f2: 60, slide: 0.07, t: t, a: 0.001, d: 0.2, v: 0.36 });
      for (var i = 0; i < 7; i++) noise({ t: t + i * 0.024 + Math.random() * 0.012, d: 0.035, v: 0.24 - i * 0.026, type: 'bandpass', f: 900 + Math.random() * 1700, Q: 1.4 });
    },
    cheeseroll: function (t) {     // a cheese wheel rumbles past, one soft thud per turn
      noise({ t: t, d: 1.2, a: 0.3, v: 0.2, type: 'lowpass', f: 260, f2: 170, Q: 1.2 });
      for (var i = 0; i < 6; i++) tone({ type: 'sine', f: 92 + (i % 2) * 10, f2: 62, slide: 0.07, t: t + i * 0.17, a: 0.006, d: 0.13, v: 0.17 - Math.abs(i - 2) * 0.025 });
    },
    morph: function (t, o) {       // the mutation: rattling car, cracking, a rising growl, then the roar (o.dur seconds in all)
      var d = clamp(o && +o.dur || 2.5, 1.2, 5), r = d - 0.6, i, k;
      tone({ type: 'sawtooth', f: 48, f2: 130, slide: r, t: t, a: r * 0.8, d: r + 0.1, v: 0.22, filter: { type: 'lowpass', f: 240, f2: 1500, Q: 3 } });
      tone({ type: 'sine', f: 40, f2: 85, slide: r, t: t, a: r * 0.8, d: r + 0.1, v: 0.3 });
      noise({ t: t, d: r + 0.05, a: r * 0.9, v: 0.16, type: 'bandpass', f: 300, f2: 2400, Q: 0.9 });
      for (i = 0; i < 14; i++) { k = Math.sqrt(i / 14) * r; noise({ t: t + k, d: 0.04, v: 0.1 + i * 0.008, type: 'bandpass', f: 700 + Math.random() * 2200, Q: 2.5 }); if (i % 3 === 0) partials(t + k, 340 + Math.random() * 260, [[1, 0.4, 0.2], [2.4, 0.3, 0.14]], 0.12); }
      SFX.squeakroar(t + r + 0.03); warDrum(t + r + 0.03, 1.1, sfxBus);
    },
    repair: function (t) {         // workshop: three ratchet clicks and a spanner tap
      for (var i = 0; i < 3; i++) noise({ t: t + i * 0.07, d: 0.025, v: 0.16, type: 'bandpass', f: 2100 + i * 200, Q: 3 });
      partials(t + 0.26, 760, [[1, 0.5, 0.3], [2.4, 0.3, 0.18]], 0.16);
    },
    pop: function (t) { tone({ type: 'sine', f: 420, f2: 940, slide: 0.05, t: t, a: 0.002, d: 0.09, v: 0.2 }); noise({ t: t, d: 0.015, v: 0.06, type: 'highpass', f: 3000 }); },
    unlock: function (t) {         // a lock turns, a warm chord opens
      noise({ t: t, d: 0.03, v: 0.16, type: 'bandpass', f: 1900, Q: 2 }); tone({ type: 'sine', f: 170, f2: 90, slide: 0.05, t: t + 0.09, a: 0.001, d: 0.14, v: 0.28 });
      [62, 69, 74, 78].forEach(function (m, i) { tone({ type: 'triangle', f: midiHz(m), t: t + 0.16 + i * 0.06, a: 0.006, d: 0.8, v: 0.1 }); });
    },
    // ---- the language teacher
    chalk: function (t) {          // a few strokes on the board and one small, soft squeak
      [0, 0.13, 0.24, 0.4].forEach(function (d, i) { noise({ t: t + d, d: 0.09, a: 0.015, v: 0.16, type: 'bandpass', f: 2100 + i * 160, f2: 1700, Q: 1.8 }); tone({ type: 'sine', f: 230, t: t + d, a: 0.001, d: 0.03, v: 0.1 }); });
      tone({ type: 'sine', f: 1500, f2: 1820, slide: 0.12, t: t + 0.4, a: 0.03, d: 0.15, v: 0.035 });
    },
    schoolbell: function (t) {     // old electric bell: a fast clapper on a small bell
      for (var i = 0; i < 15; i++) partials(t + i * 0.062, 1050, [[1, 0.5, 0.2], [2.43, 0.22, 0.12], [3.9, 0.08, 0.07]], 0.085);
      partials(t + 0.93, 1050, [[1, 0.5, 0.9], [2.43, 0.2, 0.4]], 0.1);
    },
    bookslam: function (t) {       // a very thick dictionary
      tone({ type: 'sine', f: 125, f2: 42, slide: 0.13, t: t, a: 0.002, d: 0.4, v: 0.5 });
      noise({ t: t, d: 0.09, v: 0.34, type: 'lowpass', f: 2200, f2: 300 });
      noise({ t: t + 0.05, d: 0.35, a: 0.04, v: 0.09, type: 'bandpass', f: 2800, f2: 900, Q: 0.8 });
    },
    paperstorm: function (t) {     // hundreds of exam sheets in the wind
      noise({ t: t, d: 1.5, a: 0.5, v: 0.17, type: 'bandpass', f: 700, f2: 1900, Q: 0.7 });
      for (var i = 0; i < 16; i++) noise({ t: t + i * 0.085 + Math.random() * 0.05, d: 0.05 + Math.random() * 0.04, a: 0.012, v: 0.09 + Math.random() * 0.07, type: 'bandpass', f: 1900 + Math.random() * 2200, Q: 1.1 });
    },
    stamp: function (t) {          // ink pad, then the verdict
      noise({ t: t, d: 0.05, a: 0.01, v: 0.08, type: 'lowpass', f: 700 });
      tone({ type: 'sine', f: 180, f2: 68, slide: 0.06, t: t + 0.13, a: 0.001, d: 0.2, v: 0.42 });
      noise({ t: t + 0.13, d: 0.045, v: 0.26, type: 'bandpass', f: 1100, Q: 0.9 });
    },
    morphpaper: function (t, o) {  // "Esame finale": bell, papers whirl up around a rising chord, the giant lands with a stamp
      var d = clamp(o && +o.dur || 2.2, 1.2, 5), r = d - 0.35;
      SFX.schoolbell(t);
      noise({ t: t, d: r, a: r * 0.85, v: 0.2, type: 'bandpass', f: 500, f2: 3000, Q: 0.8 });
      for (var i = 0; i < 18; i++) noise({ t: t + Math.sqrt(i / 18) * r, d: 0.06, a: 0.012, v: 0.07 + i * 0.006, type: 'bandpass', f: 1800 + Math.random() * 2200, Q: 1.1 });
      [38, 45, 50, 53].forEach(function (m) { tone({ type: 'sawtooth', f: midiHz(m), f2: midiHz(m + 1), slide: r, t: t, a: r * 0.85, d: r + 0.1, v: 0.085, filter: { type: 'lowpass', f: 260, f2: 1900, Q: 1.5 } }); });
      SFX.bookslam(t + r); warDrum(t + r, 1, sfxBus);
    },
    // ---- the dodge moment: riser while the boss charges (o.t = seconds to impact), a sharp tick when to press
    dodgeWarn: function (t, o) {
      var d = clamp(o && +o.t || 1, 0.6, 1.6);
      tone({ type: 'sawtooth', f: 150, f2: 620, slide: d, t: t, a: d * 0.8, d: d, v: 0.1, filter: { type: 'lowpass', f: 500, f2: 3000, Q: 3 } });
      tone({ type: 'sine', f: 75, f2: 150, slide: d, t: t, a: d * 0.8, d: d, v: 0.2 });
      [0, 0.12].forEach(function (x) { tone({ type: 'square', f: 988, t: t + x, a: 0.002, d: 0.07, v: 0.07, filter: { type: 'lowpass', f: 3600 } }); });
    },
    dodgeNow: function (t) { tone({ type: 'square', f: 1480, t: t, a: 0.001, d: 0.09, v: 0.13, filter: { type: 'lowpass', f: 5200 } }); tone({ type: 'sine', f: 2960, t: t, a: 0.001, d: 0.16, v: 0.09 }); noise({ t: t, d: 0.02, v: 0.16, type: 'highpass', f: 3500 }); },
    dodgeOk: function (t) { noise({ t: t, d: 0.22, a: 0.03, v: 0.2, type: 'bandpass', f: 900, f2: 3400, Q: 1.4 }); tone({ type: 'triangle', f: 660, f2: 990, slide: 0.08, t: t + 0.05, d: 0.2, v: 0.14 }); },
    dodgePerfect: function (t) { SFX.dodgeOk(t); [74, 81, 86, 90].forEach(function (m, i) { tone({ type: 'sine', f: midiHz(m), t: t + 0.06 + i * 0.045, a: 0.003, d: 0.7, v: 0.1 }); }); tone({ type: 'sine', f: 90, f2: 40, slide: 0.3, t: t, d: 0.5, v: 0.25 }); },
    dodgeFail: function (t) { tone({ type: 'sawtooth', f: 190, f2: 70, slide: 0.3, t: t, d: 0.4, v: 0.12, filter: { type: 'lowpass', f: 900 } }); tone({ type: 'sine', f: 80, f2: 34, slide: 0.2, t: t, a: 0.002, d: 0.5, v: 0.45 }); noise({ t: t, d: 0.15, v: 0.22, type: 'lowpass', f: 1400, f2: 200 }); },
    // ---- the casino behind the café
    chip: function (t) { [0, 0.045].forEach(function (d, i) { tone({ type: 'sine', f: 2350 + i * 420, t: t + d, a: 0.001, d: 0.07, v: 0.09 }); noise({ t: t + d, d: 0.012, v: 0.1, type: 'bandpass', f: 4200, Q: 2 }); }); },
    cardflip: function (t) { noise({ t: t, d: 0.07, a: 0.02, v: 0.16, type: 'bandpass', f: 1800, f2: 4200, Q: 0.9 }); noise({ t: t + 0.075, d: 0.02, v: 0.14, type: 'bandpass', f: 1200, Q: 1.5 }); },
    reel: function (t) { for (var i = 0; i < 6; i++) tone({ type: 'triangle', f: 520 + (i % 3) * 60, t: t + i * 0.05, a: 0.001, d: 0.03, v: 0.055 }); },
    reelstop: function (t) { tone({ type: 'sine', f: 190, f2: 95, slide: 0.05, t: t, a: 0.001, d: 0.12, v: 0.26 }); noise({ t: t, d: 0.025, v: 0.15, type: 'bandpass', f: 1500, Q: 1.5 }); },
    roulette: function (t) {       // the ball: rattles, slows down, drops into its pocket (~2.6 s)
      var tt = t, gap = 0.045, i; noise({ t: t, d: 2.2, a: 0.1, v: 0.05, type: 'bandpass', f: 900, f2: 320, Q: 1.5 });
      for (i = 0; i < 26 && tt < t + 2.35; i++) { tone({ type: 'sine', f: 1500 + Math.random() * 500, t: tt, a: 0.001, d: 0.03, v: 0.06 }); tt += gap; gap *= 1.085; }
      tone({ type: 'sine', f: 700, f2: 500, slide: 0.04, t: t + 2.5, a: 0.001, d: 0.09, v: 0.16 });
    },
    win: function (t) { [69, 74, 78].forEach(function (m, i) { tone({ type: 'triangle', f: midiHz(m), t: t + i * 0.09, a: 0.004, d: 0.32, v: 0.13 }); }); SFX.chip(t + 0.3); },
    bigwin: function (t) {
      [62, 66, 69, 74, 78, 81, 86].forEach(function (m, i) { tone({ type: 'triangle', f: midiHz(m), t: t + i * 0.08, a: 0.004, d: 0.6, v: 0.12 }); tone({ type: 'sine', f: midiHz(m + 12), t: t + i * 0.08, a: 0.004, d: 0.4, v: 0.04 }); });
      for (var i = 0; i < 9; i++) tone({ type: 'sine', f: 2200 + Math.random() * 900, t: t + 0.55 + i * 0.07, a: 0.001, d: 0.08, v: 0.055 });
    },
    lose: function (t) { tone({ type: 'triangle', f: 330, f2: 311, t: t, a: 0.01, d: 0.22, v: 0.1 }); tone({ type: 'triangle', f: 262, f2: 247, t: t + 0.2, a: 0.01, d: 0.35, v: 0.1 }); },
    helmetBump: function (t) {   // "bonk!" plus a few cartoon birds
      tone({ type: 'triangle', f: 540, f2: 250, slide: 0.07, t: t, d: 0.13, v: 0.26 });
      tone({ type: 'sine', f: 1080, t: t, d: 0.08, v: 0.06 });
      noise({ t: t, d: 0.025, v: 0.13, type: 'bandpass', f: 1800, Q: 1.5 });
      for (var i = 0; i < 3; i++) tone({ type: 'sine', f: 2600 + i * 180, f2: 3200 + i * 150, slide: 0.06, t: t + 0.14 + i * 0.09, d: 0.07, v: 0.025 });
    }
  };
  var GAP = {
    tick: 0.05,    scrap: 0.035, click: 0.03, clank: 0.15, softland: 0.15, radio: 0.2, checkpoint: 0.4, finish: 1, quiz: 0.3, crash: 0.4, explode: 0.08,
    shot_flamer: 0.12, shot_cannon: 0.1, shot_scrap: 0.08, harpoon: 0.2, tesla: 0.12, enemyHit: 0.06, enemyKilled: 0.08,
    playerHit: 0.12, molotov: 0.12, rockfall: 0.6, trick: 0.08, combo: 0.3, comboLost: 0.6, bossStart: 2, bossPhase: 0.8,
    bossDefeated: 3, stew: 0.5, cooked: 1, robbed: 1.5, sputter: 0.25, helmetBump: 0.2, tung: 0.06, sahurWarn: 2, sixseven: 0.5,
    thunder: 0.25, grapple: 0.15, missile: 0.08, propeller: 2.5,
    hammer: 0.09, timeZone: 0.4, timeSlow: 0.4, timeFast: 0.4, goldenHour: 0.8, rewind: 1, nonnabot: 1, ballista: 0.1, laser: 0.1, clockblade: 0.12,
    windup: 0.7, scan: 0.5, robot: 0.8, plate: 0.08, cucu: 0.35, paradox: 0.8, midnight: 0.3, flamesweep: 0.5,
    chalk: 0.5, schoolbell: 1.2, bookslam: 0.12, paperstorm: 1.2, stamp: 0.15, morphpaper: 3,
    whistle: 0.6, carhorn: 0.6, squeak: 0.2, squeakroar: 0.9, crunch: 0.15, cheeseroll: 0.4, morph: 3,
    dodgeWarn: 0.6, dodgeNow: 0.3, dodgeOk: 0.3, dodgePerfect: 0.3, dodgeFail: 0.3, chip: 0.05, cardflip: 0.05, reel: 0.25, reelstop: 0.05, roulette: 1, win: 0.3, bigwin: 1, lose: 0.3
  };
  var IMPORTANT = {
    finish: 1, crash: 1, explode: 1, checkpoint: 1, correct: 1, wrong: 1, quiz: 1, splash: 1, empty: 1,
    bossStart: 1, bossPhase: 1, bossDefeated: 1, combo: 1, comboLost: 1, robbed: 1, stew: 1, cooked: 1, playerHit: 1, enemyKilled: 1, sixseven: 1, sahurWarn: 1,
    morph: 1, morphpaper: 1, squeakroar: 1, dodgeWarn: 1, dodgeNow: 1, dodgeOk: 1, dodgePerfect: 1, dodgeFail: 1, rewind: 1, goldenHour: 1, midnight: 1, win: 1, bigwin: 1, roulette: 1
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
  function hypeAllowed() { return musicSetting() && settings().hype !== false; }          // a song: the music slider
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
  // the element, too, goes through a gain node (not from file://, there the browser would hand over silence)
  function hypeWire(a) {
    if (a._g) return true; if (!running() || root.location.protocol === 'file:' || !ctx.createMediaElementSource) return false;
    try { var m = ctx.createMediaElementSource(a); a._g = gain(HYPE.vol); m.connect(a._g); a._g.connect(clipBus); return true; } catch (e) { return false; }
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
      src.connect(g); g.connect(clipBus);
      src.start(t, span.off, len + 0.02);
      track(t + len);
      if (bedBus) {                                      // duck music, engine and wind under the clip
        [bedBus.gain, bedWet.gain].forEach(function (bg) {
        try { bg.cancelScheduledValues(t); } catch (e) { }
        bg.setValueAtTime(bg.value, t); bg.linearRampToValueAtTime(HYPE.duck, t + 0.08);
        bg.setValueAtTime(HYPE.duck, t + len - 0.05); bg.linearRampToValueAtTime(1, t + len + 0.45);
        });
      }
    } else if (hype_.el) {
      var a = hype_.el;
      try {
        if (a.pause) a.pause();
        a.currentTime = span.off; var elV = hypeWire(a) ? 1 : HYPE.vol * volGain(volOf('music')); a.volume = elV;
        var p = a.play(); if (p && p.catch) p.catch(function () { });
        var stopAt = len, steps = 5;
        for (var k = 1; k <= steps; k++) (function (k) {
          root.setTimeout(function () { try { a.volume = Math.max(0, elV * (1 - k / steps)); if (k === steps && a.pause) a.pause(); } catch (e) { } }, (stopAt - fade + fade * k / steps) * 1000);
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
    var bus = sfxBus; sfxBus = trimBus(name);          // the sound writes to the trimmed way, whatever it is built of
    try { fn(ctx.currentTime + 0.01, opts || null); } catch (e) { } finally { sfxBus = bus; }
  }
  var trims = { of: null };
  function trimBus(name) {
    var k = SFX_TRIM[name] || 0; if (!k) return sfxBus; if (trims.of !== sfxBus) trims = { of: sfxBus };
    if (!trims[k]) { trims[k] = gain(dB(k)); trims[k].connect(sfxBus); } return trims[k];
  }
  // dB per sound, so that sounds of one class are equally loud (made by w4/sound/trims.py from the measured table)
  var SFX_TRIM = {ballista: -1, bigwin: -1.5, bookslam: -4, boostsoft: 12, bossDefeated: -3.5, bossPhase: 1.5, bossStart: -4, buy: -2, cardflip: 6, carhorn: 3.5, chalk: 5, checkpoint: -2, clank: 7, click: 5, clockblade: 6.5, combo: 1, comboLost: 2, correct: -2.5, crash: -3, crate: -4, crunch: -4.5, cucu: -2, dodgeFail: -1, dodgeNow: 7.5, dodgeOk: 5.5, dodgePerfect: -4.5, dodgeWarn: -9, empty: -2, enemyHit: 4.5, explode: -1.5, finish: -3, flamesweep: 3, flip: 2, goldenHour: -3.5, harpoon: 7.5, helmetBump: 3, horn: 3, land: -4, laser: 2, lose: 7, midnight: -5, missile: 2.5, molotov: 3.5, morph: -6, morphpaper: -3, nonnabot: 5, paperstorm: 1.5, pickup: 1.5, playerHit: -1.5, pop: 2.5, propeller: 7.5, quiz: -1.5, radio: 5.5, reel: 11, reelstop: -6, repair: 3, rewind: -3.5, robbed: 2, robot: 7, rockfall: -1, roulette: 5, sahurWarn: -5.5, scan: 1, schoolbell: 3, shot_cannon: -6, shot_flamer: 6.5, shot_scrap: -1.5, sixseven: -7, softland: -2.5, splash: -2, sputter: 3, squeakroar: -3, stamp: -6, stew: -1, tesla: 3.5, tick: 1.5, timeFast: 4, timeSlow: -2, trick: 3.5, tung: 3, unlock: -5, whistle: -2, win: -2, windup: 11, wrong: -1.5};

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
    if (RB.ambience && RB.ambience.still) duck *= 1 - RB.ambience.still;      // a great moment: the ordinary world is silent, the riding wind too
    set(w.rg.gain, lvl * 0.85, t, 0.12);
    set(w.rbp.frequency, 320 + lvl * 850 + wind.gustAmt * 600, t, 0.2);
    set(w.lg.gain, lvl * 2.4, t, 0.15);
    set(w.hg.gain, howl * 5, t, 0.2);
    var hf = 360 + 200 * Math.sin(wind.drift * 0.71) + 120 * Math.sin(wind.drift * 1.9) + lvl * 180;
    set(w.h1.frequency, hf, t, 0.25);
    set(w.h2.frequency, hf * 1.52 + 40 * Math.sin(wind.drift * 1.3), t, 0.3);
    set(w.out.gain, duck, t, 0.1);
  }

  // place, weather and terrain sound: ambience.js (optional). It also tells how much tunnel there is around the bike.
  function ambience(state, dt) {
    var A = RB.ambience, k = 0;
    if (!A || !ctx) return;
    try { if (A.update) A.update(state, dt, (RB.game && RB.game.session) || null); } catch (e) { }
    if (state) k = clamp(+A.tunnel || 0, 0, 1);
    var t = ctx.currentTime;
    set(engineSend.gain, k * 0.55, t, 0.15); set(sfxSend.gain, k * 0.4, t, 0.15);
  }

  function update(state, dt) {
    if (!ctx || ctx.state === 'closed') return;
    dt = (dt > 0 && dt < 0.25) ? dt : 0.016;
    engine.lastUpdate = nowMs();
    ambience(state && soundOn() && running() ? state : null, dt);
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
    var ek = RB.bikeSound && typeof RB.bikeSound.engineK === 'number' ? RB.bikeSound.engineK : 1;      // 0 is a real value: a frame without a motor sound
    set(engine.gainNode.gain, duck * ek * dB(MOTOR_TRIM[type]), t, 0.08);
    set(engineTone.frequency, 20000 * Math.pow(0.11, stormNow().k), t, 0.4);      // sand swallows the top of the motor, in the eye it is clear again
  }

  // ------------------------------------------------------------------ music
  var music_ = {
    requested: true, on: false, step: 0, next: 0, mem: {},
    gen: null, preview: null, duck: 1, duckUntil: 0,
    // v2 intense layer (war drums + distorted bass ostinato) for chases and bosses
    intensity: 0, target: 0, boss: false, bossHold: 0, lastT: 0, bass: null,
    // answers on the beat (react), speed of the ride 0..1, quiet until (last stand, finish)
    re: [], reT: {}, spd: 1, hush: 0, cp: null, bossRef: null, wasHot: false
  };

  // --- intense layer ------------------------------------------------------------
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
  // how dangerous is the ride right now? (0 = calm, 1 = boss fight)
  function dangerTarget() {
    music_.boss = false; music_.spd = 1;
    var g = RB.game;
    if (!g || g.screen !== 'play') { music_.cp = null; return 0; }
    var s = g.session;
    if (!s || !s.sim || !s.sim.state) return 0;
    var st = s.sim.state;
    if (st.finished || s.over) return 0;
    music_.spd += (clamp(Math.abs(+st.speed || 0) / 14, 0, 1) - 1);          // the workshop drums follow the wheels
    if (isFinite(st.checkpointX)) { if (music_.cp != null && st.checkpointX > music_.cp + 1) react('checkpoint'); music_.cp = st.checkpointX; }
    var v = 0;
    var en = s.enemies;
    if (en) {
      var b = en.boss;
      if (b && !b.dead) { v = 1; music_.boss = true; music_.bossRef = b; }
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

  // ================================================================== SOUNDTRACKS (world 4 update)
  // Five rides, each with its own theme, key and tempo, as recordings (see THE RECORDED SCORE). The versions here are the synth stand-ins: the workshop is the drum
  // kit, Malta sings the melody, and it gets big because the whole village joins in. Each has a calm layer (menu, quiet riding)
  // and a hot layer (danger, boss) that musicTick crossfades. A "generation" (gen) holds the nodes of the running track.
  var SOUNDTRACKS = [
    { id: 'deserto', name: { it: 'Strada di polvere', de: 'Staubige Straße', es: 'Camino de polvo' },
      desc: { it: 'Corni lontani, terra larga, un polso basso che non si ferma.', de: 'Ferne Hörner, weites Land, ein tiefer Puls, der nicht stehen bleibt.', es: 'Trompas lejanas, tierra ancha, un pulso grave que no se detiene.' } },
    { id: 'guerra', name: { it: 'Marea di ruggine', de: 'Rostflut', es: 'Marea de óxido' },
      desc: { it: 'Tromboni e tamburi enormi in un passo zoppo: arrivano i Corsari.', de: 'Posaunen und riesige Trommeln in einem hinkenden Schritt: Die Korsaren kommen.', es: 'Trombones y tambores enormes a paso cojo: llegan los corsarios.' } },
    { id: 'sogno', name: { it: 'Il cielo su Malta', de: 'Der Himmel über Malta', es: 'El cielo sobre Malta' },
      desc: { it: 'Un pianoforte da solo, poi si apre un cielo di archi.', de: 'Ein Klavier allein, dann öffnet sich ein Himmel aus Streichern.', es: 'Un piano solo, y luego se abre un cielo de cuerdas.' } },
    { id: 'tempesta', name: { it: 'Scirocco', de: 'Scirocco', es: 'Siroco' },
      desc: { it: 'Un muro di sabbia: prima il silenzio, poi gli ottoni nel vento.', de: 'Eine Wand aus Sand: erst Stille, dann Blechbläser im Sturm.', es: 'Un muro de arena: primero el silencio, luego los metales en el viento.' } },
    { id: 'profezia', name: { it: 'L\'ora che manca', de: 'Die fehlende Stunde', es: 'La hora que falta' },
      desc: { it: 'Organo, un orologio senza il terzo battito e archi che salgono senza fine.', de: 'Orgel, eine Uhr ohne dritten Schlag und Streicher, die endlos steigen.', es: 'Órgano, un reloj sin su tercer latido y cuerdas que suben sin fin.' } }
  ];
  function isTrack(id) { for (var i = 0; i < SOUNDTRACKS.length; i++) if (SOUNDTRACKS[i].id === id) return true; return false; }
  // Which ride music plays: the game decides (settings.soundtrack of older saves is ignored). The place comes first, then the weather, then the hour.
  //   deserto   open roads of world 1 by day · magnetic motorway · map of Malta, title
  //   tempesta  sandstorm, dust and gales: every ride with weather dust / storm or a storm behind the player, the storm sky of world 3
  //   guerra    war places: the bunkers and railway tunnels of world 2, the Arca, the siege of 1565, rides hunted by corsairs, the two harbour fortresses
  //   sogno     sky islands · Malta 3000 · night, fog and rain in world 1
  //   profezia  caves, hypogeum and temples · the clock worlds
  // Bosses have their own pieces (FAMILY), films their moods; both begin and end over the music of the place.
  var TRACK_OF = { autostrada_magnetica: 'deserto', birgu: 'guerra', grand_harbour: 'guerra', cielo_1940: 'guerra' };
  var TRACK_PLACE = { assedio: 'guerra', arca: 'guerra', mine: 'guerra', cave: 'profezia', hypogeum: 'profezia', orologio: 'profezia', futuro: 'sogno', isole: 'sogno', storm: 'tempesta', tempesta: 'tempesta' };
  var TRACK_VIEW = { sopra: 'deserto', sotto: 'profezia', cielo: 'sogno', tempo: 'profezia' };          // the four maps
  function trackOf(d) {
    if (!d) return 'deserto'; var w = String(d.weather && d.weather.type || d.weather || ''), c = d.chase && d.chase.type;
    if (TRACK_OF[d.id]) return TRACK_OF[d.id]; if (c === 'raiders') return 'guerra'; if (TRACK_PLACE[d.theme]) return TRACK_PLACE[d.theme];
    if (c === 'storm' || w === 'dust' || w === 'storm') return 'tempesta'; if (d.theme === 'temple') return 'profezia';
    return d.theme === 'night' || w === 'fog' || w === 'rain' ? 'sogno' : 'deserto';
  }
  function levelDef(id) { try { return id && RB.levels && RB.levels.get && RB.levels.get(id) || null; } catch (e) { return null; } }
  var track_ = { id: null, scr: null, lvl: null };
  function trackWanted() {
    if (music_.preview) return music_.preview.id;
    var g = RB.game || {}, sc = g.screen, id = track_.id;
    if (sc === 'play' && g.session && g.session.def) { if (track_.d !== g.session.def || track_.scr !== sc) { id = trackOf(track_.d = g.session.def); } }
    else if (sc === 'briefing') { if (track_.scr !== sc && track_.lvl) id = trackOf(levelDef(track_.lvl)); }          // the ride announces itself, and its files are loaded in time
    else if (sc === 'map') id = TRACK_VIEW[RB.save && RB.save.world2 && RB.save.world2.view] || 'deserto';
    else if (sc === 'title' || !id) id = 'deserto';          // garage, results, settings and the rest go on with what was playing
    track_.scr = sc; return (track_.id = id);
  }
  // the colour of the world we ride through (menus: surface)
  var COLOUR_KEY = { surface: 0, under: -2, sky: 2, siege: 0, neon: -2, clock: -1 };
  function colourWanted() {
    if (music_.preview) return 'surface';
    try {
      var g = RB.game, d = g && g.screen === 'play' && g.session && g.session.def;
      if (!d) return 'surface';
      if (d.theme === 'assedio') return 'siege';
      if (d.theme === 'futuro') return 'neon';
      if (d.theme === 'orologio') return 'clock';
      if (d.world === 3) return 'sky';
      if (d.world === 2) return 'under';
    } catch (e) { }
    return 'surface';
  }

  function musGain(v) { var g = gain(v); g._mus = true; return g; }
  var curGen = null;            // the generation the instruments play for
  function buildGen(id, colour, outBus, wetBus) {
    var g = { id: id, colour: colour, key: COLOUR_KEY[colour] || 0, ends: [], out: musGain(1), wet: gain(1), srcs: [] };
    g.out.connect(outBus || musicIn); g.wet.connect(wetBus || musicWet);
    ['calm', 'hot'].forEach(function (k) {
      var L = { lvl: musGain(k === 'calm' ? 1 : 0), wetLvl: gain(k === 'calm' ? 1 : 0) };
      L.lvl.connect(g.out); L.wetLvl.connect(g.wet);
      // three distances: dry (close), hall (in the room), far (mostly reverb)
      [['dry', 1, 0.06], ['hall', 0.8, 0.4], ['far', 0.28, 0.85]].forEach(function (m) {
        var n = musGain(1), d = gain(m[1]), w = gain(m[2]);
        n.connect(d); d.connect(L.lvl); n.connect(w); w.connect(L.wetLvl); L[m[0]] = n;
      });
      g[k] = L;
    });
    g.solo = musGain(1); g.solo.connect(g.out); var sw = gain(0.35); g.solo.connect(sw); sw.connect(g.wet);      // single voices that go on when the rest falls silent
    if (!outBus) { intenseBus = g.hot.lvl; music_.bass = null; }
    // slow vibrato shared by the choirs
    g.vib = osc('sine', 4.7); g.vibD = gain(7); g.vib.connect(g.vibD); g.srcs.push(g.vib);
    startAll([g.vib], ctx.currentTime);
    curGen = g;
    return g;
  }
  function dropGen(g, fade, at) {
    if (!g) return;
    var t = Math.max(ctx.currentTime, at || 0);
    [g.out.gain, g.wet.gain].forEach(function (p) { if (p.cancelAndHoldAtTime) { try { p.cancelAndHoldAtTime(t); } catch (e) { } } });
    set(g.out.gain, 0, t, fade / 4); set(g.wet.gain, 0, t, fade / 4);
    stopAll(g.srcs, t + fade + 0.3);
    if (root.setTimeout) root.setTimeout(function () { try { g.out.disconnect(); g.wet.disconnect(); } catch (e) { } }, (t - ctx.currentTime + fade + 0.6) * 1000);
  }
  // music voice budget: pri 0 = skip first when many notes ring
  function voiceOk(tEnd, pri) {
    if (!curGen) return true;
    var g = curGen, t = ctx.currentTime, k = 0, i, max = (LITE ? 18 : 34) + (pri || 0) * (LITE ? 5 : 8);
    for (i = 0; i < g.ends.length; i++) if (g.ends[i] > t) g.ends[k++] = g.ends[i];
    g.ends.length = k;
    if (k >= max) return false;
    g.ends.push(tEnd); return true;
  }

  // ---- instruments
  // swelling sustained tone (strings, brass): saws through a moving low-pass
  function swellTone(dest, m, t, d, v, o) {
    o = o || {};
    if (!voiceOk(t + d, o.pri || 0)) return;
    var g = ctx.createGain(), lp = filt('lowpass', o.f1 || 300, o.Q || 0.8), a = o.a != null ? o.a : d * 0.4, r = o.r != null ? o.r : d * 0.4, i, x, n = o.n || 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, t + Math.max(a, d - r)); g.gain.linearRampToValueAtTime(0.0001, t + d);
    lp.frequency.setValueAtTime(o.f1 || 300, t); lp.frequency.exponentialRampToValueAtTime(o.f2 || 900, t + Math.max(0.05, o.fa || a));
    lp.frequency.exponentialRampToValueAtTime(o.f3 || o.f1 || 300, t + d);
    for (i = 0; i < n; i++) { x = osc(o.type || 'sawtooth', midiHz(m)); x.detune.value = (i - (n - 1) / 2) * (o.det || 12); x.connect(lp); x.start(t); x.stop(t + d + 0.05); }
    lp.connect(g); g.connect(dest);
  }
  // big skin drum: size 0 (small, high) … 1 (huge)
  function taiko(dest, t, v, size) {
    if (!voiceOk(t + 0.7, 2)) return;
    var f = 150 - 95 * size;
    tone({ type: 'sine', f: f * 1.7, f2: f * 0.72, slide: 0.09 + 0.12 * size, t: t, a: 0.002, d: 0.3 + 0.75 * size, v: 0.6 * v, dest: dest });
    tone({ type: 'triangle', f: f * 3.1, f2: f * 1.8, slide: 0.05, t: t, a: 0.001, d: 0.1, v: 0.14 * v, dest: dest });
    noise({ t: t, d: 0.09 + 0.08 * size, v: 0.2 * v, type: 'lowpass', f: 1700 - 800 * size, f2: 260, dest: dest });
  }
  // ================================================================== SAMPLE BANK
  // Voices, strings, band, drums and workshop metal are built from many voices (own pitch drift, vibrato, moving vowel formants,
  // breath / bow noise). That is too much for a phone in real time, so every instrument is rendered ONCE in the background
  // (OfflineAudioContext, after the first gesture) and then played like a sampler: one buffer source per note.
  var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
  var bank = {}, bankQ = [], bankBusy = false, bankDone = [];
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function kit(c, sec) {
    var K = {
      c: c, sec: sec,
      o: function (type, f, det) { var o = c.createOscillator(); o.type = type; o.frequency.value = f; if (det) o.detune.value = det; o.start(0); o.stop(sec); return o; },
      g: function (v) { var g = c.createGain(); g.gain.value = v; return g; },
      f: function (type, f, q, gn) { var b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; if (gn != null) b.gain.value = gn; return b; },
      n: function (rate) { var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate || 1; s.start(0, Math.random() * 1.9); s.stop(sec); return s; },
      ws: function (k) { var w = c.createWaveShaper(), n = 1024, a = new Float32Array(n); for (var i = 0; i < n; i++) a[i] = Math.tanh(k * (i / (n - 1) * 2 - 1)) / Math.tanh(k); w.curve = a; return w; },
      pan: function (p) { if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = p; return s; } return K.g(1); },
      ln: function (param, pts) { param.setValueAtTime(pts[0][1], 0); for (var i = 0; i < pts.length; i++) param.linearRampToValueAtTime(pts[i][1], Math.max(0.0005, pts[i][0])); },
      ex: function (param, pts) { param.setValueAtTime(Math.max(1e-4, pts[0][1]), 0); for (var i = 0; i < pts.length; i++) param.exponentialRampToValueAtTime(Math.max(1e-4, pts[i][1]), Math.max(0.0005, pts[i][0])); },
      lfo: function (rate, depth, param) { var l = K.o('sine', rate), g = K.g(depth); l.connect(g); g.connect(param); return g; },
      ch: function () { for (var i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]); return arguments[arguments.length - 1]; }
    };
    return K;
  }
  // vowels: [frequency, Q, level] of four formants (chest voice; `sc` scales them for higher voices)
  var FORM = {
    mm: [[250, 5, 1], [900, 9, 0.05], [2200, 11, 0.02], [3000, 12, 0.01]],
    oo: [[310, 6, 1], [800, 9, 0.18], [2250, 11, 0.04], [3000, 12, 0.02]],
    oh: [[460, 6, 1], [830, 8, 0.5], [2550, 11, 0.09], [3200, 12, 0.05]],
    ah: [[710, 6, 1], [1160, 8, 0.65], [2650, 11, 0.24], [3500, 12, 0.13]],
    eh: [[540, 6, 1], [1720, 10, 0.4], [2500, 11, 0.24], [3500, 12, 0.12]],
    ih: [[300, 7, 1], [2200, 12, 0.3], [2950, 12, 0.24], [3700, 12, 0.1]]
  };
  function singers(K, out, o) {
    var i, j, n = LITE ? Math.max(3, Math.ceil(o.n * 0.6)) : o.n;
    for (i = 0; i < n; i++) (function () {
      var x = K.o('sawtooth', o.f, rnd(-1, 1) * (o.det || 13)), s = K.g(1), src = K.g(0), soft = K.f('lowpass', o.lp || 3600, 0.5), p = K.pan(n > 1 ? (i / (n - 1) * 2 - 1) * 0.85 : 0), sc = (o.sc || 1) * rnd(0.95, 1.05), late = rnd(0, o.late == null ? 0.18 : o.late);
      K.lfo(rnd(4.5, 5.8), rnd(9, 20) * (o.vib == null ? 1 : o.vib), x.detune); K.lfo(rnd(0.11, 0.37), rnd(4, 11), x.detune); K.lfo(rnd(0.3, 0.8), 0.16, s.gain);
      if (o.bend) K.ln(x.frequency, o.bend.map(function (b) { return [b[0] + late, b[1] * o.f]; }));
      if (o.growl) { var am = K.g(0.55); K.ch(x, am, src); K.lfo(o.f / 2, 0.45, am.gain); } else x.connect(src);
      var br = K.n(rnd(0.8, 1.1)), bg = K.g(o.breath == null ? 0.05 : o.breath); K.ch(br, bg, src);
      K.ln(src.gain, [[late, 0], [late + (o.a || 0.25), 1 / n]]);
      K.ch(src, soft);
      for (j = 0; j < 4; j++) {
        var bp = K.f('bandpass', 500, FORM.ah[j][1]), g = K.g(0);
        K.ln(bp.frequency, o.path.map(function (q) { return [q[0] + late, FORM[q[1]][j][0] * sc]; }));
        K.ln(g.gain, o.path.map(function (q) { return [q[0] + late, FORM[q[1]][j][2] * (o.bright && j > 1 ? o.bright : 1)]; }));
        K.ch(soft, bp, g, s);
      }
      K.ch(s, p, out);
    })();
  }
  function bows(K, out, o) {              // string section: saws with drift, bow noise that follows the bow pressure, wooden body
    var n = LITE ? Math.ceil(o.n * 0.6) : o.n, mix = K.g(1), i, b1 = K.f('peaking', o.b1 || 210, 1.6, 6), b2 = K.f('peaking', o.b2 || 480, 2, 4), hp = K.f('highpass', o.hp || 34, 0.6), lp = K.f('lowpass', o.lp || 1700, 0.5);
    for (i = 0; i < n; i++) { var x = K.o('sawtooth', o.f * (o.oct && i % 3 === 2 ? 2 : 1), rnd(-1, 1) * (o.det || 11)), g = K.g(0.9 / n), p = K.pan((i / (n - 1) * 2 - 1) * 0.7); K.lfo(rnd(0.08, 0.3), rnd(3, 9), x.detune); K.lfo(rnd(4.4, 5.6), rnd(2, 7), x.detune); K.lfo(rnd(0.25, 0.9), 0.35 / n, g.gain); K.ch(x, g, p, mix); }
    var nz = K.n(0.9), nb = K.f('bandpass', o.nf || 2300, 0.8), ng = K.g(o.bow == null ? 0.02 : o.bow); K.lfo(0.41, (o.bow == null ? 0.02 : o.bow) * 0.6, ng.gain); K.ch(nz, nb, ng, mix);
    K.lfo(0.13, (o.lp || 1700) * 0.28, lp.frequency);
    K.ch(mix, b1, b2, hp, lp, out);
  }
  function skin(K, out, o) {              // drum: membrane modes with a falling pitch, mallet thud, skin slap, body; then a warm saturator
    var ws = K.ws(o.drive || 1.8), lp = K.f('lowpass', o.lp || 3800, 0.4), mix = K.g(0.9), R = [1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.5], i;
    for (i = 0; i < R.length; i++) { var f = o.f * R[i] * rnd(0.985, 1.015), x = K.o('sine', f), g = K.g(0), d = o.d / Math.pow(R[i], 1.5); K.ex(x.frequency, [[0, f * (o.drop || 1.7)], [0.035, f * 1.18], [0.16, f]]); K.ex(g.gain, [[0, 1e-4], [0.0025, (i ? 0.75 / Math.pow(R[i], 0.8) : 0.62) * rnd(0.8, 1.2)], [d, 1e-4]]); K.ch(x, g, mix); }
    var a = K.n(1), af = K.f('lowpass', o.thud || 700, 0.7), ag = K.g(0); K.ex(ag.gain, [[0, 1e-4], [0.002, 0.55], [0.07, 1e-4]]); K.ch(a, af, ag, mix);
    var s = K.n(1), sf = K.f('bandpass', o.slap || 1500, 0.9), sg = K.g(0); K.ex(sg.gain, [[0, 1e-4], [0.0015, o.sv == null ? 0.22 : o.sv], [0.035, 1e-4]]); K.ch(s, sf, sg, mix);
    var b = K.n(0.7), bf = K.f('lowpass', o.f * 3.2, 1.2), bg = K.g(0); K.ex(bg.gain, [[0, 1e-4], [0.02, 0.18], [o.d * 0.7, 1e-4]]); K.ch(b, bf, bg, mix);
    K.ch(mix, ws, lp, out);
  }
  // plucked strings: every string is computed as a vibrating string (delay line), then sent through a wooden or tin body
  function strings_(K, out, notes, o) {
    var sr = K.c.sampleRate, n = Math.floor(sr * K.sec), buf = K.c.createBuffer(1, n, sr), d = buf.getChannelData(0);
    notes.forEach(function (q) {
      var f = SM(q[0]) * Math.pow(2, (q[1] || 0) / 1200), s = o.soft, L = sr / f - s, i0 = Math.floor(L), fr = L - i0, x = new Float32Array(n), i, p = 0, lp = 0, ex = Math.ceil(sr / f), pick = Math.floor(ex * (o.pick || 0.18)), st = Math.floor(sr * (q[2] || 0)), e = new Float32Array(ex + pick + 2);
      for (i = 0; i < ex; i++) { lp += ((Math.random() * 2 - 1) - lp) * o.hard; e[i] += lp; e[i + pick] -= lp * 0.9; }
      for (i = 0; i < n - st; i++) { var a = i > i0 ? x[i - i0] * (1 - fr) + x[i - i0 - 1] * fr : 0, y = a * (1 - s) + p * s; p = a; x[i] = (i < e.length ? e[i] : 0) + o.ring * y; d[i + st] += x[i] * (q[3] || 1); }
    });
    var src = K.c.createBufferSource(), hp = K.f('highpass', o.hp || 70, 0.6), last = hp; src.buffer = buf; src.connect(hp);
    (o.body || []).forEach(function (b) { var f = K.f('peaking', b[0], b[1], b[2]); last.connect(f); last = f; });
    K.ch(last, K.f('lowpass', o.lp || 6000, 0.4), out); src.start(0);
  }
  var NYLON = { soft: 0.42, hard: 0.42, ring: 0.9965, body: [[105, 2.2, 6], [215, 2.5, 5], [430, 2, 2], [2400, 1.2, 3]], lp: 5200 };
  var STEEL = { soft: 0.2, hard: 0.8, ring: 0.9955, pick: 0.11, hp: 170, body: [[320, 2, 5], [780, 2, 3], [3100, 1, 4]], lp: 9000 };
  function burst(K, out, t, d, v, type, f, q, a) { var z = K.n(1), b = K.f(type, f, q == null ? 0.8 : q), g = K.g(0); g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(v, t + (a || 0.0015)); g.gain.exponentialRampToValueAtTime(1e-4, t + Math.max(d, (a || 0) + 0.01)); K.ch(z, b, g, out); return b; }
  // struck metal or wood: [frequency, level, decay, start]
  function modes(K, out, list, o) {
    list.forEach(function (q) { var g = K.g(0), x = K.o('sine', q[0] * rnd(0.992, 1.008)), t0 = q[3] || 0; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(q[1], t0 + 0.0015); g.gain.exponentialRampToValueAtTime(1e-4, t0 + q[2]); K.ch(x, g, out); });
    if (o) burst(K, out, 0, o.nd || 0.03, o.n, 'bandpass', o.nf || 2500, 0.8);
  }
  function clink(K, out, t, f, v, d) { modes(K, out, [[f, v, d, t], [f * 1.63, v * 0.6, d * 0.7, t], [f * 2.41, v * 0.35, d * 0.5, t]]); }
  // village band: every player a little beside the note, quick tongue, bright bell
  function horns(K, out, o) {
    var n = LITE ? 2 : 3, i, f = SM(o.m), mix = K.g(0.8), lp = K.f('lowpass', 800, 0.9), e = K.g(0);
    for (i = 0; i < n; i++) (function (i) { var x = K.o('sawtooth', f, (i - 1) * (o.det || 13) + rnd(-3, 3)), vb = K.lfo(rnd(4.8, 5.6), 0, x.detune), vv = o.vib == null ? 9 : o.vib; K.ln(x.frequency, [[0, f * 0.965], [0.045 * rnd(0.8, 1.4), f * 1.003], [0.14, f], [K.sec, f]]); K.ln(vb.gain, [[0, 0], [0.45, 0], [0.9, vv], [K.sec, vv]]); K.ch(x, K.g(0.42), K.pan((i - 1) * 0.35), mix); })(i);
    K.ex(lp.frequency, [[0, o.f1 || 500], [0.05, o.f2], [0.35, o.f3], [K.sec, o.f3 * 0.8]]);
    K.ln(e.gain, [[0, 0], [0.024, 1], [0.16, 0.8], [K.sec - 0.2, 0.74], [K.sec, 0]]);
    K.ch(mix, lp, K.ws(o.drive || 1.7), K.f('peaking', o.bell || 1100, 1, 4), K.f('highpass', o.hp || 40, 0.6), e, out);
  }
  // one short, bitten bow stroke
  function bow1(K, out, m, n, o) {
    var mix = K.g(0.5), lp = K.f('lowpass', 2000, 0.9), e = K.g(0), i;
    for (i = 0; i < n; i++) K.ch(K.o('sawtooth', SM(m), rnd(-13, 13)), K.g(1.4 / n), K.pan(rnd(-0.6, 0.6)), mix);
    burst(K, mix, 0, 0.05, 0.3, 'bandpass', o.nf, 0.9); K.ex(lp.frequency, [[0, o.f * 0.4], [0.012, o.f], [0.18, o.f * 0.35], [0.8, o.f * 0.1]]); K.ex(e.gain, [[0, 1e-4], [0.009, 1], [0.15, 0.42], [0.75, 1e-4]]); K.ch(mix, lp, K.f('peaking', o.b, 1.4, 5), e, out);
  }
  function tower(K, out, m, d) {          // church bell: hum, prime, minor third, fifth, octave …, every partial beating
    [[0.5, 0.5, 1], [1, 0.75, 0.75], [1.19, 0.5, 0.6], [1.5, 0.28, 0.45], [2, 0.8, 0.5], [2.52, 0.22, 0.3], [2.67, 0.2, 0.27], [3.01, 0.32, 0.22], [4.15, 0.2, 0.14], [5.43, 0.13, 0.1], [6.8, 0.08, 0.06]].forEach(function (p) { [0, 1].forEach(function (k) { var g = K.g(0); K.ex(g.gain, [[0, 1e-4], [0.003, p[1] * 0.4], [d * p[2], 1e-4]]); K.ch(K.o('sine', SM(m) * p[0] * (k ? 1.0025 : 0.999)), g, K.pan(k ? 0.35 : -0.35), out); }); });
    burst(K, out, 0, 0.04, 0.35, 'bandpass', 2600, 0.6);
  }
  function crowd(K, out, m, n, sc, path, late, bend) { singers(K, out, { f: SM(m), n: n, sc: sc, det: late > 0.1 ? 12 : 24, vib: 0.55, a: 0.035, late: late, breath: 0.09, lp: 4200, path: path, bend: bend }); }
  var LA = [[0, 'mm'], [0.07, 'ah'], [1.6, 'ah'], [2.6, 'oh']];
  var SM = midiHz;
  var RECIPE = {      // name: [seconds, channels, base midi, 's' sustained | 'p' percussive, builder]
    // --- Malta: strings, squeeze box, bells, people
    gt1: [3, 1, 45, 'p', function (K, o) { strings_(K, o, [[45]], NYLON); }],
    gt2: [2.6, 1, 55, 'p', function (K, o) { strings_(K, o, [[55]], NYLON); }],
    gt3: [2.2, 1, 65, 'p', function (K, o) { strings_(K, o, [[65]], NYLON); }],
    gt4: [1.8, 1, 74, 'p', function (K, o) { strings_(K, o, [[74]], NYLON); }],
    md1: [1.4, 1, 64, 'p', function (K, o) { strings_(K, o, [[64, -5], [64, 6, 0.004, 0.8]], STEEL); }],
    md2: [1.2, 1, 74, 'p', function (K, o) { strings_(K, o, [[74, -5], [74, 6, 0.004, 0.8]], STEEL); }],
    acc: [5, 2, 62, 's', function (K, o) { var mix = K.g(0.5), br = K.g(0.9); [[-13, -0.4], [0, 0], [12, 0.4]].forEach(function (q) { K.ch(K.o('sawtooth', SM(62), q[0]), K.g(0.2), K.pan(q[1]), mix); K.ch(K.o('square', SM(62), q[0] + 2), K.g(0.13), mix); }); K.ch(K.o('square', SM(50), 4), K.g(0.07), mix); K.lfo(0.7, 0.1, br.gain); K.ch(K.n(0.8), K.f('bandpass', 1800, 0.7), K.g(0.012), mix); K.ch(mix, K.f('highpass', 170, 0.6), K.f('peaking', 1150, 0.9, 5), K.f('lowpass', 3400, 0.5), br, o); }],
    mbx: [2.4, 1, 74, 'p', function (K, o) { var f = SM(74); modes(K, o, [[f, 0.8, 2.3], [f * 2.003, 0.16, 1.1], [f * 5.42, 0.1, 0.3], [f * 6.27, 0.07, 0.2]], { n: 0.1, nd: 0.012, nf: 5200 }); }],
    cbl: [7, 2, 62, 'p', function (K, o) { tower(K, o, 62, 6.8); }],
    vlM: [2.6, 2, 53, 's', function (K, o) { crowd(K, o, 53, 8, 1, LA, 0.045); }],
    vlF: [2.6, 2, 66, 's', function (K, o) { crowd(K, o, 66, 9, 1.17, LA, 0.045); }],
    hum: [5, 2, 57, 's', function (K, o) { crowd(K, o, 57, 6, 1.06, [[0, 'mm'], [2.4, 'oo'], [5, 'mm']], 0.12); }],
    hey: [0.8, 2, 57, 'p', function (K, o) { var e = K.g(0), p = [[0, 'eh'], [0.12, 'eh'], [0.4, 'ih'], [0.8, 'ih']]; crowd(K, e, 57, 11, 1, p, 0.02, [[0, 0.9], [0.06, 1.05], [0.3, 1], [0.8, 0.86]]); crowd(K, e, 66, 6, 1.18, p, 0.03, [[0, 0.92], [0.06, 1.04], [0.8, 0.9]]); K.ln(e.gain, [[0, 0], [0.02, 1], [0.2, 0.7], [0.5, 0.12], [0.8, 0]]); e.connect(o); }],
    clp: [0.4, 2, 60, 'p', function (K, o) { [0, 0.009, 0.017, 0.029].forEach(function (t, i) { var p = K.pan(i * 0.5 - 0.7); p.connect(o); burst(K, p, t, i === 3 ? 0.13 : 0.02, 0.7, 'bandpass', 1050 + i * 240, 1.1); }); }],
    // --- band and strings
    stL: [9, 2, 38, 's', function (K, o) { bows(K, o, { f: SM(38), n: 7, oct: 1, lp: 1100, bow: 0.012, nf: 1500 }); }],
    stH: [9, 2, 62, 's', function (K, o) { bows(K, o, { f: SM(62), n: 8, lp: 3000, b1: 320, b2: 900, hp: 180, bow: 0.02, nf: 3400, det: 13 }); }],
    spc: [0.8, 1, 38, 'p', function (K, o) { bow1(K, o, 38, 6, { b: 230, nf: 1900, f: 2300 }); }],
    spv: [0.8, 2, 62, 'p', function (K, o) { bow1(K, o, 62, 7, { b: 620, nf: 3600, f: 5200 }); }],
    trp: [2.6, 2, 67, 's', function (K, o) { horns(K, o, { m: 67, f1: 700, f2: 5200, f3: 3100, bell: 1500, hp: 180, det: 15, vib: 12 }); }],
    tbn: [2.8, 2, 50, 's', function (K, o) { horns(K, o, { m: 50, f1: 260, f2: 2600, f3: 1300, bell: 640, drive: 2.1, det: 12 }); }],
    tub: [1.2, 1, 36, 'p', function (K, o) { var e = K.g(0); horns(K, e, { m: 36, f1: 160, f2: 900, f3: 420, bell: 240, hp: 28, det: 6, vib: 0, drive: 1.6 }); K.ex(e.gain, [[0, 1], [0.2, 0.75], [0.9, 0.02], [1.2, 1e-4]]); e.connect(o); }],
    bsn: [2, 1, 48, 's', function (K, o) { var mix = K.g(0.6), f = SM(48), a = K.o('sawtooth', f), e = K.g(0); K.ln(a.frequency, [[0, f * 0.96], [0.03, f], [2, f]]); K.lfo(5.2, 6, a.detune); [[470, 4, 1.3], [1150, 6, 0.6], [2300, 8, 0.2]].forEach(function (q) { K.ch(a, K.f('bandpass', q[0], q[1]), K.g(q[2]), mix); }); K.ch(a, K.f('lowpass', 260, 0.7), K.g(0.5), mix); K.ln(e.gain, [[0, 0], [0.02, 1], [0.12, 0.75], [1.9, 0.7], [2, 0]]); K.ch(mix, e, o); }],
    snr: [0.5, 1, 60, 'p', function (K, o) { skin(K, o, { f: 188, d: 0.16, drop: 1.2, drive: 1.3, thud: 1500, slap: 3000, sv: 0.4, lp: 8000 }); burst(K, o, 0, 0.17, 0.5, 'highpass', 1900, 0.6); }],
    pia: [2.4, 2, 60, 'p', function (K, o) { [-0.5, 0.5].forEach(function (x) { var p = K.pan(x); p.connect(o); burst(K, p, 0, 2.3, 0.45, 'highpass', 3600, 0.5); burst(K, p, 0, 0.7, 0.4, 'bandpass', 5600 + x * 800, 1); }); for (var i = 0; i < 9; i++) clink(K, o, 0, rnd(700, 3800), 0.035, rnd(0.7, 1.9)); }],
    dk1: [2.6, 1, 60, 'p', function (K, o) { skin(K, o, { f: 48, d: 1.9, drop: 1.9, drive: 2.1, thud: 560, slap: 1000, sv: 0.2, lp: 2800 }); }],
    dk2: [2.6, 1, 60, 'p', function (K, o) { skin(K, o, { f: 52, d: 1.6, drop: 1.7, drive: 1.9, thud: 700, slap: 1200, sv: 0.24, lp: 3200 }); }],
    tmb: [0.7, 1, 60, 'p', function (K, o) { skin(K, o, { f: 205, d: 0.24, drop: 1.18, drive: 1.2, thud: 1300, slap: 2600, sv: 0.4, lp: 7000 }); for (var i = 0; i < 5; i++) clink(K, o, 0.004 + i * 0.014, rnd(4800, 8800), 0.07, rnd(0.08, 0.24)); }],
    jin: [0.35, 1, 60, 'p', function (K, o) { for (var i = 0; i < 7; i++) clink(K, o, i * 0.009, rnd(5200, 9500), 0.12, rnd(0.05, 0.2)); burst(K, o, 0, 0.07, 0.25, 'highpass', 6500, 0.6); }],
    fri: [0.62, 1, 60, 'p', function (K, o) { var x = K.o('sawtooth', 70), a = K.g(0.5), e = K.g(0), m = K.g(1); K.ln(x.frequency, [[0, 62], [0.16, 104], [0.34, 78], [0.62, 60]]); K.lfo(33, 0.5, a.gain); K.ch(x, a, K.f('lowpass', 420, 2.5), m); K.ch(a, K.f('bandpass', 640, 3), K.g(0.7), m); K.ln(e.gain, [[0, 0], [0.05, 1], [0.24, 0.8], [0.5, 0.1], [0.62, 0]]); K.ch(m, K.ws(2), e, o); }],
    // --- the workshop
    put: [0.42, 1, 38, 'p', function (K, o) { var f = SM(38), lp = K.f('lowpass', 900, 1.4), g = K.g(0), sg = K.g(0), m = K.g(1); K.ex(g.gain, [[0, 1e-4], [0.006, 1], [0.09, 0.3], [0.3, 1e-4]]); K.ex(sg.gain, [[0, 1e-4], [0.008, 0.9], [0.4, 1e-4]]); K.ex(lp.frequency, [[0, 1600], [0.08, 480], [0.42, 160]]); K.ch(K.o('sawtooth', f), g, m); K.ch(K.o('sine', f), sg, m); burst(K, m, 0, 0.05, 0.8, 'lowpass', 620, 0.8); burst(K, m, 0.052, 0.04, 0.35, 'bandpass', 420, 1.4); K.ch(m, K.ws(2.6), lp, o); }],
    spk: [1, 1, 76, 'p', function (K, o) { strings_(K, o, [[76, 0], [76, 9, 0.001, 0.4]], { soft: 0.12, hard: 0.95, ring: 0.985, pick: 0.07, hp: 420, body: [[1900, 3, 8], [4300, 2, 6]], lp: 11000 }); clink(K, o, 0, 3300, 0.12, 0.09); }],
    fwh: [0.09, 1, 60, 'p', function (K, o) { burst(K, o, 0, 0.012, 1, 'bandpass', 4300, 1.6); burst(K, o, 0.013, 0.02, 0.6, 'bandpass', 2700, 2); clink(K, o, 0, 5100, 0.25, 0.03); }],
    chn: [1.3, 2, 60, 'p', function (K, o) { var t = 0; for (var i = 0; i < 26; i++) { var p = K.pan(rnd(-0.7, 0.7)); p.connect(o); clink(K, p, t, rnd(1500, 5200), 0.3 * (1 - i / 32) * rnd(0.4, 1), rnd(0.03, 0.12)); t += rnd(0.012, 0.03) + i * 0.0014; } burst(K, o, 0, 0.25, 0.22, 'bandpass', 2100, 0.7); }],
    bel: [1.4, 1, 60, 'p', function (K, o) { for (var i = 0; i < 9; i++) modes(K, o, [[2093, 0.3, i > 6 ? 0.85 : 0.16, i * 0.048], [2130, 0.16, i > 6 ? 0.7 : 0.13, i * 0.048], [5120, 0.12, 0.1, i * 0.048], [8300, 0.06, 0.05, i * 0.048]]); }],
    spn: [0.9, 1, 60, 'p', function (K, o) { modes(K, o, [[655, 0.55, 0.6], [1806, 0.4, 0.4], [3540, 0.28, 0.22], [5850, 0.16, 0.12]], { n: 0.5, nd: 0.014, nf: 3800 }); }],
    oil: [1.1, 1, 60, 'p', function (K, o) { var m = K.g(0.8), x = K.o('sine', 70), g = K.g(0); K.ex(x.frequency, [[0, 118], [0.05, 76], [1.1, 68]]); K.ex(g.gain, [[0, 1e-4], [0.003, 0.9], [0.6, 1e-4]]); K.ch(x, g, m); modes(K, m, [[186, 0.4, 0.5], [262, 0.32, 0.42], [341, 0.3, 0.35], [497, 0.24, 0.26], [742, 0.15, 0.16], [1180, 0.1, 0.1]], { n: 0.5, nd: 0.045, nf: 700 }); K.ch(m, K.ws(1.7), o); }],
    can: [0.4, 1, 60, 'p', function (K, o) { modes(K, o, [[322, 0.6, 0.15], [468, 0.5, 0.12], [735, 0.35, 0.09], [1240, 0.25, 0.06], [2130, 0.12, 0.04]], { n: 0.6, nd: 0.018, nf: 1500 }); }],
    sht: [1.4, 2, 60, 'p', function (K, o) { var b = K.f('bandpass', 420, 1.6), e = K.g(0), a = K.g(0.7); K.lfo(11, 0.35, a.gain); K.lfo(7.3, 160, b.frequency); K.ex(e.gain, [[0, 1e-4], [0.004, 1], [0.35, 0.3], [1.35, 1e-4]]); K.ch(K.n(1), b, a, e, o); for (var i = 0; i < 10; i++) { var p = K.pan(rnd(-0.7, 0.7)); p.connect(o); modes(K, p, [[rnd(180, 2600), 0.11, rnd(0.2, 1)]]); } burst(K, o, 0, 0.03, 0.8, 'bandpass', 2400, 0.7); }],
    pmp: [0.62, 1, 60, 'p', function (K, o) { K.ex(burst(K, o, 0, 0.24, 0.7, 'bandpass', 700, 1.4, 0.14).frequency, [[0, 600], [0.2, 1900], [0.62, 1900]]); K.ex(burst(K, o, 0.3, 0.3, 1, 'bandpass', 2400, 1.1, 0.02).frequency, [[0, 2600], [0.3, 2600], [0.55, 900]]); clink(K, o, 0.27, 900, 0.25, 0.04); }],
    kik: [1.5, 1, 60, 'p', function (K, o) { for (var i = 0; i < 9; i++) clink(K, o, 0.02 + i * 0.026, 1400 + i * 90, 0.3, 0.03); burst(K, o, 0.02, 0.26, 0.3, 'bandpass', 480, 1.2, 0.1); [0.36, 0.55, 0.7, 0.82, 0.92, 1.01, 1.1].forEach(function (t, j) { var v = 0.95 - j * 0.09; burst(K, o, t, 0.09, v, 'lowpass', 330, 1.6); burst(K, o, t + 0.01, 0.05, v * 0.4, 'bandpass', 760, 1); }); }],
    gat: [3, 2, 60, 'p', function (K, o) { var m = K.g(0.8); skin(K, m, { f: 47, d: 1.3, drop: 1.8, drive: 1.6, thud: 500, slap: 900, sv: 0.3 }); modes(K, m, [[143, 0.4, 1.1], [211, 0.34, 0.9], [317, 0.3, 0.8], [463, 0.22, 0.6], [688, 0.16, 0.5], [1130, 0.12, 0.34]], { n: 0.8, nd: 0.06, nf: 900 }); burst(K, m, 0, 0.5, 0.3, 'bandpass', 520, 0.8); K.ch(m, K.ws(2.2), o); clink(K, o, 0.1, 1250, 0.3, 0.2); clink(K, o, 0.17, 980, 0.2, 0.16); for (var i = 0; i < 9; i++) clink(K, o, 0.26 + i * rnd(0.04, 0.075), rnd(1700, 4200), 0.09 * (1 - i / 11), 0.07); }],
    tik: [0.12, 1, 60, 'p', function (K, o) { modes(K, o, [[2350, 0.6, 0.03], [3900, 0.35, 0.02], [1180, 0.3, 0.05]], { n: 0.6, nd: 0.006, nf: 5000 }); }],
    tok: [0.14, 1, 60, 'p', function (K, o) { modes(K, o, [[1520, 0.6, 0.045], [2700, 0.3, 0.025], [760, 0.35, 0.07]], { n: 0.5, nd: 0.007, nf: 3400 }); }],
    // --- the island
    wnd: [10, 2, 60, 's', function (K, o) { [[-0.7, 330], [0.7, 520], [0, 880]].forEach(function (w, i) { var b = K.f('bandpass', w[1], i === 2 ? 3 : 1.4), g = K.g(i === 2 ? 0.28 : 0.6); K.ln(b.frequency, [0, 1.7, 3.6, 5.2, 7.1, 8.6, 10].map(function (t) { return [t, w[1] * rnd(0.6, 1.7)]; })); K.lfo(rnd(0.1, 0.3), 0.2, g.gain); K.ch(K.n(rnd(0.7, 1)), b, g, K.pan(w[0]), o); }); }],
    pet: [2.6, 2, 60, 'p', function (K, o) { burst(K, o, 0, 0.9, 1, 'lowpass', 210, 0.8); burst(K, o, 0, 0.12, 0.5, 'bandpass', 700, 0.7); for (var i = 0; i < 14; i++) { var p = K.pan(rnd(-0.8, 0.8)); p.connect(o); burst(K, p, 0.3 + rnd(0, 1.5), 0.03, rnd(0.04, 0.14), 'bandpass', rnd(1200, 3200), 1.5); } }]
  };
  function finish(buf, kind) {
    var c, i, d, n = buf.length, pk = 0, e = 0, k, fl = Math.floor(buf.sampleRate * 0.03);
    for (c = 0; c < buf.numberOfChannels; c++) { d = buf.getChannelData(c); for (i = 0; i < n; i++) { k = Math.abs(d[i]); if (k > pk) pk = k; e += k * k; } }
    if (!(pk > 0)) return null;
    k = kind === 's' ? Math.min(0.17 / Math.sqrt(e / n / buf.numberOfChannels), 1 / pk) : 0.92 / pk;
    for (c = 0; c < buf.numberOfChannels; c++) { d = buf.getChannelData(c); for (i = 0; i < n; i++) d[i] *= k; for (i = 0; i < fl; i++) d[n - 1 - i] *= i / fl; }
    return buf;
  }
  function wantSamples(names, first) {       // first: what plays now goes to the front of the queue
    if (!OAC || !ctx) return;
    var add = names.filter(function (n) { return RECIPE[n] && bank[n] === undefined && (first || bankQ.indexOf(n) < 0); });
    bankQ = first ? add.concat(bankQ.filter(function (n) { return add.indexOf(n) < 0; })) : bankQ.concat(add);
    pumpBank();
  }
  function pumpBank() {
    if (bankBusy) return;
    if (!bankQ.length) { bankDone.splice(0).forEach(function (f) { f(true); }); return; }
    var name = bankQ.shift(), R = RECIPE[name], sr = LITE ? 24000 : 36000, ch = LITE ? 1 : R[1], oc = null, over = false;
    try { oc = new OAC(ch, Math.floor(R[0] * sr), sr); } catch (e) { try { sr = 44100; oc = new OAC(ch, Math.floor(R[0] * sr), sr); } catch (e2) { bankQ = []; return; } }
    bankBusy = true; bank[name] = null;
    function done(b) { if (over) return; over = true; try { bank[name] = b ? finish(b, R[3]) : null; } catch (e) { } bankBusy = false; if (root.setTimeout) root.setTimeout(pumpBank, 12); else pumpBank(); }
    try {
      var out = oc.createGain(); out.connect(oc.destination); R[4](kit(oc, R[0]), out);
      oc.oncomplete = function (e) { done(e.renderedBuffer); };
      var p = oc.startRendering(); if (p && p.then) p.then(done, function () { done(null); });
    } catch (e) { done(null); }
  }
  var BANK_ALL = ['gt3', 'fwh', 'put', 'gt2', 'gt4', 'gt1', 'oil', 'can', 'spk', 'dk1', 'cbl', 'gat', 'mbx', 'md1', 'md2', 'tik', 'tok', 'snr', 'tub', 'trp', 'tbn', 'vlF', 'vlM', 'spc', 'stH', 'stL', 'hum', 'acc', 'chn', 'hey', 'clp', 'pia', 'jin', 'spn', 'sht', 'tmb', 'dk2', 'bsn', 'spv', 'fri', 'wnd', 'pet', 'bel', 'pmp', 'kik'];
  // ================================================================== PLAYERS
  function panTo(p, dest) { if (!p || !ctx.createStereoPanner) return dest; var n = ctx.createStereoPanner(); n.pan.value = clamp(p, -1, 1); n.connect(dest); return n; }
  // sustained sample: d seconds of note m with its own swell. o: a, r (attack, release s), pri, pan, lp / lp2 (low-pass from → to), off
  function S(dest, name, m, t, d, v, o) {
    o = o || {};
    var b = bank[name], R = RECIPE[name];
    if (!b) { if (R && OAC && bank[name] === undefined) wantSamples([name]); swellTone(dest, m, t, d, v * 0.3, { pri: o.pri }); return; }
    var rate = Math.pow(2, (m - R[2]) / 12), off = o.off != null ? o.off : (d * rate < b.duration * 0.6 ? Math.random() * b.duration * 0.3 : 0);
    d = Math.min(d, (b.duration - off) / rate - 0.02);
    if (!(d > 0.05) || !voiceOk(t + d, o.pri || 0)) return;
    var s = ctx.createBufferSource(), g = ctx.createGain(), a = Math.min(o.a != null ? o.a : d * 0.35, d * 0.9), r = Math.min(o.r != null ? o.r : d * 0.45, d - a), last = s;
    s.buffer = b; s.playbackRate.value = rate;
    if (o.bend) { s.playbackRate.setValueAtTime(rate, t); s.playbackRate.linearRampToValueAtTime(rate * Math.pow(2, o.bend / 12), t + d); }
    if (o.lp) { var f = filt('lowpass', o.lp, 0.6); f.frequency.setValueAtTime(o.lp, t); if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + (o.lpt || d * 0.6)); s.connect(f); last = f; }
    g.gain.setValueAtTime(0.0001, t);
    if (a > 0.15) { g.gain.linearRampToValueAtTime(v * 0.35, t + a * 0.6); g.gain.linearRampToValueAtTime(v, t + a); } else g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, t + d - r); g.gain.linearRampToValueAtTime(v * 0.28, t + d - r * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + d);
    last.connect(g); g.connect(panTo(o.pan, dest)); s.start(t, off); s.stop(t + d + 0.05);
  }
  // struck sample. o: m (semitones), pan, pri, d (choke after d seconds), lp
  function P(dest, name, t, v, o) {
    o = o || {};
    var b = bank[name];
    if (!b) { if (/^d/.test(name)) taiko(dest, t, v, name.charAt(1) === 'k' ? 0.95 : name.charAt(1) === 'm' ? 0.5 : 0.1); return; }
    var rate = Math.pow(2, (o.m || 0) / 12) * (1 + (Math.random() - 0.5) * (o.exact ? 0.003 : 0.02)), len = Math.min(o.d || 99, b.duration / rate);
    if (!voiceOk(t + len * 0.6, o.pri == null ? 1 : o.pri)) return;
    var s = ctx.createBufferSource(), g = gain(v), last = s; s.buffer = b; s.playbackRate.value = rate;
    if (o.lp) { last = filt('lowpass', o.lp, 0.5); s.connect(last); }
    if (o.d) { g.gain.setValueAtTime(v, t + o.d * 0.6); g.gain.linearRampToValueAtTime(0.0001, t + o.d); }
    last.connect(g); g.connect(panTo(o.pan, dest)); s.start(t); s.stop(t + len + 0.05);
  }
  var rr_ = 0;
  function big(dest, t, v, o) { P(dest, rr_++ % 2 ? 'dk1' : 'dk2', t, v * (0.92 + Math.random() * 0.14), o || { pri: 2 }); }
  function pure(dest, m, t, d, v, a) { v *= 0.42; if (voiceOk(t + d, 1)) { var o = osc('sine', midiHz(m)), g = ctx.createGain(); a = a || d * 0.3; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + d * 0.65); g.gain.linearRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(dest); o.start(t); o.stop(t + d + 0.03); } }

  // one note of one instrument: everything that carries a tune goes through here
  var GROUP = { gtr: ['gt1', 'gt2', 'gt3', 'gt4'], mnd: ['md1', 'md2'], vil: ['vlM', 'vlF'] };
  var LV = { gtr: 0.64, mnd: 0.54, mbx: 0.36, cbl: 0.42, tub: 0.9, spc: 0.55, spv: 0.5, spk: 0.45, put: 0.6, acc: 0.72, trp: 0.64, tbn: 0.68, vil: 0.62, hum: 0.72, bsn: 0.78, stL: 0.62, stH: 0.66, whi: 0.15 };
  function N(dest, ins, m, t, d, v, o) {
    if (m == null) return;
    o = o || {}; v *= LV[ins] * (0.94 + Math.random() * 0.12);
    if (ins === 'whi') { whistle(dest, m, t, d, v); return; }
    var g = GROUP[ins], name = ins, i, best = 99, R;
    if (g) for (i = 0; i < g.length; i++) { var df = Math.abs(m - RECIPE[g[i]][2] - 1); if (df < best) { best = df; name = g[i]; } }
    R = RECIPE[name];
    if (ins === 'mnd' && d > 0.3 && !o.dry) {        // tremolo: quick strokes that swell
      var n = Math.max(3, Math.round(d * (LITE ? 9 : 12.5))), st = d / n;
      for (i = 0; i < n; i++) P(dest, name, t + i * st + (i ? Math.random() * 0.006 : 0), v * (i ? 0.5 + 0.3 * Math.sin(Math.PI * i / n) : 1) * (0.9 + Math.random() * 0.2), { m: m - R[2], pan: o.pan, d: st * 2.2, pri: o.pri == null ? 1 : o.pri, exact: 1 });
      return;
    }
    if (R[3] === 'p') { P(dest, name, t, v, { m: m - R[2], pan: o.pan, d: o.ring ? 0 : (ins === 'put' || ins === 'tub' ? Math.min(d, 1) : d + (ins === 'gtr' ? 0.5 : 0.8)), pri: o.pri, lp: o.lp, exact: 1 }); return; }
    var bow = ins === 'stL' || ins === 'stH';
    S(dest, name, m, t, d, v, { a: o.a != null ? o.a : (bow ? Math.min(0.14, d * 0.3) : 0.012), r: o.r != null ? o.r : Math.min(0.16, d * 0.35), pri: o.pri == null ? 2 : o.pri, pan: o.pan, off: bow ? undefined : 0, lp: o.lp, lp2: o.lp2 });
  }
  // somebody whistles while riding: almost a sine, breath, a small scoop into every note
  function whistle(dest, m, t, d, v) {
    if (!voiceOk(t + d, 2)) return;
    var f = midiHz(m), x = osc('sine', f), h = osc('sine', f * 2), hg = gain(0.05), n = noiseSource(1), bp = filt('bandpass', f, 7), ng = gain(0.32), g = ctx.createGain(), vb = osc('sine', 5.6), vd = gain(0);
    [x, h].forEach(function (o, i) { o.frequency.setValueAtTime(midiHz(m - 0.7) * (i + 1), t); o.frequency.exponentialRampToValueAtTime(f * (i + 1), t + 0.045); });
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.035); g.gain.setValueAtTime(v, t + d * 0.55); g.gain.linearRampToValueAtTime(v * 0.72, t + d - 0.03); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.05);
    if (d > 0.45) { vd.gain.setValueAtTime(0, t + 0.25); vd.gain.linearRampToValueAtTime(13, t + 0.5); }
    vb.connect(vd); vd.connect(x.detune); x.connect(g); h.connect(hg); hg.connect(g); n.connect(bp); bp.connect(ng); ng.connect(g); g.connect(dest);
    [x, h, n, vb].forEach(function (s) { s.start(t); s.stop(t + d + 0.08); });
  }
  // ================================================================== THE TUNE: Nonna's kitchen song. One melody for the whole game
  // [midi | null, beats]; A = 8 bars of 4 beats, D minor that ends in D major. B = its answer. C = the Corsairs of Rust (4 notes, moved about).
  var TUNE_A = [[62, 0.5], [69, 1], [69, 0.5], [70, 0.5], [69, 0.5], [67, 1],   [69, 1.5], [65, 0.5], [62, 2],
    [62, 0.5], [70, 1], [70, 0.5], [72, 0.5], [70, 0.5], [69, 1],               [67, 1], [69, 0.5], [65, 0.5], [64, 2],
    [65, 0.5], [72, 1], [72, 0.5], [74, 0.5], [72, 0.5], [70, 1],               [69, 1], [72, 0.5], [69, 0.5], [65, 2],
    [67, 0.5], [70, 1], [69, 0.5], [67, 1], [64, 1],                            [66, 1], [64, 0.5], [62, 2.5]];
  var TUNE_B = [[74, 1.5], [72, 0.5], [70, 1], [65, 1],   [72, 1.5], [70, 0.5], [69, 2],   [70, 1], [69, 0.5], [67, 0.5], [74, 1], [70, 1],   [69, 1], [73, 1], [76, 2],
    [77, 1.5], [76, 0.5], [74, 1], [70, 1],               [72, 1], [74, 0.5], [72, 0.5], [69, 2],   [67, 0.5], [69, 0.5], [70, 1], [73, 1], [76, 1],   [74, 3], [null, 1]];
  var CORSAIR = [[38, 0.5], [41, 0.5], [44, 1.5], [43, 1.5]], CLOCK = [1, 1, 0, 1];      // the clock of world 4: beat 3 is missing
  // the state of the story: whole · broken (answers fall silent, no warm end) · missing (whatever starts on beat 3 is gone) · all (whole, and everybody sings)
  function compose(list, f) {
    var b = 0, r = [];
    function sw(x) { var i = Math.floor(x + 1e-6); return x - i > 0.4 ? i + 2 / 3 : i; }      // the same tune in 6/8
    list.forEach(function (n, i) { var e = n[0] == null ? null : { s: b, m: n[0], d: n[1], w: sw(b), wd: sw(b + n[1]) - sw(b), last: i === list.length - 1 }; b += n[1]; if (e && f) e = f(e, Math.floor(e.s / 4), e.s % 4); if (e) r.push(e); });
    r.len = b; return r;
  }
  function brokenNote(e, bar, bt) {
    if (bar % 2 === 1 && bar < 7) { if (bt > 0.1) return null; e.d = Math.min(e.d, 1); e.wd = Math.min(e.wd, 1); return e; }
    if (bar === 7) { if (e.last) return null; if (e.m === 66) e.m = 65; else { e.d = e.wd = 2; } }
    return e;
  }
  var MEL = { whole: compose(TUNE_A), broken: compose(TUNE_A, brokenNote), missing: compose(TUNE_A, function (e, bar, bt) { return bt >= 2 && bt < 2.4 ? null : e; }), B: compose(TUNE_B),
    C: compose([0, 0, 3, 0, -2, 0, 5, -5].reduce(function (r, k) { CORSAIR.forEach(function (n) { r.push([n[0] + k, n[1]]); }); return r; }, [])) };
  MEL.all = MEL.whole;
  // chords: b = bass, n = four notes for guitar, pads and stabs
  var CH = { Dm: { b: 38, n: [50, 57, 62, 65] }, D: { b: 38, n: [50, 57, 62, 66] }, Gm: { b: 43, n: [55, 58, 62, 67] }, C: { b: 36, n: [55, 60, 64, 67] }, F: { b: 41, n: [53, 57, 60, 65] }, A: { b: 33, n: [52, 57, 61, 67] }, Bb: { b: 34, n: [53, 58, 62, 65] } };
  var HARM = { A: ['Dm', 'Dm', 'Gm', 'C', 'F', 'F', ['Gm', 'A'], 'D'], B: ['Bb', 'F', 'Gm', 'A', 'Bb', 'F', ['Gm', 'A'], 'D'], C: ['Dm', 'Dm', 'F', 'Dm', 'C', 'Dm', 'Gm', 'A'] };
  function chordAt(part, b, bt, st) { var c = HARM[part][b % 8]; if (typeof c !== 'string') c = c[bt < 2 ? 0 : 1]; if (c === 'D' && st === 'broken') c = 'Dm'; return CH[c]; }
  var THIRD = { 2: 5, 4: 4, 5: 3, 6: 4, 7: 3, 9: 4, 10: 3, 0: 3, 1: 4 };
  // the notes of a melody that begin inside this step
  function line(dest, mel, ins, t, pos, len, beat, v, o) {
    for (var i = 0; i < mel.length; i++) {
      var e = mel[i], s = o.swing ? e.w : e.s, d = (o.swing ? e.wd : e.d) * beat;
      if (s < pos - 0.01) continue; if (s >= pos + len - 0.01) break;
      var at = t + (s - pos) * beat, m = e.m + (o.o || 0), ac = v * (s % 4 < 0.1 ? 1.08 : 1);
      N(dest, ins, m, at, d * 0.96, ac, { pan: o.pan, pri: 3, ring: o.ring, r: o.r, lp: o.lp });
      if (o.th) N(dest, ins, m - (THIRD[((e.m % 12) + 12) % 12] || 3), at + 0.008, d * 0.94, ac * 0.62, { pan: -(o.pan || 0) + 0.25, pri: 1 });
    }
  }
  // a row of the drum kit: [sample, pattern (1-9 = how hard), level, options]
  function rows(dest, list, q, t, v) {
    if (v < 0.03) return;
    for (var i = 0; i < list.length; i++) { var r = list[i], c = r[1].charCodeAt(q % r[1].length) - 48; if (c > 0 && c < 10) P(dest, r[0], t, r[2] * v * c / 9 * (0.88 + Math.random() * 0.2), r[3] || { pan: 0, pri: 1 }); }
  }
  function strum(dest, ins, c, k, t, v, up) { for (var i = 0; i < (LITE ? 3 : 4); i++) { var j = up ? 3 - i : i; N(dest, ins, c.n[j] + k, t + i * (up ? 0.008 : 0.013), up ? 0.12 : 0.34, v * (up ? 0.6 : 0.8), { pri: 0, pan: ins === 'mnd' ? 0.4 : -0.28, dry: 1 }); } }

  // ================================================================== THE ARRANGER: plays 8-bar sections described as data
  // A = { beat: steps per beat, swing, kit, hk (danger kit), ost, secs: [{ m: 'A'|'B'|'C', st, l: [[ins, level, {o, th, pan, d: distance, from, ring}]] melody, g: guitar pattern, gv,
  //       k: kit level, b: bass instruments, p: [[ins, level, octave, from]] pads, x: big drums, oom: band off-beats, bell }] }
  function arrange(g, t, step, sd, hot, A) {
    var sb = A.beat, per = sb * 4, q = step % per, bar = (step / per) | 0, s = A.secs[((bar / 8) | 0) % A.secs.length], b = bar % 8, bt = q / sb, C = g.calm, H = g.hot, k = g.key, beat = sd * sb, i, x, l;
    var st = g.st || 'whole', part = s.m || 'A', first = bar - (g.bar0 || 0) < 8, thin = st === 'broken', full = st === 'all';
    var ms = part === 'A' ? (st === 'whole' && s.st ? s.st : st) : part, c = chordAt(part, b, bt, st), on = q % sb === 0, split = typeof HARM[part][b] !== 'string', q16 = on ? bt * 4 : (sb === 4 ? q : -1);
    if (q === 0 && (b === 0 || first)) ['dry', 'hall', 'far'].forEach(function (n) { C[n].gain.setTargetAtTime((s.lv || 1) * (full ? 1.1 : 1), t, 0.1); });      // it gets big by steps
    g.ch = c; g.lead = s.l && s.l[0] && s.l[0][0]; g.pos = bar;
    var w = A.ride ? 0.5 + 0.5 * music_.spd : 1, kv = (s.k || 0) * w * (thin ? 0.6 : 1), xv = thin ? 0 : (s.x || 0);
    // melody
    for (i = 0; s.l && i < s.l.length; i++) {
      l = s.l[i]; x = l[2] || {}; if (x.from && b < x.from) continue; if (thin && i > 0) continue;
      var ins = l[0], o = { o: (x.o || 0) + k, th: x.th, pan: x.pan, ring: x.ring, swing: A.swing, lp: x.lp };
      if (i === 0 && first && g.ins && LV[g.ins] && part === 'A') { ins = g.ins; o.o = k + (/whi|mbx/.test(ins) ? 12 : /tbn|bsn/.test(ins) ? -12 : 0); }
      line(C[x.d || 'hall'], MEL[ms], ins, t, b * 4 + bt, 1 / sb, beat, l[1], o);
    }
    if (full && part === 'A' && !s.bell) line(C.hall, MEL.whole, 'vil', t, b * 4 + bt, 1 / sb, beat, 0.6, { o: k, swing: A.swing });
    // guitar and mandolin keep the wheel turning
    var gp = s.g, gv = s.gv || 0.5;
    if (gp === 'arp') { if (sb === 3 || q % 2 === 0) { x = sb === 3 ? q : q / 2; var n = [0, 2, 1, 3, 2, 1, 3, 2, 0, 2, 1, 3][x % 12]; N(C.dry, 'gtr', on && bt % 2 === 0 ? c.b + 12 + k : c.n[n] + k, t, beat * 1.4, gv * (on ? 0.8 : 0.55), { pan: -0.25, pri: 1 }); } }
    else if (gp === 'str') { x = sb === 3 ? '9.59.59.59.5'.charAt(q) : '9...5.47..475.47'.charAt(q); if (x > 0) strum(C.dry, 'gtr', c, k, t, gv * x / 9, x < 6); }
    else if (gp === 'chop') { x = sb === 3 ? '..7..7..7..7'.charAt(q) : '..7...7...7...75'.charAt(q); if (x > 0) strum(C.dry, 'mnd', c, k, t, gv * x / 9, true); }
    // bass: the idling engine, the tuba, plucked basses
    if (s.b) for (i = 0; i < s.b.length; i++) {
      x = s.b[i];
      if (x === 'put') { if (sb === 3 ? q % 3 !== 1 : q % 2 === 0) N(C.dry, 'put', c.b + k + (q === per - (sb === 4 ? 2 : 1) ? 12 : 0), t, beat * 0.5, (on ? 0.8 : 0.48) * w, { pri: 2 }); }
      else if (x === 'tub') { if (on && (A.oom || bt % 2 === 0)) { if (!(A.oom && bt % 2)) N(C.hall, 'tub', c.b + k + (bt === 2 ? (c.b > 39 ? -5 : 7) : 0) + (c.b < 36 ? 12 : 0), t, beat * 0.8, 0.8, { pri: 2 }); } }
      else if (x === 'spc') { if (sb === 3 || q % 2 === 0) N(C.hall, 'spc', c.b + k + (on ? 0 : 12), t, beat * 0.4, on ? 0.6 : 0.34, { pri: 1 }); }
      else if (x === 'gtr') { if (on && bt % 2 === 0) N(C.dry, 'gtr', c.b + 12 + k, t, beat * 2, 0.7, { pri: 2, pan: -0.1 }); }
    }
    if (s.oom && (sb === 3 ? q % 3 === 2 : q % 4 === 2)) for (i = 1; i < 4; i++) N(C.hall, i === 1 ? 'tbn' : 'trp', c.n[i] + k + (i === 1 ? 0 : 0), t, beat * 0.22, s.oom * (i === 1 ? 0.5 : 0.32), { pri: 0, pan: i * 0.3 - 0.6, lp: 2600 });
    // held chords
    if (s.p && (q === 0 || (split && bt === 2 && on))) for (i = 0; i < s.p.length; i++) {
      l = s.p[i]; if (l[3] && b < l[3] || (thin && /tbn|vil/.test(l[0]))) continue; x = beat * (split ? 2 : 4) * 1.03;
      if (l[0] === 'stL') N(C.hall, 'stL', c.b + k + (c.b < 36 ? 12 : 0), t, x, l[1], { a: 0.12, pri: 2 });
      else for (var j = 1; j < (LITE ? 3 : 4); j++) N(C[l[4] || 'hall'], l[0], c.n[j] + k + (l[2] || 0), t, x, l[1] * 0.6, { a: l[0] === 'tbn' ? 0.05 : 0.14, r: 0.25, pri: j === 1 ? 1 : 0, pan: j * 0.35 - 0.7 });
    }
    if (s.bell && q === 0 && (b % 2 === 0 || b === 7)) N(C.far, 'cbl', (b === 7 ? 62 : c.n[2]) + k, t, 6, s.bell, { ring: 1, pri: 2 });
    // drums
    if (kv && A.kit) { rows(C.dry, A.kit, q, t, kv); if (b === 7 && bt >= 3 && A.fill) rows(C.hall, A.fill, q - 3 * sb, t, kv); }
    if (xv) { if (q === 0 || (on && bt === 2 && b % 2)) big(C.hall, t, xv * (q ? 0.55 : 0.8)); if (q === 0 && b === 0) { P(C.hall, 'pia', t, 0.3 * xv, { pri: 1 }); P(C.hall, 'gat', t, 0.3 * xv, { pri: 1 }); } }
    if (g.colour !== 'surface' && q16 >= 0) colourNotes(g, t, q16, bar, beat / 4, c);
    if (A.more) A.more(g, t, q, bar, b, bt, beat, c, s, on);
    // danger: more of the same workshop, harder; bosses bring the Corsair notes and their own colour
    if (hot > 0.02 || music_.target > 0.02) {
      var hard = music_.boss || hot > 0.75;
      rows(H.dry, A.hk || HK4, q, t, hard ? 1 : 0.75);
      if (sb === 3 || q % 2 === 0 || hard) { x = sb === 3 ? [0, 12, 7][q % 3] : [0, 0, 12, 0, 7, 0, 12, 1][(q / 2 | 0) % 8]; if (x === 1) x = 10; N(H.hall, 'spc', c.b + k + x + (c.b < 36 ? 12 : 0), t, beat * 0.3, on ? 0.85 : 0.45, { pri: 1 }); }
      if (q === 0) { big(H.hall, t, 0.8); if (b % 4 === 0) P(H.hall, 'sht', t, 0.35, { pri: 1 }); }
      if (hard && on && bt === 2) big(H.hall, t, 0.55);
      if (music_.boss) { if (b % 4 < 2 && part !== 'C') for (i = 0; i < 4; i++) { var cs = MEL.C[i]; if (Math.abs(cs.s - bt) < 0.02 && b % 4 === 0) { N(H.hall, 'tbn', cs.m + k + (c.b > 40 ? 3 : 0), t, cs.d * beat, 0.95, { pri: 3 }); N(H.hall, 'tub', cs.m + k + (c.b > 40 ? 3 : 0), t, cs.d * beat, 0.6, { pri: 2 }); P(H.hall, i % 2 ? 'oil' : 'gat', t, 0.4, { pri: 1, d: 0.8 }); } } bossColour(g, H, t, q, bar, bt, on, beat, c, k, sb); }
    }
  }
  var HK4 = [['oil', '9..5..7.9..5..75', 0.5], ['snr', '....9..2....9.35', 0.34, { pan: 0.1 }], ['spn', '..5...5...5...55', 0.16, { pan: 0.45 }], ['chn', '........7.......', 0.16, { pan: -0.4 }]];
  var HK6 = [['oil', '9..6.59..6.5', 0.5], ['snr', '...9.4...9.6', 0.3, { pan: 0.1 }], ['spn', '..5..5..5..5', 0.16, { pan: 0.45 }], ['tmb', '9.69.69.69.6', 0.3, { pan: -0.3 }]];

  // every boss adds one thing of his own
  var BOSS_KIND = { boss_aaron: 'mouse', boss_francesco: 'school', boss_orologiaio: 'clock', boss_treno: 'steam', boss_tempesta: 'wind', boss_elefante: 'heavy', boss_gigante: 'heavy', boss_gladiatori: 'fanfare', boss_ammiraglio: 'fanfare', boss_cavaliere: 'fanfare', boss_regina: 'hiss', boss_basilisco: 'hiss', boss_pescatore: 'shanty', boss_gabbiere: 'shanty', boss_nonna: 'spoon' };
  function bossColour(g, H, t, q, bar, bt, on, beat, c, k, sb) {
    var B = music_.bossRef || {}, kind = BOSS_KIND[B.type] || 'scrap', late = +B.phase > 1, i = bar % 4, h = q % sb === (sb === 3 ? 2 : 2);
    if (kind === 'mouse') {          // the indicator clicks; a squeaky cheese bassoon – and after the change the same tune two octaves down
      if (on) P(H.dry, bt % 2 ? 'tok' : 'tik', t, 0.55, { pan: -0.5, pri: 2 });
      var sq = [0, 3, 0, 6, 5, 3, 1, null][(bar % 2) * 4 + bt];
      if (on && sq != null) { N(H.hall, 'bsn', (late ? 38 : 62) + sq + k, t, beat * (late ? 0.9 : 0.35), late ? 1.3 : 0.8, { pri: 3, pan: 0.2 }); if (late) { N(H.hall, 'tub', 26 + 12 + sq + k, t, beat * 0.9, 0.9, { pri: 2 }); if (bt === 0) P(H.hall, 'gat', t, 0.5, { m: -5, pri: 2 }); } }
    } else if (kind === 'school') {  // chalk, the school bell and a pompous little march
      if (q === 0 || (h && bt < 1) || (on && bt === 1)) P(H.dry, 'tok', t, 0.6, { m: 5, pan: 0.35, pri: 2 });
      if (q === 0 && i === 3) P(H.hall, 'bel', t, 0.3, { m: -5, pri: 2 });
      if (on) { var fm = [[0, 0, 0, null], [2, 0, 2, null], [3, 3, 3, 2], [1, null, 0, null]][i][bt]; if (fm != null) N(H.hall, 'trp', c.n[fm] + 12 + k, t, beat * 0.42, 0.55, { pri: 2, pan: -0.2 }); rows(H.dry, [['snr', '9.66', 0.26]], bt, t, 1); }
    } else if (kind === 'clock') {   // everything ticks – backwards
      if (on && CLOCK[bt]) P(H.dry, bt % 2 ? 'tok' : 'tik', t, 0.7, { pri: 2 });
      if (on && bt === 3) back(H.hall, 'mbx', t + beat, Math.min(1.6, beat * 2), 0.5, 0.75);
      if (q === 0 && i === 0) N(H.far, 'cbl', 50 + k, t, 6, 0.7, { ring: 1 });
      var e = MEL.whole[5 - ((bar % 2) * 4 + bt) % 6]; if (on && bt !== 2 && e) N(H.hall, 'mbx', e.m + 12 + k, t, beat, 0.5, { pri: 1 });
    } else if (kind === 'steam') { if (on) P(H.dry, 'pmp', t, 0.5, { m: bt % 2 ? 2 : -2, d: beat * 0.8, pri: 2 }); if (q === 0 && i === 0) for (i = 1; i < 4; i++) N(H.far, 'acc', c.n[i] + 12 + k, t, beat * 3, 0.7); }
    else if (kind === 'wind') { if (q === 0 && i % 2 === 0) S(H.hall, 'wnd', 63, t, beat * 7, 0.7, { a: beat * 2, r: beat * 3, off: 0 }); if (on && bt % 2 === 0) P(H.hall, 'fri', t, 0.5, { pri: 2 }); }
    else if (kind === 'heavy') { if (on && bt % 2 === 0) { P(H.hall, 'gat', t, 0.5, { m: bt ? -2 : -5, d: beat * 1.6, pri: 2 }); N(H.hall, 'tub', c.b + k + (c.b < 36 ? 12 : 0), t, beat, 0.9); } }
    else if (kind === 'fanfare') { var ff = '9..99.9.9...9...'.charAt(sb === 3 ? q : q); if (ff > 0 && i % 2 === 1) for (i = 1; i < 4; i++) N(H.hall, 'trp', c.n[i] + 12 + k, t, beat * 0.24, 0.42, { pri: 1, pan: i * 0.4 - 0.8 }); }
    else if (kind === 'hiss') { if (Math.random() < 0.4) P(H.hall, 'jin', t, 0.2 + Math.random() * 0.2, { m: -4, pan: Math.random() * 1.6 - 0.8, pri: 0 }); if (on && bt % 2) N(H.hall, 'spk', c.n[1 + bar % 3] + 12 + k, t, beat, 0.8, { pan: 0.5 }); }
    else if (kind === 'shanty') { if (h) for (i = 1; i < 4; i++) N(H.hall, 'acc', c.n[i] + k + 12, t, beat * 0.3, 0.5, { pri: 1 }); if (on && bt === 0) P(H.hall, 'hey', t, 0.3); }
    else if (kind === 'spoon') { if (on || h) P(H.dry, 'can', t, on ? 0.6 : 0.3, { m: 12, pan: -0.3 }); }
    else { if (on && bt === 3) P(H.hall, 'chn', t, 0.4, { pan: 0.5 }); if (on && bt === 1) P(H.hall, 'sht', t, 0.4, { m: 3, d: beat, pan: -0.4 }); }
  }
  // small extra voice per world, on top of every score; q = sixteenth inside the bar, c = the chord
  function colourNotes(g, t, q, bar, sd, c) {
    var k = g.key, C = g.calm, o = g.colour;
    if (o === 'under') { if (q % 4 === 2 && Math.random() < 0.3) P(C.far, 'tok', t, 0.5, { m: -5 + Math.random() * 9, pan: Math.random() * 1.6 - 0.8, pri: 0 }); if (q === 0 && bar % 8 === 6) P(C.far, 'oil', t, 0.5, { m: -5 }); }
    else if (o === 'sky') { if (q % 8 === 0 && bar % 2 === 0) N(C.far, 'mbx', c.n[1 + (q / 8 + bar / 2) % 3] + 24 + k, t, 2, 0.4, { pan: 0.5 }); }
    else if (o === 'siege') { rows(C.hall, [['tmb', '7..4..6.7..4..45', 0.22, { pan: 0.4, m: -5 }], ['snr', '............2.34', 0.14]], q, t, 1); }
    else if (o === 'neon') { if (q % 2 === 0) N(C.hall, 'spk', c.n[[0, 2, 3, 1, 2, 3, 1, 3][q / 2]] + 12 + k, t, sd * 2, 0.55, { pan: q % 4 ? 0.5 : -0.5, pri: 0 }); }
    else if (o === 'clock') { if (q % 4 === 0 && CLOCK[q / 4]) P(C.dry, q % 8 ? 'tok' : 'tik', t, 0.3, { pan: -0.4 }); if (q === 0 && bar % 4 === 3) N(C.far, 'cbl', c.n[1] + 12 + k, t, 4, 0.35, { ring: 1 }); }
  }

  // ================================================================== THE FIVE TRACKS
  var ARR = {
    // 1 "Strada di polvere": the road. Guitar, freewheel, idling engine; the village joins in on the way. 100 bpm, 115 s
    deserto: { ride: 1, beat: 4, kit: [['oil', '9.....5.8..3....', 0.42], ['can', '....8.......8..3', 0.4, { pan: 0.12 }], ['spk', '....9.......9...', 0.3, { pan: -0.35 }], ['fwh', '7.464.467.464.66', 0.26, { pan: 0.35, pri: 0 }], ['spn', '......4.......5.', 0.12, { pan: -0.5, pri: 0 }], ['jin', '..3...3...3...3.', 0.16, { pan: 0.5, pri: 0 }]],
      fill: [['can', '5678', 0.4], ['oil', '...9', 0.4]],
      secs: [{ lv: 0.7, l: [['gtr', 1.25, { ring: 1, d: 'dry' }]], g: 'arp', gv: 0.42, k: 0.75, b: ['put'] },
        { lv: 0.8, l: [['mnd', 1.35, { pan: 0.2 }], ['acc', 0.4, { o: -12, pan: -0.3 }]], g: 'str', gv: 0.45, k: 0.95, b: ['put'], p: [['stL', 0.3]] },
        { lv: 0.88, m: 'B', l: [['acc', 1.05], ['whi', 0.6, { pan: 0.3 }]], g: 'str', gv: 0.42, k: 0.9, b: ['put'], p: [['stH', 0.35, 0]] },
        { lv: 0.62, l: [['whi', 1.25, { o: 12 }]], g: 'arp', gv: 0.5, k: 0.4, b: ['gtr'], p: [['hum', 0.35, 0, 4]] },
        { lv: 1.05, m: 'B', l: [['trp', 0.95, { th: 1 }], ['mnd', 0.8, { pan: 0.4 }]], g: 'str', gv: 0.45, k: 1, b: ['put', 'tub'], p: [['stH', 0.5, 12], ['tbn', 0.35, -12]], x: 0.6 },
        { lv: 1.5, l: [['vil', 1.1, { th: 1 }], ['trp', 0.8, { pan: 0.25 }], ['mnd', 0.7, { o: 12, pan: -0.4 }]], g: 'str', gv: 0.45, k: 1.05, b: ['put', 'tub'], p: [['stH', 0.55, 12], ['stL', 0.4], ['tbn', 0.35, -12]], x: 1, bell: 0.5 }],
      more: function (g, t, q, bar, b) { if (q === 0 && b === 0 && bar % 16 === 8) P(g.calm.hall, 'bel', t, 0.14, { pan: 0.6 }); } },
    // 2 "Banda di ruggine": the festa band has stolen a scrap yard. 138 bpm, 97 s
    guerra: { ride: 1, beat: 4, oom: 1, kit: [['snr', '9..3..5.9.3.5.55', 0.34, { pan: 0.1 }], ['oil', '9...4...9...4.4.', 0.4], ['spn', '..7...7...7...7.', 0.24, { pan: 0.45 }], ['sht', '........5.......', 0.16, { pan: -0.4 }], ['clp', '....7.......7...', 0.26]],
      fill: [['snr', '6789', 0.4], ['oil', '7.89', 0.4]], hk: [['oil', '9.69..699.69.699', 0.42], ['snr', '..5.9.5...5.9.77', 0.3], ['can', '9..9..9.9..9.99.', 0.24, { pan: -0.4 }], ['chn', '....8.......8...', 0.2, { pan: 0.5 }]],
      secs: [{ lv: 0.85, l: [['trp', 0.8]], oom: 0.5, k: 0.9, b: ['tub'] },
        { l: [['trp', 0.75, { th: 1 }], ['mnd', 0.6, { o: 12, pan: 0.4 }]], oom: 0.5, g: 'chop', k: 1, b: ['tub', 'put'], x: 0.4 },
        { m: 'C', l: [['tbn', 1.35], ['tub', 0.95]], k: 0.9, g: 'chop', gv: 0.6, b: ['put'], x: 0.8, hey: 0.42 },
        { lv: 0.75, l: [['bsn', 1.1, { o: -12 }], ['whi', 0.5, { o: 12, from: 4 }]], oom: 0.3, k: 0.45, b: ['tub'] },
        { m: 'B', l: [['trp', 0.8, { th: 1 }], ['acc', 0.4]], oom: 0.5, k: 1, b: ['tub', 'put'], p: [['tbn', 0.4, -12]], x: 0.7 },
        { m: 'C', l: [['tbn', 1.35], ['tub', 0.95]], k: 0.9, g: 'chop', gv: 0.6, b: ['put'], x: 1, hey: 0.5 },
        { lv: 1.4, l: [['trp', 0.8, { th: 1 }], ['vil', 0.95], ['mnd', 0.6, { o: 12 }]], oom: 0.5, k: 1.1, b: ['tub', 'put'], p: [['stH', 0.45, 12]], x: 1, bell: 0.4 }],
      more: function (g, t, q, bar, b, bt, beat, c, s, on) { if (s.hey && on && (bt === 3 || (b % 2 && bt === 1))) P(g.calm.hall, 'hey', t, s.hey, { pri: 2 }); if (q === 0 && b === 0) P(g.calm.hall, 'pia', t, 0.3, { pri: 1 }); } },
    // 3 "La cucina di Nonna": music box, guitar, accordion, humming. 72 bpm, 107 s
    sogno: { ride: 1, beat: 4, kit: [['spk', '....5.......5...', 0.16, { pan: -0.4 }], ['can', '....4.......4..2', 0.12, { m: 12, pan: 0.4 }], ['jin', '3...2...3...2.2.', 0.1, { pan: 0.5, pri: 0 }], ['fwh', '3...3...3...3...', 0.08, { pan: 0.2, pri: 0 }]],
      hk: [['oil', '9.....5.8.......', 0.4], ['can', '....7.......7.35', 0.3], ['fwh', '7.5.7.5.7.5.7.55', 0.24, { pan: 0.4 }], ['tmb', '..4..4..4..4..4.', 0.2, { pan: -0.3 }]],
      secs: [{ lv: 0.75, l: [['mbx', 1.4, { o: 12 }]], g: 'arp', gv: 0.5, k: 0.4, b: ['gtr'] },
        { lv: 0.85, l: [['acc', 0.95], ['mbx', 0.4, { o: 12, from: 4 }]], g: 'arp', gv: 0.55, k: 0.8, b: ['gtr'], p: [['hum', 0.35, 0, 4]] },
        { m: 'B', l: [['whi', 1.1], ['gtr', 0.7, { th: 1 }]], g: 'arp', gv: 0.45, k: 0.8, b: ['gtr'], p: [['stH', 0.4, 0]] },
        { lv: 1.2, l: [['hum', 0.95, { th: 1 }], ['gtr', 1, { ring: 1, d: 'dry' }], ['mbx', 0.5, { o: 24 }]], g: 'arp', gv: 0.5, k: 1, b: ['gtr'], p: [['stH', 0.45, 0], ['stL', 0.35], ['acc', 0.22, 0]], bell: 0.28 }] },
    // 4 "Scirocco": a tarantella that runs from the wind. 6/8, 132 bpm, 102 s
    tempesta: { ride: 1, beat: 3, swing: 1, kit: [['tmb', '9.69.69.69.7', 0.4, { pan: 0.2 }], ['fwh', '545545545545', 0.18, { pan: -0.4, pri: 0 }], ['oil', '9.....8.....', 0.38], ['clp', '...7.....7..', 0.22]],
      fill: [['tmb', '789', 0.4], ['can', '789', 0.3]], hk: HK6,
      secs: [{ lv: 0.8, l: [['mnd', 1.35]], g: 'str', gv: 0.42, k: 0.9, b: ['spc'], v: 0.2 },
        { lv: 0.9, l: [['mnd', 1.4, { th: 1 }], ['acc', 0.65, { o: -12 }]], g: 'str', gv: 0.42, k: 1, b: ['spc', 'put'], v: 0.45 },
        { m: 'B', l: [['stH', 1.6, { o: 0 }], ['mnd', 1.1, { pan: 0.4 }]], g: 'str', gv: 0.4, k: 1, b: ['spc', 'put'], v: 0.5, fri: 0.4 },
        { lv: 0.68, l: [['whi', 1.15, { o: 12 }]], g: 'arp', gv: 0.45, k: 0.5, b: ['gtr'], fri: 0.45 },
        { m: 'B', l: [['trp', 0.95, { th: 1 }], ['mnd', 1]], g: 'str', gv: 0.42, k: 1, b: ['spc', 'put'], v: 0.5, p: [['tbn', 0.35, -12]], x: 0.7 },
        { l: [['acc', 0.8, { th: 1 }], ['mnd', 0.6, { o: 12 }]], g: 'chop', gv: 0.6, k: 1, b: ['spc', 'tub'], v: 0.5, fri: 0.35, x: 0.5 },
        { lv: 1.4, l: [['vil', 1.15], ['trp', 0.85, { th: 1 }], ['mnd', 1, { o: 12 }]], g: 'str', gv: 0.42, k: 1.1, b: ['spc', 'put', 'tub'], v: 0.55, x: 1, bell: 0.4 }],
      more: function (g, t, q, bar, b, bt, beat, c, s, on) { if (s.v) N(g.calm.hall, 'spv', c.n[[1, 2, 3, 2, 3, 2][q % 6]] + 12 + g.key, t, beat * 0.3, s.v * (on ? 1 : 0.65), { pri: 0, pan: -0.3 }); if (s.fri && on && bt % 2 === 0) P(g.calm.hall, 'fri', t, s.fri, { m: bt ? 2 : 0, pri: 1 }); if (q === 0 && b % 4 === 0) S(g.calm.hall, 'wnd', 62, t, beat * 14, 0.28, { a: beat * 5, r: beat * 7, off: 0 }); } },
    // 5 "L'ora che manca": a clock without its third beat, a tune with holes; piece by piece both come back. 108 bpm, 107 s
    profezia: { ride: 1, beat: 4, kit: [['oil', '9.........7.....', 0.36], ['spn', '......5.......4.', 0.16, { pan: 0.4 }], ['fwh', '5.3.5.3.....5.33', 0.2, { pan: -0.3, pri: 0 }], ['can', '....7.......7...', 0.26]],
      fill: [['tik', '7777', 0.4], ['snr', '3579', 0.3]],
      secs: [{ lv: 0.8, st: 'missing', l: [['mbx', 1.2, { o: 12 }]], g: 'arp', gv: 0.3, k: 0.3, tk: 0.7 },
        { st: 'missing', l: [['gtr', 1.2, { ring: 1 }], ['mbx', 0.5, { o: 12 }]], k: 0.8, b: ['spc'], p: [['hum', 0.3, 0, 4]], tk: 0.6 },
        { m: 'B', l: [['acc', 0.7], ['mbx', 0.5, { o: 12 }]], g: 'arp', gv: 0.45, k: 0.9, b: ['spc'], p: [['stH', 0.4, 0]], tk: 0.45 },
        { st: 'missing', l: [['trp', 0.85], ['mnd', 0.95, { pan: 0.3 }]], g: 'str', gv: 0.4, k: 1, b: ['put'], p: [['stL', 0.4], ['stH', 0.35, 12, 4]], x: 0.5, tk: 0.45 },
        { lv: 0.8, l: [['whi', 1, { o: 12 }], ['hum', 0.8]], g: 'arp', gv: 0.5, k: 0.4, b: ['gtr'], tk: 0.4, ok: 1 },
        { lv: 1.5, l: [['vil', 1.1, { th: 1 }], ['trp', 0.8], ['mnd', 0.7, { o: 12, pan: -0.4 }]], g: 'str', gv: 0.45, k: 1.05, b: ['put', 'tub'], p: [['stH', 0.55, 12], ['tbn', 0.4, -12]], x: 1, bell: 0.6, tk: 0.35, ok: 1 }],
      more: function (g, t, q, bar, b, bt, beat, c, s, on) { if (s.tk && q % 2 === 0) { var hole = bt >= 2 && bt < 3 && !(s.ok && g.st !== 'missing' && g.st !== 'broken'); if (!hole) P(g.calm.dry, on ? (bt % 2 ? 'tok' : 'tik') : 'tik', t, s.tk * (on ? 1 : 0.3), { pan: bt % 2 ? 0.3 : -0.3, pri: 2 }); } if (q === 0 && b === 0) N(g.calm.far, 'cbl', 50 + g.key, t, 6, 0.5, { ring: 1, pri: 2 }); } }
  };
  function byArr(id) { return function (g, t, step, sd, hot) { arrange(g, t, step, sd, hot, ARR[id]); }; }
  // sd = seconds per step; need: the first three gate the start of the track
  var TRACKS = {
    deserto: { sd: 0.15, vol: 1, hot: 1.3, sched: byArr('deserto'), need: ['gt3', 'fwh', 'put', 'gt2', 'gt4', 'oil', 'can', 'spk', 'gt1', 'jin', 'spn', 'md1', 'md2', 'acc'] },
    guerra: { sd: 60 / 138 / 4, vol: 1, hot: 1.3, sched: byArr('guerra'), need: ['trp', 'snr', 'tub', 'tbn', 'oil', 'spn', 'clp', 'sht', 'pia', 'md2', 'md1', 'hey'] },
    sogno: { sd: 60 / 72 / 4, vol: 1.15, hot: 1.3, sched: byArr('sogno'), need: ['mbx', 'gt2', 'gt1', 'gt3', 'spk', 'can', 'jin', 'fwh', 'acc', 'hum'] },
    tempesta: { sd: 60 / 132 / 3, vol: 1, hot: 1.3, sched: byArr('tempesta'), need: ['md1', 'md2', 'tmb', 'spc', 'spv', 'gt2', 'gt3', 'oil', 'clp', 'fwh', 'wnd', 'acc'] },
    profezia: { sd: 60 / 108 / 4, vol: 1, hot: 1.3, sched: byArr('profezia'), need: ['mbx', 'tik', 'tok', 'cbl', 'gt2', 'gt3', 'gt1', 'oil', 'spc', 'can', 'spn', 'hum'] }
  };

  // ================================================================== THE MUSIC FOLLOWS THE STORY AND THE RIDE
  // theme_: what the last scene left behind. The next ride goes on with that melody: same state, same instrument, next bar.
  var theme_ = { state: null, ins: null, bar: 0, at: -1e9, live: false };
  function themeState(st) { return MEL[st] && st !== 'B' && st !== 'C' ? st : null; }
  function musicState(o) {
    o = o || {}; theme_.state = themeState(o.theme) || theme_.state || 'whole'; if (o.ins !== undefined) theme_.ins = LV[o.ins] ? o.ins : null;
    theme_.bar = clamp(+o.bar | 0, 0, 7); theme_.at = nowMs(); theme_.live = true;
    if (o.mood !== undefined) music_.mood = FILM_MIX[o.mood] ? o.mood : null;          // the place of the ride: open hunted memory storm deep sky machine siege future time
    if (music_.gen && themeState(o.theme)) music_.gen.st = theme_.state;
    return true;
  }
  function keepTune(g) {      // the scene's music ends: remember the tune
    if (!g || !g.A || !g.A.secs) return;
    theme_.state = g.st; theme_.ins = g.lead || null; theme_.bar = ((g.pos || 0) + 1) % 8; theme_.at = nowMs(); theme_.live = true;
  }
  // answers of the music to the ride, on the next beat: checkpoint · danger · phase · laststand · finish
  function react(kind) { if (!REACT[kind] || !music_.gen) return false; var n = nowMs(); if (n - (music_.reT[kind] || -1e9) < REACT[kind].gap) return false; music_.reT[kind] = n; if (music_.re.length < 3) music_.re.push(kind); return true; }
  var REACT = {
    checkpoint: { gap: 4000, fn: function (g, t, beat, c, k) { P(g.calm.hall, 'bel', t, 0.22, { pan: 0.3, pri: 3 }); for (var i = 0; i < 4; i++) N(g.calm.hall, 'mnd', c.n[i] + 12 + k, t + i * beat / 4, 0.25, 0.8, { pri: 3 }); } },
    danger: { gap: 14000, fn: function (g, t, beat, c, k) { P(g.hot.hall, 'gat', t, 0.6, { pri: 3 }); CORSAIR.reduce(function (b, n) { N(g.solo, 'tbn', n[0] + k, t + b * beat, n[1] * beat * 0.95, 1, { pri: 3 }); return b + n[1]; }, 0); } },
    phase: { gap: 3000, fn: function (g, t, beat) { P(g.hot.hall, 'gat', t, 0.9, { pri: 3 }); P(g.hot.hall, 'hey', t, 0.5, { pri: 3 }); for (var i = 0; i < 8; i++) P(g.hot.hall, i % 2 ? 'snr' : 'oil', t + beat * (2 + i / 4), 0.2 + i * 0.05, { pri: 2 }); } },
    laststand: { gap: 8000, fn: function (g, t, beat, c, k) { music_.hush = t + beat * 8; var o = g.solo; MEL.whole.forEach(function (e) { if (e.s < 8) N(o, 'whi', e.m + 12 + k, t + e.s * beat, e.d * beat * 0.95, 1.3, { pri: 3 }); }); for (var i = 0; i < 4; i++) { P(o, 'dk1', t + i * 2 * beat, 0.7, { pri: 3 }); P(o, 'dk1', t + i * 2 * beat + 0.26, 0.45, { pri: 3 }); } } },
    finish: { gap: 5000, fn: function (g, t, beat, c, k) { var o = g.solo; music_.hush = t + beat * 6; P(o, 'pia', t, 0.5, { pri: 3 }); P(o, 'dk1', t, 0.8, { pri: 3 }); N(o, 'cbl', 62 + k, t, 6, 0.9, { ring: 1, pri: 3 }); [62, 66, 69, 74].forEach(function (m, i) { N(o, 'trp', m + k, t, beat * 2.6, 0.45, { pri: 3 }); N(o, 'vil', m + k, t, beat * 2.8, 0.45, { pri: 3 }); N(o, 'mnd', m + k, t + i * 0.02, beat * 3, 0.5, { pri: 2 }); }); N(o, 'tub', 38 + k, t, beat * 2, 1, { pri: 3 }); P(o, 'pet', t + beat * 2, 0.4, { pri: 3 }); P(o, 'bel', t + beat, 0.2, { pri: 3 }); } }
  };
  function beatInfo() {
    if (!ctx) return null; var f = score_.gen || music_.gen; if (f && f.film) return { bpm: 60 / f.film.bt, key: f.key, next: filmNext(f, f.film.bar || f.film.bt, ctx.currentTime), bar: Math.floor(filmPos(f) / filmBar(f.film)), state: f.st || 'whole' };
    var g = score_.gen, sd, nx, st, sb;
    if (g && g.A) { sd = MOODS[g.mood].sd; nx = g.next; st = g.step; sb = g.A.beat || 4; } else if ((g = music_.gen)) { sd = TRACKS[g.id].sd; nx = music_.next; st = music_.step; sb = ARR[g.id].beat; } else return null;
    nx += ((sb - st % sb) % sb) * sd; while (nx - sb * sd > ctx.currentTime) { nx -= sb * sd; } return { bpm: 60 / (sd * sb), key: g.key, next: nx, bar: (st / (sb * 4)) | 0, state: g.st || 'whole' };
  }
  function bankReady(id) {
    if (!OAC) return true;
    var need = TRACKS[id].need, i, miss = 0;
    for (i = 0; i < 3; i++) if (!bank[need[i]] && bankQ.length + (bankBusy ? 1 : 0) + (bank[need[i]] === undefined ? 1 : 0)) miss++;
    if (!miss) return true;
    if (!music_.waitT) { music_.waitT = nowMs(); wantSamples(need, true); }
    if (nowMs() - music_.waitT > 3000) return true;
    return false;
  }
  function musicWanted() {
    if (score_.on && !music_.preview) return false;         // a cutscene has its own score
    if (music_.preview && running()) return true;          // a preview plays even when the music is switched off
    if (!running() || !music_.requested || !musicSetting()) return false;
    var sc = RB.game && RB.game.screen;
    return !!sc;   // any menu screen or play
  }

  // never throws: called from bus events and timers, also before the first gesture and after the context was closed
  function musicTick() { try { musicTickRaw(); } catch (e) { } }
  function musicTickRaw() {
    if (!ctx || !musicBus || !musicWet || !musicDuck || ctx.state === 'closed') return;
    var t = ctx.currentTime, pv = music_.preview;
    if (pv && (t > pv.until || (RB.game && RB.game.screen === 'play' && !(RB.game.session && RB.game.session.paused)))) { music_.preview = pv = null; }
    scoreTick(t);
    var want = musicWanted();
    var sc = RB.game && RB.game.screen;
    var level = sc === 'play' ? 0.62 : 0.69;
    try { var s = RB.game && RB.game.session; if (sc === 'play' && s && s.paused) level = 0.62; } catch (e) { }
    if (pv) level = 1;
    var id = trackWanted(), col = colourWanted(), g = music_.gen;
    // recordings first: the ride, or the piece of the boss we fight. The synth only plays while (or because) there is no file
    var fid = !pv && sc === 'play' && filmBoss() || id, fs = want ? (g && g.film && g.id === fid ? 'ready' : filmState(fid, 7000)) : 'no', def = sc === 'play' && RB.game.session && RB.game.session.def;
    if (want && def && def.boss && def.boss.type) filmNeed(filmNames(FAMILY[def.boss.type] || 'capitano'));
    if (fid !== id && fs !== 'ready') { fid = id; fs = g && g.film && g.id === id ? 'ready' : filmState(id, 7000); }
    if (g && (!want || (fs === 'ready' ? !g.film || g.id !== fid : g.film || g.id !== id || g.colour !== col))) {
      if (g.film) film_.pos[g.id] = filmPos(g); else music_.mem[g.id] = music_.step;
      if (g.film && want && g.film.at !== FILM[fid].at) music_.re = music_.re.filter(function (k) { return k !== 'danger'; }); else music_.re.length = 0;
      dropGen(g, !want && hold_.k < 1 ? 0.3 : score_.on ? clamp(score_.fade || 1.6, 0.3, 4) : (want ? (FILM[fid] && FILM[fid].g.rage ? 0.8 : 1.6) : 0.8));
      music_.gen = g = null; music_.on = false;
    }
    if (want && !g && fs === 'ready') {
      // a ride goes on with the next part of the piece (the second one if it was never heard: under way there is no time for an overture)
      var F = FILM[fid], off = 0, p = film_.pos[fid]; if (pv) { off = F.hot - 5; pv.until = t + 13; pv.hotAt = t + 5; pv.bossAt = t + 99; } else if (F.at) { off = sc === 'play' ? F.at[1] : 0; if (p != null) off = F.at.filter(function (x) { return x > p; })[0] || (sc === 'play' && p > 60 ? F.at[1] : 0); }
      g = music_.gen = filmGen(fid, F.g.rage ? musicBus : filmIn, t + 0.06, off, F.g.rage ? 0.05 : pv ? 0.3 : 1.2); music_.on = true; music_.waitT = 0;
      g.st = theme_.live ? theme_.state || 'whole' : 'whole'; if (sc === 'play') theme_.live = false; wantSamples(REAL);
    }
    if (want && !g && fs === 'no' && bankReady(id)) {
      g = music_.gen = buildGen(id, col);
      music_.on = true; music_.next = t + 0.12; 
      // after a scene the ride goes on with the scene's tune; otherwise go on where the track was left (whole sections)
      var per = ARR[id].beat * 4, go = !pv && theme_.live && nowMs() - theme_.at < 120000;
      music_.step = pv ? 0 : go ? theme_.bar * per : Math.ceil((music_.mem[id] || 0) / (per * 8)) * per * 8;
      g.bar0 = go ? 0 : -99; g.st = go ? theme_.state || 'whole' : 'whole'; if (go) g.ins = theme_.ins; if (go && sc === 'play') theme_.live = false;
      music_.waitT = 0; wantSamples(BANK_ALL);
    }
    if (music_.duck < 1 && t > music_.duckUntil) { music_.duck = 1; set(musicDuck.gain, 1, t, 0.7); }
    if (music_.hallCut && t > (music_.hallUntil || 0)) hallLevel(1, 0.3);
    var lvl = want ? 0.42 * level * (g && g.film ? (g.film.g.rage ? FILM_VOL.boss * dB(BOSS_TRIM[g.id]) : FILM_VOL.ride * dB(RIDE_TRIM[g.id])) : TRACKS[id].vol) : 0;
    set(ambK.gain, score_.on ? MIX.placeFilm : MIX.place, t, 0.4);          // in a film no motor covers the place
    set(musicBus.gain, lvl, t, want ? 0.6 : (score_.on ? 0.5 : 0.15));
    set(musicWet.gain, lvl * 0.9 * music_.duck, t, want ? 0.6 : (score_.on ? 0.5 : 0.15));
    // v2 intensity: fades in fast (~1 s) when danger appears, out slowly (~3 s)
    var dtm = clamp(t - (music_.lastT || t), 0, 0.5);
    music_.lastT = t;
    holdTick(t, dtm, want, pv);
    if (music_.bossHold > 0) music_.bossHold = Math.max(0, music_.bossHold - dtm);
    var tgt = 0;
    try { tgt = want ? dangerTarget() : 0; } catch (e) { tgt = 0; }
    if (pv) { tgt = t > pv.hotAt ? 1 : 0; music_.boss = t > pv.bossAt; music_.bossRef = null; music_.spd = 1; }          // preview: calm, then danger, then the boss layer
    music_.target = tgt;
    music_.intensity += (tgt - music_.intensity) * (1 - Math.exp(-dtm * (tgt > music_.intensity ? 1.6 : 0.4)));
    if (music_.intensity < 0.005 && tgt === 0) music_.intensity = 0;
    if (!g) return;
    if (tgt > 0.3 && !music_.wasHot && !music_.boss && !pv) react('danger'); music_.wasHot = tgt > (music_.wasHot ? 0.1 : 0.3);
    if (g.film) { filmRide(g, t, music_.intensity, pv, sc === 'play' && !pv); return; }
    var hush = t < music_.hush ? 0.12 : 1, it = music_.intensity, calm = (1 - 0.15 * it) * hush, hotV = it * TRACKS[id].hot * hush;
    set(g.hot.lvl.gain, hotV, t, 0.12); set(g.hot.wetLvl.gain, hotV, t, 0.12);
    set(g.calm.lvl.gain, calm, t, 0.12); set(g.calm.wetLvl.gain, calm, t, 0.12);
    if (music_.bass) set(music_.bass.lp.frequency, 450 + it * 1300, t, 0.2);
    var T = TRACKS[id]; curGen = g;
    if (music_.next < t - 0.3) music_.next = t + 0.05;   // after a suspend / throttled timer
    var guard = 0;
    while (music_.next < t + 0.25 && guard++ < 16) {
      var sb = ARR[id].beat;
      if (music_.re.length && music_.step % sb === 0) { var kind = music_.re.shift(); try { REACT[kind].fn(g, music_.next, T.sd * sb, g.ch || CH.Dm, g.key); } catch (e) { } }
      try { T.sched(g, music_.next, music_.step, T.sd, it); } catch (e) { }
      music_.step++;
      music_.next += T.sd;
    }
  }

  // about 12 s of one soundtrack (calm, danger, boss) for tests; preview(null) stops it
  function preview(id) {
    if (!ctx || !running() || !isTrack(id)) { music_.preview = null; if (ctx) musicTick(); return false; }
    var t = ctx.currentTime;
    if (music_.gen) { if (music_.gen.film) film_.pos[music_.gen.id] = filmPos(music_.gen); dropGen(music_.gen, 0.5); music_.gen = null; music_.on = false; }
    music_.intensity = 0;
    music_.preview = { id: id, until: t + 13, hotAt: t + 5, bossAt: t + 8 };
    musicTick();
    return true;
  }

  // ================================================================== THE RECORDED SCORE (audio/score/*.m4a)
  // Five rides, twelve moods, nine bosses and the big hits as finished orchestra recordings in layers. Layers of one piece have the same
  // length and start on the same sample, so they can be faded against each other: base always, drive with the speed, danger / rage with
  // the fight. A file carries `pad` seconds of its own loop before and after, therefore any window of exactly L seconds loops without a seam.
  // Files are fetched when they are needed; until then, or where they cannot be loaded (file://, old browser), the synth scores below play.
  // k = key note in semitones from D, bt = seconds per beat, sb = beats per bar, bar = seconds per bar (if a beat is no quarter), d = loop of the danger layer
  var FILM = { 
    deserto: { k: 2, bt: 60 / 112, sb: 4, L: 60 / 112 * 136, g: { base: 0.917, drive: 0.949, danger: 0.750 }, d: 60 / 112 * 32, at: [0, 17.143, 38.571], hot: 38.571 },
    guerra: { k: -2, bt: 60 / 138, sb: 3.5, L: 60 / 138 * 168, g: { base: 1.106, drive: 0.832, danger: 0.642 }, d: 60 / 138 * 28, bar: 60 / 276 * 7, at: [0, 12.174, 42.609], hot: 42.609 },
    sogno: { k: -6, bt: 60 / 66, sb: 3, L: 60 / 66 * 84, g: { base: 1.268, drive: 0.669, danger: 1.020 }, d: 60 / 66 * 24, at: [0, 21.818, 43.636], hot: 43.636 },
    tempesta: { k: 3, bt: 60 / 72, sb: 4, L: 60 / 72 * 92, g: { base: 0.974, drive: 0.756, danger: 0.430 }, d: 60 / 72 * 12, at: [0, 20, 53.333], hot: 53.333 },
    profezia: { k: -3, bt: 60 / 96, sb: 4, L: 60 / 96 * 112, g: { base: 1.389, drive: 0.634, danger: 0.585 }, d: 60 / 96 * 28, at: [0, 20, 40], hot: 40 },
    wonder: { k: -1, bt: 60 / 76, sb: 4, L: 60 / 76 * 32, g: { all: 1.250 } },
    dread: { k: 0, bt: 60 / 54, sb: 2, L: 60 / 54 * 26, g: { all: 1.491 } },
    march: { k: -2, bt: 60 / 92, sb: 4, L: 60 / 92 * 40, g: { all: 1.316 } },
    grief: { k: 5, bt: 60 / 50, sb: 4, L: 60 / 50 * 24, g: { all: 1.118 } },
    home: { k: 3, bt: 60 / 132, sb: 6, L: 60 / 132 * 60, g: { all: 1.118 } },
    mystery: { k: 1, bt: 60 / 88, sb: 5, L: 60 / 88 * 40, g: { all: 0.755 } },
    chase: { k: -4, bt: 60 / 152, sb: 4, L: 60 / 152 * 64, g: { all: 1.316 } },
    triumph: { k: 1, bt: 60 / 84, sb: 4, L: 60 / 84 * 40, g: { all: 1.316 } },
    comic: { k: 5, bt: 60 / 118, sb: 4, L: 60 / 118 * 48, g: { all: 0.947 } },
    time: { k: -3, bt: 60 / 66, sb: 4, L: 60 / 66 * 32, g: { all: 1.100 } },
    nonna: { k: 0, bt: 60 / 74, sb: 4, L: 60 / 74 * 32, g: { all: 1.053 } },
    finale: { k: 0, bt: 60 / 80, sb: 4, L: 60 / 80 * 68, g: { all: 1.316 } },
    aaron: { k: 4, bt: 60 / 150, sb: 4, L: 60 / 150 * 64, g: { base: 1.172, rage: 0.650 } },
    francesco: { k: 5, bt: 60 / 112, sb: 4, L: 60 / 112 * 56, g: { base: 1.247, rage: 0.700 } },
    orologiaio: { k: -3, bt: 60 / 126, sb: 4, L: 60 / 126 * 56, g: { base: 1.282, rage: 0.409 } },
    nonna3000: { k: 0, bt: 60 / 100, sb: 4, L: 60 / 100 * 48, g: { base: 1.075, rage: 0.916 } },
    capitano: { k: -2, bt: 60 / 88, sb: 6, L: 60 / 88 * 42, g: { base: 1.125, rage: 0.604 } },
    mare: { k: 1, bt: 60 / 184, sb: 6, L: 60 / 184 * 72, g: { base: 1.137, rage: 0.674 } },
    vento: { k: 3, bt: 60 / 168, sb: 3, L: 60 / 168 * 72, g: { base: 1.030, rage: 0.741 } },
    gigante: { k: -5, bt: 60 / 76, sb: 5, L: 60 / 76 * 30, g: { base: 0.989, rage: 0.653 } },
    ferro: { k: 2, bt: 60 / 144, sb: 7, L: 60 / 144 * 56, g: { base: 1.012, rage: 0.740 } }
   };
  var FILM_DIR = 'audio/score/', FILM_PAD = 0.25, FILM_VOL = { ride: MIX.ride, boss: MIX.boss, cue: MIX.cue, hit: 1.2 },
    BOSS_TRIM = { aaron: 1.3, capitano: -0.5, ferro: 0.6, francesco: 3, gigante: 0.2, mare: -0.4, nonna3000: 1.5, orologiaio: 4.5, vento: 1.1 }, RIDE_TRIM = { sogno: -3.2, tempesta: -0.6, guerra: 0.4, profezia: 0.3 };          // dB: every piece equally loud
  var FILM_HITS = ['title', 'boom', 'braam', 'heartbeat', 'metal', 'subdrop', 'tick', 'rcheck', 'rdanger', 'rphase', 'rlast', 'rfinish', 'bell', 'choir', 'choirshout', 'cut', 'drone', 'drumroll', 'reverse', 'riser2', 'riser4', 'riser8', 'warhorn', 'whisper'];
  var FAMILY = { boss_aaron: 'aaron', boss_francesco: 'francesco', boss_orologiaio: 'orologiaio', boss_nonna3000: 'nonna3000', boss_nonna: 'nonna3000', boss_corsaro: 'capitano', boss_ammiraglio: 'capitano',
    boss_pescatore: 'mare', boss_regina: 'mare', boss_basilisco: 'mare', boss_tempesta: 'vento', boss_gabbiere: 'vento', boss_elefante: 'gigante', boss_gigante: 'gigante', boss_treno: 'gigante',
    boss_rottame: 'ferro', boss_cavaliere: 'ferro', boss_gladiatori: 'ferro' };
  // how the place of the ride mixes the layers: b = base, r = drive, d = least danger, lp = dull (Hz)
  var FILM_MIX = { open: {}, hunted: { d: 0.3 }, memory: { r: 0.35 }, storm: { d: 0.2 }, deep: { r: 0.8, lp: 4600 }, sky: { b: 1.1, r: 0.7 }, machine: { r: 1.15 }, siege: { d: 0.4 }, future: { r: 1.1 }, time: { b: 1.1, r: 0.6 } };
  var film_ = { buf: {}, st: {}, q: [], busy: 0, used: {}, bad: 0, good: 0, wait: {}, pos: {}, lag: 0.02 };
  function filmCan() { return !!(ctx && root.fetch && root.location && /^https?:$/.test(root.location.protocol || '') && !(film_.bad > 2 && !film_.good)); }
  var FILM_BIG = { wonder: 60 / 76 * 16, finale: 60 / 80 * 32 };          // seconds into the piece where it becomes large
  function filmNames(id) { var F = FILM[id]; return F ? Object.keys(F.g).map(function (s) { return id + '-' + s; }) : []; }
  function filmNeed(names, first) {
    if (!filmCan()) return; names = names.filter(function (n) { return !film_.st[n]; });
    if (first) { film_.q = names.concat(film_.q.filter(function (n) { return names.indexOf(n) < 0; })); } else names.forEach(function (n) { if (film_.q.indexOf(n) < 0) film_.q.push(n); });
    filmPump();
  }
  // The decoder delivers everything a little late (about 20 ms, differs per browser): the tick, which starts at 0, tells how much.
  // And the two ends of a loop are coded differently: the last 60 ms glide into what stands before the loop start, so that the seam is exact.
  function filmPrepare(n, b) {
    var c, i, x, F = FILM[n.split('-')[0]];
    if (n === 'h_tick-hit') { x = b.getChannelData(0); var m = 0; for (i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); for (i = 0; i < x.length && Math.abs(x[i]) < 0.2 * m; i++); if (i / b.sampleRate < 0.12) film_.lag = i / b.sampleRate; }
    if (!F) return; var sr = b.sampleRate, a = Math.round(FILM_PAD * sr), e = a + Math.round(filmLen(F, n.split('-')[1]) * sr), N = Math.round(0.06 * sr);
    for (c = 0; c < b.numberOfChannels; c++) { x = b.getChannelData(c); if (e >= x.length) return; for (i = 1; i <= N; i++) { var w = 0.5 + 0.5 * Math.cos(Math.PI * (i - 1) / N); x[e - i] = x[e - i] * (1 - w) + x[a - i] * w; } x[e] = x[a]; }
  }
  function filmPump() {
    while (film_.busy < 2 && film_.q.length) (function (n) {
      if (film_.st[n]) return; film_.st[n] = 1; film_.busy++;
      var c = ctx, dc = ctx;
      if (LITE && OAC && !/^h_/.test(n)) { try { dc = new OAC(1, 1, 32000); } catch (e) { dc = ctx; } }          // phones: two thirds of the memory
      function done(b) { film_.busy--; if (b && c === ctx) { film_.buf[n] = b; film_.st[n] = 2; film_.good++; film_.used[n] = nowMs(); filmTrim(); } filmPump(); if (b) musicTick(); }
      root.fetch(FILM_DIR + n + '.m4a').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(function (ab) { return new Promise(function (res, rej) { var p = dc.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); })
        .then(function (b) { if (!b || !(b.duration > 0.05)) throw new Error('empty'); try { filmPrepare(n, b); } catch (e) { } done(b); })
        .catch(function () { film_.st[n] = 3; film_.bad++; if (root.setTimeout) root.setTimeout(function () { if (film_.st[n] === 3) film_.st[n] = 0; }, 30000); done(null); });
    })(film_.q.shift());
  }
  // decoded music is big: keep about 7 minutes (phones: 4), forget what was not heard for longest
  function filmTrim() {
    var keep = {}, sum = 0, max = LITE ? 240 : 420;
    [music_.gen, score_.gen].forEach(function (g) { if (g && g.film) filmNames(g.id).forEach(function (n) { keep[n] = 1; }); }); filmNames(trackWanted()).forEach(function (n) { keep[n] = 1; });
    var l = Object.keys(film_.buf).filter(function (n) { return !/^h_/.test(n); }); l.forEach(function (n) { sum += film_.buf[n].duration; });
    l.filter(function (n) { return !keep[n]; }).sort(function (a, b) { return film_.used[a] - film_.used[b]; }).forEach(function (n) { if (sum > max && nowMs() - film_.used[n] > 20000) { sum -= film_.buf[n].duration; delete film_.buf[n]; film_.st[n] = 0; } });
  }
  function filmMain(id) { return filmNames(id)[0]; }
  // 'ready' | 'wait' (loading, worth a moment of silence) | 'no' (the synth plays)
  function filmState(id, patience) {
    if (!FILM[id] || !filmCan()) return 'no'; var n = filmMain(id); if (film_.st[n] === 2) { film_.wait[id] = 0; return 'ready'; }
    filmNeed(filmNames(id), true); if (film_.st[n] === 3) return 'no';
    if (!film_.wait[id]) film_.wait[id] = nowMs(); return nowMs() - film_.wait[id] < patience ? 'wait' : 'no';
  }
  // a playing piece looks like a synth generation to the rest of this file (out, wet, srcs, ends), so dropGen can end it
  function filmGen(id, bus, at, off, fade) {
    var F = FILM[id], g = { film: F, id: id, colour: '', key: F.k, ends: [], out: musGain(1), wet: gain(0), srcs: [], lay: {}, t0: at - off, st: 'whole' };
    g.pk = filt('peaking', 3000, 0.7); g.lp = filt('lowpass', 20000, 0.5); g.pk.gain.value = 0; g.pk.connect(g.lp); g.lp.connect(g.out); g.out.connect(bus);
    var p = g.out.gain; p.setValueAtTime(0.0001, 0); p.setValueAtTime(0.0001, at); p.linearRampToValueAtTime(1, at + Math.max(0.01, fade));
    filmJoin(g, at); return g;
  }
  function filmLen(F, s) { return s === 'danger' ? F.d : F.L; }
  function filmJoin(g, at) {          // layers that arrive later slip in on the right sample
    Object.keys(g.film.g).forEach(function (s) {
      var n = g.id + '-' + s, b = film_.buf[n], L = filmLen(g.film, s); if (g.lay[s] || !b) return; film_.used[n] = nowMs();
      var t = Math.max(at || 0, ctx.currentTime + 0.03), x = ctx.createBufferSource(), v = gain(0), pos = (((t - g.t0) % L) + L) % L;
      x.buffer = b; x.loop = true; x.loopStart = FILM_PAD; x.loopEnd = FILM_PAD + L; x.connect(v); v.connect(g.pk); x.start(t, FILM_PAD + (pos + film_.lag) % L); g.srcs.push(x); g.lay[s] = v; v._new = true;
    });
  }
  function filmMix(g, s, k, t, tc) { var v = g.lay[s]; if (!v) return; k *= g.film.g[s]; if (v._new) { v._new = false; v.gain.setValueAtTime(g.snap || s === 'base' || s === 'all' ? k : 0.0001, t); } set(v.gain, k, t, tc); }
  function filmPos(g) { var L = g.film.L; return (((ctx.currentTime - g.t0) % L) + L) % L; }
  function filmBar(F) { return F.bar || F.bt * F.sb; }
  function filmNext(g, q, t) { return g.t0 + Math.ceil((t - g.t0) / q - 1e-6) * q; }
  // the piece of the running boss fight, or null
  function filmBoss() {
    if (!music_.boss) return null; var s = RB.game && RB.game.session, b = s && s.enemies && s.enemies.boss, d = s && s.def && s.def.boss, ty = b && !b.dead && b.type || d && d.type; return ty ? FAMILY[ty] || 'capitano' : null;
  }
  function stormNow() { var W = RB.weather && RB.weather.state, A = RB.ambience && RB.ambience.wind, on = W && (W.type === 'dust' || W.type === 'storm'), eye = on ? clamp(A ? +A.eye || 0 : +W.eye || 0, 0, 1) : 0; return { k: on ? clamp(+W.k || 0, 0, 1) * (1 - eye) : 0, eye: eye, gust: on ? clamp(+W.gust || 0, 0, 1) : 0 }; }
  function filmRide(g, t, it, pv, play) {
    filmJoin(g);
    if (music_.re.length) { var F = g.film, n = filmNext(g, F.bar ? F.bar : F.bt, t + 0.03); if (n < t + 0.4 || !F.bar) filmAnswer(music_.re.shift(), n, g); }
    var hush = t < music_.hush ? 0.14 : 1, tc = t < music_.hush ? 0.25 : 0.5;
    if (g.lay.rage || g.film.g.rage) {
      var b = music_.bossRef || {}, late = +b.phase > 1 && !b.dead; filmMix(g, 'base', hush, t, tc); filmMix(g, 'rage', hush * (late ? 1 : 0.4) * (0.4 + 0.6 * it), t, late ? 0.4 : 0.8); return;
    }
    var M = play && FILM_MIX[music_.mood] || {}, S = play ? stormNow() : { k: 0, eye: 0, gust: 0 }, d = Math.max(it, play ? M.d || 0 : 0), eye = 1 - 0.8 * S.eye;
    filmMix(g, 'base', hush * (M.b || 1) * (1 - 0.2 * d) * (1 - 0.6 * S.eye), t, tc);
    filmMix(g, 'drive', hush * Math.min(1.2, (M.r || 1) * (play ? 0.35 + 0.65 * music_.spd : 0.85) + 0.3 * d) * eye * (1 + 0.3 * S.k * (S.gust - 0.5)), t, S.k ? 0.35 : tc);
    filmMix(g, 'danger', hush * d * eye, t, tc);
    set(g.pk.gain, -6 * S.k, t, 0.5); set(g.lp.frequency, M.lp || 20000, t, 0.5);          // the sand needs 2-5 kHz for itself
  }
  // recorded one-shots. The root D goes to the key note of the music, or to the fourth or fifth next to it: never more than 3 semitones
  function hitShift(k) { var a = [0, -7, 7, 5, -5].map(function (x) { return k + x; }).sort(function (x, y) { return Math.abs(x) - Math.abs(y); }); return a[0]; }
  function filmShot(name, dest, at, v, k, o) {
    var b = film_.buf['h_' + name + '-hit']; if (!b) return null; o = o || {}; if (name === 'tick') v *= 0.4;
    var r = Math.pow(2, (k || 0) / 12), pre = (o.pre || 0) / r, st = at - pre, t = ctx.currentTime + 0.004, late = Math.max(0, t - st), s = ctx.createBufferSource(), g = gain(v * FILM_VOL.hit);
    if (late * r > b.duration - 0.02) return null; s.buffer = b; s.playbackRate.value = r; s.connect(g); g.connect(dest); s.start(st + late, late * r + film_.lag);
    if (o.dur && st + o.dur < at + b.duration / r - 0.4) { g.gain.setValueAtTime(v * FILM_VOL.hit, st + o.dur * 0.75); g.gain.linearRampToValueAtTime(0.0001, st + o.dur * 0.75 + Math.max(0.4, o.dur * 0.35)); }
    return b.duration / r - late;
  }
  function filmAnswer(kind, at, g) {
    if (!filmShot({ checkpoint: 'rcheck', danger: 'rdanger', phase: 'rphase', laststand: 'rlast', finish: 'rfinish' }[kind], musicBus, at, { checkpoint: 0.5, laststand: 1.1 }[kind] || 0.9, hitShift(g.key))) return;
    if (kind === 'laststand') music_.hush = at + 5.6; if (kind === 'finish') music_.hush = at + 6.5;
  }
  var HIT_PITCH = { braam: 0, subdrop: 0, reverse: 0, choirshout: 0, warhorn: 0, choir: 0, drone: 0, bell: 0, title: 2 };      // the others have no key; title is written on E
  function filmKeyAt(at) {          // which music sounds at this moment of the plan
    var s = score_, id = s.mood, i, e; for (i = 0; i < s.q.length; i++) { e = s.q[i]; if (e.mood && s.t0 != null && s.t0 + e.t <= at + 0.1) id = e.mood; }
    return FILM[id] && id !== 'silence' ? FILM[id].k : score_.on ? 0 : music_.gen && music_.gen.film ? music_.gen.key : 0;
  }
  function filmHit(kind, at, v, o) {
    var name = kind === 'corsairs' ? 'warhorn' : kind, H = HITS[kind], b = film_.buf['h_' + name + '-hit'], pre = H.pre || 0, t = ctx.currentTime; if (!b || kind === 'clock') return false;
    var k = HIT_PITCH[name] == null ? 0 : hitShift(filmKeyAt(at) - HIT_PITCH[name]), dur = +o.dur || 0, end = Math.max(0, at - t) + Math.max(b.duration * 1.2, dur) + 0.5, out = cueOut(end, 0), i;
    cueLive[cueLive.length - 1].at = pre ? at : 0;
    if (name === 'drone' && dur > 6) for (i = 0; i * 3.6 < dur - 3; i++) filmShot(name, out, at + i * 3.6, v, k); else filmShot(name, out, at, v, k, { pre: pre, dur: /^(drone|choir|title)$/.test(name) ? dur : 0 });
    return true;
  }
  function filmStart() {            // after the first gesture: the chosen ride, then the hits
    if (!filmCan()) return; if (musicSetting()) filmNeed(filmNames(trackWanted())); if (musicSetting()) filmNeed(FILM_HITS.map(function (h) { return 'h_' + h + '-hit'; })); }

  // ================================================================== HOLD: a big moment of the ride takes the music away and gives it back (RB.audio.musicHold)
  // A fader of its own behind musicBus / musicWet, so it never fights with cueDuck, hush or the level of the screen. Only ride and boss music pass through it.
  var hold_ = { k: 1, a: 1, b: 1, t0: 0, t1: 0, left: 0, s: null, pv: false };
  function holdNow(t) { var h = hold_; return t >= h.t1 || h.t1 <= h.t0 ? h.b : h.a + (h.b - h.a) * clamp((t - h.t0) / (h.t1 - h.t0), 0, 1); }
  function holdRamp(k, at, sec) {
    var h = hold_, v = holdNow(at); h.a = v; h.b = k; h.t0 = at; h.t1 = at + Math.max(0.005, sec);
    [musicHeld, wetHeld].forEach(function (n) { if (!n) return; var p = n.gain; p.cancelScheduledValues(at); p.setValueAtTime(v, at); p.linearRampToValueAtTime(k, h.t1); });
  }
  function holdFree(sec, delay) { var h = hold_; if (!ctx || (h.k === 1 && h.b === 1)) return; h.k = 1; h.s = null; h.left = 0; h.pv = false; holdRamp(1, ctx.currentTime + (delay || 0), sec); }
  function holdTick(t, dt, want, pv) {
    var h = hold_, g = RB.game, s = g && g.session; if (h.k === 1) return;
    if (!want || !g || g.screen !== 'play' || s !== h.s) { holdFree(0.4, want ? 0 : 0.35); return; }          // music over: first let the old piece go, then open
    if (h.pv !== !!pv) { h.pv = !!pv; holdRamp(pv ? 1 : h.k, t, 0.2); }                                       // a taste from the settings is always heard
    if (!s.paused && (h.left -= dt) <= 0) holdFree(1.5);
  }
  function musicHold(level, sec, o) {
    var h = hold_, g = RB.game, t; if (!running() || !musicHeld || !isFinite(+level)) return false;
    level = clamp(+level, 0, 1); sec = clamp(isFinite(+sec) ? +sec : 0.5, 0, 30); o = o || {}; t = ctx.currentTime;
    if (level >= 1) {
      var m = music_.gen; if (o.go && m && m.film && g && g.screen === 'play') return holdGo(m, t);
      if (h.k !== 1) { h.k = 1; h.s = null; holdRamp(1, t, sec); } return true;
    }
    if (!g || g.screen !== 'play' || !g.session || !music_.gen) return false;
    h.k = level; h.s = g.session; h.left = clamp(+o.max || 12, 0.2, 40); h.pv = !!music_.preview; if (!h.pv) holdRamp(level, t, sec); return true;
  }
  // back with a blow: the piece jumps to the start of its large part, all layers at full height at once
  function holdGo(m, t) {
    var F = m.film, at = t + 0.03; dropGen(m, 0.08); m = music_.gen = filmGen(m.id, F.g.rage ? musicBus : filmIn, at, F.hot || 0, 0.004); m.snap = true; music_.hush = 0; music_.re.length = 0;
    hold_.k = 1; hold_.s = null; holdRamp(1, at - 0.004, 0.004); musicTick(); m.snap = false; return true;
  }

  // ------------------------------------------------------------------ cutscene cues: RB.audio.cue(name, {dur, v})
  var cueLive = [];
  function cueDuck(level, sec) {
    var t = ctx.currentTime;
    if (t < music_.duckUntil && music_.duck < level) level = music_.duck;
    music_.duck = level; music_.duckUntil = Math.max(music_.duckUntil, t + sec);
    set(musicDuck.gain, level, t, 0.18);
  }
  // a cue gets its own fader (so 'silence' / 'stop' can take all of them away); returns {d: dry in, w: wet in}
  function cueOut(sec, wet) {
    var t = ctx.currentTime, f = gain(1), w = gain(wet * CUE), wf = gain(1);
    f.connect(cueBus); w.connect(wf); wf.connect(hallMus);
    var inp = gain(1); inp.connect(f); inp.connect(w); inp._mus = true;
    var o = { t0: t, end: t + sec, f: f, wf: wf };
    cueLive.push(o);
    if (root.setTimeout) root.setTimeout(function () { try { f.disconnect(); wf.disconnect(); } catch (e) { } var i = cueLive.indexOf(o); if (i >= 0) cueLive.splice(i, 1); }, (sec + 0.5) * 1000);
    return inp;
  }
  function hallLevel(k, tc, at) { if (hallIn && hallIn._out) set(hallIn._out.gain, k * HALL * (LITE ? 0.7 : 1), at || ctx.currentTime, tc); music_.hallCut = k < 1; }
  function cueFade(tc) { var t = ctx.currentTime; cueLive.forEach(function (c) { set(c.f.gain, 0, t, tc); set(c.wf.gain, 0, t, tc); }); }
  function taikoRaw(dest, t, v) {
    tone({ type: 'sine', f: 95, f2: 38, slide: 0.2, t: t, a: 0.002, d: 1.1, v: 0.6 * v, dest: dest });
    noise({ t: t, d: 0.16, v: 0.24 * v, type: 'lowpass', f: 900, f2: 220, dest: dest });
  }
  // ================================================================== CINEMATIC SCORE for the cutscenes: RB.audio.score
  // start(mood,{dur,fade}) · to(mood,sec) · hit(kind,{v,at}) · plan([{t,mood|hit,v}],{from}) · sync(t) · pause(on) · cancel() · stop(sec)
  // Everything runs on the audio clock: plan entries are handed over shortly before their time and start sample-exact.
  // t is always the moment of the PICTURE CUT: risers, 'reverse' and 'cut' begin earlier so that they arrive on t.
  // While the score is on it replaces the menu / ride music, which comes back after stop(). Moods follow the music switch,
  // hits the sound switch; both sit under the speech ducking of the master bus.
  var score_ = { on: false, mood: null, gen: null, pos: {}, off: null, due: 0, q: [], t0: null, wall: 0, until: 0, last: 0, paused: 0, mute: 0 };
  function scoreLat() {               // what the listener hears lags behind currentTime: start that much earlier (bluetooth!)
    var l = +ctx.outputLatency; if (!(l > 0)) l = +ctx.baseLatency; return l > 0 ? Math.min(l, 0.25) : 0;
  }
  function scoreTouch() { score_.last = nowMs(); }
  // o.theme: state of the tune (stays until the score stops or another one is named), o.ins: who begins it, o.bar: where (0-7)
  function scoreMood(mood, sec, at, o) {
    if (o) { if (themeState(o.theme)) { score_.theme = o.theme; if (score_.gen) score_.gen.st = o.theme; } if (LV[o.ins]) score_.ins = o.ins; if (+o.bar > 0) score_.bar = clamp(+o.bar | 0, 0, 7); }
    if (mood == null) return false;
    if (mood !== 'silence' && !MOODS[mood]) return false;
    var same = score_.on && score_.mood === mood;
    score_.on = true; score_.mood = mood; score_.fade = clamp(sec == null ? 1.6 : +sec || 0, 0.02, 12); scoreTouch();
    if (!same) { score_.at = at || 0; score_.swap = true; score_.off = o && o.off != null && isFinite(+o.off) ? Math.max(0, +o.off) : null; score_.due = at || (ctx ? ctx.currentTime : 0); }
    if (ctx) musicTick();
    return true;
  }
  function scoreTick(t) {
    var s = score_, g = s.gen;
    if (s.on && s.until && t > s.until + 1.5 && !s.paused) scoreStop(2);      // (the scene normally stops it itself)
    if (s.on && nowMs() - s.last > 420000) scoreStop(3);                       // nobody ended the scene: give the ride music back
    if (s.t0 == null && s.q.length && running()) s.t0 = t - (nowMs() - s.wall) / 1000 - scoreLat();
    if (!s.paused) runPlan(t);
    g = s.gen;          // runPlan may have come through here itself (scoreMood calls musicTick): never go on with the old one, or two would play
    var want = s.on && s.mood && s.mood !== 'silence' && running() && musicSetting() && (!s.paused || s.keep);
    var at = Math.max(t + 0.02, s.at || 0);
    var cue = s.mood, cs = want && FILM[cue] ? (g && g.film && g.id === cue ? 'ready' : filmState(cue, 2500)) : 'no';
    if (g && !g.film && cs === 'ready' && !s.swap) { s.swap = true; s.fade = 1; at = t + 0.02; }          // the recording has arrived: it takes over from the synth
    if (g && g.film && s.on && (!want || s.swap)) s.pos[g.id] = filmPos(g);          // the same mood later in this scene goes on from here
    if (g && g.film && s.paused) s.held = { id: g.id, pos: filmPos(g) };
    if (g && !s.paused && (!want || s.swap)) keepTune(g);
    if (g && (!want || s.swap)) { dropGen(g, s.paused ? 0.4 : s.fade || 1.6, s.swap ? at : 0); s.gen = g = null; }
    s.swap = false;
    if (want && !g && cs === 'wait') return;
    if (want && !g && cs === 'ready') {
      // where it begins: what the scene asks for (off; if the file came late, that much further on), after a pause, where it was before, at the start
      var off = s.off != null ? s.off + (s.due && at - s.due > 0.1 ? at - s.due : 0) : s.held && s.held.id === cue ? s.held.pos : s.pos[cue] || 0; s.off = null;
      g = s.gen = filmGen(cue, scoreBus, at, off, Math.min(s.fade || 1.6, 6)); g.mood = cue; g.st = s.theme || (MOODS[cue] && MOODS[cue].st) || 'whole'; s.at = 0; s.bar = 0; s.ins = null; s.held = null; wantSamples(REAL);
    }
    if (want && !g) {
      g = s.gen = buildGen('mood', 'surface', scoreIn, scoreWet);
      wantSamples(MOODS[s.mood].need, true); wantSamples(BANK_ALL);
      g.mood = s.mood; g.next = at; g.A = MOODS[s.mood].A || null; g.st = s.theme || MOODS[s.mood].st || 'whole'; g.ins = s.ins || null; g.step = g.A && s.bar ? s.bar * g.A.beat * 4 : 0; s.at = 0; s.bar = 0; s.ins = null;
      var f = Math.min(s.fade || 1.6, 6);
      [g.out.gain, g.wet.gain].forEach(function (p) { p.setValueAtTime(0.0001, 0); p.setValueAtTime(0.0001, at); p.linearRampToValueAtTime(1, at + f); });
      curGen = g;
      try { if (MOODS[g.mood].start) MOODS[g.mood].start(g, at); } catch (e) { }
    }
    if (!g) return;
    if (g.film) { filmJoin(g); set(scoreBus.gain, SCORE * FILM_VOL.cue, t, 0.05); filmMix(g, 'all', 1, t, 0.1); return; }
    set(scoreBus.gain, SCORE, t, 0.05);
    var M = MOODS[g.mood], n = 0;
    if (g.next < t - 0.3) g.next = t + 0.05;
    curGen = g;
    while (g.next < t + 0.25 && n++ < 16) { try { M.sched(g, g.next, g.step, M.sd, g.calm); } catch (e) { } g.step++; g.next += M.sd; }
  }
  function runPlan(t) {
    var s = score_, i, e, at, h, pre;
    if (s.t0 == null) return;
    for (i = 0; i < s.q.length; i++) {
      e = s.q[i]; at = s.t0 + e.t;
      h = e.hit && HITS[e.hit]; pre = h && h.pre || 0;
      if (at - pre > t + 0.25) continue;
      s.q.splice(i--, 1);
      if (e.mood) { if (at > t - 30) scoreMood(e.mood, e.fade != null ? e.fade : e.sec, Math.max(at, t + 0.01), e); }
      else if (e.theme) score.theme(e.theme);
      else if (h && at > t - 0.12) fireHit(e.hit, at, e.v, e);                 // too late by more than 0.12 s: better no sound than a wrong one
    }
  }
  // at = audio time of the cut
  function fireHit(kind, at, v, o) {
    var h = HITS[kind], t = ctx.currentTime, len = h.pre || 0, st;
    if (!running() || !musicSetting()) return false;          // the hits are part of the score
    at = Math.max(at, t + 0.006); st = Math.max(at - len, t + 0.006);
    if (len && at - st < Math.min(0.12, len)) return false;
    v = clamp(v == null ? 1 : +v || 0, 0, 1.5);
    if (kind !== 'silence' && kind !== 'smash' && music_.hallCut) hallLevel(1, 0.01, st);
    var d = len ? at - st : clamp(+(o && o.dur) || h.dur, 0.2, 40), rec = !h.raw && filmHit(kind, at, v, o || {});
    var out = h.raw || rec ? null : cueOut((st - t) + d + (h.tail || 1), h.wet == null ? 0.4 : h.wet);
    if (out) cueLive[cueLive.length - 1].at = len ? at : 0;
    if (!rec) try { h.fn(out, st, d, v, at, o || {}); } catch (e) { }
    if (h.duck) { var dk = h.duck; duckScore(dk[0], at, dk[1]); if (!score_.on) cueDuck(dk[0], (at - t) + dk[1]); }
    return true;
  }
  function duckScore(k, at, sec) {
    if (!scoreDuck) return;
    var p = scoreDuck.gain; p.setTargetAtTime(k, at, 0.03); p.setTargetAtTime(1, at + sec, Math.max(0.15, sec * 0.35));
  }
  // everything off at time `at`, reverb tail included; back after `hold` seconds or with the next mood / hit
  function cutAll(at, tc, hold) {
    var t = ctx.currentTime;
    cueLive.forEach(function (c) { if (c.t0 < at - 0.01) { set(c.f.gain, 0, at, tc); set(c.wf.gain, 0, at, tc); } });
    if (scoreDuck) { scoreDuck.gain.setTargetAtTime(0, at, tc); scoreDuck.gain.setTargetAtTime(1, at + hold, 0.5); }
    if (!score_.on) cueDuck(0.02, at - t + hold);
    hallLevel(0.0, tc, at); music_.hallUntil = at + hold;
  }
  function scoreCancel(fade) {
    var t = ctx ? ctx.currentTime : 0; score_.q = []; score_.t0 = null;
    if (!ctx) return;
    cueFade((fade == null ? 0.25 : fade) / 3);
    if (scoreDuck) { scoreDuck.gain.cancelScheduledValues(t); set(scoreDuck.gain, 1, t, 0.1); }
    if (music_.hallCut) hallLevel(1, 0.3);
  }
  function scoreStop(sec) {
    sec = clamp(sec == null ? 1.6 : +sec || 0, 0.02, 12);
    if (!score_.on && !score_.q.length) return false;
    if (score_.gen) keepTune(score_.gen); else if (score_.theme) { theme_.state = score_.theme; theme_.at = nowMs(); theme_.live = true; }
    score_.theme = null; score_.ins = null; score_.bar = 0; score_.pos = {}; score_.off = null; score_.keep = false; score_.held = null; muffle(0, 0.4);
    score_.on = false; score_.mood = null; score_.until = 0; score_.paused = 0; score_.fade = sec; score_.at = 0;
    scoreCancel(sec);
    if (ctx) musicTick();
    return true;
  }
  function scorePlan(list, o) {
    var from = o && +o.from || 0, first = null, s = score_, t = ctx ? ctx.currentTime : 0;
    // a new plan (the player tapped on): risers on their way to a cut that no longer comes fall silent, a held silence ends
    if (ctx) {
      cueLive.forEach(function (c) { if (c.at > t + 0.01) { set(c.f.gain, 0, t, 0.05); set(c.wf.gain, 0, t, 0.05); } });
      if (s.t0 != null && scoreDuck) { scoreDuck.gain.cancelScheduledValues(t); set(scoreDuck.gain, 1, t, 0.12); if (music_.hallCut) hallLevel(1, 0.05); }
    }
    s.q = (list || []).filter(function (e) { return e && isFinite(+e.t) && (e.hit || e.mood || e.theme); }).map(function (e) {
      return { t: +e.t, hit: e.hit, mood: e.mood, v: e.v, fade: e.fade, sec: e.sec, dur: e.dur, m: e.m, theme: e.theme, ins: e.ins, bar: e.bar, bars: e.bars, state: e.state, bpm: e.bpm, off: e.off };
    }).sort(function (a, b) { return a.t - b.t; });
    s.q = s.q.filter(function (e) { if (e.t >= from - 0.02) return true; if (e.mood) first = e; return false; });
    var ms = {}; s.q.forEach(function (e) { if (FILM[e.mood]) ms[e.mood] = 1; }); if (musicSetting()) Object.keys(ms).forEach(function (m, i) { if (i < 6) filmNeed(filmNames(m), i === 0); });
    s.wall = nowMs() - from * 1000; s.held = null; s.t0 = running() ? ctx.currentTime - from - scoreLat() : null; s.paused = 0;
    scoreTouch();
    if (first && first.off != null && isFinite(+first.off)) first.off = +first.off + Math.max(0, from - first.t);          // entered in the middle: the piece is that far on, too
    if (first) scoreMood(first.mood, 0.8, 0, first);
    if (ctx) musicTick();
    return s.q.length;
  }
  var score = {
    start: function (mood, o) { o = typeof o === 'number' ? { dur: o } : (o || {}); score_.until = o.dur > 0 && ctx ? ctx.currentTime + +o.dur : 0; score_.paused = 0; return scoreMood(mood || 'wonder', o.fade == null ? 1.2 : o.fade, 0, o); },
    to: function (mood, sec, o) { return scoreMood(mood, sec, 0, o); },
    theme: function (st) { if (!themeState(st)) return false; score_.theme = st; if (score_.gen) score_.gen.st = st; return true; },
    hit: function (kind, o) { if (!HITS[kind] || !running()) return false; o = typeof o === 'number' ? { v: o } : (o || {}); scoreTouch(); return fireHit(kind, ctx.currentTime + (o.at != null ? Math.max(0, +o.at || 0) : HITS[kind].pre || 0) + 0.008, o.v, o); },
    plan: scorePlan,
    // the scene tells its own clock now and then: entries that are still waiting move with it
    sync: function (sceneT) { if (!running() || score_.t0 == null || !isFinite(sceneT)) return 0; var w = ctx.currentTime - sceneT - scoreLat(), d = w - score_.t0; if (Math.abs(d) > 0.012) { score_.t0 = w; if (score_.until && d > 0) score_.until += d; } scoreTouch(); return d; },
    // keep: the plan stands still, the music goes on (the volume panel in a film: you hear what you set)
    pause: function (on, keep) {
      if (!ctx) return false; var t = ctx.currentTime; scoreTouch(); score_.keep = !!on && !!(keep || score_.keep);
      if (on && !score_.paused) { score_.paused = Math.max(t, 0.001); cueFade(0.08); }
      else if (!on && score_.paused) { if (score_.t0 != null) score_.t0 += t - score_.paused; if (score_.until) score_.until += t - score_.paused; score_.paused = 0; score_.fade = 0.8; if (score_.gen) score_.held = null; }
      musicTick(); return true;
    },
    cancel: function () { scoreCancel(); return true; },
    // seconds into the piece where it becomes large (0 = it has no such place): start with off = big - time until the cut
    big: function (mood) { return FILM_BIG.hasOwnProperty(mood) ? FILM_BIG[mood] : 0; },
    // load these moods now, the first one first
    need: function (l) { if (typeof l === 'string') l = [l]; if (!Array.isArray(l) || !filmCan() || !musicSetting()) return false; l.filter(function (m) { return FILM.hasOwnProperty(m) && FILM[m].g.all; }).reverse().forEach(function (m) { filmNeed(filmNames(m), true); }); return true; },
    stop: scoreStop
  };
  function safe(fn) { return function (a, b, c) { try { return fn(a, b, c); } catch (e) { return false; } }; }

  // ---------------------------------------------------------------- moods of the cutscene score: the same tune, told differently.
  // sd = seconds per step, st = state of the tune if the scene does not say another one, A = what the arranger plays
  var CLK = function (g, t, q, bar, b, bt, beat, c, s, on) {       // the clock with the missing beat
    if (on && CLOCK[bt]) P(g.calm.dry, bt % 2 ? 'tok' : 'tik', t, s.tk || 0.5, { pan: bt % 2 ? 0.3 : -0.3, pri: 2 });
    if (s.rev && q === 0 && b % 2 === 1) back(g.calm.hall, 'mbx', t + beat * 4, 2, s.rev, 0.8);
    if (s.low && q === 0 && b % 4 === 0) N(g.calm.far, 'cbl', 50, t, 6, s.low, { ring: 1, pri: 2 });
  };
  var MOODS = {
    wonder: { sd: 60 / 88 / 4, need: ['gt3', 'gt2', 'gt4', 'stH', 'stL', 'vlF', 'vlM', 'trp', 'cbl'], A: { beat: 4, kit: [['fwh', '5...4...5...4.4.', 0.16, { pan: 0.4 }], ['jin', '....4.......4...', 0.14]],      // a door opens: every two bars one more joins
      secs: [{ lv: 0.95, l: [['gtr', 1.1, { ring: 1 }], ['mbx', 0.5, { o: 12, from: 2 }], ['vil', 0.6, { from: 4 }], ['trp', 0.4, { from: 6 }]], g: 'arp', gv: 0.45, k: 0.6, b: ['gtr'], p: [['stH', 0.45, 0, 2], ['stL', 0.4, 0, 2], ['tbn', 0.3, -12, 4]] },
        { lv: 1.4, m: 'B', l: [['vil', 1, { th: 1 }], ['trp', 0.7], ['mnd', 0.5]], g: 'str', gv: 0.42, k: 1, b: ['gtr', 'tub'], p: [['stH', 0.55, 12], ['stL', 0.4], ['tbn', 0.35, -12]], x: 0.7, bell: 0.5 }] } },
    // no carpet: the Corsair notes from far away, a coughing engine, a string that is tightened, and holes
    dread: { sd: 0.25, need: ['tub', 'spc', 'chn', 'dk1', 'spv', 'spk'], sched: function (g, t, n, sd, L) {
      var q = n % 32, r = (n / 32 | 0) % 3;
      if (q === 0 || q === 2) big(L.hall, t, q ? 0.4 : 0.65);
      [0, 2, 4, 10].forEach(function (s, i) { if (q === s + 4) { var m = CORSAIR[i][0] + [0, -2, 1][r]; N(L.far, 'tub', m, t, [0.5, 0.5, 1.5, 1.6][i], 0.9, { pri: 3 }); N(L.far, 'tbn', m, t, [0.5, 0.5, 1.4, 1.5][i], 0.55, { pri: 2, lp: 700 }); } });
      if (q === 16 || q === 17 || q === 19) N(L.dry, 'put', 33, t, 0.4, 0.5);
      if (q >= 20 && q < 28) N(L.hall, 'spv', 74 + (q > 23 ? 1 : 0), t, 0.2, 0.1 + (q - 20) * 0.045, { pan: 0.4 });      // short bows, nearer and nearer – and then nothing
      if (q === 14) N(L.hall, 'spk', 69 - r, t, 1, 0.7, { pan: -0.5 }); if (q === 24 && r) P(L.far, 'chn', t, 0.5, { m: -4, pan: 0.6 });
    } },
    march: { sd: 60 / 104 / 4, need: ['dk1', 'dk2', 'snr', 'oil', 'tub', 'tbn', 'spc'], A: { beat: 4, kit: [['snr', '9..35.3.9.355.55', 0.3], ['oil', '9.......7.......', 0.45], ['spn', '....6.......6...', 0.2, { pan: 0.4 }]],
      secs: [{ m: 'C', l: [['tbn', 0.9], ['tub', 0.7]], k: 0.8, b: ['spc'], x: 0.8 }, { l: [['tbn', 0.85, { o: -12 }], ['trp', 0.6, { from: 4 }]], k: 1, b: ['spc', 'tub'], x: 1, p: [['stH', 0.4, 0, 4], ['stL', 0.4]] }] } },
    grief: { sd: 60 / 63 / 4, st: 'broken', need: ['gt3', 'gt2', 'gt4', 'hum', 'stH'], A: { beat: 4, kit: [], secs: [{ lv: 0.62, l: [['gtr', 1.2, { ring: 1 }]], b: ['gtr'], p: [['hum', 0.3, 0, 2, 'far'], ['stH', 0.22, 0, 4, 'far']] }, { lv: 0.7, l: [['acc', 0.65]], b: ['gtr'], p: [['stH', 0.35, 0], ['hum', 0.3, 0, 4, 'far']] }] } },
    home: { sd: 60 / 84 / 4, need: ['mbx', 'gt2', 'gt3', 'gt1', 'acc'], A: { beat: 4, kit: [['can', '....5.......5..3', 0.14, { m: 12, pan: 0.4 }], ['spk', '..3...3...3...3.', 0.1, { pan: -0.4 }]],
      secs: [{ lv: 0.85, l: [['gtr', 1.1, { ring: 1, d: 'dry' }], ['mbx', 0.5, { o: 12, from: 4 }]], g: 'arp', gv: 0.42, k: 0.8, b: ['gtr'] }, { m: 'B', l: [['acc', 0.7], ['whi', 0.4]], g: 'arp', gv: 0.48, k: 1, b: ['gtr'], p: [['hum', 0.35, 0]] }, { l: [['acc', 0.6, { th: 1 }], ['hum', 0.7], ['mbx', 0.5, { o: 12 }]], g: 'arp', gv: 0.5, k: 1, b: ['gtr'], p: [['stH', 0.35, 0]] }] } },
    mystery: { sd: 60 / 92 / 4, st: 'missing', need: ['mbx', 'spk', 'tik', 'tok', 'gt2'], A: { beat: 4, kit: [['spk', '......5......4..', 0.28, { m: -5, pan: 0.5 }], ['chn', '..............2.', 0.12, { pan: -0.6 }]], more: CLK,
      secs: [{ lv: 0.75, l: [['mbx', 1, { o: 12 }]], k: 0.7, tk: 0.3, b: ['gtr'] }, { l: [['gtr', 1, { o: -12, ring: 1 }]], k: 1, tk: 0.35, p: [['stH', 0.22, 12, 2, 'far']] }] } },
    chase: { sd: 60 / 138 / 3, need: ['md1', 'md2', 'tmb', 'spc', 'spv', 'oil', 'snr'], A: { beat: 3, swing: 1, kit: HK6, more: ARR.tempesta.more,
      secs: [{ l: [['mnd', 1.1]], g: 'str', gv: 0.35, k: 0.9, b: ['spc', 'put'], v: 0.5, x: 0.6 }, { m: 'B', l: [['trp', 0.6], ['mnd', 0.8]], k: 1.1, b: ['spc', 'put'], v: 0.6, x: 0.9, p: [['tbn', 0.35, -12]] }] } },
    triumph: { sd: 60 / 104 / 4, need: ['trp', 'vlM', 'vlF', 'cbl', 'tub', 'snr', 'pia'], A: { beat: 4, kit: [['snr', '9..35.3.9.355.55', 0.26], ['oil', '9.....5.8.......', 0.42], ['jin', '..6...6...6...6.', 0.24, { pan: 0.4 }], ['clp', '....8.......8...', 0.3]], fill: [['snr', '6789', 0.4]],
      secs: [{ lv: 1.4, l: [['trp', 0.8, { th: 1 }], ['vil', 0.95], ['mnd', 0.7, { o: 12, pan: -0.4 }]], g: 'str', gv: 0.45, k: 1, b: ['put', 'tub'], p: [['stH', 0.55, 12], ['stL', 0.4], ['tbn', 0.4, -12]], x: 1, bell: 0.6 }, { lv: 1.4, m: 'B', l: [['trp', 0.8, { th: 1 }], ['vil', 0.9], ['acc', 0.4]], g: 'str', gv: 0.45, k: 1, b: ['put', 'tub'], p: [['stH', 0.55, 12], ['tbn', 0.35, -12]], x: 1, bell: 0.6 }] } },
    comic: { sd: 60 / 116 / 4, need: ['bsn', 'tub', 'clp', 'can', 'md2', 'md1'], A: { beat: 4, oom: 1, kit: [['can', '..5...5...5...55', 0.2, { m: 7, pan: 0.4 }], ['clp', '....6.......6...', 0.16], ['spk', '..............7.', 0.24, { m: 7, pan: -0.5 }]],
      secs: [{ l: [['bsn', 1.15, { o: -12 }]], g: 'chop', gv: 0.4, k: 0.9, b: ['tub'] }, { m: 'B', l: [['whi', 0.7], ['bsn', 0.7, { o: -24 }]], g: 'chop', gv: 0.4, k: 1, b: ['tub'] }], more: function (g, t, q, bar, b, bt, beat, c, s, on) { if (b === 7 && on && bt === 3) P(g.calm.hall, 'bel', t, 0.2); } } },
    time: { sd: 60 / 100 / 4, st: 'missing', need: ['tik', 'tok', 'mbx', 'cbl', 'spc', 'stL'], A: { beat: 4, kit: [['spn', '......4.......4.', 0.16, { pan: 0.5 }]], more: CLK, secs: [{ l: [['mbx', 1.05, { o: 12 }]], k: 0.8, tk: 0.8, rev: 0.5, low: 0.6, b: ['spc'] }, { l: [['mbx', 0.9, { o: 12 }], ['stH', 0.5]], k: 1, tk: 0.8, rev: 0.5, low: 0.7, b: ['spc'], p: [['stL', 0.35]], x: 0.4 }] } }
  };
  MOODS.nonna = { sd: MOODS.home.sd, need: MOODS.home.need, A: MOODS.home.A }; MOODS.finale = { sd: MOODS.triumph.sd, st: 'all', need: MOODS.triumph.need, A: MOODS.triumph.A };          // her song: only in her own scenes, and once, very large, at the end
  Object.keys(MOODS).forEach(function (n) { var M = MOODS[n]; if (M.A) M.sched = function (g, t, step, sd) { arrange(g, t, step, sd, 0, M.A); }; });
  // ---------------------------------------------------------------- one-shots. fn(out, t, d, v, at): t = start, at = the picture cut; `pre` = seconds before the cut
  function flip(name) { var r = bank['~' + name], b = bank[name], c, i, n; if (r || !b) return r; n = b.length; r = ctx.createBuffer(b.numberOfChannels, n, b.sampleRate); for (c = 0; c < b.numberOfChannels; c++) { var s = b.getChannelData(c), d = r.getChannelData(c); for (i = 0; i < n; i++) d[i] = s[n - 1 - i]; } bank['~' + name] = r; return r; }
  function back(o, name, at, d, v, rate) {     // reversed sample that ends exactly at `at`
    var b = flip(name); if (!b) return; rate = rate || 1; var s = ctx.createBufferSource(), g = ctx.createGain(), off = Math.max(0, b.duration - d * rate), t = at - Math.min(d, b.duration / rate);
    s.buffer = b; s.playbackRate.value = rate; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.3); g.gain.setValueAtTime(v, at - 0.012); g.gain.linearRampToValueAtTime(0, at); s.connect(g); g.connect(o); s.start(t, off); s.stop(at + 0.01);
  }
  function subDrop(o, t, v, f1, f2, d) { var x = osc('sine', f1), g = ctx.createGain(); x.frequency.setValueAtTime(f1, t); x.frequency.exponentialRampToValueAtTime(f2, t + d * 0.7); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setTargetAtTime(0.0001, t + d * 0.25, d * 0.2); x.connect(g); g.connect(o); x.start(t); x.stop(t + d + 0.2); }
  // the rising tension before a cut: a wheel that spins faster and faster, wind, and a string being tightened. Stops dead on the cut
  function riser(dest, t, d, v, at) {
    var o = gain(1); o._mus = true; o.gain.setValueAtTime(1, Math.max(t, at - 0.008)); o.gain.linearRampToValueAtTime(0, at); o.connect(dest);
    var g = ctx.createGain(), n = noiseSource(1), bp = filt('bandpass', 260, 0.9), x = 0, i = 0;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * v, t + d * 0.4); g.gain.linearRampToValueAtTime(0.4 * v, at);
    bp.frequency.setValueAtTime(260, t); bp.frequency.exponentialRampToValueAtTime(3600, at); n.connect(bp); bp.connect(g); g.connect(o); n.start(t); n.stop(at + 0.02);
    [50, 57, 62].forEach(function (m, j) {           // the string: bowed, shorter and shorter strokes
      var s = osc('sawtooth', midiHz(m)), s2 = osc('sawtooth', midiHz(m) * 1.006), lp = filt('lowpass', 500, 1.2), sg = ctx.createGain(), tr = gain(0.62), l = osc('sine', 3), ld = gain(0.38);
      s.frequency.setValueAtTime(midiHz(m), t); s.frequency.exponentialRampToValueAtTime(midiHz(m + 12), at); s2.frequency.setValueAtTime(midiHz(m) * 1.006, t); s2.frequency.exponentialRampToValueAtTime(midiHz(m + 12) * 1.006, at);
      lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(4200, at); l.frequency.setValueAtTime(3, t); l.frequency.exponentialRampToValueAtTime(14, at); l.connect(ld); ld.connect(tr.gain);
      sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(0.03 * v, t + d * 0.4); sg.gain.linearRampToValueAtTime(0.17 * v, at); s.connect(lp); s2.connect(lp); lp.connect(tr); tr.connect(sg); sg.connect(o); [s, s2, l].forEach(function (y) { y.start(t); y.stop(at + 0.02); });
    });
    while (x < d - 0.03 && i++ < (LITE ? 60 : 130)) { var k = x / d; hitP(o, 'fwh', t + x, v * (0.1 + 0.4 * k * k), k * 5); if (k > 0.55 && i % 4 === 0) hitP(o, 'oil', t + x, v * (0.05 + 0.5 * (k - 0.55)), k * 5); x += 0.03 + 0.2 * Math.pow(1 - k, 2) * Math.min(1, d / 4); }
    back(o, 'pia', at, Math.min(d, 2.2), 0.5 * v); if (d > 3) back(o, 'cbl', at, Math.min(d * 0.7, 5), 0.4 * v);
  }
  // sample for a one-shot: no music voice budget. m = semitones, d = length, a = attack
  function hitP(o, name, t, v, m, d, a) {
    var b = bank[name]; if (!b) { if (/dk1|gat|oil/.test(name)) taikoRaw(o, t, v * 0.8); return; } var s = ctx.createBufferSource(), g = ctx.createGain(), rate = Math.pow(2, (m || 0) / 12), len = Math.min(d || 99, b.duration / rate);
    s.buffer = b; s.playbackRate.value = rate; g.gain.setValueAtTime(a ? 0.0001 : v, t); if (a) g.gain.linearRampToValueAtTime(v, t + a); if (d) { g.gain.setValueAtTime(v, t + Math.max(a || 0, len * 0.55)); g.gain.linearRampToValueAtTime(0.0001, t + len); } s.connect(g); g.connect(o); s.start(t); s.stop(t + len + 0.03);
  }
  // a piece of a melody as a one-shot. ins, bars, state, bpm as in {t, hit: 'theme', ins: 'whi', bar: 0, bars: 2}
  function quote(o, t, v, mel, p, ins, tr) { var beat = 60 / clamp(+p.bpm || 100, 40, 200), b0 = clamp(+p.bar | 0, 0, 7) * 4, end = b0 + clamp(+p.bars || 1, 0.5, 8) * 4; mel.forEach(function (e) { if (e.s >= b0 - 0.01 && e.s < end - 0.01) N(o, ins, e.m + tr, t + (e.s - b0) * beat, e.d * beat * 0.96, v, { pri: 9, ring: ins === 'gtr' || ins === 'cbl' }); }); }
  var HITS = {
    // names are older than the sounds: 'braam' is now the great bell, the workshop gate and the low band in one blow
    braam: { dur: 5, wet: 0.45, duck: [0.3, 1.6], fn: function (o, t, d, v, at, p) { var m = +p.m || 0; hitP(o, 'gat', t, 1.05 * v, -2); hitP(o, 'dk1', t, 0.95 * v, -2); hitP(o, 'cbl', t, 0.75 * v, m - 12); hitP(o, 'tub', t, 0.5 * v, m + 2); hitP(o, 'tbn', t, 0.8 * v, m, 0.9); hitP(o, 'chn', t + 0.22, 0.35 * v, -3); subDrop(o, t, 0.45 * v, 74, 36.7, 2); } },
    subdrop: { dur: 3, wet: 0.1, fn: function (o, t, d, v) { subDrop(o, t, 0.8 * v, 96, 27, d); for (var i = 0, x = 0; i < 9 && x < d; i++) { hitP(o, 'put', t + x, v * 0.7 * (1 - i / 11), -i * 1.6); x += 0.09 + i * 0.035; } } },      // the engine dies
    boom: { dur: 3.4, wet: 0.6, duck: [0.45, 0.9], fn: function (o, t, d, v) { hitP(o, 'dk1', t, 1.2 * v, -3); hitP(o, 'oil', t, 0.75 * v, -5); hitP(o, 'gat', t, 0.45 * v, -7); subDrop(o, t, 0.4 * v, 66, 33, 1.6); } },
    riser2: { pre: 2, wet: 0.12, tail: 0.6, fn: riser }, riser4: { pre: 4, wet: 0.12, tail: 0.6, fn: riser }, riser8: { pre: 8, wet: 0.12, tail: 0.6, fn: riser },
    reverse: { pre: 1.8, wet: 0.2, tail: 0.5, fn: function (o, t, d, v, at) { back(o, 'cbl', at, d, 0.8 * v, 1.2); back(o, 'chn', at, Math.min(d, 1.2), 0.45 * v); back(o, 'pia', at, d, 0.4 * v); } },
    choirshout: { dur: 1.6, wet: 0.6, duck: [0.55, 0.6], fn: function (o, t, d, v) { hitP(o, 'hey', t, 1.05 * v); hitP(o, 'hey', t + 0.02, 0.5 * v, 3); hitP(o, 'clp', t, 0.6 * v); hitP(o, 'oil', t, 0.6 * v); } },
    whisper: { dur: 3, wet: 0.5, fn: function (o, t, d, v) { [0, 0.35, 0.8].forEach(function (x, i) { hitP(o, 'hum', t + x, 0.32 * v, [5, 8, 4][i], 1.5, 0.4); }); } },      // the village murmurs behind the shutters
    warhorn: { dur: 3, wet: 0.7, duck: [0.6, 1.9], fn: function (o, t, d, v) { [0, 0.22, 0.44].forEach(function (x, i) { var len = i === 2 ? 1.6 : 0.2; hitP(o, 'tbn', t + x, 0.9 * v, [-12, -9, -6][i], len); hitP(o, 'tub', t + x, 0.6 * v, [2, 5, 8][i], len); hitP(o, i === 2 ? 'sht' : 'oil', t + x, 0.4 * v); }); hitP(o, 'tbn', t + 2.05, 0.8 * v, -7, 1.2); hitP(o, 'tub', t + 2.05, 0.6 * v, 7, 1.2); } },      // the Corsairs are here
    drumroll: { dur: 2.2, wet: 0.35, fn: function (o, t, d, v) { for (var i = 0, x = 0; x < d; i++) { var k = x / d; hitP(o, 'snr', t + x, v * (0.1 + 0.6 * k * k), (i % 3) * 0.3); if (i % 4 === 0) hitP(o, 'oil', t + x, v * (0.15 + 0.5 * k)); x += 0.085 - 0.04 * k; } } },
    metal: { dur: 3, wet: 0.5, fn: function (o, t, d, v) { hitP(o, 'chn', t, 0.9 * v, -3); hitP(o, 'chn', t + 0.3, 0.5 * v, -8); hitP(o, 'sht', t + 0.06, 0.75 * v, -4); hitP(o, 'spn', t + 0.5, 0.35 * v, -3); } },
    heartbeat: { dur: 0.9, wet: 0.12, fn: function (o, t, d, v) { hitP(o, 'dk1', t, 0.85 * v, -2, 0.5); hitP(o, 'dk1', t + 0.27, 0.55 * v, -4, 0.5); } },
    windgust: { dur: 5, wet: 0.2, fn: function (o, t, d, v) { hitP(o, 'wnd', t, 1.5 * v, 2, d, d * 0.38); } },
    // the title: gate, bell, and the whole village holds the first notes of the song in D major
    title: { dur: 7, wet: 0.7, duck: [0.2, 5], fn: function (o, t, d, v) { hitP(o, 'gat', t, 0.8 * v, -2); hitP(o, 'dk1', t, 1 * v, -2); hitP(o, 'pia', t, 0.6 * v); hitP(o, 'cbl', t, 0.8 * v, -12); subDrop(o, t, 0.35 * v, 70, 36.7, 2.4); [['stL', 0, 0.8], ['stH', 0, 0.45], ['stH', 4, 0.35], ['stH', 7, 0.35]].forEach(function (n) { hitP(o, n[0], t, n[2] * v, n[1], Math.min(d, 6), 0.15); });
      [[62, 0, 0.3], [69, 0.3, 0.6], [69, 0.9, 0.3], [71, 1.2, 0.3], [69, 1.5, 0.3], [74, 1.8, 3]].forEach(function (n) { hitP(o, 'trp', t + n[1], 0.62 * v, n[0] - 67, n[2]); hitP(o, 'vlF', t + n[1], 0.62 * v, n[0] - 66, n[2]); hitP(o, 'vlM', t + n[1], 0.55 * v, n[0] - 65, n[2]); hitP(o, 'tbn', t + n[1], 0.45 * v, n[0] - 62, n[2]); }); hitP(o, 'cbl', t + 1.8, 0.55 * v, 0); hitP(o, 'dk1', t + 1.8, 0.9 * v); hitP(o, 'pia', t + 1.8, 0.4 * v); hitP(o, 'pet', t + 2.6, 0.3 * v); } },
    cut: { pre: 0.16, wet: 0.15, tail: 0.5, fn: function (o, t, d, v, at) { for (var i = 0; i < 5; i++) hitP(o, 'fwh', t + d * i / 5, v * (0.16 + 0.07 * i), i); hitP(o, 'tok', at, 0.3 * v, -5); noise({ t: t, d: d + 0.2, a: d, v: 0.07 * v, type: 'bandpass', f: 500, f2: 1500, slide: d, Q: 0.8, dest: o }); } },
    smash: { dur: 2, raw: 1, fn: function (o, t, d, v, at) { cutAll(at, 0.003, d); } },
    choir: { dur: 5, wet: 0.7, duck: [0.5, 3.5], fn: function (o, t, d, v) { [-7, 0, 5, 9].forEach(function (m, i) { hitP(o, 'hum', t + i * 0.06, 0.6 * v, m, Math.min(d, 5), 0.5); }); } },      // the village hums a warm chord
    drone: { dur: 6, wet: 0.3, duck: [0.45, 4], fn: function (o, t, d, v) { for (var x = 0, i = 0; x < Math.min(d, 20); i++) { hitP(o, 'put', t + x, v * (i % 4 ? 0.4 : 0.6) * Math.min(1, 0.3 + x) * Math.min(1, (d - x) / 1.5), -3 + (i % 7 === 5 ? 1 : 0)); x += i % 7 === 5 ? 0.27 : 0.19; } } },      // an old engine idles in the dark
    tick: { dur: 0.3, wet: 0.4, fn: function (o, t, d, v) { hitP(o, 'tik', t, 0.5 * v); } },
    silence: { dur: 0.9, raw: 1, fn: function (o, t, d, v, at) { cutAll(at, 0.05, d); } },
    // single things of our world
    bell: { dur: 6, wet: 0.7, fn: function (o, t, d, v, at, p) { hitP(o, 'cbl', t, 0.8 * v, +p.m || 0); } },
    gate: { dur: 3, wet: 0.4, duck: [0.5, 0.7], fn: function (o, t, d, v) { hitP(o, 'gat', t, 1.1 * v); } },
    chain: { dur: 1.4, wet: 0.3, fn: function (o, t, d, v) { hitP(o, 'chn', t, 0.8 * v); } },
    petard: { dur: 3, wet: 0.7, fn: function (o, t, d, v) { hitP(o, 'pet', t, 0.7 * v); } },
    bikebell: { dur: 1.4, wet: 0.2, fn: function (o, t, d, v) { hitP(o, 'bel', t, 0.35 * v); } },
    kickstart: { dur: 1.6, wet: 0.15, fn: function (o, t, d, v) { hitP(o, 'kik', t, 0.8 * v); } },
    claps: { dur: 2, wet: 0.4, fn: function (o, t, d, v) { for (var i = 0; i < 9; i++) hitP(o, 'clp', t + i * 0.13 + Math.random() * 0.05, v * (0.3 + Math.random() * 0.3), Math.random() * 4 - 2); } },
    // quotes: {ins, bars, state, bpm}
    theme: { dur: 6, wet: 0.35, fn: function (o, t, d, v, at, p) { var ins = LV[p.ins] ? p.ins : 'gtr'; quote(o, t, v, MEL[themeState(p.state) || 'whole'], p, ins, /whi|mbx/.test(ins) ? 12 : 0); } },
    corsairs: { dur: 4, wet: 0.4, fn: function (o, t, d, v, at, p) { quote(o, t, v, MEL.C, p, LV[p.ins] ? p.ins : 'tbn', 0); quote(o, t, 0.6 * v, MEL.C, p, 'tub', 0); } },
    clock: { dur: 4, wet: 0.2, fn: function (o, t, d, v, at, p) { var b = 60 / clamp(+p.bpm || 108, 40, 200), rec = film_.buf['h_tick-hit']; if (rec) { for (var j = 0; j * b < d; j++) if (CLOCK[j % 4]) filmShot('tick', o, t + j * b, 0.8 * v, j % 2 ? -4 : 0); return; } for (var i = 0; i * b < d; i++) if (CLOCK[i % 4]) hitP(o, i % 2 ? 'tok' : 'tik', t + i * b, 0.45 * v); } }
  };
  var REAL = ['chn', 'gat', 'pet', 'bel', 'kik', 'clp', 'wnd', 'tik', 'tok', 'gt3', 'gt2'];          // sounds of real things (chain, gate, petard ...), only when a scene asks for them
  // the old cue names play the matching hit (duration optional)
  var CUE_HIT = { drone: 'drone', swell: 'riser4', hit: 'boom', silence: 'silence', choir: 'choir', wind: 'windgust', title: 'title', tick: 'tick' };
  function cue(name, o) {
    if (!running() || !musicSetting()) return false;
    if (name === 'stop') { cueFade(0.2); music_.duckUntil = 0; return true; }
    var h = CUE_HIT[name] || (HITS[name] && name); if (!h) return false;
    o = typeof o === 'number' ? { dur: o } : (o || {});
    return fireHit(h, ctx.currentTime + (HITS[h].pre || 0) + 0.012, o.v, o);
  }

  function tick() {
    if (!ctx) return;
    try {
      if (nowMs() - engine.lastUpdate > 250) { engineFadeOut(0.05); windFadeOut(0.05); ambience(null, 0.05); }
      musicTick();
    } catch (e) { }
  }

  // the notes as plain data for everybody who wants to quote them (never invent another tune)
  var MOTIFS = { theme: { bpm: 100, key: 'D', mode: 'minor', endsIn: 'D major', bars: 8, notes: TUNE_A }, answer: { bpm: 100, key: 'D', mode: 'minor', bars: 8, notes: TUNE_B }, corsair: { bpm: 100, notes: [[36, 1], [37, 0.5], [43, 2.5]] }, clock: { bpm: 108, pattern: CLOCK } };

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
    // five rides, chosen by the game (trackOf: which level gets which), a ~12 s taste for tests, cutscene cues
    SOUNDTRACKS: SOUNDTRACKS,
    get soundtrack() { return track_.id || 'deserto'; }, trackOf: function (d) { return trackOf(typeof d === 'string' ? levelDef(d) : d); },
    preview: function (id) { try { return preview(id); } catch (e) { return false; } },
    get previewing() { return music_.preview && ctx && ctx.currentTime < music_.preview.until ? music_.preview.id : null; },
    cue: function (name, opts) { try { return cue(name, opts); } catch (e) { return false; } },
    // the tune and the story: notes as data, state of the tune for the next ride, answers on the beat, the running beat, inner sound
    motifs: MOTIFS,
    musicState: function (o) { try { return musicState(o); } catch (e) { return false; } },
    react: function (kind) { try { return react(kind); } catch (e) { return false; } },
    beat: function () { try { return beatInfo(); } catch (e) { return null; } },
    // extra volume of ride and boss music: 0..1 within sec, stays until (1, sec). o.max = seconds of riding until it opens by itself (12, at most 40);
    // o.go with level 1: the music comes back at once with the first beat of its large part
    musicHold: function (level, sec, o) { try { return musicHold(level, sec, o); } catch (e) { return false; } },
    muffle: function (k, sec) { try { return muffle(k, sec); } catch (e) { return false; } },
    // resolves when all instruments are rendered (tests, demo renderer)
    bankReady: function (cb) { if (!OAC || !ctx) { cb(false); return; } bankDone.push(cb); wantSamples(BANK_ALL); },
    get film() { return { can: filmCan(), loaded: Object.keys(film_.buf), loading: film_.busy + film_.q.length, failed: film_.bad, ride: music_.gen && music_.gen.film ? music_.gen.id : null, scene: score_.gen && score_.gen.film ? score_.gen.id : null, pos: music_.gen && music_.gen.film ? filmPos(music_.gen) : null, hold: ctx ? holdNow(ctx.currentTime) : 1, scenePos: score_.gen && score_.gen.film ? filmPos(score_.gen) : null, mood: music_.mood || null, lag: film_.lag, buf: film_.buf }; },
    get bank() { return Object.keys(bank).filter(function (n) { return bank[n]; }); },
    cueNames: function () { return Object.keys(CUE_HIT).concat('stop'); },
    // cinematic score for cutscenes (see the block above); every call is safe before the first gesture
    score: { start: safe(score.start), theme: safe(score.theme), to: safe(score.to), hit: safe(score.hit), plan: safe(score.plan), sync: safe(score.sync), pause: safe(score.pause), cancel: safe(score.cancel), stop: safe(score.stop), big: score.big, need: safe(score.need),
      moods: function () { return Object.keys(MOODS).concat('silence'); }, hits: function () { return Object.keys(HITS); }, lead: function (kind) { return HITS[kind] && HITS[kind].pre || 0; },
      get on() { return score_.on; }, get mood() { return score_.mood; } },
    get ready() { return running(); },
    // the three sliders: volume('music' | 'sound' | 'voice') → 0..1 (0 = muted); setVolume(k, 0..1 | true | false) sets it at once (smooth), the caller saves
    volume: function (k) { return VOL[k] ? volOf(k) : 1; }, volumeSet: function (k) { return VOL[k] ? volRaw(k) : 1; }, setVolume: function (k, v) { try { return setVolume(k, v); } catch (e) { return volOf(k); } },
    // for recorded lines: past the master (the speech ducking does not touch it), behind the Voci slider; null before the first gesture
    voiceTest: function () { try { return voiceTest(); } catch (e) { return false; } },
    voiceBus: function () { return ctx && voiceBus ? { ctx: ctx, out: voiceBus } : null; },
    // for other sound modules: 'ambience' → {ctx, out (ducked with speech, quiz and the hype clip), reverbSend}; null before the first gesture
    bus: function (name) {
      if (!ctx) return null;
      if (name === 'ambience') return { ctx: ctx, out: ambBus, reverbSend: caveIn, noise: noiseBuf, lite: LITE };
      if (name === 'bike') return { ctx: ctx, out: bikeBus, reverbSend: caveIn, noise: noiseBuf, lite: LITE };          // js/bike-sound.js
      if (name === 'story') return { ctx: ctx, out: storyBus, reverbSend: hallSfx, noise: noiseBuf, lite: LITE };
      if (name === 'voice') return { ctx: ctx, out: voiceBus };
      if (name === 'sfx') return { ctx: ctx, out: sfxBus, reverbSend: hallSfx, noise: noiseBuf, lite: LITE };
      return null;
    },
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
