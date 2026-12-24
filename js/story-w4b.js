/* story-w4b.js — episodes before the levels 69-75 (end of world 4 "Malta nel Tempo" and of the whole story).
   Data only: RB.storyEpisodes[levelId], format in STAGE.md, story in BIBLE.md, first and last pictures in LINKS.md.
   No DOM, no load-order dependence. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : global, RB = root.RB = root.RB || {};
  var E = RB.storyEpisodes = RB.storyEpisodes || {};

  // ---- small helpers
  function t(it, de, es) { return { it: it, de: de, es: es }; }                    // one text in three languages
  function L(it, de, es) { return { L: { it: it, de: de, es: es } }; }             // own text for each language that is being learned
  // reactions of the check (it, de, es = the right form in the language that is learned): wrong person, wrong time
  function fix(i, d, s) { return function (it, de, es) { var o = function (f) { return t(i + '*' + f + '*.', d + '*' + f + '*.', s + '*' + f + '*.'); }; return L(o(it), o(de), o(es)); }; }
  var notYou = fix('Così parli di altre persone. Se parli di te, dici: ', 'So sprichst du von anderen. Wenn du dich selbst meinst, sagst du: ', 'Así hablas de otras personas. Si hablas de ti, dices: ');
  var notNow = fix('Così parli di adesso. Qui si parla del passato, quindi dici: ', 'So sprichst du von jetzt. Hier geht es aber um früher, also sagst du: ', 'Así hablas de ahora. Aquí se habla del pasado, así que dices: ');
  var notPast = fix('Così parli del passato. Qui si parla del futuro, quindi dici: ', 'So sprichst du von früher. Hier geht es aber um die Zukunft, also sagst du: ', 'Así hablas del pasado. Aquí se habla del futuro, así que dices: ');
  function p(id, x, look, expr, k, pose, more) { var o = { id: id, x: x, look: look, expr: expr, k: k, pose: pose || 'idle' }, q; for (q in more || {}) o[q] = more[q]; return o; }
  function cu(who, x, look, expr, k, line, more) { var o = { type: 'close', size: 'cu', who: who, expr: expr, k: k, chars: [p(who, x, look, expr, k)], line: line, move: 'static' }, q; for (q in more || {}) o[q] = more[q]; return o; }
  function re(who, x, look, from, expr, k, hold, more) { var o = { type: 'reaction', size: 'cu', who: who, from: from, expr: expr, k: k, chars: [p(who, x, look, expr, k)], hold: hold, fx: false, move: 'static' }, q; for (q in more || {}) o[q] = more[q]; return o; }
  // Mila's ship, frozen outside the harbour: always x 0.86, y 0.48 of the picture, a yellow point on deck
  function ship(more) { return [{ id: 'boat', x: 0.72, y: 0.5, s: 0.24 }, { id: '🟡', x: 0.73, y: 0.6, s: 0.05 }].concat(more || []); }

  // ---- people
  var MILA = { base: 'ragazzo', name: t('Mila', 'Mila', 'Mila'), hairStyle: 'ponytail', outfit: 'coat', top: '#f2c230', beard: 'none', age: 0.25 };
  var CAPITANO = { base: 'corsaro_grande', name: t('Il Capitano', 'Der Kapitän', 'El Capitán'), hat: 'captain', outfit: 'uniform', top: '#27405e' };
  var FRUTT = { base: 'pescatore', name: t('Il Fruttivendolo', 'Der Obsthändler', 'El Frutero'), hat: 'straw', outfit: 'apron', top: '#4f8a3c' };
  var AARON = { base: 'poliziotto', name: t('Aaron', 'Aaron', 'Aaron'), hat: 'cap', beard: 'moustache', hair: '#9a9a9a', outfit: 'uniform', top: '#e6e23a' };
  function gan(name) { return { base: 'ragazzo', name: name, tall: 0.65, age: 0, hat: 'cap', outfit: 'shirt', top: '#8a7a5a' }; }
  function voice(name) { return { base: 'radio', name: name }; }                     // the radio on the handlebar, speaking with somebody's voice
  var V_GUZE = voice(t('ĠUŻÈ', 'ĠUŻÈ', 'ĠUŻÈ'));

  // ============================================================ 69 Gozo under the glass dome: the Watchmaker and his offer
  E.gozo_cupola = {
    title: t('Un\'ora indietro', 'Eine Stunde zurück', 'Una hora atrás'),
    set: 'chiesa', time: 'dusk', tone: 'tense', score: 'time',
    cast: { gan: gan(t('IL BAMBINO', 'DER JUNGE', 'EL NIÑO')) },
    words: ['la mezz\'ora', 'l\'orologiaio', 'la lancetta', 'l\'altro ieri', 'eterno'],
    pics: { 'la mezz\'ora': 'hourglass', 'l\'orologiaio': 'watch', 'la lancetta': 'clock', 'l\'altro ieri': '📅', 'eterno': '♾️' },
    shots: [
      // from very high above: an island under a glass dome in the black sea, neon in the rain, the rider a dot on the causeway
      { type: 'wide', size: 'ews', angle: 'low', focus: 'deep', move: 'push', d: 3, why: 'on the other side: grey haze, a broken arch, he is tiny in the middle', set: 'futuro', time: 'night', weather: 'rain', mono: 'grey', sil: 0.9, titans: [{ id: 'arch', x: 0.3, s: 1, haze: 0.5 }], ride: { from: -0.55, to: 0 } },
      // dead neon city half under sand, one warm light in the window of an old church
      { type: 'wide', size: 'ws', angle: 'low', focus: 'deep', move: 'track', dir: 'right', why: 'one warm light in the neon', set: 'futuro', time: 'night', weather: 'rain', voice: true, who: 'rider', expr: 'determined', k: 0.5,
        props: [{ id: 'bike', x: -0.6, s: 0.6, go: { x: -0.15 }, rider: true }, { id: '⛪', x: 0.62, s: 1 }, { id: '🟡', x: 0.62, y: 0.35, s: 0.4, on: 1 }],
        line: t('Nella vecchia chiesa c\'è luce. L\'Orologiaio abita di sicuro lì.', 'In der alten Kirche brennt Licht. Dort wohnt bestimmt der Uhrmacher.', 'En la vieja iglesia hay luz. Seguro que ahí vive el Relojero.') },
      // the nave as high as a cathedral, two tiny people, one candle between them
      { type: 'wide', size: 'ews', angle: 'high', focus: 'deep', move: 'push', why: 'two tiny people in a huge church',
        chars: [p('rider', -0.6, 'orologiaio', 'worried', 0.4, 'idle', { s: 1, enter: 'left' }), p('orologiaio', 0.4, 'rider', 'tired', 0.4, 'idle', { s: 1 })], props: [{ id: 'candle', x: 0.22, y: 0.08, s: 0.5 }], who: 'orologiaio',
        line: t('Buonasera, entra pure. Ti stavo aspettando.', 'Guten Abend, komm ruhig rein. Ich habe schon auf dich gewartet.', 'Buenas noches, pasa, pasa. Te estaba esperando.') },
      { type: 'over', size: 'mcu', frame: 'ots', move: 'static', focus: 'shallow', why: 'he asks him', over: 'orologiaio', who: 'rider', expr: 'worried', k: 0.6,
        line: t('La prego, faccia ripartire gli orologi! Mia sorella è bloccata sulla sua nave.', 'Bitte lassen Sie die Uhren wieder laufen! Meine Schwester sitzt auf ihrem Schiff fest.', '¡Por favor, ponga en marcha los relojes! Mi hermana está atrapada en su barco.') },
      // the great moment: the night of 1565, a huge moon over the harbour, a boy as small as a match on the quay, far out his mother's ship
      { voice: true, type: 'wide', size: 'ews', angle: 'low', focus: 'deep', move: 'pull', why: 'the boy alone under the moon', set: 'mare', time: 'night', score: 'grief', who: 'orologiaio', expr: 'sad',
        chars: [p('gan', -0.45, 'right', 'sad', 0.6, 'idle', { s: 0.8 })], props: [{ id: 'ferry', x: 0.3, y: 0.28, s: 1.6, on: 1, go: { x: 0.5 } }],
        line: t('Non ancora. Da bambino sono arrivato al porto un\'ora in ritardo, e mia madre era già partita.', 'Noch nicht. Als Kind kam ich eine Stunde zu spät zum Hafen, und meine Mutter war schon weg.', 'Todavía no. De niño llegué al puerto una hora tarde, y mi madre ya se había ido.'),
        who2: 'orologiaio', line2: t('Finché non ritrovo quell\'ora, il tempo resta fermo.', 'Solange ich diese Stunde nicht zurückhabe, bleibt die Zeit stehen.', 'Hasta que no recupere esa hora, el tiempo seguirá parado.') },
      { type: 'two', size: 'cowboy', angle: 'eye', move: 'static', why: 'the truth', chars: [p('rider', -0.44, 'orologiaio', 'determined', 0.5, 'reach'), p('orologiaio', 0.46, 'rider', 'sad', 0.4)], who: 'rider',
        line: t('Ma Sua madre è tornata quella notte stessa ad aspettarLa!', 'Aber sie ist noch in derselben Nacht zurückgekommen und hat auf Sie gewartet!', '¡Pero volvió esa misma noche y lo esperó!') },
      // the open hand with the watch, its hands run backwards
      { type: 'insert', size: 'ecu', frame: 'insert', move: 'static', why: 'a watch that runs backwards', prop: 'watch', hand: 'orologiaio', who: 'orologiaio', score: 'time',
        line: t('Non ci credo. Prendi questo orologio: con lui puoi cancellare ogni vecchio errore.', 'Das glaube ich nicht. Nimm diese Uhr, damit kannst du jeden alten Fehler rückgängig machen.', 'No me lo creo. Toma este reloj: con él puedes borrar cualquier error del pasado.') },
      // wide again: he turns away and walks off into the dark nave, something white falls out of his coat
      { type: 'wide', size: 'ws', angle: 'low', focus: 'deep', move: 'static', why: 'he walks away, a letter falls',
        chars: [p('rider', -0.55, 'orologiaio', 'determined', 0.6, 'idle', { s: 0.75 }), p('orologiaio', 0.3, 'right', 'sad', 0.4, 'idle', { s: 0.75, exit: 'right' })], props: [{ id: 'letter', x: 0.32, y: 0.4, s: 0.5, rot: 0.6, go: { x: 0.1, y: 0, rot: -0.3 }, air: 1 }], who: 'rider',
        line: t('Anche il litigio con Mila? No, grazie, preferisco chiederle scusa di persona.', 'Auch den Streit mit Mila? Nein danke, ich entschuldige mich lieber selbst.', '¿También la pelea con Mila? No, gracias, prefiero pedirle perdón yo mismo.') },
      { type: 'insert', size: 'cu', angle: 'top', frame: 'insert', move: 'static', focus: 'deep', why: 'the address on the letter', prop: 'letter', who: 'rider',
        label: t('Cucina 3000, Mosta', 'Küche 3000, Mosta', 'Cocina 3000, Mosta'),
        line: t('È sparito! Ma ha perso una lettera, e sopra c\'è un indirizzo di Mosta.', 'Jetzt ist er weg! Er hat einen Brief verloren, darauf steht eine Adresse in Mosta.', '¡Ha desaparecido! Pero se le ha caído una carta con una dirección de Mosta.'),
        out: { prop: 'letter', x: 0.5, y: 0.5, s: 0.3, colour: '#f4efe2', kind: 'match', dir: 'still', sound: 'steam_hiss' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'guze', expr: 'neutral' },
      { type: 'rule', who: 'guze', expr: 'neutral',
        rule: L(
          t('Quando parli del futuro, cambia la fine del verbo: io chiam*erò*, tu chiam*erai*, lei chiam*erà*.', 'Wenn du über die Zukunft sprichst, ändert sich das Ende vom Verb: io chiam*erò*, tu chiam*erai*, lei chiam*erà*.', 'Cuando hablas del futuro, cambia el final del verbo: io chiam*erò*, tu chiam*erai*, lei chiam*erà*.'),
          t('Quando parli del futuro usi *werden*, e l\'altro verbo va alla fine: Ich *werde* Mila *anrufen*.', 'Wenn du über die Zukunft sprichst, nimmst du *werden* und ein zweites Verb: Ich *werde* Mila *anrufen*.', 'Cuando hablas del futuro usas *werden*, y el otro verbo va al final: Ich *werde* Mila *anrufen*.'),
          t('Quando parli dei tuoi piani, usi *ir a* e poi il verbo all\'infinito: *Voy a llamar* a Mila.', 'Wenn du über deine Pläne sprichst, nimmst du *ir a* und die Grundform: *Voy a llamar* a Mila.', 'Cuando hablas de tus planes, usas *ir a* y después el infinitivo: *Voy a llamar* a Mila.')),
        ex: [
          L(t('L\'altro ieri ero malato, ma domani *uscirò* di nuovo.', 'Vorgestern war ich krank, aber morgen werde ich wieder ausgehen.', 'Anteayer estaba enfermo, pero mañana *voy a salir* otra vez.'), t('Oggi sono stanco, ma domani uscirò.', 'Heute bin ich müde, aber morgen *werde* ich *ausgehen*.', 'Anteayer estaba enfermo, pero mañana *voy a salir* otra vez.'), t('L\'altro ieri ero malato, ma domani *uscirò* di nuovo.', 'Vorgestern war ich krank, aber morgen werde ich wieder ausgehen.', 'Anteayer estaba enfermo, pero mañana *voy a salir* otra vez.')),
          t('Il treno *arriverà* tra mezz\'ora.', 'Der Zug *wird* in einer halben Stunde *ankommen*.', 'El tren *va a llegar* en media hora.'),
          L(t('L\'orologiaio *cambierà* la lancetta, ma nessun orologio è eterno.', 'Der Uhrmacher wird den Zeiger austauschen, aber keine Uhr hält ewig.', 'El relojero *va a cambiar* la aguja, pero ningún reloj es eterno.'), t('Domani l\'orologiaio cambierà la lancetta.', 'Der Uhrmacher *wird* morgen den Zeiger *austauschen*.', 'El relojero *va a cambiar* la aguja, pero ningún reloj es eterno.'), t('L\'orologiaio *cambierà* la lancetta, ma nessun orologio è eterno.', 'Der Uhrmacher wird den Zeiger austauschen, aber keine Uhr hält ewig.', 'El relojero *va a cambiar* la aguja, pero ningún reloj es eterno.'))] },
      { type: 'check', who: 'guze', expr: 'neutral', line: t('Che cosa *dirai* a tua sorella quando arriva?', 'Was *wirst* du deiner Schwester *sagen*, wenn sie ankommt?', '¿Qué le *vas a decir* a tu hermana cuando llegue?'),
        options: [
          { ok: true, t: t('Le *dirò* che mi dispiace.', 'Ich *werde* ihr *sagen*, dass es mir leidtut.', 'Le *voy a decir* que lo siento.'),
            re: { expr: 'happy', k: 0.4, line: t('Giusto! Ne sarà sicuramente contenta.', 'Richtig! Darüber wird sie sich bestimmt freuen.', '¡Correcto! Seguro que se alegra mucho.') } },
          { t: t('Mi *dirà* che le dispiace.', 'Sie *wird* mir *sagen*, dass es ihr leidtut.', 'Me *va a decir* que lo siente.'),
            re: { expr: 'thinking', line: L(
              t('Così parli di quello che dirà lei. Se parli di te, si dice: le *dirò*.', 'So sprichst du davon, was sie sagt. Wenn du dich selbst meinst, heißt es: le *dirò*.', 'Así hablas de lo que dirá ella. Si hablas de ti, se dice: le *dirò*.'),
              t('Così parli di quello che dirà lei. Se parli di te, si dice: ich *werde*.', 'So sprichst du davon, was sie sagt. Wenn du dich selbst meinst, heißt es: ich *werde*.', 'Así hablas de lo que va a decir ella. Si hablas de ti, se dice: ich *werde*.'),
              t('Così parli di quello che dirà lei. Se parli di te, si dice: le *voy a decir*.', 'So sprichst du davon, was sie sagt. Wenn du dich selbst meinst, heißt es: le *voy a decir*.', 'Así hablas de lo que dirá ella. Si hablas de ti, se dice: le *voy a decir*.')) } },
          { t: L(t('Le *dicerò* che mi dispiace.', 'Ich werde ihr sagen, dass es mir leidtut.', 'Le voy a decir que lo siento.'), t('Le dirò che mi dispiace.', 'Ich *werde* ihr *gesagt*, dass es mir leidtut.', 'Le voy a decir que lo siento.'), t('Le dirò che mi dispiace.', 'Ich werde ihr sagen, dass es mir leidtut.', 'Le *voy decir* que lo siento.')),
            re: { expr: 'thinking', line: L(
              t('Quasi! Il verbo «dire» è irregolare, al futuro si dice *dirò*.', 'Fast! Das Verb „dire“ ist unregelmäßig, in der Zukunft sagt man *dirò*.', '¡Casi! El verbo «dire» es irregular, en futuro se dice *dirò*.'),
              t('Quasi! Dopo «werden» il verbo resta all\'infinito, quindi *sagen*.', 'Fast! Nach „werden“ steht das Verb in der Grundform, also *sagen*.', '¡Casi! Después de «werden» el verbo va en infinitivo, así que *sagen*.'),
              t('Quasi! Manca solo la piccola «a»: si dice *voy a decir*.', 'Fast! Es fehlt nur das kleine „a“: Man sagt *voy a decir*.', '¡Casi! Solo falta la «a»: se dice *voy a decir*.')) } }],
        why: L(
          t('Parli di quello che farai tu: io *dirò*.', 'Du sprichst davon, was du selbst tun wirst: io *dirò*.', 'Hablas de lo que harás tú: io *dirò*.'),
          t('Parli di quello che farai tu: ich *werde sagen*.', 'Du sprichst davon, was du selbst tun wirst: ich *werde sagen*.', 'Hablas de lo que vas a hacer tú: ich *werde sagen*.'),
          t('Parli di quello che farai tu: *voy a decir*.', 'Du sprichst davon, was du selbst tun wirst: *voy a decir*.', 'Hablas de lo que vas a hacer tú: *voy a decir*.')) }
    ]
  };

  // ================================================================ 70 · the kitchen of the year 3000 (she is only a voice here: she shows herself in the boss scene)
  E.cucina_3000 = {
    title: t('Prima si mangia', 'Erst wird gegessen', 'Primero se come'),
    set: 'futuro', time: 'day', tone: 'funny', score: 'comic',
    cast: { n3000: { base: 'radio', name: t('NONNA 3000', 'NONNA 3000', 'NONNA 3000'), col: '#7df9ff', skin: '#c9d6de', accent: '#7df9ff' } },
    words: ['il robot', 'l\'invenzione', 'la tastiera', 'inventare', 'il costruttore'],
    pics: { 'il robot': '🤖', 'l\'invenzione': '💡', 'la tastiera': '⌨️', 'inventare': 'gear', 'il costruttore': 'wrench' },
    shots: [
      // a kitchen as big as a stadium, steam pillars, robot arms with spoons, the rider tiny at the gate
      { type: 'wide', size: 'ews', vista: 'neon', angle: 'low', focus: 'deep', move: 'push', d: 3.6, why: 'a kitchen as big as a city',
        
        mono: 'gold', sun: 1, sunX: 0.5, ride: { from: -0.6, to: 0 }, props: [{ id: 'pot', x: 0.45, s: 4 }] },
      { type: 'wide', size: 'ws', angle: 'high', focus: 'deep', move: 'static', who: 'n3000', voice: true, expr: 'happy', sfx: 'robot', why: 'a voice from everywhere', chars: [p('rider', -0.35, 'up', 'confused', 0.4, 'idle', { s: 0.7 })],
        line: t('Benvenuto! Io sono Nonna 3000, un robot, e tu hai di sicuro fame.', 'Willkommen! Ich bin Nonna 3000, ein Roboter, und du hast bestimmt Hunger.', '¡Bienvenido! Soy Nonna 3000, un robot, y seguro que tienes hambre.'),
        who2: 'rider', line2: t('Grazie, ma sto cercando l\'Orologiaio. Lo conosce?', 'Danke, aber ich suche den Uhrmacher. Kennen Sie ihn?', 'Gracias, pero busco al Relojero. ¿Lo conoce?') },
      { type: 'medium', size: 'ms', angle: 'eye', move: 'static', who: 'n3000', voice: true, expr: 'sad', score: 'home', why: 'why he built her', chars: [p('rider', -0.2, 'right', 'neutral', 0.3)],
        line: t('Certo, mi ha inventata lui! Dovevo cucinare come sua madre, perché gli manca tanto.', 'Natürlich, er hat mich gebaut! Ich soll so kochen wie seine Mutter, weil er sie so vermisst.', '¡Claro, me inventó él! Tenía que cocinar como su madre, porque la echa mucho de menos.'),
        who2: 'rider', line2: t('E gli piace come cucina Lei?', 'Schmeckt es ihm denn?', '¿Le gusta la comida?') },
      // the great moment: rows of a thousand empty plates to the horizon
      { type: 'wide', size: 'ews', angle: 'high', focus: 'deep', move: 'pull', score: 'grief', who: 'n3000', voice: true, expr: 'sad', why: 'a thousand plates, nobody eats', chars: [p('rider', -0.1, 'right', 'sad', 0.4, 'idle', { s: 0.35 })], props: [{ id: '🍽️', x: -0.7, s: 0.6 }, { id: '🍽️', x: -0.4, s: 0.6 }, { id: '🍽️', x: 0.2, s: 0.6 }, { id: '🍽️', x: 0.5, s: 0.6 }, { id: '🍽️', x: 0.8, s: 0.6 }],
        line: t('Purtroppo no. Conosco novemila ricette, ma lui dice sempre che manca qualcosa.', 'Leider nie. Ich kenne neuntausend Rezepte, aber er sagt immer, dass etwas fehlt.', 'Por desgracia, no. Conozco nueve mil recetas, pero él siempre dice que falta algo.') },
      { type: 'medium', size: 'mcu', angle: 'eye', move: 'static', score: 'mystery', who: 'rider', expr: 'worried', k: 0.4, why: 'where is he now', chars: [p('rider', -0.2, 'right', 'worried', 0.4)],
        line: t('Mi dispiace per Lei. Dov\'è andato adesso?', 'Das tut mir leid für Sie. Wo ist er denn jetzt?', 'Lo siento por usted. ¿Adónde ha ido ahora?') },
      { type: 'wide', size: 'ews', angle: 'low', focus: 'deep', move: 'static', who: 'n3000', voice: true, expr: 'happy', why: 'the door to our time', chars: [p('rider', -0.6, 'right', 'determined', 0.4, 'idle', { s: 0.4 })], props: [{ id: 'gatewall', x: 0.45, y: 0, s: 6.4, on: 1 }, { id: '🚪', x: 0.45, s: 6.4, on: 1 }],
        line: t('È andato nel tuo tempo, da quella porta. Ma prima devi mangiare tutto!', 'Er ist durch die Tür da in deine Zeit gegangen. Zuerst wird hier aber gegessen!', 'Se fue por esa puerta, a tu época. ¡Pero primero tienes que comértelo todo!') },
      { type: 'close', size: 'cu', focus: 'shallow', move: 'static', score: 'silence', who: 'rider', expr: 'determined', k: 0.5, why: 'he stands up to her', chars: [p('rider', -0.1, 'right', 'determined', 0.5)],
        line: t('Allora assaggi Lei qualcosa: ho qui lo stufato della mia Nonna!', 'Dann probieren Sie doch auch mal etwas: Ich habe hier den Eintopf von meiner Nonna!', 'Entonces pruebe usted algo también: ¡aquí tengo el estofado de mi Nonna!'),
        out: { shape: 'bar', x: 0.99, y: 0.5, s: 0.1, dir: 'left', colour: '#7df9ff', kind: 'look', sound: 'data_ok' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'guze', expr: 'happy' },
      { type: 'rule', who: 'guze', expr: 'happy',
        rule: L(
          t('Quando chiedi un favore con gentilezza, usi *potresti* e l\'infinito: *Potresti* aiutarmi?', 'Wenn du jemanden höflich um etwas bittest, nimmst du *potresti* und die Grundform: *Potresti* aiutarmi?', 'Cuando pides un favor con educación, usas *potresti* y el infinitivo: *Potresti* aiutarmi?'),
          t('Quando chiedi un favore, usi *kannst du* e metti l\'altro verbo alla fine: *Kannst* du mir *helfen*?', 'Wenn du jemanden um etwas bittest, nimmst du *kannst du*, und das andere Verb steht am Ende: *Kannst* du mir *helfen*?', 'Cuando pides un favor, usas *kannst du* y pones el otro verbo al final: *Kannst* du mir *helfen*?'),
          t('Quando chiedi un favore con gentilezza, usi *podrías* e l\'infinito: ¿*Podrías* ayudarme?', 'Wenn du jemanden höflich um etwas bittest, nimmst du *podrías* und die Grundform: ¿*Podrías* ayudarme?', 'Cuando pides un favor con educación, usas *podrías* y el infinitivo: ¿*Podrías* ayudarme?')),
        ex: [
          t('*Potresti* spegnere il robot?', '*Kannst* du bitte den Roboter *ausschalten*?', '¿*Podrías* apagar el robot?'),
          t('*Potrei* usare la tua tastiera?', '*Kann* ich mal deine Tastatur *benutzen*?', '¿*Podría* usar tu teclado?'),
          t('*Vorrei* inventare una ricetta nuova.', 'Ich *möchte* ein neues Rezept *erfinden*.', '*Me gustaría* inventar una receta nueva.')] },
      { type: 'check', who: 'guze', expr: 'neutral', line: t('Che cosa vorresti fare stasera?', 'Was möchtest du heute Abend machen?', '¿Qué te gustaría hacer esta noche?'),
        options: [
          { ok: true, t: t('*Vorrei cucinare* con te.', 'Ich *möchte* mit dir *kochen*.', '*Me gustaría cocinar* contigo.'),
            re: { expr: 'happy', line: t('Giusto! Allora vado subito a fare la spesa.', 'Richtig! Dann gehe ich gleich einkaufen.', '¡Correcto! Entonces voy ahora mismo a hacer la compra.') } },
          { t: t('*Vorrebbero cucinare* con te.', 'Sie *möchten* mit dir *kochen*.', '*Les gustaría cocinar* contigo.'), re: { expr: 'neutral', line: notYou('vorrei', 'ich möchte', 'me gustaría') } },
          { t: L(t('*Vorrei cucino* con te.', 'Ich möchte mit dir kochen.', 'Me gustaría cocinar contigo.'), t('Vorrei cucinare con te.', 'Ich *möchte* mit dir *koche*.', 'Me gustaría cocinar contigo.'), t('Vorrei cucinare con te.', 'Ich möchte mit dir kochen.', '*Me gustaría cocino* contigo.')),
            re: { expr: 'neutral', line: L(
              t('Quasi! Dopo «vorrei» il secondo verbo resta all\'infinito: *cucinare*.', 'Fast! Nach „vorrei“ steht das zweite Verb in der Grundform: *cucinare*.', '¡Casi! Después de «vorrei» el segundo verbo va en infinitivo: *cucinare*.'),
              t('Quasi! Dopo «möchte» il secondo verbo resta all\'infinito: *kochen*.', 'Fast! Nach „möchte“ steht das zweite Verb in der Grundform: *kochen*.', '¡Casi! Después de «möchte» el segundo verbo va en infinitivo: *kochen*.'),
              t('Quasi! Dopo «me gustaría» il secondo verbo resta all\'infinito: *cocinar*.', 'Fast! Nach „me gustaría“ steht das zweite Verb in der Grundform: *cocinar*.', '¡Casi! Después de «me gustaría» el segundo verbo va en infinitivo: *cocinar*.')) } }],
        why: L(
          t('Dici che cosa vuoi fare tu: *vorrei cucinare*.', 'Du sagst, was du selbst machen willst: *vorrei cucinare*.', 'Dices lo que quieres hacer tú: *vorrei cucinare*.'),
          t('Dici che cosa vuoi fare tu: ich *möchte kochen*.', 'Du sagst, was du selbst machen willst: ich *möchte kochen*.', 'Dices lo que quieres hacer tú: ich *möchte kochen*.'),
          t('Dici che cosa vuoi fare tu: *me gustaría cocinar*.', 'Du sagst, was du selbst machen willst: *me gustaría cocinar*.', 'Dices lo que quieres hacer tú: *me gustaría cocinar*.')) }
    ]
  };

  // ================================================================ 71 · home again, and everybody stands still
  E.due_orologi = {
    title: t('Tutto è fermo', 'Alles steht still', 'Todo está parado'),
    set: 'city', time: 'night', tone: 'eerie', score: 'silence',
    cast: { v_guze: V_GUZE, frutt: FRUTT },
    words: ['il quadrante', 'la lancetta', 'il diavolo', 'all\'improvviso', 'che ore sono?'],
    pics: { 'il quadrante': 'clock', 'la lancetta': '🕛', 'il diavolo': '😈', 'all\'improvviso': '⚡', 'che ore sono?': 'watch' },
    shots: [
      // from Nonna's still face out to the whole still street: birds hang in the air, nobody moves
      { type: 'wide', size: 'ews', vista: 'place', angle: 'eye', focus: 'deep', move: 'pull', d: 4, frozen: true, awake: ['rider'], why: 'a whole town stands still',
        
        chars: [p('nonna', 0.24, 'left', 'neutral', 0.3, 'spoon', { s: 0.5 }), p('frutt', 0.6, 'left', 'laugh', 0.3, 'wave', { s: 0.5 })], ride: { from: -0.85, to: -0.45 }, props: [{ id: '🕊️', x: -0.1, y: 0.8, s: 0.6, air: 1 }] },
      { type: 'wide', size: 'ws', angle: 'eye', move: 'static', frozen: true, awake: ['rider'], who: 'rider', expr: 'worried', k: 0.5, why: 'she does not answer', chars: [p('rider', -0.3, 'nonna', 'worried', 0.5), p('nonna', 0.3, 'left', 'neutral', 0.3, 'spoon')],
        line: t('Nonna, sono tornato! Ma perché non ti muovi?', 'Nonna, ich bin wieder da! Warum bewegst du dich denn nicht?', '¡Nonna, he vuelto! ¿Pero por qué no te mueves?') },
      { type: 'medium', size: 'ms', angle: 'eye', move: 'static', frozen: true, awake: ['rider'], who: 'v_guze', voice: true, expr: 'neutral', why: 'one voice is awake', chars: [p('rider', -0.2, 'radio', 'worried', 0.4, 'phone')],
        line: t('Qui è tutto fermo, campione. Resta sveglio solo chi sente la mia radio.', 'Hier steht alles still, Champion. Nur wer meinen Funk hört, bleibt wach.', 'Aquí todo está parado, campeón. Solo sigue despierto quien oye mi radio.'),
        who2: 'rider', line2: t('Allora la faccio sentire subito anche a Nonna!', 'Dann halte ich Nonna schnell das Funkgerät ans Ohr!', '¡Entonces le pongo la radio en la oreja a Nonna!') },
      { type: 'two', size: 'cowboy', angle: 'eye', move: 'static', score: 'home', who: 'nonna', expr: 'happy', k: 0.6, why: 'she wakes up', chars: [p('rider', -0.4, 'nonna', 'happy', 0.6), p('nonna', 0.4, 'rider', 'happy', 0.6)],
        line: t('Eccoti, tesoro! All\'improvviso non potevo più muovermi.', 'Da bist du ja, mein Schatz! Ich konnte mich plötzlich nicht mehr bewegen.', '¡Aquí estás, cariño! De repente ya no podía moverme.'),
        who2: 'rider', line2: t('Guarda, ti ho portato un seme del tuo vecchio albero.', 'Schau mal, ich habe dir einen Samen von deinem alten Baum mitgebracht.', 'Mira, te he traído una semilla de tu viejo árbol.') },
      { type: 'close', size: 'cu', move: 'static', who: 'nonna', expr: 'love', k: 0.5, why: 'she holds the seed', chars: [p('nonna', 0.2, 'left', 'love', 0.5)],
        line: t('Oh, che meraviglia! Lo pianto subito.', 'Ach, wie schön! Den pflanze ich gleich ein.', '¡Ay, qué maravilla! La planto ahora mismo.') },
      // the great moment: the church fills the night, two clocks, one dead, one glowing and turning
      { type: 'wide', size: 'ews', colossus: 'church_clocks', angle: 'low', focus: 'deep', move: 'push', score: 'dread', hit: 'braam', who: 'rider', voice: true, expr: 'shocked', why: 'one clock still runs', chars: [p('rider', -0.6, 'right', 'shocked', 0.5, 'idle', { s: 0.4 })],
        line: t('Nonna, guarda i due orologi della chiesa! Uno è fermo, ma l\'altro va!', 'Nonna, sieh mal, die zwei Uhren an der Kirche! Die eine steht, aber die andere läuft!', '¡Nonna, mira los dos relojes de la iglesia! ¡Uno está parado, pero el otro anda!') },
      { type: 'wide', size: 'ws', colossus: 'church_clocks', angle: 'low', focus: 'deep', move: 'static', who: 'nonna', voice: true, expr: 'worried', why: 'the way in is the dial', chars: [p('rider', -0.4, 'right', 'determined', 0.5, 'idle', { behind: true })],
        line: t('Allora l\'Orologiaio è lì dentro. Fai attenzione, tesoro!', 'Dann ist der Uhrmacher bestimmt da drin. Pass gut auf dich auf, mein Schatz!', 'Entonces el Relojero está ahí dentro. ¡Ten cuidado, cariño!'),
        out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'tick_inside' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'nonna', expr: 'happy' },
      { type: 'rule', who: 'nonna', expr: 'neutral',
        rule: L(
          t('Quando una cosa non è ancora successa, usi *non* e *ancora*: *Non* ho *ancora* mangiato.', 'Wenn etwas bis jetzt nicht passiert ist, nimmst du *non* und *ancora*: *Non* ho *ancora* mangiato.', 'Cuando algo no ha pasado hasta ahora, usas *non* y *ancora*: *Non* ho *ancora* mangiato.'),
          t('Quando una cosa non è ancora successa, usi *noch nicht*: Ich habe *noch nicht* gegessen.', 'Wenn etwas bis jetzt nicht passiert ist, sagst du *noch nicht*: Ich habe *noch nicht* gegessen.', 'Cuando algo no ha pasado hasta ahora, dices *noch nicht*: Ich habe *noch nicht* gegessen.'),
          t('Quando una cosa non è ancora successa, usi *todavía no*: *Todavía no* he comido.', 'Wenn etwas bis jetzt nicht passiert ist, sagst du *todavía no*: *Todavía no* he comido.', 'Cuando algo no ha pasado hasta ahora, dices *todavía no*: *Todavía no* he comido.')),
        ex: [
          t('Che ore sono? Il film *non* è *ancora* cominciato.', 'Wie spät ist es? Der Film hat *noch nicht* angefangen.', '¿Qué hora es? La película *todavía no* ha empezado.'),
          t('*Non* ho *ancora* pulito il quadrante.', 'Ich habe das Zifferblatt *noch nicht* geputzt.', '*Todavía no* he limpiado la esfera.'),
          L(t('La lancetta *non* si è *ancora* mossa.', 'Der Zeiger hat sich noch nicht bewegt.', 'La aguja *todavía no* se ha movido.'), t('Il treno non è ancora arrivato.', 'Der Zug *ist noch nicht angekommen*.', 'La aguja *todavía no* se ha movido.'), t('La lancetta *non* si è *ancora* mossa.', 'Der Zeiger hat sich noch nicht bewegt.', 'La aguja *todavía no* se ha movido.'))] },
      { type: 'check', who: 'nonna', expr: 'neutral', line: t('Hai già chiamato tua madre?', 'Hast du deine Mutter schon angerufen?', '¿Ya has llamado a tu madre?'),
        options: [
          { ok: true, t: t('No, non l\'*ho* ancora *chiamata*.', 'Nein, ich *habe* sie noch nicht *angerufen*.', 'No, todavía no la *he llamado*.'),
            re: { expr: 'happy', line: t('Giusto! Allora chiamala subito, sarà contenta.', 'Richtig! Dann ruf sie doch gleich an, sie freut sich bestimmt.', '¡Correcto! Pues llámala ahora, seguro que se alegra.') } },
          { t: t('No, non l\'*hanno* ancora *chiamata*.', 'Nein, sie *haben* sie noch nicht *angerufen*.', 'No, todavía no la *han llamado*.'), re: { expr: 'neutral', line: notYou('ho chiamato', 'ich habe angerufen', 'he llamado') } },
          { t: L(t('No, non l\'*ho* ancora *chiamare*.', 'Nein, ich habe sie noch nicht angerufen.', 'No, todavía no la he llamado.'), t('No, non l\'ho ancora chiamata.', 'Nein, ich *habe* sie noch nicht *anrufen*.', 'No, todavía no la he llamado.'), t('No, non l\'ho ancora chiamata.', 'Nein, ich habe sie noch nicht angerufen.', 'No, todavía no la *he llamar*.')),
            re: { expr: 'neutral', line: L(
              t('Quasi! Dopo «ho» ci vuole il participio: *chiamata*.', 'Fast! Nach „ho“ steht das Partizip: *chiamata*.', '¡Casi! Después de «ho» va el participio: *chiamata*.'),
              t('Quasi! Con «haben» ci vuole il participio: *angerufen*.', 'Fast! Mit „haben“ brauchst du das Partizip: *angerufen*.', '¡Casi! Con «haben» va el participio: *angerufen*.'),
              t('Quasi! Dopo «he» ci vuole il participio: *llamado*.', 'Fast! Nach „he“ steht das Partizip: *llamado*.', '¡Casi! Después de «he» va el participio: *llamado*.')) } }],
        why: L(
          t('Parli di te, e non è ancora successo: *non l\'ho ancora chiamata*.', 'Du sprichst von dir, und es ist noch nicht passiert: *non l\'ho ancora chiamata*.', 'Hablas de ti, y todavía no ha pasado: *non ho ancora chiamato*.'),
          t('Parli di te, e non è ancora successo: ich *habe noch nicht angerufen*.', 'Du sprichst von dir, und es ist noch nicht passiert: ich *habe noch nicht angerufen*.', 'Hablas de ti, y todavía no ha pasado: ich *habe noch nicht angerufen*.'),
          t('Parli di te, e non è ancora successo: *todavía no he llamado*.', 'Du sprichst von dir, und es ist noch nicht passiert: *todavía no he llamado*.', 'Hablas de ti, y todavía no ha pasado: *todavía no he llamado*.')) }
    ]
  };

  // ================================================================ 72 · inside the clock, friends hold the wheels
  E.sala_ingranaggi = {
    title: t('Gli amici tengono duro', 'Die Freunde halten durch', 'Los amigos aguantan'),
    set: 'orologio', time: 'day', tone: 'funny', score: 'chase',
    cast: { capitano: CAPITANO, v_guze: V_GUZE },
    words: ['l\'ingranaggio', 'il pendolo', 'la molla', 'la campana', 'durare'],
    pics: { 'l\'ingranaggio': 'gear', 'il pendolo': '⏲️', 'la molla': 'spring', 'la campana': 'bell', 'durare': 'hourglass' },
    shots: [
      // a hall as high as a mountain, wheels as big as houses turn, the rider a dot on a narrow bridge
      { type: 'wide', size: 'ews', vista: 'clock', angle: 'low', focus: 'deep', move: 'tiltup', d: 3.8, why: 'wheels as big as houses',
        'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'tick_inside' },
        chars: [p('rider', -0.6, 'up', 'shocked', 0.5, 'idle', { s: 0.35 })], props: [{ id: 'gear', on: 1, x: 0.5, y: 0, s: 7 }] },
      { type: 'wide', size: 'ws', angle: 'low', move: 'static', who: 'rider', expr: 'worried', k: 0.5, why: 'no way through', chars: [p('rider', -0.4, 'right', 'worried', 0.5)], props: [{ id: 'gear', on: 1, x: 0.5, y: 0, s: 6 }],
        line: t('Come faccio a passare di qui? Gli ingranaggi girano troppo veloci!', 'Wie soll ich hier denn durchkommen? Die Zahnräder drehen sich viel zu schnell!', '¿Cómo paso por aquí? ¡Las ruedas giran demasiado rápido!') },
      { type: 'medium', size: 'ms', angle: 'eye', move: 'static', who: 'rottame', expr: 'proud', k: 0.6, hit: 'metal', why: 'the Scrap King is here', chars: [p('rottame', 0.15, 'left', 'proud', 0.6, 'hips', { enter: 'right' })],
        line: t('Ti aiutiamo noi! Ġużè ci ha svegliati tutti con la radio.', 'Wir helfen dir! Ġużè hat uns alle über Funk geweckt.', '¡Te ayudamos nosotros! Ġużè nos ha despertado a todos por radio.') },
      // the great moment: three small figures hang on to a wheel as big as a house, and it stops
      { type: 'wide', size: 'ws', angle: 'low', focus: 'deep', move: 'push', shake: 0.3, hit: 'braam', who: 'rottame', voice: true, expr: 'determined', why: 'three friends stop the giant wheel',
        chars: [p('rottame', -0.05, 'right', 'determined', 0.7, 'reach', { s: 1 }), p('cavaliere', 0.3, 'right', 'determined', 0.7, 'reach', { s: 1 }), p('capitano', 0.65, 'left', 'determined', 0.7, 'reach', { s: 1 })], props: [{ id: 'gear', on: 1, x: 0.3, y: 0, s: 9 }],
        line: t('Io tengo la ruota grande, il Cavaliere la molla e il Capitano il pendolo!', 'Ich halte das große Rad fest, der Ritter die Feder und der Kapitän das Pendel!', '¡Yo sujeto la rueda grande, el Caballero el muelle y el Capitán el péndulo!') },
      { type: 'wide', size: 'ws', angle: 'eye', move: 'static', who: 'rider', expr: 'happy', k: 0.6, why: 'he thanks them', chars: [p('rider', -0.45, 'capitano', 'happy', 0.6), p('capitano', 0.35, 'rider', 'determined', 0.6, 'reach')],
        line: t('Siete fantastici, grazie! Quanto tempo resistete?', 'Ihr seid die Besten, danke! Wie lange schafft ihr das?', '¡Sois los mejores, gracias! ¿Cuánto tiempo aguantáis?'),
        who2: 'capitano', line2: t('Dieci minuti al massimo, quindi sbrigati!', 'Höchstens zehn Minuten, also beeil dich!', '¡Diez minutos como mucho, así que date prisa!') },
      { type: 'medium', size: 'mcu', angle: 'eye', move: 'static', score: 'mystery', who: 'rider', expr: 'determined', k: 0.4, why: 'he asks for the way', chars: [p('rider', -0.2, 'radio', 'determined', 0.4, 'phone')],
        line: t('Ġużè, dove trovo l\'Orologiaio?', 'Ġużè, wo finde ich den Uhrmacher?', 'Ġużè, ¿dónde encuentro al Relojero?') },
      { type: 'wide', size: 'ews', angle: 'high', focus: 'deep', move: 'static', trickle: true, who: 'v_guze', voice: true, expr: 'neutral', why: 'sand runs down into the deep', chars: [p('rider', -0.35, 'down', 'determined', 0.4, 'idle', { s: 0.4 })],
        line: t('In fondo, nel cuore dell\'orologio. Segui la sabbia, scende fin laggiù.', 'Ganz unten, im Herzen der Uhr. Folge einfach dem Sand, der läuft bis dorthin.', 'Abajo del todo, en el corazón del reloj. Sigue la arena, baja hasta allí.'),
        out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'trickle' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'guze', expr: 'happy' },
      { type: 'rule', who: 'guze', expr: 'happy',
        rule: L(
          t('Quando fai qualcosa a te stesso, metti *mi*, *ti* o *si* davanti al verbo: io *mi lavo*.', 'Wenn du etwas mit dir selbst machst, steht *mi*, *ti* oder *si* vor dem Verb: io *mi lavo*.', 'Cuando te haces algo a ti mismo, pones *mi*, *ti* o *si* delante del verbo: io *mi lavo*.'),
          t('Quando fai qualcosa a te stesso, aggiungi *mich*, *dich* o *sich* dopo il verbo: ich *wasche mich*.', 'Wenn du etwas mit dir selbst machst, brauchst du *mich*, *dich* oder *sich*: ich *wasche mich*.', 'Cuando te haces algo a ti mismo, añades *mich*, *dich* o *sich* después del verbo: ich *wasche mich*.'),
          t('Quando fai qualcosa a te stesso, metti *me*, *te* o *se* davanti al verbo: yo *me lavo*.', 'Wenn du etwas mit dir selbst machst, steht *me*, *te* oder *se* vor dem Verb: yo *me lavo*.', 'Cuando te haces algo a ti mismo, pones *me*, *te* o *se* delante del verbo: yo *me lavo*.')),
        ex: [
          t('*Mi lavo* prima di colazione.', 'Ich *wasche mich* vor dem Frühstück.', '*Me lavo* antes de desayunar.'),
          t('Il pendolo *si muove* lentamente.', 'Das Pendel *bewegt sich* langsam.', 'El péndulo *se mueve* despacio.'),
          t('*Ci incontriamo* sotto la campana.', 'Wir *treffen uns* unter der Glocke.', '*Nos encontramos* debajo de la campana.')] },
      { type: 'check', who: 'guze', expr: 'neutral', line: t('Che cosa fai la mattina per prima cosa?', 'Was machst du morgens als Erstes?', '¿Qué es lo primero que haces por la mañana?'),
        options: [
          { ok: true, t: t('*Mi lavo*, e poi faccio colazione.', 'Ich *wasche mich*, und dann frühstücke ich.', '*Me lavo* y luego desayuno.'),
            re: { expr: 'happy', line: t('Giusto! Io invece bevo prima un caffè.', 'Richtig! Ich trinke ja immer zuerst einen Kaffee.', '¡Correcto! Yo primero me tomo un café.') } },
          { t: t('*Si lavano*, e poi fanno colazione.', 'Sie *waschen sich*, und dann frühstücken sie.', '*Se lavan* y luego desayunan.'), re: { expr: 'neutral', line: notYou('mi lavo', 'ich wasche mich', 'me lavo') } },
          { t: L(t('*Si lavo*, e poi faccio colazione.', 'Ich wasche mich, und dann frühstücke ich.', 'Me lavo y luego desayuno.'), t('Mi lavo, e poi faccio colazione.', 'Ich *wasche sich*, und dann frühstücke ich.', 'Me lavo y luego desayuno.'), t('Mi lavo, e poi faccio colazione.', 'Ich wasche mich, und dann frühstücke ich.', '*Se lavo* y luego desayuno.')),
            re: { expr: 'neutral', line: L(
              t('Quasi! Con «io» si dice *mi*: *mi lavo*.', 'Fast! Bei „io“ sagt man *mi*: *mi lavo*.', '¡Casi! Con «io» se dice *mi*: *mi lavo*.'),
              t('Quasi! Con «ich» si dice *mich*: ich *wasche mich*.', 'Fast! Bei „ich“ sagt man *mich*: ich *wasche mich*.', '¡Casi! Con «ich» se dice *mich*: ich *wasche mich*.'),
              t('Quasi! Con «yo» si dice *me*: *me lavo*.', 'Fast! Bei „yo“ sagt man *me*: *me lavo*.', '¡Casi! Con «yo» se dice *me*: *me lavo*.')) } }],
        why: L(
          t('Parli di te, quindi serve *mi*: *mi lavo*.', 'Du sprichst von dir, also brauchst du *mi*: *mi lavo*.', 'Hablas de ti, así que necesitas *mi*: *mi lavo*.'),
          t('Parli di te, quindi serve *mich*: ich *wasche mich*.', 'Du sprichst von dir, also brauchst du *mich*: ich *wasche mich*.', 'Hablas de ti, así que necesitas *mich*: ich *wasche mich*.'),
          t('Parli di te, quindi serve *me*: *me lavo*.', 'Du sprichst von dir, also brauchst du *me*: *me lavo*.', 'Hablas de ti, así que necesitas *me*: *me lavo*.')) }
    ]
  };

  // ================================================================ 73 · the desert inside the hourglass
  E.clessidra = {
    title: t('L\'ora perduta', 'Die verlorene Stunde', 'La hora perdida'),
    set: 'desert', time: 'overcast', tone: 'sad', score: 'grief',
    cast: { v_guze: V_GUZE, v_nonna: voice(t('NONNA', 'NONNA', 'NONNA')), mila: MILA, io: { base: 'rider', name: t('TU, QUELLA SERA', 'DU, AN JENEM ABEND', 'TÚ, AQUELLA NOCHE') } },
    words: ['la clessidra', 'l\'attimo', 'durante', 'la mezz\'ora', 'l\'altro ieri'],
    pics: { 'la clessidra': 'hourglass', 'l\'attimo': '✨', 'durante': '↔️', 'la mezz\'ora': 'watch', 'l\'altro ieri': '📅' },
    shots: [
      // the great moment: a desert under glass, a pillar of sand falls out of the sky, the rider tiny on the dune
      { type: 'wide', size: 'ews', vista: 'dunes', angle: 'low', focus: 'deep', move: 'tiltdown', weather: 'dust', d: 4.2, why: 'a desert inside a glass',
        'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'trickle' },
        ride: { from: -0.6, to: -0.3 }, props: [{ id: 'hourglass', on: 1, x: 0.45, y: 0, s: 8 }] },
      { type: 'wide', size: 'ws', vista: 'dunes', angle: 'low', focus: 'deep', move: 'static', weather: 'dust', ride: 1, who: 'rider', voice: true, expr: 'shocked', why: 'he rides through the sand',
        line: t('Ġużè, sono dentro una clessidra enorme! Mi senti ancora?', 'Ġużè, ich bin in einer riesigen Sanduhr! Hörst du mich noch?', 'Ġużè, ¡estoy dentro de un reloj de arena enorme! ¿Me oyes todavía?'),
        who2: 'v_guze', line2: t('Sì, ma molto piano, campione. Che cosa vedi?', 'Ja, aber nur noch ganz leise, Champion. Was siehst du denn da?', 'Sí, pero muy bajito, campeón. ¿Qué ves?') },
      { type: 'insert', size: 'ecu', detail: 'hand', frame: 'insert', move: 'static', weather: 'dust', prop: 'glove', hand: 'rider', who: 'rider', why: 'grains that glow in his hand',
        line: t('Ogni granello è un\'ora che qualcuno ha perso. E questa qui è la mia!', 'Jedes Sandkorn ist eine Stunde, die jemand verloren hat. Das hier ist meine!', 'Cada grano es una hora que alguien ha perdido. ¡Y esta es la mía!') },
      // the quarrel seen from outside: a small figure with a telephone in the night
      { type: 'wide', size: 'ews', set: 'harbour', time: 'night', angle: 'eye', focus: 'deep', move: 'push', who: 'rider', voice: true, expr: 'sad', why: 'the evening of the quarrel', chars: [p('io', 0.25, 'right', 'angry', 0.6, 'phone', { s: 0.5 }), p('rider', -0.55, 'io', 'sad', 0.4, 'idle', { s: 0.5 })],
        line: t('Vedo la sera in cui ho litigato con Mila. Voleva dirmi ancora qualcosa.', 'Ich sehe den Abend, an dem ich mich mit Mila gestritten habe. Sie wollte noch etwas sagen.', 'Veo la noche en que discutí con Mila. Ella quería decirme algo más.') },
      { type: 'insert', size: 'cu', frame: 'insert', set: 'harbour', time: 'night', move: 'static', score: 'silence', prop: 'phone', who: 'mila', why: 'her last words before the cut',
        line: t('Aspetta, non riattaccare! Ti voglio…', 'Warte, leg noch nicht auf! Ich hab dich …', '¡Espera, no cuelgues! Yo te…') },
      { type: 'close', size: 'mcu', move: 'static', focus: 'shallow', weather: 'dust', who: 'rider', expr: 'sad', k: 0.5, why: 'he regrets it', chars: [p('rider', -0.2, 'radio', 'sad', 0.5)],
        line: t('Poi è caduta la linea, e non le ho mai chiesto scusa.', 'Dann war die Leitung tot, und ich konnte mich nie bei ihr entschuldigen.', 'Luego se cortó la línea, y nunca pude pedirle perdón.') },
      { type: 'wide', size: 'ws', vista: 'dunes', angle: 'high', focus: 'deep', move: 'static', weather: 'dust', score: 'home', ride: { x: -0.1, still: 1 }, who: 'v_nonna', voice: true, expr: 'neutral', why: 'Nonna has an idea',
        line: t('Portala con te, tesoro. Forse ti serve ancora.', 'Nimm die Stunde ruhig mit, mein Schatz. Vielleicht brauchst du sie noch.', 'Llévatela, cariño. Quizás todavía la necesites.'),
        who2: 'rider', line2: t('Hai ragione! Anche l\'Orologiaio sta cercando un\'ora.', 'Stimmt! Der Uhrmacher sucht doch auch eine Stunde.', '¡Es verdad! El Relojero también está buscando una hora.') },
      // the storm swallows the radio, one tiny light stays
      { type: 'wide', size: 'ews', vista: 'storm', time: 'dusk', angle: 'low', focus: 'deep', move: 'static', weather: 'dust', score: 'silence', who: 'rider', voice: true, expr: 'worried', why: 'the radio is dead, one light ahead', chars: [p('rider', -0.45, 'right', 'worried', 0.5, 'idle', { s: 0.4 })],
        line: t('Nonna? Ġużè? La radio non va più. Però laggiù vedo una luce.', 'Nonna? Ġużè? Jetzt ist der Funk ganz weg. Da vorne sehe ich aber ein Licht.', '¿Nonna? ¿Ġużè? La radio ya no funciona. Pero allí veo una luz.'),
        out: { shape: 'lantern', x: 0.5, y: 0.42, s: 0.05, dir: 'still', colour: '#ffc766', kind: 'look', sound: 'no_sound' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'nonna', expr: 'happy' },
      { type: 'rule', who: 'nonna', expr: 'neutral',
        rule: L(
          t('Quando racconti che cosa avevi in mente, usi *volevo*: *Volevo* chiamarti.', 'Wenn du erzählst, was du vorhattest, nimmst du *volevo*: *Volevo* chiamarti.', 'Cuando cuentas lo que tenías en mente, usas *volevo*: *Volevo* chiamarti.'),
          t('Quando racconti che cosa avevi in mente, usi *wollte* e l\'infinito alla fine: Ich *wollte* dich *anrufen*.', 'Wenn du erzählst, was du vorhattest, nimmst du *wollte*, und das andere Verb steht am Ende: Ich *wollte* dich *anrufen*.', 'Cuando cuentas lo que tenías en mente, usas *wollte* y el infinitivo al final: Ich *wollte* dich *anrufen*.'),
          t('Quando racconti che cosa avevi in mente, usi *quería*: *Quería* llamarte.', 'Wenn du erzählst, was du vorhattest, nimmst du *quería*: *Quería* llamarte.', 'Cuando cuentas lo que tenías en mente, usas *quería*: *Quería* llamarte.')),
        ex: [
          t('L\'altro ieri *volevo* scriverti.', 'Vorgestern *wollte* ich dir *schreiben*.', 'Anteayer *quería* escribirte.'),
          t('*Volevamo* aspettare mezz\'ora.', 'Wir *wollten* eine halbe Stunde *warten*.', '*Queríamos* esperar media hora.'),
          L(t('Durante la cena nessuno *voleva* parlare.', 'Beim Abendessen wollte niemand reden.', 'Durante la cena nadie *quería* hablar.'), t('Ieri nessuno voleva parlare con me.', 'Gestern *wollte* niemand mit mir *reden*.', 'Durante la cena nadie *quería* hablar.'), t('Durante la cena nessuno *voleva* parlare.', 'Beim Abendessen wollte niemand reden.', 'Durante la cena nadie *quería* hablar.'))] },
      { type: 'check', who: 'nonna', expr: 'neutral', line: t('Perché ieri mi hai chiamato?', 'Warum hast du mich gestern angerufen?', '¿Por qué me llamaste ayer?'),
        options: [
          { ok: true, t: t('*Volevo* chiederti scusa.', 'Ich *wollte* mich *entschuldigen*.', '*Quería* pedirte perdón.'),
            re: { expr: 'happy', line: t('Giusto! Non ti preoccupare, non sono più arrabbiata.', 'Richtig! Mach dir keine Sorgen, ich bin nicht mehr böse.', '¡Correcto! No te preocupes, ya no estoy enfadada.') } },
          { t: t('*Volevano* chiederti scusa.', 'Sie *wollten* sich *entschuldigen*.', '*Querían* pedirte perdón.'), re: { expr: 'neutral', line: notYou('volevo', 'ich wollte', 'quería') } },
          { t: L(t('*Voglio* chiederti scusa.', 'Ich will mich entschuldigen.', '*Quiero* pedirte perdón.'), t('Volevo chiederti scusa.', 'Ich *wollten* mich *entschuldigen*.', '*Quiero* pedirte perdón.'), t('*Voglio* chiederti scusa.', 'Ich will mich entschuldigen.', '*Quiero* pedirte perdón.')), re: { expr: 'neutral', line: L(notNow('volevo', 'ich wollte', 'quería').L.it, t('Quasi! Con «ich» dici *wollte*, non «wollten».', 'Fast! Bei „ich“ sagst du *wollte*, nicht „wollten“.', '¡Casi! Con «ich» dices *wollte*, no «wollten».'), notNow('volevo', 'ich wollte', 'quería').L.es) } }],
        why: L(
          t('Parli di te e di ieri: *volevo*.', 'Du sprichst von dir und von gestern: *volevo*.', 'Hablas de ti y de ayer: *volevo*.'),
          t('Parli di te e di ieri: ich *wollte*.', 'Du sprichst von dir und von gestern: ich *wollte*.', 'Hablas de ti y de ayer: ich *wollte*.'),
          t('Parli di te e di ieri: *quería*.', 'Du sprichst von dir und von gestern: *quería*.', 'Hablas de ti y de ayer: *quería*.')) }
    ]
  };

  // ================================================================ 74 · a boy with a lantern waits in the snow
  E.ora_zero = {
    title: t('Il bambino con la lanterna', 'Der Junge mit der Laterne', 'El niño de la linterna'),
    set: 'cielo', time: 'overcast', tone: 'eerie', weather: 'snow', score: 'silence',
    cast: { gan: gan(t('IL BAMBINO', 'DER JUNGE', 'EL NIÑO')) },
    words: ['la mezzanotte', 'il fantasma', 'l\'attimo', 'per sempre', 'nel frattempo'],
    pics: { 'la mezzanotte': '🕛', 'il fantasma': '👻', 'l\'attimo': '✨', 'per sempre': '♾️', 'nel frattempo': '⏳' },
    shots: [
      // the great moment: nothing but white, one lantern, one child, the rider a dot
      { type: 'wide', size: 'ews', vista: 'clock', mono: 'grey', angle: 'eye', focus: 'deep', move: 'static', d: 4.4, why: 'white, one lantern, one child',
        'in': { shape: 'lantern', x: 0.5, y: 0.42, s: 0.05, dir: 'still', colour: '#ffc766', kind: 'look', sound: 'no_sound' },
        chars: [p('rider', -0.7, 'right', 'worried', 0.5, 'idle', { s: 0.7, enter: 'left' }), p('gan', 0.12, 'right', 'sad', 0.4, 'idle', { s: 0.7 })], props: [{ id: 'lantern', x: 0.02, y: 0, s: 0.6, on: 1 }] },
      { type: 'wide', size: 'ws', angle: 'eye', focus: 'soft', move: 'static', who: 'rider', expr: 'worried', k: 0.4, why: 'a child alone in the cold', chars: [p('rider', -0.45, 'gan', 'worried', 0.4), p('gan', 0.3, 'right', 'sad', 0.4)], props: [{ id: 'lantern', x: 0.1, s: 0.6, on: 1 }],
        line: t('Ciao! Non hai freddo qui fuori, tutto solo?', 'Hallo! Ist dir nicht kalt hier draußen, so ganz allein?', '¡Hola! ¿No tienes frío aquí fuera, tan solo?'),
        who2: 'gan', line2: t('Sì, ma non posso andare via. Aspetto la nave con mia mamma.', 'Doch, aber ich kann hier nicht weg. Ich warte auf das Schiff mit meiner Mama.', 'Sí, pero no puedo irme. Espero el barco de mi mamá.') },
      { type: 'medium', size: 'ms', angle: 'eye', move: 'static', score: 'home', who: 'rider', expr: 'happy', k: 0.3, why: 'he sits down with him', chars: [p('rider', -0.4, 'gan', 'happy', 0.3), p('gan', 0.38, 'rider', 'shocked', 0.3)],
        line: t('Come ti chiami?', 'Wie heißt du denn?', '¿Cómo te llamas?'),
        who2: 'gan', line2: t('Ġan. È tantissimo tempo che nessuno me lo chiede.', 'Ġan. Das hat mich schon ganz lange niemand mehr gefragt.', 'Ġan. Hace muchísimo tiempo que nadie me lo pregunta.') },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', expr: 'shocked', k: 0.4, why: 'he knows who this is', chars: [p('rider', -0.2, 'right', 'shocked', 0.4)],
        line: t('Allora sei l\'Orologiaio da bambino! Tua madre è tornata a prenderti, alle due.', 'Dann bist du ja der Uhrmacher als Kind! Deine Mutter ist um zwei zurückgekommen, um dich zu holen.', '¡Entonces eres el Relojero de niño! Tu madre volvió a buscarte, a las dos.') },
      { hour: 1, type: 'wide', size: 'ews', angle: 'low', focus: 'deep', move: 'pull', score: 'grief', who: 'gan', voice: true, expr: 'sad', why: 'a big clock that stays at one', colossus: 'clock_lit', chars: [p('rider', -0.5, 'gan', 'sad', 0.4, 'idle', { s: 0.4 }), p('gan', -0.3, 'right', 'sad', 0.4, 'idle', { s: 0.4 })],
        line: t('Davvero? Ma qui è sempre l\'una, non arrivano mai le due.', 'Wirklich? Hier ist es aber immer ein Uhr, es wird einfach nie zwei.', '¿De verdad? Pero aquí siempre es la una, nunca llegan las dos.') },
      { type: 'two', size: 'cowboy', angle: 'eye', move: 'static', who: 'rider', expr: 'determined', k: 0.5, why: 'a promise', chars: [p('rider', -0.4, 'gan', 'determined', 0.5, 'reach'), p('gan', 0.4, 'rider', 'happy', 0.4)],
        line: t('Allora faccio ripartire l\'orologio, così arrivano le due.', 'Dann bringe ich die Uhr wieder zum Laufen, damit es endlich zwei wird.', 'Entonces pongo en marcha el reloj, para que por fin sean las dos.'),
        who2: 'gan', line2: t('Grazie! Segui la mia luce, il cuore dell\'orologio è lì dietro.', 'Danke! Folge einfach meinem Licht, das Herz der Uhr ist gleich da hinten.', '¡Gracias! Sigue mi luz, el corazón del reloj está ahí detrás.') },
      { vista: 'clock', type: 'wide', size: 'ews', angle: 'low', focus: 'deep', move: 'pan', d: 4.2, score: 'time', why: 'he rides on into the white, tiny in the middle', mono: 'grey', sil: 0.85, ride: { from: -0.5, to: 0 }, out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, sound: 'deep_beat' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'nonna', expr: 'happy' },
      { type: 'rule', who: 'nonna', expr: 'happy',
        rule: L(
          t('Quando speri qualcosa, dopo *spero che* il verbo cambia: Spero che lei *sia* a casa.', 'Wenn du etwas hoffst, ändert sich das Verb nach *spero che*: Spero che lei *sia* a casa.', 'Cuando esperas algo, después de *spero che* el verbo cambia: Spero che lei *sia* a casa.'),
          t('Con *helfen* e *danken* usi *mir* e *dir*, non «mich» e «dich»: Ich *helfe dir*.', 'Wenn du jemandem hilfst oder dankst, sagst du *mir* und *dir*, nicht „mich“ und „dich“: Ich *helfe dir*.', 'Con *helfen* y *danken* usas *mir* y *dir*, no «mich» y «dich»: Ich *helfe dir*.'),
          t('Quando speri qualcosa, dopo *espero que* il verbo cambia: Espero que ella *esté* en casa.', 'Wenn du etwas hoffst, ändert sich das Verb nach *espero que*: Espero que ella *esté* en casa.', 'Cuando deseas algo, después de *espero que* el verbo cambia: Espero que ella *esté* en casa.')),
        ex: [
          L(t('Spero che tu *stia* bene.', 'Ich hoffe, dass es dir gut geht.', 'Espero que estés bien.'), t('Mi aiuti a cucinare?', '*Hilfst* du *mir* beim Kochen?', 'Te ayudo con mucho gusto.'), t('Spero che tu stia bene.', 'Ich hoffe, dass es dir gut geht.', 'Espero que *estés* bien.')),
          L(t('Spero che lei *arrivi* prima di mezzanotte.', 'Ich hoffe, dass sie vor Mitternacht kommt.', 'Espero que ella llegue antes de medianoche.'), t('Ti ringrazio per il tuo aiuto.', 'Ich *danke dir* für deine Hilfe.', 'Te doy las gracias por tu ayuda.'), t('Spero che lei arrivi prima di mezzanotte.', 'Ich hoffe, dass sie vor Mitternacht kommt.', 'Espero que ella *llegue* antes de medianoche.')),
          L(t('Spero che voi *restiate* per sempre.', 'Ich hoffe, dass ihr für immer bleibt.', 'Espero que os quedéis para siempre.'), t('Questa bicicletta è mia.', 'Dieses Fahrrad *gehört mir*.', 'Esta bicicleta es mía.'), t('Spero che voi restiate per sempre.', 'Ich hoffe, dass ihr für immer bleibt.', 'Espero que os *quedéis* para siempre.'))] },
      { type: 'check', who: 'nonna', expr: 'neutral',
        line: L(t('Tuo fratello è già a casa?', 'Ist dein Bruder schon zu Hause?', '¿Tu hermano ya está en casa?'), t('Mi puoi aiutare un attimo?', 'Kannst du mir kurz helfen?', '¿Me puedes ayudar un momento?'), t('Tuo fratello è già a casa?', 'Ist dein Bruder schon zu Hause?', '¿Tu hermano ya está en casa?')),
        options: [
          { ok: true, t: L(t('Spero che *sia* già a casa.', 'Ich hoffe, dass er schon zu Hause ist.', 'Espero que ya esté en casa.'), t('Certo, ti aiuto volentieri.', 'Klar, ich *helfe dir* gern.', 'Claro, te ayudo con mucho gusto.'), t('Spero che sia già a casa.', 'Ich hoffe, dass er schon zu Hause ist.', 'Espero que ya *esté* en casa.')),
            re: { expr: 'happy', line: L(t('Giusto! Allora chiamalo e chiediglielo.', 'Richtig! Dann ruf ihn doch an und frag ihn.', '¡Correcto! Pues llámalo y pregúntale.'), t('Giusto! Sei molto gentile, tesoro.', 'Richtig! Das ist lieb von dir, mein Schatz.', '¡Correcto! Eres muy amable, cariño.'), t('Giusto! Allora chiamalo e chiediglielo.', 'Richtig! Dann ruf ihn doch an und frag ihn.', '¡Correcto! Pues llámalo y pregúntale.')) } },
          { t: L(t('Spero che *siano* già a casa.', 'Ich hoffe, dass sie schon zu Hause sind.', 'Espero que ya estén en casa.'), t('Certo, lo aiuto volentieri.', 'Klar, ich *helfe ihm* gern.', 'Claro, lo ayudo con mucho gusto.'), t('Spero che siano già a casa.', 'Ich hoffe, dass sie schon zu Hause sind.', 'Espero que ya *estén* en casa.')),
            re: { expr: 'neutral', line: L(
              t('Così parli di più persone. Tuo fratello è uno solo: *sia*.', 'So sprichst du von mehreren Leuten. Dein Bruder ist nur einer: *sia*.', 'Así hablas de varias personas. Tu hermano es solo uno: *sia*.'),
              t('Così aiuti un\'altra persona. Se vuoi aiutare me, dici: ich *helfe dir*.', 'So hilfst du jemand anderem. Wenn du mir helfen willst, sagst du: ich *helfe dir*.', 'Así ayudas a otra persona. Si quieres ayudarme a mí, dices: ich *helfe dir*.'),
              t('Così parli di più persone. Tuo fratello è uno solo: *esté*.', 'So sprichst du von mehreren Leuten. Dein Bruder ist nur einer: *esté*.', 'Así hablas de varias personas. Tu hermano es solo uno: *esté*.')) } },
          { t: L(t('Spero che *è* già a casa.', 'Ich hoffe, dass er schon zu Hause ist.', 'Espero que ya esté en casa.'), t('Certo, ti aiuto volentieri.', 'Klar, ich *helfe dich* gern.', 'Claro, te ayudo con mucho gusto.'), t('Spero che sia già a casa.', 'Ich hoffe, dass er schon zu Hause ist.', 'Espero que ya *está* en casa.')),
            re: { expr: 'neutral', line: L(
              t('Quasi! Dopo «spero che» non si dice «è», ma *sia*.', 'Fast! Nach „spero che“ sagt man nicht „è“, sondern *sia*.', '¡Casi! Después de «spero che» no se dice «è», sino *sia*.'),
              t('Quasi! Con «helfen» si dice *dir*, non «dich».', 'Fast! Bei „helfen“ sagt man *dir*, nicht „dich“.', '¡Casi! Con «helfen» se dice *dir*, no «dich».'),
              t('Quasi! Dopo «espero que» non si dice «está», ma *esté*.', 'Fast! Nach „espero que“ sagt man nicht „está“, sondern *esté*.', '¡Casi! Después de «espero que» no se dice «está», sino *esté*.')) } }],
        why: L(
          t('Dopo *spero che* il verbo cambia: lui è, ma spero che *sia*.', 'Nach *spero che* ändert sich das Verb: lui è, aber spero che *sia*.', 'Después de *spero che* el verbo cambia: lui è, pero spero che *sia*.'),
          t('Aiuti me e parli con me, quindi dici *dir*: ich *helfe dir*.', 'Du hilfst mir und sprichst mit mir, also sagst du *dir*: ich *helfe dir*.', 'Me ayudas a mí y hablas conmigo, así que dices *dir*: ich *helfe dir*.'),
          t('Dopo *espero que* il verbo cambia: él está, ma espero que *esté*.', 'Nach *espero que* ändert sich das Verb: él está, aber espero que *esté*.', 'Después de *espero que* el verbo cambia: él está, pero espero que *esté*.')) }
    ]
  };

  // ================================================================ 75 · the heart of the clock (the boss scene follows)
  E.cuore_tempo = {
    title: t('Un piatto per te', 'Ein Teller für dich', 'Un plato para ti'),
    set: 'orologio', time: 'night', tone: 'triumph', score: 'silence',
    cast: { ganN: gan(t('Ġan', 'Ġan', 'Ġan')) },
    words: ['il quadrante', 'il diavolo', 'la macchina del tempo', 'eterno', 'ricominciare'],
    pics: { 'il quadrante': 'clock', 'il diavolo': '😈', 'la macchina del tempo': '⏰', 'eterno': '♾️', 'ricominciare': '🔄' },
    shots: [
      // a dial as big as a stadium, two tiny people in front of it
      { type: 'wide', size: 'ews', vista: 'clock', angle: 'low', focus: 'deep', move: 'push', weather: 'ash', d: 3.8, hit: 'heartbeat', why: 'two tiny people before the clock',
        'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'deep_beat' },
        chars: [p('rider', -0.65, 'orologiaio', 'determined', 0.5, 'idle', { s: 0.8 }), p('orologiaio', 0.2, 'left', 'tired', 0.5, 'idle', { s: 0.8 })] },
      { type: 'wide', size: 'ws', angle: 'low', move: 'static', weather: 'ash', who: 'orologiaio', expr: 'angry', k: 0.5, why: 'he defends his clock', chars: [p('rider', -0.5, 'orologiaio', 'determined', 0.4), p('orologiaio', 0.35, 'rider', 'angry', 0.5, 'point')], props: [{ id: 'gear', on: 1, x: 0.8, y: 0.3, s: 2 }],
        line: t('Vattene! Se l\'orologio riparte, perdo mia madre per sempre.', 'Geh weg! Wenn die Uhr wieder läuft, verliere ich meine Mutter für immer.', '¡Vete! Si el reloj vuelve a andar, pierdo a mi madre para siempre.') },
      { type: 'close', size: 'cu', move: 'static', cue: 'silence', who: 'rider', expr: 'love', k: 0.3, why: 'he calls him by his name', chars: [p('rider', -0.25, 'right', 'love', 0.3)],
        line: t('Ġan, ascoltami un attimo.', 'Ġan, hör mir bitte kurz zu.', 'Ġan, escúchame un momento.') },
      { type: 'medium', size: 'cowboy', angle: 'eye', move: 'static', who: 'orologiaio', expr: 'shocked', k: 0.5, why: 'nobody knows his name', chars: [p('rider', -0.45, 'orologiaio', 'neutral', 0.3), p('orologiaio', 0.35, 'rider', 'shocked', 0.5)],
        line: t('Come fai a sapere il mio nome?', 'Woher kennst du denn meinen Namen?', '¿Cómo sabes mi nombre?'),
        who2: 'rider', line2: t('Me l\'ha detto il bambino con la lanterna. Sta ancora aspettando sua madre.', 'Von dem Jungen mit der Laterne. Er wartet immer noch auf seine Mutter.', 'Me lo ha dicho el niño de la linterna. Todavía espera a su madre.') },
      // the great moment: a small golden light goes from hand to hand in front of the black clock
      { type: 'wide', size: 'ws', angle: 'eye', focus: 'deep', move: 'push', weather: 'ash', score: 'home', who: 'rider', voice: true, expr: 'happy', why: 'he gives his hour away', chars: [p('rider', -0.15, 'orologiaio', 'happy', 0.4, 'reach', { s: 1 }), p('orologiaio', 0.15, 'rider', 'shocked', 0.4, 'reach', { s: 1 })], props: [{ id: '🟡', x: 0, y: 0.25, s: 0.3, on: 1 }],
        line: t('Ti regalo la mia ora. Così vedi anche tu che lei è tornata alle due.', 'Ich schenke dir meine Stunde. Dann siehst du selbst, dass sie um zwei zurückgekommen ist.', 'Te regalo mi hora. Así verás tú mismo que ella volvió a las dos.') },
      { type: 'medium', size: 'ms', angle: 'low', move: 'static', score: 'dread', shake: 0.4, sfx: 'windup', weather: 'ash', who: 'orologiaio', expr: 'scared', k: 0.6, why: 'the clock obeys nobody', chars: [p('orologiaio', 0.15, 'left', 'scared', 0.6)], props: [],
        line: t('Non funziona! Questo orologio del diavolo non mi ascolta più, si ferma sempre all\'una.', 'Das geht nicht! Diese Teufelsuhr hört nicht mehr auf mich, sie bleibt immer bei eins stehen.', '¡No funciona! Este reloj del diablo ya no me obedece, siempre se para en la una.') },
      { type: 'wide', size: 'ws', angle: 'ground', focus: 'deep', move: 'static', score: 'silence', who: 'rider', expr: 'determined', k: 0.8, why: 'him against the clock', chars: [p('rider', -0.4, 'right', 'determined', 0.8, 'fist')], props: [{ id: 'bike', x: 0, s: 0.9 }],
        line: t('Allora ci penso io! E poi vai da tua madre, il tuo piatto è ancora caldo.', 'Dann kümmere ich mich darum! Danach gehst du zu deiner Mutter, dein Teller ist noch warm.', '¡Entonces me encargo yo! Y después vas con tu madre, tu plato todavía está caliente.') },
      { type: 'medium', size: 'mcu', angle: 'eye', move: 'static', cue: 'silence', score: 'silence', why: 'the boy inside answers', set: 'nero', chars: [{ id: 'ganN', x: 0.12, look: 'left', expr: 'shocked', k: 0.3, pose: 'hold' }], who: 'ganN',
        line: t('Un piatto? Per me?', 'Ein Teller? Für mich?', '¿Un plato? ¿Para mí?') },
      { type: 'reaction', size: 'cu', who: 'ganN', from: 'shocked', expr: 'cry', k: 0.4, hold: 2.6, fx: false, move: 'static', set: 'nero', why: 'one tear, one eye', chars: [{ id: 'ganN', x: 0.2, look: 'left', expr: 'cry', k: 0.4, pose: 'idle' }],
        out: { pin: { who: 'ganN', x: -56, y: 3, r: 9.5 }, shape: 'eye', x: 0.5, y: 0.5, s: 0.4, dir: 'still', colour: '#c9973f', kind: 'match', sound: 'all_clocks' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'nonna', expr: 'happy' },
      { type: 'rule', who: 'nonna', expr: 'happy',
        rule: L(
          t('Quando inviti qualcuno, chiedi con *vorresti*: *Vorresti* mangiare con noi?', 'Wenn du jemanden einlädst, fragst du mit *vorresti*: *Vorresti* mangiare con noi?', 'Cuando invitas a alguien, preguntas con *vorresti*: *Vorresti* mangiare con noi?'),
          t('Quando inviti qualcuno, chiedi con *möchtest du*: *Möchtest* du mit uns *essen*?', 'Wenn du jemanden einlädst, fragst du mit *möchtest du*: *Möchtest* du mit uns *essen*?', 'Cuando invitas a alguien, preguntas con *möchtest du*: *Möchtest* du mit uns *essen*?'),
          t('Quando inviti qualcuno, chiedi con *te gustaría*: ¿*Te gustaría* comer con nosotros?', 'Wenn du jemanden einlädst, fragst du mit *te gustaría*: ¿*Te gustaría* comer con nosotros?', 'Cuando invitas a alguien, preguntas con *te gustaría*: ¿*Te gustaría* comer con nosotros?')),
        ex: [
          t('*Vorresti* viaggiare con una macchina del tempo?', '*Möchtest* du mal mit einer Zeitmaschine *reisen*?', '¿*Te gustaría* viajar en una máquina del tiempo?'),
          t('*Vorrei* ricominciare da capo.', 'Ich *möchte* noch einmal von vorn *anfangen*.', '*Me gustaría* volver a empezar.'),
          t('*Vorremmo* invitarti a cena.', 'Wir *möchten* dich zum Essen *einladen*.', '*Nos gustaría* invitarte a cenar.')] },
      { type: 'check', who: 'nonna', expr: 'neutral', line: t('Vorresti mangiare con noi stasera?', 'Möchtest du heute Abend mit uns essen?', '¿Te gustaría cenar con nosotros esta noche?'),
        options: [
          { ok: true, t: t('Sì, *vorrei restare*, grazie.', 'Ja, ich *möchte* gern *bleiben*, danke.', 'Sí, *me gustaría quedarme*, gracias.'),
            re: { expr: 'happy', line: t('Giusto! Allora metto un piatto in più.', 'Richtig! Dann stelle ich noch einen Teller auf den Tisch.', '¡Correcto! Entonces pongo un plato más.') } },
          { t: t('Sì, *vorrebbero restare*, grazie.', 'Ja, sie *möchten* gern *bleiben*, danke.', 'Sí, *les gustaría quedarse*, gracias.'), re: { expr: 'neutral', line: notYou('vorrei restare', 'ich möchte bleiben', 'me gustaría quedarme') } },
          { t: L(t('Sì, *vorrei resto*, grazie.', 'Ja, ich möchte gern bleiben, danke.', 'Sí, *me gustaría me quedo*, gracias.'), t('Sì, vorrei restare, grazie.', 'Ja, ich *möchte* gern *bleibe*, danke.', 'Sí, *me gustaría me quedo*, gracias.'), t('Sì, *vorrei resto*, grazie.', 'Ja, ich möchte gern bleiben, danke.', 'Sí, *me gustaría me quedo*, gracias.')),
            re: { expr: 'neutral', line: L(
              t('Quasi! Dopo «vorrei» il secondo verbo resta all\'infinito: *restare*.', 'Fast! Nach „vorrei“ steht das zweite Verb in der Grundform: *restare*.', '¡Casi! Después de «vorrei» el segundo verbo va en infinitivo: *restare*.'),
              t('Quasi! Dopo «möchte» il secondo verbo resta all\'infinito: *bleiben*.', 'Fast! Nach „möchte“ steht das zweite Verb in der Grundform: *bleiben*.', '¡Casi! Después de «möchte» el segundo verbo va en infinitivo: *bleiben*.'),
              t('Quasi! Dopo «me gustaría» il secondo verbo resta all\'infinito: *quedarme*.', 'Fast! Nach „me gustaría“ steht das zweite Verb in der Grundform: *quedarme*.', '¡Casi! Después de «me gustaría» el segundo verbo va en infinitivo: *quedarme*.')) } }],
        why: L(
          t('Rispondi per te: *vorrei restare*.', 'Du antwortest für dich selbst: *vorrei restare*.', 'Respondes por ti: *vorrei restare*.'),
          t('Rispondi per te: ich *möchte bleiben*.', 'Du antwortest für dich selbst: ich *möchte bleiben*.', 'Respondes por ti: ich *möchte bleiben*.'),
          t('Rispondi per te: *me gustaría quedarme*.', 'Du antwortest für dich selbst: *me gustaría quedarme*.', 'Respondes por ti: *me gustaría quedarme*.')) }
    ]
  };

})();
