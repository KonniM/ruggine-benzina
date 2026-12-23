/* casino.js — RB.casino (internal name): "Gioca al Nativos", the games table in the bright café, opened from its menu.
   PLAY MONEY ONLY: the stakes are the game's own scrap (⚙). Nothing can be bought or paid out.
   Language practice in settings.learn (it / de / es) everywhere:
     roulette  "La ruota del caffè": 38 equal fields (0–36 + the green jackfruit): every bet costs exactly 2/38 = 5.26 %
     slot      "Tre Jackfruit": three independent reels, 1000 equally likely results, returns 948/1000 → 5.2 %
     seven     "Sette e mezzo" against a regular, one 40-card deck: 3.99 % with perfect play (exact enumeration)
     card      one free scratch card per day for a right answer (no stake, also for players in debt)
   Some wins are partly paid in café things of a fixed value (coffee = 1 stew portion = 45 ⚙, jackfruit = 15 ⚙): the
   scrap part shrinks by exactly that value, so the odds and the caps stay the same.
   Hard limits (they keep the game's balance safe): no stake while in debt, stake 5..min(200, 10 % of the scrap),
   net winnings ≤ 300 per ride (the stake is limited so a payout is never cut), every result is decided and SAVED
   before its animation starts. No autoplay, no "almost won", no streaks, no reminders.
   save.casino = {plays, won, lost, netSinceRide, rides, hand, card}
     hand = an open round of sette e mezzo | null, card = {day: 'YYYY-MM-DD', prize: index} | null */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var RB = root.RB = root.RB || {};
  var HAS_DOM = typeof document !== 'undefined' && !!document.createElement;
  var MIN_STAKE = 5, MAX_STAKE = 200, STAKE_SHARE = 0.10, RIDE_CAP = 300;

  // ------------------------------------------------------------------ helpers
  function L3(it, de, es) { return { it: it, de: de, es: es }; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function int0(v) { return Math.max(0, Math.floor(num(v, 0))); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function settings() { return (RB.save && RB.save.settings) || {}; }
  function lang() { var l = settings().learn; return (l === 'de' || l === 'es') ? l : 'it'; }
  function T(o) {
    if (o == null) return { main: '', help: '', l: 'it' };
    if (typeof o !== 'object') return { main: String(o), help: '', l: 'it' };
    var l = lang();
    return { main: o[l] || o.it, help: l === 'de' ? o.it : o.de, l: l };
  }
  function M(o) { return T(o).main; }
  function helpShown() { return settings().german !== 'hide'; }
  function pair(o, tag) {
    var p = T(o), t = tag || 'b';
    return '<' + t + '>' + esc(p.main) + '</' + t + '>' + (p.help && p.help !== p.main && helpShown() ? '<span class="cs-help">' + esc(p.help) + '</span>' : '');
  }
  function map3(f) { return L3(f('it'), f('de'), f('es')); }
  function log(e) { if (root.console && root.console.error) root.console.error(e); }
  var SFX_ALT = { chip: 'click', cardflip: 'click', reel: 'click', reelstop: 'clank', roulette: 'click', win: 'correct', bigwin: 'correct', lose: '' };
  function sfx(n) {
    try {
      var a = RB.audio; if (!a || !a.sfx) return;
      if (SFX_ALT[n] != null && (!a.sfxNames || a.sfxNames().indexOf(n) < 0)) n = SFX_ALT[n];
      if (n) a.sfx(n);
    } catch (e) { }
  }
  function say(o) {
    try { if (settings().tts !== false && RB.italian && RB.italian.speak) RB.italian.speak(M(o), 0.95, { lang: lang(), prio: 1 }); } catch (e) { }
  }

  // ------------------------------------------------------------------ fair random numbers (uniform, no modulo bias)
  var rngFn = null;                                       // tests may inject f() → [0,1)
  function rnd(n) {
    if (rngFn) return Math.min(n - 1, Math.floor(rngFn() * n));
    var c = root.crypto;
    if (c && c.getRandomValues && typeof Uint32Array !== 'undefined') {
      var a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
      do { c.getRandomValues(a); } while (a[0] >= lim);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }

  // ------------------------------------------------------------------ save + limits
  function cs() {
    var s = RB.save = RB.save || {}, c = s.casino;
    if (!c || typeof c !== 'object' || Array.isArray(c)) c = s.casino = {};
    c.plays = int0(c.plays); c.won = int0(c.won); c.lost = int0(c.lost); c.rides = int0(c.rides);
    c.netSinceRide = Math.min(RIDE_CAP, Math.round(num(c.netSinceRide, 0)));
    if (!validHand(c.hand)) c.hand = null;
    if (!c.card || typeof c.card !== 'object' || !/^\d{4}-\d\d-\d\d$/.test(c.card.day) || !CARD[c.card.prize]) c.card = null;
    return c;
  }
  function scrap() { return Math.floor(num(RB.save && RB.save.scrap, 0)); }
  function persist() { try { if (RB.store && RB.store.save) RB.store.save(); } catch (e) { log(e); } }
  // what may be staked on a bet that can win `net` times the stake: {ok, min, max, reason 'debt'|'poor'|'closed'|'room'|null}
  function limits(net) {
    var c = cs(), s = scrap(), room = RIDE_CAP - c.netSinceRide;
    net = Math.max(1, num(net, 1));
    if (s <= 0) return { ok: false, min: MIN_STAKE, max: 0, reason: 'debt', room: room };
    if (s < MIN_STAKE) return { ok: false, min: MIN_STAKE, max: 0, reason: 'poor', room: room };
    if (room < MIN_STAKE) return { ok: false, min: MIN_STAKE, max: 0, reason: 'closed', room: room };
    var max = Math.min(MAX_STAKE, Math.max(MIN_STAKE, Math.floor(s * STAKE_SHARE)), Math.floor(room / net));
    if (max < MIN_STAKE) return { ok: false, min: MIN_STAKE, max: 0, reason: 'room', room: room };
    return { ok: true, min: MIN_STAKE, max: max, reason: null, room: room };
  }
  function stakeOk(bet, net) { var l = limits(net); return l.ok && bet === Math.floor(bet) && bet >= l.min && bet <= l.max; }
  // ---- café things inside a win: fixed values, taken off the scrap part, so every odds figure stays exact
  var VAL = { stew: 45, jackfruit: 15 }, MAX_FRUIT = 9;
  function inv() { var s = RB.save, i = s.inventory; if (!i || typeof i !== 'object') i = s.inventory = {}; i.stew = int0(i.stew); i.jackfruit = int0(i.jackfruit); return i; }
  function space(id) {
    var i = inv(), max = 5;
    if (id === 'jackfruit') return Math.max(0, MAX_FRUIT - i.jackfruit);
    try { if (RB.game && RB.game.maxStew) max = num(RB.game.maxStew(), 5); } catch (e) { }
    return Math.max(0, max - i.stew);
  }
  // want: 'cup' (a coffee, or a jackfruit if the win is too small) or a number of jackfruit → {stew, jackfruit, value} | null
  function goodsFor(want, net) {
    var g = { stew: 0, jackfruit: 0, value: 0 };
    if (!want || net <= 0) return null;
    if (want === 'cup' && net >= VAL.stew && space('stew') > 0) g.stew = 1;
    else g.jackfruit = Math.min(want === 'cup' ? 1 : want, space('jackfruit'), Math.floor(net / VAL.jackfruit));
    g.value = g.stew * VAL.stew + g.jackfruit * VAL.jackfruit;
    return g.value ? g : null;
  }
  function give(g) { if (!g) return; var i = inv(); i.stew += g.stew; i.jackfruit += g.jackfruit; }
  // books a finished round and SAVES it (called before any animation). `paid` = already taken from the scrap (open hand)
  function book(game, bet, net, paid, want) {
    var c = cs(), d = net + (paid ? bet : 0), g = goodsFor(want, net);
    RB.save.scrap = scrap() + d - (g ? g.value : 0); give(g);
    c.netSinceRide += d; c.plays++;                        // the café things count with their full value
    if (net > 0) c.won += net; else c.lost -= net;
    persist();
    try { if (RB.bus && RB.bus.emit) RB.bus.emit('casino', { game: game, bet: bet, win: bet + net, net: net, goods: g }); } catch (e) { log(e); }
    return g;
  }
  function rideDone() {
    var c = cs();
    c.netSinceRide = c.hand ? -c.hand.bet : 0;             // a stake lying on the table still counts
    c.rides++; persist();
  }

  // ------------------------------------------------------------------ number words 0..36
  var IT_N = 'zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove venti ventuno ventidue ventitré ventiquattro venticinque ventisei ventisette ventotto ventinove trenta trentuno trentadue trentatré trentaquattro trentacinque trentasei'.split(' ');
  var DE_N = 'null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn zwanzig einundzwanzig zweiundzwanzig dreiundzwanzig vierundzwanzig fünfundzwanzig sechsundzwanzig siebenundzwanzig achtundzwanzig neunundzwanzig dreißig einunddreißig zweiunddreißig dreiunddreißig vierunddreißig fünfunddreißig sechsunddreißig'.split(' ');
  var ES_N = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve treinta treinta_y_uno treinta_y_dos treinta_y_tres treinta_y_cuatro treinta_y_cinco treinta_y_seis'.split(' ').map(function (w) { return w.replace(/_/g, ' '); });
  function word(n) { return L3(IT_N[n], DE_N[n], ES_N[n]); }

  // ------------------------------------------------------------------ 1 THE COFFEE WHEEL
  var BANK = 37;                                          // the green jackfruit field: always the café's
  var WHEEL = [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, BANK, 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2];
  var REDS = {}; [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36].forEach(function (n) { REDS[n] = 1; });
  function colorOf(n) { return n === 0 || n === BANK ? 'green' : (REDS[n] ? 'red' : 'black'); }
  var COLOR = { red: L3('rosso', 'rot', 'rojo'), black: L3('marrone', 'braun', 'marrón'), green: L3('verde', 'grün', 'verde') };
  var EVEN = L3('pari', 'gerade', 'par'), ODD = L3('dispari', 'ungerade', 'impar');
  var CUPS = { 4: 1, 11: 1, 17: 1, 22: 1, 27: 1, 36: 1 };   // fields with a cup: part of a win there is a coffee (or a jackfruit)
  function between(a, b) { return function (n) { return n >= a && n <= b; }; }
  var BETS = {
    red: { net: 1, t: COLOR.red, hit: function (n) { return colorOf(n) === 'red'; } },
    black: { net: 1, t: COLOR.black, hit: function (n) { return colorOf(n) === 'black'; } },
    even: { net: 1, t: EVEN, hit: function (n) { return n > 0 && n < BANK && n % 2 === 0; } },
    odd: { net: 1, t: ODD, hit: function (n) { return n > 0 && n < BANK && n % 2 === 1; } },
    low: { net: 1, t: L3('basso', 'niedrig', 'bajo'), s: '1–18', hit: between(1, 18) },
    high: { net: 1, t: L3('alto', 'hoch', 'alto'), s: '19–36', hit: between(19, 36) },
    d1: { net: 2, t: L3('prima dozzina', 'erstes Dutzend', 'primera docena'), s: '1–12', hit: between(1, 12) },
    d2: { net: 2, t: L3('seconda dozzina', 'zweites Dutzend', 'segunda docena'), s: '13–24', hit: between(13, 24) },
    d3: { net: 2, t: L3('terza dozzina', 'drittes Dutzend', 'tercera docena'), s: '25–36', hit: between(25, 36) }
  };
  for (var bn = 0; bn <= 36; bn++) (function (k) { BETS['n' + k] = { net: 35, t: word(k), n: k, hit: function (n) { return n === k; } }; })(bn);
  function rouletteEdge(id) { var b = BETS[id], e = 0; for (var i = 0; i < 38; i++) e += b.hit(i) ? b.net : -1; return -e / 38; }
  function playRoulette(id, bet) {
    var b = BETS[id]; if (!b || !stakeOk(bet, b.net)) return null;
    var slot = rnd(38), n = WHEEL[slot], win = b.hit(n), net = win ? bet * b.net : -bet;
    var g = book('roulette', bet, net, false, CUPS[n] ? 'cup' : 0);
    return { game: 'roulette', goods: g, id: id, bet: bet, slot: slot, n: n, win: win, net: net };
  }
  function callOf(n) {
    if (n === BANK) return L3('jackfruit, verde: vince il bar', 'Jackfruit, grün: Das Café gewinnt', 'jackfruit, verde: gana la cafetería');
    if (n === 0) return L3('zero, verde', 'null, grün', 'cero, verde');
    return map3(function (l) { return word(n)[l] + ', ' + COLOR[colorOf(n)][l] + ', ' + (n % 2 ? ODD : EVEN)[l]; });
  }

  // ------------------------------------------------------------------ 2 SLOT "Tre Jackfruit"
  var SYM = [
    { id: 'jackfruit', w: 1, three: 25, t: L3('il jackfruit', 'die Jackfruit', 'el jackfruit') },
    { id: 'fico', w: 1, three: 20, t: L3('il fico d\'India', 'die Kaktusfeige', 'el higo chumbo') },
    { id: 'uva', w: 2, three: 15, t: L3('l\'uva', 'die Weintraube', 'la uva') },
    { id: 'arancia', w: 3, three: 5, t: L3('l\'arancia', 'die Orange', 'la naranja') },
    { id: 'limone', w: 3, three: 4, t: L3('il limone', 'die Zitrone', 'el limón') }
  ];
  var TWO = { 0: 6, 4: 2 };                                // exactly two jackfruit ×6, exactly two lemons ×2 (total returned, stake included)
  var REEL = []; SYM.forEach(function (s, i) { for (var k = 0; k < s.w; k++) REEL.push(i); });
  var SLOT_NET = 24;
  function slotPay(a, b, c) {
    if (a === b && b === c) return SYM[a].three;
    for (var k in TWO) if (((a === +k) + (b === +k) + (c === +k)) === 2) return TWO[k];
    return 0;
  }
  function slotEdge() { var r = 0; REEL.forEach(function (a) { REEL.forEach(function (b) { REEL.forEach(function (c) { r += slotPay(a, b, c); }); }); }); return 1 - r / 1000; }
  function playSlot(bet) {
    if (!stakeOk(bet, SLOT_NET)) return null;
    var r = [REEL[rnd(10)], REEL[rnd(10)], REEL[rnd(10)]], pay = slotPay(r[0], r[1], r[2]), net = bet * pay - bet;
    var j = r.filter(function (x) { return x === 0; }).length;
    var g = book('slot', bet, net, false, j === 3 ? 3 : (j === 2 ? 1 : (r[0] === 1 && pay ? 'cup' : 0)));
    return { game: 'slot', goods: g, bet: bet, reels: r, pay: pay, win: pay > 0, net: net };
  }

  // ------------------------------------------------------------------ 3 SETTE E MEZZO (cards 0..39 = suit*10 + rank 0..9)
  var SUIT = [L3('denari', 'Münzen', 'oros'), L3('coppe', 'Kelche', 'copas'), L3('spade', 'Schwerter', 'espadas'), L3('bastoni', 'Stäbe', 'bastos')];
  var RANK = [L3('l\'asso', 'das Ass', 'el as')];
  [2, 3, 4, 5, 6, 7].forEach(function (n) { RANK.push(L3('il ' + IT_N[n], 'die ' + DE_N[n].charAt(0).toUpperCase() + DE_N[n].slice(1), 'el ' + ES_N[n])); });
  RANK.push(L3('il fante', 'der Bube', 'la sota'), L3('il cavallo', 'der Reiter', 'el caballo'), L3('il re', 'der König', 'el rey'));
  function cardName(c) { var r = RANK[c % 10], s = SUIT[Math.floor(c / 10)]; return L3(r.it + ' di ' + s.it, r.de + ' der ' + s.de, r.es + ' de ' + s.es); }
  function half(c) { var r = c % 10; return r < 7 ? 2 * (r + 1) : 1; }                   // value × 2
  function total(a) { return a.reduce(function (t, c) { return t + half(c); }, 0); }
  function halfText(h) { return (h > 1 ? Math.floor(h / 2) : (h ? '' : '0')) + (h % 2 ? '½' : ''); }
  function halfWord(h) {
    var n = Math.floor(h / 2);
    if (!(h % 2)) return word(n);
    if (!n) return L3('mezzo', 'einhalb', 'medio');
    return L3(IT_N[n] + ' e mezzo', (n === 1 ? 'ein' : DE_N[n]) + 'einhalb', ES_N[n] + ' y medio');
  }
  var REG = [L3('la barista', 'die Barista', 'la barista'), L3('Nonna', 'Nonna', 'Nonna'), L3('Ġużè', 'Ġużè', 'Ġużè')];   // the regulars: all play by the same rule
  function who(h) { return int0(h && h.who) % REG.length; }
  var SEVEN_NET = 2, DEALER_STANDS = 10;                   // 5 points
  function validHand(h) {
    if (!h || typeof h !== 'object' || !(h.bet >= MIN_STAKE && h.bet <= MAX_STAKE) || h.bet !== Math.floor(h.bet) || !Array.isArray(h.deck) || h.deck.length !== 40) return false;
    var seen = {}; for (var i = 0; i < 40; i++) { var c = h.deck[i]; if (c !== Math.floor(c) || c < 0 || c > 39 || seen[c]) return false; seen[c] = 1; }
    return h.n === Math.floor(h.n) && h.n >= 1 && h.n <= 14 && total(playerCards(h)) < 15;
  }
  // deck order: card 0 → player, card 1 → bank (face down), 2.. → player's draws, then the bank's
  function playerCards(h) { return [h.deck[0]].concat(h.deck.slice(2, 1 + h.n)); }
  function settleSeven(deck, n) {                          // pure: the bank plays, net result per 1 ⚙ of stake
    var p = [deck[0]].concat(deck.slice(2, 1 + n)), pt = total(p), d = [deck[1]], k = 1 + n;
    if (pt > 15) return { p: p, d: d, pt: pt, dt: total(d), net: -1, bust: true };
    while (total(d) < DEALER_STANDS) d.push(deck[k++]);
    var dt = total(d), pn = pt === 15 && p.length === 2, dn = dt === 15 && d.length === 2, net;
    if (pn && !dn) net = 2;
    else if (dt > 15) net = 1;
    else if (dn && !pn) net = -1;
    else net = pt > dt ? 1 : (pt < dt ? -1 : 0);
    return { p: p, d: d, pt: pt, dt: dt, net: net, natural: pn };
  }
  function shuffled() { var a = [], i, j, t; for (i = 0; i < 40; i++) a.push(i); for (i = 39; i > 0; i--) { j = rnd(i + 1); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function endSeven(c) {
    var h = c.hand, r = settleSeven(h.deck, h.n);
    c.hand = null;
    r.goods = book('seven', h.bet, h.bet * r.net, true, r.net === 2 ? 'cup' : 0);
    r.game = 'seven'; r.who = who(h); r.bet = h.bet; r.unit = r.net; r.net = h.bet * r.net; r.win = r.net > 0; r.over = true;
    return r;
  }
  function sevenView(c) { var p = playerCards(c.hand); return { game: 'seven', over: false, who: who(c.hand), bet: c.hand.bet, p: p, pt: total(p) }; }
  function sevenDeal(bet) {
    var c = cs(); if (c.hand) return sevenView(c);
    if (!stakeOk(bet, SEVEN_NET)) return null;
    c.hand = { bet: bet, deck: shuffled(), n: 1, who: c.plays % REG.length };
    RB.save.scrap = scrap() - bet; c.netSinceRide -= bet; persist();                     // stake on the table, saved at once
    return sevenView(c);
  }
  function sevenHit() { var c = cs(); if (!c.hand) return null; c.hand.n++; if (total(playerCards(c.hand)) >= 15) return endSeven(c); persist(); return sevenView(c); }
  function sevenStand() { var c = cs(); return c.hand ? endSeven(c) : null; }

  // ------------------------------------------------------------------ language practice (never touches the scrap)
  var FRUIT = SYM.map(function (s) { return s.t; }).concat([L3('la mela', 'der Apfel', 'la manzana'), L3('la pera', 'die Birne', 'la pera'), L3('la pesca', 'der Pfirsich', 'el melocotón'),
    L3('la fragola', 'die Erdbeere', 'la fresa'), L3('la ciliegia', 'die Kirsche', 'la cereza'), L3('l\'anguria', 'die Wassermelone', 'la sandía'), L3('il fico', 'die Feige', 'el higo')]);
  function mix(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick3(right, pool) { var o = [right], g = 0; while (o.length < 3 && g++ < 200) { var x = pool[Math.floor(Math.random() * pool.length)]; if (o.indexOf(x) < 0) o.push(x); } return mix(o); }
  function practice(game) {
    var r, o, i;
    if (game === 'roulette') {
      r = 1 + Math.floor(Math.random() * 36);
      var near = [r % 10 * 10 + Math.floor(r / 10), r + 10, r - 10, r + 1, r - 1, r + 20, r - 20, 13, 30, 6, 16].filter(function (n) { return n > 0 && n <= 36 && n !== r; });
      return { q: L3('Che numero è?', 'Welche Zahl ist das?', '¿Qué número es?'), show: M(word(r)), sayO: word(r), opts: (o = pick3(r, near)).map(String), right: o.indexOf(r), rev: word(r) };
    }
    if (game === 'slot') {
      r = FRUIT[Math.floor(Math.random() * FRUIT.length)]; o = pick3(r, FRUIT);
      return { q: L3('Come si dice?', 'Wie sagt man das?', '¿Cómo se dice?'), show: T(r).help, sayO: null, opts: o.map(M), right: o.indexOf(r), rev: r };
    }
    if (Math.random() < 0.5) {
      r = 1 + Math.floor(Math.random() * 15); i = []; for (var h = 1; h <= 15; h++) if (Math.abs(h - r) < 5) i.push(h);
      o = pick3(r, i);
      return { q: L3('Quanti punti sono?', 'Wie viele Punkte sind das?', '¿Cuántos puntos son?'), show: halfText(r), sayO: null, opts: o.map(function (x) { return M(halfWord(x)); }), right: o.indexOf(r), rev: halfWord(r) };
    }
    r = Math.floor(Math.random() * 40); var all = []; for (i = 0; i < 40; i++) if (i % 10 === r % 10 || Math.floor(i / 10) === Math.floor(r / 10)) all.push(i);
    o = pick3(r, all);
    return { q: L3('Che carta è?', 'Welche Karte ist das?', '¿Qué carta es?'), show: T(cardName(r)).help, sayO: null, card: r, opts: o.map(function (c) { return M(cardName(c)); }), right: o.indexOf(r), rev: cardName(r) };
  }

  // ------------------------------------------------------------------ 4 THE FREE CARD OF THE DAY (no stake, no blanks)
  var CARD = [{ w: 40, scrap: 10 }, { w: 25, scrap: 20 }, { w: 20, jackfruit: 1 }, { w: 12, stew: 1 }, { w: 3, scrap: 50 }];
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function cardFree() { var c = cs(); return !c.card || c.card.day < today(); }          // turning the clock back gives nothing
  // called after a right answer: decides the prize, books and SAVES it, then the card is scratched
  function cardDraw() {
    if (!cardFree()) return null;
    var c = cs(), r = rnd(100), i = 0;
    while (r >= CARD[i].w) { r -= CARD[i].w; i++; }
    var p = CARD[i], g = { stew: 0, jackfruit: 0, value: 0 }, sc = p.scrap || 0;
    ['stew', 'jackfruit'].forEach(function (k) { if (p[k]) { if (space(k) > 0) { g[k] = 1; g.value = VAL[k]; } else sc = VAL[k]; } });   // no room → its value
    c.card = { day: today(), prize: i };
    RB.save.scrap = scrap() + sc; give(g); persist();
    try { if (RB.bus && RB.bus.emit) RB.bus.emit('casino', { game: 'card', bet: 0, win: sc + g.value, net: sc + g.value, goods: g.value ? g : null }); } catch (e) { log(e); }
    return { game: 'card', bet: 0, net: sc + g.value, goods: g.value ? g : null, prize: i };
  }

  // ------------------------------------------------------------------ texts
  var TX = {
    title: L3('Gioca al Nativos', 'Spiel im Nativos', 'Juega en el Nativos'),
    play: L3('Solo per gioco: qui punti i rottami del gioco. Non si usano mai soldi veri.', 'Nur zum Spaß: Hier setzt du Schrott aus dem Spiel. Echtes Geld gibt es hier nie.', 'Solo por diversión: aquí apuestas chatarra del juego. Nunca se usa dinero real.'),
    long: L3('Alla lunga vince sempre il bar.', 'Auf Dauer gewinnt immer das Café.', 'A la larga siempre gana la cafetería.'),
    roulette: L3('La ruota del caffè', 'Das Kaffeerad', 'La rueda del café'), slot: L3('Tre Jackfruit', 'Drei Jackfruits', 'Tres Jackfruits'), seven: L3('Sette e mezzo', 'Siebeneinhalb', 'Siete y medio'),
    rouletteS: L3('Numeri e colori', 'Zahlen und Farben', 'Números y colores'), slotS: L3('Frutta sui rulli', 'Obst auf den Walzen', 'Fruta en los rodillos'), sevenS: L3('Le carte con i clienti del bar', 'Karten mit den Stammgästen', 'Cartas con los clientes del bar'),
    odds: L3('Regole e probabilità', 'Regeln und Chancen', 'Reglas y probabilidades'), leave: L3('Esci', 'Rausgehen', 'Salir'), back: L3('Indietro', 'Zurück', 'Atrás'),
    stake: L3('Puntata', 'Einsatz', 'Apuesta'), choose: L3('Su che cosa punti?', 'Worauf setzt du?', '¿A qué apuestas?'), number: L3('un numero', 'eine Zahl', 'un número'),
    spin: L3('Gira la ruota!', 'Dreh das Rad!', '¡Gira la rueda!'), pull: L3('Tira la leva!', 'Zieh den Hebel!', '¡Tira de la palanca!'), deal: L3('Dammi una carta!', 'Gib mir eine Karte!', '¡Dame una carta!'),
    hit: L3('Carta!', 'Karte!', '¡Carta!'), stand: L3('Sto bene così', 'Ich bleibe', 'Me planto'), again: L3('Un\'altra partita', 'Noch eine Runde', 'Otra partida'),
    over: L3('troppo!', 'zu viel!', '¡demasiado!'), you: L3('Tu', 'Du', 'Tú'), skip: L3('Salta', 'Überspringen', 'Saltar'),
    push: L3('Pari: la puntata torna a te.', 'Unentschieden: Der Einsatz kommt zurück.', 'Empate: recuperas la apuesta.'),
    right: L3('Giusto!', 'Richtig!', '¡Correcto!'), wrong: L3('No, è:', 'Nein, richtig ist:', 'No, es:'), exercise: L3('Esercizio', 'Übung', 'Ejercicio'),
    debt: L3('Hai dei debiti: chi ha debiti non può puntare.', 'Du hast Schulden: Wer Schulden hat, darf nicht setzen.', 'Tienes deudas: quien tiene deudas no puede apostar.'),
    poor: L3('Ti servono almeno 5 rottami.', 'Du brauchst mindestens 5 Schrott.', 'Necesitas al menos 5 de chatarra.'),
    closed: L3('Per ora basta: fai prima un giro!', 'Genug für jetzt: Fahr zuerst eine Runde!', 'Por ahora basta: ¡da primero una vuelta!'),
    room: L3('Questa vincita è troppo alta per oggi. Scegli un\'altra puntata.', 'Dieser Gewinn ist gerade zu hoch. Wähle eine andere Wette.', 'Este premio es demasiado alto ahora. Elige otra apuesta.'),
    card: L3('La cartolina da grattare', 'Die Rubbelkarte', 'La tarjeta para rascar'), cardS: L3('Gratis, una al giorno', 'Gratis, eine am Tag', 'Gratis, una al día'),
    cardAsk: L3('Rispondi bene e la cartolina è tua!', 'Antworte richtig und die Karte gehört dir!', '¡Responde bien y la tarjeta es tuya!'), other: L3('Un\'altra domanda', 'Eine andere Frage', 'Otra pregunta'),
    scratch: L3('Gratta la cartolina!', 'Rubbel die Karte frei!', '¡Rasca la tarjeta!'), uncover: L3('Scopri tutto', 'Alles aufdecken', 'Descubrir todo'),
    cardDone: L3('La cartolina di oggi è già grattata. Domani ce n\'è un\'altra.', 'Die Karte von heute ist schon gerubbelt. Morgen gibt es eine neue.', 'La tarjeta de hoy ya está rascada. Mañana hay otra.'),
    cupHint: L3('Vinci su un numero con la tazza? Una parte del premio è un caffè.', 'Gewinnst du auf einer Zahl mit Tasse? Dann ist ein Teil des Preises ein Kaffee.', '¿Ganas en un número con taza? Una parte del premio es un café.'),
    since: L3('Dall\'ultimo giro', 'Seit der letzten Fahrt', 'Desde la última carrera')
  };
  function join(a, and) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + and + a[a.length - 1]; }
  function winText(r) {
    var g = r.goods, n = r.net - (g ? g.value : 0), f = g ? g.jackfruit : 0;
    if (r.net < 0) return L3('Hai perso ' + -n + ' rottami.', 'Du verlierst ' + -n + ' Schrott.', 'Has perdido ' + -n + ' de chatarra.');
    function list(sc, cof, one, and) { return join((n > 0 ? [n + ' ' + sc] : []).concat(g && g.stew ? [cof] : [], f ? [f > 1 ? f + ' ' + one[1] : one[0]] : []), and); }
    return L3('Hai vinto ' + list('rottami', 'un caffè', ['un jackfruit', 'jackfruit'], ' e ') + '!', 'Du gewinnst ' + list('Schrott', 'einen Kaffee', ['eine Jackfruit', 'Jackfruits'], ' und ') + '!', '¡Has ganado ' + list('de chatarra', 'un café', ['un jackfruit', 'jackfruits'], ' y ') + '!');
  }

  // ------------------------------------------------------------------ UI state
  var ui = { el: null, cv: null, ctx: null, open: false, view: 'lobby', sheet: false, stake: 10, bet: 'red', grid: false, res: null, hand: null, anim: null, shown: 0, q: null, picked: null, t: 0, last: 0, raf: 0, focus: null, bg: null, side: false, ang: 0, reels: [0, 2, 4], card: null, tf: null };
  function reduced() { try { return !!settings().reducedMotion || !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function build() {
    if (ui.el || !HAS_DOM || !document.body) return ui.el;
    var el = document.createElement('div');
    el.id = 'cs-layer'; el.className = 'cs-layer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Nativos');
    el.innerHTML = '<canvas class="cs-cv"></canvas><div class="cs-head"></div><div class="cs-body"><div class="cs-stage"></div><div class="cs-panel"></div></div><div class="cs-sheet"></div><div class="cs-live" aria-live="polite"></div>';
    document.body.appendChild(el);
    ui.el = el; ui.cv = el.querySelector('.cs-cv'); ui.ctx = ui.cv && ui.cv.getContext ? ui.cv.getContext('2d') : null;
    el.addEventListener('click', function (e) {
      if (e.stopPropagation) e.stopPropagation();
      var a = e.target && e.target.closest ? e.target.closest('[data-cs]') : null;
      if (a && !a.disabled) { act(a.getAttribute('data-cs'), a.getAttribute('data-v')); return; }
      if (ui.anim && e.target && e.target.closest && e.target.closest('.cs-stage')) endAnim();
    });
    var down = false;
    el.addEventListener('pointerdown', function (e) { down = true; scratchAt(e); });
    el.addEventListener('pointermove', function (e) { if (down) scratchAt(e); });
    el.addEventListener('pointerup', function () { down = false; }); el.addEventListener('pointercancel', function () { down = false; });
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(function (t) { el.addEventListener(t, function (e) { if (e.stopPropagation) e.stopPropagation(); }); });
    return el;
  }
  function open() {
    if (!build()) return false;
    ui.focus = document.activeElement || null;
    ui.open = true; ui.view = 'lobby'; ui.sheet = false; ui.anim = null; ui.res = null; ui.q = null; ui.hand = null; ui.card = null; ui.shown = scrap(); ui.last = 0;
    if (cs().hand) { ui.view = 'seven'; ui.hand = sevenView(cs()); }                      // an open hand is played on
    keyGuard(true); skins();
    ui.el.classList.add('on'); sfx('click'); render(); focusFirst(); loop();
    return true;
  }
  function close() {
    if (!ui.open) return;
    ui.open = false; ui.anim = null; ui.card = null; keyGuard(false);
    if (ui.el) { ui.el.classList.remove('on'); }
    if (ui.raf && root.cancelAnimationFrame) root.cancelAnimationFrame(ui.raf);
    ui.raf = 0; SP = {}; ui.bg = ui.bgOld = null;             // the pictures are painted again next time
    try { if (RB.italian && RB.italian.stopSpeak) RB.italian.stopSpeak(); } catch (e) { }
    try { if (RB.bus && RB.bus.emit) RB.bus.emit('casinoClose', {}); } catch (e) { }
    try { if (ui.focus && ui.focus.focus) ui.focus.focus(); } catch (e) { }
  }
  // ui.js may have put its own capture listener on window before this file was loaded. It leaves every key alone while a
  // story scene plays (RB.story.playing, asked by nobody else), so this layer reports itself there while it is open.
  var guard = null;
  function keyGuard(on) {
    var S = RB.story;
    if (on && S && !guard) {
      var own = Object.prototype.hasOwnProperty.call(S, 'playing'), old = S.playing;
      guard = { S: S, own: own, old: old, fn: function () { return ui.open ? 'nativos' : (typeof old === 'function' ? old.apply(S, arguments) : null); } };
      S.playing = guard.fn;
    } else if (!on && guard) {
      if (guard.S.playing === guard.fn) { if (guard.own) guard.S.playing = guard.old; else delete guard.S.playing; }
      guard = null;
    }
  }
  function focusFirst() { try { var b = ui.el.querySelector('.cs-panel .btn:not([disabled])'); if (b && b.focus) b.focus({ preventScroll: true }); } catch (e) { } }

  // ---- html
  function btn(a, label, cls, extra, v) { return '<button class="btn ' + (cls || 'btn-metal') + ' cs-btn" data-cs="' + a + '"' + (v != null ? ' data-v="' + v + '"' : '') + (extra || '') + '>' + pair(label, 'span') + '</button>'; }
  function netOf() { return ui.view === 'roulette' ? BETS[ui.bet].net : (ui.view === 'slot' ? SLOT_NET : SEVEN_NET); }
  function stakes(max) { var a = [5, 10, 20, 50, 100, 200].filter(function (v) { return v < max; }); a.push(max); return a; }
  function stakeHTML(l) {
    if (!l.ok) return '<div class="cs-no">' + pair(TX[l.reason], 'b') + '</div>';
    if (ui.stake > l.max) ui.stake = l.max; if (ui.stake < l.min) ui.stake = l.min;
    return '<div class="cs-stake"><span>' + pair(TX.stake, 'b') + '</span><button class="btn btn-metal cs-step" data-cs="step" data-v="-1" aria-label="−"' + (ui.stake <= l.min ? ' disabled' : '') + '>−</button><b class="cs-amt">⚙ ' + ui.stake + '</b>' +
      '<button class="btn btn-metal cs-step" data-cs="step" data-v="1" aria-label="+"' + (ui.stake >= l.max ? ' disabled' : '') + '>+</button><small>max ' + l.max + '</small></div>';
  }
  function betBtn(id) {
    var b = BETS[id];
    return '<button class="cs-bet ' + id + (ui.bet === id ? ' on' : '') + '" data-cs="bet" data-v="' + id + '" aria-pressed="' + (ui.bet === id) + '">' + pair(b.t, 'b') + '<small>' + (b.s ? b.s + ' · ' : '') + b.net + ':1</small></button>';
  }
  function over(h) { return h > 15 ? '<em class="cs-over">' + esc(M(TX.over)) + '</em>' : ''; }
  function resultHTML() {
    var r = ui.res, h = '';
    if (r.game === 'roulette') h = '<div class="cs-call">' + pair(callOf(r.n), 'b') + '</div>';
    if (r.game === 'slot') h = '<div class="cs-call">' + r.reels.map(function (s) { return '<span class="cs-w">' + pair(SYM[s].t, 'b') + '</span>'; }).join('') + '</div>';
    if (r.game === 'seven') h = '<div class="cs-call"><span class="cs-w"><small>' + esc(M(TX.you)) + '</small>' + pair(halfWord(r.pt), 'b') + over(r.pt) + '</span><span class="cs-w"><small>' + esc(M(REG[r.who])) + '</small>' + (r.bust ? '<b>–</b>' : pair(halfWord(r.dt), 'b') + over(r.dt)) + '</span></div>';
    return h + '<div class="cs-res ' + (r.net > 0 ? 'win' : (r.net < 0 ? 'lose' : 'push')) + '">' + pair(r.net === 0 ? TX.push : winText(r), 'b') + '</div>';
  }
  function practiceHTML(title) {
    var q = ui.q; if (!q) return '';
    return '<div class="cs-q"><small>' + esc(M(title || TX.exercise)) + ' · ' + esc(M(q.q)) + '</small><b>' + esc(q.show) + '</b><div class="cs-opts">' + q.opts.map(function (o, i) {
      return '<button class="btn btn-metal cs-opt' + (ui.picked == null ? '' : (i === q.right ? ' right' : (i === ui.picked ? ' wrong' : ''))) + '" data-cs="ans" data-v="' + i + '"' + (ui.picked != null ? ' disabled' : '') + '>' + esc(o) + '</button>';
    }).join('') + '</div>' + (ui.picked != null ? '<p>' + (ui.picked === q.right ? '✓ ' + esc(M(TX.right)) : '✗ ' + esc(M(TX.wrong))) + ' ' + pair(q.rev, 'b') + '</p>' : '') + '</div>';
  }
  function render() {
    if (!ui.el) return;
    var g = ui.view, c = cs(), h = '', l, keep = null, pan = ui.el.querySelector('.cs-panel');
    try { var ae = document.activeElement; if (ae && ae.getAttribute && pan.contains && pan.contains(ae)) keep = [ae.getAttribute('data-cs'), ae.getAttribute('data-v')]; } catch (e) { }
    ui.el.className = 'cs-layer' + (ui.open ? ' on' : '') + ' v-' + g + (ui.sheet ? ' sheet' : '');
    ui.el.querySelector('.cs-head').innerHTML = '<button class="btn btn-sm btn-metal cs-ib" data-cs="' + (g === 'lobby' ? 'close' : (g === 'roulette' && ui.grid && !ui.res ? 'grid' : 'lobby')) + '" aria-label="' + esc(M(g === 'lobby' ? TX.leave : TX.back)) + '">' + (g === 'lobby' ? '✕' : '‹') + '</button>' +
      '<div class="cs-title">' + pair(g === 'lobby' ? TX.title : TX[g], 'b') + '</div><div class="chip cs-scrap">⚙ <b>' + ui.shown + '</b></div>' +
      '<button class="btn btn-sm btn-metal cs-ib" data-cs="sheet" aria-label="' + esc(M(TX.odds)) + '">?</button>';
    if (g === 'lobby') {
      h = '<div class="cs-fun">' + pair(TX.play, 'b') + '</div>';
      ['roulette', 'slot', 'seven'].forEach(function (id) { h += '<button class="btn cs-game" data-cs="go" data-v="' + id + '"><canvas class="cs-ico" data-g="' + id + '" width="112" height="112"></canvas><span class="cs-gt">' + pair(TX[id], 'b') + '<small>' + esc(M(TX[id + 'S'])) + '</small></span></button>'; });
      h += '<button class="btn cs-game free" data-cs="go" data-v="card"><canvas class="cs-ico" data-g="card" width="112" height="112"></canvas><span class="cs-gt">' + pair(TX.card, 'b') + '<small>' + esc(M(cardFree() ? TX.cardS : TX.cardDone)) + '</small></span></button>';
      l = limits(1); if (!l.ok) h += '<div class="cs-no">' + pair(TX[l.reason], 'b') + '</div>';
      h += '<div class="cs-row">' + btn('sheet', TX.odds, 'btn-metal btn-sm') + btn('close', TX.leave, 'btn-fire btn-sm') + '</div>';
    } else if (g === 'card') {
      if (ui.res) h = '<div class="cs-res win">' + pair(winText(ui.res), 'b') + '</div>' + btn('lobby', TX.back, 'btn-metal btn-sm');
      else if (ui.card) h = '<div class="cs-lab mid">' + pair(TX.scratch, 'b') + '</div>' + btn('uncover', TX.uncover, 'btn-cyan');
      else if (!cardFree()) h = '<div class="cs-no">' + pair(TX.cardDone, 'b') + '</div>' + btn('lobby', TX.back, 'btn-metal btn-sm');
      else h = '<div class="cs-lab mid">' + pair(TX.cardAsk, 'b') + '</div>' + practiceHTML(TX.card) + (ui.picked != null ? btn('other', TX.other, 'btn-cyan') : '');
    } else if (ui.anim) {
      h = '<div class="cs-wait">' + (g === 'roulette' ? pair(BETS[ui.bet].t, 'b') + '<span class="cs-amt">⚙ ' + ui.res.bet + '</span>' : '…') + '</div>' + btn('skip', TX.skip, 'btn-metal btn-sm');
    } else if (g === 'seven' && ui.hand) {
      h = '<div class="cs-call"><span class="cs-w"><small>' + esc(M(TX.you)) + '</small>' + pair(halfWord(ui.hand.pt), 'b') + '</span><span class="cs-w"><small>' + esc(M(TX.stake)) + '</small><b>⚙ ' + ui.hand.bet + '</b></span></div><div class="cs-names">' +
        ui.hand.p.map(function (x) { return '<span>' + pair(cardName(x), 'b') + '</span>'; }).join('') + '</div><div class="cs-row big">' + btn('hit', TX.hit, 'btn-cyan') + btn('stand', TX.stand, 'btn-fire') + '</div>';
    } else if (ui.res) {
      h = resultHTML() + btn('again', TX.again, 'btn-metal btn-sm') + practiceHTML();
    } else {
      l = limits(netOf());
      if (g === 'roulette') {
        h = '<div class="cs-lab">' + pair(TX.choose, 'b') + '</div>';
        if (ui.grid) {
          h += '<div class="cs-grid">'; for (var n = 0; n <= 36; n++) h += '<button class="cs-n ' + colorOf(n) + (ui.bet === 'n' + n ? ' on' : '') + '" data-cs="bet" data-v="n' + n + '">' + n + '</button>';
          h += '</div>' + btn('grid', TX.back, 'btn-metal btn-sm');
        } else {
          h += '<div class="cs-bets">' + ['red', 'black', 'even', 'odd', 'low', 'high'].map(betBtn).join('') + '</div><div class="cs-bets three">' + ['d1', 'd2', 'd3'].map(betBtn).join('') + '</div>' +
            '<button class="cs-bet num' + (BETS[ui.bet].n != null ? ' on' : '') + '" data-cs="grid">' + (BETS[ui.bet].n != null ? pair(BETS[ui.bet].t, 'b') + '<small>' + BETS[ui.bet].n + ' · 35:1</small>' : pair(TX.number, 'b') + '<small>0–36 · 35:1</small>') + '</button><div class="cs-hint">' + pair(TX.cupHint, 'span') + '</div>';
        }
      }
      if (g === 'slot') h = '<div class="cs-pays">' + SYM.map(function (s, i) { return '<div><canvas class="cs-sy" data-s="' + i + '" width="112" height="112"></canvas>' + pair(s.t, 'b') + '<em>3 = ×' + s.three + (TWO[i] ? ' · 2 = ×' + TWO[i] : '') + '</em></div>'; }).join('') + '</div>';
      if (g === 'seven') h = '<div class="cs-rule">' + pair(L3('Arriva a sette e mezzo, ma non di più! Fante, cavallo e re valgono mezzo punto.', 'Komm auf siebeneinhalb, aber nicht darüber! Bube, Reiter und König zählen einen halben Punkt.', '¡Llega a siete y medio, pero no te pases! Sota, caballo y rey valen medio punto.'), 'p') + '</div>';
      if (!ui.grid || g !== 'roulette') h += '<div class="cs-foot">' + stakeHTML(l) + btn('play', g === 'roulette' ? TX.spin : (g === 'slot' ? TX.pull : TX.deal), 'btn-fire btn-big', l.ok ? '' : ' disabled') + '</div>';
    }
    if (g !== 'lobby' && g !== 'card' && !ui.anim) h += '<div class="cs-since">' + esc(M(TX.since)) + ': <b>' + (c.netSinceRide > 0 ? '+' : '') + c.netSinceRide + ' ⚙</b></div>';
    pan.innerHTML = h;
    Array.prototype.forEach.call(pan.querySelectorAll('.cs-sy') || [], function (cv) { var x = cv.getContext && cv.getContext('2d'); if (x) { x.clearRect(0, 0, 112, 112); x.save(); x.translate(56, 56); drawSym(x, +cv.getAttribute('data-s'), 50); x.restore(); } });
    Array.prototype.forEach.call(pan.querySelectorAll('.cs-ico') || [], function (cv) { var x = cv.getContext && cv.getContext('2d'); if (x) { x.save(); x.scale(2, 2); icon(x, cv.getAttribute('data-g')); x.restore(); } });
    ui.el.querySelector('.cs-sheet').innerHTML = ui.sheet ? sheetHTML() : '';
    if (keep && keep[0]) { try { var k = pan.querySelector('[data-cs="' + keep[0] + '"]' + (keep[1] != null ? '[data-v="' + keep[1] + '"]' : '')); if (k && !k.disabled) k.focus({ preventScroll: true }); else focusFirst(); } catch (e) { } }
  }
  function pc(x) { return (Math.round(x * 1000) / 10).toFixed(1).replace('.', lang() === 'es' || lang() === 'it' || lang() === 'de' ? ',' : '.') + ' %'; }
  function sheetHTML() {
    var edge = L3('Vantaggio del bar', 'Vorteil des Cafés', 'Ventaja de la cafetería');
    function sec(t, body, e) { return '<section><h3>' + pair(t, 'b') + '</h3>' + body.map(function (b) { return '<p>' + pair(b, 'span') + '</p>'; }).join('') + '<div class="cs-edge"><div>' + pair(edge, 'span') + '</div><b>' + e + '</b></div></section>'; }
    return '<div class="cs-paper">' +
      '<h2>' + pair(TX.odds, 'b') + '</h2><p class="cs-strong">' + pair(TX.play, 'b') + '</p><p class="cs-strong">' + pair(TX.long, 'b') + '</p>' +
      sec(TX.roulette, [L3('La ruota ha 38 caselle uguali: i numeri da 0 a 36 e il jackfruit verde. Con lo zero e il jackfruit vince il bar (puoi puntare sullo zero, non sul jackfruit).', 'Das Rad hat 38 gleiche Felder: die Zahlen von 0 bis 36 und die grüne Jackfruit. Bei Null und Jackfruit gewinnt das Café (auf die Null kannst du setzen, auf die Jackfruit nicht).', 'La rueda tiene 38 casillas iguales: los números del 0 al 36 y el jackfruit verde. Con el cero y el jackfruit gana la cafetería (puedes apostar al cero, no al jackfruit).'),
        L3('Colore, pari o dispari, basso o alto: vinci 18 volte su 38 (1:1). Dozzina: 12 su 38 (2:1). Un numero: 1 su 38 (35:1).', 'Farbe, gerade oder ungerade, niedrig oder hoch: 18 von 38 (1:1). Dutzend: 12 von 38 (2:1). Eine Zahl: 1 von 38 (35:1).', 'Color, par o impar, bajo o alto: 18 de 38 (1:1). Docena: 12 de 38 (2:1). Un número: 1 de 38 (35:1).')], pc(rouletteEdge('red'))) +
      sec(TX.slot, [L3('Ogni rullo ha 10 posti: 1 jackfruit, 1 fico d\'India, 2 uva, 3 arance, 3 limoni. I rulli sono indipendenti. Vinci 280 volte su 1000. Il premio ×2 comprende la puntata.', 'Jede Walze hat 10 Plätze: 1 Jackfruit, 1 Kaktusfeige, 2 Weintrauben, 3 Orangen, 3 Zitronen. Die Walzen sind unabhängig. Du gewinnst 280-mal von 1000. Im Gewinn ×2 ist der Einsatz enthalten.', 'Cada rodillo tiene 10 puestos: 1 jackfruit, 1 higo chumbo, 2 uvas, 3 naranjas, 3 limones. Los rodillos son independientes. Ganas 280 veces de 1000. El premio ×2 incluye la apuesta.')], pc(slotEdge())) +
      sec(TX.seven, [L3('Un mazzo di 40 carte, mescolato ogni volta. Da asso a sette: il loro valore. Fante, cavallo e re: mezzo punto. Più di sette e mezzo: hai perso.', 'Ein Spiel mit 40 Karten, jedes Mal neu gemischt. Ass bis Sieben: ihr Wert. Bube, Reiter und König: ein halber Punkt. Über siebeneinhalb hast du verloren.', 'Una baraja de 40 cartas, mezclada cada vez. Del as al siete: su valor. Sota, caballo y rey: medio punto. Más de siete y medio: has perdido.'),
        L3('L\'altro giocatore prende carte fino a 5 punti. Punti uguali: la puntata torna a te. Sette e mezzo con due carte paga 2:1 e batte un sette e mezzo con più carte (vale anche per l\'altro).', 'Der andere Spieler zieht bis 5 Punkte. Gleiche Punkte: Der Einsatz kommt zurück. Siebeneinhalb mit zwei Karten zahlt 2:1 und schlägt siebeneinhalb mit mehr Karten (das gilt auch für den anderen).', 'El otro jugador pide cartas hasta 5 puntos. Puntos iguales: recuperas la apuesta. Siete y medio con dos cartas paga 2:1 y gana a siete y medio con más cartas (también para el otro).'),
        L3('Consiglio: chiedi carta sotto i 5 punti, poi fermati. Se giochi in un altro modo, il bar guadagna di più.', 'Tipp: Nimm unter 5 Punkten eine Karte, dann bleib stehen. Wenn du anders spielst, verdient das Café mehr.', 'Consejo: pide carta con menos de 5 puntos y luego plántate. Si juegas de otra manera, la cafetería gana más.')], pc(0.0399) + '–' + pc(0.0414)) +
      '<section><h3>' + pair(L3('I premi del bar', 'Die Preise aus dem Café', 'Los premios de la cafetería'), 'b') + '</h3><p>' + pair(L3('Un caffè vale ' + VAL.stew + ' rottami e nella corsa ti cura come uno stufato. Un jackfruit vale ' + VAL.jackfruit + ' rottami. Il premio in rottami diventa più piccolo di questo valore: le probabilità non cambiano.', 'Ein Kaffee ist ' + VAL.stew + ' Schrott wert und heilt dich auf der Fahrt wie ein Eintopf. Eine Jackfruit ist ' + VAL.jackfruit + ' Schrott wert. Um diesen Wert wird dein Schrott-Gewinn kleiner: Die Chancen bleiben gleich.', 'Un café vale ' + VAL.stew + ' de chatarra y en la carrera te cura como un estofado. Un jackfruit vale ' + VAL.jackfruit + '. El premio en chatarra baja en ese valor: las probabilidades no cambian.'), 'span') + '</p><p>' +
        pair(L3('Li trovi sui numeri con la tazza, con due o tre jackfruit, con tre fichi d\'India e con sette e mezzo in due carte.', 'Es gibt sie auf den Zahlen mit Tasse, bei zwei oder drei Jackfruits, bei drei Kaktusfeigen und bei siebeneinhalb mit zwei Karten.', 'Están en los números con taza, con dos o tres jackfruits, con tres higos chumbos y con siete y medio en dos cartas.'), 'span') + '</p></section>' +
      '<section><h3>' + pair(TX.card, 'b') + '</h3><p>' + pair(L3('È gratis, una volta al giorno, anche se hai dei debiti. Vinci sempre qualcosa. Su 100 cartoline: 40 con 10 rottami, 25 con 20, 20 con un jackfruit, 12 con un caffè, 3 con 50 rottami.', 'Sie ist gratis, einmal am Tag, auch wenn du Schulden hast. Du gewinnst immer etwas. Von 100 Karten: 40 mit 10 Schrott, 25 mit 20, 20 mit einer Jackfruit, 12 mit einem Kaffee, 3 mit 50 Schrott.', 'Es gratis, una vez al día, también si tienes deudas. Siempre ganas algo. De 100 tarjetas: 40 con 10 de chatarra, 25 con 20, 20 con un jackfruit, 12 con un café, 3 con 50.'), 'span') + '</p></section>' +
      '<section><h3>' + pair(L3('I limiti', 'Die Grenzen', 'Los límites'), 'b') + '</h3><p>' + pair(L3('Puoi puntare da 5 a 200 rottami, ma al massimo il 10 % di quello che hai. Con un debito non puoi puntare. Tra un giro e l\'altro puoi vincere al massimo 300 rottami.', 'Du kannst 5 bis 200 Schrott setzen, aber höchstens 10 % von dem, was du hast. Mit Schulden darfst du nicht setzen. Zwischen zwei Fahrten kannst du höchstens 300 Schrott gewinnen.', 'Puedes apostar de 5 a 200 de chatarra, pero como máximo el 10 % de lo que tienes. Con deudas no puedes apostar. Entre dos carreras puedes ganar como máximo 300.'), 'span') + '</p></section>' +
      btn('sheet', TX.back, 'btn-fire') + '</div>';
  }

  // ---- actions
  function live(o) { var e = ui.el && ui.el.querySelector('.cs-live'); if (e) e.textContent = M(o); }
  function reveal() {
    var r = ui.res; ui.anim = null; ui.shown = scrap();
    ui.q = practice(ui.view); ui.picked = null;
    if (r.net > 0) sfx(r.net >= r.bet * 10 ? 'bigwin' : 'win'); else if (r.net < 0) sfx('lose'); else sfx('chip');
    say(r.game === 'roulette' ? callOf(r.n) : (r.game === 'slot' ? SYM[r.reels[0]].t : halfWord(r.pt)));
    live(r.net === 0 ? TX.push : winText(r));
    render(); focusFirst();
  }
  function newCardQ() { ui.q = practice(['roulette', 'slot', 'seven'][Math.floor(Math.random() * 3)]); ui.picked = null; }
  function cardReveal() { var k = ui.card; if (!k || ui.res) return; k.foil = null; k.open = true; ui.res = k.r; ui.shown = scrap(); sfx('win'); live(winText(k.r)); render(); focusFirst(); }
  var FOIL = { x: 70, y: 118, w: 260, h: 112 };
  function scratchAt(e) {
    var k = ui.card, tf = ui.tf; if (!k || k.open || !k.foil || !tf || ui.view !== 'card' || ui.sheet) return;
    var o = ui.el.getBoundingClientRect(), x = (e.clientX - o.left - tf.x) / tf.k - FOIL.x, y = (e.clientY - o.top - tf.y) / tf.k - FOIL.y, c = k.foil.getContext('2d');
    if (x < -20 || y < -20 || x > FOIL.w + 20 || y > FOIL.h + 20) { k.last = null; return; }
    var p = e.type === 'pointermove' && k.last ? k.last : [x, y], d = Math.max(1, Math.ceil(Math.sqrt((x - p[0]) * (x - p[0]) + (y - p[1]) * (y - p[1])) / 8));
    c.globalCompositeOperation = 'destination-out'; c.lineCap = 'round'; c.lineWidth = 38; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(x + 0.1, y); c.stroke(); k.last = [x, y];
    for (var i = 0; i <= d; i++) { var gx = Math.floor((p[0] + (x - p[0]) * i / d) / 20), gy = Math.floor((p[1] + (y - p[1]) * i / d) / 19);
      for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) if (Math.abs(a) + Math.abs(b) < 2 && gx + a >= 0 && gx + a < 13 && gy + b >= 0 && gy + b < 6) { var id = (gx + a) + '_' + (gy + b); if (!k.cells[id]) { k.cells[id] = 1; k.n++; } } }
    if (k.n > 78 * 0.6) cardReveal();
  }
  function startAnim(kind, dur) {
    ui.anim = { kind: kind, t: 0, dur: reduced() ? 0.35 : dur, a0: ui.ang, stopped: 0, tick: 0 };
    render(); if (!ui.ctx || !root.requestAnimationFrame) endAnim();
  }
  function endAnim() {
    var a = ui.anim; if (!a) return;
    if (a.kind === 'roulette') ui.ang = wheelEnd(a) % TAU; if (a.kind === 'slot') ui.reels = ui.res.reels.slice();
    reveal();
  }
  function act(a, v) {
    var l, i, st, r, c;
    if (a === 'close') { close(); return; }
    if (a === 'sheet') { ui.sheet = !ui.sheet; sfx('click'); render(); if (ui.sheet) { var sh = ui.el.querySelector('.cs-sheet'); if (sh) sh.scrollTop = 0; } return; }
    if (ui.anim) { if (a === 'skip') endAnim(); else if (a === 'lobby') { endAnim(); act('lobby'); } return; }
    if (a === 'lobby') { ui.view = 'lobby'; ui.card = null; ui.shown = scrap(); ui.res = null; ui.q = null; ui.grid = false; sfx('click'); render(); focusFirst(); return; }
    if (a === 'go') { if (!TX[v + 'S']) return; ui.view = v; ui.res = null; ui.q = null; ui.grid = false; c = cs(); ui.hand = v === 'seven' && c.hand ? sevenView(c) : null; ui.card = null; if (v === 'card' && cardFree()) newCardQ(); sfx('click'); render(); focusFirst(); return; }
    if (a === 'bet') { if (!BETS[v]) return; ui.bet = v; ui.grid = false; sfx('chip'); say(BETS[v].t); render(); return; }
    if (a === 'grid') { ui.grid = !ui.grid; sfx('click'); render(); return; }
    if (a === 'step') {
      l = limits(netOf()); if (!l.ok) return; st = stakes(l.max);
      if (+v > 0) { for (i = 0; i < st.length; i++) if (st[i] > ui.stake) { ui.stake = st[i]; break; } } else for (i = st.length - 1; i >= 0; i--) if (st[i] < ui.stake) { ui.stake = st[i]; break; }
      sfx('chip'); say(ui.stake <= 36 ? word(ui.stake) : null); render(); return;
    }
    if (a === 'other') { newCardQ(); sfx('click'); render(); focusFirst(); return; }
    if (a === 'uncover') { cardReveal(); return; }
    if (a === 'ans' && ui.view === 'card') {
      if (!ui.q || ui.picked != null || ui.card || ui.res) return;
      ui.picked = +v; say(ui.q.rev);
      if (ui.picked !== ui.q.right) { sfx('click'); render(); focusFirst(); return; }
      r = cardDraw(); sfx('correct'); ui.q = null;
      if (r) ui.card = { r: r, foil: null, cells: {}, n: 0 };
      render(); focusFirst(); return;
    }
    if (a === 'ans') { if (!ui.q || ui.picked != null) return; ui.picked = +v; sfx(ui.picked === ui.q.right ? 'correct' : 'click'); say(ui.q.rev); render(); return; }
    if (a === 'again') { ui.res = null; ui.q = null; sfx('click'); render(); focusFirst(); return; }
    if (a === 'play' && !ui.res && !ui.hand) {
      if (ui.view === 'seven') {
        r = sevenDeal(ui.stake); if (!r) { render(); return; }
        ui.hand = r; ui.shown = scrap(); ui.dealT = ui.t; sfx('chip'); sfx('cardflip'); say(cardName(r.p[0])); live(cardName(r.p[0])); render(); focusFirst(); return;
      }
      r = ui.view === 'roulette' ? playRoulette(ui.bet, ui.stake) : playSlot(ui.stake);
      if (!r) { render(); return; }
      ui.res = r; ui.shown = scrap() - r.net - r.bet; sfx('chip'); sfx(ui.view === 'roulette' ? 'roulette' : 'reel');
      startAnim(ui.view, ui.view === 'roulette' ? 4.2 : 1.9); return;
    }
    if ((a === 'hit' || a === 'stand') && ui.hand) {
      r = a === 'hit' ? sevenHit() : sevenStand(); if (!r) { ui.hand = null; render(); return; }
      sfx('cardflip'); ui.dealT = ui.t;
      if (!r.over) { ui.hand = r; say(cardName(r.p[r.p.length - 1])); live(halfWord(r.pt)); render(); return; }
      ui.hand = null; ui.res = r; startAnim('seven', r.bust ? 0.7 : 0.6 + 0.6 * r.d.length);
    }
  }
  // capture phase on window; keyGuard() keeps ui.js out of the way, so the script order does not matter
  if (root.addEventListener) root.addEventListener('keydown', function (e) {
    if (!ui.open) return;
    e._rbUI = true; if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else if (e.stopPropagation) e.stopPropagation();
    if (e.code === 'Escape' || e.code === 'Backspace') { if (e.preventDefault) e.preventDefault(); if (ui.sheet) act('sheet'); else if (ui.view === 'lobby') close(); else if (ui.view === 'roulette' && ui.grid) act('grid'); else act('lobby'); return; }
    if (e.code === 'Tab' || /^Arrow/.test(e.code)) {
      if (ui.sheet && /^Arrow/.test(e.code)) return;
      var b = Array.prototype.filter.call(ui.el.querySelectorAll(ui.sheet ? '.cs-sheet button' : '.cs-head button, .cs-panel button'), function (x) { return !x.disabled; }), i = b.indexOf(document.activeElement);
      if (!b.length) return;
      if (e.preventDefault) e.preventDefault();
      i = (i + ((e.code === 'Tab' ? e.shiftKey : (e.code === 'ArrowLeft' || e.code === 'ArrowUp')) ? -1 : 1) + b.length) % b.length; b[i].focus();
    }
  }, true);

  // ------------------------------------------------------------------ drawing: painted planes and brush strokes (STYLE.md)
  // key light: low warm sun through the window (left); shadows plum and teal; rim and lamps: warm orange, the café's accent.
  // Everything painted goes into cached sprites; a frame only copies them.
  var TAU = Math.PI * 2;
  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function ell(c, x, y, a, b, f, rot) { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, rot || 0, 0, TAU); c.fill(); }
  function hs(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }
  function twos() { return reduced() ? 0 : Math.floor(ui.t * 12) / 12; }
  var SP = {}, spQ = 0, seenF = 0;
  // a browser may throw canvases away while the app sleeps; then every picture is painted again
  function lostCv(cv) { var x = cv && cv.getContext && cv.getContext('2d'); return !!(x && x.isContextLost && x.isContextLost()); }
  function checkLost() { if (seenF++ % 45) return; var l = lostCv(ui.bg); for (var k in SP) if (!l && lostCv(SP[k])) l = true; if (l) { SP = {}; ui.bg = ui.bgOld = null; if (ui.card) ui.card.foil = null; } }
  function sprite(key, w, h, fn) {                        // fn paints in stage units; the resolution only ever grows
    var q = Math.max(1.5, Math.min(3, Math.ceil((ui.px || 1) * 2) / 2)); if (q > spQ) { spQ = q; SP = {}; }
    var s = SP[key]; if (!s) { s = SP[key] = mk(w * spQ, h * spQ); var c = s.getContext('2d'); if (c) { c.scale(spQ, spQ); fn(c); } } return s;
  }
  function path(p) { return function (c) { c.beginPath(); p.forEach(function (a, i) { if (i) c.lineTo(a[0], a[1]); else c.moveTo(a[0], a[1]); }); c.closePath(); }; }
  function oval(x, y, a, b, rot) { return function (c) { c.beginPath(); c.ellipse(x, y, a, b, rot || 0, 0, TAU); }; }
  function box(x, y, w, h, r) { return function (c) { rr(c, x, y, w, h, r || 0.01); }; }
  function dab(c, x, y, l, w, a, col) {                    // one tapered stroke with a dry end
    var u = Math.cos(a), v = Math.sin(a); function P(m, n) { return [x + u * m * l - v * n * w, y + v * m * l + u * n * w]; }
    var q = [P(-0.5, -0.3), P(-0.1, -0.62), P(0.5, -0.16), P(0.38, 0.06), P(0.47, 0.2), P(-0.1, 0.6), P(-0.46, 0.34)];
    c.fillStyle = col; c.beginPath(); c.moveTo(q[0][0], q[0][1]); c.quadraticCurveTo(q[1][0], q[1][1], q[2][0], q[2][1]); c.lineTo(q[3][0], q[3][1]); c.lineTo(q[4][0], q[4][1]); c.quadraticCurveTo(q[5][0], q[5][1], q[6][0], q[6][1]); c.closePath(); c.fill();
  }
  // a hard plane with a slightly ragged, brushed border
  function plane(c, p, col, j, seed, al) {
    c.save(); if (al != null) c.globalAlpha *= al; c.fillStyle = col; c.beginPath(); seed = seed || 1;
    p.forEach(function (a, i) {
      var b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1, n = Math.max(1, Math.min(14, Math.round(L / (j * 5 + 0.01))));
      for (var k = 0; k < n; k++) { var t = k / n, o = k ? (hs(seed + i * 17 + k * 3.1) - 0.5) * 2 * j : 0; var x = a[0] + dx * t - dy / L * o, y = a[1] + dy * t + dx / L * o; if (i || k) c.lineTo(x, y); else c.moveTo(x, y); }
    });
    c.closePath(); c.fill(); c.restore();
  }
  // a form in 3–5 tones (dark → light): strokes follow `dir`, the tone is chosen by the light direction
  function form(c, shape, b, tones, o) {
    o = o || {}; var x = b[0], y = b[1], w = b[2], h = b[3], N = tones.length, l = o.l || Math.max(w, h) * 0.3, t = o.w || l * 0.3, n = Math.min(o.max || 700, Math.ceil(w * h / (l * t) * (o.cover || 3))), s = o.seed || 1, lx = o.lx == null ? -0.8 : o.lx, ly = o.ly == null ? -0.6 : o.ly, rag = o.rag == null ? 0.28 : o.rag;
    c.save(); shape(c); c.fillStyle = tones[Math.floor((N - 1) / 2)]; c.fill(); c.clip();
    for (var i = 0; i < n; i++) {
      var px = x + hs(s + i * 1.7) * w, py = y + hs(s + i * 2.9 + 40) * h, f = ((px - x - w / 2) / (w / 2) * lx + (py - y - h / 2) / (h / 2) * ly) / (Math.abs(lx) + Math.abs(ly) || 1) * 0.5 + 0.5 + (hs(s + i * 4.3) - 0.5) * rag;
      var d = typeof o.dir === 'function' ? o.dir(px, py) : (o.dir || 0); dab(c, px, py, l * (0.6 + 0.7 * hs(s + i * 5.1)), t * (0.6 + 0.7 * hs(s + i * 6.7)), d + (hs(s + i * 7.9) - 0.5) * (o.wob == null ? 0.35 : o.wob), tones[Math.max(0, Math.min(N - 1, Math.floor(f * N)))]);
    }
    if (o.inside) o.inside(c); c.restore();
  }
  function round(cx, cy) { return function (x, y) { return Math.atan2(y - cy, x - cx) + Math.PI / 2; }; }
  function strokeLine(c, p, w, col, seed) {                // a broken painted contour along points
    for (var i = 0; i + 1 < p.length; i++) { var a = p[i], b = p[i + 1], L = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])); dab(c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, L * (0.95 + 0.25 * hs(seed + i)), w * (0.7 + 0.6 * hs(seed + i * 3)), Math.atan2(b[1] - a[1], b[0] - a[0]), col); }
  }
  var WOOD = ['#3a2230', '#5e3527', '#8a5230', '#b9763f', '#dfa45c'], DARKW = ['#24161f', '#38222a', '#54322a', '#7a4a2e', '#a96a38'], PAPER = ['#b58d62', '#d8b482', '#ecd2a2', '#f7e5bd', '#fff3d4'], CREMA = ['#7c6470', '#b79c8c', '#e2ccaa', '#f8e9c9', '#fffaea'], SAGE = ['#24393c', '#3b5a50', '#5f8567', '#8eae7e', '#c3d39b'], RIM = '#ff9d3c';

  // ---- things
  function paintCup(c, x, y, r) {
    plane(c, [[x - r * 1.0, y + r * 0.8], [x + r * 1.75, y + r * 0.72], [x + r * 1.5, y + r * 1.02], [x - r * 0.6, y + r * 1.05]], '#2d1a26', r * 0.04, 3, 0.45);
    form(c, oval(x, y + r * 0.72, r * 1.18, r * 0.23), [x - r * 1.2, y + r * 0.45, r * 2.4, r * 0.5], CREMA, { l: r * 0.7, w: r * 0.13, lx: -1, ly: 0, seed: 5 });
    c.strokeStyle = '#8f7776'; c.lineWidth = r * 0.24; c.beginPath(); c.arc(x + r * 0.8, y + r * 0.02, r * 0.31, 0, TAU); c.stroke(); c.strokeStyle = '#e8d3b0'; c.lineWidth = r * 0.13; c.beginPath(); c.arc(x + r * 0.79, y, r * 0.31, 2.6, 5.9); c.stroke();
    form(c, function (q) { q.beginPath(); q.moveTo(x - r * 0.78, y - r * 0.42); q.lineTo(x + r * 0.78, y - r * 0.42); q.quadraticCurveTo(x + r * 0.7, y + r * 0.72, x, y + r * 0.72); q.quadraticCurveTo(x - r * 0.7, y + r * 0.72, x - r * 0.78, y - r * 0.42); }, [x - r * 0.8, y - r * 0.45, r * 1.6, r * 1.2], CREMA, { l: r * 0.62, w: r * 0.2, dir: 1.45, lx: -1, ly: -0.1, seed: 9 });
    strokeLine(c, [[x + r * 0.7, y - r * 0.3], [x + r * 0.6, y + r * 0.2], [x + r * 0.36, y + r * 0.56]], r * 0.09, RIM, 4);
    ell(c, x, y - r * 0.42, r * 0.78, r * 0.21, '#fff6df'); ell(c, x, y - r * 0.4, r * 0.67, r * 0.155, '#3a1d18'); dab(c, x - r * 0.18, y - r * 0.37, r * 0.75, r * 0.12, 0.06, '#8a4c26'); dab(c, x - r * 0.3, y - r * 0.41, r * 0.3, r * 0.06, 0, '#e09a52');
  }
  function cup(c, x, y, r) { var s = sprite('cup' + Math.round(r), r * 3.6, r * 2.4, function (q) { paintCup(q, r * 1.5, r * 1.1, r); }); c.drawImage(s, x - r * 1.5, y - r * 1.1, r * 3.6, r * 2.4); }
  function leaf(c, x, y, l, a, dark, light) {              // two planes: one half in the light
    c.save(); c.translate(x, y); c.rotate(a); plane(c, [[0, 0], [l * 0.35, -l * 0.17], [l * 0.75, -l * 0.12], [l, 0], [l * 0.7, l * 0.13], [l * 0.3, l * 0.14]], dark, l * 0.012, l); plane(c, [[0, 0], [l * 0.35, -l * 0.17], [l * 0.75, -l * 0.12], [l, 0]], light, l * 0.012, l + 3); c.restore();
  }
  function plant(c, x, y, s, hang) {
    var D = ['#1f3a3a', '#2c4c3a', '#3c5f38'], L = ['#54803f', '#7d9a45', '#b5b552'], n = 13;
    for (var i = 0; i < n; i++) { var k = (i * 5) % n, a = hang ? 0.2 + k / (n - 1) * 2.75 : -0.15 - k / (n - 1) * 2.85, m = Math.cos(a) < 0.1 ? 1 : 0; leaf(c, x, y - s * 0.05, s * (0.8 + 0.45 * hs(i * 3 + s)), a, D[i % 3], L[(i + m) % 2 + m]); }
    form(c, path([[x - s * 0.36, y - s * 0.08], [x + s * 0.36, y - s * 0.08], [x + s * 0.25, y + s * 0.46], [x - s * 0.25, y + s * 0.46]]), [x - s * 0.4, y - s * 0.1, s * 0.8, s * 0.6], ['#4a2532', '#7a3a2c', '#ad5a34', '#d98a4c'], { l: s * 0.3, w: s * 0.1, dir: 1.5, lx: -1, ly: 0, seed: s });
    form(c, box(x - s * 0.4, y - s * 0.15, s * 0.8, s * 0.14), [x - s * 0.4, y - s * 0.15, s * 0.8, s * 0.14], ['#5a2c30', '#a0522f', '#e39a58'], { l: s * 0.25, w: s * 0.07, lx: -1, ly: 0, seed: s + 1 });
  }
  function jar(c, x, y, w, h, t) { form(c, box(x - w / 2, y - h, w, h, w * 0.14), [x - w / 2, y - h, w, h], t, { l: h * 0.45, w: w * 0.2, dir: 1.55, lx: -1, ly: 0, seed: w + h }); plane(c, [[x - w * 0.32, y - h * 0.68], [x + w * 0.3, y - h * 0.66], [x + w * 0.29, y - h * 0.3], [x - w * 0.31, y - h * 0.32]], '#ecd2a2', w * 0.02, 2); plane(c, [[x - w * 0.4, y - h * 1.1], [x + w * 0.4, y - h * 1.1], [x + w * 0.42, y - h * 0.96], [x - w * 0.42, y - h * 0.96]], '#54322a', w * 0.02, 5); }

  // ---- the café in the late sun: hazy limestone street behind the window, shelves, lamps, a dark brushed frame in front
  function paintRoom(W0, H0) {
    var f = Math.min(1, 1400 / Math.max(W0, H0)), W = Math.round(W0 * f), H = Math.round(H0 * f), cv = mk(W, H), c = cv.getContext('2d'), i, j, x, y; if (!c) return cv;
    var s = Math.max(W / 1.7, H) / 900, fl = H * 0.8, full = function (q) { q.beginPath(); q.rect(0, 0, W, H); };
    form(c, full, [0, 0, W, fl * 1.02], ['#4b3040', '#6d4243', '#9a6146', '#c78d56', '#e6b574'], { l: 120 * s, w: 34 * s, dir: -0.3, wob: 0.7, lx: -1, ly: 0.15, rag: 0.34, seed: 3, cover: 4 });
    // floor boards
    form(c, function (q) { q.beginPath(); q.rect(0, fl, W, H - fl); }, [0, fl, W, H - fl], DARKW.slice(0, 4).concat('#c07c42'), { l: 170 * s, w: 15 * s, wob: 0.05, lx: -1, ly: -0.3, seed: 8, cover: 4 });
    for (i = 1; i < 6; i++) strokeLine(c, [[0, fl + (H - fl) * i / 6], [W * 0.4, fl + (H - fl) * i / 6 + 2 * s], [W, fl + (H - fl) * i / 6]], 2.4 * s, '#2a1822', i);
    plane(c, [[0, fl - 16 * s], [W, fl - 14 * s], [W, fl + 3 * s], [0, fl + 3 * s]], '#5e3527', 1.5 * s, 4); strokeLine(c, [[0, fl - 15 * s], [W * 0.3, fl - 15 * s], [W * 0.55, fl - 14 * s]], 4 * s, '#e09a52', 6);
    // window: pale yellow sky with dust, towers that dissolve in the haze, a street in flat planes
    var wx = W * 0.05, wy = H * 0.13, ww = W * 0.42, wh = H * 0.42; c.save(); c.beginPath(); c.rect(wx, wy, ww, wh); c.clip();
    form(c, function (q) { q.beginPath(); q.rect(wx, wy, ww, wh); }, [wx, wy, ww, wh], ['#e2a765', '#efc27c', '#f6d998', '#fcebbd'], { l: 130 * s, w: 24 * s, dir: -0.08, lx: 0.2, ly: -1, seed: 12, cover: 4 });
    ell(c, wx + ww * 0.72, wy + wh * 0.3, 34 * s, 34 * s, '#fff6d6');
    [[0.02, 0.4, 0.2], [0.34, 0.28, 0.12], [0.55, 0.42, 0.3], [0.88, 0.34, 0.14]].forEach(function (b, n) { x = wx + ww * b[0]; y = wy + wh * b[1]; var bw = ww * b[2]; plane(c, [[x, wy + wh], [x, y], [x + bw, y + 4 * s], [x + bw, wy + wh]], '#e3b27a', 2 * s, n + 3); if (n % 2) { ell(c, x + bw / 2, y, bw * 0.42, bw * 0.5, '#e3b27a'); c.fillStyle = '#e3b27a'; c.fillRect(x + bw / 2 - 1.5 * s, y - bw * 0.85, 3 * s, bw * 0.5); } });
    [[-0.04, 0.52, 0.36, 1], [0.3, 0.4, 0.33, 0], [0.62, 0.58, 0.42, 1]].forEach(function (b, n) {
      x = wx + ww * b[0]; y = wy + wh * b[1]; var bw = ww * b[2], bh = wh;
      form(c, path([[x, y], [x + bw * 0.64, y], [x + bw * 0.64, y + bh], [x, y + bh]]), [x, y, bw * 0.64, bh * 0.6], ['#a8674e', '#cf8d54', '#e8b06a', '#f4cd8a'], { l: 60 * s, w: 15 * s, dir: 0.05, lx: 0.5, ly: -1, seed: 20 + n });
      plane(c, [[x + bw * 0.64, y], [x + bw, y + 10 * s], [x + bw, y + bh], [x + bw * 0.64, y + bh]], '#7d5058', 2 * s, n + 9); plane(c, [[x - 4 * s, y - 7 * s], [x + bw * 0.66, y - 7 * s], [x + bw * 0.66, y + 3 * s], [x - 4 * s, y + 3 * s]], '#fbdc9c', 1.5 * s, n);
      for (i = 0; i < 2; i++) for (j = 0; j < 3; j++) { var ax = x + bw * (0.1 + i * 0.28), ay = y + wh * (0.1 + j * 0.2), aw = bw * 0.16, ah = wh * 0.11; if (n === 1 && i === 1 && j < 2) { form(c, box(ax - aw * 0.25, ay - ah * 0.15, aw * 1.5, ah * 1.45), [ax - aw * 0.25, ay - ah * 0.15, aw * 1.5, ah * 1.45], ['#1d4147', '#2d6660', '#4f9080'], { l: ah, w: aw * 0.3, dir: 1.55, lx: -1, ly: 0, seed: j + 31 }); } plane(c, [[ax, ay], [ax + aw, ay], [ax + aw, ay + ah], [ax, ay + ah]], '#3f3547', 1 * s, i + j); dab(c, ax + aw * 0.4, ay + ah * 0.35, ah * 0.7, aw * 0.25, 1.3, '#d99c62'); }
    });
    for (i = 0; i < 9; i++) dab(c, wx + ww * hs(i + 60), wy + wh * (0.62 + 0.36 * hs(i + 70)), ww * 0.5, 20 * s, -0.04, 'rgba(250,220,160,.28)');
    c.restore();
    // the light plane that falls through the window, with the shadow of the cross bar
    plane(c, [[wx + ww, wy + wh * 0.12], [wx + ww * 1.9, wy + wh * 0.62], [wx + ww * 2.3, H], [wx + ww * 0.85, H], [wx + ww * 0.5, wy + wh]], '#ffd58c', 5 * s, 14, 0.24); plane(c, [[wx + ww, wy + wh * 0.42], [wx + ww * 1.98, wy + wh * 0.98], [wx + ww * 2.0, wy + wh * 1.08], [wx + ww, wy + wh * 0.5]], '#5a3444', 3 * s, 15, 0.35);
    function beam(x1, y1, x2, y2, w, sd) { var v = Math.abs(y2 - y1) > Math.abs(x2 - x1), bx = Math.min(x1, x2) - (v ? w / 2 : 0), by = Math.min(y1, y2) - (v ? 0 : w / 2), bw = v ? w : Math.abs(x2 - x1), bh = v ? Math.abs(y2 - y1) : w; form(c, box(bx, by, bw, bh), [bx, by, bw, bh], DARKW, { l: 60 * s, w: w * 0.34, dir: v ? 1.57 : 0, wob: 0.08, lx: v ? 1 : 0, ly: v ? 0 : -1, seed: sd }); strokeLine(c, v ? [[bx + w, by], [bx + w, by + bh * 0.4], [bx + w, by + bh]] : [[bx, by], [bx + bw * 0.5, by], [bx + bw, by]], w * 0.16, '#f0a04a', sd); }
    beam(wx + ww / 2, wy, wx + ww / 2, wy + wh, 9 * s, 41); beam(wx, wy + wh * 0.36, wx + ww, wy + wh * 0.36, 8 * s, 42); beam(wx, wy, wx, wy + wh, 17 * s, 43); beam(wx + ww, wy, wx + ww, wy + wh, 17 * s, 44); beam(wx - 9 * s, wy, wx + ww + 9 * s, wy, 17 * s, 45); beam(wx - 20 * s, wy + wh + 5 * s, wx + ww + 20 * s, wy + wh + 5 * s, 20 * s, 46);
    plant(c, wx + ww * 0.2, wy + wh - 25 * s, 54 * s); plant(c, wx + ww * 0.82, wy + wh - 23 * s, 46 * s);
    // shelves
    var sx = W * 0.54, sw = W * 0.41;
    for (j = 0; j < 3; j++) {
      y = H * (0.25 + j * 0.13); plane(c, [[sx + 6 * s, y + 10 * s], [sx + sw + 16 * s, y + 12 * s], [sx + sw + 12 * s, y + 30 * s], [sx + 20 * s, y + 26 * s]], '#3a2434', 2 * s, j, 0.5);
      var n = Math.max(3, Math.floor(sw / (66 * s))); for (i = 0; i < n; i++) { x = sx + sw * (i + 0.5) / n; if ((i + j) % 3 === 2) plant(c, x, y - 19 * s, 38 * s); else if ((i + j) % 3 === 1) jar(c, x, y, 30 * s, 44 * s, [['#2f1c24', '#5e3527', '#a9683a'], ['#24393c', '#5f8567', '#a9c08a'], ['#6a3328', '#b9652f', '#f0a850']][j]); else paintCup(c, x - 3 * s, y - 16 * s, 19 * s); }
      beam(sx, y + 6 * s, sx + sw, y + 6 * s, 14 * s, 50 + j);
    }
    // lamps: the accent, flat pools of orange light
    [0.24, 0.5, 0.76].forEach(function (k, n) {
      x = W * k; y = H * 0.115; plane(c, [[x - 1.5 * s, 0], [x + 1.5 * s, 0], [x + 1.5 * s, y], [x - 1.5 * s, y]], '#24161f', 0.3, 1); if (n === 1) { plant(c, x, y + 4 * s, 52 * s, true); return; }
      plane(c, [[x - 40 * s, y + 27 * s], [x + 40 * s, y + 27 * s], [x + 128 * s, y + 190 * s], [x + 40 * s, y + 230 * s], [x - 128 * s, y + 200 * s]], '#ffb052', 7 * s, n + 2, 0.13); plane(c, [[x - 24 * s, y + 27 * s], [x + 24 * s, y + 27 * s], [x + 70 * s, y + 140 * s], [x - 66 * s, y + 150 * s]], '#ffc873', 5 * s, n + 5, 0.17);
      form(c, path([[x - 11 * s, y - 14 * s], [x + 11 * s, y - 14 * s], [x + 33 * s, y + 3 * s], [x + 43 * s, y + 27 * s], [x - 43 * s, y + 27 * s], [x - 33 * s, y + 3 * s]]), [x - 43 * s, y - 14 * s, 86 * s, 42 * s], ['#38222a', '#6b3a28', '#a85f2f', '#e8913f'], { l: 34 * s, w: 7 * s, dir: function (px) { return 1.57 - (px - x) / (60 * s); }, wob: 0.15, lx: -0.5, ly: 1, seed: 60 + n });
      ell(c, x, y + 27 * s, 41 * s, 6 * s, '#ffb452'); ell(c, x, y + 29 * s, 14 * s, 7 * s, '#fff3cf'); strokeLine(c, [[x - 43 * s, y + 25 * s], [x, y + 21 * s], [x + 43 * s, y + 25 * s]], 3 * s, '#5e3527', n);
    });
    // dark foreground: a beam and leaves close to the eye, darker brushed edges, a little canvas
    plane(c, [[0, 0], [W, 0], [W, H * 0.03], [0, H * 0.035]], '#24161f', 4 * s, 71);
    for (i = 0; i < 9; i++) { leaf(c, W + 8 * s, H * 0.05, 120 * s * (0.7 + 0.5 * hs(i)), 1.75 + i * 0.16, '#1d1620', '#2c2430'); leaf(c, -8 * s, H * 0.93, 130 * s * (0.7 + 0.5 * hs(i + 9)), -1.35 + i * 0.17, '#1d1620', '#33242c'); }
    for (i = 0; i < 90; i++) { var e = i % 4, t = hs(i + 90); dab(c, e < 2 ? t * W : (e === 2 ? 0 : W), e < 2 ? (e ? H : 0) : t * H, 190 * s, 46 * s, e < 2 ? 0 : 1.57, 'rgba(48,24,34,.2)'); }
    for (i = 0; i < 260; i++) dab(c, hs(i + 200) * W, hs(i + 500) * H, 40 * s, 2 * s, i % 2 ? 0.02 : 1.55, i % 3 ? 'rgba(255,226,170,.06)' : 'rgba(40,20,30,.07)');
    try { if (RB.paint && RB.paint.grade) RB.paint.grade(c, W, H, { world: 'cafe', strength: 0.45 }); } catch (e) { }   // the game's canvas grain, baked in once
    return cv;
  }
  function table(c, x, y, w, h) {                          // the wooden table top, light from the left, a thick front edge
    var s = sprite('table' + w + '_' + h, w + 24, h + 24, function (q) {
      plane(q, [[14, 26], [w + 20, 30], [w + 18, h + 22], [22, h + 23]], '#24141f', 2, 3, 0.45);
      form(q, box(8, 14, w, h, 12), [8, h - 10, w, 26], DARKW, { l: 70, w: 5, wob: 0.06, lx: -1, ly: 0, seed: 5 });
      form(q, box(8, 6, w, h, 12), [8, 6, w, h], WOOD.slice(0, 4).concat('#d69a55'), { l: 110, w: 11, wob: 0.07, lx: -1, ly: -0.25, rag: 0.4, seed: 7, cover: 4.5, inside: function (g) {
        for (var i = 1; i < 6; i++) { strokeLine(g, [[8, 6 + h * i / 6], [8 + w * 0.35, 7 + h * i / 6], [8 + w * 0.7, 5 + h * i / 6], [8 + w, 6 + h * i / 6]], 1.7, '#3a2230', i); }
        plane(g, [[8, 6], [8 + w * 0.34, 6], [8 + w * 0.16, 6 + h], [8, 6 + h]], '#ffcf86', 3, 11, 0.2);
        for (i = 0; i < 26; i++) dab(g, 8 + hs(i) * w, 6 + hs(i + 40) * h, 26, 1.3, 0.05, i % 2 ? 'rgba(58,34,48,.5)' : 'rgba(255,214,150,.4)');
      } });
      strokeLine(q, [[18, 7], [8 + w * 0.3, 6.5], [8 + w * 0.62, 7.5]], 3, '#ffd79a', 2); strokeLine(q, [[8 + w * 0.66, 7], [w - 4, 7]], 2.4, RIM, 4);
    });
    c.drawImage(s, x - 8, y - 6, w + 24, h + 24);
  }

  // ---- the people at the table: 0 the barista, 1 Nonna, 2 Ġużè; painted busts, y = table edge. mood: calm | smile | oh
  var SKIN = [['#6d3a3f', '#a05a44', '#cc8559', '#eab07a', '#ffd9a0'], ['#7c4a55', '#b57a68', '#dda483', '#f3c9a0', '#ffe8c2'], ['#54303a', '#8a4e3e', '#b8764c', '#da9d66', '#f7ca8c']];
  function paintFace(c, i, mood, blink) {                  // the head is about 90 × 112, its centre at 0,0
    var S = SKIN[i], hw = [38, 40, 43][i], jaw = [15, 19, 25][i], T = -54, B = [54, 50, 53][i];
    var head = [[-hw + 6, T + 8], [-hw, -14], [-hw + 2, 14], [-jaw - 9, B - 18], [-jaw * 0.6, B], [jaw * 0.6, B], [jaw + 9, B - 18], [hw - 2, 14], [hw, -14], [hw - 6, T + 8], [14, T - 4], [-14, T - 4]];
    form(c, path(head), [-hw, T, hw * 2, B - T], [S[1], S[2], S[2], S[3]], { l: 34, w: 9, dir: 1.25, wob: 0.5, lx: -1, ly: -0.2, rag: 0.22, seed: 80 + i, inside: function (q) {
      plane(q, [[9, T - 6], [hw + 4, T], [hw + 4, 18], [jaw + 6, B], [3, B + 3], [13, B - 14], [19, 26], [10, 17], [17, 2], [28, -8], [12, -16], [15, -34]], S[1], 1.2, i + 1);
      plane(q, [[hw - 10, -20], [hw + 4, -26], [hw + 4, 18], [jaw + 8, B - 8], [jaw, B - 12], [hw - 12, 14]], S[0], 1, i + 3, 0.75);
      plane(q, [[-hw + 7, -44], [-5, -46], [-7, -26], [-hw + 5, -23]], S[4], 1.3, i + 5, 0.8); plane(q, [[-hw + 5, 4], [-17, 7], [-14, 21], [-26, 29]], S[4], 1.2, i + 7, 0.75);
      plane(q, [[-30, -20], [-7, -17], [-9, -2], [-28, 0]], S[1], 1, i + 9, 0.6); plane(q, [[8, -17], [30, -20], [28, 0], [10, -1]], S[0], 1, i + 11, 0.6);
      plane(q, [[-9, B - 13], [6, B - 13], [4, B - 3], [-7, B - 3]], S[3], 1, i + 13);
      if (i !== 2) { plane(q, [[-27, 14], [-15, 13], [-14, 21], [-25, 23]], '#e0805c', 1, 4, 0.35); plane(q, [[17, 14], [28, 13], [26, 22], [18, 22]], '#a34a44', 1, 5, 0.35); }
    } });
    strokeLine(c, [[hw - 1, -26], [hw, -12], [hw - 1, 12], [jaw + 12, B - 20], [jaw + 2, B - 5]], 2.6, RIM, 3);
    // nose: a light ridge, a hard shadow side
    var nw = [7, 8, 12][i], ny = [18, 19, 21][i]; plane(c, [[1, -16], [7, -13], [nw + 3, ny - 3], [nw - 3, ny + 3], [-2, ny + 3]], S[0], 0.7, 2, 0.8); plane(c, [[-4, -18], [2, -18], [3, ny - 3], [-nw + 1, ny]], S[4], 0.7, 6); plane(c, [[-nw, ny - 2], [nw - 2, ny + 2], [1, ny + 5], [-nw + 2, ny + 3]], S[0], 0.5, 8);
    // eyes
    [-1, 1].forEach(function (d) {
      var ex = d * 18, ey = -8, wide = mood === 'oh' ? 1.35 : (mood === 'smile' ? 0.75 : 1), iris = ['#5f8f6a', '#4f86a0', '#8a6a35'][i];
      plane(c, [[ex - 11, ey + 8], [ex + 10, ey + 8], [ex + 6, ey + 13], [ex - 7, ey + 13]], '#6d5570', 0.6, 3 + d, 0.42);
      if (blink) { strokeLine(c, [[ex - 11, ey + 2], [ex, ey + 6], [ex + 11, ey + 2]], 3.4, '#24121c', 6); return; }
      c.save(); path([[ex - 11, ey + 2 * d * 0.4], [ex - 4, ey - 6 * wide], [ex + 5, ey - 6 * wide], [ex + 11, ey - d * 0.8], [ex + 5, ey + 5], [ex - 4, ey + 5]])(c); c.fillStyle = d < 0 ? '#fff4dc' : '#d8c3b6'; c.fill(); c.clip();
      ell(c, ex - 1, ey - 0.6, 5.7, 6.2, '#22141c'); ell(c, ex - 1, ey - 0.4, 4.7, 5.2, iris); plane(c, [[ex - 5, ey + 1], [ex + 3, ey + 1], [ex, ey + 5], [ex - 4, ey + 4]], '#e0c77c', 0.4, 2, 0.75); ell(c, ex - 1, ey - 0.6, 2.3, 2.8, '#120a10'); c.fillStyle = '#fff'; c.fillRect(ex - 4, ey - 4.4, 2.6, 2.6); plane(c, [[ex - 12, ey - 8], [ex + 12, ey - 8], [ex + 12, ey - 5 * wide], [ex - 12, ey - 4 * wide]], '#5a3444', 0.3, 1, 0.6); c.restore();
      strokeLine(c, [[ex - 12, ey + (d < 0 ? 0 : 1)], [ex - 4, ey - 6.5 * wide], [ex + 5, ey - 6.5 * wide], [ex + 12, ey - (d < 0 ? -1 : 1)]], 3.2, '#24121c', 7); if (i < 2) dab(c, ex + d * 12, ey - 3, 7, 2.2, d < 0 ? 0.6 : -0.6, '#24121c');
    });
    // brows carry the feeling, a little uneven on purpose
    var by = -23 - (mood === 'oh' ? 7 : 0), bc = ['#331d22', '#b9aca6', '#4b4144'][i], tilt = mood === 'smile' ? -0.12 : (mood === 'oh' ? -0.2 : 0.08);
    dab(c, -19, by, 25, [5, 4.4, 8][i], Math.PI + tilt * -1, bc); dab(c, 19, by - (mood === 'calm' ? 3 : 1), 25, [5, 4.4, 8][i], tilt, bc); dab(c, -20, by - 1, 16, 1.6, Math.PI, i === 1 ? '#fff3dc' : '#8a5a44');
    // mouth
    var my = [33, 31, 35][i], lip = ['#a53f3c', '#a34c50', '#8a4638'][i];
    if (mood === 'smile') { plane(c, [[-15, my - 4], [-4, my - 1], [6, my - 1], [15, my - 6], [8, my + 6], [-6, my + 7]], '#4a1c28', 0.5, 2); plane(c, [[-11, my - 2], [10, my - 3], [6, my + 2], [-6, my + 2]], '#fff0d8', 0.3, 3); strokeLine(c, [[-13, my + 2], [-1, my + 8], [13, my]], 3.6, lip, 4); dab(c, -18, my - 7, 7, 1.8, 1.9, S[0]); dab(c, 18, my - 9, 7, 1.8, 1.2, S[0]); }
    else if (mood === 'oh') { ell(c, 0, my + 1, 7, 8, lip); ell(c, 0, my + 1.5, 4.4, 5.6, '#3a1622'); }
    else { plane(c, [[-13, my], [-4, my - 4], [0, my - 2.6], [4, my - 4], [13, my - 1.5], [0, my + 1]], lip, 0.4, 5); plane(c, [[-9, my + 1], [9, my], [4, my + 5], [-4, my + 5]], '#d3735c', 0.4, 6); strokeLine(c, [[-14, my + 0.4], [0, my + 0.6], [14, my - 1.6]], 1.7, '#3f1722', 7); dab(c, -2, my + 3, 6, 1.2, 0, '#ffc79a'); }
  }
  function strands(c, list, w, cols) { list.forEach(function (p, i) { strokeLine(c, p, w * (0.7 + 0.6 * hs(i + 5)), cols[i % cols.length], i + 2); }); }
  function paintBust(c, i, mood, blink) {                  // box 200 × 230, the table edge at y = 230
    var S = SKIN[i], cy = [92, 100, 98][i], CL = [['#4c3a49', '#8e7469', '#d2b48c', '#f3deb4'], ['#2e2038', '#4e3154', '#7b4a70', '#b87a86'], ['#1c2c38', '#2c4a56', '#47707a', '#86a596']][i];
    // hair behind the head
    if (i === 0) { form(c, path([[56, 104], [52, 62], [72, 32], [104, 26], [136, 38], [150, 68], [146, 110], [130, 134], [72, 134]]), [52, 26, 98, 108], ['#160d16', '#2b1820', '#4a2827', '#7a4230'], { l: 46, w: 8, dir: 1.4, seed: 100 }); form(c, path([[92, 30], [98, 8], [122, 2], [142, 14], [138, 34], [116, 40]]), [92, 2, 50, 38], ['#160d16', '#2b1820', '#5a3028', '#a85f34'], { l: 24, w: 6, dir: round(116, 20), seed: 101 }); strands(c, [[[138, 12], [152, 4], [158, 10]], [[98, 10], [90, 2], [84, 5]]], 3, ['#2b1820']); }
    if (i === 1) { form(c, path([[54, 108], [52, 70], [70, 40], [100, 32], [134, 42], [148, 72], [146, 112]]), [52, 32, 96, 80], ['#5b5266', '#8e8490', '#c9bdb6', '#f6ead6'], { l: 36, w: 7, dir: round(100, 100), seed: 110 }); form(c, oval(104, 28, 24, 19), [80, 9, 48, 38], ['#5b5266', '#8e8490', '#d2c6bc', '#fff5e0'], { l: 22, w: 5, dir: round(104, 28), seed: 111 }); dab(c, 104, 40, 40, 5, 0.05, '#b9341f'); }
    // body
    form(c, path([[14, 230], [18, 190], [40, 168], [82, 156], [118, 156], [160, 168], [182, 190], [186, 230]]), [14, 156, 172, 74], CL, { l: 40, w: 11, dir: function (x) { return 1.57 + (x - 100) / 130; }, lx: -1, ly: -0.2, seed: 120 + i });
    strokeLine(c, [[160, 169], [178, 184], [184, 206], [186, 228]], 3.4, RIM, 5);
    form(c, path([[84, 130], [118, 130], [120, 160], [102, 172], [82, 160]]), [82, 130, 38, 42], [S[0], S[1], S[2]], { l: 18, w: 6, dir: 1.5, lx: -1, ly: 0.8, seed: 130 + i }); plane(c, [[84, 136], [118, 134], [119, 152], [94, 148]], S[0], 1, 3, 0.8);
    if (i === 0) {                                        // sage apron, rolled collar, a pencil behind the ear
      form(c, path([[62, 230], [66, 184], [134, 184], [140, 230]]), [62, 184, 78, 46], SAGE, { l: 30, w: 8, dir: 1.5, lx: -1, ly: -0.1, seed: 140 }); strokeLine(c, [[68, 186], [76, 164], [84, 154]], 6, '#5f8567', 1); strokeLine(c, [[132, 186], [126, 166], [118, 154]], 6, '#3b5a50', 2); c.fillStyle = '#fff1cf'; c.font = '700 24px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', 101, 209);
    } else if (i === 1) { plane(c, [[56, 166], [100, 186], [144, 166], [128, 192], [100, 208], [70, 192]], '#e8d2ae', 1.5, 4); plane(c, [[100, 186], [144, 166], [128, 192], [100, 208]], '#a88a8c', 1.5, 5); ell(c, 100, 190, 5, 5, '#c98a3a'); ell(c, 98.5, 188, 2, 2, '#ffe9a8'); }
    else { plane(c, [[74, 158], [100, 190], [88, 200], [60, 170]], '#86a596', 1.4, 4); plane(c, [[124, 158], [100, 190], [114, 200], [140, 170]], '#22343f', 1.4, 5); strokeLine(c, [[40, 176], [46, 204], [44, 230]], 8, '#8a4c2c', 6); strokeLine(c, [[158, 176], [154, 204], [158, 230]], 8, '#4a2a2a', 7); }
    [-1, 1].forEach(function (d) { form(c, oval(100 + d * [38, 40, 43][i], cy + 2, 7, 13), [100 + d * 40 - 9, cy - 11, 18, 26], d < 0 ? [S[1], S[2], S[3]] : [S[0], S[0], S[1]], { l: 12, w: 4, dir: 1.5, seed: d + 9 }); });
    c.save(); c.translate(100, cy); c.rotate([-0.05, 0.03, 0.04][i]); paintFace(c, i, mood, blink); c.restore();
    if (i === 0) {
      form(c, path([[57, 96], [60, 58], [80, 36], [112, 32], [140, 50], [145, 90], [136, 72], [122, 56], [100, 60], [76, 64], [66, 78]]), [57, 32, 88, 64], ['#1b1018', '#33191f', '#5c3029', '#9a5632', '#d98d4c'], { l: 34, w: 6, dir: function (x) { return -0.5 + (x - 70) / 90; }, seed: 150, wob: 0.2 });
      strands(c, [[[64, 74], [56, 98], [60, 122], [55, 134]], [[141, 82], [147, 104], [142, 128]], [[96, 50], [80, 66], [74, 84]], [[118, 40], [134, 54], [140, 74]]], 3.6, ['#33191f', '#2b1820', '#7a4230', '#d98d4c']); plane(c, [[141, 74], [160, 64], [161, 68], [142, 79]], '#f2b430', 0.3, 1); dab(c, 146, 116, 7, 7, 1.5, '#e8913f');
      [[88, 106], [92, 110], [84, 111], [112, 109], [117, 106]].forEach(function (f) { ell(c, f[0], f[1], 1.1, 1, '#8a4a38'); });
    } else if (i === 1) {
      form(c, path([[57, 98], [60, 64], [82, 44], [114, 42], [140, 60], [145, 96], [134, 76], [104, 62], [70, 76]]), [57, 42, 88, 56], ['#6b6172', '#9d929a', '#d2c6bc', '#fff5e0'], { l: 30, w: 5, dir: function (x) { return (x - 100) / 50; }, seed: 151, wob: 0.2 }); strands(c, [[[62, 80], [54, 98], [58, 114]], [[142, 84], [150, 100], [146, 118]], [[104, 46], [86, 60], [70, 76]]], 3, ['#d2c6bc', '#9d929a', '#fff8ea']);
      c.strokeStyle = '#4b2a24'; c.lineWidth = 2.8; [82, 120].forEach(function (x) { c.beginPath(); c.ellipse(x, 93, 15.5, 14, 0.03, 0, TAU); c.stroke(); dab(c, x - 6, 86, 10, 2.4, -0.8, 'rgba(255,248,224,.8)'); }); strokeLine(c, [[97, 91], [101, 89], [105, 91]], 3, '#4b2a24', 2); [[74, 120, 1.1], [69, 116, 1.2], [130, 120, 2], [134, 116, 1.9], [92, 62, 0.1], [104, 66, 0.05]].forEach(function (w) { dab(c, w[0], w[1], 11, 1.3, w[2], '#a8685c'); }); ell(c, 57, 119, 3, 3.6, '#74ddd3'); ell(c, 144, 119, 3, 3.6, '#2f8a86');
    } else {
      form(c, path([[52, 74], [58, 40], [84, 24], [122, 26], [146, 46], [150, 72], [120, 62], [84, 62]]), [52, 24, 98, 50], ['#2a1a22', '#4e2d2a', '#83502f', '#bd7f45'], { l: 30, w: 8, dir: -0.15, seed: 152 }); form(c, path([[44, 76], [84, 60], [124, 62], [122, 72], [86, 72], [48, 84]]), [44, 60, 80, 24], ['#1f141c', '#3d2428', '#7a4a2e'], { l: 34, w: 5, dir: -0.2, ly: -1, seed: 153 }); strokeLine(c, [[126, 27], [144, 44], [150, 66]], 3, RIM, 1);
      if (mood !== 'oh') { form(c, path([[70, 128], [84, 116], [100, 119], [118, 115], [132, 126], [138, 136], [118, 131], [100, 130], [82, 133], [64, 138]]), [64, 115, 74, 23], ['#3f373f', '#6d6468', '#a89c96', '#e6d9c6'], { l: 20, w: 4, dir: function (x) { return (x - 100) / 45; }, seed: 154, wob: 0.2 }); } else form(c, path([[72, 122], [100, 114], [130, 121], [124, 127], [100, 121], [78, 128]]), [72, 114, 58, 14], ['#3f373f', '#6d6468', '#c9bdb0'], { l: 16, w: 4, seed: 154 });
      for (var k = 0; k < 24; k++) dab(c, 74 + hs(k) * 56, 134 + hs(k + 30) * 14, 4, 1.1, 1.4, k % 3 ? '#6b4644' : '#d8c4b0'); strokeLine(c, [[72, 76], [76, 84], [74, 90]], 1.8, '#f7ca8c', 3); strokeLine(c, [[128, 106], [134, 112], [132, 120]], 1.6, '#6d3a36', 4);
    }
  }
  function bust(i, m, bl) { return sprite('p' + i + m + (bl ? 1 : 0), 200, 230, function (q) { paintBust(q, i, m, bl); }); }
  function person(c, i, x, y, k, mood) {
    var bl = !reduced() && (twos() + i * 1.7) % 4.2 < 0.13, m = mood || 'calm', w = 200, h = 230, e = 90 / h * k, bob = reduced() ? 0 : Math.sin(twos() * 1.3 + i * 2) * 0.8;
    c.save(); c.beginPath(); c.rect(x - 70 * k, y - 120 * k, 140 * k, 120 * k); c.clip(); c.drawImage(bust(i, m, bl), x - w * e / 2, y - h * e + 2 + bob * k, w * e, h * e); c.restore();
  }

  // ---- fruit
  function paintSym(c, i, r) {
    var k, a, L = r * 0.55, W2 = r * 0.17;
    if (i === 0) {                                        // jackfruit
      plane(c, [[-r * 0.09, -r * 1.02], [r * 0.08, -r * 1.05], [r * 0.09, -r * 0.7], [-r * 0.08, -r * 0.7]], '#5e3527', r * 0.02, 1); leaf(c, r * 0.04, -r * 0.86, r * 0.62, -0.35, '#2c4c3a', '#8eae4a');
      form(c, oval(0, r * 0.06, r * 0.7, r * 0.88), [-r * 0.7, -r * 0.82, r * 1.4, r * 1.76], ['#233a34', '#45602a', '#76892c', '#abb33e', '#e4d76e'], { l: L, w: W2, dir: round(0, 0), seed: 201, inside: function (q) {
        for (k = -4; k <= 4; k++) for (a = -4; a <= 4; a++) { var x = a * r * 0.17 + (k & 1) * r * 0.085, y = k * r * 0.2 + r * 0.06, li = x * -0.8 + y * -0.6 > r * 0.06; plane(q, [[x - r * 0.065, y + r * 0.05], [x, y - r * 0.075], [x + r * 0.03, y + r * 0.05]], li ? '#f3ea92' : '#98a53c', r * 0.008, k + a); plane(q, [[x + r * 0.03, y + r * 0.05], [x, y - r * 0.075], [x + r * 0.075, y + r * 0.04]], li ? '#66782a' : '#1f332f', r * 0.008, k - a); }
      } });
    } else if (i === 1) {                                 // prickly pear
      form(c, oval(0, r * 0.06, r * 0.6, r * 0.84), [-r * 0.6, -r * 0.78, r * 1.2, r * 1.68], ['#47143a', '#7d1c40', '#b92f4c', '#e65a56', '#ff9a72'], { l: L, w: W2, dir: round(0, 0), seed: 202 }); form(c, oval(0, -r * 0.7, r * 0.34, r * 0.13), [-r * 0.34, -r * 0.83, r * 0.68, r * 0.26], ['#3f1230', '#7d1c40', '#c9584e'], { l: r * 0.3, w: r * 0.07, seed: 203, lx: 1, ly: 1 });
      for (k = 0; k < 13; k++) { a = k * 2.4; var px = Math.cos(a) * r * 0.42 * Math.sqrt(k / 12), py = r * 0.1 + Math.sin(a) * r * 0.62 * Math.sqrt(k / 12); ell(c, px + r * 0.02, py + r * 0.02, r * 0.055, r * 0.05, '#5a1638'); ell(c, px, py, r * 0.04, r * 0.035, '#ffdf94'); dab(c, px - r * 0.03, py - r * 0.06, r * 0.13, r * 0.02, -1.9, '#ffe9b8'); }
    } else if (i === 2) {                                 // grapes
      strokeLine(c, [[-r * 0.02, -r * 0.5], [r * 0.03, -r * 0.8], [r * 0.12, -r * 1.02]], r * 0.12, '#6b3f28', 1); leaf(c, r * 0.05, -r * 0.72, r * 0.7, -0.1, '#2c4c3a', '#86a045'); leaf(c, 0, -r * 0.74, r * 0.5, -2.7, '#233f38', '#5f8a45');
      [[-0.42, -0.4], [0, -0.46], [0.42, -0.4], [-0.52, -0.02], [0.52, -0.02], [-0.24, -0.06], [0.24, -0.06], [0, 0.28], [-0.24, 0.38], [0.24, 0.38], [0, 0.72]].forEach(function (p, n) { var x = p[0] * r, y = p[1] * r, d = r * 0.26; form(c, oval(x, y, d, d), [x - d, y - d, d * 2, d * 2], ['#221437', '#3f2461', '#6b3f94', '#a071c0'], { l: d * 0.8, w: d * 0.3, dir: round(x, y), seed: 210 + n, cover: 4 }); dab(c, x - d * 0.35, y - d * 0.42, d * 0.55, d * 0.2, -0.6, '#f0d8ee'); if (p[0] > 0.2) dab(c, x + d * 0.72, y + d * 0.2, d * 0.7, d * 0.14, 1.7, RIM); });
    } else if (i === 3) {                                 // orange
      form(c, oval(0, r * 0.04, r * 0.8, r * 0.78), [-r * 0.8, -r * 0.74, r * 1.6, r * 1.56], ['#73283a', '#b5472a', '#e2701f', '#ff9a30', '#ffc968'], { l: L, w: W2, dir: round(0, 0), seed: 220, cover: 4 }); for (k = 0; k < 20; k++) { a = k * 2.4; ell(c, Math.cos(a) * r * 0.66 * Math.sqrt(k / 20), Math.sin(a) * r * 0.64 * Math.sqrt(k / 20), r * 0.022, r * 0.018, k % 2 ? 'rgba(115,40,58,.6)' : 'rgba(255,226,160,.7)'); }
      plane(c, [[-r * 0.1, -r * 0.72], [r * 0.08, -r * 0.74], [r * 0.04, -r * 0.62], [-r * 0.06, -r * 0.62]], '#3c5f38', r * 0.01, 1); leaf(c, 0, -r * 0.7, r * 0.68, -0.42, '#2c4c3a', '#8aa544');
    } else {                                              // lemon
      c.save(); c.rotate(-0.35); form(c, path([[-r * 0.96, r * 0.02], [-r * 0.74, -r * 0.2], [-r * 0.4, -r * 0.52], [0, -r * 0.6], [r * 0.42, -r * 0.5], [r * 0.74, -r * 0.2], [r, -r * 0.03], [r * 0.94, r * 0.14], [r * 0.72, r * 0.24], [r * 0.4, r * 0.54], [0, r * 0.62], [-r * 0.42, r * 0.54], [-r * 0.76, r * 0.24]]), [-r, -r * 0.6, r * 2, r * 1.24], ['#76552e', '#b98722', '#e6b927', '#fbdc4a', '#fff39a'], { l: L, w: W2, dir: function (x, y) { return y > 0 ? -x / r * 0.7 : x / r * 0.7; }, lx: -0.5, ly: -1, seed: 230 }); c.restore();
    }
    strokeLine(c, i === 4 ? [[r * 0.5, r * 0.28], [r * 0.7, 0], [r * 0.86, -r * 0.2]] : [[r * 0.5, r * 0.6], [r * [0.66, 0.55, 0.3, 0.75, 0][i], r * 0.3], [r * [0.7, 0.6, 0.3, 0.8, 0][i], 0]], i === 2 ? 0.01 : r * 0.06, RIM, i + 1);
    if (i !== 2) dab(c, -r * 0.28, -r * 0.36, r * 0.34, r * 0.12, -0.7, 'rgba(255,250,224,.85)');
  }
  function drawSym(c, i, r) { var s = sprite('sym' + i, 90, 90, function (q) { q.translate(45, 47); paintSym(q, i, 38); }), k = r / 38; c.drawImage(s, -45 * k, -47 * k, 90 * k, 90 * k); }

  // ---- wheel
  var COL = { red: ['#6f1f2c', '#a3322a', '#cf4f33', '#ef8450'], black: ['#26151f', '#3f2527', '#63392b', '#8a5636'], green: ['#1f3f40', '#33644f', '#55905c', '#9dbb6c'] };
  function paintWheel(c, R) {                              // centre at 0,0; the light planes stay still and lie over it
    var i, a0, da = TAU / 38, r1 = R * 0.92;
    for (i = 0; i < 38; i++) (function (n) {
      a0 = (i - 0.5) * da - Math.PI / 2; var T = COL[colorOf(n)], a1 = a0 + da, m = a0 + da / 2, xs = [Math.cos(a0), Math.cos(a1)], ys = [Math.sin(a0), Math.sin(a1)];
      c.save(); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r1, a0, a1); c.closePath(); c.fillStyle = T[2]; c.fill(); c.clip();
      for (var k = 0; k < 16; k++) { var d = R * (0.55 + 0.4 * hs(i * 7 + k)), o = m + (hs(i * 3 + k * 5) - 0.5) * da; dab(c, Math.cos(o) * d, Math.sin(o) * d, R * 0.24, R * 0.045, o + (hs(k + i) - 0.5) * 0.3, T[Math.min(3, Math.floor(hs(i + k * 9) * 2.4) + (o < m ? 1 : 0))]); }
      strokeLine(c, [[xs[0] * R * 0.55, ys[0] * R * 0.55], [xs[0] * r1, ys[0] * r1]], R * 0.022, '#e9b867', i); c.restore();
      c.save(); c.rotate(i * da); c.translate(0, -R * 0.81);
      if (n === BANK) { c.save(); c.scale(R / 126, R / 126); paintSym(c, 0, 9); c.restore(); } else { c.fillStyle = 'rgba(30,12,20,.55)'; c.font = '700 ' + (R * 0.09).toFixed(1) + 'px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), R * 0.008, R * 0.01); c.fillStyle = '#fff3d6'; c.fillText(String(n), 0, 0); if (CUPS[n]) paintCup(c, 0, R * 0.13, R * 0.05); } c.restore();
    })(WHEEL[i]);
    for (i = 0; i < 38; i++) { a0 = (i - 0.5) * da - Math.PI / 2; ell(c, Math.cos(a0) * R * 0.945 + 1, Math.sin(a0) * R * 0.945 + 1, R * 0.018, R * 0.018, '#2a1620'); ell(c, Math.cos(a0) * R * 0.945, Math.sin(a0) * R * 0.945, R * 0.014, R * 0.014, '#ffdc92'); }
    function B(r) { return [-r, -r, r * 2, r * 2]; }
    form(c, oval(0, 0, R * 0.56, R * 0.56), B(R * 0.56), ['#6b3f28', '#a8683a', '#d99a50', '#ffd890'], { l: R * 0.22, w: R * 0.05, dir: round(0, 0), wob: 0.1, seed: 301 }); form(c, oval(0, 0, R * 0.51, R * 0.51), B(R * 0.51), WOOD, { l: R * 0.3, w: R * 0.06, dir: round(0, 0), wob: 0.1, seed: 302 });
    form(c, oval(0, 0, R * 0.44, R * 0.44), B(R * 0.44), CREMA, { l: R * 0.24, w: R * 0.07, dir: round(0, 0), wob: 0.15, seed: 303, cover: 5 }); form(c, oval(0, 0, R * 0.36, R * 0.36), B(R * 0.36), ['#2b1418', '#4a2520', '#7a4226', '#b06a34'], { l: R * 0.2, w: R * 0.05, dir: round(0, 0), wob: 0.2, seed: 304, lx: 0.6, ly: 0.8 }); form(c, oval(0, 0, R * 0.31, R * 0.31), B(R * 0.31), ['#7a4226', '#a8652f', '#cf8d46'], { l: R * 0.2, w: R * 0.05, dir: round(0, 0), seed: 305 });
    [[1, ['#c9945e', '#f0d09a', '#fff0cd']], [0.62, ['#7a4226', '#a8652f']], [0.36, ['#f0d09a', '#fff0cd']]].forEach(function (h, n) { var q = R * 0.23 * h[0]; form(c, function (g) { g.beginPath(); g.moveTo(0, q); g.bezierCurveTo(-q * 1.7, -q * 0.1, -q * 0.9, -q * 1.25, 0, -q * 0.45); g.bezierCurveTo(q * 0.9, -q * 1.25, q * 1.7, -q * 0.1, 0, q); }, [-q * 1.2, -q, q * 2.4, q * 2], h[1], { l: q * 0.8, w: q * 0.25, dir: 0.8, seed: 310 + n }); });
  }
  function wheelEnd(a) { var to = -ui.res.slot * TAU / 38; while (to < a.a0 + TAU * 4) to += TAU; return to; }   // the saved field stops under the pointer
  function drawWheel(c) {
    var R = 126, a = ui.anim, u = a ? Math.min(1, a.t / a.dur) : 1, ang = a ? a.a0 + (wheelEnd(a) - a.a0) * (1 - Math.pow(1 - u, 3)) : ui.ang, D = 300;
    c.save(); c.translate(200, 156);
    c.drawImage(sprite('rim', D, D, function (q) { q.translate(150, 146); plane(q, [[-96, 104], [110, -70], [146, 20], [118, 118], [20, 150], [-60, 144]], '#24141f', 3, 2, 0.4); form(q, oval(0, 0, R * 1.08, R * 1.08), [-R * 1.08, -R * 1.08, R * 2.16, R * 2.16], WOOD, { l: 52, w: 8, dir: round(0, 0), wob: 0.08, seed: 300, cover: 5 }); for (var i = 0; i < 9; i++) { var t = -2.9 + i * 0.2; dab(q, Math.cos(t) * R * 1.055, Math.sin(t) * R * 1.055, 27, 3.2, t + 1.57, '#ffe0a0'); t = -0.35 + i * 0.17; dab(q, Math.cos(t) * R * 1.06, Math.sin(t) * R * 1.06, 23, 2.6, t + 1.57, RIM); } }), -150, -146, D, D);
    c.save(); c.rotate(ang); c.drawImage(sprite('wheel', 260, 260, function (q) { q.translate(130, 130); paintWheel(q, R); }), -130, -130, 260, 260); c.restore();
    c.drawImage(sprite('sheen', 260, 260, function (q) { q.translate(130, 130); oval(0, 0, R * 0.96, R * 0.96)(q); q.clip(); plane(q, [[-130, -40], [-60, -130], [30, -130], [-130, 78]], '#ffd48a', 3, 1, 0.24); plane(q, [[130, -52], [130, 130], [-50, 130], [30, 92], [84, 34]], '#2d1530', 4, 2, 0.34); }), -130, -130, 260, 260);
    var f = Math.abs(ang / (TAU / 38) % 1), kick = a && u < 0.97 ? (f < 0.5 ? f : 1 - f) * 0.4 : 0;
    c.translate(0, -R * 1.1); c.rotate(-kick); c.drawImage(sprite('ptr', 40, 50, function (q) { q.translate(20, 16); plane(q, [[-9, -6], [17, -6], [5, 30]], '#24141f', 0.6, 1, 0.45); plane(q, [[-14, -12], [14, -12], [0, 25]], '#a34a22', 0.6, 2); plane(q, [[-14, -12], [3, -12], [0, 25]], '#ffb04c', 0.6, 3); dab(q, -5, -7, 13, 3, 0, '#fff0c4'); ell(q, 1, -5, 3.4, 3.4, '#38222a'); ell(q, 0, -6, 1.6, 1.6, '#ffd890'); }), -20, -16, 40, 50);
    c.restore();
  }

  // ---- slot: one window per reel (only the real result is ever shown standing still); all reels run and stop evenly
  function paintSlot(c) {                                  // sage enamel box, 360 × 300
    [100, 180, 260].forEach(function (x) { paintCup(c, x - 4, 16, 19); }); plane(c, [[34, 60], [346, 56], [352, 286], [40, 290]], '#24141f', 3, 1, 0.42);
    form(c, box(26, 34, 308, 240, 22), [26, 34, 308, 240], SAGE, { l: 90, w: 17, dir: 1.45, wob: 0.25, seed: 400, lx: -1, ly: -0.35, cover: 4, inside: function (q) { plane(q, [[26, 34], [120, 34], [60, 274], [26, 274]], '#fbe3a2', 4, 5, 0.22); plane(q, [[26, 250], [334, 240], [334, 276], [26, 276]], '#1b2b32', 3, 6, 0.5); for (var i = 0; i < 12; i++) dab(q, 30 + hs(i) * 300, 40 + hs(i + 20) * 230, 9, 5, i, '#a8552c'); } });
    strokeLine(c, [[42, 35], [150, 34], [230, 35]], 4, '#f4e6ae', 1); strokeLine(c, [[332, 56], [334, 150], [332, 250]], 4, RIM, 2);
    form(c, box(56, 48, 248, 38, 6), [56, 48, 248, 38], DARKW.slice(0, 4), { l: 60, w: 8, wob: 0.08, seed: 401 }); strokeLine(c, [[60, 49], [180, 48.5], [300, 49]], 2, '#e0944a', 4);
    for (var i = 0; i < 13; i++) { var x = 48 + i * 22; ell(c, x + 1, 257, 6, 4, '#1b1a22', 0.5); ell(c, x, 256, 5.6, 3.7, '#6b3a26', 0.5); dab(c, x - 1.5, 254.5, 7, 1.8, 0.4, '#c98146'); dab(c, x, 256.4, 9, 1.1, 0.5, '#24141f'); }
    for (i = 0; i < 3; i++) { x = 52 + i * 88; form(c, box(x - 5, 95, 90, 146, 8), [x - 5, 95, 90, 146], ['#6b3f28', '#a8683a', '#d99a50', '#ffd890'], { l: 40, w: 6, dir: 1.5, seed: 402 + i }); form(c, box(x, 100, 80, 136, 6), [x, 100, 80, 136], PAPER.slice(1), { l: 46, w: 12, dir: 0.03, wob: 0.15, seed: 410 + i, lx: -0.6, ly: 0 }); }
  }
  function paintReelShade(c) { plane(c, [[0, 0], [80, 0], [80, 24], [0, 30]], '#4a2a3a', 2, 1, 0.62); plane(c, [[0, 0], [80, 0], [80, 11], [0, 13]], '#24141f', 1.5, 2, 0.6); plane(c, [[0, 112], [80, 108], [80, 136], [0, 136]], '#4a2a3a', 2, 3, 0.5); plane(c, [[0, 126], [80, 124], [80, 136], [0, 136]], '#24141f', 1.5, 4, 0.5); }
  function drawSlot(c) {
    var a = ui.anim, i, x; c.drawImage(sprite('slot', 360, 300, paintSlot), 20, -2, 360, 300);
    c.fillStyle = '#ffcf7e'; c.font = "400 20px 'Black Ops One', Rubik, sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(M(TX.slot).toUpperCase(), 200, 66);
    for (i = 0; i < 3; i++) {
      x = 72 + i * 88; c.save(); rr(c, x, 98, 80, 136, 6); c.clip();
      var stop = a ? a.dur * (0.5 + 0.22 * i) : 0;
      if (a && a.t < stop) { var p = a.t * 1100 + i * 37, off = p % 90, b = Math.floor(p / 90); for (var j = -1; j < 2; j++) { c.save(); c.translate(x + 40, 166 + off + j * 90); c.scale(0.96, 1.35); c.globalAlpha = 0.8; drawSym(c, REEL[Math.abs((b - j) * 7 + i * 3) % 10], 32); c.restore(); } for (j = 0; j < 7; j++) dab(c, x + 8 + j * 11, 166 + Math.sin(Math.floor(a.t * 12) * 2.1 + j * 1.9) * 36, 74, 5, 1.57, j % 2 ? 'rgba(255,243,212,.6)' : 'rgba(181,141,98,.5)'); }
      else { if (a && a.stopped <= i) { a.stopped = i + 1; sfx('reelstop'); } var bo = a ? Math.max(0, 1 - (a.t - stop) / 0.18) * 10 : 0; c.save(); c.translate(x + 40, 168 - bo); ell(c, 5, 35 + bo, 25, 5, 'rgba(74,42,58,.4)'); drawSym(c, (ui.res && ui.res.game === 'slot' ? ui.res.reels : ui.reels)[i], 34); c.restore(); }
      c.drawImage(sprite('rshade', 80, 136, paintReelShade), x, 98, 80, 136); c.restore();
    }
    var pull = a ? Math.sin(Math.min(1, a.t / 0.5) * Math.PI) : 0, hy = 104 + 96 * pull; strokeLine(c, [[355, 178], [378, hy]], 9, '#4a3a48', 1); strokeLine(c, [[354, 176], [376, hy]], 4, '#e8c998', 2); c.drawImage(sprite('knob', 32, 32, function (q) { form(q, oval(16, 16, 13, 13), [3, 3, 26, 26], ['#5a1f2a', '#a3322a', '#e0603a', '#ffb070'], { l: 12, w: 4, dir: round(16, 16), seed: 420 }); dab(q, 11, 10, 7, 3, -0.7, '#fff0d0'); }), 362, hy - 16, 32, 32);
  }

  // ---- cards
  function suitMark(c, s, r) {
    var i;
    if (s === 0) { form(c, oval(0, 0, r, r), [-r, -r, r * 2, r * 2], ['#7a4326', '#b9761f', '#e6ad34', '#ffdf86'], { l: r * 0.8, w: r * 0.26, dir: round(0, 0), seed: 501 }); c.strokeStyle = '#8a4c20'; c.lineWidth = r * 0.13; c.beginPath(); c.arc(0, 0, r * 0.52, 0, TAU); c.stroke(); for (i = 0; i < 6; i++) dab(c, Math.cos(i * TAU / 6) * r * 0.26, Math.sin(i * TAU / 6) * r * 0.26, r * 0.5, r * 0.16, i * TAU / 6, '#8a4c20'); dab(c, -r * 0.45, -r * 0.55, r * 0.6, r * 0.16, -0.75, '#fff3c8'); }
    else if (s === 1) { plane(c, [[-r * 0.76, -r * 0.8], [r * 0.76, -r * 0.8], [r * 0.6, -r * 0.1], [r * 0.2, r * 0.26], [-r * 0.2, r * 0.26], [-r * 0.6, -r * 0.1]], '#c23b2c', r * 0.03, 1); plane(c, [[r * 0.15, -r * 0.8], [r * 0.76, -r * 0.8], [r * 0.6, -r * 0.1], [r * 0.2, r * 0.26], [0, r * 0.26]], '#6f1f2c', r * 0.03, 2); plane(c, [[-r * 0.6, -r * 0.55], [-r * 0.36, -r * 0.55], [-r * 0.26, 0], [-r * 0.46, -r * 0.1]], '#f58a5c', r * 0.03, 3); plane(c, [[-r * 0.13, r * 0.2], [r * 0.13, r * 0.2], [r * 0.2, r * 0.68], [r * 0.55, r * 0.9], [-r * 0.55, r * 0.9], [-r * 0.2, r * 0.68]], '#e0a236', r * 0.03, 4); plane(c, [[r * 0.02, r * 0.2], [r * 0.13, r * 0.2], [r * 0.2, r * 0.68], [r * 0.55, r * 0.9], [r * 0.05, r * 0.9]], '#8a4c20', r * 0.03, 5); dab(c, 0, -r * 0.74, r * 1.6, r * 0.2, 0, '#f2c052'); }
    else if (s === 2) { c.save(); c.rotate(0.5); plane(c, [[0, -r * 1.02], [r * 0.17, -r * 0.72], [r * 0.13, r * 0.4], [0, r * 0.4]], '#2c4f6b', r * 0.02, 1); plane(c, [[0, -r * 1.02], [-r * 0.17, -r * 0.72], [-r * 0.13, r * 0.4], [0, r * 0.4]], '#9cc3cf', r * 0.02, 2); dab(c, 0, r * 0.44, r * 0.95, r * 0.2, 0, '#d99a30'); dab(c, 0, r * 0.7, r * 0.5, r * 0.22, 1.57, '#6f2f22'); ell(c, 0, r * 0.95, r * 0.12, r * 0.12, '#f2c052'); c.restore(); }
    else { c.save(); c.rotate(-0.5); form(c, path([[-r * 0.13, r], [r * 0.13, r], [r * 0.24, -r * 0.6], [r * 0.12, -r], [-r * 0.16, -r], [-r * 0.27, -r * 0.62]]), [-r * 0.27, -r, r * 0.54, r * 2], ['#233f38', '#45702f', '#8fae45'], { l: r * 0.6, w: r * 0.14, dir: 1.57, wob: 0.1, lx: -1, ly: 0, seed: 504 }); [[0.18, -0.2], [-0.17, 0.3], [0.05, -0.72]].forEach(function (k) { ell(c, k[0] * r, k[1] * r, r * 0.13, r * 0.1, '#5e3527'); ell(c, k[0] * r - r * 0.02, k[1] * r - r * 0.02, r * 0.06, r * 0.05, '#dfa45c'); }); c.restore(); }
  }
  var PIPS = { 1: [[0, 0]], 2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]], 7: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1], [0, -0.5]] };
  function paintCard(c, card) {                            // centre at 0,0; card -1 = the back
    var w = 62, h = 96, face = card >= 0;
    form(c, box(-w / 2, -h / 2, w, h, 5), [-w / 2, -h / 2, w, h], face ? PAPER.slice(1) : ['#3f1626', '#6f1f2c', '#9c3329', '#c2523a'], { l: 34, w: 9, dir: 1.3, wob: 0.6, seed: 520 + card, rag: 0.5 });
    strokeLine(c, [[-w / 2 + 1, h / 2 - 3], [-w / 2 + 1, 0], [-w / 2 + 1, -h / 2 + 3]], 2, '#fff7de', 1); strokeLine(c, [[w / 2 - 1, -h / 2 + 3], [w / 2 - 1, 0], [w / 2 - 1, h / 2 - 3], [0, h / 2 - 1], [-w / 2 + 4, h / 2 - 1]], 2, face ? '#8f6446' : '#2d1020', 2);
    if (!face) { for (var q = -3; q < 4; q++) for (var z = -5; z < 6; z++) if ((q + z) % 2 === 0) { dab(c, q * 8, z * 8, 9, 1.7, 0.8, '#e09a52'); dab(c, q * 8, z * 8, 9, 1.3, -0.8, '#7c2a2c'); } ell(c, 0, 0, 16, 16, '#6f1f2c'); paintCup(c, -2, -1, 9.5); return; }
    var r = card % 10, s = Math.floor(card / 10), lab = r < 7 ? String(r + 1) : '½'; c.fillStyle = '#3a1a20'; c.font = '800 13px Rubik, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'top';
    if (r < 7) PIPS[r + 1].forEach(function (p) { c.save(); c.translate(p[0] * 13, p[1] * 27); suitMark(c, s, r === 0 ? 20 : 10); c.restore(); });
    else {                                                // jack (feather), knight (on a horse), king (crown): two hard planes each
      var K = [['#7a4326', '#d99a30', '#ffdf86'], ['#5a1a2a', '#b5382c', '#f58a5c'], ['#1c3448', '#2f6485', '#9cc3cf'], ['#1f3a34', '#45702f', '#a5bd55']][s], hx = r === 8 ? -3 : 0, by = r === 8 ? 18 : 41;
      if (r === 8) { form(c, path([[-22, 22], [-10, 13], [8, 14], [13, -1], [19, -6], [28, 6], [24, 11], [19, 9], [17, 24], [14, 42], [8, 42], [7, 29], [-9, 29], [-11, 42], [-17, 42], [-17, 30]]), [-22, -6, 50, 48], ['#2f1a24', '#5e3527', '#95592f', '#cf9150'], { l: 16, w: 4.5, dir: 0.4, seed: 530 }); strokeLine(c, [[13, 0], [8, 8], [5, 14]], 3.4, '#24141f', 1); ell(c, 20, 1, 1.2, 1.2, '#1a0c12'); }
      plane(c, [[hx - 9, -10], [hx + 9, -10], [hx + (r === 8 ? 9 : 17), by], [hx - (r === 8 ? 9 : 17), by]], K[1], 0.8, 1); plane(c, [[hx + 1, -10], [hx + 9, -10], [hx + (r === 8 ? 9 : 17), by], [hx + 3, by]], K[0], 0.8, 2); plane(c, [[hx - 8, -8], [hx - 4, -8], [hx - 7, by - 2], [hx - (r === 8 ? 8 : 14), by - 2]], K[2], 0.8, 3); dab(c, hx, 5, 21, 4.5, 0, '#f2c052'); dab(c, hx + 5, 6, 10, 2.5, 0, '#8a4c20');
      plane(c, [[hx - 8, -26], [hx + 8, -26], [hx + 8, -15], [hx + 3, -8], [hx - 3, -8], [hx - 8, -15]], '#dd9a68', 0.5, 4); plane(c, [[hx + 1, -26], [hx + 8, -26], [hx + 8, -15], [hx + 3, -8], [hx + 1, -8], [hx + 3, -16]], '#8a4a40', 0.5, 5); plane(c, [[hx - 7, -18], [hx - 3, -18], [hx - 4, -13]], '#ffd2a0', 0.3, 6); dab(c, hx - 4, -19, 4.5, 1.8, 0.1, '#24121c'); dab(c, hx + 4, -19, 4.5, 1.8, -0.1, '#1a0c12'); dab(c, hx - 4, -22, 6, 1.6, 0.25, '#3a1a20'); dab(c, hx + 4, -22, 6, 1.6, -0.25, '#24121c'); dab(c, hx, -12, 5, 1.4, 0, '#7a2a2a');
      if (r === 9) { plane(c, [[-10, -25], [-12, -38], [-5, -31], [0, -40], [5, -31], [12, -38], [10, -25]], '#f2c052', 0.4, 7); plane(c, [[1, -25], [0, -40], [5, -31], [12, -38], [10, -25]], '#a8621f', 0.4, 8); plane(c, [[-7, -14], [7, -14], [4, -4], [0, 0], [-4, -4]], '#d8cbbb', 0.7, 9); plane(c, [[1, -13], [7, -14], [4, -4], [0, 0]], '#8a7a80', 0.7, 10); dab(c, 0, -12.5, 5, 1.4, 0, '#7a2a2a'); }
      else { plane(c, [[hx - 11, -24], [hx - 9, -31], [hx + 7, -32], [hx + 11, -24]], K[1], 0.5, 7); plane(c, [[hx + 1, -24], [hx + 1, -32], [hx + 7, -32], [hx + 11, -24]], K[0], 0.5, 8); leaf(c, hx + 6, -29, 14, -0.9, '#d2a878', '#fff3d0'); }
      c.save(); c.translate(-20, 30); suitMark(c, s, 8); c.restore(); c.save(); c.translate(20, -32); suitMark(c, s, 8); c.restore();
    }
    c.fillStyle = '#3a1a20'; c.fillText(lab, -w / 2 + 5, -h / 2 + 5); c.save(); c.rotate(Math.PI); c.fillText(lab, -w / 2 + 5, -h / 2 + 5); c.restore();
  }
  function drawCard(c, x, y, card, flip) {                 // flip 0 = back … 1 = face
    var face = flip == null || flip > 0.5, k = flip == null || flip === 1 ? 1 : Math.abs(Math.cos(flip * Math.PI)), id = face ? card : -1;
    c.save(); c.translate(x, y); c.scale(Math.max(0.03, k), 1); c.fillStyle = 'rgba(36,20,31,.45)'; c.beginPath(); c.moveTo(-26, 46); c.lineTo(31, -42); c.lineTo(39, -36); c.lineTo(38, 57); c.lineTo(-22, 56); c.fill();
    c.drawImage(cardSprite(id), -33, -50, 66, 100); c.restore();
  }
  function cardSprite(id) { return sprite('card' + id, 66, 100, function (q) { q.translate(33, 50); paintCard(q, id); }); }
  function warm() {                                        // in quiet moments one more card per frame, so that dealing never stutters
    if (ui.view !== 'lobby' && ui.view !== 'seven') return; for (var i = -1; i < 40; i++) if (!SP['card' + i]) { cardSprite(i); return; }
    var w = ui.hand ? ui.hand.who : cs().plays % REG.length; if (ui.view === 'seven') ['smile', 'oh'].some(function (m) { if (SP['p' + w + m + 0]) return false; bust(w, m, false); return true; });
  }
  function tag(c, x, y, t, left) {                         // a brushed dark label with light letters
    c.font = '700 ' + (left ? 13 : 16) + 'px Rubik, sans-serif'; var w = Math.max(40, c.measureText(t).width + 18), x0 = left ? x : x - w; plane(c, [[x0, y - 12], [x0 + w, y - 13], [x0 + w - 2, y + 13], [x0 + 2, y + 12]], '#2a1822', 0.8, 3, 0.9); c.fillStyle = '#ffcf7e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x0 + w / 2, y + 1);
  }
  function drawTable(c) {
    var r = ui.res && ui.res.game === 'seven' ? ui.res : null, a = ui.anim, p = r ? r.p : (ui.hand ? ui.hand.p : []), d = r ? r.d : (ui.hand ? [null] : []), w = r ? r.who : (ui.hand ? ui.hand.who : cs().plays % REG.length);
    c.save(); c.translate(200, 300); c.scale(0.93, 0.93); c.translate(-200, -300);           // room for the head above the table
    person(c, w, 76, 66, 0.95, r && !a ? (r.net > 0 ? 'oh' : 'smile') : 'calm'); table(c, 12, 62, 376, 232); cup(c, 48, 266, 15);
    tag(c, 128, 46, M(REG[w]), true); tag(c, 18, 190, M(TX.you), true);
    function xs(i, n) { var g = Math.min(68, 204 / Math.max(1, n - 1)); return 206 + (i - (n - 1) / 2) * g; }
    if (!p.length) { drawCard(c, 182, 180, 0, 0); drawCard(c, 212, 176, 0, 0); drawCard(c, 242, 180, 0, 0); }
    d.forEach(function (x, i) {
      if (x == null || r && r.bust) { drawCard(c, xs(i, d.length), 122, 0, 0); return; }
      var u = a ? (a.t - 0.25 - i * 0.6 * (a.dur < 0.5 ? 0.1 : 1)) / 0.3 : 1; if (i > 0 && u <= 0) return; drawCard(c, xs(i, d.length), 122 - (i > 0 ? (1 - Math.min(1, u)) * 40 : 0), x, Math.max(0, Math.min(1, u)));
      if (a && u > 0 && a.stopped <= i) { a.stopped = i + 1; if (i) sfx('cardflip'); }
    });
    p.forEach(function (x, i) { var last = i === p.length - 1, u = last ? Math.min(1, (ui.t - (ui.dealT || 0)) / (reduced() ? 0.05 : 0.35)) : 1; if (r && !r.bust) u = 1; drawCard(c, xs(i, p.length), 232 - (1 - u) * 30, x, u); });
    if (p.length) tag(c, 384, 190, halfText(total(p))); if (r && !a && !r.bust) tag(c, 384, 46, halfText(r.dt)); c.restore();
  }
  // ---- the free card: the prize lies under a coffee-coloured layer that is scratched off
  function paintFoil(f, w, h) { form(f, box(0, 0, w, h, 8), [0, 0, w, h], ['#4a2520', '#74402a', '#9c5f35', '#c58848'], { l: 60, w: 14, dir: -0.35, seed: 601, cover: 4 }); for (var i = 0; i < 40; i++) { var x = (i * 67) % w, y = (i * 41) % h; ell(f, x + 1, y + 1, 8, 5, '#38191c', i); ell(f, x, y, 7.4, 4.6, i % 2 ? '#8a4f2c' : '#6b3a26', i); dab(f, x, y, 12, 1.4, i, '#2f1618'); } }
  function drawScratch(c) {
    var k = ui.card, r = k && k.r, F = FOIL;
    c.drawImage(sprite('scard', 350, 250, function (q) {
      plane(q, [[16, 22], [342, 18], [346, 240], [30, 246]], '#24141f', 3, 1, 0.42); form(q, box(10, 8, 320, 224, 8), [10, 8, 320, 224], PAPER, { l: 90, w: 20, dir: -0.25, wob: 0.6, seed: 602, rag: 0.45, cover: 4 });
      strokeLine(q, [[22, 20], [120, 19], [230, 20], [318, 19], [319, 120], [318, 220], [200, 221], [90, 220], [22, 221], [21, 120], [22, 20]], 6, '#5f8567', 3); strokeLine(q, [[22, 17], [150, 16], [230, 17]], 2, '#c3d39b', 5);
      [60, 280].forEach(function (x) { form(q, oval(x, 48, 25, 25), [x - 25, 23, 50, 50], SAGE.slice(1), { l: 22, w: 6, dir: round(x, 48), seed: x }); paintCup(q, x - 2, 46, 14); }); form(q, box(F.x - 30, F.y - 20, F.w, F.h, 8), [F.x - 30, F.y - 20, F.w, F.h], ['#b98a5e', '#dcb988', '#f0d8a8'], { l: 60, w: 14, dir: 0.1, seed: 603, lx: 1, ly: 1 });
    }), 30, 20, 350, 250);
    c.fillStyle = '#3a1a20'; c.font = "400 24px 'Black Ops One', Rubik, sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NATIVOS', 200, 64); c.font = '600 13px Rubik, sans-serif'; c.fillText(M(TX.cardS), 200, 94);
    var foil = sprite('foil', F.w, F.h, function (q) { paintFoil(q, F.w, F.h); });
    if (!k) { c.drawImage(foil, F.x, F.y, F.w, F.h); c.fillStyle = '#ffe3a8'; c.font = '700 50px Rubik, sans-serif'; c.lineWidth = 6; c.strokeStyle = '#38191c'; c.lineJoin = 'round'; var m = cardFree() ? '?' : '✓'; c.strokeText(m, 200, F.y + F.h / 2 + 3); c.fillText(m, 200, F.y + F.h / 2 + 3); return; }
    var g = r.goods, n = r.net - (g ? g.value : 0); c.font = '800 38px Rubik, sans-serif';
    if (g) { if (g.stew) cup(c, 196, F.y + 50, 34); else { c.save(); c.translate(200, F.y + 58); drawSym(c, 0, 44); c.restore(); } } else c.fillText('+' + n + ' ⚙', 200, F.y + F.h / 2 + 3);
    if (k.open) return;
    if (!k.foil) { k.foil = mk(F.w, F.h); var f = k.foil.getContext('2d'); if (f) f.drawImage(foil, 0, 0, F.w, F.h); }
    c.drawImage(k.foil, F.x, F.y);
  }
  // painted surfaces for the panel's game signs, as css variables (once)
  function skins() {
    if (ui.skins || !ui.el || !ui.el.style || !ui.el.style.setProperty) return; ui.skins = true;
    [['--cs-wood', 360, 72, DARKW], ['--cs-sage', 360, 72, ['#1c2f33', '#2c4a45', '#3f6650', '#5f8567']], ['--cs-red', 180, 60, ['#5a1a2a', '#83262a', '#a8382b', '#bd4a32']], ['--cs-brown', 180, 60, ['#26151f', '#3f2527', '#563227', '#6b402c']], ['--cs-green', 180, 60, ['#1c3839', '#294f45', '#376350', '#467352']]].forEach(function (k, i) {
      try { var cv = mk(k[1], k[2]), c = cv.getContext('2d'); form(c, function (q) { q.beginPath(); q.rect(0, 0, k[1], k[2]); }, [0, 0, k[1], k[2]], k[3], { l: 90, w: 13, dir: 0.03, wob: 0.12, seed: 700 + i, lx: -1, ly: -0.5, rag: 0.4, cover: 4 }); ui.el.style.setProperty(k[0], 'url(' + cv.toDataURL('image/png') + ')'); } catch (e) { log(e); }
    });
  }
  function icon(x, id) {                                   // 56 × 56 painted sign of a game
    x.translate(28, 28);
    if (id === 'roulette') { x.save(); x.scale(0.205, 0.205); form(x, oval(0, 0, 134, 134), [-134, -134, 268, 268], WOOD, { l: 60, w: 16, dir: round(0, 0), seed: 300 }); x.drawImage(sprite('wheel', 260, 260, function (q) { q.translate(130, 130); paintWheel(q, 126); }), -130, -130, 260, 260); x.restore(); }
    else if (id === 'slot') { x.translate(0, 1); [[4, -12, 6], [3, 12, 6], [0, 0, -5]].forEach(function (p) { x.save(); x.translate(p[1], p[2]); drawSym(x, p[0], p[0] ? 14 : 19); x.restore(); }); }
    else if (id === 'seven') { x.scale(0.5, 0.5); x.save(); x.rotate(-0.22); drawCard(x, -15, 0, 39, 1); x.restore(); x.save(); x.rotate(0.16); drawCard(x, 15, 2, 6, 1); x.restore(); }
    else { x.rotate(-0.08); form(x, box(-24, -17, 48, 34, 3), [-24, -17, 48, 34], PAPER, { l: 20, w: 6, dir: -0.3, seed: 710 }); x.save(); x.translate(-19, -8); x.scale(0.146, 0.18); x.drawImage(sprite('foil', FOIL.w, FOIL.h, function (q) { paintFoil(q, FOIL.w, FOIL.h); }), 0, 0, FOIL.w, FOIL.h); x.restore(); dab(x, 2, 2, 26, 6, -0.5, '#f7e5bd'); }
  }
  function frame(ts) {
    if (!ui.open) return; ui.raf = root.requestAnimationFrame(frame);
    var dt = ui.last ? Math.min(0.05, (ts - ui.last) / 1000) : 0; ui.last = ts; ui.t += dt; if (ui.anim) ui.anim.t += dt;
    try { draw(dt); } catch (e) { log(e); if (ui.anim) { endAnim(); return; } }
    if (ui.anim && ui.anim.t >= ui.anim.dur) endAnim();
  }
  function draw(dt) {
    var c = ui.ctx, dpr = Math.min(2, root.devicePixelRatio || 1), W = Math.round((ui.el.clientWidth || 640) * dpr), H = Math.round((ui.el.clientHeight || 360) * dpr); if (!c || !W || !H) return; checkLost();
    if (ui.cv.width !== W || ui.cv.height !== H) { ui.cv.width = W; ui.cv.height = H; ui.bg = null; }
    if (!ui.bg) {                                         // while the window is being resized the old picture is stretched
      var key = W + 'x' + H; if (ui.bgKey !== key) { ui.bgKey = key; ui.bgT = ui.bgOld ? ui.t : -9; }
      if (!ui.bgOld || ui.t - ui.bgT > 0.2) ui.bg = ui.bgOld = paintRoom(W, H);
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(ui.bg || ui.bgOld, 0, 0, W, H);
    if (!reduced()) for (var m = 0, tw = twos(); m < 16; m++) {                            // dust in the light, drawn on twos
      var mu = (hs(m) + tw * (0.012 + 0.012 * hs(m + 7))) % 1, mx = W * (0.12 + 0.62 * hs(m + 20) + 0.02 * Math.sin(tw + m)), ms = (2 + 3 * hs(m + 40)) * dpr; dab(c, mx, H * (0.18 + 0.6 * mu), ms * 1.8, ms, m + tw * 0.6, 'rgba(255,222,150,' + (0.5 * Math.sin(mu * Math.PI)).toFixed(2) + ')');
    }
    var st = ui.el.querySelector('.cs-stage'), b = st && st.getBoundingClientRect ? st.getBoundingClientRect() : null, o = ui.el.getBoundingClientRect ? ui.el.getBoundingClientRect() : { left: 0, top: 0 };
    if (!b || b.width < 40 || b.height < 40) return;
    var k = Math.min(b.width / 400, b.height / 300) * dpr; ui.px = k;
    ui.tf = { k: k / dpr, x: b.left - o.left + b.width / 2 - 200 * k / dpr, y: b.top - o.top + b.height / 2 - 150 * k / dpr };
    c.setTransform(k, 0, 0, k, (b.left - o.left + b.width / 2) * dpr - 200 * k, (b.top - o.top + b.height / 2) * dpr - 150 * k);
    if (ui.view === 'roulette') drawWheel(c); else if (ui.view === 'slot') drawSlot(c, dt); else if (ui.view === 'seven') drawTable(c);
    else if (ui.view === 'card') drawScratch(c);
    else {
      person(c, 1, 84, 152, 1.4, 'calm'); person(c, 2, 316, 152, 1.4, 'calm'); person(c, 0, 200, 152, 1.62, 'smile'); table(c, 14, 148, 372, 140);
      c.save(); c.translate(98, 218); c.scale(0.46, 0.46); c.translate(-200, -156); drawWheel(c); c.restore(); drawCard(c, 214, 214, 6, 1); drawCard(c, 250, 222, 39, 1); cup(c, 318, 186, 21);
      [[302, 252, 3], [346, 246, 0]].forEach(function (p) { c.save(); c.translate(p[0], p[1]); drawSym(c, p[2], 21); c.restore(); });
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (!ui.anim) warm();
  }
  function loop() { if (root.requestAnimationFrame && ui.ctx) ui.raf = root.requestAnimationFrame(frame); }

  // ------------------------------------------------------------------ a finished ride opens the bank again (once per session object)
  var lastRide = null;
  function onRide() { var s = RB.game && RB.game.session; if (!s || s === lastRide || !RB.save) return; lastRide = s; try { rideDone(); } catch (e) { log(e); } }
  if (RB.bus && RB.bus.on) {
    RB.bus.on('finish', onRide);
    RB.bus.on('screen', function (e) { if (e && e.id && e.id !== 'map' && ui.open) close(); });
  }

  RB.casino = {
    open: open, close: close, isOpen: function () { return ui.open; },
    MIN_STAKE: MIN_STAKE, MAX_STAKE: MAX_STAKE, RIDE_CAP: RIDE_CAP,
    state: cs, limits: limits, rideDone: rideDone, act: act, view: function () { return { view: ui.view, res: ui.res, anim: !!ui.anim, hand: ui.hand, card: ui.card, q: ui.q, shown: ui.shown, stake: ui.stake, bet: ui.bet }; },
    card: { PRIZES: CARD, free: cardFree, draw: cardDraw }, VAL: VAL, goodsFor: goodsFor,
    roulette: { WHEEL: WHEEL, CUPS: CUPS, BANK: BANK, bets: BETS, colorOf: colorOf, edge: rouletteEdge, play: playRoulette, call: callOf },
    slot: { SYM: SYM, REEL: REEL, pay: slotPay, edge: slotEdge, NET: SLOT_NET, play: playSlot },
    seven: { cardName: cardName, total: total, settle: settleSeven, deal: sevenDeal, hit: sevenHit, stand: sevenStand, edgeBest: 0.03988, edgeStand5: 0.0414, NET: SEVEN_NET },
    practice: practice, word: word, halfWord: halfWord,
    _setRng: function (f) { rngFn = typeof f === 'function' ? f : null; }
  };
})();
