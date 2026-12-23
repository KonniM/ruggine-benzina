/* skills.js — RB.skills: experience, levels and the skill tree (data + logic only, no DOM; the place where it is
   learned is library.js). Loads after parts.js.
   save.skills = { xp, nodes: {nodeId: rank}, backfilled }

   Riding effects go through applyStats(stats): a changed copy of the bike's stats for one ride. Fields that already
   existed are scaled (at most +12 %); a few new optional ones are read by physics.js / tricks.js:
     wearMul, dodgeCdCut (s), dodgeTAdd (s), dodgeRefund (s, 0 = off), lastStand (share of hpMax, 0 = off), comboAdd (s)
   Everything else is a number from val(key):
     quizScrap, quizBoost (s), quizEnergy (share), firstMistake (×), duelAdd (share of boss hp), goldenAdd (s), second (0/1),
     repairMul (×), killScrap, service (wear taken off after a finished ride), friendScrap, furyMul (×), furyAdd (s),
     lossCut (share of the scrap that thieves no longer get)
   Without any learned node applyStats changes nothing and val gives the neutral value. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var RB = root.RB = root.RB || {};

  var MAX_LEVEL = 40, XP_A = 40, XP_B = 9.5, XP_CAP = 1e6;
  // agreed experience per source (SKILLS.md); the casino gives none on purpose
  var XP = { ride: 20, star: 10, repeat: 0.4, answer: 4, duel: 8, boss: 60, lesson: 10, dodge: 3, dodgeMax: 5, episode: 5, study: 10 };
  var LANG = { answer: 1, duel: 1, lesson: 1, study: 1, episode: 1 };      // "Mente curiosa" counts for these

  function num(v, d) { v = +v; return isFinite(v) ? v : (d || 0); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function emit(n, e) { if (RB.bus && RB.bus.emit) RB.bus.emit(n, e); }
  function store() { if (RB.store && RB.store.save) { try { RB.store.save(); } catch (e) { /* storage full or blocked */ } } }
  function dec(v) { return String(Math.round(v * 100) / 100).replace('.', ','); }
  function pct(v) { return dec(v * 100) + ' %'; }

  // ------------------------------------------------------------------ the tree
  var branches = [
    { id: 'lingua', color: '#5fb3e6', name: { it: 'Lingua', de: 'Sprache', es: 'Lengua' },
      desc: { it: 'Le parole giuste aprono ogni porta.', de: 'Die richtigen Worte öffnen jede Tür.', es: 'Las palabras justas abren cualquier puerta.' } },
    { id: 'guida', color: '#f0a63a', name: { it: 'Guida', de: 'Fahrkunst', es: 'Conducción' },
      desc: { it: 'Mani ferme, occhi avanti.', de: 'Ruhige Hände, Blick nach vorn.', es: 'Manos firmes, la vista al frente.' } },
    { id: 'officina', color: '#d07a45', name: { it: 'Officina', de: 'Werkstatt', es: 'Taller' },
      desc: { it: 'I segreti di Ġużè, uno alla volta.', de: 'Ġużès Geheimnisse, eins nach dem anderen.', es: 'Los secretos de Ġużè, uno a uno.' } },
    { id: 'cuore', color: '#e0576b', name: { it: 'Cuore', de: 'Herz', es: 'Corazón' },
      desc: { it: 'Chi ha amici non cade da solo.', de: 'Wer Freunde hat, fällt nicht allein.', es: 'Quien tiene amigos no cae solo.' } }
  ];

  /* per = effect per rank; show(rank) = the numbers for the text ({0}, {1}) */
  function N(id, branch, tier, side, max, need, per, show, name, fx) {
    var corona = tier === 4;
    return { id: id, branch: branch, tier: tier, side: side, max: max, cost: corona ? 2 : 1, need: need, needBranch: corona ? 8 : 0, corona: corona,
      per: per, show: show, name: name, fx: fx, desc: null };
  }
  var nodes = [
    // ---- LINGUA
    N('orecchio', 'lingua', 1, -1, 3, [], 1, function (r) { return ['+' + r]; },
      { it: 'Orecchio fino', de: 'Feines Ohr', es: 'Oído fino' },
      { it: '{0} ⚙ per ogni risposta giusta in corsa', de: '{0} ⚙ für jede richtige Antwort während der Fahrt', es: '{0} ⚙ por cada respuesta correcta en carrera' }),
    N('curiosa', 'lingua', 1, 1, 3, [], 0.25, function (r) { return ['+' + pct(0.25 * r)]; },
      { it: 'Mente curiosa', de: 'Neugieriger Kopf', es: 'Mente curiosa' },
      { it: '{0} esperienza da risposte, lezioni e studio', de: '{0} Erfahrung aus Antworten, Lektionen und Lernen', es: '{0} de experiencia por respuestas, lecciones y estudio' }),
    N('spinta', 'lingua', 2, -1, 3, ['orecchio'], 1, function (r) { return ['+' + dec(3 * r) + ' %', '+' + dec(0.3 * r) + ' s']; },
      { it: 'Parole che spingono', de: 'Worte mit Schub', es: 'Palabras que empujan' },
      { it: 'Una risposta giusta dà {0} energia e {1} di boost in più', de: 'Eine richtige Antwort gibt {0} Energie und {1} Boost mehr', es: 'Una respuesta correcta da {0} de energía y {1} de turbo más' }),
    N('perdono', 'lingua', 2, 1, 3, ['curiosa'], 0.15, function (r) { return [pct(0.15 * r)]; },
      { it: 'Sbagliando s’impara', de: 'Aus Fehlern lernt man', es: 'De los errores se aprende' },
      { it: 'Il primo errore di ogni corsa toglie il {0} di integrità in meno', de: 'Der erste Fehler jeder Fahrt kostet {0} weniger Zustand', es: 'El primer error de cada carrera quita un {0} menos de integridad' }),
    N('retorica', 'lingua', 3, -1, 2, ['spinta'], 0.015, function (r) { return ['+' + pct(0.1 * r)]; },
      { it: 'Lingua tagliente', de: 'Scharfe Zunge', es: 'Lengua afilada' },
      { it: 'Nel duello di parole il boss perde {0} vita in più', de: 'Im Wortduell verliert der Boss {0} mehr Leben', es: 'En el duelo de palabras el jefe pierde {0} más de vida' }),
    N('oro', 'lingua', 3, 1, 2, ['perdono'], 0.75, function (r) { return ['+' + dec(0.75 * r) + ' s']; },
      { it: 'Minuto prezioso', de: 'Kostbare Minute', es: 'Minuto precioso' },
      { it: 'L’Ora d’oro in Malta nel Tempo dura {0}', de: 'Die Goldene Stunde in „Malta in der Zeit“ dauert {0} länger', es: 'La Hora dorada en Malta en el Tiempo dura {0} más' }),
    N('seconda', 'lingua', 4, 0, 1, ['retorica', 'oro'], 1, function () { return []; },
      { it: 'Seconda occasione', de: 'Zweite Chance', es: 'Segunda oportunidad' },
      { it: 'Una volta per corsa, dopo un errore arriva subito un’altra domanda: se è giusta, riprendi l’integrità persa', de: 'Einmal pro Fahrt kommt nach einem Fehler gleich eine neue Frage: Ist sie richtig, bekommst du den verlorenen Zustand zurück', es: 'Una vez por carrera, tras un error llega otra pregunta: si aciertas, recuperas la integridad perdida' }),

    // ---- GUIDA
    N('polso', 'guida', 1, -1, 3, [], 0.04, function (r) { return ['+' + pct(0.04 * r)]; },
      { it: 'Polso leggero', de: 'Leichte Hand', es: 'Muñeca ligera' },
      { it: '{0} controllo in aria', de: '{0} Kontrolle in der Luft', es: '{0} de control en el aire' }),
    N('presa', 'guida', 1, 1, 3, [], 0.04, function (r) { return ['+' + pct(0.02 * r), '+' + pct(0.04 * r)]; },
      { it: 'Presa sicura', de: 'Sicherer Griff', es: 'Agarre seguro' },
      { it: '{0} aderenza e {1} freni', de: '{0} Haftung und {1} Bremskraft', es: '{0} de adherencia y {1} de freno' }),
    N('atterraggio', 'guida', 2, -1, 3, ['polso'], 0.1, function (r) { return [dec(0.5 * r) + ' m/s']; },
      { it: 'Ginocchia morbide', de: 'Weiche Knie', es: 'Rodillas blandas' },
      { it: 'Gli atterraggi storti fanno danno solo da {0} più veloci', de: 'Schiefe Landungen schaden erst ab {0} mehr Aufprall', es: 'Los aterrizajes torcidos solo dañan con {0} más de impacto' }),
    N('schivata', 'guida', 2, 1, 3, ['presa'], 0.1, function (r) { return ['−' + dec(0.1 * r) + ' s']; },
      { it: 'Passo svelto', de: 'Schneller Schritt', es: 'Paso ligero' },
      { it: 'La Schivata è pronta prima: {0}', de: 'Das Ausweichen ist früher bereit: {0}', es: 'La Esquiva está lista antes: {0}' }),
    N('catena', 'guida', 3, -1, 2, ['atterraggio'], 0.25, function (r) { return ['+' + dec(0.25 * r) + ' s']; },
      { it: 'Filo del discorso', de: 'Roter Faden', es: 'Hilo continuo' },
      { it: '{0} per continuare una combo di trick', de: '{0} Zeit, um eine Trick-Kombo fortzusetzen', es: '{0} para seguir un combo de trucos' }),
    N('riflessi', 'guida', 3, 1, 2, ['schivata'], 0.03, function (r) { return ['+' + dec(0.03 * r) + ' s']; },
      { it: 'Riflessi di gatto', de: 'Katzenreflexe', es: 'Reflejos de gato' },
      { it: 'La Schivata protegge {0} in più', de: 'Das Ausweichen schützt {0} länger', es: 'La Esquiva protege {0} más' }),
    N('contrattempo', 'guida', 4, 0, 1, ['catena', 'riflessi'], 0.5, function () { return ['0,5 s']; },
      { it: 'Contrattempo', de: 'Gegentakt', es: 'Contratiempo' },
      { it: 'Dopo una schivata perfetta la prossima è pronta in {0}', de: 'Nach perfektem Ausweichen ist das nächste in {0} bereit', es: 'Tras una esquiva perfecta, la siguiente está lista en {0}' }),

    // ---- OFFICINA
    N('risparmio', 'officina', 1, -1, 3, [], 0.04, function (r) { return ['−' + pct(0.04 * r)]; },
      { it: 'Piede leggero', de: 'Sparsamer Gasfuß', es: 'Pie ligero' },
      { it: '{0} consumo di energia', de: '{0} Energieverbrauch', es: '{0} de consumo de energía' }),
    N('olio', 'officina', 1, 1, 3, [], 0.08, function (r) { return ['−' + pct(0.08 * r)]; },
      { it: 'Olio buono', de: 'Gutes Öl', es: 'Buen aceite' },
      { it: '{0} usura quando prendi danni', de: '{0} Verschleiß bei Schäden', es: '{0} de desgaste al recibir daño' }),
    N('grilletto', 'officina', 2, -1, 3, ['risparmio'], 0.04, function (r) { return ['+' + pct(0.04 * r)]; },
      { it: 'Grilletto oliato', de: 'Geölter Abzug', es: 'Gatillo engrasado' },
      { it: 'Le armi che sparano hanno {0} cadenza', de: 'Waffen, die schießen, feuern {0} schneller', es: 'Las armas que disparan tienen {0} de cadencia' }),
    N('sconto', 'officina', 2, 1, 3, ['olio'], 0.08, function (r) { return ['−' + pct(0.08 * r)]; },
      { it: 'Prezzo da amico', de: 'Freundschaftspreis', es: 'Precio de amigo' },
      { it: '{0} sul prezzo delle riparazioni', de: '{0} auf Reparaturen', es: '{0} en las reparaciones' }),
    N('serbatoio', 'officina', 3, -1, 2, ['grilletto'], 0.05, function (r) { return ['+' + pct(0.05 * r)]; },
      { it: 'Fino all’ultima goccia', de: 'Bis zum letzten Tropfen', es: 'Hasta la última gota' },
      { it: '{0} energia massima', de: '{0} maximale Energie', es: '{0} de energía máxima' }),
    N('rottamaio', 'officina', 3, 1, 2, ['sconto'], 1, function (r) { return ['+' + r]; },
      { it: 'Occhio da rottamaio', de: 'Schrottsammlerblick', es: 'Ojo de chatarrero' },
      { it: '{0} ⚙ per ogni pirata sconfitto', de: '{0} ⚙ für jeden besiegten Piraten', es: '{0} ⚙ por cada pirata vencido' }),
    N('mani_oro', 'officina', 4, 0, 1, ['serbatoio', 'rottamaio'], 0.08, function () { return ['8 %']; },
      { it: 'Mani d’oro', de: 'Goldene Hände', es: 'Manos de oro' },
      { it: 'Dopo ogni corsa finita ripari da solo {0} di usura, gratis', de: 'Nach jeder geschafften Fahrt reparierst du selbst {0} Verschleiß, umsonst', es: 'Tras cada carrera terminada reparas tú mismo {0} de desgaste, gratis' }),

    // ---- CUORE
    N('tempra', 'cuore', 1, -1, 3, [], 0.04, function (r) { return ['+' + pct(0.04 * r)]; },
      { it: 'Tempra maltese', de: 'Maltesische Härte', es: 'Temple maltés' },
      { it: '{0} integrità massima', de: '{0} maximaler Zustand', es: '{0} de integridad máxima' }),
    N('ricetta', 'cuore', 1, 1, 3, [], 0.08, function (r) { return ['+' + pct(0.08 * r)]; },
      { it: 'Ricetta di Nonna', de: 'Nonnas Rezept', es: 'La receta de Nonna' },
      { it: 'Lo stufato cura {0} in più', de: 'Der Eintopf heilt {0} mehr', es: 'El guiso cura {0} más' }),
    N('ardore', 'cuore', 2, -1, 3, ['tempra'], 0.08, function (r) { return ['+' + pct(0.08 * r)]; },
      { it: 'Sangue caldo', de: 'Heißes Blut', es: 'Sangre caliente' },
      { it: 'La FURIA si carica {0} più in fretta', de: 'Die FURIE lädt {0} schneller', es: 'La FURIA se carga un {0} más rápido' }),
    N('amici', 'cuore', 2, 1, 3, ['ricetta'], 2, function (r) { return ['+' + 2 * r]; },
      { it: 'Amici veri', de: 'Echte Freunde', es: 'Amigos de verdad' },
      { it: '{0} ⚙ a fine livello per ogni amico (al massimo 4 amici)', de: '{0} ⚙ am Levelende für jeden Freund (höchstens 4 Freunde)', es: '{0} ⚙ al final del nivel por cada amigo (máximo 4 amigos)' }),
    N('fiamma', 'cuore', 3, -1, 2, ['ardore'], 0.5, function (r) { return ['+' + dec(0.5 * r) + ' s']; },
      { it: 'Fiamma lunga', de: 'Lange Flamme', es: 'Llama larga' },
      { it: 'La FURIA dura {0} in più', de: 'Die FURIE dauert {0} länger', es: 'La FURIA dura {0} más' }),
    N('tasche', 'cuore', 3, 1, 2, ['amici'], 0.05, function (r) { return [dec(30 - 5 * r) + ' %']; },
      { it: 'Tasche segrete', de: 'Geheime Taschen', es: 'Bolsillos secretos' },
      { it: 'Dopo un incidente i ladri rubano solo {0} dei rottami, non 30 %', de: 'Nach einem Unfall klauen die Diebe nur {0} vom Schrott statt 30 %', es: 'Tras un accidente los ladrones roban solo {0} de la chatarra, no 30 %' }),
    N('cuore_malta', 'cuore', 4, 0, 1, ['fiamma', 'tasche'], 0.15, function () { return ['15 %']; },
      { it: 'Cuore di Malta', de: 'Herz von Malta', es: 'Corazón de Malta' },
      { it: 'Una volta per corsa il colpo che ti distruggerebbe ti lascia {0} di integrità', de: 'Einmal pro Fahrt lässt dir der Treffer, der dich zerstören würde, {0} Zustand', es: 'Una vez por carrera, el golpe que te destruiría te deja {0} de integridad' })
  ];
  var byId = {}, byBranch = {};
  nodes.forEach(function (n) { byId[n.id] = n; (byBranch[n.branch] = byBranch[n.branch] || []).push(n.id); });
  branches.forEach(function (b) { b.nodes = byBranch[b.id]; });
  nodes.forEach(function (n) { n.desc = effectText(n.id, n.max); });        // what the finished node does

  function effectText(id, r) {
    var n = byId[id]; if (!n || !(r > 0)) return null;
    var v = n.show(Math.min(n.max, r)), out = {};
    ['it', 'de', 'es'].forEach(function (l) { out[l] = n.fx[l].replace(/\{(\d)\}/g, function (m, i) { return v[+i]; }); });
    return out;
  }

  // ------------------------------------------------------------------ levels and points
  function xpFor(level) { var k = Math.max(0, Math.min(MAX_LEVEL, level | 0) - 1); return k <= 0 ? 0 : Math.round((XP_A * k + XP_B * k * k) / 5) * 5; }
  function levelAt(xp) { var l = 1; while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++; return l; }
  function pointsAt(level) { return (level - 1) + Math.floor(level / 5); }         // one per level, two on every fifth
  function data() {
    var s = RB.save; if (!s) return { xp: 0, nodes: {} };
    if (!s.skills || typeof s.skills !== 'object') s.skills = { xp: 0, nodes: {}, backfilled: false };
    if (!s.skills.nodes || typeof s.skills.nodes !== 'object') s.skills.nodes = {};
    return s.skills;
  }
  function rankIn(map, id) { return has(byId, id) && has(map, id) ? Math.max(0, Math.min(byId[id].max, Math.floor(num(map[id])))) : 0; }
  function rank(id) { return rankIn(data().nodes, id); }
  function pointsIn(map, branch, skipCorona) {
    var p = 0; nodes.forEach(function (n) { if ((!branch || n.branch === branch) && !(skipCorona && n.corona)) p += rankIn(map, n.id) * n.cost; }); return p;
  }
  function info() {
    var d = data(), xp = Math.max(0, Math.floor(num(d.xp))), l = levelAt(xp), full = l >= MAX_LEVEL, a = xpFor(l);
    var spent = pointsIn(d.nodes), total = pointsAt(l);
    return { level: l, xp: xp, into: full ? 0 : xp - a, need: full ? 0 : xpFor(l + 1) - a, points: Math.max(0, total - spent), spent: spent, total: total, max: full };
  }

  // ------------------------------------------------------------------ experience
  function gain(n, source) {
    var d = data(); n = num(n);
    if (!d.backfilled) backfill();                      // (flags a new save too, so nothing is ever counted twice)
    if (LANG[source]) n *= 1 + byId.curiosa.per * rank('curiosa');
    n = Math.round(n);
    if (!(n > 0) || source === 'casino') return { levels: 0, xp: 0 };
    var a = levelAt(num(d.xp)); d.xp = Math.min(XP_CAP, Math.floor(num(d.xp)) + n);
    var b = levelAt(d.xp);
    emit('xp', { n: n, source: source || '', level: b, up: b - a });
    return { levels: b - a, xp: n };
  }
  // session: the ride object of core.js (only used to count the rewarded dodges of that ride)
  function award(source, o) {
    o = o || {};
    if (source === 'ride') return gain((XP.ride + XP.star * Math.max(0, Math.min(3, num(o.stars)))) * (o.repeat ? XP.repeat : 1), 'ride');
    if (source === 'answer') return o.boss ? gain(XP.duel, 'duel') : gain(XP.answer, 'answer');
    if (source === 'dodge') {
      if (o.session) { if (num(o.session._xpDodge) >= XP.dodgeMax) return { levels: 0, xp: 0 }; o.session._xpDodge = num(o.session._xpDodge) + 1; }
      return gain(XP.dodge, 'dodge');
    }
    if (source === 'boss' || source === 'lesson' || source === 'episode' || source === 'study') return gain(XP[source], source);
    return { levels: 0, xp: 0 };
  }
  // once per save: experience for what was already done before there was experience (no points are lost, none are doubled)
  function backfill(save) {
    save = save || RB.save; if (!save) return 0;
    var d = save.skills = save.skills && typeof save.skills === 'object' ? save.skills : { xp: 0, nodes: {}, backfilled: false };
    if (d.backfilled) return 0;
    var xp = 0, k;
    for (k in save.levels || {}) if (has(save.levels, k) && save.levels[k] && save.levels[k].done) xp += XP.ride + XP.star * Math.max(0, Math.min(3, num(save.levels[k].stars)));
    for (k in save.bosses || {}) if (has(save.bosses, k) && save.bosses[k]) xp += XP.boss;
    var seen = {}; (Array.isArray(save.lessonsSeen) ? save.lessonsSeen : []).forEach(function (l) { if (typeof l === 'string' && !has(seen, l)) { seen[l] = 1; xp += XP.lesson; } });
    d.xp = Math.min(XP_CAP, Math.max(0, Math.floor(num(d.xp))) + xp); d.backfilled = true;
    return xp;
  }

  // ------------------------------------------------------------------ learning
  var R = {
    max: { it: 'Già imparato del tutto.', de: 'Schon ganz gelernt.', es: 'Ya aprendido del todo.' },
    points: { it: 'Ti manca un punto abilità: sali di livello!', de: 'Dir fehlen Fähigkeitspunkte: Steig ein Level auf!', es: 'Te faltan puntos de habilidad: ¡sube de nivel!' },
    scrap: { it: 'Non hai abbastanza rottami.', de: 'Du hast nicht genug Schrott.', es: 'No tienes bastante chatarra.' },
    empty: { it: 'Non c’è niente da dimenticare.', de: 'Es gibt nichts zu vergessen.', es: 'No hay nada que olvidar.' }
  };
  function needOk(map, n) {
    var miss = n.need.filter(function (q) { return rankIn(map, q) < 1; });
    if (miss.length) return { ok: false, code: 'need', miss: miss };
    if (n.needBranch && pointsIn(map, n.branch, true) < n.needBranch) return { ok: false, code: 'branch' };
    return { ok: true, code: 'ok' };
  }
  function canLearn(id) {
    var n = byId[id], d = data(); if (!n) return { ok: false, code: 'unknown', reason: null };
    if (rank(id) >= n.max) return { ok: false, code: 'max', reason: R.max };
    var q = needOk(d.nodes, n);
    if (!q.ok) {
      if (q.code === 'need') {
        var nm = function (l) { return q.miss.map(function (m) { return '«' + byId[m].name[l] + '»'; }).join(' + '); };
        return { ok: false, code: 'need', reason: { it: 'Prima impara ' + nm('it') + '.', de: 'Lerne zuerst ' + nm('de') + '.', es: 'Primero aprende ' + nm('es') + '.' } };
      }
      return { ok: false, code: 'branch', reason: { it: 'Servono ' + n.needBranch + ' punti in questo ramo.', de: 'Du brauchst ' + n.needBranch + ' Punkte in diesem Ast.', es: 'Necesitas ' + n.needBranch + ' puntos en esta rama.' } };
    }
    if (info().points < n.cost) return { ok: false, code: 'points', reason: R.points };
    return { ok: true, code: 'ok', reason: null };
  }
  function status(id) {
    var n = byId[id]; if (!n) return null;
    var r = rank(id), c = canLearn(id), state = r >= n.max ? 'max' : r > 0 ? 'learned' : needOk(data().nodes, n).ok ? 'open' : 'locked';
    return { rank: r, max: n.max, state: state, can: c.ok, cost: n.cost, now: effectText(id, r), next: r < n.max ? effectText(id, r + 1) : null, reason: c.reason };
  }
  function learn(id) {
    var c = canLearn(id); if (!c.ok) return { ok: false, rank: rank(id), code: c.code, reason: c.reason };
    var d = data(); d.nodes[id] = rank(id) + 1; store();
    emit('skillLearned', { id: id, rank: d.nodes[id], branch: byId[id].branch });
    return { ok: true, rank: d.nodes[id], code: 'ok', reason: null };
  }
  function resetCost() { var s = info().spent; return s ? 40 + 10 * s : 0; }
  function reset() {
    var cost = resetCost(), s = RB.save;
    if (!cost) return { ok: false, cost: 0, code: 'empty', reason: R.empty };
    if (!s || num(s.scrap) < cost) return { ok: false, cost: cost, code: 'scrap', reason: R.scrap };
    s.scrap -= cost; data().nodes = {}; store();
    emit('skillsReset', { cost: cost });
    return { ok: true, cost: cost, code: 'ok', reason: null };
  }
  // a valid skills object: unknown nodes, nodes without their requirement and trees that cost more than was earned are dropped
  function normalize(o) {
    o = o && typeof o === 'object' ? o : {};
    var out = { xp: Math.min(XP_CAP, Math.max(0, Math.floor(num(o.xp)))), nodes: {}, backfilled: o.backfilled === true };
    var src = o.nodes && typeof o.nodes === 'object' ? o.nodes : {};
    nodes.forEach(function (n) { var r = rankIn(src, n.id); if (r > 0) out.nodes[n.id] = r; });
    for (var again = true; again;) {
      again = false;
      nodes.forEach(function (n) { if (has(out.nodes, n.id) && !needOk(out.nodes, n).ok) { delete out.nodes[n.id]; again = true; } });
    }
    if (pointsIn(out.nodes) > pointsAt(levelAt(out.xp))) out.nodes = {};
    return out;
  }

  // ------------------------------------------------------------------ effects
  function p(id) { return byId[id].per * rank(id); }
  function friends() { var b = RB.save && RB.save.story && RB.save.story.bonds, n = 0; for (var k in b || {}) if (has(b, k) && num(b[k]) >= 2) n++; return Math.min(4, n); }
  var VAL = {
    quizScrap: function () { return p('orecchio'); },
    quizEnergy: function () { return 0.03 * rank('spinta'); },
    quizBoost: function () { return 0.3 * rank('spinta'); },
    firstMistake: function () { return 1 - p('perdono'); },
    duelAdd: function () { return p('retorica'); },
    goldenAdd: function () { return p('oro'); },
    second: function () { return rank('seconda'); },
    repairMul: function () { return 1 - p('sconto'); },
    killScrap: function () { return p('rottamaio'); },
    service: function () { return p('mani_oro'); },
    friendScrap: function () { return p('amici') * friends(); },
    furyMul: function () { return 1 + p('ardore'); },
    furyAdd: function () { return p('fiamma'); },
    lossCut: function () { return p('tasche'); }
  };
  function val(key) { return has(VAL, key) ? VAL[key]() : 0; }
  function applyStats(st) {
    if (!st || typeof st !== 'object') return st;
    var o = {}, k; for (k in st) if (has(st, k)) o[k] = st[k];
    function mul(key, id) { if (rank(id) && isFinite(+o[key])) o[key] = Math.round(o[key] * (1 + p(id)) * 1e4) / 1e4; }
    mul('airControl', 'polso'); mul('brake', 'presa'); mul('energyMax', 'serbatoio'); mul('hpMax', 'tempra'); mul('stewHeal', 'ricetta');
    if (rank('presa')) o.grip = Math.round(num(o.grip) * (1 + 0.02 * rank('presa')) * 1e4) / 1e4;
    if (rank('risparmio')) o.energyUse = Math.round(num(o.energyUse) * (1 - p('risparmio')) * 1e4) / 1e4;
    if (rank('atterraggio')) o.softLanding = Math.min(1, num(o.softLanding) + p('atterraggio'));
    if (rank('grilletto') && o.weapon) { var w = {}; for (k in o.weapon) if (has(o.weapon, k)) w[k] = o.weapon[k]; w.rate = Math.round(num(w.rate) * (1 + p('grilletto')) * 1e3) / 1e3; o.weapon = w; }
    if (rank('olio')) o.wearMul = 1 - p('olio');
    if (rank('schivata')) o.dodgeCdCut = p('schivata');
    if (rank('riflessi')) o.dodgeTAdd = p('riflessi');
    if (rank('contrattempo')) o.dodgeRefund = byId.contrattempo.per;
    if (rank('catena')) o.comboAdd = p('catena');
    if (rank('cuore_malta')) o.lastStand = byId.cuore_malta.per;
    return o;
  }

  RB.skills = {
    MAX_LEVEL: MAX_LEVEL, XP: XP, branches: branches, nodes: nodes,
    branch: function (id) { return branches.filter(function (b) { return b.id === id; })[0] || null; },
    node: function (id) { return has(byId, id) ? byId[id] : null; },
    xpFor: xpFor, levelAt: levelAt, info: info, rank: rank,
    branchPoints: function (b) { return pointsIn(data().nodes, b); },
    gain: gain, award: award, status: status, canLearn: canLearn, learn: learn, effectText: effectText,
    resetCost: resetCost, reset: reset, normalize: normalize, backfill: backfill, applyStats: applyStats, val: val
  };
})();
