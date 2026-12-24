/* story-w2.js: episodes of levels 31-45 (lascaris … ruggine_madre), world 2: stop the rust under the ground.
   Data only: RB.storyEpisodes[levelId]. Format: w4/story-room/STAGE.md, story and style: w4/STORY-SIMPLE.md. One straight film without choices; the lesson (K) is always at the end of `shots`.
   t(it, de, es) = one text. l([it, de], [de, it], [es, de]) = a text of its own for every LEARNED language (main line, help line): a wrong form is wrong only in the learned language. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : global, RB = root.RB = root.RB || {};
  var E = RB.storyEpisodes = RB.storyEpisodes || {};

  function t(it, de, es) { return { it: it, de: de, es: es }; }
  function l(i, d, e) { return { L: { it: { it: i[0], de: i[1], es: e[0] }, de: { it: d[1], de: d[0], es: e[0] }, es: { it: i[0], de: e[1], es: e[0] } } }; }
  function C(id, x, expr, k, more) { var o = { id: id, x: x, expr: expr, k: k }, q; for (q in more || {}) o[q] = more[q]; return o; }
  function R(x, expr, k, more) { return C('rider', x, expr, k, more); }
  // the lesson after the film: words, rule with three examples, one question. good = the right answer, w1 / w2 = [wrong answer, short explanation]
  function K(rule, ex, q, good, w1, w2, why) {
    return [{ type: 'words', who: 'guze' }, { type: 'rule', who: 'guze', expr: 'neutral', k: 0.4, rule: rule, ex: ex },
      { type: 'check', who: 'guze', expr: 'neutral', k: 0.4, line: q, options: [{ ok: true, t: good, re: { expr: 'happy', k: 0.5, line: t('Esatto!', 'Genau!', '¡Exacto!') } },
        { t: w1[0], re: { expr: 'neutral', k: 0.4, line: w1[1] } }, { t: w2[0], re: { expr: 'neutral', k: 0.4, line: w2[1] } }], why: why }];
  }
  function V(id, x) { return { id: id, x: x || 3, s: 0.3 }; }                         // a voice only: its radio stands outside the picture
  // the shared picture of two scenes (LINKS.md); what = shape name, 'prop:bike' or 'who:rider'
  function J(kind, link, what, x, y, s, dir, colour, sound, sees) {
    var o = { kind: kind, link: link, x: x, y: y, s: s, dir: dir, colour: colour, sound: sound }, p = what.split(':');
    if (p[1]) o[p[0]] = p[1]; else o.shape = what;
    if (sees) o.sees = sees;
    return o;
  }

  // voices without a body: the set (or an old telephone) stands in for them
  var GUZE_R = { base: 'radio', name: t('ĠUŻÈ (RADIO)', 'ĠUŻÈ (RADIO)', 'ĠUŻÈ (RADIO)'), col: '#7df9ff' };
  var NONNA_R = { base: 'radio', name: t('NONNA (RADIO)', 'NONNA (RADIO)', 'NONNA (RADIO)'), col: '#ffd27a' };
  var GUZE_T = { base: 'radio', name: t('ĠUŻÈ (AL TELEFONO)', 'ĠUŻÈ (AM TELEFON)', 'ĠUŻÈ (AL TELÉFONO)'), col: '#7df9ff' };
  var MILA_T = { base: 'radio', name: t('MILA (AL TELEFONO)', 'MILA (AM TELEFON)', 'MILA (AL TELÉFONO)'), col: '#f2c230' };      // the real sister
  var VOCE = { base: 'radio', name: t('LA VOCE', 'DIE STIMME', 'LA VOZ'), col: '#e08a4a' };      // the rust, it sounds like Mila

  // ================================================================= 31 LASCARIS · sottoterra · passato_prossimo
  E.lascaris = {
    title: t('Il telefono nel rifugio', 'Das Telefon im Bunker', 'El teléfono del refugio'),
    set: 'mine', time: 'dark', tone: 'warm', score: 'mystery',
    cast: { voce: MILA_T, gt: GUZE_T },
    words: ['il buio', 'la lampada', 'accendere', 'in fondo', 'sotterraneo'],
    pics: { 'il buio': '🌑', 'la lampada': 'lantern', 'accendere': '💡', 'in fondo': '🕳️', 'sotterraneo': '🪜' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'hall', angle: 'high', move: 'crane', d: 2.8, weather: 'dust', ride: { from: -0.75, to: -0.35 }, props: [{ id: 'phone', x: 0.2, y: 0.04, s: 1.6 }, { id: 'lantern', x: 0.34, y: 0.06, s: 1.4 }], why: 'tiny in a huge bunker, a phone rings',
         },
      { type: 'insert', size: 'ecu', frame: 'insert', move: 'static', prop: 'phone', sfx: 'radio', who: 'gt',
        line: t('Campione, finalmente rispondi! Sei caduto nel vecchio rifugio sotterraneo, proprio sotto Valletta.', 'Champion, endlich gehst du ran! Du bist in den alten Bunker unter Valletta gefallen.', '¡Campeón, por fin contestas! Te has caído en el viejo refugio subterráneo, debajo de La Valeta.'), why: 'where he is' },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.2, 'happy', 0.6, { pose: 'phone', look: 'right' })], props: [{ id: 'bike', x: -0.6 }, { id: 'lantern', x: 0.3, y: 0.1, s: 0.9 }], who: 'rider',
        line: t('Sto bene. Senti, il telefono funziona di nuovo! Chiamo subito mia sorella!', 'Mir geht\'s gut. Moment, das Telefon funktioniert ja wieder! Dann rufe ich gleich meine Schwester an!', 'Estoy bien. ¡Oye, el teléfono funciona otra vez! ¡Voy a llamar ahora mismo a mi hermana!'), why: 'he can call Mila' },
      { type: 'insert', size: 'ecu', frame: 'insert', move: 'push', score: 'silence', prop: 'phone', who: 'voce',
        line: t('Pronto, sono Mila. Chi parla? Pronto? Non sento nien…', 'Hallo, hier ist Mila. Wer ist denn da? Hallo? Ich höre nich…', '¿Diga? Soy Mila. ¿Quién es? ¿Hola? No oigo na…'), why: 'his sister answers' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', expr: 'sad', k: 0.6, pose: 'phone', look: 'right',
        line: t('Mila, sono io! Mi senti? Oh no, *è caduta* la linea.', 'Mila, ich bin\'s! Hörst du mich? Oh nein, jetzt ist die Leitung tot.', '¡Mila, soy yo! ¿Me oyes? Oh, no, *se ha cortado* la línea.'), why: 'the line is dead' },
      { vista: 'place', type: 'wide', size: 'ws', move: 'static', score: 'mystery', chars: [R(-0.45, 'worried', 0.4, { look: 'melita' }), C('melita', 0.3, 'neutral', 0.4, { enter: 'right', look: 'rider' })], props: [{ id: 'lantern', by: 'melita', hand: 'n', s: 0.6 }], who: 'melita',
        line: t('Purtroppo il cavo *si è rotto* di nuovo. Sono io, Melita, dalla biblioteca di Valletta.', 'Das Kabel ist leider schon wieder kaputt. Ich bin es, Melita, aus der Bibliothek in Valletta.', 'Por desgracia, el cable *se ha roto* otra vez. Soy yo, Melita, de la biblioteca de La Valeta.'), why: 'somebody knows more' },
      { mono: 'red', type: 'wide', size: 'ews', angle: 'low', move: 'pan', score: 'wonder', hit: 'boom', weather: 'embers', chars: [R(-0.5, 'shocked', 0.4, { look: 'up' }), C('melita', -0.36, 'worried', 0.4, { pose: 'point', look: 'up' })], who: 'melita',
        line: t('Vede il cavo lassù? La ruggine lo sta mangiando, e viene dal profondo della terra.', 'Sehen Sie das Kabel da oben? Der Rost frisst es auf, und er kommt von ganz unten.', '¿Ve el cable ahí arriba? El óxido se lo está comiendo, y viene de lo más profundo.'), why: 'the giant cable, eaten by rust' },
      { type: 'medium', size: 'ms', move: 'static', chars: [R(-0.3, 'determined', 0.6, { look: 'right' })], who: 'rider',
        line: t('Allora scendo io e la fermo, se no Malta resta di nuovo senza luce! Da dove passo?', 'Dann fahre ich runter und stoppe ihn, sonst hat Malta bald wieder kein Licht! Wo geht es lang?', '¡Entonces bajo yo y lo paro, o Malta se queda otra vez sin luz! ¿Por dónde voy?'), why: 'he decides' },
      { vista: 'place', type: 'wide', size: 'ws', move: 'static', chars: [R(-0.5, 'neutral', 0.4, { look: 'melita' }), C('melita', -0.1, 'happy', 0.4, { pose: 'point', look: 'right' })], props: [{ id: 'bike', x: -0.72 }, { id: 'lantern', x: 0.7, y: 0.1, s: 0.7 }], who: 'melita',
        line: t('Prenda il vecchio tunnel della ferrovia. Comincia proprio là in fondo.', 'Nehmen Sie den alten Eisenbahntunnel. Der fängt gleich da hinten an.', 'Vaya por el viejo túnel del tren. Empieza ahí mismo, al fondo.'), why: 'the next place' },
      { type: 'wide', size: 'ews', move: 'track', d: 2.2, weather: 'dust', props: [{ id: 'bike', x: -0.7, go: { x: 0.9 }, rider: true }], why: 'off into the dark tunnel',
         }
    ].concat(K(
      l(['Quando racconti che cosa è successo, usi *ho* o *sono* e il participio: *Ho chiamato* Mila.', 'Wenn du erzählst, was passiert ist, nimmst du *ho* oder *sono* und das Partizip: *Ho chiamato* Mila.'],
        ['Wenn du erzählst, was passiert ist, nimmst du *haben* und das Partizip, bei Bewegung aber *sein*.', 'Quando racconti che cosa è successo, usi *haben* e il participio, ma con il movimento *sein*.'],
        ['Cuando cuentas lo que ha pasado hoy, usas *he*, *has*, *ha* y el participio: *He comido*.', 'Wenn du erzählst, was heute passiert ist, nimmst du *he*, *has*, *ha* und das Partizip: *He comido*.']),
      [t('Oggi *ho chiamato* mia sorella.', 'Heute *habe* ich meine Schwester *angerufen*.', 'Hoy *he llamado* a mi hermana.'),
        t('*Sono andato* a Gozo in bici.', 'Ich *bin* mit dem Rad nach Gozo *gefahren*.', '*He ido* a Gozo en bici.'),
        t('Puoi accendere la lampada? L\'*ho messa* qui.', 'Mach bitte die Lampe an, ich *habe* sie hier *hingestellt*.', '¿Puedes encender la lámpara? La *he puesto* aquí.')],
      t('Dove *sei andato* oggi?', 'Wohin *bist* du heute *gefahren*?', '¿Adónde *has ido* hoy?'),
      t('*Sono andato* a Valletta con la bici.', 'Ich *bin* mit dem Rad nach Valletta *gefahren*.', '*He ido* a La Valeta en bici.'),
      [l(['*Ho andato* a Valletta con la bici.', 'Ich bin mit dem Rad nach Valletta gefahren.'], ['Ich *habe* mit dem Rad nach Valletta *gefahren*.', 'Sono andato a Valletta con la bici.'], ['*Soy ido* a La Valeta en bici.', 'Ich bin mit dem Rad nach Valletta gefahren.']),
        l(['Con *andare* usi *essere*: *sono andato*.', 'Bei *andare* nimmst du *essere*: *sono andato*.'], ['*Fahren* ist eine Bewegung, deshalb nimmst du *sein*: Ich *bin gefahren*.', '*Fahren* è un movimento, quindi usi *sein*: Ich *bin gefahren*.'], ['En español usas siempre *haber*: *he ido*.', 'Im Spanischen nimmst du immer *haber*: *he ido*.'])],
      [t('Domani *vado* a Valletta con la bici.', 'Morgen *fahre* ich mit dem Rad nach Valletta.', 'Mañana *voy* a La Valeta en bici.'),
        t('Così parli di domani. La domanda è dove sei andato oggi.', 'So sprichst du von morgen. Gefragt ist, wohin du heute gefahren bist.', 'Así hablas de mañana. La pregunta es adónde has ido hoy.')],
      l(['*Andare* vuole *essere*: *sono andato*.', '*Andare* braucht *essere*: *sono andato*.'], ['*Fahren* braucht *sein*, und das Partizip steht am Ende.', '*Fahren* vuole *sein*, e il participio va alla fine.'], ['*He* y el participio de *ir*: *he ido*.', '*He* und das Partizip von *ir*: *he ido*.'])))
  };

  // ================================================================= 32 FERROVIA FLORIANA · sottoterra · imperfetto
  E.ferrovia_floriana = {
    title: t('Il treno della domenica', 'Der Sonntagszug', 'El tren del domingo'),
    set: 'mine', time: 'dark', tone: 'warm',
    cast: { bahn: { base: 'cavaliere_vecchio', name: t('IL FERROVIERE', 'DER BAHNWÄRTER', 'EL FERROVIARIO'), col: '#ffd27a', hair: '#e4ddd0', hairStyle: 'short', beard: 'moustache', hat: 'cap', glasses: 'round', outfit: 'uniform', top: '#2c3a4c', bottom: '#20262e', accent: '#c4703a', build: 0.95, tall: 1, age: 0.9 } },
    words: ['il treno', 'il binario', 'il carbone', 'il vagone', 'la locomotiva'],
    pics: { 'il treno': '🚂', 'il binario': '🛤️', 'il carbone': 'stone', 'il vagone': '🚃', 'la locomotiva': 'engine' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'hall', angle: 'low', move: 'push', d: 2.9, weather: 'dust', props: [{ id: 'bike', x: -0.5, go: { x: -0.2 }, rider: true }], why: 'tiny in the old railway tunnel',
         },
      { vista: 'place', type: 'wide', size: 'ws', move: 'track', props: [{ id: 'bike', x: -0.3, go: { x: 0.1 }, rider: true }, { id: 'rust', x: 0.5, y: 0.02, s: 1.6 }, { id: 'rust', x: -0.7, y: 0.02, s: 1.2 }], who: 'rider', chars: [V('rider')],
        line: t('Questo dev\'essere il vecchio tunnel del treno. Anche sui binari c\'è ruggine dappertutto!', 'Das muss der alte Eisenbahntunnel sein. Sogar die Gleise sind voller Rost!', 'Este tiene que ser el viejo túnel del tren. ¡Hasta las vías están llenas de óxido!'), why: 'the rust is here too' },
      { type: 'wide', size: 'ws', angle: 'low', move: 'static', chars: [R(-0.5, 'shocked', 0.4, { look: 'bahn' }), C('bahn', 0.36, 'determined', 0.4, { pose: 'reach', look: 'rider' })], props: [{ id: 'bike', x: -0.72 }, { id: 'barrier', x: 0.1, y: 0, s: 2.2 }, { id: 'lantern', by: 'bahn', hand: 'n', s: 0.6 }], who: 'bahn',
        line: t('Alt, di qui non si passa! Sono il ferroviere, e la linea è chiusa.', 'Halt, hier dürfen Sie nicht durch! Ich bin der Bahnwärter, und die Strecke ist gesperrt.', '¡Alto, por aquí no se pasa! Soy el ferroviario, y la línea está cerrada.'), why: 'a closed barrier' },
      { type: 'two', size: 'ms', move: 'static', chars: [R(-0.4, 'neutral', 0.4, { look: 'bahn' }), C('bahn', 0.36, 'sad', 0.4, { look: 'rider' })], who: 'rider',
        line: t('Qui però non passa più nessun treno, no?', 'Hier fährt doch gar kein Zug mehr, oder?', 'Pero si por aquí ya no pasa ningún tren, ¿no?'),
        who2: 'bahn', expr2: 'sad', k2: 0.5, line2: t('No, da tanti anni. Una volta *passava* un treno ogni domenica.', 'Nein, schon lange nicht mehr. Früher *fuhr* hier jeden Sonntag ein Zug.', 'No, desde hace muchos años. Antes *pasaba* un tren todos los domingos.'), why: 'he misses his train' },
      { type: 'wide', size: 'ews', vista: 'place', props: [{ id: 'train_people', x: 0.6, y: 0.03, s: 8.4, go: { x: 0.1 } }], mono: 'gold', focus: 'soft', move: 'pan', score: 'wonder', chars: [V('bahn')], who: 'bahn',
        line: t('I vagoni *erano* sempre pieni, e i bambini *salutavano* dal finestrino.', 'Die Waggons *waren* immer voll, und die Kinder *winkten* aus dem Fenster.', 'Los vagones *iban* siempre llenos, y los niños *saludaban* por la ventanilla.'), why: 'the train as he remembers it' },
      { type: 'medium', size: 'ms', move: 'static', chars: [R(-0.3, 'happy', 0.4, { look: 'right' })], who: 'rider',
        line: t('Ci sarei salito volentieri! Mi fa passare? Devo fermare la ruggine laggiù.', 'Da wäre ich gern mitgefahren! Lassen Sie mich durch? Ich muss den Rost da unten stoppen.', '¡Me habría encantado subir! ¿Me deja pasar? Tengo que parar el óxido ahí abajo.'), why: 'he asks nicely' },
      { vista: 'place', type: 'wide', size: 'ws', move: 'static', chars: [R(-0.5, 'happy', 0.4, { look: 'bahn' }), C('bahn', 0.4, 'happy', 0.5, { pose: 'point', look: 'right' })], props: [{ id: 'bike', x: -0.7 }], who: 'bahn',
        line: t('La ruggine? Quella mi mangia i binari! Vada, vada, e segua sempre i binari.', 'Den Rost? Der frisst mir ja die Gleise weg! Na los, fahren Sie immer den Gleisen nach.', '¿El óxido? ¡Ese se me come las vías! Venga, pase, y siga siempre las vías.'), why: 'the barrier opens' },
      { type: 'wide', size: 'ws', move: 'pan', chars: [C('bahn', -0.5, 'happy', 0.4, { pose: 'wave', look: 'right' }), V('rider')], props: [{ id: 'bike', x: -0.1, go: { x: 0.5 }, rider: true }], who: 'rider',
        line: t('Grazie mille! Dove arrivo, poi?', 'Vielen Dank! Wo komme ich denn da raus?', '¡Muchas gracias! ¿Adónde llevan?'),
        who2: 'bahn', line2: t('Sotto la chiesa di Mosta, nei vecchi rifugi della guerra!', 'Unter der Kirche von Mosta, in den alten Schutzräumen aus dem Krieg!', '¡A los viejos refugios de la guerra, debajo de la iglesia de Mosta!'), why: 'the next place' },
      { type: 'wide', size: 'ews', move: 'pull', d: 2.6, props: [{ id: 'bike', x: -0.35, go: { x: 0 }, rider: true }], why: 'a small light on endless rails',
        out: J('sound', 'bike', 'prop:bike', 0.5, 0.75, 0.18, 'right', '#1b1411', 'whistle_two') }
    ].concat(K(
      l(['Quando racconti com\'era una volta, o che cosa facevi sempre, usi l\'imperfetto: *andavo*.', 'Wenn du erzählst, wie es früher war oder was du immer gemacht hast, nimmst du das Imperfetto: *andavo*.'],
        ['Wenn du eine Geschichte von früher erzählst, nimmst du oft das Präteritum: *war*, *hatte*, *fuhr*.', 'Quando racconti una storia del passato, usi spesso il Präteritum: *war*, *hatte*, *fuhr*.'],
        ['Cuando cuentas cómo era algo antes o qué hacías siempre, usas el imperfecto: *iba*.', 'Wenn du erzählst, wie es früher war oder was du immer gemacht hast, nimmst du das Imperfecto: *iba*.']),
      [t('Da bambino *prendevo* spesso il treno.', 'Als Kind *fuhr* ich oft mit dem Zug.', 'De niño *iba* mucho en tren.'),
        t('La domenica i vagoni *erano* pieni.', 'Am Sonntag *waren* die Waggons voll.', 'Los domingos los vagones *iban* llenos.'),
        t('La locomotiva *andava* a carbone.', 'Die Lokomotive *fuhr* mit Kohle.', 'La locomotora *funcionaba* con carbón.')],
      t('Come *andavi* a scuola da bambino?', 'Wie *bist* du als Kind zur Schule *gekommen*?', '¿Cómo *ibas* a la escuela de niño?'),
      t('*Prendevo* sempre il treno.', 'Ich *fuhr* immer mit dem Zug.', 'Siempre *iba* en tren.'),
      [l(['*Prendavo* sempre il treno.', 'Ich fuhr immer mit dem Zug.'], ['Ich *fahrte* immer mit dem Zug.', 'Prendevo sempre il treno.'], ['Siempre *ía* en tren.', 'Ich fuhr immer mit dem Zug.']),
        l(['Il verbo è *prendere*, quindi *-evo*: *prendevo*.', 'Das Verb heißt *prendere*, also *-evo*: *prendevo*.'], ['*Fahren* ist unregelmäßig: Ich *fuhr*.', '*Fahren* è irregolare: Ich *fuhr*.'], ['*Ir* es irregular: yo *iba*.', '*Ir* ist unregelmäßig: yo *iba*.'])],
      [t('*Prendo* sempre il treno.', 'Ich *fahre* immer mit dem Zug.', 'Siempre *voy* en tren.'),
        t('Così parli di oggi. La domanda è com\'era una volta.', 'So sprichst du über heute. Gefragt ist, wie es früher war.', 'Así hablas de hoy. La pregunta es cómo era antes.')],
      l(['Lo facevi sempre, quindi usi l\'imperfetto: *prendevo*.', 'Du hast es immer gemacht, also nimmst du das Imperfetto: *prendevo*.'], ['Das war früher, also nimmst du das Präteritum: *fuhr*.', 'Era una volta, quindi usi il Präteritum: *fuhr*.'], ['Lo hacías siempre, por eso usas el imperfecto: *iba*.', 'Du hast es immer gemacht, also nimmst du das Imperfecto: *iba*.'])))
  };

  // ================================================================= 33 RIFUGI MOSTA · sottoterra · pronomi
  E.rifugi_mosta = {
    title: t('La talpa e la lampada', 'Der Maulwurf und die Lampe', 'El topo y la lámpara'),
    set: 'mine', time: 'dark', tone: 'funny', weather: 'fog',
    cast: { talpa: { base: 'gatto', name: t('LA TALPA DI FERRO', 'DER EISERNE MAULWURF', 'EL TOPO DE HIERRO'), col: '#c9b08a', skin: '#5a4a40', accent: '#a07a5c', metal: 1, glow: '#ffcf6a' } },
    words: ['la talpa', 'il pozzo', 'il rifugio', 'scavare', 'stretto'],
    pics: { 'la talpa': '🐾', 'il pozzo': '🕳️', 'il rifugio': '⛑️', 'scavare': '⛏️', 'stretto': '↔️' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', angle: 'high', move: 'drone', d: 3.4, props: [{ id: 'bike', x: -0.1, go: { x: 0.12 }, rider: true }, { id: 'bench', x: 0.5, y: 0, s: 2 }, { id: 'lantern', x: 0.7, y: 0.05, s: 1.6 }], why: 'an endless shelter from the war',
        'in': J('sound', 'bike', 'prop:bike', 0.5, 0.75, 0.18, 'right', '#1b1411', 'whistle_two') },
      { vista: 'place', type: 'wide', size: 'ws', move: 'crab', chars: [R(-0.3, 'neutral', 0.4, { look: 'right' })], props: [{ id: 'bike', x: -0.55 }, { id: 'bench', x: 0.3, y: 0, s: 1.2 }, { id: 'lantern', x: -0.05, y: 0.08, s: 0.8 }], who: 'rider',
        line: t('Ah, ecco i rifugi di Mosta. In guerra la gente si nascondeva qui.', 'Das sind also die Schutzräume von Mosta. Hier haben sich im Krieg die Leute versteckt.', 'Así que estos son los refugios de Mosta. En la guerra la gente se escondía aquí.'), why: 'where he is' },
      { type: 'wide', size: 'ws', move: 'static', flicker: 0.5, sfx: 'click', chars: [R(-0.3, 'worried', 0.6, { look: 'lantern' })], props: [{ id: 'bike', x: -0.55 }, { id: 'lantern', x: -0.05, y: 0.02, s: 0.8, go: { x: 1.4 } }], who: 'rider',
        line: t('Ehi, dove va la mia lampada? Non vedo più niente!', 'He, wo ist denn meine Lampe hin? Ich sehe ja gar nichts mehr!', '¡Eh! ¿Adónde va mi lámpara? ¡Ya no veo nada!'), why: 'the lamp walks away' },
      { type: 'medium', size: 'ms', angle: 'low', move: 'static', chars: [C('talpa', 0.24, 'happy', 0.5, { look: 'left', s: 1.7 })], props: [{ id: 'lantern', by: 'talpa', x: 0.05, y: 0.12, s: 0.8 }], who: 'talpa',
        line: t('*L\'*ho presa io! Sai, quando scavo non ci vedo bene.', 'Ich habe *sie* mir nur kurz geliehen, weil ich beim Graben so schlecht sehe.', '¡*La* tengo yo! Es que cuando excavo no veo bien.'), why: 'the thief is a mole' },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.45, 'shocked', 0.5, { look: 'talpa' }), C('talpa', 0.35, 'happy', 0.4, { look: 'rider' })], props: [{ id: 'lantern', x: 0.18, y: 0.06, s: 0.9 }], who: 'rider',
        line: t('Una talpa di ferro? E chi ti ha costruita?', 'Ein Maulwurf aus Eisen? Wer hat dich denn gebaut?', '¿Un topo de hierro? ¿Y quién te ha construido?'),
        who2: 'talpa', line2: t('La ruggine, con delle vecchie viti. Ma i cavi non mi piacciono, preferisco scavare.', 'Der Rost, aus alten Schrauben. Kabel schmecken mir aber nicht, ich grabe lieber.', 'El óxido, con tornillos viejos. Pero los cables no me gustan, prefiero excavar.'), why: 'the rust builds animals' },
      { type: 'medium', size: 'mcu', move: 'static', chars: [R(-0.24, 'determined', 0.4, { look: 'right' })], who: 'rider',
        line: t('Allora *mi* ridai la lampada, per favore? Devo scendere e fermare la ruggine.', 'Gibst du *mir* dann bitte die Lampe zurück? Ich muss nach unten und den Rost stoppen.', 'Entonces, ¿*me* devuelves la lámpara, por favor? Tengo que bajar y parar el óxido.'), why: 'he asks for it' },
      { vista: 'cathedral', type: 'wide', size: 'ws', angle: 'low', move: 'push', score: 'wonder', hit: 'boom', weather: 'dust', chars: [R(-0.55, 'shocked', 0.4, { look: 'up' }), C('talpa', 0.05, 'proud', 0.5, { pose: 'point', look: 'right', s: 2.3 })], props: [{ id: 'lantern', x: -0.2, s: 1.2, on: 1 }], who: 'talpa',
        line: t('Certo, *te la* ridò subito. *Ti* mostro anche il mio nuovo tunnel per Birgu!', 'Na klar, hier hast du *sie*. Ich zeige *dir* auch meinen neuen Tunnel nach Birgu!', 'Claro, aquí *la* tienes. ¡También *te* enseño mi túnel nuevo hasta Birgu!'), why: 'a gigantic round tunnel' },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.45, 'happy', 0.5, { look: 'talpa' }), C('talpa', 0.3, 'neutral', 0.4, { look: 'rider' })], props: [{ id: 'bike', x: -0.68 }, { id: 'lantern', by: 'rider', hand: 'n', s: 0.6 }], who: 'rider',
        line: t('*L\'*hai scavato tutto da sola? È enorme!', '*Den* hast du ganz allein gegraben? Der ist ja riesig!', '¿*Lo* has excavado tú solo? ¡Es enorme!'),
        who2: 'talpa', line2: t('Grazie! A Birgu però fai piano, adesso la gente dorme sottoterra.', 'Danke! Sei aber leise in Birgu, da schlafen jetzt viele Leute unter der Erde.', '¡Gracias! En Birgu no hagas ruido, que ahora la gente duerme bajo tierra.'), why: 'the next place' },
      { type: 'wide', size: 'ews', move: 'static', d: 3, score: 'silence', tone: 'eerie', props: [{ id: 'bike', x: -0.5, go: { x: 0.2 }, rider: true }], why: 'into the black mouth of the tunnel',
        out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'held_breath' } }
    ].concat(K(
      l(['Quando non vuoi ripetere una parola, usi un pronome: La lampada? *La* prendo io.', 'Wenn du ein Wort nicht wiederholen willst, nimmst du ein Pronomen: La lampada? *La* prendo io.'],
        ['Wenn du ein Wort nicht wiederholen willst, nimmst du ein Pronomen: Die Lampe? Ich nehme *sie*.', 'Quando non vuoi ripetere una parola, usi un pronome: Die Lampe? Ich nehme *sie*.'],
        ['Cuando no quieres repetir una palabra, usas un pronombre: ¿La lámpara? *La* tengo yo.', 'Wenn du ein Wort nicht wiederholen willst, nimmst du ein Pronomen: ¿La lámpara? *La* tengo yo.']),
      [t('Vedi il pozzo? Sì, *lo* vedo.', 'Siehst du den Brunnen? Ja, ich sehe *ihn*.', '¿Ves el pozo? Sí, *lo* veo.'),
        t('La talpa ha fame, *le* do un po\' di pane.', 'Der Maulwurf hat Hunger, ich gebe *ihm* etwas Brot.', 'El topo tiene hambre, *le* doy un poco de pan.'),
        t('Il rifugio è stretto, ma *lo* conosco bene.', 'Der Schutzraum ist eng, aber ich kenne *ihn* gut.', 'El refugio es estrecho, pero *lo* conozco bien.')],
      t('Hai visto la mia lampada?', 'Hast du meine Lampe gesehen?', '¿Has visto mi lámpara?'),
      t('No, non *la* trovo neanch\'io.', 'Nein, ich finde *sie* auch nicht.', 'No, yo tampoco *la* encuentro.'),
      [l(['No, non *lo* trovo neanch\'io.', 'Nein, ich finde sie auch nicht.'], ['Nein, ich finde *ihn* auch nicht.', 'No, non la trovo neanch\'io.'], ['No, yo tampoco *lo* encuentro.', 'Nein, ich finde sie auch nicht.']),
        l(['*Lampada* è femminile, quindi dici *la*.', '*Lampada* ist weiblich, deshalb sagst du *la*.'], ['Es heißt *die* Lampe, deshalb sagst du *sie*.', 'Si dice *die* Lampe, quindi dici *sie*.'], ['*Lámpara* es femenino, por eso dices *la*.', '*Lámpara* ist weiblich, deshalb sagst du *la*.'])],
      [l(['No, non *le* trovo neanch\'io.', 'Nein, ich finde sie alle auch nicht.'], ['Nein, ich finde *ihr* auch nicht.', 'No, non la trovo neanch\'io.'], ['No, yo tampoco *las* encuentro.', 'Nein, ich finde sie alle auch nicht.']),
        l(['*Le* è per più lampade. Qui è una sola: *la*.', '*Le* sagst du bei mehreren Lampen. Hier ist es nur eine: *la*.'], ['*Ihr* antwortet auf „wem?“. Nach *finden* fragst du „was?“: *sie*.', '*Ihr* risponde a «a chi?». Con *finden* chiedi «che cosa?»: *sie*.'], ['*Las* es para varias lámparas. Aquí hay solo una: *la*.', '*Las* sagst du bei mehreren Lampen. Hier ist es nur eine: *la*.'])],
      l(['La lampada: femminile e una sola, quindi *la*.', 'Die Lampe ist im Italienischen weiblich und nur eine, also *la*.'], ['*Die* Lampe: Aus *die* wird *sie*.', '*Die* Lampe: *die* diventa *sie*.'], ['La lámpara: femenino y solo una, por eso *la*.', 'Die Lampe ist im Spanischen weiblich und nur eine, also *la*.'])))
  };

  // ================================================================= 34 RIFUGI BIRGU · sottoterra · congiuntivo
  E.rifugi_birgu = {
    title: t('Un vecchio nemico aiuta', 'Ein alter Feind hilft', 'Un viejo enemigo ayuda'),
    set: 'mine', time: 'dark', tone: 'warm', score: 'silence',
    words: ['il rifugio', 'la torcia', 'nascosto', 'spegnere'],
    pics: { 'il rifugio': '⛑️', 'la torcia': '🔦', 'nascosto': '🫣', 'spegnere': '🔌' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', angle: 'high', move: 'crane', d: 3.6, chars: [R(-0.55, 'shocked', 0.3, { look: 'right' }), C('ragazzo', -0.1, 'neutral', 0.3, { pose: 'lie' }), C('bambina', 0.2, 'neutral', 0.3, { pose: 'lie' }), C('pescivendola', 0.5, 'neutral', 0.3, { pose: 'lie' })], props: [{ id: 'candle', x: 0.05, y: 0.02, s: 1.4 }, { id: 'candle', x: 0.36, y: 0.02, s: 1.4 }, { id: 'candle', x: 0.7, y: 0.02, s: 1.4 }], why: 'a whole village sleeps under the ground',
        'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'held_breath' } },
      { vista: 'place', type: 'wide', size: 'ws', move: 'static', score: 'home', chars: [R(-0.45, 'worried', 0.3, { look: 'madre' }), C('madre', 0.2, 'neutral', 0.4, { look: 'rider' }), C('bambina', 0.6, 'neutral', 0.3, { pose: 'lie' })], props: [{ id: 'bike', x: -0.7 }, { id: 'candle', x: 0.42, y: 0.04, s: 0.8 }], who: 'madre',
        line: t('Ssst, puoi spegnere la torcia, per favore? I bambini dormono già.', 'Pst, machst du bitte die Taschenlampe aus? Die Kinder schlafen schon.', 'Shh, ¿puedes apagar la linterna, por favor? Los niños ya duermen.'),
        who2: 'rider', line2: t('Oh, mi scusi. Come mai dormite tutti quaggiù?', 'Oh, Entschuldigung. Warum schlaft ihr denn alle hier unten?', 'Ay, perdón. ¿Por qué dormís todos aquí abajo?'), why: 'who they are' },
      { type: 'medium', size: 'ms', move: 'static', chars: [C('madre', 0.26, 'worried', 0.4, { look: 'left' })], who: 'madre',
        line: t('Perché a casa cade ruggine dal soffitto. Questo rifugio invece è ancora pulito.', 'Weil zu Hause überall Rost von der Decke fällt. In diesem Schutzraum ist es noch sauber.', 'Porque en casa cae óxido del techo. Este refugio, en cambio, todavía está limpio.'), why: 'why they are here' },
      { type: 'wide', size: 'ews', move: 'pan', score: 'wonder', chars: [C('capitano', 0.3, 'neutral', 0.4, { pose: 'hold', enter: 'right', look: 'left' }), C('ragazzo', -0.2, 'neutral', 0.3, { pose: 'lie' }), C('pescivendola', 0.02, 'neutral', 0.3, { pose: 'lie' }), V('madre')], props: [{ id: 'crate', by: 'capitano', s: 0.8 }, { id: 'candle', x: -0.34, y: 0.02, s: 1.4 }, { id: 'lantern', x: 0.56, y: 0.05, s: 1.8 }], who: 'madre',
        line: t('Per fortuna c\'è quel signore. Ogni sera ci porta pane e coperte.', 'Zum Glück hilft uns dieser Mann da. Er bringt uns jeden Abend Brot und Decken.', 'Menos mal que está ese señor. Todas las noches nos trae pan y mantas.'), why: 'a big man between the candles' },
      { type: 'close', size: 'cu', move: 'push', who: 'rider', expr: 'shocked', k: 0.6, look: 'right',
        line: t('Ma io La conosco! Lei è il Gran Corsaro, vero?', 'Sie kenne ich doch! Sie sind der Große Korsar, oder?', '¡Pero si yo le conozco! Usted es el Gran Corsario, ¿verdad?'), why: 'he recognises him' },
      { type: 'medium', size: 'ms', angle: 'low', move: 'static', chars: [C('capitano', 0.24, 'sad', 0.4, { look: 'left', pose: 'hold' })], props: [{ id: 'crate', by: 'capitano', s: 0.8 }], who: 'capitano',
        line: t('Non così forte! Sì, lo ero, ma adesso preferisco aiutare la gente.', 'Nicht so laut, bitte! Ja, der war ich mal, aber jetzt möchte ich den Leuten lieber helfen.', '¡No tan alto! Sí, lo era, pero ahora prefiero ayudar a la gente.'), why: 'he has changed' },
      { vista: 'place', type: 'wide', size: 'ws', move: 'static', chars: [R(-0.4, 'happy', 0.5, { look: 'capitano' }), C('capitano', 0.3, 'happy', 0.5, { look: 'rider' })], props: [{ id: 'candle', x: -0.02, y: 0.04, s: 0.8 }, { id: 'crate', x: 0.56, y: 0, s: 1.4 }], who: 'rider',
        line: t('Che bello! Venga a cena da Nonna, vedrà che sarà contenta.', 'Das finde ich toll! Kommen Sie doch mal zu Nonna zum Essen, sie freut sich bestimmt.', '¡Qué bien! Venga a cenar a casa de Nonna, seguro que se alegra.'),
        who2: 'capitano', line2: t('Davvero? Grazie, vengo molto volentieri!', 'Wirklich? Danke, da komme ich sehr gern!', '¿De verdad? ¡Gracias, voy con mucho gusto!'), why: 'he is invited' },
      { type: 'insert', size: 'ecu', frame: 'insert', move: 'static', d: 4, prop: 'ticket', hand: 'capitano', label: t('MDINA', 'MDINA', 'MDINA'), who: 'capitano',
        line: t('Prendi questo vecchio biglietto per Mdina: lì, nel tunnel del treno, il cavo è messo malissimo.', 'Nimm diese alte Fahrkarte nach Mdina. Dort im Zugtunnel ist das Kabel am schlimmsten beschädigt.', 'Toma este viejo billete a Mdina: allí, en el túnel del tren, es donde peor está el cable.'), why: 'the next place',
        out: J('match', 'box', 'prop:ticket', 0.5, 0.5, 0.22, 'still', '#e9d9b0', 'tunnel_wind') }
    ].concat(K(
      l(['Quando vuoi che qualcun altro faccia qualcosa, dici *voglio che* e cambi il verbo: Voglio che tu *torni*.', 'Wenn ein anderer etwas tun soll, sagst du *voglio che* und änderst das Verb: Voglio che tu *torni*.'],
        ['Nach *helfen*, *danken* und *gehören* fragst du „wem?“ und nimmst den Dativ: Ich helfe *dir*.', 'Dopo *helfen*, *danken* e *gehören* chiedi «a chi?» e usi il dativo: Ich helfe *dir*.'],
        ['Cuando quieres algo de otra persona, dices *quiero que* y cambias el verbo: Quiero que *vuelvas*.', 'Wenn ein anderer etwas tun soll, sagst du *quiero que* und änderst das Verb: Quiero que *vuelvas*.']),
      [l(['Non voglio che tu *resti* nascosto.', 'Ich will nicht, dass du versteckt bleibst.'], ['Die Taschenlampe gehört *mir*.', 'La torcia è mia.'], ['No quiero que *te quedes* escondido.', 'Ich will nicht, dass du versteckt bleibst.']),
        l(['Spero che il rifugio *sia* sicuro.', 'Ich hoffe, dass der Schutzraum sicher ist.'], ['Kannst du *mir* bitte helfen?', 'Mi puoi aiutare, per favore?'], ['Espero que el refugio *sea* seguro.', 'Ich hoffe, dass der Schutzraum sicher ist.']),
        l(['Vuoi che io *accenda* la luce?', 'Soll ich das Licht anmachen?'], ['Ich danke *Ihnen* für die Decke.', 'La ringrazio per la coperta.'], ['¿Quieres que *encienda* la luz?', 'Soll ich das Licht anmachen?'])],
      l(['Che cosa vuoi che io *faccia*?', 'Was soll ich tun?'], ['*Wem* gehört denn diese Taschenlampe?', 'Di chi è questa torcia?'], ['¿Qué quieres que *haga*?', 'Was soll ich tun?']),
      l(['Voglio che tu *spenga* la torcia.', 'Ich will, dass du die Taschenlampe ausmachst.'], ['Sie gehört *meinem Bruder*.', 'È di mio fratello.'], ['Quiero que *apagues* la linterna.', 'Ich will, dass du die Taschenlampe ausmachst.']),
      [l(['Voglio che tu *spegni* la torcia.', 'Ich will, dass du die Taschenlampe ausmachst.'], ['Sie gehört *meinen Bruder*.', 'È di mio fratello.'], ['Quiero que *apagas* la linterna.', 'Ich will, dass du die Taschenlampe ausmachst.']),
        l(['Dopo *voglio che* usi il congiuntivo: *spenga*.', 'Nach *voglio che* nimmst du den Congiuntivo: *spenga*.'], ['Nach *gehören* steht der Dativ: *meinem* Bruder.', 'Dopo *gehören* c\'è il dativo: *meinem* Bruder.'], ['Después de *quiero que* usas el subjuntivo: *apagues*.', 'Nach *quiero que* nimmst du den Subjuntivo: *apagues*.'])],
      [l(['Voglio *spegnere* la torcia.', 'Ich will die Taschenlampe ausmachen.'], ['Sie gehört *mein Bruder*.', 'È di mio fratello.'], ['Quiero *apagar* la linterna.', 'Ich will die Taschenlampe ausmachen.']),
        l(['Così la spegni tu. Se lo fa l\'altro, dici *voglio che tu*…', 'So machst du sie selbst aus. Wenn es der andere tun soll, sagst du *voglio che tu* …'], ['Frag „*wem* gehört sie?“ und nimm den Dativ: *meinem* Bruder.', 'Chiedi «*wem* gehört sie?» e usa il dativo: *meinem* Bruder.'], ['Así la apagas tú. Si lo hace el otro, dices *quiero que*…', 'So machst du sie selbst aus. Wenn es der andere tun soll, sagst du *quiero que* …'])],
      l(['*Voglio che tu* e poi il congiuntivo: *spenga*.', '*Voglio che tu* und dann der Congiuntivo: *spenga*.'], ['Wem gehört sie? *Meinem* Bruder, im Dativ.', 'A chi appartiene? *Meinem* Bruder, al dativo.'], ['*Quiero que* y luego el subjuntivo: *apagues*.', '*Quiero que* und dann der Subjuntivo: *apagues*.'])))
  };

  // ================================================================= 35 GALLERIA MDINA · sottoterra · passato_prossimo
  E.galleria_mdina = {
    title: t('Il treno senza macchinista', 'Der Zug ohne Fahrer', 'El tren sin conductor'),
    set: 'mine', time: 'dark', tone: 'eerie', score: 'mystery',
    cast: { gr: GUZE_R },
    words: ['il treno', 'la locomotiva', 'il vapore', 'il buio', 'il vagone'],
    pics: { 'il treno': '🚂', 'la locomotiva': 'engine', 'il vapore': '💨', 'il buio': '🌑', 'il vagone': '🚃' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', angle: 'low', move: 'push', d: 3.6, weather: 'fog', ride: { from: -0.75, to: -0.35 }, props: [{ id: 'lantern', x: 0.3, y: 0.05, s: 1.8 }], why: 'an abandoned station, high as a church',
         },
      { vista: 'place', type: 'wide', size: 'ws', move: 'static', chars: [R(-0.45, 'happy', 0.4, { look: 'melita', enter: 'left' }), C('melita', 0.3, 'worried', 0.4, { pose: 'hold', look: 'rider' })], props: [{ id: 'rust', x: 0.62, y: 0.02, s: 2.4 }, { id: 'lantern', x: 0.05, y: 0.06, s: 0.8 }], who: 'rider',
        line: t('Melita, anche Lei alla stazione di Mdina? *Ha scoperto* qualcosa?', 'Melita, Sie sind auch hier am Bahnhof von Mdina? *Haben* Sie etwas *herausgefunden*?', 'Melita, ¿usted también en la estación de Mdina? ¿*Ha descubierto* algo?'), why: 'he meets the expert again' },
      { type: 'medium', size: 'ms', move: 'static', chars: [C('melita', 0.26, 'worried', 0.5, { look: 'left' })], who: 'melita',
        line: t('Purtroppo sì. *Ho misurato* il cavo: tra tre giorni la ruggine lo avrà mangiato tutto.', 'Ja, leider. Ich *habe* das Kabel *gemessen*: In drei Tagen ist es ganz durchgefressen.', 'Por desgracia, sí. *He medido* el cable: en tres días el óxido se lo habrá comido entero.'), why: 'three days left' },
      { type: 'wide', size: 'ws', move: 'pan', chars: [R(-0.3, 'determined', 0.5, { look: 'right' }), V('melita')], props: [{ id: 'bike', x: -0.55 }, { id: 'lantern', x: 0.6, y: 0.06, s: 0.7 }], who: 'rider',
        line: t('Solo tre giorni? Allora devo passare subito da questo tunnel e scendere!', 'Nur drei Tage? Dann muss ich sofort durch diesen Tunnel und weiter nach unten!', '¿Solo tres días? ¡Entonces tengo que pasar ya por este túnel y bajar!'),
        who2: 'melita', line2: t('Aspetti! Stanotte lì dentro *è passato* un treno, senza macchinista.', 'Warten Sie! Da drin *ist* heute Nacht ein Zug *gefahren*, ganz ohne Fahrer.', '¡Espere! Esta noche *ha pasado* un tren por ahí, sin conductor.'), why: 'the only way, and a danger' },
      { type: 'close', size: 'mcu', move: 'static', who: 'rider', chars: [R(-0.2, 'happy', 0.3, { look: 'right' })], expr: 'happy', k: 0.3,
        line: t('Un treno fantasma? Ci credo solo quando lo vedo.', 'Ein Geisterzug? Das glaube ich erst, wenn ich ihn sehe.', '¿Un tren fantasma? Me lo creeré cuando lo vea.'), why: 'he does not believe it' },
      { props: [{ id: 'train_front', x: 0.25, y: 0.13, s: 4, on: 1 }], mono: 'gold', sun: 1, sunX: 0.62, type: 'wide', size: 'ews', angle: 'ground', move: 'static', d: 4, score: 'silence', hit: 'warhorn', sfx: 'whistle', shake: 0.5, weather: 'fog', chars: [R(-0.6, 'shocked', 0.5, { look: 'right' })], why: 'one light comes out of the dark and grows' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', expr: 'scared', k: 0.6, look: 'right', shake: 0.2,
        line: t('Va bene, adesso ci credo!', 'Okay, jetzt glaube ich es!', '¡Vale, ahora me lo creo!'), why: 'now he believes it' },
      { type: 'wide', size: 'ws', move: 'track', score: 'chase', weather: 'dust', shake: 0.2, chars: [V('gr')], props: [{ id: 'bike', x: -0.2, go: { x: 0.2 }, rider: true }], who: 'gr',
        line: t('Campione, la ruggine *ha svegliato* il vecchio treno! Fermalo, se no non passi.', 'Champion, der Rost *hat* den alten Zug *geweckt*! Du musst ihn anhalten, sonst kommst du nicht durch.', '¡Campeón, el óxido *ha despertado* al viejo tren! Páralo, o no podrás pasar.'), why: 'what he has to do' },
      { mono: 'gold', sun: 1, sunX: 0.62, type: 'wide', size: 'ews', angle: 'ground', move: 'static', score: 'silence', weather: 'fog', chars: [V('rider')], props: [{ id: 'train_front', x: 0.405, y: 0.12, s: 5, on: 1 }, { id: 'bike', x: -0.6, rider: true }], who: 'rider',
        line: t('Va bene, allora lo fermo io!', 'Alles klar, dann halte ich ihn jetzt an!', '¡Vale, pues voy a pararlo!'), why: 'a small bike against a big light',
        out: J('sound', 'bike', 'prop:bike', 0.2, 0.8, 0.12, 'still', '#1f3a2c', 'rail_hum') }
    ].concat(K(
      l(['Quando usi *essere*, il participio cambia con la persona: Luca *è arrivato*, Anna *è arrivata*.', 'Wenn du *essere* nimmst, passt sich das Partizip der Person an: Luca *è arrivato*, Anna *è arrivata*.'],
        ['Bei einer Bewegung zu einem Ziel nimmst du *sein*: Der Zug *ist angekommen*. Sonst meistens *haben*.', 'Con un movimento verso una meta usi *sein*: Der Zug *ist angekommen*. Altrimenti quasi sempre *haben*.'],
        ['Con *haber* el participio no cambia nunca: Luca *ha llegado*, Ana *ha llegado*.', 'Bei *haber* bleibt das Partizip immer gleich: Luca *ha llegado*, Ana *ha llegado*.']),
      [t('Il treno *è partito* alle otto.', 'Der Zug *ist* um acht Uhr *abgefahren*.', 'El tren *ha salido* a las ocho.'),
        t('La locomotiva *è entrata* nel tunnel buio.', 'Die Lokomotive *ist* in den dunklen Tunnel *gefahren*.', 'La locomotora *ha entrado* en el túnel oscuro.'),
        t('Dal vagone *ho visto* il vapore.', 'Aus dem Waggon *habe* ich den Dampf *gesehen*.', 'Desde el vagón *he visto* el vapor.')],
      t('A che ora *è arrivata* Anna?', 'Wann *ist* Anna *angekommen*?', '¿A qué hora *ha llegado* Ana?'),
      t('*È arrivata* alle nove con il treno.', 'Sie *ist* um neun mit dem Zug *angekommen*.', '*Ha llegado* a las nueve en tren.'),
      [l(['*Ha arrivata* alle nove con il treno.', 'Sie ist um neun mit dem Zug angekommen.'], ['Sie *hat* um neun mit dem Zug *angekommen*.', 'È arrivata alle nove con il treno.'], ['*Ha llegada* a las nueve en tren.', 'Sie ist um neun mit dem Zug angekommen.']),
        l(['Con *arrivare* usi *essere*: *è arrivata*.', 'Bei *arrivare* nimmst du *essere*: *è arrivata*.'], ['Bei *ankommen* nimmst du *sein*: Sie *ist angekommen*.', 'Con *ankommen* usi *sein*: Sie *ist angekommen*.'], ['Con *haber* el participio no cambia: *ha llegado*.', 'Bei *haber* ändert sich das Partizip nicht: *ha llegado*.'])],
      [l(['*È arrivato* alle nove con il treno.', 'Er ist um neun mit dem Zug angekommen.'], ['Sie *ist* um neun mit dem Zug *ankommen*.', 'È arrivata alle nove con il treno.'], ['*Es llegado* a las nueve en tren.', 'Sie ist um neun mit dem Zug angekommen.']),
        l(['Così parli di un uomo. Per Anna dici *arrivata*.', 'So sprichst du über einen Mann. Bei Anna sagst du *arrivata*.'], ['Das Partizip hat ein *ge* in der Mitte: *angekommen*.', 'Il participio ha *ge* in mezzo: *angekommen*.'], ['En español usas *haber*: *ha llegado*.', 'Im Spanischen nimmst du *haber*: *ha llegado*.'])],
      l(['Con *arrivare* usi *essere*, e per Anna il participio finisce in *-a*.', 'Bei *arrivare* nimmst du *essere*, und bei Anna endet das Partizip auf *-a*.'], ['*Ankommen* ist eine Bewegung zu einem Ziel: *ist angekommen*.', '*Ankommen* è un movimento verso una meta: *ist angekommen*.'], ['*Haber* y el participio, siempre igual: *ha llegado*.', '*Haber* und das Partizip, immer gleich: *ha llegado*.'])))
  };

  // ================================================================= 36 GHAR DALAM · sottoterra · imperfetto
  E.ghar_dalam = {
    title: t('Il museo senza ossa', 'Das Museum ohne Knochen', 'El museo sin huesos'),
    set: 'chiesa', time: 'day', tone: 'funny',
    cast: { professore: { name: t('IL CUSTODE DEL MUSEO', 'DER MUSEUMSWÄRTER', 'EL GUARDIÁN DEL MUSEO') } },
    words: ["l'elefante nano", "l'osso", 'la caverna', 'il fossile', 'lo scheletro'],
    pics: { "l'elefante nano": '🐘', "l'osso": 'bone', 'la caverna': '🪨', 'il fossile': '🐚', 'lo scheletro': '💀' },
    shots: [
      { type: 'wide', size: 'ews', angle: 'high', move: 'static', d: 3, chars: [C('professore', 0.24, 'worried', 0.5, { look: 'left' })], props: [{ id: 'bike', x: -0.9, go: { x: -0.5 }, rider: true }], why: 'a huge empty museum hall',
         },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.5, 'shocked', 0.3, { look: 'professore' }), C('professore', 0.25, 'angry', 0.4, { pose: 'reach', look: 'rider' })], props: [{ id: 'bike', x: -0.72 }], who: 'professore',
        line: t('Alt! Con la bici qui non si può entrare, questo è un museo!', 'Halt, mit dem Fahrrad dürfen Sie hier nicht rein! Das ist ein Museum!', '¡Alto! ¡Aquí no se puede entrar con la bici, esto es un museo!'),
        who2: 'rider', line2: t('Mi scusi! Cerco la ruggine. Dicono che venga dalle caverne qui a sud.', 'Entschuldigung! Ich suche den Rost. Er soll aus den Höhlen hier im Süden kommen.', '¡Perdone! Busco el óxido. Dicen que viene de las cavernas de aquí, del sur.'), why: 'a bike in the museum' },
      { type: 'medium', size: 'ms', move: 'static', chars: [C('professore', 0.26, 'sad', 0.5, { pose: 'point', look: 'left' })], props: [{ id: 'rust', x: -0.3, y: 0.02, s: 0.8 }], who: 'professore',
        line: t('La ruggine è anche qui, su tutto il pavimento. Da stamattina poi non c\'è più neanche un osso!', 'Der ist auch hier, auf dem ganzen Boden. Seit heute Morgen sind außerdem alle meine Knochen weg!', 'Aquí también hay óxido, por todo el suelo. ¡Además, desde esta mañana no queda ni un hueso!'), why: 'the bones are stolen' },
      { type: 'wide', size: 'ws', angle: 'low', move: 'push', chars: [R(-0.3, 'worried', 0.4, { look: 'right' }), V('professore')], props: [{ id: 'rust', x: 0.3, y: 0.01, s: 1.6 }], who: 'rider',
        line: t('Allora le ossa le ha prese la ruggine. Ci costruisce animali, ho già conosciuto una talpa!', 'Dann hat der Rost sie geholt. Er baut nämlich Tiere, einen Maulwurf habe ich schon getroffen!', 'Entonces se los ha llevado el óxido. Construye animales con ellos, ¡ya he conocido a un topo!'), why: 'he knows the thief' },
      { type: 'close', size: 'cu', move: 'static', who: 'professore', expr: 'scared', k: 0.6, look: 'left',
        line: t('Oh no! Ma quello *era* lo scheletro di un elefante!', 'Oh nein! Das *war* doch das Skelett von einem Elefanten!', '¡Ay, no! ¡Pero si *era* el esqueleto de un elefante!'), why: 'that means an elephant' },
      { type: 'wide', size: 'ews', vista: 'dunes', set: 'desert', time: 'golden', focus: 'soft', move: 'pan', score: 'wonder', chars: [V('rider'), V('professore')], props: [{ id: 'elephant', x: 0.1, y: 0, s: 4 }, { id: 'elephant', x: 0.36, y: 0, s: 3 }, { id: 'elephant', x: 0.62, y: 0, s: 3.6 }], who: 'rider',
        line: t('Un elefante, qui a Malta?', 'Ein Elefant, hier auf Malta?', '¿Un elefante, aquí en Malta?'),
        who2: 'professore', line2: t('Sì, una volta qui *vivevano* gli elefanti. *Erano* piccoli come un pony.', 'Ja, früher *lebten* hier Elefanten. Die *waren* aber nur so groß wie ein Pony.', 'Sí, antes aquí *vivían* elefantes. *Eran* pequeños como un poni.'), why: 'dwarf elephants long ago' },
      { type: 'wide', size: 'ews', vista: 'cathedral', set: 'cave', time: 'dark', angle: 'high', move: 'crane', score: 'mystery', chars: [R(-0.5, 'determined', 0.4, { look: 'right' }), C('professore', -0.62, 'worried', 0.3, { pose: 'point', look: 'right' })], props: [{ id: 'rust', x: -0.3, y: 0.01, s: 2 }, { id: 'rust', x: -0.05, y: 0.02, s: 2 }, { id: 'rust', x: 0.2, y: 0.03, s: 1.8 }, { id: 'rust', x: 0.42, y: 0.05, s: 1.5 }], who: 'professore',
        line: t('Vede le tracce di ruggine? Attraversano la caverna e arrivano fino alla Grotta Blu, al mare.', 'Sehen Sie die Rostspuren? Sie gehen durch die Höhle bis zur Blauen Grotte am Meer.', '¿Ve las huellas de óxido? Cruzan la caverna y llegan hasta la Gruta Azul, en el mar.'), why: 'a trail through a giant cave' },
      { type: 'close', size: 'cu', angle: 'high', move: 'push', set: 'cave', time: 'dark', who: 'rider', expr: 'determined', k: 0.5, look: 'down',
        line: t('Allora le seguo e Le riporto le Sue ossa!', 'Dann fahre ich den Spuren nach und bringe Ihnen die Knochen zurück!', '¡Entonces las sigo y le traigo sus huesos!'), why: 'blue light ahead',
        out: J('look', 'pool', 'who:rider', 0.42, 0.46, 0.62, 'still', '#3f9fb8', 'clear_drop', 'pool') }
    ].concat(K(
      l(['Quando descrivi persone, animali o cose del passato, usi l\'imperfetto: *era*, *aveva*, *viveva*.', 'Wenn du Menschen, Tiere oder Dinge von früher beschreibst, nimmst du das Imperfetto: *era*, *aveva*, *viveva*.'],
        ['Wenn du beschreibst, wie etwas früher war, nimmst du das Präteritum: Es *war*, es *hatte*, es *lebte*.', 'Quando descrivi com\'era una cosa nel passato, usi il Präteritum: Es *war*, es *hatte*, es *lebte*.'],
        ['Cuando describes personas, animales o cosas del pasado, usas el imperfecto: *era*, *tenía*, *vivía*.', 'Wenn du Menschen, Tiere oder Dinge von früher beschreibst, nimmst du das Imperfecto: *era*, *tenía*, *vivía*.']),
      [t('L\'elefante nano *viveva* in una caverna.', 'Der Zwergelefant *lebte* in einer Höhle.', 'El elefante enano *vivía* en una caverna.'),
        t('Il cane *cercava* sempre un osso.', 'Der Hund *suchte* immer einen Knochen.', 'El perro siempre *buscaba* un hueso.'),
        t('Nel museo *c\'erano* un fossile e uno scheletro.', 'Im Museum *gab* es ein Fossil und ein Skelett.', 'En el museo *había* un fósil y un esqueleto.')],
      t('Com\'*era* l\'elefante nano?', 'Wie groß *war* der Zwergelefant?', '¿Cómo *era* el elefante enano?'),
      t('*Era* piccolo come un pony.', 'Er *war* nur so groß wie ein Pony.', '*Era* pequeño como un poni.'),
      [l(['*È stato* piccolo come un pony.', 'Er war nur so groß wie ein Pony.'], ['Er *wurde* nur so groß wie ein Pony.', 'È diventato piccolo come un pony.'], ['*Estaba* pequeño como un poni.', 'Er war nur so groß wie ein Pony.']),
        l(['Quando descrivi, usi l\'imperfetto: *era*.', 'Wenn du etwas beschreibst, nimmst du das Imperfetto: *era*.'], ['*Wurde* heißt, dass er sich verändert hat. Zum Beschreiben sagst du *war*.', '*Wurde* vuol dire che è cambiato. Per descrivere dici *war*.'], ['Para decir cómo es alguien usas *ser*: *era*.', 'Wenn du sagst, wie jemand ist, nimmst du *ser*: *era*.'])],
      [t('*È* piccolo come un pony.', 'Er *ist* nur so groß wie ein Pony.', '*Es* pequeño como un poni.'),
        t('Oggi questo elefante non c\'è più, quindi serve il passato.', 'Diesen Elefanten gibt es heute nicht mehr, deshalb brauchst du die Vergangenheit.', 'Ese elefante ya no existe, por eso necesitas el pasado.')],
      l(['Descrivi un animale del passato: *era*.', 'Du beschreibst ein Tier von früher: *era*.'], ['Du beschreibst ein Tier von früher: *war*.', 'Descrivi un animale del passato: *war*.'], ['Describes un animal del pasado: *era*.', 'Du beschreibst ein Tier von früher: *era*.'])))
  };

  // ================================================================= 37 GROTTA BLU · sottoterra · comparativi
  E.grotta_blu = {
    title: t('La ruggine che cresce', 'Der Rost, der wächst', 'El óxido que crece'),
    set: 'cave', time: 'dawn', tone: 'warm', score: 'wonder',
    cast: { gr: GUZE_R },
    words: ['il cristallo', 'la goccia', 'la caverna', 'oscuro', 'la lampada'],
    pics: { 'il cristallo': '💎', 'la goccia': '💧', 'la caverna': '🪨', 'oscuro': '🌑', 'la lampada': 'lantern' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', angle: 'high', move: 'crane', d: 2.9, chars: [R(-0.55, 'happy', 0.4, { look: 'right' })], props: [{ id: 'bike', x: -0.66 }], why: 'a blue cave, high as a cathedral',
        'in': J('look', 'pool', 'disc', 0.5, 0.66, 0.4, 'still', '#3fb4cc', 'clear_drop') },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.3, 'happy', 0.5, { look: 'right' })], props: [{ id: 'bike', x: -0.52 }, { id: '🟤', x: -0.95, y: 0, s: 0.6, go: { x: -0.74 } }], who: 'rider',
        line: t('Che meraviglia, la Grotta Blu! L\'acqua è *più* blu *del* cielo.', 'Wow, ist die Blaue Grotte schön! Das Wasser ist ja blau*er als* der Himmel.', '¡Qué bonita es la Gruta Azul! El agua es *más* azul *que* el cielo.'), why: 'the first beautiful place' },
      { type: 'medium', size: 'ms', move: 'static', chars: [R(0.1, 'worried', 0.3, { look: 'left' })], props: [{ id: '🟤', x: -0.4, y: 0.02, s: 0.5 }], who: 'rider',
        line: t('Ehi, un\'enorme palla di ruggine mi sta seguendo! Che cosa vuoi da me?', 'Nanu, da rollt ja ein riesiger Klumpen Rost hinter mir her! Was willst du denn von mir?', '¡Anda, una bola enorme de óxido me está siguiendo! ¿Qué quieres de mí?'), why: 'a small piece of rust' },
      { type: 'wide', size: 'ws', move: 'static', score: 'mystery', chars: [R(0.2, 'sad', 0.4, { look: 'right' }), V('gr')], props: [{ id: '🟤', x: -0.5, y: -0.03, s: 9 }], who: 'gr',
        line: t('Campione, sei così silenzioso. Va tutto bene?', 'Champion, du bist so still. Ist bei dir alles in Ordnung?', 'Campeón, estás muy callado. ¿Va todo bien?'),
        who2: 'rider', line2: t('No, per niente. Ho paura di non sentire mai più Mila.', 'Nein, eigentlich nicht. Ich habe Angst, dass ich nie wieder mit Mila sprechen kann.', 'No, la verdad es que no. Tengo miedo de no volver a hablar con Mila.'), why: 'he tells the truth' },
      { type: 'wide', size: 'ews', move: 'static', score: 'wonder', chars: [R(0.1, 'shocked', 0.4, { look: 'left' })], props: [{ id: '🟤', x: -0.3, y: -0.03, s: 26, go: { s: 3 } }], who: 'rider',
        line: t('Un momento, la ruggine era enorme, e adesso è *più* piccola *di* prima!', 'Moment mal, der Rost ist auf einmal viel klein*er als* vorher!', '¡Un momento, el óxido era enorme y ahora es *más* pequeño *que* antes!'), why: 'the giant shrinks' },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(0.1, 'happy', 0.4, { look: 'left' }), V('gr')], props: [{ id: '🟤', x: -0.3, y: 0, s: 1 }], who: 'gr',
        line: t('È perché hai parlato! Se racconti le tue preoccupazioni diventa piccola, se no cresce.', 'Das liegt am Reden! Wenn du von deinen Sorgen erzählst, schrumpft er, sonst wächst er.', '¡Es porque has hablado! Si cuentas tus preocupaciones se hace pequeño, y si no, crece.'), why: 'the rule of the rust' },
      { type: 'medium', size: 'mcu', move: 'static', chars: [R(-0.2, 'happy', 0.6, { look: 'right' }), V('gr')], who: 'rider',
        line: t('Allora da oggi ti racconto tutto, dalla mattina alla sera!', 'Dann erzähle ich dir ab jetzt alles, von morgens bis abends!', '¡Pues a partir de ahora te lo cuento todo, de la mañana a la noche!'),
        who2: 'gr', line2: t('Oh, povero me! Va bene, sei comunque *più* divertente *della* mia radio.', 'Oje! Na gut, du bist wenigstens lustig*er als* mein Radio.', '¡Madre mía! Bueno, al menos eres *más* divertido *que* mi radio.'), why: 'the joke' },
      { type: 'wide', size: 'ws', move: 'track', props: [{ id: 'bike', x: -0.45, go: { x: 0 }, rider: true }, { id: '🟤', x: 0.2, y: 0, s: 0.8, go: { x: 0.9 } }], chars: [V('rider')], who: 'rider',
        line: t('Guarda, adesso scappa verso Rabat, nelle catacombe. La seguo!', 'Jetzt haut er ab, nach Rabat in die Katakomben. Ich fahre ihm nach!', 'Mira, ahora se escapa hacia Rabat, a las catacumbas. ¡Lo sigo!'), why: 'the next place' },
      { type: 'insert', size: 'ecu', frame: 'insert', move: 'tiltdown', d: 2.2, score: 'silence', prop: '🟤', why: 'the little rust rolls into the dark',
        out: J('match', 'dot', 'prop:🟤', 0.5, 0.5, 0.05, 'down', '#d9772e', 'whisper') }
    ].concat(K(
      l(['Quando confronti due cose, usi *più* e *di*: Gozo è *più* piccola *di* Malta.', 'Wenn du zwei Dinge vergleichst, nimmst du *più* und *di*: Gozo è *più* piccola *di* Malta.'],
        ['Wenn du zwei Dinge vergleichst, hängst du *-er* an und nimmst *als*: Gozo ist klein*er als* Malta.', 'Quando confronti due cose, aggiungi *-er* e usi *als*: Gozo ist klein*er als* Malta.'],
        ['Cuando comparas dos cosas, usas *más* y *que*: Gozo es *más* pequeña *que* Malta.', 'Wenn du zwei Dinge vergleichst, nimmst du *más* und *que*: Gozo es *más* pequeña *que* Malta.']),
      [t('La caverna è *più* buia *della* strada.', 'Die Höhle ist dunkl*er als* die Straße.', 'La caverna es *más* oscura *que* la calle.'),
        t('Il cristallo è *più* grande *di* una goccia.', 'Der Kristall ist größ*er als* ein Tropfen.', 'El cristal es *más* grande *que* una gota.'),
        l(['La mia lampada è *meno* forte *della* tua.', 'Meine Lampe ist nicht so hell wie deine.'], ['Meine Lampe ist nicht *so* hell *wie* deine.', 'La mia lampada è meno forte della tua.'], ['Mi lámpara es *menos* potente *que* la tuya.', 'Meine Lampe ist nicht so hell wie deine.'])],
      t('Quale isola è *più* grande, Malta o Gozo?', 'Welche Insel ist größ*er*, Malta oder Gozo?', '¿Qué isla es *más* grande, Malta o Gozo?'),
      t('Malta è *più* grande *di* Gozo.', 'Malta ist größ*er als* Gozo.', 'Malta es *más* grande *que* Gozo.'),
      [l(['Malta è *più* grande *che* Gozo.', 'Malta ist größer als Gozo.'], ['Malta ist größ*er wie* Gozo.', 'Malta è più grande di Gozo.'], ['Malta es *más* grande *de* Gozo.', 'Malta ist größer als Gozo.']),
        l(['Davanti a un nome dici *di*: *più* grande *di* Gozo.', 'Vor einem Namen sagst du *di*: *più* grande *di* Gozo.'], ['Bei einem Unterschied sagst du *als*: größ*er als* Gozo.', 'Con una differenza dici *als*: größ*er als* Gozo.'], ['Después de *más* dices *que*: *más* grande *que* Gozo.', 'Nach *más* sagst du *que*: *más* grande *que* Gozo.'])],
      [t('Malta è *più* piccola *di* Gozo.', 'Malta ist klein*er als* Gozo.', 'Malta es *más* pequeña *que* Gozo.'),
        t('La frase è corretta, ma è il contrario: Malta è l\'isola grande.', 'Der Satz ist richtig gebaut, aber es ist umgekehrt: Malta ist die große Insel.', 'La frase está bien, pero es al revés: Malta es la isla grande.')],
      l(['Due isole, un confronto: *più* … *di*.', 'Zwei Inseln, ein Vergleich: *più* … *di*.'], ['Zwei Inseln, ein Vergleich: *-er als*.', 'Due isole, un confronto: *-er als*.'], ['Dos islas, una comparación: *más* … *que*.', 'Zwei Inseln, ein Vergleich: *más* … *que*.'])))
  };

  // ================================================================= 38 CATACOMBE RABAT · sottoterra · preposizioni
  E.catacombe_rabat = {
    title: t('Una voce tra le tombe', 'Eine Stimme zwischen den Gräbern', 'Una voz entre las tumbas'),
    set: 'hypogeum', time: 'dark', tone: 'eerie', score: 'mystery', weather: 'fog',
    cast: { voce: VOCE, gr: GUZE_R },
    words: ['il ragno', 'la tomba', 'la lampada', 'strisciare', "l'eco"],
    pics: { 'il ragno': '🕷️', 'la tomba': '🪦', 'la lampada': 'lantern', 'strisciare': '🐾', "l'eco": '🔊' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', move: 'push', d: 3.8, ride: { from: -0.85, to: -0.5 }, props: [{ id: 'candle', x: 0, y: 0.04, s: 1.4 }], why: 'one candle among endless graves',
         },
      { vista: 'place', type: 'wide', size: 'ws', move: 'static', chars: [R(-0.2, 'neutral', 0.4, { look: 'right' })], props: [{ id: 'candle', x: 0.15, y: 0.02, s: 0.8 }], who: 'rider',
        line: t('Sono nelle catacombe. Quel pezzetto di ruggine dev\'essere qui, *tra le* tombe.', 'So, da bin ich wieder in den Katakomben. Irgendwo *zwischen den* Gräbern muss das Stück Rost sein.', 'Estoy en las catacumbas. El trocito de óxido tiene que estar por aquí, *entre las* tumbas.'), why: 'he looks for the rust' },
      { type: 'wide', size: 'ews', angle: 'high', move: 'static', score: 'silence', chars: [R(-0.3, 'shocked', 0.5, { look: 'right' }), V('voce')], props: [{ id: 'lantern', x: -0.2, y: 0.04, s: 1.4 }], who: 'voce',
        line: t('Ciao, sono io, Mila! Sono qui, *dietro le* tombe!', 'Hallo, ich bin\'s, Mila! Ich bin hier, *hinter den* Gräbern!', '¡Hola, soy yo, Mila! ¡Estoy aquí, *detrás de las* tumbas!'), why: 'a voice from the dark' },
      { type: 'close', size: 'cu', move: 'push', who: 'rider', expr: 'happy', k: 0.6, look: 'right',
        line: t('Mila? Che ci fai qui? Aspetta, arrivo!', 'Mila? Was machst du denn hier? Warte, ich komme zu dir!', '¿Mila? ¿Qué haces aquí? ¡Espera, ya voy!'), why: 'he believes it' },
      { type: 'wide', size: 'ws', move: 'track', score: 'chase', chars: [V('voce'), V('gr')], props: [{ id: 'bike', x: -0.4, go: { x: 0.2 }, rider: true }], who: 'voce',
        line: t('Passa *sotto l\'*arco e poi vai sempre dritto!', 'Fahr *unter dem* Bogen durch und dann immer geradeaus!', '¡Pasa *por debajo del* arco y luego sigue todo recto!'),
        who2: 'gr', line2: t('Campione, fermati! Mila non è nemmeno a Malta, non può essere lei!', 'Champion, halt an! Mila ist doch gar nicht auf Malta, das kann sie nicht sein!', '¡Campeón, para! Mila ni siquiera está en Malta, ¡no puede ser ella!'), why: 'she sends him on, Ġużè warns him' },
      { titans: [{ id: 'cliff', x: 0.02, s: 0.5, haze: 0.05 }, { id: 'cliff', x: 0.75, s: 0.42, haze: 0.5, flip: 1 }], mono: 'teal', type: 'wide', size: 'ews', angle: 'high', move: 'dollyzoom', score: 'silence', hit: 'boom', sfx: 'rockfall', chars: [R(-0.1, 'scared', 0.6, { look: 'down' })], who: 'rider',
        line: t('Mamma mia, per un pelo! *Davanti a* me c\'è un pozzo profondissimo!', 'Puh, das war knapp! Direkt *vor mir* ist ein ganz tiefes Loch!', '¡Uf, por los pelos! ¡Justo *delante de* mí hay un agujero profundísimo!'), why: 'he stops at the edge of an abyss' },
      { type: 'medium', size: 'ms', angle: 'low', move: 'static', score: 'dread', chars: [R(-0.24, 'angry', 0.5, { look: 'right' }), V('voce')], who: 'voce',
        line: t('Dai, vieni! Ancora un piccolo passo!', 'Komm doch weiter! Nur noch ein kleiner Schritt!', '¡Venga, sigue! ¡Solo un pasito más!'),
        who2: 'rider', line2: t('No! Tu non sei mia sorella. Lei non mi farebbe mai cadere in un pozzo!', 'Nein! Du bist nicht meine Schwester. Die würde mich nie in ein Loch schicken!', '¡No! Tú no eres mi hermana. ¡Ella nunca me haría caer en un agujero!'), why: 'he sees through it' },
      { vista: 'place', type: 'wide', size: 'ws', move: 'static', chars: [R(-0.2, 'determined', 0.5, { look: 'right' }), V('gr')], who: 'gr',
        line: t('Vieni via! *Accanto a* te c\'è un passaggio basso: se strisci, arrivi al mare.', 'Nichts wie raus! *Neben dir* ist ein niedriger Gang. Wenn du durchkriechst, kommst du ans Meer.', '¡Sal de ahí! *Al lado de* ti hay un paso bajo: si te arrastras, llegas al mar.'), why: 'the way out' },
      { type: 'close', size: 'cu', move: 'hand', d: 2.6, who: 'rider', expr: 'determined', k: 0.6, look: 'right', why: 'daylight on his face',
        out: J('look', 'slit', 'who:rider', 0.42, 0.46, 0.62, 'still', '#9fb0b5', 'surf', 'slit') }
    ].concat(K(
      l(['Quando dici dov\'è una cosa, unisci preposizione e articolo: *su* e *la* fanno *sulla*.', 'Wenn du sagst, wo etwas ist, verbindest du Präposition und Artikel: Aus *su* und *la* wird *sulla*.'],
        ['Bei „wo?“ nimmst du den Dativ, bei „wohin?“ den Akkusativ: *auf dem* Tisch, *auf den* Tisch.', 'Con «dove si trova?» usi il dativo, con «verso dove?» l\'accusativo: *auf dem* Tisch, *auf den* Tisch.'],
        ['Para decir dónde está algo usas *en*, y para decir adónde vas usas *a*.', 'Wenn du sagst, wo etwas ist, nimmst du *en*. Wenn du sagst, wohin du gehst, nimmst du *a*.']),
      [t('Il telefono è *nella* borsa.', 'Das Telefon ist *in der* Tasche.', 'El teléfono está *en el* bolso.'),
        l(['Un ragno cammina *sulla* tomba.', 'Eine Spinne kriecht über das Grab.'], ['Eine Spinne sitzt *auf dem* Grab.', 'C\'è un ragno sulla tomba.'], ['Hay una araña *en la* tumba.', 'Auf dem Grab sitzt eine Spinne.']),
        t('Vado *nella* grotta e ascolto l\'eco.', 'Ich gehe *in die* Höhle und höre das Echo.', 'Voy *a la* cueva y escucho el eco.')],
      t('Dov\'è la mia lampada?', 'Wo ist meine Lampe?', '¿Dónde está mi lámpara?'),
      t('È *sul* tavolo in cucina.', 'Sie steht *auf dem* Küchentisch.', 'Está *en la* mesa de la cocina.'),
      [l(['È *su il* tavolo in cucina.', 'Sie steht auf dem Küchentisch.'], ['Sie steht *auf den* Küchentisch.', 'È sul tavolo in cucina.'], ['Está *a la* mesa de la cocina.', 'Sie steht auf dem Küchentisch.']),
        l(['*Su* e *il* diventano una parola: *sul*.', 'Aus *su* und *il* wird ein Wort: *sul*.'], ['Du fragst „wo?“, deshalb nimmst du den Dativ: *auf dem* Tisch.', 'Chiedi «dove si trova?», quindi usi il dativo: *auf dem* Tisch.'], ['Con *está* y un lugar usas *en*: *en la* mesa.', 'Bei *está* und einem Ort nimmst du *en*: *en la* mesa.'])],
      [t('Vado *al* mercato.', 'Ich gehe *auf den* Markt.', 'Voy *al* mercado.'),
        t('Così dici dove vai tu. La domanda è dov\'è la lampada.', 'So sagst du, wohin du gehst. Gefragt ist, wo die Lampe ist.', 'Así dices adónde vas tú. La pregunta es dónde está la lámpara.')],
      l(['*Su* + *il* = *sul*.', '*Su* + *il* = *sul*.'], ['Wo? *Auf dem* Tisch, im Dativ.', 'Dove si trova? *Auf dem* Tisch, al dativo.'], ['¿Dónde está? *En la* mesa.', 'Wo ist sie? *En la* mesa.'])))
  };

  // ================================================================= 39 GHAR HASAN · sottoterra · futuro
  E.ghar_hasan = {
    title: t('Una previsione seria', 'Eine ernste Vorhersage', 'Una predicción seria'),
    set: 'cliffs', time: 'overcast', tone: 'funny',
    words: ['la caverna', 'strisciare', 'crollare', 'il pipistrello', 'la roccia'],
    pics: { 'la caverna': '🕳️', 'strisciare': '🐾', 'crollare': '💥', 'il pipistrello': '🦇', 'la roccia': '🪨' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cliffs', angle: 'low', move: 'pan', d: 3.6, ride: { from: -0.8, to: -0.4 }, why: 'out of the dark: sky, cliffs, sea',
         },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.45, 'happy', 0.5, { look: 'strega' }), C('strega', 0.35, 'happy', 0.4, { enter: 'right', look: 'rider' })], props: [{ id: 'bike', x: -0.7 }], who: 'rider',
        line: t('Finalmente aria fresca! Oh, ciao, Strega della Tempesta! Che tempo *farà* domani?', 'Endlich frische Luft! Oh, hallo, Sturmhexe! Wie *wird* denn morgen das Wetter?', '¡Por fin aire fresco! ¡Hola, Bruja de la Tormenta! ¿Qué tiempo *va a hacer* mañana?'),
        who2: 'strega', line2: t('Pessimo! Domani *pioverà* ruggine su tutti i paesi di Malta.', 'Schlecht! Morgen *wird* es Rost *regnen*, und zwar in jedem Dorf auf Malta.', '¡Muy malo! Mañana *va a llover* óxido en todos los pueblos de Malta.'), why: 'the forecast' },
      { type: 'wide', size: 'ews', vista: 'storm', time: 'storm', angle: 'low', move: 'push', score: 'dread', hit: 'boom', weather: 'embers', chars: [R(-0.5, 'shocked', 0.5, { look: 'up' }), C('strega', -0.36, 'worried', 0.4, { pose: 'point', look: 'up' })], who: 'strega',
        line: t('Sotto Malta vive la Regina della Ruggine. Diventa ogni giorno più forte.', 'Unter Malta lebt nämlich die Rostkönigin. Sie wird jeden Tag stärker.', 'Es que debajo de Malta vive la Reina del Óxido. Cada día es más fuerte.'), why: 'a red wall of cloud over the island, who is behind it' },
      { type: 'medium', size: 'ms', move: 'static', chars: [R(-0.24, 'determined', 0.5, { look: 'right' })], who: 'rider',
        line: t('Allora devo andare da lei prima di domani! Come la trovo?', 'Dann muss ich noch heute zu ihr! Weißt du, wie ich sie finde?', '¡Entonces tengo que ir hoy mismo a verla! ¿Cómo la encuentro?'), why: 'the goal has a name now' },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.4, 'neutral', 0.4, { look: 'strega' }), C('strega', 0.3, 'neutral', 0.4, { look: 'rider' })], props: [{ id: 'bike', x: -0.65 }], who: 'strega',
        line: t('Lo sa solo l\'elefante di ferro. Dorme qui sotto, nella caverna di Għar Dalam.', 'Das weiß nur der eiserne Elefant. Er schläft hier unter uns, in der Höhle Għar Dalam.', 'Eso solo lo sabe el elefante de hierro. Duerme aquí abajo, en la cueva de Għar Dalam.'),
        who2: 'rider', line2: t('Bene, *cercherò* subito l\'ingresso della caverna.', 'Gut, dann *suche* ich gleich mal den Eingang.', 'Vale, *voy a buscar* ahora mismo la entrada.'), why: 'the elephant knows the way' },
      { type: 'close', size: 'cu', move: 'push', who: 'strega', expr: 'sly', k: 0.4, look: 'left',
        line: t('Non serve. Tra tre secondi *crollerà* il pavimento.', 'Den brauchst du nicht. In drei Sekunden *wird* hier der Boden *einstürzen*.', 'No te hace falta. En tres segundos *se va a hundir* el suelo.'), why: 'a very exact forecast' },
      { type: 'wide', size: 'ws', move: 'static', score: 'silence', shake: 0.3, chars: [R(-0.4, 'shocked', 0.6, { look: 'strega' }), C('strega', 0.3, 'happy', 0.4, { pose: 'wave', look: 'rider' })], props: [{ id: 'bike', x: -0.65 }], who: 'rider',
        line: t('Come, scusa? Me lo dici solo adesso?', 'Wie bitte? Das sagst du mir erst jetzt?', '¿Cómo? ¿Y me lo dices ahora?'), why: 'too late' },
      { type: 'wide', size: 'ews', vista: 'cathedral', set: 'cave', time: 'dark', angle: 'high', move: 'whip', d: 2.8, shake: 1, sfx: 'rockfall', weather: 'dust', props: [{ id: 'bike', x: 0, y: 0.6, rot: 0.3, go: { y: 0.3, rot: 0.6 }, rider: true }, { id: 'stone', x: -0.5, y: 0.9, s: 2, go: { y: 0 } }, { id: 'stone', x: 0.45, y: 1, s: 3, go: { y: 0.1 } }], why: 'he falls into a giant cave',
        out: J('continue', 'bike', 'prop:bike', 0.5, 0.45, 0.18, 'down', '#8d7f6a', 'nobody_breathes') }
    ].concat(K(
      l(['Quando parli del futuro o fai una previsione, usi il futuro: domani *pioverà*, domani *partirò*.', 'Wenn du über die Zukunft sprichst oder etwas vorhersagst, nimmst du das Futur: domani *pioverà*, domani *partirò*.'],
        ['Wenn du etwas vorhersagst, nimmst du *werden*, und das Verb steht am Ende: Es *wird* morgen *regnen*.', 'Quando fai una previsione, usi *werden* e il verbo va alla fine: Es *wird* morgen *regnen*.'],
        ['Cuando hablas de un plan o de una previsión, usas *ir a* y el verbo: mañana *va a llover*.', 'Wenn du etwas planst oder vorhersagst, nimmst du *ir a* und das Verb: mañana *va a llover*.']),
      [t('Domani *pioverà* tutto il giorno.', 'Morgen *wird* es den ganzen Tag *regnen*.', 'Mañana *va a llover* todo el día.'),
        t('Attento, la roccia *crollerà*!', 'Pass auf, der Felsen *wird* gleich *herunterfallen*!', '¡Cuidado, la roca *se va a caer*!'),
        t('Stasera *vedremo* un pipistrello nella caverna.', 'Heute Abend *werden* wir in der Höhle eine Fledermaus *sehen*.', 'Esta noche *vamos a ver* un murciélago en la caverna.')],
      t('Che tempo *farà* domani?', 'Wie *wird* das Wetter morgen?', '¿Qué tiempo *va a hacer* mañana?'),
      t('Domani *farà* bello.', 'Morgen *wird* die Sonne *scheinen*.', 'Mañana *va a hacer* sol.'),
      [l(['Domani *farò* bello.', 'Morgen wird das Wetter schön.'], ['Morgen *wird scheinen* die Sonne.', 'Domani splenderà il sole.'], ['Mañana *va hacer* sol.', 'Morgen wird die Sonne scheinen.']),
        l(['*Farò* è per *io*. Con il tempo dici *farà*.', '*Farò* sagst du bei *io*. Beim Wetter sagst du *farà*.'], ['Das zweite Verb steht ganz am Ende: *wird* die Sonne *scheinen*.', 'Il secondo verbo va in fondo: *wird* die Sonne *scheinen*.'], ['Entre *va* y el verbo hay una *a*: *va a hacer*.', 'Zwischen *va* und dem Verb steht ein *a*: *va a hacer*.'])],
      [t('Ieri *ha fatto* bello.', 'Gestern *hat* die Sonne *geschienen*.', 'Ayer *hizo* sol.'),
        t('Quello è il tempo di ieri. La domanda è che tempo farà domani.', 'Das war das Wetter von gestern. Gefragt ist das Wetter von morgen.', 'Ese es el tiempo de ayer. La pregunta es qué tiempo va a hacer mañana.')],
      l(['Parli di domani, e *fare* al futuro è *farà*.', 'Du sprichst über morgen, und *fare* heißt im Futur *farà*.'], ['Du sprichst über morgen: *wird* und am Ende *scheinen*.', 'Parli di domani: *wird* e alla fine *scheinen*.'], ['Hablas de mañana: *va a* y el verbo.', 'Du sprichst über morgen: *va a* und das Verb.'])))
  };

  // ================================================================= 40 GHAR DALAM FONDO · sottoterra · imperativo
  E.ghar_dalam_fondo = {
    title: t('Non svegliarlo!', 'Weck ihn nicht!', '¡No lo despiertes!'),
    set: 'hypogeum', time: 'dark', tone: 'tense', score: 'silence', weather: 'fog',
    cast: { gr: GUZE_R, nr: NONNA_R },
    words: ['spegnere', 'la torcia', "l'eco", 'lo scheletro', "l'osso"],
    pics: { 'spegnere': '🌑', 'la torcia': '🔦', "l'eco": '🔊', 'lo scheletro': '💀', "l'osso": 'bone' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', angle: 'high', move: 'crane', d: 3.6, props: [{ id: 'bike', x: -0.2, y: 0.3, rot: 0.3, go: { x: -0.3, y: 0, rot: 0 }, rider: true }], why: 'he lands softly in a huge cave',
        'in': J('continue', 'bike', 'prop:bike', 0.5, 0.45, 0.18, 'down', '#8d7f6a', 'nobody_breathes') },
      { type: 'wide', size: 'ews', angle: 'low', move: 'pan', hit: 'boom', chars: [R(-0.6, 'shocked', 0.5, { look: 'right' })], props: [{ id: 'elephant_asleep', x: 0.4, y: 0, s: 23 }], who: 'rider',
        line: t('Ġużè, ho trovato l\'elefante di ferro! È alto come una casa, e sta dormendo.', 'Ġużè, ich habe den eisernen Elefanten gefunden! Er ist so groß wie ein Haus und schläft.', '¡Ġużè, he encontrado el elefante de hierro! Es alto como una casa y está durmiendo.'), why: 'the great picture: an elephant like a house' },
      { type: 'medium', size: 'ms', move: 'static', chars: [R(-0.2, 'worried', 0.4, { look: 'right' }), V('gr')], who: 'gr',
        line: t('*Parla* piano e *spegni* la torcia! Se si sveglia, ti schiaccia.', '*Sprich* leise und *mach* die Taschenlampe *aus*! Wenn er aufwacht, trampelt er dich platt.', '¡*Habla* bajito y *apaga* la linterna! Si se despierta, te aplasta.'),
        who2: 'rider', expr2: 'confused', k2: 0.4, line2: t('Io però devo chiedergli la strada per la Regina!', 'Ich muss ihn doch nach dem Weg zur Königin fragen!', '¡Es que tengo que preguntarle el camino hasta la Reina!'), why: 'the problem' },
      { vista: 'place', type: 'wide', size: 'ws', angle: 'low', move: 'crab', chars: [R(-0.5, 'worried', 0.5, { look: 'right' }), V('gr')], props: [{ id: 'elephant_asleep', x: 0.55, y: 0, s: 14 }], who: 'gr',
        line: t('*Aspetta* che si svegli da solo, e *non fare* rumore!', 'Dann *warte*, bis er von allein aufwacht, und *mach* bloß keinen Lärm!', '¡Pues *espera* a que se despierte solo, y *no hagas* ruido!'), why: 'the plan' },
      { type: 'close', size: 'cu', move: 'static', d: 1.6, who: 'rider', expr: 'worried', k: 0.4, look: 'right', why: 'complete silence' },
      { type: 'wide', size: 'ews', vista: 'cathedral', angle: 'high', move: 'static', shake: 0.3, sfx: 'radio', chars: [R(-0.4, 'shocked', 0.7, { look: 'right' }), V('nr')], props: [{ id: 'elephant_asleep', x: 0.4, y: 0, s: 23 }], who: 'nr',
        line: t('TESORO, HAI GIÀ MANGIATO? C\'È LO STUFFAT!', 'SCHATZ, HAST DU SCHON GEGESSEN? ES GIBT EINTOPF!', 'CARIÑO, ¿YA HAS COMIDO? ¡HAY ESTOFADO!'), why: 'Nonna on the radio, very loud, in a cave with an echo' },
      { type: 'close', size: 'mcu', move: 'static', chars: [R(-0.2, 'scared', 0.5, { look: 'right' }), V('nr')], who: 'rider',
        line: t('Nonna, *parla* più piano, ti prego! Qui dentro c\'è l\'eco!', 'Nonna, *sprich* bitte leiser! Hier drin gibt es ein Echo!', '¡Nonna, *habla* más bajo, por favor! ¡Aquí dentro hay eco!'),
        why: 'too late' },
      { vista: 'place', type: 'wide', size: 'ws', angle: 'ground', move: 'push', score: 'dread', hit: 'warhorn', shake: 0.8, weather: 'dust', chars: [R(-0.6, 'scared', 0.6, { look: 'right' })], props: [{ id: 'elephant_wakes', x: 0.5, y: 0, s: 14 }], who: 'rider',
        line: t('Bene, adesso è sveglio. Buongiorno, signor elefante…', 'Na toll, jetzt ist er wach. Guten Morgen, Herr Elefant …', 'Genial, ya está despierto. Buenos días, señor elefante…'), why: 'it stands up' },
      { type: 'wide', size: 'ews', angle: 'low', move: 'static', d: 3.4, mono: 'teal', score: 'silence', props: [{ id: 'bike', x: -0.6, rider: true }, { id: 'elephant_awake', x: 0.42, y: 0, s: 26 }], why: 'a small bike in front of a giant',
        out: J('sound', 'bike', 'prop:bike', 0.2, 0.8, 0.12, 'still', '#d8cba8', 'echo_eaten') }
    ].concat(K(
      l(['Quando dici a un amico che cosa deve fare, usi l\'imperativo: *parla*, *leggi*, *dormi*.', 'Wenn du einem Freund sagst, was er tun soll, nimmst du den Imperativ: *parla*, *leggi*, *dormi*.'],
        ['Wenn du einem Freund sagst, was er tun soll, lässt du *du* und *-st* weg: du kommst, *komm*!', 'Quando dici a un amico che cosa deve fare, togli *du* e *-st*: du kommst, *komm*!'],
        ['Cuando dices a un amigo qué tiene que hacer, usas el imperativo: *habla*, *come*, *abre*.', 'Wenn du einem Freund sagst, was er tun soll, nimmst du den Imperativ: *habla*, *come*, *abre*.']),
      [t('*Spegni* la torcia, per favore.', '*Mach* bitte die Taschenlampe *aus*.', '*Apaga* la linterna, por favor.'),
        t('*Dai* un osso al cane.', '*Gib* dem Hund einen Knochen.', '*Da*le un hueso al perro.'),
        t('*Non toccare* lo scheletro!', '*Fass* das Skelett nicht *an*!', '¡*No toques* el esqueleto!')],
      t('Il bambino dorme. Che cosa dici al tuo amico?', 'Das Baby schläft. Was sagst du zu deinem Freund?', 'El bebé duerme. ¿Qué le dices a tu amigo?'),
      t('*Parla* piano, per favore!', '*Sprich* bitte leise!', '¡*Habla* bajo, por favor!'),
      [l(['*Parli* piano, per favore!', 'Sprechen Sie bitte leise!'], ['*Sprech* bitte leise!', 'Parla piano, per favore!'], ['¡*Hablas* bajo, por favor!', 'Sprich bitte leise!']),
        l(['*Parli* è per una persona a cui dai del Lei. A un amico dici *parla*.', '*Parli* sagst du zu jemandem, den du siezt. Zu einem Freund sagst du *parla*.'], ['Aus *du sprichst* wird *sprich*, mit *i*.', 'Da *du sprichst* nasce *sprich*, con la *i*.'], ['En el imperativo no hay *-s*: *habla*.', 'Im Imperativ gibt es kein *-s*: *habla*.'])],
      [l(['*Non parla*, per favore!', 'Sprich bitte nicht!'], ['*Sprich nicht* leise, bitte!', 'Non parlare piano, per favore!'], ['¡*No habla*, por favor!', 'Sprich bitte nicht!']),
        l(['Con *non* e un amico usi l\'infinito: *non parlare*.', 'Bei *non* nimmst du für einen Freund den Infinitiv: *non parlare*.'], ['So soll er laut sprechen. Lass *nicht* weg.', 'Così deve parlare forte. Togli *nicht*.'], ['Con *no* la forma cambia: *no hables*.', 'Bei *no* ändert sich die Form: *no hables*.'])],
      l(['A un amico: *parla*!', 'Zu einem Freund: *parla*!'], ['Du *sprichst* → *sprich!* Das „i“ bleibt, „-st“ fällt weg.', 'Du *sprichst* → *sprich!* La «i» resta, «-st» cade.'], ['A un amigo: ¡*habla*!', 'Zu einem Freund: ¡*habla*!'])))
  };

  // ================================================================= 41 TARXIEN · sottoterra · riflessivi
  E.tarxien = {
    title: t('Buonanotte, Nonna', 'Gute Nacht, Nonna', 'Buenas noches, Nonna'),
    set: 'temple', time: 'dusk', tone: 'warm', score: 'home',
    cast: { nr: NONNA_R },
    words: ['la spirale', 'la roccia', 'nascosto', 'sotterraneo', 'il buio'],
    pics: { 'la spirale': '🌀', 'la roccia': '🪨', 'nascosto': '🫣', 'sotterraneo': '🪜', 'il buio': '🌑' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'temple', angle: 'low', move: 'pan', d: 3.8, ride: { from: -0.8, to: -0.45 }, why: 'giant stones in the evening light',
         },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.25, 'tired', 0.5, { look: 'right' }), V('nr')], props: [{ id: 'bike', x: -0.5 }], who: 'rider',
        line: t('Nonna, sono al tempio di Tarxien. La Regina della Ruggine abita proprio qui sotto!', 'Nonna, ich bin jetzt am Tempel von Tarxien. Die Rostkönigin wohnt genau hier unter mir!', 'Nonna, estoy en el templo de Tarxien. ¡La Reina del Óxido vive justo aquí debajo!'), why: 'where he is' },
      { type: 'wide', size: 'ews', set: 'coast', time: 'dusk', angle: 'low', move: 'push', chars: [C('nonna', -0.2, 'love', 0.4, { look: 'right' })], props: [{ id: 'tree', x: 0.1, y: 0, s: 7 }], who: 'nonna',
        line: t('Prima però *ti riposi*! Oggi hai già battuto un elefante, tesoro.', 'Heute *ruhst* du *dich* aber erst mal *aus*! Du hast schließlich schon einen Elefanten besiegt.', '¡Antes *te acuestas* un rato! Hoy ya has vencido a un elefante, cariño.'), why: 'Nonna, small under a big tree' },
      { type: 'medium', size: 'ms', move: 'static', chars: [R(-0.2, 'happy', 0.4, { pose: 'sit', look: 'right' }), V('nr')], who: 'rider',
        line: t('Va bene, *mi siedo* un momento. Tu che cosa stai facendo?', 'Na gut, ich *setze mich* kurz hin. Was machst du denn gerade?', 'Vale, *me siento* un momento. ¿Tú qué estás haciendo?'), why: 'he sits down' },
      { type: 'wide', size: 'ws', set: 'coast', time: 'dusk', move: 'static', chars: [C('nonna', -0.2, 'warm', 0.4, { look: 'up' })], props: [{ id: 'tree', x: 0.4, y: 0, s: 10 }], who: 'nonna',
        line: t('Do la buonanotte al nostro albero. L\'ha piantato mio marito Ċikku, tanti anni fa.', 'Ich sage unserem Baum gute Nacht. Den hat mein Mann Ċikku gepflanzt, vor vielen Jahren.', 'Le doy las buenas noches a nuestro árbol. Lo plantó mi marido Ċikku hace muchos años.'), why: 'her evening' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', expr: 'care', k: 0.4, look: 'right',
        line: t('Ti manca tanto, vero?', 'Er fehlt dir sehr, oder?', 'Lo echas mucho de menos, ¿verdad?'), why: 'he asks' },
      { type: 'close', size: 'cu', set: 'coast', time: 'dusk', move: 'static', who: 'nonna', expr: 'love', k: 0.5, look: 'left',
        line: t('Sì, ogni sera. *Ci arrabbiavamo* solo quando cucinavamo insieme!', 'Ja, jeden Abend. Gestritten haben wir *uns* eigentlich nur beim Kochen!', 'Sí, todas las noches. ¡Solo *nos enfadábamos* cuando cocinábamos juntos!'), why: 'she smiles' },
      { type: 'wide', size: 'ws', time: 'night', move: 'static', chars: [R(-0.25, 'tired', 0.4, { pose: 'lie' }), V('nr')], props: [{ id: 'bike', x: -0.6 }, { id: 'lantern', x: 0.05, y: 0.04, s: 0.7 }], who: 'rider',
        line: t('Buonanotte, Nonna. Domani *mi alzo* presto e scendo dalla Regina.', 'Gute Nacht, Nonna. Morgen *stehe* ich früh *auf* und gehe runter zur Königin.', 'Buenas noches, Nonna. Mañana *me levanto* temprano y bajo a ver a la Reina.'), why: 'the plan for tomorrow' },
      { type: 'wide', size: 'ews', vista: 'temple', time: 'night', angle: 'low', move: 'tiltup', d: 4.2, score: 'nonna', chars: [R(-0.3, 'neutral', 0.2, { pose: 'lie' })], props: [{ id: 'moon', x: 0.72, y: 0.6, s: 9, on: 1 }], why: 'a huge moon above the stones',
        out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'one_drop' } }
    ].concat(K(
      l(['Quando fai qualcosa a te stesso, metti *mi*, *ti*, *si* davanti al verbo: *mi alzo*, *mi lavo*.', 'Wenn du etwas mit dir selbst machst, stehen *mi*, *ti*, *si* vor dem Verb: *mi alzo*, *mi lavo*.'],
        ['Wenn du etwas mit dir selbst machst, brauchst du *mich*, *dich*, *sich*: ich wasche *mich*.', 'Quando fai qualcosa a te stesso, ti serve *mich*, *dich*, *sich*: ich wasche *mich*.'],
        ['Cuando te haces algo a ti mismo, pones *me*, *te*, *se* delante del verbo: *me levanto*, *me lavo*.', 'Wenn du etwas mit dir selbst machst, stehen *me*, *te*, *se* vor dem Verb: *me levanto*, *me lavo*.']),
      [t('La sera *mi siedo* su una roccia.', 'Abends *setze* ich *mich* auf einen Felsen.', 'Por la tarde *me siento* en una roca.'),
        t('Il gatto *si è nascosto* nel buio.', 'Die Katze hat *sich* im Dunkeln versteckt.', 'El gato *se ha escondido* en la oscuridad.'),
        t('Nel tempio sotterraneo *ci fermiamo* davanti a una spirale.', 'Im unterirdischen Tempel stellen wir *uns* vor eine Spirale.', 'En el templo subterráneo *nos paramos* delante de una espiral.')],
      l(['A che ora *ti alzi* la mattina?', 'Um wie viel Uhr stehst du morgens auf?'], ['Was machst du, bevor du schlafen gehst?', 'Che cosa fai prima di andare a dormire?'], ['¿A qué hora *te levantas* por la mañana?', 'Um wie viel Uhr stehst du morgens auf?']),
      l(['*Mi alzo* alle sei.', 'Ich stehe um sechs Uhr auf.'], ['Ich wasche *mich*.', 'Mi lavo.'], ['*Me levanto* a las seis.', 'Ich stehe um sechs Uhr auf.']),
      [l(['*Alzo* alle sei.', 'Ich stehe um sechs Uhr auf.'], ['Ich wasche *sich*.', 'Mi lavo.'], ['*Levanto* a las seis.', 'Ich stehe um sechs Uhr auf.']),
        l(['Qui manca il pronome: *mi alzo*.', 'Hier fehlt das Pronomen: *mi alzo*.'], ['Zu *ich* gehört *mich*.', 'Con *ich* va *mich*.'], ['Aquí falta el pronombre: *me levanto*.', 'Hier fehlt das Pronomen: *me levanto*.'])],
      [l(['*Si alza* alle sei.', 'Er steht um sechs Uhr auf.'], ['Er wäscht *sich*.', 'Lui si lava.'], ['*Se levanta* a las seis.', 'Er steht um sechs Uhr auf.']),
        l(['Così parli di un altro. Per te dici *mi alzo*.', 'So sprichst du über jemand anderen. Bei dir selbst sagst du *mi alzo*.'], ['So sprichst du über einen anderen. Die Frage geht aber an dich.', 'Così parli di un altro. La domanda però è per te.'], ['Así hablas de otro. Para ti dices *me levanto*.', 'So sprichst du über jemand anderen. Bei dir selbst sagst du *me levanto*.'])],
      l(['*Io* vuole *mi*: *mi alzo*.', 'Zu *io* gehört *mi*: *mi alzo*.'], ['Zu *ich* gehört *mich*: ich wasche *mich*.', 'Con *ich* va *mich*: ich wasche *mich*.'], ['Con *yo* va *me*: *me levanto*.', 'Zu *yo* gehört *me*: *me levanto*.'])))
  };

  // ================================================================= 42 IPOGEO SUPERIORE · sottoterra · congiuntivo
  E.ipogeo_superiore = {
    title: t('Il custode e le regole', 'Der Wächter und die Regeln', 'El guardián y las reglas'),
    set: 'hypogeum', time: 'dark', tone: 'funny',
    words: ['la spirale', 'la lampada', 'accendere', 'la roccia', 'gocciolare'],
    pics: { 'la spirale': '🌀', 'la lampada': 'lantern', 'accendere': '💡', 'la roccia': '🪨', 'gocciolare': '💧' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', angle: 'low', move: 'crane', d: 3.8, score: 'wonder', chars: [R(-0.45, 'shocked', 0.3, { look: 'up' }), C('francesco', 0.25, 'neutral', 0.3, { look: 'left' })], props: [{ id: 'lantern', x: 0.12, y: 0.03, s: 1.6 }], why: 'a temple cut into the rock, three floors deep',
        'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'one_drop' } },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.45, 'happy', 0.3, { look: 'francesco' }), C('francesco', 0.25, 'proud', 0.4, { look: 'rider' })], props: [{ id: 'bike', x: -0.7 }, { id: 'lantern', x: 0.5, y: 0.06, s: 0.8 }], who: 'francesco',
        line: t('Buongiorno, benvenuto nell\'Ipogeo! Questo tempio sotterraneo ha cinquemila anni.', 'Guten Morgen, willkommen im Hypogäum! Dieser Tempel unter der Erde ist fünftausend Jahre alt.', '¡Buenos días, bienvenido al Hipogeo! Este templo subterráneo tiene cinco mil años.'),
        who2: 'rider', line2: t('Buongiorno! Devo scendere dalla Regina della Ruggine, è urgente.', 'Guten Morgen! Ich muss zur Rostkönigin hinunter, es ist dringend.', '¡Buenos días! Tengo que bajar a ver a la Reina del Óxido, es urgente.'), why: 'where he is, what he wants' },
      { type: 'medium', size: 'ms', move: 'static', chars: [C('francesco', 0.24, 'determined', 0.4, { look: 'left' })], who: 'francesco',
        line: t('Prima le regole! *Voglio che* Lei non *tocchi* le spirali sulle pareti.', 'Erst muss ich *Ihnen* die Regeln erklären! Regel eins: Fassen Sie die Spiralen an den Wänden nicht an.', '¡Primero las reglas! *Quiero que* no *toque* las espirales de las paredes.'), why: 'rule one' },
      { type: 'wide', size: 'ews', angle: 'low', move: 'pan', score: 'wonder', chars: [R(-0.5, 'neutral', 0.3, { look: 'up' }), V('francesco')], props: [{ id: 'lantern', x: -0.38, y: 0.04, s: 1.6 }], who: 'francesco',
        line: t('Seconda regola: *è importante che* qui dentro non *goccioli* niente, perché l\'acqua rovina i colori.', 'Regel zwei: Hier darf nichts tropfen, denn Wasser schadet *den* alten Farben.', 'Segunda regla: *es importante que* aquí dentro no *gotee* nada, porque el agua estropea los colores.'), why: 'rule two, red spirals on a giant wall' },
      { type: 'insert', size: 'ecu', frame: 'insert', move: 'static', d: 1.8, score: 'silence', sfx: 'drip', prop: 'drop', why: 'a drop falls' },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.4, 'happy', 0.4, { pose: 'point', look: 'up' }), C('francesco', 0.25, 'deadpan', 0.5, { look: 'up' })], props: [{ id: 'lantern', x: 0.5, y: 0.06, s: 0.8 }], who: 'rider',
        line: t('Questo lo deve dire al soffitto, non a me!', 'Das müssen Sie *der Decke* sagen, nicht *mir*!', '¡Eso se lo tiene que decir al techo, no a mí!'),
        who2: 'francesco', line2: t('Glielo dico tutti i giorni, ma non mi ascolta mai.', 'Das sage ich *ihr* jeden Tag, aber sie hört *mir* nie zu.', 'Se lo digo todos los días, pero nunca me hace caso.'), why: 'the joke' },
      { type: 'medium', size: 'mcu', move: 'push', score: 'mystery', chars: [C('francesco', 0.2, 'worried', 0.4, { look: 'left' })], who: 'francesco',
        line: t('Vada pure, ma stia attento nella sala dell\'oracolo: da ieri lì parla una voce.', 'Na gut, gehen Sie. Passen Sie aber im Orakelraum auf: Da spricht seit gestern eine Stimme.', 'Pase, pero tenga cuidado en la sala del oráculo: desde ayer se oye ahí una voz.'), why: 'a warning' },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.3, 'determined', 0.4, { look: 'right' })], props: [{ id: 'lantern', by: 'rider', hand: 'n', s: 0.6 }], who: 'rider',
        line: t('Una voce? Temo di conoscerla già. Grazie, starò attento!', 'Eine Stimme? Ich glaube, die kenne ich schon. Danke, ich passe auf!', '¿Una voz? Creo que ya la conozco. ¡Gracias, tendré cuidado!'), why: 'he remembers the catacombs' },
      { type: 'wide', size: 'ews', vista: 'cathedral', mono: 'orange', angle: 'high', move: 'push', d: 3, chars: [R(-0.1, 'neutral', 0.3, { look: 'right' })], props: [{ id: 'lantern', x: 0, y: 0.08, s: 1.8 }], why: 'one lamp goes down into the dark',
        out: { kind: 'continue', shape: 'lantern', own: true, x: 0.5, y: 0.45, s: 0.15, dir: 'still', sound: 'echo_first' } }
    ].concat(K(
      l(['Dopo *è importante che* e *spero che* cambi il verbo: *spero che* il museo *sia* aperto.', 'Nach *è importante che* und *spero che* änderst du das Verb: *spero che* il museo *sia* aperto.'],
        ['Nach *mit*, *bei*, *von* und *zu* steht immer der Dativ: *mit dem* Rad, *bei meiner* Oma.', 'Dopo *mit*, *bei*, *von* e *zu* c\'è sempre il dativo: *mit dem* Rad, *bei meiner* Oma.'],
        ['Después de *es importante que* y *espero que* cambias el verbo: *espero que* el museo *esté* abierto.', 'Nach *es importante que* und *espero que* änderst du das Verb: *espero que* el museo *esté* abierto.']),
      [l(['È importante che la lampada *sia* accesa.', 'Es ist wichtig, dass die Lampe an ist.'], ['Ich gehe *mit der* Lampe voran.', 'Vado avanti con la lampada.'], ['Es importante que la lámpara *esté* encendida.', 'Es ist wichtig, dass die Lampe an ist.']),
        l(['Voglio che Lei *accenda* la luce, per favore.', 'Ich möchte, dass Sie bitte das Licht anmachen.'], ['Das Wasser tropft *von der* Decke.', 'L\'acqua gocciola dal soffitto.'], ['Quiero que usted *encienda* la luz, por favor.', 'Ich möchte, dass Sie bitte das Licht anmachen.']),
        l(['Spero che la roccia non *cada*.', 'Ich hoffe, dass der Felsen nicht herunterfällt.'], ['Heute Abend esse ich *bei meiner* Oma.', 'Stasera mangio da mia nonna.'], ['Espero que la roca no *se caiga*.', 'Ich hoffe, dass der Felsen nicht herunterfällt.'])],
      l(['Che cosa speri per domani?', 'Was hoffst du für morgen?'], ['*Mit wem* fährst du ans Meer?', 'Con chi vai al mare?'], ['¿Qué esperas para mañana?', 'Was hoffst du für morgen?']),
      l(['Spero che *faccia* bel tempo.', 'Ich hoffe, dass das Wetter schön ist.'], ['Ich fahre *mit meiner* Schwester.', 'Vado con mia sorella.'], ['Espero que *haga* buen tiempo.', 'Ich hoffe, dass das Wetter schön ist.']),
      [l(['Spero che *fa* bel tempo.', 'Ich hoffe, dass das Wetter schön ist.'], ['Ich fahre *mit meine* Schwester.', 'Vado con mia sorella.'], ['Espero que *hace* buen tiempo.', 'Ich hoffe, dass das Wetter schön ist.']),
        l(['Dopo *spero che* usi il congiuntivo: *faccia*.', 'Nach *spero che* nimmst du den Congiuntivo: *faccia*.'], ['Nach *mit* steht der Dativ: *mit meiner* Schwester.', 'Dopo *mit* c\'è il dativo: *mit meiner* Schwester.'], ['Después de *espero que* usas el subjuntivo: *haga*.', 'Nach *espero que* nimmst du den Subjuntivo: *haga*.'])],
      [l(['Oggi *fa* bel tempo.', 'Heute ist das Wetter schön.'], ['Ich fahre *zu meiner* Schwester.', 'Vado da mia sorella.'], ['Hoy *hace* buen tiempo.', 'Heute ist das Wetter schön.']),
        l(['Questo è il tempo di oggi. La domanda è che cosa speri per domani.', 'Das ist das Wetter von heute. Gefragt ist, was du für morgen hoffst.'], ['So sagst du, wohin du fährst. Gefragt ist, wer mitkommt.', 'Così dici da chi vai. La domanda è chi viene con te.'], ['Ese es el tiempo de hoy. La pregunta es qué esperas para mañana.', 'Das ist das Wetter von heute. Gefragt ist, was du für morgen hoffst.'])],
      l(['*Spero che* e poi il congiuntivo di *fare*: *faccia*.', '*Spero che* und dann der Congiuntivo von *fare*: *faccia*.'], ['*Mit* braucht den Dativ: *mit meiner* Schwester.', '*Mit* vuole il dativo: *mit meiner* Schwester.'], ['*Espero que* y luego el subjuntivo de *hacer*: *haga*.', '*Espero que* und dann der Subjuntivo von *hacer*: *haga*.'])))
  };

  // ================================================================= 43 SALA ORACOLO · sottoterra · condizionale
  E.sala_oracolo = {
    title: t('La falsa Mila', 'Die falsche Mila', 'La falsa Mila'),
    set: 'hypogeum', time: 'dark', tone: 'eerie', score: 'silence',
    cast: { voce: VOCE, gr: GUZE_R },
    words: ['il buio', "l'eco", 'in fondo', 'ho paura del buio', 'la lampada'],
    pics: { 'il buio': '🌑', "l'eco": '🔊', 'in fondo': '🕳️', 'ho paura del buio': '😨', 'la lampada': 'lantern' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', mono: 'orange', angle: 'high', move: 'pull', d: 3.2, chars: [R(-0.1, 'worried', 0.4, { look: 'right' })], props: [{ id: 'lantern', x: 0, y: 0.04, s: 1.6 }], why: 'one lamp in a huge black room',
        'in': { kind: 'continue', shape: 'lantern', own: true, x: 0.5, y: 0.45, s: 0.15, dir: 'still', sound: 'echo_first' } },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.25, 'worried', 0.5, { look: 'right' }), V('gr')], props: [{ id: 'lantern', x: 0, y: 0.05, s: 0.8 }], who: 'rider',
        line: t('Ġużè, sono nella sala dell\'oracolo. A dire la verità, *ho paura del buio*.', 'Ġużè, ich bin jetzt im Orakelraum. Ehrlich gesagt *habe* ich *Angst im Dunkeln*.', 'Ġużè, estoy en la sala del oráculo. La verdad es que *tengo miedo a la oscuridad*.'),
        who2: 'gr', line2: t('Tranquillo, resto alla radio finché non arrivi in fondo.', 'Keine Sorge, ich bleibe am Funkgerät, bis du ganz unten bist.', 'Tranquilo, me quedo en la radio hasta que llegues al fondo.'), why: 'where he is, how he feels' },
      { type: 'wide', size: 'ews', angle: 'low', move: 'static', score: 'mystery', chars: [R(-0.4, 'shocked', 0.5, { look: 'up' }), V('voce')], props: [{ id: 'lantern', x: -0.28, y: 0.04, s: 1.6 }], who: 'voce',
        line: t('Ciao, sono io, Mila! *Vorresti* restare un po\' qui con me?', 'Hallo, ich bin\'s, Mila! *Möchtest* du nicht hier bei mir *bleiben*?', '¡Hola, soy yo, Mila! ¿*Te gustaría* quedarte un rato aquí conmigo?'), why: 'the voice again, from everywhere' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', expr: 'doubt', k: 0.5, look: 'right',
        line: t('Questo me l\'hai già raccontato nelle catacombe!', 'Das hast du mir in den Katakomben auch schon erzählt!', '¡Eso ya me lo contaste en las catacumbas!'), why: 'he does not fall for it twice' },
      { type: 'wide', size: 'ws', move: 'static', chars: [R(-0.2, 'thinking', 0.5, { look: 'right' }), V('voce')], props: [{ id: 'lantern', x: 0.05, y: 0.05, s: 0.8 }], who: 'voce',
        line: t('Questa volta però sono davvero io! *Potresti* anche credermi.', 'Diesmal bin ich es aber wirklich! Du *kannst* mir ruhig *glauben*.', '¡Esta vez sí que soy yo! *Me gustaría* que me creyeras.'),
        who2: 'rider', expr2: 'determined', k2: 0.4, line2: t('Va bene. Se sei Mila, come si chiama il nostro gatto?', 'Na gut. Wenn du Mila bist, wie heißt dann unsere Katze?', 'Vale. Si eres Mila, ¿cómo se llama nuestro gato?'), why: 'a test' },
      { type: 'wide', size: 'ews', angle: 'high', move: 'static', score: 'silence', chars: [R(-0.1, 'deadpan', 0.5, { look: 'right' }), V('voce')], props: [{ id: 'lantern', x: 0, y: 0.04, s: 1.6 }], who: 'voce',
        line: t('Il nostro gatto? Ehm… si chiama… Gatto.', 'Unsere Katze? Äh … die heißt … Katze.', '¿Nuestro gato? Eh… se llama… Gato.'), why: 'long silence, wrong answer' },
      { type: 'medium', size: 'ms', move: 'static', chars: [R(-0.2, 'angry', 0.4, { look: 'right' })], who: 'rider',
        line: t('Sbagliato! Tu non sei Mila, tu sei la ruggine!', 'Falsch! Du bist nicht Mila, du bist der Rost!', '¡Mal! ¡Tú no eres Mila, tú eres el óxido!'), why: 'he knows who it is' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'push', hit: 'boom', score: 'dread', flicker: 0.3, weather: 'embers', chars: [R(-0.4, 'shocked', 0.4, { look: 'up' }), V('voce')], mono: 'orange', titans: [{ id: 'head', x: 0.42, s: 1, haze: 0.2 }], who: 'voce',
        line: t('Va bene, hai vinto! Ero nel cavo e ho ascoltato la vostra telefonata. La Regina non vuole vederti!', 'Na schön! Ich saß im Kabel und habe euch am Telefon belauscht. Die Königin *will* dich nicht *sehen*!', '¡Está bien! Estaba en el cable y escuché vuestra llamada. ¡La Reina no quiere verte!'), why: 'the whole wall is glowing rust: who she is and why' },
      { type: 'wide', size: 'ews', angle: 'high', move: 'push', chars: [R(-0.1, 'determined', 0.4, { look: 'right' })], props: [{ id: 'lantern', x: 0, y: 0.04, s: 1.6 }], who: 'rider',
        line: t('Peccato, perché io vado da lei proprio adesso!', 'Pech gehabt, ich gehe jetzt nämlich zu ihr!', '¡Pues qué pena, porque ahora mismo voy a verla!'), why: 'down to the last floor',
        out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'practising' } }
    ].concat(K(
      l(['Quando chiedi o desideri qualcosa con gentilezza, usi *vorrei*: *Vorrei* un caffè, per favore.', 'Wenn du höflich um etwas bittest oder dir etwas wünschst, nimmst du *vorrei*: *Vorrei* un caffè, per favore.'],
        ['Nach *möchte*, *kann*, *muss* und *will* steht das zweite Verb am Ende: Ich *möchte* jetzt *schlafen*.', 'Con *möchte*, *kann*, *muss* e *will* il secondo verbo va alla fine: Ich *möchte* jetzt *schlafen*.'],
        ['Cuando dices qué deseas hacer, usas *me gustaría* y el verbo: *Me gustaría* dormir.', 'Wenn du sagst, was du gern tun würdest, nimmst du *me gustaría* und das Verb: *Me gustaría* dormir.']),
      [t('*Vorrei* parlare con mia sorella.', 'Ich *möchte* mit meiner Schwester *sprechen*.', '*Me gustaría* hablar con mi hermana.'),
        l(['*Potresti* darmi la lampada?', 'Könntest du mir die Lampe geben?'], ['*Kannst* du mir bitte die Lampe *geben*?', 'Puoi darmi la lampada, per favore?'], ['*Me gusta* escuchar el eco.', 'Ich höre gern das Echo.']),
        l(['Al buio *dovresti* andare piano.', 'Im Dunkeln solltest du langsam gehen.'], ['Im Dunkeln *musst* du langsam *gehen*.', 'Al buio devi andare piano.'], ['No *me gusta* la oscuridad.', 'Ich mag die Dunkelheit nicht.'])],
      t('Che cosa *vorresti* fare stasera?', 'Was *möchtest* du heute Abend *machen*?', '¿Qué *te gustaría* hacer esta noche?'),
      t('*Vorrei* mangiare una pizza.', 'Ich *möchte* eine Pizza *essen*.', '*Me gustaría* comer una pizza.'),
      [l(['*Vorrei mangio* una pizza.', 'Ich möchte eine Pizza essen.'], ['Ich *möchte essen* eine Pizza.', 'Vorrei mangiare una pizza.'], ['*Me gustaría como* una pizza.', 'Ich möchte eine Pizza essen.']),
        l(['Dopo *vorrei* il verbo resta all\'infinito: *mangiare*.', 'Nach *vorrei* bleibt das Verb im Infinitiv: *mangiare*.'], ['Das zweite Verb steht am Ende: eine Pizza *essen*.', 'Il secondo verbo va alla fine: eine Pizza *essen*.'], ['Después de *me gustaría* el verbo va en infinitivo: *comer*.', 'Nach *me gustaría* steht das Verb im Infinitiv: *comer*.'])],
      [t('Ieri *ho mangiato* una pizza.', 'Gestern *habe* ich eine Pizza *gegessen*.', 'Ayer *comí* una pizza.'),
        t('Quello era ieri. La domanda è che cosa vorresti fare stasera.', 'Das war gestern. Gefragt ist, was du heute Abend machen möchtest.', 'Eso fue ayer. La pregunta es qué te gustaría hacer esta noche.')],
      l(['*Vorrei* e poi il verbo all\'infinito.', '*Vorrei* und dann das Verb im Infinitiv.'], ['*Möchte* vorn, *essen* am Ende.', '*Möchte* all\'inizio, *essen* alla fine.'], ['*Me gustaría* y luego el verbo en infinitivo.', '*Me gustaría* und dann das Verb im Infinitiv.'])))
  };

  // ================================================================= 44 SANCTA SANCTORUM · sottoterra · pronomi
  E.sancta_sanctorum = {
    title: t('Gliela do domani', 'Ich gebe ihn ihr morgen', 'Se la doy mañana'),
    set: 'officina', time: 'night', tone: 'warm',
    cast: { gr: GUZE_R },
    words: ['la tomba', 'il pozzo', 'stretto', 'la goccia', 'nascosto'],
    pics: { 'la tomba': '🪦', 'il pozzo': '🕳️', 'stretto': '↔️', 'la goccia': '💧', 'nascosto': '🫣' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', set: 'hypogeum', time: 'dark', angle: 'low', move: 'push', d: 3.8, score: 'mystery', weather: 'embers', chars: [R(-0.35, 'worried', 0.4, { look: 'right' })], props: [{ id: 'door', x: 0.02, y: 0.03, s: 14, on: 1 }], why: 'the last door, as high as a tower',
        'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'practising' } },
      { type: 'wide', size: 'ws', set: 'hypogeum', time: 'dark', move: 'static', chars: [R(-0.3, 'worried', 0.4, { look: 'right' }), V('gr')], props: [{ id: 'door', x: 0, y: 0.11, s: 3, on: 1 }], who: 'rider',
        line: t('Ġużè, sono davanti all\'ultima porta. Dietro c\'è la Regina della Ruggine.', 'Ġużè, ich stehe vor der letzten Tür. Dahinter ist die Rostkönigin.', 'Ġużè, estoy delante de la última puerta. Detrás está la Reina del Óxido.'),
        who2: 'gr', line2: t('Aspetta un attimo! Prima devo confidar*ti* una cosa.', 'Warte kurz! Vorher muss ich *dir* noch etwas gestehen.', '¡Espera un momento! Antes tengo que confesar*te* una cosa.'), why: 'the last stop' },
      { type: 'wide', size: 'ws', move: 'push', score: 'home', chars: [C('guze', -0.1, 'worried', 0.4, { pose: 'hold', look: 'letter' })], props: [{ id: 'letter', by: 'guze', s: 0.7 }, { id: 'lantern', x: 0.35, y: 0.3, s: 0.7 }], who: 'guze',
        line: t('Ho qui una lettera per Nonna. *L\'*ho scritta trent\'anni fa.', 'Ich habe hier einen Brief für Nonna. *Den* habe ich vor dreißig Jahren geschrieben.', 'Tengo aquí una carta para Nonna. *La* escribí hace treinta años.'), why: 'an old letter in the workshop' },
      { type: 'close', size: 'cu', set: 'hypogeum', time: 'dark', move: 'static', who: 'rider', expr: 'shocked', k: 0.4, look: 'right',
        line: t('Trent\'anni fa? Che cosa c\'è scritto?', 'Vor dreißig Jahren? Was steht denn drin?', '¿Hace treinta años? ¿Qué pone?'), why: 'he wants to know' },
      { type: 'medium', size: 'ms', move: 'static', chars: [C('guze', 0.2, 'love', 0.5, { pose: 'heart', look: 'left' })], props: [{ id: 'letter', x: -0.3, y: 0.3, s: 0.8 }], who: 'guze',
        line: t('Che *la* amo. Non *gliel\'*ho mai data, perché non ho avuto il coraggio.', 'Dass ich *sie* liebe. Ich habe *ihn ihr* aber nie gegeben, weil ich mich nicht getraut habe.', 'Que *la* quiero. Nunca *se la* he dado, porque no me he atrevido.'), why: 'he says it' },
      { type: 'wide', size: 'ews', vista: 'cathedral', set: 'hypogeum', time: 'dark', angle: 'high', move: 'pull', score: 'wonder', chars: [R(-0.1, 'love', 0.4, { look: 'right' }), V('gr')], props: [{ id: 'lantern', x: 0, y: 0.04, s: 1.8 }], who: 'rider',
        line: t('Allora *dagliela*, finalmente! Sono sicuro che sarà contenta.', 'Dann gib *ihn ihr* doch endlich! Ich bin sicher, dass sie sich freut.', '¡Pues *dásela* de una vez! Seguro que se pone muy contenta.'),
        who2: 'gr', line2: t('Dici davvero? Va bene, *gliela* do domani. Promesso!', 'Meinst du wirklich? Gut, ich gebe *ihn ihr* morgen. Versprochen!', '¿Tú crees? Vale, *se la* doy mañana. ¡Prometido!'), why: 'two tiny voices in the huge dark' },
      { type: 'close', size: 'cu', set: 'hypogeum', time: 'dark', move: 'static', who: 'rider', expr: 'determined', k: 0.4, look: 'right',
        line: t('Guarda che ci conto! Adesso apro la porta.', 'Ich nehme dich beim Wort! So, jetzt mache ich die Tür auf.', '¡Te tomo la palabra! Venga, ahora abro la puerta.'), why: 'now' },
      { type: 'wide', size: 'ews', set: 'hypogeum', time: 'dark', angle: 'low', move: 'static', d: 3.4, score: 'silence', shake: 0.3, sfx: 'rockfall', weather: 'embers', chars: [R(-0.2, 'determined', 0.4, { look: 'right' })], why: 'a stripe of red light opens in the rock',
        out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'stone_slides' } }
    ].concat(K(
      l(['Con due pronomi, *gli* o *le* e *lo* diventano una parola: Il libro? *Glielo* do domani.', 'Bei zwei Pronomen wird aus *gli* oder *le* und *lo* ein Wort: Il libro? *Glielo* do domani.'],
        ['Bei zwei Pronomen steht erst „was?“, dann „wem?“: Den Brief? Ich gebe *ihn ihr*.', 'Con due pronomi viene prima «che cosa?», poi «a chi?»: Den Brief? Ich gebe *ihn ihr*.'],
        ['Con dos pronombres, *le* cambia a *se*: ¿El libro? *Se lo* doy mañana.', 'Bei zwei Pronomen wird aus *le* ein *se*: ¿El libro? *Se lo* doy mañana.']),
      [t('Il regalo per Anna? *Glielo* do domani.', 'Das Geschenk für Anna? Ich gebe *es ihr* morgen.', '¿El regalo para Ana? *Se lo* doy mañana.'),
        t('La chiave è nascosta, ma *te la* do io.', 'Der Schlüssel ist versteckt, aber ich gebe *ihn dir*.', 'La llave está escondida, pero *te la* doy yo.'),
        l(['Il pozzo è molto stretto, *ve lo* faccio vedere.', 'Der Brunnen ist sehr eng, ich zeige ihn euch.'], ['Der Brunnen ist sehr alt, ich zeige *ihn euch*.', 'Il pozzo è molto vecchio, ve lo faccio vedere.'], ['El pozo es muy antiguo, *os lo* enseño.', 'Der Brunnen ist sehr alt, ich zeige ihn euch.'])],
      t('Quando dai la lettera a Maria?', 'Wann gibst du Maria den Brief?', '¿Cuándo le das la carta a María?'),
      t('*Gliela* do stasera.', 'Ich gebe *ihn ihr* heute Abend.', '*Se la* doy esta noche.'),
      [l(['*Le la* do stasera.', 'Ich gebe ihn ihr heute Abend.'], ['Ich gebe *ihr ihn* heute Abend.', 'Gliela do stasera.'], ['*Le la* doy esta noche.', 'Ich gebe ihn ihr heute Abend.']),
        l(['*Le* e *la* diventano una parola: *gliela*.', 'Aus *le* und *la* wird ein Wort: *gliela*.'], ['Erst kommt „was?“, dann „wem?“: *ihn ihr*.', 'Prima viene «che cosa?», poi «a chi?»: *ihn ihr*.'], ['Delante de *la*, *le* cambia a *se*: *se la* doy.', 'Vor *la* wird aus *le* ein *se*: *se la* doy.'])],
      [l(['*Te la* do stasera.', 'Ich gebe ihn dir heute Abend.'], ['Ich gebe *ihn dir* heute Abend.', 'Te la do stasera.'], ['*Te la* doy esta noche.', 'Ich gebe ihn dir heute Abend.']),
        t('Così la lettera è per te, ma è per Maria.', 'So bekommst du selbst den Brief, er ist aber für Maria.', 'Así la carta es para ti, pero es para María.')],
      l(['*Le* e *la*, insieme *gliela*.', '*Le* und *la*, zusammen *gliela*.'], ['Erst der Brief, dann Maria: *ihn ihr*.', 'Prima la lettera, poi Maria: *ihn ihr*.'], ['A María, la carta: *se la*.', 'Maria, den Brief: *se la*.'])))
  };

  // ================================================================= 45 RUGGINE MADRE · sottoterra · congiuntivo
  E.ruggine_madre = {
    title: t('La parola', 'Das Wort', 'La palabra'),
    set: 'hypogeum', time: 'dusk', tone: 'eerie',
    cast: { regina: { base: 'radio', name: t('LA REGINA DELLA RUGGINE', 'DIE ROSTKÖNIGIN', 'LA REINA DEL ÓXIDO'), col: '#ff6a4a' }, nr: NONNA_R },
    words: ['accendere', 'crollare', 'in fondo', "l'eco", 'il pipistrello'],
    pics: { 'accendere': '💡', 'crollare': '💥', 'in fondo': '🕳️', "l'eco": '🔊', 'il pipistrello': '🦇' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'cathedral', mono: 'red', angle: 'high', move: 'crane', d: 3.4, lake: true, score: 'dread', weather: 'embers', chars: [R(-0.55, 'shocked', 0.4, { look: 'right' })], why: 'a red lake of rust, as big as a town',
        'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'stone_slides' } },
      { type: 'wide', size: 'ws', move: 'static', lake: true, weather: 'embers', chars: [R(-0.35, 'worried', 0.5, { look: 'right' }), V('regina')], who: 'regina',
        line: t('Benvenuto nel mio lago, piccolo ciclista. Perché mi disturbi mentre mangio?', 'Willkommen an meinem See, kleiner Radfahrer. Warum störst du mich beim Essen?', 'Bienvenido a mi lago, pequeño ciclista. ¿Por qué me molestas mientras como?'),
        who2: 'rider', expr2: 'determined', k2: 0.5, line2: t('Perché ti stai mangiando il nostro cavo. *Voglio che* tu *smetta* subito!', 'Weil du *uns* das Telefonkabel wegfrisst. Hör sofort auf damit!', 'Porque te estás comiendo nuestro cable. ¡*Quiero que* pares ahora mismo!'), why: 'the lake talks, he says what he wants' },
      { type: 'wide', size: 'ews', angle: 'low', move: 'push', lake: true, weather: 'embers', chars: [R(-0.6, 'shocked', 0.4, { look: 'up' }), V('regina')], mono: 'red', titans: [{ id: 'head', x: 0.42, s: 1, haze: 0.15 }], who: 'regina',
        line: t('Il cavo però è buonissimo! È pieno di parole che nessuno ha il coraggio di dire.', 'Das Kabel schmeckt *mir* aber so gut! Es ist voller Worte, die sich keiner zu sagen traut.', '¡Es que el cable está riquísimo! Está lleno de palabras que nadie se atreve a decir.'), why: 'the lake rises like a wall: what she lives on' },
      { type: 'medium', size: 'ms', move: 'static', chars: [R(-0.2, 'thinking', 0.4, { look: 'right' }), V('nr')], who: 'nr',
        line: t('Tesoro, allora di\' a voce alta quello che non hai mai detto a Mila!', 'Schatz, dann sag einfach laut, was du *deiner Schwester* noch nie gesagt hast!', '¡Cariño, pues di en voz alta lo que nunca le has dicho a Mila!'), why: 'Nonna has the idea' },
      { type: 'close', size: 'cu', move: 'push', score: 'grief', who: 'rider', expr: 'sad', k: 0.6, look: 'right',
        line: t('Scusami, Mila. Al telefono ho detto cose cattive, e *mi dispiace che* tu *sia* triste.', 'Es tut *mir* leid, Mila. Ich war am Telefon richtig gemein zu *dir*.', 'Perdóname, Mila. Por teléfono te dije cosas feas, y *siento que* estés triste.'), why: 'the word at last' },
      { type: 'wide', size: 'ews', vista: 'cathedral', angle: 'high', move: 'pull', d: 3, lake: true, score: 'silence', hit: 'boom', shake: 0.6, chars: [R(-0.5, 'shocked', 0.5, { look: 'right' })], props: [{ id: '🟤', x: 0.35, y: 0, s: 24, go: { s: 6 } }], why: 'the wall of rust breaks down' },
      { type: 'wide', size: 'ws', move: 'static', lake: true, weather: 'embers', chars: [R(-0.35, 'happy', 0.5, { look: 'right' }), V('regina')], who: 'regina',
        line: t('Ahi! Smettila! Le parole sincere mi fanno male!', 'Aua! Hör auf! Ehrliche Worte tun *mir* weh!', '¡Ay! ¡Para! ¡Las palabras sinceras me hacen daño!'),
        who2: 'rider', line2: t('Funziona! Allora non sto più zitto!', 'Es klappt! Dann rede ich jetzt einfach weiter!', '¡Funciona! ¡Pues ahora ya no me callo!'), why: 'her weak point' },
      { type: 'wide', size: 'ews', angle: 'low', move: 'push', lake: true, score: 'dread', shake: 0.7, weather: 'embers', chars: [R(-0.6, 'determined', 0.5, { look: 'up' }), V('regina')], mono: 'orange', titans: [{ id: 'head', x: 0.42, s: 1.25, haze: 0.1 }], who: 'regina',
        line: t('Adesso basta! Farò crollare tutto, e tu resterai qui in fondo per sempre!', 'Jetzt reicht\'s! Ich lasse hier alles einstürzen, und du bleibst für immer unten!', '¡Ya basta! ¡Voy a hundirlo todo, y tú te quedarás aquí abajo para siempre!'), why: 'she stands up' },
      { type: 'close', size: 'cu', move: 'static', d: 2.6, score: 'silence', who: 'rider', expr: 'determined', k: 0.7, look: 'up', why: 'he looks up at her',
        out: J('look', 'lake', 'who:rider', 0.42, 0.46, 0.62, 'still', '#c23a22', 'breath_in', 'lake') }
    ].concat(K(
      l(['Quando dici la tua opinione con *penso che*, cambi il verbo: *Penso che* Gozo *sia* bella.', 'Wenn du mit *penso che* deine Meinung sagst, änderst du das Verb: *Penso che* Gozo *sia* bella.'],
        ['Wer etwas bekommt, steht im Dativ: Ich schenke *dir* ein Buch, ich gebe *dem* Kind Wasser.', 'Chi riceve qualcosa va al dativo: Ich schenke *dir* ein Buch, ich gebe *dem* Kind Wasser.'],
        ['Cuando algo te alegra o te da pena, dices *que* y cambias el verbo: *Me alegra que estés* aquí.', 'Wenn dich etwas freut oder dir leidtut, folgt *que* und ein anderes Verb: *Me alegra que estés* aquí.']),
      [l(['Penso che in fondo *ci sia* un pipistrello.', 'Ich glaube, dass da unten eine Fledermaus ist.'], ['Ich zeige *dir* die Fledermaus.', 'Ti faccio vedere il pipistrello.'], ['Me alegra que *venga* tu hermana.', 'Ich freue mich, dass deine Schwester kommt.']),
        l(['Ho paura che il tetto *crolli*.', 'Ich habe Angst, dass das Dach einstürzt.'], ['Machst du *mir* bitte das Licht an?', 'Mi accendi la luce, per favore?'], ['Siento que *estés* enfermo.', 'Es tut mir leid, dass du krank bist.']),
        l(['Mi dispiace che tu *debba* accendere la luce.', 'Es tut mir leid, dass du das Licht anmachen musst.'], ['Ich schreibe *meiner* Schwester eine Nachricht.', 'Scrivo un messaggio a mia sorella.'], ['No creo que *haya* un murciélago aquí.', 'Ich glaube nicht, dass hier eine Fledermaus ist.'])],
      l(['Che cosa pensi di Gozo?', 'Wie findest du Gozo?'], ['Was schenkst du *deiner Mutter* zum Geburtstag?', 'Che cosa regali a tua madre per il compleanno?'], ['Tu amigo está enfermo. ¿Qué le dices?', 'Dein Freund ist krank. Was sagst du zu ihm?']),
      l(['Penso che *sia* bellissima.', 'Ich finde, dass es sehr schön ist.'], ['Ich schenke *ihr* ein Buch.', 'Le regalo un libro.'], ['Siento que *estés* enfermo.', 'Es tut mir leid, dass du krank bist.']),
      [l(['Penso che *è* bellissima.', 'Ich finde, dass es sehr schön ist.'], ['Ich schenke *sie* ein Buch.', 'Le regalo un libro.'], ['Siento que *estás* enfermo.', 'Es tut mir leid, dass du krank bist.']),
        l(['Dopo *penso che* usi il congiuntivo: *sia*.', 'Nach *penso che* nimmst du den Congiuntivo: *sia*.'], ['Sie bekommt etwas, deshalb nimmst du den Dativ: *ihr*.', 'Lei riceve qualcosa, quindi usi il dativo: *ihr*.'], ['Después de *siento que* usas el subjuntivo: *estés*.', 'Nach *siento que* nimmst du den Subjuntivo: *estés*.'])],
      [l(['Penso che tu *sia* bellissima.', 'Ich finde, dass du sehr schön bist.'], ['Ich schenke *ihm* ein Buch.', 'Gli regalo un libro.'], ['Siento que *esté* enfermo.', 'Es tut mir leid, dass er krank ist.']),
        l(['Così fai un complimento a una persona. La domanda è su Gozo.', 'So machst du einem Menschen ein Kompliment. Gefragt ist nach Gozo.'], ['*Ihm* sagst du bei einem Mann. Bei deiner Mutter sagst du *ihr*.', '*Ihm* si usa per un uomo. Per tua madre dici *ihr*.'], ['Así hablas de otra persona. A tu amigo le dices *estés*.', 'So sprichst du über jemand anderen. Zu deinem Freund sagst du *estés*.'])],
      l(['*Penso che* e poi *sia*.', '*Penso che* und dann *sia*.'], ['Wem schenkst du es? *Ihr*, im Dativ.', 'A chi lo regali? *Ihr*, al dativo.'], ['*Siento que* y luego *estés*.', '*Siento que* und dann *estés*.'])))
  };
})();
