/* cinema.js — RB.cinema: the cinema in Valletta (foyer, counter with a small ordering lesson, programme, hall), and
   RB.film: all story scenes as ONE film without gaps (order, joins, player).
   - Plain IIFE, no DOM at load time. RB.film.list({all:true}) and RB.film.joins() work in plain node.
   - The scenes are drawn by their own engines (RB.story.film, RB.storyLevels.film) into one 16:9 canvas; this file owns the
     loop, the last picture that stands until the next scene has drawn its first one, the 0.4 s blend, the constant bars
     and the subtitles. An engine without film(): its normal replay overlay is used, scene after scene.
   - Save: save.cinema = {visits, snack, pos:{scene,t}, seenEnd} (normalized in core.js) + subs (0 big, 1 small, 2 off), noHelp.
   - Watching is always free. A snack gives one small help on the next ride (RB.cinema.tick, called by core). */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var RB = root.RB = root.RB || {};
  var HAS_DOM = typeof document !== 'undefined' && !!document.createElement;
  var TAU = Math.PI * 2;

  // ------------------------------------------------------------------ helpers
  function L3(it, de, es) { return { it: it, de: de, es: es }; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mark(s) { return esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>'); }
  function log(e) { if (root.console && root.console.error) root.console.error('[cinema]', e); }
  function settings() { return (RB.save && RB.save.settings) || {}; }
  function lang() { var l = settings().learn; return l === 'de' || l === 'es' ? l : 'it'; }
  function hlang() { return lang() === 'de' ? 'it' : 'de'; }
  function pickL(o) { return o && o.L ? (o.L[lang()] || o.L.it) : o; }
  function M(o) { o = pickL(o); return o == null ? '' : (typeof o !== 'object' ? String(o) : (o[lang()] || o.it || '')); }
  function H(o) { o = pickL(o); return o == null || typeof o !== 'object' ? '' : (o[hlang()] || ''); }
  function helpShown() { return settings().german !== 'hide'; }
  function pair(o) { var m = M(o), h = H(o); return '<b>' + mark(m) + '</b>' + (h && h !== m && helpShown() ? '<small>' + mark(h) + '</small>' : ''); }
  function sfx(n, o) { try { if (RB.audio && RB.audio.sfx) RB.audio.sfx(n, o); } catch (e) { } }
  // v: {id, ep} of a scene line (it may have a recording, js/voice.js); without v the neutral voice
  function say(text, v) { try { if (settings().tts !== false && RB.italian && RB.italian.speak) RB.italian.speak(String(text).replace(/\*/g, ''), 0.95, { lang: lang(), prio: 1, who: v ? v.id : undefined, ep: v ? v.ep : undefined }); } catch (e) { } }
  function hush() { try { if (RB.italian && RB.italian.stopSpeak) RB.italian.stopSpeak(); } catch (e) { } }
  function sound(fn, a, b, c) { try { var s = RB.soundStory; if (s && s[fn]) s[fn](a, b, c); } catch (e) { log(e); } }
  function score(fn, a, b) { try { var s = RB.audio && RB.audio.score; if (s && s[fn]) s[fn](a, b); } catch (e) { log(e); } }
  function calm() { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function persist() { try { if (RB.store && RB.store.save) RB.store.save(); } catch (e) { } }
  function sv() { var s = RB.save || (RB.save = {}); if (!s.cinema || typeof s.cinema !== 'object') s.cinema = { visits: 0, snack: null, pos: null, seenEnd: false }; return s.cinema; }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function mmss(t) { t = Math.max(0, Math.round(t)); var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + s).slice(-2); }

  // =================================================================== THE FILM: which scenes, in which order
  var AFTER = { grand_harbour: ['ending', 'crollo'], ruggine_madre: ['finale2', 'eruzione'], cuore_arca: ['finale3', 'frattura'], cuore_tempo: ['finale4'] };
  var ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  function scenes() { return (RB.story && RB.story.scenes) || {}; }
  function chapters() { var l = RB.levels || {}; return [].concat(l.chapters || [], l.chapters2 || [], l.chapters3 || [], l.chapters4 || []); }
  function episodeOf(id) {
    var e = RB.storyEpisodes && RB.storyEpisodes[id], i;
    if (Array.isArray(e)) {
      for (i = 0; i < e.length; i++) { try { if (!e[i]['if'] || (RB.storyLevels && RB.storyLevels.test && RB.storyLevels.test(e[i]['if']))) return e[i]; } catch (x) { } }
      return e[e.length - 1];
    }
    return e || null;
  }
  var SKIP = { words: 1, rule: 1, check: 1, facts: 1 };
  function filmShots(id, kind) {
    var d = kind === 'episode' || kind === 'bonus' ? episodeOf(id) : scenes()[id];
    return d && d.shots ? d.shots.filter(function (q) { return !SKIP[q.type]; }) : [];
  }
  function guess(id, kind) {                                // length in seconds if the engine does not tell
    return filmShots(id, kind).reduce(function (a, q) { var n = q.line ? String(M(q.line)).length : 0; return a + Math.max(num(q.d, 2.6), n ? 1.4 + n / 14 : 0) + (q.react ? 0.9 : 0); }, 0);
  }
  function engineOf(kind) { return kind === 'episode' || kind === 'bonus' ? RB.storyLevels : (kind === 'quest' ? RB.quests : RB.story); }
  function durOf(id, kind) {
    var E = engineOf(kind), v = 0;
    try { if (E && E.filmSeconds) v = num(E.filmSeconds(id), 0); if (!(v > 0) && kind !== 'episode' && kind !== 'bonus' && RB.story && RB.story.sceneDur) v = num(RB.story.sceneDur(id), 0); } catch (e) { }
    return v > 0 ? v : (guess(id, kind) || 30);
  }
  function seen(id, kind) {
    var s = RB.save || {};
    if (RB.openAll) return !!(kind === 'episode' || kind === 'bonus' ? episodeOf(id) : (kind === 'quest' || scenes()[id]));
    if (kind === 'episode' || kind === 'bonus') return !!(s.episodes && s.episodes[id]) && !!episodeOf(id);
    if (kind === 'quest') return !!(s.quests && s.quests.done && s.quests.done[id]);
    return !!(scenes()[id] && ((s.story && s.story.seen && s.story.seen[id]) || (RB.story && RB.story.allUnlocked)));
  }
  // {all:true}: every scene, whatever the save says · {side:false}: only the main chain
  function list(o) {
    o = o || {};
    var out = [], used = {}, S = scenes(), Lv = RB.levels || {}, chs = chapters(), side = o.side !== false, k;
    var ext = {};                                           // side stories and bonus scenes by the level they follow
    var add = function (id, kind, ch, title, sub) {
      if (used[kind + id]) return; used[kind + id] = 1;
      if (kind !== 'episode' && kind !== 'bonus' && kind !== 'quest' && !S[id]) return;
      if (!side && kind !== 'episode' && kind !== 'scene') return;
      var un = seen(id, kind); if (!o.all && !un) return;
      out.push({ id: id, kind: kind, main: kind === 'episode' || kind === 'scene', chapter: ch, world: Math.ceil(ch / 3), title: title || (S[id] && S[id].title) || L3(id, id, id), sub: sub || null, dur: durOf(id, kind), unlocked: un });
    };
    ((RB.storySide && RB.storySide.list) || []).forEach(function (q) { (ext[q.after] = ext[q.after] || []).push(q); });
    var tail = function (lv, ch) {                          // what belongs to a level besides the main chain
      (ext[lv] || []).forEach(function (q) { add(q.id, 'side', ch, q.title); });
      (Lv.bonus || []).forEach(function (b) {
        if (b.unlockAfter !== lv) return;
        var ep = episodeOf(b.id), bt = b.boss && b.boss.type;
        if (b.id === 'gzira') { add('cafe_intro', 'side', ch); }
        if (ep) add(b.id, 'bonus', ch, ep.title, b.name);
        if (b.id === 'gzira') { add('cafe_arrive', 'side', ch); }
        if (bt) { add(bt + '_intro', 'side', ch); add(bt + '_defeat', 'side', ch); }
        (ext[b.id] || []).forEach(function (q) { add(q.id, 'side', ch, q.title); });
      });
    };
    add('prologue', 'scene', 1);
    chs.forEach(function (c) {
      var n = c.n; add('ch' + n, 'scene', n);
      (c.levels || []).forEach(function (id) {
        var d = Lv.get ? Lv.get(id) : null, ep = episodeOf(id), b = d && d.boss && d.boss.type;
        add(id, 'episode', n, ep && ep.title ? ep.title : (d && d.name), d && d.name);
        if (b) { add(b + '_intro', 'scene', n); add(b + '_defeat', 'scene', n); }
        (AFTER[id] || []).forEach(function (q) { add(q, 'scene', n); });
        tail(id, n);
      });
    });
    if (side && RB.quests && RB.quests.film && !o.film) (RB.quests.list || []).forEach(function (q) { add(q.id, 'quest', num(q.chapter, Math.max(1, (q.world || 1) * 3 - 2)), q.title); });
    if (side && !o.film) for (k in { sahur_ultra: 1, punished: 1 }) add(k, 'extra', 0);
    return out;
  }
  // ---- joins: the last picture of a scene is the first picture of the next (fields: JOINS.md)
  function edge(id, kind, last) {
    var d = kind === 'episode' ? episodeOf(id) : scenes()[id]; if (!d) return null;
    var key = last ? 'out' : 'in'; if (d[key]) return d[key];
    var q = filmShots(id, kind).filter(function (x) { return !x['if']; }); if (!q.length) return null;
    q = q[last ? q.length - 1 : 0];
    if (last && !q.out && q.options) { var t = (q.options[0] && q.options[0].then) || []; q = t[t.length - 1] || q; }
    return q[key] || null;
  }
  // link names the common form (a plate may become a clock: both are a disc); without it the drawn things must be of one family
  var FAMILY = ['disc plate clock moon sun coin spot gear wheel pot rope phone shell cup compass button lantern', 'box suitcase window crate ticket flag letter', 'dot spot candle lantern lamp', 'ring key', 'bar slit stream', 'line horizon', 'arch door', 'hook anchor', 'face professore strega nonna'].map(function (q) { return ' ' + q + ' '; });
  function thing(e) { return e.link || e.shape || e.prop || e.who || null; }
  function same(a, b) { return !!a && !!b && (a === b || FAMILY.some(function (q) { return q.indexOf(' ' + a + ' ') >= 0 && q.indexOf(' ' + b + ' ') >= 0; })); }
  function looksAt(e) { var q = e.sees; return (q && typeof q === 'object' ? thing(q) : q) || thing(e); }      // kind look: what the one in A looks at
  function near(a, b) { return typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 0.0401; }
  // ---- the join over the ride (w4/CINEMATIC.md): the last picture is wide and the rider goes to the right towards the goal, the next film opens wide.
  // Three forms: ride = he comes in from the left there · arrive = the boss he rode to stands there · far = hard cut from a close picture to the wide one in which he comes in from the left
  var SKY = / islands ark /, CAVE = / cathedral temple clock /, LAND = / dunes storm wreck city cliffs convoy ramp siege neon /, CLOSE = /^(ecu|cu|mcu|ms)$/, HOURS = ['dawn', 'day', 'golden', 'dusk', 'night'];
  function oneShot(id, kind, last) { var q = filmShots(id, kind).filter(function (x) { return !x['if']; }); return q[last ? q.length - 1 : 0] || null; }
  function way(q) {                                         // {from, to} of the rider in this shot, -1 left edge, 1 right edge
    var R = q && q.ride, b;
    if (R === 1) return { from: 0, to: 0, on: 1 };
    if (R && typeof R === 'object' && !R.still) return { from: num(R.from, 0), to: num(R.to, 0) };
    b = ((q && q.props) || []).filter(function (p) { return p.id === 'bike' && p.rider !== false && p.go; })[0];
    return b ? { from: num(b.x, 0), to: num(b.go.x, 0) } : null;
  }
  function placeOf(q, id, kind) { var e = kind === 'episode' ? episodeOf(id) || {} : {}, v = ' ' + (typeof q.vista === 'string' ? q.vista : '') + ' '; return SKY.test(v) || /^(isole|arca)$/.test(q.set || e.set) ? 'sky' : (CAVE.test(v) || /^(cave|hypogeum|tunnel)$/.test(q.set || e.set) ? 'cave' : (LAND.test(v) || q.set || e.set ? 'land' : '')); }
  function hourOf(q, id, kind) { var e = kind === 'episode' ? episodeOf(id) || {} : {}; return HOURS.indexOf(q.time || (q.set && q.set !== e.set ? 'day' : e.time)); }      // -1 = no clock there (cave, storm, neon)
  function rideJoin(a, b, r) {
    var p = oneShot(a.id, a.kind, true), q = oneShot(b.id, b.kind, false), w = way(p), v = way(q), out, into, pa, pb, h, k, bad = [];
    if (!p || !q || !/^(ews|ws)$/.test(q.size)) return false;
    out = /^(ews|ws)$/.test(p.size) && !!w && (w.on || w.to - w.from >= 0.2); into = !!v && !v.on && v.from <= -0.3 && v.to > v.from;
    if (out && /^boss_\w+_intro$/.test(b.id) && q.paint === 'boss') { r.kind = 'arrive'; r.ok = true; return true; }
    if (q.size !== 'ews' || !into || !(out || CLOSE.test(p.size))) return false;
    r.kind = out ? 'ride' : 'far';
    if (out) {
      pa = placeOf(p, a.id, a.kind); pb = placeOf(q, b.id, b.kind); if (pa && pb && pa !== pb && (pa === 'sky' && pb === 'land' || pa === 'land' && pb === 'sky')) bad.push('place ' + pa + ' / ' + pb);
      h = hourOf(p, a.id, a.kind); k = hourOf(q, b.id, b.kind); if (h >= 0 && k >= 0 && (k - h + 5) % 5 > 2) bad.push('hour ' + HOURS[h] + ' / ' + HOURS[k]);
    }
    r.ok = !bad.length; r.why = bad.join('; '); return true;
  }
  function join(a, b) {
    var A = edge(a.id, a.kind, true), B = edge(b.id, b.kind, false), r = { a: a.id, b: b.id, kind: null, ok: false, why: '' };
    if (rideJoin(a, b, r)) return r;
    if (!A || !B) { r.why = (!A ? a.id + ' has no out' : '') + (!A && !B ? ', ' : '') + (!B ? b.id + ' has no in' : ''); return r; }
    var k = r.kind = String(A.kind || B.kind || 'match').toLowerCase(), bad = [], w = [];
    if (String(B.kind || k).toLowerCase() !== k) bad.push('kind ' + k + ' / ' + B.kind);
    if (k === 'black') { if (!/^ch\d|^prologue$|^crollo$|^eruzione$|^frattura$|^finale4$/.test(b.id)) bad.push('black only at a chapter end'); }
    else if (k === 'sound') { if (!A.sound || A.sound !== B.sound) bad.push('sound ' + A.sound + ' / ' + B.sound); }
    else if (k === 'look') { if (!same(looksAt(A), thing(B))) bad.push('sees ' + looksAt(A) + ' / ' + thing(B)); }
    else {
      if (!same(thing(A), thing(B))) bad.push(thing(A) + ' / ' + thing(B));
      w = k === 'continue' ? ['y', 's'] : ['x', 'y', 's'];
      w.forEach(function (f) { if (!near(A[f], B[f])) bad.push(f + ' ' + A[f] + ' / ' + B[f]); });
      if (k === 'continue' && (A.dir || 'still') !== (B.dir || 'still')) bad.push('dir ' + A.dir + ' / ' + B.dir);
    }
    r.ok = !bad.length; r.why = bad.join('; ');
    return r;
  }
  function joins() {
    var l = list({ all: true, side: false }), r = [];
    for (var i = 1; i < l.length; i++) r.push(join(l[i - 1], l[i]));
    return r;
  }

  // ---- the reel: runs entries one after the other into one canvas
  // o: {W, H, onScene(entry, i), onLine(line|null), onEnd, onHit, silent, from: {i, t}}
  function Reel(cv, entries, o) {
    this.cv = cv; this.c = cv.getContext('2d'); this.list = entries; this.o = o || {}; this.i = -1; this.cur = null; this.t = 0; this.paused = false; this.over = false; this.blend = 0;
    cv.width = this.o.W || 1280; cv.height = this.o.H || 720;
    this.work = mk(cv.width, cv.height); this.snap = null; this.ready = {};
    this.open(this.o.from ? clamp(this.o.from.i | 0, 0, entries.length - 1) : 0, this.o.from ? num(this.o.from.t, 0) : 0);
  }
  // the painted wide pictures of an episode that are not loaded yet; null when there is nothing to wait for
  function missing(e) {
    var A = RB.artIndex, P = RB.paint, ep, tx, ids; if (!e || e.kind !== 'episode' || !A || !P || !P.preload || !P.art || typeof Promise === 'undefined') return null;
    ep = RB.storyEpisodes && RB.storyEpisodes[e.id]; if (Array.isArray(ep)) ep = ep[ep.length - 1]; if (!ep || !ep.shots) return null;
    tx = JSON.stringify(ep.shots.filter(function (q) { return q.type !== 'words'; })[0] || {});
    ids = Object.keys(A).filter(function (k) { return k.indexOf('vista/') === 0 && tx.indexOf('"vista":"' + k.slice(6).replace(/_(sky|far|mid|near)$/, '') + '"') >= 0; });
    ids = ids.filter(function (k) { var a = P.art(k); return !(a && a.ready); }); if (!ids.length) return null;
    try { return P.preload(ids); } catch (x) { log(x); return null; }
  }
  Reel.prototype.open = function (i, at, now) {
    var me = this, e, E, s = null, load, tk;
    if (!now && (load = missing(this.list[i])) && load.then) {      // a jump into a scene: the picture that stands waits at most 1.2 s for the wide one
      this.hold = { i: i, at: at, t: 1.2 }; tk = this.hold; load.then(function () { tk.t = 0; }, function () { tk.t = 0; }); return;
    }
    this.hold = null;
    if (this.cur) {                                         // the last picture stands until the next one is drawn
      if (!this.snap) this.snap = mk(this.work.width, this.work.height);
      this.snap.getContext('2d').drawImage(this.work, 0, 0); this.blend = 0.4;
      try { this.cur.stop(); } catch (x) { log(x); } this.cur = null; this.line(null);
    }
    for (; i < this.list.length; i++) {
      e = this.list[i]; E = engineOf(e.kind);
      try { s = E && E.film ? E.film(e.id, { canvas: this.work, silent: !!this.o.silent, keepScore: true, keepSets: i < this.list.length - 1, ending: e.ending || null, onLine: function (l) { if (l && !me.o.silent && E === RB.story) say(M(l.text), l); me.line(l); }, onCard: function () { } }) : null; } catch (x2) { log(x2); s = null; }
      if (s && s.step) break; s = null;
    }
    this.i = i; this.t = 0;
    if (!s) { this.end(); return; }
    this.cur = s;
    try { if (at > 0 && s.seek) s.seek(at); s.step(0); } catch (x3) { log(x3); }
    this.compose(0);
    if (this.o.onScene) this.o.onScene(e, i);
  };
  Reel.prototype.line = function (l) { if (this.o.onLine) this.o.onLine(l); };
  Reel.prototype.end = function () { if (this.over) return; this.over = true; if (!this.o.silent) score('stop', 2); if (this.o.onEnd) this.o.onEnd(); };
  Reel.prototype.compose = function (dt) {
    var c = this.c, w = this.cv.width, h = this.cv.height, b = Math.round(h * 0.07);
    c.globalAlpha = 1; c.drawImage(this.work, 0, 0);
    if (this.blend > 0 && this.snap) { var k = this.blend / 0.4; c.globalAlpha = k * k * (3 - 2 * k); c.drawImage(this.snap, 0, 0); c.globalAlpha = 1; this.blend -= dt; }
    c.fillStyle = '#000'; c.fillRect(0, 0, w, b); c.fillRect(0, h - b, w, b);
  };
  Reel.prototype.step = function (dt) {
    if (this.over) return;
    if (this.hold) { this.hold.t -= dt; if (this.hold.t <= 0 && !this.paused) this.open(this.hold.i, this.hold.at, true); return; }
    if (this.paused || !this.cur) return;
    var s = this.cur, n = this.list[this.i + 1];
    try { s.step(dt); } catch (e) { log(e); this.err = (this.err || 0) + 1; if (this.err > 20) { this.err = 0; this.open(this.i + 1); return; } }
    this.t = num(s.t, this.t + dt);
    this.compose(dt);
    if (n && this.asked !== this.i && this.t > this.dur() - 4) { this.asked = this.i; missing(n); }      // the wide pictures of the next opening
    if (n && !this.ready[this.i] && this.t > this.dur() - 3) {      // the first set of the next scene, painted ahead (story.js: one layer per call)
      try { var E = engineOf(n.kind), ok = !E || !E.filmPrepare || E.filmPrepare(n.id, this.work); if (ok || E !== RB.story) this.ready[this.i] = 1; } catch (e2) { log(e2); this.ready[this.i] = 1; }
    }
    if (n && !this.o.silent && this.t > this.dur() - 3) sound('bridge', this.list[this.i].id, n.id, Math.max(0, this.dur() - this.t));      // the sound of the next scene crosses the cut (planned once)
    if (s.ended) this.open(this.i + 1);
  };
  Reel.prototype.dur = function () { return Math.max(0.1, num(this.cur && this.cur.dur, 0) || (this.list[this.i] && this.list[this.i].dur) || 1); };
  Reel.prototype.go = function (d) {                        // back: first to the start of the scene
    if (this.over) return;
    var i = d < 0 && this.t > 3 ? this.i : this.i + d;
    if (i >= this.list.length) { if (this.cur) { this.t = 1e9; } this.stopCur(); this.end(); return; }
    hush(); this.open(Math.max(0, i));
  };
  Reel.prototype.stopCur = function () { if (this.cur) { try { this.cur.stop(); } catch (e) { log(e); } this.cur = null; } };
  Reel.prototype.pause = function (on) { this.paused = !!on; try { if (this.cur && this.cur.pause) this.cur.pause(this.paused); } catch (e) { log(e); } };
  Reel.prototype.where = function () { var t = 0, all = 0, me = this; this.list.forEach(function (e, i) { if (i < me.i) t += e.dur; all += e.dur; }); return { t: t + Math.min(this.t, this.dur()), all: all }; };
  Reel.prototype.stop = function () {
    this.stopCur(); this.over = true; try { if (RB.cine && RB.cine.free) RB.cine.free(); } catch (e) { log(e); } if (!this.o.silent) { score('stop', 0.4); if (this.paused) sound('pause', false); sound('stop'); hush(); }
    this.work.width = 1; if (this.snap) this.snap.width = 1;
  };
  function canReel(entries) { return entries.every(function (e) { var E = engineOf(e.kind); return !!(E && E.film); }); }
  // engines without film(): their own replay overlay, one scene after the other; stops when the overlay cannot start
  function relay(entries, onScene, onEnd) {
    var i = -1, dead = false;
    function next() {
      if (dead) return; i++; var e = entries[i]; if (!e) { onEnd(); return; }
      onScene(e, i); var E = engineOf(e.kind), ok = false;
      try { ok = E && E.play && E.play(e.id, function () { root.setTimeout(next, 0); }, { replay: true }); } catch (x) { log(x); }
      if (!ok && E !== RB.story) root.setTimeout(next, 0);  // RB.story.play calls back by itself
    }
    next(); return { stop: function () { dead = true; } };
  }

  // =================================================================== SNACKS: the order in the learned language
  // f[lang] = the order for small / medium / large; bad = a slip in the language; odd = the wrong thing
  var SNACKS = {
    popcorn: { ico: 'popcorn', price: [8, 12, 16], name: L3('popcorn', 'Popcorn', 'palomitas'),
      f: { it: ['Vorrei un popcorn piccolo.', 'Vorrei un popcorn medio.', 'Vorrei un popcorn grande.'], de: ['Ich hätte gern ein kleines Popcorn.', 'Ich hätte gern ein mittleres Popcorn.', 'Ich hätte gern ein großes Popcorn.'], es: ['Quisiera unas palomitas pequeñas.', 'Quisiera unas palomitas medianas.', 'Quisiera unas palomitas grandes.'] },
      bad: { it: ['Vorrei una popcorn piccola.', 'Vorrei una popcorn media.', 'Vorrei una popcorn grande.'], de: ['Ich hätte gern einen kleinen Popcorn.', 'Ich hätte gern einen mittleren Popcorn.', 'Ich hätte gern einen großen Popcorn.'], es: ['Quisiera un palomitas pequeño.', 'Quisiera un palomitas mediano.', 'Quisiera un palomitas grande.'] },
      why: L3('*Il* popcorn è maschile: *un* popcorn.', 'Es heißt *das* Popcorn: ein groß*es* Popcorn.', '*Las* palomitas: *unas* palomitas.'),
      odd: L3('Vorrei una scarpa, per favore.', 'Ich hätte gern einen Schuh, bitte.', 'Quisiera un zapato, por favor.'), oddRe: L3('Una scarpa? Sinistra o destra?', 'Einen Schuh? Links oder rechts?', '¿Un zapato? ¿Izquierdo o derecho?'), oddIco: '👞',
      ask: L3('Dolce o salato?', 'Süß oder salzig?', '¿Dulces o saladas?'), re: [L3('Dolce, grazie.', 'Süß, bitte.', 'Dulces, gracias.'), L3('Salato, grazie.', 'Salzig, bitte.', 'Saladas, gracias.'), L3('Martedì, grazie.', 'Dienstag, bitte.', 'El martes, gracias.')] },
    limonata: { ico: 'cup', price: [6, 9, 12], name: L3('limonata', 'Limonade', 'limonada'),
      f: { it: ['Vorrei una limonata piccola.', 'Vorrei una limonata media.', 'Vorrei una limonata grande.'], de: ['Ich hätte gern eine kleine Limonade.', 'Ich hätte gern eine mittlere Limonade.', 'Ich hätte gern eine große Limonade.'], es: ['Quisiera una limonada pequeña.', 'Quisiera una limonada mediana.', 'Quisiera una limonada grande.'] },
      bad: { it: ['Vorrei un limonata piccolo.', 'Vorrei un limonata medio.', 'Vorrei un limonata grande.'], de: ['Ich hätte gern ein kleines Limonade.', 'Ich hätte gern ein mittleres Limonade.', 'Ich hätte gern ein großes Limonade.'], es: ['Quisiera un limonada pequeño.', 'Quisiera un limonada mediano.', 'Quisiera un limonada grande.'] },
      why: L3('*La* limonata è femminile: *una* limonata.', 'Es heißt *die* Limonade: *eine* Limonade.', '*La* limonada: *una* limonada.'),
      odd: L3('Vorrei una lampada, per favore.', 'Ich hätte gern eine Lampe, bitte.', 'Quisiera una lámpara, por favor.'), oddRe: L3('Una lampada? Ma qui il buio è compreso!', 'Eine Lampe? Bei uns ist die Dunkelheit inklusive!', '¿Una lámpara? ¡Aquí la oscuridad está incluida!'), oddIco: '💡',
      ask: L3('Con ghiaccio?', 'Mit Eis?', '¿Con hielo?'), re: [L3('Sì, con ghiaccio.', 'Ja, mit Eis.', 'Sí, con hielo.'), L3('No, senza ghiaccio.', 'Nein, ohne Eis.', 'No, sin hielo.'), L3('Sì, con sabbia.', 'Ja, mit Sand.', 'Sí, con arena.')] },
    gelato: { ico: 'cone', price: [8, 11, 14], name: L3('gelato', 'Eis', 'helado'),
      f: { it: ['Vorrei un gelato piccolo.', 'Vorrei un gelato medio.', 'Vorrei un gelato grande.'], de: ['Ich hätte gern ein kleines Eis.', 'Ich hätte gern ein mittleres Eis.', 'Ich hätte gern ein großes Eis.'], es: ['Quisiera un helado pequeño.', 'Quisiera un helado mediano.', 'Quisiera un helado grande.'] },
      bad: { it: ['Vorrei uno gelato piccolo.', 'Vorrei uno gelato medio.', 'Vorrei uno gelato grande.'], de: ['Ich hätte gern einen kleinen Eis.', 'Ich hätte gern einen mittleren Eis.', 'Ich hätte gern einen großen Eis.'], es: ['Quisiera una helado pequeña.', 'Quisiera una helado mediana.', 'Quisiera una helado grande.'] },
      why: L3('Davanti a G si dice *un*: *un* gelato.', 'Es heißt *das* Eis: ein groß*es* Eis.', '*El* helado: *un* helado.'),
      odd: L3('Vorrei un gatto, per favore.', 'Ich hätte gern eine Katze, bitte.', 'Quisiera un gato, por favor.'), oddRe: L3('Il gatto è in sala 1. Non è in vendita.', 'Die Katze sitzt in Saal 1. Sie ist unverkäuflich.', 'El gato está en la sala 1. No se vende.'), oddIco: '🐈',
      ask: L3('Che gusto?', 'Welche Sorte?', '¿Qué sabor?'), re: [L3('Pistacchio, grazie.', 'Pistazie, bitte.', 'Pistacho, gracias.'), L3('Limone, grazie.', 'Zitrone, bitte.', 'Limón, gracias.'), L3('Benzina, grazie.', 'Benzin, bitte.', 'Gasolina, gracias.')] },
    chips: { ico: 'bag', price: [10, 14, 20], name: L3('chips di jackfruit', 'Jackfruit-Chips', 'chips de jackfruit'),
      f: { it: ['Vorrei un sacchetto piccolo di chips.', 'Vorrei un sacchetto medio di chips.', 'Vorrei un sacchetto grande di chips.'], de: ['Ich hätte gern eine kleine Tüte Chips.', 'Ich hätte gern eine mittlere Tüte Chips.', 'Ich hätte gern eine große Tüte Chips.'], es: ['Quisiera una bolsa pequeña de chips.', 'Quisiera una bolsa mediana de chips.', 'Quisiera una bolsa grande de chips.'] },
      bad: { it: ['Vorrei una sacchetto piccola di chips.', 'Vorrei una sacchetto media di chips.', 'Vorrei una sacchetto grande di chips.'], de: ['Ich hätte gern einen kleinen Tüte Chips.', 'Ich hätte gern einen mittleren Tüte Chips.', 'Ich hätte gern einen großen Tüte Chips.'], es: ['Quisiera un bolsa pequeño de chips.', 'Quisiera un bolsa mediano de chips.', 'Quisiera un bolsa grande de chips.'] },
      why: L3('*Il* sacchetto è maschile: *un* sacchetto.', 'Es heißt *die* Tüte: *eine* Tüte.', '*La* bolsa: *una* bolsa.'),
      odd: L3('Vorrei un pesce, per favore.', 'Ich hätte gern einen Fisch, bitte.', 'Quisiera un pescado, por favor.'), oddRe: L3('Un pesce? Al cinema? Che coraggio!', 'Einen Fisch? Im Kino? Mutig!', '¿Un pescado? ¿En el cine? ¡Qué valiente!'), oddIco: '🐟',
      ask: L3('Piccanti?', 'Scharf?', '¿Picantes?'), re: [L3('Sì, piccanti.', 'Ja, scharf.', 'Sí, picantes.'), L3('No, non piccanti.', 'Nein, nicht scharf.', 'No, no picantes.'), L3('Sì, in bicicletta.', 'Ja, mit dem Fahrrad.', 'Sí, en bicicleta.')] }
  };
  var SNACK_IDS = ['popcorn', 'limonata', 'gelato', 'chips'];
  var ODD3 = {                                             // the third answer to the question is nonsense: what he says to it
    popcorn: L3('Martedì? Allora è un popcorn molto paziente. Te lo do dolce.', 'Dienstag? Das ist aber geduldiges Popcorn. Du bekommst süßes.', '¿El martes? Qué palomitas tan pacientes. Te las doy dulces.'),
    limonata: L3('Con la sabbia? Quella è gratis, guarda per terra.', 'Mit Sand? Der ist gratis, schau auf den Boden.', '¿Con arena? Esa es gratis, mira el suelo.'),
    gelato: L3('Benzina? Finita ieri. Ti do pistacchio.', 'Benzin? Gestern ausverkauft. Du bekommst Pistazie.', '¿Gasolina? Se acabó ayer. Te doy pistacho.'),
    chips: L3('In bicicletta? Le chips prendono l\'autobus.', 'Mit dem Fahrrad? Die Chips nehmen den Bus.', '¿En bicicleta? Las chips van en autobús.')
  };
  var NUM = { it: { 6: 'sei', 8: 'otto', 9: 'nove', 10: 'dieci', 11: 'undici', 12: 'dodici', 14: 'quattordici', 16: 'sedici', 20: 'venti' },
    de: { 6: 'sechs', 8: 'acht', 9: 'neun', 10: 'zehn', 11: 'elf', 12: 'zwölf', 14: 'vierzehn', 16: 'sechzehn', 20: 'zwanzig' },
    es: { 6: 'seis', 8: 'ocho', 9: 'nueve', 10: 'diez', 11: 'once', 12: 'doce', 14: 'catorce', 16: 'dieciséis', 20: 'veinte' } };
  var NUMS = [6, 8, 9, 10, 11, 12, 14, 16, 20];
  // the bonus for the next ride: small, once, never together with the café coffee
  var BONUS = {
    popcorn: { hp: 15, t: L3('Una volta +15 ♥, quando servono', 'Einmal +15 ♥, wenn du sie brauchst', 'Una vez +15 ♥, cuando hagan falta') },
    limonata: { en: 0.12, t: L3('Una volta +12% energia, quando serve', 'Einmal +12 % Energie, wenn du sie brauchst', 'Una vez +12% de energía, cuando haga falta') },
    gelato: { boost: 1, t: L3('+1 turbo alla partenza', '+1 Boost beim Start', '+1 turbo en la salida') },
    chips: { hp: 10, en: 0.06, t: L3('Una volta +10 ♥ e +6% energia', 'Einmal +10 ♥ und +6 % Energie', 'Una vez +10 ♥ y +6% de energía') }
  };
  function rideTick(s) {                                    // core calls this during a ride
    var c = RB.save && RB.save.cinema, b = c && BONUS[c.snack];
    if (!b || !s || s._snack === 'no' || s.over || s.ended || !s.sim) return false;
    if (!s._snack) { if (RB.save.cafe && RB.save.cafe.buff) { s._snack = 'no'; return false; } s._snack = 'armed'; }
    var st = s.sim.state; if (!st || st.crashed) return false;
    var need = b.boost ? true : ((b.hp && st.hp < 0.45 * st.hpMax) || (b.en && st.energy < 0.35 * st.energyMax));
    if (!need) return false;
    s._snack = 'no'; c.snack = null;
    try {
      if (b.boost && s.sim.addBoost) s.sim.addBoost(b.boost);
      if (b.en && s.sim.addEnergy) s.sim.addEnergy(b.en);
      if (b.hp) { if (s.sim.heal) s.sim.heal(b.hp, 0); else st.hp = Math.min(st.hpMax, st.hp + b.hp); }
      if (RB.render && RB.render.floatText) RB.render.floatText('🍿 ' + (b.hp ? '+' + b.hp + ' ♥' : (b.boost ? '+1 ▲' : '+⚡')), st.x, st.y + 2.4, '#ffd98c');
    } catch (e) { log(e); }
    sfx('pickup'); persist(); return true;
  }

  // =================================================================== texts
  var TXT = {
    title: L3('Cinema Valletta', 'Kino Valletta', 'Cine Valletta'), close: L3('Esci', 'Hinausgehen', 'Salir'), back: L3('Indietro', 'Zurück', 'Atrás'),
    counter: L3('Al bancone', 'Zur Theke', 'A la barra'), hall1: L3('Sala 1: il film', 'Saal 1: der Film', 'Sala 1: la película'), hall2: L3('Sala 2: i capitoli', 'Saal 2: die Kapitel', 'Sala 2: los capítulos'), hall3: L3('Sala 3: le scene', 'Saal 3: die Szenen', 'Sala 3: las escenas'),
    from0: L3('Dall\'inizio', 'Von Anfang an', 'Desde el principio'), resume: L3('Continua', 'Weiterschauen', 'Seguir viendo'), side: L3('Con le storie secondarie', 'Mit den Nebengeschichten', 'Con las historias secundarias'),
    none: L3('La pellicola è ancora vuota. Torna quando hai vissuto la prima scena!', 'Die Filmrolle ist noch leer. Komm wieder, wenn du die erste Szene erlebt hast!', 'El rollo está vacío. ¡Vuelve cuando hayas vivido la primera escena!'),
    free: L3('Ingresso libero', 'Eintritt frei', 'Entrada libre'), scenes: L3('scene', 'Szenen', 'escenas'), play: L3('Guarda', 'Ansehen', 'Ver'), pause: L3('Pausa', 'Pause', 'Pausa'), prev: L3('Scena precedente', 'Szene zurück', 'Escena anterior'), next: L3('Scena successiva', 'Szene vor', 'Escena siguiente'),
    subs: L3('Sottotitoli', 'Untertitel', 'Subtítulos'), help: L3('Seconda lingua', 'Zweite Sprache', 'Segundo idioma'), full: L3('Schermo intero', 'Ganzer Bildschirm', 'Pantalla completa'), seat: L3('In sala', 'Im Saal', 'En la sala'), leave: L3('Lascia la sala', 'Saal verlassen', 'Salir de la sala'), eat: L3('Mangia', 'Essen', 'Comer'),
    end: L3('Fine', 'Ende', 'Fin'), soon: L3('Continua…', 'Fortsetzung folgt …', 'Continuará…'), again: L3('Di nuovo', 'Nochmal', 'Otra vez'), foyer: L3('Al foyer', 'Ins Foyer', 'Al vestíbulo'),
    what: L3('Che cosa prendi?', 'Was nimmst du?', '¿Qué te pongo?'), how: L3('Come lo chiedi?', 'Wie bestellst du?', '¿Cómo lo pides?'), sizes: [L3('piccolo', 'klein', 'pequeño'), L3('medio', 'mittel', 'mediano'), L3('grande', 'groß', 'grande')],
    poor: L3('Ti mancano dei rottami. Il film è gratis lo stesso!', 'Dir fehlt Schrott. Der Film ist trotzdem gratis!', 'Te falta chatarra. ¡La película es gratis igualmente!'), got: L3('Per la prossima corsa', 'Für die nächste Fahrt', 'Para la próxima carrera'), swap: L3('Sostituisce lo spuntino che hai già.', 'Ersetzt den Snack, den du schon hast.', 'Sustituye el aperitivo que ya tienes.'),
    toHall: L3('In sala!', 'In den Saal!', '¡A la sala!'), more: L3('Ancora qualcosa', 'Noch etwas', 'Algo más'), side2: L3('Storie di Malta', 'Geschichten aus Malta', 'Historias de Malta'), extra: L3('Extra', 'Extras', 'Extras'), ends: L3('I quattro finali', 'Die vier Enden', 'Los cuatro finales'), quests: L3('Missioni secondarie', 'Nebenquests', 'Misiones secundarias'),
    chapter: L3('Capitolo', 'Kapitel', 'Capítulo'), paused: L3('In pausa', 'Pausiert', 'En pausa')
  };
  var MAN = 'Pawlu';                                     // the man at the counter; also runs the projector
  var HELLO = [
    L3('Benvenuto! Il film lo hai girato tu, il popcorn lo faccio io.', 'Willkommen! Den Film hast du gedreht, das Popcorn mache ich.', '¡Bienvenido! La película la hiciste tú, las palomitas las hago yo.'),
    L3('Attento alla sabbia. Entra senza biglietto da mesi.', 'Vorsicht, Sand. Der kommt seit Monaten ohne Karte rein.', 'Cuidado con la arena. Entra sin entrada desde hace meses.'),
    L3('Il proiettore è del 1947. Io quasi.', 'Der Projektor ist von 1947. Ich fast auch.', 'El proyector es de 1947. Yo, casi.'),
    L3('In sala 1 c\'è un gatto. Ha sempre il posto migliore.', 'In Saal 1 sitzt eine Katze. Sie hat immer den besten Platz.', 'En la sala 1 hay un gato. Siempre tiene el mejor sitio.')
  ];
  var WHISPER = [                                          // Aaron in row three
    L3('Psst… quando arriva il topo?', 'Psst … wann kommt die Maus?', 'Chis… ¿cuándo sale el ratón?'),
    L3('Io qui avrei messo la freccia.', 'Hier hätte ich geblinkt.', 'Yo aquí habría puesto el intermitente.'),
    L3('Specchietto! Guarda lo specchietto!', 'Spiegel! Schau in den Spiegel!', '¡El espejo! ¡Mira el espejo!'),
    L3('Ma chi gli ha dato la patente?', 'Wer hat dem den Führerschein gegeben?', '¿Quién le dio el carné?')
  ];
  var ICO = {
    popcorn: 'M7 10l1.500 11h7L17 10zM7 10a2.500 2.500 0 0 1 1-4.500A3 3 0 0 1 12 3.500 3 3 0 0 1 16 5.500 2.500 2.500 0 0 1 17 10zM10.500 11l.7 9M13.500 11l-.7 9', cup: 'M6 8h12l-1.500 13h-9zM5 8h14M12 8l2-6h3', cone: 'M8 11l4 11 4-11zM7 11a5 5 0 1 1 10 0z', bag: 'M6 3h12l-1 18H7zM6 7h12M9 12h6',
    x: 'M5 5l14 14M19 5L5 19', left: 'M15 4l-8 8 8 8', play: 'M7 4l13 8-13 8z', pause: 'M8 4v16M16 4v16', prev: 'M19 5l-10 7 10 7zM6 5v14', next: 'M5 5l10 7-10 7zM18 5v14', subs: 'M3 5h18v13H3zM6 14h6M14 14h4M6 10h3M11 10h7', help: 'M4 5h9M8 3v2M11 5c-1 5-4 8-7 9M6 8c1 3 3 5 6 6M13 21l4-10 4 10M14.500 17.500h5', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', seat: 'M6 4h12v9H6zM4 11v8h16v-8M7 19v2M17 19v2', say: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', tick: 'M4 12l5 6L20 6', film: 'M3 5h18v14H3zM7 5v14M17 5v14M3 10h4M3 14h4M17 10h4M17 14h4'
  };
  function svg(n) { return '<svg class="kn-i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICO[n] + '"/></svg>'; }
  function btn(act, cls, inner, extra) { return '<button type="button" class="kn-b ' + (cls || '') + '" data-k="' + act + '"' + (extra || '') + '>' + inner + '</button>'; }
  function ic(act, name, label, cls) { return btn(act, 'kn-ic ' + (cls || ''), svg(name), ' aria-label="' + esc(M(label)) + '" title="' + esc(M(label)) + '"'); }

  // =================================================================== state
  var ui = { el: null, open: false, view: 'foyer', done: null, t: 0, last: 0, raf: 0, order: null, reel: null, relay: null, full: false, subs: 0, noHelp: false, snack: null, hall: 1, line: null, light: 1, glow: [20, 18, 24], barT: 0, hello: 0, sideOn: true, jump: 0, whisper: null, extDone: null, title: null, W: 0, H: 0, dpr: 1 };

  function build() {
    if (!HAS_DOM || !document.body) return false;
    if (ui.el) return true;
    var el = document.createElement('div'); el.className = 'kino'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<canvas class="kn-bg"></canvas><div class="kn-screen"><canvas class="kn-film"></canvas><div class="kn-title" aria-live="polite"></div></div><canvas class="kn-fg"></canvas><div class="kn-sub"></div><div class="kn-spot"></div><div class="kn-body"></div><button type="button" class="kn-snack" data-k="eat"><canvas width="220" height="260"></canvas></button><div class="kn-bar"></div><div class="kn-head"></div><div class="kn-exit">' + ic('leave', 'left', TXT.leave) + '</div>';
    document.body.appendChild(el);
    ui.bg = el.querySelector('.kn-bg'); if (!ui.bg.getContext || !ui.bg.getContext('2d')) { el.parentNode.removeChild(el); return false; }
    ui.el = el; ['screen', 'film', 'title', 'fg', 'sub', 'spot', 'body', 'snack', 'bar', 'head'].forEach(function (k) { ui['$' + k] = el.querySelector('.kn-' + k); });
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      var b = e.target && e.target.closest ? e.target.closest('[data-k]') : null;
      if (b && !b.disabled) { act(b.getAttribute('data-k'), b); return; }
      if (ui.view === 'hall') showBar(ui.barT <= 0);
    });
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }); });
    el.addEventListener('mousemove', function () { if (ui.view === 'hall' && ui.barT < 2) showBar(true); });
    return true;
  }

  // =================================================================== foyer, counter, programme (DOM)
  function price(id, z) { return SNACKS[id].price[z]; }
  function films(o) { return list(o).filter(function (e) { return e.kind !== 'extra' && e.kind !== 'quest'; }); }      // side quests are short films of their own: hall 3 only
  function total(l) { return l.reduce(function (a, e) { return a + e.dur; }, 0); }
  function headHTML(back) {
    return ic(back ? 'foyer' : 'close', back ? 'left' : 'x', back ? TXT.back : TXT.close) + '<div class="kn-name"><b>' + esc(M(TXT.title)) + '</b></div><span class="kn-scrap">⚙ ' + Math.floor(num(RB.save && RB.save.scrap, 0)) + '</span>';
  }
  function render() {
    var v = ui.view; if (!ui.el) return;
    ui.el.className = 'kino on v-' + v + (ui.full && v === 'hall' ? ' full' : '') + (helpShown() && !ui.noHelp ? '' : ' no-help') + ' sub' + ui.subs + (ui.kb ? ' kb' : '');
    ui.$spot.innerHTML = ''; ui.$body.innerHTML = ''; ui.$sub.innerHTML = ''; ui.$title.className = 'kn-title';
    ui.$head.innerHTML = v === 'hall' ? '' : headHTML(v !== 'foyer');
    ui.$snack.style.display = v === 'hall' && ui.snack ? '' : 'none'; ui.$bar.className = 'kn-bar';
    if (v === 'foyer') foyerHTML(); else if (v === 'counter') counterHTML(); else if (v === 'prog') progHTML();
    layout(true);
  }
  function foyerHTML() {
    var l = films(), h = HELLO[ui.hello % HELLO.length];
    ui.$body.innerHTML = '<div class="kn-foot"><button type="button" class="kn-talk" data-k="hello"><em>' + MAN + '</em>' + pair(h) + '</button><div class="kn-acts">' +
      btn('counter', '', svg('popcorn') + '<span>' + pair(TXT.counter) + '</span>') + btn('hall', 'main', '<i>1</i><span>' + pair(TXT.hall1) + '</span>', ' data-n="1"') + btn('hall', '', '<i>2</i><span>' + pair(TXT.hall2) + '</span>', ' data-n="2"') + btn('hall', '', '<i>3</i><span>' + pair(TXT.hall3) + '</span>', ' data-n="3"') + '</div></div>';
    if (l.length) ui.$spot.innerHTML = '';
  }
  // the story has one ending (the table). Old saves that have seen others keep them as cards, nothing is shown as locked
  var ENDS = [
    ['table', L3('Il piatto', 'Der Teller', 'El plato'), L3('Un\'ora si può ridare.', 'Eine Stunde kann man zurückgeben.', 'Una hora se puede devolver.')],
    ['ship', L3('La nave dell\'una', 'Das Schiff um eins', 'El barco de la una'), L3('Un\'ora si può dividere.', 'Eine Stunde kann man teilen.', 'Una hora se puede compartir.')],
    ['keeper', L3('Il guardiano', 'Der Wächter', 'El guardián'), L3('Un\'ora si può tenere.', 'Eine Stunde kann man behalten.', 'Una hora se puede guardar.')],
    ['hidden', L3('L\'ora piena', 'Die volle Stunde', 'La hora llena'), L3('Tre lune. Lo dice un libro che nessuno riporta.', 'Drei Monde. So steht es in einem Buch, das niemand zurückbringt.', 'Tres lunas. Lo dice un libro que nadie devuelve.')]
  ];
  function endCards() {
    var f = (RB.save && RB.save.story && RB.save.story.flags) || {}, seen = ENDS.filter(function (e) { return f['end_' + e[0]] || f.ending === e[0]; }); if (seen.length < 2) return '';
    return '<h3>' + esc(M(TXT.ends)) + '</h3>' + seen.map(function (e) { return btn('scene', 'row', svg('play') + '<span>' + pair(e[1]) + '</span>', ' data-id="finale4" data-kind="scene" data-end="' + e[0] + '"'); }).join('');
  }
  // ---- the programme of a hall
  function progHTML() {
    var h = '', l = films(), c = sv(), n = ui.hall, all;
    h = '<div class="kn-prog' + (n === 1 ? ' one' : '') + '"><div class="kn-ph"><i>' + n + '</i><div>' + pair([0, TXT.hall1, TXT.hall2, TXT.hall3][n]) + '</div><em>' + esc(M(TXT.free)) + '</em></div><div class="kn-list">';
    if (!l.length) h += '<p class="kn-none">' + pair(TXT.none) + '</p>';
    else if (n === 1) {
      var f = l.filter(function (e) { return e.main || ui.sideOn; }), at = c.pos ? f.map(function (e) { return e.id; }).indexOf(c.pos.scene) : -1, hasSide = l.some(function (e) { return !e.main; });
      h += '<div class="kn-one"><div class="kn-count"><b>' + mmss(total(f)) + '</b><span>' + f.length + ' ' + esc(M(TXT.scenes)) + '</span></div>' +
        (at >= 0 ? btn('watch', 'main', svg('play') + '<span>' + pair(TXT.resume) + '<u>' + esc(M(f[at].title).replace(/\*/g, '')) + '</u></span>', ' data-from="' + at + '"') : '') + btn('watch', at >= 0 ? '' : 'main', svg('film') + '<span>' + pair(TXT.from0) + '</span>', ' data-from="0"') +
        (hasSide ? btn('side', 'kn-tog' + (ui.sideOn ? ' on' : ''), '<i>' + (ui.sideOn ? svg('tick') : '') + '</i><span>' + pair(TXT.side) + '</span>', ' aria-pressed="' + ui.sideOn + '"') : '') + '</div>';
    } else if (n === 2) {
      chapters().forEach(function (ch) {
        var q = l.filter(function (e) { return e.chapter === ch.n; });
        h += q.length ? btn('chapter', 'row', '<i>' + ROMAN[ch.n] + '</i><span>' + pair(ch.name) + '</span><em>' + mmss(total(q)) + '</em>', ' data-n="' + ch.n + '"') : '<div class="kn-b row locked"><i>' + svg('lock') + '</i><span><b>? ? ?</b></span></div>';
      });
    } else {
      all = list({ all: true }).filter(function (e) { return e.unlocked || e.kind !== 'extra'; });
      var grp = function (t, q) {
        if (!q.length) return; var open = q.filter(function (e) { return e.unlocked; }), miss = q.length - open.length;
        if (!open.length) { h += '<div class="kn-b row locked"><i>' + svg('lock') + '</i><span><b>? ? ?</b></span><em>× ' + miss + '</em></div>'; return; }
        h += '<h3>' + t + '</h3>' + open.map(function (e) { return btn('scene', 'row', svg('play') + '<span>' + pair(e.title) + '</span><em>' + mmss(e.dur) + '</em>', ' data-id="' + esc(e.id) + '" data-kind="' + e.kind + '"'); }).join('') + (miss ? '<div class="kn-b row locked"><i>' + svg('lock') + '</i><span><b>? ? ?</b></span><em>× ' + miss + '</em></div>' : '');
      };
      chapters().forEach(function (ch) { grp(ROMAN[ch.n] + ' · ' + esc(M(ch.name)), all.filter(function (e) { return e.main && e.chapter === ch.n; })); });
      h += endCards();
      grp(esc(M(TXT.side2)), all.filter(function (e) { return e.kind === 'side' || e.kind === 'bonus'; })); grp(esc(M(TXT.quests)), all.filter(function (e) { return e.kind === 'quest'; })); grp(esc(M(TXT.extra)), all.filter(function (e) { return e.kind === 'extra'; }));
    }
    ui.$body.innerHTML = h + '</div></div>';
  }
  // ---- the counter: three short replies
  function shuffle(a, seed) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(hash(seed + i * 3.7) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function orderSteps(id, z) {
    var S = SNACKS[id], g = lang(), other = hlang(), p = price(id, z), seed = Math.random() * 99, near2 = shuffle(NUMS.filter(function (n) { return n !== p; }), seed).slice(0, 2);
    var tri = function (f) { var o = {}; o[g] = f[g][z]; o[other] = S.f[other][z]; return o; };
    var cost = function (n) { return L3('Sono ' + NUM.it[n] + ' rottami.', 'Das macht ' + NUM.de[n] + ' Schrott.', 'Son ' + NUM.es[n] + ' piezas de chatarra.'); };
    return [
      { q: TXT.how, who: L3('Buonasera! Dimmi.', 'Guten Abend! Was darf es sein?', '¡Buenas noches! Dime.'), o: shuffle([{ t: tri(S.f), ok: 1 }, { t: tri(S.bad), re: L3('Ho capito, ma si dice così:', 'Verstanden, aber es heißt so:', 'Entiendo, pero se dice así:'), why: S.why }, { t: S.odd, re: S.oddRe, ico: S.oddIco }], seed) },
      { who: S.ask, o: [{ t: S.re[0], ok: 1, pick: 0 }, { t: S.re[1], ok: 1, pick: 1 }, { t: S.re[2], re: ODD3[id], soft: 1 }] },
      { who: cost(p), num: 1, o: shuffle([p].concat(near2), seed + 5).map(function (n) { return { n: n, ok: n === p, re: L3('No, no: *' + NUM.it[p] + '*!', 'Nein, nein: *' + NUM.de[p] + '*!', 'No, no: ¡*' + NUM.es[p] + '*!') }; }) }
    ];
  }
  function counterHTML() {
    var o = ui.order, h = '', c = sv();
    if (!o) {
      h = '<div class="kn-card"><div class="kn-say"><em>' + MAN + '</em>' + pair(TXT.what) + '</div><div class="kn-goods">' + SNACK_IDS.map(function (id) {
        return '<div class="kn-good"><canvas data-s="' + id + '" width="150" height="150"></canvas><div>' + pair(SNACKS[id].name) + '<small class="kn-bon">' + esc(M(BONUS[id].t)) + '</small></div><div class="kn-sizes">' + [0, 1, 2].map(function (z) { return btn('buy', 'small', '<b>' + esc(M(TXT.sizes[z])) + '</b><em>⚙ ' + price(id, z) + '</em>', ' data-id="' + id + '" data-z="' + z + '"'); }).join('') + '</div></div>';
      }).join('') + '</div>' + (ui.msg ? '<p class="kn-msg">' + pair(ui.msg) + '</p>' : (c.snack && SNACKS[c.snack] ? '<p class="kn-msg">' + pair(TXT.swap) + '</p>' : '')) + '</div>';
      ui.msg = null;
    } else if (o.step >= 3) {
      h = '<div class="kn-card done"><canvas class="kn-big" data-s="' + o.id + '" width="240" height="240"></canvas><div><div class="kn-say"><em>' + MAN + '</em>' + pair(L3('Ecco! Buona visione!', 'Bitte sehr! Viel Spaß beim Film!', '¡Aquí tienes! ¡Que disfrutes la película!')) + '</div><p class="kn-gain"><small>' + esc(M(TXT.got)) + '</small>' + pair(BONUS[o.id].t) + '</p><div class="kn-row">' +
        btn('hall', 'main', svg('film') + '<span>' + pair(TXT.toHall) + '</span>', ' data-n="1"') + btn('more', '', '<span>' + pair(TXT.more) + '</span>') + '</div></div></div>';
    } else {
      var s = o.steps[o.step], w = o.wrong;
      h = '<div class="kn-card ask"><div class="kn-dots">' + [0, 1, 2].map(function (i) { return '<i class="' + (i < o.step ? 'done' : (i === o.step ? 'on' : '')) + '"></i>'; }).join('') + '</div><div class="kn-say"><em>' + MAN + '</em>' + (w ? (w.ico ? '<span class="kn-odd">' + w.ico + '</span>' : '') + pair(w.re) + (w.why ? '<p>' + pair(w.why) + '</p>' : '') : pair(s.who)) + btn('say', 'kn-ic kn-lis', svg('say'), ' aria-label="' + esc(M(s.who)) + '"') + '</div><div class="kn-opts">' + s.o.map(function (q, i) {
        var dead = o.dead[i]; return btn('opt', 'opt' + (dead ? ' dead' : '') + (w && q.ok && !s.soft ? ' hint' : ''), s.num ? '<b>⚙ ' + q.n + '</b>' : '<span>' + pair(q.t) + '</span>', ' data-i="' + i + '"' + (dead ? ' disabled' : ''));
      }).join('') + '</div></div>';
    }
    ui.$body.innerHTML = h;
    Array.prototype.forEach.call(ui.$body.querySelectorAll('canvas[data-s]'), function (cv) { var c2 = cv.getContext('2d'); c2.setTransform(cv.width / 100, 0, 0, cv.height / 100, 0, 0); drawSnack(c2, cv.getAttribute('data-s'), 50, 92, 84, 1); });
  }
  function buy(id, z) {
    if (num(RB.save.scrap, 0) < price(id, z)) { ui.msg = TXT.poor; sfx('empty'); render(); return; }
    ui.order = { id: id, z: z, step: 0, steps: orderSteps(id, z), dead: {}, wrong: null, flav: 0 }; sfx('click'); render(); say(M(ui.order.steps[0].who));
  }
  function option(i) {
    var o = ui.order, s = o.steps[o.step], q = s.o[i]; if (!q) return;
    if (!s.num) say(M(q.t));
    if (q.ok || q.soft) {
      if (q.pick) o.flav = q.pick;
      var soft = q.soft ? q.re : null;
      o.step++; o.dead = {}; o.wrong = soft ? { re: soft } : null; sfx(q.ok ? 'correct' : 'pop');
      if (o.step === 3) paid(); else if (!soft) later(1.1, function () { if (ui.order === o && o.steps[o.step]) say(M(o.steps[o.step].who)); });
      if (soft) later(2.6, function () { if (ui.order === o && o.wrong && o.wrong.re === soft) { o.wrong = null; render(); say(M(o.steps[o.step].who)); } });
      render(); return;
    }
    o.dead[i] = 1; o.wrong = q; sfx('pop'); render(); later(0.9, function () { say(M(q.re)); });
  }
  function paid() {
    var o = ui.order, p = price(o.id, o.z), c = sv();
    if (num(RB.save.scrap, 0) < p) { ui.order = null; ui.msg = TXT.poor; return; }
    RB.save.scrap -= p; c.snack = o.id; ui.snack = { id: o.id, z: o.z, left: 1, flav: o.flav, bites: 6 + o.z * 4, crumbs: [] }; sfx('buy'); persist();
  }
  var timers = [];
  function later(sec, fn) { timers.push({ t: ui.t + sec, fn: fn }); }

  // =================================================================== the hall: film, controls, subtitles
  function watch(entries, from) {
    if (!entries.length) return;
    var W = Math.min(1600, Math.max(960, Math.round(Math.max(root.innerWidth || 1280, 640) * Math.min(2, root.devicePixelRatio || 1) / 160) * 160));
    stopFilm(); hush(); ui.view = 'hall'; ui.prog = entries; ui.light = 1; ui.wait = 1.6; ui.start = { from: from || 0 }; ui.end = false; ui.chap = null; ui.filmW = W; ui.crowdT = 0; sfx('cardflip');
    ui.$film.width = 16; ui.$film.height = 9; var c = ui.$film.getContext('2d'); c.fillStyle = '#d9d2c2'; c.fillRect(0, 0, 16, 9);
    render(); showBar(true);
  }
  function rollFilm() {
    var s = ui.start, pos = null; ui.start = null;
    if (typeof s.from === 'object') { pos = s.from; } else pos = { i: s.from, t: 0 };
    if (!canReel(ui.prog)) {
      ui.el.classList.add('relay'); ui.relay = relay(ui.prog.slice(pos.i), function (e) { ui.cur = e; keepPos(e, 0); }, function () { ui.relay = null; ui.el.classList.remove('relay'); atEnd(); });
      return;
    }
    ui.reel = new Reel(ui.$film, ui.prog, { W: ui.filmW, H: Math.round(ui.filmW * 9 / 16), from: pos, onScene: onScene, onLine: function (l) { ui.line = l; subHTML(); }, onEnd: atEnd });
    showBar(ui.barT > 0);
  }
  function onScene(e) {
    ui.cur = e; if (e.kind !== 'extra') keepPos(e, 0);
    if (e.main && e.chapter && ui.chap !== e.chapter) {
      ui.chap = e.chapter; var ch = chapters()[e.chapter - 1];
      if (ch && ui.prog.length > 1) { ui.$title.innerHTML = '<small>' + esc(M(TXT.chapter)) + ' ' + ROMAN[ch.n] + '</small><b>' + esc(M(ch.name)) + '</b><span>' + esc(H(ch.name)) + '</span>'; ui.$title.className = 'kn-title'; void ui.$title.offsetWidth; ui.$title.className = 'kn-title show'; }
    }
    if (/_intro$|_defeat$|^crollo|^eruzione|^frattura|^finale|^ending/.test(e.id)) ui.jump = 1;
    if (hash(ui.t + e.dur) > 0.55) ui.whisper = { t: ui.t + 4 + hash(ui.t) * 6, w: WHISPER[Math.floor(hash(ui.t * 3.1) * WHISPER.length)] };
    showBar(ui.barT > 0);
  }
  var saveT = 0;
  function keepPos(e, t) { if (ui.prog && ui.prog.length > 1) { sv().pos = { scene: e.id, t: Math.floor(t) }; saveT = 0; persist(); } }
  function atEnd() {
    var c = sv(), whole = ui.prog.length > 1 && ui.prog[ui.prog.length - 1].id === 'finale4';
    ui.end = true; ui.line = null; subHTML(); if (ui.prog.length > 1) c.pos = null; if (whole) c.seenEnd = true; persist();
    ui.full = false; ui.jump = 1; render();
    ui.$title.innerHTML = '<b>' + esc(M(whole || ui.prog.length === 1 ? TXT.end : TXT.soon)) + '</b>'; ui.$title.className = 'kn-title stay';
    ui.$body.innerHTML = '<div class="kn-endb">' + btn('again', '', svg('play') + '<span>' + pair(TXT.again) + '</span>') + btn('foyer', 'main', svg('popcorn') + '<span>' + pair(TXT.foyer) + '</span>') + '</div>'; showBar(false);
    if (ui.extDone) { var d = ui.extDone; ui.extDone = null; try { d(); } catch (e) { log(e); } }
  }
  function stopFilm() {
    if (ui.reel) { var r = ui.reel; if (!r.over && ui.cur) keepPos(ui.cur, r.t); r.stop(); ui.reel = null; }
    if (ui.relay) { ui.relay.stop(); ui.relay = null; if (RB.story && RB.story.playing && RB.story.playing()) RB.story.skip(); if (RB.storyLevels && RB.storyLevels.playing && RB.storyLevels.playing()) RB.storyLevels.skip(); ui.el.classList.remove('relay'); }
    ui.line = null; ui.cur = null; ui.start = null; ui.whisper = null;
  }
  function subHTML() {
    var l = ui.line, w = l && l.who, nm = w ? (typeof w === 'object' && w.name !== undefined ? w.name : w) : null;
    if (!l || ui.subs === 2) { ui.$sub.innerHTML = ''; return; }
    var m = M(l.text), h = H(l.text);
    ui.$sub.innerHTML = (nm ? '<i style="color:' + esc((w && w.col) || '#ffd27a') + '">' + esc(M(nm)) + '</i>' : '') + '<b>' + mark(m) + '</b>' + (h && h !== m && !ui.noHelp && helpShown() ? '<small>' + mark(h) + '</small>' : '');
  }
  function showBar(on) {
    if (ui.view !== 'hall') return; ui.barT = on ? 3.6 : 0; var r = ui.reel;
    if (!on || ui.end) { ui.$bar.className = 'kn-bar'; freeSubs(); return; }
    var i = r ? r.i : 0, p = r && r.paused;
    ui.$bar.className = 'kn-bar on';
    ui.$bar.innerHTML = '<div class="kn-line"><i></i></div><div class="kn-ctl">' + ic('leave', 'left', TXT.leave) + ic('prev', 'prev', TXT.prev) + ic('pause', p ? 'play' : 'pause', p ? TXT.play : TXT.pause, 'big') + ic('next', 'next', TXT.next) +
      '<span class="kn-now"><b>' + (ui.cur ? esc(M(ui.cur.title).replace(/\*/g, '')) : '') + '</b><small></small></span>' +
      btn('subs', 'kn-ic', svg('subs') + '<em>' + ['A', 'a', '–'][ui.subs] + '</em>', ' aria-label="' + esc(M(TXT.subs)) + '"') + (helpShown() ? btn('help2', 'kn-ic' + (ui.noHelp ? ' off' : ''), svg('help'), ' aria-pressed="' + !ui.noHelp + '" aria-label="' + esc(M(TXT.help)) + '"') : '') + (ui.full && !ui.pt && ui.snack && ui.snack.left > 0 ? ic('eat', { popcorn: 'popcorn', limonata: 'cup', gelato: 'cone', chips: 'bag' }[ui.snack.id], TXT.eat) : '') + ic('full', ui.full ? 'seat' : 'full', ui.full ? TXT.seat : TXT.full) + '</div>';
    barLine(); freeSubs(); void i;
  }
  function freeSubs() {                                     // the words never lie under the controls
    var st = ui.$sub.style, up = 0; if (ui.barT > 0 && !ui.pt && !ui.end) up = Math.max(0, parseFloat(st.bottom || 0) * -1 + ui.$bar.offsetHeight + 8);
    st.transform = up ? 'translateY(' + -up + 'px)' : ''; ui.$snack.style.bottom = (ui.seatY || (ui.barT > 0 && !ui.end ? ui.$bar.offsetHeight : 0)) + 'px';
  }
  function barLine() {
    var r = ui.reel; if (!r || !ui.$bar.firstChild) return; var w = r.where(), q = ui.$bar.querySelector('.kn-line i'), s = ui.$bar.querySelector('.kn-now small');
    if (q) q.style.width = (100 * w.t / Math.max(1, w.all)).toFixed(2) + '%'; if (s) s.textContent = mmss(w.t) + ' / ' + mmss(w.all);
  }
  function eat() {
    var s = ui.snack; if (!s || s.left <= 0) return; s.left = Math.max(0, s.left - 1 / s.bites); s.hit = ui.t;
    sfx(s.id === 'limonata' || s.id === 'gelato' ? 'boostsoft' : 'chip'); for (var i = 0; i < 4; i++) s.crumbs.push({ x: 50 + (Math.random() - 0.5) * 30, y: 30, vx: (Math.random() - 0.5) * 40, vy: -50 - Math.random() * 40, t: 0 });
  }

  // =================================================================== actions
  function act(k, b) {
    var n = b && +b.getAttribute('data-n'), i, l;
    if (k === 'close') close();
    else if (k === 'hello') { ui.hello++; say(M(HELLO[ui.hello % HELLO.length])); render(); }
    else if (k === 'foyer') { stopFilm(); hush(); sfx('click'); ui.order = null; ui.view = 'foyer'; render(); }
    else if (k === 'counter') { sfx('click'); ui.order = null; ui.view = 'counter'; render(); say(M(TXT.what)); }
    else if (k === 'more') { ui.order = null; render(); }
    else if (k === 'buy') buy(b.getAttribute('data-id'), +b.getAttribute('data-z'));
    else if (k === 'opt') option(+b.getAttribute('data-i'));
    else if (k === 'say') { var o = ui.order; if (o) say(M(o.wrong ? o.wrong.re : o.steps[o.step].who)); }
    else if (k === 'hall') { sfx('click'); ui.hall = n || 1; ui.view = 'prog'; render(); }
    else if (k === 'side') { ui.sideOn = !ui.sideOn; render(); }
    else if (k === 'watch') {
      l = films({ side: ui.sideOn }); i = +b.getAttribute('data-from'); var p = sv().pos;
      watch(l, i > 0 || (p && l[0] && p.scene === l[0].id && b.classList.contains('main')) ? { i: i, t: p ? p.t : 0 } : 0);
    } else if (k === 'chapter') watch(films().filter(function (e) { return e.chapter === n; }), 0);
    else if (k === 'scene') { var id = b.getAttribute('data-id'), kd = b.getAttribute('data-kind'); l = list().filter(function (e) { return e.id === id && e.kind === kd; }); if (l[0] && b.getAttribute('data-end')) l[0].ending = b.getAttribute('data-end'); watch(l, 0); }
    else if (k === 'again') watch(ui.prog, 0);
    else if (k === 'eat') eat();
    else if (k === 'leave') { stopFilm(); ui.view = 'foyer'; render(); }
    else if (k === 'pause') { if (ui.reel) { ui.reel.pause(!ui.reel.paused); showBar(true); } }
    else if (k === 'prev' || k === 'next') { if (ui.reel) { ui.reel.go(k === 'prev' ? -1 : 1); showBar(true); } }
    else if (k === 'subs') { ui.subs = (ui.subs + 1) % 3; keepSubs(); }
    else if (k === 'help2') { ui.noHelp = !ui.noHelp; keepSubs(); }
    else if (k === 'full') { ui.full = !ui.full; ui.el.classList.toggle('full', ui.full); layout(true); showBar(true); }
  }
  function keepSubs() { var c = sv(); c.subs = ui.subs; c.noHelp = ui.noHelp; persist(); ui.el.classList.remove('sub0', 'sub1', 'sub2'); ui.el.classList.add('sub' + ui.subs); ui.el.classList.toggle('no-help', ui.noHelp || !helpShown()); subHTML(); showBar(true); }

  function open(done, o) {
    if (!build()) return false;
    if (ui.open) return false;
    var c = sv(); ui.done = typeof done === 'function' ? done : null; ui.focus = document.activeElement || null;
    ui.open = true; ui.view = 'foyer'; ui.order = null; ui.t = 0; ui.last = 0; ui.full = false; ui.kb = false; ui.msg = null; timers = []; ui.subs = clamp(num(c.subs, 0) | 0, 0, 2); ui.noHelp = !!c.noHelp; ui.hello = c.visits; c.visits++; persist();
    try { if (RB.paint && RB.paint.preload) RB.paint.preload(['cinema']); } catch (e) { log(e); }
    render(); sfx('cardflip'); loop();
    try { if (RB.bus && RB.bus.emit) RB.bus.emit('cinema', { open: true }); } catch (e2) { }
    if (o && o.quiet) return true;
    say(M(HELLO[ui.hello % HELLO.length]));
    return true;
  }
  function close() {
    if (!ui.open) return; stopFilm(); hush(); ui.open = false; ui.el.className = 'kino'; ui.$body.innerHTML = ''; ui.$bar.innerHTML = ''; ui.$sub.innerHTML = '';
    if (ui.raf && root.cancelAnimationFrame) root.cancelAnimationFrame(ui.raf); ui.raf = 0; ui.snack = null;
    try { if (RB.paint && RB.paint.release) RB.paint.release('cinema'); } catch (e) { }
    if (ui.room) { ui.room.width = 1; ui.room = null; ui.roomKey = ''; }
    try { if (RB.bus && RB.bus.emit) RB.bus.emit('cinema', { open: false }); } catch (e2) { }
    try { if (ui.focus && ui.focus.focus) ui.focus.focus(); } catch (e3) { }
    var d = ui.done; ui.done = null; if (d) { try { d(); } catch (e4) { log(e4); } }
  }
  // keyboard: everything stays in here while the cinema is open (not while an engine shows its own overlay)
  if (root.addEventListener) root.addEventListener('keydown', function (e) {
    if (!ui.open || (ui.relay && ui.view === 'hall' && e.code !== 'Escape')) return;
    var c = e.code || ''; e._rbUI = true; if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!ui.kb) { ui.kb = true; ui.el.classList.add('kb'); }
    if (c === 'Escape' || c === 'Backspace') { e.preventDefault(); if (ui.view === 'foyer') close(); else if (ui.view === 'hall' && ui.full) act('full'); else if (ui.view === 'counter' && ui.order) act('more'); else act('foyer'); return; }
    var d = /^(Digit|Numpad)([1-3])$/.exec(c), onB = document.activeElement && ui.el.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON';
    if (ui.view === 'hall' && !ui.end) {
      if (c === 'Space' && !e.repeat) { e.preventDefault(); act('pause'); return; }
      if (c === 'ArrowLeft' || c === 'ArrowRight') { e.preventDefault(); if (!e.repeat) act(c === 'ArrowLeft' ? 'prev' : 'next'); return; }
      if (c === 'KeyS') { act('subs'); return; } if (c === 'KeyF') { act('full'); return; } if (c === 'KeyE') { act('eat'); return; }
      showBar(true);
    }
    if (d) { var q = ui.$body.querySelectorAll(ui.view === 'foyer' ? '[data-k="hall"]' : '.opt')[+d[2] - 1]; if (q && !q.disabled) q.click(); return; }
    if (c === 'Tab' || /^Arrow/.test(c)) {
      e.preventDefault(); var L = Array.prototype.filter.call(ui.el.querySelectorAll('button'), function (b) { return !b.disabled && b.offsetParent !== null; }), i = L.indexOf(document.activeElement); if (!L.length) return;
      var g = L[i < 0 ? Math.max(0, L.indexOf(ui.el.querySelector('.main'))) : (i + ((c === 'Tab' ? e.shiftKey : /Left|Up/.test(c)) ? -1 : 1) + L.length) % L.length]; g.focus(); if (g.scrollIntoView) g.scrollIntoView({ block: 'nearest' }); return;
    }
    if ((c === 'Enter' || c === 'Space') && !onB) e.preventDefault();
  }, true);
  if (root.addEventListener) root.addEventListener('pointerdown', function () { if (ui.open && ui.kb) { ui.kb = false; ui.el.classList.remove('kb'); } }, true);
  if (HAS_DOM && document.addEventListener) document.addEventListener('visibilitychange', function () { if (ui.open && ui.reel && document.hidden && !ui.reel.paused) { ui.reel.pause(true); showBar(true); } });

  // =================================================================== pictures (1024 x 576; the baked painting, or this drawn version)
  var PW = 1024, PH = 576, SCR = { x: 212, y: 74, w: 600, h: 337.5 };
  function art(c, id, x, y, o) { try { return !!(RB.paint && RB.paint.drawArt && RB.paint.drawArt(c, 'cinema/' + id, x, y, o)); } catch (e) { return false; } }
  function poly(c, p, f) { c.fillStyle = f; c.beginPath(); for (var i = 0; i < p.length; i++) { if (i) c.lineTo(p[i][0], p[i][1]); else c.moveTo(p[i][0], p[i][1]); } c.closePath(); c.fill(); }
  function rect(c, x, y, w, h, f) { c.fillStyle = f; c.fillRect(x, y, w, h); }
  function oval(c, x, y, rx, ry, f, r) { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), r || 0, 0, TAU); c.fill(); }
  function foyerPic(c) {
    var i, x;
    if (art(c, 'foyer', 0, 0)) return;
    rect(c, 0, 0, PW, PH, '#2a1c16'); rect(c, 0, 170, PW, 190, '#3a4229'); poly(c, [[0, 0], [PW, 0], [PW, 60], [560, 176], [0, 176]], '#33201a');
    for (i = 0; i < 17; i++) { x = -260 + i * 62; poly(c, [[x, 0], [x + 30, 0], [170 + i * 25 + 11, 172], [170 + i * 25, 172]], i % 2 ? '#8a5a34' : '#a26c3e'); }
    poly(c, [[560, 176], [PW, 60], [PW, 98], [600, 190]], '#e9c88f');
    rect(c, 66, 176, 210, 186, '#6d432b'); rect(c, 66, 176, 210, 8, '#8a5836'); c.fillStyle = '#f4e6c8'; c.font = '700 58px "Russo One", sans-serif'; c.fillText('1·2', 84, 244); c.fillText('3', 224, 244); rect(c, 84, 262, 82, 5, '#f4e6c8'); rect(c, 218, 262, 42, 5, '#f4e6c8'); poly(c, [[74, 264.5], [90, 256], [90, 273]], '#f4e6c8'); poly(c, [[270, 264.5], [254, 256], [254, 273]], '#f4e6c8');
    rect(c, 300, 190, 58, 96, '#1a1412'); rect(c, 304, 194, 50, 88, '#c4602a'); oval(c, 329, 226, 16, 16, '#ffd98c'); poly(c, [[304, 282], [318, 250], [336, 268], [354, 246], [354, 282]], '#4a1f22');
    rect(c, 392, 190, 172, 150, '#fff0cf'); for (i = 0; i < 24; i++) rect(c, 400 + i % 6 * 27, 202 + Math.floor(i / 6) * 34, 21, 22, ['#d9533a', '#3f8f86', '#e8b23a', '#a3466a', '#7fa24a'][i * 7 % 5]);
    rect(c, 640, 186, 384, 120, '#4a2d1f'); rect(c, 660, 226, 200, 6, '#7a4d2e'); for (i = 0; i < 14; i++) rect(c, 664 + i * 14, 204, 9, 22, ['#a5482c', '#d8a43c', '#517a5a', '#e4cfa0'][i % 4]);
    rect(c, 884, 176, 112, 132, '#8f3322'); rect(c, 894, 188, 92, 86, '#ffe2a0'); for (i = 0; i < 40; i++) oval(c, 898 + hash(i) * 84, 250 + hash(i + 9) * 22, 6, 5, i % 3 ? '#fff3d0' : '#f0cf86');
    poly(c, [[0, 362], [PW, 362], [PW, PH], [0, PH]], '#4b3f3b'); for (i = 0; i < 9; i++) poly(c, [[80 + i * 90, 362], [84 + i * 90, 362], [i * 190 - 220, PH], [i * 190 - 232, PH]], '#352b2b');
    poly(c, [[0, 470], [150, 438], [330, 452], [420, 520], [260, PH], [0, PH]], '#d3a05c'); poly(c, [[0, 500], [120, 476], [250, 500], [160, PH], [0, PH]], '#e6bd7c');
    c.fillStyle = '#b87a48'; for (i = 0; i < 11; i++) { c.fillStyle = i % 2 ? '#6d4029' : '#b57747'; c.beginPath(); c.moveTo(470 + i * 7, 322 + i * 21); c.bezierCurveTo(560 + i * 6, 350 + i * 22, 700, 330 + i * 23, PW, 338 + i * 23); c.lineTo(PW, 360 + i * 23); c.bezierCurveTo(700, 352 + i * 23, 560 + i * 6, 372 + i * 22, 474 + i * 7, 342 + i * 21); c.fill(); }
    c.fillStyle = '#5d5550'; c.beginPath(); c.moveTo(456, 318); c.bezierCurveTo(560, 296, 760, 306, PW, 304); c.lineTo(PW, 336); c.bezierCurveTo(740, 340, 590, 356, 470, 332); c.fill();
  }
  function manPic(c, t, talk, mood) {                      // Pawlu behind the counter; mood: '' calm, 'greet', 'sell' (big laugh, head tilted)
    var b = Math.sin(t * 1.7) * 1.5, blink = (t * 0.27) % 1 > 0.96;
    if (art(c, 'pawlu_body', 808, 330 + b * 0.4)) {
      var tl = Math.sin(t * 0.8) * 0.03 + (talk ? Math.sin(t * 7) * 0.02 : 0);
      if (mood === 'sell') { tl = -0.11 + Math.sin(t * 5) * 0.015; b *= 1.6; }
      if (art(c, mood ? 'pawlu_' + mood : 'pawlu_head', 808, 211 + b, { rot: tl })) { if (blink && mood !== 'sell') art(c, 'pawlu_lids', 808, 211 + b, { rot: tl }); if (mood === 'greet' && talk && Math.sin(t * 17) > 0.1) art(c, 'pawlu_talk', 808, 211 + b, { rot: tl }); return; }
    }
    c.save(); c.translate(66, 0);
    poly(c, [[690, 330], [702, 236 + b], [742, 222 + b], [782, 236 + b], [796, 330]], '#7c2b22'); poly(c, [[718, 330], [722, 244 + b], [764, 244 + b], [768, 330]], '#e9d7ad');
    oval(c, 742, 192 + b, 27, 33, '#b97a4c'); poly(c, [[742, 160 + b], [770, 182 + b], [766, 214 + b], [744, 226 + b]], '#8d5438'); poly(c, [[714, 178 + b], [718, 156 + b], [766, 154 + b], [772, 176 + b]], '#e4d6bd');
    rect(c, 726, 184 + b, 10, blink ? 2 : 6, '#1c1010'); rect(c, 748, 184 + b, 10, blink ? 2 : 6, '#1c1010'); poly(c, [[720, 206 + b], [742, 199 + b], [764, 206 + b], [742, 212 + b]], '#e4d6bd'); if (talk && Math.sin(t * 17) > 0) oval(c, 742, 214 + b, 6, 4, '#3a1210');
    c.restore();
  }
  function hallPic(c) {
    var i; if (art(c, 'hall', 0, 0)) return;
    rect(c, 0, 0, PW, PH, '#1a1619'); poly(c, [[0, 0], [PW, 0], [840, 62], [184, 62]], '#272025'); for (i = 1; i < 6; i++) rect(c, i * 170 - 8, 20 + (i % 2) * 12, 22, 5, '#ffe3a8');
    poly(c, [[0, 0], [184, 62], [184, 430], [0, PH]], '#221c22'); poly(c, [[PW, 0], [840, 62], [840, 430], [PW, PH]], '#2a2226');
    [[40, 150], [96, 210], [70, 300], [130, 120], [984, 150], [928, 210], [954, 300], [894, 120]].forEach(function (q) { rect(c, q[0] - 4, q[1], 8, 64, '#c98d3e'); rect(c, q[0] - 2, q[1] + 4, 4, 56, '#ffd98c'); });
    rect(c, 184, 62, 656, 368, '#0c0a0d'); poly(c, [[184, 430], [840, 430], [PW, PH], [0, PH]], '#1d1719');
    for (var r = 0; r < 2; r++) for (i = 0; i < 9; i++) seatPic(c, 200 + i * 78 - r * 26 + (r ? -8 : 0), 432 + r * 34, 60 + r * 12, 66, '#a99a84', '#6b5f55');
  }
  function seatPic(c, x, y, w, h, a, b) { poly(c, [[x + w * 0.08, y + h], [x, y + h * 0.18], [x + w * 0.14, y], [x + w * 0.9, y + 1], [x + w, y + h * 0.2], [x + w * 0.94, y + h]], a); poly(c, [[x + w * 0.62, y + h], [x + w * 0.7, y + 2], [x + w * 0.9, y + 1], [x + w, y + h * 0.2], [x + w * 0.94, y + h]], b); }
  function frontPic(c) {
    if (art(c, 'front', 0, PH)) return;
    seatPic(c, -30, 486, 250, 130, '#c4632a', '#7c3520'); seatPic(c, 262, 506, 214, 110, '#c4632a', '#7c3520'); seatPic(c, 528, 506, 214, 110, '#b95a27', '#74301f'); seatPic(c, 800, 486, 250, 130, '#b95a27', '#74301f');
  }
  var CROWD = [{ id: 'guze', x: 306, y: 466 }, { id: 'gatto', x: 470, y: 452 }, { id: 'aaron', x: 700, y: 468 }, { id: 'signora', x: 604, y: 462 }];
  function crowdPic(c, t) {
    CROWD.forEach(function (q, i) {
      var j = ui.jump > 0 ? Math.abs(Math.sin((1 - ui.jump) * 9 + i)) * ui.jump * 13 : 0, x = q.x + Math.sin(t * (0.23 + i * 0.07) + i * 2) * 1.6 + (q.id === 'aaron' && ui.whisper && ui.whisper.on ? 9 : 0), y = q.y - j, rot = Math.sin(t * 0.31 + i * 1.7) * 0.03;
      if (art(c, 'reg_' + q.id, x, y + 34, { rot: rot })) return;
      c.save(); c.translate(x, y); c.rotate(rot);
      if (q.id === 'gatto') { poly(c, [[-15, 14], [-17, -12], [-9, -4], [9, -4], [17, -12], [15, 14]], '#3b2a24'); c.strokeStyle = '#3b2a24'; c.lineWidth = 6; c.beginPath(); c.moveTo(14, 14); c.quadraticCurveTo(34, 10 + Math.sin(t * 2) * 6, 30, -12); c.stroke(); }
      else { poly(c, [[-34, 36], [-28, 16], [-9, 10], [9, 10], [28, 16], [34, 36]], ['#2f4b63', '', '#3c3f2a', '#5a2f3c'][i]); oval(c, 0, -4, 16, 20, ['#4a3426', '', '#20160f', '#6f6058'][i]); if (q.id === 'guze') poly(c, [[-18, -8], [-15, -25], [14, -26], [18, -8]], '#2f4b63'); if (q.id === 'signora') oval(c, 0, -26, 10, 9, '#6f6058'); }
      c.restore();
    });
  }
  // the snack in the hand: k = how full (0..1); drawn in a 100 x 100 box, x, y = middle of the foot
  function drawSnack(c, id, x, y, s, k, flav) {
    var i, top = 's_' + id + '_top' + (id === 'gelato' && flav === 1 ? '1' : ''), hid = (1 - k) * 34; c.save(); c.translate(x, y); c.scale(s / 100, s / 100);
    if (art(c, 's_' + id, 0, 0)) {                          // painted: the body, and the part that gets less
      if (k > 0.02) {
        if (id === 'limonata') { var ly = lerp(-3, -76, k); c.save(); c.beginPath(); c.rect(-40, ly, 80, 90); c.clip(); art(c, top, 0, 0); c.restore(); }
        else if (id === 'gelato') { c.translate(0, -52); c.scale(0.45 + 0.55 * k, k); c.translate(0, 52); art(c, top, 0, 0); }
        else { c.save(); c.beginPath(); c.moveTo(-60, -130); c.lineTo(60, -130); c.lineTo(39, -72); c.quadraticCurveTo(0, id === 'chips' ? -70 : -60, -39, -72); c.closePath(); c.clip(); art(c, top, 0, hid); c.restore(); }
      }
      c.restore(); return;
    }
    if (id === 'popcorn') {
      for (i = 0; i < 34 * k; i++) { var px = (hash(i) - 0.5) * 62, py = -64 - hash(i + 40) * 26 * k * (1 - Math.abs(px) / 44) + (1 - k) * 26; oval(c, px, py, 7 + hash(i + 7) * 3, 6 + hash(i + 3) * 2, ['#fff3d2', '#f3d492', '#ffe6b0', '#dcae62'][i % 4], hash(i) * 3); }
      if (k <= 0) oval(c, 0, -66, 34, 7, '#4a1c16');
      poly(c, [[-37, -66], [37, -66], [28, 0], [-28, 0]], '#f2e2bd'); for (i = 0; i < 4; i++) poly(c, [[-33 + i * 19, -66], [-24 + i * 19, -66], [-19 + i * 14, 0], [-26 + i * 14, 0]], i === 3 ? '#8c2417' : '#b8351f'); poly(c, [[16, -66], [37, -66], [28, 0], [14, 0]], 'rgba(58,22,34,.3)');
    } else if (id === 'limonata') {
      poly(c, [[6, -70], [22, -98], [27, -96], [12, -68]], '#c8402a'); poly(c, [[-25, -70], [25, -70], [18, 0], [-18, 0]], 'rgba(226,240,224,.55)'); var ly = lerp(-4, -62, k); poly(c, [[-18 - 7 * (-ly / 70), ly], [18 + 7 * (-ly / 70), ly], [17, -3], [-17, -3]], '#f0c944'); poly(c, [[5, ly], [18 + 7 * (-ly / 70), ly], [17, -3], [6, -3]], '#c98f22'); if (k > 0.1 && flav !== 1) { rect(c, -12, ly + 5, 11, 10, '#fdf6d0'); rect(c, 3, ly + 9, 9, 9, '#f4e6b4'); } rect(c, -28, -73, 56, 5, '#fbf1da');
    } else if (id === 'gelato') {
      poly(c, [[-18, -44], [18, -44], [2, 0], [-2, 0]], '#c98742'); poly(c, [[4, -44], [18, -44], [2, 0]], '#8f5527'); var g = flav === 1 ? ['#f6e98e', '#d9bd4a'] : ['#b9cf83', '#7f9a4c']; if (k > 0.05) { oval(c, 0, -52, 22, 18 * Math.min(1, k * 1.8), g[0]); if (k > 0.5) { oval(c, 1, -72, 18, 16 * (k - 0.3) / 0.7, g[0]); oval(c, 8, -68, 8, 12 * (k - 0.3) / 0.7, g[1]); } oval(c, 11, -50, 9, 13 * Math.min(1, k * 1.8), g[1]); }
    } else {
      for (i = 0; i < 9 * k; i++) oval(c, (hash(i + 2) - 0.5) * 42, -70 - hash(i + 5) * 14 * k, 12, 7, i % 2 ? '#f0bd52' : '#d99232', hash(i) * 3); poly(c, [[-28, -66], [-20, -70], [-11, -65], [-2, -70], [8, -65], [18, -70], [28, -66], [25, 0], [-25, 0]], '#4f7a45'); poly(c, [[8, -65], [18, -70], [28, -66], [25, 0], [9, 0]], '#2f4f38'); oval(c, -2, -34, 15, 18, '#d8c25a'); for (i = 0; i < 9; i++) oval(c, -10 + i % 3 * 8, -44 + Math.floor(i / 3) * 10, 2, 2, '#8c7a2c');
    }
    c.restore();
  }

  // =================================================================== layout and the picture loop
  function layout(force) {
    var W = root.innerWidth || 844, Hh = root.innerHeight || 390, dpr = Math.min(2, root.devicePixelRatio || 1); if (W * Hh * dpr * dpr > 3.6e6) dpr = Math.max(1, Math.sqrt(3.6e6 / (W * Hh)));
    if (!force && W === ui.W && Hh === ui.H && dpr === ui.dpr) return;
    ui.W = W; ui.H = Hh; ui.dpr = dpr; var pt = W < Hh * 0.95, v = ui.view, k, ox, oy;
    ui.el.classList.toggle('pt', pt); ui.pt = pt;
    [ui.bg, ui.$fg].forEach(function (c) { var w = Math.round(W * dpr), h = Math.round(Hh * dpr); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } });
    if (v === 'hall') {
      k = pt ? W / 640 : Math.max(W / PW, Hh / PH); ox = W / 2 - 512 * k; oy = pt ? Hh * 0.36 - 243 * k : Math.min(0, Math.max(Hh - PH * k, -SCR.y * k * 0.62));
    } else { k = pt ? Math.max(W / 560, Hh * 0.56 / PH) : Math.max(W / PW, Hh / PH); ox = pt ? clamp(W / 2 - 700 * k, W - PW * k, 0) : (W - PW * k) / 2; oy = pt ? 0 : Math.min(0, (Hh - PH * k) * 0.35); }
    ui.V = { k: k, ox: ox, oy: oy };
    var r = { x: ox + SCR.x * k, y: oy + SCR.y * k, w: SCR.w * k, h: SCR.h * k };
    if (ui.full) { r.w = Math.min(W, Hh * 16 / 9); r.h = r.w * 9 / 16; r.x = (W - r.w) / 2; r.y = pt ? Hh * 0.3 - r.h / 2 : (Hh - r.h) / 2; }
    ui.rect = r; var st = ui.$screen.style; st.left = r.x + 'px'; st.top = r.y + 'px'; st.width = r.w + 'px'; st.height = r.h + 'px';
    st = ui.$sub.style; var fs = clamp(r.w * (pt ? 0.052 : 0.034), 15, 34) * (ui.subs === 1 ? 0.78 : 1);
    st.left = (pt ? 0 : r.x) + 'px'; st.width = (pt ? W : r.w) + 'px'; st.fontSize = fs + 'px';
    if (pt) { st.top = (ui.full ? r.y + r.h + 12 : oy + PH * k + 10) + 'px'; st.bottom = 'auto'; } else { st.top = 'auto'; st.bottom = Math.max(6, Hh - r.y - r.h + r.h * 0.082) + 'px'; }
    ui.seatY = pt && !ui.full && v === 'hall' ? Math.max(0, Hh - oy - PH * k - 4) : 0; ui.$snack.classList.toggle('seat', !!ui.seatY);
    ui.dirty = true; ui.roomKey = ''; freeSubs();
  }
  function set(c) { var V = ui.V, d = ui.dpr; c.setTransform(V.k * d, 0, 0, V.k * d, V.ox * d, V.oy * d); }
  function room() {                                        // the still part of the picture, painted once per size
    var ready = !!(RB.paint && RB.paint.art && (function () { try { var a = RB.paint.art(ui.view === 'hall' ? 'cinema/hall' : 'cinema/foyer'); return a && a.ready; } catch (e) { return false; } })()), key = ui.view === 'hall' ? 'h' : 'f', k = key + ui.W + 'x' + ui.H + 'x' + ui.dpr + ready;
    if (ui.roomKey === k) return ui.room;
    if (!ui.room) ui.room = mk(1, 1); ui.room.width = ui.bg.width; ui.room.height = ui.bg.height; ui.roomKey = k;
    var c = ui.room.getContext('2d'); c.fillStyle = key === 'h' ? '#120e12' : '#1c1310'; c.fillRect(0, 0, ui.room.width, ui.room.height); set(c); if (key === 'h') hallPic(c); else foyerPic(c);
    if (ui.pt) { c.setTransform(ui.dpr, 0, 0, ui.dpr, 0, 0); var b = ui.V.oy + PH * ui.V.k, g; if (key === 'h') { g = c.createLinearGradient(0, ui.V.oy, 0, ui.V.oy + 60); g.addColorStop(0, '#120e12'); g.addColorStop(1, 'rgba(18,14,18,0)'); c.fillStyle = g; c.fillRect(0, ui.V.oy - 1, ui.W, 61); } g = c.createLinearGradient(0, b - 70, 0, b); g.addColorStop(0, 'rgba(24,16,16,0)'); g.addColorStop(1, key === 'h' ? '#120e12' : '#1c1310'); c.fillStyle = g; c.fillRect(0, b - 70, ui.W, 71); }
    return ui.room;
  }
  var LAMPS = [[34, 128, 70], [84, 216, 58], [136, 140, 46], [52, 330, 66], [128, 310, 44], [992, 104, 72], [944, 196, 58], [890, 128, 46], [898, 286, 48]];      // as painted in art-src/cinema/hall.js
  function draw(dt) {
    var c = ui.bg.getContext('2d'), t = ui.t, tw = Math.floor(t * 12) / 12, i, still = calm();
    if (ui.full && ui.view === 'hall') { if (ui.dirty) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, ui.bg.width, ui.bg.height); ui.$fg.getContext('2d').setTransform(1, 0, 0, 1, 0, 0); ui.$fg.getContext('2d').clearRect(0, 0, ui.$fg.width, ui.$fg.height); ui.dirty = false; } return; }
    if (tw === ui.tw && !ui.dirty) return; ui.tw = tw; ui.dirty = false;                    // rooms move on twos: 12 pictures a second
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(room(), 0, 0); set(c);
    if (ui.view !== 'hall') {
      var od = ui.order, mk1 = ui.view + (od ? od.id + od.step : ''); if (mk1 !== ui.moodK) { ui.moodK = mk1; ui.moodT = tw; }
      var mt = tw - ui.moodT, mood = od && od.step >= od.steps.length ? 'sell' : (mt < (od ? 2.6 : 5) && (od || ui.view !== 'hall') ? 'greet' : '');
      manPic(c, tw, mt < 2.4, mood); foyerFront(c);
      if (!still) for (i = 0; i < 9; i++) { var pt = (tw * (0.9 + hash(i) * 0.6) + hash(i + 4)) % 1; if (pt < 0.7) oval(c, 940 + (hash(i + Math.floor(tw + i)) - 0.5) * 60 * pt * 1.3, 252 - Math.sin(pt / 0.7 * Math.PI) * 44 * hash(i + 2), 4.5, 4, i % 2 ? '#fff6dc' : '#f3d28c'); }
      motes(c, tw, still ? 0 : 22, 'rgba(255,214,140,', 0, 60, PW, 420);
      return;
    }
    // the hall: the light goes down, then the film lights it
    var L = ui.light, g = ui.glow, a, V = ui.V, W = ui.bg.width, Hh = ui.bg.height;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgb(' + g.map(function (q, j) { return Math.round(lerp(clamp(34 + q * 0.62, 0, 215), [255, 240, 214][j], L)); }).join(',') + ')'; c.fillRect(0, 0, W, Hh); c.globalCompositeOperation = 'source-over';
    // the wall lamps keep their own amber: the film colours seats, heads and floor
    if (L < 1) { var rm = ui.room, dk = V.k * ui.dpr, lx = V.ox * ui.dpr, ly = V.oy * ui.dpr; c.globalAlpha = (1 - L) * 0.47; LAMPS.forEach(function (q) { var w = q[2] * 0.155, x = lx + (q[0] - w) * dk, y = ly + q[1] * dk, ww = w * 2 * dk, hh = q[2] * dk; if (x < 0) { ww += x; x = 0; } if (y < 0) { hh += y; y = 0; } ww = Math.min(ww, W - x); hh = Math.min(hh, Hh - y); if (ww > 1 && hh > 1) c.drawImage(rm, x, y, ww, hh, x, y, ww, hh); });
      c.globalAlpha = 1; set(c); c.globalCompositeOperation = 'lighter'; LAMPS.forEach(function (q) { var y = q[1] + q[2] / 2, g2 = c.createRadialGradient(q[0], y, 2, q[0], y, q[2] * 1.15); g2.addColorStop(0, 'rgba(255,158,62,' + (0.22 * (1 - L)).toFixed(3) + ')'); g2.addColorStop(0.4, 'rgba(230,120,40,' + (0.1 * (1 - L)).toFixed(3) + ')'); g2.addColorStop(1, 'rgba(200,90,30,0)'); c.fillStyle = g2; c.fillRect(q[0] - 90, y - 90, 180, 180); }); c.globalCompositeOperation = 'source-over'; }
    set(c); a = (1 - L) * 0.5; c.globalCompositeOperation = 'lighter';
    poly(c, [[470, PH + 20], [554, PH + 20], [SCR.x + SCR.w, SCR.y], [SCR.x, SCR.y]], 'rgba(' + g.map(function (q) { return Math.round(q * 0.75); }).join(',') + ',' + (a * 0.16).toFixed(3) + ')');      // the beam of the projector
    if (!still) motes(c, tw, 34, 'rgba(' + g.map(function (q) { return Math.round(clamp(q * 0.8 + 60, 0, 255)); }).join(',') + ',', SCR.x + 40, 90, SCR.w - 80, 440, a + 0.1);
    c.globalCompositeOperation = 'source-over';
    var f = ui.$fg.getContext('2d'); f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, W, Hh); set(f);
    var shade = function (a, k) { f.globalCompositeOperation = 'source-atop'; f.fillStyle = 'rgba(' + g.map(function (q) { return Math.round(q * k + 8); }).join(',') + ',' + ((1 - L) * a).toFixed(3) + ')'; f.fillRect(-900, 0, 2900, 1500); f.globalCompositeOperation = 'source-over'; };
    crowdPic(f, still ? 0 : tw); shade(0.66, 0.2);          // the regulars sit in front of the screen, dark against its light
    frontPic(f); shade(0.35, 0.12);
    if (ui.whisper && ui.whisper.on) bubble(f, 712, 486, M(ui.whisper.w));
    void V;
  }
  function foyerFront(c) { if (!art(c, 'counter', 0, PH)) { /* the drawn version has the counter in front already */ c.save(); c.beginPath(); c.rect(440, 296, 600, 290); c.clip(); foyerCounter(c); c.restore(); } }
  function foyerCounter(c) {
    var i; for (i = 0; i < 11; i++) { c.fillStyle = i % 2 ? '#6d4029' : '#b57747'; c.beginPath(); c.moveTo(470 + i * 7, 322 + i * 21); c.bezierCurveTo(560 + i * 6, 350 + i * 22, 700, 330 + i * 23, PW, 338 + i * 23); c.lineTo(PW, 360 + i * 23); c.bezierCurveTo(700, 352 + i * 23, 560 + i * 6, 372 + i * 22, 474 + i * 7, 342 + i * 21); c.fill(); }
    c.fillStyle = '#5d5550'; c.beginPath(); c.moveTo(456, 318); c.bezierCurveTo(560, 296, 760, 306, PW, 304); c.lineTo(PW, 336); c.bezierCurveTo(740, 340, 590, 356, 470, 332); c.fill(); poly(c, [[470, 316], [620, 304], [PW, 306], [PW, 311], [640, 311]], '#a9988a');
  }
  function motes(c, t, n, col, x0, y0, w, h, a) { for (var i = 0; i < n; i++) { var x = x0 + (hash(i) * w + t * (4 + 7 * hash(i + 3))) % w, y = y0 + (hash(i + 7) * h + Math.sin(t * 0.4 + i) * 14 + h) % h, s = 0.8 + 1.7 * hash(i + 5), r = t * 0.7 + i; c.fillStyle = col + ((a == null ? 0.45 : a) * (0.4 + 0.6 * hash(i + 9))).toFixed(3) + ')'; c.beginPath(); c.moveTo(x + Math.cos(r) * s, y + Math.sin(r) * s); c.lineTo(x + Math.cos(r + 2.2) * s, y + Math.sin(r + 2.2) * s); c.lineTo(x + Math.cos(r + 4) * s, y + Math.sin(r + 4) * s); c.fill(); } }
  function bubble(c, x, y, s) {
    var k = ui.pt ? 1.25 : 1; c.save(); c.translate(x, y); c.scale(k, k); c.font = '600 15px Rubik, sans-serif'; var w = Math.min(330, c.measureText(s).width) + 22; c.translate(ui.pt ? -w + 60 : -w / 2, 0);
    var q = ui.pt ? w - 60 / k : w * 0.5; poly(c, [[2, -1], [q - 13, 0], [q - 2, -13], [q + 9, 0], [w - 3, 1], [w, 29], [0, 31]], '#f6e6c1');      // over the seats, the tip points up to Aaron
    c.fillStyle = '#2b1709'; c.fillText(s, 11, 20, w - 20); c.restore();
  }
  function snackPic(dt) {
    var s = ui.snack; if (!s || ui.view !== 'hall') return; var cv = ui.$snack.firstChild, c = cv.getContext('2d'), k = s.hit ? clamp(1 - (ui.t - s.hit) * 4, 0, 1) : 0;
    var lk = Math.round(ui.light * 6) + '/' + ui.glow.map(function (q) { return Math.round(q / 26); }).join(','); if (s.shown === s.left && !s.crumbs.length && !k && s.lk === lk) return; s.shown = s.left; s.lk = lk;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 220, 260); c.setTransform(2.2, 0, 0, 2.2, 0, 0); drawSnack(c, s.id, 50 + Math.sin(ui.t * 40) * k * 2, 114 - k * 3, 96 + s.z * 8, s.left, s.flav);
    var n = 1 - ui.light, g = ui.glow, gr, f = function (a, b, m) { return 'rgba(' + g.map(function (q, i) { return Math.round(clamp(q * a + b[i], 0, 255)); }).join(',') + ',' + (m * n).toFixed(3) + ')'; };
    if (n > 0.02) {                                        // in the dark it takes the light of the room: cool shadow to the right, a bright edge towards the screen
      c.save(); c.globalCompositeOperation = 'source-atop'; gr = c.createLinearGradient(8, 20, 96, 96); gr.addColorStop(0, f(0.3, [40, 34, 44], 0.3)); gr.addColorStop(0.42, f(0.16, [22, 20, 38], 0.6)); gr.addColorStop(1, f(0.08, [10, 9, 24], 0.86)); c.fillStyle = gr; c.fillRect(0, 0, 100, 120);
      gr = c.createLinearGradient(6, 0, 34, 6); gr.addColorStop(0, f(0.7, [110, 104, 100], 0.75)); gr.addColorStop(1, f(0.7, [110, 104, 100], 0)); c.globalCompositeOperation = 'source-atop'; c.fillStyle = gr; c.fillRect(0, 0, 40, 120); gr = c.createLinearGradient(0, 14, 0, 40); gr.addColorStop(0, f(0.7, [110, 104, 100], 0.6)); gr.addColorStop(1, f(0.7, [110, 104, 100], 0)); c.fillStyle = gr; c.fillRect(0, 0, 100, 42); c.restore();
    }
    s.crumbs = s.crumbs.filter(function (q) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 260 * dt; if (q.t > 0.6) return false; oval(c, q.x, q.y, 2.6, 2.2, s.id === 'limonata' ? '#cfe6d2' : '#ffe9b8'); return true; });
    ui.$snack.classList.toggle('gone', s.left <= 0);
  }
  var tiny = null;
  function filmLight() {                                   // the mean colour of the film lights the room
    if (!ui.reel) return; if (!tiny) { tiny = mk(4, 2); tiny.x = tiny.getContext('2d', { willReadFrequently: true }); }
    try { tiny.x.drawImage(ui.$film, 0, 0, 4, 2); var d = tiny.x.getImageData(0, 0, 4, 2).data, r = [0, 0, 0], i; for (i = 0; i < 32; i++) if (i % 4 < 3) r[i % 4] += d[i] / 8; for (i = 0; i < 3; i++) ui.glow[i] += (clamp(r[i] * 1.35, 0, 255) - ui.glow[i]) * 0.35; } catch (e) { }
  }
  function frame(dt) {
    var i, r = ui.reel; ui.t += dt; layout(false);
    for (i = 0; i < timers.length; i++) if (timers[i].t <= ui.t) { var q = timers.splice(i--, 1)[0]; q.fn(); if (!ui.open) return; }
    if (ui.view === 'hall') {
      var dark = !ui.end && !(r && r.paused); ui.light = clamp(ui.light + (dark ? -dt / 1.5 : dt / 1.2), r && r.paused ? 0 : 0, r && r.paused ? 0.3 : 1);
      if (ui.start && (ui.wait -= dt) <= 0) rollFilm();
      if (ui.reel) { ui.reel.step(dt); r = ui.reel; if (r) { ui.fl = (ui.fl || 0) + 1; if (ui.fl % 6 === 0 && !ui.full) filmLight(); saveT += dt; if (saveT > 12 && ui.cur && !r.paused && !r.over) keepPos(ui.cur, r.t); } }
      if (ui.jump > 0) ui.jump = Math.max(0, ui.jump - dt * 0.8);
      if (ui.whisper) { if (ui.line || (ui.barT > 0 && !ui.pt)) {      // never beside a sentence of the film, never under the controls
        if (ui.whisper.on) ui.whisper = null; } else if (!ui.whisper.on && ui.t > ui.whisper.t) { ui.whisper.on = true; ui.whisper.t = ui.t + 3.4; } else if (ui.whisper.on && ui.t > ui.whisper.t) ui.whisper = null; }
      if (ui.barT > 0 && !(r && r.paused)) { ui.barT -= dt; if (ui.barT <= 0) { ui.$bar.className = 'kn-bar'; freeSubs(); } }
      if (ui.barT > 0 && Math.floor(ui.t * 4) !== ui.b4) { ui.b4 = Math.floor(ui.t * 4); barLine(); }
      snackPic(dt);
    }
    draw(dt);
  }
  function loop() {
    if (!root.requestAnimationFrame) return;
    ui.raf = root.requestAnimationFrame(function f(now) {
      if (!ui.open) return; ui.raf = root.requestAnimationFrame(f);
      var dt = ui.last ? Math.min(0.1, (now - ui.last) / 1000) : 0.016; ui.last = now;
      try { frame(dt); ui.bad = 0; } catch (e) { log(e); if (++ui.bad > 10) { ui.bad = 0; close(); } }      // a drawing error must never trap the player in here
    });
  }

  // =================================================================== API
  // =================================================================== THINGS FOR SINGLE STORY PICTURES, drawn here and handed to the stage (RB.storyLevels.addArt)
  // props: middle of a box of 100 units, ground at +46. colossi: in the picture of W x 720. What does not move is painted once and kept.
  var pics = {};
  function still(key, x, y, w, h, q, fn) {              // box x, y, w, h painted once with q pixels per unit
    var p = pics[key]; if (!p) { p = pics[key] = mk(w * q, h * q); var g = p.getContext('2d'); if (g && g.setTransform) { g.setTransform(q, 0, 0, q, -x * q, -y * q); g.lineCap = g.lineJoin = 'round'; fn(g); } }
    return function (c) { c.drawImage(p, x, y, w, h); };
  }
  function fillP(c, l, col) { c.fillStyle = col; c.beginPath(); for (var i = 0; i < l.length; i += 2) c.lineTo(l[i], l[i + 1]); c.closePath(); c.fill(); }
  function ball(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function stroke(c, l, col, w) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (var i = 0; i < l.length; i += 2) c.lineTo(l[i], l[i + 1]); c.stroke(); }
  function shine(c, x, y, r, col, a) { var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(0.45, 'rgba(' + col + ',' + a * 0.4 + ')'); g.addColorStop(1, 'rgba(' + col + ',0)'); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore(); }
  function brush(c, x, y, w, h, n, seed, cols, len) { for (var i = 0; i < n; i++) { var a = hash(seed + i * 1.7), b = hash(seed + i * 3.1), l = len * (0.5 + hash(seed + i * 5.3)); c.strokeStyle = cols[i % cols.length]; c.lineWidth = len * (0.08 + 0.12 * hash(seed + i * 7.7)); c.beginPath(); c.moveTo(x + a * w, y + b * h); c.lineTo(Math.min(x + w, x + a * w + l), y + b * h + l * 0.12); c.stroke(); } }
  // a dial that is lit from behind: warm glass, dark figures; h = hour (decimals allowed)
  function dial(c, x, y, r, h, key) {
    shine(c, x, y, r * 2.3, '255,196,104', 0.5);
    var A = RB.paint, D = ['special/clk_dial', 'special/clk_h', 'special/clk_m'];      // the painted dial (art-src/special/things.js), else the drawing below
    if (A && A.art && A.drawArt && RB.artIndex && D.every(function (id) { return RB.artIndex[id] && A.art(id).ready; })) { D.forEach(function (id, i) { A.drawArt(c, id, x, y, { scale: r / 46 / 4.4, rot: i ? (i > 1 ? h : h / 12) * TAU : 0 }); }); shine(c, x, y, r * 0.95, '255,232,170', 0.3); return; }
    still(key, -106, -106, 212, 212, 3, function (g) {
      ball(g, 0, 0, 104, '#3d2415'); ball(g, 0, 0, 100, '#a8732c'); ball(g, 0, 0, 93, '#5d371a'); var q = g.createRadialGradient(-14, -18, 6, 0, 0, 90); q.addColorStop(0, '#fffbe6'); q.addColorStop(0.55, '#ffe2a0'); q.addColorStop(1, '#e9a552'); ball(g, 0, 0, 89, q);
      g.save(); g.beginPath(); g.arc(0, 0, 89, 0, TAU); g.clip(); brush(g, -90, -90, 180, 180, 130, 4, ['rgba(255,250,224,.3)', 'rgba(214,136,58,.16)', 'rgba(255,226,160,.3)'], 34); g.restore();
      for (var i = 0; i < 60; i++) { var a = i * TAU / 60, b = i % 5 ? 0.9 : 0.72; stroke(g, [Math.sin(a) * 84, -Math.cos(a) * 84, Math.sin(a) * 92 * b, -Math.cos(a) * 92 * b], '#4a2a15', i % 15 ? (i % 5 ? 1.4 : 5) : 8.5); }
      g.strokeStyle = '#7a4a22'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 58, 0, TAU); g.stroke(); stroke(g, [-72, -72, -60, -84, -40, -95], 'rgba(255,232,170,.8)', 4);
    });
    c.save(); c.translate(x, y); c.scale(r / 104, r / 104); c.lineCap = 'round'; c.imageSmoothingEnabled = true; c.drawImage(pics[key], -106, -106, 212, 212);
    var H1 = h * TAU / 12, M1 = (h - Math.floor(h)) * TAU; [[H1, 46, 9.5], [M1, 72, 6]].forEach(function (k) { stroke(c, [-Math.sin(k[0]) * 12, Math.cos(k[0]) * 12, Math.sin(k[0]) * k[1], -Math.cos(k[0]) * k[1]], '#2a160c', k[2]); }); ball(c, 0, 0, 7.5, '#8c2a1c'); c.restore();
  }
  function beast(c, how, a, t) { if (RB.paint && RB.paint.drawArt) RB.paint.drawArt(c, 'close/elefante_' + how, 0, 46 + (calm() ? 0 : Math.sin(t * 1.3) * 0.25), { scale: 0.128, alpha: a }); }
  // one coil of cable with a brass plug
  function coil(g, x, y, k, d, m, l) {
    g.save(); g.translate(x, y); g.scale(k, k); var i; stroke(g, [36, -18, 52, -30, 58, -46, 48, -58], d, 11); stroke(g, [36, -18, 52, -30, 58, -46, 48, -58], m, 7.5);
    for (i = 0; i < 5; i++) [[d, 14, 0], [m, 10, -0.6], [l, 2.6, -3.4]].forEach(function (q) { g.strokeStyle = q[0]; g.lineWidth = q[1]; g.beginPath(); g.ellipse(0, 30 - i * 11 + q[2], 42 - i * 1.4, 12, 0, q[2] < -1 ? 3.5 : 0, q[2] < -1 ? 5.6 : TAU); g.stroke(); });
    fillP(g, [40, -52, 52, -66, 44, -73, 31, -60], '#6b431c'); fillP(g, [40, -55, 49, -65, 44, -70, 34, -60], '#d9a441'); stroke(g, [38, -68, 29, -78], '#f0cf83', 4); stroke(g, [44, -73, 36, -84], '#f0cf83', 4); g.restore();
  }
  var ART = {
    pics: { elephant_asleep: ['close/elefante_sleep'], elephant_awake: ['close/elefante_awake'], elephant_wakes: ['close/elefante_sleep', 'close/elefante_awake'], tin_dragon: ['close/drago'], church_clocks: ['world/church', 'special/clk_dial', 'special/clk_h', 'special/clk_m'], clock_lit: ['special/clk_dial', 'special/clk_h', 'special/clk_m'] },
    props: {
      // the red cable in front, the black one behind it
      cables: function (c) { still('cables', -110, -90, 220, 150, 5, function (g) { coil(g, 40, -4, 0.76, '#0d0c12', '#2b2a36', '#7c7f96'); coil(g, -34, 8, 0.94, '#5a0f12', '#c62a24', '#ff9a78'); })(c); },
      // the iron elephant (pictures close/elefante_*, foot line on the ground, he looks to the left): asleep, awake, and standing up
      elephant_asleep: function (c, t) { beast(c, 'sleep', 1, t); },
      elephant_awake: function (c, t) { beast(c, 'awake', 1, t); },
      elephant_wakes: function (c, t) { var u = calm() ? 1 : Math.max(0, Math.min(1, (t - 0.7) / 0.35)); var up = RB.paint && RB.paint.art && RB.paint.art('close/elefante_awake').ready; if (u < 1 || !up) beast(c, 'sleep', 1, t); if (u > 0) beast(c, 'awake', u, t); },
      // the front of a big old engine in the dark: first only the lamp, then it comes closer
      train_front: function (c, t) {
        var u = Math.min(1, t / 3), k = 0.72 + 0.28 * u, f = 0.92 + 0.08 * Math.sin(t * 17); c.save(); c.translate(0, 46); c.scale(k, k); c.translate(0, -46);
        still('front', -60, -70, 120, 120, 6, function (g) {
          fillP(g, [-44, 30, 44, 30, 54, 46, -54, 46], '#17100e'); fillP(g, [-36, -18, 36, -18, 40, 32, -40, 32], '#1d1513'); ball(g, 0, -10, 37, '#120c0b'); ball(g, 0, -10, 33, '#33241d'); ball(g, 0, -10, 26, '#251a16'); brush(g, -28, -36, 56, 52, 60, 77, ['rgba(120,78,44,.35)', 'rgba(14,9,8,.4)'], 13);
          fillP(g, [-9, -46, -13, -64, 13, -64, 9, -46], '#17100e'); fillP(g, [-15, -66, 15, -66, 13, -61, -13, -61], '#3a2820'); ball(g, -34, 24, 7, '#4a3324'); ball(g, 34, 24, 7, '#4a3324'); for (var i = -3; i < 4; i++) stroke(g, [i * 5, 30, i * 13, 45], '#4a3324', 2.4);
          for (i = 0; i < 12; i++) ball(g, Math.sin(i * TAU / 12) * 29.5, -10 - Math.cos(i * TAU / 12) * 29.5, 1.5, '#6b4a30');
        })(c);
        shine(c, 0, -12, 95 * (0.6 + 0.4 * u), '255,214,130', 0.75 * f); ball(c, 0, -12, 12, '#a8732c'); ball(c, 0, -12, 10, '#ffeec0'); ball(c, 0, -12, 6, '#fffdf2'); c.restore();
      },
      // the Sunday train: a small steam engine and three full carriages, children wave from the windows
      train_people: function (c, t, o) {
        still('train', -420, -80, 760, 134, 3, function (g) {
          var i, k; for (i = 0; i < 3; i++) { k = -410 + i * 178; fillP(g, [k, -44, k + 168, -44, k + 168, 30, k, 30], '#6e2f22'); fillP(g, [k - 4, -44, k + 6, -58, k + 162, -58, k + 172, -44], '#3a2320'); brush(g, k + 2, -42, 160, 70, 70, i * 9 + 2, ['rgba(168,84,50,.5)', 'rgba(60,22,22,.4)', 'rgba(206,124,70,.35)'], 26); fillP(g, [k, 8, k + 168, 8, k + 168, 12, k, 12], '#d9a441'); fillP(g, [k + 168, 18, k + 178, 18, k + 178, 24, k + 168, 24], '#241815'); }
          fillP(g, [126, -58, 188, -58, 188, 30, 126, 30], '#2f4a44'); fillP(g, [120, -64, 194, -64, 190, -56, 124, -56], '#241815'); fillP(g, [188, -26, 296, -26, 306, -16, 306, 22, 188, 26], '#35564e'); fillP(g, [188, -26, 296, -26, 304, -18, 188, -15], '#5d8474'); brush(g, 128, -24, 174, 46, 60, 40, ['rgba(120,164,140,.35)', 'rgba(20,32,32,.4)'], 22);
          fillP(g, [264, -26, 260, -60, 254, -68, 288, -68, 282, -60, 280, -26], '#241815'); fillP(g, [214, -26, 218, -40, 234, -40, 238, -26], '#c8953c'); fillP(g, [306, 12, 330, 36, 306, 36], '#241815'); ball(g, 308, -6, 8, '#ffe9b0'); fillP(g, [138, -46, 176, -46, 176, -18, 138, -18], '#ffdf9a');
        })(c);
        var i, j, x, w, a = o && o.frozen ? 0 : t * 1;
        for (i = 0; i < 3; i++) for (j = 0; j < 4; j++) {       // light in the windows, people as shadows
          x = -410 + i * 178 + 10 + j * 39; fillP(c, [x, -36, x + 31, -36, x + 31, 0, x, 0], '#ffe3a0'); var kid = (i + j) % 2 === 0, hy = kid ? -13 : -20, r = kid ? 6.4 : 7.4, hx = x + 13 + 4 * hash(i * 7 + j);
          c.save(); c.beginPath(); c.rect(x, -46, 34, 46); c.clip(); ball(c, hx, hy + Math.sin(a * 3 + i + j * 2) * 0.8, r, '#3a1a16'); fillP(c, [hx - 11, 2, hx - 8, hy + r, hx + 8, hy + r, hx + 11, 2], '#3a1a16'); if (!kid) fillP(c, [hx - 11, hy - 4, hx + 11, hy - 4, hx + 7, hy - 6, hx + 5, hy - 13, hx - 5, hy - 13, hx - 7, hy - 6], '#3a1a16'); c.restore();
          if (kid) { w = Math.sin(a * 7 + i * 2 + j) * 0.5; c.lineCap = 'round'; stroke(c, [hx + 7, -2, hx + 14, -12, hx + 14 + Math.sin(w) * 13, -12 - Math.cos(w) * 15], '#3a1a16', 4.6); ball(c, hx + 14 + Math.sin(w) * 15, -13 - Math.cos(w) * 17, 3.6, '#3a1a16'); }
        }
        for (i = 0; i < 10; i++) { x = [-380, -272, -202, -94, -24, 84, 146, 204, 248, 288][i]; w = i > 5 ? 16 : 13; ball(c, x, 46 - w, w, '#1c1210'); ball(c, x, 46 - w, w * 0.62, '#8a5a34'); for (j = 0; j < 3; j++) { var q = a * 5 + j * TAU / 6; stroke(c, [x - Math.cos(q) * w * 0.8, 46 - w - Math.sin(q) * w * 0.8, x + Math.cos(q) * w * 0.8, 46 - w + Math.sin(q) * w * 0.8], '#1c1210', 2.4); } }
        for (i = 0; i < 9; i++) { w = (a * 0.35 + i / 9) % 1; c.globalAlpha = 0.5 * (1 - w); ball(c, 270 - w * 190, -78 - w * 52 - 8 * hash(i), 9 + w * 26, i % 2 ? '#f6e6c4' : '#dcc39a'); } c.globalAlpha = 1;
      }
    },
    colossi: {
      // a column of smoke far away on the coast, bent by the wind
      smoke_far: function (c, W, t) {
        var x = W * 0.74, y = 452, i, k, u, a = calm() ? 0 : t * 0.03, C = ['#574a50', '#77656a', '#a08a84']; shine(c, x, y, 70, '255,140,50', 0.5);
        for (k = 0; k < 3; k++) for (i = 0; i < 22; i++) { u = (i / 22 + a) % 1; c.globalAlpha = 0.86 * Math.min(1, u * 14) * Math.pow(1 - u, 0.7); ball(c, x + 170 * u * u + Math.sin(i * 2.4 + u * 9) * (3 + 12 * u) - k * (2 + 7 * u), y - u * 350 - k * (2 + 6 * u), (7 + 44 * Math.pow(u, 0.8) * (0.8 + 0.4 * hash(i * 3.7))) * [1, 0.72, 0.4][k], C[k]); } c.globalAlpha = 1;
      },
      // the tin dragon behind the wall: rises slowly, looks to the left
      tin_dragon: function (c, W, t) { var u = calm() ? 1 : 1 - Math.pow(1 - Math.min(1, t / 2.4), 3), k = Math.min(0.6, W / 1250); shine(c, W * 0.6, 300, 420, '255,150,60', 0.32 * u); if (RB.paint && RB.paint.drawArt) RB.paint.drawArt(c, 'close/drago', W * 0.62, 600 + (1 - u) * 330, { scale: k }); },
      // the giant clock, lit from inside
      clock_lit: function (c, W, t, tm, sh) { var h = sh && sh.hour; dial(c, W * 0.62, 262, 196, h != null ? h : 10.4 + t * 0.02, 'dial'); },
      // the church of Mosta: two towers, two clocks. The left one stands still, the right one runs (fast, so that one can see it)
      church_clocks: function (c, W, t, tm) {
        var k = Math.min(2.62, (W / 2 - 14) / 100), x = W < 900 ? W / 2 : W * 0.6, y = 640, night = tm && tm.land < 0.6; shine(c, x, 330, 560, night ? '120,150,220' : '255,214,150', 0.28);
        if (!(RB.paint && RB.paint.drawArt && RB.paint.drawArt(c, 'world/church', x, y, { scale: k, tint: night ? '#16244e' : (tm && tm.amb) || '#c9a070', tintA: night ? 0.5 : 0.1 }))) fillP(c, [x - 250, y, x - 250, y - 520, x - 160, y - 520, x - 160, y - 400, x + 160, y - 400, x + 160, y - 520, x + 250, y - 520, x + 250, y], '#2c3a5e');
        dial(c, x - 76 * k, y - 104 * k, 22 * k, 1, 'dial'); dial(c, x + 74 * k, y - 104 * k, 22 * k, 1.2 + (calm() ? 0 : t * 0.16), 'dial');
      }
    }
  };
  try { if (RB.storyLevels && RB.storyLevels.addArt) RB.storyLevels.addArt(ART); } catch (e) { log(e); }

  RB.film = {
    list: list, joins: joins, join: join, Reel: Reel,
    // opens the cinema and runs the entries (or ids) at once; onEnd after the last picture
    play: function (entries, o) {
      o = o || {}; var l = (entries || films()).map(function (e) { return typeof e === 'string' ? list({ all: true }).filter(function (q) { return q.id === e; })[0] : e; }).filter(Boolean);
      if (!l.length || (!ui.open && !open(null, { quiet: true }))) return false;
      ui.extDone = o.onEnd || null; ui.full = o.full !== false; watch(l, 0); return true;
    }
  };
  RB.cinema = {
    open: open, close: close, isOpen: function () { return ui.open; }, tick: rideTick, snacks: SNACKS, bonus: BONUS,
    texts: { ui: TXT, hello: HELLO, whisper: WHISPER, odd: ODD3 }, _ui: ui, _act: function (k, d) { act(k, { getAttribute: function (n) { return d && d[n.slice(5)] != null ? d[n.slice(5)] : null; }, classList: { contains: function () { return false; } } }); }, _frame: frame, _snack: drawSnack
  };
})();
