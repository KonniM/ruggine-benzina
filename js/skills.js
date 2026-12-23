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
   Tiers 5 to 7 and the branches "cielo" and "isola" are abilities, not numbers. Those that belong to the bike itself are
   optional stats too: magnetAdd (m), airPush (0/1), lid (enemy blows per ride), phoenix (share of hpMax), comboSave (per ride).
   All others live in RB.skills.ride (second half of this file): it listens to the ride's events, core.js starts and ticks
   it, render.js lets it draw. Strong ones work once per ride or have a pause.
   Without any learned node applyStats changes nothing and val gives the neutral value. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var RB = root.RB = root.RB || {};

  var MAX_LEVEL = 90, XP_KNEE = 40, XP_STEP = 600, XP_A = 40, XP_B = 9.5, XP_CAP = 1e6;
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
      desc: { it: 'Chi ha amici non cade da solo.', de: 'Wer Freunde hat, fällt nicht allein.', es: 'Quien tiene amigos no cae solo.' } },
    { id: 'cielo', color: '#a48be2', name: { it: 'Cielo', de: 'Himmel', es: 'Cielo' },
      desc: { it: 'Chi salta con stile guadagna di più.', de: 'Wer mit Stil springt, verdient mehr.', es: 'Quien salta con estilo gana más.' } },
    { id: 'isola', color: '#8cbb52', name: { it: 'Isola', de: 'Insel', es: 'Isla' },
      desc: { it: 'Gli animali dell’isola ti aiutano.', de: 'Die Tiere der Insel helfen dir.', es: 'Los animales de la isla te ayudan.' } }
  ];

  /* per = effect per rank; show(rank) = the numbers for the text ({0}, {1}) */
  function N(id, branch, tier, side, max, need, per, show, name, fx) {
    var corona = tier === 4;
    return { id: id, branch: branch, tier: tier, side: side, max: max, cost: corona ? 2 : 1, need: need, needBranch: corona ? 8 : 0, corona: corona,
      per: per, show: show, name: name, fx: fx, desc: null };
  }
  // an ability: o = {cost, needBranch} differs from the simple tiers; a need may lie in another branch (the tree draws a rope to it)
  function A(id, branch, tier, side, max, need, per, show, name, fx, o) {
    var n = N(id, branch, tier, side, max, need, per, show, name, fx); n.cost = [0, 1, 1, 1, 2, 2, 3, 5][tier]; n.crown = tier === 7;
    n.needBranch = tier === 7 ? 16 : n.needBranch; if (o) for (var k in o) n[k] = o[k]; return n;
  }
  function none() { return []; }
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
      { it: 'Una volta per corsa il colpo che ti distruggerebbe ti lascia {0} di integrità', de: 'Einmal pro Fahrt lässt dir der Treffer, der dich zerstören würde, {0} Zustand', es: 'Una vez por carrera, el golpe que te destruiría te deja {0} de integridad' }),

    // ---- LINGUA, high
    A('pioggia', 'lingua', 5, -1, 2, ['seconda'], 12, function (r) { return ['+' + 12 * r]; },
      { it: 'Pioggia d’oro', de: 'Goldregen', es: 'Lluvia de oro' },
      { it: '3 risposte giuste di fila fanno piovere rottami d’oro: {0} ⚙', de: '3 richtige Antworten nacheinander lassen goldenen Schrott regnen: {0} ⚙', es: '3 respuestas correctas seguidas hacen llover chatarra de oro: {0} ⚙' }),
    A('calma', 'lingua', 5, 1, 2, ['seconda'], 0.8, function (r) { return [dec(0.7 + 0.8 * r) + ' s']; },
      { it: 'Parola che calma', de: 'Beruhigendes Wort', es: 'Palabra que calma' },
      { it: 'Dopo una risposta giusta i nemici si muovono al rallentatore per {0}', de: 'Nach einer richtigen Antwort bewegen sich die Gegner {0} lang in Zeitlupe', es: 'Tras una respuesta correcta los enemigos se mueven a cámara lenta durante {0}' }),
    A('onda_parole', 'lingua', 6, 0, 1, ['pioggia', 'calma'], 40, function () { return ['40']; },
      { it: 'Onda di parole', de: 'Wortwelle', es: 'Ola de palabras' },
      { it: 'Ogni risposta giusta lancia un’onda di lettere: {0} danni a tutti i nemici vicini', de: 'Jede richtige Antwort löst eine Welle aus Buchstaben aus: {0} Schaden für alle Gegner in der Nähe', es: 'Cada respuesta correcta lanza una ola de letras: {0} de daño a todos los enemigos cercanos' }),
    A('drago', 'lingua', 7, 0, 1, ['onda_parole', 'ardore'], 7, function () { return ['7 s']; },
      { it: 'Drago di carta', de: 'Papierdrache', es: 'Dragón de papel' },
      { it: '3 risposte giuste di fila svegliano un drago fatto di pagine: per {0} vola davanti a te e brucia i nemici', de: '3 richtige Antworten nacheinander wecken einen Drachen aus Buchseiten: {0} lang fliegt er vor dir her und verbrennt die Gegner', es: '3 respuestas correctas seguidas despiertan un dragón hecho de páginas: durante {0} vuela delante de ti y quema a los enemigos' }),

    // ---- GUIDA, high
    A('contraccolpo', 'guida', 5, -1, 2, ['contrattempo'], 20, function (r) { return [String(10 + 20 * r)]; },
      { it: 'Contraccolpo', de: 'Gegenschlag', es: 'Contragolpe' },
      { it: 'Una schivata perfetta lancia un fulmine sul nemico più vicino: {0} danni', de: 'Perfektes Ausweichen schleudert einen Blitz auf den nächsten Gegner: {0} Schaden', es: 'Una esquiva perfecta lanza un rayo al enemigo más cercano: {0} de daño' }),
    A('occhio', 'guida', 5, 1, 2, ['contrattempo'], 0.5, function (r) { return [dec(0.5 + 0.5 * r) + ' s']; },
      { it: 'Occhio calmo', de: 'Ruhiger Blick', es: 'Mirada serena' },
      { it: 'Poco prima del grande colpo di un boss tutto rallenta per {0}', de: 'Kurz vor dem großen Schlag eines Bosses wird alles {0} lang langsamer', es: 'Justo antes del gran golpe de un jefe todo va más lento durante {0}' }),
    A('onda', 'guida', 6, 0, 1, ['contraccolpo', 'occhio'], 60, function () { return ['60']; },
      { it: 'Onda d’urto', de: 'Schockwelle', es: 'Onda de choque' },
      { it: 'Quando atterri dopo un salto lungo, la terra trema: {0} danni ai nemici intorno a te', de: 'Wenn du nach einem langen Sprung landest, bebt die Erde: {0} Schaden für die Gegner um dich herum', es: 'Cuando aterrizas tras un salto largo, la tierra tiembla: {0} de daño a los enemigos a tu alrededor' }),
    A('fermo', 'guida', 7, 0, 1, ['onda', 'oro'], 4, function () { return ['25 %', '4 s']; },
      { it: 'Il tempo si ferma', de: 'Die Zeit bleibt stehen', es: 'El tiempo se detiene' },
      { it: 'Una volta per corsa, sotto il {0} di integrità, tutti i nemici restano immobili per {1}. Solo tu continui a guidare', de: 'Einmal pro Fahrt, unter {0} Zustand, stehen alle Gegner {1} lang still. Nur du fährst weiter', es: 'Una vez por carrera, por debajo del {0} de integridad, todos los enemigos se quedan quietos {1}. Solo tú sigues conduciendo' }),

    // ---- OFFICINA, high
    A('calamita', 'officina', 5, -1, 2, ['mani_oro'], 1.2, function (r) { return ['+' + dec(1.2 * r) + ' m']; },
      { it: 'Calamita sotto la sella', de: 'Magnet unterm Sattel', es: 'Imán bajo el sillín' },
      { it: 'Raccogli carburante e rottami da più lontano: {0}', de: 'Du sammelst Treibstoff und Schrott aus größerer Entfernung ein: {0}', es: 'Recoges combustible y chatarra desde más lejos: {0}' }),
    A('gomme', 'officina', 5, 1, 2, ['mani_oro', 'fiamma'], 2, function (r) { return [dec(1 + 2 * r) + ' s']; },
      { it: 'Gomme ardenti', de: 'Brennende Reifen', es: 'Ruedas ardientes' },
      { it: 'Durante la FURIA le ruote lasciano una scia di fuoco che brucia i nemici per {0}', de: 'Während der FURIE hinterlassen die Reifen eine Feuerspur, die {0} lang Gegner verbrennt', es: 'Durante la FURIA las ruedas dejan un rastro de fuego que quema a los enemigos durante {0}' }),
    A('mosca', 'officina', 6, 0, 1, ['calamita', 'gomme'], 14, function () { return ['14', '3 s']; },
      { it: 'Mosca di latta', de: 'Blechfliege', es: 'Mosca de hojalata' },
      { it: 'Una piccola mosca di latta vola con te e spara ai nemici ogni {1}: {0} danni', de: 'Eine kleine Blechfliege fliegt mit dir und schießt alle {1} auf Gegner: {0} Schaden', es: 'Una pequeña mosca de hojalata vuela contigo y dispara a los enemigos cada {1}: {0} de daño' }),
    A('martello', 'officina', 7, 0, 1, ['mosca'], 150, function () { return ['5', '150']; },
      { it: 'Il martello di Ġużè', de: 'Ġużès Hammer', es: 'El martillo de Ġużè' },
      { it: 'Ogni {0} nemici sconfitti un martello gigante cade dal cielo sul nemico più forte: {1} danni', de: 'Nach je {0} besiegten Gegnern fällt ein riesiger Hammer vom Himmel auf den stärksten Gegner: {1} Schaden', es: 'Cada {0} enemigos vencidos un martillo gigante cae del cielo sobre el enemigo más fuerte: {1} de daño' }),

    // ---- CUORE, high
    A('colazione', 'cuore', 5, -1, 2, ['cuore_malta'], 0.01, function (r) { return ['+' + pct(0.005 + 0.01 * r)]; },
      { it: 'Colazione del vincitore', de: 'Siegerfrühstück', es: 'Desayuno del ganador' },
      { it: 'Ogni nemico sconfitto ti ridà {0} di integrità', de: 'Jeder besiegte Gegner gibt dir {0} Zustand zurück', es: 'Cada enemigo vencido te devuelve {0} de integridad' }),
    A('coperchio', 'cuore', 5, 1, 2, ['cuore_malta'], 1, function (r) { return [String(r)]; },
      { it: 'Il coperchio di Nonna', de: 'Nonnas Topfdeckel', es: 'La tapa de Nonna' },
      { it: 'I primi colpi nemici di ogni corsa rimbalzano su un coperchio: {0}', de: 'Die ersten Treffer der Gegner prallen bei jeder Fahrt an einem Topfdeckel ab: {0}', es: 'Los primeros golpes enemigos de cada carrera rebotan en una tapa: {0}' }),
    A('brace', 'cuore', 6, 0, 1, ['colazione', 'coperchio'], 0.35, function () { return ['35 %']; },
      { it: 'Ultima brace', de: 'Letzte Glut', es: 'Última brasa' },
      { it: 'Una volta per corsa, sotto il {0} di integrità, la FURIA parte da sola', de: 'Einmal pro Fahrt startet die FURIE unter {0} Zustand von selbst', es: 'Una vez por carrera, por debajo del {0} de integridad, la FURIA empieza sola' }),
    A('fenice', 'cuore', 7, 0, 1, ['brace', 'seconda'], 0.4, function () { return ['40 %']; },
      { it: 'Fenice', de: 'Phönix', es: 'Fénix' },
      { it: 'Una volta per corsa, dopo un incidente, rinasci dal fuoco con {0} di integrità. Le fiamme bruciano i nemici vicini', de: 'Einmal pro Fahrt stehst du nach einem Unfall mit {0} Zustand aus dem Feuer wieder auf. Die Flammen verbrennen die Gegner in der Nähe', es: 'Una vez por carrera, tras un accidente, renaces del fuego con {0} de integridad. Las llamas queman a los enemigos cercanos' }),

    // ---- CIELO
    A('applauso', 'cielo', 1, 0, 3, [], 1, function (r) { return ['+' + r]; },
      { it: 'Applauso', de: 'Applaus', es: 'Aplauso' },
      { it: '{0} ⚙ per ogni combo di trick che incassi', de: '{0} ⚙ für jede Trick-Kombo, die du kassierst', es: '{0} ⚙ por cada combo de trucos que cobras' }),
    A('brivido', 'cielo', 2, -1, 2, ['applauso'], 0.04, function (r) { return ['+' + pct(0.04 * r)]; },
      { it: 'Brivido', de: 'Nervenkitzel', es: 'Escalofrío' },
      { it: 'Quando sfiori un nemico senza toccarlo, la FURIA si carica: {0}', de: 'Wenn du knapp an einem Gegner vorbeifährst, lädt sich die FURIE auf: {0}', es: 'Cuando pasas rozando a un enemigo sin tocarlo, la FURIA se carga: {0}' }),
    A('rete', 'cielo', 2, 1, 2, ['applauso'], 1, function (r) { return [String(r)]; },
      { it: 'Rete di sicurezza', de: 'Sicherheitsnetz', es: 'Red de seguridad' },
      { it: 'Combo perse che ti pagano lo stesso, in ogni corsa: {0}', de: 'Verlorene Kombos, die sich trotzdem auszahlen, pro Fahrt: {0}', es: 'Combos perdidos que te pagan igual, en cada carrera: {0}' }),
    A('scintille', 'cielo', 3, 0, 2, ['brivido', 'rete'], 15, function (r) { return [String(15 * r)]; },
      { it: 'Scintille', de: 'Funkenflug', es: 'Chispas' },
      { it: 'Ogni giro completo in aria lancia scintille sui nemici sotto di te: {0} danni', de: 'Jede volle Drehung in der Luft wirft Funken auf die Gegner unter dir: {0} Schaden', es: 'Cada vuelta completa en el aire lanza chispas a los enemigos debajo de ti: {0} de daño' }),
    A('doppio', 'cielo', 4, 0, 1, ['scintille'], 1, none,
      { it: 'Doppio salto', de: 'Doppelsprung', es: 'Doble salto' },
      { it: 'In aria tocca due volte il gas: la bici riceve una seconda spinta verso l’alto, una volta per salto', de: 'Tippe in der Luft zweimal aufs Gas: Das Rad bekommt einmal pro Sprung einen zweiten Stoß nach oben', es: 'En el aire toca dos veces el gas: la bici recibe un segundo empujón hacia arriba, una vez por salto' }, { needBranch: 5 }),
    A('vento', 'cielo', 5, 0, 2, ['doppio'], 1.6, function (r) { return ['+' + Math.round((0.6 + 1.6 * r) * 3.6) + ' km/h']; },
      { it: 'Vento in coda', de: 'Rückenwind', es: 'Viento de cola' },
      { it: 'Un atterraggio perfetto ti spinge in avanti: {0}', de: 'Eine perfekte Landung schiebt dich nach vorn: {0}', es: 'Un aterrizaje perfecto te empuja hacia delante: {0}' }),
    A('cometa', 'cielo', 6, 0, 1, ['vento', 'catena'], 45, function () { return ['45']; },
      { it: 'Cometa', de: 'Komet', es: 'Cometa' },
      { it: 'Dopo un giro completo atterri come una cometa: una fiamma corre in avanti sulla strada, {0} danni', de: 'Nach einer vollen Drehung landest du wie ein Komet: Eine Flamme rast über die Straße nach vorn, {0} Schaden', es: 'Tras una vuelta completa aterrizas como una cometa: una llama corre hacia delante por el suelo, {0} de daño' }),
    A('stelle', 'cielo', 7, 0, 1, ['cometa'], 40, function () { return ['3', '40']; },
      { it: 'Notte di San Lorenzo', de: 'Sternschnuppennacht', es: 'Noche de San Lorenzo' },
      { it: 'Una combo da {0} trick o più fa cadere stelle cadenti sui nemici: {1} danni ciascuna. Le altre stelle lasciano rottami', de: 'Eine Kombo aus {0} oder mehr Tricks lässt Sternschnuppen auf die Gegner fallen: je {1} Schaden. Die übrigen Sterne bringen Schrott', es: 'Un combo de {0} trucos o más hace caer estrellas fugaces sobre los enemigos: {1} de daño cada una. Las demás estrellas dejan chatarra' }, { needBranch: 11 }),

    // ---- ISOLA
    A('fortuna', 'isola', 1, 0, 3, [], 2, function (r) { return ['+' + 2 * r]; },
      { it: 'Mano fortunata', de: 'Glückliche Hand', es: 'Mano con suerte' },
      { it: '{0} ⚙ in ogni cassa che trovi', de: '{0} ⚙ in jeder Kiste, die du findest', es: '{0} ⚙ en cada caja que encuentras' }),
    A('api', 'isola', 2, -1, 2, ['fortuna'], 12, function (r) { return [String(12 * r)]; },
      { it: 'Api di Malta', de: 'Maltas Bienen', es: 'Abejas de Malta' },
      { it: 'Quando un nemico ti colpisce, le api lo pungono: {0} danni', de: 'Wenn dich ein Gegner trifft, stechen ihn die Bienen: {0} Schaden', es: 'Cuando un enemigo te golpea, las abejas le pican: {0} de daño' }),
    A('miele', 'isola', 2, 1, 2, ['fortuna'], 0.03, function (r) { return ['+' + pct(0.03 * r)]; },
      { it: 'Miele di timo', de: 'Thymianhonig', es: 'Miel de tomillo' },
      { it: 'Il carburante che raccogli ti ridà anche integrità: {0}', de: 'Eingesammelter Treibstoff gibt dir auch Zustand zurück: {0}', es: 'El combustible que recoges también te devuelve integridad: {0}' }),
    A('merlo', 'isola', 3, 0, 2, ['api', 'miele'], 1, function (r) { return [String(r)]; },
      { it: 'Uccello blu', de: 'Blauer Vogel', es: 'Pájaro azul' },
      { it: 'In ogni corsa l’uccello blu di Malta porta via nemici piccoli: {0}', de: 'Bei jeder Fahrt trägt der blaue Vogel von Malta kleine Gegner fort: {0}', es: 'En cada carrera el pájaro azul de Malta se lleva enemigos pequeños: {0}' }),
    A('gatto', 'isola', 4, 0, 1, ['merlo'], 8, function () { return ['8 s']; },
      { it: 'Gatto sul portapacchi', de: 'Katze auf dem Gepäckträger', es: 'Gato en el portaequipajes' },
      { it: 'Un gatto viaggia con te. Ogni {0} ferma con la zampa un colpo che sta per arrivare', de: 'Eine Katze fährt mit dir. Alle {0} schlägt sie mit der Pfote ein Geschoss weg, das dich treffen würde', es: 'Un gato viaja contigo. Cada {0} para con la pata un disparo que está a punto de llegar' }, { needBranch: 5 }),
    A('fuochi', 'isola', 5, 0, 2, ['gatto'], 45, function (r) { return [r > 1 ? '3' : '4', '45']; },
      { it: 'Fuochi della festa', de: 'Festfeuerwerk', es: 'Fuegos de la fiesta' },
      { it: 'Ogni {0} nemici sconfitti l’ultimo esplode in fuochi d’artificio: {1} danni ai nemici vicini', de: 'Nach je {0} besiegten Gegnern explodiert der letzte als Feuerwerk: {1} Schaden für die Gegner daneben', es: 'Cada {0} enemigos vencidos el último estalla en fuegos artificiales: {1} de daño a los enemigos cercanos' }),
    A('capre', 'isola', 6, 0, 1, ['fuochi', 'ardore'], 40, function () { return ['6', '40']; },
      { it: 'Capre in corsa', de: 'Ziegen im Galopp', es: 'Cabras al galope' },
      { it: 'Quando parte la FURIA, {0} capre corrono davanti a te e travolgono i nemici: {1} danni ciascuna', de: 'Wenn die FURIE startet, rennen {0} Ziegen vor dir her und rammen die Gegner: je {1} Schaden', es: 'Cuando empieza la FURIA, {0} cabras corren delante de ti y embisten a los enemigos: {1} de daño cada una' }),
    A('gigante', 'isola', 7, 0, 1, ['capre', 'amici'], 0.1, function () { return ['10 %']; },
      { it: 'La mano della gigante', de: 'Die Hand der Riesin', es: 'La mano de la giganta' },
      { it: 'Una volta per corsa la gigante di Gozo batte la mano a terra: i nemici piccoli volano via, un boss perde il {0} della vita', de: 'Einmal pro Fahrt schlägt die Riesin von Gozo mit der Hand auf den Boden: Kleine Gegner fliegen weg, ein Boss verliert {0} seines Lebens', es: 'Una vez por carrera la giganta de Gozo golpea el suelo con la mano: los enemigos pequeños salen volando, un jefe pierde el {0} de su vida' }, { needBranch: 11 })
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
  // up to level 40 every step is longer than the last; from there on they all are XP_STEP (level 40 stays where it always was)
  function xpFor(level) {
    var k = Math.max(0, Math.min(MAX_LEVEL, level | 0) - 1), q = Math.min(k, XP_KNEE - 1);
    return k <= 0 ? 0 : Math.round((XP_A * q + XP_B * q * q) / 5) * 5 + (k - q) * XP_STEP;
  }
  function levelAt(xp) { var l = 1; while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++; return l; }
  function pointsAt(level) { if (RB.openAll) return nodes.reduce(function (q, n) { return q + n.max * n.cost; }, 0);      // …/?alles: enough for the whole tree
    return (level - 1) + 2 * Math.floor(level / 5); }     // one per level, three on every fifth (never fewer than in older versions)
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
    if (rank('calamita')) o.magnetAdd = p('calamita');
    if (rank('doppio')) o.airPush = 1;
    if (rank('coperchio')) o.lid = rank('coperchio');
    if (rank('fenice')) o.phoenix = byId.fenice.per;
    if (rank('rete')) o.comboSave = rank('rete');
    return o;
  }

  RB.skills = {
    MAX_LEVEL: MAX_LEVEL, XP: XP, branches: branches, nodes: nodes,
    branch: function (id) { return branches.filter(function (b) { return b.id === id; })[0] || null; },
    node: function (id) { return has(byId, id) ? byId[id] : null; },
    xpFor: xpFor, levelAt: levelAt, pointsAt: pointsAt, info: info, rank: rank,
    branchPoints: function (b) { return pointsIn(data().nodes, b); },
    gain: gain, award: award, status: status, canLearn: canLearn, learn: learn, effectText: effectText,
    resetCost: resetCost, reset: reset, normalize: normalize, backfill: backfill, applyStats: applyStats, val: val
  };
})();

