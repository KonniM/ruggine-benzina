/* core.js (v2 "Massif") — namespace, event bus, utils, save store + v1 migration, input, ride/trip session controller, main loop */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  var HAS_DOM = (typeof document !== 'undefined');

  // ------------------------------------------------------------------ bus
  var handlers = {};
  RB.bus = {
    on: function (evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); },
    off: function (evt, fn) {
      var l = handlers[evt]; if (!l) return;
      var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1);
    },
    emit: function (evt, data) {
      var l = handlers[evt]; if (!l) return;
      l = l.slice();
      for (var i = 0; i < l.length; i++) {
        try { l[i](data); } catch (e) { if (root.console) console.error('[bus ' + evt + ']', e); }
      }
    }
  };

  // ------------------------------------------------------------------ util
  RB.util = {
    clamp: function (v, a, b) { return v < a ? a : (v > b ? b : v); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    rng: function (seed) {               // mulberry32
      var s = (seed >>> 0) || 1;
      return function () {
        s = (s + 0x6D2B79F5) >>> 0;
        var t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    rand: function (a, b, r) { return a + (b - a) * (r ? r() : Math.random()); },
    choice: function (arr, r) { return arr[Math.floor((r ? r() : Math.random()) * arr.length)]; },
    shuffle: function (arr, r) {
      var a = arr.slice();
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor((r ? r() : Math.random()) * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    },
    fmtTime: function (sec) {
      if (sec == null || !isFinite(sec)) return '–';
      var z = Math.round(sec * 10), m = Math.floor(z / 600), s = (z - m * 600) / 10;   // whole tenths first: 9.96 is 0:10.0, not 0:010.0
      return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
    },
    esc: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
  };

  // ------------------------------------------------------------------ save store
  // The storage key keeps its v1 name on purpose: v1 saves are read from it and migrated to v2.
  var KEY = 'ruggine_benzina_v1';
  // Phase A: the device remembers that it once ran the Tung Tung punishment (own key: survives "Cancella progressi")
  var MARK_KEY = 'ruggine_benzina_tts';
  // The page opened as …/?alles shows the whole game open, to look around: every stage, part, ability and film. It has a save of its own;
  // the real one is only read (for the language and the volume), never written.
  var REAL_KEY = KEY;
  RB.openAll = false;
  try { RB.openAll = /[?&]alles(?=[=&]|$)/.test(root.location && root.location.search || ''); } catch (e) { /* no address */ }
  if (RB.openAll) { KEY += '_alles'; MARK_KEY += '_alles'; }
  var SCRAP_MIN = -10000;
  var SAVE_VERSION = 2;
  var STEW_BASE = 5, JACKFRUIT_PER_STEW = 3, MAX_JACKFRUIT = 9, STEW_HARD_MAX = 12;
  var MAX_UPGRADE = 20;          // world 3: Leggenda 11..15, world 4: Eterno 16..20 (parts.js owns costs and the gates)
  var SOUNDTRACK_IDS = ['deserto', 'guerra', 'sogno', 'tempesta', 'profezia'];
  var FRUIT_PTS = 4;             // Fruttivendolo: 4 points = 1 exotic fruit (what one route jackfruit used to be)
  // Stew capacity / heal factor of the equipped bike (Nonna's pot extra adds room and heals more).
  function stewStats() {
    try {
      if (RB.parts && RB.parts.computeStats && RB.save) {
        var st = RB.parts.computeStats(RB.save.loadout);
        if (RB.skills) st = RB.skills.applyStats(st);
        return { max: Math.max(1, Math.floor(+st.stewMax || STEW_BASE)), heal: (+st.stewHeal > 0 ? +st.stewHeal : 1) };
      }
    } catch (e) { /* parts not loaded yet */ }
    return { max: STEW_BASE, heal: 1 };
  }
  function maxStew() { return stewStats().max; }
  function defaultSave() {
    return {
      v: SAVE_VERSION, scrap: 0, owned: [], loadout: null, levels: {}, srs: {}, lessonsSeen: [],
      // learn: 'it' = learn Italian (German help) | 'de' = learn German (Italian help) | 'es' = learn Spanish
      // (German help); learnChosen: the
      // language chooser was answered (old saves get it once, with Italian preselected)
      // v13: difficulty ('facile'|'normale'|'difficile'|'estremo'|'ultra'); difficultyChosen is left out on purpose:
      // normalize() derives it for old saves (they already answered the language chooser → no new chooser)
      settings: { sound: true, music: true, tts: true, german: 'show', haptics: true, learn: 'it', learnChosen: false, hype: true, difficulty: 'normale' },
      stats: { crashes: 0, distance: 0, quizOk: 0, quizKo: 0, wordsCollected: 0, playTime: 0, kills: 0, stewEaten: 0, ultraBosses: 0 },
      upgrades: {},
      wear: { motor: 0, wheels: 0, frame: 0 },
      inventory: { jackfruit: 0, stew: 0 },
      atOfficina: false,
      trips: 0, robbed: 0,
      bosses: {},
      tricks: { best: 0, total: 0, backflips: 0, frontflips: 0 },
      // v11 memes: the "six seven" bonuses found (kind -> 1), how many / how much scrap, Tung Tung Tung Sahur
      meme: { found: {}, n67: 0, scrap67: 0, sahurSeen: 0, sahurBeaten: 0 },
      // v12 "Malta di Sotto": world 2 opens when grand_harbour is done (no flag needed: derived from levels);
      // flipSeen = the 180° map flip was shown once, view = which side of the map is up ('sopra' | 'sotto')
      world2: { flipSeen: false, view: 'sopra' },
      // world 3 "Malta nel Cielo" (opens when ruggine_madre is done; view 'cielo' lives in world2.view);
      // riseSeen = the map rise animation was shown once
      world3: { riseSeen: false },
      // world 4 "Malta nel Tempo" (opens when cuore_arca is done; view 'tempo'); riftSeen = the map cracked open once
      world4: { riftSeen: false },
      // Il Casinò del Corsaro (casino.js): play money only; netSinceRide caps the winnings between two finished rides
      casino: { plays: 0, won: 0, lost: 0, netSinceRide: 0, rides: 0 },
      // cinema.js: snack = one stored bonus for the next ride, pos = where the film was stopped
      cinema: { visits: 0, snack: null, pos: null, seenEnd: false },
      // story intros already seen (levelId -> 1), story-levels.js
      episodes: {},
      // experience and skill tree (skills.js, learned in the library), story decisions and friendships (story-levels.js)
      skills: { xp: 0, nodes: {}, backfilled: false },
      story: { flags: {}, bonds: {}, seen: {} },
      // side quests (quests.js)
      quests: { on: {}, done: {}, track: null },
      // Fruttivendolo (greengrocer near Nonna): fruit-vocab answers earn exotic fruit (inventory.jackfruit) for the stew
      frutta: { pts: 0, tier: 1, streak: 0, best: 0, right: 0, wrong: 0, byTier: { 1: 0, 2: 0, 3: 0 } }
    };
  }
  function merge(base, over) {
    if (!over || typeof over !== 'object') return base;
    for (var k in over) {
      if (!Object.prototype.hasOwnProperty.call(over, k)) continue;
      if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && over[k] && typeof over[k] === 'object' && !Array.isArray(over[k])) {
        merge(base[k], over[k]);
      } else base[k] = over[k];
    }
    return base;
  }
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function clamp01(v) { v = num(v, 0); return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function nonNegInt(v) { return Math.max(0, Math.floor(num(v, 0))); }
  // Brings any loaded object (v1 save, damaged save, hot snapshot) to a valid v2 save.
  function normalize(s) {
    var d = defaultSave(), k;
    ['levels', 'srs', 'settings', 'stats', 'upgrades', 'wear', 'inventory', 'bosses', 'tricks', 'meme', 'world2', 'world3', 'world4', 'frutta', 'casino', 'cinema', 'episodes', 'skills', 'story', 'quests', 'places'].forEach(function (f) {
      if (!isObj(s[f])) s[f] = d[f];
    });
    if (!Array.isArray(s.owned)) s.owned = [];
    if (!Array.isArray(s.lessonsSeen)) s.lessonsSeen = [];
    if (s.loadout != null && !isObj(s.loadout)) s.loadout = null;
    s.scrap = Math.max(SCRAP_MIN, Math.floor(num(s.scrap, 0)));          // Phase A: debts allowed down to −10,000
    if (!isObj(s.punish)) s.punish = null;
    else s.punish = { done: s.punish.done === true, at: num(s.punish.at, 0), shown: s.punish.shown === true, sig: String(s.punish.sig || ''),
      clean: String(s.punish.clean || ''), report: isObj(s.punish.report) ? s.punish.report : null };
    s.pa = s.pa === 1 ? 1 : 0;
    for (k in d.settings) if (s.settings[k] === undefined) s.settings[k] = d.settings[k];
    if (s.settings.learn !== 'de' && s.settings.learn !== 'es') s.settings.learn = 'it';
    s.settings.learnChosen = s.settings.learnChosen === true;
    if (DIFF_IDS.indexOf(s.settings.difficulty) < 0) s.settings.difficulty = 'normale';
    s.settings.difficultyChosen = s.settings.difficultyChosen === undefined ? s.settings.learnChosen : s.settings.difficultyChosen === true;
    for (k in d.stats) s.stats[k] = num(s.stats[k], 0);
    for (k in s.upgrades) {
      if (!Object.prototype.hasOwnProperty.call(s.upgrades, k)) continue;
      s.upgrades[k] = Math.min(MAX_UPGRADE, nonNegInt(s.upgrades[k]));      // v13 Follia 6..10, world 3 Leggenda 11..15
      if (!s.upgrades[k]) delete s.upgrades[k];
    }
    s.wear = { motor: clamp01(s.wear.motor), wheels: clamp01(s.wear.wheels), frame: clamp01(s.wear.frame) };
    s.inventory.jackfruit = Math.min(MAX_JACKFRUIT, nonNegInt(s.inventory.jackfruit));
    s.inventory.stew = Math.min(STEW_HARD_MAX, nonNegInt(s.inventory.stew));
    s.atOfficina = !!s.atOfficina;
    s.trips = nonNegInt(s.trips);
    s.robbed = nonNegInt(s.robbed);
    for (k in d.tricks) s.tricks[k] = nonNegInt(s.tricks[k]);
    if (!isObj(s.meme.found)) s.meme.found = {};
    ['n67', 'scrap67', 'sahurSeen', 'sahurBeaten'].forEach(function (f) { s.meme[f] = nonNegInt(s.meme[f]); });
    s.world2 = { flipSeen: s.world2.flipSeen === true, view: (s.world2.view === 'sotto' || s.world2.view === 'cielo' || s.world2.view === 'tempo') ? s.world2.view : 'sopra' };
    s.world3 = { riseSeen: s.world3.riseSeen === true };
    s.world4 = { riftSeen: s.world4.riftSeen === true };
    if (s.world2.view === 'tempo' && !(isObj(s.levels.cuore_arca) && s.levels.cuore_arca.done)) s.world2.view = 'sopra';
    if (SOUNDTRACK_IDS.indexOf(s.settings.soundtrack) < 0) s.settings.soundtrack = 'deserto';
    var cn = s.cinema;
    cn.visits = nonNegInt(cn.visits); cn.seenEnd = !!cn.seenEnd;
    if (typeof cn.snack !== 'string') cn.snack = null;
    if (!isObj(cn.pos) || typeof cn.pos.scene !== 'string') cn.pos = null; else cn.pos = { scene: cn.pos.scene, t: Math.max(0, num(cn.pos.t, 0)) };
    var cs = s.casino;
    for (k in d.casino) cs[k] = k === 'netSinceRide' ? Math.round(num(cs[k], 0)) : nonNegInt(cs[k]);
    s.skills = { xp: Math.min(1e6, nonNegInt(s.skills.xp)), nodes: isObj(s.skills.nodes) ? s.skills.nodes : {}, backfilled: s.skills.backfilled === true };
    if (RB.skills && RB.skills.normalize) { try { s.skills = RB.skills.normalize(s.skills) || s.skills; } catch (eSk) { /* keep the plain shape */ } }
    // (story.js keeps the watched scenes in the same object: story.seen and anything else in it stays untouched)
    if (!isObj(s.story.flags)) s.story.flags = {};
    if (!isObj(s.story.bonds)) s.story.bonds = {};
    if (!isObj(s.story.seen)) s.story.seen = {};
    for (k in s.story.flags) if (['string', 'boolean', 'number'].indexOf(typeof s.story.flags[k]) < 0) delete s.story.flags[k];
    for (k in s.story.bonds) s.story.bonds[k] = Math.max(-5, Math.min(5, Math.round(num(s.story.bonds[k], 0))));
    var qs = s.quests = { on: isObj(s.quests.on) ? s.quests.on : {}, done: isObj(s.quests.done) ? s.quests.done : {}, track: typeof s.quests.track === 'string' ? s.quests.track : null };
    for (k in qs.on) { if (!isObj(qs.on[k]) || qs.done[k]) delete qs.on[k]; else { qs.on[k].stage = nonNegInt(qs.on[k].stage); qs.on[k].n = nonNegInt(qs.on[k].n); } }
    for (k in qs.done) qs.done[k] = 1;
    if (qs.track && !qs.on[qs.track]) qs.track = null;
    for (k in s.episodes) if (Object.prototype.hasOwnProperty.call(s.episodes, k)) s.episodes[k] = 1;
    if (s.world2.view === 'cielo' && !(isObj(s.levels.ruggine_madre) && s.levels.ruggine_madre.done)) s.world2.view = 'sopra';
    var fr = s.frutta, bt = isObj(fr.byTier) ? fr.byTier : {};
    s.frutta = { pts: Math.min(FRUIT_PTS - 1, nonNegInt(fr.pts)), tier: Math.max(1, Math.min(3, nonNegInt(fr.tier) || 1)), streak: nonNegInt(fr.streak),
      best: nonNegInt(fr.best), right: nonNegInt(fr.right), wrong: nonNegInt(fr.wrong), byTier: { 1: nonNegInt(bt[1]), 2: nonNegInt(bt[2]), 3: nonNegInt(bt[3]) } };
    for (k in s.levels) {
      if (!Object.prototype.hasOwnProperty.call(s.levels, k)) continue;
      var L = s.levels[k];
      if (!isObj(L)) { delete s.levels[k]; continue; }
      L.done = !!L.done;
      L.stars = Math.min(3, nonNegInt(L.stars));
      if (L.best != null && !isFinite(+L.best)) L.best = null;
      L.trick = nonNegInt(L.trick);
      delete L.checkpoint;                     // v2 has no checkpoints
    }
    s.v = SAVE_VERSION;
    if (RB.skills && RB.skills.backfill) RB.skills.backfill(s);       // once: experience for what an old save already did
    return s;
  }
  function ensureStarter() {
    var s = RB.save;
    var start = (RB.parts && RB.parts.starterLoadout) || null;
    if (!start) return;
    if (!s.loadout) s.loadout = {};
    for (var slot in start) {
      if (!s.loadout[slot] || (RB.parts.get && !RB.parts.get(s.loadout[slot]))) s.loadout[slot] = start[slot];
      if (s.owned.indexOf(start[slot]) < 0) s.owned.push(start[slot]);
    }
  }
  // ------------------------------------------------------------------ Phase A: punishment of old Ultra saves
  // Saves from before Phase A (no pa flag) that played the old, easy-money Ultra are punished once:
  // scrap = −10,000, every upgrade −3, every world-2 part and the dearest part of each slot confiscated (never a
  // starter), world 2 back to its 2nd level. The device keeps a marker; signed export codes (RB2) carry flags
  // that cannot be faked; unsigned codes (RB1 / raw JSON) are never trusted.
  var SALT = 'RB·tung·tung·tung·sahur·7f3a';
  function hash(str) {          // cyrb53-like, 2 × 32 bit → 14 hex chars
    var h1 = 0xdeadbeef ^ 0x51a7, h2 = 0x41c6ce57 ^ 0x67;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return ((h2 >>> 0).toString(16) + '0000000').slice(0, 7) + ((h1 >>> 0).toString(16) + '0000000').slice(0, 7);
  }
  function lsGet(k) { try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (root.localStorage) root.localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function deviceMarked() { var m = lsGet(MARK_KEY); return !!m && m === hash(SALT + '|mark|' + m.length); }
  function markDevice() { var v = hash(SALT + '|mark|14'); lsSet(MARK_KEY, v); }
  function punishSig(at) { return hash(SALT + '|punished|' + at); }
  function cleanSig(at) { return hash(SALT + '|clean|' + at); }
  function validPunished(sv) { return !!(sv.punish && sv.punish.done && sv.punish.sig === punishSig(sv.punish.at)); }
  function validClean(sv) { return !!(sv.punish && !sv.punish.done && sv.punish.clean && sv.punish.clean === cleanSig(sv.punish.at)); }
  function isUltraSave(sv) {
    return sv.settings && sv.settings.difficulty === 'ultra' || num(sv.stats && sv.stats.ultraBosses, 0) > 0;
  }
  var W2_KEEP = 2;                  // world 2 keeps its first two levels (lascaris, ferrovia_floriana)
  function punish(sv) {
    var P = RB.parts, LV = RB.levels, k, rep = {
      scrapBefore: num(sv.scrap, 0), scrapAfter: SCRAP_MIN, upgradesDown: 3, upgrades: [], confiscated: [],
      world2Reset: [], world2Kept: [], bossesReset: [], at: Date.now()
    };
    var starters = {}, sl;
    if (P && P.starterLoadout) for (sl in P.starterLoadout) starters[P.starterLoadout[sl]] = true;
    // 1. scrap
    sv.scrap = SCRAP_MIN;
    // 2. upgrades −3 (min 0)
    for (k in sv.upgrades) {
      if (!Object.prototype.hasOwnProperty.call(sv.upgrades, k)) continue;
      var from = nonNegInt(sv.upgrades[k]), to = Math.max(0, from - 3);
      rep.upgrades.push({ id: k, from: from, to: to });
      if (to) sv.upgrades[k] = to; else delete sv.upgrades[k];
    }
    // 3. confiscation: every world-2 part, then the dearest owned part of every slot (never a starter part)
    function take(id, why) {
      var at = sv.owned.indexOf(id);
      if (at < 0 || starters[id]) return;
      sv.owned.splice(at, 1);
      delete sv.upgrades[id];
      var p = P && P.get ? P.get(id) : null;
      rep.confiscated.push({ id: id, slot: p ? p.slot : '', why: why });
    }
    if (P && P.get) {
      sv.owned.slice().forEach(function (id) { var p = P.get(id); if (p && p.world === 2) take(id, 'world2'); });
      var dearest = {};
      sv.owned.forEach(function (id) {
        var p = P.get(id); if (!p || starters[id]) return;
        if (!dearest[p.slot] || p.price > dearest[p.slot].price) dearest[p.slot] = p;
      });
      for (sl in dearest) take(dearest[sl].id, 'top');
      // 4. loadout: the best part still owned in every slot (starter as the last resort)
      if (!isObj(sv.loadout)) sv.loadout = {};
      var lo = sv.loadout;
      for (sl in P.starterLoadout) {
        if (lo[sl] && sv.owned.indexOf(lo[sl]) >= 0 && P.get(lo[sl])) continue;
        var cands = sv.owned.map(function (id) { return P.get(id); }).filter(function (p) { return p && p.slot === sl; })
          .sort(function (a, b) { return b.price - a.price; });
        lo[sl] = P.starterLoadout[sl];
        for (var c = 0; c < cands.length; c++) {
          var trial = {}; for (var s2 in lo) trial[s2] = lo[s2];
          trial[sl] = cands[c].id;
          if (!P.compat || P.compat(trial).ok) { lo[sl] = cands[c].id; break; }
        }
      }
      if (P.compat && !P.compat(lo).ok) { for (sl in P.starterLoadout) lo[sl] = P.starterLoadout[sl]; }
      for (sl in P.starterLoadout) if (sv.owned.indexOf(P.starterLoadout[sl]) < 0) sv.owned.push(P.starterLoadout[sl]);
    }
    // 5. world 2 back to its second level (world 1 stays done, world 2 stays open)
    var w2 = (LV && LV.world2) || [];
    w2.forEach(function (d, i) {
      if (i < W2_KEEP) { rep.world2Kept.push(d.id); return; }
      if (sv.levels[d.id]) rep.world2Reset.push(d.id);
      delete sv.levels[d.id];
      if (d.boss && d.boss.type) { if (sv.bosses[d.boss.type]) rep.bossesReset.push(d.boss.type); delete sv.bosses[d.boss.type]; }
    });
    sv.punish = { done: true, at: rep.at, shown: false, sig: punishSig(rep.at), clean: '', report: rep };
    sv.pa = 1;
    markDevice();
    return rep;
  }
  // ctx: {imported, signed}. Returns the report when the save was punished now.
  function punishCheck(sv, ctx) {
    ctx = ctx || {};
    var trusted = !ctx.imported || !!ctx.signed;
    if (!trusted && sv.punish) sv.punish = null;          // unsigned codes cannot carry real flags
    if (validPunished(sv)) { markDevice(); sv.pa = 1; return null; }
    if (sv.punish && sv.punish.done) sv.punish = null;    // a forged flag
    var legacy = !trusted || sv.pa !== 1;
    var hit = (legacy && isUltraSave(sv)) || (deviceMarked() && !validClean(sv));
    if (hit) { RB.store.lastPunish = punish(sv); return RB.store.lastPunish; }
    sv.pa = 1;
    return null;
  }

  // everything open (RB.openAll). Runs at every start, so what a new version adds is open too; the bike is only built up the first time.
  function openEverything(s, fresh) {
    var P = RB.parts, K = RB.skills, V = RB.levels || {}, slot;
    (V.all || []).concat(V.bonus || []).forEach(function (d) {
      var l = s.levels[d.id]; if (!isObj(l)) l = s.levels[d.id] = { done: true, stars: 3, best: null, trick: 0 };
      l.done = true; if (d.boss && d.boss.type && !s.bosses[d.boss.type]) s.bosses[d.boss.type] = true;
    });
    s.scrap = 999999;          // (the places are open because their stages are done; their introductions still play on the first ride)
    s.atOfficina = true; s.pa = 1;
    if (P) P.list.forEach(function (p) { if (s.owned.indexOf(p.id) < 0) s.owned.push(p.id); });
    if (!fresh) return;
    s.world2.flipSeen = s.world3.riseSeen = s.world4.riftSeen = true;
    s.inventory.jackfruit = MAX_JACKFRUIT; s.inventory.stew = STEW_BASE;
    if (K) { s.skills = { xp: 1e6, nodes: {}, backfilled: true }; K.nodes.forEach(function (n) { s.skills.nodes[n.id] = n.max; }); }
    if (P) for (slot in P.starterLoadout) {              // the dearest part of every slot that fits, fully upgraded
      P.list.filter(function (p) { return p.slot === slot; }).sort(function (a, b) { return b.price - a.price; }).some(function (p) {
        var lo = P.withPart(s.loadout, p.id); if (!P.compat(lo).ok) return false;
        s.loadout = lo; if (p.maxUpgrade) s.upgrades[p.id] = p.maxUpgrade; return true;
      });
    }
    try { var real = JSON.parse(lsGet(REAL_KEY) || 'null'), q = real && real.settings; if (isObj(q)) merge(s.settings, q); } catch (e) { /* the chooser asks */ }
  }

  RB.save = defaultSave();
  RB.store = {
    version: SAVE_VERSION,
    lastImportError: null,
    lastPunish: null,
    lastParse: null,
    load: function (fromHot) {
      var data = fromHot || null;
      if (!data) {
        try { var raw = lsGet(KEY); if (raw) data = JSON.parse(raw); } catch (e) { data = null; }
      }
      var fresh = !data;
      RB.save = normalize(merge(defaultSave(), data));
      ensureStarter();
      if (RB.openAll) { openEverything(RB.save, fresh); RB.store.save(); return RB.save; }
      // Phase A: a brand-new save on a marked device is a clean start; everything else goes through the check
      if (fresh && deviceMarked()) { var at = Date.now(); RB.save.punish = { done: false, at: at, shown: false, sig: '', clean: cleanSig(at), report: null }; RB.save.pa = 1; }
      else { var paWas = data && data.pa === 1; if (punishCheck(RB.save, { imported: false }) || !paWas) RB.store.save(); }
      return RB.save;
    },
    // Pure migration helper (also used by tests): any v1/v2 save object → a fresh, valid v2 object.
    migrate: function (data) {
      var copy = null;
      try { copy = JSON.parse(JSON.stringify(data || {})); } catch (e) { copy = {}; }
      return normalize(merge(defaultSave(), copy));
    },
    save: function () {
      lsSet(KEY, JSON.stringify(RB.save));
    },
    // "Cancella progressi": a fresh save. On a marked device it is flagged clean (no punishment for a new start).
    reset: function () {
      RB.save = defaultSave(); ensureStarter();
      if (RB.openAll) openEverything(RB.save, true);
      RB.save.pa = 1;
      if (deviceMarked()) { var at = Date.now(); RB.save.punish = { done: false, at: at, shown: false, sig: '', clean: cleanSig(at), report: null }; }
      RB.store.save();
    },
    // v4.3: move a save between devices / web addresses (localStorage is per site).
    // Phase A: exportCode() → "RB2:<base64 of the JSON>.<signature>"; importData() takes that code, a legacy "RB1:"
    // code, a raw JSON string or an object (the last three are unsigned: they never carry trusted flags).
    exportCode: function () {
      var json = JSON.stringify(RB.save);
      var b64 = '';
      try { b64 = root.btoa ? root.btoa(unescape(encodeURIComponent(json))) : Buffer.from(json, 'utf8').toString('base64'); } catch (e) { b64 = ''; }
      return 'RB2:' + b64 + '.' + hash(SALT + '|code|' + b64);
    },
    // → the save object, or null (RB.store.lastImportError says why). _signed / _tampered on RB.store.lastParse.
    parseImport: function (input) {
      var data = input, signed = false;
      RB.store.lastParse = { signed: false, tampered: false };
      if (typeof input === 'string') {
        var t = input.replace(/\s+/g, '');
        if (/^RB2:/.test(t)) {
          var body = t.slice(4), dot = body.lastIndexOf('.');
          var b64 = dot > 0 ? body.slice(0, dot) : body, sig = dot > 0 ? body.slice(dot + 1) : '';
          if (!sig || sig !== hash(SALT + '|code|' + b64)) { RB.store.lastParse.tampered = true; return null; }
          try { t = root.atob ? decodeURIComponent(escape(root.atob(b64))) : Buffer.from(b64, 'base64').toString('utf8'); } catch (e) { return null; }
          signed = true;
        } else if (/^RB1:/.test(t)) {
          var raw = t.slice(4);
          try { t = root.atob ? decodeURIComponent(escape(root.atob(raw))) : Buffer.from(raw, 'base64').toString('utf8'); } catch (e) { return null; }
        } else t = String(input).trim();
        try { data = JSON.parse(t); } catch (e) { return null; }
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
      // must look like one of our saves
      if (!('levels' in data) && !('scrap' in data) && !('srs' in data) && !('owned' in data)) return null;
      RB.store.lastParse.signed = signed;
      return data;
    },
    importData: function (input) {
      RB.store.lastImportError = null;
      var data = RB.store.parseImport(input);
      if (!data) {
        var tam = !!(RB.store.lastParse && RB.store.lastParse.tampered);
        RB.store.lastImportError = tam
          ? { code: 'tampered', msg: { it: 'Codice manomesso', de: 'Manipulierter Spielstand', es: 'Código manipulado' } }
          : { code: 'invalid', msg: { it: 'Codice non valido', de: 'Ungültiger Spielstand', es: 'Código no válido' } };
        return false;
      }
      var signed = !!(RB.store.lastParse && RB.store.lastParse.signed);
      var sv = RB.store.migrate(data);
      RB.save = sv;
      ensureStarter();
      punishCheck(sv, { imported: true, signed: signed });
      RB.store.save();
      return true;
    },
    // Phase A: the punishment report not yet shown (title / map show the scene + the summary), or null
    pendingPunish: function () { var p = RB.save && RB.save.punish; return p && p.done && !p.shown && validPunished(RB.save) ? (p.report || {}) : null; },
    markPunishShown: function () { var p = RB.save && RB.save.punish; if (p && p.done) { p.shown = true; RB.store.save(); } },
    isPunished: function () { return !!(RB.save && validPunished(RB.save)); },
    deviceMarked: deviceMarked,
    scrapMin: SCRAP_MIN,
    // tests
    _punishCheck: punishCheck, _markKey: MARK_KEY
  };

  // ------------------------------------------------------------------ v13 difficulty modes (Phase A retune)
  // Each mode is a real step up, whatever the bike: at the start of every ride RB.difficulty.forRide() scales the
  // raiders up when the bike is stronger than the one a normal player has at that point of the game.
  // armorCap: the most armour can soak; telegraph: × warning time of every attack (< 1 = shorter);
  // maxActive: raiders alive at once; quizPenalty: share of hpMax a wrong answer costs (quizLethal: it can kill;
  // quizInstant: a wrong answer destroys the bike); bikeK / bikeCap: how hard the bike-strength scaling bites.
  // World 3: bikeCap3 replaces bikeCap (Leggenda bikes go far beyond Follia), and skyK says how much of the sky
  // bike's toughness growth over the end of world 2 the sky raiders' hits keep up with (skyFireK: the same for their
  // hp vs fire power; 0 on Facile / Normale, where the sky levels were tuned for the plausible bike); hpCap3 caps the raiders' extra hp there;
  // skyDmgK / skyHpK replace bikeK up there (> 1: a bike far above the plausible one is punished harder, so Ultra
  // stays brutal even for a Leggenda bike).
  // Rewards no longer snowball: 0.8 / 1 / 1.05 / 1.1 / 1.15.
  var DIFF = {
    facile:    { color: '#5fd08a', icon: '🌱', enemyCount: 0.7, enemyHp: 0.75, enemyDmg: 0.6, aggression: 0.8, bossHp: 0.75, bossDmg: 0.6,
                 energyUse: 0.8, energyMax: 1.25, reward: 0.8, repair: 0.6, tungtung: false,
                 armorCap: 0.75, telegraph: 1.15, maxActive: 6, quizPenalty: 0.048, quizLethal: false, quizInstant: false,
                 bossExtraPhase: false, sahurEpic: false, bikeK: 0.4, bikeCap: 1.6, bikeCap3: 1.8, hpCap3: 2.5, skyK: 0.6, skyFireK: 0,
                 name: { it: 'Facile', de: 'Leicht', es: 'Fácil' }, short: { it: 'Facile', de: 'Leicht', es: 'Fácil' },
                 desc: { it: 'Più energia, colpi più deboli, meno predoni. Per imparare con calma. Rottami ×0,8.', de: 'Mehr Energie, schwächere Treffer, weniger Plünderer. Zum Lernen in Ruhe. Schrott ×0,8.', es: 'Más energía, golpes más débiles, menos saqueadores. Para aprender con calma. Chatarra ×0,8.' } },
    normale:   { color: '#7df9ff', icon: '⚙', enemyCount: 1.05, enemyHp: 1.05, enemyDmg: 1.05, aggression: 1, bossHp: 1.05, bossDmg: 1.05,
                 energyUse: 1, energyMax: 1, reward: 1, repair: 1, tungtung: false,
                 armorCap: 0.75, telegraph: 1, maxActive: 8, quizPenalty: 0.084, quizLethal: false, quizInstant: false,
                 bossExtraPhase: false, sahurEpic: false, bikeK: 0.7, bikeCap: 2.4, bikeCap3: 3, hpCap3: 5, skyK: 0.7, skyFireK: 0,
                 name: { it: 'Normale', de: 'Normal', es: 'Normal' }, short: { it: 'Normale', de: 'Normal', es: 'Normal' },
                 desc: { it: 'Il gioco come è stato pensato: i predoni crescono con la tua moto.', de: 'Das Spiel, wie es gedacht ist: Die Plünderer wachsen mit deinem Rad.', es: 'El juego tal como fue pensado: los saqueadores crecen con tu moto.' } },
    difficile: { color: '#ffb347', icon: '🔥', enemyCount: 1.3, enemyHp: 1.3, enemyDmg: 1.35, aggression: 1.2, bossHp: 1.35, bossDmg: 1.35,
                 energyUse: 1.1, energyMax: 0.95, reward: 1.05, repair: 1.25, tungtung: false,
                 armorCap: 0.55, telegraph: 0.88, maxActive: 9, quizPenalty: 0.11, quizLethal: false, quizInstant: false,
                 bossExtraPhase: false, sahurEpic: false, bikeK: 0.85, bikeCap: 3, bikeCap3: 5, hpCap3: 12, skyK: 0.85, skyFireK: 0.3, skyDmgK: 1.1, skyHpK: 0.9,
                 name: { it: 'Difficile', de: 'Schwer', es: 'Difícil' }, short: { it: 'Difficile', de: 'Schwer', es: 'Difícil' },
                 desc: { it: 'Più predoni, più forti e più cattivi; la corazza para al massimo il 55 %. Ogni risposta sbagliata costa l\'11 % di integrità. Rottami ×1,05.', de: 'Mehr Plünderer, stärker und gemeiner; die Panzerung hält höchstens 55 % ab. Jede falsche Antwort kostet 11 % Zustand. Schrott ×1,05.', es: 'Más saqueadores, más fuertes y más malos; la coraza para como mucho el 55 %. Cada respuesta equivocada cuesta un 11 % de integridad. Chatarra ×1,05.' } },
    estremo:   { color: '#ff4d4d', icon: '💀', enemyCount: 1.5, enemyHp: 1.6, enemyDmg: 1.6, aggression: 1.35, bossHp: 1.75, bossDmg: 1.65,
                 energyUse: 1.2, energyMax: 0.9, reward: 1.1, repair: 1.55, tungtung: false,
                 armorCap: 0.4, telegraph: 0.78, maxActive: 10, quizPenalty: 0.14, quizLethal: false, quizInstant: false,
                 bossExtraPhase: false, sahurEpic: false, bikeK: 0.95, bikeCap: 3.2, bikeCap3: 8, hpCap3: 25, skyK: 0.95, skyFireK: 0.5, skyDmgK: 1.3, skyHpK: 1,
                 name: { it: 'Estremo', de: 'Extrem', es: 'Extremo' }, short: { it: 'Estremo', de: 'Extrem', es: 'Extremo' },
                 desc: { it: 'Solo per piloti veri: ogni colpo fa male, la corazza para al massimo il 40 %. Rottami ×1,1.', de: 'Nur für echte Fahrer: Jeder Treffer tut weh, die Panzerung hält höchstens 40 % ab. Schrott ×1,1.', es: 'Solo para pilotos de verdad: cada golpe duele, la coraza para como mucho el 40 %. Chatarra ×1,1.' } },
    ultra:     { color: '#ff3df0', icon: '🥁', enemyCount: 1.75, enemyHp: 2, enemyDmg: 1.8, aggression: 1.6, bossHp: 2.8, bossDmg: 1.95,
                 energyUse: 1.35, energyMax: 0.8, reward: 1.15, repair: 1.9, tungtung: true,
                 armorCap: 0.25, telegraph: 0.62, maxActive: 13, quizPenalty: 0.2, quizLethal: false, quizInstant: false,
                 bossExtraPhase: true, sahurEpic: true, bikeK: 0.9, bikeCap: 2.8, bikeCap3: 12, hpCap3: 40, skyK: 1, skyFireK: 0.7, skyDmgK: 1.6, skyHpK: 1.1,
                 name: { it: 'ULTRA BOSS TUNG TUNG SAHUR', de: 'Ultra Boss Tung Tung Sahur', es: 'Ultra Boss Tung Tung Sahur' },
                 short: { it: 'ULTRA', de: 'Ultra', es: 'Ultra' },
                 desc: { it: 'Brutale, anche con la moto migliore: più nemici, attacchi rapidi, boss con una fase in più, corazza al 25 %, meno energia. Ogni risposta sbagliata costa il 20 % di integrità. Tung Tung Sahur ti dà la caccia in ogni livello. Rottami ×1,15.', de: 'Brutal, auch mit dem besten Rad: mehr Gegner, schnelle Angriffe, Bosse mit einer Extra-Phase, Panzerung höchstens 25 %, weniger Energie. Jede falsche Antwort kostet 20 % Zustand. Tung Tung Sahur jagt dich in jedem Level. Schrott ×1,15.', es: 'Brutal, incluso con la mejor moto: más enemigos, ataques rápidos, jefes con una fase extra, coraza al 25 %, menos energía. Cada respuesta equivocada cuesta un 20 % de integridad. Tung Tung Sahur te caza en cada nivel. Chatarra ×1,15.' } }
  };
  var DIFF_IDS = ['facile', 'normale', 'difficile', 'estremo', 'ultra'];
  RB.difficulty = {
    ids: DIFF_IDS,
    table: DIFF,
    get: function () { var d = RB.save && RB.save.settings && RB.save.settings.difficulty; return DIFF[d] ? d : 'normale'; },
    // a fresh copy (callers may keep it); unknown id → the current mode
    profile: function (id) {
      var k = DIFF[id] ? id : RB.difficulty.get(), src = DIFF[k], out = { id: k, index: DIFF_IDS.indexOf(k) };
      for (var f in src) if (Object.prototype.hasOwnProperty.call(src, f)) out[f] = src[f];
      return out;
    },
    set: function (id) {
      if (!DIFF[id]) return false;
      var prev = RB.difficulty.get();
      RB.save.settings.difficulty = id;
      RB.store.save();
      if (RB.bus && RB.bus.emit) RB.bus.emit('difficulty', { id: id, prev: prev });
      return true;
    },
    reward: function () { return DIFF[RB.difficulty.get()].reward; },
    isUltra: function () { return RB.difficulty.get() === 'ultra'; },
    // Phase A: the profile of one ride. Read once when the ride starts (a mode switch counts from the next ride).
    forRide: function (stats, def, id) { return forRide(stats, def, id); },
    bikePower: function (stats, id) { return bikePower(stats, DIFF[id] ? DIFF[id].armorCap : DIFF[RB.difficulty.get()].armorCap); },
    expected: function (index) { return expectedAt(index); },
    levelIndex: function (def) { return levelIndexOf(def); },
    // Phase A: what a wrong answer costs a bike in state st under profile prof → {dmg, lethal}
    quizPenalty: function (prof, st) {
      prof = prof || RB.difficulty.profile();
      var hpMax = Math.max(1, num(st && st.hpMax, 1));
      return { dmg: prof.quizInstant ? Math.max(num(st && st.hp, 0), hpMax) : Math.max(1, Math.round(hpMax * num(prof.quizPenalty, 0.08))), lethal: !!prof.quizLethal };
    }
  };

  // ---- Phase A: difficulty matches its name whatever the bike.
  // The yardstick is the bike a normal player plausibly owns before level i (first-clear income of the earlier
  // levels spent in a sensible order, no upgrades: the same model the test bot uses). Toughness (hp the bike can
  // soak with the mode's armour cap), fire power and pace of the real bike are compared with it; above a dead zone
  // (BIKE_DZ, room for normal upgrades) raiders and bosses get tougher / hit harder / come in bigger numbers.
  var BIKE_DZ = 1.35;
  var SHOP = [
    ['brakes_vbrake'], ['motor_hub'], ['tires_knobby'], ['weapon_ram'], ['energy_lithium'], ['susp_spring'],
    ['motor_gokart'], ['weapon_pastizzi'], ['brakes_disc'], ['extra_nitro'], ['motor_twostroke', 'energy_jerrycan'], ['tires_fat'],
    ['susp_dual'], ['armor_scrap'], ['weapon_scrap'], ['energy_tank_big'], ['frame_chopper'], ['motor_vtwin'],
    ['frame_moto'], ['susp_long'], ['tires_spiked'], ['armor_cage'], ['weapon_harpoon'], ['brakes_hydraulic'],
    ['motor_jet'], ['frame_warrig'], ['armor_full'], ['energy_hybrid'], ['weapon_tesla'],
    // world 3: the expected sky bike (only counted once the parts exist and the player could own them)
    ['extra_aliante'], ['tires_cuscino'], ['susp_giro'], ['frame_ala'], ['motor_elica'], ['brakes_paracadute'], ['energy_tempesta'],
    ['armor_fulmine'], ['weapon_arpione_cielo'], ['weapon_tuono'], ['weapon_missili'], ['frame_antigrav'],
    // world 4
    ['armor_cavaliere'], ['tires_ingranaggi'], ['brakes_catena'], ['weapon_balestra'], ['energy_fusione'], ['susp_magnetica'],
    ['motor_quantico'], ['weapon_laser'], ['tires_ologramma'], ['frame_tempo'], ['weapon_lancette']
  ];
  var expCache = null;
  function WORLD2_END() { return Math.max(0, ((RB.levels && RB.levels.list) || []).length + ((RB.levels && RB.levels.world2) || []).length - 1); }
  function allLevels() { return ((RB.levels && RB.levels.list) || []).concat((RB.levels && RB.levels.world2) || [], (RB.levels && RB.levels.world3) || [], (RB.levels && RB.levels.world4) || []); }
  function levelIndexOf(def) {
    if (!def) return 0;
    var L = allLevels();
    for (var i = 0; i < L.length; i++) if (L[i].id === def.id) return i;
    if (def.n > 0) return Math.min(L.length - 1, Math.max(0, (def.n | 0) - 1));
    if (def.unlockAfter) { for (i = 0; i < L.length; i++) if (L[i].id === def.unlockAfter) return Math.min(L.length - 1, i + 1); }
    try { return Math.max(0, Math.min(L.length - 1, game.progressIndex())); } catch (e) { return 0; }
  }
  function firstClearIncome(def) {
    var rt = RB.levels.build(def), sc = 0, quiz = 0, foes = 0;
    rt.objects.forEach(function (o) { if (o.type === 'scrap') sc += o.value || 1; if (o.type === 'quiz') quiz++; });
    (def.enemies || []).forEach(function (e) { foes += e.count || 1; });
    return Math.round(sc * 0.8) + (10 + (def.difficulty || 1) * 10) + 30 + quiz * 2 + Math.round(foes * 2) + (def.boss ? BOSS_REWARD[def.boss.type] || 0 : 0);
  }
  function expectedAt(index) {
    var L = allLevels();
    if (!expCache || expCache.n !== L.length) {
      expCache = { n: L.length, lo: [] };
      try {
        var P = RB.parts, lo = {}, owned = {}, done = {}, money = 0, k;
        for (k in P.starterLoadout) { lo[k] = P.starterLoadout[k]; owned[lo[k]] = true; }
        var shop = function () {
          for (var again = true; again;) {
            again = false;
            for (var i = 0; i < SHOP.length; i++) {
              var ids = SHOP[i].filter(function (id) { return !owned[id] && P.get(id); });
              if (!ids.length) continue;
              var parts = ids.map(function (id) { return P.get(id); });
              var price = parts.reduce(function (a, p) { return a + p.price; }, 0);
              if (!parts.every(function (p) { return !p.unlockLevel || done[p.unlockLevel]; })) continue;
              if (price > money) break;
              money -= price;
              var trial = {}; for (var sl in lo) trial[sl] = lo[sl];
              parts.forEach(function (p) { owned[p.id] = true; trial[p.slot] = p.id; });
              if (!P.compat || P.compat(trial).ok) lo = trial;
              again = true; break;
            }
          }
        };
        for (var n = 0; n <= L.length; n++) {
          var copy = {}; for (k in lo) copy[k] = lo[k];
          expCache.lo.push(copy);
          if (n < L.length) { money += firstClearIncome(L[n]); done[L[n].id] = true; shop(); }
        }
      } catch (e) { if (root.console) console.error('[expected bike]', e); }
    }
    var i2 = Math.max(0, Math.min(expCache.lo.length - 1, index | 0));
    var lo2 = expCache.lo[i2] || (RB.parts && RB.parts.starterLoadout) || {};
    return { index: i2, loadout: lo2, stats: RB.parts.computeStats(lo2, { upgrades: {}, wear: null }) };
  }
  function bikePower(st, cap) {
    st = st || {};
    var ar = Math.min(num(st.armorReduce, 0), num(cap, 0.75), 0.9);
    var tough = Math.max(1, num(st.hpMax, 70)) / (1 - Math.max(0, ar));
    var fire = Math.max(2, RB.parts && RB.parts.firePower ? num(RB.parts.firePower(st.weapon), 0) : 0);
    var pace = Math.max(1, num(st.topSpeed, 8)) * Math.sqrt(Math.max(0.05, num(st.power, 28) / Math.max(40, num(st.mass, 110))));
    return { tough: tough, fire: fire, pace: pace };
  }
  function forRide(stats, def, id) {
    var p = RB.difficulty.profile(id);
    p.bikeScale = 1; p.bikeRatio = 1; p.levelIndex = 0;
    try {
      if (!stats || !RB.parts || !RB.levels) return p;
      var idx = levelIndexOf(def), ex = expectedAt(idx);
      var b = bikePower(stats, p.armorCap), e = bikePower(ex.stats, p.armorCap);
      var rF = b.fire / e.fire, rT = b.tough / e.tough, rP = b.pace / e.pace;
      var k = num(p.bikeK, 1), cap = num(p.bikeCap, 3);
      // world 3: the sky raiders grow with the bike a player plausibly owns up there (it is far tougher than the one
      // at the end of world 2), and the bike-strength cap is wider so a Leggenda bike still meets its match.
      var sky = def && (def.world === 3 || def.world === 4), wT = 1, wF = 1;
      if (sky) {
        var ref = bikePower(expectedAt(WORLD2_END()).stats, p.armorCap), sk = num(p.skyK, 1);
        wT = Math.pow(Math.max(1, e.tough / ref.tough), sk); wF = Math.pow(Math.max(1, e.fire / ref.fire), num(p.skyFireK, 0));
        cap = num(p.bikeCap3, cap);
      }
      var sHp = Math.min(sky ? num(p.hpCap3, cap) : cap, Math.pow(Math.max(1, rF / BIKE_DZ), sky ? num(p.skyHpK, k) : k));
      var sDmg = Math.min(cap, Math.pow(Math.max(1, rT / BIKE_DZ), sky ? num(p.skyDmgK, k) : k));
      var all = Math.pow(Math.max(1e-3, rF * rT * rP), 1 / 3);
      var sAll = Math.max(1, all / BIKE_DZ);
      p.enemyHp *= sHp * wF; p.bossHp *= sHp * wF;
      p.enemyDmg *= sDmg * wT; p.bossDmg *= sDmg * wT;
      p.skyScale = sky ? { tough: Math.round(wT * 100) / 100, fire: Math.round(wF * 100) / 100 } : null;
      p.enemyCount *= Math.min(sky ? num(p.countCap3, 1.6) : 1.6, Math.pow(sAll, 0.35 * k));
      p.aggression *= Math.min(sky ? num(p.aggrCap3, 1.45) : 1.45, Math.pow(sAll, 0.25 * k));
      p.bikeScale = Math.round(Math.max(sHp, sDmg) * 100) / 100;
      p.bikeRatio = Math.round(all * 100) / 100;
      p.levelIndex = idx;
      p.bikeDetail = { fire: rF, tough: rT, pace: rP, sHp: sHp, sDmg: sDmg };
    } catch (e2) { if (root.console) console.error('[forRide]', e2); }
    return p;
  }

  // ------------------------------------------------------------------ input
  // v4: dodge (Q/K or the touch button) and `keyboard` (true from the first keydown: ui shows key hints)
  // v13: fury (R or the touch button) = trigger FURIA TOTALE when the meter is full
  RB.input = { gas: 0, brake: 0, boost: false, fire: false, dodge: false, fury: false, keyboard: false,
    _touchGas: 0, _touchBrake: 0, _touchBoost: false, _touchFire: false, _touchDodge: false, _touchFury: false };
  var keys = {};
  function applyKeys() {
    RB.input.gas = (keys.ArrowRight || keys.KeyD || keys.ArrowUp || keys.KeyW) ? 1 : (RB.input._touchGas || 0);
    RB.input.brake = (keys.ArrowLeft || keys.KeyA || keys.ArrowDown || keys.KeyS) ? 1 : (RB.input._touchBrake || 0);
    RB.input.boost = !!(keys.Space || keys.ShiftLeft || keys.ShiftRight || RB.input._touchBoost);
    RB.input.fire = !!(keys.KeyF || keys.Enter || keys.NumpadEnter || keys.KeyJ || RB.input._touchFire);
    RB.input.dodge = !!(keys.KeyQ || keys.KeyK || RB.input._touchDodge);
    RB.input.fury = !!(keys.KeyR || RB.input._touchFury);
  }
  RB.input.set = function (name, v) {        // used by ui touch controls: set('gas',1)
    if (name === 'gas') RB.input._touchGas = v ? 1 : 0;
    else if (name === 'brake') RB.input._touchBrake = v ? 1 : 0;
    else if (name === 'boost') RB.input._touchBoost = !!v;
    else if (name === 'fire') RB.input._touchFire = !!v;
    else if (name === 'dodge') RB.input._touchDodge = !!v;
    else if (name === 'fury') RB.input._touchFury = !!v;
    applyKeys();
  };
  RB.input.clear = function () {
    keys = {}; RB.input._touchGas = 0; RB.input._touchBrake = 0; RB.input._touchBoost = false; RB.input._touchFire = false; RB.input._touchDodge = false; RB.input._touchFury = false; applyKeys();
  };
  // v4: the key handler as a function (tests feed it fake events; boot wires it to window)
  RB.input.key = function (code, down) {
    if (down) RB.input.keyboard = true;
    keys[code] = !!down; applyKeys();
  };
  var NO_INPUT = { gas: 0, brake: 0, boost: false, fire: false, dodge: false, fury: false };

  // ------------------------------------------------------------------ texts (fallbacks when data has no such phrase kind)
  var TEXT = {
    cooked: [
      { it: 'Nonna: «Lo stuffat di jackfruit è pronto. Mangia, che sei troppo magro!»', de: 'Nonna: „Mein Jackfruit-Eintopf ist fertig. Iss, du bist viel zu dünn!“', es: 'Nonna: «El stuffat de jackfruit está listo. ¡Come, que estás demasiado flaco!»' },
      { it: 'Nonna ha cucinato! Niente coniglio, solo jackfruit.', de: 'Nonna hat gekocht! Kein Kaninchen, nur Jackfruit.', es: '¡Nonna ha cocinado! Nada de conejo, solo jackfruit.' },
      { it: 'Nonna: «Lo stuffat è ancora caldo. Portalo con te!»', de: 'Nonna: „Der Eintopf ist noch heiß. Nimm ihn mit!“', es: 'Nonna: «El stuffat todavía está caliente. ¡Llévatelo!»' },
      { it: 'Nonna: «Chi mangia bene, guida meglio.»', de: 'Nonna: „Wer gut isst, fährt besser.“', es: 'Nonna: «Quien come bien, conduce mejor.»' }
    ],
    stew: [
      { it: 'Che buono! Grazie, Nonna!', de: 'Wie lecker! Danke, Nonna!', es: '¡Qué rico! ¡Gracias, Nonna!' },
      { it: 'Lo stuffat di jackfruit di Nonna ti rimette in forze.', de: 'Nonnas Jackfruit-Eintopf bringt dich wieder zu Kräften.', es: 'El stuffat de jackfruit de Nonna te devuelve las fuerzas.' },
      { it: 'Mmm, jackfruit! Sembra coniglio, ma non lo è.', de: 'Mmm, Jackfruit! Schmeckt wie Kaninchen, ist aber keins.', es: 'Mmm, ¡jackfruit! Parece conejo, pero no lo es.' }
    ],
    notHungry: [{ it: 'Non hai fame adesso.', de: 'Du hast jetzt keinen Hunger.', es: 'Ahora no tienes hambre.' }],
    robbed: [
      { it: 'I pirati ti hanno derubato!', de: 'Die Piraten haben dich ausgeraubt!', es: '¡Los piratas te han robado!' },
      { it: 'Ti hanno preso i rottami. Maledetti corsari!', de: 'Sie haben dir den Schrott abgenommen. Verfluchte Korsaren!', es: 'Te han quitado la chatarra. ¡Malditos corsarios!' },
      { it: 'I predoni ridono e scappano con il bottino.', de: 'Die Plünderer lachen und hauen mit der Beute ab.', es: 'Los saqueadores se ríen y huyen con el botín.' }
    ],
    fled: [{ it: 'Sei scappato, ma i pirati hanno preso il bottino.', de: 'Du bist geflohen, aber die Piraten haben sich die Beute geschnappt.', es: 'Has escapado, pero los piratas se han llevado el botín.' }],
    tripStart: [
      { it: 'Attento ai pirati sulla strada per Żebbuġ!', de: 'Pass auf die Piraten auf dem Weg nach Żebbuġ auf!', es: '¡Cuidado con los piratas en el camino a Żebbuġ!' },
      { it: 'Non fermarti: i predoni vogliono i tuoi rottami!', de: 'Halt nicht an: Die Plünderer wollen deinen Schrott!', es: 'No te pares: ¡los saqueadores quieren tu chatarra!' }
    ],
    officina: [
      { it: 'Ce l’hai fatta! Benvenuto all’Officina di Ġużè.', de: 'Geschafft! Willkommen in Ġużès Werkstatt.', es: '¡Lo lograste! Bienvenido al taller de Ġużè.' },
      { it: 'Ġużè: «Che cosa ripariamo oggi?»', de: 'Ġużè: „Was reparieren wir heute?“', es: 'Ġużè: «¿Qué reparamos hoy?»' }
    ],
    jackfruit3: [{ it: 'Tre jackfruit: stasera Nonna cucina!', de: 'Drei Jackfruits: Heute Abend kocht Nonna!', es: 'Tres jackfruits: ¡esta noche cocina Nonna!' }],
    stewFull: [{ it: 'La pentola è piena: niente posto per altro stuffat.', de: 'Der Topf ist voll: Kein Platz für mehr Jackfruit-Eintopf.', es: 'La olla está llena: no cabe más stuffat.' }]
  };
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  // RB.italian.phrase() silently falls back to praise for unknown kinds, so only ask it for kinds
  // that really exist in the data; otherwise use the built-in lines above.
  function say(kind, dataKinds) {
    var P = RB.data && RB.data.phrases;
    var ks = dataKinds || [kind];
    if (P && RB.italian && RB.italian.phrase) {
      for (var i = 0; i < ks.length; i++) {
        if (Array.isArray(P[ks[i]]) && P[ks[i]].length) {
          try { var p = RB.italian.phrase(ks[i]); if (p && p.it) return p; } catch (e) { }
        }
      }
    }
    var l = TEXT[kind];
    if (l) { var t = pick(l); return t.es ? { it: t.it, de: t.de, es: t.es } : { it: t.it, de: t.de }; }
    try { return (RB.italian && RB.italian.phrase && RB.italian.phrase(kind)) || null; } catch (e2) { return null; }
  }
  function toast(p, opts) {
    if (p && RB.ui && RB.ui.toast) {
      opts = opts || { kind: 'radio', speak: false };
      if (p.es && !opts.es) opts.es = p.es;            // Spanish mode line (learn 'es')
      try { RB.ui.toast(p.it, p.de, opts); } catch (e) { }
    }
  }
  // ui.js may present 'robbed' / 'cooked' / 'stew' / 'taunt' itself by listening on the bus; core only
  // shows its own toast/overlay for an event nobody else listens to (own = core's own listeners).
  function heard(evt, own) { return (handlers[evt] || []).length > (own || 0); }
  function sfx(name) { if (RB.audio && RB.audio.sfx) RB.audio.sfx(name); }
  function floatText(txt, s, dy, col) {
    if (RB.render && RB.render.floatText && s && s.sim) { try { RB.render.floatText(txt, s.sim.state.x, s.sim.state.y + (dy || 2), col || '#ffd34d'); } catch (e) { } }
  }
  function wearSum(st) { var w = st && st.wear; return w ? num(w.motor, 0) + num(w.wheels, 0) + num(w.frame, 0) : 0; }
  function copyWear(w) { return { motor: clamp01(w && w.motor), wheels: clamp01(w && w.wheels), frame: clamp01(w && w.frame) }; }

  // FURIA TOTALE tuning: seconds of rage, and how much each deed fills the meter (1 = full)
  // a number from the skill tree (skills.js), d = without it
  function sk(key, d) { try { return RB.skills ? RB.skills.val(key) : d; } catch (e) { return d; } }
  var FURY = { dur: 6, trick: 0.06, trickBig: 0.14, comboPer1000: 0.1, kill: 0.1, nearMiss: 0.06, sahur: 0.4 };
  var BOSS_REWARD = { boss_pescatore: 60, boss_cavaliere: 100, boss_gigante: 140, boss_rottame: 150, boss_tempesta: 250, boss_corsaro: 400,
    boss_treno: 300, boss_elefante: 260, boss_regina: 500, boss_gabbiere: 320, boss_gladiatori: 450, boss_ammiraglio: 700,
    boss_basilisco: 520, boss_nonna3000: 700, boss_orologiaio: 1000, boss_aaron: 200, boss_francesco: 260 };

  // ------------------------------------------------------------------ game controller
  var game = RB.game = {
    screen: null,
    session: null,
    _timers: [],
    loadout: function () { return RB.save.loadout; },
    // the ridden bike: parts plus what the rider has learned in the library (skills.js)
    stats: function () {
      var st = RB.parts.computeStats(RB.save.loadout);
      try { if (RB.skills && RB.skills.applyStats) st = RB.skills.applyStats(st) || st; } catch (e) { if (root.console) console.error('[skills]', e); }
      return st;
    },
    // experience (skills.js): n points from 'ride' | 'answer' | 'boss' | 'dodge' | 'lesson' ...; summed for the result card
    xp: function (n, source) {
      if (!(RB.skills && RB.skills.gain) || !(n > 0)) return 0;
      var s = game.session, g = null;
      try { g = RB.skills.gain(n, source); } catch (e) { if (root.console) console.error('[xp]', e); }
      if (!g) return 0;
      if (s) { s.xp.gained += g.xp || 0; s.xp.up += g.levels || 0; }
      return g.xp || 0;
    },
    maxStew: function () { return maxStew(); },
    stewHeal: function () { return stewStats().heal; },

    go: function (screenId, params) {
      if (game.screen === 'play' && screenId !== 'play') game._endSessionAudio();
      // The Officina only counts while you are standing in it: leaving the garage ends the visit.
      if (screenId !== 'garage' && screenId !== 'play' && RB.save.atOfficina && !RB.openAll) { RB.save.atOfficina = false; RB.store.save(); }
      game.screen = screenId;
      RB.input.clear();
      if (RB.ui && RB.ui.show) RB.ui.show(screenId, params || {});
      RB.bus.emit('screen', { id: screenId, params: params });
    },

    isUnlocked: function (levelId) {
      var list = RB.levels.list;
      var i = -1;
      for (var k = 0; k < list.length; k++) if (list[k].id === levelId) i = k;
      var w2 = RB.levels.world2 || [];
      for (k = 0; i < 0 && k < w2.length; k++) {
        if (w2[k].id !== levelId) continue;           // world 2: the first needs the Gran Corsaro beaten, then one after another
        var pw = k === 0 ? 'grand_harbour' : w2[k - 1].id;
        return !!(RB.save.levels[pw] && RB.save.levels[pw].done);
      }
      var w3 = RB.levels.world3 || [];
      for (k = 0; i < 0 && k < w3.length; k++) {
        if (w3[k].id !== levelId) continue;           // world 3: the first needs the Regina della Ruggine beaten
        var p3 = k === 0 ? 'ruggine_madre' : w3[k - 1].id;
        return !!(RB.save.levels[p3] && RB.save.levels[p3].done);
      }
      var w4 = RB.levels.world4 || [];
      for (k = 0; i < 0 && k < w4.length; k++) {
        if (w4[k].id !== levelId) continue;           // world 4: the first needs the Ammiraglio beaten
        var p4 = k === 0 ? 'cuore_arca' : w4[k - 1].id;
        return !!(RB.save.levels[p4] && RB.save.levels[p4].done);
      }
      if (i < 0) {                                       // bonus level (e.g. Gżira): opens after def.unlockAfter
        var bd = RB.levels.get && RB.levels.get(levelId), ua = bd && bd.unlockAfter;
        if (!bd || !bd.bonus) return false;
        if (levelId === 'gzira' && RB.places) return RB.places.open('cafe');      // the barista has told you about it, or Mdina is behind you
        return !ua || !!(RB.save.levels[ua] && RB.save.levels[ua].done);
      }
      if (i === 0) return true;
      var prev = RB.save.levels[list[i - 1].id];
      return !!(prev && prev.done);
    },

    // v12: world 2 ("Malta di Sotto") is open once the Gran Corsaro at the Grand Harbour is beaten
    world2Unlocked: function () { var L = RB.save.levels.grand_harbour; return !!(L && L.done); },
    // world 3 ("Malta nel Cielo") opens once the Regina della Ruggine is beaten (and the levels exist)
    world3Unlocked: function () { var L = RB.save.levels.ruggine_madre; return !!(L && L.done) && !!(RB.levels && RB.levels.world3 && RB.levels.world3.length); },

    // world 4 ("Malta nel Tempo") opens once the Ammiraglio dell'Arca is beaten (and the levels exist)
    world4Unlocked: function () { var L = RB.save.levels.cuore_arca; return !!(L && L.done) && !!(RB.levels && RB.levels.world4 && RB.levels.world4.length); },

    // Number of cleared levels — scales the pirates on the way to the mechanic.
    progressIndex: function () {
      var list = (RB.levels && RB.levels.list) || [], n = 0;
      for (var k = 0; k < list.length; k++) { var L = RB.save.levels[list[k].id]; if (L && L.done) n++; }
      return n;
    },

    // What the pirates take if a trip to the Officina fails right now (for the map warning).
    robberyRisk: function () {
      var sc = Math.max(0, RB.save.scrap);          // Phase A: a debt cannot be robbed
      return { scrap: sc >= 10 ? Math.max(10, Math.floor(sc * (0.3 - sk('lossCut', 0)) + 1e-6)) : sc, stew: RB.save.inventory.stew > 0 ? 1 : 0 };
    },

    startLevel: function (levelId) {
      var def = RB.levels.get(levelId);
      if (!def) return;
      // story.js: an unseen chapter intro / prologue plays first, then the ride starts (no DOM → false)
      // then (first ride only) the level's own episode: a short scene that also teaches what will be asked
      var ride = function () { game._load(def, 'level'); };
      var episode = function () {
        var SL = RB.storyLevels;
        try {
          if (SL && SL.play && SL.has && SL.has(def.id) && !RB.save.episodes[def.id] && !(RB.story && RB.story.enabled === false)) {
            var film = function () { if (!SL.play(def, function () { RB.save.episodes[def.id] = 1; RB.store.save(); ride(); })) ride(); };
            if (!(RB.loading && RB.loading.film(def, film))) film();
            return;
          }
        } catch (e) { if (root.console) console.error('[episode]', e); }
        ride();
      };
      if (RB.story && RB.story.beforeLevel && RB.story.beforeLevel(def, episode)) return;
      episode();
    },

    startTrip: function () {
      var def = null, prog = game.progressIndex();
      if (RB.levels && typeof RB.levels.trip === 'function') {
        try { def = RB.levels.trip(RB.save.trips, prog); } catch (e) { if (root.console) console.error('[trip]', e); }
      }
      if (!def) {
        // levels.js without the v2 trip generator: ride a known road as the trip instead.
        var list = (RB.levels && RB.levels.list) || [];
        var src = list[Math.min(list.length - 1, Math.max(0, prog - 1))];
        if (!src) return;
        def = {};
        for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) def[k] = src[k];
        def.id = 'trip'; def.kind = 'trip'; delete def.boss;
        def.name = (RB.levels.officina && RB.levels.officina.name) || { it: 'L’Officina di Ġużè', de: 'Ġużès Werkstatt', es: 'El taller de Ġużè' };
      }
      game._load(def, 'trip');
    },

    // the loading picture (loading.js) fetches and paints everything first; without it the ride starts at once
    _load: function (def, kind) {
      var start = function () { game._startSession(def, kind); };
      if (!(RB.loading && RB.loading.ride(def, kind, start))) start();
    },

    _startSession: function (def, kind) {
      var old = game.session;
      if (old) { game._endRide(old); game._teardown(old); }
      game._clearTimers();
      if (RB.save.atOfficina && !RB.openAll) RB.save.atOfficina = false;
      var runtime = RB.levels.build(def);
      var stats = game.stats();
      // Phase A: the mode and the bike-strength scaling are fixed for the whole ride (a switch counts from the next one)
      var prof = null;
      try { prof = RB.difficulty.forRide(RB.parts.computeStats(RB.save.loadout), def); } catch (eP) { prof = RB.difficulty.profile(); }
      var sim = RB.physics.create(runtime, stats, { difficulty: prof });
      var s = game.session = {
        levelId: def.id, def: def, kind: kind, level: runtime, sim: sim, stats: stats,
        time: 0, scrap: 0, crates: [], quizzes: { asked: 0, correct: 0 },
        quiz: null, quizBoss: false, timeScale: 1, paused: false, over: false, result: null, crashShown: false,
        enemies: null, tricks: null, trickPoints: 0, bestCombo: 0, kills: 0,
        boss: null, bossDefeated: false, jackfruit: 0, stewEaten: 0, flips: { back: 0, front: 0 },
        ended: false, robbed: null, cooked: 0,
        wearStart: copyWear(sim.state.wear || RB.save.wear),
        _slowT: 0, _slowK: 1, _stew: null, _tauntT: 0,
        six7: { got: {}, paid: 0, n: 0, scrap: 0 }, _s7: { speedT: 0, air: false, x0: 0, t0: 0, lastScrap: 0 },
        // v13 FURIA TOTALE: meter 0..1 (tricks, combos, kills, near misses), ready when full, then t seconds left
        fury: { meter: 0, active: false, t: 0, dur: FURY.dur + sk('furyAdd', 0), ready: false, count: 0 }, _furyKey: false,
        difficulty: prof.id || RB.difficulty.get(), profile: prof,
        // Phase A: quiz gates are mandatory (queued when one is already open, asked before the result)
        quizQueue: [], gates: { total: 0, asked: 0 }, _finishPending: false, quizPenalty: { n: 0, hp: 0 },
        xp: { gained: 0, up: 0, dodges: 0 },            // experience of this ride
        _cine: 0                                        // seconds of a camera moment left (the ride nearly stands still)
      };
      if (RB.weather) { RB.weather.start(kind === 'trip' ? null : def, runtime); RB.weather.apply(sim); }
      s.gates.total = runtime.objects.filter(function (o) { return o.type === 'quiz' && !(o.x > runtime.finishX + 1); }).length;
      if (RB.enemies && typeof RB.enemies.create === 'function') {
        try { s.enemies = RB.enemies.create(runtime, sim, stats, { difficulty: prof }) || null; } catch (e) { s.enemies = null; if (root.console) console.error('[enemies]', e); }
      }
      if (RB.tricks && typeof RB.tricks.create === 'function') {
        try { s.tricks = RB.tricks.create(sim) || null; } catch (e2) { s.tricks = null; if (root.console) console.error('[tricks]', e2); }
      }
      if (RB.skills && RB.skills.ride) { try { RB.skills.ride.start(s); } catch (eR) { if (root.console) console.error('[skills]', eR); } }
      if (RB.audio) { if (RB.audio.setEngine) RB.audio.setEngine(stats.sound); }
      if (RB.italian && RB.italian.warm) { try { RB.italian.warm(); } catch (eW) { } }
      game.go('play', { levelId: def.id, kind: kind });
      if (RB.places) { try { RB.places.rideStart(s); } catch (eR) { if (root.console) console.error('[places]', eR); } }
      if (RB.quests && RB.quests.rideStart) { try { RB.quests.rideStart(s); } catch (eQ) { if (root.console) console.error('[quests]', eQ); } }
      if (kind === 'level' && game._chapterStart(def)) game.cine(s, { x: sim.state.x + 9, y: sim.state.y + 7, zoom: 0.62, sec: 2.2 });
    },

    pause: function (on) {
      var s = game.session; if (!s || s.over) return;
      s.paused = (on === undefined) ? !s.paused : !!on;
      RB.input.clear();
      RB.bus.emit('pause', { paused: s.paused });
    },

    // No checkpoints in v2: every retry restarts the whole level.
    retry: function () {
      var s = game.session; if (!s) return;
      if (s.kind === 'trip') {
        if (game._fleeing(s)) { game.quit(); return; }   // giving up mid-trip = the pirates win
        game._endRide(s);
        game.startTrip();
        return;
      }
      game._endRide(s);
      game.startLevel(s.levelId);
    },

    respawn: function () { game.retry(); },             // v1 API name; checkpoints are gone

    quit: function () {
      var s = game.session, fled = null;
      if (s) {
        if (game._fleeing(s)) fled = game._rob(s, true);
        game._endRide(s);
        game._teardown(s);
      }
      game._clearTimers();
      game.session = null;
      game.go('map');
      if (fled) game._announceRobbed(fled, null);
    },

    // true while abandoning the ride would be an escape from a running, not yet lost trip
    _fleeing: function (s) {
      if (!s || s.kind !== 'trip' || s.over || s.robbed) return false;
      var st = s.sim.state;
      if (st.crashed || st.outOfEnergy) return true;
      return s.time > 4 || num(st.distance, 0) > 15;     // grace: a trip started by mistake costs nothing
    },

    _rob: function (s, fled) {
      var risk = game.robberyRisk();
      RB.save.scrap -= risk.scrap;
      if (risk.stew) RB.save.inventory.stew--;
      RB.save.robbed++;
      var info = { lost: risk.scrap, stewLost: risk.stew, scrapLeft: RB.save.scrap, fled: !!fled, phrase: say(fled ? 'fled' : 'robbed', fled ? [] : ['robbed']) };
      if (s) s.robbed = info;
      RB.store.save();
      return info;
    },

    _announceRobbed: function (info, s) {
      var external = heard('robbed');
      RB.bus.emit('robbed', info);
      if (external) return;
      if (RB.ui && typeof RB.ui.showRobbed === 'function') { RB.ui.showRobbed(info); return; }
      if (s && game.session === s && RB.ui && RB.ui.showCrash) { RB.ui.showCrash({ reason: 'robbed', phrase: info.phrase, robbed: info, kind: 'trip' }); return; }
      toast({ it: info.phrase.it + ' −' + info.lost + ' ⚙', de: info.phrase.de + ' −' + info.lost + ' ⚙', es: info.phrase.es ? info.phrase.es + ' −' + info.lost + ' ⚙' : '' }, { kind: 'info', speak: false, duration: 4 });
    },

    // Ride is lost (crash / empty tank): levels show the crash card, trips get robbed.
    _fail: function (s, reason, phrase) {
      if (game.session !== s || s.over) return;
      if (s.kind === 'trip') {
        var info = s.robbed ? null : game._rob(s, false);   // pirates first, Nonna cooks afterwards
        game._endRide(s);
        if (info) game._announceRobbed(info, s);
        return;
      }
      game._endRide(s);
      if (RB.ui && RB.ui.showCrash) RB.ui.showCrash({ reason: reason, phrase: phrase, kind: s.kind, wear: copyWear(RB.save.wear) });
    },

    // Everything that happens exactly once when a ride ends, however it ends.
    _endRide: function (s) {
      if (!s || s.ended) return;
      s.ended = true;
      if (RB.setpiece) RB.setpiece.tick(null, 0);
      var st = s.sim.state, sv = RB.save;
      if (st.wear) sv.wear = copyWear(st.wear);
      sv.stats.distance += Math.round(num(st.distance, 0));
      sv.stats.kills += s.kills;
      var tr = s.tricks, T = sv.tricks;
      var best = Math.max(s.bestCombo, tr ? nonNegInt(tr.best) : 0);
      var total = Math.max(s.trickPoints, tr ? nonNegInt(tr.total) : 0);
      s.trickScore = total;
      s.bestCombo = best;
      T.best = Math.max(T.best, best);
      T.total += total;
      T.backflips += s.flips.back;
      T.frontflips += s.flips.front;
      if (s.kind === 'level' && total > 0) {
        var L = sv.levels[s.def.id] || (sv.levels[s.def.id] = { done: false, stars: 0, best: null, trick: 0 });
        L.trick = Math.max(nonNegInt(L.trick), total);
      }
      s.cooked = game._cook();
      // the ride is over: the trick tracker stops listening on the bus (the enemies stay visible behind the
      // crash card / finish banner and are torn down by game._teardown on retry, quit or the next ride)
      if (tr && typeof tr.destroy === 'function') { try { tr.destroy(); } catch (e) { } }
      RB.store.save();
    },

    // Session objects that must not outlive the ride: trick tracker (bus listeners) and enemy manager.
    _teardown: function (s) {
      if (!s) return;
      if (s.tricks && typeof s.tricks.destroy === 'function') { try { s.tricks.destroy(); } catch (e) { } }
      if (s.enemies && typeof s.enemies.destroy === 'function') { try { s.enemies.destroy(); } catch (e2) { } }
    },

    // Nonna turns 3 jackfruit into 1 vegan "rabbit" stew (max maxStew() portions: 5, more with her pot).
    _cook: function () {
      var inv = RB.save.inventory, n = 0;
      var cap = maxStew();
      while (inv.jackfruit >= JACKFRUIT_PER_STEW && inv.stew < cap) { inv.jackfruit -= JACKFRUIT_PER_STEW; inv.stew++; n++; }
      if (n) {
        var ph = say('cooked', ['cooked', 'stew_cooked', 'nonna']);
        var shown = heard('cooked');
        RB.bus.emit('cooked', { count: n, stew: inv.stew, jackfruit: inv.jackfruit, phrase: ph });
        if (!shown) toast(ph, { kind: 'radio', speak: ph.it, duration: 4, who: 'nonna' });
      }
      return n;
    },

    eatStew: function () {
      var s = game.session, inv = RB.save.inventory;
      if (!s || game.screen !== 'play' || s.over || s.paused || s.quiz || inv.stew <= 0) return false;
      var st = s.sim.state;
      if (st.crashed) return false;
      if (num(st.hp, 0) >= num(st.hpMax, 0) - 0.5 && wearSum(st) < 0.03) {   // don't waste a portion
        toast(say('notHungry'), { kind: 'info', speak: false, duration: 1.6 });
        return false;
      }
      inv.stew--;
      s.stewEaten++;
      RB.save.stats.stewEaten++;
      var before = num(st.hp, 0);
      var k = stewStats().heal;
      game._heal(s, 45 * k, 0.25 * k);
      sfx('pickup');
      haptic(20);
      floatText('+' + Math.max(0, Math.round(num(st.hp, 0) - before)) + ' ♥  Stuffat!', s, 2.6, '#8dff6a');
      var ph = say('stew', ['stew', 'eat']);
      if (!heard('stew')) toast(ph, { kind: 'info', speak: false, duration: 2 });
      RB.bus.emit('stew', { left: inv.stew, hp: st.hp, hpMax: st.hpMax, phrase: ph });
      RB.store.save();
      return true;
    },

    _heal: function (s, hp, repair) {
      var sim = s.sim, st = sim.state;
      if (typeof sim.heal === 'function') { sim.heal(hp, repair); return; }
      // physics without the v2 heal(): do the documented effect by hand
      if (typeof st.hp === 'number') st.hp = Math.min(num(st.hpMax, st.hp), st.hp + hp);
      if (st.wear) ['motor', 'wheels', 'frame'].forEach(function (z) { st.wear[z] = Math.max(0, num(st.wear[z], 0) - repair); });
    },

    // Short cinematic slow-motion (big tricks, boss hits). Real seconds; never overrides a quiz.
    slowmo: function (sec, scale) {
      var s = game.session; if (!s) return;
      if (sec > s._slowT) s._slowT = sec;
      s._slowK = RB.util.clamp(scale == null ? 0.35 : scale, 0.1, 1);
    },

    // the first ride of the first level of a chapter opens with a camera move
    _chapterStart: function (def) {
      var L = RB.save.levels[def.id];
      if (L && L.done) return false;
      try { var ch = RB.levels.chapterOf && RB.levels.chapterOf(def.id); return !!(ch && ch.levels && ch.levels[0] === def.id) && (def.n | 0) > 1; } catch (e) { return false; }
    },
    // camera moment inside a ride (render.js): eased camera + letterbox; the ride nearly stands still meanwhile
    cine: function (s, o) {
      if (!s || game.session !== s || s.over || !(RB.render && typeof RB.render.cine === 'function')) return false;
      try { RB.render.cine({ x: o.x, y: o.y, zoom: o.zoom, bars: true, sec: o.sec }); } catch (e) { return false; }
      s._cine = Math.max(s._cine, o.sec);
      RB.input.clear();
      return true;
    },

    answerQuiz: function (correct) {
      var s = game.session; if (!s || !s.quiz) return;
      var q = s.quiz, boss = s.quizBoss;
      s.quiz = null; s.quizBoss = false;
      s.timeScale = 1;
      var second = !!s._isSecond; s._isSecond = false;         // skill "Seconda occasione": the extra question after a mistake
      if (!second) s.quizzes.asked++;
      var res = RB.italian.answer(q, !!correct) || { reward: 1 };
      var reward = (res.reward || 1) * (boss ? 2 : 1) + (correct ? sk('quizScrap', 0) : 0);
      if (correct) {
        s.quizzes.correct++;
        s.scrap += reward;
        game.xp(boss ? 8 : 4, 'answer');
        if (s.sim.addBoost) s.sim.addBoost(1.5 + sk('quizBoost', 0));
        if (s.sim.addEnergy) s.sim.addEnergy(0.12 + sk('quizEnergy', 0));
        if (second && s._secondHp > 0 && s.sim.heal) s.sim.heal(s._secondHp, 0);
        if (boss && s.enemies && typeof s.enemies.damageBoss === 'function') {
          try { s.enemies.damageBoss(0.15 + sk('duelAdd', 0)); } catch (e) { if (root.console) console.error('[damageBoss]', e); }
          game.slowmo(0.35, 0.4);
          haptic(40);
        }
        floatText('+' + reward + ' ⚙', s, 2, '#ffd34d');
        // world 4 "Ora d'oro": a right answer slows everything hostile for a moment
        if (s.def.world === 4 && s.sim.goldenHour) s.sim.goldenHour(3.5 + sk('goldenAdd', 0));
      } else {
        if (!second) {                                         // (a wrong second answer: the first mistake has already been paid)
          if (s.sim.addEnergy) s.sim.addEnergy(-0.08);
          var lostHp = game._quizPenalty(s, boss);
          // the teacher boss shows a red cross on his board
          if (boss && s.enemies && typeof s.enemies.quizWrong === 'function') { try { s.enemies.quizWrong(); } catch (e) { if (root.console) console.error('[quizWrong]', e); } }
          if (sk('second', 0) > 0 && !s._secondUsed && !s.sim.state.crashed) {
            s._secondUsed = true; s._secondHp = lostHp;
            s.quizQueue.unshift({ boss: boss, second: true, grammar: !!s._quizGrammar });
          }
        }
      }
      sfx(correct ? 'correct' : 'wrong');
      RB.bus.emit('quizResult', { correct: !!correct, question: q, reward: correct ? reward : 0, boss: boss });
      RB.store.save();
      game._nextQuiz(s);
    },

    // Phase A: a wrong answer during a ride costs integrity: 8 % of hpMax × the mode's damage multiplier.
    // No mode lets a wrong answer kill: the bike always keeps at least 1 HP (Ultra just costs the most, 20 %).
    // FURIA TOTALE does not protect, armour does not soak it. Lessons / flashcards outside a ride never get here.
    _quizPenalty: function (s, boss) {
      var st = s.sim.state, prof = s.profile || RB.difficulty.profile(s.difficulty);
      if (st.crashed || st.finished) return 0;
      var hpMax = Math.max(1, num(st.hpMax, 1));
      var qp = RB.difficulty.quizPenalty(prof, st), dmg = qp.dmg, lethal = qp.lethal;
      if (!lethal && s.quizPenalty.n === 0) dmg = Math.max(1, Math.round(dmg * sk('firstMistake', 1)));
      var lost = 0;
      if (typeof s.sim.drain === 'function') lost = s.sim.drain(dmg, lethal);
      else { var before = num(st.hp, 0); st.hp = lethal ? Math.max(0, before - dmg) : Math.max(Math.min(before, 1), before - dmg); lost = before - st.hp; }
      var killed = !!st.crashed || num(st.hp, 1) <= 0;
      var n = Math.max(0, Math.round(lost));
      s.quizPenalty.n++; s.quizPenalty.hp += lost;
      floatText('−' + n + ' ♥', s, 2.4, '#ff4d4d');
      haptic(killed ? [60, 40, 120] : 70);
      toast(killed
        ? { it: 'Risposta sbagliata! Fatale!', de: 'Falsche Antwort! Tödlich!', es: '¡Respuesta equivocada! ¡Fatal!' }
        : { it: 'Risposta sbagliata! −' + n + ' integrità', de: 'Falsche Antwort! −' + n + ' Zustand', es: '¡Respuesta equivocada! −' + n + ' integridad' },
        { kind: 'warn', speak: false, duration: 2 });
      RB.bus.emit('quizPenalty', { dmg: lost, hp: num(st.hp, 0), hpMax: hpMax, lethal: lethal, killed: killed, boss: !!boss, mode: prof.id });
      return lost;
    },
    // open a quiz card (gate or boss duel); false when there is no question
    // grammar: the language teacher asks grammar only (no vocabulary topic = nextQuestion picks from the grammar)
    _openQuiz: function (s, boss, second, grammar) {
      var q = RB.italian.nextQuestion({ topic: grammar && s.def.grammar ? null : s.def.topic, grammar: s.def.grammar, boss: boss });
      if (!q) return false;
      if (!boss && !second) s.gates.asked++;
      s._isSecond = !!second; s._quizGrammar = !!grammar;
      if (second) toast({ it: 'Seconda occasione!', de: 'Zweite Chance!', es: '¡Segunda oportunidad!' }, { kind: 'info', speak: false, duration: 1.8 });
      s.quiz = q;
      s.quizBoss = boss;
      s.timeScale = 0.08;
      RB.input.clear();
      sfx('quiz');
      RB.ui && RB.ui.showQuiz && RB.ui.showQuiz(q, { boss: boss });
      return true;
    },
    // after an answer: the next queued gate, then a finish that was waiting for the gates
    // (the answer's feedback stays on screen for a moment; the ride is held meanwhile)
    _nextQuiz: function (s, now) {
      if (game.session !== s || s.quiz || s.ended) return;
      var st = s.sim.state;
      if (!now && (s.quizQueue.length || s._finishPending)) {
        if (s.quizQueue.length) s.timeScale = 0.08;
        game._later(1.7, function () { if (game.session === s && !s.quiz) { s.timeScale = 1; game._nextQuiz(s, true); } });
        return;
      }
      while (s.quizQueue.length && !st.crashed) {
        var nx = s.quizQueue.shift();
        if (game._openQuiz(s, !!nx.boss, !!nx.second, !!nx.grammar)) return;
      }
      if (s._finishPending && !s.over && !st.crashed) { s._finishPending = false; sfx('finish'); game._finish(); }
    },

    // Timers belong to the session that was current when they were set: after quit/retry they never fire.
    _later: function (sec, fn) { game._timers.push({ t: sec, fn: fn, s: game.session }); },
    _clearTimers: function () { game._timers = []; },
    _tickTimers: function (dt) {
      if (!game._timers.length) return;
      var due = [];
      game._timers = game._timers.filter(function (tm) { tm.t -= dt; if (tm.t <= 0) { due.push(tm); return false; } return true; });
      due.forEach(function (tm) {
        if (tm.s !== game.session) return;
        try { tm.fn(); } catch (e) { console.error(e); }
      });
    },
    _endSessionAudio: function () { if (RB.audio && RB.audio.update) { try { RB.audio.update(null, 0); } catch (e) { } } },

    // One simulation frame of the running ride: sim → enemies → tricks.
    _stepSession: function (dt) {
      var s = game.session; if (!s || s.paused) return;
      var st = s.sim.state;
      var k = 1;
      if (s._slowT > 0) { s._slowT -= dt; if (!s.quiz) k = s._slowK; }
      var slowCine = s._cine > 0;                      // the ride stands still, the show goes on (enemies get `cine` to play poses)
      if (slowCine) { s._cine = Math.max(0, s._cine - dt); k = Math.min(k, 0.02); if (s.enemies) s.enemies.cineT = (s.enemies.cineT || 0) + dt; }
      if (RB.setpiece) { var spk = RB.setpiece.tick(s, dt); if (!s.quiz) k = Math.min(k, spk); }      // the great leap, the storm (setpiece.js)
      var sdt = dt * s.timeScale * k;
      if (RB.weather) { RB.weather.update(dt * s.timeScale, s.sim.state.x); RB.weather.apply(s.sim); }
      if (RB.quests && RB.quests.update) RB.quests.update(s, sdt);
      if (RB.places) RB.places.update(s);
      if (RB.cinema && RB.cinema.tick) RB.cinema.tick(s);
      var inp = (st.crashed || s.over) ? NO_INPUT : RB.input;
      s._hpPrev = num(st.hp, 0); s._wearPrev = wearSum(st);
      // FURIA TOTALE: a fresh press of R / the fury button fires it when the meter is full
      var fk = !!(inp && inp.fury);
      if (fk && !s._furyKey) game.fury();
      s._furyKey = fk;
      s.sim.step(sdt, inp);
      game._furyTick(s, sdt);
      if (s.enemies && s.enemies.update) s.enemies.update(sdt, inp);
      if (s.tricks && s.tricks.update) s.tricks.update(sdt, inp);
      if (RB.skills && RB.skills.ride) RB.skills.ride.tick(s, sdt, dt);                               // abilities of the skill tree
      game._six7Tick(s, dt);
      if (s._stew) {
        // stew pot picked up this frame: heal unless physics already did it during the step
        var p = s._stew; s._stew = null;
        if (!st.crashed && !(num(st.hp, 0) > p.hp + 0.5) && !(wearSum(st) < p.wear - 0.005)) game._heal(s, 45, 0.2);
      }
      if (s._tauntT > 0) s._tauntT -= dt;
      if (!s.over && !st.crashed && !s.quiz) s.time += sdt;
      RB.save.stats.playTime += dt;
    },

    // ---- v13 FURIA TOTALE
    // fill the meter (only while not raging); emits furyMeter and, when it tops out, furyReady
    furyAdd: function (amount, why) {
      var s = game.session; if (!s || s.over || !s.fury) return 0;
      var f = s.fury;
      if (f.active || !(amount > 0)) return f.meter;
      amount *= sk('furyMul', 1);
      var was = f.meter;
      f.meter = Math.min(1, f.meter + amount);
      if (f.meter !== was) RB.bus.emit('furyMeter', { meter: f.meter, why: why || null });
      if (f.meter >= 1 && !f.ready) { f.ready = true; RB.bus.emit('furyReady', {}); sfx('boost'); }
      return f.meter;
    },
    // trigger it (R key / touch button / tests). true when it started.
    fury: function () {
      var s = game.session; if (!s || s.over || s.paused || !s.fury) return false;
      var f = s.fury, st = s.sim.state;
      if (!f.ready || f.active || st.crashed || st.finished) return false;
      f.active = true; f.ready = false; f.t = f.dur; f.count++;
      if (s.sim.setFury) s.sim.setFury(true, f.dur);
      RB.bus.emit('furyStart', { dur: f.dur });
      if (RB.audio && RB.audio.hype) { try { RB.audio.hype(true, 'furia'); } catch (e) { } }
      haptic(80);
      return true;
    },
    _furyTick: function (s, dt) {
      var f = s && s.fury; if (!f || !f.active) return;
      var st = s.sim.state;
      f.t -= dt;
      if (f.t <= 0 || st.crashed || st.finished || s.over) game._furyEnd(s);
    },
    _furyEnd: function (s) {
      var f = s && s.fury; if (!f || !f.active) return;
      f.active = false; f.t = 0; f.meter = 0; f.ready = false;
      if (s.sim && s.sim.setFury) s.sim.setFury(false);
      RB.bus.emit('furyEnd', {});
      RB.bus.emit('furyMeter', { meter: 0, why: 'end' });
    },

    _finish: function () {
      var s = game.session; if (!s || s.over) return;
      s.over = true;
      // a combo still running at the finish line is banked on the spot
      var open = s.tricks && s.tricks.combo;
      if (open && open.points > 0) {
        var op = nonNegInt(open.points);
        s.trickPoints += op;
        if (op > s.bestCombo) s.bestCombo = op;
        s.scrap += Math.floor(op / 120);
      }
      game._endRide(s);
      var care = sk('service', 0);                             // skill "Mani d'oro": a finished ride ends with a free service
      if (care > 0) ['motor', 'wheels', 'frame'].forEach(function (z) { RB.save.wear[z] = Math.max(0, num(RB.save.wear[z], 0) - care); });
      if (s.kind === 'trip') { game._finishTrip(s); return; }
      var def = s.def;
      var prev = RB.save.levels[def.id] || { done: false, stars: 0, best: null, trick: 0 };
      var quizRatio = s.quizzes.asked ? s.quizzes.correct / s.quizzes.asked : 0;
      var crateTotal = s.level.objects.filter(function (o) { return o.type === 'crate'; }).length;
      var stars = 1;
      if (s.time <= def.parTime) stars++;
      if ((s.quizzes.asked > 0 && quizRatio >= 0.75) || (s.quizzes.asked === 0 && crateTotal > 0 && s.crates.length >= crateTotal * 0.5)) stars++;
      if (six7Time(s.time)) game.six7('time', { s: s });
      var finishBonus = 10 + (def.difficulty || 1) * 10 + sk('friendScrap', 0);
      var starBonus = Math.max(0, stars - (prev.stars || 0)) * 15;
      var diffMul = RB.difficulty.reward();
      var scrapBase = s.scrap + finishBonus + starBonus;
      var total = Math.round(scrapBase * diffMul);        // v13: harder modes pay more (Normale ×1)
      RB.save.scrap += total;
      var firstClear = !prev.done;
      var trickBest = Math.max(nonNegInt(prev.trick), s.trickScore || 0);
      RB.save.levels[def.id] = {
        done: true, stars: Math.max(prev.stars || 0, stars),
        best: prev.best == null ? s.time : Math.min(prev.best, s.time),
        trick: trickBest
      };
      game.xp(Math.round((20 + 10 * stars) * (firstClear ? 1 : 0.4)), 'ride');
      RB.store.save();
      s.result = {
        kind: 'level', xp: s.xp,
        levelId: def.id, time: s.time, parTime: def.parTime, stars: stars, newBest: prev.best == null || s.time < prev.best,
        scrapRide: s.scrap, finishBonus: finishBonus, starBonus: starBonus, scrapTotal: total,
        diff: RB.difficulty.get(), diffMul: diffMul, scrapBase: scrapBase, furies: s.fury ? s.fury.count : 0,
        crates: s.crates.slice(), crateTotal: crateTotal,
        quizzes: { asked: s.quizzes.asked, correct: s.quizzes.correct }, firstClear: firstClear,
        trickPoints: s.trickScore || 0, bestCombo: s.bestCombo, trickBest: trickBest,
        newTrickBest: (s.trickScore || 0) > nonNegInt(prev.trick),
        backflips: s.flips.back, frontflips: s.flips.front,
        kills: s.kills, boss: s.bossDefeated ? s.boss : null, bossDefeated: s.bossDefeated,
        jackfruit: s.jackfruit, stewEaten: s.stewEaten, cooked: s.cooked,
        inventory: { jackfruit: RB.save.inventory.jackfruit, stew: RB.save.inventory.stew },
        wear: copyWear(RB.save.wear), wearBefore: s.wearStart,
        six7: s.six7.n, six7Scrap: s.six7.scrap, six7Total: Object.keys(RB.save.meme.found).length
      };
      game._later(1.6, function () {
        // story.js: the café arrival / the ending play before the results (no DOM → false)
        if (RB.story && RB.story.afterLevel && RB.story.afterLevel(def, function () { if (game.session === s) game.go('results', s.result); })) return;
        game.go('results', s.result);
      });
    },

    _finishTrip: function (s) {
      var tripMul = RB.difficulty.reward();
      if (tripMul !== 1) s.scrap = Math.round(s.scrap * tripMul);
      RB.save.scrap += s.scrap;
      RB.save.trips++;
      RB.save.atOfficina = true;
      RB.store.save();
      s.result = {
        kind: 'trip', levelId: 'trip', time: s.time, scrapRide: s.scrap, scrapTotal: s.scrap,
        trickPoints: s.trickScore || 0, bestCombo: s.bestCombo, kills: s.kills,
        jackfruit: s.jackfruit, stewEaten: s.stewEaten, cooked: s.cooked,
        wear: copyWear(RB.save.wear), wearBefore: s.wearStart, trips: RB.save.trips
      };
      RB.bus.emit('officina', s.result);
      toast(say('officina', ['officina']), { kind: 'radio', speak: false });
      game._later(1.6, function () {
        RB.save.atOfficina = true;
        game.go('garage', { atOfficina: true, trip: s.result, back: 'map' });
      });
    }
  };

  // ------------------------------------------------------------------ v11 "SIX SEVEN" (the 6-7 meme)
  // Whenever a 67 shows up in play the rider gets a bonus: +67 scrap, a big "SIX SEVEN!" pop (ui), a jingle and
  // the TIKI hype clip (audio). Each kind pays at most once per ride (bank/quiz: once per save) and a ride
  // pays for at most SIX7.CAP of them (Tung Tung's +67 is extra). Event: 'sixseven' {kind, label, scrap, ...}.
  var SIX7 = {
    BONUS: 67, CAP: 3, HOLD: 0.3,
    KINDS: {
      speed: { it: '67 km/h!', de: 'Genau 67 km/h!', es: '¡67 km/h!' },
      scrap: { it: '67 rottami!', de: 'Genau 67 Schrott!', es: '¡67 chatarras!' },
      hp: { it: 'Integrità 67!', de: 'Zustand genau 67!', es: '¡Integridad 67!' },
      jump: { it: 'Salto da 6,7 m!', de: 'Sprung über 6,7 m!', es: '¡Salto de 6,7 m!' },
      combo: { it: 'Combo col 67!', de: 'Kombo mit 67!', es: '¡Combo con 67!' },
      time: { it: 'Tempo col 67!', de: 'Zeit mit 67!', es: '¡Tiempo con 67!' },
      bank: { it: '67 rottami in tasca!', de: 'Genau 67 Schrott gespart!', es: '¡67 chatarras ahorradas!', save: true },
      quiz: { it: 'La 67ª risposta giusta!', de: 'Die 67. richtige Antwort!', es: '¡La respuesta correcta n.º 67!', save: true },
      sahur: { it: 'Sahur sconfitto!', de: 'Sahur besiegt!', es: '¡Sahur derrotado!' }
    }
  };
  // a finish time "with a 67": 67.x s (shown 1:07.x) or the digits on the clock contain 67 (0:06.7, 1:16.7, 0:46.7 …)
  function six7Time(t) {
    if (!(t > 0)) return false;
    if (Math.floor(t) === 67) return true;
    return String(RB.util.fmtTime(t)).replace(/\D/g, '').indexOf('67') >= 0;
  }
  // award one 67 bonus. o: {s: session (default the live one), free: ignore the per-ride cap, value}
  game.six7 = function (kind, o) {
    o = o || {};
    var K = SIX7.KINDS[kind]; if (!K) return null;
    var meme = RB.save.meme, s = o.s !== undefined ? o.s : live();
    if (K.save && meme.found[kind]) return null;
    if (s && s.six7.got[kind]) return null;
    var paid = 0, capped = false;
    if (s && !K.save) {
      s.six7.got[kind] = 1; s.six7.n++;
      if (o.free || s.six7.paid < SIX7.CAP) { paid = SIX7.BONUS; if (!o.free) s.six7.paid++; }
      else capped = true;
      s.scrap += paid; s.six7.scrap += paid;
      s._s7.lastScrap = s.scrap;               // the bonus itself never counts as "the counter hit 67"
    } else {                                   // once-per-save kinds go straight into the saved scrap
      if (s) { s.six7.n++; }
      paid = SIX7.BONUS;
      RB.save.scrap += paid;
      game._s7bank = RB.save.scrap;
    }
    var first = !meme.found[kind];
    meme.found[kind] = 1; meme.n67++; meme.scrap67 += paid;
    var ev = { kind: kind, label: { it: K.it, de: K.de, es: K.es }, scrap: paid, capped: capped, first: first,
      count: meme.n67, kinds: Object.keys(meme.found).length, total: Object.keys(SIX7.KINDS).length, value: o.value };
    if (paid) floatText('+' + paid + ' ⚙  6-7!', s, 3.6, '#ffe14d');
    haptic(40);
    RB.bus.emit('sixseven', ev);
    RB.store.save();
    return ev;
  };
  game.six7Kinds = function () { return Object.keys(SIX7.KINDS); };
  // per ride frame: speedometer, scrap counter, integrity and jump length
  game._six7Tick = function (s, dt) {
    if (!s || s.over || s.ended || !s.six7) return;
    var st = s.sim.state, m = s._s7;
    if (st.crashed) { m.speedT = 0; m.air = false; return; }
    // the HUD speedometer shows exactly 67 km/h for SIX7.HOLD seconds (a 66/68 flicker does not reset it)
    var sp = Math.round(Math.abs(num(st.speed, 0)) * 3.6);
    if (sp === 67 && !s.setpiece) { m.speedT += dt; if (m.speedT >= SIX7.HOLD) game.six7('speed', { s: s }); }
    else if (sp < 66 || sp > 68) m.speedT = 0;
    // the ride's scrap counter lands on 67 (pickups, kills, tricks — not the 67 bonus itself)
    if (s.scrap !== m.lastScrap) { m.lastScrap = s.scrap; if (s.scrap === 67) game.six7('scrap', { s: s }); }
    // integrity: after taking damage the bike sits at exactly 67 hp
    var hp = num(st.hp, 0), hpMax = num(st.hpMax, 0);
    if (hp < hpMax - 0.5 && hpMax > 67.5 && Math.round(hp) === 67) game.six7('hp', { s: s });
    // a jump that carries the bike 6.7 m (take-off to landing, rounded to 10 cm)
    if (st.airborne && !m.air) { m.air = true; m.x0 = num(st.x, 0); m.t0 = num(st.t, 0); }
    else if (!st.airborne && m.air) {
      m.air = false;
      var len = num(st.x, 0) - m.x0;
      if (num(st.t, 0) - m.t0 >= 0.3 && Math.round(len * 10) === 67) game.six7('jump', { s: s, value: len });
    }
  };
  // every frame on every screen: the saved scrap total / the 67th right answer (once per save)
  game._six7Global = function () {
    var sv = RB.save; if (!sv || !sv.meme) return;
    if (game._s7bank === undefined) { game._s7bank = sv.scrap; game._s7quiz = sv.stats.quizOk; return; }
    if (sv.scrap !== game._s7bank) { game._s7bank = sv.scrap; if (sv.scrap === 67) game.six7('bank', { s: null }); }
    if (sv.stats.quizOk !== game._s7quiz) { game._s7quiz = sv.stats.quizOk; if (sv.stats.quizOk === 67) game.six7('quiz', { s: live() }); }
  };

  // ------------------------------------------------------------------ session event wiring
  function topicOf(s) { return s && s.def ? s.def.topic : null; }
  function live() { var s = game.session; return (s && !s.ended && game.screen === 'play') ? s : null; }
  var wired = false;
  function wire() {
    if (wired) return;
    wired = true;
    RB.bus.on('pickup', function (e) {
      var s = live(); if (!s || !e || !e.obj) return;
      var type = e.obj.type, inv = RB.save.inventory;
      if (type === 'scrap') {
        s.scrap += e.obj.value || 1;
        sfx('scrap');
      } else if (type === 'fuel') {
        sfx('pickup');
      } else if (type === 'jackfruit') {
        s.jackfruit++;
        inv.jackfruit = Math.min(MAX_JACKFRUIT, inv.jackfruit + 1);
        sfx('pickup');
        floatText('+1 Jackfruit', s, 2.4, '#b6f25a');
        if (inv.jackfruit >= JACKFRUIT_PER_STEW && inv.jackfruit - 1 < JACKFRUIT_PER_STEW) {
          toast(say(inv.stew >= maxStew() ? 'stewFull' : 'jackfruit3'), { kind: 'info', speak: false, duration: 2.5 });
        }
      } else if (type === 'stew') {
        if (e.healed || e.obj.healed) s._stew = null;
        else s._stew = { hp: num(s._hpPrev, num(s.sim.state.hp, 0)), wear: num(s._wearPrev, wearSum(s.sim.state)) };
        sfx('pickup');
        floatText('Stuffat di Nonna! +♥', s, 2.6, '#8dff6a');
      }
    });
    RB.bus.on('crate', function (e) {
      var s = live(); if (!s) return;
      var w = RB.italian.crateWord(topicOf(s));
      if (!w) return;
      s.crates.push(w.id);
      RB.save.stats.wordsCollected++;
      sfx('crate');
      RB.ui && RB.ui.toast && RB.ui.toast(w.it, w.de, { kind: 'crate', speak: w.it, word: w });
    });
    RB.bus.on('quiz', function (e) {
      var s = live(); if (!s || s.over) return;
      var st = s.sim.state; if (st.crashed) return;
      var boss = !!(e && e.boss);
      // Phase A: a gate passed while another card is open is not lost: it is asked right after
      if (s.quiz) { s.quizQueue.push({ boss: boss, grammar: !!(e && e.grammar) }); return; }
      game._openQuiz(s, boss, false, !!(e && e.grammar));
    });
    RB.bus.on('sign', function (e) {
      if (!live() || !e || !e.obj) return;
      RB.ui && RB.ui.toast && RB.ui.toast(e.obj.it, e.obj.de, { kind: 'sign', speak: false, es: e.obj.es });
    });
    // nobody talks during the ride: the 'radio' lines of the levels are not shown and not read out any more (the story tells what matters before and after)
    RB.bus.on('explode', function () { sfx('explode'); haptic(30); });
    RB.bus.on('boostpad', function () { sfx('boost'); });
    RB.bus.on('dodge', function () { sfx('boostsoft'); });          // v4 "Schivata!"
    RB.bus.on('land', function (e) { if (e && e.hard) { sfx('land'); haptic(15); } });
    RB.bus.on('flip', function () {
      var s = live(); if (!s || s.tricks) return;        // with tricks.js the trick system pays for flips
      s.scrap += 2;
      var ph = RB.italian.phrase && RB.italian.phrase('praise');
      floatText((ph ? ph.it : 'Bravo!') + ' +2 ⚙', s, 2.5, '#7df9ff');
    });

    // ---- tricks
    RB.bus.on('trick', function (e) {
      var s = live(); if (!s || !e) return;
      var id = String(e.id || '').toLowerCase();
      var n = /tripl|triple|3/.test(id) ? 3 : (/dopp|double|2/.test(id) ? 2 : 1);
      if (/back|indietro/.test(id)) s.flips.back += n;
      else if (/front|avanti/.test(id)) s.flips.front += n;
      var pts = num(e.points, 0), mult = num(e.mult, 1);
      if (pts >= 800 || mult >= 4 || n >= 2) { game.slowmo(0.22, 0.45); haptic(25); }
      game.furyAdd((pts >= 800 || n >= 2) ? FURY.trickBig : FURY.trick, 'trick');
    });
    RB.bus.on('comboEnd', function (e) {
      var s = live(); if (!s || !e) return;
      var pts = nonNegInt(e.points), sc = nonNegInt(e.scrap);
      s.trickPoints += pts;
      if (pts > s.bestCombo) s.bestCombo = pts;
      if (sc > 0) { s.scrap += sc; sfx('scrap'); floatText('+' + sc + ' ⚙', s, 3.1, '#7df9ff'); }
      if (pts > 0 && String(pts).indexOf('67') >= 0) game.six7('combo', { s: s, value: pts });
      if (pts > 0) game.furyAdd(Math.min(0.35, pts / 1000 * FURY.comboPer1000), 'combo');
    });

    // ---- enemies & bosses
    RB.bus.on('enemyKilled', function (e) {
      var s = live(); if (!s) return;
      s.kills++;
      var sc = nonNegInt(e && e.scrap);
      sc += sk('killScrap', 0);
      if (sc > 0) s.scrap += sc;
      haptic(20);
      if (e && e.airborne) game.slowmo(0.18, 0.45);
      game.furyAdd(FURY.kill, 'kill');
    });
    RB.bus.on('nearMiss', function () { if (live()) game.furyAdd(FURY.nearMiss, 'nearMiss'); });
    RB.bus.on('playerHit', function (e) { if (live()) haptic(e && e.dmg > 15 ? 45 : 25); });
    // Tung Tung Tung Sahur (enemies.js easter egg): seen / beaten -> the meme pays 67
    RB.bus.on('sahurSpawn', function () { if (live()) RB.save.meme.sahurSeen++; });
    RB.bus.on('sahurDefeated', function () {
      var s = live(); if (!s) return;
      RB.save.meme.sahurBeaten++;
      game.furyAdd(FURY.sahur, 'sahur');
      game.six7('sahur', { s: s, free: true });
      game.slowmo(0.5, 0.35);
    });
    RB.bus.on('bossStart', function (e) {
      var s = live(); if (!s) return;
      var b = e && e.boss;
      s.boss = (b && b.type) || (s.def.boss && s.def.boss.type) || s.boss;
      haptic(50);
      if (b && isFinite(+b.x)) {                       // the entrance: long the first time, short on retries
        var first = !bossSeen[s.boss]; bossSeen[s.boss] = true;
        game.cine(s, { x: +b.x, y: (isFinite(+b.y) ? +b.y : s.sim.state.y) + 2, zoom: 0.85, sec: first ? 2 : 0.8 });
      }
    });
    RB.bus.on('bossMorph', function (e) {               // Aaron the driving instructor turns into the giant mouse
      var s = live(); if (!s || !e || !isFinite(+e.x)) return;
      game.cine(s, { x: +e.x, y: (isFinite(+e.y) ? +e.y : s.sim.state.y) + 2, zoom: 1.05, sec: Math.max(1, Math.min(3, +e.t || 2.5)) });
      haptic(120);
    });
    RB.bus.on('bossPhase', function () { if (live()) { game.slowmo(0.4, 0.4); haptic(35); } });
    RB.bus.on('bossDefeated', function (e) {
      var s = live(); if (!s) return;
      var b = e && e.boss;
      var type = (b && (b.type || (typeof b === 'string' ? b : null))) || s.boss || (s.def.boss && s.def.boss.type) || null;
      var reward = nonNegInt(e && e.scrap) || BOSS_REWARD[type] || 60;
      if (RB.difficulty.isUltra()) RB.save.stats.ultraBosses = nonNegInt(RB.save.stats.ultraBosses) + 1;   // "Leggenda del Sahur"
      s.boss = type;
      s.bossDefeated = true;
      s.bossReward = reward;
      s.scrap += reward;
      if (type && !RB.save.bosses[type]) game.xp(60, 'boss');
      if (type) RB.save.bosses[type] = true;
      RB.store.save();
      if (b && isFinite(+b.x)) game.cine(s, { x: +b.x, y: (isFinite(+b.y) ? +b.y : s.sim.state.y) + 1.5, zoom: 1.1, sec: 1.4 });
      game.slowmo(1.1, 0.3);
      haptic(120);
      floatText('+' + reward + ' ⚙', s, 3.4, '#ffd34d');
    });
    RB.bus.on('taunt', function (e) {
      var s = live(); if (!s || !e || !e.it || s._tauntT > 0) return;
      s._tauntT = 2.5;
      if (heard('taunt', 1)) return;
      RB.ui && RB.ui.toast && RB.ui.toast(e.it, e.de, { kind: 'taunt', speak: false, es: e.es });
    });

    // ---- end of ride
    RB.bus.on('crash', function (e) {
      var s = live(); if (!s || s.over || s.crashShown) return;
      s.crashShown = true;
      RB.save.stats.crashes++;
      var reason = e && e.reason ? e.reason : 'head';
      sfx(reason === 'water' ? 'splash' : 'crash');
      haptic(60);
      var ph = RB.italian.phrase && RB.italian.phrase('crash');
      game._later(1.1, function () { game._fail(s, reason, ph); });
    });
    RB.bus.on('empty', function () {
      var s = live(); if (!s || s.over || s.crashShown) return;
      s.crashShown = true;
      sfx('empty');
      game._fail(s, 'empty', RB.italian.phrase && RB.italian.phrase('empty'));
    });
    RB.bus.on('finish', function () {
      var s = live(); if (!s || s.over) return;
      // Phase A: no level counts as done with quiz gates skipped: the missing ones are asked before the result
      var pending = s.quizQueue.length + (s.quiz ? 1 : 0);
      var missing = Math.max(0, s.gates.total - s.gates.asked - s.quizQueue.filter(function (q) { return !q.boss && !q.second; }).length);
      for (var i = 0; i < missing; i++) s.quizQueue.push({ boss: false, late: true });
      if (pending + missing > 0) {
        s._finishPending = true;
        if (!s.quiz) game._nextQuiz(s, true);
        return;
      }
      sfx('finish');
      game._finish();
    });
  }
  game._wire = function () { wire(); wireDodge(); };

  // DODGE MOMENTS (enemies.js 'dodgeCue'): the easy modes stretch the last instant, a perfect dodge is rewarded
  var bossSeen = {};
  function wireDodge() {
    RB.bus.on('dodgeCue', function (e) {
      var s = game.session; if (!s || s.over || game.screen !== 'play' || !e) return;
      if (e.phase === 'now' && (s.difficulty === 'facile' || s.difficulty === 'normale')) game.slowmo(0.55, 0.6);
      else if (e.phase === 'warn') haptic(30);
      else if (e.phase === 'end') {
        if (e.ok && e.perfect && s.xp.dodges < 5) { s.xp.dodges++; game.xp(3, 'dodge'); }
        if (e.ok && e.perfect) { game.slowmo(0.35, 0.35); if (s.sim.addBoost) s.sim.addBoost(1.2); game.furyAdd(FURY.nearMiss * 2, 'dodge'); }
        else if (!e.ok) haptic(90);
      }
    });
  }

  function haptic(ms) {
    try { if (RB.save.settings.haptics && root.navigator && navigator.vibrate) navigator.vibrate(ms); } catch (e) { }
  }

  // ------------------------------------------------------------------ main loop
  var last = 0, running = false;
  function frame(now) {
    if (!running) return;
    var dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 0.016;
    last = now;
    try {
      game._tickTimers(dt);
      game._six7Global();
      var s = game.session;
      if (game.screen === 'play' && s) {
        var held = !!(RB.story && RB.story.holding && RB.story.holding()) || !!(RB.loading && RB.loading.holding());   // a cutscene or the loading picture freezes the ride
        if (!s.paused && !held) {
          game._stepSession(dt);
        }
        RB.render.draw(s, (s.paused || held) ? 0 : dt);
        if (RB.audio && RB.audio.update) RB.audio.update((s.paused || held) ? null : s.sim.state, dt);
        if (RB.weather && RB.weather.state.flash > 0 && s.paused) RB.weather.state.flash = 0;
      } else {
        if (RB.render && RB.render.drawBackdrop) RB.render.drawBackdrop(dt);
      }
      if (RB.ui && RB.ui.update) RB.ui.update(dt);
      if (RB.story && RB.story.frame) RB.story.frame(dt);              // cutscene + café overlay animation
    } catch (e) {
      console.error(e);
      if (RB.ui && RB.ui.fatal) RB.ui.fatal(e);
    }
    root.requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ boot
  // ------------------------------------------------------------------ Il Fruttivendolo (greengrocer near Nonna)
  // Fruit vocabulary (topic 'frutta', tiers 1..3 from RB.data.fruitTier) earns points: tier 1 = 1, tier 2 = 2, tier 3 = 4,
  // +2 on every 5th right answer in a row. FRUIT_PTS (4) points = 1 exotic fruit = inventory.jackfruit + 1 (the unit the
  // route jackfruit used to be, so old stew progress carries over unchanged); 3 fruit = 1 stew, cooked by Nonna right away.
  // A wrong answer only breaks the streak (not a ride: no HP). Tier 2 opens after 10 right tier-1 answers, tier 3 after 12 tier-2.
  var FRUIT_GAIN = { 1: 1, 2: 2, 3: 4 }, FRUIT_STREAK = 5, FRUIT_STREAK_BONUS = 2, FRUIT_TIER_NEED = { 2: 10, 3: 12 };
  var FRUIT_TIER_NAME = {
    1: { it: 'Frutta di casa', de: 'Obst von zu Hause', es: 'Fruta de casa' },
    2: { it: 'Frutta di stagione', de: 'Obst der Saison', es: 'Fruta de temporada' },
    3: { it: 'Esotica e maltese', de: 'Exotisch & maltesisch', es: 'Exótica y maltesa' }
  };
  function fsave() {
    if (!isObj(RB.save.frutta)) RB.save.frutta = defaultSave().frutta;
    var f = RB.save.frutta;
    if (!isObj(f.byTier)) f.byTier = { 1: 0, 2: 0, 3: 0 };
    return f;
  }
  function fruitTierOf(id) {
    var t = 0;
    try { if (RB.italian && RB.italian.fruitTier) t = RB.italian.fruitTier(id) | 0; } catch (e) { t = 0; }
    if (!t) { var m = RB.data && RB.data.fruitTier; t = m ? (m[id] | 0) : 0; }
    return t >= 1 && t <= 3 ? t : 0;
  }
  function fruitWords(tier) {
    var ws = [];
    try { ws = (RB.italian && RB.italian.words) ? RB.italian.words('frutta') : []; } catch (e) { ws = []; }
    return ws.filter(function (w) { return fruitTierOf(w.id) === tier; });
  }
  var fruitRecent = [];
  RB.fruttivendolo = {
    gain: FRUIT_GAIN, ptsPer: FRUIT_PTS, tierNeed: FRUIT_TIER_NEED, streakEvery: FRUIT_STREAK, streakBonus: FRUIT_STREAK_BONUS,
    tierName: function (t) { return FRUIT_TIER_NAME[t] || FRUIT_TIER_NAME[1]; },
    name: { it: 'Il Fruttivendolo', de: 'Der Obsthändler', es: 'La frutería' },
    available: function () { return fruitWords(1).length > 0; },
    state: function () {
      var f = fsave(), inv = RB.save.inventory, nt = null;
      if (f.tier < 3) nt = { tier: f.tier + 1, need: FRUIT_TIER_NEED[f.tier + 1], have: Math.min(FRUIT_TIER_NEED[f.tier + 1], f.byTier[f.tier] | 0) };
      return { tier: f.tier, pts: f.pts, ptsPer: FRUIT_PTS, streak: f.streak, best: f.best, right: f.right, wrong: f.wrong,
        byTier: { 1: f.byTier[1] | 0, 2: f.byTier[2] | 0, 3: f.byTier[3] | 0 }, nextTier: nt,
        jackfruit: inv.jackfruit, perStew: JACKFRUIT_PER_STEW, maxFruit: MAX_JACKFRUIT, stew: inv.stew, stewMax: maxStew(),
        tierName: FRUIT_TIER_NAME[f.tier], name: RB.fruttivendolo.name };
    },
    // next question: 70 % from the highest open tier, the rest reviews a lower one (never the same word twice in a row)
    question: function () {
      var f = fsave(), tier = f.tier;
      if (tier > 1 && Math.random() < 0.3) tier = 1 + Math.floor(Math.random() * (f.tier - 1));
      var ws = fruitWords(tier);
      if (!ws.length) ws = fruitWords(1);
      if (!ws.length || !RB.italian || !RB.italian.wordQuestion) return null;
      var pool = ws.filter(function (w) { return fruitRecent.indexOf(w.id) < 0; });
      if (!pool.length) pool = ws;
      // shaky / new words first (lowest SRS box), random among equals
      var box = function (w) { var e = RB.italian.srsEntry ? RB.italian.srsEntry(w.id) : null; return e ? (e.box | 0) : 0; };
      pool.sort(function (a, b) { return box(a) - box(b) || Math.random() - 0.5; });
      var pick = pool[Math.floor(Math.random() * Math.min(4, pool.length))];
      var q = RB.italian.wordQuestion(pick.id);
      if (!q) return null;
      q.fruitTier = fruitTierOf(pick.id) || tier;
      q.fruitId = pick.id;
      fruitRecent.push(pick.id); if (fruitRecent.length > 6) fruitRecent.shift();
      return q;
    },
    answer: function (q, ok) {
      var f = fsave(), inv = RB.save.inventory, tier = (q && q.fruitTier) || 1, gain = 0, bonus = 0, fruit = 0, cooked = 0, tierUp = 0;
      ok = !!ok;
      try { if (q && RB.italian && RB.italian.answer) RB.italian.answer(q, ok); } catch (e) { if (root.console) console.error('[fruttivendolo]', e); }
      if (ok) {
        f.right++; f.streak++; f.best = Math.max(f.best, f.streak);
        f.byTier[tier] = (f.byTier[tier] | 0) + 1;
        gain = FRUIT_GAIN[tier] || 1;
        if (f.streak % FRUIT_STREAK === 0) bonus = FRUIT_STREAK_BONUS;
        var pts = f.pts + gain + bonus;
        while (pts >= FRUIT_PTS) {
          if (inv.jackfruit >= MAX_JACKFRUIT) { game._cook(); if (inv.jackfruit >= MAX_JACKFRUIT) { pts = FRUIT_PTS - 1; break; } }
          pts -= FRUIT_PTS; inv.jackfruit++; fruit++;
        }
        f.pts = Math.max(0, Math.min(FRUIT_PTS - 1, pts));
        if (f.tier < 3 && (f.byTier[f.tier] | 0) >= FRUIT_TIER_NEED[f.tier + 1]) { f.tier++; tierUp = f.tier; }
        if (fruit) cooked = game._cook();
        RB.save.stats.quizOk++;
      } else {
        f.wrong++; f.streak = 0;
        RB.save.stats.quizKo++;
      }
      RB.store.save();
      var res = { ok: ok, gain: gain, bonus: bonus, streak: f.streak, fruit: fruit, cooked: cooked, tierUp: tierUp, state: RB.fruttivendolo.state() };
      RB.bus.emit('fruttivendolo', { ok: ok, gain: gain + bonus, tierUp: tierUp, fruit: fruit, cooked: cooked });
      return res;
    }
  };

  RB.boot = function () {
    if (!HAS_DOM) return;
    var hot = root.claude && root.claude.hot;
    function start(hotData) {
      RB.store.load(hotData && hotData.save ? hotData.save : null);
      if (RB.openAll && RB.story) RB.story.allUnlocked = true;
      game._wire();
      var canvas = document.getElementById('game');
      RB.render.init(canvas);
      if (RB.ui && RB.ui.init) RB.ui.init();
      root.addEventListener('resize', function () { RB.render.resize && RB.render.resize(); RB.bus.emit('resize', {}); });
      root.addEventListener('orientationchange', function () { setTimeout(function () { RB.render.resize && RB.render.resize(); RB.bus.emit('resize', {}); }, 250); });
      root.addEventListener('keydown', function (e) {
        RB.input.keyboard = true;
        if (e._rbUI) return;                 // ui's menu / overlay / quiz keys took it (test DOMs lack stopImmediatePropagation)
        if (e.code === 'Escape' || e.code === 'KeyP') { if (game.screen === 'play') game.pause(); return; }
        if (e.code === 'KeyE') { if (game.screen === 'play' && !e.repeat) game.eatStew(); return; }
        if (/^(Arrow|Space|Shift|Key[WASDFJQKR]$|Enter|NumpadEnter)/.test(e.code)) {
          var onPlay = game.screen === 'play';
          if (!onPlay && /Enter|Key[FJQKR]/.test(e.code)) return;    // fire / dodge / fury keys only matter while riding
          RB.input.key(e.code, true); if (onPlay) e.preventDefault();
        }
      });
      root.addEventListener('keyup', function (e) { keys[e.code] = false; applyKeys(); });
      root.addEventListener('blur', function () { RB.input.clear(); });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) { RB.store.save(); if (game.screen === 'play' && game.session && !game.session.over) game.pause(true); }
      });
      // First gesture unlocks audio (iOS). Only events that carry user activation are used:
      // for touch that is pointerup / touchend / click -- pointerdown does NOT count, so an
      // unlock attempted there is rejected. The listeners stay until the context is really
      // running, so a rejected or interrupted attempt is retried on the next gesture.
      var UNLOCK_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'];
      var unlock = function () {
        var a = RB.audio;
        var done = !a || !a.unlock;
        if (!done) {
          var was = false;
          try { was = a.ready === true; } catch (e) { }
          if (was) done = true;                      // an earlier attempt succeeded
          else { try { a.unlock(); } catch (e) { } }
        }
        if (done) UNLOCK_EVENTS.forEach(function (t) { root.removeEventListener(t, unlock, true); });
      };
      UNLOCK_EVENTS.forEach(function (t) { root.addEventListener(t, unlock, true); });
      if (hot && hot.snapshot) { try { hot.snapshot(function () { return { save: RB.save }; }); } catch (e) { } }
      setInterval(function () { RB.store.save(); }, 10000);
      game.go('title');
      running = true;
      root.requestAnimationFrame(frame);
    }
    if (hot && hot.ready) { try { hot.ready(start); return; } catch (e) { } }
    start(hot && hot.data ? hot.data : {});
  };
})();
