/* ui.js — DOM overlay: all menu screens, HUD, touch controls, quiz, toasts, modal, fatal.
   v2 "Massif": chapter map + Officina trip, vetrina/officina garage (buy, upgrade, repair), trick/combo popups,
   boss bar + intro card, wind, wear, jackfruit & stew, robbed overlay. Other modules are read defensively. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  var HAS_DOM = (typeof document !== 'undefined');

  // =================================================================== helpers
  function esc(s) {
    if (RB.util && RB.util.esc) return RB.util.esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function fmtTime(t) {
    if (RB.util && RB.util.fmtTime) return RB.util.fmtTime(t);
    if (t == null || !isFinite(t)) return '–';
    var m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }
  function S() { return (RB.save && RB.save.settings) || {}; }
  function persist() { try { if (RB.store && RB.store.save) RB.store.save(); } catch (e) { /* ignore */ } }
  function sfx(n) { try { if (RB.audio && RB.audio.sfx) RB.audio.sfx(n); } catch (e) { /* ignore */ } }
  function buzz(ms) { try { if (S().haptics && root.navigator && root.navigator.vibrate) root.navigator.vibrate(ms); } catch (e) { /* ignore */ } }
  function txt(o, k) { if (!o) return ''; if (typeof o === 'string') return k === 'de' ? '' : o; return o[k || 'it'] || ''; }
  function log(e) { if (root.console && root.console.error) root.console.error(e); }

  // speak text. force=true: explicit user tap on a speaker button (works even if auto-read is off).
  // o = {lang:'it'|'de', rate, prio (1 low … 3 high), onstart, onend, onfail}. Speech priorities (see
  // italian.js): automatic toasts are low and never cut a quiz/listening utterance.
  var PRIO_LOW = 1, PRIO_NORMAL = 2, PRIO_HIGH = 3;
  function speak(text, force, o) {
    o = o || {};
    if (!text || !RB.italian || !RB.italian.speak) return false;
    var s = S();
    if (!force && s.tts === false) return false;
    var old = s.tts, r = false;
    if (force) s.tts = true;
    try {
      r = RB.italian.speak(String(text), o.rate, { lang: langCode(o.lang), prio: o.prio != null ? o.prio : (force ? PRIO_HIGH : PRIO_NORMAL),
        onstart: o.onstart, onend: o.onend, onfail: o.onfail, failMs: o.failMs });
    } catch (e) { log(e); }
    if (force) s.tts = old;
    return r !== false;
  }
  // learning direction: 'it' (learn Italian, German help) | 'de' (learn German, Italian help)
  // | 'es' (learn Spanish, German help)
  function learn() { try { return (RB.italian && RB.italian.learn) ? RB.italian.learn() : 'it'; } catch (e) { return 'it'; } }
  function langCode(l) { return (l === 'de' || l === 'es') ? l : 'it'; }
  // display pair: {main, help, mainLang, helpLang} — every it/de(/es) pair of learning content goes through it.
  // P(obj) keeps an optional obj.es (Spanish mode); P(it, de, es) for loose strings.
  function P(it, deTxt, esTxt) {
    if (it && typeof it === 'object') { if (RB.italian && RB.italian.pair) return RB.italian.pair(it); esTxt = it.es; deTxt = it.de; it = it.it; }
    if (RB.italian && RB.italian.pair) return RB.italian.pair(it, deTxt, esTxt == null ? null : esTxt);
    return { main: it || deTxt || '', help: it ? (deTxt || '') : '', mainLang: it ? 'it' : 'de', helpLang: it ? 'de' : 'it' };
  }
  function PL(it, deTxt, esTxt) { return P(it, deTxt, esTxt).main; }
  function PH(it, deTxt, esTxt) { return P(it, deTxt, esTxt).help; }
  function srsOf(id) { try { return RB.italian && RB.italian.srsEntry ? RB.italian.srsEntry(id) : ((RB.save && RB.save.srs) || {})[id]; } catch (e) { return null; } }

  // German line (respects settings via CSS class on #ui). extra 'always' → never hidden.
  function de(text, cls) {
    if (!text) return '';
    return '<span class="de' + (cls ? ' ' + cls : '') + '">' + esc(text) + '</span>';
  }
  function ico(name, cls) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"></use></svg>';
  }
  function sayBtn(text, cls, lang, rate) {
    if (!text) return '';
    return '<button class="say' + (cls ? ' ' + cls : '') + '" data-act="say" data-quiet="1" data-say="' + esc(text) + '" data-lang="' + langCode(lang) + '"' +
      (rate ? ' data-rate="' + rate + '"' : '') + ' aria-label="Ascolta">🔊</button>';
  }
  // speaker for the main (target-language) side of an it/de pair; sayPair(obj, cls) keeps obj.es
  function sayPair(it, deTxt, cls) { if (it && typeof it === 'object') { cls = deTxt; deTxt = null; } var p = P(it, deTxt); return sayBtn(p.main, cls, p.mainLang); }
  // "<b>main</b><span class=de>help</span>" of an it/de pair; pairHTML(obj, mainTag, helpCls) keeps obj.es
  function pairHTML(it, deTxt, mainTag, helpCls) {
    if (it && typeof it === 'object') { helpCls = mainTag; mainTag = deTxt; deTxt = null; }
    var p = P(it, deTxt), t = mainTag || 'b';
    return '<' + t + '>' + esc(p.main) + '</' + t + '>' + de(p.help, helpCls);
  }
  // Phase A: the balance can be negative (debt, min −10 000): shown in red with a real minus sign
  function scrapBal() { var v = +(RB.save && RB.save.scrap); return isFinite(v) ? Math.floor(v) : 0; }
  function fmtScrap(n) { n = +n; n = isFinite(n) ? Math.floor(n) : 0; return n < 0 ? '\u2212' + Math.abs(n) : String(n); }
  function scrapSpan(n) { n = +n || 0; return '<span class="scrap-val' + (n < 0 ? ' neg' : '') + '">' + fmtScrap(n) + '</span>'; }
  function setScrapEl(el, n) {
    if (!el) return;
    el.textContent = fmtScrap(n);
    var c = el.parentNode && el.parentNode.classList && el.parentNode.classList.contains('scrap-chip') ? el.parentNode : el;
    if (c.classList) c.classList.toggle('neg', (+n || 0) < 0);
  }
  function scrapChip(extra) {
    var n = scrapBal();
    return '<div class="chip scrap-chip' + (n < 0 ? ' neg' : '') + (extra ? ' ' + extra : '') + '" title="Rottami">' + ico('gear') + '<b>' + esc(fmtScrap(n)) + '</b></div>';
  }
  function starsHTML(n, max, cls) {
    var h = '<span class="stars' + (cls ? ' ' + cls : '') + '">';
    for (var i = 0; i < (max || 3); i++) h += ico('star', i < n ? 'on' : 'off');
    return h + '</span>';
  }

  // ------------------------------------------------------------------ data accessors (defensive)
  function levelList() { return (RB.levels && RB.levels.list) || []; }
  function levelById(id) {
    try { if (RB.levels && RB.levels.get) { var l = RB.levels.get(id); if (l) return l; } } catch (e) { /* ignore */ }
    var list = levelList().concat(world2List(), world3List());     // RB.levels.get may not know the newer worlds yet
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }
  function levelIndex(id) {
    var list = levelList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return i;
    return -1;
  }
  // v12 "Malta di Sotto": world 2 (15 levels under the island) opens with the Gran Corsaro beaten
  function world2List() { return (RB.levels && RB.levels.world2) || []; }
  function world2Open() { try { return !!(RB.game && RB.game.world2Unlocked && RB.game.world2Unlocked()) && world2List().length > 0; } catch (e) { return false; } }
  function w2Save() { var w = RB.save && RB.save.world2; if (!w || typeof w !== 'object') { w = { flipSeen: false, view: 'sopra' }; if (RB.save) RB.save.world2 = w; } return w; }
  // world 3 "Malta nel Cielo": opens when La Regina della Ruggine (ruggine_madre) is done; a third map view 'cielo'
  function world3List() { return (RB.levels && RB.levels.world3) || []; }
  function world3Open() { try { return !!(RB.game && RB.game.world3Unlocked && RB.game.world3Unlocked()) && world3List().length > 0; } catch (e) { return false; } }
  function w3Save() { var w = RB.save && RB.save.world3; if (!w || typeof w !== 'object') { w = { riseSeen: false }; if (RB.save) RB.save.world3 = w; } return w; }
  function mapView() {
    var v = w2Save().view;
    if (v === 'cielo' && world3Open()) return 'cielo';
    return world2Open() && v === 'sotto' ? 'sotto' : 'sopra';
  }
  function viewList() { var v = mapView(); return v === 'cielo' ? world3List() : (v === 'sotto' ? world2List() : levelList()); }
  function worldOfView(v) { return v === 'cielo' ? 3 : (v === 'sotto' ? 2 : 1); }
  // the ordered list (world 1 or world 2) a level belongs to, and its index in it
  function seqOf(id) {
    var lists = [levelList(), world2List(), world3List()];
    for (var k = 0; k < lists.length; k++) for (var i = 0; i < lists[k].length; i++) if (lists[k][i].id === id) return { list: lists[k], i: i, world: k + 1 };
    return { list: [], i: -1, world: 0 };
  }
  function isUnlocked(id) {
    try { return !!RB.game.isUnlocked(id); } catch (e) { return levelIndex(id) === 0; }
  }
  function levelSave(id) {
    var l = RB.save && RB.save.levels && RB.save.levels[id];
    return l || { done: false, stars: 0, best: null };
  }
  function totalStars() {
    var n = 0; levelList().forEach(function (l) { n += levelSave(l.id).stars || 0; }); return n;
  }
  function doneCount() {
    var n = 0; levelList().forEach(function (l) { if (levelSave(l.id).done) n++; }); return n;
  }
  function nextOpenLevel(world) {
    var list = world === 3 ? world3List() : (world === 2 ? world2List() : levelList());
    for (var i = 0; i < list.length; i++) if (!levelSave(list[i].id).done && isUnlocked(list[i].id)) return list[i];
    if (!world && world2Open()) { var n2 = nextOpenLevel(2); if (n2) return n2; }
    if (!world && world3Open()) return nextOpenLevel(3);
    return null;
  }
  function levelName(def) { return def ? (txt(def.name, 'it') || def.place || def.id) : ''; }
  // Phase A: locked content stays a mystery ("???": no name, place, picture or description)
  var MYSTERY = '???';
  function levelKnown(def) { if (!def) return false; try { return isUnlocked(def.id) || !!levelSave(def.id).done; } catch (e) { return true; } }
  function shownName(def) { return levelKnown(def) ? levelName(def) : MYSTERY; }

  function topicInfo(id) {
    var t = RB.italian && RB.italian.topics && RB.italian.topics[id];
    if (t) return t;
    return TOPIC_FALLBACK[id] || { it: id || '', de: '' };
  }
  var TOPIC_FALLBACK = {
    saluti: { it: 'Saluti', de: 'Begrüßung' }, direzioni: { it: 'Direzioni', de: 'Wegbeschreibung' },
    veicolo: { it: 'Il veicolo', de: 'Fahrzeug' }, cibo: { it: 'Il cibo', de: 'Essen' },
    mare: { it: 'Il mare', de: 'Meer' }, citta: { it: 'La città', de: 'Stadt' },
    tempo: { it: 'Il tempo', de: 'Zeit & Wetter' }, storia: { it: 'La storia', de: 'Geschichte' },
    viaggio: { it: 'Il viaggio', de: 'Reisen' }, emozioni: { it: 'Le emozioni', de: 'Gefühle' },
    azione: { it: 'Azione', de: 'Bewegung' }, numeri: { it: 'I numeri', de: 'Zahlen' },
    articoli: { it: 'Gli articoli', de: 'Artikel' }, presente: { it: 'Il presente', de: 'Präsens' },
    passato_prossimo: { it: 'Il passato prossimo', de: 'Perfekt' }, imperfetto: { it: "L'imperfetto", de: 'Imperfekt' },
    preposizioni: { it: 'Le preposizioni', de: 'Präpositionen' }, riflessivi: { it: 'I verbi riflessivi', de: 'Reflexive Verben' },
    pronomi: { it: 'I pronomi', de: 'Pronomen' }, futuro: { it: 'Il futuro', de: 'Futur' },
    condizionale: { it: 'Il condizionale', de: 'Konditional' }, imperativo: { it: "L'imperativo", de: 'Imperativ' },
    comparativi: { it: 'I comparativi', de: 'Vergleiche' }, congiuntivo: { it: 'Il congiuntivo', de: 'Konjunktiv' }
  };

  var wordIndex = null, wordIndexLen = -1;
  function wordById(id) {
    var words = (RB.data && RB.data.words) || [];
    if (!wordIndex || wordIndexLen !== words.length) {
      wordIndex = {}; wordIndexLen = words.length;
      for (var i = 0; i < words.length; i++) wordIndex[words[i].id] = words[i];
    }
    return wordIndex[id] || null;
  }

  function slotsList() { return (RB.parts && RB.parts.slots) || ['frame', 'motor', 'energy', 'tires', 'brakes', 'suspension', 'armor', 'extra']; }
  var SLOT_FALLBACK = {
    frame: { it: 'Telaio', de: 'Rahmen' }, motor: { it: 'Motore', de: 'Motor' }, energy: { it: 'Energia', de: 'Energie' },
    tires: { it: 'Gomme', de: 'Reifen' }, brakes: { it: 'Freni', de: 'Bremsen' }, suspension: { it: 'Sospensioni', de: 'Federung' },
    armor: { it: 'Corazza', de: 'Panzerung' }, weapon: { it: 'Arma', de: 'Waffe' }, extra: { it: 'Extra', de: 'Extra' }
  };
  var SLOT_ICON = { frame: 'frame', motor: 'motor', energy: 'battery', tires: 'tire', brakes: 'disc', suspension: 'spring', armor: 'shield', weapon: 'target', extra: 'bolt' };
  function slotName(slot) {
    var si = RB.parts && RB.parts.slotInfo && RB.parts.slotInfo[slot];
    return (si && si.name) || SLOT_FALLBACK[slot] || { it: slot, de: '' };
  }
  function partById(id) {
    try { if (RB.parts && RB.parts.get) return RB.parts.get(id) || null; } catch (e) { /* ignore */ }
    return null;
  }
  function partsInSlot(slot) {
    var l = [];
    try {
      if (RB.parts && RB.parts.bySlot) l = RB.parts.bySlot(slot) || [];
      else if (RB.parts && RB.parts.list) l = RB.parts.list.filter(function (p) { return p.slot === slot; });
    } catch (e) { l = []; }
    // v13: cheapest first (the price ladder is the quality ladder: pricier is always better)
    return l.slice().sort(function (a, b) { return ((a.price || 0) - (b.price || 0)) || ((a.tier || 0) - (b.tier || 0)); });
  }
  function isOwned(id) { return !!(RB.save && RB.save.owned && RB.save.owned.indexOf(id) >= 0); }
  function bossBeaten(type) { return !!(type && RB.save && RB.save.bosses && RB.save.bosses[type]); }
  function partUnlocked(p) {
    if (!p) return true;
    try { if (RB.parts && typeof RB.parts.isUnlocked === 'function') return !!RB.parts.isUnlocked(p); } catch (e) { /* fall through */ }
    if (p.unlockBoss && !bossBeaten(p.unlockBoss)) return false;
    if (!p.unlockLevel) return true;
    return !!levelSave(p.unlockLevel).done;
  }
  function loadout() { return (RB.save && RB.save.loadout) || {}; }
  function copyLoadout(lo) { var o = {}; for (var k in lo) if (Object.prototype.hasOwnProperty.call(lo, k)) o[k] = lo[k]; return o; }
  function computeStats(lo, opts) {
    try {
      if (!RB.parts || !RB.parts.computeStats) return null;
      return opts ? RB.parts.computeStats(lo, opts) : RB.parts.computeStats(lo);
    } catch (e) { log(e); return null; }
  }
  function rating(st) { try { return (st && RB.parts && RB.parts.rating) ? RB.parts.rating(st) : null; } catch (e) { return null; } }
  function compatWarnings(lo) {
    if (!RB.parts || typeof RB.parts.compat !== 'function') return [];
    var r; try { r = RB.parts.compat(lo); } catch (e) { return []; }
    var out = [];
    (function norm(x) {
      if (!x || x === true) return;
      if (typeof x === 'string') { out.push({ it: x, de: '' }); return; }
      if (Array.isArray(x)) { x.forEach(norm); return; }
      if (typeof x === 'object') {
        if (x.ok === true) return;
        if (x.warnings) { norm(x.warnings); return; }
        if (x.it || x.de) { out.push({ it: x.it || '', de: x.de || '' }); return; }
        if (x.msg || x.text || x.message) { norm(x.msg || x.text || x.message); return; }
      }
    })(r);
    return out;
  }

  // ------------------------------------------------------------------ v2 accessors (defensive: other modules may be older)
  function num(v, d) { v = +v; return isFinite(v) ? v : (d || 0); }
  function scrapNow() { return Math.max(0, Math.floor(num(RB.save && RB.save.scrap))); }
  // stew capacity of the equipped bike (5, more with Nonna's pot) -- core owns the rule
  function stewMax() {
    try { if (RB.game && typeof RB.game.maxStew === 'function') { var n = RB.game.maxStew(); if (n > 0) return n; } } catch (e) { /* fall through */ }
    try { var st = RB.parts.computeStats(RB.save.loadout); if (st && st.stewMax > 0) return st.stewMax; } catch (e2) { /* fall through */ }
    return 5;
  }
  function inv() {
    var i = (RB.save && RB.save.inventory) || {};
    return { jackfruit: Math.max(0, Math.floor(num(i.jackfruit))), stew: Math.max(0, Math.floor(num(i.stew))) };
  }
  function wearOf(w) {
    w = w || (RB.save && RB.save.wear) || {};
    return { motor: clamp(num(w.motor), 0, 1), wheels: clamp(num(w.wheels), 0, 1), frame: clamp(num(w.frame), 0, 1) };
  }
  function wearMax(w) { return Math.max(w.motor, w.wheels, w.frame); }
  function wearLevel(v) { return v < 0.25 ? 0 : (v < 0.5 ? 1 : (v < 0.75 ? 2 : 3)); }
  function hasTrips() { return !!(RB.game && typeof RB.game.startTrip === 'function'); }
  // The shop is open only at the Officina. With an older core that has no trip yet it stays open everywhere.
  function atOfficina() { return !!(RB.save && RB.save.atOfficina) || !hasTrips(); }
  var ZONES = ['motor', 'wheels', 'frame'];
  var ZONE = {
    motor: { it: 'Motore', de: 'Motor', ico: 'motor', fx: 'Potenza', fxDe: 'Leistung', k: 0.5 },
    wheels: { it: 'Ruote', de: 'Räder', ico: 'tire', fx: 'Aderenza', fxDe: 'Grip', k: 0.3 },
    frame: { it: 'Telaio', de: 'Rahmen', ico: 'frame', fx: 'Integrità', fxDe: 'Stabilität', k: 0.35 }
  };
  var WEAR_WORD = [{ it: 'Come nuovo', de: 'Wie neu' }, { it: 'Usato', de: 'Gebraucht' }, { it: 'Rovinato', de: 'Angeschlagen' }, { it: 'Rottame!', de: 'Schrott!' }];
  var OFFICINA_FALLBACK = { name: { it: "L'Officina di Ġużè", de: 'Ġużès Werkstatt' }, place: 'Żebbuġ', mapPos: { x: 70, y: 70 } };
  function officinaInfo() {
    var o = RB.levels && RB.levels.officina;
    if (!o) return OFFICINA_FALLBACK;
    return { name: o.name || OFFICINA_FALLBACK.name, place: o.place || OFFICINA_FALLBACK.place, mapPos: o.mapPos || OFFICINA_FALLBACK.mapPos };
  }
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
  var CHAPTER_NAMES = [{ it: 'Malta del Nord', de: 'Maltas Norden' }, { it: 'Il Sud Bruciato', de: 'Der verbrannte Süden' }, { it: 'Gozo e il Grande Assedio', de: 'Gozo und die Große Belagerung' }];
  // → [{id, name:{it,de}, levels:[LevelDef]}], every level of RB.levels.list exactly once
  function chapterList(view) {
    if ((view || mapView()) === 'cielo') {                // world 3: chapters VII–IX in the sky
      return ((RB.levels && RB.levels.chapters3) || []).map(function (c, ci) {
        return { id: c.id, name: c.name || { it: 'Capitolo ' + ROMAN[6 + ci], de: 'Kapitel ' + ROMAN[6 + ci] }, world: 3,
          levels: (c.levels || []).map(function (id) { return levelById(id); }).filter(Boolean) };
      }).filter(function (c) { return c.levels.length; });
    }
    if ((view || mapView()) === 'sotto') {                // world 2: its own three chapters (IV–VI)
      return ((RB.levels && RB.levels.chapters2) || []).map(function (c, ci) {
        return { id: c.id, name: c.name || { it: 'Capitolo ' + ROMAN[3 + ci], de: 'Kapitel ' + ROMAN[3 + ci] }, world: 2,
          levels: (c.levels || []).map(function (id) { return levelById(id); }).filter(Boolean) };
      }).filter(function (c) { return c.levels.length; });
    }
    var list = levelList(), out = [], used = {}, i;
    var src = RB.levels && RB.levels.chapters;
    if (Array.isArray(src) && src.length) {
      src.forEach(function (c, ci) {
        var defs = [];
        ((c && c.levels) || []).forEach(function (id) {
          var d = levelById(typeof id === 'string' ? id : (id && id.id));
          if (d && !used[d.id]) { used[d.id] = 1; defs.push(d); }
        });
        out.push({ id: (c && c.id) || ('c' + ci), name: (c && c.name) || CHAPTER_NAMES[ci] || { it: 'Capitolo ' + (ROMAN[ci] || ci + 1), de: 'Kapitel ' + (ROMAN[ci] || ci + 1) }, levels: defs });
      });
      var rest = list.filter(function (l) { return !used[l.id]; });
      if (rest.length && out.length) out[out.length - 1].levels = out[out.length - 1].levels.concat(rest);
      out = out.filter(function (c) { return c.levels.length; });
      if (out.length) return out;
    }
    out = [];
    if (list.length <= 15) return [{ id: 'c0', name: { it: 'Malta', de: 'Malta' }, levels: list.slice() }];
    var per = Math.ceil(list.length / 3);
    for (i = 0; i < list.length; i += per) {
      var ci2 = out.length;
      out.push({ id: 'c' + ci2, name: CHAPTER_NAMES[ci2] || { it: 'Capitolo ' + (ROMAN[ci2] || ci2 + 1), de: 'Kapitel ' + (ROMAN[ci2] || ci2 + 1) }, levels: list.slice(i, i + per) });
    }
    return out;
  }
  function chapterIndexOf(chs, levelId) {
    for (var i = 0; i < chs.length; i++) for (var k = 0; k < chs[i].levels.length; k++) if (chs[i].levels[k].id === levelId) return i;
    return -1;
  }
  var BOSS_BIG = { boss_rottame: 1, boss_tempesta: 1, boss_corsaro: 1, boss_treno: 1, boss_regina: 1, boss_gladiatori: 1, boss_ammiraglio: 1 };
  var BOSS_FALLBACK = {
    boss_pescatore: { name: { it: 'Il Pescatore Pazzo', de: 'Der verrückte Fischer' }, taunt: { it: 'Oggi pesco una bicicletta!', de: 'Heute angle ich mir ein Fahrrad!' } },
    boss_rottame: { name: { it: 'Il Re dei Rottami', de: 'Der Schrottkönig' }, taunt: { it: 'Tutto il ferro di Malta è mio!', de: 'Alles Eisen auf Malta gehört mir!' } },
    boss_cavaliere: { name: { it: 'Il Cavaliere Nero', de: 'Der Schwarze Ritter' }, taunt: { it: 'In guardia, piccolo ciclista!', de: 'En garde, kleiner Radfahrer!' } },
    boss_tempesta: { name: { it: 'La Strega della Tempesta', de: 'Die Sturmhexe' }, taunt: { it: 'Il vento obbedisce solo a me!', de: 'Der Wind gehorcht nur mir!' } },
    boss_gigante: { name: { it: 'Il Gigante di Ġgantija', de: 'Der Riese von Ġgantija' }, taunt: { it: 'Chi osa svegliare il gigante?', de: 'Wer wagt es, den Riesen zu wecken?' } },
    boss_corsaro: { name: { it: 'Il Gran Corsaro', de: 'Der Große Korsar' }, taunt: { it: 'Nessuno attraversa la mia isola!', de: 'Niemand durchquert meine Insel!' } },
    boss_treno: { name: { it: 'Il Treno Fantasma', de: 'Der Geisterzug' }, taunt: { it: 'Biglietto, prego!', de: 'Fahrkarte, bitte!' } },
    boss_elefante: { name: { it: 'L\'Elefante di Ferro di Għar Dalam', de: 'Der Eiserne Elefant von Għar Dalam' }, taunt: { it: 'La grotta trema quando cammino!', de: 'Die Höhle bebt, wenn ich gehe!' } },
    boss_regina: { name: { it: 'La Regina della Ruggine', de: 'Die Königin des Rosts' }, taunt: { it: 'Tutto il ferro torna a me.', de: 'Alles Eisen kehrt zu mir zurück.' } },
    boss_gabbiere: { name: { it: 'Il Gabbiere dell\'Arca', de: 'Der Ausguck der Arche', es: 'El Vigía del Arca' }, taunt: { it: 'Dalla mia coffa vedo tutto il cielo!', de: 'Von meinem Ausguck sehe ich den ganzen Himmel!', es: '¡Desde mi cofa veo todo el cielo!' } },
    boss_gladiatori: { name: { it: 'Fede, Speranza e Carità', de: 'Glaube, Hoffnung und Liebe', es: 'Fe, Esperanza y Caridad' }, taunt: { it: 'Un tempo difendevamo quest\'isola…', de: 'Einst haben wir diese Insel verteidigt …', es: 'Antes defendíamos esta isla…' } },
    boss_ammiraglio: { name: { it: 'L\'Ammiraglio dell\'Arca', de: 'Der Admiral der Arche', es: 'El Almirante del Arca' }, taunt: { it: 'Benvenuto a bordo della mia Arca!', de: 'Willkommen an Bord meiner Arche!', es: '¡Bienvenido a bordo de mi Arca!' } }
  };
  // name/taunt of a boss type; a live boss object from the enemy manager wins over static tables
  function bossInfo(type, live) {
    var fb = BOSS_FALLBACK[type] || { name: { it: 'Il Boss', de: 'Der Boss' }, taunt: null };
    var info = null, en = RB.enemies;
    try {
      if (en) {
        var tabs = [en.info, en.bosses, en.defs, en.types];
        for (var i = 0; i < tabs.length && !info; i++) {
          var t = tabs[i];
          if (typeof t === 'function') info = t(type) || null;
          else if (t && typeof t === 'object' && !Array.isArray(t) && t[type]) info = t[type];
        }
      }
    } catch (e) { info = null; }
    var name = (live && live.name) || (info && info.name) || fb.name;
    var taunt = (live && live.taunt) || (info && info.taunt) || fb.taunt;
    if (Array.isArray(taunt)) taunt = taunt[0];
    if (typeof name === 'string') name = { it: name, de: '' };
    if (taunt && typeof taunt === 'object' && !taunt.it && taunt.start) taunt = taunt.start;
    if (typeof taunt === 'string') taunt = { it: taunt, de: '' };
    var title = (live && live.title) || (info && info.title) || null;
    if (typeof title === 'string') title = { it: title, de: '' };
    return { type: type, name: name, title: (title && title.it) ? title : null, taunt: (taunt && taunt.it) ? taunt : null,
      reward: Math.round(num((live && live.reward) || (info && info.reward))), big: !!(BOSS_BIG[type] || (live && live.big) || (info && info.big)) };
  }
  function bossTypeOf(def) { return def && def.boss ? (typeof def.boss === 'string' ? def.boss : def.boss.type) : null; }
  // German on the HUD: never needs a tap (it cannot be tapped while riding), but respects "hide"
  function deHud(text, cls) { return (!text || S().german === 'hide') ? '' : de(text, 'always' + (cls ? ' ' + cls : '')); }
  function upgradeLevel(id) { return Math.max(0, Math.floor(num(RB.save && RB.save.upgrades && RB.save.upgrades[id]))); }
  function maxUpgrade(id) {
    var p = id ? partById(id) : null;
    if (p && p.maxUpgrade != null) return Math.max(0, Math.floor(num(p.maxUpgrade)));
    return Math.max(1, Math.floor(num(RB.parts && RB.parts.maxUpgrade, 5))) || 5;
  }
  // scrap for the next upgrade level of a part, or null when the part cannot be upgraded (any more)
  function upgradeCost(id) {
    if (!RB.parts || typeof RB.parts.upgradeCost !== 'function') return null;
    var lv = upgradeLevel(id);
    if (lv >= maxUpgrade(id)) return null;
    var c; try { c = RB.parts.upgradeCost(id, lv + 1); } catch (e) { return null; }
    c = +c;
    return (isFinite(c) && c > 0) ? Math.ceil(c) : null;
  }
  function repairCosts(w) {
    var c = null;
    try { if (RB.parts && typeof RB.parts.repairCost === 'function') c = RB.parts.repairCost(w); } catch (e) { c = null; }
    if (!c || typeof c !== 'object') {
      c = { motor: Math.ceil(w.motor * 60), wheels: Math.ceil(w.wheels * 45), frame: Math.ceil(w.frame * 50) };
      c.all = Math.ceil((c.motor + c.wheels + c.frame) * 0.9);
    }
    return { motor: Math.max(0, Math.ceil(num(c.motor))), wheels: Math.max(0, Math.ceil(num(c.wheels))), frame: Math.max(0, Math.ceil(num(c.frame))), all: Math.max(0, Math.ceil(num(c.all))) };
  }
  function reasonOf(r, fbIt, fbDe) {
    var m = r && (r.reason || r.msg);
    if (typeof m === 'string') return { it: m, de: '' };
    if (m && (m.it || m.de)) return { it: m.it || fbIt, de: m.de || '', es: m.es || null };
    return { it: fbIt, de: fbDe };
  }
  // v13 FOLLIA upgrades: levels 1..5 normal, 6..10 "Follia" (crazy). Read from RB.parts, with fallbacks.
  function folliaFrom() { var f = Math.floor(num(RB.parts && RB.parts.FOLLIA_FROM, 6)); return f > 0 ? f : 6; }
  function isFolliaLv(lv) {
    lv = Math.floor(num(lv));
    if (lv <= 0) return false;
    try { if (RB.parts && typeof RB.parts.isFollia === 'function') return !!RB.parts.isFollia(lv); } catch (e) { /* fall through */ }
    return lv >= folliaFrom();
  }
  // world 3 LEGGENDA: levels 11..15 above Follia (open once La Regina della Ruggine is beaten)
  function leggendaFrom() { var f = Math.floor(num(RB.parts && RB.parts.LEGGENDA_FROM, 11)); return f > 0 ? f : 11; }
  function isLeggendaLv(lv) {
    lv = Math.floor(num(lv));
    if (lv <= 0) return false;
    try { if (RB.parts && typeof RB.parts.isLeggenda === 'function') return !!RB.parts.isLeggenda(lv); } catch (e) { /* fall through */ }
    return lv >= leggendaFrom();
  }
  function lvTag(lv) { return isLeggendaLv(lv) ? '★ LEGGENDA ' : (isFolliaLv(lv) ? '💀 FOLLIA ' : 'Lv '); }
  function lvBadge(lv, cls) {
    lv = Math.floor(num(lv));
    if (lv <= 0) return '';
    var f = isFolliaLv(lv), g = isLeggendaLv(lv);
    return '<span class="' + (cls || 'pc-lv') + (f ? ' follia' : '') + (g ? ' leggenda' : '') + '">' + lvTag(lv) + lv + '</span>';
  }
  // the reason an upgrade is blocked by something other than scrap / the Officina (e.g. Follia still closed)
  function upgradeLock(id) {
    if (!RB.parts || typeof RB.parts.canUpgrade !== 'function') return null;
    var r = null; try { r = RB.parts.canUpgrade(id); } catch (e) { r = null; }
    if (!r || r.ok !== false) return null;
    if (r.code === 'scrap' || r.code === 'officina' || r.code === 'max' || r.code === 'not_owned') return null;
    var m = reasonOf(r, 'Non ancora.', 'Noch nicht.');
    m.code = r.code;
    return m;
  }

  // v13 difficulty modes (RB.difficulty in core.js; fallbacks keep the UI working without it)
  var DIFF_IDS = ['facile', 'normale', 'difficile', 'estremo', 'ultra'];
  var DIFF_FB = {
    facile: { id: 'facile', name: { it: 'Facile', de: 'Leicht', es: 'Fácil' }, short: 'Facile', color: '#6fdc5a', reward: 0.8, icon: '🌱',
      desc: { it: 'Meno nemici, più energia. Per imparare in pace.', de: 'Weniger Gegner, mehr Energie. Zum entspannten Lernen.', es: 'Menos enemigos, más energía. Para aprender tranquilo.' } },
    normale: { id: 'normale', name: { it: 'Normale', de: 'Normal', es: 'Normal' }, short: 'Normale', color: '#43f3ff', reward: 1, icon: '🛵',
      desc: { it: 'Il gioco come è pensato.', de: 'Das Spiel, wie es gedacht ist.', es: 'El juego tal como está pensado.' } },
    difficile: { id: 'difficile', name: { it: 'Difficile', de: 'Schwer', es: 'Difícil' }, short: 'Difficile', color: '#ffb02e', reward: 1.05, icon: '🔥',
      desc: { it: 'Più nemici, colpi più forti. Un po\' più di rottami.', de: 'Mehr Gegner, härtere Treffer. Etwas mehr Schrott.', es: 'Más enemigos, golpes más fuertes. Algo más de chatarra.' } },
    estremo: { id: 'estremo', name: { it: 'Estremo', de: 'Extrem', es: 'Extremo' }, short: 'Estremo', color: '#ff4a2e', reward: 1.1, icon: '☠️',
      desc: { it: 'Boss feroci, energia scarsa. Solo per veri piloti.', de: 'Wilde Bosse, knappe Energie. Nur für echte Fahrer.', es: 'Jefes feroces, poca energía. Solo para pilotos de verdad.' } },
    ultra: { id: 'ultra', name: { it: 'ULTRA BOSS TUNG TUNG SAHUR', de: 'Ultra Boss Tung Tung Sahur', es: 'Ultra Boss Tung Tung Sahur' }, short: 'ULTRA', color: '#c04bff', reward: 1.15, icon: '🥁',
      desc: { it: 'Tung tung tung… Sahur ti aspetta in ogni livello. Ogni errore costa caro. Follia pura!', de: 'Tung tung tung … Sahur wartet in jedem Level. Jeder Fehler kostet richtig. Purer Wahnsinn!', es: 'Tung tung tung… Sahur te espera en cada nivel. Cada error cuesta caro. ¡Locura total!' } }
  };
  function diffIds() {
    var l = RB.difficulty && RB.difficulty.ids;
    return (l && l.length) ? l.slice() : DIFF_IDS.slice();
  }
  function diffId() {
    var v = null;
    try { if (RB.difficulty && typeof RB.difficulty.get === 'function') v = RB.difficulty.get(); } catch (e) { v = null; }
    if (v && typeof v === 'object') v = v.id;
    if (!v) v = S().difficulty;
    return (typeof v === 'string' && (DIFF_FB[v] || diffIds().indexOf(v) >= 0)) ? v : 'normale';
  }
  function diffProfile(id) {
    id = id || diffId();
    var p = null;
    try { if (RB.difficulty && typeof RB.difficulty.profile === 'function') p = RB.difficulty.profile(id); } catch (e) { p = null; }
    var fb = DIFF_FB[id] || DIFF_FB.normale, out = {};
    var k;
    for (k in fb) if (Object.prototype.hasOwnProperty.call(fb, k)) out[k] = fb[k];
    if (p && typeof p === 'object') for (k in p) if (Object.prototype.hasOwnProperty.call(p, k) && p[k] != null) out[k] = p[k];
    if (typeof out.name === 'string') out.name = { it: out.name, de: out.name, es: out.name };
    if (typeof out.desc === 'string') out.desc = { it: out.desc, de: fb.desc.de, es: fb.desc.es };
    out.id = id;
    return out;
  }
  function diffName(p, lang) { var n = p && p.name; return (n && (n[lang] || n.it)) || ''; }
  function diffShort(p) { var sh = p && p.short; if (sh && typeof sh === 'object') sh = sh.it; return (typeof sh === 'string' && sh) || diffName(p, 'it'); }
  function diffSet(id) {
    var ok = false;
    try { if (RB.difficulty && typeof RB.difficulty.set === 'function') { RB.difficulty.set(id); ok = true; } } catch (e) { log(e); }
    if (!ok || S().difficulty !== id) S().difficulty = id;
    persist();
  }
  function diffMulTxt(m) { m = Math.round(num(m, 1) * 100) / 100; return '×' + String(m).replace('.', ','); }
  function ultraBosses() { var st = RB.save && RB.save.stats; return Math.max(0, Math.floor(num(st && st.ultraBosses))); }
  var NEED_OFFICINA = { it: "Vai all'Officina per comprare", de: 'Fahr zur Werkstatt, um einzukaufen' };

  // =================================================================== state
  var ui = {
    inited: false,
    rootEl: null, host: null, toastLayer: null, quizLayer: null, ovLayer: null, modalLayer: null,
    screen: null, scr: null, params: {},
    timers: [],
    clock: 0
  };
  var hud = null;           // play HUD element refs + cache
  var CTL_NAMES = ['gas', 'brake', 'boost', 'fire', 'dodge', 'fury'];
  var held = { gas: {}, brake: {}, boost: {}, fire: {}, dodge: {}, fury: {} };
  // v4 dodge button icon (a swoosh), inline so the icon sprite stays untouched
  var SWOOSH = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.6">' +
    '<path d="M3 16c5.5.6 11-2.6 17.5-9.5"/><path d="M4.5 20.5c5 0 9.6-2 14-6"/><path d="M14.5 5.5h6v6"/></g></svg>';
  var ctlEls = {};
  var mapState = { chapter: -1 };   // chapter tab last shown on the map
  var pendingRobbed = null;         // { data, t } robbed overlay that must survive the screen change to the map
  var pendingCooked = null;         // { n, t } stew toast that must survive the screen change after a ride
  var bossQuizAt = -9;              // ui.clock of the last 'quiz' {boss:true} (duello di parole)
  var quiz = null;          // in-ride quiz state
  var gar = null;           // garage state
  var les = null;           // lesson state
  var voc = null;           // vocab state
  var res = null;           // results animation state
  var rotateDismissed = false;
  var greeted = false;
  var fatalState = { el: null, count: 0, muteUntil: 0 };

  function later(sec, fn, tag) { var t = { t: sec, fn: fn, tag: tag || null }; ui.timers.push(t); return t; }
  function cancelTag(tag) { ui.timers = ui.timers.filter(function (t) { return t.tag !== tag; }); }
  function tickTimers(dt) {
    if (!ui.timers.length) return;
    var due = [];
    ui.timers = ui.timers.filter(function (t) { t.t -= dt; if (t.t <= 0) { due.push(t); return false; } return true; });
    for (var i = 0; i < due.length; i++) { try { due[i].fn(); } catch (e) { log(e); } }
  }
  function q1(sel, el) { return (el || ui.scr || document).querySelector(sel); }

  function applyRootClasses() {
    if (!ui.rootEl) return;
    var mode = S().german || 'show';
    if (mode !== 'show' && mode !== 'tap' && mode !== 'hide') mode = 'show';
    var cls = 'de-' + mode + ' s-' + (ui.screen || 'none');
    if (quiz && quiz.el) cls += ' quiz-on';
    if (ui.rootEl.className !== cls) ui.rootEl.className = cls;
  }

  // =================================================================== icon sprite
  function gearPath(cx, cy, r1, r2, teeth) {
    var d = '', n = teeth * 2;
    for (var i = 0; i < n; i++) {
      var a0 = (i / n) * Math.PI * 2 - Math.PI / n * 0.5, a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / n * 0.5;
      var r = (i % 2 === 0) ? r2 : r1;
      d += (i === 0 ? 'M' : 'L') + (cx + Math.cos(a0) * r).toFixed(2) + ' ' + (cy + Math.sin(a0) * r).toFixed(2);
      d += 'L' + (cx + Math.cos(a1) * r).toFixed(2) + ' ' + (cy + Math.sin(a1) * r).toFixed(2);
    }
    return d + 'Z';
  }
  function spriteSVG() {
    var S2 = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
    var sym = {
      gear: '<path d="' + gearPath(12, 12, 7.2, 10, 8) + '" fill="currentColor"/><circle cx="12" cy="12" r="3.2" fill="#1a0f08"/>',
      battery: '<rect x="2" y="7" width="17.5" height="11" rx="2" ' + S2 + '/><rect x="19.8" y="10" width="2.6" height="5" rx="1" fill="currentColor"/><path d="M11.8 8.6 7.6 13.4h3.2l-1 4 4.4-5.2H11z" fill="currentColor"/>',
      fuel: '<path d="M5 7.5h8.5L18 12v9H5z" ' + S2 + '/><path d="M7.5 3.2h5v3.3h-5z" fill="currentColor"/><path d="M8.6 12.4l5.6 5.6M14.2 12.4l-5.6 5.6" ' + S2 + ' stroke-width="1.9"/>',
      hybrid: '<path d="M8 3S3.2 9 3.2 13a4.8 4.8 0 0 0 9.6 0C12.8 9 8 3 8 3z" fill="currentColor"/><path d="M17.8 3.5 14 11h3l-1.6 6.5L21 9.4h-3.1l1.9-5.9z" fill="currentColor"/>',
      wrench: '<path d="M14.8 3.3a5 5 0 0 0-5.6 6.4L3.4 15.5a2 2 0 0 0 2.8 2.8L12 12.5a5 5 0 0 0 6.4-5.6l-3 3-2.6-.7-.7-2.6z" fill="currentColor"/>',
      shield: '<path d="M12 2.4 19.6 5.3v5.9c0 5-3.3 8.9-7.6 10.6-4.3-1.7-7.6-5.6-7.6-10.6V5.3z" ' + S2 + '/><path d="M12 6.5v11" ' + S2 + '/>',
      flame: '<path d="M12.4 2c.8 4 6.4 6.3 6.4 12.1A6.8 6.8 0 0 1 5.2 14c0-3.2 1.9-5.3 3.1-6.3.1 2.2 1 3.4 2.3 3.6-.4-3.9.2-6.6 1.8-9.3z" fill="currentColor"/>',
      pause: '<rect x="6" y="4.5" width="4.2" height="15" rx="1" fill="currentColor"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1" fill="currentColor"/>',
      play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
      lock: '<rect x="4.8" y="10.6" width="14.4" height="10.4" rx="2" fill="currentColor"/><path d="M8.2 10.6V8a3.8 3.8 0 0 1 7.6 0v2.6" ' + S2 + ' stroke-width="2.6"/>',
      star: '<path d="M12 2.2l2.95 6.1 6.7.85-4.95 4.6 1.3 6.65L12 17.1l-6 3.3 1.3-6.65L2.35 9.15l6.7-.85z" fill="currentColor"/>',
      back: '<path d="M15 4.5 7.5 12l7.5 7.5" ' + S2 + ' stroke-width="3.2"/>',
      check: '<path d="M4.5 12.5l5 5L19.5 7" ' + S2 + ' stroke-width="3.2"/>',
      cross: '<path d="M6 6l12 12M18 6 6 18" ' + S2 + ' stroke-width="3.2"/>',
      flag: '<path d="M5 2.5v19" ' + S2 + '/><path d="M5.5 3.5h14v9h-14z" fill="#fff"/><path d="M5.5 3.5h3.5v3h-3.5zM12.5 3.5H16v3h-3.5zM9 6.5h3.5v3H9zM16 6.5h3.5v3H16zM5.5 9.5H9v3H5.5zM12.5 9.5H16v3h-3.5z" fill="#111"/>',
      radio: '<rect x="2.5" y="9" width="19" height="12" rx="2.2" ' + S2 + '/><path d="M7 9 17 3.2" ' + S2 + '/><circle cx="8.2" cy="15" r="2.8" fill="currentColor"/><path d="M14 13.2h4.5M14 16.8h4.5" ' + S2 + '/>',
      cube: '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z" ' + S2 + '/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10" ' + S2 + '/>',
      frame: '<circle cx="5.5" cy="15.5" r="4" ' + S2 + '/><circle cx="18.5" cy="15.5" r="4" ' + S2 + '/><path d="M5.5 15.5 9.5 8h7l2 7.5M9.5 8l3 7.5 4-7.5M8.5 5.5h3M15.5 5.5l1 2.5" ' + S2 + '/>',
      motor: '<rect x="3" y="7" width="13" height="10" rx="1.5" ' + S2 + '/><path d="M6.5 7v10M9.5 7v10M12.5 7v10" ' + S2 + ' stroke-width="1.6"/><path d="M16 10h3.5v4H16M19.5 12H22" ' + S2 + '/>',
      tire: '<circle cx="12" cy="12" r="9" ' + S2 + ' stroke-width="3.2"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" ' + S2 + ' stroke-width="1.5"/>',
      disc: '<circle cx="12" cy="12" r="9" ' + S2 + '/><circle cx="12" cy="12" r="2.4" fill="currentColor"/><circle cx="12" cy="6.6" r="1.2" fill="currentColor"/><circle cx="17.4" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="17.4" r="1.2" fill="currentColor"/><circle cx="6.6" cy="12" r="1.2" fill="currentColor"/><path d="M15 2.8h5v4.5" ' + S2 + '/>',
      spring: '<path d="M12 1.8v2.4M12 19.8v2.4M6.5 4.2h11L6.5 8.1h11L6.5 12h11L6.5 15.9h11L6.5 19.8h11" ' + S2 + ' stroke-width="1.9"/>',
      bolt: '<path d="M13.6 2 4.8 13.6h6.1L9.6 22l9.6-12.2h-6.3z" fill="currentColor"/>',
      book: '<path d="M4 4.5A2 2 0 0 1 6 2.5h13.5v16H6a2 2 0 0 0-2 2z" ' + S2 + '/><path d="M4 20.5a2 2 0 0 0 2 1h13.5v-3M8.5 7h7M8.5 10.5h5" ' + S2 + '/>',
      map: '<path d="M2.5 5.5 8.5 3l7 2.5 6-2.5v15.5l-6 2.5-7-2.5-6 2.5z" ' + S2 + '/><path d="M8.5 3v15.5M15.5 5.5V21" ' + S2 + '/>',
      cog: '<path d="' + gearPath(12, 12, 7, 9.6, 6) + '" ' + S2 + '/><circle cx="12" cy="12" r="3" ' + S2 + '/>',
      storm: '<path d="M3 8.5h11a3 3 0 1 0-3-3M3 12.5h15.5a3 3 0 1 1-3 3M3 16.5h8" ' + S2 + '/>',
      skull: '<path d="M12 2.5c-5 0-8.5 3.3-8.5 7.8 0 2.7 1.3 4.6 3.2 5.7V19h2.2v-2h1.6v2h3v-2h1.6v2h2.2v-3c1.9-1.1 3.2-3 3.2-5.7 0-4.5-3.5-7.8-8.5-7.8z" fill="currentColor"/><circle cx="8.6" cy="10.6" r="2.1" fill="#1a0f08"/><circle cx="15.4" cy="10.6" r="2.1" fill="#1a0f08"/><path d="M12 12.6l-1.2 2.2h2.4z" fill="#1a0f08"/>',
      clock: '<circle cx="12" cy="12" r="9" ' + S2 + '/><path d="M12 6.5V12l3.5 2.5" ' + S2 + '/>',
      arrowL: '<path d="M16.5 3.5 7 12l9.5 8.5z" fill="currentColor"/>',
      arrowR: '<path d="M7.5 3.5 17 12l-9.5 8.5z" fill="currentColor"/>',
      phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.2" ' + S2 + '/><path d="M10.5 18.5h3" ' + S2 + '/>',
      speaker: '<path d="M3.5 9h4l5-4.5v15L7.5 15h-4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.6 6a8.6 8.6 0 0 1 0 12" ' + S2 + '/>',
      music: '<path d="M9 18V5.5l11-2.5v12.5" ' + S2 + '/><circle cx="6.5" cy="18" r="2.8" fill="currentColor"/><circle cx="17.5" cy="15.5" r="2.8" fill="currentColor"/>',
      voice: '<rect x="9" y="2.5" width="6" height="11.5" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4" ' + S2 + '/>',
      retry: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" ' + S2 + ' stroke-width="2.6"/><path d="M4 3.5v4.8h4.8" ' + S2 + ' stroke-width="2.6"/>',
      // v2
      jack: '<path d="M12 5.2V2.6c1.5-.9 3.2-.5 4.2.8" ' + S2 + ' stroke-width="1.9"/><ellipse cx="12" cy="13.6" rx="7" ry="8.2" fill="currentColor"/>' +
        '<g fill="#1a0f08" opacity=".5"><circle cx="9" cy="9.6" r=".9"/><circle cx="12" cy="8.4" r=".9"/><circle cx="15" cy="9.6" r=".9"/><circle cx="7.4" cy="13" r=".9"/><circle cx="10.5" cy="12.2" r=".9"/><circle cx="13.5" cy="12.2" r=".9"/><circle cx="16.6" cy="13" r=".9"/><circle cx="9" cy="16" r=".9"/><circle cx="12" cy="15.6" r=".9"/><circle cx="15" cy="16" r=".9"/><circle cx="10.5" cy="19" r=".9"/><circle cx="13.5" cy="19" r=".9"/></g>',
      pot: '<path d="M4.2 11h15.6v4.2a6 6 0 0 1-6 6h-3.6a6 6 0 0 1-6-6z" fill="currentColor"/><path d="M2.2 11h19.6" ' + S2 + ' stroke-width="2.6"/><path d="M8 7.6c-1.1-1.3 1.1-2.2 0-3.8M12 7.6c-1.1-1.3 1.1-2.2 0-3.8M16 7.6c-1.1-1.3 1.1-2.2 0-3.8" ' + S2 + ' stroke-width="1.7"/>',
      target: '<circle cx="12" cy="12" r="7.6" ' + S2 + '/><path d="M12 1.8v5M12 17.2v5M1.8 12h5M17.2 12h5" ' + S2 + ' stroke-width="2.6"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
      wind: '<path d="M2.5 12h15" ' + S2 + ' stroke-width="3.4"/><path d="M12.5 5.5 20.5 12l-8 6.5" ' + S2 + ' stroke-width="3.4"/>',
      trophy: '<path d="M7 3h10v5.5a5 5 0 0 1-10 0z" fill="currentColor"/><path d="M7 4.6H3.6V6A3.6 3.6 0 0 0 7 9.6M17 4.6h3.4V6A3.6 3.6 0 0 1 17 9.6" ' + S2 + '/><path d="M12 13.5v3.5" ' + S2 + ' stroke-width="2.8"/><path d="M7.5 21h9v-2.2a1.8 1.8 0 0 0-1.8-1.8H9.3a1.8 1.8 0 0 0-1.8 1.8z" fill="currentColor"/>',
      up: '<path d="M5 12.5l7-7 7 7M5 19.5l7-7 7 7" ' + S2 + ' stroke-width="3.2"/>',
      crest: '<path d="M12 1.6 20.6 4.9v6.6c0 5.2-3.7 9.3-8.6 11-4.9-1.7-8.6-5.8-8.6-11V4.9z" fill="currentColor"/><circle cx="8.8" cy="10.2" r="2.2" fill="#1a0f08"/><circle cx="15.2" cy="10.2" r="2.2" fill="#1a0f08"/><path d="M12 12.4l-1.2 2.1h2.4z" fill="#1a0f08"/><path d="M8.4 16.6h7.2M10.2 15.4v2.4M12 15.4v2.4M13.8 15.4v2.4" fill="none" stroke="#1a0f08" stroke-width="1.1" stroke-linecap="round"/>'
    };
    var out = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>';
    for (var k in sym) out += '<symbol id="i-' + k + '" viewBox="0 0 24 24">' + sym[k] + '</symbol>';
    return out + '</defs></svg>';
  }

  // =================================================================== init
  function init() {
    if (!HAS_DOM || ui.inited) return;
    ui.inited = true;
    var r = document.getElementById('ui');
    if (!r) { r = document.createElement('div'); r.id = 'ui'; document.body.appendChild(r); }
    ui.rootEl = r;
    r.innerHTML = spriteSVG() +
      '<div class="layer-host"></div><div class="layer-toasts"></div><div class="layer-quiz"></div>' +
      '<div class="layer-ov"></div><div class="layer-modal"></div><div class="layer-meme"></div>';
    ui.host = r.querySelector('.layer-host');
    ui.toastLayer = r.querySelector('.layer-toasts');
    ui.quizLayer = r.querySelector('.layer-quiz');
    ui.ovLayer = r.querySelector('.layer-ov');
    ui.modalLayer = r.querySelector('.layer-modal');
    ui.memeLayer = r.querySelector('.layer-meme');

    // In-ride UI must react to touch pointerup: while another finger holds Gas/Brake the browser's
    // tap recognizer has failed and no synthetic click is generated (iOS WebKit + Chromium).
    r.addEventListener('pointerdown', onTapDown);
    r.addEventListener('pointerup', onTapUp);
    r.addEventListener('pointercancel', function (e) { delete tapDown[e.pointerId]; });
    r.addEventListener('click', swallowGhostClick, true);   // capture: the click that follows a handled pointerup
    r.addEventListener('click', onClick);
    // block page gestures: pinch zoom, rubber-band, long-press menus. Scroll allowed inside .scroll
    document.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length > 1) { e.preventDefault(); return; }
      var t = e.target;
      if (!(t && t.closest && t.closest('.scroll'))) e.preventDefault();
    }, { passive: false });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('touchstart', function () { /* enables :active on iOS */ }, { passive: true });
    root.addEventListener('error', function (ev) {
      if (ev && ev.filename && /\/js\//.test(ev.filename) && ev.error) RB.ui.fatal(ev.error);
    });

    if (RB.bus) {
      RB.bus.on('pause', onPauseEvt);
      RB.bus.on('quizResult', onQuizResult);
      RB.bus.on('respawn', onRespawn);
      RB.bus.on('resize', onResize);
      RB.bus.on('damage', onDamage);
      RB.bus.on('finish', onFinishEvt);
      // v2
      RB.bus.on('playerHit', onDamage);
      RB.bus.on('trick', onTrick);
      RB.bus.on('comboEnd', onComboEnd);
      RB.bus.on('comboLost', onComboLost);
      RB.bus.on('bossStart', onBossStart);
      RB.bus.on('bossPhase', onBossPhase);
      RB.bus.on('bossDefeated', onBossDefeated);
      RB.bus.on('taunt', onTaunt);
      RB.bus.on('quiz', onQuizEvt);
      RB.bus.on('stew', onStewEaten);
      RB.bus.on('cooked', onCooked);
      RB.bus.on('robbed', onRobbed);
      // v11 memes
      RB.bus.on('sixseven', onSixSeven);
      RB.bus.on('hype', onHype);
      // v13 FURIA TOTALE
      RB.bus.on('furyReady', onFuryReady);
      RB.bus.on('furyStart', onFuryStart);
      RB.bus.on('furyEnd', onFuryEnd);
      RB.bus.on('furyMeter', onFuryMeter);
      // Phase A: wrong answers cost HP (red flash), Tung Tung's drum warning in Ultra
      RB.bus.on('quizPenalty', onQuizPenalty);
      RB.bus.on('sahurWarn', onSahurWarn);
    }
    applyRootClasses();
  }

  // =================================================================== click delegation / actions
  var IN_RIDE = '.scr-play,.layer-quiz,.layer-ov';
  var tapDown = {};      // pointerId -> { a, x, y } for touch/pen taps that started on an in-ride [data-act]
  var lastPU = null;     // { t, x, y } of the last pointerup we turned into an action
  function inRideAct(t) {
    if (!t || !t.closest) return null;
    var a = t.closest('[data-act]');
    return a && a.closest(IN_RIDE) ? a : null;
  }
  function onTapDown(e) {
    if (!e || e.pointerType === 'mouse') return;
    var a = inRideAct(e.target);
    if (a) tapDown[e.pointerId] = { a: a, x: e.clientX, y: e.clientY };
    else delete tapDown[e.pointerId];
  }
  function onTapUp(e) {
    if (!e || e.pointerType === 'mouse') return;
    var d = tapDown[e.pointerId];
    delete tapDown[e.pointerId];
    if (!d) return;
    var a = inRideAct(e.target);
    // only a real tap: lifted on the same control it went down on, without dragging away
    if (!a || a !== d.a || a.disabled) return;
    if (Math.abs(e.clientX - d.x) > 16 || Math.abs(e.clientY - d.y) > 16) return;
    if (!ACT[a.getAttribute('data-act')]) return;
    lastPU = { t: Date.now(), x: e.clientX, y: e.clientY };
    handleTap(e.target, e);   // pointerup from touch is a user activation → speak() still allowed
  }
  function swallowGhostClick(e) {
    if (!lastPU) return;
    if (Date.now() - lastPU.t > 700) { lastPU = null; return; }
    // the compat click is hit-tested at the tap point (possibly after the DOM changed): drop it
    if (Math.abs((e.clientX || 0) - lastPU.x) < 40 && Math.abs((e.clientY || 0) - lastPU.y) < 40) {
      lastPU = null;
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
    }
  }
  function onClick(e) { handleTap(e.target, e); }
  function handleTap(t, e) {
    if (!t || !t.closest) return;
    var d = t.closest('.de');
    var a = t.closest('[data-act]');
    if (d && S().german === 'tap' && !d.classList.contains('revealed') && !d.classList.contains('always') && !t.closest('.btn')) {
      d.classList.add('revealed');
      if (!a) { e.stopPropagation(); return; }     // plain text: only reveal; inside a tappable row/card: reveal and act
    }
    if (!a || a.disabled) return;
    var name = a.getAttribute('data-act');
    var fn = ACT[name];
    if (!fn) return;
    if (!a.hasAttribute('data-quiet')) sfx('click');
    try { fn(a, e); } catch (err) { log(err); }
  }
  function go(id, params) { if (RB.game && RB.game.go) RB.game.go(id, params || {}); }
  var DEFAULT_BACK = { map: 'title', garage: 'title', briefing: 'map', vocab: 'title', settings: 'title', lesson: 'map', results: 'map' };
  function goBack() {
    var b = ui.params && ui.params.back;
    if (typeof b === 'string' && SCREENS[b]) go(b, {});
    else if (b && b.screen) go(b.screen, b.params || {});
    else go(DEFAULT_BACK[ui.screen] || 'title');
  }

  // ride to the mechanic: always asks first and says what is at stake
  function officinaPrompt() {
    var off = officinaInfo();
    if (ui.screen === 'garage' && atOfficina()) return;
    if (RB.save && RB.save.atOfficina) { go('garage', { atOfficina: true, back: { screen: 'map', params: {} } }); return; }
    if (!hasTrips()) { go('garage', { back: { screen: 'map', params: {} } }); return; }
    var sc = scrapNow(), iv = inv();
    var loss = sc >= 10 ? Math.max(10, Math.floor(sc * 0.3)) : sc, stewRisk = iv.stew > 0 ? 1 : 0;
    try { if (typeof RB.game.robberyRisk === 'function') { var rk = RB.game.robberyRisk(); loss = Math.max(0, Math.round(num(rk && rk.scrap, loss))); stewRisk = Math.max(0, Math.round(num(rk && rk.stew, stewRisk))); } } catch (e) { /* keep the estimate */ }
    var w = wearOf(), worn = wearMax(w) >= 0.5;
    RB.ui.modal({
      title: 'Vai dal meccanico?',
      html: '<div class="trip-warn">' +
        '<div class="tw-head">' + ico('wrench') + '<div><b>' + esc(txt(off.name, 'it')) + '</b>' + de(txt(off.name, 'de')) + '<small>' + esc(off.place || '') + '</small></div></div>' +
        '<div class="warn-strip danger">' + ico('skull') + '<div><b>La strada è piena di pirati!</b>' + de('Die Straße ist voller Piraten!') + '</div></div>' +
        '<p class="tw-it">Solo da Ġużè puoi comprare, potenziare e riparare. Ma se cadi per strada, i Corsari della Ruggine ti derubano.</p>' +
        de('Nur bei Ġużè kannst du kaufen, aufrüsten und reparieren. Stürzt du unterwegs, rauben dich die Rost-Korsaren aus.', 'tw-de') +
        '<div class="tw-stake">' +
          '<div><small>Porti con te' + de('Du hast dabei') + '</small><b>' + ico('gear') + scrapSpan(scrapBal()) + '</b></div>' +
          '<div class="risk"><small>A rischio' + de('Auf dem Spiel') + '</small><b>' + (loss ? '−' + loss + ' ' + ico('gear') : (stewRisk ? '' : '–')) + (stewRisk ? (loss ? ' · ' : '') + '−' + stewRisk + ' ' + ico('pot') : '') + '</b></div>' +
        '</div>' +
        (worn ? '<div class="compat">⚠ La bici è già rovinata: guida con prudenza!' + de('Dein Rad ist schon angeschlagen: Fahr vorsichtig!') + '</div>' : '') +
        '</div>',
      buttons: [
        { label: 'Resto qui', de: 'Ich bleibe hier', cls: 'btn-metal' },
        { label: 'Parto!', de: 'Los, ich riskiere es!', cls: 'btn-fire', onClick: function () {
          try { RB.game.startTrip(); } catch (e) { log(e); RB.ui.fatal(e); }
        } }
      ]
    });
  }
  function showTrickHelp() {
    var list = (RB.tricks && RB.tricks.list) || [];
    var rows = list.map(function (t) {
      return '<div class="trk-row"><b>' + esc(txt(t.name, 'it')) + '</b>' + de(txt(t.name, 'de')) +
        (t.desc ? '<span class="trk-desc">' + esc(txt(t.desc, 'it')) + '</span>' + de(txt(t.desc, 'de')) : '') +
        (t.base != null ? '<em>' + esc(t.base) + '</em>' : '') + '</div>';
    }).join('');
    if (!rows) {
      rows = '<div class="trk-row"><b>Salto all\'indietro</b>' + de('Rückwärtssalto') + '<span class="trk-desc">In aria tieni premuto Gas.</span>' + de('In der Luft Gas halten.') + '</div>' +
        '<div class="trk-row"><b>Salto in avanti</b>' + de('Vorwärtssalto') + '<span class="trk-desc">In aria tieni premuto Freno.</span>' + de('In der Luft Bremse halten.') + '</div>' +
        '<div class="trk-row"><b>Impennata</b>' + de('Wheelie') + '<span class="trk-desc">Solo la ruota dietro tocca terra.</span>' + de('Nur das Hinterrad berührt den Boden.') + '</div>';
    }
    RB.ui.modal({
      title: 'Acrobazie',
      html: '<div class="trk-list scroll">' + rows + '</div>' +
        '<p class="muted small">Le acrobazie in serie fanno salire il moltiplicatore (fino a ×5). Un atterraggio brutto e la combo è persa!</p>',
      de: 'Tricks in Folge erhöhen den Multiplikator (bis ×5). Eine schlechte Landung – und die Combo ist weg!',
      buttons: [{ label: 'Capito!', de: 'Verstanden!', cls: 'btn-cyan' }]
    });
  }

  var ACT = {
    go: function (a) { go(a.getAttribute('data-to')); },
    back: function () {
      // leaving the Officina closes the shop again: ask first
      if (ui.screen === 'garage' && hasTrips() && RB.save && RB.save.atOfficina) {
        RB.ui.modal({
          title: "Lasciare l'officina?",
          it: 'Per tornare da Ġużè devi rifare la strada dei pirati.',
          de: 'Um wieder zu Ġużè zu kommen, musst du die Piratenstraße noch einmal fahren.',
          buttons: [
            { label: 'Resto ancora', de: 'Ich bleibe noch', cls: 'btn-metal' },
            { label: 'Esco', de: 'Ich gehe', cls: 'btn-fire', onClick: function () { goBack(); } }
          ]
        });
        return;
      }
      goBack();
    },
    chap: function (a) { mapState.chapter = parseInt(a.getAttribute('data-i'), 10) || 0; renderMapChapter(true); },
    // v12: Sopra / Sotto — turn the map over (180° flip) between Malta and the tunnels under it
    world: function (a) {
      var wa = a.getAttribute('data-w'), w = wa === 'cielo' ? 'cielo' : (wa === 'sotto' ? 'sotto' : 'sopra');
      if (!world2Open() || w === mapView() || (w === 'cielo' && !world3Open())) return;
      w2Save().view = w; w2Save().flipSeen = true;
      if (w === 'cielo') w3Save().riseSeen = true;
      persist();
      mapState.chapter = -1; mapState.forLevel = null;
      showMap({ flip: w });
    },
    officina: function () { officinaPrompt(); },
    frutti: function () { fvOpen(); },
    'fv-close': function () { fvClose(); },
    'fv-next': function () { fvNext(); },
    'fv-ans': function (a) { fvAnswer(parseInt(a.getAttribute('data-i'), 10)); },
    'tricks-help': function () { showTrickHelp(); },
    eat: function (a) { eatStew(a); },
    'trip-again': function () {
      pendingRobbed = null; hideOverlay();
      try { if (hasTrips()) RB.game.startTrip(); else go('map'); } catch (e) { log(e); RB.ui.fatal(e); }
    },
    'rob-map': function () {
      pendingRobbed = null; hideOverlay(); hideQuiz();
      if (ui.screen === 'play' || (RB.game && RB.game.session)) { if (RB.game && RB.game.quit) RB.game.quit(); else go('map'); }
      else if (ui.screen !== 'map') go('map');
    },
    gup: function (a) { upgradePart(a.getAttribute('data-id')); },
    grep: function (a) { repairZone(a.getAttribute('data-zone')); },
    gwhy: function () { RB.ui.toast(NEED_OFFICINA.it, NEED_OFFICINA.de, { kind: 'info' }); },
    // v13: an upgrade blocked by a rule (e.g. FOLLIA levels not open yet) explains itself
    gupwhy: function (a) {
      var l = upgradeLock(a.getAttribute('data-id'));
      if (l) RB.ui.toast(l.it, l.de, { kind: 'info', duration: 4, es: l.es || null });
      else RB.ui.toast(NEED_OFFICINA.it, NEED_OFFICINA.de, { kind: 'info' });
    },
    say: function (a) { speak(a.getAttribute('data-say'), true, { lang: a.getAttribute('data-lang') || 'it', rate: parseFloat(a.getAttribute('data-rate')) || undefined }); },
    play: function () { if (RB.story && RB.story.onPlay && RB.story.onPlay(function () { go('map'); })) return; go('map'); },
    cafe: function () { if (RB.story && RB.story.cafeAction) RB.story.cafeAction(); },
    story: function () { if (RB.story && RB.story.openReplay) RB.story.openReplay(); },
    pin: function (a) {
      var id = a.getAttribute('data-id');
      if (!isUnlocked(id)) {
        var sq = seqOf(id), bd = sq.i < 0 ? levelById(id) : null;
        var prev = bd && bd.unlockAfter ? levelById(bd.unlockAfter) : (sq.world === 2 && sq.i === 0 ? levelById('grand_harbour') : (sq.world === 3 && sq.i === 0 ? levelById('ruggine_madre') : sq.list[sq.i - 1]));
        RB.ui.toast('Livello bloccato', 'Gesperrt – beende zuerst: ' + shownName(prev), { kind: 'info', es: 'Nivel bloqueado – termina antes: ' + shownName(prev) });
        return;
      }
      go('briefing', { levelId: id });
    },
    start: function (a) {
      var id = a.getAttribute('data-id');
      if (!isUnlocked(id)) return;
      try { RB.game.startLevel(id); } catch (e) { log(e); RB.ui.fatal(e); }
    },
    // Phase A: "Ripassa" = a short flashcard review of exactly the briefing words (no HP at stake)
    'brief-review': function (a) {
      var id = a.getAttribute('data-id'), def = levelById(id); if (!def) return;
      var ids = briefLang(def).words.map(function (w) { return w.id; });
      if (!ids.length) return;
      go('vocab', { review: ids, levelId: id, back: { screen: 'briefing', params: { levelId: id } } });
    },
    'emergency-patch': function () { doEmergencyPatch(); },
    'brief-garage': function (a) { go('garage', { back: { screen: 'briefing', params: { levelId: a.getAttribute('data-id') } } }); },
    'brief-lesson': function (a) {
      go('lesson', { topic: a.getAttribute('data-topic'), back: { screen: 'briefing', params: { levelId: a.getAttribute('data-id') } } });
    },
    // play
    pause: function () { if (RB.game && RB.game.pause) RB.game.pause(true); },
    resume: function () { if (RB.game && RB.game.pause) RB.game.pause(false); },
    retry: function () { hideOverlay(); if (RB.game && RB.game.retry) RB.game.retry(); },
    quit: function () { hideOverlay(); hideQuiz(); if (RB.game && RB.game.quit) RB.game.quit(); },
    'rot-x': function (a) { rotateDismissed = true; var h = a.closest('.rotate-hint'); if (h) h.classList.add('dismissed'); },
    ptog: function (a) {
      var k = a.getAttribute('data-key'), s = S();
      s[k] = !s[k];
      a.classList.toggle('on', !!s[k]);
      if (k === 'music' && RB.audio && RB.audio.music) { try { RB.audio.music(!!s.music); } catch (e) { /* ignore */ } }
      persist();
    },
    qans: function (a) { answerRideQuiz(parseInt(a.getAttribute('data-i'), 10)); },
    qtile: function (a) { tileTap(a); },
    qpair: function (a) { pairTap(a); },
    qplay: function (a) { if (activeQ && within(activeQ.el, a)) playListen(activeQ, parseFloat(a.getAttribute('data-rate')) || 0.8, true); },
    'q-close': function () { if (quiz && quiz.answered) hideQuiz(); },
    // results
    'res-next': function (a) { var id = a.getAttribute('data-id'); if (id) go('briefing', { levelId: id }); else go('map'); },
    'res-retry': function (a) { var id = a.getAttribute('data-id'); try { RB.game.startLevel(id); } catch (e) { log(e); } },
    'res-garage': function (a) { go('garage', { back: { screen: 'briefing', params: { levelId: a.getAttribute('data-id') } } }); },
    'res-map': function () { if (RB.game && RB.game.quit) RB.game.quit(); else go('map'); },
    // garage
    gslot: function (a) {
      if (!gar) return;
      gar.slot = a.getAttribute('data-slot'); gar.sel = loadout()[gar.slot] || null;
      renderGarageList(); renderGaragePreview();
      var pl = q1('.part-list'); if (pl) pl.scrollTop = 0;
    },
    gsel: function (a) { if (!gar) return; gar.sel = a.getAttribute('data-id'); markGarageSel(); renderGaragePreview(); },
    gequip: function (a) { equipPart(a.getAttribute('data-id')); },
    gbuy: function (a) { buyPart(a.getAttribute('data-id')); },
    // settings
    stog: function (a) {
      var k = a.getAttribute('data-key'), s = S();
      s[k] = !s[k];
      a.classList.toggle('on', !!s[k]);
      a.setAttribute('aria-pressed', s[k] ? 'true' : 'false');
      if (k === 'music' && RB.audio && RB.audio.music) { try { RB.audio.music(!!s.music); } catch (e) { /* ignore */ } }
      if (k === 'tts' && s.tts) { if (learn() === 'de') speak('Hallo! Ich spreche Deutsch.', true, { lang: 'de' }); else if (learn() === 'es') speak('¡Hola! Hablo español.', true, { lang: 'es' }); else speak('Ciao! Io parlo italiano.', true); }
      if (k === 'haptics' && s.haptics) buzz(20);
      persist();
    },
    german: function (a) {
      S().german = a.getAttribute('data-val');
      persist(); applyRootClasses();
      var segs = a.parentNode.querySelectorAll('[data-act="german"]');
      for (var i = 0; i < segs.length; i++) segs[i].classList.toggle('on', segs[i] === a);
    },
    reset: function () {
      RB.ui.modal({
        title: 'Cancellare tutto?', it: 'Tutti i progressi, i pezzi e le parole imparate andranno persi.',
        de: 'Aller Fortschritt, alle Teile und gelernten Wörter gehen verloren.',
        buttons: [
          { label: 'Annulla', de: 'Abbrechen', cls: 'btn-metal' },
          { label: 'Sì, cancella', de: 'Ja, löschen', cls: 'btn-danger', onClick: function () {
            try { RB.store.reset(); } catch (e) { log(e); }
            applyRootClasses();
            go('title');
            RB.ui.toast('Progressi cancellati', 'Fortschritt gelöscht', { kind: 'info' });
          } }
        ]
      });
    },
    // v4.3 save transfer: a downloadable file + a copyable code (iPhone-friendly), import from file or pasted code
    'save-export': function () {
      var code = '';
      try { RB.store.save(); code = RB.store.exportCode(); } catch (e) { log(e); }
      if (!code) return;
      try {
        // Phase A: the file holds the signed code too (a raw JSON file could be edited by hand)
        var blob = new Blob([code], { type: 'text/plain' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = 'ruggine-benzina-spielstand.txt';
        document.body.appendChild(a); a.click(); a.parentNode.removeChild(a);
        setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { } }, 4000);
      } catch (e) { log(e); }
      var copied = false;
      try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(code).then(function () { copied = true; }, function () { }); } } catch (e) { }
      RB.ui.modal({
        title: 'Salvataggio esportato',
        it: 'Il file è stato scaricato. In alternativa copia questo codice e incollalo sull\'altro dispositivo in Impostazioni → Importa.',
        de: 'Die Datei wurde heruntergeladen. Alternativ diesen Code kopieren und auf dem anderen Gerät unter Einstellungen → Spielstand laden einfügen.',
        html: '<textarea class="save-code" readonly rows="4" style="width:100%;font:12px/1.3 monospace;margin:8px 0;padding:8px;border-radius:8px;background:rgba(0,0,0,.35);color:#fff;border:1px solid rgba(255,255,255,.25)">' + esc(code) + '</textarea>',
        buttons: [
          { label: 'Copia codice', de: 'Code kopieren', cls: 'btn-cyan', close: false, onClick: function () {
            var ta = document.querySelector('.modal .save-code');
            try { if (ta) { ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length); document.execCommand('copy'); } } catch (e) { }
            try { if (navigator.clipboard) navigator.clipboard.writeText(code); } catch (e) { }
            RB.ui.toast('Codice copiato', 'Code kopiert', { kind: 'info', duration: 1.6 });
          } },
          { label: 'Fatto', de: 'Fertig', cls: 'btn-metal' }
        ]
      });
    },
    'save-import': function () {
      function apply(text) {
        var ok = false;
        try { ok = RB.store.importData(text); } catch (e) { log(e); }
        if (!ok) {
          var ie = (RB.store && RB.store.lastImportError) || null, im = (ie && ie.msg) || null;
          if (im && (im.it || im.de)) RB.ui.toast(im.it || im.de, im.de || '', { kind: 'info', duration: 3.2, es: im.es });
          else RB.ui.toast('Codice non valido', 'Ungültiger Spielstand', { kind: 'info', duration: 2.5, es: 'Código no válido' });
          if (ie && ie.code === 'tampered') { sfx('wrong'); buzz([40, 60, 40]); }
          return false;
        }
        applyRootClasses();
        go('title');
        RB.ui.toast('Salvataggio caricato!', 'Spielstand geladen!', { kind: 'info', duration: 2.5 });
        return true;
      }
      var m = RB.ui.modal({
        title: 'Importa salvataggio',
        it: 'Scegli il file del salvataggio oppure incolla il codice. I progressi attuali su questo dispositivo verranno sostituiti.',
        de: 'Spielstand-Datei wählen oder den Code einfügen. Der aktuelle Spielstand auf diesem Gerät wird ersetzt.',
        html: '<textarea class="save-paste" rows="4" placeholder="RB2:…" style="width:100%;font:12px/1.3 monospace;margin:8px 0;padding:8px;border-radius:8px;background:rgba(0,0,0,.35);color:#fff;border:1px solid rgba(255,255,255,.25)"></textarea>',
        buttons: [
          { label: 'Scegli file', de: 'Datei wählen', cls: 'btn-metal', close: false, onClick: function (close) {
            var inp = document.querySelector('.save-file');
            if (!inp) return;
            inp.value = '';
            inp.onchange = function () {
              var f = inp.files && inp.files[0]; if (!f) return;
              var rd = new FileReader();
              rd.onload = function () { if (apply(String(rd.result || ''))) close(); };
              rd.readAsText(f);
            };
            inp.click();
          } },
          { label: 'Carica codice', de: 'Code laden', cls: 'btn-cyan', close: false, onClick: function (close) {
            var ta = document.querySelector('.modal .save-paste');
            if (ta && apply(ta.value)) close();
          } },
          { label: 'Annulla', de: 'Abbrechen', cls: 'btn-metal' }
        ]
      });
      return m;
    },
    // vocab
    'voc-review': function () { startDeck('review'); },
    'voc-topic': function (a) { startDeck('topic', a.getAttribute('data-topic')); },
    'fc-flip': function (a) { if (!voc) return; voc.flipped = !voc.flipped; a.classList.toggle('flipped', voc.flipped); var b = q1('.fc-btns'); if (b) b.classList.toggle('ready', true); },
    'fc-ans': function (a) { answerFlashcard(a.getAttribute('data-ok') === '1'); },
    'voc-lesson': function (a) { go('lesson', { topic: a.getAttribute('data-topic'), back: { screen: 'vocab', params: {} } }); },
    'voc-exit': function () { voc = { mode: 'stats' }; renderVocab(); },
    // lesson
    'les-practice': function () { if (!les) return; startPractice(); },
    'les-ans': function (a) { answerLessonQuestion(parseInt(a.getAttribute('data-i'), 10)); },
    'les-next': function () { if (!les) return; if (les.ctl) { unmountQuestion(les.ctl); les.ctl = null; } les.qi++; if (les.qi >= les.n) { finishLessonPractice(); } else nextLessonQuestion(); },
    'voc-drill': function (a) { go('lesson', { topic: a.getAttribute('data-topic') || 'mix', drill: true, back: { screen: 'vocab', params: {} } }); },
    learn: function (a) { chooseLearn(a.getAttribute('data-val')); },
    'learn-open': function () { showLangChooser(); },
    // v13 difficulty: chooser cards, title chip / ultra badge, settings segment
    diff: function (a) { chooseDiff(a.getAttribute('data-val')); },
    'diff-open': function () { showDiffChooser(); },
    diffset: function (a) {
      var v = a.getAttribute('data-val');
      if (diffIds().indexOf(v) < 0) return;
      var was = diffId();
      diffSet(v); S().difficultyChosen = true; persist();
      showSettings();
      if (was !== v) {
        var p = diffProfile(v);
        RB.ui.toast('Modalità: ' + diffName(p, 'it'), 'Modus: ' + diffName(p, 'de'), { kind: 'info', es: 'Modo: ' + diffName(p, 'es') });
        if (v === 'ultra') { speak('Tung tung tung sahur!', true, { lang: 'it' }); buzz([30, 40, 30, 40, 60]); }
      }
    },
    learnset: function (a) {
      var v = a.getAttribute('data-val');
      if (RB.italian && RB.italian.setLearn) RB.italian.setLearn(v);
      persist(); applyRootClasses();
      showSettings();
      if (v === 'de') speak('Hallo! Wir lernen Deutsch.', true, { lang: 'de' }); else if (v === 'es') speak('¡Hola! Aprendemos español.', true, { lang: 'es' }); else speak('Ciao! Impariamo l\'italiano.', true, { lang: 'it' });
    },
    'les-again': function () { if (!les) return; les.phase = 'learn'; renderLesson(); var sc = q1('.les-scroll'); if (sc) sc.scrollTop = 0; }
  };

  // =================================================================== show
  function show(id, params) {
    if (!HAS_DOM) return;
    if (!ui.inited) init();
    params = params || {};
    // leaving a screen: clean transient state
    releaseAll();
    fvClose(true);
    hideOverlay(); hideQuiz();
    closeAllModals();
    clearToasts();
    cancelTag('screen');
    hud = null; gar = null; res = null;
    if (les && les.ctl) { unmountQuestion(les.ctl); les.ctl = null; }
    // leaving an exercise screen: its (feedback / listening) speech must not run on and keep the audio ducked
    if (les && id !== 'lesson') { try { if (RB.italian && RB.italian.stopSpeak) RB.italian.stopSpeak(); } catch (e) { /* ignore */ } }
    if (id !== 'lesson') les = null;
    if (id !== 'vocab') voc = null;
    ui.screen = id; ui.params = params;
    var el = document.createElement('div');
    el.className = 'screen scr-' + id + ' enter';
    ui.host.innerHTML = '';
    ui.host.appendChild(el);
    ui.scr = el;
    applyRootClasses();
    try {
      var fn = SCREENS[id];
      if (fn) fn(params);
      else renderMissing('Schermata sconosciuta: ' + id);
    } catch (e) {
      log(e);
      renderMissing('Errore: ' + (e && e.message ? e.message : e));
    }
    // things announced right before the screen change must survive it
    if (pendingRobbed) {
      if (id !== 'play' && ui.clock - pendingRobbed.t < 4) showRobbed(pendingRobbed.data);
      else pendingRobbed = null;
    }
    if (pendingCooked && id !== 'play') {
      var pc = pendingCooked; pendingCooked = null;
      later(0.6, function () { cookedToast(pc.n, pc.ph); }, 'screen');
    }
  }
  function renderMissing(msg) {
    ui.scr.innerHTML = '<div class="center-box plate accent scroll"><h2 class="h-stencil">Ops!</h2><p>' + esc(msg) + '</p>' +
      '<button class="btn" data-act="go" data-to="title">Menu</button></div>';
  }
  function topBar(title, titleDe, opts) {
    opts = opts || {};
    return '<header class="bar">' +
      (opts.noBack ? '' : '<button class="btn btn-metal btn-icon" data-act="back" aria-label="Indietro">' + ico('back') + '</button>') +
      '<div class="bar-title"><h1 class="h-stencil">' + esc(title) + '</h1>' + de(titleDe, 'bar-de') + '</div>' +
      (opts.right || '') + scrapChip() + '</header>';
  }

  // inventory (jackfruit → stew) + persistent wear, shown on title and map
  function statusStrip(cls) {
    var iv = inv(), w = wearOf();
    var wz = ZONES.map(function (z) {
      return '<span class="wz w' + wearLevel(w[z]) + '" title="' + esc(ZONE[z].it) + '">' + ico(ZONE[z].ico) + '<i>' + Math.round(w[z] * 100) + '%</i></span>';
    }).join('');
    return '<div class="status-strip' + (cls ? ' ' + cls : '') + '">' +
      '<span class="st-item st-jack" title="' + esc(PL('Frutta dal Fruttivendolo', 'Obst vom Obsthändler', 'Fruta de la frutería')) + '">' + ico('jack') + '<b>' + iv.jackfruit + '</b><small>/3</small></span>' +
      '<span class="st-item st-stew' + (iv.stew ? ' has' : '') + '" title="Lo stuffat di jackfruit di Nonna">' + ico('pot') + '<b>' + iv.stew + '</b><small>/' + stewMax() + '</small></span>' +
      '<span class="st-item st-wear" title="Usura">' + wz + '</span>' +
      '</div>';
  }
  function statusLegend() {
    var lg = P('La frutta si guadagna dal Fruttivendolo di Sliema: 3 frutti = 1 stuffat di Nonna (vegano!) · Usura: motore, ruote, telaio',
      'Obst verdienst du beim Obsthändler in Sliema: 3 Obst = 1 Portion Nonnas Eintopf (vegan!) · Verschleiß: Motor, Räder, Rahmen',
      'La fruta se gana en la frutería de Sliema: 3 frutas = 1 guiso de Nonna (¡vegano!) · Desgaste: motor, ruedas, cuadro');
    return '<div class="status-legend">' + esc(lg.main) + de(lg.help) + '</div>';
  }

  // ------------------------------------------------------------------ learning language chooser
  // Shown once before the title (also for old saves, with Italian preselected); later from the title
  // chip, the notebook or the settings.
  function learnChip() {
    var l = learn();
    return '<button class="learn-chip" data-act="learn-open" aria-label="Lingua">' + (l === 'de' ? '🇩🇪 Tedesco' : (l === 'es' ? '🇪🇸 Español' : '🇮🇹 Italiano')) +
      '<span class="de always">' + (l === 'de' ? 'Deutsch lernen' : (l === 'es' ? 'Spanisch lernen' : 'Italienisch lernen')) + '</span></button>';
  }
  function showLangChooser() {
    if (!HAS_DOM) return;
    if (!ui.inited) init();
    var cur = learn();
    var card = function (v, flag, big, sub, sub2) {
      return '<button class="lang-card' + (cur === v ? ' pre' : '') + '" data-act="learn" data-val="' + v + '">' +
        '<span class="lc-flag">' + flag + '</span><b class="lc-name">' + big + '</b><span class="lc-sub">' + sub + '</span><small class="lc-sub2">' + sub2 + '</small>' +
        (cur === v ? '<em class="lc-pre">✓</em>' : '') + '</button>';
    };
    openOverlay('lang',
      '<div class="lang-choose plate accent scroll">' +
        '<div class="hazard thin"></div>' +
        '<h2 class="lc-title">Cosa vuoi imparare?</h2><div class="lc-title2">Was willst du lernen?</div>' +
        '<div class="lc-cards lc-3">' +
          card('it', '🇮🇹', 'Italiano', 'für Deutschsprachige', 'Hilfe auf Deutsch · Malta · Italiano in sella') +
          card('de', '🇩🇪', 'Tedesco', 'per italofoni', 'Aiuto in italiano · Deutsch im Sattel') +
          card('es', '🇪🇸', 'Español', 'für Deutschsprachige', 'Hilfe auf Deutsch · Malta · Español en la bici') +
        '</div>' +
        '<small class="lc-foot">Puoi cambiarlo quando vuoi nelle impostazioni · Jederzeit in den Einstellungen änderbar</small>' +
      '</div>');
  }
  function chooseLearn(v) {
    v = langCode(v);
    if (RB.italian && RB.italian.setLearn) RB.italian.setLearn(v);
    else { S().learn = v; S().learnChosen = true; }
    persist();
    hideOverlay('lang');
    // a tap is a user gesture: the greeting also unlocks speech on iOS
    if (v === 'de') speak('Hallo! Los geht\'s!', true, { lang: 'de' }); else if (v === 'es') speak('¡Hola! ¡Vamos!', true, { lang: 'es' }); else speak('Ciao! Si parte!', true, { lang: 'it' });
    if (ui.screen === 'title' || ui.screen === 'settings' || ui.screen === 'vocab') go(ui.screen);
    // v13: first launch → right after the language, the difficulty
    if (!S().difficultyChosen) showDiffChooser();
  }

  // ------------------------------------------------------------------ v13 difficulty chooser
  // First launch (after the language), from the title chip and from the settings. data-act="diff" data-val=<id>.
  function diffCardHTML(id, cur) {
    var p = diffProfile(id), np = P(p.name || {}), dp = P(p.desc || {});
    var mul = num(p.reward, 1);
    return '<button class="diff-card d-' + esc(id) + (cur === id ? ' pre' : '') + '" data-act="diff" data-val="' + esc(id) + '" style="--dc:' + esc(p.color || '#43f3ff') + '">' +
      '<span class="dc-ico">' + esc(p.icon || (DIFF_FB[id] && DIFF_FB[id].icon) || '★') + '</span>' +
      '<b class="dc-name">' + esc(np.main) + '</b>' + (np.help && np.help.toLowerCase() !== String(np.main).toLowerCase() ? '<span class="dc-help">' + esc(np.help) + '</span>' : '') +
      '<small class="dc-desc">' + esc(dp.main || '') + (dp.help ? '<span class="de always">' + esc(dp.help) + '</span>' : '') + '</small>' +
      '<em class="dc-mul">' + ico('gear') + diffMulTxt(mul) + '</em>' +
      (cur === id ? '<i class="lc-pre">✓</i>' : '') + '</button>';
  }
  function showDiffChooser() {
    if (!HAS_DOM) return;
    if (!ui.inited) init();
    var cur = S().difficultyChosen ? diffId() : 'normale';     // first launch: Normale preselected
    var ids = diffIds();
    openOverlay('diff',
      '<div class="diff-choose plate accent scroll">' +
        '<div class="hazard thin"></div>' +
        '<h2 class="lc-title">Quanto vuoi soffrire?</h2><div class="lc-title2">Wie schwer soll es sein?' + (learn() === 'es' ? ' · ¿Cuánto quieres sufrir?' : '') + '</div>' +
        '<div class="dc-cards">' + ids.map(function (id) { return diffCardHTML(id, cur); }).join('') + '</div>' +
        '<small class="lc-foot">Più difficile = più rottami · Schwerer = mehr Schrott · Cambiabile nelle impostazioni · In den Einstellungen änderbar</small>' +
      '</div>');
    // keyboard: the preselected card already carries the focus ring
    if (KB.on) { var pre = q1('.ov-diff .diff-card.pre', ui.ovLayer); if (pre) kbSetFocus(pre); }
  }
  function chooseDiff(v) {
    var ids = diffIds();
    if (ids.indexOf(v) < 0) v = 'normale';
    var was = S().difficultyChosen ? diffId() : null;
    diffSet(v);
    S().difficultyChosen = true;
    persist();
    hideOverlay('diff');
    var p = diffProfile(v);
    sfx('buy'); buzz(v === 'ultra' ? [30, 40, 30, 40, 60] : 20);
    if (v === 'ultra') speak('Tung tung tung sahur!', true, { lang: 'it' });
    if (was !== v) RB.ui.toast('Modalità: ' + diffName(p, 'it'), 'Modus: ' + diffName(p, 'de'), { kind: 'info', es: 'Modo: ' + diffName(p, 'es') });
    if (ui.screen === 'title' || ui.screen === 'settings') go(ui.screen);
  }
  // compact colored mode chip (title, HUD, results)
  function diffChip(cls, act, forId) {
    var id = forId || diffId(), p = diffProfile(id);
    var tag = act ? 'button' : 'span';
    return '<' + tag + ' class="diff-chip d-' + esc(id) + (cls ? ' ' + cls : '') + '"' + (act ? ' data-act="' + act + '"' : '') + ' style="--dc:' + esc(p.color || '#43f3ff') + '" title="' + esc(diffName(p, 'it')) + '">' +
      '<i>' + esc(p.icon || '') + '</i>' + esc(diffShort(p)) + '</' + tag + '>';
  }

  // ------------------------------------------------------------------ title
  function titleDiffBlock() {
    var id = diffId(), h = '<div class="title-diff">' + diffChip('on-title', 'diff-open');
    var ub = ultraBosses();
    if (ub > 0) {
      var lp = P('Leggenda del Sahur', 'Sahur-Legende', 'Leyenda del Sahur');
      h += '<span class="sahur-legend" title="Ultra Boss ×' + ub + '">🥁 <b>' + esc(lp.main) + '</b>' + (lp.help ? '<span class="de always">' + esc(lp.help) + '</span>' : '') + (ub > 1 ? '<em>×' + ub + '</em>' : '') + '</span>';
    }
    h += '</div>';
    if (id === 'ultra') {
      h += '<button class="ultra-badge" data-act="diff-open"><span class="ub-drum">🥁</span><b>ULTRA BOSS<br>TUNG TUNG SAHUR</b><span class="ub-drum r">🥁</span>' +
        '<small class="de always">' + (learn() === 'es' ? 'Ultra Boss Tung Tung Sahur · ¡locura total!' : 'Ultra-Modus · purer Wahnsinn') + '</small></button>';
    }
    return h;
  }
  function showTitle() {
    var list = levelList();
    var words = 0; try { words = RB.italian.stats().seen || 0; } catch (e) { words = 0; }
    var nx = nextOpenLevel();
    var nxLine = nx ? ('Prossima tappa: ' + nx.place) : (list.length ? 'Tutte le tappe completate!' : '');
    var bossCount = 0, bossWon = 0;
    list.forEach(function (l) { var bt = bossTypeOf(l); if (bt) { bossCount++; if (bossBeaten(bt)) bossWon++; } });
    var shopOpen = hasTrips() && !!(RB.save && RB.save.atOfficina);
    ui.scr.innerHTML =
      '<div class="title-top">' + (RB.story ? '<button class="chip story-chip" data-act="story">' + ico('book') + ' Storia' + de('Geschichte') + '</button>' : '') + scrapChip() + '</div>' +
      '<div class="title-grid">' +
        '<div class="logo-block">' +
          '<div class="logo" aria-label="Ruggine e Benzina"><span class="logo-l1">RUGGINE</span><span class="logo-amp">&amp;</span><span class="logo-l2">BENZINA</span></div>' +
          (learn() === 'de' ? '<div class="tagline">Malta · Tedesco in sella</div>' + de('Malta · Deutsch im Sattel', 'tagline-de')
            : learn() === 'es' ? '<div class="tagline">Malta · Español en la bici</div>' + de('Malta · Spanisch im Sattel', 'tagline-de')
            : '<div class="tagline">Malta · Italiano in sella</div>' + de('Malta · Italienisch im Sattel', 'tagline-de')) +
          learnChip() +
          titleDiffBlock() +
          '<div class="hazard"></div>' +
          '<div class="title-stats">' +
            '<span>' + ico('star') + totalStars() + '/' + (list.length * 3) + '</span>' +
            '<span>' + ico('flag') + doneCount() + '/' + list.length + '</span>' +
            '<span>' + ico('book') + words + ' parole</span>' +
            (bossCount ? '<span>' + ico('crest') + bossWon + '/' + bossCount + '</span>' : '') +
          '</div>' +
          statusStrip('on-title') +
        '</div>' +
        '<nav class="menu">' +
          '<button class="btn btn-big btn-fire" data-act="play">' + ico('play') + ' Gioca' + de('Spielen') + (nxLine ? '<small class="btn-sub">' + esc(nxLine) + '</small>' : '') + '</button>' +
          '<button class="btn btn-metal" data-act="go" data-to="garage">' + ico('wrench') + (shopOpen ? ' Officina' : ' Garage') + de(shopOpen ? 'Werkstatt (offen)' : 'Garage') + '</button>' +
          '<button class="btn btn-cyan" data-act="go" data-to="vocab">' + ico('book') + ' Il mio quaderno' + de('Mein Vokabelheft') + '</button>' +
          '<button class="btn btn-metal" data-act="go" data-to="settings">' + ico('cog') + ' Impostazioni' + de('Einstellungen') + '</button>' +
        '</nav>' +
      '</div>';
    if (!S().learnChosen) { showLangChooser(); return; }
    if (!S().difficultyChosen) { showDiffChooser(); return; }
    if (maybePunish()) return;
    if (!greeted && doneCount() === 0) {
      greeted = true;
      later(0.9, function () {
        if (ui.screen === 'title') RB.ui.toast('Ciao, tesoro! Sono Nonna Carmela. Ti aspetto a Sliema!', 'Hallo, Schatz! Ich bin Nonna Carmela. Ich warte in Sliema auf dich!', { kind: 'radio' });
      }, 'screen');
    }
  }

  // ------------------------------------------------------------------ map
  // island outlines in the 100x100 map box (Gozo top-left, Malta bottom-right)
  var MALTA = [[40.5, 44.6], [42.5, 42.8], [46, 43.2], [49, 44.6], [50.6, 46.6], [50, 48.4], [52.6, 48], [55, 46.4], [57.6, 47.2], [58.6, 49.8],
    [60.4, 50.6], [61.2, 48.6], [63.6, 49.4], [64.8, 51.2], [66.6, 50.8], [70.5, 52], [74.5, 53.6], [77.6, 54.6], [80, 55.3], [80.6, 57.3],
    [79.6, 58.6], [81.8, 58.8], [84.2, 59.6], [87.2, 61.3], [86.6, 62.9], [83.4, 63.6], [82.2, 64.6], [84.2, 64.9], [86.2, 64.2], [87.6, 64.5],
    [89, 63.4], [90.6, 65], [92, 68.5], [93.6, 72.5], [94, 76], [95.6, 79.4], [94.8, 82], [92.8, 81.2], [91.8, 83.6], [92.2, 86], [89.6, 87.4],
    [86, 89.6], [81, 91.6], [76, 92.6], [72, 93.4], [67.5, 92], [63.4, 90], [59.6, 86.4], [56.4, 82.6], [53.4, 78.4], [52.2, 73.4], [50.2, 69],
    [48.8, 64.6], [46.8, 60.6], [46.4, 57.4], [44.8, 53.8], [43.6, 50.4], [42.6, 47.6]];
  var GOZO = [[5, 18], [6.2, 15.2], [9, 13.2], [13, 12], [17, 11.6], [21, 12.4], [22.4, 13.6], [24, 12.8], [27.6, 13.8], [30.6, 15.2], [33.4, 17.6],
    [35.6, 21], [35, 24.6], [33, 27.2], [30, 28.8], [26, 30], [21, 30.4], [16.4, 29.6], [12.2, 27.6], [8.4, 25], [5.6, 22.4], [3.8, 20.2]];
  var COMINO = [[38.4, 37.6], [39.6, 36], [42, 35.6], [43.8, 36.8], [44, 38.8], [42.4, 40.2], [40, 40], [38.8, 39.2]];

  function smoothClosed(pts) {
    var n = pts.length, f = function (v) { return v.toFixed(2); };
    var d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
    }
    return d + 'Z';
  }
  function mapSVG(list) {
    var islands = [smoothClosed(MALTA), smoothClosed(GOZO), smoothClosed(COMINO)];
    var islets = '<circle cx="3" cy="18.4" r=".7"/><circle cx="37.4" cy="38.7" r=".7"/><circle cx="57.4" cy="45.6" r=".55"/><circle cx="66.2" cy="96.4" r=".7"/>';
    var r = (RB.util && RB.util.rng) ? RB.util.rng(1312) : Math.random;
    var w1 = '', w2 = '';
    for (var i = 0; i < 46; i++) {
      var x = 2 + r() * 94, y = 3 + r() * 94;
      var p = '<path d="M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'q.9 -.8 1.8 0t1.8 0"/>';
      if (i % 2) w1 += p; else w2 += p;
    }
    var grid = '';
    for (var g = 10; g < 100; g += 10) grid += '<path d="M' + g + ' 0V100M0 ' + g + 'H100"/>';
    // route between levels in order
    var route = '';
    for (var k = 1; k < list.length; k++) {
      var a = posOf(list[k - 1]), b = posOf(list[k]);
      if (!a || !b) continue;
      var done = levelSave(list[k - 1].id).done;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1, bend = Math.min(8, len * 0.18);
      route += '<path class="route' + (done ? ' done' : '') + '" d="M' + a.x + ' ' + a.y + 'Q' + (mx - dy / len * bend).toFixed(2) + ' ' + (my + dx / len * bend).toFixed(2) + ' ' + b.x + ' ' + b.y + '"/>';
    }
    return '<svg class="map-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="mSea" cx="55%" cy="50%" r="75%"><stop offset="0" stop-color="#1f8a92" stop-opacity=".82"/><stop offset=".65" stop-color="#11505a" stop-opacity=".86"/><stop offset="1" stop-color="#082128" stop-opacity=".94"/></radialGradient>' +
        '<linearGradient id="mLand" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#f3d08a"/><stop offset=".55" stop-color="#d9a55a"/><stop offset="1" stop-color="#a8702f"/></linearGradient>' +
        '<pattern id="mHatch" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V1.6" stroke="#7a4a1c" stroke-width=".3" opacity=".28"/></pattern>' +
      '</defs>' +
      '<rect width="100" height="100" rx="2.5" fill="url(#mSea)"/>' +
      '<g class="map-grid">' + grid + '</g>' +
      '<g class="waves w1">' + w1 + '</g><g class="waves w2">' + w2 + '</g>' +
      '<g class="shallows">' + islands.map(function (d) { return '<path d="' + d + '"/>'; }).join('') + '<g>' + islets + '</g></g>' +
      '<g class="land">' + islands.map(function (d) { return '<path d="' + d + '"/>'; }).join('') + '<g>' + islets + '</g></g>' +
      '<g class="hatch">' + islands.map(function (d) { return '<path d="' + d + '"/>'; }).join('') + '</g>' +
      '<path class="ferry" d="M40.6 45.2Q36.5 40 37.2 35.4T33.4 27.6"/>' +
      '<g class="map-labels">' +
        '<text x="19.5" y="8.6" class="lbl-island">GĦAWDEX · GOZO</text>' +
        '<text x="49.5" y="34.2" class="lbl-small">KEMMUNA</text>' +
        '<text x="76" y="78.5" class="lbl-island lbl-malta">MALTA</text>' +
        '<text x="22" y="58" class="lbl-sea">MARE</text><text x="22" y="61.6" class="lbl-sea">MEDITERRANEO</text>' +
        '<text x="35.2" y="33" class="lbl-tiny">traghetto</text>' +
      '</g>' +
      '<g class="compass" transform="translate(12 84)"><circle r="5.4"/><path d="M0 -6.8 1.3 -1.3 6.8 0 1.3 1.3 0 6.8 -1.3 1.3 -6.8 0 -1.3 -1.3Z"/><path class="cn" d="M0 -6.8 1.3 -1.3 0 0 -1.3 -1.3Z"/><text y="-7.6">N</text></g>' +
      '<g class="routes">' + route + '</g>' +
      '</svg>';
  }
  // v12: the underside of the map — Malta di Sotto. Dark rock, the island outline seen from below, and the
  // tunnels between the levels glowing like rust veins (static SVG + one CSS pulse: cheap on iPhone).
  function mapSVGUnder(list) {
    var islands = [smoothClosed(MALTA), smoothClosed(GOZO), smoothClosed(COMINO)];
    var r = (RB.util && RB.util.rng) ? RB.util.rng(4521) : Math.random;
    var specks = '', i;
    for (i = 0; i < 70; i++) specks += '<circle cx="' + (2 + r() * 96).toFixed(1) + '" cy="' + (2 + r() * 96).toFixed(1) + '" r="' + (0.2 + r() * 0.5).toFixed(2) + '"/>';
    var veins = '';
    for (i = 0; i < 14; i++) {
      var x = 44 + r() * 50, y = 48 + r() * 44;
      veins += '<path d="M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'q' + (r() * 6 - 3).toFixed(1) + ' ' + (r() * 4 - 2).toFixed(1) + ' ' + (r() * 10 - 5).toFixed(1) + ' ' + (r() * 6 - 3).toFixed(1) + '"/>';
    }
    var route = '', glowR = '';
    for (var k = 1; k < list.length; k++) {
      var a = posOf(list[k - 1]), b = posOf(list[k]);
      if (!a || !b) continue;
      var done = levelSave(list[k - 1].id).done;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1, bend = Math.min(6, len * 0.22) * (k % 2 ? 1 : -1);
      var d = 'M' + a.x + ' ' + a.y + 'Q' + (mx - dy / len * bend).toFixed(2) + ' ' + (my + dx / len * bend).toFixed(2) + ' ' + b.x + ' ' + b.y;
      glowR += '<path d="' + d + '"/>';
      route += '<path class="tunnel' + (done ? ' done' : '') + '" d="' + d + '"/>';
    }
    // the entry: from the collapsed quay of the Grand Harbour down to the first tunnel
    var gh = posOf(levelById('grand_harbour')), f0 = posOf(list[0]);
    if (gh && f0) { glowR += '<path d="M' + gh.x + ' ' + gh.y + 'L' + f0.x + ' ' + f0.y + '"/>'; route += '<path class="tunnel shaft" d="M' + gh.x + ' ' + gh.y + 'L' + f0.x + ' ' + f0.y + '"/>'; }
    var spiral = 'M0 0';
    for (i = 1; i < 40; i++) { var an = i * 0.45, rr = i * 0.09; spiral += 'L' + (Math.cos(an) * rr).toFixed(2) + ' ' + (Math.sin(an) * rr).toFixed(2); }
    return '<svg class="map-svg map-under" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="uRock" cx="70%" cy="70%" r="80%"><stop offset="0" stop-color="#2a1a14"/><stop offset=".55" stop-color="#160e0c"/><stop offset="1" stop-color="#07050a"/></radialGradient>' +
        '<radialGradient id="uCore" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff6a2a" stop-opacity=".55"/><stop offset="1" stop-color="#ff6a2a" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<rect width="100" height="100" rx="2.5" fill="url(#uRock)"/>' +
      '<g fill="#3a2a22" opacity=".7">' + specks + '</g>' +
      '<g fill="none" stroke="#4a2a1c" stroke-width=".35" opacity=".8">' + veins + '</g>' +
      '<g class="under-isl" fill="#1c1412" stroke="#6a3a22" stroke-width=".45" stroke-dasharray="1.2 .8">' + islands.map(function (d2) { return '<path d="' + d2 + '"/>'; }).join('') + '</g>' +
      '<circle cx="82" cy="72" r="9" fill="url(#uCore)"/>' +
      '<path d="' + spiral + '" transform="translate(82 72)" fill="none" stroke="#b5482a" stroke-width=".45" opacity=".75"/>' +
      '<g class="map-labels">' +
        '<text x="50" y="8.6" class="lbl-island lbl-under">MALTA DI SOTTO</text>' +
        '<text x="19.5" y="40" class="lbl-small lbl-under2">roccia · Gozo</text>' +
        '<text x="82" y="85" class="lbl-small lbl-under2">RUGGINE MADRE</text>' +
      '</g>' +
      '<g class="tunnel-glow" fill="none" stroke="#ff7a2a" stroke-width="2.2" stroke-linecap="round" opacity=".22">' + glowR + '</g>' +
      '<g class="routes tunnels" fill="none" stroke-linecap="round">' + route + '</g>' +
      '</svg>';
  }
  // world 3: the sky map — Malta torn into floating chunks above the clouds, the Arca looming in the corner,
  // chain lines between the levels (static SVG + one slow CSS drift: cheap on iPhone)
  function mapSVGSky(list) {
    var r = (RB.util && RB.util.rng) ? RB.util.rng(7731) : Math.random;
    var clouds = '', chunks = '', i;
    for (i = 0; i < 16; i++) {
      var cx = r() * 100, cy = 8 + r() * 90, w = 8 + r() * 16;
      clouds += '<ellipse cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" rx="' + w.toFixed(1) + '" ry="' + (w * 0.28).toFixed(1) + '"/>';
    }
    // a floating rock chunk under every level (the pins sit on them)
    list.forEach(function (l, k) {
      var pp = posOf(l); if (!pp) return;
      var w2 = 5.5 + (k % 3) * 1.2, x = pp.x, y = pp.y + 1.2;
      chunks += '<path class="sk-rock" d="M' + (x - w2).toFixed(1) + ' ' + y.toFixed(1) + 'L' + (x + w2).toFixed(1) + ' ' + y.toFixed(1) +
        'L' + (x + w2 * 0.45).toFixed(1) + ' ' + (y + 3.2).toFixed(1) + 'L' + (x + 0.6).toFixed(1) + ' ' + (y + 6.4 + (k % 2) * 1.5).toFixed(1) +
        'L' + (x - w2 * 0.5).toFixed(1) + ' ' + (y + 3.6).toFixed(1) + 'Z"/>' +
        '<path class="sk-grass" d="M' + (x - w2).toFixed(1) + ' ' + y.toFixed(1) + 'h' + (w2 * 2).toFixed(1) + '"/>';
    });
    var route = '';
    for (var k = 1; k < list.length; k++) {
      var a = posOf(list[k - 1]), b = posOf(list[k]);
      if (!a || !b) continue;
      var done = levelSave(list[k - 1].id).done;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + 3;
      route += '<path class="sk-chain' + (done ? ' done' : '') + '" d="M' + a.x + ' ' + a.y + 'Q' + mx.toFixed(2) + ' ' + my.toFixed(2) + ' ' + b.x + ' ' + b.y + '"/>';
    }
    return '<svg class="map-svg map-sky" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b5c9e"/><stop offset=".55" stop-color="#7fb4e0"/><stop offset="1" stop-color="#f4c48a"/></linearGradient>' +
        '<radialGradient id="skySun" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff3c4" stop-opacity=".95"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<rect width="100" height="100" rx="2.5" fill="url(#skyG)"/>' +
      '<circle cx="16" cy="16" r="13" fill="url(#skySun)"/>' +
      '<g class="sk-arca"><path d="M62 9 L98 6 L98 20 L90 24 L70 24 L60 17Z"/><path d="M72 6v-3M80 5v-4M88 5v-3" stroke-width=".8"/>' +
        '<circle cx="84" cy="15" r="2" class="sk-core"/></g>' +
      '<g class="sk-clouds far">' + clouds + '</g>' +
      '<g class="sk-chunks">' + chunks + '</g>' +
      '<g class="map-labels">' +
        '<text x="50" y="96" class="lbl-island lbl-sky">MALTA NEL CIELO</text>' +
        '<text x="80" y="29" class="lbl-small lbl-sky2">L\'ARCA DELLA RUGGINE</text>' +
      '</g>' +
      '<g class="routes sk-routes" fill="none" stroke-linecap="round">' + route + '</g>' +
      '</svg>';
  }
  // the Fruttivendolo (greengrocer) of Sliema, next to Nonna: always open, on the world-1 map
  var FRUTTI_FALLBACK = { name: { it: 'Il Fruttivendolo', de: 'Der Obsthändler', es: 'La frutería' }, place: 'Sliema', mapPos: { x: 76, y: 61 } };
  function fruttiInfo() {
    var f = RB.fruttivendolo, st = null;
    try { st = f && typeof f.state === 'function' ? f.state() : null; } catch (e) { st = null; }
    return { name: (st && st.name) || FRUTTI_FALLBACK.name, place: FRUTTI_FALLBACK.place, mapPos: (f && f.mapPos) || FRUTTI_FALLBACK.mapPos };
  }
  function posOf(l) {
    if (!l || !l.mapPos) return null;
    var x = +l.mapPos.x, y = +l.mapPos.y;
    if (!isFinite(x) || !isFinite(y)) return null;
    return { x: clamp(x, 0, 100), y: clamp(y, 0, 100) };
  }
  // spread pins that sit too close (display only; a leader line points to the real spot).
  // D = minimum distance in map units, win = visible window {x0,y0,x1,y1} the pins must stay in.
  function relaxPins(pts, D, win) {
    pts = pts.map(function (p) { return { x: p.x, y: p.y }; });
    var m = D * 0.55;
    for (var it = 0; it < 60; it++) {
      for (var i = 0; i < pts.length; i++) {
        for (var j = i + 1; j < pts.length; j++) {
          var dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < D) {
            if (d < 0.01) { dx = Math.cos(i * 2.4 + j); dy = Math.sin(i * 2.4 + j); d = 1; }
            var push = (D - d) / 2 * 0.5;
            pts[i].x -= dx / d * push; pts[i].y -= dy / d * push;
            pts[j].x += dx / d * push; pts[j].y += dy / d * push;
          }
        }
      }
      for (var k = 0; k < pts.length; k++) {
        pts[k].x = clamp(pts[k].x, Math.min(win.x0 + m, win.x1), Math.max(win.x1 - m, win.x0));
        pts[k].y = clamp(pts[k].y, Math.min(win.y0 + m, win.y1), Math.max(win.y1 - m * 1.5, win.y0));
      }
    }
    return pts;
  }
  // zoom window for a set of map points: {s, X, Y} for transform translate(X%, Y%) scale(s) (origin 0 0)
  function zoomFor(pts) {
    if (!pts.length) return { s: 1, X: 0, Y: 0 };
    var x0 = 100, y0 = 100, x1 = 0, y1 = 0;
    pts.forEach(function (p) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
    var pad = 9, w = (x1 - x0) + pad * 2, h = (y1 - y0) + pad * 2.4;
    var s = clamp(Math.min(100 / w, 100 / h), 1, 2.8);
    s = Math.round(s * 100) / 100;
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + pad * 0.2;
    var X = clamp(50 - cx * s, 100 - 100 * s, 0), Y = clamp(50 - cy * s, 100 - 100 * s, 0);
    return { s: s, X: X, Y: Y };
  }
  function officinaRow() {
    var off = officinaInfo(), sc = scrapNow();
    var open = hasTrips() && !!(RB.save && RB.save.atOfficina);
    var w = wearOf(), worn = wearMax(w) >= 0.5;
    var sub = open ? 'Sei da Ġużè: entra!' : (hasTrips() ? 'Porti ' + sc + ' rottami · attento ai pirati!' : 'Compra, potenzia, ripara');
    var subDe = open ? 'Du bist bei Ġużè: komm rein!' : (hasTrips() ? 'Du hast ' + sc + ' Schrott dabei · Achtung, Piraten!' : 'Kaufen, aufrüsten, reparieren');
    return '<button class="off-row' + (open ? ' open' : '') + (worn ? ' urgent' : '') + '" data-act="officina">' +
      '<span class="off-ico">' + ico('wrench') + '</span>' +
      '<span class="off-txt"><b>' + (open ? 'Entra in officina' : 'Vai dal meccanico') + '</b>' + de(open ? 'In die Werkstatt' : 'Zum Mechaniker fahren') +
        '<small>' + esc(sub) + '</small>' + de(subDe, 'off-sub-de') + '</span>' +
      '<span class="off-risk">' + ico(open ? 'play' : 'skull') + '</span></button>';
  }
  // =================================================================== Il Fruttivendolo (fruit vocabulary stall in Sliema, near Nonna)
  // A hub in the style of the café (story.js): pot progress, tier badges, streak and one question card at a time.
  // Driven by RB.fruttivendolo (core.js). Without it the pin only shows a toast. The UI never calls RB.italian.answer:
  // RB.fruttivendolo.answer() does it (one SRS update per answer). Plain DOM + CSS gradients (no canvas): cheap on iPhone.
  var FV_TIERS = {
    1: { it: 'Frutta di casa', de: 'Obst von zu Hause', es: 'Fruta de casa' },
    2: { it: 'Frutta di stagione', de: 'Obst der Saison', es: 'Fruta de temporada' },
    3: { it: 'Esotica e maltese', de: 'Exotisch & maltesisch', es: 'Exótica y maltesa' }
  };
  var FV_GAIN = { 1: 1, 2: 2, 3: 4 }, FV_NEED = { 2: 10, 3: 12 };
  var fv = null;     // { el, q, ctl, answered, last }
  function fvApi() {
    var f = RB.fruttivendolo;
    return f && typeof f.state === 'function' && typeof f.question === 'function' && typeof f.answer === 'function' ? f : null;
  }
  function fvState() { var f = fvApi(); if (!f) return null; try { return f.state() || null; } catch (e) { log(e); return null; } }
  function fvTierName(t) {
    var f = RB.fruttivendolo, n = null;
    try { n = f && typeof f.tierName === 'function' ? f.tierName(t) : null; } catch (e) { n = null; }
    return n && (n.it || n.de) ? n : (FV_TIERS[t] || FV_TIERS[1]);
  }
  function fvGain(t) { var g = RB.fruttivendolo && RB.fruttivendolo.gain; return (g && g[t]) || FV_GAIN[t] || 1; }
  function fvNeed(t) { var g = RB.fruttivendolo && RB.fruttivendolo.tierNeed; return (g && g[t]) || FV_NEED[t] || 10; }
  function fruttiRow() {
    var fi = fruttiInfo(), st = fvState(), nm = P(fi.name);
    var per = (st && st.perStew) || 3;
    var sub = st ? P('Frutta ' + num(st.jackfruit) + '/' + per + ' · stuffat ' + num(st.stew) + '/' + (st.stewMax || stewMax()) + ' · serie ' + num(st.streak),
                     'Obst ' + num(st.jackfruit) + '/' + per + ' · Eintopf ' + num(st.stew) + '/' + (st.stewMax || stewMax()) + ' · Serie ' + num(st.streak),
                     'Fruta ' + num(st.jackfruit) + '/' + per + ' · guiso ' + num(st.stew) + '/' + (st.stewMax || stewMax()) + ' · racha ' + num(st.streak))
                 : P('Impara la frutta per lo stuffat di Nonna', 'Lerne Obst für Nonnas Eintopf', 'Aprende la fruta para el guiso de Nonna');
    return '<button class="off-row frutti-row" data-act="frutti">' +
      '<span class="off-ico fv-ico">' + ico('jack') + '</span>' +
      '<span class="off-txt"><b>' + esc(nm.main) + '</b>' + de(nm.help) + '<small>' + esc(sub.main) + '</small>' + de(sub.help, 'off-sub-de') + '</span>' +
      '<span class="off-risk">' + ico('play') + '</span></button>';
  }
  function fvPlayable(q) {
    return !!q && (q.kind === 'pairs' ? !!(q.pairs && q.pairs.length) : (q.kind === 'order' ? !!(q.tiles && q.tiles.length) : !!(q.opts && q.opts.length)));
  }
  function fvOpen() {
    if (!HAS_DOM) return;
    if (!ui.inited) init();
    var f = fvApi(), avail = !!f;
    if (f && typeof f.available === 'function') { try { avail = !!f.available(); } catch (e) { avail = false; } }
    if (!avail) {
      RB.ui.toast('Il Fruttivendolo è chiuso: oggi niente frutta.', 'Der Obsthändler hat heute zu: kein Obst.', { kind: 'info', es: 'La frutería está cerrada: hoy no hay fruta.' });
      return;
    }
    fvClose(true);
    var el = document.createElement('div');
    el.className = 'fv-layer';
    ui.rootEl.appendChild(el);
    fv = { el: el, q: null, ctl: null, answered: false, last: null };
    if (ui.rootEl.classList) ui.rootEl.classList.add('fv-on');
    sfx('click');
    fvNext();
  }
  function fvClose(silent) {
    if (!fv) return;
    var f = fv; fv = null;
    if (f.ctl) unmountQuestion(f.ctl);
    try { if (RB.italian && RB.italian.stopSpeak) RB.italian.stopSpeak(); } catch (e) { /* ignore */ }
    if (f.el && f.el.parentNode) f.el.parentNode.removeChild(f.el);
    if (ui.rootEl && ui.rootEl.classList) ui.rootEl.classList.remove('fv-on');
    if (KB.el && f.el && within(f.el, KB.el)) kbSetFocus(null);
    if (!silent && ui.screen === 'map') { try { renderMapChapter(); } catch (e) { log(e); } }   // fruit / stew counts on the row
  }
  function fvNext() {
    if (!fv) return;
    if (fv.ctl) { unmountQuestion(fv.ctl); fv.ctl = null; }
    var q = null;
    try { q = RB.fruttivendolo.question(); } catch (e) { log(e); q = null; }
    fv.q = fvPlayable(q) ? q : null; fv.answered = false; fv.last = null;
    fvRender();
  }
  // pot (fruit x/3 + point pips), tier badges, streak
  function fvStatsHTML() {
    var st = fvState() || {};
    var per = st.perStew || 3, jf = num(st.jackfruit), ptsPer = st.ptsPer || 4, pts = num(st.pts), tier = clamp(st.tier || 1, 1, 3);
    var fruit = '', pips = '', i;
    for (i = 0; i < per; i++) fruit += '<i class="fv-fruit' + (i < jf ? ' on' : '') + '">' + ico('jack') + '</i>';
    for (i = 0; i < ptsPer; i++) pips += '<i class="' + (i < pts ? 'on' : '') + '"></i>';
    var potT = P('Frutta per lo stuffat', 'Obst für den Eintopf', 'Fruta para el guiso');
    var nextT = P('Prossimo frutto: ' + pts + '/' + ptsPer + ' punti', 'Nächstes Obst: ' + pts + '/' + ptsPer + ' Punkte', 'Próxima fruta: ' + pts + '/' + ptsPer + ' puntos');
    var stewT = P('Stuffat pronti: ' + num(st.stew) + '/' + (st.stewMax || stewMax()), 'Eintopf fertig: ' + num(st.stew) + '/' + (st.stewMax || stewMax()), 'Guisos listos: ' + num(st.stew) + '/' + (st.stewMax || stewMax()));
    var pot = '<div class="fv-pot">' +
      '<div class="fv-pot-h"><b>' + esc(potT.main) + '</b>' + de(potT.help) + '</div>' +
      '<div class="fv-pot-row"><span class="fv-fruits">' + fruit + '</span><b class="fv-jf">' + jf + '<small>/' + per + '</small></b></div>' +
      '<div class="fv-pts" aria-label="' + esc(nextT.main) + '">' + pips + '</div>' +
      '<small class="fv-ptxt">' + esc(nextT.main) + '</small>' + de(nextT.help) +
      '<div class="fv-stew' + (num(st.stew) > 0 ? ' has' : '') + '">' + ico('pot') + '<span>' + esc(stewT.main) + de(stewT.help) + '</span></div>' +
      '</div>';
    var nt = st.nextTier || null, tiers = '';
    for (var t = 1; t <= 3; t++) {
      var open = t <= tier, cur = t === tier, nm = P(fvTierName(t)), extra = '';
      if (!open && nt && nt.tier === t) {
        var need = num(nt.need) || fvNeed(t), have = Math.min(need, num(nt.have)), prev = fvTierName(t - 1);
        var pt = P(have + '/' + need + ' giuste: ' + (prev.it || ''), have + '/' + need + ' richtig: ' + (prev.de || prev.it || ''), have + '/' + need + ' correctas: ' + (prev.es || prev.it || ''));
        extra = '<span class="fv-tbar"><i style="width:' + Math.round(have / Math.max(1, need) * 100) + '%"></i></span><small>' + esc(pt.main) + '</small>' + de(pt.help);
      } else if (!open) {
        var lt = P('Si apre dopo il livello ' + (t - 1), 'Öffnet nach Stufe ' + (t - 1), 'Se abre tras el nivel ' + (t - 1));
        extra = '<small>' + esc(lt.main) + '</small>' + de(lt.help);
      }
      tiers += '<div class="fv-tier t' + t + (open ? ' open' : ' locked') + (cur ? ' cur' : '') + '">' +
        '<span class="fv-tn">' + (open ? esc(t) : ico('lock')) + '</span>' +
        '<span class="fv-tt"><b>' + esc(nm.main) + '</b>' + de(nm.help) + extra + '</span>' +
        '<span class="fv-tg">+' + fvGain(t) + '</span></div>';
    }
    var f = RB.fruttivendolo || {}, every = f.streakEvery || 5, bon = f.streakBonus || 2, sk = num(st.streak);
    var skT = P('Serie ' + sk + ' · record ' + num(st.best), 'Serie ' + sk + ' · Rekord ' + num(st.best), 'Racha ' + sk + ' · récord ' + num(st.best));
    var skH = P('Ogni ' + every + ' giuste di fila: +' + bon + ' punti bonus', 'Alle ' + every + ' richtigen in Folge: +' + bon + ' Bonuspunkte', 'Cada ' + every + ' aciertos seguidos: +' + bon + ' puntos extra');
    var dots = '';
    for (i = 0; i < every; i++) dots += '<i class="' + (i < sk % every || (sk > 0 && sk % every === 0) ? 'on' : '') + '"></i>';
    var streak = '<div class="fv-streak' + (sk >= every ? ' hot' : '') + '">' + ico('flame') + '<span><b>' + esc(skT.main) + '</b>' + de(skT.help) +
      '<span class="fv-sdots">' + dots + '</span><small>' + esc(skH.main) + '</small>' + de(skH.help) + '</span></div>';
    return pot + '<div class="fv-tiers">' + tiers + '</div>' + streak;
  }
  function fvRender() {
    if (!fv || !fv.el) return;
    var fi = fruttiInfo(), nm = P(fi.name);
    var sub = P(fi.place + ' · la frutta per lo stuffat di Nonna', fi.place + ' · Obst für Nonnas Eintopf', fi.place + ' · fruta para el guiso de Nonna');
    var backT = P('Indietro', 'Zurück', 'Atrás');
    var qHTML;
    if (fv.q) {
      var tn = P(fvTierName(fv.q.fruitTier || 1));
      qHTML = '<div class="fv-q quiz-card plate accent k-' + esc(fv.q.kind || 'x') + ' ft' + (fv.q.fruitTier || 1) + '">' + questionCard(fv.q, 'fv') + '</div>' +
        '<div class="fv-qtier"><span>' + esc(tn.main) + ' · +' + fvGain(fv.q.fruitTier || 1) + '</span>' + de(tn.help) + '</div>';
    } else {
      var none = P('Oggi la frutta è finita: torna più tardi!', 'Heute ist das Obst aus: komm später wieder!', 'Hoy se acabó la fruta: ¡vuelve más tarde!');
      qHTML = '<div class="fv-empty plate">' + ico('jack') + '<b>' + esc(none.main) + '</b>' + de(none.help) + '</div>';
    }
    fv.el.innerHTML =
      '<div class="fv-bg" aria-hidden="true"><div class="fv-awning"></div><div class="fv-crates"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i></div></div>' +
      '<div class="fv-head">' +
        '<span class="fv-logo">' + ico('jack') + '</span>' +
        '<span class="fv-title"><b>' + esc(String(nm.main).toUpperCase()) + '</b><small>' + esc(sub.main) + '</small>' + de(sub.help, 'fv-sub-de') + '</span>' +
        '<span class="scrap-chip fv-scrap">' + ico('pot') + '<b>' + num((fvState() || {}).stew) + '</b></span>' +
        '<button class="btn btn-metal fv-x" data-act="fv-close" aria-label="' + esc(backT.main) + '">' + ico('cross') + '</button>' +
      '</div>' +
      '<div class="fv-note" aria-live="polite"></div>' +
      '<div class="fv-body">' +
        '<div class="fv-side scroll">' + fvStatsHTML() + '</div>' +
        '<div class="fv-main scroll"><div class="fv-qwrap">' + qHTML + '</div><div class="fv-foot"></div></div>' +
      '</div>';
    fvFoot();
    var card = q1('.fv-q', fv.el);
    if (card && fv.q) fv.ctl = mountQuestion(card, fv.q, 'fv', function (correct, chosen) { fvAnswer(chosen, correct); });
  }
  function fvFoot() {
    if (!fv) return;
    var ft = q1('.fv-foot', fv.el); if (!ft) return;
    var nxT = P('Avanti', 'Weiter', 'Siguiente'), backT = P('Indietro', 'Zurück', 'Atrás');
    ft.innerHTML = (fv.answered || !fv.q ? '<button class="btn btn-big btn-green fv-next" data-act="fv-next">' + esc(nxT.main) + ' ' + ico('play') + de(nxT.help) + '</button>' : '') +
      '<button class="btn btn-metal fv-back" data-act="fv-close">' + ico('back') + ' ' + esc(backT.main) + de(backT.help) + '</button>';
  }
  function fvNote(it, deTxt, es, cls) {
    if (!fv) return;
    var n = q1('.fv-note', fv.el); if (!n) return;
    var p = P(it, deTxt, es);
    n.className = 'fv-note' + (cls ? ' ' + cls : '');
    n.innerHTML = '<b>' + esc(p.main) + '</b>' + de(p.help, 'always');
    void n.offsetWidth;
    n.classList.add('show');
  }
  function fvAnswer(i, forced) {
    if (!fv || fv.answered || !fv.q) return;
    var q = fv.q, ok = typeof forced === 'boolean' ? forced : i === q.a, r = null;
    fv.answered = true;
    if (fv.ctl) fv.ctl.done = true;
    try { r = RB.fruttivendolo.answer(q, ok); } catch (e) { log(e); r = null; }
    r = r || { ok: ok, gain: 0, bonus: 0, streak: 0, fruit: 0, cooked: 0, tierUp: 0 };
    fv.last = r;
    sfx(ok ? 'correct' : 'wrong'); if (!ok) buzz(20);
    var card = q1('.fv-q', fv.el);
    if (card) {
      card.classList.add(ok ? 'right' : 'wrong');
      var m = markAnswered(fv.ctl || { q: q, el: card }, ok, i);
      var solved = solvedText(q), lang = q.speakLang || 'it', ans = answerText(q);
      var lines = '';
      if (ok) {
        var gT = P('+' + num(r.gain) + ' punti frutta', '+' + num(r.gain) + ' Obstpunkte', '+' + num(r.gain) + ' puntos de fruta');
        lines += '<div class="fv-gain">' + ico('jack') + '<b>' + esc(gT.main) + '</b>' + de(gT.help) + '</div>';
        if (r.bonus) {
          var bT = P('Serie di ' + num(r.streak) + '! +' + r.bonus + ' bonus', num(r.streak) + 'er-Serie! +' + r.bonus + ' Bonus', '¡Racha de ' + num(r.streak) + '! +' + r.bonus + ' extra');
          lines += '<div class="fv-gain bonus">' + ico('flame') + '<b>' + esc(bT.main) + '</b>' + de(bT.help) + '</div>';
        }
        if (r.fruit) {
          var fT = P('+' + r.fruit + ' frutto per Nonna!', '+' + r.fruit + ' Obst für Nonna!', '¡+' + r.fruit + ' fruta para Nonna!');
          lines += '<div class="fv-gain fruit">' + ico('jack') + '<b>' + esc(fT.main) + '</b>' + de(fT.help) + '</div>';
        }
        if (r.cooked) {
          var cT = P('Nonna ha cucinato lo stuffat!', 'Nonna hat den Eintopf gekocht!', '¡Nonna ha cocinado el guiso!');
          lines += '<div class="fv-gain cooked">' + ico('pot') + '<b>' + esc(cT.main) + '</b>' + de(cT.help) + '</div>';
        }
      } else {
        var sT = P('La serie riparte da zero.', 'Die Serie beginnt von vorn.', 'La racha empieza de cero.');
        lines += '<div class="fv-gain lost">' + ico('flame') + '<b>' + esc(sT.main) + '</b>' + de(sT.help) + '</div>';
      }
      var okT = P('Giusto!', 'Richtig!', '¡Correcto!'), koT = P('Sbagliato!', 'Falsch!', '¡Incorrecto!'), gT2 = P('Giusto:', 'Richtig:', 'Correcto:');
      var fb = q1('.qfb', card);
      if (fb) fb.innerHTML = (ok
        ? '<div class="fb-line ok">' + ico('check') + '<b>' + esc(okT.main) + '</b>' + (solved && !q.meaning ? sayBtn(solved, '', lang) : '') + '</div>'
        : '<div class="fb-line ko">' + ico('cross') + '<b>' + esc(koT.main) + '</b>' + (ans ? ' ' + esc(gT2.main) + ' <em>' + esc(ans) + '</em>' : '') + (solved && !q.meaning ? sayBtn(solved, '', lang) : '') + '</div>') +
        '<div class="fv-fb' + (ok ? ' ok' : ' ko') + '">' + lines + '</div>' + m.mean + m.expl;
      if (solved && !ok) speak(solved, false, { lang: lang, prio: PRIO_HIGH });
    }
    var side = q1('.fv-side', fv.el); if (side) side.innerHTML = fvStatsHTML();
    var chip = q1('.fv-scrap b', fv.el); if (chip) chip.textContent = String(num((r.state || fvState() || {}).stew));
    fvFoot();
    if (r.tierUp) {
      var tn = fvTierName(r.tierUp);
      fvNote('Nuova frutta: ' + (tn.it || ''), 'Neues Obst: ' + (tn.de || tn.it || ''), 'Fruta nueva: ' + (tn.es || tn.it || ''), 'tier');
      sfx('finish'); buzz([30, 30, 60]);
    } else if (r.fruit) {
      fvNote('Un frutto esotico per lo stuffat di Nonna!', 'Ein exotisches Obst für Nonnas Eintopf!', '¡Una fruta exótica para el guiso de Nonna!', 'fruit');
      sfx('pickup');
    }
    var main = q1('.fv-main', fv.el); if (main && main.scrollHeight) main.scrollTop = main.scrollHeight;
  }
  function showMap(p) {
    p = p || {};
    var flip = p.flip || null;
    if (world2Open()) {
      var w2 = w2Save();
      if (!w2.flipSeen) { w2.flipSeen = true; w2.view = 'sotto'; flip = 'sotto'; persist(); mapState.chapter = -1; }   // the first look below
      else if (world3Open() && !w3Save().riseSeen) {      // world 3: the island rises into the sky, once
        w3Save().riseSeen = true; w2.view = 'cielo'; flip = 'cielo'; persist(); mapState.chapter = -1;
      }
      else if (p.levelId && !flip) { var sqm = seqOf(p.levelId); if (sqm.world) w2.view = sqm.world === 3 ? 'cielo' : (sqm.world === 2 ? 'sotto' : 'sopra'); }
    }
    var view = mapView(), under = view === 'sotto', sky = view === 'cielo', R0 = sky ? 6 : (under ? 3 : 0);
    var list = levelList(), vlist = viewList();
    var chs = chapterList();
    var nx = nextOpenLevel(worldOfView(view));
    var key = nx ? nx.id : '';
    var want = -1;
    if (p && p.levelId) want = chapterIndexOf(chs, p.levelId);
    else if (p && p.chapter != null) want = Math.floor(num(p.chapter, -1));
    if (!(want >= 0 && want < chs.length)) {
      // keep the tab the player chose; a newly opened level pulls the map to its chapter
      var auto = nx ? chapterIndexOf(chs, nx.id) : chs.length - 1;
      want = (mapState.chapter >= 0 && mapState.chapter < chs.length && mapState.forLevel === key) ? mapState.chapter : auto;
    }
    mapState.forLevel = key;
    mapState.chapter = clamp(want, 0, Math.max(0, chs.length - 1));
    var tabs = '';
    if (chs.length > 1) {
      tabs = '<nav class="chap-tabs">' + chs.map(function (c, i) {
        var st = 0, dn = 0, boss = 0, bossWon = 0;
        c.levels.forEach(function (l) { var ls = levelSave(l.id); st += ls.stars || 0; if (ls.done) dn++; var bt = bossTypeOf(l); if (bt) { boss++; if (bossBeaten(bt)) bossWon++; } });
        var open = c.levels.some(function (l) { return isUnlocked(l.id); });
        return '<button class="chap-tab' + (open ? '' : ' locked') + '" data-act="chap" data-i="' + i + '">' +
          '<span class="ct-n">' + (open ? esc(ROMAN[i + R0] || (i + R0 + 1)) : ico('lock')) + '</span>' +
          '<span class="ct-txt"><b>' + (open ? esc(txt(c.name, 'it')) + '</b>' + de(txt(c.name, 'de')) : MYSTERY + '</b>') + '</span>' +
          '<span class="ct-meta">' + ico('star') + st + '/' + (c.levels.length * 3) + (boss ? ' ' + ico('crest', bossWon >= boss ? 'on' : '') : '') + '</span></button>';
      }).join('') + '</nav>';
    }
    var wtog = world2Open() ? '<div class="world-toggle' + (world3Open() ? ' three' : '') + '" role="group">' +
      '<button class="wt-btn' + (view === 'sopra' ? ' on' : '') + '" data-act="world" data-w="sopra">' + ico('map') + ' ' + esc(PL('Sopra', 'Oben', 'Arriba')) + de(PH('Sopra', 'Oben', 'Arriba')) + '</button>' +
      '<button class="wt-btn sotto' + (under ? ' on' : '') + '" data-act="world" data-w="sotto">' + ico('flame') + ' ' + esc(PL('Sotto', 'Unten', 'Abajo')) + de(PH('Sotto', 'Unten', 'Abajo')) + '</button>' +
      (world3Open() ? '<button class="wt-btn cielo' + (sky ? ' on' : '') + '" data-act="world" data-w="cielo">' + ico('up') + ' ' + esc(PL('Cielo', 'Himmel', 'Cielo')) + de(PH('Cielo', 'Himmel', 'Cielo')) + '</button>' : '') +
      '</div>' : '';
    var vStars = 0; vlist.forEach(function (l) { vStars += levelSave(l.id).stars || 0; });
    var mt = sky ? P('Malta nel Cielo', 'Malta im Himmel', 'Malta en el Cielo') : (under ? P('Malta di Sotto', 'Malta von unten', 'Malta de Abajo') : P('La mappa', 'Die Karte', 'El mapa'));
    var svg = sky ? mapSVGSky(vlist) : (under ? mapSVGUnder(vlist) : mapSVG(list));
    ui.scr.innerHTML = topBar(mt.main, mt.help, { right: '<div class="chip">' + ico('star') + '<b>' + vStars + '/' + (vlist.length * 3) + '</b></div>' }) +
      '<div class="map-body' + (under ? ' under' : '') + (sky ? ' sky' : '') + '">' +
        '<div class="map-area"><div class="map-wrap' + (under ? ' under' : '') + (sky ? ' sky' : '') + (flip ? ' flip flip-' + flip : '') + '"><div class="map-zoom">' + svg +
          '<svg class="map-over" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true"></svg>' +
          '<div class="pins"></div></div></div></div>' +
        '<div class="map-side">' + wtog + tabs + '<aside class="lvl-list plate scroll"></aside></div>' +
      '</div>';
    renderMapChapter(false);
    fitMap();
    maybePunish();
  }
  function renderMapChapter(userPick) {
    if (ui.screen !== 'map' || !ui.scr) return;
    var chs = chapterList();
    if (!chs.length) return;
    var ci = clamp(mapState.chapter, 0, chs.length - 1), ch = chs[ci];
    var view = mapView(), under = view === 'sotto', sky = view === 'cielo', R0 = sky ? 6 : (under ? 3 : 0);
    var nx = nextOpenLevel(worldOfView(view));
    var off = officinaInfo(), offPos = view !== 'sopra' ? null : posOf(off);   // the Officina is up on the surface
    var fru = view === 'sopra' ? fruttiInfo() : null, fruPos = fru ? posOf(fru) : null;   // the Fruttivendolo: Sliema, near Nonna
    var truePts = ch.levels.map(function (l) { return posOf(l) || { x: 50, y: 50 }; });
    var z = zoomFor(truePts);
    var win = { x0: -z.X / z.s, y0: -z.Y / z.s, x1: (100 - z.X) / z.s, y1: (100 - z.Y) / z.s };
    var offVisible = !!(offPos && offPos.x > win.x0 + 3 && offPos.x < win.x1 - 3 && offPos.y > win.y0 + 3 && offPos.y < win.y1 - 3);
    // v5: the offroad bonus levels of this chapter (pins + rows; they open after def.unlockAfter)
    var offr = ((RB.levels && RB.levels.offroad) || []).filter(function (l) { return chapterIndexOf([ch], l.unlockAfter) >= 0; });
    var offrPts = offr.map(function (l) { return posOf(l) || { x: 50, y: 50 }; });
    var basePts = truePts.concat(offrPts);
    var fruVisible = !!(fruPos && fruPos.x > win.x0 + 3 && fruPos.x < win.x1 - 3 && fruPos.y > win.y0 + 3 && fruPos.y < win.y1 - 3);
    var extraPts = (offVisible ? [offPos] : []).concat(fruVisible ? [fruPos] : []);
    var disp = relaxPins(basePts.concat(extraPts), 13 / z.s, win);
    var pins = '', rows = '', over = '';
    // other chapters: small dots so the whole journey stays readable
    viewList().forEach(function (l) {
      if (chapterIndexOf([ch], l.id) >= 0) return;
      var mp = posOf(l); if (!mp) return;
      over += '<circle class="far-dot' + (levelSave(l.id).done ? ' done' : '') + '" cx="' + mp.x + '" cy="' + mp.y + '" r="' + (1.1 / z.s).toFixed(2) + '"/>';
    });
    ch.levels.forEach(function (l, i) {
      var ls = levelSave(l.id), open = isUnlocked(l.id);
      var state = !open ? 'locked' : (ls.done ? 'done' : 'open');
      var isNext = nx && nx.id === l.id;
      var bt = bossTypeOf(l), beaten = bt && bossBeaten(bt), bi = bt ? bossInfo(bt) : null;
      var n = l.n || (levelIndex(l.id) + 1);
      var mp = truePts[i], dp = disp[i];
      over += '<circle class="true-dot" cx="' + mp.x + '" cy="' + mp.y + '" r="' + (0.7 / z.s).toFixed(2) + '" stroke-width="' + (0.3 / z.s).toFixed(2) + '"/>';
      if (Math.abs(dp.x - mp.x) + Math.abs(dp.y - mp.y) > 0.9 / z.s) {
        over += '<path class="leader" stroke-width="' + (0.32 / z.s).toFixed(2) + '" d="M' + mp.x + ' ' + mp.y + 'L' + dp.x.toFixed(2) + ' ' + dp.y.toFixed(2) + '"/>';
      }
      pins += '<button class="pin ' + state + (isNext ? ' next' : '') + (bt ? ' boss' + (bi.big ? ' big' : '') + (beaten ? ' beaten' : '') : '') + '" style="left:' + dp.x.toFixed(2) + '%;top:' + dp.y.toFixed(2) + '%" data-act="pin" data-id="' + esc(l.id) + '" aria-label="' + esc(open ? levelName(l) : MYSTERY) + '">' +
        '<span class="pin-hex">' + (!open ? ico('lock') : (bt ? ico(beaten ? 'trophy' : 'crest') : '<b>' + esc(n) + '</b>')) + '</span>' +
        (bt && open ? '<span class="pin-n">' + esc(n) + '</span>' : '') +
        (ls.done ? starsHTML(ls.stars || 0, 3, 'pin-stars') : '') + '</button>';
      var meta = ls.done ? starsHTML(ls.stars || 0, 3) + '<small>' + esc(fmtTime(ls.best)) + '</small>' : (open ? '<small class="lvl-go">VAI ▸</small>' : '');
      var badges = (l.chase ? '<small class="lvl-chase">' + ico(l.chase.type === 'raiders' ? 'skull' : 'storm') + '</small>' : '') +
        (ls.trick ? '<small class="lvl-trick">' + ico('up') + esc(Math.round(ls.trick)) + '</small>' : '');
      rows += '<button class="lvl-row ' + state + (isNext ? ' next' : '') + (bt && open ? ' boss' + (beaten ? ' beaten' : '') : '') + (open ? '' : ' mystery') + '" data-act="pin" data-id="' + esc(l.id) + '">' +
        '<span class="lvl-n">' + (open ? (bt ? ico(beaten ? 'trophy' : 'crest') : esc(n)) : ico('lock')) + '</span>' +
        (open ? '<span class="lvl-txt"><span class="lvl-name">' + (bt ? '<em class="lvl-n2">' + esc(n) + '</em> ' : '') + esc(levelName(l)) + '</span>' +
          (bt ? '<span class="lvl-boss">' + (bi.big ? 'BOSS' : 'MINI-BOSS') + ' · ' + esc(txt(bi.name, 'it')) + '</span>' : de(txt(l.name, 'de'), 'lvl-de')) + '</span>'
          : '<span class="lvl-txt"><span class="lvl-name">' + MYSTERY + '</span><span class="lvl-de de always">' + esc(n) + ' · bloccato · gesperrt</span></span>') +
        '<span class="lvl-meta">' + meta + (badges ? '<span class="lvl-badges">' + badges + '</span>' : '') + '</span>' +
        '</button>';
    });
    var offRows = '';
    offr.forEach(function (l, j) {
      var ls = levelSave(l.id), open = isUnlocked(l.id), dp = disp[truePts.length + j], mp = offrPts[j];
      var state = !open ? 'locked' : (ls.done ? 'done' : 'open'), after = levelById(l.unlockAfter);
      over += '<circle class="true-dot" cx="' + mp.x + '" cy="' + mp.y + '" r="' + (0.7 / z.s).toFixed(2) + '" stroke-width="' + (0.3 / z.s).toFixed(2) + '"/>';
      if (Math.abs(dp.x - mp.x) + Math.abs(dp.y - mp.y) > 0.9 / z.s) {
        over += '<path class="leader" stroke-width="' + (0.32 / z.s).toFixed(2) + '" d="M' + mp.x + ' ' + mp.y + 'L' + dp.x.toFixed(2) + ' ' + dp.y.toFixed(2) + '"/>';
      }
      pins += '<button class="pin offroad ' + state + '" style="left:' + dp.x.toFixed(2) + '%;top:' + dp.y.toFixed(2) + '%" data-act="pin" data-id="' + esc(l.id) + '" aria-label="' + esc(open ? levelName(l) : MYSTERY) + '">' +
        '<span class="pin-hex">' + (open ? '<b>⛰</b>' : ico('lock')) + '</span>' + (ls.done ? starsHTML(ls.stars || 0, 3, 'pin-stars') : '') + '</button>';
      var meta = ls.done ? starsHTML(ls.stars || 0, 3) + '<small>' + esc(fmtTime(ls.best)) + '</small>' : (open ? '<small class="lvl-go">VAI ▸</small>' : '');
      var sub = open ? 'FUORISTRADA · bonus' : 'FUORISTRADA · dopo ' + shownName(after);
      offRows += '<button class="lvl-row offroad ' + state + '" data-act="pin" data-id="' + esc(l.id) + '">' +
        '<span class="lvl-n">' + (open ? '⛰' : ico('lock')) + '</span>' +
        '<span class="lvl-txt"><span class="lvl-name">' + esc(open ? levelName(l) : MYSTERY) + '</span><span class="lvl-off">' + esc(sub) + '</span>' + (open ? de(txt(l.name, 'de'), 'lvl-de') : '') + '</span>' +
        '<span class="lvl-meta">' + meta + '</span></button>';
    });
    if (fruPos) {
      if (fruVisible) {
        var fd = disp[disp.length - 1];
        pins += '<button class="pin frutti" style="left:' + fd.x.toFixed(2) + '%;top:' + fd.y.toFixed(2) + '%" data-act="frutti" aria-label="' + esc(PL(fru.name)) + '">' +
          '<span class="pin-hex">' + ico('jack') + '</span><span class="pin-lbl">' + esc(PL('FRUTTA', 'OBST', 'FRUTA')) + '</span></button>';
      } else {
        over += '<circle class="far-dot frutti" cx="' + fruPos.x + '" cy="' + fruPos.y + '" r="' + (1.3 / z.s).toFixed(2) + '"/>';
      }
    }
    if (offPos) {
      if (offVisible) {
        var od = disp[basePts.length];
        pins += '<button class="pin officina' + (RB.save && RB.save.atOfficina ? ' open' : '') + '" style="left:' + od.x.toFixed(2) + '%;top:' + od.y.toFixed(2) + '%" data-act="officina" aria-label="' + esc(txt(off.name, 'it')) + '">' +
          '<span class="pin-hex">' + ico('wrench') + '</span><span class="pin-lbl">OFFICINA</span></button>';
      } else {
        over += '<circle class="far-dot off" cx="' + offPos.x + '" cy="' + offPos.y + '" r="' + (1.3 / z.s).toFixed(2) + '"/>';
      }
    }
    var chOpen = ch.levels.some(function (l) { return isUnlocked(l.id); });
    var zoomEl = q1('.map-zoom'), pinsEl = q1('.pins'), overEl = q1('.map-over'), listEl = q1('.lvl-list');
    if (zoomEl) {
      zoomEl.style.transform = 'translate(' + z.X.toFixed(2) + '%,' + z.Y.toFixed(2) + '%) scale(' + z.s + ')';
      if (zoomEl.style.setProperty) zoomEl.style.setProperty('--inv', (1 / z.s).toFixed(4));
    }
    if (pinsEl) pinsEl.innerHTML = pins;
    if (overEl) overEl.innerHTML = over;
    if (listEl) {
      listEl.innerHTML =
        '<div class="map-status">' + statusStrip() + statusLegend() + '</div>' +
        officinaRow() + (view === 'sopra' ? fruttiRow() : '') + (RB.story && RB.story.mapRowHTML ? RB.story.mapRowHTML() : '') +
        '<div class="chap-head"><b>' + (chs.length > 1 ? 'Capitolo ' + esc(ROMAN[ci + R0] || (ci + R0 + 1)) + ' · ' : '') + (chOpen ? esc(txt(ch.name, 'it')) + '</b>' + de(txt(ch.name, 'de')) : MYSTERY + '</b>') + '</div>' +
        rows + (offRows ? '<div class="chap-head off-head"><b>Fuoristrada</b>' + de('Gelände') + '</div>' + offRows : '');
      var nextRow = q1('.lvl-row.next', listEl);
      listEl.scrollTop = (nextRow && !userPick) ? Math.max(0, nextRow.offsetTop - 150) : 0;
    }
    var tabs = ui.scr.querySelectorAll('.chap-tab');
    for (var t = 0; t < tabs.length; t++) tabs[t].classList.toggle('on', t === ci);
  }
  // keep the map square and as large as the area allows (pins are positioned in % of it)
  function fitMap() {
    if (ui.screen !== 'map' || !ui.scr) return;
    var area = q1('.map-area'), wrap = q1('.map-wrap');
    if (!area || !wrap) return;
    var w = area.clientWidth || 0, h = area.clientHeight || 0;
    var vw = root.innerWidth || w, vh = root.innerHeight || h;
    var size = vh > vw ? Math.min(w, vh * 0.44) : Math.min(w, h);
    if (!(size > 40)) return;
    size = Math.floor(size);
    wrap.style.width = size + 'px';
    wrap.style.height = size + 'px';
  }

  // ------------------------------------------------------------------ briefing
  function ratingBars(cur, prev) {
    var keys = [['speed', 'Velocità', 'Tempo'], ['accel', 'Spinta', 'Beschl.'], ['grip', 'Aderenza', 'Grip'], ['armor', 'Corazza', 'Panzer'], ['range', 'Autonomia', 'Reichweite']];
    var h = '<div class="ratings">';
    keys.forEach(function (k) {
      var c = cur ? clamp(+cur[k[0]] || 0, 0, 10) : 0;
      var p = prev ? clamp(+prev[k[0]] || 0, 0, 10) : c;
      var lo = Math.min(c, p), hi = Math.max(c, p);
      var cls = c > p + 0.05 ? 'up' : (c < p - 0.05 ? 'down' : '');
      h += '<div class="rt-row"><span class="rt-lbl">' + esc(k[1]) + de(k[2], 'rt-de') + '</span>' +
        '<span class="rt-bar"><i class="rt-base" style="width:' + (lo * 10).toFixed(1) + '%"></i>' +
        (cls ? '<i class="rt-delta ' + cls + '" style="left:' + (lo * 10).toFixed(1) + '%;width:' + ((hi - lo) * 10).toFixed(1) + '%"></i>' : '') +
        '</span><b class="rt-val">' + c.toFixed(1).replace(/\.0$/, '') + '</b></div>';
    });
    return h + '</div>';
  }
  var ENEMY_NAMES = {
    predone: { it: 'predoni', de: 'Plünderer' }, buggy: { it: 'buggy con le molotov', de: 'Molotow-Buggys' },
    arpione: { it: "camion con l'arpione", de: 'Harpunen-Laster' }, kamikaze: { it: 'carretti kamikaze', de: 'Kamikaze-Karren' },
    cecchino: { it: 'cecchini', de: 'Scharfschützen' }, gabbiano: { it: 'gabbiani meccanici', de: 'mechanische Möwen' },
    cavaliere: { it: 'cavalieri corazzati', de: 'gepanzerte Ritter' },
    vespa: { it: 'pirati in Vespa', de: 'Vespa-Piraten' }, motocarro: { it: 'motocarri lanciabottiglie', de: 'Flaschenwerfer-Dreiräder' },
    catapulta: { it: 'catapulte', de: 'Katapulte' }, scudiero: { it: 'scudieri', de: 'Schildträger' },
    zattera: { it: 'zattere cannoniere', de: 'Kanonen-Flöße' },
    tungtung: { it: 'Tung Tung Tung Sahur', de: 'Tung Tung Tung Sahur' },
    talpa: { it: 'talpe trivella', de: 'Bohr-Maulwürfe', es: 'topos taladro' }, pipistrello: { it: 'pipistrelli di ruggine', de: 'Rost-Fledermäuse', es: 'murciélagos de óxido' },
    ragno: { it: 'ragni di ferro', de: 'Eisenspinnen', es: 'arañas de hierro' }, minatore: { it: 'minatori col carrello', de: 'Bergleute im Lorenwagen', es: 'mineros en vagoneta' },
    spora: { it: 'spore di ruggine', de: 'Rostsporen', es: 'esporas de óxido' },
    // world 3 "Malta nel Cielo"
    zeppelin: { it: 'zeppelin dei Corsari', de: 'Korsaren-Zeppeline', es: 'zepelines de los corsarios' }, aquilone: { it: "predoni sull'aquilone", de: 'Drachen-Plünderer', es: 'saqueadores en cometa' },
    nembo: { it: 'nembi di ruggine', de: 'Rost-Gewitterwolken', es: 'nubes de tormenta oxidadas' }, arpionista: { it: 'arpionisti sulle scialuppe volanti', de: 'Harpuniere in Himmelsbooten', es: 'arponeros en esquifes voladores' },
    torretta: { it: 'torrette di bordo', de: 'Deckgeschütztürme', es: 'torretas de cubierta' }, paracadutista: { it: 'paracadutisti della ruggine', de: 'Rost-Fallschirmjäger', es: 'paracaidistas del óxido' }
  };
  var WEAPON_NAMES = {
    ram: { it: 'Speroni', de: 'Rammsporne' }, flamer: { it: 'Lanciafiamme', de: 'Flammenwerfer' }, pastizzi: { it: 'Cannone a pastizzi', de: 'Pastizzi-Kanone' },
    scrap: { it: 'Spara-rottami', de: 'Schrottflinte' }, harpoon: { it: 'Arpione', de: 'Harpune' }, tesla: { it: 'Bobina Tesla', de: 'Tesla-Spule' }
  };
  var DRIVE = { front: { it: 'anteriore', de: 'Vorderrad' }, rear: { it: 'posteriore', de: 'Hinterrad' }, awd: { it: 'integrale', de: 'Allrad' } };
  var ENERGY = { battery: { it: 'Batteria', de: 'Akku', ico: 'battery' }, petrol: { it: 'Benzina', de: 'Benzin', ico: 'fuel' }, hybrid: { it: 'Ibrido', de: 'Hybrid', ico: 'hybrid' } };
  function statChips(st) {
    if (!st) return '';
    var en = ENERGY[st.energyType] || ENERGY.battery;
    return '<div class="stat-chips">' +
      '<span class="schip">' + ico('motor') + Math.round(st.power || 0) + ' N·m</span>' +
      '<span class="schip">' + ico('clock') + Math.round((st.topSpeed || 0) * 3.6) + ' km/h</span>' +
      '<span class="schip">' + ico(en.ico) + Math.round(st.energyMax || 0) + '</span>' +
      '<span class="schip">' + ico('wrench') + Math.round(st.hpMax || 0) + '</span>' +
      '<span class="schip">' + Math.round(st.mass || 0) + ' kg</span>' +
      '<span class="schip">Trazione ' + esc((DRIVE[st.drive] || DRIVE.front).it) + '</span>' +
      (st.brakeFrontOnly ? '<span class="schip warn">Solo freno sinistro!</span>' : '') +
      (st.boost ? '<span class="schip hot">' + ico('flame') + 'Boost</span>' : '') +
      (st.weapon && st.weapon.kind ? '<span class="schip hot">' + ico('target') + esc((WEAPON_NAMES[st.weapon.kind] || { it: st.weapon.kind }).it) + '</span>' : '') +
      (num(st.armorReduce) > 0.005 ? '<span class="schip">' + ico('shield') + '−' + Math.round(num(st.armorReduce) * 100) + '% danni</span>' : '') +
      '</div>';
  }
  // level briefing as an {it, de, es?} pair object (briefings may be plain strings)
  function briefObj(def) { var b = def && def.briefing; return (b && typeof b === 'object') ? b : { it: txt(b, 'it'), de: '' }; }
  // ------------------------------------------------------------------ Phase A: language briefing (what this level asks)
  function briefLang(def) {
    var br = null;
    try { if (RB.italian && typeof RB.italian.briefing === 'function') br = RB.italian.briefing(def); } catch (e) { log(e); br = null; }
    if (!br || typeof br !== 'object') br = {};
    var out = { topics: [], grammar: [], words: [], rules: br.rules || null };
    var tps = br.topics && br.topics.length ? br.topics : (def.topic ? [{ id: def.topic }] : []);
    tps.forEach(function (t) { if (t) out.topics.push({ id: t.id || t, name: t.name || topicInfo(t.id || t) }); });
    var gps = br.grammar && br.grammar.length ? br.grammar : (def.grammar ? [{ id: def.grammar }] : []);
    gps.forEach(function (g) {
      if (!g) return;
      var gid = g.id || g, nm = g.name || null;
      if (!nm) { nm = topicInfo(gid); if (learn() !== 'it') { try { var GL = RB.italian.lesson(gid); if (GL && GL.title) nm = GL.title; } catch (e) { /* keep */ } } }
      out.grammar.push({ id: gid, name: nm });
    });
    var ws = br.words && br.words.length ? br.words : null;
    if (!ws) { try { ws = (RB.italian && RB.italian.words) ? RB.italian.words(def.topic).slice(0, 6) : []; } catch (e) { ws = []; } }
    out.words = (ws || []).filter(function (w) { return w && w.id && w.it; }).slice(0, 8);
    if (!out.rules) out.rules = {
      it: 'Le porte del quiz ti fermano finché non rispondi. Le casse delle parole si prendono passandoci sopra, a qualsiasi altezza. Ogni risposta sbagliata costa integrità!',
      de: 'Quiz-Tore halten dich fest, bis du antwortest. Wörterkisten sammelst du beim Durchfahren, in jeder Höhe. Jede falsche Antwort kostet Integrität!',
      es: 'Las puertas del quiz te paran hasta que respondes. Las cajas de palabras se recogen al pasar, a cualquier altura. ¡Cada respuesta errónea cuesta integridad!'
    };
    return out;
  }
  function langBriefHTML(def) {
    var lb = briefLang(def);
    var nm = function (o) { if (!o) return { main: '', help: '' }; if (typeof o === 'string') return { main: o, help: '' }; return P(o); };
    var chips = lb.topics.map(function (t) { var n = nm(t.name); return '<span class="tag lb-topic">' + ico('book') + esc(n.main) + (n.help ? '<span class="de"> · ' + esc(n.help) + '</span>' : '') + '</span>'; }).join('') +
      lb.grammar.map(function (g) { var n = nm(g.name); return '<span class="tag lb-gram">' + ico('cog') + esc(n.main) + (n.help ? '<span class="de"> · ' + esc(n.help) + '</span>' : '') + '</span>'; }).join('');
    var words = lb.words.map(function (w) {
      var wp = P(w);
      return '<li class="lb-word"><b>' + esc(wp.main) + '</b>' + sayBtn(wp.main, 'sm', wp.mainLang) + '<span class="lb-tr">' + esc(wp.help) + '</span></li>';
    }).join('');
    var rp = P(lb.rules), ttl = P('In questa tappa', 'In dieser Etappe', 'En esta etapa');
    var rv = P('Ripassa', 'Wiederholen', 'Repasar');
    return '<div class="lang-brief plate-inset">' +
      '<div class="lb-head"><b>' + esc(ttl.main) + '</b>' + de(ttl.help) + '</div>' +
      '<div class="lb-chips">' + chips + '</div>' +
      (words ? '<ul class="lb-words">' + words + '</ul>' : '') +
      '<div class="lb-rules">' + ico('flag') + '<span>' + esc(rp.main) + de(rp.help) + '</span></div>' +
      (lb.words.length ? '<button class="btn btn-cyan btn-sm lb-review" data-act="brief-review" data-id="' + esc(def.id) + '">' + ico('retry') + ' ' + esc(rv.main) + ' (' + lb.words.length + ')' + de(rv.help) + '</button>' : '') +
      '</div>';
  }
  function bikeScaleChip(def, st) {
    var f = null;
    try { if (RB.difficulty && typeof RB.difficulty.forRide === 'function') f = RB.difficulty.forRide(st, def); } catch (e) { f = null; }
    var k = num(f && f.bikeScale, 1);
    if (!(k > 1.05)) return '';
    var t = P('Nemici adattati alla tua moto ' + diffMulTxt(k), 'Gegner an dein Motorrad angepasst ' + diffMulTxt(k), 'Enemigos adaptados a tu moto ' + diffMulTxt(k));
    return '<span class="tag tag-scale" title="' + esc(t.help || '') + '">' + ico('skull') + esc(t.main) + '</span>';
  }
  function emergencyPatchBtn() {
    var ok = false;
    try { ok = !!(RB.parts && typeof RB.parts.emergencyPatchAvailable === 'function' && RB.parts.emergencyPatchAvailable()); } catch (e) { ok = false; }
    if (!ok) return '';
    var t = P("Riparazione d'emergenza (gratis)", 'Notreparatur (gratis)', 'Reparación de emergencia (gratis)');
    return '<button class="btn btn-green btn-sm emerg-btn" data-act="emergency-patch">' + ico('wrench') + ' ' + esc(t.main) + de(t.help) + '</button>';
  }
  function doEmergencyPatch() {
    var r = null;
    try { if (RB.parts && typeof RB.parts.emergencyPatch === 'function') r = RB.parts.emergencyPatch(); } catch (e) { log(e); r = null; }
    if (r && r.ok) {
      persist(); sfx('repair'); buzz(20);
      var m = r.msg || { it: 'Rattoppata alla meglio: si riparte!', de: 'Notdürftig geflickt: weiter geht\'s!', es: '¡Parcheada como se pudo: adelante!' };
      RB.ui.toast(m.it || '', m.de || '', { kind: 'mech', duration: 3.5, es: m.es || null });
    } else {
      var f = (r && r.msg) || { it: 'Nessuna riparazione di emergenza ora.', de: 'Gerade keine Notreparatur möglich.', es: 'Ahora no hay reparación de emergencia.' };
      RB.ui.toast(f.it || '', f.de || '', { kind: 'info', duration: 3, es: f.es || null });
    }
    // re-render whatever is on screen
    if (ui.screen === 'garage' && gar) { renderGarageList(); renderGaragePreview(); refreshScrapChip(); }
    else if (ui.screen === 'briefing' || ui.screen === 'map' || ui.screen === 'title') go(ui.screen, ui.params || {});
  }
  function showLockedBriefing(def) {
    var n = def.n || (levelIndex(def.id) + 1);
    var t = P('Tappa bloccata', 'Etappe gesperrt', 'Etapa bloqueada');
    ui.scr.innerHTML = topBar('Tappa ' + n, 'Etappe ' + n) +
      '<div class="brief-body scroll"><section class="brief-main plate accent scroll mystery">' +
        '<div class="brief-place">' + MYSTERY + '</div><h2 class="brief-name">' + MYSTERY + '</h2>' +
        '<div class="nocp">' + ico('lock') + '<span><b>' + esc(t.main) + '</b>' + de(t.help) + '</span></div>' +
      '</section><section class="brief-side scroll"><div class="brief-btns">' +
        '<button class="btn btn-big btn-fire btn-go disabled" data-act="start" data-id="' + esc(def.id) + '" disabled>' + ico('lock') + '</button></div></section></div>';
  }
  function showBriefing(p) {
    var def = levelById(p.levelId) || levelList()[0];
    if (!def) { renderMissing('Livello non trovato'); return; }
    var ls = levelSave(def.id), open = isUnlocked(def.id);
    if (!open && !ls.done) { showLockedBriefing(def); return; }
    var seen = ((RB.save && RB.save.lessonsSeen) || []).indexOf(def.grammar) >= 0;
    var gram = topicInfo(def.grammar), top = topicInfo(def.topic), gramLabel = gram;
    if (learn() !== 'it') { try { var GL = RB.italian.lesson(def.grammar); if (GL && GL.title) gramLabel = GL.title; } catch (e) { /* keep */ } }
    var st = computeStats(loadout());
    var diff = clamp(def.difficulty || 1, 1, 10), pips = '';
    for (var i = 1; i <= 10; i++) pips += '<i class="' + (i <= diff ? 'on' : '') + (i > 6 ? ' hot' : '') + '"></i>';
    var chase = '';
    if (def.chase) {
      chase = def.chase.type === 'raiders'
        ? '<div class="warn-strip">' + ico('skull') + '<div><b>I Corsari della Ruggine ti inseguono!</b>' + de('Die Rost-Korsaren verfolgen dich! Nicht anhalten!') + '</div></div>'
        : '<div class="warn-strip">' + ico('storm') + '<div><b>Tempesta di sabbia! Non fermarti!</b>' + de('Sandsturm! Halte nicht an!') + '</div></div>';
    }
    var night = def.theme === 'night' ? '<span class="tag tag-night">Di notte</span>' : '';
    // world 3: lighter gravity on the sky levels (def.gravity < 1)
    var gv = +def.gravity;
    if (gv > 0 && gv < 0.995) {
      var gvs = String(Math.round(gv * 100) / 100).replace('.', ',');
      night += '<span class="tag tag-grav" title="' + esc(PH('Gravità ×' + gvs, 'Schwerkraft ×' + gvs, 'Gravedad ×' + gvs)) + '">' + esc(PL('Gravità ×' + gvs, 'Schwerkraft ×' + gvs, 'Gravedad ×' + gvs)) + '</span>';
    }
    var firstTime = (def.n === 1 || levelIndex(def.id) === 0) && !ls.done;
    var help = firstTime ? (
      '<div class="howto plate-inset"><div class="howto-row"><span class="key-k gas">' + ico('arrowR') + '</span><div><b>Gas</b>: accelera · in aria: salto all\'indietro' + de('Gas: beschleunigen · in der Luft: Rückwärtssalto') + '</div></div>' +
      '<div class="howto-row"><span class="key-k brk">' + ico('arrowL') + '</span><div><b>Freno</b>: frena · in aria: salto in avanti' + de('Bremse: bremsen · in der Luft: Vorwärtssalto') + '</div></div>' +
      '<div class="howto-row"><span class="key-k crate">' + ico('cube') + '</span><div>Raccogli le casse delle parole e passa le porte del quiz!' + de('Sammle Wörterkisten und fahr durch die Quiz-Tore!') + '</div></div>' +
      '<div class="howto-row"><span class="key-k jack">' + ico('jack') + '</span><div>' + esc(PL('Impara la frutta dal Fruttivendolo: 3 frutti = 1 stuffat di Nonna, che ripara la bici in corsa!', 'Lerne Obst beim Obsthändler: 3 Obst = 1 Portion Nonnas Eintopf, der das Rad während der Fahrt repariert!', 'Aprende la fruta en la frutería: 3 frutas = 1 guiso de Nonna, ¡que repara la bici en marcha!')) +
        de(PH('Impara la frutta dal Fruttivendolo: 3 frutti = 1 stuffat di Nonna, che ripara la bici in corsa!', 'Lerne Obst beim Obsthändler: 3 Obst = 1 Portion Nonnas Eintopf, der das Rad während der Fahrt repariert!', 'Aprende la fruta en la frutería: 3 frutas = 1 guiso de Nonna, ¡que repara la bici en marcha!')) + '</div></div></div>') : '';
    // v2: boss, enemies, wind, no checkpoints, wear
    var bt = bossTypeOf(def), bossCard = '';
    if (bt) {
      var bi = bossInfo(bt), beaten = bossBeaten(bt);
      bossCard = '<div class="boss-brief' + (bi.big ? ' big' : '') + (beaten ? ' beaten' : '') + '">' +
        '<span class="bb-crest">' + ico(beaten ? 'trophy' : 'crest') + '</span>' +
        '<div class="bb-txt"><small>' + (bi.big ? 'BOSS' : 'MINI-BOSS') + (beaten ? ' · già sconfitto' : '') + '</small>' +
          '<b>' + esc(txt(bi.name, 'it')) + '</b>' + (bi.title ? '<span class="bb-title">' + esc(bi.title.it) + '</span>' : '') + de(txt(bi.name, 'de') + (bi.title && bi.title.de ? ' · ' + bi.title.de : '')) +
          (bi.taunt && bi.taunt.it ? '<i>«' + esc(P(bi.taunt).main) + '»</i>' + de(P(bi.taunt).help) : '') + '</div>' +
        (bi.taunt && bi.taunt.it ? sayPair(bi.taunt) : '') + '</div>';
    }
    var foes = '';
    if (def.enemies && def.enemies.length) {
      var seenT = {}, names = [], namesDe = [];
      def.enemies.forEach(function (e) {
        var k = e && e.type; if (!k || seenT[k]) return; seenT[k] = 1;
        var en = ENEMY_NAMES[k] || { it: k, de: k };
        names.push(en.it); namesDe.push(en.de);
      });
      if (names.length) foes = '<div class="warn-strip foes">' + ico('skull') + '<div><b>Nemici: ' + esc(names.join(', ')) + '</b>' + de('Gegner: ' + namesDe.join(', ')) + '</div></div>';
    }
    var windInfo = '';
    if (def.wind && (Math.abs(num(def.wind.base)) >= 1 || num(def.wind.gust) >= 2)) {
      var wb = num(def.wind.base), wg = Math.abs(num(def.wind.gust));
      var wIt = wb >= 1 ? 'Vento a favore' : (wb <= -1 ? 'Vento contrario' : 'Vento variabile');
      var wDe = wb >= 1 ? 'Rückenwind' : (wb <= -1 ? 'Gegenwind' : 'Wechselnder Wind');
      windInfo = '<span class="tag tag-wind' + (wb <= -1 ? ' head' : '') + '">' + ico('wind') + esc(wIt) + ' ' + Math.round(Math.abs(wb)) + ' m/s' + (wg >= 2 ? ' · raffiche ' + Math.round(wg) : '') +
        '<span class="de"> ' + esc(wDe) + (wg >= 2 ? ' · Böen' : '') + '</span></span>';
    }
    var w = wearOf(), wearWarn = '';
    if (wearMax(w) >= 0.5) {
      var worst = ZONES.slice().sort(function (a, b) { return w[b] - w[a]; })[0];
      wearWarn = '<button class="wear-warn" data-act="officina">' + ico(ZONE[worst].ico) + '<span><b>' + esc(ZONE[worst].it) + ' ' + Math.round(w[worst] * 100) + '% rovinato!</b> Vai dal meccanico.' +
        de(ZONE[worst].de + ' zu ' + Math.round(w[worst] * 100) + ' % kaputt! Fahr zum Mechaniker.') + '</span>' + ico('wrench') + '</button>' + emergencyPatchBtn();
    }
    var noCp = '<div class="nocp">' + ico('flag') + '<span><b>Niente checkpoint:</b> se cadi, riparti dall\'inizio.' + de('Keine Checkpoints: Wenn du stürzt, geht es von vorne los.') + '</span></div>';
    ui.scr.innerHTML = topBar('Tappa ' + (def.n || levelIndex(def.id) + 1), 'Etappe ' + (def.n || levelIndex(def.id) + 1)) +
      '<div class="brief-body scroll">' +
        '<section class="brief-main plate accent scroll">' +
          '<div class="brief-place">' + esc(def.place || '') + night + '</div>' +
          '<h2 class="brief-name">' + esc(levelName(def)) + '</h2>' + de(txt(def.name, 'de'), 'brief-name-de') +
          '<div class="diff"><span>Difficoltà</span><span class="pips">' + pips + '</span></div>' +
          bossCard + chase + foes +
          '<div class="brief-text"><div class="bt-it">' + esc(P(briefObj(def)).main) + ' ' + sayPair(briefObj(def)) + '</div>' + de(P(briefObj(def)).help, 'bt-de') + '</div>' +
          (def.recommended ? '<div class="recommend">' + ico('wrench') + '<div><b>Consiglio:</b> ' + esc(txt(def.recommended, 'it')) + de(txt(def.recommended, 'de')) + '</div></div>' : '') +
          noCp + help +
          '<div class="topics"><span class="tag">' + ico('book') + 'Parole: ' + esc(top.it) + '</span><span class="tag">' + ico('cog') + 'Grammatica: ' + esc(gramLabel.it) + '</span>' + windInfo +
            '<button class="tag tag-btn" data-act="tricks-help">' + ico('up') + 'Acrobazie</button>' + bikeScaleChip(def, st) + '</div>' +
          langBriefHTML(def) +
        '</section>' +
        '<section class="brief-side scroll">' +
          '<div class="plate record">' +
            '<div class="rec-col"><small>Record</small><b>' + esc(fmtTime(ls.best)) + '</b>' + (ls.trick ? '<small>' + ico('up') + esc(Math.round(ls.trick)) + ' punti</small>' : '') + '</div>' +
            '<div class="rec-col">' + starsHTML(ls.stars || 0, 3, 'rec-stars') + '<small>' + ico('clock') + '★★ sotto ' + esc(fmtTime(def.parTime)) + '</small></div>' +
          '</div>' +
          wearWarn +
          '<button class="btn btn-lesson' + (seen ? ' btn-metal' : ' btn-cyan new') + '" data-act="brief-lesson" data-id="' + esc(def.id) + '" data-topic="' + esc(def.grammar) + '">' +
            ico('book') + ' Lezione: ' + esc(gramLabel.it) + de(gramLabel.de) + (seen ? '' : '<em class="badge-new">NUOVO!</em>') + '</button>' +
          '<div class="plate bike-sum">' + ratingBars(rating(st)) + statChips(st) + '</div>' +
          '<div class="brief-btns">' +
            '<button class="btn btn-metal" data-act="brief-garage" data-id="' + esc(def.id) + '">' + ico('wrench') + ' Garage' + de('Garage') + '</button>' +
            '<button class="btn btn-big btn-fire btn-go' + (open ? '' : ' disabled') + '" data-act="start" data-id="' + esc(def.id) + '"' + (open ? '' : ' disabled') + '>Parti!' + de('Los geht\'s!') + '</button>' +
          '</div>' +
        '</section>' +
      '</div>';
  }

  // ------------------------------------------------------------------ garage
  var STAT_DEFS = [
    { k: 'power', it: 'Coppia', unit: ' N·m', dec: 0, better: 1 },
    { k: 'topSpeed', it: 'Velocità', unit: ' km/h', mul: 3.6, dec: 0, better: 1 },
    { k: 'grip', it: 'Aderenza', unit: '', dec: 2, better: 1 },
    { k: 'brake', it: 'Freni', unit: ' N·m', dec: 0, better: 1 },
    { k: 'energyMax', it: 'Energia', unit: '', dec: 0, better: 1 },
    { k: 'energyUse', it: 'Consumo', unit: '/s', dec: 2, better: -1 },
    { k: 'hpMax', it: 'Integrità', unit: '', dec: 0, better: 1 },
    { k: 'mass', it: 'Peso', unit: ' kg', dec: 0, better: -1 },
    { k: 'airControl', it: 'Volo', unit: '', dec: 0, better: 1 },
    { k: 'suspTravel', it: 'Sospensione', unit: ' cm', mul: 100, dec: 0, better: 1 },
    { k: 'wheelRadius', it: 'Ruote', unit: ' cm', mul: 100, dec: 0, better: 1 },
    { k: 'boostMax', it: 'Boost', unit: ' s', dec: 1, better: 1, get: function (s) { return s.boost ? (s.boost.max || 0) : 0; } },
    { k: 'boostForce', it: 'Spinta', unit: ' N', dec: 0, better: 1, get: function (s) { return s.boost ? (s.boost.force || 0) : 0; } },
    { k: 'armorReduce', it: 'Protezione', unit: '%', mul: 100, dec: 0, better: 1 },
    { k: 'wDmg', it: 'Danno arma', unit: '', dec: 0, better: 1, get: function (s) { return s.weapon ? num(s.weapon.dmg) : 0; } },
    { k: 'wRate', it: 'Cadenza', unit: '/s', dec: 1, better: 1, get: function (s) { return s.weapon ? num(s.weapon.rate) : 0; } },
    { k: 'wRange', it: 'Gittata', unit: ' m', dec: 0, better: 1, get: function (s) { return s.weapon ? num(s.weapon.range) : 0; } }
  ];
  var EXTRA_NAMES = { spikes: 'Spuntoni', flamer: 'Lanciafiamme', wings: 'Ali', magnet: 'Calamita', horn: 'Clacson', nitro: 'Nitro' };
  function statDeltas(a, b) {   // a = current, b = with part
    if (!a || !b) return '';
    var out = [];
    STAT_DEFS.forEach(function (d) {
      var va = d.get ? d.get(a) : (+a[d.k] || 0), vb = d.get ? d.get(b) : (+b[d.k] || 0);
      var m = d.mul || 1, diff = (vb - va) * m, thr = 0.5 * Math.pow(10, -d.dec);
      if (Math.abs(diff) < thr) return;
      var good = diff * d.better > 0;
      out.push('<span class="dchip ' + (good ? 'good' : 'bad') + '">' + esc(d.it) + ' ' + (diff > 0 ? '+' : '−') + Math.abs(diff).toFixed(d.dec) + esc(d.unit) + '</span>');
    });
    if (a.drive !== b.drive) out.push('<span class="dchip info">Trazione ' + esc((DRIVE[b.drive] || DRIVE.front).it) + '</span>');
    if (a.brakeFrontOnly && !b.brakeFrontOnly) out.push('<span class="dchip good">Due freni!</span>');
    if (!a.brakeFrontOnly && b.brakeFrontOnly) out.push('<span class="dchip bad">Solo freno sinistro</span>');
    if (a.energyType !== b.energyType) out.push('<span class="dchip info">' + esc((ENERGY[b.energyType] || ENERGY.battery).it) + '</span>');
    var wa = a.weapon ? a.weapon.kind : null, wb = b.weapon ? b.weapon.kind : null;
    if (wa !== wb) out.push(wb ? '<span class="dchip good">+ ' + esc((WEAPON_NAMES[wb] || { it: wb }).it) + '</span>' : '<span class="dchip bad">Senza arma</span>');
    var ea = a.extras || [], eb = b.extras || [];
    eb.forEach(function (x) { if (ea.indexOf(x) < 0) out.push('<span class="dchip good">+ ' + esc(EXTRA_NAMES[x] || x) + '</span>'); });
    ea.forEach(function (x) { if (eb.indexOf(x) < 0) out.push('<span class="dchip bad">− ' + esc(EXTRA_NAMES[x] || x) + '</span>'); });
    return out.join('');
  }
  function slotHasNews(slot) {
    if (!gar || !gar.off) return false;
    var sc = scrapNow();
    return partsInSlot(slot).some(function (p) { return !isOwned(p.id) && partUnlocked(p) && (p.price || 0) <= sc; });
  }
  var REPAIR_TAB = '@repair';
  function showGarage(p) {
    var slots = slotsList();
    var off = atOfficina(), info = officinaInfo();
    gar = { slot: (p && p.slot) || slots[0], sel: null, t: 0, canvas: null, cw: 0, ch: 0, previewErr: false, off: off };
    if (off && hasTrips() && wearMax(wearOf()) >= 0.25 && !(p && p.slot)) gar.slot = REPAIR_TAB;   // arriving with a damaged bike: repairs first
    gar.sel = loadout()[gar.slot] || null;
    var w = wearOf();
    var tabs = '<button class="slot-tab tab-repair" data-act="gslot" data-slot="' + REPAIR_TAB + '">' + ico('wrench') + '<span>Ripara</span><i class="dot"></i></button>' +
      slots.map(function (s) {
        var n = slotName(s);
        return '<button class="slot-tab" data-act="gslot" data-slot="' + esc(s) + '">' + ico(SLOT_ICON[s] || 'bolt') + '<span>' + esc(n.it) + '</span><i class="dot"></i></button>';
      }).join('');
    var title = off && hasTrips() ? txt(info.name, 'it') : 'Garage', titleDe = off && hasTrips() ? txt(info.name, 'de') : 'Garage · Fahrrad-Vetrina';
    ui.scr.innerHTML = topBar(title, titleDe) +
      '<div class="garage-body' + (off ? ' is-officina' : ' is-vetrina') + '">' +
        '<nav class="slot-tabs scroll">' + tabs + '</nav>' +
        '<section class="bay plate accent">' +
          '<div class="bay-stage"><canvas class="bay-canvas"></canvas><div class="bay-floor"></div><div class="bay-label"></div>' +
            '<div class="bay-mode">' + (off ? (hasTrips() ? 'OFFICINA ĠUŻÈ · APERTA' : 'OFFICINA') : 'VETRINA') + '</div></div>' +
          '<div class="bay-info scroll"></div>' +
        '</section>' +
        '<section class="part-list scroll"></section>' +
      '</div>';
    gar.canvas = q1('.bay-canvas');
    sizePreview();
    renderGarageList();
    renderGaragePreview();
    if (off && hasTrips() && p && (p.atOfficina || p.trip)) {
      later(0.5, function () {
        if (ui.screen !== 'garage') return;
        RB.ui.toast(wearMax(w) >= 0.25 ? 'Mamma mia, che disastro! Ripariamo subito.' : 'Benvenuto! Che cosa montiamo oggi?',
          wearMax(w) >= 0.25 ? 'Meine Güte, was für ein Wrack! Das reparieren wir sofort.' : 'Willkommen! Was bauen wir heute ein?', { kind: 'mech', duration: 4.5 });
      }, 'screen');
    }
  }
  function sizePreview() {
    if (!gar || !gar.canvas) return;
    var c = gar.canvas, dpr = Math.min(2, root.devicePixelRatio || 1);
    var w = Math.max(1, Math.round((c.clientWidth || 300) * dpr)), h = Math.max(1, Math.round((c.clientHeight || 160) * dpr));
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
  }
  function lockLabel(pt) {
    // v13: parts.js knows every unlock (world-2 levels 31..45, the new bosses) → {it,de(,es)}
    var lr = null;
    try { if (RB.parts && typeof RB.parts.lockReason === 'function') lr = RB.parts.lockReason(pt); } catch (e) { lr = null; }
    if (lr && typeof lr === 'object' && (lr.it || lr.de)) {
      var lp = P(lr);
      return '<span class="pc-state lock' + (pt.unlockBoss ? ' boss' : '') + '">' + ico(pt.unlockBoss ? 'crest' : 'lock') + '<span class="lk-txt">' + esc(lp.main) + de(lp.help) + '</span></span>';
    }
    if (pt.unlockBoss && !bossBeaten(pt.unlockBoss)) {
      return '<span class="pc-state lock boss">' + ico('crest') + 'Sconfiggi: ' + esc(txt(bossInfo(pt.unlockBoss).name, 'it')) + '</span>';
    }
    var lv = levelById(pt.unlockLevel);
    return '<span class="pc-state lock">' + ico('lock') + 'Completa: ' + esc(lv ? lv.place || levelName(lv) : pt.unlockLevel) + '</span>';
  }
  function garageButtonFor(pt) {
    var lo = loadout(), sc = scrapNow();
    if (lo[pt.slot] === pt.id) return '<span class="pc-state on">' + ico('check') + 'Montato</span>';
    if (isOwned(pt.id)) return '<button class="btn btn-sm btn-cyan" data-act="gequip" data-id="' + esc(pt.id) + '">Monta' + de('Einbauen') + '</button>';
    if (!partUnlocked(pt)) return lockLabel(pt);
    if (!gar.off) {
      return '<span class="pc-need">' + ico('wrench') + 'Solo in officina</span>' +
        '<button class="btn btn-sm btn-fire disabled" data-act="gwhy" aria-disabled="true">' + ico('gear') + (pt.price || 0) + '</button>';
    }
    var can = (pt.price || 0) <= sc;
    return '<button class="btn btn-sm btn-fire' + (can ? '' : ' disabled') + '" data-act="gbuy" data-id="' + esc(pt.id) + '">' + ico('gear') + (pt.price || 0) + '</button>';
  }
  function upgradeRow(pt, lo) {
    if (!isOwned(pt.id) || !RB.parts || typeof RB.parts.upgradeCost !== 'function') return '';
    var lv = upgradeLevel(pt.id), max = maxUpgrade(pt.id), cost = upgradeCost(pt.id);
    if (max <= 0 || (cost == null && lv === 0)) return '';    // this part cannot be upgraded at all (e.g. "nessuno")
    // v13: 5 normal pips + 5 FOLLIA pips (levels 6..10) behind a skull; world 3: 5 gold LEGGENDA pips (11..15) behind a star
    var pips = '';
    for (var i = 0; i < max; i++) {
      var fo = isFolliaLv(i + 1), lg = isLeggendaLv(i + 1);
      if (fo && !isFolliaLv(i)) pips += '<b class="up-sep" aria-hidden="true">💀</b>';
      if (lg && !isLeggendaLv(i)) pips += '<b class="up-sep lg" aria-hidden="true">★</b>';
      pips += '<i class="' + (i < lv ? 'on' : '') + (fo ? ' fo' : '') + (lg ? ' lg' : '') + (i === lv && cost != null ? ' next' : '') + '"></i>';
    }
    var nextF = cost != null && isFolliaLv(lv + 1), curF = isFolliaLv(lv);
    var nextL = cost != null && isLeggendaLv(lv + 1), curL = isLeggendaLv(lv);
    var lock = cost != null ? upgradeLock(pt.id) : null;
    var fcls = nextL ? ' btn-leggenda' : (nextF ? ' btn-follia' : '');
    var btn;
    if (cost == null) btn = '<span class="pc-state on max' + (curF ? ' follia' : '') + (curL ? ' leggenda' : '') + '">' + (curL ? '★ LEGGENDA MAX' : (curF ? '💀 FOLLIA MAX' : 'MAX')) + '</span>';
    else if (lock) {
      btn = '<span class="up-lock">' + ico('lock') + '<span>' + esc(P(lock).main) + de(P(lock).help) + '</span></span>' +
        '<button class="btn btn-sm btn-up' + fcls + ' disabled" data-act="gupwhy" data-id="' + esc(pt.id) + '" aria-disabled="true">' + ico('lock') + ' ' + ico('gear') + cost + '</button>';
    }
    else if (!gar.off) btn = '<button class="btn btn-sm btn-up' + fcls + ' disabled" data-act="gwhy" aria-disabled="true">' + (nextF ? '💀' : ico('up')) + ' ' + ico('gear') + cost + '</button>';
    else if (nextL) {
      var lgT = P('LEGGENDA! Lv ' + (lv + 1), 'LEGENDE! Stufe ' + (lv + 1), '¡LEYENDA! Nv ' + (lv + 1));
      btn = '<button class="btn btn-sm btn-up' + fcls + (cost <= scrapNow() ? '' : ' disabled') + '" data-act="gup" data-id="' + esc(pt.id) + '">' +
        '★ ' + esc(lgT.main) + ' ' + ico('gear') + cost + de(lgT.help) + '</button>';
    }
    else btn = '<button class="btn btn-sm btn-up' + fcls + (cost <= scrapNow() ? '' : ' disabled') + '" data-act="gup" data-id="' + esc(pt.id) + '">' +
      (nextF ? '💀 FOLLIA! Lv ' + (lv + 1) : ico('up') + ' Potenzia → Lv ' + (lv + 1)) + ' ' + ico('gear') + cost + de(nextF ? 'Wahnsinns-Tuning! Stufe ' + (lv + 1) : 'Aufrüsten auf Stufe ' + (lv + 1)) + '</button>';
    // what the next level gives (only meaningful with the part mounted)
    var gain = '';
    if (cost != null) {
      var test = copyLoadout(lo); test[pt.slot] = pt.id;
      var up0 = (RB.save && RB.save.upgrades) || {}, up1 = {};
      for (var k in up0) if (Object.prototype.hasOwnProperty.call(up0, k)) up1[k] = up0[k];
      up1[pt.id] = lv + 1;
      var w = wearOf();
      gain = statDeltas(computeStats(test, { upgrades: up0, wear: w }), computeStats(test, { upgrades: up1, wear: w }));
    }
    return '<div class="pc-up' + (curF ? ' follia' : '') + (nextF ? ' next-follia' : '') + (curL ? ' leggenda' : '') + (nextL ? ' next-leggenda' : '') + '"><div class="up-head"><span class="up-pips">' + pips + '</span>' +
      '<b class="up-lv' + (curF ? ' follia' : '') + (curL ? ' leggenda' : '') + '">' + lvTag(lv) + lv + '<small>/' + max + '</small></b></div>' +
      (gain ? '<div class="deltas up-gain">' + gain + '</div>' : '') +
      '<div class="up-btn">' + btn + '</div></div>';
  }
  function vetrinaStrip() {
    if (!gar || gar.off) return '';
    return '<div class="vetrina-strip"><div class="hazard thin"></div>' +
      '<div class="vs-row"><div class="vs-txt"><b>Vetrina</b>: qui puoi solo montare i pezzi che hai già.' +
        de('Fahrrad-Vetrina: Hier kannst du nur Teile einbauen, die du schon besitzt.') +
        '<span class="vs-need">' + esc(NEED_OFFICINA.it) + ', potenziare e riparare.</span>' + de('Kaufen, aufrüsten und reparieren geht nur in der Werkstatt.') + '</div>' +
      '<button class="btn btn-sm btn-fire" data-act="officina">' + ico('wrench') + ' Vai dal meccanico' + de('Zum Mechaniker') + '</button></div></div>';
  }
  function renderRepairList() {
    var w = wearOf(), costs = repairCosts(w), sc = scrapNow(), off = gar.off;
    var eb = emergencyPatchBtn();
    var html = vetrinaStrip() + '<div class="slot-head"><b>Riparazioni</b>' + de('Reparaturen') + '</div>' +
      (eb ? '<div class="rcard emerg"><p class="muted small">' + esc(P('Sei senza rottami e la bici è a pezzi: Ġużè ti fa un rattoppo gratis.', 'Kein Schrott und das Rad ist hinüber: Ġużè flickt es dir gratis.', 'Sin chatarra y la bici destrozada: Ġużè te la parchea gratis.').main) + '</p>' + eb + '</div>' : '');
    ZONES.forEach(function (z) {
      var Z = ZONE[z], v = w[z], lvl = wearLevel(v), word = WEAR_WORD[v < 0.05 ? 0 : Math.max(1, lvl)];
      var fine = v < 0.01, cost = costs[z];
      var btn = fine ? '<span class="pc-state on">' + ico('check') + 'A posto</span>'
        : (!off ? '<span class="pc-need">' + ico('wrench') + 'Solo in officina</span><button class="btn btn-sm btn-green disabled" data-act="gwhy" aria-disabled="true">' + ico('gear') + cost + '</button>'
          : '<button class="btn btn-sm btn-green' + (cost <= sc ? '' : ' disabled') + '" data-act="grep" data-zone="' + z + '">' + ico('wrench') + ' Ripara ' + ico('gear') + cost + de('Reparieren') + '</button>');
      html += '<div class="rcard w' + lvl + '">' +
        '<div class="rc-head"><span class="rc-ico">' + ico(Z.ico) + '</span><div class="rc-name"><b>' + esc(Z.it) + '</b>' + de(Z.de) + '</div>' +
          '<span class="rc-pct">' + Math.round(v * 100) + '%</span></div>' +
        '<div class="rc-bar"><i style="width:' + (v * 100).toFixed(1) + '%"></i></div>' +
        '<div class="rc-fx"><span>' + esc(word.it) + de(word.de) + '</span>' + (fine ? '' : '<span class="dchip bad">' + esc(Z.fx) + ' −' + Math.round(v * Z.k * 100) + '%</span>') + '</div>' +
        '<div class="pc-foot">' + btn + '</div></div>';
    });
    var any = wearMax(w) >= 0.01;
    html += '<div class="rcard all">' +
      '<div class="rc-head"><span class="rc-ico">' + ico('wrench') + '</span><div class="rc-name"><b>Ripara tutto</b>' + de('Alles reparieren') + '</div></div>' +
      '<div class="pc-foot">' + (!any ? '<span class="pc-state on">' + ico('check') + 'La bici è come nuova</span>'
        : (!off ? '<span class="pc-need">' + ico('wrench') + 'Solo in officina</span><button class="btn btn-sm btn-green disabled" data-act="gwhy" aria-disabled="true">' + ico('gear') + costs.all + '</button>'
          : '<button class="btn btn-green' + (costs.all <= sc ? '' : ' disabled') + '" data-act="grep" data-zone="all">' + ico('wrench') + ' Ripara tutto ' + ico('gear') + costs.all + de('Alles reparieren') + '</button>')) +
      '</div></div>' +
      '<p class="muted small rc-note">L\'usura resta dopo ogni corsa. Lo stuffat di jackfruit di Nonna la riduce un po\' durante la corsa.' +
        de('Verschleiß bleibt nach jeder Fahrt. Nonnas Jackfruit-Eintopf verringert ihn unterwegs ein wenig.') + '</p>';
    return html;
  }
  function renderGarageList() {
    if (!gar) return;
    var tabs = ui.scr.querySelectorAll('.slot-tab');
    var worn = wearMax(wearOf()) >= 0.25;
    for (var i = 0; i < tabs.length; i++) {
      var s = tabs[i].getAttribute('data-slot');
      tabs[i].classList.toggle('on', s === gar.slot);
      if (s === REPAIR_TAB) tabs[i].classList.toggle('alert', worn);
      else tabs[i].classList.toggle('news', slotHasNews(s));
    }
    var listEl = q1('.part-list'); if (!listEl) return;
    if (gar.slot === REPAIR_TAB) { listEl.innerHTML = renderRepairList(); return; }
    var lo = loadout(), cur = computeStats(lo);
    var html = vetrinaStrip() + '<div class="slot-head"><b>' + esc(slotName(gar.slot).it) + '</b>' + de(slotName(gar.slot).de) + '</div>';
    partsInSlot(gar.slot).forEach(function (pt) {
      // Phase A: a locked part is a dark silhouette ("???"); only the unlock hint stays readable
      if (!partUnlocked(pt) && !isOwned(pt.id)) {
        html += '<div class="pcard locked mystery' + (pt.unlockBoss ? ' trophy' : '') + '" data-act="gsel" data-id="' + esc(pt.id) + '" data-quiet="1">' +
          '<div class="pc-head"><span class="pc-sil" aria-hidden="true">' + ico(SLOT_ICON[pt.slot] || 'bolt') + '</span><span class="pc-name">' + MYSTERY + '</span></div>' +
          '<div class="pc-desc muted">' + esc(P('Pezzo sconosciuto', 'Unbekanntes Teil', 'Pieza desconocida').main) + de(P('Pezzo sconosciuto', 'Unbekanntes Teil', 'Pieza desconocida').help) + '</div>' +
          '<div class="pc-foot">' + lockLabel(pt) + '</div></div>';
        return;
      }
      var test = copyLoadout(lo); test[pt.slot] = pt.id;
      var nb = (lo[pt.slot] === pt.id) ? '' : statDeltas(cur, computeStats(test));
      var tier = '', tmax = Math.max(5, pt.tier || 1); for (var t = 0; t < tmax; t++) tier += '<i class="' + (t < (pt.tier || 1) ? 'on' : '') + (t >= 5 ? ' t6' : '') + '"></i>';
      var lv = upgradeLevel(pt.id);
      var cls = 'pcard' + (lo[pt.slot] === pt.id ? ' equipped' : '') + (isOwned(pt.id) ? ' owned' : '') + (!partUnlocked(pt) && !isOwned(pt.id) ? ' locked' : '') +
        (pt.unlockBoss ? ' trophy' : '') + (gar.sel === pt.id ? ' sel' : '') + (isFolliaLv(lv) ? ' follia' : '') + (isLeggendaLv(lv) ? ' leggenda' : '') + (pt.world === 2 ? ' w2' : '') + (pt.world === 3 ? ' w3' : '');
      html += '<div class="' + cls + '" data-act="gsel" data-id="' + esc(pt.id) + '" data-quiet="1">' +
        '<div class="pc-head"><span class="pc-tier">' + tier + '</span><span class="pc-name">' + esc(txt(pt.name, 'it')) + '</span>' +
          lvBadge(lv) + (pt.unlockBoss ? '<span class="pc-trophy">' + ico('trophy') + '</span>' : '') + '</div>' +
        ((pt.world === 2 || pt.world === 3 || (pt.price || 0) > 0) ? '<div class="pc-tags">' + ((pt.price || 0) > 0 ? '<span class="pc-price">' + ico('gear') + pt.price + '</span>' : '') +
          (pt.world === 2 ? '<span class="pc-w2" title="Malta von unten">⛏ Malta di Sotto</span>' : '') +
          (pt.world === 3 ? '<span class="pc-w3" title="Malta im Himmel">☁ Malta nel Cielo</span>' : '') + '</div>' : '') +
        de(txt(pt.name, 'de'), 'pc-name-de') +
        '<div class="pc-desc">' + esc(txt(pt.desc, 'it')) + de(txt(pt.desc, 'de')) + '</div>' +
        (nb ? '<div class="deltas">' + nb + '</div>' : '') +
        '<div class="pc-foot">' + garageButtonFor(pt) + '</div>' +
        upgradeRow(pt, lo) + '</div>';
    });
    listEl.innerHTML = html;
  }
  function markGarageSel() {
    var cards = ui.scr.querySelectorAll('.pcard');
    for (var i = 0; i < cards.length; i++) cards[i].classList.toggle('sel', cards[i].getAttribute('data-id') === gar.sel);
  }
  function previewLoadout() {
    var lo = copyLoadout(loadout());
    if (gar && gar.sel) { var pt = partById(gar.sel); if (pt && (isOwned(pt.id) || partUnlocked(pt))) lo[pt.slot] = pt.id; }
    return lo;
  }
  function wearChips() {
    var w = wearOf();
    if (wearMax(w) < 0.05) return '';
    return '<div class="wear-chips">' + ZONES.map(function (z) {
      return w[z] < 0.05 ? '' : '<span class="schip wz w' + wearLevel(w[z]) + '">' + ico(ZONE[z].ico) + esc(ZONE[z].it) + ' ' + Math.round(w[z] * 100) + '%</span>';
    }).join('') + '</div>';
  }
  function renderGaragePreview() {
    if (!gar) return;
    var lo = loadout(), plo = previewLoadout();
    var cur = computeStats(lo), pre = computeStats(plo);
    var pt = gar.sel ? partById(gar.sel) : null;
    if (pt && !isOwned(pt.id) && !partUnlocked(pt)) pt = null;          // a locked part is never previewed
    var trying = pt && lo[pt.slot] !== pt.id;
    var lbl = q1('.bay-label');
    if (lbl) lbl.innerHTML = trying ? '<span class="try">PROVA</span> ' + esc(txt(pt.name, 'it')) : '<span class="cur">LA TUA BICI</span>';
    var warns = compatWarnings(plo).map(function (w) { return '<div class="compat">⚠ ' + esc(w.it) + de(w.de) + '</div>'; }).join('');
    var info = q1('.bay-info');
    if (info) info.innerHTML = ratingBars(rating(pre), trying ? rating(cur) : null) + statChips(pre) + wearChips() + warns;
  }
  function refreshScrapChip() { var chip = q1('.scrap-chip:not(.run) b'); if (chip) setScrapEl(chip, scrapBal()); }
  function equipPart(id) {
    var pt = partById(id); if (!pt || !isOwned(id) || !gar) return;
    RB.save.loadout[pt.slot] = id;
    persist();
    sfx('buy');
    gar.sel = id;
    renderGarageList(); renderGaragePreview();
    var w = compatWarnings(loadout());
    if (w.length) RB.ui.toast('⚠ ' + w[0].it, w[0].de, { kind: 'info', duration: 5 });
    else RB.ui.toast('Montato: ' + txt(pt.name, 'it'), 'Eingebaut: ' + txt(pt.name, 'de'), { kind: 'info' });
  }
  function buyPart(id) {
    var pt = partById(id); if (!pt || isOwned(id) || !gar) return;
    if (!partUnlocked(pt)) return;
    if (!gar.off) { RB.ui.toast(NEED_OFFICINA.it, NEED_OFFICINA.de, { kind: 'info' }); return; }
    var sc = scrapNow(), price = pt.price || 0;
    if (price > sc) {
      RB.ui.toast('Ti mancano ' + (price - sc) + ' rottami', 'Dir fehlen ' + (price - sc) + ' Schrottteile', { kind: 'info' });
      gar.sel = id; markGarageSel(); renderGaragePreview();
      return;
    }
    var after = copyLoadout(loadout()); after[pt.slot] = id;
    var warn = compatWarnings(after).map(function (w) { return '<div class="compat">⚠ ' + esc(w.it) + de(w.de) + '</div>'; }).join('');
    RB.ui.modal({
      title: 'Comprare?',
      html: '<div class="buy-box"><b>' + esc(txt(pt.name, 'it')) + '</b>' + de(txt(pt.name, 'de')) +
        '<div class="buy-price">' + ico('gear') + price + ' <small>→ ti restano ' + (sc - price) + '</small></div>' + warn + '</div>',
      de: 'Kaufen und gleich einbauen?',
      buttons: [
        { label: 'Annulla', de: 'Abbrechen', cls: 'btn-metal' },
        { label: 'Compra e monta', de: 'Kaufen & einbauen', cls: 'btn-fire', onClick: function () {
          if (isOwned(id) || scrapNow() < price) return;
          var done = false;
          if (RB.parts && typeof RB.parts.buy === 'function') {
            var r = null; try { r = RB.parts.buy(id); } catch (e) { log(e); r = null; }
            if (r && r.ok === false) { var why = reasonOf(r, 'Non si può comprare adesso.', 'Das geht gerade nicht.'); RB.ui.toast(why.it, why.de, { kind: 'info', duration: 4 }); return; }
            done = isOwned(id);
          }
          if (!done) { RB.save.scrap = sc - price; RB.save.owned.push(id); }
          RB.save.loadout[pt.slot] = id;
          persist();
          sfx('buy'); buzz(25);
          if (!gar) return;
          gar.sel = id;
          refreshScrapChip();
          renderGarageList(); renderGaragePreview();
          var cw = compatWarnings(loadout());
          if (cw.length) RB.ui.toast('⚠ ' + cw[0].it, cw[0].de, { kind: 'info', duration: 5 });
          else RB.ui.toast('Nuovo pezzo: ' + txt(pt.name, 'it'), txt(pt.name, 'de'), { kind: 'info' });
          // v5: Ġużè has a word to say about his excavator tracks (once)
          if (pt.visual && pt.visual.kind === 'tracks' && RB.save && !RB.save.tracksTalk) {
            RB.save.tracksTalk = true; persist();
            later(1.6, function () {
              RB.ui.toast('Ġużè: «Cingoli! Adesso sali anche sui muri. Ma in aria voli come un frigorifero: niente salti mortali!»',
                'Ġużè: „Kettenraupen! Jetzt fährst du sogar Wände hoch. Aber in der Luft fliegst du wie ein Kühlschrank: keine Saltos!“',
                { kind: 'info', duration: 7, es: 'Ġużè: «¡Orugas! Ahora subes hasta por las paredes. Pero en el aire vuelas como una nevera: ¡nada de volteretas!»' });
            }, 'tracks-talk');
          }
        } }
      ]
    });
  }
  function upgradePart(id) {
    var pt = partById(id); if (!pt || !isOwned(id) || !gar) return;
    if (!gar.off) { RB.ui.toast(NEED_OFFICINA.it, NEED_OFFICINA.de, { kind: 'info' }); return; }
    var cost = upgradeCost(id); if (cost == null) return;
    var sc = scrapNow(), lv = upgradeLevel(id);
    if (cost > sc) { RB.ui.toast('Ti mancano ' + (cost - sc) + ' rottami', 'Dir fehlen ' + (cost - sc) + ' Schrottteile', { kind: 'info' }); return; }
    var r = null, ok = false;
    if (typeof RB.parts.upgrade === 'function') {
      try { r = RB.parts.upgrade(id); } catch (e) { log(e); r = null; }
      if (r && r.ok === false) { var why = reasonOf(r, 'Non si può potenziare adesso.', 'Aufrüsten geht gerade nicht.'); RB.ui.toast(why.it, why.de, { kind: 'info', duration: 4, es: why.es || null }); return; }
      ok = upgradeLevel(id) > lv;
    }
    if (!ok) {
      if (!RB.save.upgrades) RB.save.upgrades = {};
      RB.save.upgrades[id] = lv + 1; RB.save.scrap = sc - cost;
    }
    persist();
    sfx('buy'); buzz(25);
    gar.sel = id;
    refreshScrapChip();
    renderGarageList(); renderGaragePreview();
    var card = null, cards = ui.scr.querySelectorAll('.pcard');
    for (var i = 0; i < cards.length; i++) if (cards[i].getAttribute('data-id') === id) card = cards[i];
    var nl = upgradeLevel(id), fol = isFolliaLv(nl), leg = isLeggendaLv(nl);
    if (card) { card.classList.add('upgraded'); if (fol) card.classList.add('follia-up'); if (leg) card.classList.add('leggenda-up'); }
    if (leg) {
      RB.ui.toast('★ LEGGENDA ' + nl + '! ' + txt(pt.name, 'it') + ' entra nella leggenda!', 'LEGENDE Stufe ' + nl + '! ' + txt(pt.name, 'de') + ' wird zur Legende!',
        { kind: 'mech', duration: 3.5, es: '★ ¡LEYENDA ' + nl + '! ¡' + (txt(pt.name, 'es') || txt(pt.name, 'it')) + ' entra en la leyenda!' });
      buzz([30, 30, 30, 30, 90]);
    } else if (fol) {
      RB.ui.toast('💀 FOLLIA ' + nl + '! ' + txt(pt.name, 'it') + ' è impazzito!', 'WAHNSINN Stufe ' + nl + '! ' + txt(pt.name, 'de') + ' dreht durch!',
        { kind: 'mech', duration: 3.5, es: '💀 ¡LOCURA ' + nl + '! ¡' + (txt(pt.name, 'es') || txt(pt.name, 'it')) + ' se ha vuelto loco!' });
      buzz([30, 30, 60]);
    } else RB.ui.toast('Potenziato: ' + txt(pt.name, 'it') + ' · Lv ' + nl, 'Aufgerüstet: ' + txt(pt.name, 'de') + ' · Stufe ' + nl, { kind: 'info' });
  }
  function repairZone(zone) {
    if (!gar || !zone) return;
    if (!gar.off) { RB.ui.toast(NEED_OFFICINA.it, NEED_OFFICINA.de, { kind: 'info' }); return; }
    var w = wearOf(), costs = repairCosts(w), cost = costs[zone], sc = scrapNow();
    if (cost == null) return;
    if ((zone === 'all' ? wearMax(w) : w[zone]) < 0.01) return;
    if (cost > sc) { RB.ui.toast('Ti mancano ' + (cost - sc) + ' rottami', 'Dir fehlen ' + (cost - sc) + ' Schrottteile', { kind: 'info' }); return; }
    var r = null, ok = false;
    if (RB.parts && typeof RB.parts.repair === 'function') {
      try { r = RB.parts.repair(zone); } catch (e) { log(e); r = null; }
      if (r && r.ok === false) { var why = reasonOf(r, 'Non si può riparare adesso.', 'Reparieren geht gerade nicht.'); RB.ui.toast(why.it, why.de, { kind: 'info', duration: 4 }); return; }
      var w2 = wearOf();
      ok = zone === 'all' ? wearMax(w2) < wearMax(w) : w2[zone] < w[zone];
    }
    if (!ok) {
      if (!RB.save.wear) RB.save.wear = { motor: 0, wheels: 0, frame: 0 };
      (zone === 'all' ? ZONES : [zone]).forEach(function (z) { RB.save.wear[z] = 0; });
      RB.save.scrap = sc - cost;
    }
    persist();
    sfx('buy'); buzz(25);
    refreshScrapChip();
    renderGarageList(); renderGaragePreview();
    var name = zone === 'all' ? { it: 'Tutta la bici', de: 'Das ganze Rad' } : ZONE[zone];
    RB.ui.toast('Riparato: ' + name.it + '!', 'Repariert: ' + name.de + '!', { kind: 'mech' });
  }
  function updateGarage(dt) {
    if (!gar || !gar.canvas || !RB.render || !RB.render.drawBikePreview || gar.previewErr) return;
    gar.t += dt;
    try { RB.render.drawBikePreview(gar.canvas, previewLoadout(), gar.t); }
    catch (e) { gar.previewErr = true; log(e); }
  }

  // ------------------------------------------------------------------ play (HUD + controls)
  function showPlay() {
    var s = RB.game && RB.game.session;
    if (!s) { renderMissing('Nessuna corsa attiva'); return; }
    var st = s.stats || computeStats(loadout()) || {};
    var en = ENERGY[st.energyType] || ENERGY.battery;
    var def = s.def || {}, lvl = s.level || {};
    var sx = lvl.startX || 0, fx = (lvl.finishX != null ? lvl.finishX : sx + 1), span = Math.max(1, fx - sx);
    var chaseType = def.chase ? (def.chase.type === 'raiders' ? 'raiders' : 'storm') : null;
    var boost = !!st.boost;
    var trip = s.kind === 'trip' || def.kind === 'trip';
    var fire = !!(st.weapon && st.weapon.kind && st.weapon.kind !== 'ram');   // "ram" is passive
    var wname = fire ? (WEAPON_NAMES[st.weapon.kind] || { it: 'Arma' }).it : '';
    var objs = (s.sim && s.sim.objects) || lvl.objects || [];
    var jfObjs = objs.filter(function (o) { return o && o.type === 'jackfruit'; });
    var bossT = bossTypeOf(def);
    var bossMark = '';
    if (bossT && def.boss && typeof def.boss === 'object' && isFinite(+def.boss.x0)) {
      bossMark = '<i class="pboss" style="left:' + (clamp((def.boss.x0 - sx) / span, 0, 1) * 100).toFixed(2) + '%">' + ico('crest') + '</i>';
    }
    var stew = inv().stew;
    var place = trip ? txt(officinaInfo().name, 'it') : (def.place || levelName(def));
    // v13 FURIA TOTALE: meter under the progress bar + a button over Gas (key R)
    var hasFury = !!(s.fury || (RB.game && typeof RB.game.fury === 'function'));
    ui.scr.innerHTML =
      '<div class="hud">' +
        '<div class="hud-left">' +
          '<div class="meter m-energy et-' + esc(st.energyType || 'battery') + '"><span class="m-ico">' + ico(en.ico) + '</span><div class="m-body"><span class="m-lbl">' + esc(en.it) + '</span><span class="m-bar"><i class="m-fill"></i></span></div></div>' +
          '<div class="meter m-hp"><span class="m-ico">' + ico('wrench') + '</span><div class="m-body"><span class="m-lbl">Integrità</span><span class="m-bar"><i class="m-fill"></i></span></div></div>' +
          (boost ? '<div class="meter m-boost"><span class="m-ico">' + ico('flame') + '</span><div class="m-body"><span class="m-lbl">Boost</span><span class="m-bar"><i class="m-fill"></i></span></div></div>' : '') +
          '<div class="wear-row">' +
            ZONES.map(function (z) { return '<span class="wz w0" data-z="' + z + '">' + ico(ZONE[z].ico) + '</span>'; }).join('') +
            '<span class="jf-count' + (jfObjs.length ? '' : ' none') + '">' + ico('jack') + '<b>0</b><small>/' + jfObjs.length + '</small></span>' +
          '</div>' +
          '<div class="combo"><b class="combo-x">×1</b><span class="combo-pts">0</span><span class="combo-t"><i></i></span></div>' +
        '</div>' +
        '<div class="hud-center">' +
          '<div class="lvl-tag">' + (trip ? ico('wrench') + ' ' : '<b>' + esc(def.n || '') + '</b> ') + esc(place) + '</div>' +
          '<div class="prog"><span class="prog-track"><i class="prog-fill"></i>' + bossMark +
            (chaseType ? '<span class="pm-wrap pm-chase-wrap"><span class="pm pm-chase ' + chaseType + '">' + ico(chaseType === 'raiders' ? 'skull' : 'storm') + '</span></span>' : '') +
            '<span class="pm-wrap pm-bike-wrap"><span class="pm pm-bike"></span></span>' +
          '</span><span class="prog-flag">' + ico(trip ? 'wrench' : 'flag') + '</span></div>' +
          (chaseType ? '<div class="chase-warn">' + (chaseType === 'raiders' ? 'I CORSARI!' : 'LA TEMPESTA!') + ' <b class="cw-dist"></b></div>' : '') +
          '<div class="wind"><span class="wind-arr">' + ico('wind') + '</span><b>0</b><small>m/s</small></div>' +
          (hasFury ? '<div class="fury-meter"><span class="fm-lbl">' + ico('flame') + 'FURIA</span><span class="fm-bar"><i class="fm-fill"></i></span><b class="fm-t"></b></div>' : '') +
        '</div>' +
        '<div class="hud-right">' +
          '<div class="hud-num"><span class="timer">0:00.0</span><span class="speed"><b>0</b> km/h</span></div>' +
          '<div class="hud-chips"><div class="chip scrap-chip run">' + ico('gear') + '<b>0</b></div>' +
            (scrapBal() < 0 ? '<div class="chip scrap-chip debt neg" title="Debito · Schulden">' + ico('skull') + '<b>' + fmtScrap(scrapBal()) + '</b></div>' : '') + diffChip('in-hud') +
            (trip ? '<div class="chip risk-chip" title="A rischio">' + ico('skull') + '<b>' + scrapNow() + '</b></div>' : '') + '</div>' +
          '<button class="pause-btn" data-act="pause" aria-label="Pausa">' + ico('pause') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="fury-fx"></div>' +
      '<div class="controls' + (boost ? ' has-boost' : '') + (fire ? ' has-fire' : '') + (hasFury ? ' has-fury' : '') + '">' +
        '<div class="ctl ctl-brake" data-ctl="brake" role="button" aria-label="Freno"><span class="ctl-ico">' + ico('arrowL') + '</span><span class="ctl-lbl">Freno</span></div>' +
        '<button class="stew-btn' + (stew > 0 ? '' : ' none') + '" data-act="eat" data-quiet="1" aria-label="Mangia lo stuffat di jackfruit di Nonna"><span class="sb-ico">' + ico('pot') + '</span><span class="sb-lbl">Mangia!</span><b class="sb-n">' + stew + '</b></button>' +
        (boost ? '<div class="ctl ctl-boost" data-ctl="boost" role="button" aria-label="Boost"><span class="ctl-ico">' + ico('flame') + '</span><span class="ctl-lbl">Boost</span></div>' : '') +
        (fire ? '<div class="ctl ctl-fire" data-ctl="fire" role="button" aria-label="Fuoco: ' + esc(wname) + '"><span class="ctl-ico">' + ico('target') + '</span><span class="ctl-lbl">Fuoco</span></div>' : '') +
        '<div class="ctl ctl-dodge" data-ctl="dodge" role="button" aria-label="Schivata"><span class="ctl-ico">' + SWOOSH + '</span><span class="ctl-lbl">Schiva</span></div>' +
        (hasFury ? '<div class="ctl ctl-fury" data-ctl="fury" role="button" aria-label="Furia totale"><i class="cf-fill"></i><span class="ctl-ico">' + ico('flame') + '</span><span class="ctl-lbl">Furia</span></div>' : '') +
        '<div class="ctl ctl-gas" data-ctl="gas" role="button" aria-label="Gas"><span class="ctl-ico">' + ico('arrowR') + '</span><span class="ctl-lbl">Gas</span></div>' +
      '</div>' +
      '<div class="earrow left"><span class="ea-ico">' + ico('skull') + '</span><b></b></div>' +
      '<div class="earrow right"><b></b><span class="ea-ico">' + ico('skull') + '</span></div>' +
      '<div class="boss-bar"><div class="bbar-head"><span class="bbar-crest">' + ico('crest') + '</span><b class="bbar-name"></b><span class="bbar-phase"></span></div><span class="bbar-track"><i class="bbar-fill"></i></span></div>' +
      '<div class="trick-pop"></div>' +
      '<div class="fury-pop"></div>' +
      '<div class="boss-card"></div>' +
      '<div class="banner"></div>' +
      '<div class="dmg"></div>' +
      (rotateDismissed ? '' : '<div class="rotate-hint"><span class="rh-phone">' + ico('phone') + '</span><div class="rh-txt"><b>Gira il telefono</b>' + de('Handy drehen – quer fährt es sich besser', 'always') + '</div><button class="btn btn-sm btn-metal" data-act="rot-x">OK</button></div>');
    var r = ui.scr;
    var wz = {}, wzEls = r.querySelectorAll('.wear-row .wz');
    for (var i = 0; i < wzEls.length; i++) wz[wzEls[i].getAttribute('data-z')] = wzEls[i];
    hud = {
      s: s, sx: sx, span: span, trip: trip,
      energy: q1('.m-energy', r), eFill: q1('.m-energy .m-fill', r),
      hp: q1('.m-hp', r), hFill: q1('.m-hp .m-fill', r),
      boost: q1('.m-boost', r), bFill: q1('.m-boost .m-fill', r),
      pFill: q1('.prog-fill', r), bike: q1('.pm-bike-wrap', r), chase: q1('.pm-chase-wrap', r),
      chaseWarn: q1('.chase-warn', r), cwDist: q1('.cw-dist', r),
      timer: q1('.timer', r), speed: q1('.speed b', r), scrap: q1('.scrap-chip b', r),
      boostBtn: q1('.ctl-boost', r), banner: q1('.banner', r), dmg: q1('.dmg', r),
      // v2
      wz: wz, jf: q1('.jf-count', r), jfN: q1('.jf-count b', r), jfObjs: jfObjs,
      combo: q1('.combo', r), comboX: q1('.combo-x', r), comboPts: q1('.combo-pts', r), comboT: q1('.combo-t i', r),
      wind: q1('.wind', r), windArr: q1('.wind-arr', r), windN: q1('.wind b', r), hasWind: !!def.wind,
      stewBtn: q1('.stew-btn', r), stewN: q1('.sb-n', r),
      arrL: q1('.earrow.left', r), arrLN: q1('.earrow.left b', r), arrR: q1('.earrow.right', r), arrRN: q1('.earrow.right b', r),
      bossBar: q1('.boss-bar', r), bossName: q1('.bbar-name', r), bossPhase: q1('.bbar-phase', r), bossFill: q1('.bbar-fill', r),
      pop: q1('.trick-pop', r), bossCard: q1('.boss-card', r), bossCardUntil: -1,
      // v13 fury
      furyMeter: q1('.fury-meter', r), fmFill: q1('.fm-fill', r), fmT: q1('.fm-t', r), cfFill: q1('.ctl-fury .cf-fill', r),
      furyFx: q1('.fury-fx', r), furyPop: q1('.fury-pop', r), furyEv: null, furyDur: 0, furyEnd: 0,
      c: {}, lastDmg: -1, slowAt: 0, evCombo: null
    };
    bindControls(r);
  }

  function setTf(el, v) { if (el) el.style.transform = v; }
  function updatePlay() {
    var s = RB.game && RB.game.session;
    if (!hud || !s) return;
    if (hud.s !== s) return;   // a different session will rebuild via show('play')
    var st = s.sim && s.sim.state; if (!st) return;
    var c = hud.c;
    // energy
    var e = st.energyMax ? clamp(st.energy / st.energyMax, 0, 1) : 0;
    e = Math.round(e * 200) / 200;
    if (e !== c.e) {
      c.e = e; setTf(hud.eFill, 'scaleX(' + e + ')');
      var low = e < 0.2;
      if (low !== c.eLow) { c.eLow = low; hud.energy.classList.toggle('low', low); }
    }
    // integrity
    var h = st.hpMax ? clamp(st.hp / st.hpMax, 0, 1) : 0;
    h = Math.round(h * 200) / 200;
    if (h !== c.h) {
      c.h = h; setTf(hud.hFill, 'scaleX(' + h + ')');
      var hl = h < 0.3;
      if (hl !== c.hLow) { c.hLow = hl; hud.hp.classList.toggle('low', hl); }
    }
    // boost
    if (hud.boost) {
      var b = st.boostMax ? clamp(st.boost / st.boostMax, 0, 1) : 0;
      b = Math.round(b * 100) / 100;
      if (b !== c.b) { c.b = b; setTf(hud.bFill, 'scaleX(' + b + ')'); }
      var bing = !!st.boosting;
      if (bing !== c.bing) { c.bing = bing; hud.boost.classList.toggle('active', bing); if (hud.boostBtn) hud.boostBtn.classList.toggle('firing', bing); }
      var empty = (st.boost || 0) < 0.08;
      if (empty !== c.bEmpty) { c.bEmpty = empty; if (hud.boostBtn) hud.boostBtn.classList.toggle('empty', empty); }
    }
    // v4 dodge button: dimmed while cooling down, glowing during the i-frames
    var dg = st.dodge, dEl = ctlEls.dodge;
    if (dg && dEl) {
      var dState = dg.active ? 2 : (dg.ready ? 0 : 1);
      if (dState !== c.dState) { c.dState = dState; dEl.classList.toggle('cooling', dState === 1); dEl.classList.toggle('dodging', dState === 2); }
    }
    if (hud.furyMeter) updateFury(s, c);
    // progress
    var p = clamp(st.progress != null ? st.progress : ((st.x - hud.sx) / hud.span), 0, 1);
    p = Math.round(p * 400) / 400;
    if (p !== c.p) { c.p = p; setTf(hud.pFill, 'scaleX(' + p + ')'); setTf(hud.bike, 'translateX(' + (p * 100).toFixed(2) + '%)'); }
    if (hud.chase) {
      var cx = st.chaseX;
      var vis = cx != null && isFinite(cx);
      if (vis !== c.cVis) { c.cVis = vis; hud.chase.classList.toggle('vis', vis); }
      if (vis) {
        var cp = Math.round(clamp((cx - hud.sx) / hud.span, 0, 1) * 400) / 400;
        if (cp !== c.cp) { c.cp = cp; setTf(hud.chase, 'translateX(' + (cp * 100).toFixed(2) + '%)'); }
        var gap = Math.max(0, Math.round(st.x - cx));
        var danger = gap < 14 && !st.crashed && !st.finished;
        if (danger !== c.danger) { c.danger = danger; if (hud.chaseWarn) hud.chaseWarn.classList.toggle('on', danger); }
        if (danger && gap !== c.gap) { c.gap = gap; if (hud.cwDist) hud.cwDist.textContent = gap + ' m'; }
      } else if (c.danger) { c.danger = false; if (hud.chaseWarn) hud.chaseWarn.classList.remove('on'); }
    }
    // numbers
    var tt = fmtTime(s.time || 0);
    if (tt !== c.tt) { c.tt = tt; hud.timer.textContent = tt; }
    var sp = Math.round(Math.abs(st.speed || 0) * 3.6);
    if (sp !== c.sp) { c.sp = sp; hud.speed.textContent = sp; }
    var sc = s.scrap || 0;
    if (sc !== c.sc) {
      if (c.sc != null && sc > c.sc) { hud.scrap.parentNode.classList.remove('bump'); void hud.scrap.parentNode.offsetWidth; hud.scrap.parentNode.classList.add('bump'); }
      c.sc = sc; hud.scrap.textContent = sc;
    }
    updateCombo(s);
    updateBossBar(s);
    // slower-changing things: ~8 times a second
    if (ui.clock - hud.slowAt >= 0.12) { hud.slowAt = ui.clock; updatePlaySlow(s, st); }
    syncControls();
  }
  // v13 FURIA TOTALE. s.fury = { meter 0..1, active, t: seconds LEFT while active, dur, ready }
  // (bus 'furyMeter' / 'furyStart' {dur} keep it alive when the session has no s.fury object)
  function updateFury(s, c) {
    var fu = s.fury || hud.furyEv;
    var fm = fu ? clamp(num(fu.meter), 0, 1) : 0;
    var act = !!(fu && fu.active), rem = 0;
    var ready = !act && !!(fu && (fu.ready || fm >= 0.999));
    var f = fm;
    if (act) {
      var dur = num(fu.dur, hud.furyDur);
      rem = (fu.t != null && isFinite(+fu.t)) ? +fu.t : Math.max(0, hud.furyEnd - ui.clock);
      f = dur > 0 ? clamp(rem / dur, 0, 1) : fm;
    }
    f = Math.round(f * 100) / 100;
    if (f !== c.fm) { c.fm = f; setTf(hud.fmFill, 'scaleX(' + f + ')'); setTf(hud.cfFill, 'scaleY(' + f + ')'); }
    var stt = act ? 2 : (ready ? 1 : 0);
    if (stt !== c.fSt) {
      c.fSt = stt;
      var b = ctlEls.fury;
      hud.furyMeter.classList.toggle('ready', stt === 1); hud.furyMeter.classList.toggle('active', stt === 2);
      if (b) { b.classList.toggle('ready', stt === 1); b.classList.toggle('active', stt === 2); b.classList.toggle('empty', stt === 0); }
      if (hud.furyFx) hud.furyFx.classList.toggle('on', stt === 2);
      if (ui.scr) ui.scr.classList.toggle('fury-on', stt === 2);
    }
    var ts = act ? (Math.ceil(Math.max(0, rem)) + 's') : (ready ? (KB.on ? 'R!' : '!') : '');
    if (ts !== c.fT) { c.fT = ts; if (hud.fmT) hud.fmT.textContent = ts; }
  }
  function furyPopShow(cls, html, dur) {
    if (!hud || !hud.furyPop) return;
    var el = hud.furyPop;
    el.className = 'fury-pop';
    el.innerHTML = html;
    void el.offsetWidth;
    el.className = 'fury-pop show ' + cls;
    cancelTag('furypop');
    later(dur || 1.6, function () { if (hud && hud.furyPop === el) el.className = 'fury-pop'; }, 'furypop');
  }
  function onFuryReady() {
    if (!hud || ui.screen !== 'play') return;
    var pr = P('FURIA PRONTA!', 'Wut bereit!', '¡FURIA LISTA!');
    furyPopShow('ready', '<b class="fp-name">' + esc(pr.main) + '</b>' + deHud(pr.help, 'fp-de') +
      '<span class="fp-key">' + (KB.on ? 'R' : ico('flame')) + '</span>', 1.5);
    buzz([20, 30, 20]);
    hud.slowAt = 0;
  }
  function onFuryStart(e) {
    if (!hud || ui.screen !== 'play') return;
    var dur = num(e && e.dur, 0);
    hud.furyDur = dur; hud.furyEnd = ui.clock + dur;
    if (!(RB.game && RB.game.session && RB.game.session.fury)) hud.furyEv = { meter: 1, active: true, dur: dur };
    var pr = P('FURIA TOTALE!', 'TOTALE WUT!', '¡FURIA TOTAL!');
    furyPopShow('start', '<b class="fp-name">' + esc(pr.main) + '</b>' + deHud(pr.help, 'fp-de'), 2.2);
    buzz([60, 40, 90]);
  }
  function onFuryEnd() {
    if (!hud) return;
    if (hud.furyEv) hud.furyEv = { meter: 0, active: false };
    hud.furyEnd = 0;
  }
  function onFuryMeter(e) {
    if (!hud || !e) return;
    var s = RB.game && RB.game.session;
    if (s && s.fury) return;                        // the session object is read every frame
    var m = clamp(num(e.meter), 0, 1);
    hud.furyEv = { meter: m, active: !!(hud.furyEv && hud.furyEv.active && hud.furyEnd > ui.clock), ready: m >= 0.999 };
  }
  function updateCombo(s) {
    var c = hud.c, tr = s.tricks, cb = tr && tr.combo;
    var on, mult, pts, tm;
    if (cb) { on = (cb.count || 0) > 0 && (cb.points || 0) > 0; mult = cb.mult || 1; pts = (cb.points || 0) * mult; tm = cb.timer; }
    else if (hud.evCombo) { on = true; mult = hud.evCombo.mult; pts = hud.evCombo.points; tm = hud.evCombo.until - ui.clock; if (tm <= 0) { hud.evCombo = null; on = false; } }
    else on = false;
    if (on !== c.cbOn) { c.cbOn = on; hud.combo.classList.toggle('on', on); }
    if (!on) return;
    mult = Math.round(mult * 10) / 10;
    if (mult !== c.cbM) {
      c.cbM = mult; hud.comboX.textContent = '×' + mult;
      var cls = 'combo on m' + clamp(Math.floor(mult), 1, 5);
      if (hud.combo.className !== cls) hud.combo.className = cls;
    }
    pts = Math.round(pts);
    if (pts !== c.cbP) { c.cbP = pts; hud.comboPts.textContent = pts; }
    var f = Math.round(clamp((+tm || 0) / 2.5, 0, 1) * 50) / 50;
    if (f !== c.cbT) { c.cbT = f; setTf(hud.comboT, 'scaleX(' + f + ')'); }
  }
  function updateBossBar(s) {
    var c = hud.c, mgr = s.enemies, boss = mgr && mgr.boss;
    var on = !!(boss && !boss.dead && boss.hpMax > 0);
    if (on !== c.bossOn) { c.bossOn = on; hud.bossBar.classList.toggle('on', on); }
    if (!on) return;
    var key = boss.id != null ? boss.id : boss.type;
    if (key !== c.bossKey) {
      c.bossKey = key; c.bossHp = -1; c.bossPh = null; c.bossPh0 = false;
      hud.bossName.textContent = txt(bossInfo(boss.type, boss).name, 'it');
    }
    var f = Math.round(clamp(boss.hp / boss.hpMax, 0, 1) * 250) / 250;
    if (f !== c.bossHp) {
      if (c.bossHp >= 0 && f < c.bossHp) { hud.bossBar.classList.remove('hit'); void hud.bossBar.offsetWidth; hud.bossBar.classList.add('hit'); }
      c.bossHp = f; setTf(hud.bossFill, 'scaleX(' + f + ')');
    }
    var ph = boss.phase != null ? boss.phase : null;
    if (ph !== c.bossPh) {
      c.bossPh = ph;
      if (ph === 0) c.bossPh0 = true;          // phases counted from 0 → show them from 1
      hud.bossPhase.textContent = (typeof ph === 'number' && isFinite(ph)) ? 'FASE ' + (Math.floor(ph) + (c.bossPh0 ? 1 : 0)) + (boss.phases > 1 ? '/' + Math.floor(boss.phases) : '') : '';
    }
  }
  function viewRange(st) {
    var v = null;
    try { v = RB.render && typeof RB.render.getView === 'function' ? RB.render.getView() : null; } catch (e) { v = null; }
    if (v && isFinite(v.x0) && isFinite(v.x1) && v.x1 > v.x0) return v;
    var portrait = (root.innerHeight || 0) > (root.innerWidth || 0);
    return portrait ? { x0: st.x - 5.5, x1: st.x + 8.5 } : { x0: st.x - 9, x1: st.x + 15 };
  }
  function setArrow(el, nEl, key, on, dist, boss, c) {
    var sig = on ? (Math.round(dist / 2) * 2) + (boss ? 'b' : '') : '';
    if (c[key] === sig) return;
    c[key] = sig;
    if (!on) { el.classList.remove('on'); return; }
    el.classList.add('on');
    el.classList.toggle('boss', !!boss);
    nEl.textContent = Math.round(dist / 2) * 2 + ' m';
  }
  function updatePlaySlow(s, st) {
    var c = hud.c, i;
    // wear
    var w = wearOf(st.wear || null);
    for (i = 0; i < ZONES.length; i++) {
      var z = ZONES[i], lv = wearLevel(w[z]);
      if (c['w_' + z] !== lv) { c['w_' + z] = lv; if (hud.wz[z]) hud.wz[z].className = 'wz w' + lv; }
    }
    // jackfruit collected in this ride
    if (hud.jfObjs.length) {
      var jf = 0;
      for (i = 0; i < hud.jfObjs.length; i++) if (hud.jfObjs[i].dead) jf++;
      if (typeof s.jackfruit === 'number' && s.jackfruit > jf) jf = s.jackfruit;
      if (jf !== c.jf) {
        if (c.jf != null && jf > c.jf) { hud.jf.classList.remove('bump'); void hud.jf.offsetWidth; hud.jf.classList.add('bump'); }
        c.jf = jf; hud.jfN.textContent = jf;
      }
    }
    // stew in the pot
    var stew = inv().stew;
    if (stew !== c.stew) { c.stew = stew; hud.stewN.textContent = stew; hud.stewBtn.classList.toggle('none', stew <= 0); }
    var hurt = stew > 0 && st.hpMax > 0 && st.hp / st.hpMax < 0.4 && !st.crashed;
    if (hurt !== c.stewHurt) { c.stewHurt = hurt; hud.stewBtn.classList.toggle('urge', hurt); }
    // wind
    var wx = num(st.wind), wy = num(st.windY), mag = Math.sqrt(wx * wx + wy * wy);
    var wOn = mag >= 0.8 || (hud.hasWind && mag >= 0.3);
    if (wOn !== c.wOn) { c.wOn = wOn; hud.wind.classList.toggle('on', wOn); }
    if (wOn) {
      var wn = Math.round(mag);
      if (wn !== c.wN) { c.wN = wn; hud.windN.textContent = wn; }
      var ang = Math.round(Math.atan2(-wy, wx) * 180 / Math.PI / 15) * 15;
      if (ang !== c.wA) { c.wA = ang; setTf(hud.windArr, 'rotate(' + ang + 'deg)'); }
      var kind = (wx <= -1 ? 'head' : (wx >= 1 ? 'tail' : (wy > 0.5 ? 'up' : 'calm'))) + (mag >= 9 ? ' gust' : '');
      if (kind !== c.wK) { c.wK = kind; hud.wind.className = 'wind on ' + kind; }
    }
    // enemies outside the picture
    var mgr = s.enemies, list = mgr && mgr.list;
    var lD = 1e9, rD = 1e9, lB = false, rB = false;
    if (list && list.length && !st.crashed && !st.finished) {
      var v = viewRange(st);
      for (i = 0; i < list.length; i++) {
        var en = list[i];
        if (!en || en.dead || !isFinite(en.x)) continue;
        if (en.x < v.x0) { var dl = st.x - en.x; if (dl < lD) { lD = dl; lB = !!en.boss; } }
        else if (en.x > v.x1) { var dr = en.x - st.x; if (dr < rD) { rD = dr; rB = !!en.boss; } }
      }
    }
    setArrow(hud.arrL, hud.arrLN, 'arL', lD < 90, lD, lB, c);
    setArrow(hud.arrR, hud.arrRN, 'arR', rD < 90, rD, rB, c);
  }
  // big stencil popup in the middle of the picture (tricks, combo, stew, boss phase); never takes touches
  function pop(cls, html, dur) {
    if (!hud || !hud.pop) return;
    var el = hud.pop;
    el.className = 'trick-pop';
    el.innerHTML = html;
    void el.offsetWidth;
    el.className = 'trick-pop show ' + cls;
    cancelTag('pop');
    later(dur || 1.5, function () { if (hud && hud.pop === el) el.className = 'trick-pop'; }, 'pop');
  }
  function eatStew(btn) {
    var s = RB.game && RB.game.session;
    if (!s || s.paused || s.over || !s.sim || !s.sim.state || s.sim.state.crashed) return;
    if (inv().stew <= 0) return;
    if (!RB.game || typeof RB.game.eatStew !== 'function') return;
    var before = inv().stew;
    try { RB.game.eatStew(); } catch (e) { log(e); return; }
    if (inv().stew < before && btn && btn.classList) { btn.classList.remove('gulp'); void btn.offsetWidth; btn.classList.add('gulp'); }
    if (hud) hud.slowAt = 0;
  }

  // --- touch controls (multi-touch; pointer events with touch fallback)
  function touchFlag(name) {
    var inp = RB.input || {};
    if (name === 'gas') return !!inp._touchGas;
    if (name === 'brake') return !!inp._touchBrake;
    if (name === 'fire') return ('_touchFire' in inp) ? !!inp._touchFire : !!inp.fire;
    if (name === 'dodge') return !!inp._touchDodge;
    if (name === 'fury') return ('_touchFury' in inp) ? !!inp._touchFury : !!inp.fury;
    return !!inp._touchBoost;
  }
  function heldCount(name) { var n = 0; for (var k in held[name]) if (held[name][k]) n++; return n; }
  function inputSet(name, on) {
    try {
      var inp = RB.input; if (!inp) return;
      if (inp.set) inp.set(name, on); else inp[name] = (name === 'boost' || name === 'fire' || name === 'dodge' || name === 'fury') ? !!on : (on ? 1 : 0);
      if (name === 'fire' && !('_touchFire' in inp)) inp.fire = !!on;   // a core without its own fire channel
    } catch (e) { /* ignore */ }
  }
  function press(name, id) {
    if (!held[name]) held[name] = {};
    var was = heldCount(name);
    held[name][id] = 1;
    if (was === 0) {
      inputSet(name, true);
      if (ctlEls[name]) ctlEls[name].classList.add('on');
      buzz(8);
    }
  }
  function release(name, id) {
    if (!held[name] || !held[name][id]) return;
    delete held[name][id];
    if (heldCount(name) === 0) {
      inputSet(name, false);
      if (ctlEls[name]) ctlEls[name].classList.remove('on');
    }
  }
  function releaseAll() {
    CTL_NAMES.forEach(function (n) {
      var had = heldCount(n) > 0;
      held[n] = {};
      if (had) inputSet(n, false);
      if (ctlEls[n]) ctlEls[n].classList.remove('on');
    });
  }
  // core clears RB.input when a quiz opens (and on pause/respawn). Fingers still physically on a control
  // stay in `held` (pointer capture + pointerup/cancel/lostpointercapture release them), so once riding
  // resumes we re-apply them; pause/crash/respawn/finish drop them explicitly via releaseAll().
  function syncControls() {
    var s = RB.game && RB.game.session, st = s && s.sim && s.sim.state;
    var live = !!(s && !s.paused && !s.quiz && !s.over && st && !st.crashed);
    CTL_NAMES.forEach(function (n) {
      if (heldCount(n) > 0 && !touchFlag(n)) {
        if (live) { inputSet(n, true); if (ctlEls[n]) ctlEls[n].classList.add('on'); }
        else if (ctlEls[n]) ctlEls[n].classList.remove('on');
      }
    });
  }
  function bindControls(scope) {
    ctlEls = {};
    held = { gas: {}, brake: {}, boost: {}, fire: {}, dodge: {}, fury: {} };
    var list = scope.querySelectorAll('[data-ctl]');
    for (var i = 0; i < list.length; i++) bindCtl(list[i]);
  }
  function bindCtl(el) {
    var name = el.getAttribute('data-ctl');
    ctlEls[name] = el;
    if (root.PointerEvent) {
      el.addEventListener('pointerdown', function (e) {
        if (e.cancelable) e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        press(name, 'p' + e.pointerId);
      });
      var up = function (e) { release(name, 'p' + e.pointerId); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('touchstart', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
    } else {
      el.addEventListener('touchstart', function (e) {
        if (e.cancelable) e.preventDefault();
        for (var i = 0; i < e.changedTouches.length; i++) press(name, 't' + e.changedTouches[i].identifier);
      }, { passive: false });
      var tend = function (e) { for (var i = 0; i < e.changedTouches.length; i++) release(name, 't' + e.changedTouches[i].identifier); };
      el.addEventListener('touchend', tend);
      el.addEventListener('touchcancel', tend);
      el.addEventListener('mousedown', function () { press(name, 'm'); });
      el.addEventListener('mouseup', function () { release(name, 'm'); });
      el.addEventListener('mouseleave', function () { release(name, 'm'); });
    }
  }

  // --- bus reactions during play
  function onPauseEvt(e) {
    releaseAll();
    if (ui.screen !== 'play') return;
    if (e && e.paused) {
      var kind = ui.ovLayer && ui.ovLayer.getAttribute('data-kind');
      if (kind === 'crash' || kind === 'robbed') return;  // these cards already offer every option
      clearToasts();
      showPause();
    } else hideOverlay('pause');
  }
  function onRespawn() {
    hideOverlay(); hideQuiz(); releaseAll();
    if (hud) { hud.c = {}; if (hud.banner) hud.banner.className = 'banner'; }
  }
  function onResize() {
    if (gar) sizePreview();
    if (ui.screen === 'map') fitMap();
  }
  function onDamage(e) {
    if (!hud || !hud.dmg) return;
    var zEl = e && e.zone && hud.wz ? hud.wz[e.zone] : null;
    if (zEl) { zEl.classList.remove('hit'); void zEl.offsetWidth; zEl.classList.add('hit'); }
    // edge flash only for real blows (not fire ticks or scrapes), at most every 0.6 s
    if (!(num(e && e.amount) >= 6) || ui.clock - hud.lastDmg < 0.6) return;
    hud.lastDmg = ui.clock;
    hud.dmg.classList.remove('hit'); void hud.dmg.offsetWidth; hud.dmg.classList.add('hit');
    if (hud.hp) { hud.hp.classList.remove('hit'); void hud.hp.offsetWidth; hud.hp.classList.add('hit'); }
  }
  // ------------------------------------------------------------------ Phase A: quiz penalty flash + Sahur drum warning
  function onQuizPenalty(e) {
    if (!HAS_DOM || !ui.rootEl) return;
    e = e || {};
    var el = ui.rootEl.querySelector('.penalty-fx');
    if (!el) { el = document.createElement('div'); el.className = 'penalty-fx'; el.setAttribute('aria-hidden', 'true'); ui.rootEl.appendChild(el); }
    var dmg = Math.max(0, Math.round(num(e.dmg)));
    el.innerHTML = dmg > 0 ? '<b class="pf-n">\u2212' + dmg + '</b>' : '';
    el.classList.remove('on', 'kill'); void el.offsetWidth;
    el.classList.add('on'); if (e.killed) el.classList.add('kill');
    if (hud && hud.hp) { hud.hp.classList.remove('hit'); void hud.hp.offsetWidth; hud.hp.classList.add('hit'); }
    var card = ui.quizLayer && ui.quizLayer.querySelector('.quiz-card, .quiz, .q-card');
    if (card) { card.classList.remove('pen-shake'); void card.offsetWidth; card.classList.add('pen-shake'); }
  }
  function onSahurWarn(e) {
    if (!HAS_DOM || !hud || !ui.scr || ui.screen !== 'play') return;
    var el = q1('.sahur-warn');
    if (!el) { el = document.createElement('div'); el.className = 'sahur-warn'; ui.scr.appendChild(el); }
    var t = P('arriva Tung Tung Sahur!', 'Tung Tung Sahur kommt!', '¡llega Tung Tung Sahur!');
    el.innerHTML = '<span class="sw-drum">🥁</span><div><small>TUNG TUNG TUNG…</small><b>' + esc(t.main) + '</b>' + de(t.help) + '</div><span class="sw-drum r">🥁</span>';
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    buzz([30, 50, 30, 50, 30]);
    cancelTag('sahurwarn');
    later(2.6, function () { var w = q1('.sahur-warn'); if (w) w.classList.remove('on'); }, 'sahurwarn');
  }

  // ------------------------------------------------------------------ Phase A: the punishment (old-Ultra saves)
  var punishBusy = false, punishDoneSession = false;
  function pendingPunishReport() {
    try { if (RB.store && typeof RB.store.pendingPunish === 'function') return RB.store.pendingPunish() || null; } catch (e) { log(e); }
    return null;
  }
  function maybePunish() {
    if (!HAS_DOM || punishBusy || punishDoneSession) return false;
    var rep = pendingPunishReport();
    if (!rep) return false;
    punishBusy = true;
    var after = function () {
      try { if (RB.store && typeof RB.store.markPunishShown === 'function') RB.store.markPunishShown(); } catch (e) { log(e); }
      punishDoneSession = true;
      persist();
      root.setTimeout(function () { showPunishSummary(rep); }, 60);
    };
    var started = false;
    try { if (RB.story && typeof RB.story.playPunished === 'function') started = !!RB.story.playPunished(rep, after); } catch (e) { log(e); started = false; }
    if (!started) after();
    return true;
  }
  function partLabel(id) {
    var pt = partById(id);
    if (!pt) return { main: String(id), help: '' };
    return P(pt.name || { it: String(id) });
  }
  function punishSummaryHTML(rep) {
    rep = rep || {};
    var L = function (it, deT, es) { var p = P(it, deT, es); return '<span class="pu-main">' + esc(p.main) + '</span>' + (p.help ? '<span class="de always">' + esc(p.help) + '</span>' : ''); };
    var before = Math.round(num(rep.scrapBefore)), afterS = Math.round(num(rep.scrapAfter, -10000));
    var h = '<div class="punish-sum">' +
      '<div class="pu-head">YOU ABUSED TUNG TUNG SAHUR</div>' +
      '<div class="pu-row">' + ico('gear') + '<div>' + L('Rottami', 'Schrott', 'Chatarra') + '<b class="pu-num">' + scrapSpan(before) + ' → ' + scrapSpan(afterS) + '</b></div></div>';
    var ups = (rep.upgrades || []).filter(function (u) { return u && num(u.from) > num(u.to); });
    h += '<div class="pu-row">' + ico('up') + '<div>' + L('Potenziamenti −' + (rep.upgradesDown || 3) + ' livelli', 'Aufrüstungen −' + (rep.upgradesDown || 3) + ' Stufen', 'Mejoras −' + (rep.upgradesDown || 3) + ' niveles') +
      (ups.length ? '<ul class="pu-list">' + ups.map(function (u) { return '<li>' + esc(partLabel(u.id).main) + ' <b>Lv ' + Math.round(num(u.from)) + ' → ' + Math.round(num(u.to)) + '</b></li>'; }).join('') + '</ul>' : '') + '</div></div>';
    var conf = rep.confiscated || [];
    var top = conf.filter(function (c) { return c && c.why !== 'world2'; }), w2 = conf.filter(function (c) { return c && c.why === 'world2'; });
    if (top.length) h += '<div class="pu-row">' + ico('lock') + '<div>' + L('Pezzi confiscati', 'Beschlagnahmte Teile', 'Piezas confiscadas') +
      '<ul class="pu-list">' + top.map(function (c) { return '<li>' + esc(partLabel(c.id).main) + '</li>'; }).join('') + '</ul></div></div>';
    if (w2.length) h += '<div class="pu-row">' + ico('flame') + '<div>' + L('Pezzi di Malta di Sotto ripresi', 'Teile aus Malta di Sotto weggenommen', 'Piezas de Malta di Sotto retiradas') +
      '<ul class="pu-list">' + w2.map(function (c) { return '<li>' + esc(partLabel(c.id).main) + '</li>'; }).join('') + '</ul>' +
      '<small>' + L('Si riconquistano rigiocando il loro livello.', 'Zurückgewinnen: ihr Level nochmal fahren.', 'Se recuperan repitiendo su nivel.') + '</small></div></div>';
    h += '<div class="pu-row">' + ico('map') + '<div>' + L('Mondo 2: da riconquistare dal livello 3', 'Welt 2: ab Level 3 neu erobern', 'Mundo 2: reconquistar desde el nivel 3') + '</div></div>';
    h += '<p class="pu-foot">' + L('Il debito si paga con i rottami che guadagni. Niente acquisti finché sei in rosso.', 'Die Schulden zahlst du mit verdientem Schrott ab. Keine Käufe, solange du im Minus bist.', 'La deuda se paga con la chatarra que ganes. Nada de compras mientras estés en rojo.') + '</p>';
    return h + '</div>';
  }
  function showPunishSummary(rep) {
    if (!HAS_DOM) { punishBusy = false; return; }
    sfx('wrong'); buzz([60, 40, 60, 40, 120]);
    var mm = RB.ui.modal({
      title: 'YOU HAVE BEEN PUNISHED',
      html: punishSummaryHTML(rep),
      cancelable: false,
      buttons: [{ label: P('Ho capito…', 'Verstanden …', 'Entendido…').main, de: P('Ho capito…', 'Verstanden …', 'Entendido…').help, cls: 'btn-danger' }],
      onClose: function () {
        punishBusy = false;
        if (ui.screen === 'title' || ui.screen === 'map') go(ui.screen, ui.params || {});
      }
    });
    if (mm && mm.el && mm.el.classList) mm.el.classList.add('punish-modal');
  }

  function onFinishEvt() {
    if (!hud || !hud.banner) return;
    releaseAll();
    hideQuiz();
    hud.banner.innerHTML = '<b>TRAGUARDO!</b>' + de('Ziel!', 'always');
    hud.banner.className = 'banner show finish';
  }
  // --- v2 bus reactions: tricks, bosses, stew, robbery
  function onTrick(e) {
    if (!hud || !e) return;
    var name = e.name || {}, it = txt(name, 'it') || String(e.id || ''), mult = num(e.mult, 1), pts = Math.round(num(e.points));
    var big = !!e.big || pts >= 400 || mult >= 3;
    pop('trick' + (big ? ' big' : '') + ' m' + clamp(Math.floor(mult), 1, 5),
      '<b class="tp-name">' + esc(it) + '</b>' + deHud(txt(name, 'de'), 'tp-de') +
      '<span class="tp-line">' + (pts ? '<span class="tp-pts">+' + pts + '</span>' : '') + (mult > 1 ? '<em class="tp-mult">×' + esc(Math.round(mult * 10) / 10) + '</em>' : '') + '</span>',
      big ? 1.9 : 1.4);
    var s = RB.game && RB.game.session;
    if (!(s && s.tricks && s.tricks.combo)) {   // no tracker to read: keep the combo chip alive from the events
      var prev = hud.evCombo ? hud.evCombo.points : 0;
      hud.evCombo = { mult: mult, points: prev + pts * mult, until: ui.clock + 2.5 };
    }
    if (big) buzz(18);
  }
  // v11 "SIX SEVEN!": screen-centre pop with the 6 and the 7 bouncing up and down like the hand juggle.
  // Lives in its own layer on top of everything, so per-save finds (scrap total) also show in the menus.
  function memePop(cls, html, dur) {
    if (!HAS_DOM) return;
    if (!ui.inited) init();
    var L = ui.memeLayer; if (!L) return;
    var el = q1('.' + cls, L);
    if (!el) { el = document.createElement('div'); L.appendChild(el); }
    el.className = cls;
    el.innerHTML = html;
    void el.offsetWidth;
    el.className = cls + ' show';
    cancelTag(cls);
    later(dur, function () { if (el.parentNode) el.className = cls; }, cls);
  }
  function onSixSeven(e) {
    if (!e) return;
    var lb = e.label || {}, pr = P(lb);
    memePop('six7-pop',
      '<div class="s7-row"><span class="s7-hand l">🤲</span><span class="s7-n s7-6">6</span><span class="s7-n s7-7">7</span><span class="s7-hand r">🤲</span></div>' +
      '<b class="s7-title">SIX SEVEN!</b>' +
      '<span class="s7-what">' + esc(pr.main) + '</span>' + (pr.help ? deHud(pr.help, 's7-de') : '') +
      (e.scrap > 0 ? '<em class="s7-bonus">+' + e.scrap + ' ' + ico('gear') + '</em>' : '<em class="s7-bonus capped">max 3 / giro</em>') +
      '<small class="s7-count">67 trovati: ' + num(e.kinds) + '/' + num(e.total) + '</small>', 2.6);
    buzz(30);
  }
  function onHype() {
    if (ui.screen !== 'play') return;
    memePop('tiki-pop', '<b>TIKI TIKI!</b>', 1.5);
  }
  function memeCount() {
    var m = RB.save && RB.save.meme;
    var total = (RB.game && RB.game.six7Kinds) ? RB.game.six7Kinds().length : 9;
    return { found: m && m.found ? Object.keys(m.found).length : 0, total: total, n: m ? num(m.n67) : 0, sahur: m ? num(m.sahurBeaten) : 0 };
  }
  function onComboEnd(e) {
    if (!hud) return;
    hud.evCombo = null;
    var pts = Math.round(num(e && e.points)), scr = Math.round(num(e && e.scrap));
    if (pts <= 0 && scr <= 0) return;
    pop('bank', '<b class="tp-name">Combo!</b>' + deHud('Combo gesichert') +
      '<span class="tp-line"><span class="tp-pts">' + pts + ' punti</span>' + (scr > 0 ? '<em class="tp-scrap">+' + scr + ' ' + ico('gear') + '</em>' : '') + '</span>', 1.7);
  }
  function onComboLost() {
    if (!hud) return;
    var had = hud.c.cbOn || !!hud.evCombo;
    hud.evCombo = null;
    if (!had) return;
    pop('lost', '<b class="tp-name">Combo persa!</b>' + deHud('Combo verloren!'), 1.2);
  }
  function onStewEaten(e) {
    if (!hud) return;
    hud.slowAt = 0;
    pop('heal', '<b class="tp-name">Gnam! Che buono!</b>' + deHud('Mmh, lecker!') +
      '<span class="tp-line"><span class="tp-pts">' + ico('pot') + ' Stuffat di Nonna</span></span>', 1.6);
    if (hud.hp) { hud.hp.classList.remove('heal'); void hud.hp.offsetWidth; hud.hp.classList.add('heal'); }
    buzz(15);
  }
  function onBossStart(e) {
    if (!hud || !hud.bossCard) return;
    var boss = (e && e.boss) || {}, s = RB.game && RB.game.session;
    var type = boss.type || bossTypeOf(s && s.def);
    var bi = bossInfo(type, boss);
    var taunt = (e && e.taunt) || bi.taunt;
    if (typeof taunt === 'string') taunt = { it: taunt, de: '' };
    hud.bossCard.innerHTML = '<div class="bc-plate' + (bi.big ? ' big' : '') + '"><div class="hazard thin"></div>' +
      '<small class="bc-kicker">' + ico('crest') + (bi.big ? ' BOSS' : ' MINI-BOSS') + '</small>' +
      '<b class="bc-name">' + esc(txt(bi.name, 'it')) + '</b>' + (bi.title ? '<span class="bc-title">' + esc(bi.title.it) + '</span>' : '') + deHud(txt(bi.name, 'de') + (bi.title && bi.title.de ? ' · ' + bi.title.de : ''), 'bc-de') +
      '<div class="bc-taunt">' + (taunt && taunt.it ? '<i>«' + esc(P(taunt).main) + '»</i>' + deHud(P(taunt).help) : '') + '</div>' +
      '<div class="hazard thin low"></div></div>';
    hud.bossCard.className = 'boss-card';
    void hud.bossCard.offsetWidth;
    hud.bossCard.className = 'boss-card show';
    hud.bossCardUntil = ui.clock + 3.4;
    cancelTag('bosscard');
    var card = hud.bossCard;
    later(3.4, function () { if (card.parentNode) card.className = 'boss-card'; }, 'bosscard');
    clearToasts();
    buzz(40);
  }
  function onTaunt(e) {
    if (!e || !e.it || ui.screen !== 'play') return;
    // right after the intro card appeared: the taunt belongs on the card
    if (hud && hud.bossCard && hud.bossCardUntil - ui.clock > 2.4) {
      var t = q1('.bc-taunt', hud.bossCard);
      if (t) { var tp = P(e); t.innerHTML = '<i>«' + esc(tp.main) + '»</i>' + deHud(tp.help); return; }
    }
    if (hud && hud.bossCardUntil > ui.clock) return;   // card still up: do not stack a toast on it
    toast(e.it, e.de, { kind: 'taunt', speak: e.nospeak ? false : e.it, es: e.es, duration: 3.2 });
  }
  function onBossPhase(e) {
    if (!hud) return;
    var ph = e && e.phase;
    if (typeof ph !== 'number' || !isFinite(ph)) return;
    var n = Math.floor(ph) + (hud.c.bossPh0 || ph === 0 ? 1 : 0);
    if (n <= 1) return;
    pop('phase', '<b class="tp-name">Fase ' + n + '!</b>' + deHud('Phase ' + n + ' – Wortduell!'), 1.5);
  }
  function onBossDefeated(e) {
    if (!hud || !hud.banner) return;
    var boss = (e && e.boss) || {}, bi = bossInfo(boss.type, boss), scr = Math.round(num(e && e.scrap));
    hud.banner.innerHTML = '<b>BOSS SCONFITTO!</b><span class="bn-sub">' + esc(txt(bi.name, 'it')) + (scr > 0 ? ' · +' + scr + ' ' + ico('gear') : '') + '</span>' + deHud('Boss besiegt!');
    hud.banner.className = 'banner show bossdown';
    cancelTag('banner');
    var bn = hud.banner;
    later(2.8, function () { if (bn.classList.contains('bossdown')) bn.className = 'banner'; }, 'banner');
    if (hud.bossCard) hud.bossCard.className = 'boss-card';
    buzz(60);
  }
  function onQuizEvt(e) {
    if (!e || !e.boss) return;
    bossQuizAt = ui.clock;
    if (quiz && quiz.el && !quiz.answered) markDuel(quiz);
  }
  function markDuel(qz) {
    qz.duel = true;
    qz.el.classList.add('duel');
    var tag = q1('.qtag', qz.el);
    if (tag) tag.textContent = 'DUELLO DI PAROLE';
  }
  function cookedToast(n, ph) {
    n = Math.max(1, Math.floor(num(n, 1)));
    if (ph && ph.it) { toast(ph.it, (ph.de ? ph.de + ' ' : '') + '(' + inv().stew + '/' + stewMax() + ')', { kind: 'stew', speak: ph.it, es: ph.es ? ph.es + ' (' + inv().stew + '/' + stewMax() + ')' : null, duration: 5 }); return; }
    toast(n > 1 ? 'Nonna ha cucinato ' + n + ' porzioni di stuffat di jackfruit!' : 'Nonna ha cucinato lo stuffat di jackfruit!',
      'Nonna hat ' + (n > 1 ? n + ' Portionen Jackfruit-Eintopf' : 'ihren Jackfruit-Eintopf') + ' gekocht – vegan, ganz ohne Kaninchen! (' + inv().stew + '/' + stewMax() + ')',
      { kind: 'stew', speak: false, duration: 5 });
  }
  function onCooked(e) {
    var n = Math.max(1, Math.floor(num(e && (e.count || e.n || e.stews), 1)));
    if (pendingCooked && ui.clock - pendingCooked.t < 1) n += pendingCooked.n;   // several pots in a row: one toast
    pendingCooked = { n: n, t: ui.clock, ph: (e && e.phrase) || null };
    if (ui.screen === 'play') return;    // shown on the screen that follows the ride
    cancelTag('cooked');
    later(0.25, function () { var pc = pendingCooked; pendingCooked = null; if (pc) cookedToast(pc.n, pc.ph); }, 'cooked');
  }
  function onRobbed(e) {
    pendingRobbed = { data: e || {}, t: ui.clock };
    showRobbed(pendingRobbed.data);
  }
  function showRobbed(d) {
    if (!HAS_DOM) return;
    if (!ui.inited) init();
    d = d || {};
    releaseAll(); hideQuiz(); clearToasts();
    var lost = Math.max(0, Math.round(num(d.lost))), stewLost = d.stewLost === true ? 1 : Math.max(0, Math.round(num(d.stewLost)));
    var nothing = lost <= 0 && stewLost <= 0, fled = !!d.fled;
    var rph = (d.phrase && d.phrase.it) ? d.phrase : { it: "Non importa, tesoro. L'importante è che stai bene!", de: 'Macht nichts, Schatz. Hauptsache, dir geht es gut!' };
    openOverlay('robbed',
      '<div class="ov-card plate accent scroll crash-card robbed-card">' +
        '<div class="hazard thin"></div>' +
        '<div class="rob-crest">' + ico('skull') + '</div>' +
        '<h2 class="crash-title">DERUBATO!</h2>' +
        '<div class="crash-why">' + (nothing ? 'I Corsari ti hanno fermato, ma non avevi niente da rubare!' : (fled ? 'Sei scappato, ma i Corsari ti hanno preso lo stesso!' : 'I Corsari della Ruggine ti hanno derubato!')) +
          de(nothing ? 'Die Korsaren haben dich gestoppt, aber bei dir gab es nichts zu holen!' : (fled ? 'Du bist abgehauen, aber die Korsaren haben dich trotzdem erwischt!' : 'Die Rost-Korsaren haben dich ausgeraubt!')) + '</div>' +
        (nothing ? '' : '<div class="rob-loss">' +
          (lost > 0 ? '<span class="rl-item">−' + lost + ' ' + ico('gear') + '<small>rottami' + de('Schrott') + '</small></span>' : '') +
          (stewLost > 0 ? '<span class="rl-item">−' + stewLost + ' ' + ico('pot') + '<small>stuffat' + de('Nonnas Jackfruit-Eintopf') + '</small></span>' : '') +
          '<span class="rl-item keep">' + scrapNow() + ' ' + ico('gear') + '<small>ti restano' + de('bleiben dir') + '</small></span></div>') +
        '<div class="radio-bubble"><span class="rb-ico">' + ico('radio') + '</span><div><small>Radio</small><b>«' + esc(P(rph).main) + '»</b>' + de(P(rph).help) + '</div>' + sayPair(rph) + '</div>' +
        '<div class="crash-tip">' + ico('wrench') + '<span>L\'officina resta chiusa finché non arrivi da Ġużè. Non fermarti e usa il boost!' +
          de('Die Werkstatt bleibt zu, bis du bei Ġużè ankommst. Nicht anhalten und den Boost nutzen!') + '</span></div>' +
        '<div class="ov-btns">' +
          (hasTrips() ? '<button class="btn btn-big btn-fire" data-act="trip-again">' + ico('retry') + ' Riprova il viaggio' + de('Fahrt nochmal wagen') + '</button>' : '') +
          '<button class="btn btn-metal" data-act="rob-map">' + ico('map') + ' Mappa' + de('Karte') + '</button>' +
        '</div>' +
      '</div>');
  }

  // --- overlays (crash / pause)
  function hideOverlay(kind) {
    if (!ui.ovLayer) return;
    if (kind && ui.ovLayer.getAttribute('data-kind') !== kind) return;
    ui.ovLayer.innerHTML = '';
    ui.ovLayer.removeAttribute('data-kind');
    ui.ovLayer.classList.remove('open');
  }
  function openOverlay(kind, html) {
    ui.ovLayer.innerHTML = '<div class="ov-back ov-' + kind + '">' + html + '</div>';
    ui.ovLayer.setAttribute('data-kind', kind);
    ui.ovLayer.classList.add('open');
  }
  function showPause() {
    var s = RB.game && RB.game.session; if (!s) return;
    var st = S();
    var def = s.def || {};
    var trip = s.kind === 'trip' || def.kind === 'trip';
    var tp = Math.round(num(s.trickPoints != null ? s.trickPoints : (s.tricks && s.tricks.total)));
    var kills = Math.round(num(s.kills != null ? s.kills : (s.enemies && s.enemies.kills)));
    var tog = function (k, icon, label) { return '<button class="tog-pill' + (st[k] ? ' on' : '') + '" data-act="ptog" data-key="' + k + '">' + ico(icon) + esc(label) + '</button>'; };
    openOverlay('pause',
      '<div class="ov-card plate accent scroll">' +
        '<div class="hazard thin"></div>' +
        '<h2 class="h-stencil big">PAUSA</h2>' + de('Pause') +
        '<div class="ov-sub">' + esc(trip ? txt(officinaInfo().name, 'it') : levelName(def)) + ' · ' + ico('clock') + esc(fmtTime(s.time)) + ' · ' + ico('gear') + (s.scrap || 0) + ' · ' + ico('cube') + (s.crates ? s.crates.length : 0) +
          (tp > 0 ? ' · ' + ico('up') + tp : '') + (kills > 0 ? ' · ' + ico('skull') + kills : '') + '</div>' +
        '<div class="ov-btns">' +
          '<button class="btn btn-big btn-cyan" data-act="resume">' + ico('play') + ' Riprendi' + de('Weiter') + '</button>' +
          '<button class="btn" data-act="retry">' + ico('retry') + ' Ricomincia' + de('Neustart') + '</button>' +
          '<button class="btn btn-metal" data-act="quit">' + ico('map') + ' Mappa' + de('Karte') + '</button>' +
        '</div>' +
        '<div class="pause-togs">' + tog('sound', 'speaker', 'Suoni') + tog('music', 'music', 'Musica') + tog('tts', 'voice', 'Voce') + tog('hype', 'flame', 'Clip TIKI') +
          '<button class="tog-pill help" data-act="tricks-help">' + ico('up') + 'Acrobazie</button></div>' +
      '</div>');
  }
  var CRASH = {
    head: { t: 'CRASH!', it: 'Hai sbattuto la testa!', de: 'Du bist mit dem Kopf aufgeschlagen!', tip: 'In aria: Gas = salto all\'indietro, Freno = salto in avanti. Atterra sulle ruote!', tipDe: 'In der Luft: Gas = Rückwärtssalto, Bremse = Vorwärtssalto. Lande auf den Rädern!' },
    water: { t: 'SPLASH!', it: 'Sei finito in mare!', de: 'Du bist im Meer gelandet!', tip: 'Prendi più velocità prima dei salti.', tipDe: 'Nimm vor Sprüngen mehr Schwung.' },
    fall: { t: 'GIÙ!', it: 'Sei precipitato nel vuoto!', de: 'Du bist in die Tiefe gestürzt!', tip: 'Prendi più velocità prima dei salti.', tipDe: 'Nimm vor Sprüngen mehr Schwung.' },
    hp: { t: 'BOOM!', it: 'La bici è esplosa in mille pezzi!', de: 'Dein Rad ist in tausend Teile zerflogen!', tip: 'Mangia lo stuffat di jackfruit di Nonna quando l\'integrità è bassa. Una corazza ti protegge.', tipDe: 'Iss Nonnas Jackfruit-Eintopf, wenn die Stabilität niedrig ist. Eine Panzerung schützt dich.' },
    quiz: { t: 'SBAGLIATO!', it: 'Una risposta sbagliata ti è costata la bici!', de: 'Eine falsche Antwort hat dich das Rad gekostet!', tip: 'Prima di partire: «Ripassa» le parole della tappa nel briefing.', tipDe: 'Vor dem Start: Wiederhole im Briefing die Wörter der Etappe.' },
    storm: { t: 'TEMPESTA!', it: 'La tempesta di sabbia ti ha preso!', de: 'Der Sandsturm hat dich erwischt!', tip: 'Non fermarti mai! Un motore più forte aiuta.', tipDe: 'Nie anhalten! Ein stärkerer Motor hilft.' },
    raiders: { t: 'PRESO!', it: 'I Corsari della Ruggine ti hanno preso!', de: 'Die Rost-Korsaren haben dich geschnappt!', tip: 'Non fermarti mai! Usa il boost.', tipDe: 'Nie anhalten! Nutze den Boost.' },
    stuck: { t: 'BLOCCATO!', it: 'Sei rimasto bloccato!', de: 'Du steckst fest!', tip: 'Tieni premuto Freno per andare indietro.', tipDe: 'Halte die Bremse, um zurückzufahren.' },
    battery: { t: 'BATTERIA SCARICA', it: 'La batteria è scarica!', de: 'Der Akku ist leer!', tip: 'Raccogli le batterie o compra una batteria più grande.', tipDe: 'Sammle Akkus ein oder kauf einen größeren.' },
    petrol: { t: 'SENZA BENZINA', it: 'Hai finito la benzina!', de: 'Dir ist das Benzin ausgegangen!', tip: 'Raccogli le taniche o compra un serbatoio più grande.', tipDe: 'Sammle Kanister oder kauf einen größeren Tank.' },
    hybrid: { t: 'SENZA ENERGIA', it: "Hai finito l'energia!", de: 'Dir ist die Energie ausgegangen!', tip: 'Raccogli le ricariche lungo la strada.', tipDe: 'Sammle unterwegs Nachschub ein.' }
  };
  function crashInfo(reason) {
    var s = RB.game && RB.game.session;
    if (reason === 'empty') {
      var et = (s && s.stats && s.stats.energyType) || 'battery';
      return CRASH[et] || CRASH.battery;
    }
    if (reason === 'storm' && s && s.def && s.def.chase && s.def.chase.type === 'raiders') return CRASH.raiders;
    return CRASH[reason] || CRASH.head;
  }

  // =================================================================== in-ride quiz (+ shared question cards)
  // One question card renderer for the ride quiz gate, boss duels, lesson practice and drills.
  // Kinds: choice (vocab_*, listen, spell, article, truefalse, grammar), order (tap tiles), pairs.
  var KIND = {
    vocab_it_de: { it: 'Traduci', de: 'Übersetze', tag: 'IT → DE' },
    vocab_de_it: { it: 'Traduci', de: 'Übersetze', tag: 'DE → IT' },
    vocab_es_de: { it: 'Traduci', de: 'Übersetze', tag: 'ES → DE' },
    vocab_de_es: { it: 'Traduci', de: 'Übersetze', tag: 'DE → ES' },
    grammar: { it: 'Grammatica', de: 'Grammatik', tag: '' },
    listen: { it: 'Ascolta', de: 'Hör zu', tag: '🎧' },
    spell: { it: 'Dettato', de: 'Diktat', tag: '🎧 Aa' },
    article: { it: 'Articolo', de: 'Artikel', tag: 'der/die/das · il/la · el/la' },
    truefalse: { it: 'Vero o falso?', de: 'Richtig oder falsch?', tag: '' },
    pairs: { it: 'Coppie', de: 'Paare', tag: '4 × 2' },
    order: { it: 'Ordina la frase', de: 'Satzbau', tag: '' }
  };
  var KIND_LIMIT = { listen: 11, spell: 11, pairs: 15, order: 15, article: 7, truefalse: 7 };
  function quizLimit(q) { return KIND_LIMIT[q && q.kind] || 8; }
  function isListen(q) { return !!q && (q.kind === 'listen' || q.kind === 'spell') && !!q.speak; }
  function promptHTML(q) {
    return esc(q.prompt || '').replace(/_{2,}/g, '<span class="blank">___</span>');
  }
  function solvedText(q) {
    if (!q) return null;
    if (q.say) return q.say;
    if (!q.opts) return null;
    var ans = q.opts[q.a];
    if (q.kind === 'grammar' && /_{2,}/.test(q.prompt || '')) return String(q.prompt).replace(/_{2,}/, ans);
    return q.speak || null;
  }
  function kindLabel(q) {
    var k = KIND[q.kind] || { it: 'Domanda', de: 'Frage', tag: '' };
    var it = k.it;
    if (/^vocab_/.test(q.kind) && q.dir === 'prod') it = 'Come si dice?';
    return esc(it) + (k.tag ? ' · ' + esc(k.tag) : '');
  }
  function questionCard(q, mode) {
    var act = mode === 'lesson' ? 'les-ans' : (mode === 'fv' ? 'fv-ans' : 'qans');
    var lang = q.speakLang || 'it';
    var listen = isListen(q);
    var head = '<div class="qhead"><span class="qtag">' + (mode === 'lesson' ? 'ESERCIZIO' : (mode === 'fv' ? esc(PL('FRUTTIVENDOLO', 'OBSTHÄNDLER', 'FRUTERÍA')) : 'PORTA DELLA PAROLA')) + '</span><span class="qkind">' + kindLabel(q) + '</span>' +
      (!listen && q.speak ? sayBtn(q.speak, '', lang) : '') + '</div>';
    var prompt;
    if (listen) {
      prompt = '<div class="q-listen">' +
        '<button class="say big qplay" data-act="qplay" data-quiet="1" data-rate="0.8" aria-label="Ascolta ancora">🔊</button>' +
        '<button class="btn btn-metal qslow" data-act="qplay" data-quiet="1" data-rate="0.55">🐢 lento<span class="de always">langsam</span></button>' +
        '<div class="q-listen-txt"><b class="qprompt listen">' + esc(q.ask || q.prompt) + '</b>' + (q.sub ? de(q.sub, 'qsub') : '') +
          '<div class="q-reveal" hidden></div></div>' +
      '</div>';
    } else if (q.kind === 'pairs' || q.kind === 'order') {
      prompt = '<div class="qprompt small">' + esc(q.ask || '') + '</div>' + (q.sub ? de(q.sub, 'qsub' + (q.kind === 'order' ? ' always qhint' : '')) : '');
    } else {
      prompt = '<div class="qprompt">' + promptHTML(q) + '</div>' + (q.sub ? de(q.sub, 'qsub') : '');
    }
    var body;
    if (q.kind === 'order') {
      body = '<div class="qbuild" aria-live="polite"><span class="qb-ph">…</span></div>' +
        '<div class="qtiles">' + q.tiles.map(function (t, i) {
          return '<button class="qtile" data-act="qtile" data-quiet="1" data-i="' + i + '">' + esc(t) + '</button>';
        }).join('') + '</div>';
    } else if (q.kind === 'pairs') {
      var col = function (side, order, key) {
        return '<div class="qp-col qp-' + side + '">' + order.map(function (pi) {
          return '<button class="qpair" data-act="qpair" data-quiet="1" data-side="' + side + '" data-i="' + pi + '">' + esc(q.pairs[pi][key]) + '</button>';
        }).join('') + '</div>';
      };
      body = '<div class="qpairs">' + col('l', q.left, 'main') + col('r', q.right, 'help') + '</div>';
    } else {
      body = '<div class="qopts n' + (q.opts ? q.opts.length : 0) + (q.kind === 'article' ? ' arts' : '') + (q.kind === 'truefalse' ? ' tf' : '') + '">' + (q.opts || []).map(function (o, i) {
        return '<button class="qopt" data-act="' + act + '" data-i="' + i + '"><span class="qk">' + 'ABCD'.charAt(i) + '</span><span class="qo-t">' + esc(o) + '</span></button>';
      }).join('') + '</div>';
    }
    return head + prompt + (mode === 'lesson' || mode === 'fv' ? '' : '<div class="qtimer"><i></i></div>') + body + '<div class="qfb"></div>';
  }

  // ---- the active question controller (one at a time: ride quiz OR lesson/drill question)
  var activeQ = null;
  function within(root, el) { for (var n = el; n; n = n.parentNode) if (n === root) return true; return false; }
  function mountQuestion(el, q, mode, onDone) {
    unmountQuestion();
    var ctl = { q: q, el: el, mode: mode, onDone: onDone, done: false, picks: [], sel: { l: -1, r: -1 }, matched: 0, mistakes: 0, plays: 0, heard: false };
    activeQ = ctl;
    // nothing automatic may talk over a question card; listening questions also duck the game audio
    try { if (RB.italian && RB.italian.holdSpeech) RB.italian.holdSpeech(PRIO_HIGH); } catch (e) { /* ignore */ }
    if (isListen(q)) {
      try { if (RB.audio && RB.audio.duckForSpeech) RB.audio.duckForSpeech(true, 'quiz'); } catch (e) { /* ignore */ }
      if (!RB.italian || !RB.italian.canSpeak || !RB.italian.canSpeak()) revealListen(ctl, true);
      // first play a moment after the gate jingle, then once more after it ended
      later(0.35, function () { if (activeQ === ctl && !ctl.done) playListen(ctl, 0.8, false); }, 'qlisten');
    } else if (q.speak && (S().tts !== false || mode === 'lesson')) {
      speak(q.speak, false, { lang: q.speakLang, prio: PRIO_HIGH });
    }
    return ctl;
  }
  function unmountQuestion(ctl) {
    if (ctl && ctl !== activeQ) return;
    if (!activeQ) return;
    activeQ = null;
    cancelTag('qlisten');
    try { if (RB.italian && RB.italian.holdSpeech) RB.italian.holdSpeech(0); } catch (e) { /* ignore */ }
    try { if (RB.audio && RB.audio.duckForSpeech) RB.audio.duckForSpeech(false, 'quiz'); } catch (e) { /* ignore */ }
  }
  function playListen(ctl, rate, user) {
    var q = ctl.q;
    if (!user) ctl.plays++;
    var btn = q1('.qplay', ctl.el);
    var ok = speak(q.speak, true, {
      lang: q.speakLang, rate: rate, prio: PRIO_HIGH,
      onstart: function () { ctl.heard = true; if (btn) btn.classList.add('playing'); },
      onend: function () {
        if (btn) btn.classList.remove('playing');
        // auto-repeat once, ~1.5 s after the first play ended
        if (!user && ctl.plays === 1 && activeQ === ctl && !ctl.done) later(1.5, function () { if (activeQ === ctl && !ctl.done) playListen(ctl, 0.8, false); }, 'qlisten');
      },
      onfail: function () { if (btn) btn.classList.remove('playing'); if (!ctl.heard) revealListen(ctl); }
    });
    if (!ok && !ctl.heard) revealListen(ctl);
  }
  // TTS missing or silently dropped (iOS): show the written word (listen) / the meaning (spell)
  function revealListen(ctl, noAudio) {
    if (!ctl || ctl.revealed) return;
    ctl.revealed = true;
    var r = q1('.q-reveal', ctl.el), q = ctl.q;
    if (!r || !q.reveal) return;
    r.hidden = false;
    r.removeAttribute('hidden');
    r.innerHTML = (noAudio ? '🔇 ' : '🔈 ') + (q.kind === 'spell'
      ? '<small>' + (q.lang === 'de' ? 'Significato:' : 'Bedeutung:') + '</small> <b>' + esc(q.reveal) + '</b>'
      : '<b>' + esc(q.reveal) + '</b>');
  }
  function finishQuestion(ctl, correct, chosen) {
    if (!ctl || ctl.done) return;
    ctl.done = true;
    if (ctl.onDone) ctl.onDone(!!correct, chosen == null ? -1 : chosen);
  }
  function tileTap(a) {
    var ctl = activeQ; if (!ctl || ctl.done || ctl.q.kind !== 'order' || !within(ctl.el, a)) return;
    var i = parseInt(a.getAttribute('data-i'), 10);
    if (a.classList.contains('used')) {                     // tap a placed tile again: take it back
      var at = ctl.picks.indexOf(i); if (at >= 0) ctl.picks.splice(at, 1);
      a.classList.remove('used');
    } else { ctl.picks.push(i); a.classList.add('used'); }
    sfx('click');
    renderBuild(ctl);
    if (ctl.picks.length === ctl.q.tiles.length) {
      var built = ctl.picks.map(function (k) { return ctl.q.tiles[k]; }).join(' ');
      finishQuestion(ctl, built === ctl.q.answer, -2);
    }
  }
  function renderBuild(ctl) {
    var b = q1('.qbuild', ctl.el); if (!b) return;
    b.innerHTML = ctl.picks.length ? ctl.picks.map(function (k) { return '<span class="qb-w">' + esc(ctl.q.tiles[k]) + '</span>'; }).join(' ') : '<span class="qb-ph">…</span>';
  }
  function pairTap(a) {
    var ctl = activeQ; if (!ctl || ctl.done || ctl.q.kind !== 'pairs' || !within(ctl.el, a) || a.classList.contains('matched')) return;
    var side = a.getAttribute('data-side'), i = parseInt(a.getAttribute('data-i'), 10);
    var prev = q1('.qpair.sel[data-side="' + side + '"]', ctl.el);
    if (prev) prev.classList.remove('sel');
    if (ctl.sel[side] === i) { ctl.sel[side] = -1; return; }
    ctl.sel[side] = i; a.classList.add('sel');
    if (ctl.sel.l < 0 || ctl.sel.r < 0) { sfx('click'); return; }
    var L = q1('.qpair[data-side="l"][data-i="' + ctl.sel.l + '"]', ctl.el), R = q1('.qpair[data-side="r"][data-i="' + ctl.sel.r + '"]', ctl.el);
    if (ctl.sel.l === ctl.sel.r) {
      [L, R].forEach(function (x) { if (x) { x.classList.remove('sel'); x.classList.add('matched'); x.disabled = true; } });
      ctl.matched++;
      sfx('pickup');
      var pr = ctl.q.pairs[ctl.sel.l];
      if (pr && S().tts !== false) speak(pr.main, false, { lang: ctl.q.speakLang, prio: PRIO_HIGH, rate: 0.95 });
    } else {
      ctl.mistakes++;
      [L, R].forEach(function (x) { if (x) { x.classList.remove('sel'); x.classList.remove('bad'); void x.offsetWidth; x.classList.add('bad'); } });
      sfx('wrong'); buzz(20);
    }
    ctl.sel = { l: -1, r: -1 };
    if (ctl.matched >= ctl.q.pairs.length) finishQuestion(ctl, ctl.mistakes <= 1, -2);
    else if (ctl.mistakes >= 3) finishQuestion(ctl, false, -2);
  }
  // marks the card after an answer and returns the feedback HTML (shared by ride and lesson)
  function markAnswered(ctl, correct, chosen) {
    var q = ctl.q, el = ctl.el, i;
    var btns = el.querySelectorAll('.qopt');
    for (i = 0; i < btns.length; i++) {
      btns[i].disabled = true;
      if (i === q.a) btns[i].classList.add('correct');
      else if (i === chosen) btns[i].classList.add('chosen-wrong');
    }
    var tiles = el.querySelectorAll('.qtile, .qpair, .qplay, .qslow');
    for (i = 0; i < tiles.length; i++) if (!tiles[i].classList.contains('qplay')) tiles[i].disabled = true;
    if (q.kind === 'order') {
      var b = q1('.qbuild', el);
      if (b) { b.classList.add(correct ? 'ok' : 'ko'); if (!correct) b.innerHTML = '<span class="qb-w right">' + esc(q.answer) + '</span>'; }
    }
    if (q.kind === 'pairs') {
      var rest = el.querySelectorAll('.qpair:not(.matched)');
      for (i = 0; i < rest.length; i++) rest[i].classList.add('missed');
    }
    if (isListen(q)) revealListen(ctl);
    var ex = q.explain || {};
    var exMain = ex.main != null ? ex.main : ex.it, exHelp = ex.help != null ? ex.help : ex.de;
    var expl = (exMain || exHelp) ? '<div class="qexpl">' + (exMain ? '<span class="qx-it">' + esc(exMain) + '</span> ' : '') + (exHelp ? de(exHelp, 'always') : '') + '</div>' : '';
    // the written word + translation, always (listening must end with the word on screen)
    var mean = q.meaning && q.meaning.main ? '<div class="q-meaning">' + sayBtn(q.meaning.main, '', q.speakLang) + '<b>' + esc(q.meaning.main) + '</b><span>=</span>' + de(q.meaning.help, 'always') + '</div>' : '';
    if (q.kind === 'pairs') mean = '<div class="q-meaning pairs">' + q.pairs.map(function (p) { return '<span><b>' + esc(p.main) + '</b> = ' + esc(p.help) + '</span>'; }).join('') + '</div>';
    return { expl: expl, mean: mean };
  }
  function answerText(q) {
    if (q.kind === 'pairs') return '';
    if (q.kind === 'order') return q.answer;
    return q.opts ? q.opts[q.a] : (q.answer || '');
  }

  function showQuiz(q, opts) {
    if (!HAS_DOM || !q) return;
    if (!ui.inited) init();
    hideQuiz();   // no releaseAll(): fingers kept on Gas/Brake re-apply after the quiz (see syncControls)
    var el = document.createElement('div');
    el.className = 'quiz-card plate accent k-' + q.kind;
    el.innerHTML = questionCard(q, 'ride');
    ui.quizLayer.appendChild(el);
    var lim = quizLimit(q);
    quiz = { q: q, el: el, t: lim, limit: lim, answered: false, chosen: -1, bar: q1('.qtimer i', el), lastScale: -1, duel: false };
    var qs = RB.game && RB.game.session;
    if ((opts && opts.boss) || q.boss || ui.clock - bossQuizAt < 0.4 || (qs && qs.quiz === q && qs.quizBoss)) markDuel(quiz);
    applyRootClasses();
    var qz = quiz;
    quiz.ctl = mountQuestion(el, q, 'ride', function (correct, chosen) { if (quiz === qz) answerRideQuiz(chosen, correct); });
  }
  function hideQuiz() {
    if (quiz && quiz.ctl) unmountQuestion(quiz.ctl);
    if (quiz && quiz.el && quiz.el.parentNode) quiz.el.parentNode.removeChild(quiz.el);
    quiz = null;
    cancelTag('quiz');
    if (ui.quizLayer) ui.quizLayer.innerHTML = '';
    applyRootClasses();
  }
  // i = chosen option (-1 timeout, -2 tiles/pairs); forced = correctness decided by the card itself
  function answerRideQuiz(i, forced) {
    if (!quiz || quiz.answered) return;
    if (quiz.ctl && !quiz.ctl.done) quiz.ctl.done = true;
    quiz.answered = true; quiz.chosen = i; quiz.awaiting = true;
    var q = quiz.q, correct = typeof forced === 'boolean' ? forced : i === q.a;
    try { if (RB.game && RB.game.answerQuiz) RB.game.answerQuiz(correct); } catch (e) { log(e); }
    if (quiz && quiz.awaiting) { quiz.awaiting = false; quizFeedback(correct, null); }   // core did not emit quizResult
  }
  function onQuizResult(e) {
    if (!quiz || !e) return;
    if (e.question && e.question !== quiz.q && !quiz.awaiting) return;
    if (!quiz.answered) { quiz.answered = true; quiz.chosen = -1; if (quiz.ctl) quiz.ctl.done = true; }
    quiz.awaiting = false;
    quizFeedback(!!e.correct, e.reward);
  }
  function quizFeedback(correct, reward) {
    if (!quiz || !quiz.el || quiz.fb) return;
    quiz.fb = true;
    var q = quiz.q, el = quiz.el;
    el.classList.add(correct ? 'right' : 'wrong');
    var m = markAnswered(quiz.ctl || { q: q, el: el }, correct, quiz.chosen);
    var fb = q1('.qfb', el);
    var solved = solvedText(q);
    var lang = q.speakLang || 'it';
    if (correct) {
      fb.innerHTML = '<div class="fb-line ok">' + ico('check') + '<b>' + (quiz.duel ? 'Colpito!' : 'Giusto!') + '</b> <span class="fb-rew">+' + (reward || 1) + ' ' + ico('gear') + (quiz.duel ? ' · ' + ico('crest') + ' −15%' : ' · boost') + '</span></div>' +
        (isListen(q) || q.kind === 'pairs' ? m.mean : '');
      buzz(15);
    } else {
      var timeout = quiz.chosen === -1;
      var ans = answerText(q);
      fb.innerHTML = '<div class="fb-line ko">' + ico(timeout ? 'clock' : 'cross') + '<b>' + (timeout ? 'Tempo scaduto!' : 'Sbagliato!') + '</b>' + (ans ? ' Giusto: <em>' + esc(ans) + '</em>' : '') +
        (solved && !q.meaning ? sayBtn(solved, '', lang) : '') + '</div>' + m.mean + m.expl;
      if (solved) speak(solved, false, { lang: lang, prio: PRIO_HIGH });
      buzz(40);
    }
    el.setAttribute('data-act', 'q-close');
    el.setAttribute('data-quiet', '1');
    var keep = correct ? (isListen(q) || q.kind === 'pairs' ? 2.2 : 1.6) : ((m.expl || m.mean) ? 3.6 : 2.4);
    later(keep, function () { if (quiz && quiz.el === el) hideQuiz(); }, 'quiz');
  }
  function updateQuiz(dt) {
    if (!quiz || !quiz.el) return;
    var s = RB.game && RB.game.session;
    if (!quiz.answered) {
      if (!s || (s.quiz !== quiz.q && s.quiz !== undefined)) { hideQuiz(); return; }  // respawn / retry / quit cleared it
      if (s.paused) return;
      quiz.t -= dt;
      var f = clamp(quiz.t / quiz.limit, 0, 1), fr = Math.round(f * 200) / 200;
      if (fr !== quiz.lastScale && quiz.bar) {
        quiz.lastScale = fr; quiz.bar.style.transform = 'scaleX(' + fr + ')';
        if (fr < 0.3) quiz.bar.parentNode.classList.add('hurry');
      }
      if (quiz.t <= 0) {
        if (quiz.ctl) quiz.ctl.done = true;
        quiz.answered = true; quiz.chosen = -1; quiz.awaiting = true;
        try { if (RB.game && RB.game.answerQuiz) RB.game.answerQuiz(false); } catch (e) { log(e); }
        if (quiz && quiz.awaiting) { quiz.awaiting = false; quizFeedback(false, null); }
      }
    }
  }

  // =================================================================== crash overlay
  function rideSummary(s) {
    if (!s) return '';
    var st = s.sim && s.sim.state, bits = [];
    if (st) bits.push(ico('flag') + Math.round(clamp(num(st.progress), 0, 1) * 100) + '%');
    bits.push(ico('clock') + esc(fmtTime(s.time)));
    bits.push(ico('gear') + (s.scrap || 0));
    var tp = Math.round(num(s.trickPoints != null ? s.trickPoints : (s.tricks && s.tricks.total)));
    if (tp > 0) bits.push(ico('up') + tp);
    var kills = Math.round(num(s.kills != null ? s.kills : (s.enemies && s.enemies.kills)));
    if (kills > 0) bits.push(ico('skull') + kills);
    return '<div class="ov-sub">' + bits.join(' · ') + '</div>';
  }
  function showCrash(info) {
    if (!HAS_DOM) return;
    if (!ui.inited) init();
    if (ui.ovLayer && ui.ovLayer.getAttribute('data-kind') === 'robbed') return;   // the robbery card already ended this ride
    clearToasts();
    info = info || {};
    releaseAll();
    hideQuiz();
    var s = RB.game && RB.game.session;
    var c = crashInfo(info.reason);
    var ph = info.phrase;
    var trip = info.kind === 'trip' || !!(s && (s.kind === 'trip' || (s.def && s.def.kind === 'trip')));
    if (info.robbed) { pendingRobbed = { data: info.robbed, t: ui.clock }; showRobbed(info.robbed); return; }
    if (trip && pendingRobbed) { showRobbed(pendingRobbed.data); return; }
    var w = wearOf(info.wear || (s && s.sim && s.sim.state && s.sim.state.wear)), worn = wearMax(w) >= 0.5;
    var cooked = '';
    if (pendingCooked) {
      cooked = '<div class="unlock stew">' + ico('pot') + '<span>Nonna ha cucinato lo stuffat di jackfruit!' + de('Nonna hat ihren Jackfruit-Eintopf gekocht!') + '</span></div>';
      pendingCooked = null;
    }
    openOverlay('crash',
      '<div class="ov-card plate accent scroll crash-card' + (info.reason === 'water' ? ' water' : '') + '">' +
        '<div class="hazard thin"></div>' +
        '<h2 class="crash-title">' + esc(c.t) + '</h2>' +
        '<div class="crash-why">' + esc(c.it) + de(c.de) + '</div>' +
        rideSummary(s) +
        (ph && ph.it ? '<div class="radio-bubble">' + '<span class="rb-ico">' + ico('radio') + '</span><div><small>Nonna Carmela</small><b>«' + esc(P(ph).main) + '»</b>' + de(P(ph).help) + '</div>' + sayPair(ph) + '</div>' : '') +
        '<div class="crash-tip">' + ico('wrench') + '<span>' + esc(c.tip) + de(c.tipDe) + '</span></div>' +
        (worn && !trip ? '<div class="crash-tip wear">' + ico(ZONE[ZONES.slice().sort(function (a, b) { return w[b] - w[a]; })[0]].ico) + '<span>La bici è molto rovinata: passa dal meccanico!' + de('Dein Rad ist stark beschädigt: Fahr zum Mechaniker!') + '</span></div>' : '') +
        cooked +
        '<div class="nocp-line">' + (trip ? 'I pirati non aspettano: si riparte dall\'inizio.' : 'Niente checkpoint: si riparte dall\'inizio.') + de(trip ? 'Die Piraten warten nicht: Es geht von vorne los.' : 'Keine Checkpoints: Es geht von vorne los.') + '</div>' +
        '<div class="ov-btns">' +
          '<button class="btn btn-big btn-fire" data-act="retry">' + ico('retry') + ' Riprova' + de('Nochmal') + '</button>' +
          '<button class="btn btn-metal" data-act="quit">' + ico('map') + ' Mappa' + de('Karte') + '</button>' +
        '</div>' +
      '</div>');
    if (ph && ph.it) { var pp = P(ph); speak(pp.main, false, { lang: pp.mainLang, prio: PRIO_LOW }); }
  }

  // =================================================================== results
  function showResults(r) {
    r = r || {};
    var def = levelById(r.levelId) || {};
    var sqr = seqOf(r.levelId), idx = sqr.i, list = sqr.list;
    var next = idx >= 0 ? (list[idx + 1] || (r.levelId === 'grand_harbour' ? world2List()[0] : (r.levelId === 'ruggine_madre' ? world3List()[0] : null))) : null;
    var stars = clamp(r.stars || 0, 0, 3);
    var quizz = r.quizzes || { asked: 0, correct: 0 };
    var acc = quizz.asked ? Math.round(quizz.correct / quizz.asked * 100) : null;
    var underPar = r.parTime != null && r.time <= r.parTime;
    var starRow = '';
    for (var i = 0; i < 3; i++) starRow += '<span class="rstar ' + (i < stars ? 'on' : 'off') + '" style="animation-delay:' + (0.35 + i * 0.45).toFixed(2) + 's">' + ico('star') + '</span>';
    var crit3 = quizz.asked ? ('Quiz ≥ 75% (' + (acc != null ? acc : 0) + '%)') : ('Casse ≥ 50% (' + (r.crates || []).length + '/' + (r.crateTotal || 0) + ')');
    var crit = '<ul class="crit">' +
      '<li class="ok">' + ico('check') + 'Traguardo raggiunto</li>' +
      '<li class="' + (underPar ? 'ok' : 'no') + '">' + ico(underPar ? 'check' : 'cross') + 'Tempo sotto ' + esc(fmtTime(r.parTime)) + '</li>' +
      '<li class="' + (stars >= 3 ? 'ok' : 'no') + '">' + ico(stars >= 3 ? 'check' : 'cross') + esc(crit3) + '</li></ul>';
    var words = (r.crates || []).map(function (id) {
      var w = wordById(id); if (!w) return '';
      return '<div class="wcard">' + sayPair(w) + '<div class="wc-t">' + pairHTML(w) + '</div></div>';
    }).join('');
    var unlocked = '';
    if (r.firstClear) {
      if (next) unlocked += '<div class="unlock">' + ico('map') + '<span>Nuova tappa: <b>' + esc(levelName(next)) + '</b></span></div>';
      ((RB.levels && RB.levels.offroad) || []).forEach(function (b) {
        if (b.unlockAfter === r.levelId) unlocked += '<div class="unlock">' + ico('map') + '<span>Fuoristrada: <b>' + esc(levelName(b)) + '</b></span></div>';
      });
      var np = ((RB.parts && RB.parts.list) || []).filter(function (pt) { return pt.unlockLevel === r.levelId; });
      if (np.length) unlocked += '<div class="unlock">' + ico('wrench') + '<span>Nuovi pezzi in garage: <b>' + np.map(function (pt) { return esc(txt(pt.name, 'it')); }).join(', ') + '</b></span></div>';
      if (!next) unlocked += '<div class="unlock final">' + ico('star') + '<span><b>Hai liberato Malta e Gozo dai Corsari! Bravissimo!</b>' + de('Du hast Malta und Gozo von den Korsaren befreit!') + '</span></div>';
    }
    // v2: tricks, kills, boss trophy, jackfruit, wear report (field names read defensively)
    var rt = (r.tricks && typeof r.tricks === 'object') ? r.tricks : {};
    var trickPts = Math.round(num(r.trickPoints != null ? r.trickPoints : (rt.points != null ? rt.points : rt.total)));
    var bestCombo = Math.round(num(r.bestCombo != null ? r.bestCombo : (r.comboBest != null ? r.comboBest : rt.best)));
    var trickScrap = Math.round(num(r.trickScrap != null ? r.trickScrap : rt.scrap));
    var kills = Math.round(num(r.kills));
    var jack = Math.round(num(r.jackfruit != null ? r.jackfruit : (r.jackfruits != null ? r.jackfruits : r.jackfruitCollected)));
    var bossRaw = r.boss != null ? r.boss : (r.bossDefeated != null ? r.bossDefeated : null);
    var bossType = bossRaw ? (typeof bossRaw === 'string' ? bossRaw : (bossRaw.type || bossTypeOf(def))) : null;
    if (bossRaw === true) bossType = bossTypeOf(def);
    var bossScrap = Math.round(num(r.bossScrap != null ? r.bossScrap : (r.bossReward != null ? r.bossReward : (bossRaw && bossRaw.scrap))));
    if (bossType && !bossScrap) bossScrap = bossInfo(bossType).reward;
    var cookedN = Math.max(0, Math.round(num(r.cooked)));
    var flips = Math.round(num(r.backflips != null ? r.backflips : rt.backflips)) + Math.round(num(r.frontflips != null ? r.frontflips : rt.frontflips));
    var v2stats = '';
    if (trickPts > 0 || bestCombo > 0 || kills > 0 || jack > 0) {
      v2stats = '<div class="res-v2">' +
        '<div class="rv"><small>' + ico('up') + 'Acrobazie' + de('Tricks') + '</small><b>' + trickPts + '</b>' + (r.newTrickBest ? '<em class="rv-new">RECORD!</em>' : '') + '</div>' +
        '<div class="rv"><small>Miglior combo' + de('Beste Combo') + '</small><b>' + bestCombo + '</b></div>' +
        (flips > 0 ? '<div class="rv"><small>Salti mortali' + de('Saltos') + '</small><b>' + flips + '</b></div>' : '') +
        '<div class="rv"><small>' + ico('skull') + 'Nemici' + de('Gegner') + '</small><b>' + kills + '</b></div>' +
        (jack > 0 ? '<div class="rv jack"><small>' + ico('jack') + 'Jackfruit</small><b>+' + jack + '</b></div>' : '') +
        '</div>';
    }
    if (num(r.six7) > 0) {
      v2stats += '<div class="res-v2 six7"><div class="rv"><small>🤲 Six seven' + de('67-Bonus') + '</small><b>×' + Math.round(num(r.six7)) + '</b>' +
        (num(r.six7Scrap) > 0 ? '<em class="rv-new">+' + Math.round(num(r.six7Scrap)) + ' ⚙</em>' : '') + '</div>' +
        '<div class="rv"><small>67 trovati' + de('67 gefunden') + '</small><b>' + memeCount().found + '/' + memeCount().total + '</b></div></div>';
    }
    var bossRow = '';
    if (bossType) {
      var rbi = bossInfo(bossType, typeof bossRaw === 'object' ? bossRaw : null);
      bossRow = '<div class="res-boss' + (rbi.big ? ' big' : '') + '"><span class="rb-trophy">' + ico('trophy') + '</span>' +
        '<div><small>' + (rbi.big ? 'BOSS SCONFITTO' : 'MINI-BOSS SCONFITTO') + de('Boss besiegt', 'always') + '</small><b>' + esc(txt(rbi.name, 'it')) + '</b>' + de(txt(rbi.name, 'de')) + '</div>' +
        (bossScrap > 0 ? '<em>+' + bossScrap + ' ' + ico('gear') + '</em>' : '') + '</div>';
      var tp2 = ((RB.parts && RB.parts.list) || []).filter(function (pt) { return pt.unlockBoss === bossType; });
      if (tp2.length) bossRow += '<div class="unlock trophy">' + ico('trophy') + '<span>Trofeo in officina: <b>' + tp2.map(function (pt) { return esc(txt(pt.name, 'it')); }).join(', ') + '</b>' + de('Trophäe in der Werkstatt') + '</span></div>';
    }
    // v13 difficulty: the mode of this ride and its scrap multiplier
    var rDiff = r.diff && typeof r.diff === 'object' ? r.diff.id : r.diff;
    if (!(typeof rDiff === 'string' && (DIFF_FB[rDiff] || diffIds().indexOf(rDiff) >= 0))) rDiff = null;
    var diffRow = '', diffHead = '';
    if (rDiff || r.diffMul != null) {
      var rdId = rDiff || diffId(), rdp = diffProfile(rdId);
      var rdMul = r.diffMul != null ? num(r.diffMul, 1) : num(rdp.reward, 1);
      diffRow = '<div class="diff-mul d-' + esc(rdId) + '" style="--dc:' + esc(rdp.color || '#43f3ff') + '"><span>' + esc(rdp.icon || '') + ' Modalità ' + esc(diffName(rdp, 'it')) +
        de('Modus: ' + diffName(rdp, 'de')) + '</span><b>' + diffMulTxt(rdMul) + '</b></div>';
      diffHead = diffChip('res', null, rdId);
    }
    var rw = wearOf(r.wear || r.wearAfter || null), rwMax = wearMax(rw);
    var iv = inv();
    var wearCard = '<div class="plate res-wear' + (rwMax >= 0.5 ? ' bad' : '') + '">' +
      '<h3>' + ico('wrench') + ' Stato della bici <small>' + de('Zustand des Rads') + '</small></h3>' +
      ZONES.map(function (z) {
        var v = rw[z], lvl = wearLevel(v);
        return '<div class="rw-row w' + lvl + '"><span class="rw-ico">' + ico(ZONE[z].ico) + '</span><span class="rw-name">' + esc(ZONE[z].it) + de(ZONE[z].de) + '</span>' +
          '<span class="rw-bar"><i style="width:' + (v * 100).toFixed(1) + '%"></i></span><b>' + Math.round(v * 100) + '%</b></div>';
      }).join('') +
      '<div class="rw-foot"><span class="rw-inv">' + ico('jack') + iv.jackfruit + '/3 · ' + ico('pot') + iv.stew + '/' + stewMax() + '</span>' +
        '<button class="btn btn-sm ' + (rwMax >= 0.5 ? 'btn-fire urgent' : 'btn-metal') + '" data-act="officina">' + ico('wrench') + ' Vai dal meccanico' + de('Zum Mechaniker') + '</button></div>' +
      (cookedN > 0 ? '<div class="unlock stew">' + ico('pot') + '<span>Nonna ha cucinato ' + (cookedN > 1 ? cookedN + ' porzioni di stuffat' : 'lo stuffat') + ' di jackfruit!' + de('Nonna hat ' + (cookedN > 1 ? cookedN + ' Portionen Jackfruit-Eintopf' : 'ihren Jackfruit-Eintopf') + ' gekocht!') + '</span></div>' : '') +
      (rwMax >= 0.5 ? '<div class="compat">⚠ La bici è rovinata: meno potenza, meno aderenza, meno integrità!' + de('Dein Rad ist angeschlagen: weniger Leistung, Grip und Stabilität!') + '</div>' : '') +
      '</div>';
    ui.scr.innerHTML = topBar(levelName(def) || 'Risultati', 'Ergebnis', { noBack: true }) +
      '<div class="res-body scroll">' +
        '<section class="res-main plate accent">' +
          '<div class="res-head"><span class="res-done">TRAGUARDO!</span>' + (r.newBest ? '<span class="badge-new">NUOVO RECORD!</span>' : '') + diffHead + '</div>' +
          '<div class="res-stars">' + starRow + '</div>' + crit +
          '<div class="res-time"><div><small>Tempo</small><b class="' + (underPar ? 'good' : '') + '">' + esc(fmtTime(r.time)) + '</b></div><div><small>Par</small><b>' + esc(fmtTime(r.parTime)) + '</b></div>' +
            '<div><small>Quiz</small><b>' + (quizz.asked ? quizz.correct + '/' + quizz.asked : '–') + '</b></div></div>' +
          v2stats + bossRow +
          '<div class="scrap-break">' +
            '<div><span>Rottami raccolti</span><b>+' + (r.scrapRide || 0) + '</b></div>' +
            (trickScrap > 0 ? '<div class="sub"><span>di cui acrobazie' + de('davon Tricks') + '</span><b>' + trickScrap + '</b></div>' : '') +
            '<div><span>Bonus traguardo</span><b>+' + (r.finishBonus || 0) + '</b></div>' +
            (r.starBonus ? '<div><span>Bonus stelle</span><b>+' + r.starBonus + '</b></div>' : '') +
            diffRow +
            '<div class="tot"><span>Totale</span><b>' + ico('gear') + '<span class="count">0</span></b></div>' +
          '</div>' + unlocked +
        '</section>' +
        '<section class="res-side">' +
          wearCard +
          '<div class="plate res-words"><h3>' + ico('cube') + ' Parole raccolte <small>' + (r.crates || []).length + '/' + (r.crateTotal || 0) + '</small></h3>' +
            (words ? '<div class="wgrid">' + words + '</div>' : '<p class="muted">Nessuna cassa raccolta questa volta.' + de('Diesmal keine Kiste gesammelt.') + '</p>') + '</div>' +
          '<div class="res-btns">' +
            '<button class="btn btn-big btn-fire" data-act="res-next" data-id="' + esc(next ? next.id : '') + '">' + (next ? 'Avanti ' + ico('play') : 'Mappa') + de(next ? 'Weiter' : 'Karte') + '</button>' +
            '<button class="btn" data-act="res-retry" data-id="' + esc(r.levelId || '') + '">' + ico('retry') + ' Riprova' + de('Nochmal') + '</button>' +
            '<button class="btn btn-metal" data-act="res-garage" data-id="' + esc(next ? next.id : (r.levelId || '')) + '">' + ico('wrench') + ' Garage' + de('Garage') + '</button>' +
            '<button class="btn btn-metal" data-act="res-map">' + ico('map') + ' Mappa' + de('Karte') + '</button>' +
          '</div>' +
        '</section>' +
      '</div>';
    res = { target: r.scrapTotal || 0, shown: 0, delay: 1.7, el: q1('.scrap-break .count') };
    for (var k = 0; k < stars; k++) later(0.45 + k * 0.45, function () { sfx('checkpoint'); buzz(12); }, 'screen');
  }
  function updateResults(dt) {
    if (!res || !res.el) return;
    if (res.delay > 0) { res.delay -= dt; return; }
    if (res.shown >= res.target) return;
    res.shown = Math.min(res.target, res.shown + dt * Math.max(25, res.target * 1.2));
    var v = Math.floor(res.shown);
    if (v !== res.last) {
      res.last = v; res.el.textContent = v;
      if (v === res.target) { var chip = q1('.scrap-chip b'); if (chip) setScrapEl(chip, scrapBal()); }
    }
  }

  // =================================================================== vocab ("Il mio quaderno")
  function showVocab(p) {
    p = p || {};
    if (p.review && p.review.length) {
      var deck = [];
      p.review.forEach(function (id) {
        var w = null;
        try { w = RB.italian && RB.italian.word ? RB.italian.word(id) : null; } catch (e) { w = null; }
        if (!w) { var all = (RB.data && RB.data.words) || []; for (var i = 0; i < all.length; i++) if (all[i].id === id) { w = all[i]; break; } }
        if (w) deck.push(w);
      });
      if (deck.length) {
        voc = { mode: 'cards', deck: deck, i: 0, flipped: false, ok: 0, ko: 0, topic: deck[0].topic || null, title: P('Ripassa', 'Wiederholen', 'Repasar').main, brief: p.levelId || null, ids: p.review.slice() };
        renderFlashcard();
        return;
      }
    }
    voc = { mode: 'stats' }; renderVocab();
  }
  function renderVocab() {
    if (!voc) voc = { mode: 'stats' };
    if (voc.mode === 'cards') { renderFlashcard(); return; }
    if (voc.mode === 'done') { renderDeckDone(); return; }
    var stats = null; try { stats = RB.italian.stats(); } catch (e) { stats = null; }
    stats = stats || { total: 0, seen: 0, learning: 0, mastered: 0, byTopic: {} };
    var due = dueWordCount();
    var rows = '', grows = '';
    var topicIds = Object.keys(stats.byTopic || {});
    topicIds.forEach(function (id) {
      var t = stats.byTopic[id] || {}, info = topicInfo(id);
      var kind = t.kind || info.kind || (TOPIC_FALLBACK[id] && GRAMMAR_IDS.indexOf(id) >= 0 ? 'grammar' : 'vocab');
      var tot = t.total || 0, seen = t.seen || 0, mast = t.mastered || 0;
      var ps = tot ? seen / tot * 100 : 0, pm = tot ? mast / tot * 100 : 0;
      var row = '<button class="topic-row" data-act="' + (kind === 'grammar' ? 'voc-lesson' : 'voc-topic') + '" data-topic="' + esc(id) + '">' +
        '<span class="tr-name"><b>' + esc(info.it) + '</b>' + de(info.de) + '</span>' +
        '<span class="tr-bar"><i class="seen" style="width:' + ps.toFixed(1) + '%"></i><i class="mast" style="width:' + pm.toFixed(1) + '%"></i></span>' +
        '<span class="tr-num">' + seen + '/' + tot + '</span></button>';
      if (kind === 'grammar') grows += row; else rows += row;
    });
    ui.scr.innerHTML = topBar('Il mio quaderno', 'Mein Vokabelheft') +
      '<div class="voc-body scroll">' +
        '<section class="voc-sum plate accent">' +
          '<div class="big-nums">' +
            '<div><b>' + (stats.seen || 0) + '</b><small>viste' + de('gesehen') + '</small></div>' +
            '<div><b>' + (stats.learning || 0) + '</b><small>in corso' + de('am Lernen') + '</small></div>' +
            '<div class="gold"><b>' + (stats.mastered || 0) + '</b><small>imparate' + de('gelernt') + '</small></div>' +
          '</div>' +
          '<div class="tot-bar"><i style="width:' + (stats.total ? (stats.seen / stats.total * 100).toFixed(1) : 0) + '%"></i></div>' +
          '<div class="muted small">' + (stats.seen || 0) + ' di ' + (stats.total || 0) + ' parole' + de('Wörter') + '</div>' +
          '<button class="btn btn-big btn-cyan" data-act="voc-review">' + ico('retry') + ' Ripasso' + (due ? ' (' + due + ')' : '') + de('Wiederholen') + '</button>' +
          '<button class="btn btn-fire" data-act="voc-drill" data-topic="mix">' + ico('bolt') + ' Allenamento misto' + de('Gemischte Übungen: Paare, Satzbau, Artikel, Hören …') + '</button>' +
          '<div class="learn-chip-row">' + learnChip() + '</div>' +
          '<div class="legend"><span><i class="lg seen"></i>viste</span><span><i class="lg mast"></i>imparate</span></div>' +
        '</section>' +
        '<section class="voc-topics plate scroll">' +
          '<h3>Parole <small>' + de('Wortschatz – antippen zum Lernen') + '</small></h3>' + (rows || '<p class="muted">Nessun dato.</p>') +
          (grows ? '<h3 class="h-gram">Grammatica <small>' + de('Grammatik – antippen für die Lektion') + '</small></h3>' + grows : '') +
        '</section>' +
      '</div>';
  }
  var GRAMMAR_IDS = ['articoli', 'presente', 'passato_prossimo', 'imperfetto', 'preposizioni', 'riflessivi', 'pronomi', 'futuro', 'condizionale', 'imperativo', 'comparativi', 'congiuntivo'];
  function dueWordCount() {
    var words = (RB.data && RB.data.words) || [], t = Date.now(), n = 0;
    for (var i = 0; i < words.length; i++) { var e = srsOf(words[i].id); if (e && (e.due || 0) <= t) n++; }
    return n;
  }
  function buildDeck(kind, topic) {
    var words = (RB.data && RB.data.words) || [];
    var srs = {};
    words.forEach(function (w) { var e = srsOf(w.id); if (e) srs[w.id] = e; });
    var deck = [];
    if (kind === 'review') {
      try { deck = (RB.italian.review(15) || []).slice(); } catch (e) { deck = []; }
      if (!deck.length) {
        deck = words.filter(function (w) { return srs[w.id]; })
          .sort(function (a, b) { return (srs[a.id].box || 0) - (srs[b.id].box || 0); }).slice(0, 12);
      }
      if (!deck.length) deck = (RB.util && RB.util.shuffle ? RB.util.shuffle(words.filter(function (w) { return w.topic === 'saluti'; })) : words).slice(0, 10);
    } else {
      var tw = words.filter(function (w) { return w.topic === topic; });
      var seen = tw.filter(function (w) { return srs[w.id]; }).sort(function (a, b) { return (srs[a.id].box || 0) - (srs[b.id].box || 0); });
      var fresh = tw.filter(function (w) { return !srs[w.id]; });
      deck = seen.slice(0, 8).concat(fresh.slice(0, Math.max(4, 12 - Math.min(8, seen.length))));
      if (RB.util && RB.util.shuffle) deck = RB.util.shuffle(deck);
    }
    return deck;
  }
  function startDeck(kind, topic) {
    var deck = buildDeck(kind, topic);
    if (!deck.length) { RB.ui.toast('Nessuna parola qui', 'Keine Wörter vorhanden', { kind: 'info' }); return; }
    voc = { mode: 'cards', deck: deck, i: 0, flipped: false, ok: 0, ko: 0, topic: kind === 'review' ? null : topic, title: kind === 'review' ? 'Ripasso' : topicInfo(topic).it };
    renderFlashcard();
  }
  function renderFlashcard() {
    var w = voc.deck[voc.i];
    if (!w) { voc.mode = 'done'; renderDeckDone(); return; }
    voc.flipped = false;
    var ex = w.ex || {};
    var topic = topicInfo(w.topic);
    var wp = P(w), xp = P(ex);
    ui.scr.innerHTML = topBar(voc.title, 'Karteikarten', { right: '<div class="chip">' + (voc.i + 1) + '/' + voc.deck.length + '</div>' }) +
      '<div class="fc-body">' +
        '<div class="fc-prog"><i style="width:' + (voc.i / voc.deck.length * 100).toFixed(1) + '%"></i></div>' +
        '<div class="fc-stage"><div class="flashcard" data-act="fc-flip" data-quiet="1">' +
          '<div class="fc-face fc-front plate accent">' +
            '<div class="fc-topic">' + esc(topic.it) + (w.lvl ? ' · ' + esc(w.lvl) : '') + '</div>' +
            '<div class="fc-word">' + esc(wp.main) + '</div>' + sayBtn(wp.main, 'big', wp.mainLang) +
            '<div class="fc-hint">Tocca per girare<span class="de always"> · Tippen zum Umdrehen</span></div>' +
          '</div>' +
          '<div class="fc-face fc-back plate">' +
            '<div class="fc-it-small">' + esc(wp.main) + '</div>' +
            '<div class="fc-word-de">' + esc(wp.help) + '</div>' +
            (xp.main ? '<div class="fc-ex"><div class="fx-it">' + esc(xp.main) + ' ' + sayBtn(xp.main, '', xp.mainLang) + '</div><div class="fx-de">' + esc(xp.help || '') + '</div></div>' : '') +
          '</div>' +
        '</div></div>' +
        '<div class="fc-btns">' +
          '<button class="btn btn-danger" data-act="fc-ans" data-ok="0">' + ico('cross') + ' Non lo so' + de('Weiß ich nicht') + '</button>' +
          '<button class="btn btn-green" data-act="fc-ans" data-ok="1">' + ico('check') + ' Lo so' + de('Weiß ich') + '</button>' +
        '</div>' +
      '</div>';
    if (S().tts !== false) speak(wp.main, false, { lang: wp.mainLang });
  }
  function answerFlashcard(ok) {
    if (!voc || voc.mode !== 'cards') return;
    var w = voc.deck[voc.i]; if (!w) return;
    var key = (RB.italian && RB.italian.srsKey) ? RB.italian.srsKey(w.id) : w.id;
    var q = { id: 'fc_' + w.id, itemId: key, kind: 'vocab_it_de', prompt: w.it, sub: '', opts: [w.de], a: 0, explain: { de: w.de }, speak: w.it };
    try { if (RB.italian && RB.italian.answer) RB.italian.answer(q, !!ok); } catch (e) { log(e); }
    if (ok) voc.ok++; else { voc.ko++; voc.deck.push(w); voc.deck = voc.deck.slice(0, 40); }   // missed words come back once more
    voc.i++;
    persist();
    sfx(ok ? 'correct' : 'wrong');
    renderFlashcard();
  }
  function renderDeckDone() {
    var tot = voc.ok + voc.ko, pct = tot ? Math.round(voc.ok / tot * 100) : 0;
    ui.scr.innerHTML = topBar(voc.title || 'Ripasso', 'Fertig') +
      '<div class="center-box plate accent scroll">' +
        '<h2 class="h-stencil big">' + (pct >= 80 ? 'Bravissimo!' : pct >= 50 ? 'Bene!' : 'Continua così!') + '</h2>' +
        de(pct >= 80 ? 'Super gemacht!' : pct >= 50 ? 'Gut!' : 'Weiter so!') +
        '<div class="big-nums"><div class="gold"><b>' + voc.ok + '</b><small>lo so</small></div><div><b>' + voc.ko + '</b><small>da ripassare</small></div></div>' +
        (voc.brief
          ? '<div class="row-btns"><button class="btn btn-cyan" data-act="brief-review" data-id="' + esc(voc.brief) + '">' + ico('retry') + ' Ancora' + de('Nochmal') + '</button>' +
            '<button class="btn btn-fire" data-act="back">' + ico('flag') + ' Torna alla tappa' + de('Zurück zur Etappe') + '</button></div>'
          : '<div class="row-btns"><button class="btn btn-cyan" data-act="voc-review">' + ico('retry') + ' Ancora' + de('Nochmal') + '</button>' +
            '<button class="btn btn-fire" data-act="voc-drill" data-topic="' + esc(voc.topic || 'mix') + '">' + ico('bolt') + ' Esercizi' + de('Übungen') + '</button>' +
            '<button class="btn btn-metal" data-act="voc-exit">Quaderno' + de('Heft') + '</button></div>') +
      '</div>';
  }

  // =================================================================== lesson (+ drill: mixed exercises of every kind)
  var LESSON_QS = 5, DRILL_QS = 8;
  function showLesson(p) {
    var topic = p.topic || 'articoli';
    les = { topic: topic, phase: 'learn', qi: 0, ok: 0, q: null, answered: false, earned: 0, drill: !!p.drill, n: p.drill ? DRILL_QS : LESSON_QS };
    if (les.drill) { startPractice(); return; }
    var seen = RB.save && RB.save.lessonsSeen;
    if (seen && seen.indexOf(topic) < 0) { seen.push(topic); persist(); }
    renderLesson();
  }
  function practiceSet() {
    var out = [], used = {}, I = RB.italian;
    if (!I) return out;
    if (!les.drill) {
      try { out = (I.practice && I.practice(les.topic, les.n)) || []; } catch (e) { out = []; }
      return out;
    }
    // drill: the full mix of exercise kinds (one of each new kind first, then SRS choice)
    var vocabTopic = (I.topics && I.topics[les.topic] && I.topics[les.topic].kind === 'vocab') ? les.topic : null;
    var forced = ['pairs', 'order', 'article', 'listen', 'spell', 'truefalse'];
    for (var t = 0; t < les.n * 4 && out.length < les.n; t++) {
      var kind = out.length < forced.length ? forced[out.length] : null;
      if ((kind === 'listen' || kind === 'spell') && !(I.canSpeak && I.canSpeak())) kind = null;
      var q = null;
      try { q = I.nextQuestion(vocabTopic ? { topic: vocabTopic, kind: kind } : { kind: kind }); } catch (e) { log(e); q = null; }
      if (!q) continue;
      if (used[q.itemId] && t < les.n * 3) continue;
      used[q.itemId] = 1; out.push(q);
    }
    return out;
  }
  function startPractice() {
    les.phase = 'practice'; les.qi = 0; les.ok = 0; les.earned = 0; les.qs = practiceSet();
    nextLessonQuestion();
  }
  function renderLesson() {
    if (!les) return;
    var info = topicInfo(les.topic);
    var L = null; try { L = RB.italian.lesson(les.topic); } catch (e) { L = null; }
    var title = L && L.title ? L.title : info;
    var deMode = learn() === 'de';
    var head = les.drill ? topBar('Allenamento', 'Training') : topBar('Lezione', 'Lektion');
    if (les.phase === 'learn') {
      var table = '';
      if (L && L.table && L.table.length) {
        table = '<div class="les-table-wrap scroll-x"><table class="les-table">' + L.table.map(function (row, ri) {
          var tag = ri === 0 ? 'th' : 'td';
          return '<tr>' + (row || []).map(function (c) { return '<' + tag + '>' + esc(c) + '</' + tag + '>'; }).join('') + '</tr>';
        }).join('') + '</table></div>';
      }
      var exs = L && L.examples ? L.examples.map(function (x) {
        var p = P(x);
        return '<div class="les-ex"><div class="lx-it">' + esc(p.main) + '</div>' + sayBtn(p.main, '', p.mainLang) + de(p.help, 'lx-de') + '</div>';
      }).join('') : '';
      var intro = L && L.intro ? (deMode ? (txt(L.intro, 'it') || txt(L.intro, 'de')) : (txt(L.intro, 'de') || txt(L.intro, 'it'))) : '';
      var tip = L && L.tip ? (deMode ? (txt(L.tip, 'it') || txt(L.tip, 'de')) : (txt(L.tip, 'de') || txt(L.tip, 'it'))) : '';
      ui.scr.innerHTML = head +
        '<div class="les-scroll scroll"><div class="les-body">' +
          '<section class="plate accent les-card">' +
            '<div class="les-kicker">' + ico('book') + (deMode ? 'GRAMMATICA TEDESCA' : (learn() === 'es' ? 'GRAMÁTICA ESPAÑOLA' : 'GRAMMATICA')) + '</div>' +
            '<h2 class="les-title">' + esc(txt(title, 'it')) + '</h2>' + de(txt(title, 'de'), 'always les-title-de') +
            (intro ? '<p class="les-intro">' + esc(intro) + '</p>' : (L ? '' : '<p class="muted">Lezione non disponibile.</p>')) +
            table +
          '</section>' +
          (exs ? '<section class="plate les-card"><h3>Esempi <small>' + de('Beispiele') + '</small></h3>' + exs + '</section>' : '') +
          (tip ? '<section class="plate les-card les-tip"><b>💡 Trucco</b><p>' + esc(tip) + '</p></section>' : '') +
          '<div class="row-btns les-actions">' +
            '<button class="btn btn-big btn-fire" data-act="les-practice">Esercitati! (' + les.n + ')' + de('Üben!') + '</button>' +
            '<button class="btn btn-metal" data-act="back">Indietro' + de('Zurück') + '</button>' +
          '</div>' +
        '</div></div>';
      return;
    }
    if (les.phase === 'practice') {
      var q = les.q;
      ui.scr.innerHTML = head +
        '<div class="les-scroll scroll"><div class="les-body practice">' +
          '<div class="les-prog">' + (function () { var h = ''; for (var i = 0; i < les.n; i++) h += '<i class="' + (i < les.qi ? 'done' : (i === les.qi ? 'cur' : '')) + '"></i>'; return h; })() + '</div>' +
          '<div class="quiz-card plate accent lesson-q k-' + esc(q.kind) + '">' + questionCard(q, 'lesson') + '</div>' +
          '<div class="les-next-wrap"></div>' +
        '</div></div>';
      var cur = les;
      les.ctl = mountQuestion(q1('.lesson-q'), q, 'lesson', function (correct, chosen) { if (les === cur) answerLessonQuestion(chosen, correct); });
      return;
    }
    // done
    if (les.ctl) { unmountQuestion(les.ctl); les.ctl = null; }
    var pct = Math.round(les.ok / les.n * 100);
    ui.scr.innerHTML = head +
      '<div class="center-box plate accent scroll">' +
        '<div class="les-kicker">' + esc(les.drill ? 'Esercizi misti' : txt(title, 'it')) + '</div>' +
        '<h2 class="h-stencil big">' + les.ok + ' / ' + les.n + '</h2>' +
        '<p>' + (pct >= 80 ? 'Ottimo lavoro!' : pct >= 60 ? 'Bene, continua così!' : (les.drill ? 'Ripassa le parole e riprova!' : 'Ripassa la lezione e riprova!')) + de(pct >= 80 ? 'Sehr gut gemacht!' : pct >= 60 ? 'Gut, weiter so!' : (les.drill ? 'Wiederhole die Wörter und versuch es erneut!' : 'Lies die Lektion nochmal und versuch es erneut!')) + '</p>' +
        (les.earned ? '<div class="earn">+' + les.earned + ' ' + ico('gear') + '</div>' : '') +
        '<div class="row-btns">' +
          (les.drill ? '' : '<button class="btn btn-cyan" data-act="les-again">' + ico('book') + ' Rileggi' + de('Nochmal lesen') + '</button>') +
          '<button class="btn btn-fire" data-act="les-practice">' + ico('retry') + ' Ancora' + de('Nochmal üben') + '</button>' +
          '<button class="btn btn-metal" data-act="back">Avanti' + de('Weiter') + '</button>' +
        '</div>' +
      '</div>';
  }
  function nextLessonQuestion() {
    var q = null;
    if (les.qs && les.qs[les.qi]) q = les.qs[les.qi];
    else { try { q = RB.italian.nextQuestion(les.drill ? {} : { grammar: les.topic }); } catch (e) { log(e); q = null; } }
    var playable = q && (q.kind === 'pairs' ? q.pairs && q.pairs.length : (q.kind === 'order' ? q.tiles && q.tiles.length : q.opts && q.opts.length));
    if (!playable) {
      if (les.qi === 0) { RB.ui.toast('Esercizi non disponibili', 'Keine Übungen verfügbar', { kind: 'info' }); if (les.drill) { goBack(); return; } les.phase = 'learn'; renderLesson(); return; }
      finishLessonPractice(); return;
    }
    les.q = q; les.answered = false; les.phase = 'practice';
    renderLesson();
  }
  function answerLessonQuestion(i, forced) {
    if (!les || les.answered || !les.q) return;
    les.answered = true;
    if (les.ctl) les.ctl.done = true;
    var q = les.q, correct = typeof forced === 'boolean' ? forced : i === q.a, reward = 0;
    try { if (RB.italian && RB.italian.answer) RB.italian.answer(q, correct); } catch (e) { log(e); }
    if (correct) { les.ok++; reward = 1; les.earned++; RB.save.scrap = (RB.save.scrap || 0) + 1; }
    persist();
    sfx(correct ? 'correct' : 'wrong');
    var card = q1('.lesson-q');
    if (card) {
      card.classList.add(correct ? 'right' : 'wrong');
      var m = markAnswered(les.ctl || { q: q, el: card }, correct, i);
      var solved = solvedText(q), lang = q.speakLang || 'it';
      var fb = q1('.qfb', card);
      var ans = answerText(q);
      if (fb) fb.innerHTML = (correct
        ? '<div class="fb-line ok">' + ico('check') + '<b>Giusto!</b> <span class="fb-rew">+' + reward + ' ' + ico('gear') + '</span>' + (solved && !q.meaning ? sayBtn(solved, '', lang) : '') + '</div>'
        : '<div class="fb-line ko">' + ico('cross') + '<b>Sbagliato!</b>' + (ans ? ' Giusto: <em>' + esc(ans) + '</em>' : '') + (solved && !q.meaning ? sayBtn(solved, '', lang) : '') + '</div>') + m.mean + m.expl;
      if (solved && (!correct || q.kind !== 'vocab_it_de')) speak(solved, false, { lang: lang, prio: PRIO_HIGH });
    }
    var nw = q1('.les-next-wrap');
    if (nw) nw.innerHTML = '<button class="btn btn-big btn-cyan" data-act="les-next">' + (les.qi + 1 >= les.n ? 'Fine' : 'Avanti') + ' ' + ico('play') + de(les.qi + 1 >= les.n ? 'Fertig' : 'Weiter') + '</button>';
    var sc = q1('.les-scroll'); if (sc && nw) sc.scrollTop = sc.scrollHeight;
    var chip = q1('.scrap-chip b'); if (chip) setScrapEl(chip, scrapBal());
  }
  function finishLessonPractice() { if (!les) return; les.phase = 'done'; if (les.ok >= Math.ceil(les.n * 0.8)) sfx('finish'); renderLesson(); }

  // =================================================================== settings
  function settingsDiffRow() {
    var cur = diffId(), cp = diffProfile(cur), es = learn() === 'es';
    var segs = diffIds().map(function (id) {
      var p = diffProfile(id);
      return '<button class="' + (cur === id ? 'on ' : '') + 'd-' + esc(id) + '" data-act="diffset" data-val="' + esc(id) + '" style="--dc:' + esc(p.color || '#43f3ff') + '" title="' + esc(diffName(p, 'it')) + '">' +
        esc(p.icon || '') + ' ' + esc(diffShort(p)) + '</button>';
    }).join('');
    var d = cp.desc || {};
    return '<div class="set-row col set-diff"><span class="set-lbl"><b>Difficoltà</b><span class="de always">Schwierigkeit' + (es ? ' · Dificultad' : '') + '</span></span>' +
      '<div class="seg seg-diff">' + segs + '</div>' +
      '<small class="muted diff-now"><b style="color:' + esc(cp.color || '#43f3ff') + '">' + esc(diffName(cp, 'it')) + '</b> · ' + esc(d.it || '') +
        ' · ' + ico('gear') + diffMulTxt(cp.reward) + '<span class="de always">' + esc(diffName(cp, 'de')) + ' · ' + esc(d.de || '') + (es && d.es ? ' · ' + esc(d.es) : '') + '</span></small></div>';
  }
  function showSettings() {
    var s = S();
    var tog = function (k, icon, it, deTxt) {
      return '<div class="set-row"><span class="set-ico">' + ico(icon) + '</span><span class="set-lbl"><b>' + esc(it) + '</b>' + de(deTxt) + '</span>' +
        '<button class="toggle' + (s[k] ? ' on' : '') + '" data-act="stog" data-key="' + k + '" aria-pressed="' + (s[k] ? 'true' : 'false') + '"><i></i></button></div>';
    };
    var gm = s.german || 'show';
    var seg = function (v, it) { return '<button class="' + (gm === v ? 'on' : '') + '" data-act="german" data-val="' + v + '">' + esc(it) + '</button>'; };
    ui.scr.innerHTML = topBar('Impostazioni', 'Einstellungen') +
      '<div class="set-body scroll">' +
        '<section class="plate accent set-card">' +
          tog('sound', 'speaker', 'Effetti sonori', 'Soundeffekte') +
          tog('music', 'music', 'Musica', 'Musik') +
          tog('tts', 'voice', 'Lettura automatica', (learn() === 'de' ? 'Deutsch' : (learn() === 'es' ? 'Spanisch' : 'Italienisch')) + ' automatisch vorlesen (🔊 geht immer)') +
          tog('haptics', 'bolt', 'Vibrazione', 'Vibration') +
          tog('hype', 'flame', 'Clip TIKI', 'Kurzer Song-Clip bei krassen Tricks') +
          '<div class="set-row col"><span class="set-lbl"><b>Lingua da imparare</b><span class="de always">Lernsprache</span></span>' +
            '<div class="seg seg-learn"><button class="' + (learn() === 'it' ? 'on' : '') + '" data-act="learnset" data-val="it">🇮🇹 Italiano</button>' +
            '<button class="' + (learn() === 'de' ? 'on' : '') + '" data-act="learnset" data-val="de">🇩🇪 Tedesco</button>' +
            '<button class="' + (learn() === 'es' ? 'on' : '') + '" data-act="learnset" data-val="es">🇪🇸 Español</button></div>' +
            '<small class="muted">Italiano / Español = per chi parla tedesco · Tedesco = per chi parla italiano (progressi separati)</small></div>' +
          settingsDiffRow() +
          '<div class="set-row col"><span class="set-lbl"><b>' + (learn() === 'de' ? 'Traduzione italiana (aiuto)' : 'Traduzione tedesca') + '</b><span class="de always">' + (learn() === 'de' ? 'Italienische Hilfszeile' : 'Deutsche Übersetzung') + '</span></span>' +
            '<div class="seg">' + seg('show', 'Mostra') + seg('tap', 'Al tocco') + seg('hide', 'Nascondi') + '</div>' +
            '<small class="muted">Mostra = sempre visibile · Al tocco = tocca per vedere · Nascondi = solo italiano</small></div>' +
        '</section>' +
        (RB.story ? '<section class="plate set-card"><div class="set-row col"><span class="set-lbl"><b>La storia</b><span class="de always">Geschichte</span></span>' +
          '<button class="btn btn-metal" data-act="story">' + ico('book') + ' Rivedi i filmati' + de('Zwischensequenzen nochmal ansehen') + '</button></div></section>' : '') +
        '<section class="plate set-card">' +
          '<div class="set-row col"><span class="set-lbl"><b>Progressi</b><span class="de always">Spielstand</span></span>' +
            '<div class="muted small">' + ico('flag') + doneCount() + '/' + levelList().length + ' tappe · ' + ico('star') + totalStars() + ' stelle · ' + ico('gear') + scrapSpan(scrapBal()) + ' rottami</div>' +
            (function () { var mc = memeCount(); return '<div class="muted small meme-stats">🤲 67 trovati: <b>' + mc.found + '/' + mc.total + '</b> (' + mc.n + '×)' + (mc.sahur ? ' · Sahur sconfitto ×' + mc.sahur : '') + '</div>'; })() +
            '<div class="save-xfer">' +
              '<button class="btn btn-cyan" data-act="save-export">' + ico('flag') + ' Esporta salvataggio' + de('Spielstand sichern') + '</button>' +
              '<button class="btn btn-metal" data-act="save-import">' + ico('play') + ' Importa salvataggio' + de('Spielstand laden') + '</button>' +
              '<input type="file" class="save-file" accept=".json,.txt,application/json,text/plain" hidden>' +
            '</div>' +
            '<small class="muted">Per portare i progressi su un altro dispositivo o sito · Um den Spielstand auf ein anderes Gerät oder eine andere Adresse mitzunehmen</small>' +
            '<button class="btn btn-danger" data-act="reset">' + ico('cross') + ' Cancella progressi' + de('Fortschritt löschen') + '</button></div>' +
        '</section>' +
        '<p class="credits">Ruggine &amp; Benzina · un gioco per imparare l\'italiano in sella, tra le pietre dorate di Malta.</p>' +
      '</div>';
  }

  var SCREENS = {
    title: showTitle, map: showMap, briefing: showBriefing, garage: showGarage, play: showPlay,
    results: showResults, vocab: showVocab, lesson: showLesson, settings: showSettings
  };

  // =================================================================== toasts
  var TOAST_MAX = 3;
  var heldToast = null;     // a ride toast that arrived while the boss intro card was up (newest wins)
  function toast(it, deTxt, opts) {
    if (!HAS_DOM) return;
    if (!ui.inited) init();
    opts = opts || {};
    var kind = opts.kind || 'info';
    // in a ride the boss intro card owns the screen: hold the line and show it when the card is gone
    if (ui.screen === 'play' && hud && hud.bossCardUntil > ui.clock && kind !== 'crate') {
      var first = !heldToast;
      heldToast = { it: it, de: deTxt, opts: opts };
      if (first) {
        later(Math.max(0.1, hud.bossCardUntil - ui.clock + 0.15), function () {
          var h = heldToast; heldToast = null;
          if (h && ui.screen === 'play') toast(h.it, h.de, h.opts);
        }, 'heldtoast');
      }
      return null;
    }
    var el = document.createElement('div');
    el.className = 'toast t-' + kind;
    // learning direction: the target language is the big line, the other one the help line
    // Spanish mode: the Spanish line comes from opts.es / opts.word.es / opts.src.es (else German alone)
    var esTxt = opts.es || (opts.word && opts.word.es) || (opts.src && opts.src.es) || null;
    var tp = P(it, deTxt, esTxt), lm = learn();
    var speakText = (lm !== 'it') ? tp.main : (typeof opts.speak === 'string' ? opts.speak : it);
    var speakLang = (lm !== 'it') ? tp.mainLang : 'it';
    var autoSpeak = lm !== 'es' || tp.mainLang === 'es';     // never auto-read a German fallback line
    it = tp.main; deTxt = tp.help;
    var body;
    if (kind === 'crate') {
      body = '<span class="t-cube"><span class="cube-face">Aa</span></span><div class="t-txt"><small>PAROLA NUOVA!</small><b class="t-word">' + esc(it) + '</b>' + de(deTxt) + '</div><span class="t-say">🔊</span>';
    } else if (kind === 'sign') {
      body = '<div class="sign-plate"><b>' + esc(it) + '</b>' + de(deTxt) + '</div>';
    } else if (kind === 'radio') {
      body = '<span class="t-radioico">' + ico('radio') + '<i class="wave"></i></span><div class="t-txt"><small>NONNA CARMELA · RADIO</small><b>' + esc(it) + '</b>' + de(deTxt) + '</div>';
    } else if (kind === 'taunt') {
      body = '<span class="t-tauntico">' + ico('skull') + '</span><div class="t-txt"><small>' + esc(opts.who || 'I CORSARI') + '</small><b>«' + esc(it) + '»</b>' + de(deTxt) + '</div><span class="t-say">🔊</span>';
    } else if (kind === 'stew') {
      body = '<span class="t-stewico">' + ico('pot') + '</span><div class="t-txt"><small>LA CUCINA DI NONNA</small><b>' + esc(it) + '</b>' + de(deTxt) + '</div>';
    } else if (kind === 'mech') {
      body = '<span class="t-mechico">' + ico('wrench') + '</span><div class="t-txt"><small>ĠUŻÈ · MECCANICO</small><b>' + esc(it) + '</b>' + de(deTxt) + '</div>';
    } else {
      body = '<span class="t-info-ico">' + ico('bolt') + '</span><div class="t-txt"><b>' + esc(it) + '</b>' + de(deTxt) + '</div>';
    }
    el.innerHTML = body;
    el.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('.de') && S().german === 'tap') return;  // reveal handled by root
      if (kind === 'info') { dismissToast(el); return; }
      speak(speakText, true, { lang: speakLang });
      el.classList.add('pulse');
    });
    var layer = ui.toastLayer;
    layer.insertBefore(el, layer.firstChild);
    var all = layer.querySelectorAll('.toast:not(.out)');
    // during a ride only one toast is shown (the newest replaces the old one): the view stays clear
    for (var i = (ui.screen === 'play' ? 1 : TOAST_MAX); i < all.length; i++) dismissToast(all[i], true);
    var dur = (kind === 'radio' || kind === 'mech') ? clamp(1.8 + String(it || '').length * 0.055, 3.5, 7) : (kind === 'info' ? 2.8 : 3.5);
    if (opts.duration) dur = opts.duration;
    later(dur, function () { dismissToast(el); });
    // automatic read-out has the lowest priority: it never cuts a quiz / listening utterance
    if (opts.speak && autoSpeak && S().tts !== false) speak(speakText, false, { lang: speakLang, prio: PRIO_LOW });
    return el;
  }
  function clearToasts() {
    if (!ui.toastLayer) return;
    var all = ui.toastLayer.querySelectorAll('.toast');
    for (var i = 0; i < all.length; i++) dismissToast(all[i], true);
  }
  function dismissToast(el, fast) {
    if (!el || !el.parentNode || el.classList.contains('out')) return;
    el.classList.add('out');
    later(fast ? 0.15 : 0.3, function () { if (el.parentNode) el.parentNode.removeChild(el); });
  }

  // =================================================================== modal
  function modal(opts, text, buttons) {
    if (!HAS_DOM) return { close: function () { } };
    if (!ui.inited) init();
    if (typeof opts === 'string') opts = { title: opts, it: text, buttons: buttons };
    opts = opts || {};
    var back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal plate accent scroll" role="dialog" aria-modal="true">' +
      '<div class="hazard thin"></div>' +
      (opts.title ? '<h2 class="h-stencil">' + esc(opts.title) + '</h2>' : '') +
      (opts.it ? '<p class="modal-it">' + esc(opts.it) + '</p>' : '') +
      (opts.html || '') +
      (opts.de ? de(opts.de, 'modal-de') : '') +
      '<div class="modal-btns"></div></div>';
    var wrap = back.querySelector('.modal-btns');
    var closed = false;
    function close() {
      if (closed) return; closed = true;
      if (back.parentNode) back.parentNode.removeChild(back);
      if (opts.onClose) { try { opts.onClose(); } catch (e) { log(e); } }
    }
    var btns = opts.buttons && opts.buttons.length ? opts.buttons : [{ label: 'OK' }];
    btns.forEach(function (b) {
      var bt = document.createElement('button');
      bt.className = 'btn ' + (b.cls || '');
      bt.innerHTML = esc(b.label || 'OK') + (b.de ? de(b.de) : '');
      bt.addEventListener('click', function (ev) {
        ev.stopPropagation();
        sfx('click');
        if (b.close !== false) close();
        if (b.onClick) { try { b.onClick(close); } catch (e) { log(e); } }
      });
      wrap.appendChild(bt);
    });
    if (opts.cancelable !== false) back.addEventListener('click', function (ev) { if (ev.target === back) close(); });
    ui.modalLayer.appendChild(back);
    return { close: close, el: back };
  }
  function closeAllModals() { if (ui.modalLayer) ui.modalLayer.innerHTML = ''; }

  // =================================================================== fatal
  function fatal(err) {
    if (!HAS_DOM) { log(err); return; }
    var now = Date.now();
    fatalState.count++;
    if (now < fatalState.muteUntil) return;
    var msg = (err && err.message) ? err.message : String(err);
    var stack = (err && err.stack) ? String(err.stack).split('\n').slice(0, 6).join('\n') : '';
    var box = fatalState.el;
    if (!box || !box.parentNode) {
      box = document.createElement('div');
      box.className = 'fatal-box';
      box.innerHTML = '<div class="fatal-card"><div class="hazard thin"></div><h2>Guasto al motore!</h2><p class="fatal-de">Ein Fehler ist aufgetreten.</p>' +
        '<pre class="fatal-msg"></pre><div class="fatal-count"></div>' +
        '<div class="fatal-btns"><button class="btn btn-metal" data-f="close">Continua</button><button class="btn btn-fire" data-f="reload">Ricarica</button></div></div>';
      box.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('[data-f]') : null;
        if (!b) return;
        if (b.getAttribute('data-f') === 'reload') { try { RB.store.save(); } catch (er) { /* ignore */ } root.location.reload(); }
        else { fatalState.muteUntil = Date.now() + 4000; if (box.parentNode) box.parentNode.removeChild(box); }
      });
      document.body.appendChild(box);
      fatalState.el = box;
    }
    box.querySelector('.fatal-msg').textContent = msg + (stack ? '\n\n' + stack : '');
    box.querySelector('.fatal-count').textContent = fatalState.count > 1 ? ('×' + fatalState.count) : '';
  }

  // =================================================================== update (every frame)
  function update(dt) {
    if (!ui.inited) return;
    dt = (typeof dt === 'number' && isFinite(dt)) ? dt : 0.016;
    ui.clock += dt;
    tickTimers(dt);
    var scr = ui.screen;
    if (scr === 'play') { updatePlay(); updateQuiz(dt); }
    else if (scr === 'garage') updateGarage(dt);
    else if (scr === 'results') updateResults(dt);
    if (KB.on) kbTick(dt);
  }

  // =================================================================== v4 keyboard: menus, overlays, quiz, key hints
  // In a ride the keys belong to core (RB.input). Everywhere else arrows / Tab move a visible focus ring,
  // Enter / Space press the focused control, Esc / Backspace go back. Pause / crash: R = retry.
  // Quiz / lesson cards: 1-9 press the n-th option / tile / pair. Flashcards: Space flips, 1 / 2 answer.
  // M mutes (sound + music) anywhere. Key hints (.kh) appear only after the first key press.
  var KB = { on: false, el: null, hintT: 0 };
  var KH = { gas: '→', brake: '←', boost: '␣', fire: 'F', dodge: 'Q', fury: 'R', eat: 'E', pause: 'P', resume: 'Esc', retry: 'R' };
  // hints are a data-kh attribute drawn by ::after, so they never change a control's text or layout on touch
  var KB_CSS = '.rb-kbd [data-kh]::after{content:attr(data-kh);display:inline-flex;align-items:center;justify-content:center;min-width:1.5em;height:1.5em;' +
    'padding:0 .3em;margin-left:.35em;border-radius:.35em;background:rgba(10,8,6,.78);border:1px solid rgba(255,255,255,.45);color:#fff;' +
    'font:700 11px/1 var(--f-ui,sans-serif);letter-spacing:0;text-transform:none;vertical-align:middle;pointer-events:none;box-sizing:border-box}' +
    '.rb-kbd .ctl[data-kh]::after,.rb-kbd .stew-btn[data-kh]::after,.rb-kbd .pause-btn[data-kh]::after{position:absolute;top:-7px;right:-7px;margin:0}' +
    '.rb-kbd .pause-btn{position:relative}' +
    '.kfocus{outline:3px solid #39e6ff !important;outline-offset:3px;box-shadow:0 0 0 6px rgba(57,230,255,.35),0 0 18px rgba(57,230,255,.55) !important}' +
    '';   // v4.1: the dodge button styles live in css/style.css (they must load on touch devices too)
  function kbStyle() {
    if (!HAS_DOM || !document.createElement || document.getElementById('rb-kb-style')) return;
    var st = document.createElement('style');
    st.id = 'rb-kb-style'; st.textContent = KB_CSS;
    (document.head || document.body).appendChild(st);
  }
  function kbVisible(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) if (n.hidden || (n.hasAttribute && n.hasAttribute('hidden'))) return false;
    if (el.disabled) return false;
    if ('offsetParent' in el && el.offsetParent === null && !(el.getClientRects && el.getClientRects().length)) return false;
    return true;
  }
  // where the keys act now: modal > in-ride quiz card > overlay (pause / crash / robbed) > the screen
  function kbScope() {
    var m = ui.modalLayer && ui.modalLayer.querySelectorAll('.modal-back');
    if (m && m.length) return { el: m[m.length - 1], kind: 'modal' };
    if (quiz && quiz.el && ui.screen === 'play') return { el: quiz.el, kind: 'quiz' };
    if (fv && fv.el) return { el: fv.el, kind: 'fv' };
    if (ui.ovLayer && ui.ovLayer.classList.contains('open')) return { el: ui.ovLayer, kind: ui.ovLayer.getAttribute('data-kind') || 'ov' };
    if (ui.screen === 'play') return null;
    return ui.scr ? { el: ui.scr, kind: 'screen' } : null;
  }
  function kbItems(scope) {
    var all = scope.el.querySelectorAll('button, [data-act], [data-ctl], a[href], input, select, textarea'), out = [];
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (e.closest && e.closest('[data-act]') !== e && e.closest('[data-act]') && e.tagName !== 'BUTTON') continue;   // nested in a pressable
      if (e.getAttribute('data-ctl')) continue;
      if (out.indexOf(e) < 0 && kbVisible(e)) out.push(e);
    }
    return out;
  }
  function kbSetFocus(el) {
    if (KB.el && KB.el !== el && KB.el.classList) KB.el.classList.remove('kfocus');
    KB.el = el || null;
    if (!el) return;
    el.classList.add('kfocus');
    try { if (el.focus) el.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    try { if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* ignore */ }
  }
  function kbRect(el) {
    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    return r && (r.width || r.height) ? r : null;
  }
  function kbMove(items, dir) {
    var cur = KB.el && items.indexOf(KB.el) >= 0 ? KB.el : null;
    if (!cur) { kbSetFocus(dir === 'prev' || dir === 'up' || dir === 'left' ? items[items.length - 1] : items[0]); return; }
    var i = items.indexOf(cur), next = null;
    if (dir === 'next' || dir === 'prev') next = items[(i + (dir === 'next' ? 1 : items.length - 1)) % items.length];
    else {
      var a = kbRect(cur);
      if (a) {
        var ax = a.left + a.width / 2, ay = a.top + a.height / 2, best = Infinity;
        items.forEach(function (e) {
          if (e === cur) return;
          var b = kbRect(e); if (!b) return;
          var dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
          var along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy;
          var side = (dir === 'right' || dir === 'left') ? Math.abs(dy) : Math.abs(dx);
          if (along < 4) return;
          var score = along + side * 2.2;
          if (score < best) { best = score; next = e; }
        });
      }
      if (!next) next = items[(i + ((dir === 'right' || dir === 'down') ? 1 : items.length - 1)) % items.length];
    }
    kbSetFocus(next);
  }
  function kbClick(el) { if (el && !el.disabled && el.click) el.click(); }
  function kbMute() {
    var s = S(), on = !(s.sound || s.music);
    s.sound = on; s.music = on;
    if (RB.audio && RB.audio.music) { try { RB.audio.music(on); } catch (e) { /* ignore */ } }
    persist();
    var pills = document.querySelectorAll('[data-act="ptog"]');
    for (var i = 0; i < pills.length; i++) { var k = pills[i].getAttribute('data-key'); if (k === 'sound' || k === 'music') pills[i].classList.toggle('on', on); }
    toast(on ? 'Audio acceso' : 'Audio spento', on ? 'Ton an' : 'Ton aus', { kind: 'info' });
  }
  // number keys: the n-th answer of the question card (options, word tiles, pairs) or of the flashcard
  function kbDigit(n, scope) {
    var host = (activeQ && activeQ.el && !activeQ.done) ? activeQ.el : null, list;
    if (host) list = host.querySelectorAll('.qopt, .qtile, .qpair');
    else if (ui.screen && scope && scope.kind === 'screen') list = scope.el.querySelectorAll('[data-act="fc-ans"]');
    if (!list || !list.length) return false;
    var vis = [];
    for (var i = 0; i < list.length; i++) if (!list[i].disabled && !list[i].classList.contains('matched')) vis.push(list[i]);
    if (host && host.querySelector('.qpair')) vis = Array.prototype.slice.call(list);        // pairs keep their slots
    var el = vis[n - 1];
    if (!el || el.disabled) return true;
    kbSetFocus(el); kbClick(el);
    return true;
  }
  function kbKey(e) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
    var code = e.code || '', key = e.key || '';
    if (!KB.on) { KB.on = true; kbStyle(); if (document.documentElement) document.documentElement.classList.add('rb-kbd'); kbTick(1); }
    if (RB.input) RB.input.keyboard = true;
    if (!ui.inited) return;
    try { if (RB.story && RB.story.playing && RB.story.playing()) return; } catch (err) { /* ignore */ }
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    var done = false;
    var use = function () {
      done = true;
      e._rbUI = true;
      if (e.preventDefault) e.preventDefault();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else if (e.stopPropagation) e.stopPropagation();
    };
    if (code === 'KeyM' && !e.repeat) { kbMute(); use(); return; }
    var scope = kbScope();
    if (!scope) return;                                    // riding: core's keys
    var dig = /^(Digit|Numpad)([1-9])$/.exec(code);
    if (dig) { if (kbDigit(+dig[2], scope)) use(); return; }
    var items = kbItems(scope), kind = scope.kind, riding = kind === 'quiz';
    if (KB.el && items.indexOf(KB.el) < 0) kbSetFocus(null);
    // flashcards: Space flips the card
    if (kind === 'screen' && (code === 'Space') && !KB.el) {
      var fc = scope.el.querySelector('.flashcard');
      if (fc) { kbClick(fc); use(); return; }
    }
    if ((kind === 'pause' || kind === 'crash') && code === 'KeyR' && !e.repeat) {
      var rb = scope.el.querySelector('[data-act="retry"]'); if (rb) { kbClick(rb); use(); }
      return;
    }
    if (kind === 'crash' && (code === 'Escape' || code === 'Backspace')) {
      var qb = scope.el.querySelector('[data-act="quit"]'); if (qb) { kbClick(qb); use(); }
      return;
    }
    if (kind === 'pause' && (code === 'Escape' || code === 'KeyP')) return;   // core resumes
    if (code === 'Tab') { if (items.length) kbMove(items, e.shiftKey ? 'prev' : 'next'); use(); return; }
    var arrows = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    if (arrows[code]) {
      // a quiz in the ride: Left / Right still ride the bike (slow motion), Up / Down pick the answer
      if (riding && (code === 'ArrowLeft' || code === 'ArrowRight')) return;
      if (items.length) { kbMove(items, arrows[code]); use(); }
      return;
    }
    if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
      if (riding && code === 'Space' && !KB.el) return;   // boost
      if (KB.el) { kbClick(KB.el); use(); return; }
      if (items.length && kind !== 'quiz') {
        var prim = scope.el.querySelector('.btn-big:not([disabled])') || scope.el.querySelector('.modal-btns .btn');
        if (prim && kind !== 'screen') kbClick(prim); else kbSetFocus(items[0]);
        use();
      } else if (items.length) { kbSetFocus(items[0]); use(); }
      return;
    }
    if (code === 'Escape' || code === 'Backspace') {
      if (kind === 'fv') { fvClose(); use(); return; }
      try { if (RB.story && RB.story.cafeOpen && RB.story.cafeOpen()) return; } catch (err) { /* ignore */ }
      if (kind === 'modal') {
        var bt = scope.el.querySelectorAll('.modal-btns .btn');
        if (bt.length === 1) kbClick(bt[0]);
        else if (bt.length) kbClick(bt[bt.length - 1].classList.contains('btn-metal') ? bt[bt.length - 1] : bt[0].classList.contains('btn-metal') ? bt[0] : null);
        use(); return;
      }
      if (kind === 'screen') {
        var back = scope.el.querySelector('[data-act="back"]');
        if (back) kbClick(back); else if (ui.screen !== 'title' && ui.screen !== 'map') goBack();
        use(); return;
      }
    }
  }
  // key hints on HUD controls and overlay buttons (hidden by CSS until a keyboard was used)
  function kbTick(dt) {
    KB.hintT -= dt;
    if (KB.hintT > 0 || !HAS_DOM || !ui.rootEl) return;
    KB.hintT = 0.3;
    var list = ui.rootEl.querySelectorAll('[data-ctl], [data-act="eat"], [data-act="pause"], [data-act="resume"], [data-act="retry"]');
    for (var i = 0; i < list.length; i++) {
      var el = list[i], k = KH[el.getAttribute('data-ctl') || el.getAttribute('data-act')];
      if (k && !el.hasAttribute('data-kh')) el.setAttribute('data-kh', k);
    }
    var opts = ui.rootEl.querySelectorAll('.qopt, .qtile, .qpair, [data-act="fc-ans"]');
    for (var j = 0, n = 0, host = null; j < opts.length; j++) {
      var o = opts[j], hs = o.closest ? o.closest('.qopts, .qtiles, .qpairs, .fc-btns') : null;
      if (hs !== host) { host = hs; n = 0; }
      n++;
      if (n <= 9 && !o.hasAttribute('data-kh')) o.setAttribute('data-kh', String(n));
    }
  }
  if (HAS_DOM && root.addEventListener) root.addEventListener('keydown', kbKey, true);

  RB.ui = {
    init: init,
    show: show,
    update: update,
    showQuiz: showQuiz,
    showCrash: showCrash,
    toast: toast,
    modal: modal,
    fatal: fatal,
    hideQuiz: hideQuiz,
    // v2 extras
    showRobbed: function (d) { pendingRobbed = { data: d || {}, t: ui.clock }; showRobbed(pendingRobbed.data); },
    officina: officinaPrompt
  };
})();