/* RB.skills.ride — the abilities of the tree that act during a ride.
     start(session)          core.js, when a ride begins (keeps the learned ranks for this ride)
     tick(session, dt, rdt)  core.js, after enemies and tricks (dt = game seconds, rdt = real seconds)
     draw(ctx, view)         render.js, world metres, y up, behind the bike
   Nothing learned = nothing runs. Enemies are reached through the small helpers of enemies.js (hit, bossHit, take, bolt,
   boom, still), so armour, phases and rewards stay in one place. No ability moves the bike over a level or its gates. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB, K = RB.skills;
  if (!K || !RB.bus) return;
  var TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, abs = Math.abs;
  var S = null, X = {}, any = false;             // the ride, the learned ranks, is there anything to do at all
  var chain = { right: 0, hammer: 0, festa: 0 };  // these counts go on over several rides ("every 5 enemies")
  var bits = [], fx = [], U = {};                // small pieces, bigger shows, per-ride state

  function rk(id) { return X[id] || 0; }
  function col(id) { var n = K.node(id), b = n && K.branch(n.branch); return b ? b.color : '#ffd34d'; }
  function lang() { var s = RB.save && RB.save.settings, l = s && s.learn; return l === 'de' || l === 'es' ? l : 'it'; }
  function sfx(n) { if (RB.audio && RB.audio.sfx) { try { RB.audio.sfx(n); } catch (e) { /* no sound is no reason to stop */ } } }
  function float(t, x, y, c) { if (RB.render && RB.render.floatText) RB.render.floatText(t, x, y, c); }
  function shake(n) { if (RB.render && RB.render.shake) RB.render.shake(n); }
  function rnd(a, b) { return a + (b - a) * Math.random(); }
  function live() { var g = RB.game; return any && S && g && g.session === S && !S.over && !S.sim.state.crashed ? S : null; }
  function mgr() { return S && S.enemies && !S.enemies.destroyed && S.enemies.hit ? S.enemies : null; }
  function st() { return S.sim.state; }
  function ground(x, d) { var g = S.sim.groundY ? S.sim.groundY(x) : null; return typeof g === 'number' && isFinite(g) ? g : d; }
  function mid(e) { return e.y + (e.y0 + e.y1) * 0.5; }
  function name(id, dy) { var s = st(); float(K.node(id).name[lang()] + '!', s.x, s.y + (dy || 2.7), col(id)); }
  // enemies between x+a and x+b, nearest first; kind: 'small' = without bosses
  function foes(a, b, kind) {
    var m = mgr(), out = [], s = st(), i, e; if (!m) return out;
    for (i = 0; i < m.list.length; i++) { e = m.list[i]; if (!e.dead && !e.carried && e.st !== 'retreat' && !(kind === 'small' && e.boss) && e.x > s.x + a && e.x < s.x + b) out.push(e); }
    return out.sort(function (p, q) { return abs(p.x - s.x) - abs(q.x - s.x); });
  }
  // dmg for a small enemy, share of its life for a boss
  function strike(e, dmg, share) { var m = mgr(); if (!m || e.dead) return 0; return e.boss ? m.bossHit(share || 0) : m.hit(e, dmg, 'skill'); }
  function bit(kind, x, y, vx, vy, life, size, c, o) {
    if (bits.length > 90) bits.shift();
    var b = { k: kind, x: x, y: y, vx: vx, vy: vy, t: 0, life: life, s: size, c: c, g: 9, r: rnd(0, TAU), w: rnd(-7, 7), ch: null }; if (o) for (var i in o) b[i] = o[i];
    bits.push(b); return b;
  }
  function burst(x, y, n, cols, sp, o) { for (var i = 0; i < n; i++) { var a = i / n * TAU + rnd(-0.2, 0.2), v = sp * rnd(0.6, 1.1); bit('spark', x, y, cos(a) * v, sin(a) * v, rnd(0.4, 0.8), rnd(0.07, 0.13), cols[i % cols.length], o); } }
  function show(k, o) { o.k = k; o.t = 0; fx.push(o); return o; }
  function pay(n, x, y, c) { S.scrap += n; float('+' + n + ' ⚙', x, y, c || '#ffd34d'); sfx('scrap'); }

  function start(s) {
    S = s; X = {}; any = false; bits.length = 0; fx.length = 0;
    K.nodes.forEach(function (n) { var r = K.rank(n.id); if (r > 0) { X[n.id] = r; if (n.tier > 4 || n.branch === 'cielo' || n.branch === 'isola') any = true; } });
    U = { fly: 1.5, cat: 1, paw: 0, spin: 0, air: false, wave: 0, bees: 0, star: 0, birds: rk('merlo'), trailX: null, still: false, brace: false, giant: false, last: null, festa: null };
  }

  // ------------------------------------------------------------------ what happens when
  var ON = {
    quizResult: function (e) {
      var s = st(); if (!e.correct) { chain.right = 0; return; }
      chain.right++;
      if (rk('calma') && S.sim.goldenHour) { S.sim.goldenHour((s.golden || 0) + 0.7 + 0.8 * rk('calma')); name('calma', 3.4); }
      if (rk('onda_parole')) { show('words', { x: s.x, y: s.y + 0.6, r: 0, hit: [], life: 0.75 }); name('onda_parole'); sfx('chalk'); }
      if (chain.right % 3 === 0) {
        if (rk('pioggia')) { show('rain', { n: 18, next: 0, life: 1.8 }); pay(12 * rk('pioggia'), s.x, s.y + 2.2); name('pioggia', 4.2); sfx('bigwin'); }
        if (rk('drago')) { show('dragon', { life: 7, pts: [], bite: 0 }); name('drago', 5); sfx('bookslam'); }
      }
    },
    dodgePerfect: function () {
      if (!rk('contraccolpo')) return; var e = foes(-18, 26)[0], s = st(), m = mgr(); if (!e) return;
      m.bolt(s.x + 0.4, s.y + 0.9, e.x, mid(e), '#ffd98a', 0.4); m.boom(e.x, mid(e), 1.4, 'spark'); strike(e, 10 + 20 * rk('contraccolpo'), 0.006 * rk('contraccolpo')); name('contraccolpo'); sfx('tesla');
    },
    dodgeCue: function (e) {
      if (e.phase !== 'now' || !rk('occhio') || !RB.game.slowmo) return;
      RB.game.slowmo(0.5 + 0.5 * rk('occhio'), 0.4); show('eye', { life: 0.5 + 0.5 * rk('occhio'), real: true }); sfx('timeSlow');
    },
    land: function (e) {
      var s = st(), m = mgr(), air = +e.airTime || 0, q = +e.quality || 0, gy = ground(e.x, e.y - 0.6);
      if (rk('onda') && air >= 0.9 && q >= 0.3 && U.wave <= 0) {
        U.wave = 3; show('quake', { x: e.x, y: gy, life: 0.7 }); shake(9); sfx('land'); sfx('hammer');
        if (m) m.boom(e.x, gy + 0.3, 3.2, 'ring');
        foes(-7, 7).forEach(function (o) { if (o.y < gy + 5) strike(o, 60, 0.006); }); name('onda');
      }
      if (rk('vento') && q >= 0.9 && air > 0.7 && !e.turbo && S.sim.nudge) { S.sim.nudge(0.6 + 1.6 * rk('vento')); show('gust', { life: 0.7 }); sfx('boostsoft'); name('vento', 2.2); }
      if (rk('cometa') && q >= 0.4 && Math.abs(+e.rotation || 0) > 5.6) { show('comet', { x: e.x, v: max(8, s.vx) + 14, run: 0, hit: [], life: 1.1 }); sfx('flamesweep'); name('cometa', 3.2); }
    },
    comboEnd: function (e) {
      var s = st(); if (rk('applauso') && e.scrap > 0) pay(rk('applauso'), s.x + 1, s.y + 3.8, col('applauso'));
      if (rk('stelle') && e.count >= 3 && U.star <= 0) {
        U.star = 6; var f = foes(-10, 28), i, idle = 0;
        for (i = 0; i < 7; i++) { if (!f[i]) idle++; show('star', { e: f[i] || null, x: f[i] ? f[i].x : s.x + rnd(3, 20), wait: i * 0.13, life: 0.75 + i * 0.13 }); }
        if (idle) S.scrap += idle; name('stelle', 4.4); sfx('win');
      }
    },
    comboSaved: function () { var s = st(); show('net', { x: s.x, y: s.y, life: 0.9 }); name('rete', 3.4); },
    nearMiss: function (e) { if (rk('brivido') && RB.game.furyAdd) { RB.game.furyAdd(0.04 * rk('brivido'), 'skill'); burst(e && e.x || st().x, (e && e.y || st().y) + 0.6, 5, ['#ff7a3a', '#ffd98a'], 3); } },
    enemyKilled: function (e) {
      var o = e.enemy; if (!o || o.boss) return;
      chain.hammer++; if (rk('martello') && chain.hammer % 5 === 0) U.hammer = true;
      if (rk('colazione') && S.sim.heal) { S.sim.heal((0.005 + 0.01 * rk('colazione')) * st().hpMax, 0); bit('heart', st().x, st().y + 1.4, 0, 1.6, 0.8, 0.28, '#ff6d7c', { g: 0, w: 0, r: 0 }); }
      if (rk('fuochi') && ++chain.festa % (rk('fuochi') > 1 ? 3 : 4) === 0) U.festa = { x: e.x, y: e.y };     // in the next tick, so that kills never nest
    },
    playerHit: function () {
      if (!rk('api') || U.bees > 0) return; var e = foes(-16, 18)[0]; if (!e) return;
      U.bees = 2; show('bees', { e: e, x: st().x, y: st().y + 1, life: 1.1 }); sfx('propeller');
    },
    pickup: function (e) {
      var o = e.obj || {}, s = st(), d = Math.hypot((o.x || 0) - s.x, (o.y || 0) - s.y);
      if (rk('miele') && o.type === 'fuel' && S.sim.heal) { S.sim.heal(0.03 * rk('miele') * s.hpMax, 0); for (var i = 0; i < 4; i++) bit('drop', s.x + rnd(-0.5, 0.5), s.y + 1.2, rnd(-0.6, 0.6), rnd(1, 2), 0.7, 0.13, '#f0a020'); }
      if (rk('calamita') && d > 1.15) show('pull', { x: o.x, y: o.y, gold: o.type !== 'fuel', life: 0.22 });
    },
    crate: function () { if (rk('fortuna')) pay(2 * rk('fortuna'), st().x, st().y + 3, col('fortuna')); },
    furyStart: function () {
      if (!rk('capre')) return; var s = st();
      for (var i = 0; i < 6; i++) show('goat', { x: s.x - 2.5 - i * 1.3, v: 9 + rnd(0, 2.5), i: i, hit: [], y: null, hop: 0, life: 5 });
      name('capre', 3.6); sfx('unlock');
    },
    lid: function (e) { show('lid', { x: e.x, y: e.y, life: 0.6 }); name('coperchio', 2.4); sfx('clank'); },
    airPush: function (e) { show('push', { x: e.x, y: e.y - 0.5, life: 0.5 }); sfx('boostsoft'); },
    phoenix: function (e) {
      show('phoenix', { life: 1.5 }); shake(10); sfx('timeFast'); name('fenice', 3.4); burst(e.tx, e.ty + 0.5, 16, ['#ffe9a8', '#ffb347', '#ff6a1a'], 8);
      foes(-10, 12).forEach(function (o) { strike(o, 60, 0.02); o.burn = max(o.burn || 0, 2); o.burnDps = max(o.burnDps || 0, 14); });
    }
  };
  Object.keys(ON).forEach(function (k) { RB.bus.on(k, function (e) { if (live()) { try { ON[k](e || {}); } catch (err) { if (root.console) root.console.error('[skill]', k, err); } } }); });

  // ------------------------------------------------------------------ every frame
  function wrap(a) { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; }
  function tick(s, dt, rdt) {
    if (s !== S || !any) return;
    var q = st(), m = mgr(), i, b, on = !!live() && !q.finished;
    for (i = bits.length - 1; i >= 0; i--) { b = bits[i]; b.t += dt; if (b.t >= b.life) { bits.splice(i, 1); continue; } b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.w * dt; }
    for (i = fx.length - 1; i >= 0; i--) { b = fx[i]; b.t += b.real ? (rdt || dt) : dt; if (STEP[b.k] && on) STEP[b.k](b, dt, m, q); if (b.t >= b.life) { if (END[b.k] && on) END[b.k](b, m, q); fx.splice(i, 1); } }
    if (!on || !m) return;
    if (U.wave > 0) U.wave -= dt; if (U.bees > 0) U.bees -= dt; if (U.star > 0) U.star -= dt; if (U.paw > 0) U.paw -= dt;
    // a full turn in the air throws sparks
    if (rk('scintille')) {
      if (q.airborne) { if (!U.air) { U.air = true; U.spin = 0; } else U.spin += wrap(q.angle - U.ang); if (abs(U.spin) > TAU - 0.4) { U.spin -= TAU * (U.spin > 0 ? 1 : -1); sparks(q); } } else U.air = false;
      U.ang = q.angle;
    }
    if (U.festa) { b = U.festa; U.festa = null; festa(b); }
    var fury = S.fury && S.fury.active, hpk = q.hp / max(1, q.hpMax);
    // burning tyres: one patch every 1.5 m
    if (rk('gomme') && fury && !q.airborne) { if (U.trailX === null || abs(q.x - U.trailX) > 1.5) { U.trailX = q.x; b = ground(q.x - 0.7, null); if (b !== null) show('fire', { x: q.x - 0.7, y: b, life: 1 + 2 * rk('gomme'), seed: q.x }); } } else U.trailX = null;
    if (rk('mosca')) { U.fly -= dt; if (U.fly <= 0) { b = foes(-10, 22)[0]; if (b) { U.fly = 3; m.bolt(q.x - 0.9 + sin(q.t * 2) * 0.5, q.y + 2.3, b.x, mid(b), '#ffc27a', 0.2); m.boom(b.x, mid(b), 0.6, 'spark'); strike(b, 14, 0.002); sfx('laser'); } else U.fly = 0.2; } }
    if (U.hammer) { b = foes(-4, 24).sort(function (a, c) { return c.hp - a.hp; })[0]; if (b) { U.hammer = false; show('hammer', { e: b, x: b.x, y: b.y, life: 1.15 }); name('martello', 3.6); sfx('whistle'); } }
    if (rk('merlo') && U.birds > 0 && S.time > 4) { b = foes(-9, 15, 'small').filter(light)[0]; if (b) { U.birds--; show('bird', { e: b, x: b.x + 14, y: b.y + 10, x0: b.x + 14, y0: b.y + 10, life: 3.2 }); name('merlo', 3.2); sfx('whistle'); } }
    if (rk('gatto')) cat(dt, m, q);
    if (rk('brace') && !U.brace && hpk < 0.35 && S.fury && !fury) { U.brace = true; S.fury.meter = 1; S.fury.ready = true; if (RB.game.fury()) name('brace', 3.2); else U.brace = false; }
    if (rk('fermo') && !U.still && hpk < 0.25 && !m.dodgeCue && foes(-20, 40).length) { U.still = true; m.still = 4; show('clock', { life: 4 }); name('fermo', 3.2); sfx('timeSlow'); }
    if (rk('gigante') && !U.giant && m.dodgeCue === null) {
      var boss = m.boss && !m.boss.dead && m.boss.st !== 'intro' && m.boss.st !== 'stagger' && m.boss.st !== 'morph' ? m.boss : null, f = S.def.boss ? [] : foes(-2, 22, 'small'), late = q.x > (S.level.finishX || 1e9) * 0.55;
      if (boss && boss.hp < boss.hpMax * 0.5 && abs(boss.x - q.x) < 24) f = [boss]; else if (f.length < (late ? 1 : 3)) f = [];
      if (f.length) { U.giant = true; b = 0; f.forEach(function (e) { b += e.x / f.length; }); show('hand', { x: b, y: ground(b, q.y - 0.6), boss: f[0].boss ? f[0] : null, life: 2.2 }); name('gigante', 3.8); sfx('windup'); }
    }
  }
  function light(e) { return !e.def.tower && !e.def.fixed && e.hw < 1.4 && e.type !== 'talpa' && e.type !== 'spora' && e.type !== 'kamikaze' && e.type !== 'tungtung' && !(mgr().tether && mgr().tether.owner === e); }
  function sparks(q) {
    burst(q.x, q.y, 14, ['#fff0c0', '#ffc45a', '#ff8a3a'], 7); sfx('trick');
    foes(-9, 11).forEach(function (e) { if (e.y < q.y + 2) { mgr().bolt(q.x, q.y, e.x, mid(e), '#ffd98a', 0.18); strike(e, 15 * rk('scintille'), 0.002 * rk('scintille')); } });
  }
  function festa(o) {
    var y = max(o.y, st().y) + 3.5, c = [['#ff5a4a', '#ffd98a'], ['#ffd34d', '#fff0c0'], ['#74ddd3', '#a9e4ff']];
    for (var i = 0; i < 3; i++) show('firework', { x: o.x + (i - 1) * 2.4, y: y + (i === 1 ? 1.6 : 0), c: c[i], wait: i * 0.14, life: 1 + i * 0.14 });
    foes(-40, 60).forEach(function (e) { if (abs(e.x - o.x) < 8) strike(e, 45, 0.006); }); name('fuochi', 3.4); sfx('explode');
  }
  // the cat bats away one shot that is about to arrive
  function cat(dt, m, q) {
    if (U.cat > 0) { U.cat -= dt; return; }
    for (var i = 0; i < m.projectiles.length; i++) {
      var p = m.projectiles[i], dx = p.x - q.x, dy = p.y - q.y - 0.6; if (p.from !== 'enemy' || dx * dx + dy * dy > 9 || (p.vx - q.vx) * dx + (p.vy - q.vy) * dy > 0) continue;
      if (p.zone) p.zone.dead = true; m.projectiles.splice(i, 1); m.boom(p.x, p.y, 0.7, 'spark');
      bit('shard', p.x, p.y, -4, 6, 0.8, 0.22, '#8a6a4a'); U.cat = 8; U.paw = 0.45; name('gatto', 2.4); sfx('pop'); return;
    }
  }
  function once(o, e) { if (o.hit.indexOf(e) >= 0) return false; o.hit.push(e); return true; }
  var STEP = {
    words: function (o) { o.r = 16 * min(1, o.t / 0.55); foes(-16, 16).forEach(function (e) { if (abs(e.x - o.x) < o.r && once(o, e)) { strike(e, 40, 0.01); burst(e.x, mid(e), 5, ['#fff6dc', '#5fb3e6'], 4); } }); },
    rain: function (o) { while (o.next < o.n && o.t > o.next * 0.08) { o.next++; var s = st(); bit('coin', s.x + rnd(-3, 7) + s.vx * 0.6, s.y + rnd(5, 7), s.vx * 0.6, -1, 1.5, rnd(0.16, 0.24), '#ffd34d', { floor: true }); } },
    dragon: function (o, dt, m, q) {
      var x = q.x + 4.8 + sin(o.t * 1.7) * 1.6, y = max(q.y, ground(q.x + 5, q.y - 0.6) + 0.6) + 2.4 + sin(o.t * 3.1) * 0.7, u = min(1, o.t / 0.7);
      x = q.x - 3 + (x - q.x + 3) * u; o.x = x; o.y = y; o.pts.unshift(x, y); if (o.pts.length > 56) o.pts.length = 56;
      o.bite -= dt; o.fire = false;
      var f = foes(2, 15); if (f.length && u === 1) { o.fire = true; o.aim = f[0]; if (o.bite <= 0) { o.bite = 0.25; f.slice(0, 3).forEach(function (e) { strike(e, 10, 0.002); e.burn = max(e.burn || 0, 1); e.burnDps = max(e.burnDps || 0, 8); }); if (Math.random() < 0.4) sfx('flamesweep'); } }
    },
    comet: function (o, dt) { o.run += o.v * dt; o.x += o.v * dt; var g = ground(o.x, null); if (g === null || o.run > 18) { o.life = 0; return; } o.y = g; if (!o.lx || o.x - o.lx > 1.1) { o.lx = o.x; show('fire', { x: o.x, y: g, life: 1.1, seed: o.x, soft: true }); } foes(-10, 40).forEach(function (e) { if (abs(e.x - o.x) < e.hw + 1.1 && e.y < g + 4 && once(o, e)) { strike(e, 45, 0.008); e.burn = max(e.burn || 0, 2); e.burnDps = max(e.burnDps || 0, 10); } }); },
    fire: function (o) { if (o.soft) return; var l = mgr() ? mgr().list : []; for (var i = 0; i < l.length; i++) { var e = l[i]; if (!e.dead && !e.def.fly && abs(e.x - o.x) < e.hw + 0.8 && abs(e.y - o.y) < 2) { e.burn = max(e.burn || 0, 0.5); e.burnDps = max(e.burnDps || 0, 22); } } },
    bees: function (o) { if (o.e.dead) { o.life = min(o.life, o.t + 0.3); return; } var u = min(1, o.t / 0.6); o.x += (o.e.x - o.x) * u * 0.4; o.y += (mid(o.e) - o.y) * u * 0.4; if (u === 1 && !o.done) { o.done = true; strike(o.e, 12 * rk('api'), 0.003 * rk('api')); mgr().boom(o.e.x, mid(o.e), 0.6, 'spark'); } },
    star: function (o) { if (o.e && !o.e.dead) o.x = o.e.x; o.y = o.e ? mid(o.e) : ground(o.x, st().y - 0.6); },
    hammer: function (o, dt, m) { if (!o.e.dead) { o.x = o.e.x; o.y = o.e.y; } if (o.t > 0.7 && !o.done) { o.done = true; m.boom(o.x, o.y + 0.5, 3, 'fire'); m.boom(o.x, o.y + 0.2, 3, 'ring'); shake(14); sfx('hammer'); sfx('explode'); strike(o.e, 150, 0.04); } },
    bird: function (o, dt, m, q) {
      var e = o.e, u; if (o.t < 0.9) { if (e.dead) { o.life = o.t; return; } u = o.t / 0.9; o.x = o.x0 + (e.x - o.x0) * u; o.y = o.y0 + (e.y + e.y1 - o.y0) * u * u; if (u > 0.4) e.stun = max(e.stun || 0, 0.5); return; }
      if (!o.held) { if (e.dead) { o.life = o.t; return; } o.held = true; e.carried = true; o.vx = q.vx * 0.7 + 3; sfx('pop'); }
      o.x += o.vx * dt; o.y += (2 + 3.4 * (o.t - 0.9)) * dt; e.x = o.x; e.y = o.y - e.y1; e.vx = o.vx;
    },
    goat: function (o, dt, m, q) {
      o.x += (q.vx + o.v * (o.x < q.x + 6 + o.i * 2 ? 1 : 0.12)) * dt; var g = ground(o.x, null);
      if (g === null) { o.hop = min(1, o.hop + dt * 4); } else { o.hop = max(0, o.hop - dt * 4); o.gy = o.gy == null ? g : o.gy + (g - o.gy) * min(1, dt * 14); }
      o.y = (o.gy == null ? q.y - 0.6 : o.gy) + o.hop * 1.2;
      foes(-12, 30).forEach(function (e) { if (!e.def.fly && abs(e.x - o.x) < e.hw + 0.6 && abs(e.y - o.y) < 3 && once(o, e)) { strike(e, 40, 0.003); m.boom(e.x, mid(e), 0.9, 'dust'); sfx('land'); } });
    },
    hand: function (o, dt, m) {
      if (o.boss && !o.boss.dead && o.t < 0.9) { o.x = o.boss.x; o.y = ground(o.x, o.y); }
      if (o.t > 1 && !o.done) {
        o.done = true; shake(18); sfx('hammer'); sfx('explode'); m.boom(o.x, o.y + 0.4, 4.5, 'dust'); m.boom(o.x, o.y + 0.3, 4.5, 'ring');
        if (o.boss) m.bossHit(0.1); else foes(-40, 60, 'small').forEach(function (e) { if (abs(e.x - o.x) < 13) m.hit(e, 160, 'skill'); });
      }
    }
  };
  var END = {
    bird: function (o, m) { if (o.held && !o.e.dead) m.take(o.e); },
    star: function (o, m) { if (o.e && !o.e.dead) { strike(o.e, 40, 0.004); m.boom(o.x, o.y, 1.4, 'fire'); } else burst(o.x, o.y + 0.2, 6, ['#fff0c0', '#ffd34d'], 4); sfx('softland'); }
  };

  // ------------------------------------------------------------------ painting (metres, y up)
  var g = null;
  function P(a, c) { g.fillStyle = c; g.beginPath(); g.moveTo(a[0], a[1]); for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); g.fill(); }
  function C(x, y, r, c, ry) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry || r, 0, 0, TAU); g.fill(); }
  function L(a, w, c) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.stroke(); }
  function star(x, y, r, a, c) { var p = [], i, q; for (i = 0; i < 10; i++) { q = a + i * TAU / 10; p.push(x + cos(q) * r * (i & 1 ? 0.45 : 1), y + sin(q) * r * (i & 1 ? 0.45 : 1)); } P(p, c); }
  function flame(x, y, w, h, t, s) {
    var a = sin(t * 9 + s) * w * 0.35, f = 0.85 + 0.15 * sin(t * 13 + s * 2);
    P([x - w, y, x - w * 0.7, y + h * 0.42, x + a, y + h * f, x + w * 0.75, y + h * 0.38, x + w, y], '#e0421a');
    P([x - w * 0.6, y, x - w * 0.35, y + h * 0.36, x + a * 0.7, y + h * 0.68 * f, x + w * 0.45, y + h * 0.3, x + w * 0.6, y], '#ff9a2a'); P([x - w * 0.3, y, x + a * 0.4, y + h * 0.4 * f, x + w * 0.3, y], '#ffe9a8');
  }
  function letter(ch, x, y, h, c) { g.save(); g.translate(x, y); g.scale(h / 40, -h / 40); g.font = '800 40px Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = 'rgba(60,20,10,.8)'; g.strokeText(ch, 0, 0); g.fillStyle = c; g.fillText(ch, 0, 0); g.restore(); }
  function fade(o, a) { return max(0, min(1, (o.life - o.t) / (a || 0.3))); }
  var ABC = 'aèbcdefghiùlmnòpqrstuvz';
  var DRAW = {
    words: function (o) { var i, a, n = 22, u = o.t / o.life; for (i = 0; i < n; i++) { a = i / n * TAU + o.t * 0.8; g.globalAlpha = 1 - u * u; letter(ABC[i], o.x + cos(a) * o.r, o.y + sin(a) * o.r * 0.55 + 0.6, 0.95 + (i % 3) * 0.25, i % 3 ? '#fff6dc' : '#8fd0f6'); } },
    dragon: function (o, t) {
      if (o.pts.length < 6) return; var i, n = o.pts.length / 2, a = fade(o, 0.8), x, y, w, nx, ny, d; g.globalAlpha = a;
      for (i = n - 2; i >= 1; i -= 2) {              // the body: one torn page behind the other
        x = o.pts[i * 2] - i * 0.16; y = o.pts[i * 2 + 1] + sin(t * 7 - i * 0.5) * 0.18; w = 0.62 * (1 - i / n * 0.75); nx = sin(t * 5 + i) * 0.12;
        P([x - w * 0.9, y - w * 0.6 + nx, x + w * 0.5, y - w * 0.75, x + w * 0.9, y + w * 0.6 - nx, x - w * 0.5, y + w * 0.8], '#6b3a24'); P([x - w * 0.75, y - w * 0.45 + nx, x + w * 0.42, y - w * 0.6, x + w * 0.74, y + w * 0.5 - nx, x - w * 0.42, y + w * 0.66], i % 4 === 1 ? '#f8ecc8' : '#e8d3a0');
        L([x - w * 0.4, y + w * 0.2, x + w * 0.4, y + w * 0.05], 0.04, '#a5825a'); L([x - w * 0.4, y - w * 0.08, x + w * 0.35, y - w * 0.22], 0.04, '#a5825a');
      }
      x = o.x; y = o.y; d = sin(t * 11) * 0.5;       // wings, then the head
      P([x - 0.9, y + 0.2, x - 2.4, y + 1.6 + d, x - 1.7, y + 0.7 + d * 0.4, x - 2.9, y + 0.8 + d, x - 1.5, y], '#d8bb82'); P([x - 0.7, y + 0.2, x - 1.4, y + 2 + d, x - 1.1, y + 0.9, x - 2, y + 1.5 + d, x - 1.2, y], '#fff6dc');
      P([x - 0.8, y - 0.42, x - 0.6, y + 0.6, x + 0.3, y + 0.62, x + 1.3, y + 0.16, x + 1.25, y - 0.05, x + 0.4, y - 0.12, x + 1, y - 0.4, x + 0.2, y - 0.6], '#6b3a24'); P([x - 0.68, y - 0.3, x - 0.5, y + 0.48, x + 0.26, y + 0.5, x + 1.15, y + 0.12, x + 0.3, y - 0.05, x + 0.1, y - 0.45], '#f8ecc8');
      P([x - 0.5, y + 0.5, x - 1, y + 1.15, x - 0.15, y + 0.6], '#cf5f22'); P([x - 0.05, y + 0.55, x - 0.4, y + 1.1, x + 0.22, y + 0.56], '#cf5f22'); C(x + 0.18, y + 0.27, 0.12, '#2b1709'); C(x + 0.21, y + 0.3, 0.05, '#ffd34d');
      if (o.fire && o.aim) { var ex = o.aim.x - x - 1.1, ey = mid(o.aim) - y, k; for (k = 0; k < 7; k++) { d = ((t * 3 + k / 7) % 1); g.globalAlpha = a * (1 - d * 0.7); C(x + 1.1 + ex * d, y + ey * d + sin(t * 20 + k) * 0.1, 0.16 + d * 0.5, d < 0.3 ? '#ffe9a8' : d < 0.65 ? '#ff9a2a' : '#e0421a'); } }
    },
    eye: function (o, t) { var s = st(), u = min(1, o.t * 5) * fade(o, 0.2), i; g.globalAlpha = 0.75 * u; for (i = 0; i < 12; i++) { var a = i / 12 * TAU + t * 0.4; L([s.x + cos(a) * 2.2, s.y + 0.5 + sin(a) * 2.2, s.x + cos(a) * 2.75, s.y + 0.5 + sin(a) * 2.75], 0.09, '#f6e6c1'); } g.globalAlpha = 0.18 * u; C(s.x, s.y + 0.5, 2.2, '#f0a63a'); },
    quake: function (o) { var u = o.t / o.life, i, x, h, y; g.globalAlpha = 1 - u * 0.8; for (i = -5; i <= 5; i++) { if (!i) continue; x = o.x + i * (0.5 + 1.0 * min(1, u * 2.2)); y = ground(x, o.y); h = sin(min(1, u * 1.6) * Math.PI) * (1.9 - abs(i) * 0.2); P([x - 0.42, y - 0.1, x - 0.2, y + h * 0.8, x + 0.12, y + h, x + 0.45, y - 0.1], '#6b4028'); P([x - 0.3, y - 0.1, x - 0.15, y + h * 0.68, x + 0.05, y + h * 0.84, x + 0.12, y - 0.1], '#d6a25c'); } },
    gust: function (o, t) { var s = st(), i, y, x; g.globalAlpha = fade(o, 0.5) * 0.8; for (i = 0; i < 6; i++) { y = s.y - 0.3 + i * 0.32; x = s.x - 1.2 - ((t * 9 + i * 1.7) % 3); L([x, y, x - 1.6, y + 0.06, x - 2.2, y + 0.02], 0.06, i % 2 ? '#e4d8ff' : '#ffffff'); } },
    comet: function (o, t) { var y = o.y || 0; C(o.x, y + 0.7, 0.95, '#e0421a'); C(o.x + 0.12, y + 0.7, 0.65, '#ff9a2a'); C(o.x + 0.25, y + 0.72, 0.36, '#fff0c0'); for (var i = 1; i < 6; i++) flame(o.x - i * 0.55, y, 0.42 - i * 0.04, 1.7 - i * 0.24, t, i); },
    fire: function (o, t) { g.globalAlpha = fade(o, 0.5) * 0.92; flame(o.x - 0.35, o.y, 0.34, 0.85, t, o.seed); flame(o.x + 0.35, o.y, 0.4, 1.1, t, o.seed + 2); },
    star: function (o) { var u = (o.t - o.wait) / 0.75; if (u < 0) return; var x = o.x - 9 * (1 - u), y = (o.y || st().y) + 13 * (1 - u); g.globalAlpha = 0.5; P([x - 3.4, y + 4.9, x - 0.25, y - 0.1, x + 0.2, y + 0.25], '#ffd98a'); g.globalAlpha = 1; star(x, y, 0.55, u * 6, '#ffb02a'); star(x, y, 0.32, u * 6, '#fff6d8'); },
    net: function (o) { var u = min(1, o.t * 5), i; g.globalAlpha = fade(o, 0.4) * 0.9; for (i = -3; i <= 3; i++) { L([o.x + i * 0.55 * u, o.y - 0.9 + abs(i) * 0.12, o.x + i * 0.42 * u, o.y + 0.1], 0.06, '#e4d8ff'); } for (i = 0; i < 3; i++) L([o.x - 1.7 * u, o.y - 0.45 + i * 0.25, o.x, o.y - 0.85 + i * 0.3, o.x + 1.7 * u, o.y - 0.45 + i * 0.25], 0.06, '#cbb8f0'); },
    bees: function (o, t) { for (var i = 0; i < 9; i++) { var x = o.x + sin(t * 8 + i * 2.1) * 0.75, y = o.y + cos(t * 7 + i * 1.7) * 0.55; g.globalAlpha = fade(o); C(x - 0.02, y + 0.12, 0.09, '#fff6dc', 0.13); C(x, y, 0.13, '#3a2212', 0.1); C(x + 0.03, y, 0.08, '#f2b430', 0.09); } },
    pull: function (o) { var s = st(), u = o.t / o.life; g.globalAlpha = 1 - u; var x = o.x + (s.x - o.x) * u, y = o.y + (s.y + 0.4 - o.y) * u; L([x, y, (x + s.x) / 2, (y + s.y) / 2 + 0.35, s.x, s.y + 0.4], 0.07, '#d8e6ff'); C(x, y, 0.17, o.gold ? '#ffd34d' : '#e0552a'); },
    lid: function (o, t) { var u = o.t / o.life, s = st(); g.save(); g.globalAlpha = fade(o); g.translate(s.x + 1.1 + u * 1.2, s.y + 0.8 + sin(u * Math.PI) * 1.4); g.rotate(1.3 - u * 5); C(0, 0, 0.85, '#4a3a3a', 0.24); C(0, 0.05, 0.8, '#b9c2c4', 0.2); C(-0.2, 0.09, 0.4, '#eef4f2', 0.08); C(0, 0.3, 0.14, '#7a2a1a'); g.restore(); },
    push: function (o) { var u = o.t / o.life, i; g.globalAlpha = 1 - u; for (i = 0; i < 3; i++) { g.strokeStyle = i ? '#cbb8f0' : '#ffffff'; g.lineWidth = 0.1; g.beginPath(); g.ellipse(o.x, o.y - i * 0.35 - u * 0.8, 0.5 + u * 1.3 + i * 0.1, 0.14 + u * 0.2, 0, 0, TAU); g.stroke(); } },
    phoenix: function (o, t) {
      var s = st(), u = min(1, o.t * 2.4), a = fade(o, 0.6), d = sin(t * 9) * 0.35, k; g.globalAlpha = a * 0.92; g.save(); g.translate(s.x, s.y + 0.5); g.scale(u, u);
      for (k = -1; k < 2; k += 2) { P([0, 0, k * 1.3, 1.5 + d, k * 3.1, 2.5 + d, k * 2.7, 1.5 + d, k * 3.3, 1.2 + d, k * 2.3, 0.6, k * 2.6, 0.1, k * 1.2, -0.2], '#d8401a'); P([0, 0.1, k * 1.2, 1.2 + d, k * 2.4, 1.9 + d, k * 1.9, 0.9, k * 1.1, 0.1], '#ff9a2a'); P([0, 0.2, k * 0.9, 0.9 + d, k * 1.5, 1.1 + d, k * 0.9, 0.2], '#ffe9a8'); }
      P([-0.35, 0, -0.2, 1.7, 0.1, 2.15, 0.75, 1.9, 0.35, 1.6, 0.4, 0], '#ff9a2a'); P([-0.1, 2, -0.5, 2.7, 0, 2.3, 0.05, 2.8, 0.2, 2.15], '#ffd34d'); C(0.2, 1.88, 0.07, '#2b1709'); g.restore(); for (k = -2; k < 3; k++) flame(s.x + k * 0.6, ground(s.x + k * 0.6, s.y - 0.6), 0.36, 1.2, t, k);
    },
    hammer: function (o) {
      var u = min(1, o.t / 0.7), y = o.y + 14 * (1 - u * u) + (o.t > 0.7 ? sin(min(1, (o.t - 0.7) * 5) * Math.PI) * 0.5 : 0); g.globalAlpha = o.t > 0.7 ? fade(o, 0.25) : 1;
      if (u < 1) { g.globalAlpha = 0.35 * u; C(o.x, o.y, 1.9 * u, '#2a101a', 0.22); g.globalAlpha = 1; }
      P([o.x + 0.2, y + 1.6, o.x + 0.6, y + 1.7, o.x + 1.5, y + 6.2, o.x + 1.05, y + 6.3], '#6b3a24'); P([o.x + 0.3, y + 1.6, o.x + 0.45, y + 1.65, o.x + 1.32, y + 6.2, o.x + 1.15, y + 6.2], '#c98a4a');
      P([o.x - 1.75, y, o.x + 1.6, y - 0.05, o.x + 1.8, y + 1.75, o.x - 1.6, y + 1.9], '#2b1c20'); P([o.x - 1.6, y + 0.15, o.x + 1.45, y + 0.1, o.x + 1.62, y + 1.6, o.x - 1.45, y + 1.74], '#77716c'); P([o.x - 1.5, y + 1.15, o.x + 1.56, y + 1.05, o.x + 1.62, y + 1.6, o.x - 1.45, y + 1.74], '#b8b0a2'); P([o.x - 1.6, y + 0.15, o.x - 0.9, y + 0.13, o.x - 0.8, y + 1.7, o.x - 1.45, y + 1.74], '#c9843c');
    },
    bird: function (o, t) { var d = sin(t * 16) * 0.8, x = o.x, y = o.y + 0.3; P([x - 0.2, y, x - 1.2, y + 0.7 + d, x - 2.1, y + 0.2 + d, x - 0.8, y - 0.2], '#254a78'); P([x + 0.1, y, x + 0.7, y + 0.9 + d, x + 1.5, y + 0.6 + d, x + 0.6, y - 0.2], '#2f64a0'); P([x - 0.9, y - 0.15, x - 1.7, y - 0.35, x - 0.8, y + 0.18, x + 0.4, y + 0.42, x + 0.95, y + 0.1, x + 0.3, y - 0.35], '#3f7cbc'); P([x - 0.5, y - 0.1, x + 0.5, y - 0.18, x + 0.2, y - 0.34, x - 0.4, y - 0.26], '#8fc0e6'); P([x + 0.85, y + 0.2, x + 1.35, y + 0.05, x + 0.85, y - 0.02], '#e8a23a'); C(x + 0.58, y + 0.16, 0.06, '#1c1014'); },
    goat: function (o, t) {
      if (o.y == null) return; var x = o.x, y = o.y, r = t * 15 + o.i * 1.7, k, c = ['#f1e6d0', '#c89a6a', '#efe0c0', '#8a5f42', '#e6d2ac', '#b98a5e'][o.i], b = abs(sin(r)) * 0.14; g.globalAlpha = fade(o, 0.5); y += b;
      for (k = 0; k < 4; k++) { var lx = x - 0.42 + k * 0.28, a = sin(r + (k & 1 ? 2.6 : 0) + (k > 1 ? 0.6 : 0)) * 0.28; L([lx, y + 0.5, lx + a * 0.5, y + 0.25, lx + a, y - b + 0.02], 0.1, '#4a2f22'); }
      P([x - 0.72, y + 0.5, x - 0.66, y + 0.92, x + 0.3, y + 0.98, x + 0.62, y + 0.76, x + 0.45, y + 0.46, x - 0.3, y + 0.4], '#4a2f22'); P([x - 0.64, y + 0.54, x - 0.58, y + 0.87, x + 0.28, y + 0.92, x + 0.5, y + 0.74, x + 0.38, y + 0.52, x - 0.3, y + 0.47], c); P([x - 0.58, y + 0.87, x + 0.28, y + 0.92, x + 0.4, y + 0.82, x - 0.5, y + 0.76], '#fff3d8');
      P([x + 0.4, y + 0.72, x + 0.52, y + 1.2, x + 0.8, y + 1.26, x + 1.08, y + 1.02, x + 0.98, y + 0.9, x + 0.7, y + 0.86, x + 0.62, y + 0.66], '#4a2f22'); P([x + 0.46, y + 0.76, x + 0.57, y + 1.14, x + 0.78, y + 1.2, x + 1, y + 1.02, x + 0.68, y + 0.92], c); L([x + 0.62, y + 1.2, x + 0.5, y + 1.46, x + 0.28, y + 1.5], 0.08, '#6b4a30'); P([x + 0.88, y + 0.9, x + 0.92, y + 0.68, x + 0.8, y + 0.88], '#fff3d8'); C(x + 0.78, y + 1.08, 0.04, '#1c1014'); P([x - 0.66, y + 0.86, x - 0.86, y + 1.06, x - 0.6, y + 0.94], c);
    },
    firework: function (o) { var u = (o.t - o.wait) / 1; if (u < 0) return; var i, a, r = 3.2 * (1 - Math.pow(1 - u, 3)); g.globalAlpha = 1 - u * u; for (i = 0; i < 16; i++) { a = i / 16 * TAU; var q = r * (i & 1 ? 0.62 : 1), x = o.x + cos(a) * q, y = o.y + sin(a) * q - u * u * 1.2; L([o.x + cos(a) * q * 0.55, o.y + sin(a) * q * 0.55 - u * u * 0.6, x, y], 0.08, o.c[i & 1]); C(x, y, 0.13, '#fff6d8'); } },
    clock: function (o, t) { var s = st(), a = min(1, o.t * 4) * fade(o, 0.5), i, q, y = s.y + 2; g.globalAlpha = 0.16 * a; C(s.x, y, 6.2, '#cfe6ff'); g.globalAlpha = 0.8 * a; for (i = 0; i < 12; i++) { q = i / 12 * TAU; L([s.x + cos(q) * 5.4, y + sin(q) * 5.4, s.x + cos(q) * (i % 3 ? 5.9 : 6.3), y + sin(q) * (i % 3 ? 5.9 : 6.3)], i % 3 ? 0.1 : 0.18, '#f6e6c1'); } q = Math.PI / 2 - o.t / o.life * TAU; L([s.x, y, s.x + cos(q) * 4.6, y + sin(q) * 4.6], 0.14, '#ffd98a'); L([s.x, y, s.x, y + 3], 0.18, '#f6e6c1'); C(s.x, y, 0.22, '#c9843c'); },
    hand: function (o) {
      var u = min(1, o.t), y = o.y + 15 * (1 - u * u * u), x = o.x, i, f; g.globalAlpha = o.t > 1.5 ? fade(o, 0.7) : 1; if (o.t > 1.5) y += (o.t - 1.5) * 6; if (u < 1) { g.globalAlpha = 0.4 * u; C(x, o.y, 4.5 * u, '#2a101a', 0.4); g.globalAlpha = 1; }
      P([x - 1.7, y + 2.4, x - 1.4, y + 16, x + 1.7, y + 16, x + 1.9, y + 2.3], '#7a5334'); P([x - 1.4, y + 2.4, x - 1.1, y + 16, x + 0.7, y + 16, x + 0.6, y + 2.3], '#d9b476'); P([x - 1.75, y + 5, x + 1.95, y + 4.8, x + 1.95, y + 5.7, x - 1.72, y + 5.9], '#b5472a'); P([x - 1.7, y + 5.5, x + 1.95, y + 5.3, x + 1.95, y + 5.7, x - 1.72, y + 5.9], '#ef9a54');
      P([x - 2.9, y + 0.5, x - 2.6, y + 2.2, x - 1.5, y + 3.2, x + 1.9, y + 3.1, x + 2.8, y + 2, x + 2.9, y + 0.4], '#7a5334'); P([x - 2.6, y + 0.7, x - 2.35, y + 2, x - 1.4, y + 2.9, x + 1.5, y + 2.8, x + 1.9, y + 0.6], '#d9b476'); P([x - 2.4, y + 1.7, x - 1.4, y + 2.9, x + 1.5, y + 2.8, x + 1.1, y + 2.3, x - 1.2, y + 2.4], '#f6dfab');
      for (i = 0; i < 4; i++) { f = x - 2.3 + i * 1.5; P([f - 0.7, y, f - 0.75, y + 1.2, f + 0.6, y + 1.25, f + 0.68, y], '#7a5334'); P([f - 0.55, y + 0.12, f - 0.6, y + 1.1, f + 0.3, y + 1.15, f + 0.36, y + 0.1], '#e3c188'); P([f - 0.4, y + 0.1, f - 0.4, y + 0.42, f + 0.2, y + 0.42, f + 0.24, y + 0.1], '#f6e6c1'); }
      P([x + 2.5, y + 1.9, x + 3.9, y + 1.2, x + 4.1, y + 0.2, x + 3.3, y + 0.1, x + 2.4, y + 0.7], '#7a5334'); P([x + 2.5, y + 1.7, x + 3.7, y + 1.1, x + 3.8, y + 0.35, x + 3.2, y + 0.3, x + 2.4, y + 0.9], '#d9b476');
    }
  };
  function drawBit(b) {
    g.globalAlpha = max(0, min(1, (b.life - b.t) * 3)); var x = b.x, y = b.y, r = b.s;
    if (b.k === 'coin') { var w = abs(cos(b.r)); C(x, y, r * max(0.2, w), '#8a5410', r); C(x, y + 0.02, r * 0.78 * max(0.2, w), '#ffd34d', r * 0.78); }
    else if (b.k === 'heart') { C(x - r * 0.42, y + r * 0.3, r * 0.52, b.c); C(x + r * 0.42, y + r * 0.3, r * 0.52, b.c); P([x - r * 0.9, y + r * 0.12, x, y - r, x + r * 0.9, y + r * 0.12], b.c); }
    else if (b.k === 'spark') L([x, y, x - b.vx * 0.05, y - b.vy * 0.05], r, b.c); else if (b.k === 'shard') { g.save(); g.translate(x, y); g.rotate(b.r); P([-r, -r * 0.5, r * 0.8, -r * 0.7, r, r * 0.6, -r * 0.6, r * 0.7], b.c); g.restore(); } else C(x, y, r, b.c);
  }
  function drawCat(q, t) {
    var a = U.paw > 0 ? sin((0.45 - U.paw) / 0.45 * Math.PI) : 0, tail = sin(t * 3) * 0.12; g.save(); g.translate(q.x, q.y); g.rotate(q.angle); g.translate(-0.92, 0.42); g.globalAlpha = 1;
    P([-0.42, 0, 0.36, 0, 0.36, -0.07, -0.42, -0.07], '#4a2f22');                                       // the rack
    L([-0.2, 0.1, -0.5, 0.18, -0.55 + tail, 0.5, -0.4 + tail, 0.66], 0.09, '#4a2414'); L([-0.2, 0.1, -0.5, 0.18, -0.55 + tail, 0.5, -0.4 + tail, 0.66], 0.05, '#e8862e');
    P([-0.3, 0, -0.26, 0.36, -0.02, 0.56, 0.22, 0.36, 0.24, 0], '#4a2414'); P([-0.24, 0.03, -0.2, 0.34, -0.02, 0.5, 0.16, 0.33, 0.18, 0.03], '#e8862e'); P([0, 0.03, 0.02, 0.36, 0.13, 0.3, 0.17, 0.03], '#fbe6c4');
    P([-0.2, 0.62, -0.18, 0.98, -0.04, 0.84, 0.12, 0.84, 0.24, 0.98, 0.28, 0.62, 0.04, 0.46], '#4a2414'); P([-0.15, 0.63, -0.14, 0.9, -0.03, 0.79, 0.11, 0.79, 0.2, 0.9, 0.22, 0.63, 0.04, 0.51], '#f09a3e'); C(0.13, 0.6, 0.08, '#fbe6c4', 0.06); C(0.02, 0.69, 0.035, '#20301a', 0.05); C(0.17, 0.69, 0.035, '#20301a', 0.05); C(0.13, 0.63, 0.025, '#c2503c');
    L([0.14, 0.3, 0.3 + a * 0.35, 0.18 + a * 0.6], 0.13, '#4a2414'); L([0.14, 0.3, 0.3 + a * 0.35, 0.18 + a * 0.6], 0.08, '#f09a3e'); if (a > 0.1) { g.globalAlpha = a; L([0.75, 1.15, 0.95, 0.8, 0.9, 0.5], 0.05, '#fff6dc'); L([0.62, 1.05, 0.78, 0.78, 0.75, 0.55], 0.04, '#fff6dc'); } g.restore();
  }
  function drawFly(q, t) {
    var x = q.x - 0.9 + sin(t * 2) * 0.5, y = q.y + 2.3 + sin(t * 3.3) * 0.22, w = sin(t * 60) > 0 ? 0.42 : 0.2; g.globalAlpha = 0.55; C(x - 0.18, y + 0.3, 0.16, '#e8f6ff', w); C(x + 0.08, y + 0.32, 0.16, '#cfeaff', w); g.globalAlpha = 1;
    C(x, y, 0.38, '#3a2418', 0.26); C(x - 0.03, y + 0.02, 0.32, '#c9843c', 0.2); C(x - 0.08, y + 0.09, 0.18, '#ffd98a', 0.07); L([x - 0.12, y - 0.18, x - 0.12, y + 0.2], 0.04, '#6b3a24'); C(x + 0.32, y + 0.05, 0.18, '#3a2418'); C(x + 0.36, y + 0.07, 0.12, '#74ddd3'); C(x + 0.4, y + 0.11, 0.04, '#ffffff'); L([x + 0.3, y - 0.1, x + 0.62, y - 0.14], 0.08, '#77716c');
  }
  function draw(c, view) {
    if (!any || !S || RB.game.session !== S) return;
    var t = view && view.t || 0, i, q = st(), a = view ? view.x0 - 8 : -1e9, z = view ? view.x1 + 8 : 1e9; g = c; g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (i = 0; i < fx.length; i++) if (DRAW[fx[i].k] && (fx[i].x == null || (fx[i].x > a && fx[i].x < z))) { g.globalAlpha = 1; DRAW[fx[i].k](fx[i], t); }
    for (i = 0; i < bits.length; i++) drawBit(bits[i]);
    if (rk('mosca') && !q.crashed) drawFly(q, t); if (rk('gatto') && !q.crashed) drawCat(q, t);
    g.globalAlpha = 1; g.restore(); g = null;
  }
  K.ride = { start: start, tick: tick, draw: draw, _state: function () { return { on: any, ranks: X, chain: chain, fx: fx, bits: bits, u: U }; } };
})();
