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
  // v: {who, ep} = a line of a scene, spoken by somebody (it may have a recording, js/voice.js); without v always the neutral voice
  function speakMain(o, force, v) {
    var p = T(o);
    if (!p.main || !RB.italian || !RB.italian.speak) return;
    if (!force && settings().tts === false) return;
    if (!canSpeak(p.mainLang)) return;
    var s = settings(), old = s.tts;
    if (force) s.tts = true;
    try { RB.italian.speak(p.main, 0.95, { lang: p.mainLang, prio: force ? 3 : 1, who: v ? v.who : undefined, ep: v ? v.ep : undefined }); } catch (e) { log(e); }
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
      it: 'Una notte d\'agosto il cavo sotto il mare si è rotto: Malta e Gozo sono rimaste al buio. Le navi della benzina non sono più arrivate. La benzina è diventata oro e la ruggine moneta. Dalle discariche e dai porti sono nati i Corsari della Ruggine, guidati dal Gran Corsaro. Nessuno ha mai visto la sua faccia. Lui tiene l\'ultimo deposito di benzina e il Giunto, il pezzo che può riparare il cavo. Tu hai una bici verde, un motore fatto in casa e un freno solo.',
      de: 'In einer Augustnacht ist das Kabel unter dem Meer gerissen: Malta und Gozo blieben im Dunkeln. Die Tankschiffe kamen nicht mehr. Benzin wurde zu Gold und Rost zu Geld. Aus Schrottplätzen und Häfen entstanden die Rost-Korsaren, angeführt vom Großen Korsaren. Niemand hat je sein Gesicht gesehen. Er besitzt das letzte Benzinlager und das Verbindungsstück, das Teil, mit dem man das Kabel reparieren kann. Du hast ein grünes Fahrrad, einen selbstgebauten Motor und nur eine Bremse.',
      es: 'Una noche de agosto, el cable bajo el mar se rompió: Malta y Gozo se quedaron a oscuras. Los barcos de gasolina ya no llegaron. La gasolina se convirtió en oro y el óxido en moneda. De los desguaces y los puertos nacieron los corsarios del Óxido, guiados por el Gran Corsario. Nadie ha visto nunca su cara. Él tiene el último depósito de gasolina y el Empalme, la pieza que puede arreglar el cable. Tú tienes una bici verde, un motor casero y un solo freno.'
    }
  };
  var WHO = {
    nonna: { it: 'NONNA CARMELA', de: 'NONNA CARMELA', es: 'NONNA CARMELA', col: '#ffd27a' },
    guze: { it: 'ĠUŻÈ', de: 'ĠUŻÈ', es: 'ĠUŻÈ', col: '#7df9ff' },
    rider: { it: 'TU', de: 'DU', es: 'TÚ', col: '#8fe0a0' },
    mila: { it: 'MILA', de: 'MILA', es: 'MILA', col: '#f2c230' },
    gan: { it: 'ĠAN', de: 'ĠAN', es: 'ĠAN', col: '#e0b48a' },
    corsaro: { it: 'CORSARO', de: 'KORSAR', es: 'CORSARIO', col: '#ff7a4a' },
    pescatore: { it: 'PESCATORE', de: 'FISCHER', es: 'PESCADOR', col: '#6fd0ff' },
    pescivendola: { it: 'PESCIVENDOLA', de: 'FISCHHÄNDLERIN', es: 'PESCADERA', col: '#8fe3ff' },
    gabbiere: { it: 'GABBIERE', de: 'AUSGUCK', es: 'VIGÍA', col: '#8fd8ff' },
    madre: { it: 'MADRE', de: 'MUTTER', es: 'MADRE', col: '#ffb08a' },
    bambina: { it: 'BAMBINA', de: 'MÄDCHEN', es: 'NIÑA', col: '#ffd98a' },
    aaron: { it: 'AARON', de: 'AARON', es: 'AARON', col: '#e8dc4a' },
    francesco: { it: 'FRANCESCO', de: 'FRANCESCO', es: 'FRANCESCO', col: '#7fd0a0' },
    cameriere: { it: 'BARISTA', de: 'BARISTA', es: 'CAMARERO', col: '#d8b48a' },
    boss: { col: '#ff6a4a' }
  };
  // only a fallback when enemies.js is missing: js/enemies.js is the one source of names, titles and start lines
  var BOSS_FB = {
    boss_pescatore: { name: { it: 'Il Pescatore Pazzo', de: 'Der verrückte Fischer', es: 'El Pescador Loco' }, title: { it: 'Capitano del luzzu a ruote', de: 'Kapitän des Luzzu auf Rädern', es: 'Capitán del luzzu con ruedas' },
      start: { it: 'Fermati, pesciolino! Entra nella mia rete!', de: 'Bleib stehen, Fischlein! Komm in mein Netz!', es: '¡Quieto, pececito! ¡Entra en mi red!' } },
    boss_rottame: { name: { it: 'Il Re dei Rottami', de: 'Der Schrottkönig', es: 'El Rey de la Chatarra' }, title: { it: 'Signore di Ta\' Qali', de: 'Herr von Ta\' Qali', es: 'Señor de Ta\' Qali' },
      start: { it: 'Inchinati davanti al Re dei Rottami!', de: 'Verneige dich vor dem Schrottkönig!', es: '¡Inclínate ante el Rey de la Chatarra!' } },
    boss_cavaliere: { name: { it: 'Il Cavaliere Nero', de: 'Der Schwarze Ritter', es: 'El Caballero Negro' }, title: { it: 'Ultimo dei cavalieri corsari', de: 'Letzter der Korsaren-Ritter', es: 'Último de los caballeros corsarios' },
      start: { it: 'In guardia! Prego, dopo di Lei… anzi, dopo la mia lancia!', de: 'En garde! Bitte, nach Ihnen … oder nein, nach meiner Lanze!', es: '¡En guardia! Por favor, después de usted… ¡o no, después de mi lanza!' } },
    boss_tempesta: { name: { it: 'La Strega della Tempesta', de: 'Die Sturmhexe', es: 'La Bruja de la Tormenta' }, title: { it: 'Regina del vento di sabbia', de: 'Königin des Sandwinds', es: 'Reina del viento de arena' },
      start: { it: 'Previsioni di oggi: tempesta! E nessuno mi ascolta mai!', de: 'Die Vorhersage für heute: Sturm! Und nie hört mir jemand zu!', es: 'El tiempo para hoy: ¡tormenta! ¡Y nadie me escucha nunca!' } },
    boss_gigante: { name: { it: 'Il Gigante di Ġgantija', de: 'Der Riese von Ġgantija', es: 'El Gigante de Ġgantija' }, title: { it: 'Guardiano dei templi', de: 'Wächter der Tempel', es: 'Guardián de los templos' },
      start: { it: 'Piccolo uomo, non svegliare le pietre!', de: 'Kleiner Mensch, weck die Steine nicht auf!', es: '¡Hombrecillo, no despiertes a las piedras!' } },
    boss_corsaro: { name: { it: 'Il Gran Corsaro', de: 'Der Große Korsar', es: 'El Gran Corsario' }, title: { it: 'Re dei Corsari della Ruggine', de: 'König der Rost-Korsaren', es: 'Rey de los corsarios del Óxido' },
      start: { it: 'Avviso ai passeggeri: stasera non si parte. Adesso aspettate voi!', de: 'Achtung, Passagiere: Heute Abend fährt nichts. Jetzt wartet ihr mal!', es: 'Aviso a los pasajeros: esta noche no sale nadie. ¡Ahora esperáis vosotros!' } },
    boss_treno: { name: { it: 'Il Treno Fantasma', de: 'Der Geisterzug', es: 'El Tren Fantasma' }, title: { it: 'Locomotiva della ferrovia perduta', de: 'Lokomotive der verlorenen Eisenbahn', es: 'Locomotora del ferrocarril perdido' },
      start: { it: 'Tuuu-tuuu! Biglietto, prego! Non ce l\'hai? Allora sei il mio carbone!', de: 'Tuuu-tuuu! Fahrkarte, bitte! Du hast keine? Dann bist du meine Kohle!', es: '¡Chuuu-chuuu! ¡Billete, por favor! ¿No tienes? ¡Pues serás mi carbón!' } },
    boss_elefante: { name: { it: 'L\'Elefante di Ferro di Għar Dalam', de: 'Der Eiserne Elefant von Għar Dalam', es: 'El Elefante de Hierro de Għar Dalam' }, title: { it: 'Guardiano delle ossa antiche', de: 'Wächter der uralten Knochen', es: 'Guardián de los huesos antiguos' },
      start: { it: 'Centomila anni di sonno… e tu suoni il campanello?!', de: 'Hunderttausend Jahre Schlaf … und du klingelst?!', es: 'Cien mil años durmiendo… ¡¿y tú tocas el timbre?!' } },
    boss_regina: { name: { it: 'La Regina della Ruggine', de: 'Die Rostkönigin', es: 'La Reina del Óxido' }, title: { it: 'Signora di tutta la ruggine', de: 'Herrin über allen Rost', es: 'Señora de todo el óxido' },
      start: { it: 'Taci! Dove nessuno parla, niente fa male.', de: 'Schweig! Wo niemand spricht, tut nichts weh.', es: '¡Calla! Donde nadie habla, nada duele.' } },
    boss_gabbiere: { name: { it: 'Il Gabbiere dell\'Arca', de: 'Der Ausguck der Arche', es: 'El Vigía del Arca' }, title: { it: 'Vedetta delle Isole Volanti', de: 'Späher der schwebenden Inseln', es: 'Vigía de las Islas Voladoras' },
      start: { it: 'Dalla mia coffa vedo tutto il cielo. E vedo anche te!', de: 'Von meinem Ausguck sehe ich den ganzen Himmel. Und ich sehe auch dich!', es: '¡Desde mi cofa veo todo el cielo. Y también te veo a ti!' } },
    boss_gladiatori: { name: { it: 'Fede, Speranza e Carità', de: 'Glaube, Hoffnung und Liebe', es: 'Fe, Esperanza y Caridad' }, title: { it: 'I tre biplani fantasma del 1940', de: 'Die drei Geister-Doppeldecker von 1940', es: 'Los tres biplanos fantasma de 1940' },
      start: { it: 'Un tempo difendevamo quest\'isola. Ora la ruggine ci comanda… perdonaci!', de: 'Einst haben wir diese Insel verteidigt. Jetzt befiehlt uns der Rost … verzeih uns!', es: 'Antes defendíamos esta isla. Ahora el óxido nos manda… ¡perdónanos!' } },
    boss_ammiraglio: { name: { it: 'L\'Ammiraglio dell\'Arca', de: 'Der Admiral der Arche', es: 'El Almirante del Arca' }, title: { it: 'Padrone del Cielo di Ruggine', de: 'Herr des Rosthimmels', es: 'Señor del Cielo de Óxido' },
      start: { it: 'Benvenuto a bordo della mia Arca. Malta ora è mia… pezzo per pezzo!', de: 'Willkommen an Bord meiner Arche. Malta gehört jetzt mir … Stück für Stück!', es: 'Bienvenido a bordo de mi Arca. Malta ahora es mía… ¡pedazo a pedazo!' } },
    boss_basilisco: { name: { it: 'Il Basilisco d\'Assedio', de: 'Der Belagerungs-Basilisk', es: 'El Basilisco de Asedio' }, title: { it: 'Il drago di ruggine a molla', de: 'Der Rostdrache zum Aufziehen', es: 'El dragón de óxido de cuerda' },
      start: { it: 'Tic, tac, ROAR! L\'Orologiaio mi ha caricato: ora carico io te!', de: 'Tick, tack, ROAR! Der Uhrmacher hat mich aufgezogen: Jetzt ziehe ich dich ab!', es: '¡Tic, tac, ROAR! El Relojero me ha dado cuerda: ¡ahora voy a por ti!' } },
    boss_nonna3000: { name: { it: 'Nonna 3000', de: 'Nonna 3000', es: 'Nonna 3000' }, title: { it: 'La cuoca del futuro', de: 'Die Köchin der Zukunft', es: 'La cocinera del futuro' },
      start: { it: 'Sei troppo magro! Apri la bocca: stufato in polvere, 3000 calorie!', de: 'Du bist zu dünn! Mund auf: Pulver-Eintopf, 3000 Kalorien!', es: '¡Estás demasiado delgado! Abre la boca: ¡estofado en polvo, 3000 calorías!' } },
    boss_orologiaio: { name: { it: 'L\'Orologiaio del Diavolo', de: 'Der Uhrmacher des Teufels', es: 'El Relojero del Diablo' }, title: { it: 'Padrone di tutte le ore', de: 'Herr aller Stunden', es: 'Señor de todas las horas' },
      start: { it: 'Sei in ritardo di quattrocento anni. Ma io ho tutto il tempo del mondo!', de: 'Du kommst vierhundert Jahre zu spät. Aber ich habe alle Zeit der Welt!', es: 'Llegas con cuatrocientos años de retraso. ¡Pero yo tengo todo el tiempo del mundo!' } },
    boss_aaron: { name: { it: 'Aaron, l\'istruttore di guida', de: 'Aaron, der Fahrlehrer', es: 'Aaron, el instructor de autoescuela' }, title: { it: 'Boccia tutti dal 1987', de: 'Lässt seit 1987 alle durchfallen', es: 'Suspende a todos desde 1987' },
      start: { it: 'Specchietto! Freccia! Angolo cieco! Bocciato!', de: 'Spiegel! Blinker! Schulterblick! Durchgefallen!', es: '¡Espejo! ¡Intermitente! ¡Ángulo muerto! ¡Suspendido!' } }
  };
  // name / title / opening taunt of a boss as {it,de,es} (enemies.js wins)
  // Francesco teaches whatever language is being learned right now
  var FRANCESCO = {
    it: { it: 'Francesco, il prof d\'italiano', de: 'Francesco, der Italienischlehrer', es: 'Francesco, el profesor de italiano' },
    de: { it: 'Francesco, il prof di tedesco', de: 'Francesco, der Deutschlehrer', es: 'Francesco, el profesor de alemán' },
    es: { it: 'Francesco, il prof di spagnolo', de: 'Francesco, der Spanischlehrer', es: 'Francesco, el profesor de español' }
  };
  BOSS_FB.boss_francesco = { name: FRANCESCO.it, title: { it: 'Signore della penna rossa', de: 'Herr des Rotstifts', es: 'Señor del bolígrafo rojo' },
    start: { it: 'Silenzio in aula! Oggi interrogo!', de: 'Ruhe im Klassenzimmer! Heute frage ich ab!', es: '¡Silencio en clase! ¡Hoy pregunto yo!' } };
  function bossText(type) {
    var fb = BOSS_FB[type] || BOSS_FB.boss_corsaro, info = null;
    try { if (RB.enemies && typeof RB.enemies.info === 'function') info = RB.enemies.info(type); } catch (e) { info = null; }
    var name = (info && info.name) || fb.name, title = (info && info.title) || fb.title;
    var tn = info && info.taunt, start = (tn && (tn.start || (tn.it ? tn : null))) || fb.start;      // info() gives the start line itself
    if (type === 'boss_francesco') { var lr = RB.save && RB.save.settings && RB.save.settings.learn; name = FRANCESCO[lr] || FRANCESCO.it; }
    return {
      name: { it: name.it, de: name.de, es: name.es || name.it },
      title: { it: title.it, de: title.de, es: title.es || title.it },
      start: { it: start.it, de: start.de, es: start.es || start.it }
    };
  }
  var BOSS_LEVEL = { boss_pescatore: 'st_pauls_bay', boss_rottame: 'ta_qali', boss_cavaliere: 'birgu', boss_tempesta: 'hal_far', boss_gigante: 'ggantija', boss_corsaro: 'grand_harbour',
    boss_treno: 'galleria_mdina', boss_elefante: 'ghar_dalam_fondo', boss_regina: 'ruggine_madre',
    boss_gabbiere: 'nido_gabbiere', boss_gladiatori: 'cielo_1940', boss_ammiraglio: 'cuore_arca',
    boss_basilisco: 'torre_assedio', boss_nonna3000: 'cucina_3000', boss_orologiaio: 'cuore_tempo', boss_aaron: 'scuola_guida', boss_francesco: 'aula_francesco' };
  var BOSS_ORDER = ['boss_pescatore', 'boss_rottame', 'boss_cavaliere', 'boss_tempesta', 'boss_gigante', 'boss_corsaro', 'boss_treno', 'boss_elefante', 'boss_regina',
    'boss_gabbiere', 'boss_gladiatori', 'boss_ammiraglio', 'boss_basilisco', 'boss_nonna3000', 'boss_orologiaio'];
  var BOSS_BIG = { boss_rottame: 1, boss_tempesta: 1, boss_corsaro: 1, boss_treno: 1, boss_regina: 1, boss_gladiatori: 1, boss_ammiraglio: 1, boss_nonna3000: 1, boss_orologiaio: 1 };
  var VICTORY = { it: 'VITTORIA!', de: 'SIEG!', es: '¡VICTORIA!' };
  function L3(it, de, es) { return { it: it, de: de, es: es }; }

  // =================================================================== SCENES
  // shot: {d (s), paint, p (painter params), who, line {it,de,es}, card {k,t,s}, cam [x0,y0,z0,x1,y1,z1],
  //        flash 0..1, shake 0..1, sfx, cue (RB.audio.cue name), cine (shot data for RB.cine; paint is the fallback without cine.js),
  //        at: [{t (s), sfx, cue, flash, shake, hit, rise, score}] things that happen inside the shot}. line '' = a shot without words.
  //        score: 'mood' = music from this shot on, hit: 'kind' = one accent exactly on the cut into this shot,
  //        rise: 2|4|8 = a riser of that many seconds that ends on that hit (RB.audio.score, all optional)
  var SCENES = {};
  var ORDER = [];
  var EXT = {};      // scenes registered by other files: id → {after, group, world, boss, trigger}
  function scene(id, kind, title, shots) { SCENES[id] = { id: id, kind: kind, title: title, shots: shots }; if (ORDER.indexOf(id) < 0) ORDER.push(id); }

  scene('prologue', 'prologue', L3('Prologo: il Grande Blackout', 'Prolog: Der große Blackout', 'Prólogo: el Gran Apagón'), [
    { d: 3.4, paint: 'night_city', p: { off: true }, who: 'nonna', cam: [0, 0, 1.06, -30, 0, 1.0],
      line: L3('Ascolta, tesoro. Una notte d\'agosto, tutta Malta si è spenta.', 'Hör zu, Schatz. In einer Augustnacht ist ganz Malta dunkel geworden.', 'Escucha, cariño. Una noche de agosto, toda Malta se apagó.'),
      card: { k: L3('MALTA · AGOSTO', 'MALTA · AUGUST', 'MALTA · AGOSTO'), t: L3('IL GRANDE BLACKOUT', 'DER GROSSE BLACKOUT', 'EL GRAN APAGÓN') } },
    { d: 3.2, paint: 'cable', who: 'nonna', cam: [-20, 0, 1.0, 20, 0, 1.12], shake: 0.6, sfx: 'explode',
      line: L3('Il cavo sotto il mare, che portava la luce dalla Sicilia, si è rotto.', 'Das Kabel unter dem Meer, das den Strom aus Sizilien brachte, ist gerissen.', 'El cable bajo el mar, que traía la luz desde Sicilia, se rompió.') },
    { d: 3.4, paint: 'tankers', who: 'nonna', cam: [0, 0, 1.0, 0, -10, 1.08],
      line: L3('Poi le navi della benzina non sono più arrivate. La benzina è diventata oro.', 'Dann kamen keine Tankschiffe mehr. Benzin wurde zu Gold.', 'Luego dejaron de llegar los barcos de gasolina. La gasolina se convirtió en oro.') },
    { d: 3.4, paint: 'convoy', who: 'nonna', cam: [-60, 0, 1.05, 60, 0, 1.05], shake: 0.25,
      line: L3('La ruggine è diventata moneta. Così sono nati i Corsari della Ruggine.', 'Rost wurde zur Währung. So entstanden die Rost-Korsaren.', 'El óxido se convirtió en moneda. Así nacieron los corsarios del Óxido.'),
      card: { t: L3('I CORSARI DELLA RUGGINE', 'DIE ROST-KORSAREN', 'LOS CORSARIOS DEL ÓXIDO'), s: L3('Corsari Rossi · Ciurma del Sale · Banda della Ruggine · Pirati di Gozo', 'Rote Korsaren · Salz-Crew · Rost-Bande · Gozo-Piraten', 'Corsarios Rojos · Tripulación de la Sal · Banda del Óxido · Piratas de Gozo') } },
    { d: 3.0, paint: 'flags', who: 'nonna', cam: [0, 10, 1.0, 0, -10, 1.1],
      line: L3('Marinai senza nave, bande delle discariche: quattro bande e un solo capo.', 'Seeleute ohne Schiff, Banden vom Schrottplatz: vier Banden und ein einziger Boss.', 'Marineros sin barco, bandas de los desguaces: cuatro bandas y un solo jefe.') },
    { d: 3.8, paint: 'boss', p: { type: 'boss_corsaro', mode: 'pose', noHero: true }, who: 'nonna', cam: [40, 20, 1.12, 0, 0, 1.0], shake: 0.35, flash: 0.5, sfx: 'explode',
      line: L3('Il Gran Corsaro. Nessuno ha mai visto la sua faccia. Ha l\'ultimo deposito di benzina.', 'Der Große Korsar. Niemand hat je sein Gesicht gesehen. Er hat das letzte Benzinlager.', 'El Gran Corsario. Nadie ha visto nunca su cara. Tiene el último depósito de gasolina.'),
      card: { t: L3('IL GRAN CORSARO', 'DER GROSSE KORSAR', 'EL GRAN CORSARIO'), s: L3('Ogni goccia ha un prezzo.', 'Jeder Tropfen hat seinen Preis.', 'Cada gota tiene su precio.') } },
    { d: 3.6, paint: 'workshop', p: { giunto: true }, who: 'guze', cam: [0, 0, 1.0, 20, -10, 1.1], sfx: 'radio',
      line: L3('Qui Ġużè, da Żebbuġ. Il cavo si può riparare! Manca un pezzo: il Giunto. Ce l\'ha il Corsaro.', 'Hier Ġużè, aus Żebbuġ. Das Kabel lässt sich reparieren! Es fehlt ein Teil: das Verbindungsstück. Der Korsar hat es.', 'Aquí Ġużè, desde Żebbuġ. ¡El cable se puede arreglar! Falta una pieza: el Empalme. La tiene el Corsario.') },
    { d: 3.4, paint: 'hero', p: { pan: true }, who: 'nonna', cam: [-80, 0, 1.15, 40, 0, 1.15],
      line: L3('Per fortuna ci sei tu: una bici verde, un motore fatto in casa e niente benzina da pagare.', 'Zum Glück gibt es dich: mit grünem Fahrrad und selbstgebautem Motor. Benzin brauchst du nicht.', 'Por suerte estás tú: una bici verde, un motor casero y nada de gasolina que pagar.') },
    { d: 3.8, paint: 'brake', who: 'nonna', cam: [0, 0, 1.0, 0, 0, 1.08], flash: 0.35,
      line: L3('Hai un freno solo: il destro è rotto. Ma il coraggio non ti manca. Vai!', 'Du hast nur eine Bremse: Die rechte ist kaputt. Aber Mut hast du genug. Los!', 'Tienes un solo freno: el derecho está roto. Pero valor no te falta. ¡Vamos!'),
      card: { t: 'RUGGINE & BENZINA', s: L3('Malta · Gozo · Comino', 'Malta · Gozo · Comino', 'Malta · Gozo · Comino'), big: true } }
  ]);

  scene('ch1', 'chapter', L3('Capitolo I: Malta del Nord', 'Kapitel I: Maltas Norden', 'Capítulo I: El norte de Malta'), [
    { d: 3.6, paint: 'map', p: { ch: 0 }, who: 'guze', cam: [0, 0, 1, 0, 0, 1.06], sfx: 'radio',
      line: L3('Ciao, qui è Ġużè! Riesci a sentirmi bene mentre pedali?', 'Hallo, hier ist Ġużè! Kannst du mich auf deinem Fahrrad gut hören?', '¡Hola, aquí Ġużè! ¿Me oyes bien mientras pedaleas?'),
      card: { k: L3('CAPITOLO I', 'KAPITEL I', 'CAPÍTULO I'), t: L3('MALTA DEL NORD', 'MALTAS NORDEN', 'EL NORTE DE MALTA') } },
    { d: 3.6, paint: 'duo', p: { a: 'boss_pescatore', b: 'boss_rottame', sky: ['#2a1f3a', '#d9773a'] }, who: 'rider', cam: [-20, 0, 1.04, 20, 0, 1.04],
      line: L3('Sì, benissimo! Sai quando torneranno a funzionare i telefoni? Devo assolutamente chiamare mia sorella.', 'Ja, sehr gut sogar! Weißt du, wann die Telefone wieder funktionieren? Ich muss dringend meine Schwester anrufen.', '¡Sí, perfectamente! ¿Sabes cuándo volverán a funcionar los teléfonos? Tengo que llamar a mi hermana sin falta.') },
    { d: 3.4, paint: 'nonna', who: 'guze', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Solo quando avremo riparato il cavo in mare. Però mi serve ancora il pezzo mancante, quel Giunto per il cavo, e ce l\'ha il Gran Corsaro.', 'Erst wenn das Kabel im Meer repariert ist. Dafür brauche ich aber noch das fehlende Teil, dieses Verbindungsstück fürs Kabel, und das hat der Große Korsar.', 'Cuando hayamos arreglado el cable del mar. Pero todavía necesito la pieza que falta, ese Empalme para el cable, y la tiene el Gran Corsario.') },
    { d: 3.2, paint: 'hero', p: { ride: true, sky: 'dawn' }, who: 'rider', cam: [0, 0, 1, 0, 0, 1],
      line: L3('Allora vado a prenderlo io! Sai dove posso trovarlo?', 'Dann hole ich es mir! Weißt du, wo ich ihn finde?', '¡Entonces voy yo a buscarla! ¿Sabes dónde puedo encontrarlo?') },
    { d: 3.2, paint: 'hero', p: { ride: true, sky: 'dawn' }, who: 'guze', cam: [0, 0, 1, 0, 0, 1], sfx: 'radio',
      line: L3('Purtroppo no. Si nasconde bene, e i suoi uomini girano per tutta l\'isola. Quindi stai attento!', 'Leider nicht. Er versteckt sich gut, und seine Leute sind überall auf der Insel unterwegs. Pass also gut auf!', 'Por desgracia, no. Se esconde bien, y sus hombres andan por toda la isla. ¡Así que ten cuidado!') },
    { d: 3.2, paint: 'hero', p: { ride: true, sky: 'dawn' }, who: 'guze', cam: [0, 0, 1, 0, 0, 1], sfx: 'radio',
      line: L3('Intanto passa da Nonna Carmela, a Sliema. Qui conosce tutti, e poi cucina benissimo!', 'Fahr am besten zuerst zu Nonna Carmela nach Sliema. Sie kennt hier jeden, und kochen kann sie auch!', 'Lo mejor es que vayas primero a casa de Nonna Carmela, en Sliema. Conoce a todo el mundo, ¡y además cocina de maravilla!') },
    { d: 3.2, paint: 'hero', p: { ride: true, sky: 'dawn' }, who: 'rider', cam: [0, 0, 1, 0, 0, 1],
      line: L3('Ottima idea, non mangio da ieri! A dopo, Ġużè!', 'Das klingt gut, ich habe nämlich seit gestern nichts gegessen. Bis später, Ġużè!', '¡Qué buena idea, no como desde ayer! ¡Hasta luego, Ġużè!') }
  ]);
  scene('ch2', 'chapter', L3('Capitolo II: Il Sud Bruciato', 'Kapitel II: Der verbrannte Süden', 'Capítulo II: El Sur Quemado'), [
    { d: 3.6, paint: 'map', p: { ch: 1 }, who: 'rider', cam: [0, 0, 1, 0, 0, 1.06],
      line: L3('Ġużè, il Gran Corsaro abita a Gozo! Qual è la strada più veloce per arrivarci?', 'Ġużè, der Große Korsar wohnt auf Gozo! Wie komme ich da am schnellsten hin?', '¡Ġużè, el Gran Corsario vive en Gozo! ¿Cuál es el camino más rápido para llegar?'),
      card: { k: L3('CAPITOLO II', 'KAPITEL II', 'CAPÍTULO II'), t: L3('IL SUD BRUCIATO', 'DER VERBRANNTE SÜDEN', 'EL SUR QUEMADO') } },
    { d: 3.0, paint: 'south', who: 'guze', cam: [-40, 0, 1.05, 40, 0, 1.05], sfx: 'radio',
      line: L3('Di solito si va verso nord, ma lì i Corsari hanno bloccato la strada. Devi fare il giro da sud.', 'Normalerweise fährt man nach Norden, aber dort haben die Korsaren die Straße gesperrt. Du musst außen herum, durch den Süden.', 'Normalmente se va hacia el norte, pero allí los corsarios han cortado la carretera. Tienes que dar la vuelta por el sur.') },
    { d: 3.8, paint: 'duo', p: { a: 'boss_cavaliere', b: 'boss_tempesta', sky: ['#14101f', '#7a3a2a'] }, who: 'rider', cam: [20, 0, 1.04, -20, 0, 1.04],
      line: L3('Mamma mia, qui fa caldo come in un forno!', 'Puh, hier ist es ja heiß wie in einem Backofen!', '¡Uf, aquí hace tanto calor como en un horno!') },
    { d: 3.4, paint: 'workshop', who: 'nonna', cam: [0, 0, 1, -10, -6, 1.08], sfx: 'radio',
      line: L3('Bevi tanto, tesoro, e fai attenzione! A Birgu il Cavaliere Nero sorveglia la porta della città, e a Ħal Far vive la Strega della Tempesta.', 'Trink genug, Schatz, und pass gut auf dich auf! In Birgu bewacht der Schwarze Ritter das Stadttor, und in Ħal Far wohnt die Sturmhexe.', '¡Bebe mucho, cariño, y ten cuidado! En Birgu el Caballero Negro vigila la puerta de la ciudad, y en Ħal Far vive la Bruja de la Tormenta.') },
    { d: 3.4, paint: 'workshop', who: 'rider', cam: [0, 0, 1, -10, -6, 1.08],
      line: L3('Grazie, farò attenzione! Da dove comincio?', 'Danke, ich passe auf! Wo soll ich denn anfangen?', '¡Gracias, tendré cuidado! ¿Por dónde empiezo?') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1, -10, -6, 1.08], sfx: 'radio',
      line: L3('Da Rabat, è proprio sulla strada. Se si rompe qualcosa, passa da me in officina.', 'In Rabat, das liegt direkt auf dem Weg. Wenn unterwegs etwas kaputtgeht, kommst du einfach bei mir in der Werkstatt vorbei.', 'Por Rabat, te pilla de camino. Si se te rompe algo, pásate por mi taller.') }
  ]);
  scene('ch3', 'chapter', L3('Capitolo III: Gozo e il Grande Assedio', 'Kapitel III: Gozo und die Große Belagerung', 'Capítulo III: Gozo y el Gran Asedio'), [
    { d: 3.8, paint: 'ferry', who: 'rider', cam: [0, 0, 1, 30, 0, 1.06],
      line: L3('Finalmente la tempesta è passata, e il mare è calmissimo. Adesso posso andare a Gozo?', 'Der Sturm ist endlich vorbei, und das Meer ist ganz ruhig. Kann ich jetzt nach Gozo?', 'Por fin ha pasado la tormenta y el mar está muy tranquilo. ¿Ya puedo ir a Gozo?'),
      card: { k: L3('CAPITOLO III', 'KAPITEL III', 'CAPÍTULO III'), t: L3('GOZO E IL GRANDE ASSEDIO', 'GOZO UND DIE GROSSE BELAGERUNG', 'GOZO Y EL GRAN ASEDIO') } },
    { d: 3.4, paint: 'convoy', p: { night: true }, who: 'guze', cam: [60, 0, 1.05, -60, 0, 1.05], sfx: 'radio',
      line: L3('Sì, stasera riparte anche il traghetto! Sbrigati e vieni a Ċirkewwa.', 'Ja, heute Abend fährt sogar wieder eine Fähre! Beeil dich und komm nach Ċirkewwa.', 'Sí, ¡esta noche hasta vuelve a salir el ferry! Date prisa y ven a Ċirkewwa.') },
    { d: 3.2, paint: 'boss', p: { type: 'boss_gigante', mode: 'pose', sil: true, noHero: true }, who: 'rider', cam: [0, 20, 1.1, 0, 0, 1],
      line: L3('Benissimo, sono già in strada! Ma cosa sono quei fuochi laggiù?', 'Super, ich bin schon unterwegs! Was sind denn das für Feuer da drüben?', '¡Genial, ya voy de camino! ¿Y qué son esos fuegos de allí?') },
    { d: 3.4, paint: 'nonna', who: 'guze', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Sono i Corsari, si stanno riunendo tutti a Gozo. Fai attenzione anche al gigante che sorveglia i templi!', 'Das sind die Korsaren, die treffen sich gerade alle auf Gozo. Nimm dich auch vor dem Riesen in Acht, der die Tempel bewacht!', 'Son los corsarios, se están reuniendo todos en Gozo. ¡Ten cuidado también con el gigante que vigila los templos!') },
    { d: 3.4, paint: 'nonna', who: 'rider', cam: [0, 0, 1, 10, -6, 1.08],
      line: L3('C\'è pure un gigante? Va bene, vorrà dire che gli passerò davanti di corsa!', 'Einen Riesen gibt es da auch noch? Na gut, dann fahre ich eben ganz schnell an ihm vorbei!', '¿También hay un gigante? ¡Pues nada, pasaré a su lado a toda velocidad!') },
    { d: 3.4, paint: 'nonna', who: 'nonna', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Copriti bene, tesoro, la sera a Gozo fa freschino. Da mangiare ti ho già messo qualcosa nella borsa.', 'Zieh dich warm an, Schatz, auf Gozo wird es abends ganz schön kühl. Etwas zu essen habe ich dir schon eingepackt.', 'Abrígate bien, cariño, que en Gozo refresca por la noche. Ya te he puesto algo de comer en la bolsa.') }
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
        L3('Volevo solo tornare in mare… Senti, i Corsari passano da Mosta stanotte a mezzanotte.', 'Ich wollte doch nur zurück aufs Meer … Hör zu, die Korsaren fahren heute um Mitternacht durch Mosta.', 'Yo solo quería volver al mar… Oye, los corsarios pasan por Mosta esta noche a medianoche.'),
        { who: 'nonna', l: L3('Bravo, tesoro! Stasera stuffat doppio.', 'Bravo, Schatz! Heute Abend gibt es doppelt Eintopf.', '¡Bravo, cariño! Esta noche, estofado doble.') }
      ]
    },
    boss_rottame: {
      intro: [
        L3('Ta\' Qali. Il vecchio aeroporto è la discarica più grande di Malta.', 'Ta\' Qali. Der alte Flugplatz ist der größte Schrottplatz Maltas.', 'Ta\' Qali. El viejo aeropuerto es el mayor desguace de Malta.'),
        L3('Qui regna il Re dei Rottami. Pesa ogni bullone: è lui che fa la moneta di ruggine.', 'Hier herrscht der Schrottkönig. Er wiegt jede Schraube: Er macht das Rostgeld.', 'Aquí reina el Rey de la Chatarra. Pesa cada tornillo: él hace la moneda de óxido.'),
        L3('La sua gru ha una palla d\'acciaio. E lui sa dov\'è il pezzo mancante.', 'Sein Kran hat eine Stahlkugel. Und er weiß, wo das fehlende Teil ist.', 'Su grúa tiene una bola de acero. Y él sabe dónde está la pieza que falta.')
      ],
      defeat: [
        L3('La gru cade. Piove una montagna di bulloni.', 'Der Kran stürzt. Ein Berg Schrauben regnet herab.', 'La grúa cae. Llueve una montaña de tornillos.'),
        L3('Va bene, va bene! Il pezzo mancante ce l\'ha il Gran Corsaro, e lui abita a Gozo!', 'Schon gut, schon gut! Das fehlende Teil hat der Große Korsar, und der wohnt auf Gozo!', '¡Vale, vale! La pieza que falta la tiene el Gran Corsario, ¡y él vive en Gozo!'),
        { who: 'guze', l: L3('Grande, campione! Adesso sappiamo finalmente dove si nasconde.', 'Super gemacht, Champion! Jetzt wissen wir endlich, wo er steckt.', '¡Genial, campeón! Por fin sabemos dónde se esconde.') }
      ]
    },
    boss_cavaliere: {
      intro: [
        L3('Birgu. Prima del blackout lui faceva il cavaliere per i turisti.', 'Birgu. Vor dem Blackout spielte er den Ritter für Touristen.', 'Birgu. Antes del apagón hacía de caballero para los turistas.'),
        L3('Poi si è messo un\'armatura vera. E non se l\'è più tolta.', 'Dann hat er eine echte Rüstung angezogen. Und nie mehr ausgezogen.', 'Luego se puso una armadura de verdad. Y nunca se la quitó.'),
        L3('Combatte con onore: uno contro uno, lancia contro ruota.', 'Er kämpft mit Ehre: einer gegen einen, Lanze gegen Rad.', 'Lucha con honor: uno contra uno, lanza contra rueda.')
      ],
      defeat: [
        L3('Il Cavaliere Nero cade in ginocchio. La lancia è spezzata.', 'Der Schwarze Ritter fällt auf die Knie. Die Lanze ist zerbrochen.', 'El Caballero Negro cae de rodillas. La lanza está rota.'),
        L3('Hai vinto con onore. I Corsari costruiscono le loro navi a Marsa, li trovi lì.', 'Du hast ehrenhaft gewonnen. Die Korsaren bauen ihre Schiffe in Marsa, dort findest du sie.', 'Has ganado con honor. Los corsarios construyen sus barcos en Marsa, allí los encontrarás.'),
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
        L3('Ġgantija. La leggenda dice che una gigantessa ha costruito questi templi.', 'Ġgantija. Die Legende sagt, eine Riesin hat diese Tempel gebaut.', 'Ġgantija. La leyenda dice que una giganta construyó estos templos.'),
        L3('Lui è il cavatore più grande di Gozo. Il Corsaro gli ha detto una bugia:', 'Er ist der größte Steinbrecher von Gozo. Der Korsar hat ihn belogen:', 'Él es el cantero más grande de Gozo. El Corsario le dijo una mentira:'),
        L3('«Il ciclista vuole rubare le tue pietre». Ora è arrabbiato. E ha una pietra rotonda.', '„Der Radfahrer will deine Steine stehlen.“ Jetzt ist er wütend. Und er hat einen runden Stein.', '«El ciclista quiere robar tus piedras». Ahora está furioso. Y tiene una piedra redonda.')
      ],
      defeat: [
        L3('La pietra rotonda si ferma. Il Gigante si siede, stanco.', 'Der runde Stein bleibt stehen. Der Riese setzt sich, müde.', 'La piedra redonda se para. El Gigante se sienta, cansado.'),
        L3('Mi hanno mentito. Le pietre sono di tutti. A Marsalforn i Corsari hanno un magazzino sul mare, forse lì trovi il pezzo mancante.', 'Man hat mich belogen. Die Steine gehören allen. In Marsalforn haben die Korsaren ein Lager am Meer, vielleicht findest du dort das fehlende Teil.', 'Me mintieron. Las piedras son de todos. En Marsalforn los corsarios tienen un almacén junto al mar, quizá encuentres allí la pieza que falta.'),
        { who: 'nonna', l: L3('Bravissimo, tesoro! Già che vai a Marsalforn, portami un po\' di sale.', 'Gut gemacht, Schatz! Bring mir aus Marsalforn doch ein bisschen Salz mit.', '¡Muy bien, cariño! Ya que vas a Marsalforn, tráeme un poco de sal.') }
      ]
    },
    boss_corsaro: {
      intro: [
        L3('Il Grand Harbour. Navi affondate, fuoco e l\'ultimo deposito di benzina.', 'Der Grand Harbour. Versunkene Schiffe, Feuer und das letzte Benzinlager.', 'El Grand Harbour. Barcos hundidos, fuego y el último depósito de gasolina.'),
        L3('Il traghetto di Gozo è diventato un mostro su ruote. Il capitano è ancora lui.', 'Die Gozo-Fähre ist ein Monster auf Rädern geworden. Der Kapitän ist immer noch er.', 'El ferry de Gozo se convirtió en un monstruo con ruedas. El capitán sigue siendo él.'),
        L3('Il pezzo mancante è là, nel camion più grande. Adesso o mai più!', 'Das fehlende Teil ist dort, im größten Laster. Jetzt oder nie!', 'La pieza que falta está allí, en el camión más grande. ¡Ahora o nunca!')
      ],
      defeat: [
        L3('Il camion più grande esplode. Il fuoco illumina tutto il porto.', 'Der größte Laster explodiert. Das Feuer erhellt den ganzen Hafen.', 'El camión más grande explota. El fuego ilumina todo el puerto.'),
        L3('Impossibile… battuto da una bici con un freno solo…', 'Unmöglich … besiegt von einem Fahrrad mit nur einer Bremse …', 'Imposible… vencido por una bici con un solo freno…'),
        L3('Tra le fiamme brilla qualcosa. È il pezzo mancante!', 'In den Flammen glänzt etwas. Es ist das fehlende Teil!', 'Entre las llamas brilla algo. ¡Es la pieza que falta!')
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
        L3('L\'elefante è sveglio. Trema, e la collina trema con lui.', 'Der Elefant ist wach. Er zittert, und der Hügel zittert mit ihm.', 'El elefante está despierto. Tiembla, y la colina tiembla con él.'),
        L3('È un elefante nano. La ruggine ha legato le sue ossa col ferro, e ora è un gigante.', 'Er ist ein Zwergelefant. Der Rost hat seine Knochen mit Eisen verbunden, und jetzt ist er ein Riese.', 'Es un elefante enano. El óxido ha unido sus huesos con hierro, y ahora es un gigante.'),
        L3('Pesta, carica con le zanne e fa piovere ossa. Non è cattivo: ha paura.', 'Er stampft, greift mit den Stoßzähnen an und lässt Knochen regnen. Er ist nicht böse: Er hat Angst.', 'Pisa, embiste con los colmillos y hace llover huesos. No es malo: tiene miedo.')
      ],
      defeat: [
        L3('L\'elefante si siede. Il ferro si stacca, le ossa restano.', 'Der Elefant setzt sich. Das Eisen fällt ab, die Knochen bleiben.', 'El elefante se sienta. El hierro se suelta, los huesos se quedan.'),
        L3('Riportatemi al museo… La ruggine viene da Paola, dal tempio sotto terra…', 'Bringt mich zurück ins Museum … Der Rost kommt aus Paola, vom Tempel unter der Erde …', 'Devolvedme al museo… El óxido viene de Paola, del templo bajo tierra…'),
        { who: 'nonna', l: L3('Povera bestia. Domani lo andiamo a trovare al museo, va bene?', 'Armes Tier. Morgen besuchen wir es im Museum, einverstanden?', 'Pobre animal. Mañana vamos a verlo al museo, ¿vale?') }
      ]
    },
    boss_regina: {
      intro: [
        L3('Il lago rosso si alza in piedi.', 'Der rote See steht auf.', 'El lago rojo se pone en pie.'),
        L3('Tutta la ruggine nasce qui. Da qui sale nei motori, nelle strade, nelle persone.', 'Hier entsteht der ganze Rost. Von hier steigt er in die Motoren, in die Straßen, in die Menschen.', 'Todo el óxido nace aquí. Desde aquí sube a los motores, a las calles, a las personas.'),
        L3('La Regina canta con l\'eco, sparge spore, chiama i pipistrelli. Solo una parola sincera le fa paura.', 'Die Königin singt mit dem Echo, verstreut Sporen, ruft die Fledermäuse. Nur ein ehrliches Wort macht ihr Angst.', 'La Reina canta con el eco, esparce esporas, llama a los murciélagos. Solo le da miedo una palabra sincera.')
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
        L3('Ruba Malta, pezzo per pezzo. E più isole ha, più è solo.', 'Er stiehlt Malta, Stück für Stück. Und je mehr Inseln er hat, desto einsamer ist er.', 'Roba Malta, trozo a trozo. Y cuantas más islas tiene, más solo está.')
      ],
      defeat: [
        L3('La torre crolla sul ponte. Il Cuore dell\'Arca batte piano… sempre più piano.', 'Der Turm stürzt aufs Deck. Das Herz der Arche schlägt leise … immer leiser.', 'La torre cae sobre la cubierta. El Corazón del Arca late despacio… cada vez más despacio.'),
        L3('Impossibile… Il mio cielo… Volevo solo un\'isola tutta per me.', 'Unmöglich … Mein Himmel … Ich wollte nur eine Insel ganz für mich.', 'Imposible… Mi cielo… Solo quería una isla solo para mí.'),
        { who: 'guze', l: L3('Ce l\'hai fatta! Adesso tieniti forte: l\'Arca comincia a scendere!', 'Du hast es geschafft! Jetzt halt dich fest: Die Arche beginnt zu sinken!', '¡Lo has conseguido! Ahora agárrate fuerte: ¡el Arca empieza a bajar!') }
      ]
    },
    // ---- world 4: Malta nel Tempo (both sides of the siege are wind-up toys)
    boss_basilisco: {
      intro: [
        L3('La torre d\'assedio. Qui il giorno ricomincia sempre, da più di quattrocento anni.', 'Der Belagerungsturm. Hier beginnt der Tag immer wieder von vorn, seit über vierhundert Jahren.', 'La torre de asedio. Aquí el día vuelve a empezar siempre, desde hace más de cuatrocientos años.'),
        L3('Qualcuno ha dato la carica a un cannone. Ora ha i denti.', 'Jemand hat eine Kanone aufgezogen. Jetzt hat sie Zähne.', 'Alguien le ha dado cuerda a un cañón. Ahora tiene dientes.'),
        L3('Guarda la chiave sulla schiena: finché gira, lui non dorme.', 'Schau auf den Schlüssel am Rücken: Solange er sich dreht, schläft er nicht.', 'Mira la llave en su espalda: mientras gira, él no duerme.')
      ],
      defeat: [
        L3('La chiave fa un ultimo giro. Poi, silenzio.', 'Der Schlüssel dreht sich ein letztes Mal. Dann: Stille.', 'La llave da una última vuelta. Después, silencio.'),
        L3('Clac… clac… Finalmente… è domani?', 'Klack … klack … Ist endlich … morgen?', 'Clac… clac… Por fin… ¿es mañana?'),
        { who: 'guze', l: L3('Tutti i soldatini si sono fermati. E adesso giocano a carte, insieme!', 'Alle Spielzeugsoldaten sind stehen geblieben. Und jetzt spielen sie zusammen Karten!', 'Todos los soldaditos se han parado. ¡Y ahora juegan a las cartas, juntos!') }
      ]
    },
    boss_nonna3000: {
      intro: [
        L3('La Cucina Centrale. Trecento piani, e nemmeno una cipolla.', 'Die Zentralküche. Dreihundert Stockwerke, und keine einzige Zwiebel.', 'La Cocina Central. Trescientos pisos, y ni una sola cebolla.'),
        L3('Una macchina ha copiato la Nonna: gli occhiali, il grembiule, la voce.', 'Eine Maschine hat Nonna kopiert: die Brille, die Schürze, die Stimme.', 'Una máquina ha copiado a la Nonna: las gafas, el delantal, la voz.'),
        L3('Ma una cosa non l\'ha copiata: lei non ha mai assaggiato niente.', 'Aber eines hat sie nicht kopiert: Sie hat noch nie etwas probiert.', 'Pero una cosa no la ha copiado: nunca ha probado nada.')
      ],
      defeat: [
        L3('Un cucchiaio di stufato vero. Per la prima volta la macchina assaggia.', 'Ein Löffel echter Eintopf. Zum ersten Mal probiert die Maschine etwas.', 'Una cucharada de estofado de verdad. Por primera vez la máquina prueba algo.'),
        L3('Errore… errore… È… BUONO! Posso avere la ricetta?', 'Fehler … Fehler … Das ist … LECKER! Kann ich das Rezept haben?', 'Error… error… Está… ¡BUENO! ¿Me das la receta?'),
        { who: 'nonna', l: L3('La ricetta? Mai. Ma può venire a lavare i piatti.', 'Das Rezept? Niemals. Aber sie darf zum Abwaschen kommen.', '¿La receta? Nunca. Pero puede venir a fregar los platos.') }
      ]
    },
    boss_orologiaio: {
      intro: [
        L3('Il cuore del tempo. Qui ogni secondo del mondo è una ruota.', 'Das Herz der Zeit. Hier ist jede Sekunde der Welt ein Zahnrad.', 'El corazón del tiempo. Aquí cada segundo del mundo es una rueda.'),
        L3('Da bambino è arrivato al porto con un\'ora di ritardo, e la nave di sua madre non c\'era più.', 'Als Junge kam er eine Stunde zu spät zum Hafen, und das Schiff seiner Mutter war weg.', 'De niño llegó al puerto una hora tarde, y el barco de su madre ya no estaba.'),
        L3('Da allora fa girare il tempo all\'indietro, perché vuole riavere quell\'ora.', 'Seitdem dreht er die Zeit zurück, weil er diese Stunde wiederhaben will.', 'Desde entonces hace girar el tiempo hacia atrás, porque quiere recuperar esa hora.')
      ],
      defeat: [
        L3('Le lancette si spezzano, e il tempo ricomincia a scorrere.', 'Die Zeiger zerbrechen, und die Zeit läuft wieder.', 'Las agujas se rompen y el tiempo vuelve a correr.'),
        L3('È tornata davvero… Ma io ero già andato via. Grazie, ciclista.', 'Sie ist wirklich zurückgekommen … Ich war nur schon weg. Danke, Radler.', 'Volvió de verdad… Pero yo ya me había ido. Gracias, ciclista.'),
        { who: 'nonna', l: L3('Tesoro, la mia cucina fa di nuovo tic tac. Torna a casa!', 'Schatz, meine Küche macht wieder tick tack. Komm nach Hause!', 'Cariño, mi cocina vuelve a hacer tictac. ¡Vuelve a casa!') }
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
    { d: 3.4, paint: 'cafe_ext', p: { dusk: true }, who: 'nonna', cam: [0, 20, 1, 0, 0, 1.08], sfx: 'radio',
      line: L3('Ti svelo una cosa: a Gżira, al numero 6, c\'è un bar che fa un caffè buonissimo.', 'Ich verrate dir etwas: In Gżira, Hausnummer 6, gibt es ein richtig gutes Café.', 'Te cuento una cosa: en Gżira, en el número 6, hay una cafetería buenísima.'),
      card: { t: 'NATIVOS COFFEE', s: L3('Gżira · Triq il-Gżira 6', 'Gżira · Triq il-Gżira 6', 'Gżira · Triq il-Gżira 6') } },
    { d: 3.4, paint: 'cafe_ext', p: { dusk: true, pirates: true }, who: 'nonna', cam: [-60, 10, 1.15, -20, 10, 1.15], sfx: 'radio',
      line: L3('Si chiama Nativos, e lì le armi sono vietate: bisogna lasciarle fuori dalla porta.', 'Es heißt Nativos, und Waffen sind dort verboten. Die muss jeder vor der Tür lassen.', 'Se llama Nativos, y allí las armas están prohibidas: hay que dejarlas en la puerta.') },
    { d: 3.4, paint: 'cafe_int', p: { music: true, pirates: true }, who: 'nonna', cam: [0, 0, 1, 30, 0, 1.08], sfx: 'radio',
      line: L3('Una volta i Corsari sono venuti a chiedere soldi, ma poi il posto gli è piaciuto tantissimo.', 'Einmal wollten die Korsaren dort Geld eintreiben, aber dann hat es ihnen richtig gut gefallen.', 'Una vez los corsarios fueron a pedir dinero, pero luego el sitio les encantó.') },
    { d: 3.6, paint: 'cortado', who: 'nonna', cam: [0, 0, 1, 0, 0, 1.1], sfx: 'radio',
      line: L3('Così si sono fermati a bere un cortado, e da allora lo lasciano in pace.', 'Deshalb sind sie einfach auf einen Cortado geblieben, und seitdem lassen sie das Café in Ruhe.', 'Por eso se quedaron a tomar un cortado, y desde entonces lo dejan en paz.') }
  ]);
  scene('cafe_arrive', 'cafe', L3('Benvenuto al Nativos', 'Willkommen im Nativos', 'Bienvenido a Nativos'), [
    { d: 3.4, paint: 'cafe_ext', p: { bike: true }, who: 'rider', cam: [0, 30, 1.12, 0, 0, 1],
      line: L3('Ah, eccolo: l\'insegna verde e il numero 6!', 'Ah, hier ist es, das grüne Schild und die Nummer 6!', 'Ah, aquí está: ¡el letrero verde y el número 6!') },
    { d: 3.8, paint: 'cafe_int', p: {  }, who: 'rider', cam: [-60, -20, 1.12, 40, 0, 1],
      line: L3('Che bello qui dentro, con tutte queste piante! C\'è profumo di caffè fresco.', 'Ist das schön hier drin, mit den ganzen Pflanzen! Es riecht nach frischem Kaffee.', '¡Qué bonito es esto, con tantas plantas! Huele a café recién hecho.') },
    { d: 3.4, paint: 'cortado', who: 'rider', cam: [0, 0, 1, 0, -10, 1.12],
      line: L3('Un cortado, per favore! È metà espresso e metà latte caldo, vero?', 'Einen Cortado, bitte! Das ist halb Espresso und halb warme Milch, oder?', '¡Un cortado, por favor! Es mitad espresso y mitad leche caliente, ¿verdad?') },
    { d: 3.8, paint: 'cafe_int', p: { music: true }, who: 'nonna', cam: [0, 0, 1, 0, 0, 1.05], sfx: 'radio',
      line: L3('Esatto! Qui puoi riposarti, ascoltare musica e imparare parole nuove, tutte le volte che vuoi.', 'Genau! Hier kannst du dich ausruhen, Musik hören und neue Wörter lernen, so oft du willst.', '¡Exacto! Aquí puedes descansar, escuchar música y aprender palabras nuevas siempre que quieras.'),
      card: { t: 'NATIVOS COFFEE', s: 'Where soul, earth & origin meet within speciality coffee.' } }
  ]);

  scene('ending', 'ending', L3('Finale: la luce torna', 'Finale: Das Licht kehrt zurück', 'Final: vuelve la luz'), [
    { d: 3.6, paint: 'cable_fix', who: 'guze', cam: [0, 0, 1, 0, 0, 1.1], sfx: 'radio',
      line: L3('Allora, adesso monto il pezzo mancante nel cavo. Incrociate le dita!', 'So, jetzt setze ich das fehlende Teil ins Kabel ein. Drückt mir die Daumen!', 'Bueno, ahora coloco la pieza que falta en el cable. ¡Cruzad los dedos!') },
    { d: 3.4, paint: 'night_city', p: { on: true }, who: 'rider', cam: [30, 0, 1, -30, 0, 1.06],
      line: L3('Ġużè, funziona! Si stanno riaccendendo le luci in tutta Malta!', 'Ġużè, es funktioniert! In ganz Malta gehen die Lichter wieder an!', '¡Ġużè, funciona! ¡Se están encendiendo otra vez las luces en toda Malta!'),
      card: { t: L3('LA LUCE TORNA', 'DAS LICHT KEHRT ZURÜCK', 'VUELVE LA LUZ') } },
    { d: 3.6, paint: 'depot', who: 'guze', cam: [0, 0, 1, 20, 0, 1.06], sfx: 'radio',
      line: L3('La benzina del deposito adesso è per tutti, quindi nessuno deve più fare il corsaro.', 'Das Benzin aus dem Lager ist jetzt für alle da, deshalb muss niemand mehr Korsar sein.', 'La gasolina del depósito ahora es para todos, así que ya nadie tiene que ser corsario.') },
    { d: 3.6, paint: 'sea_dawn', who: 'rider', cam: [-30, 0, 1, 30, 0, 1.04],
      line: L3('Guarda, il Pescatore è tornato in mare con la sua barca!', 'Schau mal, der Fischer fährt sogar wieder mit seinem Boot aufs Meer!', '¡Mira, el Pescador ha vuelto al mar con su barca!') },
    { d: 3.6, paint: 'cafe_ext', p: { evening: true, people: true, bike: true }, who: 'nonna', cam: [0, 20, 1.08, 0, 0, 1], sfx: 'radio',
      line: L3('Sai che ho invitato il Gran Corsaro a prendere un caffè? In fondo è simpatico, se qualcuno lo ascolta.', 'Den Großen Korsaren habe ich übrigens zum Kaffee eingeladen. Er ist eigentlich ganz nett, wenn man ihm mal zuhört.', 'Por cierto, he invitado al Gran Corsario a tomar un café. En el fondo es majo, si alguien lo escucha.') },
    { d: 3.6, paint: 'brake', p: { fixed: true }, who: 'guze', cam: [0, 0, 1, 0, 0, 1.08], sfx: 'radio',
      line: L3('Ho ancora una cosa per te: una leva nuova, così finalmente puoi usare tutti e due i freni.', 'Ich habe noch etwas für dich: einen neuen Bremshebel. Jetzt kannst du endlich beide Bremsen benutzen.', 'Tengo otra cosa para ti: una palanca de freno nueva, para que por fin puedas usar los dos frenos.') },
    { d: 4.4, paint: 'fireworks', who: 'rider', cam: [0, 0, 1, 0, -10, 1.05],
      line: L3('Grazie, Ġużè! Allora adesso posso finalmente chiamare Mila.', 'Danke, Ġużè! Dann kann ich ja jetzt endlich Mila anrufen.', '¡Gracias, Ġużè! Entonces ya puedo llamar por fin a Mila.') },
    { d: 4.4, paint: 'fireworks', who: 'nonna', cam: [0, 0, 1, 0, -10, 1.05], sfx: 'radio',
      line: L3('Prima si mangia, tesoro! Tua sorella sarà contenta di sentirti anche tra un\'ora.', 'Erst wird gegessen, mein Schatz! Deine Schwester freut sich bestimmt auch noch in einer Stunde.', '¡Primero se come, cariño! Tu hermana también se alegrará de oírte dentro de una hora.'),
      card: { t: L3('FINE', 'ENDE', 'FIN'), s: L3('Grazie per aver giocato!', 'Danke fürs Spielen!', '¡Gracias por jugar!'), big: true } }
  ]);


  // =================================================================== v12 WORLD 2: MALTA DI SOTTO
  // After the ending: the quay of the Grand Harbour cracks and the bike falls into the tunnels under Malta.
  // The rust did not come from the Corsari: it rises from the Ruggine Madre below the Hypogeum of Ħal Saflieni.
  scene('crollo', 'chapter', L3('Il Crollo', 'Der Einsturz', 'El derrumbe'), [
    { d: 3.4, paint: 'collapse', p: { phase: 'crack' }, who: 'rider', cam: [0, 0, 1, 10, 0, 1.06],
      line: L3('Bene, adesso chiamo finalmente Mila. Aspetta, cos\'è questo rumore?', 'So, jetzt rufe ich endlich Mila an. Moment mal, was knackt denn da so?', 'Bueno, por fin voy a llamar a Mila. Espera, ¿qué es ese ruido?') },
    { d: 3.2, paint: 'collapse', p: { phase: 'split' }, who: 'rider', cam: [0, 0, 1.06, 0, 10, 1.14],
      line: L3('Ġużè, si sta aprendo la strada! Là sotto è tutto rosso!', 'Ġużè, der Boden bricht auf! Da unten leuchtet alles rot!', '¡Ġużè, se está abriendo el suelo! ¡Ahí abajo está todo rojo!') },
    { d: 3.4, paint: 'collapse', p: { phase: 'fall' }, who: 'rider', cam: [0, -20, 1, 0, 30, 1.1],
      line: L3('Aiuto, sto cadendo!', 'Hilfe, ich falle!', '¡Socorro, me caigo!') },
    { d: 3.6, paint: 'under', p: { kind: 'rail', bike: true, land: true }, who: 'guze', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Pronto, mi senti? Ti sei fatto male? Sei finito nelle vecchie gallerie sotto Valletta!', 'Hallo, hörst du mich? Ist dir etwas passiert? Du bist in den alten Tunneln unter Valletta gelandet!', 'Hola, ¿me oyes? ¿Te has hecho daño? ¡Has caído en los viejos túneles de debajo de La Valeta!') },
    { d: 3.6, paint: 'under', p: { kind: 'rail', veins: true }, who: 'rider', cam: [-20, 0, 1.04, 20, 0, 1.08],
      line: L3('Sto bene, tranquillo. Qua sotto è tutto enorme!', 'Mir geht es gut, keine Sorge. Hier unten ist es riesengroß!', 'Estoy bien, tranquilo. ¡Esto de aquí abajo es enorme!') },
    { d: 3.8, paint: 'under', p: { kind: 'lake', far: true }, who: 'rider', cam: [0, 0, 1, 0, 0, 1.1],
      line: L3('I muri sono pieni di ruggine. Brilla, e continua a crescere!', 'An den Wänden ist überall Rost. Er leuchtet und wächst immer weiter!', 'Las paredes están llenas de óxido. ¡Brilla y no para de crecer!') },
    { d: 3.8, paint: 'under', p: { kind: 'lake', far: true }, who: 'nonna', cam: [0, 0, 1, 0, 0, 1.1], sfx: 'radio',
      line: L3('Ruggine che cresce? Allora il nostro cavo è in pericolo, tesoro! Scopri da dove viene, prima che la luce si spenga di nuovo.', 'Rost, der wächst? Dann ist unser Kabel in Gefahr, Schatz! Finde bitte heraus, wo er herkommt, bevor das Licht wieder ausgeht.', '¿Óxido que crece? ¡Entonces nuestro cable está en peligro, cariño! Averigua de dónde viene, antes de que se vaya otra vez la luz.'),
      card: { k: L3('MONDO 2', 'WELT 2', 'MUNDO 2'), t: L3('MALTA DI SOTTO', 'MALTA VON UNTEN', 'MALTA SUBTERRÁNEA'), s: L3('Accendi il faro.', 'Schalte den Scheinwerfer ein.', 'Enciende el faro.'), big: true } }
  ]);
  scene('ch4', 'chapter', L3('Capitolo IV: Le Gallerie della Guerra', 'Kapitel IV: Die Kriegstunnel', 'Capítulo IV: Los túneles de la guerra'), [
    { d: 3.6, paint: 'map', p: { ch: 3 }, who: 'rider', cam: [0, 0, 1, 0, 0, 1.06],
      line: L3('Ġużè, come faccio a uscire di qui? È pieno di gallerie!', 'Ġużè, wie komme ich hier wieder raus? Das sind ja endlos viele Tunnel!', 'Ġużè, ¿cómo salgo de aquí? ¡Hay túneles por todas partes!'),
      card: { k: L3('CAPITOLO IV', 'KAPITEL IV', 'CAPÍTULO IV'), t: L3('LE GALLERIE DELLA GUERRA', 'DIE KRIEGSTUNNEL', 'LOS TÚNELES DE LA GUERRA') } },
    { d: 3.6, paint: 'under', p: { kind: 'rail', lamps: true }, who: 'guze', cam: [-30, 0, 1.04, 30, 0, 1.04], sfx: 'radio',
      line: L3('Sono ancora quelle della guerra. Intanto vai dritto, ti dico io dove passare.', 'Die sind noch aus dem Krieg. Fahr erst mal geradeaus, ich sage dir, wo es langgeht.', 'Son todavía de la guerra. De momento sigue recto, yo te digo por dónde ir.') },
    { d: 3.6, paint: 'boss', p: { type: 'boss_treno', mode: 'pose', sil: true, noHero: true }, who: 'nonna', cam: [0, 20, 1.1, 0, 0, 1], sfx: 'radio',
      line: L3('Quando mia madre era piccola, qui sotto dormivano famiglie intere, perché sopra cadevano le bombe.', 'Als meine Mutter klein war, haben hier unten ganze Familien geschlafen, weil oben die Bomben fielen.', 'Cuando mi madre era pequeña, aquí abajo dormían familias enteras, porque arriba caían las bombas.') },
    { d: 3.4, paint: 'workshop', who: 'rider', cam: [0, 0, 1, -10, -6, 1.08],
      line: L3('Ma laggiù ha appena fischiato un treno? Pensavo che non ne passassero più!', 'Hat da hinten gerade ein Zug gepfiffen? Ich dachte, hier fährt keiner mehr!', '¿Acaba de pitar un tren ahí al fondo? ¡Pensaba que por aquí ya no pasaba ninguno!') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1, -10, -6, 1.08], sfx: 'radio',
      line: L3('Infatti non ne passano più dal 1931! È meglio se stai lontano dai binari.', 'Eigentlich schon seit 1931 nicht mehr! Halt dich lieber von den Gleisen fern.', '¡Y no pasa ninguno desde 1931! Mejor no te acerques a las vías.') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1, -10, -6, 1.08], sfx: 'radio',
      line: L3('Prima vai a Lascaris, lì c\'è un vecchio telefono. Con quello puoi chiamare Mila.', 'Fahr zuerst nach Lascaris, dort steht ein altes Telefon. Damit kannst du Mila anrufen.', 'Ve primero a Lascaris, allí hay un teléfono viejo. Con él puedes llamar a Mila.') }
  ]);
  scene('ch5', 'chapter', L3('Capitolo V: Le Grotte Antiche', 'Kapitel V: Die uralten Höhlen', 'Capítulo V: Las cuevas antiguas'), [
    { d: 3.6, paint: 'map', p: { ch: 4 }, who: 'rider', cam: [0, 0, 1, 0, 0, 1.06],
      line: L3('Il treno ha detto che la ruggine viene dalle grotte del sud.', 'Der Zug hat gesagt, dass der Rost aus den Höhlen im Süden kommt.', 'El tren ha dicho que el óxido viene de las cuevas del sur.'),
      card: { k: L3('CAPITOLO V', 'KAPITEL V', 'CAPÍTULO V'), t: L3('LE GROTTE ANTICHE', 'DIE URALTEN HÖHLEN', 'LAS CUEVAS ANTIGUAS') } },
    { d: 3.6, paint: 'under', p: { kind: 'cave', bones: true }, who: 'guze', cam: [-20, 0, 1.04, 20, 0, 1.08], sfx: 'radio',
      line: L3('Allora sbrigati! Tra tre giorni la ruggine avrà rotto il cavo, e resteremo di nuovo senza corrente.', 'Dann beeil dich! In drei Tagen ist das Kabel durchgerostet, und dann haben wir wieder keinen Strom.', '¡Entonces date prisa! Dentro de tres días el óxido habrá roto el cable y nos quedaremos otra vez sin luz.') },
    { d: 3.6, paint: 'under', p: { kind: 'sea' }, who: 'guze', cam: [20, 0, 1, -20, 0, 1.06], sfx: 'radio',
      line: L3('Comincia dalla grotta di Għar Dalam. Lì c\'è un piccolo museo, puoi chiedere informazioni.', 'Fang am besten in der Höhle von Għar Dalam an. Dort gibt es ein kleines Museum, da kannst du nachfragen.', 'Empieza por la cueva de Għar Dalam. Allí hay un pequeño museo donde puedes preguntar.') },
    { d: 3.4, paint: 'nonna', who: 'rider', cam: [0, 0, 1, 10, -6, 1.08],
      line: L3('Un museo dentro una grotta? Questo lo voglio proprio vedere!', 'Ein Museum in einer Höhle? Na, das will ich sehen!', '¿Un museo dentro de una cueva? ¡Eso lo quiero ver!') },
    { d: 3.4, paint: 'nonna', who: 'guze', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Poi prosegui per la Grotta Azzurra. Lì l\'acqua è di un blu incredibile, devi vederla!', 'Danach fährst du durch die Blaue Grotte weiter. Dort leuchtet das Wasser ganz blau, das musst du sehen!', 'Después sigue por la Gruta Azul. Allí el agua es de un azul increíble, ¡tienes que verla!') },
    { d: 3.4, paint: 'nonna', who: 'nonna', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Nelle grotte fa freddo, tesoro, quindi mettiti la sciarpa: è nella tua borsa.', 'In den Höhlen ist es kalt, Schatz, also zieh bitte den Schal an, den ich dir eingepackt habe.', 'En las cuevas hace frío, cariño, así que ponte la bufanda que te he metido en la bolsa.') }
  ]);
  scene('ch6', 'chapter', L3('Capitolo VI: L\'Ipogeo', 'Kapitel VI: Das Hypogäum', 'Capítulo VI: El hipogeo'), [
    { d: 3.6, paint: 'map', p: { ch: 5 }, who: 'rider', cam: [0, 0, 1, 0, 0, 1.06],
      line: L3('L\'elefante dice che la ruggine viene da un tempio sotto Paola. Lo conoscete?', 'Der Elefant sagt, der Rost kommt aus einem Tempel unter Paola. Kennt ihr den?', 'El elefante dice que el óxido viene de un templo debajo de Paola. ¿Lo conocéis?'),
      card: { k: L3('CAPITOLO VI', 'KAPITEL VI', 'CAPÍTULO VI'), t: L3('L\'IPOGEO', 'DAS HYPOGÄUM', 'EL HIPOGEO') } },
    { d: 3.6, paint: 'under', p: { kind: 'hypo', spirals: true }, who: 'guze', cam: [-20, 0, 1.04, 20, 0, 1.08], sfx: 'radio',
      line: L3('Certo, è l\'Ipogeo! L\'hanno scavato nella roccia cinquemila anni fa.', 'Na klar, das ist das Hypogäum! Das haben Menschen vor fünftausend Jahren tief in den Felsen gegraben.', '¡Claro, es el Hipogeo! Lo excavaron en la roca hace cinco mil años.') },
    { d: 3.8, paint: 'boss', p: { type: 'boss_regina', mode: 'pose', sil: true, noHero: true }, who: 'rider', cam: [0, 20, 1.1, 0, 0, 1],
      line: L3('Così in profondità? Laggiù sarà buio pesto!', 'So tief unter der Erde? Da ist es bestimmt stockdunkel!', '¿Tan hondo bajo tierra? ¡Allí abajo estará oscurísimo!') },
    { d: 3.4, paint: 'workshop', who: 'nonna', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Allora lì vive di sicuro anche la Regina della Ruggine, quella di cui parlava la Strega. Fai attenzione, tesoro!', 'Dann wohnt dort bestimmt auch die Rostkönigin, von der die Sturmhexe erzählt hat. Pass gut auf dich auf, Schatz!', 'Entonces seguro que allí vive también la Reina del Óxido, de la que hablaba la Bruja. ¡Ten mucho cuidado, cariño!') },
    { d: 3.4, paint: 'workshop', who: 'rider', cam: [0, 0, 1, 10, -6, 1.08],
      line: L3('Allora devo scendere da lei, se no il cavo tra poco si rompe.', 'Dann muss ich also zu ihr hinunter, sonst ist das Kabel bald kaputt.', 'Entonces tengo que bajar a verla; si no, el cable se romperá pronto.') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Sì, ma non oggi! Vai a Tarxien e riposati, domani mattina scendi.', 'Ja, aber nicht mehr heute! Fahr nach Tarxien und ruh dich aus, morgen früh gehst du dann hinunter.', '¡Sí, pero hoy ya no! Ve a Tarxien y descansa, mañana por la mañana bajas.') }
  ]);
  scene('finale2', 'ending', L3('Finale: Malta respira', 'Finale: Malta atmet', 'Final: Malta respira'), [
    { d: 3.6, paint: 'under', p: { kind: 'lake', heal: true }, who: 'rider', cam: [0, 0, 1.06, 0, 0, 1],
      line: L3('Ġużè, la Regina sta sprofondando nel lago!', 'Ġużè, die Königin versinkt im See!', '¡Ġużè, la Reina se está hundiendo en el lago!') },
    { d: 3.6, paint: 'under', p: { kind: 'lake', heal: true, dust: true }, who: 'guze', cam: [0, 10, 1, 0, -10, 1.06], sfx: 'radio',
      line: L3('Quassù ce ne siamo accorti: la luce non trema più!', 'Wir merken es hier oben schon, denn das Licht flackert nicht mehr!', '¡Aquí arriba ya lo notamos: la luz ha dejado de parpadear!') },
    { d: 3.6, paint: 'under', p: { kind: 'hypo', spirals: true, bike: true, calm: true }, who: 'rider', cam: [-20, 0, 1.04, 20, 0, 1],
      line: L3('E la ruggine non cresce più. Adesso è soltanto polvere.', 'Der Rost wächst auch nicht mehr. Das ist jetzt alles nur noch Staub.', 'El óxido tampoco crece ya. Ahora es solo polvo.') },
    { d: 3.6, paint: 'sea_dawn', who: 'guze', cam: [-30, 0, 1, 30, 0, 1.04], sfx: 'radio',
      line: L3('Fantastico, allora il cavo è salvo! Torna su, qui sta sorgendo il sole.', 'Fantastisch, dann ist das Kabel gerettet! Komm schnell wieder hoch, hier geht gerade die Sonne auf.', '¡Fantástico, entonces el cable está a salvo! Sube, que aquí está saliendo el sol.') },
    { d: 3.6, paint: 'cafe_ext', p: { evening: true, people: true, bike: true }, who: 'rider', cam: [0, 20, 1.08, 0, 0, 1],
      line: L3('Che bello, finalmente la luce del giorno!', 'Ist das schön, endlich wieder Tageslicht!', '¡Qué bien, por fin la luz del día!') },
    { d: 4.4, paint: 'fireworks', who: 'rider', cam: [0, 0, 1, 0, -10, 1.05],
      line: L3('Al Nativos tutti vogliono sapere com\'era là sotto. Sto raccontando da due ore!', 'Im Nativos wollen alle wissen, wie es da unten war. Ich erzähle schon seit zwei Stunden!', 'En el Nativos todos quieren saber cómo era aquello. ¡Llevo dos horas contándolo!') },
    { d: 4.4, paint: 'fireworks', who: 'nonna', cam: [0, 0, 1, 0, -10, 1.05], sfx: 'radio',
      line: L3('Allora fai una pausa, tesoro. È pronto in tavola, e c\'è il tuo stuffat preferito!', 'Dann mach mal eine Pause, mein Schatz. Das Essen ist fertig, und es gibt deinen Lieblingseintopf!', 'Pues haz una pausa, cariño. La comida está lista, ¡y he hecho tu estofado favorito!'),
      card: { t: L3('FINE · MONDO 2', 'ENDE · WELT 2', 'FIN · MUNDO 2'), s: L3('Grazie per aver guidato al buio!', 'Danke, dass du im Dunkeln gefahren bist!', '¡Gracias por conducir a oscuras!'), big: true } }
  ]);

  // =================================================================== v13 WORLD 3: MALTA NEL CIELO
  // The Ruggine Madre's core erupts and throws the rider up through the island, above the clouds: L'Arca della Ruggine,
  // a flying rust fortress, has been lifting chunks of Malta into the sky. The Corsairs' real masters live up there.
  scene('eruzione', 'chapter', L3('L\'Eruzione', 'Der Ausbruch', 'La erupción'), [
    { d: 3.2, paint: 'eruption', p: { phase: 'core' }, who: 'rider', cam: [0, 10, 1, 0, 0, 1.08],
      line: L3('Lo sentite anche voi? Nel lago batte ancora qualcosa, sembra quasi un cuore.', 'Hört ihr das auch? Unten im See schlägt noch etwas, fast wie ein Herz.', '¿Lo oís vosotros también? En el lago todavía late algo, casi como un corazón.') },
    { d: 3.0, paint: 'eruption', p: { phase: 'split' }, who: 'rider', cam: [0, 0, 1.08, 0, -20, 1],
      line: L3('Attenzione, esplode tutto!', 'Achtung, es explodiert!', '¡Cuidado, va a explotar!') },
    { d: 3.2, paint: 'eruption', p: { phase: 'launch' }, who: 'rider', cam: [0, 20, 1.12, 0, -10, 1],
      line: L3('Aiuto, sto volando! Sono già sopra le nuvole!', 'Hilfe, ich fliege! Ich bin schon über den Wolken!', '¡Socorro, estoy volando! ¡Ya estoy por encima de las nubes!') },
    { d: 3.4, paint: 'sky', p: { kind: 'isole', fly: true, isles: 3 }, who: 'rider', cam: [-30, 0, 1.04, 30, 0, 1],
      line: L3('Ġużè, non ci crederai mai: quassù galleggiano pezzi interi di Malta!', 'Ġużè, das glaubst du mir nie: Hier oben schweben ganze Stücke von Malta!', 'Ġużè, no te lo vas a creer: ¡aquí arriba flotan trozos enteros de Malta!') },
    { d: 3.8, paint: 'sky', p: { kind: 'arca', arca: 1, reveal: true, chains: true, isles: 2 }, who: 'guze', cam: [0, 40, 1.2, 0, 0, 1], sfx: 'radio',
      line: L3('Vedi anche una nave enorme? Dev\'essere l\'Arca, ne parlavano sempre i Corsari.', 'Siehst du auch ein riesiges Schiff? Das muss die Arche sein, von der die Korsaren immer erzählt haben.', '¿Ves también un barco enorme? Tiene que ser el Arca, los corsarios siempre hablaban de ella.') },
    { d: 3.6, paint: 'sky', p: { kind: 'arca', arca: 0.75, chains: true, lift: true, isles: 3 }, who: 'rider', cam: [30, 0, 1, -30, 10, 1.06],
      line: L3('Sì, e sta tirando su l\'isola con le catene!', 'Ja, und sie zieht die Insel mit Ketten nach oben!', '¡Sí, y está subiendo la isla con cadenas!') },
    { d: 3.6, paint: 'workshop', who: 'guze', cam: [0, 0, 1, -10, -6, 1.08], sfx: 'radio',
      line: L3('È l\'Ammiraglio! L\'Arca è sua, e adesso vuole tenersi Malta tutta per sé.', 'Das ist der Admiral! Ihm gehört die Arche, und jetzt will er Malta ganz für sich allein haben.', '¡Es el Almirante! El Arca es suya, y ahora quiere quedarse con Malta para él solo.') },
    { d: 4.0, paint: 'sky', p: { kind: 'isole', arca: 0.35, fly: true, isles: 3, chains: true }, who: 'nonna', cam: [0, 0, 1, 0, -10, 1.06], sfx: 'radio',
      line: L3('Allora riportaci giù l\'isola, tesoro. Qualcosa da mangiare ce l\'hai nella borsa.', 'Dann hol uns die Insel bitte wieder herunter, Schatz. Etwas zu essen hast du ja in der Tasche.', 'Pues bájanos la isla otra vez, cariño. Algo de comer llevas en la bolsa.'),
      card: { k: L3('MONDO 3', 'WELT 3', 'MUNDO 3'), t: L3('MALTA NEL CIELO', 'MALTA IM HIMMEL', 'MALTA EN EL CIELO'), s: L3('Non guardare giù.', 'Schau nicht nach unten.', 'No mires abajo.'), big: true } }
  ]);
  scene('ch7', 'chapter', L3('Capitolo VII: Le Isole Volanti', 'Kapitel VII: Die schwebenden Inseln', 'Capítulo VII: Las Islas Voladoras'), [
    { d: 3.6, paint: 'map', p: { ch: 6 }, who: 'guze', cam: [0, 0, 1, 0, 0, 1.06], sfx: 'radio',
      line: L3('Dove sei adesso? Sulla mia cartina non ti trovo.', 'Wo bist du gerade? Ich finde dich nicht auf meiner Karte.', '¿Dónde estás ahora? No te encuentro en mi mapa.'),
      card: { k: L3('CAPITOLO VII', 'KAPITEL VII', 'CAPÍTULO VII'), t: L3('LE ISOLE VOLANTI', 'DIE SCHWEBENDEN INSELN', 'LAS ISLAS VOLADORAS') } },
    { d: 3.6, paint: 'sky', p: { kind: 'isole', arca: 0.2, chains: true, isles: 2, arch: true, gy: 600, bike: true }, who: 'rider', cam: [-30, 0, 1.04, 30, 0, 1.04],
      line: L3('Ci credo, sono sopra le nuvole! Valletta e Mdina galleggiano qui su delle piccole isole.', 'Kein Wunder, ich bin über den Wolken! Valletta und Mdina schweben hier auf kleinen Inseln.', '¡Normal, estoy por encima de las nubes! La Valeta y Mdina flotan aquí en islas pequeñas.') },
    { d: 3.4, paint: 'boss', p: { type: 'boss_gabbiere', mode: 'pose', sil: true, noHero: true }, who: 'guze', cam: [0, 20, 1.1, 0, 0, 1], sfx: 'radio',
      line: L3('Ma riesci a passare da un\'isola all\'altra?', 'Kommst du denn irgendwie von einer Insel zur nächsten?', '¿Y puedes pasar de una isla a otra?') },
    { d: 3.4, paint: 'workshop', who: 'rider', cam: [0, 0, 1, -10, -6, 1.08],
      line: L3('Sì, ci sono dei ponti di catene. Però lassù c\'è uno con un cannocchiale che mi osserva!', 'Ja, über Brücken aus Ketten. Aber da oben steht einer mit einem Fernrohr und beobachtet mich!', 'Sí, hay puentes de cadenas. ¡Pero allí arriba hay uno con un catalejo que me está mirando!') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1, -10, -6, 1.08], sfx: 'radio',
      line: L3('Sarà il Gabbiere dell\'Ammiraglio. Fai attenzione, e non frenare mai sui ponti!', 'Das ist bestimmt der Ausguck vom Admiral. Pass auf, und brems bloß nicht auf den Brücken!', 'Será el Vigía del Almirante. ¡Ten cuidado y no frenes nunca en los puentes!') },
    { d: 3.4, paint: 'workshop', who: 'rider', cam: [0, 0, 1, -10, -6, 1.08],
      line: L3('Guarda, panni stesi! Allora quassù ci vive ancora qualcuno.', 'Da vorne hängt ja Wäsche! Dann wohnen hier oben also noch Leute.', '¡Mira, ropa tendida! Entonces aquí arriba todavía vive gente.') }
  ]);
  scene('ch8', 'chapter', L3('Capitolo VIII: La Tempesta', 'Kapitel VIII: Der Sturm', 'Capítulo VIII: La Tormenta'), [
    { d: 3.6, paint: 'map', p: { ch: 7 }, who: 'rider', cam: [0, 0, 1, 0, 0, 1.06],
      line: L3('Il Gabbiere mi lascia passare! Adesso posso andare verso l\'Arca?', 'Der Ausguck lässt mich durch! Kann ich jetzt zur Arche fahren?', '¡El Vigía me deja pasar! ¿Ya puedo ir hacia el Arca?'),
      card: { k: L3('CAPITOLO VIII', 'KAPITEL VIII', 'CAPÍTULO VIII'), t: L3('LA TEMPESTA', 'DER STURM', 'LA TORMENTA') } },
    { d: 3.6, paint: 'sky', p: { kind: 'storm', arca: 0.55, isles: 2 }, who: 'guze', cam: [30, 0, 1, -30, 0, 1.06], sfx: 'radio',
      line: L3('Aspetta! Con questo cielo così limpido, da lassù ti vedono subito.', 'Warte noch! Von da oben sehen sie dich sofort, wenn der Himmel so klar ist.', '¡Espera! Con el cielo tan despejado, desde ahí arriba te ven enseguida.') },
    { d: 3.4, paint: 'boss', p: { type: 'boss_gladiatori', mode: 'pose', sil: true, noHero: true }, who: 'nonna', cam: [0, -20, 1.1, 0, -10, 1], sfx: 'radio',
      line: L3('A sud sta arrivando un grosso temporale, tesoro. In mezzo alle nuvole non ti vedrà nessuno!', 'Im Süden zieht gerade ein großes Gewitter auf, Schatz. Zwischen den Wolken sieht dich bestimmt niemand!', 'Por el sur se acerca una gran tormenta, cariño. ¡Entre las nubes seguro que no te ve nadie!') },
    { d: 3.6, paint: 'nonna', who: 'rider', cam: [0, 0, 1, 10, -6, 1.08],
      line: L3('In mezzo a un temporale? Va bene, vorrà dire che mi bagnerò!', 'Mitten durch ein Gewitter? Na gut, dann werde ich eben nass!', '¿Por en medio de una tormenta? Bueno, ¡pues me mojaré!') },
    { d: 3.6, paint: 'nonna', who: 'rider', cam: [0, 0, 1, 10, -6, 1.08],
      line: L3('Ġużè, ma cosa sono quei tre aerei lassù?', 'Ġużè, was sind denn das für drei Flugzeuge da oben?', 'Ġużè, ¿qué son esos tres aviones de ahí arriba?') },
    { d: 3.6, paint: 'nonna', who: 'guze', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('In guerra difendevano Malta. Adesso devono fare la guardia all\'Arca, quindi stai lontano!', 'Die haben im Krieg Malta beschützt. Jetzt müssen sie die Arche bewachen, also komm ihnen nicht zu nah!', 'En la guerra defendían Malta. Ahora tienen que vigilar el Arca, ¡así que no te acerques mucho!') },
    { d: 3.6, paint: 'nonna', who: 'nonna', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Mettiti la giacca, tesoro, mi raccomando! Se no domani hai il raffreddore.', 'Zieh dir bitte eine Jacke an, Schatz! Sonst bist du morgen erkältet.', '¡Ponte una chaqueta, cariño, por favor! Si no, mañana estarás resfriado.') }
  ]);
  scene('ch9', 'chapter', L3('Capitolo IX: L\'Arca della Ruggine', 'Kapitel IX: Die Rost-Arche', 'Capítulo IX: El Arca del Óxido'), [
    { d: 3.6, paint: 'map', p: { ch: 8 }, who: 'rider', cam: [0, 0, 1, 0, 0, 1.06],
      line: L3('I tre aerei mi hanno lasciato passare, e le nuvole non ci sono più!', 'Die drei Flugzeuge haben mich durchgelassen, und die Wolken sind weg!', '¡Los tres aviones me han dejado pasar, y ya no hay nubes!'),
      card: { k: L3('CAPITOLO IX', 'KAPITEL IX', 'CAPÍTULO IX'), t: L3('L\'ARCA DELLA RUGGINE', 'DIE ROST-ARCHE', 'EL ARCA DEL ÓXIDO') } },
    { d: 3.6, paint: 'sky', p: { kind: 'arca', gy: 590, deck: true, core: true, bike: true }, who: 'guze', cam: [-30, 0, 1.04, 30, 0, 1.04], sfx: 'radio',
      line: L3('Benissimo! Riesci già a vedere l\'Arca?', 'Sehr gut! Kannst du die Arche schon sehen?', '¡Muy bien! ¿Ya puedes ver el Arca?') },
    { d: 3.6, paint: 'boss', p: { type: 'boss_ammiraglio', mode: 'pose', sil: true, noHero: true }, who: 'rider', cam: [0, 20, 1.1, 0, 0, 1],
      line: L3('Sì, è grande come una città! Ma come faccio a fermarla?', 'Ja, sie ist so groß wie eine ganze Stadt! Wie soll ich die denn aufhalten?', '¡Sí, es tan grande como una ciudad! ¿Y cómo la paro?') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Nel centro c\'è un motore enorme. Se lo spegni, Malta torna giù.', 'Ganz innen ist ein riesiger Motor. Wenn du den ausschaltest, kommt Malta wieder herunter.', 'En el centro hay un motor enorme. Si lo apagas, Malta vuelve a bajar.') },
    { d: 3.4, paint: 'workshop', who: 'rider', cam: [0, 0, 1, 10, -6, 1.08],
      line: L3('Lassù c\'è un uomo in divisa. È l\'Ammiraglio?', 'Da oben steht ein Mann in Uniform. Ist das der Admiral?', 'Ahí arriba hay un hombre de uniforme. ¿Es el Almirante?') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Sì, è lui! Prima sali sul ponte e parlaci, magari ti ascolta.', 'Ja, das ist er! Geh erst mal an Deck und rede mit ihm, vielleicht hört er ja auf dich.', '¡Sí, es él! Primero sube a cubierta y habla con él, a lo mejor te escucha.') }
  ]);
  // the ending of the whole game
  scene('finale3', 'ending', L3('Finale: Malta torna a casa', 'Finale: Malta kommt nach Hause', 'Final: Malta vuelve a casa'), [
    { d: 3.4, paint: 'sky', p: { kind: 'arca', gy: 590, deck: true, core: true, heart: true }, who: 'rider', cam: [0, 0, 1.08, 0, 0, 1],
      line: L3('Il motore è spento! Tenetevi forte, adesso si scende!', 'Der Motor ist aus! Haltet euch fest, jetzt geht es nach unten!', '¡El motor está apagado! ¡Agarraos fuerte, que bajamos!') },
    { d: 3.6, paint: 'sky', p: { kind: 'dawn', arca: 0.6, isles: 3, descend: true, snap: true, fly: true }, who: 'guze', cam: [0, -20, 1, 0, 20, 1.05], sfx: 'radio',
      line: L3('Ce l\'hai fatta! Scendiamo pianissimo, quasi non si sente.', 'Du hast es geschafft! Wir sinken ganz langsam, man merkt es fast gar nicht.', '¡Lo has conseguido! Bajamos muy despacio, casi ni se nota.') },
    { d: 3.6, paint: 'sky', p: { kind: 'dawn', sea: true, isles: 2, land: true }, who: 'nonna', cam: [-20, 0, 1.06, 20, 0, 1], sfx: 'radio',
      line: L3('Guarda, tesoro, Valletta e Mdina sono tornate proprio al loro posto!', 'Schau mal, Schatz, Valletta und Mdina stehen wieder genau da, wo sie hingehören!', '¡Mira, cariño, La Valeta y Mdina están otra vez justo en su sitio!') },
    { d: 3.6, paint: 'sky', p: { kind: 'dawn', sea: true, settle: true }, who: 'rider', cam: [30, 0, 1, 0, 0, 1.08],
      line: L3('L\'Arca è caduta in mare. Con quella non volerà più nessuno.', 'Die Arche ist ins Meer gefallen. Mit der fliegt niemand mehr.', 'El Arca ha caído al mar. Con ese barco ya no volará nadie.') },
    { d: 3.4, paint: 'workshop', who: 'guze', cam: [0, 0, 1, -10, -6, 1.08], sfx: 'radio',
      line: L3('La tua bici è messa proprio male! Dai, domani la ripariamo insieme.', 'Dein Rad sieht ja schlimm aus! Komm, das reparieren wir morgen zusammen.', '¡Tu bici está hecha polvo! Venga, mañana la arreglamos juntos.') },
    { d: 3.6, paint: 'cafe_ext', p: { evening: true, people: true, bike: true }, who: 'rider', cam: [0, 20, 1.08, 0, 0, 1],
      line: L3('Sapete che cos\'altro succede domani? Arriva la nave di Mila!', 'Wisst ihr, was morgen noch passiert? Milas Schiff kommt an!', '¿Sabéis qué más pasa mañana? ¡Llega el barco de Mila!') },
    { d: 3.6, paint: 'nonna', who: 'nonna', cam: [0, 0, 1, 10, -6, 1.08], sfx: 'radio',
      line: L3('Certo che lo so, ho già cucinato anche per lei! Adesso però mangia qualcosa tu.', 'Natürlich weiß ich das, ich habe schon für sie mitgekocht! Jetzt iss aber erst mal selbst etwas.', '¡Claro que lo sé, ya he cocinado también para ella! Pero ahora come algo tú.') },
    { d: 4.6, paint: 'fireworks', who: 'rider', cam: [0, 0, 1, 0, -10, 1.05],
      line: L3('Che bello, finalmente il cielo è di nuovo libero!', 'Ist das schön, endlich ist der Himmel wieder frei!', '¡Qué bonito, por fin el cielo vuelve a estar libre!'),
      card: { k: L3('MONDO 3 · FINALE', 'WELT 3 · FINALE', 'MUNDO 3 · FINAL'), t: L3('IL CIELO È LIBERO', 'DER HIMMEL IST FREI', 'EL CIELO ES LIBRE'), s: L3('Malta è salva: sopra, sotto e in cielo.', 'Malta ist gerettet: oben, unten und im Himmel.', 'Malta está a salvo: arriba, abajo y en el cielo.'), big: true } }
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
  // world-4 scenes: the same, until RB.levels.world4 exists
  var W4_SCENES = { frattura: 1, ch10: 1, ch11: 1, ch12: 1, boss_basilisco_intro: 1, boss_basilisco_defeat: 1, boss_nonna3000_intro: 1, boss_nonna3000_defeat: 1,
    boss_orologiaio_intro: 1, boss_orologiaio_defeat: 1, finale4: 1 };
  function w4On() { var w = RB.levels && RB.levels.world4; return !!(w && w.length > 0); }
  function worldOn(id) { var x = EXT[id], w = W4_SCENES[id] || (x && x.world === 4) ? 4 : (W3_SCENES[id] || (x && x.world === 3) ? 3 : 1); return w === 4 ? w4On() : (w === 3 ? w3On() : true); }
  function sceneOpen(id) { return !!SCENES[id] && worldOn(id); }

  var CH_FIRST = {};               // first level id of every chapter → chapter scene (world 1: ch1–3, world 2: ch4–6, world 3: ch7–9, world 4: ch10–12)
  function chapterFirsts() {
    var lv = RB.levels || {}, sets = [lv.chapters, lv.chapters2, lv.chapters3, lv.chapters4];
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

  // ---- world 4 bosses (wind-up giants)
  function bigKey(c, x, y, s, a, col) {
    var k = Math.cos(a); if (Math.abs(k) < 0.08) k = 0.08;
    c.save(); c.translate(x, y); block(c, -0.22 * s, 0, 0.44 * s, 2.0 * s, shade(col, -0.35)); c.scale(k, 1);
    [-1, 1].forEach(function (q) { c.strokeStyle = shade(col, -0.35); c.lineWidth = 0.62 * s; c.beginPath(); c.arc(q * 1.15 * s, -0.7 * s, 0.85 * s, 0, TAU); c.stroke(); c.strokeStyle = col; c.lineWidth = 0.44 * s; c.beginPath(); c.arc(q * 1.15 * s, -0.7 * s, 0.85 * s, 0, TAU); c.stroke(); c.strokeStyle = shade(col, 0.45); c.lineWidth = 0.08 * s; c.beginPath(); c.arc(q * 1.15 * s, -0.7 * s, 0.98 * s, PI * 1.1, PI * 1.7); c.stroke(); });
    block(c, -0.4 * s, -1.2 * s, 0.8 * s, 1.3 * s, col); c.restore();
  }
  function cog(c, x, y, r, n, a, col) {
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath();
    for (var i = 0; i < n; i++) { var p = i / n * TAU, q = TAU / n; c.lineTo(Math.cos(p) * r, Math.sin(p) * r); c.lineTo(Math.cos(p + q * 0.2) * r * 1.18, Math.sin(p + q * 0.2) * r * 1.18); c.lineTo(Math.cos(p + q * 0.5) * r * 1.18, Math.sin(p + q * 0.5) * r * 1.18); c.lineTo(Math.cos(p + q * 0.7) * r, Math.sin(p + q * 0.7) * r); }
    c.closePath(); c.fill(); c.strokeStyle = shade(col, 0.3); c.lineWidth = r * 0.07; c.beginPath(); c.arc(0, 0, r * 0.82, 0, TAU); c.stroke(); disc(c, 0, 0, r * 0.62, shade(col, -0.45));
    for (i = 0; i < 5; i++) line(c, 0, 0, Math.cos(i / 5 * TAU) * r * 0.8, Math.sin(i / 5 * TAU) * r * 0.8, col, r * 0.18); disc(c, 0, 0, r * 0.24, shade(col, 0.25)); disc(c, 0, 0, r * 0.1, shade(col, -0.5)); c.restore();
  }
  // Il Basilisco d'Assedio: a siege cannon that became a dragon: bronze barrel for a neck, riveted scales, a tail of shells, a huge key in its back
  BOSS_DRAW.boss_basilisco = function (c, x, y, s, t, down) {
    var br = '#9a6a34', dk = '#5a3a20', rs = '#8a4424', i, a;
    c.save(); c.translate(x, y); if (down) c.rotate(0.05);
    // tail of cannon rings, a spike ball at the end
    for (i = 9; i >= 0; i--) { var tx = (4.6 + i * 0.82) * s, ty = (-3.4 + (down ? i * 0.28 : -i * 0.12 - Math.sin(t * 1.8 - i * 0.45) * 0.1 * i)) * s, tr = (1.25 - i * 0.09) * s; disc(c, tx, ty, tr, i % 2 ? dk : br); disc(c, tx - tr * 0.2, ty - tr * 0.3, tr * 0.55, shade(i % 2 ? dk : br, 0.18)); poly(c, [tx - tr * 0.4, ty - tr * 0.8, tx + tr * 0.4, ty - tr * 0.8, tx + tr * 0.2, ty - tr * 1.7], rs); if (i === 9) for (a = 0; a < 8; a++) poly(c, [tx + Math.cos(a * PI / 4) * tr, ty + Math.sin(a * PI / 4) * tr, tx + Math.cos(a * PI / 4 + 0.5) * tr, ty + Math.sin(a * PI / 4 + 0.5) * tr, tx + Math.cos(a * PI / 4 + 0.25) * tr * 2.4, ty + Math.sin(a * PI / 4 + 0.25) * tr * 2.4], '#c8b89a'); }
    // the key
    bigKey(c, 1.9 * s, -8.4 * s, s * 1.25, down ? 0.5 : t * 1.7, '#d8a83c');
    // gun carriage and body
    c.fillStyle = grad(c, -6.4 * s, -1.2 * s, [[0, shade(br, 0.22)], [0.5, br], [1, shade(dk, -0.3)]]); c.beginPath(); c.moveTo(-3.4 * s, -1.6 * s); c.bezierCurveTo(-4.2 * s, -4.4 * s, -2.4 * s, -6.6 * s, 1.0 * s, -6.7 * s); c.bezierCurveTo(4.4 * s, -6.6 * s, 5.8 * s, -4.4 * s, 5.4 * s, -1.8 * s); c.closePath(); c.fill();
    for (var r = 0; r < 4; r++) for (i = 0; i < 8 - r; i++) { var sx = (-2.7 + i * 1.0 + r * 0.5) * s, sy = (-2.6 - r * 0.98) * s; c.fillStyle = (i + r) % 3 ? shade(rs, -0.12 + 0.06 * r) : shade(br, 0.05); c.beginPath(); c.arc(sx, sy, 0.62 * s, 0, PI); c.lineTo(sx, sy - 0.5 * s); c.fill(); disc(c, sx, sy + 0.2 * s, 0.09 * s, '#e0b060'); }
    for (i = 0; i < 6; i++) poly(c, [(-1.8 + i * 1.15) * s, (-6.35 - Math.sin(i / 5 * PI) * 0.35) * s, (-0.9 + i * 1.15) * s, (-6.35 - Math.sin(i / 5 * PI) * 0.35) * s, (-0.9 + i * 1.15) * s, (-7.8 - Math.sin(i / 5 * PI) * 0.7) * s], i % 2 ? rs : dk);
    block(c, -4.4 * s, -2.1 * s, 10.2 * s, 0.75 * s, '#4a2c18');
    [-3.1, 0.2, 3.6].forEach(function (k, n) { var R0 = (n === 1 ? 1.75 : 1.5) * s; wheel(c, k * s, -R0, R0, down ? 0.4 : -t * 1.2, '#2a1a10', '#8a5a30'); for (var j = 0; j < 8; j++) disc(c, k * s + Math.cos(j * PI / 4 - (down ? 0 : t * 1.2)) * R0 * 0.9, -R0 + Math.sin(j * PI / 4 - (down ? 0 : t * 1.2)) * R0 * 0.9, 0.12 * s, '#c89a5a'); });
    // furnace window with embers and turning cogs
    glow(c, 2.6 * s, -4.0 * s, 2.4 * s, '#ff7a2a', down ? 0.15 : 0.5); disc(c, 2.6 * s, -4.0 * s, 1.15 * s, '#1a0c08'); cog(c, 2.35 * s, -4.1 * s, 0.6 * s, 10, down ? 0 : t * 2, down ? '#6a4a2a' : '#ffb04a'); cog(c, 3.15 * s, -3.6 * s, 0.38 * s, 8, down ? 0 : -t * 3, down ? '#5a3a20' : '#e07a2a'); c.strokeStyle = shade(br, 0.3); c.lineWidth = 0.2 * s; c.beginPath(); c.arc(2.6 * s, -4.0 * s, 1.2 * s, 0, TAU); c.stroke();
    // neck = barrel, head with jaws
    c.save(); c.translate(-2.4 * s, -5.0 * s); c.rotate(down ? -0.42 : 0.2 + Math.sin(t * 1.3) * 0.05);
    c.fillStyle = grad(c, -1.3 * s, 1.3 * s, [[0, shade(br, 0.35)], [0.45, br], [1, shade(dk, -0.35)]]); c.beginPath(); c.moveTo(0.8 * s, -1.35 * s); c.lineTo(-5.0 * s, -0.95 * s); c.lineTo(-5.0 * s, 0.95 * s); c.lineTo(0.8 * s, 1.35 * s); c.fill();
    for (i = 0; i < 5; i++) block(c, (-4.7 + i * 1.2) * s, (-1.18 - i * 0.05) * s, 0.34 * s, (2.36 + i * 0.1) * s, i % 2 ? '#c08a44' : dk);
    for (i = 0; i < 5; i++) poly(c, [(-3.9 + i * 1.05) * s, -1.1 * s, (-3.2 + i * 1.05) * s, -1.1 * s, (-3.1 + i * 1.05) * s, -2.1 * s], rs);
    var jaw = down ? 0.12 : 0.22 + 0.16 * Math.max(0, Math.sin(t * 2.4)); c.translate(-5.0 * s, 0);
    glow(c, -0.8 * s, 0.1 * s, 2.6 * s, '#ff6a20', down ? 0 : 0.6); disc(c, -0.1 * s, 0.1 * s, 0.85 * s, '#160806'); if (!down) disc(c, -0.1 * s, 0.1 * s, 0.5 * s, '#ff9a3a');
    c.save(); c.rotate(jaw); poly(c, [0.6 * s, -0.7 * s, -1.6 * s, -1.0 * s, -3.0 * s, -0.55 * s, -3.0 * s, -0.2 * s, 0.4 * s, -0.1 * s], br); poly(c, [0.6 * s, -0.7 * s, -1.6 * s, -1.0 * s, -1.1 * s, -1.9 * s, 0.9 * s, -1.3 * s], shade(br, 0.16)); for (i = 0; i < 6; i++) poly(c, [(-2.9 + i * 0.5) * s, -0.24 * s, (-2.5 + i * 0.5) * s, -0.22 * s, (-2.7 + i * 0.5) * s, 0.32 * s], '#e8dcc0');
    poly(c, [0.2 * s, -1.5 * s, 1.2 * s, -1.2 * s, 2.2 * s, -2.9 * s], '#c8b89a'); poly(c, [-0.6 * s, -1.75 * s, 0.2 * s, -1.5 * s, 0.9 * s, -3.0 * s], '#d8ccb0'); disc(c, -0.9 * s, -1.15 * s, 0.36 * s, '#160806'); disc(c, -0.95 * s, -1.15 * s, 0.24 * s, down ? '#5a3a2a' : '#ffd23a'); if (!down) { rect(c, -1.0 * s, -1.36 * s, 0.1 * s, 0.42 * s, '#160806'); glow(c, -0.95 * s, -1.15 * s, 1.1 * s, '#ffb02a', 0.7); } c.restore();
    c.save(); c.rotate(-jaw * 0.9); poly(c, [0.6 * s, 0.9 * s, -2.6 * s, 0.75 * s, -2.7 * s, 0.4 * s, 0.4 * s, 0.25 * s], dk); for (i = 0; i < 5; i++) poly(c, [(-2.5 + i * 0.5) * s, 0.46 * s, (-2.1 + i * 0.5) * s, 0.42 * s, (-2.3 + i * 0.5) * s, -0.02 * s], '#e8dcc0'); c.restore();
    c.restore();
    if (!down) for (i = 0; i < 4; i++) { var u = (t * 0.6 + i / 4) % 1; disc(c, (4.2 + u * 1.4) * s, (-6.4 - u * 3.2) * s, (0.25 + u * 0.7) * s, 'rgba(80,64,52,' + (0.45 * (1 - u)).toFixed(3) + ')'); }
    c.restore();
  };
  // Nonna 3000: a kitchen tower with glasses. Stainless steel, a pressure-cooker belly, a satellite bun, four arms full of cutlery
  BOSS_DRAW.boss_nonna3000 = function (c, x, y, s, t, down) {
    var st = '#a8b8bc', dk = '#4a5c64', wh = '#e4eef0', pk = '#ff4a84', cy = down ? '#ffb04a' : '#4af0e0', i, bob = down ? 0 : Math.sin(t * 1.6) * 0.14 * s;
    c.save(); c.translate(x, y); if (down) c.rotate(-0.04);
    glow(c, 0, -0.6 * s, 5 * s, cy, 0.3);
    // hover skirt = the lower half of a giant dress of steel
    c.fillStyle = grad(c, -6 * s, 0, [[0, shade('#6a4a8a', 0.12)], [0.6, '#4a3266'], [1, '#1c1230']]); c.beginPath(); c.moveTo(-2.6 * s, -6.0 * s); c.bezierCurveTo(-3.4 * s, -3.4 * s, -4.4 * s, -1.4 * s, -4.7 * s, -0.7 * s); c.lineTo(4.7 * s, -0.7 * s); c.bezierCurveTo(4.4 * s, -1.4 * s, 3.4 * s, -3.4 * s, 2.6 * s, -6.0 * s); c.fill();
    for (i = 0; i < 9; i++) { rect(c, (-4.4 + i * 1.02) * s, -0.75 * s, 0.7 * s, 0.22 * s, i % 2 ? cy : pk); } for (i = 0; i < 7; i++) line(c, (-2.2 + i * 0.73) * s, -5.8 * s, (-3.9 + i * 1.3) * s, -0.9 * s, 'rgba(255,255,255,0.08)', 0.08 * s);
    c.translate(0, bob);
    // back arms: whisk and plate stack
    line(c, 2.6 * s, -9.4 * s, 5.2 * s, -11.2 * s, dk, 0.6 * s); line(c, 5.2 * s, -11.2 * s, 5.6 * s, -13.6 * s, st, 0.45 * s); for (i = -2; i <= 2; i++) { c.strokeStyle = wh; c.lineWidth = 0.1 * s; c.beginPath(); c.ellipse(5.65 * s, -14.9 * s, Math.abs(i * 0.36 * Math.cos(down ? 0 : t * 9)) * s + 0.03 * s, 1.4 * s, 0, 0, TAU); c.stroke(); }
    // torso with apron, the glass oven in the belly
    c.fillStyle = (function () { var g = c.createLinearGradient(-3 * s, 0, 3 * s, 0); g.addColorStop(0, shade(st, 0.35)); g.addColorStop(0.35, st); g.addColorStop(1, dk); return g; })(); c.beginPath(); c.moveTo(-3.0 * s, -5.6 * s); c.bezierCurveTo(-3.8 * s, -8.0 * s, -3.0 * s, -10.6 * s, -1.6 * s, -10.8 * s); c.lineTo(1.6 * s, -10.8 * s); c.bezierCurveTo(3.0 * s, -10.6 * s, 3.8 * s, -8.0 * s, 3.0 * s, -5.6 * s); c.closePath(); c.fill();
    poly(c, [-2.1 * s, -9.9 * s, 2.1 * s, -9.9 * s, 2.9 * s, -3.0 * s, -2.9 * s, -3.0 * s], wh); poly(c, [-2.1 * s, -9.9 * s, -0.6 * s, -9.9 * s, -1.0 * s, -3.0 * s, -2.9 * s, -3.0 * s], '#ffffff'); for (i = 0; i < 6; i++) disc(c, (-2.4 + i * 0.96) * s, -3.0 * s, 0.5 * s, wh);
    glow(c, 0, -7.0 * s, 3.0 * s, down ? '#ff9a3a' : '#7affc8', 0.55); disc(c, 0, -7.0 * s, 1.75 * s, dk); disc(c, 0, -7.0 * s, 1.5 * s, '#0c1c20'); c.save(); c.beginPath(); c.arc(0, -7.0 * s, 1.42 * s, 0, TAU); c.clip(); rect(c, -2 * s, (-6.7 + Math.sin(t * 2) * 0.08) * s, 4 * s, 2 * s, down ? '#c8702a' : '#5ae8b0'); for (i = 0; i < 7; i++) { var u = (t * 0.7 + hash(i)) % 1; disc(c, (hash(i * 3) - 0.5) * 2.4 * s, (-5.7 - u * 1.6) * s, 0.16 * s, down ? '#ffd27a' : '#c8ffe8'); } c.restore(); c.strokeStyle = wh; c.lineWidth = 0.16 * s; c.beginPath(); c.arc(0, -7.0 * s, 1.62 * s, 0, TAU); c.stroke();
    for (i = 0; i < 4; i++) disc(c, (-1.2 + i * 0.8) * s, -9.2 * s, 0.2 * s, [pk, cy, '#ffd23a', wh][i]);
    // head: a rounded steel pot, screens for glasses, a bun with an antenna
    block(c, -0.8 * s, -11.5 * s, 1.6 * s, 0.9 * s, dk); disc(c, 0.5 * s, -16.4 * s, 1.5 * s, shade(st, -0.12)); disc(c, 0.2 * s, -16.8 * s, 1.0 * s, shade(st, 0.3)); line(c, 0.6 * s, -17.8 * s, 0.9 * s, -19.4 * s, dk, 0.14 * s); disc(c, 0.9 * s, -19.5 * s, 0.24 * s, pk); glow(c, 0.9 * s, -19.5 * s, 1.3 * s, pk, 0.4 + 0.4 * Math.sin(t * 6));
    c.fillStyle = (function () { var g = c.createLinearGradient(-2.4 * s, 0, 2.4 * s, 0); g.addColorStop(0, wh); g.addColorStop(0.4, st); g.addColorStop(1, dk); return g; })(); c.beginPath(); c.moveTo(-2.2 * s, -11.4 * s); c.bezierCurveTo(-2.7 * s, -13.6 * s, -2.4 * s, -16.2 * s, 0, -16.3 * s); c.bezierCurveTo(2.4 * s, -16.2 * s, 2.7 * s, -13.6 * s, 2.2 * s, -11.4 * s); c.closePath(); c.fill(); rect(c, -2.3 * s, -11.8 * s, 4.6 * s, 0.4 * s, dk);
    [-1.35, 0.75].forEach(function (gx, n) { disc(c, gx * s, -13.9 * s, 1.02 * s, '#141c20'); disc(c, gx * s, -13.9 * s, 0.84 * s, down ? '#ffd890' : cy); if (down) { c.strokeStyle = '#7a3a1a'; c.lineWidth = 0.18 * s; c.beginPath(); c.arc(gx * s, -13.6 * s, 0.42 * s, PI * 1.1, PI * 1.9); c.stroke(); } else { disc(c, (gx - 0.18 + Math.sin(t * 0.9) * 0.15) * s, -13.85 * s, 0.32 * s, '#0a2a2a'); rect(c, (gx - 0.84) * s, (-14.7 + ((t * 0.8 + n * 0.3) % 1) * 1.6) * s, 1.68 * s, 0.06 * s, 'rgba(255,255,255,0.6)'); } }); rect(c, -0.5 * s, -14.0 * s, 0.5 * s, 0.2 * s, '#141c20');
    for (i = 0; i < 9; i++) rect(c, (-1.5 + i * 0.3) * s, (-12.45 - (down ? 0.12 : Math.abs(Math.sin(t * 9 + i * 0.9)) * 0.3)) * s, 0.2 * s, (down ? 0.24 : Math.abs(Math.sin(t * 9 + i * 0.9)) * 0.6 + 0.08) * s, down ? '#ff9a3a' : pk);
    // front arms: the ladle and the powder cannon
    var la = down ? 0.5 : Math.sin(t * 1.4) * 0.25; c.save(); c.translate(-2.8 * s, -9.8 * s); c.rotate(la); disc(c, 0, 0, 0.7 * s, dk); line(c, 0, 0, -2.8 * s, 0.6 * s, st, 0.62 * s); disc(c, -2.8 * s, 0.6 * s, 0.5 * s, dk); line(c, -2.8 * s, 0.6 * s, -4.6 * s, -2.6 * s, wh, 0.28 * s); c.fillStyle = st; c.beginPath(); c.arc(-4.9 * s, -3.0 * s, 1.0 * s, 0, PI); c.fill(); if (down) { disc(c, -4.9 * s, -3.0 * s, 0.7 * s, '#c8702a'); } c.restore();
    if (!down) { c.save(); c.translate(-2.2 * s, -8.2 * s); c.rotate(0.12 + Math.sin(t * 1.1) * 0.06); block(c, -4.2 * s, -0.7 * s, 4.2 * s, 1.4 * s, dk, cy); block(c, -4.9 * s, -0.95 * s, 0.8 * s, 1.9 * s, pk); c.restore(); for (i = 0; i < 8; i++) { u = (t * 0.8 + i / 8) % 1; disc(c, (-7.2 - u * 3.4) * s, (-8.4 + Math.sin(i * 2 + t) * 0.5 * u * 2) * s, (0.2 + u * 0.8) * s, 'rgba(210,255,236,' + (0.5 * (1 - u)).toFixed(3) + ')'); } }
    c.restore();
  };
  // L'Orologiaio del Diavolo: a thin man who has grown into a cathedral clock. The hands are his blades, the pendulum his heart
  BOSS_DRAW.boss_orologiaio = function (c, x, y, s, t, down) {
    var br = '#b08a48', dk = '#4a3420', ink = '#120a10', rd = '#ff3420', i, a, cx = 1.0 * s, cy = -9.6 * s, R0 = 6.4 * s;
    c.save(); c.translate(x, y); if (down) c.rotate(0.07);
    // the arch and columns he is built into
    [-1, 1].forEach(function (k) { var px = cx + k * 6.9 * s; block(c, px - 0.75 * s, -11.0 * s, 1.5 * s, 11.0 * s, dk); block(c, px - 1.05 * s, -1.1 * s, 2.1 * s, 1.1 * s, shade(dk, 0.1)); block(c, px - 1.05 * s, -11.6 * s, 2.1 * s, 0.8 * s, br); poly(c, [px - 0.8 * s, -11.6 * s, px + 0.8 * s, -11.6 * s, px, -15.4 * s], dk); for (i = 0; i < 4; i++) rect(c, px - 0.45 * s + i * 0.28 * s, -10.6 * s, 0.07 * s, 9.2 * s, 'rgba(0,0,0,0.35)'); });
    cog(c, cx - 5.2 * s, -2.6 * s, 1.9 * s, 14, down ? 0.2 : t * 0.7, '#7a5a30'); cog(c, cx + 5.0 * s, -3.0 * s, 2.3 * s, 16, down ? 0.1 : -t * 0.58, '#6a4c2a'); cog(c, cx + 2.6 * s, -1.4 * s, 1.2 * s, 11, down ? 0 : t * 1.1, br); cog(c, cx - 2.4 * s, -1.3 * s, 1.3 * s, 12, down ? 0 : -t, '#8a683a');
    // pendulum
    c.save(); c.translate(cx, cy + 2.0 * s); c.rotate(down ? 0.05 : Math.sin(t * 2.2) * 0.32); line(c, 0, 0, 0, 6.3 * s, br, 0.18 * s); glow(c, 0, 6.5 * s, 2.6 * s, down ? '#ffd890' : rd, 0.55); disc(c, 0, 6.5 * s, 1.0 * s, br); disc(c, 0, 6.5 * s, 0.62 * s, down ? '#ffe6b0' : rd); c.restore();
    // the face
    disc(c, cx, cy, R0 * 1.06, ink); c.fillStyle = (function () { var g = c.createLinearGradient(cx - R0, cy - R0, cx + R0, cy + R0); g.addColorStop(0, shade(br, 0.4)); g.addColorStop(0.5, br); g.addColorStop(1, dk); return g; })(); c.beginPath(); c.arc(cx, cy, R0, 0, TAU); c.fill();
    c.fillStyle = (function () { var g = c.createRadialGradient(cx - R0 * 0.3, cy - R0 * 0.3, R0 * 0.05, cx, cy, R0 * 0.9); g.addColorStop(0, '#fff0cc'); g.addColorStop(0.6, '#dcb878'); g.addColorStop(1, '#5a3c22'); return g; })(); c.beginPath(); c.arc(cx, cy, R0 * 0.88, 0, TAU); c.fill();
    for (i = 0; i < 60; i++) { a = i / 60 * TAU; var k0 = i % 5 ? 0.8 : 0.7; line(c, cx + Math.sin(a) * R0 * 0.85, cy - Math.cos(a) * R0 * 0.85, cx + Math.sin(a) * R0 * k0, cy - Math.cos(a) * R0 * k0, ink, R0 * (i % 5 ? 0.008 : 0.034)); }
    c.fillStyle = ink; c.beginPath(); c.arc(cx, cy, R0 * 0.44, 0, TAU); c.fill(); cog(c, cx, cy, R0 * 0.34, 18, down ? 0 : -t * 0.4, '#7a5a30');
    if (down) { c.strokeStyle = ink; c.lineWidth = 0.14 * s; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 1.4 * s, cy - 2.0 * s); c.lineTo(cx + 1.9 * s, cy - 3.6 * s); c.lineTo(cx + 3.6 * s, cy - 5.0 * s); c.moveTo(cx + 1.4 * s, cy - 2.0 * s); c.lineTo(cx + 4.4 * s, cy - 1.6 * s); c.moveTo(cx, cy); c.lineTo(cx - 2.6 * s, cy + 2.4 * s); c.lineTo(cx - 3.0 * s, cy + 4.6 * s); c.stroke(); }
    // the man: a narrow coat rising out of the dial, a long pale mask with a clock for one eye, a crown of springs
    var hb = down ? 0.6 * s : Math.sin(t * 1.2) * 0.12 * s; c.save(); c.translate(cx - 0.2 * s, cy + hb);
    poly(c, [-1.5 * s, 1.6 * s, 1.5 * s, 1.6 * s, 0.9 * s, -4.4 * s, -0.9 * s, -4.4 * s], ink); poly(c, [-1.5 * s, 1.6 * s, -0.7 * s, 1.6 * s, -0.5 * s, -4.4 * s, -0.9 * s, -4.4 * s], '#4a1a1c'); for (i = 0; i < 5; i++) disc(c, 0, (-3.4 + i * 0.95) * s, 0.15 * s, '#e0b45a'); poly(c, [-0.9 * s, -4.4 * s, -2.0 * s, -5.6 * s, -0.2 * s, -4.7 * s], '#7a1c1a'); poly(c, [0.9 * s, -4.4 * s, 2.0 * s, -5.6 * s, 0.2 * s, -4.7 * s], '#5a1214');
    c.save(); c.translate(0, -5.6 * s); c.rotate(down ? 0.35 : Math.sin(t * 0.8) * 0.05); c.fillStyle = '#e8dcc4'; c.beginPath(); c.moveTo(-0.95 * s, -1.6 * s); c.quadraticCurveTo(-1.1 * s, 0.2 * s, -0.25 * s, 1.5 * s); c.lineTo(0.25 * s, 1.5 * s); c.quadraticCurveTo(1.1 * s, 0.2 * s, 0.95 * s, -1.6 * s); c.closePath(); c.fill(); poly(c, [0.2 * s, -1.6 * s, 0.95 * s, -1.6 * s, 0.9 * s, 0 * s, 0.25 * s, 1.5 * s], '#a89878');
    disc(c, -0.42 * s, -0.5 * s, 0.34 * s, ink); if (!down) { glow(c, -0.42 * s, -0.5 * s, 1.2 * s, rd, 0.9); disc(c, -0.42 * s, -0.5 * s, 0.15 * s, rd); } disc(c, 0.42 * s, -0.5 * s, 0.44 * s, br); disc(c, 0.42 * s, -0.5 * s, 0.34 * s, '#fff4d8'); line(c, 0.42 * s, -0.5 * s, 0.42 * s + Math.sin(t * 3) * 0.26 * s, -0.5 * s - Math.cos(t * 3) * 0.26 * s, ink, 0.07 * s); line(c, -0.4 * s, 0.6 * s, 0.4 * s, (down ? 0.66 : 0.5) * s, '#5a2a22', 0.09 * s); poly(c, [-0.1 * s, -0.3 * s, 0.12 * s, -0.3 * s, -0.02 * s, 0.32 * s], '#c8b898');
    block(c, -1.15 * s, -2.0 * s, 2.3 * s, 0.5 * s, br); for (i = 0; i < 5; i++) { var hx = (-0.9 + i * 0.45) * s, hh = (0.9 + (i === 2 ? 0.8 : i % 2 ? 0.4 : 0)) * s; c.strokeStyle = '#e0b45a'; c.lineWidth = 0.12 * s; c.beginPath(); for (var j = 0; j <= 6; j++) c.lineTo(hx + (j % 2 ? 0.14 : -0.14) * s, -2.0 * s - hh * j / 6); c.stroke(); disc(c, hx, -2.0 * s - hh, 0.13 * s, rd); }
    c.restore(); c.restore();
    // the blades: hour and minute hand, held at the hub by thin arms
    var am = down ? 2.7 : -0.9 + Math.sin(t * 0.7) * 0.5, ah = down ? 3.5 : -2.2 + Math.sin(t * 0.5 + 1) * 0.3;
    [[am, 8.6, 0.42], [ah, 6.2, 0.6]].forEach(function (h) { c.save(); c.translate(cx, cy + 0.6 * s); c.rotate(h[0]); var L = h[1] * s * (down ? 0.6 : 1), w = h[2] * s; poly(c, [-w * 0.4, 1.0 * s, w * 0.4, 1.0 * s, w, -L * 0.62, 0, -L, -w, -L * 0.62], '#2a2026'); poly(c, [-w * 0.4, 1.0 * s, 0, 1.0 * s, 0, -L, -w, -L * 0.62], '#d8d0c8'); c.strokeStyle = br; c.lineWidth = 0.18 * s; c.beginPath(); c.arc(0, -L * 0.45, w * 0.8, 0, TAU); c.stroke(); c.restore(); });
    disc(c, cx, cy + 0.6 * s, 0.6 * s, br); disc(c, cx, cy + 0.6 * s, 0.3 * s, ink);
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
    c.fillText('NATIVOS', sx + sw / 2, sy + sh / 2 + 2);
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
      if (RB.save && RB.save.settings && RB.save.settings.difficulty === 'ultra') tungCameo(c, px + 240, gy - 2, T);   // he belongs to the Ultra mode only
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
  // painted night for the two scenes with the log: sky, moon, the city with its lights, dunes. false = pictures not there yet
  var NIGHT = ['sets/n_sky', 'sets/n_dune', 'sets/ct_far', 'sets/ct_far_lit', 'sets/ct_mid', 'sets/ct_mid_lit', 'stage/moon', 'special/nx_ray', 'special/nx_shade', 'special/nx_shard'];
  function artAll(l) { var n = 0; if (!(RB.paint && RB.paint.art && RB.paint.drawArt)) return false; l.forEach(function (i) { var a = RB.paint.art(i); if (a && a.ready) n++; }); return n === l.length; }
  function nightCity(c, W, T, red, pulse) {
    if (!artAll(NIGHT)) return false; var A = RB.paint.drawArt, t0 = red ? '#2a0610' : '#131033', k = Math.max(1, (W + 200) / 2040), i;
    A(c, 'sets/n_sky', -100, 470, { w: W + 200, h: 900, tint: t0, tintA: red ? 0.18 : 0.66 });
    glow(c, W * 0.78, 130, 210, red ? '#ff5a3a' : '#c9b8ff', 0.3 + 0.25 * pulse); A(c, 'stage/moon', W * 0.78, 130, { h: 130, tint: red ? '#ff7a4a' : '#ffe2c0', tintA: red ? 0.45 : 0.12 });
    A(c, 'sets/ct_far', W * 0.5 - 60, 590, { scale: k, tint: red ? '#5c1a1e' : '#2a2450', tintA: 0.78 }); A(c, 'sets/ct_far_lit', W * 0.5 - 60, 590, { scale: k, alpha: 0.75 });
    A(c, 'sets/ct_mid', W * 0.5 + 40, 622, { scale: k, tint: red ? '#2c0c16' : '#171433', tintA: 0.8 }); A(c, 'sets/ct_mid_lit', W * 0.5 + 40, 622, { scale: k });
    for (i = 0; i < 2; i++) A(c, 'sets/n_dune', -100 + i * 1590, 606, { tint: red ? '#3a0c12' : '#1d1430', tintA: red ? 0.3 : 0.55, h: 260 });
    return true;
  }
  // the player's own bike with the painted rider, wheels on y; s = pixels per metre
  function realBike(c, x, y, s, T, spin) {
    var R = RB.render, Q = RB.parts, st, r; if (!R || !R.drawBike || !Q || !(Q.computeStats || Q.stats)) return false;
    c.save(); try { st = (Q.computeStats || Q.stats).call(Q, RB.save && RB.save.equipped || {}) || {}; r = clamp(+st.wheelRadius || 0.35, 0.2, 0.6); c.translate(x, y); var pose = { x: 0, y: -r * s, r: r, wa: [-spin, -spin], t: T, throttle: 0.5, speed: 7, vx: 7, rider: true, angle: 0, upgrades: st.upgrades || null, colors: st.colors || null }; if (+st.wheelBase) pose.wb = +st.wheelBase; R.drawBike(c, st.visual, pose, s); } catch (e) { log(e); c.restore(); return false; }
    c.restore(); return true;
  }
  function redSky(c, W, pulse, T) {
    if (nightCity(c, W, T, 1, pulse)) {
      c.save(); c.globalCompositeOperation = 'lighter'; for (var j = 0; j < 9; j++) RB.paint.drawArt(c, 'special/nx_ray', W * 0.5, 470, { rot: T * 0.12 + j * TAU / 9, scale: 1.1, alpha: 0.42 + 0.4 * pulse }); c.restore();
      for (j = 0; j < 2; j++) RB.paint.drawArt(c, 'sets/n_dune', -100 + j * 1590, 606, { tint: '#3a0c12', tintA: 0.3, h: 260 });
      glow(c, W * 0.5, 560, 420, '#ff4a20', 0.16 + 0.2 * pulse); return;
    }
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
      if (artAll(NIGHT)) RB.paint.drawArt(c, 'special/nx_shade', W * 0.5, 603, { scale: 1.5 * rise + 0.01 });
      tungBig(c, W * 0.5, 600 + (1 - rise) * 520, h, T, pulse * 0.13);
      if (p.bat && pulse > 0.85) rateEmit('spark', W * 0.5 + 160, 560, 400, S.dt, { dir: -PI / 2, spread: 2.6, speed: 380, life: 0.6 });
      c.restore();
      return;
    }
    // left: the log keeps drumming; right: the facts roll in
    if (artAll(NIGHT)) RB.paint.drawArt(c, 'special/nx_shade', W * 0.2, 603, { scale: 1.05 });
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
    var painted = nightCity(c, W, T, ph, pulse);
    if (!painted) {
      sky(c, W, '#05010a', ph ? '#5a0a10' : '#1a0a24', 600); stars(c, W, 77, 80, 0.7);
      disc(c, W * 0.78, 120, 46, '#ffd0b0'); glow(c, W * 0.78, 120, 160, '#ff4a3a', 0.25 + 0.2 * pulse);
      skyline(c, W, 600, 91, '#0c0612', { lightCol: '#ff6a4a' });
      ground(c, W, 600, '#120a0a', '#3a1a12');
      if (ph) { c.fillStyle = 'rgba(255,30,20,' + (0.1 * pulse + 0.05).toFixed(3) + ')'; c.fillRect(-200, -200, W + 400, H + 400); }
    }
    var x, h;
    if (ph === 0) { x = lerp(W + 200, W * 0.66, easeOut(t * 1.2)); h = 300; }
    else if (ph === 1) { x = W * 0.55; h = lerp(380, 600, easeOut(t)); }
    else { x = lerp(W * 0.7, W * 0.42, ease(t)); h = 640 + 40 * pulse; for (var i = 0; i < 14; i++) if (painted) RB.paint.drawArt(c, 'special/nx_shard', W * hash(i + Math.floor(T * 8)), 170 + i * 30, { scale: 0.8 + hash(i * 3), alpha: 0.5 }); else line(c, W * hash(i + Math.floor(T * 8)), 200 + i * 28, W * hash(i + 3) - 260, 200 + i * 28, 'rgba(255,200,160,0.18)', 3); }
    var jx = (Math.random() - 0.5) * 10 * pulse * (ph ? 1 : 0.3);
    if (painted) RB.paint.drawArt(c, 'special/nx_shade', x, 602, { scale: h / 420, alpha: 0.9 });
    tungBig(c, x + jx, 600, h * (1 + 0.04 * pulse), T, pulse * 0.13);
    rateEmit('dust', x, 600, 30 * pulse, S.dt, { jx: 160, dir: -PI / 2, spread: 1.4, speed: 60, life: 1.2 });
    if (ph === 0) { if (painted) RB.paint.drawArt(c, 'special/nx_shade', W * 0.18, 603, { scale: 0.72 }); if (!realBike(c, W * 0.18, 602, 104, T, T * 6)) heroBike(c, W * 0.16, 600, 34, { spin: T * 6, rider: true }); }
  };

  var ISLE = {
    malta: [[40.5, 44.6], [42.5, 42.8], [46, 43.2], [49, 44.6], [50.6, 46.6], [50, 48.4], [52.6, 48], [55, 46.4], [57.6, 47.2], [58.6, 49.8], [60.4, 50.6], [61.2, 48.6], [63.6, 49.4], [64.8, 51.2], [66.6, 50.8], [70.5, 52], [74.5, 53.6], [77.6, 54.6], [80, 55.3], [80.6, 57.3], [79.6, 58.6], [81.8, 58.8], [84.2, 59.6], [87.2, 61.3], [86.6, 62.9], [83.4, 63.6], [82.2, 64.6], [84.2, 64.9], [86.2, 64.2], [87.6, 64.5], [89, 63.4], [90.6, 65], [92, 68.5], [93.6, 72.5], [94, 76], [95.6, 79.4], [94.8, 82], [92.8, 81.2], [91.8, 83.6], [92.2, 86], [89.6, 87.4], [86, 89.6], [81, 91.6], [76, 92.6], [72, 93.4], [67.5, 92], [63.4, 90], [59.6, 86.4], [56.4, 82.6], [53.4, 78.4], [52.2, 73.4], [50.2, 69], [48.8, 64.6], [46.8, 60.6], [46.4, 57.4], [44.8, 53.8], [43.6, 50.4], [42.6, 47.6]],
    gozo: [[5, 18], [6.2, 15.2], [9, 13.2], [13, 12], [17, 11.6], [21, 12.4], [22.4, 13.6], [24, 12.8], [27.6, 13.8], [30.6, 15.2], [33.4, 17.6], [35.6, 21], [35, 24.6], [33, 27.2], [30, 28.8], [26, 30], [21, 30.4], [16.4, 29.6], [12.2, 27.6], [8.4, 25], [5.6, 22.4], [3.8, 20.2]],
    comino: [[38.4, 37.6], [39.6, 36], [42, 35.6], [43.8, 36.8], [44, 38.8], [42.4, 40.2], [40, 40], [38.8, 39.2]]
  };

  // =================================================================== CUTSCENE ENGINE
  var story = {
    allUnlocked: false,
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
    document.addEventListener && document.addEventListener('visibilitychange', function () { var A = scoreApi(); if (story.cur && A && A.pause) { try { A.pause(!!document.hidden); } catch (e) { log(e); } } });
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
  function shotDur(sh, id) {        // reading time for learners: the line stays long enough at A2 speed; with the scene's id also long enough for its recording
    var ln = lineOf(sh), p = ln ? T(ln) : null, len = p ? p.main.length : 0, v = len && id && RB.voice ? RB.voice.length(p.main, p.mainLang, { who: sh.who || null, ep: id }) : 0;
    return Math.max(sh.d || 3, len ? 1.5 + len / 21 : 0, v ? v + 0.45 : 0);
  }
  // loads the recordings of the next lines of a scene, from shot i on
  function voiceAhead(sc, id, i) {
    if (!RB.voice) return; var l = [], lg = 'it'; for (; i < sc.shots.length && l.length < 3; i++) { var ln = lineOf(sc.shots[i]), p = ln ? T(ln) : null; if (p && p.main) { lg = p.mainLang; l.push({ text: p.main, who: sc.shots[i].who || null }); } }
    if (l.length) RB.voice.ahead(l, lg, id, 3);
  }
  // a recording that came late may finish its line before the cut (two seconds at most)
  function voiceHolds(cur) { return !cur.silent && !!RB.voice && RB.voice.busy && cur.t < cur.dur + 2; }
  // one ending for everybody: the table. The other versions stay in the code and play only when they are asked for by name (old saves that have seen them)
  function endingNow(want) { return /^(table|ship|keeper|hidden)$/.test(want || '') ? want : 'table'; }
  function endingFresh() { return 'table'; }
  var ENDINGS = [
    { id: 'table', t: L3('Un posto a tavola', 'Ein Platz am Tisch', 'Un sitio en la mesa'), hint: L3('Ġan mangia con tutti gli altri.', 'Ġan isst mit allen anderen.', 'Ġan come con todos los demás.') },
    { id: 'ship', t: L3('A casa con la nave', 'Mit dem Schiff nach Hause', 'A casa en barco'), hint: L3('Ġan parte con sua madre.', 'Ġan fährt mit seiner Mutter.', 'Ġan se va con su madre.') },
    { id: 'keeper', t: L3('La porta aperta', 'Die offene Tür', 'La puerta abierta'), hint: L3('Ġan resta ancora nella sua torre.', 'Ġan bleibt noch in seinem Turm.', 'Ġan se queda un tiempo en su torre.') },
    { id: 'hidden', t: L3('Madre e figlio', 'Mutter und Sohn', 'Madre e hijo'), hint: L3('Ġan mangia insieme a sua madre.', 'Ġan isst zusammen mit seiner Mutter.', 'Ġan come junto a su madre.') }
  ];
  function endings() { var f = RB.save && RB.save.story && RB.save.story.flags || {}; return ENDINGS.map(function (q) { return { id: q.id, title: q.t, hint: q.hint, open: !!(f['end_' + q.id] || story.allUnlocked) }; }); }
  function endingCards() {       // only for saves that have seen more than one ending: each of those can be played again
    var f = RB.save && RB.save.story && RB.save.story.flags || {}, had = ENDINGS.filter(function (q) { return f['end_' + q.id]; }); if (had.length < 2) return '';
    return '<div class="st-ends">' + had.map(function (q) { return '<button class="st-end st-end-' + q.id + '" data-st="play" data-id="finale4" data-end="' + q.id + '">' + pairHTML(q.t, 'b') + pairHTML(q.hint, 'i') + '</button>'; }).join('') + '</div>';
  }
  function endingSeen(e) { try { var L = RB.storyLevels; if (L && L.setFlag) L.setFlag('end_' + e, true); } catch (x) { log(x); } }
  function live(id, ending) {           // a scene whose pictures depend on the player's choices (sc.pick) gets them now
    var sc = SCENES[id], o, k, list; if (!sc || typeof sc.pick !== 'function') return sc;
    try { list = sc.pick(endingNow(ending)); } catch (e) { log(e); } if (!list || !list.length) return sc;
    o = {}; for (k in sc) o[k] = sc[k]; o.shots = list; return o;
  }
  function sceneDur(id) { var sc = live(id); return sc ? sc.shots.reduce(function (a, q) { return a + shotDur(q, id); }, 0) : 0; }
  // the name above the line: on the shot itself (label: { it, de, es, col }), in the scene (cast: { id: { it, de, es, col } }) or from the table WHO
  function whoOf(sh, id) {
    if (sh.who === 'boss') return { name: bossText(id.replace(/_(intro|defeat)$/, '')).name, col: WHO.boss.col };
    var c = sh.label || (sh.who && (((SCENES[id] || {}).cast || {})[sh.who] || WHO[sh.who])); return c ? { name: c.name || c, col: c.col || '#f2d9a8' } : null;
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
  var SKIP = L3('Salta', 'Überspringen', 'Saltar');      // set at every start: the learned language can change
  function start(id, onEnd, opts) {
    if (/^(sahur_ultra|punished)$/.test(id) && RB.paint && RB.paint.preload) { try { RB.paint.preload(NIGHT.concat(['special/tung*'])); } catch (e) { } }
    opts = opts || {};
    if (story.cur) { story.queue.push([id, onEnd, opts]); return; }
    var wanted = opts.ending || (id === 'finale4' && !opts.replay ? endingFresh() : null), sc = live(id, wanted);
    if (!sc || !canPlay()) { if (onEnd) onEnd(); return; }
    if (!opts.replay) { markSeen(id); if (id === 'finale4') endingSeen(endingNow(wanted)); }
    story.cur = { id: id, sc: sc, i: -1, t: 0, onEnd: onEnd, replay: !!opts.replay, bars: 0, endT: -1 };
    try { RB.input && RB.input.clear && RB.input.clear(); } catch (e) { }
    dom.skip.textContent = M(SKIP) + ' ▸';
    dom.el.classList.add('on');
    dom.el.classList.toggle('help-off', !helpShown());
    dom.el.classList.toggle('noskip', !!sc.noSkip && !opts.replay);
    dom.el.classList.toggle('punish', sc.kind === 'punish');
    beatKey = '';
    dom.dots.innerHTML = sc.shots.map(function () { return '<i></i>'; }).join('');
    parts = [];
    if (RB.soundStory) RB.soundStory.sceneStart(id, sc);      // place, props, boss signs, silences: js/sound-story.js
    nextShot();
  }
  // ---- score: the whole scene is planned against the audio clock when it starts. In the plan t is always the picture cut
  // (risers begin early by themselves). Slow frames: sync() pulls the plan along; a tap: planned again from the new shot
  var MOOD = { chapter: 'wonder', boss: 'dread', ending: 'triumph', cafe: 'home', punish: 'comic', side: 'home', prologue: 'mystery' };
  function moodOf(sc) { return /_defeat$/.test(sc.id) ? 'grief' : (MOOD[sc.kind] || 'mystery'); }
  function scoreApi() { var a = RB.audio && RB.audio.score; return a && typeof a.plan === 'function' ? a : null; }
  // the large moment of a recorded piece falls on the picture: a mood starts so far in (off, seconds) that its climax
  // meets the first 'title' / 'choirshout' that comes before the next mood
  function aim(list) {
    var A = scoreApi(), m = null, runs = null; if (!A || typeof A.big !== 'function') return;
    list.forEach(function (q) {
      if (q.mood) { if (q.mood !== runs) m = q; runs = q.mood; return; }      // the same mood again just goes on (audio.js), it does not start anew
      if (!m || (q.hit !== 'title' && q.hit !== 'choirshout')) return;
      var b = A.big(m.mood); if (b > 0) m.off = Math.max(0, b - (q.t - m.t)); m = null;
    });
  }
  function scoreList(sc, id) {
    var out = [], t = 0;
    var add = function (at, q, first) {
      var hit = q.hit || (q.card && q.card.big ? 'title' : null), mood = q.score || (first ? sc.score || moodOf(sc) : null);
      if (mood) out.push({ t: at, mood: mood, fade: q.score === 'silence' ? 0.3 : undefined });
      if (hit) { var r = q.rise || 0; while (r > 2 && at < r * 0.6) r /= 2; if (r >= 2) out.push({ t: at, hit: 'riser' + r }); out.push({ t: at, hit: hit }); }
    };
    out.cuts = [];
    sc.shots.forEach(function (q, i) { out.cuts[i] = t; add(t, q, i === 0); (q.at || []).forEach(function (a) { add(t + a.t, a); }); t += shotDur(q, id); });
    out.sort(function (a, b) { return a.t - b.t; });
    aim(out);
    out.total = t;
    return out;
  }
  function planScore(cur, over, tapped, at) {
    var A = scoreApi(); if (!A) return;
    try {
      if (!cur.score) {
        var l = cur.score = scoreList(cur.sc, cur.film && cur.silent ? null : cur.id), first = l.filter(function (q) { return q.mood; })[0];
        if (A.start) A.start(first.mood, { dur: l.total, fade: 0.8, off: first.off });
        A.plan(l.filter(function (q) { return q !== first; }));
      } else if (tapped) {
        var from = at != null ? at : cur.score.cuts[cur.i], was = null; cur.score.forEach(function (q) { if (q.mood && q.t < from) was = q.mood; });
        if (was && A.to) A.to(was, 0.4);
        A.plan(cur.score.filter(function (q) { return q.t >= from; }), { from: from });
      } else if (A.sync) A.sync(cur.score.cuts[cur.i] + (over || 0));
    } catch (e) { log(e); }
  }
  function stopScore() { var A = scoreApi(); if (A && A.stop) { try { A.stop(0.4); } catch (e) { log(e); } } }
  function nextShot(over, tapped) {
    var cur = story.cur; if (!cur) return;
    cur.i++;
    if (cur.i >= cur.sc.shots.length) { finish(); return; }
    var sh = cur.sc.shots[cur.i];
    cur.t = over > 0 ? Math.min(over, 0.1) : 0; cur.dur = shotDur(sh, cur.id); cur.typed = 0; cur.shake = sh.shake || 0; cur.shT = 0; cur.atN = 0; cur.impT = sh.impact ? 0 : -9;
    parts = [];
    if (sh.flash) flashA = Math.max(flashA, sh.flash);
    if (sh.sfx) sfx(sh.sfx);
    if (sh.cue && RB.cine && !scoreApi()) RB.cine.cue(sh.cue);
    planScore(cur, over, tapped);
    if (RB.soundStory) RB.soundStory.shot(sh, { dur: cur.dur, t: cur.t, set: sh.set || cur.sc.set, time: sh.time || cur.sc.time, last: cur.i === cur.sc.shots.length - 1 });
    var ln = lineOf(sh), tp = T(ln);
    cur.text = tp.main; cur.help = tp.help;
    dom.main.textContent = cur.text; dom.help.textContent = tp.help || ''; dom.help.classList.remove('vis');
    dom.sub.classList.remove('in'); void dom.sub.offsetWidth; dom.sub.classList.add('in');
    var who = whoOf(sh, cur.id);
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
      dom.cardT.style.fontSize = '';          // one line only: shrink a long title until it fits
      try { var room = /\bsky\b/.test(cd.cls || '') ? dom.card.clientWidth : (root.innerWidth || 800) * 0.92, wide = dom.cardT.scrollWidth; if (wide > room && root.getComputedStyle) dom.cardT.style.fontSize = (parseFloat(root.getComputedStyle(dom.cardT).fontSize) * room / wide).toFixed(1) + 'px'; } catch (e) { }
    }
    var dots = dom.dots.children;
    for (var k = 0; k < dots.length; k++) dots[k].className = k < cur.i ? 'done' : (k === cur.i ? 'on' : '');
    if (ln) speakMain(ln, false, { who: sh.who || null, ep: cur.id });
    voiceAhead(cur.sc, cur.id, cur.i);
  }
  function advance() {
    var cur = story.cur; if (!cur) return;
    if (cur.typed < cur.text.length) { cur.typed = cur.text.length; dom.help.classList.add('vis'); return; }      // the first tap only shows the whole subtitle
    stopSpeech();
    nextShot(0, true);
  }
  function skipAll() {
    var cur = story.cur; if (!cur) return;
    stopSpeech();
    finish();
  }
  function finish() {
    var cur = story.cur; if (!cur) return;
    story.cur = null;
    if (RB.soundStory) RB.soundStory.sceneEnd(cur.id, { skipped: cur.i < cur.sc.shots.length });
    var said = cur.sc.shots.some(function (q, i) { return q.line && q.line.boss && (i < cur.i || (i === cur.i && cur.typed >= cur.text.length)); });
    try { if (RB.bus) RB.bus.emit('storyEnd', { id: cur.id, skipped: cur.i < cur.sc.shots.length, said: said }); } catch (e) { log(e); }      // said: the boss's start line was fully shown (enemies.js does not repeat it)
    parts = []; flashA = 0;
    if (RB.cine) { try { RB.cine.free(); } catch (e) { } }
    picFree(true);
    if (RB.storySide && RB.storySide.free) { try { RB.storySide.free(); } catch (e) { } }
    if (dom) { dom.el.classList.remove('on'); dom.el.classList.remove('noskip'); dom.el.classList.remove('punish'); dom.card.className = 'st-card'; }
    if (cur.id === 'punished') punishRep = null;
    try { RB.input && RB.input.clear && RB.input.clear(); } catch (e) { }
    var cb = cur.onEnd;
    if (cb) { try { cb(); } catch (e) { log(e); } }
    if (!story.cur && story.queue.length) { var q = story.queue.shift(); start(q[0], q[1], q[2]); }
    // the callback may already have started the film of the next level: then the music is its own and stays on
    if (!story.cur && !(RB.storyLevels && RB.storyLevels.playing && RB.storyLevels.playing())) stopScore();
  }

  // ---- canvas sizing: logical stage is W × 720 (W ≥ 960); portrait shows a centred band
  var view = { cw: 0, ch: 0, dpr: 1, k: 1, W: 1280, oy: 0 };
  var TALL = [0.21, 0.53];      // upright: top and height of the picture, as parts of the screen
  function fit(cv) {
    var bx = dom && dom.el, cw = (bx && bx.clientWidth) || root.innerWidth || 844, ch = (bx && bx.clientHeight) || root.innerHeight || 390, dpr = Math.min(2, root.devicePixelRatio || 1);   // the layer's own size: iPhone home-screen apps report a too small innerHeight
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    var aspect = cw / ch, W, k, oy = 0, tall = !!(story.cur && story.cur.sc.tall);
    if (aspect >= 960 / 720) { k = ch / H; W = cw / k; }
    else if (tall) { k = Math.min(cw / 600, Math.max(cw / 960, ch * TALL[1] / H)); W = cw / k; oy = Math.max(0, Math.min(ch * TALL[0], ch - H * k)); }      // painted scenes fill more of a tall screen
    else { W = 960; k = cw / W; oy = (ch - H * k) / 2; }
    view.cw = cw; view.ch = ch; view.dpr = dpr; view.k = k; view.W = W; view.oy = oy;
    return view;
  }
  function renderShot(dt) {
    var cur = story.cur, c = dom.ctx, cv = dom.cv;
    var v = fit(cv);
    if (cur.sc.shots[cur.i]) paintShot(c, cv, cur, { W: v.W, base: v.dpr * v.k, oy: v.oy * v.dpr }, dt);
  }
  // =================================================================== PAINTED PICTURES: a shot with `pic` is drawn by the engine of js/story-levels.js
  // One silent session per scene shows exactly the shot and the second this player is at; without the engine the older picture (cine / paint) plays.
  // pic: {n: number in PICS[scene].list, n2, cut: second at which n2 follows}. The engine moves the camera itself.
  var PICS = {}, picS = null, picT = 0, picOff = false, picMake = null;
  function picFree(all) { var s = picS; picS = null; if (picT) { root.clearTimeout(picT); picT = 0; } SEA.free(); if (s) { if (all) s.opt.keepSets = false; try { s.ses.stop(); } catch (e) { /* already gone */ } s.cv.width = s.cv.height = 1; } }
  function picFor(id, w, h) {
    var L = RB.storyLevels, D = PICS[id]; if (!D || !HAS_DOM || picOff || !L || !L.film || !L.addArt) return null;
    if (picS && picS.id === id) { if (picS.cv.width !== w || picS.cv.height !== h) { picS.cv.width = w; picS.cv.height = h; } return picS; }
    picFree(); if (!PICS.art.done) { PICS.art.done = 1; L.addArt(PICS.art); }
    var ep = picEp(id), opt = { silent: true, panel: true, keepSets: true }, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    opt.canvas = cv; var ses = L.film(ep, opt); if (!ses || !ses.at) return null;
    ses.preload(); return (picS = { id: id, cv: cv, ses: ses, ep: ep, opt: opt });
  }
  function picEp(id) { var D = PICS[id]; return { id: id, at: D.list[0].lit === 0 ? 'sliema' : 'end', set: D.list[0].set, time: D.list[0].time, cast: D.cast || {}, shots: D.list }; }
  function picDraw(c, cur, sh, v, base) {
    var p = sh.pic, n = p && p.n, t0 = 0, q, s; if (!p || !cur.id) return false;
    if (p.cut != null && cur.t >= p.cut) { n = p.n2; t0 = p.cut; }
    try {
      q = clamp(Math.round(base * 20) / 20, 0.5, 1.4); s = picFor(cur.id, Math.round(v.W * q), Math.round(H * q)); if (!s) return false;
      s.ep.at = s.ep.shots[n].lit === 0 ? 'sliema' : 'end';      // the lamps of the towns: on before the blackout and after the end
      s.ses.at(n, cur.t - t0 + (t0 ? num0(p.t2) : 0), cur.dur + (t0 ? num0(p.t2) - t0 : 0));
      if (picT) root.clearTimeout(picT); picT = root.setTimeout(function () { picFree(true); }, 4000);
      if (s.n !== n) { s.n = n; s.t0 = Date.now(); s.ok = 0; } if (!s.ok && s.ses.ready()) s.ok = 1; if (!s.ok && Date.now() - s.t0 < 6000) { c.fillStyle = grad(c, 0, H, [[0, '#2a1c20'], [1, '#120c10']]); c.fillRect(0, 0, v.W, H); return true; }      // the first pictures are still on their way
      c.save(); c.globalAlpha = 1; c.drawImage(s.cv, 0, 0, v.W, H); if (p.over) p.over(c, v.W, cur.t, cur); c.restore();
    } catch (e) { picOff = true; log(e); return false; }
    return true;
  }
  // a new player sees the prologue first: its pictures are fetched while the title screen is open
  function picAhead(id) { try { if (story.cur || picS || !PICS[id] || isSeen(id) || !picFor(id, 320, 180)) return; if (picT) root.clearTimeout(picT); picT = root.setTimeout(function () { picFree(true); }, 500); } catch (e) { log(e); } }
  function num0(x) { return x || 0; }

  // ------------------------------------------------------------------- the cable on the bottom of the sea: one picture, painted once; light, fish, bubbles and sparks move
  var SEA = (function () {
  var seaP = null;
  function seaFree() { if (seaP) { seaP.cv.width = seaP.cv.height = 1; seaP = null; } }
  function sh1(i) { var x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }
  function path(P, n) {      // smooth way through the points [x, y, r]
    var o = [], i, j, u, a, b, d, e, f = function (k) { return 0.5 * (2 * b[k] + (d[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * u * u + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * u * u * u); };
    for (i = 0; i < P.length - 1; i++) { a = P[Math.max(0, i - 1)]; b = P[i]; d = P[i + 1]; e = P[Math.min(P.length - 1, i + 2)]; for (j = 0; j < n; j++) { u = j / n; o.push([f(0), f(1), f(2)]); } }
    o.push(P[P.length - 1].slice()); var L = 0; o.forEach(function (q, k) { var z = o[Math.min(o.length - 1, k + 1)], y = o[Math.max(0, k - 1)], dx = z[0] - y[0], dy = z[1] - y[1], m = Math.sqrt(dx * dx + dy * dy) || 1; q[3] = -dy / m; q[4] = dx / m; if (k) L += Math.sqrt(Math.pow(q[0] - o[k - 1][0], 2) + Math.pow(q[1] - o[k - 1][1], 2)); q[5] = L; });
    return o;
  }
  function band(c, Q, a, b, col) { var i; c.fillStyle = col; c.beginPath(); for (i = 0; i < Q.length; i++) c.lineTo(Q[i][0] + Q[i][3] * Q[i][2] * a, Q[i][1] + Q[i][4] * Q[i][2] * a); for (i = Q.length - 1; i >= 0; i--) c.lineTo(Q[i][0] + Q[i][3] * Q[i][2] * b, Q[i][1] + Q[i][4] * Q[i][2] * b); c.closePath(); c.fill(); }
  // the two ends: old thick rubber skin, coming close on the left, going far away on the right
  function cableWays(cx, fix) {
    var g = fix ? 58 : 104;
    return [path([[cx - 1000, 700, 78], [cx - 640, 668, 74], [cx - 380, 612, 68], [cx - 210, 566, 62], [cx - g, 522, 58]], 26), path([[cx + g, fix ? 522 : 534, 54], [cx + 210, 566, 49], [cx + 350, 560, 41], [cx + 500, 508, 30], [cx + 640, 468, 20], [cx + 830, 450, 12], [cx + 1100, 444, 7]], 22)];
  }
  function cableSkin(c, Q, seed) {
    var i, k, q, a, r, L = Q[Q.length - 1][5];
    c.save(); c.translate(0, 0); c.globalAlpha = 0.55; c.fillStyle = '#04161c'; c.beginPath();      // the shadow on the sand
    for (i = 0; i < Q.length; i++) c.lineTo(Q[i][0] + 8, Q[i][1] + Q[i][2] * 0.72); for (i = Q.length - 1; i >= 0; i--) c.lineTo(Q[i][0] + Q[i][2] * 0.5, Q[i][1] + Q[i][2] * (1.28 + 0.08 * Math.sin(i))); c.closePath(); c.fill(); c.restore();
    band(c, Q, -1, 1, '#0b1215'); [[-0.93, -0.72, '#1d3036'], [-0.76, -0.5, '#3d5f68'], [-0.66, -0.56, '#7fa9ad'], [-0.5, -0.2, '#263b42'], [-0.2, 0.15, '#18262b'], [0.62, 0.8, '#13252b'], [0.8, 0.9, '#2a5058']].forEach(function (z) { band(c, Q, z[0], z[1], z[2]); });
    for (i = 0; i < Q.length; i++) {      // the wound skin: slanting seams and brush marks
      q = Q[i]; r = q[2]; if (r < 9) continue;
      for (k = 0; k < 5; k++) { a = sh1(seed + i * 7 + k * 31) * 1.7 - 0.85; c.strokeStyle = a < -0.3 ? 'rgba(150,196,198,' + (0.08 + 0.16 * sh1(i + k)).toFixed(2) + ')' : 'rgba(' + (sh1(i * 3 + k) < 0.6 ? '4,9,11' : '62,92,98') + ',.22)'; c.lineWidth = 1 + r * 0.045 * sh1(i * 5 + k); c.beginPath(); c.moveTo(q[0] + q[3] * r * a - q[4] * r * 0.3, q[1] + q[4] * r * a + q[3] * r * 0.3); c.lineTo(q[0] + q[3] * r * a + q[4] * r * 0.35, q[1] + q[4] * r * a - q[3] * r * 0.35); c.stroke(); }
      if (i % 3 === 0) { c.strokeStyle = 'rgba(3,7,9,.75)'; c.lineWidth = Math.max(1.2, r * 0.07); seam(c, q, r, 0); c.strokeStyle = 'rgba(120,164,168,.28)'; c.lineWidth = Math.max(1, r * 0.035); seam(c, q, r, r * 0.09); }
    }
    for (i = 6; i < Q.length - 4; i += 5) { q = Q[i]; r = q[2]; if (r < 14 || sh1(seed + i) < 0.45) continue; for (k = 0; k < 7; k++) { a = -0.95 + sh1(i + k * 3) * 0.6; var x = q[0] + q[3] * r * a + q[4] * (sh1(i * 3 + k) - 0.5) * r * 0.9, y = q[1] + q[4] * r * a - q[3] * (sh1(i * 3 + k) - 0.5) * r * 0.9, z = r * (0.05 + 0.07 * sh1(k + i)); disc(c, x + 1, y + 2, z, '#1c2a26'); disc(c, x, y, z * 0.85, ['#b9b79a', '#8fa089', '#c9b48a'][k % 3]); disc(c, x, y, z * 0.35, '#3a4038'); } }      // barnacles
    for (i = 0; i < Q.length; i += 2) { q = Q[i]; r = q[2]; c.fillStyle = i % 4 ? '#3f6d63' : '#6f8f74'; c.beginPath(); c.moveTo(q[0] - r * 0.7, q[1] + r * 1.02); c.quadraticCurveTo(q[0] + r * (sh1(i) - 0.5) * 0.4, q[1] + r * (0.62 + 0.25 * sh1(i * 5 + seed)), q[0] + r * 0.8, q[1] + r * 1.05); c.quadraticCurveTo(q[0], q[1] + r * 1.3, q[0] - r * 0.7, q[1] + r * 1.02); c.fill(); }      // half sunk in the sand
  }
  function seam(c, q, r, d) { c.beginPath(); c.moveTo(q[0] + q[3] * -r + q[4] * (d - r * 0.35), q[1] + q[4] * -r - q[3] * (d - r * 0.35)); c.quadraticCurveTo(q[0] + q[4] * (d + r * 0.3), q[1] - q[3] * (d + r * 0.3), q[0] + q[3] * r + q[4] * (d + r * 0.1), q[1] + q[4] * r - q[3] * (d + r * 0.1)); c.stroke(); }
  function wire(c, x0, y0, x1, y1, x2, y2, w, col, hi) { c.lineCap = 'round'; [['#0c1a1f', w + 3.5, 0], [col, w, 0], [hi, w * 0.32, -w * 0.2]].forEach(function (z) { c.strokeStyle = z[0]; c.lineWidth = z[1]; c.beginPath(); c.moveTo(x0, y0 + z[2]); c.quadraticCurveTo(x1, y1 + z[2], x2, y2 + z[2]); c.stroke(); }); }
  // a torn end in its own frame: x points out of the cable
  function cableEnd(c, x, y, a, r, seed) {
    var i, k, f, u, n = 17, P = []; c.save(); c.translate(x, y); c.rotate(a);
    for (i = 0; i < n; i++) { f = i / (n - 1) * 2 - 1; P.push({ f: f, b: i % 2, l: 1.05 + 1.15 * sh1(seed + i * 3), d: (f < 0 ? -1 : 1) * (0.25 + 0.95 * sh1(seed + i * 5)) * (0.35 + Math.abs(f)) }); }
    var steel = function (p) { wire(c, -r * 0.1, p.f * r * 0.84, r * p.l * 0.62, p.f * r * 0.9, r * p.l, (p.f * 0.9 + p.d) * r, r * 0.085, p.b ? '#5d7780' : '#92adb3', '#e6f6f2'); };
    c.fillStyle = '#05090b'; c.beginPath(); c.ellipse(0, 0, r * 0.26, r * 0.98, 0, 0, TAU); c.fill();
    P.forEach(function (p) { if (p.b) steel(p); });
    c.fillStyle = '#6d4d2c'; c.beginPath(); c.moveTo(-4, -r * 0.62); c.lineTo(r * 0.72, -r * 0.58); c.lineTo(r * 0.62, -r * 0.3); c.lineTo(r * 0.84, -r * 0.08); c.lineTo(r * 0.66, r * 0.2); c.lineTo(r * 0.8, r * 0.44); c.lineTo(r * 0.58, r * 0.6); c.lineTo(-4, r * 0.62); c.closePath(); c.fill();      // oiled paper round the copper
    c.fillStyle = '#b98c56'; c.beginPath(); c.moveTo(0, -r * 0.58); c.lineTo(r * 0.7, -r * 0.54); c.lineTo(r * 0.6, -r * 0.3); c.lineTo(0, -r * 0.2); c.closePath(); c.fill(); c.fillStyle = '#e3c188'; c.fillRect(0, -r * 0.5, r * 0.6, r * 0.09);
    for (i = 0; i < 6; i++) { c.strokeStyle = 'rgba(60,36,18,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(r * (0.08 + i * 0.1), -r * 0.58); c.lineTo(r * (0.02 + i * 0.1), r * 0.58); c.stroke(); }
    [-0.36, 0.36, 0].forEach(function (y0, j) {      // three cores, each a bundle of copper wires
      for (k = 0; k < 11; k++) { u = k / 10 * 2 - 1; f = r * (1.2 + 0.55 * sh1(seed + j * 17 + k)); wire(c, r * 0.3, (y0 + u * 0.13) * r, f * 0.7, (y0 + u * 0.15) * r, f, (y0 * 1.15 + u * 0.32 + (sh1(k + j * 9 + seed) - 0.5) * 0.14) * r, r * 0.055, k % 3 ? '#d06a2c' : '#a84a1c', '#ffd49a'); }
      c.fillStyle = '#2a1a12'; c.fillRect(r * 0.1, (y0 - 0.2) * r, r * 0.4, r * 0.4); c.fillStyle = '#c9a06a'; c.fillRect(r * 0.1, (y0 - 0.17) * r, r * 0.38, r * 0.34); c.fillStyle = '#f0d6a0'; c.fillRect(r * 0.1, (y0 - 0.13) * r, r * 0.38, r * 0.07);
    });
    P.forEach(function (p) { if (!p.b && Math.abs(p.f) > 0.3) steel(p); });
    c.fillStyle = '#0b1215'; c.beginPath(); c.moveTo(-r * 0.5, -r);      // the rubber: ragged, a few flaps bent outwards
    for (i = 0; i <= 12; i++) { f = i / 12 * 2 - 1; u = Math.sqrt(Math.max(0, 1 - f * f)); c.lineTo(r * (0.05 + (i % 2 ? 0.34 : 0) * (0.5 + sh1(seed + i))) - r * 0.2 * u, f * r * (i % 2 ? 1.1 : 1)); }
    c.lineTo(-r * 0.5, r); c.closePath(); c.fill();
    c.fillStyle = '#3d5f68'; c.beginPath(); c.moveTo(-r * 0.5, -r * 0.78); c.lineTo(-r * 0.02, -r * 0.74); c.lineTo(-r * 0.1, -r * 0.52); c.lineTo(-r * 0.5, -r * 0.5); c.closePath(); c.fill();
    [[-1, 0.5], [-0.55, 0.3], [0.7, 0.36], [1, 0.46]].forEach(function (z, j) { c.save(); c.translate(r * 0.02, z[0] * r * 0.92); c.rotate(z[0] * (0.7 + 0.2 * j)); c.fillStyle = '#070c0e'; c.beginPath(); c.moveTo(-r * 0.26, -r * 0.17); c.lineTo(r * z[1], -r * 0.1); c.lineTo(r * z[1] * 1.15, r * 0.05); c.lineTo(-r * 0.2, r * 0.18); c.closePath(); c.fill(); c.fillStyle = '#4c727a'; c.beginPath(); c.moveTo(-r * 0.2, -r * 0.13); c.lineTo(r * z[1], -r * 0.08); c.lineTo(r * z[1] * 0.9, -r * 0.01); c.lineTo(-r * 0.18, -r * 0.03); c.closePath(); c.fill(); c.restore(); });
    c.restore();
  }
  function seaArt(id) { var A = RB.paint; try { return A && A.art && RB.artIndex && RB.artIndex[id] ? A.art(id) : null; } catch (e) { return null; } }
  function seaPicture(W, q, fix) {
    var hulk = seaArt('sets/h_hulk'), rk = seaArt('world/rock_a'), rk2 = seaArt('world/rock_b'), key = [Math.round(W), q, fix, !!(hulk && hulk.ready), !!(rk && rk.ready), !!(rk2 && rk2.ready)].join(); if (seaP && seaP.key === key) return seaP;
    seaFree(); var cv = document.createElement('canvas'), c, i, x, y, u, X0 = -60, X1 = W + 60, cx = W / 2, A = RB.paint, sand, r; cv.width = Math.round((W + 120) * q); cv.height = Math.round(780 * q); c = cv.getContext('2d'); c.scale(q, q); c.translate(60, 30); c.lineCap = 'round'; c.lineJoin = 'round';
    c.fillStyle = grad(c, -30, 480, [[0, '#6fc3bd'], [0.16, '#3a9aa3'], [0.5, '#1c6175'], [1, '#12465a']]); c.fillRect(X0, -30, W + 120, 780); glow(c, cx - 90, -60, 620, '#d8ffe6', 0.55);
    for (i = 0; i < 620; i++) { x = X0 + sh1(i) * (W + 120); y = -30 + Math.pow(sh1(i * 3), 0.8) * 500; u = 20 + sh1(i * 7) * 70; c.strokeStyle = sh1(i * 5) < 0.5 ? 'rgba(170,232,220,' + (0.05 + 0.1 * (1 - y / 500)).toFixed(3) + ')' : 'rgba(6,40,58,.1)'; c.lineWidth = 3 + sh1(i * 11) * 9; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + u * 0.5, y + (sh1(i * 13) - 0.5) * 12, x + u, y + 3); c.stroke(); }
    // far reefs, then the sunk ship
    [['#2b7383', 408, 46, 3], ['#1f6071', 432, 34, 8]].forEach(function (z, k) { c.fillStyle = z[0]; c.beginPath(); c.moveTo(X0, 520); for (x = X0; x <= X1; x += 14) c.lineTo(x, z[1] - Math.abs(Math.sin((x - cx) * 0.0062 + z[3])) * z[2] - sh1(Math.round((x - cx) / 14) + k * 50) * 9); c.lineTo(X1, 520); c.fill(); if (!k && hulk && hulk.ready) { A.drawArt(c, 'sets/h_hulk', cx + (W > 900 ? 330 : 190), 470, { h: W > 900 ? 330 : 270, tint: '#1f5f70', tintA: 0.52 }); } });
    // the bottom: sand in the light, stones, ripples
    c.fillStyle = grad(c, 440, 750, [[0, '#2f7480'], [0.18, '#5f9488'], [0.5, '#4d7c72'], [1, '#17383e']]); c.beginPath(); c.moveTo(X0, 760); for (x = X0; x <= X1; x += 20) c.lineTo(x, 452 + 10 * Math.sin((x - cx) * 0.009 + 1) + 4 * Math.sin((x - cx) * 0.031)); c.lineTo(X1, 760); c.fill();
    for (i = 0; i < 760; i++) { u = Math.pow(sh1(i * 3 + 1), 0.7); y = 462 + u * 290; x = X0 + sh1(i * 5 + 2) * (W + 120); r = 8 + u * 60 * sh1(i * 7); sand = sh1(i * 9); c.strokeStyle = sand < 0.36 ? 'rgba(190,214,170,' + (0.3 - 0.2 * u).toFixed(2) + ')' : sand < 0.7 ? 'rgba(18,58,62,.3)' : 'rgba(104,150,130,.32)'; c.lineWidth = 1.5 + u * 5 * sh1(i * 11); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + r * 0.5, y - 3 - u * 6, x + r, y + 1); c.stroke(); }
    glow(c, cx, 560, 420, '#c8f0c8', 0.2);
    var W0 = cableWays(cx, fix), rock = function (id, dx, y1, h, f, a) { if (seaArt(id) && seaArt(id).ready) { c.fillStyle = 'rgba(4,24,30,.45)'; c.beginPath(); c.ellipse(cx + dx + h * 0.2, y1 - 2, h * 0.95, h * 0.13, 0, 0, TAU); c.fill(); A.drawArt(c, id, cx + dx, y1, { h: h, flip: !!f, tint: '#174b58', tintA: a || 0.6 }); } };
    rock('world/rock_b', -430, 500, 104, 0, 0.7); rock('world/rock_a', -300, 486, 66, 1, 0.72); rock('world/rock_a', 520, 604, 92, 0, 0.62); rock('world/rock_a', 268, 484, 40, 1, 0.74);
    cableSkin(c, W0[1], 5); cableSkin(c, W0[0], 40);
    if (!fix) { var e0 = W0[0][W0[0].length - 1], e1 = W0[1][0]; c.fillStyle = 'rgba(5,16,18,.42)'; c.beginPath(); c.ellipse(cx, 596, 175, 30, 0, 0, TAU); c.fill(); cableEnd(c, e0[0], e0[1], -0.27, e0[2], 3); cableEnd(c, e1[0], e1[1], PI + 0.25, e1[2], 71); }
    rock('world/rock_a', -600, 742, 150, 0, 0.62); rock('world/rock_b', 640, 760, 190, 1, 0.66); rock('world/rock_a', -238, 742, 84, 1, 0.5); rock('world/rock_a', 262, 744, 66, 0, 0.5);
    for (i = 0; i < 26; i++) { x = cx + (sh1(i * 3) - 0.5) * 1300; y = 640 + sh1(i * 5) * 80; r = 4 + sh1(i * 7) * 10; c.fillStyle = '#0f3138'; c.beginPath(); c.ellipse(x + 2, y + r * 0.4, r * 1.2, r * 0.6, 0, 0, TAU); c.fill(); c.fillStyle = ['#7ba596', '#5b857f', '#93ae93'][i % 3]; c.beginPath(); c.ellipse(x, y, r, r * 0.62, 0, 0, TAU); c.fill(); }
    c.fillStyle = grad(c, 560, 750, [[0, 'rgba(4,20,28,0)'], [1, 'rgba(4,20,28,.62)']]); c.fillRect(X0, 560, W + 120, 190);
    return (seaP = { key: key, cv: cv, ways: W0, lamps: lampsOf(W0) });
  }
  function lampsOf(ways) { var o = []; ways.forEach(function (Q, k) { var L = Q[Q.length - 1][5], i, d, at = k ? 120 : L - 130, n = 0; while (at > 0 && at < L && n < 12) { for (i = 1; i < Q.length && Q[i][5] < at; i++) { } d = Q[Math.min(i, Q.length - 1)]; o.push({ x: d[0] + d[3] * d[2] * (k ? 1 : 1) * -0.98, y: d[1] + d[4] * d[2] * -0.98, q: d, r: d[2], n: n++ }); at += (k ? 1 : -1) * Math.max(46, d[2] * 2.7); } }); return o; }
  function weed(c, x, y, h, t, seed, cols) { var i, k, a, b, X, s; for (k = 0; k < 5; k++) { X = x + (k - 2) * h * 0.09; s = h * (0.6 + 0.4 * sh1(seed + k)); c.fillStyle = cols[k % cols.length]; c.beginPath(); a = []; for (i = 0; i <= 6; i++) { b = i / 6; a.push([X + (Math.sin(t * 1.1 + seed + k + b * 2.4) * 0.16 + (k - 2) * 0.09) * s * b * b * 1.6 + Math.sin(b * 9 + k) * h * 0.02, y - s * b, h * 0.055 * (1 - b * 0.85)]); } for (i = 0; i <= 6; i++) c.lineTo(a[i][0] - a[i][2], a[i][1]); for (i = 6; i >= 0; i--) c.lineTo(a[i][0] + a[i][2], a[i][1]); c.closePath(); c.fill(); } }
  function fish(c, x, y, s, t, col, dir) {
    var A = RB.paint; if (col[0] === '#c98545' && A && A.art && A.art('special/fish_body').ready && A.art('special/fish_tail').ready) { var v = Math.sin(t * 7 + x * 0.02), k = s * 0.72 / 2.4; c.save(); c.translate(x, y); c.scale(dir, 1); c.rotate(v * 0.03); c.save(); c.translate(-44 * k * 2.4, 0); c.scale(1 - 0.22 * Math.abs(v), 1); A.drawArt(c, 'special/fish_tail', 0, 0, { scale: k, rot: v * 0.22, tint: '#2b7383', tintA: 0.12 }); c.restore(); A.drawArt(c, 'special/fish_body', 0, 0, { scale: k, tint: '#2b7383', tintA: 0.12 }); c.restore(); return; }
    var w = Math.sin(t * 7 + x * 0.02) * 0.16; c.save(); c.translate(x, y); c.scale(dir * s, s); c.rotate(w * 0.12); c.fillStyle = col[0]; c.beginPath(); c.moveTo(-30, 0); c.lineTo(-54, -17 + w * 40); c.lineTo(-47, w * 30); c.lineTo(-54, 17 + w * 40); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-6, -15); c.lineTo(8, -27); c.lineTo(20, -13); c.closePath(); c.fill(); c.beginPath(); c.moveTo(-36, 0); c.quadraticCurveTo(-8, -26, 24, -13); c.quadraticCurveTo(40, -5, 42, 2); c.quadraticCurveTo(20, 24, -36, 0); c.fill();
    c.fillStyle = col[1]; c.beginPath(); c.moveTo(-30, 1); c.quadraticCurveTo(0, 20, 40, 3); c.quadraticCurveTo(8, 8, -30, 1); c.fill(); c.strokeStyle = col[2]; c.lineWidth = 4; [-12, 4, 18].forEach(function (z) { c.beginPath(); c.moveTo(z, -14); c.quadraticCurveTo(z + 4, 0, z - 2, 9); c.stroke(); }); disc(c, 32, -4, 4.2, '#f4f0d8'); disc(c, 33, -4, 2.2, '#0c1418'); c.restore();
  }
  function arc(c, x0, y0, x1, y1, a, seed) { [['rgba(120,220,255,' + (0.5 * a).toFixed(2) + ')', 9], ['rgba(240,252,255,' + a.toFixed(2) + ')', 3]].forEach(function (z) { var i, u; c.strokeStyle = z[0]; c.lineWidth = z[1]; c.beginPath(); c.moveTo(x0, y0); for (i = 1; i < 7; i++) { u = i / 7; c.lineTo(lerp(x0, x1, u) + (sh1(seed + i) - 0.5) * 34, lerp(y0, y1, u) + (sh1(seed + i * 9) - 0.5) * 46); } c.lineTo(x1, y1); c.stroke(); }); }
  function undersea(c, S, fix) { c.save(); under(c, S, fix); c.restore(); }
  function under(c, S, fix) {
    var W = S.W, t = S.time, cx = W / 2, m = c.getTransform ? Math.abs(c.getTransform().a) : 1, P = seaPicture(W, clamp(Math.round(m * 20) / 20, 0.5, 1.5), fix), i, x, y, u, a, st, dead = 2.3, on, k;
    c.translate(0, -30); c.drawImage(P.cv, -60, -30, W + 120, 780); c.lineCap = 'round'; c.lineJoin = 'round';
    c.save(); c.globalCompositeOperation = 'lighter'; for (i = 0; i < 5; i++) { x = cx - 420 + i * 190 + Math.sin(t * 0.35 + i * 2) * 26; u = 60 + 40 * sh1(i * 3); a = 0.13 + 0.05 * Math.sin(t * 0.8 + i * 1.7); c.fillStyle = grad(c, -20, 600, [[0, 'rgba(210,255,236,' + a.toFixed(3) + ')'], [1, 'rgba(210,255,236,0)']]); c.beginPath(); c.moveTo(x, -30); c.lineTo(x + u, -30); c.lineTo(x + u * 2.2 - 150, 620); c.lineTo(x - 170, 620); c.closePath(); c.fill(); } c.restore();
    for (i = 0; i < 9; i++) { x = cx - 60 + (i % 5) * 44 - Math.floor(i / 5) * 24 - t * 46 - (W > 900 ? 120 : 40); y = 210 + (i * 37 % 60) + Math.sin(t * 1.3 + i) * 6 - Math.floor(i / 5) * 20; fish(c, x, y, 0.34 + 0.08 * sh1(i), t + i, ['#2d7584', '#7fc0bd', '#1f5c6c'], -1); }
    weed(c, cx - 330, 560, 150, t, 3, ['#1f5a4c', '#2f7a5c', '#174a42']); weed(c, cx + 300, 505, 110, t, 9, ['#1f5a4c', '#36806a']); weed(c, cx + 440, 640, 170, t, 14, ['#1d5145', '#3a8a62', '#256650']);
    // the lamps on the cable show the current: they die from the tear outwards, and come back from the joint
    P.lamps.forEach(function (z) {
      on = fix ? clamp((t - 1.1 - z.n * 0.17) * 5, 0, 1) : clamp((dead - 1.75 + z.n * 0.3 - t) * 7, 0, 1); if (!fix && on > 0 && on < 1) on *= sh1(Math.floor(t * 24) + z.n) < 0.5 ? 0.3 : 1; var r = z.r, q = z.q;
      c.strokeStyle = '#0a1518'; c.lineWidth = r * 0.38; c.beginPath(); c.moveTo(q[0] - q[3] * r * 0.98, q[1] - q[4] * r * 0.98); c.quadraticCurveTo(q[0] + q[4] * r * 0.3, q[1] - q[3] * r * 0.3, q[0] + q[3] * r * 0.7 + q[4] * r * 0.12, q[1] + q[4] * r * 0.7 - q[3] * r * 0.12); c.stroke(); c.strokeStyle = '#3f5254'; c.lineWidth = r * 0.27; c.stroke(); c.strokeStyle = '#7f9a98'; c.lineWidth = r * 0.06; c.stroke();
      disc(c, z.x, z.y - r * 0.12, r * 0.25, '#0a1518'); disc(c, z.x, z.y - r * 0.14, r * 0.19, on > 0.4 ? '#ffd66a' : '#3b4a48'); if (on > 0.05) { disc(c, z.x - r * 0.04, z.y - r * 0.18, r * 0.09, 'rgba(255,250,220,' + on.toFixed(2) + ')'); c.save(); c.globalCompositeOperation = 'lighter'; glow(c, z.x, z.y - r * 0.1, r * 2.8, '#ffb43a', 0.4 * on); glow(c, z.x, z.y, r * 0.8, '#ffe6a0', 0.6 * on); c.restore(); }
    });
    if (fix) {
      u = clamp((t - 0.35) / 0.7, 0, 1); y = 520 - (1 - u * u) * 260; c.fillStyle = '#0b1215'; if (!(RB.paint && RB.paint.drawArt && RB.paint.drawArt(c, 'w4/pc_joint', cx - 98, y - 98, { h: 196 }))) { disc(c, cx, y, 88, '#4a4a54'); disc(c, cx, y, 40, '#43d3e8'); }
      c.save(); c.globalCompositeOperation = 'lighter'; glow(c, cx, y, 170 + 50 * u, '#43f3ff', 0.2 + 0.2 * u + 0.06 * Math.sin(t * 9)); if (t > 1.05) glow(c, cx, y, 420, '#aef6ff', 0.6 * clamp(1.6 - t, 0, 0.55) / 0.55); c.restore();
      if (t > 1 && t < 1.7) for (i = 0; i < 4; i++) arc(c, cx + (i % 2 ? 80 : -80), y - 20 + i * 14, cx + (i % 2 ? 150 : -150), y - 60 + i * 34, 0.9, Math.floor(t * 18) * 5 + i * 40);
    } else {
      st = Math.floor(t * 18); a = t < dead ? 1 : (t > 2.55 && t < 2.7) || (t > 3.1 && t < 3.18) ? 0.7 : 0;
      if (a) { c.save(); c.globalCompositeOperation = 'lighter'; glow(c, cx, 520, 220 + 70 * sh1(st), '#4fc8ea', (0.22 + 0.3 * sh1(st * 3)) * a); glow(c, cx, 520, 60, '#ffffff', 0.55 * a * Math.max(0, sh1(st * 5) - 0.35)); c.restore(); if (sh1(st * 7) < 0.8) arc(c, cx - 28, 500 + sh1(st) * 30, cx + 34, 506 + sh1(st * 2) * 36, a, st * 13); if (sh1(st * 11) < 0.45) arc(c, cx - 30, 520, cx - 10 + sh1(st) * 60, 430 + sh1(st * 3) * 40, 0.8 * a, st * 17); }
      for (i = 0; i < 26; i++) { u = (t * 1.25 + sh1(i * 3)) % 1; if (t - u / 1.25 > dead || t < u / 1.25) continue; x = cx + (sh1(i * 5 + Math.floor(t * 1.25 + sh1(i * 3)) * 7) - 0.5) * 420 * u; y = 515 - Math.sin(u * 2.4) * 150 * sh1(i * 7) + u * u * 120; disc(c, x, y, 3.6 * (1 - u) + 1, i % 3 ? '#ffd27a' : '#fff6d8'); }
    }
    for (i = 0; i < 34; i++) { u = (t * (0.2 + 0.16 * sh1(i)) + sh1(i * 3)) % 1; x = cx + (i < 22 ? (sh1(i * 5) - 0.5) * 150 : (sh1(i * 5) - 0.5) * W) + Math.sin(t * 2.2 + i) * 9; y = (i < 22 ? 500 : 690) - u * (i < 22 ? 520 : 600); k = (2.5 + 9 * sh1(i * 7)) * (0.5 + u * 0.7); c.strokeStyle = 'rgba(214,250,244,.75)'; c.lineWidth = 1.8; c.beginPath(); c.arc(x, y, k, 0, TAU); c.stroke(); c.fillStyle = 'rgba(190,240,236,.14)'; c.fill(); disc(c, x - k * 0.35, y - k * 0.35, k * 0.2, 'rgba(255,255,255,.85)'); }
    x = W > 900 ? cx + 250 - t * 20 : cx + 175 - t * 12; fish(c, x, 372 + Math.sin(t * 1.5) * 6, W > 900 ? 1.7 : 1.3, t, ['#c98545', '#f2cf94', '#7d4526'], -1);
    weed(c, cx - 520, 760, 260, t, 21, ['#0e3a36', '#14493f']); weed(c, cx + 590, 770, 300, t, 27, ['#0e3a36', '#14493f', '#0b2f2f']); if (W < 900) { weed(c, cx - 300, 770, 170, t, 5, ['#0e3a36', '#14493f']); }
  }
  return { draw: undersea, free: seaFree, rnd: sh1 };
  })();
  PAINT.undersea = function (c, S) { SEA.draw(c, S, false); };
  PAINT.undersea_fix = function (c, S) { SEA.draw(c, S, true); };

  // v: {W, base: px per logical unit, oy: px}. cur.film: no fades at the ends, no bars (the cinema has its own), cur.silent: no sounds
  function paintShot(c, cv, cur, v, dt) {
    var sh = cur.sc.shots[cur.i], film = !!cur.film;
    var u = clamp(cur.t / cur.dur, 0, 1), picOn = false;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
    var cine = RB.cine, useCine = !!(cine && sh.cine), rm = !!(cine && cine.reduced());
    var cam = sh.cam || [0, 0, 1, 0, 0, 1], e = ease(rm ? 0.5 : u);
    var cx = lerp(cam[0], cam[3], e), cy = lerp(cam[1], cam[4], e), z = lerp(cam[2], cam[5], e);
    // things that happen inside the shot (the quiet before the hit, then the hit)
    var ats = sh.at || [];
    while (cur.atN < ats.length && cur.t >= ats[cur.atN].t) {
      var ev = ats[cur.atN++];
      if (ev.sfx && !cur.silent) sfx(ev.sfx);
      if (ev.cue && !cur.silent && cine && !scoreApi()) cine.cue(ev.cue);
      if (ev.flash) flashA = Math.max(flashA, ev.flash);
      if (ev.shake) { cur.shake = ev.shake; cur.shT = cur.t; }
      if (ev.impact) cur.impT = cur.t;
    }
    var shk = rm ? 0 : cur.shake * Math.max(0, 1 - (cur.t - cur.shT) * 1.3) * 15;
    var sx = Math.sin(cur.t * 71) * shk * 0.6, sy = Math.sin(cur.t * 93 + 1) * shk * 0.6;
    var base = v.base, S = { W: v.W, t: u, time: cur.t, dt: dt, p: sh.p || {} };
    c.setTransform(base, 0, 0, base, 0, v.oy);
    c.save();
    c.beginPath(); c.rect(0, 0, v.W, H); c.clip();
    nowT = cur.t + cur.i * 7.3;
    if (sh.pic && (c.save(), c.translate(sx, sy), picOn = picDraw(c, cur, sh, v, base), c.restore(), picOn)) { /* painted by the engine of the level films */ }
    else if (useCine) {
      c.translate(sx, sy);
      try { S.dur = cur.dur; S.film = !!cur.film; S.who = sh.line && cur.t > 0.3 && cur.t < cur.dur - 0.9 ? sh.who : null; cine.draw(c, S, sh.cine, base, sh.move || sh.angle || sh.focus || sh.joint ? sh : null); } catch (err) { log(err); }
    } else {
      c.translate(v.W / 2 + sx, H / 2 + sy); c.scale(z, z); c.translate(-v.W / 2 - cx, -H / 2 - cy);
      var painter = PAINT[sh.paint] || PAINT.night_city;
      try { painter(c, S); } catch (err) { log(err); }
      stepParts(dt); drawParts(c);
    }
    c.restore();
    // cuts are hard; only the first and the last shot of a scene fade (sh.fade: seconds of a soft start inside a scene)
    var last = cur.i === cur.sc.shots.length - 1, fin = cur.i === 0 ? (film ? 0 : 0.9) : (sh.fade || (cine ? 0 : 0.3)), fo = last ? (film ? 0 : 0.7) : (sh.fadeOut || 0);
    var fade = Math.max(fin ? clamp(1 - cur.t / fin, 0, 1) : 0, fo ? clamp((cur.t - (cur.dur - fo)) / fo, 0, 1) : 0);
    if (fade > 0) { c.fillStyle = 'rgba(0,0,0,' + fade.toFixed(3) + ')'; c.fillRect(0, 0, v.W, H); }
    if (flashA > 0.01) { c.fillStyle = 'rgba(255,248,230,' + (clamp(flashA, 0, 1) * (rm ? 0.35 : 1)).toFixed(3) + ')'; c.fillRect(0, 0, v.W, H); flashA *= Math.pow(0.02, dt); }
    if (cine && cine.impact && !rm) cine.impact(c, v.W, cur.t - cur.impT, sh.cine);      // two drawn frames of pure contrast on the big hits
    // the lens: vignette, grain and 2.39:1 bars that ease in at the start and out at the end
    var bars = Math.min(cur.i === 0 ? clamp(cur.t / 1.1, 0, 1) : 1, last ? clamp((cur.dur - cur.t) / 0.6, 0, 1) : 1);
    if (film) bars = 0;
    if (cine) cine.lens(c, S, { bars: bars, noBars: film, maxBar: v.oy > 0 ? (cur.sc.tall && !film ? 0.01 : 64) : 96, vig: useCine ? 0.6 : 0.5 });
    else {
      var vg = c.createRadialGradient(v.W / 2, H / 2, H * 0.35, v.W / 2, H / 2, v.W * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
      c.fillStyle = vg; c.fillRect(0, 0, v.W, H);
      c.fillStyle = '#000'; c.fillRect(0, 0, v.W, bars * 64); c.fillRect(0, H - bars * 64, v.W, bars * 64);
    }
    // get the next shot's layers ready, one per frame, so that the cut does not stutter
    var nx = cur.sc.shots[cur.i + 1];
    if (cine && nx && nx.cine && cur.t > 0.5) { try { cine.prepare(nx.cine, v.W, base); } catch (err) { log(err); } }
  }

  // =================================================================== the cinema: a scene drawn into a foreign canvas, without overlay
  // film(id, {canvas, onLine, onCard, silent, keepScore}) → {id, dur, t, ended, step(dt), seek(t), pause(on), stop()}. The picture is always 1280×720 logical units.
  // After the last shot the last picture stays until stop(): step() keeps drawing it. Nothing is saved, nothing is marked as seen.
  var filmCur = null;
  function film(id, o) {
    o = o || {}; var cv = o.canvas, c = cv && cv.getContext ? cv.getContext('2d') : null, sc = live(id, o.ending);
    if (!sc || !c || !HAS_DOM) return null;
    var cur = { id: id, sc: sc, i: -1, t: 0, film: true, silent: !!o.silent, replay: true }, vid = o.silent ? null : id, cuts = [], dur = 0, keep = null, paused = false, dead = false;
    sc.shots.forEach(function (q, i) { cuts[i] = dur; dur += shotDur(q, vid); });
    var tell = function (f, a) { if (typeof f === 'function') { try { f(a); } catch (e) { log(e); } } };
    var draw = function (dt) { try { paintShot(c, cv, cur, { W: 1280, base: cv.width / 1280, oy: (cv.height - cv.width * 0.5625) / 2 }, dt); } catch (e) { log(e); } };
    var enter = function (i, t, seek) {
      var sh = sc.shots[i], ln = lineOf(sh), late = seek && t > 0.4; if (cur.said) tell(o.onLine, null);
      cur.i = i; cur.t = t; cur.dur = shotDur(sh, vid); cur.shake = late ? 0 : sh.shake || 0; cur.shT = 0; cur.atN = 0; cur.impT = sh.impact && !late ? 0 : -9; parts = []; if (seek) flashA = 0;
      if (seek) while (sh.at && cur.atN < sh.at.length && sh.at[cur.atN].t <= t) cur.atN++;
      if (sh.flash && !late) flashA = Math.max(flashA, sh.flash);
      if (!cur.silent) { if (sh.sfx && !late) sfx(sh.sfx); planScore(cur, t, seek, cuts[i] + t); if (RB.soundStory) { if (seek) RB.soundStory.sceneStart(id, sc); RB.soundStory.shot(sh, { dur: cur.dur, t: t, set: sh.set || sc.set, time: sh.time || sc.time, last: i === sc.shots.length - 1 }); } }
      cur.said = !!(ln && T(ln).main); if (cur.said) tell(o.onLine, { who: whoOf(sh, id), text: ln, id: sh.who || null, ep: id }); if (vid) voiceAhead(sc, id, i);
      if (sh.card) { var cd = sh.card, bt = cd.boss ? bossText(cd.boss) : null; tell(o.onCard, { k: cd.k, t: bt ? bt.name : cd.t, s: bt ? bt.title : cd.s, big: !!cd.big, boss: !!cd.boss }); }
    };
    var hold = function () {      // the last picture, kept as it is: the layers are free for the next scene
      if (keep) return; draw(0);
      try { keep = document.createElement('canvas'); keep.width = cv.width; keep.height = cv.height; keep.getContext('2d').drawImage(cv, 0, 0); } catch (e) { keep = null; }
    };
    var ses = {
      id: id, dur: dur, t: 0, ended: false,
      step: function (dt) {
        if (dead) return ses; dt = paused ? 0 : clamp(+dt || 0, 0, 0.1);
        if (ses.ended) { if (keep) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.drawImage(keep, 0, 0, cv.width, cv.height); } return ses; }
        filmCur = cur; cur.t += dt;
        while (cur.t >= cur.dur) {
          if (voiceHolds(cur)) break;
          if (cur.i >= sc.shots.length - 1) { cur.t = cur.dur - 0.001; ses.t = dur; ses.ended = true; hold(); if (cur.said) tell(o.onLine, null); cur.said = false; return ses; }
          enter(cur.i + 1, Math.min(cur.t - cur.dur, 0.1), false);
        }
        ses.t = cuts[cur.i] + Math.min(cur.t, cur.dur); draw(dt); return ses;
      },
      seek: function (t) {
        if (dead) return ses; t = clamp(+t || 0, 0, Math.max(0, dur - 0.05)); var i = cuts.length - 1; while (i > 0 && cuts[i] > t) i--;
        ses.ended = false; keep = null; if (!cur.silent) stopSpeech(); enter(i, t - cuts[i], true); return ses.step(0);
      },
      pause: function (on) { paused = !!on; var A = scoreApi(); if (!cur.silent && A && A.pause) { try { A.pause(paused); } catch (e) { log(e); } } if (!cur.silent && RB.soundStory) RB.soundStory.pause(paused); return ses; },
      stop: function () {
        if (dead) return; dead = true; keep = null; if (cur.said) tell(o.onLine, null);
        if (filmCur === cur) { filmCur = null; parts = []; flashA = 0; if (!o.keepScore && RB.cine) { try { RB.cine.free(); } catch (e) { } } }
        if (!cur.silent && RB.soundStory) RB.soundStory.sceneEnd(id, { skipped: !ses.ended });
        if (!cur.silent && !o.keepScore) stopScore();
      }
    };
    parts = []; flashA = 0; if (!cur.silent && RB.soundStory) RB.soundStory.sceneStart(id, sc); enter(0, 0, false); filmCur = cur;
    return ses;
  }
  // builds one layer of the first picture of a scene per call → true when all are there. Only does something while the running film is in its last shot
  function filmPrepare(id, canvas) {
    var sc = live(id), sh = sc && sc.shots[0], L = RB.storyLevels;
    if (sh && sh.pic && canvas && L && L.filmPrepare) { if (filmPrepare.id !== id) { filmPrepare.id = id; if (!PICS.art.done && L.addArt) { PICS.art.done = 1; L.addArt(PICS.art); } L.filmPrepare(picEp(id), canvas); } return true; }
    if (!sh || !sh.cine || !RB.cine || !canvas) return true;
    if (filmCur && filmCur.i < filmCur.sc.shots.length - 1) return false;
    try { return RB.cine.prepare(sh.cine, 1280, canvas.width / 1280) !== false; } catch (e) { log(e); return true; }
  }

  // =================================================================== main-loop hook
  function frame(dt) {
    dt = clamp(+dt || 0, 0, 0.1); if (story.cur && story.cur.still) dt = 0;      // the volume panel is open (ui.js)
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
      if (picS && !cur.i && cur.t < 0.1 && cur.sc && cur.sc.shots[0].pic && num0(cur.wait) < 8 && !picS.ses.ready()) { cur.wait = num0(cur.wait) + dt; dt = 0; }      // the first picture is still on its way
      cur.t += dt;
      // subtitles fade in as a whole; the help line follows a moment later
      if (cur.typed < cur.text.length && cur.t > 0.9) { cur.typed = cur.text.length; dom.help.classList.add('vis'); }
      try { renderShot(dt); } catch (e) { log(e); }
      if (story.cur === cur && cur.t >= cur.dur && !voiceHolds(cur) && !(picS && cur.t < cur.dur + 5 && cur.sc && (cur.sc.shots[cur.i + 1] || {}).pic && !picS.ses.nextReady())) nextShot(cur.t - cur.dur);
    }
    if (story.cafeOpen) cafeFrame(dt);
  }
  function holding() { return !!story.cur; }
  // the picture stands still while the volume panel is open; a recorded line goes on where it stopped, a line of the browser voice ends
  function still(on) {
    var I = RB.italian; if (!on && I && I.pauseSpeak) I.pauseSpeak(false); if (!story.cur) return false; story.cur.still = !!on;
    if (on && !(I && I.pauseSpeak && I.pauseSpeak(true))) stopSpeech(); return true;
  }

  // =================================================================== game hooks
  // core.startLevel: chapter intro (+ prologue / café intro) first, then cb starts the ride
  function beforeLevel(def, cb) {
    if (!def || !canPlay()) return false;
    var ids = [], firsts = chapterFirsts();
    if (def.id === 'sliema' && !isSeen('prologue')) ids.push('prologue');
    var chId = firsts[def.id];
    if (chId && sceneOpen(chId) && !isSeen(chId)) ids.push(chId);
    if (def.id === 'gzira' && !isSeen('cafe_intro') && !(RB.places && RB.places.met('cafe'))) ids.push('cafe_intro');      // the barista has already told it on the road (places.js)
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
    if (def.id === 'cuore_arca' && sceneOpen('finale3') && !isSeen('finale3')) ids.push('finale3');         // v13: the end of world 3
    if (def.id === 'cuore_arca' && sceneOpen('frattura') && !isSeen('frattura')) ids.push('frattura');      // … and all clocks stop → world 4
    if (def.id === 'cuore_tempo' && sceneOpen('finale4') && (!isSeen('finale4') || endings().some(function (q) { return q.id === endingFresh() && !q.open; }))) ids.push('finale4');
    if (!ids.length) for (var sid in EXT) {      // one side story per finished ride
      var x = EXT[sid];
      if (x.trigger || !x.after || isSeen(sid) || !sceneOpen(sid) || (x.boss && /_(intro|defeat)$/.test(sid))) continue;
      if (x.after === def.id || BOSS_LEVEL[x.after] === def.id) { ids.push(sid); break; }
    }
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
    play: L3('Gioca e vinci', 'Spielen & gewinnen', 'Juega y gana'),
    playSub: L3('Piccoli giochi al tavolo: in palio ci sono rottami', 'Kleine Spiele am Tisch: Zu gewinnen gibt es Schrott', 'Pequeños juegos en la mesa: se gana chatarra'),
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
    var sub = !open ? L3('Si apre a Mdina', 'Öffnet in Mdina', 'Se abre en Mdina')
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
    if (!cafeUnlocked()) { toast(L3('Ancora chiuso. Lo scopri durante la tappa: Mdina', 'Noch geschlossen. Du lernst es auf dieser Etappe kennen: Mdina', 'Todavía cerrado. Lo descubres en esta etapa: Mdina'), { kind: 'info' }); return false; }
    if (!cafeVisited()) { if (RB.game && RB.game.go) RB.game.go('briefing', { levelId: 'gzira' }); return true; }
    return openCafe();
  }
  function openCafe(met) {
    if (!HAS_DOM || !cafeEl()) return false;
    if (met !== true && !story.cur && canPlay()) for (var id in EXT) {      // a one-time scene at the café door
      var x = EXT[id], lv = RB.save && RB.save.levels && RB.save.levels[x.after];
      if (x.trigger === 'cafe' && !isSeen(id) && sceneOpen(id) && (!x.after || (lv && lv.done))) { start(id, function () { openCafe(true); }); return true; }
    }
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
    stopSpeech(); if (RB.cafeArt && RB.cafeArt.release) RB.cafeArt.release();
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
      if (RB.casino && typeof RB.casino.open === 'function') h += btn('play', CAFE_TXT.play, CAFE_TXT.playSub, 'btn-cyan');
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
    if (act === 'play') { try { if (RB.casino && RB.casino.open) RB.casino.open(); } catch (e) { log(e); } return; }
    if (act === 'music') { cafe.music = !cafe.music; renderCafePanel(); return; }
    if (act === 'story') { openReplay(); return; }
    if (act === 'ride') { closeCafe(); if (RB.game && RB.game.go) RB.game.go('briefing', { levelId: 'gzira' }); return; }
  }
  function cafeFrame(dt) {
    if (!cafe.ctx || !cafe.cv) return;
    cafe.t += dt;
    var v = fit(cafe.cv), c = cafe.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#1a120c'; c.fillRect(0, 0, cafe.cv.width, cafe.cv.height);
    c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);       // the painted room (cafe-art.js); without it the drawing below
    if (RB.cafeArt && RB.cafeArt.draw(c, v.cw, v.ch, cafe.t, { live: cafe.music, cup: cafe.cup > 0, calm: !!(RB.paint && RB.paint.reduced && RB.paint.reduced()) })) {
      var tall = v.ch > v.cw, fl = cafe.music && RB.cafeArt.spot ? RB.cafeArt.spot(tall ? 'cup' : 'floor') : null; if (fl && tall) fl = { x: fl.x - 34 * fl.s, y: fl.y + 4 * fl.s, s: fl.s * 0.62 }; if (fl) { c.save(); c.translate(fl.x, fl.y); c.scale(fl.s, fl.s); try { tungCameo(c, 0, 0, cafe.t); } catch (e) { log(e); } c.restore(); }
      return;
    }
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
    { t: L3('Mondo 4 · Malta nel Tempo', 'Welt 4 · Malta in der Zeit', 'Mundo 4 · Malta en el Tiempo'), ids: ['frattura'], w4: true },
    { t: L3('Capitolo X · Il Grande Assedio', 'Kapitel X · Die Große Belagerung', 'Capítulo X · El Gran Asedio'), ids: ['ch10', 'boss_basilisco_intro', 'boss_basilisco_defeat'], w4: true },
    { t: L3('Capitolo XI · Malta 3000', 'Kapitel XI · Malta 3000', 'Capítulo XI · Malta 3000'), ids: ['ch11', 'boss_nonna3000_intro', 'boss_nonna3000_defeat'], w4: true },
    { t: L3('Capitolo XII · L\'Orologio del Diavolo', 'Kapitel XII · Die Uhr des Teufels', 'Capítulo XII · El Reloj del Diablo'), ids: ['ch12', 'boss_orologiaio_intro', 'boss_orologiaio_defeat', 'finale4'], w4: true },
    { t: L3('Extra · Tung Tung Sahur', 'Extra · Tung Tung Sahur', 'Extra · Tung Tung Sahur'), ids: ['sahur_ultra', 'punished'], seenOnly: true }
  ];
  function seenOk(id) { return isSeen(id) || !!story.allUnlocked; }
  function visibleGroups() { var on = w3On(), on4 = w4On(); return GROUPS.filter(function (g) { return (!g.w3 || on) && (!g.w4 || on4); }); }
  function visibleOrder() { return ORDER.filter(worldOn); }
  // scenes from other files (story-side.js): opts {after: level id or boss id, group: {it,de,es}, world: 1..4, boss, trigger: 'cafe'}
  function register(id, kind, title, shots, opts) {
    if (!id || !shots || !shots.length) return false;
    opts = opts || {};
    EXT[id] = opts;
    scene(id, kind || 'side', title, shots);
    var gt = opts.group || L3('Storie di Malta', 'Geschichten aus Malta', 'Historias de Malta'), g = GROUPS.filter(function (q) { return q.t.it === gt.it; })[0];
    if (!g) { g = { t: gt, ids: [], w3: opts.world === 3, w4: opts.world === 4 }; GROUPS.splice(GROUPS.length - 1, 0, g); }
    if (g.ids.indexOf(id) < 0) g.ids.push(id);
    return true;
  }
  function registerPainter(name, fn) { if (name && typeof fn === 'function') PAINT[name] = fn; }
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
        else if (act === 'play') { var id = a.getAttribute('data-id'); if (sceneOpen(id) && seenOk(id)) start(id, null, { replay: true, ending: a.getAttribute('data-end') || undefined }); }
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
          (ok ? pairHTML(sc.title, 'b') : '<b>? ? ?</b>') + '</span></button>' + (id === 'finale4' && ok ? endingCards() : '');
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
  // =================================================================== STAGING (needs cine.js; without it every scene keeps its old pictures)
  // World 4: the scenes themselves. Each shot has an old-style painter as fallback.
  scene('frattura', 'chapter', L3('La Frattura', 'Der Riss', 'La Fractura'), [
    { d: 4.6, paint: 'sky', p: { kind: 'dawn', sea: true, settle: true }, who: 'rider',
      line: L3('Non riesco a dormire, perché domattina arriva la nave di Mila. Ma cosa le dico?', 'Ich kann nicht schlafen, weil Milas Schiff morgen früh ankommt. Was soll ich ihr bloß sagen?', 'No puedo dormir, porque mañana por la mañana llega el barco de Mila. ¿Qué le voy a decir?') },
    { d: 3.6, paint: 'under', p: { kind: 'lake' }, who: 'rider',
      line: L3('Ġużè, ma perché questa chiesa ha due orologi?', 'Ġużè, warum hat diese Kirche eigentlich zwei Uhren?', 'Ġużè, ¿por qué tiene dos relojes esta iglesia?') },
    { d: 5.0, paint: 'night_city', p: { on: true }, who: 'guze', sfx: 'radio',
      line: L3('Solo uno va bene. L\'altro segna apposta l\'ora sbagliata, per confondere il diavolo.', 'Nur eine geht richtig. Die andere zeigt absichtlich die falsche Zeit, um den Teufel zu verwirren.', 'Solo uno va bien. El otro marca mal la hora a propósito, para confundir al diablo.') },
    { d: 2.4, paint: 'night_city', p: { on: false }, who: 'rider',
      line: L3('Che strano, adesso quello giusto si è fermato, e quello sbagliato va all\'indietro!', 'Komisch, jetzt ist die richtige stehen geblieben, und die falsche läuft rückwärts!', '¡Qué raro, ahora el bueno se ha parado y el otro va hacia atrás!') },
    { d: 3.0, paint: 'night_city', p: { off: true }, who: 'nonna', sfx: 'radio',
      line: L3('Tesoro, si è fermato anche il mio orologio in cucina, e fuori, sul mare, all\'improvviso c\'è un gran silenzio!', 'Schatz, meine Küchenuhr ist auch stehen geblieben, und draußen auf dem Meer ist es auf einmal ganz still!', 'Cariño, ¡mi reloj de cocina también se ha parado, y fuera, en el mar, de repente hay un silencio total!') },
    { d: 3.2, paint: 'nonna', who: 'rider',
      line: L3('Ġużè, si sta aprendo la strada! Sotto girano degli ingranaggi enormi!', 'Ġużè, die Straße geht auf! Darunter drehen sich lauter Zahnräder!', '¡Ġużè, se está abriendo la calle! ¡Debajo giran unos engranajes enormes!') },
    { d: 3.6, paint: 'sky', p: { kind: 'storm', isles: 2 }, who: 'rider',
      line: L3('Oh no, sto cadendo di nuovo!', 'Oh nein, ich falle schon wieder!', '¡Ay, no, me caigo otra vez!') },
    { d: 3.2, paint: 'sky', p: { kind: 'isole', fly: true, isles: 3 }, who: 'rider',
      line: L3('Ahi! Da dove è spuntato questo muro enorme?', 'Aua! Wo kommt denn auf einmal diese riesige Mauer her?', '¡Ay! ¿De dónde ha salido de repente esta muralla enorme?'),
      card: { k: L3('MONDO 4', 'WELT 4', 'MUNDO 4'), t: L3('MALTA NEL TEMPO', 'MALTA IN DER ZEIT', 'MALTA EN EL TIEMPO'), big: true } }
  ]);
  scene('ch10', 'chapter', L3('Capitolo X: Il Grande Assedio', 'Kapitel X: Die Große Belagerung', 'Capítulo X: El Gran Asedio'), [
    { d: 5.4, paint: 'boss', p: { type: 'boss_cavaliere', mode: 'bg' }, who: 'guze', sfx: 'radio',
      line: L3('Ti sento malissimo! Ma dove sei?', 'Ich höre dich kaum noch! Wo bist du denn?', '¡Te oigo fatal! ¿Dónde estás?'),
      card: { k: L3('CAPITOLO X', 'KAPITEL X', 'CAPÍTULO X'), t: L3('IL GRANDE ASSEDIO', 'DIE GROSSE BELAGERUNG', 'EL GRAN ASEDIO'), big: true } },
    { d: 3.6, paint: 'boss', p: { type: 'boss_basilisco', mode: 'bg' }, who: 'rider',
      line: L3('Non ne ho idea! Qui è pieno di soldati che marciano con delle vecchie armature.', 'Keine Ahnung! Hier marschieren lauter Soldaten in alten Rüstungen herum.', '¡Ni idea! Esto está lleno de soldados que marchan con armaduras antiguas.') },
    { d: 1.8, paint: 'boss', p: { type: 'boss_basilisco', mode: 'bg' }, who: 'rider',
      line: L3('A ogni passo fanno uno strano rumore di latta.', 'Bei jedem Schritt klappern sie ganz komisch.', 'A cada paso hacen un ruido rarísimo.') },
    { d: 3.8, paint: 'convoy', who: 'guze', sfx: 'radio',
      line: L3('Vecchie armature? Magari stanno facendo una festa!', 'Alte Rüstungen? Vielleicht feiern die da gerade ein Fest!', '¿Armaduras antiguas? ¡A lo mejor están celebrando una fiesta!') },
    { d: 3.6, paint: 'boss', p: { type: 'boss_basilisco', mode: 'pose', sil: true, noHero: true }, who: 'rider',
      line: L3('Non credo proprio. In mare ci sono tantissime vecchie navi da guerra!', 'Das glaube ich nicht. Auf dem Meer liegen ganz viele alte Kriegsschiffe!', 'No lo creo. ¡En el mar hay muchísimos barcos de guerra antiguos!') },
    { d: 3.6, paint: 'workshop', who: 'rider',
      line: L3('Laggiù, vicino alla torre, c\'è un cannone con i denti. Non mi sembra molto simpatico!', 'Da hinten am Turm steht eine Kanone mit Zähnen. Die sieht nicht gerade freundlich aus!', 'Allí, junto a la torre, hay un cañón con dientes. ¡No tiene pinta de ser muy simpático!') },
    { d: 3.6, paint: 'workshop', who: 'guze', sfx: 'radio',
      line: L3('Allora stai lontano da quel coso! Passa per la porta della città e chiedi a qualcuno dove sei.', 'Dann bleib lieber weg davon! Fahr durch das Stadttor und frag jemanden, wo du bist.', '¡Entonces no te acerques! Entra por la puerta de la ciudad y pregúntale a alguien dónde estás.') }
  ]);
  scene('ch11', 'chapter', L3('Capitolo XI: Malta 3000', 'Kapitel XI: Malta 3000', 'Capítulo XI: Malta 3000'), [
    { d: 5.4, paint: 'night_city', p: { on: true }, who: 'rider',
      line: L3('Dietro il cannone c\'era una porta, e adesso sono di nuovo da un\'altra parte!', 'Hinter der Kanone war eine Tür, und jetzt bin ich schon wieder ganz woanders!', 'Detrás del cañón había una puerta, ¡y ahora estoy otra vez en otro sitio!'),
      card: { k: L3('CAPITOLO XI', 'KAPITEL XI', 'CAPÍTULO XI'), t: 'MALTA 3000', big: true } },
    { d: 3.8, paint: 'cafe_int', who: 'guze', sfx: 'radio',
      line: L3('Di nuovo? Com\'è lì?', 'Schon wieder? Wie sieht es denn da aus?', '¿Otra vez? ¿Cómo es aquello?') },
    { d: 1.8, paint: 'hero', p: { ride: true }, who: 'rider',
      line: L3('Ci sono grattacieli enormi dappertutto, e le macchine volano!', 'Überall stehen riesige Hochhäuser, und die Autos fliegen einfach durch die Luft!', 'Hay rascacielos enormes por todas partes, ¡y los coches vuelan!') },
    { d: 4.0, paint: 'boss', p: { type: 'boss_nonna3000', mode: 'pose', sil: true, noHero: true }, who: 'rider',
      line: L3('Uno strano cameriere mi ha appena portato uno stufato in polvere. Non sa di niente!', 'Ein komischer Kellner hat mir gerade Eintopf als Pulver gebracht. Der schmeckt nach gar nichts!', 'Un camarero muy raro me acaba de traer un guiso en polvo. ¡No sabe a nada!') },
    { d: 3.4, paint: 'nonna', who: 'rider',
      line: L3('Laggiù c\'è un robot gigantesco che è identico a Nonna!', 'Da hinten steht eine riesige Maschine, die sieht genauso aus wie Nonna!', '¡Allí al fondo hay una máquina gigante que es igualita a Nonna!') },
    { d: 3.4, paint: 'nonna', who: 'nonna', sfx: 'radio',
      line: L3('Come, scusa? Un robot con i miei occhiali? Scopri subito chi l\'ha costruito!', 'Wie bitte? Eine Maschine mit meiner Brille? Finde sofort heraus, wer die gebaut hat!', '¿Perdona? ¿Una máquina con mis gafas? ¡Averigua ahora mismo quién la ha construido!') }
  ]);
  scene('ch12', 'chapter', L3('Capitolo XII: L\'Orologio del Diavolo', 'Kapitel XII: Die Uhr des Teufels', 'Capítulo XII: El Reloj del Diablo'), [
    { d: 5.6, paint: 'under', p: { kind: 'hypo' }, who: 'rider',
      line: L3('Adesso ho capito: è l\'Orologiaio che ha costruito i soldati e i robot, ed è stato lui a fermare il tempo.', 'Jetzt verstehe ich es: Der Uhrmacher hat die Soldaten und die Roboter gebaut, und er hat auch die Zeit angehalten.', 'Ahora lo entiendo: fue el Relojero quien construyó los soldados y los robots, y también quien paró el tiempo.'),
      card: { k: L3('CAPITOLO XII', 'KAPITEL XII', 'CAPÍTULO XII'), t: L3('L\'OROLOGIO DEL DIAVOLO', 'DIE UHR DES TEUFELS', 'EL RELOJ DEL DIABLO'), big: true } },
    { d: 3.8, paint: 'under', p: { kind: 'hypo' }, who: 'rider',
      line: L3('Da bambino è arrivato al porto con un\'ora di ritardo, e la nave di sua madre era già partita.', 'Als Kind ist er eine Stunde zu spät zum Hafen gekommen, und da war das Schiff seiner Mutter schon weg.', 'De niño llegó al puerto una hora tarde, y el barco de su madre ya se había ido.') },
    { d: 2.8, paint: 'under', p: { kind: 'hypo' }, who: 'guze', sfx: 'radio',
      line: L3('Poverino! Ecco perché ferma il tempo. Però così la nave di Mila non arriverà mai.', 'Der Arme! Deshalb hält er also die Zeit an. Aber so kommt Milas Schiff nie bei uns an.', '¡Pobre! Por eso para el tiempo. Pero así el barco de Mila no llegará nunca.') },
    { d: 3.6, paint: 'boss', p: { type: 'boss_orologiaio', mode: 'pose', sil: true, noHero: true }, who: 'rider',
      line: L3('Appunto, per questo devo parlargli. I soldati di latta e i robot vogliono aiutarmi.', 'Genau, deshalb muss ich mit ihm reden. Die Blechsoldaten und die Roboter wollen mir dabei helfen.', 'Exacto, por eso tengo que hablar con él. Los soldados de hojalata y los robots quieren ayudarme.') },
    { d: 3.8, paint: 'nonna', who: 'nonna', sfx: 'radio',
      line: L3('Prima però torna a casa, tesoro! Ti tengo in caldo lo stufato.', 'Komm aber erst mal nach Hause, Schatz! Ich halte dir den Eintopf warm.', '¡Pero primero vuelve a casa, cariño! Te guardo el guiso caliente.') }
  ]);
  scene('finale4', 'ending', L3('Finale: Malta nel Tempo', 'Finale: Malta in der Zeit', 'Final: Malta en el Tiempo'), [
    { d: 3.6, paint: 'under', p: { kind: 'hypo', calm: true }, who: 'nonna', sfx: 'radio',
      line: L3('Sentite? Gli orologi fanno di nuovo tic tac! Venite tutti a tavola!', 'Hört ihr das? Die Uhren ticken wieder! Kommt alle zu Tisch!', '¿Lo oís? ¡Los relojes vuelven a hacer tictac! ¡Todos a la mesa!') },
    { d: 2.8, paint: 'night_city', p: { on: true }, who: 'rider',
      line: L3('Guardate, al porto sta arrivando la nave di Mila!', 'Schaut mal zum Hafen, da kommt Milas Schiff!', '¡Mirad, al puerto está llegando el barco de Mila!') },
    { d: 4.4, paint: 'sea_dawn', who: 'rider',
      line: L3('Mila, mi dispiace tanto per il nostro litigio.', 'Mila, es tut mir so leid, dass wir uns gestritten haben.', 'Mila, siento mucho que nos peleáramos.') },
    { d: 3.6, paint: 'cafe_int', who: 'mila',
      line: L3('Anche a me! Sono così felice di essere qui con te.', 'Mir auch! Ich bin so froh, dass ich jetzt bei dir bin.', '¡Yo también! Me alegro tanto de estar aquí contigo.') },
    { d: 3.4, paint: 'brake', p: { fixed: true }, who: 'nonna', sfx: 'radio',
      line: L3('Accomodatevi, ce n\'è per tutti, anche per chi fino a ieri litigava con noi!', 'Setzt euch, hier ist genug für alle da, auch für die, mit denen wir uns gestern noch gestritten haben!', 'Sentaos, que hay para todo el mundo, ¡también para los que ayer aún se peleaban con nosotros!') },
    { d: 4.4, paint: 'cafe_ext', p: { evening: true, people: true, bike: true }, who: 'nonna', sfx: 'radio',
      line: L3('Vieni anche tu, Ġan! Ti ho tenuto in caldo un piatto.', 'Komm du auch, Ġan! Ich habe dir einen Teller warm gehalten.', '¡Ven tú también, Ġan! Te he guardado un plato caliente.') },
    { d: 3.2, paint: 'nonna', who: 'gan',
      line: L3('Grazie! È bello quando qualcuno ti aspetta.', 'Danke! Es ist schön, wenn jemand auf einen wartet.', '¡Gracias! Es bonito que alguien te espere.') },
    { d: 3.4, paint: 'fireworks', who: 'rider',
      line: L3('Oggi non vado più da nessuna parte. Resto qui con voi.', 'Heute fahre ich nirgendwo mehr hin. Ich bleibe hier bei euch.', 'Hoy ya no voy a ninguna parte. Me quedo aquí con vosotros.') },
    { d: 3.6, paint: 'night_city', p: { on: true }, who: 'guze', sfx: 'radio',
      line: L3('Guardate, è mezzanotte e un minuto. Gli orologi funzionano di nuovo!', 'Schaut mal, es ist eine Minute nach Mitternacht. Die Uhren laufen wieder!', 'Mirad, son las doce y un minuto. ¡Los relojes vuelven a funcionar!'),
      card: { k: L3('MONDO 4 · FINALE', 'WELT 4 · FINALE', 'MUNDO 4 · FINAL'), t: L3('FINE', 'ENDE', 'FIN'), big: true } }
  ]);

  // at most 60 % of the shots move: the least needed movements in the middle of a scene become quiet pictures
  function calm(list) {
    var order = ['push', 'pan', 'crab', 'tiltup', 'track', 'pull', 'tiltdown', 'crane'], n = list.filter(function (q) { return q.move; }).length, max = Math.floor(list.length * 0.6), i, k;
    for (k = 0; k < order.length && n > max; k++) for (i = list.length - 2; i > 0 && n > max; i--) if (list[i].move === order[k]) { list[i].move = null; if (list[i].cine && !list[i].cine.cam) list[i].cine.cam = [0, 0, 1, 0, 0, 1.025]; n--; }
  }
  // new pictures for a scene. {from: n} keeps text, speaker and card of old shot n; without it the shot has no words
  function stage(id, list) {
    var sc = SCENES[id]; if (!RB.cine || !sc) return;
    var old = sc.shots, prev = old[0];
    sc.shots = list.map(function (q) {
      var o = q.from != null ? old[q.from] : null, out = {}, k;
      if (o) { for (k in o) out[k] = o[k]; delete out.shake; delete out.flash; delete out.cue; prev = o; } else { out.line = ''; out.paint = prev.paint; out.p = prev.p; }
      for (k in q) if (k !== 'from') out[k] = q[k];
      return out;
    });
    calm(sc.shots);
  }
  if (RB.cine) (function () {
    function mixin(a, b) { for (var k in b || {}) a[k] = b[k]; return a; }
    var hero = function (x, y, s, o) { return [0.9, 'rider', mixin({ x: x, y: y, s: s }, o)]; };
    var boss = function (d, type, x, y, s, o) { return [d, 'boss', mixin({ type: type, x: x, y: y, s: s }, o)]; };
    var VIO = '#a864ff';

    // ---- bosses: colossus in the haze → closer → the detail → the eye → quiet → the whole monster from below
    var BC = {
      boss_pescatore: { pal: 'dawn', light: { x: 0.24, y: 440, r: 40 }, bg: [[0.12, 'cliff', { side: 1, w: 0.42, y: 540, top: 210 }], [0.3, 'sea', { y: 520, glit: 1 }]], gr: [0.7, 'dunes', { y: 606, h: 34, n: 4 }], u: [-3.6, -3.1], ds: 150, r: [0.6, 668, 74], fx: { dust: 24, wind: 40 }, mood: 'dread' },
      boss_rottame: { pal: 'red', light: { x: 0.22, y: 420, r: 34 }, bg: [[0.1, 'scrap', { y: 540, h: 330, seed: 4 }], [0.35, 'smoke', { x: 0.82, y: 540, n: 14, h: 460, w: 70 }]], gr: [0.7, 'scrap', { y: 650, h: 90, n: 6 }], u: [-4.4, -6.3], ds: 135, r: [0.62, 668, 54], fx: { embers: 26, dust: 20 }, mood: 'dread' },
      boss_cavaliere: { pal: 'night', light: { x: 0.2, y: 190, r: 30 }, stars: 0.8, bg: [[0.12, 'bastion', { x: 0.36, w: 0.8, top: 170, y: 600, gard: 1 }], [0.3, 'fire', { x: 0.46, y: 380, s: 26 }], [0.3, 'fire', { x: 0.88, y: 380, s: 26 }]], gr: [0.7, 'floor', { y: 600, slabs: 1, sheen: 1 }], u: [0.35, -5.9], ds: 200, r: [0.62, 690, 88], fx: { dust: 20, embers: 12 }, mood: 'dread' },
      boss_tempesta: { pal: 'storm', light: { x: 0.3, y: 330, r: 0 }, bg: [[0.1, 'stormclouds', { y: 210, s: 210 }], [0.25, 'lightning', { x: 0.24, per: 2.1 }], [0.3, 'dunes', { y: 570, h: 50 }]], gr: [0.7, 'dunes', { y: 616, h: 34 }], u: [-0.1, -6.7], ds: 210, r: [0.6, 880, 82], fx: { sand: 40, wind: 260 }, mood: 'dread' },
      boss_gigante: { pal: 'dusk', light: { x: 0.24, y: 420, r: 44 }, bg: [[0.12, 'megaliths', { x: 0.42, y: 580, s: 1.25, door: 0.72 }]], gr: [0.7, 'dunes', { y: 612, h: 44 }], u: [0.4, -8.4], ds: 170, r: [0.68, 740, 74], fx: { dust: 30, wind: 30 }, mood: 'dread' },
      boss_corsaro: { pal: 'red', light: { x: 0.2, y: 430, r: 50 }, bg: [[0.1, 'cranes', { x: 0.42, y: 540, s: 1.5 }], [0.2, 'sea', { y: 520, glit: 1 }], [0.4, 'smoke', { x: 0.88, y: 520, n: 16, h: 480, w: 90 }]], gr: [0.7, 'floor', { y: 604, sheen: 1 }], u: [1.2, -12.1], ds: 120, r: [0.62, 690, 47], fx: { embers: 34, dust: 20 }, mood: 'dread' },
      boss_treno: { pal: 'war', light: { x: 0.22, y: 340, r: 0 }, bg: [[0.12, 'tunnel', { x: 0.24, y: 340 }]], gr: [0.7, 'floor', { y: 612, rubble: 1 }], u: [-6.4, -3.5], ds: 150, r: [0.62, 664, 66], fx: { dust: 22, embers: 18 }, mood: 'dread' },
      boss_elefante: { pal: 'bone', light: { x: 0.24, y: 200, r: 0 }, bg: [[0.12, 'ribs', { x: 0.62, y: 590, s: 1.35 }], [0.3, 'cave', { y: 120, st: 130 }]], gr: [0.7, 'floor', { y: 606, rubble: 1 }], u: [-2.6, -4.9], ds: 190, r: [0.62, 690, 96], fx: { dust: 30, shafts: { n: 4, a: 0.2, spread: 0.6 } }, mood: 'dread' },
      boss_regina: { pal: 'lake', light: { x: 0.6, y: 420, r: 0 }, bg: [[0.12, 'cave', { y: 170, veins: 1, st: 160 }], [0.3, 'sea', { y: 560, glit: 1 }]], gr: [0.7, 'floor', { y: 624, rubble: 1 }], u: [0, -9.1], ds: 190, r: [0.6, 1010, 92], fx: { embers: 40, dust: 14 }, mood: 'dread' },
      boss_gabbiere: { pal: 'cloud', light: { x: 0.22, y: 250, r: 40 }, bg: [[0.1, 'isles', { list: [[0.3, 330, 0.7], [0.9, 250, 0.9]] }], [0.25, 'clouds', { y: 590, s: 110 }], [0.3, 'birds', { x: 0.2, y: 250, n: 9 }]], gr: [0.7, 'floor', { y: 610 }], u: [-2.6, -18.3], ds: 130, r: [0.62, 836, 36], fx: { dust: 12, wind: 90 }, mood: 'dread' },
      boss_gladiatori: { pal: 'storm', light: { x: 0.28, y: 300, r: 0 }, bg: [[0.1, 'stormclouds', { y: 260, s: 230 }], [0.3, 'lightning', { x: 0.8, per: 1.9 }], [0.3, 'clouds', { y: 620, s: 110 }]], gr: [0.7, 'floor', { y: 616 }], u: [-5.2, -8.1], ds: 150, r: [0.6, 980, 66], fx: { rain: 90, wind: 200 }, mood: 'dread' },
      boss_ammiraglio: { pal: 'ash', light: { x: 0.76, y: 360, r: 0 }, bg: [[0.12, 'hangar', {}]], gr: [0.7, 'floor', { y: 610, slabs: 1, sheen: 1 }], u: [-2.8, -15.0], ds: 150, r: [0.6, 826, 46], fx: { embers: 36, dust: 14, shafts: { n: 3, a: 0.14, spread: 0.7 } }, mood: 'dread' },
      boss_basilisco: { pal: 'siege', light: { x: 0.24, y: 400, r: 48 }, bg: [[0.1, 'bastion', { x: 0.44, w: 0.7, top: 230, y: 600, gard: 1 }], [0.3, 'army', { x: 0.02, y: 590, s: 7, n: 16 }]], gr: [0.7, 'dunes', { y: 612, h: 40 }], u: [-7.3, -7.2], ds: 130, r: [0.66, 676, 60], fx: { dust: 34, wind: 50, embers: 10 }, mood: 'march' },
      boss_nonna3000: { pal: 'future', light: { x: 0.26, y: 300, r: 0 }, bg: [[0.12, 'kitchen3000', {}]], wide: [[0.1, 'towers', { y: 640, n: 10 }], [0.25, 'traffic', { y: 300 }]], gr: [0.7, 'floor', { y: 612, sheen: 1 }], u: [-0.3, -13.5], ds: 130, r: [0.64, 810, 42], fx: { flour: 40, dust: 10 }, mood: 'comic' },
      boss_orologiaio: { pal: 'clock', light: { x: 0.24, y: 330, r: 0 }, bg: [[0.1, 'gears', { list: [[0.12, 200, 190, 24, 1], [0.92, 560, 240, 28, -1], [0.3, 560, 130, 18, -1]], v: 0.18 }]], gr: [0.7, 'floor', { y: 616, slabs: 1, sheen: 1 }], u: [0.75, -15.2], ds: 160, r: [0.6, 830, 43], fx: { embers: 26, dust: 24, shafts: { n: 5, a: 0.16, spread: 0.9 } }, mood: 'time' }
    };
    var EMBS = { boss_pescatore: 'eye', boss_rottame: 'pan', boss_cavaliere: ['visor', 288, 43], boss_tempesta: ['shell', 288, 90], boss_gigante: 'stone', boss_corsaro: 'button', boss_basilisco: 'muzzle', boss_nonna3000: ['lens', 288, 90], boss_treno: 'lamp', boss_elefante: 'beast', boss_regina: ['crown', 288, 108], boss_gabbiere: 'spy', boss_gladiatori: 'prop', boss_ammiraglio: 'watch' };
    // the order of the pictures in each intro: name + number of the line it carries. After the last one: the monster with its name, then the detail
    var ORDERS = {
      boss_pescatore: 'rise0 jump fs1 hip2 cu', boss_rottame: 'bike0 jump pov1 cu ots2', boss_cavaliere: 'bike0 hip1 eye cu2', boss_tempesta: 'bike0 cu pov1 cu! eye2', boss_gigante: 'shadow0 cu ots1 jump2', boss_corsaro: 'bike0 detail1 cu hip2',
      boss_treno: 'bike0 jump pov1 cu eye2', boss_elefante: 'bike0 detail1 cu hip2', boss_regina: 'ews0 cu pov1 jump cu2', boss_gabbiere: 'bike0 ots1 detail pov2 cu', boss_gladiatori: 'planes0 cu ews1 eye2', boss_ammiraglio: 'bike0 detail1 jump hip2 cu!',
      boss_basilisco: 'bike0 jump ots1 cu detail2', boss_nonna3000: 'scan0 detail1 cu pov2 cu!'
    };
    BOSS_ORDER.forEach(function (type) {
      var B = BC[type]; if (!B) return;
      var sp = function (o) { return mixin({ pal: B.pal, light: B.light, stars: B.stars, fx: B.fx }, o); }, r = B.r, big = BOSS_BIG[type];
      if (type === 'boss_orologiaio') return;
      var dark = B.bg.map(function (l) { return [l[0], l[1], mixin({ dim: 0.35 }, l[2])]; }), tl = { x: 0.76, y: 260, r: 0 }, rideS = 17;
      var far = function (o) { return boss(0.34, type, r[0] + 0.06, r[1] - 10, r[2] * 0.92, mixin({ ink: 0.62, speed: 0.5 }, o)); }, mist = [0.42, 'haze', { y: 590, h: 110, a: 0.6 }];
      var STEP = {      // the pictures an intro is made of; f = the line it carries (null: none)
        bike: function (f) { return { from: f, d: 3.8, size: 'ws', angle: 'low', cine: sp({ layers: (B.wide || B.bg).concat([far({ ink: 0.75 }), mist, B.gr, hero(0.2, 614, rideS, {})]), cam: [0, 0, 1, 0, 0, 1] }) }; },
        rise: function (f) { return { from: f, d: 4.2, size: 'ews', angle: 'low', cine: sp({ layers: B.bg.concat([boss(0.34, type, 0.7, 650, r[2] * 0.34, { ink: 0.7, vy: -12, speed: 0.5 }), [0.5, 'haze', { y: 560, h: 150, a: 0.8 }], B.gr]), cam: [0, 0, 1, 0, 0, 1.02] }) }; },
        shadow: function (f) { return { from: f, d: 4.2, size: 'ews', angle: 'aerial', cine: sp({ layers: B.bg.concat([B.gr, [0.72, 'shade', { x: 0.6, y: 432, r: 150 }], hero(0.2, 624, 2.8, { v: 8 })]), cam: [0, 0, 1, 0, 0, 1] }) }; },
        planes: function (f) { return { from: f, d: 4.0, size: 'ews', angle: 'low', cine: sp({ light: { x: 0.24, y: 330, r: 40 }, layers: B.bg.slice(0, 1).concat([[0.2, 'fn', { draw: function (c, K) { var k = RB.cine.k; [[0, 0, 1], [-74, 30, 0.8], [-60, -36, 0.7]].forEach(function (q, i) { var x = K.W * 0.6 + q[0] + K.time * 16, y = 252 + q[1] + Math.sin(K.time * 1.3 + i) * 5, s = 26 * q[2]; k.poly(c, [x - s * 1.5, y, x + s, y - s * 0.24, x + s * 1.4, y, x + s, y + s * 0.2, x - s * 1.5, y + s * 0.12], '#3a2a20'); k.poly(c, [x - s * 0.1, y, x + s * 0.5, y - s * 0.1, x - s * 0.5, y + s * 1.3, x - s * 0.9, y + s * 1.2], '#c8a050'); k.poly(c, [x + s * 0.1, y - s * 0.1, x + s * 0.5, y - s * 0.16, x, y - s, x - s * 0.3, y - s * 0.9], '#8a6a34'); k.poly(c, [x - s * 1.5, y, x - s * 1.1, y - s * 0.02, x - s * 1.7, y - s * 0.6], '#c8a050'); }); } }], [0.3, 'clouds', { y: 620, s: 110 }], B.gr, hero(0.2, 610, 2.8, {})]), cam: [0, 0, 1, 0, 0, 1.02] }) }; },
        scan: function (f) { return { from: f, d: 4.2, size: 'ews', angle: 'low', sfx: 'scan', cine: sp({ layers: (B.wide || B.bg).concat([boss(0.34, type, r[0] + 0.06, r[1] - 10, r[2] * 0.92, { ink: 0.62, speed: 0.5, from: 1.1, fadeIn: 0.9 }), mist, B.gr, hero(0.18, 604, 2.8, {}), [1, 'fade', { a0: 0.82, a1: 0, at: 0.9, d: 1.2 }], [1, 'scanline', { x: 0.6, y: 288, col: '#7df9ff' }]]), cam: [0, 0, 1, 0, 0, 1] }) }; },
        ews: function (f) { return { from: f, d: 4.2, size: 'ews', move: 'crane', cine: sp({ layers: (B.wide || B.bg).concat([far({}), mist, B.gr, hero(0.18, 604, 2.8, { v: 9, dust: 1 })]) }) }; },
        jump: function (f) { return { from: f, d: f == null ? 1.5 : 3.2, size: 'ecu', angle: 'ground', frame: 'insert', hit: 'heartbeat', cine: sp({ layers: [B.bg[0], B.gr, [0.9, 'jump', { y: 520, per: 0.62 }]], cam: [0, 0, 1, 0, 0, 1.03] }) }; },
        cu: function (f, ex) { return { from: f, d: f == null ? 1.6 : 3.2, size: 'cu', focus: 'shallow', fd: 1, cine: sp({ light: tl, layers: dark.concat([[1, 'bust', { who: 'hero', x: 0.35, y: 400, s: 1, ex: ex, look: 1, gog: ex[ex.length - 1] === 'angry' ? 1 : null, 'do': ex[ex.length - 1] === 'worry' ? 'brake' : null }]]), cam: [0, 0, 1, 0, 0, 1.03] }) }; },
        pov: function (f) { return { from: f, d: 3.4, size: 'fs', frame: 'pov', move: 'hand', angle: 'low', cine: sp({ layers: B.bg.concat([boss(0.6, type, 0.58, r[1] - 30, r[2] * 0.7, { s1: r[2] * 0.8, ink: 0.42, enter: 1.4 }), [0.66, 'haze', { y: 600, h: 80, a: 0.45 }], B.gr]) }) }; },
        fs: function (f) { return { from: f, d: 3.6, size: 'fs', move: 'tiltup', angle: 'low', cine: sp({ layers: B.bg.concat([boss(0.6, type, 0.62, r[1] - 30, r[2] * 0.72, { ink: 0.5, enter: 1.6 }), [0.66, 'haze', { y: 600, h: 80, a: 0.45 }], B.gr, [1, 'fg', { k: 'rock', side: -1 }]]) }) }; },
        hip: function (f) { return { from: f, d: 3.4, size: 'cowboy', frame: 'hip', cine: sp({ layers: B.bg.concat([boss(0.5, type, 0.68, r[1] - 40, r[2] * 0.62, { ink: 0.45 }), B.gr, [1, 'hip', { x: 0.17 }]]), cam: [0, 0, 1, 8, 0, 1.02] }) }; },
        ots: function (f) { return { from: f, d: 3.4, size: 'mcu', frame: 'ots', move: 'push', cine: sp({ layers: B.bg.concat([boss(0.5, type, 0.68, r[1] - 34, r[2] * 0.66, { ink: 0.4 }), B.gr, [1, 'shoulder', { x: 0.17 }]]) }) }; },
        detail: function (f) { return { from: f, d: f == null ? 1.5 : 3.2, size: 'ecu', frame: 'insert', hit: 'metal', cine: sp({ layers: dark.concat([boss(1, type, 0.56, 350, B.ds, { u: B.u, ink: 0.12, haze: 0 })]), cam: [0, 0, 1, -10, 0, 1.03] }) }; },
        eye: function (f) { return { from: f, d: f == null ? 1.6 : 3.2, size: 'ecu', frame: 'insert', move: 'push', cine: { pal: B.pal, light: B.light, layers: [[1, 'insert', { k: 'eye', reflect: type }]], fx: { dust: 14 } } }; }
      }, nCu = 0, FEEL = [['shock', 0.7, 'worry'], ['swallow', 0.7, 'firm'], ['scared', 0.8, 'firm']];
      var list = ORDERS[type].split(' ').map(function (q) { var n = /^([a-z]+)(\d?)(!?)$/.exec(q); return mixin(STEP[n[1]](n[2] === '' ? null : +n[2], n[3] ? ['worry', 0.6, 'angry'] : FEEL[(nCu += n[1] === 'cu' ? 1 : 0) % 3]), { sfx: null }); });
      var em = EMBS[type], join = function (hurt, d, more) { em = typeof em === 'string' ? [em, 324, 108] : em; return mixin({ d: d, size: 'cu', frame: 'insert', angle: hurt ? null : 'low', cine: sp({ layers: dark.concat([em ? [1, 'emblem', { k: em[0], x: 0.62, y: em[1], r: em[2], hurt: hurt }] : boss(1, type, 0.62, 324, B.ds, { u: B.u, ink: 0.1, haze: 0, down: hurt })]), cam: [0, 0, 1, 0, 0, 1] }) }, more); };
      list[0].score = B.mood; var lastQ = list[list.length - 1], end2 = Math.max(lastQ.d, lastQ.from != null ? shotDur({ d: 1, line: SCENES[type + '_intro'].shots[lastQ.from].line }) : 0);
      lastQ.at = [{ t: Math.max(0.3, end2 - 0.8), hit: 'smash', rise: big ? 8 : 4 }];
      list.push({ from: 3, d: 4.4, size: 'fs', angle: type === 'boss_cavaliere' || type === 'boss_nonna3000' ? null : 'low', move: type === 'boss_nonna3000' ? 'zoom' : (type === 'boss_treno' ? 'dollyzoom' : 'tiltup'), at0: 0.5, amt: 0.7, score: big ? 'dread' : B.mood, hit: big ? 'braam' : 'boom', flash: 0.5, shake: 0.7, impact: 1, cine: sp({ layers: B.bg.concat([boss(0.95, type, r[0], r[1], r[2], { s1: r[2] * 1.05, ink: 0.06, haze: 0 }), [0.97, 'haze', { y: 640, h: 90, a: 0.4 }]]) }) });
      list.push(join(false, 1.2, { hit: 'metal' }));
      stage(type + '_intro', list);
      if (type === 'boss_rottame') return;

      var voice = SCENES[type + '_defeat'].shots[2].who, DARK = { pal: B.pal, light: B.light };
      var END = {       // the last picture of a defeat leads into the next scene
        boss_pescatore: { size: 'ws', cine: { pal: 'night', light: { x: 0.8, y: 200, r: 24 }, stars: 0.8, layers: [[0.3, 'sea', { y: 520, glit: 1 }], boss(0.5, type, 0.8, 640, 26, { down: true, ink: 0.6 }), [0.7, 'dunes', { y: 622, h: 16 }], hero(0.4, 616, 18, { v: 12, dust: 1 })], cam: [0, 0, 1, 0, 0, 1] } },
        boss_cavaliere: { size: 'ecu', frame: 'insert', cine: mixin({ layers: [[1, 'emblem', { k: 'keyhole', x: 0.6, y: 360, r: 43 }]], cam: [0, 0, 1, 0, 0, 1] }, DARK) },
        boss_tempesta: { size: 'ms', cine: { pal: 'night', light: { x: 0.7, y: 360, r: 0 }, stars: 0.7, layers: [[0.3, 'sea', { y: 440, glit: 1 }], [0.4, 'lantern', { x: 0.7, y: 360, r: 21, sea: 446 }], [0.9, 'people', { y: 760, s: 330, ink: 0.4, list: [{ x: 0.22, coat: '#8a6a48', scarf: '#c0392b', helm: 1, cast: 'hero', ex: 'tender' }] }]], cam: [0, 0, 1, 0, 0, 1] } },
        boss_gigante: { size: 'ws', cine: sp({ layers: B.bg.concat([boss(0.5, type, 0.3, 700, 40, { down: true, ink: 0.4, still: true }), B.gr, hero(0.86, 616, 18, { v: 20, dust: 1 })]), cam: [0, 0, 1, 0, 0, 1] }) },
        boss_corsaro: { size: 'cu', frame: 'insert', angle: 'high', score: 'wonder', cine: { pal: 'gold', light: { x: 0.24, y: 240, r: 0 }, layers: [[0.3, 'sea', { y: 520, glit: 1 }], [1, 'insert', { k: 'giunto', x: 0.5, y: 360, s: 0.8 }]], fx: { dust: 24 }, cam: [0, 0, 1, 0, 0, 1] } },
        boss_treno: { size: 'ews', angle: 'high', cine: { pal: 'war', light: { x: 0.5, y: 200, r: 0 }, layers: [[0.1, 'tunnel', { x: 0.56, y: 300 }], [0.7, 'floor', { y: 470, rubble: 1 }], [0.8, 'fn', { draw: function (c, K) { var k = RB.cine.k, i, W = K.W; [-1, 1].forEach(function (q) { k.poly(c, [W * 0.5 + q * 9, 476, W * 0.5 + q * 12, 476, W * 0.5 + q * 250, 760, W * 0.5 + q * 226, 760], '#8a9088'); k.poly(c, [W * 0.5 + q * 9, 476, W * 0.5 + q * 10, 476, W * 0.5 + q * 236, 760, W * 0.5 + q * 226, 760], '#e8f4e0'); }); for (i = 0; i < 11; i++) { var y = 478 + i * i * 2.5, w = 14 + (y - 476) * 1.15; k.rect(c, W * 0.5 - w, y, w * 2, 2 + i * 0.9, 'rgba(24,18,16,0.7)'); } } }]], fx: { dust: 30 }, cam: [0, 0, 1, 0, 0, 1] } },
        boss_elefante: { size: 'cu', angle: 'high', d: 3.2, line: L3('L\'elefante guarda a nord. Verso Paola.', 'Der Elefant schaut nach Norden. Nach Paola.', 'El elefante mira al norte. Hacia Paola.'), cine: { pal: 'bone', light: { x: 0.2, y: 160, r: 0 }, layers: [[0.2, 'cave', { y: 90, st: 60 }], boss(0.8, type, 0.415, 569, 78, { down: true, ink: 0.55, flip: 1 }), [1, 'glow', { x: 0.66, y: 324, r: 70, col: '#ff3a20', a: 0.9 }], [1, 'glow', { x: 0.66, y: 324, r: 18, col: '#ffd0b0', a: 1 }]], fx: { dust: 30 }, cam: [0, 0, 1, 0, 0, 1] } },
        boss_regina: { size: 'ews', angle: 'high', cine: { pal: 'lake', light: { x: 0.5, y: 430, r: 0 }, layers: [[0.2, 'cave', { y: 60, st: 60 }], [0.5, 'redlake', { x: 0.5, y: 432, r: 200, crack: 1 }]], fx: { embers: 40 }, cam: [0, 0, 1, 0, 0, 1] } },
        boss_gabbiere: { size: 'cu', cine: { pal: 'dusk', light: { x: 0.7, y: 490, r: 0 }, layers: [boss(0.5, type, 0.34, 1010, 74, { down: true, ink: 0.42 }), [0.88, 'glow', { x: 0.7, y: 490, r: 330, col: '#ff9a3a', a: 0.75 }], [0.9, 'glow', { x: 0.7, y: 490, r: 120, col: '#ffc04a', a: 1, pulse: 6 }], [0.9, 'glow', { x: 0.7, y: 490, r: 26, col: '#fffbe8', a: 1 }]], fx: { dust: 12 }, cam: [0, 0, 1, 0, 0, 1] } },
        boss_gladiatori: { size: 'ews', angle: 'low', cine: { pal: 'gold', light: { x: 0.24, y: 420, r: 50 }, layers: [[0.3, 'birds', { x: 0.2, y: 460, n: 6 }], [0.4, 'fn', { draw: function (c, K) { var k = RB.cine.k; [-1, 0, 1].forEach(function (i) { var x = K.W * 0.5 + i * 46 + K.time * 6, y = 216 + (i ? 12 : -22); k.poly(c, [x - 24, y + 2, x + 18, y - 4, x + 26, y, x + 18, y + 4], '#3a2a20'); k.poly(c, [x - 4, y, x + 8, y - 1, x - 12, y + 20, x - 19, y + 18], '#c8a050'); k.poly(c, [x, y - 1, x + 8, y - 2, x - 6, y - 15, x - 11, y - 13], '#8a6a34'); }); } }], [0.5, 'clouds', { y: 650, s: 110 }]], cam: [0, 0, 1, 0, 0, 1] } },
        boss_ammiraglio: { size: 'ws', angle: 'low', cine: { pal: 'ash', light: { x: 0.5, y: 288, r: 0 }, layers: [[0.2, 'hangar', {}], [0.4, 'glow', { x: 0.5, y: 288, r: 520, col: '#ff5a30', a: 0.6, pulse: 3 }], [0.6, 'core', { x: 0.5, y: 288, r: 108, at: 99 }]], fx: { embers: 20 }, cam: [0, 0, 1, 0, 0, 1] } },
        boss_basilisco: { size: 'ws', hit: 'windgust', cine: sp({ layers: B.bg.concat([B.gr, [0.8, 'whitedoor', { x: 0.5, y: 360, h: 432, at: 0.4 }]]), cam: [0, 0, 1, 0, 0, 1] }) },
        boss_nonna3000: { size: 'cu', frame: 'insert', angle: 'top', score: 'home', cine: { pal: 'home', light: { x: 0.3, y: 200, r: 0 }, layers: [[0.3, 'room', { table: 1, shelf: 1 }], [1, 'insert', { k: 'pottop' }]], cam: [0, 0, 1, 0, 0, 1] } }
      }[type];
      stage(type + '_defeat', [
        join(true, 1.4, { score: 'silence', hit: 'metal' }),
        { from: 0, d: 3.2, size: 'fs', angle: 'high', hit: big ? 'braam' : 'boom', flash: 0.7, shake: 0.9, impact: 1, cine: sp({ layers: B.bg.concat([boss(0.8, type, r[0], r[1] - 20, r[2] * 0.8, { down: true, ink: 0.25 }), [0.84, 'smoke', { x: r[0] + 0.05, y: 560, n: 12, h: 420, w: 70 }], B.gr]), fx: mixin({ debris: 12 }, B.fx), cam: [0, 0, 1.06, 0, 0, 1] }) },
        { from: 1, d: 3.4, size: 'mcu', frame: 'ots', score: 'grief', cine: sp({ layers: dark.concat([boss(0.6, type, 0.66, r[1] - 20, r[2] * 0.78, { down: true, ink: 0.24 }), [1, 'shoulder', { x: 0.15 }]]), cam: [0, 0, 1, 0, 0, 1.03] }) },
        { d: 2.0, size: 'cu', focus: 'shallow', fd: 1, cine: sp({ light: tl, layers: [B.bg[0], [0.5, 'haze', { y: 560, h: 120, a: 0.6 }], [1, 'bust', { who: 'hero', x: 0.35, y: 400, s: 1, ex: big ? ['tired', 0.7, 'swallow', 1.3, 'tender'] : ['firm', 0.7, 'smile'], tilt: 0.06 }]], cam: [0, 0, 1, 0, 0, 1.03] }) },
        { from: 2, d: 4.2, size: 'ews', move: 'pull', score: voice ? 'home' : 'wonder', hit: 'title', cine: sp({ layers: (B.wide || B.bg).concat([boss(0.4, type, 0.7, r[1] - 40, r[2] * 0.6, { down: true, ink: 0.5, still: true }), [0.5, 'haze', { y: 590, h: 100, a: 0.6 }], B.gr, hero(0.3, 604, 3, { v: 12, dust: 1 })]) }) }
      ].concat(END ? [mixin({ d: 1.6 }, END)] : []));
    });

    // ---- the old scenes, staged again. V(from, seconds, size, move, cine, extra): from = the old shot whose words it keeps, null = no words
    var V = function (from, d, size, move, cine, ex) { var o = { d: d, size: size, cine: cine }; if (from != null) o.from = from; if (move) o.move = move; return mixin(o, ex); };
    var ROOM = [0.3, 'room', { window: 1, shelf: 1, lamp: 1 }], SHOP = [0.3, 'room', { shelf: 1, lamp: 1, table: 1 }];
    var nonna = function (from, d, o, ex) { return V(from, d, 'cu', 'push', { pal: 'home', light: { x: 0.2, y: 260, r: 0 }, layers: [ROOM, [1, 'bust', mixin({ who: 'nonna', x: 0.62, y: 400, s: 1, 'do': 'ladle', ex: ['tender', 1.6, 'happy'] }, o)]], fx: { dust: 12 } }, mixin({ focus: 'shallow', fd: 1, sfx: 'radio', paint: 'nonna' }, ex)); };
    var guze = function (from, d, o, ex) { return V(from, d, 'mcu', null, { pal: 'home', light: { x: 0.82, y: 260, r: 0 }, layers: [SHOP, [1, 'bust', mixin({ who: 'guze', x: 0.4, y: 410, s: 0.9, 'do': 'mic', ex: ['firm', 1.6, 'smile'] }, o)]], cam: [0, 0, 1, 8, 0, 1.03] }, mixin({ focus: 'shallow', fd: 1, sfx: 'radio', paint: 'workshop' }, ex)); };
    var tyre = function (d, pal, more) { return V(null, d, 'ecu', null, { pal: pal, light: { x: 0.2, y: 330, r: 0 }, layers: [[0.3, 'dunes', { y: 560, h: 40 }], [1, 'insert', { k: 'tyre' }]], fx: { sand: 40, wind: 200 }, cam: [-8, 0, 1, 8, 0, 1.02] }, mixin({ angle: 'ground', frame: 'insert' }, more)); };
    var fest = function (from, d, ex) { return V(from, d, 'ws', 'crane', { pal: 'night', light: { x: 0.8, y: 170, r: 0 }, stars: 1, layers: [[0.1, 'fireworks', { n: 6 }], [0.25, 'town', { y: 590, s: 0.8, lights: 1, hill: 120, churches: [[0.5, 1.6]] }], [0.4, 'sea', { y: 594, glit: 1 }], [0.7, 'floor', { y: 640 }], [0.8, 'people', { y: 690, s: 104, ink: 0.7, list: [{ x: 0.2, coat: '#6a4a86', hair: '#d8d2cc', bun: 1, skirt: 1, tall: 1.6 }, { x: 0.29, coat: '#3f6a8c', hat: '#b8341f', wide: 1.25 }, { x: 0.38, coat: '#8a6a48', scarf: '#c0392b' }, { x: 0.74, coat: '#5a7a4a', arm: 0.9 }, { x: 0.81, coat: '#a86a3a', skirt: 1, tall: 1.65 }] }]].concat(ex && ex.black ? [[1, 'fade', { a0: 0, a1: 1, at: d - 1, d: 0.5 }]] : []) }, mixin({ paint: 'fireworks' }, ex)); };
    var cafe = function (from, d, p, ex) { return V(from, d, 'ws', 'push', { pal: 'home', light: { x: 0.2, y: 300, r: 0 }, layers: [[0.5, 'cafefront', { dusk: p.dusk, evening: p.evening }], p.people ? [0.7, 'people', { y: 640, s: 118, list: [{ x: 0.16, coat: '#2f7f8c', cast: 'madre', ex: 'happy', skirt: 1, tall: 1.62 }, { x: 0.27, coat: '#5c1a16', cast: 'corsaro', ex: 'smile', flip: 1, tall: 1.85, wide: 1.15 }, { x: 0.7, coat: '#29506b', cast: 'pescatore', ex: 'happy', arm: 0.4 }] }] : [0.7, 'haze', { y: 640, h: 60, a: 0.4 }]].concat(p.bike ? [hero(0.44, 652, 24, {})] : []), fx: { dust: 26 }, lift: 0 }, mixin({ paint: 'cafe_ext' }, ex)); };
    var STORM = function (k, hz, night) { return RB.renderWeather && RB.renderWeather.storm ? [0.05, 'storm', { k: k, horizon: hz, night: night || 0 }] : [0.08, 'sandwall', { x: -0.1, w: 0.7, h: 640, y: 600, seed: 5, n: 9 }]; };
    var TEAL = { base: 'lake', haze: '#1c5a74', light: '#a8f4ff', stone: '#3a5a68', accent: '#ffd27a', sky: ['#02060c', '#062030', '#0c4458', '#2a94a0'] };

    // somebody speaks out of the radio: the round loudspeaker, a glove at the knob. The voice runs over the thing, not over a face
    var speaker = function (from, d, ex) { return V(from, d, 'ecu', null, { pal: 'home', light: { x: 0.2, y: 240, r: 0 }, layers: [[0.3, 'room', { shelf: 1, lamp: 1, table: 1 }], [1, 'emblem', { k: 'speaker', x: 0.4, y: 360, r: 108 }]], fx: { dust: 14 }, cam: [0, 0, 1, 0, 0, 1] }, mixin({ frame: 'insert', sfx: 'radio', paint: 'workshop' }, ex)); };
    // the rider reacts: never into the lens, always towards the thing
    var feel = function (d, pal, ex, o, ex2) { return V(null, d, 'cu', null, { pal: pal, light: { x: 0.78, y: 250, r: 0 }, layers: (o && o.bg || [[0.4, 'haze', { y: 430, h: 260, a: 0.7 }]]).concat([[1, 'bust', { who: 'hero', x: 0.35, y: 400, s: 1, ex: ex, 'do': o && o['do'], tilt: o && o.tilt, cry: o && o.cry }]]), fx: { dust: 24, wind: 60 }, cam: [0, 0, 1, 0, 0, 1.03] }, mixin({ focus: 'shallow', fd: 1 }, ex2)); };
    // wide pictures for talk that runs over the ride: in front of the sun, low and fast beside the wheel, a convoy far away
    var sunride = function (from, d, pal, o, ex) { return V(from, d, 'ews', 'pan', { pal: pal, light: { x: o.sx || 0.62, y: 440, r: o.r || 150 }, layers: [[0.3, 'dunes', { y: 590, h: 26, n: 3 }], [0.45, 'haze', { y: 590, h: 90, a: 0.5 }], [0.7, 'dunes', { y: 632, h: 26, ripple: 1 }], hero(o.x || 0.46, 610, o.s || 5, { v: 14, dust: 1 })], fx: { sand: 34, wind: 140 } }, mixin({ angle: 'low', set: 'desert' }, ex)); };
    var race = function (from, d, pal, o, ex) { return V(from, d, 'ws', 'track', { pal: pal, light: { x: 0.8, y: 430, r: 50 }, layers: [[0.15, 'dunes', { y: 570, h: 70, n: 3 }], [0.4, 'haze', { y: 590, h: 80, a: 0.5 }], [0.7, 'dunes', { y: 604, h: 12, ripple: 1 }], hero(0.26, 598, o.s || 20, { v: 60, dust: 1 })], fx: { sand: 60, dust: 40, wind: 420 } }, mixin({ angle: 'ground' }, ex)); };
    var convoy = function (from, d, pal, o, ex) { return V(from, d, 'ews', 'pan', { pal: pal, light: { x: 0.7, y: 440, r: 70 }, layers: [[0.3, 'dunes', { y: 580, h: 40, n: 3 }], [0.4, 'convoy', { y: 584, s: 12 }], [0.5, 'haze', { y: 590, h: 80, a: 0.55 }], [0.75, 'dunes', { y: 612, h: 20, ripple: 1 }], hero(0.18, 604, 9, {})], fx: { sand: 30, wind: 120 } }, mixin({ size: 'ws', set: 'desert' }, ex)); };
    // ---- world 4
    var CLK = { h: 23.983, tick: 1, v: 1, dir: -1 };       // one minute to midnight; the false clock trembles backwards
    var hush = [1, 'fade', { col: '#fffaf0', a0: 0, a1: 1 }];
    stage('frattura', [
      mixin({ from: 0, d: 4.4, size: 'ews', move: 'crane', score: 'mystery', cine: { pal: 'night', light: { x: 0.26, y: 210, r: 26 }, stars: 0.9, layers: [[0.2, 'arca', { x: 0.7, y: 400, s: 1.05, vy: 5, tilt: 0.14, ink: 0.75 }], [0.35, 'sea', { y: 520, glit: 1 }], [0.7, 'floor', { y: 632 }], hero(0.18, 634, 2.6, {})], fx: { dust: 14 } } }, { set: 'mare' }),
      mixin({ from: 1, d: 5.0, size: 'ws', angle: 'low', move: 'tiltup', score: 'mystery', cine: { pal: 'night', light: { x: 0.2, y: 180, r: 24 }, stars: 0.9, layers: [[0.2, 'town', { y: 610, s: 0.8, lights: 1, hill: 60 }], [0.75, 'church', { x: 0.6, y: 640, s: 3.1, h1: 23.983, h2: 23.983, ck: 1.35 }], [0.95, 'fg', { k: 'palm', side: -1 }]], fx: { dust: 16 } } }, { d: 4.4, set: 'chiesa' }),
      mixin({ from: 2, d: 2.2, size: 'ecu', score: 'silence', at: [{ t: 0.05, hit: 'tick' }, { t: 1.05, hit: 'tick' }], cine: { pal: 'night', light: { x: 0.2, y: 180, r: 0 }, layers: [[1, 'clock', { x: 0.58, y: 360, r: 300, h: 23.967, tick: 1, v: 1, stop: 1.1 }]], cam: [0, 0, 1, 0, 0, 1.03] } }, { d: 2.6, score: null, sfx: 'radio', set: 'chiesa' }),
      mixin({ from: 3, d: 3.0, size: 'cu', score: 'time', hit: 'metal', shake: 0.3, cine: { pal: 'clock', light: { x: 0.7, y: 330, r: 0 }, layers: [[0.8, 'glow', { x: 0.42, y: 360, r: 560, col: VIO, a: 0.5, pulse: 6 }], [1, 'clock', mixin({ x: 0.42, y: 360, r: 270 }, CLK)]], fx: { embers: 14, emberCol: '#c890ff' }, cam: [0, 0, 1, 0, 0, 1.03] } }, { d: 3.4, set: 'chiesa' }),
      V(4, 4.6, 'ews', null, { pal: 'night', light: { x: 0.24, y: 200, r: 26 }, stars: 0.9, layers: [[0.3, 'ferry', { x: 0.66, y: 536, s: 0.3, v: 0 }], [0.33, 'sea', { y: 532, glit: 1 }], [0.5, 'haze', { y: 540, h: 110, a: 0.4 }], [0.7, 'dunes', { y: 606, h: 20 }], hero(0.18, 600, 2.8, {})], fx: { dust: 10 }, cam: [-8, 0, 1, 8, 0, 1.02] }, { sfx: 'radio', score: 'silence', set: 'mare' }),
      mixin({ from: 5, d: 3.8, size: 'ews', move: 'tiltup', score: 'dread', at: [{ t: 1.4, hit: 'smash' }, { t: 2.1, hit: 'braam', flash: 0.7, shake: 1, sfx: 'explode', impact: 1 }, { t: 2.9, score: 'time' }], cine: { pal: 'clock', light: { x: 0.6, y: 230, r: 0 }, stars: 0.6, layers: [[0.15, 'glow', { x: 0.6, y: 220, r: 620, col: '#ffb060', a: 0.6, from: 2.1, fadeIn: 0.2 }], [0.2, 'gears', { list: [[0.6, 180, 300, 30, 1], [0.92, 330, 170, 20, -1], [0.3, 90, 190, 22, -1]], v: 0.3, start: 2.1, from: 2.1, fadeIn: 0.25 }], [0.4, 'town', { y: 600, s: 0.7, hill: 80, churches: [[0.62, 1.1]] }], [0.6, 'haze', { y: 590, h: 90 }], [0.7, 'floor', { y: 616 }], hero(0.3, 610, 3, { v: 6 })], fx: { dust: 24 } } }, { set: 'orologio' }),
      mixin({ from: 6, d: 3.2, size: 'fs', angle: 'dutch', why: 'time tips over', hit: 'windgust', cine: { pal: 'clock', light: { x: 0.56, y: 340, r: 0 }, layers: [[0.1, 'glow', { x: 0.56, y: 340, r: 640, a: 0.55 }], [0.2, 'gears', { list: [[0.2, 220, 240, 26, 1], [0.84, 480, 280, 30, -1], [0.62, 60, 150, 18, 1]], v: 1.3 }], hero(0.52, 330, 22, { rot: -0.7, vy: 34, shadow: false, spin: 3 }), [1, 'gears', { list: [[-0.02, 640, 260, 22, -1]], v: 1.8, col: '#140c12' }]], fx: { debris: 26, up: 1, dust: 30 } } }, { set: 'orologio' }),
      mixin({ from: 7, d: 4.8, size: 'ews', angle: 'aerial', move: 'crane', score: 'wonder', hit: 'title', rise: 2, cine: { pal: 'siege', light: { x: 0.5, y: 420, r: 60 }, layers: [[0.08, 'bastion', { x: 0.3, w: 0.9, top: 330, y: 610 }], [0.25, 'dunes', { y: 580, h: 60 }], [0.35, 'haze', { y: 580, h: 90 }], [0.7, 'dunes', { y: 630, h: 60, ripple: 1 }], hero(0.135, 616, 17, { v: 8, dust: 1 })], fx: { dust: 40, wind: 60 } } }, { set: 'assedio' })
    ]);
    stage('ch10', [
      mixin({ from: 0, d: 5.6, size: 'ews', angle: 'aerial', move: 'crane', score: 'wonder', hit: 'title', cine: { pal: 'siege', light: { x: 0.24, y: 380, r: 56 }, layers: [[0.1, 'fleet', { y: 540, s: 0.5, n: 8 }], [0.14, 'bastion', { x: 0.46, w: 0.8, top: 150, y: 620, gard: 1, gate: 1 }], [0.4, 'army', { x: 0.02, y: 596, s: 5, n: 34, rows: 2 }], [0.5, 'haze', { y: 600, h: 80 }], [0.7, 'dunes', { y: 636, h: 46, ripple: 1 }], hero(0.16, 616, 17, { v: 12, dust: 1 })], fx: { dust: 40, wind: 50 } } }, { set: 'assedio' }),
      mixin({ from: 1, d: 3.8, size: 'fs', angle: 'low', move: 'crab', score: 'march', cine: { pal: 'siege', light: { x: 0.2, y: 330, r: 0 }, layers: [[0.15, 'bastion', { x: 0.5, w: 0.7, top: 190, y: 640 }], [0.45, 'army', { x: 0.05, y: 610, s: 26, n: 9, v: 26 }], [0.6, 'haze', { y: 620, h: 90, a: 0.5 }], [0.95, 'automaton', { x: 0.7, y: 730, s: 92, dir: 1 }]], fx: { dust: 34 } } }, { size: 'ws', set: 'assedio' }),
      mixin({ from: 2, d: 1.6, size: 'ecu', frame: 'insert', hit: 'metal', cine: { pal: 'siege', light: { x: 0.2, y: 260, r: 0 }, layers: [[0.3, 'army', { x: 0.05, y: 700, s: 40, n: 6 }], [1, 'key', { x: 0.56, y: 330, s: 250, v: 1.4 }]], fx: { dust: 20 }, cam: [0, 0, 1, 0, 0, 1.03] } }, { d: 2.4, set: 'assedio' }),
      mixin({ from: 3, d: 4.0, size: 'ews', angle: 'high', cine: { pal: 'siege', light: { x: 0.7, y: 420, r: 46 }, layers: [[0.3, 'sea', { y: 480, glit: 1 }], [0.35, 'fleet', { y: 520, s: 1.05, n: 7, v: -8 }], [0.8, 'bastion', { x: -0.1, w: 0.36, top: 360, y: 700, gard: 1 }], hero(0.13, 360, 3, {})], fx: { dust: 18 }, cam: [14, 0, 1, -14, 0, 1.02] } }, { sfx: 'radio', set: 'mare' }),
      mixin({ from: 4, d: 1.8, size: 'cu', focus: 'shallow', fd: 1, cine: { pal: 'siege', light: { x: 0.8, y: 240, r: 0 }, layers: [[0.3, 'army', { x: 0.3, y: 640, s: 20, n: 10 }], [1, 'bust', { who: 'hero', x: 0.34, y: 400, s: 0.95, ex: ['smile', 0.7, 'worry'], turn: 0.95 }]], fx: { dust: 24 }, cam: [0, 0, 1, 0, 0, 1.03] } }, { d: 3, set: 'assedio' }),
      mixin({ from: 5, d: 4.0, size: 'ews', angle: 'low', move: 'tiltup', score: 'dread', at: [{ t: 2.6, hit: 'warhorn' }], cine: { pal: { base: 'siege', light: '#ff9a50' }, light: { x: 0.62, y: 430, r: 70 }, layers: [boss(0.4, 'boss_basilisco', 0.66, 660, 44, { ink: 0.8, vy: -14 }), [0.5, 'haze', { y: 580, h: 110, a: 0.7 }], [0.7, 'dunes', { y: 600, h: 70 }], hero(0.18, 606, 2.8, {})], fx: { embers: 20, dust: 24 } } }, { set: 'assedio' }),
      race(null, 1.4, 'siege', { s: 24 }, { hit: 'smash', set: 'assedio' }),
      speaker(6, 3.8, { score: 'comic' })
    ]);
    stage('ch11', [
      { d: 1.0, size: 'ws', hit: 'windgust', cine: { pal: 'future', light: { x: 0.5, y: 300, r: 0 }, layers: [[0.8, 'whitedoor', { x: 0.5, y: 360, h: 432 }]], cam: [0, 0, 1, 0, 0, 1] } },
      mixin({ from: 0, d: 5.6, size: 'ews', move: 'crane', score: 'wonder', hit: 'title', cine: { pal: 'future', light: { x: 0.3, y: 420, r: 60 }, layers: [[0.1, 'towers', { y: 640, n: 12, s: 0.8, seed: 9 }], [0.3, 'towers', { y: 660, n: 8, s: 1.3, seed: 4 }], [0.4, 'traffic', { y: 250 }], [0.5, 'haze', { y: 580, h: 100 }], [0.7, 'floor', { y: 616, sheen: 1 }], hero(0.22, 612, 2.8, { v: 14 }), [1, 'fade', { col: '#fffaf0', a0: 1, a1: 0, d: 0.9 }]], fx: { dust: 20 } } }, { set: 'futuro' }),
      V(1, 3.0, 'ws', 'track', { pal: 'future', light: { x: 0.8, y: 380, r: 0 }, layers: [[0.2, 'towers', { y: 640, n: 10, s: 1.2, seed: 2 }], [0.4, 'traffic', { y: 340 }], [0.7, 'floor', { y: 606, sheen: 1 }], hero(0.26, 600, 20, { v: 50 })], fx: { dust: 24, wind: 260 } }, { angle: 'ground', sfx: 'radio', set: 'futuro' }),
      V(2, 4.4, 'ews', 'pan', { pal: 'future', light: { x: 0.5, y: 300, r: 0 }, layers: [[0.1, 'towers', { y: 700, n: 14, s: 1.1, seed: 9 }], [0.25, 'traffic', { y: 300 }], [0.35, 'towers', { y: 760, n: 7, s: 1.6, seed: 5 }], [0.4, 'traffic', { y: 460 }], [0.6, 'haze', { y: 640, h: 170, a: 0.7 }], [0.8, 'waiter', { x: 0.8, y: 690, s: 0.32 }], hero(0.24, 676, 3, { v: 6 })], fx: { dust: 14 } }, { angle: 'high', set: 'futuro' }),
      mixin({ from: 3, d: 4.0, size: 'ms', score: 'comic', cine: { pal: 'future', light: { x: 0.2, y: 260, r: 0 }, layers: [[0.35, 'kitchen3000', { blur: 1 }], [0.95, 'waiter', { x: 0.64, y: 700, s: 1.06 }]], fx: { flour: 14 }, cam: [0, 0, 1, 0, 0, 1] } }, { set: 'futuro' }),
      mixin({ from: 4, d: 4.4, size: 'ews', angle: 'low', move: 'tiltup', score: 'dread', at: [{ t: 1.8, hit: 'subdrop' }], cine: { pal: 'future', light: { x: 0.6, y: 380, r: 0 }, layers: [[0.1, 'towers', { y: 640, n: 12, s: 0.9 }], boss(0.3, 'boss_nonna3000', 0.62, 690, 32, { ink: 0.7 }), [0.4, 'traffic', { y: 330 }], [0.5, 'towers', { y: 700, n: 6, s: 0.8, seed: 12 }], [0.6, 'haze', { y: 590, h: 110, a: 0.7 }], [0.7, 'floor', { y: 620, sheen: 1 }], hero(0.18, 616, 2.8, {})] } }, { set: 'futuro' }),
      nonna(5, 3.4, { ex: 'angry', s: 1 }, { score: 'comic', move: null })
    ]);
    stage('ch12', [
      { d: 1.4, size: 'cu', angle: 'low', score: 'silence', at: [{ t: 0.1, hit: 'tick' }, { t: 0.8, hit: 'tick' }], cine: { pal: 'clock', light: { x: 0.3, y: 250, r: 0 }, layers: [[0.3, 'gears', { list: [[0.1, 160, 230, 26, 1]], v: 0.2, beat: 1 }], [0.9, 'clock', mixin({ x: 0.64, y: 360, r: 266 }, CLK)]], cam: [0, 0, 1, 0, 0, 1] } },
      mixin({ from: 0, d: 5.6, size: 'ews', angle: 'low', move: 'crane', score: 'time', hit: 'title', cine: { pal: 'clock', light: { x: 0.68, y: 250, r: 0 }, layers: [[0.06, 'clock', mixin({ x: 0.68, y: 260, r: 330, glass: 1 }, CLK)], [0.3, 'gears', { list: [[0.06, 160, 230, 26, 1], [0.34, 620, 210, 24, -1], [0.98, 620, 260, 28, 1]], v: 0.2, beat: 1 }], [0.7, 'floor', { y: 626, slabs: 1, sheen: 1 }], hero(0.4, 622, 2.8, { v: 7 }), [1, 'fg', { k: 'chain', side: -1 }]], fx: { dust: 40, shafts: { n: 6, a: 0.2, spread: 1.1 } } } }, { set: 'orologio' }),
      V(1, 4.6, 'ews', 'pull', { pal: 'dusk', light: { x: 0.6, y: 440, r: 60 }, layers: [[0.3, 'ferry', { x: 0.7, y: 520, s: 0.2, v: 9 }], [0.35, 'sea', { y: 516, glit: 1 }], [0.7, 'floor', { y: 606, slabs: 1 }], [0.8, 'people', { y: 606, s: 34, ink: 0.7, list: [{ x: 0.3, coat: '#4a3a34', tall: 1.2 }] }]], fx: { dust: 20 } }, { angle: 'high', score: 'grief', set: 'harbour' }),
      mixin({ from: 2, d: 4.0, size: 'ews', angle: 'low', move: 'tiltup', score: 'dread', hit: 'braam', shake: 0.5, cine: { pal: 'clock', light: { x: 0.62, y: 260, r: 0 }, layers: [boss(0.4, 'boss_orologiaio', 0.62, 800, 42, { ink: 0.55 }), [0.55, 'haze', { y: 610, h: 110, a: 0.6 }], [0.7, 'floor', { y: 634, sheen: 1 }], hero(0.2, 630, 2.8, {})], fx: { embers: 24, emberCol: '#c890ff', dust: 26 } } }, { size: 'ws', sfx: 'radio', set: 'orologio' }),
      mixin({ from: 3, d: 4.4, size: 'ws', move: 'crab', cine: { pal: 'clock', light: { x: 0.3, y: 240, r: 0 }, layers: [[0.2, 'gears', { list: [[0.84, 220, 260, 28, 1]], v: 0.1 }], [0.45, 'army', { x: 0.1, y: 600, s: 24, n: 7, v: 0, still: 1 }], [0.6, 'haze', { y: 610, h: 80 }], [0.8, 'waiter', { x: 0.8, y: 690, s: 0.7 }], hero(0.24, 640, 11, { v: 5 })], fx: { dust: 40, shafts: { n: 4, a: 0.2, spread: 0.8 } } } }, { score: 'march', set: 'orologio' }),
      nonna(4, 4.2, { ex: 'worry', 'do': 'cup', cuff: '#6a4a86', s: 1 }, { score: 'home', move: null })
    ]);

    // the fight for the lost hour: the rider brings the proof, he does not want to see it
    var OC = { pal: 'clock', light: { x: 0.24, y: 330, r: 0 } }, OG = [0.1, 'gears', { list: [[0.12, 200, 190, 24, 1], [0.92, 560, 240, 28, -1], [0.3, 560, 130, 18, -1]], v: 0.18 }], OF = [0.7, 'floor', { y: 616, slabs: 1, sheen: 1 }], ofx = { embers: 26, emberCol: '#c890ff', dust: 24, shafts: { n: 5, a: 0.16, spread: 0.9 } };
    stage('boss_orologiaio_intro', [
      { from: 0, d: 4.0, size: 'ecu', frame: 'insert', move: 'pull', score: 'silence', at: [{ t: 1.2, score: 'time' }], sfx: null, cine: mixin({ layers: [[1, 'insert', { k: 'ganeye', x: 0.5, y: 360 }]], fx: { dust: 14 } }, OC) },
      { from: 1, d: 4.0, size: 'ews', angle: 'low', move: 'crane', sfx: null, cine: mixin({ layers: [OG, boss(0.34, 'boss_orologiaio', 0.64, 820, 40, { ink: 0.62, speed: 0.5 }), [0.42, 'haze', { y: 590, h: 110, a: 0.6 }], OF, hero(0.2, 610, 2.8, { v: 7 })], fx: ofx }, OC) },
      { from: 2, d: 3.6, size: 'cu', hit: 'tick', sfx: null, cine: mixin({ layers: [OG, [0.9, 'clock', { x: 0.4, y: 350, r: 250, h: 13, tick: 5, v: 1, dir: -9 }]], fx: ofx, cam: [0, 0, 1, 0, 0, 1.03] }, OC) },
      { d: 3.4, who: 'rider', size: 'ecu', frame: 'insert', score: 'silence', line: L3('Leggi che cosa c\'è scritto qui! Tua madre è tornata e ti ha aspettato.', 'Lies mal, was hier steht! Deine Mutter ist zurückgekommen und hat auf dich gewartet.', '¡Lee lo que pone aquí! Tu madre volvió y te estuvo esperando.'), cine: mixin({ layers: [[0.3, 'glow', { x: 0.5, y: 300, r: 620, a: 0.5 }], [1, 'insert', { k: 'page' }]], fx: { dust: 24 }, cam: [0, 14, 1, 0, 0, 1.02] }, OC) },
      { d: 1.8, size: 'cu', focus: 'shallow', fd: 1, cine: mixin({ layers: [OG, [1, 'bust', { who: 'hero', x: 0.35, y: 400, s: 1, ex: ['firm', 0.7, 'tender'] }]], cam: [0, 0, 1, 0, 0, 1.03] }, { pal: 'clock', light: { x: 0.74, y: 260, r: 0 } }) },
      { d: 3.6, who: 'boss', size: 'fs', frame: 'ots', angle: 'low', score: 'dread', shake: 0.3, line: L3('È una bugia! Nessuno mi ha mai aspettato.', 'Das ist gelogen! Auf mich hat nie jemand gewartet.', '¡Es mentira! A mí nunca me ha esperado nadie.'), cine: mixin({ layers: [OG, boss(0.5, 'boss_orologiaio', 0.66, 790, 34, { ink: 0.35 }), OF, [1, 'shoulder', { x: 0.17 }]], fx: ofx, cam: [0, 0, 1, 0, 0, 1.03] }, OC), at: [{ t: 2.8, hit: 'smash', rise: 8 }] },
      { from: 3, d: 4.4, size: 'fs', angle: 'low', move: 'tiltup', at0: 0.5, amt: 0.7, score: 'dread', hit: 'braam', flash: 0.5, shake: 0.7, impact: 1, cine: mixin({ layers: [OG, boss(0.95, 'boss_orologiaio', 0.6, 830, 43, { s1: 45, ink: 0.06, haze: 0 }), [0.97, 'haze', { y: 640, h: 90, a: 0.4 }]], fx: ofx }, OC) },
      { d: 1.3, size: 'cu', frame: 'insert', angle: 'low', hit: 'tick', cine: mixin({ layers: [OG, [1, 'emblem', { k: 'dial', x: 0.62, y: 324, r: 104 }]], fx: ofx, cam: [0, 0, 1, 0, 0, 1] }, OC) }
    ]);
    stage('boss_orologiaio_defeat', [
      { from: 0, d: 3.2, size: 'cu', frame: 'insert', score: 'silence', hit: 'braam', flash: 0.7, shake: 0.9, impact: 1, cine: mixin({ layers: [OG, [1, 'emblem', { k: 'dial', x: 0.62, y: 324, r: 104, hurt: 1 }]], fx: { dust: 40, debris: 12 }, cam: [0, 0, 1, 0, 0, 1.03] }, OC) },
      { d: 2.6, size: 'ws', angle: 'high', score: 'grief', cine: mixin({ layers: [[0.1, 'gears', { list: [[0.12, 200, 190, 24, 1], [0.92, 560, 240, 28, -1]], v: 0.001 }], boss(0.7, 'boss_orologiaio', 0.62, 800, 32, { down: true, ink: 0.3 }), OF, hero(0.2, 616, 10, {})], fx: { dust: 60, wind: 6 }, cam: [0, 0, 1, 0, 0, 1.03] }, OC) },
      { from: 1, d: 4.0, size: 'ecu', cine: mixin({ layers: [[0.3, 'glow', { x: 0.5, y: 300, r: 620, a: 0.45 }], [1, 'insert', { k: 'page' }], [1, 'glow', { x: 0.46, y: 360, r: 300, col: '#ffe6b0', a: 0.5, pulse: 1 }]], fx: { dust: 40, wind: 4 }, cam: [0, 0, 1, 0, 0, 1.03] }, OC) },
      { d: 2.2, size: 'cu', focus: 'shallow', fd: 1, cine: { pal: 'gold', light: { x: 0.74, y: 260, r: 0 }, layers: [[0.3, 'gears', { list: [[0.86, 200, 220, 26, 1]], v: 0.001 }], [1, 'bust', { who: 'hero', x: 0.35, y: 400, s: 1, ex: ['swallow', 0.9, 'tender'], cry: 0.45, cryAt: 0.9 }]], fx: { dust: 30, wind: 4 }, cam: [0, 0, 1, 0, 0, 1.03] } },
      { from: 2, d: 4.2, size: 'ws', score: 'wonder', hit: 'title', cine: { pal: 'gold', light: { x: 0.6, y: 300, r: 60 }, layers: [[0.1, 'gears', { list: [[0.16, 220, 210, 26, 1], [0.9, 520, 240, 28, -1]], v: 0.12 }], [0.4, 'glow', { x: 0.6, y: 320, r: 560, col: '#fff0d0', a: 0.8 }], OF, hero(0.3, 614, 9, { v: 8 })], fx: { dust: 60, wind: 6, shafts: { n: 6, a: 0.24, spread: 1 } }, cam: [0, 0, 1, 0, 0, 1.03] } },
      { d: 2.6, size: 'ews', move: 'pull', score: 'silence', cine: { pal: 'gold', light: { x: 0.5, y: 360, r: 90 }, layers: [[0.2, 'glow', { x: 0.5, y: 360, r: 900, col: '#fff8e8', a: 1 }], OF, hero(0.5, 610, 3, {}), [1, 'fade', { col: '#fffaf0', a0: 0, a1: 1, at: 0.3, d: 1.5 }]], fx: { dust: 60, wind: 4 } } }
    ]);

    // the king falls, the way home is free: one place in the boat. The point of no return
    stage('boss_rottame_defeat', [
      { d: 1.4, size: 'cu', frame: 'insert', angle: 'high', score: 'silence', hit: 'metal', cine: { pal: 'red', light: { x: 0.22, y: 420, r: 0 }, layers: [[0.2, 'scrap', { y: 560, h: 160, seed: 4 }], [1, 'emblem', { k: 'pan', x: 0.62, y: 324, r: 108, hurt: 1 }]], fx: { dust: 30 }, cam: [0, 0, 1, 0, 0, 1] } },
      { from: 0, d: 3.2, size: 'fs', angle: 'low', hit: 'braam', flash: 0.7, shake: 0.9, impact: 1, cine: { pal: 'red', light: { x: 0.22, y: 420, r: 34 }, layers: [[0.1, 'scrap', { y: 540, h: 330, seed: 4 }], boss(0.8, 'boss_rottame', 0.62, 650, 43, { down: true, ink: 0.25 }), [0.84, 'smoke', { x: 0.67, y: 560, n: 12, h: 420, w: 70 }], [0.9, 'scrap', { y: 670, h: 60, n: 6 }]], fx: { debris: 26, dust: 20 }, cam: [0, 0, 1.06, 0, 0, 1] } },
      { from: 1, d: 3.4, size: 'cowboy', frame: 'hip', score: 'comic', cine: { pal: 'red', light: { x: 0.22, y: 420, r: 34 }, layers: [[0.1, 'scrap', { y: 540, h: 300, seed: 4 }], boss(0.6, 'boss_rottame', 0.66, 640, 38, { down: true, ink: 0.3 }), [0.7, 'scrap', { y: 660, h: 60, n: 6 }], [1, 'hip', { x: 0.17 }]], fx: { dust: 24 }, cam: [0, 0, 1, 6, 0, 1.02] } },
      guze(2, 3.6, { ex: ['happy', 1.8, 'firm'], 'do': 'screw' }, { score: 'home', hit: 'title' }),
      { d: 3.8, size: 'ews', angle: 'high', move: 'pan', score: 'grief', line: L3('Al porto sta per partire una barca per la Sicilia, e con l\'ultimo posto libero potresti tornare a casa.', 'Im Hafen legt gleich ein Boot nach Sizilien ab, und auf dem letzten freien Platz könntest du nach Hause fahren.', 'En el puerto está a punto de salir una barca hacia Sicilia, y en el último sitio libre podrías volver a casa.'), cine: { pal: 'dusk', light: { x: 0.74, y: 440, r: 46 }, layers: [[0.3, 'sea', { y: 500, glit: 1 }], [0.55, 'luzzi', { list: [[0.66, 560, 1.3]], v: 0 }], [0.75, 'floor', { y: 624, slabs: 1 }], hero(0.26, 620, 8, {})], fx: { dust: 14 } } },
      { d: 3.6, who: 'bambina', size: 'mcu', frame: 'two', line: L3('Posso venire anch\'io? Il mio papà mi aspetta in Sicilia!', 'Darf ich mitfahren? Mein Papa wartet in Sizilien auf mich!', '¿Puedo ir yo? ¡Mi papá me espera en Sicilia!'), cine: { pal: 'dusk', light: { x: 0.8, y: 420, r: 40 }, layers: [[0.3, 'sea', { y: 440, glit: 1 }], [0.4, 'luzzi', { list: [[0.84, 470, 0.7]], v: 0 }], [0.9, 'people', { y: 690, s: 290, list: [{ x: 0.3, coat: '#8a6a48', scarf: '#c0392b', helm: 1, cast: 'hero', ex: ['worry', 1.8, 'tender'] }, { x: 0.5, coat: '#d8a04a', skirt: 1, tall: 1.72, wide: 0.92, k: 0.62, flip: 1, cast: 'bambina', ex: ['worry', 2, 'sad'], hair: '#5a3018', arm: 0.32 }] }]], cam: [0, 0, 1, 0, 0, 1.03] } },
      { d: 3.6, who: 'rider', size: 'cu', focus: 'shallow', fd: 1, move: 'push', score: 'silence', line: L3('Vai tu, il tuo papà ti starà già aspettando! Io prendo la prossima barca.', 'Fahr du mit, dein Papa wartet bestimmt schon! Ich nehme das nächste Boot.', '¡Ve tú, seguro que tu papá ya te está esperando! Yo tomo la próxima barca.'), cine: { pal: 'dusk', light: { x: 0.8, y: 260, r: 0 }, layers: [[0.3, 'sea', { y: 440, glit: 1 }], [1, 'bust', { who: 'hero', x: 0.36, y: 400, s: 1, ex: ['sad', 0.9, 'swallow', 1.7, 'tender'], tilt: 0.08, look: 1 }]], fx: { dust: 12 } } },
      { d: 3.8, size: 'ws', frame: 'ots', score: 'home', line: L3('La barca parte, e la bambina ti saluta a lungo con la mano.', 'Das Boot fährt los, und das Mädchen winkt dir noch lange zu.', 'La barca se va, y la niña te dice adiós con la mano un buen rato.'), cine: { pal: 'dusk', light: { x: 0.7, y: 470, r: 20 }, layers: [[0.3, 'sea', { y: 470, glit: 1 }], [0.4, 'luzzi', { list: [[0.62, 500, 0.45]], v: 34 }], [0.42, 'lantern', { x: 0.66, y: 470, r: 7, sea: 500 }], [1, 'shoulder', { x: 0.2 }]], cam: [0, 0, 1.03, 0, 0, 1] } },
      { d: 2.4, size: 'ews', angle: 'top', move: 'crane', score: 'silence', hit: 'subdrop', cine: { pal: 'dusk', light: { x: 0.2, y: 100, r: 0 }, layers: [[0.5, 'tracks', { y: 446 }], [0.9, 'glow', { x: 0.42, y: 446, r: 90, col: '#ff3a20', a: 0.9 }], [0.9, 'glow', { x: 0.42, y: 446, r: 22, col: '#ffb0a0', a: 1 }]], fx: { dust: 40, wind: 20 } } }
    ]);

    // the finale. sc.pick chooses the version of the table by what the player decided
    var HOME = { x: 0.24, y: 240, r: 0 }, GAN = { coat: '#7a6a5a', hair: '#8a8078', beard: '#b8b0a4', cast: 'gan', ex: 'tender', tall: 1.7, wide: 0.86 }, MUM = { cast: 'madre', ex: 'tender', coat: '#7a4a5a', skirt: 1, hair: '#2a1c18', bun: 1, tall: 1.62 }, CAR = { coat: '#6a4a86', hair: '#d8d2cc', hat: '#d8b060', skirt: 1, tall: 1.6, glasses: 1, cast: 'nonna', ex: 'happy' }, RID = { coat: '#8a6a48', scarf: '#c0392b', hair: '#4a3022', helm: 1, cast: 'hero', ex: 'tender' }, MIL = { cast: 'mila', ex: 'happy', coat: '#f2c230', hair: '#4a2a1a', tall: 1.68 };
    var VERS = {
      table: [
        { d: 4.0, who: 'nonna', size: 'mws', line: L3('Vieni anche tu, Ġan! Ti ho tenuto in caldo un piatto.', 'Komm du auch, Ġan! Ich habe dir einen Teller warm gehalten.', '¡Ven tú también, Ġan! Te he guardado un plato caliente.'), cine: { pal: 'home', light: HOME, layers: [[0.3, 'room', { window: 0.78, shelf: 0.3, lamp: 0.5 }], [0.8, 'people', { y: 690, s: 215, list: [mixin({ x: 0.36, arm: 0.5 }, CAR), mixin({ x: 0.66, sit: 1, flip: 1 }, GAN)] }], [0.95, 'table', { y: 610 }]], fx: { dust: 20 }, cam: [0, 0, 1, 0, 0, 1.03] } },
        { d: 4.0, who: 'gan', size: 'mcu', move: 'push', line: L3('Grazie! È bello quando qualcuno ti aspetta.', 'Danke! Es ist schön, wenn jemand auf einen wartet.', '¡Gracias! Es bonito que alguien te espere.'), cine: { pal: 'home', light: HOME, layers: [[0.3, 'room', { window: 1, shelf: 1, lamp: 1 }], [0.9, 'people', { y: 850, s: 366, list: [mixin(mixin({}, GAN), { x: 0.6, flip: 1, ex: 'happy' })] }]], fx: { dust: 20 } } }],
      ship: [
        { d: 4.0, who: 'nonna', size: 'ews', line: L3('Ġan, guarda chi ti aspetta vicino alla nave. È tua madre!', 'Ġan, schau mal, wer da am Schiff auf dich wartet. Das ist deine Mutter!', 'Ġan, mira quién te espera junto al barco. ¡Es tu madre!'), cine: { pal: 'dusk', light: { x: 0.62, y: 430, r: 44 }, layers: [[0.3, 'ferry', { x: 0.74, y: 540, s: 0.55 }], [0.4, 'sea', { y: 536, glit: 1 }], [0.75, 'floor', { y: 624, slabs: 1 }], [0.8, 'people', { y: 640, s: 62, list: [mixin({ x: 0.3 }, CAR), mixin({ x: 0.42 }, GAN), mixin({ x: 0.54, flip: 1, arm: 0.6 }, MUM)] }]], fx: { dust: 20 }, cam: [-8, 0, 1, 8, 0, 1.02] } },
        { d: 4.0, who: 'rider', size: 'ws', move: 'pull', line: L3('Buon viaggio a tutti e due, e riguardatevi!', 'Gute Reise, ihr beiden, und passt gut auf euch auf!', '¡Buen viaje a los dos, y cuidaos mucho!'), cine: { pal: 'dusk', light: { x: 0.62, y: 440, r: 50 }, layers: [[0.3, 'ferry', { x: 0.6, y: 530, s: 0.4, v: 16 }], [0.35, 'sea', { y: 526, glit: 1 }], [0.9, 'people', { y: 700, s: 200, ink: 0.6, list: [mixin({ x: 0.2, arm: 0.6 }, CAR), mixin({ x: 0.33 }, RID)] }]], fx: { dust: 20 } } }],
      keeper: [
        { d: 4.0, who: 'nonna', size: 'ws', line: L3('Ġan, ti lascio la cena davanti alla porta. Puoi venire da noi quando vuoi!', 'Ġan, ich stelle dir das Essen vor die Tür. Du kannst jederzeit zu uns kommen!', 'Ġan, te dejo la cena delante de la puerta. ¡Puedes venir con nosotros cuando quieras!'), cine: { pal: 'clock', light: { x: 0.62, y: 380, r: 0 }, layers: [[0.5, 'towerdoor', { x: 0.62, y: 640, open: 0.35, at: 1.6 }], [0.8, 'floor', { y: 640, slabs: 1 }], [0.9, 'people', { y: 690, s: 190, list: [mixin({ x: 0.34, arm: 0.3 }, CAR)] }]], fx: { dust: 24 }, cam: [0, 0, 1, 0, 0, 1.03] } },
        { d: 4.0, who: 'rider', size: 'cu', focus: 'shallow', fd: 1, line: L3('Per ora vuole stare ancora un po\' da solo. Però guarda, ha lasciato la porta aperta.', 'Er möchte noch ein bisschen allein sein. Aber schau, er hat die Tür offen gelassen.', 'De momento quiere estar solo un rato más. Pero mira, ha dejado la puerta abierta.'), cine: { pal: 'home', light: { x: 0.8, y: 300, r: 0 }, layers: [[0.4, 'towerdoor', { x: 0.86, y: 700, open: 0.35, at: -9 }], [1, 'bust', { who: 'hero', x: 0.36, y: 400, s: 1, ex: 'smile', 'do': 'cup' }]], cam: [0, 0, 1, 0, 0, 1.03] } }],
      hidden: [
        { d: 4.0, who: 'nonna', size: 'ws', line: L3('Sedetevi, voi due! Avrete un sacco di cose da raccontarvi.', 'Setzt euch, ihr zwei! Ihr habt euch bestimmt viel zu erzählen.', '¡Sentaos los dos! Seguro que tenéis muchas cosas que contaros.'), cine: { pal: 'home', light: HOME, layers: [[0.3, 'room', { window: 0.8, shelf: 0.3, lamp: 0.5 }], [0.8, 'people', { y: 690, s: 205, list: [mixin({ x: 0.24, arm: 0.4 }, CAR), mixin({ x: 0.48, sit: 1 }, MUM), mixin({ x: 0.7, sit: 1, flip: 1 }, GAN)] }], [0.95, 'table', { y: 612 }]], fx: { dust: 26 }, cam: [0, 0, 1, 0, 0, 1.03] } },
        { d: 4.0, who: 'gan', size: 'ws', frame: 'two', move: 'push', line: L3('Mamma, mi hai aspettato davvero!', 'Mama, du hast wirklich auf mich gewartet!', '¡Mamá, de verdad me has esperado!'), cine: { pal: 'gold', light: { x: 0.62, y: 330, r: 60 }, layers: [[0.3, 'whitedoor', { x: 0.62, y: 360, h: 470 }], [0.7, 'floor', { y: 620, sheen: 1 }], [0.9, 'people', { y: 680, s: 210, ink: 0.5, list: [mixin({ x: 0.55, arm: 0.35 }, MUM), mixin({ x: 0.43 }, GAN)] }]], fx: { dust: 30 } } }]
    };
    var FA = [
      { d: 3.4, who: 'nonna', size: 'cu', frame: 'insert', score: 'silence', sfx: null, at: [{ t: 2.35, hit: 'metal', sfx: 'finish' }], line: L3('Sentite? Gli orologi fanno di nuovo tic tac! Venite tutti a tavola!', 'Hört ihr das? Die Uhren ticken wieder! Kommt alle zu Tisch!', '¿Lo oís? ¡Los relojes vuelven a hacer tictac! ¡Todos a la mesa!'), cine: { pal: 'home', light: HOME, layers: [[0.3, 'room', { window: 1, shelf: 1, lamp: 1 }], [1, 'insert', { k: 'ladle', at: 2.2 }], [1, 'fade', { col: '#fffaf0', a0: 1, a1: 0, at: 1.5, d: 0.7 }]], cam: [0, 0, 1, 0, 0, 1] } },
      { d: 3.6, who: 'rider', size: 'ews', move: 'crane', score: 'finale', at: [{ t: 1.6, sfx: 'horn' }], line: L3('Guardate, al porto sta arrivando la nave di Mila!', 'Schaut mal zum Hafen, da kommt Milas Schiff!', '¡Mirad, al puerto está llegando el barco de Mila!'), cine: { pal: { base: 'dusk', haze: '#a8a4b0', hz: 0.9 }, light: { x: 0.2, y: 330, r: 0 }, layers: [[0.25, 'ferry', { x: 0.66, y: 520, s: 0.24, v: -9, flip: 1 }], [0.27, 'glow', { x: 0.655, y: 478, r: 34, col: '#ffd21a', a: 0.9 }], [0.3, 'sea', { y: 516, glit: 1 }], [0.5, 'haze', { y: 530, h: 170, a: 0.8 }], [0.7, 'lighthouse', { x: 0.2, y: 600, s: 0.9 }], [0.8, 'dunes', { y: 640, h: 40 }]], fx: { dust: 24, wind: 20 } } },
      { d: 3.6, who: 'rider', size: 'mcu', frame: 'two', line: L3('Mila, mi dispiace tanto per il nostro litigio.', 'Mila, es tut mir so leid, dass wir uns gestritten haben.', 'Mila, siento mucho que nos peleáramos.'), cine: { pal: 'gold', light: { x: 0.5, y: 420, r: 60 }, layers: [[0.2, 'ferry', { x: 0.84, y: 520, s: 0.7 }], [0.3, 'sea', { y: 510, glit: 1 }], [0.7, 'floor', { y: 660, slabs: 1 }], [0.9, 'people', { y: 850, s: 366, list: [mixin(mixin({}, RID), { x: 0.38, ex: 'sad' }), mixin({ x: 0.58, flip: 1 }, MIL)] }]], fx: { dust: 24 }, cam: [0, 0, 1, 0, 0, 1.03] } },
      { d: 3.8, who: 'mila', size: 'ws', move: 'pull', line: L3('Anche a me! Sono così felice di essere qui con te.', 'Mir auch! Ich bin so froh, dass ich jetzt bei dir bin.', '¡Yo también! Me alegro tanto de estar aquí contigo.'), cine: { pal: 'gold', light: { x: 0.36, y: 420, r: 80 }, layers: [[0.2, 'ferry', { x: 0.72, y: 560, s: 0.9 }], [0.3, 'sea', { y: 552, glit: 1 }], [0.35, 'birds', { x: 0.3, y: 220, n: 9, v: 12 }], [0.7, 'floor', { y: 630, slabs: 1 }], [0.9, 'people', { y: 652, s: 104, list: [mixin(mixin({}, RID), { x: 0.3, ex: 'happy' }), mixin({ x: 0.365, flip: 1 }, MIL)] }]], fx: { dust: 24 } } },
      { d: 4.0, who: 'nonna', size: 'ws', move: 'pull', hit: 'choirshout', line: L3('Accomodatevi, ce n\'è per tutti, anche per chi fino a ieri litigava con noi!', 'Setzt euch, hier ist genug für alle da, auch für die, mit denen wir uns gestern noch gestritten haben!', 'Sentaos, que hay para todo el mundo, ¡también para los que ayer aún se peleaban con nosotros!'), cine: { pal: 'home', light: { x: 0.5, y: 240, r: 0 }, layers: [[0.25, 'room', { window: 1, shelf: 1, lamp: 1 }], [0.5, 'people', { y: 640, s: 170, list: [{ x: 0.1, coat: '#2a5a7a', hat: '#e8d8a8', beard: '#d8d0c0', cast: 'pescatore', ex: 'happy', wide: 1.2 }, { x: 0.21, coat: '#4a2a34', hair: '#8a8078', beard: '#5a4a44', cast: 'corsaro', ex: 'smile', tall: 1.85, wide: 1.2 }, mixin({ x: 0.33, arm: 0.5 }, RID), mixin({ x: 0.44, flip: 1 }, MIL), mixin({ x: 0.55 }, CAR), { x: 0.66, coat: '#3f6a8c', hat: '#b8341f', beard: '#4a4440', cast: 'guze', ex: 'happy', wide: 1.25, flip: 1 }, { x: 0.78, coat: '#3d3560', hair: '#c8d8e0', cast: 'strega', ex: 'sly', skirt: 1, flip: 1 }, { x: 0.9, coat: '#22314f', hat: '#f4ecd8', cast: 'ammiraglio', ex: 'proud', tall: 1.8, flip: 1 }] }], [0.8, 'waiter', { x: 0.94, y: 640, s: 0.6 }], [0.9, 'table', { y: 600 }]], fx: { dust: 20 } } }
    ], FB = [
      { d: 3.0, who: 'rider', size: 'cu', focus: 'shallow', fd: 1, score: 'silence', line: L3('Oggi non vado più da nessuna parte. Resto qui con voi.', 'Heute fahre ich nirgendwo mehr hin. Ich bleibe hier bei euch.', 'Hoy ya no voy a ninguna parte. Me quedo aquí con vosotros.'), cine: { pal: 'gold', light: { x: 0.8, y: 260, r: 0 }, layers: [[0.3, 'room', { window: 0.8, shelf: 0.2, lamp: 0.5 }], [1, 'bust', { who: 'hero', x: 0.36, y: 390, s: 0.92, ex: 'happy', 'do': 'brake' }]], fx: { dust: 24 }, cam: [0, 0, 1, 0, 0, 1.03] } },
      { d: 3.8, who: 'guze', size: 'ews', angle: 'low', score: 'silence', hit: 'title', rise: 2, at: [{ t: 2.6, hit: 'tick' }], card: { k: L3('MONDO 4 · FINALE', 'WELT 4 · FINALE', 'MUNDO 4 · FINAL'), t: L3('FINE', 'ENDE', 'FIN'), big: true }, line: L3('Guardate, è mezzanotte e un minuto. Gli orologi funzionano di nuovo!', 'Schaut mal, es ist eine Minute nach Mitternacht. Die Uhren laufen wieder!', 'Mirad, son las doce y un minuto. ¡Los relojes vuelven a funcionar!'), cine: { pal: 'night', light: { x: 0.2, y: 180, r: 24 }, stars: 0.9, layers: [[0.2, 'town', { y: 560, s: 0.6, lights: 1 }], [0.5, 'church', { x: 0.7, y: 590, s: 2.4, h1: 0.017, h2: 0.017, ck: 1.35 }], [0.9, 'table', { y: 570 }], [1, 'insert', { k: 'plate', x: 0.3, y: 640, s: 0.5, at: 0.8 }], [1, 'glow', { x: 0.3, y: 600, r: 420, col: '#E8923A', a: 0.4 }]], cam: [0, 0, 1, 0, 0, 1] } }
    ];
    var placeOf = function (q) { var l = (q.cine && q.cine.layers || []).map(function (x) { return x[1]; }); return l.indexOf('ferry') >= 0 ? 'harbour' : (l.indexOf('town') >= 0 ? 'night' : (l.indexOf('towerdoor') >= 0 ? 'orologio' : undefined)); };
    SCENES.finale4.pick = function (e) { return FA.concat(VERS[e] || VERS.table, FB).map(function (q) { return mixin({ paint: 'cafe_int', p: {}, set: placeOf(q) }, q); }); };
    SCENES.finale4.shots = FA.concat(VERS.table, FB).map(function (q) { return mixin({ paint: 'cafe_int', p: {}, set: placeOf(q) }, q); });

    stage('prologue', [
      V(0, 3.8, 'ews', 'crane', { pal: 'night', light: { x: 0.78, y: 170, r: 20 }, stars: 0.9, layers: [[0.2, 'town', { y: 600, s: 0.8, lights: 1, hill: 110, churches: [[0.62, 1.5]], until: 2.1 }], [0.2, 'town', { y: 600, s: 0.8, hill: 110, churches: [[0.62, 1.5]], from: 2.0, fadeIn: 0.1 }], [0.4, 'sea', { y: 604, glit: 1 }], [0.95, 'fg', { k: 'rock', side: -1 }]] }, { score: 'mystery', at: [{ t: 2.05, hit: 'subdrop', score: 'silence' }], why: 'the light goes' }),
      V(1, 3.4, 'ecu', 'push', { pal: TEAL, light: { x: 0.4, y: -60, r: 0 }, layers: [[0.6, 'cable', { x: 0.56, y: 400, dead: 2.3 }], [0.8, 'dunes', { y: 650, h: 50 }], [0.85, 'bubbles', { n: 34 }]], fx: { dust: 34, wind: 4, shafts: { n: 4, a: 0.12, dir: 1.5, spread: 0.6 } } }, { frame: 'insert', sfx: 'explode', shake: 0.6, hit: 'smash' }),
      V(2, 3.6, 'ws', 'crab', { pal: 'dusk', light: { x: 0.5, y: 440, r: 50 }, layers: [[0.25, 'tankers', { y: 520 }], [0.35, 'sea', { y: 520, glit: 1 }], [0.95, 'fg', { k: 'rail' }]], fx: { dust: 18 } }, { amt: 0.6 }),
      V(3, 3.6, 'fs', 'track', { pal: 'red', light: { x: 0.24, y: 430, r: 46 }, layers: [[0.2, 'scrap', { y: 560, h: 200, seed: 3 }], [0.4, 'smoke', { x: 0.8, y: 560, n: 14, h: 420, w: 70 }], [0.7, 'dunes', { y: 610, h: 40 }], [0.75, 'convoy', { y: 640, s: 34 }]], fx: { sand: 40, wind: 200, embers: 16 } }, { angle: 'low', score: 'march' }),
      V(4, 3.2, 'ms', null, { pal: 'red', light: { x: 0.5, y: 440, r: 60 }, layers: [[0.2, 'scrap', { y: 600, h: 120, seed: 7 }], [0.8, 'banners', { y: 660 }]], fx: { sand: 50, wind: 260 }, cam: [0, 6, 1, 0, -6, 1.02] }, { angle: 'low' }),
      V(5, 4.2, 'fs', 'tiltup', { pal: 'red', light: { x: 0.62, y: 380, r: 70 }, layers: [[0.2, 'cranes', { x: 0.3, y: 560, s: 1.2 }], [0.3, 'smoke', { x: 0.86, y: 560, n: 16, h: 500, w: 90 }], boss(0.7, 'boss_corsaro', 0.62, 690, 44, { ink: 0.93, haze: 0.05 }), [0.8, 'haze', { y: 640, h: 90, a: 0.6 }], hero(0.12, 640, 5)], fx: { embers: 34 } }, { angle: 'low', score: 'dread', hit: 'braam', rise: 4, shake: 0.4 }),
      guze(6, 3.6, { ex: 'happy' }, { score: 'home' }),
      V(7, 3.8, 'ews', 'drone', { pal: 'dawn', light: { x: 0.22, y: 470, r: 44 }, layers: [[0.1, 'sandwall', { x: 0.52, w: 0.7, h: 560, y: 590 }], [0.3, 'dunes', { y: 590, h: 14, n: 3 }], [0.7, 'dunes', { y: 640, h: 30, ripple: 1 }], hero(0.24, 612, 2.8, { v: 16, dust: 1 })], fx: { sand: 30, wind: 120 } }, { score: 'wonder' }),
      V(8, 4.2, 'cu', null, { pal: 'dawn', light: { x: 0.2, y: 330, r: 40 }, layers: [[0.2, 'dunes', { y: 580, h: 40 }], [1, 'insert', { k: 'tyre', x: 0.5, y: 360, s: 0.65, v: 2.2, spark: 0 }]], fx: { dust: 24, wind: 60 }, cam: [0, 0, 1, 0, 0, 1] }, { angle: 'ground', frame: 'insert', hit: 'title', rise: 2 })
    ]);
    stage('ch1', [
      V(null, 1.8, 'ews', 'crane', { pal: 'gold', light: { x: 0.3, y: 200, r: 0 }, layers: [[1, 'mapview', { rose: [0.5, 360, 216] }]], fx: { dust: 14 } }, { angle: 'top', score: 'wonder' }),
      mixin(V(0, 5.2, 'ews', 'crane', { pal: 'dawn', light: { x: 0.3, y: 450, r: 54 }, layers: [[0.1, 'cliff', { side: 1, w: 0.5, y: 560, top: 170 }], [0.25, 'sea', { y: 540, glit: 1 }], [0.35, 'birds', { x: 0.2, y: 260, n: 9, v: 14 }], [0.7, 'dunes', { y: 626, h: 20, ripple: 1 }], hero(0.2, 612, 2.6, { v: 14, dust: 1 })], fx: { dust: 30, wind: 50 } }, { angle: 'aerial', hit: 'title' }), { set: 'coast' }),
      race(1, 4.4, 'dawn', { s: 20 }, { set: 'coast' }),
      V(2, 5.0, 'ews', 'tiltup', { pal: 'red', light: { x: 0.62, y: 400, r: 110 }, layers: [[0.2, 'cranes', { x: 0.26, y: 580, s: 1 }], [0.3, 'smoke', { x: 0.88, y: 580, n: 16, h: 480, w: 90 }], boss(0.4, 'boss_corsaro', 0.62, 690, 40, { ink: 0.93 }), [0.5, 'haze', { y: 600, h: 110, a: 0.6 }], [0.7, 'dunes', { y: 606, h: 18 }], hero(0.16, 600, 2.8, {})], fx: { embers: 34 } }, { angle: 'low', score: 'dread', hit: 'braam', set: 'harbour' }),
      feel(3.0, 'dawn', 'firm', null, { from: 3, score: 'wonder', set: 'coast' }),
      mixin(V(4, 4.0, 'ws', 'tiltup', { pal: 'dusk', light: { x: 0.5, y: 420, r: 50 }, layers: [boss(0.3, 'boss_pescatore', 0.22, 650, 34, { ink: 0.75 }), boss(0.3, 'boss_rottame', 0.78, 660, 30, { ink: 0.75 }), [0.45, 'haze', { y: 590, h: 110, a: 0.6 }], [0.7, 'dunes', { y: 628, h: 16 }], hero(0.5, 622, 3, {})], fx: { sand: 30, wind: 90 } }, { angle: 'low', score: 'dread', hit: 'subdrop' }), { set: 'desert', score: 'dread' }),
      race(null, 1.3, 'dawn', { s: 36 }, { size: 'fs', hit: 'metal', set: 'coast' }),
      sunride(5, 4.4, 'dusk', {}, { score: 'home' }),
      mixin(V(6, 3.8, 'ws', 'track', { pal: 'dawn', light: { x: 0.24, y: 440, r: 44 }, layers: [[0.15, 'town', { y: 560, s: 0.8, hill: 40, churches: [[0.7, 1.2]] }], [0.25, 'sea', { y: 566, glit: 1 }], [0.7, 'floor', { y: 612, sheen: 1 }], hero(0.38, 612, 14, { v: 34, dust: 1 }), [0.95, 'haze', { y: 610, h: 90, a: 0.5, from: 2.6 }], [1, 'fg', { k: 'palm', side: -1 }]], fx: { dust: 30, wind: 90 } }, {  }), { set: 'coast' })
    ]);
    stage('ch2', [
      V(null, 1.8, 'ews', 'crane', { pal: 'gold', light: { x: 0.3, y: 200, r: 0 }, layers: [[1, 'mapview', { pin: [0.42, 0.62, 22], line: [0.42, 0.62, 0.56, 0.74] }]], fx: { dust: 14 } }, { angle: 'top', score: 'wonder' }),
      mixin(V(0, 5.2, 'ews', 'drone', { pal: 'noon', light: { x: 0.14, y: 400, r: 0 }, layers: [STORM(0.8, 0.84), hero(0.74, 612, 2.4, { v: 14, dust: 1 })], fx: { sand: 30, wind: 160 } }, { hit: 'title' }), { set: 'desert' }),
      convoy(1, 4.6, 'dusk', {}, { score: 'march' }),
      mixin(V(2, 3.4, 'fs', null, { pal: 'noon', light: { x: 0.56, y: 330, r: 110 }, layers: [[0.3, 'dunes', { y: 560, h: 60, ripple: 1 }], [0.7, 'dunes', { y: 640, h: 40, ripple: 1 }], hero(0.42, 622, 40, { v: 14 }), [1, 'fg', { k: 'grass', side: 1 }]], fx: { sand: 40, wind: 200 }, cam: [0, 0, 1, 0, 0, 1.03] }, { angle: 'low' }), { set: 'desert' }),
      mixin(V(3, 4.0, 'ews', 'pan', { pal: 'storm', light: { x: 0.5, y: 380, r: 0 }, layers: [[0.1, 'stormclouds', { y: 180, s: 190 }], [0.2, 'lightning', { x: 0.84, per: 2 }], boss(0.3, 'boss_cavaliere', 0.22, 640, 38, { ink: 0.8 }), boss(0.3, 'boss_tempesta', 0.76, 700, 34, { ink: 0.7 }), [0.5, 'haze', { y: 596, h: 90, a: 0.5 }], [0.7, 'dunes', { y: 630, h: 14 }], hero(0.48, 622, 3, {})], fx: { sand: 40, wind: 240 } }, { score: 'dread', hit: 'boom' }), { size: 'ws', set: 'storm' }),
      race(null, 1.3, 'noon', { s: 36 }, { size: 'fs', hit: 'metal', set: 'desert' }),
      sunride(4, 3.6, 'gold', { sx: 0.5, r: 170 }, { score: 'wonder' }),
      speaker(5, 3.6, { score: 'comic' })
    ]);
    stage('ch3', [
      V(null, 1.4, 'ews', null, { pal: 'night', light: { x: 0.7, y: 360, r: 0 }, stars: 0.7, layers: [[0.3, 'sea', { y: 440, glit: 1 }], [0.4, 'lantern', { x: 0.7, y: 360, r: 21, sea: 446 }]], cam: [0, 0, 1, 0, 0, 1] }, { score: 'silence' }),
      V(0, 5.2, 'ews', 'crane', { pal: { base: 'night', haze: '#2a5868', sky: ['#04101c', '#0c2c40', '#23566a', '#d88a8a'] }, light: { x: 0.7, y: 470, r: 30 }, stars: 0.5, layers: [[0.1, 'cliff', { side: 1, w: 0.46, y: 560, top: 190 }], [0.16, 'cliff', { side: -1, w: 0.2, y: 560, top: 400 }], [0.35, 'sea', { y: 560, glit: 1 }], [0.7, 'dunes', { y: 606, h: 14 }], hero(0.34, 602, 3.2, { v: 5 })], fx: { dust: 14 } }, { angle: 'aerial', score: 'wonder', hit: 'title', set: 'coast' }),
      V(1, 4.2, 'ws', null, { pal: 'dusk', light: { x: 0.24, y: 440, r: 46 }, layers: [[0.3, 'ferry', { x: 0.62, y: 566, s: 0.8, v: 0 }], [0.35, 'sea', { y: 562, glit: 1 }], [0.7, 'floor', { y: 606, slabs: 1 }], hero(0.2, 600, 12, {})], fx: { dust: 14 }, cam: [-10, 0, 1, 10, 0, 1.03] }, { set: 'harbour', score: 'home' }),
      mixin(V(2, 3.8, 'ws', 'track', { pal: 'night', light: { x: 0.24, y: 190, r: 24 }, stars: 0.7, layers: [[0.15, 'megaliths', { x: 0.7, y: 570, s: 0.7 }], [0.4, 'fire', { x: 0.2, y: 588, s: 22 }], [0.4, 'fire', { x: 0.62, y: 584, s: 18 }], [0.7, 'dunes', { y: 620, h: 40 }], [0.75, 'convoy', { y: 644, s: 26 }]], fx: { embers: 24, sand: 24 } }, { score: 'march' }), { size: 'ews', set: 'temple' }),
      mixin(V(3, 3.8, 'ews', 'tiltup', { pal: 'dusk', light: { x: 0.6, y: 430, r: 60 }, layers: [[0.15, 'megaliths', { x: 0.3, y: 590, s: 0.8 }], boss(0.3, 'boss_gigante', 0.64, 690, 48, { ink: 0.86 }), [0.45, 'haze', { y: 590, h: 110, a: 0.6 }], [0.7, 'dunes', { y: 632, h: 14 }], hero(0.24, 624, 2.8, { v: 5 })], fx: { dust: 24 } }, { angle: 'low', hit: 'subdrop' }), { set: 'temple' }),
      race(4, 3.6, 'dusk', {}, { score: 'march', set: 'coast' }),
      V(5, 4.0, 'ms', null, { pal: 'night', light: { x: 0.62, y: 360, r: 0 }, layers: [[1, 'litwindow', { x: 0.62, y: 360, h: 360 }]], fx: { dust: 14 }, cam: [0, 0, 1, 0, 0, 1] }, { score: 'home', sfx: 'radio' })
    ]);
    stage('ending', [
      mixin(V(0, 4.2, 'ecu', 'push', { pal: TEAL, light: { x: 0.4, y: -60, r: 0 }, layers: [[0.6, 'cable', { x: 0.5, y: 360, join: 3.2 }], [0.6, 'insert', { k: 'giunto', x: 0.5, y: 360, s: 0.8 }], [0.8, 'dunes', { y: 650, h: 50 }], [0.85, 'bubbles', { n: 40 }]], fx: { dust: 34, wind: 4, shafts: { n: 5, a: 0.14, dir: 1.5, spread: 0.6 } } }, { frame: 'insert', score: 'mystery', at: [{ t: 2.4, score: 'silence' }, { t: 3.2, hit: 'smash', flash: 0.7 }] }), { set: 'mare' }),
      V(1, 4.4, 'ews', 'crane', { pal: 'night', light: { x: 0.78, y: 170, r: 20 }, stars: 0.9, layers: [[0.2, 'town', { y: 600, s: 0.8, hill: 110, churches: [[0.62, 1.5]] }], [0.2, 'town', { y: 600, s: 0.8, lights: 1, hill: 110, churches: [[0.62, 1.5]], from: 0.5, fadeIn: 1.8 }], [0.4, 'sea', { y: 604, glit: 1 }], [0.95, 'fg', { k: 'rock', side: -1 }]] }, { angle: 'aerial', sfx: 'finish', score: 'triumph', at: [{ t: 0.9, hit: 'choirshout' }] }),
      mixin(V(2, 3.6, 'ws', 'crab', { pal: 'dawn', light: { x: 0.3, y: 430, r: 40 }, layers: [[0.2, 'cranes', { x: 0.6, y: 580, s: 1.2 }], [0.6, 'floor', { y: 620, sheen: 1 }], [0.8, 'people', { y: 668, s: 140, list: [{ x: 0.2, coat: '#c8703f', v: 5 }, { x: 0.33, coat: '#4a7a8a', skirt: 1, v: 5 }, { x: 0.46, coat: '#7a8a4a', hat: '#e8d8a8', v: 5 }, { x: 0.6, coat: '#b8261e', arm: 0.5, flip: 1 }, { x: 0.76, coat: '#6a4a86', tall: 1.3 }] }]], fx: { dust: 24 } }), { set: 'harbour' }),
      mixin(V(3, 3.8, 'ws', 'pan', { pal: 'dawn', light: { x: 0.5, y: 450, r: 60 }, layers: [[0.2, 'birds', { x: 0.3, y: 240, n: 10 }], [0.3, 'sea', { y: 480, glit: 1 }], [0.7, 'luzzi', {}]], fx: { dust: 14 } }, { amt: 0.7 }), { size: 'ews', set: 'mare' }),
      cafe(4, 3.8, { evening: true, people: true, bike: true }, { score: 'home' }),
      V(5, 3.8, 'cu', 'push', { pal: 'gold', light: { x: 0.2, y: 220, r: 0 }, layers: [[0.3, 'room', { shelf: 1, lamp: 1 }], [1, 'insert', { k: 'lever', fixed: 1 }]], fx: { dust: 24 } }, { frame: 'insert', focus: 'shallow', fd: 1 }),
      sunride(6, 3.6, 'dusk', { sx: 0.4 }, { score: 'home', set: 'coast' }),
      mixin(fest(7, 4.8, { score: 'triumph', hit: 'title', rise: 2, black: 1 }), { sfx: null })
    ]);
    stage('crollo', [
      mixin(V(0, 3.8, 'ws', null, { pal: 'night', light: { x: 0.24, y: 180, r: 22 }, stars: 0.7, layers: [[0.15, 'town', { y: 560, s: 0.7, lights: 1, hill: 90, churches: [[0.3, 1]] }], [0.25, 'cranes', { x: 0.74, y: 590, s: 1.1 }], [0.7, 'floor', { y: 610, slabs: 1 }], hero(0.36, 606, 12, {}), [0.72, 'split', { x: 0.56, y: 612, at: 2.4, w: 46, d: 0.3 }], [1, 'fade', { a0: 1, a1: 0, at: 0.3, d: 0.7 }]], fx: { dust: 14 }, cam: [0, 0, 1, 6, 0, 1.03] }, { sfx: null, score: 'silence', at: [{ t: 2.4, hit: 'smash', sfx: 'explode', shake: 0.4 }] }), { set: 'harbour' }),
      mixin(V(1, 3.4, 'fs', 'hand', { pal: 'under', light: { x: 0.52, y: 600, r: 0 }, layers: [[0.25, 'cranes', { x: 0.8, y: 560, s: 1.3 }], [0.7, 'floor', { y: 560, slabs: 1 }], [0.74, 'split', { x: 0.52, y: 562, at: 0, w: 560, d: 0.9 }], hero(0.52, 520, 22, { rot: -0.35, vy: 26, shadow: false })], fx: { debris: 26, up: 1, embers: 40 } }, { angle: 'dutch', why: 'the ground goes', sfx: 'explode', score: 'dread', hit: 'braam', shake: 1, flash: 0.5, impact: 1 }), { set: 'harbour' }),
      mixin(V(2, 3.4, 'ews', 'dollyzoom', { pal: 'under', light: { x: 0.52, y: 90, r: 0 }, layers: [[0.1, 'tunnel', { x: 0.52, y: 300 }], hero(0.52, 260, 7, { rot: -0.9, vy: 60, shadow: false, spin: 3 }), [1, 'fg', { k: 'rock', side: 1 }]], fx: { debris: 34, up: 1, shafts: { n: 4, a: 0.2, dir: 1.57, spread: 0.5 } } }, { why: 'falling' }), { set: 'mine' }),
      mixin(V(3, 4.0, 'ws', 'push', { pal: 'under', light: { x: 0.24, y: 340, r: 0 }, layers: [[0.15, 'tunnel', { x: 0.24, y: 350 }], [0.7, 'floor', { y: 616, rubble: 1 }], hero(0.6, 612, 18, { flip: 1 })], fx: { dust: 40 } }, { sfx: 'radio', score: 'mystery', angle: 'high' }), { hit: 'boom', set: 'mine' }),
      V(4, 4.0, 'ews', 'tiltup', { pal: 'under', light: { x: 0.56, y: 120, r: 0 }, layers: [[0.1, 'cave', { y: 60, st: 90 }], [0.3, 'haze', { y: 560, h: 150, a: 0.5 }], [0.7, 'floor', { y: 606, rubble: 1 }], hero(0.3, 600, 2.6, { v: 7 })], fx: { dust: 50, shafts: { n: 4, a: 0.3, dir: 1.5, spread: 0.3 } } }, { score: 'wonder', set: 'cave' }),
      mixin(V(5, 4.0, 'ms', null, { pal: 'under', light: { x: 0.7, y: 300, r: 0 }, layers: [[0.5, 'cave', { y: 300, veins: 1, st: 140 }], [0.75, 'floor', { y: 640, rubble: 1 }], hero(0.24, 636, 30, { v: 16 })], fx: { embers: 16, emberCol: '#ff5a3a', dust: 24 }, cam: [-12, 0, 1, 12, 0, 1.03] }, { score: 'dread' }), { set: 'cave' }),
      mixin(V(6, 5.0, 'ews', 'crane', { pal: 'lake', light: { x: 0.6, y: 440, r: 0 }, layers: [[0.1, 'cave', { y: 190, veins: 1, st: 190 }], [0.25, 'glow', { x: 0.5, y: 470, r: 520, col: '#ff4a20', a: 0.5, pulse: 1.6 }], [0.3, 'redlake', { x: 0.5, y: 446, r: 108 }], [0.75, 'fg', { k: 'rock', side: -1 }], hero(0.24, 634, 2.8, {})], fx: { embers: 34, dust: 14 } }, { angle: 'aerial', score: 'wonder', hit: 'title', rise: 4 }), { set: 'cave' })
    ]);
    stage('ch4', [
      V(null, 1.8, 'ews', 'crane', { pal: 'gold', light: { x: 0.3, y: 200, r: 0 }, layers: [[1, 'mapview', { ring: [0.5, 0.62, 108, -2], line: [0.5, 0.62, 0.56, 0.86] }]], fx: { dust: 14 } }, { angle: 'top', score: 'wonder' }),
      mixin(V(0, 5.2, 'ews', 'push', { pal: 'war', light: { x: 0.6, y: 330, r: 0 }, layers: [[0.1, 'tunnel', { x: 0.6, y: 330 }], [0.7, 'floor', { y: 620, rubble: 1 }], hero(0.5, 612, 3, { v: 8 })], fx: { dust: 44, shafts: { n: 3, a: 0.16, spread: 0.5 } } }, { score: 'wonder', hit: 'title' }), { set: 'mine' }),
      V(1, 3.8, 'ws', 'track', { pal: 'war', light: { x: 0.86, y: 330, r: 0 }, layers: [[0.15, 'tunnel', { x: 0.86, y: 340 }], [0.7, 'floor', { y: 606, rubble: 1 }], hero(0.26, 600, 20, { v: 46, dust: 1 })], fx: { dust: 60, wind: 260 } }, { angle: 'ground', score: 'march', set: 'mine' }),
      mixin(V(2, 4.2, 'ws', 'crab', { pal: { base: 'war', light: '#ffc070' }, light: { x: 0.4, y: 210, r: 0 }, layers: [[0.15, 'tunnel', { x: 0.8, y: 360 }], [0.5, 'people', { y: 600, s: 96, ink: 0.55, haze: 0.45, list: [{ x: 0.12, coat: '#5a5a5a', skirt: 1, sit: 1 }, { x: 0.24, coat: '#6a5a4a', tall: 1.2 }, { x: 0.3, coat: '#5a6a5a', hat: '#4a4a3a' }, { x: 0.46, coat: '#7a6a5a', skirt: 1 }, { x: 0.6, coat: '#4a5a6a', sit: 1 }] }], [0.7, 'floor', { y: 612, rubble: 1 }], hero(0.76, 640, 16, { v: 8 })], fx: { dust: 40 } }, { amt: 0.7 }), { set: 'mine', score: 'home' }),
      V(null, 1.2, 'ecu', null, { pal: 'war', light: { x: 0.3, y: 300, r: 0 }, layers: [[0.3, 'tunnel', { x: 0.7, y: 300 }], [0.7, 'floor', { y: 480, rubble: 1 }], [0.9, 'jump', { y: 520, per: 0.5 }]], fx: { dust: 40 }, cam: [0, 0, 1, 0, 0, 1.03] }, { frame: 'insert', angle: 'ground', hit: 'heartbeat', set: 'mine' }),
      V(3, 4.0, 'ews', null, { pal: 'war', light: { x: 0.62, y: 330, r: 0 }, layers: [[0.1, 'tunnel', { x: 0.62, y: 330 }], [0.3, 'glow', { x: 0.62, y: 330, r: 420, col: '#7affb0', a: 0.7, pulse: 2 }], [0.6, 'haze', { y: 590, h: 120, a: 0.7 }], [0.75, 'floor', { y: 606, rubble: 1 }], hero(0.22, 600, 2.8, {})], fx: { dust: 30 }, cam: [0, 0, 1, 0, 0, 1.04] }, { score: 'dread', at: [{ t: 1.0, hit: 'warhorn' }], set: 'mine' }),
      mixin(V(4, 4.0, 'fs', null, { pal: 'war', light: { x: 0.62, y: 330, r: 0 }, layers: [[0.1, 'tunnel', { x: 0.62, y: 330 }], [0.3, 'glow', { x: 0.62, y: 330, r: 500, col: '#7affb0', a: 0.6, pulse: 2 }], boss(0.5, 'boss_treno', 0.66, 640, 40, { ink: 0.85 }), [0.6, 'haze', { y: 590, h: 120, a: 0.7 }], [0.75, 'floor', { y: 630, rubble: 1 }], [0.8, 'jump', { y: 640, per: 0.6 }]], fx: { dust: 30 } }, { angle: 'low', score: 'dread', at: [{ t: 1.2, hit: 'warhorn' }] }), { at: null, hit: 'braam', score: null, set: 'mine' }),
      speaker(5, 3.6, { score: 'home' })
    ]);
    stage('ch5', [
      V(null, 1.8, 'ews', null, { pal: 'gold', light: { x: 0.3, y: 200, r: 0 }, layers: [[1, 'mapview', { lead: [0.36, 0.72], line: [0.54, 0.72, 0.6, 0.86] }]], fx: { dust: 14 } }, { angle: 'top', score: 'wonder' }),
      sunride(0, 5.0, 'dusk', { sx: 0.6, r: 170, s: 3 }, { score: 'wonder', hit: 'title' }),
      race(1, 4.2, 'dusk', {}, { score: 'march', set: 'desert' }),
      mixin(V(2, 5.2, 'ews', 'tiltdown', { pal: 'bone', light: { x: 0.34, y: -40, r: 0 }, layers: [[0.1, 'cave', { y: 130, st: 200 }], [0.35, 'haze', { y: 560, h: 120, a: 0.5 }], [0.7, 'floor', { y: 626, rubble: 1 }], hero(0.34, 620, 2.8, { v: 6 })], fx: { dust: 50, wind: 6, shafts: { n: 4, a: 0.3, dir: 1.5, spread: 0.3 } } }, { score: 'wonder', hit: 'title' }), { hit: null, set: 'cave' }),
      mixin(V(3, 4.2, 'ws', 'crab', { pal: 'bone', light: { x: 0.24, y: 200, r: 0 }, layers: [[0.2, 'ribs', { x: 0.56, y: 600, s: 1.5 }], [0.7, 'floor', { y: 620, rubble: 1 }], hero(0.24, 616, 9, { v: 18 }), [1, 'fg', { k: 'rock', side: 1 }]], fx: { dust: 40, shafts: { n: 5, a: 0.2, spread: 0.7 } } }), { set: 'cave' }),
      mixin(V(4, 4.0, 'ews', null, { pal: TEAL, light: { x: 0.62, y: 470, r: 0 }, layers: [[0.1, 'cave', { y: 150, st: 170, arch: 1 }], [0.2, 'glow', { x: 0.62, y: 500, r: 560, col: '#5af0ff', a: 0.6, pulse: 1.1 }], [0.3, 'sea', { y: 540, glit: 1 }], [0.75, 'floor', { y: 650, rubble: 1 }], hero(0.22, 644, 4, {})], fx: { dust: 24 }, cam: [-10, 6, 1, 10, -6, 1.03] }, { score: 'wonder', hit: 'choirshout' }), { score: null, set: 'cave' }),
      nonna(5, 3.6, { ex: 'smile' }, { score: 'home', move: null })
    ]);
    stage('ch6', [
      V(null, 1.8, 'ews', null, { pal: 'gold', light: { x: 0.3, y: 200, r: 0 }, layers: [[1, 'mapview', { pin: [0.66, 0.45, 18] }]], fx: { dust: 14 } }, { angle: 'top', score: 'wonder' }),
      mixin(V(0, 5.2, 'ews', 'push', { pal: { base: 'under', light: '#ffb070', stone: '#8a4a34' }, light: { x: 0.56, y: 440, r: 0 }, layers: [[0.1, 'cave', { y: 90, st: 60 }], [0.2, 'megaliths', { x: 0.56, y: 600, s: 1.5, door: 0.56 }], [0.3, 'glow', { x: 0.56, y: 500, r: 360, col: '#ff7a3a', a: 0.6, pulse: 1.3 }], [0.7, 'floor', { y: 626 }], hero(0.4, 620, 2.8, { v: 7 })], fx: { dust: 44 } }, { score: 'wonder', hit: 'title' }), { set: 'hypogeum' }),
      mixin(V(1, 4.2, 'ms', null, { pal: { base: 'under', light: '#ffb070', stone: '#9a5a40' }, light: { x: 0.5, y: 500, r: 0 }, layers: [[0.2, 'cave', { y: 330, st: 20 }], [0.4, 'spirals', { y: 250 }], [0.7, 'floor', { y: 650 }], hero(0.3, 646, 22, { v: 12 })], fx: { dust: 30 }, cam: [-14, 0, 1, 14, 0, 1.02] }, { angle: 'low', at: [{ t: 1.6, hit: 'heartbeat' }] }), { at: null, set: 'hypogeum' }),
      V(2, 4.2, 'ews', 'tiltdown', { pal: { base: 'under', light: '#ffb070', stone: '#8a4a34' }, light: { x: 0.5, y: 60, r: 0 }, layers: [[0.1, 'cave', { y: 70, st: 150 }], [0.3, 'haze', { y: 540, h: 170, a: 0.55 }], [0.7, 'floor', { y: 606, rubble: 1 }], hero(0.62, 600, 2.4, { v: 6 })], fx: { dust: 50, shafts: { n: 3, a: 0.34, dir: 1.55, spread: 0.2 } } }, { score: 'mystery', set: 'hypogeum' }),
      mixin(V(3, 4.2, 'ews', 'tiltup', { pal: 'lake', light: { x: 0.62, y: 420, r: 0 }, layers: [[0.1, 'cave', { y: 150, veins: 1, st: 170 }], boss(0.35, 'boss_regina', 0.62, 840, 52, { ink: 0.85 }), [0.4, 'sea', { y: 560, glit: 1 }], [0.75, 'floor', { y: 640, rubble: 1 }], hero(0.2, 634, 2.8, {})], fx: { embers: 36 } }, { angle: 'low', score: 'dread', hit: 'braam' }), { set: 'hypogeum' }),
      feel(3.2, 'lake', 'firm', { bg: [[0.2, 'cave', { y: 200, st: 90 }]] }, { from: 4, set: 'hypogeum' }),
      speaker(5, 3.6, { score: 'home' })
    ]);
    stage('finale2', [
      V(null, 1.8, 'ews', null, { pal: 'lake', light: { x: 0.5, y: 430, r: 0 }, layers: [[0.2, 'cave', { y: 60, st: 60 }], [0.5, 'redlake', { x: 0.5, y: 432, r: 200, crack: 1, cool: 1.6 }]], fx: { embers: 40 }, cam: [0, 0, 1, 0, 0, 1] }, { angle: 'high', score: 'silence' }),
      mixin(V(0, 3.8, 'fs', 'tiltdown', { pal: 'lake', light: { x: 0.6, y: 480, r: 0 }, layers: [[0.1, 'cave', { y: 150, veins: 1, st: 160 }], [0.2, 'glow', { x: 0.6, y: 520, r: 520, col: '#ff4a20', a: 0.6, until: 3.2 }], boss(0.4, 'boss_regina', 0.6, 800, 60, { down: true, ink: 0.4, vy: 40 }), [0.5, 'sea', { y: 560, glit: 1 }], [0.8, 'floor', { y: 660, rubble: 1 }]], fx: { embers: 40 } }, { sfx: 'finish', score: 'silence', hit: 'boom' }), { set: 'hypogeum' }),
      V(1, 3.8, 'ews', 'crane', { pal: 'night', light: { x: 0.24, y: 180, r: 22 }, stars: 0.7, layers: [[0.2, 'town', { y: 600, s: 0.8, lights: 1, hill: 110, churches: [[0.36, 1.5]] }], [0.4, 'sea', { y: 604, glit: 1 }], [0.95, 'fg', { k: 'rock', side: 1 }]] }, { angle: 'aerial', sfx: 'radio', score: 'home', set: 'night' }),
      mixin(V(2, 3.8, 'ecu', null, { pal: { base: 'bone', accent: '#ff6a3a' }, light: { x: 0.5, y: 100, r: 0 }, layers: [[0.5, 'tracks', { y: 420 }], [0.9, 'glow', { x: 0.5, y: 380, r: 320, col: '#ff4a20', a: 0.5, until: 2.8 }]], fx: { dust: 60, wind: 6, sand: 10 }, cam: [0, 0, 1.05, 0, 0, 1] }, { angle: 'top', score: 'grief' }), { score: null, set: 'hypogeum' }),
      mixin(V(3, 4.0, 'ws', 'crab', { pal: { base: 'gold', stone: '#b8785a' }, light: { x: 0.24, y: 240, r: 0 }, layers: [[0.2, 'cave', { y: 250, st: 20 }], [0.4, 'spirals', { y: 230, col: '#b8683a' }], [0.7, 'floor', { y: 630 }], hero(0.4, 626, 14, { v: 10 })], fx: { dust: 40, shafts: { n: 4, a: 0.22, spread: 0.7 } } }, { sfx: 'radio', score: 'home' }), { set: 'hypogeum' }),
      mixin(V(4, 4.0, 'ews', 'crane', { pal: 'dawn', light: { x: 0.4, y: 450, r: 60 }, layers: [[0.15, 'town', { y: 540, s: 0.6, hill: 100, churches: [[0.7, 1.2]] }], [0.3, 'sea', { y: 560, glit: 1 }], [0.4, 'birds', { x: 0.2, y: 250, n: 10, v: 20 }], [0.7, 'dunes', { y: 640, h: 26 }], hero(0.24, 624, 3, { v: 16, dust: 1 })], fx: { dust: 24 } }, { angle: 'aerial', score: 'triumph', hit: 'choirshout' }), { set: 'coast' }),
      cafe(5, 4.0, { evening: true, people: true, bike: true }, { move: null }),
      mixin(fest(6, 4.8, { hit: 'title', rise: 2, black: 1 }), { sfx: null })
    ]);
    stage('eruzione', [
      mixin(V(0, 3.6, 'ecu', 'push', { pal: 'lake', light: { x: 0.5, y: 380, r: 0 }, layers: [[0.2, 'cave', { y: 60, st: 60, veins: 1 }], [0.6, 'core', { x: 0.52, y: 370, r: 160, at: 2.9 }], [0.8, 'dunes', { y: 660, h: 40 }], [1, 'fade', { a0: 1, a1: 0, at: 0.4, d: 1.2 }], [1, 'glow', { x: 0.52, y: 372, r: 26, col: '#ff5a2a', a: 1, until: 1.6 }]], fx: { dust: 40, wind: 4 } }, { frame: 'insert', sfx: null, score: 'silence', at: [{ t: 0.9, hit: 'heartbeat' }, { t: 2.1, hit: 'heartbeat' }] }), { set: 'cave' }),
      mixin(V(1, 3.2, 'ews', null, { pal: 'red', light: { x: 0.56, y: 500, r: 0 }, layers: [[0.1, 'smoke', { x: 0.56, y: 420, n: 18, h: 520, w: 110 }], [0.2, 'town', { y: 600, s: 0.6, hill: 120, churches: [[0.3, 1]] }], [0.3, 'column', { x: 0.56, y: 590, w: 70, at: 0.1 }], [0.6, 'haze', { y: 610, h: 110, a: 0.7 }]], fx: { debris: 34, up: 1, embers: 60 }, cam: [0, 0, 1.06, 0, 0, 1] }, { sfx: 'explode', angle: 'aerial', score: 'dread', hit: 'braam', flash: 0.8, shake: 1, impact: 1 }), { set: 'city' }),
      mixin(V(2, 3.4, 'fs', 'hand', { pal: 'cloud', light: { x: 0.3, y: 180, r: 0 }, layers: [[0.2, 'clouds', { y: 640, s: 140 }], [0.6, 'column', { x: 0.5, y: 900, w: 90 }], hero(0.5, 420, 24, { rot: -0.7, vy: -34, shadow: false, spin: 3 }), [1, 'clouds', { y: 760, s: 90 }]], fx: { debris: 24, up: 1, embers: 30 } }, { angle: 'low' }), { set: 'isole' }),
      mixin(V(3, 4.2, 'ews', 'drone', { pal: 'cloud', light: { x: 0.24, y: 300, r: 40 }, layers: [[0.1, 'isles', { list: [[0.62, 300, 0.9, 1], [0.88, 220, 0.6], [0.4, 220, 0.4]] }], [0.35, 'clouds', { y: 600, s: 120 }], hero(0.3, 380, 3.2, { rot: 0.1, v: 14, vy: 6, shadow: false }), [0.95, 'clouds', { y: 740, s: 120, seed: 4 }]], fx: { dust: 14, wind: 40 } }, { score: 'silence', at: [{ t: 1.4, score: 'wonder' }] }), { set: 'isole' }),
      mixin(V(4, 5.0, 'ews', 'tiltup', { pal: { base: 'cloud', haze: '#8a8078', sky: ['#1a1a28', '#4a4452', '#a8806a', '#f8c890'] }, light: { x: 0.3, y: 380, r: 60 }, layers: [[0.15, 'arca', { x: 0.66, y: 270, s: 1.15, v: -10, ink: 0.82 }], [0.35, 'clouds', { y: 600, s: 130 }], hero(0.24, 520, 2.6, { vy: 3, shadow: false }), [0.95, 'clouds', { y: 740, s: 130, seed: 7 }]], fx: { dust: 14 } }, { angle: 'low', score: 'dread', hit: 'braam', rise: 8, shake: 0.4, sfx: 'horn' }), { set: 'arca' }),
      mixin(V(5, 4.0, 'ws', null, { pal: { base: 'cloud', haze: '#a89a8a' }, light: { x: 0.2, y: 300, r: 0 }, layers: [[0.2, 'arca', { x: 0.6, y: 170, s: 0.9, ink: 0.6 }], [0.4, 'isles', { list: [[0.3, 430, 0.7, 1], [0.66, 470, 1], [0.9, 400, 0.6]] }], [0.45, 'fg', { k: 'chain', side: 1 }], [0.8, 'clouds', { y: 680, s: 120 }]], fx: { debris: 12 }, cam: [0, 14, 1, 0, -14, 1.02] }, {  }), { set: 'arca' }),
      V(6, 4.2, 'fs', null, { pal: 'ash', light: { x: 0.62, y: 330, r: 0 }, layers: [[0.12, 'hangar', {}], [0.3, 'glow', { x: 0.62, y: 300, r: 480, col: '#ffb080', a: 0.7 }], boss(0.5, 'boss_ammiraglio', 0.62, 760, 40, { ink: 0.9 }), [0.7, 'floor', { y: 606, slabs: 1, sheen: 1 }]], fx: { embers: 26 }, cam: [0, 14, 1, 0, -14, 1.03] }, { angle: 'low', hit: 'subdrop', sfx: 'radio', set: 'arca' }),
      mixin(V(7, 4.6, 'ews', 'pull', { pal: 'cloud', light: { x: 0.3, y: 330, r: 50 }, layers: [[0.1, 'arca', { x: 0.8, y: 210, s: 0.34, ink: 0.5 }], [0.2, 'isles', { list: [[0.2, 360, 0.6, 1], [0.56, 300, 0.8]] }], [0.4, 'clouds', { y: 620, s: 120 }], hero(0.49, 338, 4, { v: 3, shadow: false }), [0.95, 'clouds', { y: 750, s: 120, seed: 9 }]], fx: { dust: 14, wind: 40 } }, { angle: 'aerial', sfx: 'radio', score: 'wonder', hit: 'title', rise: 2 }), { set: 'isole' })
    ]);
    stage('ch7', [
      V(null, 1.8, 'ews', null, { pal: 'gold', light: { x: 0.3, y: 200, r: 0 }, layers: [[1, 'mapview', { pin: [0.5, 0.45, 18], pinCol: '#3f9a4a' }]], fx: { dust: 14 } }, { angle: 'top', score: 'wonder', sfx: 'click' }),
      mixin(V(0, 5.2, 'ews', 'crane', { pal: 'cloud', light: { x: 0.24, y: 340, r: 50 }, layers: [[0.1, 'isles', { list: [[0.7, 250, 1.3, 1], [0.4, 330, 0.5], [0.92, 180, 0.5]], seed: 3 }], [0.35, 'clouds', { y: 580, s: 130 }], [0.6, 'isles', { list: [[0.16, 560, 1.1]], seed: 12 }], hero(0.18, 552, 2.8, { v: 5 }), [0.95, 'clouds', { y: 750, s: 120, seed: 5 }]], fx: { dust: 12, wind: 40 } }, { angle: 'aerial', score: 'wonder', hit: 'title' }), { set: 'isole' }),
      V(1, 4.4, 'ws', null, { pal: 'cloud', light: { x: 0.78, y: 300, r: 50 }, layers: [[0.15, 'isles', { list: [[0.6, 330, 2, 1]], seed: 3 }], [0.35, 'clouds', { y: 610, s: 120 }], [0.6, 'isles', { list: [[0.12, 600, 1.2]], seed: 12 }], hero(0.13, 592, 8, {}), [0.95, 'clouds', { y: 760, s: 120, seed: 5 }]], fx: { dust: 12, wind: 50 }, cam: [-12, 6, 1, 12, -6, 1.03] }, { set: 'isole' }),
      mixin(V(2, 4.0, 'ws', 'track', { pal: 'cloud', light: { x: 0.7, y: 300, r: 40 }, layers: [[0.2, 'isles', { list: [[0.3, 300, 0.9], [0.8, 360, 1]], seed: 8 }], [0.4, 'clouds', { y: 610, s: 110 }], [0.7, 'floor', { y: 622 }], hero(0.28, 618, 16, { v: 30, dust: 1 }), [0.95, 'fg', { k: 'rail' }]], fx: { debris: 10, wind: 120 } }, { angle: 'knee' }), { set: 'isole' }),
      mixin(V(3, 3.8, 'ews', 'tiltup', { pal: 'cloud', light: { x: 0.62, y: 330, r: 80 }, layers: [[0.2, 'clouds', { y: 600, s: 120 }], boss(0.4, 'boss_gabbiere', 0.62, 700, 26, { ink: 0.88 }), [0.5, 'isles', { list: [[0.62, 690, 1.3]], seed: 4 }], hero(0.18, 600, 3, { shadow: false }), [0.55, 'birds', { x: 0.7, y: 240, n: 8 }]], fx: { wind: 80 } }, { angle: 'low', score: 'dread', hit: 'subdrop' }), { set: 'isole' }),
      V(null, 1.3, 'fs', 'track', { pal: 'cloud', light: { x: 0.8, y: 300, r: 40 }, layers: [[0.2, 'isles', { list: [[0.7, 300, 0.8, 1]], seed: 8 }], [0.4, 'clouds', { y: 610, s: 110 }], [0.7, 'floor', { y: 606 }], hero(0.3, 602, 34, { v: 70, dust: 1 })], fx: { debris: 10, wind: 420 } }, { angle: 'ground', hit: 'windgust', set: 'isole' }),
      V(4, 4.2, 'ews', 'pan', { pal: 'dusk', light: { x: 0.58, y: 380, r: 150 }, layers: [[0.2, 'clouds', { y: 620, s: 130 }], [0.5, 'isles', { list: [[0.1, 500, 1.1], [0.9, 500, 1.1]], seed: 6 }], [0.7, 'fn', { draw: function (c, K) { c.strokeStyle = '#1c1016'; c.lineWidth = 7; c.setLineDash([16, 7]); c.beginPath(); c.moveTo(K.W * 0.14, 482); c.quadraticCurveTo(K.W * 0.5, 540, K.W * 0.86, 482); c.stroke(); c.setLineDash([]); } }], hero(0.5, 506, 5, { v: 10, shadow: false }), [0.95, 'clouds', { y: 760, s: 120, seed: 5 }]], fx: { wind: 160, dust: 24 } }, { score: 'wonder', sfx: 'radio', set: 'isole' }),
      mixin({ from: 5, d: 2.2, size: 'cu', frame: 'insert', cine: { pal: 'cloud', light: { x: 0.78, y: 190, r: 0 }, layers: [[0.2, 'clouds', { y: 640, s: 120 }], [0.3, 'haze', { y: 560, h: 200, a: 0.5 }], [1, 'cloth', { x: 0.4, y: 324, h: 252 }]], fx: { wind: 60, dust: 10 }, cam: [0, 0, 1, 0, 0, 1] } }, { d: 3.4, score: 'home', set: 'isole' })
    ]);
    stage('ch8', [
      V(null, 1.8, 'ews', null, { pal: 'gold', light: { x: 0.3, y: 200, r: 0 }, layers: [[1, 'mapview', { house: [0.7, 0.68, 22] }]], fx: { dust: 14 } }, { angle: 'top', score: 'wonder' }),
      V(0, 5.0, 'ews', 'crane', { pal: 'cloud', light: { x: 0.24, y: 330, r: 50 }, layers: [[0.1, 'arca', { x: 0.76, y: 200, s: 0.4, ink: 0.55 }], [0.2, 'isles', { list: [[0.4, 330, 0.7, 1]], seed: 3 }], [0.35, 'clouds', { y: 600, s: 130 }], [0.6, 'isles', { list: [[0.16, 570, 1.1]], seed: 12 }], hero(0.18, 562, 2.8, { v: 5 }), [0.95, 'clouds', { y: 750, s: 120, seed: 5 }]], fx: { dust: 12, wind: 40 } }, { angle: 'aerial', score: 'wonder', hit: 'title', set: 'isole' }),
      V(1, 4.0, 'ws', null, { pal: 'cloud', light: { x: 0.24, y: 300, r: 46 }, layers: [[0.2, 'arca', { x: 0.64, y: 250, s: 1, v: -6, ink: 0.75 }], [0.35, 'clouds', { y: 640, s: 120 }], [0.7, 'floor', { y: 606 }], hero(0.2, 600, 14, {})], fx: { dust: 14, wind: 60 }, cam: [0, 10, 1, 0, -10, 1.02] }, { angle: 'low', score: 'dread', hit: 'subdrop', sfx: 'radio', set: 'isole' }),
      V(2, 4.6, 'ews', 'tiltup', { pal: 'storm', light: { x: 0.62, y: 340, r: 0 }, layers: [[0.1, 'stormclouds', { y: 220, s: 210 }], [0.2, 'lightning', { x: 0.4, per: 2 }], [0.3, 'isles', { list: [[0.7, 330, 1.2, 1], [0.4, 260, 0.5]], seed: 5 }], [0.5, 'haze', { y: 610, h: 110, a: 0.6 }], [0.7, 'floor', { y: 606, sheen: 1 }], hero(0.2, 600, 2.8, {})], fx: { rain: 40, wind: 200 } }, { angle: 'low', hit: 'windgust', sfx: 'radio', set: 'tempesta' }),
      mixin(V(3, 5.2, 'ews', 'drone', { pal: 'storm', light: { x: 0.14, y: 440, r: 0 }, layers: [STORM(0.86, 0.86, 0.3), [0.12, 'lightning', { x: 0.36, per: 2.3 }], hero(0.76, 616, 2.4, { v: 9, dust: 1 })], fx: { rain: 40, wind: 200 } }, { score: 'wonder', hit: 'title' }), { d: 4, hit: 'choirshout', set: 'tempesta' }),
      mixin(V(4, 3.8, 'ews', null, { pal: 'storm', light: { x: 0.6, y: 360, r: 0 }, layers: [[0.1, 'stormclouds', { y: 240, s: 220 }], [0.2, 'lightning', { x: 0.62, per: 1.5 }], boss(0.4, 'boss_gladiatori', 0.62, 860, 50, { ink: 0.88 }), [0.6, 'clouds', { y: 650, s: 110 }], hero(0.2, 610, 2.8, { shadow: false })], fx: { rain: 90, wind: 220 }, cam: [-14, 6, 1, 14, -6, 1.03] }, { angle: 'low' }), { size: 'ws', score: 'dread', hit: 'boom', set: 'tempesta' }),
      mixin(V(5, 4.0, 'ws', null, { cam: [-10, 0, 1.01, 10, 0, 1.03], pal: 'storm', light: { x: 0.6, y: 300, r: 0 }, layers: [[0.1, 'stormclouds', { y: 220, s: 200 }], [0.2, 'arca', { x: 0.64, y: 300, s: 0.7, ink: 0.8 }], [0.25, 'lightning', { x: 0.5, per: 1.7 }], [0.7, 'floor', { y: 620, sheen: 1 }], hero(0.24, 616, 15, { v: 16 })], fx: { rain: 120, wind: 300 } }, { sfx: 'explode', score: 'dread', hit: 'boom', flash: 0.5 }), { size: 'ews', score: null, hit: null, flash: 0.4, set: 'tempesta' }),
      nonna(6, 4.2, { ex: 'happy', 'do': null }, { score: 'home', move: null })
    ]);
    stage('ch9', [
      V(null, 1.8, 'ews', null, { pal: 'gold', light: { x: 0.3, y: 200, r: 0 }, layers: [[1, 'mapview', { marks: [0.5, 0.3] }]], fx: { dust: 14 } }, { angle: 'top', score: 'wonder' }),
      V(0, 5.0, 'ews', 'drone', { pal: 'cloud', light: { x: 0.24, y: 320, r: 56 }, layers: [[0.1, 'isles', { list: [[0.62, 330, 0.8, 1], [0.88, 260, 0.5]], seed: 3 }], [0.35, 'clouds', { y: 590, s: 130 }], [0.45, 'birds', { x: 0.4, y: 230, n: 8, v: 14 }], [0.6, 'isles', { list: [[0.16, 570, 1.1]], seed: 12 }], hero(0.18, 562, 2.8, { v: 6 }), [0.95, 'clouds', { y: 750, s: 120, seed: 5 }]], fx: { dust: 12, wind: 40 } }, { score: 'wonder', hit: 'title', set: 'isole' }),
      race(1, 3.0, 'cloud', { s: 22 }, { sfx: 'radio', score: 'march', set: 'isole' }),
      mixin(V(2, 5.4, 'ews', 'push', { pal: { base: 'ash', sky: ['#1a1e28', '#4a5460', '#a0a8ac', '#f4e8d0'] }, light: { x: 0.2, y: 360, r: 60 }, layers: [[0.08, 'arca', { x: 0.62, y: 330, s: 1.5, ink: 0.6 }], [0.3, 'clouds', { y: 620, s: 130 }], [0.6, 'isles', { list: [[0.12, 590, 0.8]] }], hero(0.13, 584, 2.6, {}), [0.95, 'clouds', { y: 750, s: 120, seed: 6 }]], fx: { embers: 14 } }, { score: 'wonder', hit: 'title' }), { d: 5, angle: 'low', move: 'tiltup', score: 'dread', hit: 'braam', set: 'arca' }),
      V(3, 4.2, 'ws', 'push', { pal: 'ash', light: { x: 0.5, y: 300, r: 0 }, layers: [[0.15, 'hangar', {}], [0.4, 'glow', { x: 0.5, y: 300, r: 460, col: '#ff5a30', a: 0.5, pulse: 2.2 }], [0.5, 'core', { x: 0.5, y: 300, r: 96, at: 99 }], [0.7, 'floor', { y: 606, slabs: 1, sheen: 1 }]], fx: { embers: 26 } }, { sfx: 'radio', at: [{ t: 1.4, hit: 'heartbeat' }, { t: 2.6, hit: 'heartbeat' }], set: 'arca' }),
      mixin(V(4, 4.0, 'fs', null, { pal: 'ash', light: { x: 0.62, y: 330, r: 0 }, layers: [[0.12, 'hangar', {}], [0.3, 'glow', { x: 0.62, y: 300, r: 480, col: '#ffb080', a: 0.7 }], boss(0.5, 'boss_ammiraglio', 0.62, 760, 40, { ink: 0.9 }), [0.7, 'floor', { y: 640, slabs: 1, sheen: 1 }], hero(0.16, 634, 3, {})], fx: { embers: 26 }, cam: [0, 14, 1, 0, -14, 1.03] }, { angle: 'low', hit: 'braam' }), { size: 'ews', hit: 'subdrop', set: 'arca' }),
      speaker(5, 3.8, { score: 'home' })
    ]);
    stage('finale3', [
      mixin(V(0, 3.8, 'ecu', null, { pal: 'ash', light: { x: 0.5, y: 360, r: 0 }, layers: [[0.2, 'hangar', {}], [0.4, 'glow', { x: 0.5, y: 288, r: 520, col: '#ff5a30', a: 0.6, pulse: 3, until: 2.6 }], [0.6, 'core', { x: 0.5, y: 288, r: 108, at: 2.6 }]], fx: { embers: 20 }, cam: [0, 0, 1.05, 0, 0, 1] }, { frame: 'insert', sfx: 'finish', score: 'silence', at: [{ t: 1.0, hit: 'heartbeat' }, { t: 2.6, hit: 'boom', shake: 0.4 }] }), { set: 'arca' }),
      mixin(V(1, 4.2, 'ews', 'tiltdown', { pal: 'dawn', light: { x: 0.26, y: 360, r: 50 }, layers: [[0.1, 'arca', { x: 0.72, y: 190, s: 0.7, vy: 6, ink: 0.55 }], [0.3, 'isles', { list: [[0.3, 330, 0.8, 1], [0.6, 400, 0.6], [0.88, 440, 0.5]], sway: 6 }], [0.5, 'clouds', { y: 640, s: 120 }], hero(0.42, 420, 2.8, { vy: 14, shadow: false })], fx: { debris: 14 } }, { score: 'triumph', hit: 'choirshout' }), { sfx: 'radio', set: 'isole' }),
      mixin(V(2, 4.2, 'ws', 'crane', { pal: 'gold', light: { x: 0.3, y: 430, r: 56 }, layers: [[0.1, 'town', { y: 550, s: 0.8, hill: 130, churches: [[0.62, 1.6]] }], [0.2, 'bastion', { x: 0.66, w: 0.5, top: 430, y: 600, gard: 1 }], [0.35, 'sea', { y: 580, glit: 1 }], [0.7, 'dunes', { y: 650, h: 30 }], hero(0.22, 640, 12, { v: 16, dust: 1 })], fx: { dust: 24 } }), { set: 'coast' }),
      mixin(V(3, 4.0, 'ews', null, { pal: 'dusk', light: { x: 0.4, y: 440, r: 54 }, layers: [[0.2, 'arca', { x: 0.64, y: 440, s: 0.9, vy: 7, tilt: 0.1, ink: 0.7 }], [0.35, 'sea', { y: 520, glit: 1 }], [0.4, 'birds', { x: 0.4, y: 230, n: 14, v: 10 }], [0.7, 'floor', { y: 640 }], hero(0.16, 634, 2.8, {})], fx: { dust: 14 }, cam: [0, -8, 1, 0, 8, 1.03] }, { score: 'grief' }), { set: 'mare' }),
      guze(4, 3.6, { ex: 'happy' }, { score: 'home' }),
      cafe(5, 3.8, { evening: true, people: true, bike: true }, { score: 'home' }),
      nonna(6, 3.8, { ex: 'happy' }, { sfx: null }),
      V(7, 5.0, 'ews', 'crane', { pal: 'night', light: { x: 0.72, y: 170, r: 24 }, stars: 1, layers: [[0.1, 'fireworks', { n: 5 }], [0.25, 'town', { y: 600, s: 0.8, lights: 1, hill: 110, churches: [[0.62, 1.5]] }], [0.4, 'sea', { y: 604, glit: 1 }], [0.95, 'fg', { k: 'rock', side: -1 }], [1, 'glow', { x: 0.26, y: 210, r: 60, col: '#ffffff', a: 1, from: 3.6, fadeIn: 0.4 }]] }, { angle: 'aerial', sfx: 'finish', score: 'triumph', hit: 'title', rise: 2 })
    ]);
    stage('cafe_intro', [
      cafe(0, 3.8, { dusk: true }, { score: 'home', hit: 'title', sfx: 'radio' }),
      mixin(V(1, 3.4, 'fs', null, { pal: 'home', light: { x: 0.5, y: 240, r: 0 }, layers: [[0.5, 'cafefront', { dusk: 1 }], [0.8, 'people', { y: 690, s: 190, ink: 0.3, list: [{ x: 0.24, coat: '#5a4238', cast: 'pirata', ex: 'sly', wide: 1.2, tall: 1.85 }, { x: 0.42, coat: '#4a3a34', hat: '#2a211d', beard: '#3a2a22', flip: 1 }, { x: 0.76, coat: '#6a4a3a', cast: 'pescatore', ex: 'sly', flip: 1 }] }]], lift: 0, cam: [-60, 20, 1.16, 60, 20, 1.16] }, { score: 'comic' }), { set: 'cafe' }),
      mixin(V(2, 3.6, 'ws', null, { pal: 'home', light: { x: 0.5, y: 200, r: 0 }, layers: [[0.5, 'caferoom', { live: 1, bike: false }]], lift: 0, cam: [0, 0, 1, 0, 0, 1] }, {}), { set: 'cafe' }),
      mixin(V(3, 3.8, 'ecu', 'push', { pal: 'home', light: { x: 0.24, y: 200, r: 0 }, layers: [[0.3, 'room', { lamp: 1, shelf: 1 }], [1, 'insert', { k: 'cup' }]], fx: { dust: 14 } }, { frame: 'insert', focus: 'shallow', fd: 1, score: 'home' }), { set: 'cafe' })
    ]);
    stage('cafe_arrive', [
      cafe(0, 3.8, { bike: true }, { score: 'home' }),
      mixin(V(1, 4.0, 'fs', null, { pal: 'home', light: { x: 0.5, y: 200, r: 0 }, layers: [[0.5, 'caferoom', { cup: 1 }]], lift: 0, fx: { dust: 16 }, cam: [-30, 0, 1.05, 30, 0, 1.05] }, {}), { set: 'cafe' }),
      mixin(V(2, 3.8, 'ecu', null, { pal: 'home', light: { x: 0.24, y: 200, r: 0 }, layers: [[0.3, 'room', { lamp: 1, shelf: 1 }], [1, 'insert', { k: 'cup' }]], fx: { dust: 14 }, cam: [0, 0, 1, 0, 0, 1.05] }, { frame: 'insert', focus: 'shallow', fd: 1 }), { set: 'cafe' }),
      mixin(nonna(3, 4.0, { ex: 'happy' }, { hit: 'title' }), { sfx: null })
    ]);
    // the nemesis: the old pictures get the light, the grain and the rhythm of the others, and the rider answers
    var OLD = function (paint, pp, pal, fx) { return { pal: pal, light: { x: 0.78, y: 120, r: 0 }, layers: [[1, 'old', { paint: paint, p: pp }]], fx: fx || { embers: 20, dust: 16 } }; };
    stage('sahur_ultra', [
      { from: 0, d: 3.2, size: 'ews', move: 'push', score: 'dread', at: [{ t: 0.4, hit: 'heartbeat' }, { t: 1.2, hit: 'heartbeat' }, { t: 2.0, hit: 'heartbeat' }], cine: OLD('sahur_ultra', { phase: 0 }, 'night') },
      { d: 1.6, size: 'cu', focus: 'shallow', fd: 1, score: 'silence', cine: { pal: 'red', light: { x: 0.8, y: 240, r: 0 }, layers: [[0.2, 'town', { y: 610, s: 0.8, hill: 60 }], [1, 'bust', { who: 'hero', x: 0.35, y: 400, s: 1, ex: ['worry', 0.6, 'scared'], look: 1.2 }]], fx: { embers: 16 }, cam: [0, 0, 1, 0, 0, 1.04] } },
      { from: 1, d: 3.6, size: 'fs', angle: 'low', score: 'dread', hit: 'braam', flash: 0.45, shake: 0.7, impact: 1, cine: OLD('sahur_ultra', { phase: 1 }, 'red') },
      { from: 2, d: 3.0, size: 'mcu', move: 'push', shake: 0.6, hit: 'boom', score: 'march', cine: OLD('sahur_ultra', { phase: 2 }, 'red') }
    ]);
    // how the scenes hang together as one film: the last picture of one is the first picture of the next (out / in)
    [
      ['prologue', 'ch1', { kind: 'match', shape: 'disc', x: 0.5, y: 0.5, s: 0.6, dir: 'cw', colour: '#e8b858', sound: 'wheel_ticks' }],
      ['ch1', '', { kind: 'sound', prop: 'bike', x: 0.5, y: 0.8, s: 0.1, dir: 'right', colour: '#b8a8a0', sound: 'phone_line' }],
      ['', 'boss_pescatore_intro', { kind: 'look', prop: 'boat', sees: { prop: 'boat' }, x: 0.7, y: 0.5, s: 0.3, dir: 'still', colour: '#b8a8a0', sound: 'net_whirl' }],
      ['boss_pescatore_intro', 'boss_pescatore_defeat', { kind: 'match', shape: 'eye', x: 0.62, y: 0.45, s: 0.3, dir: 'still', colour: '#2a7ab0', sound: 'horn_water' }],
      ['boss_pescatore_defeat', '', { kind: 'sound', prop: 'bike', x: 0.42, y: 0.8, s: 0.13, dir: 'right', colour: '#3a5a8a', sound: 'one_tick' }],
      ['', 'boss_rottame_intro', { kind: 'continue', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'right', colour: '#e8864a', sound: 'scales_far' }],
      ['boss_rottame_intro', 'boss_rottame_defeat', { kind: 'match', shape: 'disc', x: 0.62, y: 0.45, s: 0.3, dir: 'still', colour: '#8a8a90', sound: 'scales' }],
      ['boss_rottame_defeat', 'ch2', { kind: 'match', shape: 'dot', x: 0.42, y: 0.62, s: 0.06, dir: 'still', colour: '#c0281e', sound: 'paper' }],
      ['ch2', '', { kind: 'sound', shape: 'speaker', x: 0.4, y: 0.5, s: 0.3, dir: 'still', colour: '#1c1416', sound: 'stone_echo' }],
      ['', 'boss_cavaliere_intro', { kind: 'sound', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'still', colour: '#ffb060', sound: 'iron_steps' }],
      ['boss_cavaliere_intro', 'boss_cavaliere_defeat', { kind: 'match', shape: 'slit', x: 0.62, y: 0.4, s: 0.12, dir: 'still', colour: '#ff9a4a', sound: 'visor' }],
      ['boss_cavaliere_defeat', '', { kind: 'match', shape: 'ring', x: 0.6, y: 0.5, s: 0.12, dir: 'still', colour: '#000000', sound: 'oil_drip' }],
      ['', 'boss_tempesta_intro', { kind: 'sound', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'still', colour: '#8a6a48', sound: 'mic_on' }],
      ['boss_tempesta_intro', 'boss_tempesta_defeat', { kind: 'match', shape: 'disc', x: 0.62, y: 0.4, s: 0.25, dir: 'still', colour: '#4ab8b0', sound: 'wind_stops' }],
      ['boss_tempesta_defeat', 'ch3', { kind: 'look', prop: 'lantern', sees: { prop: 'lantern' }, x: 0.7, y: 0.5, s: 0.06, dir: 'right', colour: '#E8923A', sound: 'sea_night' }],
      ['ch3', '', { kind: 'match', shape: 'window', x: 0.62, y: 0.5, s: 0.5, dir: 'still', colour: '#E8923A', sound: 'rain_tin' }],
      ['', 'boss_gigante_intro', { kind: 'look', shape: 'shadow', sees: { shape: 'shadow' }, x: 0.6, y: 0.6, s: 0.4, dir: 'still', colour: '#c8963c', sound: 'chewing_stops' }],
      ['boss_gigante_intro', 'boss_gigante_defeat', { kind: 'match', shape: 'disc', x: 0.62, y: 0.45, s: 0.3, dir: 'still', colour: '#a89a88', sound: 'stone_birds' }],
      ['boss_gigante_defeat', '', { kind: 'continue', prop: 'bike', x: 0.9, y: 0.8, s: 0.13, dir: 'right', colour: '#e8d8b0', sound: 'loud_ciao' }],
      ['', 'boss_corsaro_intro', { kind: 'continue', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'right', colour: '#ff7a30', sound: 'band_stops' }],
      ['boss_corsaro_intro', 'boss_corsaro_defeat', { kind: 'match', prop: 'button', x: 0.62, y: 0.45, s: 0.3, dir: 'still', colour: '#c8963c', sound: 'small_bell' }],
      ['boss_corsaro_defeat', 'ending', { kind: 'continue', shape: 'disc', x: 0.5, y: 0.5, s: 0.3, dir: 'still', colour: '#e8b858', sound: 'two_breaths' }],
      ['ending', 'crollo', { kind: 'black', x: 0.5, y: 0.5, s: 1.0, dir: 'still', colour: '#000000', sound: 'quay_creak' }],
      ['crollo', 'ch4', { kind: 'match', shape: 'oval', x: 0.5, y: 0.62, s: 0.3, dir: 'still', colour: '#c0281e', sound: 'pencil_bubble' }],
      ['ch4', '', { kind: 'sound', shape: 'speaker', x: 0.4, y: 0.5, s: 0.3, dir: 'still', colour: '#1c1416', sound: 'old_ring' }],
      ['', 'boss_treno_intro', { kind: 'sound', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'still', colour: '#3f9a4a', sound: 'rail_hum' }],
      ['boss_treno_intro', 'boss_treno_defeat', { kind: 'match', shape: 'disc', x: 0.62, y: 0.45, s: 0.3, dir: 'still', colour: '#3f9a4a', sound: 'long_whistle' }],
      ['boss_treno_defeat', 'ch5', { kind: 'continue', shape: 'line', x: 0.5, y: 0.72, s: 0.04, dir: 'right', colour: '#8a8a90', sound: 'rail_joints' }],
      ['ch5', '', { kind: 'sound', who: 'nonna', x: 0.62, y: 0.5, s: 0.7, dir: 'still', colour: '#e0a060', sound: 'no_no' }],
      ['', 'boss_elefante_intro', { kind: 'sound', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'still', colour: '#d8c8a0', sound: 'echo_eaten' }],
      ['boss_elefante_intro', 'boss_elefante_defeat', { kind: 'match', shape: 'eye', x: 0.62, y: 0.45, s: 0.3, dir: 'still', colour: '#ff9a2a', sound: 'tiny_sound' }],
      ['boss_elefante_defeat', 'ch6', { kind: 'look', shape: 'dot', sees: { shape: 'dot' }, x: 0.66, y: 0.45, s: 0.05, dir: 'still', colour: '#c0281e', sound: 'bones_pencil' }],
      ['ch6', '', { kind: 'sound', shape: 'speaker', x: 0.4, y: 0.5, s: 0.3, dir: 'still', colour: '#c8963c', sound: 'stone_hum' }],
      ['', 'boss_regina_intro', { kind: 'look', shape: 'lake', sees: { shape: 'lake' }, x: 0.6, y: 0.6, s: 0.5, dir: 'still', colour: '#c0281e', sound: 'breath_in' }],
      ['boss_regina_intro', 'boss_regina_defeat', { kind: 'match', shape: 'ring', x: 0.62, y: 0.4, s: 0.3, dir: 'still', colour: '#a84a20', sound: 'no_voice' }],
      ['boss_regina_defeat', 'finale2', { kind: 'continue', shape: 'lake', x: 0.5, y: 0.6, s: 0.56, dir: 'still', colour: '#b82a12', sound: 'words_fade' }],
      ['finale2', 'eruzione', { kind: 'black', x: 0.5, y: 0.5, s: 1.0, dir: 'still', colour: '#000000', sound: 'heartbeat_deep' }],
      ['eruzione', 'ch7', { kind: 'match', shape: 'dot', x: 0.5, y: 0.45, s: 0.05, dir: 'up', colour: '#3f9a4a', sound: 'paper_wind' }],
      ['ch7', '', { kind: 'match', prop: 'flag', x: 0.4, y: 0.45, s: 0.35, dir: 'still', colour: '#fffaf0', sound: 'peg_wind' }],
      ['', 'boss_gabbiere_intro', { kind: 'continue', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'right', colour: '#f0e8e0', sound: 'reporting' }],
      ['boss_gabbiere_intro', 'boss_gabbiere_defeat', { kind: 'match', shape: 'disc', x: 0.62, y: 0.45, s: 0.3, dir: 'still', colour: '#a8c8d0', sound: 'alarm_off' }],
      ['boss_gabbiere_defeat', 'ch8', { kind: 'look', shape: 'lamp', sees: { shape: 'lamp' }, x: 0.7, y: 0.68, s: 0.06, dir: 'still', colour: '#fffaf0', sound: 'three_notes' }],
      ['ch8', '', { kind: 'sound', who: 'nonna', x: 0.62, y: 0.5, s: 0.7, dir: 'still', colour: '#c0a090', sound: 'weather_jingle' }],
      ['', 'boss_gladiatori_intro', { kind: 'look', shape: 'planes', sees: { shape: 'planes' }, x: 0.6, y: 0.35, s: 0.12, dir: 'right', colour: '#e8b858', sound: 'three_engines' }],
      ['boss_gladiatori_intro', 'boss_gladiatori_defeat', { kind: 'match', shape: 'disc', x: 0.62, y: 0.45, s: 0.3, dir: 'cw', colour: '#e8b858', sound: 'wires' }],
      ['boss_gladiatori_defeat', 'ch9', { kind: 'continue', shape: 'planes', x: 0.5, y: 0.3, s: 0.1, dir: 'right', colour: '#e8b858', sound: 'engines_pencil' }],
      ['ch9', '', { kind: 'sound', shape: 'speaker', x: 0.4, y: 0.5, s: 0.3, dir: 'still', colour: '#8a8a90', sound: 'velvet' }],
      ['', 'boss_ammiraglio_intro', { kind: 'continue', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'right', colour: '#c0281e', sound: 'chairs_beat' }],
      ['boss_ammiraglio_intro', 'boss_ammiraglio_defeat', { kind: 'match', shape: 'disc', x: 0.62, y: 0.45, s: 0.3, dir: 'ccw', colour: '#c8ccd0', sound: 'glass' }],
      ['boss_ammiraglio_defeat', 'finale3', { kind: 'continue', shape: 'disc', x: 0.5, y: 0.4, s: 0.3, dir: 'still', colour: '#c0281e', sound: 'heart_slow' }],
      ['finale3', 'frattura', { kind: 'match', shape: 'disc', x: 0.26, y: 0.29, s: 0.07, dir: 'still', colour: '#fffaf0', sound: 'feast_far' }],
      ['frattura', 'ch10', { kind: 'continue', prop: 'bike', x: 0.16, y: 0.8, s: 0.12, dir: 'right', colour: '#d8b47c', sound: 'tin_drum' }],
      ['ch10', '', { kind: 'sound', shape: 'speaker', x: 0.4, y: 0.5, s: 0.3, dir: 'still', colour: '#4a1a14', sound: 'drum_roll' }],
      ['', 'boss_basilisco_intro', { kind: 'sound', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'still', colour: '#c0281e', sound: 'great_key' }],
      ['boss_basilisco_intro', 'boss_basilisco_defeat', { kind: 'match', shape: 'ring', x: 0.62, y: 0.45, s: 0.3, dir: 'still', colour: '#ff9a4a', sound: 'clack_out' }],
      ['boss_basilisco_defeat', 'ch11', { kind: 'continue', shape: 'door', x: 0.5, y: 0.5, s: 0.6, dir: 'still', colour: '#fffaf0', sound: 'lift_jingle' }],
      ['ch11', '', { kind: 'sound', who: 'nonna', x: 0.62, y: 0.5, s: 0.7, dir: 'still', colour: '#a0c0c0', sound: 'welcome' }],
      ['', 'boss_nonna3000_intro', { kind: 'look', shape: 'bar', sees: { shape: 'bar' }, x: 0.6, y: 0.4, s: 0.1, dir: 'left', colour: '#7df9ff', sound: 'data_ok' }],
      ['boss_nonna3000_intro', 'boss_nonna3000_defeat', { kind: 'match', shape: 'disc', x: 0.62, y: 0.4, s: 0.25, dir: 'still', colour: '#7df9ff', sound: 'spoon_falls' }],
      ['boss_nonna3000_defeat', 'ch12', { kind: 'match', shape: 'disc', x: 0.64, y: 0.5, s: 0.74, dir: 'ccw', colour: '#b8703a', sound: 'taste_tick' }],
      ['ch12', '', { kind: 'continue', who: 'nonna', x: 0.62, y: 0.5, s: 0.7, dir: 'still', colour: '#d8c0a0', sound: 'kitchen_missing' }],
      ['', 'boss_orologiaio_intro', { kind: 'match', shape: 'eye', x: 0.5, y: 0.5, s: 0.4, dir: 'still', colour: '#e8b858', sound: 'all_clocks' }],
      ['boss_orologiaio_intro', 'boss_orologiaio_defeat', { kind: 'sound', prop: 'clock', x: 0.62, y: 0.45, s: 0.3, dir: 'ccw', colour: '#c890ff', sound: 'ticks_none' }],
      ['boss_orologiaio_defeat', 'finale4', { kind: 'black', x: 0.5, y: 0.5, s: 1.0, dir: 'still', colour: '#fffaf0', sound: 'thirteenth' }]
    ].forEach(function (q) { var a = SCENES[q[0]], b = SCENES[q[1]];
      if (a) { a.out = q[2]; (a.shots.length ? [a.shots[a.shots.length - 1]] : []).forEach(function (x) { x.joint = 'out'; }); }
      if (b) { b['in'] = q[2]; if (b.shots.length) b.shots[0].joint = 'in'; }
    });
    // <<< OLD SCENES
  })();

  // The place each re-staged picture shows, for the sound only (sound-story.js would else read it from the name of the OLD picture)
  (function () {
    if (!RB.cine) return;
    var P = {
      prologue: { 8: 'strada' },
      boss_rottame_defeat: { 4: 'coast', 5: 'coast', 6: 'coast', 7: 'coast' }, boss_tempesta_defeat: { 5: 'mare' }, boss_nonna3000_defeat: { 5: 'cucina' }
    };
    Object.keys(P).forEach(function (id) { var a = SCENES[id] && SCENES[id].shots, k; if (a) for (k in P[id]) if (a[k] && !a[k].set) a[k].set = P[id][k]; });
  })();
  // <<< STAGING END

  // =================================================================== THE PAINTED PICTURES of the scenes (drawn by picDraw above): one entry per shot
  PICS.art = { props: {}, colossi: {}, pics: { st_tanker: 'sets/w_ship', st_jeep: ['stage/jeep', 'sets/d_puff0', 'sets/d_puff1', 'special/flag0', 'special/flag_pole', 'special/nx_shade'], st_car: ['stage/car', 'special/flag1'], st_ferry: ['stage/ferry', 'special/foam'], st_flag0: ['special/flag0', 'special/flag_pole'], st_flag1: ['special/flag1', 'special/flag_pole'], st_flag2: ['special/flag2', 'special/flag_pole'], st_flag3: ['special/flag3', 'special/flag_pole'], st_can: 'special/can', st_cafe: ['special/cafe_front', 'world/front_a', 'world/front_b', 'world/front_c', 'world/front_a_lit', 'world/front_b_lit', 'world/front_c_lit', 'special/nx_shade'], st_x_brake: 'special/lever', st_x_fire: ['special/fire_col0', 'special/fire_col1', 'special/fire_col2', 'sets/d_puff0', 'sets/d_puff1'], st_x_rust: ['special/crack_w0', 'special/crack_w1', 'special/crack_w2'], st_x_crack: 'special/crack_g', st_x_fish: ['special/fish_body', 'special/fish_tail'], st_scarf: 'special/scarf', st_clock: ['special/clk_dial', 'special/clk_h', 'special/clk_m', 'special/clk_feet'], st_clock_lit: ['special/clk_dial', 'special/clk_h', 'special/clk_m'], st_clocks: ['special/clk_dial', 'special/clk_h', 'special/clk_m', 'world/church'], st_fireworks: ['special/fw_gold', 'special/fw_red', 'special/fw_teal'], st_wash: ['special/wash_pole', 'special/wash_0', 'special/wash_1', 'special/wash_2', 'special/wash_3'], st_ark: ['sets/s_ark', 'special/nx_shade'], st_lever: 'stage/brake', st_key: 'w4/pc_key', st_wagon: ['world/cart', 'special/flag2'] } };      // pics: painted things the engine loads ahead
  (function () {
    if (HAS_DOM && root.setTimeout) root.setTimeout(function () { picAhead('prologue'); }, 2500);
    var P = PICS.art.props, k; var sh1 = SEA.rnd; function put(a, o) { for (var z in o || {}) a[z] = o[z]; return a; }
    function art(c, id, s, o) { var A = RB.paint; return !!(A && A.drawArt && A.drawArt(c, id, 0, 46, put({ scale: s }, o))); }
    function sp(c, id, x, y, k, o) { var A = RB.paint; return !!(A && A.drawArt && A.drawArt(c, 'special/' + id, x, y, put({ scale: k }, o))); }      // painted pieces: art-src/special/*.js
    // big things have a small s in the shot and are drawn k times bigger here, so that the round shadow of the stage hides under them; w = width of the painted one
    function big(c, k, w, o) { c.translate(0, 46); c.scale(k, k); c.translate(0, -46); if (w && !(o && o.frozen)) sp(c, 'nx_shade', 0, 47, w / 410, { tint: '#141020', tintA: 0.35, alpha: 0.85 }); }
    function dial(c, x, y, r, h) { var k = r / 46 / 4.4; if (!sp(c, 'clk_dial', x, y, k)) return; sp(c, 'clk_h', x, y, k, { rot: h / 12 * TAU }); sp(c, 'clk_m', x, y, k, { rot: h * TAU }); }
    // the painted flag of gang i, bent in strips by the wind
    function flagArt(c, t, i, x, h, w, foot) {
      var A = RB.paint, a, top = 46 - h, n = 18, j, u, k = w * 1.05 / 100; foot = foot || 46; if (!A || !A.art || !A.drawArt) return false; a = A.art('special/flag' + i); if (!a.ready || !A.art('special/flag_pole').ready) return false;
      A.drawArt(c, 'special/flag_pole', x, top - 3, { scale: (foot - top + 3) / 130 / 1.7 }); var iw = a.img.width / n, ih = a.img.height, W = 105 * k / n, H1 = 68 * k;
      for (j = 0; j < n; j++) { u = (j + 0.5) / n; c.save(); c.transform(1, Math.cos(t * 5 - u * 4.2) * -0.32 * u + Math.sin(t * 5 - u * 4.2) * 0.09, 0, 1, x + 1 - 2 * k + j * W, top - 3 * k + Math.sin(t * 5 - u * 4.2) * w * 0.09 * u); c.drawImage(a.img, j * iw, 0, iw, ih, 0, 0, W + 0.12, H1); c.restore(); }
      return true;
    }
    function banner(c, t, g, x, h, w, foot) {      // a torn flag of a gang on a crooked pole
      var i, u, y, top = 46 - h, f = function (v) { return Math.sin(t * 5 - v * 4.2) * w * 0.09 * v; }; c.lineCap = 'round'; foot = foot || 46; line(c, x, foot, x + 1.5, top - 3, '#1b1210', 3.4); line(c, x - 0.5, foot, x + 1, top - 2, '#8a6240', 1.5);
      var edge = function (d) { c.beginPath(); c.moveTo(x + 1, top + d); for (i = 1; i <= 10; i++) { u = i / 10; c.lineTo(x + u * w, top + d + f(u)); } [0.92, 1.03, 0.9, 1.02, 0.93].forEach(function (z, j) { u = z; c.lineTo(x + u * w, top + d + f(1) + (j + 1) / 6 * w * 0.62); }); for (i = 10; i >= 0; i--) { u = i / 10; c.lineTo(x + 1 + u * w * 0.95, top + d + w * 0.62 + f(u)); } c.closePath(); };
      edge(0); c.fillStyle = g.flag; c.fill(); c.strokeStyle = '#140c0a'; c.lineWidth = 1.6; c.stroke(); c.save(); edge(0); c.clip();
      for (i = 0; i < 34; i++) { u = sh1(i * 3); y = top + sh1(i * 7) * w * 0.62 + f(u); c.strokeStyle = sh1(i * 5) < 0.5 ? 'rgba(255,220,180,.16)' : 'rgba(0,0,0,.22)'; c.lineWidth = 1 + sh1(i) * 1.6; c.beginPath(); c.moveTo(x + u * w, y); c.lineTo(x + u * w + w * 0.16, y + f(u + 0.16) - f(u)); c.stroke(); }
      for (i = 0; i < 4; i++) { u = (i / 4 + t * 0.16) % 1; c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x + u * w, top - 9, w * 0.09, w); } c.restore(); return [x + w * 0.5, top + w * 0.31 + f(0.5), w * 0.19];
    }
    function sign(c, i, m, g) {      // gear · anchor · scrap teeth · moon: one sign per gang
      var x = m[0], y = m[1], r = m[2], j; c.strokeStyle = c.fillStyle = g.sym; c.lineWidth = r * 0.26; c.lineCap = 'round';
      if (i === 0) { for (j = 0; j < 8; j++) line(c, x + Math.cos(j * PI / 4) * r * 0.8, y + Math.sin(j * PI / 4) * r * 0.8, x + Math.cos(j * PI / 4) * r * 1.2, y + Math.sin(j * PI / 4) * r * 1.2, g.sym, r * 0.34); c.beginPath(); c.arc(x, y, r * 0.68, 0, TAU); c.stroke(); disc(c, x, y, r * 0.2, g.sym); }
      else if (i === 1) { c.beginPath(); c.arc(x, y - r * 0.9, r * 0.24, 0, TAU); c.stroke(); line(c, x, y - r * 0.6, x, y + r, g.sym, r * 0.26); line(c, x - r * 0.55, y - r * 0.3, x + r * 0.55, y - r * 0.3, g.sym, r * 0.22); c.beginPath(); c.arc(x, y + r * 0.1, r * 0.9, 0.35, PI - 0.35); c.stroke(); }
      else if (i === 2) { c.beginPath(); c.moveTo(x - r * 1.1, y + r * 0.8); [-0.7, -0.35, 0, 0.35, 0.7, 1.1].forEach(function (z, q) { c.lineTo(x + r * z, y + (q % 2 ? r * 0.7 : -r * 0.9)); }); c.closePath(); c.fill(); }
      else { c.beginPath(); c.arc(x, y, r, 0.6, TAU - 0.6); c.quadraticCurveTo(x - r * 0.1, y, x + r * Math.cos(0.6), y + r * Math.sin(0.6)); c.fill(); }
    }
    for (k = 0; k < 4; k++) (function (i) { P['st_flag' + i] = function (c, t, o) { big(c, 8, 26, o); if (!flagArt(c, t + i * 1.3, i, 0, 122, 46)) sign(c, i, banner(c, t + i * 1.3, GANGS[i], 0, 122, 46), GANGS[i]); }; })(k);
    P.st_tanker = function (c, t) { art(c, 'sets/w_ship', 0.4, { tint: '#5a3048', tintA: 0.3 }, t); };
    var car = function (id, s, tint, ta, fx, i, fh, y, turn) { return function (c, t, o) { var b = Math.abs(Math.sin(t * 9 + i)) * 1.2, A = RB.paint; c.save(); big(c, 8, id === 'world/cart' ? 96 : 128, o); if (turn) c.scale(-1, 1); c.save(); c.translate(0, -b); if (!flagArt(c, t + i, i, fx, fh, 30, 22)) sign(c, i, banner(c, t + i, GANGS[i], fx, fh, 30, 22), GANGS[i]); if (A && A.drawArt) A.drawArt(c, id, 0, y, { scale: s, tint: tint, tintA: ta }); c.restore(); if (RB.paint && RB.paint.drawArt) for (var j = 0; j < 4; j++) { var u = (t * 0.9 + j / 4) % 1; RB.paint.drawArt(c, 'sets/d_puff' + (j % 2), 40 + u * 60, 50 - u * 8, { h: 14 + u * 34, alpha: 0.75 * (1 - u) }); } c.restore(); }; };
    P.st_jeep = car('stage/jeep', 0.27, '#8a3a1a', 0.42, 22, 0, 98, 20, 1); P.st_car = car('stage/car', 0.24, '#6a3a30', 0.6, 14, 1, 100, 18, 1); P.st_wagon = car('world/cart', 1, '#6a3a22', 0.35, 14, 2, 96, 46, 1);
    // the street of the café Nativo, 100 units = 1 m: his house in the middle, neighbours on both sides, light from the shop window. tint = evening on the houses
    P.st_cafe = function (c, t, o) {
      var A = RB.paint, n = o && o.frozen, d = { tint: '#4a2a5c', tintA: 0.3 }; if (!A || !A.drawArt) return; c.translate(0, 46); c.scale(0.4, 0.4);
      [[-1180, 'b', 1010], [1170, 'a', 1040], [-592, 'a', 1080], [590, 'c', 980]].forEach(function (h) { A.drawArt(c, 'world/front_' + h[1], h[0], 6, put({ h: h[2] }, d)); A.drawArt(c, 'world/front_' + h[1] + '_lit', h[0], 6, { scale: h[2] / 128, alpha: 0.95 }); });
      if (!n) A.drawArt(c, 'special/nx_shade', 0, 8, { w: 760, h: 60, alpha: 0.6 }); A.drawArt(c, 'special/cafe_front', 0, 0, { scale: 1, tint: '#4a2a5c', tintA: 0.14 }); if (n) return;
      var f = 1 + 0.03 * Math.sin(t * 2.3); glow(c, 70, -175, 330 * f, '#ffb858', 0.42); glow(c, -195, -150, 170, '#ff9a4a', 0.28); c.save(); c.scale(1, 0.22); glow(c, 60, 60, 420, '#ffb050', 0.42); c.restore();
      c.fillStyle = 'rgba(255,248,232,.5)'; for (var i = 0; i < 5; i++) { var u = (t * 0.22 + i / 5) % 1; c.globalAlpha = 0.5 * Math.sin(u * 3.14); c.beginPath(); c.ellipse(100 + Math.sin(u * 7 + i) * 6, -98 - u * 62, 3 + u * 6, 5 + u * 9, 0, 0, 7); c.fill(); } c.globalAlpha = 1;
    };
    P.st_can = function (c, t) { c.rotate(t * 0); sp(c, 'can', 0, 0, 1 / 1.4); };      // a petrol canister
    P.st_scarf = function (c, t) { c.rotate(0.02 * Math.sin(t * 1.4)); sp(c, 'scarf', 0, 0, 1.06 / 2.6); };
    P.st_clock = function (c, t) { c.rotate(t * 0); sp(c, 'clk_feet', 0, 0, 1 / 2.4); dial(c, 0, 0, 38, 1); };
    P.st_fireworks = function (c, t) { [[0, -8, 1, 'gold', 0], [-46, 20, 0.62, 'red', 0.36], [48, 14, 0.66, 'teal', 0.68]].forEach(function (q) { var u = (t * 0.42 + q[4]) % 1, e = 1 - Math.pow(1 - u, 3), a = u < 0.08 ? u / 0.08 : Math.pow(1 - (u - 0.08) / 0.92, 0.8); c.save(); c.globalCompositeOperation = 'lighter'; glow(c, q[0], q[1], 80 * q[2], { gold: '#ffc04a', red: '#ff6a4a', teal: '#5ad0c4' }[q[3]], 0.35 * a); sp(c, 'fw_' + q[3], q[0], q[1] + u * u * 6, q[2] * (0.25 + 0.75 * e) * 0.3, { alpha: a, rot: q[4] * 5 }); c.restore(); }); };
    P.st_ferry = function (c, t) { c.save(); c.scale(-1, 1); c.rotate(Math.sin(t * 1.1) * 0.012); art(c, 'stage/ferry', 0.4, 0, t); c.restore(); sp(c, 'foam', Math.sin(t * 1.1) * 1.2, 39.5, 0.2); };
    P.st_lever = function (c, t) { var A = RB.paint; if (A && A.drawArt) A.drawArt(c, 'stage/brake', 0, 0, { h: 74 + t * 0 }); };
    P.st_key = function (c, t) { c.save(); c.rotate(Math.sin(t * 3.2) * 0.5); var A = RB.paint; if (A && A.drawArt) A.drawArt(c, 'w4/pc_key', -44, -39, { h: 78 + t * 0 }); c.restore(); };      // the wind-up key of the tin soldiers
    P.st_ark = function (c, t, o) { big(c, 8, 150, o); art(c, 'sets/s_ark', 0.12, 0, t); };
    P.st_wash = function (c, t, o) {      // washing on a line between two poles
      var j, x, y, s; big(c, 6, 0, o); sp(c, 'nx_shade', 0, 47, 0.3, { alpha: o && o.frozen ? 0 : 0.6 }); sp(c, 'wash_pole', -52, 0, 0.32); sp(c, 'wash_pole', 52, 0, 0.32); [['#2a1a12', 1.3], ['#d8b884', 0.5]].forEach(function (z) { c.strokeStyle = z[0]; c.lineWidth = z[1]; c.beginPath(); c.moveTo(-52, -16); c.quadraticCurveTo(0, -5, 52, -16); c.stroke(); });
      for (j = 0; j < 4; j++) { x = -34 + j * 22.6; y = -10.5 - 5.5 * (x / 52) * (x / 52); s = Math.sin(t * 2.6 + j * 1.3); c.save(); c.translate(x, y); c.transform(1, 0, s * 0.12, 1 + 0.03 * Math.sin(t * 5.1 + j), 0, 0); sp(c, 'wash_' + j, 0, 0, 0.3); c.restore(); }
    };
    // the big lit clock over the roofs, and the church of Mosta: the left clock stands, the right one runs
    PICS.art.colossi.st_clock_lit = function (c, W, t, tm, sh) { var x = W * 0.62, y = 262; glow(c, x, y, 340, '#ffd890', 0.5); dial(c, x, y, 200, sh && sh.hour != null ? sh.hour : 10.4); glow(c, x, y, 190, '#ffedb8', 0.2); };
    PICS.art.colossi.st_clocks = function (c, W, t, tm) {
      var k = Math.min(2.62, (W / 2 - 14) / 100), x = W < 900 ? W / 2 : W * 0.6, y = 640, night = tm && tm.land < 0.6, A = RB.paint; glow(c, x, 330, 560, night ? '#7896dc' : '#ffd696', 0.28);
      if (A && A.drawArt) A.drawArt(c, 'world/church', x, y, { scale: k, tint: night ? '#16244e' : (tm && tm.amb) || '#c9a070', tintA: night ? 0.5 : 0.1 }); [[-76, 1], [74, 1.2 + t * 0.16]].forEach(function (z) { glow(c, x + z[0] * k, y - 104 * k, 44 * k, '#ffd890', 0.45); dial(c, x + z[0] * k, y - 104 * k, 22 * k, z[1]); });
    };
    // bosses as dark shapes in the haze. shot.shades: [[boss, x (-1..1), size, 1 = beaten], …], shot.soft: how dark (0..1). Drawn 12 times a second
    var bcv = null; PICS.art.colossi.st_shade = function (c, W, t, tm, sh) {
      var B = RB.cine, h = 720, g, n = Math.floor(t * 12), L = sh.shades || [], half = Math.min(W * 0.5, 600), k = W < 900 ? (L.length > 1 ? 0.62 : 0.84) : 1; if (!B || !B.drawBoss) return; bcv = bcv || document.createElement('canvas'); if (bcv.width !== Math.round(W)) { bcv.width = Math.round(W); bcv.height = h; bcv.n = null; }
      if (bcv.n !== n || bcv.sh !== sh) { bcv.n = n; bcv.sh = sh; g = bcv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, bcv.width, h); L.forEach(function (z) { B.drawBoss(g, z[0], W / 2 + z[1] * half, 690, z[2] * k, t, !!z[3]); }); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(26,10,14,' + (sh.soft || 0.88) + ')'; g.fillRect(0, 0, W, h); g.globalCompositeOperation = 'source-over'; }
      L.forEach(function (z) { glow(c, W / 2 + z[1] * half, 330, 500, tm && tm.sun ? tm.hor : '#ff7a3a', 0.5); }); c.drawImage(bcv, 0, -60);
    };
  })();
  (function () {
    function put(a, o) { for (var k in o || {}) a[k] = o[k]; return a; }
    function w(set, time, size, chars, props, o) { var q = put({ type: 'wide', set: set, time: time, size: size, move: 'static', chars: chars || [], props: props || [] }, o); if (size === 'ews' && q.vista !== 0) q.props.forEach(function (z) { if (z.y === 0) delete z.y; }); return q; }
    function p(id, x, expr, pose, look, o) { return put({ id: id, x: x, expr: expr || 'neutral', pose: pose || 'idle', look: look || null }, o); }
    function o(id, x, s, q) { return put({ id: id, x: x, s: s || 1, y: 0 }, q); }
    function face(set, time, who, expr, q) { return put({ type: 'close', size: 'cu', set: set, time: time, who: who, expr: expr, move: 'push' }, q); }
    var sh1 = SEA.rnd;
    // scene(id, cast, {shot number: picture | [picture, picture, second of the cut] | {paint: name}}): the shots that are left out keep their picture
    function pics(id, cast, map) {
      var sc = SCENES[id], L = [], k, q, sh, z; if (!sc || !sc.shots) return;
      for (k in map) { sh = sc.shots[k]; q = map[k]; if (!sh) continue; if (q.paint) { sh.paint = q.paint; sh.cine = null; sh.pic = null; sh.cam = q.cam || [0, 0, 1, 0, 0, 1.06]; if (q.set) sh.set = q.set; continue; }
        [].concat(q).forEach(function (z) { if (typeof z !== 'object') return; z.d = sh.d || 4; if (z.say) { z.who = z.who || sh.who; z.line = sh.line; } else z.oneway = 1; delete z.say; });
        if (Array.isArray(q)) { sh.pic = { n: L.length, n2: L.length + 1, cut: q[2], t2: q[3] || 0 }; L.push(q[0], q[1]); } else { sh.pic = { n: L.length, over: q.over }; delete q.over; L.push(q); }
        z = [].concat(q)[0]; if (z.set) sh.set = z.set; if (z.time) sh.time = z.time;      // the sound follows the place in the picture
      }
      // shots that were painted before and are not in this map keep their picture: it moves into the new list
      if (PICS[id] && L.length) sc.shots.forEach(function (sh, i) { if (map[i] || !sh.pic || !PICS[id].list[sh.pic.n]) return; ['n', 'n2'].forEach(function (f) { if (sh.pic[f] != null) sh.pic[f] = L.push(PICS[id].list[sh.pic[f]]) - 1; }); }); if (PICS[id]) cast = put(put({}, PICS[id].cast), cast);
      if (L.length) PICS[id] = { cast: cast, list: L };
    }
    picMake = pics;
    // the right brake lever of the green bike hangs broken from its cable
    function brokenBrake(c, W, t) {
      var x = W / 2 + 0.26 * Math.min(W * 0.5, 600) + 60, y = 388, a = Math.sin(t * 2.6) * 0.16 + 0.12, L = function (P, w, col) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); P.forEach(function (z) { c.lineTo(z[0], z[1]); }); c.stroke(); };
      c.save(); c.translate(x, y); c.lineCap = 'round'; c.lineJoin = 'round';
      if (RB.paint && RB.paint.art && RB.paint.art('special/lever').ready) {      // painted: the stump, the cable, the broken lever
        L([[-14, -3], [4, 1], [13, 6]], 12, '#1a1210'); L([[-14, -3], [4, 1], [12, 5]], 7.4, '#93958f'); L([[-13, -5], [4, -1], [10, 2]], 2.4, '#f3e3c0'); c.translate(6, 8); c.rotate(-a); c.strokeStyle = '#1a1210'; c.lineWidth = 4.6; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(24, 14, 26, 40); c.stroke(); c.strokeStyle = '#a69c84'; c.lineWidth = 1.6; c.stroke(); c.translate(26, 40); c.rotate(-a * 1.6 + 0.25); RB.paint.drawArt(c, 'special/lever', 0, 0, { scale: 0.68 }); c.restore(); return;
      }
      L([[-14, -3], [4, 1], [13, 6]], 12, '#1a1210'); L([[-14, -3], [4, 1], [12, 5]], 7, '#c9d2d4'); c.fillStyle = '#e8503a'; c.beginPath(); c.moveTo(8, -4); c.lineTo(20, 2); c.lineTo(14, 5); c.lineTo(20, 10); c.lineTo(8, 12); c.closePath(); c.fill();      // the stump on the handlebar
      c.save(); c.translate(6, 8); c.rotate(-a); c.strokeStyle = '#1a1210'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(24, 14, 26, 40); c.stroke(); c.strokeStyle = '#9fb0b4'; c.lineWidth = 2; c.stroke();
      c.translate(26, 40); c.rotate(-a * 1.6 + 0.25); L([[0, 0], [3, 24], [-3, 46], [5, 64]], 15, '#1a1210'); L([[0, 0], [3, 24], [-3, 46], [5, 64]], 9.5, '#dfe7e6'); L([[-2, 2], [0, 24], [-5, 45]], 2.6, '#ffffff'); disc(c, 5, 66, 9, '#1a1210'); disc(c, 5, 66, 6, '#dfe7e6'); c.fillStyle = '#e8503a'; c.beginPath(); c.moveTo(-8, 4); c.lineTo(-5, -9); c.lineTo(0, -2); c.lineTo(4, -10); c.lineTo(8, 4); c.closePath(); c.fill(); c.restore();
      c.restore();
    }
    var quay = [p('melita', -0.46, 'happy', 'idle', 'right'), p('frutt', -0.2, 'happy', 'idle', 'melita')], quay2 = [p('melita', -0.46, 'alarm', 'reach', 'up'), p('frutt', -0.2, 'shocked', 'point', 'up')];
    pics('prologue', {}, {
      0: [w('harbour', 'night', 'ws', quay, [], { pre: 'st_x_fish' }), w('harbour', 'night', 'ws', quay2, [], { lit: 0 }), 2.05],
      1: { paint: 'undersea' },
      2: w('desert', 'dusk', 'ews', [p('madre', -0.62, 'worried', 'idle', 'right'), p('ragazzo', -0.54, 'sad', 'idle', 'right'), p('professore', -0.46, 'worried', 'crossed', 'right'), p('pescivendola', -0.38, 'sad', 'hips', 'right')], [o('st_tanker', 0.2, 7.4, { air: 1 }), o('st_can', -0.58, 0.5), o('st_can', -0.42, 0.5), o('st_can', -0.34, 0.5)], { vista: 'convoy', move: 'pan' }),
      3: w('desert', 'golden', 'ws', [], [o('st_wagon', 0.86, 0.75, { go: { x: 0.56 } }), o('st_car', 0.34, 0.875, { go: { x: 0.02 } }), o('st_jeep', -0.24, 1, { go: { x: -0.58 } })], { vista: 'convoy', angle: 'low', weather: 'dust' }),
      4: w('desert', 'dusk', 'ws', [p('corsaro', -0.6, 'angry', 'crossed', 'right'), p('pescatore', -0.2, 'determined', 'hips', 'right'), p('rottame', 0.2, 'angry', 'crossed', 'left'), p('gabbiere', 0.6, 'proud', 'hips', 'left')], [o('st_flag0', -0.72, 1, { air: 1 }), o('st_flag1', -0.32, 1, { air: 1 }), o('st_flag2', 0.08, 1, { air: 1 }), o('st_flag3', 0.48, 1, { air: 1 })], { vista: 'dunes', angle: 'low', weather: 'dust' }),
      5: shade('harbour', 'dusk', [['boss_corsaro', 0.16, 38]], [], [], { lit: 0 }),
      6: { type: 'medium', size: 'ms', set: 'officina', time: 'golden', move: 'push', say: 1, expr: 'happy', chars: [p('guze', -0.1, 'happy', 'point', 'right')], props: [o('radio', 0.42, 1.5, { y: 0.1 })] },
      7: w('desert', 'dawn', 'ws', [], [], { vista: 'dunes', ride: { from: -0.6, to: -0.06 }, move: 'push' }),
      8: w('strada', 'golden', 'ws', [], [o('bike', 0.26, 2, { rider: true })], { vista: 0, over: brokenBrake, pre: 'st_x_brake' })
    });
    // ---- the other scenes: which picture stands for which shot
    var TIN = { base: 'cavaliere_vecchio', col: '#ff9a8a', skin: '#d8b08a', hair: '#3a2a20', hairStyle: 'short', beard: 'moustache', hat: 'cap', outfit: 'uniform', top: '#b8322a', bottom: '#e6dcc4', accent: '#d9a441', build: 0.9, tall: 0.92, age: 0.2, metal: 1 }, WAITER = { base: 'ragazzo', tall: 1, age: 0.2, col: '#9ff0ff', skin: '#c8d4dc', hat: 'none', outfit: 'uniform', top: '#2a3240', bottom: '#1c222c', accent: '#ff5a7a', metal: 1 }, home = function (who, expr, pose, prop, q) { return put({ type: 'medium', size: 'ms', set: who === 'nonna' ? 'cucina' : 'officina', time: 'golden', move: 'push', say: 1, expr: expr, chars: [p(who, -0.12, expr, pose, 'right')], props: prop ? [o(prop, 0.42, 1.4, { y: 0.1 })] : [] }, q); };
    function bike(set, time, x, x1, q) { return w(set, time, 'ws', [], [o('bike', x, 1.25, x1 == null ? { rider: true } : { rider: true, go: { x: x1 } })], put({ vista: 0 }, q)); }
    function ride(vista, time, size, a, b, q) { return w('desert', time, size, [], [], put({ vista: vista, ride: b == null ? { x: a, still: 1 } : { from: a, to: b }, move: size === 'ews' ? 'push' : 'static' }, q)); }
    function under(land, size, a, b, q) { return w('mine', 'dark', size, [], [], put({ land: land, ride: b == null ? { x: a, still: 1, light: true } : { from: a, to: b, light: true }, move: 'push' }, q)); }
    // the painted bosses of the ride in the place where they live, a little dark in the haze: [type, x, size, down]
    function shade(set, time, list, chars, props, q) {
      var SHADE = { corsaro: [1.35, 'grand_harbour', 0, 8], pescatore: [1.9, 'ta_qali', 0, 4], rottame: [1.5, 'ta_qali', 0, 5.5], cavaliere: [2.2, 'hal_far', 0, 3.4], tempesta: [1.9, 'hal_far', 3.2], gigante: [1.1, 'ggantija', 0, 2.6], treno: [1.7, 'galleria_mdina', 0, 6.5], regina: [2.4, 'ruggine_madre', 2.4], ammiraglio: [1.25, 'cuore_arca', 0, 4], gabbiere: [1.9, 'nido_gabbiere', 0, 3.4], gladiatori: [3, 'cielo_1940', 3.2], basilisco: [2, 'torre_assedio', 0, 5.5], nonna3000: [1.6, 'cucina_3000', 0, 3.4], orologiaio: [1.4, 'cuore_tempo', 0, 3] };
      var l = list.map(function (z) { var T = SHADE[z[0].slice(5)]; return { type: z[0], x: z[1], m: z[2] * T[0], up: T[2] || 0, foot: T[3] || 4, down: !!z[3], sil: 0.3 }; });
      return w(set, time, 'ws', chars, props, put({ land: SHADE[list[0][0].slice(5)][1], boss: l, angle: 'low', move: 'push' }, q));
    }
    function feast(q) { return w('city', 'night', 'ws', [p('guze', -0.62, 'laugh', 'up', 'right'), p('nonna', -0.36, 'happy', 'heart', 'right'), p('rider', -0.06, 'laugh', 'up', 'up'), p('bambina', 0.2, 'laugh', 'up', 'up'), p('frutt', 0.44, 'happy', 'hips', 'up'), p('melita', 0.68, 'happy', 'idle', 'left')], [o('st_fireworks', 0.12, 3.2, { y: 0.8, air: 1 }), o('st_fireworks', 0.46, 4.2, { y: 0.74, air: 1 }), o('st_fireworks', 0.86, 3, { y: 0.8, air: 1 })], put({ move: 'crane' }, q)); }
    // a red crack that opens in the street
    function crack(c, W, t) {
      var uu = clamp((t - 2.2) / 0.9, 0, 1), A = RB.paint; if (A && A.art && A.art('special/crack_g').ready) {
        if (uu <= 0) return; uu = 1 - Math.pow(1 - uu, 3); var X = W / 2 + 70; c.save(); c.beginPath(); c.rect(X - 450 * uu, 400, 900 * uu, 400); c.clip(); c.translate(X, 612); c.scale(0.5 + 0.5 * uu, 0.25 + 0.75 * uu); A.drawArt(c, 'special/crack_g', 0, 0, {}); c.restore();
        c.save(); c.globalCompositeOperation = 'lighter'; glow(c, X, 610, 460 * uu, '#ff4a1a', 0.42 + 0.1 * Math.sin(t * 11)); for (var e = 0; e < 18; e++) { var z = (t * 0.7 + sh1(e)) % 1; glow(c, X + (sh1(e * 7) - 0.5) * 640 * uu + Math.sin(t * 2 + e) * 12, 610 - z * 330, (5 + 8 * sh1(e * 3)) * (1 - z), e % 2 ? '#ffb45a' : '#ff6a2a', 1); } c.restore(); return;
      }
      var u = clamp((t - 2.2) / 0.9, 0, 1), x = W / 2 + 70, i, k, a = [], b = [], j; if (u <= 0) return; u = 1 - Math.pow(1 - u, 3);
      for (i = 0; i <= 12; i++) { k = i / 12; a.push([x + (k - 0.5) * 760 * u + (sh1(i) - 0.5) * 50, 604 - Math.sin(k * PI) * (4 + 30 * sh1(i * 3 + 1)) * u]); b.push([x + (k - 0.5) * 760 * u + (sh1(i + 40) - 0.5) * 50, 610 + Math.sin(k * PI) * (8 + 62 * sh1(i * 5 + 2)) * u]); }
      c.fillStyle = '#1a0a0a'; c.beginPath(); a.forEach(function (z) { c.lineTo(z[0], z[1] - 7); }); b.slice().reverse().forEach(function (z) { c.lineTo(z[0], z[1] + 5); }); c.closePath(); c.fill();
      for (j = 0; j < 9; j++) { i = 1 + j; k = j % 2 ? b[i] : a[i]; c.strokeStyle = '#1a0a0a'; c.lineWidth = 5; c.beginPath(); c.moveTo(k[0], k[1]); c.lineTo(k[0] + (sh1(j) - 0.5) * 60 * u, k[1] + (j % 2 ? 26 : -18) * u); c.lineTo(k[0] + (sh1(j) - 0.5) * 150 * u, k[1] + (j % 2 ? 44 : -26) * u); c.stroke(); }
      c.fillStyle = grad(c, 570, 690, [[0, '#ff7a2a'], [0.5, '#d2301a'], [1, '#5a0f12']]); c.beginPath(); a.forEach(function (z) { c.lineTo(z[0], z[1]); }); b.slice().reverse().forEach(function (z) { c.lineTo(z[0], z[1]); }); c.closePath(); c.fill();
      c.save(); c.globalCompositeOperation = 'lighter'; glow(c, x, 610, 460 * u, '#ff4a1a', 0.5 + 0.1 * Math.sin(t * 11)); c.restore();
      for (i = 0; i < 16; i++) { k = (t * 0.8 + sh1(i)) % 1; disc(c, x + (sh1(i * 7) - 0.5) * 640 * u, 610 - k * 330, 2 + 3 * sh1(i * 3) * (1 - k), i % 2 ? '#ffb45a' : '#ff6a2a'); }
    }
    // rust that glows and grows on a wall
    function rustGlow(c, W, t) {
      var A = RB.paint, L = W < 900 ? [[0.12, 300, 0, 0.9], [0.86, 330, 1, 0.9]] : [[0.07, 330, 0, 1.05], [0.3, 250, 2, 0.72], [0.62, 240, 1, 0.7], [0.9, 340, 1, 1.1]]; if (A && A.art && ['special/crack_w0', 'special/crack_w1', 'special/crack_w2'].every(function (z) { return A.art(z).ready; })) {
        var g = clamp(0.3 + t * 0.22, 0, 1); L.forEach(function (q, i) { var x = W * q[0], k = q[3], y = q[1], b = 0.75 + 0.25 * Math.sin(t * 2.4 + i * 1.7); c.save(); c.translate(x, y); c.scale(i % 2 ? -1 : 1, 1); c.beginPath(); c.rect(-160 * k, -205 * k, 320 * k, 420 * k * g); c.clip(); A.drawArt(c, 'special/crack_w' + q[2], 0, 0, { scale: k }); c.restore(); c.save(); c.globalCompositeOperation = 'lighter'; glow(c, x, y - 60 + 90 * g, 230 * k, '#ff4a1a', 0.32 * g * b); glow(c, x, y - 60, 90 * k, '#ffa04a', 0.22 * g * b); c.restore(); }); return;
      }
      var i, k, x, y, g = clamp(0.35 + t * 0.2, 0, 1); c.save(); c.lineCap = 'round'; for (i = 0; i < 7; i++) { x = W * (0.06 + i * 0.147); y = 150 + sh1(i) * 90; [['rgba(255,90,30,' + (0.22 * g).toFixed(2) + ')', 15], ['rgba(255,150,70,' + (0.75 * g).toFixed(2) + ')', 3.6]].forEach(function (z) { c.strokeStyle = z[0]; c.lineWidth = z[1]; c.beginPath(); c.moveTo(x, y); for (k = 1; k < 9 * g; k++) c.lineTo(x + (sh1(i * 13 + k) - 0.5) * 110, y + k * 40); c.stroke(); }); } c.globalCompositeOperation = 'lighter'; for (i = 0; i < 5; i++) glow(c, W * (0.1 + i * 0.2), 330 + 60 * sh1(i), 210, '#ff4a1a', 0.2 * g + 0.05 * Math.sin(t * 3 + i)); c.restore(); }
    // the pillar of fire out of the island
    function column(c, W, t) {
      var A = RB.paint; if (A && A.art && ['special/fire_col0', 'special/fire_col1', 'special/fire_col2'].every(function (z) { return A.art(z).ready; })) {
        var X = W / 2 + (W > 900 ? 150 : 60), a = clamp(t / 0.5, 0, 1), i, k, n = Math.floor(t * 10); a = 1 - (1 - a) * (1 - a); glow(c, X, 420, 700, '#ff5a1a', 0.5 * a);
        c.save(); c.beginPath(); c.rect(X - 400, -100, 800, 756); c.clip(); c.translate(X, 640); c.scale(1.12 * (0.6 + 0.4 * a), a); A.drawArt(c, 'special/fire_col' + n % 3, 0, 0, { flip: n % 2 === 1 }); c.save(); c.globalCompositeOperation = 'lighter'; A.drawArt(c, 'special/fire_col' + (n + 1) % 3, 0, 0, { flip: n % 4 < 2, alpha: 0.3 }); c.restore(); c.restore();
        for (i = 0; i < 9; i++) { k = (t * 0.3 + i / 9) % 1; A.drawArt(c, 'sets/d_puff' + i % 2, X + (i % 2 ? 1 : -1) * (60 + 120 * k + 40 * sh1(i)), 90 - 130 * k + 60 * sh1(i * 3), { h: (120 + 180 * k) * a, rot: sh1(i) * 6 + k, alpha: 0.8 * Math.sin(k * PI), tint: '#4a1c1e', tintA: 0.62 }); }
        for (i = 0; i < 13; i++) A.drawArt(c, 'sets/d_puff' + (i % 2), X + (i / 12 - 0.5) * 640 * (0.4 + 0.6 * a), 668 - Math.sin(i / 12 * PI) * 46 - 18 * sh1(i * 5), { h: (110 + 110 * sh1(i * 3)) * a, rot: sh1(i) * 6 + 0.2 * Math.sin(t + i), tint: '#5a2018', tintA: 0.4 });
        c.save(); c.globalCompositeOperation = 'lighter'; glow(c, X, 420, 620, '#ff6a2a', 0.34 * a); for (i = 0; i < 22; i++) { k = (t * 0.55 + sh1(i * 3)) % 1; glow(c, X + (sh1(i * 7) - 0.5) * 900 * k, 560 - Math.sin(k * 2.6) * 480 * (0.5 + 0.5 * sh1(i)), 8 + 12 * sh1(i * 11), i % 3 ? '#ff6a2a' : '#ffc060', 0.9 * (1 - k)); } c.restore(); return;
      }
      var i, k, x = W / 2 + (W > 900 ? 150 : 60), a = clamp(t / 0.5, 0, 1), f = Math.floor(t * 12), top = 640 - 720 * a; [['#7a1a14', 92], ['#d8401c', 68], ['#ff8a2e', 44], ['#ffe08a', 20]].forEach(function (z, j) { c.fillStyle = z[0]; c.beginPath(); for (i = 0; i <= 10; i++) { k = i / 10; c.lineTo(x - z[1] * (0.7 + 0.9 * k * k + 0.24 * sh1(f + i * 3 + j)), lerp(610, top, k)); } for (i = 10; i >= 0; i--) { k = i / 10; c.lineTo(x + z[1] * (0.7 + 0.9 * k * k + 0.24 * sh1(f + i * 5 + j + 9)), lerp(610, top, k)); } c.closePath(); c.fill(); });
      if (RB.paint && RB.paint.drawArt) for (i = 0; i < 13; i++) RB.paint.drawArt(c, 'sets/d_puff' + (i % 2), x + (i / 12 - 0.5) * 640 * (0.4 + 0.6 * a), 668 - Math.sin(i / 12 * PI) * 46 - 18 * sh1(i * 5), { h: (70 + 90 * sh1(i * 3)) * a, rot: sh1(i) * 6, tint: '#5a2018', tintA: 0.35 }); c.save(); c.globalCompositeOperation = 'lighter'; glow(c, x, 420, 620, '#ff6a2a', 0.42 * a); c.restore();
      for (i = 0; i < 18; i++) { k = (t * 0.55 + sh1(i * 3)) % 1; disc(c, x + (sh1(i * 7) - 0.5) * 900 * k, 560 - Math.sin(k * 2.6) * 480 * (0.5 + 0.5 * sh1(i)), 4 + 8 * sh1(i * 11), i % 3 ? '#3a1a16' : '#ff9a4a'); } }

    pics('ending', {}, {
      0: { paint: 'undersea_fix' },
      1: [w('harbour', 'night', 'ws', [p('rider', -0.46, 'worried', 'phone', 'up'), p('bambina', -0.26, 'surprised', 'idle', 'up')], [], { lit: 0 }), w('harbour', 'night', 'ws', [p('rider', -0.46, 'laugh', 'up', 'up'), p('bambina', -0.26, 'laugh', 'up', 'up')], []), 0.9],
      2: w('harbour', 'dawn', 'ws', [p('corsaro', -0.56, 'happy', 'idle', 'bambina'), p('madre', -0.28, 'happy', 'hold', 'corsaro'), p('rottame', 0, 'proud', 'hips', 'frutt'), p('frutt', 0.26, 'happy', 'hold', 'rottame'), p('ragazzo', 0.52, 'laugh', 'wave', 'left')], [o('st_can', -0.42, 1.2), o('st_can', -0.14, 1.2), o('st_can', 0.13, 1.2), o('barrel', 0.68, 1.4)]),
      3: w('mare', 'dawn', 'ws', [p('pescatore', -0.12, 'happy', 'wave', 'right')], [o('net', 0.24, 1.3), o('gull', 0.5, 1.6, { y: 0.55, air: 1, go: { x: 0.2, y: 0.66 } })], { move: 'pan' }),
      4: { type: 'two', size: 'ms', set: 'cafe', time: 'golden', say: 1, expr: 'warm', move: 'static', chars: [p('corsaro_grande', -0.36, 'happy', 'mug', 'nonna'), p('nonna', 0.36, 'warm', 'heart', 'corsaro_grande')] },
      5: put({ type: 'insert', size: 'ecu', set: 'officina', time: 'golden', prop: 'st_lever', s: 1.9, move: 'push' }, {}),
      6: face('coast', 'dusk', 'rider', 'happy', { say: 1 }),
      7: feast()
    });
    pics('crollo', {}, {
      0: put(w('city', 'night', 'ws', [p('rider', -0.42, 'happy', 'phone', 'right')], []), { over: crack, pre: 'st_x_crack' }),
      1: put(w('city', 'night', 'ws', [p('rider', -0.42, 'alarm', 'reach', 'down')], []), { pre: 'st_x_crack', over: function (c, W, t) { crack(c, W, 3.4 + t); } }),
      2: w('cave', 'dark', 'ews', [], [o('bike', -0.05, 2.2, { rider: true, y: 0.72, rot: -0.7, air: 1, go: { x: 0.05, y: -0.1, rot: 1.6 } })], { vista: 'cathedral' }),
      3: under('galleria_mdina', 'ews', -0.42), 4: w('cave', 'dark', 'ews', [], [], { vista: 'cathedral', ride: { from: -0.5, to: -0.1, light: true }, move: 'pull' }),
      5: put(w('hypogeum', 'dark', 'ws', [p('rider', -0.3, 'surprised', 'reach', 'right')], [o('lantern', -0.44, 1)]), { over: rustGlow, pre: 'st_x_rust' }),
      6: put(under('ruggine_madre', 'ews', -0.5), { over: rustGlow, pre: 'st_x_rust' })
    });
    // the café from the street
    var front = function (time, s, ch, q) { return w('city', time, 'ws', ch, [o('st_cafe', 0, s)], put({ vista: 0, move: 'push' }, q)); };
    pics('cafe_intro', { cs2: { base: 'gabbiere', hair: '#2a1c14', hat: 'cap', hatCol: '#3a2a22', beard: 'moustache' } }, { 0: front('dusk', 7, []), 1: front('dusk', 8, [p('corsaro', -0.66, 'sly', 'crossed', 'right'), p('cs2', -0.42, 'suspicious', 'hips', 'right'), p('gabbiere', 0.66, 'neutral', 'idle', 'left')], { move: 'static' }) });
    if (SCENES.cafe_intro) SCENES.cafe_intro.shots[0].cine = null;      // the evening visits (js/story-boss.js) keep their own painted street then
    pics('cafe_arrive', {}, { 0: front('golden', 7, [], { props: [o('st_cafe', 0, 7), o('bike', -0.5, 1.1, { rider: true, go: { x: -0.24 } })] }) });
    pics('ch1', {}, {
      1: bike('coast', 'dawn', -0.6, -0.1, { move: 'push' }), 2: ride('cliffs', 'dawn', 'ws', -0.5, 0.05), 3: shade('harbour', 'dusk', [['boss_corsaro', 0.1, 38]], [], [], { lit: 0 }),
      4: face('coast', 'dawn', 'rider', 'determined', { say: 1, size: 'mcu' }), 5: shade('desert', 'dusk', [['boss_pescatore', -0.5, 26], ['boss_rottame', 0.5, 26]], [], []),
      6: bike('strada', 'dawn', -0.5, 0.4), 7: home('nonna', 'happy', 'stir', 'pot', { say: 0 }), 8: bike('city', 'dawn', -0.5, 0.3, { move: 'pan' })
    });
    pics('ch2', {}, {
      1: ride('storm', 'day', 'ews', -0.5, -0.2), 2: w('desert', 'dusk', 'ws', [p('rider', -0.62, 'worried', 'idle', 'right')], [o('barrier', -0.1, 2.4), o('st_jeep', 0.2, 0.75), o('st_wagon', 0.62, 0.625)], { vista: 'convoy' }), 3: bike('desert', 'day', -0.5, 0.1),
      4: shade('storm', 'storm', [['boss_cavaliere', -0.46, 26], ['boss_tempesta', 0.5, 22]], [], []), 5: bike('strada', 'day', -0.5, 0.4), 6: ride('dome', 'golden', 'ews', -0.5, -0.1), 7: home('guze', 'happy', 'point', 'radio')
    });
    pics('ch3', {}, {
      0: w('mare', 'night', 'ws', [], [o('lantern', 0.1, 1)], { move: 'pan' }), 1: bike('cliffs', 'night', -0.5, -0.05, { move: 'push' }), 2: w('harbour', 'dusk', 'ws', [p('guze', -0.5, 'happy', 'point', 'right')], [o('st_ferry', 0.4, 6, { y: 0.15, air: 1, go: { x: 0.14 } })]),
      3: w('temple', 'night', 'ws', [p('corsaro', -0.3, 'happy', 'crossed', 'right'), p('rottame', 0.06, 'laugh', 'hips', 'left'), p('pescatore', 0.42, 'happy', 'mug', 'left')], [o('fire', -0.12, 1.5), o('fire', 0.24, 1.5), o('st_flag0', -0.6, 0.625, { air: 1 }), o('st_flag3', 0.62, 0.625, { air: 1 })]),
      4: shade('temple', 'dusk', [['boss_gigante', 0.24, 42]], [], []), 5: ride('temple', 'dusk', 'ews', -0.5, 0.1), 6: home('nonna', 'care', 'hold', 'st_scarf', { time: 'night' })
    });
    pics('ch4', {}, {
      1: under('galleria_mdina', 'ews', -0.5, -0.2), 2: under('lascaris', 'ws', -0.5, -0.1), 3: w('mine', 'dark', 'ws', [p('madre', -0.56, 'care', 'heart', 'bambina'), p('bambina', -0.32, 'tired', 'idle', 'madre'), p('ragazzo', 0.06, 'worried', 'idle', 'up'), p('melita', 0.34, 'sad', 'pray', 'up')], [o('candle', -0.12, 1), o('suitcase', 0.6, 1.2)], { land: 'rifugi_mosta' }),
      4: under('ferrovia_floriana', 'ws', -0.5, 0.4), 5: w('mine', 'dark', 'ws', [p('rider', -0.4, 'surprised', 'think', 'right')], [], { land: 'ferrovia_floriana', over: function (c, W, t) { c.save(); c.globalCompositeOperation = 'lighter'; var a = clamp((t - 0.7) * 1.2, 0, 1); glow(c, W * 0.86, 440, 90 + 420 * a, '#a8ffd8', 0.75 * a); glow(c, W * 0.86, 440, 46 * a + 4, '#ffffff', a); c.restore(); } }),
      6: shade('mine', 'dark', [['boss_treno', 0.2, 34]], [], []), 7: home('guze', 'thinking', 'phone')
    });
    pics('ch5', {}, {
      1: ride('convoy', 'dusk', 'ews', -0.5, -0.1), 2: ride('dunes', 'dusk', 'ws', -0.6, 0), 3: w('cave', 'day', 'ews', [], [], { land: 'ghar_dalam', ride: { from: -0.5, to: -0.2, light: true }, move: 'push' }), 4: w('cave', 'dark', 'ws', [p('rider', -0.3, 'surprised', 'point', 'right')], [o('lantern', -0.46, 1)], { land: 'ghar_dalam' }),
      5: w('cave', 'day', 'ws', [p('rider', -0.3, 'happy', 'hips', 'right')], []), 6: home('nonna', 'care', 'hold', 'st_scarf')
    });
    pics('ch6', {}, {
      1: under('tarxien', 'ews', -0.5, -0.2), 2: under('ipogeo_superiore', 'ews', -0.4, -0.1), 3: w('hypogeum', 'dark', 'ws', [p('rider', -0.3, 'scared', 'hold', 'right')], [o('lantern', -0.46, 1)]), 4: shade('hypogeum', 'dark', [['boss_regina', 0.2, 34]], [], [], { over: rustGlow, pre: 'st_x_rust' }), 5: face('hypogeum', 'dark', 'rider', 'determined', { say: 1 }), 6: home('guze', 'care', 'heart')
    });
    pics('finale2', {}, {
      0: put(under('ruggine_madre', 'ews', -0.7), { over: rustGlow, pre: 'st_x_rust' }), 1: shade('hypogeum', 'dark', [['boss_regina', 0.16, 34, 1]], [p('rider', -0.6, 'surprised', 'idle', 'right')], [], { over: rustGlow, pre: 'st_x_rust' }), 2: w('harbour', 'night', 'ws', [p('guze', -0.46, 'happy', 'point', 'up'), p('nonna', -0.2, 'happy', 'heart', 'up')], []),
      3: w('hypogeum', 'dark', 'ws', [p('rider', -0.2, 'happy', 'reach', 'down')], [o('rust', 0.12, 1.6), o('lantern', -0.4, 1)]), 4: under('rifugi_mosta', 'ws', -0.6, 0), 5: w('coast', 'dawn', 'ws', [p('rider', -0.2, 'laugh', 'up', 'right')], [o('bike', -0.5, 1.25)], { move: 'push' }),
      6: w('cafe', 'golden', 'ws', [p('rider', 0, 'laugh', 'point', 'left'), p('bambina', -0.3, 'surprised', 'idle', 'rider'), p('corsaro', -0.56, 'surprised', 'mug', 'rider'), p('guze', 0.34, 'happy', 'mug', 'rider')], [], { say: 1 }), 7: feast()
    });
    pics('eruzione', {}, {
      0: w('cave', 'dark', 'ews', [], [], { vista: 'heart', ride: { x: -0.4, still: 1, light: true }, move: 'push' }), 1: put(w('harbour', 'dusk', 'ws', [], [], { vista: 0 }), { over: column, pre: 'st_x_fire' }), 2: w('cielo', 'golden', 'ws', [], [o('bike', -0.2, 1.4, { rider: true, y: 0.02, rot: -0.5, air: 1, go: { x: 0.1, y: 0.5, rot: -0.9 } })], { vista: 0 }),
      3: w('isole', 'day', 'ws', [p('rider', -0.4, 'surprised', 'point', 'right')], [], { move: 'pan' }), 4: ride('ark', 'day', 'ews', -0.5), 5: ride('islands', 'day', 'ews', -0.5, -0.3), 6: shade('arca', 'dark', [['boss_ammiraglio', 0.14, 34]], [], []), 7: bike('isole', 'golden', -0.5, 0.1)
    });
    pics('ch7', {}, {
      1: ride('islands', 'day', 'ews', -0.6, -0.3), 2: w('isole', 'day', 'ws', [p('rider', -0.36, 'surprised', 'up', 'right')], [o('bike', -0.62, 1.25)]), 3: bike('isole', 'day', -0.5, 0), 4: shade('cielo', 'day', [['boss_gabbiere', 0.24, 28]], [], [], { soft: 0.7 }), 5: ride('islands', 'day', 'ws', -0.5, 0.3), 6: bike('isole', 'dusk', -0.5, 0.1),
      7: w('isole', 'day', 'ws', [p('rider', -0.46, 'happy', 'point', 'right'), p('bambina', 0.52, 'happy', 'wave', 'left')], [o('st_wash', 0.12, 1, { air: 1 })])
    });
    pics('ch8', {}, {
      1: ride('islands', 'golden', 'ews', -0.5, -0.2), 2: ride('ark', 'day', 'ews', -0.4), 3: w('tempesta', 'storm', 'ws', [], [], { weather: 'storm', move: 'pan' }), 4: bike('tempesta', 'storm', -0.5, 0.2, { weather: 'storm' }), 5: shade('cielo', 'storm', [['boss_gladiatori', 0.1, 24]], [], [], { weather: 'rain' }), 6: ride('ark', 'storm', 'ews', -0.4, -0.2, { weather: 'rain' }), 7: home('nonna', 'care', 'heart')
    });
    pics('ch9', {}, {
      1: ride('islands', 'dawn', 'ews', -0.5, -0.1), 2: bike('isole', 'day', -0.5, 0.1), 3: ride('ark', 'golden', 'ews', -0.5), 4: w('arca', 'dark', 'ews', [], [], { vista: 'heart', move: 'push' }), 5: shade('arca', 'dark', [['boss_ammiraglio', 0.2, 34]], [p('rider', -0.62, 'surprised', 'idle', 'right')], []), 6: home('guze', 'thinking', 'shrug')
    });
    pics('finale3', {}, {
      0: w('arca', 'dark', 'ews', [p('rider', -0.4, 'laugh', 'up', 'right')], [], { vista: 'heart' }), 1: w('isole', 'dawn', 'ws', [p('rider', -0.4, 'happy', 'up', 'right')], [], { move: 'tiltdown' }), 2: w('harbour', 'golden', 'ws', [p('nonna', -0.4, 'happy', 'point', 'right'), p('bambina', -0.16, 'laugh', 'up', 'right')], []),
      3: w('coast', 'dusk', 'ws', [p('rider', -0.5, 'happy', 'hips', 'right')], [o('st_ark', 0.34, 1.25, { y: 0.12, rot: 0.16, air: 1 })], { move: 'push' }), 4: home('guze', 'laugh', 'wrench', 'wheel'), 5: w('cafe', 'golden', 'ws', [p('rider', -0.1, 'laugh', 'up', 'right'), p('guze', -0.42, 'happy', 'mug', 'rider'), p('nonna', 0.24, 'happy', 'heart', 'rider'), p('pescatore', 0.54, 'happy', 'mug', 'rider')], [], { say: 1 }), 6: home('nonna', 'laugh', 'stir', 'pot'), 7: feast()
    });
    pics('frattura', {}, {
      0: w('mare', 'night', 'ws', [p('rider', -0.2, 'worried', 'think', 'right')], [], { move: 'push' }), 1: w('night', 'night', 'ws', [p('rider', -0.3, 'thinking', 'point', 'right')], [], { colossus: 'st_clocks', angle: 'low' }), 4: home('nonna', 'worried', 'idle', 'st_clock', { time: 'night' }), 5: w('orologio', 'dusk', 'ws', [], [o('bike', -0.45, 1.25, { rider: true })], { vista: 0, pre: 'st_x_crack', over: function (c, W, t) { crack(c, W, t + 0.8); } }),
      6: w('orologio', 'dark', 'ws', [], [o('bike', -0.12, 1.3, { rider: true, y: 0.75, rot: -0.6, air: 1, go: { x: 0.08, y: -0.2, rot: 1.4 } })], { vista: 0 }), 7: w('assedio', 'golden', 'ws', [p('rider', -0.36, 'confused', 'hold', 'up')], [o('bike', -0.62, 1.25)], { move: 'crane' })
    });
    pics('ch10', { soldato: TIN, s2: TIN, s3: TIN, cameriere: WAITER }, {
      0: ride('siege', 'golden', 'ews', -0.5, -0.3), 1: w('assedio', 'golden', 'ws', [p('soldato', -0.1, 'deadpan', 'idle', 'right'), p('s2', 0.2, 'deadpan', 'idle', 'right'), p('s3', 0.5, 'deadpan', 'idle', 'right'), p('rider', -0.56, 'confused', 'shrug', 'right')], []), 2: put({ type: 'insert', size: 'ecu', set: 'assedio', time: 'golden', prop: 'st_key', s: 1.6, move: 'push' }, {}),
      3: w('assedio', 'golden', 'ws', [], [], { move: 'pan' }), 4: face('assedio', 'golden', 'rider', 'worried', { say: 1 }), 5: shade('assedio', 'dusk', [['boss_basilisco', 0.2, 34]], [], []), 6: ride('siege', 'golden', 'ws', -0.5, 0.3), 7: home('guze', 'worried', 'point', 'radio')
    });
    pics('ch11', { soldato: TIN, s2: TIN, s3: TIN, cameriere: WAITER }, {
      1: ride('neon', 'dusk', 'ews', -0.4, -0.2), 2: bike('futuro', 'dusk', -0.5, 0), 3: w('futuro', 'golden', 'ws', [p('rider', -0.3, 'surprised', 'up', 'right')], [], { move: 'tiltup' }), 4: w('futuro', 'day', 'fs', [p('rider', -0.3, 'disgust', 'idle', 'cameriere'), p('cameriere', 0.3, 'deadpan', 'hold', 'rider')], [o('plate', 0.08, 0.9, { y: 0.16, air: 1 })]), 5: shade('futuro', 'dusk', [['boss_nonna3000', 0.2, 34]], [p('rider', -0.6, 'surprised', 'point', 'right')], []), 6: home('nonna', 'angry', 'hips')
    });
    pics('ch12', { soldato: TIN, s2: TIN, s3: TIN, cameriere: WAITER }, {
      1: w('orologio', 'dusk', 'ws', [p('rider', -0.4, 'determined', 'point', 'up')], [], { move: 'push' }), 2: w('harbour', 'dusk', 'ws', [p('gan', -0.36, 'cry', 'idle', 'right')], [o('st_ferry', 0.3, 4, { y: 0.17, air: 1, flip: 1, go: { x: 0.56, y: 0.19 } })]), 3: shade('orologio', 'dark', [['boss_orologiaio', 0.14, 32]], [], []),
      4: w('orologio', 'dusk', 'ws', [p('rider', -0.42, 'determined', 'point', 'right'), p('soldato', -0.12, 'determined', 'idle', 'rider'), p('cameriere', 0.18, 'deadpan', 'idle', 'rider'), p('s2', 0.48, 'determined', 'idle', 'rider')], []), 5: home('nonna', 'care', 'heart', 'pot')
    });
    pics('finale4', {}, {
      0: home('nonna', 'happy', 'spoon', 'pot'), 1: w('harbour', 'dusk', 'ws', [p('rider', -0.46, 'laugh', 'wave', 'right')], [o('st_ferry', 0.7, 6, { y: 0.15, air: 1, go: { x: 0.3 } })]), 2: { type: 'two', size: 'ms', set: 'harbour', time: 'golden', say: 1, expr: 'guilt', move: 'static', chars: [p('rider', -0.34, 'guilt', 'heart', 'mila'), p('mila', 0.34, 'listen', 'idle', 'rider')] },
      3: w('harbour', 'golden', 'ws', [p('rider', -0.16, 'happy', 'heart', 'mila'), p('mila', 0.08, 'happy', 'heart', 'rider')], [o('st_ferry', 0.56, 6, { y: 0.15, air: 1 })], { say: 1, move: 'pull' }), 4: w('cucina', 'night', 'ws', [p('guze', -0.6, 'happy', 'mug', 'right'), p('mila', -0.32, 'laugh', 'idle', 'nonna'), p('nonna', 0, 'happy', 'up', 'left'), p('rider', 0.28, 'laugh', 'idle', 'nonna'), p('corsaro_grande', 0.6, 'happy', 'mug', 'left')], [], { say: 1, move: 'pull' }),
      5: { type: 'two', size: 'ms', set: 'cucina', time: 'night', say: 1, expr: 'care', move: 'static', chars: [p('nonna', -0.34, 'care', 'hold', 'orologiaio'), p('orologiaio', 0.36, 'warm', 'idle', 'nonna')] }, 6: face('cucina', 'night', 'orologiaio', 'warm', { say: 1, size: 'mcu' }), 7: face('cucina', 'night', 'rider', 'happy', { say: 1 }),
      8: w('night', 'night', 'ws', [p('guze', -0.5, 'happy', 'point', 'up'), p('nonna', -0.24, 'happy', 'heart', 'up'), p('rider', 0.26, 'laugh', 'up', 'up'), p('mila', 0.5, 'laugh', 'up', 'up')], [], { colossus: 'st_clock_lit', hour: 0.02, move: 'crane' })
    });
    if (SCENES.finale4 && SCENES.finale4.pick) (function (sc) { var old = sc.pick, S = sc.shots; sc.pick = function (e) { var L = old(e), n = L.length; return L.map(function (q, i) { var s = i < 5 ? S[i] : i >= n - 2 ? S[S.length - (n - i)] : (n === S.length && q.line === S[i].line ? S[i] : null); if (s) ['pic', 'set', 'time', 'card'].forEach(function (k) { if (s[k]) q[k] = s[k]; }); return q; }); }; })(SCENES.finale4);
    (function (C) { Object.keys(PICS).forEach(function (id) { if (SCENES[id]) SCENES[id].shots.forEach(function (s, i) { var k = (C[id] || {})[i]; if (s.card && s.pic) { s.card = put({}, s.card); s.card.cls = k || s.card.cls || 'hi'; } }); }); })({ prologue: { 0: 'hi dk', 8: 'sky' }, ending: { 1: 'hi dk', 7: 'sky' }, finale2: { 7: 'sky' }, finale3: { 7: 'sky' }, ch12: { 1: 'sky dk' }, finale4: { 8: 'sky' }, crollo: { 6: 'hi dk' } });      // titles stand in the calm part of the picture (css/story.css)
    Object.keys(PICS).forEach(function (id) { if (SCENES[id] && id !== 'art') SCENES[id].tall = true; });
  })();


  RB.story = {
    get enabled() { return story.enabled; },
    set enabled(v) { story.enabled = !!v; },
    get allUnlocked() { return !!story.allUnlocked; },      // test switch: every scene is open in the list and in the cinema
    set allUnlocked(v) { story.allUnlocked = !!v; },
    scenes: SCENES,
    // v14 Phase A: world-3 scenes / groups only once RB.levels.world3 exists (allOrder / allGroups: everything)
    get order() { return visibleOrder(); },
    get groups() { return visibleGroups(); },
    allOrder: ORDER,
    allGroups: GROUPS,
    world3: w3On,
    world4: w4On,
    register: register,
    registerPainter: registerPainter,
    paintScene: function (id, cast, map) { if (!picMake || !SCENES[id]) return false; picMake(id, cast || {}, map); SCENES[id].tall = true; return !!PICS[id]; },      // painted pictures for the shots of a scene (js/story-boss.js)
    // the drawing kit, shared with cine.js and story-side.js
    kit: { shade: shade, rgba: rgba, grad: grad, sky: sky, glow: glow, rect: rect, block: block, poly: poly, line: line, disc: disc, wheel: wheel, stars: stars, hills: hills, sea: sea, ground: ground, skyline: skyline, bolt: bolt, flag: flag,
      heroBike: heroBike, rider: rider, nonnaFig: nonnaFig, guzeFig: guzeFig, buggy: buggy, truck: truck, silhouette: silhouette, arcaShip: arcaShip, flyingBike: flyingBike, biplane: biplane, GANGS: GANGS, BOSS_DRAW: BOSS_DRAW, PAINT: PAINT },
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
    shotIndex: function () { return story.cur ? story.cur.i : -1; },
    shotDur: function () { return story.cur ? story.cur.dur : 0; },
    sceneDur: sceneDur, filmSeconds: sceneDur, endings: endings, film: film, filmPrepare: filmPrepare,
    holding: holding,
    still: still,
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
  try { if (RB.storySide && RB.storySide.register) RB.storySide.register(); } catch (e) { log(e); }
})();
