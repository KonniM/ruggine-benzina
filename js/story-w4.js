/* story-w4.js — RB.storyEpisodes, world 4 "Malta nel Tempo", levels 61–68 (sant_elmo_1565 … serra_robot).
   Format: w4/story-room/STAGE.md · content: BIBLE.md · joins: LINKS.md · camera: SHOTS.md · faces: FACES.md
   it / de / es are written separately. T(…) = the same thing in three languages, LEARN(…) = differs with the language being learned. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : global, RB = root.RB = root.RB || {};
  var E = RB.storyEpisodes = RB.storyEpisodes || {};
  function T(it, de, es) { return { it: it, de: de, es: es }; }
  function LEARN(it, de, es) { return { L: { it: it, de: de, es: es } }; }
  var t = T, L = LEARN;
  // reactions of the check (it, de, es = the right form in the language that is learned): wrong person, wrong time
  function fix(i, d, s) { return function (it, de, es) { var o = function (f) { return t(i + '*' + f + '*.', d + '*' + f + '*.', s + '*' + f + '*.'); }; return L(o(it), o(de), o(es)); }; }
  var notYou = fix('Così parli di altre persone. Se parli di te, dici: ', 'So sprichst du von anderen. Wenn du dich selbst meinst, sagst du: ', 'Así hablas de otras personas. Si hablas de ti, dices: ');
  var notNow = fix('Così parli di adesso. Qui si parla del passato, quindi dici: ', 'So sprichst du von jetzt. Hier geht es aber um früher, also sagst du: ', 'Así hablas de ahora. Aquí se habla del pasado, así que dices: ');
  var notPast = fix('Così parli del passato. Qui si parla del futuro, quindi dici: ', 'So sprichst du von früher. Hier geht es aber um die Zukunft, also sagst du: ', 'Así hablas del pasado. Aquí se habla del futuro, así que dices: ');
  function p(id, x, look, expr, k, pose, more) { var o = { id: id, x: x, look: look, expr: expr, k: k, pose: pose || 'idle' }, q; for (q in more || {}) o[q] = more[q]; return o; }

  // people of the toy siege (red is only for the toys) and of the year 3000
  var SOLDATO = { base: 'cavaliere_vecchio', name: T('IL SOLDATINO', 'DER BLECHSOLDAT', 'EL SOLDADITO'), col: '#ff9a8a', skin: '#d8b08a', hair: '#3a2a20', hairStyle: 'short', beard: 'moustache', hat: 'cap', outfit: 'uniform', top: '#b8322a', bottom: '#e6dcc4', accent: '#d9a441', build: 0.9, tall: 0.92, age: 0.2, metal: 1 };
  var SERGENTE = { base: 'cavaliere_vecchio', name: T('IL SERGENTE DI LATTA', 'DER BLECH-FELDWEBEL', 'EL SARGENTO DE HOJALATA'), col: '#ffb27a', skin: '#c9a27c', hair: '#5a4a3a', hairStyle: 'short', beard: 'full', hat: 'captain', outfit: 'uniform', top: '#8f1f1a', bottom: '#e6dcc4', accent: '#d9a441', build: 1.25, tall: 1.05, age: 0.55, metal: 1 };
  var GAN_LATTA = { base: 'ragazzo', name: T('IL BAMBINO DI LATTA', 'DER BLECHJUNGE', 'EL NIÑO DE HOJALATA'), tall: 0.65, age: 0, hat: 'cap', outfit: 'shirt', top: '#8a7a5a', metal: 1 };
  var MADRE = { base: 'nonna', name: T('LA DONNA DI BIRGU', 'DIE FRAU VON BIRGU', 'LA MUJER DE BIRGU'), hat: 'headscarf', age: 0.45, top: '#7b3b2a' };
  var FRANCESCO = { base: 'professore', name: T('FRANCESCO', 'FRANCESCO', 'FRANCESCO'), hair: '#2a211d', hairStyle: 'curly', glasses: 'round', outfit: 'coat', top: '#7a5534' };
  var RADIO_GUZE = { base: 'radio', name: T('ĠUŻÈ, VIA RADIO', 'ĠUŻÈ, ÜBER FUNK', 'ĠUŻÈ, POR RADIO'), col: '#7df9ff' };

  // ================================================================ 61 · through the city gate into the year 1565
  E.sant_elmo_1565 = {
    title: t('Soldati di latta', 'Soldaten aus Blech', 'Soldados de hojalata'),
    set: 'assedio', time: 'dusk', tone: 'eerie', weather: 'embers', score: 'mystery',
    cast: { soldato: SOLDATO, s2: SOLDATO, s3: SOLDATO, s4: SOLDATO, s5: SOLDATO, radio: RADIO_GUZE },
    words: ['la campana', 'all\'improvviso', 'ricominciare', 'il giocattolo', 'la molla'],
    pics: { 'la campana': 'bell', 'all\'improvviso': '⚡', 'ricominciare': '🔁', 'il giocattolo': 'key', 'la molla': 'spring' },
    shots: [
      // the siege field at sunset, walls to the horizon, the rider comes out of the gate, as small as a finger nail
      { type: 'wide', size: 'ews', angle: 'high', focus: 'deep', move: 'drone', d: 4, storm: 0.3, why: 'huge siege field, tiny rider',
        
        props: [{ id: 'bike', x: -0.8, s: 0.35, go: { x: -0.35 }, rider: true }] },
      // he rides along the burning walls, smoke over the sun
      { type: 'wide', size: 'ws', angle: 'low', move: 'static', voice: true, who: 'rider', expr: 'worried', k: 0.5, why: 'along the burning walls', props: [{ id: 'bike', x: -0.45, s: 0.8, go: { x: 0.1 }, rider: true }],
        line: t('Ma dove sono finito? Volevo solo passare dalla porta della città!', 'Wo bin ich denn hier gelandet? Ich wollte doch nur durch das Stadttor fahren!', '¿Pero dónde estoy? ¡Si solo quería pasar por la puerta de la ciudad!') },
      // the sea like glass, a ship stands still in it, a gull hangs in the air; the rider small on the quay
      { voice: true, type: 'wide', size: 'ews', set: 'mare', time: 'dusk', angle: 'eye', focus: 'deep', move: 'static', frozen: true, awake: ['rider'], who: 'radio', expr: 'neutral', score: 'silence', why: 'the ship stands still in the sea',
        chars: [], props: [{ id: 'ferry', x: 0.35, y: 0.27, s: 1.6, on: 1 }, { id: 'gull', x: 0.1, y: 0.6 }],
        line: t('Campione, tutti gli orologi si sono fermati, e anche la nave di tua sorella!', 'Champion, alle Uhren sind stehen geblieben, und das Schiff von deiner Schwester auch!', '¡Campeón, todos los relojes se han parado, y el barco de tu hermana también!'),
        who2: 'rider', line2: t('Oh no, allora Mila non può arrivare!', 'Oh nein, dann kann Mila ja gar nicht kommen!', '¡Oh, no! ¡Entonces Mila no puede venir!') },
      // the great moment: a whole row of tin soldiers as black shapes in front of the low sun
      { type: 'wide', size: 'ews', angle: 'low', focus: 'deep', move: 'push', who: 'soldato', expr: 'angry', k: 0.4, hit: 'warhorn', why: 'a wall of tin soldiers',
        chars: [p('rider', -0.75, 'soldato', 'worried', 0.6, 'idle', { s: 0.55 }), p('soldato', 0.1, 'rider', 'angry', 0.4, 'point', { s: 0.75 }), p('s2', 0.32, 'rider', 'neutral', 0.4, 'idle', { s: 0.68 }), p('s3', 0.52, 'rider', 'neutral', 0.4, 'idle', { s: 0.62 }), p('s4', 0.7, 'rider', 'neutral', 0.4, 'idle', { s: 0.56 }), p('s5', 0.86, 'rider', 'neutral', 0.4, 'idle', { s: 0.5 })],
        line: t('Alt! Chi sei, e che razza di cavallo è quello?', 'Halt! Wer bist du, und was ist das für ein komisches Pferd?', '¡Alto! ¿Quién eres y qué caballo tan raro es ese?') },
      // the two of them, the bike between them, behind them the fires
      { type: 'two', size: 'cowboy', angle: 'eye', move: 'static', who: 'rider', expr: 'confused', k: 0.5, why: 'two times meet',
        chars: [p('rider', -0.44, 'soldato', 'confused', 0.5), p('soldato', 0.44, 'rider', 'proud', 0.5)],
        line: t('È una bicicletta! Ma tu perché porti un\'uniforme così vecchia?', 'Das ist ein Fahrrad! Sag mal, warum trägst du so eine alte Uniform?', '¡Es una bicicleta! Oye, ¿y tú por qué llevas un uniforme tan viejo?'),
        who2: 'soldato', line2: t('Vecchia? Ma se è nuovissima! Siamo nel 1565.', 'Alt? Die ist doch ganz neu! Wir haben das Jahr 1565.', '¿Viejo? ¡Si está nuevo! Estamos en el año 1565.') },
      { type: 'close', size: 'cu', move: 'push', who: 'rider', expr: 'shocked', k: 0.6, chars: [p('rider', -0.2, 'right', 'shocked', 0.6)], why: 'he understands',
        line: t('Allora sono nel passato! Sai per caso chi ha fermato i nostri orologi?', 'Dann bin ich ja in der Vergangenheit! Weißt du vielleicht, wer unsere Uhren angehalten hat?', '¡Entonces estoy en el pasado! ¿Sabes por casualidad quién ha parado nuestros relojes?') },
      // the plain, and far away on the horizon the lights of a camp; the soldier points there
      { type: 'wide', size: 'ews', angle: 'high', focus: 'deep', move: 'static', who: 'soldato', expr: 'neutral', set: 'desert', time: 'dusk', weather: 'dust', why: 'the way to the camp',
        chars: [p('rider', -0.7, 'right', 'determined', 0.5, 'idle', { s: 0.4 }), p('soldato', -0.52, 'right', 'neutral', 0.4, 'point', { s: 0.4 })], props: [{ id: '⛺', x: 0.62, y: 0.3, s: 0.8, on: 1 }, { id: '⛺', x: 0.74, y: 0.31, s: 0.7, on: 1 }, { id: '⛺', x: 0.85, y: 0.3, s: 0.8, on: 1 }],
        line: t('È stato sicuramente l\'Orologiaio. Chiedi al nostro accampamento a Marsa, lì lo conoscono tutti.', 'Das war bestimmt der Uhrmacher. Frag mal in unserem Lager in Marsa, dort kennen ihn alle.', 'Seguro que ha sido el Relojero. Pregunta en nuestro campamento de Marsa, allí lo conocen todos.') },
      // the big key in his back, the hand of the rider turns it
      { type: 'insert', size: 'ecu', frame: 'insert', angle: 'shoulder', move: 'push', prop: 'key', s: 0.62, who: 'rider', why: 'he winds the tin soldier up',
        line: t('Grazie! Tu però sei di latta: ti do ancora un po\' di carica e poi parto.', 'Danke! Du bist ja aus Blech! Ich ziehe dich noch schnell auf, dann fahre ich hin.', '¡Gracias! Oye, eres de hojalata: te doy un poco de cuerda y me voy para allá.'),
        out: { kind: 'match', shape: 'ring', x: 0.56, y: 0.46, s: 0.35, dir: 'cw', colour: '#d9a441', sound: 'springs' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'guze', expr: 'happy' },
      { type: 'rule', who: 'guze', expr: 'happy',
        rule: L(
          t('Quando racconti un fatto passato usi *ho*, ma con verbi come *andare* e *arrivare* usi *sono*.', 'Wenn du von früher erzählst, nimmst du *ho*, aber bei Verben wie *andare* und *arrivare* nimmst du *sono*.', 'Cuando cuentas algo pasado usas *ho*, pero con los verbos de movimiento usas *sono*: *sono arrivato*.'),
          t('Quando racconti un fatto passato usi *haben*, ma con i verbi di movimento usi *sein*: ich *bin gekommen*.', 'Wenn du von früher erzählst, nimmst du *haben*, aber bei einer Bewegung *sein*: Ich *bin gekommen*.', 'Cuando cuentas algo pasado usas *haben*, pero con los verbos de movimiento, *sein*: ich *bin gekommen*.'),
          t('Quando racconti che cosa è successo oggi, usi sempre *haber*, anche con i verbi di movimento: *he llegado*.', 'Wenn du erzählst, was heute passiert ist, nimmst du immer *haber*, auch bei einer Bewegung: *he llegado*.', 'Cuando cuentas lo que ha pasado hoy, usas siempre *haber*, también con los verbos de movimiento: *he llegado*.')),
        ex: [
          t('All\'improvviso *ha suonato* la campana.', 'Plötzlich *hat* die Glocke *geläutet*.', 'De repente *ha sonado* la campana.'),
          t('*Ho riparato* la molla del giocattolo.', 'Ich *habe* die Feder von dem Spielzeug *repariert*.', '*He arreglado* el muelle del juguete.'),
          L(t('*Sono andato* a casa perché *è ricominciata* la pioggia.', 'Ich bin nach Hause gegangen, weil es wieder angefangen hat zu regnen.', '*He vuelto* a casa porque *ha empezado* a llover.'), t('Sono andato a casa perché ha cominciato a piovere.', 'Ich *bin* nach Hause *gegangen*, weil es zu regnen *angefangen hat*.', '*He vuelto* a casa porque *ha empezado* a llover.'), t('*Sono andato* a casa perché *è ricominciata* la pioggia.', 'Ich bin nach Hause gegangen, weil es angefangen hat zu regnen.', '*He vuelto* a casa porque *ha empezado* a llover.'))] },
      { type: 'check', who: 'guze', expr: 'neutral',
        line: t('Da quanto tempo sei qui?', 'Wie lange bist du denn schon hier?', '¿Cuánto tiempo llevas aquí?'),
        options: [
          { ok: true, t: t('*Sono* appena *arrivato*.', 'Ich *bin* gerade erst *angekommen*.', '*He llegado* ahora mismo.'),
            re: { who: 'guze', expr: 'happy', line: t('Giusto! Allora non hai perso niente.', 'Richtig! Dann hast du ja noch nichts verpasst.', '¡Correcto! Entonces no te has perdido nada.') } },
          { t: t('*È* appena *arrivato*.', 'Er *ist* gerade erst *angekommen*.', '*Ha llegado* ahora mismo.'),
            re: { who: 'guze', expr: 'neutral', line: L(
              t('Così parli di un\'altra persona. Se parli di te, dici: *sono* arrivato.', 'So sprichst du von jemand anderem. Wenn du dich selbst meinst, sagst du: *sono* arrivato.', 'Así hablas de otra persona. Si hablas de ti, dices: *sono* arrivato.'),
              t('Così parli di un\'altra persona. Se parli di te, dici: ich *bin* angekommen.', 'So sprichst du von jemand anderem. Wenn du dich selbst meinst, sagst du: ich *bin* angekommen.', 'Así hablas de otra persona. Si hablas de ti, dices: ich *bin* angekommen.'),
              t('Così parli di un\'altra persona. Se parli di te, dici: *he* llegado.', 'So sprichst du von jemand anderem. Wenn du dich selbst meinst, sagst du: *he* llegado.', 'Así hablas de otra persona. Si hablas de ti, dices: *he* llegado.')) } },
          { t: L(t('*Ho* appena *arrivato*.', 'Ich bin gerade erst angekommen.', 'He llegado ahora mismo.'), t('Sono appena arrivato.', 'Ich *habe* gerade erst *angekommen*.', 'He llegado ahora mismo.'), t('Sono appena arrivato.', 'Ich bin gerade erst angekommen.', '*Soy llegado* ahora mismo.')),
            re: { who: 'guze', expr: 'neutral', line: L(
              t('Quasi! «Arrivare» è un movimento, quindi si dice *sono* arrivato.', 'Fast! „Arrivare“ ist eine Bewegung, deshalb sagt man *sono* arrivato.', '¡Casi! «Arrivare» es un movimiento, por eso se dice *sono* arrivato.'),
              t('Quasi! «Ankommen» è un movimento, quindi si dice ich *bin* angekommen.', 'Fast! „Ankommen“ ist eine Bewegung, deshalb sagt man: ich *bin* angekommen.', '¡Casi! «Ankommen» es un movimiento, por eso se dice ich *bin* angekommen.'),
              t('Quasi! In spagnolo qui si usa sempre «haber»: *he* llegado.', 'Fast! Im Spanischen nimmt man hier immer „haber“: *he* llegado.', '¡Casi! Aquí se usa siempre «haber»: *he* llegado.')) } }],
        why: L(
          t('Parli di te, e arrivare è un movimento: *sono arrivato*.', 'Du sprichst von dir, und Ankommen ist eine Bewegung: *sono arrivato*.', 'Hablas de ti, y llegar es un movimiento: *sono arrivato*.'),
          t('Parli di te, e arrivare è un movimento: ich *bin angekommen*.', 'Du sprichst von dir, und Ankommen ist eine Bewegung: ich *bin angekommen*.', 'Hablas de ti, y llegar es un movimiento: ich *bin angekommen*.'),
          t('Parli di te, quindi usi la forma con «yo»: *he llegado*.', 'Du sprichst von dir, also nimmst du die Form für „yo“: *he llegado*.', 'Hablas de ti, así que usas la forma de «yo»: *he llegado*.')) }
    ]
  };

  // ================================================================ 62 · the tin camp at Marsa
  E.accampamento_marsa = {
    title: t('Sveglia alle cinque', 'Wecken um fünf', 'Despertador a las cinco'),
    set: 'assedio', time: 'dawn', tone: 'funny', weather: 'dust', score: 'comic',
    cast: { soldato: SOLDATO, sergente: SERGENTE, gan: GAN_LATTA },
    words: ['l\'accampamento', 'il tamburo', 'la sveglia', 'il giocattolo', 'il costruttore'],
    pics: { 'l\'accampamento': '⛺', 'il tamburo': '🥁', 'la sveglia': '⏰', 'il giocattolo': 'key', 'il costruttore': 'wrench' },
    shots: [
      // dawn over an endless plain of tents, the rider a dot between them
      { type: 'wide', size: 'ews', vista: 'siege', angle: 'high', move: 'pan', d: 3.8, ride: { from: -0.7, to: -0.25 }, why: 'tents to the horizon',
         },
      // the alarm clock rings, the soldiers jump out of the tents
      { type: 'wide', size: 'ws', angle: 'low', move: 'static', sfx: 'windup', hit: 'metal', who: 'sergente', expr: 'angry', k: 0.4, why: 'the whole camp jumps up',
        chars: [p('sergente', -0.35, 'right', 'angry', 0.4, 'point'), p('soldato', 0.35, 'sergente', 'shocked', 0.4, 'salute', { enter: 'pop' })], props: [{ id: '⛺', x: 0.8, s: 7 }],
        line: t('Buongiorno a tutti! Sono le cinque, fuori dalle tende!', 'Guten Morgen, alle aufstehen! Es ist fünf Uhr!', '¡Buenos días, arriba todos! ¡Son las cinco!') },
      { type: 'two', size: 'cowboy', angle: 'eye', move: 'static', who: 'rider', expr: 'neutral', why: 'he asks for him',
        chars: [p('rider', -0.44, 'sergente', 'neutral', 0.4), p('sergente', 0.44, 'rider', 'proud', 0.4, 'hips')],
        line: t('Buongiorno! Cerco l\'Orologiaio. Lei per caso lo conosce?', 'Guten Morgen! Ich suche den Uhrmacher. Kennen Sie ihn vielleicht?', '¡Buenos días! Busco al Relojero. ¿Usted lo conoce?'),
        who2: 'sergente', line2: t('Certo, ci ha costruiti lui! Qui siamo tutti suoi giocattoli.', 'Natürlich, er hat uns doch alle gebaut! Wir sind sein Spielzeug.', '¡Claro, si nos ha construido él! Todos somos sus juguetes.') },
      // the great moment: a small boy runs alone across the huge empty plain towards the sea, a long trail of dust behind him
      { type: 'wide', size: 'ws', vista: 'siege', angle: 'low', focus: 'deep', move: 'pan', dir: 'right', score: 'mystery', who: 'rider', voice: true, expr: 'confused', why: 'a boy runs across the plain',
        chars: [p('gan', -0.3, 'right', 'worried', 0.6, 'idle', { s: 0.95, go: { x: 0.35 } })],
        line: t('Perché quel bambino laggiù corre verso il mare?', 'Warum rennt der Junge da hinten denn zum Meer?', '¿Por qué corre ese niño de ahí hacia el mar?') },
      { type: 'medium', size: 'ms', angle: 'eye', move: 'static', who: 'sergente', expr: 'sad', k: 0.4, why: 'how he was built', chars: [p('sergente', 0.22, 'left', 'sad', 0.4)],
        line: t('L\'Orologiaio l\'ha costruito così. Corre sempre al porto, e ogni volta arriva troppo tardi.', 'Der ist so gebaut: Er läuft immer wieder zum Hafen und kommt jedes Mal zu spät.', 'El Relojero lo ha hecho así. Corre siempre al puerto, y cada vez llega tarde.') },
      { type: 'wide', size: 'ws', angle: 'eye', focus: 'deep', move: 'static', who: 'rider', expr: 'sad', k: 0.4, why: 'both look after the boy',
        chars: [p('rider', -0.4, 'right', 'sad', 0.4), p('sergente', 0.1, 'right', 'sad', 0.3)],
        line: t('Poverino! Sa dove posso trovare l\'Orologiaio?', 'Der arme Junge! Wissen Sie denn, wo ich den Uhrmacher finde?', '¡Pobrecito! ¿Sabe dónde puedo encontrar al Relojero?'),
        who2: 'sergente', line2: t('Abita in una torre al porto, dietro Birgu. Ma attento, lì oggi si combatte!', 'Er wohnt in einem Turm am Hafen, hinter Birgu. Pass aber auf, dort wird heute gekämpft!', 'Vive en una torre del puerto, detrás de Birgu. ¡Pero cuidado, hoy allí hay batalla!') },
      // he rides off to the right, smoke over the walls on the horizon
      { type: 'wide', size: 'ews', vista: 'siege', angle: 'low', move: 'static', time: 'dusk', score: 'chase', who: 'rider', voice: true, expr: 'determined', why: 'smoke over Birgu', props: [{ id: 'bike', x: 0.1, s: 0.6, rider: true, go: { x: 0.76 } }],
        line: t('Grazie, starò attento! Allora vado subito a Birgu.', 'Danke, ich passe schon auf! Dann fahre ich gleich nach Birgu.', '¡Gracias, tendré cuidado! Entonces me voy ya a Birgu.'),
        out: { kind: 'continue', prop: 'bike', x: 0.88, y: 0.75, s: 0.18, dir: 'right', sound: 'fire' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'guze', expr: 'happy' },
      { type: 'rule', who: 'guze', expr: 'neutral',
        rule: L(
          t('Quando racconti che cosa facevi di solito una volta, usi l\'imperfetto: io *andavo*, tu *andavi*, lui *andava*.', 'Wenn du erzählst, was du früher oft gemacht hast, nimmst du diese Form: io *andavo*, tu *andavi*, lui *andava*.', 'Cuando cuentas lo que hacías antes a menudo, usas esta forma: io *andavo*, tu *andavi*, lui *andava*.'),
          t('Quando racconti com\'era qualcosa una volta, usi il Präteritum: ich *war*, ich *hatte*, ich *ging*.', 'Wenn du erzählst, wie es früher war, nimmst du das Präteritum: ich *war*, ich *hatte*, ich *ging*.', 'Cuando cuentas cómo era algo antes, usas el Präteritum: ich *war*, ich *hatte*, ich *ging*.'),
          t('Quando racconti che cosa facevi di solito una volta, usi l\'imperfecto: yo *iba*, yo *tenía*, yo *jugaba*.', 'Wenn du erzählst, was du früher oft gemacht hast, nimmst du das Imperfecto: yo *iba*, yo *tenía*, yo *jugaba*.', 'Cuando cuentas lo que hacías antes a menudo, usas el imperfecto: yo *iba*, yo *tenía*, yo *jugaba*.')),
        ex: [
          t('Da bambino *avevo* un tamburo.', 'Als Kind *hatte* ich eine Trommel.', 'De niño *tenía* un tambor.'),
          t('La mia sveglia *suonava* sempre alle sei.', 'Mein Wecker *klingelte* immer um sechs.', 'Mi despertador *sonaba* siempre a las seis.'),
          t('I miei giocattoli *erano* di legno.', 'Mein Spielzeug *war* aus Holz.', 'Mis juguetes *eran* de madera.')] },
      { type: 'check', who: 'guze', expr: 'neutral', line: t('Dove andavi in vacanza da bambino?', 'Wohin bist du als Kind in den Urlaub gefahren?', '¿Adónde ibas de vacaciones de niño?'),
        options: [
          { ok: true, t: t('*Andavo* sempre al mare.', 'Ich *fuhr* immer ans Meer.', '*Iba* siempre al mar.'),
            re: { expr: 'happy', line: t('Giusto! Al mare è sempre bello.', 'Richtig! Am Meer ist es ja auch am schönsten.', '¡Correcto! En el mar siempre se está bien.') } },
          { t: t('*Andavano* sempre al mare.', 'Sie *fuhren* immer ans Meer.', '*Iban* siempre al mar.'), re: { expr: 'neutral', line: notYou('andavo', 'ich fuhr', 'iba') } },
          { t: t('*Vado* sempre al mare.', 'Ich *fahre* immer ans Meer.', '*Voy* siempre al mar.'), re: { expr: 'neutral', line: notNow('andavo', 'ich fuhr', 'iba') } }],
        why: L(
          t('Parli di te e del passato: io *andavo*.', 'Du sprichst von dir und von früher: io *andavo*.', 'Hablas de ti y de antes: io *andavo*.'),
          t('Parli di te e di una volta: ich *fuhr*.', 'Du sprichst von dir und von früher: ich *fuhr*.', 'Hablas de ti y de antes: ich *fuhr*.'),
          t('Parli di te e di una volta: yo *iba*.', 'Du sprichst von dir und von früher: yo *iba*.', 'Hablas de ti y de antes: yo *iba*.')) }
    ]
  };

  // ================================================================ 63 · the only lit door in the siege
  E.birgu_1565 = {
    title: t('È ancora caldo', 'Es ist noch warm', 'Todavía está caliente'),
    set: 'assedio', time: 'night', tone: 'warm', weather: 'embers', score: 'dread',
    cast: { madre: MADRE },
    words: ['il fossato', 'la freccia', 'l\'arco', 'l\'antenato', 'durante'],
    pics: { 'il fossato': '🏰', 'la freccia': '🏹', 'l\'arco': '🏹', 'l\'antenato': 'photo', 'durante': 'hourglass' },
    shots: [
      // the town under siege at night, burning arrows cross the whole sky, the rider tiny below
      { time: 'dusk', mono: 'orange', type: 'wide', size: 'ews', vista: 'siege', angle: 'low', move: 'static', d: 3.6, hit: 'warhorn', why: 'burning arrows over the town',
        in: { kind: 'continue', prop: 'bike', x: 0.12, y: 0.75, s: 0.18, dir: 'right', sound: 'fire' },
        props: [{ id: 'bike', x: -0.76, s: 0.75, rider: true, go: { x: -0.2 } }, { id: '🏹', x: 0.9, y: 0.95, s: 0.5, air: 1, go: { x: -0.5, y: 0.6 } }] },
      { time: 'dusk', type: 'wide', size: 'fs', vista: 'siege', angle: 'ground', move: 'track', d: 1.3, weather: 'dust', ride: { light: 0 }, why: 'he rides for his life, low beside him' },
      { vista: 'siege', time: 'dusk', type: 'wide', size: 'ws', angle: 'low', move: 'track', dir: 'right', voice: true, who: 'rider', expr: 'scared', k: 0.6, why: 'he looks for cover', props: [{ id: '🔥', x: 0.42, s: 2 }, { id: '🔥', x: 0.72, s: 1.4 }, { id: 'bike', x: -0.4, s: 1, rider: true, go: { x: 0.1 } }],
        line: t('Aiuto, qui tirano frecce! Devo nascondermi da qualche parte.', 'Hilfe, die schießen ja mit Pfeilen! Ich muss mich schnell irgendwo verstecken.', '¡Socorro, disparan flechas! Tengo que esconderme en algún sitio.') },
      // the great moment: one single warm door in a black wall, a woman stands in it and waves
      { time: 'dusk', type: 'wide', size: 'ws', angle: 'eye', focus: 'deep', move: 'push', score: 'home', who: 'madre', expr: 'worried', k: 0.4, why: 'one warm door in the dark',
        chars: [p('rider', -0.5, 'madre', 'shocked', 0.4, 'idle', { s: 1 }), p('madre', 0.55, 'rider', 'worried', 0.4, 'wave', { s: 1 })], props: [{ id: 'gatewall', x: 0.7, y: 0, s: 6.4, on: 1 }, { id: 'door', x: 0.7, s: 6.4, on: 1 }, { id: 'lantern', x: 0.2, y: 0, s: 1, on: 1 }, { id: '🔥', x: -0.8, s: 1.6 }],
        line: t('Vieni dentro, presto, qui sei al sicuro! Vuoi un piatto di zuppa?', 'Komm schnell rein, hier bist du sicher! Möchtest du einen Teller Suppe?', '¡Entra, rápido, aquí estás a salvo! ¿Quieres un plato de sopa?') },
      { type: 'two', size: 'cowboy', angle: 'eye', move: 'static', weather: 'none', who: 'rider', expr: 'happy', k: 0.4, why: 'the first real person', chars: [p('rider', -0.44, 'madre', 'happy', 0.4, 'hold'), p('madre', 0.42, 'rider', 'happy', 0.5, 'spoon')], props: [{ id: 'pot', x: 0.02, s: 0.9 }],
        line: t('Volentieri, grazie! Ma anche Lei è di latta?', 'Sehr gern, danke! Sind Sie eigentlich auch aus Blech?', '¡Con mucho gusto, gracias! ¿Usted también es de hojalata?'),
        who2: 'madre', line2: t('No, io sono vera, e per fortuna anche la zuppa.', 'Nein, ich bin echt, und die Suppe zum Glück auch.', 'No, yo soy de verdad, y por suerte la sopa también.') },
      { type: 'medium', size: 'ms', angle: 'eye', move: 'static', weather: 'none', who: 'rider', expr: 'neutral', why: 'a second plate', chars: [p('rider', -0.42, 'madre', 'thinking', 0.4), p('madre', 0.4, 'left', 'sad', 0.5)], props: [{ id: 'cup', x: 0, y: 0.1, s: 0.5 }],
        line: t('Per chi è il secondo piatto?', 'Für wen ist denn der zweite Teller?', '¿Para quién es el segundo plato?'),
        who2: 'madre', line2: t('Per mio figlio. Lo aspetto da tutta la notte.', 'Für meinen Sohn. Ich warte schon die ganze Nacht auf ihn.', 'Para mi hijo. Llevo toda la noche esperándolo.') },
      // over the sea, a ship under the moon turns round
      { type: 'wide', size: 'ews', set: 'mare', time: 'night', angle: 'eye', focus: 'deep', move: 'pan', dir: 'left', score: 'grief', weather: 'none', who: 'madre', voice: true, expr: 'sad', why: 'her ship at midnight', props: [{ id: 'ferry', x: 0.1, y: 0.28, s: 2, on: 1, go: { x: -0.3 } }],
        line: t('A mezzanotte la nave è partita senza di lui. Alle due sono tornata, ma non lo trovo.', 'Um Mitternacht fuhr unser Schiff ohne ihn los. Um zwei war ich zurück, aber ich finde ihn nicht.', 'A medianoche el barco salió sin él. A las dos volví, pero no lo encuentro.') },
      { type: 'insert', size: 'cu', angle: 'top', frame: 'insert', move: 'static', focus: 'deep', prop: '🍽️', who: 'rider', why: 'the plate stays warm',
        line: t('Lo cerco io, glielo prometto! Vado subito al porto.', 'Ich suche ihn, das verspreche ich Ihnen! Am besten fahre ich gleich zum Hafen.', '¡Yo lo busco, se lo prometo! Voy ahora mismo al puerto.'),
        out: { kind: 'sound', shape: 'disc', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'only_water' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'nonna', expr: 'happy' },
      { type: 'rule', who: 'nonna', expr: 'happy',
        rule: L(
          t('Quando racconti che cosa hai fatto, usi *ho* e il participio: *ho mangiato*, *ho visto*, *ho trovato*.', 'Wenn du erzählst, was du gemacht hast, nimmst du *ho* und das Partizip: *ho mangiato*, *ho visto*, *ho trovato*.', 'Cuando cuentas lo que has hecho, usas *ho* y el participio: *ho mangiato*, *ho visto*, *ho trovato*.'),
          t('Quando racconti che cosa hai fatto, usi *haben* e metti il participio alla fine: Ich *habe* Suppe *gegessen*.', 'Wenn du erzählst, was du gemacht hast, nimmst du *haben*, und das Partizip steht am Ende: Ich *habe* Suppe *gegessen*.', 'Cuando cuentas lo que has hecho, usas *haben* y pones el participio al final: Ich *habe* Suppe *gegessen*.'),
          t('Quando racconti che cosa hai fatto, usi *he* e il participio: *he comido*, *he visto*, *he encontrado*.', 'Wenn du erzählst, was du gemacht hast, nimmst du *he* und das Partizip: *he comido*, *he visto*, *he encontrado*.', 'Cuando cuentas lo que has hecho, usas *he* y el participio: *he comido*, *he visto*, *he encontrado*.')),
        ex: [
          t('Durante la pausa *ho mangiato* una mela.', 'In der Pause *habe* ich einen Apfel *gegessen*.', 'Durante la pausa *he comido* una manzana.'),
          t('*Abbiamo visto* il fossato del castello.', 'Wir *haben* den Burggraben *gesehen*.', '*Hemos visto* el foso del castillo.'),
          t('*Ho trovato* una foto di un mio antenato.', 'Ich *habe* ein Foto von einem Vorfahren *gefunden*.', '*He encontrado* una foto de un antepasado mío.')] },
      { type: 'check', who: 'nonna', expr: 'neutral', line: t('Hai già mangiato qualcosa?', 'Hast du schon etwas gegessen?', '¿Ya has comido algo?'),
        options: [
          { ok: true, t: t('Sì, *ho mangiato* una zuppa.', 'Ja, ich *habe* eine Suppe *gegessen*.', 'Sí, *he comido* una sopa.'),
            re: { expr: 'happy', line: t('Giusto! Allora posso stare tranquilla.', 'Richtig! Dann bin ich ja beruhigt.', '¡Correcto! Entonces me quedo tranquila.') } },
          { t: t('Sì, *hanno mangiato* una zuppa.', 'Ja, sie *haben* eine Suppe *gegessen*.', 'Sí, *han comido* una sopa.'), re: { expr: 'neutral', line: notYou('ho mangiato', 'ich habe gegessen', 'he comido') } },
          { t: L(t('Sì, *sono mangiato* una zuppa.', 'Ja, ich habe eine Suppe gegessen.', 'Sí, he comido una sopa.'), t('Sì, ho mangiato una zuppa.', 'Ja, ich *habe* eine Suppe *geesst*.', 'Sí, he comido una sopa.'), t('Sì, ho mangiato una zuppa.', 'Ja, ich habe eine Suppe gegessen.', 'Sí, *he comer* una sopa.')),
            re: { expr: 'neutral', line: L(
              t('Quasi! Con «mangiare» si usa «avere»: *ho* mangiato.', 'Fast! Bei „mangiare“ nimmt man „avere“: *ho* mangiato.', '¡Casi! Con «mangiare» se usa «avere»: *ho* mangiato.'),
              t('Quasi! Il participio di «essen» è *gegessen*.', 'Fast! Das Partizip von „essen“ heißt *gegessen*.', '¡Casi! El participio de «essen» es *gegessen*.'),
              t('Quasi! Dopo «he» ci vuole il participio: *comido*.', 'Fast! Nach „he“ steht das Partizip: *comido*.', '¡Casi! Después de «he» va el participio: *comido*.')) } }],
        why: L(
          t('Parli di te e di una cosa già fatta: *ho mangiato*.', 'Du sprichst von dir, und es ist schon passiert: *ho mangiato*.', 'Hablas de ti y de algo ya hecho: *ho mangiato*.'),
          t('Parli di te e di una cosa già fatta: ich *habe gegessen*.', 'Du sprichst von dir, und es ist schon passiert: ich *habe gegessen*.', 'Hablas de ti y de algo ya hecho: ich *habe gegessen*.'),
          t('Parli di te e di una cosa già fatta: *he comido*.', 'Du sprichst von dir, und es ist schon passiert: *he comido*.', 'Hablas de ti y de algo ya hecho: *he comido*.')) }
    ]
  };

  // ================================================================ 64 · the quay at one o'clock
  E.catena_porto = {
    title: t('È sempre l\'una', 'Es ist immer ein Uhr', 'Siempre es la una'),
    set: 'assedio', time: 'night', tone: 'sad', score: 'silence',
    cast: { gan: GAN_LATTA },
    words: ['la mezzanotte', 'una volta', 'nel frattempo', 'ricominciare', 'durare'],
    pics: { 'la mezzanotte': '🌙', 'una volta': 'book', 'nel frattempo': 'cup', 'ricominciare': '🔁', 'durare': 'hourglass' },
    shots: [
      // the moon over black water, a small figure runs along the endless quay
      { type: 'wide', size: 'ews', set: 'harbour', time: 'night', angle: 'low', move: 'static', d: 4, why: 'a small runner under the moon',
        in: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'only_water' },
        chars: [p('gan', -0.6, 'right', 'worried', 0.6, 'idle', { s: 0.45, go: { x: 0.1 } })] },
      { type: 'wide', size: 'ws', set: 'harbour', time: 'night', angle: 'eye', focus: 'deep', move: 'static', who: 'rider', expr: 'neutral', why: 'is it him?', chars: [p('rider', -0.5, 'gan', 'neutral', 0.4, 'wave', { enter: 'left' }), p('gan', 0.35, 'right', 'sad', 0.5)],
        line: t('Ciao! Sei tu il bambino che sta cercando sua madre?', 'Hallo! Bist du vielleicht der Junge, der seine Mutter sucht?', '¡Hola! ¿Eres tú el niño que busca a su madre?'),
        who2: 'gan', line2: t('No, io sono solo di latta. Ogni notte recito quello che gli è successo.', 'Nein, ich bin nur aus Blech. Ich spiele jede Nacht nach, was dem echten Jungen passiert ist.', 'No, yo soy solo de hojalata. Cada noche represento lo que le pasó.') },
      { type: 'medium', size: 'ms', set: 'harbour', time: 'night', angle: 'eye', move: 'static', who: 'rider', expr: 'worried', k: 0.4, why: 'he wants to know', chars: [p('rider', -0.2, 'right', 'worried', 0.4)],
        line: t('Che cosa gli è successo?', 'Was ist ihm denn passiert?', '¿Qué le pasó?') },
      // the great moment: a clock as big as the sky shows one, far below the ship goes away without him
      { hour: 1, type: 'wide', size: 'ews', colossus: 'clock_lit', cs: 0.24, cx: 0.345, cy: 172, set: 'harbour', time: 'night', angle: 'low', focus: 'deep', move: 'pull', score: 'grief', who: 'gan', voice: true, expr: 'sad', why: 'one hour too late',
        chars: [p('gan', -0.5, 'right', 'sad', 0.6, 'idle', { s: 0.4 })], props: [{ id: 'ferry', x: 0.55, y: 0.27, s: 1.4, on: 1, go: { x: 0.8, s: 0.9 } }],
        line: t('È arrivato al porto solo all\'una, e la nave con sua madre era già partita.', 'Er kam erst um ein Uhr zum Hafen, und das Schiff mit seiner Mutter war schon weg.', 'Llegó al puerto a la una, y el barco con su madre ya se había ido.') },
      { type: 'two', size: 'cowboy', set: 'harbour', time: 'night', angle: 'eye', move: 'static', who: 'rider', expr: 'determined', k: 0.4, why: 'the good news', chars: [p('rider', -0.42, 'gan', 'determined', 0.4, 'reach'), p('gan', 0.4, 'rider', 'shocked', 0.4)],
        line: t('Ma sua madre è tornata! È a Birgu e lo aspetta con la cena.', 'Seine Mutter ist aber zurückgekommen! Sie sitzt in Birgu und wartet mit dem Essen auf ihn.', '¡Pero su madre volvió! Está en Birgu y lo espera con la cena.'),
        who2: 'gan', line2: t('Davvero? Lui non lo sa, perché è scappato subito.', 'Wirklich? Das weiß er bestimmt nicht, er ist damals sofort weggelaufen.', '¿De verdad? Él no lo sabe, porque se fue corriendo enseguida.') },
      { type: 'close', size: 'mcu', set: 'harbour', time: 'night', move: 'static', who: 'rider', expr: 'neutral', why: 'where is he now', chars: [p('rider', -0.2, 'right', 'worried', 0.4)],
        line: t('Dov\'è adesso il bambino vero?', 'Wo ist der echte Junge denn jetzt?', '¿Dónde está ahora el niño de verdad?') },
      // the boy points up: the tower stands black over everything
      { mono: 'teal', sunY: 130, sunX: 0.27, sun: 1, type: 'wide', size: 'ws', vista: 'siege', angle: 'low', focus: 'deep', move: 'tiltup', who: 'gan', expr: 'neutral', score: 'mystery', why: 'the tower above them', chars: [p('rider', 0.12, 'right', 'shocked', 0.4, 'idle', { s: 1 }), p('gan', 0.34, 'right', 'neutral', 0.4, 'point', { s: 1 })],
        line: t('È diventato grande. Abita lassù nella torre e fa ricominciare sempre questa notte.', 'Er ist längst erwachsen. Er wohnt da oben im Turm und lässt diese Nacht immer wieder anfangen.', 'Ya es mayor. Vive arriba, en la torre, y hace que esta noche empiece siempre de nuevo.') },
      { type: 'close', size: 'cu', angle: 'low', move: 'static', who: 'rider', expr: 'shocked', k: 0.5, why: 'he understands and looks up', chars: [p('rider', -0.32, 'up', 'shocked', 0.5)],
        line: t('Un momento, allora quel bambino è l\'Orologiaio! Devo salire da lui.', 'Moment mal, dann ist der Junge ja der Uhrmacher! Ich muss sofort zu ihm.', '¡Un momento, entonces ese niño es el Relojero! Tengo que ir a verlo.'),
        out: { kind: 'look', who: 'rider', x: 0.34, y: 0.42, s: 0.34, sees: 'tower', dir: 'up', sound: 'voice_above' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'guze', expr: 'happy' },
      { type: 'rule', who: 'guze', expr: 'neutral',
        rule: L(
          t('Quando descrivi una situazione di una volta, usi l\'imperfetto: *Era* tardi e *avevo* sonno.', 'Wenn du beschreibst, wie es damals war, nimmst du diese Form: *Era* tardi e *avevo* sonno.', 'Cuando describes una situación de antes, usas esta forma: *Era* tardi e *avevo* sonno.'),
          t('Quando descrivi una situazione di una volta, usi *war* e *hatte*: Es *war* spät, und ich *hatte* Hunger.', 'Wenn du beschreibst, wie es damals war, nimmst du *war* und *hatte*: Es *war* spät, und ich *hatte* Hunger.', 'Cuando describes una situación de antes, usas *war* y *hatte*: Es *war* spät, und ich *hatte* Hunger.'),
          t('Quando descrivi una situazione di una volta, usi l\'imperfecto: *Era* tarde y *tenía* sueño.', 'Wenn du beschreibst, wie es damals war, nimmst du das Imperfecto: *Era* tarde y *tenía* sueño.', 'Cuando describes una situación de antes, usas el imperfecto: *Era* tarde y *tenía* sueño.')),
        ex: [
          t('*Era* già mezzanotte.', 'Es *war* schon Mitternacht.', 'Ya *era* medianoche.'),
          t('Una volta qui *c\'era* un cinema.', 'Früher *war* hier ein Kino.', 'Antes aquí *había* un cine.'),
          t('Il film *durava* tre ore.', 'Der Film *dauerte* drei Stunden.', 'La película *duraba* tres horas.')] },
      { type: 'check', who: 'guze', expr: 'neutral', line: t('Perché ieri non sei venuto alla festa?', 'Warum warst du gestern nicht auf der Party?', '¿Por qué no viniste ayer a la fiesta?'),
        options: [
          { ok: true, t: t('*Avevo* la febbre.', 'Ich *hatte* Fieber.', '*Tenía* fiebre.'),
            re: { expr: 'happy', line: t('Giusto! Spero che adesso tu stia meglio.', 'Richtig! Hoffentlich geht es dir jetzt wieder besser.', '¡Correcto! Espero que ya estés mejor.') } },
          { t: t('*Avevano* la febbre.', 'Sie *hatten* Fieber.', '*Tenían* fiebre.'), re: { expr: 'neutral', line: notYou('avevo', 'ich hatte', 'tenía') } },
          { t: t('*Ho* la febbre.', 'Ich *habe* Fieber.', '*Tengo* fiebre.'), re: { expr: 'neutral', line: notNow('avevo', 'ich hatte', 'tenía') } }],
        why: L(
          t('Parli di te e di ieri: *avevo*.', 'Du sprichst von dir und von gestern: *avevo*.', 'Hablas de ti y de ayer: *avevo*.'),
          t('Parli di te e di ieri: ich *hatte*.', 'Du sprichst von dir und von gestern: ich *hatte*.', 'Hablas de ti y de ayer: ich *hatte*.'),
          t('Parli di te e di ieri: *tenía*.', 'Du sprichst von dir und von gestern: *tenía*.', 'Hablas de ti y de ayer: *tenía*.')) }
    ]
  };

  // ================================================================ 65 · the tower (the Watchmaker is only a voice here: never show his face before 69)
  E.torre_assedio = {
    title: t('Il drago di latta', 'Der Drache aus Blech', 'El dragón de hojalata'),
    set: 'assedio', time: 'night', tone: 'triumph', weather: 'embers', score: 'time',
    cast: { soldato: SOLDATO },
    words: ['l\'orologiaio', 'medievale', 'l\'ingranaggio', 'succedere', 'la molla'],
    pics: { 'l\'orologiaio': 'clock', 'medievale': '🏰', 'l\'ingranaggio': 'gear', 'succedere': '❗', 'la molla': 'spring' },
    shots: [
      // the tower over the burning plain, one window lit, the rider a dot at its foot
      { type: 'wide', size: 'ews', vista: 'siege', angle: 'low', move: 'push', d: 3.8, why: 'the tower above everything', ride: { from: -0.6, to: -0.3 },
        in: { kind: 'look', shape: 'tower', x: 0.72, y: 0.45, s: 0.6, dir: 'up', colour: '#2b1d1b', sound: 'voice_above' } },
      { type: 'wide', size: 'ws', angle: 'high', focus: 'deep', move: 'static', who: 'rider', expr: 'determined', k: 0.5, why: 'he shouts up', chars: [p('rider', -0.3, 'up', 'determined', 0.5, 'point')],
        line: t('Buonasera, signor Orologiaio! So che cosa Le è successo al porto!', 'Hallo, Herr Uhrmacher! Ich weiß, was Ihnen damals am Hafen passiert ist!', '¡Hola, señor Relojero! ¡Sé lo que le pasó en el puerto!') },
      { type: 'wide', size: 'ews', colossus: 'clock_lit', angle: 'low', focus: 'deep', move: 'static', who: 'orologiaio', voice: true, expr: 'angry', why: 'the voice from the tower', chars: [p('rider', -0.6, 'up', 'worried', 0.4, 'idle', { s: 0.4 })],
        line: t('Allora sai anche perché ho fermato il tempo. Rivoglio quell\'unica ora!', 'Dann weißt du ja auch, warum ich die Zeit angehalten habe. Ich will diese eine Stunde zurück!', 'Entonces también sabes por qué paré el tiempo. ¡Quiero recuperar aquella hora!') },
      { type: 'close', size: 'mcu', move: 'static', who: 'rider', expr: 'worried', k: 0.5, why: 'he wants to tell him', chars: [p('rider', -0.2, 'up', 'worried', 0.5)],
        line: t('Mi ascolti un attimo, Sua madre è…', 'Hören Sie mir bitte zu, Ihre Mutter ist …', 'Escúcheme un momento, su madre ha…'),
        who2: 'orologiaio', line2: t('Non parlare di mia madre! Basilisco, caccialo via!', 'Sprich nicht von meiner Mutter! Basilisk, wirf ihn raus!', '¡No hables de mi madre! ¡Basilisco, échalo de aquí!') },
      // the great moment: two burning eyes and a huge neck rise out of the smoke behind the wall; silent
      { type: 'wide', size: 'ews', colossus: 'tin_dragon', angle: 'low', focus: 'deep', move: 'crane', d: 3.2, reveal: 1, score: 'dread', hit: 'braam', shake: 0.4, why: 'the dragon wakes up', chars: [p('rider', -0.65, 'right', 'scared', 0.7, 'idle', { s: 0.35 })] },
      { type: 'two', size: 'cowboy', angle: 'eye', move: 'static', who: 'rider', expr: 'scared', k: 0.6, why: 'the soldier comes to help', chars: [p('rider', -0.4, 'right', 'scared', 0.6), p('soldato', 0.4, 'rider', 'determined', 0.5, 'point', { enter: 'pop' })],
        line: t('Oh no, e adesso che cosa faccio contro un drago?', 'Oh nein, was mache ich denn jetzt gegen einen Drachen?', '¡Oh, no! ¿Y ahora qué hago contra un dragón?'),
        who2: 'soldato', line2: t('Niente paura, è di latta come me! Guarda la chiave sulla sua schiena.', 'Keine Angst, er ist aus Blech wie ich! Siehst du den Schlüssel in seinem Rücken?', '¡Tranquilo, es de hojalata como yo! ¿Ves la llave de su espalda?') },
      { type: 'insert', size: 'ecu', frame: 'insert', angle: 'shoulder', move: 'static', prop: 'key', s: 0.8, who: 'soldato', why: 'his weak point',
        line: t('Se ti insegue abbastanza a lungo, la molla si scarica e lui si ferma.', 'Wenn er dir lange genug hinterherläuft, ist seine Feder abgelaufen, und er bleibt stehen.', 'Si te persigue bastante tiempo, se le acaba la cuerda y se para.') },
      { type: 'wide', size: 'ews', vista: 'siege', angle: 'high', focus: 'deep', move: 'static', score: 'chase', who: 'rider', voice: true, expr: 'determined', why: 'tiny against the dragon', props: [{ id: 'bike', x: -0.6, s: 0.5, rider: true }],
        line: t('Va bene, allora vediamo se riesce a prendermi!', 'Alles klar, dann soll er mal versuchen, mich zu fangen!', '¡De acuerdo, entonces a ver si me pilla!'),
        out: { kind: 'sound', prop: 'bike', x: 0.2, y: 0.8, s: 0.12, dir: 'still', sound: 'great_key' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'guze', expr: 'happy' },
      { type: 'rule', who: 'guze', expr: 'neutral',
        rule: L(
          t('Quando racconti che cosa è successo, spesso usi *essere*: *È caduto*, *è arrivato*, *è successo*.', 'Wenn du erzählst, was passiert ist, nimmst du oft *essere*: *È caduto*, *è arrivato*, *è successo*.', 'Cuando cuentas lo que ha pasado, usas a menudo *essere*: *È caduto*, *è arrivato*, *è successo*.'),
          t('Quando racconti che cosa è successo, spesso usi *sein*: Es *ist passiert*, es *ist gefallen*.', 'Wenn du erzählst, was passiert ist, nimmst du oft *sein*: Es *ist passiert*, es *ist gefallen*.', 'Cuando cuentas lo que ha pasado, usas a menudo *sein*: Es *ist passiert*, es *ist gefallen*.'),
          t('Quando racconti che cosa è successo a un oggetto, usi *se ha* e il participio: *Se ha roto*, *se ha caído*.', 'Wenn du erzählst, was mit einer Sache passiert ist, nimmst du *se ha* und das Partizip: *Se ha roto*, *se ha caído*.', 'Cuando cuentas lo que le ha pasado a una cosa, usas *se ha* y el participio: *Se ha roto*, *se ha caído*.')),
        ex: [
          t('Che cosa *è successo*?', 'Was *ist* denn *passiert*?', '¿Qué *ha pasado*?'),
          t('La molla *è caduta* per terra.', 'Die Feder *ist* auf den Boden *gefallen*.', 'El muelle *se ha caído* al suelo.'),
          t('L\'orologiaio *è arrivato* stamattina.', 'Der Uhrmacher *ist* heute Morgen *gekommen*.', 'El relojero *ha llegado* esta mañana.')] },
      { type: 'check', who: 'guze', expr: 'neutral', line: t('Che cosa è successo al mio bicchiere?', 'Was ist denn mit meinem Glas passiert?', '¿Qué le ha pasado a mi vaso?'),
        options: [
          { ok: true, t: t('*È caduto* dal tavolo.', 'Es *ist* vom Tisch *gefallen*.', '*Se ha caído* de la mesa.'),
            re: { expr: 'happy', line: t('Giusto! Non fa niente, ne ho altri.', 'Richtig! Macht nichts, ich habe noch andere.', '¡Correcto! No pasa nada, tengo más.') } },
          { t: t('*Sono caduti* dal tavolo.', 'Sie *sind* vom Tisch *gefallen*.', '*Se han caído* de la mesa.'),
            re: { expr: 'neutral', line: L(
              t('Così parli di più bicchieri, ma era solo uno: *è caduto*.', 'So sprichst du von mehreren Gläsern, es war aber nur eins: *è caduto*.', 'Así hablas de varios vasos, pero solo era uno: *è caduto*.'),
              t('Così parli di più bicchieri, ma era solo uno: es *ist* gefallen.', 'So sprichst du von mehreren Gläsern, es war aber nur eins: es *ist* gefallen.', 'Así hablas de varios vasos, pero solo era uno: es *ist* gefallen.'),
              t('Così parli di più bicchieri, ma era solo uno: *se ha caído*.', 'So sprichst du von mehreren Gläsern, es war aber nur eins: *se ha caído*.', 'Así hablas de varios vasos, pero solo era uno: *se ha caído*.')) } },
          { t: L(t('*Ha caduto* dal tavolo.', 'Es ist vom Tisch gefallen.', 'Se ha caído de la mesa.'), t('È caduto dal tavolo.', 'Es *hat* vom Tisch *gefallen*.', 'Se ha caído de la mesa.'), t('È caduto dal tavolo.', 'Es ist vom Tisch gefallen.', '*Se ha caer* de la mesa.')),
            re: { expr: 'neutral', line: L(
              t('Quasi! Con «cadere» si usa «essere»: *è* caduto.', 'Fast! Bei „cadere“ nimmt man „essere“: *è* caduto.', '¡Casi! Con «cadere» se usa «essere»: *è* caduto.'),
              t('Quasi! Con «fallen» si usa «sein»: es *ist* gefallen.', 'Fast! Bei „fallen“ nimmt man „sein“: es *ist* gefallen.', '¡Casi! Con «fallen» se usa «sein»: es *ist* gefallen.'),
              t('Quasi! Dopo «ha» ci vuole il participio: *caído*.', 'Fast! Nach „ha“ steht das Partizip: *caído*.', '¡Casi! Después de «ha» va el participio: *caído*.')) } }],
        why: L(
          t('Parli di un solo bicchiere: *è caduto*.', 'Du sprichst von einem einzigen Glas: *è caduto*.', 'Hablas de un solo vaso: *è caduto*.'),
          t('Parli di un solo bicchiere: es *ist gefallen*.', 'Du sprichst von einem einzigen Glas: es *ist gefallen*.', 'Hablas de un solo vaso: es *ist gefallen*.'),
          t('Parli di un solo bicchiere: *se ha caído*.', 'Du sprichst von einem einzigen Glas: *se ha caído*.', 'Hablas de un solo vaso: *se ha caído*.')) }
    ]
  };

  var GUIDA = { base: 'professore', name: T('LA GUIDA DEL MUSEO', 'DER MUSEUMSROBOTER', 'EL GUÍA DEL MUSEO'), col: '#7df9ff', skin: '#b8c6d2', hair: '#b8c6d2', hairStyle: 'bald', beard: 'none', glasses: 'round', outfit: 'uniform', top: '#3a3f7a', accent: '#7df9ff', metal: 1, glow: '#7df9ff', age: 0 };
  var PICCOLO = { base: 'ragazzo', name: T('IL ROBOT PICCOLO', 'DER KLEINE ROBOTER', 'EL ROBOT PEQUEÑO'), col: '#ff9ae0', skin: '#c9d3dc', hair: '#c9d3dc', hairStyle: 'bald', hat: 'none', glasses: 'none', outfit: 'overalls', top: '#6a4aa0', tall: 0.6, age: 0, metal: 1, glow: '#ff9ae0' };
  // ================================================================ 66 · a museum that does not know what a bench is for
  E.sliema_3000 = {
    title: t('Una panchina di mille anni', 'Die tausend Jahre alte Bank', 'Un banco de mil años'),
    set: 'futuro', time: 'night', tone: 'funny', weather: 'rain', score: 'comic',
    cast: { guida: GUIDA, piccolo: PICCOLO },
    words: ['nuovo', 'lo schermo', 'l\'intelligenza artificiale', 'il robot', 'il calendario'],
    pics: { 'nuovo': '✨', 'lo schermo': '🖥️', 'l\'intelligenza artificiale': '🧠', 'il robot': '🤖', 'il calendario': '📅' },
    shots: [
      // from the face of the robot out to the whole neon city in the desert
      { mono: 'teal', type: 'wide', size: 'ews', vista: 'rain', angle: 'low', focus: 'deep', move: 'push', d: 4.6, rain: 1, sil: 0.9, ride: { from: -0.5, to: 0 }, why: 'one cold colour, rain, rows of lit windows, he is tiny in the middle' },
      { type: 'two', size: 'cowboy', angle: 'eye', move: 'static', who: 'guida', expr: 'happy', k: 0.5, why: 'a very polite robot', chars: [p('rider', -0.44, 'guida', 'confused', 0.5), p('guida', 0.44, 'rider', 'happy', 0.5, 'wave')],
        line: t('Benvenuto al museo di Sliema! Io sono un robot e Le mostro tutto volentieri.', 'Herzlich willkommen im Museum von Sliema! Ich bin ein Roboter und zeige Ihnen gern alles.', '¡Bienvenido al museo de Sliema! Soy un robot y se lo enseño todo con mucho gusto.'),
        who2: 'rider', line2: t('Un robot? Ma in che anno siamo?', 'Ein Roboter? Welches Jahr haben wir denn?', '¿Un robot? ¿Pero en qué año estamos?') },
      { type: 'medium', size: 'ms', angle: 'eye', move: 'static', who: 'guida', expr: 'neutral', why: 'the year 3000', chars: [p('guida', 0.2, 'left', 'proud', 0.4)],
        line: t('Siamo nel 3000. E questo è il nostro pezzo più antico.', 'Wir haben das Jahr 3000. Das hier ist übrigens unser ältestes Stück.', 'Estamos en el año 3000. Y esta es nuestra pieza más antigua.') },
      // the great moment: one small wooden bench in a glass case as high as a house
      { type: 'wide', size: 'ews', angle: 'low', focus: 'deep', move: 'push', why: 'a small bench in a huge glass case', chars: [p('rider', -0.6, 'right', 'shocked', 0.4, 'idle', { s: 0.45 })], props: [{ id: '🪑', x: 0.3, s: 2 }], who: 'rider', voice: true, expr: 'shocked',
        line: t('Allora sono nel futuro! Aspetti, ma questa non è la panchina del bar di Nonna?', 'Dann bin ich ja in der Zukunft! Moment mal, ist das nicht die Bank vor Nonnas Café?', '¡Entonces estoy en el futuro! Espere, ¿este no es el banco del café de Nonna?') },
      { type: 'wide', size: 'ws', angle: 'eye', move: 'static', who: 'guida', expr: 'confused', k: 0.4, why: 'nobody knows what it was for', chars: [p('rider', -0.5, 'guida', 'happy', 0.4), p('guida', 0.1, 'rider', 'confused', 0.4), p('piccolo', 0.5, 'rider', 'neutral', 0.3)], props: [{ id: '🪑', x: 0.8, s: 1 }],
        line: t('Può darsi. Purtroppo non sappiamo più a che cosa serviva.', 'Das kann sein. Wir wissen leider nicht mehr, wofür man so etwas gebraucht hat.', 'Puede ser. Por desgracia, ya no sabemos para qué servía.'),
        who2: 'rider', line2: t('Per sedersi! Ogni sera mangiavamo tutti insieme lì.', 'Na, zum Sitzen! Da haben wir jeden Abend alle zusammen gegessen.', '¡Para sentarse! Allí cenábamos todos juntos cada noche.') },
      { type: 'medium', size: 'ms', angle: 'eye', move: 'static', who: 'piccolo', expr: 'sad', k: 0.4, why: 'nobody eats together', chars: [p('piccolo', 0.2, 'left', 'sad', 0.4)],
        line: t('Tutti insieme? Che bello! Qui ognuno mangia da solo.', 'Alle zusammen? Das klingt schön! Hier isst jeder allein.', '¿Todos juntos? ¡Qué bonito! Aquí cada uno come solo.') },
      { type: 'wide', size: 'ws', angle: 'low', focus: 'deep', move: 'static', score: 'mystery', who: 'rider', expr: 'determined', k: 0.4, why: 'the road over the sea', chars: [p('rider', -0.45, 'piccolo', 'determined', 0.4), p('piccolo', -0.1, 'right', 'neutral', 0.4, 'point')],
        line: t('Sto cercando l\'Orologiaio. È passato di qui?', 'Ich suche den Uhrmacher. Ist er hier vorbeigekommen?', 'Estoy buscando al Relojero. ¿Ha pasado por aquí?'),
        who2: 'piccolo', line2: t('Sì, abita a Gozo. Prendi la strada magnetica, arriva quasi fin lì!', 'Ja, er wohnt auf Gozo. Nimm die Magnetstraße, die führt fast bis dorthin!', '¡Sí, vive en Gozo! Toma la carretera magnética, llega casi hasta allí.') },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', focus: 'deep', move: 'static', d: 3, why: 'on to the glowing road', props: [{ id: 'bike', x: 0.1, s: 0.6, rider: true, go: { x: 0.76 } }],
        out: { kind: 'continue', prop: 'bike', x: 0.88, y: 0.72, s: 0.18, dir: 'right', sound: 'even_hum' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'guze', expr: 'happy' },
      { type: 'rule', who: 'guze', expr: 'happy',
        rule: L(
          t('Quando parli dei tuoi piani, usi il futuro: io *comprerò*, tu *comprerai*, lui *comprerà*.', 'Wenn du von deinen Plänen erzählst, nimmst du diese Form: io *comprerò*, tu *comprerai*, lui *comprerà*.', 'Cuando hablas de tus planes, usas esta forma: io *comprerò*, tu *comprerai*, lui *comprerà*.'),
          t('Quando parli dei tuoi piani, usi *werden* e l\'infinito alla fine: Ich *werde* ein Buch *kaufen*.', 'Wenn du von deinen Plänen erzählst, nimmst du *werden*, und das andere Verb steht am Ende: Ich *werde* ein Buch *kaufen*.', 'Cuando hablas de tus planes, usas *werden* y el infinitivo al final: Ich *werde* ein Buch *kaufen*.'),
          t('Quando parli dei tuoi piani, usi *ir a* e l\'infinito: *Voy a comprar* un libro.', 'Wenn du von deinen Plänen erzählst, nimmst du *ir a* und die Grundform: *Voy a comprar* un libro.', 'Cuando hablas de tus planes, usas *ir a* y el infinitivo: *Voy a comprar* un libro.')),
        ex: [
          t('Domani *comprerò* uno schermo nuovo.', 'Morgen *werde* ich einen neuen Bildschirm *kaufen*.', 'Mañana *voy a comprar* una pantalla nueva.'),
          t('Il robot *pulirà* la cucina.', 'Der Roboter *wird* die Küche *putzen*.', 'El robot *va a limpiar* la cocina.'),
          t('*Scriverò* la data sul calendario.', 'Ich *werde* das Datum in den Kalender *schreiben*.', '*Voy a escribir* la fecha en el calendario.')] },
      { type: 'check', who: 'guze', expr: 'neutral', line: t('Che cosa farai nel fine settimana?', 'Was wirst du am Wochenende machen?', '¿Qué vas a hacer el fin de semana?'),
        options: [
          { ok: true, t: t('*Visiterò* un museo.', 'Ich *werde* ein Museum *besuchen*.', '*Voy a visitar* un museo.'),
            re: { expr: 'happy', line: t('Giusto! Se vuoi, vengo con te.', 'Richtig! Wenn du magst, komme ich mit.', '¡Correcto! Si quieres, voy contigo.') } },
          { t: t('*Visiteranno* un museo.', 'Sie *werden* ein Museum *besuchen*.', '*Van a visitar* un museo.'), re: { expr: 'neutral', line: notYou('visiterò', 'ich werde besuchen', 'voy a visitar') } },
          { t: t('*Ho visitato* un museo.', 'Ich *habe* ein Museum *besucht*.', '*He visitado* un museo.'), re: { expr: 'neutral', line: notPast('visiterò', 'ich werde besuchen', 'voy a visitar') } }],
        why: L(
          t('Parli di te e dei tuoi piani: *visiterò*.', 'Du sprichst von dir und von deinen Plänen: *visiterò*.', 'Hablas de ti y de tus planes: *visiterò*.'),
          t('Parli di te e dei tuoi piani: ich *werde besuchen*.', 'Du sprichst von dir und von deinen Plänen: ich *werde besuchen*.', 'Hablas de ti y de tus planes: ich *werde besuchen*.'),
          t('Parli di te e dei tuoi piani: *voy a visitar*.', 'Du sprichst von dir und von deinen Plänen: *voy a visitar*.', 'Hablas de ti y de tus planes: *voy a visitar*.')) }
    ]
  };

  var VOCE = { base: 'radio', name: T('LA VOCE DELLA STRADA', 'DIE STIMME DER STRASSE', 'LA VOZ DE LA CARRETERA'), col: '#7af0ff' };
  var PASSANTE = { base: 'marinaia', name: T('UNA PASSANTE', 'EINE PASSANTIN', 'UNA SEÑORA QUE PASA'), col: '#b9d8ff', skin: '#c79a7c', hair: '#dfe8f0', hairStyle: 'bob', hat: 'none', glasses: 'none', outfit: 'coat', top: '#3f7f9a', bottom: '#22324a', accent: '#7af0ff', age: 0.45 };
  var PASSANTE2 = { base: 'gabbiere', name: T('UN PASSANTE', 'EIN PASSANT', 'UN SEÑOR QUE PASA'), col: '#b9d8ff', hair: '#8fa3c0', hairStyle: 'short', beard: 'none', hat: 'none', glasses: 'none', outfit: 'coat', top: '#5a4a8a', bottom: '#22324a' };
  var STATUA = { base: 'rider', name: T('LA STATUA', 'DIE STATUE', 'LA ESTATUA'), skin: '#9a7348', hair: '#7a5836', top: '#8a663e', bottom: '#6d4f30', accent: '#a37c4e' };
  // ================================================================ 67 · the talking road and the ship that never arrives
  E.autostrada_magnetica = {
    title: t('Arriva sempre dopodomani', 'Ankunft immer übermorgen', 'Llega siempre pasado mañana'),
    set: 'futuro', time: 'night', tone: 'eerie', score: 'mystery',
    cast: { radio: VOCE },
    words: ['l\'astronave', 'dopodomani', 'lo schermo', 'la data', 'il fantasma'],
    pics: { 'l\'astronave': '🚀', 'dopodomani': '⏭️', 'lo schermo': '🖥️', 'la data': '📅', 'il fantasma': '👻' },
    shots: [
      // one glowing line through the black desert, one tiny bike on it
      { type: 'wide', size: 'ews', vista: 'giants', mono: 'orange', angle: 'low', focus: 'deep', move: 'push', d: 4.6, sil: 0.95, ride: { from: -0.6, to: 0 }, why: 'one orange haze, colossal old stone heads, the rider tiny between them' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', focus: 'deep', move: 'static', ride: 1, who: 'radio', voice: true, expr: 'neutral', why: 'the road speaks to him',
        line: t('Buonasera, qui parla la strada. Il Suo veicolo non ha motore. È rotto?', 'Guten Abend, hier spricht die Straße. Ihr Fahrzeug hat keinen Motor. Ist es kaputt?', 'Buenas noches, le habla la carretera. Su vehículo no tiene motor. ¿Está roto?'),
        who2: 'rider', line2: t('No, è una bicicletta. Il motore sono io!', 'Nein, das ist ein Fahrrad. Der Motor bin ich!', 'No, es una bicicleta. ¡El motor soy yo!') },
      // the great moment: a board as big as a mountain hangs in the night sky, he stops below it
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', focus: 'deep', move: 'push', hit: 'metal', who: 'rider', voice: true, expr: 'shocked', why: 'the huge board in the sky', ride: { x: -0.5, still: 1 }, props: [{ id: '🖥️', x: 0.35, y: 0.5, s: 4, air: 1 }],
        line: t('Guarda, lassù sullo schermo c\'è la nave di mia sorella!', 'Schau mal, da oben auf dem Bildschirm steht ja das Schiff von meiner Schwester!', '¡Mira, en la pantalla sale el barco de mi hermana!') },
      { type: 'insert', size: 'cu', frame: 'insert', angle: 'low', move: 'static', prop: '🖥️', who: 'radio', why: 'the arrivals board', label: t('Mila: arrivo dopodomani', 'Mila: Ankunft übermorgen', 'Mila: llegada pasado mañana'),
        line: t('Sì, arriva dopodomani. Però lo schermo lo dice già da quasi mille anni.', 'Ja, es kommt übermorgen an. Das steht da allerdings schon seit fast tausend Jahren.', 'Sí, llega pasado mañana. Pero la pantalla lo dice desde hace casi mil años.') },
      { type: 'medium', size: 'ms', angle: 'eye', move: 'static', who: 'rider', expr: 'worried', k: 0.5, why: 'how can that be', chars: [p('rider', -0.2, 'up', 'worried', 0.5)],
        line: t('Da mille anni? Ma com\'è possibile?', 'Seit tausend Jahren? Wie kann das denn sein?', '¿Desde hace mil años? ¿Cómo es posible?') },
      { type: 'wide', size: 'ews', set: 'mare', time: 'night', angle: 'eye', focus: 'deep', move: 'pan', frozen: true, score: 'grief', who: 'radio', voice: true, expr: 'neutral', why: 'the ship stands still for ever', props: [{ id: '⛴️', x: 0.4, y: 0.28, s: 4, on: 1 }],
        line: t('Per la nave il tempo è fermo. Finché non riparte, non arriverà mai.', 'Für das Schiff steht die Zeit still. Solange das so bleibt, wird es nie ankommen.', 'Para el barco el tiempo está parado. Mientras siga así, no va a llegar nunca.') },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', focus: 'deep', move: 'static', ride: { from: -0.5, to: -0.1 }, who: 'rider', voice: true, expr: 'determined', why: 'he hurries on',
        line: t('Allora devo trovare subito l\'Orologiaio! Come arrivo a Gozo?', 'Dann muss ich den Uhrmacher schnell finden! Wie komme ich denn nach Gozo?', '¡Entonces tengo que encontrar pronto al Relojero! ¿Cómo llego a Gozo?'),
        who2: 'radio', line2: t('Io finisco qui. Chieda nella serra laggiù, c\'è ancora luce.', 'Hier bin ich leider zu Ende. Fragen Sie in dem Gewächshaus da drüben, dort brennt noch Licht.', 'Yo termino aquí. Pregunte en aquel invernadero, todavía hay luz.') },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', expr: 'happy', k: 0.3, why: 'he sees the light', chars: [p('rider', -0.24, 'right', 'happy', 0.3)],
        line: t('Ah sì, adesso la vedo. Grazie mille!', 'Ach ja, jetzt sehe ich es auch. Vielen Dank!', 'Ah, sí, ya la veo. ¡Muchas gracias!'),
        out: { kind: 'look', who: 'rider', x: 0.38, y: 0.48, s: 0.66, sees: 'lantern', dir: 'right', sound: 'soft_talk' } },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'guze', expr: 'happy' },
      { type: 'rule', who: 'guze', expr: 'neutral',
        rule: L(
          t('Anche quando fai una domanda sul futuro, cambi la fine del verbo: Quando *arriverà* il treno?', 'Auch wenn du nach der Zukunft fragst, änderst du das Ende vom Verb: Quando *arriverà* il treno?', 'También cuando preguntas por el futuro, cambias el final del verbo: Quando *arriverà* il treno?'),
          t('Quando fai una domanda sul futuro, *werden* sta subito dopo la parola interrogativa: Wann *wird* der Zug *ankommen*?', 'Wenn du nach der Zukunft fragst, steht *werden* gleich nach dem Fragewort: Wann *wird* der Zug *ankommen*?', 'Cuando preguntas por el futuro, *werden* va justo después de la palabra interrogativa: Wann *wird* der Zug *ankommen*?'),
          t('Quando fai una domanda sul futuro, usi *ir a* e l\'infinito: ¿Cuándo *va a llegar* el tren?', 'Wenn du nach der Zukunft fragst, nimmst du *ir a* und die Grundform: ¿Cuándo *va a llegar* el tren?', 'Cuando preguntas por el futuro, usas *ir a* y el infinitivo: ¿Cuándo *va a llegar* el tren?')),
        ex: [
          t('Dopodomani *partirà* l\'astronave.', 'Übermorgen *wird* das Raumschiff *starten*.', 'Pasado mañana *va a salir* la nave espacial.'),
          t('La data *sarà* sullo schermo.', 'Das Datum *wird* auf dem Bildschirm *stehen*.', 'La fecha *va a estar* en la pantalla.'),
          t('Quando *tornerai* a casa?', 'Wann *wirst* du nach Hause *kommen*?', '¿Cuándo *vas a volver* a casa?')] },
      { type: 'check', who: 'guze', expr: 'neutral', line: t('Quando arriverà la tua amica?', 'Wann wird deine Freundin ankommen?', '¿Cuándo va a llegar tu amiga?'),
        options: [
          { ok: true, t: t('*Arriverà* dopodomani.', 'Sie *wird* übermorgen *ankommen*.', '*Va a llegar* pasado mañana.'),
            re: { expr: 'happy', line: t('Giusto! Allora puoi preparare la sua camera.', 'Richtig! Dann kannst du ja schon mal ihr Zimmer fertig machen.', '¡Correcto! Entonces ya puedes preparar su habitación.') } },
          { t: t('*Arriverò* dopodomani.', 'Ich *werde* übermorgen *ankommen*.', '*Voy a llegar* pasado mañana.'),
            re: { expr: 'neutral', line: L(
              t('Così parli di te. La domanda però è sulla tua amica: *arriverà*.', 'So sprichst du von dir selbst. Die Frage ist aber, wann deine Freundin kommt: *arriverà*.', 'Así hablas de ti. Pero la pregunta es sobre tu amiga: *arriverà*.'),
              t('Così parli di te. La domanda però è sulla tua amica: sie *wird ankommen*.', 'So sprichst du von dir selbst. Die Frage ist aber, wann deine Freundin kommt: sie *wird ankommen*.', 'Así hablas de ti. Pero la pregunta es sobre tu amiga: sie *wird ankommen*.'),
              t('Così parli di te. La domanda però è sulla tua amica: *va a llegar*.', 'So sprichst du von dir selbst. Die Frage ist aber, wann deine Freundin kommt: *va a llegar*.', 'Así hablas de ti. Pero la pregunta es sobre tu amiga: *va a llegar*.')) } },
          { t: t('*È arrivata* l\'altro ieri.', 'Sie *ist* vorgestern *angekommen*.', '*Llegó* anteayer.'), re: { expr: 'neutral', line: notPast('arriverà', 'sie wird ankommen', 'va a llegar') } }],
        why: L(
          t('Parli della tua amica e del futuro: *arriverà*.', 'Du sprichst von deiner Freundin und von der Zukunft: *arriverà*.', 'Hablas de tu amiga y del futuro: *arriverà*.'),
          t('Parli della tua amica e del futuro: sie *wird ankommen*.', 'Du sprichst von deiner Freundin und von der Zukunft: sie *wird ankommen*.', 'Hablas de tu amiga y del futuro: sie *wird ankommen*.'),
          t('Parli della tua amica e del futuro: *va a llegar*.', 'Du sprichst von deiner Freundin und von der Zukunft: *va a llegar*.', 'Hablas de tu amiga y del futuro: *va a llegar*.')) }
    ]
  };

  var GIARDINIERE = { base: 'pescatore', name: T('IL ROBOT GIARDINIERE', 'DER GÄRTNERROBOTER', 'EL ROBOT JARDINERO'), col: '#ffd98a', skin: '#a9b09a', hair: '#a9b09a', hairStyle: 'bald', beard: 'none', hat: 'straw', glasses: 'none', outfit: 'overalls', top: '#55683f', bottom: '#4a4a3a', accent: '#d9b35a', metal: 1, glow: '#ffd27a', age: 0.6, tall: 1.05 };
  // ================================================================ 68 · the last seed
  E.serra_robot = {
    title: t('L\'ultimo seme', 'Der letzte Samen', 'La última semilla'),
    set: 'serra', time: 'night', tone: 'warm', weather: 'fog', score: 'home',
    cast: { giardiniere: GIARDINIERE },
    words: ['la serra', 'il pannello solare', 'lo scienziato', 'l\'antenato', 'per sempre'],
    pics: { 'la serra': '🌿', 'il pannello solare': '🔆', 'lo scienziato': '🧑‍🔬', 'l\'antenato': '🌳', 'per sempre': '♾️' },
    shots: [
      // black desert, far away one glass house that glows like a lamp, the rider a dot
      { type: 'wide', size: 'ews', set: 'futuro', vista: 'dunes', time: 'night', mono: 'orange', sil: 0.9, titans: [{ id: 'hand', x: 0.6, s: 0.8, haze: 0.6 }], angle: 'low', focus: 'deep', move: 'push', d: 4, why: 'orange desert, one giant stone hand, he is tiny', ride: { from: -0.7, to: -0.35 },
         },
      { type: 'wide', size: 'ws', angle: 'eye', focus: 'deep', move: 'static', who: 'rider', expr: 'neutral', why: 'green under glass', chars: [p('rider', -0.5, 'giardiniere', 'neutral', 0.4, 'wave', { enter: 'left' }), p('giardiniere', 0.35, 'rider', 'neutral', 0.4)],
        line: t('Buonasera! Sto cercando la strada per Gozo. Mi può aiutare?', 'Guten Abend! Ich suche den Weg nach Gozo. Können Sie mir vielleicht helfen?', '¡Buenas noches! Busco el camino a Gozo. ¿Me puede ayudar?'),
        who2: 'giardiniere', line2: t('Certo, ma parla piano, per favore. Il mio ultimo seme sta dormendo.', 'Klar, aber sprich bitte leise. Mein letzter Samen schläft gerade.', 'Claro, pero habla bajito, por favor. Mi última semilla está durmiendo.') },
      { type: 'insert', size: 'cu', frame: 'insert', angle: 'eye', move: 'push', prop: '🪴', who: 'rider', why: 'the last seed under a glass bell',
        line: t('Che carino! E che albero diventerà?', 'Ach, wie niedlich! Was für ein Baum wird das mal?', '¡Qué bonita! ¿Y qué árbol va a ser?') },
      // the great moment: a memory of light, one huge green tree over a small house, the desert behind it
      { type: 'wide', size: 'ews', set: 'desert', time: 'golden', angle: 'low', focus: 'deep', move: 'crane', weather: 'none', who: 'giardiniere', voice: true, expr: 'happy', score: 'nonna', why: 'the old tree in the sun', props: [{ id: '🌳', x: 0.25, s: 6 }],
        line: t('Uno bellissimo. L\'ultimo era a Malta, mille anni fa, nel giardino di una certa Nonna Carmela.', 'Ein wunderschöner. Der letzte stand vor tausend Jahren auf Malta, im Garten von einer Nonna Carmela.', 'Uno precioso. El último estaba en Malta hace mil años, en el jardín de una tal Nonna Carmela.') },
      { type: 'close', size: 'mcu', move: 'static', who: 'rider', expr: 'shocked', k: 0.4, why: 'that is my Nonna', chars: [p('rider', -0.2, 'right', 'shocked', 0.4)],
        line: t('Ma è la mia Nonna! Purtroppo il suo albero è bruciato in battaglia.', 'Das ist ja meine Nonna! Ihr Baum ist leider bei einem Kampf verbrannt.', '¡Pero si es mi Nonna! Por desgracia, su árbol se quemó en una batalla.') },
      { type: 'two', size: 'cowboy', angle: 'eye', move: 'static', who: 'giardiniere', expr: 'happy', k: 0.5, why: 'he gives the seed away', chars: [p('rider', -0.42, 'giardiniere', 'happy', 0.6, 'reach'), p('giardiniere', 0.42, 'rider', 'happy', 0.5, 'hold')], props: [{ id: '🪴', by: 'giardiniere', s: 0.8 }],
        line: t('Allora portale questo seme. Da lei crescerà meglio che qui.', 'Dann nimm den Samen mit. Bei ihr wächst er bestimmt besser als hier.', 'Entonces llévale esta semilla. Con ella crecerá mejor que aquí.'),
        who2: 'rider', line2: t('Davvero? Grazie mille, sarà felicissima!', 'Wirklich? Vielen Dank, sie wird sich riesig freuen!', '¿De verdad? ¡Muchas gracias, se va a poner contentísima!') },
      // the glass door opens: behind the desert an island under a dome of light
      { type: 'wide', size: 'ews', set: 'futuro', time: 'golden', vista: 'leap', sil: 0.95, angle: 'low', focus: 'deep', move: 'pull', who: 'giardiniere', voice: true, expr: 'neutral', score: 'mystery', why: 'the last cliff of Malta, across the empty channel the cliff of Gozo', chars: [p('rider', -0.45, 'right', 'determined', 0.4, 'idle', { s: 0.45, behind: true }), p('giardiniere', -0.25, 'right', 'neutral', 0.4, 'point', { s: 0.45 })],
        line: t('Gozo è quell\'isola laggiù. Ci vive solo un vecchio orologiaio.', 'Die Insel da hinten ist Gozo. Dort wohnt nur noch ein alter Uhrmacher.', 'Aquella isla es Gozo. Allí solo vive un viejo relojero.'),
        who2: 'rider', line2: t('È proprio lui che cerco. Arrivederci!', 'Genau den suche ich. Auf Wiedersehen!', 'Es justo a quien busco. ¡Hasta la vista!'),
         },
      // both cliffs, the channel between them is empty: the ride ends here with the great leap
      { type: 'wide', size: 'ews', set: 'futuro', time: 'golden', vista: 'leap', angle: 'low', focus: 'deep', move: 'pull', d: 3.6, score: 'silence', sil: 0.95, ride: { from: -0.75, to: -0.45 }, why: 'he rides to the edge, the gap before him, no way round' },
      // ---------------- the lesson, after the film
      { type: 'words', who: 'nonna', expr: 'happy' },
      { type: 'rule', who: 'nonna', expr: 'happy',
        rule: L(
          t('Quando dici con gentilezza che cosa vuoi, usi *vorrei*: *Vorrei* bere un caffè.', 'Wenn du höflich sagst, was du willst, nimmst du *vorrei*: *Vorrei* bere un caffè.', 'Cuando dices con educación lo que quieres, usas *vorrei*: *Vorrei* bere un caffè.'),
          t('Quando dici con gentilezza che cosa vuoi, usi *möchte* e metti il verbo alla fine: Ich *möchte* Kaffee *trinken*.', 'Wenn du höflich sagst, was du willst, nimmst du *möchte*, und das andere Verb steht am Ende: Ich *möchte* Kaffee *trinken*.', 'Cuando dices con educación lo que quieres, usas *möchte* y pones el verbo al final: Ich *möchte* Kaffee *trinken*.'),
          t('Quando dici con gentilezza che cosa vuoi, usi *me gustaría*: *Me gustaría* tomar un café.', 'Wenn du höflich sagst, was du willst, nimmst du *me gustaría*: *Me gustaría* tomar un café.', 'Cuando dices con educación lo que quieres, usas *me gustaría*: *Me gustaría* tomar un café.')),
        ex: [
          t('*Vorrei* visitare la serra.', 'Ich *möchte* das Gewächshaus *besuchen*.', '*Me gustaría* visitar el invernadero.'),
          t('Mia sorella *vorrebbe* diventare scienziata.', 'Meine Schwester *möchte* Wissenschaftlerin *werden*.', 'A mi hermana *le gustaría* ser científica.'),
          t('*Vorremmo* restare qui per sempre.', 'Wir *möchten* für immer hier *bleiben*.', '*Nos gustaría* quedarnos aquí para siempre.')] },
      { type: 'check', who: 'nonna', expr: 'neutral', line: t('Che cosa vorresti bere?', 'Was möchtest du trinken?', '¿Qué te gustaría beber?'),
        options: [
          { ok: true, t: t('*Vorrei* un succo d\'arancia, per favore.', 'Ich *möchte* bitte einen Orangensaft.', '*Me gustaría* tomar un zumo de naranja, por favor.'),
            re: { expr: 'happy', line: t('Giusto! Te lo porto subito, tesoro.', 'Richtig! Den bringe ich dir sofort, mein Schatz.', '¡Correcto! Te lo traigo enseguida, cariño.') } },
          { t: t('*Vorrebbero* un succo d\'arancia, per favore.', 'Sie *möchten* bitte einen Orangensaft.', '*Les gustaría* tomar un zumo de naranja, por favor.'), re: { expr: 'neutral', line: notYou('vorrei', 'ich möchte', 'me gustaría') } },
          { t: L(t('*Vorro* un succo d\'arancia, per favore.', 'Ich möchte bitte einen Orangensaft.', 'Me gustaría tomar un zumo de naranja, por favor.'), t('Vorrei un succo d\'arancia, per favore.', 'Ich *möchten* bitte einen Orangensaft.', 'Me gustaría tomar un zumo de naranja, por favor.'), t('Vorrei un succo d\'arancia, per favore.', 'Ich möchte bitte einen Orangensaft.', '*Yo gustaría* tomar un zumo de naranja, por favor.')),
            re: { expr: 'neutral', line: L(
              t('Quasi! La forma giusta finisce in «-ei»: *vorrei*.', 'Fast! Die richtige Form endet auf „-ei“: *vorrei*.', '¡Casi! La forma correcta termina en «-ei»: *vorrei*.'),
              t('Quasi! Con «ich» il verbo finisce in «-e»: ich *möchte*.', 'Fast! Bei „ich“ endet das Verb auf „-e“: ich *möchte*.', '¡Casi! Con «ich» el verbo termina en «-e»: ich *möchte*.'),
              t('Quasi! Si dice come «me gusta»: *me gustaría*.', 'Fast! Man sagt es wie „me gusta“: *me gustaría*.', '¡Casi! Se dice como «me gusta»: *me gustaría*.')) } }],
        why: L(
          t('Dici con gentilezza che cosa vuoi tu: *vorrei*.', 'Du sagst höflich, was du selbst willst: *vorrei*.', 'Dices con educación lo que quieres tú: *vorrei*.'),
          t('Dici con gentilezza che cosa vuoi tu: ich *möchte*.', 'Du sagst höflich, was du selbst willst: ich *möchte*.', 'Dices con educación lo que quieres tú: ich *möchte*.'),
          t('Dici con gentilezza che cosa vuoi tu: *me gustaría*.', 'Du sagst höflich, was du selbst willst: *me gustaría*.', 'Dices con educación lo que quieres tú: *me gustaría*.')) }
    ]
  };

  // the older engine knows `cam` but not `move`: the same movement under the old name (a `move` always wins)
  var CAM = { static: 'still', push: 'push', pull: 'pull', tiltup: 'up', tiltdown: 'down', zoom: 'crash', hand: 'hand', crane: 'up', drone: 'pull', arc: 'push' };
  function old(list) {
    (list || []).forEach(function (s) {
      if (s.move && !s.cam) s.cam = CAM[s.move] || (s.dir === 'left' ? 'left' : 'right');
      (s.options || []).forEach(function (o) { old(o.then); });
    });
  }
  ['sant_elmo_1565', 'accampamento_marsa', 'birgu_1565', 'catena_porto', 'torre_assedio', 'sliema_3000', 'autostrada_magnetica', 'serra_robot'].forEach(function (id) { if (E[id]) old(E[id].shots); });
})();
