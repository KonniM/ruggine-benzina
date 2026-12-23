/* italian.js — RB.italian: Leitner spaced repetition, question generator (vocab / grammar / listen),
   word crates, flashcard review, mini-lessons, feedback phrases and Italian text-to-speech.
   Consumes RB.data.words (data-words.js) and RB.data.grammar / lessons / phrases (data-grammar.js)
   defensively: everything has built-in fallbacks so the game never breaks if data is missing. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  // ================================================================================== topics
  var TOPICS = {
    saluti:           { it: 'Saluti e chiacchiere',    de: 'Begrüßung & Smalltalk',      kind: 'vocab' },
    direzioni:        { it: 'Direzioni',               de: 'Wegbeschreibung',            kind: 'vocab' },
    veicolo:          { it: 'Bici, motore e officina', de: 'Fahrrad, Motor & Werkstatt', kind: 'vocab' },
    cibo:             { it: 'Cibo e mercato',          de: 'Essen & Markt',              kind: 'vocab' },
    mare:             { it: 'Mare e spiaggia',         de: 'Meer & Strand',              kind: 'vocab' },
    citta:            { it: 'Città ed edifici',        de: 'Stadt & Gebäude',            kind: 'vocab' },
    tempo:            { it: 'Ora, meteo e natura',     de: 'Uhrzeit, Wetter & Natur',    kind: 'vocab' },
    storia:           { it: 'Storia e templi',         de: 'Geschichte & Tempel',        kind: 'vocab' },
    viaggio:          { it: 'Viaggio e alloggio',      de: 'Reisen & Unterkunft',        kind: 'vocab' },
    emozioni:         { it: 'Emozioni e carattere',    de: 'Gefühle & Charakter',        kind: 'vocab' },
    azione:           { it: 'Azione e movimento',      de: 'Bewegung & Action',          kind: 'vocab' },
    numeri:           { it: 'Numeri e prezzi',         de: 'Zahlen & Preise',            kind: 'vocab' },
    sottoterra:       { it: 'Sottoterra',              de: 'Unter der Erde',             kind: 'vocab', es: 'Bajo tierra' },
    cielo:            { it: 'Cielo',                   de: 'Himmel',                     kind: 'vocab', es: 'Cielo' },
    epoche:           { it: 'Epoche',                  de: 'Zeit & Epochen',             kind: 'vocab', es: 'Épocas' },
    // 'manual': only asked on purpose (the Fruttivendolo near Nonna), never picked automatically for rides / crates
    frutta:           { it: 'Frutta',                  de: 'Obst',                       kind: 'vocab', es: 'Fruta', manual: true },
    articoli:         { it: 'Gli articoli',            de: 'Die Artikel',                kind: 'grammar' },
    presente:         { it: 'Il presente',             de: 'Das Präsens',                kind: 'grammar' },
    passato_prossimo: { it: 'Il passato prossimo',     de: 'Das Perfekt',                kind: 'grammar' },
    imperfetto:       { it: "L'imperfetto",            de: 'Das Imperfekt',              kind: 'grammar' },
    preposizioni:     { it: 'Le preposizioni',         de: 'Die Präpositionen',          kind: 'grammar' },
    riflessivi:       { it: 'I verbi riflessivi',      de: 'Reflexive Verben',           kind: 'grammar' },
    pronomi:          { it: 'I pronomi',               de: 'Die Pronomen',               kind: 'grammar' },
    futuro:           { it: 'Il futuro',               de: 'Das Futur',                  kind: 'grammar' },
    condizionale:     { it: 'Il condizionale',         de: 'Der Konditional',            kind: 'grammar' },
    imperativo:       { it: "L'imperativo",            de: 'Der Imperativ',              kind: 'grammar' },
    comparativi:      { it: 'I comparativi',           de: 'Vergleiche',                 kind: 'grammar' },
    congiuntivo:      { it: 'Il congiuntivo',          de: 'Der Konjunktiv (B1)',        kind: 'grammar' }
  };
  var VOCAB_TOPICS = [], GRAMMAR_TOPICS = [];
  for (var tk in TOPICS) { if (TOPICS[tk].kind === 'vocab') VOCAB_TOPICS.push(tk); else GRAMMAR_TOPICS.push(tk); }
  // vocab topics the game may pick by itself (quiz-gate review, crates without a topic, "any topic" fallbacks)
  var AUTO_TOPICS = VOCAB_TOPICS.filter(function (t) { return !TOPICS[t].manual; });
  function isManualWord(w) { return !!(w && TOPICS[w.topic] && TOPICS[w.topic].manual); }

  // ================================================================================== constants
  var SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN, DAY = 24 * HOUR;
  // due delay after reaching box b (index = new box). Box 5 again -> REPEAT_TOP.
  // Intervals deliberately cross sessions so boxes measure retention, not short-term recall.
  // In-session repetition still happens through WRONG_DELAY and itemWeight() for not-due items.
  var INTERVALS = [0, 10 * MIN, 8 * HOUR, 1 * DAY, 3 * DAY, 7 * DAY];
  var REPEAT_TOP = 14 * DAY;
  var WRONG_DELAY = 45 * SEC;        // a missed item comes back soon in the same session
  var MASTERED_BOX = 4;              // stats: "mastered"
  var SOLID_BOX = 3;                 // adaptive difficulty: A2 item counts as "solid"
  var RETAIN_OK = 3;                 // solid/mastered also need >= 3 correct answers ...
  var RETAIN_DAYS = 2;               // ... given on >= 2 different calendar days
  var B1_GATE = 0.6;                 // share of solid A2 items in a topic before B1 mixes in
  var MIX = { review: 0.20, vocab: 0.45, grammar: 0.35 };
  var RECENT_MAX = 8;

  // ================================================================================== helpers
  function now() { return Date.now(); }
  function rnd() { return Math.random(); }
  function shuffle(a) {
    if (RB.util && RB.util.shuffle) return RB.util.shuffle(a);
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function isStr(s) { return typeof s === 'string' && s.trim().length > 0; }
  function weightedPick(items, weights) {
    var total = 0, i;
    for (i = 0; i < weights.length; i++) total += Math.max(0, weights[i]);
    if (!(total > 0)) return null;
    var r = rnd() * total;
    for (i = 0; i < items.length; i++) { r -= Math.max(0, weights[i]); if (r <= 0 && weights[i] > 0) return items[i]; }
    for (i = items.length - 1; i >= 0; i--) if (weights[i] > 0) return items[i];
    return null;
  }
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[!?¿¡.,:;"“”„«»–—\-]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  var ARTICLE_TOKENS = { il: 1, lo: 1, la: 1, i: 1, gli: 1, le: 1, un: 1, uno: 1, una: 1, der: 1, die: 1, das: 1, den: 1, dem: 1, ein: 1, eine: 1,
    el: 1, los: 1, las: 1, unos: 1, unas: 1 };
  var STOP = { haben: 1, sein: 1, sich: 1, machen: 1, werden: 1, nicht: 1, bitte: 1, avere: 1, essere: 1, fare: 1, dare: 1,
    einen: 1, einer: 1, eines: 1, auf: 1, von: 1, mit: 1, zum: 1, zur: 1, della: 1, delle: 1, dello: 1, degli: 1, sulla: 1, alla: 1 };
  // meaning segments ("fahren; lenken" -> ["fahren","lenken"]) without articles / parentheses
  function segments(s) {
    return String(s || '').split(/[;\/]/).map(function (x) {
      return norm(x).split(' ').filter(function (t) { return t && !ARTICLE_TOKENS[t]; }).join(' ');
    }).filter(function (x) { return x.length > 0; });
  }
  function stems(s) {
    var out = {};
    norm(String(s || '').replace(/^l'/i, '')).replace(/'/g, ' ').split(' ').forEach(function (t) {
      if (t.length >= 4 && !STOP[t] && !ARTICLE_TOKENS[t]) out[t.slice(0, 5)] = 1;
    });
    return out;
  }
  // every question compares its word with the whole vocabulary: the pieces of a text are worked out once and kept
  var pieces = new Map();
  function piecesOf(s) { var p = pieces.get(s); if (!p) { if (pieces.size > 12000) pieces.clear(); p = { n: norm(s), seg: segments(s), stem: stems(s) }; pieces.set(s, p); } return p; }
  function overlaps(a, b) {
    var pa = piecesOf(a), pb = piecesOf(b), sa = pa.seg, sb = pb.seg, i, j;
    for (i = 0; i < sa.length; i++) for (j = 0; j < sb.length; j++) if (sa[i] === sb[j]) return true;
    var ta = pa.stem, tb = pb.stem;
    for (var k in ta) if (tb[k]) return true;
    return false;
  }
  // article class of the first token: Italian il/lo/la/l'/i/gli/le, German der/die/das, Spanish el/la/los/las
  function articleOf(s) {
    s = String(s || '').trim().toLowerCase();
    if (/^l'/.test(s) || /^l’/.test(s)) return "l'";
    var m = s.match(/^([a-zäöü]+)\s/);
    if (m && ARTICLE_TOKENS[m[1]]) return m[1];
    return '';
  }

  // ================================================================================== learning direction
  // settings.learn: 'it' = learn Italian with German help (default) | 'de' = learn German with Italian help
  // | 'es' = learn Spanish with German help.
  // Every it/de(/es) pair the UI shows goes through pair(); SRS progress of the German / Spanish modes lives
  // under 'de:' / 'es:' keys (Italian keys have no prefix).
  var LANGS = { it: 1, de: 1, es: 1 };
  var HELP_OF = { it: 'de', de: 'it', es: 'de' };
  function learnLang() { var st = RB.save && RB.save.settings, l = st && st.learn; return (l === 'de' || l === 'es') ? l : 'it'; }
  function helpLang() { return HELP_OF[learnLang()]; }
  // pair(it, de [, es]) or pair({it, de, es}) → {main, help, mainLang, helpLang} for the current direction.
  // A trailing language code forces a direction: pair(it, de, 'de'), pair(it, de, es, 'es'), pair(obj, 'es').
  // Spanish mode without a Spanish text falls back to German alone (flag `fallback`), then Italian.
  function pair(it, de, es, lang) {
    if (it && typeof it === 'object') { lang = de; var o = it; it = o.it; de = o.de; es = o.es; }
    else if (arguments.length === 3 && LANGS[es]) { lang = es; es = null; }      // legacy pair(it, de, lang)
    it = it == null ? '' : String(it); de = de == null ? '' : String(de); es = es == null ? '' : String(es);
    lang = LANGS[lang] ? lang : learnLang();
    if (lang === 'es') {
      if (es) return { main: es, help: de || it, mainLang: 'es', helpLang: de ? 'de' : 'it' };
      if (de) return { main: de, help: '', mainLang: 'de', helpLang: 'es', fallback: true };
      return { main: it, help: '', mainLang: 'it', helpLang: 'de', fallback: true };
    }
    if (lang === 'de') return de ? { main: de, help: it, mainLang: 'de', helpLang: 'it' } : { main: it, help: '', mainLang: 'it', helpLang: 'de' };
    return it ? { main: it, help: de, mainLang: 'it', helpLang: 'de' } : { main: de, help: '', mainLang: 'de', helpLang: 'it' };
  }
  function prefixOf(id) { var m = /^(de|es):/.exec(String(id)); return m ? m[1] : ''; }
  function rawId(id) { id = String(id == null ? '' : id); return prefixOf(id) ? id.slice(3) : id; }
  function sk(id) {                       // store key of an item id in the current mode
    var l = learnLang(); id = rawId(id);
    return l === 'it' ? id : l + ':' + id;
  }
  function keyInMode(key) { var p = prefixOf(key), l = learnLang(); return l === 'it' ? !p : p === l; }

  // ================================================================================== data
  var W = { ref: null, len: -1, list: [], byId: {}, byTopic: {} };
  var G = { ref: null, len: -1, list: [], byId: {}, byTopic: {} };
  var GD = { ref: null, len: -1, list: [], byId: {}, byTopic: {} };   // German grammar (learn 'de')
  var GE = { ref: null, len: -1, list: [], byId: {}, byTopic: {} };   // Spanish grammar (learn 'es')

  function guessPos(w) {
    if (articleOf(w.it) && articleOf(w.it) !== 'un' && articleOf(w.it) !== 'una') return 'n';
    if (/(are|ere|ire|arsi|ersi|irsi)$/.test(String(w.it).trim())) return 'v';
    return 'x';
  }

  function wordsIdx() {
    var src = (RB.data && Array.isArray(RB.data.words)) ? RB.data.words : [];
    if (src === W.ref && src.length === W.len) return W;
    W = { ref: src, len: src.length, list: [], byId: {}, byTopic: {} };
    for (var t = 0; t < VOCAB_TOPICS.length; t++) W.byTopic[VOCAB_TOPICS[t]] = [];
    for (var i = 0; i < src.length; i++) {
      var w = src[i];
      if (!w || !isStr(w.id) || !isStr(w.it) || !isStr(w.de) || W.byId[w.id]) continue;
      if (!w.pos) w.pos = guessPos(w);
      if (w.lvl !== 'B1') w.lvl = 'A2';
      if (!w.ex || typeof w.ex !== 'object') w.ex = { it: '', de: '' };
      W.list.push(w); W.byId[w.id] = w;
      if (W.byTopic[w.topic]) W.byTopic[w.topic].push(w);
      else if (w.topic) W.byTopic[w.topic] = [w];
    }
    return W;
  }

  function normGrammar(g) {
    if (!g || !isStr(g.id)) return null;
    var q = g.q;
    if (typeof q === 'string') q = { it: q, de: '' };
    if (!q || !isStr(q.it)) return null;
    if (!Array.isArray(g.opts) || typeof g.a !== 'number' || g.a < 0 || g.a >= g.opts.length) return null;
    var correct = String(g.opts[g.a]);
    if (!isStr(correct)) return null;
    var seen = {}, opts = [];
    for (var i = 0; i < g.opts.length; i++) {
      var o = String(g.opts[i] == null ? '' : g.opts[i]);
      var k = o.trim().toLowerCase();
      if (!k || seen[k]) continue;
      seen[k] = 1; opts.push(o);
    }
    if (opts.length < 2) return null;
    var ex = g.ex;
    if (typeof ex === 'string') ex = { de: ex };
    return {
      id: g.id, topic: g.topic, lvl: g.lvl === 'B1' ? 'B1' : 'A2',
      q: { it: q.it, de: isStr(q.de) ? q.de : '' }, opts: opts, correct: correct,
      ex: { de: ex && isStr(ex.de) ? ex.de : '', it: ex && isStr(ex.it) ? ex.it : '' }
    };
  }

  function grammarIdx() {
    var src = (RB.data && Array.isArray(RB.data.grammar)) ? RB.data.grammar : [];
    if (src === G.ref && src.length === G.len) return G;
    G = { ref: src, len: src.length, list: [], byId: {}, byTopic: {} };
    var t, i;
    for (t = 0; t < GRAMMAR_TOPICS.length; t++) G.byTopic[GRAMMAR_TOPICS[t]] = [];
    function add(raw) {
      var g = normGrammar(raw);
      if (!g || G.byId[g.id] || !G.byTopic[g.topic]) return;
      G.list.push(g); G.byId[g.id] = g; G.byTopic[g.topic].push(g);
    }
    for (i = 0; i < src.length; i++) add(src[i]);
    // built-in fallback items only for topics the data file covers thinly (< 3 valid items)
    var dataCount = {};
    for (t = 0; t < GRAMMAR_TOPICS.length; t++) dataCount[GRAMMAR_TOPICS[t]] = G.byTopic[GRAMMAR_TOPICS[t]].length;
    for (i = 0; i < FALLBACK_GRAMMAR.length; i++) {
      var fb = FALLBACK_GRAMMAR[i];
      if ((dataCount[fb.topic] | 0) < 3) add(fb);
    }
    return G;
  }

  // German grammar items (data-grammar-de.js, optional): the sentence to complete is q.de, q.it is the
  // Italian helper translation, the answer is `correct` (string) or `a` (index), explanation ex.it.
  // Spanish items (data-grammar-es.js) have the same shape with q.es (sentence), q.de (help), ex.de.
  function normGrammarDe(g, T) {
    T = T || 'de';
    if (!g || !isStr(g.id)) return null;
    var q = g.q;
    if (typeof q === 'string') { var qs = {}; qs[T] = q; q = qs; }
    if (!q || !isStr(q[T]) || !Array.isArray(g.opts)) return null;
    var correct = isStr(g.correct) ? String(g.correct) : (typeof g.a === 'number' && g.opts[g.a] != null ? String(g.opts[g.a]) : '');
    if (!isStr(correct)) return null;
    var seen = {}, opts = [], hasCorrect = false;
    for (var i = 0; i < g.opts.length; i++) {
      var o = String(g.opts[i] == null ? '' : g.opts[i]);
      var k = o.trim().toLowerCase();
      if (!k || seen[k]) continue;
      seen[k] = 1; opts.push(o);
      if (k === correct.trim().toLowerCase()) { hasCorrect = true; correct = o; }
    }
    if (!hasCorrect || opts.length < 2) return null;
    var ex = g.ex;
    if (typeof ex === 'string') ex = T === 'es' ? { de: ex } : { it: ex };
    var out = {
      id: g.id, topic: isStr(g.topic) ? g.topic : 'misc', lvl: (g.cefr === 'B1' || g.lvl === 'B1' || (!g.cefr && g.lvl === 3)) ? 'B1' : 'A2',
      q: { it: isStr(q.it) ? q.it : '', de: isStr(q.de) ? q.de : '' }, opts: opts, correct: correct, lang: T,
      ex: { it: ex && isStr(ex.it) ? ex.it : '', de: ex && isStr(ex.de) ? ex.de : '' }
    };
    if (T === 'es') { out.q.es = q.es; out.ex.es = ex && isStr(ex.es) ? ex.es : ''; }
    return out;
  }
  function grammarDeIdx() {
    var src = (RB.data && Array.isArray(RB.data.grammarDe)) ? RB.data.grammarDe : [];
    if (src === GD.ref && src.length === GD.len) return GD;
    GD = { ref: src, len: src.length, list: [], byId: {}, byTopic: {} };
    for (var i = 0; i < src.length; i++) {
      var g = normGrammarDe(src[i]);
      if (!g || GD.byId[g.id]) continue;
      GD.list.push(g); GD.byId[g.id] = g;
      (GD.byTopic[g.topic] = GD.byTopic[g.topic] || []).push(g);
    }
    return GD;
  }
  function grammarEsIdx() {
    var src = (RB.data && Array.isArray(RB.data.grammarEs)) ? RB.data.grammarEs : [];
    if (src === GE.ref && src.length === GE.len) return GE;
    GE = { ref: src, len: src.length, list: [], byId: {}, byTopic: {} };
    for (var i = 0; i < src.length; i++) {
      var g = normGrammarDe(src[i], 'es');
      if (!g || GE.byId[g.id]) continue;
      GE.list.push(g); GE.byId[g.id] = g;
      (GE.byTopic[g.topic] = GE.byTopic[g.topic] || []).push(g);
    }
    return GE;
  }
  // grammar index of the current learning direction
  function gIdx() { var l = learnLang(); return l === 'de' ? grammarDeIdx() : (l === 'es' ? grammarEsIdx() : grammarIdx()); }
  // the foreign-grammar index (German or Spanish mode), null in Italian mode
  function xIdx() { var l = learnLang(); return l === 'de' ? grammarDeIdx() : (l === 'es' ? grammarEsIdx() : null); }

  function findItem(id) {
    id = rawId(id);
    var w = wordsIdx().byId[id];
    if (w) return { type: 'word', item: w };
    var g = gIdx().byId[id];
    if (g) return { type: 'grammar', item: g };
    return null;
  }

  // ================================================================================== SRS store
  function srsStore() {
    if (!RB.save || typeof RB.save !== 'object') RB.save = {};
    if (!RB.save.srs || typeof RB.save.srs !== 'object') RB.save.srs = {};
    return RB.save.srs;
  }
  function getEntry(id) { var s = srsStore(); id = sk(id); return Object.prototype.hasOwnProperty.call(s, id) ? s[id] : null; }
  function ensureEntry(id) {
    id = sk(id);
    var s = srsStore(), e = s[id];
    if (!e || typeof e !== 'object') e = s[id] = { box: 0, due: now(), seen: 0, ok: 0, ko: 0 };
    e.box = clamp(e.box | 0, 0, 5);
    if (typeof e.due !== 'number' || !isFinite(e.due)) e.due = now();
    e.seen = e.seen | 0; e.ok = e.ok | 0; e.ko = e.ko | 0;
    return e;
  }
  function boxOf(id) { var e = getEntry(id); return e ? (e.box | 0) : -1; }
  // local calendar day key (YYYYMMDD) of a timestamp
  function dayKey(t) { var d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  // retained = reached box `minBox` AND proven over time (>= RETAIN_OK correct on >= RETAIN_DAYS days).
  // Entries from older saves have no `days` field: they must be confirmed on another day first.
  function isRetained(e, minBox) {
    return !!e && (e.box | 0) >= minBox && (e.ok | 0) >= RETAIN_OK && (e.days | 0) >= RETAIN_DAYS;
  }

  // ================================================================================== adaptive level
  // A topic "unlocks" B1 once >= 60% of its A2 items are solid (box >= 3, retained across days).
  function a2Mastery(list) {
    var a2 = 0, solid = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].lvl === 'B1') continue;
      a2++;
      if (isRetained(getEntry(list[i].id), SOLID_BOX)) solid++;
    }
    return a2 ? solid / a2 : 1;
  }
  function b1Factor(list) {
    var hasA2 = false;
    for (var i = 0; i < list.length; i++) if (list[i].lvl !== 'B1') { hasA2 = true; break; }
    if (!hasA2) return 1;
    var m = a2Mastery(list);
    if (m >= B1_GATE) return 1;
    if (m >= 0.35) return 0.12;     // a rare B1 "taste" when getting close
    return 0;
  }

  // ================================================================================== selection
  var recent = [];
  var streak = 0;
  var qCounter = 0;
  function remember(id) {
    var i = recent.indexOf(id);
    if (i >= 0) recent.splice(i, 1);
    recent.push(id);
    while (recent.length > RECENT_MAX) recent.shift();
  }

  function itemWeight(item, b1f, newFactor, t) {
    var e = getEntry(item.id), w;
    if (!e) w = 3 * newFactor;                                    // unseen: introduce
    else if (e.due <= t) {                                        // due
      var overdueH = (t - e.due) / HOUR;
      w = 6 + (5 - e.box) * 1.5 + Math.min(4, overdueH);
    } else w = 0.25 + (5 - e.box) * 0.15;                         // known & not due: rare
    if (item.lvl === 'B1') w *= b1f;
    if (recent.indexOf(sk(item.id)) >= 0) w *= 0.02;
    return w;
  }

  // noGate: a lesson has just taught the whole list, so B1 entries are not held back
  function pickFromList(list, exclude, noGate) {
    if (!list || !list.length) return null;
    var t = now(), b1f = noGate ? 1 : b1Factor(list);
    // don't flood the learner with new items: if many are in early learning, introduce fewer
    var fresh = 0;
    for (var i = 0; i < list.length; i++) { var e = getEntry(list[i].id); if (e && e.box <= 1) fresh++; }
    var newFactor = fresh >= 8 ? 0.3 : 1;
    var items = [], weights = [];
    for (var j = 0; j < list.length; j++) {
      if (exclude && (exclude[list[j].id] || exclude[sk(list[j].id)])) continue;
      items.push(list[j]); weights.push(itemWeight(list[j], b1f, newFactor, t));
    }
    var p = weightedPick(items, weights);
    if (!p && items.length) {                                     // all weights zero (only B1 left early)
      weights = items.map(function (it) { return recent.indexOf(sk(it.id)) >= 0 ? 0.05 : 1; });
      p = weightedPick(items, weights);
    }
    return p;
  }

  // ================================================================================== distractors
  var CONFUSABLE = [
    ['w_corsa', 'w_gara'], ['w_felice', 'w_contento'], ['w_felice', 'w_allegro'], ['w_contento', 'w_allegro'],
    ['w_evitare', 'w_schivare'], ['w_edificio', 'w_palazzo'], ['w_tranquillo', 'w_calmo'], ['w_ritardo', 'w_in_ritardo'],
    ['w_muoversi', 'w_sbrigarsi'], ['w_scoglio', 'w_scogliera'], ['w_chiave', 'w_chiave_inglese'], ['w_presto', 'w_a_presto'],
    ['w_vicino', 'w_vicino_di_casa'], ['w_muro', 'w_mura'], ['w_saltare', 'w_tuffarsi'], ['w_correre', 'w_camminare'],
    ['w_scusa', 'w_mi_scusi'], ['w_grazie', 'w_prego'], ['w_buongiorno', 'w_ciao'], ['w_arrivederci', 'w_ciao'],
    ['w_viaggio', 'w_gita'], ['w_torre', 'w_torre_di_guardia'], ['w_strada', 'w_vicolo'], ['w_castello', 'w_fortezza'],
    ['w_mappa', 'w_cartello'], ['w_bicicletta', 'w_ruota'], ['w_moto', 'w_motorino'], ['w_barca', 'w_nave'],
    ['w_antico', 'w_vecchio'], ['w_scappare', 'w_sbrigarsi'], ['w_rotto', 'w_rompere'], ['w_guidare', 'w_pedalare'],
    ['w_partire', 'w_partenza'], ['w_arrivare', 'w_arrivo'], ['w_paura', 'w_avere_paura'], ['w_prenotare', 'w_prenotazione'],
    ['w_per_favore', 'w_prego'], ['w_caffe', 'w_bar'], ['w_sopra', 'w_in_cima_a'], ['w_ridere', 'w_sorridere'], ['w_amore', 'w_innamorato'],
    // v2: near-synonyms that would make a quiz ambiguous
    ['w_pirata', 'w_predone'], ['w_pirata', 'w_corsaro'], ['w_predone', 'w_corsaro'], ['w_rubare', 'w_derubare'],
    ['w_trucco', 'w_acrobazia'], ['w_abbattere', 'w_sconfiggere'], ['w_sconfiggere', 'w_vincere'], ['w_ricompensa', 'w_taglia'],
    ['w_rischio', 'w_pericolo'], ['w_rischioso', 'w_pericolo'], ['w_burrone', 'w_precipizio'], ['w_soffiare', 'w_tira_vento'],
    ['w_esausto', 'w_stanco'], ['w_spericolato', 'w_coraggioso'], ['w_spavaldo', 'w_orgoglioso'], ['w_portone', 'w_porta'],
    ['w_garage', 'w_officina'], ['w_tragitto', 'w_viaggio'], ['w_ruotare', 'w_girare'], ['w_capovolgersi', 'w_ribaltarsi'],
    ['w_decollare', 'w_volare'], ['w_turbine', 'w_raffica'], ['w_delizioso', 'w_buono'], ['w_saporito', 'w_buono'],
    ['w_delizioso', 'w_saporito'], ['w_avanzi', 'w_resto'], ['w_salto_mortale', 'w_acrobazia'], ['w_impennata', 'w_acrobazia'],
    ['w_tuffo', 'w_tuffarsi'], ['w_tuffo', 'w_salto'], ['w_lanciafiamme', 'w_fiamma'], ['w_corazza', 'w_armatura'],
    ['w_corazza', 'w_scudo'], ['w_armatura', 'w_scudo'], ['w_consumato', 'w_rotto'], ['w_usura', 'w_guasto'],
    ['w_ammaccatura', 'w_guasto'], ['w_rottame', 'w_relitto'], ['w_capo', 'w_re'], ['w_banda', 'w_popolo'],
    ['w_agguato', 'w_trappola'], ['w_speronare', 'w_colpire'], ['w_bollire', 'w_cucinare'], ['w_vento_contrario', 'w_vento_a_favore'],
    ['w_coraggio', 'w_coraggioso'], ['w_codardo', 'w_paura']
  ];
  var POS_GROUP = { n: 'n', v: 'v', adj: 'adj', num: 'adj', adv: 'x', x: 'x' };
  var confusable = null;
  function isConfusable(a, b) {
    if (!confusable) {
      confusable = {};
      CONFUSABLE.forEach(function (p) { confusable[p[0] + '|' + p[1]] = 1; confusable[p[1] + '|' + p[0]] = 1; });
    }
    return !!confusable[a + '|' + b];
  }

  function warm() { wordsIdx().list.forEach(function (w) { if (w.it) piecesOf(w.it); if (w.de) piecesOf(w.de); if (w.es) piecesOf(w.es); }); }       // while a level loads, not at its first gate
  function wordDistractors(w, side, n) {
    var idx = wordsIdx(), correctText = w[side] || '';
    var art = articleOf(correctText);
    var cand = [];
    for (var i = 0; i < idx.list.length; i++) {
      var c = idx.list[i];
      if (c === w || c.id === w.id) continue;
      var text = c[side];
      if (!isStr(text) || piecesOf(text).n === piecesOf(correctText).n) continue;
      if (overlaps(c.de, w.de) || overlaps(c.it, w.it) || (c.es && w.es && overlaps(c.es, w.es))) continue;
      if (isConfusable(c.id, w.id)) continue;
      var score = rnd() * 1.6;
      if (c.topic === w.topic) score += 3;
      if (c.pos === w.pos) score += 5;                 // same part of speech dominates (no give-aways)
      else if (POS_GROUP[c.pos] && POS_GROUP[c.pos] === POS_GROUP[w.pos]) score += 3;
      if (art && articleOf(text) === art) score += 2;
      if (c.lvl === w.lvl) score += 0.5;
      cand.push({ c: c, text: text, score: score });
    }
    cand.sort(function (a, b) { return b.score - a.score; });
    var out = [], used = {};
    used[norm(correctText)] = 1;
    for (var j = 0; j < cand.length && out.length < n; j++) {
      var k = norm(cand[j].text);
      if (used[k]) continue;
      var clash = false;
      for (var m = 0; m < out.length; m++) if (overlaps(out[m].c.de, cand[j].c.de) || overlaps(out[m].c.it, cand[j].c.it) || (out[m].c.es && cand[j].c.es && overlaps(out[m].c.es, cand[j].c.es))) { clash = true; break; }
      if (clash) continue;
      used[k] = 1; out.push(cand[j]);
    }
    return out.map(function (o) { return o.text; });
  }

  // ================================================================================== TTS
  // Speech has priorities so that nothing cuts a listening exercise short:
  //   PRIO.low (1)    automatic read-outs of toasts, signs, radio, taunts, crash quips
  //   PRIO.normal (2) automatic read-outs on menu screens (flashcards, briefing …)
  //   PRIO.high (3)   quiz / listening utterances and explicit taps on a speaker button
  // A new utterance never cancels a running one of higher priority, and holdSpeech(level) blocks
  // everything below `level` (the UI holds 3 while a quiz card is open). While an utterance is queued
  // or speaking, the game audio is ducked hard (RB.audio.duckForSpeech) because iOS plays speech much
  // quieter than WebAudio. If no 'start' event arrives within failMs, onfail() is called (iOS
  // sometimes drops utterances silently) so the UI can reveal the written word instead.
  var PRIO = { low: 1, normal: 2, high: 3 };
  var synthState = { hooked: false, voice: null, voices: [], voiceBy: { it: null, de: null, es: null }, current: null, timer: null, unlocked: false, hold: 0, active: null, seq: 0 };
  function synth() {
    try {
      if (typeof root.speechSynthesis !== 'undefined' && root.speechSynthesis && typeof root.SpeechSynthesisUtterance === 'function') return root.speechSynthesis;
      if (typeof root.speechSynthesis !== 'undefined' && root.speechSynthesis && typeof root.SpeechSynthesisUtterance === 'object') return root.speechSynthesis;
    } catch (e) { }
    return null;
  }
  function ttsEnabled() {
    var st = RB.save && RB.save.settings;
    return !(st && st.tts === false);
  }
  var PREFERRED_VOICES = {
    it: ['alice', 'federica', 'luca', 'paola', 'emma', 'elsa', 'diego', 'cosimo', 'isabella', 'google italiano'],
    de: ['anna', 'petra', 'markus', 'yannick', 'helena', 'google deutsch', 'katja', 'conrad', 'hedda', 'stefan'],
    es: ['mónica', 'monica', 'paulina', 'jorge', 'juan', 'marisol', 'google español', 'helena', 'laura', 'pablo']
  };
  var LANG_TAG = { it: 'it-IT', de: 'de-DE', es: 'es-ES' };
  function langOf(l) { return LANGS[l] ? l : 'it'; }
  function pickVoice(list, lang) {
    lang = langOf(lang);
    var prefs = PREFERRED_VOICES[lang], best = null, bestScore = -1;
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      var vl = String(v.lang || '').replace('_', '-').toLowerCase();
      if (vl.indexOf(lang) !== 0) continue;
      var name = String(v.name || '').toLowerCase();
      var score = 1;
      if (vl === LANG_TAG[lang].toLowerCase()) score += 2;
      for (var p = 0; p < prefs.length; p++) if (name.indexOf(prefs[p]) >= 0) { score += 20 - p; break; }
      if (/enhanced|premium|siri|neural|natural|verbessert/.test(name)) score += 6;
      if (/compact|eloquence|grandma|grandpa|rocko|shelley|sandy|flo|reed|nonna|nonno|oma|opa/.test(name)) score -= 4;
      if (v.localService) score += 1;
      if (score > bestScore) { bestScore = score; best = v; }
    }
    return best;
  }
  function loadVoices() {
    var s = synth(); if (!s) return [];
    var v = [];
    try { v = s.getVoices() || []; } catch (e) { v = []; }
    if (v.length) {
      synthState.voices = v;
      synthState.voiceBy.it = pickVoice(v, 'it');
      synthState.voiceBy.de = pickVoice(v, 'de');
      synthState.voiceBy.es = pickVoice(v, 'es');
      synthState.voice = synthState.voiceBy.it;
    }
    return v;
  }
  function hookVoices() {
    if (synthState.hooked) return;
    var s = synth(); if (!s) return;
    synthState.hooked = true;
    loadVoices();
    try {
      if (typeof s.addEventListener === 'function') s.addEventListener('voiceschanged', loadVoices);
      else if (!s.onvoiceschanged) s.onvoiceschanged = loadVoices;
    } catch (e) { }
    // iOS sometimes never fires voiceschanged: poll a few times
    var tries = 0;
    var poll = function () {
      if ((synthState.voiceBy.it && synthState.voiceBy.de && synthState.voiceBy.es) || tries++ > 10) return;
      loadVoices();
      setTimeout(poll, 400);
    };
    setTimeout(poll, 250);
  }
  function cleanForSpeech(text) {
    return String(text == null ? '' : text)
      .replace(/_{2,}/g, '…')
      .replace(/[←-⇿⌀-⏿①-➿⬀-⯿️‍]/g, '')
      .replace(/[\uD83C-\uDBFF][\uDC00-\uDFFF]/g, '')
      .replace(/[*#<>{}\[\]|]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  // loudness of all voices from the settings, 0..1 (js/audio.js). 0 = muted: then nobody speaks and there are no listening questions
  function voiceVol() { try { var A = RB.audio, v = A && A.volume ? +A.volume('voice') : 1; return v >= 0 && v <= 1 ? v : 1; } catch (e) { return 1; } }
  function duck(on, reason) {
    try { if (RB.audio && typeof RB.audio.duckForSpeech === 'function') RB.audio.duckForSpeech(!!on, reason || 'tts'); } catch (e) { }
  }
  function speaking() { var a = synthState.active; return !!(a && !a.done); }
  function finishActive(a, why) {
    if (!a || a.done) return;
    a.done = true;
    if (a.failT) { clearTimeout(a.failT); a.failT = null; }
    if (a.safeT) { clearTimeout(a.safeT); a.safeT = null; }
    if (a.stop) { var st = a.stop; a.stop = null; try { st(); } catch (e) { } duck(false, 'voice'); }      // a recorded voice (js/voice.js)
    if (synthState.active === a) { synthState.active = null; duck(false); }
    if (synthState.current === a.u) synthState.current = null;
    var cb = why === 'fail' ? a.onfail : a.onend;
    if (typeof cb === 'function') { try { cb(why); } catch (e) { } }
  }
  // speak(text, rate, opts) — opts: string lang ('it'|'de'|'es') or {lang, prio, onstart, onend, onfail, failMs}.
  // Returns true when the utterance was handed to speechSynthesis, false when it was not (disabled,
  // unavailable, empty text, or blocked by a higher-priority utterance / hold).
  // opts.who (speaker id, null = narrator) and opts.ep (scene): a story line. If there is a recording of it (js/voice.js), that plays instead
  // of the browser voice, under the same rules; if the file is missing or late, the browser speaks after all.
  function speak(text, rate, opts) {
    if (typeof opts === 'string') opts = { lang: opts };
    opts = opts || {};
    if (!ttsEnabled()) return false;
    var s = synth(), clip = null, vol = voiceVol(); if (!(vol > 0)) return false;
    if (opts.who !== undefined && RB.voice) { try { clip = RB.voice.find(text, langOf(opts.lang), opts); } catch (e) { } }
    if (!s && !clip) return false;
    var t = cleanForSpeech(text);
    if (!t) return false;
    var prio = typeof opts.prio === 'number' ? opts.prio : PRIO.normal;
    if (synthState.hold > prio) return false;                         // a quiz card is open
    var cur = synthState.active;
    if (cur && !cur.done && cur.prio > prio && !cur.paused) return false;          // never cut a more important utterance
    hookVoices();
    var lang = langOf(opts.lang);
    if (!synthState.voiceBy[lang]) loadVoices();
    var voice = synthState.voiceBy[lang];
    var u;
    try { u = s ? new root.SpeechSynthesisUtterance(t) : {}; } catch (e) { return false; }
    u.lang = (voice && voice.lang) ? String(voice.lang).replace('_', '-') : LANG_TAG[lang];
    if (voice) { try { u.voice = voice; } catch (e) { } }
    u.rate = clamp(typeof rate === 'number' && isFinite(rate) ? rate : 0.9, 0.4, 1.6);
    u.pitch = 1; u.volume = vol;
    // the previous utterance is replaced: it ends silently (its onend is not a real end)
    if (cur && !cur.done) { cur.onend = null; cur.onfail = null; finishActive(cur, 'cut'); }
    var a = { u: u, prio: prio, lang: lang, text: t, started: false, done: false, id: ++synthState.seq,
      onstart: opts.onstart, onend: opts.onend, onfail: opts.onfail, failT: null, safeT: null };
    synthState.active = a;
    synthState.current = u;              // keep a reference (Safari may GC utterances mid-speech)
    u.onstart = function () {
      if (a.done) return;
      a.started = true;
      if (a.failT) { clearTimeout(a.failT); a.failT = null; }
      if (typeof a.onstart === 'function') { try { a.onstart(); } catch (e) { } }
    };
    u.onend = function () { finishActive(a, 'end'); };
    u.onerror = function (ev) {
      var err = ev && ev.error;
      if (err === 'interrupted' || err === 'canceled') { finishActive(a, 'cut'); return; }
      finishActive(a, a.started ? 'end' : 'fail');
    };
    var failMs = typeof opts.failMs === 'number' ? opts.failMs : 1500;
    var armTimers = function () {
      // no 'start' within failMs: iOS dropped it silently
      a.failT = setTimeout(function () { a.failT = null; if (!a.started) finishActive(a, 'fail'); }, failMs);
      // some engines never fire 'end': release the lock after a generous estimate
      var est = 1200 + t.length * 110 / Math.max(0.4, u.rate);
      a.safeT = setTimeout(function () { a.safeT = null; finishActive(a, 'end'); }, Math.min(15000, est + 2500));
    };
    if (synthState.timer) { clearTimeout(synthState.timer); synthState.timer = null; }
    if (clip) {
      if (s && (s.speaking || s.pending)) { try { s.cancel(); } catch (e) { } }
      duck(true, 'voice');
      a.stop = RB.voice.play(clip, { start: u.onstart, end: function () { finishActive(a, 'end'); },
        fail: function () { if (a.done) return; a.stop = null; duck(false, 'voice'); if (s) bySynth(); else finishActive(a, 'fail'); } });
      return true;
    }
    return bySynth();
    function bySynth() {
      duck(true);
      try {
        var busy = s.speaking || s.pending;
        s.cancel();
        if (s.paused && s.resume) s.resume();
        if (busy) {
          // iOS drops an utterance queued in the same tick as cancel(): give it a moment
          synthState.timer = setTimeout(function () {
            synthState.timer = null;
            if (synthState.active === a && !a.done) { try { s.speak(u); armTimers(); } catch (e) { finishActive(a, 'fail'); } }
          }, 90);
        } else { s.speak(u); armTimers(); }
      } catch (e) { finishActive(a, 'fail'); return false; }
      return true;
    }
  }
  function stopSpeak() {
    var s = synth();
    if (synthState.timer) { clearTimeout(synthState.timer); synthState.timer = null; }
    var a = synthState.active;
    if (a && !a.done) { a.onend = null; a.onfail = null; finishActive(a, 'cut'); }
    synthState.current = null;
    if (s) try { s.cancel(); } catch (e) { }
  }
  // holds a recorded line where it is (on = true) and goes on with it later (false). → true if something was held / goes on.
  // The browser voice cannot do this reliably: false, nothing happens. stopSpeak() and a new speak() drop a held line.
  function pauseSpeak(on) {
    var a = synthState.active; if (!a || a.done || !a.stop || !a.stop.pause || !a.stop.pause(!!on)) return false;
    a.paused = !!on; duck(!on, 'voice'); return true;
  }
  // block automatic speech below `level` (0 = release). Returns the previous level.
  function holdSpeech(level) {
    var prev = synthState.hold;
    synthState.hold = Math.max(0, +level || 0);
    return prev;
  }
  function canListen() { return !!synth() && ttsEnabled() && voiceVol() > 0; }
  // iOS: speech must be "unlocked" by a user gesture once; prime it silently on the first touch.
  function installUnlock() {
    if (typeof document === 'undefined' || !root.addEventListener) return;
    var handler = function () {
      // pointerdown carries no user activation on touch devices, so only the release events
      // are used, and the listeners stay until the prime really went through.
      var done = function () { EVENTS.forEach(function (t) { root.removeEventListener(t, handler, true); }); };
      if (synthState.unlocked) { done(); return; }
      var s = synth(); if (!s) { done(); return; }
      if (!ttsEnabled()) return;                   // may be switched on later: keep listening
      hookVoices();
      try {
        if (s.speaking || s.pending) { synthState.unlocked = true; done(); return; }
        var u = new root.SpeechSynthesisUtterance(' ');
        u.volume = 0; u.lang = LANG_TAG[learnLang()];
        s.speak(u);
        synthState.unlocked = true; done();
      } catch (e) { }
    };
    var EVENTS = ['touchend', 'click', 'keydown'];
    EVENTS.forEach(function (t) { root.addEventListener(t, handler, true); });
  }

  // ================================================================================== questions
  // Every question is built for the current learning direction: T = target language (the one being
  // learned, shown big, spoken by TTS), H = help language (small line). Kinds:
  //   vocab_it_de / vocab_de_it  literal directions (recognition = from T, production = to T)
  //   listen     hear a T word, pick its meaning (H)          spell   hear a T word, pick its spelling (T)
  //   article    pick the article of a T noun                 truefalse  "T = H?" right or wrong
  //   pairs      tap 4 T/H pairs                              order   tap 3–5 tiles into a T sentence
  //   grammar    cloze (T sentence, opts)
  // Common fields: {id, kind, itemId (SRS key), itemType, topic, lvl, isNew, prompt, sub, ask, opts, a,
  //   explain:{it,de,main,help}, speak, speakLang, say, answer, lang, helpLang, dir, meaning:{main,help},
  //   reveal}. pairs: {pairs:[{id,main,help}], left:[i], right:[i]}; order: {tiles:[s], solution:[s]}.
  var ASK = {
    recog:     { it: 'Che cosa significa?', de: 'Was bedeutet das?', es: '¿Qué significa?' },
    listen:    { it: 'Ascolta e scegli il significato.', de: 'Hör zu und wähle die Bedeutung.', es: 'Escucha y elige el significado.' },
    spell:     { it: 'Ascolta: quale parola hai sentito?', de: 'Hör zu: Welches Wort hast du gehört?', es: 'Escucha: ¿qué palabra has oído?' },
    article:   { it: 'Quale articolo?', de: 'Welcher Artikel?', es: '¿Qué artículo?' },
    truefalse: { it: 'Vero o falso?', de: 'Richtig oder falsch?', es: '¿Verdadero o falso?' },
    pairs:     { it: 'Abbina le coppie!', de: 'Finde die Paare!', es: '¡Encuentra las parejas!' },
    order:     { it: 'Metti le parole in ordine!', de: 'Bring die Wörter in die richtige Reihenfolge!', es: '¡Ordena las palabras!' },
    grammar:   { it: 'Completa la frase!', de: 'Ergänze den Satz!', es: '¡Completa la frase!' }
  };
  // production: asked in T, explained in H (keyed by the TARGET language)
  var ASK_PROD = { it: { ask: 'Come si dice in italiano?', sub: 'Wie sagt man das auf Italienisch?' },
                   de: { ask: 'Wie sagt man das auf Deutsch?', sub: 'Come si dice in tedesco?' },
                   es: { ask: '¿Cómo se dice en español?', sub: 'Wie sagt man das auf Spanisch?' } };
  var LISTEN_PROMPT = { it: '🔊 Ascolta!', de: '🔊 Hör zu!', es: '🔊 ¡Escucha!' };
  var TF = { it: { t: 'Vero', f: 'Falso' }, de: { t: 'Richtig', f: 'Falsch' }, es: { t: 'Verdadero', f: 'Falso' } };
  var ART_SETS = { it_sg: ['il', 'lo', 'la', "l'"], it_pl: ['i', 'gli', 'le'], de: ['der', 'die', 'das'],
    es: ['el', 'la', 'los', 'las'], es_ind: ['un', 'una', 'unos', 'unas'] };
  var ES_INDEF = { el: 'un', la: 'una', los: 'unos', las: 'unas' };
  var ART_TIP_ES = {
    el: 'Männliche Wörter haben „el“. Auch „agua“ hat „el“, weil es mit einem betonten a anfängt.', la: 'Weibliche Wörter haben „la“.',
    los: 'Männliche Wörter haben in der Mehrzahl „los“.', las: 'Weibliche Wörter haben in der Mehrzahl „las“.',
    un: '„Ein“ heißt vor einem männlichen Wort „un“.', una: '„Eine“ heißt vor einem weiblichen Wort „una“.',
    unos: '„Einige“ heißt vor einem männlichen Wort „unos“.', unas: '„Einige“ heißt vor einem weiblichen Wort „unas“.'
  };
  var ART_TIP = {
    il: 'Männliche Wörter haben meistens „il“.', lo: 'Vor z, vor y und vor s mit noch einem Konsonanten haben männliche Wörter „lo“.', la: 'Weibliche Wörter haben „la“.',
    "l'": "Vor einem Vokal steht l'.", i: 'Aus „il“ wird in der Mehrzahl „i“.', gli: 'Aus „lo“ und aus l\' bei männlichen Wörtern wird in der Mehrzahl „gli“.',
    le: 'Weibliche Wörter haben in der Mehrzahl „le“.',
    der: 'Questa parola è maschile, quindi vuole «der».', die: 'Questa parola è femminile o plurale, quindi vuole «die».', das: 'Questa parola è neutra, quindi vuole «das».'
  };
  var KIND_WEIGHTS = {             // by Leitner box: new / learning / known
    //          recog prod  listen spell article tf    pairs order
    fresh:     [0.42, 0.05, 0.08, 0.00, 0.12, 0.20, 0.13, 0.00],
    learning:  [0.18, 0.20, 0.13, 0.10, 0.10, 0.08, 0.10, 0.11],
    known:     [0.10, 0.24, 0.14, 0.12, 0.08, 0.04, 0.08, 0.20]
  };
  var WORD_KINDS = ['recog', 'prod', 'listen', 'spell', 'article', 'truefalse', 'pairs', 'order'];
  var ALL_KINDS = ['vocab_it_de', 'vocab_de_it', 'vocab_es_de', 'vocab_de_es', 'listen', 'spell', 'article', 'truefalse', 'pairs', 'order', 'grammar'];

  function firstSeg(s) {
    return String(s || '').split(/[;\/]/)[0].replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // {art, bare, full} of a noun in language `lang`, or null
  function nounParts(w, lang) {
    if (!w || w.pos !== 'n') return null;
    var full = firstSeg(w[lang]);
    if (!full) return null;
    if (lang === 'es') {
      var me = full.match(/^(el|la|los|las)\s+(\S.*)$/i);
      if (!me) return null;
      return { art: me[1].toLowerCase(), bare: me[2], full: full, set: ART_SETS.es };
    }
    if (lang === 'de') {
      var m = full.match(/^(der|die|das)\s+(\S.*)$/i);
      if (!m || !/^[A-ZÄÖÜ]/.test(m[2])) return null;
      return { art: m[1].toLowerCase(), bare: m[2], full: full, set: ART_SETS.de };
    }
    var ma = full.match(/^l['’]\s*(\S.*)$/i);
    if (ma) return { art: "l'", bare: ma[1], full: full, set: ART_SETS.it_sg };
    var mi = full.match(/^(il|lo|la|i|gli|le)\s+(\S.*)$/i);
    if (!mi) return null;
    var art = mi[1].toLowerCase();
    return { art: art, bare: mi[2], full: full, set: (art === 'i' || art === 'gli' || art === 'le') ? ART_SETS.it_pl : ART_SETS.it_sg };
  }
  // a sentence split into 3–5 tiles (or null when unsuitable for a quick tap exercise)
  function chunkSentence(s) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    if (!s || /[–—«»"“”„()\[\]]/.test(s) || /_{2,}/.test(s)) return null;
    var tok = s.split(' '), n = tok.length;
    if (n < 3 || n > 13) return null;
    var k = n <= 5 ? n : clamp(Math.round(n / 2), 3, 5);
    var base = Math.floor(n / k), extra = n % k, p = 0, out = [];
    for (var i = 0; i < k; i++) { var len = base + (i < extra ? 1 : 0); out.push(tok.slice(p, p + len).join(' ')); p += len; }
    return out;
  }
  function shuffledTiles(solution) {
    var tiles = shuffle(solution.slice());
    if (tiles.join('\u0001') === solution.join('\u0001')) tiles.push(tiles.shift());     // never pre-solved
    return tiles;
  }
  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, prev = [], cur, i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  function bareForm(s) {
    var t = norm(firstSeg(s)).replace(/^l['’]/, '');
    return t.split(' ').filter(function (x) { return x && !ARTICLE_TOKENS[x]; }).join(' ');
  }
  // real words of the target language that look/sound similar to w (for 'spell')
  function similarWords(w, T, n) {
    var idx = wordsIdx(), target = bareForm(w[T]), tFull = norm(firstSeg(w[T]));
    var cand = [];
    for (var i = 0; i < idx.list.length; i++) {
      var c = idx.list[i];
      if (c.id === w.id) continue;
      var cf = norm(firstSeg(c[T])), cb = bareForm(c[T]);
      if (!cb || cf === tFull || cb === target) continue;
      var d = lev(target, cb) / Math.max(target.length, cb.length, 1);
      if (cb.charAt(0) === target.charAt(0)) d -= 0.15;
      if (c.pos === w.pos) d -= 0.1;
      cand.push({ text: firstSeg(c[T]), d: d + rnd() * 0.08, k: cf });
    }
    cand.sort(function (a, b) { return a.d - b.d; });
    var out = [], used = {};
    used[tFull] = 1;
    for (var j = 0; j < cand.length && out.length < n; j++) { if (used[cand[j].k]) continue; used[cand[j].k] = 1; out.push(cand[j].text); }
    return out;
  }
  // 3 partner words for a pairs exercise: distinct on both sides, no overlapping meanings
  function pairPartners(w, n) {
    var idx = wordsIdx();
    var pool = packPool || ((idx.byTopic[w.topic] && idx.byTopic[w.topic].length >= n + 2) ? idx.byTopic[w.topic] : idx.list);
    var T = learnLang();
    var cand = shuffle(pool.filter(function (c) { return c.id !== w.id && isStr(c[T]); }));
    cand.sort(function (a, b) { return (getEntry(b.id) ? 1 : 0) - (getEntry(a.id) ? 1 : 0); });   // seen words first
    var chosen = [w], out = [];
    for (var i = 0; i < cand.length && out.length < n; i++) {
      var c = cand[i], clash = false;
      for (var k = 0; k < chosen.length; k++) {
        var o = chosen[k];
        if (overlaps(c.de, o.de) || overlaps(c.it, o.it) || isConfusable(c.id, o.id) ||
          norm(firstSeg(c.it)) === norm(firstSeg(o.it)) || norm(firstSeg(c.de)) === norm(firstSeg(o.de)) ||
          (c.es && o.es && (overlaps(c.es, o.es) || norm(firstSeg(c.es)) === norm(firstSeg(o.es))))) { clash = true; break; }
      }
      if (clash) continue;
      chosen.push(c); out.push(c);
    }
    return out.length === n ? out : null;
  }

  function availableKinds(w) {
    var T = learnLang();
    return {
      recog: true, prod: true, truefalse: true, pairs: true,
      listen: canListen(), spell: canListen(),
      article: !!nounParts(w, T),
      order: !!(w.ex && chunkSentence(w.ex[T]))
    };
  }
  function chooseVocabKind(w) {
    var b = boxOf(w.id), av = availableKinds(w);
    var row = b <= 0 ? KIND_WEIGHTS.fresh : (b <= 2 ? KIND_WEIGHTS.learning : KIND_WEIGHTS.known);
    var weights = WORD_KINDS.map(function (k, i) { return av[k] ? row[i] : 0; });
    return weightedPick(WORD_KINDS, weights) || 'recog';
  }
  function baseQuestion(item, kind, itemType) {
    var e = getEntry(item.id), T = learnLang(), H = helpLang();
    return {
      id: 'q' + (++qCounter) + '_' + item.id,
      kind: kind, itemId: sk(item.id), itemType: itemType, topic: item.topic, lvl: item.lvl,
      isNew: !e || (e.ok + e.ko) === 0, lang: T, helpLang: H, dir: 'recog',
      prompt: '', sub: '', ask: '', opts: [], a: -1,
      explain: { it: '', de: '', main: '', help: '' },
      speak: null, speakLang: T, say: null, answer: '', meaning: null, reveal: ''
    };
  }
  function setExplain(q, main, help) {
    q.explain.main = main || ''; q.explain.help = help || '';
    if (q.lang === 'de') { q.explain.de = main || ''; q.explain.it = help || ''; }
    else if (q.lang === 'es') { q.explain.es = main || ''; q.explain.de = help || ''; q.explain.it = ''; }
    else { q.explain.it = main || ''; q.explain.de = help || ''; }
  }
  function choice(q, correct, distr) {
    var opts = shuffle([correct].concat(distr));
    q.opts = opts; q.a = opts.indexOf(correct); q.answer = correct;
    return q;
  }

  // vocabulary question of `kind` (WORD_KINDS name or a literal kind) for word w; null if impossible
  function vocabQuestion(w, kind) {
    if (!w) return null;
    kind = kind || chooseVocabKind(w);
    if (!isStr(w[learnLang()]) || !isStr(w[helpLang()])) return null;      // no text in this direction
    if (kind === 'vocab_it_de' || kind === 'vocab_es_de') kind = learnLang() !== 'de' ? 'recog' : 'prod';
    else if (kind === 'vocab_de_it' || kind === 'vocab_de_es') kind = learnLang() === 'de' ? 'recog' : 'prod';
    if ((kind === 'listen' || kind === 'spell') && !canListen()) kind = 'recog';
    var q = null;
    try { q = buildVocab(w, kind); } catch (e) { q = null; }
    if (!q && kind !== 'recog') q = buildVocab(w, 'recog');
    return q;
  }
  function buildVocab(w, kind) {
    var T = learnLang(), H = helpLang();
    var tw = w[T], hw = w[H], ex = w.ex || {};
    var q, distr;
    var exMain = isStr(ex[T]) ? ex[T] : '', exHelp = isStr(ex[H]) ? ex[H] : '';
    if (kind === 'recog' || kind === 'prod' || kind === 'listen') {
      var recog = kind !== 'prod';
      var side = recog ? H : T;
      distr = wordDistractors(w, side, 3);
      if (distr.length < 1) return null;
      q = baseQuestion(w, kind === 'listen' ? 'listen' : (recog ? 'vocab_' + T + '_' + H : 'vocab_' + H + '_' + T), 'word');
      q.dir = recog ? 'recog' : 'prod';
      choice(q, recog ? hw : tw, distr);
      if (kind === 'listen') {
        q.prompt = LISTEN_PROMPT[T]; q.ask = ASK.listen[T]; q.sub = ASK.listen[H]; q.speak = tw; q.reveal = tw;
      } else if (recog) {
        q.prompt = tw; q.ask = ASK.recog[T]; q.sub = ASK.recog[H]; q.speak = tw;
      } else {
        q.prompt = hw; q.ask = ASK_PROD[T].ask; q.sub = ASK_PROD[T].sub; q.speak = null;
      }
      q.say = tw;
    } else if (kind === 'spell') {
      distr = similarWords(w, T, 3);
      if (distr.length < 2) return null;
      q = baseQuestion(w, 'spell', 'word');
      q.dir = 'prod';
      choice(q, firstSeg(tw), distr);
      q.prompt = LISTEN_PROMPT[T]; q.ask = ASK.spell[T]; q.sub = ASK.spell[H];
      q.speak = firstSeg(tw); q.say = firstSeg(tw); q.reveal = firstSeg(hw);      // meaning keeps it solvable without audio
    } else if (kind === 'article') {
      var np = nounParts(w, T);
      if (!np) return null;
      q = baseQuestion(w, 'article', 'word');
      q.dir = 'prod';
      var art = np.art, set = np.set, full = np.full;
      if (T === 'es' && rnd() < 0.4) { art = ES_INDEF[np.art]; set = ART_SETS.es_ind; full = art + ' ' + np.bare; }   // un/una/unos/unas
      q.opts = set.slice(); q.a = q.opts.indexOf(art); q.answer = art;
      if (q.a < 0) return null;
      q.prompt = '___ ' + np.bare; q.ask = ASK.article[T]; q.sub = firstSeg(hw);
      q.say = full; q.speak = null;
      setExplain(q, full, (T === 'es' ? ART_TIP_ES : ART_TIP)[art] || '');
    } else if (kind === 'truefalse') {
      var d1 = wordDistractors(w, H, 1);
      if (!d1.length) return null;
      var isTrue = rnd() < 0.5;
      q = baseQuestion(w, 'truefalse', 'word');
      q.claim = isTrue ? hw : d1[0];
      q.opts = [TF[T].t, TF[T].f]; q.a = isTrue ? 0 : 1; q.answer = q.opts[q.a];
      q.prompt = firstSeg(tw) + '  =  ' + firstSeg(q.claim); q.ask = ASK.truefalse[T]; q.sub = ASK.truefalse[H];
      q.speak = tw; q.say = tw;
    } else if (kind === 'pairs') {
      var partners = pairPartners(w, 3);
      if (!partners) return null;
      q = baseQuestion(w, 'pairs', 'word');
      var all = [w].concat(partners);
      q.pairs = all.map(function (x) { return { id: sk(x.id), main: firstSeg(x[T]), help: firstSeg(x[H]) }; });
      q.itemIds = q.pairs.map(function (p) { return p.id; });
      q.left = shuffle([0, 1, 2, 3]); q.right = shuffle([0, 1, 2, 3]);
      q.prompt = ''; q.ask = ASK.pairs[T]; q.sub = ASK.pairs[H];
      q.answer = q.pairs.map(function (p) { return p.main + ' = ' + p.help; }).join(' · ');
      q.say = null;
    } else if (kind === 'order') {
      var sol = chunkSentence(exMain);
      if (!sol) return null;
      q = baseQuestion(w, 'order', 'word');
      q.dir = 'prod';
      q.solution = sol; q.tiles = shuffledTiles(sol); q.answer = sol.join(' ');
      q.prompt = ''; q.ask = ASK.order[T]; q.sub = exHelp || ASK.order[H];
      q.say = q.answer; q.speak = null;
      setExplain(q, q.answer, exHelp);
      q.meaning = { main: firstSeg(tw), help: firstSeg(hw) };
      return q;
    } else return null;
    if (!q.explain.main) setExplain(q, exMain, exHelp || (firstSeg(tw) + ' = ' + firstSeg(hw)));
    q.meaning = { main: firstSeg(tw), help: firstSeg(hw) };
    return q;
  }

  function fillBlank(sentence, word) {
    if (/_{2,}/.test(sentence)) return sentence.replace(/_{2,}/, word);
    return sentence + ' (' + word + ')';
  }

  function chooseGrammarKind(g) {
    var T = learnLang(), b = boxOf(g.id);
    if (!chunkSentence(fillBlank(g.q[T], g.correct))) return 'grammar';
    var p = b <= 0 ? 0.12 : (b <= 2 ? 0.28 : 0.38);
    return rnd() < p ? 'order' : 'grammar';
  }
  function grammarQuestion(g, kind) {
    if (!g) return null;
    var T = learnLang(), H = helpLang();
    var sentence = g.q[T];
    if (!isStr(sentence)) return null;
    kind = kind || chooseGrammarKind(g);
    var filled = fillBlank(sentence, g.correct);
    var help = isStr(g.q[H]) ? g.q[H] : '';
    var q = baseQuestion(g, kind === 'order' ? 'order' : 'grammar', 'grammar');
    q.dir = 'prod';
    if (kind === 'order') {
      var sol = chunkSentence(filled);
      if (sol) {
        q.solution = sol; q.tiles = shuffledTiles(sol); q.answer = sol.join(' ');
        q.ask = ASK.order[T]; q.sub = help || ASK.order[H]; q.say = filled;
        setExplain(q, filled, help);
        return q;
      }
      q.kind = 'grammar';
    }
    var opts = shuffle(g.opts);
    var a = opts.indexOf(g.correct);
    if (a < 0) return null;
    q.opts = opts; q.a = a; q.answer = g.correct; q.say = filled;
    q.prompt = sentence; q.ask = ASK.grammar[T];
    if (T === 'de') {
      q.sub = help;
      setExplain(q, filled, g.ex.it || g.ex.de || ('La risposta giusta è «' + g.correct + '».'));
    } else if (T === 'es') {
      // Spanish: the German translation is the help line. Tense items (indefinido / imperfecto) would be
      // given away by the German tense as little as by the Spanish context, so it stays visible.
      q.sub = help;
      setExplain(q, filled, g.ex.de || ('Richtig ist „' + g.correct + '“.'));
    } else {
      var exDe = g.ex.de || ('Richtig ist „' + g.correct + '“.');
      // imperfetto items: the German tense of the translation would give the answer away, so the
      // translation moves into the explanation and the subtitle states the actual choice instead.
      // (only when a passato prossimo is among the options: otherwise the translation gives nothing away)
      var isImp = g.topic === 'imperfetto' && g.opts.some(function (o) { return /^((mi|ti|si|ci|vi)\s+)?(ho|hai|ha|abbiamo|avete|hanno|sono|sei|è|siamo|siete|c'è|ci sono)\s+\S+(to|ta|ti|te|so|sa|si|se)$/.test(o); });
      if (isImp && help) exDe = help + ' — ' + exDe;
      q.sub = isImp ? 'Wie es früher war (imperfetto) oder was einmal passiert ist (passato prossimo)?' : help;
      setExplain(q, filled, exDe);
    }
    return q;
  }

  function questionForItem(found, kind) {
    if (!found) return null;
    return found.type === 'word' ? vocabQuestion(found.item, kind) : grammarQuestion(found.item);
  }

  function reviewQuestion(exclude) {
    var s = srsStore(), t = now(), items = [], weights = [];
    for (var id in s) {
      if (!Object.prototype.hasOwnProperty.call(s, id) || !keyInMode(id)) continue;
      var e = s[id];
      if (!e || typeof e.due !== 'number' || e.due > t) continue;
      if (recent.indexOf(id) >= 0 || (exclude && exclude[id])) continue;
      var f = findItem(id);
      if (!f || (f.type === 'word' && isManualWord(f.item))) continue;
      items.push(f);
      weights.push(1 + (5 - clamp(e.box | 0, 0, 5)) * 1.2 + Math.min(6, (t - e.due) / HOUR));
    }
    var pick = weightedPick(items, weights);
    return pick ? questionForItem(pick) : null;
  }

  function vocabTopicQuestion(topic, exclude, kind) {
    var list = wordsIdx().byTopic[topic];
    if (!list || !list.length) return null;
    for (var tries = 0; tries < 4; tries++) {
      var w = pickFromList(list, exclude);
      var q = vocabQuestion(w, kind);
      if (q) return q;
    }
    return null;
  }
  // grammar list of a topic in the current direction (German mode: the whole German pool when the
  // topic has too few German items — German topics need not match the Italian topic ids)
  // Italian grammar topic of a level → the closest German grammar topic (German mode)
  var DE_TOPIC = { articoli: 'artikel', presente: 'wortstellung', passato_prossimo: 'perfekt_haben_sein', imperfetto: 'praeteritum',
    preposizioni: 'praepositionen', riflessivi: 'reflexiv', pronomi: 'pronomen', futuro: 'futur', condizionale: 'modalverben',
    imperativo: 'imperativ', comparativi: 'komparativ', congiuntivo: 'dativ' };
  // Italian grammar topic of a level → the closest Spanish grammar topic (Spanish mode)
  var ES_TOPIC = { articoli: 'articulos', presente: 'presente', passato_prossimo: 'perfecto', imperfetto: 'imperfecto',
    preposizioni: 'preposiciones', riflessivi: 'reflexivos', pronomi: 'pronombres', futuro: 'ir_a', condizionale: 'gustar',
    imperativo: 'imperativo', comparativi: 'comparativos', congiuntivo: 'subjuntivo' };
  // topic id in the foreign grammar pool of the current mode (German / Spanish)
  function deTopic(topic) {
    var idx = xIdx() || grammarDeIdx();
    if (idx.byTopic[topic]) return topic;
    var m = (learnLang() === 'es' ? ES_TOPIC : DE_TOPIC)[topic];
    return (m && idx.byTopic[m]) ? m : topic;
  }
  function grammarList(topic) {
    var idx = gIdx(), foreign = learnLang() !== 'it';
    if (foreign) topic = deTopic(topic);
    var l = idx.byTopic[topic];
    if (foreign && (!l || l.length < 3)) l = idx.list;
    return l || [];
  }
  function grammarTopicQuestion(topic, exclude, kind) {
    var list = grammarList(topic);
    if (!list || !list.length) return null;
    for (var tries = 0; tries < 4; tries++) {
      var g = pickFromList(list, exclude);
      var q = grammarQuestion(g, kind);
      if (q) return q;
    }
    return null;
  }

  // ================================================================================== lesson pack of a level
  // lessonPack(levelId): exactly what one level teaches AND asks, for the learned language:
  //   { level, lang, helpLang, topic, grammar, words: [8–10 words, `pic` from the episode], rule: { id, title:{main,help},
  //     when, how, ex:[3] } (texts keyed by the learned and the help language), items: [ids of the grammar exercises],
  //     quiz: [one word question, one grammar question] }   — null for an unknown level.
  // Words: the episode's own words first (RB.storyEpisodes[level].words), then new words of the topic, so that levels
  // sharing a topic teach different ones; when the topic is used up, words that were answered wrongly come back.
  // Those repeated words are fixed in the save when the level asks its first question, so every start has the same pack.
  // Rule: RB.data.ruleOf[lang][level], one of RB.data.rules; without an entry the rules of the topic take turns in play order.
  var PACK_N = 9;
  var packPool = null;                    // pairs exercises draw their partners from here while a pack question is built
  var packReview = { key: null, used: false };
  var plans = { sig: '', byTopic: {}, order: [] };
  function levelOrder() {
    var L = RB.levels, out = [], seen = {};
    if (!L) return out;
    [L.list, L.world2, L.world3, L.world4, L.offroad, L.bonus].forEach(function (list) {
      (Array.isArray(list) ? list : []).forEach(function (d) { if (d && d.id && !seen[d.id]) { seen[d.id] = 1; out.push(d); } });
    });
    return out;
  }
  function levelDef(id) {
    var o = levelOrder();
    for (var i = 0; i < o.length; i++) if (o[i].id === id) return o[i];
    return null;
  }
  // the words an episode shows, as entries of the vocabulary
  function episodeWords(def) {
    var ep = RB.storyEpisodes && RB.storyEpisodes[def.id], idx = wordsIdx(), out = [];
    ((ep && ep.words) || []).forEach(function (x) {
      var key = x && typeof x === 'object' ? (x.id || x.it) : x, hit = idx.byId[key] || null;
      for (var i = 0; i < idx.list.length; i++) {
        var w = idx.list[i];
        if (w.it === key && (!hit || (hit.topic !== def.topic && w.topic === def.topic))) hit = w;
      }
      if (hit && out.indexOf(hit) < 0) out.push(hit);
    });
    return out;
  }
  // { levelId: { own: [words], missing: n, before: [words taught earlier, oldest first] } } for all levels of one topic
  function topicPlan(topic) {
    var idx = wordsIdx(), sig = idx.list.length + '|' + Object.keys(RB.storyEpisodes || {}).length + '|' + levelOrder().length;
    if (plans.sig !== sig) plans = { sig: sig, byTopic: {} };
    if (plans.byTopic[topic]) return plans.byTopic[topic];
    var list = idx.byTopic[topic] || [], levels = levelOrder().filter(function (d) { return d.topic === topic; });
    var reserved = {}, plan = {}, taught = [];
    levels.forEach(function (d) { episodeWords(d).forEach(function (w) { reserved[w.id] = 1; }); });
    var free = list.filter(function (w) { return !reserved[w.id]; });
    free = free.filter(function (w) { return w.lvl !== 'B1'; }).concat(free.filter(function (w) { return w.lvl === 'B1'; }));
    levels.forEach(function (d) {
      var own = episodeWords(d).slice(0, 10);
      while (own.length < PACK_N && free.length) own.push(free.shift());
      var before = taught.filter(function (w) { return own.indexOf(w) < 0; }), missing = Math.max(0, PACK_N - own.length);
      plan[d.id] = { own: own, missing: missing, before: before };
      own.concat(before.slice(0, missing)).forEach(function (w) { var at = taught.indexOf(w); if (at >= 0) taught.splice(at, 1); taught.push(w); });
    });
    return (plans.byTopic[topic] = plan);
  }
  function packWords(def, freeze) {
    var p = topicPlan(def.topic)[def.id], idx = wordsIdx();
    if (!p) return [];
    if (!p.missing) return p.own.slice();
    var store = RB.save && RB.save.packs, key = learnLang() + ':' + def.id;
    var back = store && Array.isArray(store[key]) ? store[key].map(function (id) { return idx.byId[id]; }).filter(function (w) { return w && p.own.indexOf(w) < 0; }) : [];
    if (back.length < p.missing) {
      var pool = p.before.concat((idx.byTopic[def.topic] || []).filter(function (w) { return p.own.indexOf(w) < 0 && p.before.indexOf(w) < 0; }));
      var rank = pool.map(function (w, i) {
        var e = getEntry(w.id), ko = e ? e.ko | 0 : 0;
        return { w: w, wrong: ko > 0 && (e.box | 0) < MASTERED_BOX ? ko - (e.box | 0) + 10 : 0, i: i };
      });
      rank.sort(function (a, b) { return b.wrong - a.wrong || a.i - b.i; });
      rank.forEach(function (r) { if (back.length < p.missing && back.indexOf(r.w) < 0) back.push(r.w); });
      if (freeze && RB.save) {
        if (!store || typeof store !== 'object') store = RB.save.packs = {};
        store[key] = back.map(function (w) { return w.id; });
      }
    }
    return p.own.concat(back.slice(0, p.missing));
  }
  function packRule(def) {
    var lang = learnLang(), topic = lang === 'it' ? def.grammar : deTopic(def.grammar), idx = gIdx();
    var rules = ((RB.data && RB.data.rules) || []).filter(function (r) { return r && r.lang === lang && r.topic === topic; });
    var at = levelOrder().filter(function (d) { return d.grammar === def.grammar; }).map(function (d) { return d.id; }).indexOf(def.id);
    var want = ((RB.data && RB.data.ruleOf) || {})[lang], named = want ? rules.filter(function (r) { return r.id === want[def.id]; })[0] : null;
    var r = named || (rules.length ? rules[Math.max(0, at) % rules.length] : null);
    var items = r ? r.items.map(function (id) { return idx.byId[id]; }).filter(Boolean) : [];
    if (!items.length) items = grammarList(def.grammar).slice();
    return { rule: r, items: items };
  }
  // the bare pack (no copies, no sample questions): what the ride draws from
  function packCore(def, freeze) {
    var g = def.grammar ? packRule(def) : { rule: null, items: [] };
    return { def: def, words: packWords(def, freeze), rule: g.rule, items: g.items };
  }
  function langText(t) {                    // [learned, help] → { it: …, de: … }
    var o = {}; o[learnLang()] = t[0]; o[helpLang()] = t[1]; return o;
  }
  function lessonPack(levelId) {
    var def = levelDef(levelId);
    if (!def || !TOPICS[def.topic]) return null;
    var core = packCore(def, false), r = core.rule, ep = RB.storyEpisodes && RB.storyEpisodes[levelId], pics = (ep && ep.pics) || {};
    var words = core.words.map(function (w) {
      var o = {}, k; for (k in w) o[k] = w[k];
      var pic = w.pic || pics[w.it] || pics[w.id]; if (pic) o.pic = pic;
      return o;
    });
    var quiz = [], i, q;
    for (i = 0; i < core.words.length && !quiz.length; i++) { q = vocabQuestion(core.words[i], 'recog'); if (q && validQuestion(q)) quiz.push(q); }
    for (i = 0; i < core.items.length; i++) { q = grammarQuestion(core.items[i], 'grammar'); if (q && validQuestion(q)) { quiz.push(q); break; } }
    return {
      level: levelId, lang: learnLang(), helpLang: helpLang(), topic: def.topic, grammar: def.grammar || null, words: words,
      rule: r ? { id: r.id, title: { main: r.title[0], help: r.title[1] }, when: langText(r.when), how: langText(r.how), ex: r.ex.map(langText) } : null,
      items: core.items.map(function (g) { return g.id; }), quiz: quiz
    };
  }
  // the pack of the ride that is running now (or of opts.level); null for a random trip and outside a ride
  function ridePack(opts, topic, gram) {
    var ses = RB.game && RB.game.session, def = opts.level ? levelDef(opts.level) : (ses && ses.def && ses.def.id ? levelDef(ses.def.id) : null);
    if (!def || (topic && def.topic !== topic) || (gram && def.grammar !== gram)) return null;
    var pack = packCore(def, true), key = opts.level || ses;
    if (packReview.key !== key) packReview = { key: key, used: false };
    return pack.words.length ? pack : null;
  }
  function packVocab(words, kind, exclude) {
    packPool = words;
    try {
      for (var tries = 0; tries < 6; tries++) {
        var q = vocabQuestion(pickFromList(words, exclude, true), kind);
        if (q) return q;
      }
    } finally { packPool = null; }
    return null;
  }
  function packGrammar(items, kind) {
    for (var tries = 0; tries < 4; tries++) {
      var q = grammarQuestion(pickFromList(items, null, true), kind);
      if (q) return q;
    }
    return null;
  }
  // one question per ride may come from a level that is already finished: something of its pack that is due again
  function packReviewQuestion(pack) {
    var L = (RB.save && RB.save.levels) || {}, t = now(), picks = [], weights = [];
    var here = {}; pack.words.concat(pack.items).forEach(function (x) { here[x.id] = 1; });
    levelOrder().forEach(function (d) {
      if (d.id === pack.def.id || !L[d.id] || !L[d.id].done || !TOPICS[d.topic]) return;
      var c = packCore(d, false);
      c.words.concat(c.items).forEach(function (x) {
        var e = getEntry(x.id);
        if (!e || e.due > t || here[x.id] || recent.indexOf(sk(x.id)) >= 0) return;
        here[x.id] = 1; picks.push({ item: x, words: c.words, isWord: c.words.indexOf(x) >= 0 });
        weights.push(1 + (5 - clamp(e.box | 0, 0, 5)) * 1.2 + Math.min(6, (t - e.due) / HOUR));
      });
    });
    var p = weightedPick(picks, weights), q = null;
    if (!p) return null;
    if (!p.isWord) return grammarQuestion(p.item);
    packPool = p.words;
    try { q = vocabQuestion(p.item); } finally { packPool = null; }
    return q;
  }
  function packQuestion(pack, opts, topic, gram) {
    var kind = opts.kind || null, q = null;
    if (!opts.boss && !kind && topic && !packReview.used && rnd() < MIX.review) { q = packReviewQuestion(pack); if (q) { packReview.used = true; q.review = true; } }
    if (q) return q;
    var vocabFirst = topic && gram ? (kind ? kind !== 'grammar' : rnd() < MIX.vocab / (MIX.vocab + MIX.grammar)) : !!topic;
    var gk = kind === 'order' ? 'order' : null;
    if (vocabFirst) q = packVocab(pack.words, kind) || (pack.items.length ? packGrammar(pack.items) : null);
    else q = (pack.items.length ? packGrammar(pack.items, gk) : null) || packVocab(pack.words, kind === 'grammar' ? null : kind);
    return q;
  }

  function anyVocabTopic() {
    // prefer topics the learner already started, otherwise the basics
    var started = AUTO_TOPICS.filter(function (t) {
      var l = wordsIdx().byTopic[t] || [];
      for (var i = 0; i < l.length; i++) if (getEntry(l[i].id)) return true;
      return false;
    });
    var pool = started.length ? started : ['saluti', 'veicolo', 'numeri'];
    return pool[Math.floor(rnd() * pool.length)];
  }

  function nextQuestion(opts) {
    opts = opts || {};
    var topic = (opts.topic && TOPICS[opts.topic] && TOPICS[opts.topic].kind === 'vocab') ? opts.topic : null;
    var gram = (opts.grammar && TOPICS[opts.grammar] && TOPICS[opts.grammar].kind === 'grammar') ? opts.grammar : null;
    // tolerate swapped / mixed parameters
    if (!gram && opts.topic && TOPICS[opts.topic] && TOPICS[opts.topic].kind === 'grammar') gram = opts.topic;
    if (!topic && opts.grammar && TOPICS[opts.grammar] && TOPICS[opts.grammar].kind === 'vocab') topic = opts.grammar;
    // German / Spanish mode: topics of the German / Spanish grammar file are accepted as they are
    if (!gram && xIdx() && opts.grammar && xIdx().byTopic[opts.grammar]) gram = opts.grammar;
    // during a ride (or with opts.level) everything comes from the lesson pack of that level
    var pack = (topic || gram) ? ridePack(opts, topic, gram) : null, pq = pack ? packQuestion(pack, opts, topic, gram) : null;
    if (pq) { remember(pq.itemId); if (opts.boss) pq.boss = true; return pq; }
    if (!topic && !gram) topic = anyVocabTopic();
    // German mode without German grammar data: vocabulary only
    if (gram && !grammarList(gram).length) { gram = null; if (!topic) topic = anyVocabTopic(); }
    // boss duel ("duello di parole"): always about the level's own topics, no random review mix-in
    var boss = !!opts.boss;
    var kind = opts.kind || null;

    var q = null, r = (boss || kind) ? 1 : rnd();
    if (r < MIX.review) q = reviewQuestion();
    if (!q) {
      var vocabFirst;
      if (topic && gram) vocabFirst = kind ? (kind !== 'grammar') : rnd() < MIX.vocab / (MIX.vocab + MIX.grammar);
      else vocabFirst = !!topic;
      if (vocabFirst) q = vocabTopicQuestion(topic, null, kind) || (gram && grammarTopicQuestion(gram));
      else q = grammarTopicQuestion(gram, null, kind === 'order' ? 'order' : null) || (topic && vocabTopicQuestion(topic, null, kind));
    }
    if (!q) q = reviewQuestion();
    if (!q) q = vocabTopicQuestion(anyVocabTopic(), null, kind) || vocabTopicQuestion('saluti');
    if (q) { remember(q.itemId); if (boss) q.boss = true; }
    return q || null;
  }

  // n questions for one topic (vocab or grammar), no duplicates — used by the lesson screen
  function practice(topic, n) {
    n = Math.max(1, n | 0 || 5);
    var out = [], used = {};
    var kind = TOPICS[topic] ? TOPICS[topic].kind : (xIdx() && xIdx().byTopic[topic] ? 'grammar' : null);
    if (!kind) return out;
    for (var tries = 0; tries < n * 4 && out.length < n; tries++) {
      var q = kind === 'grammar' ? grammarTopicQuestion(topic, used) : vocabTopicQuestion(topic, used);
      if (!q) break;
      if (used[q.itemId]) continue;
      used[q.itemId] = 1; out.push(q);
    }
    return out;
  }

  // structural self-check of a question (tests + defensive UI): exactly one correct answer
  function validQuestion(q) {
    if (!q || typeof q !== 'object' || ALL_KINDS.indexOf(q.kind) < 0 || !q.itemId || typeof q.sub !== 'string' || !q.explain) return false;
    var seen = {}, i;
    if (q.kind === 'pairs') {
      if (!Array.isArray(q.pairs) || q.pairs.length !== 4) return false;
      var sm = {}, sh = {};
      for (i = 0; i < 4; i++) {
        var p = q.pairs[i], km = norm(p.main), kh = norm(p.help);
        if (!km || !kh || sm[km] || sh[kh]) return false;
        sm[km] = sh[kh] = 1;
      }
      return Array.isArray(q.left) && Array.isArray(q.right) && q.left.slice().sort().join() === '0,1,2,3' && q.right.slice().sort().join() === '0,1,2,3';
    }
    if (q.kind === 'order') {
      if (!Array.isArray(q.solution) || q.solution.length < 3 || q.solution.length > 5 || !Array.isArray(q.tiles)) return false;
      if (q.tiles.slice().sort().join('\u0001') !== q.solution.slice().sort().join('\u0001')) return false;
      return q.solution.join(' ') === q.answer && q.tiles.join(' ') !== q.answer;
    }
    if (!Array.isArray(q.opts) || q.opts.length < 2 || !(q.a >= 0 && q.a < q.opts.length) || !isStr(q.prompt)) return false;
    for (i = 0; i < q.opts.length; i++) { var k = norm(q.opts[i]) || String(q.opts[i]); if (!isStr(q.opts[i]) || seen[k]) return false; seen[k] = 1; }
    return q.opts[q.a] === q.answer;
  }

  // ================================================================================== answering
  function applySrs(id, correct) {
    var e = ensureEntry(id), t = now();
    var prevBox = e.box, first = (e.ok + e.ko) === 0;
    e.seen++;
    if (correct) {
      e.ok++;
      e.box = Math.min(5, e.box + 1);
      e.due = t + (prevBox === 5 ? REPEAT_TOP : INTERVALS[e.box]);
      // count distinct calendar days with a correct answer. Legacy entries (no okDay) with earlier
      // correct answers count as 1 day, dated to their last answer when known.
      var dk = dayKey(t);
      if (typeof e.okDay !== 'number') {
        e.days = (e.ok > 1) ? 1 : 0;
        if (e.ok > 1 && typeof e.last === 'number' && isFinite(e.last)) e.okDay = dayKey(e.last);
      }
      if (e.okDay !== dk) { e.days = (e.days | 0) + 1; e.okDay = dk; }
    } else {
      e.ko++;
      e.box = e.box >= 2 ? 1 : 0;
      e.due = t + WRONG_DELAY;
    }
    e.last = t;
    return { e: e, prevBox: prevBox, first: first };
  }

  function answer(q, correct) {
    correct = !!correct;
    if (!q || typeof q !== 'object') return { box: 0, reward: correct ? 1 : 0 };
    if (q._result) return q._result;                  // idempotent (double taps)
    var id = q.itemId;
    var found = id ? findItem(id) : null;
    var res;
    if (!found) {
      res = { box: 0, reward: correct ? 1 : 0, correct: correct };
    } else {
      var r = applySrs(id, correct);
      var reward = 0;
      if (correct) {
        reward = 1;
        if (q.kind === 'grammar' || q.kind === 'order' || q.kind === 'pairs') reward += 1;
        if (q.dir === 'prod' || q.kind === 'listen' || (!q.dir && q.kind === 'vocab_de_it')) reward += 1;
        if (found.item.lvl === 'B1') reward += 1;
        if (r.first || r.prevBox === 0) reward += 1;
        streak++;
        if (streak >= 3) reward += 1;
        reward = clamp(reward, 1, 5);
      } else streak = 0;
      res = { box: r.e.box, reward: reward, prevBox: r.prevBox, correct: correct, streak: streak };
    }
    var st = RB.save && RB.save.stats;
    if (st && typeof st === 'object') {
      if (correct) st.quizOk = (st.quizOk | 0) + 1; else st.quizKo = (st.quizKo | 0) + 1;
    }
    try { q._result = res; } catch (e) { }
    return res;
  }

  // self-graded flashcards (vocab screen): SRS only, no quiz stats
  function grade(itemId, correct) {
    if (!itemId || !findItem(itemId)) return { box: 0, reward: 0 };
    itemId = sk(itemId);
    var r = applySrs(itemId, !!correct);
    return { box: r.e.box, reward: correct ? 1 : 0, prevBox: r.prevBox };
  }

  // ================================================================================== crates
  function crateWord(topic, level) {
    var idx = wordsIdx(), pack = topic ? ridePack({ level: level }, topic, null) : null;
    var list = pack ? pack.words : (topic && idx.byTopic[topic] && idx.byTopic[topic].length) ? idx.byTopic[topic] : idx.list.filter(function (x) { return !isManualWord(x); });
    if (!list.length) return null;
    var b1f = pack ? 1 : b1Factor(list);
    var unseenA2 = [], unseenB1 = [];
    for (var i = 0; i < list.length; i++) {
      if (getEntry(list[i].id)) continue;
      (list[i].lvl === 'B1' ? unseenB1 : unseenA2).push(list[i]);
    }
    var w = null;
    var pickEarly = function (arr) {               // data is ordered from basic to advanced: favour the front
      var k = Math.min(arr.length, 6);
      return arr[Math.floor(rnd() * k)];
    };
    if (unseenA2.length && (!unseenB1.length || rnd() >= b1f * 0.5)) w = pickEarly(unseenA2);
    else if (unseenB1.length && (b1f > 0 || !unseenA2.length)) w = pickEarly(unseenB1);
    else if (unseenA2.length) w = pickEarly(unseenA2);
    if (!w) {
      // everything seen: bring back the weakest / most overdue word
      var t = now(), items = [], weights = [];
      for (var j = 0; j < list.length; j++) {
        var e = getEntry(list[j].id);
        var b = e ? e.box : 0;
        var wt = (6 - b) * (6 - b) + (e && e.due <= t ? 4 : 0);
        if (recent.indexOf(sk(list[j].id)) >= 0) wt *= 0.1;
        items.push(list[j]); weights.push(wt);
      }
      w = weightedPick(items, weights) || list[0];
    }
    var en = ensureEntry(w.id);
    en.seen++;
    if (en.box === 0) en.due = now();                 // introduced: may appear at the next quiz gate
    en.crate = (en.crate | 0) + 1;
    return w;
  }

  // ================================================================================== review (flashcards)
  function review(n) {
    n = Math.max(1, (n | 0) || 20);
    var idx = wordsIdx(), t = now();
    var due = [], soon = [];
    for (var i = 0; i < idx.list.length; i++) {
      var w = idx.list[i], e = getEntry(w.id);
      if (!e) continue;
      if (e.due <= t) due.push({ w: w, k: e.box * 10 + rnd() * 3 - Math.min(5, (t - e.due) / DAY) });
      else if (e.box <= 2) soon.push({ w: w, k: e.box * 10 + (e.due - t) / HOUR + rnd() * 2 });
    }
    due.sort(function (a, b) { return a.k - b.k; });
    soon.sort(function (a, b) { return a.k - b.k; });
    var out = due.concat(soon).slice(0, n).map(function (o) { return o.w; });
    if (!out.length) {
      // nothing learned yet: offer the basics of the first topics (A2)
      var starters = [];
      ['saluti', 'veicolo', 'numeri', 'direzioni'].forEach(function (tp) {
        (idx.byTopic[tp] || []).forEach(function (w) { if (w.lvl !== 'B1') starters.push(w); });
      });
      out = starters.slice(0, n);
    }
    return out;
  }

  // ================================================================================== stats
  function stats() {
    var t = now();
    var res = { total: 0, seen: 0, learning: 0, mastered: 0, due: 0, byTopic: {}, words: { total: 0, seen: 0, mastered: 0 }, grammar: { total: 0, seen: 0, mastered: 0 }, level: 'A2', accuracy: 0, learn: learnLang() };
    for (var k in TOPICS) res.byTopic[k] = { total: 0, seen: 0, learning: 0, mastered: 0, kind: TOPICS[k].kind };
    var ok = 0, ko = 0;
    function count(item, bucket) {
      var bt = res.byTopic[item.topic];
      res.total++; bucket.total++; if (bt) bt.total++;
      var e = getEntry(item.id);
      if (!e) return;
      ok += e.ok | 0; ko += e.ko | 0;
      res.seen++; bucket.seen++; if (bt) bt.seen++;
      if (e.due <= t) res.due++;
      if (isRetained(e, MASTERED_BOX)) { res.mastered++; bucket.mastered++; if (bt) bt.mastered++; }
      else { res.learning++; if (bt) bt.learning++; }
    }
    wordsIdx().list.forEach(function (w) { count(w, res.words); });
    gIdx().list.forEach(function (g) { count(g, res.grammar); });
    res.accuracy = (ok + ko) ? ok / (ok + ko) : 0;
    // overall level estimate: B1 once most vocab topics have unlocked B1
    var unlocked = 0;
    AUTO_TOPICS.forEach(function (tp) { if (a2Mastery(wordsIdx().byTopic[tp] || []) >= B1_GATE) unlocked++; });
    res.level = unlocked >= Math.ceil(AUTO_TOPICS.length * 0.6) ? 'B1' : 'A2';
    return res;
  }

  // ================================================================================== lessons
  function strOf(x, key) {
    if (isStr(x)) return x;
    if (x && typeof x === 'object' && isStr(x[key])) return x[key];
    return '';
  }
  function normLesson(l, topic) {
    if (!l || typeof l !== 'object') return null;
    var info = TOPICS[topic] || { it: topic, de: topic };
    var title = l.title;
    if (isStr(title)) title = { it: title, de: info.de };
    if (!title || typeof title !== 'object') title = { it: info.it, de: info.de };
    var table = Array.isArray(l.table) ? l.table.filter(Array.isArray).map(function (row) {
      return row.map(function (c) { return c == null ? '' : String(c); });
    }) : [];
    var examples = Array.isArray(l.examples) ? l.examples.filter(function (e) { return e && isStr(e.it); })
      .map(function (e) { return { it: e.it, de: isStr(e.de) ? e.de : '' }; }) : [];
    return {
      topic: topic,
      title: { it: strOf(title, 'it') || info.it, de: strOf(title, 'de') || info.de },
      intro: { de: strOf(l.intro, 'de'), it: strOf(l.intro, 'it') },
      table: table, examples: examples,
      tip: { de: strOf(l.tip, 'de'), it: strOf(l.tip, 'it') }
    };
  }
  function vocabLesson(topic) {
    var info = TOPICS[topic];
    var list = (wordsIdx().byTopic[topic] || []).filter(function (w) { return w.lvl !== 'B1'; });
    var pick = list.slice(0, 10);
    var es = learnLang() === 'es';
    var table = es ? [['español', 'Deutsch']].concat(pick.map(function (w) { return [w.es || w.it, w.de]; }))
      : [['italiano', 'Deutsch']].concat(pick.map(function (w) { return [w.it, w.de]; }));
    var examples = pick.slice(0, 4).filter(function (w) { return w.ex && isStr(w.ex.it); }).map(function (w) {
      var e = { it: w.ex.it, de: w.ex.de || '' };
      if (isStr(w.ex.es)) e.es = w.ex.es;
      return e;
    });
    if (es) {
      return {
        topic: topic, title: { it: info.it, de: info.de },
        intro: { de: 'Das sind wichtige spanische Wörter zum Thema „' + info.de + '“. Lies sie einmal laut, dann merkst du sie dir leichter.', it: '' },
        table: table, examples: examples,
        tip: { de: 'Lern ein Nomen immer zusammen mit dem Artikel, zum Beispiel el freno (die Bremse) und la cadena (die Kette).', it: '' }
      };
    }
    return {
      topic: topic,
      title: { it: info.it, de: info.de },
      intro: { de: 'Das sind wichtige Wörter zum Thema „' + info.de + '“. Lies sie einmal laut, dann merkst du sie dir leichter.', it: '' },
      table: table, examples: examples,
      tip: { de: 'Lern ein Nomen immer zusammen mit dem Artikel, zum Beispiel il freno (die Bremse) und la catena (die Kette).', it: '' }
    };
  }
  // German mode: a lesson from RB.data.lessonsDe when present, otherwise example sentences of the
  // German grammar pool (literal {it, de}: the UI swaps them with pair()); vocab topics as usual.
  function deLesson(topic) {
    if (TOPICS[topic] && TOPICS[topic].kind === 'vocab') return vocabLesson(topic);
    var data = RB.data && RB.data.lessonsDe;
    var l = data && typeof data === 'object' ? (Array.isArray(data) ? data.filter(function (x) { return x && (x.topic === topic || x.id === topic); })[0] : data[topic]) : null;
    var out = l ? normLesson(l, topic) : null;
    if (out && (out.table.length || out.examples.length || out.intro.it || out.intro.de)) return out;
    var items = grammarList(topic).slice(0, 4);
    var tips = RB.data && RB.data.grammarDeTips, tp = null;
    if (tips && typeof tips === 'object') { tp = tips[deTopic(topic)] || null; }
    if (tp && isStr(tp.it)) {
      return {
        topic: topic,
        title: { it: strOf(tp.title, 'it') || 'Grammatica tedesca', de: strOf(tp.title, 'de') || 'Deutsche Grammatik' },
        intro: { it: tp.it, de: '' }, table: [],
        examples: items.map(function (g) { return { it: g.q.it || '', de: fillBlank(g.q.de, g.correct) }; }),
        tip: { it: isStr(tp.tip) ? tp.tip : 'In tedesco il verbo sta al secondo posto: Heute fahre ich nach Gozo (Oggi vado a Gozo).', de: '' }
      };
    }
    return {
      topic: topic,
      title: { it: 'Grammatica tedesca', de: 'Deutsche Grammatik' },
      intro: { it: items.length ? 'Leggi gli esempi ad alta voce, poi completa le frasi.' : 'Per questo tema non ci sono esercizi. Puoi esercitarti con le parole.', de: '' },
      table: [],
      examples: items.map(function (g) { return { it: g.q.it || '', de: fillBlank(g.q.de, g.correct) }; }),
      tip: { it: 'In tedesco il verbo sta al secondo posto: Heute fahre ich nach Gozo (Oggi vado a Gozo).', de: '' }
    };
  }
  // Spanish mode: grammar lesson from RB.data.grammarEsTips (German rule summary) + example sentences of the
  // Spanish grammar pool (literal {it:'', de, es}: the UI shows them with pair()); vocab topics as usual.
  function esLesson(topic) {
    if (TOPICS[topic] && TOPICS[topic].kind === 'vocab') return vocabLesson(topic);
    var items = grammarList(topic).slice(0, 4);
    var tips = RB.data && RB.data.grammarEsTips, tp = (tips && typeof tips === 'object') ? tips[deTopic(topic)] || null : null;
    return {
      topic: topic,
      title: { it: (tp && tp.title && tp.title.es) || 'Gramática española', de: (tp && tp.title && tp.title.de) || 'Spanische Grammatik',
        es: (tp && tp.title && tp.title.es) || 'Gramática española' },
      intro: { de: tp && isStr(tp.de) ? tp.de : (items.length ? 'Lies die Beispiele laut und ergänze dann die Sätze.' : 'Zu diesem Thema gibt es keine Übungen. Du kannst aber mit den Wörtern üben.'), it: '' },
      table: [],
      examples: items.map(function (g) { return { it: '', de: g.q.de || '', es: fillBlank(g.q.es, g.correct) }; }),
      tip: { de: tp && isStr(tp.tip) ? tp.tip : 'Das Wort „ich“ lässt du im Spanischen meistens weg: Voy a Gozo (Ich fahre nach Gozo).', it: '' }
    };
  }
  function lesson(topic) {
    if (learnLang() === 'es') return esLesson(topic && (TOPICS[topic] || grammarEsIdx().byTopic[topic]) ? topic : 'presente');
    if (learnLang() === 'de') return deLesson(topic && (TOPICS[topic] || grammarDeIdx().byTopic[topic]) ? topic : 'presente');
    if (!topic || !TOPICS[topic]) topic = 'presente';
    var data = RB.data && RB.data.lessons;
    var l = null;
    if (data && typeof data === 'object') {
      if (Array.isArray(data)) {
        for (var i = 0; i < data.length; i++) if (data[i] && (data[i].topic === topic || data[i].id === topic)) { l = data[i]; break; }
      } else l = data[topic];
    }
    var out = normLesson(l, topic);
    if (out && (out.table.length || out.examples.length || out.intro.de)) return out;
    if (FALLBACK_LESSONS[topic]) return normLesson(FALLBACK_LESSONS[topic], topic);
    if (TOPICS[topic].kind === 'vocab') return vocabLesson(topic);
    return normLesson({ title: TOPICS[topic], intro: { de: '' }, table: [], examples: [], tip: { de: '' } }, topic);
  }

  // ================================================================================== Phase A: level briefing
  // What the crates, quiz gates and the boss duel of one level draw from: its vocabulary topic and its grammar
  // point, 6-8 example words of the topic (in learning order: shaky ones first, then new ones in data order) and
  // the ride rules. The briefing's "Ripassa" reviews exactly these words (no HP lost outside a ride).
  var ES_VOCAB_NAME = { saluti: 'Saludos y charla', direzioni: 'Direcciones', veicolo: 'Bici, motor y taller', cibo: 'Comida y mercado',
    mare: 'Mar y playa', citta: 'Ciudad y edificios', tempo: 'Hora, tiempo y naturaleza', storia: 'Historia y templos',
    viaggio: 'Viaje y alojamiento', emozioni: 'Emociones y carácter', azione: 'Acción y movimiento', numeri: 'Números y precios',
    sottoterra: 'Bajo tierra', cielo: 'Cielo', frutta: 'Fruta', epoche: 'Épocas' };
  function topicName(id) {
    var t = TOPICS[id];
    if (!t) return { it: id || '', de: id || '', es: id || '' };
    return { it: t.it, de: t.de, es: t.es || ES_VOCAB_NAME[id] || t.it };
  }
  function briefing(def) {
    def = def || {};
    var lang = learnLang(), idx = wordsIdx();
    var topic = def.topic && TOPICS[def.topic] && TOPICS[def.topic].kind === 'vocab' ? def.topic : null;
    var out = { lang: lang, topics: [], grammar: [], words: [], rules: null };
    if (topic) out.topics.push({ id: topic, name: topicName(topic) });
    if (def.grammar) {
      var gName = topicName(def.grammar);
      if (lang !== 'it') { try { var L = lesson(def.grammar); if (L && L.title && (L.title.it || L.title.de)) gName = { it: L.title.it || gName.it, de: L.title.de || gName.de, es: L.title.es || L.title.it || gName.es }; } catch (e) { /* keep */ } }
      out.grammar.push({ id: def.grammar, name: gName });
    }
    var own = def.id ? levelDef(def.id) : null, list = topic ? (idx.byTopic[topic] || []) : [];
    var weak = [], fresh = [], rest = [];
    for (var i = 0; i < list.length; i++) {
      var e = getEntry(list[i].id);
      if (!e) fresh.push(list[i]);
      else if (e.box <= 2) weak.push({ w: list[i], b: e.box });
      else rest.push({ w: list[i], b: e.box });
    }
    weak.sort(function (a, b) { return a.b - b.b; });
    rest.sort(function (a, b) { return a.b - b.b; });
    var pick = weak.map(function (o) { return o.w; }).slice(0, 4);
    fresh.forEach(function (w) { if (pick.length < 8 && (w.lvl !== 'B1' || pick.length < 6)) pick.push(w); });
    rest.forEach(function (o) { if (pick.length < 6) pick.push(o.w); });
    weak.slice(4).forEach(function (o) { if (pick.length < 6) pick.push(o.w); });
    out.words = own && own.topic === topic && topic ? packWords(own, false).slice(0, 8) : pick.slice(0, 8);    // a level shows the words of its lesson
    var prof = null;
    try { prof = RB.difficulty && RB.difficulty.profile ? RB.difficulty.profile() : null; } catch (e2) { prof = null; }
    var pct = Math.round(((prof && prof.quizPenalty) || 0.08) * 100), fatal = !!(prof && prof.quizInstant);
    out.penalty = { pct: pct, fatal: fatal, lethal: !!(prof && prof.quizLethal) };
    out.rules = {
      it: 'Le porte del quiz ti fermano finché non rispondi, a qualsiasi altezza. Le casse di parole si raccolgono passandoci sopra, anche in volo. ' +
        (fatal ? 'In ULTRA ogni risposta sbagliata è fatale!' : 'Ogni risposta sbagliata costa il ' + pct + ' % di integrità.'),
      de: 'Quiz-Tore halten dich an, bis du antwortest – in jeder Höhe. Wörterkisten sammelst du beim Darüberfahren ein, auch im Flug. ' +
        (fatal ? 'In ULTRA ist jede falsche Antwort tödlich!' : 'Jede falsche Antwort kostet ' + pct + ' % Zustand.'),
      es: 'Las puertas del quiz te detienen hasta que respondas, a cualquier altura. Las cajas de palabras se recogen al pasar, incluso en vuelo. ' +
        (fatal ? '¡En ULTRA cada respuesta equivocada es fatal!' : 'Cada respuesta equivocada cuesta un ' + pct + ' % de integridad.')
    };
    return out;
  }

  // ================================================================================== phrases
  // v1 kinds + v2 kinds. Specific variants are written '<kind>_<sub>' (enemy_predone, boss_corsaro):
  // phrase('boss_corsaro'), phrase('boss', 'corsaro') and phrase('boss', 'boss_corsaro') all try the
  // variant first and fall back to the generic kind, then to aliases, finally to 'praise'.
  var PHRASE_KINDS = ['praise', 'crash', 'start', 'finish', 'empty', 'boost', 'wrong', 'checkpoint',
    'trick', 'combo', 'enemy', 'boss', 'bossDefeated', 'stew', 'cooked', 'officina', 'robbed', 'damage',
    'wind', 'helmet', 'trip', 'jackfruit'];
  var PHRASE_ALIAS = {
    taunt: 'enemy', enemyTaunt: 'enemy', pirate: 'enemy', pirata: 'enemy', raider: 'enemy',
    bossStart: 'boss', bossIntro: 'boss', bossPhase: 'boss', bossTaunt: 'boss',
    boss_defeated: 'bossDefeated', bossDown: 'bossDefeated', bossKilled: 'bossDefeated', victory: 'bossDefeated',
    eat: 'stew', eatStew: 'stew', stew_eat: 'stew', stewEat: 'stew', stuffat: 'stew',
    stew_cooked: 'cooked', cook: 'cooked', nonna: 'cooked',
    mechanic: 'officina', meccanico: 'officina', garage: 'officina', guze: 'officina',
    tripStart: 'trip', ride: 'trip',
    robbery: 'robbed', fled: 'robbed',
    hit: 'damage', playerHit: 'damage', wear: 'damage',
    head: 'helmet', headBump: 'helmet', bump: 'helmet', casco: 'helmet',
    gust: 'wind', windzone: 'wind', vento: 'wind',
    comboEnd: 'combo', flip: 'trick', land: 'trick', landing: 'trick'
  };
  var lastPhrase = {};
  var dataPhraseCache = { ref: null, map: {} };
  function dataPhrases(kind) {
    var d = RB.data && RB.data.phrases;
    if (!d) return [];
    if (dataPhraseCache.ref !== d) dataPhraseCache = { ref: d, map: {} };
    var hit = dataPhraseCache.map[kind];
    // arrays may be extended at runtime: re-read when the source length changed
    var srcLen = (!Array.isArray(d) && typeof d === 'object' && Array.isArray(d[kind])) ? d[kind].length : -1;
    if (hit && (srcLen < 0 || hit.len === srcLen)) return hit.list;
    var out = [];
    var push = function (p) {
      if (!p || !isStr(p.it)) return;
      var o = { it: p.it, de: isStr(p.de) ? p.de : '' };
      if (isStr(p.es)) o.es = p.es;
      out.push(o);
    };
    if (Array.isArray(d)) {
      d.forEach(function (p) { if (p && (p.kind === kind || p.type === kind || p.k === kind)) push(p); });
    } else if (typeof d === 'object' && Array.isArray(d[kind])) d[kind].forEach(push);
    dataPhraseCache.map[kind] = { len: srcLen, list: out };
    return out;
  }
  function phraseList(kind) {
    if (!isStr(kind)) return null;
    var l = dataPhrases(kind);
    if (l.length) return l;
    l = Object.prototype.hasOwnProperty.call(FALLBACK_PHRASES, kind) ? FALLBACK_PHRASES[kind] : null;
    return (l && l.length) ? l : null;
  }
  // ordered candidate keys for a request
  function phraseCandidates(kind, sub) {
    var out = [];
    var add = function (k) { if (isStr(k) && out.indexOf(k) < 0) out.push(k); };
    kind = isStr(kind) ? kind : 'praise';
    var base = PHRASE_ALIAS[kind] || kind;
    if (sub && typeof sub === 'object') sub = sub.type || sub.sub || sub.variant || sub.id || null;
    if (isStr(sub)) {
      sub = String(sub);
      if (sub.indexOf(kind + '_') === 0 || sub.indexOf(base + '_') === 0) add(sub);
      add(kind + '_' + sub); add(base + '_' + sub);
      if (sub.indexOf('_') > 0) add(sub);            // e.g. phrase('taunt', 'boss_corsaro')
    }
    // progressively strip '_suffix' parts: enemy_predone_red -> enemy_predone -> enemy
    var k = kind;
    while (k) {
      add(k);
      if (PHRASE_ALIAS[k]) add(PHRASE_ALIAS[k]);
      var cut = k.lastIndexOf('_');
      k = cut > 0 ? k.slice(0, cut) : '';
    }
    add(base);
    add('praise');
    return out;
  }
  function resolvePhrase(kind, sub) {
    var c = phraseCandidates(kind, sub);
    for (var i = 0; i < c.length; i++) { var l = phraseList(c[i]); if (l) return { key: c[i], list: l }; }
    return { key: 'praise', list: FALLBACK_PHRASES.praise };
  }
  function phrase(kind, sub) {
    var r = resolvePhrase(kind, sub), list = r.list, key = r.key;
    var i = Math.floor(rnd() * list.length);
    if (list.length > 1 && i === lastPhrase[key]) i = (i + 1 + Math.floor(rnd() * (list.length - 1))) % list.length;
    lastPhrase[key] = i;
    var p = list[i];
    var r = { it: p.it, de: p.de, kind: key };
    if (p.es) r.es = p.es;
    return r;
  }
  // true when this exact kind (or variant) has its own lines — no generic/praise fallback
  function hasPhrase(kind, sub) {
    if (sub != null) { var r = resolvePhrase(kind, sub); return r.key !== 'praise' || kind === 'praise'; }
    return !!(phraseList(kind) || (PHRASE_ALIAS[kind] && phraseList(PHRASE_ALIAS[kind])));
  }

  // ================================================================================== fallbacks
  var FALLBACK_PHRASES = {
    praise: [
      { it: 'Bravissimo!', de: 'Super gemacht!' }, { it: 'Che salto!', de: 'Was für ein Sprung!' },
      { it: 'Sei un campione!', de: 'Du bist ein Champion!' }, { it: 'Perfetto!', de: 'Perfekt!' },
      { it: 'Grande!', de: 'Klasse!' }, { it: 'Fantastico!', de: 'Fantastisch!' }
    ],
    crash: [
      { it: 'Ahi! Tutto bene?', de: 'Autsch! Alles in Ordnung?' }, { it: 'Che botta!', de: 'Was für ein Aufprall!' },
      { it: 'Piano, piano… riprova!', de: 'Langsam, langsam… versuch es nochmal!' },
      { it: 'Niente paura, si riparte!', de: 'Keine Angst, es geht weiter!' },
      { it: 'Mamma mia, che volo!', de: 'Meine Güte, was für ein Flug!' }
    ],
    start: [
      { it: 'Si parte! Forza!', de: 'Los geht’s! Auf!' }, { it: 'Pronto? Via!', de: 'Bereit? Los!' },
      { it: 'Casco in testa e via!', de: 'Helm auf und los!' },
      { it: 'Nonna Carmela ti guarda. Vai!', de: 'Nonna Carmela schaut dir zu. Fahr!' }
    ],
    finish: [
      { it: 'Ce l’hai fatta!', de: 'Du hast es geschafft!' }, { it: 'Traguardo! Bravissimo!', de: 'Ziel! Super gemacht!' },
      { it: 'Arrivato! La nonna è fiera di te.', de: 'Angekommen! Oma ist stolz auf dich.' }
    ],
    empty: [
      { it: 'Batteria scarica! Bisogna spingere…', de: 'Akku leer! Jetzt heißt es schieben…' },
      { it: 'Niente energia. Che peccato!', de: 'Keine Energie. Wie schade!' },
      { it: 'Il motore è muto. Serve energia!', de: 'Der Motor ist stumm. Wir brauchen Energie!' }
    ],
    boost: [
      { it: 'Turbo!', de: 'Turbo!' }, { it: 'Vai come il vento!', de: 'Fahr wie der Wind!' },
      { it: 'A tutta velocità!', de: 'Mit voller Geschwindigkeit!' }
    ],
    wrong: [
      { it: 'Quasi! Riprova.', de: 'Fast! Versuch es nochmal.' }, { it: 'Non proprio…', de: 'Nicht ganz…' },
      { it: 'Peccato, la prossima volta!', de: 'Schade, nächstes Mal!' }
    ],
    checkpoint: [
      { it: 'Checkpoint! Si riparte da qui.', de: 'Checkpoint! Von hier geht es weiter.' },
      { it: 'Punto di controllo raggiunto!', de: 'Kontrollpunkt erreicht!' },
      { it: 'Ottimo, continua così!', de: 'Sehr gut, weiter so!' }
    ],
    // v2 (the data file has many more; these keep every kind alive without data)
    trick: [
      { it: 'Che salto mortale!', de: 'Was für ein Salto!' }, { it: 'Atterraggio perfetto!', de: 'Perfekte Landung!' },
      { it: 'Che impennata!', de: 'Was für ein Wheelie!' }
    ],
    combo: [
      { it: 'Combo! Non ti fermare!', de: 'Combo! Hör nicht auf!' }, { it: 'Il moltiplicatore sale!', de: 'Der Multiplikator steigt!' },
      { it: 'Che serie!', de: 'Was für eine Serie!' }
    ],
    enemy: [
      { it: 'Fermati! Dammi i rottami!', de: 'Halt an! Gib mir den Schrott!' }, { it: 'Non scappare, codardo!', de: 'Lauf nicht weg, du Feigling!' },
      { it: 'Scendi dalla bici!', de: 'Steig vom Fahrrad!' }
    ],
    boss: [
      { it: 'Finalmente ci incontriamo!', de: 'Endlich treffen wir uns!' }, { it: 'Duello di parole! Vediamo quanto sai.', de: 'Wortduell! Mal sehen, was du draufhast.' },
      { it: 'Questa è la mia strada. Torna indietro!', de: 'Das ist meine Straße. Kehr um!' }
    ],
    bossDefeated: [
      { it: 'Il boss è a terra! Che vittoria!', de: 'Der Boss liegt am Boden! Was für ein Sieg!' }, { it: 'Tutta Malta festeggia!', de: 'Ganz Malta feiert!' },
      { it: 'Prendi il trofeo, te lo sei meritato!', de: 'Nimm die Trophäe, du hast sie dir verdient!' }
    ],
    stew: [
      { it: 'Lo stuffat di Nonna: come lo stuffat tal-fenek, ma con il jackfruit!', de: 'Nonnas Eintopf: wie der maltesische Kaninchen-Eintopf, aber mit Jackfrucht!' },
      { it: 'Niente coniglio, solo jackfruit. Buonissimo!', de: 'Kein Kaninchen, nur Jackfrucht. Superlecker!' },
      { it: 'Lo stuffat di jackfruit di Nonna ti rimette in sella!', de: 'Nonnas Jackfruit-Eintopf bringt dich wieder in den Sattel!' }
    ],
    cooked: [
      { it: 'Nonna ha cucinato lo stuffat di jackfruit!', de: 'Nonna hat den Jackfrucht-Eintopf gekocht!' },
      { it: 'Nonna: «Mangia, che sei tutto pelle e ossa!»', de: 'Nonna: „Iss, du bist ja nur noch Haut und Knochen!“' },
      { it: 'La pentola bolle: lo stuffat è pronto!', de: 'Der Topf köchelt: Der Eintopf ist fertig!' }
    ],
    officina: [
      { it: 'Ġużè: «Benvenuto in officina!»', de: 'Ġużè: „Willkommen in der Werkstatt!“' },
      { it: 'Ġużè: «Che cosa ripariamo oggi?»', de: 'Ġużè: „Was reparieren wir heute?“' },
      { it: 'Ġużè: «Ti faccio un preventivo.»', de: 'Ġużè: „Ich mache dir einen Kostenvoranschlag.“' }
    ],
    trip: [
      { it: 'Si va da Ġużè! Attenzione ai Corsari.', de: 'Auf zu Ġużè! Pass auf die Korsaren auf.' },
      { it: 'Non fermarti per nessun motivo!', de: 'Halt auf keinen Fall an!' }
    ],
    robbed: [
      { it: 'I Corsari ti hanno derubato!', de: 'Die Korsaren haben dich ausgeraubt!' },
      { it: 'I Corsari scappano con i rottami!', de: 'Die Korsaren hauen mit dem Schrott ab!' },
      { it: 'Maledetti Corsari!', de: 'Verfluchte Korsaren!' }
    ],
    damage: [
      { it: 'Il motore fuma! Piano!', de: 'Der Motor raucht! Langsam!' }, { it: 'Colpito! Tieni duro!', de: 'Getroffen! Halt durch!' },
      { it: 'La bici sta cadendo a pezzi!', de: 'Das Fahrrad fällt auseinander!' }
    ],
    wind: [
      { it: 'Che vento oggi!', de: 'Was für ein Wind heute!' }, { it: 'Una raffica! Occhio al salto!', de: 'Eine Böe! Pass beim Sprung auf!' },
      { it: 'Vento contrario! Dai gas!', de: 'Gegenwind! Gib Gas!' }
    ],
    helmet: [
      { it: 'Bonk! Meno male che hai il casco!', de: 'Bonk! Zum Glück hast du einen Helm!' },
      { it: 'Vedi le stelle? Respira e continua!', de: 'Siehst du Sterne? Atme durch und mach weiter!' },
      { it: 'Testa dura, casco ancora più duro!', de: 'Harter Kopf, noch härterer Helm!' }
    ],
    jackfruit: [
      { it: 'Un jackfruit! Nonna sarà contenta.', de: 'Eine Jackfrucht! Nonna wird sich freuen.' },
      { it: 'Jackfruit preso! Profuma già di stuffat.', de: 'Jackfrucht geschnappt! Riecht schon nach Eintopf.' }
    ]
  };

  var FALLBACK_GRAMMAR = [
    { id: 'gfb_art_1', topic: 'articoli', lvl: 'A2', q: { it: 'Ho comprato ___ zaino nuovo.', de: 'Ich habe einen neuen Rucksack gekauft.' }, opts: ['uno', 'un', 'una'], a: 0, ex: { de: 'Vor z und s+Konsonant steht „uno“ (wie „lo“): uno zaino, uno scoglio.' } },
    { id: 'gfb_art_2', topic: 'articoli', lvl: 'A2', q: { it: '___ isole principali sono tre: Malta, Gozo e Comino.', de: 'Die Hauptinseln sind drei: Malta, Gozo und Comino.' }, opts: ['Le', 'Gli', 'I'], a: 0, ex: { de: '„isola“ ist feminin → Plural „le isole“. „gli“ gilt nur für maskuline Wörter.' } },
    { id: 'gfb_pre_1', topic: 'presente', lvl: 'A2', q: { it: 'Ogni mattina io ___ la bici fino al porto.', de: 'Jeden Morgen nehme ich das Fahrrad bis zum Hafen.' }, opts: ['prendo', 'prendi', 'prende'], a: 0, ex: { de: 'io → Endung -o: io prendo, tu prendi, lui/lei prende.' } },
    { id: 'gfb_pre_2', topic: 'presente', lvl: 'A2', q: { it: 'Noi ___ italiano con la nonna.', de: 'Wir sprechen Italienisch mit Oma.' }, opts: ['parliamo', 'parlate', 'parlano'], a: 0, ex: { de: 'noi → -iamo (bei allen Verbgruppen): parliamo, prendiamo, dormiamo.' } },
    { id: 'gfb_pp_1', topic: 'passato_prossimo', lvl: 'A2', q: { it: 'Ieri io ___ a Valletta.', de: 'Gestern bin ich nach Valletta gefahren.' }, opts: ['sono andato', 'ho andato', 'andavo'], a: 0, ex: { de: '„andare“ (Bewegung zu einem Ziel) bildet das passato prossimo mit „essere“: sono andato/a.' } },
    { id: 'gfb_pp_2', topic: 'passato_prossimo', lvl: 'A2', q: { it: 'Marco ___ la catena della bici.', de: 'Marco hat die Fahrradkette repariert.' }, opts: ['ha riparato', 'è riparato', 'ha riparata'], a: 0, ex: { de: '„riparare“ hat ein direktes Objekt → Hilfsverb „avere“; das Partizip bleibt dann auf -o.' } },
    { id: 'gfb_imp_1', topic: 'imperfetto', lvl: 'A2', q: { it: 'Da bambino ___ sempre al mare.', de: 'Als Kind ging ich immer ans Meer.' }, opts: ['andavo', 'sono andato', 'andrò'], a: 0, ex: { de: 'Gewohnheit in der Vergangenheit („sempre“, „da bambino“) → imperfetto.' } },
    { id: 'gfb_imp_2', topic: 'imperfetto', lvl: 'B1', q: { it: 'Mentre ___, è arrivata la tempesta.', de: 'Während ich fuhr, kam der Sturm.' }, opts: ['guidavo', 'ho guidato', 'guiderò'], a: 0, ex: { de: 'Laufende Hintergrundhandlung („mentre“) → imperfetto; das plötzliche Ereignis → passato prossimo.' } },
    { id: 'gfb_prep_1', topic: 'preposizioni', lvl: 'A2', q: { it: 'Vado ___ mercato di Marsaxlokk.', de: 'Ich gehe zum Markt von Marsaxlokk.' }, opts: ['al', 'allo', 'nel'], a: 0, ex: { de: 'a + il = al. „allo“ nur vor z / s+Konsonant (allo zoo).' } },
    { id: 'gfb_prep_2', topic: 'preposizioni', lvl: 'A2', q: { it: 'La batteria è ___ portapacchi.', de: 'Der Akku ist auf dem Gepäckträger.' }, opts: ['sul', 'sullo', 'sulla'], a: 0, ex: { de: 'su + il = sul. „portapacchi“ ist maskulin und beginnt mit p → il → sul.' } },
    { id: 'gfb_rif_1', topic: 'riflessivi', lvl: 'A2', q: { it: 'La mattina io ___ alle sette.', de: 'Morgens stehe ich um sieben auf.' }, opts: ['mi alzo', 'si alza', 'ti alzi'], a: 0, ex: { de: 'io → Reflexivpronomen „mi“ + Verb in der io-Form: mi alzo.' } },
    { id: 'gfb_rif_2', topic: 'riflessivi', lvl: 'B1', q: { it: 'Ieri noi ___ molto alla festa.', de: 'Gestern haben wir uns auf dem Fest sehr amüsiert.' }, opts: ['ci siamo divertiti', 'abbiamo divertito', 'ci abbiamo divertiti'], a: 0, ex: { de: 'Reflexive Verben bilden das passato prossimo immer mit „essere“: ci siamo divertiti.' } },
    { id: 'gfb_pro_1', topic: 'pronomi', lvl: 'A2', q: { it: 'Vedi la nonna? Sì, ___ vedo.', de: 'Siehst du Oma? Ja, ich sehe sie.' }, opts: ['la', 'lo', 'le'], a: 0, ex: { de: '„la nonna“ ist feminin Singular und direktes Objekt → „la“.' } },
    { id: 'gfb_pro_2', topic: 'pronomi', lvl: 'A2', q: { it: 'Scrivi a Marco? Sì, ___ scrivo un messaggio.', de: 'Schreibst du Marco? Ja, ich schreibe ihm eine Nachricht.' }, opts: ['gli', 'lo', 'le'], a: 0, ex: { de: '„scrivere a qualcuno“ → indirektes Objekt (wem?). Maskulin → „gli“.' } },
    { id: 'gfb_fut_1', topic: 'futuro', lvl: 'A2', q: { it: 'Domani ___ a Gozo con il traghetto.', de: 'Morgen werde ich mit der Fähre nach Gozo fahren.' }, opts: ['andrò', 'anderò', 'andavo'], a: 0, ex: { de: '„andare“ ist im Futur verkürzt: andrò, andrai, andrà …' } },
    { id: 'gfb_fut_2', topic: 'futuro', lvl: 'A2', q: { it: 'Se pedali forte, ___ prima della tempesta.', de: 'Wenn du kräftig trittst, wirst du vor dem Sturm ankommen.' }, opts: ['arriverai', 'arriveresti', 'arrivavi'], a: 0, ex: { de: 'Folge in der Zukunft → futuro: arriverai. „arriveresti“ wäre Konditional (würdest).' } },
    { id: 'gfb_con_1', topic: 'condizionale', lvl: 'A2', q: { it: '___ un caffè, per favore.', de: 'Ich hätte gern einen Kaffee, bitte.' }, opts: ['Vorrei', 'Vorrò', 'Vorrai'], a: 0, ex: { de: 'Höfliche Bitte → Konditional: vorrei (ich hätte gern / ich möchte).' } },
    { id: 'gfb_con_2', topic: 'condizionale', lvl: 'B1', q: { it: 'Al posto tuo ___ il casco.', de: 'An deiner Stelle würde ich den Helm aufsetzen.' }, opts: ['metterei', 'metterò', 'mettevo'], a: 0, ex: { de: 'Ratschlag „an deiner Stelle würde ich …“ → condizionale: metterei.' } },
    { id: 'gfb_imv_1', topic: 'imperativo', lvl: 'A2', q: { it: 'Marco, ___ prima della curva!', de: 'Marco, brems vor der Kurve!' }, opts: ['frena', 'freni', 'frenare'], a: 0, ex: { de: 'Imperativ du-Form bei -are-Verben endet auf -a: frena! („freni!“ ist die Sie-Form.)' } },
    { id: 'gfb_imv_2', topic: 'imperativo', lvl: 'A2', q: { it: 'Ragazzi, non ___ sul marciapiede!', de: 'Leute, fahrt nicht auf dem Bürgersteig!' }, opts: ['andate', 'andare', 'andiate'], a: 0, ex: { de: 'Verneinter Imperativ für voi: non + voi-Form (non andate!). „non andare!“ gilt nur für tu.' } },
    { id: 'gfb_cmp_1', topic: 'comparativi', lvl: 'A2', q: { it: 'La moto è ___ veloce della bici.', de: 'Das Motorrad ist schneller als das Fahrrad.' }, opts: ['più', 'tanto', 'molto'], a: 0, ex: { de: 'Komparativ: più + Adjektiv + di (della bici).' } },
    { id: 'gfb_cmp_2', topic: 'comparativi', lvl: 'B1', q: { it: 'Questo motore è ___ di quello vecchio.', de: 'Dieser Motor ist besser als der alte.' }, opts: ['migliore', 'il migliore', 'bene'], a: 0, ex: { de: '„buono“ → Komparativ „migliore“ (besser). „il migliore“ = der beste.' } },
    { id: 'gfb_cng_1', topic: 'congiuntivo', lvl: 'B1', q: { it: 'Penso che la nonna ___ ragione.', de: 'Ich glaube, Oma hat recht.' }, opts: ['abbia', 'avrà', 'avesse'], a: 0, ex: { de: 'Nach „penso che“ (Meinung) steht der congiuntivo presente: abbia.' } },
    { id: 'gfb_cng_2', topic: 'congiuntivo', lvl: 'B1', q: { it: 'Spero che tu ___ in tempo.', de: 'Ich hoffe, dass du rechtzeitig ankommst.' }, opts: ['arrivi', 'arrivare', 'arrivato'], a: 0, ex: { de: 'Nach „spero che“ (Hoffnung) → congiuntivo: che tu arrivi.' } }
  ];

  var FALLBACK_LESSONS = {
    articoli: {
      title: { it: 'Gli articoli', de: 'Die Artikel' },
      intro: { de: 'Der Artikel hängt vom Geschlecht, von der Zahl und vom Anfangslaut des Wortes ab. Lerne jedes Nomen immer mit Artikel!' },
      table: [['', 'maschile', 'femminile'], ['singolare', "il freno · lo zaino · l'olio", "la catena · l'isola"], ['plurale', 'i freni · gli zaini · gli oli', 'le catene · le isole'], ['un / una', 'un freno · uno zaino · un olio', "una catena · un'isola"]],
      examples: [{ it: 'Il freno è rotto.', de: 'Die Bremse ist kaputt.' }, { it: 'Gli zaini sono sul portapacchi.', de: 'Die Rucksäcke sind auf dem Gepäckträger.' }, { it: "Un'isola, due isole: le isole maltesi.", de: 'Eine Insel, zwei Inseln: die maltesischen Inseln.' }],
      tip: { de: "lo / gli / uno vor z, s+Konsonant, gn, ps, y (lo zaino, gli scogli). Vor Vokal: l' – Plural maskulin gli (gli amici), feminin le (le amiche)." }
    },
    presente: {
      title: { it: 'Il presente', de: 'Das Präsens' },
      intro: { de: 'Das Präsens benutzt du für jetzt, für Gewohnheiten und oft auch für die nahe Zukunft. Drei Gruppen: -are, -ere, -ire.' },
      table: [['', 'guidare', 'prendere', 'dormire', 'capire'], ['io', 'guido', 'prendo', 'dormo', 'capisco'], ['tu', 'guidi', 'prendi', 'dormi', 'capisci'], ['lui/lei', 'guida', 'prende', 'dorme', 'capisce'], ['noi', 'guidiamo', 'prendiamo', 'dormiamo', 'capiamo'], ['voi', 'guidate', 'prendete', 'dormite', 'capite'], ['loro', 'guidano', 'prendono', 'dormono', 'capiscono']],
      examples: [{ it: 'Ogni mattina guido fino al porto.', de: 'Jeden Morgen fahre ich bis zum Hafen.' }, { it: 'Domani prendiamo il traghetto.', de: 'Morgen nehmen wir die Fähre.' }, { it: 'Non capisco, puoi ripetere?', de: 'Ich verstehe nicht, kannst du das wiederholen?' }],
      tip: { de: 'Wichtige Unregelmäßige: essere (sono, sei, è, siamo, siete, sono), avere (ho, hai, ha, abbiamo, avete, hanno), andare (vado, vai, va, andiamo, andate, vanno), fare (faccio, fai, fa, facciamo, fate, fanno).' }
    },
    passato_prossimo: {
      title: { it: 'Il passato prossimo', de: 'Das Perfekt' },
      intro: { de: 'Für abgeschlossene Handlungen: avere oder essere im Präsens + Partizip (guidare → guidato, prendere → preso, partire → partito).' },
      table: [['', 'avere + participio', 'essere + participio'], ['io', 'ho guidato', 'sono andato/a'], ['tu', 'hai guidato', 'sei andato/a'], ['lui/lei', 'ha guidato', 'è andato/a'], ['noi', 'abbiamo guidato', 'siamo andati/e'], ['voi', 'avete guidato', 'siete andati/e'], ['loro', 'hanno guidato', 'sono andati/e']],
      examples: [{ it: 'Ieri ho riparato la catena.', de: 'Gestern habe ich die Kette repariert.' }, { it: 'Siamo arrivati a Mdina alle tre.', de: 'Wir sind um drei in Mdina angekommen.' }, { it: 'La nonna è partita per Gozo.', de: 'Oma ist nach Gozo abgereist.' }],
      tip: { de: 'Mit essere: Bewegung und Zustandsänderung (andare, venire, partire, arrivare, cadere) und alle reflexiven Verben – dann passt sich das Partizip an: è caduta, siamo arrivati. Unregelmäßig: fare → fatto, prendere → preso, vedere → visto, rompere → rotto.' }
    },
    imperfetto: {
      title: { it: "L'imperfetto", de: 'Das Imperfekt' },
      intro: { de: 'Das imperfetto beschreibt Gewohnheiten (früher immer …), Zustände, Beschreibungen und Hintergrund-Handlungen (während …) in der Vergangenheit.' },
      table: [['', 'guidare', 'avere', 'essere'], ['io', 'guidavo', 'avevo', 'ero'], ['tu', 'guidavi', 'avevi', 'eri'], ['lui/lei', 'guidava', 'aveva', 'era'], ['noi', 'guidavamo', 'avevamo', 'eravamo'], ['voi', 'guidavate', 'avevate', 'eravate'], ['loro', 'guidavano', 'avevano', 'erano']],
      examples: [{ it: 'Da bambino andavo sempre al mare.', de: 'Als Kind ging ich immer ans Meer.' }, { it: 'Mentre guidavo, è arrivata la tempesta.', de: 'Während ich fuhr, kam der Sturm.' }, { it: 'La bici era vecchia ma funzionava.', de: 'Das Fahrrad war alt, aber es funktionierte.' }],
      tip: { de: 'Faustregel: imperfetto = Hintergrund im Film (Wie war es?), passato prossimo = einzelnes Ereignis (Was ist passiert?). Signalwörter: sempre, di solito, mentre, da bambino.' }
    },
    preposizioni: {
      title: { it: 'Le preposizioni articolate', de: 'Präpositionen mit Artikel' },
      intro: { de: 'di, a, da, in, su verschmelzen mit dem bestimmten Artikel: a + il = al, in + la = nella …' },
      table: [['', 'il', 'lo', "l'", 'la', 'i', 'gli', 'le'], ['di', 'del', 'dello', "dell'", 'della', 'dei', 'degli', 'delle'], ['a', 'al', 'allo', "all'", 'alla', 'ai', 'agli', 'alle'], ['da', 'dal', 'dallo', "dall'", 'dalla', 'dai', 'dagli', 'dalle'], ['in', 'nel', 'nello', "nell'", 'nella', 'nei', 'negli', 'nelle'], ['su', 'sul', 'sullo', "sull'", 'sulla', 'sui', 'sugli', 'sulle']],
      examples: [{ it: 'Vado al mercato.', de: 'Ich gehe zum Markt.' }, { it: 'La batteria è sul portapacchi.', de: 'Der Akku ist auf dem Gepäckträger.' }, { it: 'Vengo dalla spiaggia.', de: 'Ich komme vom Strand.' }],
      tip: { de: 'Städte und kleine Inseln: a (a Valletta, a Malta). Länder: in (in Germania). Zu einer Person: da (vado dal meccanico = ich gehe zum Mechaniker).' }
    },
    riflessivi: {
      title: { it: 'I verbi riflessivi', de: 'Reflexive Verben' },
      intro: { de: 'Reflexive Verben haben ein Pronomen (mi, ti, si, ci, vi, si), das vor dem konjugierten Verb steht.' },
      table: [['', 'alzarsi', 'divertirsi'], ['io', 'mi alzo', 'mi diverto'], ['tu', 'ti alzi', 'ti diverti'], ['lui/lei', 'si alza', 'si diverte'], ['noi', 'ci alziamo', 'ci divertiamo'], ['voi', 'vi alzate', 'vi divertite'], ['loro', 'si alzano', 'si divertono']],
      examples: [{ it: 'Mi alzo alle sei per evitare il caldo.', de: 'Ich stehe um sechs auf, um der Hitze zu entgehen.' }, { it: 'Ci siamo divertiti alla festa.', de: 'Wir haben uns auf dem Fest amüsiert.' }, { it: 'Fermati!', de: 'Halt an!' }],
      tip: { de: 'Im passato prossimo immer mit essere: mi sono fermato/a. Beim Infinitiv hängt das Pronomen hinten an: Devo fermarmi.' }
    },
    pronomi: {
      title: { it: 'I pronomi diretti e indiretti', de: 'Objektpronomen' },
      intro: { de: 'Objektpronomen ersetzen Nomen. Direkte (wen/was?) und indirekte (wem?) Pronomen stehen vor dem konjugierten Verb.' },
      table: [['', 'diretto (wen?)', 'indiretto (wem?)'], ['io', 'mi', 'mi'], ['tu', 'ti', 'ti'], ['lui', 'lo', 'gli'], ['lei / Lei', 'la / La', 'le / Le'], ['noi', 'ci', 'ci'], ['voi', 'vi', 'vi'], ['loro', 'li / le', 'gli']],
      examples: [{ it: 'La bici? La riparo domani.', de: 'Das Fahrrad? Ich repariere es morgen.' }, { it: 'Scrivo a Marco → Gli scrivo.', de: 'Ich schreibe Marco → Ich schreibe ihm.' }, { it: 'Ti aspetto al porto.', de: 'Ich warte am Hafen auf dich.' }],
      tip: { de: "Im passato prossimo passt sich das Partizip an lo/la/li/le an: La catena? L'ho riparata. Achtung: aspettare, ascoltare, cercare haben ein direktes Objekt (ti aspetto = ich warte auf dich)." }
    },
    futuro: {
      title: { it: 'Il futuro semplice', de: 'Das Futur' },
      intro: { de: 'Das Futur drückt Pläne, Vorhersagen und Vermutungen aus. Bei -are wird das a zu e: guidare → guiderò.' },
      table: [['', 'guidare', 'prendere', 'essere', 'andare'], ['io', 'guiderò', 'prenderò', 'sarò', 'andrò'], ['tu', 'guiderai', 'prenderai', 'sarai', 'andrai'], ['lui/lei', 'guiderà', 'prenderà', 'sarà', 'andrà'], ['noi', 'guideremo', 'prenderemo', 'saremo', 'andremo'], ['voi', 'guiderete', 'prenderete', 'sarete', 'andrete'], ['loro', 'guideranno', 'prenderanno', 'saranno', 'andranno']],
      examples: [{ it: 'Domani andrò a Gozo.', de: 'Morgen werde ich nach Gozo fahren.' }, { it: 'Quando avrò i soldi, comprerò un motore nuovo.', de: 'Wenn ich das Geld habe, kaufe ich einen neuen Motor.' }, { it: 'Dov’è la nonna? Sarà al mercato.', de: 'Wo ist Oma? Sie wird wohl auf dem Markt sein.' }],
      tip: { de: 'Unregelmäßig: avere → avrò, fare → farò, venire → verrò, volere → vorrò, potere → potrò. Für nahe Pläne reicht oft das Präsens: Domani vado a Gozo.' }
    },
    condizionale: {
      title: { it: 'Il condizionale', de: 'Der Konditional' },
      intro: { de: 'Mit dem Konditional bist du höflich (vorrei …), gibst Ratschläge (dovresti …) und sprichst über Wünsche.' },
      table: [['', 'guidare', 'volere', 'potere', 'dovere'], ['io', 'guiderei', 'vorrei', 'potrei', 'dovrei'], ['tu', 'guideresti', 'vorresti', 'potresti', 'dovresti'], ['lui/lei', 'guiderebbe', 'vorrebbe', 'potrebbe', 'dovrebbe'], ['noi', 'guideremmo', 'vorremmo', 'potremmo', 'dovremmo'], ['voi', 'guidereste', 'vorreste', 'potreste', 'dovreste'], ['loro', 'guiderebbero', 'vorrebbero', 'potrebbero', 'dovrebbero']],
      examples: [{ it: 'Vorrei un caffè, per favore.', de: 'Ich hätte gern einen Kaffee, bitte.' }, { it: 'Potresti aiutarmi con la catena?', de: 'Könntest du mir mit der Kette helfen?' }, { it: 'Al posto tuo comprerei una leva del freno nuova.', de: 'An deiner Stelle würde ich einen neuen Bremshebel kaufen.' }],
      tip: { de: 'Gleicher Stamm wie das Futur: guider-ò → guider-ei, sar-ò → sar-ei. Achtung: noi -emmo (Konditional) ≠ -emo (Futur).' }
    },
    imperativo: {
      title: { it: "L'imperativo", de: 'Der Imperativ' },
      intro: { de: 'Mit dem Imperativ gibst du Befehle und Tipps – im Spiel hörst du ihn ständig: Frena! Salta! Attento!' },
      table: [['', 'frenare', 'prendere', 'sentire'], ['tu', 'frena!', 'prendi!', 'senti!'], ['noi', 'freniamo!', 'prendiamo!', 'sentiamo!'], ['voi', 'frenate!', 'prendete!', 'sentite!'], ['Lei', 'freni!', 'prenda!', 'senta!'], ['tu (non)', 'non frenare!', 'non prendere!', 'non sentire!']],
      examples: [{ it: 'Frena prima della curva!', de: 'Brems vor der Kurve!' }, { it: 'Ragazzi, salite in sella!', de: 'Leute, rauf auf den Sattel!' }, { it: 'Non lasciare il manubrio!', de: 'Lass den Lenker nicht los!' }],
      tip: { de: "Verneinung bei tu = non + Infinitiv (non correre!). Kurzformen: va'/vai, fa'/fai, da'/dai, di', sta'/stai. Pronomen hängen sich an: Fermati! Dimmi!" }
    },
    comparativi: {
      title: { it: 'I comparativi', de: 'Vergleiche' },
      intro: { de: 'più … di (mehr … als), meno … di (weniger … als), (così) … come (so … wie). Werden zwei Verben oder Adjektive verglichen, steht che.' },
      table: [['', 'esempio', 'Deutsch'], ['più … di', 'La moto è più veloce della bici.', 'Das Motorrad ist schneller als das Fahrrad.'], ['meno … di', 'Gozo è meno grande di Malta.', 'Gozo ist kleiner als Malta.'], ['(così) … come', 'Sei forte come un leone.', 'Du bist so stark wie ein Löwe.'], ['più … che', 'È più facile pedalare che spingere.', 'Treten ist leichter als Schieben.'], ['-issimo', 'velocissimo, bellissima', 'sehr schnell, wunderschön']],
      examples: [{ it: 'Questo motore è migliore di quello vecchio.', de: 'Dieser Motor ist besser als der alte.' }, { it: 'Mdina è la città più tranquilla di Malta.', de: 'Mdina ist die ruhigste Stadt Maltas.' }, { it: 'Il caffè qui è buonissimo!', de: 'Der Kaffee hier ist super!' }],
      tip: { de: 'Unregelmäßig: buono → migliore, cattivo → peggiore, bene → meglio, male → peggio. Superlativ: il/la più … di (der/die …-ste).' }
    },
    congiuntivo: {
      title: { it: 'Il congiuntivo presente', de: 'Der Konjunktiv (B1)' },
      intro: { de: 'Der congiuntivo steht nach Meinung, Hoffnung, Wunsch, Zweifel und Gefühl: penso che, credo che, spero che, voglio che, è importante che …' },
      table: [['', 'guidare', 'prendere', 'essere', 'avere'], ['che io', 'guidi', 'prenda', 'sia', 'abbia'], ['che tu', 'guidi', 'prenda', 'sia', 'abbia'], ['che lui/lei', 'guidi', 'prenda', 'sia', 'abbia'], ['che noi', 'guidiamo', 'prendiamo', 'siamo', 'abbiamo'], ['che voi', 'guidiate', 'prendiate', 'siate', 'abbiate'], ['che loro', 'guidino', 'prendano', 'siano', 'abbiano']],
      examples: [{ it: 'Penso che la nonna abbia ragione.', de: 'Ich glaube, Oma hat recht.' }, { it: 'Spero che il traghetto parta in orario.', de: 'Ich hoffe, die Fähre fährt pünktlich ab.' }, { it: 'È importante che tu metta il casco.', de: 'Es ist wichtig, dass du den Helm aufsetzt.' }],
      tip: { de: "io, tu, lui haben dieselbe Form – darum oft mit Pronomen: che io sia, che tu sia. Nach „so che“ (ich weiß, dass) und „è vero che“ steht KEIN congiuntivo." }
    }
  };

  // ================================================================================== public API
  // ================================================================================== Fruttivendolo helpers
  // difficulty tier of a fruit word (RB.data.fruitTier: 1 everyday, 2 less common, 3 exotic + Maltese), 0 = not a fruit
  function fruitTier(id) {
    var ft = RB.data && RB.data.fruitTier, k = rawId(id);
    if (!ft || typeof ft !== 'object') return 0;
    if (k.indexOf('w_') !== 0 && ft['w_' + k]) k = 'w_' + k;
    var t = ft[k] | 0;
    return t >= 1 && t <= 3 ? t : 0;
  }
  function fruitPool() {
    var idx = wordsIdx(), out = (idx.byTopic.frutta || []).slice(), ft = RB.data && RB.data.fruitTier;
    if (ft && typeof ft === 'object') for (var k in ft) {
      if (!Object.prototype.hasOwnProperty.call(ft, k)) continue;
      var w = idx.byId[k];
      if (w && w.topic !== 'frutta') out.push(w);
    }
    return out;
  }
  // a valid question about one given word (null if the word is unknown or has no text in this learning direction)
  function wordQuestion(id, kind) {
    var w = wordsIdx().byId[rawId(id)];
    if (!w) return null;
    var q = null;
    for (var tries = 0; tries < 4 && !q; tries++) {
      q = vocabQuestion(w, tries === 0 ? (kind || null) : null);
      if (q && !validQuestion(q)) q = null;
    }
    if (!q) return null;
    remember(q.itemId);
    var ft = fruitTier(w.id);
    if (ft) q.fruitTier = ft;
    return q;
  }

  RB.italian = {
    topics: TOPICS,
    vocabTopics: VOCAB_TOPICS.slice(),
    autoTopics: AUTO_TOPICS.slice(),         // vocab topics the game may pick by itself (no "manual" frutta)
    grammarTopics: GRAMMAR_TOPICS.slice(),
    nextQuestion: nextQuestion, warm: warm,
    lessonPack: lessonPack,
    answer: answer,
    grade: grade,
    practice: practice,
    crateWord: crateWord,
    review: review,
    lesson: lesson,
    briefing: briefing,
    stats: stats,
    phrase: phrase,
    hasPhrase: hasPhrase,
    phraseKinds: PHRASE_KINDS.slice(),
    speak: speak,
    stopSpeak: stopSpeak, pauseSpeak: pauseSpeak,
    canSpeak: canListen,
    PRIO: PRIO,
    holdSpeech: holdSpeech,
    isSpeaking: speaking,
    speechState: function () { var a = synthState.active; return { hold: synthState.hold, active: a && !a.done ? { prio: a.prio, lang: a.lang, text: a.text, started: a.started } : null }; },
    // learning direction (settings.learn) and the it/de display pair helper
    learn: learnLang,
    helpLang: helpLang,
    setLearn: function (lang) {
      lang = (lang === 'de' || lang === 'es') ? lang : 'it';
      if (!RB.save || typeof RB.save !== 'object') RB.save = {};
      if (!RB.save.settings || typeof RB.save.settings !== 'object') RB.save.settings = {};
      var changed = RB.save.settings.learn !== lang;
      RB.save.settings.learn = lang;
      RB.save.settings.learnChosen = true;
      if (changed) { recent = []; streak = 0; stopSpeak(); }
      try { if (RB.bus && RB.bus.emit) RB.bus.emit('learn', { lang: lang }); } catch (e) { }
      return lang;
    },
    pair: pair,
    srsKey: sk,
    langTag: function (l) { return LANG_TAG[langOf(l)]; },
    langs: ['it', 'de', 'es'],
    kinds: ALL_KINDS.slice(),
    validQuestion: validQuestion,
    word: function (id) { return wordsIdx().byId[rawId(id)] || null; },
    // (words('frutta') = the Fruttivendolo's whole pool: the frutta topic + the fruit of other topics that have a tier)
    words: function (topic) { var idx = wordsIdx(); return topic ? (topic === 'frutta' ? fruitPool() : (idx.byTopic[topic] || []).slice()) : idx.list.slice(); },
    // a question about exactly this word (Fruttivendolo); answer it with RB.italian.answer(q, ok) like any other
    wordQuestion: wordQuestion,
    fruitTier: fruitTier,
    grammarItems: function (topic) { var idx = gIdx(); return topic ? (idx.byTopic[topic] || []).slice() : idx.list.slice(); },
    hasGrammarDe: function () { return grammarDeIdx().list.length > 0; },
    hasGrammarEs: function () { return grammarEsIdx().list.length > 0; },
    srsEntry: function (id) { return getEntry(id); },
    isB1Unlocked: function (topic) {
      var l = (TOPICS[topic] && TOPICS[topic].kind === 'grammar') ? grammarList(topic) : wordsIdx().byTopic[topic];
      return !!l && a2Mastery(l) >= B1_GATE;
    },
    _voice: function (lang) { return lang ? synthState.voiceBy[langOf(lang)] : synthState.voice; },
    _pickVoice: pickVoice,
    _resetSession: function () { recent = []; streak = 0; packReview = { key: null, used: false }; }
  };

  // browser-only setup (guarded so the file stays node-loadable)
  if (typeof document !== 'undefined') {
    try { hookVoices(); } catch (e) { }
    try { installUnlock(); } catch (e) { }
  }
})();
