/* story.js — RB.story: the lore of RUGGINE & BENZINA, the cutscene engine (letterboxed, animated canvas
   scenes with typewriter subtitles in the learner's target language), the café hub "Nativos Coffee" in
   Gżira and the story replay list.
   - Plain IIFE, no DOM at load time. Without a DOM (node tests) every hook returns false at once, so
     levels start directly. RB.story.enabled = false switches the automatic scenes off (test harness).
   - Scenes are driven by core's main loop: core calls RB.story.frame(dt) every frame and does not step the
     ride while RB.story.holding() is true (a boss entrance freezes the sim).
   - Save: RB.save.story = {seen:{sceneId:true}}, RB.save.cafe = {buff, cortados, visits, lesson}.
   - All texts are {it, de, es}; the main line follows settings.learn ('it' | 'de' | 'es'), the help line
     is German (Italian when learning German). */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  var HAS_DOM = (typeof document !== 'undefined');
  var PI = Math.PI, TAU = PI * 2, H = 720;

  // =================================================================== small helpers
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t) * (1 - t); }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function esc(s) { return (RB.util && RB.util.esc) ? RB.util.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function log(e) { if (root.console && root.console.error) root.console.error(e); }
  function sfx(n) { try { if (RB.audio && RB.audio.sfx) RB.audio.sfx(n); } catch (e) { } }
  function settings() { return (RB.save && RB.save.settings) || {}; }

  // learner's target language and the matching help language
  function lang() { var l = settings().learn; return (l === 'de' || l === 'es') ? l : 'it'; }
  // T(o) → {main, help, mainLang, helpLang} of a {it, de, es} text (strings pass through)
  function T(o) {
    if (o == null) return { main: '', help: '', mainLang: 'it', helpLang: 'de' };
    if (typeof o === 'string') return { main: o, help: '', mainLang: 'it', helpLang: 'de' };
    var l = lang();
    if (l === 'de') return { main: o.de || o.it || '', help: o.it || '', mainLang: o.de ? 'de' : 'it', helpLang: 'it' };
    if (l === 'es') return { main: o.es || o.it || '', help: o.de || '', mainLang: o.es ? 'es' : 'it', helpLang: 'de' };
    return { main: o.it || o.de || '', help: o.de || '', mainLang: 'it', helpLang: 'de' };
  }
  function M(o) { return T(o).main; }
  function helpShown() { return settings().german !== 'hide'; }
  function pairHTML(o, tag, cls) {
    var p = T(o), t = tag || 'b';
    return '<' + t + '>' + esc(p.main) + '</' + t + '>' + (p.help && helpShown() ? '<span class="st-help' + (cls ? ' ' + cls : '') + '">' + esc(p.help) + '</span>' : '');
  }
  // speech for the main line (italian.js speak() knows 'it' | 'de' | 'es')
  function canSpeak(l) { return l === 'it' || l === 'de' || l === 'es'; }
  function speakMain(o, force) {
    var p = T(o);
    if (!p.main || !RB.italian || !RB.italian.speak) return;
    if (!force && settings().tts === false) return;
    if (!canSpeak(p.mainLang)) return;
    var s = settings(), old = s.tts;
    if (force) s.tts = true;
    try { RB.italian.speak(p.main, 0.95, { lang: p.mainLang, prio: force ? 3 : 1 }); } catch (e) { log(e); }
    if (force) s.tts = old;
  }
  function stopSpeech() { try { if (RB.italian && RB.italian.stopSpeak) RB.italian.stopSpeak(); } catch (e) { } }
  function toast(o, opts) {
    if (!RB.ui || !RB.ui.toast) return;
    var l = lang(), it = o.it, de = o.de;
    if (l === 'es' && o.es) { it = o.es; }                  // ui shows it/de pairs: put the Spanish line first
    try { RB.ui.toast(it, de, opts || { kind: 'info', speak: false }); } catch (e) { log(e); }
  }

  // ------------------------------------------------------------------ save
  function storySave() {
    var s = RB.save || (RB.save = {});
    if (!s.story || typeof s.story !== 'object') s.story = { seen: {} };
    if (!s.story.seen || typeof s.story.seen !== 'object') s.story.seen = {};
    return s.story;
  }
  function isSeen(id) { return !!storySave().seen[id]; }
  function markSeen(id) { storySave().seen[id] = true; persist(); }
  function persist() { try { if (RB.store && RB.store.save) RB.store.save(); } catch (e) { } }
  function cafeSave() {
    var s = RB.save || (RB.save = {});
    if (!s.cafe || typeof s.cafe !== 'object') s.cafe = { buff: null, cortados: 0, visits: 0, lesson: 0 };
    var c = s.cafe;
    if (c.buff !== 'cortado') c.buff = null;
    c.cortados = Math.max(0, c.cortados | 0); c.visits = Math.max(0, c.visits | 0); c.lesson = Math.max(0, c.lesson | 0);
    return c;
  }

  // =================================================================== THE STORY (lore)
  var LORE = {
    title: { it: 'La storia', de: 'Die Geschichte', es: 'La historia' },
    intro: {
      it: 'Una notte d\'agosto il cavo sotto il mare si è rotto: Malta e Gozo sono rimaste al buio. Le navi della benzina non sono più arrivate. La benzina è diventata oro e la ruggine moneta. Dalle discariche e dai porti sono nati i Corsari della Ruggine, guidati dal Gran Corsaro, l\'ex capitano del traghetto di Gozo. Lui tiene l\'ultimo deposito di benzina e il Giunto, il pezzo che può riparare il cavo. Tu hai una bici verde, un motore fatto in casa e un freno solo.',
      de: 'In einer Augustnacht ist das Kabel unter dem Meer gerissen: Malta und Gozo blieben im Dunkeln. Die Tankschiffe kamen nicht mehr. Benzin wurde zu Gold und Rost zu Geld. Aus Schrottplätzen und Häfen entstanden die Rost-Korsaren, angeführt vom Großen Korsaren, dem ehemaligen Kapitän der Gozo-Fähre. Er besitzt das letzte Benzinlager und das Verbindungsstück, das Teil, mit dem man das Kabel reparieren kann. Du hast ein grünes Fahrrad, einen selbstgebauten Motor und nur eine Bremse.',
      es: 'Una noche de agosto, el cable bajo el mar se rompió: Malta y Gozo se quedaron a oscuras. Los barcos de gasolina ya no llegaron. La gasolina se convirtió en oro y el óxido en moneda. De los desguaces y los puertos nacieron los Corsarios del Óxido, guiados por el Gran Corsario, el antiguo capitán del ferry de Gozo. Él tiene el último depósito de gasolina y el Empalme, la pieza que puede arreglar el cable. Tú tienes una bici verde, un motor casero y un solo freno.'
    }
  };
  var WHO = {
    nonna: { it: 'NONNA CARMELA', de: 'NONNA CARMELA', es: 'NONNA CARMELA', col: '#ffd27a' },
    guze: { it: 'ĠUŻÈ', de: 'ĠUŻÈ', es: 'ĠUŻÈ', col: '#7df9ff' },
    boss: { col: '#ff6a4a' }
  };
  var BOSS_ES = {
    boss_pescatore: { name: 'El Pescador Loco', title: 'Capitán del luzzu con ruedas', start: '¡Para, pececito! ¡Entra en mi red!' },
    boss_rottame: { name: 'El Rey de la Chatarra', title: 'Señor de Ta\' Qali', start: '¡Inclínate ante el Rey de la Chatarra!' },
    boss_cavaliere: { name: 'El Caballero Negro', title: 'Último de los caballeros corsarios', start: '¡En guardia! ¡Bájate de la bici y lucha!' },
    boss_tempesta: { name: 'La Bruja de la Tormenta', title: 'Reina del viento de arena', start: '¿Sientes el viento? ¡Vuelve atrás mientras puedas!' },
    boss_gigante: { name: 'El Gigante de Ġgantija', title: 'Guardián de los templos', start: '¡Hombrecito, no despiertes a las piedras!' },
    boss_corsaro: { name: 'El Gran Corsario', title: 'Rey de los Corsarios del Óxido', start: '¡Bienvenido al infierno! ¡Dame todo lo que tienes!' },
    boss_treno: { name: 'El Tren Fantasma', title: 'Locomotora del ferrocarril perdido', start: '¡Chuuu-chuuu! ¡Billete, por favor! ¿No tienes? ¡Entonces eres mi carbón!' },
    boss_elefante: { name: 'El Elefante de Hierro de Għar Dalam', title: 'Guardián de los huesos antiguos', start: 'Mis huesos tienen cien mil años. ¡Los tuyos no!' },
    boss_regina: { name: 'La Reina del Óxido', title: 'Señora del Óxido Madre', start: 'Bienvenido a mi casa. Todo lo que es de hierro, tarde o temprano, es mío.' },
    boss_gabbiere: { name: 'El Vigía del Arca', title: 'Vigía de las Islas Voladoras', start: '¡Te veo, ciclista! ¡Desde aquí arriba lo veo todo!' },
    boss_gladiatori: { name: 'Fe, Esperanza y Caridad', title: 'Los tres biplanos fantasma de 1940', start: 'El óxido nos tiene prisioneros… No podemos parar. ¡Perdónanos!' },
    boss_ammiraglio: { name: 'El Almirante del Arca', title: 'Señor del Cielo de Óxido', start: 'Malta es mía, trozo a trozo. ¡Y tú serás el último trozo!' }
  };
  var BOSS_FB = {
    boss_pescatore: { name: { it: 'Il Pescatore Pazzo', de: 'Der verrückte Fischer' }, title: { it: 'Capitano del luzzu a ruote', de: 'Kapitän des Luzzu auf Rädern' }, start: { it: 'Fermati, pesciolino! Entra nella mia rete!', de: 'Bleib stehen, Fischlein! Komm in mein Netz!' } },
    boss_rottame: { name: { it: 'Il Re dei Rottami', de: 'Der Schrottkönig' }, title: { it: 'Signore di Ta\' Qali', de: 'Herr von Ta\' Qali' }, start: { it: 'Inchinati davanti al Re dei Rottami!', de: 'Verneige dich vor dem Schrottkönig!' } },
    boss_cavaliere: { name: { it: 'Il Cavaliere Nero', de: 'Der Schwarze Ritter' }, title: { it: 'Ultimo dei cavalieri corsari', de: 'Letzter der Korsaren-Ritter' }, start: { it: 'In guardia! Scendi dalla bici e combatti!', de: 'En garde! Steig vom Rad und kämpfe!' } },
    boss_tempesta: { name: { it: 'La Strega della Tempesta', de: 'Die Sturmhexe' }, title: { it: 'Regina del vento di sabbia', de: 'Königin des Sandwinds' }, start: { it: 'Senti il vento? Torna indietro, finché puoi!', de: 'Spürst du den Wind? Kehr um, solange du kannst!' } },
    boss_gigante: { name: { it: 'Il Gigante di Ġgantija', de: 'Der Riese von Ġgantija' }, title: { it: 'Guardiano dei templi', de: 'Wächter der Tempel' }, start: { it: 'Piccolo uomo, non svegliare le pietre!', de: 'Kleiner Mensch, weck die Steine nicht auf!' } },
    boss_corsaro: { name: { it: 'Il Gran Corsaro', de: 'Der Große Korsar' }, title: { it: 'Re dei Corsari della Ruggine', de: 'König der Rost-Korsaren' }, start: { it: 'Benvenuto all\'inferno! Dammi tutto quello che hai!', de: 'Willkommen in der Hölle! Gib mir alles, was du hast!' } },
    boss_treno: { name: { it: 'Il Treno Fantasma', de: 'Der Geisterzug' }, title: { it: 'Locomotiva della ferrovia perduta', de: 'Lokomotive der verlorenen Eisenbahn' }, start: { it: 'Biglietto, prego!', de: 'Fahrkarte, bitte!' } },
    boss_elefante: { name: { it: 'L\'Elefante di Ferro di Għar Dalam', de: 'Der Eiserne Elefant von Għar Dalam' }, title: { it: 'Guardiano delle ossa antiche', de: 'Wächter der uralten Knochen' }, start: { it: 'Le mie ossa hanno centomila anni. Le tue no!', de: 'Meine Knochen sind hunderttausend Jahre alt. Deine nicht!' } },
    boss_regina: { name: { it: 'La Regina della Ruggine', de: 'Die Königin des Rosts' }, title: { it: 'Signora della Ruggine Madre', de: 'Herrin der Rostmutter' }, start: { it: 'Tutto il ferro torna a me.', de: 'Alles Eisen kehrt zu mir zurück.' } },
    boss_gabbiere: { name: { it: 'Il Gabbiere dell\'Arca', de: 'Der Ausguck der Arche' }, title: { it: 'Vedetta delle Isole Volanti', de: 'Späher der schwebenden Inseln' }, start: { it: 'Ti vedo, ciclista! Da quassù vedo tutto!', de: 'Ich sehe dich, Radler! Von hier oben sehe ich alles!' } },
    boss_gladiatori: { name: { it: 'Fede, Speranza e Carità', de: 'Glaube, Hoffnung und Liebe' }, title: { it: 'I tre biplani fantasma del 1940', de: 'Die drei Geister-Doppeldecker von 1940' }, start: { it: 'La ruggine ci tiene prigionieri… Non possiamo fermarci. Perdonaci!', de: 'Der Rost hält uns gefangen … Wir können nicht aufhören. Verzeih uns!' } },
    boss_ammiraglio: { name: { it: 'L\'Ammiraglio dell\'Arca', de: 'Der Admiral der Arche' }, title: { it: 'Padrone del Cielo di Ruggine', de: 'Herr des Rosthimmels' }, start: { it: 'Malta è mia, pezzo per pezzo. E tu sarai l\'ultimo pezzo!', de: 'Malta gehört mir, Stück für Stück. Und du wirst das letzte Stück!' } }
  };
  // name / title / opening taunt of a boss as {it,de,es} (enemies.js wins, Spanish comes from here)
  function bossText(type) {
    var fb = BOSS_FB[type] || BOSS_FB.boss_corsaro, es = BOSS_ES[type] || BOSS_ES.boss_corsaro, info = null;
    try { if (RB.enemies && typeof RB.enemies.info === 'function') info = RB.enemies.info(type); } catch (e) { info = null; }
    var name = (info && info.name) || fb.name, title = (info && info.title) || fb.title;
    var start = (info && info.taunt && info.taunt.start) || fb.start;
    return {
      name: { it: name.it, de: name.de, es: es.name },
      title: { it: title.it, de: title.de, es: es.title },
      start: { it: start.it, de: start.de, es: es.start }
    };
  }
  var BOSS_LEVEL = { boss_pescatore: 'st_pauls_bay', boss_rottame: 'ta_qali', boss_cavaliere: 'birgu', boss_tempesta: 'hal_far', boss_gigante: 'ggantija', boss_corsaro: 'grand_harbour',
    boss_treno: 'galleria_mdina', boss_elefante: 'ghar_dalam_fondo', boss_regina: 'ruggine_madre',
    boss_gabbiere: 'nido_gabbiere', boss_gladiatori: 'cielo_1940', boss_ammiraglio: 'cuore_arca' };
  var BOSS_ORDER = ['boss_pescatore', 'boss_rottame', 'boss_cavaliere', 'boss_tempesta', 'boss_gigante', 'boss_corsaro', 'boss_treno', 'boss_elefante', 'boss_regina',
    'boss_gabbiere', 'boss_gladiatori', 'boss_ammiraglio'];
  var BOSS_BIG = { boss_rottame: 1, boss_tempesta: 1, boss_corsaro: 1, boss_treno: 1, boss_regina: 1, boss_gladiatori: 1, boss_ammiraglio: 1 };
  var VICTORY = { it: 'VITTORIA!', de: 'SIEG!', es: '¡VICTORIA!' };
  function L3(it, de, es) { return { it: it, de: de, es: es }; }

  // =================================================================== SCENES
  // shot: {d (s), paint, p (painter params), who, line {it,de,es}, card {k,t,s}, cam [x0,y0,z0,x1,y1,z1],
  //        flash 0..1, shake 0..1, sfx}
  var SCENES = {};
  var ORDER = [];
  function scene(id, kind, title, shots) { SCENES[id] = { id: id, kind: kind, title: title, shots: shots }; ORDER.push(id); }

  scene('prologue', 'prologue', L3('Prologo: il Grande Blackout', 'Prolog: Der große Blackout', 'Prólogo: el Gran Apagón'), [
    { d: 3.4, paint: 'night_city', p: { off: true }, who: 'nonna', cam: [0, 0, 1.06, -30, 0, 1.0],
      line: L3('Ascolta, tesoro. Una notte d\'agosto, tutta Malta si è spenta.', 'Hör zu, Schatz. In einer Augustnacht ist ganz Malta dunkel geworden.', 'Escucha, cariño. Una noche de agosto, toda Malta se apagó.'),
      card: { k: L3('MALTA · AGOSTO', 'MALTA · AUGUST', 'MALTA · AGOSTO'), t: L3('IL GRANDE BLACKOUT', 'DER GROSSE BLACKOUT', 'EL GRAN APAGÓN') } },
    { d: 3.2, paint: 'cable', who: 'nonna', cam: [-20, 0, 1.0, 20, 0, 1.12], shake: 0.6, sfx: 'explode',
      line: L3('Il cavo sotto il mare, che portava la luce dalla Sicilia, si è rotto.', 'Das Kabel unter dem Meer, das den Strom aus Sizilien brachte, ist gerissen.', 'El cable bajo el mar, que traía la luz desde Sicilia, se rompió.') },
    { d: 3.4, paint: 'tankers', who: 'nonna', cam: [0, 0, 1.0, 0, -10, 1.08],
      line: L3('Poi le navi della benzina non sono più arrivate. La benzina è diventata oro.', 'Dann kamen keine Tankschiffe mehr. Benzin wurde zu Gold.', 'Luego los barcos de gasolina ya no llegaron. La gasolina se convirtió en oro.') },
    { d: 3.4, paint: 'convoy', who: 'nonna', cam: [-60, 0, 1.05, 60, 0, 1.05], shake: 0.25,
      line: L3('E la ruggine è diventata moneta. Così sono nati i Corsari della Ruggine.', 'Und Rost wurde zur Währung. So entstanden die Rost-Korsaren.', 'Y el óxido se convirtió en moneda. Así nacieron los Corsarios del Óxido.'),
      card: { t: L3('I CORSARI DELLA RUGGINE', 'DIE ROST-KORSAREN', 'LOS CORSARIOS DEL ÓXIDO'), s: L3('Corsari Rossi · Ciurma del Sale · Banda della Ruggine · Pirati del Gozo', 'Rote Korsaren · Salz-Crew · Rost-Bande · Gozo-Piraten', 'Corsarios Rojos · Tripulación de la Sal · Banda del Óxido · Piratas de Gozo') } },
    { d: 3.0, paint: 'flags', who: 'nonna', cam: [0, 10, 1.0, 0, -10, 1.1],
      line: L3('Marinai senza nave, bande delle discariche: quattro bande e un solo capo.', 'Seeleute ohne Schiff, Banden vom Schrottplatz: vier Banden und ein einziger Boss.', 'Marineros sin barco, bandas de los desguaces: cuatro bandas y un solo jefe.') },
    { d: 3.8, paint: 'boss', p: { type: 'boss_corsaro', mode: 'pose', noHero: true }, who: 'nonna', cam: [40, 20, 1.12, 0, 0, 1.0], shake: 0.35, flash: 0.5, sfx: 'explode',
      line: L3('Il Gran Corsaro. Era il capitano del traghetto di Gozo. Ora tiene l\'ultimo deposito di benzina.', 'Der Große Korsar. Er war Kapitän der Gozo-Fähre. Jetzt besitzt er das letzte Benzinlager.', 'El Gran Corsario. Era el capitán del ferry de Gozo. Ahora tiene el último depósito de gasolina.'),
      card: { t: L3('IL GRAN CORSARO', 'DER GROSSE KORSAR', 'EL GRAN CORSARIO'), s: L3('Ogni goccia ha un prezzo.', 'Jeder Tropfen hat seinen Preis.', 'Cada gota tiene su precio.') } },
    { d: 3.6, paint: 'workshop', p: { giunto: true }, who: 'guze', cam: [0, 0, 1.0, 20, -10, 1.1], sfx: 'radio',
      line: L3('Qui Ġużè, da Żebbuġ. Il cavo si può riparare! Manca un pezzo: il Giunto. Ce l\'ha il Corsaro.', 'Hier Ġużè, aus Żebbuġ. Das Kabel lässt sich reparieren! Es fehlt ein Teil: das Verbindungsstück. Der Korsar hat es.', 'Aquí Ġużè, desde Żebbuġ. ¡El cable se puede arreglar! Falta una pieza: el Empalme. La tiene el Corsario.') },
    { d: 3.4, paint: 'hero', p: { pan: true }, who: 'nonna', cam: [-80, 0, 1.15, 40, 0, 1.15],
      line: L3('E poi ci sei tu: una bici verde, un motore fatto in casa e niente benzina da pagare.', 'Und dann gibt es dich: ein grünes Fahrrad, einen selbstgebauten Motor und kein Benzin zum Bezahlen.', 'Y luego estás tú: una bici verde, un motor casero y nada de gasolina que pagar.') },
    { d: 3.8, paint: 'brake', who: 'nonna', cam: [0, 0, 1.0, 0, 0, 1.08], flash: 0.35,
      line: L3('Hai un freno solo: il destro è rotto. Ma il coraggio non ti manca. Vai!', 'Du hast nur eine Bremse: Die rechte ist kaputt. Aber Mut hast du genug. Los!', 'Tienes un solo freno: el derecho está roto. Pero valor no te falta. ¡Vamos!'),
      card: { t: 'RUGGINE & BENZINA', s: L3('Malta · Gozo · Comino', 'Malta · Gozo · Comino', 'Malta · Gozo · Comino'), big: true } }
  ]);

  scene('ch1', 'chapter', L3('Capitolo I: Malta del Nord', 'Kapitel I: Maltas Norden', 'Capítulo I: El norte de Malta'), [
    { d: 3.6, paint: 'map', p: { ch: 0 }, cam: [0, 0, 1.0, 0, 0, 1.06],
      line: L3('Capitolo uno. Il nord di Malta: mare, scogliere e strade piene di pirati.', 'Kapitel eins. Maltas Norden: Meer, Klippen und Straßen voller Piraten.', 'Capítulo uno. El norte de Malta: mar, acantilados y carreteras llenas de piratas.'),
      card: { k: L3('CAPITOLO I', 'KAPITEL I', 'CAPÍTULO I'), t: L3('MALTA DEL NORD', 'MALTAS NORDEN', 'EL NORTE DE MALTA') } },
    { d: 3.6, paint: 'duo', p: { a: 'boss_pescatore', b: 'boss_rottame', sky: ['#2a1f3a', '#d9773a'] }, cam: [-20, 0, 1.04, 20, 0, 1.04],
      line: L3('Qui comandano due uomini del Corsaro: il Pescatore Pazzo e il Re dei Rottami.', 'Hier herrschen zwei Männer des Korsaren: der verrückte Fischer und der Schrottkönig.', 'Aquí mandan dos hombres del Corsario: el Pescador Loco y el Rey de la Chatarra.') },
    { d: 3.4, paint: 'nonna', who: 'nonna', cam: [0, 0, 1.0, 10, -6, 1.08], sfx: 'radio',
      line: L3('Io ti parlo alla radio. Tu raccogli il jackfruit, io cucino lo stuffat.', 'Ich spreche mit dir über Funk. Du sammelst Jackfruit, ich koche den Eintopf.', 'Yo te hablo por la radio. Tú recoges la yaca, yo cocino el estofado.') },
    { d: 3.2, paint: 'hero', p: { ride: true, sky: 'dawn' }, who: 'nonna', cam: [0, 0, 1.0, 0, 0, 1.0],
      line: L3('Si parte da Sliema. Il lungomare è tranquillo… per ora.', 'Es geht los in Sliema. Die Promenade ist ruhig … noch.', 'Se empieza en Sliema. El paseo marítimo está tranquilo… por ahora.') }
  ]);
  scene('ch2', 'chapter', L3('Capitolo II: Il Sud Bruciato', 'Kapitel II: Der verbrannte Süden', 'Capítulo II: El Sur Quemado'), [
    { d: 3.6, paint: 'map', p: { ch: 1 }, cam: [0, 0, 1.0, 0, 0, 1.06],
      line: L3('Capitolo due. Il Re dei Rottami ha parlato: il Giunto è andato a sud.', 'Kapitel zwei. Der Schrottkönig hat geredet: Das Verbindungsstück ist im Süden.', 'Capítulo dos. El Rey de la Chatarra habló: el Empalme se fue al sur.'),
      card: { k: L3('CAPITOLO II', 'KAPITEL II', 'CAPÍTULO II'), t: L3('IL SUD BRUCIATO', 'DER VERBRANNTE SÜDEN', 'EL SUR QUEMADO') } },
    { d: 3.0, paint: 'south', cam: [-40, 0, 1.05, 40, 0, 1.05],
      line: L3('Il sud brucia. Poca ombra, poca acqua, tanto vento.', 'Der Süden brennt. Wenig Schatten, wenig Wasser, viel Wind.', 'El sur arde. Poca sombra, poca agua, mucho viento.') },
    { d: 3.8, paint: 'duo', p: { a: 'boss_cavaliere', b: 'boss_tempesta', sky: ['#14101f', '#7a3a2a'] }, cam: [20, 0, 1.04, -20, 0, 1.04], flash: 0.3,
      line: L3('Il Cavaliere Nero guarda le porte di Birgu. La Strega della Tempesta vola su Ħal Far.', 'Der Schwarze Ritter bewacht die Tore von Birgu. Die Sturmhexe fliegt über Ħal Far.', 'El Caballero Negro vigila las puertas de Birgu. La Bruja de la Tormenta vuela sobre Ħal Far.') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1.0, -10, -6, 1.08], sfx: 'radio',
      line: L3('Il sole del sud cuoce le batterie. Torna da me per le riparazioni!', 'Die Südsonne kocht die Akkus. Komm zu mir zum Reparieren!', 'El sol del sur cuece las baterías. ¡Vuelve a verme para las reparaciones!') }
  ]);
  scene('ch3', 'chapter', L3('Capitolo III: Gozo e il Grande Assedio', 'Kapitel III: Gozo und die Große Belagerung', 'Capítulo III: Gozo y el Gran Asedio'), [
    { d: 3.8, paint: 'ferry', cam: [0, 0, 1.0, 30, 0, 1.06],
      line: L3('Capitolo tre. La Strega ha visto la flotta: il Corsaro prepara il Grande Assedio.', 'Kapitel drei. Die Hexe hat die Flotte gesehen: Der Korsar plant die Große Belagerung.', 'Capítulo tres. La Bruja vio la flota: el Corsario prepara el Gran Asedio.'),
      card: { k: L3('CAPITOLO III', 'KAPITEL III', 'CAPÍTULO III'), t: L3('GOZO E IL GRANDE ASSEDIO', 'GOZO UND DIE GROSSE BELAGERUNG', 'GOZO Y EL GRAN ASEDIO') } },
    { d: 3.4, paint: 'convoy', p: { night: true }, cam: [60, 0, 1.05, -60, 0, 1.05], shake: 0.3,
      line: L3('Raduna le bande a Gozo. Vuole prendere Valletta e tutta Malta.', 'Er sammelt die Banden auf Gozo. Er will Valletta und ganz Malta einnehmen.', 'Reúne a las bandas en Gozo. Quiere tomar La Valeta y toda Malta.') },
    { d: 3.2, paint: 'boss', p: { type: 'boss_gigante', mode: 'pose', sil: true, noHero: true }, cam: [0, 20, 1.1, 0, 0, 1.0],
      line: L3('Il Gigante di Ġgantija custodisce la strada dei templi.', 'Der Riese von Ġgantija bewacht den Weg der Tempel.', 'El Gigante de Ġgantija vigila el camino de los templos.') },
    { d: 3.4, paint: 'nonna', who: 'nonna', cam: [0, 0, 1.0, 10, -6, 1.08], sfx: 'radio',
      line: L3('Prendi il traghetto, tesoro. E porta lo stuffat: a Gozo fa freddo la sera.', 'Nimm die Fähre, Schatz. Und nimm den Eintopf mit: Auf Gozo wird es abends kalt.', 'Toma el ferry, cariño. Y lleva el estofado: en Gozo hace frío por la noche.') }
  ]);

  // boss entrances (before the fight) and defeats
  var BOSS_LINES = {
    boss_pescatore: {
      intro: [
        L3('San Pawl il-Baħar. Qui viveva il miglior pescatore dell\'isola.', 'San Pawl il-Baħar. Hier lebte der beste Fischer der Insel.', 'San Pawl il-Baħar. Aquí vivía el mejor pescador de la isla.'),
        L3('Quando la benzina è finita, la sua barca si è fermata.', 'Als das Benzin ausging, blieb sein Boot stehen.', 'Cuando se acabó la gasolina, su barca se paró.'),
        L3('Il Corsaro gli ha promesso gasolio. Ora la sua barca ha le ruote… e pesca biciclette.', 'Der Korsar hat ihm Diesel versprochen. Jetzt hat sein Boot Räder … und er angelt Fahrräder.', 'El Corsario le prometió gasóleo. Ahora su barca tiene ruedas… y pesca bicicletas.')
      ],
      defeat: [
        L3('La rete si strappa. Il luzzu si ferma nella sabbia.', 'Das Netz reißt. Der Luzzu bleibt im Sand stecken.', 'La red se rompe. El luzzu se queda en la arena.'),
        L3('Volevo solo tornare in mare… Il Re dei Rottami sa dov\'è il Giunto.', 'Ich wollte nur zurück aufs Meer … Der Schrottkönig weiß, wo das Verbindungsstück ist.', 'Solo quería volver al mar… El Rey de la Chatarra sabe dónde está el Empalme.'),
        { who: 'nonna', l: L3('Bravo, tesoro! Stasera stuffat doppio.', 'Bravo, Schatz! Heute Abend gibt es doppelt Eintopf.', '¡Bravo, cariño! Esta noche, estofado doble.') }
      ]
    },
    boss_rottame: {
      intro: [
        L3('Ta\' Qali. Il vecchio aeroporto è la discarica più grande di Malta.', 'Ta\' Qali. Der alte Flugplatz ist der größte Schrottplatz Maltas.', 'Ta\' Qali. El viejo aeropuerto es el mayor desguace de Malta.'),
        L3('Qui regna il Re dei Rottami. Pesa ogni bullone: è lui che fa la moneta di ruggine.', 'Hier herrscht der Schrottkönig. Er wiegt jede Schraube: Er macht das Rostgeld.', 'Aquí reina el Rey de la Chatarra. Pesa cada tornillo: él hace la moneda de óxido.'),
        L3('La sua gru ha una palla d\'acciaio. E lui sa dov\'è il Giunto.', 'Sein Kran hat eine Stahlkugel. Und er weiß, wo das Verbindungsstück ist.', 'Su grúa tiene una bola de acero. Y él sabe dónde está el Empalme.')
      ],
      defeat: [
        L3('La gru cade. Piove una montagna di bulloni.', 'Der Kran stürzt. Ein Berg Schrauben regnet herab.', 'La grúa cae. Llueve una montaña de tornillos.'),
        L3('Va bene, va bene! Il Giunto non è qui. Il Corsaro l\'ha portato a sud!', 'Schon gut, schon gut! Das Verbindungsstück ist nicht hier. Der Korsar hat es in den Süden gebracht!', '¡Vale, vale! El Empalme no está aquí. ¡El Corsario se lo llevó al sur!'),
        { who: 'guze', l: L3('Grande! Il nord è libero. Ora il sud: porta acqua e pazienza.', 'Super! Der Norden ist frei. Jetzt der Süden: Nimm Wasser und Geduld mit.', '¡Genial! El norte está libre. Ahora el sur: lleva agua y paciencia.') }
      ]
    },
    boss_cavaliere: {
      intro: [
        L3('Birgu. Prima del blackout lui faceva il cavaliere per i turisti.', 'Birgu. Vor dem Blackout spielte er den Ritter für Touristen.', 'Birgu. Antes del apagón hacía de caballero para los turistas.'),
        L3('Poi ha messo un\'armatura vera. E non l\'ha più tolta.', 'Dann hat er eine echte Rüstung angezogen. Und nie mehr ausgezogen.', 'Luego se puso una armadura de verdad. Y nunca se la quitó.'),
        L3('Combatte con onore: uno contro uno, lancia contro ruota.', 'Er kämpft mit Ehre: einer gegen einen, Lanze gegen Rad.', 'Lucha con honor: uno contra uno, lanza contra rueda.')
      ],
      defeat: [
        L3('Il Cavaliere Nero cade in ginocchio. La lancia è spezzata.', 'Der Schwarze Ritter fällt auf die Knie. Die Lanze ist zerbrochen.', 'El Caballero Negro cae de rodillas. La lanza está rota.'),
        L3('Hai vinto con onore. Il Giunto è passato di qui, verso Ħal Far.', 'Du hast ehrenhaft gewonnen. Das Verbindungsstück kam hier vorbei, Richtung Ħal Far.', 'Has ganado con honor. El Empalme pasó por aquí, hacia Ħal Far.'),
        { who: 'nonna', l: L3('Un cavaliere gentile! Gli porto una pentola di stuffat.', 'Ein höflicher Ritter! Ich bringe ihm einen Topf Eintopf.', '¡Un caballero amable! Le llevo una olla de estofado.') }
      ]
    },
    boss_tempesta: {
      intro: [
        L3('Ħal Far. Sulla vecchia pista il vento non si ferma mai.', 'Ħal Far. Auf der alten Startbahn hört der Wind nie auf.', 'Ħal Far. En la vieja pista el viento nunca para.'),
        L3('Una volta lei diceva il meteo alla radio. Oggi il meteo lo fa lei.', 'Früher hat sie im Radio das Wetter angesagt. Heute macht sie das Wetter.', 'Antes daba el tiempo en la radio. Hoy el tiempo lo hace ella.'),
        L3('Vola su una vela di sabbia. Porta bombe, raffiche e fulmini.', 'Sie fliegt auf einem Sandsegel. Sie bringt Bomben, Böen und Blitze.', 'Vuela en una vela de arena. Trae bombas, ráfagas y rayos.')
      ],
      defeat: [
        L3('La vela si strappa. Il vento, finalmente, si calma.', 'Das Segel reißt. Der Wind beruhigt sich endlich.', 'La vela se rompe. El viento, por fin, se calma.'),
        L3('Dal cielo ho visto tutto: la flotta del Corsaro va a Gozo.', 'Vom Himmel aus habe ich alles gesehen: Die Flotte des Korsaren fährt nach Gozo.', 'Desde el cielo lo vi todo: la flota del Corsario va a Gozo.'),
        { who: 'guze', l: L3('Il sud è libero! Ora tocca a Gozo. Ti aspetto in officina.', 'Der Süden ist frei! Jetzt ist Gozo dran. Ich warte in der Werkstatt auf dich.', '¡El sur está libre! Ahora le toca a Gozo. Te espero en el taller.') }
      ]
    },
    boss_gigante: {
      intro: [
        L3('Ġgantija. La leggenda dice che una gigante ha costruito questi templi.', 'Ġgantija. Die Legende sagt, eine Riesin hat diese Tempel gebaut.', 'Ġgantija. La leyenda dice que una giganta construyó estos templos.'),
        L3('Lui è il cavatore più grande di Gozo. Il Corsaro gli ha detto una bugia:', 'Er ist der größte Steinbrecher von Gozo. Der Korsar hat ihn belogen:', 'Él es el cantero más grande de Gozo. El Corsario le dijo una mentira:'),
        L3('«Il ciclista vuole rubare le tue pietre.» Ora è arrabbiato. E ha una pietra rotonda.', '„Der Radfahrer will deine Steine stehlen.“ Jetzt ist er wütend. Und er hat einen runden Stein.', '«El ciclista quiere robar tus piedras.» Ahora está furioso. Y tiene una piedra redonda.')
      ],
      defeat: [
        L3('La pietra rotonda si ferma. Il Gigante si siede, stanco.', 'Der runde Stein bleibt stehen. Der Riese setzt sich, müde.', 'La piedra redonda se para. El Gigante se sienta, cansado.'),
        L3('Mi hanno mentito. Le pietre sono di tutti. Vai al Grand Harbour, piccolo uomo.', 'Man hat mich belogen. Die Steine gehören allen. Fahr zum Grand Harbour, kleiner Mensch.', 'Me mintieron. Las piedras son de todos. Ve al Grand Harbour, hombrecito.'),
        { who: 'nonna', l: L3('Ultima battaglia, tesoro. Mangia bene e torna a casa.', 'Letzte Schlacht, Schatz. Iss gut und komm nach Hause.', 'Última batalla, cariño. Come bien y vuelve a casa.') }
      ]
    },
    boss_corsaro: {
      intro: [
        L3('Il Grand Harbour. Navi affondate, fuoco e l\'ultimo deposito di benzina.', 'Der Grand Harbour. Versunkene Schiffe, Feuer und das letzte Benzinlager.', 'El Grand Harbour. Barcos hundidos, fuego y el último depósito de gasolina.'),
        L3('Il traghetto di Gozo è diventato un mostro su ruote. Il capitano è ancora lui.', 'Die Gozo-Fähre ist ein Monster auf Rädern geworden. Der Kapitän ist immer noch er.', 'El ferry de Gozo se convirtió en un monstruo con ruedas. El capitán sigue siendo él.'),
        L3('Il Giunto è là, nel camion più grande. Adesso o mai più!', 'Das Verbindungsstück ist dort, im größten Laster. Jetzt oder nie!', 'El Empalme está allí, en el camión más grande. ¡Ahora o nunca!')
      ],
      defeat: [
        L3('Il camion più grande esplode. Il fuoco illumina tutto il porto.', 'Der größte Laster explodiert. Das Feuer erhellt den ganzen Hafen.', 'El camión más grande explota. El fuego ilumina todo el puerto.'),
        L3('Impossibile… battuto da una bici con un freno solo…', 'Unmöglich … besiegt von einem Fahrrad mit nur einer Bremse …', 'Imposible… vencido por una bici con un solo freno…'),
        L3('Tra le fiamme brilla qualcosa. È il Giunto!', 'In den Flammen glänzt etwas. Es ist das Verbindungsstück!', 'Entre las llamas brilla algo. ¡Es el Empalme!')
      ]
    },
    boss_treno: {
      intro: [
        L3('Mdina. Qui finiva la vecchia ferrovia di Malta, chiusa nel 1931.', 'Mdina. Hier endete Maltas alte Eisenbahn, stillgelegt 1931.', 'Mdina. Aquí terminaba el viejo ferrocarril de Malta, cerrado en 1931.'),
        L3('La ruggine ha svegliato la locomotiva. Brucia carbone che non esiste e fischia di notte.', 'Der Rost hat die Lokomotive geweckt. Sie verbrennt Kohle, die es nicht gibt, und pfeift in der Nacht.', 'El óxido ha despertado la locomotora. Quema carbón que no existe y silba de noche.'),
        L3('Vapore, carbone e vagoni impazziti. Quando la caldaia scotta, si ferma.', 'Dampf, Kohle und verrückt gewordene Waggons. Wenn der Kessel glüht, bleibt sie stehen.', 'Vapor, carbón y vagones enloquecidos. Cuando la caldera quema, se para.')
      ],
      defeat: [
        L3('La caldaia si spegne con un ultimo sbuffo. Le ruote si fermano.', 'Der Kessel erlischt mit einem letzten Schnaufen. Die Räder bleiben stehen.', 'La caldera se apaga con un último resoplido. Las ruedas se paran.'),
        L3('Capolinea… La ruggine che mi muoveva viene da sud… dalle grotte…', 'Endstation … Der Rost, der mich bewegt hat, kommt aus dem Süden … aus den Höhlen …', 'Final de línea… El óxido que me movía viene del sur… de las cuevas…'),
        { who: 'guze', l: L3('Un treno fantasma! Mio nonno non ci crederebbe. Avanti, verso Għar Dalam!', 'Ein Geisterzug! Mein Großvater würde es nicht glauben. Weiter, nach Għar Dalam!', '¡Un tren fantasma! Mi abuelo no se lo creería. ¡Adelante, hacia Għar Dalam!') }
      ]
    },
    boss_elefante: {
      intro: [
        L3('Il fondo di Għar Dalam. Qui sono finite le ossa rubate dal museo.', 'Der Grund von Għar Dalam. Hier sind die aus dem Museum gestohlenen Knochen gelandet.', 'El fondo de Għar Dalam. Aquí acabaron los huesos robados del museo.'),
        L3('La ruggine le ha legate col ferro: un elefante nano… diventato gigante.', 'Der Rost hat sie mit Eisen verbunden: ein Zwergelefant … der zum Riesen wurde.', 'El óxido los ha unido con hierro: un elefante enano… que se ha vuelto gigante.'),
        L3('Pesta, carica con le zanne e fa piovere ossa. Ma è vecchio, e si stanca.', 'Er stampft, greift mit den Stoßzähnen an und lässt Knochen regnen. Aber er ist alt und wird müde.', 'Pisa, embiste con los colmillos y hace llover huesos. Pero es viejo, y se cansa.')
      ],
      defeat: [
        L3('L\'elefante si siede. Il ferro si stacca, le ossa restano.', 'Der Elefant setzt sich. Das Eisen fällt ab, die Knochen bleiben.', 'El elefante se sienta. El hierro se suelta, los huesos se quedan.'),
        L3('Riportatemi al museo… La ruggine viene da Paola, dal tempio sotto terra…', 'Bringt mich zurück ins Museum … Der Rost kommt aus Paola, vom Tempel unter der Erde …', 'Devolvedme al museo… El óxido viene de Paola, del templo bajo tierra…'),
        { who: 'nonna', l: L3('Povera bestia. Domani lo andiamo a trovare al museo, va bene?', 'Armes Tier. Morgen besuchen wir es im Museum, einverstanden?', 'Pobre animal. Mañana vamos a verlo al museo, ¿vale?') }
      ]
    },
    boss_regina: {
      intro: [
        L3('Il fondo dell\'Ipogeo. Qui la roccia finisce e comincia un lago rosso.', 'Der Grund des Hypogäums. Hier endet der Fels und ein roter See beginnt.', 'El fondo del hipogeo. Aquí termina la roca y empieza un lago rojo.'),
        L3('È la Ruggine Madre. Da qui la ruggine sale nei motori, nelle strade, nelle persone.', 'Das ist die Rostmutter. Von hier steigt der Rost in die Motoren, in die Straßen, in die Menschen.', 'Es el Óxido Madre. Desde aquí el óxido sube a los motores, a las calles, a las personas.'),
        L3('Sopra il lago vola la sua Regina: canta con l\'eco, sparge spore, chiama i pipistrelli.', 'Über dem See fliegt seine Königin: Sie singt mit dem Echo, verstreut Sporen, ruft die Fledermäuse.', 'Sobre el lago vuela su Reina: canta con el eco, esparce esporas, llama a los murciélagos.')
      ],
      defeat: [
        L3('La corona si spezza. La Regina cade nel lago rosso.', 'Die Krone zerbricht. Die Königin fällt in den roten See.', 'La corona se rompe. La Reina cae en el lago rojo.'),
        L3('Il ferro… non è mio… Malta… è vostra…', 'Das Eisen … gehört nicht mir … Malta … gehört euch …', 'El hierro… no es mío… Malta… es vuestra…'),
        { who: 'guze', l: L3('Ce l\'hai fatta! Il rosso si spegne! Torna su, campione!', 'Du hast es geschafft! Das Rot erlischt! Komm wieder hoch, Champion!', '¡Lo has conseguido! ¡El rojo se apaga! ¡Vuelve arriba, campeón!') }
      ]
    },
    // ---- world 3: Malta nel Cielo
    boss_gabbiere: {
      intro: [
        L3('Sopra le nuvole galleggia Valletta. E sull\'isola più alta cammina una coffa.', 'Über den Wolken schwebt Valletta. Und auf der höchsten Insel läuft ein Mastkorb herum.', 'Sobre las nubes flota La Valeta. Y en la isla más alta camina una cofa.'),
        L3('È il Gabbiere dell\'Arca: un albero di nave su quattro gambe di gru.', 'Das ist der Ausguck der Arche: ein Schiffsmast auf vier Kranbeinen.', 'Es el Vigía del Arca: un mástil de barco sobre cuatro patas de grúa.'),
        L3('Con il suo cannocchiale vede tutto. Attento al riflesso del sole!', 'Mit seinem Fernrohr sieht er alles. Pass auf den Sonnenblitz auf!', 'Con su catalejo lo ve todo. ¡Cuidado con el reflejo del sol!')
      ],
      defeat: [
        L3('Le gambe di gru si piegano. La coffa scende piano, come un ascensore stanco.', 'Die Kranbeine knicken ein. Der Mastkorb sinkt langsam herab wie ein müder Aufzug.', 'Las patas de grúa se doblan. La cofa baja despacio, como un ascensor cansado.'),
        L3('Va bene, hai vinto… Ma l\'Ammiraglio ti ha già visto. Nella tempesta ti aspettano tre ali.', 'Na gut, du hast gewonnen … Aber der Admiral hat dich schon gesehen. Im Sturm warten drei Flügel auf dich.', 'Vale, has ganado… Pero el Almirante ya te ha visto. En la tormenta te esperan tres alas.'),
        { who: 'guze', l: L3('Bel colpo! Ti sento anche quassù. Avanti, verso il temporale!', 'Toller Treffer! Ich höre dich auch hier oben. Weiter, Richtung Gewitter!', '¡Buen golpe! Te oigo también aquí arriba. ¡Adelante, hacia la tormenta!') }
      ]
    },
    boss_gladiatori: {
      intro: [
        L3('Nel 1940 tre piccoli biplani difesero il cielo di Malta. La gente li chiamò Fede, Speranza e Carità.', 'Im Jahr 1940 verteidigten drei kleine Doppeldecker den Himmel über Malta. Die Leute nannten sie Glaube, Hoffnung und Liebe.', 'En 1940 tres pequeños biplanos defendieron el cielo de Malta. La gente los llamó Fe, Esperanza y Caridad.'),
        L3('L\'Arca ha tirato fuori dal mare tre fantasmi di quei biplani e li ha legati con la ruggine.', 'Die Arche hat drei Geister dieser Doppeldecker aus dem Meer gezogen und mit Rost gefesselt.', 'El Arca sacó del mar tres fantasmas de aquellos biplanos y los ató con óxido.'),
        L3('Volano ancora insieme, come allora. Ma adesso non sono liberi.', 'Sie fliegen immer noch zusammen, wie damals. Aber jetzt sind sie nicht frei.', 'Siguen volando juntos, como entonces. Pero ahora no son libres.')
      ],
      defeat: [
        L3('La ruggine si stacca dalle ali e cade nelle nuvole come pioggia rossa.', 'Der Rost löst sich von den Flügeln und fällt wie roter Regen in die Wolken.', 'El óxido se suelta de las alas y cae en las nubes como lluvia roja.'),
        L3('Grazie. Il cielo è di nuovo libero. Adesso vola tu, fino all\'Arca.', 'Danke. Der Himmel ist wieder frei. Jetzt flieg du weiter, bis zur Arche.', 'Gracias. El cielo vuelve a ser libre. Ahora vuela tú, hasta el Arca.'),
        { who: 'nonna', l: L3('Hanno fatto il saluto e sono volati nel sole. Mio nonno li guardava da Valletta… Grazie, tesoro.', 'Sie haben gegrüßt und sind in die Sonne geflogen. Mein Großvater hat sie von Valletta aus gesehen … Danke, Schatz.', 'Han saludado y han volado hacia el sol. Mi abuelo los miraba desde La Valeta… Gracias, cariño.') }
      ]
    },
    boss_ammiraglio: {
      intro: [
        L3('Il Cuore dell\'Arca: un reattore di ruggine che batte come un tamburo.', 'Das Herz der Arche: ein Rostreaktor, der schlägt wie eine Trommel.', 'El Corazón del Arca: un reactor de óxido que late como un tambor.'),
        L3('Davanti al Cuore cammina una torre di comando con le gambe. Dentro c\'è l\'Ammiraglio.', 'Vor dem Herzen läuft ein Kommandoturm auf Beinen. Darin steht der Admiral.', 'Delante del Corazón camina una torre de mando con patas. Dentro está el Almirante.'),
        L3('È lui il vero padrone dei Corsari. È lui che ruba Malta, pezzo per pezzo.', 'Er ist der wahre Herr der Korsaren. Er stiehlt Malta, Stück für Stück.', 'Él es el verdadero amo de los Corsarios. Él roba Malta, trozo a trozo.')
      ],
      defeat: [
        L3('La torre crolla sul ponte. Il Cuore dell\'Arca batte piano… sempre più piano.', 'Der Turm stürzt aufs Deck. Das Herz der Arche schlägt leise … immer leiser.', 'La torre cae sobre la cubierta. El Corazón del Arca late despacio… cada vez más despacio.'),
        L3('Impossibile… Il mio cielo… Volevo solo un\'isola tutta per me.', 'Unmöglich … Mein Himmel … Ich wollte nur eine Insel ganz für mich.', 'Imposible… Mi cielo… Solo quería una isla solo para mí.'),
        { who: 'guze', l: L3('Ce l\'hai fatta! Adesso tieniti forte: l\'Arca comincia a scendere!', 'Du hast es geschafft! Jetzt halt dich fest: Die Arche beginnt zu sinken!', '¡Lo has conseguido! Ahora agárrate fuerte: ¡el Arca empieza a bajar!') }
      ]
    }

  };
  BOSS_ORDER.forEach(function (type, bi) {
    var Lns = BOSS_LINES[type], bt = bossText(type), big = !!BOSS_BIG[type];
    scene(type + '_intro', 'boss', L3('Boss: ' + bt.name.it, 'Boss: ' + bt.name.de, 'Jefe: ' + bt.name.es), [
      { d: 3.4, paint: 'boss', p: { type: type, mode: 'bg' }, cam: [-30, 0, 1.08, 30, 0, 1.0], line: Lns.intro[0] },
      { d: 3.4, paint: 'boss', p: { type: type, mode: 'enter' }, cam: [0, 0, 1.0, 40, 10, 1.12], shake: 0.4, sfx: 'explode', line: Lns.intro[1] },
      { d: 3.6, paint: 'boss', p: { type: type, mode: 'pose' }, cam: [40, 0, 1.12, 0, 0, 1.02], line: Lns.intro[2] },
      { d: 3.6, paint: 'boss', p: { type: type, mode: 'pose', close: true }, who: 'boss', cam: [50, -30, 1.24, 35, -24, 1.16], shake: 0.6, flash: 0.6, sfx: 'horn',
        line: { boss: type, key: 'start' }, card: { k: L3(big ? 'BOSS' : 'MINI-BOSS', big ? 'BOSS' : 'MINI-BOSS', big ? 'JEFE' : 'MINI-JEFE'), boss: type } }
    ]);
    scene(type + '_defeat', 'boss', L3('Vittoria: ' + bt.name.it, 'Sieg: ' + bt.name.de, 'Victoria: ' + bt.name.es), [
      { d: 3.0, paint: 'boss', p: { type: type, mode: 'down' }, cam: [0, 0, 1.12, 0, 0, 1.0], shake: 0.8, flash: 0.8, sfx: 'explode', line: Lns.defeat[0] },
      { d: 3.4, paint: 'boss', p: { type: type, mode: 'down', close: true }, who: 'boss', cam: [60, -20, 1.25, 50, -20, 1.3], line: Lns.defeat[1] },
      { d: 3.2, paint: 'boss', p: { type: type, mode: 'down', hero: true }, who: Lns.defeat[2].who || null, cam: [-40, 0, 1.05, -60, 0, 1.0], sfx: Lns.defeat[2].who ? 'radio' : 'finish',
        line: Lns.defeat[2].l || Lns.defeat[2], card: { t: VICTORY, s: bt.name } }
    ]);
  });

  scene('cafe_intro', 'cafe', L3('Il segreto di Gżira', 'Das Geheimnis von Gżira', 'El secreto de Gżira'), [
    { d: 3.4, paint: 'cafe_ext', p: { dusk: true }, who: 'nonna', cam: [0, 20, 1.0, 0, 0, 1.08], sfx: 'radio',
      line: L3('Ti racconto un segreto. A Gżira, al numero 6, c\'è un caffè.', 'Ich verrate dir ein Geheimnis. In Gżira, Hausnummer 6, gibt es ein Café.', 'Te cuento un secreto. En Gżira, en el número 6, hay un café.'),
      card: { t: 'NATIVOS COFFEE', s: L3('Gżira · Triq il-Gżira 6', 'Gżira · Triq il-Gżira 6', 'Gżira · Triq il-Gżira 6') } },
    { d: 3.4, paint: 'cafe_ext', p: { dusk: true, pirates: true }, who: 'nonna', cam: [-60, 10, 1.15, -20, 10, 1.15],
      line: L3('Si chiama Nativos. Lì le armi restano fuori dalla porta.', 'Es heißt Nativos. Dort bleiben die Waffen vor der Tür.', 'Se llama Nativos. Allí las armas se quedan fuera de la puerta.') },
    { d: 3.4, paint: 'cafe_int', p: { music: true, pirates: true }, who: 'nonna', cam: [0, 0, 1.0, 30, 0, 1.08],
      line: L3('Una volta i Corsari sono venuti per una tassa sul caffè…', 'Einmal kamen die Korsaren wegen einer Kaffeesteuer …', 'Una vez los Corsarios vinieron a cobrar un impuesto sobre el café…') },
    { d: 3.6, paint: 'cortado', who: 'nonna', cam: [0, 0, 1.0, 0, 0, 1.1],
      line: L3('…e sono rimasti a bere un cortado. Da allora, lì si parla e basta.', '… und sind auf einen Cortado geblieben. Seitdem wird dort nur geredet.', '…y se quedaron a tomar un cortado. Desde entonces, allí solo se habla.') }
  ]);
  scene('cafe_arrive', 'cafe', L3('Benvenuto al Nativos', 'Willkommen im Nativos', 'Bienvenido a Nativos'), [
    { d: 3.4, paint: 'cafe_ext', p: { bike: true }, cam: [0, 30, 1.12, 0, 0, 1.0],
      line: L3('Eccolo: l\'insegna verde, la porta di vetro, il numero 6.', 'Da ist es: das grüne Schild, die Glastür, die Nummer 6.', 'Ahí está: el letrero verde, la puerta de cristal, el número 6.') },
    { d: 3.8, paint: 'cafe_int', p: {}, cam: [-60, -20, 1.12, 40, 0, 1.0],
      line: L3('Dentro: piante che scendono dal soffitto, una lampada di rattan, profumo di caffè.', 'Drinnen: Pflanzen, die von der Decke hängen, eine Rattanlampe, Kaffeeduft.', 'Dentro: plantas que cuelgan del techo, una lámpara de ratán, olor a café.') },
    { d: 3.4, paint: 'cortado', cam: [0, 0, 1.0, 0, -10, 1.12],
      line: L3('Un cortado: metà espresso, metà latte caldo. Piccolo e perfetto.', 'Ein Cortado: halb Espresso, halb warme Milch. Klein und perfekt.', 'Un cortado: mitad espresso, mitad leche caliente. Pequeño y perfecto.') },
    { d: 3.8, paint: 'cafe_int', p: { music: true }, who: 'nonna', cam: [0, 0, 1.0, 0, 0, 1.05],
      line: L3('Qui puoi riposare, imparare parole nuove e ascoltare musica. Torna quando vuoi!', 'Hier kannst du ausruhen, neue Wörter lernen und Musik hören. Komm wieder, wann du willst!', 'Aquí puedes descansar, aprender palabras nuevas y escuchar música. ¡Vuelve cuando quieras!'),
      card: { t: 'NATIVOS COFFEE', s: 'Where soul, earth & origin meet within speciality coffee.' } }
  ]);

  scene('ending', 'ending', L3('Finale: la luce torna', 'Finale: Das Licht kehrt zurück', 'Final: vuelve la luz'), [
    { d: 3.6, paint: 'cable_fix', who: 'guze', cam: [0, 0, 1.0, 0, 0, 1.1], sfx: 'radio',
      line: L3('Ecco il Giunto. Lo colleghiamo al cavo… tre, due, uno…', 'Hier ist das Verbindungsstück. Wir schließen es ans Kabel an … drei, zwei, eins …', 'Aquí está el Empalme. Lo conectamos al cable… tres, dos, uno…') },
    { d: 3.4, paint: 'night_city', p: { on: true }, flash: 0.9, shake: 0.3, sfx: 'finish', cam: [30, 0, 1.0, -30, 0, 1.06],
      line: L3('Una luce. Poi due. Poi tutta Malta.', 'Ein Licht. Dann zwei. Dann ganz Malta.', 'Una luz. Luego dos. Luego toda Malta.'),
      card: { t: L3('LA LUCE TORNA', 'DAS LICHT KEHRT ZURÜCK', 'VUELVE LA LUZ') } },
    { d: 3.6, paint: 'depot', cam: [0, 0, 1.0, 20, 0, 1.06],
      line: L3('Il deposito è aperto. La benzina è di tutti, e presto non servirà più.', 'Das Lager ist offen. Das Benzin gehört allen, und bald braucht man es nicht mehr.', 'El depósito está abierto. La gasolina es de todos, y pronto ya no hará falta.') },
    { d: 3.6, paint: 'sea_dawn', cam: [-30, 0, 1.0, 30, 0, 1.04],
      line: L3('Molti Corsari tornano a casa. Il Pescatore torna in mare, con una barca vera.', 'Viele Korsaren kehren heim. Der Fischer fährt wieder aufs Meer, mit einem echten Boot.', 'Muchos Corsarios vuelven a casa. El Pescador vuelve al mar, con un barco de verdad.') },
    { d: 3.6, paint: 'cafe_ext', p: { evening: true, people: true, bike: true }, cam: [0, 20, 1.08, 0, 0, 1.0],
      line: L3('E a Gżira, al Nativos, la gente si siede, beve un caffè e parla.', 'Und in Gżira, im Nativos, setzen sich die Leute, trinken einen Kaffee und reden.', 'Y en Gżira, en Nativos, la gente se sienta, toma un café y habla.') },
    { d: 3.6, paint: 'brake', p: { fixed: true }, who: 'guze', cam: [0, 0, 1.0, 0, 0, 1.08], flash: 0.4,
      line: L3('Un regalo per te: una leva del freno destro. Nuova! Adesso puoi anche fermarti.', 'Ein Geschenk für dich: ein rechter Bremshebel. Neu! Jetzt kannst du auch anhalten.', 'Un regalo para ti: una maneta de freno derecha. ¡Nueva! Ahora también puedes pararte.') },
    { d: 4.4, paint: 'fireworks', who: 'nonna', cam: [0, 0, 1.0, 0, -10, 1.05],
      line: L3('Grazie, tesoro. Adesso vieni a mangiare: lo stuffat è pronto!', 'Danke, Schatz. Jetzt komm essen: Der Eintopf ist fertig!', 'Gracias, cariño. Ahora ven a comer: ¡el estofado está listo!'),
      card: { t: L3('FINE', 'ENDE', 'FIN'), s: L3('Grazie per aver giocato!', 'Danke fürs Spielen!', '¡Gracias por jugar!'), big: true } }
  ]);


  // =================================================================== v12 WORLD 2: MALTA DI SOTTO
  // After the ending: the quay of the Grand Harbour cracks and the bike falls into the tunnels under Malta.
  // The rust did not come from the Corsari: it rises from the Ruggine Madre below the Hypogeum of Ħal Saflieni.
  scene('crollo', 'chapter', L3('Il Crollo', 'Der Einsturz', 'El derrumbe'), [
    { d: 3.4, paint: 'collapse', p: { phase: 'crack' }, cam: [0, 0, 1.0, 10, 0, 1.06], shake: 0.3, sfx: 'explode',
      line: L3('La festa è finita. Sul molo del Grand Harbour qualcosa scricchiola.', 'Das Fest ist vorbei. Auf der Mole des Grand Harbour knirscht etwas.', 'La fiesta ha terminado. En el muelle del Grand Harbour algo cruje.') },
    { d: 3.2, paint: 'collapse', p: { phase: 'split' }, cam: [0, 0, 1.06, 0, 10, 1.14], shake: 0.9, flash: 0.5, sfx: 'explode',
      line: L3('Il molo si spacca. Sotto c\'è una luce rossa che respira.', 'Die Mole bricht auf. Darunter atmet ein rotes Licht.', 'El muelle se parte. Debajo hay una luz roja que respira.') },
    { d: 3.4, paint: 'collapse', p: { phase: 'fall' }, cam: [0, -20, 1.0, 0, 30, 1.1], shake: 0.5,
      line: L3('La bici cade, cade, cade… dentro le gallerie sotto l\'isola.', 'Das Rad fällt, fällt, fällt … in die Tunnel unter der Insel.', 'La bici cae, cae, cae… dentro de los túneles bajo la isla.') },
    { d: 3.6, paint: 'under', p: { kind: 'rail', bike: true, land: true }, who: 'guze', cam: [0, 0, 1.0, 10, -6, 1.08], sfx: 'radio',
      line: L3('Qui Ġużè! Ti sento! Sei sotto Valletta, nelle vecchie gallerie della guerra.', 'Hier Ġużè! Ich höre dich! Du bist unter Valletta, in den alten Kriegstunneln.', '¡Aquí Ġużè! ¡Te oigo! Estás debajo de La Valeta, en los viejos túneles de la guerra.') },
    { d: 3.6, paint: 'under', p: { kind: 'rail', veins: true }, who: 'guze', cam: [-20, 0, 1.04, 20, 0, 1.08],
      line: L3('Guarda la ruggine sui muri: brilla. Non viene dai Corsari. Viene dal basso.', 'Schau dir den Rost an den Wänden an: Er leuchtet. Er kommt nicht von den Korsaren. Er kommt von unten.', 'Mira el óxido de las paredes: brilla. No viene de los Corsarios. Viene de abajo.') },
    { d: 3.8, paint: 'under', p: { kind: 'lake', far: true }, who: 'nonna', cam: [0, 0, 1.0, 0, 0, 1.1], flash: 0.3,
      line: L3('Tesoro, la nonna di mia nonna lo diceva: sotto Malta dorme la Ruggine Madre.', 'Schatz, die Großmutter meiner Großmutter hat es gesagt: Unter Malta schläft die Rostmutter.', 'Cariño, la abuela de mi abuela lo decía: bajo Malta duerme el Óxido Madre.'),
      card: { k: L3('MONDO 2', 'WELT 2', 'MUNDO 2'), t: L3('MALTA DI SOTTO', 'MALTA VON UNTEN', 'MALTA SUBTERRÁNEA'), s: L3('Accendi il faro.', 'Schalte den Scheinwerfer ein.', 'Enciende el faro.'), big: true } }
  ]);
  scene('ch4', 'chapter', L3('Capitolo IV: Le Gallerie della Guerra', 'Kapitel IV: Die Kriegstunnel', 'Capítulo IV: Los túneles de la guerra'), [
    { d: 3.6, paint: 'map', p: { ch: 3 }, cam: [0, 0, 1.0, 0, 0, 1.06],
      line: L3('Capitolo quattro. Sotto Valletta, Floriana e Mosta ci sono chilometri di gallerie.', 'Kapitel vier. Unter Valletta, Floriana und Mosta liegen kilometerlange Tunnel.', 'Capítulo cuatro. Bajo La Valeta, Floriana y Mosta hay kilómetros de túneles.'),
      card: { k: L3('CAPITOLO IV', 'KAPITEL IV', 'CAPÍTULO IV'), t: L3('LE GALLERIE DELLA GUERRA', 'DIE KRIEGSTUNNEL', 'LOS TÚNELES DE LA GUERRA') } },
    { d: 3.6, paint: 'under', p: { kind: 'rail', lamps: true }, cam: [-30, 0, 1.04, 30, 0, 1.04],
      line: L3('Durante la guerra la gente viveva qui sotto. Oggi ci vivono talpe e pipistrelli di ferro.', 'Im Krieg lebten die Leute hier unten. Heute leben hier eiserne Maulwürfe und Fledermäuse.', 'Durante la guerra la gente vivía aquí abajo. Hoy viven topos y murciélagos de hierro.') },
    { d: 3.6, paint: 'boss', p: { type: 'boss_treno', mode: 'pose', sil: true, noHero: true }, cam: [0, 20, 1.1, 0, 0, 1.0],
      line: L3('E nel tunnel della vecchia ferrovia fischia un treno che non esiste più.', 'Und im Tunnel der alten Eisenbahn pfeift ein Zug, den es nicht mehr gibt.', 'Y en el túnel del viejo ferrocarril silba un tren que ya no existe.') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1.0, -10, -6, 1.08], sfx: 'radio',
      line: L3('Ho rinforzato la radio. Finché senti la mia voce, non sei solo.', 'Ich habe das Funkgerät verstärkt. Solange du meine Stimme hörst, bist du nicht allein.', 'He reforzado la radio. Mientras oigas mi voz, no estás solo.') }
  ]);
  scene('ch5', 'chapter', L3('Capitolo V: Le Grotte Antiche', 'Kapitel V: Die uralten Höhlen', 'Capítulo V: Las cuevas antiguas'), [
    { d: 3.6, paint: 'map', p: { ch: 4 }, cam: [0, 0, 1.0, 0, 0, 1.06],
      line: L3('Capitolo cinque. Il treno ha parlato: la ruggine scende verso il sud, nelle grotte.', 'Kapitel fünf. Der Zug hat geredet: Der Rost zieht nach Süden, in die Höhlen.', 'Capítulo cinco. El tren ha hablado: el óxido baja hacia el sur, a las cuevas.'),
      card: { k: L3('CAPITOLO V', 'KAPITEL V', 'CAPÍTULO V'), t: L3('LE GROTTE ANTICHE', 'DIE URALTEN HÖHLEN', 'LAS CUEVAS ANTIGUAS') } },
    { d: 3.6, paint: 'under', p: { kind: 'cave', bones: true }, cam: [-20, 0, 1.04, 20, 0, 1.08],
      line: L3('A Għar Dalam ci sono ossa di elefanti nani e ippopotami. Più vecchie di qualsiasi tempio.', 'In Għar Dalam liegen Knochen von Zwergelefanten und Flusspferden. Älter als jeder Tempel.', 'En Għar Dalam hay huesos de elefantes enanos e hipopótamos. Más viejos que cualquier templo.') },
    { d: 3.6, paint: 'under', p: { kind: 'sea' }, cam: [20, 0, 1.0, -20, 0, 1.06],
      line: L3('Sotto la Grotta Azzurra il mare entra nella roccia e accende i cristalli.', 'Unter der Blauen Grotte dringt das Meer in den Fels und lässt die Kristalle leuchten.', 'Bajo la Gruta Azul el mar entra en la roca y enciende los cristales.') },
    { d: 3.4, paint: 'nonna', who: 'nonna', cam: [0, 0, 1.0, 10, -6, 1.08], sfx: 'radio',
      line: L3('Nelle grotte fa freddo. Ti ho messo una sciarpa nella borsa. Usala!', 'In den Höhlen ist es kalt. Ich habe dir einen Schal in die Tasche gesteckt. Benutz ihn!', 'En las cuevas hace frío. Te he puesto una bufanda en la bolsa. ¡Úsala!') }
  ]);
  scene('ch6', 'chapter', L3('Capitolo VI: L\'Ipogeo', 'Kapitel VI: Das Hypogäum', 'Capítulo VI: El hipogeo'), [
    { d: 3.6, paint: 'map', p: { ch: 5 }, cam: [0, 0, 1.0, 0, 0, 1.06],
      line: L3('Capitolo sei. Sotto Paola c\'è un tempio scavato nella roccia cinquemila anni fa.', 'Kapitel sechs. Unter Paola liegt ein Tempel, der vor fünftausend Jahren in den Fels gehauen wurde.', 'Capítulo seis. Bajo Paola hay un templo excavado en la roca hace cinco mil años.'),
      card: { k: L3('CAPITOLO VI', 'KAPITEL VI', 'CAPÍTULO VI'), t: L3('L\'IPOGEO', 'DAS HYPOGÄUM', 'EL HIPOGEO') } },
    { d: 3.6, paint: 'under', p: { kind: 'hypo', spirals: true }, cam: [-20, 0, 1.04, 20, 0, 1.08],
      line: L3('Spirali rosse sul soffitto. Una stanza dove la voce rimbomba come un tamburo.', 'Rote Spiralen an der Decke. Ein Raum, in dem die Stimme dröhnt wie eine Trommel.', 'Espirales rojas en el techo. Una sala donde la voz retumba como un tambor.') },
    { d: 3.8, paint: 'boss', p: { type: 'boss_regina', mode: 'pose', sil: true, noHero: true }, cam: [0, 20, 1.1, 0, 0, 1.0], shake: 0.3,
      line: L3('E nel punto più profondo aspetta la Regina della Ruggine.', 'Und an der tiefsten Stelle wartet die Königin des Rosts.', 'Y en el punto más profundo espera la Reina del Óxido.') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1.0, 10, -6, 1.08], sfx: 'radio',
      line: L3('Un ultimo sforzo. Io e Nonna non ci muoviamo dalla radio.', 'Eine letzte Anstrengung. Nonna und ich gehen nicht vom Funkgerät weg.', 'Un último esfuerzo. Nonna y yo no nos movemos de la radio.') }
  ]);
  scene('finale2', 'ending', L3('Finale: Malta respira', 'Finale: Malta atmet', 'Final: Malta respira'), [
    { d: 3.6, paint: 'under', p: { kind: 'lake', heal: true }, cam: [0, 0, 1.06, 0, 0, 1.0], flash: 0.8, shake: 0.4, sfx: 'finish',
      line: L3('La Regina cade nel lago. Il rosso si spegne, piano piano, come una brace.', 'Die Königin fällt in den See. Das Rot erlischt, ganz langsam, wie Glut.', 'La Reina cae en el lago. El rojo se apaga, poco a poco, como una brasa.') },
    { d: 3.6, paint: 'under', p: { kind: 'lake', heal: true, dust: true }, cam: [0, 10, 1.0, 0, -10, 1.06],
      line: L3('La Ruggine Madre torna polvere. E la polvere, finalmente, dorme.', 'Die Rostmutter wird wieder Staub. Und der Staub schläft endlich.', 'El Óxido Madre vuelve a ser polvo. Y el polvo, por fin, duerme.') },
    { d: 3.6, paint: 'under', p: { kind: 'hypo', spirals: true, bike: true, calm: true }, who: 'guze', cam: [-20, 0, 1.04, 20, 0, 1.0], sfx: 'radio',
      line: L3('Le spirali dell\'Ipogeo sono di nuovo solo ocra. Bellissime. E ferme.', 'Die Spiralen des Hypogäums sind wieder nur Ocker. Wunderschön. Und still.', 'Las espirales del hipogeo vuelven a ser solo ocre. Preciosas. Y quietas.') },
    { d: 3.6, paint: 'sea_dawn', cam: [-30, 0, 1.0, 30, 0, 1.04],
      line: L3('Sopra, le bici smettono di arrugginire. Il treno della ferrovia dorme nel suo museo.', 'Oben hören die Fahrräder auf zu rosten. Der Zug der Eisenbahn schläft in seinem Museum.', 'Arriba, las bicis dejan de oxidarse. El tren del ferrocarril duerme en su museo.') },
    { d: 3.6, paint: 'cafe_ext', p: { evening: true, people: true, bike: true }, cam: [0, 20, 1.08, 0, 0, 1.0],
      line: L3('Al Nativos tutti vogliono sapere com\'è Malta di sotto. Tu ordini un cortado e racconti.', 'Im Nativos wollen alle wissen, wie Malta von unten ist. Du bestellst einen Cortado und erzählst.', 'En Nativos todos quieren saber cómo es Malta subterránea. Tú pides un cortado y lo cuentas.') },
    { d: 4.4, paint: 'fireworks', who: 'nonna', cam: [0, 0, 1.0, 0, -10, 1.05],
      line: L3('Sopra e sotto, Malta è salva. Adesso basta gallerie: vieni a cena!', 'Oben und unten ist Malta gerettet. Jetzt Schluss mit Tunneln: Komm zum Abendessen!', 'Arriba y abajo, Malta está a salvo. Ya basta de túneles: ¡ven a cenar!'),
      card: { t: L3('FINE · MONDO 2', 'ENDE · WELT 2', 'FIN · MUNDO 2'), s: L3('Grazie per aver guidato al buio!', 'Danke, dass du im Dunkeln gefahren bist!', '¡Gracias por conducir a oscuras!'), big: true } }
  ]);

  // =================================================================== v13 WORLD 3: MALTA NEL CIELO
  // The Ruggine Madre's core erupts and throws the rider up through the island, above the clouds: L'Arca della Ruggine,
  // a flying rust fortress, has been lifting chunks of Malta into the sky. The Corsairs' real masters live up there.
  scene('eruzione', 'chapter', L3('L\'Eruzione', 'Der Ausbruch', 'La erupción'), [
    { d: 3.2, paint: 'eruption', p: { phase: 'core' }, cam: [0, 10, 1.0, 0, 0, 1.08], shake: 0.4, sfx: 'explode',
      line: L3('Silenzio. Poi, in fondo al lago, il cuore della Ruggine Madre fa un ultimo battito.', 'Stille. Dann schlägt das Herz der Rostmutter am Grund des Sees ein letztes Mal.', 'Silencio. Luego, en el fondo del lago, el corazón del Óxido Madre da un último latido.') },
    { d: 3.0, paint: 'eruption', p: { phase: 'split' }, cam: [0, 0, 1.08, 0, -20, 1.0], shake: 1.0, flash: 0.6, sfx: 'explode',
      line: L3('BUM! Una colonna di fuoco rosso sale dritta attraverso l\'isola.', 'BUMM! Eine Säule aus rotem Feuer schießt quer durch die Insel nach oben.', '¡BUM! Una columna de fuego rojo sube recta a través de la isla.') },
    { d: 3.2, paint: 'eruption', p: { phase: 'launch' }, cam: [0, 20, 1.12, 0, -10, 1.0], shake: 0.6,
      line: L3('E la bici vola con lei: su, su, su… oltre le case, oltre le nuvole!', 'Und das Rad fliegt mit: hoch, hoch, hoch … über die Häuser, über die Wolken!', 'Y la bici vuela con ella: arriba, arriba, arriba… ¡más allá de las casas, más allá de las nubes!') },
    { d: 3.4, paint: 'sky', p: { kind: 'isole', fly: true, isles: 3 }, cam: [-30, 0, 1.04, 30, 0, 1.0],
      line: L3('Sopra le nuvole c\'è silenzio. E pezzi di Malta che galleggiano nel cielo.', 'Über den Wolken ist es still. Und Stücke von Malta schweben am Himmel.', 'Sobre las nubes hay silencio. Y trozos de Malta que flotan en el cielo.') },
    { d: 3.8, paint: 'sky', p: { kind: 'arca', arca: 1, reveal: true, chains: true, isles: 2 }, cam: [0, 40, 1.2, 0, 0, 1.0], shake: 0.3, flash: 0.2, sfx: 'horn',
      line: L3('Poi un\'ombra copre il sole. Una fortezza di ruggine, grande come una città, vola sopra l\'isola.', 'Dann verdeckt ein Schatten die Sonne. Eine Rostfestung, groß wie eine Stadt, fliegt über der Insel.', 'Luego una sombra tapa el sol. Una fortaleza de óxido, grande como una ciudad, vuela sobre la isla.') },
    { d: 3.6, paint: 'sky', p: { kind: 'arca', arca: 0.75, chains: true, lift: true, isles: 3 }, cam: [30, 0, 1.0, -30, 10, 1.06],
      line: L3('Con le catene tira su pezzi di Malta: un bastione, una chiesa, un porto intero.', 'Mit Ketten zieht sie Stücke von Malta hoch: eine Bastion, eine Kirche, einen ganzen Hafen.', 'Con cadenas sube trozos de Malta: un bastión, una iglesia, un puerto entero.') },
    { d: 3.6, paint: 'workshop', who: 'guze', cam: [0, 0, 1.0, -10, -6, 1.08], sfx: 'radio',
      line: L3('Adesso è tutto chiaro! I Corsari non erano i capi. I veri padroni vivono lassù, sull\'Arca della Ruggine.', 'Jetzt ist alles klar! Die Korsaren waren nicht die Chefs. Die wahren Herren leben da oben, auf der Rost-Arche.', '¡Ahora está todo claro! Los Corsarios no eran los jefes. Los verdaderos amos viven allí arriba, en el Arca del Óxido.') },
    { d: 4.0, paint: 'sky', p: { kind: 'isole', arca: 0.35, fly: true, isles: 3, chains: true }, who: 'nonna', cam: [0, 0, 1.0, 0, -10, 1.06], sfx: 'radio',
      line: L3('Tesoro, ti ho messo lo stuffat nella borsa. Lassù fa freddo!', 'Schatz, ich habe dir Eintopf in die Tasche gesteckt. Da oben ist es kalt!', 'Cariño, te he puesto estofado en la bolsa. ¡Allí arriba hace frío!'),
      card: { k: L3('MONDO 3', 'WELT 3', 'MUNDO 3'), t: L3('MALTA NEL CIELO', 'MALTA IM HIMMEL', 'MALTA EN EL CIELO'), s: L3('Non guardare giù.', 'Schau nicht nach unten.', 'No mires abajo.'), big: true } }
  ]);
  scene('ch7', 'chapter', L3('Capitolo VII: Le Isole Volanti', 'Kapitel VII: Die schwebenden Inseln', 'Capítulo VII: Las Islas Voladoras'), [
    { d: 3.6, paint: 'map', p: { ch: 6 }, cam: [0, 0, 1.0, 0, 0, 1.06],
      line: L3('Capitolo sette. Valletta, Mdina e le pietre della Finestra Azzurra galleggiano tra le nuvole.', 'Kapitel sieben. Valletta, Mdina und die Steine des Azure Window schweben zwischen den Wolken.', 'Capítulo siete. La Valeta, Mdina y las piedras de la Ventana Azul flotan entre las nubes.'),
      card: { k: L3('CAPITOLO VII', 'KAPITEL VII', 'CAPÍTULO VII'), t: L3('LE ISOLE VOLANTI', 'DIE SCHWEBENDEN INSELN', 'LAS ISLAS VOLADORAS') } },
    { d: 3.6, paint: 'sky', p: { kind: 'isole', arca: 0.2, chains: true, isles: 2, arch: true, gy: 600, bike: true }, cam: [-30, 0, 1.04, 30, 0, 1.04],
      line: L3('La Finestra Azzurra è crollata nel 2017. Adesso le sue pietre volano, unite da ponti di catene.', 'Das Azure Window ist 2017 eingestürzt. Jetzt fliegen seine Steine, verbunden durch Kettenbrücken.', 'La Ventana Azul se derrumbó en 2017. Ahora sus piedras vuelan, unidas por puentes de cadenas.') },
    { d: 3.4, paint: 'boss', p: { type: 'boss_gabbiere', mode: 'pose', sil: true, noHero: true }, cam: [0, 20, 1.1, 0, 0, 1.0],
      line: L3('Sull\'isola più alta cammina il Gabbiere. Il suo cannocchiale non dorme mai.', 'Auf der höchsten Insel läuft der Ausguck herum. Sein Fernrohr schläft nie.', 'En la isla más alta camina el Vigía. Su catalejo nunca duerme.') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1.0, -10, -6, 1.08], sfx: 'radio',
      line: L3('Quassù il vento soffia forte e i salti sono lunghi. Non frenare sui ponti di catene!', 'Hier oben bläst der Wind stark und die Sprünge sind lang. Bremse nicht auf den Kettenbrücken!', 'Aquí arriba el viento sopla fuerte y los saltos son largos. ¡No frenes en los puentes de cadenas!') }
  ]);
  scene('ch8', 'chapter', L3('Capitolo VIII: La Tempesta', 'Kapitel VIII: Der Sturm', 'Capítulo VIII: La Tormenta'), [
    { d: 3.6, paint: 'map', p: { ch: 7 }, cam: [0, 0, 1.0, 0, 0, 1.06],
      line: L3('Capitolo otto. Tra le isole e l\'Arca c\'è un muro di nuvole nere.', 'Kapitel acht. Zwischen den Inseln und der Arche steht eine Wand aus schwarzen Wolken.', 'Capítulo ocho. Entre las islas y el Arca hay un muro de nubes negras.'),
      card: { k: L3('CAPITOLO VIII', 'KAPITEL VIII', 'CAPÍTULO VIII'), t: L3('LA TEMPESTA', 'DER STURM', 'LA TORMENTA') } },
    { d: 3.6, paint: 'sky', p: { kind: 'storm', arca: 0.55, isles: 2 }, cam: [30, 0, 1.0, -30, 0, 1.06], flash: 0.3, sfx: 'explode',
      line: L3('Fulmini, pioggia e vento. L\'Arca si nasconde dentro la tempesta.', 'Blitze, Regen und Wind. Die Arche versteckt sich im Sturm.', 'Rayos, lluvia y viento. El Arca se esconde dentro de la tormenta.') },
    { d: 3.4, paint: 'boss', p: { type: 'boss_gladiatori', mode: 'pose', sil: true, noHero: true }, cam: [0, -20, 1.1, 0, -10, 1.0],
      line: L3('Nel temporale si sentono tre motori antichi. Tre ali che volano insieme.', 'Im Gewitter hört man drei alte Motoren. Drei Flügel, die zusammen fliegen.', 'En la tormenta se oyen tres motores antiguos. Tres alas que vuelan juntas.') },
    { d: 3.6, paint: 'nonna', who: 'nonna', cam: [0, 0, 1.0, 10, -6, 1.08], sfx: 'radio',
      line: L3('Quei tre biplani… mio nonno mi raccontava di loro. Trattali con rispetto, tesoro.', 'Diese drei Doppeldecker … mein Großvater hat mir von ihnen erzählt. Behandle sie mit Respekt, Schatz.', 'Esos tres biplanos… mi abuelo me hablaba de ellos. Trátalos con respeto, cariño.') }
  ]);
  scene('ch9', 'chapter', L3('Capitolo IX: L\'Arca della Ruggine', 'Kapitel IX: Die Rost-Arche', 'Capítulo IX: El Arca del Óxido'), [
    { d: 3.6, paint: 'map', p: { ch: 8 }, cam: [0, 0, 1.0, 0, 0, 1.06],
      line: L3('Capitolo nove. La tempesta si apre. Davanti a te c\'è l\'Arca della Ruggine.', 'Kapitel neun. Der Sturm reißt auf. Vor dir liegt die Rost-Arche.', 'Capítulo nueve. La tormenta se abre. Delante de ti está el Arca del Óxido.'),
      card: { k: L3('CAPITOLO IX', 'KAPITEL IX', 'CAPÍTULO IX'), t: L3('L\'ARCA DELLA RUGGINE', 'DIE ROST-ARCHE', 'EL ARCA DEL ÓXIDO') } },
    { d: 3.6, paint: 'sky', p: { kind: 'arca', gy: 590, deck: true, core: true, bike: true }, cam: [-30, 0, 1.04, 30, 0, 1.04],
      line: L3('Ponte di volo, torrette, motori, hangar. E in fondo batte il Cuore dell\'Arca.', 'Flugdeck, Geschütztürme, Maschinenraum, Hangars. Und ganz hinten schlägt das Herz der Arche.', 'Cubierta de vuelo, torretas, motores, hangares. Y al fondo late el Corazón del Arca.') },
    { d: 3.6, paint: 'boss', p: { type: 'boss_ammiraglio', mode: 'pose', sil: true, noHero: true }, cam: [0, 20, 1.1, 0, 0, 1.0], shake: 0.3,
      line: L3('L\'Ammiraglio ti aspetta sulla sua torre. Ha rubato il cielo a tutti.', 'Der Admiral wartet auf seinem Turm. Er hat allen den Himmel gestohlen.', 'El Almirante te espera en su torre. Les ha robado el cielo a todos.') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1.0, 10, -6, 1.08], sfx: 'radio',
      line: L3('Ultima missione. Se il Cuore si ferma, l\'Arca scende e Malta torna a casa.', 'Letzte Mission. Wenn das Herz stehen bleibt, sinkt die Arche und Malta kommt nach Hause.', 'Última misión. Si el Corazón se para, el Arca baja y Malta vuelve a casa.') }
  ]);
  // the ending of the whole game
  scene('finale3', 'ending', L3('Finale: Malta torna a casa', 'Finale: Malta kommt nach Hause', 'Final: Malta vuelve a casa'), [
    { d: 3.4, paint: 'sky', p: { kind: 'arca', gy: 590, deck: true, core: true, heart: true }, cam: [0, 0, 1.08, 0, 0, 1.0], flash: 0.9, shake: 0.5, sfx: 'finish',
      line: L3('Il Cuore dell\'Arca fa un ultimo battito. Poi si spegne, come una vecchia lampadina.', 'Das Herz der Arche schlägt ein letztes Mal. Dann erlischt es wie eine alte Glühbirne.', 'El Corazón del Arca late una última vez. Luego se apaga, como una bombilla vieja.') },
    { d: 3.6, paint: 'sky', p: { kind: 'dawn', arca: 0.6, isles: 3, descend: true, snap: true, fly: true }, cam: [0, -20, 1.0, 0, 20, 1.05],
      line: L3('Le catene si aprono. I pezzi di Malta scendono piano piano, come foglie.', 'Die Ketten öffnen sich. Die Stücke von Malta sinken ganz langsam, wie Blätter.', 'Las cadenas se abren. Los trozos de Malta bajan poco a poco, como hojas.') },
    { d: 3.6, paint: 'sky', p: { kind: 'dawn', sea: true, isles: 2, land: true }, cam: [-20, 0, 1.06, 20, 0, 1.0],
      line: L3('I bastioni tornano a Valletta. Mdina torna sulla sua collina. Ogni pietra al suo posto.', 'Die Bastionen kehren nach Valletta zurück. Mdina kehrt auf ihren Hügel zurück. Jeder Stein an seinem Platz.', 'Los bastiones vuelven a La Valeta. Mdina vuelve a su colina. Cada piedra en su sitio.') },
    { d: 3.6, paint: 'sky', p: { kind: 'dawn', sea: true, settle: true }, cam: [30, 0, 1.0, 0, 0, 1.08],
      line: L3('L\'Arca scende nel mare, piano, senza rumore. Domani sarà un\'isola nuova, piena di gabbiani.', 'Die Arche sinkt ins Meer, langsam, ohne Lärm. Morgen ist sie eine neue Insel voller Möwen.', 'El Arca baja al mar, despacio, sin ruido. Mañana será una isla nueva, llena de gaviotas.') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1.0, -10, -6, 1.08], sfx: 'radio',
      line: L3('Che viaggio! La bici è un disastro, ma la aggiustiamo. Come sempre.', 'Was für eine Reise! Das Rad ist ein Wrack, aber wir reparieren es. Wie immer.', '¡Qué viaje! La bici está hecha un desastre, pero la arreglamos. Como siempre.') },
    { d: 3.6, paint: 'cafe_ext', p: { evening: true, people: true, bike: true }, cam: [0, 20, 1.08, 0, 0, 1.0],
      line: L3('Al Nativos il cortado lo offre la casa. Tutta Gżira vuole sentire la storia.', 'Im Nativos geht der Cortado aufs Haus. Ganz Gżira will die Geschichte hören.', 'En Nativos el cortado lo paga la casa. Todo Gżira quiere oír la historia.') },
    { d: 3.6, paint: 'nonna', who: 'nonna', cam: [0, 0, 1.0, 10, -6, 1.08],
      line: L3('Sopra, sotto e perfino in cielo… Adesso siediti. Lo stuffat è pronto da un\'ora!', 'Oben, unten und sogar im Himmel … Jetzt setz dich. Der Eintopf ist seit einer Stunde fertig!', 'Arriba, abajo y hasta en el cielo… Ahora siéntate. ¡El estofado está listo desde hace una hora!') },
    { d: 4.6, paint: 'fireworks', cam: [0, 0, 1.0, 0, -10, 1.05], sfx: 'finish',
      line: L3('Quella sera tutta Malta guarda il cielo. E per la prima volta da tanto tempo, il cielo è solo cielo.', 'An diesem Abend schaut ganz Malta in den Himmel. Und zum ersten Mal seit Langem ist der Himmel einfach nur Himmel.', 'Esa noche toda Malta mira al cielo. Y por primera vez en mucho tiempo, el cielo es solo cielo.'),
      card: { k: L3('MONDO 3 · FINALE', 'WELT 3 · FINALE', 'MUNDO 3 · FINAL'), t: L3('FINE', 'ENDE', 'FIN'), s: L3('Grazie per aver giocato! Malta è salva: sopra, sotto e in cielo.', 'Danke fürs Spielen! Malta ist gerettet: oben, unten und im Himmel.', '¡Gracias por jugar! Malta está a salvo: arriba, abajo y en el cielo.'), big: true } }
  ]);

  // v14 Phase A: the Ultra nemesis intro (first 'sahurSpawn' {ultra:true} of a ride) and the punishment cutscene
  // (RB.story.playPunished). Both are listed in the replay list only once seen; 'punished' cannot be skipped.
  scene('sahur_ultra', 'boss', L3('Tung Tung Tung Sahur: la nemesi', 'Tung Tung Tung Sahur: die Nemesis', 'Tung Tung Tung Sahur: la némesis'), [
    { d: 3.0, paint: 'sahur_ultra', p: { phase: 0 }, cam: [0, 0, 1.0, 0, 0, 1.06], sfx: 'tung',
      line: L3('Tum. Tum. Tum. Senti? Qualcuno suona il tamburo.', 'Tum. Tum. Tum. Hörst du? Jemand trommelt.', 'Tum. Tum. Tum. ¿Oyes? Alguien toca el tambor.') },
    { d: 3.2, paint: 'sahur_ultra', p: { phase: 1 }, cam: [0, 30, 1.18, 0, 0, 1.0], shake: 0.7, flash: 0.45,
      line: L3('È Tung Tung Sahur. E stanotte non ti sveglia: ti insegue.', 'Es ist Tung Tung Sahur. Heute weckt er dich nicht: Er jagt dich.', 'Es Tung Tung Sahur. Esta noche no te despierta: te persigue.'),
      card: { k: L3('MODALITÀ ULTRA', 'ULTRA-MODUS', 'MODO ULTRA'), t: 'TUNG TUNG TUNG SAHUR', s: L3('La tua nemesi, in ogni livello.', 'Deine Nemesis, in jedem Level.', 'Tu némesis, en cada nivel.'), cls: 'punish', big: true } },
    { d: 3.0, paint: 'sahur_ultra', p: { phase: 2 }, cam: [0, 0, 1.0, 0, -12, 1.12], shake: 0.9,
      line: L3('Tornerà più volte. Colpiscilo con le armi e scappa!', 'Er kommt immer wieder. Triff ihn mit Waffen und hau ab!', 'Volverá varias veces. ¡Dale con las armas y huye!') }
  ]);
  scene('punished', 'punish', L3('Punito da Tung Tung Sahur', 'Bestraft von Tung Tung Sahur', 'Castigado por Tung Tung Sahur'), [
    { d: 2.6, paint: 'punish', p: { rise: true }, cam: [0, 0, 1.12, 0, 0, 1.0], shake: 1, flash: 0.8, sfx: 'explode',
      line: L3('Tung Tung Sahur ha visto tutto.', 'Tung Tung Sahur hat alles gesehen.', 'Tung Tung Sahur lo ha visto todo.'),
      card: { t: 'YOU HAVE BEEN PUNISHED', cls: 'punish', big: true } },
    { d: 2.6, paint: 'punish', p: { bat: true }, cam: [0, 0, 1.0, 0, -10, 1.1], shake: 1, flash: 0.5,
      line: L3('Hai abusato della modalità Ultra.', 'Du hast den Ultra-Modus ausgenutzt.', 'Abusaste del modo Ultra.'),
      card: { t: 'YOU ABUSED TUNG TUNG SAHUR', cls: 'punish', big: true } },
    { d: 3.3, paint: 'punish', p: { roll: 'scrap' }, shake: 0.4,
      line: L3('Rottami, upgrade e pezzi migliori: confiscati!', 'Schrott, Upgrades, beste Teile: beschlagnahmt!', 'Chatarra, mejoras y piezas: ¡confiscadas!') },
    { d: 2.8, paint: 'punish', p: { roll: 'world2' }, shake: 0.5, flash: 0.3,
      line: L3('Il Mondo 2 riparte dal livello 3.', 'Welt 2 beginnt wieder ab Level 3.', 'El Mundo 2 vuelve al nivel 3.') }
  ]);
  SCENES.punished.noSkip = true;
  // world-3 scenes: inert until levels.js ships RB.levels.world3 (Phase A)
  var W3_SCENES = { eruzione: 1, ch7: 1, ch8: 1, ch9: 1, boss_gabbiere_intro: 1, boss_gabbiere_defeat: 1, boss_gladiatori_intro: 1, boss_gladiatori_defeat: 1,
    boss_ammiraglio_intro: 1, boss_ammiraglio_defeat: 1, finale3: 1 };
  function w3On() { var w = RB.levels && RB.levels.world3; return !!(w && w.length > 0); }
  function sceneOpen(id) { return !!SCENES[id] && (!W3_SCENES[id] || w3On()); }

  var CH_FIRST = {};               // first level id of every chapter → chapter scene (world 1: ch1–3, world 2: ch4–6, world 3: ch7–9)
  function chapterFirsts() {
    var lv = RB.levels || {}, sets = [lv.chapters, lv.chapters2, lv.chapters3];
    CH_FIRST = {};
    for (var w = 0; w < sets.length; w++) {
      var chs = sets[w] || [];
      for (var i = 0; i < 3 && i < chs.length; i++) if (chs[i] && chs[i].levels && chs[i].levels.length) CH_FIRST[chs[i].levels[0]] = 'ch' + (w * 3 + i + 1);
    }
    return CH_FIRST;
  }

  // =================================================================== DRAWING KIT (logical px, H = 720)
  var SHADES = {};
  function shade(hex, k) {
    var key = hex + '|' + k;
    if (SHADES[key]) return SHADES[key];
    var n = parseInt(String(hex).slice(1), 16);
    if (!isFinite(n)) return hex;
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
    return (SHADES[key] = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')');
  }
  function rgba(hex, a) {
    var n = parseInt(String(hex).slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + clamp(a, 0, 1).toFixed(3) + ')';
  }
  function grad(c, y0, y1, stops) {
    var g = c.createLinearGradient(0, y0, 0, y1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(clamp(stops[i][0], 0, 1), stops[i][1]);
    return g;
  }
  function sky(c, W, top, bot, y1) { c.fillStyle = grad(c, 0, y1 || H, [[0, top], [1, bot]]); c.fillRect(-200, -200, W + 400, (y1 || H) + 400); }
  function glow(c, x, y, r, col, a) {
    var g = c.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
    g.addColorStop(0, rgba(col, a == null ? 0.8 : a)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function rect(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
  // Robocraft-like bevelled block with optional glowing accent strip
  function block(c, x, y, w, h, col, glowCol) {
    c.fillStyle = col; c.fillRect(x, y, w, h);
    var e = Math.max(1.5, Math.min(w, h) * 0.16);
    c.fillStyle = shade(col, 0.3); c.fillRect(x, y, w, e);
    c.fillStyle = shade(col, -0.4); c.fillRect(x, y + h - e, w, e);
    c.fillStyle = shade(col, -0.2); c.fillRect(x + w - e * 0.7, y + e, e * 0.7, Math.max(0, h - 2 * e));
    if (glowCol) { c.fillStyle = glowCol; c.fillRect(x + w * 0.12, y + h * 0.44, w * 0.76, Math.max(1.5, h * 0.09)); }
  }
  function poly(c, pts, col) {
    c.fillStyle = col; c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath(); c.fill();
  }
  function line(c, x0, y0, x1, y1, col, w) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function disc(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0.5, r), 0, TAU); c.fill(); }
  function wheel(c, x, y, r, ang, tyre, rim, knobs) {
    disc(c, x, y, r, tyre || '#141110');
    if (knobs) { c.fillStyle = tyre || '#141110'; for (var k = 0; k < 12; k++) { var a = ang + k * TAU / 12; c.save(); c.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); c.rotate(a); c.fillRect(-r * 0.1, -r * 0.12, r * 0.2, r * 0.24); c.restore(); } }
    c.strokeStyle = rim || '#8a8f92'; c.lineWidth = Math.max(1, r * 0.09);
    c.beginPath(); c.arc(x, y, r * 0.76, 0, TAU); c.stroke();
    c.lineWidth = Math.max(0.8, r * 0.045);
    for (var i = 0; i < 6; i++) { var b = ang + i * PI / 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * r * 0.76, y + Math.sin(b) * r * 0.76); c.stroke(); }
    c.fillStyle = rim || '#8a8f92'; c.fillRect(x - r * 0.15, y - r * 0.15, r * 0.3, r * 0.3);
  }
  function stars(c, W, seed, n, a) {
    for (var i = 0; i < n; i++) {
      var x = hash(seed + i) * W, y = hash(seed + i * 3.1) * 380, tw = 0.5 + 0.5 * Math.sin(i + nowT * (1 + hash(i) * 2));
      c.fillStyle = 'rgba(255,248,220,' + (a * (0.35 + 0.65 * tw)).toFixed(3) + ')';
      c.fillRect(x, y, 1.6 + hash(i * 7) * 1.6, 1.6 + hash(i * 7) * 1.6);
    }
  }
  function hills(c, W, base, amp, seed, col, step) {
    c.fillStyle = col; c.beginPath(); c.moveTo(-200, H + 50);
    step = step || 60;
    for (var x = -200; x <= W + 200; x += step) {
      var y = base - amp * (0.5 + 0.5 * Math.sin(x * 0.004 + seed) * 0.7 + 0.3 * Math.sin(x * 0.013 + seed * 2.3));
      c.lineTo(x, y);
    }
    c.lineTo(W + 200, H + 50); c.closePath(); c.fill();
  }
  function sea(c, W, y0, top, bot, t) {
    c.fillStyle = grad(c, y0, H, [[0, top], [1, bot]]); c.fillRect(-200, y0, W + 400, H - y0 + 200);
    c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 2;
    for (var i = 0; i < 26; i++) {
      var yy = y0 + 8 + (i * 37 % (H - y0)), xx = ((i * 211 + t * (20 + i % 5 * 8)) % (W + 200)) - 100, len = 30 + (i % 4) * 22;
      c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + len, yy); c.stroke();
    }
  }
  function ground(c, W, y, col, top) { rect(c, -200, y, W + 400, H - y + 200, col); rect(c, -200, y, W + 400, 5, top || shade(col, 0.25)); }
  // Maltese skyline: limestone blocks, domes with lanterns, twin bell towers, a bastion foot. lights: 0..1
  var skyCache = {};
  function skylineGeo(W, seed) {
    var key = seed + ':' + Math.round(W);
    if (skyCache[key]) return skyCache[key];
    var out = [], x = -60, i = 0;
    while (x < W + 60) {
      var r = hash(seed + i * 1.7), w = 40 + r * 70, h = 60 + hash(seed + i * 2.9) * 110, kind = 'house';
      if (hash(seed + i * 5.3) > 0.86) { kind = 'dome'; w = 120; h = 120; }
      else if (hash(seed + i * 6.1) > 0.9) { kind = 'tower'; w = 34; h = 190; }
      var wins = [];
      for (var wy = 14; wy < h - 12; wy += 22) for (var wx = 8; wx < w - 10; wx += 16) if (hash(seed + i * 13 + wx * 3 + wy * 7) > 0.35) wins.push([wx, wy, hash(seed + wx * 9 + wy + i)]);
      out.push({ x: x, w: w, h: h, kind: kind, wins: wins, bal: hash(seed + i * 9.7) > 0.55 });
      x += w - 2; i++;
    }
    return (skyCache[key] = out);
  }
  function skyline(c, W, base, seed, col, o) {
    o = o || {};
    var geo = skylineGeo(W, seed), lit = o.lights == null ? 0 : o.lights, lc = o.lightCol || '#ffd27a';
    c.fillStyle = col;
    geo.forEach(function (b) {
      if (b.kind === 'dome') {
        c.fillRect(b.x + 10, base - 70, b.w - 20, 70);
        c.beginPath(); c.arc(b.x + b.w / 2, base - 70, 42, PI, TAU); c.fill();
        c.fillRect(b.x + b.w / 2 - 7, base - 128, 14, 20); c.fillRect(b.x + b.w / 2 - 2, base - 146, 4, 18); c.fillRect(b.x + b.w / 2 - 8, base - 140, 16, 4);
        c.fillRect(b.x + 4, base - 120, 18, 120); c.fillRect(b.x + b.w - 22, base - 120, 18, 120);
        c.beginPath(); c.moveTo(b.x + 2, base - 120); c.lineTo(b.x + 13, base - 140); c.lineTo(b.x + 24, base - 120); c.fill();
        c.beginPath(); c.moveTo(b.x + b.w - 24, base - 120); c.lineTo(b.x + b.w - 13, base - 140); c.lineTo(b.x + b.w - 2, base - 120); c.fill();
      } else if (b.kind === 'tower') {
        c.fillRect(b.x, base - b.h, b.w, b.h); c.fillRect(b.x - 4, base - b.h, b.w + 8, 8);
      } else {
        c.fillRect(b.x, base - b.h, b.w, b.h);
        if (b.bal) { c.fillRect(b.x + b.w * 0.2, base - b.h * 0.62, b.w * 0.6, 22); }
      }
    });
    rect(c, -100, base - 6, W + 200, 400, col);
    if (lit > 0 || o.offFrom != null) {
      geo.forEach(function (b) {
        if (b.kind === 'dome') return;
        b.wins.forEach(function (w) {
          var gx = b.x + w[0];
          var on = o.offFrom != null ? (gx < o.offFrom ? 1 : 0) * (w[2] > 0.15 ? 1 : 0) : (w[2] < lit ? 1 : 0);
          if (!on) return;
          c.fillStyle = lc; c.globalAlpha = 0.55 + 0.45 * w[2];
          c.fillRect(gx, base - b.h + w[1], 7, 10);
          c.globalAlpha = 1;
        });
      });
    }
  }
  function bolt(c, x, y0, y1, seed, a) {
    c.save(); c.globalAlpha = a; c.strokeStyle = '#eaf6ff'; c.lineWidth = 3; c.shadowColor = '#9fdcff'; c.shadowBlur = 18;
    c.beginPath(); c.moveTo(x, y0);
    var n = 9, xx = x;
    for (var i = 1; i <= n; i++) { xx += (hash(seed + i) - 0.5) * 70; c.lineTo(xx, y0 + (y1 - y0) * i / n); }
    c.stroke(); c.restore();
  }
  // a gang palette (cosmetic, same colours as the pirates in enemies.js)
  var GANGS = [
    { paint: '#9a2a22', acc: '#d8342a', flag: '#b3201a', sym: '#f2e6cc', glow: '#ff7a1a' },
    { paint: '#d8d4c8', acc: '#2a5fa8', flag: '#1f4f8f', sym: '#ffffff', glow: '#39e6ff' },
    { paint: '#8a4b2a', acc: '#b5562a', flag: '#15130f', sym: '#c9683a', glow: '#ff7a1a' },
    { paint: '#3f6a38', acc: '#d9a820', flag: '#24461f', sym: '#f0c93a', glow: '#ffd34d' }
  ];
  function flag(c, x, y, s, g, t, h) {
    h = h || 3;
    line(c, x, y, x, y - h * s, '#2a2422', Math.max(1.5, s * 0.12));
    var fw = 1.8 * s, fh = 1.1 * s, top = y - h * s;
    c.fillStyle = g.flag; c.beginPath(); c.moveTo(x, top);
    for (var i = 0; i <= 6; i++) { var u = i / 6; c.lineTo(x - u * fw, top + Math.sin(t * 7 + u * 4) * s * 0.18 * u); }
    for (i = 6; i >= 0; i--) { u = i / 6; c.lineTo(x - u * fw, top + fh + Math.sin(t * 7 + u * 4) * s * 0.18 * u); }
    c.closePath(); c.fill();
    disc(c, x - fw * 0.5, top + fh * 0.45 + Math.sin(t * 7 + 2) * s * 0.09, s * 0.22, g.sym);
    c.fillStyle = g.flag; c.fillRect(x - fw * 0.5 - s * 0.1, top + fh * 0.48, s * 0.07, s * 0.07); c.fillRect(x - fw * 0.5 + s * 0.04, top + fh * 0.48, s * 0.07, s * 0.07);
  }

  // ------------------------------------------------------------------ particles
  var parts = [];
  function emit(type, x, y, n, o) {
    o = o || {};
    for (var i = 0; i < n && parts.length < 700; i++) {
      var a = (o.dir == null ? -PI / 2 : o.dir) + (Math.random() - 0.5) * (o.spread == null ? 1 : o.spread);
      var sp = (o.speed || 40) * (0.5 + Math.random());
      parts.push({ type: type, x: x + (Math.random() - 0.5) * (o.jx || 0), y: y + (Math.random() - 0.5) * (o.jy || 0), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, max: (o.life || 1.5) * (0.6 + Math.random() * 0.8), r: (o.r || 10) * (0.6 + Math.random() * 0.8), col: o.col || null });
    }
  }
  function rateEmit(type, x, y, rate, dt, o) { var n = rate * dt; var k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); if (k) emit(type, x, y, k, o); }
  function stepParts(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i]; p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      if (p.type === 'spark' || p.type === 'debris') p.vy += 520 * dt;
      if (p.type === 'smoke') { p.vx *= 0.99; p.vy -= 6 * dt; }
      if (p.type === 'ember') { p.vx += Math.sin(p.life * 4 + i) * 20 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }
  function drawParts(c) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], k = p.life / p.max;
      if (p.type === 'smoke') { c.fillStyle = 'rgba(' + (p.col || '60,52,48') + ',' + (0.42 * (1 - k)).toFixed(3) + ')'; c.beginPath(); c.arc(p.x, p.y, p.r * (1 + k * 2.2), 0, TAU); c.fill(); }
      else if (p.type === 'dust') { c.fillStyle = 'rgba(' + (p.col || '214,170,110') + ',' + (0.35 * (1 - k)).toFixed(3) + ')'; c.beginPath(); c.arc(p.x, p.y, p.r * (1 + k * 1.5), 0, TAU); c.fill(); }
      else if (p.type === 'spark') { c.strokeStyle = 'rgba(255,' + (200 - k * 120 | 0) + ',80,' + (1 - k).toFixed(3) + ')'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke(); }
      else if (p.type === 'ember') { c.fillStyle = 'rgba(255,' + (150 + 80 * (1 - k) | 0) + ',60,' + (1 - k).toFixed(3) + ')'; c.fillRect(p.x, p.y, 3, 3); }
      else if (p.type === 'bubble') { c.strokeStyle = 'rgba(200,240,255,' + (0.6 * (1 - k)).toFixed(3) + ')'; c.lineWidth = 1.5; c.beginPath(); c.arc(p.x, p.y, p.r * 0.4, 0, TAU); c.stroke(); }
      else if (p.type === 'debris') { c.fillStyle = p.col || '#5a4a3a'; c.save(); c.translate(p.x, p.y); c.rotate(p.life * 6 + i); c.fillRect(-p.r * 0.4, -p.r * 0.4, p.r * 0.8, p.r * 0.8); c.restore(); }
      else if (p.type === 'steam') { c.fillStyle = 'rgba(255,255,255,' + (0.22 * (1 - k)).toFixed(3) + ')'; c.beginPath(); c.arc(p.x + Math.sin(p.life * 3 + i) * 6, p.y, p.r * (1 + k), 0, TAU); c.fill(); }
      else if (p.type === 'note') { c.fillStyle = 'rgba(255,226,160,' + (0.9 * (1 - k)).toFixed(3) + ')'; c.font = '700 ' + (p.r * 2 | 0) + 'px Rubik, sans-serif'; c.fillText(i % 2 ? '♪' : '♫', p.x + Math.sin(p.life * 2 + i) * 10, p.y); }
      else if (p.type === 'firework') { c.fillStyle = 'rgba(' + (p.col || '255,210,120') + ',' + (1 - k).toFixed(3) + ')'; c.fillRect(p.x, p.y, 3, 3); }
    }
  }

  // ------------------------------------------------------------------ characters & vehicles
  // the player's real bike: olive-green diamond frame, black mudguards, rear rack with the black battery box,
  // DIY black friction motor on the FRONT tyre, messy red/blue/yellow wires, ONLY the left brake lever.
  // (x, y) = ground point between the wheels, s = wheel radius in px. o: {spin, rider, scarfT, fixed}
  function heroBike(c, x, y, s, o) {
    o = o || {};
    var spin = o.spin || 0, rx = x - 1.55 * s, fx = x + 1.55 * s, wy = y - s;
    wheel(c, rx, wy, s, spin, '#151210', '#a3a8aa');
    wheel(c, fx, wy, s, spin, '#151210', '#a3a8aa');
    c.lineCap = 'round';
    c.strokeStyle = '#0c0c0c'; c.lineWidth = s * 0.16;
    c.beginPath(); c.arc(rx, wy, s * 1.13, PI * 1.08, PI * 1.92); c.stroke();
    c.beginPath(); c.arc(fx, wy, s * 1.13, PI * 1.12, PI * 1.95); c.stroke();
    var G = '#6d7d3b', lw = s * 0.17;
    var BB = [x - 0.2 * s, y - 0.98 * s], SEAT = [x - 0.62 * s, y - 2.42 * s], HEAD = [x + 1.1 * s, y - 2.32 * s], HB = [x + 1.0 * s, y - 1.92 * s];
    function tube(a, b, w) { line(c, a[0], a[1], b[0], b[1], G, w || lw); }
    tube(BB, [rx, wy]); tube(SEAT, [rx, wy], lw * 0.8); tube(BB, SEAT); tube(SEAT, HEAD); tube(BB, HB); tube(HEAD, [fx, wy], lw * 0.85);
    c.fillStyle = '#7a4a22';                                     // rust spots
    [[0.3, SEAT, HEAD], [0.6, BB, HB], [0.5, BB, SEAT]].forEach(function (r) { disc(c, lerp(r[1][0], r[2][0], r[0]), lerp(r[1][1], r[2][1], r[0]), s * 0.06, '#7a4a22'); });
    // rear rack + battery box
    line(c, rx - 0.75 * s, y - 2.12 * s, x - 0.55 * s, y - 2.12 * s, '#1b1b1b', s * 0.1);
    line(c, rx - 0.55 * s, y - 2.12 * s, rx, wy, '#1b1b1b', s * 0.07);
    block(c, rx - 0.6 * s, y - 2.6 * s, 1.05 * s, 0.46 * s, '#1d1d1f');
    disc(c, rx + 0.3 * s, y - 2.38 * s, s * 0.05, '#7dff6a');
    // saddle, seat post
    line(c, SEAT[0], SEAT[1], SEAT[0] - 0.05 * s, SEAT[1] - 0.25 * s, '#2a2a2a', s * 0.1);
    block(c, SEAT[0] - 0.42 * s, SEAT[1] - 0.38 * s, 0.75 * s, 0.18 * s, '#161616');
    // stem & handlebar, black grips
    var BAR = [x + 0.98 * s, y - 2.95 * s];
    line(c, HEAD[0], HEAD[1], BAR[0], BAR[1], '#3a3a3a', s * 0.1);
    line(c, BAR[0], BAR[1], BAR[0] - 0.38 * s, BAR[1] - 0.06 * s, '#2a2a2a', s * 0.09);
    line(c, BAR[0] - 0.22 * s, BAR[1] - 0.04 * s, BAR[0] - 0.42 * s, BAR[1] - 0.08 * s, '#0b0b0b', s * 0.13);
    // the ONLY brake lever (left); the right one is a broken stub — or brand new in the ending
    line(c, BAR[0] - 0.1 * s, BAR[1] + 0.02 * s, BAR[0] - 0.42 * s, BAR[1] + 0.18 * s, '#9aa0a3', s * 0.05);
    if (o.fixed) line(c, BAR[0] - 0.05 * s, BAR[1] + 0.06 * s, BAR[0] - 0.4 * s, BAR[1] + 0.26 * s, '#e8ecef', s * 0.05);
    // friction motor pressed on the front tyre + bracket
    c.save(); c.translate(fx + 0.42 * s, wy - 0.9 * s); c.rotate(-0.75);
    line(c, -0.35 * s, 0, -0.75 * s, -0.25 * s, '#6c7072', s * 0.06);
    block(c, -0.34 * s, -0.17 * s, 0.68 * s, 0.34 * s, '#121212');
    rect(c, 0.3 * s, -0.08 * s, 0.08 * s, 0.16 * s, '#8a8f92');
    c.restore();
    // messy wires taped along bar and top tube to the box
    var wires = ['#d8342a', '#2a6fd8', '#f2c230'];
    for (var i = 0; i < 3; i++) {
      c.strokeStyle = wires[i]; c.lineWidth = Math.max(1, s * 0.035);
      c.beginPath(); c.moveTo(BAR[0] - 0.05 * s, BAR[1] + 0.05 * s + i * 2);
      c.bezierCurveTo(HEAD[0] - 0.1 * s, HEAD[1] - 0.25 * s + i * 3, x + 0.2 * s, SEAT[1] - 0.3 * s + i * 4 + Math.sin(nowT * 3 + i) * 2, rx + 0.2 * s, y - 2.45 * s + i * 2);
      c.stroke();
      c.beginPath(); c.moveTo(fx + 0.3 * s, wy - 0.78 * s); c.quadraticCurveTo(HEAD[0] + 0.3 * s, HEAD[1] + 0.3 * s + i * 3, HEAD[0], HEAD[1] + 0.1 * s); c.stroke();
    }
    rect(c, x + 0.25 * s, y - 2.45 * s, 0.22 * s, 0.14 * s, '#c8c4b8');            // duct tape
    if (o.rider) rider(c, x, y, s, o);
  }
  function rider(c, x, y, s, o) {
    var hip = [x - 0.55 * s, y - 2.75 * s], sh = [x + 0.15 * s, y - 3.95 * s], head = [x + 0.38 * s, y - 4.45 * s];
    var ped = o.spin || 0;
    var p1 = [x - 0.2 * s + Math.cos(ped) * 0.45 * s, y - 0.98 * s + Math.sin(ped) * 0.45 * s];
    line(c, hip[0], hip[1], (hip[0] + p1[0]) / 2 + 0.35 * s, (hip[1] + p1[1]) / 2 - 0.1 * s, '#2c3a4a', s * 0.3);
    line(c, (hip[0] + p1[0]) / 2 + 0.35 * s, (hip[1] + p1[1]) / 2 - 0.1 * s, p1[0], p1[1], '#2c3a4a', s * 0.26);
    line(c, hip[0], hip[1], sh[0], sh[1], '#6a5238', s * 0.55);
    line(c, sh[0], sh[1], x + 0.62 * s, y - 2.98 * s, '#6a5238', s * 0.2);
    // scarf flapping behind
    c.fillStyle = '#c8372d'; c.beginPath(); c.moveTo(sh[0] - 0.05 * s, sh[1] - 0.1 * s);
    var sw = (o.scarfT == null ? nowT : o.scarfT);
    c.quadraticCurveTo(sh[0] - 0.9 * s, sh[1] - 0.3 * s + Math.sin(sw * 9) * 0.15 * s, sh[0] - 1.6 * s, sh[1] - 0.1 * s + Math.sin(sw * 9 + 1.5) * 0.25 * s);
    c.lineTo(sh[0] - 1.45 * s, sh[1] + 0.12 * s); c.quadraticCurveTo(sh[0] - 0.8 * s, sh[1] + 0.05 * s, sh[0] + 0.1 * s, sh[1] + 0.1 * s); c.fill();
    block(c, head[0] - 0.33 * s, head[1] - 0.36 * s, 0.68 * s, 0.62 * s, '#d8b48a');
    block(c, head[0] - 0.38 * s, head[1] - 0.5 * s, 0.78 * s, 0.38 * s, '#3c4a2c');      // helmet
    block(c, head[0] + 0.05 * s, head[1] - 0.18 * s, 0.38 * s, 0.17 * s, '#43f3ff');     // goggles
  }
  function nonnaFig(c, x, y, s) {
    block(c, x - 0.6 * s, y - 2.2 * s, 1.2 * s, 2.2 * s, '#5a3a6a');
    block(c, x - 0.45 * s, y - 1.7 * s, 0.9 * s, 1.4 * s, '#f2ead8');                  // apron
    block(c, x - 0.4 * s, y - 3.0 * s, 0.8 * s, 0.8 * s, '#e0b48a');
    block(c, x - 0.45 * s, y - 3.25 * s, 0.9 * s, 0.4 * s, '#d8d4cc');                 // grey hair
    disc(c, x, y - 3.35 * s, 0.25 * s, '#d8d4cc');                                     // bun
    block(c, x - 0.3 * s, y - 2.72 * s, 0.6 * s, 0.12 * s, '#2a2a2a');                 // glasses
  }
  function guzeFig(c, x, y, s) {
    block(c, x - 0.65 * s, y - 2.3 * s, 1.3 * s, 2.3 * s, '#2f4f6a');                  // overalls
    block(c, x - 0.42 * s, y - 3.1 * s, 0.84 * s, 0.82 * s, '#c99a6a');
    block(c, x - 0.5 * s, y - 3.3 * s, 1.0 * s, 0.32 * s, '#c8372d');                  // cap
    rect(c, x + 0.3 * s, y - 3.22 * s, 0.5 * s, 0.12 * s, '#c8372d');
    block(c, x - 0.35 * s, y - 2.6 * s, 0.7 * s, 0.22 * s, '#5a4030');                 // moustache
    line(c, x + 0.6 * s, y - 1.6 * s, x + 1.3 * s, y - 2.4 * s, '#a8adb0', s * 0.16);   // wrench
    disc(c, x + 1.35 * s, y - 2.48 * s, s * 0.18, '#a8adb0');
  }
  function buggy(c, x, y, s, g, t, o) {
    o = o || {};
    var spin = t * 12;
    wheel(c, x - 1.7 * s, y - 0.9 * s, 0.9 * s, spin, '#1a1512', '#5d5a55', true);
    wheel(c, x + 1.7 * s, y - 0.9 * s, 0.9 * s, spin, '#1a1512', '#5d5a55', true);
    block(c, x - 2.5 * s, y - 2.3 * s, 5.0 * s, 0.95 * s, g.paint, g.glow);
    block(c, x - 1.6 * s, y - 3.2 * s, 2.4 * s, 0.9 * s, shade(g.paint, -0.25));
    line(c, x - 1.4 * s, y - 2.3 * s, x - 0.8 * s, y - 3.7 * s, '#3a3532', s * 0.14);
    line(c, x + 0.5 * s, y - 2.3 * s, x - 0.2 * s, y - 3.7 * s, '#3a3532', s * 0.14);
    line(c, x - 0.8 * s, y - 3.7 * s, x - 0.2 * s, y - 3.7 * s, '#3a3532', s * 0.14);
    block(c, x - 0.75 * s, y - 3.85 * s, 0.6 * s, 0.6 * s, '#c98a5a');
    rect(c, x - 0.8 * s, y - 3.9 * s, 0.7 * s, 0.2 * s, g.acc);
    for (var i = 0; i < 3; i++) poly(c, [x + 2.5 * s, y - 2.25 * s + i * 0.3 * s, x + 3.1 * s, y - 2.1 * s + i * 0.3 * s, x + 2.5 * s, y - 1.95 * s + i * 0.3 * s], '#b8b8b0');
    if (!o.noFlag) flag(c, x - 2.3 * s, y - 2.3 * s, s, g, t, 3.2);
    rect(c, x - 2.9 * s, y - 2.0 * s, 0.5 * s, 0.2 * s, '#3a3a3a');
  }
  function truck(c, x, y, s, g, t) {
    var spin = t * 10;
    [-2.8, -1.0, 2.6].forEach(function (k) { wheel(c, x + k * s, y - 1.0 * s, 1.0 * s, spin, '#1a1512', '#5d5a55', true); });
    block(c, x - 4.0 * s, y - 3.4 * s, 5.2 * s, 2.0 * s, shade(g.paint, -0.15), g.glow);
    block(c, x + 1.3 * s, y - 3.9 * s, 2.6 * s, 2.5 * s, g.paint);
    block(c, x + 2.3 * s, y - 3.6 * s, 1.3 * s, 0.9 * s, '#3c5a64');
    for (var i = 0; i < 4; i++) poly(c, [x + 3.9 * s, y - 2.2 * s + i * 0.25 * s, x + 4.5 * s, y - 2.08 * s + i * 0.25 * s, x + 3.9 * s, y - 1.95 * s + i * 0.25 * s], '#b8b8b0');
    line(c, x + 1.6 * s, y - 3.9 * s, x + 1.6 * s, y - 5.0 * s, '#2b2622', s * 0.3);
    flag(c, x - 3.8 * s, y - 3.4 * s, s, g, t + 1, 3.4);
  }

  // bosses (all face LEFT, toward the hero): x,y = ground point, s = px per unit
  var BOSS_DRAW = {
    boss_pescatore: function (c, x, y, s, t, down) {
      var bob = down ? 0 : Math.sin(t * 3) * 0.12 * s, tilt = down ? 0.18 : 0;
      c.save(); c.translate(x, y); c.rotate(tilt);
      [-3.2, -1.1, 1.1, 3.2].forEach(function (k) { wheel(c, k * s, -0.85 * s, 0.85 * s, down ? 0 : t * 9, '#1a1512', '#6b6158', true); });
      c.translate(0, bob);
      // luzzu hull: blue/yellow/red/green bands, high prow posts, the eye on the bow
      c.fillStyle = '#1f5fa8'; c.beginPath(); c.moveTo(-5.2 * s, -4.6 * s); c.quadraticCurveTo(-4.8 * s, -1.6 * s, -2.5 * s, -1.4 * s); c.lineTo(3.4 * s, -1.4 * s); c.quadraticCurveTo(5.2 * s, -1.8 * s, 5.4 * s, -4.4 * s); c.lineTo(4.4 * s, -3.4 * s); c.lineTo(-4.4 * s, -3.4 * s); c.closePath(); c.fill();
      rect(c, -4.5 * s, -3.4 * s, 9.0 * s, 0.35 * s, '#f2c230'); rect(c, -4.0 * s, -2.75 * s, 7.8 * s, 0.25 * s, '#d8342a'); rect(c, -3.4 * s, -2.2 * s, 6.6 * s, 0.2 * s, '#2fa84a');
      disc(c, -3.9 * s, -2.9 * s, 0.32 * s, '#f2ead8'); disc(c, -3.95 * s, -2.9 * s, 0.16 * s, '#141414');
      line(c, -5.2 * s, -4.6 * s, -5.5 * s, -5.6 * s, '#8a5a2a', s * 0.3); line(c, 5.4 * s, -4.4 * s, 5.6 * s, -5.4 * s, '#8a5a2a', s * 0.3);
      // net hanging from a boom
      line(c, 1.0 * s, -3.4 * s, -1.0 * s, -8.0 * s, '#6a4a2a', s * 0.22);
      c.strokeStyle = 'rgba(220,210,180,0.75)'; c.lineWidth = 1.2;
      for (var i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-1.0 * s - i * 0.35 * s, -8 * s + i * 0.2 * s); c.lineTo(-3.2 * s + i * 0.2 * s, -4.2 * s + Math.sin(t * 2 + i) * 0.2 * s); c.stroke(); }
      for (i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-1.2 * s - i * 0.1 * s, -7.4 * s + i * 0.7 * s); c.lineTo(-3.0 * s, -7.0 * s + i * 0.65 * s); c.stroke(); }
      // the fisherman: yellow oilskin, sou'wester, beard
      block(c, 0.8 * s, -5.6 * s, 1.3 * s, 2.2 * s, '#e8c02a');
      block(c, 0.95 * s, -6.5 * s, 1.0 * s, 0.9 * s, '#c98a5a');
      block(c, 0.7 * s, -6.85 * s, 1.5 * s, 0.45 * s, '#d8b020');
      block(c, 0.9 * s, -6.0 * s, 0.9 * s, 0.4 * s, '#9a9284');
      line(c, 0.9 * s, -5.0 * s, -0.4 * s, -6.0 * s, '#e8c02a', s * 0.35);
      c.restore();
    },
    boss_rottame: function (c, x, y, s, t, down) {
      var sw = down ? 0.9 : Math.sin(t * 1.8) * 0.5;
      c.save(); c.translate(x, y); if (down) c.rotate(0.06);
      [-3.6, -1.4, 2.6].forEach(function (k) { wheel(c, k * s, -1.1 * s, 1.1 * s, down ? 0 : t * 7, '#1a1512', '#5d5a55', true); });
      block(c, -5.2 * s, -3.6 * s, 7.4 * s, 1.6 * s, '#8a4b2a', '#ff7a1a');
      block(c, -5.6 * s, -6.2 * s, 2.8 * s, 2.7 * s, '#6e3a20');
      block(c, -5.2 * s, -5.8 * s, 1.6 * s, 1.1 * s, '#3c5a64');
      // crown on the cab
      poly(c, [-5.4 * s, -6.2 * s, -5.4 * s, -7.0 * s, -4.9 * s, -6.6 * s, -4.4 * s, -7.2 * s, -3.9 * s, -6.6 * s, -3.4 * s, -7.0 * s, -3.4 * s, -6.2 * s], '#f6c35b');
      // boom + chain + wrecking ball
      var bx = 1.5 * s, by = -3.6 * s, tx = down ? -2 * s : -4.5 * s, ty = down ? -5 * s : -11 * s;
      line(c, bx, by, tx, ty, '#b5562a', s * 0.55); line(c, bx, by, tx, ty, '#2b2622', s * 0.12);
      var len = 4.2 * s, ballX = tx + Math.sin(sw) * len, ballY = ty + Math.cos(sw) * len;
      line(c, tx, ty, ballX, ballY, '#4a4440', s * 0.12);
      disc(c, ballX, ballY, 1.1 * s, '#2b2826'); disc(c, ballX - 0.3 * s, ballY - 0.35 * s, 0.3 * s, '#5a5652');
      for (var i = 0; i < 6; i++) poly(c, [ballX + Math.cos(i) * 1.1 * s, ballY + Math.sin(i) * 1.1 * s, ballX + Math.cos(i) * 1.5 * s, ballY + Math.sin(i) * 1.5 * s, ballX + Math.cos(i + 0.3) * 1.1 * s, ballY + Math.sin(i + 0.3) * 1.1 * s], '#3a3634');
      // scrap pile on the bed
      for (i = 0; i < 7; i++) block(c, (-2.4 + i * 0.6) * s, (-4.4 - hash(i) * 0.9) * s, 0.7 * s, 0.9 * s, ['#6a5a4a', '#8a4b2a', '#5a5f62'][i % 3]);
      c.restore();
    },
    boss_cavaliere: function (c, x, y, s, t, down) {
      c.save(); c.translate(x, y);
      if (down) { c.translate(0, 0.4 * s); }
      var spin = down ? 0 : t * 11;
      wheel(c, -1.9 * s, -1.0 * s, 1.0 * s, spin, '#121212', '#4a4a4a', true); wheel(c, 1.9 * s, -1.0 * s, 1.0 * s, spin, '#121212', '#4a4a4a', true);
      block(c, -2.6 * s, -2.6 * s, 5.0 * s, 1.2 * s, '#1c1c20', '#ff3b2a');
      block(c, -2.9 * s, -3.0 * s, 1.4 * s, 0.6 * s, '#2a2a30');
      if (!down) {
        block(c, -0.2 * s, -5.2 * s, 1.6 * s, 2.4 * s, '#202026');                    // armoured knight
        block(c, -0.05 * s, -6.3 * s, 1.3 * s, 1.15 * s, '#2a2a32');
        rect(c, 0.0 * s, -5.85 * s, 0.9 * s, 0.12 * s, '#ff3b2a');                     // visor slit glow
        c.fillStyle = '#b3201a'; c.beginPath(); c.moveTo(0.6 * s, -6.3 * s); c.quadraticCurveTo(1.6 * s, -7.6 * s + Math.sin(t * 6) * 0.2 * s, 2.6 * s, -6.6 * s); c.lineTo(1.3 * s, -6.2 * s); c.fill();   // plume
        line(c, 0.2 * s, -4.4 * s, -7.0 * s, -4.9 * s, '#b8bcc0', s * 0.28);         // lance
        poly(c, [-7.0 * s, -5.1 * s, -8.0 * s, -4.95 * s, -7.0 * s, -4.7 * s], '#e8ecef');
      } else {
        block(c, 2.8 * s, -1.6 * s, 1.6 * s, 1.6 * s, '#202026');
        block(c, 3.0 * s, -2.7 * s, 1.2 * s, 1.1 * s, '#2a2a32');
        line(c, 1.2 * s, -0.3 * s, -1.2 * s, -1.5 * s, '#b8bcc0', s * 0.25); line(c, -1.6 * s, -0.1 * s, -3.4 * s, -0.8 * s, '#b8bcc0', s * 0.25);
      }
      // shield: white eight-pointed (Maltese) cross on red
      var shx = down ? 2.2 * s : -0.6 * s, shy = down ? -1.0 * s : -4.6 * s;
      block(c, shx - 0.8 * s, shy - 1.0 * s, 1.6 * s, 2.0 * s, '#b3201a');
      c.fillStyle = '#f4f0e6';
      for (var i = 0; i < 4; i++) { c.save(); c.translate(shx, shy); c.rotate(i * PI / 2); c.beginPath(); c.moveTo(0, 0); c.lineTo(-0.3 * s, -0.75 * s); c.lineTo(0, -0.55 * s); c.lineTo(0.3 * s, -0.75 * s); c.closePath(); c.fill(); c.restore(); }
      c.restore();
    },
    boss_tempesta: function (c, x, y, s, t, down) {
      c.save();
      var fy = down ? y - 1.2 * s : y - 9 * s + Math.sin(t * 2) * 0.6 * s;
      c.translate(x, fy); c.rotate(down ? 0.5 : Math.sin(t * 1.3) * 0.08);
      // sand sail (tattered triangle)
      c.fillStyle = '#d6b27a'; c.beginPath(); c.moveTo(-6 * s, 0); c.lineTo(5 * s, -1.4 * s); c.lineTo(3.6 * s, 1.0 * s);
      for (var i = 0; i < 6; i++) c.lineTo(3.6 * s - i * 1.6 * s, 1.0 * s + (i % 2 ? 0.5 : 0) * s);
      c.closePath(); c.fill();
      c.strokeStyle = '#8a6a3e'; c.lineWidth = s * 0.14; c.beginPath(); c.moveTo(-6 * s, 0); c.lineTo(5 * s, -1.4 * s); c.stroke();
      line(c, -0.5 * s, -0.6 * s, 0, 2.6 * s, '#3a2f28', s * 0.12); line(c, 2.5 * s, -1.0 * s, 0, 2.6 * s, '#3a2f28', s * 0.12);
      // the witch: dark cloak streaming, pointed hat, glowing eyes
      c.fillStyle = '#2a2236'; c.beginPath(); c.moveTo(-0.6 * s, 2.4 * s); c.lineTo(0.7 * s, 2.4 * s); c.lineTo(1.0 * s, 5.2 * s);
      c.quadraticCurveTo(3 * s, 5.6 * s + Math.sin(t * 8) * 0.4 * s, 4.6 * s, 4.9 * s + Math.sin(t * 8 + 1) * 0.6 * s); c.lineTo(-0.8 * s, 5.0 * s); c.closePath(); c.fill();
      block(c, -0.45 * s, 1.6 * s, 0.9 * s, 0.85 * s, '#b9c4a8');
      poly(c, [-0.9 * s, 1.75 * s, 0.9 * s, 1.75 * s, 0.1 * s, 0.1 * s], '#1c1626');
      rect(c, -0.3 * s, 1.95 * s, 0.18 * s, 0.12 * s, '#7df9ff'); rect(c, 0.1 * s, 1.95 * s, 0.18 * s, 0.12 * s, '#7df9ff');
      c.restore();
    },
    boss_gigante: function (c, x, y, s, t, down) {
      c.save(); c.translate(x, y);
      var roll = down ? 0 : t * 1.4;
      // the round temple stone (carved spirals)
      var sx = -4.2 * s, sy = -3.0 * s;
      disc(c, sx, sy, 3.0 * s, '#c9a46a'); disc(c, sx, sy, 2.7 * s, '#b8914f');
      c.strokeStyle = '#8a6a3a'; c.lineWidth = s * 0.18;
      for (var k = 0; k < 2; k++) {
        c.beginPath();
        for (var a = 0; a < 14; a += 0.3) { var rr = 0.15 * s + a * 0.09 * s, px = sx + (k ? 1 : -1) * 0.9 * s + Math.cos(a + roll) * rr, py = sy + Math.sin(a + roll) * rr; if (a === 0) c.moveTo(px, py); else c.lineTo(px, py); }
        c.stroke();
      }
      if (down) { c.translate(1.5 * s, 0); }
      var stoop = down ? 1.8 : 0;
      // the giant: limestone-coloured skin, leather apron, enormous blocky body
      block(c, -0.6 * s, -3.2 * s, 1.1 * s, 3.2 * s, '#7a5a3a'); block(c, 1.0 * s, -3.2 * s, 1.1 * s, 3.2 * s, '#7a5a3a');
      block(c, -1.0 * s, (-7.6 + stoop) * s, 3.4 * s, 4.6 * s, '#a87a52');
      block(c, -0.8 * s, (-5.4 + stoop) * s, 3.0 * s, 2.4 * s, '#6a4a2e');
      block(c, -0.3 * s, (-9.2 + stoop) * s, 2.0 * s, 1.7 * s, '#b8885a');
      rect(c, -0.1 * s, (-8.6 + stoop) * s, 0.4 * s, 0.25 * s, down ? '#2a1a10' : '#ffb35a'); rect(c, 0.8 * s, (-8.6 + stoop) * s, 0.4 * s, 0.25 * s, down ? '#2a1a10' : '#ffb35a');
      block(c, -0.4 * s, (-9.5 + stoop) * s, 2.2 * s, 0.5 * s, '#5a4a3a');
      if (!down) { line(c, -0.6 * s, -6.8 * s, -2.0 * s, -4.4 * s, '#a87a52', s * 0.9); line(c, -0.6 * s, -5.6 * s, -1.6 * s, -2.6 * s, '#a87a52', s * 0.9); }
      c.restore();
    },
    boss_corsaro: function (c, x, y, s, t, down) {
      c.save(); c.translate(x, y); if (down) c.rotate(0.04);
      var spin = down ? 0 : t * 8;
      [-6.5, -4.4, -1.0, 2.6, 5.6, 7.6].forEach(function (k) { wheel(c, k * s, -1.2 * s, 1.2 * s, spin, '#151210', '#5d5a55', true); });
      // the old Gozo ferry bow, white and blue, welded onto the rig
      c.fillStyle = '#e8e4da'; c.beginPath(); c.moveTo(-9.5 * s, -6.4 * s); c.lineTo(-7.4 * s, -2.0 * s); c.lineTo(-3.0 * s, -2.0 * s); c.lineTo(-3.0 * s, -7.2 * s); c.closePath(); c.fill();
      rect(c, -8.9 * s, -5.0 * s, 5.9 * s, 0.6 * s, '#2a5fa8'); rect(c, -8.2 * s, -3.6 * s, 5.2 * s, 0.35 * s, '#2a5fa8');
      disc(c, -6.6 * s, -6.2 * s, 0.3 * s, '#1c1c1c'); disc(c, -5.6 * s, -6.2 * s, 0.3 * s, '#1c1c1c'); disc(c, -4.6 * s, -6.2 * s, 0.3 * s, '#1c1c1c');
      block(c, -3.2 * s, -6.0 * s, 12.2 * s, 4.0 * s, '#5e1a16', '#ff7a1a');
      block(c, -1.6 * s, -9.2 * s, 5.4 * s, 3.3 * s, '#7a1814');
      block(c, -1.1 * s, -8.6 * s, 4.2 * s, 1.0 * s, '#3c5a64');
      // smokestacks (with fire) and turrets
      [4.8, 6.6].forEach(function (k, i) { block(c, k * s, -10.5 * s - i * 0.6 * s, 1.0 * s, 4.6 * s + i * 0.6 * s, '#2b2622'); glow(c, (k + 0.5) * s, -10.6 * s - i * 0.6 * s, 1.6 * s, '#ff8a1f', down ? 0.3 : 0.7); });
      block(c, 0.2 * s, -7.0 * s, 1.6 * s, 1.0 * s, '#3a3532'); line(c, 0.6 * s, -6.6 * s, -1.6 * s, -7.4 * s, '#2b2622', s * 0.35);
      // the captain on top: long coat, tricorn, raised sabre
      if (!down) {
        block(c, 0.9 * s, -12.4 * s, 1.3 * s, 3.2 * s, '#2a1a14');
        block(c, 1.05 * s, -13.3 * s, 1.0 * s, 0.9 * s, '#c98a5a');
        poly(c, [0.5 * s, -13.2 * s, 2.6 * s, -13.2 * s, 1.55 * s, -14.4 * s], '#151210');
        rect(c, 0.6 * s, -13.35 * s, 1.9 * s, 0.25 * s, '#f6c35b');
        block(c, 1.1 * s, -12.95 * s, 0.4 * s, 0.25 * s, '#141414');
        line(c, 1.0 * s, -11.8 * s, -0.4 * s, -14.2 * s + Math.sin(t * 2) * 0.2 * s, '#e8ecef', s * 0.16);
      }
      flag(c, 8.6 * s, -6.0 * s, s, GANGS[0], t, 5);
      c.restore();
    }
  };
  // themed background behind every boss
  function bossBG(c, W, type, T, dt, mode) {
    var gy = 560;
    if (type === 'boss_pescatore') {
      sky(c, W, '#2f86c8', '#f6d9a8', 470); glow(c, W * 0.78, 150, 220, '#fff1c1', 0.7); disc(c, W * 0.78, 150, 46, '#fff5d8');
      hills(c, W, 450, 40, 3, '#7fa4b0', 80);
      sea(c, W, 450, '#2a8fb5', '#145a78', T);
      rect(c, W * 0.12, 418, 30, 30, '#5f7d88'); rect(c, W * 0.12 + 11, 398, 8, 20, '#5f7d88');     // St Paul's island statue
      ground(c, W, gy, '#e2bf86', '#f4dcaa');
    } else if (type === 'boss_rottame') {
      sky(c, W, '#3b2a3f', '#d9773a', gy); glow(c, W * 0.25, 360, 260, '#ff9a4a', 0.6);
      for (var i = 0; i < 9; i++) { var px = (i / 8) * (W + 200) - 100; poly(c, [px - 160, gy, px - 40, gy - 150 - hash(i) * 120, px + 30, gy - 110 - hash(i + 4) * 90, px + 170, gy], i % 2 ? '#4a3430' : '#3a2a28'); }
      for (i = 0; i < 14; i++) block(c, hash(i * 3) * W, gy - 30 - hash(i * 5) * 140, 40 + hash(i) * 40, 22, ['#6a4a3a', '#8a4b2a', '#4a4f52'][i % 3]);
      rect(c, W * 0.85, gy - 260, 40, 260, '#2e2220'); block(c, W * 0.85 - 30, gy - 300, 100, 50, '#3a2a28');    // old control tower
      ground(c, W, gy, '#6a4a30', '#8d6a44');
      rateEmit('dust', Math.random() * W, gy, 6, dt, { dir: -PI / 2, speed: 20, r: 26, life: 2.5 });
    } else if (type === 'boss_cavaliere') {
      sky(c, W, '#120d22', '#5a2e44', gy); disc(c, W * 0.2, 120, 40, '#f2ead0'); glow(c, W * 0.2, 120, 130, '#f2ead0', 0.25);
      stars(c, W, 77, 60, 0.7);
      // bastion walls with crenellations (Fort St Angelo)
      c.fillStyle = '#3a2c34'; c.beginPath(); c.moveTo(-100, gy); c.lineTo(W * 0.1, 260); c.lineTo(W + 100, 260); c.lineTo(W + 100, gy); c.fill();
      for (i = 0; i < 40; i++) rect(c, W * 0.1 + i * 46, 240, 26, 22, '#3a2c34');
      for (i = 0; i < 7; i++) for (var j = 0; j < 6; j++) rect(c, W * 0.12 + i * W * 0.13 + (j % 2) * 30, 280 + j * 44, W * 0.11, 2, 'rgba(0,0,0,0.25)');
      [0.3, 0.55, 0.8].forEach(function (k, n) { var tx = W * k; glow(c, tx, 330, 70, '#ff8a1f', 0.5 + 0.2 * Math.sin(T * 9 + n)); rect(c, tx - 3, 330, 6, 30, '#2a2020'); rateEmit('ember', tx, 322, 8, dt, { speed: 30, life: 1.2 }); });
      sea(c, W, gy - 40, '#1c1838', '#0c0a18', T);
      ground(c, W, gy, '#4a3a44', '#6a5864');
    } else if (type === 'boss_tempesta') {
      sky(c, W, '#1f1e28', '#8a6040', gy);
      for (i = 0; i < 4; i++) { c.fillStyle = 'rgba(40,36,44,0.55)'; c.beginPath(); c.ellipse(((i * 380 + T * 30) % (W + 600)) - 300, 120 + i * 30, 300, 70, 0, 0, TAU); c.fill(); }
      if (Math.sin(T * 2.3) > 0.93) { bolt(c, W * (0.3 + 0.4 * hash(Math.floor(T * 2.3))), 0, gy - 80, Math.floor(T * 7), 0.9); flashA = Math.max(flashA, 0.25); }
      ground(c, W, gy, '#7a6248', '#a38a66');
      // runway in perspective
      c.fillStyle = '#3e3a38'; c.beginPath(); c.moveTo(W * 0.5 - 60, gy); c.lineTo(W * 0.5 + 60, gy); c.lineTo(W * 0.5 + 600, H + 40); c.lineTo(W * 0.5 - 600, H + 40); c.fill();
      for (i = 0; i < 6; i++) { var yy = gy + 8 + i * i * 6; rect(c, W * 0.5 - 4 - i, yy, 8 + i * 2, 4 + i, '#e8e0c8'); }
      rateEmit('dust', -50, 380 + Math.random() * 260, 30, dt, { dir: 0, spread: 0.2, speed: 380, r: 14, life: 2.2, col: '196,160,110' });
    } else if (type === 'boss_gigante') {
      sky(c, W, '#4a2236', '#f09048', gy); glow(c, W * 0.7, 330, 300, '#ffc070', 0.6); disc(c, W * 0.7, 330, 60, '#ffd890');
      hills(c, W, 470, 70, 7, '#7a4a3a');
      // megalithic temple wall with a trilithon doorway
      for (i = 0; i < 9; i++) { var bw = 90 + hash(i) * 60; block(c, W * 0.05 + i * 120, gy - 120 - hash(i + 2) * 70, bw, 130 + hash(i + 2) * 70, ['#b8914f', '#a8803f', '#c9a46a'][i % 3]); }
      block(c, W * 0.46, gy - 240, 40, 240, '#c9a46a'); block(c, W * 0.46 + 110, gy - 240, 40, 240, '#c9a46a'); block(c, W * 0.46 - 20, gy - 280, 190, 44, '#b8914f');
      ground(c, W, gy, '#9a6a3a', '#c08a52');
    } else if (type === 'boss_gabbiere' || type === 'boss_gladiatori' || type === 'boss_ammiraglio') {   // world 3: above the clouds
      var sp = type === 'boss_gabbiere' ? { kind: 'isole', arca: 0.25, ax: 0.3, chains: true, isles: 1, gy: gy }
        : (type === 'boss_gladiatori' ? { kind: mode === 'down' ? 'dawn' : 'storm', arca: mode === 'down' ? 0 : 0.5, isles: 1, gy: gy, runway: true }
          : { kind: 'arca', gy: gy, deck: true, haze: true });
      PAINT.sky(c, { W: W, time: T, dt: dt, t: 0.5, p: sp });
    } else if (type === 'boss_treno' || type === 'boss_elefante' || type === 'boss_regina') {   // world 2: under the island
      PAINT.under(c, { W: W, time: T, dt: dt, t: 0.5, p: { kind: type === 'boss_treno' ? 'rail' : (type === 'boss_elefante' ? 'cave' : 'lake'), gy: gy, bones: true } });
    } else {   // boss_corsaro — Grand Harbour at night, fire on the water
      sky(c, W, '#0a0820', '#4a1f3a', 470); stars(c, W, 31, 50, 0.6);
      glow(c, W * 0.5, 470, 520, '#ff6a1a', 0.35);
      skyline(c, W, 450, 91, '#1c1426', { lights: 0.18, lightCol: '#ff9a4a' });
      sea(c, W, 450, '#1a2448', '#0a0e20', T);
      for (i = 0; i < 4; i++) { var mx = W * (0.1 + i * 0.24); line(c, mx, 520, mx + 20, 430, '#120e18', 6); line(c, mx - 20, 470, mx + 40, 465, '#120e18', 4); glow(c, mx + 10, 520, 90, '#ff6a1a', 0.45 + 0.15 * Math.sin(T * 7 + i)); rateEmit('ember', mx + 10, 510, 10, dt, { speed: 50, life: 1.6 }); rateEmit('smoke', mx + 10, 500, 3, dt, { speed: 30, r: 22, life: 3 }); }
      ground(c, W, gy, '#3a2c34', '#5a4652');
    }
  }

  // ------------------------------------------------------------------ painters (c, S) with S = {W, t, time, dt, p}
  var flashA = 0, nowT = 0;
  var PAINT = {};
  PAINT.night_city = function (c, S) {
    var W = S.W, p = S.p;
    sky(c, W, '#05061a', p.on ? '#3a2a5a' : '#1a1838', 520); stars(c, W, 11, 90, 0.9);
    disc(c, W * 0.82, 110, 34, '#f2ead0'); glow(c, W * 0.82, 110, 110, '#f2ead0', 0.18);
    if (p.on) {
      var frac = easeOut(S.t * 1.4);
      skyline(c, W, 520, 42, '#141226', { offFrom: -100 + frac * (W + 200), lightCol: '#ffd27a' });
      glow(c, W * 0.5, 520, W * 0.6 * frac, '#ffb85a', 0.35 * frac);
      for (var i = 0; i < 6; i++) if (S.t > 0.4 + i * 0.08) rateEmit('firework', W * (0.15 + i * 0.14), 160 + hash(i) * 120, 0, S.dt);
    } else {
      var off = S.t < 0.25 ? W + 200 : lerp(W + 100, -100, ease((S.t - 0.25) / 0.6));
      skyline(c, W, 520, 42, '#141226', { offFrom: off });
      if (S.t > 0.3 && S.t < 0.42) { bolt(c, W * 0.6, 0, 360, 5, 1); flashA = Math.max(flashA, 0.18); }
    }
    sea(c, W, 520, '#0e1430', '#05081a', S.time);
  };
  PAINT.cable = function (c, S) {
    var W = S.W, t = S.t, snap = 0.45;
    sky(c, W, '#0a3a4a', '#03121a');
    for (var i = 0; i < 6; i++) { c.fillStyle = 'rgba(120,220,255,0.05)'; c.beginPath(); c.moveTo(W * (0.1 + i * 0.17), -20); c.lineTo(W * (0.05 + i * 0.17), H); c.lineTo(W * (0.12 + i * 0.17), H); c.closePath(); c.fill(); }
    hills(c, W, 640, 40, 2, '#1a2a2a', 50); rect(c, -200, 640, W + 400, 200, '#141e1e');
    var cy = 520, mid = W * 0.5, gapW = t > snap ? ease((t - snap) / 0.3) * 120 : 0;
    function cableSeg(x0, x1, sag) { c.strokeStyle = '#151515'; c.lineWidth = 22; c.beginPath(); c.moveTo(x0, cy); c.quadraticCurveTo((x0 + x1) / 2, cy + sag, x1, cy + sag * 0.5); c.stroke(); c.strokeStyle = '#2c2c2c'; c.lineWidth = 6; c.stroke(); }
    cableSeg(-100, mid - gapW / 2, gapW * 0.4); cableSeg(W + 100, mid + gapW / 2, gapW * 0.4);
    if (t < snap) {   // energy pulses travelling from Sicily (left) to Malta (right)
      for (i = 0; i < 5; i++) { var px = ((S.time * 420 + i * 260) % (W + 200)) - 100; glow(c, px, cy, 40, '#7df9ff', 0.9); }
      if (t > snap - 0.12) rateEmit('spark', mid, cy, 120, S.dt, { dir: -PI / 2, spread: 3, speed: 220, life: 0.6 });
    } else {
      if (t < snap + 0.12) { flashA = Math.max(flashA, 0.6); emit('spark', mid, cy, 30, { dir: -PI / 2, spread: 6, speed: 380, life: 0.8 }); }
      rateEmit('bubble', mid - gapW / 2, cy, 20, S.dt, { dir: -PI / 2, spread: 0.6, speed: 60, r: 10, life: 2.5, jx: 20 });
      rateEmit('bubble', mid + gapW / 2, cy, 20, S.dt, { dir: -PI / 2, spread: 0.6, speed: 60, r: 10, life: 2.5, jx: 20 });
      var fl = Math.max(0, 1 - (t - snap) * 2.5); glow(c, mid, cy, 160 * fl + 10, '#7df9ff', 0.8 * fl);
    }
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.font = '700 22px "Russo One", sans-serif';
    c.fillText('SICILIA ◂', 40, 470); c.textAlign = 'right'; c.fillText('▸ MALTA', W - 40, 470); c.textAlign = 'left';
  };
  PAINT.tankers = function (c, S) {
    var W = S.W, t = S.t;
    sky(c, W, '#3a2050', '#ff9a4a', 430); glow(c, W * 0.5, 430, 400, '#ffb85a', 0.5); disc(c, W * 0.5, 420, 70, '#ffd890');
    sea(c, W, 430, '#7a3a4a', '#1a1028', S.time);
    for (var i = 0; i < 2; i++) {   // tankers sailing away into the sunset
      var k = 1 - t * 0.5, tx = W * (0.25 + i * 0.4) + t * 120, sc = (0.9 - i * 0.3) * k, ty = 432;
      c.fillStyle = '#1a1020';
      c.beginPath(); c.moveTo(tx - 160 * sc, ty - 26 * sc); c.lineTo(tx + 170 * sc, ty - 26 * sc); c.lineTo(tx + 140 * sc, ty); c.lineTo(tx - 150 * sc, ty); c.fill();
      c.fillRect(tx + 90 * sc, ty - 70 * sc, 50 * sc, 44 * sc); c.fillRect(tx + 110 * sc, ty - 96 * sc, 12 * sc, 26 * sc);
    }
    // the jerrycan turns to gold
    var g = ease((t - 0.35) / 0.5);
    if (g > 0) {
      var jx = W * 0.5, jy = 560 - g * 30;
      glow(c, jx, jy, 240 * g, '#ffd34d', 0.55 * g);
      c.save(); c.translate(jx, jy); c.rotate(Math.sin(S.time * 2) * 0.06); c.globalAlpha = g;
      block(c, -70, -90, 140, 170, '#e8b020', '#fff3b0'); block(c, -40, -112, 50, 26, '#c8901a'); rect(c, 22, -110, 26, 16, '#c8901a');
      line(c, -50, -60, 50, 50, 'rgba(255,255,255,0.35)', 8); line(c, 50, -60, -50, 50, 'rgba(255,255,255,0.35)', 8);
      c.restore(); c.globalAlpha = 1;
      if (Math.random() < 0.3) emit('ember', jx + (Math.random() - 0.5) * 160, jy - 40, 1, { speed: 40, life: 1.4 });
    }
  };
  PAINT.convoy = function (c, S) {
    var W = S.W, night = S.p.night, gy = 560, T = S.time;
    if (night) { sky(c, W, '#0a0a22', '#3a2238', gy); stars(c, W, 9, 60, 0.7); } else { sky(c, W, '#4a2c3a', '#e8873f', gy); glow(c, W * 0.3, 400, 300, '#ffb25a', 0.5); disc(c, W * 0.3, 400, 60, '#ffd28a'); }
    hills(c, W, 470, 60, 1, night ? '#1c1828' : '#7a5247', 70);
    hills(c, W, 520, 40, 5, night ? '#241e30' : '#8c6440', 50);
    ground(c, W, gy, night ? '#3a3040' : '#9a7347', night ? '#5a4a5a' : '#c79a63');
    for (var i = 0; i < 5; i++) {
      var g = GANGS[i % 4], sp = 120 + i * 18, vx = ((T * sp + i * 330) % (W + 700)) - 350, s = 18 - (i % 2) * 4, vy = gy + (i % 2) * 18 - 4;
      if (i === 2) truck(c, vx, vy, s, g, T); else buggy(c, vx, vy, s, g, T);
      rateEmit('dust', vx - 50, vy - 4, 14, S.dt, { dir: PI, spread: 0.6, speed: 60, r: 18, life: 1.6, col: night ? '120,100,120' : '214,170,110' });
      rateEmit('smoke', vx - 54, vy - 40, 5, S.dt, { dir: -PI * 0.7, speed: 30, r: 12, life: 1.8 });
    }
  };
  PAINT.flags = function (c, S) {
    var W = S.W, T = S.time;
    sky(c, W, '#2a1220', '#c2582a', 560); glow(c, W * 0.5, 520, 500, '#ff8a3a', 0.4);
    hills(c, W, 540, 50, 4, '#3a1f20', 60); ground(c, W, 560, '#2a1a18', '#4a2a22');
    for (var i = 0; i < 4; i++) {
      var x = W * (0.2 + i * 0.2), rise = ease(S.t * 2.2 - i * 0.25);
      flag(c, x + 60, 560, 46, GANGS[i], T + i, 1 + rise * 6.5);
      rateEmit('ember', x, 540, 6, S.dt, { speed: 60, life: 1.5 });
    }
  };
  PAINT.workshop = function (c, S) {
    var W = S.W, T = S.time, gy = 600;
    sky(c, W, '#2a1a2a', '#c8703a', gy); glow(c, W * 0.75, 420, 240, '#ffb25a', 0.45);
    skyline(c, W, 520, 17, '#3a2630', {});
    // the garage: shutter open, warm light, hand-painted sign
    block(c, W * 0.18, 260, W * 0.5, 340, '#c9a063');
    rect(c, W * 0.18, 260, W * 0.5, 12, '#e8c890');
    rect(c, W * 0.24, 360, W * 0.38, 240, '#2a1c14'); glow(c, W * 0.43, 520, 260, '#ffb25a', 0.45);
    block(c, W * 0.24, 290, W * 0.38, 54, '#f2ead8');
    c.fillStyle = '#b3201a'; c.font = '700 38px "Black Ops One", "Russo One", sans-serif'; c.textAlign = 'center'; c.fillText('OFFICINA ĠUŻÈ', W * 0.43, 330); c.textAlign = 'left';
    ground(c, W, gy, '#6a5a48', '#8a7a64');
    guzeFig(c, W * 0.36, gy, 36);
    // blueprint of the Giunto (the cable coupling) glowing in the air
    if (S.p.giunto) {
      var gx = W * 0.62, gy2 = 440 - Math.sin(T * 2) * 8, a = 0.6 + 0.3 * Math.sin(T * 5);
      glow(c, gx, gy2, 120, '#43f3ff', a * 0.6);
      c.strokeStyle = 'rgba(125,249,255,' + a.toFixed(2) + ')'; c.lineWidth = 3;
      c.strokeRect(gx - 70, gy2 - 26, 140, 52); c.strokeRect(gx - 100, gy2 - 12, 30, 24); c.strokeRect(gx + 70, gy2 - 12, 30, 24);
      for (var i = 0; i < 5; i++) { c.beginPath(); c.moveTo(gx - 50 + i * 25, gy2 - 26); c.lineTo(gx - 50 + i * 25, gy2 + 26); c.stroke(); }
      c.fillStyle = 'rgba(125,249,255,' + a.toFixed(2) + ')'; c.font = '700 20px "Russo One", sans-serif'; c.textAlign = 'center'; c.fillText(M(L3('IL GIUNTO', 'DAS VERBINDUNGSSTÜCK', 'EL EMPALME')), gx, gy2 - 40); c.textAlign = 'left';
    } else {
      heroBike(c, W * 0.55, gy, 26, { spin: 0 });
      rateEmit('spark', W * 0.6, gy - 60, 12, S.dt, { dir: -PI / 2, spread: 2, speed: 160, life: 0.5 });
    }
  };
  PAINT.hero = function (c, S) {
    var W = S.W, T = S.time, p = S.p, gy = p.ride ? 600 : 570;
    if (p.sky === 'dawn') { sky(c, W, '#3d6fb0', '#ffd9a8', gy); glow(c, W * 0.8, 380, 260, '#fff1c1', 0.6); disc(c, W * 0.8, 380, 48, '#fff6d8'); }
    else { sky(c, W, '#3a2a4a', '#f0a050', gy); glow(c, W * 0.7, 420, 300, '#ffd08a', 0.6); disc(c, W * 0.7, 420, 56, '#ffe2a8'); }
    sea(c, W, 470, '#2a7fa5', '#164a68', T);
    skyline(c, W, 470, 5, '#c9a87a', {});
    ground(c, W, gy, '#c9a063', '#ecd29a');
    for (var i = 0; i < 5; i++) { var px = ((i * 360 - (p.ride ? T * 160 : 0)) % (W + 400) + W + 400) % (W + 400) - 200; line(c, px, gy, px + 6, gy - 150, '#5a4030', 8); for (var k = 0; k < 6; k++) { c.fillStyle = '#3a6a32'; c.save(); c.translate(px + 6, gy - 150); c.rotate(k * 1.05 + Math.sin(T * 2 + k) * 0.08); c.fillRect(0, -6, 70, 12); c.restore(); } }
    var bx = p.ride ? W * 0.45 : W * 0.5;
    heroBike(c, bx, gy, p.ride ? 34 : 60, { spin: p.ride ? T * 9 : T * 0.6, rider: p.ride });
    if (p.ride) rateEmit('dust', bx - 60, gy - 4, 16, S.dt, { dir: PI, spread: 0.6, speed: 80, r: 14, life: 1.2 });
    else if (Math.random() < 0.25) emit('spark', bx + 120, gy - 108, 3, { dir: -PI * 0.7, spread: 1.2, speed: 150, life: 0.4 });
  };
  PAINT.brake = function (c, S) {
    var W = S.W, T = S.time, fixed = S.p.fixed;
    sky(c, W, '#1a2a1a', '#4a5a2a'); glow(c, W * 0.5, 360, 420, fixed ? '#ffe9a0' : '#a8c86a', 0.25);
    // handlebar close-up: black grips, the left lever, the broken right stub
    var cx = W * 0.5, cy = 330;
    line(c, cx - 420, cy, cx + 420, cy, '#2a2a2a', 34);
    block(c, cx - 30, cy - 30, 60, 110, '#3a3a3a');
    block(c, cx - 470, cy - 24, 150, 48, '#0e0e0e'); block(c, cx + 320, cy - 24, 150, 48, '#0e0e0e');
    line(c, cx - 300, cy + 16, cx - 470, cy + 80, '#a3a8aa', 14);                   // left lever
    block(c, cx - 320, cy - 20, 40, 44, '#555');
    block(c, cx + 280, cy - 20, 40, 44, '#555');
    if (fixed) {
      var sh = 0.6 + 0.4 * Math.sin(T * 6);
      line(c, cx + 300, cy + 16, cx + 470, cy + 80, '#eef2f4', 14); glow(c, cx + 390, cy + 50, 120, '#ffffff', 0.4 * sh);
      for (var i = 0; i < 4; i++) { var a = T * 2 + i * PI / 2; line(c, cx + 390 + Math.cos(a) * 60, cy + 50 + Math.sin(a) * 60, cx + 390 + Math.cos(a) * 85, cy + 50 + Math.sin(a) * 85, 'rgba(255,240,180,' + sh.toFixed(2) + ')', 4); }
    } else {
      line(c, cx + 300, cy + 16, cx + 335, cy + 30, '#a3a8aa', 14);                 // broken stub
      poly(c, [cx + 330, cy + 22, cx + 345, cy + 26, cx + 338, cy + 40], '#a3a8aa');
      c.fillStyle = '#ff4433'; c.font = '700 64px "Black Ops One", "Russo One", sans-serif'; c.fillText('?!', cx + 360, cy + 110 + Math.sin(T * 8) * 4);
    }
    // the wires
    ['#d8342a', '#2a6fd8', '#f2c230'].forEach(function (col, k) { c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.moveTo(cx - 40 + k * 14, cy + 10); c.bezierCurveTo(cx - 120 + k * 30, cy + 200, cx + 100 - k * 20, cy + 160, cx + 60 + k * 30, H + 20); c.stroke(); });
  };
  PAINT.map = function (c, S) {
    var W = S.W, ch = S.p.ch || 0, cloud = ch >= 6, under = ch >= 3 && !cloud;
    if (cloud) sky(c, W, '#2a5a9a', '#0c1c38'); else if (under) sky(c, W, '#160e0c', '#07050a'); else sky(c, W, '#0f3a44', '#071a20');
    var win = [[40, 40, 92, 76], [48, 58, 98, 96], [0, 4, 50, 48], [52, 50, 96, 74], [52, 62, 96, 96], [70, 58, 96, 84]][ch] || null;
    var LV = RB.levels || {}, chs = (cloud ? LV.chapters3 : (under ? LV.chapters2 : LV.chapters)) || [];
    var cix = cloud ? ch - 6 : (under ? ch - 3 : ch), ids = (chs[cix] && chs[cix].levels) || [];
    if (!win) {     // world 3: frame the chapter's levels (or the whole archipelago while they are missing)
      var bb = [100, 100, 0, 0];
      ids.forEach(function (id) { var d = RB.levels && RB.levels.get && RB.levels.get(id); if (d && d.mapPos && isFinite(d.mapPos.x) && isFinite(d.mapPos.y)) { bb[0] = Math.min(bb[0], d.mapPos.x); bb[1] = Math.min(bb[1], d.mapPos.y); bb[2] = Math.max(bb[2], d.mapPos.x); bb[3] = Math.max(bb[3], d.mapPos.y); } });
      win = bb[2] > bb[0] ? [Math.max(0, bb[0] - 12), Math.max(0, bb[1] - 12), Math.min(100, bb[2] + 12), Math.min(100, bb[3] + 12)] : [0, 0, 100, 100];
      if (win[2] - win[0] < 30) { win[0] = Math.max(0, win[0] - 10); win[2] = Math.min(100, win[2] + 10); }
      if (win[3] - win[1] < 24) { win[1] = Math.max(0, win[1] - 8); win[3] = Math.min(100, win[3] + 8); }
    }
    var sc = Math.min((W * 0.8) / (win[2] - win[0]), 560 / (win[3] - win[1])), ox = W * 0.5 - (win[0] + win[2]) / 2 * sc, oy = 380 - (win[1] + win[3]) / 2 * sc;
    function P(x, y) { return [ox + x * sc, oy + y * sc]; }
    c.strokeStyle = 'rgba(125,249,255,0.08)'; c.lineWidth = 1;
    for (var g = 0; g <= 100; g += 5) { var a = P(g, 0), b = P(g, 100); line(c, a[0], a[1], b[0], b[1], 'rgba(125,249,255,0.07)', 1); a = P(0, g); b = P(100, g); line(c, a[0], a[1], b[0], b[1], 'rgba(125,249,255,0.07)', 1); }
    [ISLE.malta, ISLE.gozo, ISLE.comino].forEach(function (pts) {
      if (cloud) {   // the islands float: a soft shadow on the clouds below
        c.beginPath(); pts.forEach(function (q, i) { var pp = P(q[0], q[1]); if (i) c.lineTo(pp[0], pp[1] + 26); else c.moveTo(pp[0], pp[1] + 26); }); c.closePath();
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.fill();
      }
      c.beginPath(); pts.forEach(function (q, i) { var pp = P(q[0], q[1]); if (i) c.lineTo(pp[0], pp[1]); else c.moveTo(pp[0], pp[1]); }); c.closePath();
      if (cloud) { c.fillStyle = '#e2c48a'; c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.stroke(); }
      else if (under) { c.fillStyle = '#1c1412'; c.fill(); c.strokeStyle = '#6a3a22'; c.lineWidth = 3; c.setLineDash([10, 8]); c.stroke(); c.setLineDash([]); }
      else { c.fillStyle = '#d9a55a'; c.fill(); c.strokeStyle = '#f3d08a'; c.lineWidth = 3; c.stroke(); }
    });
    if (cloud) cloudBank(c, W, 640, S.time, 'rgba(255,255,255,0.22)', 14, 4);
    var pts = ids.map(function (id) { var d = RB.levels.get(id); return d && d.mapPos ? { p: P(d.mapPos.x, d.mapPos.y), boss: !!(RB.levels.bossAt && RB.levels.bossAt[d.n]) } : null; }).filter(Boolean);
    var prog = ease(S.t * 1.3) * Math.max(1, pts.length - 1);
    c.strokeStyle = '#ff8a1f'; c.lineWidth = 5; c.setLineDash([14, 10]); c.beginPath();
    for (var i = 0; i < pts.length && i <= prog + 1; i++) {
      var q = pts[i].p;
      if (i === 0) c.moveTo(q[0], q[1]);
      else if (i <= prog) c.lineTo(q[0], q[1]);
      else { var k = prog - (i - 1), pr = pts[i - 1].p; c.lineTo(lerp(pr[0], q[0], k), lerp(pr[1], q[1], k)); }
    }
    c.stroke(); c.setLineDash([]);
    pts.forEach(function (o, i) {
      if (i > prog + 0.5) return;
      if (o.boss) { glow(c, o.p[0], o.p[1], 50, '#ff4433', 0.6 + 0.3 * Math.sin(S.time * 6)); disc(c, o.p[0], o.p[1], 16, '#7a1814'); disc(c, o.p[0], o.p[1], 9, '#f2e6cc'); }
      else { disc(c, o.p[0], o.p[1], 10, '#ffd34d'); disc(c, o.p[0], o.p[1], 5, '#5a3a14'); }
    });
  };
  PAINT.duo = function (c, S) {
    var W = S.W, p = S.p, T = S.time, gy = 600;
    sky(c, W, p.sky[0], p.sky[1], gy); glow(c, W * 0.5, gy, 600, '#ff6a2a', 0.35);
    hills(c, W, 560, 60, 9, '#1a1018', 70); ground(c, W, gy, '#140c12', '#2a1820');
    silhouette(c, function (cc) { BOSS_DRAW[p.a](cc, W * 0.3, gy, 22, T, false); }, '#0c0810', '#ff5a2a');
    silhouette(c, function (cc) { BOSS_DRAW[p.b](cc, W * 0.74, gy, p.b === 'boss_tempesta' ? 26 : 20, T + 1, false); }, '#0c0810', '#ff5a2a');
    rateEmit('ember', Math.random() * W, gy, 20, S.dt, { speed: 70, life: 2 });
  };
  PAINT.nonna = function (c, S) {
    var W = S.W, T = S.time;
    sky(c, W, '#e8c89a', '#c89a6a'); rect(c, -200, 470, W + 400, 400, '#8a5a3a');            // kitchen wall & counter
    for (var i = 0; i < 20; i++) rect(c, i * 80 - 40, 380, 70, 70, i % 2 ? '#3a7fb0' : '#f2ead8');        // Maltese tiles
    block(c, W * 0.08, 140, 300, 200, '#5a86c8'); rect(c, W * 0.08 + 145, 140, 10, 200, '#e8dcc0'); rect(c, W * 0.08, 235, 300, 10, '#e8dcc0');
    block(c, -100, 470, W + 300, 40, '#c89a62');
    // the pot of jackfruit stuffat
    var px = W * 0.62;
    block(c, px - 110, 360, 220, 120, '#8a3a22'); block(c, px - 125, 350, 250, 24, '#6a2a18');
    rateEmit('steam', px, 345, 18, S.dt, { dir: -PI / 2, spread: 0.6, speed: 40, r: 18, life: 2.2, jx: 120 });
    // jackfruit (big spiky green) and the radio
    disc(c, W * 0.85, 440, 50, '#8ab83a'); for (i = 0; i < 26; i++) disc(c, W * 0.85 + Math.cos(i * 2.4) * 40 * hash(i), 440 + Math.sin(i * 2.4) * 40 * hash(i), 4, '#5a8a22');
    block(c, W * 0.3, 380, 160, 96, '#4a3a2a'); disc(c, W * 0.3 + 50, 428, 30, '#2a1a10'); block(c, W * 0.3 + 96, 396, 50, 20, '#f2c230');
    line(c, W * 0.3 + 140, 380, W * 0.3 + 200, 280, '#2a2a2a', 4);
    var wv = 0.5 + 0.5 * Math.sin(T * 10);
    for (i = 1; i <= 3; i++) { c.strokeStyle = 'rgba(255,90,40,' + (wv * (1 - i * 0.25)).toFixed(2) + ')'; c.lineWidth = 3; c.beginPath(); c.arc(W * 0.3 + 200, 280, i * 16, -PI * 0.8, -PI * 0.2); c.stroke(); }
    nonnaFig(c, W * 0.47, 470, 40);
  };
  PAINT.south = function (c, S) {
    var W = S.W, T = S.time, gy = 560;
    sky(c, W, '#6a3a2a', '#f0b060', gy); glow(c, W * 0.5, 200, 260, '#fff0c0', 0.6); disc(c, W * 0.5, 200, 70, '#fff4d0');
    hills(c, W, 500, 70, 11, '#a0603a'); ground(c, W, gy, '#b37a45', '#d9a066');
    for (var i = 0; i < 3; i++) {   // dust devils
      var dx = W * (0.2 + i * 0.3) + Math.sin(T + i) * 40;
      for (var k = 0; k < 10; k++) { c.strokeStyle = 'rgba(214,170,110,' + (0.35 - k * 0.025).toFixed(3) + ')'; c.lineWidth = 3; c.beginPath(); c.ellipse(dx + Math.sin(T * 4 + k) * k * 3, gy - k * 22, 10 + k * 5, 5 + k, 0, 0, TAU); c.stroke(); }
    }
    for (i = 0; i < 12; i++) { var yy = 360 + i * 18; c.strokeStyle = 'rgba(255,240,200,0.06)'; c.lineWidth = 2; c.beginPath(); for (var x = 0; x < W; x += 30) c.lineTo(x, yy + Math.sin(x * 0.03 + T * 4 + i) * 3); c.stroke(); }
    heroBike(c, W * 0.5 + Math.sin(T * 0.5) * 40, gy, 30, { spin: T * 8, rider: true });
  };
  PAINT.ferry = function (c, S) {
    var W = S.W, T = S.time;
    sky(c, W, '#2a3a6a', '#f0a070', 430); glow(c, W * 0.7, 420, 300, '#ffc890', 0.5);
    // Gozo on the horizon with the Citadel
    hills(c, W, 430, 40, 6, '#5a4a5a', 60);
    block(c, W * 0.62, 340, 160, 70, '#6a5868'); block(c, W * 0.62 + 50, 300, 50, 50, '#6a5868'); c.fillStyle = '#6a5868'; c.beginPath(); c.arc(W * 0.62 + 75, 300, 25, PI, TAU); c.fill();
    sea(c, W, 430, '#2a6a90', '#0f3048', T);
    // the ferry crossing, the hero on deck
    var fx = W * 0.3 + S.t * 140, fy = 520 + Math.sin(T * 1.5) * 4;
    c.fillStyle = '#e8e4da'; c.beginPath(); c.moveTo(fx - 260, fy - 50); c.lineTo(fx + 260, fy - 50); c.lineTo(fx + 220, fy + 20); c.lineTo(fx - 240, fy + 20); c.fill();
    rect(c, fx - 250, fy - 20, 480, 14, '#2a5fa8'); block(c, fx - 120, fy - 130, 240, 80, '#f2eee4'); block(c, fx - 90, fy - 118, 180, 26, '#3c5a64');
    block(c, fx + 60, fy - 180, 40, 50, '#2a5fa8');
    rateEmit('smoke', fx + 80, fy - 184, 4, S.dt, { dir: -PI * 0.6, speed: 30, r: 16, life: 2.6 });
    heroBike(c, fx - 190, fy - 50, 12, { spin: 0, rider: true });
    rateEmit('dust', fx - 250, fy + 18, 10, S.dt, { dir: PI, spread: 0.4, speed: 60, r: 12, life: 1.2, col: '255,255,255' });
  };
  PAINT.boss = function (c, S) {
    var W = S.W, p = S.p, T = S.time, gy = 560, type = p.type || 'boss_corsaro';
    bossBG(c, W, type, T, S.dt, p.mode);
    var big = type === 'boss_corsaro' || type === 'boss_treno' || type === 'boss_ammiraglio' ? 1 : 0;
    var s = p.close ? (big ? 30 : 34) : (big ? 22 : 26);
    if (type === 'boss_tempesta') s *= 0.95;
    if (type === 'boss_gabbiere') s *= 0.72;
    if (type === 'boss_gladiatori') s *= 1.05;
    if (type === 'boss_ammiraglio') s *= 0.88;
    var hx = W * 0.2, bx = W * (p.close ? 0.62 : 0.68) + (big ? W * 0.05 : 0);
    if (p.mode === 'bg') { bx = W + 600; }
    if (p.mode === 'enter') bx = lerp(W + 500, bx, easeOut(S.t * 1.3));
    if (p.mode !== 'bg' || true) {
      var draw = function (cc) { BOSS_DRAW[type](cc, bx, gy, s, T, p.mode === 'down'); };
      if (p.sil) silhouette(c, draw, '#120a0e', '#ff7a2a'); else draw(c);
    }
    if (p.mode === 'enter') { rateEmit('dust', bx + 60, gy - 6, 40, S.dt, { dir: 0, spread: 0.7, speed: 160, r: 26, life: 1.6 }); }
    if (p.mode === 'down' && type === 'boss_gladiatori') {      // freed: the rust rains down into the clouds, no smoke, no fire
      rateEmit('debris', bx, gy - s * 9, 30, S.dt, { dir: PI / 2, spread: 1.2, speed: 120, r: 8, life: 1.8, col: '#8a4b2a', jx: s * 8 });
    } else if (p.mode === 'down') {
      rateEmit('smoke', bx, gy - s * 4, 14, S.dt, { dir: -PI / 2, speed: 50, r: 30, life: 2.6, jx: s * 6 });
      rateEmit('ember', bx, gy - s * 3, 20, S.dt, { speed: 90, life: 1.4, jx: s * 6 });
      if (S.time < 0.5) rateEmit('debris', bx, gy - s * 4, 60, S.dt, { dir: -PI / 2, spread: 2.4, speed: 420, r: 16, life: 1.6, col: '#4a3a30' });
    }
    if (!p.noHero && (p.mode !== 'down' || p.hero)) {
      var hxx = p.hero ? lerp(hx - 200, W * 0.35, easeOut(S.t)) : hx;
      heroBike(c, hxx, gy, p.close ? 26 : 22, { spin: p.hero ? T * 9 : 0, rider: true });
    }
  };
  PAINT.cafe_ext = function (c, S) { drawCafeExt(c, S.W, S.time, S.p, S.dt); };
  PAINT.cafe_int = function (c, S) { drawCafeInt(c, S.W, S.time, S.p, S.dt); };
  PAINT.cortado = function (c, S) {
    var W = S.W, T = S.time, cx = W * 0.5, cy = 420;
    sky(c, W, '#d8c0a0', '#8a6a4a'); rect(c, -200, 470, W + 400, 400, '#b08a5a');
    for (var i = 0; i < 9; i++) rect(c, -200, 480 + i * 30, W + 400, 3, 'rgba(90,60,30,0.25)');      // wood grain
    glow(c, cx - 200, 140, 300, '#ffd9a0', 0.5);
    // saucer, small glass, latte art (a rosetta, drawn as stacked arcs)
    c.fillStyle = '#3a2a22'; c.beginPath(); c.ellipse(cx, cy + 90, 230, 50, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(230,220,205,0.25)'; c.beginPath(); c.moveTo(cx - 140, cy - 80); c.lineTo(cx + 140, cy - 80); c.lineTo(cx + 115, cy + 92); c.lineTo(cx - 115, cy + 92); c.closePath(); c.fill();
    rect(c, cx - 132, cy - 30, 264, 120, '#6a3a1e');
    c.fillStyle = '#b07a48'; c.beginPath(); c.ellipse(cx, cy - 40, 138, 38, 0, 0, TAU); c.fill();
    c.fillStyle = '#f4e8d6';
    var pour = ease(S.t * 1.6);
    for (i = 0; i < 6; i++) { var rr = (90 - i * 13) * pour; if (rr <= 2) continue; c.beginPath(); c.ellipse(cx + 20 - i * 14, cy - 40, rr * 0.55, rr * 0.22, 0, -PI / 2, PI / 2); c.fill(); c.beginPath(); c.ellipse(cx + 20 - i * 14, cy - 40, rr * 0.55, rr * 0.22, 0, PI / 2, PI * 1.5); c.fill(); }
    if (pour > 0.5) line(c, cx + 100, cy - 40, cx - 70, cy - 40, '#f4e8d6', 4);
    c.fillStyle = '#b07a48'; for (i = 0; i < 5; i++) { c.beginPath(); c.ellipse(cx + 8 - i * 14, cy - 40, 3, 16 - i * 2, 0, 0, TAU); c.fill(); }
    rateEmit('steam', cx, cy - 60, 10, S.dt, { dir: -PI / 2, spread: 0.5, speed: 30, r: 16, life: 2.4, jx: 160 });
    // a croissant and a slice of pistachio cake beside it
    c.fillStyle = '#d89a3a'; c.beginPath(); c.ellipse(cx + 360, cy + 60, 90, 40, -0.2, PI, TAU); c.fill(); rect(c, cx + 280, cy + 50, 170, 14, '#b87a2a');
    poly(c, [cx - 420, cy + 80, cx - 260, cy + 80, cx - 300, cy - 10], '#9cc46a'); poly(c, [cx - 420, cy + 80, cx - 260, cy + 80, cx - 270, cy + 60, cx - 410, cy + 60], '#e8dcc0');
    logoN(c, W - 110, 110, 60);
  };
  PAINT.cable_fix = function (c, S) {
    var W = S.W, T = S.time, gy = 560;
    sky(c, W, '#05061a', '#1a1838', gy); stars(c, W, 3, 90, 0.9);
    sea(c, W, 470, '#0e1430', '#05081a', T); ground(c, W, gy, '#3a3040', '#5a4a5a');
    c.strokeStyle = '#151515'; c.lineWidth = 18; c.beginPath(); c.moveTo(-100, 520); c.quadraticCurveTo(W * 0.3, 560, W * 0.5, gy - 20); c.stroke();
    var gx = W * 0.5, gy2 = gy - 36, k = clamp(S.t * 1.4, 0, 1);
    block(c, gx - 50, gy2 - 20, 100, 40, '#7a7f82', '#43f3ff');
    glow(c, gx, gy2, 80 + 80 * k, '#43f3ff', 0.5 + 0.4 * Math.sin(T * 12));
    rateEmit('spark', gx, gy2, 50, S.dt, { dir: -PI / 2, spread: 3, speed: 220, life: 0.6 });
    guzeFig(c, gx - 140, gy, 34); nonnaFig(c, gx + 150, gy, 32);
    line(c, gx + 175, gy - 90, gx + 210, gy - 120, '#6a6a6a', 8); glow(c, gx + 215, gy - 125, 90, '#ffd27a', 0.6);
  };
  PAINT.depot = function (c, S) {
    var W = S.W, T = S.time, gy = 580;
    sky(c, W, '#4a6aa0', '#ffd9a0', gy); glow(c, W * 0.2, 330, 260, '#fff0c0', 0.5);
    for (var i = 0; i < 3; i++) { var tx = W * (0.25 + i * 0.25); block(c, tx - 100, gy - 220, 200, 220, ['#d8d4c8', '#c8c0b0', '#e0dcd0'][i]); rect(c, tx - 100, gy - 160, 200, 12, '#b3201a'); }
    rect(c, W * 0.1, gy - 160, W * 0.8, 10, '#5a5a5a');
    ground(c, W, gy, '#a8906a', '#c8b08a');
    for (i = 0; i < 9; i++) {   // people with jerrycans (generic figures)
      var px = W * (0.1 + i * 0.1) + Math.sin(T + i) * 6, col = ['#3a5a7a', '#7a3a3a', '#5a7a3a', '#6a5a7a'][i % 4];
      block(c, px - 12, gy - 70, 24, 46, col); disc(c, px, gy - 82, 12, '#c99a6a'); block(c, px + 12, gy - 40, 22, 28, '#d8342a');
      line(c, px - 6, gy - 24, px - 8, gy, '#2a2a2a', 6); line(c, px + 6, gy - 24, px + 8, gy, '#2a2a2a', 6);
    }
    if (Math.random() < 0.2) emit('firework', W * 0.5, 160, 20, { dir: 0, spread: TAU, speed: 160, life: 1.2, col: '255,220,120' });
  };
  PAINT.sea_dawn = function (c, S) {
    var W = S.W, T = S.time;
    sky(c, W, '#4a8ad0', '#ffe0b0', 440); glow(c, W * 0.25, 420, 300, '#fff0c0', 0.6); disc(c, W * 0.25, 420, 60, '#fff6d8');
    sea(c, W, 440, '#3a9ac0', '#1a5a80', T);
    // a real luzzu with a working sail, the fisherman waving
    var bx = W * 0.6 + Math.sin(T * 0.6) * 30, by = 520 + Math.sin(T * 1.6) * 5;
    c.save(); c.translate(bx, by);
    c.fillStyle = '#1f5fa8'; c.beginPath(); c.moveTo(-160, -60); c.quadraticCurveTo(-150, 10, -80, 10); c.lineTo(110, 10); c.quadraticCurveTo(170, 0, 175, -55); c.lineTo(140, -30); c.lineTo(-130, -30); c.closePath(); c.fill();
    rect(c, -140, -32, 290, 10, '#f2c230'); rect(c, -120, -12, 250, 7, '#d8342a');
    disc(c, -120, -18, 9, '#f2ead8'); disc(c, -121, -18, 4, '#141414');
    line(c, 10, -30, 10, -220, '#6a4a2a', 6); poly(c, [14, -215, 14, -50, 120, -60], '#f4f0e6');
    block(c, -40, -90, 34, 60, '#e8c02a'); block(c, -36, -118, 26, 26, '#c98a5a'); line(c, -10, -80, 14 + Math.sin(T * 6) * 8, -118, '#e8c02a', 10);
    c.restore();
    for (var i = 0; i < 3; i++) { var gx = ((T * 60 + i * 300) % (W + 200)) - 100; c.strokeStyle = '#f4f0e6'; c.lineWidth = 3; c.beginPath(); c.moveTo(gx - 14, 200 + i * 30); c.quadraticCurveTo(gx - 6, 190 + i * 30, gx, 200 + i * 30); c.quadraticCurveTo(gx + 6, 190 + i * 30, gx + 14, 200 + i * 30); c.stroke(); }
  };
  PAINT.fireworks = function (c, S) {
    var W = S.W, T = S.time;
    sky(c, W, '#05061a', '#2a1a4a', 520); stars(c, W, 21, 70, 0.8);
    skyline(c, W, 520, 42, '#141226', { lights: 0.95, lightCol: '#ffd27a' });
    glow(c, W * 0.5, 520, W * 0.6, '#ffb85a', 0.3);
    sea(c, W, 520, '#1a2048', '#070a1a', T);
    if (Math.random() < S.dt * 2.6) {
      var fx = W * (0.15 + Math.random() * 0.7), fy = 120 + Math.random() * 200, cols = ['255,210,120', '255,120,90', '125,249,255', '200,255,140', '255,255,255'];
      emit('firework', fx, fy, 70, { dir: 0, spread: TAU, speed: 200, life: 1.4, col: cols[Math.floor(Math.random() * cols.length)] });
      flashA = Math.max(flashA, 0.06);
    }
    heroBike(c, W * 0.5, 520, 20, { spin: 0, rider: true, fixed: true });
  };


  // ------------------------------------------------------------------ v12 world 2 painters
  // a cave vault across the top with stalactites (cheap: one polygon), dark rock gradient behind
  function caveVault(c, W, col, seed, depth) {
    c.fillStyle = col; c.beginPath(); c.moveTo(-200, -200); c.lineTo(-200, 60);
    for (var x = -200; x <= W + 200; x += 40) {
      var k = hash(seed + x * 0.37), y = 60 + Math.sin(x * 0.01 + seed) * 22;
      if (k > 0.55) { c.lineTo(x - 10, y); c.lineTo(x, y + (depth || 90) * (0.4 + k)); c.lineTo(x + 10, y); }
      else c.lineTo(x, y + k * 20);
    }
    c.lineTo(W + 200, -200); c.closePath(); c.fill();
  }
  function rustVeins(c, W, seed, T, a) {
    c.lineWidth = 3;
    for (var i = 0; i < 9; i++) {
      var x = hash(seed + i) * W, y = 140 + hash(seed + i * 2.3) * 340, pul = 0.5 + 0.5 * Math.sin(T * 2 + i);
      c.strokeStyle = 'rgba(255,' + (90 + 40 * pul | 0) + ',40,' + ((0.35 + 0.4 * pul) * a).toFixed(3) + ')';
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 30, y + 14); c.lineTo(x + 46, y + 4); c.lineTo(x + 80, y + 22); c.stroke();
      glow(c, x + 40, y + 10, 60, '#ff5a2a', 0.18 * pul * a);
    }
  }
  function headlight(c, x, y, len, a) {
    var g2 = c.createLinearGradient(x, y, x + len, y);
    g2.addColorStop(0, 'rgba(255,240,190,' + (0.45 * a).toFixed(3) + ')'); g2.addColorStop(1, 'rgba(255,240,190,0)');
    c.fillStyle = g2; c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + len, y - len * 0.28); c.lineTo(x + len, y + len * 0.22); c.lineTo(x, y + 6); c.closePath(); c.fill();
  }
  function spiral(c, x, y, r, col, w, rot) {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    for (var a = 0; a < 16; a += 0.25) { var rr = r * a / 16, px = x + Math.cos(a + (rot || 0)) * rr, py = y + Math.sin(a + (rot || 0)) * rr; if (a === 0) c.moveTo(px, py); else c.lineTo(px, py); }
    c.stroke();
  }
  // p.kind: 'rail' (war tunnels, old railway) | 'cave' (Għar Dalam) | 'sea' (sea caves) | 'hypo' (Hypogeum) | 'lake' (Ruggine Madre)
  PAINT.under = function (c, S) {
    var W = S.W, p = S.p, T = S.time, gy = p.gy || 590, i, k = p.kind || 'rail';
    var pal = { rail: ['#07060a', '#2a1c14', '#3a2c22', '#6a5442'], cave: ['#03080d', '#13303c', '#22404c', '#6a7a76'], sea: ['#02101a', '#0c4a60', '#123848', '#4a6a70'],
      hypo: ['#0a0406', '#3a1410', '#4e241a', '#a8744a'], lake: ['#0c0204', '#4a0e0a', '#5e2014', '#6a3020'] }[k] || ['#07060a', '#2a1c14', '#3a2c22', '#6a5442'];
    sky(c, W, pal[0], pal[1], gy);
    hills(c, W, 470, 90, 3, pal[2], 50);
    if (k === 'lake') {
      var heal = !!p.heal, red = heal ? Math.max(0, 1 - S.t * 1.2) : 1;
      glow(c, W * 0.5, gy - 40, 620, heal ? '#c8a070' : '#ff3a1a', 0.35 + 0.25 * red);
      c.fillStyle = grad(c, gy - 60, H, [[0, heal ? lerpHex('#ff5a2a', '#6a6058', 1 - red) : '#ff5a2a'], [1, heal ? '#2a2420' : '#5a0e06']]);
      c.fillRect(-200, gy - 60, W + 400, H);
      for (i = 0; i < 14; i++) { var bx = hash(i * 3) * W, by = gy - 40 + hash(i * 7) * 120, pb = 0.5 + 0.5 * Math.sin(T * 3 + i); disc(c, bx, by, 4 + 6 * pb * red, 'rgba(255,200,120,' + (0.5 * red).toFixed(3) + ')'); }
      if (p.dust || heal) rateEmit('dust', Math.random() * W, gy - 50, 30 * (1 - red) + 4, S.dt, { dir: -PI / 2, spread: 0.8, speed: 30, r: 26, life: 3, col: '170,150,130' });
      else rateEmit('ember', Math.random() * W, gy - 50, 18, S.dt, { speed: 50, life: 2 });
    } else if (k === 'sea') {
      sea(c, W, gy - 30, '#0c6a88', '#06283a', T);
      for (i = 0; i < 9; i++) { var cx = W * (0.08 + i * 0.11), cy = gy - 60 - hash(i) * 40; poly(c, [cx - 12, cy, cx, cy - 40 - hash(i + 3) * 30, cx + 12, cy], '#5af0ff'); glow(c, cx, cy - 20, 50, '#5af0ff', 0.35 + 0.15 * Math.sin(T * 3 + i)); }
    } else {
      ground(c, W, gy, pal[3], shade(pal[3], 0.2));
      if (k === 'rail') {
        for (i = 0; i < 26; i++) rect(c, ((i * 70 - T * (p.bike ? 160 : 20)) % (W + 140) + W + 140) % (W + 140) - 70, gy + 8, 44, 10, '#3a2a1e');
        rect(c, -200, gy + 2, W + 400, 6, '#8a8a88'); rect(c, -200, gy + 20, W + 400, 6, '#7a7a78');
        for (i = 0; i < 6; i++) { var ax = W * (0.05 + i * 0.19); rect(c, ax, 150, 16, gy - 150, '#4a3424'); rect(c, ax - 20, 150, 56, 14, '#5a4030'); }
        if (p.lamps || true) for (i = 0; i < 4; i++) { var lx = W * (0.15 + i * 0.24); line(c, lx, 150, lx, 190, '#2a2420', 2); disc(c, lx, 196, 8, '#ffd27a'); glow(c, lx, 200, 110, '#ffb85a', 0.45 + 0.08 * Math.sin(T * 7 + i)); }
      } else if (k === 'cave') {
        for (i = 0; i < 7; i++) { var sx = W * (0.05 + i * 0.15), sh = 40 + hash(i) * 70; poly(c, [sx - 18, gy, sx, gy - sh, sx + 18, gy], '#4a5a5c'); }
        for (i = 0; i < 6; i++) { var fx = W * (0.1 + i * 0.16); disc(c, fx, gy - 6, 9, '#7affc8'); glow(c, fx, gy - 8, 60, '#7affc8', 0.4 + 0.1 * Math.sin(T * 2 + i)); }
        if (p.bones) for (i = 0; i < 5; i++) { var ox = W * (0.2 + i * 0.15); line(c, ox - 30, gy - 6, ox + 30, gy - 10, '#e9dcc0', 8); disc(c, ox - 32, gy - 6, 7, '#e9dcc0'); disc(c, ox + 32, gy - 10, 7, '#e9dcc0'); }
      } else {   // hypo
        for (i = 0; i < 5; i++) { var px = W * (0.1 + i * 0.2); rect(c, px - 22, 200, 44, gy - 200, '#7a4a30'); rect(c, px - 34, 186, 68, 18, '#8a5a3c'); }
        if (p.spirals) for (i = 0; i < 6; i++) spiral(c, W * (0.08 + i * 0.17), 260 + (i % 2) * 60, 34, p.calm ? 'rgba(181,72,42,0.75)' : 'rgba(255,90,40,' + (0.6 + 0.3 * Math.sin(T * 3 + i)).toFixed(2) + ')', 4, p.calm ? 0 : T * 0.8 + i);
      }
    }
    caveVault(c, W, '#050306', 7 + (k.length * 3), 110);
    if (p.veins || k === 'rail' || k === 'hypo') rustVeins(c, W, 11, T, p.calm ? 0.2 : 1);
    if (Math.random() < 0.25) emit('steam', Math.random() * W, 120, 1, { dir: PI / 2, spread: 0.1, speed: 160, r: 2, life: 1.2 });   // drips
    if (p.bike) {
      var hx = p.land ? lerp(W * 0.3, W * 0.42, easeOut(S.t)) : W * 0.4;
      headlight(c, hx + 60, gy - 42, 520, 1);
      heroBike(c, hx, gy, 26, { spin: T * 8, rider: true });
      if (p.land && S.t < 0.25) rateEmit('dust', hx, gy - 4, 80, S.dt, { dir: -PI / 2, spread: 2.4, speed: 140, r: 22, life: 1.4, col: '140,110,90' });
    }
    if (p.far) { glow(c, W * 0.5, gy + 60, 340, '#ff3a1a', 0.3 + 0.15 * Math.sin(T * 1.6)); }
  };
  function lerpHex(a, b, t) {
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), r = ((x >> 16) & 255) + (((y >> 16) & 255) - ((x >> 16) & 255)) * t,
      g2 = ((x >> 8) & 255) + (((y >> 8) & 255) - ((x >> 8) & 255)) * t, b2 = (x & 255) + ((y & 255) - (x & 255)) * t;
    return 'rgb(' + (r | 0) + ',' + (g2 | 0) + ',' + (b2 | 0) + ')';
  }
  // the quay of the Grand Harbour breaks and the bike drops into the glow below
  PAINT.collapse = function (c, S) {
    var W = S.W, p = S.p, T = S.time, t = S.t, gy = 500, i;
    sky(c, W, '#0a0820', '#3a1a3a', 470); stars(c, W, 31, 50, 0.6);
    skyline(c, W, 450, 91, '#1c1426', { lights: 0.6, lightCol: '#ffd27a' });
    sea(c, W, 450, '#1a2448', '#0a0e20', T);
    var ph = p.phase || 'crack', open = ph === 'crack' ? 0 : (ph === 'split' ? easeOut(t * 1.4) : 1);
    var fall = ph === 'fall' ? t : 0;
    c.save(); c.translate(0, -fall * 420);
    // the quay: two slabs drifting apart over a red glowing hole
    var mid = W * 0.5, gap = open * 220;
    glow(c, mid, gy + 120, 200 + gap * 1.5, '#ff3a1a', 0.2 + 0.5 * open);
    rect(c, mid - gap / 2 - 10, gy + 10, gap + 20, 900, '#120406');
    for (i = 0; i < 5; i++) { var vy = gy + 80 + i * 120; line(c, mid - gap / 2, vy, mid + gap / 2, vy + 30, 'rgba(255,90,40,' + (0.4 * open).toFixed(2) + ')', 4); }
    c.save(); c.translate(mid - gap / 2, gy); c.rotate(-open * 0.08); block(c, -W, 0, W, 260, '#5a4652'); rect(c, -W, 0, W, 8, '#7a6672'); c.restore();
    c.save(); c.translate(mid + gap / 2, gy); c.rotate(open * 0.1); block(c, 0, 0, W, 260, '#5a4652'); rect(c, 0, 0, W, 8, '#7a6672'); c.restore();
    if (ph === 'crack') { for (i = 0; i < 6; i++) line(c, mid + (hash(i) - 0.5) * 60 * t, gy, mid + (hash(i + 9) - 0.5) * 120, gy + 40 + 40 * hash(i + 2) * t * 3, '#1a0a0a', 4); }
    if (open > 0.1 && ph !== 'fall') rateEmit('debris', mid, gy + 10, 40, S.dt, { dir: PI / 2, spread: 1.4, speed: 160, r: 12, life: 1.6, col: '#5a4652' });
    c.restore();
    // the bike: rides, wobbles on the edge, then falls tumbling through the glow
    var bx = ph === 'crack' ? W * 0.34 : (ph === 'split' ? W * 0.45 : mid), by = ph === 'fall' ? 200 + t * 260 : gy;
    c.save(); c.translate(bx, by); c.rotate(ph === 'fall' ? t * 5 : (ph === 'split' ? Math.sin(T * 14) * 0.08 * open : 0));
    heroBike(c, 0, 0, 24, { spin: T * (ph === 'crack' ? 8 : 2), rider: true });
    c.restore();
    if (ph === 'fall') { glow(c, W * 0.5, H, 520, '#ff3a1a', 0.5); rateEmit('ember', Math.random() * W, H, 40, S.dt, { speed: 200, life: 1.4 }); }
  };

  // world-2 bosses (face LEFT, x,y = ground point, s = px per unit)
  BOSS_DRAW.boss_treno = function (c, x, y, s, t, down) {
    c.save(); c.translate(x, y); if (down) c.rotate(0.03);
    var spin = down ? 0 : t * 6;
    [-5.6, -4.2, 3.4, 4.9].forEach(function (k) { wheel(c, k * s, -0.6 * s, 0.6 * s, spin, '#141212', '#6a1c18', false); });
    [-2.6, -0.6, 1.4].forEach(function (k) { wheel(c, k * s, -1.0 * s, 1.0 * s, spin, '#141212', '#8a2a20', false); });
    line(c, -2.6 * s + Math.cos(spin) * 0.5 * s, -1.0 * s + Math.sin(spin) * 0.5 * s, 1.4 * s + Math.cos(spin) * 0.5 * s, -1.0 * s + Math.sin(spin) * 0.5 * s, '#b9b2a6', s * 0.18);
    // boiler towards the hero (left), cab and tender at the back (right)
    block(c, -6.2 * s, -4.4 * s, 6.8 * s, 2.8 * s, '#26282a', down ? null : '#7affc8');
    for (var i = 0; i < 4; i++) rect(c, (-5.6 + i * 1.6) * s, -4.4 * s, 0.18 * s, 2.8 * s, '#3c3e40');
    block(c, -5.4 * s, -6.4 * s, 0.9 * s, 2.0 * s, '#1d1e20'); block(c, -5.65 * s, -6.7 * s, 1.4 * s, 0.4 * s, '#3c3e40');
    block(c, -2.8 * s, -5.0 * s, 1.0 * s, 0.6 * s, '#3c3e40');
    poly(c, [-6.2 * s, -1.6 * s, -7.4 * s, -0.2 * s, -6.2 * s, -0.2 * s], '#5a2414');
    block(c, 0.6 * s, -5.8 * s, 2.6 * s, 4.2 * s, '#2f2b2a'); block(c, 1.0 * s, -5.0 * s, 1.2 * s, 1.3 * s, down ? '#2a3a34' : '#7affc8');
    glow(c, 1.6 * s, -4.4 * s, 2.4 * s, '#7affc8', down ? 0.1 : 0.5);
    block(c, 3.2 * s, -3.8 * s, 3.0 * s, 2.4 * s, '#2c2a2c'); for (i = 0; i < 4; i++) disc(c, (3.6 + i * 0.7) * s, -3.9 * s, 0.3 * s, Math.sin(t * 5 + i) > 0 ? '#ff7a1a' : '#3a2a20');
    // ghost headlamp
    disc(c, -6.4 * s, -3.4 * s, 0.45 * s, down ? '#4a5a54' : '#c8fff0'); if (!down) glow(c, -7.4 * s, -3.4 * s, 4 * s, '#7affc8', 0.5);
    if (!down) for (i = 0; i < 4; i++) { var u = (t * 0.6 + i / 4) % 1; c.fillStyle = 'rgba(200,255,235,' + (0.35 * (1 - u)).toFixed(3) + ')'; c.beginPath(); c.arc((-5.0 + u * 4) * s, (-7.2 - u * 3) * s, (0.5 + u * 1.2) * s, 0, TAU); c.fill(); }
    c.restore();
  };
  BOSS_DRAW.boss_elefante = function (c, x, y, s, t, down) {
    c.save(); c.translate(x, y);
    var sit = down ? 1.2 : 0, walk = down ? 0 : Math.sin(t * 3) * 0.3;
    [[-2.0, walk], [-0.9, -walk], [1.0, walk], [2.0, -walk]].forEach(function (L, i) {
      block(c, (L[0] - 0.35 + L[1] * 0.2) * s, (-2.0 + sit * (i > 1 ? 0.8 : 0.2)) * s, 0.7 * s, (2.0 - sit * (i > 1 ? 0.8 : 0.2)) * s, i % 2 ? '#cdbd98' : '#e9dcc0');
      rect(c, (L[0] - 0.38) * s, -1.2 * s, 0.76 * s, 0.18 * s, '#3a3634');
    });
    c.save(); c.translate(0, sit * 0.4 * s); c.rotate(down ? 0.12 : 0);
    block(c, -2.6 * s, -5.0 * s, 5.0 * s, 3.0 * s, '#4a4442', '#ff6a2a');
    for (var i = 0; i < 6; i++) line(c, (-1.9 + i * 0.7) * s, -5.0 * s, (-1.7 + i * 0.7) * s, -3.0 * s, '#e9dcc0', s * 0.2);
    // head (left), ear, tusks, trunk
    block(c, -4.0 * s, -5.4 * s, 1.6 * s, 1.9 * s, '#5c5450');
    poly(c, [-2.6 * s, -5.6 * s, -1.4 * s, -6.2 * s, -1.2 * s, -4.4 * s, -2.4 * s, -3.8 * s], '#3c3634');
    disc(c, -3.5 * s, -4.9 * s, 0.22 * s, down ? '#2a1a10' : '#ff8a3a'); if (!down) glow(c, -3.5 * s, -4.9 * s, 1.2 * s, '#ff6a2a', 0.5);
    poly(c, [-3.6 * s, -3.8 * s, -5.6 * s, -3.2 * s, -6.0 * s, -4.0 * s, -5.6 * s, -3.6 * s, -3.8 * s, -3.4 * s], '#e9dcc0');
    var tr = down ? 0 : Math.sin(t * 2) * 0.4;
    line(c, -4.0 * s, -4.0 * s, (-4.6 - tr * 0.3) * s, -2.6 * s, '#4a4442', s * 0.5); line(c, (-4.6 - tr * 0.3) * s, -2.6 * s, (-4.2 + tr) * s, -1.4 * s, '#4a4442', s * 0.4);
    c.restore();
    c.restore();
  };
  BOSS_DRAW.boss_regina = function (c, x, y, s, t, down) {
    c.save();
    var fy = down ? y - 1.4 * s : y - 7.5 * s + Math.sin(t * 2) * 0.5 * s;
    c.translate(x, fy); c.rotate(down ? 0.3 : 0);
    glow(c, 0, 0, 6 * s, '#ff5a2a', down ? 0.15 : 0.45);
    var fl = down ? 0.1 : Math.sin(t * 4) * 0.4;
    [-1, 1].forEach(function (sd) {
      poly(c, [0.3 * sd * s, -0.6 * s, 2.0 * sd * s, (-2.2 - fl) * s, 4.2 * sd * s, (-1.8 - fl) * s, 3.8 * sd * s, (-0.4 - fl) * s, 3.2 * sd * s, (0.2 - fl) * s, 2.4 * sd * s, (-0.2 - fl) * s, 1.6 * sd * s, (0.6 - fl) * s], sd < 0 ? '#6a2a1a' : '#7e3420');
      spiral(c, 2.4 * sd * s, (-1.0 - fl) * s, 0.6 * s, 'rgba(216,120,58,0.8)', Math.max(1, s * 0.08), t * sd);
    });
    poly(c, [-0.6 * s, -0.4 * s, 0.6 * s, -0.4 * s, 1.6 * s, 2.8 * s, -1.6 * s, 2.8 * s], '#5a1e14');
    block(c, -0.45 * s, -1.6 * s, 0.9 * s, 1.3 * s, '#4a2a24');
    block(c, -0.35 * s, -2.5 * s, 0.7 * s, 0.85 * s, '#6a4a40');
    rect(c, -0.25 * s, -2.15 * s, 0.18 * s, 0.1 * s, down ? '#3a2a20' : '#ffd34d'); rect(c, 0.06 * s, -2.15 * s, 0.18 * s, 0.1 * s, down ? '#3a2a20' : '#ffd34d');
    for (var i = 0; i < 5; i++) poly(c, [(-0.4 + i * 0.2) * s, -2.6 * s, (-0.3 + i * 0.2) * s, (-3.1 - (i === 2 ? 0.3 : 0)) * s, (-0.2 + i * 0.2) * s, -2.6 * s], i === 2 ? '#d8783a' : '#8a4b2a');
    disc(c, 0, -1.0 * s, 0.25 * s, down ? '#5a2a1a' : '#ff5a2a');
    c.restore();
  };

  // ------------------------------------------------------------------ v13 world 3 painters (Malta nel Cielo)
  // a bank of puffy clouds: one path, one fill (cheap)
  function cloudBank(c, W, y, T, col, speed, seed, solid) {
    c.fillStyle = col; c.beginPath();
    for (var i = 0; i < 12; i++) {
      var cx = (((i * 173 + T * (speed || 12)) % (W + 400)) + W + 400) % (W + 400) - 200, cy = y + hash(seed + i) * 26, r = 60 + hash(seed + i * 2.3) * 60;
      c.moveTo(cx + r, cy); c.ellipse(cx, cy, r, r * 0.5, 0, 0, TAU);
    }
    c.fill();
    if (solid) c.fillRect(-200, y + 20, W + 400, H - y + 200);
  }
  // a floating chunk of Malta: limestone top with a few buildings (houses, a dome, a bastion), rocky underside
  // (x, y) = centre of the top surface, w = width. o: {chainTo:[x,y], snap, bob}
  function floatIsle(c, x, y, w, seed, T, o) {
    o = o || {};
    y += Math.sin(T * 0.8 + seed) * (o.bob == null ? 6 : o.bob);
    if (o.chainTo) {
      c.save(); c.strokeStyle = '#2a1c18'; c.lineWidth = 5; c.setLineDash([9, 5]);
      c.beginPath(); c.moveTo(x, y - 10); c.lineTo(o.chainTo[0], o.chainTo[1]); c.stroke(); c.setLineDash([]); c.restore();
    } else if (o.snap) {   // a broken chain swinging above the chunk
      var sw = Math.sin(T * 2 + seed) * 0.3;
      c.save(); c.strokeStyle = '#3a2a24'; c.lineWidth = 4; c.setLineDash([8, 5]);
      c.beginPath(); c.moveTo(x, y - 10); c.lineTo(x + Math.sin(sw) * 70, y - 10 - Math.cos(sw) * 70); c.stroke(); c.setLineDash([]); c.restore();
    }
    poly(c, [x - w / 2, y, x + w / 2, y, x + w * 0.3, y + w * 0.28, x + w * 0.06, y + w * 0.55, x - w * 0.16, y + w * 0.36, x - w * 0.36, y + w * 0.2], '#8a6a48');
    poly(c, [x - w * 0.05, y, x + w / 2, y, x + w * 0.3, y + w * 0.28, x + w * 0.06, y + w * 0.55], '#6e5238');
    rect(c, x - w / 2, y - 10, w, 12, '#e2c48a');
    var n = Math.max(1, Math.floor(w / 46)), bx = x - w / 2 + 10;
    for (var i = 0; i < n; i++) {
      var k = hash(seed + i * 3.7), bw = 26 + hash(seed + i) * 18, bh = 22 + k * 36;
      if (bx + bw > x + w / 2 - 6) break;
      if (k > 0.78 && w > 150) {      // a church dome with its lantern
        rect(c, bx, y - 10 - 34, 44, 34, '#d8b47a'); c.fillStyle = '#c8a46a'; c.beginPath(); c.arc(bx + 22, y - 44, 18, PI, TAU); c.fill();
        rect(c, bx + 19, y - 72, 6, 12, '#c8a46a'); bx += 50; continue;
      }
      block(c, bx, y - 10 - bh, bw, bh, k > 0.5 ? '#e8d0a0' : '#d6b680');
      if (k > 0.35) rect(c, bx + bw * 0.3, y - 10 - bh * 0.6, bw * 0.4, 6, '#2f6a3a');   // a green Maltese balcony
      bx += bw + 6;
    }
    if (w > 120) poly(c, [x + w / 2 - 44, y - 10, x + w / 2 - 30, y - 40, x + w / 2, y - 40, x + w / 2, y - 10], '#cdb07a');   // a bastion corner
  }
  // L'Arca della Ruggine: a colossal flying rust fortress. (x, y) = centre of the hull, k = scale (1 = fills the sky)
  function arcaShip(c, x, y, k, T, o) {
    o = o || {};
    var col = o.col || '#2e1c1c', a = o.alpha == null ? 1 : o.alpha, heart = o.heart == null ? 1 : o.heart;
    c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(k, k); c.rotate(o.tilt || 0);
    if (o.chains) {
      c.strokeStyle = '#1e1414'; c.lineWidth = 5; c.setLineDash([10, 6]);
      for (var i = 0; i < 5; i++) { var cx = -360 + i * 180; c.beginPath(); c.moveTo(cx, 70); c.lineTo(cx + Math.sin(T + i) * 20, 70 + 260 + hash(i) * 120); c.stroke(); }
      c.setLineDash([]);
    }
    // hull: long keel with a ram at the front (left)
    poly(c, [-560, -30, 520, -40, 560, 10, 420, 80, -380, 90, -600, 20], col);
    poly(c, [-600, 20, -380, 90, 420, 80, 300, 120, -300, 125], shade(col, -0.3));
    // superstructure: towers, stacks, cranes, a bridge
    block(c, -300, -120, 160, 90, shade(col, 0.12)); block(c, -100, -190, 120, 160, shade(col, 0.08)); block(c, 80, -140, 200, 110, shade(col, 0.15));
    block(c, -60, -260, 50, 80, shade(col, 0.05)); block(c, 320, -100, 120, 70, shade(col, 0.1));
    rect(c, 120, -230, 26, 100, shade(col, -0.1)); rect(c, 180, -250, 26, 120, shade(col, -0.1));
    line(c, -240, -120, -320, -230, shade(col, 0.1), 8); line(c, -320, -230, -420, -180, shade(col, 0.1), 6);
    for (i = 0; i < 24; i++) rect(c, -520 + i * 44, -52, 24, 14, col);                                     // crenellations along the rail
    for (i = 0; i < 9; i++) rect(c, -280 + i * 70, -20, 30, 10, 'rgba(255,170,90,' + (0.35 + 0.25 * Math.sin(T * 2 + i)).toFixed(3) + ')');   // port lights
    for (i = 0; i < 5; i++) disc(c, -460 + i * 210, 30 + hash(i) * 30, 16 + hash(i * 3) * 14, 'rgba(160,70,30,0.45)');                      // rust patches
    flag(c, 500, -40, 16, GANGS[2], T, 7);
    // propellers on outriggers
    [-420, -120, 200, 440].forEach(function (px, n) {
      line(c, px, 40, px, 150, shade(col, 0.05), 10);
      c.fillStyle = 'rgba(200,190,180,0.25)'; c.beginPath(); c.ellipse(px, 160, 70, 14, 0, 0, TAU); c.fill();
      var ang = T * 14 + n; line(c, px - Math.cos(ang) * 68, 160, px + Math.cos(ang) * 68, 160, shade(col, 0.2), 6);
    });
    // the Cuore dell'Arca glowing through the belly
    if (heart > 0.02) { glow(c, 40, 100, 220, '#ff5a1a', 0.55 * heart * (0.8 + 0.2 * Math.sin(T * 3))); disc(c, 40, 100, 30, rgba('#ff7a2a', 0.9 * heart)); }
    c.restore();
  }
  // the old Valletta–Gozo rider flying, sitting on the bike in mid-air
  function flyingBike(c, x, y, s, T, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || 0);
    heroBike(c, 0, 0, s, { spin: T * 6, rider: true });
    c.restore();
  }
  // above the clouds. p.kind: 'isole' (bright, floating islands) | 'storm' (lightning, rain) | 'arca' (rust dusk, ON or near the Arca) | 'dawn' (finale)
  // p: {arca: 0..1 silhouette size, isles: n, chains, lift, reveal, fly, bike, gy (ground/deck line), deck, core, heart, descend, snap, sea, land, settle, runway}
  PAINT.sky = function (c, S) {
    var W = S.W, p = S.p || {}, T = S.time, t = S.t, k = p.kind || 'isole', i;
    var pal = { isole: ['#2f6fc0', '#cfe8ff', '#ffffff'], storm: ['#11141e', '#4a5262', '#3a404c'], arca: ['#2a1a2a', '#d0683a', '#e8b8a0'], dawn: ['#4a8ad0', '#ffd8a8', '#fff4e4'] }[k] || ['#2f6fc0', '#cfe8ff', '#ffffff'];
    sky(c, W, pal[0], pal[1], 600);
    if (k === 'isole' || k === 'dawn') { var sx = k === 'dawn' ? W * 0.3 : W * 0.82, sy = k === 'dawn' ? 330 : 150; glow(c, sx, sy, 260, '#fff1c1', 0.7); disc(c, sx, sy, 44, '#fff8e0'); }
    if (k === 'arca') glow(c, W * 0.2, 470, 380, '#ffb070', 0.45);
    // far clouds
    cloudBank(c, W, 470, T, k === 'storm' ? 'rgba(40,44,56,0.7)' : rgba(pal[2], 0.35), 8, 3);
    // the Arca far away (or huge, on the reveal)
    var ak = p.arca || 0;
    if (ak > 0) {
      var akk = p.reveal ? 0.78 : 0.2 + ak * 0.55, ay = p.reveal ? lerp(-120, 250, easeOut(t * 1.2)) : 90 + 140 * akk, ax = W * (p.reveal ? 0.55 : (p.ax || 0.66));
      if (p.descend) ay += t * 50;
      arcaShip(c, ax, ay, akk, T, { chains: !!p.chains && !p.descend, alpha: k === 'storm' ? 0.55 : 0.9, heart: p.descend ? 0 : 1, col: k === 'dawn' ? '#4a3a3a' : '#2e1c1c' });
      if (p.reveal && t < 0.6) { c.fillStyle = 'rgba(0,0,0,' + (0.25 * (1 - t)).toFixed(3) + ')'; c.fillRect(-200, -200, W + 400, H + 400); }
    }
    // floating islands (in the finale they sink back behind Valletta's skyline)
    function isles() {
      var n = p.isles || 0, ISL = [[0.14, 330, 200, 5], [0.5, 400, 280, 11], [0.86, 300, 170, 19], [0.33, 220, 130, 23]];
      for (var j = 0; j < n && j < ISL.length; j++) {
        var q = ISL[j], ix = W * q[0], iy = q[1], up = 0;
        if (p.lift && j === 1) up = -easeOut(t) * 90;
        if (p.descend) iy += easeOut(t) * 120 + j * 10;
        if (p.land) iy = lerp(iy - 120, iy + 170, ease(t));
        var chain = p.chains && ak > 0 && !p.descend ? [ax + (j - 1) * 200 * akk, ay + 80 * akk] : null;
        floatIsle(c, ix, iy + up, q[2], q[3], T, { chainTo: chain, snap: !!p.snap, bob: p.land ? 0 : 6 });
      }
    }
    // the sea far below (finale) with Malta at home
    if (p.sea) {
      isles();
      skyline(c, W, 470, 42, '#a8906e', { lights: 0.3, lightCol: '#ffe0a0' });
      sea(c, W, 466, '#3a9ac0', '#1a5a80', T);
      if (p.settle) {      // the Arca settles gently into the sea and becomes a new island
        var sy2 = 470 + easeOut(t) * 30;
        c.save(); c.beginPath(); c.rect(-200, -200, W + 400, sy2 + 200); c.clip();
        arcaShip(c, W * 0.72, sy2 - 10, 0.32, T, { heart: 0, col: '#5a4038', tilt: 0.03 });
        c.restore();
        rect(c, W * 0.72 - 200, sy2 - 2, 400, 6, 'rgba(255,255,255,0.35)');
        for (i = 0; i < 4; i++) { var gx = W * 0.6 + ((T * 40 + i * 70) % 260), gyy = 300 + Math.sin(T * 2 + i) * 20 + i * 14; c.strokeStyle = '#f4f0e6'; c.lineWidth = 3; c.beginPath(); c.moveTo(gx - 12, gyy); c.quadraticCurveTo(gx - 6, gyy - 9, gx, gyy); c.quadraticCurveTo(gx + 6, gyy - 9, gx + 12, gyy); c.stroke(); }
      }
    }
    if (!p.sea) isles();
    // the stones of the Azure Window (Dwejra, collapsed in 2017) floating as a broken arch
    if (p.arch) {
      var wx = W * 0.85, wy = 390 + Math.sin(T * 0.7) * 8;
      poly(c, [wx - 120, wy + 40, wx - 90, wy - 120, wx - 40, wy - 130, wx - 30, wy + 20, wx - 70, wy + 110], '#c9a46a');
      poly(c, [wx + 30, wy + 30, wx + 40, wy - 110, wx + 110, wy - 100, wx + 120, wy + 50, wx + 70, wy + 120], '#b8914f');
      c.save(); c.translate(wx, wy - 150 + Math.sin(T * 0.9 + 1) * 6); c.rotate(-0.06);
      poly(c, [-130, 0, 120, -10, 130, 30, -120, 44], '#d6b27a'); rect(c, -126, 4, 250, 6, 'rgba(90,60,30,0.3)');
      c.restore();
    }
    // storm: dark clouds, rain, lightning
    if (k === 'storm') {
      for (i = 0; i < 4; i++) { c.fillStyle = 'rgba(28,30,40,0.6)'; c.beginPath(); c.ellipse(((i * 380 + T * 40) % (W + 600)) - 300, 110 + i * 34, 320, 80, 0, 0, TAU); c.fill(); }
      c.strokeStyle = 'rgba(180,200,230,0.35)'; c.lineWidth = 2; c.beginPath();
      for (i = 0; i < 40; i++) { var rx = (hash(i) * (W + 200) + T * 260) % (W + 200) - 100, ry = (hash(i * 3) * H + T * 900) % H; c.moveTo(rx, ry); c.lineTo(rx - 10, ry + 34); }
      c.stroke();
      if (Math.sin(T * 2.1 + 1) > 0.94) { bolt(c, W * (0.2 + 0.6 * hash(Math.floor(T * 2.1))), 0, 520, Math.floor(T * 7), 0.95); flashA = Math.max(flashA, 0.22); }
    }
    // near cloud sea
    if (!p.sea) cloudBank(c, W, 610, T, k === 'storm' ? '#2a2e3a' : (k === 'arca' ? '#e0a890' : pal[2]), 20, 9, true);
    // ground: an island top / the riveted deck of the Arca
    if (p.gy) {
      var gy = p.gy;
      if (p.deck) {
        // the Arca's superstructure behind the deck: towers, stacks, a crane and a deck turret (hazy behind a boss)
        if (p.haze) c.globalAlpha = 0.4;
        for (i = 0; i < 7; i++) { var tw = 70 + hash(i * 4) * 90, th = 90 + hash(i * 7) * 200; block(c, i * 190 - 60, gy - 46 - th, tw, th + 46, i % 2 ? '#3a2420' : '#44291f'); rect(c, i * 190 - 50, gy - 46 - th + 20, tw - 20, 8, 'rgba(255,170,90,0.35)'); }
        for (i = 0; i < 2; i++) { var stx = W * (0.32 + i * 0.12); rect(c, stx, gy - 330 - i * 30, 34, 300, '#2a1a16'); rateEmit('smoke', stx + 17, gy - 336 - i * 30, 4, S.dt, { speed: 40, r: 24, life: 3, col: '70,50,44' }); }
        line(c, W * 0.6, gy - 46, W * 0.66, gy - 300, '#2a1a16', 10); line(c, W * 0.66, gy - 300, W * 0.52, gy - 260, '#2a1a16', 8); line(c, W * 0.52, gy - 260, W * 0.52, gy - 180 + Math.sin(T) * 10, '#1a1210', 3);
        block(c, W * 0.06, gy - 90, 120, 44, '#5a3424'); line(c, W * 0.06 + 20, gy - 74, W * 0.06 - 90, gy - 110, '#2a1a16', 14);
        c.globalAlpha = 1;
        ground(c, W, gy, '#4a2e24', '#7a4a32');
        for (i = 0; i < 40; i++) disc(c, i * 40 - 20, gy + 16, 3, '#2a1a14');
        for (i = 0; i < 14; i++) { var px2 = i * 110 - 40; line(c, px2, gy, px2, gy - 46, '#2a1a14', 4); }
        line(c, -200, gy - 46, W + 200, gy - 46, '#2a1a14', 4);
        if (p.core) {     // the Cuore dell'Arca, far back on the deck
          var hb = p.heart ? Math.max(0, 1 - t * 1.3) : 1, pul = 0.75 + 0.25 * Math.sin(T * (p.heart ? 9 : 3));
          block(c, W * 0.74, gy - 220, 160, 220, '#3a2420');
          glow(c, W * 0.74 + 80, gy - 130, 200, '#ff5a1a', (0.15 + 0.55 * hb) * pul);
          disc(c, W * 0.74 + 80, gy - 130, 52, hb > 0.05 ? lerpHex('#5a3a30', '#ff6a2a', hb) : '#5a3a30');
          c.strokeStyle = '#2a1a14'; c.lineWidth = 6; c.beginPath(); c.arc(W * 0.74 + 80, gy - 130, 60, 0, TAU); c.stroke();
          for (i = 0; i < 5; i++) line(c, W * 0.74 + 20 + i * 30, gy - 190, W * 0.74 + 20 + i * 30, gy - 70, '#2a1a14', 4);
          if (hb > 0.2) rateEmit('ember', W * 0.74 + 80, gy - 130, 14 * hb, S.dt, { speed: 60, life: 1.4 });
          else rateEmit('smoke', W * 0.74 + 80, gy - 170, 4, S.dt, { speed: 30, r: 26, life: 3 });
        }
      } else {
        ground(c, W, gy, '#c9a46a', '#e8cc94');
        rect(c, -200, gy + 40, W + 400, H, '#8a6a48');
        if (p.runway) for (i = 0; i < 12; i++) rect(c, i * 130 - 40, gy + 14, 70, 6, '#f4ecd8');
      }
    }
    // the rider
    if (p.fly) flyingBike(c, W * 0.3 + Math.sin(T * 0.9) * 20, (p.descend ? 360 + t * 60 : 380) + Math.sin(T * 1.7) * 14, 20, T, -0.08 + Math.sin(T * 1.3) * 0.05);
    if (p.bike && p.gy) heroBike(c, W * (0.22 + 0.08 * easeOut(t)), p.gy, 24, { spin: T * 8, rider: true });
    if (p.fly && k !== 'storm') {     // wind streaks past the flying bike
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.beginPath();
      for (i = 0; i < 10; i++) { var wx2 = W + 100 - ((T * 700 + i * 173) % (W + 300)), wy2 = 160 + hash(i * 11) * 360; c.moveTo(wx2, wy2); c.lineTo(wx2 + 90, wy2); }
      c.stroke();
    }
  };
  // the Ruggine Madre erupts: p.phase 'core' (the core swells in the lake) | 'split' (Malta in cross-section splits around a red column) | 'launch' (the bike flies up into the sky)
  PAINT.eruption = function (c, S) {
    var W = S.W, p = S.p || {}, T = S.time, t = S.t, ph = p.phase || 'core', i;
    if (ph === 'core') {
      PAINT.under(c, { W: W, time: T, dt: S.dt, t: t, p: { kind: 'lake' } });
      var r = 50 + easeOut(t) * 140, beat = 0.75 + 0.25 * Math.sin(T * (6 + t * 10));
      glow(c, W * 0.5, 560, r * 3, '#ff3a1a', 0.6 * beat);
      disc(c, W * 0.5, 560, r * beat, '#ff6a2a'); disc(c, W * 0.5, 560, r * 0.55 * beat, '#ffd27a');
      for (i = 0; i < 8; i++) { var a = i * TAU / 8 + 0.2; line(c, W * 0.5 + Math.cos(a) * r, 560 + Math.sin(a) * r * 0.4, W * 0.5 + Math.cos(a) * (r + 80 * t), 560 + Math.sin(a) * (r + 80 * t) * 0.4, '#ffb25a', 3); }
      rateEmit('ember', W * 0.5, 540, 40 + 80 * t, S.dt, { speed: 160, life: 1.4, jx: r });
      heroBike(c, W * 0.18, 530, 18, { spin: 0, rider: true });
    } else if (ph === 'split') {
      sky(c, W, '#0a1030', '#3a2a5a', 300); stars(c, W, 51, 40, 0.6);
      rect(c, -200, 300, W + 400, H, '#0c2440');
      var open = easeOut(t * 1.3), gap = 30 + open * 150, mid = W * 0.5, colW = 40 + open * 110;
      [-1, 1].forEach(function (sd) {
        c.save(); c.translate(mid + sd * gap / 2, 320); c.rotate(sd * open * 0.06);
        var w2 = W * 0.42, j;
        for (j = 0; j < 4; j++) { var hh = 50 + hash(j + sd * 7) * 40; block(c, sd * (30 + j * 56) - (sd < 0 ? 44 : 0), -80 - hh, 44, hh + 40, '#e8d0a0'); }   // houses (feet buried in the rock)
        poly(c, [0, -80, sd * w2 * 0.3, -96, sd * w2 * 0.7, -60, sd * w2, 0, sd * w2, 500, 0, 500], '#c9a46a');
        for (j = 0; j < 5; j++) rect(c, sd < 0 ? -w2 : 0, 20 + j * 70, w2, 6, 'rgba(90,60,30,0.35)');
        c.restore();
      });
      c.fillStyle = grad(c, 0, H, [[0, 'rgba(255,230,170,0.95)'], [1, 'rgba(255,60,20,0.95)']]);
      c.fillRect(mid - colW / 2, -200, colW, H + 400);
      glow(c, mid, 360, 200 + colW * 2, '#ff5a1a', 0.5);
      rateEmit('debris', mid, 260, 50, S.dt, { dir: -PI / 2, spread: 1.6, speed: 520, r: 14, life: 1.4, col: '#c9a46a' });
      flyingBike(c, mid, lerp(H + 40, 120, ease(t)), 14, T * 3, T * 3);
    } else {      // launch
      var top = lerpHex('#3a1a2a', '#2f6fc0', t), bot = lerpHex('#ff5a2a', '#cfe8ff', t);
      sky(c, W, top, bot, H);
      glow(c, W * 0.5, H + 100, 600, '#ff3a1a', 0.6 * (1 - t));
      c.fillStyle = 'rgba(255,255,255,' + (0.35 + 0.35 * t).toFixed(3) + ')'; c.beginPath();
      for (i = 0; i < 9; i++) {      // puffy clouds rushing down past the bike
        var cy = ((i * 170 + T * 900) % (H + 400)) - 200, cx = hash(i * 5) * W, cr = 40 + hash(i) * 50;
        c.moveTo(cx + cr, cy); c.arc(cx, cy, cr, 0, TAU);
        c.moveTo(cx - cr * 0.3, cy + cr * 0.3); c.arc(cx - cr * 0.9, cy + cr * 0.3, cr * 0.6, 0, TAU);
        c.moveTo(cx + cr * 1.5, cy + cr * 0.3); c.arc(cx + cr * 1.0, cy + cr * 0.3, cr * 0.55, 0, TAU);
        c.rect(cx - cr * 1.4, cy + cr * 0.3, cr * 2.9, cr * 0.55);
      }
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 2; c.beginPath();
      for (i = 0; i < 18; i++) { var lx = hash(i * 9) * W, ly = ((i * 97 + T * 1400) % (H + 200)) - 100; c.moveTo(lx, ly); c.lineTo(lx, ly + 80); }
      c.stroke();
      for (i = 0; i < 4; i++) { var rx = W * (0.2 + i * 0.2), ry = 200 + ((i * 160 - T * 60) % 400 + 400) % 400; c.save(); c.translate(rx, ry); c.rotate(T * (0.5 + i * 0.2)); block(c, -18, -12, 36, 24, '#c9a46a'); c.restore(); }
      flyingBike(c, W * 0.5 + Math.sin(T * 2) * 30, 380 + Math.sin(T * 3) * 20, 24, T, Math.sin(T * 1.5) * 0.25);
    }
  };

  // world-3 bosses (face LEFT, x,y = ground point, s = px per unit)
  // Il Gabbiere dell'Arca: a ship's mast walking on four crane legs, the crow's nest on top, a lookout with a huge spyglass
  BOSS_DRAW.boss_gabbiere = function (c, x, y, s, t, down) {
    c.save(); c.translate(x, y);
    var hubY = down ? -2.4 : -6.4 + Math.sin(t * 3) * 0.15, legC = '#b5562a';
    [-4.2, -2.0, 2.0, 4.2].forEach(function (fx, i) {
      var st = down ? 0 : Math.sin(t * 3 + i * 1.6) * 0.5, footX = (down ? fx * 1.5 : fx + st) * s, kneeX = (fx * (down ? 1.2 : 0.75)) * s, kneeY = (down ? -1.2 : hubY - 1.6 - Math.abs(st)) * s;
      line(c, (fx > 0 ? 1 : -1) * 1.0 * s, hubY * s, kneeX, kneeY, legC, s * 0.32);
      line(c, kneeX, kneeY, footX, -0.3 * s, legC, s * 0.26);
      line(c, (fx > 0 ? 1 : -1) * 1.0 * s, hubY * s, footX, -0.3 * s, '#5a3a2a', s * 0.06);       // lattice brace
      block(c, footX - 0.5 * s, -0.4 * s, 1.0 * s, 0.4 * s, '#3a2a24');
    });
    block(c, -1.6 * s, (hubY - 1.2) * s, 3.2 * s, 1.4 * s, '#5a3a2a', down ? null : '#43f3ff');            // hub with the cyan weak point
    c.save(); c.translate(0, (hubY - 1.2) * s); if (down) c.rotate(-0.5);
    block(c, -0.3 * s, -8.0 * s, 0.6 * s, 8.0 * s, '#6a4a2e');                                             // the mast
    line(c, -3.0 * s, -5.2 * s, 3.0 * s, -5.2 * s, '#6a4a2e', s * 0.3);                                   // the yard
    c.strokeStyle = 'rgba(40,30,24,0.8)'; c.lineWidth = Math.max(1, s * 0.05);
    c.beginPath(); c.moveTo(-3.0 * s, -5.2 * s); c.lineTo(-1.4 * s, 0); c.moveTo(3.0 * s, -5.2 * s); c.lineTo(1.4 * s, 0); c.moveTo(0, -8.2 * s); c.lineTo(-3.0 * s, -5.2 * s); c.moveTo(0, -8.2 * s); c.lineTo(3.0 * s, -5.2 * s); c.stroke();
    // a ragged sail on the yard
    c.fillStyle = 'rgba(232,220,192,0.85)'; c.beginPath(); c.moveTo(-2.8 * s, -5.0 * s); c.lineTo(2.8 * s, -5.0 * s); c.lineTo(2.4 * s, -2.6 * s + Math.sin(t * 4) * 0.2 * s); c.lineTo(0.4 * s, -2.2 * s); c.lineTo(-0.6 * s, -2.9 * s); c.lineTo(-2.4 * s, -2.4 * s); c.closePath(); c.fill();
    // the crow's nest with the lookout
    block(c, -1.5 * s, -9.4 * s, 3.0 * s, 1.4 * s, '#7a4a2a'); rect(c, -1.5 * s, -9.0 * s, 3.0 * s, 0.14 * s, '#3a2a20'); rect(c, -1.5 * s, -8.5 * s, 3.0 * s, 0.14 * s, '#3a2a20');
    if (!down) {
      block(c, -0.6 * s, -10.6 * s, 1.1 * s, 1.3 * s, '#2a3a5a');                                         // pea coat
      block(c, -0.5 * s, -11.4 * s, 0.9 * s, 0.8 * s, '#c98a5a');
      block(c, -0.65 * s, -11.75 * s, 1.2 * s, 0.4 * s, '#1c2232');                                      // cap
      var gl = 0.5 + 0.5 * Math.sin(t * 5);
      c.save(); c.translate(-0.4 * s, -11.0 * s); c.rotate(-0.12);
      block(c, -3.6 * s, -0.25 * s, 3.4 * s, 0.5 * s, '#c8a040'); block(c, -4.3 * s, -0.35 * s, 0.8 * s, 0.7 * s, '#a88030');
      glow(c, -4.4 * s, 0, 2.2 * s, '#fff6c0', 0.4 + 0.5 * gl); disc(c, -4.35 * s, 0, 0.28 * s, '#fffbe8');
      c.restore();
      flag(c, 0.2 * s, -12.0 * s, s * 0.6, GANGS[0], t, 2.5);
    }
    c.restore();
    c.restore();
  };
  // one ghostly biplane (faces LEFT). rust: 0..1 rust and chains, ghost: aura colour
  function biplane(c, x, y, s, t, rust, ghost, rot, band) {
    c.save(); c.translate(x, y); c.rotate(rot || 0);
    glow(c, 0, 0, 5.5 * s, ghost, 0.28);
    var body = rust > 0.5 ? '#8a8f8a' : '#c8d0cc';
    poly(c, [-2.6 * s, -0.45 * s, 2.8 * s, -0.25 * s, 3.0 * s, 0.05 * s, -2.6 * s, 0.45 * s], body);
    poly(c, [2.3 * s, -0.25 * s, 3.0 * s, -1.3 * s, 3.25 * s, -0.15 * s], body);                          // fin
    rect(c, 2.3 * s, -0.12 * s, 1.0 * s, 0.18 * s, shade('#c8d0cc', -0.2));                               // tailplane
    block(c, -1.7 * s, -1.6 * s, 2.7 * s, 0.32 * s, body); block(c, -1.5 * s, 0.38 * s, 2.4 * s, 0.26 * s, shade('#c8d0cc', -0.15));
    c.strokeStyle = '#3a3a38'; c.lineWidth = Math.max(1, s * 0.08);
    c.beginPath(); c.moveTo(-1.3 * s, -1.3 * s); c.lineTo(-1.2 * s, 0.4 * s); c.moveTo(0.6 * s, -1.3 * s); c.lineTo(0.6 * s, 0.4 * s); c.stroke();
    c.lineWidth = Math.max(0.6, s * 0.03); c.beginPath(); c.moveTo(-1.3 * s, -1.3 * s); c.lineTo(0.6 * s, 0.4 * s); c.moveTo(0.6 * s, -1.3 * s); c.lineTo(-1.2 * s, 0.4 * s); c.stroke();
    disc(c, -2.65 * s, 0, 0.52 * s, '#3a3a38'); rect(c, -2.4 * s, -0.4 * s, 0.25 * s, 0.8 * s, band);      // cowling + coloured band
    var pr = Math.cos(t * 40) * 1.1 * s; line(c, -3.15 * s, -pr, -3.15 * s, pr, '#2a2826', s * 0.14);
    c.fillStyle = 'rgba(220,220,210,0.18)'; c.beginPath(); c.ellipse(-3.15 * s, 0, 0.2 * s, 1.1 * s, 0, 0, TAU); c.fill();
    rect(c, -0.5 * s, -0.75 * s, 0.7 * s, 0.32 * s, '#2a2a28');                                          // cockpit
    disc(c, -0.15 * s, -0.95 * s, 0.24 * s, rgba(ghost, 0.85));                                          // the ghost pilot: just a soft light
    line(c, -1.0 * s, 0.4 * s, -1.1 * s, 1.1 * s, '#3a3a38', s * 0.08); disc(c, -1.1 * s, 1.15 * s, 0.28 * s, '#1a1816');
    if (rust > 0) {
      c.globalAlpha = rust;
      for (var i = 0; i < 6; i++) disc(c, (-2.2 + i * 0.85) * s, (hash(i * 3) - 0.5) * 0.6 * s, 0.22 * s, '#8a4b2a');
      rect(c, -1.4 * s, -1.6 * s, 0.9 * s, 0.32 * s, '#7a3a1a');
      c.strokeStyle = '#4a2a1a'; c.lineWidth = Math.max(1, s * 0.1); c.setLineDash([s * 0.3, s * 0.18]);
      c.beginPath(); c.moveTo(0.2 * s, 0.4 * s); c.lineTo(0.2 * s + Math.sin(t * 2) * 0.6 * s, 3.2 * s); c.stroke(); c.setLineDash([]);   // a chain dangling
      c.globalAlpha = 1;
    }
    c.restore();
  }
  // Fede, Speranza e Carità: three ghostly, rust-bound biplanes in formation. Defeated (down): the rust falls away, they climb into the sun
  BOSS_DRAW.boss_gladiatori = function (c, x, y, s, t, down) {
    var F = [[-4.0, -8.4, '#7df9ff'], [3.6, -11.0, '#9affb0'], [4.2, -5.4, '#ffd27a']];
    F.forEach(function (f, i) {
      var px = x + f[0] * s, py = y + f[1] * s + Math.sin(t * 2 + i * 2) * 0.4 * s, rot = Math.sin(t * 1.4 + i) * 0.05;
      if (down) { px -= t * 1.4 * s + i * 0.3 * s; py -= t * 1.6 * s; rot = 0.3 + Math.sin(t * 4 + i) * 0.12; }   // free: climbing, rocking the wings in a salute
      biplane(c, px, py, s * (i ? 0.85 : 1), t + i, down ? Math.max(0, 0.6 - t * 0.5) : 1, down ? '#fff0b0' : '#9affd0', rot, f[2]);
    });
  };
  // L'Ammiraglio dell'Arca: a walking bridge-tower plugged by thick pipes into the Cuore dell'Arca (a rust reactor in a cage)
  BOSS_DRAW.boss_ammiraglio = function (c, x, y, s, t, down) {
    c.save(); c.translate(x, y);
    var hb = down ? 0.15 : 0.8 + 0.2 * Math.sin(t * 4), hx = 5.4 * s, hy = -5.2 * s;
    // the Cuore (behind, to the right)
    glow(c, hx, hy, 5 * s, '#ff5a1a', 0.55 * hb);
    disc(c, hx, hy, 2.0 * s, down ? '#4a2a22' : '#ff6a2a'); disc(c, hx, hy, 1.1 * s, down ? '#3a2a24' : '#ffd27a');
    c.strokeStyle = '#2a1a14'; c.lineWidth = s * 0.22; c.beginPath(); c.arc(hx, hy, 2.4 * s, 0, TAU); c.stroke();
    for (var i = 0; i < 5; i++) line(c, hx + (-1.8 + i * 0.9) * s, hy - 2.3 * s, hx + (-1.8 + i * 0.9) * s, hy + 2.3 * s, '#2a1a14', s * 0.14);
    block(c, hx - 1.6 * s, -2.6 * s, 3.2 * s, 2.6 * s, '#3a2420');
    c.save(); if (down) { c.translate(0, 2.0 * s); c.rotate(0.14); }
    // pipes from the Cuore into the tower
    c.strokeStyle = '#3a2a24'; c.lineWidth = s * 0.45;
    c.beginPath(); c.moveTo(hx - 2.2 * s, hy - 0.6 * s); c.quadraticCurveTo(3.0 * s, -9.0 * s, 1.6 * s, -8.0 * s); c.stroke();
    c.beginPath(); c.moveTo(hx - 2.2 * s, hy + 0.8 * s); c.quadraticCurveTo(3.4 * s, -3.0 * s, 1.8 * s, -6.0 * s); c.stroke();
    if (!down) for (i = 0; i < 3; i++) { var u = (t * 0.8 + i / 3) % 1; disc(c, lerp(hx - 2.2 * s, 1.6 * s, u), lerp(hy - 0.6 * s, -8.0 * s, u) - Math.sin(u * PI) * 1.6 * s, 0.22 * s, '#ffb25a'); }
    // two mech legs
    var w1 = down ? 0 : Math.sin(t * 2.4) * 0.5;
    [[-2.0, w1], [1.0, -w1]].forEach(function (L) {
      var kx = (L[0] - 0.6 + L[1] * 0.3) * s, ky = (down ? -1.6 : -3.2) * s;
      line(c, L[0] * s * 0.5, -5.2 * s, kx, ky, '#4a3028', s * 0.7); line(c, kx, ky, (L[0] + L[1]) * s, -0.4 * s, '#4a3028', s * 0.6);
      block(c, (L[0] + L[1] - 0.8) * s, -0.6 * s, 1.6 * s, 0.6 * s, '#2a1a14');
    });
    // the bridge tower
    block(c, -2.8 * s, -9.6 * s, 4.8 * s, 4.6 * s, '#5e2a1c', down ? null : '#ffb25a');
    for (i = 0; i < 5; i++) rect(c, (-2.5 + i * 0.9) * s, -8.9 * s, 0.6 * s, 0.6 * s, down ? '#2a1a14' : '#ffd27a');
    block(c, -1.8 * s, -12.4 * s, 3.2 * s, 2.8 * s, '#4a2018');
    block(c, -3.6 * s, -12.7 * s, 5.8 * s, 0.4 * s, '#3a1810');                                            // bridge wings
    line(c, -2.8 * s, -7.0 * s, -5.0 * s, -7.3 * s, '#2a2622', s * 0.5); line(c, -2.8 * s, -6.0 * s, -4.8 * s, -6.0 * s, '#2a2622', s * 0.5);   // deck guns
    line(c, 0.8 * s, -12.4 * s, 0.8 * s, -15.2 * s, '#2a1a14', s * 0.14);                                // antenna + spinning radar
    var rd = down ? 0.4 : Math.cos(t * 3); line(c, 0.8 * s - rd * 1.0 * s, -15.0 * s, 0.8 * s + rd * 1.0 * s, -15.0 * s, '#3a2a24', s * 0.22);
    block(c, 1.2 * s, -14.2 * s, 0.7 * s, 1.8 * s, '#2a1a14');
    if (!down) for (i = 0; i < 3; i++) { var su = (t * 0.5 + i / 3) % 1; disc(c, (1.55 + su * 1.2) * s, (-14.4 - su * 2.4) * s, (0.3 + su * 0.6) * s, 'rgba(60,52,48,' + (0.45 * (1 - su)).toFixed(3) + ')'); }
    if (!down) {     // the Admiral on the bridge wing: long dark coat, gold epaulettes, white beard, bicorne hat, pointing at the hero
      block(c, -3.3 * s, -14.8 * s, 1.1 * s, 2.1 * s, '#1c1a2a');
      rect(c, -3.45 * s, -14.8 * s, 0.4 * s, 0.18 * s, '#f6c35b'); rect(c, -2.35 * s, -14.8 * s, 0.4 * s, 0.18 * s, '#f6c35b');
      block(c, -3.2 * s, -15.6 * s, 0.9 * s, 0.8 * s, '#c98a5a'); block(c, -3.25 * s, -15.1 * s, 0.95 * s, 0.35 * s, '#e8e4da');
      poly(c, [-3.9 * s, -15.6 * s, -1.6 * s, -15.6 * s, -2.75 * s, -16.4 * s], '#151210'); rect(c, -3.5 * s, -15.7 * s, 1.5 * s, 0.14 * s, '#f6c35b');
      line(c, -3.2 * s, -14.4 * s, -4.6 * s, -14.9 * s + Math.sin(t * 2) * 0.2 * s, '#1c1a2a', s * 0.3);
    }
    c.restore();
    c.restore();
  };

  // silhouette of any drawing (dark fill + coloured rim), via a reusable offscreen canvas
  var silCv = null;
  function silhouette(c, fn, fill, rim) {
    var cv = c.canvas;
    if (!HAS_DOM || !cv || !cv.width) { fn(c); return; }
    if (!silCv) silCv = document.createElement('canvas');
    if (silCv.width !== cv.width || silCv.height !== cv.height) { silCv.width = cv.width; silCv.height = cv.height; }
    var o = silCv.getContext('2d');
    if (!o || !o.setTransform) { fn(c); return; }
    o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, silCv.width, silCv.height);
    var m = c.getTransform ? c.getTransform() : null;
    if (m && o.setTransform) o.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
    fn(o);
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'source-in'; o.fillStyle = fill; o.fillRect(0, 0, silCv.width, silCv.height); o.globalCompositeOperation = 'source-over';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 0.85; c.shadowColor = rim; c.shadowBlur = 18; c.drawImage(silCv, 0, 0); c.shadowBlur = 0; c.globalAlpha = 1;
    c.drawImage(silCv, 0, 0);
    c.restore();
  }

  // ------------------------------------------------------------------ NATIVOS COFFEE (drawn here, also used by the café hub)
  // the logo: a sage/mint circle with a thin dark-brown stylised "N" of two interlocking strokes
  function logoN(c, x, y, r) {
    disc(c, x, y, r, '#a9c9a0');
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = r * 0.05; c.beginPath(); c.arc(x + r * 0.08, y + r * 0.02, r * 0.42, 0, TAU); c.stroke();
    c.strokeStyle = '#4a2a1e'; c.lineWidth = Math.max(1.5, r * 0.07); c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - r * 0.42, y + r * 0.45); c.lineTo(x - r * 0.42, y - r * 0.45); c.lineTo(x + r * 0.38, y + r * 0.45); c.lineTo(x + r * 0.38, y - r * 0.45); c.stroke();
    c.beginPath(); c.moveTo(x - r * 0.3, y - r * 0.4); c.quadraticCurveTo(x - r * 0.05, y - r * 0.05, x + r * 0.5, y + r * 0.42); c.stroke();
  }
  function drawCafeExt(c, W, T, p, dt) {
    p = p || {};
    var gy = 600, night = p.evening || p.dusk;
    if (night) { sky(c, W, p.evening ? '#0c1238' : '#2a2a5a', p.evening ? '#4a3a6a' : '#f0985a', gy); if (p.evening) stars(c, W, 51, 40, 0.6); }
    else { sky(c, W, '#4a8ad0', '#ffe0b0', gy); glow(c, W * 0.15, 140, 260, '#fff0c0', 0.5); }
    // neighbours
    block(c, -60, 120, W * 0.3, gy - 120, '#d4a85a'); block(c, W * 0.74, 90, W * 0.4, gy - 90, '#cfa060');
    for (var i = 0; i < 3; i++) { block(c, W * 0.02 + i * 110, 200, 60, 90, '#5a3a2a'); block(c, W * 0.8 + i * 120, 180, 70, 100, '#5a3a2a'); }
    block(c, W * 0.8, 330, 240, 120, '#2f6a4a'); for (i = 0; i < 6; i++) rect(c, W * 0.8 + 10 + i * 38, 345, 26, 70, night ? '#ffcf7a' : '#9ec8d8');   // a Maltese closed balcony
    // the café building: warm ochre limestone, house number 6
    var bx = W * 0.3, bw = W * 0.44;
    block(c, bx, 60, bw, gy - 60, '#dcae54');
    for (i = 0; i < 14; i++) rect(c, bx, 80 + i * 38, bw, 2, 'rgba(120,80,30,0.25)');
    block(c, bx + bw * 0.12, 110, bw * 0.3, 140, '#6a4a32'); block(c, bx + bw * 0.58, 110, bw * 0.3, 140, '#6a4a32');
    rect(c, bx + bw * 0.12 + 8, 118, bw * 0.3 - 16, 124, night ? '#ffcf7a' : '#7a9aa8'); rect(c, bx + bw * 0.58 + 8, 118, bw * 0.3 - 16, 124, night ? '#ffcf7a' : '#7a9aa8');
    // the mint-green sign with thin dark-brown letters
    var sx = bx + bw * 0.06, sy = 290, sw = bw * 0.88, sh = 86;
    block(c, sx - 6, sy - 6, sw + 12, sh + 12, '#8a7a5a');
    rect(c, sx, sy, sw, sh, '#a8d8c0'); rect(c, sx, sy, sw, 6, '#c8ecd8');
    c.fillStyle = '#4a2a1e'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '300 ' + Math.round(sh * 0.72) + 'px Rubik, "Helvetica Neue", sans-serif';
    if (c.letterSpacing !== undefined) c.letterSpacing = '6px';
    c.fillText('NATIVO', sx + sw / 2, sy + sh / 2 + 2);
    if (c.letterSpacing !== undefined) c.letterSpacing = '0px';
    c.font = 'italic 300 ' + Math.round(sh * 0.2) + 'px Rubik, sans-serif'; c.fillText('coffee', sx + sw * 0.86, sy + sh * 0.78);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    // pilasters, house number, glass door with warm light, interior hints (vines, rattan lamp)
    var dy = sy + sh + 14, dh = gy - dy;
    block(c, bx + bw * 0.02, dy, bw * 0.08, dh, '#c89a4a'); block(c, bx + bw * 0.9, dy, bw * 0.08, dh, '#c89a4a');
    c.fillStyle = '#3a2a1e'; c.font = '600 22px Rubik, sans-serif'; c.fillText('6', bx + bw * 0.045, dy + 40);
    var gx = bx + bw * 0.12, gw = bw * 0.76;
    rect(c, gx, dy, gw, dh, night ? '#4a3a28' : '#3a4a4a');
    glow(c, gx + gw * 0.5, dy + dh * 0.4, gw * 0.7, '#ffcf7a', night ? 0.65 : 0.35);
    for (i = 0; i < 9; i++) { var vx = gx + 12 + i * gw / 9; c.strokeStyle = '#3f7a3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(vx, dy); c.quadraticCurveTo(vx + Math.sin(T + i) * 6, dy + 40, vx + 4, dy + 50 + hash(i) * 60); c.stroke(); }
    disc(c, gx + gw * 0.62, dy + 80, 26, '#c89a5a'); glow(c, gx + gw * 0.62, dy + 90, 70, '#ffd27a', 0.6);
    rect(c, gx + gw * 0.38, dy, 5, dh, '#2a2a2a'); rect(c, gx, dy, gw, 5, '#2a2a2a');
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.moveTo(gx + 20, dy + dh); c.lineTo(gx + 90, dy); c.lineTo(gx + 130, dy); c.lineTo(gx + 60, dy + dh); c.fill();
    logoN(c, gx + gw * 0.72, dy + dh * 0.45, 22);
    ground(c, W, gy, '#8a8070', '#b8ac98'); rect(c, -200, gy + 60, W + 400, 200, '#4a4a4e');
    // street lamp
    line(c, W * 0.2, gy, W * 0.2, 240, '#2a2a2a', 8); block(c, W * 0.2 - 4, 230, 60, 18, '#2a2a2a'); if (night) glow(c, W * 0.2 + 40, 260, 140, '#ffd27a', 0.6);
    if (p.pirates) {   // a pirate buggy parked; their weapons lean against the wall OUTSIDE the door
      buggy(c, W * 0.13, gy + 30, 16, GANGS[0], 0, { noFlag: false });
      line(c, bx + bw * 0.0 + 6, gy, bx - 20, gy - 120, '#7a7a7a', 6); line(c, bx + 14, gy, bx - 6, gy - 130, '#5a4a3a', 6); line(c, bx - 30, gy, bx - 44, gy - 100, '#9a9a9a', 5);
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.font = '600 16px Rubik, sans-serif'; c.save(); c.translate(bx - 120, gy - 150); c.rotate(-0.05);
      block(c, -10, -26, 190, 36, '#f2ead8'); c.fillStyle = '#3a2a1e'; c.fillText(M(L3('Le armi restano fuori', 'Waffen bleiben draußen', 'Las armas, fuera')), 0, -2); c.restore();
    }
    if (p.bike) heroBike(c, W * 0.86, gy + 30, 20, { spin: 0 });
    if (p.people) { for (i = 0; i < 4; i++) { var px = bx - 140 + i * 60 + (i > 1 ? bw + 200 : 0); block(c, px - 12, gy - 60, 24, 46, ['#3a5a7a', '#7a3a3a', '#5a7a3a', '#6a5a7a'][i]); disc(c, px, gy - 72, 12, '#c99a6a'); } }
    if (night) rateEmit('note', gx + gw * 0.5, dy + 60, 1.2, dt, { dir: -PI / 2, speed: 25, r: 10, life: 3, jx: gw * 0.6 });
  }
  // v11 cameo: Tung Tung Tung Sahur (the living log from the night levels) drums the beat on a cajón with his bat
  var tungBeatN = -1;
  function tungCameo(c, x, gy, T) {
    var cyc = 1.2, ph = T % cyc, beats = [0, 0.27, 0.54], hit = 0, i;
    for (i = 0; i < beats.length; i++) if (ph >= beats[i] && ph < beats[i] + 0.13) hit = 0.13 - (ph - beats[i]);
    var n = Math.floor(T / cyc) * 3 + (ph >= 0.54 ? 2 : (ph >= 0.27 ? 1 : 0));
    if (n !== tungBeatN) {
      if (tungBeatN >= 0 && RB.audio && RB.audio.sfx && cafe.el) RB.audio.sfx('tung', { dist: 18, i: n % 3 });   // soft, only in the open café
      tungBeatN = n;
    }
    block(c, x + 46, gy - 56, 60, 56, '#a8743e'); rect(c, x + 54, gy - 48, 44, 4, '#6e4422'); disc(c, x + 76, gy - 26, 9, '#3a2414');   // the cajón
    if (RB.enemies && RB.enemies.drawTungFigure) RB.enemies.drawTungFigure(c, x, gy, 160, T, hit);
    if (Math.sin(T * 0.7) > 0.82) {          // now and then he shouts it
      c.save(); c.font = 'bold 22px "Arial Black", Impact, sans-serif'; c.textAlign = 'center';
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillText('TUNG TUNG TUNG… SAHUR!', x + 2, gy - 196); c.fillStyle = '#ffe9a8'; c.fillText('TUNG TUNG TUNG… SAHUR!', x, gy - 198);
      c.restore();
    }
  }
  function drawCafeInt(c, W, T, p, dt) {
    p = p || {};
    var gy = 620, music = !!p.music;
    // back wall, floor, ceiling beam
    c.fillStyle = grad(c, 0, gy, [[0, '#eadcc2'], [1, '#d8c4a2']]); c.fillRect(-200, -200, W + 400, gy + 200);
    for (var i = 0; i < 30; i++) for (var j = 0; j < 3; j++) rect(c, -200 + i * 90 + (j % 2) * 45, gy + j * 40, 86, 36, (i + j) % 2 ? '#a89a88' : '#9a8c7a');
    rect(c, -200, gy, W + 400, 4, '#7a6a58');
    // big window to the street (left)
    var wx = W * 0.04, wy = 150, ww = W * 0.3, wh = 300;
    rect(c, wx, wy, ww, wh, music ? '#1a2448' : '#bcd8e4');
    if (!music) { block(c, wx + 10, wy + 40, ww * 0.5, wh - 40, '#d4a85a'); rect(c, wx, wy + wh - 70, ww, 70, '#8a8070'); heroBike(c, wx + ww * 0.72, wy + wh - 30, 12, { spin: 0 }); }
    else { for (i = 0; i < 3; i++) glow(c, wx + ww * (0.2 + i * 0.3), wy + 80, 50, '#ffd27a', 0.5); rect(c, wx, wy + wh - 70, ww, 70, '#2a2a34'); }
    c.strokeStyle = '#3a3a3c'; c.lineWidth = 8; c.strokeRect(wx, wy, ww, wh); line(c, wx + ww / 2, wy, wx + ww / 2, wy + wh, '#3a3a3c', 6);
    block(c, wx - 10, wy + wh, ww + 20, 16, '#d8c09a');
    for (i = 0; i < 3; i++) { block(c, wx + 20 + i * 80, wy + wh - 30, 30, 30, '#a86a4a'); c.fillStyle = '#4a8a3a'; c.beginPath(); c.arc(wx + 35 + i * 80, wy + wh - 40, 20, PI, TAU); c.fill(); }
    // mezzanine with a curved metal railing and stairs (right)
    var mx = W * 0.6, my = 250;
    rect(c, mx, my, W - mx + 200, 26, '#cbb898'); rect(c, mx, my + 26, W - mx + 200, 10, '#a8967a');
    c.strokeStyle = '#3a3a3c'; c.lineWidth = 5; c.beginPath(); c.moveTo(W + 100, my - 90); c.lineTo(mx + 60, my - 90); c.quadraticCurveTo(mx - 10, my - 90, mx - 10, my - 20); c.lineTo(mx - 10, my); c.stroke();
    for (i = 0; i < 18; i++) { var rx = mx + 70 + i * 34; if (rx > W + 100) break; line(c, rx, my - 90, rx, my, '#3a3a3c', 3); }
    if (music) for (i = 0; i < 24; i++) disc(c, mx + 40 + i * 28, my - 92 + Math.sin(i) * 3, 3.5, 'rgba(255,220,140,' + (0.6 + 0.4 * Math.sin(T * 3 + i)).toFixed(2) + ')');
    for (i = 0; i < 9; i++) block(c, mx - 30 - i * 26, my + 40 + i * 36, 70, 12, '#b89a72');                       // stairs going down
    line(c, mx - 10, my, mx - 250, my + 330, '#3a3a3c', 5);
    // light wooden counter with the pastry display
    var cx = W * 0.4, cw = W * 0.4, cy = 470;
    block(c, cx, cy, cw, gy - cy, '#e2c79a'); for (i = 0; i < 6; i++) rect(c, cx, cy + 20 + i * 24, cw, 2, 'rgba(150,110,60,0.3)');
    rect(c, cx - 10, cy - 12, cw + 20, 14, '#f0dcb4');
    var dxp = cx + cw * 0.42, dwp = cw * 0.5;
    c.fillStyle = 'rgba(220,240,240,0.35)'; c.fillRect(dxp, cy - 90, dwp, 78); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2; c.strokeRect(dxp, cy - 90, dwp, 78);
    for (i = 0; i < 3; i++) { c.fillStyle = '#d89a3a'; c.beginPath(); c.ellipse(dxp + 30 + i * 40, cy - 22, 18, 10, 0, PI, TAU); c.fill(); }      // croissants
    poly(c, [dxp + 150, cy - 14, dxp + 200, cy - 14, dxp + 185, cy - 46], '#9cc46a'); poly(c, [dxp + 150, cy - 14, dxp + 200, cy - 14, dxp + 197, cy - 22, dxp + 152, cy - 22], '#e8dcc0');   // pistachio cake
    block(c, dxp + 210, cy - 40, 50, 26, '#7a4a22'); rect(c, dxp + 222, cy - 40, 2, 26, '#e8c890'); rect(c, dxp + 236, cy - 40, 2, 26, '#e8c890');          // banana bread
    c.fillStyle = '#f2ead8'; c.beginPath(); c.arc(dxp + 40, cy - 60, 22, PI, TAU); c.fill(); rect(c, dxp + 18, cy - 60, 44, 8, '#d8342a');                  // a cake
    // espresso machine
    block(c, cx + 30, cy - 100, 150, 88, '#b8bcc0'); block(c, cx + 50, cy - 70, 24, 30, '#3a3a3a'); block(c, cx + 120, cy - 70, 24, 30, '#3a3a3a');
    rateEmit('steam', cx + 105, cy - 104, 3, dt, { dir: -PI / 2, speed: 25, r: 10, life: 2, jx: 50 });
    // bar stools
    for (i = 0; i < 2; i++) { var sx = W * 0.08 + i * 120; disc(c, sx, gy - 100, 22, '#4a3a2a'); line(c, sx - 14, gy - 96, sx - 22, gy, '#2a2a2a', 4); line(c, sx + 14, gy - 96, sx + 22, gy, '#2a2a2a', 4); }
    // keyboard piano + a singer at the mic (generic silhouettes, only on music evenings)
    var px = W * 0.25;
    if (music) glow(c, px, gy - 120, 220, '#ffcf7a', 0.35);
    block(c, px - 90, gy - 120, 180, 24, '#1c1c1e'); for (i = 0; i < 14; i++) rect(c, px - 84 + i * 12.5, gy - 116, 9, 12, '#f4f0e6');
    line(c, px - 70, gy - 96, px - 80, gy, '#2a2a2a', 4); line(c, px + 70, gy - 96, px + 80, gy, '#2a2a2a', 4);
    if (music) {
      var sway = Math.sin(T * 2) * 4;
      block(c, px - 30, gy - 170, 30, 52, '#4a3a5a'); disc(c, px - 15, gy - 184, 14, '#3a2a2a');             // pianist (generic)
      var sx2 = px + 150 + sway;
      c.fillStyle = '#5a6aa8'; c.beginPath(); c.moveTo(sx2 - 22, gy - 150); c.lineTo(sx2 + 22, gy - 150); c.lineTo(sx2 + 34, gy - 20); c.lineTo(sx2 - 34, gy - 20); c.fill();   // singer (generic dress silhouette)
      disc(c, sx2, gy - 168, 16, '#3a2a2a'); line(c, sx2 + 30, gy - 20, sx2 + 30, gy - 150, '#2a2a2a', 3); disc(c, sx2 + 22, gy - 156, 6, '#2a2a2a');
      rateEmit('note', sx2, gy - 190, 2.2, dt, { dir: -PI / 2, spread: 1.2, speed: 40, r: 12, life: 3 });
      rateEmit('note', px, gy - 140, 1.4, dt, { dir: -PI / 2, spread: 1.2, speed: 40, r: 10, life: 3 });
      tungCameo(c, px + 240, gy - 2, T);
    }
    // potted plant
    block(c, W * 0.92, gy - 80, 70, 80, '#a86a4a');
    for (i = 0; i < 7; i++) { c.fillStyle = '#3f8a3a'; c.save(); c.translate(W * 0.92 + 35, gy - 80); c.rotate(-1.2 + i * 0.4 + Math.sin(T + i) * 0.05); c.beginPath(); c.ellipse(0, -60, 22, 50, 0, 0, TAU); c.fill(); c.restore(); }
    if (p.pirates) {   // pirates sipping cortados at the counter, weapons outside
      for (i = 0; i < 2; i++) { var qx = cx + 60 + i * 90; block(c, qx - 16, gy - 130, 32, 60, GANGS[i * 2].paint); block(c, qx - 13, gy - 160, 26, 26, '#c98a5a'); rect(c, qx - 15, gy - 164, 30, 8, GANGS[i * 2].acc); rect(c, qx + 16, gy - 130, 14, 12, '#f4f0e6'); }
    }
    // the logo on the wall
    logoN(c, W * 0.5, 160, 44);
    // hanging ivy vines from the ceiling
    for (i = 0; i < 26; i++) {
      var vx = (i / 25) * W * 0.62 + 20, len = 60 + hash(i * 3) * 150, sw2 = Math.sin(T * 0.9 + i) * 6;
      c.strokeStyle = '#3f6a32'; c.lineWidth = 2; c.beginPath(); c.moveTo(vx, -10); c.quadraticCurveTo(vx + sw2, len * 0.5, vx + sw2 * 1.5, len); c.stroke();
      for (var k = 0; k < len; k += 14) { c.fillStyle = k % 28 ? '#4f8a3a' : '#3f7a32'; c.beginPath(); c.ellipse(vx + sw2 * (k / len) * 1.5 + (k % 28 ? 5 : -5), k, 6, 4, k % 28 ? 0.6 : -0.6, 0, TAU); c.fill(); }
    }
    // round rattan pendant lamp (woven), warm glow
    var lx = W * 0.4, ly = 170 + Math.sin(T * 0.8) * 2;
    line(c, lx, -10, lx, ly - 40, '#2a2a2a', 2);
    glow(c, lx, ly + 20, 220, '#ffd27a', music ? 0.6 : 0.4);
    disc(c, lx, ly, 42, '#c8964a');
    c.strokeStyle = 'rgba(120,80,30,0.7)'; c.lineWidth = 2;
    for (i = -3; i <= 3; i++) { c.beginPath(); c.ellipse(lx, ly, 42, Math.abs(i) * 10 + 2, 0, 0, TAU); c.stroke(); c.beginPath(); c.ellipse(lx, ly, Math.abs(i) * 10 + 2, 42, 0, 0, TAU); c.stroke(); }
    glow(c, lx, ly + 30, 40, '#fff0c0', 0.8);
  }
  // =================================================================== v14 PUNISHMENT + ULTRA NEMESIS painters
  // the punishment report (RB.store migration) the 'punished' scene rolls in; a replay uses the saved one
  var punishRep = null;
  function punishReport() {
    var r = punishRep || (RB.save && RB.save.punish && RB.save.punish.report) || null;
    if (!r || typeof r !== 'object') r = {};
    var before = +r.scrapBefore, after = +r.scrapAfter;
    return {
      scrapBefore: isFinite(before) ? before : 0,
      scrapAfter: isFinite(after) ? after : -10000,
      upgradesDown: isFinite(+r.upgradesDown) ? +r.upgradesDown : 3,
      confiscated: Array.isArray(r.confiscated) ? r.confiscated : [],
      world2Reset: Array.isArray(r.world2Reset) ? r.world2Reset : []
    };
  }
  function partName(c) {
    var id = c && (typeof c === 'string' ? c : c.id), p = null;
    try { p = id && RB.parts && RB.parts.get ? RB.parts.get(id) : null; } catch (e) { p = null; }
    var n = p && p.name;
    if (!n) return String(id || '?');
    return typeof n === 'string' ? n : (M(n) || n.it || String(id));
  }
  var MINUS = '−';
  function fmtN(n) {
    n = Math.round(+n || 0);
    var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n < 0 ? MINUS : '') + s;
  }
  var PUN_TXT = {
    scrap: L3('ROTTAMI', 'SCHROTT', 'CHATARRA'),
    upg: L3('UPGRADE ' + MINUS + '3 SU TUTTI I PEZZI', 'UPGRADES ' + MINUS + '3 AUF ALLE TEILE', 'MEJORAS ' + MINUS + '3 EN TODAS LAS PIEZAS'),
    conf: L3('PEZZI CONFISCATI', 'BESCHLAGNAHMTE TEILE', 'PIEZAS CONFISCADAS'),
    none: L3('nessuno', 'keine', 'ninguna'),
    w2: L3('MONDO 2: DA RICONQUISTARE DAL LIVELLO 3', 'WELT 2: AB LEVEL 3 NEU EROBERN', 'MUNDO 2: A RECONQUISTAR DESDE EL NIVEL 3'),
    w2p: L3('PEZZI DEL MONDO 2 CONFISCATI', 'TEILE AUS WELT 2 BESCHLAGNAHMT', 'PIEZAS DEL MUNDO 2 CONFISCADAS'),
    w2l: L3('livelli azzerati', 'Level zurückgesetzt', 'niveles reiniciados')
  };
  var FONT_T = '"Black Ops One", Impact, "Arial Black", sans-serif', FONT_B = '700 ', FONT_BODY = 'Rubik, Arial, sans-serif';
  function ctext(c, s, x, y, px, col, align, font, stroke) {
    c.save();
    c.font = (font || FONT_B + px + 'px ' + FONT_BODY).replace('%', px);
    c.textAlign = align || 'center'; c.textBaseline = 'middle';
    if (stroke !== false) { c.lineWidth = Math.max(2, px * 0.14); c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText(s, x, y); }
    c.fillStyle = col; c.fillText(s, x, y);
    c.restore();
  }
  function fitPx(c, s, px, maxW, font) {
    c.save();
    for (var k = 0; k < 8; k++) { c.font = font.replace('%', px); if (!c.measureText || c.measureText(s).width <= maxW) break; px *= 0.88; }
    c.restore();
    return px;
  }
  // drum beats: every new beat index knocks the big drum once (sfx 'tung' big) and returns the pulse 0..1
  var beatKey = '';
  function drumBeat(T, period, tag) {
    var n = Math.floor(T / period), ph = (T % period) / period;
    var key = (story.cur ? story.cur.id + story.cur.i : '') + tag + n;
    if (key !== beatKey) {
      beatKey = key;
      try { if (RB.audio && RB.audio.sfx) RB.audio.sfx('tung', { dist: 0, big: true, i: n % 3 }); } catch (e) { }
    }
    return Math.max(0, 1 - ph * 3.2);
  }
  // the living log: reuse the voxel figure from enemies.js, else a plain painted log (headless / missing module)
  function tungBig(c, x, gy, h, T, hit) {
    if (RB.enemies && RB.enemies.drawTungFigure) { try { RB.enemies.drawTungFigure(c, x, gy, h, T, hit); return; } catch (e) { log(e); } }
    var w = h * 0.36, sw = Math.sin(T * 9) * 0.5;
    block(c, x - w / 2, gy - h, w, h * 0.92, '#9a6a3a');
    for (var i = 1; i < 5; i++) rect(c, x - w / 2, gy - h + i * h * 0.18, w, 3, '#6e4422');
    disc(c, x - w * 0.2, gy - h * 0.78, w * 0.12, '#fff'); disc(c, x + w * 0.2, gy - h * 0.78, w * 0.12, '#fff');
    disc(c, x - w * 0.2, gy - h * 0.78, w * 0.05, '#000'); disc(c, x + w * 0.2, gy - h * 0.78, w * 0.05, '#000');
    rect(c, x - w * 0.22, gy - h * 0.6, w * 0.44, h * 0.05, '#3a1a0a');
    c.save(); c.translate(x + w * 0.55, gy - h * 0.55); c.rotate(-0.9 + sw);
    block(c, -h * 0.05, -h * 0.55, h * 0.1, h * 0.55, '#c8964a'); c.restore();
    rect(c, x - w * 0.4, gy - h * 0.08, w * 0.25, h * 0.08, '#3a2414'); rect(c, x + w * 0.15, gy - h * 0.08, w * 0.25, h * 0.08, '#3a2414');
  }
  function redSky(c, W, pulse, T) {
    sky(c, W, '#1a0000', '#8a0806');
    c.fillStyle = 'rgba(255,20,10,' + (0.12 + 0.3 * pulse).toFixed(3) + ')'; c.fillRect(-200, -200, W + 400, H + 400);
    // rotating rays behind the log
    c.save(); c.translate(W / 2, 330); c.rotate(T * 0.25);
    for (var i = 0; i < 12; i++) {
      c.rotate(TAU / 12);
      c.fillStyle = 'rgba(255,' + (60 + 40 * pulse | 0) + ',30,' + (0.08 + 0.08 * pulse).toFixed(3) + ')';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(W, -70); c.lineTo(W, 70); c.closePath(); c.fill();
    }
    c.restore();
    ground(c, W, 600, '#1a0504', '#5a0e08');
  }
  PAINT.punish = function (c, S) {
    var W = S.W, p = S.p, T = S.time, t = S.t, rep = punishReport();
    var pulse = drumBeat(T, p.roll ? 0.5 : 0.38, 'p');
    var jx = (Math.random() - 0.5) * 16 * pulse, jy = (Math.random() - 0.5) * 12 * pulse;
    c.save(); c.translate(jx, jy);
    redSky(c, W, pulse, T);
    rateEmit('ember', W * 0.5, 600, 40, S.dt, { jx: W, dir: -PI / 2, spread: 0.6, speed: 140, life: 2 });
    if (!p.roll) {
      var rise = p.rise ? easeOut(t * 2.2) : 1;
      var h = (p.bat ? 640 : 600) * (1 + 0.05 * pulse);
      tungBig(c, W * 0.5, 600 + (1 - rise) * 520, h, T, pulse * 0.13);
      if (p.bat && pulse > 0.85) rateEmit('spark', W * 0.5 + 160, 560, 400, S.dt, { dir: -PI / 2, spread: 2.6, speed: 380, life: 0.6 });
      c.restore();
      return;
    }
    // left: the log keeps drumming; right: the facts roll in
    tungBig(c, W * 0.2, 600, 440 * (1 + 0.04 * pulse), T, pulse * 0.13);
    c.restore();
    var px0 = W * 0.4, pw = W * 0.56, py = 120;
    c.fillStyle = 'rgba(10,0,0,0.72)'; c.fillRect(px0, py, pw, 420);
    c.strokeStyle = 'rgba(255,60,40,' + (0.5 + 0.5 * pulse).toFixed(3) + ')'; c.lineWidth = 4; c.strokeRect(px0, py, pw, 420);
    var cx = px0 + 28, maxW = pw - 56, ft = '%px ' + FONT_T, list, i, y;
    if (p.roll === 'scrap') {
      var k = easeOut(clamp(t * 1.6, 0, 1)), val = lerp(rep.scrapBefore, rep.scrapAfter, k);
      ctext(c, M(PUN_TXT.scrap), cx, py + 40, 26, '#ffb0a0', 'left');
      var big = fmtN(val), bpx = fitPx(c, big, 96, maxW, ft);
      ctext(c, big, cx, py + 112, bpx, val < 0 ? '#ff3b2a' : '#ffe1c8', 'left', ft);
      if (t > 0.3) { var upx = fitPx(c, M(PUN_TXT.upg), 30, maxW, ft); ctext(c, M(PUN_TXT.upg), cx, py + 190, upx, '#ffd27a', 'left', ft); }
      list = rep.confiscated.filter(function (cf) { return cf && cf.why !== 'world2'; });
      if (t > 0.45) {
        ctext(c, M(PUN_TXT.conf) + ':', cx, py + 244, 24, '#ffb0a0', 'left');
        if (!list.length) ctext(c, M(PUN_TXT.none), cx, py + 280, 24, '#fff', 'left');
        var shown = Math.min(list.length, Math.floor((t - 0.45) / 0.06) + 1);
        for (i = 0; i < shown && i < 6; i++) {
          y = py + 280 + i * 30;
          var nm = '✖ ' + partName(list[i]);
          ctext(c, nm, cx, y, fitPx(c, nm, 24, maxW, FONT_B + '%px ' + FONT_BODY), '#fff', 'left');
        }
        if (list.length > 6 && shown >= 6) ctext(c, '+' + (list.length - 6), cx + maxW, py + 400, 22, '#ffb0a0', 'right');
      }
      return;
    }
    // world 2
    var wpx = fitPx(c, M(PUN_TXT.w2), 34, maxW, ft);
    ctext(c, M(PUN_TXT.w2), cx, py + 44, wpx, '#ff3b2a', 'left', ft);
    if (rep.world2Reset.length) ctext(c, rep.world2Reset.length + ' ' + M(PUN_TXT.w2l), cx, py + 88, 22, '#ffd27a', 'left');
    list = rep.confiscated.filter(function (cf) { return cf && cf.why === 'world2'; });
    ctext(c, M(PUN_TXT.w2p) + ': ' + list.length, cx, py + 132, 24, '#ffb0a0', 'left');
    var n = Math.min(list.length, Math.floor(t / 0.035) + 1), colW = maxW / 2;
    for (i = 0; i < n && i < 16; i++) {
      var col = i % 2, row = Math.floor(i / 2), s2 = '✖ ' + partName(list[i]);
      ctext(c, s2, cx + col * colW, py + 172 + row * 30, fitPx(c, s2, 20, colW - 12, FONT_B + '%px ' + FONT_BODY), '#fff', 'left');
    }
    if (list.length > 16) ctext(c, '+' + (list.length - 16), cx + maxW, py + 404, 20, '#ffb0a0', 'right');
  };
  PAINT.sahur_ultra = function (c, S) {
    var W = S.W, p = S.p, T = S.time, t = S.t, ph = p.phase | 0;
    var pulse = drumBeat(T, ph === 2 ? 0.3 : 0.5, 's');
    sky(c, W, '#05010a', ph ? '#5a0a10' : '#1a0a24', 600); stars(c, W, 77, 80, 0.7);
    disc(c, W * 0.78, 120, 46, '#ffd0b0'); glow(c, W * 0.78, 120, 160, '#ff4a3a', 0.25 + 0.2 * pulse);
    skyline(c, W, 600, 91, '#0c0612', { lightCol: '#ff6a4a' });
    ground(c, W, 600, '#120a0a', '#3a1a12');
    if (ph) { c.fillStyle = 'rgba(255,30,20,' + (0.1 * pulse + 0.05).toFixed(3) + ')'; c.fillRect(-200, -200, W + 400, H + 400); }
    var x, h;
    if (ph === 0) { x = lerp(W + 200, W * 0.66, easeOut(t * 1.2)); h = 300; }
    else if (ph === 1) { x = W * 0.55; h = lerp(380, 600, easeOut(t)); }
    else { x = lerp(W * 0.7, W * 0.42, ease(t)); h = 640 + 40 * pulse; for (var i = 0; i < 14; i++) line(c, W * hash(i + Math.floor(T * 8)), 200 + i * 28, W * hash(i + 3) - 260, 200 + i * 28, 'rgba(255,200,160,0.18)', 3); }
    var jx = (Math.random() - 0.5) * 10 * pulse * (ph ? 1 : 0.3);
    tungBig(c, x + jx, 600, h * (1 + 0.04 * pulse), T, pulse * 0.13);
    rateEmit('dust', x, 600, 30 * pulse, S.dt, { jx: 160, dir: -PI / 2, spread: 1.4, speed: 60, life: 1.2 });
    if (ph === 0) heroBike(c, W * 0.16, 600, 34, { spin: T * 6, rider: true });
  };

  var ISLE = {
    malta: [[40.5, 44.6], [42.5, 42.8], [46, 43.2], [49, 44.6], [50.6, 46.6], [50, 48.4], [52.6, 48], [55, 46.4], [57.6, 47.2], [58.6, 49.8], [60.4, 50.6], [61.2, 48.6], [63.6, 49.4], [64.8, 51.2], [66.6, 50.8], [70.5, 52], [74.5, 53.6], [77.6, 54.6], [80, 55.3], [80.6, 57.3], [79.6, 58.6], [81.8, 58.8], [84.2, 59.6], [87.2, 61.3], [86.6, 62.9], [83.4, 63.6], [82.2, 64.6], [84.2, 64.9], [86.2, 64.2], [87.6, 64.5], [89, 63.4], [90.6, 65], [92, 68.5], [93.6, 72.5], [94, 76], [95.6, 79.4], [94.8, 82], [92.8, 81.2], [91.8, 83.6], [92.2, 86], [89.6, 87.4], [86, 89.6], [81, 91.6], [76, 92.6], [72, 93.4], [67.5, 92], [63.4, 90], [59.6, 86.4], [56.4, 82.6], [53.4, 78.4], [52.2, 73.4], [50.2, 69], [48.8, 64.6], [46.8, 60.6], [46.4, 57.4], [44.8, 53.8], [43.6, 50.4], [42.6, 47.6]],
    gozo: [[5, 18], [6.2, 15.2], [9, 13.2], [13, 12], [17, 11.6], [21, 12.4], [22.4, 13.6], [24, 12.8], [27.6, 13.8], [30.6, 15.2], [33.4, 17.6], [35.6, 21], [35, 24.6], [33, 27.2], [30, 28.8], [26, 30], [21, 30.4], [16.4, 29.6], [12.2, 27.6], [8.4, 25], [5.6, 22.4], [3.8, 20.2]],
    comino: [[38.4, 37.6], [39.6, 36], [42, 35.6], [43.8, 36.8], [44, 38.8], [42.4, 40.2], [40, 40], [38.8, 39.2]]
  };

  // =================================================================== CUTSCENE ENGINE
  var story = {
    enabled: HAS_DOM,
    cur: null,          // {id, sc, i, t, shotT, onEnd, replay, typed, lineObj, shakeK}
    queue: [],
    pendingDefeat: null,
    cafeOpen: false
  };
  var dom = null;
  function ensureDOM() {
    if (dom || !HAS_DOM || !document.body) return dom;
    var el = document.createElement('div');
    el.id = 'story-layer'; el.className = 'st-layer';
    el.innerHTML = '<canvas class="st-cv"></canvas>' +
      '<div class="st-card"><div class="st-card-k"></div><div class="st-card-t"></div><div class="st-card-s"></div></div>' +
      '<div class="st-sub"><div class="st-who"></div><div class="st-main"></div><div class="st-help"></div></div>' +
      '<button class="st-skip" type="button">Salta ▸</button><div class="st-dots"></div>';
    document.body.appendChild(el);
    dom = { el: el, cv: el.querySelector('.st-cv'), card: el.querySelector('.st-card'), cardK: el.querySelector('.st-card-k'), cardT: el.querySelector('.st-card-t'), cardS: el.querySelector('.st-card-s'),
      sub: el.querySelector('.st-sub'), who: el.querySelector('.st-who'), main: el.querySelector('.st-main'), help: el.querySelector('.st-help'), skip: el.querySelector('.st-skip'), dots: el.querySelector('.st-dots') };
    dom.ctx = dom.cv.getContext ? dom.cv.getContext('2d') : null;
    var stop = function (e) { if (e && e.stopPropagation) e.stopPropagation(); };
    dom.skip.addEventListener('click', function (e) { stop(e); if (e.preventDefault) e.preventDefault(); if (!locked()) skipAll(); });
    dom.skip.addEventListener('pointerdown', stop);
    el.addEventListener('click', function (e) { stop(e); if (!locked()) advance(); });
    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { el.addEventListener(t, stop); });
    root.addEventListener('keydown', onKey, true);
    return dom;
  }
  // v14: the punishment scene cannot be skipped or fast-forwarded by the player (only a replay of it can)
  function locked() { var cur = story.cur; return !!(cur && cur.sc.noSkip && !cur.replay); }
  function onKey(e) {
    if (!story.cur && !story.cafeOpen && !replayOpen) return;
    var k = e.code || e.key;
    if (story.cur) {
      // v4.4: the keyboard can no longer skip or fast-forward a scene (gas/brake keys kept flying through it).
      // Keys are swallowed so they don't reach the ride either; tap/click still advances, "Salta" still skips.
    } else if (k === 'Escape') {
      if (replayOpen) closeReplay(); else if (story.cafeOpen) closeCafe();
    } else return;
    if (e.stopPropagation) e.stopPropagation();
    if (e.preventDefault) e.preventDefault();
  }
  function shotDur(sh) {
    var ln = lineOf(sh), len = ln ? T(ln).main.length : 0;
    return Math.max(sh.d || 3, 1.2 + len / 24);
  }
  function lineOf(sh) {
    if (!sh || !sh.line) return null;
    if (sh.line.boss) { var bt = bossText(sh.line.boss); return bt[sh.line.key] || bt.start; }
    return sh.line;
  }
  // plays a list of scene ids one after the other, then cb (always called once)
  function playChain(ids, cb, opts) {
    ids = (ids || []).filter(function (id) { return !!SCENES[id]; });
    if (!ids.length || !canPlay()) { if (cb) cb(); return false; }
    var i = 0;
    var next = function () {
      if (i >= ids.length) { if (cb) cb(); return; }
      var id = ids[i++];
      start(id, next, opts);
    };
    next();
    return true;
  }
  function canPlay() { return HAS_DOM && story.enabled && !!ensureDOM() && !!(dom && dom.ctx); }
  function start(id, onEnd, opts) {
    opts = opts || {};
    if (story.cur) { story.queue.push([id, onEnd, opts]); return; }
    var sc = SCENES[id];
    if (!sc || !canPlay()) { if (onEnd) onEnd(); return; }
    if (!opts.replay) markSeen(id);
    story.cur = { id: id, sc: sc, i: -1, t: 0, onEnd: onEnd, replay: !!opts.replay, bars: 0, endT: -1 };
    try { RB.input && RB.input.clear && RB.input.clear(); } catch (e) { }
    dom.el.classList.add('on');
    dom.el.classList.toggle('help-off', !helpShown());
    dom.el.classList.toggle('noskip', !!sc.noSkip && !opts.replay);
    dom.el.classList.toggle('punish', sc.kind === 'punish');
    beatKey = '';
    dom.dots.innerHTML = sc.shots.map(function () { return '<i></i>'; }).join('');
    parts = [];
    nextShot();
  }
  function nextShot() {
    var cur = story.cur; if (!cur) return;
    cur.i++;
    if (cur.i >= cur.sc.shots.length) { finish(); return; }
    var sh = cur.sc.shots[cur.i];
    cur.t = 0; cur.dur = shotDur(sh); cur.typed = 0; cur.shake = sh.shake || 0;
    parts = [];
    if (sh.flash) flashA = Math.max(flashA, sh.flash);
    if (sh.sfx) sfx(sh.sfx);
    var ln = lineOf(sh), tp = T(ln);
    cur.text = tp.main; cur.help = tp.help;
    dom.main.textContent = ''; dom.help.textContent = tp.help || ''; dom.help.classList.remove('vis');
    var who = sh.who === 'boss' ? { name: bossText(cur.id.replace(/_(intro|defeat)$/, '')).name, col: WHO.boss.col }
      : (sh.who && WHO[sh.who] ? { name: WHO[sh.who], col: WHO[sh.who].col } : null);
    if (who) { dom.who.textContent = M(who.name); dom.who.style.color = who.col; dom.who.style.display = ''; } else { dom.who.textContent = ''; dom.who.style.display = 'none'; }
    dom.sub.classList.toggle('empty', !cur.text);
    // title card
    var cd = sh.card;
    dom.card.className = 'st-card';
    if (cd) {
      var t = cd.t, sTxt = cd.s;
      if (cd.boss) { var bt = bossText(cd.boss); t = bt.name; sTxt = bt.title; }
      dom.cardK.textContent = cd.k ? M(cd.k) : '';
      dom.cardT.textContent = typeof t === 'string' ? t : M(t);
      dom.cardS.textContent = sTxt ? (typeof sTxt === 'string' ? sTxt : M(sTxt)) : '';
      void dom.card.offsetWidth;
      dom.card.className = 'st-card show' + (cd.big ? ' big' : '') + (cd.boss ? ' boss' : '') + (cd.cls ? ' ' + cd.cls : '');
    }
    var dots = dom.dots.children;
    for (var k = 0; k < dots.length; k++) dots[k].className = k < cur.i ? 'done' : (k === cur.i ? 'on' : '');
    if (ln) speakMain(ln, false);
  }
  function advance() {
    var cur = story.cur; if (!cur) return;
    if (cur.typed < cur.text.length) { cur.typed = cur.text.length; dom.main.textContent = cur.text; dom.help.classList.add('vis'); return; }
    stopSpeech();
    nextShot();
  }
  function skipAll() {
    var cur = story.cur; if (!cur) return;
    stopSpeech();
    finish();
  }
  function finish() {
    var cur = story.cur; if (!cur) return;
    story.cur = null;
    parts = [];
    if (dom) { dom.el.classList.remove('on'); dom.el.classList.remove('noskip'); dom.el.classList.remove('punish'); dom.card.className = 'st-card'; }
    if (cur.id === 'punished') punishRep = null;
    try { RB.input && RB.input.clear && RB.input.clear(); } catch (e) { }
    var cb = cur.onEnd;
    if (cb) { try { cb(); } catch (e) { log(e); } }
    if (!story.cur && story.queue.length) { var q = story.queue.shift(); start(q[0], q[1], q[2]); }
  }

  // ---- canvas sizing: logical stage is W × 720 (W ≥ 960); portrait shows a centred band
  var view = { cw: 0, ch: 0, dpr: 1, k: 1, W: 1280, oy: 0 };
  function fit(cv) {
    var cw = root.innerWidth || 844, ch = root.innerHeight || 390, dpr = Math.min(2, root.devicePixelRatio || 1);
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    var aspect = cw / ch, W, k, oy = 0;
    if (aspect >= 960 / 720) { k = ch / H; W = cw / k; }
    else { W = 960; k = cw / W; oy = (ch - H * k) / 2; }
    view.cw = cw; view.ch = ch; view.dpr = dpr; view.k = k; view.W = W; view.oy = oy;
    return view;
  }
  function renderShot(dt) {
    var cur = story.cur, c = dom.ctx, cv = dom.cv;
    var v = fit(cv), sh = cur.sc.shots[cur.i];
    if (!sh) return;
    var u = clamp(cur.t / cur.dur, 0, 1);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
    var cam = sh.cam || [0, 0, 1, 0, 0, 1], e = ease(u);
    var cx = lerp(cam[0], cam[3], e), cy = lerp(cam[1], cam[4], e), z = lerp(cam[2], cam[5], e);
    var shk = cur.shake * Math.max(0, 1 - cur.t * 1.2) * 14;
    var sx = (Math.random() - 0.5) * shk, sy = (Math.random() - 0.5) * shk;
    var base = v.dpr * v.k;
    c.setTransform(base, 0, 0, base, 0, v.oy * v.dpr);
    c.save();
    c.beginPath(); c.rect(0, 0, v.W, H); c.clip();
    c.translate(v.W / 2 + sx, H / 2 + sy); c.scale(z, z); c.translate(-v.W / 2 - cx, -H / 2 - cy);
    nowT = cur.t + cur.i * 7.3;
    var painter = PAINT[sh.paint] || PAINT.night_city;
    try { painter(c, { W: v.W, t: u, time: cur.t, dt: dt, p: sh.p || {} }); } catch (err) { log(err); }
    stepParts(dt); drawParts(c);
    c.restore();
    // grading: vignette, fade in/out of the shot, flash
    var vg = c.createRadialGradient(v.W / 2, H / 2, H * 0.35, v.W / 2, H / 2, v.W * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = vg; c.fillRect(0, 0, v.W, H);
    var fade = Math.max(clamp(1 - cur.t / 0.3, 0, 1), cur.i === cur.sc.shots.length - 1 ? clamp((cur.t - (cur.dur - 0.35)) / 0.35, 0, 1) : 0);
    if (fade > 0) { c.fillStyle = 'rgba(0,0,0,' + fade.toFixed(3) + ')'; c.fillRect(0, 0, v.W, H); }
    if (flashA > 0.01) { c.fillStyle = 'rgba(255,248,230,' + clamp(flashA, 0, 1).toFixed(3) + ')'; c.fillRect(0, 0, v.W, H); flashA *= Math.pow(0.02, dt); }
    // letterbox bars (slide in on the first shot)
    var bars = (cur.i === 0 ? easeOut(cur.t / 0.5) : 1) * 64;
    c.fillStyle = '#000'; c.fillRect(0, 0, v.W, bars); c.fillRect(0, H - bars, v.W, bars);
  }

  // =================================================================== main-loop hook
  function frame(dt) {
    dt = clamp(+dt || 0, 0, 0.1);
    cortadoTick();
    if (story.pendingDefeat) {
      story.pendingDefeat.t -= dt;
      if (story.pendingDefeat.t <= 0) {
        var pd = story.pendingDefeat; story.pendingDefeat = null;
        var scr = RB.game && RB.game.screen;
        if ((scr === 'play' || scr === 'results') && !isSeen(pd.id)) start(pd.id, null);
      }
    }
    if (story.cur && dom && dom.ctx) {
      var cur = story.cur;
      cur.t += dt;
      // typewriter
      if (cur.typed < cur.text.length) {
        var cps = Math.max(32, cur.text.length / Math.max(0.6, cur.dur * 0.55));
        cur.typed = Math.min(cur.text.length, cur.typed + cps * dt);
        dom.main.textContent = cur.text.slice(0, Math.floor(cur.typed));
        if (cur.typed > cur.text.length * 0.4) dom.help.classList.add('vis');
      }
      try { renderShot(dt); } catch (e) { log(e); }
      if (story.cur === cur && cur.t >= cur.dur) nextShot();
    }
    if (story.cafeOpen) cafeFrame(dt);
  }
  function holding() { return !!story.cur; }

  // =================================================================== game hooks
  // core.startLevel: chapter intro (+ prologue / café intro) first, then cb starts the ride
  function beforeLevel(def, cb) {
    if (!def || !canPlay()) return false;
    var ids = [], firsts = chapterFirsts();
    if (def.id === 'sliema' && !isSeen('prologue')) ids.push('prologue');
    var chId = firsts[def.id];
    if (chId && sceneOpen(chId) && !isSeen(chId)) ids.push(chId);
    if (def.id === 'gzira' && !isSeen('cafe_intro')) ids.push('cafe_intro');
    if (!ids.length) return false;
    return playChain(ids, cb);
  }
  // core._finish (1.6 s after the finish line): the café arrival / the ending, then cb shows the results
  function afterLevel(def, cb) {
    if (!def || !canPlay()) return false;
    var ids = [];
    if (def.id === 'gzira') { var cs = cafeSave(); cs.visits++; persist(); if (!isSeen('cafe_arrive')) ids.push('cafe_arrive'); }
    if (def.id === 'grand_harbour' && !isSeen('ending')) ids.push('ending');
    if (def.id === 'grand_harbour' && !isSeen('crollo')) ids.push('crollo');       // v12: the quay caves in → world 2
    if (def.id === 'ruggine_madre' && !isSeen('finale2')) ids.push('finale2');
    if (def.id === 'ruggine_madre' && sceneOpen('eruzione') && !isSeen('eruzione')) ids.push('eruzione');   // v13: blasted up into the sky → world 3 (inert until world 3 ships)
    if (def.id === 'cuore_arca' && sceneOpen('finale3') && !isSeen('finale3')) ids.push('finale3');         // v13: the end of the whole game
    if (!ids.length) return false;
    return playChain(ids, cb);
  }
  // title "Gioca": the prologue the very first time
  function onPlay(cb) {
    if (!canPlay() || isSeen('prologue')) return false;
    return playChain(['prologue'], cb);
  }
  function onBossStart(e) {
    if (!canPlay()) return;
    var g = RB.game, s = g && g.session;
    if (!s || g.screen !== 'play') return;
    var type = (e && e.boss && e.boss.type) || (s.def && s.def.boss && s.def.boss.type);
    if (!type || !sceneOpen(type + '_intro') || isSeen(type + '_intro')) return;
    start(type + '_intro', null);
  }
  function onBossDefeated(e) {
    if (!canPlay()) return;
    var g = RB.game, s = g && g.session;
    var b = e && e.boss, type = (b && (b.type || (typeof b === 'string' ? b : null))) || (s && s.def && s.def.boss && s.def.boss.type);
    if (!type || !sceneOpen(type + '_defeat') || isSeen(type + '_defeat')) return;
    story.pendingDefeat = { id: type + '_defeat', t: 1.5 };
  }
  // v14 Ultra: the first time Tung Tung Sahur enters an Ultra ride, his nemesis intro plays (ride held meanwhile)
  function onSahurSpawn(e) {
    if (!e || !e.ultra || !canPlay()) return;
    var g = RB.game, s = g && g.session;
    if (!s || g.screen !== 'play' || isSeen('sahur_ultra')) return;
    if (story.cur && story.cur.id === 'sahur_ultra') return;
    start('sahur_ultra', null);
  }
  // v14 punishment (RB.store migration report): plays the unskippable 'punished' scene, then cb.
  // → false (and cb NOT called) when it cannot play (story off / no DOM): the caller shows its summary directly.
  function playPunished(report, cb) {
    if (!canPlay()) return false;
    punishRep = report && typeof report === 'object' ? report : null;
    try { if (RB.audio && RB.audio.hype) RB.audio.hype(true, 'punish'); } catch (e) { }
    sfx('explode');
    start('punished', function () { if (cb) cb(); });
    return true;
  }
  var wired = false;
  function wire() {
    if (wired || !RB.bus) return;
    wired = true;
    RB.bus.on('bossStart', onBossStart);
    RB.bus.on('bossDefeated', onBossDefeated);
    RB.bus.on('sahurSpawn', onSahurSpawn);
  }

  // =================================================================== CORTADO BUFF
  var CORTADO_PRICE = 8;
  var CORTADO_HEAL = 30, CORTADO_ENERGY = 0.25;
  // armed at the start of the next ride; kicks in once when energy < 35 % or hp < 45 % (consumed then)
  function cortadoTick(sess) {
    var g = RB.game, s = sess || (g && g.session);
    var c = RB.save && RB.save.cafe;
    if (!s || !c || c.buff !== 'cortado' || s.over || s.ended || !s.sim) return false;
    if (!sess && g.screen !== 'play') return false;
    var st = s.sim.state;
    if (!st || st.crashed) return false;
    if (!s._cortado) {
      s._cortado = 'armed';
      if (s.sim.addBoost) { try { s.sim.addBoost(1); } catch (e) { } }
      if (!sess) toast(L3('☕ Il cortado ti dà la carica per questa corsa!', '☕ Der Cortado gibt dir Energie für diese Fahrt!', '☕ ¡El cortado te da energía para esta carrera!'), { kind: 'info', speak: false, duration: 2.2 });
    }
    if (s._cortado === 'armed' && (st.energy < 0.35 * st.energyMax || st.hp < 0.45 * st.hpMax)) {
      s._cortado = 'used';
      c.buff = null;
      if (s.sim.addEnergy) s.sim.addEnergy(CORTADO_ENERGY);
      if (typeof s.sim.heal === 'function') s.sim.heal(CORTADO_HEAL, 0);
      else st.hp = Math.min(st.hpMax, st.hp + CORTADO_HEAL);
      persist();
      if (!sess) {
        try { if (RB.render && RB.render.floatText) RB.render.floatText('☕ +' + CORTADO_HEAL + ' ♥', st.x, st.y + 2.4, '#a8d8c0'); } catch (e) { }
        toast(L3('Carica del cortado! +30 ♥ e più energia.', 'Cortado-Power! +30 ♥ und mehr Energie.', '¡Carga de cortado! +30 ♥ y más energía.'), { kind: 'info', speak: false, duration: 2 });
        sfx('boost');
      }
      return true;
    }
    return false;
  }
  function orderCortado() {
    var c = cafeSave();
    if (c.buff === 'cortado') return { ok: false, reason: L3('Hai già un cortado per la prossima corsa!', 'Du hast schon einen Cortado für die nächste Fahrt!', '¡Ya tienes un cortado para la próxima carrera!') };
    if ((RB.save.scrap || 0) < CORTADO_PRICE) return { ok: false, reason: L3('Non hai abbastanza rottami.', 'Du hast nicht genug Schrott.', 'No tienes suficiente chatarra.') };
    RB.save.scrap -= CORTADO_PRICE;
    c.buff = 'cortado'; c.cortados++;
    persist();
    return { ok: true };
  }

  // =================================================================== CAFÉ HUB (DOM overlay + canvas)
  var COFFEE_WORDS = [
    { it: 'il caffè', de: 'der Kaffee', es: 'el café' },
    { it: 'il cortado', de: 'der Cortado', es: 'el cortado', note: L3('espresso con un po\' di latte caldo', 'Espresso mit etwas warmer Milch', 'espresso con un poco de leche caliente') },
    { it: 'la schiuma', de: 'der Milchschaum', es: 'la espuma' },
    { it: 'il chicco', de: 'die Kaffeebohne', es: 'el grano' },
    { it: 'tostare', de: 'rösten', es: 'tostar' },
    { it: 'la tazzina', de: 'das Tässchen', es: 'la tacita' },
    { it: 'il latte', de: 'die Milch', es: 'la leche' },
    { it: 'il cornetto', de: 'das Croissant', es: 'el cruasán' },
    { it: 'la torta al pistacchio', de: 'der Pistazienkuchen', es: 'la tarta de pistacho' },
    { it: 'il bancone', de: 'die Theke', es: 'la barra' },
    { it: 'chiacchierare', de: 'plaudern', es: 'charlar' },
    { it: 'la musica dal vivo', de: 'die Livemusik', es: 'la música en directo' }
  ];
  var ORDER_LINE = L3('Un cortado, per favore!', 'Einen Cortado, bitte!', '¡Un cortado, por favor!');
  var CAFE_TXT = {
    order: L3('Ordina un cortado', 'Einen Cortado bestellen', 'Pedir un cortado'),
    orderSub: L3('Carica per la prossima corsa: +30 ♥ e +25% energia quando servono', 'Energie für die nächste Fahrt: +30 ♥ und +25 % Energie, wenn du sie brauchst', 'Energía para la próxima carrera: +30 ♥ y +25 % de energía cuando la necesites'),
    ready: L3('Il cortado è pronto! Hai una carica per la prossima corsa.', 'Der Cortado ist fertig! Du hast Energie für die nächste Fahrt.', '¡El cortado está listo! Tienes energía para la próxima carrera.'),
    have: L3('Cortado in corpo: pronto per la prossima corsa', 'Cortado getrunken: bereit für die nächste Fahrt', 'Cortado tomado: listo para la próxima carrera'),
    lesson: L3('Lezione: il caffè', 'Lektion: Kaffee', 'Lección: el café'),
    lessonSub: L3('12 parole del bar, con un piccolo quiz', '12 Café-Wörter mit einem kleinen Quiz', '12 palabras de cafetería, con un pequeño quiz'),
    music: L3('Serata di musica dal vivo', 'Livemusik-Abend', 'Noche de música en directo'),
    musicOff: L3('Torna al giorno', 'Zurück zum Tag', 'Volver al día'),
    story: L3('Storia', 'Geschichte', 'Historia'),
    ride: L3('Strada per Gżira', 'Strecke nach Gżira', 'Ruta a Gżira'),
    leave: L3('Esci', 'Rausgehen', 'Salir'),
    welcome: L3('Benvenuto al Nativos! Qui le armi restano fuori.', 'Willkommen im Nativos! Waffen bleiben draußen.', '¡Bienvenido a Nativos! Aquí las armas se quedan fuera.'),
    quizQ: L3('Che cosa vuol dire?', 'Was bedeutet das?', '¿Qué significa?'),
    quizDone: L3('Bravo! Hai imparato le parole del caffè.', 'Super! Du hast die Kaffee-Wörter gelernt.', '¡Bravo! Has aprendido las palabras del café.'),
    words: L3('Parole', 'Wörter', 'Palabras'),
    quiz: L3('Quiz', 'Quiz', 'Quiz'),
    back: L3('Indietro', 'Zurück', 'Atrás')
  };
  var cafe = { el: null, cv: null, ctx: null, t: 0, music: false, panel: 'main', quiz: null, cup: 0 };
  function cafeEl() {
    if (cafe.el || !HAS_DOM || !document.body) return cafe.el;
    var el = document.createElement('div');
    el.id = 'cafe-layer'; el.className = 'cf-layer';
    el.innerHTML = '<canvas class="cf-cv"></canvas><div class="cf-head"></div><div class="cf-note"></div><div class="cf-panel plate"></div>';
    document.body.appendChild(el);
    cafe.el = el; cafe.cv = el.querySelector('.cf-cv'); cafe.ctx = cafe.cv.getContext ? cafe.cv.getContext('2d') : null;
    el.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('[data-cf]') : null;
      if (e.stopPropagation) e.stopPropagation();
      if (!a) return;
      cafeAct(a.getAttribute('data-cf'), a);
    });
    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { el.addEventListener(t, function (e) { if (e.stopPropagation) e.stopPropagation(); }); });
    if (!dom) ensureDOM();
    return el;
  }
  function cafeUnlocked() { try { return !!(RB.game && RB.game.isUnlocked && RB.game.isUnlocked('gzira')); } catch (e) { return false; } }
  function cafeVisited() { var l = RB.save && RB.save.levels && RB.save.levels.gzira; return !!(l && l.done); }
  // map row (rendered by ui.js inside the level list, like the Officina row)
  function mapRowHTML() {
    var open = cafeUnlocked(), been = cafeVisited(), buff = RB.save && RB.save.cafe && RB.save.cafe.buff;
    var title = been ? L3('Nativos Coffee', 'Nativos Coffee', 'Nativos Coffee') : L3('Gżira: Nativos Coffee', 'Gżira: Nativos Coffee', 'Gżira: Nativos Coffee');
    var sub = !open ? L3('Si apre dopo Sliema', 'Öffnet nach Sliema', 'Se abre después de Sliema')
      : (been ? (buff ? CAFE_TXT.have : L3('Cortado, parole, musica · niente pirati', 'Cortado, Wörter, Musik · keine Piraten', 'Cortado, palabras, música · sin piratas'))
        : L3('Nuova strada: vai a Gżira!', 'Neue Strecke: Fahr nach Gżira!', '¡Ruta nueva: ve a Gżira!'));
    var t = T(title), s = T(sub);
    return '<button class="off-row cafe-row' + (open ? ' open' : ' locked') + (open && !been ? ' new' : '') + '" data-act="cafe">' +
      '<span class="off-ico cafe-ico"><i class="cf-logo-mini">N</i></span>' +
      '<span class="off-txt"><b>' + esc(t.main) + '</b><small>' + esc(s.main) + '</small>' + (s.help && helpShown() ? '<span class="de off-sub-de">' + esc(s.help) + '</span>' : '') + '</span>' +
      '<span class="off-risk">' + (open ? '☕' : '🔒') + '</span></button>';
  }
  // ui map row → ride there first, the hub once you have arrived
  function cafeAction() {
    if (!cafeUnlocked()) { toast(L3('Nativos Coffee: finisci prima Sliema!', 'Nativos Coffee: Schaff zuerst Sliema!', 'Nativos Coffee: ¡termina primero Sliema!'), { kind: 'info' }); return false; }
    if (!cafeVisited()) { if (RB.game && RB.game.go) RB.game.go('briefing', { levelId: 'gzira' }); return true; }
    return openCafe();
  }
  function openCafe() {
    if (!HAS_DOM || !cafeEl()) return false;
    cafeSave();
    story.cafeOpen = true; cafe.panel = 'main'; cafe.quiz = null; cafe.t = 0;
    cafe.el.classList.add('on');
    cafe.el.classList.toggle('help-off', !helpShown());
    renderCafePanel();
    cafeNote(CAFE_TXT.welcome);
    sfx('click');
    return true;
  }
  function closeCafe() {
    story.cafeOpen = false;
    if (cafe.el) cafe.el.classList.remove('on');
    stopSpeech();
    if (RB.game && RB.game.screen === 'map' && RB.ui && RB.ui.show) { try { RB.game.go('map'); } catch (e) { } }
  }
  function btn(act, label, sub, cls, extra) {
    var p = T(label);
    return '<button class="btn ' + (cls || 'btn-metal') + ' cf-btn" data-cf="' + act + '"' + (extra || '') + '>' + esc(p.main) +
      (p.help && helpShown() ? '<span class="st-help">' + esc(p.help) + '</span>' : '') +
      (sub ? '<small class="cf-sub">' + esc(M(sub)) + '</small>' : '') + '</button>';
  }
  function renderCafePanel() {
    if (!cafe.el) return;
    var c = cafeSave(), head = cafe.el.querySelector('.cf-head'), pan = cafe.el.querySelector('.cf-panel');
    head.innerHTML = '<span class="cf-logo"><i>N</i></span><div class="cf-title"><b>NATIVOS COFFEE</b><small>Where soul, earth &amp; origin meet within speciality coffee.</small></div>' +
      '<div class="chip cf-scrap">⚙ <b>' + esc(RB.save.scrap || 0) + '</b></div><button class="btn btn-sm btn-metal cf-x" data-cf="close" aria-label="Esci">✕</button>';
    var h = '';
    if (cafe.panel === 'main') {
      h += c.buff === 'cortado' ? '<div class="cf-have">☕ ' + pairHTML(CAFE_TXT.have, 'b') + '</div>'
        : btn('order', CAFE_TXT.order, CAFE_TXT.orderSub, 'btn-green', (RB.save.scrap || 0) < CORTADO_PRICE ? ' data-poor="1"' : '').replace('</button>', '<em class="cf-price">⚙ ' + CORTADO_PRICE + '</em></button>');
      h += btn('lesson', CAFE_TXT.lesson, CAFE_TXT.lessonSub, 'btn-cyan');
      h += btn('music', cafe.music ? CAFE_TXT.musicOff : CAFE_TXT.music, null, 'btn-metal');
      h += '<div class="cf-row2">' + btn('story', CAFE_TXT.story, null, 'btn-metal btn-sm') + btn('ride', CAFE_TXT.ride, null, 'btn-metal btn-sm') + '</div>';
      h += btn('close', CAFE_TXT.leave, null, 'btn-fire');
    } else if (cafe.panel === 'words') {
      h += '<div class="cf-words scroll">' + COFFEE_WORDS.map(function (w, i) {
        var p = T(w);
        return '<button class="cf-word" data-cf="say" data-i="' + i + '"><span>🔊</span><b>' + esc(p.main) + '</b>' + (p.help ? '<span class="st-help always">' + esc(p.help) + '</span>' : '') +
          (w.note ? '<small>' + esc(M(w.note)) + '</small>' : '') + '</button>';
      }).join('') + '</div>';
      h += '<div class="cf-row2">' + btn('quiz', CAFE_TXT.quiz, null, 'btn-cyan btn-sm') + btn('back', CAFE_TXT.back, null, 'btn-metal btn-sm') + '</div>';
    } else if (cafe.panel === 'quiz') {
      var q = cafe.quiz;
      if (q.i >= q.list.length) {
        h += '<div class="cf-welcome">' + pairHTML(CAFE_TXT.quizDone, 'p') + '<p class="cf-score">' + q.ok + ' / ' + q.list.length + (q.reward ? ' · +' + q.reward + ' ⚙' : '') + '</p></div>';
        h += btn('back', CAFE_TXT.back, null, 'btn-cyan');
      } else {
        var w = COFFEE_WORDS[q.list[q.i]], pm = T(w);
        h += '<div class="cf-q"><small>' + esc(M(CAFE_TXT.quizQ)) + ' ' + (q.i + 1) + '/' + q.list.length + '</small><b>' + esc(pm.main) + '</b></div>';
        h += '<div class="cf-opts">' + q.opts.map(function (oi, k) {
          var o = T(COFFEE_WORDS[oi]);
          var cls = q.picked == null ? '' : (oi === q.list[q.i] ? ' right' : (k === q.picked ? ' wrong' : ''));
          return '<button class="btn btn-metal cf-opt' + cls + '" data-cf="ans" data-k="' + k + '">' + esc(o.help || o.main) + '</button>';
        }).join('') + '</div>';
        if (q.picked != null) h += btn('qnext', L3('Avanti', 'Weiter', 'Siguiente'), null, 'btn-cyan btn-sm');
      }
    }
    pan.innerHTML = h;
  }
  function newQuiz() {
    var idx = COFFEE_WORDS.map(function (w, i) { return i; });
    for (var i = idx.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    var list = idx.slice(0, 4);
    cafe.quiz = { list: list, i: 0, ok: 0, picked: null, opts: null, reward: 0 };
    quizOpts();
  }
  function quizOpts() {
    var q = cafe.quiz; if (!q || q.i >= q.list.length) return;
    var right = q.list[q.i], others = [];
    while (others.length < 2) { var r = Math.floor(Math.random() * COFFEE_WORDS.length); if (r !== right && others.indexOf(r) < 0) others.push(r); }
    var opts = [right].concat(others);
    for (var i = opts.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = opts[i]; opts[i] = opts[j]; opts[j] = t; }
    q.opts = opts; q.picked = null;
  }
  // a short message line inside the café (ui toasts live under this overlay)
  function cafeNote(o) {
    var n = cafe.el && cafe.el.querySelector('.cf-note');
    if (!n) return;
    n.innerHTML = pairHTML(o, 'b');
    n.className = 'cf-note';
    void n.offsetWidth;
    n.className = 'cf-note show';
  }
  function cafeAct(act, a) {
    if (act === 'close') { closeCafe(); return; }
    if (act === 'order') {
      var r = orderCortado();
      if (!r.ok) { renderCafePanel(); cafeNote(r.reason); sfx('wrong'); return; }
      cafe.cup = 1; sfx('buy'); speakMain(ORDER_LINE, true);
      renderCafePanel(); cafeNote(CAFE_TXT.ready); return;
    }
    if (act === 'lesson' || act === 'back') { cafe.panel = act === 'lesson' ? 'words' : (cafe.panel === 'quiz' ? 'words' : 'main'); renderCafePanel(); return; }
    if (act === 'say') { var w = COFFEE_WORDS[+a.getAttribute('data-i')]; if (w) speakMain(w, true); return; }
    if (act === 'quiz') { newQuiz(); cafe.panel = 'quiz'; renderCafePanel(); return; }
    if (act === 'ans') {
      var q = cafe.quiz; if (!q || q.picked != null) return;
      q.picked = +a.getAttribute('data-k');
      var ok = q.opts[q.picked] === q.list[q.i];
      if (ok) q.ok++;
      sfx(ok ? 'correct' : 'wrong');
      if (ok) speakMain(COFFEE_WORDS[q.list[q.i]], false);
      renderCafePanel(); return;
    }
    if (act === 'qnext') {
      var qq = cafe.quiz; if (!qq) return;
      qq.i++;
      if (qq.i >= qq.list.length) { var cs = cafeSave(); if (!cs.lesson && qq.ok >= 3) { qq.reward = 5; RB.save.scrap = (RB.save.scrap || 0) + 5; } cs.lesson++; persist(); }
      else quizOpts();
      renderCafePanel(); return;
    }
    if (act === 'music') { cafe.music = !cafe.music; renderCafePanel(); return; }
    if (act === 'story') { openReplay(); return; }
    if (act === 'ride') { closeCafe(); if (RB.game && RB.game.go) RB.game.go('briefing', { levelId: 'gzira' }); return; }
  }
  function cafeFrame(dt) {
    if (!cafe.ctx || !cafe.cv) return;
    cafe.t += dt;
    var v = fit(cafe.cv), c = cafe.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#1a120c'; c.fillRect(0, 0, cafe.cv.width, cafe.cv.height);
    var base = v.dpr * v.k;
    c.setTransform(base, 0, 0, base, 0, v.oy * v.dpr);
    nowT = cafe.t;
    try { drawCafeInt(c, v.W, cafe.t, { music: cafe.music }, dt); } catch (e) { log(e); }
    if (cafe.cup > 0) {   // the freshly made cortado on the counter
      var x = v.W * 0.5, y = 452;
      c.fillStyle = '#3a2a22'; c.beginPath(); c.ellipse(x, y + 10, 34, 8, 0, 0, TAU); c.fill();
      rect(c, x - 18, y - 26, 36, 34, 'rgba(230,220,205,0.5)'); rect(c, x - 16, y - 14, 32, 20, '#6a3a1e');
      c.fillStyle = '#f4e8d6'; c.beginPath(); c.ellipse(x, y - 16, 15, 4, 0, 0, TAU); c.fill();
      rateEmit('steam', x, y - 30, 4, dt, { dir: -PI / 2, speed: 20, r: 6, life: 1.6, jx: 16 });
    }
    stepParts(dt); drawParts(c);
    var vg = c.createRadialGradient(v.W / 2, H / 2, H * 0.4, v.W / 2, H / 2, v.W * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,10,5,0.45)');
    c.fillStyle = vg; c.fillRect(0, 0, v.W, H);
  }

  // =================================================================== STORY REPLAY LIST
  var replayOpen = false, replayEl = null;
  var GROUPS = [
    { t: L3('Prologo', 'Prolog', 'Prólogo'), ids: ['prologue'] },
    { t: L3('Capitolo I · Malta del Nord', 'Kapitel I · Maltas Norden', 'Capítulo I · El norte de Malta'), ids: ['ch1', 'boss_pescatore_intro', 'boss_pescatore_defeat', 'cafe_intro', 'cafe_arrive', 'boss_rottame_intro', 'boss_rottame_defeat'] },
    { t: L3('Capitolo II · Il Sud Bruciato', 'Kapitel II · Der verbrannte Süden', 'Capítulo II · El Sur Quemado'), ids: ['ch2', 'boss_cavaliere_intro', 'boss_cavaliere_defeat', 'boss_tempesta_intro', 'boss_tempesta_defeat'] },
    { t: L3('Capitolo III · Gozo e il Grande Assedio', 'Kapitel III · Gozo und die Große Belagerung', 'Capítulo III · Gozo y el Gran Asedio'), ids: ['ch3', 'boss_gigante_intro', 'boss_gigante_defeat', 'boss_corsaro_intro', 'boss_corsaro_defeat', 'ending'] },
    { t: L3('Mondo 2 · Malta di Sotto', 'Welt 2 · Malta von unten', 'Mundo 2 · Malta subterránea'), ids: ['crollo'] },
    { t: L3('Capitolo IV · Le Gallerie della Guerra', 'Kapitel IV · Die Kriegstunnel', 'Capítulo IV · Los túneles de la guerra'), ids: ['ch4', 'boss_treno_intro', 'boss_treno_defeat'] },
    { t: L3('Capitolo V · Le Grotte Antiche', 'Kapitel V · Die uralten Höhlen', 'Capítulo V · Las cuevas antiguas'), ids: ['ch5', 'boss_elefante_intro', 'boss_elefante_defeat'] },
    { t: L3('Capitolo VI · L\'Ipogeo', 'Kapitel VI · Das Hypogäum', 'Capítulo VI · El hipogeo'), ids: ['ch6', 'boss_regina_intro', 'boss_regina_defeat', 'finale2'] },
    { t: L3('Mondo 3 · Malta nel Cielo', 'Welt 3 · Malta im Himmel', 'Mundo 3 · Malta en el Cielo'), ids: ['eruzione'], w3: true },
    { t: L3('Capitolo VII · Le Isole Volanti', 'Kapitel VII · Die schwebenden Inseln', 'Capítulo VII · Las Islas Voladoras'), ids: ['ch7', 'boss_gabbiere_intro', 'boss_gabbiere_defeat'], w3: true },
    { t: L3('Capitolo VIII · La Tempesta', 'Kapitel VIII · Der Sturm', 'Capítulo VIII · La Tormenta'), ids: ['ch8', 'boss_gladiatori_intro', 'boss_gladiatori_defeat'], w3: true },
    { t: L3('Capitolo IX · L\'Arca della Ruggine', 'Kapitel IX · Die Rost-Arche', 'Capítulo IX · El Arca del Óxido'), ids: ['ch9', 'boss_ammiraglio_intro', 'boss_ammiraglio_defeat', 'finale3'], w3: true },
    { t: L3('Extra · Tung Tung Sahur', 'Extra · Tung Tung Sahur', 'Extra · Tung Tung Sahur'), ids: ['sahur_ultra', 'punished'], seenOnly: true }
  ];
  function seenOk(id) { return isSeen(id) || !!story.allUnlocked; }
  function visibleGroups() { var on = w3On(); return GROUPS.filter(function (g) { return !g.w3 || on; }); }
  function visibleOrder() { var on = w3On(); return ORDER.filter(function (id) { return !W3_SCENES[id] || on; }); }
  function openReplay() {
    if (!HAS_DOM || !document.body) return false;
    if (!replayEl) {
      replayEl = document.createElement('div');
      replayEl.id = 'story-replay'; replayEl.className = 'st-replay';
      document.body.appendChild(replayEl);
      replayEl.addEventListener('click', function (e) {
        if (e.stopPropagation) e.stopPropagation();
        var a = e.target && e.target.closest ? e.target.closest('[data-st]') : null;
        if (!a) { if (e.target === replayEl) closeReplay(); return; }
        var act = a.getAttribute('data-st');
        if (act === 'close') closeReplay();
        else if (act === 'play') { var id = a.getAttribute('data-id'); if (sceneOpen(id) && seenOk(id)) start(id, null, { replay: true }); }
        else if (act === 'lore') speakMain(LORE.intro, true);
      });
      ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { replayEl.addEventListener(t, function (e) { if (e.stopPropagation) e.stopPropagation(); }); });
      ensureDOM();
    }
    // v14: unseen scenes are "???" and cannot be played; a group with nothing seen collapses to "???";
    // seenOnly groups (Ultra nemesis, punishment) list only what was seen; world 3 stays hidden until it ships
    var seenN = 0, total = 0;
    var rows = visibleGroups().map(function (g) {
      var ids = g.ids.filter(function (id) { return !!SCENES[id] && (!g.seenOnly || seenOk(id)); });
      if (!ids.length) return '';
      var any = ids.some(seenOk);
      total += ids.length;
      if (!any) return '<div class="st-grp collapsed"><h3>? ? ?</h3><div class="st-row locked st-collapsed"><span class="st-ico">🔒</span><span class="st-rt"><b>? ? ?</b> <small>× ' + ids.length + '</small></span></div></div>';
      return '<div class="st-grp"><h3>' + esc(M(g.t)) + '</h3>' + ids.map(function (id) {
        var sc = SCENES[id], ok = seenOk(id); if (ok) seenN++;
        return '<button class="st-row' + (ok ? '' : ' locked') + '" data-st="play" data-id="' + id + '"' + (ok ? '' : ' disabled') + '><span class="st-ico">' + (ok ? '▶' : '🔒') + '</span><span class="st-rt">' +
          (ok ? pairHTML(sc.title, 'b') : '<b>? ? ?</b>') + '</span></button>';
      }).join('') + '</div>';
    }).join('');
    var lp = T(LORE.intro);
    replayEl.innerHTML = '<div class="st-rp plate">' +
      '<div class="st-rp-head"><b>' + esc(M(LORE.title)) + '</b><small>' + seenN + ' / ' + total + '</small><button class="btn btn-sm btn-metal" data-st="close" aria-label="Chiudi">✕</button></div>' +
      '<div class="st-rp-body scroll"><div class="st-lore"><p>' + esc(lp.main) + ' <button class="st-say" data-st="lore" aria-label="Ascolta">🔊</button></p>' + (lp.help && helpShown() ? '<p class="st-help">' + esc(lp.help) + '</p>' : '') + '</div>' + rows + '</div></div>';
    replayEl.classList.add('on');
    replayOpen = true;
    return true;
  }
  function closeReplay() { replayOpen = false; if (replayEl) replayEl.classList.remove('on'); }

  // =================================================================== public API
  RB.story = {
    get enabled() { return story.enabled; },
    set enabled(v) { story.enabled = !!v; },
    scenes: SCENES,
    // v14 Phase A: world-3 scenes / groups only once RB.levels.world3 exists (allOrder / allGroups: everything)
    get order() { return visibleOrder(); },
    get groups() { return visibleGroups(); },
    allOrder: ORDER,
    allGroups: GROUPS,
    world3: w3On,
    playPunished: playPunished,
    punishReport: punishReport,
    lore: LORE,
    coffeeWords: COFFEE_WORDS,
    cortadoPrice: CORTADO_PRICE,
    text: T,
    bossText: bossText,
    // engine
    play: function (id, onEnd, opts) { if (!SCENES[id] || !canPlay()) { if (onEnd) onEnd(); return false; } start(id, onEnd, opts); return true; },
    playing: function () { return story.cur ? story.cur.id : null; },
    holding: holding,
    skip: skipAll,
    advance: advance,
    frame: frame,
    isSeen: isSeen,
    // hooks (core / ui)
    beforeLevel: beforeLevel,
    afterLevel: afterLevel,
    onPlay: onPlay,
    // café
    mapRowHTML: mapRowHTML,
    cafeAction: cafeAction,
    openCafe: openCafe,
    closeCafe: closeCafe,
    orderCortado: orderCortado,
    cortadoTick: cortadoTick,
    cafeOpen: function () { return story.cafeOpen; },
    // replay list
    openReplay: openReplay,
    closeReplay: closeReplay,
    _wire: wire
  };
  // listeners go on the bus as soon as it exists (core loads first); idempotent
  wire();
})();
