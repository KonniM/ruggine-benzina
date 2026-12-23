/* voice.js — RB.voice: the recorded voices of the story. The game only plays files made beforehand (voice-src/record.js):
   audio/voice/<lang>/<key>.m4a, listed with their length in js/voice-index.js. No file for a line → the browser voice, as before.
   - It is a second engine INSIDE RB.italian.speak(text, rate, {who, ep, cast, …}): priorities, hold, stop and "onend exactly once" are the ones of
     italian.js. A line without `who` (quizzes, word cards, rules) never comes here and keeps the neutral voice.
   - key = hash(language | speaker | clean text): a changed text makes only its own recording useless. voice-src loads this very file in node,
     so the tools and the game cannot disagree about speakers and keys.
   - Plain IIFE, no DOM at load time. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  var DIR = 'audio/voice/', EXT = '.m4a', KEEP = 14, WAIT = 1500;     // decoded lines kept in memory; ms a line waits for its file

  // =================================================================== who speaks
  // names of the figures in the films, scenes and quests → one speaker id (the cast list voice-src/cast.json has exactly these)
  var ALIAS = {
    gr: 'guze', gt: 'guze', v_guze: 'guze', nr: 'nonna', v_nonna: 'nonna', mr: 'mila', ganN: 'gan', ar: 'ammiraglio', pr: 'pescatore', pesc: 'pescatore',
    capitano: 'corsaro_grande', tiratore: 'corsaro', guardia: 'corsaro2', doppio: 'rider', rita: 'pescivendola', professore: 'wistin', toni: 'cameriere', marju: 'faro',
    boss_pescatore: 'pescatore', boss_rottame: 'rottame', boss_cavaliere: 'cavaliere', boss_tempesta: 'strega', boss_gigante: 'gigante', boss_corsaro: 'corsaro_grande',
    boss_treno: 'treno', boss_elefante: 'elefante', boss_regina: 'regina', boss_gabbiere: 'gabbiere', boss_gladiatori: 'gladiatori', boss_ammiraglio: 'ammiraglio',
    boss_basilisco: 'basilisco', boss_nonna3000: 'n3000', boss_orologiaio: 'orologiaio', boss_aaron: 'aaron', boss_francesco: 'francesco'
  };
  // the same id means somebody else in these places (the false Mila under the earth speaks with Mila's voice)
  var HERE = {
    'aula_francesco:custode': 'bidella', 'birgu_1565:madre': 'madre_birgu', 'lascaris:voce': 'mila', 'catacombe_rabat:voce': 'mila', 'sala_oracolo:voce': 'mila',
    'sant_elmo_1565:radio': 'guze', 'autostrada_magnetica:radio': 'strada', 'quest:voce': 'eco'
  };
  function who(id, ep) {
    ep = String(ep || ''); if (!id) return 'narr';
    if (id === 'boss') id = ep.replace(/_(intro|defeat)$/, '');
    return HERE[ep + ':' + id] || (/^quest_/.test(ep) && HERE['quest:' + id]) || ALIAS[id] || id;
  }
  function clean(s) { return String(s == null ? '' : s).replace(/\*/g, '').replace(/\s+/g, ' ').trim(); }
  // 53 bits (cyrb53), 11 characters
  function key(lang, speaker, text) {
    var s = lang + '|' + speaker + '|' + clean(text), a = 0xdeadbeef, b = 0x41c6ce57, i, c;
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return ('0000000000' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)).slice(-11);
  }

  // =================================================================== files
  var store = {}, order = [], bad = {}, fails = 0, offTill = 0, live = null, stats = { played: 0, late: 0, failed: 0, loads: 0 };
  function now() { return Date.now(); }
  function index(lang) { return (RB.voiceIndex && RB.voiceIndex[lang]) || null; }
  function bus() { var A = RB.audio, b; try { if (!A || !A.ready) return null; b = A.voiceBus ? A.voiceBus() : (A.bus ? A.bus('voice') : null); return b && b.ctx && b.out ? b : null; } catch (e) { return null; } }
  function muted() { try { var A = RB.audio; return !!(A && A.volume) && +A.volume('voice') === 0; } catch (e) { return false; } }
  function usable() { var s = RB.save && RB.save.settings; return !(s && s.tts === false) && !muted() && typeof root.fetch === 'function' && now() >= offTill && !!bus(); }
  // the recording of a line or null. o: {who, ep}; only a line that names a speaker (null = the narrator) can have one
  function find(text, lang, o) {
    if (!o || o.who === undefined) return null; var ix = index(lang), k, d; if (!ix) return null;
    k = key(lang, who(o.who, o.ep), text); d = ix[k]; if (!(d > 0) || bad[lang + k] || !usable()) return null;
    return { id: lang + '/' + k, bad: lang + k, dur: d, url: DIR + lang + '/' + k + EXT + '?d=' + Math.round(d * 100) };      // a new recording has another length: no old file out of the cache
  }
  function length(text, lang, o) { var c = find(text, lang, o); return c ? c.dur : 0; }
  function decode(ctx, ab) { return new Promise(function (res, rej) { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); }      // old Safari: callbacks only
  function load(c) {
    var e = store[c.id], b; if (e) { order.splice(order.indexOf(c.id), 1); order.push(c.id); return e; }
    b = bus(); if (!b) return null; e = store[c.id] = { buf: null, err: false, cb: [] }; order.push(c.id); stats.loads++;
    while (order.length > KEEP) delete store[order.shift()];
    function done(buf, gone) {
      if (buf) { e.buf = buf; fails = 0; } else {
        e.err = true; stats.failed++; if (store[c.id] === e) { delete store[c.id]; order.splice(order.indexOf(c.id), 1); }
        if (gone) bad[c.bad] = 1; else if (++fails >= 3) { fails = 0; offTill = now() + 60000; }      // no net: the browser speaks for a minute
      }
      e.cb.splice(0).forEach(function (f) { f(); });
    }
    try {
      root.fetch(c.url).then(function (r) { if (!r.ok) { done(null, r.status === 404 || r.status === 410); return null; } return r.arrayBuffer().then(function (ab) { return decode(b.ctx, ab).then(function (x) { done(x); }, function () { done(null, true); }); }); }).then(null, function () { if (!e.buf && !e.err) done(null); });
    } catch (x) { done(null); }
    return e;
  }
  // loads the next lines before they are needed. list: [{who, text}], at most `n` (3) that have a recording
  function ahead(list, lang, ep, n) {
    var i, c, k = 0, first = null; n = n || 3; if (!index(lang) || !usable()) return null;
    for (i = 0; i < list.length && k < n; i++) { if (!list[i] || !list[i].text) continue; c = find(list[i].text, lang, { who: list[i].who || null, ep: ep }); if (!c) continue; k++; c = load(c); if (!first) first = c; }
    if (!first || first.buf || first.err || typeof Promise === 'undefined') return null;
    return new Promise(function (res) { first.cb.push(res); });
  }

  // =================================================================== playing (only italian.js calls this)
  // h: {start, end, fail}: exactly one of end / fail comes, none after stop(). → stop(); stop.pause(true/false) holds the line where it is and goes on later
  function play(c, h) {
    var over = false, paused = false, begun = false, pos = 0, src = null, t = null, g = null, b, e = load(c);
    function finish(f) { if (over) return; over = true; clearTimeout(t); if (live === me) live = null; if (f) f(); }
    function fail() { finish(h.fail); }
    function go() {
      if (over || paused) return; if (!e || !e.buf) { fail(); return; }
      b = bus(); if (!b) { fail(); return; }
      try {
        src = b.ctx.createBufferSource(); g = b.ctx.createGain(); src.buffer = e.buf; src.connect(g); g.connect(b.out);
        src.onended = function () { finish(h.end); }; src.start(0, pos);
      } catch (x) { src = null; fail(); return; }
      clearTimeout(t); me.t0 = b.ctx.currentTime - pos; watch(); if (begun) return; begun = true; stats.played++; if (h.start) h.start();
    }
    // some devices never say "ended"; a sleeping audio clock (tab in the background) does not count as the end
    function watch() { t = setTimeout(function () { if (over) return; var q = b.ctx; if (q.state === 'closed' || q.currentTime - me.t0 > c.dur + 1.5) finish(h.end); else watch(); }, 500); }
    function late() { t = setTimeout(function () { if (!src) fail(); }, WAIT); }
    function stop() { if (over) return; finish(null); silence(); }
    stop.pause = function (on) {
      if (over || !on && !paused) return false; if (on && paused) return true; paused = !!on; clearTimeout(t);
      if (on) { if (src) { pos = Math.max(0, Math.min(b.ctx.currentTime - me.t0, c.dur)); silence(); } } else if (e && e.buf) go(); else if (!e || e.err) t = setTimeout(fail, 0); else late();
      return true;
    };
    function silence() {
      if (!src) return; var s = src; src = null; s.onended = null;
      try { var q = b.ctx.currentTime; g.gain.setValueAtTime(1, q); g.gain.linearRampToValueAtTime(0, q + 0.03); s.stop(q + 0.04); } catch (x) { try { s.stop(); } catch (y) { /* never started */ } }
    }
    var me = live = { id: c.id, t0: 0 };
    if (!e) { setTimeout(fail, 0); return stop; }
    if (e.buf || e.err) { if (e.buf) go(); else setTimeout(fail, 0); return stop; }
    stats.late++; e.cb.push(go); late(); return stop;
  }

  RB.voice = {
    who: who, key: key, clean: clean, find: find, length: length, ahead: ahead, play: play,
    // the ordinary way in: a line of a figure, with everything speak() can do. Without a recording the browser speaks it
    say: function (text, o) { o = o || {}; var q = {}, k; for (k in o) q[k] = o[k]; if (q.who === undefined) q.who = null; return !!(RB.italian && RB.italian.speak) && RB.italian.speak(text, o.rate || 0.95, q); },
    // a recording is on its way or speaking now (the browser voice does not count)
    get busy() { return !!live; },
    has: function (text, lang, o) { var ix = index(lang); return !!(ix && ix[key(lang, who(o && o.who, o && o.ep), text)]); },
    get stats() { return { played: stats.played, late: stats.late, failed: stats.failed, loads: stats.loads, kept: order.length, off: now() < offTill }; },
    _reset: function () { store = {}; order = []; bad = {}; fails = 0; offTill = 0; live = null; stats = { played: 0, late: 0, failed: 0, loads: 0 }; }
  };
})();
