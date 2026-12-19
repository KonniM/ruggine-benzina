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
      var m = Math.floor(sec / 60), s = sec - m * 60;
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
  var SAVE_VERSION = 2;
  var STEW_BASE = 5, JACKFRUIT_PER_STEW = 3, MAX_JACKFRUIT = 9, STEW_HARD_MAX = 12;
  // Stew capacity / heal factor of the equipped bike (Nonna's pot extra adds room and heals more).
  function stewStats() {
    try {
      if (RB.parts && RB.parts.computeStats && RB.save) {
        var st = RB.parts.computeStats(RB.save.loadout);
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
      world2: { flipSeen: false, view: 'sopra' }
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
    ['levels', 'srs', 'settings', 'stats', 'upgrades', 'wear', 'inventory', 'bosses', 'tricks', 'meme', 'world2'].forEach(function (f) {
      if (!isObj(s[f])) s[f] = d[f];
    });
    if (!Array.isArray(s.owned)) s.owned = [];
    if (!Array.isArray(s.lessonsSeen)) s.lessonsSeen = [];
    if (s.loadout != null && !isObj(s.loadout)) s.loadout = null;
    s.scrap = nonNegInt(s.scrap);
    for (k in d.settings) if (s.settings[k] === undefined) s.settings[k] = d.settings[k];
    if (s.settings.learn !== 'de' && s.settings.learn !== 'es') s.settings.learn = 'it';
    s.settings.learnChosen = s.settings.learnChosen === true;
    if (DIFF_IDS.indexOf(s.settings.difficulty) < 0) s.settings.difficulty = 'normale';
    s.settings.difficultyChosen = s.settings.difficultyChosen === undefined ? s.settings.learnChosen : s.settings.difficultyChosen === true;
    for (k in d.stats) s.stats[k] = num(s.stats[k], 0);
    for (k in s.upgrades) {
      if (!Object.prototype.hasOwnProperty.call(s.upgrades, k)) continue;
      s.upgrades[k] = Math.min(10, nonNegInt(s.upgrades[k]));      // v13: Follia levels 6..10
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
    s.world2 = { flipSeen: s.world2.flipSeen === true, view: s.world2.view === 'sotto' ? 'sotto' : 'sopra' };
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
  RB.save = defaultSave();
  RB.store = {
    version: SAVE_VERSION,
    load: function (fromHot) {
      var data = fromHot || null;
      if (!data) {
        try { var raw = root.localStorage && root.localStorage.getItem(KEY); if (raw) data = JSON.parse(raw); } catch (e) { data = null; }
      }
      RB.save = normalize(merge(defaultSave(), data));
      ensureStarter();
      return RB.save;
    },
    // Pure migration helper (also used by tests): any v1/v2 save object → a fresh, valid v2 object.
    migrate: function (data) {
      var copy = null;
      try { copy = JSON.parse(JSON.stringify(data || {})); } catch (e) { copy = {}; }
      return normalize(merge(defaultSave(), copy));
    },
    save: function () {
      try { if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(RB.save)); } catch (e) { /* ignore */ }
    },
    reset: function () {
      RB.save = defaultSave(); ensureStarter(); RB.store.save();
    },
    // v4.3: move a save between devices / web addresses (localStorage is per site).
    // exportCode() → "RB1:<base64 of the JSON>"; importData() takes that code, a raw JSON string or an object.
    exportCode: function () {
      var json = JSON.stringify(RB.save);
      var b64 = '';
      try { b64 = root.btoa ? root.btoa(unescape(encodeURIComponent(json))) : Buffer.from(json, 'utf8').toString('base64'); } catch (e) { b64 = ''; }
      return 'RB1:' + b64;
    },
    parseImport: function (input) {
      var data = input;
      if (typeof input === 'string') {
        var t = input.replace(/\s+/g, '');
        if (/^RB1:/.test(t)) {
          var raw = t.slice(4);
          try { t = root.atob ? decodeURIComponent(escape(root.atob(raw))) : Buffer.from(raw, 'base64').toString('utf8'); } catch (e) { return null; }
        } else t = String(input).trim();
        try { data = JSON.parse(t); } catch (e) { return null; }
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
      // must look like one of our saves
      if (!('levels' in data) && !('scrap' in data) && !('srs' in data) && !('owned' in data)) return null;
      return data;
    },
    importData: function (input) {
      var data = RB.store.parseImport(input);
      if (!data) return false;
      RB.save = RB.store.migrate(data);
      ensureStarter();
      RB.store.save();
      return true;
    }
  };

  // ------------------------------------------------------------------ v13 difficulty modes
  // Normale is all 1 (plays exactly as before). Harder = more, tougher, angrier raiders, thirstier bikes, dearer
  // repairs — and bigger rewards. ULTRA BOSS TUNG TUNG SAHUR: harder than Estremo everywhere, Tung Tung Sahur
  // chases you in every level, bosses summon him, ×3 rewards.
  var DIFF = {
    facile:    { color: '#5fd08a', icon: '🌱', enemyCount: 0.7, enemyHp: 0.75, enemyDmg: 0.6, aggression: 0.8, bossHp: 0.75, bossDmg: 0.6,
                 energyUse: 0.8, energyMax: 1.25, reward: 0.8, repair: 0.6, tungtung: false,
                 name: { it: 'Facile', de: 'Leicht', es: 'Fácil' }, short: { it: 'Facile', de: 'Leicht', es: 'Fácil' },
                 desc: { it: 'Più energia, colpi più deboli, meno predoni. Per imparare con calma.', de: 'Mehr Energie, schwächere Treffer, weniger Plünderer. Zum Lernen in Ruhe.', es: 'Más energía, golpes más débiles, menos saqueadores. Para aprender con calma.' } },
    normale:   { color: '#7df9ff', icon: '⚙', enemyCount: 1, enemyHp: 1, enemyDmg: 1, aggression: 1, bossHp: 1, bossDmg: 1,
                 energyUse: 1, energyMax: 1, reward: 1, repair: 1, tungtung: false,
                 name: { it: 'Normale', de: 'Normal', es: 'Normal' }, short: { it: 'Normale', de: 'Normal', es: 'Normal' },
                 desc: { it: 'Il gioco come è stato pensato.', de: 'Das Spiel, wie es gedacht ist.', es: 'El juego tal como fue pensado.' } },
    difficile: { color: '#ffb347', icon: '🔥', enemyCount: 1.25, enemyHp: 1.2, enemyDmg: 1.25, aggression: 1.15, bossHp: 1.2, bossDmg: 1.25,
                 energyUse: 1.1, energyMax: 1, reward: 1.3, repair: 1.2, tungtung: false,
                 name: { it: 'Difficile', de: 'Schwer', es: 'Difícil' }, short: { it: 'Difficile', de: 'Schwer', es: 'Difícil' },
                 desc: { it: 'Più predoni, più forti e più cattivi. Più rottami.', de: 'Mehr Plünderer, stärker und gemeiner. Mehr Schrott.', es: 'Más saqueadores, más fuertes y más malos. Más chatarra.' } },
    estremo:   { color: '#ff4d4d', icon: '💀', enemyCount: 1.5, enemyHp: 1.45, enemyDmg: 1.5, aggression: 1.3, bossHp: 1.45, bossDmg: 1.5,
                 energyUse: 1.2, energyMax: 0.95, reward: 1.7, repair: 1.5, tungtung: false,
                 name: { it: 'Estremo', de: 'Extrem', es: 'Extremo' }, short: { it: 'Estremo', de: 'Extrem', es: 'Extremo' },
                 desc: { it: 'Solo per piloti veri: ogni colpo fa male. Molti più rottami.', de: 'Nur für echte Fahrer: Jeder Treffer tut weh. Viel mehr Schrott.', es: 'Solo para pilotos de verdad: cada golpe duele. Mucha más chatarra.' } },
    ultra:     { color: '#ff3df0', icon: '🥁', enemyCount: 1.8, enemyHp: 1.75, enemyDmg: 1.9, aggression: 1.5, bossHp: 1.8, bossDmg: 1.9,
                 energyUse: 1.3, energyMax: 0.9, reward: 3, repair: 1.8, tungtung: true,
                 name: { it: 'ULTRA BOSS TUNG TUNG SAHUR', de: 'Ultra Boss Tung Tung Sahur', es: 'Ultra Boss Tung Tung Sahur' },
                 short: { it: 'ULTRA', de: 'Ultra', es: 'Ultra' },
                 desc: { it: 'Più duro di Estremo in tutto. Tung Tung Sahur ti insegue in ogni livello e i boss lo chiamano. Rottami ×3.', de: 'Härter als Extrem in allem. Tung Tung Sahur jagt dich in jedem Level und die Bosse rufen ihn. Schrott ×3.', es: 'Más duro que Extremo en todo. Tung Tung Sahur te persigue en cada nivel y los jefes lo llaman. Chatarra ×3.' } }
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
    isUltra: function () { return RB.difficulty.get() === 'ultra'; }
  };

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
  var FURY = { dur: 6, trick: 0.06, trickBig: 0.14, comboPer1000: 0.1, kill: 0.1, nearMiss: 0.06, sahur: 0.4 };
  var BOSS_REWARD = { boss_pescatore: 60, boss_cavaliere: 100, boss_gigante: 140, boss_rottame: 150, boss_tempesta: 250, boss_corsaro: 400,
    boss_treno: 300, boss_elefante: 260, boss_regina: 500 };

  // ------------------------------------------------------------------ game controller
  var game = RB.game = {
    screen: null,
    session: null,
    _timers: [],
    loadout: function () { return RB.save.loadout; },
    stats: function () { return RB.parts.computeStats(RB.save.loadout); },
    maxStew: function () { return maxStew(); },
    stewHeal: function () { return stewStats().heal; },

    go: function (screenId, params) {
      if (game.screen === 'play' && screenId !== 'play') game._endSessionAudio();
      // The Officina only counts while you are standing in it: leaving the garage ends the visit.
      if (screenId !== 'garage' && screenId !== 'play' && RB.save.atOfficina) { RB.save.atOfficina = false; RB.store.save(); }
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
      if (i < 0) {                                       // bonus level (e.g. Gżira): opens after def.unlockAfter
        var bd = RB.levels.get && RB.levels.get(levelId), ua = bd && bd.unlockAfter;
        if (!bd || !bd.bonus) return false;
        return !ua || !!(RB.save.levels[ua] && RB.save.levels[ua].done);
      }
      if (i === 0) return true;
      var prev = RB.save.levels[list[i - 1].id];
      return !!(prev && prev.done);
    },

    // v12: world 2 ("Malta di Sotto") is open once the Gran Corsaro at the Grand Harbour is beaten
    world2Unlocked: function () { var L = RB.save.levels.grand_harbour; return !!(L && L.done); },

    // Number of cleared levels — scales the pirates on the way to the mechanic.
    progressIndex: function () {
      var list = (RB.levels && RB.levels.list) || [], n = 0;
      for (var k = 0; k < list.length; k++) { var L = RB.save.levels[list[k].id]; if (L && L.done) n++; }
      return n;
    },

    // What the pirates take if a trip to the Officina fails right now (for the map warning).
    robberyRisk: function () {
      var sc = RB.save.scrap;
      return { scrap: sc >= 10 ? Math.max(10, Math.floor(sc * 0.3)) : sc, stew: RB.save.inventory.stew > 0 ? 1 : 0 };
    },

    startLevel: function (levelId) {
      var def = RB.levels.get(levelId);
      if (!def) return;
      // story.js: an unseen chapter intro / prologue plays first, then the ride starts (no DOM → false)
      if (RB.story && RB.story.beforeLevel && RB.story.beforeLevel(def, function () { game._startSession(def, 'level'); })) return;
      game._startSession(def, 'level');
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
        def.name = (RB.levels.officina && RB.levels.officina.name) || { it: 'L’Officina di Ġużè', de: 'Ġużès Werkstatt' };
      }
      game._startSession(def, 'trip');
    },

    _startSession: function (def, kind) {
      var old = game.session;
      if (old) { game._endRide(old); game._teardown(old); }
      game._clearTimers();
      if (RB.save.atOfficina) RB.save.atOfficina = false;
      var runtime = RB.levels.build(def);
      var stats = game.stats();
      var sim = RB.physics.create(runtime, stats);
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
        fury: { meter: 0, active: false, t: 0, dur: FURY.dur, ready: false, count: 0 }, _furyKey: false,
        difficulty: RB.difficulty.get()
      };
      if (RB.enemies && typeof RB.enemies.create === 'function') {
        try { s.enemies = RB.enemies.create(runtime, sim, stats) || null; } catch (e) { s.enemies = null; if (root.console) console.error('[enemies]', e); }
      }
      if (RB.tricks && typeof RB.tricks.create === 'function') {
        try { s.tricks = RB.tricks.create(sim) || null; } catch (e2) { s.tricks = null; if (root.console) console.error('[tricks]', e2); }
      }
      if (RB.audio) { if (RB.audio.setEngine) RB.audio.setEngine(stats.sound); }
      game.go('play', { levelId: def.id, kind: kind });
      var ph = kind === 'trip' ? say('tripStart', ['trip', 'tripStart']) : say('start');
      if (ph) game._later(0.6, function () { toast(ph, { kind: 'radio', speak: false }); });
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
        if (!shown) toast(ph, { kind: 'radio', speak: ph.it, duration: 4 });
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

    answerQuiz: function (correct) {
      var s = game.session; if (!s || !s.quiz) return;
      var q = s.quiz, boss = s.quizBoss;
      s.quiz = null; s.quizBoss = false;
      s.timeScale = 1;
      s.quizzes.asked++;
      var res = RB.italian.answer(q, !!correct) || { reward: 1 };
      var reward = (res.reward || 1) * (boss ? 2 : 1);
      if (correct) {
        s.quizzes.correct++;
        s.scrap += reward;
        if (s.sim.addBoost) s.sim.addBoost(1.5);
        if (s.sim.addEnergy) s.sim.addEnergy(0.12);
        if (boss && s.enemies && typeof s.enemies.damageBoss === 'function') {
          try { s.enemies.damageBoss(0.15); } catch (e) { if (root.console) console.error('[damageBoss]', e); }
          game.slowmo(0.35, 0.4);
          haptic(40);
        }
        floatText('+' + reward + ' ⚙', s, 2, '#ffd34d');
      } else {
        if (s.sim.addEnergy) s.sim.addEnergy(-0.08);
      }
      sfx(correct ? 'correct' : 'wrong');
      RB.bus.emit('quizResult', { correct: !!correct, question: q, reward: correct ? reward : 0, boss: boss });
      RB.store.save();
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
      var sdt = dt * s.timeScale * k;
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
      if (s.kind === 'trip') { game._finishTrip(s); return; }
      var def = s.def;
      var prev = RB.save.levels[def.id] || { done: false, stars: 0, best: null, trick: 0 };
      var quizRatio = s.quizzes.asked ? s.quizzes.correct / s.quizzes.asked : 0;
      var crateTotal = s.level.objects.filter(function (o) { return o.type === 'crate'; }).length;
      var stars = 1;
      if (s.time <= def.parTime) stars++;
      if ((s.quizzes.asked > 0 && quizRatio >= 0.75) || (s.quizzes.asked === 0 && crateTotal > 0 && s.crates.length >= crateTotal * 0.5)) stars++;
      if (six7Time(s.time)) game.six7('time', { s: s });
      var finishBonus = 10 + (def.difficulty || 1) * 10;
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
      RB.store.save();
      s.result = {
        kind: 'level',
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
    if (sp === 67) { m.speedT += dt; if (m.speedT >= SIX7.HOLD) game.six7('speed', { s: s }); }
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
      var s = live(); if (!s || s.over || s.quiz) return;
      var st = s.sim.state; if (st.crashed) return;
      var boss = !!(e && e.boss);
      var q = RB.italian.nextQuestion({ topic: s.def.topic, grammar: s.def.grammar, boss: boss });
      if (!q) return;
      s.quiz = q;
      s.quizBoss = boss;
      s.timeScale = 0.08;
      RB.input.clear();
      sfx('quiz');
      RB.ui && RB.ui.showQuiz && RB.ui.showQuiz(q, { boss: boss });
    });
    RB.bus.on('sign', function (e) {
      if (!live() || !e || !e.obj) return;
      RB.ui && RB.ui.toast && RB.ui.toast(e.obj.it, e.obj.de, { kind: 'sign', speak: e.obj.it, es: e.obj.es });
    });
    RB.bus.on('radio', function (e) {
      if (!live() || !e || !e.line) return;
      sfx('radio');
      RB.ui && RB.ui.toast && RB.ui.toast(e.line.it, e.line.de, { kind: 'radio', speak: e.line.it, es: e.line.es });
    });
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
      if (type) RB.save.bosses[type] = true;
      RB.store.save();
      game.slowmo(1.1, 0.3);
      haptic(120);
      floatText('+' + reward + ' ⚙', s, 3.4, '#ffd34d');
    });
    RB.bus.on('taunt', function (e) {
      var s = live(); if (!s || !e || !e.it || s._tauntT > 0) return;
      s._tauntT = 2.5;
      if (heard('taunt', 1)) return;
      RB.ui && RB.ui.toast && RB.ui.toast(e.it, e.de, { kind: 'taunt', speak: e.it, es: e.es });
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
      sfx('finish');
      game._finish();
    });
  }
  game._wire = wire;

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
        var held = !!(RB.story && RB.story.holding && RB.story.holding());   // a cutscene freezes the ride
        if (!s.paused && !held) {
          game._stepSession(dt);
        }
        RB.render.draw(s, (s.paused || held) ? 0 : dt);
        if (RB.audio && RB.audio.update) RB.audio.update((s.paused || held) ? null : s.sim.state, dt);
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
  RB.boot = function () {
    if (!HAS_DOM) return;
    var hot = root.claude && root.claude.hot;
    function start(hotData) {
      RB.store.load(hotData && hotData.save ? hotData.save : null);
      wire();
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
